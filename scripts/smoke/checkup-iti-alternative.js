#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-iti-alternative.js — checkup (Playwright) : deuxième trajet comparé à l'itinéraire
// =====================================================================
// Réseau FICTIF posé au centre de la vue (relevé fictif, ou le plan synthétique d'une copie sans data/test), calques du
// plan masqués le temps du test : galerie droite O → C → E avec une chatière entre C et E, détour par le nord depuis le
// carrefour C. Vue de 390 px (téléphone), puis 1024 px pour les captures du départ.
// A (départ, Y aller) : bandeau « Ajouter des évitements » ; petite fenêtre lue dans les préférences de l'itinéraire ;
// Annuler ne change rien ; Comparer → deux tracés (pointillé de l'autre), comparaison exacte (distance et temps
// mesurés), Garder ne change rien, Prendre bascule l'itinéraire et écrit la case (cochée dans la fenêtre Itinéraire) ;
// « rien ne change », « aucun autre chemin », « aucun chemin ».
// B (en marche) : autre sortie proposée dans le bandeau du guidage avant le carrefour seulement si elle évite un
// obstacle, un seul examen par carrefour, absente sans obstacle et en urgence, toucher = bascule, retirée une fois le
// carrefour passé, pointillé sur la carte et dans la vue 3D. Y aller depuis la vue 3D : bandeau et fenêtre au premier
// plan. Coût en marche sur un réseau dense, processeur ×4 : aucune longue tâche pendant l'examen (Chromium).
// Chromium puis WebKit (KTA_MOTEURS).
// Usage : node scripts/smoke/checkup-iti-alternative.js (SMOKE_PORT pour une autre copie ; IA_SHOTS=<dossier> garde les
// captures) · code : js/itiAlternative.js, js/itiGuidage.js > _veillerAlternative · doc : tracking.md § Guidage
// =====================================================================
"use strict";

const fs = require("fs");
const path = require("path");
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
const SORTIE = process.env.IA_SHOTS || "";

const problemes = [];
let moteurCourant = "";
function pb(msg) { problemes.push("[" + moteurCourant + "] " + msg); console.log("  ❌ " + msg); }
function ok(msg) { console.log("  ✅ " + msg); }
function verifier(c, msg, detail) { if (c) ok(msg); else pb(msg + (detail !== undefined ? " " + JSON.stringify(detail) : "")); }
async function capture(page, nom) {
  if (!SORTIE) return;
  fs.mkdirSync(SORTIE, { recursive: true });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SORTIE, moteurCourant + "-" + nom + ".png") });
}

// Réseau en mètres (échelle du plan) autour du centre de la vue : principal O(0,0) → C(60,0) → E(120,0), points tous
// les 10 m ; détour C → (60,−25) → (120,−25) → E. Chatière (hauteur inconnue) à (90,0) si `chatiere`.
function semer(page, opts) {
  return page.evaluate(function (opts) {
    const e = Number(window.APP_CONFIG.scale) || 1;
    const c = window.map.getCenter();
    const x = Math.round(c.lng) - 60 * e, y = Math.round(window.PLAN_CONFIG.plan.imageHeight - c.lat);
    window.__ia = { x: x, y: y, e: e };
    const rd = function (uid, pts) {
      return { uid: uid, type: "principal", level: 0, points: pts.map(function (p) { return { x: x + p[0] * e, y: y + p[1] * e }; }) };
    };
    const droite = [];
    for (let m = 0; m <= 120; m += 10) droite.push([m, 0]);
    const roads = [rd("rd_ia_droite", droite)];
    if (opts.detour !== false) roads.push(rd("rd_ia_nord", [[60, 0], [60, -25], [120, -25], [120, 0]]));
    window.setRoads(roads);
    window.setZones([]);
    window.setEditorPoints(opts.chatiere ? [{ uid: "pt_ia_ch", id: "Chatière test", nom: "Chatière test",
      tags: ["chatiere"], x: x + 90 * e, y: y, level: 0 }] : []);
    if (typeof window.renderRoads === "function") window.renderRoads();
    if (typeof window.renderEditorPoints === "function") window.renderEditorPoints();
  }, opts);
}

