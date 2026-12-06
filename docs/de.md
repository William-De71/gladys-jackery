# Jackery

## Überblick

Diese Integration bringt deine tragbaren Powerstations **Jackery Explorer** über die Jackery-Cloud in Gladys, wie die Jackery-App: Akkustand, Laden, Ein- und Ausgangsleistung (AC, Kfz, Solar), Zeit bis voll und Restlaufzeit, Akkutemperatur; und sie steuert die AC-, DC-, USB- und Kfz-Ausgänge, den AC- und DC-Eingang, den USV-Modus, das Superschnellladen, das Licht, die Ladegeschwindigkeit und den Akkuschutz.

Typische Anwendungen: den AC-Ausgang ausschalten, wenn nichts ihn braucht, die Station nur im Niedertarif laden lassen, eine Nachricht erhalten, wenn der Akku bei einem Stromausfall unter 20 % fällt oder die Station einen Fehler meldet.

Unterstützt: die Explorer-Modelle der Jackery-App (Explorer 240, 280 Plus, 300 Plus, 600 Plus, 700 Plus, 1000 Plus, 1000 Pro2, 2000, 2000 Plus, 3000 Pro) mit WLAN. Nicht unterstützt: die Stationen der App „Jackery Home“ (HomePower, SolarVault), die eine andere Cloud nutzen.

## Voraussetzungen

- Gladys Assistant 5.3.0 oder neuer.
- Eine Powerstation, die in der Jackery-App hinzugefügt und mit dem WLAN verbunden ist.
- **Ein zweites Jackery-Konto, dringend empfohlen.** Jackery erlaubt nur eine Anmeldung pro Konto gleichzeitig: Meldet sich Gladys an, wird die Handy-App abgemeldet, und umgekehrt. Lege in der Jackery-App ein zweites Konto an (mit E-Mail-Adresse und Passwort, nicht „Mit Google / Apple anmelden“), teile deine Powerstation in der App mit ihm (volle Kontrolle, um Befehle zu senden) und gib dieses zweite Konto in Gladys ein.

## Konfiguration

1. **E-Mail-Adresse** und **Passwort**: das Jackery-Konto, das Gladys nutzt (das zweite Konto).
2. **Sprache der Texte**: die Sprache der Funktionsnamen; automatisch folgt deinem Dashboard.
3. Klicke auf **Verbindung testen**: Sie meldet sich an, listet die Powerstations des Kontos und prüft die Live-Verbindung.

Gladys behält seine Sitzung etwa 30 Tage und nutzt sie nach einem Neustart weiter (sie liegt im Datenordner der Integration, die E-Mail-Adresse nicht). Es meldet sich nur bei Bedarf neu an.

## Verwendung

### Geräte

Öffne **Erkennung**: ein Gerät pro Powerstation, mit den Funktionen, die sie meldet (die Modelle unterscheiden sich).

| Funktion                                           | Typ in Gladys                              |
| -------------------------------------------------- | ------------------------------------------ |
| Akku                                               | Speicherstand, %                           |
| Lädt                                               | Akku lädt, ja / nein                       |
| Akkutemperatur                                     | Gerätetemperatur, °C                       |
| Eingangs-, Ausgangs-, AC- und Kfz-Eingangsleistung | Leistung, W                                |
| Solar-Eingangsleistung                             | Erzeugungsleistung, W (Eingang − AC − Kfz) |
| Zeit bis voll, Restlaufzeit                        | Dauer, Minuten (5994 = „mehr als 99,9 h“)  |
| AC-Ausgangsspannung                                | Spannung, V                                |
| AC-, DC-, USB-, Kfz-Ausgang; AC- und DC-Eingang    | Schalter                                   |
| USV-Modus, Superschnellladen                       | Schalter                                   |
| Licht, Ladegeschwindigkeit, Akkuschutz             | Auswahl                                    |

Das Ausschalten von **AC-Eingang** oder **DC-Eingang** stoppt das Laden über diesen Eingang: Eine Szene kann die Station nur im Niedertarif laden lassen.

