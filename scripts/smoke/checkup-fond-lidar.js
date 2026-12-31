#!/usr/bin/env node
/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */
/* eslint-disable no-console */
// checkup-fond-lidar.js — checkup de release du fond « IGN – relief LiDAR » (js/fondsCarte.js, js/fondOsmPlan.js), sur la carte
// de l'accueil et sous un plan calé, sous Chromium et WebKit. Relevé fictif calé EN MÉMOIRE ; tuiles FABRIQUÉES ici
// (page.route), avec les trois réponses du vrai serveur hors relevé : 404, tuile transparente, tuile à moitié vide.
// 🩸 Service worker bloqué, sinon page.route ne voit pas la page.
// L1 choisi à l'accueil : dernier de la liste, couche, crédit, phrase sous le sélecteur ; retenu au rechargement ; retour à OSM.
// L2 zoom 19 : la tuile 18 agrandie, jamais de tuile 19 demandée, aucun trou à l'écran.
// L3 hors relevé : OSM à la place ou dessous, une demande par tuile et par service, crédit OSM ; tout en panne : ni image cassée, ni boucle.
// L4 sous un plan : même choix, même phrase, OSM dessous.   L5 case décochée, incognito : zéro requête.
// L6 390 px et iPad, deux thèmes : sélecteur et phrase entiers et lisibles.
// Usage : node scripts/smoke/checkup-fond-lidar.js   (SMOKE_PORT ; KTA_MOTEURS=chromium|webkit ; PARTIE=accueil ; CAPTURES=<dossier>)
// Doc : docs/architecture/vue-osm.md (Fonds de carte)
"use strict";

const zlib = require("zlib");
const nav = require("./navigateur.js");
const attendre = require("./attendre.js");
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const CAPTURES = process.env.CAPTURES || null;
const CLE = "myktamap_fond_carte_v1", COUCHE = "IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW";
const LS = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1",
  "myktamap_osm_view_opt_in": "1"
};
const RE_OSM = /^https:\/\/tile\.openstreetmap\.org\//, RE_IGN = /^https:\/\/data\.geopf\.fr\//;
const CORS = { "access-control-allow-origin": "*" };

let moteur = "";
const problemes = [];
function verif(lib, cond, detail) {
  if (cond) { console.log("  ✅ " + lib); return; }
  problemes.push(moteur + " · " + lib);
  console.log("  ❌ " + lib + (detail !== undefined ? " — " + JSON.stringify(detail) : ""));
}

// ── Tuiles fabriquées (PNG RVBA) ──────────
const TABLE = Array.from({ length: 256 }, function (_, n) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function bloc(type, d) {
  const td = Buffer.concat([Buffer.from(type), d]), l = Buffer.alloc(4), c = Buffer.alloc(4);
  let r = 0xffffffff;
  for (const x of td) r = TABLE[(r ^ x) & 255] ^ (r >>> 8);
  l.writeUInt32BE(d.length); c.writeUInt32BE((r ^ 0xffffffff) >>> 0);
  return Buffer.concat([l, td, c]);
}
function png(couleur) {
  const N = 256, brut = Buffer.alloc((N * 4 + 1) * N), ih = Buffer.alloc(13);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Buffer.from(couleur(x, y)).copy(brut, y * (N * 4 + 1) + 1 + x * 4);
  ih.writeUInt32BE(N, 0); ih.writeUInt32BE(N, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloc("IHDR", ih), bloc("IDAT", zlib.deflateSync(brut)), bloc("IEND", Buffer.alloc(0))]);
}
const GRIS = [180, 180, 180, 255], VERT = [150, 200, 150, 255];
const TUILES = {
  plein: png(function () { return GRIS; }),
  vide: png(function () { return [0, 0, 0, 0]; }),
  moitie: png(function (x) { return x < 128 ? GRIS : [0, 0, 0, 0]; }),
  osm: png(function () { return VERT; })
};

