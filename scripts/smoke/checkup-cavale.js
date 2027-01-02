#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-cavale.js — checkup (Playwright) de l'add-on Cavale (addons/cavale/), jeu libre à pied de la vue 3D
// =====================================================================
// Sur un plan FICTIF posé en mémoire (grille de galeries, piliers, 12 POI) :
//  - Cavale partout comme un add-on livré : Configuration › Add-ons (allumé par défaut), ConfAdmin, 🎮, cache au
//    premier lancement (manifeste précaché, fichiers du jeu et de la bibliothèque mis en cache en le lançant) ;
//  - porte de contrôle (trop peu de POI, plan sans structures), lancement par 🎮 et confirmation, rendu imposé ;
//  - tir du joueur (poing, pistolet, fusil à pompe), délits et témoin, tir des policiers, vie qui baisse puis remonte,
//    recherche qui monte et retombe (gyrophares), arrestation, repartir (saut de la prise, armes perdues), munitions,
//    voitures et voiture de police au gyrophare, mesures (temps du jeu par image, triangles) ;
//  - retrait et plantage sans trace ;
//  - § 13 à 25 (plan à chatière, sol relevé, eau profonde et jonction) : tronçons roulables, évitement, prendre une
//    voiture (vol), conduite jusqu'à ~70 km/h, chocs et état, passage interdit, passant renversé, accidents, touché
//    visible et pistolet à 2 balles, police qui ne connaît que la dernière place vue, mesures, retrait au volant ;
//  - § 26 à 30 : tableau de bord tenu dans la bande du bas (portrait 390 × 844 et paysage, voyants lus à l'écran),
//    arme d'un agent abattu, trousses de soin, barrages aux crans 4-5, garage pour repeindre ;
//  - § 31 : passants croisés en marchant une minute sur un grand réseau fictif (densité, plafond, genres, apparitions
//    hors de vue à distance de rencontre, bulle), temps du jeu par image à pied (cran 0 et cran 3) ;
//  - § 32 : pression policière par cran (même réseau, délit puis marche, cran tenu) : temps de réaction des crans 1-2,
//    police à 40 m qui monte avec les crans ;
//  - § 33 : sang, corps et victimes (ancien record lu, case « Sang », corps couchés, plafond de 30, écrasé : traînée
//    et pare-brise, détail de fin, record de victimes, case décochée) ; § 34 : coût des corps aux crans 4-5 ;
//  - § 35 : au doigt (vrais touchers, Chromium et WebKit, téléphone, tablette, écran tactile de PC) : chaque bouton
//    sous son centre, Quitter qui ferme, boutons de tir à hauteur de pouce sur tablette, Accélérer au volant.
// Usage : node scripts/smoke/checkup-cavale.js (SMOKE_PORT pour une autre copie) ; KTA_CAVALE_CAPTURES=<dossier> :
// captures à 390 px de l'interface (hors dépôt). KTA_CAVALE_TEL=1 : mesures sous processeur ralenti x4.
// KTA_CAVALE_SEUL=voiture : § 13 à 30 ; KTA_CAVALE_SEUL=suite : § 26 à 30 ; KTA_CAVALE_SEUL=passants : § 31
// (KTA_CAVALE_MARCHE_S : durée de la marche, 60 s ; KTA_CAVALE_PLAN=petit : la petite grille, sans les mesures) ;
// KTA_CAVALE_SEUL=police : § 32 (KTA_CAVALE_PRESSION_S, _N, _V, _DETAIL) ; KTA_CAVALE_SEUL=interface : captures du
// § 12 seules (avec KTA_CAVALE_CAPTURES) ; KTA_CAVALE_SEUL=sang : § 33 ; KTA_CAVALE_SEUL=corps : § 34
// (KTA_CAVALE_PRESSION_S, 20 s par mesure) ; KTA_CAVALE_SEUL=tactile : § 35 (KTA_MOTEURS=chromium pour un seul moteur) ;
// KTA_CAVALE_SEUL=mkmg : § 36, le bouton Quitter de l'autre jeu (mkmg) au doigt ;
// KTA_CAVALE_SEUL=niveau : § 37, changer de niveau sous recherche (la police n'a plus de place connue) ;
// KTA_CAVALE_SEUL=fuite : § 38, dernière étoile qui se vide, bord rouge du côté du tir ;
// KTA_CAVALE_SEUL=records : § 39, durée comptée recherché seulement, ancien record tu, écran de fin ;
// KTA_CAVALE_SEUL=butin : § 40, livraisons, magot, planque ; KTA_CAVALE_SEUL=petit : § 41, 10 POI dans 12 m, niveau à
// 2 et 1 POI, changer de niveau en livrant ; KTA_CAVALE_SEUL=partie : § 42, partie complète puis fermée en route.
// Doc : docs/architecture/addons.md (§ Add-on cavale)
// =====================================================================
"use strict";

const path = require("path");
const fs = require("fs");

const CAPTURES = process.env.KTA_CAVALE_CAPTURES ? path.resolve(process.env.KTA_CAVALE_CAPTURES) : "";
const TEL = process.env.KTA_CAVALE_TEL === "1";
// KTA_CAVALE_SEUL=voiture : seulement les sections des voitures (13 à 25).
const SEUL_VOITURE = process.env.KTA_CAVALE_SEUL === "voiture";
const SEUL_SUITE = process.env.KTA_CAVALE_SEUL === "suite";
const SEUL_PASSANTS = process.env.KTA_CAVALE_SEUL === "passants";
const SEUL_POLICE = process.env.KTA_CAVALE_SEUL === "police";
const FIN_SEULE = { seule: true };
const { chromium } = require("playwright");
const lancerNavigateur = require("./navigateur.js");
const attendre = require("./attendre.js");
const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const LS = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1",
  "myktamap_v3d_qualite_v1": "bas"
};

const problemes = [];
function verifier(c, msg, detail) {
  if (c) console.log("  ✅ " + msg);
  else { problemes.push(msg); console.log("  ❌ " + msg + (detail !== undefined ? " " + JSON.stringify(detail) : "")); }
}

async function page(nav, opts) {
  const ctx = await nav.newContext(Object.assign({ viewport: { width: 1200, height: 800 }, serviceWorkers: "block" },
    opts || {}));
  const pg = await ctx.newPage();
  const erreurs = [];
  pg.on("pageerror", function (e) { erreurs.push(String(e && e.message)); });
  // Une exception du jeu retire la greffe (la vue le dit en console, sans erreur de page) : comptée comme une erreur.
  pg.on("console", function (m) {
    if (/greffe « cavale » retirée \((?!degreffe)/.test(m.text())) erreurs.push(m.text().slice(0, 200));
  });
  await pg.addInitScript(function (l) {
    for (const k in l) { try { localStorage.setItem(k, l[k]); } catch (e) {} }
    try { localStorage.removeItem("myktamap_addons_v1"); localStorage.removeItem("myktamap_cavale_v1"); } catch (e) {}
  }, LS);
  await pg.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await attendre(pg, function () {
    return !!window.PlanRegistry && typeof window.chargerPlanDuRegistre === "function" &&
      window.PlanRegistry.getAll().length > 0 && typeof window._ouvrirLoaderConfig === "function";
  }, 20000);
  await pg.waitForTimeout(1200);
  await pg.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
  return { ctx: ctx, page: pg, erreurs: erreurs };
}

// Configuration › Options › Add-ons (accueil) : noms et cases des add-ons visibles ; group : rubrique montrée.
function lireConfiguration(pg) {
  return pg.evaluate(async function () {
    window._ouvrirLoaderConfig("options");
    for (let i = 0; i < 40 && !document.querySelector("#loaderAddonsListe [data-addon]"); i++) {
      await new Promise(function (ok) { setTimeout(ok, 50); });
    }
    const g = document.getElementById("loaderAddonsGroup");
    const lignes = Array.prototype.slice.call(document.querySelectorAll("#loaderAddonsListe [data-addon]"));
    const r = { rubrique: !!g && g.style.display !== "none", noms: lignes.map(function (l) { return l.dataset.addon; }).join(","),
      titres: lignes.map(function (l) { return l.textContent.trim(); }).join(","),
      coches: lignes.map(function (l) { return l.querySelector("input").checked; }),
      liste: (await window.KtaRegistreAddons.liste()).map(function (m) { return m.nom; }).sort().join(",") };
    window._fermerLoaderConfig();
    return r;
  });
}

async function lireConfAdmin(nav) {
  const t = await page(nav);
  try {
    await t.page.goto(BASE + "/confadmin.html", { waitUntil: "domcontentloaded" });
    await attendre(t.page, function () { return document.querySelectorAll("#caAddonsListe [data-addon]").length >= 1; },
      15000).catch(function () {});
    await t.page.waitForTimeout(500);
    return await t.page.evaluate(function () {
      return Array.prototype.map.call(document.querySelectorAll("#caAddonsListe [data-addon]"), function (l) {
        return l.dataset.addon;
      }).join(",");
    });
  } finally { await t.ctx.close(); }
}

// Plan fictif : grille de galeries (3 est-ouest, 4 nord-sud), piliers dans les cases, 12 POI au bord des galeries.
async function planFictif(pg, nbPoi, sansStructures) {
  await pg.evaluate(function () {
    const tous = window.PlanRegistry.getAll();
    const p = tous.find(function (x) { return /fictif/i.test(x.name || ""); }) || tous[0];
    window.__pret = false;
    Promise.resolve(window.chargerPlanDuRegistre(p.id)).then(function () { window.__pret = true; });
  });
  await attendre(pg, function () { return window.__pret && !!window.map && !!window.PLAN_CONFIG; }, 40000);
  await pg.waitForTimeout(1000);
  await pg.evaluate(function () {
    const m = document.getElementById("kta-session-modal");
    if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
    if (window.getTrackingActif()) window.stopTracking();
    window.getPlanEditionVue3D = function () { return null; };
  });
  await pg.evaluate(function () { return window.ktaChargerVue3D(); });
  await pg.evaluate(function (o) {
    const C = window.APP_CONFIG, sc = C.scale;
    const ox = window.PLAN_CONFIG.plan.imageWidth / 2 / sc, oz = window.PLAN_CONFIG.plan.imageHeight / 2 / sc;
    const P = function (x, z) { return { x: (ox + x) * sc, y: (oz + z) * sc }; };
    const vide = function () { return []; };
    window.getAllEmbeddedRoads = window.getAllEmbeddedZones = window.getAllEmbeddedPoints = vide;
    window.getAllEmbeddedStructures = vide;
    window._currentLoadedPlanId = "cavale-checkup";
    C.multiLevel = false;
    window.__fxP = P;
    window.__fxRel = function (q) { return [+(q.x / sc - ox).toFixed(2), +(q.y / sc - oz).toFixed(2)]; };
    const roads = [];
    // Sommets partagés aux carrefours : le réseau (Pathfinder.buildNetworkGraph) relie les tracés par leurs sommets.
    const xs = [-60, -45, -15, 15, 45, 60], zs = [-20, 0, 20];
    zs.forEach(function (z, i) {
      roads.push({ uid: "rd_cv_h" + i, type: "principal", level: 0, points: xs.map(function (x) { return P(x, z); }) });
    });
    xs.slice(1, 5).forEach(function (x, i) {
      roads.push({ uid: "rd_cv_v" + i, type: "principal", level: 0, points: zs.map(function (z) { return P(x, z); }) });
    });
    window.setRoads(roads);
    const st = [];
    if (!o.sansStructures) {
      [-30, 0, 30].forEach(function (cx) {
        [-10, 10].forEach(function (cz, j) {
          st.push({ uid: "st_cv_" + cx + "_" + j, type: "pilier-2", level: 0,
            points: [P(cx - 4, cz - 3), P(cx + 4, cz - 3), P(cx + 4, cz + 3), P(cx - 4, cz + 3)] });
        });
      });
    }
    window.setStructures(st);
    window.setZones([]);
    const lieux = [[-55, -18.5], [-30, -18.5], [-5, -18.5], [25, -18.5], [55, -18.5], [-55, 1.5], [-30, 1.5],
      [30, 1.5], [55, 1.5], [-30, 18.5], [5, 18.5], [40, 18.5]];
    window.setEditorPoints(lieux.slice(0, o.nb).map(function (l, i) {
      return Object.assign({ id: "pt_cv_" + i, uid: "pt_cv_" + i, nom: "Point fictif " + (i + 1), level: 0, tags: ["info"],
        updatedAt: 1000 }, P(l[0], l[1]));
    }));
    if (window.KtaGalerie) window.KtaGalerie.invalider();
    if (window.RoadGraph) window.RoadGraph.invalidate();
  }, { nb: nbPoi, sansStructures: !!sansStructures });
}

// commandes : "pave" (défaut) ou "joystick" (celles d'un téléphone ou d'une tablette sans souris).
async function ouvrir3D(pg, commandes) {
  await pg.evaluate(async function (commandes) {
    const K = window.KtaVue3D, d = window.__fxP(0, 0);
    if (K.etat().ouvert) await K.fermer();
    window.setPlanRenduVue3D(null, "mixte");
    await K.ouvrir({ depart: { x: d.x, y: d.y, cap: 90, niveau: 0 }, commandes: commandes });
    for (let i = 0; i < 40; i++) await new Promise(function (ok) { requestAnimationFrame(ok); });
  }, commandes || "pave");
}

// 🎮 de la tuile ⚙️ → « addons » ; rend true si le bouton était montré et a été touché.
function toucherManette(pg) {
  return pg.evaluate(async function () {
    const q = function (s) { return document.querySelector("#kta-vue3d " + s); };
    const pause = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
    q('[data-v3d="reglages"]').click();
    await pause(200);
    const b = q('[data-v3d="addons"]');
    if (!b || !b.getClientRects().length) { q('[data-v3d="reglages"]').click(); return false; }
    b.click();
    return true;
  });
}

// 🎮 en bas du volet Vue de la tuile ⚙️, à côté de Capturer ; la tuile est refermée.
function manettePres(pg) {
  return pg.evaluate(async function () {
    const q = function (s) { return document.querySelector("#kta-vue3d " + s); };
    q('[data-v3d="reglages"]').click();
    await new Promise(function (ok) { setTimeout(ok, 200); });
    const c = q('[data-v3d="capturer"]'), b = q('[data-v3d="addons"]');
    const r = { pres: !!b && b.parentNode === c.parentNode && !!b.closest('[data-volet="vue"]'),
      montre: !!b && b.getClientRects().length > 0 };
    q('[data-v3d="reglages"]').click();
    return r;
  });
}

async function texteAlerte(pg) {
  await attendre(pg, function () { return !!document.getElementById("kta-confirm-oui"); }, 8000).catch(function () {});
  return pg.evaluate(function () {
    const b = document.getElementById("kta-confirm-oui");
    if (!b) return "";
    const boite = b.closest("[role=dialog]") || b.parentNode.parentNode;
    const t = boite ? boite.textContent : "";
    b.click();
    return t;
  });
}

const pause = function (pg, ms) { return pg.waitForTimeout(ms); };

// Plan fictif des voitures : la grille, plus une chatière sur le tracé du sud-est (x 15 → 45, z 20), un sol relevé
// sur le tracé du nord-ouest (x −45 → −15, z −20), une eau profonde sur le tracé x 45 (z −20 → 0), une jonction au
// bout est (60, 20) → (75, 20), un POI Véhicule ; sansRoute : une eau profonde couvre tout (aucun tronçon roulable).
async function planVoitures(pg, sansRoute) {
  await planFictif(pg, 12);
  await pg.evaluate(function (sansRoute) {
    const P = window.__fxP, rect = function (x0, z0, x1, z1) { return [P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1)]; };
    const roads = window.getRoads().filter(function (r) { return r.type !== "itinerary"; });
    roads.push({ uid: "rd_cv_jn", type: "jonction", level: 0, fromLevel: 0, toLevel: 0,
      points: [P(60, 20), P(68, 20), P(75, 20)] });
    window.setRoads(roads);
    const zones = [{ uid: "zn_cv_masse", type: "masse-sol", level: 0, comble: 0.5, points: rect(-31, -22, -26, -18) },
      { uid: "zn_cv_eau", type: "eau", level: 0, profondeurEau: "profonde", points: rect(43, -13, 47, -9) }];
    if (sansRoute) {
      zones.push({ uid: "zn_cv_tout", type: "eau", level: 0, profondeurEau: "profonde",
        points: rect(-80, -40, 90, 40) });
    }
    window.setZones(zones);
    window.setEditorPoints(window.getEditorPoints().concat([
      Object.assign({ id: "pt_cv_ch", uid: "pt_cv_ch", nom: "Chatière fictive", level: 0, tags: ["chatiere"],
        hauteurLibre: 0.6, updatedAt: 1000 }, P(30, 20.5)),
      Object.assign({ id: "pt_cv_vh", uid: "pt_cv_vh", nom: "Véhicule fictif", level: 0, tags: ["vehicule"],
        updatedAt: 1000 }, P(-52, 2.6)),
      // Garage : un POI du tag des garages près d'un tronçon roulable, un autre près du seul tracé à chatière.
      Object.assign({ id: "pt_cv_ga", uid: "pt_cv_ga", nom: "Garage fictif", level: 0, tags: ["epure"],
        updatedAt: 1000 }, P(-30, 22)),
      Object.assign({ id: "pt_cv_gb", uid: "pt_cv_gb", nom: "Garage fictif 2", level: 0, tags: ["epure"],
        updatedAt: 1000 }, P(30, 22))]));
    if (window.KtaGalerie) window.KtaGalerie.invalider();
    if (window.RoadGraph) window.RoadGraph.invalidate();
    window.dispatchEvent(new CustomEvent("kta:donneesPlanChange"));
  }, !!sansRoute);
}

async function lancerPartie(pg) {
  const charge = await pg.evaluate(function () { return !!(window.KtaAddons && window.KtaAddons.cavale); });
  if (!charge) await toucherManette(pg);
  await pg.evaluate(async function (charge) {
    const w = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
    if (charge) window.KtaAddons.cavale.lancer();
    for (let i = 0; i < 120 && !document.getElementById("kta-confirm-oui"); i++) await w(50);
    document.getElementById("kta-confirm-oui").click();
    for (let i = 0; i < 80 && !window.KtaAddons.cavale.etat().partie; i++) await w(50);
  }, charge);
  await pg.waitForTimeout(900);
}

// Dans la page : outils des sections voiture (prendre une voiture en (x, z) fictifs, cap en radians).
function outils() {
  const S = window.KtaAddons.cavale.essai, K = window.KtaVue3D;
  const et = function () { return window.KtaAddons.cavale.etat(); };
  const w = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
  const C = { S: S, K: K, et: et, w: w, rel: window.__fxRel, P: window.__fxP };
  C.descendre = async function () {
    S.commande(null);
    if (et().conduite.auVolant) { S.vitesse(0); await w(60); S.voiture(); await w(60); }
  };
  C.prendre = async function (x, z, cap) {
    await C.descendre();
    S.viderTout();
    const q = C.P(x, z);
    K.placer(q.x, q.y, cap * 180 / Math.PI + 90);
    await w(80);
    S.poserA("voiturePoi", q.x, q.y, { cap: cap });
    await w(120);
    S.voiture();
    await w(120);
    return et().conduite.auVolant;
  };
  window.__cv = C;
  // Une voiture qui roule (civile) de la liste du monde.
  window.__roulante = function (liste) {
    return liste.find(function (x) { return !x.police && (x.etat === "route" || x.etat === "choc"); });
  };
}

async function sectionsVoiture(nav) {
  const t = await page(nav);
  const pg = t.page;
  try {
    // ── 13. Tronçons roulables (règles de l'itinéraire) ; plan sans tronçon roulable = aucune voiture ──
    console.log("Cavale — 13. tronçons roulables");
    await planVoitures(pg, true);
    await ouvrir3D(pg);
    await lancerPartie(pg);
    await pg.evaluate(outils);
    const sans = await E(pg, async function () {
      const C = window.__cv;
      C.S.niveau(3); C.S.precisionPolice(0);
      await C.w(4500);
      const m = C.et().monde;
      const r = { roulables: m.roulables, voitures: m.voitures, police: m.voituresPolice, garees: m.garees,
        prenable: C.et().prenable, policiers: m.policiers };
      C.S.precisionPolice(null);
      window.KtaAddons.cavale.quitter();
      return r;
    });
    verifier(sans.roulables === 0 && sans.voitures === 0 && sans.police === 0 && sans.garees === 0 &&
      sans.prenable === null && sans.policiers >= 1, "plan sans tronçon roulable (eau profonde partout) : aucune " +
      "voiture (ni civile, ni police, ni POI repris), la police vient à pied", sans);

    await planVoitures(pg, false);
    await ouvrir3D(pg);
    await lancerPartie(pg);
    await pg.evaluate(outils);
    const rt = await E(pg, function () {
      const C = window.__cv, R = C.S.routes();
      const rel = function (k) { return C.rel({ x: R.noeuds[k][0], y: R.noeuds[k][1] }); };
      const paires = R.interdit.map(function (k) { return k.split("|").map(function (i) { return rel(+i); }); });
      const a = function (x0, z0, x1, z1) {
        const ok = function (q, x, z) { return Math.abs(q[0] - x) < 0.6 && Math.abs(q[1] - z) < 0.6; };
        return paires.some(function (pr) {
          return (ok(pr[0], x0, z0) && ok(pr[1], x1, z1)) || (ok(pr[0], x1, z1) && ok(pr[1], x0, z0));
        });
      };
      return { aretes: R.aretes, refus: R.refus, chatiere: a(15, 20, 45, 20), bas: a(-45, -20, -15, -20),
        eau: a(45, -20, 45, 0), jonction: a(60, 20, 68, 20), libre: a(-15, 0, 15, 0), garees: C.et().monde.garees };
    });
    verifier(rt.chatiere && rt.bas && rt.eau && rt.jonction && !rt.libre && rt.aretes > 10 && rt.refus.chatiere >= 1 &&
      rt.refus.bas >= 1 && rt.refus.eau >= 1 && rt.refus.jonction >= 1, "tronçons roulables : tracé à chatière, sol " +
      "relevé sous 2 m, eau profonde et jonction exclus ; " + rt.aretes + " tronçons roulables", rt);
    verifier(rt.garees === 1, "POI Véhicule repris par le jeu (une voiture garée à sa place)", rt);

    // ── 14. Les voitures ne passent jamais par la chatière ──────────────────────────────────────────
    const ch = await E(pg, async function () {
      const C = window.__cv, S = C.S;
      S.seul(true); S.viderTout(); S.niveau(0);
      const q0 = C.P(4, 20), q1 = C.P(15, 20), q2 = C.P(-20, 0), q3 = C.P(-15, 0);
      S.poserA("voiture", q0.x, q0.y, { vx: q1.x, vy: q1.y });
      S.poserA("voiture", q2.x, q2.y, { vx: q3.x, vy: q3.y });
      const interdit = new Set(S.routes().interdit), pris = [];
      let dansChatiere = 0, n = 0, maxX = -1e9;
      for (let i = 0; i < 140; i++) {
        await C.w(100);
        C.et().monde.vehicules.forEach(function (v) {
          if (v.police || v.etat === "joueur" || v.etat === "poi") return;
          if (v.prec !== null && v.noeud !== null && v.prec >= 0 && v.noeud >= 0) {
            const k = v.prec < v.noeud ? v.prec + "|" + v.noeud : v.noeud + "|" + v.prec;
            if (interdit.has(k)) pris.push(k);
          }
          const r = C.rel(v);
          if (Math.abs(r[1] - 20) < 2.5 && r[0] > 17 && r[0] < 43) dansChatiere++;
          if (Math.abs(r[1] - 20) < 2.5) maxX = Math.max(maxX, r[0]);
          n++;
        });
      }
      S.seul(false);
      return { pris: pris.slice(0, 5), dansChatiere: dansChatiere, echantillons: n, maxX: +maxX.toFixed(1) };
    });
    verifier(ch.pris.length === 0 && ch.dansChatiere === 0 && ch.echantillons > 200, "14 s de circulation (une " +
      "voiture lancée vers la chatière) : jamais un tronçon interdit, jamais dans la chatière (x max sur ce tracé : " +
      ch.maxX + ")", ch);

    // ── 15. Évitement : un agent sur le tracé, puis le joueur devant ────────────────────────────────
    console.log("Cavale — 15. évitement, prendre une voiture");
    const ev = await E(pg, async function () {
      const C = window.__cv, S = C.S, K = C.K, sc = window.APP_CONFIG.scale;
      S.seul(true); S.viderTout(); S.niveau(0); S.pietonsFiges(true);
      const pj = C.P(-30, 5);
      K.placer(pj.x, pj.y, 270);
      const pa = C.P(-30, 0);
      S.poserA("policier", pa.x, pa.y);
      const q = C.P(-44, 0), vers = C.P(-15, 0);
      S.poserA("voiture", q.x, q.y, { vx: vers.x, vy: vers.y });
      let dMin = Infinity, depasse = false, decalMax = 0;
      const dist = function (v) {
        const c = Math.cos(v.cap), s = Math.sin(v.cap), rx = (pa.x - v.x) / sc, ry = (pa.y - v.y) / sc;
        return Math.hypot(Math.max(0, Math.abs(rx * c + ry * s) - 1.6), Math.max(0, Math.abs(-rx * s + ry * c) - 0.7));
      };
      for (let i = 0; i < 90 && !depasse; i++) {
        await C.w(100);
        const v = window.__roulante(C.et().monde.vehicules);
        if (!v) continue;
        dMin = Math.min(dMin, dist(v));
        decalMax = Math.max(decalMax, Math.abs(v.decal));
        if (C.rel(v)[0] > -26) depasse = true;
      }
      const agent = C.et().monde.liste.find(function (x) { return x.type === "policier"; });
      const r1 = { dMin: +dMin.toFixed(2), depasse: depasse, decalMax: decalMax, agentVivant: !!agent && !agent.mort };
      // Le joueur devant : la voiture freine et attend (jamais d'écart pour lui).
      const v0 = window.__roulante(C.et().monde.vehicules);
      const devant = { x: v0.x + Math.cos(v0.cap) * 9 * sc, y: v0.y + Math.sin(v0.cap) * 9 * sc };
      K.placer(devant.x, devant.y, 270);
      await C.w(3500);
      const v = window.__roulante(C.et().monde.vehicules);
      const d = v ? Math.hypot(v.x - devant.x, v.y - devant.y) / sc : null;
      return { r1: r1, r2: { d: d === null ? null : +d.toFixed(2), vitesse: v ? v.vitesse : null, id: v ? v.id : null,
        decal: v ? v.decal : null } };
    });
    verifier(ev.r1.depasse && ev.r1.dMin > 0.15 && ev.r1.decalMax > 0.5 && ev.r1.agentVivant, "évitement : la " +
      "voiture s'écarte (" + ev.r1.decalMax.toFixed(2) + " m) et passe l'agent sans le toucher (au plus près " +
      ev.r1.dMin + " m de la caisse)", ev.r1);
    verifier(ev.r2.d !== null && ev.r2.d > 2.2 && ev.r2.d < 6 && Math.abs(ev.r2.vitesse) < 0.3,
      "le joueur à pied devant : la voiture freine et attend devant lui (" + ev.r2.d + " m)", ev.r2);

    // ── 16. Prendre la civile arrêtée (vol, conducteur témoin), Monter / Descendre ──────────────────
    const vol = await E(pg, async function () {
      const C = window.__cv, K = C.K, sc = window.APP_CONFIG.scale;
      const v = window.__roulante(C.et().monde.vehicules);
      const pj = { x: v.x + Math.cos(v.cap) * 2.6 * sc, y: v.y + Math.sin(v.cap) * 2.6 * sc };
      K.placer(pj.x, pj.y, 270);
      await C.w(300);
      const avant = { prenable: C.et().prenable, bouton: C.et().vue.voiture, id: v.id };
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE", key: "e", bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyE", key: "e", bubbles: true }));
      await C.w(300);
      const e1 = C.et(), vis = function (s) {
        const el = document.querySelector("#kta-vue3d " + s);
        return !!el && el.getClientRects().length > 0 && getComputedStyle(el).display !== "none";
      };
      const apres = { auVolant: e1.conduite.auVolant, voiture: e1.conduite.voiture, niveau: e1.niveau, vols: e1.vols,
        reactionDans: e1.reactionDans,
        bouton: e1.vue.voiture, volant: e1.vue.volant, tirer: e1.vue.tirer, viseur: e1.vue.viseur,
        tableau: e1.conduite.tableau, voyants: e1.conduite.voyants,
        commandesVue: vis(".kta-v3d-stick-zone") || vis(".kta-v3d-pad"),
        fuite: e1.monde.liste.some(function (o) { return o.type === "passant" && o.etat === "fuite" && o.temoin; }) };
      await C.w(3400);
      const e15 = C.et(), temoin = e15.niveau, temoinReaction = e15.reactionDans;
      document.querySelector(".cavale-monter").click();
      await C.w(300);
      const e2 = C.et();
      const sortie = { auVolant: e2.conduite.auVolant, bouton: e2.vue.voiture, prenable: e2.prenable,
        viseur: e2.vue.viseur, garee: e2.monde.vehicules.find(function (x) { return x.id === avant.id; }),
        commandesVue: vis(".kta-v3d-pad") };
      document.querySelector(".cavale-monter").click();
      await C.w(300);
      const e3 = C.et();
      return { avant: avant, apres: apres, temoin: temoin, temoinReaction: temoinReaction, sortie: sortie,
        remonte: { auVolant: e3.conduite.auVolant, vols: e3.vols } };
    });
    verifier(vol.avant.prenable === vol.avant.id && vol.avant.bouton === "Monter",
      "civile arrêtée devant le joueur, à moins de 2 m : bouton « Monter »", vol.avant);
    verifier(vol.apres.auVolant && vol.apres.voiture === vol.avant.id && vol.apres.niveau === 1 &&
      vol.apres.vols === 1 && vol.apres.fuite, "touche E : au volant, voler = cran 1, le conducteur descend et fuit " +
      "(témoin)", vol.apres);
    verifier(vol.apres.bouton === "Descendre" && vol.apres.volant && !vol.apres.tirer && !vol.apres.viseur &&
      vol.apres.tableau && vol.apres.voyants === 4 && !vol.apres.commandesVue, "au volant : « Descendre », " +
      "joystick-volant, ni Tirer ni viseur, tableau de bord sur la caméra (4 voyants), commandes de la vue retirées",
      vol.apres);
    verifier(vol.temoin === 1, "le conducteur volé prévient la police 3 s plus tard sans monter le cran (reste 1)",
      vol);
    verifier(vol.apres.reactionDans > 9 && vol.apres.reactionDans <= 10 && vol.temoinReaction > 5.5 &&
      vol.temoinReaction < 7, "temps de réaction : au cran 1, la police n'apparaît que 10 s après le vol (" +
      vol.apres.reactionDans + " s, puis " + vol.temoinReaction + " s après le témoin)", vol);
    verifier(!vol.sortie.auVolant && vol.sortie.bouton === "Monter" && vol.sortie.prenable === vol.avant.id &&
      vol.sortie.viseur && vol.sortie.garee && vol.sortie.garee.etat === "abandonnee" && vol.sortie.garee.visible &&
      vol.sortie.commandesVue, "Descendre : à pied à côté, la voiture reste là (abandonnée, prenable), commandes de " +
      "la vue revenues", vol.sortie);
    verifier(vol.remonte.auVolant && vol.remonte.vols === 1, "remonter dans sa voiture n'est pas un nouveau vol",
      vol.remonte);

    await sectionsConduite(t);
  } finally { await t.ctx.close(); }
  if (CAPTURES) await capturesVoiture(nav);
}

