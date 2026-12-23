#!/usr/bin/env node
/*
 * MyKTAMap — check-niveau-noye.js
 * Garde-fou BLOQUANT du niveau noyé (tout le niveau sous l'eau) dans l'itinéraire et « Vérifier le plan ». CHARGE
 * poiJonction.js, pathfinder.js, styleResolver.js, tableEditor.js, raccordsTraces.js et verifierPlan.js dans un bac à
 * sable, sur un réseau FICTIF en mémoire (trois niveaux 0 / −1 / −2, aucune donnée de data/ ici).
 *
 * Il fige (décision produit : obstacle dur, traversée refusée) :
 *   • aucun tracé du niveau noyé au graphe, départ ou arrivée sur ce niveau refusés en le disant (NIVEAU_NOYE) ;
 *   • tracé jonction ou maillon d'un POI de passage qui ARRIVE sur le niveau, ou le TRAVERSE sans s'y arrêter
 *     (0 → −2 à travers le −1), refusé ; l'échec dit le niveau noyé (iti.err.pasDeCheminNoye) ;
 *   • levé par `respecterNiveauxNoyes: false` seul (la case de la fenêtre Itinéraire) : `respecterInaccessibles: false`
 *     (sortie d'urgence, Évacuer) ne le lève pas ; computeReachable (Secours, Perdu) et l'inter-plans
 *     (computeRouteOnRoads `niveauxNoyes`) le gardent toujours ;
 *   • les appelants : seule la fenêtre Itinéraire passe `respecterNiveauxNoyes`, jamais l'urgence ni le Secours ;
 *   • C15 de « Vérifier le plan » : tracés, POI et passages refusés comptés par la règle du graphe (controle.lienNoye).
 *
 * Usage : node scripts/check-niveau-noye.js   (exit 1 si un contrôle échoue)
 */
"use strict";

const fs = require("fs");
const vm = require("vm");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const lire = f => fs.readFileSync(path.join(ROOT, f), "utf8");

let ko = 0;
const t = (n, c, detail) => {
  console.log((c ? "✅" : "❌") + " " + n + (!c && detail !== undefined ? " " + JSON.stringify(detail) : ""));
  if (!c) ko++;
};

const P = (x, y) => ({ x: x, y: y });
const R = (uid, type, pts, extra) => Object.assign({ uid: uid, type: type, points: pts.map(p => P(p[0], p[1])) },
  extra || {});

// Bac à sable : `d` = { roads, points, noyes } ; `noyes` = ce que rend config.js > getNiveauxNoyes (plan ouvert).
function bac(d, cfg) {
  const win = {
    console: { log() {}, warn() {}, error() {} },
    APP_CONFIG: Object.assign({ scale: 4, multiLevel: true, imageHeight: 1000, availableLevels: [0, -1, -2] },
      cfg || {}),
    I18n: { t: (k, p) => k + (p ? JSON.stringify(p) : "") },
    formatDistance: (m) => Math.round(m) + " m",
    getRoads: () => d.roads || [],
    getAllEmbeddedRoads: () => [],
    getZones: () => [],
    getStructures: () => [],
    getEditorPoints: () => d.points || [],
    getAllEmbeddedPoints: () => [],
    getProfondeurNiveau: () => null,
    getNiveauxNoyes: () => (d.noyes || []).slice(),
    isStructurePolylineType: () => false,
    _ktaDataPolygons: [],
    _ktaDataStructurePolygons: [],
    getPlanVerifVus: () => [],
    setPlanVerifVus: () => true,
    getPlanRaccordsIgnores: () => [],
    setPlanRaccordsIgnores: () => true,
    addEventListener() {},
    document: { addEventListener() {}, getElementById: () => null },
    ktaEsc: s => String(s),
    ktaIcone: () => ""
  };
  win.window = win;
  const ctx = vm.createContext(win);
  ["js/poiJonction.js", "js/pathfinder.js", "js/styleResolver.js", "js/tableEditor.js", "js/raccordsTraces.js",
    "js/verifierPlan.js"].forEach(function (f) { vm.runInContext("var window = this;" + lire(f), ctx); });
  return win;
}

