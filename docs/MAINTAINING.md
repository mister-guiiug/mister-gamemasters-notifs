# Maintaining

[Français](MAINTENANCE.fr.md) · [Back to the README](../README.md)

Releasing and deploying. Same tooling as
[No Noise](https://github.com/mister-guiiug/mister-no-noise): `amo.mjs` and
`paquet.mjs` are twins (only the names differ).

## Releasing a version

Publishing is **automated**: bump `version` in
[`extension/manifest.json`](../extension/manifest.json) and `package.json` (the
tests keep them aligned), push to `main`. A push that does not change the
version publishes nothing.

[`publication.yml`](../.github/workflows/publication.yml), on every push to
`main` and every three hours:

1. checks whether release `v<version>` exists, or whether the secrets are
   missing; either way, stops green;
2. tests, validates (`web-ext lint`), then **submits** the version to
   addons.mozilla.org (“listed” channel), with [`amo/fiche.json`](../amo/fiche.json)
   (description, category, licence, notes for the reviewers);
3. once Mozilla approves it, downloads the signed `.xpi` and publishes release
   `v<version>`. While under review the run ends green; the next scheduled run
   picks it up.

Secrets `AMO_API_KEY` and `AMO_API_SECRET` (addons.mozilla.org → Developer
Hub → Manage API Keys) are only passed to the submitting step. Mozilla accepts
a version number **once** across all channels.

## Deployment package

`npm run paquet` builds `web-ext-artifacts/mister-gamemasters-notifs-<version>/`:

| File                                      | Purpose                                             |
| ----------------------------------------- | --------------------------------------------------- |
| `mister-gamemasters-notifs-<version>.xpi` | signed by Mozilla — only with API keys              |
| `mister-gamemasters-notifs-<version>.zip` | unsigned extension                                  |
| `INSTALLER.md`                            | step-by-step install guide (French)                 |
| `policies.json`                           | enterprise policy that force-installs the extension |
| `SHA256SUMS`                              | checksums                                           |

Templates live in [`deploiement/`](../deploiement/).

> With API keys in the environment or `.env`, `npm run paquet` **submits** the
> version to AMO. Without keys, the package comes out without a `.xpi`.

## The addons.mozilla.org listing

[`fiche-amo.yml`](../.github/workflows/fiche-amo.yml) syncs the listing when
its sources change on `main`, and daily. It ends green without the secrets, or
while the listing does not exist yet (before the first submission).

| On the listing        | Comes from                                                               |
| --------------------- | ------------------------------------------------------------------------ |
| name, summary         | `extName`, `extDescription` per language (fr, en)                        |
| description, category | [`amo/fiche.json`](../amo/fiche.json)                                    |
| homepage              | the manifest’s `homepage_url`                                            |
| icon                  | `extension/icons/icone-128.png`                                          |
| screenshots           | [`amo/captures.json`](../amo/captures.json) + `amo/captures/` (1280×800) |

Only fields that differ are changed; a screenshot on the listing but not in
the repository is reported, never deleted.

Regenerate screenshots and the PNG icon: `npm run captures` (Chrome +
`playwright-core`). The screenshots render the real popup with a stubbed
WebExtension API and sample notifications.
