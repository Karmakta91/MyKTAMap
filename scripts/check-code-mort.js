#!/usr/bin/env node
/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */
/* eslint-disable no-console */
// =====================================================================
// check-code-mort.js — BLOQUANT (pré-commit, CI) : ce que plus rien n'utilise dans l'app
// =====================================================================
// Quatre familles : globale `window.x` jamais relue · fonction déclarée jamais citée · classe `kta-` de css/ absente
// du code · clé de lang/fr.json absente du code. Un nom ASSEMBLÉ (`"kta-wiz-" + etat`, `t("aide.sec." + id)`) compte
// comme utilisé si son début est écrit dans le code et si sa suite y existe quelque part.
// Usages lus : js/, index.html, sw.js, addons/, scripts/ (prises de test) et les deux contrats des extensions
// (docs/architecture/community-server-line.md, addons.md) : une prise que seule une extension appelle s'y écrit.
// 🩸 Un suspect n'est pas une preuve : chercher le nom, et ce qui le fabrique, avant de supprimer.
// ⚠️ Mieux vaut rater un cas que crier à tort : un nom banal (`ouvrir`) cité ailleurs passe pour vivant.
// Suspect gardé exprès : EXCEPTIONS, avec sa raison ; une exception qui ne sert plus est signalée.
// Usage : node scripts/check-code-mort.js [--liste]   (--liste : ne bloque pas)
// =====================================================================
"use strict";
const fs = require("fs");
const path = require("path");

const EXCEPTIONS = {
  // nom, ou début de nom suivi de « * » : "raison"
  // docs/DECISIONS_FERMEES.md § Gardé exprès (décision produit) :
  "_proHashShort": "gardé exprès",
  "_proSourceLabel": "gardé exprès",
  "kta-profile-pro-*": "habillage de ces deux fonctions",
  "__ktaStyleCanon": "diagnostic en console",
  "PERF_MODE_SIZE_BYTES": "alias",
  "__MKTM_PRO_LICENSE__": "contrat d'en-tête, lu par une extension",
  "kta-equipe-*": "classes neutres posées par une extension",
  "soussol.nature.cavite-anthropique": "la nature vient du service de données",
  "ui.zone.masseSol": "checkup-masse-sol.js vérifie que ce libellé a quitté le groupe Zones",
};

const RACINE = path.join(__dirname, "..");
const lire = (f) => fs.readFileSync(path.join(RACINE, f), "utf8");
function lister(dossier, re) {
  if (!fs.existsSync(path.join(RACINE, dossier))) return [];
  return fs.readdirSync(path.join(RACINE, dossier), { withFileTypes: true }).flatMap((e) => {
    const f = dossier + "/" + e.name;
    if (e.isDirectory()) return e.name === "node_modules" ? [] : lister(f, re);
    return re.test(e.name) ? [f] : [];
  });
}

