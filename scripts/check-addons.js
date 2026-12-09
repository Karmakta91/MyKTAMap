#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// check-addons.js — garde-fou pré-commit BLOQUANT (rejoué en CI) : add-ons livrés (addons/<nom>/)
// =====================================================================
// addons/index.json liste les add-ons ; chaque addons/<nom>/addon.json dit sa prise, son code, son entrée et ses
// fichiers. Le registre de l'app (js/ktaAddons.js) et le service worker lisent ces manifestes : un fichier oublié
// manque hors ligne, un dossier non listé n'existe pas pour l'app, un code que la vue 3D n'émet jamais ne lance rien.
// `utilise` (dossiers d'add-ons dont il charge des fichiers) : chaque dossier existe et est listé (donc mis en cache
// avec lui au lancement), jamais lui-même, jamais hors d'addons/, sans boucle ; une bibliothèque (`bibliotheque:
// true`) n'a ni prise, ni entrée, ni code. Vérifie aussi que sw.js ne liste plus d'add-on à la main, ne précache que
// l'index et les manifestes (fichiers mis en cache au premier lancement, dans un cache gardé aux bumps) et que les
// trois lecteurs (ici, ktaAddons.js, sw.js) gardent la même règle de chemin.
// Doc : docs/architecture/addons.md
// =====================================================================

const fs = require("fs");
const path = require("path");

let ko = 0;
const t = (n, c, info) => {
  console.log((c ? "✅" : "❌") + " " + n + (c || info === undefined ? "" : "  → " + info));
  if (!c) ko++;
};
// 🩸 Fins de ligne ramenées à LF : un checkout Windows (autocrlf) rend sw.js en CRLF, et la fin de fonction
// cherchée plus bas (saut de ligne, accolade, saut de ligne) ne serait plus trouvée.
const lire = (f) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");

const RX_NOM = /^[a-z0-9-]{1,32}$/;
const RX_FICHIER = /^(js|css|img)\/[A-Za-z0-9_-]+(\.[A-Za-z0-9]+)+$/;
const RX_CODE = /^[a-z0-9]{1,16}$/;
const PRISES = ["vue3d"];
const LANGUES = ["fr", "en", "es"];

// Même règle de chemin chez les deux lecteurs servis (un écart = un fichier chargé mais non précaché, ou l'inverse).
const REGISTRE = lire("js/ktaAddons.js"), SW = lire("sw.js");
t("js/ktaAddons.js : règle de chemin identique au garde-fou",
  REGISTRE.includes("const RX_FICHIER = " + RX_FICHIER.toString() + ";"));
t("sw.js : fichiers d'add-ons lus avec la même règle de chemin",
  SW.includes("async function _assetsAddons()") && SW.includes(RX_FICHIER.toString() + ".test(f)"));
// Précache : index et manifestes seuls ; les fichiers entrent au premier lancement dans ADDONS_CACHE, que l'activation
// garde (un bump ne refait pas télécharger un jeu déjà lancé).
const corps = (nom) => {
  const i = SW.indexOf(nom);
  return i < 0 ? "" : SW.slice(i, SW.indexOf("\n}\n", i));
};
const assets = corps("async function _assetsAddons()");
t("sw.js : _assetsAddons ne rend que addons/index.json et les addon.json (aucun fichier d'add-on précaché)",
  !!assets && !/fichiers/.test(assets) && /addon\.json/.test(assets), assets.slice(0, 200));
t("sw.js : cache des add-ons lancés (ADDONS_CACHE) gardé par l'activation",
  /const ADDONS_CACHE = "myktamap-addons";/.test(SW) && /key !== ADDONS_CACHE/.test(SW));
t("sw.js : fichiers mis en cache au lancement (ADDON_PREPARER) et servis depuis leur cache",
  SW.includes('data.type === "ADDON_PREPARER"') && SW.includes("async function _preparerAddon(") &&
  SW.includes("_servirFichierAddon(event.request)"));
t("js/ktaAddons.js : charger() demande la mise en cache au service worker",
  REGISTRE.includes('type: "ADDON_PREPARER"'));
