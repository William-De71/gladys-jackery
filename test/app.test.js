// The whole integration against the fake Gladys of the SDK, the made-up
// Jackery cloud on 127.0.0.1 and a fake live link (test/helpers/cloud.js):
// devices, states, live pushes, commands and their confirmation, the session
// (reuse, end, wait before logging in again), the triggers, the widget, the
// Configuration screen.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createApp, RELOGIN_DELAYS_MS, TOKEN_MARGIN_MS } from '../src/app.js';
import { createJackeryClient } from '../src/jackery-api.js';
import { LANGUAGES } from '../src/i18n.js';
import { startFakeCloud, fakeLink, STATION } from './helpers/cloud.js';

const T0 = Date.parse('2026-12-06T09:00:00Z');
const DEVICE = 'ext:test-integration:station:HTE1172000A12345';
const F = (key) => `${DEVICE}:${key}`;

async function start(
  t,
  { config = {}, created = true, statePath = null, before = () => {}, server: given = null } = {},
) {
  const server = given ?? (await startFakeCloud());
  if (!given) t.after(() => server.close());
  before(server);
  const live = fakeLink();
  const clock = { now: T0 };
  const gladys = createFakeGladys({
    config: { email: 'gladys@example.com', password: 'secret', language: 'en', ...config },
  });
  const app = createApp(gladys, {
    api: createJackeryClient({ apiBase: server.apiBase }),
    createLink: live.create,
    now: () => clock.now,
    confirmMs: 30,
    statePath,
    clock: false,
    timezone: 'Europe/Paris',
  });
  await gladys.connect();
  await app.idle();
  if (created) {
    for (const device of gladys.fake.discoveredDevices) await gladys.fake.deviceCreated(device);
    await app.idle();
  }
  const read = async (ms = 60000) => {
    clock.now += ms;
    await app.read();
    await app.idle();
  };
  const push = async (body, messageType = 'DevicePropertyChange') => {
    live.push({ deviceSn: STATION.devSn, messageType, body });
    await app.idle();
  };
  const events = (key) => gladys.fake.sceneEvents.filter((e) => e.key === key).map((e) => e.data);
  const device = () => gladys.fake.discoveredDevices.find((d) => d.external_id === DEVICE);
  const feature = (key) => device().features.find((f) => f.external_id === F(key));
  // Resolves with the ack; rejects with the error the user would see.
  const setValue = async (key, value) => {
    const ack = await gladys.fake.setValue(device(), feature(key), value);
    await app.idle();
    if (!ack.success) throw new Error(ack.error);
    return ack;
  };
  const widget = async (key, options) => {
    const ack = await gladys.fake.widgetGet(key, options);
    await app.idle();
    assert.equal(ack.success, true, ack.error);
    return ack.data.content;
  };
  return {
    gladys,
    app,
    server,
    live,
    clock,
    read,
    push,
    events,
    device,
    feature,
    setValue,
    widget,
  };
}

test('logs in, offers the station with the features it reports, states of the created device', async (t) => {
  const { gladys, device, feature, server, live } = await start(t);
  assert.equal(server.cloud.logins, 1);
  assert.equal(live.fake.starts, 1);
  assert.equal(live.fake.session.userId, '1947774732782673920');
  assert.equal(device().name, 'Garage');
  assert.equal(device().model, 'Explorer 1000 Plus');
  assert.equal(device().should_poll, false);
  assert.equal(device().features.length, 22);
  assert.deepEqual(
    feature('light').supported_options.map((o) => [o.value, o.label]),
    [
      ['off', 'Off'],
      ['low', 'Low'],
      ['high', 'High'],
      ['sos', 'SOS'],
    ],
  );
  assert.equal(gladys.fake.lastState(F('battery')), 64);
  assert.equal(gladys.fake.lastState(F('charging')), 1);
  assert.equal(gladys.fake.lastState(F('battery-temperature')), 21.5);
  assert.equal(gladys.fake.lastState(F('solar-power')), 120);
  assert.equal(gladys.fake.lastState(F('time-left')), 5994);
  assert.equal(gladys.fake.lastState(F('ac-output')), 1);
  assert.equal(gladys.fake.lastState(F('battery-protection')), 'eco');
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.match(
    gladys.fake.connectionStatus.message.fr,
    /1 station\(s\) électrique\(s\), mises à jour en direct/,
  );
  assert.equal(gladys.fake.sceneEvents.length, 0, 'the first reading fires nothing');
});

