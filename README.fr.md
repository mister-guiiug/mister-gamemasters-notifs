<p align="center">
  <img src="extension/icons/icone.svg" alt="" width="112">
</p>

<h1 align="center">Notifs pour Gamemasters</h1>

<p align="center">
  <strong>Une extension Firefox, non officielle, qui affiche sur le bureau les notifications<br>
  de thegamemasters.fr : retours en stock, baisses de prix, réponses. Tout en local.</strong>
</p>

<p align="center">
  <a href="https://github.com/mister-guiiug/mister-gamemasters-notifs/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/mister-guiiug/mister-gamemasters-notifs/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Firefox 142+" src="https://img.shields.io/badge/Firefox-142%2B-FF7139?logo=firefoxbrowser&logoColor=white">
  <img alt="Aucune donnée collectée" src="https://img.shields.io/badge/donn%C3%A9es%20collect%C3%A9es-aucune-2ea44f">
  <a href="LICENSE"><img alt="Licence MIT" src="https://img.shields.io/github/license/mister-guiiug/mister-gamemasters-notifs?color=blue"></a>
</p>

<p align="center">
  <a href="README.md">Read in English</a>
  · <a href="https://github.com/mister-guiiug/mister-no-noise">Extensions sœurs : Sans bruit</a>, <a href="https://github.com/mister-guiiug/mister-no-prices">Sans prix</a>
</p>

<p align="center">
  <img src="amo/captures/1-notifications.png" alt="Une notification de bureau et la fenêtre de l'extension" width="640">
</p>

<table>
  <tr>
    <td><img src="amo/captures/2-comptes.png" alt="Deux comptes, chacun dans son conteneur"></td>
    <td><img src="amo/captures/3-reglages.png" alt="Heures calmes et réglages"></td>
  </tr>
  <tr>
    <td align="center"><sub>Un compte par conteneur Firefox</sub></td>
    <td align="center"><sub>Heures calmes, lien direct vers le marchand</sub></td>
  </tr>
</table>

> Extension **non officielle**, sans lien avec Gamemasters. Elle lit la page
> Notifications du site avec ta propre session, comme si tu l'ouvrais toi-même.

## Fonctions

- Toutes les 2 minutes (réglable de 1 à 30), elle lit la page
  `/notifications` avec la session Firefox : aucun identifiant n'est lu ni
  gardé, Firefox joint lui-même les cookies du site.
- Chaque nouveauté devient une notification Firefox, avec l'image du deal ;
  au-delà de 3 d'un coup, une seule notification les résume. Un clic ouvre
  le lien `/notifications/ouvrir/…` du site, comme dans l'app, ce qui la
  marque lue.
- Le badge de l'icône montre le nombre de non lues annoncé par le site, sinon
  les nouveautés pas encore regardées ; `!` quand la session est tombée ou que
  le site demande une vérification.
- Au premier passage, tout l'existant est tenu pour déjà vu : pas de déluge.

## Les réglages

- **Notifier : Alertes / Commentaires**, par compte. Une seule case cochée :
  l'extension lit la page filtrée du site (`?filtre=alertes` ou
  `?filtre=commentaires`). Aucune : le badge suit encore, sans notification.
  Changer les cases tient l'existant pour déjà vu.
- **Heures calmes** (par exemple de 22:00 à 08:00) : aucune notification
  pendant ces heures. Ce qui arrive est gardé (50 au plus par compte) et montré
  à la première vérification qui suit, résumé en une seule notification
  au-delà de 3. Le badge, lui, continue de compter.
- **Au clic : la page du deal ou le site du marchand.** Pour le marchand,
  l'extension ouvre la notification en tâche de fond (elle passe donc en lue),
  cherche sur la page du deal le lien sortant du marchand de l'alerte
  (« Darty · 649.99 € » → le lien « Darty »), et ouvre celui-ci. Les noms ne
  s'écrivent pas pareil partout (« Rueducommerce » dans l'alerte, « Rue du
  Commerce » sur le deal) : la comparaison ignore espaces, accents et casse, et
  regarde aussi l'adresse `/marchand/…` qui précède le lien. Faute de lien, la
  page du deal.
- **Le site ne répond pas** (erreur, vérification Cloudflare, pas de réseau) :
  l'attente double à chaque échec d'affilée (4, 8, 16, 32 min, jusqu'à une
  heure, pour un intervalle de 2 min), et reprend son rythme au premier succès.
  « Vérifier » passe outre.
