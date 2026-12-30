#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-prefs-stockage-plein.js — checkup (pas un hook) des préférences gardées pour la page quand le
// localStorage est plein (utils.js > ktaStockageLocal.ecrire / lire / retirer), sur le guidage de l'itinéraire
// (itiGuidage.js > getPref / setPref) : la croix et la tuile 🪧 du menu Tracker
// =====================================================================
// Dans l'app réelle, au doigt (iPhone émulé, toucher, maxTouchPoints 5), Chromium puis WebKit, sur le plan listé par
// `data/index.json` (le relevé fictif s'il y est, sinon le plan synthétique de server.js), réseau FICTIF en mémoire
// (galerie est-ouest), tracker en marche et position confirmée, itinéraire par « Y aller ».
//   (a) stockage libre : croix → bandeau caché et toujours caché 2 s après une position, « Jamais » écrit ; tuile →
//       revenu ; aucun toast « mémoire pleine »
//   (b) localStorage rempli jusqu'au QuotaExceededError : croix → bandeau caché et toujours caché 2 s après une
//       position, réglage « Jamais » gardé pour la page ; tuile → rallumé, re-tuile → coupé (même mémoire) ; un seul
//       toast warn « mémoire pleine », texte du dictionnaire ; notifications, épaisseur des traits, add-on, pause,
//       allure et évitements de l'itinéraire, multi-saut, plans du site, mémoriser, aide contextuelle, langue de la
//       doc, calage d'un calque, secteur du volume, Carnet gardés pour la page
//   (d) 🔒 fonds de carte et outil Sous-sol refusés, stockage plein : refusés dans la page, puis encore après un
//       rechargement où le stockage est toujours plein (aucune requête de tuile) ; un accord donné ensuite vaut
//   (c) place libérée : l'écriture suivante arrive au stockage et la mémoire de la page s'efface
//   (e) thème (themeManager.js, qui recharge l'app) : stockage plein avec un journal technique → écrit pour de bon ;
//       sans rien à raccourcir → gardé après le rechargement, mémoire pleine annoncée, puis écrit dès qu'une place se
//       libère et que l'app passe en arrière-plan ; une autre valeur arrivée au stockage gagne sur le relais
//   zéro erreur console / pageerror / clé i18n manquante. PSP_SHOTS=<dossier> : captures.
// Usage : node scripts/smoke/checkup-prefs-stockage-plein.js (SMOKE_PORT, KTA_MOTEURS au choix)
"use strict";

const path = require("path");
const lancerNavigateur = require("./navigateur.js");
const { moteurs, lancerMoteur } = lancerNavigateur;
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};
const PROFIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };

let okN = 0, MOTEUR = "";
const problemes = [];
function verifier(cond, msg, detail) {
  const m = "[" + MOTEUR + "] " + msg;
  if (cond) { okN++; console.log("  ✅ " + m); return; }
  problemes.push(m);
  console.log("  ❌ " + m + (detail === undefined ? "" : " — " + JSON.stringify(detail)));
}

