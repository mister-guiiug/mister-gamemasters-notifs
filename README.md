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
  le lien `/notifications/ouvrir/…` du site, comme dans l'app.
- Le badge de l'icône montre le nombre de non lues annoncé par le site, sinon
  les nouveautés pas encore regardées ; `!` quand la session est tombée ou que
  le site demande une vérification.
- Au premier passage, tout l'existant est tenu pour déjà vu : pas de déluge.

## L'installer

1. Ouvrir `about:debugging#/runtime/this-firefox` dans Firefox.
2. « Charger un module complémentaire temporaire… », choisir
   `extension/manifest.json`.
3. Être connecté à thegamemasters.fr dans ce Firefox.

Un module temporaire disparaît au redémarrage de Firefox. Pour le garder, il
faut le faire signer par Mozilla sans le publier (canal « unlisted ») :

```powershell
npx web-ext sign --source-dir extension --channel unlisted
```

(clés `WEB_EXT_API_KEY` et `WEB_EXT_API_SECRET` dans l'environnement), puis
installer le `.xpi` obtenu.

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
15/12/2026, sans l'en-tête du compte. Si le site change sa mise en page, c'est
`extension/src/analyse.js` qu'il faut reprendre, et ce relevé qu'il faut
renouveler.