// Trois galeries parallèles (0 en y = 0, −1 en y = 100, −2 en y = 200) ; deux façons de descendre du 0 au −2 :
// par le −1 (J01 puis J12, à x = 400) ou d'un trait à travers le −1 (J02, à x = 0).
const G0 = R("rd_0", "principal", [[0, 0], [400, 0]], { level: 0 });
const G1 = R("rd_m1", "principal", [[0, 100], [400, 100]], { level: -1 });
const G2 = R("rd_m2", "principal", [[0, 200], [400, 200]], { level: -2 });
const J01 = R("jn_01", "jonction", [[400, 0], [400, 100]], { fromLevel: 0, toLevel: -1 });
const J12 = R("jn_12", "jonction", [[400, 100], [400, 200]], { fromLevel: -1, toLevel: -2 });
const J02 = R("jn_02", "jonction", [[0, 0], [0, 200]], { fromLevel: 0, toLevel: -2 });
const DEP = { x: 200, y: 0, level: 0 }, ARR = { x: 200, y: 200, level: -2 }, MIL = { x: 200, y: 100, level: -1 };

async function route(w, wps, opts) {
  try {
    return await w.Pathfinder.computeRoute(wps, Object.assign({ allowedTypes: ["principal"] }, opts || {}));
  } catch (e) { return { erreur: e.code || String(e.message), cle: e.i18nKey, params: e.i18nParams }; }
}
const niveauxDu = r => (r.path || []).map(p => p.level).filter(Number.isInteger);
const passePar = (r, y) => (r.path || []).some(p => Math.abs(p.y - y) < 0.5 && p.x > 1 && p.x < 399);

