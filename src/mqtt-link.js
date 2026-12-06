// -----------------------------------------------------------------------------
// The real-time link to the Jackery cloud: its MQTT broker
// (mqtts://emqx.jackeryapp.com:8883, certificate of the Jackery CA, bundled
// with the app), as the app connects to it:
//   - client id `<userId>@APP`, user name `<userId>@<macId>`, password derived
//     from mqttPassWord (jackery-api.js), keepalive 10 s;
//   - subscribe to `hb/app/<userId>/device`: property changes and online /
//     offline events of every power station of the account;
//   - publish the commands to `hb/app/<userId>/command`, QoS 1.
//
// The broker admits one connection per client id: the phone app logged in on
// the same account takes it back. The link reconnects by itself, waiting
// longer after a connection that did not hold (5 s, 30 s, 2 min, then
// 5 min), and starts again from 5 s after 5 minutes connected.
// -----------------------------------------------------------------------------

import mqtt from 'mqtt';
import { mqttPassword } from './jackery-api.js';

const MQTT_URL = 'mqtts://emqx.jackeryapp.com:8883';
const RECONNECT_DELAYS_MS = [5000, 30000, 120000, 300000];
const STABLE_MS = 5 * 60 * 1000;
const PUBLISH_TIMEOUT_MS = 10000;

// Self-signed CA of the Jackery broker (res/raw/ca.crt of the app, valid to 2077).
const JACKERY_CA = `-----BEGIN CERTIFICATE-----
MIIDtTCCAp2gAwIBAgIJAPvYSRLMmPACMA0GCSqGSIb3DQEBCwUAMHAxCzAJBgNV
BAYTAkNOMRIwEAYDVQQIDAlHdWFuZ2RvbmcxETAPBgNVBAcMCFNoZW56aGVuMRQw
EgYDVQQKDAtqYWNrZXJ5LmNvbTELMAkGA1UECwwCY2ExFzAVBgNVBAMMDmNhLmph
Y2tlcnkuY29tMCAXDTIyMTIyMzEwMTc0N1oYDzIwNzcwOTI1MTAxNzQ3WjBwMQsw
CQYDVQQGEwJDTjESMBAGA1UECAwJR3Vhbmdkb25nMREwDwYDVQQHDAhTaGVuemhl
bjEUMBIGA1UECgwLamFja2VyeS5jb20xCzAJBgNVBAsMAmNhMRcwFQYDVQQDDA5j
YS5qYWNrZXJ5LmNvbTCCASIwDQYJKoZIhvcNAQEBBQADggEPADCCAQoCggEBAOrf
QltVp+PDphQ20tfQbCh/YlqIAK8VkIcYXq7DlVsX1HGl5x+6UkEahzLRtZFaWRkH
HiHSvol8I+cvq6BHte0VsjKAzl7Mae7P/UyQXwpgNa+hliZHoEqflghzYvxjlZeP
eOGGcHxg1p2M8+PeNWkX5VkVTSYi/abDz86+D5y1gq7S8n+tYk1WhKFHvIrfX3nN
4QXfDO7vAQMd1uc6YdDqRanWjxIgOSDk9B+Mblz0TxCR+hnuDDQpAE4ONjByjArS
MC/QS8BIq/TL6nixzA8y0vOHySmuOLfuhFpNoO2mujhBGN/Dmq/pZwmsKSK91PxE
dn3YO8N8q7flHd/Qw4UCAwEAAaNQME4wHQYDVR0OBBYEFL/rQk0x4WclVgw3WLsl
YH3k0dvgMB8GA1UdIwQYMBaAFL/rQk0x4WclVgw3WLslYH3k0dvgMAwGA1UdEwQF
MAMBAf8wDQYJKoZIhvcNAQELBQADggEBALZM+xA4bUnO/7/0giZ3xUPEKzwFDp4G
5UPI/5grLYxp38t2M84tlJ94W/HKH+f1CYbJ6m28dSZfWtnRzQ3Tgq0whrsmYiK9
1Txcl3HPBiL7yAn3yE8DjHV+S2eSnN0o26/rcXCe+9bghSqqGaVDOJyk+Fm4l17e
Hzx99PvPGkpGUglun3UEp/Vp5ZUl9uDYT813HJ9jK80i1MDlzBJWmg7gzh27/Qls
UJLtYvgsxiBKAnK8YkAyu51Jm8uLz1BZ1RANf22vv0QUTW+SGdgc5Q1h610G9N1i
4BaijfWnto9ka32QKgZA0gHXsT3wiwdbEow0lp7y40aiXq4kazDT7ws=
-----END CERTIFICATE-----
`;