// ── Source JS sans ses commentaires (chaînes, gabarits et regex gardés) ──────────
function sansCommentaires(src) {
  const out = [];
  let i = 0, dernier = "", mot = "";
  const n = src.length, gabarits = [];
  const regexPossible = () => !dernier || /[(,=:[!&|?{};+\-*%<>~^]/.test(dernier) ||
    /^(return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await)$/.test(mot);
  const prendre = (j) => { out.push(src.slice(i, j)); i = j; };
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === "/" && d === "*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? n : e + 2; out.push(" "); continue; }
    if (c === "/" && d === "/") { const e = src.indexOf("\n", i); i = e < 0 ? n : e; continue; }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== "\n") j += src[j] === "\\" ? 2 : 1;
      prendre(j + 1); dernier = c; mot = ""; continue;
    }
    if (c === "`" || (c === "}" && gabarits[gabarits.length - 1] === 0)) {
      if (c === "}") gabarits.pop();
      let j = i + 1;
      while (j < n && src[j] !== "`" && !(src[j] === "$" && src[j + 1] === "{")) j += src[j] === "\\" ? 2 : 1;
      if (src[j] === "$") { gabarits.push(0); prendre(j + 2); dernier = "{"; } else { prendre(j + 1); dernier = "`"; }
      mot = ""; continue;
    }
    if (gabarits.length && c === "{") gabarits[gabarits.length - 1]++;
    if (gabarits.length && c === "}") gabarits[gabarits.length - 1]--;
    if (c === "/" && regexPossible()) {
      let j = i + 1, classe = false;
      while (j < n && src[j] !== "\n" && (classe || src[j] !== "/")) {
        if (src[j] === "[") classe = true; else if (src[j] === "]") classe = false;
        j += src[j] === "\\" ? 2 : 1;
      }
      prendre(j + 1); dernier = ")"; mot = ""; continue;
    }
    const m = /^[\w$]+/.exec(src.slice(i, i + 80));
    if (m) { mot = m[0]; dernier = "a"; prendre(i + mot.length); continue; }
    if (!/\s/.test(c)) { dernier = c; mot = ""; }
    prendre(i + 1);
  }
  return out.join("");
}

const MOI = path.basename(__filename);
const js = lister("js", /\.js$/);
const code = new Map(js.concat("sw.js", lister("addons", /\.js$/)).map((f) => [f, sansCommentaires(lire(f))]));
const app = [...code.values()].concat(lire("index.html").replace(/<!--[\s\S]*?-->/g, ""),
  lister("addons", /\.(html|json)$/).map(lire)).join("\n");
const contrats = ["docs/architecture/community-server-line.md", "docs/architecture/addons.md"].map(lire).join("\n");
const tests = lister("scripts", /\.js$/).filter((f) => path.basename(f) !== MOI).map((f) => sansCommentaires(lire(f))).join("\n");

const compter = (t) => {
  const n = new Map();
  for (const m of t.matchAll(/[A-Za-z_$][\w$]*/g)) n.set(m[0], (n.get(m[0]) || 0) + 1);
  return n;
};
const nApp = compter(app), nDehors = compter(contrats + "\n" + tests);
const suspects = [];
const signaler = (famille, nom, ou) => suspects.push({ famille: famille, nom: nom, ou: ou || "" });

