// ESLint (configuration plate, ESLint 10). La même forme que mister-no-noise et
// mister-no-prices : le code de l'extension en scripts classiques du
// navigateur, les scripts et les tests en modules Node. Seule `PROPRES` change
// d'un dépôt à l'autre.
import globals from "globals";

/**
 * Ce que l'extension partage entre ses scripts classiques, déclaré une fois :
 * l'espace de noms commun (`GMN`), posé par le premier script chargé.
 */
const PROPRES = { GMN: "writable" };

/**
 * Les scripts qui pilotent un navigateur : le corps de leurs `addInitScript` et
 * `evaluate(() => …)` s'exécute dans la page, d'où les globales du navigateur
 * en plus de Node.
 */
const PILOTES = ["scripts/captures-amo.mjs"];

const REGLES = {
  "no-undef": "error",
  "no-unused-vars": ["error", { args: "none", caughtErrors: "none" }],
};

export default [
  { ignores: ["node_modules/", "web-ext-artifacts/", "_agent/"] },
  {
    files: ["extension/**/*.js"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "script",
      globals: { ...globals.browser, ...globals.webextensions, ...PROPRES, module: "readonly" },
    },
    rules: {
      ...REGLES,
      // Une page d'extension n'écrit jamais de HTML à partir d'une chaîne.
      "no-restricted-properties": [
        "error",
        { property: "innerHTML", message: "textContent ou les API du DOM, jamais innerHTML." },
        { property: "outerHTML", message: "textContent ou les API du DOM, jamais outerHTML." },
      ],
    },
  },
  {
    files: ["scripts/**/*.mjs", "test/**/*.{js,mjs,cjs}", "*.{js,mjs,cjs}"],
    languageOptions: { ecmaVersion: "latest", globals: globals.node },
    rules: REGLES,
  },
  {
    files: PILOTES,
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
];
