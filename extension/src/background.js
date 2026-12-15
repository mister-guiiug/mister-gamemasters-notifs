/*
 * Toutes les N minutes, lit https://thegamemasters.fr/notifications avec la
 * session Firefox de l'utilisateur, et montre chaque nouveauté en notification.
 * Aucun identifiant n'est lu ni gardé : seuls les cookies du site, que Firefox
 * joint lui-même à la requête.
 */
/* global GMN */
"use strict";

const PAGE = `${GMN.ORIGINE}/notifications`;
const ORIGINES = ["https://thegamemasters.fr/*", "https://apiappv2.thegamemasters.fr/*"];
const ALARME = "verifier";
const MINUTES_DEFAUT = 2;
/** Au-delà, une seule notification résume le lot. */
const PAR_LOT = 3;
const ICONE = browser.runtime.getURL("icons/icone-96.png");

let enCours = null;

async function planifier() {
  const { minutes = MINUTES_DEFAUT } = await browser.storage.local.get("minutes");
  await browser.alarms.clear(ALARME);
  browser.alarms.create(ALARME, { periodInMinutes: minutes, delayInMinutes: 0.1 });
}

/** Une seule vérification à la fois : un clic pendant le passage planifié attend le même. */
function verifier() {
  enCours ??= faireVerification().finally(() => (enCours = null));
  return enCours;
}

async function faireVerification() {
  const avant = await browser.storage.local.get(["vus", "nouvelles", "etat"]);
  let etat;
  let page = null;

  if (!(await browser.permissions.contains({ origins: ORIGINES }))) {
    etat = "permission";
  } else {
    try {
      const reponse = await fetch(PAGE, { credentials: "include", cache: "no-store" });
      const html = reponse.ok ? await reponse.text() : "";
      if (html) page = GMN.lirePage(new DOMParser().parseFromString(html, "text/html"));
      etat = GMN.classer(
        { status: reponse.status, url: reponse.url, cfMitigated: reponse.headers.get("cf-mitigated") },
        page,
      );
    } catch {
      etat = "hors-ligne";
    }
  }

  const suivant = { etat, verifieA: Date.now() };
  let aNotifier = [];
  if (etat === "ok") {
    const tri = GMN.nouveautes(page.items, avant.vus ?? null);
    aNotifier = tri.nouvelles;
    Object.assign(suivant, {
      vus: tri.vus,
      derniers: page.items.slice(0, 15),
      nonLues: page.nonLues,
      nouvelles: (avant.nouvelles ?? 0) + aNotifier.length,
    });
  }
  await browser.storage.local.set(suivant);

  // Prévenir une fois quand la session tombe, pas à chaque passage.
  if (etat === "deconnecte" && avant.etat === "ok") {
    await browser.notifications.create("gmn:deconnecte", {
      type: "basic",
      iconUrl: ICONE,
      title: "Gamemasters : session terminée",
      message: "Reconnecte-toi sur thegamemasters.fr pour recevoir de nouveau les notifications.",
    });
  }
  await notifier(aNotifier);
  await majBadge();
  return browser.storage.local.get(null);
}

/** L'image du deal en vignette ; l'icône de l'extension si elle ne vient pas. */
async function vignette(url) {
  if (!url) return ICONE;
  try {
    const reponse = await fetch(url, { credentials: "omit" });
    if (!reponse.ok) return ICONE;
    const blob = await reponse.blob();
    if (blob.size > 512 * 1024) return ICONE;
    return await new Promise((ok, ko) => {
      const lecteur = new FileReader();
      lecteur.onload = () => ok(lecteur.result);
      lecteur.onerror = ko;
      lecteur.readAsDataURL(blob);
    });
  } catch {
    return ICONE;
  }
}

async function notifier(items) {
  if (!items.length) return;
  if (items.length > PAR_LOT) {
    await browser.notifications.create("gmn:lot", {
      type: "basic",
      iconUrl: ICONE,
      title: `Gamemasters : ${items.length} nouvelles notifications`,
      message: items
        .slice(0, 4)
        .map((i) => `${i.emoji} ${i.produit}`.trim())
        .join("\n"),
    });
    return;
  }
  for (const item of items) {
    const { titre, message } = GMN.message(item);
    await browser.notifications.create(`gmn:item:${item.id}`, {
      type: "basic",
      iconUrl: await vignette(item.image),
      title: titre,
      message,
    });
  }
}

async function majBadge() {
  const { etat, nonLues, nouvelles = 0 } = await browser.storage.local.get(["etat", "nonLues", "nouvelles"]);
  const texte = GMN.badge(etat, nonLues, nouvelles);
  await browser.action.setBadgeText({ text: texte });
  await browser.action.setBadgeBackgroundColor({ color: texte === "!" ? "#6b7280" : "#d6336c" });
  await browser.action.setBadgeTextColor?.({ color: "#ffffff" });
}

async function ouvrir(url) {
  await browser.tabs.create({ url });
  await browser.storage.local.set({ nouvelles: 0 });
  await majBadge();
}

browser.notifications.onClicked.addListener(async (id) => {
  await browser.notifications.clear(id);
  if (id.startsWith("gmn:item:")) return ouvrir(`${GMN.ORIGINE}/notifications/ouvrir/${id.slice(9)}`);
  if (id === "gmn:deconnecte") return ouvrir(`${GMN.ORIGINE}/connexion`);
  return ouvrir(PAGE);
});

browser.alarms.onAlarm.addListener((alarme) => {
  if (alarme.name === ALARME) verifier();
});

browser.storage.onChanged.addListener((changements, zone) => {
  if (zone === "local" && changements.minutes) planifier();
});

browser.permissions.onAdded.addListener(() => verifier());

browser.runtime.onMessage.addListener((demande) => {
  if (demande?.type === "verifier") return verifier();
  if (demande?.type === "vu") return browser.storage.local.set({ nouvelles: 0 }).then(majBadge);
  if (demande?.type === "ouvrir" && typeof demande.url === "string" && demande.url.startsWith(GMN.ORIGINE + "/"))
    return ouvrir(demande.url);
  return undefined;
});

browser.runtime.onInstalled.addListener(planifier);
browser.runtime.onStartup.addListener(planifier);
