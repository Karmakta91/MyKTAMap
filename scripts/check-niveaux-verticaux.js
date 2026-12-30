#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// check-niveaux-verticaux.js — garde-fou pré-commit BLOQUANT : géométrie verticale des niveaux
// =====================================================================
// Contrat de config.js > getNiveauVertical (sol, hauteur, plafond, écart d'un niveau), seul accès que la vue 3D,
// ⛏️ Volume exploité et les niveaux voisins en 3D ont le droit de lire.
// 🩸 Ce qui régresse sans bruit :
//   1. un plan SANS la donnée change de comportement (hauteur ≠ 2 m, sol inventé, écart sorti de nulle part) ;
//   2. l'écart est stocké en plus des sols : deux vérités, l'itinéraire et la 3D se contredisent ;
//   3. la pref locale ne gagne plus sur le plan-config (correction de ⚙️ perdue) ;
//   4. l'ancienne pref unique `hauteurGalerieM` est oubliée (hauteur réglée avant la table perdue) ;
//   5. saisir un écart ne déplace pas les niveaux du dessous (leur écart change en silence) ;
//   6. un consommateur relit `getPlanHauteurGalerie` (supprimée) ou les tables à la main ;
//   7. niveau NOYÉ : la pref ne gagne plus (dans les deux sens), un plan à un niveau en a un, l'enregistrement
//      n'émet plus `kta:niveauxVerticauxChange`, « ↺ » le garde, la table ou le Générateur ne le lit / l'écrit plus.
// `js/config.js` est EXÉCUTÉ dans un bac à sable (localStorage en mémoire), PLAN_CONFIG fictif.
// Usage : node scripts/check-niveaux-verticaux.js [racine] · Doc : docs/architecture/multilevel-pathfinding.md
"use strict";
const fs   = require("fs");
const path = require("path");
const vm   = require("vm");
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, ".."));
const lire = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8").replace(/\r\n/g, "\n");
// Vue 3D : tous ses fichiers (js/vue3d*.js, chargés ensemble : interface.js > VUE3D_FICHIERS).
const lireVue3D = () => fs.readdirSync(path.join(ROOT, "js")).filter((n) => /^vue3d[A-Za-z0-9]*\.js$/.test(n))
  .map((n) => lire("js/" + n)).join("\n");
let echecs = 0;
function t(msg, cond, detail) {
  console.log((cond ? "✅ " : "❌ ") + msg + (cond || detail === undefined ? "" : " " + JSON.stringify(detail)));
  if (!cond) echecs++;
}

function bac(prefsPlan, planConfig, multi) {
  const mem = {};
  if (prefsPlan) mem["myktamap_plan_prefs_p1"] = JSON.stringify(prefsPlan);
  const localStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
    setItem: function (k, v) { mem[k] = String(v); },
    removeItem: function (k) { delete mem[k]; }
  };
  const evts = [];
  const win = { addEventListener: function () {}, localStorage: localStorage, I18n: { t: function (k) { return k; } },
    dispatchEvent: function (e) { evts.push(e && e.type); return true; } };
  const sb = {
    window: win, localStorage: localStorage,
    console: { log: function () {}, warn: function () {}, error: function () {} },
    navigator: { userAgent: "node" }, document: { getElementById: function () { return null; },
      querySelector: function () { return null; }, querySelectorAll: function () { return []; },
      addEventListener: function () {} },
    setTimeout: function () { return 0; }, clearTimeout: function () {},
    URL: { createObjectURL: function () { return ""; } },
    fetch: function () { return Promise.reject(new Error("pas de réseau")); },
    Blob: function () {}, File: function () {},
    Image: function () {},
    CustomEvent: function (type) { this.type = type; }
  };
  sb.self = sb.window; sb.globalThis = sb;
  vm.runInNewContext(lire("js/config.js"), sb, { filename: "config.js" });
  win._currentLoadedPlanId = "p1";
  win.PLAN_CONFIG = { plan: planConfig || {} };
  win.APP_CONFIG = { availableLevels: [1, 0, -1], multiLevel: multi === true };
  return { w: win, evts: evts, prefs: function () { return JSON.parse(mem["myktamap_plan_prefs_p1"] || "{}"); } };
}

