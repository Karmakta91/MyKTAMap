#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-structures-recoupe.js — checkup (Playwright) : sur la carte 2D d'un niveau affiché, les structures d'un
// niveau entremêlé non affiché (sa tranche recoupe la nôtre, dans les deux sens comme la 3D) sont dessinées en grisé,
// sous chaque moteur de KTA_MOTEURS (Chromium et WebKit)
// =====================================================================
// Relevé fictif, multi-niveau forcé en mémoire, sols et hauteurs posés pour le plan : −1 (sol −40, 3 m), 0 (sol −30,
// 4 m), +1 (sol −28, 3 m : entremêlé avec le 0 sur 2 m), +2 (sol −15). Structures FICTIVES : pilier et front du 0
// (session), pilier 2e masse du 0 (calque factice servi par une URL blob:), un pilier du −1, du +1 et du +2.
// Au +1 seul : les trois du 0 en grisé (couleurs de la charte, sous tout le canvas, non interactives : ni fiche ni
// sommets), rien du −1 ni du +2 ; filtre Structures, calque masqué, structure déplacée, sols changés et thème clair
// suivis ; absentes de l'export image (PNG / PDF) et d'aucun registre. Au 0 seul : le pilier du +1, qui descend
// dans sa tranche, grisé (sans fiche, sommets, export ; filtre suivi), rien du +2. Les deux affichés : aucun grisé.
// Usage : SMOKE_PORT=8190 node scripts/smoke/checkup-structures-recoupe.js · code : js/structures.js >
// ktaRendreStructuresRecoupe, js/galerieEmprise.js > niveauxQuiRecoupent · doc : docs/architecture/rendering-leaflet.md
// =====================================================================
"use strict";

const lancerNavigateur = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};

const problemes = [];
let moteurCourant = "";
function pb(msg) { problemes.push("[" + moteurCourant + "] " + msg); console.log("  ❌ " + msg); }
function ok(msg) { console.log("  ✅ " + msg); }
function verifier(c, msg, detail) {
  if (c) ok(msg); else pb(msg + (detail !== undefined ? " — " + JSON.stringify(detail) : ""));
}

// [uid, type, niveau, forme (px relatifs à l'origine), source]
const OBJETS = [
  ["st_ckrec_a", "pilier-1", 0, [0, 0, 60, 60], "session"],
  ["st_ckrec_b", "front-1", 0, [100, 0, 100, 120], "session"],
  ["st_ckrec_e", "pilier-2", 0, [150, 0, 210, 60], "calque"],
  ["st_ckrec_c", "pilier-1", 2, [250, 0, 310, 60], "session"],
  ["st_ckrec_d", "pilier-1", -1, [350, 0, 410, 60], "session"],
  ["st_ckrec_f", "pilier-1", 1, [450, 0, 510, 60], "session"]
];
const SOLS = { "-1": -40, "0": -30, "1": -28, "2": -15 };
const HAUTEURS = { "-1": 3, "0": 4, "1": 3, "2": 2 };

function forme(o, f, type) {
  if (type === "front-1") return [{ x: o.x + f[0], y: o.y + f[1] }, { x: o.x + f[2], y: o.y + f[3] }];
  return [{ x: o.x + f[0], y: o.y + f[1] }, { x: o.x + f[2], y: o.y + f[1] }, { x: o.x + f[2], y: o.y + f[3] },
    { x: o.x + f[0], y: o.y + f[3] }];
}
function centre(o, f) { return { x: o.x + (f[0] + f[2]) / 2, y: o.y + (f[1] + f[3]) / 2 }; }

