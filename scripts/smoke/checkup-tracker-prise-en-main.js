#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-tracker-prise-en-main.js — checkup (pas un hook) de la prise en main du tracker dans l'app réelle
// (js/trackerPriseEnMain.js ; démarrage : js/interface.js > _demarrerSuivi ; relances : js/trackerReglages.js,
// js/interfaceDocs.js ; commande vocale : js/voiceCommand.js)
// =====================================================================
// Sur le plan listé par `data/index.json` (le relevé fictif s'il y est, sinon le plan synthétique de server.js).
// Chromium puis WebKit (KTA_MOTEURS), PC 1024×768 puis téléphone 390×844 :
//   1er ▶️ (tuile du menu Tracker, cliquée) → proposition, avant l'avertissement · « Démarrer directement » →
//   avertissement → suivi démarré, choix gardé, rien de proposé après rechargement · « Faire la prise en main » →
//   panneau sur la carte (carte touchable à côté), 4 étapes avec Passer et Précédent, capteurs autorisés à l'étape 1
//   (pas d'avertissement à la fin), boussole rendue, « Je suis ici » posé par un toucher de la carte (position
//   confirmée), crans et taille du pas écrits au même endroit que les Réglages du tracker, réglages à l'essai absents,
//   calibrage 20 pas proposé puis l'étape revient, suivi démarré à la fin · tout passé → avertissement puis départ ·
//   relance depuis les Réglages du tracker et depuis l'Aide · Secours : jamais de proposition · commande vocale (reco
//   simulée) : jamais de départ sans avertissement, proposition au premier usage, arrêt qui remet la tuile ▶️.
// Captures : $TPM_SHOTS (aucune sans lui), sombre et clair. Usage : node scripts/smoke/checkup-tracker-prise-en-main.js
"use strict";

const { moteurs, lancerMoteur } = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const fs = require("fs");
const path = require("path");
require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const SHOTS = process.env.TPM_SHOTS || "";
const CLE = "myktamap_tracker_prise_en_main_v1";
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1",
  "myktamap_voice_enabled_v1": "1"
};

let MOTEUR = "";
let okN = 0;
const problemes = [];
function verifier(cond, msg, detail) {
  if (cond) { okN++; console.log("  ✅ " + msg); return; }
  problemes.push(MOTEUR + " · " + msg);
  console.log("  ❌ " + msg + (detail === undefined ? "" : " — " + JSON.stringify(detail)));
}

async function capture(page, nom) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, MOTEUR + "-" + nom + ".png") });
}

// Reconnaissance vocale simulée (avant le chargement) : start() rend `window.__phrase`, puis onend.
// Stockage posé au PREMIER chargement de l'onglet seulement : un rechargement garde ce que l'app a écrit.
function preparer(ls) {
  let premier = true;
  try { premier = !sessionStorage.getItem("__tpm_pose"); sessionStorage.setItem("__tpm_pose", "1"); } catch (e) { /* refusé */ }
  for (const k in ls) {
    if (!premier) break;
    try { if (ls[k] === null) localStorage.removeItem(k); else localStorage.setItem(k, ls[k]); } catch (e) { /* refusé */ }
  }
  function FausseReco() { this.lang = ""; }
  FausseReco.prototype.start = function () {
    const r = this;
    setTimeout(function () {
      const res = [{ transcript: window.__phrase || "" }];
      res.isFinal = true;
      if (r.onresult) r.onresult({ resultIndex: 0, results: [res] });
      if (r.onend) r.onend();
    }, 30);
  };
  FausseReco.prototype.stop = FausseReco.prototype.abort = function () { if (this.onend) this.onend(); };
  window.SpeechRecognition = FausseReco;
  window.webkitSpeechRecognition = FausseReco;
}

// 🩸 Chromium récent expose DeviceMotionEvent.requestPermission() et la refuse sans ces permissions, même dans un
// clic : `refus` = contexte sans elles (chemin du refus). WebKit ne les connaît pas : ignoré.
async function nouvellePage(nav, taille, refus) {
  const ctx = await nav.newContext({ viewport: taille, serviceWorkers: "block",
    hasTouch: taille.width < 600, deviceScaleFactor: taille.width < 600 ? 2 : 1 });
  if (!refus && nav.browserType().name() === "chromium") {
    try { await ctx.grantPermissions(["accelerometer", "gyroscope", "magnetometer"], { origin: BASE }); }
    catch (e) { /* moteur sans ces permissions */ }
  }
  const page = await ctx.newPage();
  page.on("console", function (m) {
    const t = m.text();
    if (m.type() === "error" && !/version\.json|ping\.html|live-config|favicon|Licence-pro|404/i.test(t)) {
      problemes.push(MOTEUR + " · console : " + t); console.log("  ❌ console : " + t);
    }
    if (/\[I18n\] Clé manquante/.test(t)) { problemes.push(MOTEUR + " · i18n : " + t); console.log("  ❌ i18n : " + t); }
  });
  page.on("pageerror", function (e) {
    problemes.push(MOTEUR + " · pageerror : " + e.message); console.log("  ❌ pageerror : " + e.message);
  });
  return page;
}

