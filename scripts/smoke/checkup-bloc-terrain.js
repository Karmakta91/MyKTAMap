#!/usr/bin/env node
/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */
/* eslint-disable no-console */
// checkup-bloc-terrain.js — checkup de release du « Bloc de terrain » (outil Sous-sol : js/sousSolBloc*.js), la vue en 3D d'une coupe
// posée sur un plan calé, sous Chromium et WebKit. Relevé fictif calé EN MÉMOIRE en pleine mer ; réponses de l'IGN et du BRGM
// FABRIQUÉES ici (page.route) d'après un même relief : aucune requête ne sort. 🩸 Service worker bloqué, sinon page.route ne voit pas la page.
// A  accueil, plan sans profondeur, sans point : pas de bouton, une phrase dit ce qui manque.
// B  bloc : rien avant le geste, un rectangle élargi et arrondi, altitudes, galeries, épaisseur au toucher, forages, coupe 2D, repos.
// G  gestes et réglages : doigt, deux doigts, molette, clavier, curseurs, onglets, ouvrir, replier, recadrer, photo dans le bon sens.
// O  forages du côté ouvert : seulement ceux à l'écart choisi de la tranche, au dessin, au toucher et aux noms ; tous quand le bloc est fermé.
// P  pannes : case coupée, incognito, hors ligne = zéro requête ; service en panne, réponse d'erreur en 200, 429, trou du LiDAR HD, mer.
// F  attente : la barre suit les octets reçus, l'étape de plus au RGE ALTI, réponse lente ; BRGM muet ou en panne : bloc sans forages, dit.
// M  mémoire : contexte perdu et rendu, fermer rend le contexte, douze ouvertures, rien dans la session.
// D  plan dense : dessin de loin, dessin de près, temps d'une image.
// T  320 et 390 px, paysage, iPad, PC, deux thèmes : rien de coupé, croix visible, cibles et contrastes.
// Usage : node scripts/smoke/checkup-bloc-terrain.js   (SMOKE_PORT ; KTA_MOTEURS=chromium|webkit ; PARTIE=bloc ; CAPTURES=<dossier>)
// Doc : docs/architecture/vue-osm.md (Outil Sous-sol, Bloc de terrain)
"use strict";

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
const RE_DONNEES = /^https:\/\/(geoservices\.brgm\.fr\/|data\.geoscience\.fr\/|data\.geopf\.fr\/(geocodage|altimetrie|wms-r))/;
const RE_TUILE = /^https:\/\/(tile\.openstreetmap\.org|data\.geopf\.fr\/wmts)/;
const CORS = { "access-control-allow-origin": "*" };
const ACCUEIL = "#ktaSousSolBande", PLAN = "#kta-soussol-plan", COUPE = ".kta-coupe-racine", BLOC = ".kta-bloc-boite";
// Relevé fictif (4000 × 2251 px) calé en pleine mer : 1 px ≈ 22 cm, nord en haut.
const W = 4000, H = 2251;
const A = { lat: 46.5023, lng: -6.0031 }, B = { lat: 46.5023 - H * 2e-6, lng: -6.0031 + W * 2.9e-6 };
const TUILE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const T_NIV = { "0": -32, "-1": -48.5 };
const ECART_RGE = 3;                       // le RGE ALTI fabriqué est 3 m plus haut

let moteur = "", photoJpeg = null;
const problemes = [];
function verif(lib, cond, detail) {
  if (cond) { console.log("  ✅ " + lib); return; }
  problemes.push(moteur + " · " + lib);
  console.log("  ❌ " + lib + (detail !== undefined ? " — " + JSON.stringify(detail) : ""));
}
const pause = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

// ── Un seul relief, lu par la ligne, le point et la grille ──────────
// Une butte au nord-est de l'image, une pente douce vers l'ouest : ni symétrique ni plat, une grille retournée se voit.
function sol(lat, lon) {
  const u = (lon - A.lng) / (B.lng - A.lng), v = (lat - A.lat) / (B.lat - A.lat);
  return 100 + 18 * u - 9 * v + 46 * Math.exp(-(Math.pow((u - 0.62) / 0.24, 2) + Math.pow((v - 0.3) / 0.38, 2)));
}
function altitude(lat, lon, lidar, mode) {
  if (mode === "mer") return lidar ? -9999 : -99999;
  if (lidar && (mode === "trou" || mode === "trouPartout") && lon > A.lng + 0.6 * (B.lng - A.lng) && lat < A.lat - 0.0033) return -9999;
  if (!lidar && mode === "trouPartout" && lon > A.lng + 0.6 * (B.lng - A.lng) && lat < A.lat - 0.0033) return -99999;
  return sol(lat, lon) + (lidar ? 0 : ECART_RGE);
}
const lireBoite = function (q) { const b = q.get("BBOX").split(",").map(Number); return { sud: b[0], ouest: b[1], nord: b[2], est: b[3] }; };
function grille(q, mode) {
  const e = lireBoite(q), l = Number(q.get("WIDTH")), h = Number(q.get("HEIGHT")), v = new Float32Array(l * h), lidar = /LIDAR/.test(q.get("LAYERS"));
  for (let j = 0, k = 0; j < h; j++) {
    const lat = e.nord - (j + 0.5) / h * (e.nord - e.sud);
    for (let i = 0; i < l; i++, k++) v[k] = altitude(lat, e.ouest + (i + 0.5) / l * (e.est - e.ouest), lidar, mode);
  }
  return Buffer.from(v.buffer);
}
const PASSES = [["AAVG", 4, "Remblai"], ["ATEW", 15, "Calcaire de Saint-Ouen"], ["ATFD", 27, "Sable verdâtre"], ["ATJF", 60, "Calcaire dur"]];
function journal() {
  const q = function (v) { return { Quantity: { value: v } }; }, r = [];
  let a = 0;
  PASSES.forEach(function (x) {
    const e = function (plus) { return { properties: Object.assign({ mappedIntervalBegin: q(a), mappedIntervalEnd: q(x[1]) }, plus) }; };
    r.push(e({ description: x[2] }), e({ collectionIdentifier: { value: "BSS_GLU000" + x[0] } }));
    a = x[1];
  });
  return r;
}
// Une maille de forages ; un sur trois n'a pas de couche.
function couches(q) {
  const b = q.get("bbox").split(",").map(Number), l = [], pl = 0.0016, pa = 0.0011;
  for (let i = Math.ceil(b[0] / pl); i * pl <= b[2]; i++) {
    for (let j = Math.ceil(b[1] / pa); j * pa <= b[3]; j++) {
      l.push({ type: "Feature", id: "C" + i + "_" + j, geometry: { type: "Point", coordinates: [i * pl, j * pa] }, properties: {
        logElement: Math.abs(i + j) % 3 ? journal() : null, referenceLocation: { properties: { elevation: Math.round(sol(j * pa, i * pl)) } },
        indexData: { BoreholeDetails: { boreholeLength: { Quantity: { value: 60 } } } } } });
    }
  }
  const i0 = Number(q.get("startIndex") || 0);
  return { type: "FeatureCollection", numberMatched: l.length, features: l.slice(i0, i0 + Number(q.get("limit"))) };
}
async function repondre(route, etat) {
  const u = new URL(route.request().url()), q = u.searchParams, R = etat.reponse;
  const envoyer = function (corps, statut, type) {
    return route.fulfill({ status: statut || 200, contentType: type || "application/json; charset=utf-8", headers: CORS, body: corps }).catch(function () { /* abandonnée par la page */ });
  };
  if (/geoscience/.test(u.hostname) && R.brgm === "muet") return undefined;       // jamais de réponse : la page abandonne d'elle-même
  if (/geoscience/.test(u.hostname) && R.brgm) return envoyer("{}", 500);
  if (/geoscience/.test(u.hostname)) return envoyer(JSON.stringify(couches(q)));
  if (/brgm/.test(u.hostname)) return envoyer(JSON.stringify({ type: "FeatureCollection", features: [] }));
  etat.enCours++;
  etat.ensemble = Math.max(etat.ensemble, etat.enCours);
  try {
    if (R.retard) await pause(R.retard);
    if (R.trop429 > 0) { R.trop429--; return await envoyer("{}", 429); }
    const lidar = /lidar/i.test(q.get("resource") || q.get("LAYERS"));
    if (/wms-r/.test(u.pathname)) {
      if (R.panne) return await envoyer("{}", 500);
      if (R.xml) return await envoyer("<ServiceExceptionReport><ServiceException>couche</ServiceException></ServiceExceptionReport>", 200, "text/xml");
      if (/ORTHO/.test(q.get("LAYERS"))) return await envoyer(photoJpeg, 200, "image/jpeg");
      return await envoyer(grille(q, R.mode), 200, "image/x-bil;bits=32");
    }
    const lon = q.get("lon").split("|").map(Number), lat = q.get("lat").split("|").map(Number), n = Number(q.get("sampling")) || 1, el = [];
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? i / (n - 1) : 0, x = lon[0] + ((lon[1] || lon[0]) - lon[0]) * t, y = lat[0] + ((lat[1] || lat[0]) - lat[0]) * t;
      el.push(n > 1 ? { lon: x, lat: y, z: altitude(y, x, lidar, R.mode === "mer" ? "" : R.mode), acc: "x" } : altitude(y, x, lidar, ""));
    }
    return await envoyer(JSON.stringify({ elevations: el }));
  } finally { etat.enCours--; }
}

