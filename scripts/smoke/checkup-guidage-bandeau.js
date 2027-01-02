#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-guidage-bandeau.js — checkup (pas un hook) du bandeau unique du guidage (js/itiGuidage.js > heberger,
// montrer ; vue3dOutils.js > _hebergerBandeau) et de l'itinéraire rendu à la fermeture de la vue 3D
// (vue3dOutils.js > _noterItineraire, vue3dApi.js > fermer, _remettreItineraire)
// =====================================================================
// Dans l'app réelle, sur le plan listé par `data/index.json` (le relevé fictif s'il y est), avec un réseau FICTIF
// posé en mémoire (galerie est-ouest, branche vers le nord en son milieu).
//   un seul nœud de bandeau dans le DOM, carte et vue 3D (il passe dans la vue et revient) · croix sur la carte →
//   « Jamais » + toast · croix dans la vue → « Jamais » + même toast, bandeau et chevrons cachés · un seul
//   interrupteur : 🪧 de la vue ↔ tuile Guidage du menu Tracker (ouvert devant la vue), dans les deux sens ; ancienne
//   clé de la vue ignorée et retirée · urgence et survol : bandeau et chevrons montrés même réglé sur « Jamais »,
//   sans croix · fermeture : Oui garde l'itinéraire de la vue,
//   Non remet celui d'avant à l'identique, Non sans itinéraire avant le retire, sans question (tracker arrêté) il
//   est gardé, rien n'a changé = rien à faire · zéro erreur console / pageerror / clé i18n manquante ·
//   au doigt (iPhone, iPad ; Chromium et WebKit), carte et vue 3D : bandeau toujours là 3 s après Y aller, la tuile
//   et 🪧, un toast se pose SOUS le bandeau et le toucher ne coupe rien, comparaison et messages en haut sous lui,
//   Garder / Prendre retirent le panneau, l'autre trajet reste dessiné, bouton allumé (GB_SHOTS=<dossier> : captures).
// Usage : node scripts/smoke/checkup-guidage-bandeau.js (SMOKE_PORT au choix)
"use strict";

const { chromium } = require("playwright");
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

let okN = 0;
const problemes = [];
function verifier(cond, msg, detail) {
  if (cond) { okN++; console.log("  ✅ " + msg); return; }
  problemes.push(msg);
  console.log("  ❌ " + msg + (detail === undefined ? "" : " — " + JSON.stringify(detail)));
}

// `opts` : options du contexte (profil au doigt : viewport, hasTouch, isMobile ; maxTouchPoints forcé à 5 avec
// hasTouch, comme un iPhone ou un iPad).
async function ouvrirPage(nav, opts) {
  const ctx = await nav.newContext(Object.assign({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" },
    opts || {}));
  const page = await ctx.newPage();
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* stockage refusé */ } }
  }, LS_PREGATES);
  if (opts && opts.hasTouch) {
    await page.addInitScript(function () {
      try { Object.defineProperty(navigator, "maxTouchPoints", { get: function () { return 5; } }); } catch (e) { /* */ }
    });
  }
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
  // Réseau fictif (m depuis le centre de l'image) et aides (window.__gb).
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
    C.multiLevel = false; C.smartNav = false;
    try { localStorage.removeItem("myktamap_guidage_v1"); } catch (err) { /* réglage « Auto » par défaut */ }
    window.setStructures([]);
    window.setZones([]);
    window.setEditorPoints([]);
    window.setRoads([
      { uid: "rd_gb_a", type: "principal", points: [P(-120, 0), P(120, 0)] },
      { uid: "rd_gb_b", type: "secondaire", points: [P(0, 0), P(0, -60)] }
    ]);
    const S = window.__gb = { P: P, sc: sc, ox: ox, oz: oz, toasts: [] };
    S.pause = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
    S.iti = function () {
      return (window.getRoads() || []).find(function (x) { return x && x.type === "itinerary"; }) || null;
    };
    S.effacer = function () {
      window.setRoads(window.getRoads().filter(function (r) { return r.type !== "itinerary"; }));
    };
    // Itinéraire A : d'ouest en est, une étape au carrefour (copie exacte : étapes et raccords comparés).
    S.activer = async function (urgence) {
      S.effacer();
      const wps = [Object.assign({ source: "tracker", label: "Départ fictif" }, P(-100, 0)),
        Object.assign({ source: "search", label: "Étape fictive" }, P(-40, 0)),
        Object.assign({ source: "search", label: "Arrivée fictive" }, P(100, 0))];
      const res = await window.Pathfinder.computeRoute(wps, {});
      const road = { type: "itinerary", points: res.path, waypoints: wps, raccords: res.raccords || [],
        carrefours: res.carrefours || [] };
      if (urgence) road.urgence = true;
      window.itineraireActiverRoad(road);
      window.ItiGuidage.rafraichir();
      return S.iti();
    };
    S.json = function (r) { return r ? JSON.stringify(r) : null; };
    S.noeuds = function () {
      return { bandeaux: document.querySelectorAll(".kta-guid-bandeau").length,
        ids: document.querySelectorAll("#kta-guid-bandeau").length,
        places3d: document.querySelectorAll(".kta-v3d-bandeau").length,
        anciens: document.querySelectorAll('[class*="kta-v3d-guid"]').length,
        dansVue: !!document.querySelector("#kta-vue3d #kta-guid-bandeau"),
        dansBody: !!document.querySelector("body > #kta-guid-bandeau") };
    };
    S.bandeau = function () {
      const b = document.getElementById("kta-guid-bandeau"), x = b && b.querySelector(".kta-guid-fermer");
      return { vu: !!b && b.style.display !== "none" && b.getClientRects().length > 0,
        croix: !!x && x.style.display !== "none" && x.getClientRects().length > 0,
        texte: b ? b.querySelector(".kta-guid-principal").textContent : "" };
    };
    // Toasts relevés à la source (un toast « info » peut être masqué par le réglage des notifications).
    const avant = window.OOMGuard.showToast;
    window.OOMGuard.showToast = function (msg, type) { S.toasts.push({ msg: String(msg), type: type }); return avant.apply(this, arguments); };
    S.toastMasque = function () {
      const t = window.I18n.t("guid.toast.masque");
      return S.toasts.some(function (x) { return x.msg === t; });
    };
    // Tracker en marche au départ de l'itinéraire, position confirmée.
    S.tracker = function () {
      if (!window.getTrackingActif()) window.startTracking();
      const t = P(-100, 0);
      window.recalerTrackerSurPoint(t.x, t.y, undefined, { sansReplan: true });
    };
    S.question = function () { return !!document.getElementById("kta-confirm-oui"); };
    // Ferme la vue et répond à « Je suis ici ? » (`rep` : "oui" | "non") ; une question de recalcul après le
    // recalage (Oui) reçoit « Non » : l'itinéraire n'est pas recalculé par elle. → { question }.
    S.fermer = async function (rep) {
      const f = window.KtaVue3D.fermer();
      let q = false;
      for (let i = 0; i < 40 && !q; i++) { q = S.question(); if (!q) await S.pause(25); }
      if (q) document.getElementById(rep === "oui" ? "kta-confirm-oui" : "kta-confirm-non").click();
      await f;
      await S.pause(900);
      const r2 = document.getElementById("kta-confirm-non"); if (r2) r2.click();
      await S.pause(200);
      return { question: q };
    };
    // Ouvre la vue en libre, place déplacée loin du trajet assez longtemps pour un recalcul en libre (8 m tenus
    // 2 s). → l'itinéraire de la vue.
    S.ouvrirEtRecalculer = async function () {
      const K = window.KtaVue3D;
      await K.ouvrir({ depart: Object.assign(P(-60, 0), { cap: 90 }) });
      await S.pause(1200);
      const avant = S.iti();
      K.placer(P(0, -40).x, P(0, -40).y, 0);
      for (let i = 0; i < 60 && S.iti() === avant; i++) await S.pause(100);
      await S.pause(300);
      return S.iti();
    };
  });
  return page;
}