test('a station that reports less gets fewer features (Explorer 240: no car, no AC input power)', async (t) => {
  const { device } = await start(t, {
    before: (server) => {
      server.cloud.properties[STATION.devId] = {
        rb: 80,
        ip: 0,
        op: 12,
        it: 0,
        ot: 40,
        oac: 0,
        odcu: 1,
        lm: 1,
      };
    },
  });
  assert.deepEqual(
    device().features.map((f) => f.external_id.split(':').pop()),
    [
      'battery',
      'charging',
      'input-power',
      'output-power',
      'time-to-full',
      'time-left',
      'ac-output',
      'usb-output',
      'light',
    ],
  );
});

test('no state for a device the user did not create', async (t) => {
  const { gladys } = await start(t, { created: false });
  assert.equal(gladys.fake.states.length, 0);
});

test('live pushes update the states; online / offline events fire connection_changed', async (t) => {
  const { gladys, push, events } = await start(t);
  await push({ rb: 65, ip: 450, messageId: 12 });
  assert.equal(gladys.fake.lastState(F('battery')), 65);
  assert.equal(gladys.fake.lastState(F('input-power')), 450);
  await push({ online: 0 }, 'DeviceOnlineChange');
  await push({ online: 1 }, 'DeviceOnlineChange');
  assert.deepEqual(
    events('connection_changed').map((e) => [e.state, e.device, e.station]),
    [
      ['offline', DEVICE, 'Garage'],
      ['online', DEVICE, 'Garage'],
    ],
  );
});

test('errors and alarms fire once per transition', async (t) => {
  const { push, events, read, server } = await start(t);
  await push({ ec: 31 });
  await push({ ec: 31, op: 90 });
  await push({ ta: 2 });
  await push({ ta: 2 });
  server.cloud.properties[STATION.devId] = { ...server.cloud.properties[STATION.devId], pal: 1 };
  await read();
  assert.deepEqual(
    events('error_raised').map((e) => [e.code, e.device]),
    [[31, DEVICE]],
  );
  assert.deepEqual(
    events('alarm_raised').map((e) => [e.kind, e.code]),
    [
      ['temperature', 2],
      ['power', 1],
    ],
  );
});

test('commands: the confirmed value, never an optimistic one', async (t) => {
  const { gladys, live, setValue } = await start(t);
  await setValue('ac-output', 0);
  assert.deepEqual(live.fake.published.at(-1).body, { oac: 0 });
  assert.equal(live.fake.published.at(-1).actionId, 4);
  assert.equal(gladys.fake.lastState(F('ac-output')), 0);
  await setValue('light', 'sos');
  assert.deepEqual(live.fake.published.at(-1).body, { lm: 3 });
  assert.equal(gladys.fake.lastState(F('light')), 'sos');
  await setValue('ac-input', 0);
  assert.deepEqual(live.fake.published.at(-1).body, { iac: 0 });
});

test('commands: no confirmation -> the cloud is asked; a station that did nothing fails', async (t) => {
  const { gladys, live, setValue, server } = await start(t);
  live.fake.answer = () => null;
  // The cloud shows the change: fine.
  server.cloud.properties[STATION.devId].odcu = 0;
  await setValue('usb-output', 0);
  assert.equal(gladys.fake.lastState(F('usb-output')), 0);
  // The cloud does not: an error for the user.
  await assert.rejects(setValue('ups', 0), /did not apply the change/);
  assert.equal(gladys.fake.lastState(F('ups')), 1);
});