// ── Pages ──────────
async function ouvrir(navig, o) {
  const ctx = await navig.newContext({ viewport: o.taille || { width: 1024, height: 900 }, serviceWorkers: "block", hasTouch: o.tactile !== false, deviceScaleFactor: o.dpr || 1 });
  const page = await ctx.newPage();
  const etat = { url: [], autres: [], erreurs: [], three: 0, reponse: {}, enCours: 0, ensemble: 0 };
  page.on("pageerror", function (e) { etat.erreurs.push(String(e)); });
  page.on("console", function (m) { if (/Clé manquante|\[Coupe\]|\[Bloc\]|Refused to|violates the following/.test(m.text())) etat.erreurs.push(m.text()); });
  page.on("request", function (r) {
    const u = r.url();
    if (/lib\/three\/three\.module/.test(u)) etat.three++;
    if (RE_DONNEES.test(u)) etat.url.push(u);
    else if (!RE_TUILE.test(u) && /^https?:/.test(u) && u.indexOf(BASE) !== 0) etat.autres.push(u);
  });
  await page.addInitScript(function (ls) {
    for (const k in ls) {
      try { if (localStorage.getItem(k) === null) localStorage.setItem(k, ls[k]); } catch (e) { /* refusé */ }
    }
  }, Object.assign({}, LS, o.ls || {}));
  await page.route(RE_DONNEES, function (r) { return repondre(r, etat); });
  await page.route(RE_TUILE, function (r) { return r.fulfill({ status: 200, contentType: "image/png", headers: CORS, body: TUILE }); });
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await attendre(page, function () { return !!window.KtaSousSolCoupe && !!document.getElementById("ktaOsmHomeContent"); }, 20000);
  await page.waitForSelector("#splashOverlay", { state: "detached", timeout: 25000 });
  await page.waitForTimeout(500);
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
  const wms = function () { return etat.url.filter(function (u) { return /wms-r/.test(u); }); };
  return { ctx: ctx, page: page, etat: etat, wms: wms, params: function (i) { return new URL(wms()[i]).searchParams; } };
}
// Le relevé fictif calé, deux niveaux, l'outil ouvert ; ni profondeur ni point.
async function surPlan(navig, o) {
  const s = await ouvrir(navig, o || {}), p = s.page;
  await p.getByText("Relevé fictif", { exact: false }).first().click();
  await attendre(p, function () { return !!window.map && !!window.PLAN_CONFIG && !!window.PLAN_CONFIG.plan; }, 90000);
  await p.waitForTimeout(2200);
  await p.evaluate(function (x) {
    window.APP_CONFIG.multiLevel = true;
    window.PLAN_CONFIG.plan.georef = { pointA: { x: 0, y: 0, lat: x.a.lat, lng: x.a.lng }, pointB: { x: window.APP_CONFIG.imageWidth,
      y: window.APP_CONFIG.imageHeight, lat: x.b.lat, lng: x.b.lng }, modele: "local" };
    window.PLAN_CONFIG.plan.niveauxProfondeur = undefined;
    window.dispatchEvent(new CustomEvent("kta:georefChange", { detail: { planId: window._currentLoadedPlanId } }));
    window.map.fitBounds([[0, 0], [window.APP_CONFIG.imageHeight, window.APP_CONFIG.imageWidth]], { animate: false });
    const c = function (p) { return { x: p[0], y: p[1] }; };
    window.setRoads(x.r.map(function (r, i) { return { uid: "rd_bt_" + i, type: "principal", level: r[0], points: r[1].map(c) }; }));
    if (window.renderEditor) window.renderEditor();
  }, { a: A, b: B, r: (o && o.traces) || TRACES });
  await p.waitForTimeout(300);
  await p.evaluate(function () { window.KtaSousSolPlan.ouvrir(); });
  await p.waitForTimeout(400);
  return s;
}
// Galeries sous la butte : deux couloirs nord-sud et deux est-ouest au niveau 0, deux au -1.
const TRACES = [[0, [[1500, 300], [1500, 1900]]], [0, [[2600, 300], [2600, 1900]]], [0, [[1300, 600], [2900, 600]]], [0, [[1300, 1500], [2900, 1500]]],
  [-1, [[2000, 500], [2000, 2100]]], [-1, [[1700, 1100], [3300, 1100]]]];
