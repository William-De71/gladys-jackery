// -----------------------------------------------------------------------------
// Texts of the integration, in English, French, German and Spanish (English
// fallback).
//
// The manifest carries its own labels; these are the texts the code writes at
// runtime: feature names and options, widget content, messages of the
// Configuration screen. Vocabulary of the Gladys interface (appareil / Gerät /
// dispositivo) and of the Jackery app in each language (station électrique /
// Powerstation / estación de energía, sortie / Ausgang / salida, mode
// onduleur / USV-Modus / modo SAI).
// -----------------------------------------------------------------------------

const LANGUAGES = ['en', 'fr', 'de', 'es'];

const TEXTS = {
  // Feature names.
  feature_battery: { en: 'Battery', fr: 'Batterie', de: 'Akku', es: 'Batería' },
  feature_charging: { en: 'Charging', fr: 'En charge', de: 'Lädt', es: 'Cargando' },
  'feature_battery-temperature': {
    en: 'Battery temperature',
    fr: 'Température de la batterie',
    de: 'Akkutemperatur',
    es: 'Temperatura de la batería',
  },
  'feature_input-power': {
    en: 'Input power',
    fr: 'Puissance d’entrée',
    de: 'Eingangsleistung',
    es: 'Potencia de entrada',
  },
  'feature_output-power': {
    en: 'Output power',
    fr: 'Puissance de sortie',
    de: 'Ausgangsleistung',
    es: 'Potencia de salida',
  },
  'feature_ac-input-power': {
    en: 'AC input power',
    fr: 'Puissance d’entrée secteur',
    de: 'AC-Eingangsleistung',
    es: 'Potencia de entrada CA',
  },
  'feature_car-input-power': {
    en: 'Car input power',
    fr: 'Puissance d’entrée allume-cigare',
    de: 'Kfz-Eingangsleistung',
    es: 'Potencia de entrada de coche',
  },
  'feature_solar-power': {
    en: 'Solar input power',
    fr: 'Puissance d’entrée solaire',
    de: 'Solar-Eingangsleistung',
    es: 'Potencia de entrada solar',
  },
  'feature_time-to-full': {
    en: 'Time to full',
    fr: 'Temps avant charge complète',
    de: 'Zeit bis voll',
    es: 'Tiempo hasta carga completa',
  },
  'feature_time-left': {
    en: 'Time left',
    fr: 'Autonomie restante',
    de: 'Restlaufzeit',
    es: 'Autonomía restante',
  },
  'feature_ac-voltage': {
    en: 'AC output voltage',
    fr: 'Tension de sortie secteur',
    de: 'AC-Ausgangsspannung',
    es: 'Tensión de salida CA',
  },
  'feature_ac-output': {
    en: 'AC output',
    fr: 'Sortie secteur (AC)',
    de: 'AC-Ausgang',
    es: 'Salida CA',
  },
  'feature_dc-output': { en: 'DC output', fr: 'Sortie DC', de: 'DC-Ausgang', es: 'Salida CC' },
  'feature_usb-output': { en: 'USB output', fr: 'Sortie USB', de: 'USB-Ausgang', es: 'Salida USB' },
  'feature_car-output': {
    en: 'Car output',
    fr: 'Sortie allume-cigare',
    de: 'Kfz-Ausgang',
    es: 'Salida de coche',
  },
  'feature_ac-input': {
    en: 'AC input (charging)',
    fr: 'Entrée secteur (charge)',
    de: 'AC-Eingang (Laden)',
    es: 'Entrada CA (carga)',
  },
  'feature_dc-input': {
    en: 'DC input (charging)',
    fr: 'Entrée DC (charge)',
    de: 'DC-Eingang (Laden)',
    es: 'Entrada CC (carga)',
  },
  feature_ups: { en: 'UPS mode', fr: 'Mode onduleur (UPS)', de: 'USV-Modus', es: 'Modo SAI' },
  'feature_super-charge': {
    en: 'Super fast charge',
    fr: 'Charge ultra-rapide',
    de: 'Superschnellladen',
    es: 'Carga ultrarrápida',
  },
  feature_light: { en: 'Light', fr: 'Lampe', de: 'Licht', es: 'Luz' },
  'feature_charge-speed': {
    en: 'Charge speed',
    fr: 'Vitesse de charge',
    de: 'Ladegeschwindigkeit',
    es: 'Velocidad de carga',
  },
  'feature_battery-protection': {
    en: 'Battery protection',
    fr: 'Protection de la batterie',
    de: 'Akkuschutz',
    es: 'Protección de la batería',
  },

  // Options of the selects.
  option_light_off: { en: 'Off', fr: 'Éteinte', de: 'Aus', es: 'Apagada' },
  option_light_low: { en: 'Low', fr: 'Faible', de: 'Schwach', es: 'Baja' },
  option_light_high: { en: 'High', fr: 'Forte', de: 'Hell', es: 'Alta' },
  option_light_sos: { en: 'SOS', fr: 'SOS', de: 'SOS', es: 'SOS' },
  'option_charge-speed_fast': { en: 'Fast', fr: 'Rapide', de: 'Schnell', es: 'Rápida' },
  'option_charge-speed_silent': { en: 'Silent', fr: 'Silencieuse', de: 'Leise', es: 'Silenciosa' },
  'option_battery-protection_full': {
    en: 'Full (0–100 %)',
    fr: 'Complète (0–100 %)',
    de: 'Voll (0–100 %)',
    es: 'Completa (0–100 %)',
  },
  'option_battery-protection_eco': {
    en: 'Eco (longer life)',
    fr: 'Éco (durée de vie)',
    de: 'Eco (längere Lebensdauer)',
    es: 'Eco (más vida útil)',
  },

  // Widget.
  widgetNoStation: {
    en: 'No power station read yet. Type your Jackery account in the configuration of the integration.',
    fr: 'Aucune station électrique lue pour l’instant. Saisissez votre compte Jackery dans la configuration de l’intégration.',
    de: 'Noch keine Powerstation gelesen. Gib dein Jackery-Konto in der Konfiguration der Integration ein.',
    es: 'Todavía no se ha leído ninguna estación de energía. Escriba su cuenta Jackery en la configuración de la integración.',
  },
  widgetCredentials: {
    en: 'Jackery refused the login: check the e-mail address and the password in the configuration.',
    fr: 'Jackery a refusé la connexion : vérifiez l’adresse e-mail et le mot de passe dans la configuration.',
    de: 'Jackery hat die Anmeldung abgelehnt: Prüfe E-Mail-Adresse und Passwort in der Konfiguration.',
    es: 'Jackery rechazó el inicio de sesión: compruebe el correo y la contraseña en la configuración.',
  },
  widgetProblem_session: {
    en: 'Another login on this Jackery account ended the session of Gladys: last readings below. Use a second account (see the documentation).',
    fr: 'Une autre connexion à ce compte Jackery a fermé la session de Gladys : dernières mesures ci-dessous. Utilisez un second compte (voir la documentation).',
    de: 'Eine andere Anmeldung bei diesem Jackery-Konto hat die Sitzung von Gladys beendet: letzte Werte unten. Nutze ein zweites Konto (siehe Dokumentation).',
    es: 'Otro inicio de sesión en esta cuenta Jackery cerró la sesión de Gladys: últimas medidas abajo. Use una segunda cuenta (vea la documentación).',
  },
  widgetProblem_credentials: {
    en: 'Jackery refused the login: last readings below. Check the configuration.',
    fr: 'Jackery a refusé la connexion : dernières mesures ci-dessous. Vérifiez la configuration.',
    de: 'Jackery hat die Anmeldung abgelehnt: letzte Werte unten. Prüfe die Konfiguration.',
    es: 'Jackery rechazó el inicio de sesión: últimas medidas abajo. Compruebe la configuración.',
  },
  widgetProblem_cloud: {
    en: 'The Jackery cloud does not answer: last readings below.',
    fr: 'Le cloud Jackery ne répond pas : dernières mesures ci-dessous.',
    de: 'Die Jackery-Cloud antwortet nicht: letzte Werte unten.',
    es: 'La nube de Jackery no responde: últimas medidas abajo.',
  },
  widgetOffline: {
    en: 'The power station is offline (asleep or without Wi-Fi): last readings below.',
    fr: 'La station électrique est hors ligne (en veille ou sans Wi-Fi) : dernières mesures ci-dessous.',
    de: 'Die Powerstation ist offline (im Ruhezustand oder ohne WLAN): letzte Werte unten.',
    es: 'La estación de energía está desconectada (en reposo o sin wifi): últimas medidas abajo.',
  },
  tileBattery: { en: 'Battery', fr: 'Batterie', de: 'Akku', es: 'Batería' },
  tileInput: { en: 'Input', fr: 'Entrée', de: 'Eingang', es: 'Entrada' },
  tileOutput: { en: 'Output', fr: 'Sortie', de: 'Ausgang', es: 'Salida' },
  tileSolar: { en: 'Solar', fr: 'Solaire', de: 'Solar', es: 'Solar' },
  tileTimeToFull: { en: 'Full in', fr: 'Pleine dans', de: 'Voll in', es: 'Llena en' },
  tileTimeLeft: { en: 'Time left', fr: 'Autonomie', de: 'Restzeit', es: 'Autonomía' },
  on: { en: 'On', fr: 'Allumée', de: 'An', es: 'Encendida' },
  off: { en: 'Off', fr: 'Éteinte', de: 'Aus', es: 'Apagada' },
  rowError: { en: 'Error code', fr: 'Code d’erreur', de: 'Fehlercode', es: 'Código de error' },
  stationOffline: { en: 'Offline', fr: 'Hors ligne', de: 'Offline', es: 'Desconectada' },
  updated: {
    en: 'Updated {ago}',
    fr: 'Mise à jour {ago}',
    de: 'Aktualisiert {ago}',
    es: 'Actualizada {ago}',
  },

  // Configuration screen.
  statusNoAccount: {
    en: 'Type the e-mail address and the password of a Jackery account.',
    fr: 'Saisissez l’adresse e-mail et le mot de passe d’un compte Jackery.',
    de: 'Gib die E-Mail-Adresse und das Passwort eines Jackery-Kontos ein.',
    es: 'Escriba el correo y la contraseña de una cuenta Jackery.',
  },
  statusConnecting: {
    en: 'Connecting to the Jackery cloud…',
    fr: 'Connexion au cloud Jackery…',
    de: 'Verbindung zur Jackery-Cloud…',
    es: 'Conectando con la nube de Jackery…',
  },
  statusOkLive: {
    en: 'Connected: {count} power station(s), live updates.',
    fr: 'Connecté : {count} station(s) électrique(s), mises à jour en direct.',
    de: 'Verbunden: {count} Powerstation(s), Live-Aktualisierung.',
    es: 'Conectado: {count} estación(es) de energía, actualización en directo.',
  },
  statusOkPolling: {
    en: 'Connected: {count} power station(s), read every minute (live link unavailable).',
    fr: 'Connecté : {count} station(s) électrique(s), lue(s) chaque minute (lien en direct indisponible).',
    de: 'Verbunden: {count} Powerstation(s), jede Minute gelesen (Live-Verbindung nicht verfügbar).',
    es: 'Conectado: {count} estación(es) de energía, leída(s) cada minuto (enlace en directo no disponible).',
  },
  statusNoStation: {
    en: 'Connected, but this account has no power station. Share yours with it in the Jackery app.',
    fr: 'Connecté, mais ce compte n’a aucune station électrique. Partagez la vôtre avec lui dans l’appli Jackery.',
    de: 'Verbunden, aber dieses Konto hat keine Powerstation. Teile deine in der Jackery-App mit ihm.',
    es: 'Conectado, pero esta cuenta no tiene ninguna estación de energía. Compártala con ella en la app Jackery.',
  },
  statusCredentials: {
    en: 'Jackery refused the login: {error}',
    fr: 'Jackery a refusé la connexion : {error}',
    de: 'Jackery hat die Anmeldung abgelehnt: {error}',
    es: 'Jackery rechazó el inicio de sesión: {error}',
  },
  statusSession: {
    en: 'Another login on this account ended the session of Gladys (Jackery allows one at a time). New attempt {when}. Use a second account to avoid it.',
    fr: 'Une autre connexion à ce compte a fermé la session de Gladys (Jackery n’en autorise qu’une). Nouvel essai {when}. Utilisez un second compte pour l’éviter.',
    de: 'Eine andere Anmeldung bei diesem Konto hat die Sitzung von Gladys beendet (Jackery erlaubt nur eine). Neuer Versuch {when}. Nutze ein zweites Konto, um das zu vermeiden.',
    es: 'Otro inicio de sesión en esta cuenta cerró la sesión de Gladys (Jackery solo permite uno). Nuevo intento {when}. Use una segunda cuenta para evitarlo.',
  },
  statusCloud: {
    en: 'The Jackery cloud does not answer: {error}',
    fr: 'Le cloud Jackery ne répond pas : {error}',
    de: 'Die Jackery-Cloud antwortet nicht: {error}',
    es: 'La nube de Jackery no responde: {error}',
  },
  inMinutes: { en: 'in {n} min', fr: 'dans {n} min', de: 'in {n} Min.', es: 'dentro de {n} min' },

  // Test the connection.
  testLogin: {
    en: 'Login: OK ({session}).',
    fr: 'Connexion : OK ({session}).',
    de: 'Anmeldung: OK ({session}).',
    es: 'Inicio de sesión: OK ({session}).',
  },
  sessionReused: {
    en: 'session in use',
    fr: 'session en cours',
    de: 'laufende Sitzung',
    es: 'sesión en curso',
  },
  sessionNew: {
    en: 'new login',
    fr: 'nouvelle connexion',
    de: 'neue Anmeldung',
    es: 'nuevo inicio de sesión',
  },
  testStations: {
    en: 'Power stations: {list}.',
    fr: 'Stations électriques : {list}.',
    de: 'Powerstations: {list}.',
    es: 'Estaciones de energía: {list}.',
  },
  testNoStation: {
    en: 'No power station on this account: share yours with it in the Jackery app.',
    fr: 'Aucune station électrique sur ce compte : partagez la vôtre avec lui dans l’appli Jackery.',
    de: 'Keine Powerstation auf diesem Konto: Teile deine in der Jackery-App mit ihm.',
    es: 'Ninguna estación de energía en esta cuenta: compártala con ella en la app Jackery.',
  },
  testLive: {
    en: 'Live link (MQTT): {state}.',
    fr: 'Lien en direct (MQTT) : {state}.',
    de: 'Live-Verbindung (MQTT): {state}.',
    es: 'Enlace en directo (MQTT): {state}.',
  },
  connected: { en: 'connected', fr: 'connecté', de: 'verbunden', es: 'conectado' },
  disconnected: {
    en: 'not connected (readings every minute)',
    fr: 'non connecté (lecture chaque minute)',
    de: 'nicht verbunden (Lesen jede Minute)',
    es: 'no conectado (lectura cada minuto)',
  },
  online: { en: 'online', fr: 'en ligne', de: 'online', es: 'en línea' },
  offline: { en: 'offline', fr: 'hors ligne', de: 'offline', es: 'desconectada' },
  readOnlyShare: {
    en: 'shared read-only',
    fr: 'partagée en lecture seule',
    de: 'nur lesend geteilt',
    es: 'compartida solo lectura',
  },

  // Relative times.
  never: { en: 'never', fr: 'jamais', de: 'nie', es: 'nunca' },
  justNow: { en: 'just now', fr: "à l'instant", de: 'gerade eben', es: 'ahora mismo' },
  minutesAgo: { en: '{n} min ago', fr: 'il y a {n} min', de: 'vor {n} Min.', es: 'hace {n} min' },
  hoursAgo: { en: '{n} h ago', fr: 'il y a {n} h', de: 'vor {n} Std.', es: 'hace {n} h' },
  daysAgo: { en: '{n} d ago', fr: 'il y a {n} j', de: 'vor {n} T.', es: 'hace {n} d' },
};

