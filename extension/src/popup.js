/* global GMN */
"use strict";

const $ = (id) => document.getElementById(id);
const ORIGINES = ["https://thegamemasters.fr/*", "https://apiappv2.thegamemasters.fr/*"];

const ETATS = {
  ok: "Connecté",
  permission: "Accès au site non autorisé.",
  conteneur: "Ce conteneur n'existe plus : retire le compte.",
  deconnecte: "Déconnecté.",
  verification: "Le site demande une vérification.",
  erreur: "Le site ne répond pas correctement.",
  "hors-ligne": "Pas de réseau.",
};

const envoyer = (message) => browser.runtime.sendMessage(message);

function ilYa(ms) {
  if (!ms) return "";
  const minutes = Math.round((Date.now() - ms) / 60_000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  return `il y a ${Math.round(minutes / 60)} h`;
}

function el(balise, attributs = {}, ...enfants) {
  const e = document.createElement(balise);
  for (const [cle, valeur] of Object.entries(attributs)) {
    if (cle === "onclick") e.addEventListener("click", valeur);
    else if (valeur !== undefined && valeur !== null) e[cle] = valeur;
  }
  e.append(...enfants.filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}

function action(texte, gestionnaire, titre) {
  return el("button", {
    type: "button",
    textContent: texte,
    title: titre,
    onclick: async (e) => {
      // currentTarget vaut null après le premier await : garder le bouton.
      const bouton = e.currentTarget;
      bouton.disabled = true;
      try {
        await gestionnaire();
      } finally {
        bouton.disabled = false;
      }
    },
  });
}

function ouvrir(url, storeId) {
  envoyer({ type: "ouvrir", url, storeId });
  window.close();
}

function ouvrirItem(item, storeId) {
  // Le fond va chercher le lien du marchand : on attend avant de fermer.
  envoyer({ type: "ouvrirItem", id: item.id, storeId }).finally(() => window.close());
}

function dans(ms) {
  const minutes = Math.max(1, Math.round((ms - Date.now()) / 60_000));
  return minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`;
}

/** Une note sous un compte, gardée entre deux rafraîchissements de la fenêtre. */
const notes = new Map();

function carte(compte) {
  const nom = compte.pseudo || (compte.etat === "ok" ? "Compte" : "Compte à connecter");
  const ok = compte.etat === "ok";
  let statut = ETATS[compte.etat] ?? "Pas encore vérifié.";
  if (ok) {
    if (typeof compte.nonLues === "number") statut += compte.nonLues ? ` · ${compte.nonLues} non lue(s)` : " · tout est lu";
    statut += ` · vérifié ${ilYa(compte.verifieA)}`;
  }
  if (compte.prochainA && compte.prochainA > Date.now()) {
    statut += ` · ${compte.echecs} échec(s), nouvel essai dans ${dans(compte.prochainA)}`;
  }
  if (compte.enAttente) statut += ` · ${compte.enAttente} gardée(s) pour la fin des heures calmes`;

  const boutons = [];
  if (ok && compte.nonLues > 0) {
    boutons.push(
      action(
        "Tout lu",
        async () => {
          const r = await envoyer({ type: "toutLu", storeId: compte.storeId });
          if (r?.apres > 0) notes.set(compte.storeId, `Le site en compte encore ${r.apres} non lue(s).`);
          else notes.delete(compte.storeId);
          afficher(r?.etat ?? (await envoyer({ type: "etat" })));
        },
        "Marquer toutes les notifications comme lues sur le site",
      ),
    );
  }
  if (ok) {
    boutons.push(action("Toutes", async () => ouvrir(`${GMN.ORIGINE}/notifications`, compte.storeId), "Ouvrir la page des notifications"));
    boutons.push(
      action(
        "Se déconnecter",
        async () => afficher(await envoyer({ type: "deconnecter", storeId: compte.storeId })),
        "Clique « Se déconnecter » sur le site, dans ce conteneur",
      ),
    );
  } else if (compte.etat !== "conteneur" && compte.etat !== "permission") {
    boutons.push(
      action(
        compte.etat === "deconnecte" || !compte.etat ? "Se connecter" : "Ouvrir le site",
        async () => {
          await envoyer({ type: "connecter", storeId: compte.storeId });
          window.close();
        },
        "Ouvre thegamemasters.fr dans ce conteneur",
      ),
    );
  }
  boutons.push(
    action("✕", async () => afficher(await envoyer({ type: "retirer", storeId: compte.storeId })), "Ne plus suivre ce compte (la session reste ouverte)"),
  );

  const liste = el(
    "ul",
    {},
    ...GMN.regrouper(ok ? (compte.derniers ?? []) : []).slice(0, 5).map((item) =>
      el(
        "li",
        {},
        el(
          "a",
          {
            href: item.lien,
            onclick: (e) => {
              e.preventDefault();
              ouvrirItem(item, compte.storeId);
            },
          },
          item.image ? el("img", { src: item.image, alt: "", loading: "lazy" }) : null,
          el(
            "span",
            {},
            el(
              "div",
              { className: "type" },
              [item.emoji, item.type, item.quand && `· ${item.quand}`].filter(Boolean).join(" "),
              item.fois > 1 ? el("span", { className: "fois", textContent: `${item.fois} fois`, title: "Même alerte reçue plusieurs fois" }) : null,
            ),
            el("div", { className: "produit", textContent: item.produit }),
            el("div", { className: "detail", textContent: item.detail }),
          ),
        ),
      ),
    ),
  );

  const section = el(
    "section",
    { className: "compte" },
    el(
      "div",
      { className: "entete" },
      el(
        "div",
        { className: "qui" },
        el("strong", { textContent: nom }),
        el("span", { className: "conteneur", textContent: compte.conteneur?.nom ?? "" }),
      ),
      el("div", { className: "actions" }, ...boutons),
    ),
    el("p", { className: "statut", textContent: statut }),
    notes.has(compte.storeId) ? el("p", { className: "note", textContent: notes.get(compte.storeId) }) : null,
    compte.etat === "conteneur" ? null : categories(compte),
    liste.children.length ? liste : null,
  );
  section.style.setProperty("--couleur", compte.conteneur?.couleur ?? "#8f8f9d");
  return section;
}

/** Les deux cases « Alertes » et « Commentaires » d'un compte. */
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
    { className: "categories", role: "group", ariaLabel: "Quoi notifier" },
    el("span", { textContent: "Notifier :" }),
    choix("alertes", "🔔 Alertes", "Retours en stock, baisses de prix"),
    choix("commentaires", "💬 Commentaires", "Réponses et mentions"),
  );
}

function afficher(etat) {
  if (!etat) return;
  $("minutes").value = String(etat.minutes ?? 2);
  $("clic").value = etat.clic ?? "deal";
  $("calme-actif").checked = !!etat.calme?.actif;
  $("calme-debut").value = etat.calme?.debut ?? "22:00";
  $("calme-fin").value = etat.calme?.fin ?? "08:00";
  $("calme").hidden = !etat.calmeMaintenant;
  if (!etat.comptes.length) $("ajout-volet").open = true;
  $("calme").textContent = `🌙 Heures calmes jusqu'à ${etat.calme?.fin ?? ""} : les notifications attendent.`;
  $("autoriser").hidden = !etat.comptes.some((c) => c.etat === "permission");
  $("comptes").replaceChildren(
    ...(etat.comptes.length ? etat.comptes.map(carte) : [el("p", { className: "vide", textContent: "Aucun compte suivi : ajoutes-en un ci-dessous." })]),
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