// Ouvre le plan de l'index et pose les aides (window.__tp). `ls` : stockage posé avant le premier chargement (null au
// rechargement : le script déjà inscrit ne repose rien).
async function ouvrirPlan(page, ls) {
  if (ls) await page.addInitScript(preparer, Object.assign({}, LS_PREGATES, ls));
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
    const S = window.__tp = {};
    S.pause = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
    S.visible = function (el) {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
    };
    S.panneau = function () { return document.getElementById("kta-tpm"); };
    S.proposition = function () { return document.getElementById("kta-tpm-proposition"); };
    S.avert = function () { return document.getElementById("kta-tracker-warn-overlay"); };
    S.suivi = function () { return window.getTrackingActif() === true; };
    S.cle = function () { return localStorage.getItem("myktamap_tracker_prise_en_main_v1"); };
    // Boîte d'un élément, dans l'écran ?
    S.dansEcran = function (el) {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 0.5 && r.bottom <= window.innerHeight + 0.5;
    };
    S.etatPanneau = function () {
      const p = S.panneau();
      if (!p) return null;
      const btn = function (q) {
        const b = p.querySelector('[data-tpm="' + q + '"]');
        return b ? { vu: S.visible(b), inactif: b.disabled, texte: b.textContent.trim() } : null;
      };
      return { api: window.KtaTrackerPriseEnMain.etat(), sousTitre: (p.querySelector(".kta-podo-sous-titre") || {}).textContent,
        points: p.querySelectorAll(".kta-tutorial-dot").length,
        actif: Array.prototype.findIndex.call(p.querySelectorAll(".kta-tutorial-dot"), function (d) {
          return d.classList.contains("kta-tutorial-dot-active"); }) + 1,
        precedent: btn("precedent"), passer: btn("passer"), suivant: btn("suivant"), autoriser: btn("autoriser"),
        finir: btn("finir"), fermer: btn("fermer"), dansEcran: S.dansEcran(p),
        dansPile: !!p.closest("#kta-podo-pile"), essai: !!p.querySelector("#cfg_podoNouveau, #cfg_podoLongGalerie, " +
          "#cfg_podoCadence, [id*='podoNouveau'], [id*='LongGalerie'], [id*='Cadence']") };
    };
    S.prefs = function () { try { return JSON.parse(localStorage.getItem("app_user_prefs") || "{}"); } catch (e) { return {}; } };
    // Tuile du menu Tracker par son libellé : marquée pour un clic à la souris.
    S.marquerTuile = function (cle) {
      if (typeof window.ouvrirMenuTracker === "function") window.ouvrirMenuTracker();
      const ov = document.getElementById("kta-tracker-modal");
      if (!ov) return false;
      const lib = window.I18n.t(cle);
      const t = Array.prototype.filter.call(ov.querySelectorAll(".kta-tracker-modal-tile"), function (x) {
        return x.querySelector(".kta-tracker-modal-tile-label").textContent === lib;
      })[0];
      if (!t) return false;
      t.setAttribute("data-checkup-tuile", "1");
      return true;
    };
    S.dire = function (phrase) { window.__phrase = phrase; window.VoiceCommand.startListening(); };
  });
}

async function cliquer(page, selecteur) {
  const l = page.locator(selecteur).first();
  await l.scrollIntoViewIfNeeded();
  const q = await l.boundingBox();
  if (!q) throw new Error("introuvable : " + selecteur);
  await page.mouse.click(q.x + q.width / 2, q.y + q.height / 2);
  await page.waitForTimeout(350);
}
async function play(page) {
  const ok = await page.evaluate(function () { return window.__tp.marquerTuile("ui.subaction.trackToggle"); });
  if (!ok) throw new Error("tuile ▶️ introuvable");
  await page.waitForTimeout(250);
  await cliquer(page, '[data-checkup-tuile="1"]');
}
async function etat(page) { return page.evaluate(function () { return window.__tp.etatPanneau(); }); }
async function bouton(page, quoi) { await cliquer(page, '#kta-tpm [data-tpm="' + quoi + '"]'); }

// Un point de la carte libre (pas sous le panneau, une barre, un bouton) : centre de la moitié haute.
async function pointCarte(page) {
  return page.evaluate(function () {
    const xs = [0.5, 0.6, 0.4, 0.55], ys = [0.32, 0.4, 0.28, 0.45];
    for (const fx of xs) {
      for (const fy of ys) {
        const x = Math.round(window.innerWidth * fx), y = Math.round(window.innerHeight * fy);
        const h = document.elementFromPoint(x, y);
        if (h && (h.classList.contains("leaflet-container") || h.closest(".leaflet-pane")) &&
            !h.closest(".leaflet-marker-icon, .leaflet-control, .kta-podo-pile")) return { x: x, y: y };
      }
    }
    return null;
  });
}

