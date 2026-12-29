#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-accueil-structures.js — un plan aux milliers de structures sur la carte de l'accueil
// =====================================================================
// Deux plans serveur fictifs servis par interception (rien lu dans data/) : 3 000 structures (piliers, murs, fronts,
// arcs), tracés et zones ; le second couvre le premier. Le travail est BORNÉ en nombre d'éléments et de dessins,
// jamais en durée (osmHomePreview.js > _creerToile) :
//   A1 une toile par plan, aucun élément de page par objet · A2 déplacer la carte ne redessine rien, la fin du geste une
//   fois · A3 un zoom : deux dessins au plus · A4 structures coupées puis remises : deux dessins au plus chacun, image
//   retrouvée au pixel · A5 « Épaisseur des traits » : un seul dessin ;
//   B1 mur sous le pilier et le front de son niveau, arc rayé, couleur de la légende du plan · B2 zone inaccessible
//   hachurée · B3 un POI passe devant les objets de son plan, tout en haut de la carte et après un déplacement ;
//   C1 plan du dessous touchable à travers la toile du dessus · C2 ordre de pile sur les panes, opacité sur les tuiles
//   seules · C3 plan hors de la vue ou tout coupé : toile de 0 px, redessinée au retour · C4 surface des toiles bornée ;
//   D1 vue tournée : la toile suit et couvre les coins ;
//   E1 aucune ligne sombre entre deux tuiles du fond, au repos et vue tournée, écran à 2 points et à 1 point par pixel ·
//   E2 app installée en fenêtre d'iPadOS : le titre laisse la place des pastilles du système, et ne bouge pas en plein
//   écran ni sur un ordinateur (⚠️ iPad imité : la place réelle des pastilles n'est vérifiable que sur l'appareil).
// Chromium puis WebKit (KTA_MOTEURS), format iPad. Captures dans $ACCST_SHOTS si fourni.
// ACCST_SEUL=1 : la partie E seule.
// Usage : node scripts/smoke/checkup-accueil-structures.js   (SMOKE_PORT pour une copie de travail)
"use strict";

const path = require("path");
const { moteurs, lancerMoteur } = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");
const { pngUni } = require("./planV2Fictif.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const SHOTS = process.env.ACCST_SHOTS || null;
const W = 6000, H = 4500, DEG = 2e-6, N = 3000;
const CALAGE = { pointA: { x: 0, y: 0, lat: 0.004, lng: 0.001 },
                 pointB: { x: W, y: H, lat: 0.004 - H * DEG, lng: 0.001 + W * DEG } };
const LS = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1",
  "myktamap_osm_view_opt_in": "1",
  "myktamap_osm_mode_perf_seen_v1": "1",
  "myktamap_kmz_calib_server_fictif-st-a": JSON.stringify(CALAGE),
  "myktamap_kmz_calib_server_fictif-st-b": JSON.stringify(CALAGE)
};
// PNG 1 × 1 blanc : fonds de carte et image du plan, rien de sortant.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/////wAJ+wP9BUNFygAAAABJRU5ErkJggg==",
  "base64");

const problemes = [];
let moteurCourant = "";
function verif(lib, cond, detail) {
  if (cond) { console.log("  ✅ " + lib); return; }
  problemes.push("[" + moteurCourant + "] " + lib);
  console.log("  ❌ " + lib + (detail === undefined ? "" : " — " + JSON.stringify(detail)));
}

