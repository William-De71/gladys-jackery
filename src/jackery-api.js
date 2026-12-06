// -----------------------------------------------------------------------------
// The HTTP client of the Jackery cloud (https://iot.jackeryapp.com/v1), the
// one the Jackery app uses. Not an official API: it may change.
//
//   - login: POST /auth/login, the credentials encrypted as the app does
//     (a random 16-byte key, base64 -> 24 characters used as an AES-192 key
//     for the JSON body, ECB; the same 24 characters encrypted with the RSA
//     key of the app). Answer: userId, mqttPassWord (the key of the MQTT
//     password) and token (a JWT valid about 30 days);
//   - devices: GET /device/bind/list (owned), GET /device/bind/shared then
//     POST /device/bind/share/list (shared with this account: level 2 full
//     control, 3 read-only);
//   - properties: GET /device/property?deviceId=… -> { device, properties }.
//
// The cloud answers 200 with a `code` in the body: 0 is fine; 10402 / 10403
// say the session ended (another login on the same account: Jackery allows
// one at a time); anything else is an error.
// -----------------------------------------------------------------------------

import crypto from 'node:crypto';

const API_BASE = 'https://iot.jackeryapp.com/v1';
const TIMEOUT_MS = 15000;
const SESSION_CODES = new Set([10402, 10403, 401, 1001, 1002]);

// The RSA public key of the Jackery app (1024 bits), for the login key.
const RSA_PUBLIC_KEY =
  'MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCVmzgJy/4XolxPnkfu32YtJqYGFLYqf9/rnVgURJED+8J9J3Pccd6+9L97/+7COZE5OkejsgOkqeLNC9C3r5mhpE4zk/HStss7Q8/5DqkGD1annQ+eoICo3oi0dITZ0Qll56Dowb8lXi6WHViVDdih/oeUwVJY89uJNtTWrz7t7QIDAQAB';

// The headers of the app: /device/bind/list refuses a request without them
// (code 10600).
const APP_HEADERS = {
  platform: '2',
  app_version: 'v1.0.7',
  app_version_code: '107',
  'Accept-Language': 'en',
  sys_version: `Node ${process.versions.node}`,
  device_model: `Gladys/${process.arch}`,
  network: 'wifi',
};

/**
 * @description An error of the Jackery cloud.
 *   code: `credentials` (the login is refused), `session` (the session ended:
 *   another login on the account), `network` (no answer), `api` (anything else).
 */
class JackeryError extends Error {
  constructor(message, code, apiCode = null) {
    super(message);
    this.name = 'JackeryError';
    this.code = code;
    this.apiCode = apiCode;
  }
}

/**
 * @description A MAC-like identifier of this installation (the app sends the
 *   phone's; the MQTT user name repeats it).
 * @returns {string} "02:xx:xx:xx:xx:xx" (locally administered).
 */
function newMacId() {
  const bytes = crypto.randomBytes(6);
  bytes[0] = 0x02;
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join(':');
}

/**
 * @description The encrypted login parameters.
 * @param {object} bean - `{ account, password, loginType, registerAppId, macId }`.
 * @param {Buffer} [seed] - The 16 random bytes (tests).
 * @param {string} [publicKey] - The RSA key, base64 DER (tests).
 * @returns {{aesEncryptData: string, rsaForAesKey: string}} Query parameters.
 */
function encryptLogin(bean, seed = crypto.randomBytes(16), publicKey = RSA_PUBLIC_KEY) {
  const key = Buffer.from(seed.toString('base64'), 'utf8'); // 24 bytes: AES-192
  const cipher = crypto.createCipheriv('aes-192-ecb', key, null);
  const body = Buffer.concat([cipher.update(JSON.stringify(bean), 'utf8'), cipher.final()]);
  const pem = `-----BEGIN PUBLIC KEY-----\n${publicKey}\n-----END PUBLIC KEY-----`;
  const wrapped = crypto.publicEncrypt(
    { key: pem, padding: crypto.constants.RSA_PKCS1_PADDING },
    key,
  );
  return { aesEncryptData: body.toString('base64'), rsaForAesKey: wrapped.toString('base64') };
}

/**
 * @description The expiry of a JWT.
 * @param {string} token - The token.
 * @returns {number|null} In ms, null when unreadable.
 */