async function sectionsConduite(t) {
  const pg = t.page;
  // ── 17. Conduite : accélération progressive jusqu'à ~70 km/h, champ de vue, frein ─────────────────
  console.log("Cavale — 17. conduite, chocs, passages interdits");
  const acc = await E(pg, async function () {
    const C = window.__cv, S = C.S;
    S.niveau(0); S.pietonsFiges(false);
    const ok = await C.prendre(-58, 0, 0);
    const fov0 = C.et().conduite.fov0;
    S.commande({ gaz: 1 });
    const v = [], t0 = performance.now();
    let fovMax = 0;
    for (let i = 0; i < 36; i++) {
      await C.w(250);
      const c = C.et().conduite;
      v.push([+((performance.now() - t0) / 1000).toFixed(2), c.vitesse]);
      fovMax = Math.max(fovMax, c.fov);
      if (C.rel(C.K.etat().pos)[0] > 40) break;
    }
    S.commande({ frein: 1 });
    for (let i = 0; i < 60 && C.et().conduite.vitesse > 0.05; i++) await C.w(50);
    S.commande(null);
    await C.w(300);
    const arret = C.et().conduite;
    return { ok: ok, v: v, fov0: fov0, fovMax: fovMax, arret: { vitesse: arret.vitesse, fov: arret.fov },
      x: C.rel(C.K.etat().pos)[0] };
  });
  const vs = acc.v.map(function (x) { return x[1]; }), vmaxVu = Math.max.apply(null, vs.concat([0]));
  const a1 = acc.v.find(function (x) { return x[0] >= 1; });
  const croissant = vs.every(function (x, i) { return !i || x >= vs[i - 1] - 0.05; });
  console.log("  ℹ️ vitesses (s, m/s) : " + JSON.stringify(acc.v.filter(function (x, i) { return i % 4 === 0; })));
  verifier(acc.ok && croissant && a1 && a1[1] < 7 && vmaxVu > 17.5 && vmaxVu <= 19.45, "gaz tenu : la vitesse monte " +
    "progressivement (" + (a1 ? a1[1].toFixed(1) : "?") + " m/s à 1 s) jusqu'à " + (vmaxVu * 3.6).toFixed(0) +
    " km/h, jamais au-delà de 70 km/h", acc);
  verifier(acc.fovMax > acc.fov0 + 6 && Math.abs(acc.arret.vitesse) < 0.1 && acc.arret.fov < acc.fov0 + 0.5,
    "champ de vue élargi avec la vitesse (" + acc.fov0 + "° → " + acc.fovMax.toFixed(1) + "°), rendu à l'arrêt ; " +
    "frein", acc);
  const phares = await E(pg, async function () {
    const C = window.__cv, l = function () {
      const e = C.K.etat(); return [e.eclairage.active.intensite, e.portee.distance]; };
    await C.prendre(-58, 0, 0);
    const r = { volant: l() };
    await C.descendre();
    r.pied = C.et().conduite.auVolant === false && l();
    return r;
  });
  verifier(phares.volant.join() === "190,60" && phares.pied && phares.pied.join() === "100,40",
    "phares : 190 % et 60 m au volant, lampe d'usine (100 %, 40 m) en descendant", phares);

  // ── 18. Chocs : un gros choc ôte un palier, un frottement rien ────────────────────────────────────
  const chq = await E(pg, async function () {
    const C = window.__cv, S = C.S;
    await C.prendre(30, 0.5, Math.PI / 2);
    S.vitesse(10);
    await C.w(1200);
    const g = C.et().conduite;
    await C.w(800);
    S.vitesse(1.2); S.commande({ gaz: 0.05 });
    await C.w(1500);
    S.commande(null);
    const f = C.et().conduite;
    await C.prendre(-58, 0, 0);
    S.degats(1);
    S.vitesse(30); S.commande({ gaz: 1 });
    await C.w(80);
    const plafond = C.et().conduite.vitesse;
    S.commande(null); S.vitesse(0);
    return { gros: { chocs: g.chocs, degats: g.degats, vMax: g.vMax, voyants: g.voyants },
      frottement: { chocs: f.chocs, degats: f.degats }, plafond: plafond };
  });
  verifier(chq.gros.chocs === 1 && chq.gros.degats === 1 && Math.abs(chq.gros.vMax - 19.4 * 0.8) < 0.05 &&
    chq.gros.voyants === 3, "choc contre un pilier à 36 km/h : un palier d'état (vitesse max " +
    (chq.gros.vMax * 3.6).toFixed(0) + " km/h, 3 voyants sur 4)", chq);
  verifier(chq.frottement.degats === 1 && chq.plafond <= chq.gros.vMax + 0.01 && chq.plafond > 10,
    "frottement lent contre le pilier : sans suite ; la vitesse reste sous la nouvelle vitesse max", chq);

  // ── 19. Passages interdits pour la voiture du joueur : chatière, sol relevé, eau profonde ─────────
  const bar = await E(pg, async function () {
    const C = window.__cv, S = C.S, out = {};
    const essai = async function (nom, x, z, cap, cible) {
      await C.prendre(x, z, cap);
      S.commande({ gaz: 1 });
      await C.w(4200);
      const c = C.et().conduite, r = C.rel(C.K.etat().pos);
      S.commande(null);
      out[nom] = { barrage: c.barrage, degats: c.degats, vitesse: c.vitesse,
        reste: +Math.hypot(r[0] - cible[0], r[1] - cible[1]).toFixed(2) };
    };
    await essai("chatiere", 2, 20, 0, [30, 20]);
    await essai("bas", -58, -20, 0, [-31, -20]);
    await essai("eau", 45, 15, -Math.PI / 2, [45, -9]);
    return out;
  });
  verifier(bar.chatiere.barrage === "chatiere" && bar.chatiere.degats === 0 && bar.chatiere.reste > 1.6 &&
    bar.bas.barrage === "bas" && bar.bas.degats === 0 && bar.bas.reste > 1 &&
    bar.eau.barrage === "eau" && bar.eau.degats === 0 && bar.eau.reste > 1,
    "voiture du joueur arrêtée au bord d'une chatière, d'un sol relevé et d'une eau profonde, sans choc", bar);

  // ── 20. Passant renversé ─────────────────────────────────────────────────────────────────────────
  const ren = await E(pg, async function () {
    const C = window.__cv, S = C.S;
    await C.prendre(-58, 0, 0);
    S.niveau(0); S.pietonsFiges(true);
    const q = C.P(-49, 0.3);
    S.poserA("passant", q.x, q.y);
    S.vitesse(8); S.commande({ gaz: 0.5 });
    await C.w(1500);
    S.commande({ frein: 1 });
    await C.w(1200);
    S.commande(null);
    const e = C.et();
    S.pietonsFiges(false);
    return { morts: e.monde.morts, renverses: e.renverses, niveau: e.niveau };
  });
  verifier(ren.morts === 1 && ren.renverses === 1 && ren.niveau >= 1, "passant renversé : tué (tombe, reste couché), " +
    "même délit qu'à pied (cran " + ren.niveau + ")", ren);

  // ── 21. Accidents : police = agent touché (+ 1), civile sans témoin = rien ────────────────────────
  const acci = await E(pg, async function () {
    const C = window.__cv, S = C.S;
    await C.prendre(-58, 0, 0);
    S.niveau(1);
    const q = C.P(-44, 0);
    S.poserA("voiturePolice", q.x, q.y, { cap: 0 });
    const n0 = C.et().niveau, a0 = C.et().accidents;
    S.vitesse(10); S.commande({ gaz: 0.6 });
    await C.w(1500);
    S.commande(null); S.vitesse(0);
    const e1 = C.et(), pol = e1.monde.vehicules.find(function (x) { return x.police; });
    const police = { avant: n0, apres: e1.niveau, accidents: e1.accidents - a0, degats: e1.conduite.degats,
      policeDegats: pol ? pol.degats : null };
    await C.prendre(-58, 0, 0);
    S.niveau(0);
    const q2 = C.P(-44, 0);
    S.poserA("voiturePoi", q2.x, q2.y, { cap: 0 });
    const a1 = C.et().accidents;
    S.vitesse(10); S.commande({ gaz: 0.6 });
    await C.w(1500);
    S.commande(null); S.vitesse(0);
    await C.w(3500);
    const e2 = C.et(), civ = e2.monde.vehicules.find(function (x) { return x.etat === "poi"; });
    return { police: police, civile: { niveau: e2.niveau, accidents: e2.accidents - a1, degats: civ ? civ.degats : null,
      pousse: civ ? +(C.rel(civ)[0] + 44).toFixed(2) : null } };
  });
  verifier(acci.police.accidents >= 1 && acci.police.apres === acci.police.avant + 1 && acci.police.degats >= 1 &&
    acci.police.policeDegats >= 1, "accident avec une voiture de police à 36 km/h : choc, dégâts des deux côtés, " +
    "+ 1 cran (agent touché)", acci.police);
  verifier(acci.civile.accidents >= 1 && acci.civile.niveau === 0 && acci.civile.degats >= 1 &&
    acci.civile.pousse > 0.2, "accident avec une voiture civile sans témoin : repoussée et abîmée, pas de délit",
    acci.civile);

  // ── 22. Touché visible, pistolet à 2 balles, viseur ───────────────────────────────────────────────
  console.log("Cavale — 22. touché, pistolet, viseur");
  const tir = await E(pg, async function () {
    const C = window.__cv, S = C.S, K = C.K, sc = window.APP_CONFIG.scale;
    await C.descendre();
    S.viderTout(); S.niveau(0); S.pietonsFiges(true);
    const pj = C.P(-10, 0);
    K.placer(pj.x, pj.y, 90);
    await C.w(150);
    const viseur = C.et().vue.viseur;
    S.munitions("pistolet", 12, 12); S.arme("pistolet");
    const pa = C.P(0, 0);
    S.poserA("policier", pa.x, pa.y);
    await C.w(100);
    S.tirer(); await C.w(40);
    const a = C.et(), o = a.monde.liste.find(function (x) { return x.type === "policier"; });
    const un = { pv: o.pv, mort: o.mort, clignote: o.clignote, recul: +((o.x - pa.x) / sc).toFixed(2),
      touche: a.vue.touche };
    await C.w(400);
    S.tirer(); await C.w(60);
    const b = C.et(), o2 = b.monde.liste.find(function (x) { return x.type === "policier"; });
    S.pietonsFiges(false);
    return { viseur: viseur, un: un, deux: { mort: !!o2 && o2.mort, tirs: b.tirs },
      degats: S.REGLES.armes.pistolet.degats };
  });
  verifier(tir.viseur, "viseur discret au centre de l'écran, à pied", tir);
  verifier(tir.un.pv === 1 && !tir.un.mort && tir.un.clignote && tir.un.recul > 0.2 && tir.un.touche,
    "pistolet sur un policier à 10 m : touché (2 points), il clignote et recule de " + tir.un.recul +
    " m, repère « touché » au centre", tir.un);
  verifier(tir.deux.mort && tir.degats === 2, "deuxième balle : le policier (3 points) tombe", tir.deux);

  // ── 22 bis. Prendre une voiture de police, ses agents abattus ───────────────────────────────────────
  const vp = await E(pg, async function () {
    const C = window.__cv, S = C.S, K = C.K;
    await C.descendre();
    S.viderTout(); S.seul(true); S.figer(false); S.pietonsFiges(true); S.precisionPolice(0); S.niveau(2);
    const v = C.P(-52, 0), pj = C.P(-52, 1.8);
    K.placer(pj.x, pj.y, 90); await C.w(100);
    S.poserA("voiturePolice", v.x, v.y, { cap: 0, etat: "approche" });
    await C.w(500);
    const lire = function () { return C.et().monde.vehicules.find(function (x) { return x.etat === "garee" || x.etat === "joueur" || x.etat === "abandonnee"; }); };
    const agents = function () { return C.et().monde.liste.filter(function (o) { return o.type === "policier" && !o.mort; }); };
    const garde = { agents: agents().length, etat: (lire() || {}).etat, prenable: C.et().prenable };
    S.abattreTous("policier"); await C.w(300);
    S.connue(C.P(45, 20).x, C.P(45, 20).y);
    await C.w(5500);
    const libre = { agents: agents().length, voiture: lire(), prenable: C.et().prenable };
    S.voiture(); await C.w(300);
    const dedans = { auVolant: C.et().conduite.auVolant, voiture: lire(), gyrophare: C.et().monde.gyrophare };
    S.voiture(); await C.w(300);
    const dehors = lire();
    S.viderTout(); S.pietonsFiges(false); S.seul(false); S.precisionPolice(null); S.niveau(0);
    return { garde: garde, libre: libre, dedans: dedans, dehors: dehors };
  });
  verifier(vp.garde.agents === 2 && vp.garde.etat === "garee" && !vp.garde.prenable, "voiture de police gardée par ses " +
    "deux agents : pas prenable", vp.garde);
  verifier(vp.libre.agents === 0 && vp.libre.voiture && vp.libre.prenable === vp.libre.voiture.id, "agents abattus : elle " +
    "reste là (même si la police cherche ailleurs) et devient prenable", vp.libre);
  verifier(vp.dedans.auVolant && vp.dedans.voiture && !vp.dedans.voiture.police && !vp.dedans.gyrophare && vp.dehors &&
    vp.dehors.etat === "abandonnee", "au volant de la voiture de police, gyrophare éteint ; laissée, elle reste là", vp);

  // ── 23. Se faire oublier : la police va à la dernière place vue, fouille, se disperse ────────────
  console.log("Cavale — 23. la police ne connaît que la dernière place vue");
  const oubli = await E(pg, async function () {
    const C = window.__cv, S = C.S, K = C.K, sc = window.APP_CONFIG.scale;
    S.viderTout(); S.seul(true); S.precisionPolice(0);
    const pj = C.P(50, 18);
    K.placer(pj.x, pj.y, 0);
    await C.w(200);
    S.niveau(2);
    const k = C.P(-45, -20);
    S.connue(k.x, k.y);
    S.poserA("policier", C.P(-52, -20).x, C.P(-52, -20).y);
    S.poserA("policier", C.P(-45, -6).x, C.P(-45, -6).y);
    const pv = C.P(-60, 20);
    S.poserA("voiturePolice", pv.x, pv.y, { cap: 0, etat: "approche" });
    // 🩸 Garée loin du joueur et hors de sa vue, la voiture est retirée à l'image de pensée suivante (voitures.js >
    // _rouler : une autre viendra plus près) : l'état « garee » ne dure qu'une image de pensée (≈ 70 ms), qu'une
    // lecture toutes les 250 ms manque souvent. Le dépôt se prouve par les agents qu'elle laisse (seul : aucun autre
    // n'apparaît), à leur première lecture.
    const avant = {};
    C.et().monde.liste.forEach(function (o) { avant[o.id] = true; });
    let dJoueurMin = Infinity, dConnueMax = 0, vu = false, voitureMin = Infinity, garee = false;
    const etats = {}, deposes = [];
    for (let i = 0; i < 60; i++) {
      await C.w(250);
      const m = C.et().monde;
      m.liste.forEach(function (o) {
        if (o.type !== "policier" || o.mort) return;
        dJoueurMin = Math.min(dJoueurMin, Math.hypot(o.x - pj.x, o.y - pj.y) / sc);
        dConnueMax = Math.max(dConnueMax, Math.hypot(o.x - k.x, o.y - k.y) / sc);
        vu = vu || o.voit;
        etats[o.etat] = true;
        if (!avant[o.id]) { avant[o.id] = true; deposes.push(+(Math.hypot(o.x - k.x, o.y - k.y) / sc).toFixed(1)); }
      });
      const v = m.vehicules.find(function (x) { return x.police; });
      if (v) {
        voitureMin = Math.min(voitureMin, Math.hypot(v.x - k.x, v.y - k.y) / sc);
        garee = garee || v.etat === "garee";
      }
    }
    const connue = C.et().monde.connue;
    S.horsDeVue(20 + 10 * 2 + 1); await C.w(400);
    S.horsDeVue(20 + 10 * 1 + 1); await C.w(400);
    const zero = C.et().niveau;
    S.seul(false); S.precisionPolice(null);
    return { dJoueurMin: +dJoueurMin.toFixed(1), dConnueMax: +dConnueMax.toFixed(1), vu: vu, etats: Object.keys(etats),
      voitureMin: +voitureMin.toFixed(1), garee: garee, deposes: deposes, deposerM: window.KtaAddons.cavaleVoitures
        .REGLES.deposerM, connue: connue ? C.rel(connue) : null, zero: zero };
  });
  verifier(!oubli.vu && oubli.dJoueurMin > 45 && oubli.dConnueMax < 42 && oubli.etats.indexOf("fouille") >= 0 &&
    !!oubli.connue && Math.abs(oubli.connue[0] + 45) < 0.5, "joueur caché hors de vue : les agents vont à la " +
    "dernière " +
    "place connue et fouillent autour (au plus " + oubli.dConnueMax + " m d'elle), jamais vers le joueur (au plus " +
    "près " + oubli.dJoueurMin + " m)", oubli);
  // Agents posés à 1,2 m de côté de la voiture arrêtée à deposerM m au plus du point connu, puis en marche vers lui.
  verifier(oubli.deposes.length === 2 && oubli.deposes.every(function (d) { return d <= oubli.deposerM + 1; }),
    "la voiture de police va au point connu et y dépose ses agents (deux agents à " + oubli.deposes.join(" et ") +
    " m du point connu ; voiture lue au plus près à " + oubli.voitureMin + " m)", oubli);
  verifier(oubli.zero === 0, "hors de vue : la recherche retombe cran par cran jusqu'à 0", oubli);

  // ── 24. Mesures au volant (trafic, police, tableau de bord) ───────────────────────────────────────
  if (TEL) {
    const cdp = await t.ctx.newCDPSession(pg);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    console.log("  ℹ️ processeur ralenti x4 (KTA_CAVALE_TEL)");
  }
  const mes = await E(pg, async function () {
    const C = window.__cv, S = C.S, K = C.K;
    await C.prendre(-58, 0, 0);
    S.figer(false); S.seul(false); S.precisionPolice(0); S.niveau(3);
    const i0 = C.et(), abattus = {};
    const compter = function (m) {
      m.liste.forEach(function (o) { if (o.type === "policier" && o.mort) abattus[o.id] = true; });
    };
    compter(i0.monde);
    const deja = Object.keys(abattus).length;
    await C.w(1500);
    S.commande({ gaz: 0.7, volant: 0.25 });
    const out = { voitures: 0, police: 0, triangles: 0, triScene: 0, kmh: 0, passants: 0, policiers: 0 };
    for (let i = 0; i < 20; i++) {
      await C.w(500);
      const e = C.et(), m = e.monde;
      compter(m);
      out.voitures = Math.max(out.voitures, m.voitures); out.police = Math.max(out.police, m.voituresPolice);
      out.passants = Math.max(out.passants, m.passants); out.policiers = Math.max(out.policiers, m.policiers);
      out.triangles = Math.max(out.triangles, m.triangles);
      out.triScene = Math.max(out.triScene, K.etat().triangles || 0);
      out.kmh = Math.max(out.kmh, e.conduite.kmh || 0);
      out.cranMax = Math.max(out.cranMax || 0, e.niveau); out.renverses = e.renverses;
      S.vie(100);
    }
    S.commande(null); S.precisionPolice(null);
    out.image = { ms: C.et().imageMs, max: C.et().imageMsMax, depart: i0.imageMs };
    // Au volant, seul un agent touché monte le cran au-dessus de 3 (+ 1 au plus toutes les REGLES.recherche.agentS s) :
    // agent renversé, ou choc contre une voiture de police (compté dans les accidents, comme un choc contre une civile).
    out.agentsTues = Object.keys(abattus).length - deja; out.accidents = C.et().accidents - i0.accidents;
    // 🩸 En tournant, le joueur heurte la voiture de police venue déposer ses agents près de lui, ou en renverse un :
    // le cran monte (+ 1, + 2 en deux fois à 5 s d'écart). La borne des voitures de police suit le cran le plus haut
    // atteint (quota + patrouille, + 2 d'un barrage aux crans 4-5), sinon l'essai rougit au hasard.
    const V = window.KtaAddons.cavaleVoitures.REGLES, k = out.cranMax;
    out.policeMax = Math.max(2, V.policeParCran[k] + V.patrouillesParCran[k] + (k >= 4 ? 2 : 0));
    return out;
  });
  console.log("  ℹ️ mesures au volant (" + (TEL ? "processeur x4" : "PC") + ") : " + JSON.stringify(mes));
  verifier(mes.voitures <= 3 && mes.police <= mes.policeMax && mes.image.ms < 4, "au volant : trafic borné (≤ 3 " +
    "civiles, ≤ " + mes.policeMax + " police au cran " + mes.cranMax + "), jeu " + mes.image.ms + " ms par image en " +
    "moyenne, " + mes.triangles + " triangles (personnages, voitures, tableau de bord)", mes);
  verifier(mes.cranMax - 3 <= mes.agentsTues + mes.accidents, "au volant : le cran ne monte au-dessus de 3 que par un " +
    "agent touché (cran " + mes.cranMax + " ; " + mes.agentsTues + " agent(s) renversé(s), " + mes.accidents +
    " accident(s))", mes);

  // ── 25. Retrait au volant : rien ne reste ─────────────────────────────────────────────────────────
  const ret = await E(pg, async function () {
    const C = window.__cv, K = C.K;
    await C.prendre(-58, 0, 0);
    const fov0 = C.et().conduite.fov0;
    C.S.vitesse(12);
    await C.w(400);
    window.KtaAddons.cavale.quitter();
    await C.w(300);
    const S = window.KtaAddonsCommun.son.etat(), pave = document.querySelector("#kta-vue3d .kta-v3d-pad");
    return { partie: window.KtaAddons.cavale.etat().partie, greffe: K.etat().greffe, fov0: fov0,
      continus: S.continus, commandes: !!pave && getComputedStyle(pave).display !== "none",
      hud: !!document.querySelector(".cavale-racine") };
  });
  verifier(!ret.partie && ret.greffe === null && ret.continus.length === 0 && ret.commandes && !ret.hud,
    "quitter au volant : greffe retirée, moteur et sirène coupés, commandes de la vue rendues", ret);
  const erreursJeu = t.erreurs.filter(function (m) { return !/essai : partie plantée/.test(m); });
  verifier(erreursJeu.length === 0, "sections voiture : aucune erreur de page", erreursJeu.slice(0, 3));
}

