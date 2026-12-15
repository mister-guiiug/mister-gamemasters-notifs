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
    return { nonLues, statut, items };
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

  const api = { ORIGINE, MEMOIRE, lirePage, classer, nouveautes, badge, message };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.GMN = api;
})(globalThis);
