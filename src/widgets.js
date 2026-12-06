// -----------------------------------------------------------------------------
// Dashboard widget, built from the last readings (no request to the cloud
// while building):
//
//   - station: one power station (setting `device`, the first one by
//     default): battery gauge, input and output power, solar input when the
//     station reports it, time to full (charging) or time left, the state of
//     its outputs and of its connection, a warning when the station or the
//     Jackery session is lost.
//
// The content stays within the budget of the core (8 components, 6 tiles, 2
// texts, 1 status) and every text exists in the four languages
// (test/widgets.test.js runs validateWidgetContent on it).
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { has, int, readingsOf, NO_TIME_MINUTES } from './jackery.js';
import { stationName } from './device.js';
import { t, ago, formatNumber } from './i18n.js';

const WIDGETS = { STATION: 'station' };
const TTL = { STATION: 30 };

// Outputs shown in the status, in this order, when the station reports them.
const OUTPUT_ROWS = [
  ['oac', 'feature_ac-output'],
  ['odc', 'feature_dc-output'],
  ['odcu', 'feature_usb-output'],
  ['odcc', 'feature_car-output'],
];

/**
 * @description A text-only content.
 * @param {string} text - The text.
 * @returns {object} The content.
 */
const messageContent = (text) => ({
  ttl_seconds: TTL.STATION,
  components: [{ type: 'text', variant: 'body', text }],
});

/**
 * @description The color of a battery level.
 * @param {number} level - Percent.
 * @returns {string} A widget color.
 */
const batteryColor = (level) =>
  level > 50 ? WIDGET_COLORS.SUCCESS : level > 20 ? WIDGET_COLORS.WARNING : WIDGET_COLORS.DANGER;

/**
 * @description A duration for a tile: "2,5" h, "45" min, "> 99" h.
 * @param {number} minutes - Minutes.
 * @param {string} language - The language.
 * @returns {{value: string, unit: string}} The tile value and unit.
 */
function durationTile(minutes, language) {
  if (minutes >= NO_TIME_MINUTES) return { value: '> 99', unit: 'h' };
  if (minutes < 60) return { value: String(minutes), unit: 'min' };
  return { value: formatNumber(minutes / 60, language, 1), unit: 'h' };
}

/**
 * @description The station of a widget setting.
 * @param {object[]} stations - The stations.
 * @param {object} [settings] - `{ device }` (external id).
 * @param {Function} deviceIdOf - `(station) => external id`.
 * @returns {object|null} The station.
 */
function stationOf(stations, settings, deviceIdOf) {
  const read = stations.filter((station) => Object.keys(station.properties ?? {}).length > 0);
  const wanted = settings?.device;
  if (wanted) {
    const found = read.find((station) => deviceIdOf(station) === wanted);
    if (found) return found;
  }
  return read[0] ?? null;
}

/**
 * @description The station widget.
 * @param {object} options - Options.
 * @param {object[]} options.stations - The stations (with properties).
 * @param {Function} options.deviceIdOf - `(station) => device external id`.
 * @param {object} [options.settings] - `{ device }`.
 * @param {string|null} options.problem - null, `session` (the Jackery
 *   session was ended), `credentials`, `cloud` (unreachable).
 * @param {string} options.language - The language.
 * @param {number} options.now - Now, in ms.
 * @returns {object} The content.
 */
function buildStationWidget({ stations, deviceIdOf, settings, problem, language, now }) {
  const station = stationOf(stations, settings, deviceIdOf);
  if (!station) {
    return messageContent(
      t(problem === 'credentials' ? 'widgetCredentials' : 'widgetNoStation', language),
    );
  }
  const properties = station.properties;
  const readings = readingsOf(properties);
  const components = [];
  if (problem) {
    components.push({
      type: 'text',
      variant: 'body',
      text: t(`widgetProblem_${problem}`, language),
    });
  } else if (station.online === false) {
    components.push({ type: 'text', variant: 'body', text: t('widgetOffline', language) });
  }
  if (readings.battery !== null) {
    components.push({
      type: 'gauge',
      label: t('tileBattery', language),
      value: readings.battery,
      min: 0,
      max: 100,
      unit: '%',
      color: batteryColor(readings.battery),
    });
  }
  if (readings.input !== null) {
    components.push({
      type: 'value',
      label: t('tileInput', language),
      value: readings.input,
      unit: 'W',
      icon: 'log-in',
      color: readings.input > 0 ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL,
    });
  }
  if (readings.output !== null) {
    components.push({
      type: 'value',
      label: t('tileOutput', language),
      value: readings.output,
      unit: 'W',
      icon: 'log-out',
      color: readings.output > 0 ? WIDGET_COLORS.PRIMARY : WIDGET_COLORS.NEUTRAL,
    });
  }
  if (readings.solar !== null && readings.solar > 0) {
    components.push({
      type: 'value',
      label: t('tileSolar', language),
      value: readings.solar,
      unit: 'W',
      icon: 'sun',
      color: WIDGET_COLORS.WARNING,
    });
  }
  const minutes = readings.charging ? readings.timeToFull : readings.timeLeft;
  if (minutes !== null && minutes > 0) {
    components.push({
      type: 'value',
      label: t(readings.charging ? 'tileTimeToFull' : 'tileTimeLeft', language),
      ...durationTile(minutes, language),
      icon: 'clock',
      color: WIDGET_COLORS.INFO,
    });
  }
  const rows = OUTPUT_ROWS.filter(([key]) => has(properties, key)).map(([key, label]) => {
    const on = Boolean(int(properties, key));
    return {
      label: t(label, language),
      value: t(on ? 'on' : 'off', language),
      color: on ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL,
    };
  });
  if (readings.error !== 0) {
    rows.push({
      label: t('rowError', language),
      value: String(readings.error),
      icon: 'alert-triangle',
      color: WIDGET_COLORS.DANGER,
    });
  }
  rows.push({
    label: stationName(station).slice(0, 40),
    value: (station.online === false
      ? t('stationOffline', language)
      : t('updated', language, { ago: ago(station.readAt, now, language) })
    ).slice(0, 40),
    color: station.online === false ? WIDGET_COLORS.DANGER : WIDGET_COLORS.SUCCESS,
  });
  components.push({ type: 'status', items: rows });
  return { ttl_seconds: TTL.STATION, components };
}

export { WIDGETS, TTL, OUTPUT_ROWS, durationTile, stationOf, buildStationWidget };
