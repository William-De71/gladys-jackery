// The protocol without Gladys: the login encryption, the MQTT password, the
// readings of the properties, the commands and messages, the HTTP client
// against the made-up cloud, and the live link against a fake broker.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import {
  encryptLogin,
  mqttPassword,
  tokenExpiry,
  newMacId,
  createJackeryClient,
  JackeryError,
} from '../src/jackery-api.js';
import {
  readingsOf,
  minutesOf,
  commandOf,
  parseMessage,
  optionOf,
  rawOfOption,
  modelName,
  NO_TIME_MINUTES,
} from '../src/jackery.js';
import { createMqttLink, RECONNECT_DELAYS_MS } from '../src/mqtt-link.js';
import { startFakeCloud, properties, jwt, STATION } from './helpers/cloud.js';

test('login: AES-192 with the base64 of the key, the same 24 bytes under RSA', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 });
  const der = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const seed = Buffer.alloc(16, 9);
  const bean = {
    account: 'a@b.c',
    password: 'p',
    loginType: 2,
    registerAppId: 'com.hbxn.jackery',
    macId: 'm',
  };
  const { aesEncryptData, rsaForAesKey } = encryptLogin(bean, seed, der);
  const key = crypto.privateDecrypt(
    { key: privateKey, padding: crypto.constants.RSA_PKCS1_PADDING },
    Buffer.from(rsaForAesKey, 'base64'),
  );
  assert.equal(key.toString('utf8'), seed.toString('base64'));
  const decipher = crypto.createDecipheriv('aes-192-ecb', key, null);
  const plain = Buffer.concat([
    decipher.update(Buffer.from(aesEncryptData, 'base64')),
    decipher.final(),
  ]);
  assert.deepEqual(JSON.parse(plain.toString('utf8')), bean);
});

test('MQTT password: AES-256-CBC of the user name, IV = first 16 bytes of the key', () => {
  const key = Buffer.alloc(32, 7);
  const password = mqttPassword('42@02:00:00:00:00:01', key.toString('base64'));
  const decipher = crypto.createDecipheriv('aes-256-cbc', key, key.subarray(0, 16));
  const plain = Buffer.concat([decipher.update(Buffer.from(password, 'base64')), decipher.final()]);
  assert.equal(plain.toString('utf8'), '42@02:00:00:00:00:01');
  assert.throws(() => mqttPassword('x', 'c2hvcnQ='), JackeryError);
});

test('token expiry and installation id', () => {
  assert.equal(tokenExpiry(jwt(1800000000)), 1800000000 * 1000);
  assert.equal(tokenExpiry('not a jwt'), null);
  assert.match(newMacId(), /^02(:[0-9a-f]{2}){5}$/);
  assert.notEqual(newMacId(), newMacId());
});

test('readings: scales, solar, 999 sentinel, charging', () => {
  const readings = readingsOf(properties());
  assert.deepEqual(
    {
      battery: readings.battery,
      temperature: readings.temperature,
      solar: readings.solar,
      timeToFull: readings.timeToFull,
      timeLeft: readings.timeLeft,
      acVoltage: readings.acVoltage,
      charging: readings.charging,
    },
    {
      battery: 64,
      temperature: 21.5,
      solar: 120,
      timeToFull: 108,
      timeLeft: NO_TIME_MINUTES,
      acVoltage: 230.1,
      charging: true,
    },
  );
  assert.equal(minutesOf(0), 0);
  assert.equal(minutesOf(null), null);
  // Without bs: more in than out, and not full.
  assert.equal(readingsOf({ ip: 100, op: 20, rb: 50 }).charging, true);
  assert.equal(readingsOf({ ip: 100, op: 20, rb: 100 }).charging, false);
  assert.equal(readingsOf({ rb: 50 }).charging, null);
  assert.equal(readingsOf({ ip: 10 }).solar, null, 'no AC input reported: no solar');
  assert.equal(readingsOf({ rb: 120 }).battery, 100);
});

