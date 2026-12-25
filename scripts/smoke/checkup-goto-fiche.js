#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-goto-fiche.js — « Ouvrir le plan sur ce point » : la fiche tout de suite, la session ne gagne jamais
// =====================================================================
// Plan serveur fictif servi par interception (rien lu dans data/), déjà visité : session avec points, tracés,
// itinéraire, filtre et trace du tracker, vue laissée ailleurs. goTo(…, { fiche: true }) depuis l'accueil :
//   A. calque du plan : fiche ouverte moins d'1 s après l'arrivée, encore là et point à l'écran 5 s plus tard, jamais
//      hors de l'écran entre-temps (journal des moveend) ; B. la même, page rechargée, processeur ralenti × 6 (Chromium) ;
//   C. sans vue laissée, dernière position du tracker près du départ (recentrage animé en cours) ;
//   D. calque servi 4 s plus tard, « Continuer » touché avant : la fiche s'ouvre dès que le point est là ; E. point de session ;
//   F. l'utilisateur déplace la carte avant l'arrivée du calque : ni recentrée, ni fiche imposée ;
//   G. niveau laissé connu du seul calque (lu après coup) : le niveau de la cible reste actif.
// Usage : node scripts/smoke/checkup-goto-fiche.js (SMOKE_PORT pour une copie de travail ; KTA_MOTEURS)
"use strict";

const { moteurs, lancerMoteur } = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const CAPTURES = process.env.KTA_GOTO_CAPTURES || "";
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};
const PNG_1PX = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN4xrAFAANqAZsvHqYeAAAAAElFTkSuQmCC",
  "base64");
const ID = "fictif-goto", W = 6000, H = 4000;
const CIBLE = { uid: "pt_gt_cible", nom: "P-cible", x: 4600, y: 3000, level: -1, tags: ["info"], description: "mot ".repeat(200) };
const CIBLE0 = { uid: "pt_gt_zero", nom: "P-zero", x: 4400, y: 2000, level: 0, tags: ["info"], description: "" };
const HAUT = { uid: "pt_gt_haut", nom: "P-haut", x: 500, y: 500, level: 4, tags: ["info"], description: "" };
const SESSION = { uid: "pt_gt_session", nom: "P-session", x: 5200, y: 1200, level: 0, tags: ["info"], description: "ajouté" };
const POI = [CIBLE, CIBLE0, HAUT];
for (let i = 0; i < 400; i++) {
  POI.push({ uid: "pt_gt_n" + i, nom: "N" + i, x: 100 + (i % 25) * 230, y: 100 + Math.floor(i / 25) * 230, level: -(i % 2),
             tags: ["info"], description: "" });
}
const CONFIG = {
  plan: { name: "Plan fictif de la cible", version: "V1", imageWidth: W, imageHeight: H, baseImage: "data/base.png",
          multiLevel: true },
  dataLayers: [{ id: "poi", label: "Points fictifs", file: "data/poi.json", visible: true }],
  tracking: { startX: W / 2, startY: H / 2, scale: 20 }
};

const problemes = [];
let _prefixe = "", _retard = 0;
function pb(m) { problemes.push(_prefixe + m); console.log("  ❌ " + m); }
function verif(lib, cond, detail) {
  if (cond) console.log("  ✅ " + lib); else pb(lib + (detail !== undefined ? " — " + JSON.stringify(detail) : ""));
}

async function routes(ctx) {
  await ctx.route("**/*", async function (route) {
    const url = new URL(route.request().url()), p = url.pathname;
    const json = function (o) { return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) }); };
    if (url.hostname !== "127.0.0.1") return route.fulfill({ status: 200, contentType: "image/png", body: PNG_1PX });
    if (p === "/data/index.json") {
      return json({ plans: [{ id: ID, path: "data/" + ID, name: CONFIG.plan.name, multiLevel: true }] });
    }
    if (p.indexOf("/data/" + ID + "/") === 0) {
      if (/plan-config\.json$/.test(p)) return json(CONFIG);
      if (/poi\.json$/.test(p)) {
        if (_retard) await new Promise(function (r) { setTimeout(r, _retard); });
        return json({ data: POI.map(function (q) { return Object.assign({ id: q.nom }, q); }) }).catch(function () {});
      }
      return route.fulfill({ status: 200, contentType: "image/png", body: PNG_1PX });
    }
    return route.continue();
  });
}

// Journal posé avant l'app : arrivée (onPlanLoaded d'InterPlanLinks), ouvertures de fiche, place de la cible à chaque
// moveend de la carte du plan.
function preparer(ls) {
  for (const k in ls) { try { if (localStorage.getItem(k) === null) localStorage.setItem(k, ls[k]); } catch (e) { /* refusé */ } }
  window.__j = { arrivee: null, fiche: null, hors: [], cible: null };
  const iv = setInterval(function () {
    if (!window.L || !L.Map) return;
    clearInterval(iv);
    L.Map.addInitHook(function () {
      if (this.getContainer().id !== "map") return;
      const carte = this;
      carte.on("popupopen", function () { if (window.__j.fiche === null) window.__j.fiche = performance.now(); });
      carte.on("moveend", function () {
        const j = window.__j;
        if (j.arrivee === null || !j.cible || !j.vue) return;
        const p = carte.latLngToContainerPoint(window.convertCoord(j.cible.x, j.cible.y)), s = carte.getSize();
        if (p.x < 0 || p.y < 0 || p.x > s.x || p.y > s.y) j.hors.push(Math.round(performance.now() - j.arrivee));
      });
    });
  }, 2);
}

