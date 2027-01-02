#!/usr/bin/env node
/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */
/* eslint-disable no-console */
// checkup-coupe-terrain.js — checkup de release de la « Coupe du terrain » (outil Sous-sol : js/sousSolCoupe*.js), sur la
// carte de l'accueil et sur un plan calé, sous Chromium et WebKit. Relevé fictif calé EN MÉMOIRE en pleine mer ;
// réponses du BRGM et de l'IGN FABRIQUÉES ici (page.route) : aucune requête ne sort. 🩸 Service worker bloqué, sinon
// page.route ne voit pas la page.
// A  accueil : poser A et B n'envoie rien ; « Voir la coupe » = le relief, bouts arrondis, puis les couches, dits avant ; la revoir
//    n'envoie rien ; couches en panne ; forages, écart, glissé d'un bout (rien d'autre ne se redessine), ligne trop courte ou trop longue, image, liste.
// C  couches géologiques : colonnes, passe touchée et au clavier, vide, fond supposé jamais croisé, égal au forage, interrupteur, image,
//    forage écarté, service refusé par le serveur, réponse coupée, abandon.
// E  carte et coupe ensemble (accueil, plan, plan tourné, debout et couché) : repères sous un vrai doigt, lien dans les deux sens, plein écran,
//    carte entière et retour, forages posés sans recherche puis retirés, points au sol et leurs filtres, notes, ligne déplacée.
// R  refus et pannes : case coupée, incognito, hors ligne = zéro requête ; mer, trou dans le relief, service en panne.
// L  LiDAR HD de l'IGN : utilisé quand il couvre la ligne, sinon RGE ALTI d'un bout à l'autre, source dite à l'écran et dans l'image ;
//    429 ; altitude d'un point et point choisi du plan hors LiDAR.
// P  plan : profondeurs absentes ou jamais saisies, point à choisir puis retenu, galeries et épaisseurs recalculées ici,
//    POI du plan muet pendant la pose, rien dans la session, calage modifié, fermeture.
// O  plan orienté : bouts sous le doigt, vue toujours tournée. T  320 et 390 px, paysage, tablette, PC, deux thèmes.
// Usage : node scripts/smoke/checkup-coupe-terrain.js   (SMOKE_PORT ; KTA_MOTEURS=chromium|webkit ; PARTIE=accueil ; TAILLE=390px-sombre ; CAPTURES=<dossier>)
// Doc : docs/architecture/vue-osm.md (Outil Sous-sol, Coupe du terrain)
"use strict";

const fs = require("fs");
const nav = require("./navigateur.js");
const attendre = require("./attendre.js");
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const CAPTURES = process.env.CAPTURES || null;
const CLE = "myktamap_sous_sol_opt_in_v1";
const LS = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1",
  "myktamap_osm_view_opt_in": "1"
};
const RE_BRGM = /^https:\/\/geoservices\.brgm\.fr\//, RE_IGN = /^https:\/\/data\.geopf\.fr\/(geocodage|altimetrie)/;
const RE_COUCHES = /^https:\/\/data\.geoscience\.fr\//;
const RE_TUILE = /^https:\/\/(tile\.openstreetmap\.org|data\.geopf\.fr\/wmts)/;
const CORS = { "access-control-allow-origin": "*" };
const ACCUEIL = "#ktaSousSolBande", PLAN = "#kta-soussol-plan", FENETRE = ".kta-coupe-racine";
// Relevé fictif (4000 × 2251 px) calé en pleine mer.
const W = 4000, H = 2251;
const A = { lat: 46.5023, lng: -6.0031 }, B = { lat: 46.5023 - H * 2e-6, lng: -6.0031 + W * 2.9e-6 };
const TUILE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const SOL_POINT = 108;                     // altitude fabriquée au point choisi

let moteur = "";
const problemes = [];
function verif(lib, cond, detail) {
  if (cond) { console.log("  ✅ " + lib); return; }
  problemes.push(moteur + " · " + lib);
  console.log("  ❌ " + lib + (detail !== undefined ? " — " + JSON.stringify(detail) : ""));
}

// ── Réponses fabriquées ──────────
const relief = function (t) { return 100 + 14 * Math.sin(Math.PI * t) + 2 * Math.sin(9 * t); };
const LIDAR = "ign_lidar_hd_mnt_mono_wld", RGE = "ign_rge_alti_wld", ECART_RGE = 3;     // le RGE ALTI fabriqué est 3 m plus haut
const source = function (u) { return { [LIDAR]: "lidar", [RGE]: "rge" }[new URL(u).searchParams.get("resource")] || "?"; };
function profil(q, mode) {
  const lidar = q.get("resource") === LIDAR;
  const lon = q.get("lon").split("|").map(Number), lat = q.get("lat").split("|").map(Number), n = Number(q.get("sampling"));
  return { elevations: Array.from({ length: n }, function (_, i) {
    const t = i / (n - 1);
    return { lon: lon[0] + (lon[1] - lon[0]) * t, lat: lat[0] + (lat[1] - lat[0]) * t,
      z: mode === "mer" || (mode === "trou" && t > 0.6 && t < 0.8) ? -99999 : mode === "bordLidar" && lidar && t > 0.45 ? (t < 0.5 ? -352.8 : -9999)
        : relief(t) + (lidar ? 0 : ECART_RGE), acc: "x" };
  }) };
}
// Forages en grille serrée autour du centre de l'emprise demandée : la ligne en croise, où qu'elle passe.
function forages(q) {
  const b = q.get("BBOX").split(",").slice(0, 4).map(Number), cx = b[1] + (b[3] - b[1]) / 2, cy = b[0] + (b[2] - b[0]) / 2, l = [];
  for (let i = -6; i <= 6; i++) {
    for (let j = -8; j <= 8; j++) {
      const n = l.length;
      l.push({ type: "Feature", geometry: { type: "Point", coordinates: [cx + j * 0.0012, cy + i * 0.0009] },
        properties: { bss_id: "BSS" + n, lieu_dit: "Point " + n, nature: "FORAGE", prof_atteinte: n % 7 ? String(6 + n % 23) : "", zsol: "101" } });
    }
  }
  return l;
}
// Carrières, mouvements de terrain, cavités : une maille fixe chacun, décalée des autres.
function auSol(q, couche) {
  const b = q.get("BBOX").split(",").slice(0, 4).map(Number), l = [], rang = ["ms:EXPLOIT_FERMEE_P", "ms:MVT_LOCALISE", "ms:CAVITE_LOCALISEE"].indexOf(couche);
  const pas = 0.0019, d = rang * 0.0006;
  for (let i = Math.ceil((b[1] - d) / pas); i * pas + d <= b[3]; i++) {
    for (let j = Math.ceil((b[0] - d) / pas); j * pas + d <= b[2]; j++) {
      const id = rang + "_" + i + "_" + j;
      l.push({ type: "Feature", geometry: { type: "Point", coordinates: [i * pas + d, j * pas + d] }, properties: [
        { id_exploitation: "E" + id, nom_exploitation: "Carrière " + i }, { id_mvt: "M" + id, lieu_dit: "Mouvement " + i, type_mvt: "1" },
        { identifiant: "K" + id, nom_cavite: "Cavité " + i, type_cavite: "carrière" }][rang] });
    }
  }
  return l;
}
// Journal d'un forage : [formation, base (m), texte]. Couches qui descendent vers l'est ; 1 forage sur 3 n'en a pas ; le 7e saute une
// formation, le 8e porte un vide, le 9e a un ordre impossible.
function journal(n, est) {
  const p = est * 3, l = [["AAVG", 3, "Remblai"], ["ATEW", 9 + p, "Calcaire de Saint-Ouen <b>gras</b>"], ["ATFD", 16 + p, "Sable verdâtre"], ["ATIN", 24 + p, "Marne et caillasses"], ["ATJF", 40 + p, "Calcaire dur"]];
  if (n % 9 === 7) l.splice(2, 1);
  if (n % 9 === 8) l.splice(4, 1, ["ATJF", 26 + p, "Calcaire"], ["ATJF", 28 + p, "Vide"], ["ATJF", 40 + p, "Calcaire dur"]);
  if (n % 9 === 1) l.splice(1, 1, ["ATKA", 9 + p, "Calcaire grossier"]);
  if (n % 9 === 5) l.splice(1, 1, ["AAAA", 9 + p, "Terrain indifférencié"]);
  let a = 0;
  const r = [];
  l.forEach(function (x) {
    const q = function (v) { return { Quantity: { value: v } }; }, e = function (plus) { return { properties: Object.assign({ mappedIntervalBegin: q(a), mappedIntervalEnd: q(x[1]) }, plus) }; };
    r.push(e({ description: x[2] }), e({ collectionIdentifier: { value: "BSS_GLU000" + x[0] } }));
    a = x[1];
  });
  return r;
}
// Forages sur une maille fixe : le même au même endroit, quel que soit le rectangle demandé.
const PAS_LON = 0.0016, PAS_LAT = 0.0011;
function couches(q) {
  const b = q.get("bbox").split(",").map(Number), l = [];
  for (let i = Math.ceil(b[0] / PAS_LON); i * PAS_LON <= b[2]; i++) {
    for (let j = Math.ceil(b[1] / PAS_LAT); j * PAS_LAT <= b[3]; j++) {
      const n = Math.abs(i * i * 31 + j * 17 + i * j * 7), lon = i * PAS_LON, est = (lon / 0.01) % 1;
      l.push({ type: "Feature", id: "C" + i + "_" + j, geometry: { type: "Point", coordinates: [lon, j * PAS_LAT] }, properties: {
        logElement: n % 3 ? journal(n, Math.abs(est)) : null, referenceLocation: { properties: { elevation: 106 } },
        indexData: { BoreholeDetails: { boreholeLength: { Quantity: { value: 42 } } } } } });
    }
  }
  const i0 = Number(q.get("startIndex") || 0), n = Number(q.get("limit"));
  return { type: "FeatureCollection", numberMatched: l.length, features: l.slice(i0, i0 + n) };
}
async function repondre(route, etat) {
  const u = new URL(route.request().url()), q = u.searchParams;
  const envoyer = function (corps, statut) {
    return route.fulfill({ status: statut || 200, contentType: "application/json; charset=utf-8", headers: CORS, body: corps })
      .catch(function () { /* requête abandonnée par la page */ });
  };
  if (/geoscience/.test(u.hostname)) {
    if (etat.couches === "panne") return envoyer("{}", 503);
    if (etat.couches === "refus") return route.abort("blockedbyclient").catch(function () { /* page fermée */ });
    if (etat.retardCouches) await new Promise(function (r) { setTimeout(r, etat.retardCouches); });
    const corps = JSON.stringify(couches(q));
    return envoyer(etat.couches === "coupee" && ++etat.vues > 1 ? corps.slice(0, corps.length >> 1) : corps);
  }
  if (etat.retard) await new Promise(function (r) { setTimeout(r, etat.retard); });
  if (/altimetrie/.test(u.pathname) && etat.trop429 > 0) { etat.trop429--; return envoyer("{}", 429); }
  if (/elevationLine/.test(u.pathname)) return etat.profil === "panne" ? envoyer("{}", 500) : envoyer(JSON.stringify(profil(q, etat.profil)));
  if (/altimetrie/.test(u.pathname)) return etat.point === "panne" ? envoyer("{}", 500) : envoyer(JSON.stringify({ elevations: [
    q.get("resource") === RGE ? SOL_POINT + ECART_RGE : etat.point === "horsLidar" ? -9999 : SOL_POINT] }));
  const couche = q.get("TYPENAMES");
  if (etat.panne === couche) return envoyer("{}", 500);
  const l = Number(q.get("STARTINDEX")) ? [] : couche === "ms:BSS_TOTAL_SANS_LABEL" ? forages(q) : auSol(q, couche);
  return envoyer(JSON.stringify({ type: "FeatureCollection", features: l }));
}

