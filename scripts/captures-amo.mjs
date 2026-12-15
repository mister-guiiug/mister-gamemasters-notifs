#!/usr/bin/env node
/**
 * Régénère les captures AMO (1280 × 800) et l'icône PNG de la fiche.
 * Chrome requis (CHROME_PATH ou chemin Windows), comme mister-no-noise.
 *
 * Chaque capture montre la VRAIE fenêtre de l'extension (extension/src/popup.html),
 * dans un panneau dessiné sous la barre d'outils : une API `browser` factice lui
 * donne des comptes et des notifications d'exemple. Aucune donnée réelle : les
 * pseudos sont inventés, les vignettes dessinées ici.
 *
 *   npm run captures
 */
import { chromium } from "playwright-core";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const racine = path.resolve(import.meta.dirname, "..");
const chrome = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const iconeSvg = await readFile(path.join(racine, "extension/icons/icone.svg"), "utf8");
const icone = `data:image/svg+xml;base64,${Buffer.from(iconeSvg).toString("base64")}`;
const pagePopup = pathToFileURL(path.join(racine, "extension/src/popup.html")).href;

/** Une vignette dessinée : un emoji sur un fond pâle, à la place de la photo du produit. */
const vignette = (emoji, fond) =>
  `data:image/svg+xml;base64,${Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="10" fill="${fond}"/><text x="32" y="44" font-size="34" text-anchor="middle">${emoji}</text></svg>`,
  ).toString("base64")}`;

const maintenant = Date.now();
const alerte = (id, produit, detail, quand, image) => ({
  id,
  emoji: "📦",
  type: "Retour en stock",
  quand,
  produit,
  detail,
  image,
  lien: `https://thegamemasters.fr/notifications/ouvrir/${id}`,
});
const CONSOLE = vignette("🎮", "#eef1ff");
const MANETTE = vignette("🕹️", "#fff1e8");
const CARTES = vignette("🃏", "#eaf7ef");
const DERNIERS = [
  alerte("a1", "Console de salon 1 To + manette (édition 2025)", "Darty · 549.99 €", "il y a 4 min", CONSOLE),
  alerte("a2", "Manette sans fil, édition limitée", "Fnac · 69.99 €", "il y a 18 min", MANETTE),
  alerte("a1b", "Console de salon 1 To + manette (édition 2025)", "Darty · 549.99 €", "il y a 41 min", CONSOLE),
  alerte("a1c", "Console de salon 1 To + manette (édition 2025)", "Darty · 549.99 €", "il y a 1 h", CONSOLE),
  {
    ...alerte(
      "a3",
      "Coffret de cartes à collectionner, display 36 boosters",
      "Cultura · 189.90 €",
      "il y a 2 h",
      CARTES,
    ),
    emoji: "💸",
    type: "Baisse de prix",
  },
  alerte("a4", "Console portable OLED + étui", "Carrefour · 329.00 €", "il y a 3 h", CONSOLE),
];

const compte = (storeId, pseudo, conteneur, autres = {}) => ({
  storeId,
  etat: "ok",
  pseudo,
  verifieA: maintenant - 40_000,
  nonLues: 0,
  categories: { alertes: true, commentaires: true },
  derniers: DERNIERS,
  conteneur,
  ...autres,
});
const NORMAUX = { nom: "Onglets normaux", couleur: "#8f8f9d" };
const REGLAGES = { minutes: 2, clic: "marchand", calme: { actif: true, debut: "22:00", fin: "08:00" } };

const captures = [
  {
    fichier: "1-notifications.png",
    titre: "Your thegamemasters.fr notifications, right in Firefox",
    sousTitre: "Back in stock, price drops and replies: a desktop notification as soon as the site has one",
    toast: true,
    etat: {
      ...REGLAGES,
      calmeMaintenant: false,
      comptes: [compte("firefox-default", "joueur.42", NORMAUX, { nonLues: 2 })],
      disponibles: [],
    },
  },
  {
    fichier: "2-comptes.png",
    titre: "One account, or several: one per Firefox container",
    sousTitre: "Sign in and out from the popup; the add-on never sees nor stores any password",
    etat: {
      ...REGLAGES,
      calmeMaintenant: false,
      comptes: [
        compte("firefox-default", "joueur.42", NORMAUX, { derniers: DERNIERS.slice(0, 2) }),
        compte(
          "firefox-container-1",
          "second.compte",
          { nom: "Gamemasters 1", couleur: "#af51f5" },
          {
            derniers: DERNIERS.slice(4, 6),
            categories: { alertes: true, commentaires: false },
          },
        ),
      ],
      disponibles: [{ storeId: "firefox-container-2", nom: "Travail" }],
    },
  },
  {
    fichier: "3-reglages.png",
    titre: "Quiet hours, straight to the shop",
    sousTitre: "Nothing at night, everything on waking up; a click can open the shop of the alert directly",
    ouvrir: "#reglages",
    etat: {
      ...REGLAGES,
      calmeMaintenant: true,
      comptes: [compte("firefox-default", "joueur.42", NORMAUX, { derniers: [], enAttente: 3 })],
      disponibles: [],
    },
  },
];