// ── 1. Sans donnée : exactement comme avant ──
{
  const { w } = bac();
  const n0 = w.getNiveauVertical(0), nu = w.getNiveauVertical(null);
  t("sans donnée : hauteur 2 m (défaut), source « defaut »", n0.hauteurM === 2 && n0.sourceHauteur === "defaut", n0);
  t("sans donnée : ni sol, ni plafond, ni écart inventés",
    n0.solM === null && n0.plafondM === null && n0.ecartM === null);
  t("plan à un niveau : niveau null rangé sous 0", nu.niveau === 0 && nu.hauteurM === 2);
  t("sans donnée : getProfondeurNiveau reste null (itinéraire inchangé)", w.getProfondeurNiveau(0) === null);
  t("liste : niveaux du plan ouvert, du haut vers le bas",
    w.getPlanNiveauxVerticaux().map(function (n) { return n.niveau; }).join() === "1,0,-1");
}

// ── 2. Profondeurs seules (plan d'avant les hauteurs) ──
{
  const { w } = bac(null, { niveauxProfondeur: { "1": -20, "0": -25, "-1": -30, "2": null } }, true);
  const n0 = w.getNiveauVertical(0), n1 = w.getNiveauVertical(1), m1 = w.getNiveauVertical(-1);
  t("profondeurs seules : sol = profondeur du plan-config", n0.solM === -25 && w.getProfondeurNiveau(0) === -25);
  t("profondeurs seules : plafond = sol + 2 m", n0.plafondM === -23);
  t("profondeurs seules : écart = sol du dessus − plafond (3 m)", n0.ecartM === 3 && m1.ecartM === 3, [n0, m1]);
  t("niveau du dessus « sans profondeur » : écart null", n1.ecartM === null, n1);
  t("niveau sans voisin au-dessus : écart null", w.getNiveauVertical(3).ecartM === null);
}

// ── 2 bis. Plan à un niveau : sa profondeur se lit par l'outil Sous-sol, jamais par le reste de l'app ──
{
  const { w } = bac({ niveauxProfondeur: { "0": -20 } });
  t("🩸 plan à un niveau, profondeur saisie : getProfondeurNiveau null (itinéraire, profil, 3D, Secours, exports inchangés)",
    w.getProfondeurNiveau(0) === null && w.getProfondeurNiveau(0, "p1") === null);
  t("plan à un niveau : la profondeur reste lue par getPlanProfondeurs et getNiveauVertical",
    w.getPlanProfondeurs()["0"] === -20 && w.getNiveauVertical(0).solM === -20 && w.getNiveauVertical(null).plafondM === -18);
  w._currentLoadedPlanId = "autre";
  t("un autre plan que le plan ouvert : sa profondeur répond (rien ne dit qu'il n'a qu'un niveau)", w.getProfondeurNiveau(0, "p1") === -20);
}

// ── 3. Écart négatif (niveaux entremêlés) et hauteur par niveau ──
{
  const { w } = bac(null, { niveauxProfondeur: { "0": -25, "-1": -27 }, niveauxHauteur: { "0": 3, "-1": 3.5 } });
  const m1 = w.getNiveauVertical(-1), n0 = w.getNiveauVertical(0);
  t("hauteur par niveau lue dans le plan-config (source « plan »)",
    m1.hauteurM === 3.5 && n0.hauteurM === 3 && m1.sourceHauteur === "plan", [m1, n0]);
  t("écart négatif : plafond du −1 (−23,5) 1,5 m au-dessus du sol du 0",
    m1.plafondM === -23.5 && m1.ecartM === -1.5, m1);
  t("hauteur invalide du plan-config (0, texte) ignorée",
    bac(null, { niveauxHauteur: { "0": 0, "1": "x" } }).w.getNiveauVertical(0).hauteurM === 2);
}

