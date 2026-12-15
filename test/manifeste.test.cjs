const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync, readdirSync } = require("node:fs");
const path = require("node:path");

const racine = path.join(__dirname, "..");
const lireJson = (...chemin) => JSON.parse(readFileSync(path.join(racine, ...chemin), "utf8"));
const manifeste = lireJson("extension", "manifest.json");

describe("manifeste", () => {
  it("porte la même version que package.json", () => {
    assert.equal(manifeste.version, lireJson("package.json").version);
  });

  it("garde l'identifiant sous lequel l'extension existe sur addons.mozilla.org", () => {
    assert.equal(manifeste.browser_specific_settings.gecko.id, "gamemasters-notifs@mister-guiiug");
  });

  it("trouve chaque message __MSG_…__ dans chaque langue", () => {
    const cles = JSON.stringify(manifeste)
      .match(/__MSG_(\w+)__/g)
      .map((m) => m.slice(6, -2));
    for (const langue of readdirSync(path.join(racine, "extension", "_locales"))) {
      const messages = lireJson("extension", "_locales", langue, "messages.json");
      for (const cle of cles) assert.ok(messages[cle]?.message, `${langue} : ${cle}`);
      // AMO coupe le résumé à 250 caractères.
      assert.ok(messages.extDescription.message.length <= 250, `${langue} : résumé trop long`);
    }
  });
});
