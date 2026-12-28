#!/usr/bin/env node
/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */
/* eslint-disable no-console */
// checkup-calage-forage.js — checkup de release du calage de la profondeur des niveaux sur un forage (outil Sous-sol :
// js/sousSolCalage.js), sous Chromium et WebKit. Relevé fictif calé EN MÉMOIRE en pleine mer ; réponses du BRGM et de l'IGN
// FABRIQUÉES ici (page.route) : aucune requête ne sort. 🩸 Service worker bloqué, sinon page.route ne voit pas la page.
// F  fiche : dedans, tout près, loin, profondeurs jamais saisies, un seul niveau. S  saisie : rien de choisi d'avance, aperçu,
//    refus, fermer sans valider, Valider, annuler, réglage refait ensuite, plan quitté, coupe du terrain qui suit.
// D  deux forages en désaccord : garder l'un, utiliser l'autre. T  320 et 390 px, paysage, PC, deux thèmes.
// Usage : node scripts/smoke/checkup-calage-forage.js   (SMOKE_PORT ; KTA_MOTEURS=chromium|webkit ; PARTIE=saisie ; CAPTURES=<dossier>)
// Doc : docs/architecture/vue-osm.md (Outil Sous-sol, Profondeur calée sur un forage)
"use strict";

const nav = require("./navigateur.js");
const attendre = require("./attendre.js");
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const CAPTURES = process.env.CAPTURES || null;
const LS = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1",
  "myktamap_osm_view_opt_in": "1"
};
const RE_BRGM = /^https:\/\/geoservices\.brgm\.fr\//, RE_IGN = /^https:\/\/data\.geopf\.fr\/(geocodage|altimetrie)/;
const RE_TUILE = /^https:\/\/(tile\.openstreetmap\.org|data\.geopf\.fr\/wmts)/;
const CORS = { "access-control-allow-origin": "*" };
const PLAN = "#kta-soussol-plan", FENETRE = "#kta-soussol-calage";
// Relevé fictif (4000 × 2251 px) calé en pleine mer.
const W = 4000, H = 2251;
const A = { lat: 46.5023, lng: -6.0031 }, B = { lat: 46.5023 - H * 2e-6, lng: -6.0031 + W * 2.9e-6 };
const TUILE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

let moteur = "";
const problemes = [];
function verif(lib, cond, detail) {
  if (cond) { console.log("  ✅ " + lib); return; }
  problemes.push(moteur + " · " + lib);
  console.log("  ❌ " + lib + (detail !== undefined ? " — " + JSON.stringify(detail) : ""));
}

// ── Réponses fabriquées : forages posés sur le plan (px) ──────────
const forage = function (id, nom, x, y, plus) {
  return { type: "Feature", geometry: { type: "Point", coordinates: [A.lng + (B.lng - A.lng) * x / W, A.lat + (B.lat - A.lat) * y / H] },
    properties: Object.assign({ bss_id: id, lieu_dit: nom, nature: "FORAGE", prof_atteinte: "45", zsol: "101" }, plus) };
};
let voisinY = 0;                            // px du plan : « Point C », à 4 m du bord de la galerie du bas
const FORAGES = function () {
  return [forage("BSSA", "Point A", 1000, 1100, { log_geol_valide: "Present" }), forage("BSSB", "Point B", 2550, 1150),
    forage("BSSC", "Point C", 3300, voisinY, { prof_atteinte: "" }), forage("BSSD", "Point D", 3300, 300)];
};
async function repondre(route) {
  const u = new URL(route.request().url()), q = u.searchParams;
  const envoyer = function (corps) {
    return route.fulfill({ status: 200, contentType: "application/json; charset=utf-8", headers: CORS, body: JSON.stringify(corps) })
      .catch(function () { /* requête abandonnée par la page */ });
  };
  if (/elevationLine/.test(u.pathname)) {
    const lon = q.get("lon").split("|").map(Number), lat = q.get("lat").split("|").map(Number), n = Number(q.get("sampling"));
    return envoyer({ elevations: Array.from({ length: n }, function (_, i) {
      const k = i / (n - 1);
      return { lon: lon[0] + (lon[1] - lon[0]) * k, lat: lat[0] + (lat[1] - lat[0]) * k, z: 100 };
    }) });
  }
  if (/altimetrie/.test(u.pathname)) return envoyer({ elevations: [100] });
  return envoyer({ type: "FeatureCollection", features: q.get("TYPENAMES") === "ms:BSS_TOTAL_SANS_LABEL" && !Number(q.get("STARTINDEX")) ? FORAGES() : [] });
}

