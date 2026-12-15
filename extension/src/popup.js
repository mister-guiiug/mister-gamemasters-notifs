/* global GMN */
"use strict";

const $ = (id) => document.getElementById(id);
const ORIGINES = ["https://thegamemasters.fr/*", "https://apiappv2.thegamemasters.fr/*"];

const ETATS = {
  ok: "Connecté",
  permission: "Accès au site non autorisé",
  conteneur: "Conteneur supprimé",
  deconnecte: "Déconnecté",
  verification: "Le site demande une vérification",
  erreur: "Le site ne répond pas",
  "hors-ligne": "Pas de réseau",
};
const AIDES = {
  permission: "Autorise l'accès ci-dessus.",
  conteneur: "Retire ce compte : son conteneur n'existe plus.",
  deconnecte: "Connecte-toi pour recevoir les notifications.",
  verification: "Ouvre le site pour passer la vérification.",
};

const envoyer = (message) => browser.runtime.sendMessage(message);

// ---------- icônes : traits 16 × 16, dans l'esprit de celles de Firefox ----------

const ICONES = {
  rafraichir: "M13.5 8a5.5 5.5 0 1 1-1.61-3.89M13.5 2.5v3h-3",
  chevron: "M6 3.5 10.5 8 6 12.5",
  cloche: "M4.5 10.5V7a3.5 3.5 0 0 1 7 0v3.5l1 1.5h-9l1-1.5ZM6.75 13.5a1.4 1.4 0 0 0 2.5 0",
  toutLu: "M1.5 8.5l3 3 6-7M7.5 11.5l.5.5 6.5-7.5",
  sortie: "M6.5 2.5h-3v11h3M10 5l3 3-3 3M13 8H6.5",
  entree: "M9.5 2.5h3v11h-3M6 5l3 3-3 3M9 8H2.5",
  site: "M9.5 2.5h4v4M13.5 2.5 8 8M11.5 9.5v4h-9v-9h4",
  croix: "M4.5 4.5l7 7M11.5 4.5l-7 7",
  plus: "M8 3v10M3 8h10",
  reglages: "M2.5 4.5h6M11.5 4.5h2M2.5 11.5h2M7.5 11.5h6M10 3v3M6 10v3",
  ok: "M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM5.25 8.25l1.9 1.9 3.6-4",
  alerte: "M8 1.75 1.25 13.75h13.5ZM8 6.25v3.5M8 11.6v.15",
  filtre: "M2 3h12l-4.5 5.5V13l-3-1.5v-3Z",
  lune: "M13 9.5A5.5 5.5 0 1 1 6.5 3a4.5 4.5 0 0 0 6.5 6.5Z",
  image: "M2.5 3.5h11v9h-11ZM2.5 10.5l3-3 3 3 2-2 3 3",
};

const SVG = "http://www.w3.org/2000/svg";
function icone(nom, classe) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  if (classe) svg.setAttribute("class", classe);
  const trace = document.createElementNS(SVG, "path");
  trace.setAttribute("d", ICONES[nom]);
  svg.append(trace);
  return svg;
}
for (const place of document.querySelectorAll("[data-icone]")) {
  place.replaceWith(icone(place.dataset.icone, place.className || undefined));
}

// ---------- petites aides ----------