function tokenExpiry(token) {
  try {
    const part = String(token).split('.')[1];
    const payload = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    return Number.isFinite(payload.exp) ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * @description The MQTT password: AES-256-CBC of the user name, the key being
 *   mqttPassWord (base64) and the IV its first 16 bytes.
 * @param {string} username - `<userId>@<macId>`.
 * @param {string} mqttPassWord - From the login.
 * @returns {string} Base64.
 */
function mqttPassword(username, mqttPassWord) {
  const key = Buffer.from(String(mqttPassWord), 'base64');
  if (key.length !== 32)
    throw new JackeryError('Unexpected MQTT key from the Jackery cloud', 'api');
  const cipher = crypto.createCipheriv('aes-256-cbc', key, key.subarray(0, 16));
  return Buffer.concat([cipher.update(username, 'utf8'), cipher.final()]).toString('base64');
}

/**
 * @description Create a client of the Jackery cloud.
 * @param {object} [options] - Options.
 * @param {string} [options.apiBase] - Base URL (tests).
 * @param {Function} [options.fetch] - fetch (tests).
 * @param {number} [options.timeoutMs] - Timeout of a request.
 * @returns {object} `{ login, listDevices, readProperties }`.
 */
function createJackeryClient({
  apiBase = API_BASE,
  fetch: doFetch = globalThis.fetch,
  timeoutMs = TIMEOUT_MS,
} = {}) {
  /**
   * @description One request; the JSON body.
   * @param {string} path - The path, after /v1.
   * @param {object} [options] - Options.
   * @returns {Promise<object>} The body.
   */
  async function request(path, { method = 'GET', token, query, form } = {}) {
    const url = new URL(`${apiBase}${path}`);
    Object.entries(query ?? {}).forEach(([key, value]) => url.searchParams.set(key, value));
    const headers = { ...APP_HEADERS, 'Content-Type': 'application/x-www-form-urlencoded' };
    if (token) headers.token = token;
    let response;
    try {
      response = await doFetch(url, {
        method,
        headers,
        body: form ? new URLSearchParams(form).toString() : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw new JackeryError(
        `Jackery cloud unreachable: ${err.cause?.code ?? err.message}`,
        'network',
      );
    }
    if (!response.ok) {
      throw new JackeryError(`Jackery cloud answered HTTP ${response.status}`, 'network');
    }
    let body;
    try {
      body = await response.json();
    } catch {
      throw new JackeryError('Unreadable answer from the Jackery cloud', 'api');
    }
    return body ?? {};
  }

  /**
   * @description The data of an authenticated answer.
   * @param {object} body - The body.
   * @param {string} what - What was asked.
   * @returns {unknown} body.data.
   */
  function dataOf(body, what) {
    const code = Number(body.code);
    if (code === 0) return body.data;
    if (SESSION_CODES.has(code)) {
      throw new JackeryError(
        `Jackery session ended (${code}): ${body.msg ?? ''}`.trim(),
        'session',
        code,
      );
    }
    throw new JackeryError(
      `${what} refused by the Jackery cloud (${code}): ${body.msg ?? ''}`.trim(),
      'api',
      code,
    );
  }

  /**
   * @description Log in.
   * @param {string} email - The account.
   * @param {string} password - Its password.
   * @param {string} macId - The identifier of this installation.
   * @returns {Promise<{userId: string, token: string, mqttPassWord: string,
   *   tokenExp: number|null}>} The session.
   */
  async function login(email, password, macId) {
    const query = encryptLogin({
      account: email,
      password,
      loginType: 2,
      registerAppId: 'com.hbxn.jackery',
      macId,
    });
    const body = await request('/auth/login', { method: 'POST', query });
    if (Number(body.code) !== 0 || !body.token || !body.data?.userId) {
      throw new JackeryError(
        `Jackery login refused: ${body.msg ?? 'unknown error'}`,
        'credentials',
        Number(body.code),
      );
    }
    return {
      userId: String(body.data.userId),
      token: String(body.token),
      mqttPassWord: String(body.data.mqttPassWord ?? ''),
      tokenExp: tokenExpiry(body.token),
    };
  }

  const toDevice = (raw, extra) => ({
    id: String(raw.devId ?? raw.id ?? ''),
    sn: String(raw.devSn ?? raw.deviceSn ?? ''),
    name: String(raw.devNickname || raw.devName || raw.devSn || '').trim(),
    modelCode: Number(raw.modelCode) || 0,
    model: String(raw.devModel ?? raw.modelName ?? ''),
    ...extra,
  });

  /**
   * @description The power stations of the account, owned and shared.
   * @param {string} token - The session.
   * @returns {Promise<object[]>} `{ id, sn, name, modelCode, model, shared,
   *   readOnly, sharedBy }`.
   */
  async function listDevices(token) {
    const owned = dataOf(await request('/device/bind/list', { token }), 'Device list');
    const items = Array.isArray(owned) ? owned : Array.isArray(owned?.list) ? owned.list : [];
    const devices = items.map((raw) =>
      toDevice(raw, { shared: false, readOnly: false, sharedBy: '' }),
    );
    // An account without shares may get an error here: only the session matters.
    let shares;
    try {
      shares =
        dataOf(await request('/device/bind/shared', { token }), 'Shared devices')?.receive ?? [];
    } catch (err) {
      if (err.code === 'session') throw err;
      shares = [];
    }
    for (const share of Array.isArray(shares) ? shares : []) {
      const list = dataOf(
        await request('/device/bind/share/list', {
          method: 'POST',
          token,
          form: { bindUserId: String(share.bindUserId), level: String(share.level) },
        }),
        'Shared device list',
      );
      for (const raw of Array.isArray(list) ? list : []) {
        devices.push(
          toDevice(raw, {
            shared: true,
            readOnly: Number(share.level) === 3,
            sharedBy: String(share.userName ?? ''),
          }),
        );
      }
    }
    const seen = new Set();
    return devices.filter((device) => {
      if (!device.sn || !device.id || seen.has(device.sn)) return false;
      seen.add(device.sn);
      return true;
    });
  }

  /**
   * @description The properties of a power station.
   * @param {string} token - The session.
   * @param {string} deviceId - Its devId.
   * @returns {Promise<{online: boolean|null, properties: object}>} Readings.
   */
  async function readProperties(token, deviceId) {
    const data = dataOf(
      await request('/device/property', { token, query: { deviceId } }),
      'Properties',
    );
    const status = data?.device?.onlineStatus;
    return {
      online: status === undefined || status === null ? null : Number(status) === 1,
      properties: data?.properties && typeof data.properties === 'object' ? data.properties : {},
    };
  }

  return { login, listDevices, readProperties };
}

export {
  API_BASE,
  APP_HEADERS,
  RSA_PUBLIC_KEY,
  JackeryError,
  newMacId,
  encryptLogin,
  tokenExpiry,
  mqttPassword,
  createJackeryClient,
};
