#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// check-fenetres-main.js — garde-fou pré-commit BLOQUANT (rejoué en CI), à CLIQUET
// =====================================================================
// Une fenêtre se construit par window.ktaFenetre (js/ktaFenetre.js) : fond, en-tête, croix en haut à droite,
// Échap, z-index et cycle de vie au même endroit. Une fenêtre fabriquée à la main recopie l'en-tête et oublie un
// morceau (Échap absent, écouteur jamais retiré, croix mal placée par une classe recopiée qui n'existe pas).
// Compte, hors commentaires, dans js/*.js (sauf ktaFenetre.js), index.html et addons/**, chaque overlay
// `kta-readme-modal-overlay` POSÉ en classe (className =, class="…", classList.add, setAttribute("class")) ; un
// sélecteur (".kta-readme-modal-overlay"), un test (classList.contains, ===) ou une regex ne comptent pas.
// Refuse toute HAUSSE, et une BAISSE non reportée dans PLAFOND (même commit) : le compte ne peut que baisser.
// Vérifie aussi que ktaFenetre.js expose window.ktaFenetre et qu'index.html le charge avant utils.js (son Échap en
// capture doit passer avant celui de ktaConfirm).
// Diagnostic : --liste affiche chaque occurrence.
// =====================================================================
"use strict";

const fs = require("fs");
const path = require("path");

const PLAFOND = 141;