// ── 4. Pref locale qui gagne ; ancienne pref unique ──
{
  const plan = { niveauxProfondeur: { "0": -25, "-1": -30 }, niveauxHauteur: { "0": 3, "-1": 3 } };
  let b = bac({ niveauxHauteur: { "0": 2.4 } }, plan);
  t("pref du niveau gagne sur le plan-config", b.w.getNiveauVertical(0).hauteurM === 2.4 &&
    b.w.getNiveauVertical(0).sourceHauteur === "pref" && b.w.getNiveauVertical(-1).hauteurM === 3);
  b = bac({ hauteurGalerieM: 4 }, plan);
  t("ancienne pref unique hauteurGalerieM relue pour chaque niveau",
    b.w.getNiveauVertical(0).hauteurM === 4 && b.w.getNiveauVertical(-1).hauteurM === 4);
  b = bac({ niveauxProfondeur: { "0": -10, "-1": -14 } }, plan);
  t("pref des profondeurs gagne (table entière), écart recalculé", b.w.getNiveauVertical(-1).ecartM === 1);
  t("getHauteurNiveauDuPlan ignore les prefs", b.w.getHauteurNiveauDuPlan(0) === 3);

  b = bac({ hauteurGalerieM: 4 }, plan);
  t("setHauteurNiveau : refus ≤ 0", b.w.setHauteurNiveau(0, 0) === false && b.w.setHauteurNiveau(0, -1) === false);
  b.w.setHauteurNiveau(-1, 2.8);
  t("setHauteurNiveau : écrit le seul niveau, l'ancienne pref vaut encore ailleurs",
    b.w.getHauteurNiveau(-1) === 2.8 && b.w.getHauteurNiveau(0) === 4);
  b.w.setPlanHauteursNiveaux(null, { "0": 3, "-1": 2.5 });
  const p = b.prefs();
  t("setPlanHauteursNiveaux : ne garde que ce qui diffère du plan, retire l'ancienne pref",
    !("hauteurGalerieM" in p) && JSON.stringify(p.niveauxHauteur) === JSON.stringify({ "-1": 2.5 }), p);
  b.w.setPlanHauteursNiveaux(null, { "0": 3, "-1": 3 });
  t("setPlanHauteursNiveaux : table égale au plan → aucune pref", !("niveauxHauteur" in b.prefs()));
  b = bac({ niveauxHauteur: { "0": 9 }, niveauxProfondeur: { "0": 1 }, hauteurGalerieM: 4, autre: 1 }, plan);
  b.w.effacerReglagesNiveaux(null);
  const q = b.prefs();
  t("effacerReglagesNiveaux : sols et hauteurs reviennent au plan, le reste des prefs gardé",
    !q.niveauxHauteur && !q.niveauxProfondeur && !q.hauteurGalerieM && q.autre === 1 &&
    b.w.getNiveauVertical(0).hauteurM === 3 && b.w.getNiveauVertical(0).solM === -25);
}

// ── 4 bis. Plancher (roche sous le sol d'un niveau) : même cascade que la hauteur, défaut 2 m ──
{
  const plan = { niveauxPlancher: { "0": 3, "1": 0, "-1": "x" } };
  let b = bac(null, plan);
  const d = bac().w.getNiveauVertical(0);
  t("plancher sans donnée : 2 m (défaut), source « defaut »", d.plancherM === 2 && d.sourcePlancher === "defaut", d);
  t("plancher du plan-config lu (source « plan »), valeur invalide (0, texte) ignorée",
    b.w.getNiveauVertical(0).plancherM === 3 && b.w.getNiveauVertical(0).sourcePlancher === "plan" &&
    b.w.getNiveauVertical(1).plancherM === 2 && b.w.getNiveauVertical(-1).plancherM === 2);
  b = bac({ niveauxPlancher: { "0": 1.2 } }, plan);
  t("pref du plancher gagne sur le plan-config",
    b.w.getNiveauVertical(0).plancherM === 1.2 && b.w.getNiveauVertical(0).sourcePlancher === "pref" &&
    b.w.getPlancherNiveauDuPlan(0) === 3);
  b.w.setPlanPlanchersNiveaux(null, { "0": 3, "-1": 2.5, "1": 2 });
  t("setPlanPlanchersNiveaux : garde ce qui diffère du plan-config, 2 m réglés compris (dalle d'un entremêlé)",
    JSON.stringify(b.prefs().niveauxPlancher) === JSON.stringify({ "-1": 2.5, "1": 2 }) &&
    b.w.getNiveauVertical(1).sourcePlancher === "pref", b.prefs());
  t("dalle d'un entremêlé sans réglage : DALLE_ENTRE_DEFAUT = 0,5 m, lu par la vue 3D",
    b.w.DALLE_ENTRE_DEFAUT === 0.5 && /defaut: Number\(window\.DALLE_ENTRE_DEFAUT\) > 0/.test(lireVue3D()) &&
    /v\.sourcePlancher !== "defaut" && v\.plancherM > 0 \? v\.plancherM/.test(lireVue3D()));
  // Table des niveaux : un plancher n'est renvoyé que réglé (data-regle), jamais l'écart négatif affiché.
  const tb = lire("js/profondeurNiveaux.js");
  t("table des niveaux : plancher relu dans data-regle, état « dalle » au-dessus d'un écart négatif",
    /champ\.getAttribute\("data-regle"\)/.test(tb) && /ecartDessous < 0 && dessusDuDessous \? "dalle" : "sols"/.test(tb));
  b.w.effacerReglagesNiveaux(null);
  t("effacerReglagesNiveaux : le plancher revient au plan", !b.prefs().niveauxPlancher &&
    b.w.getNiveauVertical(-1).plancherM === 2);
  // Dénivelé (galerieEmprise.js > denivele) : sans sols, hauteur du niveau du dessous + plancher du niveau du dessus.
  const src = lire("js/galerieEmprise.js");
  t("denivele : sans sols, plancher réglé du niveau du dessus (plus de constante seule)",
    /d \+= _vertical\(n\)\.h \+ _vertical\(n \+ 1\)\.plancher;/.test(src) &&
    /plancher: v && Number\.isFinite\(v\.plancherM\) && v\.plancherM > 0 \? v\.plancherM : ROCHE_SANS_SOLS_M/.test(src));
}