const carre = function (x, y, c) { return [{ x: x, y: y }, { x: x + c, y: y }, { x: x + c, y: y + c }, { x: x, y: y + c }]; };
// Témoins, à l'écart de la grille (y < 1000) ; le mur est déclaré APRÈS le pilier et le front qu'il touche.
const TEMOINS = [
  { type: "pilier-1", level: 0, points: carre(1000, 200, 400) },
  { type: "front-2", level: 0, points: [{ x: 1800, y: 400 }, { x: 2600, y: 400 }] },
  { type: "mur", level: 0, points: carre(1200, 200, 1400) },
  { type: "arc", level: 0, points: [{ x: 3200, y: 100 }, { x: 3200, y: 900 }] }
];
function calque(id) {
  if (id === "fictif-st-b") {
    return { data: [{ id: "b1", uid: "ub1", nom: "Point du dessus", x: 5500, y: 300, level: 0, tags: ["info"] }],
      roads: [], zones: [{ id: "zb", uid: "zub", type: "eau", level: 0, points: [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H },
        { x: 0, y: H }] }], structures: [] };
  }
  const s = [];
  for (let i = 0; i < N - TEMOINS.length; i++) {
    const x = 100 + (i % 75) * 75, y = 1100 + Math.floor(i / 75) * 80;
    s.push(i % 5 === 4 ? { type: "front-1", level: 0, points: [{ x: x, y: y }, { x: x + 50, y: y + 30 }, { x: x + 60, y: y }] }
      : { type: ["pilier-1", "pilier-2", "mur", "pilier-1"][i % 5], level: 0, points: carre(x, y, 40) });
  }
  return { data: [{ id: "a1", uid: "ua1", nom: "Point du dessous", x: 4500, y: 500, level: 0, tags: ["info"] }],
    roads: Array.from({ length: 40 }, function (_, i) {
      return { id: "r" + i, uid: "ur" + i, type: "principal", level: 0, points: [{ x: 100, y: 1090 + i * 80 }, { x: 5900, y: 1090 + i * 80 }] };
    }),
    zones: [{ id: "z1", uid: "uz1", type: "inaccessible", level: 0, points: carre(3600, 150, 600) }],
    structures: s.concat(TEMOINS) };
}
function config(id) {
  return { plan: { name: id === "fictif-st-a" ? "Plan fictif dense" : "Plan fictif du dessus", version: "V1", imageWidth: W,
      imageHeight: H, baseImage: "data/base.png", multiLevel: true },
    customLegend: id === "fictif-st-a" ? { colors: { "structures.pilier-1": "#00aa55" } } : undefined,
    dataLayers: [{ id: "c", label: "Calque fictif", file: "data/c.json", visible: true }],
    iconsEmbarquees: [], tracking: { startX: 10, startY: 10, scale: 10 } };
}
async function routes(ctx) {
  await ctx.route("**/*", function (route) {
    const u = new URL(route.request().url()), json = function (o) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
    };
    if (u.hostname !== "127.0.0.1") {
      return route.fulfill({ status: 200, contentType: "image/png", headers: { "access-control-allow-origin": "*" }, body: PNG });
    }
    if (u.pathname === "/data/index.json") {
      return json({ plans: ["fictif-st-a", "fictif-st-b"].map(function (id) {
        return { id: id, path: "data/" + id, name: config(id).plan.name, multiLevel: true };
      }) });
    }
    const m = /^\/data\/(fictif-st-[ab])\/(.+)$/.exec(u.pathname);
    if (!m) return u.pathname.indexOf("/data/") === 0 ? route.fulfill({ status: 404, body: "" }) : route.continue();
    if (m[2] === "plan-config.json") return json(config(m[1]));
    if (/c\.json$/.test(m[2])) return json(calque(m[1]));
    return route.fulfill({ status: 404, body: "" });
  });
}

