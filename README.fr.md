# Gladys Jackery

[English](README.md) · **Français** · [Deutsch](README.de.md) · [Español](README.es.md)

[![Licence : Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-blue.svg)](LICENSE)
[![Dernière version](https://img.shields.io/github/v/release/William-De71/gladys-jackery?sort=semver)](https://github.com/William-De71/gladys-jackery/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-jackery/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-jackery/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Jackery pour Gladys Assistant](cover.jpg)

Intégration externe [Gladys Assistant](https://gladysassistant.com) pour les stations électriques portables **Jackery Explorer** : batterie, charge, puissances d’entrée et de sortie, autonomie, sorties, entrées et mode onduleur dans Gladys, en direct par le cloud Jackery, avec des scènes qui réagissent à une erreur, une alarme ou une station hors ligne, et un widget de tableau de bord.

Documentation utilisateur : [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Non affiliée à Jackery. Elle parle au cloud de l’appli Jackery, qui n’a pas d’API publique officielle : écrite d’après les notes de protocole de [jlopez/socketry](https://github.com/jlopez/socketry) (MIT) et le comportement observé par [theak/jackery-homeassistant](https://github.com/theak/jackery-homeassistant) et [YanivErel-code/jackery-monitor](https://github.com/YanivErel-code/jackery-monitor) (MIT ; aucun code copié). Testée contre un faux cloud et les vrais points d’accès de connexion et du broker (un compte inconnu refusé) ; pas encore avec une vraie station.

## Fonctionnalités

- **La station électrique comme appareil Gladys** : batterie, charge, température, puissances d’entrée / sortie / secteur / allume-cigare / solaire, temps avant charge complète et autonomie, tension secteur.
- **Commandes** : sorties AC, DC, USB et allume-cigare, entrées secteur et DC (arrêter la charge), mode onduleur, charge ultra-rapide, lampe, vitesse de charge, protection de la batterie ; chacune confirmée par la station, jamais d’état optimiste.
- **En direct** : le broker MQTT de Jackery pousse les changements ; lectures HTTP toutes les 5 minutes en secours (chaque minute sans le lien en direct).
- **Une session par compte Jackery** : gardée 30 jours entre les redémarrages, second compte conseillé, attente en douceur quand l’appli du téléphone reprend la session.
- **4 déclencheurs de scène**, **1 widget de tableau de bord** (ci-dessous), un bouton **Tester la connexion**.
- Quatre langues partout : anglais, français, allemand, espagnol.

## Fonctionnement

![Architecture : le conteneur de l’intégration lit le cloud Jackery en HTTPS, reçoit les changements en direct et envoie les commandes par son broker MQTT (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[conteneur gladys-jackery]
  I -- "appareils, états modifiés, événements de scène, widget" --> G
  I -- "HTTPS iot.jackeryapp.com/v1 : connexion, stations, propriétés" --> C[Cloud Jackery]
  I <-- "MQTTS emqx.jackeryapp.com:8883 : changements, commandes" --> C
  C <--> P[Jackery Explorer, Wi-Fi]
  S[(/data/state.json)] -- "session, identifiant d’installation" --> I
```

D’une lecture à une commande :

```mermaid
sequenceDiagram
  participant U as Utilisateur
  participant G as Gladys
  participant I as Intégration
  participant C as Cloud Jackery
  I->>C: POST /auth/login (chiffré)
  C-->>I: userId, jeton, clé MQTT
  I->>C: GET /device/bind/list, /device/property
  I->>G: appareils découverts (un par station)
  U->>G: Découverte, ajout de la station
  C-->>I: MQTT DevicePropertyChange (ip, op, rb…)
  I->>G: états modifiés (toutes les 10 s au plus)
  U->>G: sortie AC coupée
  G->>I: setValue ac-output = 0
  I->>C: commande MQTT actionId 4 {oac: 0}
  C-->>I: DevicePropertyChange {oac: 0}
  I->>G: sortie AC = 0
```

### Transport

Cloud : `iot.jackeryapp.com` (HTTPS) et `emqx.jackeryapp.com` (MQTT sur TLS, certificat de l’autorité Jackery). Les données de la station passent déjà par ce cloud pour l’appli Jackery ; Gladys y envoie vos identifiants. La session (jeton, clé MQTT) est gardée dans `/data/state.json` (mode 0600) ; l’adresse e-mail n’est pas stockée.

## Appareils et fonctionnalités

| Fonctionnalité                                  | Catégorie / type                      | Unité   |
| ----------------------------------------------- | ------------------------------------- | ------- |
| Batterie                                        | `battery-storage` / battery-level     | %       |
| En charge                                       | `battery` / charging                  | —       |
| Température de la batterie                      | `device-temperature-sensor` / decimal | °C      |
| Puissance d’entrée, de sortie, secteur, voiture | `energy-sensor` / power               | W       |
| Puissance d’entrée solaire                      | `energy-production-sensor` / power    | W       |
| Temps avant charge complète, autonomie          | `duration` / integer                  | minutes |
| Tension de sortie secteur                       | `energy-sensor` / voltage             | V       |
| Sorties, entrées, onduleur, charge ultra-rapide | `switch` / binary                     | —       |
| Lampe, vitesse de charge, protection            | `text` / `select`                     | —       |

Seules les fonctionnalités que la station remonte sont proposées (les modèles diffèrent). 5994 minutes signifie « plus de 99,9 h », ce qu’affiche la station quand il n’y a rien à charger ni à alimenter.

## Déclencheurs, actions de scène et widgets

![Illustration générée du widget Station électrique : jauge de batterie, puissances d’entrée, de sortie et solaire, temps avant charge complète, sorties — pas une capture d’écran](docs/assets/widgets.fr.png)

| Type        | Clé                  | Usage                                                       |
| ----------- | -------------------- | ----------------------------------------------------------- |
| Déclencheur | `error_raised`       | Une station signale un nouveau code d’erreur                |
| Déclencheur | `alarm_raised`       | Une alarme de température ou de puissance démarre           |
| Déclencheur | `connection_changed` | Une station passe hors ligne ou revient                     |
| Déclencheur | `session_changed`    | Une autre connexion a fermé la session de Gladys, ou retour |
| Widget      | `station`            | Batterie, puissances, solaire, temps, sorties, connexion    |

Pas d’action de scène : les commandes sont des fonctionnalités de l’appareil (« Contrôler un appareil »). Exemples : quand la batterie passe sous 20 % → couper la sortie AC ; à 22 h entrée secteur allumée, à 6 h coupée (charge en heures creuses) ; quand la station signale une erreur → envoyer `{{triggerEvent.data.station}} : {{triggerEvent.data.code}}`.

## Prérequis

- Gladys Assistant **5.3.0** ou plus récent (les instances plus anciennes ne peuvent pas l’installer).
- Une Jackery Explorer ajoutée dans l’appli Jackery, en Wi-Fi.
- Conseillé : un second compte Jackery, avec qui la station est partagée (Jackery n’autorise qu’une connexion à la fois par compte).

## Installation

- **Depuis le store** : Intégrations → Jackery → Installer.
- **Depuis l’URL du dépôt** : Intégrations → intégration externe → `https://github.com/William-De71/gladys-jackery`.
- **Mode développeur** : lancez `npm start` avec les variables fournies par Gladys (voir Développement).

## Configuration

| Champ ou bouton     | Défaut      | Signification                                              |
| ------------------- | ----------- | ---------------------------------------------------------- |
| Adresse e-mail      | —           | Le compte Jackery qu’utilise Gladys (un second compte)     |
| Mot de passe        | —           | Son mot de passe (pas une connexion Google / Apple)        |
| Langue des textes   | automatique | Noms des fonctionnalités et de leurs options               |
| Tester la connexion | —           | Se connecte, liste les stations, vérifie le lien en direct |

## Utilisation

1. Créez un second compte Jackery et partagez-lui votre station dans l’appli Jackery.
2. Saisissez ce compte, puis cliquez sur **Tester la connexion**.
3. **Découverte**, puis ajoutez la station électrique.
4. Ajoutez le widget **Station électrique** à un tableau de bord, et écrivez vos scènes.

## Développement

```bash
npm install
npm test                       # node --test, un faux cloud sur 127.0.0.1 uniquement
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg depuis docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<langue>.png
```

En local, le SDK lit `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` et `GLADYS_INTEGRATION_SELECTOR` (fournies par Gladys en mode développeur), et l’intégration lit `TZ` (première estimation de la langue). `DEBUG=gladys-integration-sdk` affiche les journaux du SDK.

Les tests couvrent le chiffrement de la connexion (déchiffré avec une clé RSA de test), le mot de passe MQTT, les mesures (échelles, solaire, la valeur 999), les commandes et les messages du broker, le client HTTP contre un faux cloud (stations possédées et partagées, fin de session, connexion refusée), le lien en direct contre un faux broker (identifiants, sujets, délais de reconnexion, refus), et toute l’intégration contre le faux Gladys du SDK (états, poussées en direct, commandes confirmées, réutilisation de la session et attente, déclencheurs, le widget en quatre langues). `test/structure.test.js` fige toutes les clés que les utilisateurs stockent.

## Processus de release

![Pipeline de release (illustration)](docs/assets/release-pipeline.svg)

Chaque fusion sur `main` lance la CI, puis calcule la version d’après les [Conventional Commits](https://www.conventionalcommits.org/) depuis le dernier tag : `feat` → mineure, `fix` / `perf` → correctif, `!` ou `BREAKING CHANGE` → majeure (une mineure tant qu’on est sous 1.0.0) ; `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` seuls ne publient rien. La section du changelog est générée, le tag poussé, l’image multi-architecture construite, puis `main` reçoit le commit de release, la GitHub Release est créée et un dernier job vérifie l’image publique, le validateur du store et le topic.

- Le titre de la pull request devient le commit squash, puis la ligne du changelog : écrivez-le en anglais, pour l’utilisateur (`pr-title.yml` le vérifie). N’éditez jamais `CHANGELOG.md` à la main.
- La 1.0.0 est une décision : Actions → Release → Run workflow avec `release-as: 1.0.0`. `dry-run` montre la version et les notes sans rien publier.
- **Branche protégée** : des rulesets imposent une pull request sur `main` et verrouillent les tags `v*` ; seuls le mainteneur et les deploy keys passent. La release pousse avec la deploy key de l’environnement `release` (secret `RELEASE_DEPLOY_KEY`, `main` seulement) : un run depuis une autre branche ne l’obtient jamais. `build.yml` et `github-release.yml` ne démarrent pas sur un tag : la release les appelle, ou lancez-les à la main (Actions → Run workflow, avec `version` pour l’image) pour finir une release.
- Après la première release, rendez public le package `ghcr.io` (Package settings → Change visibility), sinon Gladys ne peut pas le télécharger.

## Dépannage

Voir [docs/fr.md](docs/fr.md#dépannage). Signalez un problème avec les versions de Gladys et de l’intégration, le modèle de la station, le résultat de « Tester la connexion » et les journaux de l’intégration.

## Contribuer

Issues et pull requests bienvenues. Lancez `npm run format:check && npm run lint && npm test` avant d’ouvrir une pull request, et ne changez aucun identifiant externe ni aucune clé stockée (voir [CLAUDE.md](CLAUDE.md)).

## Sécurité

Voir [SECURITY.md](SECURITY.md) : signalez les failles en privé. Le mot de passe est un champ `secret` de Gladys, envoyé uniquement au cloud Jackery (chiffré comme le fait l’appli, en HTTPS). La session gardée dans `/data` donne accès aux stations du compte : utilisez un second compte, partagé avec la seule station.

## Captures à venir

Les images ci-dessus sont des illustrations, pas des captures d’écran. Les vraies captures iront dans `docs/assets/screenshots/` (PNG, 1280 × 800) : `configuration.png` (compte et « Tester la connexion »), `discovery.png` (la station trouvée), `device.png` (ses fonctionnalités), `scene.png` (charge en heures creuses).

## Licence

[Apache License 2.0](LICENSE) — voir aussi [NOTICE](NOTICE). Jackery et Explorer sont des marques de Jackery Inc., citées ici uniquement pour dire avec quelles stations l’intégration fonctionne. Merci à la documentation et au SDK de Gladys, et aux auteurs de socketry, jackery-homeassistant et jackery-monitor.
