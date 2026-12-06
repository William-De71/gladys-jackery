// -----------------------------------------------------------------------------
// Scene triggers of the Jackery integration (one event per transition, never
// a periodic snapshot):
//   - error_raised        a power station reports a new error code (ec goes
//                         from 0, or to another code);
//   - alarm_raised        a temperature (ta) or power (pal) alarm starts;
//   - connection_changed  a power station goes offline or comes back online
//                         (the cloud tells it, or its properties say so);
//   - session_changed     the Jackery cloud ended the session of Gladys
//                         (another login on the same account: the phone app)
//                         or Gladys logged in again.
// A reading to compare (battery level, power, time left) is a state: the
// device-value scenes of Gladys compare it already. The commands go through
// the features of the device ("Control a device" in a scene): no scene
// action.
//
// The keys, fields, options and variables are forever.
// -----------------------------------------------------------------------------

const TRIGGERS = {
  ERROR: 'error_raised',
  ALARM: 'alarm_raised',
  CONNECTION: 'connection_changed',
  SESSION: 'session_changed',
};
const ALARM_KINDS = { TEMPERATURE: 'temperature', POWER: 'power' };
const CONNECTION = { OFFLINE: 'offline', ONLINE: 'online' };
const SESSION = { LOST: 'lost', BACK: 'back' };

const clip = (value, max) => String(value ?? '').slice(0, max);

/**
 * @description The events between two readings of a station.
 * @param {object} before - Readings before (jackery.js readingsOf).
 * @param {object} after - Readings after.
 * @returns {Array<{key: string, data: object}>} Events, without the station.
 */
function transitions(before, after) {
  const events = [];
  if (after.error !== 0 && after.error !== before.error) {
    events.push({ key: TRIGGERS.ERROR, data: { code: after.error } });
  }
  if (after.temperatureAlarm !== 0 && before.temperatureAlarm === 0) {
    events.push({
      key: TRIGGERS.ALARM,
      data: { kind: ALARM_KINDS.TEMPERATURE, code: after.temperatureAlarm },
    });
  }
  if (after.powerAlarm !== 0 && before.powerAlarm === 0) {
    events.push({ key: TRIGGERS.ALARM, data: { kind: ALARM_KINDS.POWER, code: after.powerAlarm } });
  }
  return events;
}

export { TRIGGERS, ALARM_KINDS, CONNECTION, SESSION, clip, transitions };
