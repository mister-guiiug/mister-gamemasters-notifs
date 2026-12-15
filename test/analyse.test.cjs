const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const GMN = require("../extension/src/analyse.js");

const lire = (nom) => readFileSync(path.join(__dirname, "fixtures", nom), "utf8");
const doc = (html) => new JSDOM(html).window.document;
const pageReelle = lire("notifications.html");

describe("lirePage", () => {
  it("lit les notifications de la page réelle (relevée le 15/12/2026)", () => {
    const page = GMN.lirePage(doc(pageReelle));
    assert.equal(page.nonLues, 0);
    assert.equal(page.items.length, 4);
    assert.deepEqual(page.items[0], {
      id: "f0e7da25-d390-49e8-affa-96daf642956b",
      emoji: "📦",
      type: "Retour en stock",
      quand: "il y a 32 min",
      produit: "Console PS5 Slim Édition Numérique 825 Go + manette DualSense (2025, châssis E)",
      detail: "Rueducommerce · 649.95 €",
      image:
        "https://apiappv2.thegamemasters.fr/storage/v1/render/image/public/deal-images/deal_d50dbb85-b5e4-4d5e-87b4-b8fc7806053f/1795628532629_ps5_slim_num_0.webp?width=160&height=160&resize=contain&quality=75",
      lien: "https://thegamemasters.fr/notifications/ouvrir/f0e7da25-d390-49e8-affa-96daf642956b",
    });
  });

  it("compte les non lues quand le site les annonce", () => {
    const html = pageReelle.replace("Tout est lu", "3 non lues");
    assert.equal(GMN.lirePage(doc(html)).nonLues, 3);
    assert.equal(GMN.lirePage(doc(pageReelle.replace("Tout est lu", "1 notification non lue"))).nonLues, 1);
  });

  it("rend nonLues null sur un statut inconnu, sans perdre les éléments", () => {
    const page = GMN.lirePage(doc(pageReelle.replace("Tout est lu", "Du nouveau")));
    assert.equal(page.nonLues, null);
    assert.equal(page.items.length, 4);
  });

  it("ne compte qu'une fois un lien présent deux fois", () => {
    const li = pageReelle.match(/<li>.*?<\/li>/)[0];
    const page = GMN.lirePage(doc(pageReelle.replace(li, li + li)));
    assert.equal(page.items.length, 4);
  });

  it("rend null hors de la page des notifications (connexion, vérification)", () => {
    assert.equal(GMN.lirePage(doc("<main><h1>Connexion</h1><form></form></main>")), null);
    assert.equal(GMN.lirePage(doc("<title>Just a moment...</title><body></body>")), null);
  });
});

describe("classer", () => {
  const ok = GMN.lirePage(doc(pageReelle));
  it("ok sur la page lue", () => {
    assert.equal(GMN.classer({ status: 200, url: "https://thegamemasters.fr/notifications" }, ok), "ok");
  });
  it("déconnecté après une redirection vers /connexion", () => {
    assert.equal(GMN.classer({ status: 200, url: "https://thegamemasters.fr/connexion?suite=%2Fnotifications" }, null), "deconnecte");
  });
  it("vérification sur un défi Cloudflare", () => {
    assert.equal(GMN.classer({ status: 403, url: "https://thegamemasters.fr/notifications", cfMitigated: "challenge" }, null), "verification");
  });
  it("erreur sur une panne du site", () => {
    assert.equal(GMN.classer({ status: 502, url: "https://thegamemasters.fr/notifications" }, null), "erreur");
  });
});

describe("nouveautes", () => {
  const items = [{ id: "c" }, { id: "b" }, { id: "a" }];
  it("ne notifie rien au premier passage, et retient tout", () => {
    assert.deepEqual(GMN.nouveautes(items, null), { nouvelles: [], vus: ["c", "b", "a"] });
  });
  it("rend seulement les inconnues, les plus récentes en tête de mémoire", () => {
    const { nouvelles, vus } = GMN.nouveautes([{ id: "d" }, ...items], ["c", "b", "a"]);
    assert.deepEqual(nouvelles, [{ id: "d" }]);
    assert.deepEqual(vus, ["d", "c", "b", "a"]);
  });
  it("garde la mémoire bornée", () => {
    const vieux = Array.from({ length: GMN.MEMOIRE }, (_, i) => `v${i}`);
    assert.equal(GMN.nouveautes([{ id: "neuf" }], vieux).vus.length, GMN.MEMOIRE);
  });
  it("ne renotifie pas une notification supprimée puis revue", () => {
    assert.deepEqual(GMN.nouveautes([{ id: "a" }], ["c", "b", "a"]).nouvelles, []);
  });
});

describe("badge et message", () => {
  it("préfère les non lues du site, sinon les nouveautés", () => {
    assert.equal(GMN.badge("ok", 3, 1), "3");
    assert.equal(GMN.badge("ok", 0, 2), "2");
    assert.equal(GMN.badge("ok", null, 0), "");
    assert.equal(GMN.badge("ok", 120, 0), "99+");
    assert.equal(GMN.badge("deconnecte", 3, 3), "!");
  });
  it("met le type en titre, le produit et le marchand en message", () => {
    const [item] = GMN.lirePage(doc(pageReelle)).items;
    assert.deepEqual(GMN.message(item), {
      titre: "📦 Retour en stock",
      message: "Console PS5 Slim Édition Numérique 825 Go + manette DualSense (2025, châssis E)\nRueducommerce · 649.95 €",
    });
  });
});