async function accueil(page) {
  await page.waitForSelector("#splashOverlay", { state: "detached", timeout: 40000 }).catch(function () {});
  await attendre(page, function () { return !!window.PlanRegistry && (window.PlanRegistry.getAll() || []).length >= 1; }, 40000);
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
}
function planPret() {
  return window.L && window.map instanceof window.L.Map && window.ktaPlanAffiche() &&
    document.getElementById("planLoaderOverlay").style.display === "none";
}

// Première visite : session et vue laissées loin de la cible, puis retour à l'accueil.
async function visiter(page, o) {
  _retard = 0;
  await page.evaluate(function () {
    window.InterPlanLinks.goTo(window.PlanRegistry.getAll()[0].id, null, { confirm: false });
  });
  await attendre(page, planPret, 60000);
  await page.waitForTimeout(2500);
  await page.evaluate(function (a) {
    const n = Date.now(), t = a.o.tracker || [1200, 900];
    window.setEditorPoints([Object.assign({ id: a.pt.nom }, a.pt)]);
    window.setRoads([{ uid: "rd_gt", type: "road", level: 0, points: [{ x: 300, y: 300 }, { x: 2500, y: 900 }] },
      { uid: "rd_gi", type: "itinerary", level: 0, distance: 60, points: [{ x: 300, y: 300 }, { x: 1500, y: 900 }] }]);
    window.setTrackingTimeline([{ t: n - 9000, x: 300, y: 300, type: "start" },
      { t: n - 1000, x: t[0], y: t[1], type: "stop" }], n - 9000);
    window._ktaRuntimeFilters.structTypes = new Set(["pilier-1"]);
    if (Number.isInteger(a.o.niveau)) window.ktaSetActiveLevel(a.o.niveau, { source: "checkup" });
    window.map.setView(window.convertCoord(700, 600), 0, { animate: false });
    window.SessionPersist.save({ force: true });
  }, { o: o, pt: SESSION });
  await page.waitForTimeout(500);
  await page.evaluate(function () { window.afficherLoader(); });
  await page.waitForTimeout(1200);
  if (o.sansVue) {
    await page.evaluate(function () {
      Object.keys(localStorage).filter(function (k) { return k.indexOf(window.KtaVuePlan.PREFIXE) === 0; })
        .forEach(function (k) { localStorage.removeItem(k); });
    });
  }
}

// « Session précédente restaurée » : l'utilisateur touche « Continuer », ce qui n'est pas un geste sur la carte.
function continuer(page) { return page.locator('#kta-session-modal [data-action="keep"]').click({ timeout: 8000 }); }

async function aller(page, cible, duree, pendant) {
  await page.evaluate(function (c) {
    const j = window.__j, I = window.InterPlanLinks, avant = I.onPlanLoaded;
    Object.assign(j, { arrivee: null, fiche: null, hors: [], cible: c, vue: false });
    I.onPlanLoaded = function () {
      j.arrivee = performance.now();
      I.onPlanLoaded = avant;
      setTimeout(function () { j.vue = true; }, 0);   // le premier recentrage sur la cible suit l'arrivée
      return avant.apply(this, arguments);
    };
    I.goTo(window.PlanRegistry.getAll()[0].id, { x: c.x, y: c.y, level: c.level, tag: c.tags[0], uid: c.uid, fiche: true },
      { confirm: false });
  }, cible);
  await attendre(page, function () { return window.__j.arrivee !== null; }, 90000, 50);
  if (pendant) await pendant();
  await page.waitForTimeout(duree);
  return page.evaluate(function (c) {
    const j = window.__j, r = document.querySelector("#map .leaflet-popup .kta-popup-point");
    const p = window.map.latLngToContainerPoint(window.convertCoord(c.x, c.y)), s = window.map.getSize(), ce = window.map.getCenter();
    return { delai: j.fiche === null ? null : Math.round(j.fiche - j.arrivee), hors: j.hors,
      ouverte: r ? (r.querySelector("b") || {}).textContent : null, niveau: window.APP_CONFIG.activeLevel,
      visible: p.x >= 0 && p.y >= 0 && p.x <= s.x && p.y <= s.y, ecart: Math.round(Math.hypot(p.x - s.x / 2, p.y - s.y / 2)),
      centre: [Math.round(ce.lng), Math.round(window.APP_CONFIG.imageHeight - ce.lat)],
      restaure: { roads: window.getRoads().length, points: window.getEditorPoints().length,
        trace: window.getTrackingTimeline().length } };
  }, cible);
}