async function sectionDirecte(nav, taille, nom) {
  console.log("§ " + nom + " — 1er ▶️ : proposition, « Démarrer directement » = chemin d'aujourd'hui");
  const page = await nouvellePage(nav, taille);
  await ouvrirPlan(page, { [CLE]: null });
  const A = await page.evaluate(function () {
    return { cle: window.__tp.cle(), aProposer: window.KtaTrackerPriseEnMain.aProposer(), suivi: window.__tp.suivi() };
  });
  verifier(A.cle === null && A.aProposer && !A.suivi, "appareil neuf : rien de gardé, prise en main à proposer", A);
  await play(page);
  const B = await page.evaluate(function () {
    const S = window.__tp, p = S.proposition();
    const boite = p && p.querySelector(".kta-readme-modal-boite");
    const croix = p && p.querySelector(".kta-panneau-close"), head = p && p.querySelector(".kta-readme-modal-header");
    return { proposition: S.visible(p), avert: !!S.avert(), suivi: S.suivi(), cle: S.cle(),
      boutons: p ? Array.prototype.map.call(p.querySelectorAll("[data-tpm-choix]"), function (b) {
        return b.getAttribute("data-tpm-choix"); }) : [],
      dansEcran: S.dansEcran(boite), croixDernier: !!croix && croix === head.lastElementChild,
      croixHautDroite: !!croix && croix.getBoundingClientRect().right > boite.getBoundingClientRect().right - 60,
      aide: !!(p && p.querySelector(".kta-aide-ctx-btn")) };
  });
  verifier(B.proposition && !B.avert && !B.suivi, "1er ▶️ : la proposition vient AVANT l'avertissement, rien ne démarre", B);
  verifier(B.boutons.join(",") === "faire,directe", "deux choix : Faire la prise en main / Démarrer directement", B.boutons);
  verifier(B.dansEcran && B.croixDernier && B.croixHautDroite, "fenêtre dans l'écran, croix en haut à droite", B);
  verifier(B.aide, "bouton d'aide de la fenêtre (section de la prise en main)", B.aide);
  verifier(B.cle === null, "rien n'est gardé tant qu'on n'a pas choisi", B.cle);
  await capture(page, nom + "-1-proposition");
  // Croix : rien gardé, rien démarré, la proposition revient au ▶️ suivant.
  await cliquer(page, "#kta-tpm-proposition .kta-panneau-close");
  const C = await page.evaluate(function () {
    const S = window.__tp; return { proposition: !!S.proposition(), suivi: S.suivi(), cle: S.cle() };
  });
  verifier(!C.proposition && !C.suivi && C.cle === null, "croix : fermée, rien démarré, rien gardé", C);
  await play(page);
  verifier(await page.evaluate(function () { return !!window.__tp.proposition(); }), "…et la proposition revient au ▶️ suivant");
  await cliquer(page, '#kta-tpm-proposition [data-tpm-choix="directe"]');
  const D = await page.evaluate(function () {
    const S = window.__tp; return { proposition: !!S.proposition(), avert: S.visible(S.avert()), suivi: S.suivi(),
      cle: S.cle(), panneau: !!S.panneau() };
  });
  verifier(!D.proposition && D.avert && !D.suivi && !D.panneau && D.cle === "directe",
    "« Démarrer directement » : l'avertissement d'aujourd'hui, choix gardé (« directe »)", D);
  await capture(page, nom + "-2-avertissement");
  await cliquer(page, "#kta-tracker-warn-ok");
  await page.waitForTimeout(300);
  verifier(await page.evaluate(function () { return window.__tp.suivi(); }), "« J'ai compris — Démarrer » : suivi démarré");
  // Rechargement : plus de proposition (l'avertissement revient, il est par page).
  await page.reload({ waitUntil: "domcontentloaded" });
  await ouvrirPlan(page, null);
  await play(page);
  const E = await page.evaluate(function () {
    const S = window.__tp; return { proposition: !!S.proposition(), avert: S.visible(S.avert()), cle: S.cle() };
  });
  verifier(!E.proposition && E.avert && E.cle === "directe",
    "après rechargement : plus jamais de proposition, l'avertissement de la page seul", E);
  await cliquer(page, "#kta-tracker-warn-cancel");
  await page.context().close();
}