const profondeurs = function (p, t) {
  return p.evaluate(function (x) { window.PLAN_CONFIG.plan.niveauxProfondeur = x || undefined; window.KtaSousSol.definirAutorise(true); }, t).then(function () { return p.waitForTimeout(250); });
};
const poserPoint = function (p) {
  return p.evaluate(function (x) { window.setPlanPointSol(window._currentLoadedPlanId, { fx: 0.5, fy: 0.45 }); window.KtaSousSol.definirAutorise(true); return x; }, 0).then(function () { return p.waitForTimeout(250); });
};
const texte = function (p, sel) { return p.evaluate(function (s) { const e = document.querySelector(s); return e ? e.textContent : ""; }, sel); };
const vu = function (p, sel) { return p.evaluate(function (s) { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, sel); };
const etatBloc = function (p) { return p.evaluate(function () { const x = window.KtaSousSolBloc.etat(); return x && JSON.parse(JSON.stringify(x)); }); };
// Ligne posée par deux touchers sur la carte, en pixels du plan.
async function ligne(p, a, b) {
  await p.evaluate(function (s) { document.querySelector(s + " [data-g='coupe']").click(); }, PLAN);
  await p.waitForTimeout(300);
  for (const q of [a, b]) {
    const e = await p.evaluate(function (x) {
      const r = window.map.getContainer().getBoundingClientRect(), c = window.map.latLngToContainerPoint([window.APP_CONFIG.imageHeight - x[1], x[0]]);
      return { x: r.left + c.x, y: r.top + c.y };
    }, q);
    await p.mouse.click(e.x, e.y);
    await p.waitForTimeout(650);
  }
}
async function voirCoupe(p, bande) {
  await p.click(bande + " [data-coupe='voir']");
  await attendre(p, function () { return !window.KtaSousSolCoupe.etat().attente; }, 10000);
  await p.waitForTimeout(400);
}
const fini = function (p) { return attendre(p, function () { const x = window.KtaSousSolBloc.etat(), b = document.querySelector(".kta-bloc-etat"); return !!x && (x.pret || !!b.querySelector(".kta-tx-warn")); }, 25000, 100).then(function () { return p.waitForTimeout(350); }); };
async function voirBloc(p, tel) {
  await p.click(COUPE + " [data-coupe='bloc']");
  await fini(p);
  if (!tel) await repartir(p);
}
// Les mesures ci-dessous se lisent à la ligne, aux vraies proportions ; le réglage d'usine a sa partie (`depart`).
async function repartir(p) {
  if (!await p.evaluate(function () { return !!document.querySelector("[name='kta-bloc-coupe']"); })) return;
  await regler(p, "coupe", 0); await regler(p, "transparence", 50); await regler(p, "hauteurs", 1);
  await p.evaluate(function () { document.querySelector("[data-bloc='recadrer']").click(); });
  await p.waitForTimeout(200);
}
const fermerBloc = function (p) { return p.click(BLOC + " .kta-panneau-close").then(function () { return p.waitForTimeout(300); }); };
// Ligne d'ouest en est, un peu penchée : elle croise les couloirs nord-sud des deux niveaux.
const LA = [600, 1000], LB = [3500, 1250];
async function pretPourBloc(navig, o) {
  const s = await surPlan(navig, o);
  s.etat.reponse.brgm = o && o.brgm;
  await profondeurs(s.page, T_NIV);
  await poserPoint(s.page);
  await ligne(s.page, LA, LB);
  if (o && o.brgm === "muet") {
    await s.page.click(PLAN + " [data-coupe='voir']");
    await attendre(s.page, function () { return !!document.querySelector(".kta-coupe-racine"); }, 45000);       // abandon à 30 s
    await s.page.waitForTimeout(400);
  } else await voirCoupe(s.page, PLAN);
  return s;
}
async function capture(p, nom) {
  if (!CAPTURES) return;
  await p.waitForTimeout(300);
  await p.screenshot({ path: CAPTURES + "/" + moteur + "-" + nom + ".png" });
}
const vers = function (p, d, e, z) {
  return p.evaluate(function (x) {
    const q = window.KtaSousSolBloc.vers(x[0], x[1], x[2]), r = document.querySelector(".kta-bloc-vue").getBoundingClientRect();
    return q && { x: r.left + q.x, y: r.top + q.y };
  }, [d, e, z]);
};
const regler = function (p, nom, v) {
  return p.evaluate(function (x) {
    const i = document.querySelector("[name='kta-bloc-" + x[0] + "']");
    i.value = x[1];
    i.dispatchEvent(new Event("input", { bubbles: true }));
    i.dispatchEvent(new Event("change", { bubbles: true }));
  }, [nom, v]).then(function () { return p.waitForTimeout(300); });
};
const onglet = function (p, id) { return p.click(BLOC + " [data-onglet='" + id + "']").then(function () { return p.waitForTimeout(250); }); };
// Place de la scène à l'écran : la même quel que soit le réglage.
const placeScene = function (p) { return p.evaluate(function () { const r = document.querySelector(".kta-bloc-scene").getBoundingClientRect(); return [r.left, r.top, r.width, r.height].join(); }); };
const presser = function (p, geste) { return p.click(BLOC + " [data-bloc='" + geste + "']").then(function () { return p.waitForTimeout(350); }); };
// Couleurs de la scène aux points demandés (px de l'écran), lues dans l'image qui vient d'être calculée. 🩸 Pas sur une capture : le WebKit
// de Playwright sous Windows n'affiche plus un canvas WebGL redimensionné (vrai d'un canvas nu, sans three.js), alors qu'il le dessine.
const couleurs = function (p, pts) {
  return p.evaluate(function (x) {
    return new Promise(function (fini2) {
      const cv = document.querySelector(".kta-bloc-vue"), r = cv.getBoundingClientRect(), g = cv.getContext("webgl2"), i = document.querySelector("[name='kta-bloc-transparence']");
      i.dispatchEvent(new Event("input", { bubbles: true }));       // même valeur : redessine, sans rien changer
      requestAnimationFrame(function () {
        fini2(x.map(function (q) {
          const o = new Uint8Array(4), k = cv.width / r.width;
          g.readPixels(Math.round((q.x - r.left) * k), Math.round((r.bottom - q.y) * k), 1, 1, g.RGBA, g.UNSIGNED_BYTE, o);
          return Array.from(o).slice(0, 3);
        }));
      });
    });
  }, pts);
};
// Longitude et latitude d'un pixel du plan, puis sa place dans le repère de la ligne, recalculées ici.
const gps = function (q) { return { lat: A.lat + (B.lat - A.lat) * q[1] / H, lon: A.lng + (B.lng - A.lng) * q[0] / W }; };
function repere() {
  const a = gps(LA), b = gps(LB), k = 111195, c = k * Math.cos((a.lat + b.lat) / 2 * Math.PI / 180), x = (b.lon - a.lon) * c, y = (b.lat - a.lat) * k, L = Math.hypot(x, y);
  return { L: L, vers: function (q) { const g = gps(q), u = (g.lon - a.lon) * c, v = (g.lat - a.lat) * k; return { d: (u * x + v * y) / L, e: (-u * y + v * x) / L }; } };
}

// ── Scénarios ──────────
// « Détail » d'une ligne d'envoi : le texte entier, lu dans sa fenêtre, refermée par sa croix.
async function detail(p, sel) {
  await p.click(sel + " [data-soussol-envoi]");
  await p.waitForTimeout(250);
  const t = await texte(p, "#kta-soussol-envoi");
  await p.click("#kta-soussol-envoi .kta-panneau-close");
  await p.waitForTimeout(150);
  return t;
}
async function manques(navig, fermer) {
  console.log("— A : ce qui manque —");
  let s = await ouvrir(navig, {}), p = s.page;
  await p.evaluate(function () {
    const m = L.Map.prototype.invalidateSize;
    L.Map.prototype.invalidateSize = function () { window.__carte = this; return m.apply(this, arguments); };
    document.getElementById("loaderSousSolBtn").click();
  });
  await attendre(p, function () { return !!window.__carte && !!document.querySelector("#ktaSousSolBande .kta-soussol-viser"); }, 5000);
  await p.waitForTimeout(700);
  await p.evaluate(function (a) { window.__carte.setView([a.lat - 0.002, a.lng + 0.005], 15, { animate: false }); }, A);
  await p.waitForTimeout(400);
  await p.click(ACCUEIL + " [data-g='coupe']");
  await p.waitForTimeout(300);
  const r = await p.evaluate(function () { const c = window.__carte.getContainer().getBoundingClientRect(); return { x: c.left + c.width / 2, y: c.top + c.height / 3 }; });
  await p.mouse.click(r.x - 120, r.y); await p.waitForTimeout(650);
  await p.mouse.click(r.x + 120, r.y); await p.waitForTimeout(400);
  await voirCoupe(p, ACCUEIL);
  verif("accueil : pas de bouton, une phrase dit pourquoi", !await vu(p, COUPE + " [data-coupe='bloc']") && /seulement sur un plan ouvert et géoréférencé/.test(await texte(p, ".kta-bloc-manque")), await texte(p, ".kta-bloc-manque"));
  await fermer(s);

  s = await surPlan(navig); p = s.page;
  const revoir = async function () { await p.evaluate(function () { const b = document.querySelector(".kta-coupe-racine [data-coupe='quitter']"); if (b) b.click(); }); await p.waitForTimeout(400); await voirCoupe(p, PLAN); };
  await ligne(p, LA, LB);
  await voirCoupe(p, PLAN);
  verif("plan sans profondeur : pas de bouton, « il manque la profondeur de tes niveaux »", !await vu(p, COUPE + " [data-coupe='bloc']") && /profondeur de tes niveaux/.test(await texte(p, ".kta-bloc-manque")), await texte(p, ".kta-bloc-manque"));
  await profondeurs(p, T_NIV);
  await revoir();
  verif("sans point choisi : « il manque le point »", !await vu(p, COUPE + " [data-coupe='bloc']") && /manque le point/.test(await texte(p, ".kta-bloc-manque")), await texte(p, ".kta-bloc-manque"));
  await poserPoint(p);
  await revoir();
  verif("tout est là : le bouton « Voir en 3D » remplace la phrase", await vu(p, COUPE + " [data-coupe='bloc']") && !await vu(p, ".kta-bloc-manque") && /Voir en 3D/.test(await texte(p, COUPE + " [data-coupe='bloc']")));
  await fermer(s);
}

// Réglage d'usine, structures et zones.
async function depart(navig, fermer) {
  console.log("— D : au départ, et ce qui est sous le terrain —");
  const s = await pretPourBloc(navig, { taille: { width: 1366, height: 1024 } }), p = s.page, R = repere(), m = await p.evaluate(function () { return Number(window.APP_CONFIG.scale); });
  await p.evaluate(function () { const x = document.querySelector(".kta-coupe-racine [data-coupe='quitter']"); if (x) x.click(); });
  await p.waitForTimeout(400);
  // Salle à piliers au niveau 0, sur le couloir est-ouest ; un comblé dans un couloir, de l'eau dans la salle, un front, un mur au -1.
  const S0 = [1900, 1500], poser = { m: m, c: S0 };
  await p.evaluate(function (x) {
    const pt = function (q) { return { x: q[0], y: q[1] }; }, carre = function (cx, cy, r) { return [[cx - r, cy - r], [cx + r, cy - r], [cx + r, cy + r], [cx - r, cy + r]].map(pt); };
    const st = [], k = x.m;
    for (let i = -3; i <= 3; i++) for (const j of [-1, 1]) st.push({ uid: "st_bt_" + i + "_" + j, type: "pilier-1", level: 0, points: carre(x.c[0] + i * 7 * k, x.c[1] + j * 5 * k, 2 * k) });
    // Pilier en L : un contour creux.
    st.push({ uid: "st_bt_l", type: "pilier-1", level: 0, points: [[0, 0], [12, 0], [12, 4], [4, 4], [4, 12], [0, 12]].map(function (q) { return pt([x.c[0] + (q[0] + 95) * k, x.c[1] + (q[1] + 70) * k]); }) });
    st.push({ uid: "st_bt_f", type: "front-1", level: 0, points: [[x.c[0] - 25 * k, x.c[1] + 12 * k], [x.c[0], x.c[1] + 14 * k], [x.c[0] + 25 * k, x.c[1] + 12 * k]].map(pt) });
    st.push({ uid: "st_bt_m", type: "mur", level: -1, points: carre(2000, 1400, 3 * k) });
    window.setStructures(st);
    window.setZones([{ uid: "zo_bt_r", type: "remblais", level: 0, points: carre(2600, 1000, 6 * k) }, { uid: "zo_bt_e", type: "eau", level: 0, points: carre(x.c[0] + 3.5 * k, x.c[1], 2.5 * k) }]);
  }, poser);
  await p.waitForTimeout(500);
  await voirCoupe(p, PLAN);
  await voirBloc(p, true);
  await capture(p, "d1-depart");
  let e = await etatBloc(p);
  const sorties = function () { return p.evaluate(function () { return Array.from(document.querySelectorAll(".kta-bloc-curseur output")).map(function (x) { return x.textContent.replace(/\s/g, " "); }).join("|"); }); };
  verif("au départ : bloc entier, 35 % de transparence, hauteurs ×2", await sorties() === "Entier|35 %|×2" && Math.abs(e.scene.coupe - e.cadre.e0) < 1e-6 && Math.abs(e.scene.opacite - 0.65) < 1e-9 && e.scene.k === 2, [await sorties(), e.scene, e.cadre]);
  verif("les hauteurs grossies sont dites à l'écran", /Hauteurs grossies ×2/.test(await texte(p, ".kta-bloc-legende")));
  verif("bloc entier : dessous, la coupe reste celle de A-B, avec ses galeries", await p.evaluate(function () { return window.KtaSousSolBloc.etat().coupe.profil === window.KtaCoupeVue.etat().D.profil; }) && /traversées : [1-9]/.test(await texte(p, ".kta-bloc-compte")), await texte(p, ".kta-bloc-compte"));
  const par = function (n, g, t) { return e.niveaux.find(function (x) { return x.niveau === n; }).objets.filter(function (o) { return o.genre === g && o.type === t; }); };
  verif("structures et zones, chacune à son niveau", par(0, "structures", "pilier-1").length === 15 && par(0, "structures", "front-1").length === 1 && par(0, "structures", "front-1")[0].anneaux.length === 2 && par(-1, "structures", "mur").length === 1 &&
    par(-1, "structures", "pilier-1").length === 0 && par(0, "zones", "remblais").length === 1 && par(0, "zones", "eau").length === 1, e.niveaux.map(function (n) { return n.objets.map(function (o) { return o.type; }); }));
  const c0 = R.vers([S0[0] - 21 * m, S0[1] - 5 * m]), a0 = par(0, "structures", "pilier-1")[0].anneaux[0], moy = a0.reduce(function (x, q) { return [x[0] + q[0] / a0.length, x[1] + q[1] / a0.length]; }, [0, 0]);
  verif("un pilier est à sa place, à 0,5 m près", Math.hypot(moy[0] - c0.d, moy[1] - c0.e) < 0.5, [moy, c0]);
  const n0 = e.niveaux.find(function (x) { return x.niveau === 0; });
  const tube = function (q) { const g = R.vers(q); return p.evaluate(function (x) { return window.KtaSousSolBloc.etat().niveaux.find(function (n) { return n.niveau === 0; }).tubes.some(function (a) { return window.KtaBlocCalcul.dansAnneau(a, x.d, x.e); }); }, g); };
  const t0 = [await tube(S0), await tube([1400, 1500]), await tube([2600, 600])];
  verif("galerie au milieu de piliers : réduite à son sol ; ailleurs, un volume", JSON.stringify(t0) === "[false,true,true]", t0);
  verif("zone : au sol dans la salle, pleine dans un couloir", par(0, "zones", "eau")[0].haut < 0.5 && par(0, "zones", "remblais")[0].haut === 1);
  // Au toucher, sur le dessus ; la bulle nomme ce qui est touché.
  const toucher = async function (q, z) { const g = R.vers(q), a = await vers(p, g.d, g.e, z); if (!await p.evaluate(function (x) { const el = document.elementFromPoint(x.x, x.y); return !!el && el.className === "kta-bloc-vue"; }, a)) return "hors de la scène"; await p.mouse.click(a.x, a.y); await p.waitForTimeout(250); return (await texte(p, ".kta-bloc-bulle")).replace(/\s/g, " "); };
  await p.focus(".kta-bloc-vue");
  for (let i = 0; i < 30; i++) await p.keyboard.press("ArrowDown");
  for (let i = 0; i < 3; i++) await p.keyboard.press("-");        // tout le bloc dans le cadre, vu de dessus
  await p.waitForTimeout(200);
  const dits = [await toucher([S0[0] + 97 * m, S0[1] + 72 * m], n0.zPlafond), await toucher([S0[0] + 105 * m, S0[1] + 80 * m], n0.zPlafond), await toucher([2600, 1000 + 4 * m], n0.zPlafond)];
  const noms = await p.evaluate(function () { const L = window.LegendCustomization; return [L.getLabel("structures", "pilier-1"), L.getLabel("zones", "remblais")]; });
  verif("pilier en L touché : son nom et le terrain au-dessus ; dans son creux, rien", dits[0].indexOf(noms[0] + " · Niveau 0 · environ") === 0 && dits[1].indexOf(noms[0]) < 0, dits);
  verif("comblé touché : son nom", dits[2].indexOf(noms[1] + " · Niveau 0 ·") === 0, dits);
  await capture(p, "d2-dessus");
  await p.evaluate(function () { document.querySelector("[data-bloc='recadrer']").click(); });
  if (CAPTURES) {        // la salle de près : pas de geste qui la vise à coup sûr, on la cherche au doigt
    for (let i = 0; i < 12; i++) {
      const g = R.vers(S0), a = await vers(p, g.d, g.e, n0.zPlafond), r = await p.evaluate(function () { const q = document.querySelector(".kta-bloc-vue").getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; });
      await p.keyboard.down("Shift");
      await p.mouse.move(r.x, r.y); await p.mouse.down(); await p.mouse.move(r.x + (r.x - a.x), r.y + (r.y - a.y), { steps: 3 }); await p.mouse.up();
      await p.keyboard.up("Shift");
      if (i < 9) await p.mouse.wheel(0, -260);
      await p.waitForTimeout(80);
    }
    await capture(p, "d3-salle");
    await p.evaluate(function () { document.querySelector("[data-bloc='recadrer']").click(); });
  }
  await regler(p, "coupe", 0);
  await capture(p, "d4-ab");
  verif("curseur sur A-B : la coupe s'ouvre à la ligne", await texte(p, ".kta-bloc-curseur output") === "A-B" && (await etatBloc(p)).scene.coupe === 0);
  await fermerBloc(p);
  // Ce qui est masqué sur la carte l'est ici ; le filtre des niveaux, non.
  const tri = async function (f) { await p.evaluate(f); await p.click(COUPE + " [data-coupe='bloc']"); await fini(p); const x = await etatBloc(p); await fermerBloc(p); return x.niveaux.map(function (n) { return n.objets.map(function (o) { return o.type; }); }); };
  const sans = await tri(function () { window._ktaRuntimeFilters = Object.assign({}, window._ktaRuntimeFilters, { structTypes: new Set(["mur", "front-1"]) }); });
  verif("piliers masqués sur la carte : absents du bloc, le reste y est", !JSON.stringify(sans).includes("pilier-1") && JSON.stringify(sans).includes("front-1") && JSON.stringify(sans).includes("mur") && JSON.stringify(sans).includes("eau"), sans);
  // Relevé en structures seules : plus aucun tracé, le bloc s'ouvre quand même.
  await p.evaluate(function () { window._ktaRuntimeFilters.structTypes = null; window.setRoads([]); const x = document.querySelector(".kta-coupe-racine [data-coupe='quitter']"); if (x) x.click(); });
  await p.waitForTimeout(500);
  await voirCoupe(p, PLAN);
  await voirBloc(p, true);
  e = await etatBloc(p);
  verif("relevé sans tracé, en structures seules : le bloc s'ouvre", !!e && e.pret && e.niveaux.every(function (n) { return n.pieces === 0; }) && e.scene.triangles > 5000 && par(0, "structures", "pilier-1").length === 15, e && e.niveaux.map(function (n) { return [n.pieces, n.objets.length]; }));
  await fermer(s);
}

async function bloc(navig, fermer) {
  console.log("— B : le bloc —");
  const s = await pretPourBloc(navig), p = s.page, avantBloc = s.etat.url.length, R = repere();
  const court = await texte(p, COUPE + " [data-panneau='lecture']"), dit = await detail(p, COUPE + " [data-panneau='lecture']");
  verif("RIEN N'EST PARTI avant le geste, three.js pas chargé", s.wms().length === 0 && s.etat.three === 0, s.wms());
  verif("ce qui partira est écrit, court puis entier : à qui, quel rectangle, combien, jamais leur place exacte", /à l'IGN un secteur de .* sur .*, jamais la place exacte \(environ 4 Mo\)/.test(court) && /data\.geopf\.fr/.test(dit) && /rectangle de .* sur /.test(dit) && /arrondi à 2 km/.test(dit) && /jamais leur place exacte/.test(dit) && /4 Mo/.test(dit), [court, dit]);
  const memoire = await p.evaluate(function () { return JSON.stringify(Object.keys(localStorage).sort()) + (window.layerEditor ? window.layerEditor.getLayers().length : 0) + "/" + (window.editorPoints || []).length; });
  await voirBloc(p);
  await capture(p, "b1-bloc");
  const q = s.wms().length ? s.params(0) : new URLSearchParams(), b = s.wms().length ? lireBoite(q) : {};
  verif("une seule requête de plus, le relief LiDAR HD en grille", s.etat.url.length === avantBloc + 1 && s.wms().length === 1 && /LIDAR-HD_MNT/.test(q.get("LAYERS")) && /bil/.test(q.get("FORMAT")), s.etat.url.slice(avantBloc));
  const rond = Object.values(b).every(function (v) { return Math.abs(v / 0.02 - Math.round(v / 0.02)) < 1e-6; });
  verif("rectangle élargi d'au moins 1 km et calé sur une maille de 0,02° : il ne situe pas le réseau", rond && b.nord >= A.lat + 0.005 && b.sud <= B.lat - 0.005 && b.ouest <= A.lng - 0.005 && b.est >= B.lng + 0.005, b);
  const dimLat = (b.nord - b.sud) * 111.195, dimLon = (b.est - b.ouest) * 111.195 * Math.cos(46.5 * Math.PI / 180), dims = (/de ([\d.,]+)\s*km sur ([\d.,]+)\s*km/.exec(dit) || []).slice(1).map(function (v) { return Number(v.replace(",", ".")); });
  verif("les dimensions écrites sont celles du rectangle envoyé", Math.abs(dims[0] - dimLon) < 0.02 && Math.abs(dims[1] - dimLat) < 0.02, { dims: dims, l: dimLon, h: dimLat });
  let e = await etatBloc(p);
  verif("bloc affiché : terrain, deux niveaux, forages", e && e.pret && e.scene.triangles > 5000 && e.niveaux.length === 2 && e.niveaux.every(function (n) { return n.pieces > 0; }) && e.forages > 3 && !e.grille.trous, e && { g: e.grille, n: e.niveaux, f: e.forages });
  if (!e || !e.pret) { await fermer(s); return; }
  // Altitudes de la grille contre le relief fabriqué, point par point.
  const ecarts = await p.evaluate(function (x) {
    const lire = window.KtaSousSolBloc.etat().sol;
    return x.map(function (o) { return lire(o.d, o.e); });
  }, [[700, 300], [1500, 900], [2480, 700], [2600, 1700], [3300, 1200]].map(R.vers));
  const vrais = [[700, 300], [1500, 900], [2480, 700], [2600, 1700], [3300, 1200]].map(function (o) { const g = gps(o); return sol(g.lat, g.lon); });
  verif("le relief du bloc est à sa place, à 0,3 m près", ecarts.every(function (z, i) { return z !== null && Math.abs(z - vrais[i]) < 0.3; }), { lus: ecarts, vrais: vrais });
  const D = await p.evaluate(function () { const a = window.KtaCoupeVue.etat().D, b2 = window.KtaSousSolBloc.etat().coupe; return { pareil: JSON.stringify([a.L, a.niveaux]) === JSON.stringify([b2.L, b2.niveaux]) && a.profil === b2.profil, n: a.niveaux.reduce(function (x, y) { return x + y.segments.length; }, 0) }; });
  verif("dessous, la même coupe que celle de la carte, et son compte", D.pareil && D.n >= 3 && await texte(p, ".kta-bloc-compte") === "Galeries traversées : " + D.n && await vu(p, ".kta-bloc-coupe"), [D, await texte(p, ".kta-bloc-compte")]);
  verif("l'écran dit : niveaux à plat, épaisseurs approximatives", /Niveaux posés à plat, à la profondeur saisie/.test(await texte(p, ".kta-bloc-reserve")) && /ne juge jamais de la solidité/.test(await texte(p, ".kta-bloc-reserve")));
  verif("forages reçus : rien ne dit qu'ils manquent", !/non reçus/.test(await texte(p, ".kta-bloc-legende")) && !/sans forages/.test(await texte(p, ".kta-bloc-notes")));
  verif("légende : une couleur par niveau, celles de la coupe", await p.evaluate(function () {
    const l = Array.from(document.querySelectorAll(".kta-bloc-legende li")).filter(function (e) { return e.querySelector(".kta-coupe-cle"); }), c = function (e) { return getComputedStyle(e.querySelector(".kta-coupe-cle")).backgroundColor; };
    const coupe = Array.from(document.querySelectorAll(".kta-coupe-racine .kta-coupe-legende li")).filter(function (e) { return /niveau/i.test(e.textContent); });
    return l.length === 2 && c(l[0]) !== c(l[1]) && /Niveau 0/.test(l[0].textContent) && l.every(function (x, i) { return c(x) === c(coupe[i]); });
  }));
  // Galerie touchée : le niveau 0, là où la ligne n'est pas, du côté ouvert.
  const ici = [2600, 1750], g = R.vers(ici), n0 = e.niveaux.find(function (n) { return n.niveau === 0; }), au = await vers(p, g.d, g.e, n0.zPlafond);
  await p.mouse.click(au.x, au.y);
  await p.waitForTimeout(300);
  e = await etatBloc(p);
  const pt = gps(ici), ref = gps([0.5 * W, 0.45 * H]), hauteur = n0.zPlafond - n0.zSol, attendu = sol(pt.lat, pt.lon) - (sol(ref.lat, ref.lon) + T_NIV["0"] + hauteur);
  verif("galerie touchée : son niveau et l'épaisseur de terrain au-dessus", e.lu && e.lu.niveau === 0 && Math.abs(e.lu.ep - attendu) < 1 && /^Niveau 0 · environ \d+ m de terrain au-dessus$/.test(await texte(p, ".kta-bloc-bulle").then(function (t) { return t.replace(/\s/g, " "); })), { lu: e.lu, attendu: attendu, bulle: await texte(p, ".kta-bloc-bulle") });
  await capture(p, "b2-bulle");
  // Un forage décrit : sa couche à la profondeur touchée.
  const f = await p.evaluate(function () { return window.KtaSousSolBloc.etat().colonnes.filter(function (x) { return x.passes; }).map(function (x) { return { d: x.d, e: x.e, tete: x.tete }; }); });
  let lu = "", couleur = null;
  for (const c of f) {
    const a = await vers(p, c.d, c.e, c.tete - 21);
    if (!a) continue;
    await p.mouse.click(a.x, a.y);
    await p.waitForTimeout(200);
    lu = (await texte(p, ".kta-bloc-bulle")).replace(/\s/g, " ");
    if (/15 m.*27 m/.test(lu)) { couleur = (await couleurs(p, [a]))[0]; break; }
  }
  verif("forage touché : la vraie couche à cette profondeur", /entre 15 m et 27 m|15 m.*27 m/.test(lu), { lu: lu, f: f.length, couleur: couleur });
  // Repos : aucune image.
  const i0 = (await etatBloc(p)).scene.images;
  await p.waitForTimeout(1200);
  verif("au repos, rien n'est redessiné", (await etatBloc(p)).scene.images === i0);
  const demandees = s.etat.url.length;
  await fermerBloc(p);
  verif("fermé : la coupe est toujours là, le bouton reprend la main", await vu(p, COUPE) && !await vu(p, BLOC) && await p.evaluate(function () { return document.activeElement && document.activeElement.getAttribute("data-coupe") === "bloc"; }));
  await p.click(COUPE + " [data-coupe='bloc']");
  await fini(p);
  verif("rouvert sur la même ligne : rien ne repart", (await etatBloc(p)).pret && s.etat.url.length === demandees);
  verif("jamais deux demandes à l'IGN en même temps", s.etat.ensemble === 1, s.etat.ensemble);
  await fermerBloc(p);
  verif("rien dans la session ni dans les préférences", memoire === await p.evaluate(function () { return JSON.stringify(Object.keys(localStorage).sort()) + (window.layerEditor ? window.layerEditor.getLayers().length : 0) + "/" + (window.editorPoints || []).length; }));
  await p.evaluate(function () { const x = document.querySelector(".kta-coupe-racine [data-coupe='quitter']"); if (x) x.click(); });
  await p.waitForTimeout(400);
  await voirCoupe(p, PLAN);
  verif("coupe rouverte : « rien ne repart » est écrit sous le bouton", /rien ne repart/.test(await texte(p, COUPE + " [data-panneau='lecture']")), await texte(p, COUPE + " [data-panneau='lecture']"));
  await fermer(s);
}

async function gestes(navig, fermer) {
  console.log("— G : gestes et réglages —");
  const s = await pretPourBloc(navig), p = s.page, R = repere();
  await voirBloc(p);
  const e0 = (await etatBloc(p)).scene, c = await p.evaluate(function () { const r = document.querySelector(".kta-bloc-vue").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(c.x + 90, c.y - 40, { steps: 6 }); await p.mouse.up();
  await p.waitForTimeout(200);
  let e = (await etatBloc(p)).scene;
  verif("un doigt : le bloc tourne et se penche, sans se déplacer ni rien toucher", Math.abs(e.tour - e0.tour) > 0.3 && Math.abs(e.penche - e0.penche) > 0.1 && e.dist === e0.dist && !(await etatBloc(p)).lu, [e0, e]);
  await p.mouse.wheel(0, -300);
  await p.waitForTimeout(200);
  const e2 = (await etatBloc(p)).scene;
  verif("molette : plus près", e2.dist < e.dist * 0.9);
  // Deux doigts simulés : écart doublé.
  await p.evaluate(function (q) {
    const cv = document.querySelector(".kta-bloc-vue"), t = function (n, id, x, y) { cv.dispatchEvent(new PointerEvent(n, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: "touch", isPrimary: id === 11 })); };
    t("pointerdown", 11, q.x - 40, q.y); t("pointerdown", 12, q.x + 40, q.y);
    for (let i = 1; i <= 8; i++) { t("pointermove", 11, q.x - 40 - 5 * i, q.y); t("pointermove", 12, q.x + 40 + 5 * i, q.y); }
    t("pointerup", 11, q.x - 80, q.y); t("pointerup", 12, q.x + 80, q.y);
  }, c);
  await p.waitForTimeout(200);
  e = (await etatBloc(p)).scene;
  verif("deux doigts qui s'écartent : plus près, sans tourner ni toucher", e.dist < e2.dist * 0.65 && e.tour === e2.tour && !(await etatBloc(p)).lu, [e2.dist, e.dist]);
  await p.focus(".kta-bloc-vue");
  await p.keyboard.press("ArrowRight"); await p.keyboard.press("-");
  await p.waitForTimeout(200);
  const e3 = (await etatBloc(p)).scene;
  verif("clavier : tourner, réduire", e3.tour !== e.tour && e3.dist > e.dist);
  await presser(p, "recadrer");
  e = (await etatBloc(p)).scene;
  verif("« Recadrer » : la vue du départ", Math.abs(e.tour - e0.tour) < 1e-9 && Math.abs(e.dist - e0.dist) < e0.dist * 0.02, [e, e0]);
  const n0 = s.etat.url.length;
  // Coupe déplacée de 60 m : la coupe 2D est celle de là-bas.
  await regler(p, "coupe", 60);
  let b = await etatBloc(p);
  const zAttendu = function (k) { const a = gps(LA), z = gps(LB), L = R.L, ux = (z.lon - a.lon) / L, uy = (z.lat - a.lat) / L, c1 = 111195 * Math.cos(46.5 * Math.PI / 180), k1 = 111195;
    const ex = -uy * k1 / c1, ey = ux * c1 / k1; return sol(a.lat + uy * L * k + ey * 60, a.lon + ux * L * k + ex * 60); };
  const ecart = Math.max.apply(null, [0.1, 0.4, 0.6, 0.9].map(function (k) { const q = b.coupe.profil[Math.round(k * (b.coupe.profil.length - 1))]; return Math.abs(q.z - zAttendu(k)); }));
  verif("curseur « Coupe » : la coupe se déplace, la 2D est recalculée ici, sans requête", b.scene.coupe === b.e && Math.abs(b.e - 60) <= 3 && ecart < 0.6 && s.etat.url.length === n0 && /\+\d+/.test(await texte(p, ".kta-bloc-curseur output")), [b.e, ecart]);
  await capture(p, "g1-coupe-deplacee");
  await regler(p, "coupe", 0);
  verif("« A-B » : retour à la ligne", await texte(p, ".kta-bloc-curseur output") === "A-B" && await p.evaluate(function () { return window.KtaSousSolBloc.etat().coupe.profil === window.KtaCoupeVue.etat().D.profil; }));
  await regler(p, "transparence", 80); await regler(p, "hauteurs", 3);
  b = await etatBloc(p);
  verif("transparence et hauteurs", Math.abs(b.scene.opacite - 0.2) < 1e-9 && b.scene.k === 3 && await p.evaluate(function () { return Array.from(document.querySelectorAll(".kta-bloc-curseur output")).map(function (x) { return x.textContent.replace(/\s/g, " "); }).join("|") === "A-B|80 %|×3"; }));
  await regler(p, "hauteurs", 1);
  // « Ouvrir à la coupe » : seulement une fois la coupe placée ; sa place est gardée.
  const caseVue = function () { return p.evaluate(function () { const e = document.querySelector(".kta-bloc-ouvrir"); return getComputedStyle(e).visibility === "visible" && e.getBoundingClientRect().height >= 43.5; }); };
  const cadre0 = (await etatBloc(p)).cadre, avec = await caseVue(), y0 = await p.evaluate(function () { return document.querySelector(".kta-bloc-coupe").getBoundingClientRect().top; });
  await regler(p, "coupe", Math.trunc(cadre0.e0));
  verif("bloc entier : pas de case « Ouvrir à la coupe », rien ne bouge ; coupe placée : elle revient", avec && !await caseVue() && /Entier/.test(await texte(p, ".kta-bloc-curseur output")) &&
    await p.evaluate(function () { return document.querySelector(".kta-bloc-coupe").getBoundingClientRect().top; }) === y0 && (await regler(p, "coupe", 0), await caseVue()));
  await p.click(".kta-bloc-ouvrir");
  await p.waitForTimeout(300);
  verif("« Ouvrir à la coupe » décochée : bloc entier, curseur de coupe inactif", !(await etatBloc(p)).scene.ouvert && await p.evaluate(function () { return document.querySelector("[name='kta-bloc-coupe']").disabled; }));
  await capture(p, "g2-ferme");
  // Onglets : la scène garde sa place et sa taille, et l'image n'est pas recalculée pour rien.
  const place = await placeScene(p), places = [], crans = [];
  await p.focus(BLOC + " [data-onglet='coupe']");
  for (const t of ["ArrowRight", "ArrowRight", "ArrowRight", "ArrowLeft", "Home", "End"]) {
    await p.keyboard.press(t);
    await p.waitForTimeout(120);
    places.push(await placeScene(p));
    crans.push(await p.evaluate(function (x) {
      const a = document.activeElement.getAttribute("data-onglet"), l = Array.from(document.querySelectorAll(x + " [role='tabpanel']:not([hidden])")), s = document.querySelectorAll(x + " [role='tab'][aria-selected='true']");
      return l.length === 1 && s.length === 1 && l[0].getAttribute("data-panneau") === a && s[0].getAttribute("data-onglet") === a && s[0].getAttribute("aria-controls") === l[0].id && window.KtaSousSolBloc.etat().onglet === a ? a : "?";
    }, BLOC));
  }
  verif("onglets au clavier : flèches, Début, Fin", crans.join() === "apparence,infos,coupe,infos,coupe,infos", crans);
  verif("changer d'onglet ne change ni la place ni la taille de la scène", places.every(function (x) { return x === place; }), [place, places]);
  verif("Infos : gestes, relief et date, licence", await vu(p, ".kta-bloc-notes") && /Un doigt tourne le bloc/.test(await texte(p, ".kta-bloc-notes")) && /reçu le/.test(await texte(p, ".kta-bloc-notes")));
  verif("crédit et licence toujours affichés", await vu(p, ".kta-bloc-credit") && /BRGM et IGN \(Licence Ouverte/.test(await texte(p, ".kta-bloc-credit")));
  await onglet(p, "apparence");
  // Photo : à son bouton seulement, le même rectangle, dans le bon sens.
  verif("photo : ce qui partira est écrit, poids sur le bouton, rien n'est parti", /à l'IGN le même secteur/.test(await texte(p, ".kta-bloc-photo-envoi")) &&
    /1 à 3 Mo/.test(await texte(p, "[data-bloc='photo']")) && /data\.geopf\.fr.*même rectangle/.test(await detail(p, ".kta-bloc-photo-envoi")) && s.etat.url.length === n0);
  await regler(p, "transparence", 0);
  await presser(p, "photo");
  await attendre(p, function () { return window.KtaSousSolBloc.etat().scene.photo; }, 8000);
  await p.waitForTimeout(300);
  verif("photo : une requête, le même rectangle que le relief", s.wms().length === 2 && /ORTHO/.test(s.params(1).get("LAYERS")) && s.params(1).get("BBOX") === s.params(0).get("BBOX"), s.wms());
  // Vue presque de dessus : les quatre quarts de la photo fabriquée sont aux quatre coins du bloc.
  await presser(p, "recadrer");
  await p.focus(".kta-bloc-vue");
  for (const t of Array(12).fill("ArrowDown").concat(Array(4).fill("-"))) await p.keyboard.press(t);
  await p.waitForTimeout(300);
  // Quatre points par quart : l'un d'eux peut tomber sur un forage.
  const bb = lireBoite(s.params(1)), lonM = (bb.ouest + bb.est) / 2, latM = (bb.sud + bb.nord) / 2, quarts = [];
  for (const c0 of [[800, 300], [3100, 300], [800, 1700], [3100, 1700]]) {
    for (const plus of [[0, 0], [90, 60], [180, 20], [40, 190]]) {
      const q = [c0[0] + plus[0], c0[1] + plus[1]], r = R.vers(q), g = gps(q), ec = await vers(p, r.d, r.e, sol(g.lat, g.lon));
      quarts.push({ ec: ec, attendu: (g.lat > latM ? "N" : "S") + (g.lon < lonM ? "O" : "E") });
    }
  }
  const lues = await couleurs(p, quarts.map(function (q) { return q.ec; }));
  const nom = function (c2) { const r = c2[0], g = c2[1], v = c2[2]; return r > 1.5 * g && r > 1.5 * v ? "NO" : g > 1.5 * r && g > 1.5 * v ? "NE" : v > 1.5 * r && v > 1.5 * g ? "SO" : r > 1.5 * v && g > 1.5 * v ? "SE" : "?"; };
  verif("photo drapée dans le bon sens", quarts.filter(function (q, i) { return nom(lues[i]) === q.attendu; }).length >= 12 && new Set(quarts.map(function (q) { return q.attendu; })).size === 4, { attendus: quarts.map(function (q) { return q.attendu; }), lues: lues });
  await capture(p, "g3-photo");
  await presser(p, "photo"); await presser(p, "photo");
  verif("photo retirée puis remise : rien ne repart, sa source est écrite", s.wms().length === 2 && (await etatBloc(p)).scene.photo && /BD ORTHO/.test(await texte(p, ".kta-bloc-notes")));
  await onglet(p, "coupe");
  const tenue = await placeScene(p);
  await presser(p, "replier");
  verif("onglets repliés au chevron : la scène prend la place, réserve et crédit restent", !await vu(p, ".kta-bloc-coupe") && await placeScene(p) !== tenue && await vu(p, ".kta-bloc-reserve") && await vu(p, ".kta-bloc-credit") &&
    await p.evaluate(function () { return document.querySelector("[data-bloc='replier']").getAttribute("aria-expanded") === "false"; }));
  await onglet(p, "coupe");
  verif("un onglet touché les rouvre, la scène retrouve sa taille, la coupe est redessinée", await placeScene(p) === tenue && await p.evaluate(function () { const cv = document.querySelector(".kta-bloc-coupe"); return cv.width > 200 && cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data.some(function (x) { return x > 0; }); }));
  await p.keyboard.press("Escape");
  await p.waitForTimeout(300);
  verif("Échap ferme le bloc, pas la coupe", !await vu(p, BLOC) && await vu(p, COUPE));
  await fermer(s);
}

// Chaque forage : attendu à l'écran ou non, dessiné ou non (couleur sur la colonne et 14 px à côté), nommé au toucher, étiqueté.
async function sonder(p, ecart, tranche) {
  const l = await p.evaluate(function () {
    const noms = Array.from(document.querySelectorAll(".kta-bloc-etiquette:not(.kta-bloc-bulle)")).filter(function (e) { return getComputedStyle(e).visibility === "visible"; }).map(function (e) { return e.textContent; });
    return window.KtaSousSolBloc.etat().colonnes.map(function (f) { const nom = window.KtaSousSolFiches.nomDe(f.o); return { d: f.d, e: f.e, z: f.tete - 8, nom: nom, etiquette: noms.indexOf(nom) >= 0 }; });
  });
  const r = [];
  for (const f of l) {
    const a = await vers(p, f.d, f.e, f.z);
    if (!a || !await p.evaluate(function (q) { const x = document.elementFromPoint(q.x, q.y); return !!x && x.className === "kta-bloc-vue"; }, a)) continue;
    r.push(Object.assign(f, { ici: a, attendu: tranche === null || f.e >= tranche || tranche - f.e <= ecart, ouvert: tranche !== null && f.e < tranche }));
  }
  const c = await couleurs(p, [].concat.apply([], r.map(function (f) { return [f.ici, { x: f.ici.x - 14, y: f.ici.y }]; })));
  for (let i = 0; i < r.length; i++) {
    r[i].trait = Math.max.apply(null, [0, 1, 2].map(function (k) { return Math.abs(c[2 * i][k] - c[2 * i + 1][k]); }));
    await p.mouse.click(r[i].ici.x, r[i].ici.y);
    await p.waitForTimeout(60);
    r[i].touche = (await texte(p, ".kta-bloc-bulle")).indexOf(r[i].nom + " ·") === 0;
  }
  return r;
}
async function ouvert(navig, fermer) {
  console.log("— O : forages du côté ouvert —");
  const s = await pretPourBloc(navig, { taille: { width: 1366, height: 1024 } }), p = s.page;
  const juger = async function (nom, ecart, tranche) {
    const l = await sonder(p, ecart, tranche), la = l.filter(function (f) { return f.attendu; }), non = l.filter(function (f) { return !f.attendu; }), dit = function (x) { return x.map(function (f) { return f.nom + " e=" + Math.round(f.e) + " trait=" + f.trait + (f.touche ? " touché" : "") + (f.etiquette ? " nommé" : ""); }); };
    if (tranche === null) verif(nom + " : tous les forages, au toucher", l.length > 12 && l.filter(function (f) { return f.touche; }).length >= l.length * 0.6, dit(l));
    else {
      const pres = la.filter(function (f) { return f.ouvert; }), terrain = la.filter(function (f) { return !f.ouvert; });
      verif(nom + " : trop loin de la tranche, ni dessiné, ni touché, ni nommé", non.length >= 3 && non.filter(function (f) { return f.trait > 24; }).length <= non.length * 0.2 && !non.some(function (f) { return f.touche || f.etiquette; }), dit(non));
      verif(nom + " : proches de la tranche, et côté terrain, toujours là", pres.length >= 1 && pres.some(function (f) { return f.touche && f.trait > 24; }) && terrain.length > 3 && terrain.filter(function (f) { return f.touche; }).length >= terrain.length * 0.6, [dit(pres), dit(terrain)]);
    }
    return l;
  };
  await voirBloc(p);
  const galeries = async function () { return (await etatBloc(p)).niveaux.map(function (n) { return n.pieces; }).join(); }, g0 = await galeries();
  let l = await juger("tranche A-B, écart 100 m", 100, 0);
  await capture(p, "o1-ouvert");
  // Un forage lu, puis la tranche s'éloigne de lui : sa bulle part avec lui.
  const lu = l.filter(function (f) { return f.ouvert && f.attendu && f.touche; })[0];
  if (lu) {
    await p.mouse.click(lu.ici.x, lu.ici.y);
    await p.waitForTimeout(200);
    const avant = await texte(p, ".kta-bloc-bulle"), b = Math.round((await etatBloc(p)).cadre.e1 - 5);
    await regler(p, "coupe", b);
    verif("tranche éloignée d'un forage lu : sa bulle s'efface", avant.indexOf(lu.nom) === 0 && await texte(p, ".kta-bloc-bulle") === "" && !(await etatBloc(p)).lu, [avant, b, await texte(p, ".kta-bloc-bulle")]);
  } else verif("un forage du côté ouvert se touche", false);
  await regler(p, "coupe", 60);
  await juger("tranche déplacée", 100, (await etatBloc(p)).e);
  await capture(p, "o2-deplacee");
  await p.click(".kta-bloc-ouvrir");
  await juger("bloc fermé", 100, null);
  await p.click(".kta-bloc-ouvrir");
  await juger("rouvert", 100, (await etatBloc(p)).e);
  verif("les galeries ne bougent pas", await galeries() === g0);
  await fermerBloc(p);
  await p.evaluate(function () { const i = document.querySelector("[name='kta-coupe-ecart'][value='50']"); i.checked = true; i.dispatchEvent(new Event("change", { bubbles: true })); });
  await p.waitForTimeout(400);
  await voirBloc(p);
  await regler(p, "coupe", 40);
  await juger("écart de la coupe à 50 m", 50, (await etatBloc(p)).e);
  await fermer(s);
}

async function pannes(navig, fermer) {
  console.log("— P : refus et pannes —");
  const s = await pretPourBloc(navig), p = s.page, n = s.etat.url.length, dire = function () { return texte(p, ".kta-bloc-etat"); };
  const forcer = function () { return p.evaluate(function () { const b = document.querySelector(".kta-coupe-racine [data-coupe='bloc']"); b.disabled = false; b.click(); }).then(function () { return p.waitForTimeout(500); }); };
  await p.evaluate(function () { window.KtaSousSol.definirAutorise(false); });
  await p.waitForTimeout(300);
  if (await vu(p, COUPE)) await forcer();
  verif("case « Outil Sous-sol » coupée : zéro requête, même si le bouton est encore là", s.etat.url.length === n && !await vu(p, BLOC), s.etat.url.slice(n));
  await p.evaluate(function () { window.KtaSousSol.definirAutorise(true); });
  await p.waitForTimeout(300);
  if (!await vu(p, PLAN)) await p.evaluate(function () { window.KtaSousSolPlan.ouvrir(); });
  await p.waitForTimeout(300);
  if (!await vu(p, COUPE)) { if (!(await p.evaluate(function () { return window.KtaSousSolCoupe.etat().phase; }))) await ligne(p, LA, LB); await voirCoupe(p, PLAN); }
  const n1 = s.etat.url.length;
  await p.evaluate(function (c) { localStorage.setItem(c, "0"); }, CLE);
  await forcer();
  verif("case coupée dans un autre onglet, bouton pressé : zéro requête", s.etat.url.length === n1 && !await vu(p, BLOC), s.etat.url.slice(n1));
  await p.evaluate(function (c) { localStorage.removeItem(c); }, CLE);
  await s.ctx.setOffline(true);
  await p.waitForTimeout(300);
  await forcer();
  verif("hors ligne : zéro requête", s.wms().length === 0 && !await vu(p, BLOC));
  await s.ctx.setOffline(false);
  await p.waitForTimeout(300);
  s.etat.reponse.panne = true;
  await voirBloc(p);
  verif("service en panne : dit, avec « Réessayer » ; deux essais au plus (LiDAR HD puis RGE ALTI)", /n'a pas pu être préparé/.test(await dire()) && await vu(p, "[data-bloc='reessayer']") && s.wms().length === 2, [await dire(), s.wms().length]);
  await capture(p, "p1-panne");
  s.etat.reponse.panne = false; s.etat.reponse.xml = true;
  await presser(p, "reessayer"); await fini(p);
  verif("erreur du service en 200 : pas prise pour un relief", /n'a pas pu être préparé/.test(await dire()) && !(await etatBloc(p)).pret);
  s.etat.reponse.xml = false; s.etat.reponse.trop429 = 1;
  await presser(p, "reessayer"); await fini(p);
  verif("429 : attendu, puis le bloc", (await etatBloc(p)).pret && s.etat.ensemble === 1, await dire());
  await fermerBloc(p);
  // Case coupée pendant l'attente.
  await p.evaluate(function () { window.KtaSousSolBloc.oublier(); });
  s.etat.reponse.retard = 1500;
  await p.click(COUPE + " [data-coupe='bloc']");
  await p.waitForTimeout(400);
  await fermerBloc(p);
  await p.waitForTimeout(1600);
  verif("fermé pendant l'attente : abandonné, rien ne s'ouvre après", !await vu(p, BLOC) && !(await etatBloc(p)) && !s.etat.erreurs.length, s.etat.erreurs);
  s.etat.reponse.retard = 0;
  verif("(contrôle) la page n'a rien envoyé d'autre", n > 0 && s.etat.autres.length === 0, s.etat.autres);
  await fermer(s);

  let t = await pretPourBloc(navig), q = t.page;
  const av = await q.evaluate(function () { return window.KtaCoupeVue.etat().D.profil[0].z; });
  t.etat.reponse.mode = "trou";
  await voirBloc(q);
  let b = await etatBloc(q);
  const ap = await q.evaluate(function () { return window.KtaCoupeVue.etat().D.profil[0].z; });
  verif("trou du LiDAR HD dans le bloc : bloc ET coupe au RGE ALTI, et c'est dit", b.pret && b.relief === "rge" && !b.grille.trous && Math.abs(ap - av - ECART_RGE) < 0.2 && /passés au RGE ALTI/.test(await texte(q, ".kta-bloc-notes")) &&
    await q.evaluate(function () { return window.KtaSousSolBloc.etat().coupe.profil === window.KtaCoupeVue.etat().D.profil; }), [b.relief, b.grille, av, ap, await texte(q, ".kta-bloc-notes")]);
  await capture(q, "p2-rge");
  await fermerBloc(q);
  verif("la coupe de la carte dit sa nouvelle source", /RGE ALTI/.test(await texte(q, COUPE)));
  await fermer(t);

  t = await pretPourBloc(navig); q = t.page;
  t.etat.reponse.mode = "trouPartout";
  await voirBloc(q);
  b = await etatBloc(q);
  verif("relief inconnu des deux côtés sur une partie : trou laissé vide, et dit", b.pret && b.grille.trous > 0 && b.grille.trous < 0.5 && /rien n'y est dessiné/.test(await texte(q, ".kta-bloc-notes")), [b.grille, await texte(q, ".kta-bloc-notes")]);
  await capture(q, "p3-trou");
  await fermer(t);

  t = await pretPourBloc(navig); q = t.page;
  t.etat.reponse.mode = "mer";
  await voirBloc(q);
  verif("aucun relief connu : dit, pas de bloc", /ne connaît pas le relief ici/.test(await texte(q, ".kta-bloc-etat")) && !(await etatBloc(q)).pret);
  await fermer(t);
}

// Réponses d'images de l'IGN rendues au goutte à goutte : `pas` = part de chaque morceau, un appel de __goutte() par morceau.
const AU_GOUTTE = function () {
  const vrai = window.fetch.bind(window), file = [];
  window.__goutte = function () { const f = file.shift(); if (f) f(); return !!f; };
  window.fetch = async function (url, o) {
    const r = await vrai(url, o);
    if (!/wms-r/.test(String(url)) || !r.ok) return r;
    const t = new Uint8Array(await r.arrayBuffer()), n = 4, tete = { "content-type": r.headers.get("content-type") };
    if (/ORTHO/.test(String(url))) tete["content-length"] = String(t.length);
    let i = 0;
    return new Response(new ReadableStream({ pull: function (c) {
      return new Promise(function (suite) {
        file.push(function () { c.enqueue(t.slice(Math.round(t.length * i / n), Math.round(t.length * (i + 1) / n))); if (++i === n) c.close(); suite(); });
      });
    } }, { highWaterMark: 0 }), { headers: tete });
  };
};
const BARRE = function (sel) {
  const b = document.querySelector(sel + " .kta-soussol-attente");
  return b && { part: Number(b.querySelector("[role='progressbar']").getAttribute("aria-valuenow")), etapes: Array.from(b.querySelectorAll("li")).map(function (l) { return l.getAttribute("data-etat"); }).join(),
    texte: b.textContent.replace(/\s/g, " "), n: document.querySelectorAll(sel + " .kta-soussol-attente").length };
};
async function attente(navig, fermer) {
  console.log("— F : attente et BRGM muet —");
  let s = await pretPourBloc(navig, { taille: { width: 390, height: 844 } }), p = s.page;
  await p.evaluate(AU_GOUTTE);
  const goutte = async function () { await attendre(p, function () { return window.__goutte(); }, 8000, 50); await p.waitForTimeout(250); };
  const lire = function (sel) { return p.evaluate(BARRE, sel || ".kta-bloc-etat"); };
  s.etat.reponse.mode = "trou";
  await p.click(COUPE + " [data-coupe='bloc']");
  await p.waitForTimeout(500);
  const a = [await lire()];
  await goutte(); a.push(await lire());
  await goutte(); a.push(await lire());
  await capture(p, "f1-attente");
  verif("relief demandé : une barre et ses étapes, à zéro tant que rien n'est reçu", a[0] && a[0].n === 1 && a[0].part === 0 && a[0].etapes === "cours,attend" && /Relief du bloc \(IGN\)/.test(a[0].texte) && /Préparation du bloc/.test(a[0].texte), a[0]);
  verif("elle avance de ce qui est reçu, en Mo écrits", a[1].part > 20 && a[1].part < 25 && a[2].part === 45 && /[\d,]+ Mo sur [\d,]+/.test(a[2].texte), a);
  await p.waitForTimeout(8300);
  const lent = await lire();
  verif("rien reçu depuis 8 s : « Réponse lente », la barre ne bouge pas", /Réponse lente/.test(lent.texte) && lent.part === 45, lent);
  await goutte(); await goutte();
  await goutte();
  const r = await lire();
  await capture(p, "f2-attente-rge");
  verif("LiDAR HD incomplet : une étape de plus, le RGE ALTI, avec sa propre avance", r.etapes === "fait,cours,attend" && /LiDAR HD incomplet/.test(r.texte) && /RGE ALTI/.test(r.texte) && r.part > 50 && r.part < 60, r);
  for (let i = 0; i < 3; i++) await goutte();
  await fini(p);
  verif("tout reçu : la barre laisse la place au bloc", (await etatBloc(p)).pret && !await lire());
  await onglet(p, "apparence");
  await p.click(BLOC + " [data-bloc='photo']");
  await p.waitForTimeout(500);
  await goutte();
  await onglet(p, "infos");
  const f = await lire(".kta-bloc-attente");
  await capture(p, "f3-attente-photo");
  verif("photo : la même barre, sur la scène, visible quel que soit l'onglet", await vu(p, ".kta-bloc-attente .kta-soussol-attente") && f && f.part === 25 && /Photo aérienne/.test(f.texte), f);
  for (let i = 0; i < 3; i++) await goutte();
  await p.waitForTimeout(700);
  verif("photo reçue : barre partie, photo posée", !await lire(".kta-bloc-attente") && !await vu(p, ".kta-bloc-attente") && (await etatBloc(p)).scene.photo && !s.etat.erreurs.length, s.etat.erreurs);
  await fermer(s);

  for (const cas of [["muet", "BRGM muet (abandonné à 30 s)"], ["panne", "BRGM en panne"]]) {
    s = await pretPourBloc(navig, { brgm: cas[0], taille: { width: 390, height: 844 } }); p = s.page;
    const possible = await vu(p, COUPE + " [data-coupe='bloc']");
    if (possible) await voirBloc(p);
    const e = await etatBloc(p);
    verif(cas[1] + " : le bloc s'ouvre quand même, galeries comprises, sans forage", !!e && e.pret && e.forages === 0 && e.niveaux.every(function (n) { return n.pieces > 0; }), [possible, e && e.forages]);
    verif(cas[1] + " : dit sur la scène sans ouvrir un onglet, et dans Infos", /Forages non reçus/.test(await texte(p, ".kta-bloc-legende")) && await vu(p, ".kta-bloc-legende .kta-tx-warn") && !await vu(p, ".kta-bloc-notes") && /montré sans forages/.test(await texte(p, ".kta-bloc-notes")), await texte(p, ".kta-bloc-notes"));
    await capture(p, "f4-sans-forages-" + cas[0]);
    await fermer(s);
  }
}

async function memoire(navig, fermer) {
  console.log("— M : contexte et mémoire —");
  const s = await pretPourBloc(navig), p = s.page;
  await voirBloc(p);
  const n = s.etat.url.length;
  await regler(p, "transparence", 70);
  const perdre = function () { return p.evaluate(function () { const c = document.querySelector(".kta-bloc-vue"); window.__cv = c; window.__x = c.getContext("webgl2").getExtension("WEBGL_lose_context"); window.__x.loseContext(); }).then(function () { return p.waitForTimeout(400); }); };
  await perdre();
  verif("contexte graphique perdu : dit, avec « Relancer »", /interrompu/.test(await texte(p, ".kta-bloc-etat")) && await vu(p, "[data-bloc='relancer']"));
  await capture(p, "m1-perdu");
  await presser(p, "relancer");
  let e = await etatBloc(p);
  verif("relancé : même réglage, rien redemandé", e.scene && !e.scene.perdue && Math.abs(e.scene.opacite - 0.3) < 1e-9 && e.scene.triangles > 5000 && await texte(p, ".kta-bloc-etat") === "" && s.etat.url.length === n, e.scene);
  await perdre();
  await p.evaluate(function () { window.__x.restoreContext(); });
  await p.waitForTimeout(700);
  e = await etatBloc(p);
  verif("contexte rendu par le navigateur : le bloc revient seul", !e.scene.perdue && e.scene.triangles > 5000 && await texte(p, ".kta-bloc-etat") === "", e.scene);
  await p.evaluate(function () { const c = document.querySelector(".kta-bloc-vue"); window.__cv = c; window.__gl = c.getContext("webgl2"); });
  await fermerBloc(p);
  verif("fermé : contexte rendu, canvas vidé et retiré", await p.evaluate(function () { return window.__gl.isContextLost() && window.__cv.width === 0 && !window.__cv.isConnected && window.KtaSousSolBloc.etat() === null; }));
  let ratees = 0;
  for (let i = 0; i < 12; i++) {
    await p.click(COUPE + " [data-coupe='bloc']");
    await fini(p);
    const x = await etatBloc(p);
    if (!x || !x.pret || x.scene.triangles < 5000 || x.scene.perdue) ratees++;
    await fermerBloc(p);
  }
  verif("douze ouvertures de suite : toutes bonnes, rien redemandé", ratees === 0 && s.etat.url.length === n, ratees);
  await fermer(s);
}

async function dense(navig, fermer) {
  console.log("— D : plan dense —");
  const traces = [];
  for (let i = 0; i < 90; i++) {
    const ondule = function (fixe, vertical) { return Array.from({ length: 60 }, function (_, k) { const t = 150 + k * (vertical ? 33 : 62), o = fixe + 6 * Math.sin(k); return vertical ? [o, t] : [t, o]; }); };
    traces.push([i % 2 ? 0 : -1, ondule(200 + i * 40, true)], [i % 2 ? -1 : 0, ondule(150 + i * 21, false)]);
  }
  const s = await pretPourBloc(navig, { traces: traces, taille: { width: 1366, height: 1024 } }), p = s.page;
  await voirBloc(p);
  const loin = await etatBloc(p);
  const mesure = function () {
    return p.evaluate(async function () {
      const cv = document.querySelector(".kta-bloc-vue"), t = [], pas = function () { return new Promise(function (r) { requestAnimationFrame(r); }); };
      for (let i = 0; i < 40; i++) {
        cv.dispatchEvent(new KeyboardEvent("keydown", { key: i % 2 ? "ArrowLeft" : "ArrowRight" }));
        const a = performance.now();
        await pas();
        t.push(performance.now() - a);
      }
      return t.sort(function (x, y) { return x - y; })[20];
    });
  };
  const m0 = await mesure();
  await p.focus(".kta-bloc-vue");
  for (let i = 0; i < 16; i++) await p.keyboard.press("+");
  await p.waitForTimeout(400);
  const pres = await etatBloc(p), m1 = await mesure();
  console.log("  · pièces " + loin.niveaux.map(function (n) { return n.pieces; }).join(" + ") + " · triangles de loin " + loin.scene.triangles + ", de près " + pres.scene.triangles + " · image " + m0.toFixed(1) + " / " + m1.toFixed(1) + " ms (sans carte graphique)");
  verif("de loin, dessin allégé ; de près, les galeries entières", loin.scene.loin && !pres.scene.loin && pres.scene.triangles > loin.scene.triangles, [loin.scene, pres.scene]);
  const milieu = await p.evaluate(function () { const r = document.querySelector(".kta-bloc-vue").getBoundingClientRect(); return [0.2, 0.35, 0.5, 0.65, 0.8].map(function (k) { return { x: r.left + r.width * k, y: r.top + r.height * 0.5 }; }); });
  const sous = await couleurs(p, milieu);
  verif("s'approcher mène aux galeries, pas au vide", sous.filter(function (c2) { return c2[0] > 90; }).length >= 2, sous);
  await capture(p, "d1-dense");
  await fermer(s);
}

// Carrière de plusieurs milliers de piliers : le bloc s'ouvre, se touche et reste léger de loin.
async function piliers(navig, fermer) {
  console.log("— S : des milliers de piliers —");
  const s = await pretPourBloc(navig, { taille: { width: 1366, height: 1024 } }), p = s.page;
  const nb = await p.evaluate(function () {
    const l = [];
    for (let i = 0; i < 90; i++) for (let j = 0; j < 50; j++) {
      const cx = 250 + i * 39, cy = 200 + j * 37;
      l.push({ uid: "st_bt_" + i + "_" + j, type: i % 3 ? "pilier-1" : "pilier-2", level: (i + j) % 4 ? 0 : -1,
        points: Array.from({ length: 16 }, function (_, k) { const r = k % 2 ? 9 : 12; return { x: cx + r * Math.cos(k / 8 * Math.PI), y: cy + r * Math.sin(k / 8 * Math.PI) }; }) });
    }
    window.setStructures(l);
    const x = document.querySelector(".kta-coupe-racine [data-coupe='quitter']"); if (x) x.click();
    return l.length;
  });
  await p.waitForTimeout(600);
  await p.evaluate(function () { window.__long = []; new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { window.__long.push(Math.round(e.duration)); }); }).observe({ entryTypes: ["longtask"] }); }).catch(function () { /* WebKit : pas de longtask */ });
  await voirCoupe(p, PLAN);
  const coupe = await p.evaluate(function () { const x = window.__long; window.__long = []; return x; });
  await voirBloc(p, true);
  const bloc2 = await p.evaluate(function () { return window.__long; }), e = await etatBloc(p);
  console.log("  · " + nb + " piliers · triangles au départ " + e.scene.triangles + " · plus long calcul : coupe " + Math.max.apply(null, coupe.concat(0)) + " ms, bloc " + Math.max.apply(null, bloc2.concat(0)) + " ms");
  verif("tous les piliers sont là, à leur niveau", e.pret && e.niveaux.reduce(function (a, n) { return a + n.objets.length; }, 0) === nb && e.niveaux.every(function (n) { return n.objets.length > 500; }), e.niveaux.map(function (n) { return n.objets.length; }));
  verif("moins de 500 000 triangles au départ", e.scene.triangles < 500000, e.scene.triangles);
  await capture(p, "s1-piliers");
  await fermer(s);
}

const MESURE = function (sel) {
  const hors = [], petits = [], racine = document.querySelector(sel);
  racine.querySelectorAll("button, p, li, label, output, canvas, .kta-bloc-compte").forEach(function (e) {
    const r = e.getBoundingClientRect();
    if (!r.width || getComputedStyle(e).visibility === "hidden") return;
    const nom = (e.getAttribute("aria-label") || e.textContent).trim().slice(0, 30);
    if (r.left < -0.5 || r.right > window.innerWidth + 0.5) hors.push(nom);
    if (/^(BUTTON|LABEL)$/.test(e.tagName) && (r.height < 31.5 || r.width < 31.5)) petits.push(nom + " " + Math.round(r.width) + "×" + Math.round(r.height));
  });
  return { hors: hors, petits: petits };
};
const CONTRASTE = function (sel) {
  const lire = function (c) { const m = (c.match(/[\d.]+/g) || []).map(Number), k = /color\(srgb/.test(c) ? 255 : 1; return [m[0] * k, m[1] * k, m[2] * k, m[3] === undefined ? 1 : m[3]]; };
  const mix = function (h, b) { return [0, 1, 2].map(function (i) { return h[i] * h[3] + b[i] * (1 - h[3]); }).concat(1); };
  const lum = function (c) { const f = c.slice(0, 3).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const mauvais = [];
  document.querySelectorAll(sel + " *").forEach(function (e) {
    if (!e.getClientRects().length || e.closest(":disabled") || !Array.from(e.childNodes).some(function (n) { return n.nodeType === 3 && n.data.trim(); })) return;
    const pile = [];
    for (let p = e; p; p = p.parentElement) { const f = lire(getComputedStyle(p).backgroundColor); if (f[3] > 0) pile.push(f); if (f[3] === 1) break; }
    let f = [128, 128, 128, 1];
    pile.reverse().forEach(function (c) { f = mix(c, f); });
    const a = lum(mix(lire(getComputedStyle(e).color), f)), b = lum(f), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (r < 4.5) mauvais.push(e.textContent.trim().slice(0, 25) + " " + r.toFixed(2));
  });
  return mauvais;
};
async function ecrans(navig, fermer) {
  console.log("— T : tailles et thèmes —");
  const tailles = { "320px": [320, 568], "390px": [390, 844], "paysage": [844, 390], "ipad": [1024, 1366], "ipad-paysage": [1366, 1024], "ipad-fenetre": [507, 1024], "pc": [1440, 900] };
  for (const theme of ["dark", "light"]) {
    const s = await pretPourBloc(navig, { ls: { "myktamap_theme_v1": theme } }), p = s.page;
    await p.evaluate(function (t) { if (window.ThemeManager && window.ThemeManager.set) window.ThemeManager.set(t); }, theme);
    await voirBloc(p, true);
    const clair = await p.evaluate(function () { return document.documentElement.classList.contains("kta-theme-light"); });
    verif("thème " + theme + " en place", clair === (theme === "light"));
    for (const nom in tailles) {
      await p.setViewportSize({ width: tailles[nom][0], height: tailles[nom][1] });
      await p.waitForTimeout(500);
      await presser(p, "recadrer");
      await capture(p, "t-" + nom + "-" + theme);
      await onglet(p, "coupe");
      const x = await p.evaluate(function () {
        const r = function (q) { const e = document.querySelector(q); return e ? e.getBoundingClientRect() : null; }, s2 = r(".kta-bloc-scene"), c = r(".kta-bloc-boite .kta-panneau-close"), cv = document.querySelector(".kta-bloc-vue");
        return { scene: [Math.round(s2.width), Math.round(s2.height)], croix: c.top >= 0 && c.right <= window.innerWidth && c.right > window.innerWidth * 0.7, etiquettes: Array.from(document.querySelectorAll(".kta-bloc-etiquette")).filter(function (e) { const q = e.getBoundingClientRect(); return getComputedStyle(e).visibility === "visible" && (q.left < s2.left - 0.5 || q.right > s2.right + 0.5 || q.top < s2.top - 0.5); }).map(function (e) { return e.textContent; }), taille: Math.abs(cv.width - Math.floor(cv.clientWidth * Math.min(2, window.devicePixelRatio))) <= 1 };
      });
      const place = await placeScene(p), pb = [], coupe2d = await p.evaluate(function () { const c = document.querySelector(".kta-bloc-coupe"); return [c.clientWidth, c.clientHeight, c.width > 0]; });
      for (const id of ["coupe", "apparence", "infos"]) {
        await onglet(p, id);
        await capture(p, "t-" + nom + "-" + theme + "-" + id);
        const m = await p.evaluate(MESURE, BLOC), k = await p.evaluate(CONTRASTE, BLOC + " .kta-bloc-bas");
        if (m.hors.length || m.petits.length || k.length || await placeScene(p) !== place) pb.push([id, m, k]);
      }
      verif(nom + " " + theme + " : rien de coupé, croix en haut à droite, cibles, contrastes, scène d'au moins 200 px, la même sous chaque onglet", !pb.length && !x.etiquettes.length && x.croix && x.taille && x.scene[1] >= 200 && x.scene[0] >= 200 &&
        coupe2d[1] >= 60 && coupe2d[2], [pb, x, coupe2d]);
    }
    await fermer(s);
  }
}

async function fabriquerPhoto(navig) {
  const p = await navig.newPage();
  const url = await p.evaluate(function () {
    const c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = c.height = 256;
    [["#e01010", 0, 0], ["#10b010", 1, 0], ["#1020e0", 0, 1], ["#d0c010", 1, 1]].forEach(function (x) { g.fillStyle = x[0]; g.fillRect(x[1] * 128, x[2] * 128, 128, 128); });
    return c.toDataURL("image/jpeg", 0.95);
  });
  await p.close();
  return Buffer.from(url.split(",")[1], "base64");
}
async function jouer(navig) {
  const erreurs = [];
  photoJpeg = photoJpeg || await fabriquerPhoto(navig);
  const fermer = async function (s) { erreurs.push.apply(erreurs, s.etat.erreurs.concat(s.etat.autres)); await s.ctx.close(); };
  for (const partie of [manques, depart, bloc, gestes, ouvert, pannes, attente, memoire, dense, piliers, ecrans]) {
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
    console.log(problemes.length ? "\n❌ " + problemes.length + " problème(s)" : "\n✅ bloc de terrain");
    process.exit(problemes.length ? 1 : 0);
  }
})();
