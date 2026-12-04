#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-podometre.js — checkup (pas un hook) du comptage des pas dans l'app réelle (js/ktaPodometre.js,
// js/tracking.js > initMotion, js/podoAssistant.js, ⚙️ Réglages › Détection des pas)
// =====================================================================
// Sur le plan listé par `data/index.json` (le relevé fictif s'il y est), structures et tracés vidés en mémoire.
// Les capteurs sont SIMULÉS : les signaux fabriqués de scripts/check-podometre.js sont rejoués en événements
// `devicemotion`, l'horloge de la page et l'horodatage de chaque événement suivant le signal.
//   réglages d'usine : l'app compte exactement ce que compte le banc Node, et avance d'autant · compteurs de
//   diagnostic · bouton « Diagnostic des pas » seulement en mode debug · enregistreur : capteurs, repères, pas
//   réels, fichier sans position ni plan, relu par le banc · sensibilité et allure en crans nommés, réglage
//   enregistré loin d'un cran = « Personnalisé » gardé tel quel · « Nouveau comptage des pas » : éteint à l'usine,
//   allumé il compte comme le banc (départ au troisième pas, rien à l'arrêt secoué), éteint tout redevient comme
//   avant, le choix survit au rechargement · « Avancer le long de la galerie » : éteint, le pas est projeté (13 %
//   perdus à 30° d'écart) ; allumé, il avance entier, sauf en travers, hors navigation intelligente, et il prend
//   toujours la branche au bout de la galerie · calibrage « marche 20 pas » : conseil du banc, rien de changé sans
//   « Appliquer », cadence mémorisée · calibrage « d'un point à un autre » : mètres par pas sur le réseau entre deux
//   « Je suis ici », mesures trop courtes, salies (suivi arrêté) ou perdues (clic carte, téléportation) écartées
//   avec leur raison · « Adapter la longueur du pas à ma cadence » : éteint rien ne change, allumé le pas suit la
//   cadence · longueur de pas proposée : une observation par trajet propre sur le réseau (ni position ni nom de
//   plan, hors des préférences), toast de proposition après 5 mesures sur 2 sorties, jamais appliquée seule, refus
//   mémorisé, liste des trajets, Appliquer, remise à zéro, réglage changé à la main = mesures oubliées, case
//   décochée = plus de mesure, plan qui s'écarte des autres = alerte d'échelle sans proposition, rien en urgence.
// Captures : $PODO_SHOTS (aucune sans lui). Usage : node scripts/smoke/checkup-podometre.js
"use strict";

const { chromium } = require("playwright");
const lancerNavigateur = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const fs = require("fs");
const path = require("path");
require("./server.js");
const P = require("../../js/ktaPodometre.js");
const SIG = require("../check-podometre.js").signaux;

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const SHOTS = process.env.PODO_SHOTS || "";
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};

let okN = 0;
const problemes = [];
function verifier(cond, msg, detail) {
  if (cond) { okN++; console.log("  ✅ " + msg); return; }
  problemes.push(msg);
  console.log("  ❌ " + msg + (detail === undefined ? "" : " — " + JSON.stringify(detail)));
}

// Signal fabriqué d'un cas du banc → lignes [t, ax, ay, az, tRecu] à rejouer dans la page.
function signal(id) {
  const cas = SIG.CAS.find(function (c) { return c.id === id; });
  const s = SIG.fabriquer(cas);
  return { cas: cas, vrais: s.pas, ech: s.ech,
    lignes: s.ech.map(function (e) { return [e.t, e.ax, e.ay, e.az, e.tRecu === undefined ? e.t : e.tRecu]; }) };
}
// Ce que le banc Node compte sur ce signal, horloge décalée comme dans la page.
function compteNode(det, ech) { return P.rejouer(det, SIG.decaler(ech)).length; }

async function ouvrirPage(nav, taille, prefs) {
  const ctx = await nav.newContext({ viewport: taille, serviceWorkers: "block",
    hasTouch: taille.width < 600, deviceScaleFactor: taille.width < 600 ? 2 : 1 });
  // 🩸 Sans ces permissions, tracking.js > requestPermission ne pose aucun écouteur de capteur sous Chromium.
  await ctx.grantPermissions(["accelerometer", "gyroscope", "magnetometer"], { origin: BASE });
  const page = await ctx.newPage();
  await page.addInitScript(function (a) {
    for (const k in a.ls) { try { localStorage.setItem(k, a.ls[k]); } catch (e) { /* stockage refusé */ } }
    if (a.prefs && !localStorage.getItem("__podo_seme")) {
      localStorage.setItem("app_user_prefs", JSON.stringify(a.prefs));
      localStorage.setItem("__podo_seme", "1");
    }
  }, { ls: LS_PREGATES, prefs: prefs || null });
  page.on("console", function (m) {
    const t = m.text();
    if (m.type() === "error" && !/version\.json|ping\.html|live-config|favicon|Licence-pro|404/i.test(t)) {
      problemes.push("console : " + t); console.log("  ❌ console : " + t);
    }
    if (/\[I18n\] Clé manquante/.test(t)) { problemes.push("i18n : " + t); console.log("  ❌ i18n : " + t); }
  });
  page.on("pageerror", function (e) { problemes.push("pageerror : " + e.message); console.log("  ❌ pageerror : " + e.message); });
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await attendre(page, function () {
    return !!window.PlanRegistry && typeof window.chargerPlanDuRegistre === "function" &&
      window.PlanRegistry.getAll().length > 0;
  }, 20000);
  await page.waitForTimeout(1500);
  await page.evaluate(function () {
    const b = document.getElementById("kta-alert-ok"); if (b) b.click();
    const tous = window.PlanRegistry.getAll();
    const p = tous.find(function (x) { return /fictif/i.test(x.name || ""); }) || tous[0];
    window.__pret = false;
    Promise.resolve(window.chargerPlanDuRegistre(p.id)).then(function () { window.__pret = true; });
  });
  await attendre(page, function () { return window.__pret && !!window.map && !!window.PLAN_CONFIG; }, 40000);
  await attendre(page, function () {
    return !document.getElementById("splashOverlay") && !document.getElementById("kta-rideau-boot");
  }, 30000);
  await page.waitForTimeout(1500);
  // Terrain vide (ni structure ni tracé : aucun pas refusé) et aides (window.__pd).
  await page.evaluate(function () {
    const m = document.getElementById("kta-session-modal");
    if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
    if (window.getTrackingActif()) window.stopTracking();
    const C = window.APP_CONFIG;
    const vide = function () { return []; };
    window.getAllEmbeddedRoads = window.getAllEmbeddedZones = window.getAllEmbeddedPoints = vide;
    window.getAllEmbeddedStructures = vide;
    window._ktaDataPolygons = []; window._ktaDataStructurePolygons = [];
    C.multiLevel = false; C.smartNav = false;
    window.setStructures([]); window.setZones([]); window.setRoads([]);
    const S = window.__pd = { centre: { x: window.PLAN_CONFIG.plan.imageWidth / 2, y: window.PLAN_CONFIG.plan.imageHeight / 2 } };
    S.pause = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
    // Rejoue des lignes [t, ax, ay, az, tRecu] : horloge de la page = tRecu, horodatage de l'événement = t.
    // L'horloge simulée ne recule jamais d'un rejeu au suivant (10 s d'écart entre deux signaux).
    S.avance = 0;
    // `surIndice` (facultatif) : fonction(i) appelée avant chaque ligne (un geste au milieu du signal).
    S.jouer = function (lignes, surIndice) {
      const vraiNow = Date.now, base = vraiNow.call(Date) + S.avance, t0 = performance.now() + S.avance;
      let courant = 0;
      S.avance += lignes[lignes.length - 1][4] - lignes[0][0] + 10000;
      Date.now = function () { return base + courant; };
      try {
        for (let i = 0; i < lignes.length; i++) {
          const l = lignes[i];
          if (surIndice) surIndice(i);
          courant = l[4] - lignes[0][0];
          const ev = new DeviceMotionEvent("devicemotion", {
            accelerationIncludingGravity: { x: l[1], y: l[2], z: l[3] },
            rotationRate: { alpha: 1.5, beta: -2, gamma: 0.25 } });
          Object.defineProperty(ev, "timeStamp", { value: t0 + l[0] - lignes[0][0] });
          window.dispatchEvent(ev);
        }
      } finally { Date.now = vraiNow; }
    };
    // Suivi lancé au centre du plan, compteur à zéro.
    S.partir = async function () {
      if (window.getTrackingActif()) window.stopTracking();
      const ok = await window.requestPermission();
      window.startTracking();
      window.recalerTrackerSurPoint(S.centre.x, S.centre.y, 0);
      return ok;
    };
    S.mesure = function () {
      const p = window.getTrackingPosition();
      return { pas: window.getStepCount(), dx: p.x - S.centre.x, dy: p.y - S.centre.y,
        etat: window.ktaPodoEtat ? window.ktaPodoEtat() : null };
    };
  });
  return page;
}

