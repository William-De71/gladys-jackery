// -----------------------------------------------------------------------------
// The Gladys device of a Jackery power station, and its states.
//
// One device per power station (`station:<serial number>`), with the
// features of the properties it reports (the models differ: the Explorer 240
// has no car input, only some have a UPS mode…):
//   - battery level, charging, battery temperature;
//   - input, output, AC input, car input and solar input power (the solar one
//     computed: input − AC − car), AC output voltage;
//   - time to full and time left (minutes; 5994 = "more than 99.9 h", what the
//     station shows when there is nothing to charge or to power);
//   - switches: AC, DC, USB and car outputs, AC and DC inputs (stop charging),
//     UPS mode, super fast charge;
//   - selects: light (off, low, high, SOS), charge speed (fast, silent),
//     battery protection (full, eco).
//
// The feature keys, categories, types, units and bounds are forever
// (test/structure.test.js).
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CATEGORIES,
  DEVICE_FEATURE_TYPES as TYPES,
  DEVICE_FEATURE_UNITS as UNITS,
} from '@gladysassistant/integration-sdk';
import { ENUMS, has, int, readingsOf, optionOf, modelName } from './jackery.js';
import { t } from './i18n.js';

const DEVICE_TYPE = 'station';
const readOnly = { read_only: true, has_feedback: false };
const writable = { read_only: false, has_feedback: true };
const MAX_POWER = 10000;

const power = (category = CATEGORIES.ENERGY_SENSOR, type = TYPES.ENERGY_SENSOR.POWER) => ({
  category,
  type,
  unit: UNITS.WATT,
  min: 0,
  max: MAX_POWER,
  ...readOnly,
});
const minutes = () => ({
  category: CATEGORIES.DURATION,
  type: TYPES.DURATION.INTEGER,
  unit: UNITS.MINUTES,
  min: 0,
  max: 5994,
  ...readOnly,
});
const toggle = () => ({
  category: CATEGORIES.SWITCH,
  type: TYPES.SWITCH.BINARY,
  min: 0,
  max: 1,
  ...writable,
});
const select = () => ({
  category: CATEGORIES.TEXT,
  type: TYPES.TEXT.SELECT,
  min: 0,
  max: 0,
  ...writable,
  keep_history: false,
});

// Feature key -> definition. `when`: the station reports it; `value`: its
// state; `property`: the property a command sets.
const FEATURES = [
  {
    key: 'battery',
    when: (p) => has(p, 'rb'),
    value: (r) => r.battery,
    feature: () => ({
      category: CATEGORIES.BATTERY_STORAGE,
      type: TYPES.BATTERY_STORAGE.BATTERY_LEVEL,
      unit: UNITS.PERCENT,
      min: 0,
      max: 100,
      ...readOnly,
    }),
  },
  {
    key: 'charging',
    when: (p) => has(p, 'bs') || (has(p, 'ip') && has(p, 'op')),
    value: (r) => (r.charging === null ? null : r.charging ? 1 : 0),
    feature: () => ({
      category: CATEGORIES.BATTERY,
      type: TYPES.BATTERY.CHARGING,
      min: 0,
      max: 1,
      ...readOnly,
    }),
  },
  {
    key: 'battery-temperature',
    when: (p) => has(p, 'bt'),
    value: (r) => r.temperature,
    feature: () => ({
      category: CATEGORIES.DEVICE_TEMPERATURE_SENSOR,
      type: TYPES.SENSOR.DECIMAL,
      unit: UNITS.CELSIUS,
      min: -40,
      max: 100,
      ...readOnly,
    }),
  },
  { key: 'input-power', when: (p) => has(p, 'ip'), value: (r) => r.input, feature: () => power() },
  {
    key: 'output-power',
    when: (p) => has(p, 'op'),
    value: (r) => r.output,
    feature: () => power(),
  },
  {
    key: 'ac-input-power',
    when: (p) => has(p, 'acip'),
    value: (r) => r.acInput,
    feature: () => power(),
  },
  {
    key: 'car-input-power',
    when: (p) => has(p, 'cip'),
    value: (r) => r.carInput,
    feature: () => power(),
  },
  {
    key: 'solar-power',
    when: (p) => has(p, 'ip') && has(p, 'acip'),
    value: (r) => r.solar,
    feature: () => power(CATEGORIES.ENERGY_PRODUCTION_SENSOR, TYPES.ENERGY_PRODUCTION_SENSOR.POWER),
  },
  { key: 'time-to-full', when: (p) => has(p, 'it'), value: (r) => r.timeToFull, feature: minutes },
  { key: 'time-left', when: (p) => has(p, 'ot'), value: (r) => r.timeLeft, feature: minutes },
  {
    key: 'ac-voltage',
    when: (p) => has(p, 'acov'),
    value: (r) => r.acVoltage,
    feature: () => ({
      category: CATEGORIES.ENERGY_SENSOR,
      type: TYPES.ENERGY_SENSOR.VOLTAGE,
      unit: UNITS.VOLT,
      min: 0,
      max: 300,
      ...readOnly,
    }),
  },
  ...[
    ['ac-output', 'oac'],
    ['dc-output', 'odc'],
    ['usb-output', 'odcu'],
    ['car-output', 'odcc'],
    ['ac-input', 'iac'],
    ['dc-input', 'idc'],
    ['ups', 'ups'],
    ['super-charge', 'sfc'],
  ].map(([key, property]) => ({
    key,
    property,
    when: (p) => has(p, property),
    value: (_r, p) => (int(p, property) ? 1 : 0),
    feature: toggle,
  })),
  ...[
    ['light', 'lm'],
    ['charge-speed', 'cs'],
    ['battery-protection', 'lps'],
  ].map(([key, property]) => ({
    key,
    property,
    options: ENUMS[property],
    when: (p) => has(p, property),
    text: (p) => optionOf(property, int(p, property)),
    feature: select,
  })),
];

