# Jackery

## Présentation

Cette intégration amène vos stations électriques portables **Jackery Explorer** dans Gladys, par le cloud Jackery, comme l’appli Jackery : niveau de batterie, charge, puissances d’entrée et de sortie (secteur, allume-cigare, solaire), temps avant charge complète et autonomie restante, température de la batterie ; et elle pilote les sorties AC, DC, USB et allume-cigare, les entrées secteur et DC, le mode onduleur (UPS), la charge ultra-rapide, la lampe, la vitesse de charge et la protection de la batterie.

Usages typiques : couper la sortie AC quand rien n’en a besoin, ne laisser la station se recharger qu’en heures creuses, recevoir un message quand la batterie passe sous 20 % pendant une coupure de courant, ou quand la station signale une erreur.

Pris en charge : les modèles Explorer de l’appli Jackery (Explorer 240, 280 Plus, 300 Plus, 600 Plus, 700 Plus, 1000 Plus, 1000 Pro2, 2000, 2000 Plus, 3000 Pro), connectés en Wi-Fi. Non pris en charge : les stations de l’appli « Jackery Home » (HomePower, SolarVault), qui passent par un autre cloud.

## Prérequis

- Gladys Assistant 5.3.0 ou plus récent.
- Une station électrique ajoutée dans l’appli Jackery et connectée en Wi-Fi.
- **Un second compte Jackery, vivement conseillé.** Jackery n’autorise qu’une connexion à la fois par compte : quand Gladys se connecte, l’appli du téléphone est déconnectée, et inversement. Créez un second compte dans l’appli Jackery (avec une adresse e-mail et un mot de passe, pas « Se connecter avec Google / Apple »), partagez-lui votre station depuis l’appli (contrôle complet, pour envoyer des commandes), et donnez ce second compte à Gladys.

## Configuration

1. **Adresse e-mail** et **Mot de passe** : le compte Jackery qu’utilise Gladys (le second compte).
2. **Langue des textes** : la langue des noms des fonctionnalités ; automatique suit votre tableau de bord.
3. Cliquez sur **Tester la connexion** : elle se connecte, liste les stations électriques du compte et vérifie le lien en direct.

Gladys garde sa session environ 30 jours et la réutilise après un redémarrage (elle est stockée dans le dossier de données de l’intégration, l’adresse e-mail ne l’est pas). Elle ne se reconnecte que si besoin.

## Utilisation

### Appareils

Ouvrez **Découverte** : un appareil par station électrique, avec les fonctionnalités qu’elle remonte (les modèles diffèrent).

| Fonctionnalité                                             | Type dans Gladys                                        |
| ---------------------------------------------------------- | ------------------------------------------------------- |
| Batterie                                                   | Niveau de stockage, %                                   |
| En charge                                                  | Batterie en charge, oui / non                           |
| Température de la batterie                                 | Température de l’appareil, °C                           |
| Puissance d’entrée, de sortie, secteur, allume-cigare      | Puissance, W                                            |
| Puissance d’entrée solaire                                 | Puissance de production, W (entrée − secteur − voiture) |
| Temps avant charge complète, autonomie restante            | Durée, minutes (5994 = « plus de 99,9 h »)              |
| Tension de sortie secteur                                  | Tension, V                                              |
| Sorties AC, DC, USB, allume-cigare ; entrées secteur et DC | Interrupteur                                            |
| Mode onduleur, charge ultra-rapide                         | Interrupteur                                            |
| Lampe, vitesse de charge, protection de la batterie        | Choix                                                   |

Couper l’**Entrée secteur** ou l’**Entrée DC** arrête la charge par cette entrée : une scène peut ne laisser la station se recharger qu’en heures creuses.

Une commande part par le lien en direct, puis Gladys attend la confirmation de la station (10 secondes) ; sans confirmation, elle relit la station et affiche son état réel. Une station partagée en lecture seule avec le compte de Gladys ne peut pas être pilotée.

### Widget de tableau de bord

![Illustration générée du widget Station électrique : jauge de batterie, puissances d’entrée, de sortie et solaire, temps avant charge complète, sorties — pas une capture d’écran](https://raw.githubusercontent.com/William-De71/gladys-jackery/main/docs/assets/widgets.fr.png)

**Station électrique** : la jauge de batterie, les puissances d’entrée et de sortie, l’entrée solaire, le temps avant charge complète pendant la charge (sinon l’autonomie), l’état des sorties et de la station, et un avertissement quand la station ou la session de Gladys est perdue. Réglage : la station électrique (la première si vide).

### Scènes

Déclencheurs :

- **Erreur sur une station électrique** : elle signale un nouveau code d’erreur (surcharge, surchauffe, panne…).
- **Alarme de température ou de puissance** : elle déclenche une alarme de température ou de puissance (surcharge).
- **Station électrique hors ligne ou en ligne** : elle quitte le cloud Jackery (veille, éteinte, sans Wi-Fi) ou revient.
- **Session de Gladys fermée ou rétablie** : une autre connexion au compte de Gladys a fermé sa session, ou Gladys s’est reconnectée.

Les commandes sont des fonctionnalités de l’appareil : utilisez l’action « Contrôler un appareil ». Une mesure (batterie, puissance, autonomie) est une valeur d’appareil : utilisez la condition « Valeur d’un appareil ».

Exemples :

- Quand la batterie de la station passe sous 20 % → couper la sortie AC et envoyer un message.
- À 22 h → entrée secteur allumée ; à 6 h → entrée secteur coupée (charge en heures creuses seulement).
- Quand la station signale une erreur → envoyer `{{triggerEvent.data.station}} : erreur {{triggerEvent.data.code}}` sur votre téléphone.

### Transport

Cloud : les mesures viennent du cloud Jackery (`iot.jackeryapp.com`), toutes les 5 minutes, et en direct de son broker MQTT (`emqx.jackeryapp.com`, TLS) ; sans le lien en direct, chaque minute. Les données de la station passent déjà par ce cloud pour l’appli Jackery ; Gladys y envoie vos identifiants. Ce n’est pas une API officielle de Jackery : elle peut changer.

## Dépannage

- **« Une autre connexion à ce compte a fermé la session de Gladys »** : l’appli du téléphone a été ouverte avec le même compte. Gladys attend (2, 10, 30, puis 60 minutes) avant de se reconnecter, pour ne pas déconnecter le téléphone aussitôt. Utilisez un second compte (voir Prérequis).
- **« Jackery a refusé la connexion »** : vérifiez l’adresse e-mail et le mot de passe ; un compte créé avec Google ou Apple n’a pas de mot de passe : créez un compte avec une adresse e-mail. Gladys ne réessaie pas tant que la configuration ne change pas.
- **« ce compte n’a aucune station électrique »** : partagez votre station avec le compte de Gladys dans l’appli Jackery.
- **Pas de lien en direct** : les mesures continuent chaque minute ; une commande a besoin du lien en direct : réessayez un peu plus tard.
- **La station est hors ligne** : elle est en veille ou a perdu son Wi-Fi ; réveillez-la ou vérifiez son Wi-Fi dans l’appli Jackery.
- Pour signaler un problème : les versions de Gladys et de l’intégration, le résultat de « Tester la connexion » et les journaux de l’intégration (Intégrations → Jackery).
