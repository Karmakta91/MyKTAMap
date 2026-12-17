#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-tracker-reglages.js — checkup (pas un hook) de la fenêtre « Réglages du tracker » dans l'app réelle
// (js/trackerReglages.js, tuile du menu Tracker : js/interface.js, ligne de ⚙️ Réglages : js/interfaceConfig.js)
// =====================================================================
// Sur le plan listé par `data/index.json` (le relevé fictif s'il y est).
//   tuile « Réglages » du menu Tracker (icône dessinée, pas un emoji) · la fenêtre s'ouvre devant, habillée comme
//   le menu Tracker · sections Pas, Calibrer, Navigation, Boussole, À l'essai, repliées, la valeur en cours sur chaque titre ·
//   un réglage changé ici écrit le même APP_CONFIG et le même stockage qu'avant (pas : global ; navigation
//   intelligente : ce plan), le titre suit, le toast reste lisible au-dessus, tout tient au rechargement · valeur
//   hors bornes refusée · longueurs écrites selon la langue, comme la ligne de la taille proposée · « Valeurs par
//   défaut » : confirmation, puis seulement ce que la fenêtre montre (pas, proposition, à l'essai, navigation du
//   plan), sections dépliées gardées · « Valeurs par défaut » de ⚙️ Réglages ne touche ni les pas ni la navigation ·
//   ✕, Échap et clic à côté ferment · ⚙️ Réglages n'a plus ces champs, sa ligne « Réglages
//   du tracker » ouvre la fenêtre, le départ du tracker y reste · Diagnostic en mode développeur seulement ·
//   calibrage et diagnostic rendent la carte · depuis la vue 3D : la fenêtre passe devant, la vue reste ouverte,
//   Échap ne ferme que la fenêtre, un calibrage ferme aussi la vue · téléphone 390 px : tout tient dans l'écran.
// Captures : $TRKREGL_SHOTS (aucune sans lui). Usage : node scripts/smoke/checkup-tracker-reglages.js
"use strict";

const { chromium } = require("playwright");
const lancerNavigateur = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const fs = require("fs");
const path = require("path");
require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const SHOTS = process.env.TRKREGL_SHOTS || "";
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};
const TRACKER_HAUT = '#kta-vue3d .kta-v3d-haut [data-v3d="tracker"]';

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
  await page.screenshot({ path: path.join(SHOTS, nom + ".png") });
}

async function nouvellePage(nav, taille) {
  const ctx = await nav.newContext({ viewport: taille, serviceWorkers: "block",
    hasTouch: taille.width < 600, deviceScaleFactor: taille.width < 600 ? 2 : 1 });
  const page = await ctx.newPage();
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* stockage refusé */ } }
  }, LS_PREGATES);
  page.on("console", function (m) {
    const t = m.text();
    if (m.type() === "error" && !/version\.json|ping\.html|live-config|favicon|Licence-pro|404/i.test(t)) {
      problemes.push("console : " + t); console.log("  ❌ console : " + t);
    }
    if (/\[I18n\] Clé manquante/.test(t)) { problemes.push("i18n : " + t); console.log("  ❌ i18n : " + t); }
  });
  page.on("pageerror", function (e) { problemes.push("pageerror : " + e.message); console.log("  ❌ pageerror : " + e.message); });
  return page;
}

// Ouvre (ou rouvre après un rechargement) le plan de l'index et pose les aides (window.__tr).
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
    const S = window.__tr = {};
    S.pause = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
    S.fenetre = function () { return document.getElementById("kta-trk-regl"); };
    S.visible = function (el) {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
    };
    // Élément au centre de l'écran : est-il dans la fenêtre des réglages ?
    S.devant = function () {
      const f = S.fenetre(), d = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
      return !!f && !!d && f.contains(d);
    };
    S.sections = function () {
      const f = S.fenetre();
      return !f ? [] : Array.prototype.map.call(f.querySelectorAll("[data-trk-section]"), function (s) {
        const titre = s.querySelector(".kta-trk-regl-titre"), v = s.querySelector("[data-trk-valeur]");
        const c = document.getElementById(titre.getAttribute("aria-controls"));
        return { cle: s.getAttribute("data-trk-section"), nom: s.querySelector(".kta-trk-regl-nom").textContent,
          valeur: v ? v.textContent : null, ouverte: titre.getAttribute("aria-expanded") === "true",
          contenuVu: S.visible(c), hauteurTitre: Math.round(titre.getBoundingClientRect().height) };
      });
    };
    S.section = function (cle) { return S.sections().filter(function (s) { return s.cle === cle; })[0] || null; };
    S.prefs = function () { try { return JSON.parse(localStorage.getItem("app_user_prefs") || "{}"); } catch (e) { return {}; } };
    S.prefsPlan = function () {
      try { return JSON.parse(localStorage.getItem("myktamap_plan_prefs_" + window._currentLoadedPlanId) || "{}"); }
      catch (e) { return {}; }
    };
  });
}