async function capture(page, nom) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, nom + ".png") });
}

// Rejoue un cas dans la page, suivi lancé → { pas, dx, dy, etat }.
async function rejouerCas(page, id) {
  const s = signal(id);
  const r = await page.evaluate(async function (lignes) {
    const S = window.__pd;
    const perm = await S.partir();
    S.jouer(lignes);
    const m = S.mesure();
    m.perm = perm;
    return m;
  }, s.lignes);
  r.signal = s;
  return r;
}

async function sectionUsine(nav) {
  console.log("§ Réglages d'usine — le comptage par défaut, dans l'app");
  const page = await ouvrirPage(nav, { width: 1200, height: 800 });
  const conf = await page.evaluate(function () {
    const C = window.APP_CONFIG;
    let prefs = {};
    try { prefs = JSON.parse(localStorage.getItem("app_user_prefs") || "{}"); } catch (e) { prefs = {}; }
    return { seuil: C.stepThreshold, delai: C.stepCooldown, longueur: C.stepLength, echelle: C.scale,
      clesPodo: Object.keys(prefs).filter(function (k) { return /^podo|^step/.test(k); }),
      module: !!window.KtaPodometre && !!window.KtaPodoAssistant };
  });
  verifier(conf.module && conf.seuil === 13 && conf.delai === 400 && conf.longueur === 0.7 &&
    conf.clesPodo.length === 0, "appareil neuf : seuil 13, délai 400 ms, pas de 0,7 m, aucune préférence écrite", conf);

  for (const id of ["normale", "main", "secoue", "rafales"]) {
    const r = await rejouerCas(page, id);
    const attendu = compteNode(P.creerAncien({ seuil: conf.seuil, delaiMs: conf.delai }), r.signal.ech);
    verifier(r.perm === true && r.pas === attendu,
      "« " + r.signal.cas.nom + " » : " + r.pas + " pas dans l'app = " + attendu + " au banc (" + r.signal.vrais +
      " réels)", { pas: r.pas, attendu: attendu });
    // Cap 0 : chaque pas monte de longueur × échelle pixels.
    const dyAttendu = -attendu * conf.longueur * conf.echelle;
    verifier(Math.abs(r.dy - dyAttendu) < 0.01 && Math.abs(r.dx) < 0.01,
      "… et le tracker avance d'autant (" + Math.round(-r.dy / conf.echelle * 10) / 10 + " m)",
      { dy: r.dy, attendu: dyAttendu, dx: r.dx });
    if (id === "normale") {
      const e = r.etat;
      verifier(!!e && e.algo === "ancien" && Math.abs(e.hz - 60) < 2 && e.pas === attendu && e.seuil === 13 &&
        e.echantillons === r.signal.ech.length, "compteurs de diagnostic : comptage à seuil fixe, 60 Hz, " +
        e.pas + " pas, " + e.candidats + " candidats", e);
    }
  }
  const prefsApres = await page.evaluate(function () {
    let prefs = {};
    try { prefs = JSON.parse(localStorage.getItem("app_user_prefs") || "{}"); } catch (e) { prefs = {}; }
    window.stopTracking();
    return Object.keys(prefs).filter(function (k) { return /^podo|^step/.test(k); });
  });
  verifier(prefsApres.length === 0, "marcher n'écrit aucun réglage de podomètre", prefsApres);
  return page;
}

async function sectionDiagnostic(page) {
  console.log("§ Diagnostic des pas et enregistreur de capteurs");
  // Bouton des Réglages : absent hors mode debug.
  const sans = await page.evaluate(async function () {
    window.afficherConfig();
    await window.__pd.pause(300);
    const vu = !!document.getElementById("cfg_podo_diag");
    const x = document.querySelector("#kta-cfg-modal .kta-panneau-close"); if (x) x.click();
    await window.__pd.pause(200);
    return { vu: vu, modale: !!document.getElementById("kta-cfg-modal") };
  });
  verifier(sans.vu === false, "hors mode debug : pas de bouton « Diagnostic des pas » dans les Réglages", sans);
  if (sans.modale) await page.evaluate(function () { const m = document.getElementById("kta-cfg-modal"); if (m) m.remove(); });

  const avec = await page.evaluate(async function () {
    window.APP_CONFIG.debugMode = true;
    window.afficherConfig();
    await window.__pd.pause(300);
    const b = document.getElementById("cfg_podo_diag");
    if (!b) return { vu: false };
    b.click();
    await window.__pd.pause(300);
    const p = document.getElementById("kta-podo-diag");
    return { vu: true, panneau: !!p, modale: !!document.getElementById("kta-cfg-modal"),
      texte: p ? p.querySelector("#kta-podo-valeurs").textContent : "",
      boutons: p ? Array.prototype.map.call(p.querySelectorAll("[data-podo]"), function (x) { return x.getAttribute("data-podo"); }) : [] };
  });
  verifier(avec.vu && avec.panneau && !avec.modale, "mode debug : le bouton ouvre le panneau, les Réglages se ferment", avec);
  verifier(avec.boutons.indexOf("demarrer") >= 0 && avec.boutons.indexOf("fermer") >= 0,
    "panneau : Enregistrer et Fermer proposés", avec.boutons);
  await capture(page, "diag-1-repos");

  // Enregistrement : 20 s de marche fabriquée, deux repères, arrêt, pas réels, export intercepté.
  const s = signal("poche");
  const lignes = s.lignes.slice(0, 1200);
  const enr = await page.evaluate(async function (lignes) {
    const S = window.__pd, A = window.KtaPodoAssistant;
    const avant = { suivi: window.getTrackingActif(), pos: JSON.stringify(window.getTrackingPosition()),
      pas: window.getStepCount(), timeline: window.getTrackingTimeline().length };
    document.getElementById("kta-podo-portage").value = "poche";
    document.getElementById("kta-podo-allure").value = "soutenue";
    document.querySelector('#kta-podo-diag [data-podo="demarrer"]').click();
    await S.pause(300);
    const demarre = A.enregistrement();
    if (!demarre) return { demarre: null, panneau: document.getElementById("kta-podo-diag").textContent };
    S.jouer(lignes, function (i) {
      if (i === 600 || i === 1199) document.querySelector('#kta-podo-diag [data-podo="repere"]').click();
    });
    await S.pause(700);
    const enCours = document.getElementById("kta-podo-enr-etat").textContent;
    const valeurs = document.getElementById("kta-podo-valeurs").textContent;
    document.querySelector('#kta-podo-diag [data-podo="arreter"]').click();
    await S.pause(200);
    const fini = A.enregistrement();
    // Sans le nombre de pas réels : refus.
    const captures = [];
    const vrai = window.ktaEnregistrerFichier;
    window.ktaEnregistrerFichier = function (blob, nom, ok) { captures.push({ blob: blob, nom: nom }); if (ok) ok(); };
    document.querySelector('#kta-podo-diag [data-podo="exporter"]').click();
    const sansNombre = captures.length;
    document.getElementById("kta-podo-pas-reels").value = "36";
    document.querySelector('#kta-podo-diag [data-podo="exporter"]').click();
    window.ktaEnregistrerFichier = vrai;
    const texte = captures.length ? await captures[0].blob.text() : "";
    const apres = { suivi: window.getTrackingActif(), pos: JSON.stringify(window.getTrackingPosition()),
      pas: window.getStepCount(), timeline: window.getTrackingTimeline().length };
    return { demarre: demarre, enCours: enCours, valeurs: valeurs, fini: fini, sansNombre: sansNombre,
      nom: captures.length ? captures[0].nom : "", type: captures.length ? captures[0].blob.type : "",
      texte: texte, avant: avant, apres: apres,
      stockage: Object.keys(localStorage).filter(function (k) { return /capteur|trace|podo/i.test(k) && k !== "__podo_seme"; }) };
  }, lignes);
  verifier(!!enr.demarre && enr.demarre.etat === "actif", "Enregistrer : l'enregistrement démarre", enr.demarre);
  verifier(!!enr.fini && enr.fini.etat === "fini" && enr.fini.echantillons === lignes.length && enr.fini.reperes === 2,
    "Arrêter : " + (enr.fini && enr.fini.echantillons) + " mesures gardées, 2 repères", enr.fini);
  verifier(/1200/.test(enr.enCours) && enr.valeurs.length > 20, "panneau : état de l'enregistrement et compteurs affichés",
    { enCours: enr.enCours, valeurs: enr.valeurs });
  verifier(enr.sansNombre === 0, "sans le nombre de pas réels : pas de fichier", enr.sansNombre);
  let trace = null;
  try { trace = JSON.parse(enr.texte); } catch (e) { trace = null; }
  verifier(!!trace && /^kta-capteurs-\d{8}-\d{4}-poche-soutenue\.json$/.test(enr.nom) && enr.type === "application/json",
    "fichier JSON nommé par date, portage et allure (" + enr.nom + ")", { nom: enr.nom, type: enr.type });
  if (trace) {
    const cles = Object.keys(trace).sort().join(",");
    verifier(cles === "allure,comptage,debut,diagnostic,ech,hzMoyen,navigateur,pasApp,pasReels,portage,reglages,reperes,v",
      "trace : champs du format, ni position, ni cap, ni plan", cles);
    verifier(trace.v === 1 && trace.pasReels === 36 && trace.portage === "poche" && trace.allure === "soutenue" &&
      trace.ech.length === lignes.length && trace.ech[5].length === 7 && Math.abs(trace.hzMoyen - 60) < 1 &&
      trace.reperes.length === 2 && trace.reperes[0][1] === "10" && trace.reperes[1][1] === "20",
      "trace : version, pas réels, portage, allure, mesures à 7 colonnes (rotation comprise), 60 Hz, repères 10 et 20",
      { v: trace.v, n: trace.ech.length, col: trace.ech[5], hz: trace.hzMoyen, reperes: trace.reperes });
    const relu = P.traceVersEchantillons(trace);
    const auBanc = compteNode(P.creerAncien({ seuil: 13, delaiMs: 400 }), relu);
    verifier(trace.pasApp.length > 0 && Math.abs(trace.pasApp.length - auBanc) <= 1,
      "trace relue par le banc : " + auBanc + " pas, l'app en avait compté " + trace.pasApp.length,
      { app: trace.pasApp.length, banc: auBanc });
    verifier(!/"(x|y|lat|lng|plan|planId|cap|heading)"\s*:/.test(enr.texte), "aucune clé de position dans le fichier");
  }
  verifier(JSON.stringify(enr.avant) === JSON.stringify(enr.apres),
    "enregistrer ne déplace pas le tracker et n'écrit rien dans la timeline", { avant: enr.avant, apres: enr.apres });
  verifier(enr.stockage.length === 0, "rien n'est écrit dans le stockage de l'appareil", enr.stockage);
  await capture(page, "diag-2-fini");
  const ferme = await page.evaluate(async function () {
    document.querySelector('#kta-podo-diag [data-podo="jeter"]').click();
    const jete = window.KtaPodoAssistant.enregistrement();
    document.querySelector('#kta-podo-diag [data-podo="fermer"]').click();
    await window.__pd.pause(100);
    window.APP_CONFIG.debugMode = false;
    return { jete: jete, panneau: !!document.getElementById("kta-podo-diag") };
  });
  verifier(ferme.jete === null && !ferme.panneau, "Jeter vide l'enregistrement, Fermer retire le panneau", ferme);
}