// ── Pages ──────────
async function ouvrir(navig, o) {
  const ctx = await navig.newContext({ viewport: o.taille || { width: 1280, height: 820 }, serviceWorkers: "block" }), page = await ctx.newPage();
  const etat = { osm: [], ign: [], erreurs: [], ignRend: "plein", osmPanne: false };
  page.on("pageerror", function (e) { etat.erreurs.push(String(e)); });
  page.on("console", function (m) { if (/Clé manquante|\[FondsCarte\]/.test(m.text())) etat.erreurs.push(m.text()); });
  page.on("request", function (r) {
    if (RE_OSM.test(r.url())) etat.osm.push(r.url());
    else if (RE_IGN.test(r.url())) etat.ign.push(r.url());
  });
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { if (localStorage.getItem(k) === null) localStorage.setItem(k, ls[k]); } catch (e) { /* refusé */ } }
  }, Object.assign({}, LS, o.ls || {}));
  const rendre = function (route, corps) {
    return route.fulfill({ status: corps ? 200 : 404, contentType: "image/png", headers: CORS, body: corps || "" }).catch(function () { /* tuile abandonnée */ });
  };
  await page.route(RE_OSM, function (r) { return rendre(r, etat.osmPanne ? null : TUILES.osm); });
  await page.route(RE_IGN, function (r) { return rendre(r, new URL(r.request().url()).searchParams.get("LAYER") === COUCHE ? TUILES[etat.ignRend] : null); });
  await page.goto(BASE + "/index.html" + (o.incognito ? "?incognito=1" : ""), { waitUntil: "domcontentloaded" });
  await prete(page);
  return { ctx: ctx, page: page, etat: etat, n: function () { return etat.osm.length + etat.ign.length; } };
}
async function prete(page) {
  await attendre(page, function () { return !!window.KtaFondsCarte && !!document.getElementById("ktaOsmHomeContent"); }, 20000);
  await page.waitForSelector("#splashOverlay", { state: "detached", timeout: 25000 });
  await page.waitForTimeout(500);
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
}
async function ouvrirPlan(page) {
  await page.getByText("Relevé fictif", { exact: false }).first().click();
  await attendre(page, function () { return !!window.map && !!window.PLAN_CONFIG && !!window.PLAN_CONFIG.plan; }, 90000);
  await page.waitForTimeout(2000);
  // Calage fictif : le centre de la France, aucun lieu visé.
  await page.evaluate(function () {
    const W = window.APP_CONFIG.imageWidth, H = window.APP_CONFIG.imageHeight;
    window.PLAN_CONFIG.plan.georef = { pointA: { x: 0, y: 0, lat: 46.5, lng: 2.5 }, pointB: { x: W, y: H, lat: 46.5 - H * 2e-6, lng: 2.5 + W * 2.9e-6 }, modele: "local" };
    if (window.FondOsmPlan) window.FondOsmPlan.majBouton();
  });
}
// Carte de l'accueil, prise au vol (elle n'est exposée nulle part). 🩸 Son bouton ≡ demande un plan calé : le relevé fictif l'est.
async function surAccueil(page, zoom) {
  await ouvrirPlan(page);
  await page.evaluate(function () {
    window.KmzExport.setCalibration(window._currentLoadedPlanId, window.PLAN_CONFIG.plan.georef);
    window.afficherLoader();
  });
  await attendre(page, function () { return !!document.getElementById("ktaOsmHomeFiltersBtn") && !!document.getElementById("ktaOsmHomeAttr"); }, 30000);
  await page.waitForTimeout(500);
  await page.evaluate(function () {
    const m = L.Map.prototype.invalidateSize;
    L.Map.prototype.invalidateSize = function () { if (this.getContainer().id === "ktaOsmHomeMap") window.__carte = this; return m.apply(this, arguments); };
    document.getElementById("loaderSousSolBtn").click();
  });
  await attendre(page, function () { return !!window.__carte; }, 8000);
  await page.waitForTimeout(700);
  await aller(page, zoom);
}
async function aller(page, zoom, lon) {
  await page.evaluate(function (x) { window.__carte.setView([46.5, x[1]], x[0], { animate: false }); }, [zoom, lon || 2.5]);
  await stables(page);
}
async function stables(page) {
  await page.waitForTimeout(400);
  await attendre(page, function () { return !document.querySelector("#ktaOsmHomeMap img.leaflet-tile:not(.leaflet-tile-loaded)"); }, 10000).catch(function () { /* dit par les contrôles */ });
  await page.waitForTimeout(400);
}
async function choisir(page, id) { await page.evaluate(function (x) { window.KtaFondsCarte.choisir(x); }, id); await stables(page); }
const filtres = async function (page) {
  await page.evaluate(function () { document.getElementById("ktaOsmHomeFiltersBtn").click(); });
  await attendre(page, function () { return !!document.getElementById("ktaOsmFiltersFond"); }, 8000);
  await page.waitForTimeout(300);
};
const fermerFiltres = async function (page) { await page.evaluate(function () { document.getElementById("kta-osm-filters-close").click(); }); await page.waitForTimeout(300); };
function lireSelecteur() {
  const s = document.getElementById("ktaOsmFiltersFond"), n = document.querySelector(".kta-osm-filters-fond [data-kta-fond-note]");
  return { valeur: s.value, options: Array.from(s.options).map(function (o) { return o.value; }).join(), libelle: s.options[s.selectedIndex].textContent,
    note: n ? n.textContent : null, noteVue: !!n && n.getClientRects().length > 0 };
}
function lireCarte() {
  const l = Array.from(document.querySelectorAll("#ktaOsmHomeMap .kta-fond-carte img.leaflet-tile"));
  return {
    n: l.length, ign: l.filter(function (t) { return /data\.geopf/.test(t.src); }).length, osm: l.filter(function (t) { return /openstreetmap/.test(t.src); }).length,
    dessous: l.filter(function (t) { return /openstreetmap/.test(t.style.backgroundImage); }).length,
    largeurs: Array.from(new Set(l.map(function (t) { return Math.floor(t.getBoundingClientRect().width / 256) * 256; }))).join(),
    credit: (document.getElementById("ktaOsmHomeAttr") || {}).textContent || ""
  };
}
// Couleurs vraiment peintes sur la carte de l'accueil, en neuf points autour du centre : « gris » (LiDAR), « vert » (OSM), « rien ».
async function peint(page, sel) {
  const r = await page.evaluate(function (s) { const b = document.querySelector(s).getBoundingClientRect(); return { x: b.left, y: b.top, l: b.width, h: Math.min(b.height, window.innerHeight - b.top) }; }, sel);
  const clip = { x: r.x + r.l * 0.35, y: r.y + r.h * 0.3, width: r.l * 0.3, height: r.h * 0.3 }, img = await page.screenshot({ clip: clip });
  return page.evaluate(async function (b64) {
    const i = new Image();
    i.src = "data:image/png;base64," + b64;
    await i.decode();
    const c = document.createElement("canvas"), x = c.getContext("2d"), n = { gris: 0, vert: 0, rien: 0 };
    c.width = i.width; c.height = i.height;
    x.drawImage(i, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    for (let k = 0; k < d.length; k += 4 * 7) {
      const pres = function (t) { return Math.abs(d[k] - t[0]) < 12 && Math.abs(d[k + 1] - t[1]) < 12 && Math.abs(d[k + 2] - t[2]) < 12; };
      n[pres([180, 180, 180]) ? "gris" : pres([150, 200, 150]) ? "vert" : "rien"]++;
    }
    const tot = n.gris + n.vert + n.rien;
    return { gris: Math.round(100 * n.gris / tot), vert: Math.round(100 * n.vert / tot), rien: Math.round(100 * n.rien / tot) };
  }, img.toString("base64"));
}
const zooms = function (l) { return Array.from(new Set(l.map(function (u) { return Number(new URL(u).searchParams.get("TILEMATRIX")); }))).sort().join(); };
const doublons = function (l) { return l.length - new Set(l).size; };
async function capture(page, nom) { if (CAPTURES) await page.screenshot({ path: CAPTURES + "/" + moteur + "-fond-" + nom + ".png" }); }

// ── Scénarios ──────────
async function accueil(navig, fermer) {
  console.log("— L1 : choisi à l'accueil, retenu —");
  const s = await ouvrir(navig, {}), p = s.page;
  await surAccueil(p, 15);
  verif("fond par défaut inchangé : OSM, aucune requête IGN", (await p.evaluate(lireCarte)).osm > 0 && s.etat.ign.length === 0, s.etat.ign[0]);
  await filtres(p);
  let f = await p.evaluate(lireSelecteur);
  verif("quatre fonds, le relief LiDAR en dernier ; aucune phrase pour OSM", f.options === "osm,ign-aerien,ign-plan,ign-lidar" && f.note === "" && !f.noteVue, f);
  await p.selectOption("#ktaOsmFiltersFond", "ign-lidar");
  await stables(p);
  f = await p.evaluate(lireSelecteur);
  verif("choisi : nommé, et la phrase dit ce que le LiDAR ne voit pas", /LiDAR/.test(f.libelle) && f.noteVue && /ni galerie ni vide/.test(f.note) && /pas forcément un fontis/.test(f.note), f);
  await fermerFiltres(p);
  let c = await p.evaluate(lireCarte);
  verif("tuiles du relief LiDAR, aucune autre couche de l'IGN, crédit et licence", c.ign === c.n && c.n > 0 && c.dessous === 0 && s.etat.ign.every(function (u) { return new URL(u).searchParams.get("LAYER") === COUCHE; }) &&
    /IGN – MNT LiDAR HD \(Licence Ouverte 2\.0\)/.test(c.credit) && !/OpenStreetMap/.test(c.credit), c);
  const vus = (await peint(p, "#ktaOsmHomeMap"));
  verif("peint à l'écran : le relief, sans trou", vus.gris > 80 && vus.vert === 0, vus);

  console.log("— L2 : zoom 19 —");
  await aller(p, 18);
  c = await p.evaluate(lireCarte);
  verif("zoom 18 : tuiles à leur taille", zooms(s.etat.ign) === "15,18" && c.largeurs === "256", [zooms(s.etat.ign), c]);
  await aller(p, 19);
  c = await p.evaluate(lireCarte);
  const z19 = await peint(p, "#ktaOsmHomeMap");
  verif("zoom 19 : tuiles du zoom 18 agrandies, aucune demandée au 19, rien de vide", zooms(s.etat.ign) === "15,18" && c.largeurs === "512" && c.ign === c.n && z19.gris > 80 && z19.vert === 0,
    [zooms(s.etat.ign), c, z19]);
  verif("la carte ne monte pas plus haut qu'avant", await p.evaluate(function () { return window.__carte.getMaxZoom(); }) === 19);

  console.log("— L3 : hors du relevé —");
  for (const cas of [["vide", "tuile transparente"], ["moitie", "tuile à moitié vide"], ["", "404"]]) {
    s.etat.ignRend = cas[0];
    const i0 = s.etat.ign.length, o0 = s.etat.osm.length, lon = 3 + ["vide", "moitie", ""].indexOf(cas[0]) * 0.5;
    await aller(p, 15, lon);
    c = await p.evaluate(lireCarte);
    const v = await peint(p, "#ktaOsmHomeMap"), ign = s.etat.ign.slice(i0), osm = s.etat.osm.slice(o0);
    verif(cas[1] + " : OSM " + (cas[0] ? "dessous" : "à la place") + ", aucun vide à l'écran", (cas[0] ? c.dessous : c.osm) === c.n && v.rien < 15 && v.vert > 20 && (cas[0] === "moitie") === (v.gris > 20), [c, v]);
    verif(cas[1] + " : une demande par tuile et par service, crédit OSM ajouté", doublons(ign) === 0 && doublons(osm) === 0 && osm.length <= ign.length && osm.length > 0 && /LiDAR HD/.test(c.credit) && /OpenStreetMap/.test(c.credit),
      { ign: ign.length, osm: osm.length, credit: c.credit });
    if (cas[0] === "moitie") await capture(p, "l3-bord");
  }
  s.etat.ignRend = ""; s.etat.osmPanne = true;
  const n0 = s.etat.ign.length, m0 = s.etat.osm.length;
  await aller(p, 15, 5);
  await p.waitForTimeout(1500);
  const casse = await p.evaluate(function () {
    return Array.from(document.querySelectorAll("#ktaOsmHomeMap .kta-fond-carte img.leaflet-tile-loaded")).filter(function (t) { return !t.naturalWidth && parseFloat(getComputedStyle(t).opacity) > 0 && getComputedStyle(t).visibility !== "hidden"; }).length;
  });
  verif("IGN et OSM en panne : aucune boucle, une demande par tuile et par service", doublons(s.etat.ign.slice(n0)) === 0 && doublons(s.etat.osm.slice(m0)) === 0 && s.etat.osm.length > m0, [s.etat.ign.length - n0, s.etat.osm.length - m0, casse]);
  s.etat.ignRend = "plein"; s.etat.osmPanne = false;
  await aller(p, 15, 6);
  c = await p.evaluate(lireCarte);
  verif("revenu dans le relevé : que du relief LiDAR, rien dessous", c.n > 0 && c.ign === c.n && c.dessous === 0, c);

  await p.reload({ waitUntil: "domcontentloaded" });
  await prete(p);
  await surAccueil(p, 15);
  await filtres(p);
  f = await p.evaluate(lireSelecteur);
  verif("rechargement : fond et phrase retrouvés", f.valeur === "ign-lidar" && f.noteVue && await p.evaluate(function (k) { return localStorage.getItem(k); }, CLE) === "ign-lidar", f);
  await p.selectOption("#ktaOsmFiltersFond", "osm");
  await stables(p);
  f = await p.evaluate(lireSelecteur);
  const n1 = s.etat.ign.length;
  await fermerFiltres(p);
  await aller(p, 16);
  c = await p.evaluate(lireCarte);
  verif("retour à OSM : phrase partie, plus une requête à l'IGN", !f.noteVue && s.etat.ign.length === n1 && c.osm === c.n && !/IGN/.test(c.credit), [f, c]);
  await fermer(s);
}

function pixelPlan() {
  const p = window.map.getPane("ktaFondOsm"), n = { gris: 0, vert: 0, rien: 0 };
  Array.from(p.querySelectorAll("canvas")).forEach(function (c) {
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    for (let k = 0; k < d.length; k += 4 * 97) {
      if (d[k + 3] < 200) n.rien++;
      else n[Math.abs(d[k] - 180) < 12 && Math.abs(d[k + 1] - 180) < 12 ? "gris" : "vert"]++;
    }
  });
  return n;
}
async function plan(navig, fermer) {
  console.log("— L4 : sous un plan calé —");
  const s = await ouvrir(navig, { ls: { [CLE]: "ign-lidar" } }), p = s.page;
  await ouvrirPlan(p);
  await p.evaluate(function () {
    window.FondOsmPlan.basculerPanneau(document.getElementById("kta-refonte-counter-osm"));
  });
  const dessine = async function () {
    await p.waitForTimeout(500);
    await attendre(p, function () {
      const x = window.map.getPane("ktaFondOsm");
      return !!x && x.querySelectorAll("canvas.leaflet-tile-loaded").length > 0 && !x.querySelector("canvas:not(.leaflet-tile-loaded)");
    }, 20000).catch(function () { /* dit par les contrôles */ });
    await p.waitForTimeout(500);
    return p.evaluate(pixelPlan);
  };
  const panneau = await p.evaluate(function () {
    const s2 = document.querySelector("[data-fond-osm='fond']"), n = document.querySelector(".kta-fond-osm-panneau [data-kta-fond-note]");
    return { valeur: s2.value, note: n && n.getClientRects().length ? n.textContent : "", h: n ? Math.round(n.getBoundingClientRect().height) : 0 };
  });
  verif("panneau du plan : même fond que l'accueil, même phrase, sans vide autour", panneau.valeur === "ign-lidar" && panneau.h > 10 && panneau.h < 80 && /ni galerie ni vide/.test(panneau.note), panneau);
  const i0 = s.etat.ign.length;
  await p.evaluate(function () { window.FondOsmPlan.allumer(); });
  let d = await dessine();
  const credit = function () { return p.evaluate(function () { return document.querySelector("#map .leaflet-control-attribution").textContent; }); };
  verif("relief LiDAR dessiné sous le plan, crédit exact", d.gris > 0 && d.vert === 0 && s.etat.ign.length > i0 && /MNT LiDAR HD \(Licence Ouverte 2\.0\)/.test(await credit()) && !/OpenStreetMap/.test(await credit()), [d, await credit()]);
  await capture(p, "l4-plan");
  await p.evaluate(function () { window.map.setZoom(window.map.getMaxZoom(), { animate: false }); });
  await dessine();
  verif("plan au zoom le plus fort : jamais de tuile au-delà du zoom 18", Math.max.apply(null, zooms(s.etat.ign).split(",").map(Number)) <= 18, zooms(s.etat.ign));
  s.etat.ignRend = "moitie";
  await p.evaluate(function () { window.FondOsmPlan.eteindre(); });
  // 🩸 Images gardées en mémoire : un autre calage donne des tuiles jamais vues.
  await p.evaluate(function () {
    const g = window.PLAN_CONFIG.plan.georef;
    g.pointA.lng += 0.5; g.pointB.lng += 0.5;
    window.map.fitBounds([[0, 0], [window.APP_CONFIG.imageHeight, window.APP_CONFIG.imageWidth]], { animate: false });
    window.dispatchEvent(new CustomEvent("kta:georefChange", { detail: { planId: window._currentLoadedPlanId } }));
    window.FondOsmPlan.allumer();
  });
  const i1 = s.etat.ign.length;
  d = await dessine();
  verif("bord du relevé sous un plan : OSM dessous, crédit OSM ajouté, une demande par tuile", d.gris > 0 && d.vert > 0 && /OpenStreetMap/.test(await credit()) && doublons(s.etat.ign.slice(i1)) === 0 && doublons(s.etat.osm) === 0, [d, await credit()]);
  await fermer(s);
}

async function refus(navig, fermer) {
  console.log("— L5 : case décochée, incognito —");
  for (const o of [["case « Fonds de carte » décochée", { ls: { [CLE]: "ign-lidar", "myktamap_osm_view_opt_in": "0" } }], ["incognito", { incognito: true, ls: { [CLE]: "ign-lidar" } }]]) {
    const s = await ouvrir(navig, o[1]), p = s.page;
    await p.waitForTimeout(1500);
    await ouvrirPlan(p);
    await p.evaluate(function () {
      window.ktaConfirm = function () { return Promise.resolve(false); };
      return Promise.resolve(window.FondOsmPlan.allumer()).catch(function () { /* refusé */ });
    });
    await p.waitForTimeout(1500);
    verif(o[0] + " : ZÉRO REQUÊTE, ni IGN ni OSM", s.n() === 0, s.etat.ign.concat(s.etat.osm).slice(0, 2));
    await fermer(s);
  }
}

async function ecrans(navig, fermer) {
  for (const t of [["390px", 390, 844], ["ipad", 1024, 1366]]) {
    for (const theme of ["dark", "light"]) {
      const nom = t[0] + "-" + (theme === "light" ? "clair" : "sombre");
      const s = await ouvrir(navig, { taille: { width: t[1], height: t[2] }, ls: { [CLE]: "ign-lidar", "myktamap_theme_v1": theme } }), p = s.page;
      await surAccueil(p, 15);
      await capture(p, "l6-" + nom + "-accueil");
      await filtres(p);
      await capture(p, "l6-" + nom + "-filtres");
      const m = await p.evaluate(function () {
        const lum = function (c) {
          const f = c.match(/[\d.]+/g).slice(0, 3).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
          return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
        };
        const n = document.querySelector(".kta-osm-filters-fond [data-kta-fond-note]"), r = n.getBoundingClientRect(), q = document.getElementById("ktaOsmFiltersFond").getBoundingClientRect();
        let e = n;
        while (e && /rgba\(.*, 0\)|transparent/.test(getComputedStyle(e).backgroundColor)) e = e.parentElement;
        const a = lum(getComputedStyle(n).color), b = lum(getComputedStyle(e).backgroundColor);
        return { dans: r.left >= 0 && r.right <= window.innerWidth && q.right <= window.innerWidth && r.height > 0, dessous: r.top >= q.bottom - 1, ratio: Math.round(10 * (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) / 10,
          deborde: document.documentElement.scrollWidth > window.innerWidth };
      });
      verif(nom + " : sélecteur et phrase entiers, contraste d'au moins 4,5:1", m.dans && m.dessous && m.ratio >= 4.5 && !m.deborde, m);
      await fermer(s);
    }
  }
}

(async function () {
  try {
    for (const nom of nav.moteurs()) {
      moteur = nom;
      const navig = await nav.lancerMoteur(nom);
      if (!navig) continue;
      console.log("\n══ " + nom + " ══");
      const erreurs = [];
      const fermer = async function (s) { erreurs.push.apply(erreurs, s.etat.erreurs); await s.ctx.close(); };
      for (const partie of [accueil, plan, refus, ecrans]) {
        if (process.env.PARTIE && process.env.PARTIE.split(",").indexOf(partie.name) < 0) continue;
        try { await partie(navig, fermer); } catch (e) { verif(partie.name + " interrompu : " + (e && e.stack || e), false); }
      }
      verif("aucune erreur de page, clé de texte manquante ni tuile illisible", erreurs.length === 0, erreurs.slice(0, 4));
      await navig.close();
    }
  } finally {
    await nav.fermerTout();
    server.close();
    console.log(problemes.length ? "\n❌ " + problemes.length + " problème(s)" : "\n✅ fond relief LiDAR");
    process.exit(problemes.length ? 1 : 0);
  }
})();