/**
 * @description Create the link (not connected until `start`).
 * @param {object} options - Options.
 * @param {Function} options.onMessage - `(payload: Buffer) => void`.
 * @param {Function} [options.onState] - `({ connected, refused }) => void`:
 *   connected or not; `refused` when the broker refused the credentials.
 * @param {Function} [options.connect] - mqtt.connect (tests).
 * @param {string} [options.url] - Broker URL (tests).
 * @param {Function} [options.now] - `() => ms` (tests).
 * @param {Function} [options.setTimer] - setTimeout (tests).
 * @param {Function} [options.clearTimer] - clearTimeout (tests).
 * @param {object} [options.logger] - Logger.
 * @returns {object} `{ start, stop, connected, publish }`.
 */
function createMqttLink({
  onMessage,
  onState = () => {},
  connect = mqtt.connect,
  url = MQTT_URL,
  now = () => Date.now(),
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  logger = null,
}) {
  let client = null;
  let session = null;
  let attempt = 0;
  let connectedAt = null;
  let retry = null;
  let isConnected = false;

  const topics = () => ({
    device: `hb/app/${session.userId}/device`,
    command: `hb/app/${session.userId}/command`,
  });

  function setConnected(value, refused = false) {
    if (isConnected === value && !refused) return;
    isConnected = value;
    onState({ connected: value, refused });
  }

  function closeClient() {
    if (retry !== null) {
      clearTimer(retry);
      retry = null;
    }
    if (client) {
      const old = client;
      client = null;
      old.removeAllListeners();
      old.on('error', () => {});
      old.end(true);
    }
  }

  function scheduleReconnect() {
    if (!session || retry !== null) return;
    if (connectedAt !== null && now() - connectedAt >= STABLE_MS) attempt = 0;
    const delay = RECONNECT_DELAYS_MS[Math.min(attempt, RECONNECT_DELAYS_MS.length - 1)];
    attempt += 1;
    retry = setTimer(() => {
      retry = null;
      open();
    }, delay);
    retry?.unref?.();
  }

  function open() {
    closeClient();
    if (!session) return;
    const username = `${session.userId}@${session.macId}`;
    let password;
    try {
      password = mqttPassword(username, session.mqttPassWord);
    } catch (err) {
      logger?.warn(`MQTT not started: ${err.message}`);
      setConnected(false, true);
      return;
    }
    const current = connect(url, {
      clientId: `${session.userId}@APP`,
      username,
      password,
      ca: JACKERY_CA,
      keepalive: 10,
      reconnectPeriod: 0,
      connectTimeout: 15000,
      clean: true,
    });
    client = current;
    current.on('connect', () => {
      if (client !== current) return;
      connectedAt = now();
      current.subscribe(topics().device, { qos: 1 }, (err) => {
        if (err) logger?.warn(`MQTT subscription refused: ${err.message}`);
      });
      setConnected(true);
    });
    current.on('message', (topic, payload) => {
      if (client !== current || topic !== topics().device) return;
      onMessage(payload);
    });
    current.on('error', (err) => {
      if (client !== current) return;
      // CONNACK 3 (server unavailable: what the Jackery broker answers to
      // unknown credentials), 4 (bad user name or password), 5 (not
      // authorized): no reconnection with the same credentials.
      if (err?.code === 3 || err?.code === 4 || err?.code === 5) {
        logger?.warn(`MQTT credentials refused by the Jackery broker (${err.code})`);
        closeClient();
        setConnected(false, true);
        return;
      }
      logger?.debug?.(`MQTT error: ${err?.message ?? err}`);
    });
    current.on('close', () => {
      if (client !== current) return;
      setConnected(false);
      scheduleReconnect();
    });
  }

  return {
    /**
     * @description Connect (again) with a session.
     * @param {{userId: string, macId: string, mqttPassWord: string}} next - Session.
     */
    start(next) {
      session = { ...next };
      attempt = 0;
      connectedAt = null;
      open();
    },
    /** @description Disconnect for good. */
    stop() {
      session = null;
      closeClient();
      setConnected(false);
    },
    /** @returns {boolean} Connected to the broker. */
    connected: () => isConnected && client !== null,
    /** @returns {boolean} Connected, connecting or waiting to reconnect. */
    active: () => client !== null || retry !== null,
    /**
     * @description Publish a command (QoS 1: resolved on the broker's ack).
     * @param {object} message - The command (jackery.js commandOf).
     * @returns {Promise<void>} Acknowledged.
     */
    publish(message) {
      if (!client || !isConnected || !session) {
        return Promise.reject(new Error('Not connected to the Jackery broker'));
      }
      const target = client;
      return new Promise((resolve, reject) => {
        const timer = setTimer(
          () => reject(new Error('No acknowledgement from the Jackery broker')),
          PUBLISH_TIMEOUT_MS,
        );
        target.publish(topics().command, JSON.stringify(message), { qos: 1 }, (err) => {
          clearTimer(timer);
          if (err) reject(err);
          else resolve();
        });
      });
    },
  };
}

export { MQTT_URL, JACKERY_CA, RECONNECT_DELAYS_MS, STABLE_MS, createMqttLink };
