// -----------------------------------------------------------------------------
// What the integration remembers across restarts, in /data/state.json (mode
// 0600, the only writable place of the container):
//   - `macId`: the identifier of this installation, sent at login and in the
//     MQTT user name (stable, like a phone);
//   - `session`: the last Jackery session ({ account, userId, token, tokenExp,
//     mqttPassWord }), the account being a SHA-256 of the e-mail address. A
//     restart reuses it instead of logging in again: Jackery allows one
//     session per account, and each login ends the previous one.
// A missing or unreadable file is an empty state.
// -----------------------------------------------------------------------------

import crypto from 'node:crypto';
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const DEFAULT_PATH = '/data/state.json';

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.length > 0;

/**
 * @description The fingerprint of an account (the e-mail is not stored).
 * @param {string} email - The e-mail address.
 * @returns {string} SHA-256, hex.
 */
const accountOf = (email) =>
  crypto
    .createHash('sha256')
    .update(
      String(email ?? '')
        .trim()
        .toLowerCase(),
    )
    .digest('hex');

/**
 * @description A stored session, checked.
 * @param {unknown} raw - What the file holds.
 * @returns {object|null} The session.
 */
function readSession(raw) {
  if (!isObject(raw)) return null;
  const { account, userId, token, mqttPassWord, tokenExp } = raw;
  if (![account, userId, token, mqttPassWord].every(isText)) return null;
  return {
    account,
    userId,
    token,
    mqttPassWord,
    tokenExp: Number.isFinite(tokenExp) ? tokenExp : null,
  };
}

/**
 * @description Create the store.
 * @param {object} [options] - Options.
 * @param {string|null} [options.path] - The file (null: memory only, tests).
 * @param {object} [options.logger] - Logger.
 * @returns {object} The store.
 */
function createState({ path = DEFAULT_PATH, logger = null } = {}) {
  let data = { macId: null, session: null };
  let dirty = false;

  if (path) {
    try {
      const parsed = JSON.parse(readFileSync(path, 'utf8'));
      data = {
        macId: isText(parsed?.macId) ? parsed.macId : null,
        session: readSession(parsed?.session),
      };
    } catch (err) {
      if (err.code !== 'ENOENT') logger?.warn(`Unreadable ${path}, starting afresh`);
    }
  }

  const set = (key, value) => {
    if (JSON.stringify(data[key]) === JSON.stringify(value)) return;
    data = { ...data, [key]: value };
    dirty = true;
  };

  return {
    /** @returns {string|null} The identifier of this installation. */
    macId: () => data.macId,
    /** @param {string} value - The identifier. */
    setMacId: (value) => set('macId', value),
    /**
     * @param {string} email - The configured account.
     * @returns {object|null} The stored session of this account.
     */
    session: (email) =>
      data.session && data.session.account === accountOf(email) ? { ...data.session } : null,
    /**
     * @param {string} email - The account.
     * @param {object|null} session - `{ userId, token, mqttPassWord, tokenExp }`, null to forget.
     */
    setSession: (email, session) =>
      set('session', session ? readSession({ ...session, account: accountOf(email) }) : null),
    /** @description Write the file when something changed (atomically). */
    save() {
      if (!dirty || !path) return;
      try {
        mkdirSync(dirname(path), { recursive: true });
        const temporary = `${path}.tmp`;
        writeFileSync(temporary, JSON.stringify(data), { mode: 0o600 });
        renameSync(temporary, path);
        dirty = false;
      } catch (err) {
        logger?.warn(`Unable to write ${path}: ${err.message}`);
      }
    },
  };
}

export { DEFAULT_PATH, accountOf, createState };