function prefs(page, valeurs) {
  return page.evaluate(function (v) {
    const k = "myktamap_route_avoid_" + (window._currentLoadedPlanId || "default");
    let p = {};
    try { p = JSON.parse(localStorage.getItem(k) || "{}"); } catch (e) { p = {}; }
    if (v) { Object.assign(p, v); localStorage.setItem(k, JSON.stringify(p)); }
    return p;
  }, valeurs || null);
}

// « Y aller » de O vers E (origine imposée, comme la question « D'où pars-tu ? » répondue). `urgence` : sortie
// d'urgence. → longueur du tracé (m).
async function yAller(page, urgence) {
  await page.evaluate(function (urgence) {
    window.setRoads((window.getRoads() || []).filter(function (x) { return x.type !== "itinerary"; }));
    const o = window.__ia;
    // Position pilotée par le test (partie B) : ramenée au départ, le battement du guidage la relit chaque seconde.
    if (window.__iaPos) window.__iaPos = { x: o.x, y: o.y };
    window.itineraireYAller(o.x + 120 * o.e, o.y, "Arrivée", { origine: { x: o.x, y: o.y, level: 0 }, urgence: !!urgence });
  }, !!urgence);
  await attendre(page, function () {
    return (window.getRoads() || []).some(function (r) { return r.type === "itinerary"; });
  }, 15000).catch(function () {});
  await page.waitForTimeout(400);
  return longueur(page);
}
function longueur(page) {
  return page.evaluate(function () {
    const it = (window.getRoads() || []).find(function (r) { return r.type === "itinerary"; });
    let L = 0;
    if (it) for (let i = 1; i < it.points.length; i++) {
      L += Math.hypot(it.points[i].x - it.points[i - 1].x, it.points[i].y - it.points[i - 1].y);
    }
    return Math.round(L / window.__ia.e);
  });
}

async function comparerAvec(page, cases) {
  await page.click('#kta-iti-alt-bandeau [data-iti-alt="evitements"]');
  await attendre(page, function () { return !!document.getElementById("kta-iti-alt-fenetre"); }, 5000);
  for (const c of cases) await page.click('#kta-iti-alt-fenetre [data-iti-alt-passage="' + c + '"]');
  await page.click('#kta-iti-alt-fenetre [data-iti-alt-fen="comparer"]');
  await attendre(page, function () {
    const s = window.ItiAlternative.etat();
    return s.comparaison || !!s.message;
  }, 15000).catch(function () {});
  await page.waitForTimeout(300);
  return page.evaluate(function () { return window.ItiAlternative.etat(); });
}