// Ouvre les Réglages, lit la section « Détection des pas », applique `gestes` ({ id: valeur } pour un select,
// { id: true|false } pour une case), referme.
async function reglages(page, gestes) {
  return page.evaluate(async function (gestes) {
    const S = window.__pd;
    window.afficherConfig();
    await S.pause(300);
    const lire = function () {
      const sel = function (id) {
        const el = document.getElementById(id);
        if (!el) return null;
        return { balise: el.tagName, valeur: el.value, choisi: el.options ? el.options[el.selectedIndex].textContent : null,
          options: el.options ? Array.prototype.map.call(el.options, function (o) { return o.textContent; }) : null,
          valeurs: el.options ? Array.prototype.map.call(el.options, function (o) { return o.value; }) : null };
      };
      const coche = function (id) { const el = document.getElementById(id); return el ? el.checked : null; };
      return { sens: sel("cfg_stepThreshold"), allure: sel("cfg_stepCooldown"), longueur: sel("cfg_stepLength"),
        nouveau: coche("cfg_podoNouveau"), galerie: coche("cfg_podoLongGalerie"),
        cadence: coche("cfg_podoCadence"), apprendre: coche("cfg_podoApprendre") };
    };
    const avant = lire();
    Object.keys(gestes || {}).forEach(function (id) {
      const el = document.getElementById(id);
      if (!el) return;
      if (typeof gestes[id] === "boolean") { if (el.checked !== gestes[id]) el.click(); }
      else { el.value = String(gestes[id]); el.dispatchEvent(new Event("change", { bubbles: true })); }
    });
    await S.pause(150);
    const apres = lire();
    const x = document.querySelector("#kta-cfg-modal .kta-panneau-close"); if (x) x.click();
    await S.pause(200);
    const m = document.getElementById("kta-cfg-modal"); if (m) m.remove();
    let prefs = {};
    try { prefs = JSON.parse(localStorage.getItem("app_user_prefs") || "{}"); } catch (e) { prefs = {}; }
    const C = window.APP_CONFIG;
    return { avant: avant, apres: apres, prefs: prefs,
      conf: { seuil: C.stepThreshold, delai: C.stepCooldown, longueur: C.stepLength, echelle: C.scale, nouveau: C.podoNouveau,
        galerie: C.podoLongGalerie, cadence: C.podoCadence, apprendre: C.podoApprendre } };
  }, gestes || {});
}

async function sectionCrans(nav) {
  console.log("§ Sensibilité et allure en crans nommés");
  const page = await ouvrirPage(nav, { width: 1200, height: 800 });
  const fr = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "lang", "fr.json"), "utf8"));
  const r = await reglages(page, {});
  const a = r.avant;
  verifier(a.sens && a.sens.balise === "SELECT" && a.sens.options.length === 5 && a.allure.balise === "SELECT" &&
    a.allure.options.length === 3, "deux listes : 5 sensibilités, 3 allures", { sens: a.sens, allure: a.allure });
  verifier(a.sens.choisi === fr["config.steps.sens.sensible"] && a.sens.valeur === "13" &&
    a.allure.choisi === fr["config.steps.allure.normale"] && a.allure.valeur === "400",
    "appareil neuf : « " + a.sens.choisi + " » et « " + a.allure.choisi + " », soit les valeurs d'usine (13, 400 ms)",
    { sens: a.sens.valeur, allure: a.allure.valeur });
  verifier(a.sens.options.concat(a.allure.options).every(function (o) { return !/\d/.test(o); }),
    "aucun chiffre dans les libellés des crans", a.sens.options.concat(a.allure.options));
  verifier(a.sens.options.join("|") === ["ultra", "tres", "sensible", "peu", "pas"].map(function (k) {
    return fr["config.steps.sens." + k]; }).join("|"), "ordre : du plus sensible au moins sensible", a.sens.options);
  verifier(a.nouveau === false && r.conf.nouveau === false, "« Nouveau comptage des pas » : éteint à l'usine",
    { case: a.nouveau, conf: r.conf.nouveau });
  verifier(Object.keys(r.prefs).filter(function (k) { return /^podo|^step/.test(k); }).length === 0,
    "ouvrir et fermer les Réglages n'écrit aucun réglage de podomètre", r.prefs);

  const c = await reglages(page, { cfg_stepThreshold: 12, cfg_stepCooldown: 600 });
  verifier(c.conf.seuil === 12 && c.conf.delai === 600 && c.prefs.stepThreshold === 12 && c.prefs.stepCooldown === 600,
    "choisir « Très sensible » et « Lente » : seuil 12 et délai 600 ms enregistrés pour tous les plans",
    { conf: c.conf, prefs: c.prefs });
  const c2 = await reglages(page, {});
  verifier(c2.avant.sens.choisi === fr["config.steps.sens.tres"] && c2.avant.allure.choisi === fr["config.steps.allure.lente"],
    "Réglages rouverts : les crans choisis sont affichés", { sens: c2.avant.sens.choisi, allure: c2.avant.allure.choisi });
  await page.context().close();

  // Réglage enregistré loin de tout cran, et un autre tout près d'un cran.
  const page2 = await ouvrirPage(nav, { width: 1200, height: 800 }, { stepThreshold: 12.5, stepCooldown: 410 });
  const p = await reglages(page2, {});
  verifier(p.avant.sens.choisi === fr["config.steps.perso"] && p.avant.sens.options.length === 6 &&
    p.avant.sens.valeur === "12.5" && p.conf.seuil === 12.5 && p.prefs.stepThreshold === 12.5,
    "seuil enregistré à 12,5 (entre deux crans) : « Personnalisé », valeur gardée telle quelle",
    { sens: p.avant.sens, conf: p.conf.seuil });
  verifier(p.avant.allure.choisi === fr["config.steps.allure.normale"] && p.avant.allure.options.length === 3 &&
    p.conf.delai === 410 && p.prefs.stepCooldown === 410,
    "délai enregistré à 410 ms (tout près d'un cran) : « Normale », valeur non réécrite", { allure: p.avant.allure, conf: p.conf.delai });
  const s = signal("normale");
  const r12 = await page2.evaluate(async function (lignes) {
    const S = window.__pd; await S.partir(); S.jouer(lignes); const m = S.mesure(); window.stopTracking(); return m;
  }, s.lignes);
  const att = compteNode(P.creerAncien({ seuil: 12.5, delaiMs: 410 }), s.ech);
  verifier(r12.pas === att, "« Personnalisé » : l'app compte avec la valeur enregistrée (" + r12.pas + " pas = banc à 12,5 / 410 ms)",
    { pas: r12.pas, attendu: att });
  const q = await reglages(page2, { cfg_stepThreshold: 14.5 });
  const q2 = await reglages(page2, {});
  verifier(q.conf.seuil === 14.5 && q2.avant.sens.options.length === 5 && q2.avant.sens.choisi === fr["config.steps.sens.peu"],
    "choisir un cran remplace le réglage personnalisé, qui n'est plus proposé", { conf: q.conf.seuil, options: q2.avant.sens.options });
  await page2.context().close();
}