// Ouvre le menu Tracker par `ouvrirMenu` (fonction jouée dans la page), relève la tuile « Réglages » et la clique
// à la souris.
async function tuileReglages(page, selecteurBouton) {
  if (selecteurBouton) await page.click(selecteurBouton);
  else await page.evaluate(function () { window.ouvrirMenuTracker(); });
  await page.waitForTimeout(300);
  const r = await page.evaluate(function () {
    const ov = document.getElementById("kta-tracker-modal");
    if (!ov) return { menu: false };
    const lib = window.I18n.t("trkregl.tuile");
    const t = Array.prototype.filter.call(ov.querySelectorAll(".kta-tracker-modal-tile"), function (x) {
      return x.querySelector(".kta-tracker-modal-tile-label").textContent === lib;
    })[0];
    if (!t) return { menu: true, tuile: false, libelle: lib };
    t.setAttribute("data-checkup-reglages", "1");
    const ic = t.querySelector(".kta-tracker-modal-tile-icon");
    return { menu: true, tuile: true, libelle: lib, svg: !!ic.querySelector("svg"), texteIcone: ic.textContent.trim(),
      carte: t.getAttribute("data-carte"), visible: window.__tr.visible(t) };
  });
  return r;
}
async function cliquerTuile(page) {
  const t = page.locator('[data-checkup-reglages="1"]');
  await t.scrollIntoViewIfNeeded();
  const q = await t.boundingBox();
  await page.mouse.click(q.x + q.width / 2, q.y + q.height / 2);
  await page.waitForTimeout(300);
}
async function fermerMenus(page) {
  await page.evaluate(function () {
    if (window.KtaTrackerReglages) window.KtaTrackerReglages.fermer();
    const f = document.getElementById("kta-trk-regl"); if (f) f.remove();
    if (typeof window._fermerTrackerModal === "function") window._fermerTrackerModal();
    const c = document.getElementById("kta-cfg-modal");
    if (c) { const x = c.querySelector(".kta-panneau-close"); if (x) x.click(); }
  });
}