function juger(lib, r, cible, plafond) {
  verif(lib + " : session restaurée (2 tracés dont l'itinéraire, 1 point, trace du tracker)",
    r.restaure.roads === 2 && r.restaure.points === 1 && r.restaure.trace >= 2, r.restaure);
  verif(lib + " : fiche ouverte " + r.delai + " ms après l'arrivée (≤ " + plafond + ")", r.delai !== null && r.delai <= plafond, r);
  verif(lib + " : la fiche du point est encore là, point à l'écran, niveau " + cible.level + " actif",
    String(r.ouverte).indexOf(cible.nom) >= 0 && r.visible && r.niveau === cible.level, r);
  verif(lib + " : la carte n'a jamais quitté la cible", r.hors.length === 0, r.hors);
}

async function neuf(nav) {
  const ctx = await nav.newContext({ viewport: { width: 1024, height: 768 }, serviceWorkers: "block" });
  await routes(ctx);
  const page = await ctx.newPage();
  page.on("pageerror", function (e) { pb("erreur de page : " + e); });
  await page.addInitScript(preparer, LS_PREGATES);
  _retard = 0;
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await accueil(page);
  return { ctx: ctx, page: page };
}

async function jouer(nav, moteur) {
  const cas = [
    { lib: "A. calque du plan", cible: CIBLE, plafond: 1000 },
    { lib: "B. processeur ralenti × 6, page rechargée", cible: CIBLE, plafond: 2500, lent: 6 },
    { lib: "C. sans vue laissée, tracker près du départ", cible: CIBLE, plafond: 1000,
      visite: { sansVue: true, tracker: [W / 2 + 200, H / 2 + 100] } },
    { lib: "D. calque servi 4 s plus tard", cible: CIBLE, plafond: 6000, retard: 4000,
      pendant: continuer },
    { lib: "E. point de session", cible: SESSION, plafond: 1000 }
  ];
  for (const c of cas) {
    if (c.lent && moteur !== "chromium") continue;   // ralentissement par CDP : Chromium seul
    const t = await neuf(nav);
    try {
      await visiter(t.page, c.visite || {});
      if (c.lent) {
        await t.page.reload({ waitUntil: "domcontentloaded" });
        await accueil(t.page);
        const cdp = await t.ctx.newCDPSession(t.page);
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: c.lent });
      }
      _retard = c.retard || 0;
      const r = await aller(t.page, c.cible, 5000 + (c.retard || 0) + (c.lent ? 4000 : 0),
        c.pendant && function () { return c.pendant(t.page); });
      if (CAPTURES) await t.page.screenshot({ path: require("path").join(CAPTURES, moteur + "-" + c.lib[0] + ".png") });
      juger(c.lib, r, c.cible, c.plafond);
    } finally { await t.ctx.close(); }
  }

  let t = await neuf(nav);
  try {
    await visiter(t.page, {});
    _retard = 3000;
    const r = await aller(t.page, CIBLE, 5500, async function () {
      await continuer(t.page);
      await t.page.waitForTimeout(700);
      await t.page.mouse.move(500, 400);
      await t.page.mouse.down();
      await t.page.mouse.move(300, 300, { steps: 5 });
      await t.page.mouse.move(200, 250, { steps: 5 });
      await t.page.waitForTimeout(300);   // sans élan
      await t.page.mouse.up();
    });
    verif("F. carte déplacée par l'utilisateur (écart " + r.ecart + " px) : ni recentrée, ni fiche imposée",
      r.ecart > 200 && r.ouverte === null, r);
  } finally { await t.ctx.close(); }

  t = await neuf(nav);
  try {
    await visiter(t.page, { niveau: HAUT.level });
    _retard = 700;
    const r = await aller(t.page, CIBLE0, 4500);
    verif("G. niveau laissé (4) connu du seul calque : le niveau 0 de la cible reste actif, sa fiche ouverte",
      r.niveau === 0 && String(r.ouverte).indexOf(CIBLE0.nom) >= 0, r);
  } finally { await t.ctx.close(); }
}

(async function main() {
  try {
    for (const m of moteurs()) {
      _prefixe = "[" + m + "] ";
      console.log("\n══ Moteur : " + m + " ══");
      const nav = await lancerMoteur(m);
      if (!nav) { pb("moteur absent : rien n'a été vérifié"); continue; }
      try { await jouer(nav, m); }
      catch (err) { pb("exception : " + (err && err.message)); }
      finally { await nav.close(); }
    }
  } finally {
    server.close();
    console.log(problemes.length ? "\n❌ CHECKUP ROUGE — " + problemes.length + " problème(s)\n  " + problemes.join("\n  ")
      : "\n🎉 CHECKUP VERT — « Ouvrir le plan sur ce point » : fiche tout de suite, la session ne gagne jamais.");
    process.exit(problemes.length ? 1 : 0);
  }
})();