// Menu Tracker ouvert devant la vue par son bouton du haut (vrai clic), tuile Guidage relevée puis cliquée (vrai clic).
async function tuileGuidage(page) {
  await page.click('#kta-vue3d .kta-v3d-haut [data-v3d="tracker"]');
  await page.waitForSelector(".kta-tracker-modal-overlay", { timeout: 5000 });
  const libelle = await page.evaluate(function () { return window.I18n.t("ui.subaction.guidage"); });
  const r = await page.evaluate(function (lib) {
    const t = Array.prototype.slice.call(document.querySelectorAll(".kta-tracker-modal-tile")).filter(function (x) {
      return x.querySelector(".kta-tracker-modal-tile-label").textContent.indexOf(lib) === 0;
    })[0];
    return { vue: !!t, active: !!t && t.classList.contains("kta-actif"),
      vue3d: window.KtaVue3D.etat().ouvert !== false };
  }, libelle);
  if (r.vue) {
    const t = page.locator(".kta-tracker-modal-tile", { hasText: libelle });
    await t.scrollIntoViewIfNeeded();
    const q = await t.boundingBox();
    await page.mouse.click(q.x + q.width / 2, q.y + q.height / 2);
  }
  await page.waitForTimeout(150);
  await page.evaluate(function () {
    if (document.querySelector(".kta-tracker-modal-overlay") && typeof window._fermerTrackerModal === "function") {
      window._fermerTrackerModal();
    }
  });
  return r;
}

