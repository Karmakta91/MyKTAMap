#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-tracker-niveau-plan.js — le niveau du tracker appartient au plan ouvert, jamais au précédent
// =====================================================================
// Deux plans multi-niveaux fictifs servis par interception (rien lu dans data/). « Je suis ici » au niveau 1 du
// plan A, retour à l'accueil, puis :
//   1. plan B jamais visité, ouvert au niveau 0 : tracker au niveau 0, visible, aucun message « niveau masqué » ;
//   2. plan A rouvert : position et niveau 1 retrouvés ; 3. plan B rouvert avec une trace d'avant les niveaux (sans
//      `level`) : position retrouvée, niveau 0 ; 4. B ouvert depuis A sans passer par l'accueil ;
//   5. tracker masqué par le filtre de A au départ : le message ne suit pas dans B, et B dit bien le sien.
// Usage : node scripts/smoke/checkup-tracker-niveau-plan.js (SMOKE_PORT pour une copie de travail ; KTA_MOTEURS)
"use strict";

const { moteurs, lancerMoteur } = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};
const PNG_1PX = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN4xrAFAANqAZsvHqYeAAAAAElFTkSuQmCC",
  "base64");
const W = 3000, H = 2000;
const PLANS = ["fictif-niv-a", "fictif-niv-b"];
function config(id) {
  return {
    plan: { name: "Plan " + id, version: "V1", imageWidth: W, imageHeight: H, baseImage: "data/base.png", multiLevel: true },
    dataLayers: [{ id: "poi", label: "Points fictifs", file: "data/poi.json", visible: true }],
    tracking: { startX: W / 2, startY: H / 2, scale: 20 }
  };
}
const POI = [{ id: "P0", nom: "P0", x: 700, y: 700, level: 0, tags: ["info"], description: "" },
  { id: "P1", nom: "P1", x: 900, y: 600, level: 1, tags: ["info"], description: "" }];

const problemes = [];
let _prefixe = "";
function pb(m) { problemes.push(_prefixe + m); console.log("  ❌ " + m); }
function verif(lib, cond, detail) {
  if (cond) console.log("  ✅ " + lib); else pb(lib + (detail !== undefined ? " — " + JSON.stringify(detail) : ""));
}

async function routes(ctx) {
  await ctx.route("**/*", function (route) {
    const url = new URL(route.request().url()), p = url.pathname;
    const json = function (o) { return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) }); };
    if (url.hostname !== "127.0.0.1") return route.fulfill({ status: 200, contentType: "image/png", body: PNG_1PX });
    if (p === "/data/index.json") {
      return json({ plans: PLANS.map(function (id) { return { id: id, path: "data/" + id, name: "Plan " + id, multiLevel: true }; }) });
    }
    const id = PLANS.find(function (x) { return p.indexOf("/data/" + x + "/") === 0; });
    if (!id) return route.continue();
    if (/plan-config\.json$/.test(p)) return json(config(id));
    if (/poi\.json$/.test(p)) return json({ data: POI });
    return route.fulfill({ status: 200, contentType: "image/png", body: PNG_1PX });
  });
}

function preparer(ls) {
  for (const k in ls) { try { if (localStorage.getItem(k) === null) localStorage.setItem(k, ls[k]); } catch (e) { /* refusé */ } }
}

async function ouvrir(page, id) {
  await page.evaluate(function (i) {
    window.map && (window.map.__ancienne = true);
    const p = window.PlanRegistry.getAll().find(function (x) { return String(x.id).indexOf(i) >= 0; });
    window.InterPlanLinks.goTo(p.id, null, { confirm: false });
  }, id);
  await attendre(page, function () {
    return window.L && window.map instanceof window.L.Map && !window.map.__ancienne && window.ktaPlanAffiche() &&
      document.getElementById("planLoaderOverlay").style.display === "none";
  }, 60000);
  await page.waitForTimeout(2000);   // session, trace du tracker et vue du plan reposées
  await page.evaluate(function () {
    const b = document.querySelector('#kta-session-modal [data-action="keep"]');
    if (b) b.click();
  });
}

function etat(page) {
  return page.evaluate(function () {
    const m = [];
    window.map.eachLayer(function (l) { if (l instanceof L.Marker && l.options.icon === window.iconeTrack) m.push(l); });
    const p = window.getPosition ? window.getPosition() : null;
    const ll = m[0] && m[0].getLatLng();
    return { plan: window.PLAN_CONFIG.plan.name, multi: window.APP_CONFIG.multiLevel, actif: window.APP_CONFIG.activeLevel,
      visibles: window.APP_CONFIG.visibleLevels, tracker: window.getTrackerLevel(), marqueurs: m.length,
      opacite: m[0] ? String(m[0].options.opacity) : null, pos: ll ? [ll.lng, window.APP_CONFIG.imageHeight - ll.lat] : p,
      toasts: Array.from(document.querySelectorAll('[class*="toast"]')).map(function (t) { return t.textContent.trim(); })
        .filter(function (t) { return t.indexOf(window.I18n.t("tracker.toast.masqueNiveau", { lvl: 1 }).slice(0, 12)) >= 0; }) };
  });
}

