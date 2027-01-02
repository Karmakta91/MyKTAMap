#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-reglages-onglets.js — checkup (Playwright, pas un hook pré-commit) : ⚙️ Configuration et ⚙️ Réglages à onglets
// =====================================================================
// Relevé fictif, Chromium et WebKit. Deux parties par moteur :
//   • parcours (fr, sombre) : chaque réglage présent UNE fois et sous le bon onglet (tables ACCUEIL et PLAN : un réglage
//     ajouté s'y déclare), clavier (flèches, Origine, Fin), dernier onglet gardé sans rien écrire au stockage, liens qui
//     arrivent sur leur onglet (batterie, recherche GPS), sous-fenêtres et clics sur la carte qui rendent le même
//     onglet, Échap et croix, « Valeurs par défaut » avec sa confirmation, bloc d'une extension visible partout,
//     changement de langue en place ;
//   • tailles : 360, 390, 844 × 390, 744, 1024, 1366 px, thèmes sombre et clair, fr / en / es : barre en bas ou en
//     colonne, fenêtre qui ne bouge pas d'un onglet à l'autre, noms entiers, cibles de 44 px, rien de coupé, tout
//     atteignable au défilement.
// Usage : node scripts/smoke/checkup-reglages-onglets.js (SMOKE_PORT pour une autre copie ; KTA_PARTIE=parcours|tailles ;
// KTA_CAPTURES=<dossier> : une image par fenêtre, taille et onglet). Code : js/ktaOnglets.js · doc : ui.md.
// =====================================================================
"use strict";

const path = require("path");
const nav = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const PARTIE = process.env.KTA_PARTIE || "";
const CAPTURES = process.env.KTA_CAPTURES || "";
const LS = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};
const TAILLES = [[360, 740], [390, 844], [844, 390], [744, 1133], [1024, 768], [1366, 768]];

// Onglet → ce qui s'y règle (champs et boutons). Découpage décidé par le produit.
const ACCUEIL = {
  affichage: ["loaderAppLang", "loaderThemeLightCb", "loaderWakeLockCb", "loaderAideCtxCb", "loaderNotifsSel",
    "loaderPanneauxAncres", "loaderFichePeCb"],
  carte: ["loaderScaledMarkers", "loaderEpaisseurTraits", "loaderZoomBoutons", "loaderRotationBloqueeCb",
    "loaderSnapDraw", "loaderSnapDrawPx"],
  options: ["loaderReplayCb", "loaderHeatmapCb", "loaderBatterieCb", "loaderVibrationCb", "loaderJournalCb",
    "loaderMemoriserCb", "loaderSkipServerPlansCb"],
  privee: ["loaderIncognitoBtn", "loaderPinEnableBtn", "loaderNetLogBtn", "loaderNetDocBtn", "loaderOsmOptInCb",
    "loaderSousSolCb"],
  systeme: ["kta-devmode-toggle", "loaderMemInspectorBtn", "loaderDepannageBtn"]
};
const PLAN = {
  plan: ["cfg_scale", "kta-cfg-calib-echelle", "cfg_north_offset_input", "cfg_north_picker_btn", "cfg_north_reset_btn",
    "cfg_georef_open", "cfg_reperes_open", "cfg_niveaux_open"],
  tracker: ["cfg_startX", "cfg_startY", "cfg_start_search", "cfg_start_click", "cfg_tracker_reglages"],
  affichage: ["cfg_fond_plan", "cfg_show_intersections", "cfg_perf_tousNiveaux", "cfg_wake_lock", "cfg_voice", "cfg_v3d_pave",
    "cfg_presentation_btn"],
  options: ["cfg_replay", "cfg_heatmap", "cfg_batterie", "cfg_vibration", "cfg_incognito_btn", "cfg_globaux_home"],
  systeme: ["cfg_perf_ultra", "cfg_perf_decim", "cfg_perf_animOff", "cfg_perf_noIntersect", "cfg_perf_noTooltips",
    "cfg_perf_slowSave", "cfg_perf_mobileZoomLimit", "cfg_perf_allegerRotation",
    "kta-cfg-reset"]
};
const FENETRES = [["accueil", "#loaderConfigModal", ACCUEIL], ["plan", "#kta-cfg-modal", PLAN]];

