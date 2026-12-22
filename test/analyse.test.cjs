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
    assert.equal(
      GMN.classer({ status: 200, url: "https://thegamemasters.fr/connexion?suite=%2Fnotifications" }, null),
      "deconnecte",
    );
  });
  it("vérification sur un défi Cloudflare", () => {
    assert.equal(
      GMN.classer({ status: 403, url: "https://thegamemasters.fr/notifications", cfMitigated: "challenge" }, null),
      "verification",
    );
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
      message:
        "Console PS5 Slim Édition Numérique 825 Go + manette DualSense (2025, châssis E)\nRueducommerce · 649.95 €",
    });
  });
});

describe("lirePseudo", () => {
  it("lit le pseudo du menu « Mon compte » (structure relevée le 15/12/2026)", () => {
    const entete =
      '<header><details><summary aria-label="Mon compte"><span><span aria-hidden="true"></span></span>' +
      '<span class="hidden max-w-28 truncate sm:inline">joueur.42</span></summary>' +
      '<div><p class="truncate">adresse@exemple.fr</p><a href="/compte">Mon compte</a></div></details></header>';
    assert.equal(GMN.lirePseudo(doc(entete + pageReelle)), "joueur.42");
    assert.equal(GMN.lirePage(doc(entete + pageReelle)).pseudo, "joueur.42");
  });
  it("rend null sans menu de compte", () => {
    assert.equal(GMN.lirePseudo(doc(pageReelle)), null);
  });
});

describe("lireSetCookie", () => {
  const maintenant = Date.parse("2026-12-15T12:00:00Z");
  it("lit un morceau de session Supabase", () => {
    assert.deepEqual(
      GMN.lireSetCookie("sb-127-auth-token.0=base64-abc=; Path=/; Max-Age=34560000; SameSite=Lax; Secure", maintenant),
      {
        name: "sb-127-auth-token.0",
        value: "base64-abc=",
        path: "/",
        secure: true,
        httpOnly: false,
        expire: false,
        sameSite: "lax",
        expirationDate: Math.floor(maintenant / 1000) + 34560000,
      },
    );
  });
  it("efface un morceau devenu inutile (Max-Age=0)", () => {
    assert.equal(GMN.lireSetCookie("sb-127-auth-token.1=; Path=/; Max-Age=0", maintenant).expire, true);
  });
  it("efface sur une date d'expiration passée, garde une date future", () => {
    assert.equal(GMN.lireSetCookie("a=b; Expires=Thu, 01 Jan 1970 00:00:00 GMT", maintenant).expire, true);
    const futur = GMN.lireSetCookie(
      "a=b; Expires=Fri, 15 Jan 2027 12:00:00 GMT; HttpOnly; Domain=.thegamemasters.fr",
      maintenant,
    );
    assert.equal(futur.expire, false);
    assert.equal(futur.expirationDate, Date.parse("2027-01-15T12:00:00Z") / 1000);
    assert.equal(futur.httpOnly, true);
    assert.equal(futur.domain, ".thegamemasters.fr");
  });
  it("donne la priorité à Max-Age sur Expires", () => {
    const c = GMN.lireSetCookie("a=b; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=60", maintenant);
    assert.equal(c.expire, false);
    assert.equal(c.expirationDate, Math.floor(maintenant / 1000) + 60);
  });
  it("traduit SameSite=None pour Firefox, et refuse une ligne sans nom", () => {
    assert.equal(GMN.lireSetCookie("cf_clearance=x; SameSite=None; Secure", maintenant).sameSite, "no_restriction");
    assert.equal(GMN.lireSetCookie("=sans-nom", maintenant), null);
    assert.equal(GMN.lireSetCookie("", maintenant), null);
  });
});

describe("estCookieSession", () => {
  it("reconnaît la session, pas le vérificateur PKCE ni Cloudflare", () => {
    assert.equal(GMN.estCookieSession("sb-127-auth-token"), true);
    assert.equal(GMN.estCookieSession("sb-127-auth-token.0"), true);
    assert.equal(GMN.estCookieSession("sb-127-auth-token-flows-code-verifier"), false);
    assert.equal(GMN.estCookieSession("cf_clearance"), false);
  });
});

