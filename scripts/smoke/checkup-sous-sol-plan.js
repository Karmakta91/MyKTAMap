#!/usr/bin/env node
/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */
/* eslint-disable no-console */
// checkup-sous-sol-plan.js — checkup de release de l'outil « Sous-sol » sur la carte du plan (js/sousSolPlan.js), sous
// Chromium et WebKit. Relevé fictif calé EN MÉMOIRE en pleine mer ; réponses du BRGM et de l'IGN FABRIQUÉES ici
// (page.route) : aucune requête ne sort. 🩸 Service worker bloqué, sinon page.route ne voit pas la page.
// P1 outil réservé, Mode Développeur éteint : pas d'entrée, rien ne s'ouvre · P2 plan non calé : dit, zéro requête · P3 ouvrir n'envoie
//   rien et le dit ; case décochée = zéro requête ; la requête partie est élargie, sur la grille, sans aucun bord du plan · P4 points au bon
//   endroit, compteurs, crédit, avertissement, calque décoché · P5 fiche sans requête, altitude du BRGM ou
//   de l'IGN au toucher, arrondie, annoncée avant · P6 un
//   outil armé, un POI ou une zone du plan touchés gardent leur geste · P7 plan orienté · P8 fond de carte : les deux
//   crédits, l'un survit à l'autre · P9 rien dans la session ni les groupes du plan ; plan quitté = oublié · P10 zone
//   gardée relue hors ligne, hors ligne sans zone, zone dans la liste de l'accueil · P11 calage modifié · P12 case
//   décochée, incognito, outil réservé et Mode Développeur coupé en route, panne ·
//   P13 résumé, liste, fichier sans rien du plan, profondeur d'un forage face aux niveaux · P14 le bas du plan passe
//   au-dessus de la bande par un vrai glissé, limites de la carte rendues à la fermeture · T 390 px, paysage et PC, deux thèmes.
// Usage : node scripts/smoke/checkup-sous-sol-plan.js   (SMOKE_PORT ; KTA_MOTEURS=chromium|webkit ; PARTIE=resultats ; CAPTURES=<dossier>)
// Doc : docs/architecture/vue-osm.md (Outil Sous-sol)
"use strict";

const nav = require("./navigateur.js");
const attendre = require("./attendre.js");
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const CAPTURES = process.env.CAPTURES || null;
const CLE = "myktamap_sous_sol_opt_in_v1", DEV = "myktamap_devmode_active_v1";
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
const BANDE = "#kta-soussol-plan", BOUTON = "#kta-refonte-counter-osm", ENTREE = "[data-fond-osm='sous-sol']";
// Relevé fictif (4000 × 2251 px) calé en pleine mer : A en haut à gauche, B en bas à droite.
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

// ── Réponses fabriquées : k = place entre A (0) et B (1) ; hors du plan au-delà ──────────
const place = function (kx, ky) { return [A.lng + (B.lng - A.lng) * kx, A.lat + (B.lat - A.lat) * ky]; };
const objet = function (c, props) { return { type: "Feature", geometry: { type: "Point", coordinates: c }, properties: props }; };
const POINTS = {
  BSS_TOTAL_SANS_LABEL: Array.from({ length: 30 }, function (_, i) {
    return objet(place(0.05 + (i % 6) * 0.16, 0.08 + Math.floor(i / 6) * 0.18), { bss_id: "BSS" + i, lieu_dit: "Point " + i,
      nature: i % 3 ? "FORAGE" : "PUITS", prof_atteinte: String(5 + i), zsol: "101.5", date_realisation: "1978-01-01T00:00:00",
      precision_xy: "25 m" });
  }).concat(Array.from({ length: 25 }, function (_, i) {
    return objet(place(2, -0.5 - i * 0.02), { bss_id: "LOIN" + i, lieu_dit: "Loin " + i });
  })),
  // Aux deux points de calage : leur place sur le plan est connue sans passer par le code testé.
  EXPLOIT_FERMEE_P: [objet([A.lng, A.lat], { id_exploitation: "EX-A", nom_exploitation: "Coin A" }),
    objet([B.lng, B.lat], { id_exploitation: "EX-B", nom_exploitation: "Coin B" })],
  MVT_LOCALISE: [objet(place(0.35, 0.25), { id_mvt: "MV1", type_mvt: "4", date_deb_mvt: "2001-05-12", com_lieu: "au bord du chemin" })],
  CAVITE_LOCALISEE: [objet(place(0.3, 0.72), { identifiant: "CA1", nom_cavite: "<img src=x onerror=window.__piege=1>",
    type_cavite: "carrière" })]
};
const SUR_PLAN = 34, HORS_PLAN = 25;

async function repondre(route, etat) {
  const u = new URL(route.request().url()), q = u.searchParams;
  const envoyer = function (corps, statut) {
    return route.fulfill({ status: statut || 200, contentType: "application/json; subtype=geojson; charset=utf-8", headers: CORS, body: corps })
      .catch(function () { /* requête abandonnée par la page */ });
  };
  if (/altimetrie/.test(u.pathname)) return envoyer('{"elevations":[111.92]}');
  if (etat.retard) await new Promise(function (r) { setTimeout(r, etat.retard); });
  if (etat.panne) return envoyer("<ExceptionReport/>", 500);
  return envoyer(JSON.stringify({ type: "FeatureCollection", features: Number(q.get("STARTINDEX")) ? [] : POINTS[q.get("TYPENAMES").slice(3)] }));
}