async function suite(nav) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) {} }
  }, LS_PREGATES);
  const erreurs = [];
  page.on("pageerror", function (e) { erreurs.push(String(e && e.message)); });
  page.on("console", function (m) { if (/\[I18n\] Clé manquante/.test(m.text())) erreurs.push(m.text()); });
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
    return window.__pret && !!window.map && !!window.PLAN_CONFIG && !!window.Pathfinder && !!window.ItiAlternative &&
      !!window.ItiGuidage && !!window.KtaPoiChatiere;
  }, 40000);
  await page.waitForTimeout(1500);
  await page.evaluate(function () {
    const m = document.getElementById("kta-session-modal");
    if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
    if (window.APP_CONFIG && window.APP_CONFIG.multiLevel === true) window.APP_CONFIG.activeLevel = 0;
    window.__iaOrig = { r: window.getAllEmbeddedRoads, p: window.getAllEmbeddedPoints, z: window._ktaDataPolygons,
      s: window._ktaDataStructurePolygons };
    window.getAllEmbeddedRoads = function () { return []; };
    window.getAllEmbeddedPoints = function () { return []; };
    window._ktaDataPolygons = [];
    window._ktaDataStructurePolygons = [];
    if (typeof window.setStructures === "function") window.setStructures([]);
    window.ItiGuidage.setPref("auto");
  });
  await prefs(page, { eviterBas: false, eviterChatieres: false, eviterEau: false, zones: [], points: [], tags: [] });

  try {
    // ── A. Au départ : Y aller ──
    console.log("— A. départ (Y aller)");
    await semer(page, { chatiere: true });
    let L = await yAller(page);
    verifier(L === 120, "Y aller sans case : tout droit par la chatière (120 m)", L);
    const b0 = await page.evaluate(function () {
      const b = document.getElementById("kta-iti-alt-bandeau");
      const btn = b && b.querySelector('[data-iti-alt="evitements"]');
      const r = btn ? btn.getBoundingClientRect() : null;
      return { bandeau: !!b && b.style.display !== "none", bouton: !!btn, texte: btn ? btn.textContent.trim() : "",
        attendu: window.I18n.t("iti.alt.btn"), h: r ? Math.round(r.height) : 0, dans: r ? r.left >= 0 && r.right <= innerWidth : false };
    });
    verifier(b0.bandeau && b0.bouton && b0.texte === b0.attendu, "bandeau de Y aller : bouton « " + b0.attendu + " »", b0);
    verifier(b0.h >= 32 && b0.dans, "bouton touchable (≥ 32 px) et dans la largeur", b0);
    await capture(page, "a1-bandeau-390");
    await page.click('#kta-iti-alt-bandeau [data-iti-alt="evitements"]');
    await attendre(page, function () { return !!document.getElementById("kta-iti-alt-fenetre"); }, 5000);
    const f0 = await page.evaluate(function () {
      const f = document.getElementById("kta-iti-alt-fenetre");
      const cases = Array.from(f.querySelectorAll("[data-iti-alt-passage]")).map(function (c) { return c.checked; });
      const croix = f.querySelector(".kta-panneau-close").getBoundingClientRect();
      const boite = f.querySelector(".kta-readme-modal-boite").getBoundingClientRect();
      return { cases: cases, croixDroite: croix.right > boite.right - 60 && croix.top < boite.top + 60,
        boite: [Math.round(boite.left), Math.round(boite.right)], w: innerWidth,
        bandeauCache: document.getElementById("kta-iti-alt-bandeau").style.display === "none" };
    });
    verifier(JSON.stringify(f0.cases) === "[false,false,false]", "fenêtre : trois cases lues dans les préférences (décochées)", f0);
    verifier(f0.croixDroite && f0.boite[0] >= 0 && f0.boite[1] <= f0.w, "390 px : croix en haut à droite, fenêtre dans la largeur", f0);
    await capture(page, "a2-fenetre-390");
    await page.click('#kta-iti-alt-fenetre [data-iti-alt-passage="eviterChatieres"]');
    const avantAnnuler = await page.evaluate(function () {
      return (window.getRoads().find(function (r) { return r.type === "itinerary"; }) || {}).points;
    }).then(function (p) { return p ? p.length : 0; });
    await page.click('#kta-iti-alt-fenetre [data-iti-alt-fen="annuler"]');
    await page.waitForTimeout(300);
    const annule = await page.evaluate(function () {
      return { fen: !!document.getElementById("kta-iti-alt-fenetre"), trace: window.ItiAlternative.trace(),
        pts: (window.getRoads().find(function (r) { return r.type === "itinerary"; }) || {}).points.length,
        bandeau: document.getElementById("kta-iti-alt-bandeau").style.display !== "none" };
    });
    const pAnnule = await prefs(page);
    verifier(!annule.fen && !annule.trace && annule.pts === avantAnnuler && annule.bandeau && pAnnule.eviterChatieres === false,
      "Annuler : rien ne change (case non écrite, itinéraire et bandeau inchangés)", { annule: annule, prefs: pAnnule });

    let s = await comparerAvec(page, ["eviterChatieres"]);
    const deux = await page.evaluate(function () {
      const it = window.getRoads().find(function (r) { return r.type === "itinerary"; });
      const e = window.__ia.e, len = function (p) {
        let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y); return L / e;
      };
      const tr = window.ItiAlternative.trace();
      let couche = 0;
      window.map.eachLayer(function (l) { if (l._ktaAlternative) couche++; });
      const cmp = window.ItiAlternative.etat().cmp;
      const t = function (m) { return window.getItiTempsMinutes(m, 2); };
      const extra = function (pts) { return window.Pathfinder.resumeMasseTrajet(pts).extraPx / e; };
      return { actuel: Math.round(len(it.points)), alt: tr ? Math.round(len(tr.points)) : 0, couche: couche,
        dDist: cmp ? cmp.dDistM : null, dMin: cmp ? cmp.dMin : null,
        dMinAttendu: tr ? t(len(tr.points) + extra(tr.points)) - t(len(it.points) + extra(it.points)) : null,
        evites: cmp ? cmp.evites : null, texte: document.querySelector("#kta-iti-alt-bandeau .kta-racc-info").textContent,
        ligne: cmp ? window.ItiAlternative.texteComparaison(cmp) : "",
        boutons: Array.from(document.querySelectorAll("#kta-iti-alt-bandeau [data-iti-alt]")).map(function (b) {
          return b.getAttribute("data-iti-alt"); }) };
    });
    verifier(s.comparaison && deux.actuel === 120 && deux.alt === 170 && deux.couche === 1,
      "Comparer : deux tracés, l'actuel (120 m) gardé et l'autre en pointillé (170 m)", deux);
    verifier(Math.abs(deux.dDist - 50) < 0.05, "comparaison : +50 m mesurés (" + (deux.dDist || 0).toFixed(2) + " m)", deux);
    verifier(Math.abs(deux.dMin - deux.dMinAttendu) < 1e-6, "comparaison : écart de temps à l'allure de l'itinéraire", deux);
    verifier(JSON.stringify(deux.evites) === '["chatiere"]' && deux.texte.indexOf(deux.ligne) >= 0,
      "ligne : « " + deux.ligne + " »", deux);
    verifier(JSON.stringify(deux.boutons) === '["garder","prendre"]', "deux choix : Garder l'actuel / Prendre celui-ci", deux.boutons);
    const pCmp = await prefs(page);
    verifier(pCmp.eviterChatieres === false, "comparaison montrée : la case n'est pas encore écrite", pCmp);
    await capture(page, "a3-comparaison-390");
    await page.click('#kta-iti-alt-bandeau [data-iti-alt="garder"]');
    await page.waitForTimeout(300);
    L = await longueur(page);
    const garde = await page.evaluate(function () {
      return { trace: window.ItiAlternative.trace(), bandeau: !!document.getElementById("kta-iti-alt-bandeau") };
    });
    verifier(L === 120 && !garde.trace && !garde.bandeau && (await prefs(page)).eviterChatieres === false,
      "Garder l'actuel : itinéraire inchangé, pointillé et bandeau retirés, case non écrite", { L: L, garde: garde });

    await yAller(page);
    s = await comparerAvec(page, ["eviterChatieres"]);
    await page.click('#kta-iti-alt-bandeau [data-iti-alt="prendre"]');
    await page.waitForTimeout(600);
    L = await longueur(page);
    const pPris = await prefs(page);
    const pris = await page.evaluate(function () {
      const it = window.getRoads().find(function (r) { return r.type === "itinerary"; });
      window.ouvrirItinerairModal();
      const cb = document.getElementById("kta-iti-eviter-chatieres");
      return { trace: window.ItiAlternative.trace(), coche: !!cb && cb.checked, eviter: it.eviter,
        guide: !!window.ItiGuidage.construire(it) };
    });
    verifier(L === 170 && !pris.trace && pris.guide, "Prendre celui-ci : l'itinéraire devient le détour (170 m), guidage refait dessus", { L: L, pris: pris });
    verifier(pPris.eviterChatieres === true && pris.coche, "la case est écrite : cochée dans la fenêtre Itinéraire", { prefs: pPris, pris: pris });
    await page.evaluate(function () { const m = document.getElementById("kta-itinerary-modal"); if (m) m.remove(); });
    await prefs(page, { eviterChatieres: false });

    // Rien ne change : aucune chatière, case cochée.
    await semer(page, { chatiere: false });
    await yAller(page);
    s = await comparerAvec(page, ["eviterEau"]);
    verifier(!s.comparaison && !s.trace && s.message === await page.evaluate(function () { return window.I18n.t("iti.alt.rienNeChange"); }),
      "rien ne change : dit, un seul tracé", s);
    await capture(page, "a4-rien-ne-change-390");
    await page.click('#kta-iti-alt-bandeau [data-iti-alt="ok"]');
    await prefs(page, { eviterEau: false });

    // Aucun autre chemin : chatière sur le seul chemin.
    await semer(page, { chatiere: true, detour: false });
    await yAller(page);
    s = await comparerAvec(page, ["eviterChatieres"]);
    const debut = await page.evaluate(function () { return window.I18n.t("iti.alt.aucunAutre"); });
    verifier(!s.comparaison && !s.trace && s.message.indexOf(debut) === 0, "aucun autre chemin : dit, l'actuel gardé", s);
    await page.click('#kta-iti-alt-bandeau [data-iti-alt="ok"]');
    await prefs(page, { eviterChatieres: false });

    // Aucun chemin : le calcul échoue (réseau coupé simulé), l'actuel est gardé.
    await semer(page, { chatiere: true });
    await yAller(page);
    await page.evaluate(function () {
      window.__iaCalc = window.itineraireCalculerAvec;
      window.itineraireCalculerAvec = function () { return Promise.reject(new Error("pas de chemin")); };
    });
    s = await comparerAvec(page, ["eviterChatieres"]);
    await page.evaluate(function () { window.itineraireCalculerAvec = window.__iaCalc; });
    L = await longueur(page);
    verifier(!s.comparaison && L === 120 && s.message === await page.evaluate(function () { return window.I18n.t("iti.alt.aucunChemin"); }),
      "aucun chemin : dit, l'actuel gardé", { s: s, L: L });
    await page.click('#kta-iti-alt-bandeau [data-iti-alt="fermer"]').catch(function () {});
    await prefs(page, { eviterChatieres: false });

    // Urgence : pas de bandeau.
    await yAller(page, true);
    verifier(!(await page.evaluate(function () { return !!document.getElementById("kta-iti-alt-bandeau"); })),
      "sortie d'urgence : aucun bandeau d'évitements");

    // ── B. En marche : autre sortie au carrefour ──
    console.log("— B. en marche (carrefour)");
    await page.evaluate(function () {
      window.__iaPos = { x: window.__ia.x, y: window.__ia.y };
      window.getTrackingPosition = function () { return window.__iaPos; };
      window.getTrackingPositionEtat = function () { return { confirmee: true, ts: Date.now(), suiviActif: true }; };
    });
    // Avance le long du trajet jusqu'à `m` mètres (pas de 1 m) → état du guidage et de l'alternative.
    const marcher = function (de, a) {
      return page.evaluate(function (o) {
        const e = window.__ia.e;
        for (let m = o.de; m <= o.a; m += 1) {
          window.__iaPos = { x: window.__ia.x + m * e, y: window.__ia.y };
          window.ItiGuidage.onPosition(window.__iaPos);
        }
        return null;
      }, { de: de, a: a });
    };
    const lireB = function () {
      return page.evaluate(function () {
        const st = window.ItiGuidage.etat(), ia = window.ItiAlternative.etat();
        const btn = document.querySelector('#kta-guid-bandeau [data-guid-action="alternative"]');
        return { mode: st.mode, actions: (st.actions || []).map(function (a) { return a.id + ":" + a.label; }),
          bouton: btn ? btn.textContent : null, trace: ia.trace ? ia.trace.proprio : null, examens: ia.examens,
          calculs: ia.calculs };
      });
    };
    await semer(page, { chatiere: true });
    await yAller(page);
    await page.evaluate(function () { const b = document.getElementById("kta-iti-alt-bandeau"); if (b) b.remove(); });
    await marcher(0, 8);
    let b = await lireB();
    verifier(b.mode === "guide" && !b.bouton && !b.trace, "à plus de 50 m du carrefour : rien de proposé", b);
    const e0 = b.examens, c0 = b.calculs;
    await marcher(9, 30);
    await attendre(page, function () { return !!document.querySelector('#kta-guid-bandeau [data-guid-action="alternative"]'); }, 15000)
      .catch(function () {});
    await marcher(30, 45);
    b = await lireB();
    const attenduB = await page.evaluate(function () { return window.I18n.t("guid.alt.gauche", { detail: "§" }).split("§")[0]; });
    verifier(!!b.bouton && b.bouton.indexOf(attenduB) === 0 && b.trace === "carrefour",
      "avant le carrefour : « " + (b.bouton || "") + " » + pointillé", b);
    verifier(b.examens - e0 === 1 && b.calculs - c0 === 1, "un seul examen et un seul calcul pour ce carrefour", { b: b, e0: e0, c0: c0 });
    await capture(page, "b1-bandeau-carrefour-390");

    // Vue 3D ouverte en suivi : la même ligne dans le bandeau, le pointillé dans la scène.
    {
      await page.evaluate(function () { window.startTracking(); });
      const v3 = await page.evaluate(async function () {
        await window.ktaChargerVue3D();
        const K = window.KtaVue3D;
        await K.ouvrir({ commandes: "pave" });
        await new Promise(function (r) { setTimeout(r, 1500); });
        const st = K.etat();
        return { alt: (st.rubans && st.rubans.itineraireAlternatif) || 0, iti: (st.rubans && st.rubans.itinerary) || 0,
          actions: st.bandeau && st.bandeau.actions, affiche: st.bandeau && st.bandeau.affiche };
      });
      verifier(v3.alt > 0 && v3.iti > 0, "vue 3D : itinéraire et pointillé de l'autre sortie dessinés", v3);
      verifier(v3.affiche && (v3.actions || []).indexOf("alternative") >= 0, "vue 3D : la ligne de l'autre sortie dans le bandeau", v3);
      await capture(page, "b2-vue3d-carrefour-390");
      // Vue d'en haut (Édition) : les deux rubans se voient ensemble pour la capture.
      await page.evaluate(function () { window.KtaVue3D.basculerVue(); window.KtaVue3D.zoomer(2.5); });
      await page.waitForTimeout(1200);
      await capture(page, "b3-vue3d-dessus-390");
      await page.evaluate(function () { return window.KtaVue3D.fermer(); });
      await page.evaluate(function () { window.stopTracking(); });
      await page.waitForTimeout(500);
    }

    await page.click('#kta-guid-bandeau [data-guid-action="alternative"]');
    await page.waitForTimeout(500);
    L = await longueur(page);
    await marcher(46, 60);
    const bascule = await page.evaluate(function () {
      const it = window.getRoads().find(function (r) { return r.type === "itinerary"; });
      const minY = Math.min.apply(null, it.points.map(function (p) { return p.y; }));
      return { nord: Math.round((window.__ia.y - minY) / window.__ia.e), mode: window.ItiGuidage.etat().mode,
        trace: window.ItiAlternative.trace() };
    });
    verifier(L === 170 && bascule.nord === 25 && bascule.mode === "guide" && !bascule.trace,
      "toucher la ligne : l'itinéraire passe par le nord (170 m), le guidage le suit", { L: L, bascule: bascule });

    // Carrefour passé sans choisir : la proposition disparaît.
    await semer(page, { chatiere: true });
    await yAller(page);
    await page.evaluate(function () { const b = document.getElementById("kta-iti-alt-bandeau"); if (b) b.remove(); });
    await marcher(0, 20);
    await attendre(page, function () { return !!window.ItiAlternative.trace(); }, 15000).catch(function () {});
    await marcher(20, 70);
    b = await lireB();
    verifier(!b.bouton && !b.trace, "carrefour passé : proposition et pointillé retirés", b);

    // Sans obstacle : examiné, rien de proposé.
    await semer(page, { chatiere: false });
    await yAller(page);
    await page.evaluate(function () { const b = document.getElementById("kta-iti-alt-bandeau"); if (b) b.remove(); });
    const avant = await lireB();
    await marcher(0, 30);
    await page.waitForTimeout(800);
    await marcher(30, 45);
    b = await lireB();
    verifier(b.examens - avant.examens === 1 && !b.bouton && !b.trace, "sans obstacle : examiné une fois, rien de proposé", { b: b, avant: avant });

    // Urgence : jamais examiné.
    await semer(page, { chatiere: true });
    await yAller(page, true);
    const avantU = await lireB();
    await marcher(0, 45);
    await page.waitForTimeout(800);
    b = await lireB();
    verifier(b.examens === avantU.examens && !b.bouton, "sortie d'urgence : aucune autre sortie examinée", b);

    // Y aller depuis la vue 3D : bandeau et fenêtre au premier plan, au-dessus de la vue.
    await semer(page, { chatiere: true });
    await page.evaluate(async function () {
      await window.ktaChargerVue3D();
      const o = window.__ia;
      await window.KtaVue3D.ouvrir({ depart: { x: o.x + 10 * o.e, y: o.y, cap: 90 }, commandes: "pave" });
    });
    await yAller(page);
    const dessus = function (sel) {
      return page.evaluate(function (sel) {
        const el = document.querySelector(sel);
        if (!el) return false;
        const r = el.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !!h && (h === el || el.contains(h));
      }, sel);
    };
    const v3a = { bandeau: await dessus('#kta-iti-alt-bandeau [data-iti-alt="evitements"]') };
    await capture(page, "a7-vue3d-bandeau-390");
    await page.click('#kta-iti-alt-bandeau [data-iti-alt="evitements"]');
    await attendre(page, function () { return !!document.getElementById("kta-iti-alt-fenetre"); }, 5000).catch(function () {});
    v3a.fenetre = await dessus('#kta-iti-alt-fenetre [data-iti-alt-fen="comparer"]');
    await page.click('#kta-iti-alt-fenetre [data-iti-alt-passage="eviterChatieres"]');
    await page.click('#kta-iti-alt-fenetre [data-iti-alt-fen="comparer"]');
    await attendre(page, function () { return window.ItiAlternative.etat().comparaison; }, 15000).catch(function () {});
    await page.waitForTimeout(1500);
    v3a.ruban = await page.evaluate(function () {
      const st = window.KtaVue3D.etat();
      return (st.rubans && st.rubans.itineraireAlternatif) || 0;
    });
    v3a.choix = await dessus('#kta-iti-alt-bandeau [data-iti-alt="prendre"]');
    await capture(page, "a8-vue3d-comparaison-390");
    verifier(v3a.bandeau && v3a.fenetre && v3a.choix && v3a.ruban > 0,
      "vue 3D : bandeau, fenêtre et choix au premier plan, autre trajet en tirets dans la scène", v3a);
    await page.click('#kta-iti-alt-bandeau [data-iti-alt="garder"]').catch(function () {});
    // Itinéraire changé pendant la vue : « Je suis ici ? » à la fermeture (vue3d.md), répondu Oui.
    await page.evaluate(function () { window.KtaVue3D.fermer(); });
    await page.waitForTimeout(800);
    await page.evaluate(function () { const b = document.getElementById("kta-confirm-oui"); if (b) b.click(); });
    await page.waitForTimeout(500);

    // Captures 1024 px du départ.
    await page.setViewportSize({ width: 1024, height: 768 });
    await semer(page, { chatiere: true });
    await yAller(page);
    await capture(page, "a5-bandeau-1024");
    await comparerAvec(page, ["eviterChatieres"]);
    await capture(page, "a6-comparaison-1024");
    await page.click('#kta-iti-alt-bandeau [data-iti-alt="garder"]').catch(function () {});

    // ── Coût en marche sur un réseau dense (grille de 60 × 60 galeries, 7 080 segments, un carrefour tous les 10 m),
    // processeur ralenti ×4 (téléphone) : aucune longue tâche (> 50 ms) pendant l'examen du carrefour, proposition
    // arrivée. Chromium seul (ralentissement CDP, PerformanceObserver « longtask » absent de WebKit).
    if (moteurCourant === "chromium") {
      console.log("— coût en marche (réseau dense, processeur ×4)");
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(function () {
        const e = window.__ia.e, N = 60, pas = 10 * e, c = window.map.getCenter();
        const x0 = Math.round(c.lng) - 5 * pas, y0 = Math.round(window.PLAN_CONFIG.plan.imageHeight - c.lat) - 30 * pas;
        const roads = [];
        for (let i = 0; i < N; i++) {
          const h = [], v = [];
          for (let j = 0; j < N; j++) { h.push({ x: x0 + j * pas, y: y0 + i * pas }); v.push({ x: x0 + i * pas, y: y0 + j * pas }); }
          roads.push({ uid: "rd_ia_h" + i, type: "principal", level: 0, points: h },
            { uid: "rd_ia_v" + i, type: "principal", level: 0, points: v });
        }
        const yL = y0 + 30 * pas;
        window.__ia = { x: x0, y: yL, e: e, pas: pas };
        window.setRoads(roads);
        window.setEditorPoints([{ uid: "pt_ia_ch", id: "Chatière test", nom: "Chatière test", tags: ["chatiere"],
          x: x0 + 3.5 * pas, y: yL, level: 0 }]);
        if (typeof window.renderRoads === "function") window.renderRoads();
        if (typeof window.renderEditorPoints === "function") window.renderEditorPoints();
        window.__iaPos = { x: x0 - 200 * pas, y: yL };   // hors du trajet : aucun examen avant la mesure
        const o = window.__ia;
        window.itineraireYAller(o.x + 40 * pas, o.y, "Arrivée", { origine: { x: o.x, y: o.y, level: 0 } });
      });
      await attendre(page, function () {
        return (window.getRoads() || []).some(function (r) { return r.type === "itinerary"; });
      }, 120000).catch(function () {});
      await page.evaluate(function () {
        window.__iaPos = { x: window.__ia.x - 200 * window.__ia.pas, y: window.__ia.y };
        const b = document.getElementById("kta-iti-alt-bandeau"); if (b) b.remove();
      });
      await page.waitForTimeout(4000);
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      const cout = await page.evaluate(async function () {
        const longues = [];
        const obs = new PerformanceObserver(function (l) {
          l.getEntries().forEach(function (e) { longues.push(Math.round(e.duration)); });
        });
        obs.observe({ entryTypes: ["longtask"] });
        const o = window.__ia, t0 = performance.now(), avant = window.ItiAlternative.etat().examens;
        window.__iaPos = { x: o.x + 0.5 * o.pas, y: o.y };
        window.ItiGuidage.onPosition(window.__iaPos);
        let prop = null;
        while (!prop && performance.now() - t0 < 60000) {
          await new Promise(function (r) { setTimeout(r, 50); });
          const a = (window.ItiGuidage.etat().actions || []).find(function (x) { return x.id === "alternative"; });
          if (a) prop = a.label;
        }
        const delaiMs = Math.round(performance.now() - t0);
        await new Promise(function (r) { setTimeout(r, 300); });
        obs.disconnect();
        const ia = window.ItiAlternative.etat();
        return { prop: prop, delaiMs: delaiMs, plusLongue: longues.length ? Math.max.apply(null, longues) : 0,
          nbSup50: longues.filter(function (d) { return d > 50; }).length, examens: ia.examens - avant,
          tranches: ia.tranches };
      });
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      console.log("  ℹ️ " + JSON.stringify(cout));
      verifier(!!cout.prop && cout.examens === 1, "réseau dense : autre sortie proposée (" + cout.delaiMs + " ms)", cout);
      verifier(cout.nbSup50 === 0 && cout.tranches && cout.tranches.maxMs < 50,
        "réseau dense, processeur ×4 : aucune longue tâche pendant l'examen (tranche la plus longue " +
        Math.round((cout.tranches && cout.tranches.maxMs) || 0) + " ms)", cout);
    }

    verifier(erreurs.length === 0, "aucune erreur de page ni clé manquante", erreurs.slice(0, 4));
  } finally {
    await page.evaluate(function () {
      const o = window.__iaOrig;
      if (!o) return;
      window.getAllEmbeddedRoads = o.r; window.getAllEmbeddedPoints = o.p;
      window._ktaDataPolygons = o.z; window._ktaDataStructurePolygons = o.s;
    }).catch(function () {});
    await ctx.close();
  }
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
    problemes.forEach(function (p) { console.log("   " + p); });
    process.exit(1);
  }
  console.log("🎉 CHECKUP VERT — évitements de Y aller comparés (deux tracés, Garder / Prendre) et autre sortie proposée au " +
    "carrefour (une fois, si elle évite un obstacle, carte et 3D).");
  process.exit(0);
})();
