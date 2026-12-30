#!/usr/bin/env node
/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */
/* eslint-disable no-console */
// check-calage-forage.js — garde-fou BLOQUANT du calage de la profondeur des niveaux sur un forage (outil Sous-sol :
// js/sousSolCalage.js, config.js > decalerProfondeurs, calerPlanSurForage). Le calcul est EXÉCUTÉ sur le vrai config.js.
//   1. décalage : tous les niveaux réglés suivent, écarts, hauteurs, planchers et noyés inchangés ;
//   2. toit + hauteur = sol, refus au-dessus de la surface ;
//   3. galerie sous le forage : le plus haut d'après la profondeur réglée, dedans avant voisin ;
//   4. deux forages en désaccord ; 5. noter, caler, annuler, saisie faite entre-temps ;
//   6. vide décrit par le BRGM proposé, trop mince non ; profondeur atteinte jamais proposée ; rien sans « Valider » ; une seule
//      demande, au bouton, pour le carreau ; textes.
"use strict";

const fs = require("fs");
const vm = require("vm");

let ko = 0;
const t = function (n, c, d) { console.log((c ? "✅ " : "❌ ") + n + (c || d === undefined ? "" : " — " + JSON.stringify(d))); if (!c) ko++; };
const lire = function (p) { return fs.readFileSync(p, "utf8"); };
const SRC = lire("js/sousSolCalage.js"), CODE = SRC.replace(/^[ \t]*\/\/.*$/gm, "");

function monter(prefs, plan) {
  const mem = {}, rien = function () {}, cle = "myktamap_plan_prefs_p1";
  if (prefs) mem[cle] = JSON.stringify(prefs);
  const ls = { getItem: function (k) { return k in mem ? mem[k] : null; }, setItem: function (k, v) { mem[k] = String(v); }, removeItem: function (k) { delete mem[k]; } };
  const evts = [], win = { addEventListener: rien, localStorage: ls, I18n: { t: String }, dispatchEvent: function (e) { evts.push(e.type); return true; } };
  const sb = { window: win, localStorage: ls, console: { log: rien, warn: rien, error: rien }, navigator: { userAgent: "node" },
    document: { getElementById: function () { return null; }, querySelector: function () { return null; }, querySelectorAll: function () { return []; }, addEventListener: rien },
    setTimeout: rien, clearTimeout: rien, URL: {}, Blob: rien, File: rien, Image: rien, fetch: function () { return Promise.reject(new Error("pas de réseau")); },
    CustomEvent: function (type) { this.type = type; } };
  vm.runInNewContext(lire("js/config.js"), sb, { filename: "config.js" });
  vm.runInContext(SRC, sb);
  win._currentLoadedPlanId = "p1";
  win.PLAN_CONFIG = { plan: plan || {} };
  win.APP_CONFIG = { availableLevels: [1, 0, -1, -2], multiLevel: true };
  return { w: win, P: win.KtaSousSolCalage, evts: evts, prefs: function () { return JSON.parse(mem[cle] || "{}"); } };
}
const json = JSON.stringify;
const vertical = function (w) {
  return w.getPlanNiveauxVerticaux().map(function (n) { return [n.niveau, n.hauteurM, n.ecartM, n.plancherM, n.noye]; });
};

// ── 1. Décalage ──────────
const PLAN = { niveauxProfondeur: { "2": null, "1": -14.3, "0": -20, "-1": -21.5, "-2": -30.25 }, niveauxHauteur: { "0": 2, "-1": 2.7 },
  niveauxPlancher: { "0": 0.8 }, niveauxNoye: { "-2": true } };
let m = monter(null, PLAN);
let av = m.w.getPlanProfondeurs(), r = m.P.calculer(av, { niveau: 0, lu: 35, toit: false });
t("tous les niveaux réglés suivent, au-dessus comme au-dessous (entremêlés compris)", json(r.table) === json({ "2": null, "1": -29.3, "0": -35, "-1": -36.5, "-2": -45.25 }) &&
  r.sol === 35 && r.delta === 15, r);
t("la table du plan n'est pas touchée par le calcul", av["0"] === -20 && av === PLAN.niveauxProfondeur);
const v0 = vertical(m.w);
m.w.setPlanProfondeurs(null, r.table);
t("hauteurs, écarts, planchers et noyés identiques après le décalage", json(vertical(m.w)) === json(v0), [v0, vertical(m.w)]);
t("niveau sans sol, ou absent : aucun calage", m.P.calculer(av, { niveau: 2, lu: 35, toit: false }) === null && m.P.calculer({}, { niveau: 0, lu: 35, toit: false }) === null);
let derive = { "0": -0.1, "-1": -0.3 };
for (let i = 0; i < 200; i++) derive = m.w.decalerProfondeurs(derive, 0, derive["0"] + (i % 2 ? 0.1 : -0.7));
t("deux cents décalages : l'écart ne dérive pas", Math.abs(derive["0"] - derive["-1"] - 0.2) < 1e-9, derive);

