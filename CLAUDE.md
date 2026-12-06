# CLAUDE.md

Project rules for coding assistants (Claude Code reads this file) and for human
contributors.

## What this is

A Gladys Assistant **external integration** for the **Jackery Explorer**
portable power stations: a Node.js service (Node 22+, ESM, no build step) that
runs in its own sandboxed Docker container and talks to Gladys through
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js).
Runtime dependencies: the SDK and `mqtt`. It talks to the cloud of the Jackery
app, which has no official public API: `https://iot.jackeryapp.com/v1`
(login `POST /auth/login` with the credentials AES-192-ECB encrypted under a
random key, that key RSA-encrypted with the app's public key; `GET
/device/bind/list`, `/device/bind/shared` + `POST /device/bind/share/list`,
`GET /device/property?deviceId=`; 200 with a `code`: 0 fine, 10402 / 10403
session ended) and the broker `mqtts://emqx.jackeryapp.com:8883` (CA of the
app, client id `<userId>@APP`, user `<userId>@<macId>`, password AES-256-CBC of
the user name with mqttPassWord; subscribe `hb/app/<userId>/device`, commands
on `hb/app/<userId>/command` with an actionId). Facts from the protocol notes
of jlopez/socketry and the behavior seen by theak/jackery-homeassistant and
YanivErel-code/jackery-monitor (MIT, no code copied); checked against the real
endpoints with an unknown account only, never with a real station.
Transport: cloud.

## Commands

```bash
npm install
npm test                                  # node --test, the built-in runner
node --test test/app.test.js              # one file
DEBUG=gladys-integration-sdk npm test     # with the SDK debug logs
npm run coverage                          # tests with the coverage of node --test
npm run lint                              # ESLint
npm run format:check                      # Prettier, as the CI runs it
npm run format                            # Prettier, fix in place
npx github:GladysAssistant/integration-store . --skip-image-check   # store checks
scripts/build-cover.sh                    # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh              # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next     # the version the next release would get
```

Without a station: the made-up cloud of the tests (`test/helpers/cloud.js`)
answers like iot.jackeryapp.com on 127.0.0.1 (login, owned and shared
stations, properties, one session per account), and `fakeLink()` stands for
the broker (pushes, confirmations).

## Architecture

```
index.js                SDK wiring only (new GladysIntegration + createApp)
src/app.js              every handler, registered before connect(); the
                        session (stored, reused, refused, taken back by
                        another login -> wait 2/10/30/60 min), HTTP readings
                        (5 min with the live link, 1 min without, list every
                        6 h), live pushes -> states at most every 10 s,
                        commands confirmed by the station, transitions ->
                        scene events, the widget, Test the connection
src/jackery-api.js      HTTP client: login encryption, stations, properties,
                        JackeryError (credentials, session, network, api),
                        MQTT password derivation
src/mqtt-link.js        the MQTT link: credentials, subscription, publish
                        (QoS 1), reconnection 5 s / 30 s / 2 min / 5 min,
                        CONNACK 3/4/5 = refused (no reconnection)
src/jackery.js          the protocol without network: models, commands and
                        action ids, enumerations, readings (scales, solar,
                        999 sentinel), messages of the device topic
src/device.js           one device per station, the features it reports, states
src/events.js           scene trigger keys, transitions (error, alarms)
src/widgets.js          station widget
src/state.js            /data/state.json: installation id (macId), session
                        (account = SHA-256 of the e-mail)
src/config.js           configuration (account, language)
src/i18n.js             runtime texts, en / fr / de / es
gladys-assistant-integration.json   manifest
docs/{en,fr,de,es}.md   user documentation, re-hosted by the store
docs/illustrations/     generated widget images (render.sh, gen.mjs, render.js)
test/helpers/cloud.js   a made-up Jackery cloud on 127.0.0.1 and a fake link
.github/scripts/release.mjs   version, changelog, bump (tested in test/)
```

## Rules

- **One session per Jackery account.** Every login ends the previous session
  (the phone app on the same account). Never log in in a loop: the session is
  stored and reused; a stored one refused at once is replaced by one login;
  a session taken during the run waits `RELOGIN_DELAYS_MS` (2, 10, 30, 60
  min); a refused login waits for a configuration change. The docs advise a
  second account, the station shared with it.
- **No optimistic state.** A command is published, then the station's
  confirmation (MQTT, `CONFIRM_MS`) or an HTTP reading decides the state; an
  unapplied command fails.
- **External ids are forever**, and so is every key users store: the device
  `ext:<selector>:station:<serial number>`, the feature keys (`battery`,
  `charging`, `battery-temperature`, `input-power`, `output-power`,
  `ac-input-power`, `car-input-power`, `solar-power`, `time-to-full`,
  `time-left`, `ac-voltage`, `ac-output`, `dc-output`, `usb-output`,
  `car-output`, `ac-input`, `dc-input`, `ups`, `super-charge`, `light`,
  `charge-speed`, `battery-protection`), the select values, feature
  `category` / `type` / `unit` / `min` / `max` / `step`, the keys of
  `config_schema`, `actions`, the widget and its setting (`device`), the scene
  triggers (fields, options, variables). `test/structure.test.js` compares
  them to `test/fixtures/discovery.baseline.json`: never update the baseline
  to make a test pass without a documented migration.
- **`should_poll` stays false**: the integration reads with its own clock;
  `publishChangedStates` drops the unchanged values; only the states of
  created devices are sent, at most every 10 s from the live pushes (quota of
  300 states a minute).
- **Gladys does not pass DEBUG / LOG_LEVEL to the container**: never tell a
  store user to set them; "Test the connection" is the diagnostic button.
- **The container rootfs is read-only.** Write only under `/data`. Never log
  the password, the token or the MQTT key; the e-mail is not stored.
- **Four languages.** Every user-facing text (manifest, runtime messages in
  `src/i18n.js`, `docs/*.md`, README) exists in English, French, German and
  Spanish. `test/i18n.test.js` checks it.
- **Widget budget**: 8 components, 6 tiles, 1 status.
- **Widget images.** After any change to the content of the widget, run
  `docs/illustrations/render.sh` again and look at the four PNG files.
- **No copied code.** Only protocol facts from the MIT projects named above.
- **Versions belong to the Release workflow**: never edit `version` in
  `package.json`, the lockfile or the manifest, nor the `docker_image` tag.
  The version stays below 1.0.0 until the maintainer runs the Release workflow
  with `release-as: 1.0.0`.
- **Changelog.** Never edit CHANGELOG.md by hand, it is generated at the
  release. Write the PR title as the line the user will read.
- **Commits and PR titles** follow Conventional Commits, in English: `feat` ->
  minor, `fix` / `perf` -> patch, `!` or `BREAKING CHANGE:` -> major (minor
  below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build`
  release nothing.
- **Manifest.** Texts are objects `{ "en", "fr", "de", "es" }`; the catalog
  `description` holds 10 to 100 characters per language; the file stays under
  100 KB. `>=5.3.0`; no `countries`; no permission. Transport: `["cloud"]`.
- **CI smoke test.** `ci.yml` counts the features (22) and states (22) of an
  Explorer 1000 Plus in the Docker image: update it with the features.
- **Forum drafts** (`.github/forum-*.md`) are never committed.
- **Style.** Prettier formats, ESLint catches mistakes. Comments explain why,
  in English. Tests never touch the network (the made-up cloud stays on
  127.0.0.1, the broker is faked).