async function ouvrirPage(nav) {
  const ctx = await nav.newContext(Object.assign({ serviceWorkers: "block" }, PROFIL));
  const page = await ctx.newPage();
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* stockage refusé */ } }
    try { Object.defineProperty(navigator, "maxTouchPoints", { get: function () { return 5; } }); } catch (e) { /* */ }
  }, LS_PREGATES);
  page.on("console", function (m) {
    const t = m.text();
    if (m.type() === "error" && !/version\.json|ping\.html|live-config|favicon|Licence-pro|404/i.test(t)) {
      problemes.push(MOTEUR + " console : " + t); console.log("  ❌ console : " + t);
    }
    if (/\[I18n\] Clé manquante/.test(t)) { problemes.push(MOTEUR + " i18n : " + t); console.log("  ❌ i18n : " + t); }
  });
  page.on("pageerror", function (e) {
    problemes.push(MOTEUR + " pageerror : " + e.message); console.log("  ❌ pageerror : " + e.message);
  });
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
    if (window.getTrackingActif()) window.stopTracking();
    const C = window.APP_CONFIG, sc = C.scale;
    const ox = window.PLAN_CONFIG.plan.imageWidth / 2 / sc, oz = window.PLAN_CONFIG.plan.imageHeight / 2 / sc;
    const P = function (x, z) { return { x: (ox + x) * sc, y: (oz + z) * sc }; };
    const vide = function () { return []; };
    window.getAllEmbeddedRoads = window.getAllEmbeddedZones = window.getAllEmbeddedPoints = vide;
    window.getAllEmbeddedStructures = vide;
    window._ktaDataPolygons = []; window._ktaDataStructurePolygons = [];
    C.multiLevel = false; C.smartNav = true;   // smartNav : pas d'astuce « navigation intelligente » en toast
    try { localStorage.removeItem("myktamap_guidage_v1"); } catch (err) { /* « Auto » par défaut */ }
    window.setStructures([]); window.setZones([]); window.setEditorPoints([]);
    window.setRoads([{ uid: "rd_psp_a", type: "principal", points: [P(-120, 0), P(-60, 0), P(0, 0), P(60, 0), P(120, 0)] }]);
    const S = window.__psp = { P: P, toasts: [] };
    const avant = window.OOMGuard.showToast;
    window.OOMGuard.showToast = function (msg, type) {
      S.toasts.push({ msg: String(msg), type: type }); return avant.apply(this, arguments);
    };
    S.pleins = function () {
      const t = window.I18n.t("stockage.plein.toast");
      const dom = Array.prototype.some.call(document.querySelectorAll(".kta-toast"), function (x) {
        return x.textContent.indexOf(t.slice(0, 30)) >= 0;
      });
      const l = S.toasts.filter(function (x) { return x.msg === t; });
      return { n: l.length, types: l.map(function (x) { return x.type; }), dom: dom, brut: /stockage\.plein/.test(t) };
    };
    S.etat = function () {
      const b = document.getElementById("kta-guid-bandeau");
      let brut = null;
      try { brut = localStorage.getItem("myktamap_guidage_v1"); } catch (e) { brut = "?"; }
      return { bandeau: !!b && b.isConnected && b.style.display !== "none" && b.getClientRects().length > 0,
        pref: window.ItiGuidage.getPref(), stocke: brut };
    };
    // Une position du tracker au départ : c'est ce qui repeint le bandeau (itiGuidage.js > onPosition).
    S.position = function () { const t = P(-100, 0); window.ItiGuidage.onPosition({ x: t.x, y: t.y }); };
  });
  return page;
}

async function taper(page, sel) {
  const l = page.locator(sel).first();
  await l.scrollIntoViewIfNeeded().catch(function () {});
  const q = await l.boundingBox();
  if (!q) return false;
  await page.touchscreen.tap(q.x + q.width / 2, q.y + q.height / 2);
  return true;
}

async function itineraire(page) {
  await page.evaluate(function () {
    const S = window.__psp, P = S.P;
    if (!window.getTrackingActif()) window.startTracking();
    const t = P(-100, 0);
    window.recalerTrackerSurPoint(t.x, t.y, undefined, { sansReplan: true });
    const a = P(100, 0);
    window.itineraireYAller(a.x, a.y, "Arrivée fictive");
  });
  await attendre(page, function () { return window.__psp.etat().bandeau; }, 15000).catch(function () {});
  await page.waitForTimeout(800);
}

// Croix du bandeau au toucher, puis une position et 2 s : le bandeau ne doit pas revenir.
async function croix(page) {
  const vuAvant = (await page.evaluate(function () { return window.__psp.etat(); })).bandeau;
  await taper(page, "#kta-guid-bandeau .kta-guid-fermer");
  await page.waitForTimeout(300);
  const tout = await page.evaluate(function () { return window.__psp.etat(); });
  await page.evaluate(function () { window.__psp.position(); });
  await page.waitForTimeout(2000);
  const apres = await page.evaluate(function () { window.__psp.position(); return window.__psp.etat(); });
  return { avant: vuAvant, tout: tout, apres: apres };
}

