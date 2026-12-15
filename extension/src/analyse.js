/*
 * Logique pure : lire la page /notifications de thegamemasters.fr, classer la
 * réponse, trier les nouveautés. Aucun appel à `browser` ici : les tests la
 * chargent sous Node, l'extension sous Firefox.
 */
(function (racine) {
  "use strict";

  const ORIGINE = "https://thegamemasters.fr";
  /** Combien d'identifiants déjà vus garder : la page en montre une trentaine. */
  const MEMOIRE = 300;

  const texte = (el) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

  /**
   * La page /notifications d'un membre connecté, ou null si ce n'en est pas une
   * (page de connexion, vérification Cloudflare, page changée).
   * @param {Document} doc
   */
  function lirePage(doc) {
    const titre = [...doc.querySelectorAll("main h1")].find((h) => texte(h) === "Notifications");
    if (!titre) return null;

    const statut = texte(titre.nextElementSibling);
    const compte = statut.match(/(\d+)\s+(?:notifications?\s+)?non\s+lues?/i);
    const nonLues = compte ? Number(compte[1]) : /tout est lu/i.test(statut) ? 0 : null;

    const items = [];
    const dejaLus = new Set();
    for (const a of doc.querySelectorAll('main a[href^="/notifications/ouvrir/"]')) {
      const href = a.getAttribute("href");
      const id = href.split("/").pop();
      if (!id || dejaLus.has(id)) continue;
      dejaLus.add(id);

      // <a> : vignette, puis <span> : [en-tête (type · quand), produit, détail]
      const corps = [...a.children].find((el) => el.tagName === "SPAN");
      const [entete, produit, detail] = corps ? [...corps.children] : [];
      const [typeEl, quandEl] = entete ? [...entete.children] : [];
      const emoji = texte(typeEl?.querySelector('[aria-hidden="true"]'));
      const type = texte(typeEl).replace(emoji, "").trim();
      const image = a.querySelector("img")?.getAttribute("src");

      items.push({
        id,
        emoji,
        type,
        quand: texte(quandEl).replace(/^·\s*/, ""),
        produit: texte(produit),
        detail: texte(detail),
        image: image ? new URL(image, ORIGINE).href : null,
        lien: new URL(href, ORIGINE).href,
      });
    }
    return { nonLues, statut, items, pseudo: lirePseudo(doc) };
  }

  /** Le pseudo affiché dans le menu « Mon compte » de l'en-tête, ou null. */
  function lirePseudo(doc) {
    const resume = doc.querySelector('header summary[aria-label="Mon compte"]');
    const spans = resume ? [...resume.children].filter((el) => el.tagName === "SPAN") : [];
    return texte(spans[spans.length - 1]) || null;
  }

  /**
   * Un en-tête Set-Cookie, prêt pour browser.cookies.set (ou à effacer).
   * @param {string} ligne
   * @param {number} maintenant en millisecondes
   */
  function lireSetCookie(ligne, maintenant = Date.now()) {
    const [paire, ...attributs] = String(ligne).split(";");
    const egal = paire.indexOf("=");
    if (egal <= 0) return null;
    const cookie = {
      name: paire.slice(0, egal).trim(),
      value: paire.slice(egal + 1).trim(),
      path: "/",
      secure: false,
      httpOnly: false,
      expire: false,
    };
    for (const attribut of attributs) {
      const [cle, ...reste] = attribut.split("=");
      const valeur = reste.join("=").trim();
      switch (cle.trim().toLowerCase()) {
        case "path":
          cookie.path = valeur || "/";
          break;
        case "domain":
          if (valeur) cookie.domain = valeur;
          break;
        case "secure":
          cookie.secure = true;
          break;
        case "httponly":
          cookie.httpOnly = true;
          break;
        case "samesite": {
          const s = valeur.toLowerCase();
          cookie.sameSite = s === "none" ? "no_restriction" : s === "strict" ? "strict" : "lax";
          break;
        }
        case "max-age": {
          const secondes = Number(valeur);
          if (Number.isFinite(secondes)) {
            if (secondes <= 0) cookie.expire = true;
            else cookie.expirationDate = Math.floor(maintenant / 1000) + secondes;
          }
          break;
        }
        case "expires": {
          // Max-Age l'emporte sur Expires quand les deux sont là.
          if (attributs.some((a) => /^\s*max-age\s*=/i.test(a))) break;
          const date = Date.parse(valeur);
          if (Number.isFinite(date)) {
            if (date <= maintenant) cookie.expire = true;
            else cookie.expirationDate = Math.floor(date / 1000);
          }
          break;
        }
      }
    }
    return cookie;
  }

  /** Un cookie de session Supabase du site (pas le vérificateur PKCE). */
  const estCookieSession = (nom) => /^sb-.+-auth-token(\.\d+)?$/.test(nom);

  /** Le badge de tous les comptes : la somme, sinon « ! » si un compte demande une action. */
  function badgeGlobal(comptes) {
    let total = 0;
    let alerte = false;
    for (const c of comptes) {
      if (c.etat === "ok") {
        const n = typeof c.nonLues === "number" && c.nonLues > 0 ? c.nonLues : (c.nouvelles ?? 0);
        total += n;
      } else if (c.etat && !(c.etat === "deconnecte" && c.deconnexionVoulue) && c.etat !== "hors-ligne") {
        alerte = true;
      }
    }
    if (total) return total > 99 ? "99+" : String(total);
    return alerte ? "!" : "";
  }

  /** Reprend le stockage de la 0.1 (un seul compte, clés à la racine). */
  function migrer(stockage) {
    if (Array.isArray(stockage.comptes)) return { comptes: stockage.comptes, aRetirer: [] };
    const anciennes = ["etat", "verifieA", "vus", "derniers", "nonLues", "nouvelles"];
    const compte = { storeId: "firefox-default" };
    for (const cle of anciennes) if (stockage[cle] !== undefined) compte[cle] = stockage[cle];
    return { comptes: [compte], aRetirer: anciennes.filter((cle) => stockage[cle] !== undefined) };
  }

  /**
   * L'état d'une vérification, d'après la réponse HTTP et la page lue.
   * @returns {"ok"|"deconnecte"|"verification"|"erreur"}
   */
  function classer({ status, url, cfMitigated }, page) {
    if (cfMitigated || (status === 403 && !page)) return "verification";
    if (url && new URL(url).pathname.startsWith("/connexion")) return "deconnecte";
    if (status < 200 || status >= 300) return "erreur";
    return page ? "ok" : "deconnecte";
  }

  /**
   * Les notifications jamais vues, et la mémoire mise à jour.
   * Au tout premier passage (`vus` null), tout est tenu pour déjà vu : pas de
   * déluge à l'installation.
   * @param {{id: string}[]} items
   * @param {string[] | null} vus
   */
  function nouveautes(items, vus) {
    const ids = items.map((i) => i.id);
    if (!Array.isArray(vus)) return { nouvelles: [], vus: ids.slice(0, MEMOIRE) };
    const connus = new Set(vus);
    const nouvelles = items.filter((i) => !connus.has(i.id));
    const memoire = [...new Set([...ids, ...vus])].slice(0, MEMOIRE);
    return { nouvelles, vus: memoire };
  }

  /** Le texte du badge : non lues du site si connues, sinon nouveautés vues par l'extension. */
  function badge(etat, nonLues, nouvelles) {
    if (etat !== "ok") return "!";
    const n = typeof nonLues === "number" && nonLues > 0 ? nonLues : nouvelles;
    if (!n) return "";
    return n > 99 ? "99+" : String(n);
  }

  /** Titre et message d'une notification Firefox pour un élément. */
  function message(item) {
    const titre = [item.emoji, item.type].filter(Boolean).join(" ") || "Gamemasters";
    const lignes = [item.produit, item.detail].filter(Boolean);
    return { titre, message: lignes.join("\n") || "Nouvelle notification" };
  }

  // ---------- catégories ----------

  /** Ce que suit un compte : par défaut, tout. */
  function categoriesDe(compte) {
    const c = compte?.categories ?? {};
    return { alertes: c.alertes !== false, commentaires: c.commentaires !== false };
  }

  /** La page à lire pour ces catégories : les deux → tout ; une seule → son filtre ; aucune → tout (pour le badge). */
  function urlPourCategories(categories) {
    const { alertes, commentaires } = categories;
    if (alertes && !commentaires) return `${ORIGINE}/notifications?filtre=alertes`;
    if (commentaires && !alertes) return `${ORIGINE}/notifications?filtre=commentaires`;
    return `${ORIGINE}/notifications`;
  }

  // ---------- heures calmes ----------

  /** "22:30" → 1350 minutes, ou null. */
  function minutesDuJour(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm ?? ""));
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  }

  /**
   * Vrai si `date` tombe dans les heures calmes. La plage peut passer minuit
   * (22:00 → 08:00) ; début = fin veut dire « jamais ».
   * @param {Date} date
   * @param {{actif?: boolean, debut?: string, fin?: string} | undefined} calme
   */
  function dansHeuresCalmes(date, calme) {
    if (!calme?.actif) return false;
    const debut = minutesDuJour(calme.debut);
    const fin = minutesDuJour(calme.fin);
    if (debut === null || fin === null || debut === fin) return false;
    const t = date.getHours() * 60 + date.getMinutes();
    return debut < fin ? t >= debut && t < fin : t >= debut || t < fin;
  }

  // ---------- espacement après un échec ----------

  const ATTENTE_MAX_MINUTES = 60;

  /** Le délai avant de réessayer un compte après `echecs` échecs d'affilée, en millisecondes. */
  function delaiApresEchecs(echecs, minutes) {
    if (!echecs || echecs < 1) return 0;
    const attente = Math.min(minutes * 2 ** echecs, ATTENTE_MAX_MINUTES);
    return Math.max(attente, minutes) * 60_000;
  }

  /** Un état qui vaut un échec : le site ne répond pas, ou bloque. */
  const estEchec = (etat) => etat === "erreur" || etat === "verification" || etat === "hors-ligne";

  // ---------- lien direct vers le marchand ----------

  /** « Rue du Commerce », « rue-du-commerce », « Rueducommerce » → « rueducommerce ». */
  const normaliser = (s) =>
    String(s ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

  /** Le marchand d'un détail « Darty · 649.99 € », ou null. */
  function marchandDuDetail(detail) {
    const [nom, reste] = String(detail ?? "").split(" · ");
    if (reste === undefined || !nom.trim()) return null;
    return nom.trim();
  }

  const memeMarchand = (a, b) => a.length >= 3 && b.length >= 3 && (a === b || a.startsWith(b) || b.startsWith(a));

  /**
   * Sur la page d'un deal, le lien sortant vers le marchand nommé, ou null.
   * Chaque lien sortant (rel « sponsored ») suit un lien /marchand/<slug> ; on
   * compare au texte du lien ET au slug, le site n'écrivant pas le nom pareil
   * dans la notification (« Rueducommerce ») et sur le deal (« Rue du Commerce »).
   * Le premier qui va bien gagne : « Panier » et « Autre lien » viennent après.
   * @param {Document} doc
   * @param {string} marchand
   */
  function lienMarchand(doc, marchand) {
    const cible = normaliser(marchand);
    if (cible.length < 3) return null;
    let slug = "";
    for (const a of doc.querySelectorAll("main a[href]")) {
      const href = a.getAttribute("href");
      if (href.startsWith("/marchand/")) {
        slug = normaliser(href.slice("/marchand/".length));
        continue;
      }
      const rel = (a.getAttribute("rel") ?? "").split(/\s+/);
      if (!rel.includes("sponsored") || !/^https:\/\//.test(href)) continue;
      if (memeMarchand(normaliser(texte(a)), cible) || memeMarchand(slug, cible)) return href;
    }
    return null;
  }

  /**
   * Regroupe les notifications qui disent la même chose (même type, même
   * produit, même marchand et prix) : le site renvoie un « retour en stock » à
   * chaque passage du stock. Garde la plus récente de chaque groupe, dans
   * l'ordre, avec le nombre de répétitions.
   * @template {{type?: string, produit?: string, detail?: string}} T
   * @param {T[]} items du plus récent au plus ancien
   * @returns {(T & {fois: number})[]}
   */
  function regrouper(items) {
    const groupes = new Map();
    for (const item of items) {
      const cle = [item.type, item.produit, item.detail].join("\u0000");
      const groupe = groupes.get(cle);
      if (groupe) groupe.fois += 1;
      else groupes.set(cle, { ...item, fois: 1 });
    }
    return [...groupes.values()];
  }

  const api = {
    ORIGINE,
    regrouper,
    MEMOIRE,
    categoriesDe,
    urlPourCategories,
    minutesDuJour,
    dansHeuresCalmes,
    delaiApresEchecs,
    estEchec,
    normaliser,
    marchandDuDetail,
    lienMarchand,
    lirePage,
    lirePseudo,
    lireSetCookie,
    estCookieSession,
    classer,
    nouveautes,
    badge,
    badgeGlobal,
    migrer,
    message,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.GMN = api;
})(globalThis);
