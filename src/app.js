// -----------------------------------------------------------------------------
// The Jackery integration: every handler, registered on a Gladys client.
//
//   - session: one login, kept in /data and reused across restarts (a JWT of
//     about 30 days). Jackery allows ONE session per account: another login
//     (the phone app on the same account) ends the session of Gladys. Gladys
//     then waits before logging in again (2, 10, 30, then 60 min), not to
//     take the session back from the phone at once; a second account, the
//     stations shared with it, avoids the problem;
//   - readings: the properties of every station over HTTP every 5 minutes
//     while the live link holds, every minute otherwise; the list of stations
//     every 6 hours (and on a scan);
//   - live link: the MQTT broker of Jackery pushes the property changes and
//     the online / offline events; the states go to Gladys at most every
//     10 s (a station pushes its power every few seconds; Gladys accepts 300
//     states a minute), at once after a command;
//   - commands (switches and selects): an MQTT command, then the station's
//     confirmation (10 s), else an HTTP reading tells what happened; never an
//     optimistic state;
//   - scene triggers on transitions (events.js); no echo of a command: the
//     triggers are errors, alarms, connection and session events only.
//
// Transport: cloud (iot.jackeryapp.com, emqx.jackeryapp.com). index.js only
// creates the SDK client; the tests drive this module with the fake Gladys of
// the SDK, a made-up cloud on 127.0.0.1 and a fake broker.
// -----------------------------------------------------------------------------

import { logger as sdkLogger } from '@gladysassistant/integration-sdk';
import {
  normalizeConfig,
  readLanguage,
  guessLanguage,
  resolveTimezone,
  INTERNAL_KEYS,
  AUTO_LANGUAGE,
} from './config.js';
import { createJackeryClient, JackeryError, newMacId } from './jackery-api.js';
import { createMqttLink } from './mqtt-link.js';
import { readingsOf, parseMessage, commandOf, rawOfOption, int, modelName } from './jackery.js';
import { FEATURE_BY_KEY, idsOf, stationName, buildDevices, buildStates } from './device.js';
import { TRIGGERS, CONNECTION, SESSION, clip, transitions } from './events.js';
import { WIDGETS, buildStationWidget } from './widgets.js';
import { createState, DEFAULT_PATH } from './state.js';
import { t, all, isLanguage } from './i18n.js';

const ACTIONS = { TEST: 'test_connection' };
const POLL_LIVE_MS = 5 * 60 * 1000;
const POLL_MS = 60 * 1000;
const LIST_MS = 6 * 60 * 60 * 1000;
// Wait this long before logging in again after the session was taken.
const RELOGIN_DELAYS_MS = [2, 10, 30, 60].map((minutes) => minutes * 60 * 1000);
// A stored token this close to its end is replaced at start-up.
const TOKEN_MARGIN_MS = 24 * 60 * 60 * 1000;
const CONFIRM_MS = 10 * 1000;
const FLUSH_GAP_MS = 10 * 1000;
const WIDGET_REFRESH_GAP_MS = 10 * 1000;
const HEARTBEAT_MS = 30 * 60 * 1000;
// The broker refused the live link: try it again this much later.
const LINK_RETRY_MS = 10 * 60 * 1000;

/**
 * @description Register every handler of the integration on a Gladys client.
 * @param {object} gladys - A GladysIntegration (or the fake Gladys of the SDK).
 * @param {object} [options] - Options.
 * @param {object} [options.api] - The cloud client (tests).
 * @param {Function} [options.createLink] - `(options) => link` (tests).
 * @param {Function} [options.now] - `() => ms` (tests).
 * @param {number} [options.confirmMs] - How long a command waits for the
 *   station's confirmation (tests).
 * @param {string|null} [options.statePath] - File of the state (null: memory).
 * @param {boolean} [options.clock] - Start the timers (false in tests).
 * @param {string} [options.timezone] - IANA timezone (language guess).
 * @param {object} [options.logger] - Logger.
 * @returns {object} Handles for the tests.
 */
