#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// check-vue3d-fichiers.js — BLOQUANT (pré-commit) : les fichiers de la vue 3D (js/vue3d*.js) et leur espace partagé
// =====================================================================
// La vue 3D tient en plusieurs fichiers chargés dans l'ordre par interface.js > _chargerVue3D (VUE3D_FICHIERS) et
// partageant un espace interne (en-tête de js/vue3d.js). 🩸 Ce qui régresse sans bruit :
//   1. Un fichier sur le disque oublié dans VUE3D_FICHIERS ou dans sw.js > ASSETS_TO_CACHE : jamais chargé, ou pas de
//      3D hors ligne (elle sert sous terre).
//   2. Un nom privé (_…) ou une constante (MAJUSCULES) d'un autre fichier lu sans être tiré de l'espace partagé :
//      ReferenceError à l'EXÉCUTION seulement, sur le chemin qui l'appelle (`node -c` ne voit rien).
//   3. Un nom tiré de l'espace partagé que personne n'y dépose (undefined), ou déposé par deux fichiers.
//   4. Une variable d'état partagée (V.partagerEtat) réécrite par `nom = …` : seule la copie du fichier change ;
//      l'écriture passe par V.poserEtat.
//   5. window.KtaVue3D posé ailleurs que dans le dernier fichier, ou espace interne laissé sur window.
// Lecture textuelle (chaînes, commentaires et regex retirés) : un nom local qui en masque un d'un autre fichier
// passe pour importé ; mieux vaut rater un cas que d'en inventer. Doc : docs/architecture/tracking.md § Vue 3D.
// =====================================================================
"use strict";

const fs = require("fs");
const path = require("path");

let ko = 0;
const t = (n, c, detail) => {
  console.log((c ? "✅" : "❌") + " " + n + (c || detail === undefined ? "" : " → " + detail));
  if (!c) ko++;
};
const lire = (f) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");

