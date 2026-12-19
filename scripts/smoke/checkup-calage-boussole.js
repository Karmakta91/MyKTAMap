#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-calage-boussole.js — checkup (pas un hook) du calage manuel de la boussole dans l'app réelle
// (js/boussoleCalage.js, appliqué par js/tracking.js > _getCorrectedHeading ; fenêtre de la boussole : js/compass.js ;
// section « Boussole » des Réglages du tracker : js/trackerReglages.js)
// =====================================================================
// Sur le plan listé par `data/index.json` (le relevé fictif s'il y est). Cap simulé par `webkitCompassHeading`
// (iOS), sens d'écran simulé par `screen.orientation.angle` + événement `change`.
//   sans cap reçu : calage indisponible, dit, rien d'enregistré · « Je regarde le Nord » → cap affiché 0 (rose,
//   angle de la fenêtre, getCurrentHeading), toast de réussite · −5 / +5 / −90 / +90 tournent la rose en direct ·
//   −1 / +1 aussi (même sens, cumul juste au degré, rangée −90 −5 −1 +1 +5 +90, libellés, icônes) · correction
//   toujours dans ]-180, 180] (passage par ±180, marche de 300 pas comparée au calcul en entiers) ·
//   un calage par sens d'écran (iPad : le cap lu suit déjà l'écran) · getPlanRelHeading suit (offset Nord du plan
//   gardé) · persistance au rechargement · section « Boussole » des Réglages du tracker (portée « cet appareil »,
//   valeur sur le titre, cap affiché) · « Remettre à zéro » : confirmation, tous les sens effacés · ligne de log
//   « [Tracking] Heading » avec le calage · téléphone 390 px : fenêtre de la boussole et section dans l'écran,
//   six pas sur UNE rangée, chacun ≥ 32 px de large (au doigt) et 44 px de haut, nombre entier visible ; croix en
//   haut à droite. Moteurs : KTA_MOTEURS (Chromium puis WebKit par défaut).
// ⚠️ Chromium : `hasTouch` donne maxTouchPoints 1 (un vrai iPad : 5) ; l'iPad est simulé par l'UA « Macintosh » et
//   maxTouchPoints 5 posés avant les scripts de l'app. Le vrai magnétomètre n'est pas testé ici.
// 🩸 Les écouteurs d'orientation sont posés par requestPermission(), pas par la boussole seule : appelé avant tout cap.
// Captures : $CALAGE_SHOTS (aucune sans lui). Usage : node scripts/smoke/checkup-calage-boussole.js
"use strict";

const { moteurs, lancerMoteur } = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const fs = require("fs");
const path = require("path");
require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const SHOTS = process.env.CALAGE_SHOTS || "";
const PAS_ATTENDUS = ["−90°", "−5°", "−1°", "+1°", "+5°", "+90°"];
let MOTEUR = "";
const CLE = "myktamap_boussole_calage_v1";
const UA_IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) " +
  "Version/18.0 Safari/605.1.15";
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

async function capture(page, nom) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, MOTEUR + "-" + nom + ".png") });
}

// Contexte neuf : iPad (UA Mac + 5 points de contact) ou téléphone ; angle d'écran piloté par window.__ktaAngle.
async function nouvellePage(nav, taille, ipad) {
  const opts = { viewport: taille, serviceWorkers: "block", hasTouch: true, deviceScaleFactor: 2 };
  if (ipad) opts.userAgent = UA_IPAD;
  const ctx = await nav.newContext(opts);
  // 🩸 WebKit ne connaît pas ces permissions et refuse alors l'ouverture de la PAGE (pas l'appel) : Chromium seul.
  if (nav.browserType().name() === "chromium") {
    await ctx.grantPermissions(["accelerometer", "gyroscope", "magnetometer"], { origin: BASE });
  }
  const page = await ctx.newPage();
  await page.addInitScript(function (arg) {
    for (const k in arg.ls) { try { localStorage.setItem(k, arg.ls[k]); } catch (e) { /* stockage refusé */ } }
    if (arg.ipad) Object.defineProperty(Navigator.prototype, "maxTouchPoints", { get: function () { return 5; } });
    if (window.ScreenOrientation) {
      Object.defineProperty(ScreenOrientation.prototype, "angle",
        { configurable: true, get: function () { return window.__ktaAngle || 0; } });
    }
  }, { ls: LS_PREGATES, ipad: !!ipad });
  page.__logsCap = [];
  page.on("console", function (m) {
    const t = m.text();
    if (/\[Tracking\] Heading/.test(t)) page.__logsCap.push(t);
    if (m.type() === "error" && !/version\.json|ping\.html|live-config|favicon|Licence-pro|404/i.test(t)) {
      problemes.push("console : " + t); console.log("  ❌ console : " + t);
    }
    if (/\[I18n\] Clé manquante/.test(t)) { problemes.push("i18n : " + t); console.log("  ❌ i18n : " + t); }
  });
  page.on("pageerror", function (e) { problemes.push("pageerror : " + e.message); console.log("  ❌ pageerror : " + e.message); });
  return page;
}

