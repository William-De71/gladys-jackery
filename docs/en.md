# Jackery

## Overview

This integration brings your **Jackery Explorer** portable power stations into Gladys, through the Jackery cloud, like the Jackery app: battery level, charging, input and output power (AC, car, solar), time to full and time left, battery temperature; and it drives the AC, DC, USB and car outputs, the AC and DC inputs, the UPS mode, the super fast charge, the light, the charge speed and the battery protection.

Typical uses: turn the AC output off when nothing needs it, let the station charge only during off-peak hours, get a message when the battery drops under 20 % during a power cut, or when the station reports an error.

Supported: the Explorer models of the Jackery app (Explorer 240, 280 Plus, 300 Plus, 600 Plus, 700 Plus, 1000 Plus, 1000 Pro2, 2000, 2000 Plus, 3000 Pro), connected to Wi-Fi. Not supported: the stations of the "Jackery Home" app (HomePower, SolarVault), which use another cloud.

## Prerequisites

- Gladys Assistant 5.3.0 or later.
- A power station added in the Jackery app and connected to Wi-Fi.
- **A second Jackery account, strongly advised.** Jackery allows one login per account at a time: when Gladys logs in, the phone app is logged out, and the other way round. Create a second account in the Jackery app (with an e-mail address and a password, not "Sign in with Google / Apple"), share your power station with it from the app (full control, to send commands), and give that second account to Gladys.

## Configuration

1. **E-mail address** and **Password**: the Jackery account Gladys uses (the second account).
2. **Language of the texts**: the language of the feature names; automatic follows your dashboard.
3. Press **Test the connection**: it logs in, lists the power stations of the account and checks the live link.

Gladys keeps its session for about 30 days and reuses it after a restart (it is stored in the data folder of the integration, the e-mail address is not). It logs in again only when needed.

## Usage

### Devices

Open **Discover**: one device per power station, with the features it reports (the models differ).

| Feature                                    | Gladys type                                   |
| ------------------------------------------ | --------------------------------------------- |
| Battery                                    | Battery storage level, %                      |
| Charging                                   | Battery charging, yes / no                    |
| Battery temperature                        | Device temperature, °C                        |
| Input, output, AC input, car input power   | Power, W                                      |
| Solar input power                          | Production power, W (input − AC − car)        |
| Time to full, time left                    | Duration, minutes (5994 = "more than 99.9 h") |
| AC output voltage                          | Voltage, V                                    |
| AC, DC, USB, car outputs; AC and DC inputs | Switch                                        |
| UPS mode, super fast charge                | Switch                                        |
| Light, charge speed, battery protection    | Choice                                        |

Switching **AC input** or **DC input** off stops the charging from that input: a scene can let the station charge only during off-peak hours.

A command is sent through the live link, then Gladys waits for the station to confirm it (10 seconds); without a confirmation, it reads the station and shows its real state. A station shared read-only with the account of Gladys cannot be driven.

### Dashboard widget

![Generated illustration of the Power station widget: battery gauge, input, output and solar power, time to full, outputs — not a screenshot](https://raw.githubusercontent.com/William-De71/gladys-jackery/main/docs/assets/widgets.en.png)

**Power station**: the battery gauge, the input and output power, the solar input, the time to full while charging (else the time left), the state of the outputs and of the station, and a warning when the station or the session of Gladys is lost. Setting: the power station (the first one when empty).

### Scenes

Triggers:

- **Error on a power station**: it reports a new error code (overload, overheating, fault…).
- **Temperature or power alarm**: it starts a temperature or a power (overload) alarm.
- **Power station offline or online**: it leaves the Jackery cloud (asleep, turned off, no Wi-Fi) or comes back.
- **Session of Gladys ended or back**: another login on the account of Gladys ended its session, or Gladys logged in again.

The commands are features of the device: use the "Control a device" action. A reading (battery, power, time left) is a device value: use the "Device value" condition.

Examples:

- When the battery of the station goes under 20 % → turn the AC output off and send a message.
- At 22:00 → AC input on; at 6:00 → AC input off (charging during off-peak hours only).
- When the station reports an error → send `{{triggerEvent.data.station}}: error {{triggerEvent.data.code}}` to your phone.

### Transport

Cloud: the readings come from the Jackery cloud (`iot.jackeryapp.com`), every 5 minutes, and live from its MQTT broker (`emqx.jackeryapp.com`, TLS); without the live link, every minute. The data of the station already goes through this cloud for the Jackery app; Gladys sends your login there. This is not an official API of Jackery: it may change.

## Troubleshooting

- **"Another login on this account ended the session of Gladys"**: the phone app was opened with the same account. Gladys waits (2, 10, 30, then 60 minutes) before logging in again, not to log the phone out at once. Use a second account (see Prerequisites).
- **"Jackery refused the login"**: check the e-mail address and the password; an account created with Google or Apple has no password: create an account with an e-mail address. Gladys does not try again until the configuration changes.
- **"this account has no power station"**: share your station with the account of Gladys in the Jackery app.
- **No live link**: the readings go on every minute; a command needs the live link: try again a moment later.
- **The station is offline**: it sleeps or lost its Wi-Fi; wake it up or check its Wi-Fi in the Jackery app.
- To report a problem: the versions of Gladys and of the integration, the result of "Test the connection" and the logs of the integration (Integrations → Jackery).