// Couleurs (r, g, b) de la page aux points donnés (px CSS), lues sur une capture d'écran. 🩸 WebKit : après une première
// capture, les suivantes perdent le canvas de la vue (noir) alors qu'il est dessiné ; la scène y est lue directement.
async function couleurs(pg, points) {
  const webkit = pg.context().browser().browserType().name() === "webkit";
  const buf = webkit ? null : await pg.screenshot();
  if (webkit) return pg.evaluate(async function (pts) {
    await new Promise(requestAnimationFrame);
    const c = document.querySelector("#kta-vue3d .kta-v3d-canvas"), b = c.getBoundingClientRect(), k = c.width / b.width;
    const cv = document.createElement("canvas");
    cv.width = c.width; cv.height = c.height;
    const g = cv.getContext("2d");
    g.drawImage(c, 0, 0);
    return pts.map(function (q) {
      const d = g.getImageData(Math.round((q[0] - b.left) * k), Math.round((q[1] - b.top) * k), 1, 1).data;
      return [d[0], d[1], d[2]];
    });
  }, points);
  return pg.evaluate(async function (o) {
    const img = new Image();
    img.src = "data:image/png;base64," + o.b64;
    await img.decode();
    const k = img.width / window.innerWidth, cv = document.createElement("canvas");
    cv.width = img.width; cv.height = img.height;
    const g = cv.getContext("2d");
    g.drawImage(img, 0, 0);
    return o.points.map(function (q) {
      const d = g.getImageData(Math.round(q[0] * k) - 1, Math.round(q[1] * k) - 1, 3, 3).data;
      let r = 0, v = 0, b = 0;
      for (let i = 0; i < 36; i += 4) { r += d[i]; v += d[i + 1]; b += d[i + 2]; }
      return [Math.round(r / 9), Math.round(v / 9), Math.round(b / 9)];
    });
  }, { b64: buf.toString("base64"), points: points });
}
const teinte = function (c) {
  const r = c[0], g = c[1], b = c[2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (g > r + 40 && g > b + 25) return "vert";
  if (r > 150 && g < 100 && b < 90) return "rouge";
  if (r > 150 && r > g + 40 && g > b + 20) return "orange";
  if (r > 150 && g > 120 && b < 110 && r - g < 60) return "jaune";
  if (mx - mn < 28 && mx < 120) return "gris";
  return "autre";
};

// Le tableau de bord à l'écran (px CSS) et les zones de l'interface à ne pas recouvrir.
function lireTableau(pg) {
  return pg.evaluate(function () {
    const c = window.KtaAddons.cavale.etat().conduite, e = c.ecran;
    const cv = document.querySelector("#kta-vue3d .kta-v3d-canvas").getBoundingClientRect();
    const px = function (q) { return [cv.left + q[0] * cv.width, cv.top + q[1] * cv.height]; };
    const rect = function (s) {
      const el = document.querySelector(s);
      if (!el || !el.getClientRects().length) return null;
      const r = el.getBoundingClientRect();
      return { l: r.left, t: r.top, r: r.right, b: r.bottom };
    };
    return { fov: c.fov, kmh: c.kmh, degats: c.degats, bande: e.bande, h: cv.height, w: cv.width, bas: cv.bottom,
      voyants: e.voyants.map(px), voyantL: Math.abs(px(e.voyantTaille[1])[0] - px(e.voyantTaille[0])[0]),
      compteur: px(e.compteur), compteurR: Math.abs(px(e.compteurBord)[0] - px(e.compteur)[0]),
      volantHaut: px(e.volantHaut), plancheHaut: px(e.plancheHaut), etatHaut: px(e.etatHaut),
      carte: rect("#kta-vue3d .cavale-carte"),
      volantR: Math.abs(px(e.volantBord)[0] - px(e.volantHaut)[0]),
      anneau: rect("#kta-vue3d .cavale-volant-anneau"), descendre: rect("#kta-vue3d .cavale-monter"),
      boussole: rect("#kta-vue3d .kta-v3d-boussole") };
  });
}

// ── 26. Tableau de bord dans la bande du bas, au téléphone en portrait et en paysage ─────────────────────
async function sectionTableau(nav, vp, nom) {
  const c = await page(nav, { viewport: vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const pg = c.page;
  try {
    await planVoitures(pg, false);
    await ouvrir3D(pg);
    await lancerPartie(pg);
    await pg.evaluate(outils);
    await E(pg, async function () {
      const C = window.__cv, S = C.S;
      S.seul(true);
      await C.prendre(-58, 0, 0);
      S.viderTout(); S.pietonsFiges(true);
      await C.w(300);
    });
    const arret = await lireTableau(pg);
    const c0 = await couleurs(pg, arret.voyants);
    if (CAPTURES) await pg.screenshot({ path: path.join(CAPTURES, "cavale-tableau-" + nom + "-arret.png") });
    await E(pg, async function () {
      const C = window.__cv, S = C.S;
      S.commande({ gaz: 1 });
      for (let i = 0; i < 40 && C.et().conduite.kmh < 55; i++) await C.w(150);
      S.commande({ gaz: 1, volant: -0.5 });
      await C.w(250);
    });
    const vite = await lireTableau(pg);
    if (CAPTURES) await pg.screenshot({ path: path.join(CAPTURES, "cavale-tableau-" + nom + "-vite.png") });
    await E(pg, async function () {
      const C = window.__cv, S = C.S;
      S.commande(null); S.vitesse(0); S.degats(2);
      await C.w(300);
    });
    const c2 = await couleurs(pg, arret.voyants);
    await E(pg, async function () { window.__cv.S.degats(4); await window.__cv.w(100); });
    // Clignotement (350 ms) : plusieurs lectures, au moins une allumée et une éteinte.
    const c4 = [];
    for (let i = 0; i < 8; i++) {
      c4.push((await couleurs(pg, arret.voyants)).map(teinte));
      await pg.waitForTimeout(90 + 40 * i);
    }
    const dedans = function (q, r) { return !!r && q[0] >= r.l && q[0] <= r.r && q[1] >= r.t && q[1] <= r.b; };
    const points = arret.voyants.concat([arret.compteur, arret.volantHaut]);
    const recouvert = points.filter(function (q) {
      return dedans(q, arret.anneau) || dedans(q, arret.descendre) || dedans(q, arret.boussole);
    });
    const haut = Math.min(arret.volantHaut[1], arret.plancheHaut[1], arret.etatHaut[1]);
    const hautV = Math.min(vite.volantHaut[1], vite.plancheHaut[1], vite.etatHaut[1]);
    const A = arret.anneau, K = arret.carte;
    const anneauLibre = !!A && !!K && (A.l > K.r || A.t > K.b || A.r < K.l || A.b < K.t);
    const r = { nom: nom, fov: [arret.fov, vite.fov], kmh: vite.kmh, bande: arret.bande,
      hautPart: +((arret.bas - haut) / arret.h).toFixed(3), hautPartVite: +((vite.bas - hautV) / vite.h).toFixed(3),
      volantR: Math.round(arret.volantR), compteurR: Math.round(arret.compteurR), voyantL: Math.round(arret.voyantL),
      sousAnneau: !!arret.anneau && haut > arret.anneau.b, recouvert: recouvert.length, anneauLibre: anneauLibre,
      teintes: { d0: c0.map(teinte), d2: c2.map(teinte), d4: c4.map(function (l) { return l.join(","); }) } };
    console.log("  ℹ️ tableau " + nom + " : " + JSON.stringify(r));
    verifier(r.hautPart <= 0.26 && r.hautPartVite <= 0.26 && Math.abs(r.hautPart - r.hautPartVite) < 0.01 &&
      vite.fov > arret.fov + 6, "tableau de bord (" + nom + ") : le haut du volant et de la planche à " +
      Math.round(r.hautPart * 100) + " % de la hauteur depuis le bas, même place quand le champ s'élargit (" +
      arret.fov + "° → " + vite.fov + "°)", r);
    verifier(r.sousAnneau && r.recouvert === 0 && r.anneauLibre, "tableau de bord (" + nom + ") : sous le " +
      "joystick-volant, ni voyant, ni compteur, ni volant sous un bouton ou la boussole ; joystick hors de la carte " +
      "du haut", { r: r, anneau: arret.anneau, carte: arret.carte,
      descendre: arret.descendre, boussole: arret.boussole, voyants: arret.voyants });
    verifier(r.volantR >= 45 && r.compteurR >= 14 && r.voyantL >= 12, "tableau de bord (" + nom + ") : lisible " +
      "(volant " + r.volantR + " px de rayon, compteur " + r.compteurR + " px, voyants " + r.voyantL + " px)", r);
    const tous = function (l, t) { return l.every(function (x) { return x === t; }); };
    verifier(tous(r.teintes.d0, "vert") && tous(r.teintes.d2.slice(0, 2), "orange") &&
      tous(r.teintes.d2.slice(2), "gris") && r.teintes.d4.indexOf("rouge,rouge,rouge,rouge") >= 0 &&
      r.teintes.d4.indexOf("gris,gris,gris,gris") >= 0, "voyants lus à l'écran (" + nom +
      ") : 4 verts neuve, 2 orange et 2 éteints après 2 paliers, 4 rouges qui clignotent au dernier palier",
      r.teintes);
    const err = c.erreurs.filter(function (m) { return !/essai : partie plantée/.test(m); });
    verifier(err.length === 0, "tableau de bord (" + nom + ") : aucune erreur de page", err.slice(0, 3));
  } finally { await c.ctx.close(); }
}

async function sectionsSuite(nav) {
  console.log("Cavale — 26. tableau de bord dans la bande du bas");
  await sectionTableau(nav, { width: 390, height: 844 }, "portrait");
  await sectionTableau(nav, { width: 844, height: 390 }, "paysage");
  const t = await page(nav);
  const pg = t.page;
  try {
    await planVoitures(pg, false);
    await ouvrir3D(pg);
    await lancerPartie(pg);
    await pg.evaluate(outils);

    // ── 27. Arme d'un agent abattu ─────────────────────────────────────────────────────────────────
    console.log("Cavale — 27. arme d'un agent abattu");
    const arme = await E(pg, async function () {
      const C = window.__cv, S = C.S, K = C.K, sc = window.APP_CONFIG.scale;
      const armes = function () { return C.et().monde.objetsListe.filter(function (o) { return o.type === "armeAgent"; }); };
      await C.descendre();
      S.seul(true); S.viderTout(); S.niveau(0); S.pietonsFiges(true); S.precisionPolice(0);
      const pj = C.P(-10, 0);
      K.placer(pj.x, pj.y, 90);
      await C.w(150);
      S.munitions("pistolet", 12, 0); S.arme("pistolet");
      const pa = C.P(-4, 0);
      S.poserA("policier", pa.x, pa.y);
      await C.w(100);
      S.tirer(); await C.w(350); S.tirer(); await C.w(150);
      const a = armes(), out = { lache: a.length === 1 ? a[0] : a, niveau: C.et().niveau };
      out.lache.dPolicier = a[0] ? +(Math.hypot(a[0].x - pa.x, a[0].y - pa.y) / sc).toFixed(2) : null;
      const avant = C.et().munitions.pistolet;
      K.placer(a[0].x, a[0].y, 90);
      await C.w(300);
      const e = C.et();
      out.ramasse = { avant: avant, apres: e.munitions.pistolet, fusil: e.armes.fusil, niveau: e.niveau,
        reste: armes().length, ramassees: e.armesRamassees,
        temoins: e.monde.liste.filter(function (o) { return o.temoin; }).length };
      // Au cran 3 : le fusil à pompe aussi.
      S.viderTout(); S.niveau(3);
      K.placer(pj.x, pj.y, 90);
      await C.w(150);
      S.poserA("policier", pa.x, pa.y);
      await C.w(100);
      S.tirer(); await C.w(350); S.tirer(); await C.w(150);
      const b = armes()[0];
      out.cran3 = { fusil: !!b && b.fusil };
      const f0 = C.et().munitions.fusil;
      if (b) K.placer(b.x, b.y, 90);
      await C.w(300);
      out.cran3.armes = C.et().armes; out.cran3.fusilAvant = f0; out.cran3.fusilApres = C.et().munitions.fusil;
      // Elle ne reste que ~20 s au sol, et clignote avant de partir.
      S.viderTout();
      K.placer(pj.x, pj.y, 90);
      await C.w(100);
      const q = C.P(-2, 0);
      S.poserA("armeAgent", q.x, q.y, { dureeS: 1.2 });
      const vis = {};
      for (let i = 0; i < 6; i++) { await C.w(110); const o = armes()[0]; if (o) vis[o.visible] = true; }
      await C.w(900);
      out.duree = { clignote: !!vis.true && !!vis.false, parti: armes().length === 0, regle: S.REGLES };
      // Vue d'un passant : il fuit et prévient (cran 0 → 1) ; vue d'un agent : cran 1 tout de suite.
      S.niveau(0); S.viderTout();
      K.placer(pj.x, pj.y, 90);
      const pp = C.P(-10, 7);
      S.poserA("passant", pp.x, pp.y);
      await C.w(100);
      S.poserA("armeAgent", pj.x, pj.y);
      await C.w(300);
      const fuit = C.et().monde.liste.some(function (o) { return o.type === "passant" && o.etat === "fuite" && o.temoin; });
      const n0 = C.et().niveau;
      await C.w(3400);
      out.passant = { fuit: fuit, avant: n0, apres: C.et().niveau };
      S.niveau(0); S.viderTout();
      S.poserA("policier", C.P(-10, 9).x, C.P(-10, 9).y);
      await C.w(100);
      S.poserA("armeAgent", pj.x, pj.y);
      await C.w(300);
      out.agent = { niveau: C.et().niveau };
      S.pietonsFiges(false); S.precisionPolice(null); S.niveau(0); S.viderTout();
      return out;
    });
    verifier(arme.lache && !Array.isArray(arme.lache) && arme.lache.fusil === false && arme.lache.resteS > 18 &&
      arme.lache.resteS <= 20 && arme.lache.dPolicier < 1.6, "policier abattu au cran 2 : son pistolet reste au sol " +
      "à sa place (~20 s), sans fusil", arme);
    verifier(arme.ramasse.apres.reserve === arme.ramasse.avant.reserve + 6 && arme.ramasse.reste === 0 &&
      arme.ramasse.ramassees === 1 && arme.ramasse.niveau === arme.niveau && arme.ramasse.temoins === 0,
      "ramassée sans témoin : pistolet + 6 balles, pas de délit", arme.ramasse);
    verifier(arme.cran3.fusil && arme.cran3.armes.fusil && arme.cran3.fusilApres.chargeur +
      arme.cran3.fusilApres.reserve === arme.cran3.fusilAvant.chargeur + arme.cran3.fusilAvant.reserve + 3,
      "agent abattu au cran 3 : fusil à pompe aussi (+ 3 cartouches)", arme.cran3);
    verifier(arme.duree.clignote && arme.duree.parti, "l'arme au sol clignote avant de partir, puis disparaît",
      arme.duree);
    verifier(arme.passant.fuit && arme.passant.avant === 0 && arme.passant.apres === 1, "ramassée sous les yeux " +
      "d'un passant : il fuit et prévient la police (cran 0 → 1)", arme.passant);
    verifier(arme.agent.niveau === 1, "ramassée sous les yeux d'un agent : délit tout de suite (cran 1)", arme.agent);

    // ── 28. Trousses de soin aux POI ───────────────────────────────────────────────────────────────
    console.log("Cavale — 28. trousses de soin");
    const soin = await E(pg, async function () {
      const C = window.__cv, S = C.S, K = C.K;
      const soins = function () { return C.et().monde.objetsListe.filter(function (o) { return o.type === "soin"; }); };
      S.viderTout(); S.niveau(0);
      const pj = C.P(-10, 0);
      K.placer(pj.x, pj.y, 90);
      S.vie(100);
      S.poserA("soin", pj.x, pj.y);
      await C.w(300);
      const plein = { reste: soins().length, vie: C.et().vie };
      S.vie(40); S.blesse(0);
      await C.w(300);
      const blesse = { reste: soins().length, vie: C.et().vie };
      S.viderTout(); S.seul(false);
      let max = 0, min = Infinity;
      for (let i = 0; i < 12; i++) {
        await C.w(400);
        const n = soins().length;
        max = Math.max(max, n);
        if (i > 4) min = Math.min(min, n);
      }
      S.seul(true);
      return { plein: plein, blesse: blesse, max: max, min: min, regle: S.REGLES.vie };
    });
    verifier(soin.plein.reste === 1 && soin.plein.vie === 100, "trousse de soin : laissée là quand la vie est " +
      "pleine", soin.plein);
    verifier(soin.blesse.reste === 0 && Math.abs(soin.blesse.vie - 90) < 0.5, "trousse ramassée blessé : vie 40 → " +
      soin.blesse.vie, soin.blesse);
    verifier(soin.min >= 1 && soin.max <= 2, "trousses posées aux POI comme les caisses (" + soin.max +
      " au plus, plafond 2)", soin);

    // ── 29. Barrages aux crans 4-5 ─────────────────────────────────────────────────────────────────
    console.log("Cavale — 29. barrages");
    const bar = await E(pg, async function () {
      const C = window.__cv, S = C.S, K = C.K, sc = window.APP_CONFIG.scale;
      S.seul(true); S.precisionPolice(0);
      await C.descendre();
      S.viderTout(); S.niveau(4);
      const aPied = S.barrage();
      await C.prendre(-58, 0, 0);
      S.niveau(4);
      const b = S.barrage();
      const R = S.routes(), m = C.et().monde;
      const voit = m.vehicules.filter(function (v) { return v.etat === "barrage"; });
      const out = { aPied: aPied, b: b ? { noeud: C.rel(b), approche: C.rel({ x: b.approche[0],
        y: b.approche[1] }) } : null, voitures: voit.map(function (v) { return { rel: C.rel(v), police: v.police,
        cap: v.cap }; }), gyro: m.gyrophare, roulables: R.aretes };
      // Le forcer : on fonce dedans.
      const d0 = C.et().conduite.degats, n0 = C.et().niveau, pos0 = voit.map(function (v) { return [v.x, v.y]; });
      S.commande({ gaz: 1 });
      let choc = false;
      for (let i = 0; i < 60 && !choc; i++) {
        await C.w(100);
        choc = C.et().monde.vehicules.some(function (v) { return v.force; });
      }
      S.commande(null); S.vitesse(0);
      await C.w(300);
      const m2 = C.et().monde, force = m2.vehicules.find(function (v) { return v.force; });
      const k = force ? voit.findIndex(function (v) { return v.id === force.id; }) : -1;
      out.force = { choc: choc, degats: C.et().conduite.degats - d0, niveau: [n0, C.et().niveau],
        pousse: k >= 0 ? +(Math.hypot(force.x - pos0[k][0], force.y - pos0[k][1]) / sc).toFixed(2) : null,
        agents: m2.policiers, vu: m2.vehicules.some(function (v) { return v.vu; }) };
      // Cran redescendu sous 4 : le barrage repart.
      S.niveau(0); S.niveau(3);
      await C.w(400);
      out.repart = C.et().monde.vehicules.filter(function (v) { return v.etat === "barrage"; }).length;
      // Barrage tout seul au cran 4, au volant (sans S.barrage) : la population le pose ; jamais au cran 3.
      await C.prendre(-58, 0, 0);
      S.seul(false); S.niveau(3);
      await C.w(1600);
      out.sous = C.et().monde.barrages;
      S.niveau(4);
      let auto = 0;
      for (let i = 0; i < 20 && !auto; i++) { await C.w(200); auto = C.et().monde.barrages; }
      out.auto = auto;
      S.seul(true); S.precisionPolice(null); S.niveau(0);
      await C.descendre();
      return out;
    });
    verifier(bar.aPied === null && bar.b && bar.voitures.length === 2 && bar.voitures.every(function (v) {
      return v.police; }) && bar.gyro, "cran 4 au volant : barrage de deux voitures de police au gyrophare (à pied : " +
      "aucun)", bar);
    const enTravers = bar.b && bar.voitures.every(function (v) {
      const ax = bar.b.noeud[0] - bar.b.approche[0], az = bar.b.noeud[1] - bar.b.approche[1], l = Math.hypot(ax, az);
      const long = ((v.rel[0] - bar.b.noeud[0]) * ax + (v.rel[1] - bar.b.noeud[1]) * az) / l;
      const capAxe = Math.abs(Math.cos(v.cap) * ax / l + Math.sin(v.cap) * az / l);
      return long < 0 && long > -5 && capAxe < 0.2;
    });
    verifier(enTravers && Math.abs(bar.b.noeud[0] + 15) < 0.6 && Math.abs(bar.b.noeud[1]) < 0.6,
      "barrage en travers, juste avant le carrefour roulable devant le joueur (" + JSON.stringify(bar.b && bar.b.noeud) +
      ")", bar);
    verifier(bar.force.choc && bar.force.degats === 1 && bar.force.pousse >= 1.5 && bar.force.vu &&
      bar.force.niveau[1] === 5, "barrage forcé : gros choc = un palier d'état, la voiture touchée poussée de côté (" +
      bar.force.pousse + " m), agent touché (cran 5), agents déposés", bar.force);
    verifier(bar.repart === 0 && bar.sous === 0 && bar.auto === 2, "barrage retiré sous le cran 4, jamais posé au " +
      "cran 3 ; posé tout seul au cran 4 au volant", bar);

    // ── 30. Garage pour repeindre ──────────────────────────────────────────────────────────────────
    console.log("Cavale — 30. garage");
    const gar = await E(pg, async function () {
      const C = window.__cv, S = C.S;
      S.seul(true); S.viderTout();
      const liste = S.garages().map(function (g) { return C.rel(g); });
      const dessines = C.et().monde.garages.filter(function (g) { return g.dessine; }).length;
      // Vu par un passant : réparée et repeinte, la recherche reste.
      const g0 = C.et().garages;
      await C.prendre(-44, 20, 0);
      S.niveau(2); S.pietonsFiges(true);
      const pp = C.P(-30, 26);
      S.poserA("passant", pp.x, pp.y);
      S.degats(2);
      const coul0 = C.et().monde.vehicules.find(function (v) { return v.etat === "joueur"; }).couleur;
      S.commande({ gaz: 0.5 });
      for (let i = 0; i < 40 && C.et().garages < g0 + 1; i++) await C.w(100);
      S.commande(null); S.vitesse(0);
      await C.w(200);
      const e1 = C.et(), v1 = e1.monde.vehicules.find(function (v) { return v.etat === "joueur"; });
      const vu = { garages: e1.garages - g0, degats: e1.conduite.degats, niveau: e1.niveau,
        couleur: [coul0, v1.couleur] };
      // Sans témoin : recherche à 0, la police oublie.
      await C.prendre(-44, 20, 0);
      S.niveau(3); S.degats(1);
      const k = C.P(-50, -20);
      S.connue(k.x, k.y);
      S.commande({ gaz: 0.5 });
      for (let i = 0; i < 40 && C.et().garages < g0 + 2; i++) await C.w(100);
      S.commande(null); S.vitesse(0);
      await C.w(200);
      const e2 = C.et();
      S.pietonsFiges(false);
      await C.descendre();
      return { liste: liste, dessines: dessines, vu: vu, cache: { garages: e2.garages - g0, degats: e2.conduite.degats,
        niveau: e2.niveau, connue: e2.monde.connue } };
    });
    verifier(gar.liste.length === 1 && Math.abs(gar.liste[0][0] + 30) < 0.6 && Math.abs(gar.liste[0][1] - 20) < 0.6 &&
      gar.dessines === 1, "garage : le POI du tag des garages près d'un tronçon roulable (aire au sol), pas celui " +
      "du tracé à chatière", gar);
    verifier(gar.vu.garages === 1 && gar.vu.degats === 0 && gar.vu.niveau === 2 && gar.vu.couleur[0] !==
      gar.vu.couleur[1], "entrer au garage vu d'un passant : réparée et repeinte, la recherche reste (cran 2)", gar.vu);
    verifier(gar.cache.garages === 2 && gar.cache.degats === 0 && gar.cache.niveau === 0 && gar.cache.connue === null,
      "entrer au garage sans être vu : réparée, recherche à 0, la police oublie le point connu", gar.cache);
    if (CAPTURES) await capturesSuite(nav);
    const err = t.erreurs.filter(function (m) { return !/essai : partie plantée/.test(m); });
    verifier(err.length === 0, "sections 27 à 30 : aucune erreur de page", err.slice(0, 3));
  } finally { await t.ctx.close(); }
}

// Captures à 390 px : arme d'agent et trousse au sol, aire du garage, barrage vu du volant (hors dépôt).
async function capturesSuite(nav) {
  fs.mkdirSync(CAPTURES, { recursive: true });
  const c = await page(nav, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true,
    hasTouch: true });
  try {
    await planVoitures(c.page, false);
    await ouvrir3D(c.page);
    await lancerPartie(c.page);
    await c.page.evaluate(outils);
    await E(c.page, async function () {
      const C = window.__cv, S = C.S, K = C.K;
      S.seul(true); S.viderTout(); S.pietonsFiges(true);
      const pj = C.P(-44, 0);
      K.placer(pj.x, pj.y, 90);
      S.poserA("armeAgent", C.P(-39.5, -0.5).x, C.P(-39.5, -0.5).y, { fusil: true });
      S.poserA("soin", C.P(-39, 0.9).x, C.P(-39, 0.9).y);
      await C.w(600);
    });
    await c.page.screenshot({ path: path.join(CAPTURES, "cavale-390-arme-soin.png") });
    await E(c.page, async function () {
      const C = window.__cv, S = C.S;
      await C.prendre(-58, 0, 0);
      S.niveau(4);
      S.barrage();
      S.commande({ gaz: 1 });
      await C.w(2600);
      S.commande(null); S.vitesse(0);
      await C.w(300);
    });
    await c.page.screenshot({ path: path.join(CAPTURES, "cavale-390-barrage.png") });
    console.log("  ℹ️ captures suite : " + CAPTURES);
  } finally { await c.ctx.close(); }
}

// Captures à 390 px : bouton Monter et viseur, repère « touché » (hors dépôt ; le tableau de bord : § 26).
async function capturesVoiture(nav) {
  fs.mkdirSync(CAPTURES, { recursive: true });
  const c = await page(nav, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true,
    hasTouch: true });
  try {
    await planVoitures(c.page, false);
    await ouvrir3D(c.page);
    await lancerPartie(c.page);
    await c.page.evaluate(outils);
    await E(c.page, async function () {
      const C = window.__cv, S = C.S, K = C.K;
      S.seul(true); S.viderTout(); S.pietonsFiges(true);
      const pj = C.P(-50, 0);
      K.placer(pj.x, pj.y, 90);
      const q = C.P(-47.5, 1.6);
      S.poserA("voiturePoi", q.x, q.y, { cap: 0 });
      const pa = C.P(-38, 0.2);
      S.poserA("passant", pa.x, pa.y);
      await C.w(500);
    });
    await c.page.screenshot({ path: path.join(CAPTURES, "cavale-390-monter.png") });
    await E(c.page, async function () {
      const C = window.__cv, S = C.S;
      S.munitions("pistolet", 12, 12); S.arme("pistolet"); S.tirer();
      await C.w(40);
    });
    await c.page.screenshot({ path: path.join(CAPTURES, "cavale-390-touche.png") });
    console.log("  ℹ️ captures voiture : " + CAPTURES);
  } finally { await c.ctx.close(); }
}
// Dans la page : le joueur marche `dureeS` s au hasard le long des tracés du niveau (vitesse du pavé de la vue,
// 2,8 m/s, de nœud en nœud sans revenir sur ses pas) ; toutes les 0,5 s, passants vivants à 30 m au plus (et à vue).
// → { n30, n30Vus (moyennes), vus30 (passants distincts vus à 30 m), croises10 (distincts passés à 10 m), ms, msMax }.
function marcherEtCompter(dureeS) {
  const S = window.KtaAddons.cavale.essai, K = window.KtaVue3D, et = function () { return window.KtaAddons.cavale.etat(); };
  const w = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
  const sc = window.APP_CONFIG.scale, g = window.RoadGraph.getGraph(), R = window.KtaAddonsCommun.reseau;
  return (async function () {
    const s0 = R.accrocher(g, K.etat().pos, 0);
    let prec = s0.a, cible = s0.b;
    const pj = { x: s0.projection.x, y: s0.projection.y };
    const vus = {}, croises = {};
    let echant = 0, n30 = 0, n30v = 0, tEch = 0;
    S.remiseMesures();
    const t0 = performance.now();
    let tPrec = t0;
    while (performance.now() - t0 < dureeS * 1000) {
      await w(40);
      const t = performance.now(), dt = Math.min(0.2, (t - tPrec) / 1000);
      tPrec = t;
      let reste = 2.8 * dt * sc;
      while (reste > 0) {
        const nd = g.nodes[cible], dx = nd.x - pj.x, dy = nd.y - pj.y, l = Math.hypot(dx, dy);
        if (l <= reste) {
          pj.x = nd.x; pj.y = nd.y; reste -= l;
          const v = (g.edges[cible] || []).map(function (e) { return e.to; }).filter(function (k) { return k !== prec; });
          const l2 = v.length ? v : [prec];
          prec = cible; cible = l2[Math.floor(Math.random() * l2.length)];
        } else { pj.x += dx / l * reste; pj.y += dy / l * reste; reste = 0; }
      }
      const nd = g.nodes[cible];
      K.placer(pj.x, pj.y, Math.atan2(nd.x - pj.x, -(nd.y - pj.y)) * 180 / Math.PI);
      S.vie(100);
      if (t - tEch < 500) continue;
      tEch = t;
      echant++;
      et().monde.liste.forEach(function (o) {
        if (o.type !== "passant" || o.mort) return;
        const d = Math.hypot(o.x - pj.x, o.y - pj.y) / sc;
        if (d > 30) return;
        n30++;
        if (d <= 10) croises[o.id] = true;
        if (S.voit(o.x, o.y)) { n30v++; vus[o.id] = true; }
      });
    }
    const e = et();
    return { n30: +(n30 / echant).toFixed(2), n30Vus: +(n30v / echant).toFixed(2), vus30: Object.keys(vus).length,
      croises10: Object.keys(croises).length, echantillons: echant, ms: e.imageMs, msMax: e.imageMsMax,
      passants: e.monde.passants, voulus: e.monde.passantsVoulus, longueurM: e.monde.longueurM,
      recycles: e.monde.recycles, apparitions: e.monde.apparitions, policiers: e.monde.policiers, niveau: e.niveau,
      repartis: e.repartis,
      genres: e.monde.liste.filter(function (o) { return o.type === "passant" && !o.mort; })
        .map(function (o) { return o.genre; }).sort().join(",") };
  })();
}

// Grand plan fictif (réseau étendu, comme un vrai relevé) : quadrillage de 8 × 8 galeries de 4 m tous les 40 m
// (≈ 4,5 km de tracés, sommets partagés à chaque carrefour), un pilier de 36 m par case, 40 POI au bord des galeries.
async function planGrand(pg) {
  await planFictif(pg, 12);
  await pg.evaluate(function () {
    const P = window.__fxP, pas = 40, n = 8, o = -pas * (n - 1) / 2, roads = [], st = [], pts = [];
    const coord = function (i) { return o + i * pas; };
    for (let i = 0; i < n; i++) {
      const lh = [], lv = [];
      for (let j = 0; j < n; j++) { lh.push(P(coord(j), coord(i))); lv.push(P(coord(i), coord(j))); }
      roads.push({ uid: "rd_cg_h" + i, type: "principal", level: 0, points: lh });
      roads.push({ uid: "rd_cg_v" + i, type: "principal", level: 0, points: lv });
    }
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < n - 1; j++) {
        const cx = coord(i) + pas / 2, cz = coord(j) + pas / 2;
        st.push({ uid: "st_cg_" + i + "_" + j, type: "pilier-2", level: 0,
          points: [P(cx - 18, cz - 18), P(cx + 18, cz - 18), P(cx + 18, cz + 18), P(cx - 18, cz + 18)] });
      }
    }
    for (let k = 0; k < 40; k++) {
      const i = (k * 3) % n, j = (k * 5 + 1) % (n - 1), h = k % 2 === 0;
      const a = coord(j) + pas * (0.3 + 0.4 * ((k * 7) % 5) / 4), b = coord(i) + 1.5;
      pts.push(Object.assign({ id: "pt_cg_" + k, uid: "pt_cg_" + k, nom: "Point fictif " + (k + 1), level: 0,
        tags: ["info"], updatedAt: 1000 }, h ? P(a, b) : P(b, a)));
    }
    window.setRoads(roads);
    window.setStructures(st);
    window.setEditorPoints(pts);
    if (window.KtaGalerie) window.KtaGalerie.invalider();
    if (window.RoadGraph) window.RoadGraph.invalidate();
    window.dispatchEvent(new CustomEvent("kta:donneesPlanChange"));
  });
}