async function sectionParcours(nav, taille, nom) {
  console.log("§ " + nom + " — « Faire la prise en main » : 4 étapes, Passer, Précédent, Je suis ici, pas, départ");
  const page = await nouvellePage(nav, taille);
  await ouvrirPlan(page, { [CLE]: null });
  const avant = await page.evaluate(function () {
    const C = window.APP_CONFIG; return { seuil: C.stepThreshold, delai: C.stepCooldown, longueur: C.stepLength,
      confirmee: window.getTrackingPositionEtat().confirmee };
  });
  await play(page);
  await cliquer(page, '#kta-tpm-proposition [data-tpm-choix="faire"]');
  let E = await etat(page);
  verifier(E && E.api.etape === 1 && E.points === 4 && E.actif === 1, "panneau ouvert à l'étape 1 sur 4, points d'avancement", E);
  verifier(E && E.dansPile && E.dansEcran, "panneau posé sur la carte (pile des panneaux), dans l'écran", E);
  verifier(E && !E.precedent && E.passer && E.autoriser && E.fermer, "étape 1 : Passer, Autoriser les capteurs, fermer ; pas de Précédent", E);
  const F = await page.evaluate(function () {
    const S = window.__tp, p = S.panneau();
    return { cle: S.cle(), proposition: !!S.proposition(), avert: !!S.avert(), suivi: S.suivi(),
      texte: p.textContent.indexOf(window.I18n.t("ui.trackerWarn.permission").slice(0, 30)) >= 0,
      modal: Array.prototype.some.call(document.querySelectorAll(".kta-readme-modal-overlay, .kta-modal-overlay, " +
        ".kta-tracker-modal-overlay"), function (o) { return S.visible(o) && getComputedStyle(o).display !== "none"; }) };
  });
  verifier(F.cle === "faite" && !F.proposition && !F.avert && !F.suivi, "choix gardé (« faite »), ni avertissement ni départ", F);
  verifier(F.texte, "étape 1 : le texte de l'avertissement du tracker", F.texte);
  verifier(!F.modal, "aucune fenêtre par-dessus : la carte reste utilisable", F.modal);
  await capture(page, nom + "-3-etape1");
  // Passer → 2, Précédent → 1.
  await bouton(page, "passer");
  E = await etat(page);
  verifier(E && E.api.etape === 2 && E.actif === 2 && E.precedent && E.suivant, "Passer : étape 2, Précédent et Suivant", E);
  await bouton(page, "precedent");
  E = await etat(page);
  verifier(E && E.api.etape === 1, "Précédent : retour à l'étape 1", E && E.api);
  // Autoriser : capteurs demandés dans le clic, accordés (navigateur sans demande) → étape 2.
  await bouton(page, "autoriser");
  await page.waitForTimeout(300);
  E = await etat(page);
  const vu = await page.evaluate(function () { return window.ktaSuiviAvertissement.vu(); });
  verifier(E && E.api.etape === 2 && E.api.capteurs === true && vu, "Autoriser : capteurs accordés, avertissement vu, étape 2", { e: E && E.api, vu: vu });
  const B2 = await page.evaluate(function () {
    const b = document.querySelector("#kta-tpm-boussole .kta-bcal");
    return { bloc: !!b, cap: !!document.querySelector('#kta-tpm-boussole [data-bcal="cap"]'),
      etat: (document.querySelector('#kta-tpm-boussole [data-bcal="etat"]') || {}).textContent || "" };
  });
  verifier(B2.bloc && B2.cap && B2.etat.length > 3, "étape 2 : bloc de calage de la boussole avec le cap affiché", B2);
  // Cap reçu (capteurs accordés à l'étape 1) : « Je regarde le Nord » et les pas de rotation apparaissent.
  const B3 = await page.evaluate(async function () {
    for (let i = 0; i < 6; i++) {
      ["deviceorientationabsolute", "deviceorientation"].forEach(function (type) {
        const ev = new Event(type);
        Object.defineProperty(ev, "webkitCompassHeading", { value: 37 });
        window.dispatchEvent(ev);
      });
      await window.__tp.pause(60);
    }
    await window.__tp.pause(400);
    const a = document.querySelector('#kta-tpm-boussole [data-bcal="actions"]');
    const nord = document.querySelector("#kta-tpm-boussole .kta-bcal-nord");
    const bleus = Array.prototype.filter.call(document.querySelectorAll("#kta-tpm .kta-btn-primary"), function (b) {
      return window.__tp.visible(b); }).map(function (b) { return b.getAttribute("data-tpm") || b.textContent.trim(); });
    return { actions: !!a && !a.hidden && window.__tp.visible(a), bleus: bleus,
      nordDiscret: !!nord && nord.classList.contains("kta-btn-ghost") && !nord.classList.contains("kta-btn-primary"),
      cap: (document.querySelector('#kta-tpm-boussole [data-bcal="cap"]') || {}).textContent || "",
      dansEcran: window.__tp.dansEcran(document.getElementById("kta-tpm")) };
  });
  verifier(B3.actions && /37/.test(B3.cap) && B3.dansEcran,
    "étape 2, cap reçu : calage proposé (Je regarde le Nord, ±1° ±5° ±90°), cap lu (« " + B3.cap + " »)", B3);
  verifier(B3.nordDiscret && B3.bleus.length === 1 && B3.bleus[0] === "suivant",
    "étape 2 : « Je regarde le Nord » en bouton secondaire, « Suivant » seul bouton bleu", B3);
  await capture(page, nom + "-4-etape2");
  await bouton(page, "suivant");
  E = await etat(page);
  const arm = await page.evaluate(function () { return window.modeRecalage === true; });
  verifier(E && E.api.etape === 3 && E.api.carteArmee && arm && E.suivant && E.suivant.inactif,
    "étape 3 : toucher de la carte armé, Suivant grisé tant que rien n'est posé", { e: E, arm: arm });
  await capture(page, nom + "-5-etape3");
  // « Choisir un point » désarme, « Toucher la carte » réarme.
  const libFiche = await page.evaluate(function () {
    const b = document.querySelector('#kta-tpm [data-tpm="fiche"]'); return b ? b.textContent.trim() : "";
  });
  verifier(libFiche === "Choisir un point", "étape 3 : bouton « Choisir un point » (pas « Passer par un point »)", libFiche);
  await bouton(page, "fiche");
  const dés = await page.evaluate(function () { return window.modeRecalage === true; });
  await bouton(page, "carte");
  const ré = await page.evaluate(function () { return window.modeRecalage === true; });
  verifier(!dés && ré, "« Choisir un point » désarme le toucher, « Toucher la carte » le réarme", { dés: dés, ré: ré });
  const pt = await pointCarte(page);
  verifier(!!pt, "un point libre de la carte à toucher", pt);
  if (pt) {
    await page.mouse.click(pt.x, pt.y);
    await page.waitForTimeout(500);
  }
  // Plan multi-niveau : la question du niveau peut venir ; le niveau affiché est coché, on valide.
  const q = await page.evaluate(function () { const b = document.getElementById("kta-confirm-oui"); if (b) b.click(); return !!b; });
  if (q) await page.waitForTimeout(400);
  E = await etat(page);
  const pos = await page.evaluate(function () {
    return { etat: window.getTrackingPositionEtat(), arm: window.modeRecalage === true, popups: !!document.querySelector(".leaflet-popup") };
  });
  verifier(E && E.api.pose && E.suivant && !E.suivant.inactif && pos.etat.confirmee && !avant.confirmee,
    "toucher la carte : « Je suis ici » posé (position confirmée), Suivant actif", { e: E, pos: pos, question: q });
  verifier(!pos.arm, "le toucher a désarmé le recalage (comme la tuile 📍)", pos.arm);
  const voy = await page.evaluate(function () {
    const g = window._groupes && window._groupes.tracker;
    return !!(g && g.btnPrincipal && g.btnPrincipal.classList.contains("kta-group-mode-actif"));
  });
  verifier(!voy, "voyant du groupe Tracker éteint après le toucher (suivi pas encore démarré)", voy);
  await capture(page, nom + "-6-etape3-pose");
  await bouton(page, "suivant");
  E = await etat(page);
  verifier(E && E.api.etape === 4 && E.actif === 4 && E.finir && !E.essai, "étape 4 : pas, sans réglage à l'essai, bouton de départ", E);
  await page.evaluate(async function () {
    const S = window.__tp, C = window.APP_CONFIG, K = window.KtaPodometre;
    const tres = K.CRANS_SENSIBILITE.filter(function (c) { return c.id === "tres"; })[0].ancien;
    const lente = K.CRANS_ALLURE.filter(function (c) { return c.id === "lente"; })[0].ancien;
    const sel = document.getElementById("kta-tpm-stepThreshold");
    sel.value = String(tres); sel.dispatchEvent(new Event("change", { bubbles: true }));
    const all = document.getElementById("kta-tpm-stepCooldown");
    all.value = String(lente); all.dispatchEvent(new Event("change", { bubbles: true }));
    const lg = document.getElementById("kta-tpm-stepLength");
    lg.value = "0.65"; lg.dispatchEvent(new Event("change", { bubbles: true }));
    await S.pause(150);
    window.__tpCfg = { seuil: C.stepThreshold, delai: C.stepCooldown, longueur: C.stepLength };
    return null;
  });
  await capture(page, nom + "-7-etape4");
  const P = await page.evaluate(async function () {
    const S = window.__tp, C = window.APP_CONFIG, K = window.KtaPodometre;
    const ids = ["kta-tpm-stepLength", "kta-tpm-stepThreshold", "kta-tpm-stepCooldown"];
    const champs = ids.map(function (id) { return S.visible(document.getElementById(id)); });
    const tres = K.CRANS_SENSIBILITE.filter(function (c) { return c.id === "tres"; })[0].ancien;
    const lente = K.CRANS_ALLURE.filter(function (c) { return c.id === "lente"; })[0].ancien;
    const sel = document.getElementById("kta-tpm-stepThreshold"), all = document.getElementById("kta-tpm-stepCooldown");
    const hors = document.getElementById("kta-tpm-stepLength");
    hors.value = "9"; hors.dispatchEvent(new Event("change", { bubbles: true }));
    await S.pause(150);
    const pr = S.prefs();
    return { champs: champs, nSens: sel.options.length, nAllure: all.options.length, tres: tres, lente: lente,
      config: { seuil: C.stepThreshold, delai: C.stepCooldown, longueur: C.stepLength },
      prefs: { seuil: pr.stepThreshold, delai: pr.stepCooldown, longueur: pr.stepLength },
      resume: window.KtaTrackerReglages.resume("pas"), avantHors: window.__tpCfg };
  });
  verifier(P.champs.every(Boolean) && P.nSens >= 5 && P.nAllure >= 3,
    "étape 4 : taille du pas, sensibilité (5 crans), allure (3 crans)", P);
  verifier(P.avantHors.seuil === P.tres && P.avantHors.delai === P.lente && P.avantHors.longueur === 0.65,
    "crans et taille écrits dans APP_CONFIG", P.avantHors);
  verifier(P.config.longueur === 0.65, "taille hors bornes (9 m) refusée, rien d'écrit", P.config);
  verifier(P.prefs.seuil === P.tres && P.prefs.delai === P.lente && P.prefs.longueur === 0.65,
    "…et dans le stockage des Réglages du tracker (app_user_prefs, global)", P.prefs);
  verifier(P.resume === "Très sensible · Lente · 0,65 m",
    "les Réglages du tracker lisent la même valeur (« " + P.resume + " »)", P.resume);
  // Calibrage proposé : panneau du calibrage, l'étape attend ; annulé → elle revient.
  await bouton(page, "calibrer");
  const K1 = await page.evaluate(function () {
    return { cal: window.KtaPodoAssistant.calibrage(), api: window.KtaTrackerPriseEnMain.etat(),
      panneauCal: !!document.getElementById("kta-podo-calib") };
  });
  verifier(K1.cal && K1.cal.type === "pas" && K1.api.calibrage && K1.panneauCal,
    "« Calibrer la sensibilité (20 pas) » : panneau du calibrage ouvert, l'étape attend", K1);
  await capture(page, nom + "-8-calibrage");
  await cliquer(page, '#kta-podo-calib [data-podo-cal="annuler"]');
  await page.waitForTimeout(700);
  E = await etat(page);
  verifier(E && E.api.etape === 4 && !E.api.calibrage && E.finir, "calibrage annulé : l'étape des pas revient", E && E.api);
  await bouton(page, "finir");
  await page.waitForTimeout(400);
  const fin = await page.evaluate(function () {
    const S = window.__tp; return { suivi: S.suivi(), avert: !!S.avert(), panneau: !!S.panneau(),
      prop: !!S.proposition(), confirmee: window.getTrackingPositionEtat().confirmee };
  });
  verifier(fin.suivi && !fin.avert && !fin.panneau && !fin.prop && fin.confirmee,
    "« Démarrer le suivi » : suivi démarré sans nouvel avertissement, position gardée", fin);
  // Rechargement : plus de proposition.
  await page.reload({ waitUntil: "domcontentloaded" });
  await ouvrirPlan(page, null);
  await play(page);
  const R = await page.evaluate(function () {
    const S = window.__tp; return { prop: !!S.proposition(), avert: !!S.avert(), cle: S.cle() };
  });
  verifier(!R.prop && R.avert && R.cle === "faite", "après rechargement : pas de proposition, l'avertissement de la page", R);
  await cliquer(page, "#kta-tracker-warn-cancel");
  // Réglages remis comme avant (le contexte est jeté, mais la page reste propre pour la suite).
  await page.evaluate(function (a) {
    window.setGlobalPodometre({ stepLength: a.longueur, stepThreshold: a.seuil, stepCooldown: a.delai });
  }, avant);
  await page.context().close();
}