const i0 = SW.indexOf("const ASSETS_TO_CACHE = [");
const liste = i0 >= 0 ? SW.slice(i0, SW.indexOf("];", i0)) : "";
t("sw.js : aucun fichier d'add-on listé à la main dans ASSETS_TO_CACHE", !/["']\.\/addons\//.test(liste));

// Vue 3D : tous ses fichiers (js/vue3d*.js, chargés ensemble : interface.js > VUE3D_FICHIERS).
const lireVue3D = () => fs.readdirSync("js").filter((n) => /^vue3d[A-Za-z0-9]*\.js$/.test(n))
  .map((n) => lire("js/" + n)).join("\n");
// Codes que la vue 3D émet vraiment (_lancerAddon("<code>") dans ses fichiers).
const codesVue = new Set(Array.from(lireVue3D().matchAll(/_lancerAddon\("([a-z0-9]+)"\)/g), (m) => m[1]));

let index = null;
try { index = JSON.parse(lire("addons/index.json")); } catch (e) { t("addons/index.json lisible", false, e.message); }
const noms = index && Array.isArray(index.addons) ? index.addons : [];
t("addons/index.json : liste `addons` de noms [a-z0-9-], sans doublon",
  !!index && Array.isArray(index.addons) && noms.every((n) => typeof n === "string" && RX_NOM.test(n)) &&
  new Set(noms).size === noms.length, JSON.stringify(index));
const dossiers = fs.readdirSync("addons", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
t("chaque dossier addons/<nom>/ est listé dans addons/index.json, et inversement",
  dossiers.slice().sort().join(",") === noms.slice().sort().join(","), "dossiers " + dossiers + " / index " + noms);

const codes = {}, utilise = {};
for (const nom of noms) {
  const base = path.join("addons", nom);
  let m = null;
  try { m = JSON.parse(lire(path.join(base, "addon.json"))); } catch (e) { t(nom + " : addon.json lisible", false, e.message); continue; }
  t(nom + " : nom du manifeste = nom du dossier", m.nom === nom, m.nom);
  const biblio = m.bibliotheque === true;
  t(nom + " : bibliotheque absent ou true", m.bibliotheque === undefined || biblio, m.bibliotheque);
  if (biblio) {
    const lance = ["prise", "entree", "code", "secret", "parDefaut"].filter((k) => m[k] !== undefined);
    t(nom + " : bibliothèque sans rien qui la lance (prise, entrée, code, secret, parDefaut)", !lance.length,
      lance.join(", "));
  } else {
    t(nom + " : prise connue (" + PRISES.join(", ") + ")", PRISES.includes(m.prise), m.prise);
    t(nom + " : secret est un booléen", m.secret === undefined || typeof m.secret === "boolean", m.secret);
    t(nom + " : parDefaut est un booléen", m.parDefaut === undefined || typeof m.parDefaut === "boolean",
      m.parDefaut);
  }
  // `utilise` : des noms de dossier seuls ([a-z0-9-] : ni « / », ni « .. »), résolus sous addons/.
  const us = m.utilise === undefined ? [] : m.utilise;
  const usMauvais = Array.isArray(us) ? us.filter((u) => typeof u !== "string" || !RX_NOM.test(u) || u === nom ||
    !path.resolve("addons", u).startsWith(path.resolve("addons") + path.sep)) : ["(pas une liste)"];
  t(nom + " : utilise = noms de dossiers d'add-ons, sans lui-même ni chemin hors addons/", !usMauvais.length &&
    new Set(us).size === us.length, usMauvais.join(", ") || "doublon");
  const usAbsents = Array.isArray(us) ? us.filter((u) => typeof u === "string" && !noms.includes(u)) : [];
  t(nom + " : chaque dossier utilisé existe et est listé dans addons/index.json (mis en cache avec lui)",
    !usAbsents.length, usAbsents.join(", "));
  utilise[nom] = Array.isArray(us) ? us.filter((u) => typeof u === "string") : [];
  const fichiers = Array.isArray(m.fichiers) ? m.fichiers : [];
  const mauvais = fichiers.filter((f) => typeof f !== "string" || !RX_FICHIER.test(f));
  t(nom + " : fichiers sous js/, css/ ou img/, sans chemin détourné", fichiers.length > 0 && !mauvais.length,
    mauvais.join(", ") || "liste vide");
  const absents = fichiers.filter((f) => typeof f === "string" && !fs.existsSync(path.join(base, f)));
  t(nom + " : chaque fichier listé existe", !absents.length, absents.join(", "));
  const surDisque = [];
  (function parcourir(rel) {
    for (const d of fs.readdirSync(path.join(base, rel), { withFileTypes: true })) {
      const r = rel ? rel + "/" + d.name : d.name;
      if (d.isDirectory()) parcourir(r); else if (r !== "addon.json") surDisque.push(r);
    }
  })("");
  const oublies = surDisque.filter((f) => !fichiers.includes(f));
  t(nom + " : chaque fichier du dossier est listé (sinon absent hors ligne)", !oublies.length, oublies.join(", "));
  if (biblio) continue;
  t(nom + " : entrée .js parmi ses fichiers", typeof m.entree === "string" && /\.js$/.test(m.entree) &&
    fichiers.includes(m.entree), m.entree);
  t(nom + " : titre en " + LANGUES.join(", "), !!m.titre && LANGUES.every((l) => typeof m.titre[l] === "string" &&
    m.titre[l].trim()), JSON.stringify(m.titre));
  // Un add-on secret n'est pas dans 🎮 : son code est son seul lancement, obligatoire. Un visible peut s'en passer.
  if (m.secret === true || m.code !== undefined) {
    t(nom + " : code de la vue 3D émis par ses fichiers", typeof m.code === "string" && RX_CODE.test(m.code) &&
      codesVue.has(m.code), m.code + " (codes émis : " + Array.from(codesVue).join(", ") + ")");
  }
  if (m.code) {
    t(nom + " : code " + m.code + " pris par un seul add-on", !codes[m.code], codes[m.code]);
    codes[m.code] = nom;
  }
}

// Aucune boucle dans `utilise` (a → b → a) : le registre écarterait tous ceux qui y passent.
const boucles = [];
(function () {
  const etat = {};
  const visiter = (n, chemin) => {
    if (etat[n] === 2) return;
    if (etat[n] === 1) { boucles.push(chemin.slice(chemin.indexOf(n)).concat(n).join(" → ")); return; }
    etat[n] = 1;
    (utilise[n] || []).forEach((u) => visiter(u, chemin.concat(n)));
    etat[n] = 2;
  };
  Object.keys(utilise).forEach((n) => visiter(n, []));
})();
t("utilise : aucune boucle entre add-ons", !boucles.length, boucles.join(" ; "));

console.log(ko === 0 ? "\n🎉 add-ons : index, manifestes, fichiers et cache concordent" : "\n⚠️ " + ko + " echec(s)");
process.exit(ko ? 1 : 0);