test('commands refused: no live link, read-only share, read-only feature, unknown option', async (t) => {
  const { live, setValue, app } = await start(t);
  await assert.rejects(setValue('battery', 1), /Read-only feature/);
  await assert.rejects(setValue('light', 'disco'), /Unknown option/);
  live.link.stop();
  await assert.rejects(setValue('ac-output', 1), /No live link/);
  live.link.start({});
  app.stations()[0].readOnly = true;
  await assert.rejects(setValue('ac-output', 1), /shared read-only/);
});

test('session taken by another login: lost event, waits, logs in again, back event', async (t) => {
  const { gladys, server, read, events, clock, app, live } = await start(t);
  server.kick();
  await read();
  assert.equal(app.problem(), 'session');
  assert.deepEqual(events('session_changed'), [{ state: 'lost' }]);
  assert.equal(live.fake.connected, false);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /Another login on this account/);
  // Not before the delay: the phone keeps its session.
  await read(60000);
  assert.equal(server.cloud.logins, 1);
  clock.now += RELOGIN_DELAYS_MS[0];
  await read(0);
  assert.equal(server.cloud.logins, 2);
  assert.equal(app.problem(), null);
  assert.deepEqual(events('session_changed'), [{ state: 'lost' }, { state: 'back' }]);
  assert.equal(live.fake.connected, true);
  // Taken again at once: the wait grows.
  server.kick();
  await read();
  server.kick();
  clock.now += RELOGIN_DELAYS_MS[0];
  await read(0);
  assert.equal(app.problem(), null, 'second delay reached? no: reset after a good reading');
});

test('the session is kept in /data and reused after a restart; a stale one is replaced', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'jackery-'));
  const statePath = join(dir, 'state.json');
  const server = await startFakeCloud();
  t.after(() => server.close());
  await start(t, { statePath, server });
  assert.equal(server.cloud.logins, 1);
  assert.equal((statSync(statePath).mode & 0o777).toString(8), '600');
  const saved = JSON.parse(readFileSync(statePath, 'utf8'));
  assert.ok(!JSON.stringify(saved).includes('gladys@example.com'), 'the e-mail is not stored');
  assert.match(saved.macId, /^02:/);
  // Restart: same token, no login.
  await start(t, { statePath, server });
  assert.equal(server.cloud.logins, 1);
  // The phone logged in while Gladys was stopped: one login at start-up.
  server.kick();
  const { app } = await start(t, { statePath, server });
  assert.equal(server.cloud.logins, 2);
  assert.equal(app.problem(), null);
  // Another account: its own session.
  await start(t, { statePath, server, config: { email: 'other@example.com' } });
  assert.equal(server.cloud.logins, 3);
  assert.equal(JSON.parse(readFileSync(statePath, 'utf8')).macId, saved.macId);
});

test('a token close to its end is replaced at start-up', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'jackery-'));
  const statePath = join(dir, 'state.json');
  const server = await startFakeCloud();
  t.after(() => server.close());
  server.cloud.tokenExp = Math.floor((T0 + TOKEN_MARGIN_MS / 2) / 1000);
  await start(t, { statePath, server });
  await start(t, { statePath, server });
  assert.equal(server.cloud.logins, 2);
});

test('login refused: shown, no retry until the configuration changes', async (t) => {
  const { gladys, server, read, app } = await start(t, {
    before: (s) => {
      s.cloud.loginRefused = true;
    },
  });
  assert.equal(app.problem(), 'credentials');
  assert.match(
    gladys.fake.connectionStatus.message.fr,
    /Jackery a refusé la connexion : Account doesn’t exist/,
  );
  const before = server.requests.length;
  await read();
  assert.equal(server.requests.length, before, 'no new login with the same credentials');
  server.cloud.loginRefused = false;
  await gladys.fake.configUpdated({ ...gladys.fake.config, password: 'fixed' });
  await app.idle();
  assert.equal(app.problem(), null);
});