// ── Dans la page ──
// Dessins COMPLETS d'un renderer de plan : passages de L.Canvas ET de L.SVG (un `_updatePoly` par objet en SVG).
function instrumenter(ls) {
  for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* stockage refusé */ } }
  window.__d = { toile: 0, svg: 0 };
  const iv = setInterval(function () {
    if (!window.L || !L.Map) return;
    clearInterval(iv);
    L.Map.addInitHook(function () { if (this.getContainer().id === "ktaOsmHomeMap") window.__acc = this; });
    const plan = function (r) { return /^ktaOsmPlan_/.test((r.options && r.options.pane) || ""); };
    const dC = L.Canvas.prototype._draw, dS = L.SVG.prototype._updatePoly;
    L.Canvas.prototype._draw = function () { if (plan(this) && this._drawFirst) window.__d.toile++; return dC.apply(this, arguments); };
    L.SVG.prototype._updatePoly = function () { if (plan(this)) window.__d.svg++; return dS.apply(this, arguments); };
  }, 1);
}
function relever() {
  const m = window.__acc, o = { plans: {}, d: Object.assign({}, window.__d), z: m.getZoom() };
  document.querySelectorAll("#ktaOsmHomeMap [class*='leaflet-ktaOsmPlan_server_fictif-st-']").forEach(function (p) {
    const id = /fictif-st-([ab])-pane/.exec(p.className);
    if (!id) return;
    const t = p.querySelector("canvas");
    o.plans[id[1]] = { elements: p.querySelectorAll("*").length, chemins: p.querySelectorAll("path").length,
      toiles: p.querySelectorAll("canvas").length, px: t ? t.width * t.height : 0, z: Number(p.style.zIndex),
      op: getComputedStyle(p).opacity };
  });
  return o;
}
// Couleurs [r, v, b, a] de la toile du plan `id` au point (x, y) du plan ; `cote` > 1 : un carré autour (trait fin).
// null hors de la toile.
function couleur(a) {
  const m = window.__acc, t = document.querySelector("#ktaOsmHomeMap .leaflet-ktaOsmPlan_server_fictif-st-" + a.id + "-pane > canvas");
  if (!t || !t.width) return null;
  const p = m.latLngToContainerPoint([0.004 - a.y * 2e-6, 0.001 + a.x * 2e-6]), r = m.getContainer().getBoundingClientRect(), q = t.getBoundingClientRect();
  const x = Math.round((r.left + p.x - q.left) * t.width / q.width), y = Math.round((r.top + p.y - q.top) * t.height / q.height);
  if (x < 0 || y < 0 || x >= t.width || y >= t.height) return null;
  const n = a.cote || 1, d = t.getContext("2d").getImageData(x - (n >> 1), y - (n >> 1), n, n).data, out = [];
  for (let i = 0; i < d.length; i += 4) out.push([d[i], d[i + 1], d[i + 2], d[i + 3]]);
  return n === 1 ? out[0] : out;
}
// Glissé d'un pas par image : le nombre de dessins PENDANT le geste, puis après.
function glisser(n) {
  return new Promise(function (fin) {
    const m = window.__acc, el = m.getContainer(), r = el.getBoundingClientRect(), av = Object.assign({}, window.__d);
    let x = r.left + r.width / 2, y = r.top + r.height / 2, i = 0;
    const ev = function (t, c) {
      c.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: 1, detail: 1 }));
    };
    ev("mousedown", el);
    const pas = function () {
      if (i++ < n) { x += i % 20 < 10 ? 5 : -5; y += i % 30 < 15 ? 4 : -4; ev("mousemove", document.body); return requestAnimationFrame(pas); }
      const pendant = { toile: window.__d.toile - av.toile, svg: window.__d.svg - av.svg };
      ev("mouseup", document.body);
      setTimeout(function () {
        fin({ pendant: pendant, apres: { toile: window.__d.toile - av.toile - pendant.toile, svg: window.__d.svg - av.svg - pendant.svg } });
      }, 1200);
    };
    requestAnimationFrame(pas);
  });
}
async function dessins(page, geste, attente) {
  const av = (await page.evaluate(relever)).d;
  await geste();
  await page.waitForTimeout(attente || 1200);
  const ap = (await page.evaluate(relever)).d;
  return { toile: ap.toile - av.toile, svg: ap.svg - av.svg };
}
// Bascule d'une catégorie (modale « Plans & filtres »), comme un doigt.
function basculer(page, cats) {
  return page.evaluate(async function (cats) {
    const dodo = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    document.getElementById("ktaOsmHomeFiltersBtn").click();
    await dodo(300);
    for (const c of cats) { document.querySelector('[data-gcat="' + c + '"]').click(); await dodo(60); }
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await dodo(300);
  }, cats);
}
const cadrer = function (page, x, y, z) {
  return page.evaluate(function (a) {
    window.__acc.setView([0.004 - a.y * 2e-6, 0.001 + a.x * 2e-6], a.z, { animate: false });
  }, { x: x, y: y, z: z });
};
const empreinte = function (page) {
  return page.evaluate(function () {
    const t = document.querySelector("#ktaOsmHomeMap .leaflet-ktaOsmPlan_server_fictif-st-a-pane > canvas");
    if (!t || !t.width) return null;
    const d = t.getContext("2d").getImageData(0, 0, t.width, t.height).data;
    let h = 0, n = 0;
    for (let i = 3; i < d.length; i += 4) { if (d[i]) n++; h = (h * 31 + d[i] + d[i - 1] * 3 + d[i - 3] * 7) | 0; }
    return { h: h, n: n };
  });
};

