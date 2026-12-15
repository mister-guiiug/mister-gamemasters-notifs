# Maintenance

[English](MAINTAINING.md) · [Retour au README](../README.fr.md)

Publier et déployer. Même outillage que
[No Noise](https://github.com/mister-guiiug/mister-no-noise) : `amo.mjs` et
`paquet.mjs` sont jumeaux (seuls les noms changent).

## Publier une version

La publication est **automatique** : monter `version` dans
[`extension/manifest.json`](../extension/manifest.json) et `package.json` (les
tests les gardent alignés), pousser sur `main`. Un push qui ne change pas la
version ne publie rien.

[`publication.yml`](../.github/workflows/publication.yml), à chaque push sur
`main` et toutes les trois heures :

1. regarde si la release `v<version>` existe, ou si les secrets manquent ;
   dans les deux cas, s'arrête en vert ;
2. teste, valide (`web-ext lint`), puis **soumet** la version à
   addons.mozilla.org (canal « listed »), avec [`amo/fiche.json`](../amo/fiche.json)
   (description, catégorie, licence, notes pour les relecteurs) ;
3. une fois la version approuvée par Mozilla, télécharge le `.xpi` signé et
   publie la release `v<version>`. Pendant la relecture, le passage finit en
   vert ; le passage planifié suivant reprend.

Les secrets `AMO_API_KEY` et `AMO_API_SECRET` (addons.mozilla.org → Outils du
développeur → Gérer les clés d'API) ne sont passés qu'à l'étape de soumission.
Mozilla n'accepte un numéro de version **qu'une fois**, tous canaux confondus.

## Paquet de déploiement

`npm run paquet` construit `web-ext-artifacts/mister-gamemasters-notifs-<version>/` :

| Fichier                                   | Rôle                                              |
| ----------------------------------------- | ------------------------------------------------- |
| `mister-gamemasters-notifs-<version>.xpi` | signé par Mozilla — seulement avec les clés d'API |
| `mister-gamemasters-notifs-<version>.zip` | extension non signée                              |
| `INSTALLER.md`                            | guide d'installation pas à pas                    |
| `policies.json`                           | stratégie d'entreprise qui impose l'extension     |
| `SHA256SUMS`                              | empreintes                                        |

Les modèles sont dans [`deploiement/`](../deploiement/).

> Avec les clés d'API dans l'environnement ou `.env`, `npm run paquet`
> **soumet** la version à AMO. Sans clés, le paquet sort sans `.xpi`.

## La fiche addons.mozilla.org

[`fiche-amo.yml`](../.github/workflows/fiche-amo.yml) synchronise la fiche
quand ses sources changent sur `main`, et chaque jour. Il finit en vert sans
les secrets, ou tant que la fiche n'existe pas (avant la première soumission).

| Sur la fiche           | Vient de                                                                 |
| ---------------------- | ------------------------------------------------------------------------ |
| nom, résumé            | `extName`, `extDescription` de chaque langue (fr, en)                    |
| description, catégorie | [`amo/fiche.json`](../amo/fiche.json)                                    |
| page d'accueil         | `homepage_url` du manifeste                                              |
| icône                  | `extension/icons/icone-128.png`                                          |
| captures               | [`amo/captures.json`](../amo/captures.json) + `amo/captures/` (1280×800) |

Seuls les champs qui diffèrent sont modifiés ; une capture présente sur la
fiche mais pas dans le dépôt est signalée, jamais supprimée.

Régénérer les captures et l'icône PNG : `npm run captures` (Chrome +
`playwright-core`). Les captures affichent la vraie fenêtre de l'extension,
avec une API WebExtension factice et des notifications d'exemple.