async function ouvrirPlan(page) {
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
  await page.evaluate(function () {
    const m = document.getElementById("kta-session-modal");
    if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
    const S = window.__bc = {};
    // Cap iOS : un seul des deux types a un écouteur (deviceorientationabsolute en Chromium).
    S.cap = function (h) {
      ["deviceorientationabsolute", "deviceorientation"].forEach(function (type) {
        const e = new Event(type);
        Object.defineProperty(e, "webkitCompassHeading", { value: h });
        window.dispatchEvent(e);
      });
    };
    S.ecran = function (a) {
      window.__ktaAngle = a;
      if (screen.orientation) screen.orientation.dispatchEvent(new Event("change"));
    };
    S.ls = function () { return localStorage.getItem("myktamap_boussole_calage_v1"); };
    S.round = function (v) { return Math.round(v * 10) / 10; };
    S.affiche = function () {
      const a = document.querySelector("#kta-compass-full-overlay .kta-compass-angle-display");
      const r = document.querySelector("#kta-compass-full-overlay .kta-compass-rotating-rose");
      return { angle: a ? a.textContent : null, rose: r ? r.style.transform : null,
        cap: S.round(window.getCurrentHeading()), plan: S.round(window.getPlanRelHeading()),
        nordPlan: typeof window.getPlanNorthOffset === "function" ? (window.getPlanNorthOffset() || 0) : 0,
        etat: window.getCapBoussoleEtat() };
    };
    S.bloc = function (hote) {
      const el = document.querySelector(hote);
      if (!el) return null;
      const txt = function (n) { const x = el.querySelector('[data-bcal="' + n + '"]'); return x ? x.textContent : null; };
      const vu = function (n) { const x = el.querySelector('[data-bcal="' + n + '"]'); return !!x && !x.hidden && x.offsetParent !== null; };
      return { etat: txt("etat"), cales: txt("cales"), cap: txt("cap"), indispo: vu("indispo"), actions: vu("actions"),
        pied: vu("pied") };
    };
  });
}

// Fenêtre plein écran de la boussole ouverte, prête à lire.
async function ouvrirBoussole(page) {
  await page.evaluate(function () { window.CompassWidget.show(); window.CompassWidget.openFull(); });
  await page.waitForTimeout(400);
}

async function cliquer(page, selecteur) {
  const l = page.locator(selecteur).first();
  await l.scrollIntoViewIfNeeded();
  await l.click();
  await page.waitForTimeout(350);
}

// Rangée des pas d'un hôte : libellés, icônes, bulles, boîtes (une seule rangée = même haut), nombre non coupé.
function lireRangee(hote) {
  const btns = Array.prototype.slice.call(document.querySelectorAll(hote + " [data-bcal-pas]"));
  const bloc = document.querySelector(hote + " .kta-bcal").getBoundingClientRect();
  return { doigt: matchMedia("(any-pointer: coarse)").matches, bloc: [Math.round(bloc.left), Math.round(bloc.right)],
    large: document.documentElement.scrollWidth, btns: btns.map(function (b) {
      const r = b.getBoundingClientRect(), sp = b.querySelector("span"), ico = b.querySelector("svg.kta-ico");
      return { pas: b.getAttribute("data-bcal-pas"), t: b.textContent.trim(), titre: b.getAttribute("aria-label"),
        ico: ico ? (ico.getAttribute("class").match(/kta-ico-(rotate-c?cw)/) || [])[1] : null,
        l: Math.round(r.left), r: Math.round(r.right), top: Math.round(r.top), w: Math.round(r.width),
        h: Math.round(r.height), coupe: sp ? sp.scrollWidth > b.clientWidth : true };
    }) };
}