/**
 * @description Whether a value is one of the languages of the integration.
 * @param {unknown} language - The value.
 * @returns {boolean} A language.
 */
const isLanguage = (language) => LANGUAGES.includes(language);

/**
 * @description A text in a language (English fallback), with its
 * substitutions.
 * @param {string} key - The TEXTS key.
 * @param {string} language - The language.
 * @param {object} [values] - The substitutions.
 * @returns {string} The text.
 * @example
 * t('minutesAgo', 'fr', { n: 3 }); // -> 'il y a 3 min'
 */
function t(key, language, values = {}) {
  const entry = TEXTS[key];
  if (!entry) return key;
  const template = entry[language] ?? entry.en;
  return template.replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
}

/**
 * @description The text in every language, for a multi-language message.
 * @param {string|Function} key - The TEXTS key, or `(language) => string`.
 * @param {object} [values] - The substitutions.
 * @returns {{ en: string, fr: string, de: string, es: string }} The message.
 */
function all(key, values = {}) {
  return Object.fromEntries(
    LANGUAGES.map((language) => [
      language,
      typeof key === 'function' ? key(language) : t(key, language, values),
    ]),
  );
}

const locale = (language) => (isLanguage(language) ? language : 'en');

/**
 * @description A number written in a language ("20,5", "20.5").
 * @param {number} n - The number.
 * @param {string} language - The language.
 * @param {number} [digits] - The fraction digits at most.
 * @returns {string} The text.
 */
const formatNumber = (n, language, digits = 1) =>
  new Intl.NumberFormat(locale(language), { maximumFractionDigits: digits }).format(n);

/**
 * @description How long ago an instant was: "just now", "12 min ago".
 * @param {number|null} at - The instant, in ms (null: never).
 * @param {number} now - Now, in ms.
 * @param {string} language - The language.
 * @returns {string} The text.
 */
function ago(at, now, language) {
  if (!at) return t('never', language);
  const minutes = Math.floor((now - at) / 60000);
  if (minutes < 1) return t('justNow', language);
  if (minutes < 60) return t('minutesAgo', language, { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return t('hoursAgo', language, { n: hours });
  return t('daysAgo', language, { n: Math.floor(hours / 24) });
}

export { LANGUAGES, TEXTS, isLanguage, t, all, formatNumber, ago };