function detecteurPicsUsine() { return P.creer(P.reglagesPics(13, 400)); }

async function sectionNouveau(nav) {
  console.log("§ « Nouveau comptage des pas » — allumé, éteint");
  const page = await ouvrirPage(nav, { width: 1200, height: 800 });
  const on = await reglages(page, { cfg_podoNouveau: true });
  verifier(on.apres.nouveau === true && on.conf.nouveau === true && on.prefs.podoNouveau === true,
    "case cochée : réglage enregistré sur l'appareil", { conf: on.conf, prefs: on.prefs });
  for (const id of ["normale", "main", "lente", "secoue", "manipule", "rafales"]) {
    const r = await rejouerCas(page, id);
    const attendu = compteNode(detecteurPicsUsine(), r.signal.ech);
    verifier(r.pas === attendu && (r.signal.cas.arret ? r.pas === 0 : Math.abs(r.pas - r.signal.vrais) <= 0.05 * r.signal.vrais),
      "« " + r.signal.cas.nom + " » : " + r.pas + " pas dans l'app = " + attendu + " au banc (" + r.signal.vrais + " réels)",
      { pas: r.pas, attendu: attendu, vrais: r.signal.vrais });
    if (id === "normale") {
      verifier(!!r.etat && r.etat.algo === "pics" && r.etat.enMarche === true && Math.abs(r.etat.hz - 60) < 2,
        "compteurs : comptage par pics, marche en cours, 60 Hz", r.etat);
      verifier(Math.abs(-r.dy - attendu * 0.7 * on.conf.echelle) < 0.01 && Math.abs(r.dx) < 0.01,
        "le tracker avance d'un pas de 0,7 m par pas compté", { dy: r.dy, echelle: on.conf.echelle });
    }
  }
  // Départ : rien pendant deux pas, trois pas d'un coup au troisième.
  const dep = SIG.fabriquer({ graine: 61, bruit: 0.1, phases: [{ duree: 2 }, { duree: 4, f: 1.8, A: 3.5 }] });
  const lignes = dep.ech.map(function (e) { return [e.t, e.ax, e.ay, e.az, e.t]; });
  const d = await page.evaluate(async function (lignes) {
    const S = window.__pd; await S.partir();
    const vus = [];
    S.jouer(lignes, function (i) { const n = window.getStepCount(); if (!vus.length || vus[vus.length - 1][1] !== n) vus.push([Math.round(lignes[i][0]), n]); });
    window.stopTracking();
    return vus;
  }, lignes);
  verifier(d.length >= 3 && d[0][1] === 0 && d[1][1] === 3 && d[2][1] === 4,
    "départ : compteur à 0, puis 3 d'un coup au troisième pas (à " + (d[1] && d[1][0] - 2000) + " ms du début de la marche), puis un par un",
    d.slice(0, 4));

  // Le choix survit au rechargement de la page.
  await page.reload({ waitUntil: "domcontentloaded" });
  await attendre(page, function () { return !!window.PlanRegistry && window.PlanRegistry.getAll().length > 0; }, 20000);
  await page.waitForTimeout(1000);
  const boot = await page.evaluate(function () {
    const tous = window.PlanRegistry.getAll();
    const p = tous.find(function (x) { return /fictif/i.test(x.name || ""); }) || tous[0];
    window.__pret = false;
    Promise.resolve(window.chargerPlanDuRegistre(p.id)).then(function () { window.__pret = true; });
    return true;
  });
  await attendre(page, function () { return window.__pret && !!window.map && !!window.PLAN_CONFIG; }, 40000);
  const apresReload = await page.evaluate(function () { return window.APP_CONFIG.podoNouveau; });
  verifier(boot && apresReload === true, "page rechargée, plan rouvert : le nouveau comptage est toujours allumé", apresReload);
  await page.context().close();

  // Éteint : tout redevient comme avant.
  const page2 = await ouvrirPage(nav, { width: 1200, height: 800 }, { podoNouveau: true });
  const etait = await page2.evaluate(function () { return window.APP_CONFIG.podoNouveau; });
  const off = await reglages(page2, { cfg_podoNouveau: false });
  verifier(etait === true && off.conf.nouveau === false && off.prefs.podoNouveau === false,
    "case décochée : le comptage habituel est rétabli", { etait: etait, conf: off.conf, prefs: off.prefs });
  for (const id of ["normale", "secoue"]) {
    const r = await rejouerCas(page2, id);
    const attendu = compteNode(P.creerAncien({ seuil: 13, delaiMs: 400 }), r.signal.ech);
    verifier(r.pas === attendu && r.etat.algo === "ancien",
      "éteint, « " + r.signal.cas.nom + " » : " + r.pas + " pas = comptage à seuil fixe du banc", { pas: r.pas, attendu: attendu });
  }
  await page2.context().close();
}

async function sectionGalerie(nav) {
  console.log("§ « Avancer le long de la galerie » — navigation intelligente, galerie fictive droite puis coudée");
  const page = await ouvrirPage(nav, { width: 1200, height: 800 });
  const s = signal("poche");                       // comptage d'usine : un pas par pas réel sur ce signal
  const nPas = compteNode(P.creerAncien({ seuil: 13, delaiMs: 400 }), s.ech);
  // Galerie vers la droite du plan (cap 90) de 100 m, puis une branche qui monte (cap 0) au bout.
  await page.evaluate(function () {
    const S = window.__pd, C = window.APP_CONFIG, sc = C.scale;
    S.g = { x0: S.centre.x - 20 * sc, x1: S.centre.x + 80 * sc, y: S.centre.y, sc: sc };
    window.setRoads([
      { uid: "rd_pd_a", type: "principal", points: [{ x: S.g.x0, y: S.g.y }, { x: S.g.x1, y: S.g.y }] },
      { uid: "rd_pd_b", type: "principal", points: [{ x: S.g.x1, y: S.g.y }, { x: S.g.x1, y: S.g.y - 40 * sc }] }
    ]);
    if (window.RoadGraph) window.RoadGraph.invalidate();
    // Cap en repère plan voulu → cap boussole simulé (Nord du plan et angle d'écran retirés).
    S.cap = function (planDeg) {
      const ecart = window.getPlanRelHeading() - (window.__capBoussole || 0);
      const boussole = ((planDeg - ecart) % 360 + 360) % 360;
      window.__capBoussole = boussole;
      const ev = new Event("deviceorientationabsolute");
      Object.defineProperty(ev, "webkitCompassHeading", { value: boussole });
      window.dispatchEvent(ev);
      return window.getPlanRelHeading();
    };
    // Suivi lancé à `xm` mètres du début de la galerie, cap donné, signal rejoué → avance en mètres.
    S.marcher = async function (xm, capDeg, lignes, smartNav) {
      C.smartNav = smartNav !== false;
      if (window.getTrackingActif()) window.stopTracking();
      await window.requestPermission();
      window.startTracking();
      window.recalerTrackerSurPoint(S.g.x0 + xm * sc, S.g.y, 0);
      const cap = S.cap(capDeg);
      // Un premier pas cale le tracker sur la galerie ; la mesure part de là.
      S.jouer(lignes);
      const p = window.getTrackingPosition();
      return { cap: Math.round(cap * 10) / 10, pas: window.getStepCount(),
        dx: (p.x - (S.g.x0 + xm * sc)) / sc, dy: (p.y - S.g.y) / sc };
    };
  });
  const marcher = function (xm, cap, lignes, smartNav) {
    return page.evaluate(function (a) { return window.__pd.marcher(a.xm, a.cap, a.lignes, a.smartNav); },
      { xm: xm, cap: cap, lignes: lignes || s.lignes.slice(0, 2400), smartNav: smartNav });
  };
  // 40 s de marche : assez pour mesurer, pas assez pour atteindre le bout de la galerie.
  const n40 = compteNode(P.creerAncien({ seuil: 13, delaiMs: 400 }), s.ech.slice(0, 2400));
  const L = n40 * 0.7;
  const cos = function (deg) { return Math.cos(deg * Math.PI / 180); };
  verifier(nPas === s.vrais && n40 >= 60, "signal de marche : " + n40 + " pas en 40 s, soit " + L.toFixed(1) + " m de pas");

  const off30 = await marcher(5, 120);
  verifier(off30.cap === 120 && off30.pas === n40 && Math.abs(off30.dx - L * cos(30)) < 0.2 && Math.abs(off30.dy) < 0.05,
    "éteint, téléphone tourné de 30° : " + off30.dx.toFixed(1) + " m avancés pour " + L.toFixed(1) + " m de pas (projection, " +
    Math.round((1 - off30.dx / L) * 100) + " % perdus)", off30);

  const on = await reglages(page, { cfg_podoLongGalerie: true });
  verifier(on.avant.galerie === false && on.conf.galerie === true && on.prefs.podoLongGalerie === true,
    "case « Avancer le long de la galerie » : éteinte à l'usine, cochée elle s'enregistre sur l'appareil",
    { avant: on.avant.galerie, conf: on.conf, prefs: on.prefs });
  const on30 = await marcher(5, 120);
  verifier(on30.pas === n40 && Math.abs(on30.dx - L) < 0.2 && Math.abs(on30.dy) < 0.05,
    "allumé, tourné de 30° : " + on30.dx.toFixed(1) + " m avancés pour " + L.toFixed(1) + " m de pas (plus rien de perdu)", on30);
  const on0 = await marcher(5, 90);
  verifier(Math.abs(on0.dx - L) < 0.2, "allumé, téléphone droit : " + on0.dx.toFixed(1) + " m (inchangé)", on0);
  const onRetour = await marcher(70, 290);
  verifier(Math.abs(onRetour.dx + L) < 0.2 && Math.abs(onRetour.dy) < 0.05,
    "allumé, dans l'autre sens tourné de 20° : " + onRetour.dx.toFixed(1) + " m", onRetour);
  const on70 = await marcher(5, 160);
  verifier(Math.abs(on70.dx - L * cos(70)) < 0.2,
    "allumé, cap à 70° de la galerie (en travers) : projection gardée (" + on70.dx.toFixed(1) + " m)", on70);
  const libre = await marcher(5, 120, null, false);
  verifier(Math.abs(libre.dx - L * Math.sin(120 * Math.PI / 180)) < 0.2 && Math.abs(libre.dy - L * 0.5) < 0.2,
    "allumé mais navigation intelligente coupée : le pas reste libre, dans le cap", libre);

  // Bout de galerie : 10 m avant le coude, puis on tourne dans la branche.
  const coude = await page.evaluate(async function (lignes) {
    const S = window.__pd, sc = S.g.sc;
    const avant = await S.marcher(90, 110, lignes.slice(0, 900), true);
    S.cap(0);
    S.jouer(lignes.slice(900, 1800));
    const p = window.getTrackingPosition();
    window.stopTracking();
    return { avant: avant, x: (p.x - S.g.x1) / sc, y: (S.g.y - p.y) / sc };
  }, s.lignes);
  const nA = compteNode(P.creerAncien({ seuil: 13, delaiMs: 400 }), s.ech.slice(0, 900));
  const nB = compteNode(P.creerAncien({ seuil: 13, delaiMs: 400 }), s.ech.slice(900, 1800));
  verifier(nA * 0.7 > 12 && Math.abs(coude.avant.dx - 10) < 0.8,
    "allumé, bout de la galerie : le tracker s'arrête au coude (" + coude.avant.dx.toFixed(1) + " m pour 10 m de galerie, " +
    (nA * 0.7).toFixed(1) + " m de pas)", coude.avant);
  verifier(Math.abs(coude.x) < 0.3 && Math.abs(coude.y - nB * 0.7) < 1.5,
    "… puis prend la branche quand on tourne : " + coude.y.toFixed(1) + " m dans la branche pour " + (nB * 0.7).toFixed(1) + " m de pas",
    coude);
  await page.context().close();
}