// ── 4 ter. Niveau noyé : pref (vrai ou faux) → plan-config (vrai) → faux ; plan multi-niveau seulement ──
{
  const plan = { niveauxNoye: { "-1": true, "0": false, "1": "oui" } };
  const d = bac(null, null, true).w.getNiveauVertical(-1);
  t("noyé sans donnée : faux, source « defaut »", d.noye === false && d.sourceNoye === "defaut", d);
  let b = bac(null, plan, true);
  t("noyé du plan-config lu (source « plan »), valeur non booléenne ignorée",
    b.w.getNiveauVertical(-1).noye === true && b.w.getNiveauVertical(-1).sourceNoye === "plan" &&
    b.w.getNiveauVertical(1).noye === false && b.w.getNiveauVertical(0).noye === false);
  t("getNiveauxNoyes : la liste du plan ouvert", JSON.stringify(b.w.getNiveauxNoyes()) === "[-1]",
    b.w.getNiveauxNoyes());
  t("plan à un niveau : jamais noyé (même si le plan-config le dit)",
    bac(null, plan, false).w.getNiveauVertical(-1).noye === false &&
    bac(null, plan, false).w.getNiveauxNoyes().length === 0);
  b = bac({ niveauxNoye: { "-1": false, "1": true } }, plan, true);
  t("pref gagne dans les deux sens : faux lève le noyé du plan, vrai en pose un",
    b.w.getNiveauVertical(-1).noye === false && b.w.getNiveauVertical(-1).sourceNoye === "pref" &&
    b.w.getNiveauVertical(1).noye === true && JSON.stringify(b.w.getNiveauxNoyes()) === "[1]" &&
    b.w.getNiveauNoyeDuPlan(-1) === true);
  t("getPlanNiveauxVerticaux porte noye", b.w.getPlanNiveauxVerticaux().some(function (v) {
    return v.niveau === 1 && v.noye === true; }));
  b = bac(null, plan, true);
  b.w.setPlanNiveauxNoyes(null, { "1": true, "0": false, "-1": true });
  t("setPlanNiveauxNoyes : ne garde que ce qui diffère du plan, et émet kta:niveauxVerticauxChange",
    JSON.stringify(b.prefs().niveauxNoye) === JSON.stringify({ "1": true }) &&
    b.evts.indexOf("kta:niveauxVerticauxChange") >= 0, [b.prefs(), b.evts]);
  b.w.setPlanNiveauxNoyes(null, { "-1": false });
  t("setPlanNiveauxNoyes : décocher un noyé du plan = pref faux", b.prefs().niveauxNoye &&
    b.prefs().niveauxNoye["-1"] === false && b.w.getNiveauxNoyes().length === 0, b.prefs());
  b.w.setPlanNiveauxNoyes(null, { "-1": true, "1": false });
  t("setPlanNiveauxNoyes : table égale au plan → aucune pref", !("niveauxNoye" in b.prefs()), b.prefs());
  b = bac({ niveauxNoye: { "0": true }, autre: 1 }, plan, true);
  b.w.effacerReglagesNiveaux(null);
  t("effacerReglagesNiveaux : le noyé revient au plan", !b.prefs().niveauxNoye && b.prefs().autre === 1 &&
    JSON.stringify(b.w.getNiveauxNoyes()) === "[-1]");
  t("niveauxNoyesDe : calcul pur (inter-plans), du haut vers le bas",
    JSON.stringify(b.w.niveauxNoyesDe({ "-2": true, "-1": false }, { "-1": true, "0": true })) === "[0,-2]");
  const tb = lire("js/profondeurNiveaux.js"), cc = lire("js/createConf.js");
  t("table des niveaux : case data-noye lue (vrai ou faux) et enregistrée par setPlanNiveauxNoyes",
    /noyes\[k\] = cn\.checked === true/.test(tb) && /setPlanNiveauxNoyes\(null, lu\.noyes\)/.test(tb));
  t("Générateur : niveauxNoye relu du ZIP et écrit (cases cochées seulement)",
    /noyes: _objet\(plan\.niveauxNoye\)/.test(cc) && /planObj\.niveauxNoye = _noyes/.test(cc));
}