- **Tout lu** : le site n'a pas de bouton pour tout marquer lu (seulement
  « Tout supprimer »). L'extension ouvre donc en tâche de fond les N plus
  récentes, N étant le nombre de non lues annoncé, d'abord sans suivre la
  redirection vers le deal ; si le site n'en tient pas compte, en la suivant.
  S'il en reste, la fenêtre le dit.

## Plusieurs comptes

Un compte = un conteneur Firefox : chacun garde ses propres cookies, donc sa
propre session. Depuis la fenêtre de l'icône :

- **Ajouter un compte** : choisir un conteneur, ou en créer un
  (« Gamemasters N »), puis se connecter sur le site qui s'ouvre dedans.
- **Se connecter** : ouvre `/connexion` dans le conteneur du compte. La
  connexion se fait sur le site (Google, Apple ou e-mail) : l'extension ne voit
  aucun identifiant. Elle repère la nouvelle session à l'arrivée de ses cookies.
- **Se déconnecter** : ouvre `/compte` dans un onglet discret du conteneur,
  clique le bouton « Se déconnecter » du site, attend la fin de la session et
  referme l'onglet.
- **✕** : ne plus suivre le compte ; la session et le conteneur restent.

Le compte des onglets normaux (sans conteneur) passe par les cookies de Firefox. Pour un
autre conteneur, l'extension joint elle-même les cookies du conteneur à sa
requête (`webRequest`) et range dans le conteneur ceux que le site renvoie :
Supabase renouvelle la session au fil des requêtes, et un renouvellement perdu
déconnecterait le compte.

## Installation

1. Installer l'extension :
   - **Depuis Modules Firefox** (une fois publiée) :
     [addons.mozilla.org/firefox/addon/gamemasters-notifs@mister-guiiug](https://addons.mozilla.org/firefox/addon/gamemasters-notifs@mister-guiiug/),
     ou le `.xpi` signé de la
     [dernière release](https://github.com/mister-guiiug/mister-gamemasters-notifs/releases/latest),
     installé depuis `about:addons` → roue dentée → _Installer un module depuis
     un fichier…_.
   - **Essai** : `about:debugging` → _Ce Firefox_ → _Charger un module
     temporaire…_ → `extension/manifest.json`. Il disparaît au redémarrage de
     Firefox.
2. Être connecté à thegamemasters.fr dans Firefox, puis cliquer sur l'icône
   de l'extension. Si elle le demande, autoriser l'accès au site.

## Permissions

| Permission                           | Pourquoi                                                                                                     |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `thegamemasters.fr`                  | Lire la page Notifications, et la page d'un deal pour trouver le lien du marchand.                           |
| `alarms`, `notifications`, `storage` | Vérifier à intervalle régulier, afficher les notifications, garder les réglages.                             |
| `cookies`, `contextualIdentities`    | Un compte par conteneur : lire la session d'un conteneur, créer le conteneur d'un nouveau compte.            |
| `webRequest`, `webRequestBlocking`   | Joindre les cookies d'un conteneur aux seules requêtes de l'extension, et y ranger ceux que le site renvoie. |
| `scripting`                          | Se déconnecter : cliquer le bouton « Se déconnecter » du site, dans un onglet discret du conteneur.          |

Aucune donnée collectée, aucun serveur tiers : l'extension ne parle qu'à
thegamemasters.fr.

## Développement

```sh
npm ci
npm test            # node --test
npm run lint:js     # ESLint
npm run format:check
npm run lint        # web-ext lint
npm start           # Firefox avec l'extension chargée
npm run captures    # captures de la fiche et icône PNG (Chrome)
npm run paquet      # zip ; avec WEB_EXT_API_KEY / WEB_EXT_API_SECRET (ou .env), SOUMET à addons.mozilla.org
```

La publication est automatique : monter la version et pousser, voir
[docs/MAINTENANCE.fr.md](docs/MAINTENANCE.fr.md).

`test/fixtures/notifications.html` est un extrait de la vraie page, relevé le
15/12/2026, sans l'en-tête du compte ; `test/fixtures/deal.html`, les liens
marchands d'une page de deal, relevés le même jour. Si le site change sa mise
en page, c'est `extension/src/analyse.js` qu'il faut reprendre, et ces relevés
qu'il faut renouveler.

## Licence

[MIT](LICENSE)