const problemes = [];
let moteur = "";
function pb(msg) { problemes.push(moteur + " · " + msg); console.log("  ❌ " + msg); }
function verifier(c, msg, detail) {
  if (c) console.log("  ✅ " + msg);
  else pb(msg + (detail !== undefined ? " " + JSON.stringify(detail).slice(0, 700) : ""));
}

// ── Ouverture ──────────
async function ouvrirPage(b, langue, theme, taille, erreurs) {
  const ctx = await b.newContext({ viewport: { width: taille[0], height: taille[1] }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.on("pageerror", function (e) { erreurs.push(e.message); });
  p.on("console", function (m) { if (/Clé manquante/.test(m.text())) erreurs.push(m.text()); });
  await p.addInitScript(function (a) {
    // Première page seulement : un rechargement du parcours garde ce que l'app a écrit.
    if (sessionStorage.getItem("kta_pret")) return;
    sessionStorage.setItem("kta_pret", "1");
    for (const k in a.ls) localStorage.setItem(k, a.ls[k]);
    localStorage.setItem("myktamap_app_lang", a.langue);
    localStorage.setItem("myktamap_theme_v1", a.theme);
    localStorage.setItem("myktamap_cfg_groupes_v1", "{}");
    localStorage.setItem("myktamap_home_cfg_groupes_v1", "{}");
  }, { ls: LS, langue: langue, theme: theme });
  await p.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await accueilPret(p);
  return { ctx: ctx, p: p };
}
async function accueilPret(p) {
  await attendre(p, function () {
    return !!window.PlanRegistry && window.PlanRegistry.getAll().length > 0 && typeof window._ouvrirLoaderConfig === "function" &&
      !document.getElementById("splashOverlay") && !!document.getElementById("kta-devmode-toggle");
  }, 30000);
  await p.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
}
async function ouvrirPlan(p) {
  await p.evaluate(function () {
    window._fermerLoaderConfig();
    const x = window.PlanRegistry.getAll().find(function (q) { return /fictif/i.test(q.name || ""); });
    window.__pret = false;
    Promise.resolve(window.chargerPlanDuRegistre(x.id)).then(function () { window.__pret = true; });
  });
  await attendre(p, function () {
    return window.__pret && !!window.map && !!window.PLAN_CONFIG && !document.getElementById("kta-rideau-boot");
  }, 60000);
  await p.waitForTimeout(600);
  await p.evaluate(function () {
    const m = document.getElementById("kta-session-modal"); if (m) m.remove();
    window.APP_CONFIG.multiLevel = true;   // « Afficher tous les niveaux au lancement » n'existe qu'à plusieurs niveaux
  });
}
const actif = function (p, sel) {
  return p.evaluate(function (s) {
    const m = document.querySelector(s);
    if (!m || getComputedStyle(m).display === "none") return null;
    const o = m.querySelectorAll('.kta-onglet[aria-selected="true"]');
    const v = Array.from(m.querySelectorAll("[data-onglet-panneau]")).filter(function (x) { return x.getClientRects().length; });
    return o.length === 1 && v.length === 1 && o[0].dataset.onglet === v[0].dataset.ongletPanneau ? o[0].dataset.onglet : "incohérent";
  }, sel);
};
const onglet = function (p, sel, id) { return p.click(sel + ' .kta-onglet[data-onglet="' + id + '"]'); };

// ── Inventaire : chaque réglage une fois, sous son onglet, et rien d'inconnu ──────────
async function inventaire(p, nom, sel, table) {
  const r = await p.evaluate(function (a) {
    const m = document.querySelector(a.sel), connus = [], mal = [];
    Object.keys(a.table).forEach(function (o) {
      a.table[o].forEach(function (id) {
        connus.push(id);
        const l = document.querySelectorAll('[id="' + id + '"]');
        const pan = l.length === 1 && l[0].closest("[data-onglet-panneau]");
        if (l.length !== 1 || !m.contains(l[0]) || !pan || pan.dataset.ongletPanneau !== o) mal.push(id + " ×" + l.length);
      });
    });
    const inconnus = Array.from(m.querySelectorAll(".kta-readme-modal-corps :is(input, select, button, textarea)"))
      .filter(function (e) { return connus.indexOf(e.id) < 0 && !e.closest("#loaderAddonsListe, .kta-ext-compte"); })
      .map(function (e) { return e.id || e.outerHTML.slice(0, 80); });
    const roles = Array.from(m.querySelectorAll("[role=tab]")).every(function (t) {
      const q = document.getElementById(t.getAttribute("aria-controls"));
      return q && q.getAttribute("role") === "tabpanel" && q.getAttribute("aria-labelledby") === t.id;
    });
    const liste = m.querySelector("[role=tablist]");
    return { mal: mal, inconnus: inconnus, roles: roles, n: connus.length,
      onglets: Array.from(m.querySelectorAll(".kta-onglet")).map(function (t) { return t.dataset.onglet; }).join(" "),
      nomListe: !!document.getElementById(liste.getAttribute("aria-labelledby")),
      imbriques: m.querySelectorAll("[data-onglet-panneau] [data-onglet-panneau]").length };
  }, { sel: sel, table: table });
  verifier(r.mal.length === 0, nom + " : " + r.n + " réglages présents une fois, chacun sous son onglet", r.mal);
  verifier(r.inconnus.length === 0, nom + " : aucun réglage hors des tables du checkup", r.inconnus);
  verifier(r.onglets === Object.keys(table).join(" ") && r.imbriques === 0, nom + " : cinq onglets dans l'ordre, panneaux non imbriqués", r);
  verifier(r.roles && r.nomListe, nom + " : tablist, tab, tabpanel reliés et nommés");
}

// ── Parcours ──────────
async function clavier(p, nom, sel, ids) {
  await p.focus(sel + ' .kta-onglet[aria-selected="true"]');
  const suite = [];
  for (const t of ["Home", "ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "ArrowUp", "ArrowRight", "End"]) {
    await p.keyboard.press(t);
    suite.push(await p.evaluate(function () { return document.activeElement.dataset.onglet + ":" + document.activeElement.tabIndex; }));
  }
  const v = function (i) { return ids[i] + ":0"; };
  verifier(suite.join() === [v(0), v(1), v(2), v(1), v(0), v(4), v(0), v(4)].join() && await actif(p, sel) === ids[4],
    nom + " : flèches, Origine, Fin, tour complet, un seul onglet au Tab", suite);
  const anneau = await p.evaluate(function () {
    const s = getComputedStyle(document.activeElement);
    return s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2;
  });
  verifier(anneau, nom + " : focus visible au clavier");
}

async function parcours(b, erreurs) {
  const { ctx, p } = await ouvrirPage(b, "fr", "dark", [390, 844], erreurs);
  const H = "#loaderConfigModal", C = "#kta-cfg-modal";
  verifier(await p.evaluate(function () {
    return localStorage.getItem("myktamap_cfg_groupes_v1") === null && localStorage.getItem("myktamap_home_cfg_groupes_v1") === null;
  }), "mémoire des anciennes rubriques retirée du stockage");

  console.log(" Accueil");
  await p.click("#loaderConfigBtn");
  verifier(await actif(p, H) === "affichage", "premier affichage : premier onglet");
  await inventaire(p, "accueil", H, ACCUEIL);
  await clavier(p, "accueil", H, Object.keys(ACCUEIL));
  const cles = function () { return p.evaluate(function () { return Object.keys(localStorage).sort().join(); }); };
  const avant = await cles();
  await onglet(p, H, "options");
  await p.click("#loaderConfigClose");
  verifier(await actif(p, H) === null, "la croix ferme");
  await p.click("#loaderConfigBtn");
  verifier(await actif(p, H) === "options" && await cles() === avant, "dernier onglet gardé, rien d'écrit au stockage");
  await p.keyboard.press("Escape");
  verifier(await actif(p, H) === null, "Échap ferme");
  await p.evaluate(function () { window._ouvrirLoaderConfig("systeme"); });
  verifier(await actif(p, H) === "systeme", "ouverture sur un onglet demandé");

  // Sous-fenêtres : on revient au même onglet.
  await p.click("#loaderDepannageBtn");
  await p.waitForSelector("#kta-depannage-modal");
  await p.keyboard.press("Escape");
  verifier(await actif(p, H) === "systeme" && !(await p.$("#kta-depannage-modal")), "Dépannage : Échap rend l'onglet Système");
  await onglet(p, H, "privee");
  for (const x of [["#loaderNetLogBtn", "#loaderNetLogClose", "#loaderNetLogModal"], ["#loaderNetDocBtn", "#loaderNetDocClose", "#loaderNetDocModal"]]) {
    await p.click(x[0]);
    const vu = await p.isVisible(x[2]);
    await p.click(x[1]);
    verifier(vu && !(await p.isVisible(x[2])) && await actif(p, H) === "privee", x[2] + " : ouverte puis fermée, onglet Vie privée");
  }
  await p.click("#loaderPinEnableBtn");
  await p.waitForSelector("#ktaPinPromptCancel");
  await p.click("#ktaPinPromptCancel");
  verifier(await actif(p, H) === "privee", "code d'accès annulé : onglet Vie privée");

  // Réglage vivant, langue changée en place.
  await onglet(p, H, "carte");
  await p.click("#loaderSnapDraw");
  verifier(await p.evaluate(function () {
    return window.APP_CONFIG.snapDraw === true && JSON.parse(localStorage.getItem("app_user_prefs")).snapDraw === true;
  }), "un réglage déplacé s'enregistre toujours");
  await p.click("#loaderSnapDraw");
  await onglet(p, H, "affichage");
  await p.evaluate(function () {
    return window.I18n.setLang("en").then(function () { window._applyI18nDom ? window._applyI18nDom(document) : 0; });
  });
  await p.waitForTimeout(300);
  await p.selectOption("#loaderAppLang", "es");
  await attendre(p, function () { return /Vida|Privacidad/.test(document.querySelector("#loaderConfigModal .kta-onglets").textContent); }, 5000)
    .then(function () { verifier(true, "langue changée en place : onglets retraduits"); }, function () { verifier(false, "langue changée en place : onglets retraduits"); });
  await p.evaluate(function () { const o = document.querySelector(".kta-modal-overlay"); if (o) o.remove(); });
  await p.selectOption("#loaderAppLang", "fr");
  await attendre(p, function () { return /Vie privée/.test(document.querySelector("#loaderConfigModal .kta-onglets").textContent); }, 5000);
  await p.evaluate(function () { const o = document.querySelector(".kta-modal-overlay"); if (o) o.remove(); });

  // Bloc d'une extension (prise actionsCompte, lieu « config ») : sous tous les onglets.
  await p.evaluate(function () {
    window._fermerLoaderConfig();
    window.KtaExtensions.register({ nom: "essai", apiVersion: 1,
      actionsCompte: function (lieu) { return lieu === "config" ? [{ libelle: "Action d'essai", action: function () {} }] : []; } });
    window._ouvrirLoaderConfig();
  });
  const ext = [];
  for (const o of Object.keys(ACCUEIL)) {
    await onglet(p, H, o);
    ext.push(await p.isVisible(H + " .kta-ext-compte-btn"));
  }
  verifier(ext.every(Boolean), "bloc d'une extension visible sous les cinq onglets", ext);

  console.log(" Plan");
  await ouvrirPlan(p);
  await p.evaluate(function () { window.afficherConfig(); });
  verifier(await actif(p, C) === "plan", "premier affichage : premier onglet (mémoire à part de l'accueil)");
  await inventaire(p, "plan", C, PLAN);
  await clavier(p, "plan", C, Object.keys(PLAN));
  const badges = await p.evaluate(function () {
    const m = document.getElementById("kta-cfg-modal");
    const de = function (id) { const s = document.getElementById(id).closest(".kta-aide-section"); return !!s.querySelector(".kta-cfg-scope"); };
    return ["cfg_scale", "cfg_georef_open", "cfg_niveaux_open", "cfg_startX", "cfg_fond_plan", "cfg_replay", "cfg_globaux_home", "cfg_perf_ultra"]
      .filter(function (id) { return !de(id); }).concat(m.querySelectorAll(".kta-aide-section-titre:not(.kta-cfg-titre-portee)").length ? ["titre sans portée"] : []);
  });
  verifier(badges.length === 0, "chaque bloc dit sa portée", badges);
  await p.evaluate(function () { window.afficherConfig(); });
  verifier(await actif(p, C) === null, "le bouton ⚙️ referme la fenêtre ouverte");
  await p.evaluate(function () { window.afficherConfig(); });
  verifier(await actif(p, C) === "systeme", "dernier onglet gardé");
  await p.click("#cfg_perf_ultra");
  await p.waitForTimeout(200);
  verifier(await actif(p, C) === "systeme" && await p.isChecked("#cfg_perf_ultra"), "ULTRA : fenêtre refaite, toujours sur Système");
  await p.click("#cfg_perf_ultra");
  await p.waitForTimeout(200);
  await p.click("#kta-cfg-reset");
  const conf = await p.evaluate(function () {
    const m = Array.from(document.querySelectorAll("[aria-modal='true'], .kta-modal-overlay, .kta-readme-modal-overlay"))
      .filter(function (x) { return x.id !== "kta-cfg-modal" && x.getClientRects().length; }).pop();
    return m ? m.textContent : "";
  });
  await p.keyboard.press("Escape");
  await p.waitForTimeout(200);
  verifier(conf.length > 40 && await actif(p, C) === "systeme", "« Valeurs par défaut » demande confirmation ; annulé : toujours sur Système", conf.slice(0, 90));
  const fin = await p.evaluate(function () {
    const s = document.querySelectorAll('#kta-cfg-modal [data-onglet-panneau="systeme"] button');
    return s[s.length - 1].id;
  });
  verifier(fin === "kta-cfg-reset", "« Valeurs par défaut » en bas de Système");

  // Liens vers un réglage : bon onglet.
  await p.evaluate(function () { window.afficherConfig("tracker"); });
  verifier(await actif(p, C) === "tracker", "fenêtre ouverte : un lien mène à son onglet sans la fermer");

  // Clics sur la carte et sous-fenêtres : même onglet au retour.
  await p.click("#cfg_start_click");
  verifier(await actif(p, C) === null, "départ par clic sur la carte : fenêtre masquée");
  await p.evaluate(function () { window.map.fire("click", { latlng: window.convertCoord(321, 222) ? window.L.latLng(window.convertCoord(321, 222)) : null }); });
  verifier(await actif(p, C) === "tracker" && await p.inputValue("#cfg_startX") === "321", "… puis rendue sur Tracker, position posée");
  await p.click("#cfg_start_click");
  await p.click("#cfg_start_click_cancel");
  verifier(await actif(p, C) === "tracker", "… annulé : Tracker");
  await onglet(p, C, "plan");
  await p.click("#cfg_north_picker_btn");
  const masquee = await actif(p, C) === null;
  await p.click("#kta-np-cancel");
  await p.waitForTimeout(200);
  verifier(masquee && await actif(p, C) === "plan", "Nord en deux clics : fenêtre masquée, annulé → onglet Plan");
  await p.click("#cfg_georef_open");
  const geo = await p.isVisible("#kta-cfg-georef-modal .kta-readme-modal-boite");
  await p.keyboard.press("Escape");
  verifier(geo && !(await p.$("#kta-cfg-georef-modal")) && await actif(p, C) === "plan", "géoréférencement : Échap ferme la sous-fenêtre seule, onglet Plan");
  for (const x of [["#cfg_niveaux_open", "#kta-prof-modal"], ["#kta-cfg-calib-echelle", "#kta-calib-modal"]]) {
    await p.click(x[0]);
    await p.waitForSelector(x[1]);
    await p.click(x[1] + " .kta-panneau-close");
    verifier(await actif(p, C) === "plan", x[1] + " : fermée, onglet Plan");
  }
  await p.keyboard.press("Escape");
  verifier(await actif(p, C) === null, "Échap ferme les Réglages du plan");
  // Recherche d'un point GPS sur un plan non calé → Réglages, onglet du géoréférencement.
  await p.evaluate(function () { window.afficherConfig("options"); window.afficherConfig(); });
  const gps = await p.evaluate(async function () {
    const ouvrir = window.ouvrirRecherchePoints || (window.SearchPoints && window.SearchPoints.ouvrir) || window.ouvrirRecherche;
    if (typeof ouvrir !== "function") return "ouverture introuvable";
    ouvrir();
    await new Promise(function (r) { setTimeout(r, 500); });
    const i = document.querySelector("#kta-search-modal input");
    i.value = "0.001, 0.002"; i.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise(function (r) { setTimeout(r, 800); });
    const b = document.getElementById("kta-search-gps-go-config");
    if (!b) return "carte GPS absente";
    b.click();
    return "";
  });
  verifier(gps === "" && await actif(p, C) === "plan", "recherche GPS sans calage : lien vers l'onglet Plan", gps);
  await onglet(p, C, "options");
  await p.click("#cfg_globaux_home");
  await p.waitForTimeout(300);
  await p.evaluate(function () { const b2 = document.getElementById("popupChargerPlan"); if (b2) b2.click(); });   // travail en cours : choix
  await attendre(p, function () { return getComputedStyle(document.getElementById("planLoaderOverlay")).display !== "none"; }, 8000);
  verifier(!(await p.$(C)), "« Aller à l'accueil » : accueil montré, Réglages fermés");

  await p.reload({ waitUntil: "domcontentloaded" });
  await accueilPret(p);
  await p.click("#loaderConfigBtn");
  verifier(await actif(p, H) === "affichage", "app rechargée : premier onglet");
  await ctx.close();
}

// Alerte de batterie : Chromium et WebKit n'ont pas la même API, elle est simulée avant le chargement.
async function batterie(b, erreurs) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  p.on("pageerror", function (e) { erreurs.push(e.message); });
  await p.addInitScript(function (ls) {
    for (const k in ls) localStorage.setItem(k, ls[k]);
    localStorage.setItem("myktamap_app_lang", "fr");
    localStorage.setItem("myktamap_optionnels_migres_v1", "1");   // sinon l'option est éteinte une fois au démarrage
    localStorage.setItem("app_user_prefs", JSON.stringify({ batterieEnabled: true }));
    const bat = { level: 0.04, charging: false, addEventListener: function () {} };
    Object.defineProperty(navigator, "getBattery", { configurable: true, value: function () { return Promise.resolve(bat); } });
  }, LS);
  await p.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await accueilPret(p);
  const vue = await attendre(p, function () { return !!document.getElementById("kta-bat-perf"); }, 15000).catch(function () { return false; });
  if (vue) await p.evaluate(function () { document.getElementById("kta-bat-perf").click(); });
  verifier(vue && (await actif(p, "#kta-cfg-modal") === "systeme" || await actif(p, "#loaderConfigModal") === "systeme"),
    "alerte de batterie : lien vers l'onglet Système");
  await ctx.close();
}

// ── Tailles ──────────
// Mesure d'un onglet ouvert : boîte, barre, noms entiers, débords, bas atteignable.
function mesurer(a) {
  const m = document.querySelector(a.sel), boite = m.querySelector(".kta-onglets-boite"), corps = boite.querySelector(".kta-readme-modal-corps");
  const R = function (e) { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, d: r.right, b: r.bottom }; };
  const B = R(boite), L = R(boite.querySelector(".kta-onglets")), K = R(corps), X = R(boite.querySelector(".kta-panneau-close"));
  const o = Array.from(boite.querySelectorAll(".kta-onglet")), mal = [];
  if (B.x < 0 || B.y < 0 || B.d > innerWidth || B.b > innerHeight) mal.push("boîte hors écran");
  if (X.d > B.d || X.d < B.d - 40) mal.push("croix hors du coin");
  if (corps.scrollWidth > corps.clientWidth + 1) mal.push("défilement horizontal du corps");
  o.forEach(function (t) {
    const r = R(t), n = R(t.querySelector("span"));
    if (r.w < 44 || r.h < 44) mal.push("cible " + t.textContent + " " + Math.round(r.w) + "×" + Math.round(r.h));
    if (n.x < r.x - 0.5 || n.d > r.d + 0.5 || n.y < r.y || n.b > r.b || n.h > 20) mal.push("nom coupé ou sur deux lignes : " + t.textContent);
    if (r.x < L.x - 0.5 || r.d > L.d + 0.5 || r.y < L.y - 0.5 || r.b > L.b + 0.5) mal.push("onglet hors de la barre : " + t.textContent);
  });
  const pan = boite.querySelector('[data-onglet-panneau="' + a.onglet + '"]');
  pan.querySelectorAll("*").forEach(function (e) {
    const r = e.getBoundingClientRect();
    if (r.width && !e.closest("svg") && (r.right > K.d + 0.5 || r.left < K.x - 0.5)) mal.push("dépasse : " + (e.id || e.className || e.tagName));
  });
  pan.querySelectorAll("button, select, label, .kta-aide-section-titre").forEach(function (e) {
    if (e.getClientRects().length && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline") mal.push("texte coupé : " + (e.id || e.textContent.trim().slice(0, 40)));
  });
  a.ids.forEach(function (id) {
    const e = document.getElementById(id);
    if (!e.getClientRects().length) { mal.push("invisible : " + id); return; }
    e.scrollIntoView({ block: "center" });
    const r = e.getBoundingClientRect(), v = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 20));
    if (r.top < K.y - 1 || r.bottom > K.b + 1 || !v || !(e === v || e.contains(v) || v.contains(e))) mal.push("hors d'atteinte : " + id);
  });
  corps.scrollTop = 0;
  const bas = L.y >= K.b - 1, gauche = L.d <= K.x + 1;
  return { mal: mal.slice(0, 12), forme: [B, L, X].map(function (r) { return [r.x, r.y, r.w, r.h].map(Math.round).join(","); }).join(" | "),
    place: bas ? "bas" : gauche ? "gauche" : "?", orientation: boite.querySelector(".kta-onglets").getAttribute("aria-orientation"), corps: Math.round(K.h) };
}