// Rangée lisible et touchable : 6 pas dans l'ordre, une seule ligne, dans le bloc et l'écran, ≥ 32 px de large
// au doigt (≥ 24 px à la souris) et 44 px de haut, nombre entier visible.
function verifierRangee(R, ou, largeurEcran) {
  const minW = R.doigt ? 32 : 24;
  verifier(R.btns.map(function (b) { return b.t; }).join(" ") === PAS_ATTENDUS.join(" "),
    ou + " : pas dans l'ordre " + PAS_ATTENDUS.join(" "), R.btns.map(function (b) { return b.t; }));
  verifier(R.btns.every(function (b) { return b.top === R.btns[0].top; }) &&
    R.btns.every(function (b) { return b.l >= R.bloc[0] - 1 && b.r <= R.bloc[1] + 1 && b.l >= 0 && b.r <= largeurEcran; }) &&
    R.large <= largeurEcran, ou + " : une seule rangée, dans le bloc et dans l'écran", R);
  verifier(R.btns.every(function (b) { return b.w >= minW && b.h >= 44 && !b.coupe; }),
    ou + " : chaque pas ≥ " + minW + " px de large" + (R.doigt ? " (au doigt)" : "") + ", 44 px de haut, nombre entier",
    R.btns.map(function (b) { return b.t + " " + b.w + "×" + b.h + (b.coupe ? " coupé" : ""); }));
}

const HOTE_B = "#kta-compass-calage";
const HOTE_R = "#cfg_boussole_calage";