async function sectionCalibrage(nav) {
  console.log("§ Calibrage guidé — « marche 20 pas », « d'un point à un autre », longueur selon la cadence");
  const page = await ouvrirPage(nav, { width: 1200, height: 800 });
  const fr = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "lang", "fr.json"), "utf8"));
  // Marche de 20 pas, téléphone en main, entre deux arrêts.
  const m20 = SIG.fabriquer({ graine: 71, phases: [{ duree: 2 }, { duree: 20 / 1.7, f: 1.7, A: 2.4 }, { duree: 2 }] });
  const l20 = m20.ech.map(function (e) { return [e.t, e.ax, e.ay, e.az, e.t]; });
  const attendu = P.conseillerCrans(SIG.decaler(m20.ech), 20, { pics: false, seuil: 13, delaiMs: 400 });

  const g1 = await page.evaluate(async function (lignes) {
    const S = window.__pd, A = window.KtaPodoAssistant;
    const etat = function () {
      const C = window.APP_CONFIG;
      return { seuil: C.stepThreshold, delai: C.stepCooldown, ref: C.podoCadenceRef, pos: JSON.stringify(window.getTrackingPosition()),
        prefs: localStorage.getItem("app_user_prefs") || "" };
    };
    const clic = function (quoi) { document.querySelector('#kta-podo-calib [data-podo-cal="' + quoi + '"]').click(); };
    window.afficherConfig();
    await S.pause(300);
    const boutons = !!document.getElementById("cfg_podo_calib_pas") && !!document.getElementById("cfg_podo_calib_longueur");
    document.getElementById("cfg_podo_calib_pas").click();
    await S.pause(300);
    const ouvert = { panneau: !!document.getElementById("kta-podo-calib"), modale: !!document.getElementById("kta-cfg-modal"),
      etape: A.calibrage().etape, texte: document.getElementById("kta-podo-calib").textContent };
    const avant = etat();
    clic("demarrer");
    await S.pause(300);
    const marche = A.calibrage().etape;
    S.jouer(lignes);
    await S.pause(600);
    const vus = document.getElementById("kta-podo-cal-etat").textContent;
    clic("fini");
    const saisie = { etape: A.calibrage().etape, defaut: document.getElementById("kta-podo-cal-pas").value };
    clic("resultat");
    const res = A.calibrage();
    const texteRes = document.getElementById("kta-podo-calib").textContent;
    const sansAppliquer = etat();
    clic("appliquer-pas");
    await S.pause(100);
    return { boutons: boutons, ouvert: ouvert, avant: avant, marche: marche, vus: vus, saisie: saisie, res: res, texteRes: texteRes,
      sansAppliquer: sansAppliquer, apres: etat(), ferme: !document.getElementById("kta-podo-calib") && A.calibrage() === null };
  }, l20);
  verifier(g1.boutons && g1.ouvert.panneau && !g1.ouvert.modale && g1.ouvert.etape === "pret",
    "Réglages : deux boutons de calibrage ; « Calibrer la sensibilité » ouvre son panneau et ferme les Réglages", g1.ouvert);
  verifier(g1.marche === "marche" && g1.saisie.etape === "saisie" && g1.saisie.defaut === "20",
    "Démarrer → marche → J'ai fini → saisie du nombre de pas (20 proposé)", { marche: g1.marche, saisie: g1.saisie, vus: g1.vus });
  const r = g1.res && g1.res.resultat;
  verifier(!!r && r.actuel === attendu.actuel && r.conseil.sens === attendu.conseil.sens && r.conseil.n === attendu.conseil.n &&
    r.fiable === attendu.fiable && attendu.conseil.sens === "ultra",
    "résultat = celui du banc : " + (r && r.actuel) + " pas comptés avec le réglage actuel, conseil « " + fr["config.steps.sens.ultra"] +
    " » (" + (r && r.conseil.n) + " pour 20)", { app: r && r.conseil, banc: attendu.conseil });
  verifier(g1.texteRes.indexOf(fr["config.steps.sens.ultra"]) >= 0 && !/11[.,]2/.test(g1.texteRes),
    "le panneau nomme le cran, sans chiffre de seuil", g1.texteRes);
  verifier(JSON.stringify(g1.sansAppliquer) === JSON.stringify(g1.avant),
    "tant qu'on n'a pas touché « Appliquer » : aucun réglage changé, tracker immobile", { avant: g1.avant, apres: g1.sansAppliquer });
  verifier(g1.apres.seuil === 11.2 && g1.apres.delai === 400 && /"stepThreshold":11.2/.test(g1.apres.prefs) && g1.ferme,
    "« Appliquer » : sensibilité enregistrée pour tous les plans, panneau fermé", g1.apres);
  verifier(Math.abs(g1.apres.ref - 1.7) < 0.1 && /"podoCadenceRef"/.test(g1.apres.prefs),
    "cadence de la marche mémorisée (" + g1.apres.ref + " pas/s)", g1.apres.ref);

  // Réglage qui compte déjà juste : rien à changer. Puis annulation en cours de marche.
  const g1b = await page.evaluate(async function (lignes) {
    const S = window.__pd, A = window.KtaPodoAssistant;
    const clic = function (quoi) { document.querySelector('#kta-podo-calib [data-podo-cal="' + quoi + '"]').click(); };
    A.calibrerPas(); clic("demarrer"); await S.pause(300);
    S.jouer(lignes); clic("fini"); clic("resultat");
    const texte = document.getElementById("kta-podo-calib").textContent;
    const actions = Array.prototype.map.call(document.querySelectorAll("#kta-podo-calib .kta-podo-ligne [data-podo-cal]"),
      function (b) { return b.getAttribute("data-podo-cal"); });
    clic("appliquer-pas");
    A.calibrerPas(); clic("demarrer"); await S.pause(300);
    S.jouer(lignes.slice(0, 300));
    clic("annuler");
    return { texte: texte, actions: actions, seuil: window.APP_CONFIG.stepThreshold, annule: A.calibrage() === null && !document.getElementById("kta-podo-calib") };
  }, l20);
  verifier(g1b.texte.indexOf(fr["podo.cal.pas.juste"]) >= 0 && g1b.actions.length === 1 && g1b.seuil === 11.2,
    "calibrage refait avec le bon réglage : « " + fr["podo.cal.pas.juste"] + " », un seul bouton", g1b);
  verifier(g1b.annule, "Annuler en cours de marche : panneau fermé, rien de gardé");

  // ── D'un point à un autre ── galerie fictive de 100 m, deux points à 80 m l'un de l'autre.
  await reglages(page, { cfg_stepThreshold: 13 });
  const s = signal("poche");
  const n60 = compteNode(P.creerAncien({ seuil: 13, delaiMs: 400 }), s.ech);
  const g2 = await page.evaluate(async function (a) {
    const S = window.__pd, A = window.KtaPodoAssistant, C = window.APP_CONFIG, sc = C.scale;
    const x0 = S.centre.x - 40 * sc, y = S.centre.y;
    window.setRoads([{ uid: "rd_pd_c", type: "principal", points: [{ x: x0 - 10 * sc, y: y }, { x: x0 + 90 * sc, y: y }] }]);
    if (window.RoadGraph) window.RoadGraph.invalidate();
    C.smartNav = true;
    const ici = function (m, opts) { window.recalerTrackerSurPoint(x0 + m * sc, y, 0, opts || { dansGalerie: true }); };
    const lire = function () { const c = A.calibrage(); return c ? { etape: c.etape, note: c.note, mesure: c.mesure } : null; };
    const attendreFin = async function () { for (let i = 0; i < 40 && A.calibrage() && A.calibrage().etape === "calcul"; i++) await S.pause(50); };
    const out = {};
    window.afficherConfig(); await S.pause(300);
    document.getElementById("cfg_podo_calib_longueur").click(); await S.pause(300);
    out.ouvert = lire();
    out.consigne = document.getElementById("kta-podo-calib").textContent;
    out.arrete = document.getElementById("kta-podo-cal-etat").textContent;
    await window.requestPermission(); window.startTracking();
    // Cap vers la droite du plan.
    const ecart = window.getPlanRelHeading() - (window.__capBoussole || 0);
    window.__capBoussole = ((90 - ecart) % 360 + 360) % 360;
    const ev = new Event("deviceorientationabsolute");
    Object.defineProperty(ev, "webkitCompassHeading", { value: window.__capBoussole });
    window.dispatchEvent(ev);
    ici(0); out.depart = lire();
    // 1. Trop court : 15 s de marche.
    S.jouer(a.lignes.slice(0, 900)); ici(20); await attendreFin(); out.court = lire();
    // 2. Suivi arrêté en route.
    S.jouer(a.lignes.slice(0, 300)); window.stopTracking(); window.startTracking(); S.jouer(a.lignes.slice(300, 3600));
    ici(0); await attendreFin(); out.arret = lire();
    // 3. Clic sur la carte en route : départ perdu.
    S.jouer(a.lignes.slice(0, 600));
    window.modeRecalage = true;
    window.map.fire("click", { latlng: window.L.latLng(C.imageHeight - y, x0 + 5 * sc) });
    await S.pause(50); out.clic = lire();
    // 4. Téléportation : pas un départ.
    ici(0, { teleport: true }); out.teleport = lire();
    // 5. Mesure propre : 60 s de marche, 80 m de galerie entre les deux « Je suis ici ».
    ici(0); out.redepart = lire();
    S.jouer(a.lignes);
    out.pasAvant = window.getStepCount();
    const avant = C.stepLength;
    ici(80); await attendreFin(); out.resultat = lire();
    out.texte = document.getElementById("kta-podo-calib").textContent;
    out.sansAppliquer = C.stepLength === avant;
    document.querySelector('#kta-podo-calib [data-podo-cal="appliquer-longueur"]').click();
    out.longueur = C.stepLength;
    out.prefs = JSON.parse(localStorage.getItem("app_user_prefs") || "{}").stepLength;
    out.ferme = A.calibrage() === null;
    window.stopTracking();
    return out;
  }, { lignes: s.lignes });
  verifier(g2.ouvert && g2.ouvert.etape === "depart" && /50/.test(g2.consigne) && /60/.test(g2.consigne) &&
    g2.arrete === fr["podo.cal.lg.suiviArrete"], "panneau « Calibrer la taille du pas » : consigne (50 m, 60 pas), suivi arrêté signalé",
    { ouvert: g2.ouvert, etat: g2.arrete });
  verifier(g2.depart && g2.depart.etape === "marche", "premier « Je suis ici » : départ noté", g2.depart);
  verifier(g2.court && g2.court.etape === "marche" && g2.court.note === "refus.pas",
    "second point après 27 pas : refusé (trop court), ce point devient le départ", g2.court);
  verifier(g2.arret && g2.arret.etape === "marche" && g2.arret.note === "motif.arret",
    "suivi arrêté puis relancé en route : mesure écartée, raison dite", g2.arret);
  verifier(g2.clic && g2.clic.etape === "depart" && g2.clic.note === "perdu" && g2.teleport.etape === "depart",
    "clic sur la carte en route, puis téléportation : départ perdu, à refaire", { clic: g2.clic, teleport: g2.teleport });
  const mes = g2.resultat && g2.resultat.mesure;
  verifier(g2.redepart.etape === "marche" && g2.pasAvant === n60 && !!mes && g2.resultat.etape === "resultat" &&
    mes.pas === n60 && mes.src === "reseau" && Math.abs(mes.distanceM - 80) < 0.5 && Math.abs(mes.m - 80 / n60) < 0.005,
    "mesure propre : " + (mes && Math.round(mes.distanceM)) + " m sur le réseau pour " + (mes && mes.pas) + " pas comptés = " +
    (mes && mes.m.toFixed(3)) + " m par pas", g2.resultat);
  verifier(g2.sansAppliquer && g2.longueur === Math.round(80 / n60 * 100) / 100 && g2.prefs === g2.longueur && g2.ferme,
    "rien de changé avant « Appliquer » ; ensuite taille du pas = " + g2.longueur + " m, enregistrée pour tous les plans", g2);

  // ── Longueur du pas selon la cadence ──
  await page.evaluate(function () { window.setGlobalPodometre({ stepLength: 0.7 }); window.setGlobalPodoCadenceRef(1.8);
    window.setRoads([]); window.APP_CONFIG.smartNav = false; });
  const rapide = signal("soutenue");
  const nR = compteNode(P.creerAncien({ seuil: 13, delaiMs: 400 }), rapide.ech);
  const sansC = await rejouerCas(page, "soutenue");
  const c1 = await reglages(page, { cfg_podoCadence: true });
  const avecC = await rejouerCas(page, "soutenue");
  const facteur = 1 + P.CADENCE.pente * (2.1 - 1.8) / 1.8;
  const echelle = await page.evaluate(function () { return window.APP_CONFIG.scale; });
  const metres = function (r) { return Math.hypot(r.dx, r.dy) / echelle; };
  verifier(c1.avant.cadence === false && c1.conf.cadence === true && c1.prefs.podoCadence === true,
    "case « Adapter la longueur du pas à ma cadence » : éteinte à l'usine, cochée elle s'enregistre", c1.conf);
  verifier(Math.abs(metres(sansC) - nR * 0.7) < 0.05,
    "éteinte, marche soutenue : " + metres(sansC).toFixed(1) + " m pour " + nR + " pas de 0,7 m", metres(sansC));
  verifier(Math.abs(metres(avecC) - nR * 0.7 * facteur) < 0.02 * nR * 0.7 && metres(avecC) > metres(sansC) + 2,
    "allumée, marche soutenue (2,1 pas/s pour 1,8 de référence) : " + metres(avecC).toFixed(1) + " m (× " + facteur.toFixed(3) + " attendu)",
    { avec: metres(avecC), sans: metres(sansC) });
  await page.context().close();
}