describe("badgeGlobal", () => {
  it("additionne les comptes connectés", () => {
    assert.equal(
      GMN.badgeGlobal([
        { etat: "ok", nonLues: 2 },
        { etat: "ok", nonLues: 0, nouvelles: 1 },
      ]),
      "3",
    );
  });
  it("signale un compte à reprendre, pas une déconnexion voulue ni une coupure réseau", () => {
    assert.equal(GMN.badgeGlobal([{ etat: "ok", nonLues: 0 }, { etat: "deconnecte" }]), "!");
    assert.equal(
      GMN.badgeGlobal([
        { etat: "ok", nonLues: 0 },
        { etat: "deconnecte", deconnexionVoulue: true },
      ]),
      "",
    );
    assert.equal(GMN.badgeGlobal([{ etat: "hors-ligne" }]), "");
    assert.equal(GMN.badgeGlobal([{}]), "");
  });
});

describe("migrer", () => {
  it("range l'état de la 0.1 sous le compte par défaut", () => {
    const { comptes, aRetirer } = GMN.migrer({ minutes: 5, etat: "ok", vus: ["a"], nouvelles: 2 });
    assert.deepEqual(comptes, [{ storeId: "firefox-default", etat: "ok", vus: ["a"], nouvelles: 2 }]);
    assert.deepEqual(aRetirer, ["etat", "vus", "nouvelles"]);
  });
  it("ne touche pas un stockage déjà migré", () => {
    const comptes = [{ storeId: "firefox-container-3" }];
    assert.deepEqual(GMN.migrer({ comptes }), { comptes, aRetirer: [] });
  });
  it("crée le compte par défaut sur une installation neuve", () => {
    assert.deepEqual(GMN.migrer({}).comptes, [{ storeId: "firefox-default" }]);
  });
});

describe("catégories", () => {
  it("suit tout par défaut", () => {
    assert.deepEqual(GMN.categoriesDe({}), { alertes: true, commentaires: true });
    assert.deepEqual(GMN.categoriesDe({ categories: { commentaires: false } }), { alertes: true, commentaires: false });
  });

  it("lit la page filtrée quand une seule catégorie est suivie", () => {
    const url = (alertes, commentaires) => GMN.urlPourCategories({ alertes, commentaires });
    assert.equal(url(true, true), "https://thegamemasters.fr/notifications");
    assert.equal(url(true, false), "https://thegamemasters.fr/notifications?filtre=alertes");
    assert.equal(url(false, true), "https://thegamemasters.fr/notifications?filtre=commentaires");
    assert.equal(url(false, false), "https://thegamemasters.fr/notifications");
  });
});

describe("dansHeuresCalmes", () => {
  const a = (h, m = 0) => new Date(2026, 11, 15, h, m);
  const nuit = { actif: true, debut: "22:00", fin: "08:00" };

  it("passe minuit", () => {
    assert.equal(GMN.dansHeuresCalmes(a(23, 30), nuit), true);
    assert.equal(GMN.dansHeuresCalmes(a(3), nuit), true);
    assert.equal(GMN.dansHeuresCalmes(a(7, 59), nuit), true);
    assert.equal(GMN.dansHeuresCalmes(a(8), nuit), false);
    assert.equal(GMN.dansHeuresCalmes(a(21, 59), nuit), false);
    assert.equal(GMN.dansHeuresCalmes(a(22), nuit), true);
  });

  it("marche aussi dans la journée", () => {
    const sieste = { actif: true, debut: "13:00", fin: "14:30" };
    assert.equal(GMN.dansHeuresCalmes(a(14, 0), sieste), true);
    assert.equal(GMN.dansHeuresCalmes(a(14, 30), sieste), false);
    assert.equal(GMN.dansHeuresCalmes(a(12, 59), sieste), false);
  });

  it("ne fait rien si coupé, mal réglé ou vide", () => {
    assert.equal(GMN.dansHeuresCalmes(a(23), { ...nuit, actif: false }), false);
    assert.equal(GMN.dansHeuresCalmes(a(23), undefined), false);
    assert.equal(GMN.dansHeuresCalmes(a(23), { actif: true, debut: "22:00", fin: "22:00" }), false);
    assert.equal(GMN.dansHeuresCalmes(a(23), { actif: true, debut: "25:00", fin: "08:00" }), false);
  });
});