test('enumerations and commands', () => {
  assert.equal(optionOf('lm', 3), 'sos');
  assert.equal(optionOf('cs', 1), 'silent');
  assert.equal(optionOf('lps', 7), null);
  assert.equal(rawOfOption('lps', 'eco'), 1);
  assert.throws(() => rawOfOption('lm', 'disco'));
  assert.deepEqual(commandOf('SN1', 'oac', 1, 1700000000000), {
    deviceSn: 'SN1',
    id: 1700000000000,
    version: 0,
    messageType: 'DevicePropertyChange',
    actionId: 4,
    timestamp: 1700000000000,
    body: { oac: 1 },
  });
  assert.equal(commandOf('SN1', 'ups', 0, 1).actionId, 14);
  assert.throws(() => commandOf('SN1', 'rb', 1, 1), /Read-only/);
  assert.equal(modelName(5), 'Explorer 1000 Plus');
  assert.equal(modelName(99, 'HTE9'), 'HTE9');
  assert.equal(modelName(99), 'Jackery Explorer');
});

test('messages of the device topic', () => {
  const change = {
    deviceSn: 'SN1',
    messageType: 'DevicePropertyChange',
    body: { ip: 5, messageId: 3 },
  };
  assert.deepEqual(parseMessage(JSON.stringify(change)), {
    type: 'properties',
    sn: 'SN1',
    body: { ip: 5 },
  });
  // The broker's acknowledgement of a command carries only messageId.
  assert.equal(parseMessage(JSON.stringify({ ...change, body: { messageId: 0 } })), null);
  assert.deepEqual(
    parseMessage(
      JSON.stringify({ deviceSn: 'SN1', messageType: 'DeviceOnlineChange', body: { online: 0 } }),
    ),
    { type: 'online', sn: 'SN1', body: { online: false } },
  );
  assert.equal(
    parseMessage(
      JSON.stringify({ deviceSn: 'SN1', messageType: 'SubDevicePropertyChange', body: {} }),
    ),
    null,
  );
  assert.equal(parseMessage('not json'), null);
  assert.equal(
    parseMessage(JSON.stringify({ messageType: 'DevicePropertyChange', body: { ip: 1 } })),
    null,
  );
});

test('HTTP client: login, owned and shared stations, properties, session end', async (t) => {
  const server = await startFakeCloud();
  t.after(() => server.close());
  server.cloud.shares = [{ bindUserId: 77, level: 3, userName: 'alice' }];
  server.cloud.sharedDevices['77'] = [
    { devId: '2', devSn: 'SN2', devName: 'Explorer 240', modelCode: 10 },
  ];
  const api = createJackeryClient({ apiBase: server.apiBase });
  const session = await api.login('a@b.c', 'secret', '02:00:00:00:00:01');
  assert.equal(session.userId, '1947774732782673920');
  assert.ok(session.tokenExp > Date.parse('2027-01-01'));
  const login = server.requests.find((r) => r.path === '/v1/auth/login');
  assert.ok(login.query.get('aesEncryptData') && login.query.get('rsaForAesKey'));
  assert.equal(login.headers.platform, '2');

  const devices = await api.listDevices(session.token);
  assert.deepEqual(
    devices.map((d) => [d.sn, d.name, d.shared, d.readOnly]),
    [
      [STATION.devSn, 'Garage', false, false],
      ['SN2', 'Explorer 240', true, true],
    ],
  );
  const share = server.requests.find((r) => r.path === '/v1/device/bind/share/list');
  assert.equal(share.method, 'POST');
  assert.equal(new URLSearchParams(share.body).get('level'), '3');

  const reading = await api.readProperties(session.token, STATION.devId);
  assert.equal(reading.online, true);
  assert.equal(reading.properties.rb, 64);

  server.kick();
  await assert.rejects(
    api.readProperties(session.token, STATION.devId),
    (err) => err.code === 'session',
  );
  server.cloud.loginRefused = true;
  await assert.rejects(api.login('a@b.c', 'bad', 'm'), (err) => err.code === 'credentials');
  server.cloud.down = true;
  await assert.rejects(api.login('a@b.c', 'bad', 'm'), (err) => err.code === 'network');
});

