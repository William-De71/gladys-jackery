// A made-up Jackery cloud on 127.0.0.1 (the HTTP API of the app) and a fake
// live link, for the tests: never the real cloud.
//
// The HTTP server answers like iot.jackeryapp.com/v1: 200 with a `code` in
// the body (0 fine, 1 login refused, 10403 session ended). It cannot decrypt
// the login (the RSA key of Jackery is not ours): `loginRefused` decides.

import http from 'node:http';

// A JWT whose payload says exp (seconds); the signature is not checked.
const jwt = (exp) =>
  `x.${Buffer.from(JSON.stringify({ exp, sub: 'gladys' })).toString('base64url')}.y`;

const STATION = {
  devId: '1950000000000000001',
  devSn: 'HTE1172000A12345',
  devName: 'Explorer 1000 Plus',
  devNickname: 'Garage',
  modelCode: 5,
  devModel: 'HTE0541000A',
};

/**
 * @description Properties of an Explorer 1000 Plus, charging on solar and AC.
 * @returns {object} Raw properties.
 */
const properties = () => ({
  rb: 64,
  bt: 215,
  bs: 1,
  ip: 420,
  op: 85,
  it: 18,
  ot: 999,
  oac: 1,
  odc: 0,
  odcu: 1,
  odcc: 0,
  iac: 1,
  idc: 1,
  lm: 0,
  cs: 0,
  lps: 1,
  sfc: 0,
  ups: 1,
  sltb: 1,
  acip: 300,
  cip: 0,
  acov: 2301,
  acohz: 50,
  ec: 0,
  ta: 0,
  pal: 0,
});

/**
 * @description Start the made-up cloud.
 * @returns {Promise<object>} `{ apiBase, cloud (state), requests, close }`.
 */
async function startFakeCloud() {
  const cloud = {
    loginRefused: false,
    logins: 0,
    tokenExp: Math.floor(Date.parse('2027-01-05T09:00:00Z') / 1000),
    validTokens: new Set(),
    owned: [{ ...STATION }],
    shares: [],
    sharedDevices: {},
    properties: { [STATION.devId]: properties() },
    online: { [STATION.devId]: 1 },
    down: false,
  };
  const requests = [];

  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      const url = new URL(req.url, 'http://127.0.0.1');
      requests.push({
        method: req.method,
        path: url.pathname,
        query: url.searchParams,
        body: raw,
        headers: req.headers,
      });
      const send = (body, status = 200) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(body));
      };
      if (cloud.down) return send({}, 502);
      if (url.pathname === '/v1/auth/login' && req.method === 'POST') {
        if (!url.searchParams.get('aesEncryptData') || !url.searchParams.get('rsaForAesKey')) {
          return send({ code: 1, msg: 'Mandatory parameter is null.', token: '', data: null });
        }
        if (cloud.loginRefused) {
          return send({ code: 1, msg: 'Account doesn’t exist', token: '', data: null });
        }
        cloud.logins += 1;
        const token = jwt(cloud.tokenExp + cloud.logins);
        // One session per account: a login ends the previous ones.
        cloud.validTokens = new Set([token]);
        return send({
          code: 0,
          msg: 'SUCCESS',
          token,
          data: {
            userId: '1947774732782673920',
            mqttPassWord: Buffer.alloc(32, cloud.logins).toString('base64'),
          },
        });
      }
      if (!cloud.validTokens.has(req.headers.token)) {
        return send({ code: 10403, msg: 'Invalid session, please login again', data: null });
      }
      if (url.pathname === '/v1/device/bind/list') {
        if (req.headers.app_version_code !== '107') return send({ code: 10600, msg: 'headers' });
        return send({ code: 0, data: cloud.owned.length ? cloud.owned : null });
      }
      if (url.pathname === '/v1/device/bind/shared') {
        return send({ code: 0, data: { receive: cloud.shares, share: [] } });
      }
      if (url.pathname === '/v1/device/bind/share/list' && req.method === 'POST') {
        const form = new URLSearchParams(raw);
        return send({ code: 0, data: cloud.sharedDevices[form.get('bindUserId')] ?? [] });
      }
      if (url.pathname === '/v1/device/property') {
        const id = url.searchParams.get('deviceId');
        if (!cloud.properties[id]) return send({ code: 10002, msg: 'device not found' });
        return send({
          code: 0,
          data: {
            device: { id, onlineStatus: cloud.online[id] ?? 1, modelCode: 5 },
            properties: cloud.properties[id],
          },
        });
      }
      return send({ code: 404, msg: 'not found' }, 404);
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    apiBase: `http://127.0.0.1:${port}/v1`,
    cloud,
    requests,
    /** @description Another login on the account: the session of Gladys ends. */
    kick: () => cloud.validTokens.clear(),
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

/**
 * @description A fake live link (the interface of mqtt-link.js).
 * @returns {object} `{ create, link }`: `create` goes to createApp.
 */
function fakeLink() {
  const fake = {
    options: null,
    session: null,
    connected: false,
    starts: 0,
    published: [],
    // What the station answers to a command: (message) => properties | null.
    answer: (message) => message.body,
  };
  const link = {
    start(session) {
      fake.session = session;
      fake.starts += 1;
      fake.connected = true;
    },
    stop() {
      fake.session = null;
      fake.connected = false;
    },
    connected: () => fake.connected,
    active: () => fake.connected,
    async publish(message) {
      if (!fake.connected) throw new Error('Not connected to the Jackery broker');
      fake.published.push(message);
      const reply = fake.answer(message);
      if (reply) {
        setImmediate(() =>
          fake.options.onMessage(
            Buffer.from(
              JSON.stringify({
                deviceSn: message.deviceSn,
                messageType: 'DevicePropertyChange',
                body: reply,
              }),
            ),
          ),
        );
      }
    },
  };
  return {
    fake,
    link,
    create: (options) => {
      fake.options = options;
      return link;
    },
    /** @param {object} message - A message of the device topic. */
    push: (message) => fake.options.onMessage(Buffer.from(JSON.stringify(message))),
  };
}

export { STATION, properties, jwt, startFakeCloud, fakeLink };