// § 31. Passants croisés : une minute de marche au hasard sans police sur un grand réseau fictif (avant : 8 passants
// de POI en POI sur tout le niveau, ≈ 0,4 à 30 m), puis 30 s au cran 3 (le pire : police à pied et en voiture) pour le
// temps du jeu par image ; densité, plafond, genres, apparitions hors de vue à distance de rencontre.
async function sectionPassants(nav) {
  console.log("Cavale — 31. passants croisés en marchant");
  const t = await page(nav);
  const pg = t.page;
  try {
    const petit = process.env.KTA_CAVALE_PLAN === "petit";
    if (petit) await planFictif(pg, 12); else await planGrand(pg);
    await ouvrir3D(pg);
    await lancerPartie(pg);
    if (TEL) {
      const cdp = await t.ctx.newCDPSession(pg);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      console.log("  ℹ️ processeur ralenti x4 (KTA_CAVALE_TEL)");
    }
    const R = await E(pg, function () {
      const S = window.KtaAddons.cavale.essai, M = window.KtaAddons.cavaleMonde.REGLES.passants;
      S.niveau(0); S.precisionPolice(0);
      return JSON.parse(JSON.stringify(M));
    });
    const duree = Number(process.env.KTA_CAVALE_MARCHE_S) || 60;
    const m = await E(pg, "(" + marcherEtCompter.toString() + ")(" + duree + ")");
    console.log("  ℹ️ marche " + duree + " s (" + (TEL ? "processeur x4" : "PC") + ", cran 0) : " + JSON.stringify(m));
    const attendu = Math.max(R.min, Math.min(R.max, Math.round(m.longueurM / R.parM)));
    verifier(m.voulus === attendu && m.passants >= m.voulus - R.parSeconde && m.passants <= R.max,
      "densité : un passant pour " + R.parM + " m de tronçons dans la bulle (" + m.longueurM + " m → " + m.voulus +
      ", plafond " + R.max + ")", m);
    verifier(m.n30 >= 1.5 && m.croises10 >= 3, "on en croise : " + m.n30 + " passants à 30 m au plus en moyenne (" +
      m.n30Vus + " à vue), " + m.croises10 + " passés à 10 m en " + duree + " s (avant : ≈ 0,4 et 0 à 1)", m);
    const genres = m.genres.split(",");
    verifier(["poi", "balade", "flane"].every(function (g) { return genres.indexOf(g) >= 0; }),
      "trois genres de passants : de POI en POI, balade de carrefour en carrefour, flâneur", m.genres);
    const suite = (m.apparitions || []).filter(function (a) { return !a.depart; });
    const caches = suite.filter(function (a) { return !a.vu; }).length;
    verifier(petit || (m.recycles >= 1 && suite.length >= 1 && caches >= 0.7 * suite.length && suite.every(function (a) {
      return a.d >= R.rencontreM[0] - 0.01 && a.d <= R.rencontreM[1] + 0.01;
    })), "bulle : passants laissés loin replacés (" + m.recycles + "), apparitions en cours de partie à " +
      R.rencontreM.join("-") + " m par les tracés, hors de vue (" + caches + " sur " + suite.length + ")", suite);
    if (!petit) {
      verifier(m.ms < 1.5, "temps du jeu par image en marchant (cran 0, " + (TEL ? "processeur x4" : "PC") + ") : " +
        m.ms + " ms en moyenne (max " + m.msMax + " ms)", m);
      // 🩸 La marche suit les tracés au hasard sans fuir : un agent qui la talonne 2 s l'arrête (REGLES.arrestation),
      // la recherche retombe à 0 et la police s'en va (plus aucun policier à la fin de la marche). La mesure
      // vaut pour le cran 3 tenu : l'arrestation est coupée le temps de la marche (le tir l'est par precisionPolice).
      await E(pg, function () {
        const S = window.KtaAddons.cavale.essai;
        window.__arrestationS = S.REGLES.arrestation.s;
        S.REGLES.arrestation.s = Infinity;
        S.niveau(3);
      });
      const m3 = await E(pg, "(" + marcherEtCompter.toString() + ")(30)");
      await E(pg, function () { window.KtaAddons.cavale.essai.REGLES.arrestation.s = window.__arrestationS; });
      console.log("  ℹ️ marche 30 s (" + (TEL ? "processeur x4" : "PC") + ", cran 3) : " + JSON.stringify(m3));
      // Au cran 3 en marchant sur ce grand réseau, la police (agents et voitures) coûtait déjà 2,3 à 2,6 ms par image
      // au processeur x4 avec les 8 passants d'avant (mesure bruitée) : la borne garde ce niveau, pas celui du cran 0.
      verifier(m3.ms < (TEL ? 3 : 1) && m3.niveau === 3 && m3.repartis === 0 && m3.policiers >= 1,
        "temps du jeu par image au cran 3 (police comprise, " +
        (TEL ? "processeur x4" : "PC") + ") : " + m3.ms + " ms en moyenne (max " + m3.msMax + " ms)", m3);
      // Plafond réglable à un seul endroit (REGLES.passants.max).
      const plaf = await E(pg, async function () {
        const M = window.KtaAddons.cavaleMonde.REGLES.passants, S = window.KtaAddons.cavale.essai, max0 = M.max;
        S.niveau(0);
        M.max = 4;
        await new Promise(function (ok) { setTimeout(ok, 1500); });
        const e = window.KtaAddons.cavale.etat().monde;
        M.max = max0;
        return { voulus: e.passantsVoulus, passants: e.passants };
      });
      verifier(plaf.voulus === 4 && plaf.passants >= 4, "plafond réglable (REGLES.passants.max = 4 → 4 voulus ; les " +
        "passants en trop partent hors de vue)", plaf);
    }
    await E(pg, function () { window.KtaAddons.cavale.quitter(); });
    verifier(t.erreurs.length === 0, "aucune erreur de page pendant la marche", t.erreurs.slice(0, 3));
  } finally {
    if (t.erreurs.length) console.log("  erreurs : " + JSON.stringify(t.erreurs.slice(0, 3)));
    await t.ctx.close();
  }
}

// Dans la page : pression policière à un cran. Comme un délit commis au départ (la police apprend ce point, le cran
// passe de 0 à `cran` avec son temps de réaction), puis le joueur marche `dureeS` s au hasard le long des tracés à
// `v` m/s sans que le cran retombe (tenu) ; arrêté : il repart et le délit est rejoué là où il est. Toutes les 0,5 s :
// agents et voitures de police à 40 m au plus. → { agents40, voitures40 (moyennes), part40 (part du temps avec au
// moins un des deux à 40 m), premier40 (s avant le premier à 40 m, null : jamais), premierVu (s avant le premier
// agent qui voit le joueur), vus (secondes vues), arrets, agents, voitures (effectifs moyens), delitsJoues }.
function mesurerPression(o) {
  const S = window.KtaAddons.cavale.essai, K = window.KtaVue3D, et = function () { return window.KtaAddons.cavale.etat(); };
  const w = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
  const sc = window.APP_CONFIG.scale, g = window.RoadGraph.getGraph(), R = window.KtaAddonsCommun.reseau;
  // o.garderCorps : les corps déjà posés restent (§ 34) ; reposés après une arrestation (repartir les efface).
  const corps = function () {
    for (let i = 0; i < 30; i++) S.abattre(i % 3 ? "passant" : "policier", (i % 6) * 1.6 - 4, 3 + Math.floor(i / 6) * 1.6);
  };
  return (async function () {
    if (!o.garderCorps) S.vider();
    S.precisionPolice(0); S.niveau(0);
    await w(300);
    const s0 = R.accrocher(g, K.etat().pos, 0);
    let prec = s0.a, cible = s0.b;
    const pj = { x: s0.projection.x, y: s0.projection.y };
    const delit = function () { S.connue(pj.x, pj.y); S.niveau(o.cran, true); };
    delit();
    S.remiseMesures();
    let ech = 0, a40 = 0, v40 = 0, avec = 0, vus = 0, nAg = 0, nVo = 0, arrets = 0, delits = 1, tEch = 0, nCo = 0;
    let premier40 = null, premierVu = null;
    const niveaux = {}, etatsA = {}, etatsV = {};
    const t0 = performance.now();
    let tPrec = t0;
    while (performance.now() - t0 < o.dureeS * 1000) {
      await w(40);
      const t = performance.now(), dt = Math.min(0.2, (t - tPrec) / 1000);
      tPrec = t;
      if (et().fin) {
        arrets++;
        S.repartirTout();
        for (let i = 0; i < 60 && et().fin; i++) await w(50);
        if (o.garderCorps) corps();
        delit(); delits++;
        continue;
      }
      let reste = o.v * dt * sc;
      while (reste > 0) {
        const nd = g.nodes[cible], dx = nd.x - pj.x, dy = nd.y - pj.y, l = Math.hypot(dx, dy);
        if (l <= reste) {
          pj.x = nd.x; pj.y = nd.y; reste -= l;
          const v = (g.edges[cible] || []).map(function (e) { return e.to; }).filter(function (k) { return k !== prec; });
          const l2 = v.length ? v : [prec];
          prec = cible; cible = l2[Math.floor(Math.random() * l2.length)];
        } else { pj.x += dx / l * reste; pj.y += dy / l * reste; reste = 0; }
      }
      const nd = g.nodes[cible];
      K.placer(pj.x, pj.y, Math.atan2(nd.x - pj.x, -(nd.y - pj.y)) * 180 / Math.PI);
      S.vie(100); S.horsDeVue(0);
      if (t - tEch < 500) continue;
      tEch = t;
      ech++;
      const e = et().monde, s = (t - t0) / 1000;
      const ag = e.liste.filter(function (x) { return x.type === "policier" && !x.mort; });
      const vo = e.vehicules.filter(function (x) { return x.police; });
      const pres = function (x) { return Math.hypot(x.x - pj.x, x.y - pj.y) / sc <= 40; };
      const na = ag.filter(pres).length, nv = vo.filter(pres).length;
      a40 += na; v40 += nv; nAg += ag.length; nVo += vo.length; nCo += e.corps || 0;
      if (na + nv > 0) { avec++; if (premier40 === null) premier40 = +s.toFixed(1); }
      if (ag.some(function (x) { return x.voit; })) { vus += 0.5; if (premierVu === null) premierVu = +s.toFixed(1); }
      niveaux[et().niveau] = (niveaux[et().niveau] || 0) + 1;
      ag.forEach(function (x) { etatsA[x.etat] = (etatsA[x.etat] || 0) + 1; });
      vo.forEach(function (x) { etatsV[x.etat] = (etatsV[x.etat] || 0) + 1; });
    }
    return { cran: o.cran, v: o.v, agents40: +(a40 / ech).toFixed(2), voitures40: +(v40 / ech).toFixed(2),
      part40: +(avec / ech).toFixed(2), premier40: premier40, premierVu: premierVu, vus: vus, arrets: arrets,
      agents: +(nAg / ech).toFixed(2), voitures: +(nVo / ech).toFixed(2), delitsJoues: delits, niveaux: niveaux,
      corps: +(nCo / ech).toFixed(1),
      ms: et().imageMs, msMax: et().imageMsMax,
      etatsAgents: etatsA, etatsVoitures: etatsV };
  })();
}

// § 32. Pression policière par cran (grand réseau fictif du § 31) : délit au départ puis marche au hasard, cran tenu ;
// mesure agents et voitures de police à 40 m, premier contact, arrestations, moyennés sur plusieurs tours (le hasard
// des apparitions et du chemin pèse lourd sur un seul). KTA_CAVALE_PRESSION_S : durée par cran (40 s) ;
// KTA_CAVALE_PRESSION_N : tours (2) ; KTA_CAVALE_PRESSION_V : vitesse de marche (2,8 m/s).
// → [{ cran, agents40, voitures40, part40, premier40 (moyenne, jamais = la durée), vus, arrets, agents, voitures }].
async function sectionPression(nav) {
  console.log("Cavale — 32. pression policière par cran");
  const t = await page(nav);
  const pg = t.page;
  try {
    await planGrand(pg);
    await ouvrir3D(pg);
    await lancerPartie(pg);
    if (TEL) {
      const cdp = await t.ctx.newCDPSession(pg);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      console.log("  ℹ️ processeur ralenti x4 (KTA_CAVALE_TEL)");
    }
    const duree = Number(process.env.KTA_CAVALE_PRESSION_S) || 40;
    const tours = Number(process.env.KTA_CAVALE_PRESSION_N) || 2;
    const v = Number(process.env.KTA_CAVALE_PRESSION_V) || 2.8;
    const brut = [[], [], [], [], [], []];
    for (let k = 0; k < tours; k++) {
      for (let cran = 1; cran <= 5; cran++) {
        const r = await E(pg, "(" + mesurerPression.toString() + ")(" +
          JSON.stringify({ cran: cran, dureeS: duree, v: v }) + ")");
        if (process.env.KTA_CAVALE_PRESSION_DETAIL) console.log("    tour " + (k + 1) + " cran " + cran + " : " + JSON.stringify(r));
        brut[cran].push(r);
      }
    }
    const moy = function (l, f) { return +(l.reduce(function (s, r) { return s + f(r); }, 0) / l.length).toFixed(2); };
    const m = [];
    for (let cran = 1; cran <= 5; cran++) {
      const l = brut[cran];
      const r = { cran: cran, agents40: moy(l, function (x) { return x.agents40; }),
        voitures40: moy(l, function (x) { return x.voitures40; }), part40: moy(l, function (x) { return x.part40; }),
        premier40: moy(l, function (x) { return x.premier40 === null ? duree : x.premier40; }),
        premier40Min: Math.min.apply(null, l.map(function (x) { return x.premier40 === null ? duree : x.premier40; })),
        vus: moy(l, function (x) { return x.vus; }), arrets: moy(l, function (x) { return x.arrets; }),
        agents: moy(l, function (x) { return x.agents; }), voitures: moy(l, function (x) { return x.voitures; }),
        ms: moy(l, function (x) { return x.ms; }), msMax: Math.max.apply(null, l.map(function (x) { return x.msMax; })) };
      console.log("  ℹ️ cran " + cran + " (" + tours + " × " + duree + " s, " + v + " m/s) : " + JSON.stringify(r));
      m.push(r);
    }
    await E(pg, function () { window.KtaAddons.cavale.quitter(); });
    const P = function (r) { return +(r.agents40 + r.voitures40).toFixed(2); }, R = m.map(P);
    verifier(m[0].premier40Min >= 10 && m[1].premier40Min >= 5, "crans 1 et 2 : personne à 40 m avant le temps de " +
      "réaction (10 s, 5 s) : premier contact au plus tôt à " + m[0].premier40Min + " s et " + m[1].premier40Min + " s", m);
    verifier(R[2] > R[0] && R[3] > R[1] + 2 && R[4] > R[1] + 2 && m[3].part40 >= 0.75 && m[4].part40 >= 0.75,
      "la pression monte avec les crans : police à 40 m (agents + voitures, moyenne) " + R.join(" / ") +
      " du cran 1 au cran 5, présente " + Math.round(m[3].part40 * 100) + " % et " + Math.round(m[4].part40 * 100) +
      " % du temps aux crans 4 et 5", m);
    verifier(m[4].ms < (TEL ? 4 : 1.5), "temps du jeu par image au cran 5 (jusqu'à 10 agents et 4 voitures de police, " +
      (TEL ? "processeur x4" : "PC") + ") : " + m[4].ms + " ms en moyenne (max " + m[4].msMax + " ms)", m[4]);
    verifier(t.erreurs.length === 0, "aucune erreur de page pendant la mesure de pression", t.erreurs.slice(0, 3));
    return m;
  } finally {
    if (t.erreurs.length) console.log("  erreurs : " + JSON.stringify(t.erreurs.slice(0, 3)));
    await t.ctx.close();
  }
}