const FEATURE_BY_KEY = new Map(FEATURES.map((definition) => [definition.key, definition]));

/**
 * @description The external ids of a station.
 * @param {object} gladys - The SDK client (externalIds).
 * @param {string} sn - Its serial number.
 * @returns {object} `{ device, feature(key) }`.
 */
const idsOf = (gladys, sn) => gladys.externalIds(DEVICE_TYPE, sn);

/**
 * @description The name of a station as Gladys shows it.
 * @param {object} station - `{ name, sn, modelCode, model }`.
 * @returns {string} The name.
 */
function stationName(station) {
  const name = String(station?.name ?? '').trim();
  if (name && name !== station.sn) return name.slice(0, 60);
  return `Jackery ${modelName(station?.modelCode, station?.model)}`.slice(0, 60);
}

/**
 * @description The options of a select, in a language.
 * @param {string[]} values - The values.
 * @param {string} key - The feature key.
 * @param {string} language - The language.
 * @returns {Array<object>} supported_options.
 */
const optionsOf = (values, key, language) =>
  values.map((value, order) => ({
    value,
    label: t(`option_${key}_${value}`, language),
    sort_order: order,
  }));

/**
 * @description The device of a station.
 * @param {object} gladys - The SDK client.
 * @param {object} station - `{ sn, id, name, modelCode, model, properties }`.
 * @param {string} [language] - The language of the names.
 * @returns {object} The device.
 */
function buildDevice(gladys, station, language = 'en') {
  const ids = idsOf(gladys, station.sn);
  const name = stationName(station);
  const properties = station.properties ?? {};
  return {
    name,
    external_id: ids.device,
    model: modelName(station.modelCode, station.model).slice(0, 60),
    should_poll: false,
    params: [
      { name: 'JACKERY_SN', value: String(station.sn) },
      { name: 'JACKERY_DEVICE_ID', value: String(station.id) },
    ],
    features: FEATURES.filter((definition) => definition.when(properties)).map((definition) => ({
      ...definition.feature(),
      ...(definition.options
        ? { supported_options: optionsOf(definition.options, definition.key, language) }
        : {}),
      name: `${name} – ${t(`feature_${definition.key}`, language)}`.slice(0, 100),
      external_id: ids.feature(definition.key),
    })),
  };
}

/**
 * @description The devices of every station.
 * @param {object} gladys - The SDK client.
 * @param {object[]} stations - The stations (with their properties).
 * @param {string} [language] - The language.
 * @returns {object[]} The devices (stations never read are left out).
 */
function buildDevices(gladys, stations, language = 'en') {
  return stations
    .filter((station) => Object.keys(station.properties ?? {}).length > 0)
    .map((station) => buildDevice(gladys, station, language));
}

/**
 * @description The states of a station (absent values left out).
 * @param {object} gladys - The SDK client.
 * @param {object} station - The station.
 * @returns {Array<object>} The states.
 */
function buildStates(gladys, station) {
  const ids = idsOf(gladys, station.sn);
  const properties = station.properties ?? {};
  const readings = readingsOf(properties);
  const states = [];
  for (const definition of FEATURES) {
    if (!definition.when(properties)) continue;
    const id = ids.feature(definition.key);
    if (definition.text) {
      const text = definition.text(properties);
      if (text !== null) states.push({ device_feature_external_id: id, text });
      continue;
    }
    const value = definition.value(readings, properties);
    if (value === null || value === undefined) continue;
    states.push({ device_feature_external_id: id, state: value });
  }
  return states;
}

export {
  DEVICE_TYPE,
  FEATURES,
  FEATURE_BY_KEY,
  idsOf,
  stationName,
  buildDevice,
  buildDevices,
  buildStates,
};
