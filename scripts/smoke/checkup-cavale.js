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
//  - retrait et plantage sans trace.
// Usage : node scripts/smoke/checkup-cavale.js (SMOKE_PORT pour une autre copie) ; KTA_CAVALE_CAPTURES=<dossier> :
// captures à 390 px de l'interface (hors dépôt). KTA_CAVALE_TEL=1 : mesures sous processeur ralenti x4.
// Doc : docs/architecture/addons.md (§ Add-on cavale)
// =====================================================================
"use strict";

const path = require("path");
const fs = require("fs");

const CAPTURES = process.env.KTA_CAVALE_CAPTURES ? path.resolve(process.env.KTA_CAVALE_CAPTURES) : "";
const TEL = process.env.KTA_CAVALE_TEL === "1";
const { chromium } = require("playwright");
const lancerNavigateur = require("./navigateur.js");
const attendre = require("./attendre.js");
const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const LS = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1",
  "myktamap_v3d_textures_hd_v1": "0"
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

// Configuration › Add-ons (accueil) : noms et cases des add-ons visibles ; group : rubrique montrée.
function lireConfiguration(pg) {
  return pg.evaluate(async function () {
    window._ouvrirLoaderConfig();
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

async function ouvrir3D(pg) {
  await pg.evaluate(async function () {
    const K = window.KtaVue3D, d = window.__fxP(0, 0);
    if (K.etat().ouvert) await K.fermer();
    window.setPlanRenduVue3D(null, "mixte");
    await K.ouvrir({ depart: { x: d.x, y: d.y, cap: 90, niveau: 0 }, commandes: "pave" });
    for (let i = 0; i < 40; i++) await new Promise(function (ok) { requestAnimationFrame(ok); });
  });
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

// 🎮 en première ligne de la tuile ⚙️ (premier enfant montré) ; la tuile est refermée.
function manettePremiere(pg) {
  return pg.evaluate(async function () {
    const q = function (s) { return document.querySelector("#kta-vue3d " + s); };
    q('[data-v3d="reglages"]').click();
    await new Promise(function (ok) { setTimeout(ok, 200); });
    const t = q("#kta-v3d-reglages"), b = q('[data-v3d="addons"]');
    const montres = Array.prototype.filter.call(t.children, function (c) { return c.getClientRects().length > 0; });
    const r = { premier: !!b && montres[0] === b, montre: !!b && b.getClientRects().length > 0 };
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
const etat = function (pg) { return pg.evaluate(function () { return window.KtaAddons.cavale.etat(); }); };
const E = function (pg, f, a) { return pg.evaluate(f, a); };

(async function main() {
  const server = require("./server.js");
  const nav = await lancerNavigateur(chromium, { args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });
  try {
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
    const prem = await manettePremiere(pg);
    verifier(prem.montre && prem.premier, "🎮 en première ligne de la tuile ⚙️ (Cavale allumé)", prem);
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
    const vue0 = await E(pg, function () { return { rendu: window.KtaVue3D.etat().rendu, greffe: !!window.KtaVue3D.etat().greffe }; });
    verifier(confirme && e.partie && vue0.rendu === "structures" && cam0 === "mixte" && e.pois >= 10 && e.vie === 100 &&
      e.niveau === 0 && e.arme === "pistolet" && e.vue.hud && e.vue.armeSurCamera && e.vue.gyros === 0,
      "🎮 → confirmation → partie : rendu imposé structures, " + e.pois + " POI joignables, vie 100, pistolet en main, " +
      "interface montée, 0 gyrophare", { e, vue0 });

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
      S.vider(); await w(50);
      S.poser("passant", 0, 6); S.arme("pistolet"); S.tirer(); await w(50);
      out.pistolet = { niveau: et().niveau, morts: et().monde.morts, munitions: et().munitions.pistolet };
      S.vider(); await w(50);
      S.munitions("fusil", 5, 0); S.arme("fusil");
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
    verifier(tirs.pistolet.niveau === 2 && tirs.pistolet.morts === 1 && tirs.pistolet.munitions.chargeur === 11,
      "pistolet : passant à 6 m touché, recherche au cran 2 (tirer), chargeur 12 → 11", tirs.pistolet);
    verifier(tirs.fusil.niveau === 3 && tirs.fusil.morts === 1 && tirs.fusil.munitions.chargeur === 4,
      "fusil à pompe : policier à 4 m abattu d'un coup (3 points), + 1 cran (agent touché)", tirs.fusil);
    verifier(tirs.disparu.morts === 0 && tirs.disparu.policiers === 0, "touché à mort : tombe puis disparaît (sans sang)",
      tirs.disparu);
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
      await w(3400);
      return { avant: avant, apres: et().niveau };
    });
    verifier(temoin.avant.niveau === 2 && temoin.avant.temoin && temoin.avant.fuite && temoin.apres === 3,
      "témoin : un tir à côté d'un passant le fait fuir, il prévient la police 3 s plus tard (cran 2 → 3)", temoin);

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
      const monte = { niveau: et().niveau, gyros: et().vue.gyros, clignote: et().vue.clignote };
      await w(3200);
      const fixe = et().vue.clignote;
      S.horsDeVue(20 + 10 * 3 - 1); await w(400);
      const avantDelai = et().niveau;
      S.horsDeVue(20 + 10 * 3 + 1); await w(400);
      const un = { niveau: et().niveau, gyros: et().vue.gyros };
      S.horsDeVue(20 + 10 * 2 + 1); await w(400);
      S.horsDeVue(20 + 10 * 1 + 1); await w(400);
      return { monte: monte, fixe: fixe, avantDelai: avantDelai, un: un, zero: et().niveau, max: et().niveauMax };
    });
    verifier(rech.monte.niveau === 3 && rech.monte.gyros === 3 && rech.monte.clignote && !rech.fixe,
      "recherche au cran 3 : 3 gyrophares allumés, qui clignotent 3 s puis restent allumés", rech);
    verifier(rech.avantDelai === 3 && rech.un.niveau === 2 && rech.un.gyros === 2 && rech.zero === 0,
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
      await w(3000);
      const apres = et(), pos = window.__fxRel(K.etat().pos);
      S.precisionPolice(null);
      S.vie(30); S.aTerre("terre");
      await w(300);
      const terre = { fin: et().fin, titre: et().vue.finTitre };
      await w(3000);
      return { arrete: arrete, avant: avant, pos: pos, apres: { fin: apres.fin, vie: apres.vie, niveau: apres.niveau,
        arme: apres.arme, armes: apres.armes, munitions: apres.munitions, repartis: apres.repartis, carte: apres.vue.fin },
        terre: terre, fin2: { fin: et().fin, repartis: et().repartis, vie: et().vie }, memeNiveau: K.etat().niveau === nivAvant,
        records: localStorage.getItem("myktamap_cavale_v1") };
    });
    const loin = Math.hypot(rep.pos[0] - rep.avant[0], rep.pos[1] - rep.avant[1]);
    verifier(rep.arrete.fin && rep.arrete.raison === "arrete" && rep.arrete.carte && rep.arrete.titre === "Arrêté",
      "policier au contact 2 s : arrêté (carte « Arrêté »)", rep.arrete);
    verifier(!rep.apres.fin && rep.apres.repartis === 1 && loin > 5 && rep.memeNiveau && rep.apres.vie === 100 &&
      rep.apres.niveau === 0 && rep.apres.arme === "poing" && !rep.apres.armes.pistolet && !rep.apres.armes.fusil &&
      !rep.apres.carte, "repartir : saut à un POI (" + loin.toFixed(1) + " m, même niveau), vie 100, recherche 0, " +
      "armes perdues (poing seul)", rep);
    verifier(rep.terre.titre === "À terre" && !rep.fin2.fin && rep.fin2.repartis === 2,
      "à terre : carte « À terre », puis on repart encore", rep);
    const rec = JSON.parse(rep.records || "{}");
    verifier(Number.isFinite(rec.cavale) && rec.niveau >= 3, "records sous myktamap_cavale_v1 (durée, cran max)", rec);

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
    verifier(libre.max.passants >= 3 && libre.max.passants <= 8 && libre.max.policiers >= 1 && libre.max.policiers <= 6 &&
      libre.max.voitures >= 1 && libre.max.voitures <= 3 && libre.max.voituresPolice >= 1 && libre.max.gyrophare,
      "monde : passants (≤ 8), policiers (≤ 6), voitures (≤ 3) et voiture de police au gyrophare, bornés", libre.max);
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

    // ── 12. Captures à 390 px ────────────────────────────────────────────────────────────────────────
    if (CAPTURES) {
      fs.mkdirSync(CAPTURES, { recursive: true });
      t = await page(nav, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await planFictif(t.page, 12);
      await ouvrir3D(t.page);
      await toucherManette(t.page);
      await E(t.page, async function () {
        for (let i = 0; i < 80 && !document.getElementById("kta-confirm-oui"); i++) await new Promise(function (ok) { setTimeout(ok, 50); });
        document.getElementById("kta-confirm-oui").click();
        for (let i = 0; i < 60 && !window.KtaAddons.cavale.etat().partie; i++) await new Promise(function (ok) { setTimeout(ok, 50); });
        const S = window.KtaAddons.cavale.essai;
        S.figer(true); S.vider(); S.niveau(3); S.vie(64); S.munitions("fusil", 3, 8); S.arme("fusil");
        S.poser("voiturePolice", -3, 9); S.poser("policier", 1.5, 6); S.poser("passant", -1.5, 4);
      });
      await pause(t.page, 600);
      await t.page.screenshot({ path: path.join(CAPTURES, "cavale-390-clignote.png") });
      await pause(t.page, 3000);
      await t.page.screenshot({ path: path.join(CAPTURES, "cavale-390.png") });
      await E(t.page, function () { window.KtaAddons.cavale.essai.aTerre("terre"); });
      await pause(t.page, 300);
      await t.page.screenshot({ path: path.join(CAPTURES, "cavale-390-terre.png") });
      await t.ctx.close();
      console.log("  ℹ️ captures : " + CAPTURES);
    }
  } catch (err) {
    problemes.push("exception du harnais : " + (err && err.stack));
    console.log("  ❌ exception du harnais : " + (err && err.stack));
  } finally {
    await nav.close();
    server.close();
  }
  console.log("");
  if (problemes.length) { console.log("❌ CHECKUP CAVALE ROUGE — " + problemes.length + " problème(s)"); process.exit(1); }
  console.log("🎉 CHECKUP CAVALE VERT");
  process.exit(0);
})();
