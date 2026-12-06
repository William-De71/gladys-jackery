// -----------------------------------------------------------------------------
// The Jackery protocol, without any network: the properties a power station
// reports, the MQTT commands that change them, the models, and the readings
// Gladys shows.
//
// Source: the protocol notes of socketry (Jesus Lopez, MIT), reverse-engineered
// from the Jackery app (Android 1.0.7, iOS 1.2.0), and the behaviour seen by
// jackery-homeassistant and jackery-monitor (MIT). Nothing is copied: the
// property keys and the action ids are facts of the protocol.
//
// Every property is an integer. Some are scaled:
//   - bt (battery temperature) and acov (AC output voltage) in tenths;
//   - it / ot (time to full, time left) in tenths of an hour, 999 meaning
//     "more than 99.9 h" (nothing to charge or to power).
// The solar input is not reported: it is the total input minus the AC and the
// car inputs.
// -----------------------------------------------------------------------------

// Jackery model code -> name (the app's list of portable power stations).
const MODEL_NAMES = {
  1: 'Explorer 3000 Pro',
  2: 'Explorer 2000 Plus',
  4: 'Explorer 300 Plus',
  5: 'Explorer 1000 Plus',
  6: 'Explorer 700 Plus',
  7: 'Explorer 280 Plus',
  8: 'Explorer 1000 Pro2',
  9: 'Explorer 600 Plus',
  10: 'Explorer 240',
  12: 'Explorer 2000',
};

// Writable properties: key -> MQTT action id, and the key of the command when
// it differs. The values are 0 / 1 for the switches, an index for the enums.
const COMMANDS = {
  odc: { action: 1 },
  odcu: { action: 2 },
  odcc: { action: 3 },
  oac: { action: 4 },
  iac: { action: 5 },
  idc: { action: 6 },
  lm: { action: 7 },
  cs: { action: 10 },
  lps: { action: 11 },
  sfc: { action: 13 },
  ups: { action: 14 },
};

// Enumerations: key -> option values, the index being the raw value.
const ENUMS = {
  lm: ['off', 'low', 'high', 'sos'],
  cs: ['fast', 'silent'],
  lps: ['full', 'eco'],
};

// Battery state (bs).
const BATTERY_STATES = { IDLE: 0, CHARGING: 1, DISCHARGING: 2 };

// "More than 99.9 h": the station has nothing to charge or to power.
const NO_TIME = 999;
const NO_TIME_MINUTES = 5994;

/**
 * @description An integer property, or null when absent or not a number.
 * @param {object} properties - The properties of a station.
 * @param {string} key - The property.
 * @returns {number|null} The value.
 */