function ilYa(ms) {
  if (!ms) return "";
  const minutes = Math.round((Date.now() - ms) / 60_000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  return `il y a ${Math.round(minutes / 60)} h`;
}

function dans(ms) {
  const minutes = Math.max(1, Math.round((ms - Date.now()) / 60_000));
  return minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`;
}

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;

function el(balise, attributs = {}, ...enfants) {
  const e = document.createElement(balise);
  for (const [cle, valeur] of Object.entries(attributs)) {
    if (cle === "onclick") e.addEventListener("click", valeur);
    else if (valeur !== undefined && valeur !== null) e[cle] = valeur;
  }
  e.append(...enfants.filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}

function textes(titre, secondaire) {
  return el(
    "span",
    { className: "textes" },
    el("span", { className: "titre", textContent: titre }),
    secondaire ? el("span", { className: "secondaire", textContent: secondaire }) : null,
  );
}

/** Une rangée de menu : icône, libellé, et un chevron si elle mène ailleurs. */
function rangee(nomIcone, titre, gestionnaire, { secondaire, chevron = false, aide } = {}) {
  const bouton = el(
    "button",
    { type: "button", className: "rangee", title: aide },
    icone(nomIcone),
    textes(titre, secondaire),
    chevron ? icone("chevron", "chevron") : null,
  );
  bouton.addEventListener("click", async () => {
    bouton.disabled = true;
    try {
      await gestionnaire();
    } finally {
      bouton.disabled = false;
    }
  });
  return bouton;
}

function ouvrir(url, storeId) {
  envoyer({ type: "ouvrir", url, storeId });
  window.close();
}

function ouvrirItem(item, storeId) {
  // Le fond va chercher le lien du marchand : on attend avant de fermer.
  envoyer({ type: "ouvrirItem", id: item.id, storeId }).finally(() => window.close());
}

/** Une note sous un compte, gardée entre deux rafraîchissements de la fenêtre. */
const notes = new Map();

// ---------- un compte ----------

function carte(compte) {
  const ok = compte.etat === "ok";
  const nom = compte.pseudo || (ok ? "Compte" : "Compte à connecter");

  const details = [];
  if (!ok && AIDES[compte.etat]) details.push(AIDES[compte.etat]);
  if (ok && typeof compte.nonLues === "number")
    details.push(compte.nonLues ? `${compte.nonLues} non lue(s)` : "Tout est lu");
  if (compte.prochainA && compte.prochainA > Date.now()) details.push(`nouvel essai dans ${dans(compte.prochainA)}`);
  else if (compte.verifieA) details.push(`vérifié ${ilYa(compte.verifieA)}`);
  if (compte.enAttente) details.push(`${compte.enAttente} gardée(s) pour le réveil`);
  if (notes.has(compte.storeId)) details.push(notes.get(compte.storeId));

  const statut = el(
    "div",
    { className: `rangee statique${ok || !compte.etat ? "" : " attention"}` },
    icone(ok ? "ok" : "alerte"),
    textes(ETATS[compte.etat] ?? "Pas encore vérifié", details.join(" · ")),
  );

  const items = GMN.regrouper(ok ? (compte.derniers ?? []) : []).slice(0, 5);
  const liste = items.length
    ? el(
        "ul",
        { className: "items" },
        ...items.map((item) => {
          const vignette = el(
            "span",
            { className: "vignette" },
            item.image ? el("img", { src: item.image, alt: "", loading: "lazy" }) : icone("image"),
          );
          const sous = [item.type, item.detail].filter(Boolean).join(" · ");
          const lien = el(
            "a",
            {
              className: "rangee item",
              href: item.lien,
              title: [item.produit, sous].join("\n"),
              onclick: (e) => {
                e.preventDefault();
                ouvrirItem(item, compte.storeId);
              },
            },
            vignette,
            textes(item.produit, sous),
            el(
              "span",
              { className: "quand" },
              (item.quand ?? "").replace(/^il y a\s*/i, ""),
              item.fois > 1
                ? el("span", { className: "fois", textContent: `×${item.fois}`, title: `Reçue ${item.fois} fois` })
                : null,
            ),
          );
          return el("li", {}, lien);
        }),
      )
    : null;

  const rangees = [];
  if (ok) {
    rangees.push(
      rangee("cloche", "Toutes les notifications", async () => ouvrir(`${GMN.ORIGINE}/notifications`, compte.storeId), {
        chevron: true,
      }),
    );
    if (compte.nonLues > 0) {
      rangees.push(
        rangee(
          "toutLu",
          "Tout marquer comme lu",
          async () => {
            const r = await envoyer({ type: "toutLu", storeId: compte.storeId });
            if (r?.apres > 0) notes.set(compte.storeId, `encore ${r.apres} non lue(s) sur le site`);
            else notes.delete(compte.storeId);
            afficher(r?.etat ?? (await envoyer({ type: "etat" })));
          },
          { aide: "Marque lues sur le site toutes les notifications de ce compte" },
        ),
      );
    }
  }
  if (compte.etat !== "conteneur") rangees.push(categories(compte));
  if (ok) {
    rangees.push(
      rangee(
        "sortie",
        "Se déconnecter…",
        async () => afficher(await envoyer({ type: "deconnecter", storeId: compte.storeId })),
        {
          aide: "Clique « Se déconnecter » sur le site, dans ce conteneur",
        },
      ),
    );
  } else if (compte.etat !== "conteneur" && compte.etat !== "permission") {
    const seConnecter = compte.etat === "deconnecte" || !compte.etat;
    rangees.push(
      rangee(
        seConnecter ? "entree" : "site",
        seConnecter ? "Se connecter" : "Ouvrir le site",
        async () => {
          await envoyer({ type: "connecter", storeId: compte.storeId });
          window.close();
        },
        { chevron: true, aide: "Ouvre thegamemasters.fr dans ce conteneur" },
      ),
    );
  }
  rangees.push(
    rangee(
      "croix",
      "Ne plus suivre ce compte",
      async () => afficher(await envoyer({ type: "retirer", storeId: compte.storeId })),
      {
        aide: "La session et le conteneur restent",
      },
    ),
  );

  const section = el(
    "section",
    { className: "compte" },
    el(
      "h2",
      { className: "titre-section" },
      el("span", { className: "pastille" }),
      el("span", { className: "pseudo", textContent: nom }),
      el("span", { className: "conteneur", textContent: compte.conteneur?.nom ? `· ${compte.conteneur.nom}` : "" }),
    ),
    statut,
    liste,
    ...rangees,
  );
  section.style.setProperty("--couleur", compte.conteneur?.couleur ?? "#8f8f9d");
  return section;
}

/** La rangée « Notifier » et ses deux cases, Alertes et Commentaires. */
function categories(compte) {
  const cases = {};
  const changer = async () => {
    Object.values(cases).forEach((c) => (c.disabled = true));
    afficher(
      await envoyer({
        type: "categories",
        storeId: compte.storeId,
        categories: { alertes: cases.alertes.checked, commentaires: cases.commentaires.checked },
      }),
    );
  };
  const choix = (cle, libelle, titre) => {
    cases[cle] = el("input", { type: "checkbox", checked: compte.categories?.[cle] !== false });
    cases[cle].addEventListener("change", changer);
    return el("label", { title: titre }, cases[cle], libelle);
  };
  return el(
    "div",
    { className: "rangee statique categories", role: "group", ariaLabel: "Quoi notifier" },
    icone("filtre"),
    textes("Notifier"),
    choix("alertes", "Alertes", "Retours en stock, baisses de prix"),
    choix("commentaires", "Commentaires", "Réponses et mentions"),
  );
}

// ---------- la fenêtre ----------

function resume(comptes) {
  const connectes = comptes.filter((c) => c.etat === "ok");
  if (!comptes.length) return "Aucun compte suivi";
  if (!connectes.length) return comptes.length > 1 ? "Aucun compte connecté" : "Compte non connecté";
  const nonLues = connectes.reduce((n, c) => n + (c.nonLues > 0 ? c.nonLues : 0), 0);
  const dernier = Math.max(...connectes.map((c) => c.verifieA ?? 0));
  return [
    comptes.length > 1 ? `${pluriel(connectes.length, "compte")} sur ${comptes.length}` : null,
    nonLues ? `${nonLues} non lue(s)` : "Tout est lu",
    dernier ? `vérifié ${ilYa(dernier)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function afficher(etat) {
  if (!etat) return;
  $("resume").textContent = resume(etat.comptes);
  $("minutes").value = String(etat.minutes ?? 2);
  $("clic").value = etat.clic ?? "deal";
  $("calme-actif").checked = !!etat.calme?.actif;
  $("calme-debut").value = etat.calme?.debut ?? "22:00";
  $("calme-fin").value = etat.calme?.fin ?? "08:00";
  $("calme").hidden = !etat.calmeMaintenant;
  $("calme").replaceChildren(
    icone("lune"),
    textes("Heures calmes", `Les notifications attendent jusqu'à ${etat.calme?.fin ?? ""}`),
  );
  if (!etat.comptes.length) $("ajout-volet").open = true;
  $("autoriser").hidden = !etat.comptes.some((c) => c.etat === "permission");
  $("comptes").replaceChildren(
    ...(etat.comptes.length
      ? etat.comptes.map(carte)
      : [el("p", { className: "vide", textContent: "Aucun compte suivi : ajoutes-en un ci-dessous." })]),
  );
  $("conteneur").replaceChildren(
    ...etat.disponibles.map((c) => el("option", { value: c.storeId, textContent: c.nom })),
    el("option", { value: "", textContent: "Nouveau conteneur « Gamemasters N »" }),
  );
}

async function verifier() {
  const bouton = $("verifier");
  bouton.disabled = true;
  try {
    afficher(await envoyer({ type: "verifier" }));
  } finally {
    bouton.disabled = false;
  }
}

$("verifier").addEventListener("click", verifier);
$("autoriser").addEventListener("click", async () => {
  // Doit partir du clic : Firefox ne demande une permission que sur un geste.
  if (await browser.permissions.request({ origins: ORIGINES })) verifier();
});
$("minutes").addEventListener("change", (e) => browser.storage.local.set({ minutes: Number(e.target.value) }));
$("clic").addEventListener("change", (e) => browser.storage.local.set({ clic: e.target.value }));
async function enregistrerCalme() {
  const calme = { actif: $("calme-actif").checked, debut: $("calme-debut").value, fin: $("calme-fin").value };
  if (!calme.debut || !calme.fin) return;
  await browser.storage.local.set({ calme });
  afficher(await envoyer({ type: "etat" }));
}
for (const id of ["calme-actif", "calme-debut", "calme-fin"]) $(id).addEventListener("change", enregistrerCalme);
$("ajout").addEventListener("submit", async (e) => {
  e.preventDefault();
  await envoyer({ type: "ajouter", storeId: $("conteneur").value || undefined });
  window.close();
});

(async () => {
  const etat = await envoyer({ type: "etat" });
  afficher(etat);
  envoyer({ type: "vu" });
  const plusAncien = Math.min(...etat.comptes.map((c) => c.verifieA ?? 0));
  if (!etat.comptes.length || Date.now() - plusAncien > 60_000) verifier();
})();