describe("delaiApresEchecs", () => {
  it("double à chaque échec, plafonne à une heure", () => {
    const min = (n) => GMN.delaiApresEchecs(n, 2) / 60_000;
    assert.equal(min(0), 0);
    assert.equal(min(1), 4);
    assert.equal(min(2), 8);
    assert.equal(min(4), 32);
    assert.equal(min(5), 60);
    assert.equal(min(40), 60);
  });

  it("n'attend jamais moins que l'intervalle choisi", () => {
    assert.equal(GMN.delaiApresEchecs(1, 45) / 60_000, 60);
  });

  it("tient pour échec ce qui ne répond pas, pas une déconnexion", () => {
    assert.equal(GMN.estEchec("erreur"), true);
    assert.equal(GMN.estEchec("verification"), true);
    assert.equal(GMN.estEchec("hors-ligne"), true);
    assert.equal(GMN.estEchec("deconnecte"), false);
    assert.equal(GMN.estEchec("ok"), false);
  });
});

describe("lienMarchand", () => {
  const deal = doc(lire("deal.html"));

  // Les liens passent par une régie d'affiliation : l'adresse du marchand est dans un paramètre.
  const destination = (marchand) => {
    const { searchParams } = new URL(GMN.lienMarchand(deal, marchand));
    return searchParams.get("ued") ?? searchParams.get("url");
  };

  it("lit le marchand du détail d'une alerte", () => {
    assert.equal(GMN.marchandDuDetail("Darty · 649.99 €"), "Darty");
    assert.equal(GMN.marchandDuDetail("Une réponse à ton commentaire"), null);
    assert.equal(GMN.marchandDuDetail(undefined), null);
  });

  it("trouve le lien quand le nom est écrit pareil", () => {
    assert.equal(
      destination("Darty"),
      "https://www.darty.com/nav/achat/console_jeux/univers_ps5/console_ps5/sony_ps5_digital_e.html",
    );
  });

  it("trouve le lien quand le site l'écrit autrement (« Rueducommerce » / « Rue du Commerce »)", () => {
    assert.equal(destination("Rueducommerce"), "https://www.rueducommerce.fr/p/r24085881416.html");
  });

  it("ignore les accents et la casse", () => {
    assert.equal(
      destination("electro depot"),
      "https://www.electrodepot.fr/console-de-jeux-sony-ps5-digitale-chassis-e.html",
    );
  });

  it("prend la fiche produit, pas « Panier » ni « Autre lien »", () => {
    assert.equal(destination("Fnac"), "https://fnac.com/a21985466");
    assert.equal(destination("Cultura"), "https://www.cultura.com/search/results?search_query=0711719020837");
  });

  it("reconnaît le marchand par son adresse /marchand/ quand le texte ne dit rien", () => {
    assert.equal(GMN.lienMarchand(deal, "Auchan"), "https://www.auchan.fr/");
  });

  it("rend null pour un marchand absent du deal, ou un nom trop court", () => {
    assert.equal(GMN.lienMarchand(deal, "Amazon"), null);
    assert.equal(GMN.lienMarchand(deal, "Fn"), null);
  });

  it("ne suit pas un lien non sponsorisé (applications, pages du site)", () => {
    assert.equal(GMN.lienMarchand(deal, "iPhone"), null);
  });
});

describe("regrouper", () => {
  it("rassemble les alertes identiques sous la plus récente, sans changer l'ordre", () => {
    const a = (id, produit, detail) => ({ id, type: "Retour en stock", produit, detail });
    const groupes = GMN.regrouper([
      a("1", "PS5 Standard", "Darty · 649.99 €"),
      a("2", "PS5 Slim", "Rueducommerce · 649.95 €"),
      a("3", "PS5 Standard", "Darty · 649.99 €"),
      a("4", "PS5 Standard", "Darty · 649.99 €"),
      a("5", "PS5 Standard", "Fnac · 649.99 €"),
    ]);
    assert.deepEqual(
      groupes.map((g) => [g.id, g.fois]),
      [
        ["1", 3],
        ["2", 1],
        ["5", 1],
      ],
    );
  });

  it("garde séparés deux prix différents", () => {
    const g = GMN.regrouper([
      { id: "1", type: "Baisse de prix", produit: "X", detail: "Fnac · 10 €" },
      { id: "2", type: "Baisse de prix", produit: "X", detail: "Fnac · 12 €" },
    ]);
    assert.equal(g.length, 2);
  });
});