async function sectionToutPasser(nav, taille, nom) {
  console.log("§ " + nom + " — tout passer : l'avertissement d'aujourd'hui, puis le départ ; relances");
  const page = await nouvellePage(nav, taille);
  await ouvrirPlan(page, { [CLE]: null });
  await play(page);
  await cliquer(page, '#kta-tpm-proposition [data-tpm-choix="faire"]');
  for (let i = 1; i <= 3; i++) await bouton(page, "passer");
  const E = await etat(page);
  const arm = await page.evaluate(function () { return window.modeRecalage === true; });
  verifier(E && E.api.etape === 4 && !arm, "Passer ×3 : étape 4, le toucher de l'étape 3 désarmé en la quittant", { e: E && E.api, arm: arm });
  await bouton(page, "passer");
  const A = await page.evaluate(function () {
    const S = window.__tp; return { panneau: !!S.panneau(), avert: S.visible(S.avert()), suivi: S.suivi() };
  });
  verifier(!A.panneau && A.avert && !A.suivi, "Passer à l'étape 4 : l'avertissement (l'étape 1 a été passée)", A);
  await cliquer(page, "#kta-tracker-warn-ok");
  await page.waitForTimeout(300);
  verifier(await page.evaluate(function () { return window.__tp.suivi(); }), "…puis le suivi démarre");

  // Relance depuis les Réglages du tracker : bouton en tête, la fenêtre se ferme, le panneau s'ouvre à l'étape 1.
  await page.evaluate(function () { window.KtaTrackerReglages.ouvrir(); });
  await page.waitForTimeout(300);
  const G = await page.evaluate(function () {
    const f = document.getElementById("kta-trk-regl"), b = document.getElementById("kta-trk-regl-pem");
    const premier = f && f.querySelector(".kta-trk-regl-corps").firstElementChild;
    return { bouton: !!b && window.__tp.visible(b), enTete: !!premier && premier.contains(b),
      texte: b ? b.textContent.trim() : "", attendu: window.I18n.t("tpm.relancer"), svg: !!(b && b.querySelector("svg")) };
  });
  verifier(G.bouton && G.enTete && G.texte === G.attendu && G.svg,
    "Réglages du tracker : « " + G.attendu + " » en tête, icône dessinée", G);
  const NR = await page.evaluate(async function () {
    const f = document.getElementById("kta-trk-regl");
    f.querySelector('[data-trk-section="boussole"] .kta-trk-regl-titre').click();
    await window.__tp.pause(150);
    const n = f.querySelector(".kta-bcal-nord");
    const r = { nord: !!n, primaire: !!n && n.classList.contains("kta-btn-primary") };
    f.querySelector('[data-trk-section="boussole"] .kta-trk-regl-titre').click();
    return r;
  });
  verifier(NR.nord && NR.primaire, "Réglages du tracker › Boussole : « Je regarde le Nord » reste le bouton principal", NR);
  await capture(page, nom + "-9-reglages");
  await cliquer(page, "#kta-trk-regl-pem");
  let E2 = await etat(page);
  const reg = await page.evaluate(function () { return !!document.getElementById("kta-trk-regl"); });
  verifier(!reg && E2 && E2.api.etape === 1 && E2.finir === null,
    "relance des Réglages : fenêtre fermée, panneau à l'étape 1", { reg: reg, e: E2 && E2.api });
  // Suivi en cours : la fin dit « Terminer » et ne relance rien.
  for (let i = 1; i <= 3; i++) await bouton(page, "passer");
  E2 = await etat(page);
  verifier(E2 && E2.finir && E2.finir.texte === await page.evaluate(function () { return window.I18n.t("tpm.terminer"); }),
    "suivi déjà en cours : le dernier bouton dit « Terminer »", E2 && E2.finir);
  await bouton(page, "finir");
  const T = await page.evaluate(function () { return { panneau: !!window.__tp.panneau(), suivi: window.__tp.suivi() }; });
  verifier(!T.panneau && T.suivi, "« Terminer » : panneau fermé, suivi toujours en cours", T);

  // Relance depuis l'Aide : section rangée dans « Prise en main », bouton qui ferme l'Aide et ouvre le panneau.
  const H = await page.evaluate(async function () {
    window.afficherAide();
    await window.__tp.pause(200);
    const hub = document.getElementById("kta-aide-modal");
    const titre = window.I18n.t("aide.sec.prise-en-main-tracker.titre").replace(/^\S+\s/, "");
    const ligne = hub && Array.prototype.filter.call(hub.querySelectorAll(".kta-aide-row"), function (r) {
      return r.textContent.indexOf(titre) >= 0; })[0];
    if (ligne) ligne.setAttribute("data-checkup-aide", "1");
    return { hub: !!hub, ligne: !!ligne };
  });
  verifier(H.hub && H.ligne, "Aide : ligne « Prise en main du tracker » dans le hub", H);
  if (H.ligne) {
    await cliquer(page, '[data-checkup-aide="1"]');
    await capture(page, nom + "-10-aide");
    const btn = await page.evaluate(function () { return !!document.querySelector('[data-aide-action="tracker-prise-en-main"]'); });
    verifier(btn, "section de l'Aide : bouton « Refaire la prise en main »", btn);
    if (btn) await cliquer(page, '[data-aide-action="tracker-prise-en-main"]');
    const I = await page.evaluate(function () {
      return { aide: !!document.getElementById("kta-aide-modal") || !!document.getElementById("kta-aide-submodal"),
        e: window.KtaTrackerPriseEnMain.etat() };
    });
    verifier(!I.aide && I.e && I.e.etape === 1, "bouton de l'Aide : Aide fermée, panneau à l'étape 1", I);
    await bouton(page, "fermer");
  }
  const X = await page.evaluate(function () { return { panneau: !!window.__tp.panneau(), arm: window.modeRecalage === true }; });
  verifier(!X.panneau && !X.arm, "croix du panneau : fermé, rien d'armé", X);
  await page.context().close();
}

