/* global GMN */
"use strict";

const $ = (id) => document.getElementById(id);
const ORIGINES = ["https://thegamemasters.fr/*", "https://apiappv2.thegamemasters.fr/*"];

const ETATS = {
  ok: "Connecté",
  permission: "L'extension n'a pas encore le droit de lire thegamemasters.fr.",
  deconnecte: "Déconnecté : ",
  verification: "Le site demande une vérification : ",
  erreur: "Le site ne répond pas correctement ; nouvel essai au prochain passage.",
  "hors-ligne": "Pas de réseau ; nouvel essai au prochain passage.",
};

function ilYa(ms) {
  const minutes = Math.round((Date.now() - ms) / 60_000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  return `il y a ${Math.round(minutes / 60)} h`;
}

function lienSite(texte, chemin) {
  const a = document.createElement("a");
  a.href = "#";
  a.textContent = texte;
  a.addEventListener("click", (e) => {
    e.preventDefault();
    ouvrir(`${GMN.ORIGINE}${chemin}`);
  });
  return a;
}

function ouvrir(url) {
  browser.runtime.sendMessage({ type: "ouvrir", url });
  window.close();
}

function afficher(s) {
  const etat = $("etat");
  etat.replaceChildren(ETATS[s.etat] ?? "Pas encore vérifié.");
  if (s.etat === "ok") {
    const n = typeof s.nonLues === "number" ? (s.nonLues ? ` · ${s.nonLues} non lue(s)` : " · tout est lu") : "";
    etat.append(`${n} · vérifié ${ilYa(s.verifieA)}`);
  }
  if (s.etat === "deconnecte") etat.append(lienSite("se connecter", "/connexion"));
  if (s.etat === "verification") etat.append(lienSite("ouvrir le site une fois", "/notifications"));
  $("autoriser").hidden = s.etat !== "permission";

  const liste = $("liste");
  liste.replaceChildren(
    ...(s.etat === "ok" ? (s.derniers ?? []) : []).slice(0, 10).map((item) => {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = item.lien;
      a.addEventListener("click", (e) => {
        e.preventDefault();
        ouvrir(item.lien);
      });
      if (item.image) {
        const img = document.createElement("img");
        img.src = item.image;
        img.alt = "";
        img.loading = "lazy";
        a.append(img);
      }
      const texte = document.createElement("span");
      const type = document.createElement("div");
      type.className = "type";
      type.textContent = [item.emoji, item.type, item.quand && `· ${item.quand}`].filter(Boolean).join(" ");
      const produit = document.createElement("div");
      produit.className = "produit";
      produit.textContent = item.produit;
      const detail = document.createElement("div");
      detail.className = "detail";
      detail.textContent = item.detail;
      texte.append(type, produit, detail);
      a.append(texte);
      li.append(a);
      return li;
    }),
  );
}

async function verifier() {
  const bouton = $("verifier");
  bouton.disabled = true;
  try {
    afficher(await browser.runtime.sendMessage({ type: "verifier" }));
  } finally {
    bouton.disabled = false;
  }
}

$("verifier").addEventListener("click", verifier);
$("tout").addEventListener("click", (e) => {
  e.preventDefault();
  ouvrir(`${GMN.ORIGINE}/notifications`);
});
$("autoriser").addEventListener("click", async () => {
  // Doit partir du clic : Firefox ne demande une permission que sur un geste.
  if (await browser.permissions.request({ origins: ORIGINES })) verifier();
});
$("minutes").addEventListener("change", (e) => browser.storage.local.set({ minutes: Number(e.target.value) }));

(async () => {
  const s = await browser.storage.local.get(null);
  $("minutes").value = String(s.minutes ?? 2);
  afficher(s);
  browser.runtime.sendMessage({ type: "vu" });
  if (!s.verifieA || Date.now() - s.verifieA > 60_000) verifier();
})();