// État de la carte : couches grisées (boîte en px plan, style), place dans la liste du renderer, pixel au centre
// de chaque objet.
function lire(page, o) {
  return page.evaluate(function (a) {
    const m = window.map, r = m._renderer, H = window.APP_CONFIG.imageHeight;
    const liste = [];
    for (let n = r._drawFirst; n; n = n.next) liste.push(n.layer);
    const couches = window.ktaCouchesStructuresRecoupe();
    const boites = couches.map(function (l) {
      const flat = [].concat.apply([], [].concat(l.getLatLngs()));
      const xs = flat.map(function (q) { return q.lng; }), ys = flat.map(function (q) { return H - q.lat; });
      return { x0: Math.min.apply(null, xs), x1: Math.max.apply(null, xs), y0: Math.min.apply(null, ys),
        y1: Math.max.apply(null, ys), interactive: l.options.interactive, fill: l.options.fillColor,
        color: l.options.color, type: l.options.ktaStructType || null, idx: liste.indexOf(l) };
    });
    const premierAutre = liste.findIndex(function (l) {
      return couches.indexOf(l) < 0 && l.options && l.options.ktaStructType;
    });
    const ctx = r._container.getContext("2d"), dpr = window.devicePixelRatio || 1;
    const px = {};
    a.OB.forEach(function (ob) {
      const f = ob[3], c = { x: a.o.x + (f[0] + f[2]) / 2, y: a.o.y + (f[1] + f[3]) / 2 };
      const p = m.latLngToLayerPoint(window.convertCoord(c.x, c.y)).subtract(r._bounds.min);
      const d = ctx.getImageData(Math.round(p.x * dpr), Math.round(p.y * dpr), 1, 1).data;
      px[ob[0]] = [d[0], d[1], d[2], d[3]];
    });
    const cs = getComputedStyle(document.documentElement);
    return { n: couches.length, boites: boites, premierAutre: premierAutre, px: px,
      plein: cs.getPropertyValue("--kta-texte-3").trim(), bord: cs.getPropertyValue("--kta-fond").trim() };
  }, { o: o, OB: OBJETS });
}

// Couche grisée qui couvre la boîte d'un objet (à 1 px près).
function couvre(etat, o, ob) {
  const f = ob[3];
  return etat.boites.some(function (b) {
    return Math.abs(b.x0 - (o.x + f[0])) < 1 && Math.abs(b.x1 - (o.x + f[2])) < 1 &&
      Math.abs(b.y0 - (o.y + f[1])) < 1 && Math.abs(b.y1 - (o.y + f[3])) < 1;
  });
}
function uidsGrises(etat, o) {
  return OBJETS.filter(function (ob) { return couvre(etat, o, ob); }).map(function (ob) { return ob[0]; }).sort();
}
function hex(h) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(h).trim());
  return m ? [0, 2, 4].map(function (i) { return parseInt(m[1].substr(i, 2), 16); }) : null;
}
function dist(a, b) { return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]); }

async function afficher(page, niveaux, actif) {
  await page.evaluate(function (a) {
    window.APP_CONFIG.visibleLevels = a.n.slice();
    window.APP_CONFIG.activeLevel = a.actif;
    window.appliquerFiltreNiveau();
  }, { n: niveaux, actif: actif });
  await page.waitForTimeout(250);
}