function int(properties, key) {
  const raw = properties?.[key];
  if (raw === null || raw === undefined || raw === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

/**
 * @description Whether a station reports a property.
 * @param {object} properties - The properties.
 * @param {string} key - The property.
 * @returns {boolean} Reported.
 */
const has = (properties, key) => int(properties, key) !== null;

/**
 * @description A duration in tenths of an hour, in minutes.
 * @param {number|null} raw - it or ot.
 * @returns {number|null} Minutes (5994 for "more than 99.9 h"), null if absent.
 * @example
 * minutesOf(25); // -> 150
 */
function minutesOf(raw) {
  if (raw === null) return null;
  if (raw >= NO_TIME) return NO_TIME_MINUTES;
  return Math.max(0, Math.round(raw * 6));
}

/**
 * @description The solar (DC) input power: total input minus the AC and the
 *   car inputs.
 * @param {object} properties - The properties.
 * @returns {number|null} Watts, null when the AC input is not reported.
 */
function solarPower(properties) {
  const total = int(properties, 'ip');
  const ac = int(properties, 'acip');
  if (total === null || ac === null) return null;
  return Math.max(0, total - ac - (int(properties, 'cip') ?? 0));
}

/**
 * @description Whether the battery is charging: the battery state when
 *   reported, else more power in than out.
 * @param {object} properties - The properties.
 * @returns {boolean|null} Charging, null when nothing tells.
 */
function isCharging(properties) {
  const state = int(properties, 'bs');
  if (state !== null) return state === BATTERY_STATES.CHARGING;
  const input = int(properties, 'ip');
  const output = int(properties, 'op');
  if (input === null || output === null) return null;
  return input > output && (int(properties, 'rb') ?? 0) < 100;
}

/**
 * @description The readings Gladys shows, from the raw properties.
 * @param {object} properties - The properties.
 * @returns {object} battery, charging, temperature, input, output, acInput,
 *   carInput, solar, timeToFull, timeLeft, acVoltage, error, temperatureAlarm,
 *   powerAlarm (null when absent).
 */
function readingsOf(properties) {
  const temperature = int(properties, 'bt');
  const voltage = int(properties, 'acov');
  const battery = int(properties, 'rb');
  return {
    battery: battery === null ? null : Math.min(100, Math.max(0, battery)),
    charging: isCharging(properties),
    temperature: temperature === null ? null : Math.round(temperature) / 10,
    input: int(properties, 'ip'),
    output: int(properties, 'op'),
    acInput: int(properties, 'acip'),
    carInput: int(properties, 'cip'),
    solar: solarPower(properties),
    timeToFull: minutesOf(int(properties, 'it')),
    timeLeft: minutesOf(int(properties, 'ot')),
    acVoltage: voltage === null ? null : Math.round(voltage) / 10,
    error: int(properties, 'ec') ?? 0,
    temperatureAlarm: int(properties, 'ta') ?? 0,
    powerAlarm: int(properties, 'pal') ?? 0,
  };
}

/**
 * @description The option of an enumeration.
 * @param {string} key - lm, cs or lps.
 * @param {number|null} raw - The raw value.
 * @returns {string|null} The option, null when unknown.
 */
function optionOf(key, raw) {
  if (raw === null) return null;
  return ENUMS[key]?.[raw] ?? null;
}

/**
 * @description The raw value of an option.
 * @param {string} key - lm, cs or lps.
 * @param {string} option - The option.
 * @returns {number} The index.
 * @throws {Error} When the option is unknown.
 */
function rawOfOption(key, option) {
  const index = (ENUMS[key] ?? []).indexOf(String(option));
  if (index < 0) throw new Error(`Unknown option for ${key}: ${option}`);
  return index;
}

/**
 * @description The MQTT command that sets a property.
 * @param {string} sn - The serial number of the station.
 * @param {string} key - The property.
 * @param {number} value - The raw value.
 * @param {number} now - Now, in ms (id and timestamp of the message).
 * @returns {object} The message.
 * @throws {Error} When the property is read-only.
 */
function commandOf(sn, key, value, now) {
  const command = COMMANDS[key];
  if (!command) throw new Error(`Read-only property: ${key}`);
  return {
    deviceSn: String(sn),
    id: now,
    version: 0,
    messageType: 'DevicePropertyChange',
    actionId: command.action,
    timestamp: now,
    body: { [key]: value },
  };
}

/**
 * @description A message of the device topic, parsed.
 * @param {Buffer|string} payload - The MQTT payload.
 * @returns {{type: string, sn: string, body: object}|null} The kind of message
 *   (`properties`, `online`), the station and its body; null for anything
 *   else (broker acknowledgements, battery packs, upgrades).
 */
function parseMessage(payload) {
  let data;
  try {
    data = JSON.parse(String(payload));
  } catch {
    return null;
  }
  const sn = data?.deviceSn;
  if (typeof sn !== 'string' && typeof sn !== 'number') return null;
  const body = data.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  if (data.messageType === 'DevicePropertyChange') {
    const properties = Object.fromEntries(
      Object.entries(body).filter(
        ([key, value]) => key !== 'messageId' && value !== null && typeof value !== 'object',
      ),
    );
    if (Object.keys(properties).length === 0) return null;
    return { type: 'properties', sn: String(sn), body: properties };
  }
  if (data.messageType === 'DeviceOnlineChange') {
    const online = Number(body.online);
    if (online !== 0 && online !== 1) return null;
    return { type: 'online', sn: String(sn), body: { online: online === 1 } };
  }
  return null;
}

/**
 * @description The name of a model.
 * @param {number|string} code - The model code.
 * @param {string} [fallback] - The model the cloud gives.
 * @returns {string} The name.
 */
function modelName(code, fallback = '') {
  return MODEL_NAMES[Number(code)] ?? (String(fallback || '').trim() || 'Jackery Explorer');
}

export {
  MODEL_NAMES,
  COMMANDS,
  ENUMS,
  BATTERY_STATES,
  NO_TIME,
  NO_TIME_MINUTES,
  int,
  has,
  minutesOf,
  solarPower,
  isCharging,
  readingsOf,
  optionOf,
  rawOfOption,
  commandOf,
  parseMessage,
  modelName,
};
