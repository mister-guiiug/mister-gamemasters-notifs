/*
 * Toutes les N minutes, lit https://thegamemasters.fr/notifications pour chaque
 * compte, et montre chaque nouveauté en notification.
 *
 * Un compte = un conteneur Firefox (cookieStoreId) : chacun a ses cookies, donc
 * sa session. Le compte du conteneur par défaut passe par les cookies de Firefox
 * (credentials: "include"). Pour un autre conteneur, l'extension joint elle-même
 * les cookies de ce conteneur à SA requête, puis range dans ce conteneur ceux que
 * le site renvoie : Supabase fait tourner le jeton de rafraîchissement, et un
 * jeton renouvelé mais perdu déconnecterait le compte.
 *
 * Aucun identifiant n'est lu ni gardé : la connexion se fait sur le site, dans un
 * onglet du conteneur, et la déconnexion par le bouton du site.
 */
/* global GMN */
"use strict";

const ORIGINE = GMN.ORIGINE;
const PAGE = `${ORIGINE}/notifications`;
const ORIGINES = ["https://thegamemasters.fr/*", "https://apiappv2.thegamemasters.fr/*"];
const DEFAUT = "firefox-default";
const ALARME = "verifier";
const MINUTES_DEFAUT = 2;
const PAR_LOT = 3;
const MARQUE = "x-gmn-compte";
const ICONE = browser.runtime.getURL("icons/icone-96.png");
const CALME_DEFAUT = { actif: false, debut: "22:00", fin: "08:00" };
/** Ce qu'on garde au plus pendant les heures calmes, par compte. */
const EN_ATTENTE_MAX = 50;

// ---------- stockage : une file, pour que deux passages ne s'écrasent pas ----------

let file = Promise.resolve();
function enFile(travail) {
  const suite = file.then(travail, travail);
  file = suite.catch(() => {});
  return suite;
}

async function lireComptes() {
  const tout = await browser.storage.local.get(null);
  const { comptes, aRetirer } = GMN.migrer(tout);
  if (aRetirer.length || !Array.isArray(tout.comptes)) {
    await browser.storage.local.set({ comptes });
    if (aRetirer.length) await browser.storage.local.remove(aRetirer);
  }
  return comptes;
}

async function majCompte(storeId, changements) {
  const comptes = await lireComptes();
  const compte = comptes.find((c) => c.storeId === storeId);
  if (!compte) return null;
  Object.assign(compte, changements);
  await browser.storage.local.set({ comptes });
  return compte;
}

// ---------- les cookies d'un conteneur, joints aux requêtes de l'extension ----------

/** requestId → cookieStoreId, pour suivre aussi les redirections. */
const injections = new Map();

browser.webRequest.onBeforeSendHeaders.addListener(
  async (details) => {
    const marque = details.requestHeaders.find((h) => h.name.toLowerCase() === MARQUE);
    if (marque) injections.set(details.requestId, marque.value);
    const storeId = injections.get(details.requestId);
    if (!storeId) return {};
    const cookies = await browser.cookies.getAll({ url: details.url, storeId });
    const entetes = details.requestHeaders.filter((h) => !["cookie", MARQUE].includes(h.name.toLowerCase()));
    if (cookies.length) entetes.push({ name: "Cookie", value: cookies.map((c) => `${c.name}=${c.value}`).join("; ") });
    return { requestHeaders: entetes };
  },
  { urls: ["https://thegamemasters.fr/*"] },
  ["blocking", "requestHeaders"],
);

browser.webRequest.onHeadersReceived.addListener(
  async (details) => {
    const storeId = injections.get(details.requestId);
    if (!storeId) return {};
    const lignes = details.responseHeaders
      .filter((h) => h.name.toLowerCase() === "set-cookie")
      .flatMap((h) => h.value.split("\n"));
    // Bloquant : une redirection ne part qu'une fois les cookies rangés.
    for (const ligne of lignes) await ecrireCookie(storeId, GMN.lireSetCookie(ligne));
    return {};
  },
  { urls: ["https://thegamemasters.fr/*"] },
  ["blocking", "responseHeaders"],
);

