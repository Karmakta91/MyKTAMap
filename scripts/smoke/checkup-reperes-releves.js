#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-reperes-releves.js — checkup (Playwright, pas un hook pré-commit) : repères relevés (js/reperesReleves.js)
// joués comme l'utilisateur, sous chaque moteur de KTA_MOTEURS (Chromium et WebKit)
// =====================================================================
// Relevé fictif seulement (plan synthétique servi par server.js quand data/test manque), calage FICTIF en mer (près de
// 0° N, 20° O), GPS de l'appareil simulé (navigator.geolocation remplacé avant le chargement). Parcours :
//   1. ancien plan sans fichier : aucune requête vers kta-reperes.json, liste vide, fiche sans avertissement ;
//   2. « Relever ma position » depuis la fiche d'un POI : GPS instable (±40 m) → pas d'enregistrement, précision
//      affichée, « Garder quand même » ; puis GPS stable (3 relevés à ±4 m) sur le POI déjà repéré → question
//      « Remplacer le relevé du … (±40 m) par celui-ci (±4 m) ? » : Oui = même uid, toujours 1 repère ; Non = rien ;
//   3. avertissement de la fiche : au-delà de précision + 10 m oui, en deçà non (DMS, décimal) ;
//   3 bis. relevé loin du plan (GPS à 40 km, saisie DMS) : question, « Ne pas enregistrer » par défaut (rien d'écrit,
//      la saisie reste ouverte), « Enregistrer quand même » écrit ; croix des fenêtres en haut à droite à 390 px ;
//   4. fenêtre des Réglages : export JSON relu, import (fusion par uid, doublons d'un même POI fusionnés), retirer,
//      vider (confirmation) ;
//   5. la liste tient au rechargement de la page ;
//   5 bis. lecture seule : relever, importer, retirer, vider refusés ; fiche d'un POI en vue 3D (Chromium : WebGL)
//      redessinée après un relevé fait depuis elle (avertissement d'écart) ;
//   5 ter. point supprimé : son repère est gardé (le toast le dit), en tête de la fenêtre « 1 repère sans point »,
//      libellé « Point supprimé » ; annuler la suppression rétablit le lien ; un point masqué (autre niveau) n'est
//      jamais compté ; un uid inconnu sans trace → « Point introuvable » ; « Rattacher à un point » : fenêtre mise de
//      côté, fiche d'un point déjà repéré touchée → question de remplacement, Oui → le repère lui est lié (nouvelle
//      date), l'ancien sort ;
//   6. plan ZIP local avec fichier : liste du plan lue ; « Mettre à jour le plan » refusé sans rien à verser, ouvert
//      quand seuls des repères de la session sont à verser (étape suivante → Générateur) ; Générateur (mise à jour) :
//      fusion d'office avec la session, Importer, ZIP généré qui contient le fichier et le déclare ; Vider ; plan non
//      calé : un relevé à 40 km s'enregistre sans question.
// Usage : NODE_PATH=<node_modules de scripts/smoke> SMOKE_PORT=8796 node scripts/smoke/checkup-reperes-releves.js
// Doc : docs/architecture/data-formats.md § Repères relevés, vue-osm.md § Repères relevés
// =====================================================================
"use strict";

const fs = require("fs");
const lancerNavigateur = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const PLAN = "Relevé fictif de test";
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};

const problemes = [];
let moteurCourant = "";
function pb(msg) { problemes.push("[" + moteurCourant + "] " + msg); console.log("  ❌ " + msg); }
function ok(msg) { console.log("  ✅ " + msg); }
function verifier(cond, msg, detail) {
  if (cond) ok(msg); else pb(msg + (detail !== undefined ? " — " + JSON.stringify(detail) : ""));
}

// GPS simulé : watchPosition garde ses rappels, __gpsPousser(lat, lng, acc) les appelle.
function gpsSimule() {
  const rappels = new Map();
  let n = 0;
  const faux = {
    watchPosition: function (ok) { n++; rappels.set(n, ok); return n; },
    clearWatch: function (i) { rappels.delete(i); },
    getCurrentPosition: function (ok) { ok({ coords: { latitude: 0, longitude: -20, accuracy: 50 } }); }
  };
  try { Object.defineProperty(navigator, "geolocation", { value: faux, configurable: true }); } catch (e) { /* rien */ }
  window.__gpsPousser = function (lat, lng, acc) {
    rappels.forEach(function (f) { f({ coords: { latitude: lat, longitude: lng, accuracy: acc } }); });
  };
  window.__gpsSuivis = function () { return rappels.size; };
}

async function ouvrirPlanServeur(page) {
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
  await page.getByText(PLAN, { exact: false }).first().click();
  await attendre(page, function () { return !!window.map && !!window.PLAN_CONFIG && !!window.KtaReperes; }, 90000);
  await page.waitForTimeout(2000);
  await page.evaluate(function () { return window.KtaReperes.pret(); });
}

function calerEnMer(page) {
  return page.evaluate(function () {
    const W = window.APP_CONFIG.imageWidth, H = window.APP_CONFIG.imageHeight, k = 0.25, KE = window.KmzExport;
    const gps = function (x, y) { return Object.assign({ x: x, y: y }, KE.decalerGps(0.02, -20.0, x * k, -y * k)); };
    KE.setCalibration(window._currentLoadedPlanId, { pointA: gps(W * 0.1, H * 0.9), pointB: gps(W * 0.9, H * 0.1),
                                                     modele: KE.MODELE_LOCAL });
  });
}

// Deux POI de session au centre du plan.
function poserPoi(page) {
  return page.evaluate(function () {
    const W = window.APP_CONFIG.imageWidth, H = window.APP_CONFIG.imageHeight;
    const mk = function (uid, nom, dx) {
      return { id: nom, nom: nom, uid: uid, updatedAt: 1, x: Math.round(W / 2) + dx, y: Math.round(H / 2), tags: ["default"] };
    };
    window.setEditorPoints((window.getEditorPoints() || []).concat([mk("pt_ckrp_1", "Puits fictif un", 0),
      mk("pt_ckrp_2", "Puits fictif deux", 120)]));
    window.map.setView(window.convertCoord(W / 2, H / 2), 0, { animate: false });
    return true;
  });
}

// Position déduite du calage pour un POI, décalée de `nord` mètres.
function gpsDecale(page, uid, nord) {
  return page.evaluate(function (a) {
    const p = window.getEditorPoints().find(function (o) { return o.uid === a.uid; });
    const KE = window.KmzExport, t = KE.buildTransformCalib(window.OsmView.getGeorefEffectif());
    const g = KE.planToGps(t, p.x, p.y);
    return KE.decalerGps(g.lat, g.lng, 0, a.nord);
  }, { uid: uid, nord: nord });
}

