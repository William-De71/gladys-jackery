// -----------------------------------------------------------------------------
// Entry point of the Jackery external integration.
//
// Brings the Jackery Explorer portable power stations into Gladys, through
// the Jackery cloud (the one of the Jackery app):
//   - devices: one per power station (battery, charging, temperature, input,
//     output, AC, car and solar power, time to full and time left, AC
//     voltage; AC / DC / USB / car outputs, AC and DC inputs, UPS mode, super
//     fast charge, light, charge speed, battery protection);
//   - live updates over the Jackery MQTT broker, HTTP readings as a backup;
//   - scene triggers: error, alarm, station offline / online, Jackery
//     session ended / back;
//   - dashboard widget: the power station.
//
// This file only wires the SDK client: the handlers are in src/app.js.
//
// Environment variables provided by the Gladys supervisor:
//   GLADYS_HOST_API_URL / GLADYS_INTEGRATION_TOKEN / GLADYS_INTEGRATION_SELECTOR
// The SDK reads them automatically: `new GladysIntegration()` is enough.
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';
import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { createApp } from './src/app.js';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

const gladys = new GladysIntegration();
createApp(gladys);

// --- Startup -----------------------------------------------------------------------
logger.info(`Starting the Jackery integration ${version}...`);
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