// ── Pages ──────────
async function ouvrir(navig, o) {
  const ctx = await navig.newContext({ viewport: o.taille || { width: 390, height: 844 }, serviceWorkers: "block", hasTouch: o.tactile !== false });
  const page = await ctx.newPage();
  const etat = { brgm: [], ign: [], autres: [], erreurs: [] };
  page.on("pageerror", function (e) { etat.erreurs.push(String(e)); });
  page.on("console", function (m) { if (/Clé manquante|handler failed/.test(m.text())) etat.erreurs.push(m.text()); });
  page.on("request", function (r) {
    const u = r.url();
    if (RE_BRGM.test(u)) etat.brgm.push(u);
    else if (RE_IGN.test(u)) etat.ign.push(u);
    else if (!RE_TUILE.test(u) && /^https?:/.test(u) && u.indexOf(BASE) !== 0) etat.autres.push(u);
  });
  await page.addInitScript(function (ls) {
    for (const k in ls) {
      try { if (localStorage.getItem(k) === null) localStorage.setItem(k, ls[k]); } catch (e) { /* refusé */ }
    }
  }, Object.assign({}, LS, o.ls || {}));
  await page.route(RE_BRGM, function (r) { return repondre(r); });
  await page.route(RE_IGN, function (r) { return repondre(r); });
  await page.route(RE_TUILE, function (r) { return r.fulfill({ status: 200, contentType: "image/png", headers: CORS, body: TUILE }); });
  await page.goto(BASE + "/index.html" + (o.incognito ? "?incognito=1" : ""), { waitUntil: "domcontentloaded" });
  await attendre(page, function () { return !!window.KtaSousSolCoupe && !!document.getElementById("ktaOsmHomeContent"); }, 20000);
  await page.waitForSelector("#splashOverlay", { state: "detached", timeout: 25000 });
  await page.waitForTimeout(500);
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
  return { ctx: ctx, page: page, etat: etat, n: function () { return etat.brgm.length + etat.ign.length; } };
}
async function surPlan(navig, o) {
  const s = await ouvrir(navig, o || {}), p = s.page;
  await p.getByText("Relevé fictif", { exact: false }).first().click();
  await attendre(p, function () { return !!window.map && !!window.PLAN_CONFIG && !!window.PLAN_CONFIG.plan; }, 90000);
  await p.waitForTimeout(2200);
  await caler(p, A, B);
  voisinY = await p.evaluate(function (table) {
    const c = function (x, y) { return { x: x, y: y }; }, r = function (uid, level, l) { return { uid: uid, type: "principal", level: level, points: l }; };
    // Sous A : niveaux 0 et -1. Sous B : niveau 0. En bas : niveau -1.
    window.setRoads([r("rd_cf_1", 0, [c(1000, 200), c(1000, 1900)]), r("rd_cf_2", 0, [c(2550, 200), c(2550, 1900)]),
      r("rd_cf_3", -1, [c(600, 1100), c(1500, 1100)]), r("rd_cf_4", -1, [c(2900, 1700), c(3800, 1700)])]);
    if (window.renderEditor) window.renderEditor();
    window.APP_CONFIG.multiLevel = true;
    window.APP_CONFIG.availableLevels = [1, 0, -1];
    window.PLAN_CONFIG.plan.niveauxProfondeur = table;
    return 1700 - 5.25 * window.APP_CONFIG.scale;
  }, o && "table" in o ? o.table : { "1": -14, "0": -20, "-1": -25.5 });
  await p.evaluate(function () { window.KtaSousSolPlan.ouvrir(); });
  await p.waitForTimeout(300);
  await p.click(PLAN + " [data-g='chercher']");
  await attendre(p, function () { const x = window.KtaSousSolPlan.etat(); return !x.attente && !!x.res; }, 15000);
  await p.waitForTimeout(700);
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
const table = function (page) { return page.evaluate(function () { return JSON.stringify(window.getPlanProfondeurs()); }); };
const POPUP = ".kta-popup-point";
async function fiche(p, nom) {
  await p.evaluate(function () { window.map.closePopup(); });
  await p.waitForTimeout(300);
  const m = p.locator(".kta-soussol-pt[title='" + nom + "']");
  await m.click();
  await p.waitForSelector(POPUP, { timeout: 5000 });
  await p.waitForTimeout(500);
  return texte(p, POPUP);
}
const geste = function (p, nom) { return p.click("[data-soussol-calage='" + nom + "']").then(function () { return p.waitForTimeout(450); }); };
async function saisir(p, mode, v) {
  await p.check(FENETRE + " input[name='kta-calage-mode'][value='" + mode + "']");
  await p.fill(FENETRE + " [name='kta-calage-lu']", v);
  await p.waitForTimeout(120);
}
const valider = function (p, nom) { return p.click(FENETRE + " [data-calage='" + (nom || "valider") + "']").then(function () { return p.waitForTimeout(500); }); };
const grise = function (p) { return p.isDisabled(FENETRE + " [data-calage='valider']"); };
const lignes = function (p) {
  return p.evaluate(function (f) {
    return Array.from(document.querySelectorAll(f + " tbody tr")).map(function (l) { return Array.from(l.children).map(function (c) { return c.textContent; }).join("|"); }).join(" ");
  }, FENETRE);
};
async function capture(page, nom) {
  if (!CAPTURES) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: CAPTURES + "/" + moteur + "-" + nom + ".png" });
}
const MESURE = function (sel) {
  const hors = [], petits = [];
  document.querySelectorAll(sel).forEach(function (racine) {
    racine.querySelectorAll("button, p, li, .kta-soussol-rayons label, .kta-coupe-galeries, .kta-coupe-vue, .kta-soussol-messages > div").forEach(function (e) {
      const r = e.getBoundingClientRect();
      if (!r.width) return;
      const nom = (e.getAttribute("aria-label") || e.textContent).trim().slice(0, 30);
      if (r.left < -0.5 || r.right > window.innerWidth + 0.5) hors.push(nom);
      if (matchMedia("(any-pointer: coarse)").matches && /^(BUTTON|LABEL)$/.test(e.tagName) && (r.height < 31.5 || r.width < 31.5)) petits.push(nom + " " + Math.round(r.width) + "×" + Math.round(r.height));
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

// ── Scénarios ──────────
async function fiches(navig, fermer) {
  console.log("— F : fiche du forage —");
  let s = await surPlan(navig), p = s.page, n = s.n();
  let t = await fiche(p, "Point A");
  verif("dedans : le niveau le plus haut, sa profondeur réglée, réserve sur la position", /tombe dans une galerie du niveau 0, sol réglé à 20 m/.test(t) &&
    /quelques mètres d'erreur/.test(t) && await vu(p, "[data-soussol-calage='caler']"), t);
  await capture(p, "f1-fiche");
  t = await fiche(p, "Point C");
  verif("tout près : la distance est dite, sans affirmer, et le calage reste possible", /à 4 m d'une galerie du niveau -1, sol réglé à 25\.5 m/.test(t) && await vu(p, "[data-soussol-calage='caler']"), t);
  t = await fiche(p, "Point D");
  verif("loin de toute galerie : dit, pas de bouton", /aucune galerie tracée à moins de 10 m/.test(t) && !await vu(p, "[data-soussol-calage]"), t);
  await p.evaluate(function () { window.__copie = ""; window.ktaCopierTexte = function (x) { window.__copie = x; return Promise.resolve(true); }; });
  await fiche(p, "Point A");
  await p.click("[data-soussol-copier]");
  verif("texte copié : rien du plan", !/galerie|réglé|niveau/.test(await p.evaluate(function () { return window.__copie; })) && s.n() === n);
  await p.evaluate(function () { window.APP_CONFIG.multiLevel = false; });
  t = await fiche(p, "Point A");
  verif("plan à un seul niveau : dit, pas de bouton mort", /un seul niveau/.test(t) && !await vu(p, "[data-soussol-calage]"), t);
  await fermer(s);
  s = await surPlan(navig, { table: null }); p = s.page;
  t = await fiche(p, "Point A");
  verif("profondeurs jamais saisies : dit, la saisie est proposée, pas le calage", /profondeur n'est pas saisie/.test(t) && !await vu(p, "[data-soussol-calage='caler']"), t);
  await geste(p, "saisir");
  verif("elle s'ouvre", await vu(p, "#kta-prof-modal"));
  await p.click("#kta-prof-ok");
  await p.waitForTimeout(500);
  t = await texte(p, POPUP);
  verif("validée : la fiche revient et propose le calage", /sol réglé à 25 m/.test(t) && await vu(p, "[data-soussol-calage='caler']"), t);
  await fermer(s);
}

async function saisie(navig, fermer) {
  console.log("— S : saisie, valider, annuler —");
  const s = await surPlan(navig), p = s.page, n = s.n(), avant = await table(p);
  await fiche(p, "Point A");
  await geste(p, "caler");
  let t = await texte(p, FENETRE);
  verif("ouverte : ni toit ni sol choisi, champ vide, bouton grisé", await grise(p) && await p.inputValue(FENETRE + " [name='kta-calage-lu']") === "" &&
    await p.evaluate(function () { return !document.querySelector("[name='kta-calage-mode']:checked"); }));
  verif("profondeur atteinte dite pour ce qu'elle est, coupe et référence citées", /profondeur atteinte par ce forage, 45 m : il a pu traverser/.test(t) && /référence BSSA/.test(t), t);
  verif("deux galeries sous ce point : la plus haute choisie, l'autre au choix", await p.isChecked("[name='kta-calage-niveau'][value='0']") && await p.locator("[name='kta-calage-niveau']").count() === 2);
  await p.fill(FENETRE + " [name='kta-calage-lu']", "35");
  verif("sans toit ni sol : rien à valider", await grise(p) && /\+1\|14 m\|— 0\|20 m\|—/.test(await lignes(p)), await lignes(p));
  await saisir(p, "toit", "35");
  t = await texte(p, FENETRE);
  verif("toit à 35 m : sol à 37 m, tous les niveaux dans l'aperçu", /Toit à 35 m \+ galerie de 2 m = sol à 37 m/.test(t) && await lignes(p) === "+1|14 m|31 m 0|20 m|37 m -1|25.5 m|42.5 m" &&
    /descendent de 17 m/.test(t) && /devient le point/.test(t), [await lignes(p), t]);
  await capture(p, "s1-saisie");
  await p.evaluate(function () { document.querySelector("#kta-soussol-calage [data-calage='valider']").scrollIntoView(); });
  await capture(p, "s1-saisie-bas");
  verif("rien n'a changé avant de valider", await table(p) === avant && await p.evaluate(function () { return !window.getPlanPointSol(); }));
  await saisir(p, "sol", "50");
  verif("plus profond que le forage : signalé, pas refusé", /plus profond que ce forage \(45 m/.test(await texte(p, FENETRE)) && !await grise(p));
  await saisir(p, "sol", "3");
  verif("une galerie sortirait du sol : refusé", /sortirait du sol/.test(await texte(p, FENETRE)) && await grise(p));
  await saisir(p, "sol", "abc");
  verif("valeur illisible : dit", /illisible/.test(await texte(p, FENETRE)) && await grise(p));
  await p.check("[name='kta-calage-niveau'][value='-1']");
  await saisir(p, "sol", "35,5");
  verif("autre galerie choisie : c'est elle qui vient à 35,5 m", await lignes(p) === "+1|14 m|24 m 0|20 m|30 m -1|25.5 m|35.5 m", await lignes(p));
  await p.keyboard.press("Escape");
  await p.waitForTimeout(450);
  verif("fermée sans valider : rien n'a changé, la fiche revient", await table(p) === avant && !await vu(p, FENETRE) && await vu(p, POPUP));
  await geste(p, "caler");
  await saisir(p, "toit", "35");
  await valider(p);
  t = await texte(p, POPUP);
  verif("validé : profondeurs et point posés, la fiche le dit", await table(p) === JSON.stringify({ "0": -37, "1": -31, "-1": -42.5 }) && /calées sur ce forage/.test(t) && /Toit du vide lu à 35 m/.test(t) &&
    await p.evaluate(function () { const x = window.getPlanPointSol(); return Math.abs(x.fx - 0.25) < 0.002 && Math.abs(x.fy - 1100 / 2251) < 0.002; }), [await table(p), t]);
  verif("hauteurs et écarts inchangés", await p.evaluate(function () { return window.getNiveauVertical(0).ecartM === 4 && window.getNiveauVertical(-1).ecartM === 3.5 && window.getNiveauVertical(0).hauteurM === 2; }));
  await capture(p, "s2-calee");
  await geste(p, "caler");
  verif("rouverte : ma lecture est là, le réglage dit déjà la même chose", await p.inputValue(FENETRE + " [name='kta-calage-lu']") === "35" && /déjà la même chose/.test(await texte(p, FENETRE)));
  await p.click(FENETRE + " .kta-panneau-close");
  await p.waitForTimeout(450);
  // La coupe du terrain lit les nouvelles profondeurs et le nouveau point, sans autre geste.
  await p.evaluate(function () { window.map.closePopup(); document.querySelector("#kta-soussol-plan [data-g='coupe']").click(); });
  await p.waitForTimeout(300);
  verif("coupe du terrain : le point du forage sert, aucune requête de tout ce parcours", await vu(p, ".kta-coupe-repere") && s.n() === n, s.n() - n);
  await p.evaluate(function () { window.KtaSousSolCoupe.arreter(); window.KtaSousSolPlan.fermer(); window.KtaSousSolPlan.ouvrir(); });
  await p.waitForTimeout(500);
  await fiche(p, "Point A");
  await geste(p, "annuler");
  t = await texte(p, POPUP);
  verif("annulé : profondeurs d'avant, point d'avant, bouton parti, lecture gardée", await table(p) === avant && await p.evaluate(function () { return !window.getPlanPointSol(); }) &&
    !await vu(p, "[data-soussol-calage='annuler']") && /ne sert pas au réglage/.test(t), [await table(p), t]);
  await geste(p, "caler");
  await valider(p);
  await p.evaluate(function () { window.setPlanProfondeurs(null, { "0": -22, "-1": -27 }); });
  t = await fiche(p, "Point A");
  verif("réglage refait à la main ensuite : il gagne, l'annuler n'est plus proposé", !/calées sur/.test(t) && !await vu(p, "[data-soussol-calage='annuler']") && /réglé à 22 m/.test(t), t);
  await geste(p, "caler");
  await p.evaluate(function () { window.KtaSousSolPlan.fermer(); });
  await p.waitForTimeout(400);
  verif("outil fermé fenêtre ouverte : elle part, la fiche ne revient pas", !await vu(p, FENETRE) && !await vu(p, POPUP));
  await fermer(s);
}

async function desaccord(navig, fermer) {
  console.log("— D : deux forages en désaccord —");
  const s = await surPlan(navig), p = s.page;
  await fiche(p, "Point A");
  await geste(p, "caler");
  await saisir(p, "toit", "35");
  await valider(p);
  const surA = await table(p), point = await p.evaluate(function () { return JSON.stringify(window.getPlanPointSol()); });
  await fiche(p, "Point B");
  await geste(p, "caler");
  verif("sans coupe signalée : dit", /ne signale pas de coupe/.test(await texte(p, FENETRE)));
  await saisir(p, "sol", "33");
  const t = await texte(p, FENETRE);
  verif("l'écart avec l'autre est dit, le choix est donné, pas de moyenne", /Point A n'est pas d'accord : il met la galerie 4 m plus bas\. Toit du vide lu à 35 m/.test(t) && /Garder Point A/.test(t) &&
    /Utiliser ce forage/.test(t) && /0\|37 m\|33 m/.test(await lignes(p)) && /l'endroit du forage le remplace/.test(t), t);
  await capture(p, "d1-desaccord");
  await p.evaluate(function () { document.querySelector("#kta-soussol-calage [data-calage='valider']").scrollIntoView(); });
  await capture(p, "d1-desaccord-bas");
  await valider(p, "garder");
  verif("garder le premier : rien ne bouge, la lecture du second est notée", await table(p) === surA && await p.evaluate(function () { return JSON.stringify(window.getPlanPointSol()); }) === point &&
    /ne sert pas au réglage actuel\. Sol du vide lu à 33 m/.test(await texte(p, POPUP)), await texte(p, POPUP));
  await geste(p, "caler");
  await valider(p);
  verif("utiliser le second : c'est lui qui sert", JSON.parse(await table(p))["0"] === -33 && /calées sur ce forage/.test(await texte(p, POPUP)), await table(p));
  await fiche(p, "Point A");
  await geste(p, "caler");
  verif("depuis le premier : l'écart se lit dans l'autre sens", /Point B n'est pas d'accord : il met la galerie 4 m plus haut/.test(await texte(p, FENETRE)), await texte(p, FENETRE));
  await p.keyboard.press("Escape");
  await fiche(p, "Point B");
  await geste(p, "annuler");
  verif("annuler le second rend le premier", await table(p) === surA && /calées sur ce forage/.test(await fiche(p, "Point A")), await table(p));
  await fermer(s);
}

async function ecrans(navig, fermer) {
  for (const t of [["390px", 390, 844, "dark"], ["390px", 390, 844, "light"], ["320px", 320, 640, "dark"], ["320px", 320, 640, "light"], ["paysage", 844, 390, "dark"],
    ["pc", 1366, 768, "dark"], ["pc", 1366, 768, "light"]]) {
    const nom = t[0] + "-" + (t[3] === "light" ? "clair" : "sombre");
    console.log("— T : " + nom + " —");
    const s = await surPlan(navig, { taille: { width: t[1], height: t[2] }, tactile: t[0] !== "pc", ls: { "myktamap_theme_v1": t[3] } }), p = s.page;
    await p.evaluate(function () { window.noterForageLu(null, { id: "BSSB", nom: "Point B", niveau: 0, lu: 33, toit: false }); });
    await fiche(p, "Point A");
    await capture(p, nom + "-1fiche");
    const m = await p.evaluate(MESURE, POPUP), c = await p.evaluate(CONTRASTE, POPUP + " *");
    verif("fiche : entière, touchable, lisible", !m.hors.length && !m.petits.length && !c.length, { m: m, c: c });
    await geste(p, "caler");
    await saisir(p, "toit", "35");
    await capture(p, nom + "-2fenetre");
    const m2 = await p.evaluate(MESURE, FENETRE), c2 = await p.evaluate(CONTRASTE, FENETRE + " *");
    const g = await p.evaluate(function (f) {
      const b = document.querySelector(f + " .kta-readme-modal-boite"), k = b.querySelector(".kta-readme-modal-corps"), r = b.getBoundingClientRect(), x = b.querySelector(".kta-panneau-close").getBoundingClientRect();
      return { croix: [r.right - x.right, x.top - r.top], boite: [r.left, r.right, r.top, r.bottom], ecran: [window.innerWidth, window.innerHeight], deborde: k.scrollWidth - k.clientWidth };
    }, FENETRE);
    verif("fenêtre : entière, touchable, lisible, croix en haut à droite, rien ne déborde", !m2.hors.length && !m2.petits.length && !c2.length && g.croix[0] < 24 && g.croix[1] < 24 && g.deborde <= 0 &&
      g.boite[0] >= 0 && g.boite[1] <= g.ecran[0] && g.boite[2] >= 0 && g.boite[3] <= g.ecran[1] + 0.5, { m: m2, c: c2, g: g });
    await p.locator(FENETRE + " [data-calage='valider']").scrollIntoViewIfNeeded();
    await capture(p, nom + "-3bas");
    await valider(p);
    verif("« Valider » s'atteint et agit", JSON.parse(await table(p))["0"] === -37);
    await fermer(s);
  }
}

async function jouer(navig) {
  const erreurs = [];
  const fermer = async function (s) { erreurs.push.apply(erreurs, s.etat.erreurs.concat(s.etat.autres)); await s.ctx.close(); };
  for (const partie of [fiches, saisie, desaccord, ecrans]) {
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
    console.log(problemes.length ? "\n❌ " + problemes.length + " problème(s)" : "\n✅ calage sur un forage");
    process.exit(problemes.length ? 1 : 0);
  }
})();