// ── Pages ──────────
async function ouvrir(navig, o) {
  const ctx = await navig.newContext({ viewport: o.taille || { width: 390, height: 844 }, serviceWorkers: "block", hasTouch: o.tactile !== false });
  const page = await ctx.newPage();
  const etat = { brgm: [], ign: [], couches: [], autres: [], erreurs: [], reponse: {} };
  page.on("pageerror", function (e) { etat.erreurs.push(String(e)); });
  page.on("console", function (m) { if (/Clé manquante|\[Coupe\]/.test(m.text())) etat.erreurs.push(m.text()); });
  page.on("request", function (r) {
    const u = r.url();
    if (RE_BRGM.test(u)) etat.brgm.push(u);
    else if (RE_IGN.test(u)) etat.ign.push(u);
    else if (RE_COUCHES.test(u)) etat.couches.push(u);
    else if (!RE_TUILE.test(u) && /^https?:/.test(u) && u.indexOf(BASE) !== 0) etat.autres.push(u);
  });
  await page.addInitScript(function (ls) {
    for (const k in ls) {
      try { if (localStorage.getItem(k) === null) localStorage.setItem(k, ls[k]); } catch (e) { /* refusé */ }
    }
  }, Object.assign({}, LS, o.ls || {}));
  await page.route(RE_BRGM, function (r) { return repondre(r, etat.reponse); });
  await page.route(RE_IGN, function (r) { return repondre(r, etat.reponse); });
  await page.route(RE_COUCHES, function (r) { return repondre(r, etat.reponse); });
  await page.route(RE_TUILE, function (r) { return r.fulfill({ status: 200, contentType: "image/png", headers: CORS, body: TUILE }); });
  await page.goto(BASE + "/index.html" + (o.incognito ? "?incognito=1" : ""), { waitUntil: "domcontentloaded" });
  await attendre(page, function () { return !!window.KtaSousSolCoupe && !!document.getElementById("ktaOsmHomeContent"); }, 20000);
  await page.waitForSelector("#splashOverlay", { state: "detached", timeout: 25000 });
  await page.waitForTimeout(500);
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
  return { ctx: ctx, page: page, etat: etat, n: function () { return etat.brgm.length + etat.ign.length + etat.couches.length; } };
}
// Accueil, carte en plein écran, sur le centre de la France. La carte n'est exposée nulle part : prise au vol.
async function surAccueil(navig, o) {
  const s = await ouvrir(navig, o || {}), p = s.page;
  await p.evaluate(function () {
    const m = L.Map.prototype.invalidateSize;
    L.Map.prototype.invalidateSize = function () { window.__carte = this; return m.apply(this, arguments); };
    document.getElementById("loaderSousSolBtn").click();
  });
  await attendre(p, function () { return !!window.__carte && !!document.querySelector("#ktaSousSolBande .kta-soussol-viser"); }, 5000);
  await p.waitForTimeout(700);
  await p.evaluate(function () { window.__carte.setView([46.5, 2.5], 15, { animate: false }); });
  await p.waitForTimeout(400);
  return s;
}
async function surPlan(navig, o) {
  const s = await ouvrir(navig, o || {}), p = s.page;
  await p.getByText("Relevé fictif", { exact: false }).first().click();
  await attendre(p, function () { return !!window.map && !!window.PLAN_CONFIG && !!window.PLAN_CONFIG.plan; }, 90000);
  await p.waitForTimeout(2200);
  await caler(p, A, B);
  // Galeries : deux tracés du niveau 0 et un du -1, du haut au bas de l'image, plus un hors d'atteinte de la ligne.
  await p.evaluate(function () {
    window.__carte = window.map;
    const c = function (x, y) { return { x: x, y: y }; }, r = function (uid, level, l) { return { uid: uid, type: "principal", level: level, points: l }; };
    window.setRoads([r("rd_ct_1", 0, [c(900, 100), c(1000, 1100), c(950, 2200)]), r("rd_ct_2", 0, [c(2600, 100), c(2500, 2200)]),
      r("rd_ct_3", -1, [c(1800, 100), c(1750, 2200)]), r("rd_ct_4", 0, [c(300, 2240), c(3900, 2240)])]);
    if (window.renderEditor) window.renderEditor();
  });
  return s;
}
function caler(page, a, b) {
  return page.evaluate(function (x) {
    window.PLAN_CONFIG.plan.georef = { pointA: { x: 0, y: 0, lat: x.a.lat, lng: x.a.lng }, pointB: { x: window.APP_CONFIG.imageWidth,
      y: window.APP_CONFIG.imageHeight, lat: x.b.lat, lng: x.b.lng }, modele: "local" };
    window.dispatchEvent(new CustomEvent("kta:georefChange", { detail: { planId: window._currentLoadedPlanId } }));
    window.map.fitBounds([[0, 0], [window.APP_CONFIG.imageHeight, window.APP_CONFIG.imageWidth]], { animate: false });
  }, { a: a, b: b });
}
const vu = function (page, sel) {
  return page.evaluate(function (s) { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, sel);
};
const texte = function (page, sel) {
  return page.evaluate(function (s) { const e = document.querySelector(s); return e ? e.textContent : ""; }, sel);
};
// « Détail » d'une ligne d'envoi : le texte entier, lu dans sa fenêtre, refermée par sa croix.
async function detail(p, sel) {
  await p.click(sel + " [data-soussol-envoi]");
  await p.waitForTimeout(250);
  const t = await texte(p, "#kta-soussol-envoi");
  await p.click("#kta-soussol-envoi .kta-panneau-close");
  await p.waitForTimeout(150);
  return t;
}
const coupe = function (page) { return page.evaluate(function () { return window.KtaSousSolCoupe.etat(); }); };
const vue = function (page) {
  return page.evaluate(function () { const v = window.KtaCoupeVue.etat(); return v && JSON.parse(JSON.stringify({ D: v.D, grossissement: v.grossissement })); });
};
// Centre d'une poignée à l'écran.
const poignee = function (page, nom) {
  return page.evaluate(function (n) {
    const e = Array.from(document.querySelectorAll(".kta-coupe-poignee")).find(function (x) { return x.textContent === n; });
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, nom);
};
const memeLieu = function (a, b) { return !!a && Math.hypot(a.lat - b.lat, a.lng - b.lng) < 25; };     // px du plan : 1,5 px d'écran, plan entier au téléphone
const loin = function (a, b) { return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : Infinity; };
// Rectangle de la carte laissé libre par la bande et les barres.
const libre = function (page) {
  return page.evaluate(function () {
    const c = window.__carte.getContainer().getBoundingClientRect(), b = document.querySelector("#kta-soussol-plan, #ktaSousSolBande").getBoundingClientRect();
    const cote = b.left > window.innerWidth * 0.3, bas = b.top > c.top + 50 && !cote ? Math.min(b.top, c.bottom) : c.bottom;
    return { x0: c.left + 70, x1: Math.min(c.right, window.innerWidth, cote ? b.left + 40 : Infinity) - 70, y0: Math.max(c.top, 0) + 65, y1: bas - 40 };
  });
};
const viser = async function (p, k) {
  const r = await libre(p);
  return { x: r.x0 + (r.x1 - r.x0) * k[0], y: r.y0 + (r.y1 - r.y0) * k[1] };
};
async function toucher(p, k) {
  const q = await viser(p, k);
  q.ll = await p.evaluate(function (x) { return window.__carte.mouseEventToLatLng({ clientX: x.x, clientY: x.y }); }, q);
  await p.mouse.click(q.x, q.y);
  await p.waitForTimeout(350);
  return q;
}
async function poser(p, bande, ka, kb) {
  if (!(await coupe(p)).phase) {
    await p.evaluate(function (b) { document.querySelector(b + " [data-g='coupe']").click(); }, bande);
    await p.waitForTimeout(300);
  }
  await toucher(p, ka);
  await p.waitForTimeout(300);            // deux touchers trop rapprochés : un double toucher, ignoré
  await toucher(p, kb);
}
const geste = function (p, bande, nom) { return p.click(bande + " [data-coupe='" + nom + "']").then(function () { return p.waitForTimeout(350); }); };
// Onglet de la coupe : par le vrai bouton.
const onglet = function (p, id) { return p.click(FENETRE + " [data-onglet='" + id + "']").then(function () { return p.waitForTimeout(150); }); };
const PANNEAU = FENETRE + " [data-panneau]:not([hidden])";
async function voir(p, bande) {
  await p.click(bande + " [data-coupe='voir']");
  await attendre(p, function () { return !window.KtaSousSolCoupe.etat().attente; }, 10000);
  await p.waitForTimeout(400);
}
const fermerVue = async function (p) {
  await p.evaluate(function () { const b = document.querySelector(".kta-coupe-racine [data-coupe='quitter']"); if (b) b.click(); });
  await p.waitForTimeout(400);
};
async function glisser(p, de, dx, dy) {
  await p.mouse.move(de.x, de.y);
  await p.mouse.down();
  for (let i = 1; i <= 12; i++) await p.mouse.move(de.x + dx * i / 12, de.y + dy * i / 12);
  await p.waitForTimeout(80);
}
const chercheFinie = function (p, module) {
  const fini = module === "KtaSousSolPlan" ? function () { const x = window.KtaSousSolPlan.etat(); return !x.attente && !!x.res; }
    : function () { const x = window.KtaSousSolCarte.etat(); return !x.attente && !!x.res; };
  return attendre(p, fini, 15000).then(function () { return p.waitForTimeout(700); });
};
async function capture(page, nom) {
  if (!CAPTURES) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: CAPTURES + "/" + moteur + "-" + nom + ".png" });
}
async function image(p, nom) {
  await p.evaluate(function () {
    window.__sortie = null;
    // Ce que l'image écrit et remplit, relu au passage.
    const C2 = CanvasRenderingContext2D.prototype, ecrit = window.__ecrit = { textes: "", formes: 0 }, sol = Object.values(window.KtaCoupeDessin.teintes().points);
    if (!window.__c2) window.__c2 = { fillText: C2.fillText, fill: C2.fill };
    const hexa = function (c) { const x = document.createElement("canvas").getContext("2d"); x.fillStyle = c; return x.fillStyle; }, teintes = sol.map(hexa);
    C2.fillText = function (t) { ecrit.textes += t + " "; return window.__c2.fillText.apply(this, arguments); };
    C2.fill = function () { if (teintes.indexOf(this.fillStyle) >= 0) ecrit.formes++; return window.__c2.fill.apply(this, arguments); };
    window.ktaEnregistrerFichier = function (blob, n, surOk) {
      const l = new FileReader();
      l.onload = function () {
        const i = new Image();
        i.onload = function () { window.__sortie = { nom: n, type: blob.type, l: i.width, h: i.height, url: l.result }; surOk(); };
        i.src = l.result;
      };
      l.readAsDataURL(blob);
    };
  });
  await p.click(FENETRE + " [data-coupe='image']");
  await attendre(p, function () { return !!window.__sortie; }, 8000);
  const x = await p.evaluate(function () {
    Object.assign(CanvasRenderingContext2D.prototype, window.__c2);
    return Object.assign(window.__sortie, window.__ecrit);
  });
  if (CAPTURES) fs.writeFileSync(CAPTURES + "/" + moteur + "-" + nom + ".png", Buffer.from(x.url.split(",")[1], "base64"));
  return x;
}
const MESURE = function (sel) {
  const hors = [], petits = [];
  document.querySelectorAll(sel).forEach(function (racine) {
    racine.querySelectorAll("button, p, li, .kta-soussol-rayons label, .kta-coupe-galeries, .kta-coupe-vue, .kta-soussol-messages > div").forEach(function (e) {
      const r = e.getBoundingClientRect(), ap = getComputedStyle(e, "::after");
      if (!r.width) return;
      // Cible : la boîte, ou son prolongement invisible.
      const haut = Math.max(r.height, ap.position === "absolute" && ap.content !== "none" ? parseFloat(ap.height) : 0);
      const nom = (e.getAttribute("aria-label") || e.textContent).trim().slice(0, 30);
      if (r.left < -0.5 || r.right > window.innerWidth + 0.5) hors.push(nom);
      if (matchMedia("(any-pointer: coarse)").matches && /^(BUTTON|LABEL)$/.test(e.tagName) && (haut < 31.5 || r.width < 31.5)) petits.push(nom + " " + Math.round(r.width) + "×" + Math.round(haut));
    });
  });
  return { hors: hors, petits: petits };
};
// Textes sous 4,5:1 contre leur fond peint (couleurs opaques et voiles empilés).
const CONTRASTE = function (sel) {
  const lire = function (c) {
    const m = (c.match(/[\d.]+/g) || []).map(Number), k = /color\(srgb/.test(c) ? 255 : 1;
    return [m[0] * k, m[1] * k, m[2] * k, m[3] === undefined ? 1 : m[3]];
  };
  const mix = function (h, b) { return [0, 1, 2].map(function (i) { return h[i] * h[3] + b[i] * (1 - h[3]); }).concat(1); };
  const lum = function (c) {
    const f = c.slice(0, 3).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
  };
  const mauvais = [];
  document.querySelectorAll(sel).forEach(function (e) {
    if (!e.getClientRects().length || !Array.from(e.childNodes).some(function (n) { return n.nodeType === 3 && n.data.trim(); })) return;
    const pile = [];
    for (let p = e; p; p = p.parentElement) {
      const f = lire(getComputedStyle(p).backgroundColor);
      if (f[3] > 0) pile.push(f);
      if (f[3] === 1) break;
    }
    let f = [128, 128, 128, 1];
    pile.reverse().forEach(function (c) { f = mix(c, f); });
    const a = lum(mix(lire(getComputedStyle(e).color), f)), b = lum(f), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (r < 4.5) mauvais.push(e.textContent.trim().slice(0, 25) + " " + r.toFixed(2));
  });
  return mauvais;
};
// Bouts d'une requête de relief → { a, b, arrondis }.
function bouts(url) {
  const q = new URL(url || "http://x/").searchParams, lon = (q.get("lon") || "").split("|"), lat = (q.get("lat") || "").split("|");
  return { a: { lat: Number(lat[0]), lng: Number(lon[0]) }, b: { lat: Number(lat[1]), lng: Number(lon[1]) },
    arrondis: lon.concat(lat).length === 4 && lon.concat(lat).every(function (v) { return /^-?\d+\.\d{4}$/.test(v); }) };
}

// Onglets au clavier : un seul arrêt de tabulation, flèches, Début et Fin, panneau relié.
async function clavierOnglets(p) {
  const lire = function () {
    return p.evaluate(function (f) {
      const l = Array.from(document.querySelectorAll(f + " [role='tablist'] [role='tab']")), a = document.activeElement, s = l.filter(function (x) { return x.getAttribute("aria-selected") === "true"; });
      const pan = s[0] && document.getElementById(s[0].getAttribute("aria-controls"));
      return { n: l.length, choisis: s.length, arrets: l.filter(function (x) { return x.tabIndex === 0; }).length, ici: a && a.getAttribute("data-onglet"), ouvert: s[0] && s[0].getAttribute("data-onglet"),
        panneau: !!pan && pan.getAttribute("role") === "tabpanel" && pan.getClientRects().length > 0 && pan.getAttribute("aria-labelledby") === s[0].id,
        montres: document.querySelectorAll(f + " [role='tabpanel']:not([hidden])").length, nomme: !!document.querySelector(f + " [role='tablist'][aria-label]") };
    }, FENETRE);
  };
  const suite = [];
  await p.focus(FENETRE + " [data-onglet='lecture']");
  for (const t of ["ArrowRight", "ArrowRight", "ArrowLeft", "End", "ArrowRight", "ArrowLeft", "Home"]) {
    await p.keyboard.press(t);
    const x = await lire();
    suite.push(x.ici === x.ouvert && x.panneau && x.choisis === 1 && x.arrets === 1 && x.montres === 1 ? x.ouvert : JSON.stringify(x));
  }
  const x = await lire();
  verif("onglets au clavier : flèches, Début, Fin, un seul arrêt, panneau relié à son onglet", x.n === 4 && x.nomme &&
    suite.join() === "couches,reglages,couches,infos,lecture,infos,lecture", [suite, x]);
}
// Chaque onglet ouvert : le dessin ne change ni de place ni de taille, rien ne déborde, tout se lit et se touche.
async function ongletsLus(p, nom) {
  const place = function () { return p.evaluate(function () { const r = document.querySelector(".kta-coupe-vue").getBoundingClientRect(); return [r.left, r.top, r.width, r.height].join(); }); };
  const avant = await place(), pb = [], haut = {};
  for (const id of ["couches", "reglages", "infos", "lecture"]) {
    await onglet(p, id);
    const m = await p.evaluate(MESURE, FENETRE), c = await p.evaluate(CONTRASTE, FENETRE + " *"), z = await p.evaluate(function (x) {
      const e = document.querySelector(x), r = e.getBoundingClientRect();
      return { vu: Math.round(Math.min(r.bottom, window.innerHeight) - r.top), tout: e.scrollHeight, large: e.scrollWidth <= e.clientWidth + 1 };
    }, PANNEAU);
    haut[id] = z.tout + "/" + z.vu;
    if (await place() !== avant) pb.push(id + " : le dessin a bougé");
    if (m.hors.length || m.petits.length || c.length || !z.large || z.vu < 60) pb.push([id, m, c, z]);
    await capture(p, nom + "-3" + id);
  }
  verif("quatre onglets : le dessin ne bouge pas, chacun entier, touchable, lisible", !pb.length, [pb, haut]);
  const t = await p.evaluate(function (f) {
    return Array.from(document.querySelectorAll(f + " [data-onglet]")).map(function (e) {
      // Hauteur sous un vrai doigt, son prolongement invisible compris.
      const r = e.getBoundingClientRect(), x = r.left + r.width / 2;
      let n = 0;
      for (let y = Math.floor(r.top) - 20; y < r.bottom + 20; y++) { const s = document.elementFromPoint(x, y); if (s && e.contains(s)) n++; }
      return { h: n, l: Math.round(r.width), coupe: e.scrollWidth > e.clientWidth + 1 };
    });
  }, FENETRE);
  verif("onglets : 44 px sous le doigt, noms entiers", t.every(function (x) { return x.h >= 43 && x.l >= 44 && !x.coupe; }), t);
}

// ── Scénarios ──────────
async function accueil(navig, fermer) {
  console.log("— A : carte de l'accueil —");
  const s = await surAccueil(navig), p = s.page;
  verif("bouton « Coupe » dans la bande, nommé en entier au lecteur d'écran, sans recherche", /Coupe/.test(await texte(p, ACCUEIL + " [data-g='coupe']")) &&
    await p.getAttribute(ACCUEIL + " [data-g='coupe']", "aria-label") === "Coupe du terrain");
  await capture(p, "a0-entree");
  await p.click(ACCUEIL + " [data-g='coupe']");
  await p.waitForTimeout(400);
  verif("consigne du premier point, cercle de recherche effacé", /commence \(A\)/.test(await texte(p, ACCUEIL)) && !await vu(p, ".kta-soussol-vise"), await texte(p, ACCUEIL));
  await capture(p, "a1-poser");
  const pa = await toucher(p, [0.05, 0.75]), ha = await poignee(p, "A");
  verif("A posé sous le doigt, consigne du second point, aucune fiche du sol", loin(ha, pa) < 1.5 && /finit \(B\)/.test(await texte(p, ACCUEIL)) &&
    !await vu(p, ".leaflet-popup"), { ha: ha, pa: pa });
  await toucher(p, [0.95, 0.25]);
  let e = await coupe(p), t = await texte(p, ACCUEIL);
  verif("ligne posée : longueur, ce qui partira, à qui et combien ; rien à chercher d'abord", e.phase === "pret" && /Ligne de/.test(t) &&
    /à l'IGN les deux bouts arrondis, au BRGM un couloir de 400 m .*30 Mo en ville/.test(t) && await vu(p, ACCUEIL + " .kta-soussol-envoi") &&
    !await vu(p, ACCUEIL + " [data-coupe='chercher']"), t);
  t = await detail(p, ACCUEIL);
  verif("« Détail » : domaines, arrondi, largeur du couloir, poids", /data\.geopf\.fr/.test(t) && /arrondis à une dizaine de mètres/.test(t) && /data\.geoscience\.fr/.test(t) &&
    /couloir autour de la ligne/.test(t) && /Mo en ville/.test(t), t);
  verif("RIEN N'EST PARTI avant « Voir la coupe »", s.n() === 0 && s.etat.autres.length === 0, s.etat);
  await capture(p, "a2-ligne");
  s.etat.reponse.couches = "panne";
  await voir(p, ACCUEIL);
  const q = bouts(s.etat.ign[0]);
  verif("« Voir la coupe » : une seule requête pour le relief, puis les couches", s.etat.ign.length === 1 && s.etat.brgm.length === 0 && s.etat.couches.length > 0 && /elevationLine\.json/.test(s.etat.ign[0]), s.etat.ign);
  verif("bouts arrondis à quatre décimales, et ce sont bien A et B", q.arrondis && Math.abs(q.a.lat - e.a.lat) <= 5.1e-5 && Math.abs(q.a.lng - e.a.lng) <= 5.1e-5 &&
    Math.abs(q.b.lat - e.b.lat) <= 5.1e-5 && Math.abs(q.b.lng - e.b.lng) <= 5.1e-5, { q: q, e: e });
  t = await texte(p, FENETRE);
  verif("couches en panne : la coupe s'ouvre sans elles, le dit, réserve, source et date", /n'ont pas toutes été reçues/.test(t) && /en panne/.test(t) && /on ne les connaît pas/.test(t) && /solidité du terrain/.test(t) &&
    /Relief : IGN, LiDAR HD au pas de 50 cm, reçu le/.test(t) && !/SUPPOSÉ/.test(t) && !await p.$("input[name='kta-coupe-fond']"), t);
  verif("couches en panne : lu sans ouvrir un onglet, à l'ouverture comme aux Réglages", /n'ont pas toutes été reçues/.test(await texte(p, FENETRE + " .kta-coupe-etat")) && await vu(p, FENETRE + " .kta-coupe-etat") &&
    (await p.$$(FENETRE + " [data-onglet]")).length === 4 && (await onglet(p, "reglages"), await vu(p, FENETRE + " .kta-coupe-etat")), await texte(p, FENETRE + " .kta-coupe-etat"));
  await fermerVue(p);
  const essais = s.etat.couches.length;
  await voir(p, ACCUEIL);
  verif("même ligne revue : le relief ne repart pas, les couches sont redemandées", s.etat.ign.length === 1 && s.etat.couches.length > essais && await vu(p, FENETRE));
  await fermerVue(p);
  verif("bande : recherche proposée à la place des couches", /pas été cherchés/.test(await texte(p, ACCUEIL)) && /au BRGM un cercle de \d km/.test(await texte(p, ACCUEIL)) &&
    /geoservices\.brgm\.fr/.test(await detail(p, ACCUEIL + " .kta-coupe-manques")), await texte(p, ACCUEIL));

  await p.click(ACCUEIL + " [data-coupe='chercher']");
  await chercheFinie(p, "KtaSousSolCarte");
  e = await coupe(p);
  verif("« Chercher les forages » : la recherche du BRGM, la ligne reste", s.etat.brgm.length === 4 && e.phase === "pret" && e.forages > 0, { n: s.etat.brgm.length, e: e });
  const compte = async function (m) { await p.click(ACCUEIL + " input[value='" + m + "']"); await p.waitForTimeout(200); return (await coupe(p)).forages; };
  const n250 = await compte(250), n50 = await compte(50), dit50 = await texte(p, ACCUEIL), n100 = await compte(100);
  // Compte refait à part, sur les points reçus : distance à la ligne par l'aire du triangle.
  const attendus = await p.evaluate(function () {
    const e = window.KtaSousSolCoupe.etat(), kx = 111195 * Math.cos(e.a.lat * Math.PI / 180), ky = 111195;
    const bx = (e.b.lng - e.a.lng) * kx, by = (e.b.lat - e.a.lat) * ky, L2 = bx * bx + by * by;
    return [50, 100, 250].map(function (m) {
      return window.KtaSousSolCarte.etat().res.objets.filter(function (o) {
        const x = (o.lon - e.a.lng) * kx, y = (o.lat - e.a.lat) * ky, d = x * bx + y * by;
        return o.c === "forages" && d >= 0 && d <= L2 && Math.abs(x * by - y * bx) / Math.sqrt(L2) <= m;
      }).length;
    });
  });
  verif("écart 50 / 100 / 250 m : le compte suit, sans requête", JSON.stringify([n50, n100, n250]) === JSON.stringify(attendus) && n50 > 0 && n50 < n250 &&
    s.etat.ign.length + s.etat.brgm.length === 5 && new RegExp("moins de 50 m : " + n50).test(dit50), { lu: [n50, n100, n250], attendus: attendus });
  await capture(p, "a3-forages");

  // Glissé d'un bout : vrai pointeur, prise décalée du centre.
  await p.evaluate(function () { document.querySelector("#ktaSousSolBande").firstElementChild.__temoin = 1; window.__centre = String(window.__carte.getCenter()); });
  const hb = await poignee(p, "B"), avant = (await coupe(p)).L;
  await glisser(p, { x: hb.x + 9, y: hb.y + 7 }, -110, 50);
  const pendant = await p.evaluate(function () {
    return { intacte: document.querySelector("#ktaSousSolBande").firstElementChild.__temoin === 1, centre: String(window.__carte.getCenter()) === window.__centre,
      longueur: document.querySelector(".kta-coupe-longueur").textContent };
  });
  await p.mouse.up();
  await p.waitForTimeout(400);
  const hb2 = await poignee(p, "B"), apres = (await coupe(p)).L;
  verif("pendant le glissé : ni la carte ni la bande ne se refont, la longueur suit", pendant.intacte && pendant.centre && /Ligne de/.test(pendant.longueur), pendant);
  verif("bout lâché là où le doigt l'a mené, aucune requête", loin(hb2, { x: hb.x - 110, y: hb.y + 50 }) < 2 && Math.abs(apres - avant) > 20 && s.etat.ign.length + s.etat.brgm.length === 5, { avant: hb, apres: hb2 });

  s.etat.reponse.couches = "";
  await voir(p, ACCUEIL);
  const v = await vue(p);
  t = await texte(p, FENETRE);
  verif("coupe redemandée après le glissé : une requête, forages dessinés", s.etat.ign.length === 2 && v.D.forages.length > 0 &&
    v.D.forages.every(function (f) { return f.e <= 100; }), v && v.D.forages.length);
  verif("forage pâle au-delà de la moitié de l'écart, dit dans la légende", v.D.forages.every(function (f) { return f.pale === f.e > 50; }) && /pâle au-delà de 50 m/.test(t));
  // Grossissement refait d'après deux graduations relues au pixel par le repère : la valeur écrite est celle du dessin.
  const gros = await p.evaluate(function () {
    const x = window.KtaCoupeVue.etat(), c = document.querySelector(".kta-coupe-vue"), i = document.querySelector(".kta-coupe-curseur"), l = [];
    [0.2, 0.5].forEach(function (k) {
      const r = c.getBoundingClientRect();
      c.dispatchEvent(new PointerEvent("pointermove", { clientX: r.left + r.width * k, clientY: r.top + 50, pointerType: "mouse", bubbles: true }));
      const m = i.style.transform.match(/translate\(([\d.]+)px, ([\d.]+)px\)/).slice(1).map(Number), d = window.KtaCoupeVue.etat().d;
      l.push({ x: m[0], y: m[1], d: d, z: window.KtaCoupeCalcul.altitudeA(x.D.profil, d) });
    });
    return { mesure: Math.abs((l[1].y - l[0].y) / (l[1].z - l[0].z)) / ((l[1].x - l[0].x) / (l[1].d - l[0].d)), dit: x.grossissement, texte: x.T.axe(x.grossissement) };
  });
  verif("grossissement des hauteurs : la valeur écrite est celle du dessin", Math.abs(gros.mesure / gros.dit - 1) < 0.02 && /hauteurs (grossies|réduites) [\d,]+ fois|même échelle/.test(gros.texte), gros);
  await capture(p, "a4-coupe");
  await onglet(p, "infos");
  await p.click(FENETRE + " .kta-coupe-liste summary");
  await p.waitForTimeout(200);
  await capture(p, "a5-liste");
  verif("liste ouverte : elle défile chez elle, le dessin ne bouge pas", await p.evaluate(function () {
    const c = document.querySelector(".kta-coupe-racine [data-panneau='infos']"), z = document.querySelector(".kta-coupe-vue"), y = z.getBoundingClientRect().top;
    c.scrollTop = 200;
    return c.scrollTop > 100 && z.getBoundingClientRect().top === y;
  }));
  await onglet(p, "lecture");
  await clavierOnglets(p);
  const z = await p.evaluate(function () { const r = document.querySelector(".kta-coupe-vue").getBoundingClientRect(); return { x: r.left, y: r.top, l: r.width, h: r.height }; });
  const lu1 = await texte(p, ".kta-coupe-lecture");
  await p.mouse.move(z.x + z.l * 0.8, z.y + z.h / 2);
  await p.waitForTimeout(150);
  const lu2 = await texte(p, ".kta-coupe-lecture");
  verif("repère : la lecture suit le doigt", lu1 !== lu2 && /sol à \d+ m/.test(lu2), [lu1, lu2]);
  await p.focus(".kta-coupe-vue");
  await p.keyboard.press("ArrowLeft");
  verif("repère au clavier, dit au lecteur d'écran", await texte(p, ".kta-coupe-lecture") !== lu2 &&
    (await p.getAttribute(".kta-coupe-vue", "aria-valuetext")).indexOf(await texte(p, ".kta-coupe-lecture")) === 0);
  const img = await image(p, "a6-image");
  verif("image : PNG, date dans le nom", img.type === "image/png" && /^MyKTAMap_Coupe_\d{4}-\d\d-\d\d\.png$/.test(img.nom) && img.l === 2000 && img.h > 1000, { nom: img.nom, l: img.l, h: img.h });
  await onglet(p, "infos");
  await p.click(FENETRE + " .kta-coupe-liste .kta-soussol-ligne");
  await p.waitForTimeout(500);
  verif("un forage de la liste : lu dans la coupe, entouré sur la carte ; sa fiche s'ouvre d'un bouton", await vu(p, FENETRE + " .kta-coupe-objet") && await vu(p, ".kta-coupe-anneau") && !await vu(p, ".kta-popup-point"));
  await geste(p, FENETRE, "fiche");
  verif("fiche du forage choisi, coupe toujours là", await vu(p, FENETRE) && await vu(p, ".kta-popup-point"));
  await p.evaluate(function () { window.__carte.closePopup(); });
  await fermerVue(p);

  await geste(p, ACCUEIL, "refaire");
  verif("« Refaire » : la ligne part, on repose A", (await coupe(p)).phase === "A" && !await vu(p, ".kta-coupe-poignee"));
  await p.evaluate(function () { window.__carte.setView([46.5, 2.5], 18, { animate: false }); });
  await p.waitForTimeout(400);
  await poser(p, ACCUEIL, [0.3, 0.5], [0.6, 0.5]);
  verif("ligne trop courte : dit, bouton grisé, aucune requête", /trop courte/.test(await texte(p, ACCUEIL)) && await p.isDisabled(ACCUEIL + " [data-coupe='voir']") &&
    s.etat.ign.length === 2, await coupe(p));
  await geste(p, ACCUEIL, "refaire");
  await p.evaluate(function () { window.__carte.setView([46.5, 2.5], 7, { animate: false }); });
  await p.waitForTimeout(400);
  await poser(p, ACCUEIL, [0.1, 0.2], [0.9, 0.8]);
  e = await coupe(p);
  verif("ligne trop longue : ramenée à 10 km (diamètre de la plus grande zone), dit, carte rapprochée", e.L <= 10000 && e.L > 9900 && /ramenée à 10/.test(await texte(p, ACCUEIL)) &&
    loin(await poignee(p, "A"), await poignee(p, "B")) > 100, { L: e.L, t: await texte(p, ACCUEIL) });
  await capture(p, "a7-longue");
  s.etat.reponse.couches = "panne";
  await voir(p, ACCUEIL);
  await fermerVue(p);
  if (await vu(p, ACCUEIL + " [data-coupe='chercher']")) await p.click(ACCUEIL + " [data-coupe='chercher']");
  await chercheFinie(p, "KtaSousSolCarte");
  verif("ligne au diamètre : la zone de 5 km la couvre toute, plus rien à chercher", await p.evaluate(function () {
    return window.KtaSousSolCarte.etat().res.zone.rayonKm;
  }) === 5 && !await vu(p, ACCUEIL + " [data-coupe='chercher']") && !/dépasse|hors de la zone/i.test(await texte(p, ACCUEIL)), await texte(p, ACCUEIL));
  await capture(p, "a7-longue-cherchee");
  await p.click(ACCUEIL + " [data-g='replier']");
  await p.waitForTimeout(400);
  verif("bande de la coupe réduite : longueur et « Voir la coupe » restent ; écart, recherche, texte d'envoi et avertissement s'effacent", /Ligne de/.test(await texte(p, ACCUEIL)) &&
    await vu(p, ACCUEIL + " [data-coupe='voir']") && !await vu(p, ACCUEIL + " input[name='kta-coupe-ecart']") && !await vu(p, ACCUEIL + " .kta-soussol-avert") && !await vu(p, ACCUEIL + " .kta-soussol-envoi"));
  await capture(p, "a7-longue-reduite");
  await p.click(ACCUEIL + " [data-g='replier']");
  verif("bande dépliée : texte d'envoi et avertissement reviennent", await vu(p, ACCUEIL + " .kta-soussol-avert") && await vu(p, ACCUEIL + " .kta-soussol-envoi"));
  s.etat.reponse.couches = "";
  await voir(p, ACCUEIL);
  verif("10 km : la coupe a ses couches, sans un millier de requêtes", (await vue(p)).D.fond !== null && s.etat.couches.length < 120, s.etat.couches.length);
  await capture(p, "a7-longue-coupe");
  await fermerVue(p);
  // Mesurer sur la carte de l'accueil : un seul outil à la fois, dans les deux sens.
  await p.evaluate(function () { document.getElementById("ktaOsmHomeMesureBtn").click(); });
  await p.waitForTimeout(300);
  verif("Mesurer s'arme : la coupe s'arrête, la bande de la recherche revient", (await coupe(p)).phase === null && await vu(p, "#kta-osm-mes-floater") &&
    await vu(p, ACCUEIL + " .kta-soussol-puces"));
  await p.evaluate(function () { document.querySelector("#ktaSousSolBande [data-g='chercher']").click(); });
  await p.waitForTimeout(300);
  verif("fenêtre ouverte pendant une mesure : son bandeau n'est pas par-dessus", await p.evaluate(function () {
    return getComputedStyle(document.getElementById("kta-osm-mes-floater")).visibility === "hidden";
  }));
  await capture(p, "a7-mesure-fenetre");
  await p.keyboard.press("Escape");
  await p.waitForTimeout(400);
  verif("fenêtre fermée : la mesure revient", await p.evaluate(function () {
    const f = document.getElementById("kta-osm-mes-floater");
    return !!f && getComputedStyle(f).visibility === "visible";
  }));
  await p.click(ACCUEIL + " [data-g='coupe']");
  await p.waitForTimeout(300);
  verif("coupe ouverte pendant une mesure : la mesure se ferme", !await vu(p, "#kta-osm-mes-floater") && !!(await coupe(p)).phase);
  await geste(p, ACCUEIL, "fermer");
  verif("coupe fermée : la bande de la recherche revient, plus rien sur la carte", await vu(p, ACCUEIL + " .kta-soussol-puces") && !await vu(p, ".kta-coupe-ligne") &&
    !await vu(p, ".kta-coupe-poignee"));
  verif("tuile « Coupe » à côté de la liste", await vu(p, ACCUEIL + " .kta-soussol-case[data-g='coupe']"));
  await capture(p, "a8-tuile");
  await fermer(s);
}

// Dernière coupe ouverte, lue sans le code testé : chaque verticale du fond, chaque colonne.
const lireCouches = function (p) {
  return p.evaluate(function () {
    const v = window.KtaCoupeVue.etat(), D = v.D, r = { fond: !!D.fond, verticales: 0, faux: null, ecart: 0, compares: 0, exclus: D.exclus, decrits: D.forages.filter(function (f) { return f.passes; }).length };
    if (!D.fond) return r;
    D.fond.forEach(function (q) {
      let z = window.KtaCoupeCalcul.altitudeA(D.profil, q.d) + 1e-6;
      q.c.forEach(function (x, k) {
        if (!x) return;
        r.verticales++;
        if (x.t > z + 1e-6 || x.b > x.t + 1e-6) r.faux = r.faux || { d: q.d, k: k, x: x, z: z };
        z = x.b;
      });
    });
    return r;
  });
};
// Centre à l'écran d'une passe d'un forage dessiné : celle que `quoi` choisit.
const passe = function (p, quoi) {
  return p.evaluate(function (q) {
    const v = window.KtaCoupeVue.etat(), g = v.geo, r = document.querySelector(".kta-coupe-vue").getBoundingClientRect();
    for (const f of g.dessines) {
      const i = (f.passes || []).findIndex(function (x, n) { return (q === "vide" ? f.marques[n] : x.code === q) && g.y(f.z - x.b) - g.y(f.z - x.a) > 4 && g.y(f.z - x.b) < g.bas; });
      if (i >= 0) return { x: r.left + g.x(f.d), y: r.top + (g.y(f.z - f.passes[i].a) + g.y(f.z - f.passes[i].b)) / 2, i: i, a: f.passes[i].a, b: f.passes[i].b, n: f.passes.length, id: f.o.id };
    }
    return null;
  }, quoi);
};
async function geologie(navig, fermer) {
  console.log("— C : couches géologiques —");
  const s = await surAccueil(navig), p = s.page, PASSE = FENETRE + " .kta-coupe-passe";
  await poser(p, ACCUEIL, [0.05, 0.6], [0.95, 0.35]);
  await voir(p, ACCUEIL);
  let t = await texte(p, FENETRE), r = await lireCouches(p), n = s.n();
  verif("sans recherche : relief et couches demandés, forages dessinés avec leurs couches", s.etat.brgm.length === 0 && s.etat.ign.length === 1 && s.etat.couches.length > 0 && r.decrits > 2, { r: r, n: s.etat.couches.length });
  verif("ce qui part aux couches : des rectangles arrondis, jamais les bouts", s.etat.couches.every(function (u) {
    return new URL(u).searchParams.get("bbox").split(",").every(function (x) { return Math.abs(x / 0.005 - Math.round(x / 0.005)) < 1e-6; });
  }), s.etat.couches[0]);
  verif("fond : aucune couche croisée, aucune revenue deux fois", r.fond && r.verticales > 300 && !r.faux, r);
  verif("légende par formation, de la plus jeune à la plus vieille, celles présentes seulement", await p.evaluate(function () {
    const l = Array.from(document.querySelectorAll(".kta-coupe-formations li")).map(function (e) { return e.textContent; });
    const n = l.map(function (x) { return parseInt(x, 10); });
    return l.length >= 5 && /Remblais/.test(l[0]) && l.some(function (x) { return /Calcaire grossier/.test(x); }) && !l.some(function (x) { return /Craie|gypse/.test(x); }) && n.every(function (x, i) { return !i || x > n[i - 1]; });
  }), t);
  verif("réserve : SUPPOSÉ, ce qui n'y paraît pas, solidité", /SUPPOSÉ/.test(t) && /faille/.test(t) && /fontis/.test(t) && /solidité/.test(t));
  await capture(p, "c1-couches");
  let q = await passe(p, "ATEW");
  await onglet(p, "couches");
  await p.mouse.click(q.x, q.y);
  await p.waitForTimeout(200);
  verif("onglet Couches : la solidité d'abord, le dessin en vue, la formation touchée allumée dans la légende", await p.evaluate(function (x) {
    const r = x.q.i, v = window.KtaCoupeVue.etat(), c = document.querySelector(x.f + " [data-panneau='couches']"), a = Array.from(c.querySelectorAll(".kta-coupe-touchee"));
    return v.onglet === "couches" && /jamais/i.test(c.firstElementChild.textContent) && /solidité/.test(c.firstElementChild.textContent) &&
      document.querySelector(".kta-coupe-vue").getClientRects().length > 0 && a.length === 1 && Number(a[0].getAttribute("data-rang")) === v.choix.f.rangs[r];
  }, { q: q, f: FENETRE }), await texte(p, FENETRE + " .kta-coupe-touchee"));
  await capture(p, "c2-legende");
  await p.click(FENETRE + " [data-onglet-vers='infos']");
  verif("« Lire la suite » : la réserve entière, dans Infos", await vu(p, FENETRE + " .kta-coupe-reserve") && /fontis/.test(await texte(p, FENETRE + " .kta-coupe-reserve")));
  await onglet(p, "lecture");
  t = await texte(p, PASSE);
  verif("couche touchée : profondeurs, formation, texte du forage, échappé", /Calcaire de Saint-Ouen/.test(t) && t.indexOf("<b>gras</b>") >= 0 && /De 3 m à/.test(t) && !await p.evaluate(function (x) { return document.querySelector(x).querySelector("p.kta-tx-muted b"); }, PASSE), t);
  await capture(p, "c2-passe");
  await p.click(PASSE + " [data-passe='1']");
  verif("flèche : la couche au-dessous", new RegExp("couche " + (q.i + 2) + " sur " + q.n).test(await texte(p, PASSE)), await texte(p, PASSE));
  await p.focus(FENETRE + " .kta-coupe-vue");
  await p.keyboard.press("ArrowUp");
  verif("clavier : haut et bas changent de couche, dite au lecteur d'écran", new RegExp("couche " + (q.i + 1) + " sur " + q.n).test(await texte(p, PASSE)) &&
    /Calcaire de Saint-Ouen, De 3 m/.test(await p.getAttribute(FENETRE + " .kta-coupe-vue", "aria-valuetext")), await p.getAttribute(FENETRE + " .kta-coupe-vue", "aria-valuetext"));
  // Fond touché hors de portée de toute colonne (12 px).
  const vide = await p.evaluate(function () {
    const v = window.KtaCoupeVue.etat(), g = v.geo, c = document.querySelector(".kta-coupe-vue").getBoundingClientRect(), xs = g.dessines.map(function (f) { return g.x(f.d); });
    for (const u of v.D.fond) {
      const x = g.x(u.d), k = u.c.findIndex(function (e, i) { return i > 1 && e && g.y(e.b) - g.y(e.t) > 8 && g.y(e.b) < g.bas; });
      if (k > 0 && xs.every(function (y) { return Math.abs(y - x) > 15; })) return { x: c.left + x, y: c.top + (g.y(u.c[k].t) + g.y(u.c[k].b)) / 2, k: k };
    }
    return null;
  });
  if (vide) {
    await p.mouse.click(vide.x, vide.y);
    await p.waitForTimeout(150);
  }
  verif("fond touché : la formation, dite supposée", vide && /Supposé d'après les forages voisins/.test(await texte(p, PASSE)), [vide, await texte(p, PASSE)]);
  await fermerVue(p);
  await p.click(ACCUEIL + " input[value='250']");
  await voir(p, ACCUEIL);
  r = await lireCouches(p);
  verif("écart élargi : plus de forages décrits, rien n'est redemandé", s.n() === n && r.decrits > 8 && !r.faux, { n: s.n() - n, r: r });
  q = await passe(p, "vide");
  if (q) { await p.mouse.click(q.x, q.y); await p.waitForTimeout(150); }
  verif("vide décrit par un forage : mis à part, dans la fiche, la légende et la liste", q && /vide signalé/.test(await texte(p, PASSE)) && /Vide ou carrière signalé/.test(await texte(p, FENETRE + " .kta-coupe-legendes")) &&
    /vide de \d+/.test(await texte(p, FENETRE + " .kta-coupe-liste")), [q, await texte(p, PASSE)]);
  await capture(p, "c3-vide");
  verif("forage à l'ordre impossible : écarté du fond, dit dans la liste et la fenêtre", Object.keys(r.exclus).length > 0 && /ordre impossible/.test(await texte(p, FENETRE + " .kta-coupe-liste")) &&
    /écartés des couches supposées : \d/.test(await texte(p, FENETRE)), r.exclus);
  const avec = await image(p, "c4-image");
  const encre = function () {
    return p.evaluate(function () {
      const c = document.querySelector(".kta-coupe-vue canvas"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let h = 0;
      for (let i = 0; i < d.length; i += 40) h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) % 1000003;
      return h;
    });
  };
  const e1 = await encre();
  await onglet(p, "reglages");
  await p.uncheck(FENETRE + " input[name='kta-coupe-fond']");
  await p.waitForTimeout(150);
  t = await texte(p, FENETRE);
  verif("interrupteur : le fond s'efface, la réserve et la légende suivent, les colonnes restent", await encre() !== e1 && !/SUPPOSÉ|Terrain sans couleur/.test(t) && /on ne les connaît pas/.test(t) && /Calcaire grossier/.test(t), t);
  await capture(p, "c5-sans-fond");
  await onglet(p, "lecture");
  const sans = await image(p, "c6-image-sans");
  verif("image : la même que l'écran, avec ou sans couches supposées", avec.url !== sans.url && avec.h > sans.h, [avec.h, sans.h]);
  await onglet(p, "reglages");
  await p.check(FENETRE + " input[name='kta-coupe-fond']");
  await fermerVue(p);
  verif("bande : dit que rien ne repart", /rien ne repart/.test(await texte(p, ACCUEIL)));
  await voir(p, ACCUEIL);
  verif("lire, toucher, basculer, revoir la même ligne : aucune requête", s.n() === n, s.n() - n);
  await fermerVue(p);

  // Pannes propres aux couches.
  await geste(p, ACCUEIL, "refaire");
  await p.evaluate(function () { window.__carte.setView([46.6, 2.7], 15, { animate: false }); });
  await p.waitForTimeout(300);
  await poser(p, ACCUEIL, [0.05, 0.6], [0.95, 0.35]);
  s.etat.reponse.couches = "coupee"; s.etat.reponse.vues = 0;
  await voir(p, ACCUEIL);
  t = await texte(p, FENETRE);
  verif("réponse coupée en route : ce qui est arrivé est montré, la panne est dite", /n'ont pas toutes été reçues/.test(t) && (await coupe(p)).couches.n > 0, [t, await coupe(p)]);
  await fermerVue(p);
  s.etat.reponse.couches = "refus";
  await geste(p, ACCUEIL, "refaire");
  await p.evaluate(function () { window.__carte.setView([46.7, 2.9], 15, { animate: false }); });
  await p.waitForTimeout(300);
  await poser(p, ACCUEIL, [0.05, 0.6], [0.95, 0.35]);
  await voir(p, ACCUEIL);
  verif("service refusé : la coupe s'ouvre sans couches et le dit", await vu(p, FENETRE) && !(await lireCouches(p)).decrits && /n'ont pas toutes été reçues/.test(await texte(p, FENETRE)), await texte(p, FENETRE));
  await fermerVue(p);
  // Refus par la CSP du serveur : même événement que celui du navigateur.
  await p.evaluate(function () {
    const f = window.fetch;
    window.fetch = function (u) {
      if (!/geoscience/.test(String(u))) return f.apply(window, arguments);
      const e = new Event("securitypolicyviolation", { bubbles: true });
      Object.defineProperty(e, "blockedURI", { value: String(u) });
      Object.defineProperty(e, "effectiveDirective", { value: "connect-src" });
      Object.defineProperty(e, "violatedDirective", { value: "connect-src" });
      document.dispatchEvent(e);
      return Promise.reject(new TypeError("Failed to fetch"));
    };
  });
  await voir(p, ACCUEIL);
  verif("CSP sans le nouveau domaine : coupe ouverte sans couches, l'hôte et la ligne à corriger sont nommés", await vu(p, FENETRE) &&
    /n'autorise pas encore data\.geoscience\.fr \(ligne « connect-src »\)/.test(await texte(p, FENETRE)), await texte(p, FENETRE));
  await capture(p, "c7-csp");
  await fermerVue(p);
  await p.reload();
  await fermer(s);

  const s2 = await surAccueil(navig), p2 = s2.page;
  s2.etat.reponse.retardCouches = 1500;
  await poser(p2, ACCUEIL, [0.05, 0.6], [0.95, 0.35]);
  await p2.click(ACCUEIL + " [data-coupe='voir']");
  await p2.waitForTimeout(500);
  await p2.evaluate(function () { window.KtaSousSol.definirAutorise(false); });
  await p2.waitForTimeout(1800);
  const apres = s2.etat.couches.length;
  verif("case décochée pendant les couches : abandonné, dit, plus rien ne part", !await vu(p2, FENETRE) && /coupé/.test(await texte(p2, ACCUEIL)) && !(await coupe(p2)).attente && apres <= 3, apres);
  await fermer(s2);
}

// ── Carte et coupe ensemble ──────────
// Ce que l'écran montre, relu à part : places de la carte et de la coupe, groupes posés (par la fonction que la carte appelle), anneau et
// suiveur, objet choisi. `K.grouper` et `tracer` sont comptés au passage.
const espionner = function (p) {
  return p.evaluate(function () {
    const K = window.KtaSousSolCoupe, g = K.grouper, D = window.KtaCoupeDessin, t = D.tracer, m = L.Map.prototype.invalidateSize;
    window.__n = { dessins: 0, groupes: 0, mesures: 0 };
    K.grouper = function () { window.__n.groupes++; window.__groupes = g.apply(K, arguments); return window.__groupes; };
    D.tracer = function () { window.__n.dessins++; return t.apply(D, arguments); };
    L.Map.prototype.invalidateSize = function () { window.__n.mesures++; return m.apply(this, arguments); };
  });
};
const ensembleVu = function (p, bande) {
  return p.evaluate(function (b) {
    const boite = function (e) { const r = e && e.getClientRects().length ? e.getBoundingClientRect() : null; return r && { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; };
    const centre = function (e) { const r = boite(e); return r && { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 }; };
    const carte = boite(window.__carte.getContainer()), racine = boite(document.querySelector(".kta-coupe-racine")), cadre = boite(document.querySelector(b));
    const v = window.KtaCoupeVue.etat(), corps = document.querySelector(".kta-coupe-corps"), bloc = document.querySelector(".kta-coupe-racine [data-panneau]:not([hidden])"), touchables = [], caches = [];
    // Repères des objets de la coupe : ceux qu'un vrai doigt atteint.
    document.querySelectorAll(".kta-soussol-pt").forEach(function (e) {
      const c = centre(e);
      if (!c || c.x < carte.x0 + 55 || c.x > carte.x1 - 55 || c.y < carte.y0 + 55 || c.y > carte.y1) return;
      const s = document.elementFromPoint(c.x, c.y);
      if (Array.from(document.querySelectorAll(".kta-coupe-poignee")).some(function (q) { const w = centre(q); return Math.max(Math.abs(w.x - c.x), Math.abs(w.y - c.y)) < 24; })) return;
      (s && e.contains(s) ? touchables : caches).push({ x: c.x, y: c.y, seul: !e.querySelector(".kta-soussol-groupe"), titre: e.title, dessus: s && String(s.className.baseVal || s.className || s.tagName).slice(0, 60) });
    });
    return { carte: carte, racine: racine, cadre: cadre, forme: window.KtaSousSolCoupe.etat().forme, ouverte: window.KtaSousSolCoupe.etat().ouverte,
      anneau: centre(document.querySelector(".kta-coupe-anneau")), suiveur: centre(document.querySelector(".kta-coupe-suiveur")),
      touchables: touchables, caches: caches, objet: v && v.objet ? { c: v.objet.c, id: v.objet.id } : null, passe: v && v.choix && v.choix.i, corps: !!corps && corps.getClientRects().length > 0,
      haut: bloc ? bloc.scrollTop : 0, onglet: v && v.onglet, centre: String(window.__carte.getCenter()) + window.__carte.getZoom(), n: Object.assign({}, window.__n) };
  }, bande);
};
// Où la carte doit montrer cet objet, d'après sa position et rien d'autre.
const surCarte = function (p, bande, o) {
  return p.evaluate(function (x) {
    const v = window.KtaCoupeVue.etat(), q = v.D.forages.concat(v.D.points).find(function (f) { return f.o.c === x.o.c && f.o.id === x.o.id; });
    if (!q) return null;
    const m = window.__carte, g = window.PLAN_CONFIG && window.PLAN_CONFIG.plan.georef;
    let ll = [q.o.lat, q.o.lon];
    if (/plan/.test(x.b)) {
      const r = window.KmzExport.gpsToPlan(window.KmzExport.buildTransformCalib(g), q.o.lat, q.o.lon);
      ll = window.convertCoord(r.x, r.y);
    }
    // Repère témoin : posé par Leaflet lui-même, il suit la rotation du plan.
    const t = L.marker(ll, { pane: "ktaCoupe", interactive: false, icon: L.divIcon({ className: "", iconSize: [2, 2] }) }).addTo(m), b = t.getElement().getBoundingClientRect();
    t.remove();
    return { x: b.left + 1, y: b.top + 1, d: q.d, k: q.d / v.D.L };
  }, { b: bande, o: o });
};
const groupes = function (p) {
  return p.evaluate(function () {
    const l = window.__groupes || [], ids = [];
    l.forEach(function (g) { g.objets.forEach(function (o) { ids.push(o.c + o.id); }); });
    return { n: ids.length, doubles: ids.length - new Set(ids).size, dessus: l.filter(function (g) { return g.dessus; }).reduce(function (s, g) { return s + g.objets.length; }, 0), ids: ids };
  });
};
// Objets de la coupe refaits ici : distance à la ligne par l'aire du triangle, sur les réponses fabriquées reçues.
const attendusAuSol = function (p, ecart) {
  return p.evaluate(function (m) {
    const e = window.KtaSousSolCoupe.etat(), res = (window.KtaSousSolPlan.ouvert() ? window.KtaSousSolPlan : window.KtaSousSolCarte).etat().res;
    if (!res) return null;
    let a = { lat: e.a.lat, lon: e.a.lng }, b = { lat: e.b.lat, lon: e.b.lng };
    if (window.KtaSousSolPlan.ouvert()) {
      const t = window.KmzExport.buildTransformCalib(window.PLAN_CONFIG.plan.georef), f = function (q) { const g = window.KmzExport.planToGps(t, q.lng, window.APP_CONFIG.imageHeight - q.lat); return { lat: g.lat, lon: g.lng }; };
      a = f(e.a); b = f(e.b);
    }
    const kx = 111195 * Math.cos(a.lat * Math.PI / 180), ky = 111195, bx = (b.lon - a.lon) * kx, by = (b.lat - a.lat) * ky, L2 = bx * bx + by * by, r = { carrieres: 0, mouvements: 0, cavites: 0 };
    res.objets.forEach(function (o) {
      const x = (o.lon - a.lon) * kx, y = (o.lat - a.lat) * ky, d = x * bx + y * by;
      if (o.c !== "forages" && d >= 0 && d <= L2 && Math.abs(x * by - y * bx) / Math.sqrt(L2) <= m) r[o.c]++;
    });
    return r;
  }, ecart);
};
// Un forage, ou un point au sol, dessiné : où le toucher dans la coupe.
const cible = function (p, quoi, rang) {
  return p.evaluate(function (x) {
    const v = window.KtaCoupeVue.etat(), g = v.geo, r = document.querySelector(".kta-coupe-vue").getBoundingClientRect();
    if (x.q === "sol") { const q = g.points[x.r]; return q && { x: r.left + g.x(q.d), y: r.top + g.ySol(q.d), o: { c: q.o.c, id: q.o.id } }; }
    const l = g.dessines.filter(function (f) { return f.passes; }).sort(function (a, b) { return a.d - b.d; }), f = l[x.r < 0 ? l.length + x.r : x.r], i = Math.min(1, f.passes.length - 1);
    return { x: r.left + g.x(f.d), y: r.top + (g.y(f.z - f.passes[i].a) + Math.min(g.bas, g.y(f.z - f.passes[i].b))) / 2, o: { c: f.o.c, id: f.o.id } };
  }, { q: quoi, r: rang });
};
const memeObjet = function (a, b) { return !!a && !!b && a.c === b.c && a.id === b.id; };
const tot = function (c) { return c.carrieres + c.mouvements + c.cavites; };
const CLIC = async function (p, q) { await p.mouse.click(q.x, q.y); await p.waitForTimeout(450); };
async function ensemble(navig, fermer) {
  for (const cas of [["accueil", 390, 844], ["accueil", 1024, 1366], ["accueil", 1366, 1024], ["plan", 390, 844], ["plan", 844, 390], ["plan-tourne", 390, 844]]) {
    const ou = cas[0], bande = ou === "accueil" ? ACCUEIL : PLAN, nom = ou + " " + cas[1] + "×" + cas[2], cote = cas[1] > cas[2];
    console.log("— E : carte et coupe ensemble, " + nom + " —");
    const s = await (ou === "accueil" ? surAccueil : surPlan)(navig, { taille: { width: cas[1], height: cas[2] } }), p = s.page;
    await espionner(p);
    if (ou !== "accueil") {
      await p.evaluate(function (t) { if (t) window.MapBearing.setManuel(35); window.KtaSousSolPlan.ouvrir(); }, ou === "plan-tourne");
      await p.waitForTimeout(500);
    }
    await poser(p, bande, [0.05, 0.3], [0.95, 0.65]);
    await voir(p, bande);
    await p.waitForTimeout(500);
    let e = await ensembleVu(p, bande), g = await groupes(p), n = s.n();
    const aire = cote ? e.racine.x0 - e.carte.x0 : e.racine.y0 - Math.max(0, e.carte.y0);
    verif("carte et coupe à l'écran ensemble, sans se couvrir", e.ouverte && e.forme === "deux" && e.corps && aire > (cote ? 380 : 230) && (ou !== "accueil" || (cote ? e.carte.x1 <= e.racine.x0 + 1 : e.carte.y1 <= e.racine.y0 + 1)), e);
    verif("forages de la coupe posés sur la carte sans recherche, une fois chacun", s.etat.brgm.length === 0 && g.dessus === (await coupe(p)).forages && g.dessus > 3 && !g.doubles, { g: g.dessus, c: (await coupe(p)).forages });
    // Poignée, position suivie, POI du plan passent devant (décision produit) : pas les repères eux-mêmes.
    e.caches = e.caches.filter(function (x) { return /kta-soussol/.test(x.dessus); });
    verif("leurs repères sous un vrai doigt, aucun sous un autre", e.touchables.length > 2 && !e.caches.length, { touchables: e.touchables.length, caches: e.caches });
    verif("sans recherche : une note le dit, et propose de chercher ; l'onglet Réglages en porte le nombre", /pas encore cherchés ici/.test(await texte(p, FENETRE)) && /\d/.test(await texte(p, FENETRE + " [data-onglet='reglages']")) &&
      (await onglet(p, "reglages"), await vu(p, FENETRE + " [data-coupe='chercher']")));
    await onglet(p, "lecture");
    verif("date et crédit du BRGM avec ces forages", /BRGM/.test(await p.evaluate(function (a) {
      return (a ? document.querySelector(".kta-osm-home-footer") : document.querySelector("#map .leaflet-control-attribution")).textContent;
    }, ou === "accueil")));
    await capture(p, "e-" + ou + "-" + cas[1] + "-1");

    // De la coupe vers la carte.
    let q = await cible(p, "forage", 1);
    const avant = e.centre;
    await CLIC(p, q);
    e = await ensembleVu(p, bande);
    let la = await surCarte(p, bande, q.o);
    verif("forage touché dans la coupe : lu, et entouré sur la carte à sa place", memeObjet(e.objet, q.o) && loin(e.anneau, la) < 2 && await vu(p, FENETRE + " .kta-coupe-objet"), { objet: e.objet, voulu: q.o, anneau: e.anneau, la: la });
    verif("il était visible : la carte n'a pas bougé", e.centre === avant, [avant, e.centre]);
    // Doigt qui glisse sur la coupe : le suiveur court le long de A-B, rien n'est redessiné ni reposé.
    const z = await p.evaluate(function () { const r = document.querySelector(".kta-coupe-vue").getBoundingClientRect(); return { x: r.left, y: r.top, l: r.width, h: r.height }; });
    const n0 = (await ensembleVu(p, bande)).n;
    await p.evaluate(function () {
      window.__mut = 0;
      window.__obs = new MutationObserver(function (l) { window.__mut += l.filter(function (x) { return Array.from(x.addedNodes).concat(Array.from(x.removedNodes)).some(function (k) { return k.className && /kta-soussol-pt/.test(k.className); }); }).length; });
      window.__obs.observe(window.__carte.getContainer(), { childList: true, subtree: true });
    });
    await p.mouse.move(z.x + z.l * 0.2, z.y + z.h * 0.9);
    await p.mouse.down();
    const suivis = [];
    for (let i = 0; i <= 20; i++) {
      await p.mouse.move(z.x + z.l * (0.2 + 0.03 * i), z.y + z.h * 0.9);
      if (i % 10 === 0) {
        const ha = await poignee(p, "A"), hb = await poignee(p, "B"), k = await p.evaluate(function () { const v = window.KtaCoupeVue.etat(); return v.d / v.D.L; }), w = (await ensembleVu(p, bande)).suiveur;
        suivis.push({ ecart: loin(w, { x: ha.x + (hb.x - ha.x) * k, y: ha.y + (hb.y - ha.y) * k }), k: k });
      }
    }
    e = await ensembleVu(p, bande);
    verif("un point suit le doigt le long de A-B sur la carte", suivis.every(function (x) { return x.ecart < 2.5; }) && suivis[2].k - suivis[0].k > 0.4, suivis);
    verif("suivre le doigt : ni dessin refait, ni repères reposés, ni carte remesurée ou déplacée", e.n.dessins === n0.dessins && e.n.groupes === n0.groupes && e.n.mesures === n0.mesures &&
      e.centre === avant && await p.evaluate(function () { window.__obs.disconnect(); return window.__mut; }) === 0, [n0, e.n]);
    await p.mouse.up();
    await p.waitForTimeout(300);

    // De la carte vers la coupe.
    e = await ensembleVu(p, bande);
    const isoles = function () { return e.touchables.filter(function (x) { return x.seul && loin(x, e.anneau) > 30; }); };
    let seuls = isoles();
    for (let i = 0; i < 2 && !seuls.length; i++) {
      const cran = await p.evaluate(function () { return window.__carte.getZoom(); });
      await CLIC(p, e.touchables[Math.floor(e.touchables.length / 2)]);
      e = await ensembleVu(p, bande);
      verif("groupe de la coupe touché : la carte se rapproche, la coupe reste", e.ouverte && await p.evaluate(function () { return window.__carte.getZoom(); }) > cran);
      seuls = isoles();
    }
    if (seuls.length) {
      await CLIC(p, seuls[0]);
      e = await ensembleVu(p, bande);
      verif("repère touché sur la carte : choisi dans la coupe, sans fiche par-dessus", e.objet && loin(await surCarte(p, bande, e.objet), seuls[0]) < 2 && loin(e.anneau, seuls[0]) < 2 && !await vu(p, ".leaflet-popup"), [e.objet, seuls[0], e.anneau, e.centre, avant]);
      await CLIC(p, e.anneau);
      verif("touché une seconde fois : sa fiche", await vu(p, ".kta-popup-point"));
      await p.evaluate(function () { window.__carte.closePopup(); });
      await p.waitForTimeout(300);
    } else verif("un repère seul à toucher sur la carte", false, e.touchables);

    // Forage hors de vue : la carte vient à lui.
    await p.evaluate(function () { const c = window.__carte; c.setView(window.KtaSousSolCoupe.etat().b, c.getZoom() + 2, { animate: false }); });
    await p.waitForTimeout(300);
    const parti = (await ensembleVu(p, bande)).centre;
    q = await cible(p, "forage", 0);
    await CLIC(p, q);
    e = await ensembleVu(p, bande);
    verif("forage hors de vue : la carte vient le montrer, hors de la coupe et des barres", e.centre !== parti && loin(e.anneau, await surCarte(p, bande, q.o)) < 2 && e.anneau.x > e.carte.x0 + 20 &&
      (cote ? e.anneau.x < e.racine.x0 - 20 : e.anneau.y < e.cadre.y0 - 10) && e.anneau.y > 45, e.anneau);

    // Plein écran, carte entière, retour.
    const mesures = e.n.mesures;
    await geste(p, FENETRE, "agrandir");
    let f = await ensembleVu(p, bande);
    verif("agrandie : la coupe prend l'écran, même forage, la carte n'est pas remesurée", f.forme === "plein" && f.racine.x1 - f.racine.x0 > cas[1] - 2 && f.racine.y1 - f.racine.y0 > cas[2] * (ou === "accueil" ? 0.98 : 0.6) &&
      memeObjet(f.objet, q.o) && f.passe === e.passe && f.n.mesures === mesures && await vu(p, FENETRE + " [data-coupe='reduire']"), f);
    await capture(p, "e-" + ou + "-" + cas[1] + "-2plein");
    await onglet(p, "couches");
    await p.evaluate(function (x) { document.querySelector(x).scrollTop = 40; }, PANNEAU);
    const defile = (await ensembleVu(p, bande)).haut;
    await geste(p, FENETRE, "carte");
    f = await ensembleVu(p, bande);
    // Part de l'écran laissée à la carte.
    const part = function (x) {
      const c = x.carte, b = x.cadre, l = Math.min(c.x1, cas[1]) - c.x0, h = Math.min(c.y1, cas[2]) - Math.max(0, c.y0);
      return (l * h - (ou === "accueil" ? 0 : (b.x1 - b.x0) * (b.y1 - b.y0))) / (cas[1] * cas[2]);
    };
    verif("« Voir sur la carte » : la carte entière, le forage entouré en vue, le retour bien visible", f.forme === "carte" && !f.corps && part(f) > part(e) * 1.25 && loin(f.anneau, await surCarte(p, bande, q.o)) < 2 &&
      f.anneau.y < f.cadre.y0 && f.anneau.y > f.carte.y0 && await p.evaluate(function (x) {
        const r = document.querySelector(x + " [data-coupe='retour']").getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return r.height >= 43.5 && r.width > 100 && !!t.closest("[data-coupe='retour']");
      }, FENETRE), { forme: f.forme, parts: [part(e), part(f)], anneau: f.anneau, cadre: f.cadre });
    await capture(p, "e-" + ou + "-" + cas[1] + "-3carte");
    await geste(p, FENETRE, "retour");
    f = await ensembleVu(p, bande);
    verif("retour : la coupe telle qu'on l'a laissée (plein écran, forage, couche, onglet, défilement)", f.forme === "plein" && f.corps && f.onglet === "couches" && memeObjet(f.objet, q.o) && f.passe === e.passe && Math.abs(f.haut - defile) < 2, [f.forme, f.objet, f.passe, f.haut, defile]);
    await p.keyboard.press("Escape");
    await p.waitForTimeout(250);
    f = await ensembleVu(p, bande);
    verif("Échap : du plein écran à côté de la carte, sans quitter la coupe ni la carte", f.forme === "deux" && f.ouverte && memeObjet(f.objet, q.o));
    verif("aucune requête depuis l'ouverture : toucher, agrandir, carte, retour", s.n() === n, s.n() - n);

    // Recherche autour de la ligne : carrières, cavités, mouvements sur la ligne du sol.
    await onglet(p, "reglages");
    await p.click(FENETRE + " [data-coupe='chercher']");
    await chercheFinie(p, ou === "accueil" ? "KtaSousSolCarte" : "KtaSousSolPlan");
    verif("recherche finie : onglet resté ouvert", (await ensembleVu(p, bande)).onglet === "reglages");
    n = s.n();
    f = await ensembleVu(p, bande);
    const voulus = await attendusAuSol(p, 100);
    const lus = function () {
      return p.evaluate(function () {
        const v = window.KtaCoupeVue.etat(), r = { carrieres: 0, mouvements: 0, cavites: 0, dessines: v.geo.points.length, forages: v.D.forages.length, bas: 0 };
        v.D.points.forEach(function (x) { r[x.o.c]++; });
        // Posé sur la ligne du sol : l'encre du repère juste au-dessus d'elle, rien d'eux dessous.
        v.geo.points.forEach(function (x) { r.bas = Math.max(r.bas, Math.abs(v.geo.ySol(x.d) + 9 - v.geo.y(window.KtaCoupeCalcul.altitudeA(v.D.profil, x.d)))); });
        return r;
      });
    };
    let c = await lus();
    verif("recherche depuis la coupe : elle reste ouverte, carrières, mouvements et cavités de la bande y entrent, au sol", f.ouverte && s.etat.brgm.length >= 4 && voulus && tot(voulus) > 0 &&
      ["carrieres", "mouvements", "cavites"].every(function (k) { return c[k] === voulus[k]; }) && c.dessines > 0 && c.bas < 0.01, { c: c, voulus: voulus });
    let t = await texte(p, FENETRE);
    verif("légende : place au sol seulement, profondeur non connue ; plus de note", /place au sol seulement, profondeur non connue/.test(t) && !/pas encore cherchés/.test(t) && /mouvements de terrain : BRGM, reçus le/.test(t), t);
    g = await groupes(p);
    verif("recherche et coupe : aucun repère en double sur la carte", !g.doubles && g.dessus === (await coupe(p)).forages + tot(c), g.doubles);
    q = await cible(p, "sol", 0);
    await CLIC(p, q);
    f = await ensembleVu(p, bande);
    verif("point au sol touché : lu, sans profondeur, entouré sur la carte ; l'onglet Lecture s'ouvre", f.onglet === "lecture" && await vu(p, FENETRE + " .kta-coupe-passe") && memeObjet(f.objet, q.o) && /sa profondeur n'est pas connue/.test(await texte(p, FENETRE + " .kta-coupe-passe")) && loin(f.anneau, await surCarte(p, bande, q.o)) < 2, [f.objet, q.o]);
    const dite = await texte(p, ".kta-coupe-lecture");
    verif("point au sol choisi : la phrase du repère ne nomme pas un forage voisin", /sol à/.test(dite) && !/forage/.test(dite), dite);
    await capture(p, "e-" + ou + "-" + cas[1] + "-4sol");
    const image1 = await image(p, "e-" + ou + "-" + cas[1] + "-5image");
    const puce = function (k) { return p.evaluate(function (x) { document.querySelector(x).click(); }, FENETRE + " .kta-soussol-puce[data-c='" + k + "']").then(function () { return p.waitForTimeout(400); }); };
    const type = q.o.c;
    await puce(type);
    c = await lus(); g = await groupes(p);
    verif("puce décochée : ce calque quitte la coupe et la carte, son choix aussi", c[type] === 0 && tot(c) === tot(voulus) - voulus[type] && !g.ids.some(function (x) { return x.indexOf(type) === 0; }) && !await vu(p, ".kta-coupe-anneau"), c);
    await puce("forages");
    c = await lus(); g = await groupes(p);
    verif("puce des forages : dans la coupe comme sur la carte", c.forages === 0 && !g.ids.some(function (x) { return x.indexOf("forages") === 0; }), c);
    await puce("forages");
    for (const k of ["carrieres", "mouvements", "cavites"]) if (k !== type) await puce(k);
    const image2 = await image(p, "e-" + ou + "-" + cas[1] + "-6image-sans");
    // Un par repère dessiné, un par ligne de légende ; sans eux, plus rien de leur teinte.
    const dit = function (x) { return /place au sol seulement/.test(x.textes); }, sortes = ["carrieres", "mouvements", "cavites"].filter(function (k) { return voulus[k]; }).length;
    verif("image : les points au sol et leur légende y sont", image1.h > image2.h && dit(image1) && !dit(image2) && image1.formes > sortes && image2.formes === 0,
      [image1.h, image2.h, dit(image1), dit(image2), image1.formes, image2.formes]);
    for (const k of ["carrieres", "mouvements", "cavites"]) await puce(k);
    verif("filtrer, toucher, enregistrer : aucune requête", s.n() === n, s.n() - n);

    // Bout déplacé : la coupe affichée n'est plus la sienne.
    const prise = function () {
      const r = Array.from(document.querySelectorAll(".kta-coupe-poignee")).find(function (x) { return x.textContent === "B"; }).getBoundingClientRect(), s = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!s && !!s.closest(".kta-coupe-poignee");
    };
    for (let i = 0; i < 6 && (i === 0 || !await p.evaluate(prise)); i++) {
      await p.evaluate(function () { const e = window.KtaSousSolCoupe.etat(); window.KtaSousSolCoupe.centrer([(e.a.lat + e.b.lat) / 2, (e.a.lng + e.b.lng) / 2], window.__carte.getZoom() - 1); });
      await p.waitForTimeout(400);
    }
    const h = await poignee(p, "B");
    await glisser(p, h, cote ? -60 : -45, -25);
    const perime = await vu(p, FENETRE + " .kta-coupe-perimee");
    await p.mouse.up();
    await p.waitForTimeout(500);
    g = await groupes(p);
    verif("bout déplacé : dite périmée pendant le geste, fermée après, dit pourquoi ; ses forages s'en vont, la recherche reste, rien ne part", perime && !await vu(p, FENETRE) && /Ligne déplacée/.test(await texte(p, bande)) &&
      g.dessus === 0 && g.n > 0 && s.n() === n, { perime: perime, g: g.dessus, n: g.n, t: await texte(p, bande) });
    await voir(p, bande);
    await geste(p, FENETRE, "quitter");
    g = await groupes(p);
    verif("coupe quittée : la bande de la ligne revient, prête à la revoir", !await vu(p, FENETRE) && await vu(p, bande + " [data-coupe='voir']") && g.dessus > 0);
    await geste(p, bande, "fermer");
    g = await groupes(p);
    verif("outil Coupe fermé : il ne reste que les points de la recherche, et rien de la coupe", g.dessus === 0 && g.n > 0 && !await vu(p, ".kta-coupe-suiveur") && await p.evaluate(function () {
      return !document.querySelector(".kta-coupe-en-deux, .kta-coupe-en-plein, .kta-coupe-en-carte, .kta-coupe-anneau");
    }), g.dessus);
    await fermer(s);
  }
  // Sans recherche, tout part avec la coupe ; une couche en panne se dit.
  console.log("— E : panne d'une couche, coupe quittée sans recherche —");
  const s = await surAccueil(navig), p = s.page;
  await espionner(p);
  await poser(p, ACCUEIL, [0.05, 0.6], [0.95, 0.35]);
  await voir(p, ACCUEIL);
  verif("forages de la coupe sur la carte", await vu(p, ".kta-soussol-pt"));
  await geste(p, FENETRE, "refaire");
  verif("ligne refaite : ses forages quittent la carte, la coupe se ferme", !await vu(p, ".kta-soussol-pt") && !await vu(p, FENETRE) && (await coupe(p)).phase === "A");
  await poser(p, ACCUEIL, [0.05, 0.6], [0.95, 0.35]);
  s.etat.reponse.panne = "ms:MVT_LOCALISE";
  await voir(p, ACCUEIL);
  await onglet(p, "reglages");
  s.etat.reponse.retard = 900;
  await p.click(FENETRE + " [data-coupe='chercher']");
  await p.waitForTimeout(350);
  await onglet(p, "infos");
  const barre = await etatAttente(p);
  verif("recherche depuis la coupe : barre d'avancement visible quel que soit l'onglet, dessin en vue", !!barre && /sur 4/.test(barre.texte) && await vu(p, FENETRE + " .kta-coupe-vue"), barre);
  await capture(p, "e-attente");
  await chercheFinie(p, "KtaSousSolCarte");
  s.etat.reponse.retard = 0;
  await onglet(p, "lecture");
  const t = await texte(p, FENETRE + " .kta-coupe-etat");
  verif("une couche en panne : nommée sans ouvrir un onglet, et de quoi redemander", /n'a pas répondu pour : Mouvements de terrain/.test(t) && await vu(p, FENETRE + " .kta-coupe-etat") && await etatAttente(p) === null &&
    (await onglet(p, "reglages"), await vu(p, FENETRE + " [data-coupe='chercher']")), t);
  await capture(p, "e-panne");
  await s.ctx.setOffline(true);
  await p.waitForTimeout(400);
  await onglet(p, "lecture");
  verif("hors ligne, la coupe ouverte : dit sans ouvrir un onglet", /hors ligne/i.test(await texte(p, FENETRE + " .kta-coupe-etat")) && await vu(p, FENETRE + " .kta-coupe-etat"), await texte(p, FENETRE + " .kta-coupe-etat"));
  await s.ctx.setOffline(false);
  await p.waitForTimeout(400);
  // Ligne à cheval sur la zone cherchée.
  await geste(p, FENETRE, "refaire");
  await p.evaluate(function () { const c = window.__carte, z = c.getCenter(); c.setView([z.lat, z.lng + 0.022], 15, { animate: false }); });
  await p.waitForTimeout(300);
  await poser(p, ACCUEIL, [0.05, 0.6], [0.95, 0.35]);
  await voir(p, ACCUEIL);
  verif("ligne hors de la zone cherchée : dit, et propose d'y chercher", /sort de la zone cherchée/.test(await texte(p, FENETRE + " .kta-coupe-manques")) && (await onglet(p, "reglages"), true) && await vu(p, FENETRE + " [data-coupe='chercher']"), await texte(p, FENETRE + " .kta-coupe-manques"));
  await fermer(s);
  // Urgence déclenchée la coupe agrandie : l'outil se ferme de lui-même, l'écran lui revient tout entier.
  console.log("— E : urgence pendant la coupe agrandie —");
  const u = await surPlan(navig), q = u.page;
  await q.evaluate(function () { window.KtaSousSolPlan.ouvrir(); });
  await poser(q, PLAN, [0.05, 0.3], [0.95, 0.65]);
  await voir(q, PLAN);
  await geste(q, FENETRE, "agrandir");
  const touchable = await q.evaluate(function () {
    const b = document.getElementById("kta-refonte-counter-sortie"), r = b.getBoundingClientRect();
    return { sous: document.querySelector(".kta-coupe-racine").getBoundingClientRect().top, bouton: b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) };
  });
  verif("coupe agrandie sur un plan : le bouton d'urgence reste sous le doigt", touchable.bouton && touchable.sous >= 40, touchable);
  await q.evaluate(function () { window.ItiSurvol.urgenceEnCours = function () { return "secours"; }; });
  await q.waitForTimeout(1600);
  verif("urgence : la coupe et l'outil s'effacent, rien ne reste d'eux", !await vu(q, FENETRE) && !await vu(q, PLAN) && !(await coupe(q)).phase && await q.evaluate(function () {
    return !document.querySelector(".kta-coupe-en-deux, .kta-coupe-en-plein, .kta-coupe-en-carte, .kta-coupe-anneau, .kta-coupe-ligne, .kta-soussol-pt");
  }));
  await fermer(u);
}

async function refus(navig, fermer) {
  console.log("— R : refus, pannes, relief absent —");
  let s = await surAccueil(navig, { ls: { [CLE]: "0" } }), p = s.page;
  const grise = function () { return p.isDisabled(ACCUEIL + " [data-coupe='voir']"); };
  await poser(p, ACCUEIL, [0.1, 0.6], [0.9, 0.3]);
  verif("case décochée : dit, bouton grisé, rien à chercher", /coupé/.test(await texte(p, ACCUEIL)) && await grise() && !await vu(p, ACCUEIL + " [data-coupe='chercher']"), await texte(p, ACCUEIL));
  const forcer = function () {
    const S = window.KtaSousSol, rien = function () { /* attendu */ };
    return S.profil({ lat: 46.5, lon: 2.5 }, { lat: 46.51, lon: 2.5 }).catch(rien).then(function () { return S.couches(S.carreau({ lat: 46.5, lon: 2.5 })); }).catch(rien);
  };
  await p.evaluate(forcer);
  verif("case décochée : ZÉRO REQUÊTE, même appelé par le code", s.n() === 0, s.etat);
  await capture(p, "r1-coupe");
  await geste(p, ACCUEIL, "rallumer");
  verif("rallumée : rien ne part encore, « Voir la coupe » s'ouvre", s.n() === 0 && !await grise());
  await s.ctx.setOffline(true);
  await p.waitForTimeout(400);
  verif("hors ligne : dit, bouton grisé, zéro requête", /hors ligne/.test(await texte(p, ACCUEIL)) && await grise() && s.n() === 0, await texte(p, ACCUEIL));
  await s.ctx.setOffline(false);
  await p.waitForTimeout(400);
  s.etat.reponse.profil = "mer";
  await voir(p, ACCUEIL);
  verif("mer ou étranger : dit, pas de fenêtre", !await vu(p, FENETRE) && /ne connaît pas le relief/.test(await texte(p, ACCUEIL)), await texte(p, ACCUEIL));
  s.etat.reponse.profil = "panne";
  await geste(p, ACCUEIL, "refaire");
  await poser(p, ACCUEIL, [0.1, 0.5], [0.9, 0.5]);
  await voir(p, ACCUEIL);
  verif("service en panne : dit, pas de fenêtre", !await vu(p, FENETRE) && /panne/.test(await texte(p, ACCUEIL)), await texte(p, ACCUEIL));
  s.etat.reponse.profil = "trou";
  await voir(p, ACCUEIL);
  verif("trou dans le relief : la part inconnue est dite, rien n'y est inventé", /Relief inconnu de l'IGN sur (1\d|2\d) %/.test(await texte(p, FENETRE)) &&
    (await vue(p)).D.profil.filter(function (x) { return x.z === null; }).length > 5, await texte(p, FENETRE));
  await capture(p, "r2-trou");
  await fermerVue(p);
  s.etat.reponse.profil = ""; s.etat.reponse.retard = 1200;
  await geste(p, ACCUEIL, "refaire");
  await poser(p, ACCUEIL, [0.1, 0.4], [0.9, 0.6]);
  await p.click(ACCUEIL + " [data-coupe='voir']");
  await p.waitForTimeout(150);
  await p.evaluate(function () { window.KtaSousSol.definirAutorise(false); });
  await p.waitForTimeout(1500);
  verif("case décochée en pleine demande : abandonnée, dit, pas de fenêtre", !await vu(p, FENETRE) && /coupé/.test(await texte(p, ACCUEIL)) && !(await coupe(p)).attente);
  await fermer(s);
  s = await ouvrir(navig, { incognito: true }); p = s.page;
  await p.evaluate(forcer);
  verif("incognito : zéro requête", s.n() === 0);
  await fermer(s);
}

async function lidar(navig, fermer) {
  console.log("— L : LiDAR HD, RGE ALTI —");
  let s = await surAccueil(navig), p = s.page;
  const sources = function (depuis) { return s.etat.ign.slice(depuis || 0).map(source).join(); };
  const sols = async function () { return (await vue(p)).D.profil; };
  await poser(p, ACCUEIL, [0.1, 0.6], [0.9, 0.3]);
  await voir(p, ACCUEIL);
  let t = await texte(p, FENETRE), l = await sols();
  verif("LiDAR HD sur toute la ligne : une requête, source, pas et limite lisibles", sources() === "lidar" && /Surface du sol \(IGN, LiDAR HD, 50 cm\)/.test(t) && /LiDAR HD au pas de 50 cm/.test(t) &&
    /ni galerie ni vide/.test(t) && /pas forcément un fontis/.test(t) && !/RGE ALTI/.test(t) && l.length > 100 && Math.abs(l[0].z - 100) < 0.01, { s: sources(), t: t, n: l.length });
  await capture(p, "l1-lidar");
  // Graduations relues sur un vrai canevas, le même relief à deux altitudes : le bord gauche de chaque nombre, dans le cadre.
  const bords = await p.evaluate(function () {
    const D = window.KtaCoupeVue.etat().D, N = window.KtaCoupeDessin;
    const T = new Proxy({}, { get: function (_, k) {
      return k === "alti" ? function (z, m) { return z.toLocaleString("fr-FR") + (m ? " m" : ""); } : function () { return ""; };
    } });
    return [0, 1100].map(function (plus) {
      const ctx = document.createElement("canvas").getContext("2d"), l = [], ecrire = ctx.fillText;
      ctx.canvas.width = 390; ctx.canvas.height = 260;
      ctx.fillText = function (x, a) {
        if (ctx.textAlign === "right" && / m$|^\d[\d\s]*$/.test(x)) l.push([x, a - ctx.measureText(x).width]);
        return ecrire.apply(ctx, arguments);
      };
      const r = N.tracer(ctx, { x: 0, y: 0, l: 390, h: 260 }, Object.assign({}, D, { forages: [], points: [], niveaux: [], fond: null,
        profil: D.profil.map(function (q) { return { d: q.d, z: q.z === null ? null : q.z + plus }; }) }), T, N.teintes(), null);
      return { l: l, x0: r.x(0) };
    });
  });
  verif("altitudes de plus de 1 000 m : aucun chiffre coupé à gauche ; en dessous, la marge ne bouge pas", bords.every(function (b) {
    return b.l.length >= 2 && b.l.every(function (x) { return x[1] >= 0; });
  }) && /^1\s\d{3} m$/.test(bords[1].l[bords[1].l.length - 1][0]) && bords[0].x0 === 38, bords);
  let img = await image(p, "l1-image-lidar");
  verif("image : même source, même limite", /LiDAR HD au pas de 50 cm/.test(img.textes) && /LiDAR HD, 50 cm/.test(img.textes) && /ni galerie ni vide/.test(img.textes.replace(/\s+/g, " ")), img.textes);
  await fermerVue(p);

  s.etat.reponse.profil = "bordLidar";
  await geste(p, ACCUEIL, "refaire");
  await poser(p, ACCUEIL, [0.1, 0.4], [0.9, 0.6]);
  await voir(p, ACCUEIL);
  t = await texte(p, FENETRE); l = await sols();
  verif("LiDAR HD absent sur une partie : TOUTE la ligne au RGE ALTI, une seule requête de plus, dit", sources(1) === "lidar,rge" && /RGE ALTI, moins fin/.test(t) && /Surface du sol \(IGN, RGE ALTI\)/.test(t) &&
    !/ni galerie ni vide/.test(t) && !/Relief inconnu/.test(t) && l.every(function (x) { return x.z >= 100 + ECART_RGE - 2.1; }) && Math.abs(l[0].z - 100 - ECART_RGE) < 0.01, { s: sources(1), t: t });
  await capture(p, "l2-rge");
  img = await image(p, "l2-image-rge");
  verif("image du repli : RGE ALTI dit, LiDAR jamais annoncé comme source", /RGE ALTI, moins fin/.test(img.textes) && !/au pas de 50 cm/.test(img.textes), img.textes);
  await fermerVue(p);

  s.etat.reponse.profil = ""; s.etat.reponse.trop429 = 2;
  let n = s.etat.ign.length;
  await geste(p, ACCUEIL, "refaire");
  await poser(p, ACCUEIL, [0.1, 0.5], [0.9, 0.5]);
  await voir(p, ACCUEIL);
  verif("429 passager : attendu, la coupe s'ouvre, toujours au LiDAR HD", await vu(p, FENETRE) && sources(n) === "lidar,lidar,lidar" && /LiDAR HD au pas de 50 cm/.test(await texte(p, FENETRE)), sources(n));
  await fermerVue(p);
  s.etat.reponse.trop429 = 99; n = s.etat.ign.length;
  await geste(p, ACCUEIL, "refaire");
  await poser(p, ACCUEIL, [0.1, 0.55], [0.9, 0.45]);
  await p.click(ACCUEIL + " [data-coupe='voir']");
  await attendre(p, function () { return !window.KtaSousSolCoupe.etat().attente; }, 20000);
  await p.waitForTimeout(400);
  verif("429 qui dure : quatre essais au plus, puis dit, sans fenêtre", !await vu(p, FENETRE) && sources(n) === "lidar,lidar,lidar,lidar" && /panne|réessaie|plus tard/i.test(await texte(p, ACCUEIL)), { s: sources(n), t: await texte(p, ACCUEIL) });
  n = s.etat.ign.length;
  await p.click(ACCUEIL + " [data-coupe='voir']");
  await p.waitForTimeout(300);
  await p.evaluate(function () { window.KtaSousSol.definirAutorise(false); });
  await p.waitForTimeout(5000);
  verif("case décochée pendant l'attente d'un 429 : plus rien ne part", s.etat.ign.length - n <= 1, s.etat.ign.length - n);
  s.etat.reponse.trop429 = 0;
  // Altitude d'un point seul, dite avec son relief.
  const pt = function () { return p.evaluate(function () { window.KtaSousSol.definirAutorise(true); return window.KtaSousSol.altitude(46.5, 2.5); }); };
  n = s.etat.ign.length;
  const z1 = await pt();
  s.etat.reponse.point = "horsLidar";
  const z2 = await pt();
  verif("altitude d'un point : LiDAR HD, sinon RGE ALTI, source rendue", z1.source === "lidar" && z1.z === SOL_POINT && z2.source === "rge" && z2.z === SOL_POINT + ECART_RGE && sources(n) === "lidar,lidar,rge", [z1, z2, sources(n)]);
  await fermer(s);

  s = await surPlan(navig); p = s.page;
  s.etat.reponse.point = "horsLidar";
  await profondeurs(p, { "0": -12, "-1": -21.5 });
  await p.evaluate(function () { window.setPlanPointSol(null, { fx: 0.4, fy: 0.4 }); window.KtaSousSolPlan.ouvrir(); });
  await p.waitForTimeout(400);
  await poser(p, PLAN, [0.05, 0.3], [0.95, 0.5]);
  await voir(p, PLAN);
  t = await texte(p, FENETRE);
  const D = (await vue(p)).D, niv = D.niveaux[0];
  verif("point choisi hors LiDAR HD : la ligne passe entière au RGE ALTI, jamais deux reliefs", sources() === "lidar,lidar,rge,rge" && /RGE ALTI, moins fin/.test(t) && Math.abs(D.profil[0].z - 100 - ECART_RGE) < 0.01 &&
    !!niv && Math.abs(niv.zSol - (SOL_POINT + ECART_RGE - 12)) < 0.01, { s: sources(), z: D.profil[0], niv: niv });
  await fermerVue(p);
  n = s.etat.ign.length;
  await voir(p, PLAN);
  verif("même coupe revue : rien ne repart", s.etat.ign.length === n && await vu(p, FENETRE), sources(n));
  await fermer(s);
}

const profondeurs = function (p, t) {
  return p.evaluate(function (x) {
    window.APP_CONFIG.multiLevel = true;
    window.PLAN_CONFIG.plan.niveauxProfondeur = x === "usine" ? window.proposerProfondeurs([0, -1, -2]) : x || undefined;
    window.KtaSousSol.definirAutorise(true);       // redit la bande
  }, t).then(function () { return p.waitForTimeout(250); });
};
async function plan(navig, fermer) {
  console.log("— P : plan calé, galeries —");
  const s = await surPlan(navig), p = s.page;
  const groupes = function () {
    return p.evaluate(function () { return (window.layerEditor ? window.layerEditor.getLayers().length : 0) + "/" + (window.editorPoints || []).length; });
  };
  const avant = await groupes();
  await profondeurs(p, null);
  await p.evaluate(function () { window.KtaSousSolPlan.ouvrir(); });
  await p.waitForTimeout(500);
  verif("bouton « Coupe du terrain » dans la bande du plan, sans recherche", await vu(p, PLAN + " [data-g='coupe']"));
  await capture(p, "p0-entree");
  await p.click(PLAN + " [data-g='coupe']");
  await p.waitForTimeout(400);
  const poi = await viser(p, [0.05, 0.3]);
  await p.evaluate(function (q) {
    const c = window.map.getContainer().getBoundingClientRect();
    window.__poi = L.marker(window.map.containerPointToLatLng([q.x - c.left, q.y - c.top])).bindPopup("<b>POI du plan</b>").addTo(window.map);
  }, poi);
  await p.mouse.click(poi.x, poi.y - 10);
  await p.waitForTimeout(400);
  verif("point posé sur un POI du plan : sa fiche ne s'ouvre pas", (await coupe(p)).phase === "B" && !await vu(p, "#map .leaflet-popup"));
  await p.evaluate(function () { window.map.removeLayer(window.__poi); });
  await toucher(p, [0.98, 0.45]);
  let t = await texte(p, PLAN);
  verif("profondeurs absentes : dit où les saisir, bouton qui y mène", /Réglages › Niveaux : profondeur et hauteur/.test(t) && await vu(p, PLAN + " [data-coupe='profondeurs']"), t);
  await profondeurs(p, "usine");
  verif("profondeurs proposées d'office, jamais saisies : comme absentes", /Réglages › Niveaux/.test(await texte(p, PLAN)));
  await geste(p, PLAN, "profondeurs");
  verif("la fenêtre des profondeurs s'ouvre par-dessus", await p.evaluate(function () {
    return Array.from(document.querySelectorAll(".kta-readme-modal-overlay")).some(function (e) { return e.getClientRects().length && /profondeur et hauteur/i.test(e.textContent); });
  }));
  await p.keyboard.press("Escape");
  await p.waitForTimeout(400);
  await profondeurs(p, { "0": -12, "-1": -21.5 });
  verif("profondeurs saisies, point pas choisi : la bande le demande simplement", /touche une fois l'endroit/.test(await texte(p, PLAN)) && await vu(p, PLAN + " [data-coupe='point']"), await texte(p, PLAN));
  await capture(p, "p1-point");
  await voir(p, PLAN);
  verif("sans point : coupe sans galeries, l'écran le dit, une seule requête", (await vue(p)).D.niveaux.length === 0 && /touche une fois l'endroit/.test(await texte(p, FENETRE)) &&
    s.etat.ign.length === 1, s.etat.ign.length);
  await geste(p, FENETRE, "point");
  verif("depuis la fenêtre : elle se ferme, la consigne parle", !await vu(p, FENETRE) && /le puits, l'entrée/.test(await texte(p, PLAN)), await texte(p, PLAN));
  const pt = await toucher(p, [0.5, 0.2]);
  const rep = await p.evaluate(function () {
    const e = document.querySelector(".kta-coupe-repere"), g = e && e.getBoundingClientRect();
    return g && { x: g.left + g.width / 2, y: g.top + g.height / 2 };
  });
  verif("point choisi montré sur le plan, modifiable", rep && await p.evaluate(function (x) {
    const l = window.KtaSousSolPlan.ouvert() && window.getPlanPointSol(), a = window.APP_CONFIG;
    return Math.hypot(l.fx * a.imageWidth - x.lng, (1 - l.fy) * a.imageHeight - x.lat) < 25;
  }, pt.ll) && /Changer le point/.test(await p.getAttribute(PLAN + " [data-coupe='point']", "aria-label")), rep);
  await capture(p, "p2-pret");
  verif("choisir le point n'envoie rien, la bande dit qu'il partira arrondi", s.etat.ign.length === 1 && /les deux bouts et le point, arrondis/.test(await texte(p, PLAN)) &&
    /le point choisi, arrondis à une dizaine de mètres/.test(await detail(p, PLAN)), await texte(p, PLAN));
  await voir(p, PLAN);
  const ligne = s.etat.ign.filter(function (u) { return /elevationLine/.test(u); }), sol = s.etat.ign.filter(function (u) { return !/elevationLine/.test(u); });
  verif("« Voir la coupe » : le relief déjà reçu ne repart pas, une requête pour le point, arrondie", ligne.length === 1 && sol.length === 1 &&
    /lon=-?\d+\.\d{4}&lat=\d+\.\d{4}&/.test(sol[0]) && bouts(ligne[0]).arrondis, s.etat.ign);
  // Galeries et épaisseurs recalculées ici, sans le code testé : point par point sur la ligne.
  const calc = await p.evaluate(function (x) {
    const V = window.KtaCoupeVue.etat(), e = window.KtaSousSolCoupe.etat(), haut = window.APP_CONFIG.imageHeight;
    const dans = function (pts, X, Y) {
      let c = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        if ((pts[i][1] > Y) !== (pts[j][1] > Y) && X < (pts[j][0] - pts[i][0]) * (Y - pts[i][1]) / (pts[j][1] - pts[i][1]) + pts[i][0]) c = !c;
      }
      return c;
    };
    return V.D.niveaux.map(function (n) {
      const m = window.KtaGalerie.modele(n.niveau), h = window.getNiveauVertical(n.niveau).hauteurM;
      const r = { niveau: n.niveau, segments: n.segments.length, faux: 0, epMin: [n.epMin, Infinity], epMax: [n.epMax, -Infinity] };
      for (let i = 0; i <= 2000; i++) {
        const k = i / 2000, X = e.a.lng + (e.b.lng - e.a.lng) * k, Y = haut - (e.a.lat + (e.b.lat - e.a.lat) * k), d = k * e.L;
        const ici = m.pieces.some(function (q) { return dans(q.pts, X, Y); });
        const dit = n.segments.some(function (g) { return d >= g[0] && d <= g[1]; });
        if (ici !== dit && !n.segments.some(function (g) { return Math.min(Math.abs(d - g[0]), Math.abs(d - g[1])) < 0.6; })) r.faux++;
        if (!ici) continue;
        const ep = 100 + 14 * Math.sin(Math.PI * k) + 2 * Math.sin(9 * k) - (x.sol + x.t[n.niveau] + h);
        r.epMin[1] = Math.min(r.epMin[1], ep); r.epMax[1] = Math.max(r.epMax[1], ep);
      }
      return r;
    });
  }, { sol: SOL_POINT, t: { "0": -12, "-1": -21.5 } });
  const n0 = calc.find(function (c) { return c.niveau === 0; });
  verif("galeries trouvées là où elles sont, nulle part ailleurs", n0 && n0.segments > 0 && calc.every(function (c) { return c.faux === 0; }), calc);
  verif("épaisseur de terrain : du sol au plafond de la galerie, à 0,3 m près", n0 && Math.abs(n0.epMin[0] - n0.epMin[1]) < 0.3 && Math.abs(n0.epMax[0] - n0.epMax[1]) < 0.3, n0);
  t = await texte(p, FENETRE);
  verif("fenêtre : épaisseurs, réserve sur les galeries, ce que l'image montre", /niveau 0 : .*de terrain au-dessus/.test(t) && /dessinées à plat/.test(t) &&
    /ne porte ni le nom du plan ni sa position/.test(t), t);
  await capture(p, "p3-coupe");
  const textes = await p.evaluate(function () { const v = window.KtaCoupeVue.etat(); return JSON.stringify(v.T) + v.T.axe(2); });
  const ids = await p.evaluate(function () { return window._currentLoadedPlanId; });
  const img = await image(p, "p4-image");
  verif("image : ni nom de plan ni coordonnées, dans le dessin comme dans son nom", (textes + img.nom).indexOf(ids) < 0 && !/fictif|46[.,]\d{3}|6[.,]00/i.test(textes + img.nom), textes);
  await fermerVue(p);
  const pref = await p.evaluate(function () { return { p: window.getPlanPointSol(), cles: Object.keys(localStorage).filter(function (k) { return /coupe/i.test(k); }) }; });
  verif("rien dans les groupes du plan ; le point est une préférence de l'appareil", await groupes() === avant && pref.p && pref.p.fx > 0 && pref.p.fx < 1 && !pref.cles.length, pref);
  await geste(p, PLAN, "refaire");
  await poser(p, PLAN, [0.1, 0.3], [0.9, 0.7]);
  verif("nouvelle ligne : le point est retenu, pas redemandé", /placées d'après le point choisi/.test(await p.getAttribute(PLAN + " [data-coupe='point']", "aria-label")));
  s.etat.reponse.point = "panne";
  await geste(p, PLAN, "point");
  await toucher(p, [0.2, 0.6]);
  await voir(p, PLAN);
  verif("altitude du point en panne : la coupe s'ouvre sans galeries et le dit", /n'a pas pu être demandé/.test(await texte(p, FENETRE)) && (await vue(p)).D.niveaux.length === 0, await texte(p, FENETRE));
  await fermerVue(p);
  s.etat.reponse.point = "";
  await caler(p, { lat: A.lat + 0.001, lng: A.lng }, { lat: B.lat + 0.001, lng: B.lng });
  await p.waitForTimeout(400);
  const n = s.etat.ign.length;
  verif("calage modifié : la ligne reste sur l'image, son relief est à redemander", (await coupe(p)).phase === "pret" && !/rien ne repart/.test(await texte(p, PLAN)), await texte(p, PLAN));
  verif("couches demandées depuis le plan : la zone arrondie à 2 km, jamais la ligne ; dit avant", s.etat.couches.length > 0 && s.etat.couches.every(function (u) {
    return new URL(u).searchParams.get("bbox").split(",").every(function (x) { return Math.abs(x / 0.02 - Math.round(x / 0.02)) < 1e-6; });
  }) && /la zone arrondie, jamais la ligne/.test(await texte(p, PLAN)) && /élargie et arrondie à 2 km, jamais la ligne/.test(await detail(p, PLAN)), [s.etat.couches[0], await texte(p, PLAN)]);
  s.etat.reponse.couches = "panne";
  await p.evaluate(function () { window.KtaSousSol.oublierCouches(); });
  await voir(p, PLAN);
  verif("redemandé à sa nouvelle place", s.etat.ign.length === n + 2, s.etat.ign.length - n);
  await fermerVue(p);
  await p.click(PLAN + " [data-coupe='chercher']");
  await chercheFinie(p, "KtaSousSolPlan");
  verif("chercher depuis la coupe : la zone du plan, jamais la ligne", s.etat.brgm.length === 4 && s.etat.brgm.every(function (u) {
    return new URL(u).searchParams.get("BBOX").split(",").slice(0, 4).every(function (x) { return Math.abs(x / 0.02 - Math.round(x / 0.02)) < 1e-6; });
  }) && (await coupe(p)).phase === "pret", s.etat.brgm);
  await geste(p, PLAN, "fermer");
  verif("coupe fermée : la bande revient, la carte est rendue", await vu(p, PLAN + " .kta-soussol-puces") && !await vu(p, ".kta-coupe-poignee") && await p.evaluate(function () {
    return !window.map.getContainer().classList.contains("kta-coupe-poser") && !document.querySelector(".kta-coupe-ligne, .kta-coupe-repere");
  }));
  await p.click(PLAN + " [data-g='coupe']");
  await p.waitForTimeout(200);
  await p.evaluate(function () { window.KtaSousSolPlan.fermer(); });
  await p.waitForTimeout(300);
  verif("outil fermé pendant la pose : tout part avec lui", await p.evaluate(function () {
    return !window.KtaSousSolCoupe.actif() && !document.querySelector(".kta-coupe-repere") && !window.map.getContainer().classList.contains("kta-coupe-poser");
  }));
  await p.evaluate(function () { window.APP_CONFIG.multiLevel = false; window.PLAN_CONFIG.plan.niveauxProfondeur = undefined; window.KtaSousSolPlan.ouvrir(); });
  await p.waitForTimeout(400);
  await poser(p, PLAN, [0.1, 0.3], [0.9, 0.7]);
  t = await texte(p, PLAN);
  verif("plan à un seul niveau, sans profondeur : dit où la saisir, bouton qui y mène", /saisis leur profondeur \(Réglages › Profondeur et hauteur des galeries\)/.test(t) &&
    await vu(p, PLAN + " [data-coupe='profondeurs']"), t);
  await geste(p, PLAN, "profondeurs");
  await p.fill("#kta-prof-modal .kta-prof-val", "-12");
  await p.click("#kta-prof-ok");
  await p.waitForTimeout(400);
  verif("saisie : la bande la relit, le point déjà choisi sert", /placées d'après le point choisi/.test(await p.getAttribute(PLAN + " [data-coupe='point']", "aria-label")), await texte(p, PLAN));
  await capture(p, "p5-un-niveau");
  await voir(p, PLAN);
  t = await texte(p, FENETRE);
  const D1 = (await vue(p)).D.niveaux;
  verif("plan à un seul niveau : ses galeries dans la coupe, à leur profondeur, sans numéro de niveau", D1.length === 1 && D1[0].segments.length > 0 && D1[0].sol === 12 &&
    /galeries : .*de terrain au-dessus/i.test(t) && !/niveau 0|niv\. 0/.test(t), [D1, t]);
  await capture(p, "p6-un-niveau-coupe");
  await fermerVue(p);
  await fermer(s);
}

async function oriente(navig, fermer) {
  console.log("— O : plan orienté —");
  const s = await surPlan(navig), p = s.page;
  await profondeurs(p, { "0": -12 });
  for (const cap of [35, 200]) {
    await p.evaluate(function (c) { window.MapBearing.setManuel(c); window.KtaSousSolPlan.ouvrir(); }, cap);
    await p.waitForTimeout(600);
    await p.click(PLAN + " [data-g='coupe']");
    await p.waitForTimeout(300);
    const a = await toucher(p, [0.1, 0.2]), b = await toucher(p, [0.9, 0.6]), ha = await poignee(p, "A"), hb = await poignee(p, "B");
    verif(cap + "° : A et B sous le doigt, vue toujours tournée", loin(ha, a) < 2 && memeLieu((await coupe(p)).b, b.ll) &&
      await p.evaluate(function () { return Math.abs(window.MapBearing.getBearing()) > 0.01; }), { a: a, ha: ha, b: b, hb: hb });
    await glisser(p, hb, -70, 50);
    await p.mouse.up();
    await p.waitForTimeout(300);
    verif(cap + "° : bout glissé sous le doigt", loin(await poignee(p, "B"), { x: hb.x - 70, y: hb.y + 50 }) < 2, await poignee(p, "B"));
    // Un carré de 26 px tourné n'aurait plus 26 px de large à l'écran.
    verif(cap + "° : lettres droites", await p.evaluate(function () {
      const m = document.querySelector(".kta-coupe-poignee b"), r = m.getBoundingClientRect();
      return Math.abs(r.width - 26) < 0.6 && Math.abs(((parseFloat(getComputedStyle(m).rotate) || 0) + window.MapBearing.getBearing()) % 360) < 0.5;
    }));
    await capture(p, "o-" + cap);
    await p.evaluate(function () { window.KtaSousSolPlan.fermer(); });
    await p.waitForTimeout(300);
  }
  verif("aucune requête", s.n() === 0);
  await fermer(s);
}

async function ecrans(navig, fermer) {
  const TAILLES = [["390px", 390, 844, "dark"], ["390px", 390, 844, "light"], ["320px", 320, 640, "dark"], ["320px", 320, 568, "light"], ["paysage", 844, 390, "dark"], ["paysage", 844, 390, "light"],
    ["tablette", 1024, 1366, "light"], ["tablette", 1024, 1366, "dark"], ["tablette-couchee", 1366, 1024, "dark"], ["tablette-couchee", 1366, 1024, "light"],
    ["pc", 1366, 768, "dark"], ["pc", 1366, 768, "light"]];
  for (const t of TAILLES) {
    if (process.env.TAILLE && process.env.TAILLE.split(",").indexOf(t[0] + "-" + (t[3] === "light" ? "clair" : "sombre")) < 0) continue;
    for (const ou of ["plan", "accueil"]) {
      const nom = t[0] + "-" + (t[3] === "light" ? "clair" : "sombre") + "-" + ou, bande = ou === "plan" ? PLAN : ACCUEIL;
      console.log("— T : " + nom + " —");
      const s = await (ou === "plan" ? surPlan : surAccueil)(navig, { taille: { width: t[1], height: t[2] }, tactile: t[0] !== "pc", ls: { "myktamap_theme_v1": t[3] } }), p = s.page;
      if (ou === "plan") {
        await profondeurs(p, { "0": -12, "-1": -21.5 });
        await p.evaluate(function () { window.setPlanPointSol(null, { fx: 0.4, fy: 0.4 }); window.KtaSousSolPlan.ouvrir(); });
        await p.waitForTimeout(400);
      }
      await p.click(bande + (ou === "plan" ? " [data-g='chercher']" : " [data-g='ici']"));
      await chercheFinie(p, ou === "plan" ? "KtaSousSolPlan" : "KtaSousSolCarte");
      await capture(p, nom + "-0resume");
      await poser(p, bande, [0.05, 0.35], [0.95, 0.6]);
      await capture(p, nom + "-1bande");
      const m = await p.evaluate(MESURE, bande), c = await p.evaluate(CONTRASTE, bande + " *");
      verif("bande : entière, touchable, lisible", !m.hors.length && !m.petits.length && !c.length, { m: m, c: c });
      const g = await p.evaluate(function (b) {
        const boite = function (x) { return document.querySelector(x).getBoundingClientRect(); };
        const r = boite(b), v = boite(b + " [data-coupe='voir']"), en = boite(b + " .kta-soussol-envoi u"), x = boite(b + " .kta-panneau-close"), k = boite(".kta-coupe-poignee");
        return { voir: [v.height, v.top - r.top, r.bottom - Math.max(v.bottom, en.bottom)], croix: [r.right - x.right, x.top - r.top], poignee: [k.width, k.height], part: r.height / window.innerHeight };
      }, bande);
      verif("« Voir la coupe » et ce qui partira en vue sans défiler, 44 px ; croix en haut à droite ; poignées de 44 px", g.voir[0] >= 43.5 && g.voir[1] >= 0 && g.voir[2] >= -1 &&
        g.croix[0] < 24 && g.croix[1] < 24 && Math.min.apply(null, g.poignee) >= 43.5 && g.part < 0.52, g);
      await voir(p, bande);
      await capture(p, nom + "-2coupe");
      const m2 = await p.evaluate(MESURE, FENETRE), c2 = await p.evaluate(CONTRASTE, FENETRE + " *");
      verif("fenêtre : entière, touchable, lisible", !m2.hors.length && !m2.petits.length && !c2.length, { m: m2, c: c2 });
      await ongletsLus(p, nom);
      const f = await p.evaluate(function (x) {
        const boite = function (q) { return document.querySelector(x + " " + q).getBoundingClientRect(); };
        const v = boite(".kta-coupe-vue"), cr = boite(".kta-panneau-close"), l = boite(".kta-coupe-lecture");
        return { vue: [v.top, v.bottom, v.width], lecture: l.top, croix: [cr.top, cr.right, v.right], ecran: [window.innerWidth, window.innerHeight] };
      }, FENETRE);
      verif("dessin entier à l'ouverture, lecture dessous, croix en haut à droite", f.vue[0] >= 0 && f.vue[1] <= f.ecran[1] && f.lecture < f.ecran[1] && f.croix[0] >= 0 &&
        f.croix[0] < f.vue[0] && Math.abs(f.croix[1] - f.croix[2]) < 40, f);
      if (t[0] === "pc" && ou === "plan") {
        const l0 = await p.evaluate(function () { return document.querySelector(".kta-coupe-vue canvas").width; });
        await p.setViewportSize({ width: 500, height: 768 });
        await p.waitForTimeout(500);
        verif("fenêtre rétrécie : le dessin se refait à sa taille", await p.evaluate(function (x) {
          const cv = document.querySelector(".kta-coupe-vue canvas");
          return cv.width < x && Math.abs(cv.width - Math.round(cv.clientWidth * Math.min(3, window.devicePixelRatio))) <= 1;
        }, l0));
      }
      await fermer(s);
    }
  }
}

// Pendant la demande, l'écran dit où elle en est : étapes, forages reçus, part qui ne recule jamais.
async function attente(navig, fermer) {
  for (const cas of [{ nom: "390 sombre", taille: { width: 390, height: 844 } }, { nom: "ipad clair", taille: { width: 1366, height: 1024 }, ls: { myktamap_theme_v1: "light" } }]) {
    const s = await surAccueil(navig, cas), p = s.page;
    Object.assign(s.etat.reponse, { retard: 900, retardCouches: 700 });
    // Recherche de forages : un pas par calque.
    await p.click(ACCUEIL + " [data-g='ici']");
    await p.waitForTimeout(400);
    const r = await etatAttente(p);
    verif(cas.nom + " : recherche de forages, barre et compte des calques", !!r && /sur 4/.test(r.texte) && r.large && r.anime !== "none", r);
    await capture(p, "a1-recherche-" + cas.nom.replace(" ", "-"));
    await chercheFinie(p, "KtaSousSolCarte");
    verif(cas.nom + " : recherche finie, plus de barre", await etatAttente(p) === null);
    // Ligne longue : plusieurs rectangles demandés au BRGM.
    await p.evaluate(function () { window.__carte.setZoom(12, { animate: false }); });
    await p.waitForTimeout(500);
    await poser(p, ACCUEIL, [0.05, 0.6], [0.95, 0.35]);
    await p.click(ACCUEIL + " [data-coupe='voir']");
    await p.waitForTimeout(350);
    const d = await etatAttente(p);
    verif(cas.nom + " : relief demandé d'abord, couches en attente", !!d && d.etapes.join() === "cours,attend" && d.part < 12, d);
    verif(cas.nom + " : « Voir la coupe » se lit éteint, pas de compte de forages avant la réponse", await p.evaluate(function (b) {
      const e = document.querySelector(b + " [data-coupe='voir']"), o = document.querySelector(b + " [data-coupe='refaire']");
      return e.disabled && getComputedStyle(e).backgroundColor !== "rgb(26, 95, 214)" && getComputedStyle(e).color !== getComputedStyle(o).color &&
        !/à moins de 100/.test(document.querySelector(b).textContent);
    }, ACCUEIL));
    await capture(p, "a2-relief-" + cas.nom.replace(" ", "-"));
    const suivi = [];
    for (let i = 0; i < 80 && (await coupe(p)).attente; i++) {
      const x = await etatAttente(p);
      if (x) suivi.push(x);
      if (suivi.length && !suivi.pris && x && x.part > 25) { suivi.pris = true; await capture(p, "a3-couches-" + cas.nom.replace(" ", "-")); }
      await p.waitForTimeout(100);
    }
    const parts = suivi.map(function (x) { return x.part; }), fin = suivi[suivi.length - 1];
    verif(cas.nom + " : la part avance et ne recule jamais", new Set(parts).size >= 3 && parts.every(function (v, i) { return !i || v >= parts[i - 1]; }), parts);
    verif(cas.nom + " : relief reçu coché, forages reçus comptés", !!fin && fin.etapes.join() === "fait,cours" && /\d forages reçus/.test(fin.texte), fin);
    verif(cas.nom + " : rien ne déborde de la bande", suivi.every(function (x) { return x.tient; }));
    await p.waitForTimeout(500);
    verif(cas.nom + " : la coupe s'ouvre et la barre s'en va", await vu(p, FENETRE) && await etatAttente(p) === null);
    await fermer(s);
  }
  const s = await surAccueil(navig), p = s.page;
  s.etat.reponse.retardCouches = 10500;                  // service muet : on le dit avant l'abandon
  await poser(p, ACCUEIL, [0.05, 0.6], [0.95, 0.35]);
  await p.click(ACCUEIL + " [data-coupe='voir']");
  await p.waitForTimeout(3000);
  const tot = await etatAttente(p);
  await p.waitForTimeout(6200);
  const tard = await etatAttente(p);
  verif("BRGM muet : dit au bout de 8 s, pas avant", !!tot && !/lente/.test(tot.texte) && !!tard && /BRGM\)Réponse lente/.test(tard.texte) && tard.tient, [tot, tard]);
  await capture(p, "a4-lent");
  await attendre(p, function () { return !window.KtaSousSolCoupe.etat().attente; }, 30000);
  await p.waitForTimeout(500);
  verif("BRGM revenu : la coupe s'ouvre", await vu(p, FENETRE));
  await fermer(s);
}
const etatAttente = function (p) {
  return p.evaluate(function () {
    const e = document.querySelector(".kta-soussol-attente");
    if (!e || !e.getClientRects().length) return null;
    const b = e.querySelector("[role='progressbar']"), r = e.getBoundingClientRect();
    return { part: Number(b.getAttribute("aria-valuenow")), texte: e.textContent, anime: getComputedStyle(b, "::after").animationName,
      etapes: Array.from(e.querySelectorAll("li")).map(function (l) { return l.getAttribute("data-etat"); }),
      large: r.width >= Math.min(470, window.innerWidth - 40),
      tient: r.right <= window.innerWidth + 1 && Array.from(e.querySelectorAll("li")).every(function (l) { return l.scrollWidth <= l.clientWidth + 1; }) };
  });
};

async function jouer(navig) {
  const erreurs = [];
  const fermer = async function (s) { erreurs.push.apply(erreurs, s.etat.erreurs.concat(s.etat.autres)); await s.ctx.close(); };
  for (const partie of [accueil, geologie, ensemble, refus, attente, lidar, plan, oriente, ecrans]) {
    if (process.env.PARTIE && process.env.PARTIE.split(",").indexOf(partie.name) < 0) continue;
    try { await partie(navig, fermer); } catch (e) { verif(partie.name + " interrompu : " + (e && e.stack || e), false); }
  }
  verif("aucune erreur de page, clé de texte manquante ni autre domaine", erreurs.length === 0, erreurs.slice(0, 4));
}

(async function () {
  try {
    for (const nom of nav.moteurs()) {
      moteur = nom;
      const navig = await nav.lancerMoteur(nom);
      if (!navig) continue;
      console.log("\n══ " + nom + " ══");
      await jouer(navig);
      await navig.close();
    }
  } finally {
    await nav.fermerTout();
    server.close();
    console.log(problemes.length ? "\n❌ " + problemes.length + " problème(s)" : "\n✅ coupe du terrain");
    process.exit(problemes.length ? 1 : 0);
  }
})();