async function sectionVoixSecours(nav, taille, nom) {
  console.log("§ " + nom + " — commande vocale et Secours");
  const page = await nouvellePage(nav, taille);
  await ouvrirPlan(page, { [CLE]: null });
  // Secours : jamais de proposition, l'avertissement seul.
  await page.evaluate(function () { window.ktaDemarrerSuivi({ priseEnMain: false }); });
  await page.waitForTimeout(300);
  const S1 = await page.evaluate(function () {
    const S = window.__tp; return { prop: !!S.proposition(), avert: !!S.avert(), suivi: S.suivi(), cle: S.cle() };
  });
  verifier(!S1.prop && S1.avert && !S1.suivi && S1.cle === null, "Secours (priseEnMain: false) : avertissement seul, rien gardé", S1);
  await cliquer(page, "#kta-tracker-warn-cancel");
  // Voix, appareil neuf : la proposition, pas de départ.
  await page.evaluate(function () { window.__tp.dire("démarre le tracker"); });
  await page.waitForTimeout(600);
  const V1 = await page.evaluate(function () {
    const S = window.__tp; return { prop: !!S.proposition(), avert: !!S.avert(), suivi: S.suivi() };
  });
  verifier(V1.prop && !V1.suivi, "voix « démarre le tracker », appareil neuf : la proposition, aucun départ", V1);
  await cliquer(page, '#kta-tpm-proposition [data-tpm-choix="directe"]');
  const V2 = await page.evaluate(function () { const S = window.__tp; return { avert: !!S.avert(), suivi: S.suivi() }; });
  verifier(V2.avert && !V2.suivi, "…« Démarrer directement » : l'avertissement, toujours pas de départ", V2);
  await cliquer(page, "#kta-tracker-warn-cancel");
  // Voix, choix gardé, avertissement jamais validé dans la page : l'avertissement (pas de départ silencieux).
  await page.evaluate(function () { window.__tp.dire("démarre le tracker"); });
  await page.waitForTimeout(600);
  const V3 = await page.evaluate(function () { const S = window.__tp; return { prop: !!S.proposition(), avert: !!S.avert(), suivi: S.suivi() }; });
  verifier(!V3.prop && V3.avert && !V3.suivi, "voix, avertissement pas encore validé : l'avertissement, pas de départ", V3);
  await cliquer(page, "#kta-tracker-warn-ok");
  await page.waitForTimeout(300);
  // Arrêt à la voix : la tuile repasse à ▶️, le voyant s'éteint.
  await page.evaluate(function () { window.__tp.dire("arrête le tracker"); });
  await page.waitForTimeout(600);
  const V4 = await page.evaluate(function () {
    const S = window.__tp, g = window._groupes && window._groupes.tracker;
    S.marquerTuile("ui.subaction.trackToggle");
    const tuile = document.querySelector('[data-checkup-tuile="1"]');
    const actif = !!(tuile && tuile.classList.contains("kta-actif"));
    if (typeof window._fermerTrackerModal === "function") window._fermerTrackerModal();
    return { suivi: S.suivi(), tuileActive: actif,
      voyant: !!(g && g.btnPrincipal && g.btnPrincipal.classList.contains("kta-group-mode-actif")) };
  });
  verifier(!V4.suivi && !V4.tuileActive && !V4.voyant, "voix « arrête le tracker » : suivi arrêté, tuile ▶️, voyant éteint", V4);
  // Voix, capteurs accordés dans la page : départ direct (rien à redemander, pas de geste exigé).
  await page.evaluate(function () { window.__tp.dire("démarre le tracker"); });
  await page.waitForTimeout(600);
  const V5 = await page.evaluate(function () { const S = window.__tp; return { avert: !!S.avert(), suivi: S.suivi() }; });
  verifier(!V5.avert && V5.suivi, "voix, avertissement validé et capteurs accordés dans la page : départ", V5);
  await page.context().close();
}