// ── 12. Au doigt (iPhone / iPad émulés : toucher, maxTouchPoints 5), carte puis vue 3D ──
// Réseau FICTIF avec un détour : galerie O → E (carrefour au milieu), boucle par le nord, eau profonde en travers à
// l'est du carrefour (l'avertissement s'ouvre à Y aller ; « Éviter : eau » fait prendre le détour).
const PROFILS = {
  iphone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  ipad: { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }
};
async function taper(page, sel) {
  const l = page.locator(sel).first();
  await l.scrollIntoViewIfNeeded().catch(function () {});
  const q = await l.boundingBox();
  if (!q) return false;
  await page.touchscreen.tap(q.x + q.width / 2, q.y + q.height / 2);
  return true;
}
// État relevé après une attente : bandeau visible, réglage, pastille, panneau de comparaison, pointillé, feuille ;
// `autre` : l'autre trajet reste dessiné après le choix, `allume` : bouton Évitements allumé.
function etatDoigt(page) {
  return page.evaluate(function () {
    const vu = function (id) {
      const e = document.getElementById(id);
      return !!e && e.isConnected && e.style.display !== "none" && e.getClientRects().length > 0;
    };
    return { bandeau: vu("kta-guid-bandeau"), pref: window.ItiGuidage.getPref(), pastille: vu("kta-guid-pastille"),
      panneau: !!document.getElementById("kta-iti-alt-bandeau"), trace: !!window.ItiAlternative.trace(),
      autre: window.ItiAlternative.autreAffiche(), feuille: !!document.getElementById("kta-guid-feuille"),
      allume: (document.querySelector("#kta-guid-bandeau .kta-guid-evitements") || { getAttribute: function () { return ""; } })
        .getAttribute("aria-pressed") === "true" };
  });
}
// Évitements depuis le bouton sous la croix (toucher), « Éviter : eau » cochée, Comparer, puis `choix` (garder |
// prendre) au toucher ; l'état relevé 3,2 s après le choix. → { comparaison, change, apres }.
async function evitementsAuDoigt(page, choix) {
  const avant = await page.evaluate(function () { return window.__gb.iti(); });
  await page.evaluate(function () { window.__gbAvant = window.__gb.iti(); });
  await taper(page, "#kta-guid-bandeau .kta-guid-evitements");
  await attendre(page, function () { return !!document.getElementById("kta-iti-alt-fenetre"); }, 5000).catch(function () {});
  await taper(page, '#kta-iti-alt-fenetre [data-iti-alt-eau="profonde"]');
  await taper(page, '#kta-iti-alt-fenetre [data-iti-alt-fen="comparer"]');
  await attendre(page, function () { return window.ItiAlternative.etat().comparaison; }, 15000).catch(function () {});
  const comparaison = await page.evaluate(function () { return window.ItiAlternative.etat().comparaison; });
  const place = await placePanneau(page);
  await taper(page, '#kta-iti-alt-bandeau [data-iti-alt="' + choix + '"]');
  await page.waitForTimeout(3200);
  const apres = await etatDoigt(page);
  const change = await page.evaluate(function () { return window.__gb.iti() !== window.__gbAvant; });
  await page.evaluate(function () {
    localStorage.setItem("myktamap_route_avoid_" + (window._currentLoadedPlanId || "default"), "{}");
  });
  return { comparaison: comparaison, change: change, apres: apres, avant: !!avant, place: place };
}
// Panneau de la comparaison (ou son message) : en haut, sous le bandeau de guidage, et les toasts sous lui.
function placePanneau(page) {
  return page.evaluate(async function () {
    const p = document.getElementById("kta-iti-alt-bandeau"), b = document.getElementById("kta-guid-bandeau");
    if (!p) return { panneau: false };
    window.OOMGuard.showToast("Avertissement fictif pendant la comparaison.", "warn");
    await window.__gb.pause(400);
    const t = document.querySelector(".kta-toast"), rp = p.getBoundingClientRect();
    const rb = b && b.style.display !== "none" ? b.getBoundingClientRect() : null;
    const r = { panneau: true, haut: Math.round(rp.top), bas: Math.round(rp.bottom), basBandeau: rb ? Math.round(rb.bottom) : null,
      hautToast: t ? Math.round(t.getBoundingClientRect().top) : null, h: innerHeight };
    document.querySelectorAll(".kta-toast").forEach(function (x) { x.remove(); });
    r.enHaut = r.haut < r.h * 0.4 && (r.basBandeau === null || r.haut >= r.basBandeau) &&
      (r.hautToast === null || r.hautToast >= r.bas);
    return r;
  });
}
// Évitements sans case cochée → Comparer : « rien ne change », dit EN HAUT (sous le bandeau), OK le retire.
async function messageAuDoigt(page, capture) {
  await taper(page, "#kta-guid-bandeau .kta-guid-evitements");
  await attendre(page, function () { return !!document.getElementById("kta-iti-alt-fenetre"); }, 5000).catch(function () {});
  await taper(page, '#kta-iti-alt-fenetre [data-iti-alt-fen="comparer"]');
  await attendre(page, function () { return !!window.ItiAlternative.etat().message; }, 15000).catch(function () {});
  const place = await placePanneau(page);
  place.message = await page.evaluate(function () { return window.ItiAlternative.etat().message; });
  if (capture && process.env.GB_SHOTS) {
    await page.screenshot({ path: require("path").join(process.env.GB_SHOTS, capture + ".png") });
  }
  await taper(page, '#kta-iti-alt-bandeau [data-iti-alt="ok"]');
  await page.waitForTimeout(400);
  place.apres = await etatDoigt(page);
  return place;
}

