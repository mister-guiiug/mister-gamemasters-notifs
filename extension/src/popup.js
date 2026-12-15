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

function carte(compte) {
  const nom = compte.pseudo || (compte.etat === "ok" ? "Compte" : "Compte à connecter");
  const ok = compte.etat === "ok";
  let statut = ETATS[compte.etat] ?? "Pas encore vérifié.";
  if (ok) {
    if (typeof compte.nonLues === "number") statut += compte.nonLues ? ` · ${compte.nonLues} non lue(s)` : " · tout est lu";
    statut += ` · vérifié ${ilYa(compte.verifieA)}`;
  }

  const boutons = [];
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
        compte.etat === "verification" ? "Ouvrir le site" : "Se connecter",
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
    ...(ok ? (compte.derniers ?? []) : []).slice(0, 5).map((item) =>
      el(
        "li",
        {},
        el(
          "a",
          {
            href: item.lien,
            onclick: (e) => {
              e.preventDefault();
              ouvrir(item.lien, compte.storeId);
            },
          },
          item.image ? el("img", { src: item.image, alt: "", loading: "lazy" }) : null,
          el(
            "span",
            {},
            el("div", { className: "type", textContent: [item.emoji, item.type, item.quand && `· ${item.quand}`].filter(Boolean).join(" ") }),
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
    liste.children.length ? liste : null,
  );
  section.style.setProperty("--couleur", compte.conteneur?.couleur ?? "#8f8f9d");
  return section;
}

function afficher(etat) {
  if (!etat) return;
  $("minutes").value = String(etat.minutes ?? 2);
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