async function sectionAppris(nav) {
  console.log("§ Longueur de pas proposée d'après les trajets entre deux « Je suis ici »");
  const page = await ouvrirPage(nav, { width: 1200, height: 800 });
  const fr = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "lang", "fr.json"), "utf8"));
  const s = signal("poche");
  const n60 = compteNode(P.creerAncien({ seuil: 13, delaiMs: 400 }), s.ech);
  const mAttendu = Math.round(80 / n60 * 1000) / 1000;
  await page.evaluate(function (lignes) {
    const S = window.__pd, C = window.APP_CONFIG, sc = C.scale;
    const x0 = S.centre.x - 40 * sc, y = S.centre.y;
    S.a = { CLE: window.KtaPodoAssistant.appris.CLE, lignes: lignes };
    const A = S.a;
    A.reseau = function (oui) {
      window.setRoads(oui ? [{ uid: "rd_pd_d", type: "principal", points: [{ x: x0 - 10 * sc, y: y }, { x: x0 + 90 * sc, y: y }] }] : []);
      if (window.RoadGraph) window.RoadGraph.invalidate();
    };
    A.ici = function (m, opts) { window.recalerTrackerSurPoint(x0 + m * sc, y, 0, opts || { dansGalerie: true }); };
    // Un trajet de 80 m entre deux « Je suis ici », 60 s de marche ; attend que l'observation soit rangée.
    A.trajet = async function (entre) {
      A.ici(0); S.jouer(A.lignes.slice(0, 1800)); if (entre) entre(); S.jouer(A.lignes.slice(1800)); A.ici(80);
      await S.pause(1900);
    };
    A.lire = function () { try { return JSON.parse(localStorage.getItem(A.CLE) || "null"); } catch (e) { return "illisible"; } };
    A.semer = function (obs, refus) { localStorage.setItem(A.CLE, JSON.stringify({ v: 1, obs: obs, refus: refus || null })); };
    A.toasts = function () {
      return Array.prototype.map.call(document.querySelectorAll("#kta-toasts > *"), function (x) { return x.textContent; });
    };
    A.plan = window.KtaPodometre.empreintePlan(window._currentLoadedPlanId);
    A.reseau(true);
    C.smartNav = true;
  }, s.lignes);
  await page.evaluate(async function () {
    await window.requestPermission(); window.startTracking();
    const ecart = window.getPlanRelHeading() - (window.__capBoussole || 0);
    window.__capBoussole = ((90 - ecart) % 360 + 360) % 360;
    const ev = new Event("deviceorientationabsolute");
    Object.defineProperty(ev, "webkitCompassHeading", { value: window.__capBoussole });
    window.dispatchEvent(ev);
  });

  const r0 = await reglages(page, {});
  const etat0 = await page.evaluate(async function () {
    window.afficherConfig(); await window.__pd.pause(300);
    const e = document.getElementById("cfg_podo_appris_etat");
    const out = { etat: e ? e.textContent : null, boutons: document.querySelectorAll("#cfg_podo_appris [data-podo-appris]").length };
    const m = document.getElementById("kta-cfg-modal"); if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); }
    await window.__pd.pause(200);
    return out;
  });
  verifier(r0.avant.apprendre === true && r0.conf.apprendre === true && !("podoApprendre" in r0.prefs),
    "« Proposer d'ajuster ma longueur de pas » : coché à l'usine, sans rien écrire", { case: r0.avant.apprendre, conf: r0.conf.apprendre });
  verifier(etat0.etat === fr["podo.appris.aucune"] && etat0.boutons === 0, "Réglages, appareil neuf : « " + etat0.etat + " », aucun bouton", etat0);

  // 1. Un premier trajet propre : une observation, rien de proposé.
  const t1 = await page.evaluate(async function () {
    const A = window.__pd.a;
    await A.trajet();
    return { stock: A.lire(), plan: A.plan, planId: String(window._currentLoadedPlanId), prefs: localStorage.getItem("app_user_prefs") || "",
      longueur: window.APP_CONFIG.stepLength, toasts: A.toasts(), brut: localStorage.getItem(A.CLE) };
  });
  const o1 = t1.stock && t1.stock.obs && t1.stock.obs[0];
  verifier(!!o1 && t1.stock.obs.length === 1 && o1.pas === n60 && Math.abs(o1.d - 80) < 0.5 && Math.abs(o1.m - mAttendu) < 0.005,
    "trajet de 80 m sur le réseau, " + n60 + " pas comptés : une observation de " + (o1 && o1.m) + " m par pas", t1.stock);
  verifier(!!o1 && Object.keys(o1).sort().join() === "d,m,pas,plan,t" && o1.plan === t1.plan && /^[0-9a-f]{8}$/.test(o1.plan) &&
    t1.brut.indexOf(t1.planId) < 0 && !/"x"|"y"|lat|lng/.test(t1.brut),
    "observation : date, empreinte du plan, distance, pas, mètres par pas — ni position, ni identifiant du plan", o1);
  verifier(t1.prefs.indexOf("obs") < 0 && t1.prefs.indexOf(t1.plan) < 0 && t1.longueur === 0.7,
    "rangée à part des préférences ; taille du pas inchangée (0,7 m)", { longueur: t1.longueur });
  verifier(!t1.toasts.some(function (x) { return x.indexOf("0,74") >= 0; }), "une seule mesure : rien de proposé", t1.toasts);

  // 2. Quatre mesures d'une sortie plus ancienne, puis un trajet : la proposition arrive, en toast.
  const t2 = await page.evaluate(async function () {
    const A = window.__pd.a, J = 24 * 3600 * 1000, t0 = Date.now() - 3 * J;
    const anciennes = [0, 1, 2, 3].map(function (i) { return { t: t0 + i * 900000, plan: A.plan, d: 80 + i * 10, pas: Math.round((80 + i * 10) / 0.74), m: 0.74 }; });
    A.semer(anciennes.concat(A.lire().obs));
    await A.trajet();
    return { est: window.KtaPodoAssistant.appris.etat().est, n: A.lire().obs.length, toasts: A.toasts(), longueur: window.APP_CONFIG.stepLength,
      prefs: JSON.parse(localStorage.getItem("app_user_prefs") || "{}") };
  });
  const propose = function (x) { return x.indexOf("0,74") >= 0 && x.indexOf("0,70") >= 0; };
  verifier(t2.n === 6 && t2.est.proposer === true && t2.est.m === 0.74 && t2.est.sorties === 2,
    "6 mesures sur 2 sorties : proposition de " + t2.est.m + " m (réglage 0,70 m)", t2.est);
  verifier(t2.toasts.filter(propose).length === 1, "toast de proposition, une fois : « " + (t2.toasts.filter(propose)[0] || "") + " »", t2.toasts);
  verifier(t2.longueur === 0.7 && !("stepLength" in t2.prefs), "🩸 rien n'est appliqué sans accord : la taille du pas reste 0,7 m", t2.longueur);

  // 3. Réglages : la ligne, Ne pas appliquer, la liste, Appliquer.
  const t3 = await page.evaluate(async function () {
    const S = window.__pd, A = S.a, out = {};
    const lire = function () {
      const z = document.getElementById("cfg_podo_appris");
      return { etat: z.querySelector("#cfg_podo_appris_etat").textContent,
        boutons: Array.prototype.map.call(z.querySelectorAll("[data-podo-appris]"), function (b) { return b.getAttribute("data-podo-appris"); }) };
    };
    const clic = function (quoi) { document.querySelector('#cfg_podo_appris [data-podo-appris="' + quoi + '"]').click(); };
    window.afficherConfig(); await S.pause(300);
    out.ligne = lire();
    clic("refuser"); out.refuse = lire(); out.refus = A.lire().refus; out.longueurRefus = window.APP_CONFIG.stepLength;
    const m = document.getElementById("kta-cfg-modal"); m.querySelector(".kta-panneau-close").click(); await S.pause(200);
    const avant = A.toasts().length;
    await A.trajet();
    out.toastsApresRefus = A.toasts().slice(avant);
    window.afficherConfig(); await S.pause(300);
    out.rouvert = lire();
    clic("mesures"); await S.pause(300);
    const fen = document.querySelectorAll(".kta-readme-modal-overlay");
    const alerte = fen[fen.length - 1];
    out.liste = alerte ? alerte.textContent : "";
    const ok = alerte ? alerte.querySelector("button.kta-btn-primary, .kta-readme-modal-boite button") : null;
    if (alerte) { const btns = alerte.querySelectorAll("button"); btns[btns.length - 1].click(); }
    await S.pause(300);
    clic("appliquer-refusee");
    out.applique = { longueur: window.APP_CONFIG.stepLength, prefs: JSON.parse(localStorage.getItem("app_user_prefs") || "{}").stepLength,
      champ: document.getElementById("cfg_stepLength").value, ligne: lire(), refus: A.lire().refus, n: A.lire().obs.length };
    document.getElementById("kta-cfg-modal").querySelector(".kta-panneau-close").click(); await S.pause(200);
    return out;
  });
  verifier(t3.ligne.etat.indexOf("0,74") >= 0 && t3.ligne.boutons.join() === "appliquer,refuser,mesures,raz",
    "Réglages : « " + t3.ligne.etat + " » · Appliquer, Ne pas appliquer, Voir, Remettre à zéro", t3.ligne);
  verifier(!!t3.refus && t3.refus.m === 0.74 && t3.longueurRefus === 0.7 && t3.refuse.boutons.indexOf("refuser") < 0 &&
    t3.refuse.etat.indexOf(fr["podo.appris.etatRefusee"].split(" :")[0]) === 0,
    "« Ne pas appliquer » : refus mémorisé, taille du pas inchangée, ligne « " + t3.refuse.etat + " »", t3.refuse);
  verifier(!t3.toastsApresRefus.some(propose), "après un refus, un nouveau trajet ne repropose pas la même valeur", t3.toastsApresRefus);
  verifier((t3.liste.match(/0,74/g) || []).length >= 6 && /80 m/.test(t3.liste), "« Voir les trajets mesurés » : une ligne par trajet (date, distance, pas, mètres par pas)",
    t3.liste.slice(0, 200));
  verifier(t3.applique.longueur === 0.74 && t3.applique.prefs === 0.74 && Number(t3.applique.champ) === 0.74 && t3.applique.refus === null &&
    t3.applique.n === 7 && t3.applique.ligne.boutons.indexOf("appliquer") < 0,
    "« Appliquer » : taille du pas = 0,74 m pour tous les plans, champ des Réglages à jour, plus rien à proposer", t3.applique);

  // 4. Remise à zéro, réglage changé à la main, case décochée.
  const t4 = await page.evaluate(async function () {
    const S = window.__pd, A = S.a, out = {};
    const fermer = async function () { document.getElementById("kta-cfg-modal").querySelector(".kta-panneau-close").click(); await S.pause(200); };
    const obs = A.lire().obs;
    window.afficherConfig(); await S.pause(300);
    document.querySelector('#cfg_podo_appris [data-podo-appris="raz"]').click();
    out.raz = { stock: localStorage.getItem(A.CLE), etat: document.getElementById("cfg_podo_appris_etat").textContent };
    await fermer();
    A.semer(obs);
    window.afficherConfig(); await S.pause(300);
    const champ = document.getElementById("cfg_stepLength"); champ.value = "0.7"; champ.dispatchEvent(new Event("change", { bubbles: true }));
    out.main = { stock: localStorage.getItem(A.CLE), longueur: window.APP_CONFIG.stepLength };
    A.semer(obs);
    const sel = document.getElementById("cfg_stepThreshold"); sel.value = "12"; sel.dispatchEvent(new Event("change", { bubbles: true }));
    out.sens = localStorage.getItem(A.CLE);
    sel.value = "13"; sel.dispatchEvent(new Event("change", { bubbles: true }));
    document.getElementById("cfg_podoApprendre").click();
    out.coupe = { conf: window.APP_CONFIG.podoApprendre, prefs: JSON.parse(localStorage.getItem("app_user_prefs")).podoApprendre };
    await fermer();
    await A.trajet();
    out.coupeStock = localStorage.getItem(A.CLE);
    window.setGlobalPodoOption("podoApprendre", null);
    return out;
  });
  verifier(t4.raz.stock === null && t4.raz.etat === fr["podo.appris.aucune"], "« Remettre à zéro » : mesures effacées", t4.raz);
  verifier(t4.main.stock === null && t4.main.longueur === 0.7 && t4.sens === null,
    "taille du pas ou sensibilité changée à la main : les mesures sont oubliées (le réglage manuel gagne)", { main: t4.main, sens: t4.sens });
  verifier(t4.coupe.conf === false && t4.coupe.prefs === false && t4.coupeStock === null,
    "case décochée : un trajet ne laisse plus aucune mesure", t4);

  // 5. Ce qui ne fait pas une observation.
  const t5 = await page.evaluate(async function () {
    const S = window.__pd, A = S.a, out = {};
    const n = function () { const d = A.lire(); return d ? d.obs.length : 0; };
    await A.trajet(function () { window.stopTracking(); window.startTracking(); });
    out.arret = n();
    A.ici(0); S.jouer(A.lignes.slice(0, 900)); A.ici(20); await S.pause(1900);
    out.court = n();
    A.reseau(false);
    await A.trajet();
    out.horsReseau = n();
    A.reseau(true);
    const vrai = window.ItiSurvol.urgenceEnCours;
    window.ItiSurvol.urgenceEnCours = function () { return "sortie"; };
    await A.trajet();
    out.urgence = n();
    window.ItiSurvol.urgenceEnCours = vrai;
    A.ici(0); S.jouer(A.lignes); A.ici(80, { teleport: true }); await S.pause(1900);
    out.teleport = n();
    await A.trajet();
    out.propre = n();
    return out;
  });
  verifier(t5.arret === 0 && t5.court === 0 && t5.horsReseau === 0 && t5.urgence === 0 && t5.teleport === 0 && t5.propre === 1,
    "pas d'observation : suivi arrêté en route, trajet trop court, pas de réseau entre les deux points, urgence en cours, téléportation ; un trajet propre en fait une",
    t5);

  // 6. Plan dont les mesures s'écartent de celles des autres plans : alerte d'échelle, pas de proposition.
  const t6 = await page.evaluate(async function () {
    const S = window.__pd, A = S.a, J = 24 * 3600 * 1000, t0 = Date.now() - 10 * J;
    const o = function (i, plan, m) { return { t: t0 + i * J, plan: plan, d: 90, pas: Math.round(90 / m), m: m }; };
    A.semer([o(0, "aaaaaaaa", 0.58), o(0.1, "aaaaaaaa", 0.585), o(0.2, "aaaaaaaa", 0.58), o(1, "bbbbbbbb", 0.59), o(1.1, "bbbbbbbb", 0.58),
      o(1.2, "bbbbbbbb", 0.585), o(2, A.plan, 0.74), o(2.1, A.plan, 0.74)]);
    const avant = A.toasts().length;
    await A.trajet();
    const est = window.KtaPodoAssistant.appris.etat().est;
    const toasts = A.toasts().slice(avant);
    window.afficherConfig(); await S.pause(300);
    const z = document.getElementById("cfg_podo_appris");
    const out = { est: est, toasts: toasts, etat: z.querySelector("#cfg_podo_appris_etat").textContent,
      boutons: Array.prototype.map.call(z.querySelectorAll("[data-podo-appris]"), function (b) { return b.getAttribute("data-podo-appris"); }),
      longueur: window.APP_CONFIG.stepLength };
    document.getElementById("kta-cfg-modal").querySelector(".kta-panneau-close").click(); await S.pause(200);
    window.stopTracking();
    return out;
  });
  verifier(t6.est.planCourantEcarte === true && t6.est.m === 0.58 && t6.toasts.some(function (x) { return x.indexOf(fr["podo.appris.toastPlan"]) >= 0; }) &&
    !t6.toasts.some(function (x) { return x.indexOf(fr["podo.appris.toast"].split(" :")[0]) >= 0; }),
    "ce plan mesure 0,74 m quand deux autres plans donnent 0,58 m : alerte « " + fr["podo.appris.toastPlan"] + " », pas de proposition", t6);
  verifier(t6.etat === fr["podo.appris.etatPlan"] && t6.boutons.indexOf("appliquer") < 0 && t6.longueur === 0.7,
    "Réglages : l'échelle du plan est mise en cause, aucun bouton Appliquer", { etat: t6.etat, boutons: t6.boutons });
  await page.context().close();
}

