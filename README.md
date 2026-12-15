<p align="center">
  <img src="extension/icons/icone.svg" alt="" width="112">
</p>

<h1 align="center">Notifications for Gamemasters</h1>

<p align="center">
  <strong>An unofficial Firefox extension that shows thegamemasters.fr notifications<br>
  on your desktop: back in stock, price drops, replies. Entirely local.</strong>
</p>

<p align="center">
  <a href="https://github.com/mister-guiiug/mister-gamemasters-notifs/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/mister-guiiug/mister-gamemasters-notifs/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Firefox 142+" src="https://img.shields.io/badge/Firefox-142%2B-FF7139?logo=firefoxbrowser&logoColor=white">
  <img alt="No data collected" src="https://img.shields.io/badge/data%20collected-none-2ea44f">
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/github/license/mister-guiiug/mister-gamemasters-notifs?color=blue"></a>
</p>

<p align="center">
  <a href="README.fr.md">Lire en français</a>
  · <a href="https://github.com/mister-guiiug/mister-no-noise">Sister extensions: No Noise</a>, <a href="https://github.com/mister-guiiug/mister-no-prices">No Prices</a>
</p>

<p align="center">
  <img src="amo/captures/1-notifications.png" alt="A desktop notification and the extension's popup" width="640">
</p>

<table>
  <tr>
    <td><img src="amo/captures/2-comptes.png" alt="Two accounts, each in its own container"></td>
    <td><img src="amo/captures/3-reglages.png" alt="Quiet hours and settings"></td>
  </tr>
  <tr>
    <td align="center"><sub>One account per Firefox container</sub></td>
    <td align="center"><sub>Quiet hours, straight to the shop</sub></td>
  </tr>
</table>

> **Unofficial** extension, not affiliated with Gamemasters. It reads the
> site's Notifications page with your own session, as if you opened it
> yourself. The site and the extension's interface are in French.

## Features

- Every 2 minutes (1 to 30, adjustable), reads `/notifications` with your
  Firefox session: no password is read nor stored, Firefox attaches the site's
  cookies itself.
- Each new item becomes a desktop notification, with the deal's picture; more
  than 3 at once are summed up in one. A click opens the site's
  `/notifications/ouvrir/…` link, like the app, which marks it as read.
- The toolbar badge shows the unread count announced by the site; `!` when a
  session has ended or the site asks for a check.
- On the very first check, everything already there counts as seen: no flood.

## Settings

- **Notify: Alerts / Comments**, per account. With a single box ticked, the
  extension reads the site's filtered page (`?filtre=alertes` or
  `?filtre=commentaires`).
- **Quiet hours** (say 22:00 to 08:00): no notification meanwhile; what arrives
  is kept (50 per account at most) and shown at the first check afterwards.
  The badge keeps counting.
- **On click: the deal page or the shop.** For the shop, the extension opens
  the notification in the background (so it is marked as read), looks for the
  alert's shop among the deal's outbound links, and opens it. Names are not
  spelt the same everywhere ("Rueducommerce" in the alert, "Rue du Commerce" on
  the deal): spaces, accents and case are ignored, and the `/marchand/…` link
  before each outbound link is checked too. With no match, the deal page.
- **The site does not answer** (error, Cloudflare check, no network): the wait
  doubles after each failure in a row, up to an hour, and goes back to normal
  on the first success. "Vérifier" always checks right away.
- **Mark all as read**: the site has no such button, but opening a
  notification marks it read; the extension opens the N unread ones in the
  background.

## Several accounts

One account = one Firefox container, each with its own cookies, hence its own
session. From the popup: add an account (pick a container or create one), sign
in on the site that opens in it, sign out (the extension clicks the site's own
"Se déconnecter" button in a background tab of the container), or stop
following an account.

The account of the normal tabs (no container) uses Firefox's cookies. For any
other container, the extension attaches that container's cookies to its own
request (`webRequest`) and stores back in the container those the site
returns: Supabase renews the session along the way, and a lost renewal would
sign the account out.

## Installation

1. Install the extension:
   - **From Firefox Add-ons** (once published):
     [addons.mozilla.org/firefox/addon/gamemasters-notifs@mister-guiiug](https://addons.mozilla.org/firefox/addon/gamemasters-notifs@mister-guiiug/),
     or the signed `.xpi` of the
     [latest release](https://github.com/mister-guiiug/mister-gamemasters-notifs/releases/latest),
     installed from `about:addons` → gear → _Install Add-on From File…_.
   - **To try it**: `about:debugging` → _This Firefox_ → _Load Temporary
     Add-on…_ → `extension/manifest.json`. It disappears when Firefox restarts.
2. Be signed in to thegamemasters.fr in Firefox, then click the extension's
   icon. If asked, allow access to the site.

## Permissions

| Permission                           | Why                                                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `thegamemasters.fr`                  | Read the Notifications page, and a deal's page to find the shop's link.                                |
| `alarms`, `notifications`, `storage` | Check periodically, show notifications, keep the settings.                                             |
| `cookies`, `contextualIdentities`    | One account per container: read a container's session, create the container of a new account.          |
| `webRequest`, `webRequestBlocking`   | Attach a container's cookies to the extension's own requests only, and store back what the site sends. |
| `scripting`                          | Sign out: click the site's "Se déconnecter" button in a background tab of the container.               |

No data collected, no third-party server: the extension only talks to
thegamemasters.fr.

## Development

```sh
npm ci
npm test            # node --test
npm run lint:js     # ESLint
npm run format:check
npm run lint        # web-ext lint
npm start           # Firefox with the extension loaded
npm run captures    # listing screenshots and PNG icon (Chrome)
npm run paquet      # zip; with WEB_EXT_API_KEY / WEB_EXT_API_SECRET (or .env), SUBMITS to addons.mozilla.org
```

Publishing is automatic: bump the version and push, see
[docs/MAINTAINING.md](docs/MAINTAINING.md).

`test/fixtures/notifications.html` is an excerpt of the real page, taken on
15/12/2026 without the account header; `test/fixtures/deal.html`, the shop
links of a deal page, taken the same day. If the site changes its layout,
`extension/src/analyse.js` is what needs updating, along with these excerpts.

## Licence

[MIT](LICENSE)