// Retire chaînes, gabarits, commentaires et regex littérales (une citation n'est pas un usage), lignes gardées.
function nettoyer(src) {
  const blanc = (s) => s.replace(/[^\n]/g, " ");
  return src
    .replace(/\/\*[\s\S]*?\*\//g, blanc)
    .replace(/\/\/[^\n]*/g, blanc)
    .replace(/"(?:[^"\\\n]|\\.)*"/g, blanc)
    .replace(/'(?:[^'\\\n]|\\.)*'/g, blanc)
    .replace(/`(?:[^`\\]|\\.)*`/g, blanc)
    .replace(/([(,=:]\s*)\/(?![*/])(?:[^/\\\n]|\\.)+\/[gimsuy]*/g, (s, avant) => avant + blanc(s.slice(avant.length)));
}

// 1) Liste de chargement, disque, précache.
const iface = lire("js/interface.js");
const mListe = /const VUE3D_FICHIERS = \[([^\]]*)\]/.exec(iface);
t("interface.js : VUE3D_FICHIERS trouvé (🏷️ ancre:vue3d-fichiers)", !!mListe && iface.includes("🏷️ ancre:vue3d-fichiers"));
if (!mListe) process.exit(1);
const liste = Array.from(mListe[1].matchAll(/"js\/([A-Za-z0-9]+\.js)"/g), (m) => m[1]);
const disque = fs.readdirSync("js").filter((n) => /^vue3d[A-Za-z0-9]*\.js$/.test(n)).sort();
t("VUE3D_FICHIERS = les js/vue3d*.js du disque", liste.slice().sort().join() === disque.join(),
  "liste " + liste.join(", ") + " / disque " + disque.join(", "));
t("ordre : vue3d.js en premier (crée l'espace), vue3dApi.js en dernier (lie, pose KtaVue3D)",
  liste[0] === "vue3d.js" && liste[liste.length - 1] === "vue3dApi.js", liste.join(", "));
const sw = lire("sw.js");
const absentsSw = liste.filter((n) => !sw.includes("\"./js/" + n + "\""));
t("sw.js > ASSETS_TO_CACHE précache chaque fichier (3D hors ligne)", absentsSw.length === 0, absentsSw.join(", "));

// 2) Noms déclarés au premier niveau de chaque IIFE (2 espaces), tirés de l'espace, déposés.
const fichiers = liste.map((n) => {
  const src = lire(path.join("js", n));
  const net = nettoyer(src);
  const declares = new Set();
  for (const m of net.matchAll(/^ {2}(?:async )?function\*? ([A-Za-z_$][\w$]*)/gm)) declares.add(m[1]);
  for (const m of net.matchAll(/^ {2}(?:const|let) ([A-Za-z_$][\w$]*)/gm)) declares.add(m[1]);
  const tires = new Set();
  // const { a, b } = V;   let a, b;  (liés par V.aLier)
  for (const m of net.matchAll(/^ {2}const \{([^}]*)\} = V;/gm)) m[1].split(",").forEach((x) => x.trim() && tires.add(x.trim()));
  for (const m of net.matchAll(/^ {2}let ([A-Za-z_$][\w$]*(?:,\s*[A-Za-z_$][\w$]*)+);/gm)) {
    m[1].split(",").forEach((x) => tires.add(x.trim()));
  }
  for (const m of net.matchAll(/^ {2}let (\w+) = V\.\1;/gm)) tires.add(m[1]);
  const deposes = new Set();
  for (const m of net.matchAll(/^ {2}Object\.assign\(V, \{([^}]*)\}\);/gm)) m[1].split(",").forEach((x) => x.trim() && deposes.add(x.trim()));
  const partages = new Set(Array.from(net.matchAll(/V\.partagerEtat\(\s*(\w+)/g), (m) => m[1]));
  // partagerEtat("nom", …) : la chaîne est blanchie par nettoyer, relue dans le source.
  for (const m of src.matchAll(/V\.partagerEtat\("(\w+)"/g)) partages.add(m[1]);
  return { n, src, net, declares, tires, deposes, partages };
});

const proprio = new Map();   // nom déposé → fichier
const doublons = [];
fichiers.forEach((f) => {
  f.deposes.forEach((x) => { if (proprio.has(x)) doublons.push(x); proprio.set(x, f.n); });
  f.partages.forEach((x) => { if (proprio.has(x)) doublons.push(x); proprio.set(x, f.n); });
});
t("chaque nom n'est déposé dans l'espace que par un fichier", doublons.length === 0, doublons.join(", "));
const orphelins = [];
fichiers.forEach((f) => f.tires.forEach((x) => { if (!proprio.has(x)) orphelins.push(f.n + " : " + x); }));
t("chaque nom tiré de l'espace y est déposé par un fichier", orphelins.length === 0, orphelins.join(" ; "));
const nonDeclares = [];
fichiers.forEach((f) => f.deposes.forEach((x) => { if (!f.declares.has(x)) nonDeclares.push(f.n + " : " + x); }));
t("chaque nom déposé est déclaré dans son fichier", nonDeclares.length === 0, nonDeclares.join(" ; "));

// Nom privé (_…) ou constante d'un autre fichier, lu sans être tiré.
const candidat = (x) => /^_[A-Za-z0-9]/.test(x) || /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/.test(x);
const manquants = [];
fichiers.forEach((f) => {
  const ailleurs = new Map();
  fichiers.forEach((g) => { if (g !== f) g.declares.forEach((x) => { if (candidat(x)) ailleurs.set(x, g.n); }); });
  const vus = new Set();
  for (const m of f.net.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)(?![\w$])/g)) {
    const x = m[1];
    if (vus.has(x) || !ailleurs.has(x) || f.declares.has(x) || f.tires.has(x)) continue;
    // Clé d'objet (`{ _x: 1 }`) ou nom de paramètre : pas une lecture du nom de l'autre fichier.
    const apres = f.net.slice(m.index + x.length, m.index + x.length + 3);
    if (/^\s*:(?!:)/.test(apres) && !/\?\s*$/.test(f.net.slice(Math.max(0, m.index - 40), m.index))) continue;
    vus.add(x);
    manquants.push(f.n + " : " + x + " (de " + ailleurs.get(x) + ")");
  }
});
t("aucun nom privé ou constante d'un autre fichier lu sans être tiré de l'espace", manquants.length === 0,
  manquants.slice(0, 20).join(" ; "));

// 3) Variables d'état partagées : écrites par V.poserEtat seulement.
const etat = new Set();
fichiers.forEach((f) => f.partages.forEach((x) => etat.add(x)));
const ecritures = [];
fichiers.forEach((f) => {
  etat.forEach((x) => {
    const re = new RegExp("(?<![\\w$.])" + x.replace(/\$/g, "\\$") + "\\s*(?:[-+*/]?=(?!=)|\\+\\+|--)|(?:\\+\\+|--)" +
      x.replace(/\$/g, "\\$") + "(?![\\w$])", "g");
    for (const m of f.net.matchAll(re)) {
      const ligne = f.net.slice(0, m.index).split("\n").length;
      const texte = f.src.split("\n")[ligne - 1];
      if (new RegExp("^ {2}let " + x + " = ").test(texte)) continue;   // déclaration (copie locale ou d'origine)
      if (/V\.(?:suivreEtat|partagerEtat)\(/.test(texte)) continue;   // copie locale tenue à jour par V.poserEtat
      ecritures.push(f.n + ":" + ligne + " " + x);
    }
  });
});
t("variables d'état partagées (" + Array.from(etat).join(", ") + ") écrites par V.poserEtat seulement",
  ecritures.length === 0, ecritures.join(" ; "));

// 4) Le dernier fichier pose KtaVue3D après la liaison et retire l'espace de window ; aucun autre ne le pose.
const poseurs = fichiers.filter((f) => /window\.KtaVue3D\s*=(?!=)/.test(f.net)).map((f) => f.n);
t("window.KtaVue3D posé par vue3dApi.js seul", poseurs.join() === "vue3dApi.js", poseurs.join(", "));
const api = fichiers[fichiers.length - 1].net;
const iLier = api.indexOf("V.aLier.forEach"), iSuppr = api.indexOf("delete window.KtaVue3DInterne"),
  iPose = api.search(/window\.KtaVue3D\s*=(?!=)/);
t("vue3dApi.js : liaison, puis espace retiré de window, puis KtaVue3D", iLier > 0 && iSuppr > iLier && iPose > iSuppr);
t("vue3d.js crée l'espace interne", /const V = window\.KtaVue3DInterne = \{/.test(fichiers[0].net));
const autres = fichiers.slice(1).filter((f) => !/^ {2}const V = window\.KtaVue3DInterne;$/m.test(f.net)).map((f) => f.n);
t("les autres fichiers lisent l'espace créé par vue3d.js", autres.length === 0, autres.join(", "));

if (ko) { console.log("\n❌ [check-vue3d-fichiers] " + ko + " problème(s)"); process.exit(1); }
console.log("\n🎉 [check-vue3d-fichiers] " + liste.length + " fichiers de la vue 3D : liste, précache et espace partagé d'accord");