// § 12. Captures de l'interface (hors dépôt) : téléphone en portrait (390 × 844 : étoiles qui clignotent, fixes, à
// terre), en paysage (844 × 390), PC (1280 × 800 : bandeau sur une ligne) et tablette tactile (1366 × 1024 et
// 1024 × 1366), cran 3 à 5 avec quelques personnages ; chaque vue vérifie que la jauge, le nombre, les étoiles et les
// victimes ne se chevauchent pas (WebKit : KTA_MOTEURS=webkit).
// Objectif, argent et chrono dans le pire cas (nom long, arme au nom long, 4 chiffres, recherché) : colis devant soi,
// livraison en cours, planque et colis ensemble, au volant. Rien de coupé hors du nom, rien sur Quitter ni la mini-carte.
async function capturesButin(pg, nom) {
  await pg.evaluate(outils);
  await pg.evaluate(outilsButin);
  const bords = function () {
    return E(pg, function () {
      const q = function (s) { return document.querySelector("#kta-vue3d " + s); };
      const b = function (e) { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
      const carte = b(q(".cavale-carte")), quitter = b(q(".cavale-bouton")), mini = q(".kta-v3d-mini") || q("[class*=minicarte]");
      const vus = Array.prototype.filter.call(document.querySelectorAll("#kta-vue3d .cavale-obj-info, #kta-vue3d " +
        ".cavale-obj-fleche, #kta-vue3d .cavale-magot, #kta-vue3d .cavale-munitions, #kta-vue3d .cavale-duree"), function (e) {
        return e.getClientRects().length > 0 && e.textContent !== "";
      });
      const sur = function (a, c) { return a[0] < c[2] && c[0] < a[2] && a[1] < c[3] && c[1] < a[3]; };
      return { carte: carte, quitter: quitter, mini: mini ? b(mini) : null, sansMini: !mini || !sur(carte, b(mini)),
        dehors: vus.filter(function (e) { const r = b(e); return r[0] < carte[0] || r[2] > carte[2] || r[1] < carte[1] || r[3] > carte[3]; })
          .map(function (e) { return e.className + " " + e.textContent; }),
        surQuitter: vus.filter(function (e) { return sur(b(e), quitter); }).map(function (e) { return e.className; }),
        entreEux: vus.some(function (e, i) { return vus.some(function (f, j) { return j > i && sur(b(e), b(f)); }); }) };
    });
  };
  const etats = {
    colis: async function () {
      const C = window.__cv;
      C.S.vider(); C.S.figer(true); C.S.seul(true);
      const c = await C.attendre(function () { return C.b().colis; }, 8), sc = window.APP_CONFIG.scale;
      C.K.placer(c.x - 3.2 * sc, c.y, 90);
    },
    livraison: async function () {
      const C = window.__cv, c = C.b().colis;
      C.K.placer(c.x, c.y, 90);
      await C.attendre(function () { return C.b().contrat; }, 3);
    },
    arrivee: async function () {
      const C = window.__cv, k = C.b().contrat, sc = window.APP_CONFIG.scale;
      C.K.placer(k.x - 4.5 * sc, k.y, 90);
      C.S.chrono(8);
    },
    double: async function () {
      const C = window.__cv, k = C.b().contrat;
      C.S.porter(1480);
      C.S.niveau(5); C.S.horsDeVue(30);
      C.K.placer(k.x, k.y, 90);
      const q = await C.attendre(function () { return C.b().planque; }, 8), sc = window.APP_CONFIG.scale;
      C.K.placer(q.x - 4.5 * sc, q.y, 90);
      await C.attendre(function () { return C.b().colis; }, 8);
    },
    volant: async function () {
      const C = window.__cv, c = C.b().colis;
      if (c) C.K.placer(c.x, c.y, 90);
      await C.attendre(function () { return C.b().contrat; }, 3);
      const ouest = C.rel(C.b().contrat)[0] > 0;
      await C.prendre(ouest ? -58 : 58, 0, ouest ? 0 : Math.PI);
      C.S.niveau(3);
    }
  };
  for (const k of Object.keys(etats)) {
    await pg.evaluate(etats[k]);
    await pause(pg, 900);
    await pg.screenshot({ path: path.join(CAPTURES, "butin-" + nom + "-" + k + ".png") });
    const r = await bords();
    verifier(!r.dehors.length && !r.surQuitter.length && !r.entreEux && r.sansMini, "bandeau " + nom + ", " + k + " : rien de coupé ni " +
      "de superposé (" + (r.carte[2] - r.carte[0]) + " × " + (r.carte[3] - r.carte[1]) + " px)", r);
  }
  await E(pg, function () { window.__cv.descendre(); });
  await pause(pg, 400);
}

async function capturesInterface(nav) {
  fs.mkdirSync(CAPTURES, { recursive: true });
  const vues = [
    { nom: "390", vp: { width: 390, height: 844 }, tel: true, cran: 3 },
    { nom: "paysage", vp: { width: 844, height: 390 }, tel: true, cran: 4 },
    { nom: "pc", vp: { width: 1280, height: 800 }, tel: false, cran: 5 },
    { nom: "tablette", vp: { width: 1366, height: 1024 }, tel: true, cran: 5 },
    { nom: "tablette-portrait", vp: { width: 1024, height: 1366 }, tel: true, cran: 5 }
  ];
  for (const o of vues) {
    const t = await page(nav, Object.assign({ viewport: o.vp }, o.tel ? { deviceScaleFactor: 2, isMobile: true,
      hasTouch: true } : {}));
    try {
      await planFictif(t.page, 12);
      await ouvrir3D(t.page);
      await lancerPartie(t.page);
      await E(t.page, function (cran) {
        const S = window.KtaAddons.cavale.essai;
        S.figer(true); S.vider(); S.niveau(cran); S.vie(64); S.munitions("fusil", 3, 8); S.arme("fusil");
        S.poser("voiturePolice", -3, 9); S.poser("policier", 1.5, 6); S.poser("passant", -1.5, 4);
      }, o.cran);
      await pause(t.page, 600);
      if (o.nom === "390") await t.page.screenshot({ path: path.join(CAPTURES, "cavale-390-clignote.png") });
      await pause(t.page, 3000);
      await t.page.screenshot({ path: path.join(CAPTURES, "cavale-" + o.nom + ".png") });
      const r = await E(t.page, function () {
        const el = document.querySelector("#kta-vue3d .cavale-carte").getBoundingClientRect();
        return { l: Math.round(el.left), t: Math.round(el.top), w: Math.round(el.width), h: Math.round(el.height) };
      });
      console.log("  ℹ️ bandeau " + o.nom + " : " + JSON.stringify(r));
      // Jauge, nombre, étoiles et victimes côte à côte, sans chevauchement (WebKit : flex-basis de la jauge oublié).
      const rang = await E(t.page, function () {
        const q = function (s) { return document.querySelector("#kta-vue3d " + s).getBoundingClientRect(); };
        const j = q(".cavale-jauge"), v = q(".cavale-val"), e = q(".cavale-etoiles"), x = q(".cavale-victimes");
        return { jauge: Math.round(j.width), finJauge: Math.round(j.right), debutVal: Math.round(v.left),
          finVal: Math.round(v.right), debutEtoiles: Math.round(e.left), finEtoiles: Math.round(e.right),
          debutVictimes: Math.round(x.left) };
      });
      verifier(rang.finJauge <= rang.debutVal && rang.finVal <= rang.debutEtoiles && rang.finEtoiles <= rang.debutVictimes,
        "bandeau " + o.nom + " : jauge, vie, étoiles et victimes sans chevauchement", rang);
      await capturesButin(t.page, o.nom);
      if (o.nom === "390" || o.nom === "paysage") {
        await E(t.page, function () { window.KtaAddons.cavale.essai.porter(90); window.KtaAddons.cavale.essai.aTerre("terre"); });
        await pause(t.page, 300);
        await t.page.screenshot({ path: path.join(CAPTURES, "cavale-" + o.nom + "-terre.png") });
      }
    } finally { await t.ctx.close(); }
  }
  console.log("  ℹ️ captures : " + CAPTURES);
}

// Lancement par la fenêtre d'avant la partie, case « Sang » mise à `sang` (undefined : laissée telle quelle).
// → { case: présente, coche: état lu à l'ouverture, texte: texte de la fenêtre }.
async function lancerAvecCase(pg, sang) {
  const charge = await pg.evaluate(function () { return !!(window.KtaAddons && window.KtaAddons.cavale); });
  if (!charge) await toucherManette(pg);
  return pg.evaluate(async function (o) {
    const w = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
    if (o.charge) window.KtaAddons.cavale.lancer();
    for (let i = 0; i < 120 && !document.getElementById("kta-confirm-oui"); i++) await w(50);
    const cb = document.getElementById("kta-confirm-case"), oui = document.getElementById("kta-confirm-oui");
    const boite = oui.closest("[role=dialog]") || oui.parentNode.parentNode;
    const r = { case: !!cb, coche: !!cb && cb.checked, label: cb ? cb.nextElementSibling.textContent : null,
      texte: boite ? boite.textContent : "" };
    if (cb && typeof o.sang === "boolean" && cb.checked !== o.sang) cb.click();
    oui.click();
    for (let i = 0; i < 80 && !window.KtaAddons.cavale.etat().partie; i++) await w(50);
    return r;
  }, { charge: charge, sang: sang });
}

// § 33. Sang, corps, victimes : ancien record lu sans erreur, case « Sang » (cochée par défaut, gardée), corps qui
// restent couchés avec leur flaque, plafond de 30 (le plus ancien s'efface), écrasé au volant (traînée, pare-brise
// taché qui se dissipe), compteur du bandeau, détail à la fin de la partie, record de victimes, case décochée (corps
// sans sang). Captures à 390 × 844 (à pied, au volant après un écrasement) et au PC si KTA_CAVALE_CAPTURES.
async function sectionSang(nav) {
  console.log("Cavale — 33. sang, corps et victimes");
  const t = await page(nav, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true,
    hasTouch: true });
  const pg = t.page, avertSon = [];
  pg.on("console", function (m) { if (/\[Commun\] son/.test(m.text())) avertSon.push(m.text().slice(0, 200)); });
  try {
    await planVoitures(pg, false);
    await ouvrir3D(pg);
    // Ancien enregistrement (avant le record de victimes et la case) : lu tel quel, sans erreur.
    await E(pg, function () { localStorage.setItem("myktamap_cavale_v1", JSON.stringify({ cavale: 75, niveau: 3 })); });
    const l1 = await lancerAvecCase(pg);
    await pg.evaluate(outils);
    const ancien = await E(pg, async function () {
      const C = window.__cv;
      await C.w(400);
      return { records: C.et().records, vue: C.et().vue, sang: C.et().sang };
    });
    verifier(l1.case && l1.coche && /Sang/.test(l1.label) && /Record : 3 étoiles/.test(l1.texte) &&
      !/victime|1:15/.test(l1.texte) && ancien.records.recherche === 0 && ancien.records.niveau === 3 &&
      ancien.records.victimes === 0 && ancien.sang === true && ancien.vue.record === "3" &&
      /^Record : 3 étoiles$/.test(ancien.vue.recordTitre) &&
      ancien.vue.victimes === "0" && ancien.vue.victimesSvg === 1 && t.erreurs.length === 0,
    "ancien record { cavale, niveau } lu sans erreur (0 victime, ancienne durée tue), case « Sang » cochée par défaut, compteur 0 au " +
      "bandeau", { l1: l1, ancien: ancien, erreurs: t.erreurs });

    const corps = await E(pg, async function () {
      const C = window.__cv, S = C.S;
      S.figer(true); S.viderTout(); S.niveau(0);
      S.abattre("passant", 0.6, 5); S.abattre("policier", -1.5, 6);
      await C.w(150);
      const tot = C.et().monde;
      const gerbes = tot.sang.gerbes;
      await C.w(5200);
      const m = C.et().monde;
      return { gerbes: gerbes, morts: m.morts, corps: m.corps, gisants: m.gisants, flaques: m.flaques, trainees: m.trainees,
        victimes: C.et().victimes, bandeau: C.et().vue.victimes, gerbesApres: m.sang.gerbes };
    });
    verifier(corps.morts === 2 && corps.corps === 2 && corps.gisants === 2 && corps.flaques === 2 &&
      corps.trainees === 0 && corps.gerbes === 2 && corps.gerbesApres === 0 && corps.victimes.total === 2 &&
      corps.victimes.passants === 1 && corps.victimes.policiers === 1 && corps.bandeau === "2",
    "tués par balle : couchés et toujours là 5 s après (flaque étalée, gerbe à l'impact retombée), 2 victimes au " +
      "bandeau (1 passant, 1 policier)", corps);
    if (CAPTURES) {
      await E(pg, function () { window.KtaAddons.cavale.essai.abattre("passant", 1.2, 3.2); });
      await pause(pg, 4800);
      await pg.screenshot({ path: path.join(CAPTURES, "cavale-390-corps.png") });
    }

    const plafond = await E(pg, async function () {
      const C = window.__cv, S = C.S;
      S.viderTout();
      const v0 = C.et().victimes.total, ids = [];
      for (let i = 0; i < 33; i++) ids.push(S.abattre(i % 4 ? "passant" : "policier", (i % 6) * 1.5 - 4, 6 + Math.floor(i / 6) * 1.5));
      await C.w(300);
      const m = C.et().monde, reste = m.liste.filter(function (o) { return o.mort; }).map(function (o) { return o.id; });
      return { morts: m.morts, corps: m.corps, flaques: m.flaques, premiers: ids.slice(0, 3).filter(function (i) {
        return reste.indexOf(i) >= 0; }).length, derniers: ids.slice(3).every(function (i) { return reste.indexOf(i) >= 0; }),
        victimes: C.et().victimes.total - v0 };
    });
    verifier(plafond.morts === 30 && plafond.corps === 30 && plafond.flaques === 30 && plafond.premiers === 0 &&
      plafond.derniers && plafond.victimes === 33, "33 tués de plus : 30 corps au plus, les 3 plus anciens effacés " +
      "avec leur flaque, les 33 victimes comptées", plafond);

    // Écrasé au volant : traînée dans le sens de la voiture, pare-brise taché qui se dissipe.
    const ecrase = await E(pg, async function () {
      const C = window.__cv, S = C.S;
      S.figer(false);
      await C.prendre(-58, 0, 0);
      S.viderTout(); S.niveau(0); S.pietonsFiges(true);
      const q = C.P(-49, 0.3);
      S.poserA("passant", q.x, q.y);
      S.vitesse(8); S.commande({ gaz: 0.5 });
      let r = null;
      for (let i = 0; i < 40 && !r; i++) {
        await C.w(50);
        if (C.et().renverses > 0) r = C.et();
      }
      S.commande({ frein: 1 });
      await C.w(250);
      S.commande(null); S.vitesse(0);
      const m = C.et().monde, o = m.liste.find(function (x) { return x.mort; });
      const juste = { morts: m.morts, trainees: m.trainees, flaques: m.flaques, sang: m.sang, cap: C.et().conduite.cap,
        victimes: C.et().victimes, bandeau: C.et().vue.victimes, auVolant: C.et().conduite.auVolant };
      return { juste: juste, mort: o };
    });
    const pb = ecrase.juste.sang;
    verifier(ecrase.juste.morts === 1 && ecrase.juste.trainees === 1 && ecrase.juste.flaques === 1 && pb.taches >= 2 &&
      pb.opacite > 0.8 && pb.ecran && pb.ecran.every(function (e) { return e[1] < 0.75 && e[0] > 0 && e[0] < 1; }) &&
      ecrase.juste.victimes.passants >= 1, "passant écrasé : couché avec flaque et traînée, " + pb.taches +
      " taches sur le pare-brise (au-dessus du tableau de bord)", ecrase.juste);
    if (CAPTURES) await pg.screenshot({ path: path.join(CAPTURES, "cavale-390-pare-brise.png") });
    const dissipe = await E(pg, async function () {
      const C = window.__cv;
      await C.w(3400);
      const mi = C.et().monde.sang;
      await C.w(1500);
      const fin = C.et().monde.sang;
      window.KtaAddons.cavale.essai.commande(null);
      return { milieu: mi, fin: fin };
    });
    verifier(dissipe.milieu.opacite > 0 && dissipe.milieu.opacite < 0.88 && dissipe.fin.taches === 0,
      "pare-brise : les taches pâlissent puis disparaissent (≈ 4,6 s)", dissipe);

    // Fin de partie : détail des victimes, record de victimes, puis repartir efface les corps et remet à 0.
    const finPartie = await E(pg, async function () {
      const C = window.__cv, S = C.S;
      await C.descendre();
      S.abattre("policier", 0, 5); S.abattre("passant", 1, 6);
      await C.w(100);
      const v = C.et().victimes;
      S.aTerre("terre");
      await C.w(300);
      const carte = { fin: C.et().vue.fin, victimes: C.et().vue.finVictimes, records: C.et().records,
        cle: JSON.parse(localStorage.getItem("myktamap_cavale_v1")) };
      S.repartirTout();
      for (let i = 0; i < 60 && C.et().fin; i++) await C.w(50);
      await C.w(300);
      return { v: v, carte: carte, apres: { morts: C.et().monde.morts, victimes: C.et().victimes, bandeau: C.et().vue.victimes,
        record: C.et().vue.record, titre: C.et().vue.recordTitre } };
    });
    const vf = finPartie.v;
    verifier(finPartie.carte.fin && finPartie.carte.victimes === "Victimes : " + vf.passants + " passants et " +
      vf.policiers + " policiers" && finPartie.carte.records.victimes === vf.total &&
      finPartie.carte.cle.victimes === vf.total && finPartie.carte.cle.cavale === 75 && finPartie.carte.cle.sang === true,
    "à terre : « " + finPartie.carte.victimes + " », record de victimes (" + vf.total + ") gardé avec les autres " +
      "sous myktamap_cavale_v1", finPartie);
    verifier(finPartie.apres.morts === 0 && finPartie.apres.victimes.total === 0 && finPartie.apres.bandeau === "0" &&
      finPartie.apres.record.split("\u00a0·\u00a0").slice(-2).join("/") === "3/" + vf.total &&
      finPartie.apres.titre.indexOf("victimes : " + vf.total) > 0,
    "repartir (nouvelle partie) : corps effacés, compteur à 0, record de victimes au bandeau (" +
      finPartie.apres.titre + ")", finPartie.apres);
    if (CAPTURES) {
      await E(pg, function () {
        const S = window.KtaAddons.cavale.essai;
        S.abattre("passant", 1, 5); S.abattre("passant", -1, 6); S.abattre("policier", 0, 7); S.aTerre("terre");
      });
      await pause(pg, 300);
      await pg.screenshot({ path: path.join(CAPTURES, "cavale-390-fin-victimes.png") });
      await pause(pg, 3000);
    }
    await E(pg, function () { window.KtaAddons.cavale.quitter(); });
    await pause(pg, 300);

    // Case décochée : gardée sur l'appareil ; corps couchés sans flaque, gerbe, traînée ni pare-brise.
    await lancerAvecCase(pg, false);
    await pg.evaluate(outils);
    const sans = await E(pg, async function () {
      const C = window.__cv, S = C.S;
      S.figer(true); S.viderTout(); S.niveau(0);
      S.abattre("passant", 0.6, 5);
      await C.w(100);
      const tir = C.et().monde;
      await C.w(1000);
      const couche = C.et().monde;
      S.figer(false);
      await C.prendre(-58, 0, 0);
      S.viderTout(); S.pietonsFiges(true);
      const q = C.P(-49, 0.3);
      S.poserA("passant", q.x, q.y);
      S.vitesse(8); S.commande({ gaz: 0.5 });
      for (let i = 0; i < 40 && !C.et().renverses; i++) await C.w(50);
      await C.w(100);
      const m = C.et().monde;
      S.commande(null); S.vitesse(0);
      return { sang: C.et().sang, gerbes: tir.sang.gerbes, couche: { morts: couche.morts, gisants: couche.gisants,
        flaques: couche.flaques }, ecrase: { morts: m.morts, trainees: m.trainees, flaques: m.flaques, taches: m.sang.taches,
        gerbes: m.sang.gerbes, renverses: C.et().renverses }, cle: JSON.parse(localStorage.getItem("myktamap_cavale_v1")) };
    });
    verifier(sans.sang === false && sans.gerbes === 0 && sans.couche.morts === 1 && sans.couche.gisants === 1 &&
      sans.couche.flaques === 0 && sans.ecrase.renverses >= 1 && sans.ecrase.morts === 1 && sans.ecrase.trainees === 0 &&
      sans.ecrase.flaques === 0 && sans.ecrase.taches === 0 && sans.ecrase.gerbes === 0 && sans.cle.sang === false,
    "case « Sang » décochée : corps couchés, ni flaque, ni gerbe, ni traînée, ni pare-brise ; choix gardé", sans);
    await E(pg, function () { window.KtaAddons.cavale.quitter(); });
    await pause(pg, 300);
    const l3 = await lancerAvecCase(pg, true);
    await E(pg, function () { window.KtaAddons.cavale.quitter(); });
    verifier(l3.case && !l3.coche, "relancé : la case revient décochée (gardée sur l'appareil)", l3);

    // Ancien enregistrement abîmé : valeurs par défaut, sans erreur.
    await E(pg, function () {
      localStorage.setItem("myktamap_cavale_v1", JSON.stringify({ cavale: "x", niveau: null, victimes: -4, sang: "?" }));
    });
    const l4 = await lancerAvecCase(pg);
    const abime = await E(pg, function () { const e = window.KtaAddons.cavale.etat(); return { records: e.records, sang: e.sang }; });
    await E(pg, function () { window.KtaAddons.cavale.quitter(); });
    verifier(l4.coche && abime.records.recherche === 0 && abime.records.victimes === 0 && abime.sang === true,
      "enregistrement abîmé : records à 0, case cochée, sans erreur", { l4: l4, abime: abime });
    // Son de l'écrasement : la recette tourne sans erreur quand le contexte audio joue (sans geste réel, il peut
    // rester suspendu : dit, pas compté).
    const son = await E(pg, async function () {
      const S = window.KtaAddonsCommun.son;
      S.demarrer();
      await new Promise(function (ok) { setTimeout(ok, 300); });
      const ctx = S.etat().contexte;
      if (ctx === "running") S.jouer("ecrase", 0.55, 30);
      await new Promise(function (ok) { setTimeout(ok, 300); });
      S.arreter();
      return ctx;
    });
    if (son === "running") {
      verifier(!avertSon.length, "son de l'écrasement (choc sourd et craquement) joué sans erreur", avertSon);
    } else console.log("  ℹ️ son de l'écrasement non joué : contexte audio « " + son + " » sans geste réel");
    verifier(t.erreurs.length === 0, "aucune erreur de page (sang, corps, victimes)", t.erreurs.slice(0, 3));
  } finally {
    if (t.erreurs.length) console.log("  erreurs : " + JSON.stringify(t.erreurs.slice(0, 3)));
    await t.ctx.close();
  }
  if (CAPTURES) {
    const c = await page(nav, { viewport: { width: 1280, height: 800 } });
    try {
      await planFictif(c.page, 12);
      await ouvrir3D(c.page);
      await lancerPartie(c.page);
      await E(c.page, async function () {
        const S = window.KtaAddons.cavale.essai, w = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
        S.figer(true); S.vider(); S.niveau(3);
        S.abattre("policier", -1, 5); S.abattre("passant", 1.5, 7); S.abattre("passant", 0.5, 3.5, 0.3);
        S.poser("policier", 2.5, 9);
        await w(5000);
      });
      await c.page.screenshot({ path: path.join(CAPTURES, "cavale-pc-corps.png") });
    } finally { await c.ctx.close(); }
    console.log("  ℹ️ captures sang : " + CAPTURES);
  }
}

// § 34. Coût des corps aux crans 4 et 5 (grand réseau du § 31, même marche que le § 32) : sans corps, puis avec 30
// corps couchés et leur flaque autour du départ. KTA_CAVALE_TEL=1 : processeur ralenti x4.
async function sectionCorps(nav) {
  console.log("Cavale — 34. coût des corps aux crans 4-5");
  const t = await page(nav);
  const pg = t.page;
  try {
    await planGrand(pg);
    await ouvrir3D(pg);
    await lancerPartie(pg);
    if (TEL) {
      const cdp = await t.ctx.newCDPSession(pg);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      console.log("  ℹ️ processeur ralenti x4 (KTA_CAVALE_TEL)");
    }
    const duree = Number(process.env.KTA_CAVALE_PRESSION_S) || 20;
    const m = {};
    for (const avec of [false, true]) {
      for (const cran of [4, 5]) {
        if (avec) {
          await E(pg, async function () {
            const S = window.KtaAddons.cavale.essai;
            S.vider();
            for (let i = 0; i < 30; i++) S.abattre(i % 3 ? "passant" : "policier", (i % 6) * 1.6 - 4, 3 + Math.floor(i / 6) * 1.6);
            await new Promise(function (ok) { setTimeout(ok, 300); });
          });
        }
        const r = await E(pg, "(" + mesurerPression.toString() + ")(" +
          JSON.stringify({ cran: cran, dureeS: duree, v: 2.8, garderCorps: avec }) + ")");
        const k = (avec ? "avec" : "sans") + cran;
        m[k] = { ms: r.ms, msMax: r.msMax, corps: r.corps, agents: r.agents, voitures: r.voitures };
        console.log("  ℹ️ cran " + cran + (avec ? ", 30 corps" : ", sans corps") + " : " + JSON.stringify(m[k]));
      }
    }
    // Rendu : appels de dessin et triangles de la scène, 30 corps et leur flaque devant le joueur (pire cas : tous
    // dans le champ), et images par seconde de la page (le jeu demande une image toutes les 33 ms au plus).
    const rendu = await E(pg, async function () {
      const S = window.KtaAddons.cavale.essai, K = window.KtaVue3D;
      const w = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
      const lire = async function () {
        let n = 0;
        const t0 = performance.now();
        await new Promise(function (ok) {
          const f = function () { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else ok(); };
          requestAnimationFrame(f);
        });
        const k = K.etat();
        return { appels: k.appels, triangles: k.triangles, ips: +(n / ((performance.now() - t0) / 1000)).toFixed(1) };
      };
      S.niveau(0); S.figer(true); S.vider();
      await w(1500);
      const sans = await lire();
      for (let i = 0; i < 30; i++) S.abattre(i % 3 ? "passant" : "policier", (i % 6) * 1.6 - 4, 3 + Math.floor(i / 6) * 1.6);
      await w(5200);
      const avec = await lire();
      S.figer(false);
      return { sans: sans, avec: avec };
    });
    console.log("  ℹ️ rendu, 30 corps dans le champ : " + JSON.stringify(rendu));
    await E(pg, function () { window.KtaAddons.cavale.quitter(); });
    verifier(m.avec4.corps >= 25 && m.avec5.corps >= 25, "corps présents pendant la mesure (" + m.avec4.corps + ", " +
      m.avec5.corps + ")", m);
    verifier(m.avec5.ms < (TEL ? 4 : 1.5) && m.avec4.ms < (TEL ? 4 : 1.5), "temps du jeu par image aux crans 4 et 5 avec " +
      "30 corps (" + (TEL ? "processeur x4" : "PC") + ") : " + m.avec4.ms + " / " + m.avec5.ms + " ms (sans corps " +
      m.sans4.ms + " / " + m.sans5.ms + ")", m);
    verifier(t.erreurs.length === 0, "aucune erreur de page pendant la mesure des corps", t.erreurs.slice(0, 3));
  } finally {
    if (t.erreurs.length) console.log("  erreurs : " + JSON.stringify(t.erreurs.slice(0, 3)));
    await t.ctx.close();
  }
}

// ── 35. Au doigt : vrais touchers (page.touchscreen.tap, pas de click()), Chromium et WebKit ─────────────────
// Téléphone (390 × 844, 844 × 390) et tablette 13" (1024 × 1366, 1366 × 1024), joystick de la vue ; plus l'écran
// tactile d'un PC (pavé de la vue, 1366 × 1024). Chaque bouton est sous son propre centre (rien posé dessus), case
// « Sang » et Lancer au doigt, Arme, Tirer, Monter / Descendre, Quitter qui ferme la partie ; place des boutons de tir
// (tablette : à hauteur de pouce, téléphone : en bas comme avant), sans chevauchement avec le joystick, le pavé, la
// mini-carte ni le bandeau.
const VUES_TACTILES = [
  { nom: "tel-portrait", vp: { width: 390, height: 844 }, commandes: "joystick", tablette: false },
  { nom: "tel-paysage", vp: { width: 844, height: 390 }, commandes: "joystick", tablette: false },
  { nom: "ipad-portrait", vp: { width: 1024, height: 1366 }, commandes: "joystick", tablette: true },
  { nom: "ipad-paysage", vp: { width: 1366, height: 1024 }, commandes: "joystick", tablette: true },
  { nom: "pc-tactile", vp: { width: 1366, height: 1024 }, commandes: "pave", tablette: true }
];

// Boîtes (l, t, r, b) des commandes de Cavale et de la vue, et ce qui est sous le centre de chaque bouton de Cavale.
function lireCommandes(pg) {
  return pg.evaluate(function () {
    const q = function (s) { return document.querySelector("#kta-vue3d " + s); };
    const boite = function (el) {
      if (!el || !el.getClientRects().length) return null;
      const r = el.getBoundingClientRect();
      return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) };
    };
    const dessous = function (el) {
      if (!el || !el.getClientRects().length) return null;
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const s = document.elementFromPoint(x, y);
      return s === el || el.contains(s) ? "lui" : (s ? (s.className && s.className.baseVal !== undefined ?
        s.className.baseVal : s.className) || s.tagName : "rien");
    };
    const B = { quitter: q(".cavale-bouton"), tirer: q(".cavale-tirer"), arme: q(".cavale-changer"),
      monter: q(".cavale-monter"), accelerer: q(".cavale-accelerer") };
    const r = { vh: window.innerHeight, vw: window.innerWidth, boites: {}, dessous: {} };
    Object.keys(B).forEach(function (k) { r.boites[k] = boite(B[k]); r.dessous[k] = dessous(B[k]); });
    r.boites.carte = boite(q(".cavale-carte"));
    r.boites.stick = boite(q(".kta-v3d-stick"));
    r.boites.pave = boite(q(".kta-v3d-pad"));
    r.boites.miniCarte = boite(q(".kta-v3d-minicarte"));
    r.boites.boussole = boite(q(".kta-v3d-boussole"));
    r.boites.volant = boite(q(".cavale-volant-anneau"));
    return r;
  });
}