// Capteurs refusés (Chromium sans permission) : la fenêtre du refus d'aujourd'hui, l'étape 1 reste, Passer continue.
async function sectionRefus(nav, taille, nom) {
  console.log("§ " + nom + " — capteurs refusés à l'étape 1");
  const page = await nouvellePage(nav, taille, true);
  await ouvrirPlan(page, { [CLE]: null });
  const pr = await page.evaluate(function () {
    return typeof DeviceMotionEvent !== "undefined" && typeof DeviceMotionEvent.requestPermission === "function";
  });
  if (!pr) { console.log("  •  moteur sans demande de permission : section sautée"); await page.context().close(); return; }
  await play(page);
  await cliquer(page, '#kta-tpm-proposition [data-tpm-choix="faire"]');
  await bouton(page, "autoriser");
  await page.waitForTimeout(400);
  const R = await page.evaluate(function () {
    const a = document.getElementById("kta-alert-charte");
    return { alerte: !!a && window.__tp.visible(a), titre: a ? a.textContent.indexOf(window.I18n.t("ui.trackerWarn.refusTitre")) >= 0 : false,
      e: window.KtaTrackerPriseEnMain.etat(), suivi: window.__tp.suivi(),
      dit: document.getElementById("kta-tpm").textContent.indexOf(window.I18n.t("tpm.e1.refuses")) >= 0 };
  });
  verifier(R.alerte && R.titre && R.e.etape === 1 && R.e.capteurs === false && R.dit && !R.suivi,
    "refus : fenêtre du refus d'aujourd'hui, étape 1 gardée, refus écrit dans le panneau, rien démarré", R);
  await capture(page, nom + "-refus");
  await cliquer(page, "#kta-alert-charte-ok");
  await bouton(page, "passer");
  const E = await etat(page);
  verifier(E && E.api.etape === 2, "…Passer continue à l'étape 2", E && E.api);
  await bouton(page, "fermer");
  await page.context().close();
}

