import { test } from "node:test";
import assert from "node:assert/strict";
import { texteDe } from "../scripts/fiche-amo.mjs";

// L'API rend les noms de domaine de la description en liens enveloppés : le
// texte comparé doit être celui de la source, ponctuation collée comprise,
// sinon chaque passage voit un écart et renvoie la description.
test("un lien rendu par l'API ne décolle pas la ponctuation qui le suit", () => {
  const rendu =
    'Un compte sur <a href="https://outgoing.prod.mozaws.net/v1/abc123/http%3A//thegamemasters.fr" rel="nofollow">thegamemasters.fr</a>, connecté dans Firefox.';
  assert.equal(texteDe(rendu), texteDe("Un compte sur thegamemasters.fr, connecté dans Firefox."));
});

test("un retour à la ligne rendu en <br> reste un blanc", () => {
  assert.equal(texteDe("Prérequis<br>Un compte"), "Prérequis Un compte");
});

test("le gras rendu en HTML vaut le gras Markdown de la source", () => {
  assert.equal(texteDe("<strong>Prérequis</strong>"), texteDe("**Prérequis**"));
});

test("le code en ligne rendu par l'API vaut le code Markdown de la source", () => {
  assert.equal(
    texteDe("Rien ne sort du navigateur (<code>storage.local</code>). Code source ouvert."),
    texteDe("Rien ne sort du navigateur (`storage.local`). Code source ouvert."),
  );
});
