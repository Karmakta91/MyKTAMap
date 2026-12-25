#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// check-theme-clair.js — garde-fou pré-commit BLOQUANT (rejoué en CI), à CLIQUET
// =====================================================================
// Le thème clair suit les jetons `--kta-*` que redéfinit `html.kta-theme-light` (tête de css/style.css) : une règle
// de base écrite en jetons n'a besoin d'aucune surcharge claire. Chaque surcharge `.kta-theme-light X` est une
// règle de plus à tenir dans les deux thèmes, souvent en `!important` (docs/architecture/ui.md §53.3).
// Compte, hors commentaires, les sélecteurs `.kta-theme-light` de css/*.css et ceux des feuilles `<style>` posées
// par js/*.js (`html.kta-theme-light …`, `body.kta-theme-light …`) ; un test `classList.contains("kta-theme-light")`
// ne compte pas. Refuse toute HAUSSE, et une BAISSE non reportée dans PLAFOND_* (même commit) : le compte ne peut
// que baisser. Une couleur claire nouvelle passe par un jeton, pas par une surcharge.
// Lit l'arbre entier (pas l'index) : rien à brancher dans ci-commits.sh. Diagnostic : --liste (compte par fichier).
// =====================================================================
"use strict";

const fs = require("fs");
const path = require("path");

const PLAFOND_CSS = 936;
const PLAFOND_JS = 20;

const sansCommentairesCss = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "");
// Dans un fichier JS, seul un sélecteur compte : préfixe html./body. suivi d'un espace, d'une classe, d'un id,
// d'une pseudo-classe ou d'un attribut.
const SEL_JS = /\b(?:html|body)\.kta-theme-light(?=[\s.#:[,>{])/g;

// Auto-test du motif JS : un motif qui ne voit plus une forme connue = garde-fou à vide.
const DOIT_VOIR = ["html.kta-theme-light .x { }", "body.kta-theme-light .x,", "html.kta-theme-light.kta-y .x"];
const NE_DOIT_PAS_VOIR = ['document.body.classList.contains("kta-theme-light")', '"kta-theme-light"',
  "// html.kta-theme-light"];
const compteJs = (src) => (src.replace(/^\s*\/\/.*$/gm, "").match(SEL_JS) || []).length;
const rates = DOIT_VOIR.filter((c) => compteJs(c) !== 1).concat(NE_DOIT_PAS_VOIR.filter((c) => compteJs(c) !== 0));
if (rates.length) {
  console.log("❌ check-theme-clair : le motif a régressé sur " + rates.map((c) => JSON.stringify(c)).join(" · "));
  process.exit(1);
}

const racine = path.resolve(__dirname, "..");
const lire = (f) => fs.readFileSync(path.join(racine, f), "utf8");
const parFichier = [];
let totalCss = 0;
for (const f of fs.readdirSync(path.join(racine, "css")).filter((x) => x.endsWith(".css")).sort()) {
  const n = (sansCommentairesCss(lire("css/" + f)).match(/\.kta-theme-light\b/g) || []).length;
  if (n) { parFichier.push([n, "css/" + f]); totalCss += n; }
}
let totalJs = 0;
for (const f of fs.readdirSync(path.join(racine, "js")).filter((x) => x.endsWith(".js")).sort()) {
  const n = compteJs(lire("js/" + f));
  if (n) { parFichier.push([n, "js/" + f]); totalJs += n; }
}
parFichier.sort((a, b) => b[0] - a[0]);
const detail = parFichier.map(([n, f]) => n + " " + f).join(" · ");
if (process.argv.indexOf("--liste") >= 0) { console.log(detail); process.exit(0); }

const erreurs = [];
const comptes = [["css/", totalCss, PLAFOND_CSS, "PLAFOND_CSS"], ["js/", totalJs, PLAFOND_JS, "PLAFOND_JS"]];
comptes.forEach(([ou, n, p, nom]) => {
  if (n > p) {
    erreurs.push("surcharges claires dans " + ou + " : " + n + " > plafond " + p + " — écrire la règle de base en " +
      "jetons var(--kta-…), que le thème clair redéfinit (docs/architecture/ui.md §53.3)");
  } else if (n < p) {
    erreurs.push("surcharges claires dans " + ou + " : " + n + " < plafond " + p + " — bravo ; abaisse " + nom +
      " à " + n + " dans scripts/check-theme-clair.js (cliquet)");
  }
});
if (erreurs.length) {
  console.log("❌ " + erreurs.join("\n❌ ") + "\n     " + detail);
  process.exit(1);
}
console.log("✅ surcharges claires : " + totalCss + " dans css/ + " + totalJs + " dans js/ (plafonds " + PLAFOND_CSS +
  " / " + PLAFOND_JS + ", ne peuvent que baisser ; une couleur claire = un jeton)\n     " + detail);