async function sectionOrdinateur(nav) {
  console.log("§ Ordinateur — tuile du menu Tracker, fenêtre, sections");
  const page = await nouvellePage(nav, { width: 1280, height: 800 });
  await ouvrirPlan(page);

  const T = await tuileReglages(page);
  verifier(T.menu && T.tuile && T.visible, "menu Tracker : tuile « " + T.libelle + " » présente", T);
  verifier(T.tuile && T.svg && T.texteIcone === "", "tuile : icône dessinée, aucun emoji", T);
  verifier(T.tuile && T.carte === null, "tuile : non marquée « carte » (ne ferme pas la vue 3D)", T);
  await capture(page, "pc-1-menu-tracker");
  if (!T.tuile) { await fermerMenus(page); await page.context().close(); return false; }
  await cliquerTuile(page);

  const F = await page.evaluate(function () {
    const S = window.__tr, f = S.fenetre();
    if (!f) return { fenetre: false, menu: !!document.getElementById("kta-tracker-modal") };
    const boite = f.querySelector(".kta-tracker-modal-box");
    const menuRef = getComputedStyle(f);
    return { fenetre: true, menu: !!document.getElementById("kta-tracker-modal"), devant: S.devant(),
      titre: f.querySelector(".kta-tracker-modal-title").textContent.trim(), attendu: window.I18n.t("trkregl.titre"),
      classes: f.classList.contains("kta-tracker-modal-overlay") && !!boite &&
        !!f.querySelector(".kta-tracker-modal-header") && !!f.querySelector(".kta-tracker-modal-close"),
      flou: (menuRef.backdropFilter || menuRef.webkitBackdropFilter || ""), dialogue: f.getAttribute("role"),
      aide: !!f.querySelector(".kta-aide-ctx-btn"), sections: S.sections(), api: window.KtaTrackerReglages.ouverte() };
  });
  verifier(F.fenetre && !F.menu && F.devant && F.api, "la tuile ferme le menu et ouvre la fenêtre, devant", F);
  verifier(F.fenetre && F.titre === F.attendu, "titre « " + F.attendu + " »", F.titre);
  verifier(F.fenetre && F.classes && /blur/.test(F.flou) && F.dialogue === "dialog",
    "habillage de la modale Tracker (voile flouté, boîte, en-tête, croix), rôle dialog", F);
  const cles = (F.sections || []).map(function (s) { return s.cle; });
  verifier(cles.join(",") === "pas,calibrer,navigation,boussole,essai",
    "sections Pas · Calibrer · Navigation · Boussole · À l'essai, sans Diagnostic hors mode développeur", cles);
  verifier((F.sections || []).length === 5 && F.sections.every(function (s) { return !s.ouverte && !s.contenuVu; }),
    "toutes repliées à l'ouverture", F.sections);
  verifier((F.sections || []).length === 5 && F.sections.every(function (s) { return s.valeur && s.valeur.trim().length > 1; }),
    "valeur en cours sur chaque titre : " + (F.sections || []).map(function (s) { return s.nom + " — " + s.valeur; }).join(" | "));
  verifier(F.aide, "bouton d'aide de la fenêtre (fiche du tracker)", F.aide);
  await capture(page, "pc-2-fenetre-fermee");

  // Titre de « Pas » = crans nommés et taille du pas, lus dans APP_CONFIG.
  const V = await page.evaluate(function () {
    const C = window.APP_CONFIG, P = window.KtaPodometre, S = window.__tr;
    const sans = function (s) { return s.replace(/\s*\([^)]*\)\s*$/, ""); };
    return { valeur: S.section("pas").valeur,
      sens: sans(window.I18n.t("config.steps.sens." + P.cranSensibilite(C.stepThreshold))),
      allure: sans(window.I18n.t("config.steps.allure." + P.cranAllure(C.stepCooldown))),
      longueur: window.KtaPodoAssistant.metres(C.stepLength), api: window.KtaTrackerReglages.resume("pas") };
  });
  verifier(V.valeur === V.sens + " · " + V.allure + " · " + V.longueur && V.api === V.valeur,
    "titre de Pas = sensibilité · allure · taille du pas (« " + V.valeur + " »)", V);

  verifier(/ · 0,70 m$/.test(V.valeur), "taille du pas écrite selon la langue (français : virgule, « 0,70 m »)", V.valeur);

  // Replier / déplier.
  const O = await page.evaluate(async function () {
    const S = window.__tr, f = S.fenetre();
    f.querySelector('[data-trk-section="pas"] .kta-trk-regl-titre').click();
    await S.pause(100);
    const ouverte = S.section("pas"), autres = S.sections().filter(function (s) { return s.cle !== "pas"; });
    const champs = ["cfg_stepLength", "cfg_stepThreshold", "cfg_stepCooldown"].map(function (id) {
      return S.visible(document.getElementById(id));
    });
    return { ouverte: ouverte, autresFermees: autres.every(function (s) { return !s.ouverte && !s.contenuVu; }),
      champs: champs, portee: !!f.querySelector('[data-trk-section="pas"] .kta-cfg-scope-global') };
  });
  verifier(O.ouverte.ouverte && O.ouverte.contenuVu && O.autresFermees && O.champs.every(Boolean),
    "toucher le titre de Pas déplie ses trois champs, les autres restent repliées", O);
  verifier(O.portee, "Pas : portée « tous les plans » affichée", O.portee);
  await capture(page, "pc-3-fenetre-pas-ouverte");
  const R = await page.evaluate(async function () {
    const S = window.__tr;
    S.fenetre().querySelector('[data-trk-section="pas"] .kta-trk-regl-titre').click();
    await S.pause(100);
    return S.section("pas");
  });
  verifier(!R.ouverte && !R.contenuVu, "retoucher le titre replie la section", R);

  console.log("§ Réglages — même APP_CONFIG, même stockage, titres à jour");
  const G = await page.evaluate(async function () {
    const S = window.__tr, C = window.APP_CONFIG, P = window.KtaPodometre, out = {};
    const tres = P.CRANS_SENSIBILITE.filter(function (c) { return c.id === "tres"; })[0].ancien;
    out.avant = { seuil: C.stepThreshold, nouveau: C.podoNouveau, nav: C.smartNav, longueur: C.stepLength };
    const sel = document.getElementById("cfg_stepThreshold");
    sel.value = String(tres); sel.dispatchEvent(new Event("change", { bubbles: true }));
    await S.pause(150);
    out.seuil = { voulu: tres, config: C.stepThreshold, stock: S.prefs().stepThreshold, titre: S.section("pas").valeur,
      nom: window.I18n.t("config.steps.sens.tres") };
    // Taille du pas : valeur valide, puis hors bornes.
    const lg = document.getElementById("cfg_stepLength");
    lg.value = "0.82"; lg.dispatchEvent(new Event("change", { bubbles: true }));
    await S.pause(150);
    out.longueur = { config: C.stepLength, stock: S.prefs().stepLength, titre: S.section("pas").valeur,
      attendu: window.KtaPodoAssistant.metres(0.82) };
    lg.value = "9"; lg.dispatchEvent(new Event("change", { bubbles: true }));
    await S.pause(150);
    out.horsBornes = { config: C.stepLength, stock: S.prefs().stepLength, rouge: lg.classList.contains("kta-cfg-ko") };
    lg.value = "0.82"; lg.dispatchEvent(new Event("change", { bubbles: true }));
    // Case à l'essai : toast de confirmation, au-dessus de la fenêtre.
    document.getElementById("cfg_podoNouveau").click();
    await S.pause(250);
    const toast = document.querySelector("#kta-toasts .kta-toast, .kta-toast");
    const z = function (el) { let e = el, v = "auto"; while (e && v === "auto") { v = getComputedStyle(e).zIndex; e = e.parentElement; } return parseInt(v, 10); };
    out.essai = { config: C.podoNouveau, stock: S.prefs().podoNouveau, titre: S.section("essai").valeur,
      attendu: window.I18n.t("trkregl.val.essai", { n: 1, total: 3 }), toast: toast ? toast.textContent : null,
      zToast: toast ? z(toast) : null, zFenetre: z(S.fenetre()) };
    // Premier réglage à l'essai coché : avertissement une seule fois, au-dessus de la fenêtre.
    const avert = document.getElementById("kta-confirm-oui");
    out.avert = { vu: !!avert, texte: avert ? avert.closest(".kta-readme-modal-overlay").textContent : "",
      attendu: window.I18n.t("trkregl.essai.avert.titre"),
      zAvert: avert ? z(avert.closest(".kta-readme-modal-overlay")) : null };
    if (avert) avert.click();
    await S.pause(200);
    const galerie = document.getElementById("cfg_podoLongGalerie");
    galerie.click(); await S.pause(200);
    out.avert.second = !!document.getElementById("kta-confirm-oui");
    galerie.click(); await S.pause(150);
    // Navigation intelligente : par plan.
    const avantNav = S.section("navigation").valeur;
    document.getElementById("cfg_smartNav").click();
    await S.pause(150);
    const rayon = document.getElementById("cfg_smartNavRadius");
    rayon.value = "8"; rayon.dispatchEvent(new Event("change", { bubbles: true }));
    await S.pause(150);
    out.nav = { config: C.smartNav, stockPlan: S.prefsPlan().smartNav, global: S.prefs().smartNav, avant: avantNav,
      titre: S.section("navigation").valeur, rayon: C.smartNavRadiusM, rayonPlan: S.prefsPlan().smartNavRadiusM,
      attendu: window.I18n.t("trkregl.val.navOn", { r: window.KtaPodoAssistant.metres(8, 1) }),
      portee: !!S.fenetre().querySelector('[data-trk-section="navigation"] .kta-cfg-scope-plan') };
    // Proposition de taille de pas.
    document.getElementById("cfg_podoApprendre").click();
    await S.pause(150);
    out.apprendre = { config: C.podoApprendre, stock: S.prefs().podoApprendre, titre: S.section("calibrer").valeur,
      attendu: window.I18n.t("trkregl.val.apprendreOff"), zone: !!document.getElementById("cfg_podo_appris_etat") };
    return out;
  });
  verifier(G.seuil.config === G.seuil.voulu && G.seuil.stock === G.seuil.voulu,
    "sensibilité : APP_CONFIG.stepThreshold et app_user_prefs écrits (" + G.seuil.voulu + ")", G.seuil);
  verifier(G.seuil.titre.indexOf(G.seuil.nom) === 0, "sensibilité : le titre de Pas suit (« " + G.seuil.titre + " »)", G.seuil);
  verifier(G.longueur.config === 0.82 && G.longueur.stock === 0.82 && G.longueur.titre.indexOf(G.longueur.attendu) > 0 &&
    G.longueur.attendu === "0,82 m",
    "taille du pas : APP_CONFIG.stepLength, stockage et titre (« " + G.longueur.titre + " »)", G.longueur);
  verifier(G.horsBornes.config === 0.82 && G.horsBornes.stock === 0.82 && G.horsBornes.rouge,
    "taille du pas hors bornes : champ rouge, rien d'écrit", G.horsBornes);
  verifier(G.essai.config === true && G.essai.stock === true && G.essai.titre === G.essai.attendu,
    "à l'essai : APP_CONFIG.podoNouveau, stockage, titre « " + G.essai.titre + " »", G.essai);
  verifier(G.avert && G.avert.vu && G.avert.texte.indexOf(G.avert.attendu) >= 0 &&
    G.avert.zAvert > G.essai.zFenetre && !G.avert.second,
    "premier réglage à l'essai coché : avertissement (développement, aucun retour, Mode Développeur et logs), " +
    "une seule fois, au-dessus de la fenêtre", G.avert);
  verifier(!!G.essai.toast && G.essai.zToast > G.essai.zFenetre,
    "le toast de confirmation reste au-dessus de la fenêtre (" + G.essai.zToast + " > " + G.essai.zFenetre + ")", G.essai);
  verifier(G.nav.config === true && G.nav.stockPlan === true && G.nav.global === undefined && G.nav.portee,
    "navigation intelligente : APP_CONFIG.smartNav et préférences DU PLAN, pas le global", G.nav);
  verifier(G.nav.rayon === 8 && G.nav.rayonPlan === 8 && G.nav.titre === G.nav.attendu && G.nav.avant !== G.nav.titre,
    "tolérance latérale : écrite au plan, titre « " + G.nav.titre + " »", G.nav);
  verifier(G.apprendre.config === false && G.apprendre.stock === false && G.apprendre.titre === G.apprendre.attendu &&
    G.apprendre.zone, "proposition de taille de pas : coupée, titre de Calibrer « " + G.apprendre.titre + " »", G.apprendre);

  console.log("§ Fermeture — ✕, Échap, clic à côté");
  const X = await page.evaluate(async function () {
    const S = window.__tr, out = {};
    document.getElementById("kta-trk-regl-fermer").click();
    await S.pause(100);
    out.croix = !S.fenetre();
    window.KtaTrackerReglages.ouvrir();
    await S.pause(100);
    out.rouverte = !!S.fenetre();
    return out;
  });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);
  X.echap = await page.evaluate(function () { return !window.__tr.fenetre(); });
  await page.evaluate(function () { window.KtaTrackerReglages.ouvrir(); });
  await page.mouse.click(8, 8);
  await page.waitForTimeout(150);
  X.dehors = await page.evaluate(function () { return !window.__tr.fenetre() && !window.KtaTrackerReglages.ouverte(); });
  verifier(X.croix && X.rouverte && X.echap && X.dehors, "✕, Échap et clic à côté ferment la fenêtre", X);

  console.log("§ Rechargement — les réglages tiennent");
  await ouvrirPlan(page);
  const P2 = await page.evaluate(async function () {
    const S = window.__tr, C = window.APP_CONFIG;
    window.KtaTrackerReglages.ouvrir("pas");
    await S.pause(150);
    return { seuil: C.stepThreshold, longueur: C.stepLength, nouveau: C.podoNouveau, nav: C.smartNav,
      rayon: C.smartNavRadiusM, apprendre: C.podoApprendre, pasOuverte: S.section("pas").ouverte,
      autres: S.sections().filter(function (s) { return s.cle !== "pas"; }).every(function (s) { return !s.ouverte; }),
      titres: S.sections().map(function (s) { return s.valeur; }),
      champs: { seuil: document.getElementById("cfg_stepThreshold").value, longueur: document.getElementById("cfg_stepLength").value,
        nouveau: document.getElementById("cfg_podoNouveau").checked, nav: document.getElementById("cfg_smartNav").checked,
        apprendre: document.getElementById("cfg_podoApprendre").checked } };
  });
  verifier(P2.seuil === G.seuil.voulu && P2.longueur === 0.82 && P2.nouveau === true && P2.nav === true &&
    P2.rayon === 8 && P2.apprendre === false, "après rechargement : APP_CONFIG retrouve les six réglages", P2);
  verifier(Number(P2.champs.seuil) === G.seuil.voulu && Number(P2.champs.longueur) === 0.82 && P2.champs.nouveau &&
    P2.champs.nav && !P2.champs.apprendre, "…et la fenêtre les affiche", P2.champs);
  verifier(P2.pasOuverte && P2.autres, "ouvrir(\"pas\") : la section demandée est dépliée, pas les autres", P2);

  console.log("§ Valeurs par défaut — la fenêtre remet ce qu'elle montre, ⚙️ Réglages n'y touche plus");
  const releve = function () {
    return page.evaluate(function () {
      const S = window.__tr, C = window.APP_CONFIG, p = S.prefs(), pp = S.prefsPlan();
      return { seuil: C.stepThreshold, longueur: C.stepLength, delai: C.stepCooldown, nouveau: C.podoNouveau,
        apprendre: C.podoApprendre, nav: C.smartNav, rayon: C.smartNavRadiusM, cap: C.smartNavHeadingWeight,
        stock: ["stepLength", "stepThreshold", "stepCooldown", "podoNouveau", "podoApprendre"].filter(function (k) { return k in p; }),
        navPlan: pp.smartNav, rayonPlan: pp.smartNavRadiusM, echelle: C.scale, echellePlan: pp.scale,
        departX: C.startX, departY: C.startY,
        usine: window.KTA_TRACKING_USINE, fenetre: !!S.fenetre(), confirm: !!document.getElementById("kta-confirm-oui"),
        titres: S.sections().map(function (s) { return s.valeur; }),
        ouvertes: S.sections().filter(function (s) { return s.ouverte; }).map(function (s) { return s.cle; }),
        champ: S.fenetre() ? document.getElementById("cfg_stepLength").value : null,
        bouton: S.fenetre() ? S.visible(document.getElementById("kta-trk-regl-defaut")) : null };
    });
  };
  // Une mesure apprise et une échelle propre au plan : la première doit partir, la seconde rester.
  await page.evaluate(function () {
    localStorage.setItem(window.KtaPodoAssistant.appris.CLE, JSON.stringify({ obs: [], refus: 0.9 }));
    window.setPlanScale(null, window.APP_CONFIG.scale * 2);
    window.APP_CONFIG.scale = window.APP_CONFIG.scale * 2;
    document.querySelector('[data-trk-section="essai"] .kta-trk-regl-titre').click();
  });
  const R0 = await releve();
  verifier(R0.bouton && R0.seuil === G.seuil.voulu && R0.nav === true && R0.echellePlan === R0.echelle,
    "bouton « Valeurs par défaut » en bas de la fenêtre ; départ : réglages modifiés, échelle propre au plan", R0);
  await page.click("#kta-trk-regl-defaut");
  await page.waitForTimeout(400);
  const R1 = await releve();
  const texte = await page.evaluate(function () {
    let e = document.getElementById("kta-confirm-oui"); while (e && e.parentElement && e.parentElement !== document.body && e.parentElement !== document.documentElement) e = e.parentElement;
    return e ? e.textContent : "";
  });
  verifier(R1.confirm && R1.seuil === G.seuil.voulu && /0,70 m/.test(texte) && /6 m/.test(texte),
    "le bouton demande confirmation et dit ce qu'il remet (taille 0,70 m, tolérance 6 m) ; rien n'a encore changé",
    { confirm: R1.confirm, texte: texte.slice(0, 200) });
  await page.click("#kta-confirm-non");
  await page.waitForTimeout(300);
  const R2 = await releve();
  verifier(!R2.confirm && R2.fenetre && R2.seuil === G.seuil.voulu && R2.longueur === 0.82 && R2.nouveau === true &&
    R2.nav === true && R2.rayon === 8 && R2.apprendre === false, "Annuler : rien n'est remis, la fenêtre reste", R2);
  await page.click("#kta-trk-regl-defaut");
  await page.waitForTimeout(400);
  await page.click("#kta-confirm-oui");
  await page.waitForTimeout(500);
  const R3 = await releve();
  const appris = await page.evaluate(function () { return localStorage.getItem(window.KtaPodoAssistant.appris.CLE); });
  verifier(R3.seuil === R3.usine.stepThreshold && R3.longueur === R3.usine.stepLength && R3.delai === R3.usine.stepCooldown &&
    R3.stock.length === 0, "confirmé : taille, sensibilité et allure à l'usine, plus rien dans app_user_prefs", R3);
  verifier(R3.nouveau === false && R3.apprendre === true && appris === null,
    "…réglages à l'essai décochés, proposition de taille de pas réactivée, trajets mesurés effacés",
    { nouveau: R3.nouveau, apprendre: R3.apprendre, appris: appris });
  verifier(R3.nav === false && R3.rayon === 6 && R3.cap === 0.7 && R3.navPlan === false && R3.rayonPlan === 6,
    "…navigation intelligente de CE plan : désactivée, 6 m, 0,7", R3);
  verifier(R3.echelle === R0.echelle && R3.echellePlan === R0.echellePlan && R3.departX === R0.departX && R3.departY === R0.departY,
    "…ni l'échelle du plan ni le départ du tracker ne bougent", { echelle: R3.echelle, departX: R3.departX });
  verifier(R3.fenetre && R3.ouvertes.join(",") === "pas,essai" && /^Sensible · Normale · 0,70 m$/.test(R3.titres[0]) &&
    Number(R3.champ) === R3.usine.stepLength,
    "la fenêtre reste ouverte, sections dépliées gardées, titres et champs relus (« " + R3.titres.join(" | ") + " »)", R3);
  await fermerMenus(page);
  // ⚙️ Réglages › Valeurs par défaut : le plan revient à ses valeurs, le tracker garde les siennes.
  const R4 = await page.evaluate(async function () {
    const S = window.__tr, C = window.APP_CONFIG;
    window.setGlobalPodometre({ stepThreshold: 12, stepLength: 0.82 });
    window.setGlobalPodoOption("podoNouveau", true);
    window.setPlanSmartNav(null, { smartNav: true, smartNavRadiusM: 8 });
    window.afficherConfig();
    await S.pause(300);
    window.resetConfig();
    await S.pause(400);
    const texte = document.getElementById("kta-confirm-oui") ? document.body.parentElement.textContent : "";
    const dit = texte.indexOf(window.I18n.t("config.confirm.reset").split("\n").pop()) >= 0;
    document.getElementById("kta-confirm-oui").click();
    await S.pause(500);
    const p = S.prefs(), pp = S.prefsPlan();
    const out = { dit: dit, seuil: C.stepThreshold, longueur: C.stepLength, stock: p.stepThreshold, nouveau: C.podoNouveau,
      nav: C.smartNav, rayon: C.smartNavRadiusM, navPlan: pp.smartNav, rayonPlan: pp.smartNavRadiusM,
      echelle: C.scale, echellePlan: pp.scale, config: !!document.getElementById("kta-cfg-modal") };
    window.KtaTrackerReglages.valeursParDefaut();
    return out;
  });
  verifier(R4.dit, "⚙️ Réglages › Valeurs par défaut : la confirmation dit que le tracker n'est pas touché", R4.dit);
  verifier(R4.seuil === 12 && R4.longueur === 0.82 && R4.stock === 12 && R4.nouveau === true,
    "⚙️ Réglages › Valeurs par défaut : pas et réglages à l'essai inchangés", R4);
  verifier(R4.nav === true && R4.rayon === 8 && R4.navPlan === true && R4.rayonPlan === 8,
    "…navigation intelligente du plan inchangée", R4);
  verifier(R4.echelle === R0.echelle / 2 && R4.echellePlan === undefined && !R4.config,
    "…l'échelle propre au plan, elle, est bien retirée (le reste du reset marche comme avant)", R4);
  await fermerMenus(page);

  console.log("§ ⚙️ Réglages — rubriques parties, ligne « Réglages du tracker »");
  const CFG = await page.evaluate(async function () {
    const S = window.__tr;
    window.afficherConfig();
    await S.pause(300);
    const m = document.getElementById("kta-cfg-modal");
    const restes = ["cfg_stepLength", "cfg_stepThreshold", "cfg_stepCooldown", "cfg_podoNouveau", "cfg_podoLongGalerie",
      "cfg_podoCadence", "cfg_podoApprendre", "cfg_podo_calib_pas", "cfg_podo_calib_longueur", "cfg_podo_diag",
      "cfg_smartNav", "cfg_smartNavRadius", "cfg_smartNavHeading"].filter(function (id) { return !!document.getElementById(id); });
    const lien = document.getElementById("cfg_tracker_reglages");
    // Rubrique dépliée, quel que soit le choix mémorisé.
    const g = lien && lien.closest(".kta-cfg-group");
    if (g && g.classList.contains("kta-cfg-group-replie")) g.querySelector(".kta-cfg-group-titre").click();
    if (lien) lien.scrollIntoView({ block: "center" });
    await S.pause(150);
    return { modale: !!m, restes: restes, lien: !!lien, lienVu: S.visible(lien),
      libelle: lien ? lien.querySelector(".kta-perf-ultra-label").textContent : null, attendu: window.I18n.t("trkregl.titre"),
      svg: !!lien && !!lien.querySelector("svg"), groupe: g ? g.getAttribute("data-cfg-group") : null,
      depart: !!document.getElementById("cfg_startX") && !!document.getElementById("cfg_startY"),
      echelle: !!document.getElementById("cfg_scale"), nord: !!document.getElementById("cfg_north_offset_input") };
  });
  verifier(CFG.modale && CFG.restes.length === 0, "⚙️ Réglages : plus aucun champ de pas ni de navigation intelligente", CFG.restes);
  verifier(CFG.lien && CFG.lienVu && CFG.libelle === CFG.attendu && CFG.svg && CFG.groupe === "config.group.navTracker",
    "ligne « " + CFG.attendu + " » dans Navigation & tracker, avec son icône", CFG);
  verifier(CFG.depart && CFG.echelle && CFG.nord, "départ du tracker, échelle et Nord restent dans ⚙️ Réglages", CFG);
  await capture(page, "pc-4-reglages-lien");
  const L = await page.evaluate(async function () {
    const S = window.__tr;
    const lien = document.getElementById("cfg_tracker_reglages");
    if (lien) lien.click();
    await S.pause(200);
    return { config: !!document.getElementById("kta-cfg-modal"), fenetre: !!S.fenetre(), devant: S.devant() };
  });
  verifier(!L.config && L.fenetre && L.devant, "la ligne ferme ⚙️ Réglages et ouvre la fenêtre du tracker", L);
  await fermerMenus(page);

  console.log("§ Diagnostic et calibrage — mode développeur, retour à la carte");
  const D = await page.evaluate(async function () {
    const S = window.__tr, out = {};
    window.KtaTrackerReglages.ouvrir();
    await S.pause(100);
    out.sans = !!S.section("diag") || !!document.getElementById("cfg_podo_diag");
    window.KtaTrackerReglages.fermer();
    window.APP_CONFIG.debugMode = true;
    window.KtaTrackerReglages.ouvrir();
    await S.pause(100);
    const s = S.section("diag");
    out.avec = !!s; out.repliee = !!s && !s.ouverte;
    const b = document.getElementById("cfg_podo_diag");
    if (b) { S.fenetre().querySelector('[data-trk-section="diag"] .kta-trk-regl-titre').click(); await S.pause(80); b.click(); }
    await S.pause(300);
    out.panneau = !!document.getElementById("kta-podo-diag"); out.fenetre = !!S.fenetre();
    window.KtaPodoAssistant.fermerDiagnostic();
    window.APP_CONFIG.debugMode = false;
    // Calibrage : la fenêtre se ferme, le panneau de calibrage prend la carte.
    window.KtaTrackerReglages.ouvrir("calibrer");
    await S.pause(100);
    document.getElementById("cfg_podo_calib_pas").click();
    await S.pause(300);
    const cal = window.KtaPodoAssistant.calibrage();
    out.calibrage = { type: cal ? cal.type : null, fenetre: !!S.fenetre() };
    window.KtaPodoAssistant.annulerCalibrage();
    return out;
  });
  verifier(D.sans === false, "hors mode développeur : ni section Diagnostic ni bouton", D);
  verifier(D.avec && D.repliee && D.panneau && !D.fenetre,
    "mode développeur : section Diagnostic, son bouton ouvre le panneau sur la carte et ferme la fenêtre", D);
  verifier(D.calibrage.type === "pas" && !D.calibrage.fenetre, "« Calibrer la sensibilité » : calibrage lancé, fenêtre fermée", D.calibrage);

  console.log("§ Vue 3D — la fenêtre passe devant, la vue reste");
  const W = await page.evaluate(async function () {
    const S = window.__tr, out = {};
    out.charge = await window.ktaChargerVue3D();
    const K = window.KtaVue3D;
    out.ouvert = await K.ouvrir({});
    await S.pause(1500);
    out.vue = K.etat().vue;
    return out;
  });
  verifier(W.charge && W.ouvert !== false, "vue 3D ouverte", W);
  const T3 = await tuileReglages(page, TRACKER_HAUT);
  verifier(T3.menu && T3.tuile, "menu Tracker ouvert depuis la vue 3D : tuile « Réglages » présente", T3);
  if (T3.tuile) {
    await cliquerTuile(page);
    const E = await page.evaluate(async function () {
      const S = window.__tr, K = window.KtaVue3D, C = window.APP_CONFIG, out = {};
      out.fenetre = !!S.fenetre(); out.devant = S.devant(); out.vue = K.niveauVue() !== undefined;
      out.dom = !!document.getElementById("kta-vue3d");
      const avant = C.podoCadence;
      S.fenetre().querySelector('[data-trk-section="essai"] .kta-trk-regl-titre').click();
      await S.pause(80);
      document.getElementById("cfg_podoCadence").click();
      await S.pause(150);
      out.cadence = { avant: avant, apres: C.podoCadence, stock: S.prefs().podoCadence };
      return out;
    });
    verifier(E.fenetre && E.devant && E.vue && E.dom, "la fenêtre est devant la vue 3D, qui reste ouverte", E);
    verifier(E.cadence.apres === !E.cadence.avant && E.cadence.stock === E.cadence.apres,
      "un réglage changé depuis la vue 3D est écrit comme sur la carte", E.cadence);
    await capture(page, "pc-5-vue3d-fenetre");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(250);
    const H = await page.evaluate(function () {
      return { fenetre: !!window.__tr.fenetre(), vue: window.KtaVue3D.niveauVue() !== undefined };
    });
    verifier(!H.fenetre && H.vue, "Échap ferme la fenêtre seule : la vue 3D reste ouverte", H);
    // Calibrage : son panneau vit sur la carte, la vue se ferme avec la fenêtre.
    const Q = await page.evaluate(async function () {
      const S = window.__tr;
      window.KtaTrackerReglages.ouvrir("calibrer");
      await S.pause(100);
      document.getElementById("cfg_podo_calib_longueur").click();
      await S.pause(1200);
      const cal = window.KtaPodoAssistant.calibrage();
      const out = { fenetre: !!S.fenetre(), vue: window.KtaVue3D.niveauVue() !== undefined, type: cal ? cal.type : null };
      window.KtaPodoAssistant.annulerCalibrage();
      return out;
    });
    verifier(!Q.fenetre && !Q.vue && Q.type === "longueur",
      "calibrage lancé depuis la vue 3D : fenêtre et vue fermées, panneau de calibrage sur la carte", Q);
  }
  await page.evaluate(async function () {
    const K = window.KtaVue3D;
    if (K && K.niveauVue() !== undefined) await K.fermer();
  });
  // Les réglages du relevé partagé par les sections suivantes reviennent à l'usine.
  await page.evaluate(function () {
    window.setGlobalPodometre({ stepLength: null, stepThreshold: null, stepCooldown: null });
    Object.keys(window.KTA_PODO_OPTIONS).forEach(function (k) { window.setGlobalPodoOption(k, null); });
  });
  await page.context().close();
  return true;
}

