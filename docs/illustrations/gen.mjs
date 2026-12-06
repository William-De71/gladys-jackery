// Widget contents for the generated illustrations, built by the real code of
// the integration: the app itself (src/app.js) and the real HTTP client,
// wired to the fake Gladys of the SDK, the made-up Jackery cloud of the tests
// (test/helpers/cloud.js, served on 127.0.0.1) and a fake live link, on a
// made-up Sunday morning, 6 December 2026 at 10:00 in Paris: an Explorer
// 1000 Plus at 64 %, charging on solar and AC, the AC and USB outputs on.
// Never real data.
// Written as JSON for render.js: node gen.mjs <repo> <out.json>

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [repo, out] = process.argv.slice(2);
const load = (file) => import(pathToFileURL(join(repo, file)).href);
const { createApp } = await load('src/app.js');
const { createJackeryClient } = await load('src/jackery-api.js');
const { LANGUAGES } = await load('src/i18n.js');
const { startFakeCloud, fakeLink } = await load('test/helpers/cloud.js');
const { createFakeGladys } = await import(
  pathToFileURL(join(repo, 'node_modules/@gladysassistant/integration-sdk/lib/testing.js')).href
);

const manifest = JSON.parse(readFileSync(join(repo, 'gladys-assistant-integration.json'), 'utf8'));
const WIDGET_KEYS = ['station'];
const T0 = Date.parse('2026-12-06T09:00:00Z');

/**
 * @description One language: the widget.
 * @param {string} language - Language.
 * @returns {Promise<object>} The widget contents.
 */
async function contents(language) {
  const server = await startFakeCloud();
  const live = fakeLink();
  const clock = { now: T0 };
  const gladys = createFakeGladys({
    config: { email: 'gladys@example.com', password: 'secret', language },
  });
  const app = createApp(gladys, {
    api: createJackeryClient({ apiBase: server.apiBase }),
    createLink: live.create,
    now: () => clock.now,
    statePath: null,
    clock: false,
    timezone: 'Europe/Paris',
  });
  await gladys.connect();
  await app.idle();
  clock.now += 2 * 60 * 1000;
  const result = {};
  for (const key of WIDGET_KEYS) {
    result[key] = (await gladys.fake.widgetGet(key, { language, settings: {} })).data.content;
  }
  await gladys.fake.shutdown();
  await server.close();
  return result;
}

const all = {};
for (const language of LANGUAGES) {
  all[language] = await contents(language);
}

const card = (key) => {
  const widget = manifest.widgets.find((item) => item.key === key);
  return { icon: widget.icon, label: widget.label };
};
writeFileSync(
  out,
  JSON.stringify({
    contents: all,
    images: {},
    cards: Object.fromEntries(WIDGET_KEYS.map((key) => [key, card(key)])),
  }),
);
