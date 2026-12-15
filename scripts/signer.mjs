#!/usr/bin/env node
/*
 * Fait signer l'extension par Mozilla, en diffusion « non listée » : elle
 * n'apparaît pas sur addons.mozilla.org, mais le .xpi signé s'installe pour de
 * bon (Firefox la garde au redémarrage, contrairement au chargement temporaire).
 *
 * Les clés d'API d'AMO sont lues dans un fichier .env (WEB_EXT_API_KEY,
 * WEB_EXT_API_SECRET), jamais affichées ni passées en ligne de commande :
 *   node scripts/signer.mjs                      → ./.env
 *   node scripts/signer.mjs ../autre-depot/.env  → ce fichier-là
 *
 * Chaque envoi doit porter un numéro de version neuf (manifest.json).
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fichier = path.resolve(process.argv[2] ?? path.join(racine, ".env"));

if (existsSync(fichier)) process.loadEnvFile(fichier);
for (const nom of ["WEB_EXT_API_KEY", "WEB_EXT_API_SECRET"]) {
  if (!process.env[nom]) {
    console.error(`${nom} manque : ni dans l'environnement, ni dans ${fichier}.`);
    process.exit(1);
  }
}

const { version } = JSON.parse(readFileSync(path.join(racine, "extension", "manifest.json"), "utf8"));
console.log(`Envoi de la version ${version} à Mozilla pour signature (non listée)…`);

const webExt = path.join(racine, "node_modules", "web-ext", "bin", "web-ext.js");
const resultat = spawnSync(
  process.execPath,
  [
    webExt,
    "sign",
    "--channel",
    "unlisted",
    "--source-dir",
    path.join(racine, "extension"),
    "--artifacts-dir",
    path.join(racine, "web-ext-artifacts"),
  ],
  { stdio: "inherit", env: process.env },
);
process.exit(resultat.status ?? 1);