test('cloud down: status, then back', async (t) => {
  const { gladys, server, read, app } = await start(t);
  server.cloud.down = true;
  await read();
  assert.equal(app.problem(), 'cloud');
  assert.match(
    gladys.fake.connectionStatus.message.en,
    /does not answer: Jackery cloud answered HTTP 502/,
  );
  server.cloud.down = false;
  await read();
  assert.equal(app.problem(), null);
});

test('no account typed: asks for one, never calls the cloud', async (t) => {
  const { gladys, server } = await start(t, { config: { email: '', password: '' } });
  assert.match(gladys.fake.connectionStatus.message.en, /Type the e-mail address/);
  assert.equal(server.requests.length, 0);
});

test('an account without station says how to share one', async (t) => {
  const { gladys } = await start(t, {
    before: (s) => {
      s.cloud.owned = [];
    },
  });
  assert.match(gladys.fake.connectionStatus.message.en, /no power station\. Share yours/);
  assert.equal(gladys.fake.discoveredDevices.length, 0);
});

test('Test the connection', async (t) => {
  const { gladys, app } = await start(t);
  const result = await gladys.fake.action('test_connection');
  await app.idle();
  assert.equal(result.success, true, result.error);
  assert.match(result.data.message.en, /Login: OK \(session in use\)/);
  assert.match(result.data.message.fr, /Garage \(Explorer 1000 Plus, en ligne\)/);
  assert.match(result.data.message.de, /Live-Verbindung \(MQTT\): verbunden/);
});

test('widget: every language, budget, settings, problems', async (t) => {
  const { push, read, server, widget } = await start(t);
  for (const language of LANGUAGES) {
    const content = await widget('station', { language, settings: { device: DEVICE } });
    assert.deepEqual(validateWidgetContent(content), [], language);
    assert.equal(content.components[0].type, 'gauge');
  }
  const content = await widget('station', { language: 'fr' });
  const tiles = content.components.filter((c) => c.type === 'value');
  assert.deepEqual(
    tiles.map((c) => [c.label, c.value, c.unit]),
    [
      ['Entrée', 420, 'W'],
      ['Sortie', 85, 'W'],
      ['Solaire', 120, 'W'],
      ['Pleine dans', '1,8', 'h'],
    ],
  );
  const status = content.components.find((c) => c.type === 'status');
  assert.deepEqual(status.items.map((row) => [row.label, row.value]).slice(0, 4), [
    ['Sortie secteur (AC)', 'Allumée'],
    ['Sortie DC', 'Éteinte'],
    ['Sortie USB', 'Allumée'],
    ['Sortie allume-cigare', 'Éteinte'],
  ]);
  await push({ online: 0 }, 'DeviceOnlineChange');
  let offline = await widget('station', { language: 'en' });
  assert.match(offline.components[0].text, /offline/);
  server.kick();
  await read();
  offline = await widget('station', { language: 'en' });
  assert.match(offline.components[0].text, /Another login/);
  assert.deepEqual(validateWidgetContent(offline), []);
});

test('widget before any station, and with refused credentials', async (t) => {
  const { widget } = await start(t, {
    before: (s) => {
      s.cloud.loginRefused = true;
    },
  });
  const content = await widget('station', { language: 'es' });
  assert.match(content.components[0].text, /Jackery rechazó/);
  assert.deepEqual(validateWidgetContent(content), []);
});

test('the language of the dashboard renames the features', async (t) => {
  const { gladys, feature, widget } = await start(t, { config: { language: 'auto' } });
  assert.match(feature('ac-output').name, /Sortie secteur/, 'guessed from Europe/Paris');
  await widget('station', { language: 'de' });
  assert.match(feature('ac-output').name, /AC-Ausgang/);
  assert.equal(gladys.fake.config.last_language, 'de');
});

test('a scan lists the stations again', async (t) => {
  const { gladys, server, app } = await start(t);
  server.cloud.owned.push({ devId: '9', devSn: 'SN9', devName: 'Explorer 240', modelCode: 10 });
  server.cloud.properties['9'] = { rb: 20, op: 5 };
  await gladys.fake.scanRequest();
  await app.idle();
  assert.equal(gladys.fake.discoveredDevices.length, 2);
});