// ── 2. Toit, sol, surface ──────────
r = m.P.calculer(PLAN.niveauxProfondeur, { niveau: 0, lu: 35, toit: true });
t("toit lu à 35 m, galerie de 2 m : sol à 37 m", r.sol === 37 && r.table["0"] === -37 && r.delta === 17, r);
r = m.P.calculer(PLAN.niveauxProfondeur, { niveau: 0, lu: 7, toit: false });
t("un niveau du dessus sortirait du sol : refusé", r.erreur === "surface", r);
t("sol plus haut que la galerie n'est haute : refusé, même en descendant", m.P.calculer({ "0": -0.5 }, { niveau: 0, lu: 1, toit: false }).erreur === "surface");
t("toit au ras du sol : permis", m.P.calculer({ "0": -20 }, { niveau: 0, lu: 0.5, toit: true }).erreur === null);
t("niveau déjà au-dessus de la surface, tout descend : permis", m.P.calculer({ "1": 3, "0": -5 }, { niveau: 0, lu: 6, toit: false }).erreur === null);
t("saisie : virgule, point, « m » ; ni négatif, ni zéro, ni texte", m.P.lireMetres("35,5") === 35.5 && m.P.lireMetres(" 35.25 m") === 35.25 &&
  ["", "0", "-35", "35,5,2", "trente", "1e3", "99999"].every(function (x) { return Number.isNaN(m.P.lireMetres(x)); }));

// ── 3. Galerie sous le forage (10 px par mètre) ──────────
const carre = function (x, y, c) { return [[x, y], [x + c, y], [x + c, y + c], [x, y + c]]; };
const planDe = function (table, pieces) {
  return { table: function () { return table; }, niveaux: function () { return Object.keys(pieces).map(Number); }, pieces: function (n) { return pieces[n]; }, echelle: function () { return 10; } };
};
const ou = function (table, pieces, x, y) { return m.P.galeries(planDe(table, pieces), { x: x, y: y }); };
const ICI = [carre(0, 0, 30)], INVERSE = [carre(0, 0, 30)[0], carre(0, 0, 30)[3], carre(0, 0, 30)[2], carre(0, 0, 30)[1]];
let g = ou({ "0": -20, "-1": -30 }, { "0": ICI, "-1": ICI }, 15, 15);
t("deux galeries l'une sous l'autre : la plus haute", g.choix.niveau === 0 && g.choix.m === 0 && g.l.length === 2, g);
g = ou({ "0": -20, "-1": -12 }, { "0": ICI, "-1": ICI }, 15, 15);
t("« la plus haute » suit la profondeur réglée, pas le numéro du niveau", g.choix.niveau === -1, g);
g = ou({ "0": -20, "-1": -30 }, { "0": [carre(50, 0, 30)], "-1": ICI }, 15, 15);
t("dedans avant voisin : le niveau du dessus, à 3,5 m, reste proposé", g.choix.niveau === -1 && g.l[0].niveau === 0 && Math.abs(g.l[0].m - 3.5) < 1e-9, g);
g = ou({ "0": -20 }, { "0": ICI }, 100, 15);
t("à 7 m d'une galerie : voisine, pas dedans ; à 11 m : rien", g.choix.m === 7 && ou({ "0": -20 }, { "0": ICI }, 140, 15).choix === null, g);
t("sens de la pièce indifférent", ou({ "0": -20 }, { "0": [INVERSE] }, 15, 15).choix.m === 0);
g = ou({ "0": null, "-1": -30 }, { "0": ICI, "-1": ICI }, 15, 15);
t("niveau sans profondeur : montré, jamais choisi s'il y en a un réglé", g.choix.niveau === -1 && g.l[1].sol === null, g);
t("aucune profondeur saisie : le plus haut des numéros, sans sol", json(ou({}, { "-1": ICI, "0": ICI }, 15, 15).choix) === json({ niveau: 0, sol: null, m: 0 }));
t("niveau réglé au-dessus de la surface : pas sous le forage", ou({ "1": 3, "0": -5 }, { "1": ICI, "0": ICI }, 15, 15).choix.niveau === 0);
t("plan à un niveau, voisin compris : le niveau 0, le seul", json(ou({ "0": -20 }, { "0": ICI }, 100, 15).l) === json([{ niveau: 0, sol: -20, m: 7 }]));
t("plan sans échelle : rien, plutôt qu'une réponse fausse", ou({ "0": -20 }, { "0": null }, 15, 15) === null);