// ── Pages ──────────
// Interrupteur OUVERT_A_TOUS baissé à la volée : l'outil redevient réservé au Mode Développeur.
async function reserver(page) {
  await page.route(/\/js\/sousSolDonnees\.js/, async function (route) {
    const r = await route.fetch();
    return route.fulfill({ response: r, body: (await r.text()).replace("const OUVERT_A_TOUS = true;", "const OUVERT_A_TOUS = false;") });
  });
}
async function ouvrir(navig, o) {
  o = o || {};
  const ctx = await navig.newContext({ viewport: o.taille || { width: 1280, height: 820 }, serviceWorkers: "block", hasTouch: !!o.tactile });
  const page = await ctx.newPage();
  const etat = { brgm: [], ign: [], tuiles: 0, autres: [], erreurs: [], reponse: {} };
  page.on("pageerror", function (e) { etat.erreurs.push(String(e)); });
  page.on("console", function (m) { if (/Clé manquante/.test(m.text())) etat.erreurs.push(m.text()); });
  page.on("request", function (r) {
    const u = r.url();
    if (RE_BRGM.test(u)) etat.brgm.push(u);
    else if (RE_IGN.test(u)) etat.ign.push(u);
    else if (RE_TUILE.test(u)) etat.tuiles++;
    else if (/^https?:/.test(u) && u.indexOf(BASE) !== 0) etat.autres.push(u);
  });
  await page.addInitScript(function (ls) {
    for (const k in ls) {
      try { if (ls[k] !== null && localStorage.getItem(k) === null) localStorage.setItem(k, ls[k]); } catch (e) { /* refusé */ }
    }
  }, Object.assign({}, LS, o.ls || {}));
  if (o.reserve) await reserver(page);
  await page.route(RE_BRGM, function (r) { return repondre(r, etat.reponse); });
  await page.route(RE_IGN, function (r) { return repondre(r, etat.reponse); });
  await page.route(RE_TUILE, function (r) { return r.fulfill({ status: 200, contentType: "image/png", headers: CORS, body: TUILE }); });
  await page.goto(BASE + "/index.html" + (o.incognito ? "?incognito=1" : ""), { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#splashOverlay", { state: "detached", timeout: 25000 });
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
  const s = { ctx: ctx, page: page, etat: etat, n: function () { return etat.brgm.length + etat.ign.length; } };
  await page.getByText("Relevé fictif", { exact: false }).first().click();
  await attendre(page, function () { return !!window.map && !!window.PLAN_CONFIG && !!window.PLAN_CONFIG.plan; }, 90000);
  await page.waitForTimeout(2200);
  if (!o.sansCalage) await caler(page, A, B);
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
const lireEtat = function (page) { return page.evaluate(function () { return window.KtaSousSolPlan.etat(); }); };
const toasts = function (page) {
  return page.evaluate(function () {
    return Array.from(document.querySelectorAll(".kta-toast")).map(function (t) { return t.textContent; }).join(" | ");
  });
};
async function parPanneau(page) {
  await page.click(BOUTON);
  await page.waitForTimeout(250);
  await page.click(ENTREE);
  await page.waitForTimeout(400);
}
function fini(page) {
  return attendre(page, function () { const e = window.KtaSousSolPlan.etat(); return !e.attente && !!(e.res || e.erreur); }, 20000);
}
async function chercher(page) {
  await page.click(BANDE + " [data-g='chercher']");
  await fini(page);
  await page.waitForTimeout(400);
}
// « Détail » d'une ligne d'envoi : le texte entier, lu dans sa fenêtre, refermée par sa croix.
async function detail(p, sel) {
  await p.click(sel + " [data-soussol-envoi]");
  await p.waitForTimeout(250);
  const t = await texte(p, "#kta-soussol-envoi");
  await p.click("#kta-soussol-envoi .kta-panneau-close");
  await p.waitForTimeout(150);
  return t;
}
// Ne garde que `seul` coché (null : tous).
function cocher(page, seul) {
  return page.evaluate(function (c) {
    ["forages", "carrieres", "mouvements", "cavites"].forEach(function (id) {
      const b = document.querySelector("#kta-soussol-plan .kta-soussol-puce[data-c='" + id + "']");
      if (b && (b.getAttribute("aria-pressed") === "true") !== (c === null || id === c)) b.click();
    });
  }, seul);
}
// Écart à l'écran (px) entre un marqueur, trouvé par son titre, et un repère posé à la main au pixel (x, y) du plan.
function ecart(page, titre, x, y) {
  return page.evaluate(function (a) {
    const m = Array.from(document.querySelectorAll(".kta-soussol-pt")).find(function (e) { return e.title === a.titre; });
    if (!m) return null;
    const r = m.getBoundingClientRect();
    const t = L.marker([window.APP_CONFIG.imageHeight - a.y, a.x], { pane: "ktaSousSol",
      icon: L.divIcon({ className: "", iconSize: [10, 10] }) }).addTo(window.map);
    const q = t.getElement().getBoundingClientRect();
    window.map.removeLayer(t);
    return { d: Math.hypot(r.left + r.width / 2 - q.left - q.width / 2, r.top + r.height / 2 - q.top - q.height / 2), x: r.left };
  }, { titre: titre, x: x, y: y });
}
async function capture(page, nom) {
  if (!CAPTURES) return;
  await page.waitForTimeout(500);
  await page.screenshot({ path: CAPTURES + "/" + moteur + "-plan-" + nom + ".png" });
}
// Endroit de la carte sans marqueur, ni bande, ni barre, en coordonnées d'écran.
function pointLibre(page) {
  return page.evaluate(function () {
    for (let y = 300; y < window.innerHeight - 200; y += 17) {
      for (let x = 400; x < window.innerWidth - 80; x += 23) {
        const e = document.elementFromPoint(x, y);
        if (e && e.closest("#map") && !e.closest(".leaflet-marker-icon, .leaflet-control, .leaflet-popup")) return { x: x, y: y };
      }
    }
    return null;
  });
}
const MESURE = function (sel) {
  const hors = [], petits = [];
  document.querySelectorAll(sel).forEach(function (racine) {
    racine.querySelectorAll("button, .kta-soussol-messages > div").forEach(function (e) {
      const r = e.getBoundingClientRect();
      if (!r.width) return;
      const nom = (e.getAttribute("aria-label") || e.textContent).trim().slice(0, 30);
      const defile = e.classList.contains("kta-soussol-puce") && getComputedStyle(e.parentNode).overflowX === "auto";
      if (!defile && (r.left < -0.5 || r.right > window.innerWidth + 0.5)) hors.push(nom);
      if (e.tagName === "BUTTON" && (r.height < 31.5 || r.width < 31.5)) petits.push(nom + " " + Math.round(r.width) + "×" + Math.round(r.height));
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
async function portes(navig, fermer) {
  console.log("— P1 : outil réservé, Mode Développeur éteint —");
  let s = await ouvrir(navig, { reserve: true, ls: { [CLE]: "1" } }), p = s.page;
  await p.click(BOUTON);
  await p.waitForTimeout(300);
  verif("panneau du fond ouvert, sans entrée Sous-sol", await vu(p, ".kta-fond-osm-panneau") && !await vu(p, ENTREE));
  verif("ouvert par le code : refusé, zéro requête", await p.evaluate(function () { return window.KtaSousSolPlan.ouvrir(); }) === false &&
    !await vu(p, BANDE) && s.n() === 0);
  await fermer(s);

  console.log("— P2 : plan sans calage —");
  s = await ouvrir(navig, { sansCalage: true, ls: { [CLE]: "1" } }); p = s.page;
  await p.click(BOUTON, { force: true });   // aria-disabled : il répond quand même, par un message
  await p.waitForTimeout(500);
  verif("bouton du fond : dit que Sous-sol demande un plan géoréférencé, zéro requête", /Sous-sol/.test(await toasts(p)) &&
    !await vu(p, BANDE) && s.n() === 0, await toasts(p));
  await capture(p, "p2-sans-calage");
  verif("ouvert par le code : même refus", await p.evaluate(function () { return window.KtaSousSolPlan.ouvrir(); }) === false && s.n() === 0);
  await fermer(s);

  console.log("— P3 : ce qui part, dit puis envoyé —");
  s = await ouvrir(navig); p = s.page;
  await p.click(BOUTON);
  await p.waitForTimeout(300);
  verif("entrée dans le panneau du fond de carte", await vu(p, ENTREE));
  await p.click(ENTREE);
  await p.waitForTimeout(500);
  const invite = await texte(p, BANDE), tout = await detail(p, BANDE);
  verif("ouvrir n'envoie rien ; la bande dit ce qui partira et à qui, l'avertissement est là", s.n() === 0 && await vu(p, BANDE) &&
    !await vu(p, ".kta-fond-osm-panneau") && /au BRGM un secteur de .*km sur .*km, jamais l'endroit exact/.test(invite) && /Indicatif, incomplet · En savoir plus/.test(invite), invite);
  verif("« Détail » : le rectangle, l'arrondi, les deux domaines", /rectangle de .*km sur .*km/.test(tout) && /élargie et arrondie/.test(tout) &&
    /geoservices\.brgm\.fr/.test(tout) && /data\.geopf\.fr/.test(tout) && s.n() === 0, tout);
  await p.evaluate(function () { window.KtaSousSol.definirAutorise(false); });
  await p.waitForTimeout(300);
  verif("case décochée : dit, plus de bouton pour chercher", !await vu(p, BANDE + " [data-g='chercher']") &&
    await vu(p, BANDE + " [data-g='rallumer']") && /coupé/.test(await texte(p, BANDE)), await texte(p, BANDE));
  await capture(p, "p3-coupe");
  await p.evaluate(function () {
    return Promise.all([window.KtaSousSol.altitude(46.5, -6, undefined, 4), window.KtaSousSol.chercher({ lat: 46.5, lon: -6, rayonKm: 1 })].map(function (x) {
      return x.catch(function () { /* attendu */ });
    }));
  });
  verif("case décochée : zéro requête, même appelé par le code", s.n() === 0);
  await p.click(BANDE + " [data-g='rallumer']");
  await p.waitForTimeout(300);
  verif("rallumer n'envoie rien : la bande redit ce qui partira", s.n() === 0 && /Rien n'est encore parti/.test(await texte(p, BANDE)));
  await chercher(p);
  verif("chercher : une requête par calque", s.etat.brgm.length === 4 && s.etat.ign.length === 0, s.n());
  const boites = s.etat.brgm.map(function (u) { return new URL(u).searchParams.get("BBOX").split(",").slice(0, 4).map(Number); }), b0 = boites[0];
  const bords = [B.lat, A.lng, A.lat, B.lng];     // sud, ouest, nord, est du plan
  verif("rectangle envoyé : 0,01° au moins autour du plan, sur la grille de 0,02°, le même pour tous", boites.every(function (b) {
    return String(b) === String(b0);
  }) && bords[0] - b0[0] >= 0.01 && b0[2] - bords[2] >= 0.01 && bords[1] - b0[1] >= 0.01 && b0[3] - bords[3] >= 0.01 &&
    b0.every(function (v) { return Math.abs(v / 0.02 - Math.round(v / 0.02)) < 1e-6; }), { envoye: b0, plan: bords });
  verif("aucune requête ne contient un bord du plan, son centre, son nom ou son id", await p.evaluate(function (x) {
    const interdits = x.bords.concat((x.bords[0] + x.bords[2]) / 2, (x.bords[1] + x.bords[3]) / 2).map(function (v) { return v.toFixed(3); });
    return x.urls.every(function (u) {
      const d = decodeURIComponent(u);
      return interdits.every(function (v) { return d.indexOf(v) < 0; }) && d.indexOf(window._currentLoadedPlanId) < 0 && !/fictif/i.test(d);
    });
  }, { urls: s.etat.brgm, bords: bords }));
  verif("aucun autre domaine contacté", s.etat.autres.length === 0 && s.etat.tuiles === 0, s.etat.autres);
  await fermer(s);
}

async function pointsEtFiches(navig, fermer) {
  console.log("— P4 : points sur le plan —");
  const s = await ouvrir(navig, { ls: { [CLE]: "1" } }), p = s.page;
  const avant = await p.evaluate(function () {
    return { groupe: window.layerEditor ? window.layerEditor.getLayers().length : 0, points: (window.editorPoints || []).length };
  });
  await parPanneau(p);
  await chercher(p);
  let e = await lireEtat(p);
  const bande = await texte(p, BANDE);
  verif("points du plan comptés à part de ceux du secteur", e.surPlan === SUR_PLAN && e.res.objets.length === SUR_PLAN + HORS_PLAN &&
    new RegExp(SUR_PLAN + " sur le plan").test(bande) && new RegExp("hors de ce plan : " + HORS_PLAN).test(bande), { s: e.surPlan, t: bande });
  verif("crédit BRGM sur la carte, avertissement et date sous la main", /BRGM.*Licence Ouverte 2\.0/.test(await texte(p, "#map .leaflet-control-attribution")) &&
    await vu(p, "#map .leaflet-control-attribution") && /^\s*Indicatif, incomplet/.test(await texte(p, BANDE + " .kta-soussol-nom .kta-soussol-avert")) &&
    /^Reçu le \d\d\/\d\d \d\d:\d\d$/.test(await texte(p, BANDE + " .kta-soussol-date")) &&
    /Reçues le .*\d{4}.*aucun danger/.test(await p.getAttribute(BANDE + " .kta-soussol-avert", "aria-label")));
  await cocher(p, "carrieres");
  await p.waitForTimeout(300);
  const dA = await ecart(p, "Coin A", 0, 0), dB = await ecart(p, "Coin B", W, H);
  verif("point au GPS de A, point au GPS de B : aux deux coins du plan, à moins d'un pixel", dA && dB && dA.d < 1 && dB.d < 1 && dB.x > dA.x + 200,
    { dA: dA, dB: dB });
  e = await lireEtat(p);
  verif("calques décochés retirés de la carte", e.marqueurs === 2, e.marqueurs);
  await p.click(BANDE + " [data-g='avert']");
  await p.waitForTimeout(300);
  const av = await texte(p, "#kta-sous-sol-avert");
  await capture(p, "p4-avertissement");
  await p.click("#kta-sous-sol-avert .kta-panneau-close");
  verif("avertissement : calage et niveau dits, licence", /géoréférencement du plan/.test(av) && /niveau/.test(av) && /Licence Ouverte/.test(av));

  console.log("— P5 : fiche et altitude —");
  await cocher(p, "cavites");
  await p.waitForTimeout(400);
  await p.click(".kta-soussol-pt");
  await p.waitForTimeout(500);
  verif("fiche d'un point, texte piégé en clair, note d'envoi visible avant le toucher", await vu(p, "[data-soussol-alti]") &&
    /onerror/.test(await texte(p, ".kta-popup-point b")) && await p.evaluate(function () { return !window.__piege; }) &&
    /dizaine de mètres/.test(await texte(p, ".kta-soussol-alti-note")) && s.etat.ign.length === 0);
  await p.click("[data-soussol-alti]");
  await p.waitForTimeout(500);
  const q = new URL(s.etat.ign[0] || "http://x/").searchParams;
  verif("altitude : quatre décimales envoyées, la ligne prend la place du bouton, crédit IGN", !await vu(p, "[data-soussol-alti]") &&
    s.etat.ign.length === 1 && /^-?\d+\.\d{4}$/.test(q.get("lon")) && /^\d+\.\d{4}$/.test(q.get("lat")) &&
    /Altitude du sol : 111,9 m \(IGN, LiDAR HD, 50 cm\)/.test(await texte(p, ".kta-popup-point")) && /IGN/.test(await texte(p, "#map .leaflet-control-attribution")), s.etat.ign);
  await p.evaluate(function () { window.map.closePopup(); });
  await cocher(p, "forages");
  await p.waitForTimeout(400);
  await p.click(".kta-soussol-pt[title='Point 8']");
  await p.waitForTimeout(500);
  const forage = await texte(p, ".kta-popup-point");
  verif("altitude donnée par le BRGM : sa ligne, pas de bouton, aucune requête", /Altitude du sol : 101,5 m/.test(forage) &&
    !await vu(p, "[data-soussol-alti]") && s.etat.ign.length === 1, forage);
  await cocher(p, "cavites");
  await p.waitForTimeout(300);
  const libre = await pointLibre(p);
  await p.mouse.click(libre.x, libre.y);
  await p.waitForTimeout(500);
  verif("toucher à côté ferme la fiche sans en ouvrir une autre", !await vu(p, "#map .leaflet-popup"));
  await p.mouse.click(libre.x, libre.y);
  await p.waitForTimeout(600);
  verif("toucher le sol : coordonnées et altitude à la demande, rien d'envoyé", /Ce point du sol/.test(await texte(p, ".leaflet-popup")) &&
    await vu(p, "[data-soussol-alti]") && s.etat.ign.length === 1, await texte(p, ".leaflet-popup"));
  await capture(p, "p5-sol");
  const gps = (await texte(p, ".leaflet-popup .kta-popup-desc")).match(/-?\d+[.,]\d+/g) || [];
  await p.click("[data-soussol-alti]");
  await p.waitForTimeout(400);
  const q2 = new URL(s.etat.ign[1] || "http://x/").searchParams;
  verif("altitude demandée au point touché, arrondi", s.etat.ign.length === 2 && Math.abs(Number(q2.get("lat")) - Number(String(gps[0]).replace(",", "."))) < 6e-5 &&
    Math.abs(Number(q2.get("lon")) - Number(String(gps[1]).replace(",", "."))) < 6e-5, { gps: gps, envoye: q2.toString() });
  await p.evaluate(function () { window.map.closePopup(); });

  console.log("— P6 : les gestes du plan restent au plan —");
  await cocher(p, null);
  await p.waitForTimeout(300);
  const c6 = await p.evaluate(function () {
    window.__clics = 0;
    window.map.on("click", function () { window.__clics++; });
    window.modeMesure = true;
    const m = document.querySelector(".kta-soussol-pt").getBoundingClientRect();
    return { x: m.left + m.width / 2, y: m.top + m.height / 2 };
  });
  await p.mouse.click(c6.x, c6.y);
  await p.waitForTimeout(400);
  verif("outil armé : le toucher sur un point BRGM va à l'outil, aucune fiche", !await vu(p, "#map .leaflet-popup") &&
    await p.evaluate(function () { return window.__clics; }) === 1, await p.evaluate(function () { return window.__clics; }));
  // Un seul outil à la fois : ouvrir Sous-sol désarme celui de la carte ; un bandeau de geste en cours le tient fermé.
  await p.evaluate(function () {
    window.KtaSousSolPlan.fermer();
    window.__desarme = 0;
    window.ktaInscrireModeClic("essai", function () { window.__desarme++; window.modeMesure = false; });
    window.KtaSousSolPlan.ouvrir();
  });
  verif("outil de la carte armé : ouvrir Sous-sol le désarme", await p.evaluate(function () { return window.__desarme === 1 && !window.ktaOutilArme() && window.KtaSousSolPlan.ouvert(); }));
  await p.evaluate(function () {
    const f = document.createElement("div");
    f.className = "kta-iti-floater"; f.id = "essai-bandeau"; f.textContent = "Touche la carte";
    document.body.appendChild(f);
  });
  await p.waitForTimeout(1300);
  verif("bandeau d'un autre geste : la bande lui laisse la place, et ne se rouvre pas dessous", !await vu(p, BANDE) &&
    await p.evaluate(function () { return window.KtaSousSolPlan.ouvrir(); }) === false && /Un autre outil/.test(await toasts(p)), await toasts(p));
  await p.evaluate(function () { document.getElementById("essai-bandeau").remove(); window.KtaSousSolPlan.ouvrir(); });
  await p.waitForTimeout(500);
  await p.evaluate(function () {
    window.modeMesure = false;
    window.__poi = L.marker([1251, 1500]).bindPopup("<b>POI du plan</b>").addTo(window.map);
    window.__zone = L.polygon([[1200, 2600], [1200, 3000], [1500, 3000], [1500, 2600]]).bindPopup("<b>Zone du plan</b>").addTo(window.map);
  });
  await cocher(p, "carrieres");
  await p.waitForTimeout(300);
  const c7 = await p.evaluate(function () {
    const c = window.map.getContainer().getBoundingClientRect(), z = window.map.latLngToContainerPoint([1290, 2700]);
    const r = window.__poi.getElement().getBoundingClientRect();
    return { px: r.left + r.width / 2, py: r.top + r.height / 2, zx: z.x + c.left, zy: z.y + c.top };
  });
  await p.mouse.click(c7.zx, c7.zy);
  await p.waitForTimeout(500);
  verif("zone du plan touchée : sa fiche, pas celle du sol", /Zone du plan/.test(await texte(p, "#map .leaflet-popup")), await texte(p, "#map .leaflet-popup"));
  await p.evaluate(function () { window.map.closePopup(); });
  await p.waitForTimeout(400);
  await p.mouse.click(c7.px, c7.py);
  await p.waitForTimeout(500);
  verif("POI du plan touché : sa fiche", /POI du plan/.test(await texte(p, "#map .leaflet-popup")), await texte(p, "#map .leaflet-popup"));
  await p.evaluate(function () { window.map.closePopup(); window.map.removeLayer(window.__poi); window.map.removeLayer(window.__zone); });

  console.log("— P7 : plan orienté —");
  await cocher(p, null);
  await p.mouse.move(640, 300);
  await p.keyboard.down("Shift");
  for (let i = 0; i < 3; i++) { await p.mouse.wheel(0, 100); await p.waitForTimeout(80); }
  await p.keyboard.up("Shift");
  await p.waitForTimeout(500);
  const rot = await p.evaluate(function () {
    const b = document.querySelector(".kta-soussol-groupe b");
    return { angle: parseFloat(getComputedStyle(window.map.getContainer()).getPropertyValue("--kta-bearing")) || 0,
      dans: !!window.map.getPane("ktaSousSol").closest(".kta-rotate-pane"), chiffre: b ? getComputedStyle(b).rotate : null };
  });
  await capture(p, "p7-oriente");
  await cocher(p, "carrieres");
  await p.waitForTimeout(300);
  const rA = await ecart(p, "Coin A", 0, 0);
  verif("vue tournée : calque dans le pane de rotation, points toujours sur le plan", rot.dans && Math.abs(rot.angle) > 5 && rA && rA.d < 1.5,
    { rot: rot, a: rA });
  await p.evaluate(function () {
    window.map.setView(window.map.getCenter(), window.map.getMinZoom(), { animate: false });
    document.querySelectorAll("#kta-soussol-plan .kta-soussol-puce[aria-pressed='false']").forEach(function (b) { b.click(); });
  });
  await p.waitForTimeout(400);
  const chiffre = await p.evaluate(function () { const b = document.querySelector(".kta-soussol-groupe b"); return b ? getComputedStyle(b).rotate : null; });
  verif("chiffre d'un groupe remis droit", !!chiffre && Math.abs(parseFloat(chiffre) + rot.angle) < 0.5, { chiffre: chiffre, angle: rot.angle });
  await p.evaluate(function () { window.MapBearing.reset(); });

  console.log("— P8 : avec le fond de carte —");
  const credit = function () { return texte(p, "#map .leaflet-control-attribution"); };
  await p.evaluate(function () { window.FondOsmPlan.allumer(); });
  await p.waitForTimeout(600);
  const c1 = await credit();
  await p.evaluate(function () { window.FondOsmPlan.eteindre(); });
  const c2 = await credit(), v2 = await vu(p, "#map .leaflet-control-attribution");
  await p.evaluate(function () { window.FondOsmPlan.allumer(); window.KtaSousSolPlan.fermer(); });
  const c3 = await credit(), v3 = await vu(p, "#map .leaflet-control-attribution");
  await p.evaluate(function () { window.FondOsmPlan.eteindre(); });
  verif("crédits : les deux ensemble, chacun survit à l'autre, aucun à la fin", /OpenStreetMap/.test(c1) && /BRGM/.test(c1) &&
    !/OpenStreetMap/.test(c2) && /BRGM/.test(c2) && v2 && /OpenStreetMap/.test(c3) && !/BRGM/.test(c3) && v3 &&
    !await vu(p, "#map .leaflet-control-attribution"), { c1: c1, c2: c2, c3: c3 });

  console.log("— P9 : rien dans le plan —");
  const n9 = s.n();
  await parPanneau(p);
  e = await lireEtat(p);
  verif("rouvert : mêmes points, zéro requête", e.res && e.marqueurs > 0 && s.n() === n9);
  const apres = await p.evaluate(function () {
    return { groupe: window.layerEditor ? window.layerEditor.getLayers().length : 0, points: (window.editorPoints || []).length,
      cles: Object.keys(localStorage).filter(function (k) { return /session_v1/.test(k); }).length,
      config: JSON.stringify(window.PLAN_CONFIG).indexOf("Coin A") };
  });
  verif("groupes du plan, points et configuration inchangés", apres.groupe === avant.groupe && apres.points === avant.points &&
    apres.cles === 0 && apres.config === -1, apres);
  await p.evaluate(function () { window.afficherLoader(); });   // la mesure de P6 ferait demander confirmation au bouton
  await p.waitForTimeout(1500);
  verif("retour à l'accueil : bande fermée, résultats oubliés", !await vu(p, BANDE) && await p.evaluate(function () {
    return window.KtaSousSolPlan.etat().res === null && !document.documentElement.style.getPropertyValue("--kta-soussol-bande-h");
  }));
  await fermer(s);
}

// Fichier et partage : ce que la page aurait enregistré, copié ou partagé, gardé en mémoire.
function espionner(page) {
  return page.evaluate(function () {
    window.__sorties = [];
    window.ktaEnregistrerFichier = function (blob, nom, surOk) { blob.text().then(function (x) { window.__sorties.push({ nom: nom, texte: x }); surOk(); }); };
    window.ktaCopierTexte = function (x) { window.__sorties.push({ nom: "copie", texte: x }); return Promise.resolve(true); };
  });
}
async function sortie(page) {
  await attendre(page, function () { return window.__sorties.length > 0; }, 5000);
  return page.evaluate(function () { return window.__sorties.shift(); });
}
async function resultats(navig, fermer) {
  console.log("— P13 : résumé, liste, fichier, niveaux —");
  const s = await ouvrir(navig, { taille: { width: 390, height: 844 }, tactile: true }), p = s.page;
  await espionner(p);
  const niveaux = function (t) { return p.evaluate(function (x) { window.PLAN_CONFIG.plan.niveauxProfondeur = x; }, t); };
  await niveaux({ "0": 0, "-1": -12, "-2": -21.5 });
  await parPanneau(p);
  await chercher(p);
  const cases = await p.evaluate(function () { return Array.from(document.querySelectorAll("#kta-soussol-plan .kta-soussol-case")).map(function (b) { return b.textContent; }); });
  verif("résumé : points du plan seulement", cases.length === 4 && /profond34 m/.test(cases[1]) && /34$/.test(cases[2]), cases);
  await capture(p, "p13-bande");
  const h = await p.evaluate(function () { return document.querySelector("#kta-soussol-plan").getBoundingClientRect().height / window.innerHeight; });
  verif("la bande laisse la carte : 36 % de l'écran au plus, avertissement en vue", h <= 0.361 && await vu(p, BANDE + " .kta-soussol-avert"), h);
  // Forages de 5 à 34 m ; sols à 12 et 21,5 m sous la surface.
  const fiche = async function (titre) {
    await p.evaluate(function (x) {
      window.map.closePopup();
      const o = window.KtaSousSolPlan.etat().res.objets.find(function (q) { return q.nom === x; });
      document.querySelector("#kta-soussol-plan .kta-soussol-case[data-g='liste']").click();
      const l = Array.from(document.querySelectorAll(".kta-soussol-liste .kta-soussol-ligne")).find(function (q) { return q.textContent.indexOf(x + "Ouvrage") >= 0; });
      if (o && l) l.click();
    }, titre);
    await p.waitForTimeout(700);
    return texte(p, ".kta-popup-point");
  };
  const f = [await fiche("Point 2"), await fiche("Point 10"), await fiche("Point 29")];
  verif("forage de 7 m : au-dessus du niveau -1 ; 15 m : entre les deux ; 34 m : plus bas que le -2", /au-dessus du niveau -1 \(sol à 12 m/.test(f[0]) &&
    /entre le niveau -1 \(sol à 12 m\) et le niveau -2 \(sol à 21[.,]5 m\)/.test(f[1]) && /plus bas que le niveau -2 \(sol à 21[.,]5 m/.test(f[2]) && f.every(function (x) { return /ordre de grandeur/.test(x); }), f);
  await capture(p, "p13-niveaux");
  await p.evaluate(function () { document.querySelector("[data-soussol-copier]").click(); });
  let x = await sortie(p);
  verif("texte copié : rien du plan, ni ses niveaux ni leurs profondeurs", !/niveau|21[.,]5|fictif/i.test(x.texte) && /Licence Ouverte/.test(x.texte), x.texte);
  await niveaux({ "0": 0 });
  await p.evaluate(function () { window.PLAN_CONFIG.plan.niveauxProfondeur = window.proposerProfondeurs([0, -1, -2]); });
  const suppose = await fiche("Point 10");
  verif("profondeurs jamais saisies (valeurs proposées d'office) : aucune phrase", !/niveau/.test(suppose) && /Profondeur atteinte : 15 m/.test(suppose), suppose);
  await p.evaluate(function () { window.map.closePopup(); document.querySelector("#kta-soussol-plan .kta-soussol-case[data-g='liste']").click(); });
  await p.waitForTimeout(300);
  await p.click("#kta-sous-sol-liste [data-l='fichier']");
  await p.waitForTimeout(300);
  verif("fichier : dit qu'il montre le secteur, sans rien du plan", /secteur/.test(await texte(p, "#kta-sous-sol-fichier")));
  await p.click("[data-f='csv']");
  x = await sortie(p);
  // 🔒 Les seuls points du plan, ou leurs distances à son centre, le situeraient.
  verif("tableur : tous les points du secteur, aucune distance, rien du plan", x.texte.trim().split("\r\n").length === SUR_PLAN + HORS_PLAN + 1 && !/distance|fictif|niveau/i.test(x.texte) &&
    !/fictif/i.test(x.nom), x.texte.slice(0, 300));
  verif("aucune requête de plus", s.n() === 4, s.n());
  await fermer(s);
}

// Glissés vers le haut jusqu'à la butée, à la souris → bas du plan et haut de la bande à l'écran (px).
async function buter(page) {
  const x = Math.round(page.viewportSize().width * 0.4);
  const centre = function () { return page.evaluate(function () { return String(window.map.getCenter()); }); };
  let avant = null;
  for (let i = 0; i < 30; i++) {
    if (i % 3 === 0) { const c = await centre(); if (c === avant) break; avant = c; }
    await page.mouse.move(x, 330);
    await page.mouse.down();
    for (let y = 300; y >= 90; y -= 30) await page.mouse.move(x, y);
    await page.waitForTimeout(120);          // immobile avant de lâcher : pas d'élan
    await page.mouse.up();
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(500);
  return page.evaluate(function (b) {
    const c = window.map.getContainer(), r = c.getBoundingClientRect(), e = document.querySelector(b);
    const t = [[0, 0], [0, window.APP_CONFIG.imageWidth], [window.APP_CONFIG.imageHeight, 0],
      [window.APP_CONFIG.imageHeight, window.APP_CONFIG.imageWidth]].map(function (q) {
      const m = L.marker(q, { icon: L.divIcon({ className: "", iconSize: [2, 2] }) }).addTo(window.map), g = m.getElement().getBoundingClientRect();
      window.map.removeLayer(m);
      return g.top + 1;
    });
    return { bas: Math.round(Math.max.apply(null, t)), bande: Math.round(e ? e.getBoundingClientRect().top : r.bottom) };
  }, BANDE);
}
async function limites(navig, fermer) {
  console.log("— P14 : le bas du plan au-dessus de la bande —");
  const lire = function (p) { return p.evaluate(function () { return L.latLngBounds(window.map.options.maxBounds).toBBoxString(); }); };
  const zoomer = function (p, z) {
    return p.evaluate(function (n) { window.map.setView([window.APP_CONFIG.imageHeight / 3, window.APP_CONFIG.imageWidth / 2], n, { animate: false }); }, z);
  };
  for (const t of [[390, 844], [1366, 690], [1366, 1024]]) {
    const nom = t.join("×");
    const s = await ouvrir(navig, { taille: { width: t[0], height: t[1] }, tactile: t[0] < 600, ls: { [CLE]: "1" } }), p = s.page;
    const avant = await lire(p);
    await parPanneau(p);
    await chercher(p);
    const mal = [];
    const essayer = async function (etat, zooms) {
      for (const z of zooms || [-3, -2, -1]) {
        await zoomer(p, z);
        const r = await buter(p);
        if (r.bas > r.bande + 2) mal.push(etat + " z" + z + " : " + (r.bas - r.bande) + " px cachés");
      }
    };
    await essayer("dépliée");
    verif(nom + " : bande dépliée, tout le bas du plan se remonte au-dessus", !mal.length, mal);
    await capture(p, "p14-" + nom);
    verif(nom + " : la zone demandée ne grandit pas", await p.evaluate(function (o) {
      const m = window.map.options.maxBounds, v = o.split(",").map(Number), z = JSON.stringify(window.KtaSousSolPlan.etat().zone);
      window.map.options.maxBounds = L.latLngBounds([[v[1], v[0]], [v[3], v[2]]]);
      const seule = JSON.stringify(window.KtaSousSolPlan.etat().zone);
      window.map.options.maxBounds = m;
      return z === seule;
    }, avant));
    mal.length = 0;
    await p.click(BANDE + " [data-g='replier']");
    await p.waitForTimeout(300);
    await essayer("réduite");
    verif(nom + " : bande réduite, de même", !mal.length, mal);
    mal.length = 0;
    await p.evaluate(function () { window.ktaRecalculerLimitesCarte(); });
    await essayer("limites reposées", [-2]);
    for (const a of [90, 180, 215]) {
      await p.evaluate(function (d) { window.MapBearing.setManuel(d); }, a);
      await essayer("tournée de " + a + "°", [-2]);
    }
    verif(nom + " : limites reposées par la carte, puis vue tournée, de même", !mal.length, mal);
    verif(nom + " : glisser le plan orienté n'ouvre pas la fiche du sol", !await vu(p, "#map .leaflet-popup"));
    await capture(p, "p14-tournee-" + nom);
    await p.evaluate(function () { window.MapBearing.reset(); });
    await p.waitForTimeout(300);
    await p.click(BANDE + " [data-g='fermer']");
    await p.waitForTimeout(300);
    verif(nom + " : outil fermé, limites de la carte identiques à avant", await lire(p) === avant, { avant: avant, apres: await lire(p) });
    await zoomer(p, -2);
    const f = await buter(p), dedans = await p.evaluate(function () {
      const c = window.map.getCenter();
      return window.map._limitCenter(c, window.map.getZoom(), L.latLngBounds(window.map.options.maxBounds)).equals(c);
    });
    verif(nom + " : outil fermé, la butée d'avant", dedans, f);
    await fermer(s);
  }
}

async function horsLigneEtCalage(navig, fermer) {
  console.log("— P10 : zone gardée —");
  let s = await ouvrir(navig, { ls: { [CLE]: "1" } }), p = s.page;
  await s.ctx.setOffline(true);
  await parPanneau(p);
  verif("hors ligne sans zone gardée : dit, zéro requête", /hors ligne/.test(await texte(p, BANDE)) && /Aucune zone gardée/.test(await texte(p, BANDE)) &&
    s.n() === 0, await texte(p, BANDE));
  await capture(p, "p10-hors-ligne");
  await s.ctx.setOffline(false);
  await p.waitForTimeout(400);
  verif("réseau revenu : la bande propose de chercher", /Rien n'est encore parti/.test(await texte(p, BANDE)), await texte(p, BANDE));
  await chercher(p);
  await p.click(BANDE + " [data-g='garder']");
  await p.waitForTimeout(600);
  const gardee = await p.evaluate(function () { return window.KtaSousSol.zones.lister(); });
  verif("zone gardée : rectangle arrondi, sans nom ni id du plan", gardee.length === 1 && !!gardee[0].zone.emprise && gardee[0].zone.nom === "" &&
    !/fictif|server_test/i.test(JSON.stringify(gardee)), gardee);
  await p.evaluate(function () { window.dispatchEvent(new CustomEvent("mktm:plan-ferme", { detail: {} })); });
  await s.ctx.setOffline(true);
  const n = s.n();
  await parPanneau(p);
  await p.waitForTimeout(500);
  let e = await lireEtat(p);
  verif("relue hors ligne : points, date de réception, zéro requête", !!e.garde && e.surPlan === SUR_PLAN && e.marqueurs > 0 && s.n() === n &&
    /^Gardée le/.test(await texte(p, BANDE + " .kta-soussol-date")), { s: e.surPlan, t: await texte(p, BANDE) });
  await cocher(p, "mouvements");
  await p.waitForTimeout(300);
  await p.click(".kta-soussol-pt");
  await p.waitForTimeout(400);
  verif("fiche hors ligne : altitude grisée, raison écrite", await p.evaluate(function () {
    const b = document.querySelector("[data-soussol-alti]");
    return !!b && b.disabled && /hors ligne/.test(b.parentNode.textContent);
  }) && s.n() === n);
  await capture(p, "p10-fiche");
  await p.click(BANDE + " [data-g='chercher']");
  await p.waitForTimeout(400);
  e = await lireEtat(p);
  verif("relancer hors ligne : dit, les points restent", e.surPlan === SUR_PLAN && /hors ligne/.test(await toasts(p)) && s.n() === n, await toasts(p));
  await s.ctx.setOffline(false);

  console.log("— P11 : calage modifié —");
  const d = 0.0006;
  await caler(p, { lat: A.lat + d, lng: A.lng }, { lat: B.lat + d, lng: B.lng });
  await cocher(p, "carrieres");
  await p.waitForTimeout(400);
  const dec = await ecart(p, "Coin A", 0, d / 2e-6);
  verif("points reposés d'après le nouveau calage", dec && dec.d < 2, dec);
  await caler(p, { lat: A.lat + 1, lng: A.lng }, { lat: B.lat + 1, lng: B.lng });
  await p.waitForTimeout(500);
  e = await lireEtat(p);
  verif("calage déplacé hors de la zone : points oubliés, rien de redemandé", e.res === null && e.marqueurs === 0 && s.n() === n, e.marqueurs);
  await p.evaluate(function () { document.getElementById("kta-refonte-home").click(); });
  await p.waitForTimeout(1500);
  await p.evaluate(function () { document.getElementById("loaderSousSolBtn").click(); });
  await attendre(p, function () { return !!document.querySelector("#ktaSousSolBande .kta-soussol-viser"); }, 5000);
  await p.click("#ktaSousSolBande [data-g='chercher']");
  await attendre(p, function () { return !!document.querySelector("#kta-soussol-gardees [data-ouvrir]"); }, 5000);
  const ligne = await texte(p, "#kta-soussol-gardees .kta-soussol-ligne span");
  await p.click("#kta-soussol-gardees [data-ouvrir]");
  await p.waitForTimeout(700);
  verif("accueil : la zone du plan est listée par sa taille et se rouvre", /km × .*km/.test(ligne) && await p.evaluate(function () {
    return window.KtaSousSolCarte.etat().marqueurs > 0 && !!document.querySelector(".kta-soussol-cercle");
  }) && s.n() === n, ligne);
  await capture(p, "p11-accueil");
  await fermer(s);

  console.log("— P12 : coupures et pannes —");
  s = await ouvrir(navig, { ls: { [CLE]: "1" } }); p = s.page;
  s.etat.reponse.panne = true;
  await parPanneau(p);
  await chercher(p);
  verif("service en panne : dit, ni crédit ni zone à garder", /en panne/.test(await texte(p, BANDE)) && !await vu(p, "#map .leaflet-control-attribution") &&
    await p.evaluate(function () { return !document.querySelector("#kta-soussol-plan [data-g='garder'], #kta-soussol-plan .kta-soussol-date"); }), await texte(p, BANDE));
  s.etat.reponse.panne = false;
  await chercher(p);
  s.etat.reponse.panne = true;
  await chercher(p);
  verif("relance en panne : les points d'avant restent", (await lireEtat(p)).surPlan === SUR_PLAN && /panne/.test(await toasts(p)), await toasts(p));
  s.etat.reponse.panne = false;
  const n12 = s.n();
  await p.evaluate(function () { window.KtaSousSol.definirAutorise(false); });
  await p.click(BANDE + " [data-g='chercher']");
  await p.waitForTimeout(400);
  verif("case décochée : dit, zéro requête de plus", s.n() === n12 && /coupé/.test(await texte(p, BANDE)));
  await fermer(s);
  s = await ouvrir(navig, { reserve: true, ls: { [CLE]: "1", [DEV]: "1" } }); p = s.page;
  await parPanneau(p);
  s.etat.reponse.retard = 1500;
  await p.click(BANDE + " [data-g='chercher']");
  await p.waitForTimeout(200);
  await p.evaluate(function () {
    window.DevMode.isActive = function () { return false; };
    window.dispatchEvent(new CustomEvent("kta:modeDevChange"));
  });
  await p.waitForTimeout(300);
  verif("outil réservé, Mode Développeur coupé en pleine recherche : outil fermé", !await vu(p, BANDE));
  await fermer(s);
  s = await ouvrir(navig, { ls: { [CLE]: "1" }, incognito: true }); p = s.page;
  await p.evaluate(function () { window.KtaSousSolPlan.ouvrir(); });
  await p.waitForTimeout(400);
  verif("incognito : outil fermé, dit, zéro requête", s.n() === 0 && !await vu(p, BANDE) && /incognito/i.test(await toasts(p)), await toasts(p));
  await fermer(s);
}

async function ecrans(navig, fermer) {
  const TAILLES = [["390px", { width: 390, height: 844 }, "dark"], ["390px", { width: 390, height: 844 }, "light"],
    ["paysage", { width: 844, height: 390 }, "dark"], ["pc", { width: 1280, height: 820 }, "dark"], ["pc", { width: 1280, height: 820 }, "light"]];
  for (const t of TAILLES) {
    const nom = t[0] + "-" + (t[2] === "light" ? "clair" : "sombre");
    console.log("— T : " + nom + " —");
    const s = await ouvrir(navig, { taille: t[1], tactile: t[0] !== "pc", ls: { [CLE]: "1", "myktamap_theme_v1": t[2] } }), p = s.page;
    await p.click(BOUTON);
    await p.waitForTimeout(300);
    await capture(p, nom + "-panneau");
    await p.click(ENTREE);
    await p.waitForTimeout(500);
    await capture(p, nom + "-invite");
    let m = await p.evaluate(MESURE, BANDE), c = await p.evaluate(CONTRASTE, BANDE + " *");
    verif("invite : entière, touchable, lisible", !m.hors.length && !m.petits.length && !c.length, { m: m, c: c });
    await chercher(p);
    await capture(p, nom + "-resultats");
    m = await p.evaluate(MESURE, BANDE);
    c = await p.evaluate(CONTRASTE, BANDE + " *");
    verif("bande de résultats : entière, touchable, lisible", !m.hors.length && !m.petits.length && !c.length, { m: m, c: c });
    const g = await p.evaluate(function (b) {
      const r = document.querySelector(b).getBoundingClientRect(), a = document.querySelector("#map .leaflet-control-attribution").getBoundingClientRect();
      const barre = document.getElementById("kta-refonte-statusbar").getBoundingClientRect();
      const x = document.querySelector(b + " .kta-panneau-close").getBoundingClientRect();
      const av = document.querySelector(b + " .kta-soussol-avert").getBoundingClientRect();
      const outils = document.querySelector("#map .leaflet-top.leaflet-right").getBoundingClientRect();
      return { part: r.height / window.innerHeight, credit: a.width > 0 && Math.abs(a.top - r.bottom) <= 1.5,
        surBarre: Math.abs(a.bottom - barre.top) < 8, avert: av.top >= r.top && av.bottom <= r.bottom + 1,
        outils: outils.bottom <= r.top + 5, large: a.left <= r.left + 1.5, bas: a.bottom, croix: x.top - r.top < 24 && r.right - x.right < 24 };
    }, BANDE);
    verif("bande posée sur le crédit, lui sur la barre d'état, bornée, avertissement en vue, outils au-dessus, croix en haut à droite",
      g.part <= (t[0] === "paysage" ? 0.505 : 0.365) && g.credit && g.surBarre && g.large && g.avert && g.outils && g.croix, g);
    // Le crédit ne change pas de place : fond allumé, bande ouverte puis fermée ; plus haut (deux crédits), rien ne se chevauche.
    const place = await p.evaluate(async function (b) {
      const dire = function (s) { const r = document.querySelector(s).getBoundingClientRect(); return { haut: r.top, bas: r.bottom, droite: r.right }; };
      const attendre = function () { return new Promise(function (ok) { setTimeout(ok, 500); }); }, C = "#map .leaflet-control-attribution";
      window.FondOsmPlan.allumer(); await attendre();
      const ouvert = dire(C), bande = dire(b);
      window.KtaSousSolPlan.fermer(); await attendre();
      const ferme = dire(C);
      window.KtaSousSolPlan.ouvrir(); await attendre();
      window.FondOsmPlan.eteindre(); await attendre();
      return { ouvert: ouvert, bande: bande, ferme: ferme, apres: [dire(b).bas, dire(C).haut] };
    }, BANDE);
    verif("crédit à la même place, bande ouverte ou fermée, sans chevauchement", Math.abs(place.ouvert.bas - place.ferme.bas) < 0.5 &&
      Math.abs(place.ouvert.droite - place.ferme.droite) < 0.5 && Math.abs(place.bande.bas - place.ouvert.haut) <= 1.5 &&
      Math.abs(place.apres[0] - place.apres[1]) <= 1.5, place);
    await cocher(p, "mouvements");
    await p.click(BANDE + " [data-g='replier']");
    await p.waitForTimeout(400);
    verif("repliée : ni avertissement ni puces", !await vu(p, BANDE + " .kta-soussol-avert") && !await vu(p, BANDE + " .kta-soussol-puce"));
    await p.waitForTimeout(300);
    await p.click(".kta-soussol-pt");
    await p.waitForTimeout(600);
    await capture(p, nom + "-fiche");
    c = await p.evaluate(CONTRASTE, ".kta-popup-point *");
    verif("fiche lisible", await vu(p, "[data-soussol-alti]") && !c.length, c);
    await fermer(s);
  }
}

async function jouer(navig) {
  const erreurs = [];
  const fermer = async function (s) { erreurs.push.apply(erreurs, s.etat.erreurs); await s.ctx.close(); };
  for (const partie of [portes, pointsEtFiches, horsLigneEtCalage, resultats, limites, ecrans]) {
    if (process.env.PARTIE && process.env.PARTIE.split(",").indexOf(partie.name) < 0) continue;
    try { await partie(navig, fermer); } catch (e) { verif(partie.name + " interrompu : " + (e && e.stack || e), false); }
  }
  verif("aucune erreur de page ni clé de texte manquante", erreurs.length === 0, erreurs.slice(0, 4));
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
    console.log(problemes.length ? "\n❌ " + problemes.length + " problème(s)" : "\n✅ outil Sous-sol sur le plan");
    process.exit(problemes.length ? 1 : 0);
  }
})();
