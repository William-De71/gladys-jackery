# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions
follow [Semantic Versioning](https://semver.org/). This file is generated at
each release from the Conventional Commits: do not edit it by hand.

## [0.1.0] - 2026-12-06

### Added

- Jackery Explorer portable power stations through the Jackery cloud, like the Jackery app: one login kept about 30 days across restarts, a second account advised (Jackery allows one login per account), a "Test the connection" button.
- The power station as a Gladys device: battery, charging, battery temperature, input, output, AC, car and solar input power, time to full and time left, AC output voltage; only the features the model reports.
- Commands: AC, DC, USB and car outputs, AC and DC inputs (stop charging), UPS mode, super fast charge, light, charge speed and battery protection, each one confirmed by the station.
- Live updates from the Jackery MQTT broker, HTTP readings every 5 minutes as a backup (every minute without the live link).
- Scene triggers: error on a power station, temperature or power alarm, power station offline or online, session of Gladys ended by another login or back.
- Dashboard widget: the power station (battery gauge, power, solar, time to full or time left, outputs, connection).
- English, French, German and Spanish everywhere: settings, devices, widget, scenes and documentation.

[0.1.0]: https://github.com/William-De71/gladys-jackery/releases/tag/v0.1.0