Ein Befehl geht über die Live-Verbindung, dann wartet Gladys auf die Bestätigung der Station (10 Sekunden); ohne Bestätigung liest es die Station und zeigt ihren echten Zustand. Eine nur lesend mit dem Konto von Gladys geteilte Station kann nicht gesteuert werden.

### Dashboard-Widget

![Generierte Illustration des Widgets Powerstation: Akkuanzeige, Eingangs-, Ausgangs- und Solarleistung, Zeit bis voll, Ausgänge – kein Screenshot](https://raw.githubusercontent.com/William-De71/gladys-jackery/main/docs/assets/widgets.de.png)

**Powerstation**: die Akkuanzeige, die Ein- und Ausgangsleistung, der Solareingang, die Zeit bis voll beim Laden (sonst die Restlaufzeit), der Zustand der Ausgänge und der Station sowie ein Hinweis, wenn die Station oder die Sitzung von Gladys verloren ist. Einstellung: die Powerstation (die erste, wenn leer).

### Szenen

Auslöser:

- **Fehler einer Powerstation**: Sie meldet einen neuen Fehlercode (Überlast, Überhitzung, Defekt…).
- **Temperatur- oder Leistungsalarm**: Sie löst einen Temperatur- oder Leistungsalarm (Überlast) aus.
- **Powerstation offline oder online**: Sie verlässt die Jackery-Cloud (Ruhezustand, aus, kein WLAN) oder kommt zurück.
- **Sitzung von Gladys beendet oder zurück**: Eine andere Anmeldung beim Konto von Gladys hat ihre Sitzung beendet, oder Gladys hat sich wieder angemeldet.

Die Befehle sind Funktionen des Geräts: Nutze die Aktion „Gerät steuern“. Ein Messwert (Akku, Leistung, Restlaufzeit) ist ein Gerätewert: Nutze die Bedingung „Gerätewert“.

Beispiele:

- Wenn der Akku der Station unter 20 % fällt → AC-Ausgang ausschalten und eine Nachricht senden.
- Um 22 Uhr → AC-Eingang an; um 6 Uhr → AC-Eingang aus (Laden nur im Niedertarif).
- Wenn die Station einen Fehler meldet → `{{triggerEvent.data.station}}: Fehler {{triggerEvent.data.code}}` an dein Handy senden.

### Transport

Cloud: Die Messwerte kommen aus der Jackery-Cloud (`iot.jackeryapp.com`) alle 5 Minuten und live von ihrem MQTT-Broker (`emqx.jackeryapp.com`, TLS); ohne Live-Verbindung jede Minute. Die Daten der Station laufen für die Jackery-App ohnehin über diese Cloud; Gladys sendet deine Zugangsdaten dorthin. Dies ist keine offizielle API von Jackery: Sie kann sich ändern.

## Fehlerbehebung

- **„Eine andere Anmeldung bei diesem Konto hat die Sitzung von Gladys beendet“**: Die Handy-App wurde mit demselben Konto geöffnet. Gladys wartet (2, 10, 30, dann 60 Minuten), bevor es sich neu anmeldet, um das Handy nicht sofort abzumelden. Nutze ein zweites Konto (siehe Voraussetzungen).
- **„Jackery hat die Anmeldung abgelehnt“**: Prüfe E-Mail-Adresse und Passwort; ein mit Google oder Apple angelegtes Konto hat kein Passwort: Lege ein Konto mit E-Mail-Adresse an. Gladys versucht es erst nach einer Änderung der Konfiguration erneut.
- **„dieses Konto hat keine Powerstation“**: Teile deine Station in der Jackery-App mit dem Konto von Gladys.
- **Keine Live-Verbindung**: Die Messwerte kommen weiter jede Minute; ein Befehl braucht die Live-Verbindung: Versuche es etwas später erneut.
- **Die Station ist offline**: Sie schläft oder hat ihr WLAN verloren; wecke sie auf oder prüfe ihr WLAN in der Jackery-App.
- Um ein Problem zu melden: die Versionen von Gladys und der Integration, das Ergebnis von „Verbindung testen“ und die Logs der Integration (Integrationen → Jackery).