async function ouvrirFiche(page, uid) {
  await page.evaluate(function () { window.map.closePopup(); });
  await page.waitForTimeout(300);
  await page.evaluate(function (u) {
    const p = window.getEditorPoints().find(function (o) { return o.uid === u; });
    const ll = window.convertCoord(p.x, p.y);
    window.layerEditor.eachLayer(function (l) {
      if (l.getLatLng && l.getLatLng().equals(window.L.latLng(ll))) l.openPopup();
    });
  }, uid);
  await page.waitForTimeout(500);
  return page.evaluate(function () {
    const f = document.querySelector(".leaflet-popup .kta-popup-point");
    if (!f) return null;
    const av = f.querySelector("[data-kta-reperes-avert]");
    return { bouton: !!f.querySelector('[data-kta-act="repere-relever"]'), avert: av ? av.textContent.trim() : null };
  });
}

async function cliquerRelever(page) {
  await page.evaluate(function () { document.querySelector('.leaflet-popup [data-kta-act="repere-relever"]').click(); });
  await page.waitForTimeout(300);
}
function nbReperes(page) { return page.evaluate(function () { return window.KtaReperes.liste().length; }); }
async function cliquerOui(page) {
  await attendre(page, function () { return !!document.getElementById("kta-confirm-oui"); }, 10000);
  await page.waitForTimeout(600);   // garde anti-double-clic de ktaConfirm
  await page.evaluate(function () { document.getElementById("kta-confirm-oui").click(); });
  await page.waitForTimeout(400);
}
async function saisir(page, uid, texte, precision) {
  await ouvrirFiche(page, uid);
  await cliquerRelever(page);
  await page.click('#kta-reperes-releve [data-reperes-onglet="saisie"]');
  await page.fill('#kta-reperes-releve [data-reperes-champ="coords"]', texte);
  await page.fill('#kta-reperes-releve [data-reperes-champ="precision"]', precision === null ? "" : String(precision));
  await page.click('#kta-reperes-releve [data-reperes="enregistrer"]');
  await page.waitForTimeout(400);
}
// Question en cours (#kta-reperes-confirm) : texte, boutons, élément qui a le focus.
async function question(page) {
  await attendre(page, function () { return !!document.getElementById("kta-reperes-confirm"); }, 10000).catch(function () {});
  await page.waitForTimeout(100);
  return page.evaluate(function () {
    const q = document.getElementById("kta-reperes-confirm");
    if (!q) return null;
    const txt = function (id) { const b = document.getElementById(id); return b ? b.textContent.trim() : null; };
    return { texte: q.textContent.replace(/\s+/g, " "), oui: txt("kta-confirm-oui"), non: txt("kta-confirm-non"),
             autre: txt("kta-confirm-autre"), focus: document.activeElement ? document.activeElement.id : null };
  });
}
async function cliquerBouton(page, id) {
  await page.waitForTimeout(600);   // garde anti-double-clic de ktaConfirm
  await page.evaluate(function (i) { document.getElementById(i).click(); }, id);
  await page.waitForTimeout(400);
}
async function releverGps(page, uid, g, acc) {
  await ouvrirFiche(page, uid);
  await cliquerRelever(page);
  for (let i = 0; i < 3; i++) {
    await page.evaluate(function (a) { window.__gpsPousser(a.g.lat + a.i * 0.000001, a.g.lng, a.acc); }, { g: g, i: i, acc: acc });
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(300);
}
function repereDe(page, poi) {
  return page.evaluate(function (p) {
    const l = window.KtaReperes.liste().filter(function (r) { return r.poi === p; });
    return { n: l.length, r: l[0] || null, total: window.KtaReperes.liste().length };
  }, poi);
}
// Croix de la fenêtre `id` : dans le coin haut droit de sa boîte, à droite du titre.
function croix(page, id) {
  return page.evaluate(function (i) {
    const m = document.getElementById(i);
    if (!m) return null;
    const b = m.querySelector(".kta-readme-modal-boite").getBoundingClientRect();
    const x = m.querySelector(".kta-panneau-close").getBoundingClientRect();
    const t = m.querySelector(".kta-readme-modal-titre").getBoundingClientRect();
    return { droite: Math.round(b.right - x.right), haut: Math.round(x.top - b.top), apresTitre: x.left >= t.right - 1,
             boite: Math.round(b.width) };
  }, id);
}
function dms(g) {
  const f = function (v, pos, neg) {
    const av = Math.abs(v), d = Math.floor(av), m = Math.floor((av - d) * 60), s = ((av - d) * 60 - m) * 60;
    return d + "°" + m + "'" + s.toFixed(4) + "\"" + (v < 0 ? neg : pos);
  };
  return f(g.lat, "N", "S") + " " + f(g.lng, "E", "O");
}

async function suite(nav) {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const erreurs = [], requetes = [];
  page.on("pageerror", function (e) { erreurs.push(String(e)); });
  page.on("request", function (r) { if (/kta-reperes\.json/.test(r.url())) requetes.push(r.url()); });
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { if (localStorage.getItem(k) === null) localStorage.setItem(k, ls[k]); } catch (e) {} }
  }, LS_PREGATES);
  await page.addInitScript(gpsSimule);

  // ── 1. Ancien plan sans fichier ──
  await ouvrirPlanServeur(page);
  verifier((await nbReperes(page)) === 0 && requetes.length === 0 &&
    !(await page.evaluate(function () { return "reperesReleves" in window.PLAN_CONFIG; })),
    "ancien plan : aucune requête vers le fichier, liste vide, plan-config inchangé", requetes);
  await calerEnMer(page);
  await poserPoi(page);
  await page.waitForTimeout(500);
  let f = await ouvrirFiche(page, "pt_ckrp_1");
  verifier(f && f.bouton && f.avert === null, "fiche d'un POI : bouton « Relever ma position », aucun avertissement", f);

  // ── 2. GPS instable puis « Garder quand même » ──
  const avantPoi = await page.evaluate(function () { return JSON.stringify(window.getEditorPoints().find(function (o) { return o.uid === "pt_ckrp_1"; })); });
  await cliquerRelever(page);
  const g30 = await gpsDecale(page, "pt_ckrp_1", 30);
  const ouvert = await page.evaluate(function () { return { fen: !!document.getElementById("kta-reperes-releve"), suivis: window.__gpsSuivis() }; });
  verifier(ouvert.fen && ouvert.suivis === 1, "fenêtre de relevé ouverte, GPS de l'appareil suivi", ouvert);
  for (let i = 0; i < 4; i++) {
    await page.evaluate(function (g) { window.__gpsPousser(g.lat, g.lng, 40); }, g30);
    await page.waitForTimeout(100);
  }
  const instable = await page.evaluate(function () {
    const m = document.getElementById("kta-reperes-releve");
    return { etat: m.querySelector('[data-reperes-zone="gps-etat"]').textContent,
             garder: !m.querySelector('[data-reperes="garder"]').disabled, n: window.KtaReperes.liste().length };
  });
  verifier(instable.n === 0 && /40/.test(instable.etat) && instable.garder,
    "GPS instable (±40 m) : rien d'enregistré, précision affichée en direct, « Garder quand même » actif", instable);
  await page.click('#kta-reperes-releve [data-reperes="garder"]');
  await page.waitForTimeout(400);
  const garde = await page.evaluate(function () {
    const l = window.KtaReperes.liste();
    return { n: l.length, r: l[0], fen: !!document.getElementById("kta-reperes-releve"), suivis: window.__gpsSuivis() };
  });
  verifier(garde.n === 1 && garde.r.poi === "pt_ckrp_1" && garde.r.precision === 40 && garde.r.source === "gps" &&
    /^rp_/.test(garde.r.uid) && !garde.fen && garde.suivis === 0,
    "« Garder quand même » : repère lié au POI, ±40 m, source gps, fenêtre fermée, GPS arrêté", garde);
  f = await ouvrirFiche(page, "pt_ckrp_1");
  verifier(f && f.avert === null, "écart 30 m pour une précision de 40 m : pas d'avertissement (en deçà du seuil)", f);

  // GPS stable : enregistré seul au troisième relevé à ±4 m.
  await cliquerRelever(page);
  const pas = [[4, 0], [3.5, 0.000002], [4, -0.000002]];
  for (let i = 0; i < pas.length; i++) {
    await page.evaluate(function (a) { window.__gpsPousser(a.g.lat + a.d, a.g.lng, a.acc); }, { g: g30, d: pas[i][1], acc: pas[i][0] });
    await page.waitForTimeout(150);
    if (i === 1) {
      verifier((await nbReperes(page)) === 1 && await page.evaluate(function () { return !!document.getElementById("kta-reperes-releve"); }),
        "GPS stable : pas encore enregistré après 2 relevés");
    }
  }
  await page.waitForTimeout(400);
  // Le POI a déjà son repère (±40 m) : un relevé de plus le remplace, après question.
  let q = await question(page);
  verifier(q && /±40 m/.test(q.texte) && /±4 m/.test(q.texte) && q.oui === "Remplacer" &&
    (await nbReperes(page)) === 1, "GPS stable sur un POI déjà repéré : « Remplacer le relevé du … (±40 m) par celui-ci (±4 m) ? », rien d'écrit avant", q);
  if (q) await cliquerBouton(page, "kta-confirm-oui");
  const stable = await page.evaluate(function () {
    const l = window.KtaReperes.liste();
    const r = l[0];
    const p = window.getEditorPoints().find(function (o) { return o.uid === "pt_ckrp_1"; });
    const av = document.querySelector(".leaflet-popup [data-kta-reperes-avert]");
    return { n: l.length, r: r, fen: !!document.getElementById("kta-reperes-releve"), poi: JSON.stringify(p),
             avert: av ? av.textContent.trim() : null, attendu: window.I18n.t("reperes.fiche.ecart", { d: window.formatDistance(30, 0) }) };
  });
  verifier(stable.n === 1 && stable.r && stable.r.uid === garde.r.uid && stable.r.precision === 4 &&
    stable.r.updatedAt > garde.r.updatedAt && !stable.fen,
    "Oui : le repère est mis à jour (même uid, nouvelle version, ±4 m), toujours 1 repère, fenêtre fermée", stable);
  verifier(stable.poi === avantPoi, "le POI n'a pas changé (le relevé n'écrit que dans la liste)");
  verifier(stable.avert === stable.attendu, "fiche rafraîchie : « Repère relevé à 30 m de la position du plan »", stable);
  // Non : rien n'est écrit.
  const g31 = await gpsDecale(page, "pt_ckrp_1", 31);
  await releverGps(page, "pt_ckrp_1", g31, 3);
  q = await question(page);
  if (q) await cliquerBouton(page, "kta-confirm-non");
  const refuse = await page.evaluate(function () {
    const l = window.KtaReperes.liste();
    return { n: l.length, r: l[0], fen: !!document.getElementById("kta-reperes-releve"), suivis: window.__gpsSuivis() };
  });
  verifier(q && refuse.n === 1 && refuse.r.precision === 4 && refuse.r.updatedAt === stable.r.updatedAt && !refuse.fen &&
    refuse.suivis === 0, "Non : rien n'est écrit (±4 m gardé), fenêtre fermée, GPS arrêté", refuse);

  // ── 3. Seuil, saisie manuelle (DMS puis décimal) ──
  const g5 = await gpsDecale(page, "pt_ckrp_2", 5);
  await saisir(page, "pt_ckrp_2", dms(g5), null);
  f = await ouvrirFiche(page, "pt_ckrp_2");
  verifier((await nbReperes(page)) === 2 && f && f.avert === null, "saisie DMS à 5 m, sans précision : enregistrée, pas d'avertissement", f);
  await saisir(page, "pt_ckrp_2", "abc", null);
  const refus = await page.evaluate(function () {
    const e = document.querySelector('#kta-reperes-releve [data-reperes-zone="saisie-err"]');
    return e && !e.hidden ? e.textContent : null;
  });
  verifier(refus && (await nbReperes(page)) === 2, "saisie illisible : refusée avec un message, rien d'enregistré", refus);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  verifier(!(await page.evaluate(function () { return !!document.getElementById("kta-reperes-releve"); })), "Échap ferme la fenêtre de relevé");
  const g16 = await gpsDecale(page, "pt_ckrp_2", 16);
  await saisir(page, "pt_ckrp_2", g16.lat.toFixed(9) + ", " + g16.lng.toFixed(9), 5);
  q = await question(page);
  verifier(q && /précision inconnue/.test(q.texte) && /±5 m/.test(q.texte), "saisie sur un POI repéré : même question (précision inconnue → ±5 m)", q);
  if (q) await cliquerBouton(page, "kta-confirm-oui");
  f = await ouvrirFiche(page, "pt_ckrp_2");
  verifier((await nbReperes(page)) === 2 && f && f.avert && /16/.test(f.avert),
    "décimal à 16 m, précision 5 m, remplacé : avertissement (au-delà de 15 m), toujours 2 repères", f);
  const g14 = await gpsDecale(page, "pt_ckrp_2", 14);
  await saisir(page, "pt_ckrp_2", g14.lat.toFixed(9) + ", " + g14.lng.toFixed(9), 5);
  if (await question(page)) await cliquerBouton(page, "kta-confirm-oui");
  f = await ouvrirFiche(page, "pt_ckrp_2");
  verifier((await nbReperes(page)) === 2 && f && f.avert === null, "relevé remplacé à 14 m, précision 5 m : plus d'avertissement", f);

  // ── 3 bis. Relevé loin du plan ──
  const gLoin = await gpsDecale(page, "pt_ckrp_1", 40000);
  const avantLoin = await repereDe(page, "pt_ckrp_1");
  await releverGps(page, "pt_ckrp_1", gLoin, 4);
  q = await question(page);
  verifier(q && /(39|40)[.,]\d\d km/.test(q.texte) && q.oui === "Ne pas enregistrer" && q.focus === "kta-confirm-oui" &&
    q.autre === "Enregistrer quand même" && q.non === null && (await nbReperes(page)) === 2,
    "GPS stable à 40 km : « Tu sembles être à ~40 km du plan… », « Ne pas enregistrer » par défaut, rien d'écrit avant", q);
  if (q) await cliquerBouton(page, "kta-confirm-oui");
  let loin = await repereDe(page, "pt_ckrp_1");
  verifier(loin.n === 1 && loin.total === 2 && loin.r.updatedAt === avantLoin.r.updatedAt &&
    !(await page.evaluate(function () { return !!document.getElementById("kta-reperes-releve"); })),
    "« Ne pas enregistrer » : rien d'écrit, fenêtre de relevé fermée", loin);
  await releverGps(page, "pt_ckrp_1", gLoin, 4);
  if (await question(page)) await cliquerBouton(page, "kta-confirm-autre");
  q = await question(page);
  verifier(q && q.oui === "Remplacer", "« Enregistrer quand même » : puis la question de remplacement (POI déjà repéré)", q);
  if (q) await cliquerBouton(page, "kta-confirm-oui");
  loin = await repereDe(page, "pt_ckrp_1");
  verifier(loin.n === 1 && loin.total === 2 && loin.r.uid === avantLoin.r.uid && Math.abs(loin.r.lat - gLoin.lat) < 1e-4,
    "« Enregistrer quand même » + Remplacer : le relevé lointain est écrit (même uid)", loin);
  const gLoin2 = await gpsDecale(page, "pt_ckrp_2", -40000);
  const avantDms = await repereDe(page, "pt_ckrp_2");
  await saisir(page, "pt_ckrp_2", dms(gLoin2), 3);
  q = await question(page);
  verifier(q && /km/.test(q.texte) && q.focus === "kta-confirm-oui", "saisie DMS à 40 km : même question", q);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  const apresDms = await page.evaluate(function () {
    return { fen: !!document.getElementById("kta-reperes-releve"), question: !!document.getElementById("kta-reperes-confirm") };
  });
  verifier(!apresDms.question && apresDms.fen && (await repereDe(page, "pt_ckrp_2")).r.updatedAt === avantDms.r.updatedAt,
    "Entrée (défaut « Ne pas enregistrer ») : rien d'écrit, la saisie reste ouverte pour corriger", apresDms);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // Croix des deux fenêtres au téléphone (390 px) : coin haut droit, à droite du titre.
  await page.evaluate(function () { window.map.closePopup(); });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await page.evaluate(function () { window.KtaReperes.ouvrirReleve("pt_ckrp_1"); });
  await page.waitForTimeout(300);
  const xr = await croix(page, "kta-reperes-releve");
  await page.evaluate(function () { window.KtaReperes.fermerReleve(); window.KtaReperes.ouvrirFenetre(); });
  await page.waitForTimeout(300);
  const xf = await croix(page, "kta-reperes-modal");
  await page.evaluate(function () { window.KtaReperes.fermerFenetre(); });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForTimeout(400);
  const coin = function (x) { return x && x.droite >= 0 && x.droite <= 24 && x.haut >= 0 && x.haut <= 24 && x.apresTitre; };
  verifier(coin(xr) && coin(xf), "390 px : la croix des fenêtres « Relever ma position » et « Repères relevés » est en haut à droite",
    { releve: xr, fenetre: xf });

  // ── 4. Fenêtre : bouton des Réglages, export, import, retirer, vider ──
  const lanceur = await page.evaluate(function () { return /cfg_reperes_open/.test(window._renderCfgGeorefLanceur()); });
  verifier(lanceur, "Réglages du plan › Géoréférencement : bouton « Repères relevés »");
  await page.evaluate(function () { window.KtaReperes.ouvrirFenetre(); });
  await page.waitForTimeout(300);
  const fen = await page.evaluate(function () {
    const m = document.getElementById("kta-reperes-modal");
    return m ? { lignes: m.querySelectorAll("[data-reperes-ligne]").length, svg: m.querySelectorAll("svg").length,
      nombre: m.querySelector('[data-reperes-zone="nombre"]').textContent } : null;
  });
  verifier(fen && fen.lignes === 2 && fen.svg >= 4 && /2/.test(fen.nombre), "fenêtre : 2 repères listés (un par POI), icônes SVG", fen);
  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 10000 }),
    page.click('#kta-reperes-modal [data-reperes="exporter"]')
  ]);
  const exp = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
  verifier(exp.format === "myktamap-reperes-releves" && exp.version === 1 && exp.reperes.length === 2 &&
    exp.reperes.every(function (r) { return r.uid && Number.isFinite(r.lat) && Number.isFinite(r.x); }) &&
    /^reperes-releves_/.test(dl.suggestedFilename()), "export JSON : format, version, 2 repères complets", dl.suggestedFilename());
  const modifie = Object.assign({}, exp.reperes[0], { updatedAt: Date.now() + 60000, precision: 2 });
  // Deux repères pour un même POI dans le fichier, et un doublon plus ancien d'un POI déjà repéré.
  const dupA = Object.assign({}, exp.reperes[1], { uid: "rp_ckrp_dup_a", poi: "pt_ckrp_importe", updatedAt: Date.now() });
  const dupB = Object.assign({}, dupA, { uid: "rp_ckrp_dup_b", updatedAt: Date.now() + 1000, precision: 7 });
  const vieux = Object.assign({}, exp.reperes[1], { uid: "rp_ckrp_vieux", updatedAt: 1, precision: 99 });
  await page.setInputFiles('#kta-reperes-modal [data-reperes-champ="fichier"]', {
    name: "import.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ format: exp.format, version: 1, reperes: [modifie, dupA, dupB, vieux, { uid: "x" }] }))
  });
  await page.waitForTimeout(600);
  const imp = await page.evaluate(function (a) {
    const l = window.KtaReperes.liste();
    const get = function (u) { return l.find(function (r) { return r.uid === u; }); };
    const parPoi = {};
    l.forEach(function (r) { if (r.poi) parPoi[r.poi] = (parPoi[r.poi] || 0) + 1; });
    return { n: l.length, maj: get(a.m).precision, dupA: !!get("rp_ckrp_dup_a"), dupB: !!get("rp_ckrp_dup_b"),
             vieux: !!get("rp_ckrp_vieux"), garde: get(a.g) ? get(a.g).precision : null,
             unParPoi: Object.keys(parPoi).every(function (k) { return parPoi[k] === 1; }),
             lignes: document.querySelectorAll("#kta-reperes-modal [data-reperes-ligne]").length };
  }, { m: modifie.uid, g: exp.reperes[1].uid });
  verifier(imp.n === 3 && imp.maj === 2 && imp.dupB && !imp.dupA && !imp.vieux && imp.garde !== 99 && imp.unParPoi &&
    imp.lignes === 3, "import : fusion par uid (plus récent gagne, invalide écarté) et doublons d'un même POI fusionnés " +
    "(le plus récent reste)", imp);
  await page.click('#kta-reperes-modal [data-reperes-retirer="rp_ckrp_dup_b"]');
  await page.waitForTimeout(300);
  verifier((await nbReperes(page)) === 2, "retirer un repère : 2 restants");
  await page.evaluate(function () { window.SessionPersist.save({ force: true }); });
  await page.waitForTimeout(800);
  const enSession = await page.evaluate(function () {
    const s = window.SessionPersist.getSaved();
    return s && s.reperes ? { n: s.reperes.reperes.length, t: s.reperes.tombstones.map(function (x) { return x.uid; }).sort() } : null;
  });
  verifier(enSession && enSession.n === 2 &&
    JSON.stringify(enSession.t) === JSON.stringify(["rp_ckrp_dup_a", "rp_ckrp_dup_b", "rp_ckrp_vieux"]),
    "session : 2 repères, traces des 2 doublons écartés et du repère retiré", enSession);

  // ── 5. Rechargement ──
  await ouvrirPlanServeur(page);
  verifier((await nbReperes(page)) === 2, "rechargement de la page : les 2 repères reviennent de la session");
  // « Effacer la session » à la réouverture : les objets partent, les repères (relevés de terrain) restent.
  await attendre(page, function () { return !!document.querySelector('#kta-session-modal [data-action="clear"]'); }, 10000);
  await page.click('#kta-session-modal [data-action="clear"]');
  await page.waitForTimeout(800);
  if (await page.locator("#kta-confirm-oui").count()) await cliquerOui(page);
  await page.waitForTimeout(1500);
  const efface = await page.evaluate(function () {
    window.SessionPersist.save({ force: true });
    const s = window.SessionPersist.getSaved();
    return { pts: (window.getEditorPoints() || []).length, n: window.KtaReperes.liste().length,
             modale: !!document.getElementById("kta-session-modal"), slot: s && s.reperes ? s.reperes.reperes.length : 0 };
  });
  verifier(efface.pts === 0 && efface.n === 2 && efface.slot === 2 && !efface.modale,
    "« Effacer la session » : POI de session effacés, les 2 repères restent (et sont réécrits dans la session)", efface);
  await page.evaluate(function () { window.KtaReperes.ouvrirFenetre(); });
  await page.waitForTimeout(300);
  await page.click('#kta-reperes-modal [data-reperes="vider"]');
  const txtVider = await page.evaluate(function () {
    const b = document.getElementById("kta-reperes-confirm");
    return b ? b.textContent.replace(/\s+/g, " ") : null;
  });
  verifier(txtVider && /2/.test(txtVider), "Vider : confirmation qui dit combien", txtVider);
  await cliquerOui(page);
  verifier((await nbReperes(page)) === 0, "Vider confirmé : liste vide");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // ── 5 bis. Lecture seule, puis fiche en vue 3D ──
  await poserPoi(page);
  await page.waitForTimeout(500);
  const lecture = await page.evaluate(function () {
    const vrai = window.ktaEditionRefusee;
    window.ktaEditionRefusee = function () { return true; };
    const R = window.KtaReperes;
    R.ouvrirFenetre();
    const fen = document.getElementById("kta-reperes-modal");
    const imp = fen.querySelector('[data-reperes="importer"]');
    let ouvert = false;
    const champ = fen.querySelector('[data-reperes-champ="fichier"]');
    champ.addEventListener("click", function (e) { ouvert = true; e.preventDefault(); });
    const grise = imp.disabled;
    imp.disabled = false; imp.click();
    const p = window.getEditorPoints().find(function (o) { return o.uid === "pt_ckrp_1"; });
    const bouton = R.htmlBoutonFiche(p);
    R.fermerFenetre();
    window.ktaEditionRefusee = vrai;
    return { grise: grise, ouvert: ouvert, bouton: bouton, n: R.liste().length };
  });
  verifier(lecture.grise && !lecture.ouvert && lecture.bouton === "" && lecture.n === 0,
    "🔒 lecture seule : Importer grisé et refusé (sélecteur de fichier jamais ouvert), pas de bouton « Relever » dans la fiche", lecture);
  if (moteurCourant === "chromium") {
    const v3 = await page.evaluate(async function () {
      await window.ktaChargerVue3D();
      const K = window.KtaVue3D, sc = window.APP_CONFIG.scale;
      const p = window.getEditorPoints().find(function (o) { return o.uid === "pt_ckrp_1"; });
      const ok = await K.ouvrir({ depart: { x: p.x - 4 * sc, y: p.y, cap: 90 }, distanceVue: 30 });
      if (!ok) return { ouvert: false };
      const pause = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
      let sp = null;
      for (let i = 0; i < 30 && !sp; i++) {
        await pause(200);
        sp = (K.etat().panneaux || []).filter(function (q) { return q.nom === "Puits fictif un" && q.visible; })[0] || null;
      }
      if (sp) {
        const cv = document.querySelector("#kta-vue3d canvas");
        const down = { bubbles: true, pointerId: 41, clientX: sp.ecran.x, clientY: sp.ecran.y };
        cv.dispatchEvent(new PointerEvent("pointerdown", down));
        cv.dispatchEvent(new PointerEvent("pointerup", down));
      }
      await pause(300);
      const f = document.querySelector("#kta-vue3d .kta-v3d-fiche");
      return { ouvert: true, vise: !!sp, fiche: !!K.etat().fiche,
        bouton: !!(f && f.querySelector('[data-kta-act="repere-relever"]')),
        avert: !!(f && f.querySelector("[data-kta-reperes-avert]")) };
    });
    verifier(v3.ouvert && v3.vise && v3.fiche && v3.bouton && !v3.avert,
      "vue 3D : fiche du POI ouverte, bouton « Relever ma position », pas d'avertissement", v3);
    if (v3.fiche) {
      const g40 = await gpsDecale(page, "pt_ckrp_1", 40);
      await page.evaluate(function () {
        document.querySelector('#kta-vue3d .kta-v3d-fiche [data-kta-act="repere-relever"]').click();
      });
      await page.waitForTimeout(300);
      await page.click('#kta-reperes-releve [data-reperes-onglet="saisie"]');
      await page.fill('#kta-reperes-releve [data-reperes-champ="coords"]', g40.lat.toFixed(7) + ", " + g40.lng.toFixed(7));
      await page.fill('#kta-reperes-releve [data-reperes-champ="precision"]', "");
      await page.click('#kta-reperes-releve [data-reperes="enregistrer"]');
      await page.waitForTimeout(500);
      const apres = await page.evaluate(function () {
        const f = document.querySelector("#kta-vue3d .kta-v3d-fiche");
        const av = f && f.querySelector("[data-kta-reperes-avert]");
        return { n: window.KtaReperes.liste().length, fiche: !!f, avert: av ? av.textContent.trim() : null,
          releve: !!document.getElementById("kta-reperes-releve") };
      });
      verifier(apres.n === 1 && apres.fiche && apres.avert && /40/.test(apres.avert) && !apres.releve,
        "vue 3D : après le relevé (40 m d'écart), la fiche est redessinée avec l'avertissement", apres);
    }
    await page.evaluate(function () { return window.KtaVue3D.fermer(); });
    await page.waitForTimeout(500);
  }

  // ── 5 ter. Point supprimé : repère gardé, liens morts en tête, rattacher ──
  await page.evaluate(function () {
    const R = window.KtaReperes;
    R.vider();
    const pts = window.getEditorPoints();
    // Le point 1 passe sur un autre niveau (masqué) : il reste un point, jamais « supprimé ».
    window.setEditorPoints(pts.map(function (p) { return p.uid === "pt_ckrp_1" ? Object.assign({}, p, { level: 7 }) : p; }));
    const base = { lat: 0.01, lng: -20.01, precision: 3, date: new Date().toISOString(), source: "saisie", x: 1, y: 1 };
    R.ajouter(Object.assign({ poi: "pt_ckrp_1" }, base));
    R.ajouter(Object.assign({ poi: "pt_ckrp_2" }, base));
    window.__ckrpToasts = [];
    const vrai = window.OOMGuard.showToast;
    window.OOMGuard.showToast = function (m, t) { window.__ckrpToasts.push(String(m)); return vrai.apply(this, arguments); };
  });
  const fenEtat = function () {
    return page.evaluate(function () {
      window.KtaReperes.ouvrirFenetre();
      const f = document.getElementById("kta-reperes-modal");
      const morts = f.querySelector('[data-reperes-zone="morts"]');
      const lignes = Array.prototype.map.call(f.querySelectorAll("[data-reperes-ligne]"), function (l) {
        return { nom: l.querySelector(".kta-recal-repere-nom").firstChild.textContent.trim(),
          rattacher: !!l.querySelector("[data-reperes-rattacher]") };
      });
      return { morts: morts ? morts.textContent : null, lignes: lignes };
    });
  };
  let fe = await fenEtat();
  verifier(fe.morts === null && fe.lignes.length === 2 && fe.lignes.every(function (l) { return !l.rattacher; }),
    "point sur un niveau masqué : jamais compté sans point (2 repères liés, pas d'en-tête)", fe);
  await page.evaluate(function () { window.KtaReperes.fermerFenetre(); });
  const suppr = await page.evaluate(function () {
    const p = window.getEditorPoints().find(function (o) { return o.uid === "pt_ckrp_2"; });
    window.supprimerPointEditor(p.id, p.x, p.y);
    return { toast: window.__ckrpToasts.join(" | "), garde: window.I18n.t("reperes.suppr.garde"),
      n: window.KtaReperes.liste().length, etat: window.KtaReperes.etatPoi("pt_ckrp_2") };
  });
  verifier(suppr.toast.indexOf(suppr.garde) >= 0 && suppr.n === 2 && suppr.etat === "supprime",
    "point supprimé : le repère est gardé, le toast le dit (« Son repère relevé est gardé… »)", suppr);
  fe = await fenEtat();
  verifier(fe.morts && /1/.test(fe.morts) && fe.lignes[0].nom === "Point supprimé" && fe.lignes[0].rattacher &&
    !fe.lignes[1].rattacher, "fenêtre : « 1 repère(s) sans point » en tête, « Point supprimé », bouton « Rattacher à un point »", fe);
  await page.evaluate(function () { window.KtaReperes.fermerFenetre(); window.HistoryManager.undo(); });
  await page.waitForTimeout(300);
  fe = await fenEtat();
  verifier(fe.morts === null && fe.lignes.length === 2, "suppression annulée (Historique) : le lien est rétabli", fe);
  await page.evaluate(function () {
    window.KtaReperes.fermerFenetre();
    window.KtaReperes.ajouter({ poi: "pt_ckrp_absent", lat: 0.01, lng: -20.01, precision: 3, source: "saisie", x: 1, y: 1 });
    const p = window.getEditorPoints().find(function (o) { return o.uid === "pt_ckrp_2"; });
    window.supprimerPointEditor(p.id, p.x, p.y);
  });
  fe = await fenEtat();
  verifier(fe.morts && /2/.test(fe.morts) && fe.lignes.some(function (l) { return l.nom === "Point introuvable"; }) &&
    fe.lignes.some(function (l) { return l.nom === "Point supprimé"; }),
    "uid inconnu sans trace de suppression : « Point introuvable » (jamais « supprimé »)", fe);
  // Rattacher le repère du point supprimé au point 1 (ramené au niveau visible pour toucher sa fiche).
  await page.evaluate(function () {
    window.setEditorPoints(window.getEditorPoints().map(function (p) {
      if (p.uid !== "pt_ckrp_1") return p;
      const c = Object.assign({}, p); delete c.level; return c;
    }));
  });
  const avantRat = await page.evaluate(function () {
    const r = window.KtaReperes.liste().find(function (x) { return x.poi === "pt_ckrp_2"; });
    const b = document.querySelector('#kta-reperes-modal [data-reperes-rattacher="' + r.uid + '"]');
    b.click();
    return { uid: r.uid, upd: r.updatedAt, cache: document.getElementById("kta-reperes-modal").style.display === "none",
      bandeau: !!document.getElementById("kta-reperes-rattacher") };
  });
  verifier(avantRat.cache && avantRat.bandeau, "Rattacher : fenêtre mise de côté, bandeau « Touche sur la carte le point… »", avantRat);
  await page.waitForTimeout(50);
  const ancienP1 = await repereDe(page, "pt_ckrp_1");
  await ouvrirFiche(page, "pt_ckrp_1");
  // Le point 1 a déjà son repère : question de remplacement, Oui.
  const qRat = await question(page);
  verifier(qRat && qRat.oui === "Remplacer" && /±3 m/.test(qRat.texte),
    "fiche d'un point déjà repéré touchée : « Remplacer le relevé du … ? »", qRat);
  if (qRat) await cliquerBouton(page, "kta-confirm-oui");
  const apresRat = await page.evaluate(function (a) {
    const l = window.KtaReperes.liste();
    const r = l.find(function (x) { return x.uid === a.u; });
    const f = document.getElementById("kta-reperes-modal");
    return { poi: r && r.poi, upd: r && r.updatedAt, bandeau: !!document.getElementById("kta-reperes-rattacher"),
      fen: !!f && f.style.display !== "none", toast: window.__ckrpToasts[window.__ckrpToasts.length - 1],
      ancien: l.some(function (x) { return x.uid === a.v; }),
      surP1: l.filter(function (x) { return x.poi === "pt_ckrp_1"; }).length };
  }, { u: avantRat.uid, v: ancienP1.r.uid });
  verifier(apresRat.poi === "pt_ckrp_1" && apresRat.upd > avantRat.upd && !apresRat.bandeau && apresRat.fen &&
    !apresRat.ancien && apresRat.surP1 === 1 && /rattaché/.test(apresRat.toast || ""),
    "Oui : repère lié au point (nouvelle date, partagée), l'ancien repère du point sort, fenêtre revenue", apresRat);
  await page.evaluate(function () {
    window.KtaReperes.fermerFenetre();
    window.map.closePopup();
    window.KtaReperes.vider();
  });

  // ── 6. Plan ZIP local avec fichier, Générateur ──
  const zipInfo = await page.evaluate(async function () {
    const srv = window.PlanRegistry.getAll().find(function (p) { return p.type === "server" && /fictif/i.test(p.name || ""); });
    const cfgTxt = await (await fetch(srv.path + "/plan-config.json")).text();
    const cfg = JSON.parse(cfgTxt);
    cfg.plan.name = "Relevé fictif ZIP repères";
    cfg.reperesReleves = "data/kta-reperes.json";
    const zip = new JSZip();
    zip.file("plan-config.json", JSON.stringify(cfg));
    const chemins = [cfg.plan.baseImage].concat((cfg.dataLayers || []).map(function (l) { return l.file; }))
      .filter(function (p) { return typeof p === "string" && p && !/^(data:|blob:|https?:)/.test(p); });
    for (const p of Array.from(new Set(chemins))) {
      const r = await fetch(window.resolveServerPath(p, srv.path));
      if (r.ok) zip.file(p, await r.blob());
    }
    const R = function (uid, upd, nord) {
      return { uid: uid, updatedAt: upd, x: 1000, y: 800, lat: 0.01 + nord, lng: -20.01, precision: 3,
               date: "2026-12-01T10:00:00.000Z", source: "gps" };
    };
    zip.file("data/kta-reperes.json", JSON.stringify({ format: "myktamap-reperes-releves", version: 1,
      reperes: [R("rp_plan_a", 100, 0), R("rp_plan_b", 100, 0.001)], tombstones: [] }));
    const blob = await zip.generateAsync({ type: "blob" });
    window.__ckrpZip = new File([blob], "fictif-reperes.zip", { type: "application/zip" });
    await window.chargerZipFichier(window.__ckrpZip, "auto", { storeBlob: true });
    return true;
  });
  await attendre(page, function () { return !!window.PLAN_CONFIG && /repères/.test(window.PLAN_CONFIG.plan.name) && !!window.map; }, 30000);
  await page.waitForTimeout(2000);
  await page.evaluate(function () { return window.KtaReperes.pret(); });
  const zipLu = await page.evaluate(function () { return window.KtaReperes.liste().map(function (r) { return r.uid; }).sort(); });
  verifier(zipInfo && JSON.stringify(zipLu) === '["rp_plan_a","rp_plan_b"]', "plan ZIP : liste du plan lue depuis l'archive", zipLu);
  // « Mettre à jour le plan » : rien à verser (ni calque, ni objet, ni repère) → refusé, avec le message.
  const majRien = await page.evaluate(function () {
    const r = window.MajPlan.ouvrir();
    const b = document.getElementById("kta-confirm-oui");
    const txt = b ? b.parentElement.parentElement.textContent : "";
    return { r: r, alerte: !!b, repere: /repère/.test(txt), fen: !!document.getElementById("kta-maj-plan") };
  });
  verifier(majRien.r === false && majRien.alerte && majRien.repere && !majRien.fen,
    "Mettre à jour le plan, rien à verser : refusé, le message cite aussi les repères", majRien);
  if (majRien.alerte) await cliquerOui(page);
  // Session : un repère neuf, un repère du plan supprimé.
  await page.evaluate(function () {
    window.KtaReperes.ajouter({ poi: "pt_session", x: 10, y: 20, lat: 0.011, lng: -20.011, precision: 6,
                                date: new Date().toISOString(), source: "saisie" });
    window.KtaReperes.supprimer("rp_plan_b");
  });
  verifier(JSON.stringify(await page.evaluate(function () { return window.KtaReperes.liste().length; })) === "2",
    "session : un ajout et une suppression → 2 repères vus (fusion plan + session)");
  // Seuls les repères de la session sont à verser : l'assistant s'ouvre, le dit, et l'étape suivante mène au Générateur.
  const majRep = await page.evaluate(function () {
    const r = window.MajPlan.ouvrir();
    const l = document.querySelector("#kta-maj-plan [data-maj-reperes]");
    return { r: r, ligne: l ? l.textContent : null, n: window.KtaReperes.aIntegrer() };
  });
  verifier(majRep.r === true && majRep.n === 2 && majRep.ligne && /2/.test(majRep.ligne),
    "Mettre à jour le plan, seuls des repères de la session (1 neuf, 1 retiré) : assistant ouvert, ligne « 2 changement(s) »", majRep);
  await page.evaluate(function () { document.getElementById("kta-maj-suivant").click(); });
  // Le Générateur se remplit après la lecture du ZIP (fusion de la session à la fin) : attendre le nombre, pas le bloc.
  await attendre(page, function () {
    const nb = document.getElementById("pl_reperes_nb"), e = document.getElementById("kta-maj-erreur");
    return (nb && /: 2$/.test(nb.textContent.trim())) || (e && !e.hidden);
  }, 30000)
    .catch(function () { /* constaté ci-dessous */ });
  // 🩸 WebKit en contexte éphémère ne garde aucun Blob en IndexedDB : pas de copie du ZIP, le Générateur demande qu'on
  // le dépose (ce que l'app dit à l'utilisateur) — on le dépose, la mise à jour s'applique.
  const aDeposer = await page.evaluate(function () {
    const st = document.getElementById("kta-planner-zip-status");
    if (!st || st.textContent !== window.I18n.t("gen.maj.deposerZip")) return false;
    const inp = document.getElementById("kta-planner-zip-input"), dt = new DataTransfer();
    dt.items.add(window.__ckrpZip);
    inp.files = dt.files;
    inp.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  });
  if (aDeposer) {
    await attendre(page, function () {
      const nb = document.getElementById("pl_reperes_nb");
      return nb && /: 2$/.test(nb.textContent.trim());
    }, 30000).catch(function () { /* constaté ci-dessous */ });
  }
  await page.waitForTimeout(800);
  const majGen = await page.evaluate(function () {
    const e = document.getElementById("kta-maj-erreur");
    const nb = document.getElementById("pl_reperes_nb");
    const st = document.getElementById("kta-planner-zip-status");
    return { erreur: e && !e.hidden ? e.textContent : null, nb: nb ? nb.textContent.trim() : null,
      statut: st ? st.textContent : null, deposer: !!st && st.textContent === window.I18n.t("gen.maj.deposerZip") };
  });
  verifier(!majGen.erreur && majGen.nb && /: 2$/.test(majGen.nb),
    "étape suivante : pas de « Coche un calque… », Générateur ouvert avec les 2 repères de la fusion", majGen);
  await page.evaluate(function () { const m = document.getElementById("kta-planner-modal"); if (m) m.remove(); });
  let zipGenere = null;
  await page.evaluate(function () {
    window.__ckrpBlob = null;
    return window.ktaGenerateurMaj({ planId: window._currentLoadedPlanId, zip: window.__ckrpZip, calques: [],
      onZip: function (b) { window.__ckrpBlob = b; } });
  });
  await page.waitForTimeout(800);
  const bloc = await page.evaluate(function () {
    const b = document.getElementById("pl_reperes_bloc");
    return b ? { nb: document.getElementById("pl_reperes_nb").textContent, svg: b.querySelectorAll("svg").length } : null;
  });
  verifier(bloc && /: 2$/.test(bloc.nb.trim()) && bloc.svg >= 3,
    "Générateur (mise à jour) : bloc « Repères relevés », liste du plan et de la session fusionnées d'office (2)", bloc);
  await page.setInputFiles("#pl_reperes_fichier", { name: "ajout.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ reperes: [{ uid: "rp_gen_importe", updatedAt: 5, x: 30, y: 40, lat: 0.012,
      lng: -20.012, precision: 2, date: "2026-12-02T10:00:00.000Z", source: "gps" }] })) });
  await page.waitForTimeout(500);
  verifier(/: 3$/.test(await page.evaluate(function () { return document.getElementById("pl_reperes_nb").textContent.trim(); })),
    "Générateur : Importer un fichier → 3 repères");
  await page.evaluate(function () { document.getElementById("kta-planner-generer").click(); });
  try {
    await attendre(page, function () { return !!window.__ckrpBlob; }, 60000);
    const b64 = await page.evaluate(async function () {
      const buf = new Uint8Array(await window.__ckrpBlob.arrayBuffer());
      let s = ""; for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i]);
      return btoa(s);
    });
    zipGenere = await page.evaluate(async function (b64) {
      const z = await JSZip.loadAsync(Uint8Array.from(atob(b64), function (c) { return c.charCodeAt(0); }));
      const cfg = JSON.parse(await z.file("plan-config.json").async("string"));
      const f = z.file("data/kta-reperes.json");
      const j = f ? JSON.parse(await f.async("string")) : null;
      return { decl: cfg.reperesReleves, uids: j ? j.reperes.map(function (r) { return r.uid; }).sort() : null,
               traces: j ? j.tombstones.map(function (t) { return t.uid; }) : null, format: j && j.format };
    }, b64);
  } catch (e) { pb("génération sans suite : " + e.message); }
  verifier(zipGenere && zipGenere.decl === "data/kta-reperes.json" && zipGenere.format === "myktamap-reperes-releves" &&
    zipGenere.uids && zipGenere.uids.length === 3 && zipGenere.uids.indexOf("rp_plan_b") < 0 &&
    zipGenere.uids.indexOf("rp_gen_importe") >= 0 && zipGenere.traces.indexOf("rp_plan_b") >= 0,
    "ZIP généré : data/kta-reperes.json (3 repères, trace du supprimé) déclaré dans plan-config", zipGenere);
  // Vider dans le Générateur.
  await page.evaluate(function () {
    window.__ckrpBlob = null;
    return window.ktaGenerateurMaj({ planId: window._currentLoadedPlanId, zip: window.__ckrpZip, calques: [],
      onZip: function (b) { window.__ckrpBlob = b; } });
  });
  await page.waitForTimeout(800);
  await page.evaluate(function () { document.getElementById("pl_reperes_vider").click(); });
  await cliquerOui(page);
  verifier(/: 0$/.test(await page.evaluate(function () { return document.getElementById("pl_reperes_nb").textContent.trim(); })) &&
    await page.evaluate(function () { return document.getElementById("pl_reperes_vider").disabled; }),
    "Générateur : Vider confirmé → 0 repère, bouton grisé");
  await page.evaluate(function () { const m = document.getElementById("kta-planner-modal"); if (m) m.remove(); });

  // Plan non calé (le ZIP n'a pas le calage posé sur le plan serveur) : aucun contrôle d'éloignement.
  await poserPoi(page);
  await page.waitForTimeout(500);
  const nonCale = await page.evaluate(function () { return window.KtaReperes.eloignementPlan({ lat: 0.4, lng: -20.0 }); });
  await saisir(page, "pt_ckrp_1", "0.4, -20.0", 5);
  const sansQuestion = await page.evaluate(function () {
    const r = window.KtaReperes.liste().find(function (x) { return x.poi === "pt_ckrp_1"; });
    return { question: !!document.getElementById("kta-reperes-confirm"), r: r ? { lat: r.lat, lng: r.lng } : null };
  });
  verifier(nonCale === null && !sansQuestion.question && sansQuestion.r && sansQuestion.r.lat === 0.4,
    "plan non calé : relevé à ~40 km enregistré sans question", { nonCale: nonCale, sansQuestion: sansQuestion });

  verifier(erreurs.length === 0, "aucune erreur de page", erreurs.slice(0, 3));
  await ctx.close();
}

(async function main() {
  const liste = lancerNavigateur.moteurs();
  try {
    for (const nom of liste) {
      moteurCourant = nom;
      console.log("\n══ Moteur : " + nom + " ══");
      const nav = await lancerNavigateur.lancerMoteur(nom);
      if (!nav) { pb("moteur absent : rien n'a été vérifié"); continue; }
      try { await suite(nav); }
      catch (err) { pb("exception du harnais : " + (err && err.message)); }
      finally { await nav.close(); }
    }
  } finally {
    server.close();
  }
  console.log("");
  if (problemes.length) {
    console.log("❌ CHECKUP ROUGE — " + problemes.length + " problème(s) :");
    problemes.forEach(function (p) { console.log("   • " + p); });
    process.exit(1);
  }
  console.log("🎉 CHECKUP VERT — repères relevés : ancien plan inchangé, relevé GPS stable / instable, saisie, seuil, " +
    "fenêtre, rechargement, Générateur.");
  process.exit(0);
})();