// Tuile Guidage du menu Tracker au toucher ; menu refermé, une position et 2 s.
async function tuile(page) {
  await page.evaluate(function () { window.ouvrirMenuTracker(); });
  await page.waitForSelector(".kta-tracker-modal-overlay", { timeout: 5000 });
  const lib = await page.evaluate(function () { return window.I18n.t("ui.subaction.guidage"); });
  const t = page.locator(".kta-tracker-modal-tile", { hasText: lib }).first();
  await t.scrollIntoViewIfNeeded();
  const q = await t.boundingBox();
  await page.touchscreen.tap(q.x + q.width / 2, q.y + q.height / 2);
  await page.waitForTimeout(200);
  await page.evaluate(function () {
    if (typeof window._fermerTrackerModal === "function") window._fermerTrackerModal();
    window.__psp.position();
  });
  await page.waitForTimeout(2000);
  return page.evaluate(function () { window.__psp.position(); return window.__psp.etat(); });
}

// Remplissage jusqu'au refus (repris de checkup-vue3d-vue-retenue.js > remplir) : blocs de plus en plus petits,
// clés d'un caractère, dernière clé allongée (WebKit refuse une clé nouvelle avant la limite).
function remplir(page) {
  return page.evaluate(function () {
    // 🩸 Journal de débogage figé (debug.js réécrit kta_debug_logs à chaque log, 300 lignes tournantes) : en
    // raccourcissant, il libère quelques octets et l'écriture suivante passerait au hasard.
    if (!window.__ecrireVrai) {
      const vrai = window.__ecrireVrai = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (k === "kta_debug_logs" && window.__remplissage && window.__remplissage.length) {
          throw new DOMException("journal figé par le checkup", "QuotaExceededError");
        }
        return vrai.call(this, k, v);
      };
    }
    const cles = window.__remplissage || (window.__remplissage = []);
    let taille = 512 * 1024, erreur = null;
    while (taille >= 1) {
      const k = "kta_test_remplir_" + cles.length;
      try { localStorage.setItem(k, "x".repeat(taille)); cles.push(k); } catch (e) {
        erreur = e.name; taille = Math.floor(taille / 2);
      }
    }
    for (let c = 0; c < 4000; c++) {
      const k = String.fromCharCode(0x4e00 + c);
      if (localStorage.getItem(k) !== null) continue;
      try { localStorage.setItem(k, ""); cles.push(k); } catch (e) { break; }
    }
    const der = cles.filter(function (k) { return /^kta_test_remplir_/.test(k); }).pop();
    for (let ajout = 4096; der && ajout >= 1;) {
      try { localStorage.setItem(der, localStorage.getItem(der) + "x".repeat(ajout)); } catch (e) { ajout = Math.floor(ajout / 2); }
    }
    let refuse = false;
    try { localStorage.setItem("myktamap_guidage_v1", "jamais"); localStorage.removeItem("myktamap_guidage_v1"); }
    catch (e) { refuse = true; }
    return { cles: cles.length, erreur: erreur, refuse: refuse };
  });
}