function seCroisent(a, b) { return !!a && !!b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b; }

// Toucher au centre d'un élément de la vue (vrai toucher : touchstart / pointer / click synthétisé par le navigateur).
async function toucher(pg, sel) {
  const r = await pg.evaluate(function (s) {
    const el = document.querySelector(s);
    if (!el || !el.getClientRects().length) return null;
    const b = el.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  }, sel);
  if (!r) return false;
  await pg.touchscreen.tap(r.x, r.y);
  await pg.waitForTimeout(250);
  return true;
}

// Accélérer au volant. Chromium : un vrai doigt tenu (CDP, Input.dispatchTouchEvent), tout droit. Puis, dans les deux
// moteurs, deux doigts en événements de pointeur : Accélérer tenu, le joystick-volant tourne, puis tiré vers le bas
// (freine), puis les deux levés. → { reel, tenu, braque, frein, leve } (km/h, volant, état du bouton).
async function accelererAuDoigt(pg, moteur) {
  const centre = function () {
    return E(pg, function () {
      const b = document.querySelector("#kta-vue3d .cavale-accelerer").getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    });
  };
  let reel = null;
  if (moteur === "chromium") {
    await E(pg, function () { window.__cv.S.vitesse(0); });
    const a = await centre(), cdp = await pg.context().newCDPSession(pg);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: a.x, y: a.y, id: 1 }] });
    await pg.waitForTimeout(1200);
    const kmh = (await etat(pg)).conduite.kmh;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await pg.waitForTimeout(200);
    reel = { kmh: kmh, relache: !(await etat(pg)).vue.accelere };
    await cdp.detach();
  }
  const r = await E(pg, async function () {
    const C = window.__cv, q = function (s) { return document.querySelector("#kta-vue3d " + s); };
    const centreDe = function (el) {
      const b = el.getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    };
    const envoyer = function (el, type, id, x, y) {
      el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", isPrimary: id === 21,
        clientX: x, clientY: y, bubbles: true, cancelable: true }));
    };
    const lire = function () {
      const c = C.et().conduite;
      return { kmh: c.kmh, volant: c.volant, accelere: C.et().vue.accelere,
        actif: q(".cavale-accelerer").classList.contains("cavale-accelerer-actif") };
    };
    C.S.vitesse(0);
    await C.w(100);
    const g = q(".cavale-accelerer"), z = q(".cavale-volant"), a = centreDe(g);
    const an = centreDe(q(".cavale-volant-anneau"));
    envoyer(g, "pointerdown", 21, a.x, a.y);
    await C.w(1500);
    const tenu = lire();
    envoyer(z, "pointerdown", 22, an.x, an.y);
    envoyer(z, "pointermove", 22, an.x - 16, an.y);
    await C.w(400);
    const braque = lire();
    envoyer(z, "pointermove", 22, an.x, an.y + 40);
    await C.w(700);
    const frein = lire();
    envoyer(z, "pointerup", 22, an.x, an.y + 40);
    envoyer(g, "pointerup", 21, a.x, a.y);
    await C.w(600);
    const leve = lire();
    C.S.vitesse(0);
    return { tenu: tenu, braque: braque, frein: frein, leve: leve };
  });
  r.reel = reel;
  return r;
}

