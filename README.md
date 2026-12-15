# Gamemasters : notifications

Extension Firefox locale : les notifications de
[thegamemasters.fr](https://thegamemasters.fr/notifications) (retours en stock,
baisses de prix, commentaires) sur le bureau, une fois connecté au site.

## Ce qu'elle fait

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

Le compte du conteneur par défaut passe par les cookies de Firefox. Pour un
autre conteneur, l'extension joint elle-même les cookies du conteneur à sa
requête (`webRequest`) et range dans le conteneur ceux que le site renvoie :
Supabase renouvelle la session au fil des requêtes, et un renouvellement perdu
déconnecterait le compte.

## L'installer

1. Ouvrir `about:debugging#/runtime/this-firefox` dans Firefox.
2. « Charger un module complémentaire temporaire… », choisir
   `extension/manifest.json`.
3. Être connecté à thegamemasters.fr dans ce Firefox.

Un module temporaire disparaît au redémarrage de Firefox. Pour le garder, il
faut le faire signer par Mozilla sans le publier (canal « unlisted ») : il
n'apparaît pas sur addons.mozilla.org, mais le `.xpi` signé s'installe pour de
bon.

```powershell
npm run sign
```

Les clés d'API d'AMO (`WEB_EXT_API_KEY`, `WEB_EXT_API_SECRET`) sont lues dans
`.env` (non versionné), ou dans le fichier donné en argument
(`node scripts/signer.mjs ..\mister-no-prices\.env`) ; le script ne les
affiche pas. Chaque envoi demande une version neuve dans `manifest.json`.
Ensuite, dans `about:addons`, roue dentée, « Installer un module depuis un
fichier… », et choisir le `.xpi` de `web-ext-artifacts/`.

## Développer

```powershell
npm install
```

```powershell
npm test
```

```powershell
npm run lint
```

`test/fixtures/notifications.html` est un extrait de la vraie page, relevé le
15/12/2026, sans l'en-tête du compte ; `test/fixtures/deal.html`, les liens
marchands d'une page de deal, relevés le même jour. Si le site change sa mise en page, c'est
`extension/src/analyse.js` qu'il faut reprendre, et ce relevé qu'il faut
renouveler.