// Préférences posées par leurs vraies commandes (cases, fonctions des fenêtres), clés absentes au départ : le stockage
// plein les refuse toutes. Rend [nom, relu tout de suite comme posé, encore absent du stockage].
function poserPrefs(page) {
  return page.evaluate(function () {
    const absent = function (k) { return localStorage.getItem(k) === null; };
    const caser = function (id, v) {
      const c = document.getElementById(id);
      c.checked = v; c.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const pid = window._currentLoadedPlanId, r = [];
    window.setItiPauseEnabled(false);
    r.push(["pause", window.getItiPauseEnabled() === false, absent("myktamap_iti_pause_enabled")]);
    window.setItiPauseMinutes(45);
    r.push(["minutes de pause", window.getItiPauseMinutes() === 45, absent("myktamap_iti_pause_minutes")]);
    window._setItiSpeedPreset("rapide");
    r.push(["allure", window._getItiSpeedPreset() === "rapide", absent("myktamap_iti_walking_preset")]);
    const ev = window.itineraireGetAvoidPrefs(); ev.tags = ["danger"]; ev.eviterBas = true;
    window.itineraireSetAvoidPrefs(ev);
    const lu = window.itineraireGetAvoidPrefs();
    r.push(["évitements", lu.tags[0] === "danger" && lu.eviterBas === true, true]);
    window.InterPlanRoute.setMultiHopEnabled(true);
    r.push(["multi-saut", window.InterPlanRoute.isMultiHopEnabled() === true, absent("myktamap_ipr_multihop_v1")]);
    caser("loaderSkipServerPlansCb", true);
    r.push(["ne pas charger les plans du site", window._loaderSkipServerPlans() === true, absent("myktamap_skip_server_plans_v1")]);
    caser("loaderSkipServerPlansCb", false);
    caser("loaderMemoriserCb", false);
    r.push(["mémoriser le plan", window.ktaMemoriserPlanActif() === false, absent("myktamap_memoriser_plan")]);
    caser("loaderAideCtxCb", false);
    r.push(["aide contextuelle", window.ktaAideContextuelleActive() === false, absent("myktamap_aide_contextuelle")]);
    window._setReadmeLang("es");
    r.push(["langue de la doc", window._getReadmeLang() === "es", absent("myktamap_readme_lang")]);
    window.ImageLayerCalibration.setSessionCalibration("calque-checkup", { sourceA: { sx: 1, sy: 2 }, fictif: 1 });
    r.push(["calage d'un calque", (window.ImageLayerCalibration.getCalibration("calque-checkup") || {}).fictif === 1, true]);
    window.KtaVolumeExploite.secteurs.poser(pid, null, [{ x: 1, y: 1 }, { x: 90, y: 1 }, { x: 90, y: 90 }]);
    const s1 = window.KtaVolumeExploite.secteurs.lire(pid).niveaux.tout;
    r.push(["secteur du volume", !!s1 && s1[1].x === 90, absent("myktamap_volume_secteur_v1_" + pid)]);
    r.push(["Carnet coupé", window.Journal.setEnabled(false) === false, true]);
    window.Journal.setEnabled(true);
    return r;
  });
}
function consentements(page) {
  return page.evaluate(function () {
    return { osm: window.OsmView.isOptedIn(), sousSol: window.KtaSousSol.autorise(),
      cles: [localStorage.getItem("myktamap_osm_view_opt_in"), localStorage.getItem("myktamap_sous_sol_opt_in_v1")] };
  });
}

async function capture(page, nom) {
  if (!process.env.PSP_SHOTS) return;
  await page.screenshot({ path: path.join(process.env.PSP_SHOTS, MOTEUR + "-" + nom + ".png") });
}

async function sectionLibre(page) {
  await itineraire(page);
  const c = await croix(page);
  verifier(c.avant && !c.tout.bandeau && !c.apres.bandeau && c.apres.pref === "jamais" && c.apres.stocke === "jamais",
    "(a) stockage libre : croix → bandeau caché, toujours caché 2 s après, « Jamais » écrit", c);
  const t = await tuile(page);
  verifier(t.bandeau && t.pref === "auto", "(a) stockage libre : tuile 🪧 → bandeau revenu", t);
  const p = await page.evaluate(function () { return window.__psp.pleins(); });
  verifier(p.n === 0, "(a) stockage libre : aucun toast « mémoire pleine »", p);
}

async function sectionPleine(page) {
  // Valeur courte au stockage d'abord (« auto ») : « jamais » est plus long, c'est lui que le quota refuse.
  await page.evaluate(function () { localStorage.setItem("myktamap_guidage_v1", "auto"); window.ItiGuidage.rafraichir(); });
  await page.waitForTimeout(500);
  const plein = await remplir(page);
  verifier(plein.refuse && /quota/i.test(plein.erreur || ""), "(b) localStorage plein (QuotaExceededError)", plein);
  const c = await croix(page);
  await capture(page, "plein-croix");
  verifier(c.avant && !c.tout.bandeau && !c.apres.bandeau && c.apres.pref === "jamais",
    "(b) stockage plein : croix → bandeau caché, toujours caché 2 s après une position (« Jamais » gardé pour la page)", c);
  const t1 = await tuile(page);
  verifier(t1.bandeau && t1.pref === "auto", "(b) stockage plein : tuile 🪧 → bandeau rallumé", t1);
  const t2 = await tuile(page);
  verifier(!t2.bandeau && t2.pref === "jamais",
    "(b) stockage plein : tuile 🪧 encore → bandeau coupé, toujours coupé 2 s après une position", t2);
  const p = await page.evaluate(async function () {
    await new Promise(function (ok) { setTimeout(ok, 300); });
    return window.__psp.pleins();
  });
  verifier(p.n === 1 && p.types[0] === "warn" && !p.brut,
    "(b) un seul toast warn « mémoire pleine », texte du dictionnaire", p);
  // Les autres préférences passées par la même mémoire : relues aussitôt à la valeur posée (clés nouvelles ou plus
  // longues, refusées par le stockage). Rendues à leur valeur d'avant ensuite.
  const autres = await page.evaluate(function () {
    const O = window.OOMGuard, E = window.KtaEpaisseurTraits, A = window.KtaRegistreAddons;
    const av = { n: O.niveauNotifs(), e: E.facteur() };
    O.setNiveauNotifs("silent");
    E.poser(1.25);
    A.regler("addon-checkup-fictif", false);
    const r = { notifs: O.niveauNotifs(), epaisseur: E.facteur(),
      addon: A.actif({ nom: "addon-checkup-fictif" }), stockeNotifs: localStorage.getItem("myktamap_notifs") };
    O.setNiveauNotifs(av.n); E.poser(av.e);
    return r;
  });
  verifier(autres.notifs === "silent" && autres.epaisseur === 1.25 && autres.addon === false &&
    autres.stockeNotifs !== "silent", "(b) stockage plein : notifications, épaisseur des traits, add-on gardés pour la page",
  autres);
  await page.evaluate(function () { window.KtaRegistreAddons.regler("addon-checkup-fictif", true); });
  const prefs = await poserPrefs(page);
  prefs.forEach(function (x) {
    verifier(x[1] && x[2], "(b) stockage plein : « " + x[0] + " » gardé pour la page", x);
  });
  const p2 = await page.evaluate(function () { return window.__psp.pleins(); });
  verifier(p2.n === 1, "(b) toujours un seul toast « mémoire pleine »", p2);
  // Place libérée : la préférence suivante arrive au stockage, la mémoire de la page s'efface.
  const libre = await page.evaluate(function () {
    window.__remplissage.forEach(function (k) { localStorage.removeItem(k); });
    window.__remplissage = [];
    window.ItiGuidage.setPref("auto");
    const a = localStorage.getItem("myktamap_guidage_v1");
    localStorage.setItem("myktamap_guidage_v1", "jamais");   // écrit par un autre onglet : relu, pas masqué
    const b = window.ItiGuidage.getPref();
    window.ItiGuidage.setPref("auto");
    return { apresLibre: a, autreOnglet: b };
  });
  verifier(libre.apresLibre === "auto" && libre.autreOnglet === "jamais",
    "(c) place libérée : écriture au stockage, plus de valeur de page qui masque le stockage", libre);
}

// 🔒 Refus de contacter un tiers, stockage plein, clés absentes : jamais plus permissif que le choix.
async function sectionConsentements(page) {
  await page.evaluate(function () {
    ["myktamap_osm_view_opt_in", "myktamap_sous_sol_opt_in_v1"].forEach(function (k) { localStorage.removeItem(k); });
  });
  const plein = await remplir(page);
  verifier(plein.refuse, "(d) localStorage plein", plein);
  await page.evaluate(function () {
    window.OsmView.setOptedIn(false);
    window.KtaSousSol.definirAutorise(false);
  });
  const a = await consentements(page);
  verifier(!a.osm && !a.sousSol && a.cles[0] === null && a.cles[1] === null,
    "(d) 🔒 fonds de carte et Sous-sol refusés, stockage plein : refusés dans la page", a);
  const tiers = [];
  page.on("request", function (q) { if (/^https?:\/\/(?!127\.0\.0\.1)/.test(q.url())) tiers.push(q.url().slice(0, 60)); });
  await page.reload({ waitUntil: "domcontentloaded" });
  await attendre(page, function () { return !!window.OsmView && !!window.KtaSousSol && !!window.ktaStockageLocal; }, 20000);
  await page.waitForTimeout(3000);
  const b = await consentements(page);
  verifier(!b.osm && !b.sousSol, "(d) 🔒 page rechargée, stockage encore plein : toujours refusés", b);
  verifier(tiers.length === 0, "(d) 🔒 aucune requête vers un tiers après le rechargement", tiers.slice(0, 3));
  await page.evaluate(function () { window.OsmView.setOptedIn(true); });
  const c = await consentements(page);
  verifier(c.osm === true, "(d) accord donné ensuite : il vaut pour la page", c);
}

// Thème : l'app se recharge après le choix, la mémoire de la page n'y survit pas.
async function sectionTheme(page) {
  const CLE = "myktamap_theme_v1";
  const pret = async function () {
    await attendre(page, function () { return !!window.ThemeManager && !!window.ktaStockageLocal && !!window.OOMGuard; }, 20000);
    await page.waitForTimeout(1500);
  };
  // `lignes` du journal technique, clé du thème absente (le sombre par défaut), stockage rempli autour.
  const preparer = async function (lignes) {
    await page.evaluate(function (ls) {
      if (window.__ecrireVrai) Storage.prototype.setItem = window.__ecrireVrai;
      localStorage.clear(); sessionStorage.clear();
      Object.keys(ls).forEach(function (k) { localStorage.setItem(k, ls[k]); });
    }, LS_PREGATES);
    await page.reload({ waitUntil: "domcontentloaded" });   // repartir en sombre : redemander le thème actif ne fait rien
    await pret();
    await page.evaluate(function (a) {
      localStorage.removeItem("kta_debug_logs");
      const l = [];
      for (let i = 0; i < a.n; i++) l.push("[LOG] ligne fictive " + i + " " + "y".repeat(60));
      if (a.n) localStorage.setItem("kta_debug_logs", JSON.stringify(l));
      window.__remplissage = [];
    }, { n: lignes });
    return remplir(page);
  };
  const choisir = async function (theme) {
    await page.evaluate(function (t) {
      if (window.__ecrireVrai) Storage.prototype.setItem = window.__ecrireVrai;
      setTimeout(function () { window.ThemeManager.setThemeAndReload(t); }, 50);
    }, theme);
    await page.waitForEvent("domcontentloaded");
    await pret();
  };
  const lire = function (p) {
    return (p || page).evaluate(function (k) {
      return { theme: window.ThemeManager.getCurrent(), classe: document.body.classList.contains("kta-theme-light"),
        ls: localStorage.getItem(k), relais: sessionStorage.getItem(k), vu: window.ktaStockagePlein.vu(),
        journal: (JSON.parse(localStorage.getItem("kta_debug_logs") || "[]")).length };
    }, CLE);
  };
  let plein = await preparer(200);
  await choisir("light");
  let r = await lire();
  verifier(plein.refuse && r.theme === "light" && r.classe && r.ls === "light" && r.relais === null && r.journal >= 100,
    "(e) thème, stockage plein, journal technique raccourci : écrit pour de bon", [plein.refuse, r]);

  plein = await preparer(0);
  await choisir("light");
  r = await lire();
  verifier(plein.refuse && r.theme === "light" && r.classe && r.ls === null && r.relais === "light|",
    "(e) thème, rien à raccourcir : gardé après le rechargement", [plein.refuse, r]);
  verifier(r.vu, "(e) « mémoire pleine » signalé après le rechargement", r);
  // Plein à l'octet près dès l'ouverture : le message du démarrage (utils.js > ktaStockageIndispo) remplace le toast.
  const dit = await attendre(page, function () {
    const t = window.I18n.t("stockage.plein.toast").slice(0, 30), d = window.I18n.t("stockage.refuse.message").slice(0, 30);
    const texte = document.documentElement.textContent;
    return texte.indexOf(t) >= 0 || (!!window.ktaStockageIndispo && texte.indexOf(d) >= 0);
  }, 15000).then(function () { return true; }, function () { return false; });
  verifier(dit, "(e) mémoire pleine annoncée à l'écran");
  const fausse = await page.evaluate(function () {
    const x = document.documentElement.textContent;
    return window.KtaSessionStore.mode() === "idb" && (x.indexOf("session.memoire.") >= 0 ||
      x.indexOf(window.I18n.t("session.memoire.pleinTitre").replace(/^\S+ /, "")) >= 0);
  });
  verifier(!fausse, "(e) pas de fausse fenêtre « Mémoire des sessions pleine »");
  await capture(page, "theme-plein");
  // Place libérée, app en arrière-plan : le choix rejoint le stockage.
  r = await page.evaluate(function (k) {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const c = localStorage.key(i);
      if (/^kta_test_remplir_/.test(c)) localStorage.removeItem(c);
    }
    Object.defineProperty(document, "visibilityState", { configurable: true, get: function () { return "hidden"; } });
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.visibilityState;
    return { ls: localStorage.getItem(k), relais: sessionStorage.getItem(k) };
  }, CLE);
  verifier(r.ls === "light" && r.relais === null, "(e) place libérée, app en arrière-plan : écrit pour de bon", r);
  // Relais périmé : une autre valeur est arrivée au stockage depuis (import de profil).
  await page.evaluate(function (k) { sessionStorage.setItem(k, "light|"); localStorage.setItem(k, "dark"); }, CLE);
  await page.reload({ waitUntil: "domcontentloaded" });
  await pret();
  r = await lire();
  verifier(r.theme === "dark" && r.relais === null, "(e) relais périmé : la valeur du stockage gagne", r);
}

(async function main() {
  for (const m of moteurs()) {
    let nav = null;
    MOTEUR = m;
    console.log("\n══ " + m + " (iPhone émulé, au doigt) ══");
    try {
      nav = await lancerMoteur(m);
      if (!nav) { problemes.push(m + " absent : moteur non joué"); continue; }
      const page = await ouvrirPage(nav);
      await sectionLibre(page);
      await sectionPleine(page);
      await sectionConsentements(page);
      await sectionTheme(page);
      await page.context().close();
    } catch (e) {
      problemes.push(m + " : exception : " + (e && e.stack || e));
      console.log("  ❌ exception : " + (e && e.stack || e));
    } finally {
      if (nav) await nav.close();
    }
  }
  console.log("\n" + (problemes.length ? "❌ " + problemes.length + " problème(s)" :
    "✅ préférences, stockage plein : " + okN + " vérifications OK"));
  process.exit(problemes.length ? 1 : 0);
})();