async function suite(nav) {
  const ctx = await nav.newContext({ viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, serviceWorkers: "block" });
  await routes(ctx);
  const page = await ctx.newPage(), erreurs = [];
  page.on("pageerror", function (e) { erreurs.push(String(e)); });
  await page.addInitScript(instrumenter, LS);
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#splashOverlay", { state: "detached", timeout: 60000 }).catch(function () {});
  await attendre(page, function () { return !!window.__acc && !!window.PlanRegistry && window.PlanRegistry.getAll().length >= 2; }, 30000);
  await page.evaluate(function () {
    const b = document.getElementById("kta-alert-ok");
    if (b) b.click();
    window.OsmHomePreview.selectPlan("server_fictif-st-a");
  });
  await attendre(page, function () {
    return !!document.querySelector("#ktaOsmHomeMap .leaflet-ktaOsmPlan_server_fictif-st-a-pane .leaflet-marker-icon");
  }, 30000);
  await page.evaluate(function () { window.OsmHomePreview.openFullScreen(); });
  await page.waitForTimeout(1500);
  await cadrer(page, W / 2, H / 2, 17);
  await page.waitForTimeout(1000);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, moteurCourant + "-dense.png") });

  console.log("— A : travail borné, " + N + " structures —");
  const a1 = await page.evaluate(relever);
  verif("A1 une toile pour le plan, moins de 40 éléments de page", a1.plans.a && a1.plans.a.toiles === 1 && a1.plans.a.chemins === 0 &&
    a1.plans.a.elements < 40, a1.plans);
  const a2 = await page.evaluate(glisser, 60);
  verif("A2 aucun dessin pendant un glissé de 60 images", a2.pendant.toile === 0 && a2.pendant.svg === 0, a2);
  verif("A2 un seul dessin à la fin du geste (deux avec l'élan)", a2.apres.toile >= 1 && a2.apres.toile <= 2 && a2.apres.svg === 0, a2);
  const zoomer = function (d) { return page.evaluate(function (d) { window.__acc.setZoom(window.__acc.getZoom() + d); }, d); };
  const a3 = await dessins(page, function () { return zoomer(1); });
  verif("A3 zoom : deux dessins au plus", a3.toile >= 1 && a3.toile <= 2 && a3.svg === 0, a3);
  await zoomer(-1);
  await page.waitForTimeout(1000);
  await cadrer(page, W / 2, H / 2, 17);
  await page.waitForTimeout(800);
  const e0 = await empreinte(page);
  const a4 = await dessins(page, function () { return basculer(page, ["struct"]); });
  const e1 = await empreinte(page);
  const a4b = await dessins(page, function () { return basculer(page, ["struct"]); });
  verif("A4 structures coupées puis remises : deux dessins au plus chacun", a4.toile >= 1 && a4.toile <= 2 && a4b.toile >= 1 &&
    a4b.toile <= 2 && a4.svg + a4b.svg === 0, { couper: a4, remettre: a4b });
  verif("A4 structures coupées : elles quittent l'image", !!(e0 && e1 && e1.n < e0.n * 0.7), { avant: e0, sans: e1 });
  const a5 = await dessins(page, function () { return page.evaluate(function () { window.KtaEpaisseurTraits.poser(2); }); }, 600);
  verif("A5 « Épaisseur des traits » : un seul dessin", a5.toile === 1 && a5.svg === 0, a5);
  const e2 = await empreinte(page);
  verif("A5 les traits s'épaississent", !!(e0 && e2 && e2.n > e0.n), { avant: e0, epais: e2 });
  await page.evaluate(function () { window.KtaEpaisseurTraits.poser(1); });
  await page.waitForTimeout(600);

  console.log("— B : même dessin —");
  await cadrer(page, 2600, 500, 18);
  await page.waitForTimeout(1000);
  const c = function (x, y, cote) { return page.evaluate(couleur, { x: x, y: y, id: "a", cote: cote }); };
  const pil = await c(1300, 400), mur = await c(1500, 1000), front = await c(2200, 400, 15);
  verif("B1 pilier au-dessus du mur, à la couleur de la légende du plan (vert)", !!pil && pil[1] > 120 && pil[2] < 130 && pil[0] < 60, pil);
  verif("B1 mur seul : bleu", !!mur && mur[2] > 100 && mur[1] < 90, mur);
  verif("B1 front au-dessus du mur (orange)", !!front && front.some(function (q) { return q[0] > 200 && q[1] > 110 && q[2] < 90; }),
    front && front.length);
  const arc = (await c(3200, 500, 41)) || [];
  verif("B1 arc rayé de rouge sur bleu", arc.some(function (q) { return q[0] > 150 && q[2] < 80; }) &&
    arc.some(function (q) { return q[2] > 90 && q[0] < 90; }), arc.length);
  const raies = [];
  for (let x = 3700; x < 4100; x += 3) { const q = await c(x, 450); if (q) raies.push(q[0]); }
  verif("B2 zone inaccessible hachurée", raies.length > 50 && Math.max.apply(null, raies) - Math.min.apply(null, raies) > 50,
    { min: Math.min.apply(null, raies), max: Math.max.apply(null, raies) });
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, moteurCourant + "-temoins.png") });

  // Le POI tout en haut de la vue posée, puis amené de plus haut par un déplacement (hauteur de calque négative).
  const b3 = [];
  for (const dy of [0, 300]) {
    await page.evaluate(function (dy) {
      const m = window.__acc;
      const p = m.project([0.004 - 500 * 2e-6, 0.001 + 4500 * 2e-6], 18);
      m.setView(m.unproject(p.add([0, m.getSize().y / 2 - 40 + dy]), 18), 18, { reset: true });
      if (dy) m.panBy([0, -dy], { animate: false });
    }, dy);
    await page.waitForTimeout(500);
    b3.push(await page.evaluate(function () {
      const p = document.querySelector("#ktaOsmHomeMap .leaflet-ktaOsmPlan_server_fictif-st-a-pane");
      const i = p.querySelector(".leaflet-marker-icon"), t = p.querySelector("canvas");
      const z = function (e) { return Number(getComputedStyle(e).zIndex) || 0; };
      const r = i.getBoundingClientRect(), c = window.__acc.getContainer().getBoundingClientRect();
      return { poi: z(i), toile: z(t), haut: Math.round(r.top - c.top) };
    }));
  }
  verif("B3 POI devant les objets de son plan, tout en haut de la carte",
    b3.every(function (q) { return q.haut >= 0 && q.haut < 60 && q.poi > q.toile; }), b3);

  console.log("— C : plans superposés —");
  await page.evaluate(async function () {
    const dodo = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    document.getElementById("ktaOsmHomeFiltersBtn").click();
    await dodo(300);
    const s = document.getElementById("ktaOsmMultiAdd");
    s.value = "server_fictif-st-b";
    s.dispatchEvent(new Event("change", { bubbles: true }));
    await dodo(1500);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  await cadrer(page, W / 2, H / 2, 17);
  await page.waitForTimeout(1200);
  const c1 = await page.evaluate(relever);
  verif("C2 deux toiles, le plan ajouté au-dessus, opacité jamais sur le pane", !!(c1.plans.a && c1.plans.b) && c1.plans.b.z > c1.plans.a.z &&
    c1.plans.a.op === "1" && c1.plans.b.op === "1" && c1.plans.b.toiles === 1 && c1.plans.b.px > 0, c1.plans);
  const pos = await page.evaluate(function () {
    const i = document.querySelector("#ktaOsmHomeMap .leaflet-ktaOsmPlan_server_fictif-st-a-pane .leaflet-marker-icon").getBoundingClientRect();
    return { x: i.left + i.width / 2, y: i.top + i.height / 2 };
  });
  await page.mouse.click(pos.x, pos.y);
  await page.waitForTimeout(800);
  const fiche = await page.evaluate(function () {
    const p = document.querySelector("#ktaOsmHomeMap .leaflet-popup, .kta-fiche-fenetre");
    return p ? p.textContent : "";
  });
  verif("C1 le POI du plan du dessous s'ouvre à travers la toile du dessus", /Point du dessous/.test(fiche), fiche.slice(0, 80));
  await page.evaluate(function () { window.__acc.closePopup(); });
  verif("C4 chaque toile sous la surface qu'accepte Safari", c1.plans.a.px <= 16777216 && c1.plans.b.px <= 16777216, c1.plans);
  await cadrer(page, W * 6, H / 2, 17);
  await page.waitForTimeout(1000);
  const c3 = await page.evaluate(relever);
  verif("C3 plans hors de la vue : toiles de 0 px", c3.plans.a.px === 0 && c3.plans.b.px === 0, c3.plans);
  await cadrer(page, W / 2, H / 2, 17);
  await page.waitForTimeout(1000);
  await basculer(page, ["struct", "roads", "zones"]);
  await page.waitForTimeout(800);
  const c3b = await page.evaluate(relever);
  await basculer(page, ["struct", "roads", "zones"]);
  await page.waitForTimeout(800);
  const c3c = await page.evaluate(relever), retour = await c(1000 + 150, 300);
  verif("C3 tout coupé : toiles de 0 px, redessinées au retour", c3b.plans.a.px === 0 && c3b.plans.b.px === 0 && c3c.plans.a.px > 0 &&
    !!retour && retour[3] > 100, { coupe: c3b.plans, retour: c3c.plans, pilier: retour });

  console.log("— D : vue tournée —");
  await cadrer(page, W / 2, H / 2, 19);
  await page.waitForTimeout(800);
  const plat = await page.evaluate(relever);
  await page.evaluate(function () { window.OsmHomePreview.getRotation().setManuel(45); });
  await page.waitForTimeout(1200);
  const d1 = await page.evaluate(function () {
    const t = document.querySelector("#ktaOsmHomeMap .leaflet-ktaOsmPlan_server_fictif-st-a-pane > canvas"), m = window.__acc;
    const q = t.getBoundingClientRect(), r = m.getContainer().getBoundingClientRect();
    return { bearing: window.OsmHomePreview.getRotation().getBearing(), px: t.width * t.height,
      couvre: q.left <= r.left + 1 && q.top <= r.top + 1 && q.right >= r.right - 1 && q.bottom >= r.bottom - 1 };
  });
  verif("D1 vue tournée : toile élargie, bornée, elle couvre l'écran", d1.bearing !== 0 && d1.couvre && d1.px > plat.plans.a.px &&
    d1.px <= 16777216, { d1: d1, plat: plat.plans.a.px });
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, moteurCourant + "-tournee.png") });

  verif("aucune erreur de page", erreurs.length === 0, erreurs.slice(0, 3));
  await ctx.close();
}