async function sectionIPad(nav) {
  console.log("§ iPad 1024 × 1366 — calage dans la fenêtre de la boussole, sens d'écran, persistance, Réglages");
  const page = await nouvellePage(nav, { width: 1024, height: 1366 }, true);
  await ouvrirPlan(page);
  await page.evaluate(function () { window.__bc.ecran(0); return window.requestPermission(); });
  await page.waitForTimeout(300);

  // ── Sans cap reçu ──
  await ouvrirBoussole(page);
  const V = await page.evaluate(function (h) {
    const S = window.__bc, C = window.KtaBoussoleCalage;
    return { bloc: S.bloc(h), nord: C.regarderNord(), tourner: C.tourner(5), ls: S.ls(), etat: window.getCapBoussoleEtat(),
      titre: (document.querySelector(h + " .kta-bcal-titre") || {}).textContent };
  }, HOTE_B);
  verifier(V.bloc && V.etat.capteur === false, "fenêtre de la boussole : bloc de calage présent, aucun cap reçu", V);
  verifier(V.bloc && V.bloc.indispo && !V.bloc.actions, "sans cap : « indisponible » dit, boutons de calage absents", V.bloc);
  verifier(V.nord === false && V.tourner === false && V.ls === null, "sans cap : rien n'est enregistré", V);
  await capture(page, "ipad-1-sans-capteur");

  // ── Cap 90°, iPad portrait ──
  await page.evaluate(function () { window.__bc.cap(90); });
  await page.waitForTimeout(400);
  const A = await page.evaluate(function (h) { return { a: window.__bc.affiche(), bloc: window.__bc.bloc(h) }; }, HOTE_B);
  verifier(A.a.etat.capteur && A.a.cap === 90 && A.a.angle === "90°", "cap reçu : 90° affiché, aucun calage", A.a);
  verifier(A.bloc.actions && !A.bloc.indispo && !A.bloc.pied, "boutons de calage montrés, « Remettre à zéro » absent sans calage", A.bloc);
  await capture(page, "ipad-2-avant-calage");

  const nordPlan = A.a.nordPlan;
  await cliquer(page, HOTE_B + ' [data-bcal-action="nord"]');
  const N = await page.evaluate(function (h) {
    const msg = window.I18n.t("compass.calage.fait", { sens: window.I18n.t("compass.calage.sens.0") });
    return { a: window.__bc.affiche(), bloc: window.__bc.bloc(h), ls: window.__bc.ls(),
      toast: document.body.innerText.indexOf(msg) >= 0, msg: msg };
  }, HOTE_B);
  verifier(N.a.cap === 0 && N.a.angle === "0°" && /rotate\(-?0deg\)/.test(N.a.rose),
    "« Je regarde le Nord » : cap affiché 0° (angle et rose de la fenêtre)", N.a);
  verifier(N.ls === JSON.stringify({ 0: -90 }), "enregistré sous " + CLE + " pour le portrait seulement", N.ls);
  verifier(N.a.etat.capSansCalage === 90 && N.a.etat.calage === -90, "cap brut gardé (90°), calage −90° à part", N.a.etat);
  verifier(N.a.plan === ((nordPlan % 360) + 360) % 360, "getPlanRelHeading suit (cap 0 + Nord du plan " + nordPlan + "°)", N.a);
  verifier(N.toast, "toast de réussite « " + N.msg + " »", N);
  verifier(/90/.test(N.bloc.etat) && N.bloc.pied, "état du sens d'écran dit (« " + N.bloc.etat + " »), « Remettre à zéro » montré", N.bloc);
  await capture(page, "ipad-3-cale-portrait");

  // ── Le capteur bouge : le calage suit ──
  await page.evaluate(function () { window.__bc.cap(100); });
  await page.waitForTimeout(300);
  const M = await page.evaluate(function () { return window.__bc.affiche(); });
  verifier(M.cap === 10 && M.angle === "10°", "capteur à 100° : cap affiché 10° (calage appliqué en direct)", M);

  // ── Boutons de la rose ──
  const pas = [["-5", 15], ["90", 285], ["-90", 15], ["5", 10]];
  const vus = [];
  for (let i = 0; i < pas.length; i++) {
    await cliquer(page, HOTE_B + ' [data-bcal-pas="' + pas[i][0] + '"]');
    const r = await page.evaluate(function () { return window.__bc.affiche(); });
    vus.push(pas[i][0] + " → " + r.cap + "°");
    verifier(r.cap === pas[i][1] && r.angle === pas[i][1] + "°" && r.plan === ((pas[i][1] + nordPlan) % 360 + 360) % 360,
      "bouton " + pas[i][0] + "° : cap " + pas[i][1] + "° (boussole et repère du plan)", r);
  }
  // ── Pas de 1° : même sens que les autres (− = rose vers la gauche = cap affiché qui monte), cumul au degré ──
  const pas1 = [["-1", 11], ["-1", 12], ["1", 11], ["5", 6], ["-5", 11], ["1", 10]];
  for (let i = 0; i < pas1.length; i++) {
    await cliquer(page, HOTE_B + ' [data-bcal-pas="' + pas1[i][0] + '"]');
    const r = await page.evaluate(function () { return { a: window.__bc.affiche(), ls: window.__bc.ls() }; });
    verifier(r.a.cap === pas1[i][1] && r.a.angle === pas1[i][1] + "°" &&
      r.a.plan === ((pas1[i][1] + nordPlan) % 360 + 360) % 360,
    "bouton " + (pas1[i][0] > 0 ? "+" : "") + pas1[i][0] + "° : cap " + pas1[i][1] + "° (boussole et repère du plan)", r.a);
    if (i === 1) {
      const e = await page.evaluate(function (h) { return window.__bc.bloc(h).etat; }, HOTE_B);
      verifier(r.ls === JSON.stringify({ 0: -88 }) && /88°/.test(e), "deux fois −1° : correction −88° enregistrée, état « " +
        e + " »", { ls: r.ls, etat: e });
    }
  }
  const L1 = await page.evaluate(function (h) {
    const S = window.__bc;
    return { ls: S.ls(), etat: S.bloc(h).etat,
      gauche: window.I18n.t("compass.calage.tournerGauche", { d: 1 }),
      droite: window.I18n.t("compass.calage.tournerDroite", { d: 1 }) };
  }, HOTE_B);
  verifier(L1.ls === JSON.stringify({ 0: -90 }), "après −1 −1 +1 +5 −5 +1 : retour exact à −90° (pas de dérive)", L1.ls);
  const RB = await page.evaluate(lireRangee, HOTE_B);
  const p1 = RB.btns.filter(function (b) { return b.pas === "-1" || b.pas === "1"; });
  verifier(p1.length === 2 && p1[0].titre === L1.gauche && p1[1].titre === L1.droite &&
    p1[0].ico === "rotate-ccw" && p1[1].ico === "rotate-cw",
  "−1° / +1° : bulles « " + L1.gauche + " » / « " + L1.droite + " », icônes de rotation", p1);
  verifierRangee(RB, "iPad, fenêtre de la boussole", 1024);

  const Bt = await page.evaluate(function (h) {
    return Array.prototype.filter.call(document.querySelectorAll(h + " button"), function (b) {
      return !b.closest("[hidden]");
    }).map(function (b) {
      const r = b.getBoundingClientRect(); return { t: b.textContent.trim(), h: Math.round(r.height), w: Math.round(r.width) };
    });
  }, HOTE_B);
  verifier(Bt.length >= 5 && Bt.every(function (b) { return b.h >= 44 && b.w >= 44; }), "boutons ≥ 44 px", Bt);

  // ── Autre sens d'écran (iPad : le cap lu suit déjà l'écran) ──
  await page.evaluate(function () { window.__bc.ecran(90); });
  await page.waitForTimeout(400);
  const P = await page.evaluate(function (h) { return { a: window.__bc.affiche(), bloc: window.__bc.bloc(h) }; }, HOTE_B);
  verifier(P.a.cap === 100 && P.a.etat.sens === 90, "paysage : pas encore calé, cap 100° (calage du portrait non appliqué)", P.a);
  verifier(P.bloc.etat === await page.evaluate(function () {
    return window.I18n.t("compass.calage.etatSans", { sens: window.I18n.t("compass.calage.sens.90") });
  }), "l'interface dit le sens d'écran en cours (« " + P.bloc.etat + " »)", P.bloc);
  await cliquer(page, HOTE_B + ' [data-bcal-action="nord"]');
  const P2 = await page.evaluate(function (h) { return { a: window.__bc.affiche(), bloc: window.__bc.bloc(h), ls: window.__bc.ls() }; }, HOTE_B);
  verifier(P2.a.cap === 0 && JSON.parse(P2.ls)[90] === -100 && JSON.parse(P2.ls)[0] === -90,
    "paysage calé à part (portrait gardé)", P2);
  verifier(/portrait/i.test(P2.bloc.cales) && /paysage/i.test(P2.bloc.cales), "sens déjà calés listés (« " + P2.bloc.cales + " »)", P2.bloc);
  await capture(page, "ipad-4-cale-paysage");
  await page.evaluate(function () { window.__bc.ecran(0); });
  await page.waitForTimeout(300);
  const P3 = await page.evaluate(function () { return window.__bc.affiche(); });
  verifier(P3.cap === 10, "retour en portrait : son propre calage (cap 10°)", P3);

  // ── Ligne de log du cap pendant le suivi ──
  // Ligne visible en mode debug seulement (debug.js) : allumé le temps de la mesure.
  await page.evaluate(function () { window.CompassWidget.hide(); window.APP_CONFIG.debugMode = true; window.startTracking(); });
  await page.waitForTimeout(1100);
  await page.evaluate(function () { window.__bc.cap(100); });
  await page.waitForTimeout(300);
  await page.evaluate(function () { window.stopTracking(); window.APP_CONFIG.debugMode = false; });
  const log = page.__logsCap.slice(-1)[0] || "";
  verifier(/calage: -90°/.test(log) && /visuel: 10\.0°/.test(log), "log « [Tracking] Heading » avec le calage appliqué", log);

  // ── Rechargement ──
  await ouvrirPlan(page);
  await page.evaluate(function () { window.__bc.ecran(0); return window.requestPermission(); });
  await page.evaluate(function () { window.__bc.cap(100); });
  await page.waitForTimeout(300);
  const R = await page.evaluate(function () { return { a: window.__bc.affiche(), ls: window.__bc.ls() }; });
  verifier(R.a.cap === 10 && JSON.parse(R.ls)[90] === -100, "rechargement : calage gardé (portrait 10°, paysage enregistré)", R);
  await page.evaluate(function () { window.__bc.ecran(90); });
  await page.waitForTimeout(300);
  const R2 = await page.evaluate(function () { return window.__bc.affiche(); });
  verifier(R2.cap === 0, "rechargement : paysage toujours calé (cap 0°)", R2);
  await page.evaluate(function () { window.__bc.ecran(0); });

  // ── Réglages du tracker ──
  await page.evaluate(function () { window.KtaTrackerReglages.ouvrir("boussole"); });
  await page.waitForTimeout(500);
  const G = await page.evaluate(function (h) {
    const sec = document.querySelector('[data-trk-section="boussole"]');
    return { sec: !!sec, cles: Array.prototype.map.call(document.querySelectorAll("[data-trk-section]"), function (s) {
      return s.getAttribute("data-trk-section"); }).join(","),
      valeur: sec ? sec.querySelector("[data-trk-valeur]").textContent : null,
      portee: sec ? (sec.querySelector(".kta-cfg-scope") || {}).textContent : null,
      bloc: window.__bc.bloc(h), attendu: window.KtaBoussoleCalage.resume() };
  }, HOTE_R);
  verifier(G.sec && G.cles === "pas,calibrer,navigation,boussole,essai", "Réglages du tracker : section « Boussole »", G.cles);
  verifier(G.valeur === G.attendu && /portrait/i.test(G.valeur), "titre de section : « " + G.valeur + " »", G);
  verifier(G.portee && /appareil/i.test(G.portee), "portée dite : « " + (G.portee || "").trim() + " »", G.portee);
  verifier(G.bloc && /10°/.test(G.bloc.cap), "cap affiché dans la section (« " + (G.bloc || {}).cap + " »)", G.bloc);
  await cliquer(page, HOTE_R + ' [data-bcal-pas="-5"]');
  const G2 = await page.evaluate(function (h) { return { a: window.__bc.affiche(), bloc: window.__bc.bloc(h) }; }, HOTE_R);
  verifier(G2.a.cap === 15 && /15°/.test(G2.bloc.cap), "bouton −5° dans les Réglages : cap 15°, ligne relue", G2);
  await cliquer(page, HOTE_R + ' [data-bcal-pas="1"]');
  await cliquer(page, HOTE_R + ' [data-bcal-pas="1"]');
  await cliquer(page, HOTE_R + ' [data-bcal-pas="-1"]');
  const G3 = await page.evaluate(function (h) { return { a: window.__bc.affiche(), bloc: window.__bc.bloc(h), ls: window.__bc.ls() }; }, HOTE_R);
  verifier(G3.a.cap === 14 && /14°/.test(G3.bloc.cap) && JSON.parse(G3.ls)[0] === -86,
    "+1 +1 −1 dans les Réglages : cap 14°, correction −86° enregistrée", G3);
  verifierRangee(await page.evaluate(lireRangee, HOTE_R), "iPad, Réglages du tracker", 1024);
  await capture(page, "ipad-5-reglages");

  // ── Remettre à zéro ──
  await cliquer(page, HOTE_R + ' [data-bcal-action="raz"]');
  const Z0 = await page.evaluate(function () {
    return { confirm: !!document.getElementById("kta-confirm-oui"), ls: window.__bc.ls() };
  });
  verifier(Z0.confirm && Z0.ls !== null, "« Remettre à zéro » demande confirmation (rien d'effacé avant)", Z0);
  await capture(page, "ipad-6-confirmation");
  await cliquer(page, "#kta-confirm-oui");
  const Z = await page.evaluate(function (h) {
    const sec = document.querySelector('[data-trk-section="boussole"] [data-trk-valeur]');
    return { a: window.__bc.affiche(), ls: window.__bc.ls(), bloc: window.__bc.bloc(h), titre: sec ? sec.textContent : null,
      aucun: window.I18n.t("compass.calage.resumeAucun"),
      toast: document.body.innerText.indexOf(window.I18n.t("compass.calage.razFait")) >= 0 };
  }, HOTE_R);
  verifier(Z.ls === null && Z.a.cap === 100 && Z.a.etat.calage === 0, "confirmé : tous les sens effacés, cap brut rendu (100°)", Z);
  verifier(Z.titre === Z.aucun && !Z.bloc.pied && Z.toast, "titre « " + Z.titre + " », bouton retiré, toast de réussite", Z);
  await page.evaluate(function () { window.__bc.ecran(90); });
  await page.waitForTimeout(300);
  const Z2 = await page.evaluate(function () { return window.__bc.affiche(); });
  verifier(Z2.cap === 100, "paysage aussi remis à zéro", Z2);
  await page.evaluate(function () { window.KtaTrackerReglages.fermer(); });
  await page.context().close();
}