async function auDoigt(navX, moteur, nomProfil) {
  const page = await ouvrirPage(navX, PROFILS[nomProfil]);
  const tag = "[" + moteur + " " + nomProfil + "] ";
  await page.evaluate(function () { return window.ktaChargerVue3D(); });
  await page.evaluate(function () {
    const S = window.__gb, P = S.P;
    window.setRoads([
      { uid: "rd_gb_d1", type: "principal", points: [P(-120, 0), P(-60, 0), P(0, 0), P(60, 0), P(120, 0)] },
      { uid: "rd_gb_d2", type: "principal", points: [P(0, 0), P(0, -25), P(120, -25), P(120, 0)] }
    ]);
    window._ktaDataPolygons = [{ uid: "zn_gb_eau", type: "eau", level: 0, profondeurEau: "profonde",
      points: [P(55, -5), P(65, -5), P(65, 5), P(55, 5)] }];
    localStorage.setItem("myktamap_route_avoid_" + (window._currentLoadedPlanId || "default"), "{}");
    window.ItiGuidage.setPref("auto");
    S.tracker();
    const a = P(100, 0);
    window.itineraireYAller(a.x, a.y, "Arrivée fictive");
  });
  // Y aller : la petite fenêtre « eaux profondes », Continuer au toucher ; le bandeau reste.
  await attendre(page, function () { return !!document.querySelector('[data-iti-eau="continuer"]'); }, 15000)
    .catch(function () {});
  await taper(page, '[data-iti-eau="continuer"]');
  await page.waitForTimeout(3200);
  const yAller = await etatDoigt(page);
  verifier(yAller.bandeau && yAller.pref === "auto" && !yAller.pastille,
    tag + "carte, Y aller (avertissement eau profonde, Continuer) : bandeau toujours là 3 s après, « Auto »", yAller);

  // Un toast d'avertissement : sous le bandeau, jamais dessus ; un doigt sur le toast ne touche pas le bandeau.
  const toast = await page.evaluate(async function () {
    const S = window.__gb;
    window.OOMGuard.showToast("Avertissement fictif sur deux lignes pour couvrir la largeur du bandeau.", "warn");
    await S.pause(500);
    const t = document.querySelector(".kta-toast").getBoundingClientRect();
    const x = document.querySelector(".kta-toast .kta-toast-close").getBoundingClientRect();
    const b = document.getElementById("kta-guid-bandeau").getBoundingClientRect();
    return { haut: Math.round(t.top), basBandeau: Math.round(b.bottom), x: x.left - 12, y: x.top + x.height / 2 };
  });
  verifier(toast.haut >= toast.basBandeau, tag + "carte : un toast se pose sous le bandeau de guidage", toast);
  await page.touchscreen.tap(toast.x, toast.y);
  await page.waitForTimeout(900);
  const surToast = await etatDoigt(page);
  verifier(surToast.bandeau && surToast.pref === "auto" && !surToast.feuille,
    tag + "carte : toucher le toast (à côté de sa croix) ne coupe pas le guidage ni n'ouvre la feuille", surToast);
  await page.evaluate(function () {
    const f = document.getElementById("kta-guid-feuille"); if (f) f.remove();
    document.querySelectorAll(".kta-toast").forEach(function (t) { t.remove(); });
  });

  // Tuile Guidage du menu Tracker au toucher, guidage coupé avant : il revient et reste.
  await page.evaluate(function () { window.ItiGuidage.setPref("jamais"); window.ouvrirMenuTracker(); });
  await page.waitForSelector(".kta-tracker-modal-overlay", { timeout: 5000 });
  const lib = await page.evaluate(function () { return window.I18n.t("ui.subaction.guidage"); });
  const tuile = page.locator(".kta-tracker-modal-tile", { hasText: lib }).first();
  await tuile.scrollIntoViewIfNeeded();
  const qt = await tuile.boundingBox();
  await page.touchscreen.tap(qt.x + qt.width / 2, qt.y + qt.height / 2);
  await page.waitForTimeout(3200);
  const allume = await etatDoigt(page);
  verifier(allume.bandeau && allume.pref === "auto",
    tag + "carte, tuile Guidage au toucher : bandeau rallumé, toujours là 3 s après", allume);

  // « Aucun autre chemin / rien ne change » : dit en haut, sous le bandeau, plus en bas de l'écran.
  const msg = await messageAuDoigt(page, moteur + "-" + nomProfil + "-message");
  verifier(msg.panneau && !!msg.message && msg.enHaut && !msg.apres.panneau && msg.apres.bandeau,
    tag + "carte, comparaison sans changement : le message s'affiche en haut sous le bandeau, OK le retire", msg);

  // Évitements → Garder, puis → Prendre : panneau parti, l'autre trajet reste dessiné (bouton allumé), pas de
  // pastille, le bandeau reste.
  const garder = await evitementsAuDoigt(page, "garder");
  verifier(garder.comparaison && !garder.change && !garder.apres.panneau && garder.apres.autre && garder.apres.allume &&
    !garder.apres.pastille && garder.apres.bandeau && garder.apres.pref === "auto",
    tag + "carte, Évitements → Garder : panneau retiré, l'autre reste dessiné (bouton allumé), bandeau toujours là, sans pastille", garder);
  verifier(garder.place.enHaut, tag + "carte : la comparaison (Garder / Prendre) en haut, sous le bandeau, toasts dessous",
    garder.place);
  const prendre = await evitementsAuDoigt(page, "prendre");
  verifier(prendre.comparaison && prendre.change && !prendre.apres.panneau && prendre.apres.autre && prendre.apres.allume &&
    !prendre.apres.pastille && prendre.apres.bandeau && prendre.apres.pref === "auto",
    tag + "carte, Évitements → Prendre : trajet pris, panneau retiré, l'ancien reste dessiné, bandeau toujours là", prendre);

  // Vue 3D : même bandeau ; toast dessous ; 🪧 de la tuile ⚙️ au toucher ; Évitements → Garder / Prendre.
  await page.evaluate(async function () {
    const S = window.__gb, a = S.P(100, 0);
    S.effacer();
    window.itineraireYAller(a.x, a.y, "Arrivée fictive");
    await S.pause(1500);
    const f = document.querySelector('[data-iti-eau="continuer"]'); if (f) f.click();
    await window.KtaVue3D.ouvrir({ depart: Object.assign(S.P(-60, 0), { cap: 90 }) });
    await S.pause(1500);
  });
  const toast3 = await page.evaluate(async function () {
    window.OOMGuard.showToast("Avertissement fictif dans la vue.", "warn");
    await window.__gb.pause(500);
    const t = document.querySelector(".kta-toast").getBoundingClientRect();
    const b = document.getElementById("kta-guid-bandeau").getBoundingClientRect();
    document.querySelectorAll(".kta-toast").forEach(function (x) { x.remove(); });
    return { haut: Math.round(t.top), basBandeau: Math.round(b.bottom), dansVue: !!document.querySelector("#kta-vue3d #kta-guid-bandeau") };
  });
  verifier(toast3.dansVue && toast3.haut >= toast3.basBandeau, tag + "vue 3D : un toast se pose sous le bandeau", toast3);
  await page.evaluate(function () { window.ItiGuidage.setPref("jamais"); });
  await page.waitForTimeout(600);
  await taper(page, '#kta-vue3d [data-v3d="reglages"]');
  await page.waitForTimeout(500);
  // Téléphone : 🪧 est dans l'onglet Repères (au grand écran, tous les volets sont montrés).
  await page.evaluate(function () { document.querySelector('#kta-vue3d [data-onglet="reperes"]').click(); });
  await taper(page, '#kta-vue3d [data-v3d="guidage"]');
  await taper(page, '#kta-vue3d [data-v3d="reglages"]');
  await page.waitForTimeout(3200);
  const allume3 = await etatDoigt(page);
  verifier(allume3.bandeau && allume3.pref === "auto",
    tag + "vue 3D, 🪧 de la tuile ⚙️ au toucher : bandeau rallumé, toujours là 3 s après", allume3);
  const msg3 = await messageAuDoigt(page, moteur + "-" + nomProfil + "-message-3d");
  verifier(msg3.panneau && !!msg3.message && msg3.enHaut && !msg3.apres.panneau && msg3.apres.bandeau,
    tag + "vue 3D, comparaison sans changement : le message en haut sous le bandeau, OK le retire", msg3);
  const garder3 = await evitementsAuDoigt(page, "garder");
  verifier(garder3.comparaison && !garder3.change && !garder3.apres.panneau && garder3.apres.autre && garder3.apres.allume &&
    !garder3.apres.pastille && garder3.apres.bandeau && garder3.apres.pref === "auto",
    tag + "vue 3D, Évitements → Garder : panneau retiré, l'autre reste dessiné (bouton allumé), bandeau toujours là", garder3);
  verifier(garder3.place.enHaut, tag + "vue 3D : la comparaison en haut, sous le bandeau, toasts dessous", garder3.place);
  const prendre3 = await evitementsAuDoigt(page, "prendre");
  verifier(prendre3.comparaison && prendre3.change && !prendre3.apres.panneau && prendre3.apres.autre && prendre3.apres.allume &&
    !prendre3.apres.pastille && prendre3.apres.bandeau && prendre3.apres.pref === "auto",
    tag + "vue 3D, Évitements → Prendre : trajet pris, panneau retiré, l'ancien reste dessiné, bandeau toujours là", prendre3);
  await page.context().close();
}