async function quitter(page) {
  await page.evaluate(function () { window.SessionPersist.save({ force: true }); });
  await page.waitForTimeout(400);
  await page.evaluate(function () { window.afficherLoader(); });
  await page.waitForTimeout(800);
}

// Niveaux affichés réduits à ceux de la liste, comme les cases du ≡ Filtres.
async function afficherNiveaux(page, liste) {
  await page.evaluate(function (l) {
    window.APP_CONFIG.visibleLevels = l;
    window._applyLevelFilterToTracker();
  }, liste);
  await page.waitForTimeout(400);
}

async function jugerB(page, lib) {
  let e = await etat(page);
  verif(lib + " : ouvert au niveau 0, tracker au niveau 0", e.multi === true && e.actif === 0 && e.tracker === 0, e);
  verif(lib + " : repère du tracker visible, aucun message « niveau masqué »",
    e.marqueurs === 1 && e.opacite === "1" && e.toasts.length === 0, e);
  await afficherNiveaux(page, [0]);
  e = await etat(page);
  verif(lib + " : niveau 0 seul affiché, le tracker reste visible", e.opacite === "1" && e.toasts.length === 0, e);
}

async function jouer(nav) {
  const ctx = await nav.newContext({ viewport: { width: 1024, height: 768 }, serviceWorkers: "block" });
  try {
    await routes(ctx);
    const page = await ctx.newPage();
    page.on("pageerror", function (e) { pb("erreur de page : " + e); });
    await page.addInitScript(preparer, LS_PREGATES);
    await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#splashOverlay", { state: "detached", timeout: 40000 }).catch(function () {});
    await attendre(page, function () { return !!window.PlanRegistry && window.PlanRegistry.getAll().length === 2; }, 40000);
    await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });

    await ouvrir(page, PLANS[0]);
    await page.evaluate(function () {
      window.ktaSetActiveLevel(1, { source: "checkup" });
      window.recalerTrackerSurPoint(900, 600, 1);
    });
    await page.waitForTimeout(500);
    const a = await etat(page);
    verif("A : « Je suis ici » au niveau 1", a.tracker === 1 && a.pos && Math.round(a.pos[0]) === 900, a);
    await quitter(page);

    await ouvrir(page, PLANS[1]);
    await jugerB(page, "1. B jamais visité");
    await quitter(page);

    await ouvrir(page, PLANS[0]);
    const a2 = await etat(page);
    verif("2. A rouvert : position et niveau 1 retrouvés",
      a2.tracker === 1 && a2.pos && Math.round(a2.pos[0]) === 900 && Math.round(a2.pos[1]) === 600, a2);

    // Sans passer par l'accueil : B chasse A, puis reçoit une trace sans niveau.
    await ouvrir(page, PLANS[1]);
    await jugerB(page, "4. B ouvert depuis A");
    await page.evaluate(function () {
      const n = Date.now();
      window.setTrackingTimeline([{ t: n - 9000, x: 300, y: 300, type: "start" }, { t: n - 1000, x: 700, y: 700, type: "stop" }], n - 9000);
    });
    await quitter(page);
    await ouvrir(page, PLANS[0]);
    verif("2 bis. A rouvert encore : niveau 1", (await etat(page)).tracker === 1);
    await quitter(page);
    await ouvrir(page, PLANS[1]);
    const b3 = await etat(page);
    await jugerB(page, "3. B, trace sans niveau");
    verif("3. B, trace sans niveau : position retrouvée", b3.pos && Math.round(b3.pos[0]) === 700, b3);

    await ouvrir(page, PLANS[0]);
    await afficherNiveaux(page, [0]);
    const masque = await etat(page);
    verif("5. A, niveau 1 masqué : tracker masqué et message", masque.opacite === "0" && masque.toasts.length > 0, masque);
    await ouvrir(page, PLANS[1]);
    const suite = await etat(page);
    verif("5. B ensuite : tracker visible, message de A parti", suite.opacite === "1" && suite.toasts.length === 0, suite);
    await afficherNiveaux(page, [1]);
    const dit = await etat(page);
    verif("5. B, niveau 0 masqué à son tour : c'est dit", dit.opacite === "0" && dit.toasts.length > 0, dit);
  } finally { await ctx.close(); }
}

(async function main() {
  try {
    for (const m of moteurs()) {
      _prefixe = "[" + m + "] ";
      console.log("\n══ Moteur : " + m + " ══");
      const nav = await lancerMoteur(m);
      if (!nav) { pb("moteur absent : rien n'a été vérifié"); continue; }
      try { await jouer(nav); }
      catch (err) { pb("exception : " + (err && err.message)); }
      finally { await nav.close(); }
    }
  } finally {
    server.close();
    console.log(problemes.length ? "\n❌ CHECKUP ROUGE — " + problemes.length + " problème(s)\n  " + problemes.join("\n  ")
      : "\n🎉 CHECKUP VERT — le niveau du tracker suit le plan ouvert.");
    process.exit(problemes.length ? 1 : 0);
  }
})();