const oublier = (details) => injections.delete(details.requestId);
browser.webRequest.onCompleted.addListener(oublier, { urls: ["https://thegamemasters.fr/*"] });
browser.webRequest.onErrorOccurred.addListener(oublier, { urls: ["https://thegamemasters.fr/*"] });

async function ecrireCookie(storeId, cookie) {
  if (!cookie) return;
  const url = `${ORIGINE}${cookie.path || "/"}`;
  try {
    if (cookie.expire) {
      await browser.cookies.remove({ url, name: cookie.name, storeId });
      return;
    }
    const details = {
      url,
      storeId,
      name: cookie.name,
      value: cookie.value,
      path: cookie.path,
      secure: cookie.secure,
      httpOnly: cookie.httpOnly,
    };
    if (cookie.domain) details.domain = cookie.domain;
    if (cookie.sameSite) details.sameSite = cookie.sameSite;
    if (cookie.expirationDate) details.expirationDate = cookie.expirationDate;
    await browser.cookies.set(details);
  } catch (erreur) {
    console.warn("Gamemasters : cookie non rangé", cookie.name, erreur);
  }
}

/** Une requête au site avec la session du compte (les cookies de son conteneur). */
function requeteCompte(storeId, url, options = {}) {
  if (storeId === DEFAUT) return fetch(url, { credentials: "include", cache: "no-store", ...options });
  return fetch(url, { credentials: "omit", cache: "no-store", ...options, headers: { [MARQUE]: storeId } });
}

const lireDoc = async (reponse) => new DOMParser().parseFromString(await reponse.text(), "text/html");

async function reglages() {
  const {
    minutes = MINUTES_DEFAUT,
    calme = CALME_DEFAUT,
    clic = "deal",
  } = await browser.storage.local.get(["minutes", "calme", "clic"]);
  return { minutes, calme, clic };
}

// ---------- vérification ----------

async function planifier() {
  const { minutes = MINUTES_DEFAUT } = await browser.storage.local.get("minutes");
  await browser.alarms.clear(ALARME);
  browser.alarms.create(ALARME, { periodInMinutes: minutes, delayInMinutes: 0.1 });
}

/**
 * @param {boolean} forcer vrai sur un clic : ignore l'attente après un échec.
 */
function verifierTout(forcer = false) {
  return enFile(async () => {
    const comptes = await lireComptes();
    for (const compte of comptes) {
      if (!forcer && compte.prochainA && compte.prochainA > Date.now()) continue;
      await verifierUn(compte.storeId);
    }
    await majBadge();
    return etatPourFenetre();
  });
}

function verifierCompte(storeId) {
  return enFile(async () => {
    await verifierUn(storeId);
    await majBadge();
    return etatPourFenetre();
  });
}