async function suite(nav) {
  const ctx = await nav.newContext({ viewport: { width: 1200, height: 850 } });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on("pageerror", function (e) { erreurs.push(String(e && e.message)); });
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { if (localStorage.getItem(k) === null) localStorage.setItem(k, ls[k]); } catch (e) {} }
  }, LS_PREGATES);
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await attendre(page, function () {
    return !!window.PlanRegistry && typeof window.chargerPlanDuRegistre === "function" &&
      window.PlanRegistry.getAll().length > 0;
  }, 30000);
  await page.waitForTimeout(1500);
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
  await page.evaluate(function () {
    const tous = window.PlanRegistry.getAll();
    const p = tous.find(function (x) { return /fictif/i.test(x.name || ""); }) || tous[0];
    window.__pret = false;
    Promise.resolve(window.chargerPlanDuRegistre(p.id)).then(function () { window.__pret = true; });
  });
  await attendre(page, function () {
    return window.__pret && !!window.map && !!window.PLAN_CONFIG && !!window.KtaGalerie &&
      typeof window.ktaRendreStructuresRecoupe === "function";
  }, 60000);
  await page.waitForTimeout(1500);

  const o = await page.evaluate(function (a) {
    const m = document.getElementById("kta-session-modal");
    if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
    const C = window.APP_CONFIG, W = C.imageWidth, H = C.imageHeight;
    C.multiLevel = true;          // en mémoire seulement
    C.availableLevels = [-1, 0, 1, 2];
    const pid = window._currentLoadedPlanId;
    window.setPlanProfondeurs(pid, a.sols);
    window.setPlanHauteursNiveaux(pid, a.hauteurs);
    const o = { x: Math.max(10, Math.round(W / 2) - 255), y: Math.max(10, Math.round(H / 2) - 60) };
    window.map.setView(window.convertCoord(o.x + 255, o.y + 60), window.map.getMaxZoom() - 1, { animate: false });
    return o;
  }, { sols: SOLS, hauteurs: HAUTEURS });

  const session = [], calque = [];
  OBJETS.forEach(function (ob) {
    const s = { uid: ob[0], type: ob[1], level: ob[2], points: forme(o, ob[3], ob[1]) };
    (ob[4] === "calque" ? calque : session).push(s);
  });
  await page.evaluate(function (c) {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ data: [], structures: c })], { type: "application/json" }));
    const g = window.L.layerGroup().addTo(window.map);
    window.dataLayerGroups = window.dataLayerGroups || {};
    window.dataLayerGroups["ck-rec"] = g;
    window.PLAN_CONFIG.dataLayers = (window.PLAN_CONFIG.dataLayers || []).concat([{ id: "ck-rec", file: url, label: "ck" }]);
    window.ajouterPointsDepuisJSON(url, g);
  }, calque);
  await attendre(page, function () {
    return (window._ktaDataStructurePolygons || []).some(function (e) { return e.uid === "st_ckrec_e"; });
  }, 10000);
  await page.evaluate(function (s) { window.setStructures(s); }, session);
  await page.waitForTimeout(300);

  // ── 1. Règle commune (vue 3D et carte) ──
  const regle = await page.evaluate(function () {
    const G = window.KtaGalerie;
    return { au1: G.niveauxQuiRecoupent(1, [-1, 0, 1, 2]), au0: G.niveauxQuiRecoupent(0, [-1, 0, 1, 2]) };
  });
  verifier(regle.au1.length === 1 && regle.au1[0].niveau === 0 && regle.au1[0].dessus === false &&
    Math.abs(regle.au1[0].y1 - 2) < 1e-6 && regle.au0.length === 1 && regle.au0[0].niveau === 1 &&
    regle.au0[0].dessus === true,
  "règle : le 0 recoupe le +1 sur 2 m (dessous) ; vu du 0, le +1 le recoupe (dessus) ; −1 et +2 jamais", regle);

  // ── 2. Tous les niveaux affichés : rien de grisé ──
  await afficher(page, [-1, 0, 1, 2], 1);
  let e = await lire(page, o);
  verifier(e.n === 0, "tous les niveaux affichés : aucune structure grisée", e.n);

  // ── 3. Le +1 seul : les trois structures du 0 en grisé ──
  const avant = await page.evaluate(function () {
    return { s: window.getStructures().length, c: window.getAllEmbeddedStructures().length,
      reg: window._ktaDataStructurePolygons.length };
  });
  await afficher(page, [1], 1);
  e = await lire(page, o);
  const g1 = uidsGrises(e, o);
  verifier(JSON.stringify(g1) === JSON.stringify(["st_ckrec_a", "st_ckrec_b", "st_ckrec_e"]) && e.n === 3,
    "au +1 seul : pilier, front (session) et pilier 2e masse (calque) du 0 grisés ; rien du −1 ni du +2", { g: g1, n: e.n });
  const plein = hex(e.plein), bord = hex(e.bord);
  verifier(!!plein && !!bord && e.boites.every(function (b) {
    return b.interactive === false && b.type === null &&
      (b.fill ? b.fill === e.plein && b.color === e.bord : b.color === e.plein);
  }), "grisé : couleurs de la charte (--kta-texte-3, bord --kta-fond), non interactif, hors règle des murs",
  { plein: e.plein, bord: e.bord, boites: e.boites });
  verifier(e.premierAutre >= 0 && e.boites.every(function (b) { return b.idx >= 0 && b.idx < e.premierAutre; }),
    "grisé sous toutes les structures du niveau affiché (début de la liste du canvas)",
    { premier: e.premierAutre, idx: e.boites.map(function (b) { return b.idx; }) });
  const pa = e.px.st_ckrec_a, pf = e.px.st_ckrec_f;
  verifier(pa[3] > 0 && dist(pa, plein) < 40, "pixel du pilier du 0 : le gris de la charte, pas sa couleur de type", pa);
  verifier(pf[3] > 0 && dist(pf, plein) > 120, "pixel du pilier du +1 : sa couleur de type", pf);
  const apres = await page.evaluate(function () {
    const couches = window.ktaCouchesStructuresRecoupe();
    return { s: window.getStructures().length, c: window.getAllEmbeddedStructures().length,
      reg: window._ktaDataStructurePolygons.length,
      dansRegistre: window._ktaDataStructurePolygons.some(function (x) { return couches.indexOf(x.polygon) >= 0; }),
      ajustables: window.ktaFormesAjustables.structures.objets().map(function (s) { return s.uid; }),
      exporte: window.passeFiltreNiveau({ level: 0 }) };
  });
  verifier(JSON.stringify(avant) === JSON.stringify({ s: apres.s, c: apres.c, reg: apres.reg }) && !apres.dansRegistre,
    "aucun registre ne compte les grisées (session, calques, registre du filtre)", { avant: avant, apres: apres });
  verifier(apres.ajustables.indexOf("st_ckrec_a") < 0 && apres.ajustables.indexOf("st_ckrec_f") >= 0,
    "sommets : seule la structure du +1 est ajustable", apres.ajustables);
  verifier(apres.exporte === false, "filtre des exports : le niveau 0 n'est pas exporté au +1 seul", apres.exporte);

  // Clic souris sur le pilier grisé : aucune fiche ; sur celui du +1 : sa fiche.
  const ecran = await page.evaluate(function (a) {
    const pt = function (c) {
      const p = window.map.latLngToContainerPoint(window.convertCoord(c.x, c.y));
      const r = window.map.getContainer().getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    };
    return { a: pt(a.a), f: pt(a.f) };
  }, { a: centre(o, OBJETS[0][3]), f: centre(o, OBJETS[5][3]) });
  await page.mouse.click(ecran.a.x, ecran.a.y);
  await page.waitForTimeout(400);
  const ficheA = await page.evaluate(function () { return document.querySelectorAll(".leaflet-popup").length; });
  await page.mouse.click(ecran.f.x, ecran.f.y);
  await page.waitForTimeout(400);
  const ficheF = await page.evaluate(function () {
    const n = document.querySelectorAll(".leaflet-popup").length;
    window.map.closePopup();
    return n;
  });
  verifier(ficheA === 0 && ficheF > 0, "clic : aucune fiche sur la grisée, la fiche de la structure du +1 s'ouvre",
    { grisee: ficheA, niveauAffiche: ficheF });

  // ── 4. Export image (PNG / PDF) : le +1 seul (niveaux de la modale pré-cochés sur les affichés), sans grisées ──
  const exp = await page.evaluate(async function (a) {
    const cv = await window.MyKTAMapExporterGenererCanvas({ ann: { points: false, roads: false, zones: false,
      structures: true, levels: new Set(window.APP_CONFIG.visibleLevels) }, scale: 1, bg: "white",
    includeImgLayers: false, dataLayers: { "ck-rec": true } });
    const c2 = cv.getContext("2d"), sx = cv.width / window.PLAN_CONFIG.plan.imageWidth;
    const lirePx = function (c) {
      const d = c2.getImageData(Math.round(c.x * sx), Math.round(c.y * sx), 1, 1).data;
      return [d[0], d[1], d[2]];
    };
    return { a: lirePx(a.a), e: lirePx(a.e), f: lirePx(a.f) };
  }, { a: centre(o, OBJETS[0][3]), e: centre(o, OBJETS[2][3]), f: centre(o, OBJETS[5][3]) });
  verifier(dist(exp.a, [255, 255, 255]) < 10 && dist(exp.e, [255, 255, 255]) < 10 && dist(exp.f, [255, 255, 255]) > 60,
    "export image : pilier du +1 peint, aucune structure du 0 (session ni calque)", exp);

  // Export rapide (telechargerPlan, comme à l'écran) : canvas saisi avant l'encodage, aucun fichier écrit.
  const rap = await page.evaluate(async function (a) {
    const orig = HTMLCanvasElement.prototype.toBlob, clic = HTMLAnchorElement.prototype.click;
    let saisi = null;
    HTMLCanvasElement.prototype.toBlob = function (cb) { saisi = this; cb(new Blob(["x"])); };
    HTMLAnchorElement.prototype.click = function () {};
    try { await window.telechargerPlan(); } finally {
      HTMLCanvasElement.prototype.toBlob = orig;
      HTMLAnchorElement.prototype.click = clic;
    }
    if (!saisi) return null;
    const c2 = saisi.getContext("2d"), sx = saisi.width / window.PLAN_CONFIG.plan.imageWidth;
    const lirePx = function (c) {
      const d = c2.getImageData(Math.round(c.x * sx), Math.round(c.y * sx), 1, 1).data;
      return [d[0], d[1], d[2]];
    };
    return { a: lirePx(a.a), e: lirePx(a.e), f: lirePx(a.f) };
  }, { a: centre(o, OBJETS[0][3]), e: centre(o, OBJETS[2][3]), f: centre(o, OBJETS[5][3]) });
  // Fond = l'image du plan (unie) : le pixel des objets du 0 est celui d'un point vide du plan, pas un gris.
  verifier(!!rap && dist(rap.a, rap.e) < 10 && dist(rap.f, rap.a) > 60 && dist(rap.a, plein) > 40,
    "export rapide : pilier du +1 peint, ni gris ni structure du 0 à leur place", rap);

  // ── 5. Filtre Structures (types) ──
  await page.evaluate(function () {
    window._ktaRuntimeFilters = { tags: null, roadTypes: null, zoneTypes: null,
      structTypes: new Set(["pilier-1", "front-1"]) };
    window.appliquerFiltreRuntime();
  });
  await page.waitForTimeout(250);
  e = await lire(page, o);
  verifier(JSON.stringify(uidsGrises(e, o)) === JSON.stringify(["st_ckrec_a", "st_ckrec_b"]),
    "filtre Structures sans « pilier 2e masse » : sa grisée part, les deux autres restent", uidsGrises(e, o));
  await page.evaluate(function () {
    window._ktaRuntimeFilters.structTypes = new Set([]);
    window.appliquerFiltreRuntime();
  });
  await page.waitForTimeout(250);
  e = await lire(page, o);
  verifier(e.n === 0, "filtre Structures vide : aucune grisée", e.n);
  await page.evaluate(function () {
    window._ktaRuntimeFilters.structTypes = null;
    window.appliquerFiltreRuntime();
  });
  await page.waitForTimeout(250);

  // ── 6. Calque masqué puis réaffiché ──
  await page.evaluate(function () { window.map.removeLayer(window.dataLayerGroups["ck-rec"]); });
  await page.waitForTimeout(250);
  e = await lire(page, o);
  const sansCalque = uidsGrises(e, o);
  await page.evaluate(function () { window.map.addLayer(window.dataLayerGroups["ck-rec"]); });
  await page.waitForTimeout(250);
  e = await lire(page, o);
  verifier(JSON.stringify(sansCalque) === JSON.stringify(["st_ckrec_a", "st_ckrec_b"]) && e.n === 3,
    "calque masqué : sa grisée part ; réaffiché : elle revient", { sans: sansCalque, n: e.n });

  // ── 7. Structure du 0 déplacée (édition) ──
  await page.evaluate(function () {
    const l = window.getStructures().map(function (s) {
      if (s.uid !== "st_ckrec_a") return s;
      return Object.assign({}, s, { points: s.points.map(function (p) { return { x: p.x, y: p.y + 20 }; }) });
    });
    window.setStructures(l);
  });
  await page.waitForTimeout(250);
  e = await lire(page, o);
  const deplace = e.boites.some(function (b) { return Math.abs(b.y0 - (o.y + 20)) < 1 && Math.abs(b.x0 - o.x) < 1; });
  verifier(deplace && e.n === 3, "pilier du 0 déplacé : la grisée suit", e.boites);
  await page.evaluate(function (s) { window.setStructures(s); }, session);
  await page.waitForTimeout(250);

  // ── 8. Sols changés : le +1 ne recoupe plus le 0 ──
  await page.evaluate(function (a) {
    window.setPlanProfondeurs(window._currentLoadedPlanId, Object.assign({}, a, { "1": -20 }));
  }, SOLS);
  await page.waitForTimeout(250);
  const loin = (await lire(page, o)).n;
  await page.evaluate(function (a) { window.setPlanProfondeurs(window._currentLoadedPlanId, a); }, SOLS);
  await page.waitForTimeout(250);
  e = await lire(page, o);
  verifier(loin === 0 && e.n === 3, "sol du +1 remonté (plus entremêlé) : aucune grisée ; remis : elles reviennent",
    { loin: loin, remis: e.n });

  // ── 9. Thème clair : couleurs de la charte du thème ──
  const sombre = e.plein;
  await page.evaluate(function () {
    document.documentElement.classList.add("kta-theme-light");
    document.body.classList.add("kta-theme-light");
    window.ktaRendreStructuresRecoupe();
  });
  e = await lire(page, o);
  verifier(e.plein !== sombre && e.n === 3 && e.boites.every(function (b) {
    return b.fill === e.plein || b.color === e.plein;
  }), "thème clair : le gris suit le jeton du thème", { sombre: sombre, clair: e.plein });
  await page.evaluate(function () {
    document.documentElement.classList.remove("kta-theme-light");
    document.body.classList.remove("kta-theme-light");
    window.ktaRendreStructuresRecoupe();
  });

  // ── 10. Le 0 (le dessous) seul : l'autre sens, le pilier du +1 qui descend dans sa tranche, grisé ──
  await afficher(page, [0], 0);
  e = await lire(page, o);
  const g0 = uidsGrises(e, o);
  verifier(JSON.stringify(g0) === JSON.stringify(["st_ckrec_f"]) && e.n === 1 && e.px.st_ckrec_f[3] > 0 &&
    dist(e.px.st_ckrec_f, plein) < 40 && e.px.st_ckrec_a[3] > 0 && dist(e.px.st_ckrec_a, plein) > 120 &&
    e.boites.every(function (b) { return b.interactive === false && b.type === null && b.idx < e.premierAutre; }),
  "au 0 seul : le pilier du +1 entremêlé (il descend) grisé, sous le canvas, non interactif ; rien du +2 (au-dessus " +
    "sans recouvrement) ni du −1 ; le pilier du 0 à sa couleur", { g: g0, a: e.px.st_ckrec_a, f: e.px.st_ckrec_f });
  const ecran0 = await page.evaluate(function (c) {
    const p = window.map.latLngToContainerPoint(window.convertCoord(c.x, c.y));
    const r = window.map.getContainer().getBoundingClientRect();
    return { x: r.left + p.x, y: r.top + p.y };
  }, centre(o, OBJETS[5][3]));
  await page.mouse.click(ecran0.x, ecran0.y);
  await page.waitForTimeout(400);
  const bas = await page.evaluate(async function (a) {
    const fiche = document.querySelectorAll(".leaflet-popup").length;
    window.map.closePopup();
    const cv = await window.MyKTAMapExporterGenererCanvas({ ann: { points: false, roads: false, zones: false,
      structures: true, levels: new Set(window.APP_CONFIG.visibleLevels) }, scale: 1, bg: "white",
    includeImgLayers: false, dataLayers: { "ck-rec": true } });
    const c2 = cv.getContext("2d"), sx = cv.width / window.PLAN_CONFIG.plan.imageWidth;
    const lirePx = function (c) {
      const d = c2.getImageData(Math.round(c.x * sx), Math.round(c.y * sx), 1, 1).data;
      return [d[0], d[1], d[2]];
    };
    return { fiche: fiche, f: lirePx(a.f), a: lirePx(a.a),
      ajustables: window.ktaFormesAjustables.structures.objets().map(function (s) { return s.uid; }) };
  }, { a: centre(o, OBJETS[0][3]), f: centre(o, OBJETS[5][3]) });
  verifier(bas.fiche === 0 && bas.ajustables.indexOf("st_ckrec_f") < 0 && dist(bas.f, [255, 255, 255]) < 10 &&
    dist(bas.a, [255, 255, 255]) > 60,
  "au 0 seul : aucune fiche ni sommets sur la grisée du +1, absente de l'export image (le pilier du 0 y est)", bas);
  await page.evaluate(function () {
    window._ktaRuntimeFilters = { tags: null, roadTypes: null, zoneTypes: null, structTypes: new Set(["front-1"]) };
    window.appliquerFiltreRuntime();
  });
  await page.waitForTimeout(250);
  const filtre0 = (await lire(page, o)).n;
  await page.evaluate(function () { window._ktaRuntimeFilters.structTypes = null; window.appliquerFiltreRuntime(); });
  await page.waitForTimeout(250);
  verifier(filtre0 === 0, "au 0 seul : filtre Structures sans pilier, la grisée du +1 part", filtre0);

  // ── 11. Le 0 et le +1 affichés : rien de grisé (chacun à ses couleurs) ──
  await afficher(page, [0, 1], 1);
  e = await lire(page, o);
  verifier(e.n === 0, "le 0 et le +1 affichés : aucune grisée (chacun dessiné à ses couleurs)", e.n);

  verifier(erreurs.length === 0, "aucune erreur de page", erreurs.slice(0, 4));
  await ctx.close();
}

(async function main() {
  const liste = lancerNavigateur.moteurs();
  try {
    for (const nom of liste) {
      moteurCourant = nom;
      console.log("\n══ Moteur : " + nom + " ══");
      const nav = await lancerNavigateur.lancerMoteur(nom);
      if (!nav) { pb("moteur absent : rien n'a été vérifié"); continue; }
      try { await suite(nav); }
      catch (err) { pb("exception du harnais : " + (err && err.message)); }
      finally { await nav.close(); }
    }
  } finally {
    server.close();
  }
  console.log("");
  if (problemes.length) {
    console.log("❌ CHECKUP ROUGE — " + problemes.length + " problème(s)");
    problemes.forEach(function (p) { console.log("   · " + p); });
    process.exit(1);
  }
  console.log("🎉 CHECKUP VERT — structures d'un niveau entremêlé grisées dans les deux sens, non éditables, hors exports.");
  process.exit(0);
})();
