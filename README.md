# Gladys Jackery

**English** · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md)

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/William-De71/gladys-jackery?sort=semver)](https://github.com/William-De71/gladys-jackery/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-jackery/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-jackery/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Jackery for Gladys Assistant](cover.jpg)

[Gladys Assistant](https://gladysassistant.com) external integration for the **Jackery Explorer** portable power stations: battery, charging, input and output power, time left, outputs, inputs and UPS mode in Gladys, live through the Jackery cloud, with scenes that react to an error, an alarm or a station going offline, and a dashboard widget.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Not affiliated with Jackery. It talks to the cloud of the Jackery app, which has no official public API: written after the protocol notes of [jlopez/socketry](https://github.com/jlopez/socketry) (MIT), and the behavior seen by [theak/jackery-homeassistant](https://github.com/theak/jackery-homeassistant) and [YanivErel-code/jackery-monitor](https://github.com/YanivErel-code/jackery-monitor) (MIT; no code copied). Tested against a made-up cloud and the real login and broker endpoints (an unknown account refused); not yet with a real power station.

## Features

- **The power station as a Gladys device**: battery, charging, temperature, input / output / AC / car / solar power, time to full and time left, AC voltage.
- **Commands**: AC, DC, USB and car outputs, AC and DC inputs (stop charging), UPS mode, super fast charge, light, charge speed, battery protection; each one confirmed by the station, never an optimistic state.
- **Live**: the MQTT broker of Jackery pushes the changes; HTTP readings every 5 minutes as a backup (every minute without the live link).
- **One session per Jackery account**: kept 30 days across restarts, a second account advised, a gentle wait when the phone app takes the session back.
- **4 scene triggers**, **1 dashboard widget** (below), a **Test the connection** button.
- Four languages everywhere: English, French, German, Spanish.

## How it works

![Architecture: the integration container reads the Jackery cloud over HTTPS, receives the live changes and sends the commands over its MQTT broker (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[gladys-jackery container]
  I -- "devices, changed states, scene events, widget" --> G
  I -- "HTTPS iot.jackeryapp.com/v1: login, stations, properties" --> C[Jackery cloud]
  I <-- "MQTTS emqx.jackeryapp.com:8883: changes, commands" --> C
  C <--> P[Jackery Explorer, Wi-Fi]
  S[(/data/state.json)] -- "session, installation id" --> I
```

From a reading to a command:

```mermaid
sequenceDiagram
  participant U as User
  participant G as Gladys
  participant I as Integration
  participant C as Jackery cloud
  I->>C: POST /auth/login (encrypted)
  C-->>I: userId, token, MQTT key
  I->>C: GET /device/bind/list, /device/property
  I->>G: discovered devices (one per station)
  U->>G: Discover, add the station
  C-->>I: MQTT DevicePropertyChange (ip, op, rb…)
  I->>G: changed states (every 10 s at most)
  U->>G: AC output off
  G->>I: setValue ac-output = 0
  I->>C: MQTT command actionId 4 {oac: 0}
  C-->>I: DevicePropertyChange {oac: 0}
  I->>G: AC output = 0
```

### Transport

Cloud: `iot.jackeryapp.com` (HTTPS) and `emqx.jackeryapp.com` (MQTT over TLS, certificate of the Jackery CA). The data of the station already goes through this cloud for the Jackery app; Gladys sends your login there. The session (token, MQTT key) is kept in `/data/state.json` (mode 0600); the e-mail address is not stored.

## Devices and features

| Feature                                  | Category / type                       | Unit    |
| ---------------------------------------- | ------------------------------------- | ------- |
| Battery                                  | `battery-storage` / battery-level     | %       |
| Charging                                 | `battery` / charging                  | —       |
| Battery temperature                      | `device-temperature-sensor` / decimal | °C      |
| Input, output, AC input, car input power | `energy-sensor` / power               | W       |
| Solar input power                        | `energy-production-sensor` / power    | W       |
| Time to full, time left                  | `duration` / integer                  | minutes |
| AC output voltage                        | `energy-sensor` / voltage             | V       |
| Outputs, inputs, UPS, super fast charge  | `switch` / binary                     | —       |
| Light, charge speed, battery protection  | `text` / `select`                     | —       |

Only the features a station reports are offered (the models differ). 5994 minutes means "more than 99.9 h", what the station shows when there is nothing to charge or to power.

## Scene triggers, actions and widgets

![Generated illustration of the Power station widget: battery gauge, input, output and solar power, time to full, outputs — not a screenshot](docs/assets/widgets.en.png)

| Kind    | Key                  | Use                                                     |
| ------- | -------------------- | ------------------------------------------------------- |
| Trigger | `error_raised`       | A station reports a new error code                      |
| Trigger | `alarm_raised`       | A temperature or power alarm starts                     |
| Trigger | `connection_changed` | A station goes offline or comes back                    |
| Trigger | `session_changed`    | Another login ended the session of Gladys, or it's back |
| Widget  | `station`            | Battery, power, solar, time, outputs, connection        |

No scene action: the commands are device features ("Control a device"). Examples: when the battery goes under 20 % → turn the AC output off; at 22:00 AC input on, at 6:00 off (off-peak charging); when the station reports an error → send `{{triggerEvent.data.station}}: {{triggerEvent.data.code}}`.

## Requirements

- Gladys Assistant **5.3.0** or later (older instances cannot install it).
- A Jackery Explorer added in the Jackery app, on Wi-Fi.
- Advised: a second Jackery account, the station shared with it (Jackery allows one login per account at a time).

## Installation

- **From the store**: Integrations → Jackery → Install.
- **From the repository URL**: Integrations → external integration → `https://github.com/William-De71/gladys-jackery`.
- **Developer mode**: run `npm start` with the variables given by Gladys (see Development).

## Configuration

| Field or button       | Default   | Meaning                                            |
| --------------------- | --------- | -------------------------------------------------- |
| E-mail address        | —         | The Jackery account Gladys uses (a second account) |
| Password              | —         | Its password (not a Google / Apple sign-in)        |
| Language of the texts | automatic | Feature names and their options                    |
| Test the connection   | —         | Logs in, lists the stations, checks the live link  |

## Usage

1. Create a second Jackery account and share your station with it in the Jackery app.
2. Type that account, then press **Test the connection**.
3. **Discover**, then add the power station.
4. Add the **Power station** widget to a dashboard, and write your scenes.

## Development

```bash
npm install
npm test                       # node --test, a made-up cloud on 127.0.0.1 only
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

Locally, the SDK reads `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` and `GLADYS_INTEGRATION_SELECTOR` (given by Gladys in developer mode), and the integration reads `TZ` (first guess of the language). `DEBUG=gladys-integration-sdk` shows the SDK logs.

The tests cover the login encryption (decrypted with a test RSA key), the MQTT password, the readings (scales, solar, the 999 sentinel), the commands and the messages of the broker, the HTTP client against a made-up cloud (owned and shared stations, session end, refused login), the live link against a fake broker (credentials, topics, reconnection delays, refusal), and the whole integration against the fake Gladys of the SDK (states, live pushes, confirmed commands, session reuse and wait, triggers, the widget in four languages). `test/structure.test.js` freezes every key users store.

## Release process

![Release pipeline (illustration)](docs/assets/release-pipeline.svg)

Every merge on `main` runs the CI, then computes the version from the [Conventional Commits](https://www.conventionalcommits.org/) since the last tag: `feat` → minor, `fix` / `perf` → patch, `!` or `BREAKING CHANGE` → major (a minor below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` alone publish nothing. The changelog section is generated, the tag pushed, the multi-architecture image built, then `main` receives the release commit, the GitHub Release is created and a last job checks the public image, the store validator and the topic.

- The pull request title becomes the squash commit, then the changelog line: write it in English, for the user (`pr-title.yml` checks it). Never edit `CHANGELOG.md` by hand.
- 1.0.0 is a decision: Actions → Release → Run workflow with `release-as: 1.0.0`. `dry-run` shows the version and the notes without publishing.
- **Protected branch**: rulesets require a pull request on `main` and lock the `v*` tags; only the maintainer and deploy keys get through. The release pushes with the deploy key of the `release` environment (secret `RELEASE_DEPLOY_KEY`, `main` only): a run from another branch never gets it. `build.yml` and `github-release.yml` do not start on a tag: the release calls them, or run them by hand (Actions → Run workflow, with `version` for the image) to finish a release.
- After the first release, make the `ghcr.io` package public (Package settings → Change visibility), or Gladys cannot pull it.

## Troubleshooting

See [docs/en.md](docs/en.md#troubleshooting). Report issues with the versions of Gladys and of the integration, the model of the station, the result of "Test the connection" and the logs of the integration.

## Contributing

Issues and pull requests are welcome. Run `npm run format:check && npm run lint && npm test` before opening a pull request, and keep every external id and stored key unchanged (see [CLAUDE.md](CLAUDE.md)).

## Security

See [SECURITY.md](SECURITY.md): report vulnerabilities privately. The password is a `secret` field of Gladys, sent only to the Jackery cloud (encrypted as the app does, over HTTPS). The session kept in `/data` gives access to the stations of the account: use a second account, shared with the station only.

## Screenshots to come

The images above are illustrations, not screenshots. Real screenshots will go in `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (account and "Test the connection"), `discovery.png` (the station found), `device.png` (its features), `scene.png` (off-peak charging).

## License

[Apache License 2.0](LICENSE) — see also [NOTICE](NOTICE). Jackery and Explorer are trademarks of Jackery Inc., named here only to say which power stations the integration works with. Thanks to the Gladys documentation and SDK, and to the authors of socketry, jackery-homeassistant and jackery-monitor.