(async function main() {
  const nav = await lancerNavigateur(chromium);
  const page = await ouvrirPage(nav);
  await page.evaluate(function () { return window.ktaChargerVue3D(); });

  // 1. Un seul bandeau : sur la carte, dans la vue, de retour sur la carte.
  const A = await page.evaluate(async function () {
    const S = window.__gb, K = window.KtaVue3D, r = {};
    await S.activer();
    S.tracker();
    window.ItiGuidage.rafraichir();
    await S.pause(300);
    r.carte = Object.assign(S.noeuds(), S.bandeau());
    await K.ouvrir({ depart: Object.assign(S.P(-60, 0), { cap: 90 }) });
    await S.pause(1200);
    r.vue = Object.assign(S.noeuds(), S.bandeau(), { etat: K.etat().bandeau });
    r.vueEtat = window.ItiGuidage.etat().visible;
    await S.fermer("non");
    r.retour = Object.assign(S.noeuds(), S.bandeau());
    return r;
  });
  verifier(A.carte.bandeaux === 1 && A.carte.ids === 1 && A.carte.dansBody && A.carte.vu && A.carte.croix,
    "carte : un seul bandeau, dans le document, avec sa croix", A.carte);
  verifier(A.vue.bandeaux === 1 && A.vue.ids === 1 && A.vue.places3d === 1 && A.vue.anciens === 0 && A.vue.dansVue &&
    !A.vue.dansBody && A.vue.vu && A.vue.croix && A.vue.etat.affiche && A.vue.texte === A.vue.etat.principal,
    "vue 3D : le MÊME bandeau posé dans la vue (aucun second, aucune classe .kta-v3d-guid-*), croix comprise", A.vue);
  verifier(A.vueEtat, "vue ouverte : l'état du guidage suit toujours le tracker (écran XL)", A.vueEtat);
  verifier(A.retour.bandeaux === 1 && A.retour.dansBody && !A.retour.dansVue && A.retour.places3d === 0 && A.retour.vu,
    "vue fermée : le bandeau revient à la carte et y reparle", A.retour);

  // 2. Croix sur la carte → « Jamais » et toast.
  const B = await page.evaluate(async function () {
    const S = window.__gb, G = window.ItiGuidage;
    S.toasts.length = 0;
    document.querySelector("#kta-guid-bandeau .kta-guid-fermer").click();
    await S.pause(200);
    const r = { pref: G.getPref(), vu: S.bandeau().vu, toast: S.toastMasque() };
    G.setPref("auto");
    await S.pause(200);
    r.retour = S.bandeau().vu;
    return r;
  });
  verifier(B.pref === "jamais" && !B.vu && B.toast, "croix sur la carte : réglage « Jamais », bandeau caché, toast", B);
  verifier(B.retour, "tuile 🪧 rallumée : le bandeau revient", B);

  // 3. Croix dans la vue → « Jamais » et le même toast ; chevrons coupés aussi ; tuile rallumée → tout revient.
  const C = await page.evaluate(async function () {
    const S = window.__gb, G = window.ItiGuidage, K = window.KtaVue3D, r = {};
    await K.ouvrir({ depart: Object.assign(S.P(-60, 0), { cap: 90 }) });
    await S.pause(1200);
    r.avant = { vu: S.bandeau().vu, croix: S.bandeau().croix, chevrons: K.etat().chevrons };
    S.toasts.length = 0;
    const x = document.querySelector("#kta-vue3d #kta-guid-bandeau .kta-guid-fermer");
    x.focus();
    x.click();
    await S.pause(50);
    r.tout = { vu: S.bandeau().vu, affiche: K.etat().bandeau.affiche,
      focusVue: document.activeElement === document.getElementById("kta-vue3d") };
    await S.pause(600);
    const e = K.etat();
    r.apres = { pref: G.getPref(), vu: S.bandeau().vu, affiche: e.bandeau.affiche, jamais: e.bandeau.jamais,
      toast: S.toastMasque(), chevrons: e.chevrons, ouvert: e.ouvert };
    // Libre comme suivi : rien ne le remontre tant que le réglage dit « Jamais ».
    K.placer(S.P(-50, 0).x, S.P(-50, 0).y, 90);
    await S.pause(600);
    r.libre = { vu: S.bandeau().vu, affiche: K.etat().bandeau.affiche };
    G.setPref("auto");
    await S.pause(600);
    r.rallume = { vu: S.bandeau().vu, affiche: K.etat().bandeau.affiche, chevrons: K.etat().chevrons };
    return r;
  });
  verifier(C.avant.vu && C.avant.croix && C.avant.chevrons > 0, "vue 3D : bandeau, croix et chevrons avant", C.avant);
  verifier(!C.tout.vu && C.apres.pref === "jamais" && !C.apres.vu && !C.apres.affiche && C.apres.jamais &&
    C.apres.toast && C.apres.ouvert, "croix dans la vue : « Jamais », bandeau caché aussitôt, même toast, vue ouverte",
    { tout: C.tout, apres: C.apres });
  verifier(C.tout.focusVue, "croix dans la vue : le focus revient à la vue (Échap la ferme toujours)", C.tout);
  verifier(C.apres.chevrons === 0, "croix dans la vue : les chevrons au sol disparaissent aussi", C.apres);
  verifier(!C.libre.vu && !C.libre.affiche, "« Jamais » : la place déplacée ne remontre pas le bandeau", C.libre);
  verifier(C.rallume.vu && C.rallume.affiche && C.rallume.chevrons > 0,
    "réglage remis sur « Auto » : bandeau et chevrons reviennent dans la vue", C.rallume);

  // 3 bis. Un seul interrupteur : 🪧 de la tuile ⚙️ ↔ tuile Guidage du menu Tracker ouvert devant la vue.
  const C2a = await page.evaluate(async function () {
    const S = window.__gb, G = window.ItiGuidage, K = window.KtaVue3D, r = {};
    const b = document.querySelector('#kta-vue3d [data-v3d="guidage"]');
    r.avant = { pref: G.getPref(), presse: b.getAttribute("aria-pressed"), chevrons: K.etat().chevrons };
    S.toasts.length = 0;
    document.querySelector('#kta-vue3d [data-v3d="reglages"]').click();
    b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 41 }));
    document.querySelector('#kta-vue3d [data-v3d="reglages"]').click();
    await S.pause(600);
    const e = K.etat();
    r.coupe = { pref: G.getPref(), presse: b.getAttribute("aria-pressed"), chevrons: e.chevrons,
      affiche: e.bandeau.affiche, vu: S.bandeau().vu, ancien: typeof window.getVue3DGuidage,
      toast: S.toasts.some(function (x) { return x.msg === window.I18n.t("guid.toast.off"); }) };
    return r;
  });
  verifier(C2a.avant.pref === "auto" && C2a.avant.presse === "true" && C2a.avant.chevrons > 0,
    "🪧 de la vue : coché quand le guidage de l'app est sur « Auto »", C2a.avant);
  verifier(C2a.coupe.pref === "jamais" && C2a.coupe.presse === "false" && C2a.coupe.chevrons === 0 &&
    !C2a.coupe.affiche && !C2a.coupe.vu && C2a.coupe.toast && C2a.coupe.ancien === "undefined",
    "🪧 de la vue décoché : réglage de l'app sur « Jamais » (plus de réglage 3D), ni bandeau ni chevrons, toast",
    C2a.coupe);
  const tuile1 = await tuileGuidage(page);
  const C2b = await page.evaluate(async function () {
    const S = window.__gb, G = window.ItiGuidage, K = window.KtaVue3D;
    await S.pause(600);
    const e = K.etat();
    return { pref: G.getPref(), presse: document.querySelector('#kta-vue3d [data-v3d="guidage"]')
      .getAttribute("aria-pressed"), chevrons: e.chevrons, affiche: e.bandeau.affiche, ouvert: e.ouvert };
  });
  verifier(tuile1.vue && tuile1.vue3d && !tuile1.active,
    "menu Tracker ouvert devant la vue : la tuile Guidage reflète le 🪧 décoché", tuile1);
  verifier(C2b.ouvert && C2b.pref === "auto" && C2b.presse === "true" && C2b.chevrons > 0 && C2b.affiche,
    "tuile Guidage rallumée : le 🪧 de la vue se coche, bandeau et chevrons reviennent, vue ouverte", C2b);
  const tuile2 = await tuileGuidage(page);
  const C2c = await page.evaluate(async function () {
    const S = window.__gb, G = window.ItiGuidage, K = window.KtaVue3D;
    await S.pause(600);
    const r = { pref: G.getPref(), presse: document.querySelector('#kta-vue3d [data-v3d="guidage"]')
      .getAttribute("aria-pressed"), chevrons: K.etat().chevrons };
    G.setPref("auto");
    await S.pause(400);
    return r;
  });
  verifier(tuile2.active && C2c.pref === "jamais" && C2c.presse === "false" && C2c.chevrons === 0,
    "tuile Guidage coupée : le 🪧 de la vue se décoche, chevrons coupés", { tuile: tuile2, apres: C2c });

  // 4. Survol de la vue : bandeau montré même sur « Jamais », sans croix.
  const D = await page.evaluate(async function () {
    const S = window.__gb, G = window.ItiGuidage, K = window.KtaVue3D, r = {};
    G.setPref("jamais");
    r.lance = K.survol.lancer();
    await S.pause(1200);
    r.survol = { actif: K.etat().survol.actif, vu: S.bandeau().vu, croix: S.bandeau().croix,
      chevrons: K.etat().chevrons };
    K.survol.arreter();
    await S.pause(600);
    r.apres = { vu: S.bandeau().vu };
    G.setPref("auto");
    await S.fermer("non");
    return r;
  });
  verifier(D.lance && D.survol.actif && D.survol.vu && !D.survol.croix && D.survol.chevrons > 0,
    "survol de la vue : bandeau et chevrons montrés même sur « Jamais », sans croix", D.survol);
  verifier(!D.apres.vu, "survol arrêté : « Jamais » de nouveau respecté", D.apres);

  // 5. Urgence : bandeau montré même sur « Jamais », sans croix, sur la carte comme dans la vue.
  const E = await page.evaluate(async function () {
    const S = window.__gb, G = window.ItiGuidage, K = window.KtaVue3D, r = {};
    await S.activer(true);
    G.setPref("jamais");
    G.rafraichir();
    await S.pause(300);
    r.carte = S.bandeau();
    await K.ouvrir({ depart: Object.assign(S.P(-60, 0), { cap: 90 }) });
    await S.pause(1200);
    r.vue = Object.assign(S.bandeau(), { affiche: K.etat().bandeau.affiche, chevrons: K.etat().chevrons });
    await S.fermer("non");
    G.setPref("auto");
    return r;
  });
  verifier(E.carte.vu && !E.carte.croix, "urgence, carte : bandeau montré sur « Jamais », sans croix", E.carte);
  verifier(E.vue.vu && E.vue.affiche && !E.vue.croix && E.vue.chevrons > 0,
    "urgence, vue 3D : bandeau et chevrons montrés sur « Jamais », sans croix", E.vue);

  // 6. Fermeture : Oui garde l'itinéraire de la vue.
  const F = await page.evaluate(async function () {
    const S = window.__gb, K = window.KtaVue3D, r = {};
    const a = await S.activer();
    S.tracker();
    const v = await S.ouvrirEtRecalculer();
    r.change = !!v && v !== a;
    r.copie = K.etat().itiAvant;
    const q = await S.fermer("oui");
    const apres = S.iti();
    r.question = q.question;
    r.garde = !!apres && S.json(apres.points) === S.json(v.points);
    r.pasAvant = !!apres && S.json(apres.points) !== S.json(a.points);
    return r;
  });
  verifier(F.change && F.copie.copie && F.copie.avecItineraire,
    "recalcul en libre : itinéraire changé, copie de celui d'avant prise", F);
  verifier(F.question && F.garde && F.pasAvant, "« Je suis ici ? » Oui : l'itinéraire de la vue est gardé", F);

  // 7. Fermeture : Non remet l'itinéraire d'avant la vue à l'identique.
  const G7 = await page.evaluate(async function () {
    const S = window.__gb, r = {};
    const a = await S.activer();
    const avant = S.json(a);
    S.tracker();
    const v = await S.ouvrirEtRecalculer();
    r.change = !!v && v !== a;
    const q = await S.fermer("non");
    const apres = S.iti();
    r.question = q.question;
    r.identique = S.json(apres) === avant;
    r.copieNeuve = apres !== a;
    r.etapes = apres ? apres.waypoints.map(function (w) { return w.label; }).join("|") : null;
    r.bandeau = S.bandeau().vu;
    return r;
  });
  verifier(G7.change && G7.question && G7.identique && G7.copieNeuve,
    "« Je suis ici ? » Non : l'itinéraire d'avant la vue remis à l'identique (points, étapes, raccords, options)", G7);
  verifier(G7.bandeau, "Non : le bandeau de la carte guide sur l'itinéraire remis", G7);

  // 8. Non sans itinéraire avant la vue : celui lancé depuis la vue est retiré.
  const H = await page.evaluate(async function () {
    const S = window.__gb, K = window.KtaVue3D, r = {};
    S.effacer();
    S.tracker();
    await K.ouvrir({ depart: Object.assign(S.P(-60, 0), { cap: 90 }) });
    await S.pause(1000);
    window.itineraireYAller(S.P(100, 0).x, S.P(100, 0).y, "Arrivée fictive");
    for (let i = 0; i < 50 && !S.iti(); i++) await S.pause(100);
    r.lance = !!S.iti();
    r.copie = K.etat().itiAvant;
    K.placer(S.P(-55, 0).x, S.P(-55, 0).y, 90);
    await S.pause(300);
    const q = await S.fermer("non");
    r.question = q.question;
    r.retire = !S.iti();
    return r;
  });
  verifier(H.lance && H.copie.copie && !H.copie.avecItineraire, "itinéraire lancé depuis la vue : copie « aucun »", H);
  verifier(H.question && H.retire, "« Je suis ici ? » Non sans itinéraire avant la vue : itinéraire retiré", H);

  // 9. Sans question (tracker arrêté) : l'itinéraire de la vue est gardé.
  const I = await page.evaluate(async function () {
    const S = window.__gb, r = {};
    const a = await S.activer();
    if (window.getTrackingActif()) window.stopTracking();
    const v = await S.ouvrirEtRecalculer();
    r.change = !!v && v !== a;
    const q = await S.fermer("non");
    r.question = q.question;
    r.garde = S.iti() === v;
    return r;
  });
  verifier(I.change && !I.question && I.garde, "tracker arrêté, pas de question : l'itinéraire de la vue est gardé", I);

  // 10. Rien n'a changé : Non ne touche à rien.
  const J = await page.evaluate(async function () {
    const S = window.__gb, K = window.KtaVue3D, r = {};
    const a = await S.activer();
    S.tracker();
    await K.ouvrir({ depart: Object.assign(S.P(-60, 0), { cap: 90 }) });
    await S.pause(800);
    K.placer(S.P(-55, 0).x, S.P(-55, 0).y, 90);
    await S.pause(400);
    r.copie = K.etat().itiAvant.copie;
    const q = await S.fermer("non");
    r.question = q.question;
    r.meme = S.iti() === a;
    window.stopTracking();
    return r;
  });
  verifier(!J.copie && J.question && J.meme, "aucun changement pendant la vue : Non ne touche pas à l'itinéraire", J);

  // 11. Ancienne clé de la vue (« 0 » = guidage 3D coupé) : ignorée et retirée, le guidage de l'app reste « Auto ».
  const ctx2 = await nav.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
  const p2 = await ctx2.newPage();
  await p2.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* stockage refusé */ } }
  }, Object.assign({ "myktamap_v3d_guidage_v1": "0" }, LS_PREGATES));
  await p2.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await attendre(p2, function () { return !!window.ItiGuidage && !!window.APP_CONFIG; }, 20000);
  const K11 = await p2.evaluate(function () {
    return { cle: localStorage.getItem("myktamap_v3d_guidage_v1"), pref: window.ItiGuidage.getPref(),
      ancien: typeof window.getVue3DGuidage };
  });
  await ctx2.close();
  verifier(K11.cle === null && K11.pref === "auto" && K11.ancien === "undefined",
    "ancienne clé du guidage 3D : retirée au chargement, le guidage de l'app reste « Auto »", K11);

  // 12. Au doigt, Chromium puis WebKit (KTA_MOTEURS), iPhone et iPad (CHECKUP_DOIGT=0 : sauté).
  if (process.env.CHECKUP_DOIGT !== "0") {
    for (const moteur of moteurs()) {
      const navX = moteur === "chromium" ? nav : await lancerMoteur("webkit");
      if (!navX) { console.log("  ⚠️ " + moteur + " absent : au doigt sauté"); continue; }
      for (const profil of Object.keys(PROFILS)) await auDoigt(navX, moteur, profil);
      if (navX !== nav) await navX.close();
    }
  }

  const navs = nav;
  await navs.close();
  console.log("\n" + okN + " vérifications OK, " + problemes.length + " problème(s)");
  if (problemes.length) { problemes.forEach(function (p) { console.log("  - " + p); }); process.exit(1); }
  process.exit(0);
})().catch(function (e) { console.error(e); process.exit(1); });