// ── Globales et fonctions : citations moins les définitions ──────────
const poses = new Map(), decl = new Map();
const plus = (m, k, f) => { const e = m.get(k) || { n: 0, f: f }; e.n++; m.set(k, e); };
for (const f of js) {
  const s = code.get(f);
  // `window.x = x;` : deux citations, aucune lecture.
  for (const m of s.matchAll(/window\.([A-Za-z_$][\w$]*)\s*=(?!=)\s*([A-Za-z_$][\w$]*)?(?=\s*;)?/g)) {
    plus(poses, m[1], f);
    if (m[2] === m[1]) plus(poses, m[1], f);
  }
  // Déclaration seulement : une expression nommée (`x = function y() {`, `(function y() {`) sert là où elle est écrite.
  for (const m of s.matchAll(/^[ \t]*(?:async )?function ?\*? ?([A-Za-z_$][\w$]*) ?\(/gm)) plus(decl, m[1], f);
}
const relue = (nom) => (nApp.get(nom) || 0) - (poses.get(nom) || { n: 0 }).n - (decl.get(nom) || { n: 0 }).n > 0;
for (const [nom, e] of poses) if (!relue(nom) && !nDehors.has(nom)) signaler("globale", nom, e.f);
for (const [nom, e] of decl) if (!poses.has(nom) && !relue(nom) && !nDehors.has(nom)) signaler("fonction", nom, e.f);

// ── Noms assemblés : `"debut" + x`, `debut${x}` ; la suite doit exister en toutes lettres ──────────
const debuts = new Set();
for (const m of app.matchAll(/([\w.-]{1,80}[.\-_])["'`]/g)) debuts.add(m[1]);
for (const m of app.matchAll(/(?<![\w.-])([\w.-]{2,60})(?:\$\{|["'] ?\+)/g)) debuts.add(m[1]);
const mots = new Set(app.match(/[\w$]+(?:-+[\w$]+)*/g));
const bouts = new Set();   // bouts écrits entre guillemets : "Aide", ".titre", "Mono"
for (const m of app.matchAll(/["'`]([\w.-]{1,80})["'`]/g)) bouts.add(m[1]);
// La suite se découpe en bouts écrits, mots du code et nombres.
function decoupable(s) {
  if (!s) return true;
  for (let j = s.length; j > 0; j--) {
    const t = s.slice(0, j);
    if ((bouts.has(t) || /^\d+$/.test(t) || (j > 2 && mots.has(t))) && decoupable(s.slice(j))) return true;
  }
  return false;
}
function assemble(nom, min) {
  for (let i = nom.length - 1; i >= min; i--) {
    const debut = nom.slice(0, i);
    const passe = bouts.has(debut) && /[.-]/.test(debut) && /[._-]/.test(nom[i]);   // clé passée à une fonction qui la complète
    if ((debuts.has(debut) || passe) && decoupable(nom.slice(i))) return true;
  }
  return false;
}

const citees = new Set(app.match(/kta-[\w-]+/g));
const classes = new Map();
for (const f of lister("css", /\.css$/)) {
  for (const m of lire(f).replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/\.(kta-[\w-]+)/g)) if (!classes.has(m[1])) classes.set(m[1], f);
}
// Du HTML vit aussi dans les dictionnaires et les guides.
const docsRendues = lister("docs/applications", /\.(md|html)$/).concat(lister("lang", /\.json$/)).map(lire).join("\n");
for (const [c, f] of classes) {
  if (!citees.has(c) && !assemble(c, 5) && !docsRendues.includes(c)) signaler("classe", c, f);
}

const cles = [];
(function descendre(o, p) {
  Object.keys(o).forEach((k) => {
    if (o[k] && typeof o[k] === "object") descendre(o[k], p + k + "."); else cles.push(p + k);
  });
})(JSON.parse(lire("lang/fr.json")), "");
const pointes = new Set(app.match(/[\w-]+(?:\.[\w-]+)+/g));
cles.forEach((k) => {
  if (/^_/.test(k) || pointes.has(k) || assemble(k, 3)) return;
  signaler("cle", k, "lang/");
});

// ── Verdict ──────────
const liste = process.argv.includes("--liste");
const couvre = (cle, nom) => cle.endsWith("*") ? nom.startsWith(cle.slice(0, -1)) : cle === nom;
const excuses = Object.keys(EXCEPTIONS);
const reste = suspects.filter((s) => !excuses.some((k) => couvre(k, s.nom)));
const perimees = excuses.filter((k) => !suspects.some((s) => couvre(k, s.nom)));
const LIB = { globale: "globale jamais relue", fonction: "fonction jamais appelée", classe: "classe CSS absente du code",
  cle: "clé de texte absente du code" };
Object.keys(LIB).forEach((fam) => {
  const l = reste.filter((s) => s.famille === fam);
  if (!l.length) return;
  console.error("❌ [check-code-mort] " + LIB[fam] + " : " + l.length);
  l.forEach((s) => console.error("   • " + s.nom + "  (" + s.ou + ")"));
});
if (perimees.length) console.error("❌ [check-code-mort] exceptions qui ne servent plus, à retirer : " + perimees.join(", "));
if (reste.length || perimees.length) {
  console.error("   Supprimer ce qui est mort (clé : les trois dictionnaires), ou l'écrire dans EXCEPTIONS avec sa raison.");
  process.exit(liste ? 0 : 1);
}
console.log("✅ [check-code-mort] rien de mort : " + poses.size + " globales, " + decl.size + " fonctions, " + classes.size +
  " classes, " + cles.length + " textes (" + excuses.length + " exception(s))");
