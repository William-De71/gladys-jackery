// The manifest against the code: type, versions, transport, shelves, the
// configuration, the triggers and the widget the code handles, the limits of
// the store.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

import { TRIGGERS, CONNECTION, SESSION, ALARM_KINDS } from '../src/events.js';
import { ACTIONS } from '../src/app.js';
import { WIDGETS } from '../src/widgets.js';
import { AUTO_LANGUAGE } from '../src/config.js';
import { LANGUAGES } from '../src/i18n.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const manifest = read('../gladys-assistant-integration.json');
const pkg = read('../package.json');
const byKey = (list) => new Map(list.map((entry) => [entry.key, entry]));
const values = (field) => field.options.map((option) => option.value);
const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const REPO = 'William-De71/gladys-jackery';

test('a device integration, in lockstep with package.json, at 0.x until 1.0.0 is decided', () => {
  assert.equal(manifest.type, 'device');
  assert.equal(manifest.name, 'Jackery');
  assert.equal(manifest.version, pkg.version);
  assert.match(pkg.version, /^0\./);
  assert.equal(manifest.docker_image, `ghcr.io/william-de71/gladys-jackery:${pkg.version}`);
  assert.equal(manifest.cover_image, `https://raw.githubusercontent.com/${REPO}/main/cover.jpg`);
  assert.equal(pkg.license, 'Apache-2.0');
  assert.equal(pkg.name, 'gladys-jackery');
  assert.deepEqual(Object.keys(pkg.dependencies).sort(), [
    '@gladysassistant/integration-sdk',
    'mqtt',
  ]);
});

test('cloud transport, no permission; only the cloud clients talk to the network', () => {
  assert.deepEqual(manifest.transports, ['cloud']);
  for (const key of ['location', 'network_wake', 'containers', 'webhooks', 'network_discovery'])
    assert.equal(manifest[key], undefined, key);
  assert.doesNotMatch(source('../src/app.js'), /publishTransports|GLADYS_PREFER_LOCAL|scanNetwork/);
  for (const file of ['app', 'device', 'events', 'widgets', 'jackery', 'state', 'config', 'i18n']) {
    assert.doesNotMatch(
      source(`../src/${file}.js`),
      /fetch\(|node:https?|node:net|from 'mqtt'/,
      file,
    );
  }
  assert.match(source('../src/jackery-api.js'), /https:\/\/iot\.jackeryapp\.com\/v1/);
  assert.match(source('../src/mqtt-link.js'), /mqtts:\/\/emqx\.jackeryapp\.com:8883/);
});

test('Gladys 5.3.0, energy shelf, keywords; no countries (sold worldwide)', () => {
  assert.equal(manifest.gladys_version, '>=5.3.0');
  assert.deepEqual(manifest.categories, ['energy']);
  const keywords = manifest.keywords.map((keyword) => keyword.trim().toLowerCase());
  assert.ok(keywords.length >= 1 && keywords.length <= 10);
  keywords.forEach((keyword) => assert.ok(keyword.length >= 2 && keyword.length <= 30, keyword));
  assert.equal(new Set(keywords).size, keywords.length);
  assert.equal(manifest.countries, undefined);
});

test('the configuration: account (secret password), language; the one-session warning', () => {
  const config = byKey(manifest.config_schema);
  assert.deepEqual([...config.keys()], ['intro', 'email', 'password', 'language']);
  assert.equal(config.get('email').required, true);
  assert.equal(config.get('password').type, 'secret');
  assert.deepEqual(values(config.get('language')), [AUTO_LANGUAGE, ...LANGUAGES]);
  assert.match(config.get('intro').description.en, /one login per account/);
  assert.match(config.get('intro').description.fr, /second compte/);
  assert.ok(config.get('intro').links.every((link) => link.url.startsWith('https://')));
});

test('declares exactly the scene triggers, actions and widgets the code handles', () => {
  const app = source('../src/app.js');
  assert.deepEqual(
    manifest.scene_triggers.map((t) => t.key),
    Object.values(TRIGGERS),
  );
  assert.equal(manifest.scene_actions, undefined, 'commands are device features');
  assert.deepEqual(
    manifest.widgets.map((w) => w.key),
    Object.values(WIDGETS),
  );
  for (const key of Object.keys(WIDGETS))
    assert.match(app, new RegExp(`onWidgetGet\\(WIDGETS\\.${key}`), key);
  assert.doesNotMatch(app, /onWidgetAction/);
  assert.deepEqual(
    manifest.actions.map((a) => a.key),
    Object.values(ACTIONS),
  );
  for (const key of Object.keys(ACTIONS))
    assert.match(app, new RegExp(`onAction\\(ACTIONS\\.${key}`), key);
  for (const trigger of manifest.scene_triggers) {
    const variables = trigger.variables.map((v) => v.key);
    for (const field of trigger.fields) {
      assert.ok(!field.required, `${trigger.key}: empty = every one`);
      if (field.source === 'devices') {
        assert.equal(field.key, 'device', trigger.key);
        assert.equal(variables[0], 'station', trigger.key);
      } else {
        assert.ok(variables.includes(field.key), `${trigger.key}.${field.key}`);
      }
    }
  }
  const triggers = byKey(manifest.scene_triggers);
  const field = (trigger, key) => byKey(triggers.get(trigger).fields).get(key);
  assert.deepEqual(values(field('connection_changed', 'state')), Object.values(CONNECTION));
  assert.deepEqual(values(field('session_changed', 'state')), Object.values(SESSION));
  assert.deepEqual(values(field('alarm_raised', 'kind')), Object.values(ALARM_KINDS));
  const widget = byKey(manifest.widgets).get('station');
  assert.deepEqual(
    widget.settings.map((s) => [s.key, s.source, s.required]),
    [['device', 'devices', false]],
  );
});

test('limits of the store: counts, timeouts, sizes', () => {
  assert.ok(manifest.widgets.length >= 1 && manifest.widgets.length <= 5);
  for (const trigger of manifest.scene_triggers) {
    assert.ok((trigger.fields ?? []).length <= 10 && trigger.variables.length <= 20, trigger.key);
  }
  for (const action of manifest.actions) {
    assert.ok(action.timeout_seconds >= 5 && action.timeout_seconds <= 120, action.key);
  }
  const size = statSync(new URL('../gladys-assistant-integration.json', import.meta.url)).size;
  assert.ok(size < 100 * 1024, `${size} bytes`);
  const cover = readFileSync(new URL('../cover.jpg', import.meta.url));
  assert.ok(cover.length < 150 * 1024, `cover.jpg: ${cover.length} bytes`);
  assert.equal(cover.readUInt16BE(0), 0xffd8, 'cover.jpg is a JPEG');
});
