# Gladys Jackery

[English](README.md) · [Français](README.fr.md) · **Deutsch** · [Español](README.es.md)

[![Lizenz: Apache-2.0](https://img.shields.io/badge/Lizenz-Apache--2.0-blue.svg)](LICENSE)
[![Neueste Version](https://img.shields.io/github/v/release/William-De71/gladys-jackery?sort=semver)](https://github.com/William-De71/gladys-jackery/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-jackery/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-jackery/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Jackery für Gladys Assistant](cover.jpg)

Externe Integration für [Gladys Assistant](https://gladysassistant.com) für die tragbaren Powerstations **Jackery Explorer**: Akku, Laden, Ein- und Ausgangsleistung, Restlaufzeit, Ausgänge, Eingänge und USV-Modus in Gladys, live über die Jackery-Cloud, mit Szenen, die auf einen Fehler, einen Alarm oder eine Station offline reagieren, und einem Dashboard-Widget.

Benutzerdokumentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Nicht mit Jackery verbunden. Sie spricht mit der Cloud der Jackery-App, die keine offizielle öffentliche API hat: geschrieben nach den Protokollnotizen von [jlopez/socketry](https://github.com/jlopez/socketry) (MIT) und dem Verhalten, das [theak/jackery-homeassistant](https://github.com/theak/jackery-homeassistant) und [YanivErel-code/jackery-monitor](https://github.com/YanivErel-code/jackery-monitor) beobachten (MIT; kein Code kopiert). Getestet gegen eine nachgebaute Cloud und die echten Anmelde- und Broker-Endpunkte (ein unbekanntes Konto abgelehnt); noch nicht mit einer echten Station.

## Funktionen

- **Die Powerstation als Gladys-Gerät**: Akku, Laden, Temperatur, Eingangs- / Ausgangs- / AC- / Kfz- / Solarleistung, Zeit bis voll und Restlaufzeit, AC-Spannung.
- **Befehle**: AC-, DC-, USB- und Kfz-Ausgänge, AC- und DC-Eingang (Laden stoppen), USV-Modus, Superschnellladen, Licht, Ladegeschwindigkeit, Akkuschutz; jeder von der Station bestätigt, nie ein optimistischer Zustand.
- **Live**: Der MQTT-Broker von Jackery pusht die Änderungen; HTTP-Lesungen alle 5 Minuten als Reserve (jede Minute ohne Live-Verbindung).
- **Eine Sitzung pro Jackery-Konto**: 30 Tage über Neustarts hinweg behalten, ein zweites Konto empfohlen, sanftes Warten, wenn die Handy-App die Sitzung zurückholt.
- **4 Szenenauslöser**, **1 Dashboard-Widget** (unten), eine Schaltfläche **Verbindung testen**.
- Überall vier Sprachen: Englisch, Französisch, Deutsch, Spanisch.

## Funktionsweise

![Architektur: Der Container der Integration liest die Jackery-Cloud über HTTPS, empfängt die Live-Änderungen und sendet die Befehle über ihren MQTT-Broker (Illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[Container gladys-jackery]
  I -- "Geräte, geänderte Zustände, Szenenereignisse, Widget" --> G
  I -- "HTTPS iot.jackeryapp.com/v1: Anmeldung, Stationen, Eigenschaften" --> C[Jackery-Cloud]
  I <-- "MQTTS emqx.jackeryapp.com:8883: Änderungen, Befehle" --> C
  C <--> P[Jackery Explorer, WLAN]
  S[(/data/state.json)] -- "Sitzung, Installations-ID" --> I
```

Von einer Lesung zu einem Befehl:

```mermaid
sequenceDiagram
  participant U as Benutzer
  participant G as Gladys
  participant I as Integration
  participant C as Jackery-Cloud
  I->>C: POST /auth/login (verschlüsselt)
  C-->>I: userId, Token, MQTT-Schlüssel
  I->>C: GET /device/bind/list, /device/property
  I->>G: erkannte Geräte (eins pro Station)
  U->>G: Erkennung, Station hinzufügen
  C-->>I: MQTT DevicePropertyChange (ip, op, rb…)
  I->>G: geänderte Zustände (höchstens alle 10 s)
  U->>G: AC-Ausgang aus
  G->>I: setValue ac-output = 0
  I->>C: MQTT-Befehl actionId 4 {oac: 0}
  C-->>I: DevicePropertyChange {oac: 0}
  I->>G: AC-Ausgang = 0
```

### Transport

Cloud: `iot.jackeryapp.com` (HTTPS) und `emqx.jackeryapp.com` (MQTT über TLS, Zertifikat der Jackery-CA). Die Daten der Station laufen für die Jackery-App ohnehin über diese Cloud; Gladys sendet deine Zugangsdaten dorthin. Die Sitzung (Token, MQTT-Schlüssel) wird in `/data/state.json` (Modus 0600) gespeichert; die E-Mail-Adresse nicht.

## Geräte und Funktionen

| Funktion                                        | Kategorie / Typ                       | Einheit |
| ----------------------------------------------- | ------------------------------------- | ------- |
| Akku                                            | `battery-storage` / battery-level     | %       |
| Lädt                                            | `battery` / charging                  | —       |
| Akkutemperatur                                  | `device-temperature-sensor` / decimal | °C      |
| Eingangs-, Ausgangs-, AC-, Kfz-Eingangsleistung | `energy-sensor` / power               | W       |
| Solar-Eingangsleistung                          | `energy-production-sensor` / power    | W       |
| Zeit bis voll, Restlaufzeit                     | `duration` / integer                  | Minuten |
| AC-Ausgangsspannung                             | `energy-sensor` / voltage             | V       |
| Ausgänge, Eingänge, USV, Superschnellladen      | `switch` / binary                     | —       |
| Licht, Ladegeschwindigkeit, Akkuschutz          | `text` / `select`                     | —       |

Nur die Funktionen, die eine Station meldet, werden angeboten (die Modelle unterscheiden sich). 5994 Minuten bedeutet „mehr als 99,9 h“, was die Station anzeigt, wenn es nichts zu laden oder zu versorgen gibt.

## Szenenauslöser, Aktionen und Widgets

![Generierte Illustration des Widgets Powerstation: Akkuanzeige, Eingangs-, Ausgangs- und Solarleistung, Zeit bis voll, Ausgänge – kein Screenshot](docs/assets/widgets.de.png)

| Art      | Schlüssel            | Verwendung                                                         |
| -------- | -------------------- | ------------------------------------------------------------------ |
| Auslöser | `error_raised`       | Eine Station meldet einen neuen Fehlercode                         |
| Auslöser | `alarm_raised`       | Ein Temperatur- oder Leistungsalarm beginnt                        |
| Auslöser | `connection_changed` | Eine Station geht offline oder kommt zurück                        |
| Auslöser | `session_changed`    | Eine andere Anmeldung beendete die Sitzung von Gladys, oder zurück |
| Widget   | `station`            | Akku, Leistung, Solar, Zeit, Ausgänge, Verbindung                  |

Keine Szenenaktion: Die Befehle sind Gerätefunktionen („Gerät steuern“). Beispiele: Wenn der Akku unter 20 % fällt → AC-Ausgang ausschalten; um 22 Uhr AC-Eingang an, um 6 Uhr aus (Laden im Niedertarif); wenn die Station einen Fehler meldet → `{{triggerEvent.data.station}}: {{triggerEvent.data.code}}` senden.

## Voraussetzungen

- Gladys Assistant **5.3.0** oder neuer (ältere Instanzen können sie nicht installieren).
- Eine Jackery Explorer, in der Jackery-App hinzugefügt, im WLAN.
- Empfohlen: ein zweites Jackery-Konto, mit dem die Station geteilt ist (Jackery erlaubt nur eine Anmeldung pro Konto gleichzeitig).

## Installation

- **Aus dem Store**: Integrationen → Jackery → Installieren.
- **Über die URL des Repositorys**: Integrationen → externe Integration → `https://github.com/William-De71/gladys-jackery`.
- **Entwicklermodus**: Starte `npm start` mit den Variablen, die Gladys liefert (siehe Entwicklung).

## Konfiguration

| Feld oder Schaltfläche | Standard    | Bedeutung                                                       |
| ---------------------- | ----------- | --------------------------------------------------------------- |
| E-Mail-Adresse         | —           | Das Jackery-Konto, das Gladys nutzt (ein zweites Konto)         |
| Passwort               | —           | Sein Passwort (keine Anmeldung mit Google / Apple)              |
| Sprache der Texte      | automatisch | Namen der Funktionen und ihrer Optionen                         |
| Verbindung testen      | —           | Meldet sich an, listet die Stationen, prüft die Live-Verbindung |

## Verwendung

1. Lege ein zweites Jackery-Konto an und teile deine Station in der Jackery-App mit ihm.
2. Gib dieses Konto ein und klicke auf **Verbindung testen**.
3. **Erkennung**, dann die Powerstation hinzufügen.
4. Füge das Widget **Powerstation** einem Dashboard hinzu und schreibe deine Szenen.

## Entwicklung

```bash
npm install
npm test                       # node --test, nur eine nachgebaute Cloud auf 127.0.0.1
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg aus docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<Sprache>.png
```

Lokal liest das SDK `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` und `GLADYS_INTEGRATION_SELECTOR` (von Gladys im Entwicklermodus geliefert), und die Integration liest `TZ` (erste Schätzung der Sprache). `DEBUG=gladys-integration-sdk` zeigt die Logs des SDK.

Die Tests decken die Verschlüsselung der Anmeldung (mit einem Test-RSA-Schlüssel entschlüsselt), das MQTT-Passwort, die Messwerte (Skalen, Solar, der Wert 999), die Befehle und Nachrichten des Brokers, den HTTP-Client gegen eine nachgebaute Cloud (eigene und geteilte Stationen, Sitzungsende, abgelehnte Anmeldung), die Live-Verbindung gegen einen falschen Broker (Zugangsdaten, Topics, Wiederverbindungsverzögerungen, Ablehnung) und die ganze Integration gegen das falsche Gladys des SDK ab (Zustände, Live-Pushes, bestätigte Befehle, Wiederverwendung der Sitzung und Warten, Auslöser, das Widget in vier Sprachen). `test/structure.test.js` friert alle Schlüssel ein, die Benutzer speichern.

## Release-Prozess

![Release-Pipeline (Illustration)](docs/assets/release-pipeline.svg)

Jeder Merge auf `main` startet die CI und berechnet dann die Version aus den [Conventional Commits](https://www.conventionalcommits.org/) seit dem letzten Tag: `feat` → Minor, `fix` / `perf` → Patch, `!` oder `BREAKING CHANGE` → Major (ein Minor unter 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` allein veröffentlichen nichts. Der Changelog-Abschnitt wird erzeugt, der Tag gepusht, das Multi-Architektur-Image gebaut, dann erhält `main` den Release-Commit, das GitHub-Release wird erstellt und ein letzter Job prüft das öffentliche Image, den Store-Validator und das Topic.

- Der Titel des Pull Requests wird zum Squash-Commit und dann zur Changelog-Zeile: Schreibe ihn auf Englisch, für den Benutzer (`pr-title.yml` prüft ihn). Bearbeite `CHANGELOG.md` nie von Hand.
- 1.0.0 ist eine Entscheidung: Actions → Release → Run workflow mit `release-as: 1.0.0`. `dry-run` zeigt Version und Notizen, ohne etwas zu veröffentlichen.
- **Geschützter Branch**: Rulesets verlangen einen Pull Request auf `main` und sperren die Tags `v*`; nur der Maintainer und Deploy Keys kommen durch. Das Release pusht mit dem Deploy Key der Umgebung `release` (Secret `RELEASE_DEPLOY_KEY`, nur `main`): Ein Lauf von einem anderen Branch erhält ihn nie. `build.yml` und `github-release.yml` starten nicht bei einem Tag: Das Release ruft sie auf, oder starte sie von Hand (Actions → Run workflow, mit `version` für das Image), um ein Release abzuschließen.
- Nach dem ersten Release das Paket `ghcr.io` öffentlich machen (Package settings → Change visibility), sonst kann Gladys es nicht laden.

## Fehlerbehebung

Siehe [docs/de.md](docs/de.md#fehlerbehebung). Melde Probleme mit den Versionen von Gladys und der Integration, dem Modell der Station, dem Ergebnis von „Verbindung testen“ und den Logs der Integration.

## Mitwirken

Issues und Pull Requests sind willkommen. Führe `npm run format:check && npm run lint && npm test` aus, bevor du einen Pull Request öffnest, und ändere keine externe ID und keinen gespeicherten Schlüssel (siehe [CLAUDE.md](CLAUDE.md)).

## Sicherheit

Siehe [SECURITY.md](SECURITY.md): Melde Schwachstellen vertraulich. Das Passwort ist ein `secret`-Feld von Gladys und wird nur an die Jackery-Cloud gesendet (verschlüsselt wie in der App, über HTTPS). Die in `/data` gespeicherte Sitzung gibt Zugriff auf die Stationen des Kontos: Nutze ein zweites Konto, das nur die Station geteilt bekommt.

## Kommende Screenshots

Die Bilder oben sind Illustrationen, keine Screenshots. Echte Screenshots kommen nach `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (Konto und „Verbindung testen“), `discovery.png` (die gefundene Station), `device.png` (ihre Funktionen), `scene.png` (Laden im Niedertarif).

## Lizenz

[Apache License 2.0](LICENSE) – siehe auch [NOTICE](NOTICE). Jackery und Explorer sind Marken von Jackery Inc., hier nur genannt, um zu sagen, mit welchen Powerstations die Integration arbeitet. Danke an die Dokumentation und das SDK von Gladys sowie an die Autoren von socketry, jackery-homeassistant und jackery-monitor.
