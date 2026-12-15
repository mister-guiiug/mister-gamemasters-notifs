# Installer « Notifs pour Gamemasters » {{version}}

Extension Firefox, non officielle, qui affiche sur le bureau les notifications
de thegamemasters.fr (retours en stock, baisses de prix, réponses). Firefox 142
ou plus récent.

| Fichier du paquet                           | À quoi il sert                                                       |
| ------------------------------------------- | -------------------------------------------------------------------- |
| `mister-gamemasters-notifs-{{version}}.xpi` | l’extension **signée par Mozilla** : installation durable (§ 2, § 4) |
| `mister-gamemasters-notifs-{{version}}.zip` | l’extension non signée : essai, ou Firefox ESR / Developer (§ 3)     |
| `policies.json`                             | imposer l’extension sur un ordinateur (§ 4)                          |
| `SHA256SUMS`                                | vérifier que les fichiers n’ont pas été altérés (§ 5)                |

Le `.xpi` n’existe que si le paquet a été signé. S’il manque, passer au § 3.

**Le plus simple**, une fois l’extension publiée : ouvrir
<https://addons.mozilla.org/firefox/addon/gamemasters-notifs@mister-guiiug/> dans
Firefox, puis **Ajouter à Firefox**.

## 1. Prérequis : un compte thegamemasters.fr

L’extension lit la page des notifications du site avec la session de Firefox :
il faut y être connecté, dans les onglets normaux ou dans un conteneur. Elle ne
voit ni ne garde aucun identifiant.

## 2. Installer le fichier signé

1. Dans Firefox, ouvrir **≡ → Extensions et thèmes** (`about:addons`).
2. Cliquer sur la **roue dentée** → **Installer un module depuis un fichier…**
3. Choisir `mister-gamemasters-notifs-{{version}}.xpi`, puis **Ajouter**.

Cliquer ensuite sur l’icône de l’extension et, si elle le demande, autoriser
l’accès à thegamemasters.fr.

**Mises à jour** : automatiques depuis addons.mozilla.org. Releases :
<https://github.com/mister-guiiug/mister-gamemasters-notifs/releases>

## 3. Installer le fichier non signé (.zip)

- **Temporaire** : `about:debugging#/runtime/this-firefox` → **Charger un module
  complémentaire temporaire…** → `mister-gamemasters-notifs-{{version}}.zip`.
- **Durablement**, seulement ESR / Developer Edition / Nightly :
  `xpinstall.signatures.required` → `false`, puis installer le `.zip` comme au § 2.

## 4. Imposer l’extension (stratégie d’entreprise)

1. Copier `mister-gamemasters-notifs-{{version}}.xpi` dans un dossier stable, renommé
   `C:\Firefox\mister-gamemasters-notifs.xpi` (sans numéro de version).
2. Corriger `install_url` dans `policies.json` si besoin.
3. Copier `policies.json` dans `C:\Program Files\Mozilla Firefox\distribution\`.
4. Redémarrer Firefox. `about:policies` doit afficher **Active**.

## 5. Vérifier les empreintes

```powershell
Get-FileHash mister-gamemasters-notifs-{{version}}.xpi -Algorithm SHA256
```

Comparer avec la ligne correspondante de `SHA256SUMS`.