/** L'API `browser` factice de la fenêtre, posée avant ses scripts. */
function api({ etat }) {
  if (!location.pathname.endsWith("/popup.html")) return;
  globalThis.browser = {
    runtime: { sendMessage: async (m) => (["etat", "verifier", "categories"].includes(m.type) ? etat : undefined) },
    storage: { local: { get: async () => ({}), set: async () => {} } },
    permissions: { request: async () => true },
  };
  globalThis.close = () => {};
}

const FOND = `
html,body{margin:0;height:100%;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#15141a}
.scene{height:100%;box-sizing:border-box;padding:44px 60px 0;display:flex;flex-direction:column;align-items:center;
  background:radial-gradient(1000px 600px at 10% 0%,#f3e3ff,transparent),radial-gradient(900px 500px at 100% 100%,#ffe2ee,transparent),#f6f4f8}
.titre{font-size:30px;font-weight:700;margin:0;text-align:center}
.titre small{display:block;font-size:17px;font-weight:400;color:#5b5b66;margin-top:6px}
.bureau{position:relative;width:1160px;flex:1;margin-top:26px}
.barre{position:absolute;right:0;top:0;width:760px;height:44px;background:#f9f9fb;border-radius:10px 10px 0 0;
  box-shadow:0 10px 30px rgba(40,20,60,.12);display:flex;align-items:center;justify-content:flex-end;gap:14px;padding:0 16px;box-sizing:border-box}
.barre .adresse{flex:1;height:28px;border-radius:6px;background:#f0f0f4;color:#5b5b66;font-size:13px;display:flex;align-items:center;padding:0 12px}
.barre .bouton{width:32px;height:32px;border-radius:6px;display:grid;place-items:center;background:#e0e0e6}
.barre .bouton img{width:20px;height:20px}
.panneau{position:absolute;right:8px;top:50px;width:376px;height:600px;border-radius:8px;overflow:hidden;background:#fff;
  box-shadow:0 16px 44px rgba(40,20,60,.28),0 0 0 1px rgba(0,0,0,.06)}
.panneau iframe{width:376px;height:600px;border:0;display:block}
.toast{position:absolute;left:40px;top:120px;width:400px;background:#fff;border-radius:10px;padding:16px 18px;box-sizing:border-box;
  box-shadow:0 16px 44px rgba(40,20,60,.22);display:grid;grid-template-columns:56px 1fr;gap:4px 14px}
.toast .app{grid-column:1/-1;font-size:12px;color:#5b5b66;display:flex;align-items:center;gap:6px;margin-bottom:6px}
.toast .app img{width:16px;height:16px}
.toast .image{width:56px;height:56px;border-radius:8px}
.toast strong{display:block;font-size:15px;margin-bottom:2px}
.toast p{margin:0;font-size:14px;line-height:1.4;color:#2b2a33}`;

function scene({ titre, sousTitre, toast }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${FOND}</style></head><body><div class="scene">
<p class="titre">${titre}<small>${sousTitre}</small></p>
<div class="bureau">
  <div class="barre"><div class="adresse">thegamemasters.fr</div><div class="bouton"><img src="${icone}" alt=""></div></div>
  <div class="panneau"><iframe src="${pagePopup}"></iframe></div>
  ${
    toast
      ? `<div class="toast"><div class="app"><img src="${icone}" alt="">Firefox · Notifs pour Gamemasters</div>
  <img class="image" src="${CONSOLE}" alt=""><div><strong>📦 Retour en stock</strong><p>Console de salon 1 To + manette (édition 2025)<br>Darty · 549.99 €</p></div></div>`
      : ""
  }
</div></div></body></html>`;
}

const temporaire = await mkdtemp(path.join(os.tmpdir(), "gmn-captures-"));
const navigateur = await chromium.launch({
  executablePath: chrome,
  headless: true,
  // Les cadres file:// d'une page file:// : la fenêtre est chargée telle quelle.
  args: ["--allow-file-access-from-files"],
});
try {
  await mkdir(path.join(racine, "amo", "captures"), { recursive: true });
  for (const capture of captures) {
    const contexte = await navigateur.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
      colorScheme: "light",
      locale: "fr-FR",
    });
    await contexte.addInitScript(api, { etat: capture.etat });
    const page = await contexte.newPage();
    const coquille = path.join(temporaire, capture.fichier.replace(/\.png$/, ".html"));
    await writeFile(coquille, scene(capture));
    await page.goto(pathToFileURL(coquille).href, { waitUntil: "load" });
    const cadre = page.frameLocator("iframe");
    await cadre.locator(".compte").first().waitFor({ state: "visible" });
    if (capture.ouvrir) {
      await cadre.locator(capture.ouvrir).evaluate((el) => {
        el.open = true;
      });
    }
    // Le chevron d'un volet ouvert pivote en 0,15 s.
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(racine, "amo", "captures", capture.fichier), type: "png" });
    console.log("capture", capture.fichier);
    await contexte.close();
  }

  const page = await navigateur.newPage({ viewport: { width: 128, height: 128 } });
  await page.setContent(
    `<!doctype html><html><body style="margin:0;background:transparent">${iconeSvg.replace("<svg ", '<svg width="128" height="128" ')}</body></html>`,
  );
  await page
    .locator("svg")
    .screenshot({ path: path.join(racine, "extension", "icons", "icone-128.png"), type: "png", omitBackground: true });
  console.log("icône 128");
} finally {
  await navigateur.close();
  await rm(temporaire, { recursive: true, force: true });
}