function sansCommentaires(src) {
  // 🩸 `accept="image/*"` dans un gabarit HTML ouvre un faux commentaire jusqu'au `*/` suivant : un vrai commentaire
  // bloc ne suit jamais une lettre, un chiffre, un guillemet ni `/`.
  return src.replace(/(?<![\w"'`/])\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " "))
    .split(/\r?\n/).map((l) => {
      if (/^\s*\/\//.test(l)) return "";
      const i = l.search(/\s\/\/(?!\/)/);
      if (i >= 0) {
        const avant = l.slice(0, i);
        const pair = (c) => ((avant.match(new RegExp("\\" + c, "g")) || []).length % 2) === 0;
        if (pair('"') && pair("'") && pair("`")) return avant;
      }
      return l;
    }).join("\n");
}

// Le jeton seul (pas `.kta-readme-modal-overlay`, pas `kta-readme-modal-overlay-x`), dans une pose de classe.
const JETON = "(?<![.\\w-])kta-readme-modal-overlay(?![\\w-])";
const MOTIFS = [
  new RegExp("\\bclassName\\s*\\+?=(?!=)[^;\\n]*?" + JETON, "g"),
  new RegExp("\\bclass\\s*=\\s*\\\\?[\"'][^\"'\\n]*?" + JETON, "g"),
  new RegExp("\\bclassList\\s*\\.\\s*(?:add|toggle|replace)\\s*\\([^)\\n]*?" + JETON, "g"),
  new RegExp("\\bsetAttribute\\s*\\(\\s*[\"']class[\"']\\s*,[^)\\n]*?" + JETON, "g")
];
// Texte privé de ses commentaires → numéros de ligne (0-based) des overlays posés.
function occurrences(texte) {
  const vues = new Set();
  for (const re of MOTIFS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(texte))) vues.add(m.index + m[0].lastIndexOf("kta-readme-modal-overlay"));
  }
  return [...vues].sort((a, b) => a - b).map((i) => texte.slice(0, i).split("\n").length - 1);
}

// Auto-test du motif (chaque passage) : un motif qui ne voit plus une forme connue = garde-fou à vide.
const DOIT_VOIR = [
  'el.className = "kta-readme-modal-overlay";',
  "ov.className = 'kta-readme-modal-overlay kta-x';",
  'm.className = "kta-readme-modal-overlay " + extra;',
  "'<div class=\"kta-readme-modal-overlay\" id=\"x\">'",
  '<div id="a" class="kta-x kta-readme-modal-overlay">',
  'el.classList.add("kta-x", "kta-readme-modal-overlay")',
  'el.setAttribute("class", "kta-readme-modal-overlay")'
];
const NE_DOIT_PAS_VOIR = [
  'document.querySelector(".kta-readme-modal-overlay")',
  'el.closest(".kta-readme-modal-overlay, [aria-modal]")',
  'el.classList.contains("kta-readme-modal-overlay")',
  'if (el.className === "kta-readme-modal-overlay") {}',
  "const RX = /(?:kta-readme-modal-overlay)/;",
  'el.className = "kta-readme-modal-overlay-x";',
  "// el.className = \"kta-readme-modal-overlay\";",
  'window.ktaFenetre({ titre: "x" })'
];
const ratesVoir = DOIT_VOIR.filter((c) => occurrences(sansCommentaires(c)).length !== 1);
const ratesPas = NE_DOIT_PAS_VOIR.filter((c) => occurrences(sansCommentaires(c)).length !== 0);
if (ratesVoir.length || ratesPas.length) {
  console.log("❌ check-fenetres-main : le motif a régressé" +
    (ratesVoir.length ? "\n     ne voit plus : " + ratesVoir.map((c) => JSON.stringify(c)).join(" · ") : "") +
    (ratesPas.length ? "\n     voit à tort : " + ratesPas.map((c) => JSON.stringify(c)).join(" · ") : ""));
  process.exit(1);
}

// Le constructeur existe et se charge avant utils.js.
const lire = (f) => fs.readFileSync(f, "utf8");
const index = lire("index.html");
const iFen = index.indexOf('src="js/ktaFenetre.js"');
const iUtils = index.indexOf('src="js/utils.js"');
if (!/window\.ktaFenetre\s*=/.test(lire("js/ktaFenetre.js")) || iFen < 0 || iUtils < 0 || iFen > iUtils) {
  console.log("❌ fenêtres : js/ktaFenetre.js doit exposer window.ktaFenetre et index.html le charger avant js/utils.js");
  process.exit(1);
}

// Add-ons (addons/<nom>/**) : mêmes règles que js/ (docs/architecture/addons.md).
const jsAddons = (d = "addons") => (!fs.existsSync(d) ? [] : fs.readdirSync(d, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? jsAddons(d + "/" + e.name) : e.name.endsWith(".js") ? [d + "/" + e.name] : [])));
const fichiers = fs.readdirSync("js").filter((f) => f.endsWith(".js") && f !== "ktaFenetre.js")
  .map((f) => path.join("js", f)).concat(["index.html"], jsAddons());

const liste = process.argv.indexOf("--liste") >= 0;
let total = 0;
const parFichier = [];
for (const f of fichiers) {
  const brutes = lire(f).split(/\r?\n/);
  const lignes = occurrences(sansCommentaires(lire(f)));
  lignes.forEach((l) => { if (liste) console.log(f + ":" + (l + 1) + "  " + brutes[l].trim().slice(0, 110)); });
  if (lignes.length) { parFichier.push([lignes.length, f.replace(/\\/g, "/")]); total += lignes.length; }
}
parFichier.sort((a, b) => b[0] - a[0]);
if (liste) process.exit(0);

const detail = parFichier.slice(0, 10).map(([n, f]) => n + " " + f).join(" · ");
if (total > PLAFOND) {
  console.log("❌ fenêtres faites à la main : " + total + " > plafond " + PLAFOND + " — une fenêtre se construit par " +
    "window.ktaFenetre({ titre, icone, corps, … }) (js/ktaFenetre.js, docs/architecture/ui.md § Fenêtres)\n     " +
    detail);
  process.exit(1);
}
if (total < PLAFOND) {
  console.log("❌ fenêtres faites à la main : " + total + " < plafond " + PLAFOND + " — bravo ; abaisse PLAFOND à " +
    total + " dans scripts/check-fenetres-main.js (cliquet)");
  process.exit(1);
}
console.log("✅ fenêtres faites à la main : " + total + " (plafond " + PLAFOND + ", ne peut que baisser ; une " +
  "nouvelle fenêtre = window.ktaFenetre)\n     " + detail);