// ── 4. Deux forages ──────────
const A = { id: "A", nom: "Point A", niveau: 0, lu: 35, toit: true }, B = { id: "B", nom: "Point B", niveau: -1, lu: 31, toit: false };
r = m.P.calculer(PLAN.niveauxProfondeur, A);
let e = m.P.autres([A, B], "A", r.table);
t("désaccord d'un forage lu à un autre niveau, sans moyenne : 38,5 − 31 = 7,5 m plus haut", e.length === 1 && e[0].f.id === "B" && e[0].ecart === 7.5 && r.table["0"] === -37, e);
t("accord : zéro", m.P.autres([Object.assign({}, B, { lu: 38.5 })], "A", r.table)[0].ecart === 0);

// ── 5. Noter, caler, annuler ──────────
m = monter({ scale: 12 }, PLAN);
const p1 = { fx: 0.2, fy: 0.3 }, p2 = { fx: 0.6, fy: 0.1 };
t("rien de calé au départ", json(m.w.getPlanCalageForage()) === json({ lus: [], sert: null, annulable: false }));
m.w.noterForageLu(null, B);
t("noter un forage ne change aucune profondeur", !("niveauxProfondeur" in m.prefs()) && m.w.getPlanCalageForage().lus.length === 1 && m.w.getPlanCalageForage().sert === null);
m.w.calerPlanSurForage(null, r.table, p1, A);
let c = m.w.getPlanCalageForage();
t("calé : sols, point et forage qui sert posés, événement émis, autres préférences gardées", m.w.getPlanProfondeurs()["0"] === -37 && json(m.w.getPlanPointSol()) === json(p1) &&
  c.sert === "A" && c.annulable && c.lus.length === 2 && m.evts.indexOf("kta:niveauxVerticauxChange") >= 0 && m.prefs().scale === 12, [c, m.prefs()]);
m.w.calerPlanSurForage(null, r.table, p1, A);
t("la même chose validée deux fois : l'état d'avant n'est pas perdu", m.w.annulerCalageForage() && !("niveauxProfondeur" in m.prefs()) && m.w.getPlanPointSol() === null &&
  m.w.getPlanProfondeurs()["0"] === -20, m.prefs());
c = m.w.getPlanCalageForage();
t("annulé : ce qui a été lu reste noté, plus rien ne sert ni ne s'annule", c.lus.length === 2 && c.sert === null && !c.annulable && !m.w.annulerCalageForage(), c);
m.w.setPlanPointSol(null, p2);
m.w.calerPlanSurForage(null, r.table, p1, A);
const rb = m.P.calculer(m.w.getPlanProfondeurs(), B);
m.w.calerPlanSurForage(null, rb.table, p2, B);
t("second forage : c'est lui qui sert, calé depuis le réglage en cours", m.w.getPlanCalageForage().sert === "B" && m.w.getPlanProfondeurs()["-1"] === -31 && m.w.getPlanProfondeurs()["0"] === -29.5);
m.w.annulerCalageForage();
t("annuler rend le premier forage, ses sols et son point", m.w.getPlanCalageForage().sert === "A" && m.w.getPlanProfondeurs()["0"] === -37 && json(m.w.getPlanPointSol()) === json(p1), m.prefs());
m.w.calerPlanSurForage(null, rb.table, p2, B);
m.w.setPlanProfondeurs(null, Object.assign({}, rb.table, { "0": -28 }));
c = m.w.getPlanCalageForage();
t("saisie faite ensuite dans les Réglages : elle gagne, l'annuler n'est plus proposé", c.sert === null && !c.annulable && !m.w.annulerCalageForage() && m.w.getPlanProfondeurs()["0"] === -28, c);
m = monter(null, PLAN);
m.w.calerPlanSurForage(null, r.table, p1, A);
m.w.setPlanPointSol(null, p2);
m.w.annulerCalageForage();
t("point changé depuis : annuler ne l'efface pas", json(m.w.getPlanPointSol()) === json(p2) && m.w.getPlanProfondeurs()["0"] === -20);
m = monter({ calageForage: { lus: [null, { id: 3 }, { id: "x", niveau: 0, lu: -4 }, A], sert: "A" } }, PLAN);
c = m.w.getPlanCalageForage();
t("préférence abîmée : lue sans erreur, rien d'inventé", c.lus.length === 1 && c.sert === null && !c.annulable, c);

