#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// check-css-syntaxe.js — garde-fou pré-commit BLOQUANT (rejoué en CI)
// =====================================================================
// 🩸 Un commentaire CSS mal fermé ne lève aucune erreur : le navigateur jette le texte resté dehors AVEC la règle
// qui le suit, dans les deux thèmes, sans rien écrire en console. Une surcharge plus bas peut masquer la perte.
// Refuse, dans css/*.css et addons/*/css/*.css : un « */ » sans ouverture, un « /* » jamais refermé, un « /* » dans
// un commentaire (fermeture oubliée : la règle entre les deux est avalée), des accolades qui ne se répondent pas.
// Les chaînes entre guillemets sont ignorées. Lit l'arbre entier : rien à brancher dans ci-commits.sh.
// =====================================================================
"use strict";

const fs = require("fs");
const path = require("path");

// Rend [[ligne, défaut], …] pour une feuille.
function defauts(css) {
  const R = [], ouvertes = [];
  let ligne = 1, i = 0;
  const avance = function (fin) { for (; i < fin; i++) if (css[i] === "\n") ligne++; };
  while (i < css.length) {
    const deux = css.substr(i, 2), c = css[i];
    if (deux === "/*") {
      const fin = css.indexOf("*/", i + 2);
      if (fin < 0) { R.push([ligne, "commentaire jamais refermé"]); break; }
      const dedans = css.indexOf("/*", i + 2);
      if (dedans >= 0 && dedans < fin) R.push([ligne, "« /* » dans un commentaire : fermeture oubliée ?"]);
      avance(fin + 2);
    } else if (deux === "*/") {
      R.push([ligne, "« */ » sans ouverture : la règle qui suit est perdue"]); avance(i + 2);
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < css.length && css[j] !== c && css[j] !== "\n") j += css[j] === "\\" ? 2 : 1;
      avance(j + 1);
    } else {
      if (c === "{") ouvertes.push(ligne);
      else if (c === "}" && !ouvertes.length) R.push([ligne, "« } » en trop"]);
      else if (c === "}") ouvertes.pop();
      avance(i + 1);
    }
  }
  ouvertes.forEach(function (l) { R.push([l, "« { » jamais refermée"]); });
  return R;
}

// Auto-test : un contrôle qui ne voit plus une forme connue = garde-fou à vide.
const DOIT_VOIR = ["/* a */\n b */ .x { }", "/* a \n.x { }", "/* a\n.x { }\n/* b */", ".x { color: red;", ".x { } }"];
const NE_DOIT_PAS_VOIR = ["/* a */ .x { content: \"/* { \"; }", "@media (x) { .x { } }", "/* « { » et http://x */"];
const rates = DOIT_VOIR.filter((c) => !defauts(c).length).concat(NE_DOIT_PAS_VOIR.filter((c) => defauts(c).length));
if (rates.length) {
  console.log("❌ check-css-syntaxe : le contrôle a régressé sur " + rates.map((c) => JSON.stringify(c)).join(" · "));
  process.exit(1);
}

const racine = path.resolve(__dirname, "..");
const feuilles = function (dossier) {
  const d = path.join(racine, dossier);
  return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith(".css")).map((f) => dossier + "/" + f) : [];
};
const addons = fs.existsSync(path.join(racine, "addons")) ? fs.readdirSync(path.join(racine, "addons")) : [];
const fichiers = addons.reduce((l, a) => l.concat(feuilles("addons/" + a + "/css")), feuilles("css"));
const erreurs = [];
fichiers.forEach(function (f) {
  defauts(fs.readFileSync(path.join(racine, f), "utf8")).forEach(([l, quoi]) => erreurs.push(f + ":" + l + " " + quoi));
});
if (erreurs.length) { console.log("❌ syntaxe CSS : " + erreurs.join("\n❌ syntaxe CSS : ")); process.exit(1); }
console.log("✅ syntaxe CSS : commentaires et accolades refermés dans " + fichiers.length + " feuilles");