async function tailles(b, erreurs) {
  for (const langue of ["fr", "en", "es"]) {
    for (const theme of ["dark", "light"]) {
      const { ctx, p } = await ouvrirPage(b, langue, theme, TAILLES[0], erreurs);
      const clair = await p.evaluate(function () { return document.documentElement.classList.contains("kta-theme-light"); });
      if (clair !== (theme === "light")) pb("thème " + theme + " non appliqué");
      for (const [nom, sel, table] of FENETRES) {
        if (nom === "plan") await ouvrirPlan(p);
        await p.evaluate(function (n) { if (n === "plan") window.afficherConfig(); else window._ouvrirLoaderConfig(); }, nom);
        for (const t of TAILLES) {
          await p.setViewportSize({ width: t[0], height: t[1] });
          await p.waitForTimeout(150);
          const formes = new Set(), mal = [];
          let hauteur = 0;
          for (const o of Object.keys(table)) {
            await onglet(p, sel, o);
            const r = await p.evaluate(mesurer, { sel: sel, onglet: o, ids: table[o] });
            formes.add(r.forme); hauteur = r.corps;
            r.mal.forEach(function (x) { mal.push(o + " : " + x); });
            const attendu = t[0] <= 600 ? "bas" : "gauche";
            if (r.place !== attendu || r.orientation !== (attendu === "bas" ? "horizontal" : "vertical")) mal.push("onglets : " + r.place + " " + r.orientation);
            if (CAPTURES && moteur === "chromium") {
              await p.screenshot({ path: path.join(CAPTURES, [nom, langue, theme, t[0], o].join("-") + ".png") });
            }
          }
          if (formes.size !== 1) mal.push("la fenêtre bouge d'un onglet à l'autre : " + Array.from(formes).join(" ≠ "));
          verifier(mal.length === 0, [nom, langue, theme, t.join("×")].join(" ") + " (corps " + hauteur + " px)", mal);
        }
        await p.setViewportSize({ width: TAILLES[1][0], height: TAILLES[1][1] });
      }
      await ctx.close();
    }
  }
}

(async function () {
  const erreurs = [];
  try {
    for (const nom of nav.moteurs()) {
      const b = await nav.lancerMoteur(nom);
      if (!b) continue;
      moteur = nom;
      console.log("── " + nom + " ──");
      if (PARTIE !== "tailles") { await parcours(b, erreurs); await batterie(b, erreurs); }
      if (PARTIE !== "parcours") await tailles(b, erreurs);
      await b.close();
    }
    verifier(erreurs.length === 0, "aucune erreur de page, aucune clé de texte manquante", erreurs.slice(0, 4));
  } catch (e) {
    pb("exception du harnais : " + (e && e.stack));
  } finally {
    await nav.fermerTout();
    server.close();
  }
  if (problemes.length) {
    console.log("\n❌ CHECKUP ROUGE — " + problemes.length + " problème(s)\n" + problemes.join("\n"));
    process.exit(1);
  }
  console.log("\n🎉 CHECKUP VERT — réglages à onglets");
  process.exit(0);
})();