test('HTTP client: an account without stations, an unknown station', async (t) => {
  const server = await startFakeCloud();
  t.after(() => server.close());
  server.cloud.owned = [];
  const api = createJackeryClient({ apiBase: server.apiBase });
  const { token } = await api.login('a@b.c', 'secret', 'm');
  assert.deepEqual(await api.listDevices(token), []);
  await assert.rejects(
    api.readProperties(token, 'nope'),
    (err) => err.code === 'api' && err.apiCode === 10002,
  );
});

/**
 * @description A fake mqtt.js client.
 * @returns {EventEmitter} The client.
 */
function fakeClient() {
  const client = new EventEmitter();
  client.subscriptions = [];
  client.published = [];
  client.ended = false;
  client.subscribe = (topic, options, callback) => {
    client.subscriptions.push(topic);
    callback?.(null);
  };
  client.publish = (topic, payload, options, callback) => {
    client.published.push({ topic, payload: JSON.parse(payload), qos: options.qos });
    callback?.(null);
  };
  client.end = () => {
    client.ended = true;
  };
  return client;
}

test('live link: credentials, topics, messages, publish, reconnection delays', async () => {
  const clients = [];
  const calls = [];
  const timers = [];
  const states = [];
  const messages = [];
  let clock = 0;
  const link = createMqttLink({
    onMessage: (payload) => messages.push(String(payload)),
    onState: (s) => states.push(s),
    connect: (url, options) => {
      calls.push({ url, options });
      const client = fakeClient();
      clients.push(client);
      return client;
    },
    now: () => clock,
    setTimer: (fn, ms) => {
      timers.push({ fn, ms });
      return timers.length;
    },
    clearTimer: () => {},
  });
  const key = Buffer.alloc(32, 1).toString('base64');
  link.start({ userId: '42', macId: '02:00:00:00:00:01', mqttPassWord: key });
  assert.equal(calls[0].url, 'mqtts://emqx.jackeryapp.com:8883');
  assert.equal(calls[0].options.clientId, '42@APP');
  assert.equal(calls[0].options.username, '42@02:00:00:00:00:01');
  assert.equal(calls[0].options.password, mqttPassword('42@02:00:00:00:00:01', key));
  assert.match(calls[0].options.ca, /BEGIN CERTIFICATE/);
  assert.equal(calls[0].options.reconnectPeriod, 0);

  clients[0].emit('connect');
  assert.deepEqual(clients[0].subscriptions, ['hb/app/42/device']);
  assert.equal(link.connected(), true);
  clients[0].emit('message', 'hb/app/42/device', Buffer.from('{"a":1}'));
  clients[0].emit('message', 'hb/app/42/notice', Buffer.from('{"b":1}'));
  assert.deepEqual(messages, ['{"a":1}']);

  await link.publish({ deviceSn: 'SN', body: { oac: 1 } });
  assert.deepEqual(clients[0].published[0], {
    topic: 'hb/app/42/command',
    payload: { deviceSn: 'SN', body: { oac: 1 } },
    qos: 1,
  });

  // Closed at once, again and again: the delays grow.
  clients[0].emit('close');
  assert.equal(link.connected(), false);
  assert.equal(timers.at(-1).ms, RECONNECT_DELAYS_MS[0]);
  timers.at(-1).fn();
  clients[1].emit('close');
  assert.equal(timers.at(-1).ms, RECONNECT_DELAYS_MS[1]);
  timers.at(-1).fn();
  // Connected for 5 minutes: the next reconnection is quick again.
  clients[2].emit('connect');
  clock += 6 * 60 * 1000;
  clients[2].emit('close');
  assert.equal(timers.at(-1).ms, RECONNECT_DELAYS_MS[0]);
  timers.at(-1).fn();

  // Credentials refused: no reconnection, `refused` reported.
  const timersBefore = timers.length;
  clients[3].emit(
    'error',
    Object.assign(new Error('Connection refused: Server unavailable'), { code: 3 }),
  );
  assert.deepEqual(states.at(-1), { connected: false, refused: true });
  assert.equal(link.active(), false);
  assert.equal(timers.length, timersBefore);
  await assert.rejects(link.publish({}), /Not connected/);

  link.start({ userId: '42', macId: 'm', mqttPassWord: key });
  link.stop();
  assert.equal(clients.at(-1).ended, true);
  assert.equal(link.active(), false);
});