async function verifierUn(storeId) {
  const comptes = await lireComptes();
  const avant = comptes.find((c) => c.storeId === storeId);
  if (!avant) return;

  const { minutes, calme } = await reglages();
  const categories = GMN.categoriesDe(avant);
  const suivies = categories.alertes || categories.commentaires;

  let etat;
  let page = null;
  if (!(await browser.permissions.contains({ origins: ORIGINES }))) {
    etat = "permission";
  } else if (storeId !== DEFAUT && !(await conteneurExiste(storeId))) {
    etat = "conteneur";
  } else {
    try {
      const reponse = await requeteCompte(storeId, GMN.urlPourCategories(categories));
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

  const maintenant = Date.now();
  const echecs = GMN.estEchec(etat) ? (avant.echecs ?? 0) + 1 : 0;
  const changements = {
    etat,
    verifieA: maintenant,
    echecs,
    prochainA: echecs ? maintenant + GMN.delaiApresEchecs(echecs, minutes) : null,
  };
  let aNotifier = [];
  if (etat === "ok") {
    const tri = GMN.nouveautes(page.items, avant.vus ?? null);
    aNotifier = suivies ? tri.nouvelles : [];
    Object.assign(changements, {
      vus: tri.vus,
      derniers: page.items.slice(0, 15),
      nonLues: page.nonLues,
      nouvelles: (avant.nouvelles ?? 0) + aNotifier.length,
      pseudo: page.pseudo ?? avant.pseudo ?? null,
      deconnexionVoulue: false,
    });
  }

  // Heures calmes : on garde, on rendra au réveil. Le badge, lui, continue.
  const calmeMaintenant = GMN.dansHeuresCalmes(new Date(maintenant), calme);
  const gardees = avant.enAttente ?? [];
  if (calmeMaintenant) {
    if (aNotifier.length) {
      const ids = new Set(gardees.map((i) => i.id));
      changements.enAttente = [...aNotifier.filter((i) => !ids.has(i.id)), ...gardees].slice(0, EN_ATTENTE_MAX);
    }
    aNotifier = [];
  } else if (gardees.length) {
    const ids = new Set(aNotifier.map((i) => i.id));
    aNotifier = [...aNotifier, ...gardees.filter((i) => !ids.has(i.id))];
    changements.enAttente = [];
  }
  const compte = await majCompte(storeId, changements);

  if (etat === "deconnecte" && avant.etat === "ok" && !avant.deconnexionVoulue && !calmeMaintenant) {
    await browser.notifications.create(`gmn|deconnecte|${storeId}`, {
      type: "basic",
      iconUrl: ICONE,
      title: `Gamemasters : session terminée${compte?.pseudo ? ` (${compte.pseudo})` : ""}`,
      message: "Reconnecte-toi depuis l'icône de l'extension pour recevoir de nouveau les notifications.",
    });
  }
  await notifier(compte, aNotifier, comptes.length > 1);
}

async function conteneurExiste(storeId) {
  try {
    await browser.contextualIdentities.get(storeId);
    return true;
  } catch {
    return false;
  }
}

// ---------- notifications ----------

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

async function notifier(compte, items, plusieurs) {
  if (!compte || !items.length) return;
  const qui = plusieurs && compte.pseudo ? ` · ${compte.pseudo}` : "";
  if (items.length > PAR_LOT) {
    await browser.notifications.create(`gmn|lot|${compte.storeId}`, {
      type: "basic",
      iconUrl: ICONE,
      title: `Gamemasters : ${items.length} nouvelles notifications${qui}`,
      message: items
        .slice(0, 4)
        .map((i) => `${i.emoji} ${i.produit}`.trim())
        .join("\n"),
    });
    return;
  }
  for (const item of items) {
    const { titre, message } = GMN.message(item);
    await browser.notifications.create(`gmn|item|${compte.storeId}|${item.id}`, {
      type: "basic",
      iconUrl: await vignette(item.image),
      title: titre + qui,
      message,
    });
  }
}

browser.notifications.onClicked.addListener(async (id) => {
  await browser.notifications.clear(id);
  const [, genre, storeId, itemId] = id.split("|");
  if (genre === "item") return ouvrirItem(storeId, itemId);
  if (genre === "deconnecte") return connecter(storeId);
  return ouvrir(PAGE, storeId);
});

// ---------- badge, fenêtre ----------

async function majBadge() {
  const comptes = await lireComptes();
  const texte = GMN.badgeGlobal(comptes);
  await browser.action.setBadgeText({ text: texte });
  await browser.action.setBadgeBackgroundColor({ color: texte === "!" ? "#6b7280" : "#d6336c" });
  await browser.action.setBadgeTextColor?.({ color: "#ffffff" });
}

/** Ce que la fenêtre affiche : les comptes, avec le nom et la couleur de leur conteneur. */
async function etatPourFenetre() {
  const [comptes, { minutes, calme, clic }] = await Promise.all([lireComptes(), reglages()]);
  const conteneurs = await browser.contextualIdentities.query({}).catch(() => []);
  const parId = new Map(conteneurs.map((c) => [c.cookieStoreId, c]));
  return {
    minutes,
    calme,
    clic,
    calmeMaintenant: GMN.dansHeuresCalmes(new Date(), calme),
    comptes: comptes.map((c) => ({
      ...c,
      vus: undefined,
      categories: GMN.categoriesDe(c),
      enAttente: (c.enAttente ?? []).length,
      conteneur:
        c.storeId === DEFAUT
          ? { nom: "Onglets normaux", couleur: "#8f8f9d" }
          : parId.has(c.storeId)
            ? { nom: parId.get(c.storeId).name, couleur: parId.get(c.storeId).colorCode }
            : { nom: "Conteneur supprimé", couleur: "#8f8f9d" },
    })),
    disponibles: [
      ...(comptes.some((c) => c.storeId === DEFAUT) ? [] : [{ storeId: DEFAUT, nom: "Onglets normaux" }]),
      ...conteneurs
        .filter((c) => !comptes.some((compte) => compte.storeId === c.cookieStoreId))
        .map((c) => ({ storeId: c.cookieStoreId, nom: c.name, couleur: c.colorCode })),
    ],
  };
}

async function ouvrir(url, storeId = DEFAUT) {
  await browser.tabs.create({ url, cookieStoreId: storeId });
  await enFile(() => majCompte(storeId, { nouvelles: 0 }));
  await majBadge();
}

/**
 * Ouvre une notification : la page du deal, ou directement le marchand si le
 * réglage le demande et que le deal le propose. Dans les deux cas la
 * notification passe en lue sur le site (c'est /notifications/ouvrir qui le fait).
 */
async function ouvrirItem(storeId, itemId) {
  const lien = `${ORIGINE}/notifications/ouvrir/${encodeURIComponent(itemId)}`;
  const { clic } = await reglages();
  if (clic !== "marchand") return ouvrir(lien, storeId);

  const comptes = await lireComptes();
  const compte = comptes.find((c) => c.storeId === storeId);
  const item = [...(compte?.derniers ?? []), ...(compte?.enAttente ?? [])].find((i) => i.id === itemId);
  const marchand = GMN.marchandDuDetail(item?.detail);
  try {
    const reponse = await requeteCompte(storeId, lien);
    const deal = reponse.ok && new URL(reponse.url).origin === ORIGINE ? reponse.url : lien;
    const sortant = marchand && reponse.ok ? GMN.lienMarchand(await lireDoc(reponse), marchand) : null;
    return ouvrir(sortant ?? deal, storeId);
  } catch {
    return ouvrir(lien, storeId);
  }
}

/**
 * Marque lues les notifications non lues d'un compte. Le site n'a pas de bouton
 * pour ça (seulement « Tout supprimer ») ; mais ouvrir une notification la marque
 * lue : on ouvre donc, en tâche de fond, les N plus récentes. D'abord sans suivre
 * la redirection vers le deal ; si le site n'en a pas tenu compte, en la suivant.
 * @returns {Promise<{avant: number|null, apres: number|null, etat: object}>}
 */
async function toutLu(storeId) {
  const lire = async () => {
    const reponse = await requeteCompte(storeId, PAGE);
    return reponse.ok ? GMN.lirePage(await lireDoc(reponse)) : null;
  };
  let page = await lire();
  const avant = page?.nonLues ?? null;
  for (const redirect of ["manual", "follow"]) {
    if (!page?.nonLues) break;
    for (const item of page.items.slice(0, page.nonLues)) {
      await requeteCompte(storeId, `${ORIGINE}/notifications/ouvrir/${encodeURIComponent(item.id)}`, {
        redirect,
      }).catch(() => {});
    }
    page = await lire();
  }
  const etat = await verifierCompte(storeId);
  return { avant, apres: page?.nonLues ?? null, etat };
}

// ---------- connexion, déconnexion, comptes ----------

async function connecter(storeId) {
  await browser.tabs.create({ url: `${ORIGINE}/connexion`, cookieStoreId: storeId });
}

async function ajouterCompte(storeId) {
  let id = storeId;
  if (!id) {
    const existants = await browser.contextualIdentities.query({});
    let n = 1;
    while (existants.some((c) => c.name === `Gamemasters ${n}`)) n++;
    const cree = await browser.contextualIdentities.create({
      name: `Gamemasters ${n}`,
      color: "purple",
      icon: "circle",
    });
    id = cree.cookieStoreId;
  }
  await enFile(async () => {
    const comptes = await lireComptes();
    if (!comptes.some((c) => c.storeId === id)) comptes.push({ storeId: id });
    await browser.storage.local.set({ comptes });
  });
  await connecter(id);
}

async function retirerCompte(storeId) {
  await enFile(async () => {
    const comptes = (await lireComptes()).filter((c) => c.storeId !== storeId);
    await browser.storage.local.set({ comptes });
  });
  await majBadge();
  return etatPourFenetre();
}

async function aUneSession(storeId) {
  const cookies = await browser.cookies.getAll({ url: `${ORIGINE}/`, storeId });
  return cookies.some((c) => GMN.estCookieSession(c.name));
}

function attendre(condition, delai) {
  return new Promise((ok) => {
    const fin = Date.now() + delai;
    const tour = async () => {
      if (await condition().catch(() => false)) return ok(true);
      if (Date.now() > fin) return ok(false);
      setTimeout(tour, 500);
    };
    tour();
  });
}

/** Clique le vrai bouton « Se déconnecter » du site, dans un onglet discret du conteneur. */
async function deconnecter(storeId) {
  await enFile(() => majCompte(storeId, { deconnexionVoulue: true }));
  const onglet = await browser.tabs.create({ url: `${ORIGINE}/compte`, cookieStoreId: storeId, active: false });
  try {
    await attendre(async () => (await browser.tabs.get(onglet.id)).status === "complete", 20_000);
    await browser.scripting.executeScript({
      target: { tabId: onglet.id },
      func: () => {
        const bouton = [...document.querySelectorAll("form button")].find(
          (b) => b.textContent.trim() === "Se déconnecter",
        );
        if (!bouton) return false;
        bouton.form.requestSubmit(bouton);
        return true;
      },
    });
    await attendre(async () => !(await aUneSession(storeId)), 15_000);
  } finally {
    await browser.tabs.remove(onglet.id).catch(() => {});
  }
  return verifierCompte(storeId);
}

// ---------- détection immédiate d'une connexion ou d'une déconnexion ----------

const enAttente = new Map();
browser.cookies.onChanged.addListener(({ cookie }) => {
  if (!cookie.domain.endsWith("thegamemasters.fr") || !GMN.estCookieSession(cookie.name)) return;
  // Plusieurs morceaux changent ensemble : une seule vérification, un peu après.
  clearTimeout(enAttente.get(cookie.storeId));
  enAttente.set(
    cookie.storeId,
    setTimeout(async () => {
      enAttente.delete(cookie.storeId);
      const comptes = await lireComptes();
      if (comptes.some((c) => c.storeId === cookie.storeId)) verifierCompte(cookie.storeId);
    }, 3000),
  );
});

// ---------- messages de la fenêtre ----------

browser.runtime.onMessage.addListener((demande) => {
  const storeId = typeof demande?.storeId === "string" ? demande.storeId : undefined;
  switch (demande?.type) {
    case "etat":
      return etatPourFenetre();
    case "verifier":
      return verifierTout(true);
    case "ouvrirItem":
      return storeId && typeof demande.id === "string" ? ouvrirItem(storeId, demande.id) : undefined;
    case "toutLu":
      return storeId ? toutLu(storeId) : undefined;
    case "categories": {
      if (!storeId || typeof demande.categories !== "object") return undefined;
      const categories = { alertes: !!demande.categories.alertes, commentaires: !!demande.categories.commentaires };
      // vus: null → le prochain passage tient tout pour vu : pas de déluge en élargissant.
      return enFile(() => majCompte(storeId, { categories, vus: null, enAttente: [] })).then(() =>
        verifierCompte(storeId),
      );
    }
    case "vu":
      return enFile(async () => {
        const comptes = await lireComptes();
        for (const c of comptes) c.nouvelles = 0;
        await browser.storage.local.set({ comptes });
      }).then(majBadge);
    case "ouvrir":
      if (typeof demande.url === "string" && demande.url.startsWith(ORIGINE + "/")) return ouvrir(demande.url, storeId);
      return undefined;
    case "connecter":
      return storeId ? connecter(storeId) : undefined;
    case "deconnecter":
      return storeId ? deconnecter(storeId) : undefined;
    case "ajouter":
      return ajouterCompte(storeId);
    case "retirer":
      return storeId ? retirerCompte(storeId) : undefined;
    default:
      return undefined;
  }
});

browser.alarms.onAlarm.addListener((alarme) => {
  if (alarme.name === ALARME) verifierTout(false);
});
browser.storage.onChanged.addListener((changements, zone) => {
  if (zone === "local" && changements.minutes) planifier();
});
browser.permissions.onAdded.addListener(() => verifierTout());
browser.runtime.onInstalled.addListener(planifier);
browser.runtime.onStartup.addListener(planifier);