async function sectionTelephone(nav) {
  console.log("§ Téléphone 390 × 844 — fenêtre de la boussole et section des Réglages dans l'écran");
  const page = await nouvellePage(nav, { width: 390, height: 844 }, false);
  await ouvrirPlan(page);
  await page.evaluate(function () { window.__bc.ecran(0); return window.requestPermission(); });
  await page.evaluate(function () { window.__bc.cap(37); });
  await ouvrirBoussole(page);
  await page.evaluate(function () {
    const c = document.querySelector("#kta-compass-full-overlay .kta-readme-modal-corps");
    if (c) c.scrollTop = c.scrollHeight;
  });
  await page.waitForTimeout(200);
  const B = await page.evaluate(function () {
    const ov = document.getElementById("kta-compass-full-overlay");
    const boite = ov.querySelector(".kta-readme-modal-boite").getBoundingClientRect();
    const x = ov.querySelector(".kta-panneau-close").getBoundingClientRect();
    const bloc = ov.querySelector(".kta-bcal").getBoundingClientRect();
    const btns = Array.prototype.filter.call(ov.querySelectorAll(".kta-bcal button"), function (b) {
      return !b.closest("[hidden]");
    }).map(function (b) {
      const r = b.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), h: Math.round(r.height) };
    });
    return { boite: [Math.round(boite.left), Math.round(boite.right)], croix: [Math.round(x.left), Math.round(x.top)],
      bloc: [Math.round(bloc.left), Math.round(bloc.right)], btns: btns, large: document.documentElement.scrollWidth };
  });
  verifier(B.croix[0] > B.boite[1] - 70 && B.croix[1] < 120, "croix en haut à droite de la fenêtre", B);
  verifier(B.bloc[0] >= B.boite[0] && B.bloc[1] <= B.boite[1] && B.large <= 390 &&
    B.btns.every(function (b) { return b.l >= 0 && b.r <= 390 && b.h >= 44; }), "bloc de calage dans l'écran, cibles ≥ 44 px de haut", B);
  verifierRangee(await page.evaluate(lireRangee, HOTE_B), "téléphone, fenêtre de la boussole", 390);
  await capture(page, "tel-1-boussole-bas");
  await page.evaluate(function () {
    const c = document.querySelector("#kta-compass-full-overlay .kta-readme-modal-corps");
    if (c) c.scrollTop = 0;
  });
  await capture(page, "tel-0-boussole-haut");
  if (SHOTS) {
    // Thème clair : capture seulement (couleurs par jetons, à regarder).
    await page.evaluate(function () {
      document.documentElement.classList.add("kta-theme-light"); document.body.classList.add("kta-theme-light");
      const c = document.querySelector("#kta-compass-full-overlay .kta-readme-modal-corps");
      if (c) c.scrollTop = c.scrollHeight;
    });
    await capture(page, "tel-1b-boussole-clair");
    await page.evaluate(function () {
      document.documentElement.classList.remove("kta-theme-light"); document.body.classList.remove("kta-theme-light");
    });
  }
  await page.evaluate(function () { window.CompassWidget.hide(); window.KtaTrackerReglages.ouvrir("boussole"); });
  await page.waitForTimeout(500);
  await page.evaluate(function () {
    const s = document.querySelector('[data-trk-section="boussole"]'); if (s) s.scrollIntoView({ block: "start" });
  });
  await page.waitForTimeout(200);
  const R = await page.evaluate(function () {
    const btns = Array.prototype.map.call(document.querySelectorAll("#cfg_boussole_calage button"), function (b) {
      const r = b.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), h: Math.round(r.height),
        vu: !b.closest("[hidden]") };
    }).filter(function (b) { return b.vu; });
    return { btns: btns, large: document.documentElement.scrollWidth };
  });
  verifier(R.btns.length >= 7 && R.large <= 390 && R.btns.every(function (b) { return b.l >= 0 && b.r <= 390 && b.h >= 44; }),
    "Réglages du tracker : section Boussole dans l'écran, cibles ≥ 44 px de haut", R);
  verifierRangee(await page.evaluate(lireRangee, HOTE_R), "téléphone, Réglages du tracker", 390);

  // ── Au degré près sur toute la plage : passage par ±180, puis 300 pas mêlés comparés au calcul en entiers ──
  const D = await page.evaluate(function () {
    const C = window.KtaBoussoleCalage;
    C.raz();
    const suite = [];
    [-90, -90, -1, 1, 1, -1, -5, 5].forEach(function (p) { C.tourner(p); suite.push(C.correction(0)); });
    // Rose tournée de p vers la droite = correction − p ; attendu ramené dans ]-180, 180] en entiers.
    const norme = function (v) { v = ((v % 360) + 360) % 360; return v > 180 ? v - 360 : v; };
    const choix = [-90, -5, -1, 1, 5, 90];
    let graine = 7, attendu = C.correction(0), ecart = null, hors = null;
    for (let i = 0; i < 300; i++) {
      graine = (graine * 1103515245 + 12345) % 2147483648;
      const p = choix[graine % 6];
      C.tourner(p);
      attendu = norme(attendu - p);
      const c = C.correction(0);
      if (c !== attendu && ecart === null) ecart = { i: i, c: c, attendu: attendu };
      if (!(c > -180 && c <= 180) && hors === null) hors = { i: i, c: c };
      if (!Number.isInteger(c) && ecart === null) ecart = { i: i, c: c, entier: false };
    }
    const fin = C.correction(0), cap = window.__bc.affiche().cap;
    C.raz();
    return { suite: suite, ecart: ecart, hors: hors, fin: fin, cap: cap };
  });
  verifier(JSON.stringify(D.suite) === JSON.stringify([90, 180, -179, 180, 179, 180, -175, 180]),
    "passage par ±180 : 180 reste 180 (jamais −180), 181 devient −179", D.suite);
  verifier(D.ecart === null && D.hors === null, "300 pas mêlés : correction toujours entière, juste, dans ]-180, 180]", D);
  verifier(D.cap === ((37 + D.fin) % 360 + 360) % 360, "cap affiché = cap brut + correction (" + D.cap + "°)", D);
  await capture(page, "tel-2-reglages");
  await page.evaluate(function () { window.KtaTrackerReglages.fermer(); });
  await page.context().close();
}

(async function main() {
  for (const m of moteurs()) {
    let nav = null;
    MOTEUR = m;
    console.log("\n══ " + m + " ══");
    try {
      nav = await lancerMoteur(m);
      if (!nav) { problemes.push(m + " absent : moteur non joué"); continue; }
      await sectionIPad(nav);
      await sectionTelephone(nav);
    } catch (e) {
      problemes.push(m + " : exception : " + (e && e.stack || e));
      console.log("  ❌ exception : " + (e && e.stack || e));
    } finally {
      if (nav) await nav.close();
    }
  }
  console.log("\n" + (problemes.length ? "❌ " + problemes.length + " problème(s)" : "✅ calage de la boussole : " + okN +
    " vérifications OK"));
  process.exit(problemes.length ? 1 : 0);
})();