async function sectionTheme(nav, taille, nom) {
  console.log("§ " + nom + " — thème clair : proposition et étapes lisibles");
  const page = await nouvellePage(nav, taille);
  await ouvrirPlan(page, { [CLE]: null });
  await page.evaluate(function () { window.ThemeManager.setTheme("light"); });
  await page.waitForTimeout(400);
  await play(page);
  await capture(page, nom + "-clair-1-proposition");
  await cliquer(page, '#kta-tpm-proposition [data-tpm-choix="faire"]');
  const C = await page.evaluate(function () {
    const p = document.getElementById("kta-tpm"), cs = getComputedStyle(p);
    const txt = getComputedStyle(p.querySelector(".kta-podo-texte"));
    return { clair: document.documentElement.classList.contains("kta-theme-light"), fond: cs.backgroundColor, texte: txt.color };
  });
  verifier(C.clair, "thème clair actif", C);
  await capture(page, nom + "-clair-2-etape1");
  await bouton(page, "autoriser");
  await page.waitForTimeout(300);
  // Cap simulé : le calage (et son bouton « Je regarde le Nord ») apparaît, comme sur un téléphone.
  const N = await page.evaluate(async function () {
    for (let i = 0; i < 6; i++) {
      ["deviceorientationabsolute", "deviceorientation"].forEach(function (type) {
        const ev = new Event(type);
        Object.defineProperty(ev, "webkitCompassHeading", { value: 37 });
        window.dispatchEvent(ev);
      });
      await window.__tp.pause(60);
    }
    await window.__tp.pause(400);
    const n = document.querySelector("#kta-tpm-boussole .kta-bcal-nord");
    return { etape: window.KtaTrackerPriseEnMain.etat().etape, vu: window.__tp.visible(n),
      discret: !!n && n.classList.contains("kta-btn-ghost") };
  });
  verifier(N.etape === 2 && N.vu && N.discret, "thème clair, étape 2 : « Je regarde le Nord » visible, en bouton secondaire", N);
  await capture(page, nom + "-clair-3-etape2");
  await bouton(page, "suivant");
  // Suivant inactif (rien de posé) : gris de la charte, pas le bleu imposé du thème clair.
  const G = await page.evaluate(function () {
    const b = document.querySelector('#kta-tpm [data-tpm="suivant"]'), t = document.createElement("span");
    t.style.background = "var(--kta-surface-2)"; document.body.appendChild(t);
    const attendu = getComputedStyle(t).backgroundColor; t.remove();
    return { inactif: !!b && b.disabled, fond: b ? getComputedStyle(b).backgroundColor : null, attendu: attendu };
  });
  verifier(G.inactif && G.fond === G.attendu, "thème clair, étape 3 : Suivant inactif en gris (surface 2), pas en bleu", G);
  await page.mouse.move(5, 5);
  await capture(page, nom + "-clair-4-etape3");
  await bouton(page, "passer");
  await capture(page, nom + "-clair-5-etape4");
  await bouton(page, "fermer");
  await page.evaluate(function () { window.ThemeManager.setTheme("dark"); });
  await page.context().close();
}

(async function main() {
  const tailles = [[{ width: 1024, height: 768 }, "pc"], [{ width: 390, height: 844 }, "tel"]];
  for (const m of moteurs()) {
    let nav = null;
    MOTEUR = m;
    console.log("\n══ " + m + " ══");
    try {
      nav = await lancerMoteur(m);
      if (!nav) { problemes.push(m + " absent : moteur non joué"); continue; }
      for (const t of tailles) {
        await sectionDirecte(nav, t[0], t[1]);
        await sectionParcours(nav, t[0], t[1]);
        await sectionToutPasser(nav, t[0], t[1]);
        await sectionVoixSecours(nav, t[0], t[1]);
        await sectionRefus(nav, t[0], t[1]);
        await sectionTheme(nav, t[0], t[1]);
      }
    } catch (e) {
      problemes.push(m + " : exception : " + (e && e.stack || e));
      console.log("  ❌ exception : " + (e && e.stack || e));
    } finally {
      if (nav) await nav.close();
    }
  }
  console.log("\n" + okN + " vérification(s) passée(s), " + problemes.length + " problème(s)");
  if (problemes.length) problemes.forEach(function (p) { console.log("  - " + p); });
  console.log(problemes.length ? "❌ CHECKUP ROUGE — prise en main du tracker" : "🎉 CHECKUP VERT — prise en main du tracker");
  process.exit(problemes.length ? 1 : 0);
})();
