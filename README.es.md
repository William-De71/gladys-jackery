# Gladys Jackery

[English](README.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · **Español**

[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![Última versión](https://img.shields.io/github/v/release/William-De71/gladys-jackery?sort=semver)](https://github.com/William-De71/gladys-jackery/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-jackery/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-jackery/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Jackery para Gladys Assistant](cover.jpg)

Integración externa de [Gladys Assistant](https://gladysassistant.com) para las estaciones de energía portátiles **Jackery Explorer**: batería, carga, potencia de entrada y salida, autonomía, salidas, entradas y modo SAI en Gladys, en directo a través de la nube de Jackery, con escenas que reaccionan a un error, una alarma o una estación desconectada, y un widget del panel.

Documentación de usuario: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Sin relación con Jackery. Habla con la nube de la app Jackery, que no tiene API pública oficial: escrita según las notas de protocolo de [jlopez/socketry](https://github.com/jlopez/socketry) (MIT) y el comportamiento observado por [theak/jackery-homeassistant](https://github.com/theak/jackery-homeassistant) y [YanivErel-code/jackery-monitor](https://github.com/YanivErel-code/jackery-monitor) (MIT; ningún código copiado). Probada contra una nube simulada y los puntos de acceso reales de inicio de sesión y del broker (una cuenta desconocida rechazada); todavía no con una estación real.

## Funciones

- **La estación de energía como dispositivo de Gladys**: batería, carga, temperatura, potencia de entrada / salida / CA / coche / solar, tiempo hasta carga completa y autonomía, tensión CA.
- **Órdenes**: salidas CA, CC, USB y de coche, entradas CA y CC (detener la carga), modo SAI, carga ultrarrápida, luz, velocidad de carga, protección de la batería; cada una confirmada por la estación, nunca un estado optimista.
- **En directo**: el broker MQTT de Jackery envía los cambios; lecturas HTTP cada 5 minutos de respaldo (cada minuto sin el enlace en directo).
- **Una sesión por cuenta Jackery**: conservada 30 días entre reinicios, segunda cuenta recomendada, espera suave cuando la app del móvil recupera la sesión.
- **4 disparadores de escena**, **1 widget del panel** (abajo), un botón **Probar la conexión**.
- Cuatro idiomas en todo: inglés, francés, alemán, español.

## Funcionamiento

![Arquitectura: el contenedor de la integración lee la nube de Jackery por HTTPS, recibe los cambios en directo y envía las órdenes por su broker MQTT (ilustración)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[contenedor gladys-jackery]
  I -- "dispositivos, estados cambiados, eventos de escena, widget" --> G
  I -- "HTTPS iot.jackeryapp.com/v1: inicio de sesión, estaciones, propiedades" --> C[Nube de Jackery]
  I <-- "MQTTS emqx.jackeryapp.com:8883: cambios, órdenes" --> C
  C <--> P[Jackery Explorer, wifi]
  S[(/data/state.json)] -- "sesión, identificador de instalación" --> I
```

De una lectura a una orden:

```mermaid
sequenceDiagram
  participant U as Usuario
  participant G as Gladys
  participant I as Integración
  participant C as Nube de Jackery
  I->>C: POST /auth/login (cifrado)
  C-->>I: userId, token, clave MQTT
  I->>C: GET /device/bind/list, /device/property
  I->>G: dispositivos descubiertos (uno por estación)
  U->>G: Descubrimiento, añadir la estación
  C-->>I: MQTT DevicePropertyChange (ip, op, rb…)
  I->>G: estados cambiados (cada 10 s como mucho)
  U->>G: salida CA apagada
  G->>I: setValue ac-output = 0
  I->>C: orden MQTT actionId 4 {oac: 0}
  C-->>I: DevicePropertyChange {oac: 0}
  I->>G: salida CA = 0
```

### Transporte

Nube: `iot.jackeryapp.com` (HTTPS) y `emqx.jackeryapp.com` (MQTT sobre TLS, certificado de la CA de Jackery). Los datos de la estación ya pasan por esta nube para la app Jackery; Gladys envía allí sus credenciales. La sesión (token, clave MQTT) se guarda en `/data/state.json` (modo 0600); el correo no se guarda.

## Dispositivos y funciones

| Función                                           | Categoría / tipo                      | Unidad  |
| ------------------------------------------------- | ------------------------------------- | ------- |
| Batería                                           | `battery-storage` / battery-level     | %       |
| Cargando                                          | `battery` / charging                  | —       |
| Temperatura de la batería                         | `device-temperature-sensor` / decimal | °C      |
| Potencia de entrada, de salida, entrada CA, coche | `energy-sensor` / power               | W       |
| Potencia de entrada solar                         | `energy-production-sensor` / power    | W       |
| Tiempo hasta carga completa, autonomía            | `duration` / integer                  | minutos |
| Tensión de salida CA                              | `energy-sensor` / voltage             | V       |
| Salidas, entradas, SAI, carga ultrarrápida        | `switch` / binary                     | —       |
| Luz, velocidad de carga, protección               | `text` / `select`                     | —       |

Solo se ofrecen las funciones que indica una estación (los modelos difieren). 5994 minutos significa «más de 99,9 h», lo que muestra la estación cuando no hay nada que cargar ni alimentar.

## Disparadores, acciones de escena y widgets

![Ilustración generada del widget Estación energía: indicador de batería, potencias de entrada, salida y solar, tiempo hasta carga completa, salidas — no es una captura de pantalla](docs/assets/widgets.es.png)

| Tipo       | Clave                | Uso                                                       |
| ---------- | -------------------- | --------------------------------------------------------- |
| Disparador | `error_raised`       | Una estación indica un nuevo código de error              |
| Disparador | `alarm_raised`       | Empieza una alarma de temperatura o de potencia           |
| Disparador | `connection_changed` | Una estación se desconecta o vuelve                       |
| Disparador | `session_changed`    | Otro inicio de sesión cerró la sesión de Gladys, o vuelve |
| Widget     | `station`            | Batería, potencia, solar, tiempo, salidas, conexión       |

Sin acción de escena: las órdenes son funciones del dispositivo («Controlar un dispositivo»). Ejemplos: cuando la batería baja del 20 % → apagar la salida CA; a las 22:00 entrada CA encendida, a las 6:00 apagada (carga en horas valle); cuando la estación indica un error → enviar `{{triggerEvent.data.station}}: {{triggerEvent.data.code}}`.

## Requisitos

- Gladys Assistant **5.3.0** o posterior (las instancias más antiguas no pueden instalarla).
- Una Jackery Explorer añadida en la app Jackery, por wifi.
- Recomendado: una segunda cuenta Jackery, con la que se comparte la estación (Jackery solo permite un inicio de sesión por cuenta a la vez).

## Instalación

- **Desde la tienda**: Integraciones → Jackery → Instalar.
- **Desde la URL del repositorio**: Integraciones → integración externa → `https://github.com/William-De71/gladys-jackery`.
- **Modo desarrollador**: ejecute `npm start` con las variables que da Gladys (vea Desarrollo).

## Configuración

| Campo o botón        | Por defecto | Significado                                                         |
| -------------------- | ----------- | ------------------------------------------------------------------- |
| Correo electrónico   | —           | La cuenta Jackery que usa Gladys (una segunda cuenta)               |
| Contraseña           | —           | Su contraseña (no un inicio de sesión con Google / Apple)           |
| Idioma de los textos | automático  | Nombres de las funciones y de sus opciones                          |
| Probar la conexión   | —           | Inicia sesión, lista las estaciones, comprueba el enlace en directo |

## Uso

1. Cree una segunda cuenta Jackery y comparta con ella su estación en la app Jackery.
2. Escriba esa cuenta y pulse **Probar la conexión**.
3. **Descubrimiento**, luego añada la estación de energía.
4. Añada el widget **Estación energía** a un panel y escriba sus escenas.

## Desarrollo

```bash
npm install
npm test                       # node --test, solo una nube simulada en 127.0.0.1
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg desde docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<idioma>.png
```

En local, el SDK lee `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` y `GLADYS_INTEGRATION_SELECTOR` (que da Gladys en modo desarrollador), y la integración lee `TZ` (primera estimación del idioma). `DEBUG=gladys-integration-sdk` muestra los registros del SDK.

Las pruebas cubren el cifrado del inicio de sesión (descifrado con una clave RSA de prueba), la contraseña MQTT, las medidas (escalas, solar, el valor 999), las órdenes y los mensajes del broker, el cliente HTTP contra una nube simulada (estaciones propias y compartidas, fin de sesión, inicio de sesión rechazado), el enlace en directo contra un broker falso (credenciales, temas, retrasos de reconexión, rechazo) y toda la integración contra el Gladys falso del SDK (estados, envíos en directo, órdenes confirmadas, reutilización de la sesión y espera, disparadores, el widget en cuatro idiomas). `test/structure.test.js` congela todas las claves que guardan los usuarios.

## Proceso de publicación

![Pipeline de publicación (ilustración)](docs/assets/release-pipeline.svg)

Cada fusión en `main` lanza la CI y luego calcula la versión a partir de los [Conventional Commits](https://www.conventionalcommits.org/) desde la última etiqueta: `feat` → menor, `fix` / `perf` → parche, `!` o `BREAKING CHANGE` → mayor (una menor por debajo de 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` solos no publican nada. Se genera la sección del changelog, se envía la etiqueta, se construye la imagen multiarquitectura, luego `main` recibe el commit de publicación, se crea la GitHub Release y un último trabajo comprueba la imagen pública, el validador de la tienda y el topic.

- El título de la pull request se convierte en el commit squash y luego en la línea del changelog: escríbalo en inglés, para el usuario (`pr-title.yml` lo comprueba). Nunca edite `CHANGELOG.md` a mano.
- La 1.0.0 es una decisión: Actions → Release → Run workflow con `release-as: 1.0.0`. `dry-run` muestra la versión y las notas sin publicar nada.
- **Rama protegida**: los rulesets exigen una pull request en `main` y bloquean las etiquetas `v*`; solo pasan el mantenedor y las deploy keys. La publicación envía con la deploy key del entorno `release` (secreto `RELEASE_DEPLOY_KEY`, solo `main`): una ejecución desde otra rama nunca la obtiene. `build.yml` y `github-release.yml` no arrancan con una etiqueta: la publicación los llama, o láncelos a mano (Actions → Run workflow, con `version` para la imagen) para terminar una publicación.
- Tras la primera publicación, haga público el paquete `ghcr.io` (Package settings → Change visibility), si no Gladys no puede descargarlo.

## Solución de problemas

Vea [docs/es.md](docs/es.md#solución-de-problemas). Informe de los problemas con las versiones de Gladys y de la integración, el modelo de la estación, el resultado de «Probar la conexión» y los registros de la integración.

## Contribuir

Issues y pull requests bienvenidas. Ejecute `npm run format:check && npm run lint && npm test` antes de abrir una pull request, y no cambie ningún identificador externo ni ninguna clave guardada (vea [CLAUDE.md](CLAUDE.md)).

## Seguridad

Vea [SECURITY.md](SECURITY.md): informe de las vulnerabilidades en privado. La contraseña es un campo `secret` de Gladys, enviado solo a la nube de Jackery (cifrado como lo hace la app, por HTTPS). La sesión guardada en `/data` da acceso a las estaciones de la cuenta: use una segunda cuenta, compartida solo con la estación.

## Capturas próximas

Las imágenes de arriba son ilustraciones, no capturas de pantalla. Las capturas reales irán en `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (cuenta y «Probar la conexión»), `discovery.png` (la estación encontrada), `device.png` (sus funciones), `scene.png` (carga en horas valle).

## Licencia

[Apache License 2.0](LICENSE) — vea también [NOTICE](NOTICE). Jackery y Explorer son marcas de Jackery Inc., citadas aquí solo para decir con qué estaciones funciona la integración. Gracias a la documentación y al SDK de Gladys, y a los autores de socketry, jackery-homeassistant y jackery-monitor.