function createApp(
  gladys,
  {
    api = createJackeryClient(),
    createLink = createMqttLink,
    now = () => Date.now(),
    confirmMs = CONFIRM_MS,
    statePath = DEFAULT_PATH,
    clock = true,
    timezone = resolveTimezone(),
    logger = sdkLogger,
  } = {},
) {
  const state = createState({ path: statePath, logger });
  let config = normalizeConfig({});
  let language = null;
  let session = null;
  // null, 'account' (nothing typed), 'credentials', 'session', 'cloud'.
  let problem = null;
  let problemDetail = '';
  let refusedSignature = null;
  let sessionLosses = 0;
  let loginAfter = 0;
  let sessionLostFired = false;
  let listedAt = -Infinity;
  const stations = new Map();
  const waiters = new Set();
  const pending = new Set();
  const widgetRefreshedAt = new Map();
  let lastDiscovery = null;
  let lastStatus = null;
  let running = null;
  let timer = null;
  let flushTimer = null;
  let lastFlush = -Infinity;
  let linkRefusedAt = -Infinity;

  if (!state.macId()) {
    state.setMacId(newMacId());
    state.save();
  }

  const textLanguage = () =>
    config.language !== AUTO_LANGUAGE ? config.language : (language ?? guessLanguage(timezone));
  const createdIds = () => new Set((gladys.devices ?? []).map((device) => device.external_id));
  const deviceIdOf = (station) => idsOf(gladys, station.sn).device;
  const signatureOf = (c) => JSON.stringify([c.email, c.password]);
  const list = () => [...stations.values()];

  /**
   * @description Keep a promise for `idle()` (tests), and log its failure.
   * @param {Promise<unknown>} promise - The work.
   * @param {string} what - What it does.
   */
  function track(promise, what) {
    const tracked = Promise.resolve(promise)
      .catch((err) => logger.warn(`${what} failed: ${err?.message ?? err}`))
      .finally(() => pending.delete(tracked));
    pending.add(tracked);
  }

  // --- Live link ------------------------------------------------------------------

  const link = createLink({
    onMessage: (payload) => track(onMessage(payload), 'Live message'),
    onState: ({ connected, refused }) => {
      if (connected) logger.info('Live link to the Jackery broker: connected');
      else logger.info('Live link to the Jackery broker: disconnected');
      // Refused: the readings go on over HTTP; read() tries the link again
      // after LINK_RETRY_MS (the HTTP reading tells if the session ended).
      if (refused) linkRefusedAt = now();
      track(reportStatus(), 'Status');
    },
    logger,
  });

  // --- Publishing ---------------------------------------------------------------

  /** @description Offer the devices on the Discovery screen. */
  async function publishDiscovery({ force = false } = {}) {
    if (!gladys.connected) return;
    const devices = buildDevices(gladys, list(), textLanguage());
    if (devices.length === 0) return;
    const signature = JSON.stringify(devices);
    if (!force && signature === lastDiscovery) return;
    try {
      await gladys.publishDiscoveredDevices(devices);
      lastDiscovery = signature;
    } catch (err) {
      logger.error('Unable to publish the discovered devices', err);
    }
  }

  /** @description Publish the changed states of the created devices, now. */
  async function flushStates() {
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    lastFlush = now();
    if (!gladys.connected) return;
    const created = createdIds();
    const states = list()
      .filter((station) => created.has(deviceIdOf(station)))
      .flatMap((station) => buildStates(gladys, station));
    if (states.length === 0) return;
    try {
      await gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });
    } catch (err) {
      logger.error('Unable to publish the states', err);
    }
  }

  /** @description Publish the states, at most every 10 s (live pushes). */
  function scheduleFlush() {
    const wait = lastFlush + FLUSH_GAP_MS - now();
    if (wait <= 0 || !clock) {
      track(flushStates(), 'States');
      return;
    }
    if (flushTimer !== null) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      track(flushStates(), 'States');
    }, wait);
    flushTimer.unref?.();
  }

  /** @description Ask Gladys to fetch the widget again (10 s apart at least). */
  function refreshWidgets() {
    if (!gladys.connected) return;
    Object.values(WIDGETS).forEach((key) => {
      const last = widgetRefreshedAt.get(key) ?? -Infinity;
      if (now() - last < WIDGET_REFRESH_GAP_MS) return;
      widgetRefreshedAt.set(key, now());
      try {
        gladys.requestWidgetRefresh(key);
      } catch (err) {
        logger.warn(`Unable to refresh the widget ${key}: ${err.message}`);
      }
    });
  }

  /** @description Show the state in the Configuration screen. */
  async function reportStatus() {
    let status;
    if (problem === 'account') {
      status = { connected: false, message: all('statusNoAccount') };
    } else if (problem === 'credentials') {
      status = { connected: false, message: all('statusCredentials', { error: problemDetail }) };
    } else if (problem === 'session') {
      const minutes = Math.max(1, Math.ceil((loginAfter - now()) / 60000));
      status = {
        connected: false,
        message: all((lang) =>
          t('statusSession', lang, { when: t('inMinutes', lang, { n: minutes }) }),
        ),
      };
    } else if (problem === 'cloud') {
      status = { connected: false, message: all('statusCloud', { error: problemDetail }) };
    } else if (!session) {
      status = { connected: false, message: all('statusConnecting') };
    } else if (stations.size === 0) {
      status = { connected: true, message: all('statusNoStation') };
    } else {
      status = {
        connected: true,
        message: all(link.connected() ? 'statusOkLive' : 'statusOkPolling', {
          count: stations.size,
        }),
      };
    }
    const signature = JSON.stringify(status);
    if (!gladys.connected || signature === lastStatus) return;
    lastStatus = signature;
    try {
      await gladys.setConnectionStatus(status.connected, status.message);
    } catch (err) {
      lastStatus = null;
      logger.error('Unable to report the status', err);
    }
  }

  /**
   * @description Fire a scene event; a refusal is logged.
   * @param {string} key - The trigger.
   * @param {object} data - Its data.
   */
  async function fire(key, data) {
    if (!gladys.connected) return;
    try {
      await gladys.publishSceneEvent(key, data);
    } catch (err) {
      logger.warn(`Scene event ${key} refused: ${err.message}`);
    }
  }

  /**
   * @description The data a station adds to its events.
   * @param {object} station - The station.
   * @returns {object} device, station.
   */
  const stationData = (station) => ({
    device: deviceIdOf(station),
    station: clip(stationName(station), 100),
  });

  const linkSession = (current) => ({
    userId: current.userId,
    macId: current.macId,
    mqttPassWord: current.mqttPassWord,
  });

  // --- Session ------------------------------------------------------------------

  /**
   * @description Log in (or reuse the stored session).
   * @param {boolean} [fresh] - Never reuse the stored session.
   * @returns {Promise<object|null>} The session, null when impossible.
   */
  async function ensureSession(fresh = false) {
    if (session && !fresh) return session;
    if (!config.email || !config.password) {
      problem = 'account';
      return null;
    }
    if (refusedSignature === signatureOf(config)) return null;
    if (!fresh && now() < loginAfter) return null;
    const stored = fresh ? null : state.session(config.email);
    if (stored && (stored.tokenExp === null || stored.tokenExp - now() > TOKEN_MARGIN_MS)) {
      session = { ...stored, reused: true, macId: state.macId() };
    } else {
      try {
        const fresher = await api.login(config.email, config.password, state.macId());
        session = { ...fresher, reused: false, macId: state.macId() };
        state.setSession(config.email, fresher);
        state.save();
        logger.info('Logged in to the Jackery cloud');
      } catch (err) {
        if (err instanceof JackeryError && err.code === 'credentials') {
          refusedSignature = signatureOf(config);
          problem = 'credentials';
          problemDetail = clip(err.message.replace(/^Jackery login refused: /, ''), 120);
          logger.warn(err.message);
          return null;
        }
        throw err;
      }
    }
    link.start(linkSession(session));
    if (sessionLostFired) {
      sessionLostFired = false;
      await fire(TRIGGERS.SESSION, { state: SESSION.BACK });
    }
    return session;
  }

  /** @description The session ended (another login): wait before logging in again. */
  async function sessionLost() {
    logger.warn('The Jackery cloud ended the session of Gladys (another login on the account)');
    link.stop();
    session = null;
    state.setSession(config.email, null);
    state.save();
    loginAfter = now() + RELOGIN_DELAYS_MS[Math.min(sessionLosses, RELOGIN_DELAYS_MS.length - 1)];
    sessionLosses += 1;
    problem = 'session';
    if (!sessionLostFired) {
      sessionLostFired = true;
      await fire(TRIGGERS.SESSION, { state: SESSION.LOST });
    }
    refreshWidgets();
  }

  /**
   * @description Run a request with the session; a stored session refused
   *   at once is replaced by a new login.
   * @param {Function} request - `(token) => Promise`.
   * @returns {Promise<unknown>} Its answer.
   */
  async function withSession(request) {
    const current = await ensureSession();
    if (!current) return null;
    try {
      const answer = await request(current.token);
      if (current.reused) current.reused = false;
      return answer;
    } catch (err) {
      if (!(err instanceof JackeryError) || err.code !== 'session') throw err;
      if (current.reused) {
        // The stored session was already over (the phone app logged in
        // while Gladys was stopped): a start-up login is expected.
        session = null;
        const renewed = await ensureSession(true);
        if (!renewed) return null;
        return request(renewed.token);
      }
      throw err;
    }
  }

  // --- Readings -------------------------------------------------------------------

  /**
   * @description Apply new properties to a station (transitions, events).
   * @param {object} station - The station.
   * @param {object} properties - The new properties (all, or a push).
   * @param {boolean|null} online - Online, null when unknown.
   * @param {boolean} replace - Replace all the properties (HTTP reading).
   */
  async function apply(station, properties, online, replace) {
    const before = readingsOf(station.properties);
    const known = Object.keys(station.properties).length > 0;
    station.properties = replace ? { ...properties } : { ...station.properties, ...properties };
    station.readAt = now();
    if (known) {
      for (const event of transitions(before, readingsOf(station.properties))) {
        await fire(event.key, { ...stationData(station), ...event.data });
      }
    }
    if (online !== null && online !== station.online) {
      const was = station.online;
      station.online = online;
      if (was !== null) {
        await fire(TRIGGERS.CONNECTION, {
          ...stationData(station),
          state: online ? CONNECTION.ONLINE : CONNECTION.OFFLINE,
        });
      }
    }
  }

  /**
   * @description Read the list of stations of the account.
   */
  async function listStations() {
    const devices = await withSession((token) => api.listDevices(token));
    if (!devices) return;
    listedAt = now();
    const seen = new Set();
    for (const device of devices) {
      seen.add(device.sn);
      const known = stations.get(device.sn);
      stations.set(device.sn, {
        properties: {},
        online: null,
        readAt: null,
        ...known,
        ...device,
      });
    }
    for (const sn of [...stations.keys()]) if (!seen.has(sn)) stations.delete(sn);
  }

  /**
   * @description Read the properties of one station over HTTP.
   * @param {object} station - The station.
   */
  async function readStation(station) {
    const answer = await withSession((token) => api.readProperties(token, station.id));
    if (!answer) return;
    await apply(station, answer.properties, answer.online, true);
  }

  /**
   * @description One full reading (one at a time).
   * @param {object} [options] - Options.
   * @param {boolean} [options.relist] - Read the list of stations again.
   * @returns {Promise<void>} Done.
   */
  function read({ relist = false } = {}) {
    if (running) return running;
    running = (async () => {
      try {
        if (relist || now() - listedAt >= LIST_MS) await listStations();
        for (const station of list()) await readStation(station);
        if (session) {
          // The broker refused the link once (credentials): try it again.
          if (!link.active() && now() - linkRefusedAt >= LINK_RETRY_MS) {
            link.start(linkSession(session));
          }
          problem = null;
          problemDetail = '';
          sessionLosses = 0;
        } else if (!problem) {
          problem = 'account';
        }
        await publishDiscovery();
        await flushStates();
        refreshWidgets();
      } catch (err) {
        if (err instanceof JackeryError && err.code === 'session') {
          await sessionLost();
        } else {
          const message = err?.message ?? String(err);
          if (problem !== 'cloud' || problemDetail !== clip(message, 120)) {
            logger.warn(`Reading the Jackery cloud failed: ${message}`);
          }
          problem = 'cloud';
          problemDetail = clip(message, 120);
          refreshWidgets();
        }
      }
      await reportStatus();
      schedule();
    })().finally(() => {
      running = null;
    });
    return running;
  }

  /**
   * @description Plan the next reading.
   * @param {number} [delay] - In ms (default: by the state of the link).
   */
  function schedule(delay) {
    if (!clock) return;
    if (timer !== null) clearTimeout(timer);
    let wait = delay ?? (link.connected() ? POLL_LIVE_MS : POLL_MS);
    if (problem === 'session') wait = Math.max(1000, loginAfter - now());
    if (problem === 'credentials' || problem === 'account') wait = POLL_LIVE_MS;
    timer = setTimeout(() => {
      timer = null;
      track(read(), 'Reading');
    }, wait);
    timer.unref?.();
  }

  // --- Live messages ------------------------------------------------------------

  /**
   * @description A message of the broker.
   * @param {Buffer|string} payload - The MQTT payload.
   */
  async function onMessage(payload) {
    const message = parseMessage(payload);
    if (!message) return;
    const station = stations.get(message.sn);
    if (!station) return;
    if (message.type === 'online') {
      await apply(station, {}, message.body.online, false);
    } else {
      await apply(station, message.body, true, false);
      for (const waiter of [...waiters]) {
        if (waiter.sn === message.sn && message.body[waiter.key] !== undefined) {
          waiters.delete(waiter);
          clearTimeout(waiter.timeout);
          waiter.resolve(Number(message.body[waiter.key]));
        }
      }
    }
    scheduleFlush();
    refreshWidgets();
  }

  // --- Commands -------------------------------------------------------------------

  /**
   * @description Wait for the station to report a property.
   * @param {string} sn - The station.
   * @param {string} key - The property.
   * @returns {{promise: Promise<number|null>, cancel: Function}} The value
   *   reported, null after confirmMs.
   */
  function waitFor(sn, key) {
    let waiter;
    const promise = new Promise((resolve) => {
      waiter = { sn, key, resolve, timeout: null };
      waiters.add(waiter);
    });
    const timeout = setTimeout(() => {
      if (waiters.delete(waiter)) waiter.resolve(null);
    }, confirmMs);
    timeout.unref?.();
    waiter.timeout = timeout;
    return {
      promise,
      cancel: () => {
        clearTimeout(timeout);
        waiters.delete(waiter);
      },
    };
  }

  /**
   * @description Set a property of a station.
   * @param {object} station - The station.
   * @param {string} key - The property.
   * @param {number} value - The raw value.
   */
  async function command(station, key, value) {
    if (station.readOnly) {
      throw new Error('This power station is shared read-only with the Jackery account of Gladys');
    }
    if (!session || !link.connected()) {
      throw new Error('No live link to the Jackery cloud: the command cannot be sent now');
    }
    logger.info(`${stationName(station)}: ${key} -> ${value}`);
    const wait = waitFor(station.sn, key);
    try {
      await link.publish(commandOf(station.sn, key, value, now()));
    } catch (err) {
      wait.cancel();
      throw err;
    }
    const reported = await wait.promise;
    if (reported === value) {
      await flushStates();
      refreshWidgets();
      return;
    }
    // No confirmation: what does the cloud say?
    await readStation(station);
    await flushStates();
    refreshWidgets();
    if (int(station.properties, key) !== value) {
      throw new Error(`${stationName(station)} did not apply the change (offline or asleep?)`);
    }
  }

  /**
   * @description The station of a Gladys device.
   * @param {object} device - The device (external_id, params).
   * @returns {object} The station.
   */
  function stationOfDevice(device) {
    const found = list().find((station) => deviceIdOf(station) === device?.external_id);
    if (found) return found;
    const sn = (device?.params ?? []).find((param) => param.name === 'JACKERY_SN')?.value;
    if (sn && stations.has(sn)) return stations.get(sn);
    throw new Error(`Unknown Jackery power station: ${device?.external_id}`);
  }

  gladys.onSetValue(async (device, feature, value) => {
    const id = String(feature?.external_id ?? '');
    const key = id.slice(id.lastIndexOf(':') + 1);
    const definition = FEATURE_BY_KEY.get(key);
    if (!definition?.property) throw new Error(`Read-only feature: ${id}`);
    const station = stationOfDevice(device);
    const raw = definition.options
      ? rawOfOption(definition.property, value)
      : Number(value) >= 1
        ? 1
        : 0;
    await command(station, definition.property, raw);
  });

  // --- Configuration button -------------------------------------------------------

  gladys.onAction(ACTIONS.TEST, async () => {
    if (!config.email || !config.password) return all('statusNoAccount');
    refusedSignature = null;
    const lines = [];
    try {
      const had = session;
      const current = await ensureSession(problem === 'session');
      if (!current) {
        await reportStatus();
        return problem === 'credentials'
          ? all('statusCredentials', { error: problemDetail })
          : all('statusNoAccount');
      }
      // A new login ends the session of the phone app on the same account: say so.
      const loggedIn = current !== had && !current.reused;
      await listStations();
      lines.push((lang) =>
        t('testLogin', lang, { session: t(loggedIn ? 'sessionNew' : 'sessionReused', lang) }),
      );
      const names = list();
      if (names.length === 0) {
        lines.push((lang) => t('testNoStation', lang));
      } else {
        lines.push((lang) =>
          t('testStations', lang, {
            list: names
              .map((station) => {
                const notes = [modelName(station.modelCode, station.model)];
                if (station.online !== null)
                  notes.push(t(station.online ? 'online' : 'offline', lang));
                if (station.readOnly) notes.push(t('readOnlyShare', lang));
                return `${stationName(station)} (${notes.join(', ')})`;
              })
              .join(' ; '),
          }),
        );
      }
      lines.push((lang) =>
        t('testLive', lang, { state: t(link.connected() ? 'connected' : 'disconnected', lang) }),
      );
      track(read(), 'Reading');
    } catch (err) {
      if (err instanceof JackeryError && err.code === 'session') {
        await sessionLost();
        await reportStatus();
        return all((lang) =>
          t('statusSession', lang, {
            when: t('inMinutes', lang, { n: Math.ceil(RELOGIN_DELAYS_MS[0] / 60000) }),
          }),
        );
      }
      return all('statusCloud', { error: clip(err.message, 120) });
    }
    return all((lang) => lines.map((line) => line(lang)).join('\n'));
  });

  // --- Widget ---------------------------------------------------------------------

  /**
   * @description Remember the language of a widget request.
   * @param {string} lang - The language.
   */
  function rememberLanguage(lang) {
    if (!isLanguage(lang) || lang === language) return;
    const before = textLanguage();
    language = lang;
    gladys
      .setConfig({ [INTERNAL_KEYS.language]: lang })
      .catch((err) => logger.warn(`Unable to store the language: ${err.message}`));
    if (textLanguage() !== before) track(publishDiscovery(), 'Discovery');
  }

  gladys.onWidgetGet(WIDGETS.STATION, async ({ language: lang, settings } = {}) => {
    rememberLanguage(lang);
    return buildStationWidget({
      stations: list(),
      deviceIdOf,
      settings,
      problem: problem === 'account' ? null : problem,
      language: isLanguage(lang) ? lang : textLanguage(),
      now: now(),
    });
  });

  // --- Devices and configuration --------------------------------------------------

  gladys.onScanRequest(async () => {
    await read({ relist: true });
    await publishDiscovery({ force: true });
  });

  gladys.onDeviceCreated(async () => {
    // States sent before the device existed were dropped by Gladys;
    // publishChangedStates forgot them: publish them again.
    await flushStates();
    refreshWidgets();
  });

  gladys.onDeviceUpdated(async () => {
    await flushStates();
  });

  /**
   * @description Apply a configuration (start-up and changes).
   * @param {object} raw - The raw configuration.
   * @param {boolean} startup - At start-up.
   */
  async function applyConfig(raw, startup) {
    const previous = { ...config, language: textLanguage() };
    config = normalizeConfig(raw);
    language = readLanguage(raw, language);
    const moved = signatureOf(previous) !== signatureOf(config);
    if (moved && !startup) {
      link.stop();
      session = null;
      problem = null;
      refusedSignature = null;
      loginAfter = 0;
      sessionLosses = 0;
      sessionLostFired = false;
      if (previous.email !== config.email) {
        stations.clear();
        listedAt = -Infinity;
      }
    }
    if (!startup && textLanguage() !== previous.language) await publishDiscovery({ force: true });
    if (startup || moved) {
      await read({ relist: true });
    } else {
      await reportStatus();
    }
    refreshWidgets();
  }

  gladys.onConfigUpdated(async (raw) => {
    await applyConfig(raw, false);
  });

  gladys.on('connected', async () => {
    lastStatus = null;
    lastDiscovery = null;
    await applyConfig(gladys.config ?? {}, true);
  });

  const stop = () => {
    if (timer !== null) clearTimeout(timer);
    if (flushTimer !== null) clearTimeout(flushTimer);
    timer = null;
    flushTimer = null;
    link.stop();
  };

  gladys.handleShutdown(async (signal) => {
    logger.info(`Received ${signal} -> graceful shutdown`);
    stop();
    state.save();
  });

  return {
    read,
    stop,
    state,
    link,
    stations: () => list(),
    problem: () => problem,
    session: () => (session ? { ...session } : null),
    flushStates,
    onMessage,
    idle: async () => {
      while (pending.size > 0 || running) {
        await Promise.all([...pending, running]);
      }
    },
  };
}

export {
  ACTIONS,
  POLL_LIVE_MS,
  POLL_MS,
  LIST_MS,
  RELOGIN_DELAYS_MS,
  TOKEN_MARGIN_MS,
  CONFIRM_MS,
  LINK_RETRY_MS,
  createApp,
};
