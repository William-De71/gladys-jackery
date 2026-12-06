# Jackery

## Presentación

Esta integración lleva sus estaciones de energía portátiles **Jackery Explorer** a Gladys, a través de la nube de Jackery, como la app Jackery: nivel de batería, carga, potencia de entrada y salida (CA, coche, solar), tiempo hasta carga completa y autonomía restante, temperatura de la batería; y controla las salidas CA, CC, USB y de coche, las entradas CA y CC, el modo SAI, la carga ultrarrápida, la luz, la velocidad de carga y la protección de la batería.

Usos típicos: apagar la salida CA cuando nada la necesita, dejar que la estación solo cargue en horas valle, recibir un mensaje cuando la batería baja del 20 % durante un corte de luz, o cuando la estación indica un error.

Compatibles: los modelos Explorer de la app Jackery (Explorer 240, 280 Plus, 300 Plus, 600 Plus, 700 Plus, 1000 Plus, 1000 Pro2, 2000, 2000 Plus, 3000 Pro), conectados por wifi. No compatibles: las estaciones de la app «Jackery Home» (HomePower, SolarVault), que usan otra nube.

## Requisitos previos

- Gladys Assistant 5.3.0 o posterior.
- Una estación de energía añadida en la app Jackery y conectada por wifi.
- **Una segunda cuenta Jackery, muy recomendada.** Jackery solo permite un inicio de sesión por cuenta a la vez: cuando Gladys inicia sesión, la app del móvil se desconecta, y al revés. Cree una segunda cuenta en la app Jackery (con un correo y una contraseña, no «Iniciar sesión con Google / Apple»), comparta con ella su estación desde la app (control total, para enviar órdenes) y dé esa segunda cuenta a Gladys.

## Configuración

1. **Correo electrónico** y **Contraseña**: la cuenta Jackery que usa Gladys (la segunda cuenta).
2. **Idioma de los textos**: el idioma de los nombres de las funciones; automático sigue su panel.
3. Pulse **Probar la conexión**: inicia sesión, lista las estaciones de energía de la cuenta y comprueba el enlace en directo.

Gladys conserva su sesión unos 30 días y la reutiliza tras un reinicio (se guarda en la carpeta de datos de la integración, el correo no). Solo vuelve a iniciar sesión cuando hace falta.

## Uso

### Dispositivos

Abra **Descubrimiento**: un dispositivo por estación de energía, con las funciones que indica (los modelos difieren).

| Función                                            | Tipo en Gladys                                   |
| -------------------------------------------------- | ------------------------------------------------ |
| Batería                                            | Nivel de almacenamiento, %                       |
| Cargando                                           | Batería cargando, sí / no                        |
| Temperatura de la batería                          | Temperatura del dispositivo, °C                  |
| Potencia de entrada, de salida, entrada CA y coche | Potencia, W                                      |
| Potencia de entrada solar                          | Potencia de producción, W (entrada − CA − coche) |
| Tiempo hasta carga completa, autonomía restante    | Duración, minutos (5994 = «más de 99,9 h»)       |
| Tensión de salida CA                               | Tensión, V                                       |
| Salidas CA, CC, USB, coche; entradas CA y CC       | Interruptor                                      |
| Modo SAI, carga ultrarrápida                       | Interruptor                                      |
| Luz, velocidad de carga, protección de la batería  | Opción                                           |

Apagar la **Entrada CA** o la **Entrada CC** detiene la carga por esa entrada: una escena puede dejar que la estación solo cargue en horas valle.

Una orden sale por el enlace en directo, luego Gladys espera la confirmación de la estación (10 segundos); sin confirmación, lee la estación y muestra su estado real. Una estación compartida en solo lectura con la cuenta de Gladys no se puede controlar.

### Widget del panel

![Ilustración generada del widget Estación energía: indicador de batería, potencias de entrada, salida y solar, tiempo hasta carga completa, salidas — no es una captura de pantalla](https://raw.githubusercontent.com/William-De71/gladys-jackery/main/docs/assets/widgets.es.png)

**Estación energía**: el indicador de batería, las potencias de entrada y salida, la entrada solar, el tiempo hasta carga completa mientras carga (si no, la autonomía), el estado de las salidas y de la estación, y un aviso cuando se pierde la estación o la sesión de Gladys. Ajuste: la estación de energía (la primera si está vacío).

### Escenas

Disparadores:

- **Error en una estación de energía**: indica un nuevo código de error (sobrecarga, sobrecalentamiento, avería…).
- **Alarma de temperatura o de potencia**: activa una alarma de temperatura o de potencia (sobrecarga).
- **Estación de energía desconectada o en línea**: sale de la nube de Jackery (reposo, apagada, sin wifi) o vuelve.
- **Sesión de Gladys cerrada o recuperada**: otro inicio de sesión en la cuenta de Gladys cerró su sesión, o Gladys volvió a iniciar sesión.

Las órdenes son funciones del dispositivo: use la acción «Controlar un dispositivo». Una medida (batería, potencia, autonomía) es un valor de dispositivo: use la condición «Valor de un dispositivo».

Ejemplos:

- Cuando la batería de la estación baja del 20 % → apagar la salida CA y enviar un mensaje.
- A las 22:00 → entrada CA encendida; a las 6:00 → entrada CA apagada (carga solo en horas valle).
- Cuando la estación indica un error → enviar `{{triggerEvent.data.station}}: error {{triggerEvent.data.code}}` a su móvil.

### Transporte

Nube: las medidas vienen de la nube de Jackery (`iot.jackeryapp.com`), cada 5 minutos, y en directo de su broker MQTT (`emqx.jackeryapp.com`, TLS); sin el enlace en directo, cada minuto. Los datos de la estación ya pasan por esta nube para la app Jackery; Gladys envía allí sus credenciales. No es una API oficial de Jackery: puede cambiar.

## Solución de problemas

- **«Otro inicio de sesión en esta cuenta cerró la sesión de Gladys»**: se abrió la app del móvil con la misma cuenta. Gladys espera (2, 10, 30 y luego 60 minutos) antes de volver a iniciar sesión, para no desconectar el móvil enseguida. Use una segunda cuenta (vea Requisitos previos).
- **«Jackery rechazó el inicio de sesión»**: compruebe el correo y la contraseña; una cuenta creada con Google o Apple no tiene contraseña: cree una cuenta con un correo. Gladys no vuelve a intentarlo hasta que cambie la configuración.
- **«esta cuenta no tiene ninguna estación de energía»**: comparta su estación con la cuenta de Gladys en la app Jackery.
- **Sin enlace en directo**: las medidas siguen cada minuto; una orden necesita el enlace en directo: inténtelo un poco más tarde.
- **La estación está desconectada**: está en reposo o perdió el wifi; despiértela o compruebe su wifi en la app Jackery.
- Para informar de un problema: las versiones de Gladys y de la integración, el resultado de «Probar la conexión» y los registros de la integración (Integraciones → Jackery).