async function sectionTelephone(nav) {
  console.log("§ Téléphone 390 px — tuile, fenêtre, sections dans l'écran");
  const page = await nouvellePage(nav, { width: 390, height: 844 });
  await ouvrirPlan(page);
  const T = await tuileReglages(page);
  verifier(T.menu && T.tuile, "téléphone : tuile « Réglages » dans le menu Tracker", T);
  await capture(page, "tel-1-menu-tracker");
  if (!T.tuile) { await fermerMenus(page); await page.context().close(); return; }
  await cliquerTuile(page);
  const mesurer = function () {
    return page.evaluate(function () {
      const S = window.__tr, f = S.fenetre();
      if (!f) return { fenetre: false };
      const b = f.querySelector(".kta-tracker-modal-box").getBoundingClientRect();
      const dedans = function (el) { const r = el.getBoundingClientRect(); return r.width === 0 || (r.left >= b.left - 0.5 && r.right <= b.right + 0.5); };
      const tout = Array.prototype.slice.call(f.querySelectorAll(".kta-trk-regl-titre, .kta-trk-regl-valeur, input, select, button, .kta-perf-ultra-row, .kta-cfg-scope"));
      const croix = document.getElementById("kta-trk-regl-fermer").getBoundingClientRect();
      // Liste déroulante : son libellé le plus long tient-il dans sa largeur (flèche et marges retirées) ?
      const mesure = document.createElement("canvas").getContext("2d");
      const coupes = Array.prototype.filter.call(f.querySelectorAll("select"), function (sel) {
        if (!S.visible(sel)) return false;
        const cs = getComputedStyle(sel);
        mesure.font = cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
        const large = Math.max.apply(null, Array.prototype.map.call(sel.options, function (o) { return mesure.measureText(o.textContent).width; }));
        return large > sel.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 24;
      }).map(function (sel) { return sel.id + " " + sel.clientWidth; });
      return { fenetre: true, gauche: b.left, droite: b.right, haut: b.top, bas: b.bottom, l: window.innerWidth, h: window.innerHeight,
        debordeH: document.documentElement.scrollWidth > window.innerWidth,
        hors: tout.filter(function (el) { return !dedans(el); }).map(function (el) { return el.id || el.className; }),
        croix: { l: Math.round(croix.width), h: Math.round(croix.height), vue: croix.top >= 0 && croix.right <= window.innerWidth },
        coupes: coupes,
        sections: S.sections() };
    });
  };
  const A = await mesurer();
  verifier(A.fenetre && A.gauche >= 0 && A.droite <= A.l && A.haut >= 0 && A.bas <= A.h && !A.debordeH,
    "fenêtre entière dans l'écran, sans défilement horizontal", A);
  verifier(A.fenetre && A.hors.length === 0, "titres, valeurs et portées dans la boîte", A.hors);
  verifier(A.fenetre && A.sections.every(function (s) { return s.hauteurTitre >= 44; }) && A.croix.l >= 36 && A.croix.h >= 36 && A.croix.vue,
    "titres de section d'au moins 44 px, croix atteignable", { sections: A.sections, croix: A.croix });
  await capture(page, "tel-2-fenetre-fermee");
  for (const cle of ["pas", "calibrer", "navigation", "boussole", "essai"]) {
    await page.evaluate(async function (cle) {
      const S = window.__tr;
      S.sections().forEach(function (s) {
        if (s.ouverte !== (s.cle === cle)) S.fenetre().querySelector('[data-trk-section="' + s.cle + '"] .kta-trk-regl-titre').click();
      });
      S.fenetre().querySelector('[data-trk-section="' + cle + '"]').scrollIntoView({ block: "start" });
      await S.pause(120);
    }, cle);
    const B = await mesurer();
    verifier(B.hors.length === 0 && !B.debordeH && B.droite <= B.l && B.bas <= B.h,
      "section « " + cle + " » dépliée : champs et boutons dans la boîte, boîte dans l'écran", B);
    if (cle === "pas") {
      verifier(B.coupes.length === 0, "Pas : sensibilité et allure sous leur libellé, le cran le plus long tient en entier", B.coupes);
    }
    await capture(page, "tel-3-" + cle + "-ouverte");
  }
  // Toucher réel d'une case.
  const avant = await page.evaluate(function () { return window.APP_CONFIG.podoLongGalerie; });
  await page.locator("#cfg_podoLongGalerie").scrollIntoViewIfNeeded();
  await page.tap("#cfg_podoLongGalerie");
  await page.waitForTimeout(200);
  const apres = await page.evaluate(function () {
    const v = window.APP_CONFIG.podoLongGalerie;
    window.setGlobalPodoOption("podoLongGalerie", null);
    return v;
  });
  verifier(apres === !avant, "toucher une case l'enregistre", { avant: avant, apres: apres });
  await fermerMenus(page);
  await page.context().close();
}

(async function main() {
  const nav = await lancerNavigateur(chromium);
  try {
    if (await sectionOrdinateur(nav)) await sectionTelephone(nav);
  } catch (e) {
    problemes.push("exception : " + (e && e.stack || e));
    console.log("  ❌ exception : " + (e && e.stack || e));
  }
  await nav.close();
  console.log("");
  console.log(okN + " vérification(s) passée(s), " + problemes.length + " problème(s)");
  if (problemes.length) { console.log("❌ CHECKUP ROUGE — réglages du tracker"); process.exit(1); }
  console.log("🎉 CHECKUP VERT — réglages du tracker");
  process.exit(0);
})();