// ── 5. Saisie d'un écart (calcul pur, partagé par ⚙️ et le Générateur) ──
{
  const { w } = bac();
  const t0 = { "1": -20, "0": -25, "-1": -30, "-2": null };
  const r = w.ecartVersProfondeurs(t0, { "0": 2, "-1": 2 }, 0, -1.5);
  t("écart −1,5 au niveau 0 : sol = −20 − 2 + 1,5 = −20,5", r && r["0"] === -20.5, r);
  t("le niveau du dessous suit du même déplacement, « sans profondeur » gardé",
    r && r["-1"] === -25.5 && r["-2"] === null);
  t("le niveau du dessus ne bouge pas, table d'entrée intacte", r && r["1"] === -20 && t0["0"] === -25);
  t("écart sans sol au-dessus → null", w.ecartVersProfondeurs({ "0": -25 }, {}, 0, 1) === null);
  t("écart vide → null (jamais 0)", w.ecartVersProfondeurs(t0, {}, 0, "") === null);
  const c = w.calculerNiveauVertical(0, r, function () { return 2; });
  t("aller-retour : l'écart relu vaut l'écart saisi", c.ecartM === -1.5, c);
}

// ── 6. Les consommateurs passent par l'accès ──
{
  const fichiers = fs.readdirSync(path.join(ROOT, "js")).filter(function (f) { return /\.js$/.test(f); });
  const morts = fichiers.filter(function (f) { return /PlanHauteurGalerie/.test(lire("js/" + f)); });
  t("plus aucun appel à get/setPlanHauteurGalerie dans js/", morts.length === 0, morts);
  const lecteurs = fichiers.filter(function (f) {
    return f !== "config.js" && f !== "createConf.js" && /\.niveauxHauteur\b|hauteurGalerieM/.test(lire("js/" + f));
  });
  t("niveauxHauteur / hauteurGalerieM lus seulement par config.js (et écrits par le Générateur)", lecteurs.length === 0,
    lecteurs);
  // Inter-plans : lit les tables d'un plan non chargé, mais par la résolution de config.js (niveauxNoyesDe).
  const noyeLus = fichiers.filter(function (f) {
    return ["config.js", "createConf.js", "interPlanLinks.js"].indexOf(f) < 0 &&
      /\.niveauxNoye\b/.test(lire("js/" + f));
  });
  t("niveauxNoye lu seulement par config.js (Générateur, inter-plans par niveauxNoyesDe)", noyeLus.length === 0 &&
    /niveauxNoyesDe\(prefs\.niveauxNoye, noyesCfg\)/.test(lire("js/interPlanLinks.js")), noyeLus);
  t("vue 3D : hauteur du niveau affiché par getNiveauVertical, écrite par setHauteurNiveau",
    /getNiveauVertical\(niveau\)\.hauteurM/.test(lireVue3D()) &&
    /setHauteurNiveau\(e\.niveau, v\)/.test(lireVue3D()));
  t("⛏️ Volume exploité : hauteur du niveau mesuré, écrite seulement sur un plan à un niveau",
    /getNiveauVertical\(niveau\)\.hauteurM/.test(lire("js/volumeExploite.js")) &&
    /ok && !multi && [^\n]*setHauteurNiveau\(null, h\)/.test(lire("js/volumeExploite.js")));
  t("vue 3D : reglerHauteur sans effet sur un plan multi-niveau",
    /function reglerHauteur\(m\) \{[\s\S]{0,120}if \(_hauteurFigee\(\)\) return e\.hauteur;/.test(lireVue3D()));
  t("l'écart n'est jamais écrit dans un plan-config ni une pref", !/niveauxEcart|ecartM\s*=/.test(
    lire("js/createConf.js") + lire("js/profondeurNiveaux.js")));
}

console.log(echecs ? "\n❌ check-niveaux-verticaux : " + echecs + " échec(s)" : "\n✅ check-niveaux-verticaux : OK");
process.exit(echecs ? 1 : 0);