(async function () {
  // ── 1. Règle d'un lien vertical (controle.lienNoye) ──────────
  {
    const C = bac({}).Pathfinder.controle;
    const l = function (a, b, n) { return C.lienNoye(a, b, n) || {}; };
    t("lienNoye : 0 → −2 à travers le −1 noyé = traverse", JSON.stringify(l(0, -2, [-1])) ===
      JSON.stringify({ niveau: -1, motif: "traverse" }), l(0, -2, [-1]));
    t("lienNoye : 0 → −1 noyé = arrive (dans les deux sens)", l(0, -1, [-1]).motif === "arrive" &&
      l(-1, 0, [-1]).motif === "arrive");
    t("lienNoye : 0 → −1 quand le −2 est noyé = passe", C.lienNoye(0, -1, [-2]) === null);
    t("lienNoye : Set accepté, bout non entier = passe", l(0, -2, new Set([-1])).motif === "traverse" &&
      C.lienNoye(0, "transit", [-1]) === null);
    t("controle.niveauxNoyesDuPlan lit config.js > getNiveauxNoyes",
      JSON.stringify(bac({ noyes: [-1] }).Pathfinder.controle.niveauxNoyesDuPlan()) === "[-1]");
  }

  // ── 2. Tracés jonction : arrivée et traversée refusées ──────────
  {
    const d = { roads: [G0, G1, G2, J01, J12, J02] };
    let r = await route(bac(d), [DEP, ARR]);
    t("sans niveau noyé : 0 → −2 trouvé", !r.erreur && niveauxDu(r).indexOf(-2) >= 0, r);
    r = await route(bac(Object.assign({ noyes: [-1] }, d)), [DEP, ARR]);
    t("−1 noyé : 0 → −2 refusé (ni par le −1, ni à travers lui), l'échec nomme le niveau noyé",
      r.erreur === "NO_PATH" && r.cle === "iti.err.pasDeCheminNoye" && r.params && r.params.niveaux === "-1", r);
    r = await route(bac({ noyes: [-1], roads: [G0, G1, G2, J02] }), [DEP, ARR]);
    t("−1 noyé : la jonction d'un trait 0 → −2 (traversée) est refusée seule", r.erreur === "NO_PATH", r);
    r = await route(bac({ noyes: [-1], roads: [G0, G1, G2, J01, J12, J02] }), [DEP, MIL]);
    t("−1 noyé : arrivée sur le niveau refusée en le disant (NIVEAU_NOYE)",
      r.erreur === "NIVEAU_NOYE" && r.cle === "iti.err.niveauNoye" && r.params.niveau === "-1", r);
    r = await route(bac({ noyes: [-1], roads: [G0, G1, G2, J01, J12, J02] }), [MIL, DEP]);
    t("−1 noyé : départ sur le niveau refusé", r.erreur === "NIVEAU_NOYE", r);
    r = await route(bac({ noyes: [-2], roads: [G0, G1, G2, J01, J12, J02] }), [DEP, MIL]);
    t("−2 noyé : 0 → −1 passe (J01, le −2 ne gêne pas)", !r.erreur && passePar(r, 100), r);
  }

  // ── 3. La case « Respecter… » le lève pour computeRoute seulement ──────────
  {
    const d = { noyes: [-1], roads: [G0, G1, G2, J01, J12, J02] };
    let r = await route(bac(d), [DEP, ARR], { respecterNiveauxNoyes: false });
    t("respecterNiveauxNoyes: false : 0 → −2 trouvé", !r.erreur && niveauxDu(r).indexOf(-2) >= 0, r);
    r = await route(bac(d), [DEP, MIL], { respecterNiveauxNoyes: false });
    t("respecterNiveauxNoyes: false : arrivée sur le −1 permise", !r.erreur && passePar(r, 100), r);
    r = await route(bac(d), [DEP, ARR], { respecterInaccessibles: false });
    t("respecterInaccessibles: false seul (urgence, Évacuer) : toujours refusé", r.erreur === "NO_PATH", r);

    const w = bac(d), w0 = bac({ roads: d.roads });
    const reach = (x) => x.Pathfinder.computeReachable(P(20, 0), 1e6);
    const ys = x => reach(x).fullSegments.map(s => s[0].y);
    t("computeReachable sans noyé : les trois niveaux atteints", [0, 100, 200].every(y => ys(w0).indexOf(y) >= 0),
      ys(w0));
    t("computeReachable (Secours, Perdu) : −1 noyé ni atteint ni traversé (−2 hors d'atteinte), toujours",
      ys(w).every(y => y === 0) && ys(w).length > 0, ys(w));

    const sur = (o) => {
      try {
        return w.Pathfinder.computeRouteOnRoads([DEP, ARR], d.roads, Object.assign({ echelle: 4, profondeurs: {} }, o));
      } catch (e) { return { erreur: e.code }; }
    };
    t("inter-plans (computeRouteOnRoads) sans niveauxNoyes : trouvé", !sur({}).erreur);
    t("inter-plans : niveauxNoyes gardé même avec respecterInaccessibles: false",
      sur({ niveauxNoyes: [-1], respecterInaccessibles: false }).erreur === "NO_PATH");
  }

  // ── 4. POI de passage : maillon qui arrive ou traverse refusé ──────────
  {
    const roads = [G0, G1, G2];
    const puits = (niveaux, acc) => ({ uid: "pt_puits", nom: "Puits", x: 300, y: 0, level: 0, tags: ["jpe"],
      niveaux: niveaux, accroches: acc });
    const accO2 = [{ level: 0, x: 300, y: 0 }, { level: -2, x: 300, y: 200 }];
    let r = await route(bac({ roads: roads, points: [puits([0, -1, -2], accO2)] }), [DEP, ARR]);
    t("POI 0 / −1 / −2 sans noyé : 0 → −2 par le puits", !r.erreur && niveauxDu(r).indexOf(-2) >= 0, r);
    r = await route(bac({ noyes: [-1], roads: roads, points: [puits([0, -1, -2], accO2)] }), [DEP, ARR]);
    t("POI 0 / −1 / −2, −1 noyé : maillons refusés, l'échec le dit",
      r.erreur === "NO_PATH" && r.cle === "iti.err.pasDeCheminNoye", r);
    r = await route(bac({ noyes: [-1], roads: roads, points: [puits([0, -2], accO2)] }), [DEP, ARR]);
    t("POI 0 / −2 (sans débouché au −1), −1 noyé : traversée refusée", r.erreur === "NO_PATH", r);
    r = await route(bac({ noyes: [-1], roads: roads, points: [puits([0, -2], accO2)] }), [DEP, ARR],
      { respecterNiveauxNoyes: false });
    t("POI 0 / −2, case levée : traversée permise", !r.erreur && niveauxDu(r).indexOf(-2) >= 0, r);
  }

  // ── 5. Appelants : seule la fenêtre Itinéraire lève le niveau noyé ──────────
  {
    const cherche = f => (lire(f).match(/respecterNiveauxNoyes/g) || []).length;
    t("sortie d'urgence, Secours, inter-plans : jamais respecterNiveauxNoyes",
      ["js/sortieUrgence.js", "js/secoursMode.js", "js/interPlanRoute.js", "js/itiAlternative.js"]
        .every(f => cherche(f) === 0));
    const ii = lire("js/interfaceItineraire.js");
    const evC = /function _optsEvitement\(avoidPrefs, evC\) \{\s*if \(evC\) \{([\s\S]*?)\n  \}/.exec(ii);
    t("fenêtre Itinéraire : la case passe respecterNiveauxNoyes, jamais une évacuation (evC)",
      cherche("js/interfaceItineraire.js") === 3 && !!evC && !/respecterNiveauxNoyes/.test(evC[1]) &&
      /respecterNiveauxNoyes: !!\(road\.urgence \|\| road\.evacuation \|\| sec\) \|\|/.test(ii));
  }

  // ── 6. C15 de « Vérifier le plan » ──────────
  {
    const pois = [
      { uid: "pt_m1", nom: "Repère", x: 100, y: 100, level: -1, tags: ["autre"] },
      { uid: "pt_puits", nom: "Puits", x: 300, y: 0, level: 0, tags: ["jpe"], niveaux: [0, -2], accroches: [] },
      { uid: "pt_esc", nom: "Escalier", x: 350, y: 0, level: 0, tags: ["jes"], niveaux: [0, -1], accroches: [] }
    ];
    const d = { noyes: [-1], roads: [G0, G1, G2, J01, J12, J02], points: pois };
    const c15 = bac(d).KtaVerifierPlan.analyser().liste.filter(c => c.controle === "C15");
    const c = c15[0] || {};
    t("C15 : un constat par niveau noyé, gravité info, cadré sur le niveau", c15.length === 1 && c.niveau === -1 &&
      c.gravite === "info" && c.famille === "niveaux" && c.cle === "C15|-1", c15);
    t("C15 : tracés (1) et POI (1) du niveau, passages refusés : 2 arrivent (J01, J12, escalier = 3), 2 traversent",
      c.traces === 1 && c.pois === 1 && c.arrivent === 3 && c.traversent === 2, c);
    t("C15 : rien sans niveau noyé, ni sur un plan à un niveau",
      bac({ roads: d.roads }).KtaVerifierPlan.analyser().liste.every(x => x.controle !== "C15") &&
      bac(d, { multiLevel: false }).KtaVerifierPlan.analyser().liste.every(x => x.controle !== "C15"));
    t("C15 lit la règle du graphe (controle.lienNoye), jamais une copie",
      /C\.lienNoye\(/.test(lire("js/verifierPlan.js")) && !/function _lienNoye/.test(lire("js/verifierPlan.js")));
  }

  console.log(ko ? "\n❌ check-niveau-noye : " + ko + " échec(s)" : "\n✅ check-niveau-noye : OK");
  process.exit(ko ? 1 : 0);
})();