const TUILE = pngUni(256, 235, 235, 235);
// Page au format iPad 13 pouces, carte en grand ouverte. `o` : fenetre, ecran, densite, ipad (faux iPad, app installée).
async function ouvrirGrand(nav, o) {
  const ctx = await nav.newContext({ viewport: o.fenetre, screen: o.ecran, deviceScaleFactor: o.densite || 2, hasTouch: true,
    serviceWorkers: "block" });
  await routes(ctx);
  // Tuile à sa vraie taille : agrandie depuis 1 × 1, ses bords seraient fondus par le navigateur, pas par la carte.
  await ctx.route(function (u) { return u.hostname !== "127.0.0.1"; }, function (route) {
    return route.fulfill({ status: 200, contentType: "image/png", headers: { "access-control-allow-origin": "*" }, body: TUILE });
  });
  const page = await ctx.newPage();
  await page.addInitScript(instrumenter, LS);
  if (o.ipad) {
    await page.addInitScript(function (e) {
      const poser = function (q, k, v) { Object.defineProperty(q, k, { configurable: true, get: function () { return v; } }); };
      poser(navigator, "platform", "MacIntel"); poser(navigator, "maxTouchPoints", 5); poser(navigator, "standalone", true);
      poser(screen, "width", e.width); poser(screen, "height", e.height);
    }, o.ecran);
  }
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#splashOverlay", { state: "detached", timeout: 60000 }).catch(function () {});
  await attendre(page, function () { return !!window.__acc && !!window.PlanRegistry && window.PlanRegistry.getAll().length >= 2; }, 30000);
  await page.evaluate(function () {
    const b = document.getElementById("kta-alert-ok");
    if (b) b.click();
    window.OsmHomePreview.openFullScreen();
  });
  await page.waitForTimeout(1200);
  return { ctx: ctx, page: page };
}
// Pixels sombres du fond seul (tuiles grises unies, tout le reste masqué).
async function lignesSombres(page) {
  const c = await page.evaluate(function () {
    const r = window.__acc.getContainer().getBoundingClientRect();
    return { x: Math.ceil(r.x) + 1, y: Math.ceil(r.y) + 1, width: Math.floor(r.width) - 3, height: Math.floor(r.height) - 3 };
  });
  const png = await page.screenshot({ clip: c });
  return page.evaluate(async function (b64) {
    const im = new Image();
    im.src = "data:image/png;base64," + b64;
    await im.decode();
    const t = document.createElement("canvas");
    t.width = im.width; t.height = im.height;
    const g = t.getContext("2d");
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, t.width, t.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 232) n++;
    return n;
  }, png.toString("base64"));
}
function titre(page) {
  return page.evaluate(function () {
    const t = document.querySelector("#ktaOsmHomeBox .loader-section-titre").getBoundingClientRect();
    const c = document.getElementById("ktaOsmHomeFullBtn").getBoundingClientRect();
    return { gauche: Math.round(t.left), droite: Math.round(t.right), croix: Math.round(c.left) };
  });
}
async function suiteFenetre(nav) {
  console.log("— E : fond de carte et fenêtre d'iPad —");
  const ecran = { width: 1032, height: 1376 };   // iPadOS rend toujours les dimensions en portrait
  for (const densite of [2, 1]) {
    const { ctx, page } = await ouvrirGrand(nav, { fenetre: { width: 1376, height: 1032 }, ecran: ecran, densite: densite });
    await page.addStyleTag({ content: "#ktaOsmHomeMap .leaflet-control-container, #ktaOsmHomeMap .leaflet-rotate-pane " +
      ".leaflet-overlay-pane, #ktaOsmHomeMap .leaflet-overlay-pane, #ktaOsmHomeMap .leaflet-marker-pane, " +
      "#ktaOsmHomeMap [class*='ktaOsmPlan'], .kta-toast { visibility: hidden !important; }" });
    await cadrer(page, W / 2, H / 2, 16);
    await page.waitForTimeout(1000);
    const repos = await lignesSombres(page);
    if (SHOTS && densite === 2) await page.screenshot({ path: path.join(SHOTS, moteurCourant + "-ipad13-tuiles.png") });
    verif("E1 écran ×" + densite + ", au repos : aucune ligne sombre entre les tuiles", repos === 0, repos);
    await page.evaluate(function () { window.OsmHomePreview.getRotation().setManuel(17); });
    await page.waitForTimeout(1500);
    const tournee = await lignesSombres(page);
    if (SHOTS && densite === 2) await page.screenshot({ path: path.join(SHOTS, moteurCourant + "-ipad13-tuiles-tournee.png") });
    verif("E1 écran ×" + densite + ", vue tournée : aucune ligne sombre entre les tuiles", tournee === 0, tournee);
    await ctx.close();
  }
  const PASTILLES = 76;   // largeur relevée sur des captures d'iPadOS 26, voir docs/architecture/vue-osm.md
  const ipad = await ouvrirGrand(nav, { fenetre: { width: 1376, height: 1032 }, ecran: ecran, ipad: true });
  const plein = await titre(ipad.page);
  if (SHOTS) await ipad.page.screenshot({ path: path.join(SHOTS, moteurCourant + "-ipad13-plein.png") });
  await ipad.page.setViewportSize({ width: 1000, height: 760 });
  await ipad.page.waitForTimeout(500);
  const fen = await titre(ipad.page);
  if (SHOTS) await ipad.page.screenshot({ path: path.join(SHOTS, moteurCourant + "-ipad13-fenetre.png") });
  await ipad.page.setViewportSize({ width: 390, height: 760 });
  await ipad.page.waitForTimeout(500);
  const etroite = await titre(ipad.page);
  if (SHOTS) await ipad.page.screenshot({ path: path.join(SHOTS, moteurCourant + "-ipad13-fenetre-390.png") });
  await ipad.page.setViewportSize({ width: 1032, height: 1376 });
  await ipad.page.waitForTimeout(500);
  const portrait = await titre(ipad.page);
  await ipad.ctx.close();
  const pc = await ouvrirGrand(nav, { fenetre: { width: 1000, height: 760 }, ecran: { width: 1920, height: 1080 } });
  const ordi = await titre(pc.page);
  await pc.ctx.close();
  const m = { plein: plein, fenetre: fen, etroite: etroite, portrait: portrait, ordinateur: ordi };
  verif("E2 fenêtre d'iPad : titre hors des pastilles, sans toucher la croix (1000 et 390 px)", fen.gauche >= PASTILLES &&
    etroite.gauche >= PASTILLES && etroite.droite <= etroite.croix, m);
  verif("E2 plein écran (paysage, portrait) et ordinateur : titre à sa place", plein.gauche < 40 && portrait.gauche < 40 &&
    ordi.gauche < 40, m);
}

(async function main() {
  try {
    for (const nom of moteurs()) {
      moteurCourant = nom;
      console.log("\n══ Moteur : " + nom + " ══");
      const nav = await lancerMoteur(nom);
      if (!nav) { verif("moteur absent : rien n'a été vérifié", false); continue; }
      try { if (!process.env.ACCST_SEUL) await suite(nav); await suiteFenetre(nav); }
      catch (err) { verif("exception du harnais", false, String(err && err.message)); }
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
  console.log("🎉 CHECKUP VERT — carte de l'accueil : des milliers de structures, une toile par plan, dessins comptés.");
  process.exit(0);
})();