async function sectionTactile(nav) {
  for (const moteur of lancerNavigateur.moteurs()) {
    const nv = moteur === "chromium" ? nav : await lancerNavigateur.lancerMoteur("webkit");
    if (!nv) { console.log("  ⚠️ " + moteur + " absent : sauté"); continue; }
    try {
      for (const o of VUES_TACTILES) {
        const nom = moteur + " " + o.nom;
        console.log("Cavale — 35. au doigt : " + nom);
        const t = await page(nv, { viewport: o.vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
        const pg = t.page;
        try {
          await planVoitures(pg, false);
          await ouvrir3D(pg, o.commandes);
          const charge = await E(pg, function () { return !!(window.KtaAddons && window.KtaAddons.cavale); });
          if (!charge) await toucherManette(pg);
          else await E(pg, function () { window.KtaAddons.cavale.lancer(); });
          await attendre(pg, function () { return !!document.getElementById("kta-confirm-oui"); }, 15000);
          await pg.waitForTimeout(300);
          const coche0 = await E(pg, function () { return document.getElementById("kta-confirm-case").checked; });
          await toucher(pg, "#kta-confirm-case");
          const coche1 = await E(pg, function () { return document.getElementById("kta-confirm-case").checked; });
          await toucher(pg, "#kta-confirm-case");
          const coche2 = await E(pg, function () { return document.getElementById("kta-confirm-case").checked; });
          verifier(coche1 === !coche0 && coche2 === coche0, nom + " : case « Sang » au doigt (décochée puis recochée)",
            [coche0, coche1, coche2]);
          await toucher(pg, "#kta-confirm-oui");
          await attendre(pg, function () { return window.KtaAddons.cavale.etat().partie; }, 8000).catch(function () {});
          const lance = await E(pg, function () { return window.KtaAddons.cavale.etat().partie; });
          verifier(lance, nom + " : Lancer au doigt démarre la partie");
          if (!lance) continue;
          await pg.evaluate(outils);
          await E(pg, function () {
            const S = window.KtaAddons.cavale.essai;
            S.seul(true); S.viderTout(); S.pietonsFiges(true); S.figer(true);
            S.munitions("pistolet", 6, 12); S.arme("poing");
          });
          await pg.waitForTimeout(400);
          const pied = await lireCommandes(pg);
          if (CAPTURES) await pg.screenshot({ path: path.join(CAPTURES, "cavale-doigt-" + moteur + "-" + o.nom + ".png") });
          const D = pied.dessous, Bx = pied.boites;
          verifier(!Bx.accelerer, nom + " : à pied, pas de bouton Accélérer", Bx.accelerer);
          verifier(D.quitter === "lui" && D.tirer === "lui" && D.arme === "lui", nom + " : à pied, Quitter, Tirer et " +
            "Arme sous le doigt (rien posé dessus)", D);
          // Place des boutons de tir : tablette = à hauteur de pouce (centre de Tirer entre 60 et 80 % de la hauteur),
          // téléphone = en bas (14 px du bord, inchangé).
          const yTir = (Bx.tirer.t + Bx.tirer.b) / 2 / pied.vh;
          if (o.tablette) {
            verifier(yTir >= 0.6 && yTir <= 0.8, nom + " : Tirer à hauteur de pouce (" + Math.round(yTir * 100) +
              " % de la hauteur)", Bx.tirer);
          } else {
            verifier(pied.vh - Bx.tirer.b === 14, nom + " : Tirer en bas, comme avant (" + (pied.vh - Bx.tirer.b) +
              " px du bord)", Bx.tirer);
          }
          const autour = ["carte", "stick", "pave", "miniCarte", "boussole"];
          const chevauche = [];
          ["tirer", "arme"].forEach(function (b) {
            autour.forEach(function (a) { if (seCroisent(Bx[b], Bx[a])) chevauche.push(b + "/" + a); });
          });
          if (seCroisent(Bx.tirer, Bx.arme)) chevauche.push("tirer/arme");
          verifier(!chevauche.length, nom + " : Tirer et Arme ne recouvrent ni le bandeau, ni le joystick, ni le pavé, " +
            "ni la mini-carte, ni la boussole", { chevauche: chevauche, boites: Bx });
          // Arme et Tirer au doigt.
          const a0 = (await etat(pg)).arme;
          await toucher(pg, "#kta-vue3d .cavale-changer");
          const a1 = (await etat(pg)).arme;
          verifier(a1 !== a0, nom + " : Arme au doigt change d'arme", [a0, a1]);
          await E(pg, function () { window.KtaAddons.cavale.essai.arme("pistolet"); });
          await pg.waitForTimeout(200);
          const t0 = (await etat(pg)).tirs;
          await toucher(pg, "#kta-vue3d .cavale-tirer");
          const t1 = (await etat(pg)).tirs;
          verifier(t1 === t0 + 1, nom + " : Tirer au doigt tire une balle", [t0, t1]);
          // Monter au doigt : une voiture garée à côté.
          await E(pg, async function () {
            const C = window.__cv, p = C.P(1.8, 0.4);
            C.S.poserA("voiturePoi", p.x, p.y, { cap: 0 });
            for (let i = 0; i < 30 && !C.et().prenable; i++) await C.w(100);
          });
          await pg.waitForTimeout(300);
          const prenable = !!(await etat(pg)).prenable;
          const avantMonter = await lireCommandes(pg);
          verifier(prenable && avantMonter.dessous.monter === "lui", nom + " : Monter montré et sous le doigt",
            { prenable: prenable, dessous: avantMonter.dessous.monter, boite: avantMonter.boites.monter });
          await toucher(pg, "#kta-vue3d .cavale-monter");
          await pg.waitForTimeout(300);
          const volant = (await etat(pg)).conduite.auVolant;
          verifier(volant, nom + " : Monter au doigt met au volant");
          if (volant) {
            const v = await lireCommandes(pg);
            if (CAPTURES) {
              await pg.screenshot({ path: path.join(CAPTURES, "cavale-doigt-" + moteur + "-" + o.nom + "-volant.png") });
            }
            const chv = [];
            ["monter", "accelerer"].forEach(function (b) {
              ["carte", "miniCarte", "boussole", "volant", "pave"].forEach(function (a) {
                if (seCroisent(v.boites[b], v.boites[a])) chv.push(b + "/" + a);
              });
            });
            if (seCroisent(v.boites.monter, v.boites.accelerer)) chv.push("monter/accelerer");
            verifier(!chv.length && v.dessous.monter === "lui" && v.dessous.quitter === "lui" &&
              v.dessous.accelerer === "lui", nom + " : au volant, Accélérer, Descendre et Quitter sous le doigt, rien " +
              "ne se recouvre", { chevauche: chv, dessous: v.dessous, boites: v.boites });
            // Ni voyant, ni compteur, ni haut du volant du tableau de bord sous Accélérer.
            const tb = await lireTableau(pg);
            const sousGaz = tb.voyants.concat([tb.compteur, tb.volantHaut]).filter(function (q) {
              const r = v.boites.accelerer;
              return !!r && q[0] >= r.l && q[0] <= r.r && q[1] >= r.t && q[1] <= r.b;
            });
            verifier(sousGaz.length === 0, nom + " : tableau de bord lisible, rien sous Accélérer",
              { accelerer: v.boites.accelerer, voyants: tb.voyants });
            const gaz = await accelererAuDoigt(pg, moteur);
            console.log("  ℹ️ accélérer " + nom + " : " + JSON.stringify(gaz));
            verifier(gaz.tenu.kmh >= 8 && gaz.tenu.actif && gaz.braque.volant <= -0.2 && gaz.braque.accelere,
              nom + " : Accélérer tenu, la vitesse monte (" + gaz.tenu.kmh + " km/h) ; le joystick-volant tourne " +
              "pendant ce temps (volant " + gaz.braque.volant + "), Accélérer reste tenu", gaz);
            verifier(gaz.frein.kmh < gaz.braque.kmh && gaz.leve.kmh < gaz.frein.kmh + 1 && !gaz.leve.actif &&
              gaz.leve.accelere === false, nom + " : joystick-volant vers le bas l'emporte (freine), relâché la voiture " +
              "ralentit", gaz);
            if (gaz.reel) {
              verifier(gaz.reel.kmh >= 8 && gaz.reel.relache, nom + " : vrai doigt tenu sur Accélérer (" + gaz.reel.kmh +
                " km/h), relâché", gaz.reel);
            }
            await E(pg, function () { window.__cv.S.vitesse(0); });
            await toucher(pg, "#kta-vue3d .cavale-monter");
            await pg.waitForTimeout(300);
            verifier(!(await etat(pg)).conduite.auVolant, nom + " : Descendre au doigt");
          }
          // Quitter au doigt.
          await toucher(pg, "#kta-vue3d .cavale-bouton");
          await pg.waitForTimeout(400);
          const fini = await E(pg, function () {
            return { partie: window.KtaAddons.cavale.etat().partie, hud: !!document.querySelector(".cavale-racine") };
          });
          verifier(!fini.partie && !fini.hud, nom + " : Quitter au doigt ferme la partie", fini);
          const err = t.erreurs.filter(function (m) { return !/essai : partie plantée/.test(m); });
          verifier(err.length === 0, nom + " : aucune erreur de page", err.slice(0, 3));
        } finally { await t.ctx.close(); }
      }
    } finally { if (nv !== nav) await nv.close(); }
  }
}

// § 36. L'autre jeu (add-on mkmg) au doigt : mini-carte montrée, son panneau est à gauche, dans la zone du joystick.
async function sectionMkmg(nav) {
  for (const moteur of lancerNavigateur.moteurs()) {
    const nv = moteur === "chromium" ? nav : await lancerNavigateur.lancerMoteur("webkit");
    if (!nv) { console.log("  ⚠️ " + moteur + " absent : sauté"); continue; }
    try {
      for (const o of VUES_TACTILES.slice(0, 4)) {
        const nom = moteur + " " + o.nom + " (mkmg)";
        console.log("Cavale — 36. l'autre jeu au doigt : " + nom);
        const t = await page(nv, { viewport: o.vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
        const pg = t.page;
        try {
          await planVoitures(pg, false);
          await ouvrir3D(pg, o.commandes);
          await E(pg, async function () {
            await window.KtaRegistreAddons.charger({ nom: "mkmg", entree: "js/coeur.js" });
            window.KtaAddons.mkmg.lancer();
          });
          await attendre(pg, function () { return !!document.getElementById("kta-confirm-oui"); }, 15000);
          await pg.waitForTimeout(300);
          await toucher(pg, "#kta-confirm-oui");
          await attendre(pg, function () { return !!document.querySelector(".mkmg-panneau .mkmg-bouton"); }, 10000);
          await pg.waitForTimeout(900);
          const r = await E(pg, function () {
            const lui = function (s) {
              const el = document.querySelector(s), b = el.getBoundingClientRect();
              const x = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
              return x === el || el.contains(x) ? "lui" : String(x && x.className);
            };
            const z = document.querySelector(".kta-v3d-stick-zone").getBoundingClientRect();
            const j = document.querySelector(".mkmg-jauges").getBoundingClientRect();
            const sous = document.elementFromPoint(j.left + j.width / 2, j.top + j.height / 2);
            return { gauche: !!document.querySelector(".mkmg-colonne .mkmg-panneau"), quitter: lui(".mkmg-panneau .mkmg-bouton"),
              plier: lui(".mkmg-plier"), dansZone: j.left < z.right, jauges: String(sous && sous.className) };
          });
          if (CAPTURES) await pg.screenshot({ path: path.join(CAPTURES, "mkmg-doigt-" + moteur + "-" + o.nom + ".png") });
          verifier(r.gauche && r.dansZone && r.quitter === "lui" && r.plier === "lui", nom + " : panneau à gauche, Quitter " +
            "et le pli sous le doigt (pas le joystick)", r);
          await toucher(pg, ".mkmg-panneau .mkmg-bouton");
          await pg.waitForTimeout(400);
          verifier(await E(pg, function () { return !document.querySelector(".mkmg-panneau") && !window.KtaVue3D.etat().greffe; }),
            nom + " : Quitter au doigt ferme la partie");
        } finally { await t.ctx.close(); }
      }
    } finally { if (nv !== nav) await nv.close(); }
  }
}

// À la souris, sans écran touché (PC, 1280 × 800) : pas de bouton Accélérer au volant, Quitter au clic ferme la partie.
async function sectionSouris(nav) {
  console.log("Cavale — 35. souris sans écran touché");
  const t = await page(nav, { viewport: { width: 1280, height: 800 } });
  const pg = t.page;
  try {
    await planVoitures(pg, false);
    await ouvrir3D(pg);
    await lancerPartie(pg);
    await pg.evaluate(outils);
    const r = await E(pg, async function () {
      const C = window.__cv;
      C.S.seul(true);
      const pied = C.et().vue.accelerer;
      const volant = await C.prendre(-58, 0, 0);
      await C.w(200);
      return { pied: pied, volant: volant, auVolant: C.et().vue.accelerer,
        coarse: window.matchMedia("(any-pointer: coarse)").matches };
    });
    verifier(!r.coarse && r.volant && !r.pied && !r.auVolant, "souris : pas de bouton Accélérer, à pied ni au volant",
      r);
    const b = await E(pg, function () {
      const x = document.querySelector("#kta-vue3d .cavale-bouton").getBoundingClientRect();
      return { x: x.left + x.width / 2, y: x.top + x.height / 2 };
    });
    await pg.mouse.click(b.x, b.y);
    await pg.waitForTimeout(400);
    verifier(!(await etat(pg)).partie, "souris : Quitter au clic ferme la partie");
  } finally { await t.ctx.close(); }
}

// Plan fictif à deux niveaux : la grille au niveau 0 et la même au niveau −1, reliées par un escalier (POI jonction) ;
// `nbBas` : POI du niveau −1 (12 par défaut).
async function planDeuxNiveaux(pg, nbBas) {
  await planFictif(pg, 12);
  await pg.evaluate(function (nbBas) {
    const C = window.APP_CONFIG, P = window.__fxP;
    C.multiLevel = true; C.availableLevels = [-1, 0]; C.visibleLevels = [-1, 0]; C.activeLevel = 0;
    const bas = function (o, i) { return Object.assign({}, o, { uid: o.uid + "_b", id: (o.id || o.uid) + "_b", level: -1 }); };
    window.setRoads(window.getRoads().concat(window.getRoads().map(bas)));
    if (typeof window.ktaSetActiveLevel === "function") window.ktaSetActiveLevel(0);
    window.setStructures(window.getStructures().concat(window.getStructures().map(bas)));
    window.setEditorPoints(window.getEditorPoints().concat(window.getEditorPoints().slice(0, nbBas).map(function (q, i) {
      return Object.assign(bas(q), { nom: "Point du bas " + (i + 1) });
    }), [Object.assign({ id: "pt_cv_esc", uid: "pt_cv_esc", nom: "Escalier fictif", level: 0, niveaux: [0, -1],
      tags: ["jes"], updatedAt: 1000 }, P(-22, 0.4))]));
    if (window.KtaGalerie) window.KtaGalerie.invalider();
    if (window.RoadGraph) window.RoadGraph.invalidate();
  }, nbBas === undefined ? 12 : nbBas);
}

// Dans la page : passer à l'autre niveau par l'escalier ("bas" ou "haut"), sans geste. → niveau.
async function passerNiveau(pg, sens) {
  return pg.evaluate(async function (sens) {
    const K = window.KtaVue3D, P = window.__fxP, w = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
    const q = P(-22, 0);
    K.gesteAnime(false);
    K.placer(q.x, q.y, 90);
    await w(300);
    K.changerNiveau(sens);
    await w(700);
    return K.etat().niveau;
  }, sens);
}

// § 37. Autre niveau sous recherche : le cran reste, la police ne sait plus rien. Ni agent ni voiture de police ne vise
// la place réelle du joueur : tout patrouille tant que personne ne l'a vu (p.connue nul).
async function sectionNiveau(nav) {
  for (const moteur of lancerNavigateur.moteurs()) {
    const nv = moteur === "chromium" ? nav : await lancerNavigateur.lancerMoteur("webkit");
    if (!nv) { console.log("  ⚠️ " + moteur + " absent : sauté"); continue; }
    console.log("Cavale — 37. autre niveau sous recherche : " + moteur);
    const t = await page(nv);
    const pg = t.page;
    try {
      await planDeuxNiveaux(pg);
      await ouvrir3D(pg);
      await lancerPartie(pg);
      await pg.evaluate(outils);
      await E(pg, function () {
        const S = window.__cv.S, q = window.__cv.P(40, 20);
        S.precisionPolice(0); S.niveau(4); S.connue(q.x, q.y);
      });
      const niveau = await passerNiveau(pg, "bas");
      const r = await E(pg, async function () {
        const C = window.__cv, S = C.S, q = C.P(58, 18);
        C.K.placer(q.x, q.y, 0);
        const v = C.P(-58, -20), out = { niveau: C.et().niveau, connue: C.et().monde.connue, sans: 0, voitures: {}, agents: {} };
        // Six fois : une voiture en route posée loin, et ce que la police pose elle-même, tant que personne ne l'a vu.
        for (let k = 0; k < 6; k++) {
          S.vider(); S.connue(null); S.vie(100);
          S.poserA("voiturePolice", v.x, v.y, { cap: 0, etat: "approche" });
          S.poserA("policier", C.P(-55, 18).x, C.P(-55, 18).y);
          await C.w(200);
          for (let i = 0; i < 12; i++) {
            const m = C.et().monde;
            if (m.connue || C.et().fin) break;
            out.sans++;
            m.vehicules.forEach(function (x) { if (x.police) out.voitures[x.etat] = (out.voitures[x.etat] || 0) + 1; });
            m.liste.forEach(function (x) {
              if (x.type === "policier" && !x.mort) out.agents[x.etat] = (out.agents[x.etat] || 0) + 1;
            });
            await C.w(100);
          }
        }
        return out;
      });
      const seuls = function (o, permis) { return Object.keys(o).every(function (k) { return permis.indexOf(k) >= 0; }); };
      verifier(niveau === -1 && r.niveau === 4, moteur + " : passage 🪜 au niveau −1, le cran 4 reste", { niveau: niveau, r: r });
      verifier(r.sans >= 5 && Object.keys(r.voitures).length > 0 && seuls(r.voitures, ["patrouille", "barrage"]),
        moteur + " : sans place connue, les voitures de police patrouillent, aucune ne vise le joueur", r);
      verifier(Object.keys(r.agents).length > 0 && seuls(r.agents, ["patrouille"]), moteur + " : sans place connue, les agents patrouillent", r.agents);
      verifier(t.erreurs.length === 0, moteur + " : aucune erreur de page (autre niveau)", t.erreurs.slice(0, 3));
    } finally { await t.ctx.close(); if (nv !== nav) await nv.close(); }
  }
}

// Une section jouée dans chaque moteur (KTA_MOTEURS) : f(t, moteur, nv), page fermée à la fin.
async function parMoteur(nav, titre, opts, f) {
  for (const moteur of lancerNavigateur.moteurs()) {
    const nv = moteur === "chromium" ? nav : await lancerNavigateur.lancerMoteur("webkit");
    if (!nv) { console.log("  ⚠️ " + moteur + " absent : sauté"); continue; }
    console.log("Cavale — " + titre + " : " + moteur);
    const t = await page(nv, opts);
    try {
      await f(t, moteur, nv);
      verifier(t.erreurs.length === 0, moteur + " : aucune erreur de page (" + titre + ")", t.erreurs.slice(0, 3));
    } finally { await t.ctx.close(); if (nv !== nav) await nv.close(); }
  }
}

// § 38. Fuite lisible : la dernière étoile se vide tant qu'on est caché, pleine dès qu'on est vu ; le bord rouge est du
// côté du tir ; le bandeau ne grandit pas.
async function sectionFuite(nav) {
  await parMoteur(nav, "38. fuite lisible", { viewport: { width: 390, height: 844 }, hasTouch: true }, async function (t, moteur) {
    const pg = t.page;
    await planFictif(pg, 12);
    await ouvrir3D(pg);
    await lancerPartie(pg);
    await pg.evaluate(outils);
    const r = await E(pg, async function () {
      const C = window.__cv, S = C.S, out = {};
      const haut = function () { return document.querySelector("#kta-vue3d .cavale-carte").getBoundingClientRect().height; };
      S.seul(true); S.vider(); S.figer(true); S.precisionPolice(0);
      const q = C.P(-60, 0);
      C.K.placer(q.x, q.y, 90);
      out.hautAvant = haut();
      S.niveau(2);
      const vu = async function (s) { S.horsDeVue(s); await C.w(220); return C.et().vue.reste; };
      out.plein = await vu(0);
      out.moitie = await vu(20);
      out.presque = await vu(38);
      out.hautFuite = haut();
      const e = document.querySelectorAll("#kta-vue3d .cavale-etoile")[1];
      out.peint = getComputedStyle(e, "::before").backgroundImage.indexOf("gradient") >= 0;
      // Un agent le voit : pleine.
      S.figer(false);
      const id = S.poser("policier", 0, 9);
      await C.w(400);
      out.vu = { reste: C.et().vue.reste, cache: C.et().cache, id: id };
      S.vider(); S.figer(true);
      // Le cran tombe quand elle est vide : la suivante est pleine.
      S.niveau(2); S.horsDeVue(39.8);
      await C.w(500);
      out.tombe = { niveau: C.et().niveau, reste: C.et().vue.reste };
      // Un tir de chaque côté.
      S.figer(false); S.precisionPolice(1);
      out.tirs = {};
      const cotes = { devant: [0, 7], droite: [3, 3], derriere: [0, -4] };
      const m = C.P(-45, 0);
      for (const k in cotes) {
        S.vider(); S.vie(100); S.niveau(1);
        C.K.placer(m.x, m.y, 90);
        await C.w(500);
        S.poser("policier", cotes[k][0], cotes[k][1]);
        for (let i = 0; i < 60 && !C.et().vue.coup; i++) await C.w(40);
        out.tirs[k] = C.et().vue.coup;
      }
      S.vider(); S.figer(true); S.niveau(2); S.horsDeVue(22);
      await C.w(300);
      return out;
    });
    const pres = function (a, b) { return Math.abs(a - b) <= 4; };
    verifier(r.plein[0] === 100 && r.plein[1] >= 97 && r.plein[2] === 0 && r.moitie[0] === 100 && pres(r.moitie[1], 50) &&
      r.presque[1] <= 8 && r.peint, moteur + " : caché, la dernière étoile se vide (à moitié au bout de 20 s sur 40 au cran 2)", r);
    verifier(r.vu.reste[1] === 100 && r.vu.cache < 0.02, moteur + " : vu, elle se remplit", r.vu);
    verifier(r.tombe.niveau === 1 && r.tombe.reste[0] >= 97 && r.tombe.reste[1] === 0,
      moteur + " : vide, le cran tombe et l'étoile d'avant est pleine", r.tombe);
    verifier(r.hautAvant === r.hautFuite, moteur + " : le bandeau ne grandit pas", { avant: r.hautAvant, fuite: r.hautFuite });
    const T = r.tirs;
    verifier(!!T.devant && T.devant[1] > 40 && Math.abs(T.devant[0]) < 15 && !!T.droite && T.droite[0] < -25 &&
      !!T.derriere && T.derriere[1] < -40, moteur + " : bord rouge du côté d'où vient le tir (devant, droite, derrière)", T);
    if (CAPTURES) {
      await pg.screenshot({ path: path.join(CAPTURES, "fuite-etoile-" + moteur + ".png") });
      await E(pg, async function () {
        const C = window.__cv;
        C.S.figer(false); C.S.vie(100); C.S.poser("policier", 3, 3);
        for (let i = 0; i < 80 && !C.et().vue.coup; i++) await C.w(30);
      });
      await pg.screenshot({ path: path.join(CAPTURES, "fuite-tir-droite-" + moteur + ".png") });
    }
  });
}

// § 39. Records justes : la cavale ne compte que recherché, l'ancien record de durée n'est plus montré ni effacé, l'écran
// de fin dit durée, cran et record battu ou non.
async function sectionRecords(nav) {
  await parMoteur(nav, "39. records et redémarrage", { viewport: { width: 390, height: 844 }, hasTouch: true },
    async function (t, moteur) {
      const pg = t.page;
      await planFictif(pg, 12);
      await ouvrir3D(pg);
      await E(pg, function () {
        localStorage.setItem("myktamap_cavale_v1", JSON.stringify({ cavale: 9999, niveau: 2, victimes: 1, sang: false }));
      });
      const avant = await lancerAvecCase(pg);
      await pg.evaluate(outils);
      const r = await E(pg, async function () {
        const C = window.__cv, S = C.S, out = {};
        const lire = function () { return { s: C.et().rechercheS, duree: C.et().vue.duree }; };
        S.figer(true); S.vider();
        await C.w(1500);
        out.attente = lire();
        S.niveau(3);
        await C.w(3300);
        out.cherche = lire();
        S.niveau(0);
        await C.w(300);
        out.libre = lire();
        await C.w(1200);
        out.libre2 = lire();
        S.aTerre("arrete");
        await C.w(200);
        out.fin = C.et().vue;
        out.cle = JSON.parse(localStorage.getItem("myktamap_cavale_v1"));
        S.repartirTout();
        for (let i = 0; i < 60 && C.et().fin; i++) await C.w(50);
        out.apres = lire();
        S.aTerre("terre");
        await C.w(200);
        out.fin2 = C.et().vue;
        out.cle2 = JSON.parse(localStorage.getItem("myktamap_cavale_v1"));
        const b = document.querySelector("#kta-vue3d .cavale-fin").getBoundingClientRect();
        out.carte = { g: b.left, d: b.right, h: b.top, b: b.bottom };
        return out;
      });
      verifier(!/166|9999/.test(avant.texte) && /2 étoiles · 1 victime/.test(avant.texte), moteur + " : l'ancienne durée " +
        "n'est plus montrée, les autres records si", avant);
      verifier(r.attente.s === 0 && r.attente.duree === "" && r.cherche.s > 2.5 && r.cherche.s < 4 && r.cherche.duree === "0:03" &&
        r.libre2.s === r.libre.s && r.libre2.duree === "", moteur + " : la cavale ne compte que recherché", r);
      verifier(r.fin.finTitre === "Arrêté" && /^Recherché pendant 0:03 · 3 étoiles$/.test(r.fin.finBilan) &&
        /^Record battu : durée, étoiles$/.test(r.fin.finRecord), moteur + " : écran de fin, durée, cran et records battus (" +
        r.fin.finBilan + " ; " + r.fin.finRecord + ")", r.fin);
      verifier(r.cle.cavale === 9999 && r.cle.recherche === 3 && r.cle.niveau === 3 && r.cle.victimes === 1 &&
        r.cle.sang === false, moteur + " : nouveau champ, rien d'effacé", r.cle);
      verifier(r.apres.s === 0 && r.fin2.finRecord === "Aucun record battu" && /0:00 · 0 étoile$/.test(r.fin2.finBilan) &&
        JSON.stringify(r.cle) === JSON.stringify(r.cle2), moteur + " : repartir remet la durée à 0, aucun record battu", r);
      verifier(r.carte.g >= 0 && r.carte.d <= 390 && r.carte.h >= 0 && r.carte.b <= 844, moteur + " : carte de fin entière à 390 px", r.carte);
      if (CAPTURES) await pg.screenshot({ path: path.join(CAPTURES, "fin-" + moteur + ".png") });
    });
}

// Dans la page : outils des livraisons (après outils()). suivreFleche : avance de 0,5 m toutes les 50 ms vers le point
// que vise la flèche du bandeau, comme un joueur qui la suit ; compte les pas qui traversent un pilier.
function outilsButin() {
  const C = window.__cv;
  C.b = function () { return C.et().butin; };
  C.attendre = async function (f, s) {
    for (let i = 0; i < s * 20; i++) { const r = f(); if (r) return r; await C.w(50); }
    return null;
  };
  C.suivreFleche = async function (genre, fini, maxS) {
    const sc = window.APP_CONFIG.scale, out = { m: 0, traverse: 0, ok: false };
    for (let i = 0; i < maxS * 20; i++) {
      if (fini()) { out.ok = true; break; }
      const o = C.b()[genre], pos = C.K.etat().pos;
      if (!o || !o.visee) { await C.w(50); continue; }
      const dx = o.visee.x - pos.x, dy = o.visee.y - pos.y, l = Math.hypot(dx, dy) / sc;
      if (l > 0.05) {
        const k = Math.min(1, 0.5 / l), x = pos.x + dx * k, y = pos.y + dy * k;
        if (!C.S.voit(x, y)) out.traverse++;
        C.K.placer(x, y, (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360);
        out.m += l * k;
      }
      await C.w(50);
    }
    out.m = Math.round(out.m);
    return out;
  };
  C.haut = function () { return document.querySelector("#kta-vue3d .cavale-carte").getBoundingClientRect().height; };
  C.aller = function (o) { C.K.placer(o.x, o.y, 90); };
}

// § 40. Livraisons, magot, planque (plan normal) : chaque règle.
async function sectionButin(nav) {
  await parMoteur(nav, "40. livraisons, magot, planque", { viewport: { width: 390, height: 844 }, hasTouch: true },
    async function (t, moteur) {
      const pg = t.page, v = function (c, m, d) { verifier(c, moteur + " : " + m, d); };
      await planFictif(pg, 12);
      // Un nom long et un nom qui ressemble à du HTML : rendus tels quels, en texte.
      await E(pg, function () {
        const l = window.getEditorPoints();
        l.forEach(function (q, i) { q.nom = i % 2 ? "<b>Salle</b> & co " + i : "Galerie fictive au nom vraiment très long " + i; });
        window.setEditorPoints(l);
      });
      await ouvrir3D(pg);
      await E(pg, function () { localStorage.removeItem("myktamap_cavale_v1"); });
      await lancerPartie(pg);
      await pg.evaluate(outils);
      await pg.evaluate(outilsButin);
      const r = await E(pg, async function () {
        const C = window.__cv, S = C.S, out = {}, R = window.KtaAddons.cavaleButin.REGLES;
        S.figer(true); S.seul(true); S.vider(); S.precisionPolice(0);
        C.aller(C.P(-60, 0));
        await C.attendre(function () { const c = C.b().colis; return c && c.distance !== null && C.et().vue.objectif; }, 6);
        await C.w(400);
        const noms = window.getEditorPoints().map(function (q) { return q.nom; });
        const c = C.b().colis;
        out.colis = { c: c, connus: noms.indexOf(c.nom) >= 0 && noms.indexOf(c.vers.nom) >= 0 && c.nom !== c.vers.nom,
          primeVoulue: Math.round((R.prime.base + R.prime.parM * c.m) / R.prime.pas) * R.prime.pas, haut: C.haut(),
          objectif: C.et().vue.objectif, distM: R.colis.distM, livM: R.livraison.distM,
          recordMasque: getComputedStyle(document.querySelector("#kta-vue3d .cavale-bas .cavale-meta")).display };
        // À pied, en suivant la flèche : pris.
        out.trajet1 = await C.suivreFleche("colis", function () { return !!C.b().contrat; }, 40);
        await C.w(350);
        const k = C.b().contrat;
        out.pris = { k: k, memeLieu: !!k && k.nom === c.vers.nom && k.prime === c.prime, colis: C.b().colis,
          message: C.et().vue.message, objectif: C.et().vue.objectif, haut: C.haut(),
          html: document.querySelectorAll("#kta-vue3d .cavale-racine b").length, chrono: R.chrono };
        const s0 = C.b().contrat.resteS, t0 = performance.now();
        await C.w(1000);
        out.chrono = { joue: s0 - C.b().contrat.resteS, reel: (performance.now() - t0) / 1000 };
        out.trajet2 = await C.suivreFleche("contrat", function () { return !C.b().contrat; }, 60);
        await C.w(700);
        out.livre = { b: C.b(), message: C.et().vue.message, magot: C.et().vue.magot, haut: C.haut(), objectif: C.et().vue.objectif,
          prime: c.prime };
        // Planque : refusée à vue d'un agent, acceptée sans lui, prime du cran.
        const q = C.b().planque;
        const loin = C.P(q.x === C.P(-60, 0).x ? 60 : -60, 0);
        S.niveau(2);
        C.K.placer(q.x, q.y, 90);
        S.poser("policier", 0, 2); S.poser("policier", 0, -2); S.poser("policier", 2, 0); S.poser("policier", -2, 0);
        await C.w(900);
        out.vu = { b: C.b(), message: C.et().vue.message };
        out.double = { objectif: C.et().vue.objectif, haut: C.haut() };
        S.vider();
        const porte = C.b().porte;
        await C.w(700);
        out.depot = { b: C.b(), message: C.et().vue.message, porte: porte, parCran: R.planque.parCran };
        // Cran 0 : sans prime ; la planque a changé.
        S.niveau(0);
        S.porter(101);
        C.aller(loin);
        await C.attendre(function () { return C.b().planque; }, 4);
        const q2 = C.b().planque;
        out.autre = { avant: [q.x, q.y], apres: q2 && [q2.x, q2.y] };
        const a0 = C.b().abri;
        C.K.placer(q2.x, q2.y, 90);
        await C.w(700);
        out.depot0 = { gain: C.b().abri - a0, porte: C.b().porte };
        // Trop tard : la livraison est manquée, rien d'autre de perdu.
        S.porter(70);
        if (!C.b().contrat) {
          C.aller(loin);
          const cc = await C.attendre(function () { return C.b().colis; }, 8);
          C.K.placer(cc.x, cc.y, 90);
          await C.attendre(function () { return C.b().contrat; }, 3);
        }
        C.aller(C.P(-45, 10));
        S.chrono(0.3);
        await C.w(200);
        out.urgent = !!document.querySelector("#kta-vue3d .cavale-obj-urgent");
        await C.w(600);
        out.rate = { b: C.b(), message: C.et().vue.message };
        // À terre : le magot porté est perdu, l'abri compte ; on repart avec le pistolet.
        S.aTerre("terre");
        await C.w(250);
        out.terre = { vue: C.et().vue, b: C.b(), cle: JSON.parse(localStorage.getItem("myktamap_cavale_v1")) };
        S.repartirTout();
        await C.attendre(function () { return !C.et().fin; }, 4);
        await C.w(250);
        out.repart = { arme: C.et().arme, munitions: C.et().munitions.pistolet, b: C.b(), magot: C.et().vue.magot };
        return out;
      });
      const d0 = r.colis.c;
      v(r.colis.connus && d0.m >= r.colis.livM[0] && d0.m <= r.colis.livM[1] && d0.prime === r.colis.primeVoulue && d0.dessine &&
        d0.distance >= 3 && r.colis.objectif[0].nom === d0.nom && r.colis.objectif[1].genre === "colis" &&
        /^\d+ m · \+\d+$/.test(r.colis.objectif[1].info) && /^rotate\(-?\d+deg\)$/.test(r.colis.objectif[1].fleche) &&
        r.colis.recordMasque === "none", "colis proposé à un POI, pour un autre POI nommé, sur la ligne des records", r.colis);
      v(r.trajet1.ok && r.trajet1.traverse === 0 && r.trajet2.ok && r.trajet2.traverse === 0,
        "à pied, suivre la flèche mène au colis puis à la livraison sans traverser un pilier (" + r.trajet1.m + " m, " +
        r.trajet2.m + " m)", [r.trajet1, r.trajet2]);
      const k = r.pris.k;
      v(r.pris.memeLieu && !r.pris.colis && r.pris.message.indexOf(k.nom) >= 0 && r.pris.objectif[0].nom === k.nom &&
        /^\d+ m · \d:\d\d$/.test(r.pris.objectif[1].info) && k.totalS === Math.round(r.pris.chrono.baseS + k.m / r.pris.chrono.mParS),
      "pris en marchant dessus : lieu de livraison par son nom, distance et chrono de " + (k && k.totalS) + " s", r.pris);
      v(r.pris.html === 0, "nom de POI qui ressemble à du HTML : rendu en texte", r.pris.html);
      v(Math.abs(r.chrono.joue - r.chrono.reel) < 0.3, "le chrono suit le temps réel", r.chrono);
      v(r.livre.b.porte === r.livre.prime && r.livre.b.livres === 1 && r.livre.b.abri === 0 && r.livre.magot === String(r.livre.prime) &&
        !!r.livre.b.planque && r.livre.b.planque.dessine, "livré : l'argent est sur soi, une planque est désignée", r.livre);
      v(r.vu.b.porte === r.livre.prime && r.vu.b.abri === 0 && /On te voit/.test(r.vu.message), "planque : impossible si la " +
        "police voit", r.vu);
      v(r.depot.b.porte === 0 && r.depot.b.abri === Math.round(r.depot.porte * r.depot.parCran[2]) && /prime × 1,5/.test(r.depot.message),
        "planque : argent à l'abri, prime du cran 2", r.depot);
      v(!!r.autre.apres && (r.autre.apres[0] !== r.autre.avant[0] || r.autre.apres[1] !== r.autre.avant[1]),
        "la planque change après un dépôt", r.autre);
      v(r.depot0.gain === 101 && r.depot0.porte === 0, "dépôt au cran 0 : sans prime", r.depot0);
      v(r.urgent && !r.rate.b.contrat && r.rate.b.rates === 1 && r.rate.b.porte === 70 && /Trop tard/.test(r.rate.message),
        "trop tard : livraison manquée, l'argent porté reste", r.rate);
      const T = r.terre, abri = r.rate.b.abri;
      v(T.b.porte === 0 && T.b.abri === abri && T.vue.finArgent === "Argent à l'abri : " + abri + " · perdu : 70" &&
        /argent à l'abri/.test(T.vue.finRecord) && T.cle.abri === abri && !T.vue.objectif && /pistolet/.test(T.vue.finTexte),
      "à terre : le magot porté est perdu, l'argent à l'abri fait le record", T);
      v(r.repart.arme === "pistolet" && r.repart.munitions.chargeur === 12 && r.repart.b.porte === 0 && r.repart.b.abri === 0 &&
        r.repart.magot === null, "repartir : pistolet chargé, argent à 0", r.repart);
      v(r.colis.haut === r.pris.haut && r.colis.haut === r.livre.haut && r.colis.haut === r.double.haut && r.colis.haut <= 79,
        "le bandeau garde sa hauteur (" + r.colis.haut + " px)", [r.colis.haut, r.pris.haut, r.livre.haut, r.double.haut]);
    });
}

// § 41. Plan très petit (10 POI dans 12 m), niveau presque vide, changement de niveau avec une livraison en cours.
async function sectionButinPetit(nav) {
  await parMoteur(nav, "41. très petit plan, autre niveau", { viewport: { width: 390, height: 844 }, hasTouch: true },
    async function (t, moteur) {
      const pg = t.page, v = function (c, m, d) { verifier(c, moteur + " : " + m, d); };
      await planDeuxNiveaux(pg, 2);
      await E(pg, function () {
        const P = window.__fxP, haut = window.getEditorPoints().filter(function (q) { return q.level === 0 && q.tags[0] === "info"; });
        haut.slice(0, 10).forEach(function (q, i) { Object.assign(q, P(-8 + i * 1.3, i % 2 ? 1 : -1)); });
        window.setEditorPoints(haut.slice(0, 10).concat(window.getEditorPoints().filter(function (q) { return haut.indexOf(q) < 0; })));
      });
      await ouvrir3D(pg);
      await lancerPartie(pg);
      await pg.evaluate(outils);
      await pg.evaluate(outilsButin);
      const r = await E(pg, async function () {
        const C = window.__cv, S = C.S, out = {};
        S.figer(true); S.seul(true); S.vider();
        const tour = async function () {
          const c = await C.attendre(function () { const c = C.b().colis; return c && c.distance !== null ? c : null; }, 8);
          if (!c) return null;
          const a = await C.suivreFleche("colis", function () { return !!C.b().contrat; }, 20);
          const b = await C.suivreFleche("contrat", function () { return !C.b().contrat; }, 20);
          await C.attendre(function () { const q = C.b().planque; return q && q.distance !== null; }, 5);
          const d = await C.suivreFleche("planque", function () { return C.b().porte === 0; }, 20);
          return { m: c.m, a: a.ok, b: b.ok, d: d.ok, traverse: a.traverse + b.traverse + d.traverse };
        };
        out.tours = [await tour(), await tour(), await tour()];
        out.b = C.b();
        // Une livraison en cours et de l'argent sur soi, puis le 🪜.
        const c = await C.attendre(function () { return C.b().colis; }, 8);
        C.K.placer(c.x, c.y, 90);
        await C.attendre(function () { return C.b().contrat; }, 3);
        S.porter(90); S.niveau(1);
        await C.w(300);
        out.avant = C.b();
        return out;
      });
      const niveau = await passerNiveau(pg, "bas");
      const r2 = await E(pg, async function () {
        const C = window.__cv, out = { message: C.et().vue.message, b: C.b(), niveau: C.et().niveau };
        await C.attendre(function () { return C.b().planque; }, 5);
        out.bas = C.b();
        const c = await C.attendre(function () { return C.b().colis; }, 5);
        out.colisBas = !!c;
        return out;
      });
      const ok3 = r.tours.every(function (x) { return x && x.a && x.b && x.d && x.traverse === 0; });
      v(ok3 && r.b.livres === 3 && r.b.depots === 3 && r.b.abri > 0, "10 POI dans 12 m : trois livraisons et trois dépôts " +
        "joués à pied", r);
      v(!!r.avant.contrat && niveau === -1 && !r2.b.contrat && r2.b.porte === 90 && r2.b.rates === r.avant.rates && r2.b.perdu === 0 &&
        /livraison annulée/.test(r2.message), "autre niveau : livraison annulée sans perte, argent gardé", { avant: r.avant, apres: r2 });
      v(!!r2.bas.planque && r2.bas.lieux === 2, "niveau à 2 POI : une planque y est trouvée", r2.bas);
      // Un seul POI en bas : pas de livraison, pas de calcul en boucle, pas d'erreur.
      await E(pg, function () { window.KtaAddons.cavale.quitter(); });
      await E(pg, async function () {
        window.setEditorPoints(window.getEditorPoints().filter(function (q) { return q.level === 0 || q.nom === "Point du bas 1"; }));
        if (window.RoadGraph) window.RoadGraph.invalidate();
      });
      await ouvrir3D(pg);
      await lancerPartie(pg);
      await passerNiveau(pg, "bas");
      const r3 = await E(pg, async function () {
        const C = window.__cv;
        C.S.figer(true); C.S.vider();
        C.S.porter(50);
        const n0 = C.b().cartes;
        await C.w(3000);
        return { b: C.b(), cartes: C.b().cartes - n0, pois: C.et().pois, niveau: C.K.etat().niveau, partie: C.et().partie };
      });
      v(r3.partie && r3.niveau === -1 && r3.pois === 1 && !r3.b.colis && !r3.b.contrat && r3.cartes <= 6, "niveau à 1 POI : pas de " +
        "livraison, le jeu continue (" + r3.cartes + " cartes en 3 s)", r3);
    });
}

// § 42. Partie complète : prendre un colis, livrer, être vu, semer, déposer, tomber ; puis une partie fermée en route.
async function sectionPartie(nav) {
  await parMoteur(nav, "42. partie complète", { viewport: { width: 390, height: 844 }, hasTouch: true },
    async function (t, moteur) {
      const pg = t.page, v = function (c, m, d) { verifier(c, moteur + " : " + m, d); };
      await planVoitures(pg, false);
      await ouvrir3D(pg);
      await E(pg, function () { localStorage.removeItem("myktamap_cavale_v1"); });
      const ls0 = await E(pg, function () { return Object.keys(localStorage).sort().join(","); });
      await lancerPartie(pg);
      await pg.evaluate(outils);
      await pg.evaluate(outilsButin);
      const r = await E(pg, async function () {
        const C = window.__cv, S = C.S, out = {};
        S.seul(true); S.precisionPolice(0);
        out.colis = await C.suivreFleche("colis", function () { return !!C.b().contrat; }, 45);
        out.livre = await C.suivreFleche("contrat", function () { return !C.b().contrat; }, 60);
        out.porte = C.b().porte;
        // Tirer sous les yeux d'un agent : recherché.
        S.poser("policier", 0, 6);
        S.tirer();
        await C.w(700);
        out.vu = { niveau: C.et().niveau, cache: C.et().cache, connue: !!C.et().monde.connue };
        S.vie(100);
        S.niveau(3);
        // Semer : plus personne autour, l'étoile se vide, le cran tombe de lui-même.
        S.seul(true); S.vider();
        S.horsDeVue(49.2);
        await C.w(200);
        out.cache = C.et().cache;
        out.seme = !!(await C.attendre(function () { return C.et().niveau === 2; }, 4));
        S.vider(); S.figer(true);
        await C.attendre(function () { const q = C.b().planque; return q && q.distance !== null; }, 4);
        out.planque = await C.suivreFleche("planque", function () { return C.b().porte === 0; }, 60);
        out.abri = C.b().abri; out.cran = C.et().niveau; out.parCran = window.KtaAddons.cavaleButin.REGLES.planque.parCran;
        // Tomber sous les balles.
        S.figer(false); S.porter(40); S.precisionPolice(1); S.vie(14);
        S.poser("policier", 0, 6);
        await C.attendre(function () { return C.et().fin; }, 8);
        await C.w(200);
        out.fin = C.et().vue; out.raison = C.et().raison;
        S.precisionPolice(0);
        await C.attendre(function () { return !C.et().fin; }, 8);
        S.vider(); S.figer(true);
        // Nouvelle livraison en cours, fermée en route.
        const c = await C.attendre(function () { return C.b().colis; }, 8);
        C.K.placer(c.x, c.y, 90);
        await C.attendre(function () { return C.b().contrat; }, 3);
        S.porter(30);
        out.enCours = !!C.b().contrat;
        out.cle = JSON.parse(localStorage.getItem("myktamap_cavale_v1"));
        window.KtaAddons.cavale.quitter();
        await C.w(400);
        out.reste = { partie: C.et().partie, greffe: C.K.etat().greffe, ouvert: C.K.etat().ouvert,
          hud: document.querySelectorAll(".cavale-racine, .kta-v3d-greffe").length, css: !!document.getElementById("cavale-css"),
          cle: JSON.parse(localStorage.getItem("myktamap_cavale_v1")), ls: Object.keys(localStorage).sort().join(",") };
        return out;
      });
      v(r.colis.ok && r.livre.ok && r.porte > 0 && r.colis.traverse + r.livre.traverse === 0, "colis pris et livré à pied", r);
      v(r.vu.niveau >= 2 && r.vu.cache < 0.05 && r.vu.connue, "vu en train de tirer : recherché", r.vu);
      v(r.cache > 0.95 && r.seme, "semé : l'étoile se vide puis le cran tombe", { cache: r.cache, seme: r.seme });
      v(r.planque.ok && r.abri === Math.round(r.porte * r.parCran[r.cran]), "argent déposé à la planque, prime du cran " + r.cran, r);
      v(r.raison === "terre" && r.fin.finTitre === "À terre" && /perdu : 40$/.test(r.fin.finArgent) && /Recherché pendant \d+:\d\d · 3 étoiles/
        .test(r.fin.finBilan) && /^Record battu/.test(r.fin.finRecord), "à terre : " + r.fin.finBilan + " ; " + r.fin.finArgent +
        " ; " + r.fin.finRecord, r.fin);
      v(r.enCours && !r.reste.partie && r.reste.greffe === null && r.reste.ouvert && r.reste.hud === 0 && !r.reste.css &&
        r.reste.cle.abri === r.abri, "fermée en route : rien ne reste, la vue continue, les records gardés", r.reste);
      // Les deux autres sont les compteurs de l'app (temps d'usage, vérification automatique), jeu ou pas.
      const neuves = r.reste.ls.split(",").filter(function (x) {
        return ls0.split(",").indexOf(x) < 0 && !/^myktamap_(total_time_ms|verif_auto_v1)$/.test(x);
      });
      v(neuves.every(function (x) { return x === "myktamap_cavale_v1"; }), "seule clé écrite : myktamap_cavale_v1", neuves);
      // Au volant : mêmes règles, sur le tronçon.
      await lancerPartie(pg);
      const c = await E(pg, async function () {
        const C = window.__cv, S = C.S;
        S.figer(true); S.seul(true); S.vider();
        const o = await C.attendre(function () { return C.b().colis; }, 8);
        C.K.placer(o.x, o.y, 90);
        await C.attendre(function () { return C.b().contrat; }, 3);
        // À l'autre bout du plan : au volant, on livre à 5 m.
        const ouest = C.rel(C.b().contrat)[0] > 0;
        const auVolant = await C.prendre(ouest ? -58 : 58, 0, ouest ? 0 : Math.PI);
        await C.w(300);
        return { auVolant: auVolant, contrat: !!C.b().contrat, objectif: C.et().vue.objectif, haut: C.haut() };
      });
      v(c.auVolant && c.contrat && !!c.objectif && c.haut <= 79, "au volant : la livraison continue, même bandeau", c);
    });
}

const etat = function (pg) { return pg.evaluate(function () { return window.KtaAddons.cavale.etat(); }); };
const E = function (pg, f, a) { return pg.evaluate(f, a); };

(async function main() {
  const server = require("./server.js");
  const nav = await lancerNavigateur(chromium, { args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });
  try {
    if (SEUL_SUITE) { await sectionsSuite(nav); throw FIN_SEULE; }
    if (SEUL_PASSANTS) { await sectionPassants(nav); throw FIN_SEULE; }
    if (SEUL_POLICE) { await sectionPression(nav); throw FIN_SEULE; }
    if (process.env.KTA_CAVALE_SEUL === "sang") { await sectionSang(nav); throw FIN_SEULE; }
    if (process.env.KTA_CAVALE_SEUL === "corps") { await sectionCorps(nav); throw FIN_SEULE; }
    if (process.env.KTA_CAVALE_SEUL === "interface" && CAPTURES) { await capturesInterface(nav); throw FIN_SEULE; }
    if (SEUL_VOITURE) { await sectionsVoiture(nav); await sectionsSuite(nav); throw FIN_SEULE; }
    if (process.env.KTA_CAVALE_SEUL === "tactile") { await sectionTactile(nav); await sectionSouris(nav); throw FIN_SEULE; }
    if (process.env.KTA_CAVALE_SEUL === "niveau") { await sectionNiveau(nav); throw FIN_SEULE; }
    if (process.env.KTA_CAVALE_SEUL === "fuite") { await sectionFuite(nav); throw FIN_SEULE; }
    if (process.env.KTA_CAVALE_SEUL === "records") { await sectionRecords(nav); throw FIN_SEULE; }
    if (process.env.KTA_CAVALE_SEUL === "butin") { await sectionButin(nav); throw FIN_SEULE; }
    if (process.env.KTA_CAVALE_SEUL === "petit") { await sectionButinPetit(nav); throw FIN_SEULE; }
    if (process.env.KTA_CAVALE_SEUL === "partie") { await sectionPartie(nav); throw FIN_SEULE; }
    if (process.env.KTA_CAVALE_SEUL === "mkmg") { await sectionMkmg(nav); throw FIN_SEULE; }
    console.log("Cavale — 1. comme un add-on livré : ConfAdmin, Configuration");
    const ca1 = await lireConfAdmin(nav);
    verifier(ca1 === "mkmg,cavale", "ConfAdmin : une case pour Cavale, après mkmg (la bibliothèque commune absente)",
      ca1);
    let t = await page(nav);
    const pg = t.page;
    const cfg1 = await lireConfiguration(pg);
    verifier(cfg1.liste === "cavale,mkmg" && cfg1.rubrique && cfg1.noms === "cavale" && cfg1.titres === "Cavale" &&
      cfg1.coches[0] === true, "Configuration › Add-ons : Cavale, allumé par défaut (mkmg, secret, et la bibliothèque commune absents)", cfg1);

    // ── 3. Porte de contrôle, puis lancement par 🎮 ─────────────────────────────────────────────────
    console.log("Cavale — 3. porte de contrôle et lancement par 🎮");
    await planFictif(pg, 5);
    await ouvrir3D(pg);
    const pres = await manettePres(pg);
    verifier(pres.montre && pres.pres, "🎮 à côté de Capturer dans la tuile ⚙️ (Cavale allumé)", pres);
    const man1 = await toucherManette(pg);
    const refusPoi = await texteAlerte(pg);
    verifier(man1 && /trop peu de points d'intérêt/.test(refusPoi) && /5 sur 10/.test(refusPoi) &&
      !(await etat(pg)).partie, "porte : 5 POI joignables → refus expliqué (5 sur 10), pas de partie", refusPoi);
    await planFictif(pg, 12, true);
    await ouvrir3D(pg);
    await E(pg, function () { window.KtaAddons.cavale.lancer(); });
    const refusSt = await texteAlerte(pg);
    verifier(/dessiné en structures/.test(refusSt) && !(await etat(pg)).partie,
      "porte : plan sans structures → refus expliqué, pas de partie", refusSt);
    await planFictif(pg, 12);
    await ouvrir3D(pg);
    const cam0 = await E(pg, function () { return window.KtaVue3D.etat().rendu; });
    await toucherManette(pg);
    await attendre(pg, function () { return !!document.getElementById("kta-confirm-oui"); }, 8000).catch(function () {});
    const confirme = await E(pg, function () {
      const b = document.getElementById("kta-confirm-oui");
      if (b) b.click();
      return !!b;
    });
    await attendre(pg, function () { return window.KtaAddons.cavale.etat().partie; }, 8000).catch(function () {});
    await pause(pg, 800);
    let e = await etat(pg);
    const vue0 = await E(pg, function () { const e = window.KtaVue3D.etat();
      return { rendu: e.rendu, greffe: !!e.greffe, portee: e.portee.distance, lampe: e.eclairage.active.intensite }; });
    verifier(confirme && e.partie && vue0.rendu === "structures" && cam0 === "mixte" && e.pois >= 10 && e.vie === 100 &&
      e.niveau === 0 && e.arme === "pistolet" && e.vue.hud && e.vue.armeSurCamera && e.vue.etoiles === 0 &&
      e.vue.etoilesSvg === 5 && e.vue.armeDevant && vue0.portee === 40 && vue0.lampe === 100,
      "🎮 → confirmation → partie : rendu imposé structures, " + e.pois + " POI joignables, vie 100, pistolet en main, " +
      "interface montée, 5 étoiles vides, arme devant l'eau et les ombres, lampe d'usine (100 %, 40 m)", { e, vue0 });

    // ── 4. Tir du joueur ────────────────────────────────────────────────────────────────────────────
    console.log("Cavale — 4. tir du joueur, délits");
    await E(pg, function () { const S = window.KtaAddons.cavale.essai; S.figer(true); S.vider(); S.niveau(0); });
    await pause(pg, 200);
    const tirs = await E(pg, async function () {
      const S = window.KtaAddons.cavale.essai, et = function () { return window.KtaAddons.cavale.etat(); };
      const w = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
      const out = {};
      S.poser("passant", 0, 1.1); S.arme("poing"); S.tirer(); await w(50);
      out.poing = { niveau: et().niveau, morts: et().monde.morts, arme: et().arme };
      S.vider(); S.niveau(0); await w(50);
      S.arme("pistolet"); S.tirer(); await w(50);
      out.seul = { niveau: et().niveau, connue: et().monde.connue };
      S.vider(); S.niveau(0); S.munitions("pistolet", 12, 12); await w(300);
      S.poser("passant", 5, 3);
      S.poser("passant", 0, 6); S.tirer(); await w(50);
      out.pistolet = { niveau: et().niveau, morts: et().monde.morts, munitions: et().munitions.pistolet };
      S.vider(); await w(50);
      S.niveau(0); S.niveau(2); S.munitions("fusil", 5, 0); S.arme("fusil");
      S.poser("policier", 0, 4); S.tirer(); await w(50);
      out.fusil = { niveau: et().niveau, morts: et().monde.morts, munitions: et().munitions.fusil, arme: et().arme };
      await w(2800);
      out.disparu = { morts: et().monde.morts, policiers: et().monde.policiers };
      S.vider(); S.niveau(0);
      S.munitions("pistolet", 0, 0); S.arme("pistolet"); S.tirer(); await w(50);
      out.vide = { niveau: et().niveau, munitions: et().munitions.pistolet };
      S.munitions("pistolet", 12, 12);
      return out;
    });
    verifier(tirs.poing.niveau === 1 && tirs.poing.morts === 1, "poing sur un passant : il tombe, recherche au cran 1 " +
      "(frapper)", tirs.poing);
    verifier(tirs.seul.niveau === 0, "coup de feu sans personne autour : aucune étoile", tirs.seul);
    verifier(tirs.pistolet.niveau === 2 && tirs.pistolet.morts === 1 && tirs.pistolet.munitions.chargeur === 11,
      "pistolet : passant à 6 m touché devant un autre, recherche au cran 2 (tirer), chargeur 12 → 11", tirs.pistolet);
    verifier(tirs.fusil.niveau === 3 && tirs.fusil.morts === 1 && tirs.fusil.munitions.chargeur === 4,
      "fusil à pompe : policier à 4 m abattu d'un coup (3 points), + 1 cran (agent touché)", tirs.fusil);
    verifier(tirs.disparu.morts === 1 && tirs.disparu.policiers === 0, "touché à mort : tombe et reste couché (corps, " +
      "plus de policier debout)", tirs.disparu);
    verifier(tirs.vide.niveau === 0 && tirs.vide.munitions.chargeur === 0, "chargeur vide : pas de tir, pas de délit",
      tirs.vide);

    // ── 5. Témoin ──────────────────────────────────────────────────────────────────────────────────
    const temoin = await E(pg, async function () {
      const S = window.KtaAddons.cavale.essai, et = function () { return window.KtaAddons.cavale.etat(); };
      const w = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
      S.vider(); S.niveau(0); S.arme("pistolet");
      S.poser("passant", 5, 3);
      S.tirer(); await w(100);
      const avant = { niveau: et().niveau, temoin: et().monde.liste.some(function (o) { return o.temoin; }),
        fuite: et().monde.liste.some(function (o) { return o.etat === "fuite"; }) };
      const pas = et().monde.liste.some(function (o) { return o.temoin; });
      await w(3400);
      const reste = et().monde.liste.some(function (o) { return o.temoin; });
      return { avant: avant, apres: et().niveau, prevenu: pas && !reste, connue: et().monde.connue };
    });
    verifier(temoin.avant.niveau === 2 && temoin.avant.temoin && temoin.avant.fuite && temoin.apres === 2 &&
      temoin.prevenu && !!temoin.connue, "témoin : un tir à côté d'un passant le fait fuir, il prévient la police " +
      "3 s plus tard (elle connaît la place) sans monter le cran (reste 2)", temoin);

    // Un agent présent quand la recherche tombe à 0 s'en va au pas ; recherché de nouveau sous ses yeux, il revient.
    const depart = await E(pg, async function () {
      const S = window.KtaAddons.cavale.essai, K = window.KtaVue3D, sc = window.APP_CONFIG.scale;
      const w = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
      const lire = function () {
        const o = window.KtaAddons.cavale.etat().monde.liste.find(function (x) { return x.type === "policier"; });
        const j = K.etat().pos;
        return o ? { etat: o.etat, d: +(Math.hypot(o.x - j.x, o.y - j.y) / sc).toFixed(2), x: o.x, y: o.y } : null;
      };
      S.vider(); S.seul(true); S.figer(false); S.niveau(0); S.precisionPolice(0);
      S.poser("policier", 0, 9); await w(300);
      const a = lire(); await w(1000);
      const b = lire();
      S.niveau(2); await w(1200);
      const c = lire();
      S.vider(); S.niveau(0); S.precisionPolice(null); S.seul(false); S.figer(true);
      return { a: a, b: b, c: c, pas: a && b ? +(Math.hypot(b.x - a.x, b.y - a.y) / sc).toFixed(2) : null };
    });
    verifier(depart.a && depart.a.etat === "depart" && depart.pas < 1.5, "recherche à 0 : l'agent s'en va au pas (" +
      depart.pas + " m en 1 s)", depart);
    verifier(depart.c && depart.c.etat === "poursuite", "recherché de nouveau sous ses yeux : l'agent qui partait " +
      "poursuit le joueur", depart);

    // ── 6. Tir des policiers, vie qui baisse puis remonte ───────────────────────────────────────────
    console.log("Cavale — 6. tir des policiers et vie");
    const vie = await E(pg, async function () {
      const S = window.KtaAddons.cavale.essai, et = function () { return window.KtaAddons.cavale.etat(); };
      const w = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
      S.vider(); S.niveau(2); S.precisionPolice(1);
      S.poser("policier", 0, 9);
      await w(3500);
      const touche = { vie: et().vie, voit: et().monde.liste.some(function (o) { return o.voit; }), vuIlYa: et().vuIlYa };
      S.vider(); S.precisionPolice(null);
      const bas = et().vie;
      await w(1500);
      const sansRegain = et().vie;
      S.blesse(7);
      await w(1500);
      return { touche: touche, bas: bas, sansRegain: sansRegain, remonte: et().vie, regle: S.REGLES.vie };
    });
    verifier(vie.touche.voit && vie.touche.vie < 100 && (100 - vie.touche.vie) % vie.regle.balle === 0 &&
      vie.touche.vuIlYa < 1, "policier à 9 m, à vue : il tire, la vie baisse par balles de " + vie.regle.balle +
      " (" + vie.touche.vie + " / 100)", vie);
    verifier(vie.sansRegain === vie.bas && vie.remonte > vie.bas && vie.remonte <= vie.bas + 4 * 1.6 + 0.5,
      "vie : rien avant 6 s sans être touché, puis regain lent (~4 / s)", vie);

    // ── 7. Recherche qui monte et retombe (gyrophares) ──────────────────────────────────────────────
    console.log("Cavale — 7. recherche");
    const rech = await E(pg, async function () {
      const S = window.KtaAddons.cavale.essai, et = function () { return window.KtaAddons.cavale.etat(); };
      const w = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
      S.vider(); S.niveau(3); await w(300);
      const hud = document.querySelector("#kta-vue3d .cavale-carte");
      const monte = { niveau: et().niveau, etoiles: et().vue.etoiles, clignote: et().vue.clignote,
        svg: hud.querySelectorAll("svg.kta-ico-star").length, pleines: hud.querySelectorAll(".cavale-etoile-pleine").length,
        sirenes: hud.querySelectorAll(".cavale-gyro, .kta-ico-siren").length, texte: hud.textContent };
      await w(3200);
      const fixe = et().vue.clignote;
      S.horsDeVue(20 + 10 * 3 - 1); await w(400);
      const avantDelai = et().niveau;
      S.horsDeVue(20 + 10 * 3 + 1); await w(400);
      const un = { niveau: et().niveau, etoiles: et().vue.etoiles };
      S.horsDeVue(20 + 10 * 2 + 1); await w(400);
      S.horsDeVue(20 + 10 * 1 + 1); await w(400);
      return { monte: monte, fixe: fixe, avantDelai: avantDelai, un: un, zero: et().niveau, max: et().niveauMax };
    });
    verifier(rech.monte.niveau === 3 && rech.monte.etoiles === 3 && rech.monte.pleines === 3 && rech.monte.svg === 5 &&
      rech.monte.sirenes === 0 && rech.monte.clignote && !rech.fixe,
      "recherche au cran 3 : 3 étoiles pleines sur 5 (icône star de l'app, aucune sirène dans le bandeau), qui " +
      "clignotent 3 s puis restent", rech);
    verifier(rech.avantDelai === 3 && rech.un.niveau === 2 && rech.un.etoiles === 2 && rech.zero === 0,
      "hors de vue 20 s + 10 s par cran : retombe d'un cran à la fois, jusqu'à 0", rech);

    // ── 8. Arrestation, repartir ────────────────────────────────────────────────────────────────────
    console.log("Cavale — 8. arrêté, à terre, repartir");
    const rep = await E(pg, async function () {
      const S = window.KtaAddons.cavale.essai, et = function () { return window.KtaAddons.cavale.etat(); };
      const K = window.KtaVue3D, w = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
      S.vider(); S.niveau(1); S.precisionPolice(0);
      S.munitions("fusil", 5, 5);
      S.poser("policier", 0, 0.8);
      await w(2600);
      const arrete = { fin: et().fin, raison: et().raison, carte: et().vue.fin, titre: et().vue.finTitre };
      const avant = window.__fxRel(K.etat().pos), nivAvant = K.etat().niveau;
      await w(S.REGLES.repartirMs + 500);
      const apres = et(), pos = window.__fxRel(K.etat().pos);
      S.precisionPolice(null);
      S.vie(30); S.aTerre("terre");
      await w(300);
      const terre = { fin: et().fin, titre: et().vue.finTitre };
      await w(S.REGLES.repartirMs + 500);
      return { arrete: arrete, avant: avant, pos: pos, apres: { fin: apres.fin, vie: apres.vie, niveau: apres.niveau,
        arme: apres.arme, armes: apres.armes, munitions: apres.munitions, repartis: apres.repartis, carte: apres.vue.fin },
        terre: terre, fin2: { fin: et().fin, repartis: et().repartis, vie: et().vie }, memeNiveau: K.etat().niveau === nivAvant,
        records: localStorage.getItem("myktamap_cavale_v1") };
    });
    const loin = Math.hypot(rep.pos[0] - rep.avant[0], rep.pos[1] - rep.avant[1]);
    verifier(rep.arrete.fin && rep.arrete.raison === "arrete" && rep.arrete.carte && rep.arrete.titre === "Arrêté",
      "policier au contact 2 s : arrêté (carte « Arrêté »)", rep.arrete);
    verifier(!rep.apres.fin && rep.apres.repartis === 1 && loin > 5 && rep.memeNiveau && rep.apres.vie === 100 &&
      rep.apres.niveau === 0 && rep.apres.arme === "pistolet" && rep.apres.munitions.pistolet.chargeur === 12 &&
      !rep.apres.armes.fusil && !rep.apres.carte, "repartir : saut à un POI (" + loin.toFixed(1) + " m, même niveau), " +
      "vie 100, recherche 0, pistolet chargé, fusil perdu", rep);
    verifier(rep.terre.titre === "À terre" && !rep.fin2.fin && rep.fin2.repartis === 2,
      "à terre : carte « À terre », puis on repart encore", rep);
    const rec = JSON.parse(rep.records || "{}");
    verifier(rec.recherche > 0 && rec.cavale === undefined && rec.niveau >= 3, "records sous myktamap_cavale_v1 " +
      "(temps recherché, cran max)", rec);

    // ── 9. Ramassage, voitures, gyrophare, mesures ─────────────────────────────────────────────────
    console.log("Cavale — 9. munitions, voitures, police en voiture, mesures");
    if (TEL) {
      const cdp = await t.ctx.newCDPSession(pg);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      console.log("  ℹ️ processeur ralenti x4 (KTA_CAVALE_TEL)");
    }
    const ram = await E(pg, async function () {
      const S = window.KtaAddons.cavale.essai, et = function () { return window.KtaAddons.cavale.etat(); };
      const w = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
      S.vider(); S.niveau(0);
      S.munitions("pistolet", 0, 0);
      S.poser("pistolet", 0, 0.3);
      await w(300);
      return { armes: et().armes, munitions: et().munitions.pistolet, arme: et().arme };
    });
    verifier(ram.armes.pistolet && ram.munitions.chargeur + ram.munitions.reserve === 12,
      "munitions au POI : le pistolet ramassé (+12, chargé)", ram);
    const libre = await E(pg, async function () {
      const S = window.KtaAddons.cavale.essai, et = function () { return window.KtaAddons.cavale.etat(); };
      const w = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
      S.figer(false); S.precisionPolice(0); S.niveau(3);
      const K = window.KtaVue3D, out = { max: { passants: 0, policiers: 0, voitures: 0, voituresPolice: 0, triangles: 0,
        gyrophare: false, triScene: 0, appels: 0 } };
      for (let i = 0; i < 24; i++) {
        await w(500);
        if (!et().partie) { out.perdue = i; break; }
        const m = et().monde, k = K.etat();
        ["passants", "policiers", "voitures", "voituresPolice", "triangles"].forEach(function (c) { out.max[c] = Math.max(out.max[c], m[c]); });
        out.max.gyrophare = out.max.gyrophare || m.gyrophare;
        out.max.triScene = Math.max(out.max.triScene, k.triangles || 0);
        out.max.appels = Math.max(out.max.appels, k.appels || 0);
        S.vie(100);
      }
      out.image = { ms: et().imageMs, max: et().imageMsMax };
      S.precisionPolice(null);
      return out;
    });
    console.log("  ℹ️ mesures (" + (TEL ? "processeur x4" : "PC") + ") : " + JSON.stringify(libre));
    verifier(libre.max.passants >= 3 && libre.max.passants <= 10 && libre.max.policiers >= 1 && libre.max.policiers <= 10 &&
      libre.max.voitures >= 1 && libre.max.voitures <= 3 && libre.max.voituresPolice >= 1 && libre.max.gyrophare,
      "monde : passants (≤ 10), policiers (≤ 10), voitures (≤ 3) et voiture de police au gyrophare, bornés", libre.max);
    verifier(libre.image.ms < 4, "temps du jeu par image : " + libre.image.ms + " ms en moyenne (max " + libre.image.max +
      " ms), personnages et voitures : " + libre.max.triangles + " triangles", libre);

    // ── 10. Retrait et plantage sans trace ──────────────────────────────────────────────────────────
    console.log("Cavale — 10. retrait et plantage");
    const trace = function () {
      return E(pg, function () {
        const K = window.KtaVue3D, S = window.KtaAddonsCommun && window.KtaAddonsCommun.son;
        const cles = Object.keys(localStorage).filter(function (k) { return k.indexOf("myktamap_cavale") === 0; });
        return { partie: window.KtaAddons.cavale.etat().partie, greffe: K.etat().greffe, rendu: K.etat().rendu,
          hud: !!document.querySelector(".cavale-racine, .kta-v3d-greffe"), css: !!document.getElementById("cavale-css"),
          son: S ? S.etat() : null, cles: cles.join(","), ouvert: K.etat().ouvert };
      });
    };
    await E(pg, function () { window.KtaAddons.cavale.quitter(); });
    await pause(pg, 300);
    const tr1 = await trace();
    verifier(!tr1.partie && tr1.greffe === null && tr1.rendu === "mixte" && !tr1.hud && !tr1.css && tr1.son &&
      !tr1.son.actif && tr1.son.continus.length === 0 && tr1.cles === "myktamap_cavale_v1" && tr1.ouvert,
      "Quitter : greffe retirée, rendu de l'utilisateur rendu, ni interface, ni feuille de style, ni son ; seule " +
      "la clé des records reste", tr1);
    await E(pg, async function () {
      window.KtaAddons.cavale.lancer();
      for (let i = 0; i < 60 && !document.getElementById("kta-confirm-oui"); i++) await new Promise(function (ok) { setTimeout(ok, 50); });
      document.getElementById("kta-confirm-oui").click();
      for (let i = 0; i < 60 && !window.KtaAddons.cavale.etat().partie; i++) await new Promise(function (ok) { setTimeout(ok, 50); });
      window.KtaAddons.cavale.essai.planter();
    });
    await pause(pg, 600);
    const tr2 = await trace();
    verifier(!tr2.partie && tr2.greffe === null && tr2.rendu === "mixte" && !tr2.hud && !tr2.css && tr2.ouvert &&
      tr2.son.continus.length === 0, "partie plantée : la vue retire la greffe, rien ne reste, la vue continue", tr2);
    const erreursJeu = t.erreurs.filter(function (m) { return !/essai : partie plantée/.test(m); });
    verifier(erreursJeu.length === 0, "aucune erreur de page (hors plantage voulu)", erreursJeu.slice(0, 3));
    await t.ctx.close();

    // ── 11. Service Worker : manifestes précachés, fichiers mis en cache au premier lancement ─────────
    console.log("Cavale — 11. cache au premier lancement");
    t = await page(nav, { serviceWorkers: "allow" });
    const sw = await E(t.page, async function () {
      const reg = await navigator.serviceWorker.register("sw.js");
      await navigator.serviceWorker.ready;
      for (let i = 0; i < 100 && !navigator.serviceWorker.controller; i++) await new Promise(function (ok) { setTimeout(ok, 50); });
      const attendu = await new Promise(function (ok) {
        const c = new MessageChannel();
        c.port1.onmessage = function (ev) { ok(ev.data); };
        (reg.active || reg.waiting || reg.installing).postMessage({ type: "GET_EXPECTED_ASSETS" }, [c.port2]);
        setTimeout(function () { ok(null); }, 15000);
      });
      const cache = attendu ? await caches.open(attendu.cacheName) : null;
      const fichiers = ["./addons/cavale/js/cavale.js", "./addons/cavale/css/cavale.css", "./addons/commun/js/reseau.js",
        "./addons/mkmg/js/coeur.js"];
      const avant = { manifeste: !!cache && !!(await cache.match("./addons/cavale/addon.json")) &&
        attendu.assets.indexOf("./addons/cavale/addon.json") >= 0, fichiers: [] };
      for (const u of fichiers) {
        if ((attendu && attendu.assets.indexOf(u) >= 0) || (await caches.match(u))) avant.fichiers.push(u);
      }
      const R = window.KtaRegistreAddons;
      const m = (await R.liste()).filter(function (x) { return x.nom === "cavale"; })[0];
      const charge = !!m && await R.charger(m);
      const addons = await caches.open("myktamap-addons");
      const apres = {};
      for (const u of fichiers) apres[u] = !!(await addons.match(u));
      return { controle: !!navigator.serviceWorker.controller, avant: avant, charge: charge, apres: apres };
    });
    verifier(sw.controle && sw.avant.manifeste && !sw.avant.fichiers.length,
      "service worker : manifeste précaché, aucun fichier de jeu avant le lancement", sw);
    verifier(sw.charge && sw.apres["./addons/cavale/js/cavale.js"] && sw.apres["./addons/cavale/css/cavale.css"] &&
      sw.apres["./addons/commun/js/reseau.js"] && !sw.apres["./addons/mkmg/js/coeur.js"],
      "premier lancement : Cavale et la bibliothèque commune dans le cache des add-ons, pas mkmg", sw);
    await t.ctx.close();

    // ── 12. Captures à 390 px et au PC ───────────────────────────────────────────────────────────────
    if (CAPTURES) await capturesInterface(nav);

    // ── 13 à 25. Voitures, conduite, police qui cherche (page à part) ────────────────────────────────
    await sectionsVoiture(nav);
    // ── 26 à 30. Tableau de bord, arme d'agent, soins, barrages, garage ──────────────────────────────
    await sectionsSuite(nav);
    // ── 31. Passants croisés en marchant (grand réseau fictif), temps par image ─────────────────────
    await sectionPassants(nav);
    // ── 32. Pression policière par cran (grand réseau fictif) ────────────────────────────────────────
    await sectionPression(nav);
    // ── 33. Sang, corps et victimes ; 34. coût des corps aux crans 4-5 ───────────────────────────────
    await sectionSang(nav);
    await sectionCorps(nav);
    // ── 35. Au doigt (Chromium et WebKit), place des boutons de tir sur tablette ─────────────────────
    await sectionTactile(nav);
    await sectionSouris(nav);
    await sectionMkmg(nav);
    // ── 37. Autre niveau sous recherche ──────────────────────────────────────────────────────────────
    await sectionNiveau(nav);
    // ── 38. Fuite lisible ────────────────────────────────────────────────────────────────────────────
    await sectionFuite(nav);
    // ── 39. Records et redémarrage ───────────────────────────────────────────────────────────────────
    await sectionRecords(nav);
    // ── 40 à 42. Livraisons, magot, planque ; très petit plan, autre niveau ; partie complète ────────
    await sectionButin(nav);
    await sectionButinPetit(nav);
    await sectionPartie(nav);
  } catch (err) {
    if (err !== FIN_SEULE) {
      problemes.push("exception du harnais : " + (err && err.stack));
      console.log("  ❌ exception du harnais : " + (err && err.stack));
    }
  } finally {
    await nav.close();
    server.close();
  }
  console.log("");
  if (problemes.length) { console.log("❌ CHECKUP CAVALE ROUGE — " + problemes.length + " problème(s)"); process.exit(1); }
  console.log("🎉 CHECKUP CAVALE VERT");
  process.exit(0);
})();