// ── 6. Ce que l'écran promet ──────────
const champ = (CODE.match(/name="kta-calage-lu"[^\n]*/) || [""])[0];
const vds = [{ toit: 5, sol: 5.6, sorte: "vide" }, { toit: 12, sol: 14, sorte: "vide" }, { toit: 19, sol: 21.5, sorte: "carriere" }];
let pr = m.P.proposer(vds, -20);
t("vides décrits : celui dont le sol est le plus proche du réglage, le trop mince mis à part", pr.l.length === 2 && pr.choix === 1 && pr.minces.length === 1 && m.P.proposer(vds, -13).choix === 0, pr);
pr = m.P.proposer(vds, null);
t("niveau sans sol : le premier vide ; rien ou trop mince : rien de proposé", pr.choix === 0 && m.P.proposer([], -20).choix === -1 && m.P.proposer(vds.slice(0, 1), -20).choix === -1);
t("champ rempli par la lecture de l'utilisateur ou par un vide décrit, jamais par la profondeur atteinte", /value="' \+ esc\(lu \? /.test(champ) && !/prof/.test(champ) &&
  !/lu: (o|p)\.prof/.test(CODE) && (CODE.match(/champ\.value = /g) || []).length === 1 && /champ\.value = String\(Math\.round\(\(coche\("kta-calage-mode"\) === "toit" \? v\.toit : v\.sol\)/.test(CODE), champ);
t("ce que l'utilisateur a lu ou saisi passe avant la proposition", /let props = null, auto = !lu0;/.test(CODE) && /if \(e\.target === champ\) auto = false;/.test(CODE) && /const v = auto && props/.test(CODE));
t("toit ou sol : aucun choix d'avance sans vide décrit", /lu \? \(lu\.toit \? "toit" : "sol"\) : ""\)/.test(CODE));
t("un seul endroit pose les profondeurs, derrière le bouton", (CODE.match(/calerPlanSurForage\(/g) || []).length === 1 && !/setPlanProfondeurs|setPlanHauteurs/.test(CODE) &&
  /delegate\(c, "click", "\[data-calage\]"[\s\S]*calerPlanSurForage\(/.test(CODE));
t("aperçu refait à la saisie seulement : à la perte du focus, WebKit perdrait le clic sur « Valider »", /f\.on\(c, "input", function/.test(CODE) && !/"change", maj/.test(CODE));
t("une seule demande, au bouton, porte ouverte, pour le carreau et jamais le forage", (CODE.match(/S\.couches\(/g) || []).length === 1 && /S\.couches\(S\.carreau\(o\), ctrl\.signal\)/.test(CODE) &&
  (CODE.match(/demander\(/g) || []).length === 1 && /=== "demander"\) \{ demander\(this\); return; \}/.test(CODE) && /if \(S\.raison\(\)\) return intro;/.test(CODE));
t("aucune autre requête, aucun lien vers un autre site", !/fetch\(|XMLHttpRequest|S\.(chercher|altitude|profil)\(|https?:\/\//.test(CODE.replace(/^\/\*![\s\S]*?\*\//, "")));
// Clés composées : lieu (pres, dedans) + « SansSol », et « Mono » sur un plan à un niveau.
const cites = Array.from(CODE.matchAll(/"([a-z][\w.]*)"/gi), function (x) { return x[1]; })
  .concat("dedansMono", "presMono", "dedansSansSol", "presSansSol", "dedansSansSolMono", "presSansSolMono", "luToitMono", "luSolMono", "descendMono", "monteMono", "faitMono");
const directes = Array.from(CODE.matchAll(/\b_t\((?:[^()"]*\? )?"([\w.]+)"/g), function (x) { return x[1]; });
["fr", "en", "es"].forEach(function (lg) {
  const d = JSON.parse(lire("lang/" + lg + ".json")), x = function (k) { return d["calforage." + k] || ""; };
  const manque = directes.filter(function (k) { return !x(k); });
  const morts = Object.keys(d).filter(function (k) { return /^calforage\./.test(k) && cites.indexOf(k.slice(10)) < 0; });
  t(lg + " : tous les textes existent, aucun de trop", !manque.length && !morts.length, { manque: manque, morts: morts });
  t(lg + " : textes d'un plan à un niveau, sans numéro ni pluriel de niveau", Object.keys(d).filter(function (k) { return /^calforage\..*Mono$/.test(k); }).every(function (k) {
    return !/\{niveau\}|niveau|level|nivel/i.test(d[k]);
  }));
  t(lg + " : la fenêtre dit que la profondeur atteinte n'est pas celle du vide", /traverser|gone through|atravesar/.test(x("intro")) && /\{m\}/.test(x("intro")), x("intro"));
});
console.log(ko ? "\n⛔ calage sur un forage : " + ko + " contrôle(s) en échec" : "\n🎉 calage sur un forage : les écarts tiennent, rien ne change sans Valider");
process.exit(ko ? 1 : 0);