async function sectionTelephone(nav) {
  console.log("§ Téléphone 390×844 — panneau de diagnostic");
  const page = await ouvrirPage(nav, { width: 390, height: 844 });
  const g = await page.evaluate(async function () {
    window.KtaPodoAssistant.ouvrirDiagnostic();
    await window.__pd.pause(200);
    const p = document.getElementById("kta-podo-diag").getBoundingClientRect();
    const btn = Array.prototype.map.call(document.querySelectorAll("#kta-podo-diag button"), function (b) {
      const r = b.getBoundingClientRect(); return { l: Math.round(r.width), h: Math.round(r.height) };
    });
    return { gauche: p.left, droite: p.right, bas: p.bottom, largeur: window.innerWidth, hauteur: window.innerHeight,
      boutons: btn };
  });
  verifier(g.gauche >= 0 && g.droite <= g.largeur && g.bas <= g.hauteur, "panneau entier dans l'écran", g);
  verifier(g.boutons.every(function (b) { return b.h >= 40 && b.l >= 40; }), "boutons d'au moins 40 px", g.boutons);
  await capture(page, "tel-diag");
  await page.evaluate(function () { window.KtaPodoAssistant.fermerDiagnostic(); });
  await page.context().close();
}

(async function main() {
  const nav = await lancerNavigateur(chromium);
  try {
    const page = await sectionUsine(nav);
    await sectionDiagnostic(page);
    await page.context().close();
    await sectionCrans(nav);
    await sectionNouveau(nav);
    await sectionGalerie(nav);
    await sectionCalibrage(nav);
    await sectionAppris(nav);
    await sectionTelephone(nav);
  } catch (e) {
    problemes.push("exception : " + (e && e.stack || e));
    console.log("  ❌ exception : " + (e && e.stack || e));
  }
  await nav.close();
  console.log("");
  console.log(okN + " vérification(s) passée(s), " + problemes.length + " problème(s)");
  if (problemes.length) { console.log("❌ CHECKUP ROUGE — comptage des pas"); process.exit(1); }
  console.log("🎉 CHECKUP VERT — comptage des pas");
  process.exit(0);
})();
