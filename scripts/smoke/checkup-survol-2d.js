#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-survol-2d.js — checkup (pas un hook) du survol de l'itinéraire sur la carte (js/itiSurvolCarte.js,
// règle commune js/itiSurvol.js, bandeau js/itiGuidage.js > _renduSurvol, cap js/mapBearing.js > survol)
// =====================================================================
// Dans l'app réelle, sur le plan listé par `data/index.json` (le relevé fictif s'il y est), avec un réseau FICTIF
// posé en mémoire, 2 niveaux : galerie du niveau 0 avec un croisement et un POI danger, virage, tracé jonction vers
// le −1, virage, puits (POI jonction) qui remonte au 0, arrivée ; second itinéraire qui finit au −1.
//   tuile « Survoler l'itinéraire » de la fenêtre Tracker (absente sans itinéraire et en urgence) · marqueur qui
//   avance, carte centrée sur lui, zoom rapproché · commandes dans le bandeau du guidage (une ligne, hors du
//   marqueur, PC et téléphone) · ×1 ×2 ×4 ×8 · ralenti et annonce aux étapes, danger en tête · niveau actif qui suit
//   (0 → −1 → 0) et reste celui de l'arrivée · toucher ou déplacer la carte = pause, Reprendre recentre · molette et
//   pincement = zoom sans pause · rotation seulement en plan orienté · urgence = arrêt et refus · fenêtre
//   par-dessus = pause · itinéraire effacé = arrêt · tracker jamais déplacé, rien de publié · départ depuis le
//   tracker s'il est sur le trajet à son niveau, sinon du début · plan sans échelle : tuile grisée, raison dite.
// Captures : $SV2D_SHOTS (aucune sans lui). Usage : node scripts/smoke/checkup-survol-2d.js
"use strict";

const { chromium } = require("playwright");
const lancerNavigateur = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const fs = require("fs");
const path = require("path");
require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const SHOTS = process.env.SV2D_SHOTS || "";
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};

let okN = 0;
const problemes = [];
function verifier(cond, msg, detail) {
  if (cond) { okN++; console.log("  ✅ " + msg); return; }
  problemes.push(msg);
  console.log("  ❌ " + msg + (detail === undefined ? "" : " — " + JSON.stringify(detail)));
}

async function ouvrirPage(nav, taille) {
  const ctx = await nav.newContext({ viewport: taille, serviceWorkers: "block",
    hasTouch: taille.width < 600, deviceScaleFactor: taille.width < 600 ? 2 : 1 });
  const page = await ctx.newPage();
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* stockage refusé */ } }
  }, LS_PREGATES);
  page.on("console", function (m) {
    const t = m.text();
    if (m.type() === "error" && !/version\.json|ping\.html|live-config|favicon|Licence-pro|404/i.test(t)) {
      problemes.push("console : " + t); console.log("  ❌ console : " + t);
    }
    if (/\[I18n\] Clé manquante/.test(t)) { problemes.push("i18n : " + t); console.log("  ❌ i18n : " + t); }
  });
  page.on("pageerror", function (e) { problemes.push("pageerror : " + e.message); console.log("  ❌ pageerror : " + e.message); });
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await attendre(page, function () {
    return !!window.PlanRegistry && typeof window.chargerPlanDuRegistre === "function" &&
      window.PlanRegistry.getAll().length > 0;
  }, 20000);
  await page.waitForTimeout(1500);
  await page.evaluate(function () {
    const b = document.getElementById("kta-alert-ok"); if (b) b.click();
    const tous = window.PlanRegistry.getAll();
    const p = tous.find(function (x) { return /fictif/i.test(x.name || ""); }) || tous[0];
    window.__pret = false;
    Promise.resolve(window.chargerPlanDuRegistre(p.id)).then(function () { window.__pret = true; });
  });
  await attendre(page, function () { return window.__pret && !!window.map && !!window.PLAN_CONFIG; }, 40000);
  // Splash parti : il couvre la carte, et une fenêtre par-dessus met le survol en pause.
  await attendre(page, function () {
    return !document.getElementById("splashOverlay") && !document.getElementById("kta-rideau-boot");
  }, 30000);
  await page.waitForTimeout(1500);
  // Réseau fictif (m depuis le centre de l'image) et aides (window.__s2).
  await page.evaluate(function () {
    const m = document.getElementById("kta-session-modal");
    if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
    if (window.getTrackingActif()) window.stopTracking();
    const C = window.APP_CONFIG, sc = C.scale;
    const ox = window.PLAN_CONFIG.plan.imageWidth / 2 / sc, oz = window.PLAN_CONFIG.plan.imageHeight / 2 / sc;
    const P = function (x, z, n) {
      const o = { x: (ox + x) * sc, y: (oz + z) * sc };
      if (Number.isInteger(n)) o.level = n;
      return o;
    };
    const vide = function () { return []; };
    window.getAllEmbeddedRoads = window.getAllEmbeddedZones = window.getAllEmbeddedPoints = vide;
    window.getAllEmbeddedStructures = vide;
    window._ktaDataPolygons = []; window._ktaDataStructurePolygons = [];
    C.multiLevel = true; C.availableLevels = [-1, 0]; C.visibleLevels = [-1, 0]; C.activeLevel = 0; C.smartNav = false;
    try { localStorage.removeItem("myktamap_guidage_v1"); } catch (err) { /* réglage « Auto » par défaut */ }
    window.setStructures([]);
    window.setZones([]);
    window.setRoads([
      { uid: "rd_s2_a", type: "principal", level: 0, points: [P(-160, 0), P(40, 0)] },
      { uid: "rd_s2_b", type: "secondaire", level: 0, points: [P(-20, 0), P(-20, -30)] },
      { uid: "rd_s2_c", type: "secondaire", level: 0, points: [P(20, 0), P(20, 30)] },
      { uid: "rd_s2_j", type: "jonction", level: 0, fromLevel: 0, toLevel: -1, points: [P(20, 30), P(20, 42)] },
      { uid: "rd_s2_d", type: "principal", level: -1, points: [P(20, 42), P(20, 60)] },
      { uid: "rd_s2_f", type: "principal", level: -1, points: [P(-30, 60), P(50, 60)] },
      { uid: "rd_s2_e", type: "principal", level: 0, points: [P(50, 60), P(50, 100)] }
    ]);
    const acc = P(50, 60), haut = P(50, 66);
    window.setEditorPoints([
      Object.assign({ id: "pt_s2_danger", uid: "pt_s2_danger", nom: "Éboulis fictif", level: 0, tags: ["danger"] },
        P(0, 1.2)),
      Object.assign({ id: "pt_s2_puits", uid: "pt_s2_puits", nom: "Puits fictif", level: -1, niveaux: [-1, 0],
        tags: ["jpe"], accroches: [{ level: -1, x: acc.x, y: acc.y }, { level: 0, x: haut.x, y: haut.y }] }, P(50, 60))
    ]);
    window.ktaSetActiveLevel(0);
    const S = window.__s2 = { P: P, sc: sc, ox: ox, oz: oz };
    S.pause = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
    S.rel = function (q) { return q ? [+(q.x / sc - ox).toFixed(2), +(q.y / sc - oz).toFixed(2)] : null; };
    S.iti = function () {
      return (window.getRoads() || []).find(function (x) { return x && x.type === "itinerary"; }) || null;
    };
    S.effacer = function () {
      window.setRoads(window.getRoads().filter(function (r) { return r.type !== "itinerary"; }));
    };
    S.activer = async function (fin) {
      S.effacer();
      const wps = [Object.assign({ source: "search", label: "Départ fictif" }, P(-150, 0, 0)),
        Object.assign({ source: "search", label: "Arrivée fictive" }, fin || P(50, 95, 0))];
      const res = await window.Pathfinder.computeRoute(wps, {});
      window.itineraireActiverRoad({ type: "itinerary", points: res.path, waypoints: wps,
        raccords: res.raccords || [], carrefours: res.carrefours || [] });
      return res.path.length;
    };
    S.tracker = function () {
      const X = window.KtaExtensions;
      // Position publiable sans son horodatage (il change à chaque lecture).
      const pub = X && typeof X.positionTracker === "function" ? X.positionTracker() : null;
      if (pub) delete pub.ts;
      return JSON.stringify({ p: window.getTrackingPosition(), e: window.getTrackingPositionEtat(),
        n: window.getTrackerLevel(), actif: window.getTrackingActif(),
        pub: pub });
    };
    // Tuile de la fenêtre Tracker : présente ? (fenêtre ouverte puis refermée)
    S.tuile = function () {
      window.ouvrirMenuTracker();
      const nom = window.I18n.t("ui.subaction.survol");
      const t = Array.prototype.filter.call(document.querySelectorAll(".kta-tracker-modal-tile"), function (x) {
        return x.querySelector(".kta-tracker-modal-tile-label").textContent.indexOf(nom) === 0;
      })[0];
      const r = { vue: !!t, active: !!t && t.classList.contains("kta-actif"), carte: !!t && t.dataset.carte === "1",
        icone: !!t && !!t.querySelector("svg"), grisee: !!t && t.classList.contains("kta-inactif"),
        aria: t ? t.getAttribute("aria-disabled") : null,
        aide: t && t.querySelector(".kta-tracker-modal-tile-aide")
          ? t.querySelector(".kta-tracker-modal-tile-aide").textContent : "" };
      const x = document.querySelector(".kta-tracker-modal-close"); if (x) x.click();
      return r;
    };
    S.bandeau = function () {
      const b = document.getElementById("kta-guid-bandeau");
      if (!b || b.style.display === "none") return { vu: false };
      const r = b.getBoundingClientRect(), z = b.querySelector(".kta-guid-actions");
      const btn = Array.prototype.map.call(z.querySelectorAll("[data-guid-survol]"), function (x) {
        const q = x.getBoundingClientRect();
        return { id: x.getAttribute("data-guid-survol"), presse: x.getAttribute("aria-pressed"), l: Math.round(q.width),
          h: Math.round(q.height), haut: Math.round(q.top), nom: x.getAttribute("aria-label"),
          dedans: q.left >= r.left - 0.5 && q.right <= r.right + 0.5 };
      });
      const mq = document.querySelector(".kta-survol-marqueur");
      const m = mq ? mq.getBoundingClientRect() : null;
      return { vu: true, haut: Math.round(r.top), bas: Math.round(r.bottom), gauche: Math.round(r.left),
        droite: Math.round(r.right), largeur: window.innerWidth,
        principal: b.querySelector(".kta-guid-principal").textContent,
        sous: b.querySelector(".kta-guid-sous").textContent, danger: b.classList.contains("kta-guid-danger"),
        croix: b.querySelector(".kta-guid-fermer").style.display !== "none", boutons: btn,
        marqueur: m ? { haut: Math.round(m.top), x: Math.round(m.left + m.width / 2),
          y: Math.round(m.top + m.height / 2) } : null };
    };
    S.clic = function (id) { document.querySelector('[data-guid-survol="' + id + '"]').click(); };
  });
  return page;
}

async function capture(page, nom) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, nom + ".png") });
}

async function sectionPc(nav) {
  console.log("§ PC 1200×800 — survol de l'itinéraire sur la carte (réseau fictif à 2 niveaux)");
  const page = await ouvrirPage(nav, { width: 1200, height: 800 });
  const etat = function () { return page.evaluate(function () { return window.ItiSurvolCarte.etat(); }); };

  // 1. Tuile de la fenêtre Tracker
  const A = await page.evaluate(async function () {
    const S = window.__s2, K = window.ItiSurvolCarte;
    const sans = { tuile: S.tuile(), dispo: K.etat().dispo, raison: K.etat().raison, lance: K.lancer() };
    const n = await S.activer();
    await S.pause(400);
    return { sans: sans, points: n, avec: { tuile: S.tuile(), dispo: K.etat().dispo }, zoom0: window.map.getZoom(),
      tracker: S.tracker(), bandeau: S.bandeau() };
  });
  verifier(A.sans.tuile.vue && A.sans.tuile.grisee && A.sans.tuile.aria === "true" && !A.sans.dispo &&
    A.sans.raison === "survol2d.sansItineraire" && A.sans.lance === false,
    "sans itinéraire : tuile « Survoler l'itinéraire » montrée grisée (raison dite), lancement refusé", A.sans);
  // Pas de `data-carte` : ouverte depuis la vue 3D, la tuile ne la ferme pas (elle y lance le survol de la vue).
  verifier(A.avec.tuile.vue && A.avec.dispo && !A.avec.tuile.active && !A.avec.tuile.carte && A.avec.tuile.icone,
    "itinéraire calculé : la tuile paraît dans la fenêtre Tracker (icône, ne ferme pas une vue 3D ouverte)", A.avec);
  verifier(!A.bandeau.vu, "avant le survol, sans suivi ni position confirmée : aucun bandeau", A.bandeau);

  // 2. Lancement au vrai clic sur la tuile
  await page.evaluate(function () { window.ouvrirMenuTracker(); });
  await page.getByText(await page.evaluate(function () { return window.I18n.t("ui.subaction.survol"); }),
    { exact: true }).click();
  await page.waitForTimeout(500);
  const dep = await page.evaluate(function () {
    const S = window.__s2, K = window.ItiSurvolCarte;
    return { etat: K.etat(), bandeau: S.bandeau(), rel: S.rel(K.etat().pos), niveau: window.APP_CONFIG.activeLevel,
      tuile: S.tuile(), modale: !!document.querySelector(".kta-tracker-modal-overlay"),
      angle: window.MapBearing.getBearing(), guidage: window.ItiGuidage.etat().survol };
  });
  verifier(dep.etat.actif && !dep.etat.pause && dep.etat.sM < 4 && dep.rel[0] < -145 && Math.abs(dep.rel[1]) < 0.1,
    "clic sur la tuile : survol lancé du départ de l'itinéraire, marqueur sur le trajet", dep);
  verifier(dep.etat.zoom > A.zoom0 && dep.etat.ecartCentrePx <= 3 && !!dep.bandeau.marqueur,
    "zoom rapproché au départ (" + A.zoom0 + " → " + dep.etat.zoom + "), carte centrée sur le marqueur", dep.etat);
  const ids = dep.bandeau.vu ? dep.bandeau.boutons.map(function (b) { return b.id + (b.presse === "true" ? "*" : ""); }) : [];
  verifier(dep.bandeau.vu && ids.join() === "pause,x1*,x2,x4,x8,arret" && !dep.bandeau.croix && dep.guidage === true,
    "bandeau du guidage montré sans suivi, avec les commandes pause · ×1 ×2 ×4 ×8 · ■, sans croix", ids);
  const ligne = dep.bandeau.vu && dep.bandeau.boutons.every(function (b) {
    return b.haut === dep.bandeau.boutons[0].haut && b.h >= 44 && b.l >= 36 && b.dedans && !!b.nom;
  });
  verifier(ligne && dep.bandeau.bas < dep.bandeau.marqueur.haut,
    "commandes sur une ligne, dans le bandeau, nommées, au-dessus du marqueur (bandeau jusqu'à " + dep.bandeau.bas +
    " px, marqueur à " + (dep.bandeau.marqueur && dep.bandeau.marqueur.haut) + " px)", dep.bandeau);
  verifier(dep.tuile.vue && dep.tuile.active, "pendant le survol : tuile montrée active (elle l'arrête)", dep.tuile);
  await capture(page, "pc-1-depart");

  // 3. Vitesses mesurées loin des étapes (entre le départ et le croisement), par vrais clics
  const vit = {};
  for (const f of [1, 2, 4, 8]) {
    await page.evaluate(function (id) { window.ItiSurvolCarte.pause(true); window.__s2.clic(id); }, "x" + f);
    vit[f] = await page.evaluate(async function () {
      const S = window.__s2, K = window.ItiSurvolCarte;
      // Retour au début : nouveau survol, la vitesse choisie est gardée.
      K.arreter(); K.lancer();
      await S.pause(900);
      const a = K.etat().sM, t = performance.now();
      await S.pause(1000);
      const b = K.etat();
      return { v: +((b.sM - a) / ((performance.now() - t) / 1000)).toFixed(2), fois: b.fois,
        presse: S.bandeau().boutons.filter(function (x) { return x.presse === "true"; }).map(function (x) { return x.id; }).join() };
    });
  }
  console.log("  📏 vitesses mesurées : ×1 " + vit[1].v + " · ×2 " + vit[2].v + " · ×4 " + vit[4].v + " · ×8 " + vit[8].v + " m/s");
  verifier(Math.abs(vit[1].v - 3) < 0.4 && Math.abs(vit[2].v - 6) < 0.7 && Math.abs(vit[4].v - 12) < 1.3 &&
    Math.abs(vit[8].v - 24) < 2.5, "vitesses ×1 ×2 ×4 ×8 = 3 / 6 / 12 / 24 m/s (celles de la vue 3D)", vit);
  verifier([1, 2, 4, 8].every(function (f) { return vit[f].presse === "x" + f && vit[f].fois === f; }),
    "vitesse en cours marquée sur son bouton, gardée d'un survol à l'autre", vit);

  // 4. Survol complet en ×8, relevé image par image
  const R = await page.evaluate(async function () {
    const S = window.__s2, K = window.ItiSurvolCarte, X = window.KtaExtensions;
    K.arreter();
    const avant = S.tracker();
    S.pub = 0;
    const origine = X.positionVue3D;
    X.positionVue3D = function () { S.pub++; return true; };
    K.lancer();
    const r = { images: 0, recul: 0, ecartMax: 0, niveaux: [], textes: [], trackerChange: 0, angleMax: 0, tourne: 0,
      vues: {} };
    let sPrec = -1, texte = "", t0 = performance.now();
    while (K.etat().actif && performance.now() - t0 < 120000) {
      await new Promise(function (ok) { requestAnimationFrame(ok); });
      const e = K.etat();
      if (!e.actif) break;
      r.images++;
      if (e.sM < sPrec - 1e-6) r.recul++;
      sPrec = e.sM;
      r.ecartMax = Math.max(r.ecartMax, e.ecartCentrePx);
      const n = window.APP_CONFIG.activeLevel;
      if (r.niveaux[r.niveaux.length - 1] !== n) r.niveaux.push(n);
      if (S.tracker() !== avant) r.trackerChange++;
      if (e.tourne) r.tourne++;
      r.angleMax = Math.max(r.angleMax, Math.abs(window.MapBearing.getBearing()));
      const b = document.getElementById("kta-guid-bandeau");
      const p = b.querySelector(".kta-guid-principal").textContent;
      if (p !== texte) {
        texte = p;
        r.textes.push({ sM: e.sM, principal: p, sous: b.querySelector(".kta-guid-sous").textContent,
          danger: b.classList.contains("kta-guid-danger"), etape: e.etape, v: e.vitesse });
      }
      if (e.etape) {
        const k = e.etape;
        r.vues[k] = r.vues[k] || { t: 0, vMax: 0, dernier: performance.now() };
        r.vues[k].vMax = Math.max(r.vues[k].vMax, e.vitesse);
      }
    }
    await S.pause(300);
    X.positionVue3D = origine;
    const pile = document.querySelector(".kta-toast-stack, #kta-toast-stack, .kta-toasts");
    r.fin = K.etat().fin; r.apres = S.tracker() === avant; r.pub = S.pub;
    r.marqueur = !!document.querySelector(".kta-survol-marqueur"); r.bandeau = S.bandeau().vu;
    r.niveauFin = window.APP_CONFIG.activeLevel; r.angleFin = window.MapBearing.getBearing();
    r.toast = document.body.textContent.indexOf(window.I18n.t("survol2d.fin")) >= 0;
    r.pile = !!pile; r.dangerTexte = window.I18n.t("vue3d.survol.danger", { nom: "Éboulis fictif" });
    r.tuile = S.tuile();
    return r;
  });
  const fin = R.fin || {};
  console.log("  📏 survol complet ×8 : " + fin.totalM + " m en " + ((fin.ms || 0) / 1000).toFixed(1) + " s, " + R.images +
    " images, étapes : " + (fin.etapes || []).map(function (e) { return e.type + "@" + e.sM; }).join(" "));
  verifier(fin.raison === "fin" && fin.sM === fin.totalM && fin.totalM > 250 && R.recul === 0,
    "survol joué de bout en bout (" + fin.sM + " / " + fin.totalM + " m), abscisse jamais en recul", fin);
  verifier(R.ecartMax <= 6, "la carte suit le marqueur (écart au centre ≤ " + R.ecartMax + " px sur " + R.images + " images)", R.ecartMax);
  verifier(R.niveaux.join() === "0,-1,0" && (fin.niveaux || []).join() === "-1,0",
    "niveau actif suivi : 0 → −1 (tracé jonction) → 0 (puits)", { vus: R.niveaux, poses: fin.niveaux });
  const types = (fin.etapes || []).map(function (e) { return e.type; });
  verifier(types.indexOf("danger") >= 0 && types.indexOf("virage") >= 0 && types.filter(function (t) { return t === "niveau"; }).length >= 2 &&
    types[types.length - 1] === "arrivee" && (fin.etapes || []).every(function (e) { return e.vue && e.vMax <= 3.001; }),
    "étapes toutes vues, vitesse tenue à 3 m/s au plus dans leur fenêtre en ×8", fin.etapes);
  const tDanger = R.textes.filter(function (t) { return t.danger; })[0];
  verifier(!!tDanger && tDanger.principal === R.dangerTexte && tDanger.sous.length > 0 && tDanger.v <= 3.001,
    "près du POI danger : « " + R.dangerTexte + " » en tête du bandeau, la consigne dessous, au ralenti", tDanger);
  const tNiveau = R.textes.filter(function (t) { return /-1/.test(t.principal) && !t.danger; })[0];
  verifier(R.textes.length >= 5 && !!tNiveau,
    "consignes du guidage lues au bandeau pendant le survol (" + R.textes.length + " textes, changement de niveau annoncé)",
    R.textes.map(function (t) { return t.principal; }));
  verifier(!R.marqueur && !R.bandeau && R.toast && R.tuile.vue && !R.tuile.active,
    "arrivée : marqueur retiré, bandeau rendu au guidage (caché sans suivi), toast de fin, tuile prête", R);
  verifier(R.trackerChange === 0 && R.apres && R.pub === 0,
    "tracker jamais déplacé (position, état, niveau, position publiable inchangés sur " + R.images +
    " images), aucune place remise à l'équipe", { change: R.trackerChange, pub: R.pub });
  verifier(R.tourne === 0 && R.angleMax === 0 && R.angleFin === 0,
    "plan orienté éteint : la carte ne tourne pas (nord en haut tout le survol)", { tourne: R.tourne, angle: R.angleMax });

  // 5. Niveau d'arrivée gardé : itinéraire qui finit au −1
  const N = await page.evaluate(async function () {
    const S = window.__s2, K = window.ItiSurvolCarte;
    await S.activer(S.P(-20, 60, -1));
    await S.pause(300);
    window.ktaSetActiveLevel(0);
    K.lancer(); K.vitesse(8);
    const t0 = performance.now();
    while (K.etat().actif && performance.now() - t0 < 60000) await S.pause(100);
    await S.pause(300);
    const r = { fin: K.etat().fin, niveau: window.APP_CONFIG.activeLevel };
    await S.activer();
    window.ktaSetActiveLevel(0);
    await S.pause(300);
    return r;
  });
  verifier(N.fin && N.fin.raison === "fin" && N.niveau === -1,
    "itinéraire qui finit au −1 : le niveau actif reste −1 après l'arrivée", N);

  // 6. Toucher la carte = pause ; Reprendre recentre et repart
  await page.evaluate(function () { const K = window.ItiSurvolCarte; K.vitesse(1); K.lancer(); K.vitesse(1); });
  await page.waitForTimeout(700);
  await page.mouse.click(300, 600);
  await page.waitForTimeout(300);
  const t1 = await page.evaluate(async function () {
    const S = window.__s2, K = window.ItiSurvolCarte, a = K.etat();
    await S.pause(600);
    const b = K.etat();
    return { actif: b.actif, pause: b.pause, raison: b.raisonPause, fige: b.sM === a.sM, sM: b.sM,
      bouton: S.bandeau().boutons[0], reprendre: window.I18n.t("survol2d.reprendre"), marqueur: !!S.bandeau().marqueur };
  });
  verifier(t1.actif && t1.pause && t1.raison === "toucher" && t1.fige && t1.marqueur && t1.bouton.nom === t1.reprendre,
    "toucher la carte : PAUSE (pas arrêt), abscisse figée à " + t1.sM + " m, marqueur gardé, bouton « Reprendre »", t1);
  // Déplacer la carte pendant la pause, puis Reprendre.
  await page.mouse.move(600, 500);
  await page.mouse.down();
  await page.mouse.move(420, 380, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  const loin = await etat();
  await page.click('[data-guid-survol="pause"]');
  await page.waitForTimeout(700);
  const re = await page.evaluate(async function () {
    const S = window.__s2, K = window.ItiSurvolCarte, a = K.etat();
    await S.pause(600);
    const b = K.etat();
    return { pause: b.pause, ecart: a.ecartCentrePx, dM: +(b.sM - a.sM).toFixed(2), pauseNom: S.bandeau().boutons[0].nom,
      attendu: window.I18n.t("survol2d.pause") };
  });
  verifier(loin.pause && loin.ecartCentrePx > 100 && !re.pause && re.ecart <= 3 && re.dM > 1 && re.pauseNom === re.attendu,
    "carte déplacée pendant la pause (marqueur à " + loin.ecartCentrePx + " px du centre), « Reprendre » : carte recentrée (" +
    re.ecart + " px), le survol repart (" + re.dM + " m en 0,6 s)", { loin: loin.ecartCentrePx, re: re });
  // Déplacer la carte en plein survol : pause dès le glisser.
  await page.mouse.move(600, 500);
  await page.mouse.down();
  await page.mouse.move(520, 440, { steps: 4 });
  const gl = await etat();
  await page.mouse.up();
  await page.waitForTimeout(200);
  verifier(gl.actif && gl.pause && gl.raisonPause === "toucher",
    "déplacer la carte en plein survol : pause dès le glisser", { pause: gl.pause, raison: gl.raisonPause });
  await page.click('[data-guid-survol="pause"]');
  await page.waitForTimeout(300);

  // 7. Zoom à la molette et pincement : le survol continue
  const z0 = await etat();
  await page.mouse.move(700, 500);
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(1200);
  const z1 = await etat();
  verifier(z1.actif && !z1.pause && z1.zoom < z0.zoom && z1.sM > z0.sM + 1 && z1.ecartCentrePx <= 6,
    "molette : zoom changé (" + z0.zoom + " → " + z1.zoom + "), le survol continue, la carte reste sur le marqueur", z1);
  const pi = await page.evaluate(async function () {
    const S = window.__s2, K = window.ItiSurvolCarte, c = window.map.getContainer(), r = c.getBoundingClientRect();
    const ev = function (type, id, x, y) {
      c.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", isPrimary: id === 11, bubbles: true,
        cancelable: true, clientX: r.left + x, clientY: r.top + y }));
    };
    ev("pointerdown", 11, 300, 500); ev("pointerdown", 12, 500, 500);
    ev("pointermove", 11, 250, 500); ev("pointermove", 12, 560, 500);
    await S.pause(200);
    ev("pointerup", 11, 250, 500); ev("pointerup", 12, 560, 500);
    await S.pause(300);
    const e = K.etat();
    return { actif: e.actif, pause: e.pause };
  });
  verifier(pi.actif && !pi.pause, "deux doigts (pincer) : pas de pause", pi);
  await capture(page, "pc-2-survol");

  // 8. Fenêtre par-dessus = pause ; ■ = arrêt ; itinéraire effacé = arrêt
  const F = await page.evaluate(async function () {
    const S = window.__s2, K = window.ItiSurvolCarte, r = {};
    const voile = document.createElement("div");
    voile.style.cssText = "position:fixed;inset:0;z-index:100001";
    document.documentElement.appendChild(voile);
    await S.pause(700);
    r.fenetre = { actif: K.etat().actif, pause: K.etat().pause, raison: K.etat().raisonPause };
    voile.remove();
    S.clic("pause");
    await S.pause(300);
    r.reprise = !K.etat().pause;
    S.clic("arret");
    await S.pause(200);
    r.arret = { actif: K.etat().actif, fin: K.etat().fin.raison, marqueur: !!document.querySelector(".kta-survol-marqueur"),
      bandeau: S.bandeau().vu };
    K.lancer();
    await S.pause(300);
    S.effacer();
    await S.pause(400);
    r.efface = { actif: K.etat().actif, fin: K.etat().fin.raison, tuile: S.tuile().vue };
    await S.activer();
    await S.pause(300);
    // Tuile touchée en plein survol : elle l'arrête.
    K.lancer();
    await S.pause(200);
    return r;
  });
  verifier(F.fenetre.actif && F.fenetre.pause && F.fenetre.raison === "fenetre" && F.reprise,
    "autre fenêtre par-dessus la carte : pause, reprise au bouton", F.fenetre);
  verifier(!F.arret.actif && F.arret.fin === "bouton" && !F.arret.marqueur && !F.arret.bandeau,
    "■ : survol arrêté, marqueur retiré, bandeau rendu", F.arret);
  verifier(!F.efface.actif && F.efface.fin === "itineraire" && F.efface.tuile,
    "itinéraire effacé : survol arrêté, tuile restée (grisée)", F.efface);
  await page.evaluate(function () { window.ouvrirMenuTracker(); });
  await page.getByText(await page.evaluate(function () { return window.I18n.t("ui.subaction.survol"); }),
    { exact: true }).click();
  await page.waitForTimeout(300);
  const tu = await etat();
  verifier(!tu.actif && tu.fin.raison === "api", "tuile touchée en plein survol : elle l'arrête", tu.fin);

  // 9. Plan orienté : la carte tourne avec le trajet, et seulement là
  const B = await page.evaluate(async function () {
    const S = window.__s2, K = window.ItiSurvolCarte, M = window.MapBearing, r = {};
    const norm = function (d) { return ((d + 180) % 360 + 360) % 360 - 180; };
    r.avant = { choisi: M.isEnabled(), angle: M.getBearing(), suivi: window.getTrackingActif() };
    M.setEnabled(true);
    await S.pause(200);
    r.sansSurvol = M.getBearing();
    K.vitesse(4); K.lancer(); K.vitesse(4);
    await S.pause(2500);
    const e = K.etat();
    r.droit = { tourne: e.tourne, cap: e.cap, angle: M.getBearing(), ecart: Math.abs(norm(M.getBearing() + e.cap)),
      source: M.getSource(), ecartCentre: e.ecartCentrePx };
    // Jusqu'après le premier virage (le trajet tourne de l'est vers le sud).
    const t0 = performance.now();
    while (K.etat().actif && K.etat().sM < 185 && performance.now() - t0 < 40000) await S.pause(100);
    await S.pause(2500);
    const f = K.etat();
    r.virage = { cap: f.cap, angle: M.getBearing(), ecart: Math.abs(norm(M.getBearing() + f.cap)), sM: f.sM,
      ecartCentre: f.ecartCentrePx };
    K.arreter();
    await S.pause(300);
    r.apres = { angle: M.getBearing(), source: M.getSource() };
    M.setEnabled(false);
    return r;
  });
  verifier(B.sansSurvol === 0 && B.droit.tourne && B.droit.source === "cap" && B.droit.ecart < 3 && Math.abs(B.droit.cap - 90) < 1,
    "plan orienté choisi : la carte tourne pour mettre le trajet vers le haut (cap " + B.droit.cap + "°, vue à " +
    (B.droit.angle || 0).toFixed(1) + "°), sans suivi", B.droit);
  verifier(Math.abs(B.virage.cap - 180) < 1 && B.virage.ecart < 3 && B.virage.ecartCentre <= 6,
    "après le virage : la vue a tourné avec le trajet (cap " + B.virage.cap + "°), marqueur toujours au centre", B.virage);
  verifier(B.apres.angle === 0 && B.apres.source === null, "arrêt du survol sans suivi : la carte revient droite", B.apres);

  // 10. Urgence et Secours : arrêt par l'état, refus tant qu'il dure
  const U = await page.evaluate(async function () {
    const S = window.__s2, K = window.ItiSurvolCarte, r = {};
    const essai = async function (cle, ouvrir, fermer) {
      const o = { lance: K.lancer() };
      await S.pause(300);
      try { await ouvrir(); } catch (err) { o.erreur = String(err && err.message); }
      await S.pause(800);
      const s = K.etat();
      o.actif = s.actif; o.fin = s.fin && s.fin.raison; o.etat = s.urgence; o.dispo = s.dispo;
      o.refuse = K.lancer() === false;
      o.marqueur = !!document.querySelector(".kta-survol-marqueur");
      try { await fermer(); } catch (err) { o.erreurFin = String(err && err.message); }
      await S.pause(500);
      o.rendu = K.etat().dispo;
      r[cle] = o;
    };
    await essai("secours", function () { window.SecoursMode.ouvrir(); }, function () { window.SecoursMode.fermer(); });
    await essai("alerte", function () {
      const a = document.createElement("div");
      a.id = "s2-alerte-fictive";
      a.className = "kta-alert-level-emergency";
      document.documentElement.appendChild(a);
    }, function () { document.getElementById("s2-alerte-fictive").remove(); });
    await essai("xl", function () { window.EmergencyMode.activer(); }, function () { window.EmergencyMode.desactiver(); });
    const o = { lance: K.lancer() };
    await S.pause(300);
    window.setRoads(window.getRoads().map(function (x) {
      return x.type === "itinerary" ? Object.assign({}, x, { urgence: true }) : x;
    }));
    await S.pause(700);
    o.actif = K.etat().actif; o.fin = K.etat().fin.raison; o.dispo = K.etat().dispo; o.tuile = S.tuile().vue;
    r.itineraire = o;
    S.effacer();
    return r;
  });
  ["secours", "alerte", "xl"].forEach(function (k) {
    const o = U[k];
    verifier(o.lance && !o.actif && o.fin === "urgence" && o.etat === k && o.refuse && !o.dispo && !o.marqueur && o.rendu,
      "urgence (" + k + ") : survol coupé, marqueur retiré, lancement refusé tant qu'elle dure, rendu ensuite", o);
  });
  verifier(U.itineraire.lance && !U.itineraire.actif && U.itineraire.fin === "urgence" && !U.itineraire.dispo && !U.itineraire.tuile,
    "itinéraire devenu guidage d'urgence : survol coupé, tuile retirée", U.itineraire);

  // 11. Départ comme en vue 3D : depuis le tracker s'il est sur le trajet à son niveau, sinon du début
  const D = await page.evaluate(async function () {
    const S = window.__s2, K = window.ItiSurvolCarte, r = {};
    const essai = async function (cle, x, z, n) {
      S.effacer();
      const q = S.P(x, z);
      window.recalerTrackerSurPoint(q.x, q.y, n);
      await S.pause(400);
      await S.activer();
      await S.pause(400);
      window.ktaSetActiveLevel(0);
      const avant = S.tracker(), o = { confirmee: window.getTrackingPositionEtat().confirmee, lance: K.lancer() };
      await S.pause(600);
      const e = K.etat();
      o.departM = e.departM; o.sM = e.sM; o.rel = S.rel(e.pos); o.intact = S.tracker() === avant;
      o.trackerRel = S.rel(window.getTrackingPosition()); o.niveauTracker = window.getTrackerLevel();
      K.arreter();
      r[cle] = o;
    };
    await essai("sur", -100, 0, 0);
    await essai("hors", -100, 20, 0);
    await essai("autreNiveau", -100, 0, -1);
    return r;
  });
  verifier(D.sur.confirmee && D.sur.lance && Math.abs(D.sur.departM - 50) < 0.5 && D.sur.sM >= 50 && D.sur.rel[0] >= -100.5 &&
    D.sur.intact, "tracker posé sur le trajet à son niveau : le survol part de lui (" + D.sur.departM +
    " m du début), tracker intact", D.sur);
  verifier(D.hors.confirmee && D.hors.lance && D.hors.departM === 0 && D.hors.intact,
    "tracker à 20 m du trajet : le survol part du début de l'itinéraire", D.hors);
  verifier(D.autreNiveau.lance && D.autreNiveau.departM === 0 && D.autreNiveau.niveauTracker === -1 && D.autreNiveau.intact,
    "tracker à l'aplomb du trajet mais à un autre niveau : départ du début", D.autreNiveau);

  // 12. Plan sans échelle : tuile montrée, grisée, raison dite ; lancement refusé
  const E = await page.evaluate(async function () {
    const S = window.__s2, K = window.ItiSurvolCarte, C = window.APP_CONFIG, sc = C.scale, r = {};
    C.scale = 0;
    r.tuile = S.tuile(); r.etat = { dispo: K.etat().dispo, proposee: K.etat().proposee, raison: K.etat().raison };
    r.lance = K.lancer();
    await S.pause(300);
    r.attendu = window.I18n.t("survol2d.sansEchelle");
    r.toast = document.body.textContent.split(r.attendu).length - 1;
    r.marqueur = !!document.querySelector(".kta-survol-marqueur");
    C.scale = sc;
    r.rendue = S.tuile();
    return r;
  });
  verifier(E.tuile.vue && E.tuile.grisee && E.tuile.aria === "true" && E.tuile.aide === E.attendu && !E.tuile.active &&
    E.etat.proposee && !E.etat.dispo && E.etat.raison === "survol2d.sansEchelle",
    "plan sans échelle : tuile montrée, grisée (aria-disabled), la raison sous son nom", E);
  verifier(E.lance === false && !E.marqueur && E.toast >= 1, "plan sans échelle : lancement refusé, raison en toast", E);
  verifier(E.rendue.vue && !E.rendue.grisee && E.rendue.aria === null && E.rendue.aide === "",
    "échelle revenue : tuile normale", E.rendue);
  await page.context().close();
}

async function sectionTelephone(nav) {
  console.log("§ téléphone 390×844 — place des commandes");
  const page = await ouvrirPage(nav, { width: 390, height: 844 });
  const T = await page.evaluate(async function () {
    const S = window.__s2, K = window.ItiSurvolCarte;
    await S.activer();
    await S.pause(300);
    K.lancer();
    await S.pause(1500);
    const r = { etat: K.etat(), bandeau: S.bandeau() };
    // Colonnes de boutons de la carte : le bandeau passe entre elles.
    const c = window.map.getContainer().getBoundingClientRect();
    r.carte = { haut: Math.round(c.top), bas: Math.round(c.bottom) };
    return r;
  });
  const b = T.bandeau;
  const ligne = b.vu && b.boutons.length === 6 && b.boutons.every(function (x) {
    return x.haut === b.boutons[0].haut && x.h >= 44 && x.l >= 36 && x.dedans;
  });
  verifier(T.etat.actif && ligne && b.gauche >= 54 && b.droite <= b.largeur - 54,
    "téléphone : 6 commandes sur une ligne (" + (b.boutons || []).map(function (x) { return x.l + "×" + x.h; }).join(" ") +
    "), bandeau entre les colonnes de boutons", b);
  verifier(b.vu && !!b.marqueur && b.bas < b.marqueur.haut && T.etat.ecartCentrePx <= 6,
    "téléphone : bandeau (jusqu'à " + b.bas + " px) au-dessus du marqueur (" + (b.marqueur && b.marqueur.haut) +
    " px), carte centrée sur lui", { bas: b.bas, marqueur: b.marqueur });
  await capture(page, "tel-1-survol");
  // Toucher réel (écran tactile) : pause.
  await page.touchscreen.tap(195, 700);
  await page.waitForTimeout(400);
  const t = await page.evaluate(function () { const e = window.ItiSurvolCarte.etat(); return { pause: e.pause, raison: e.raisonPause, actif: e.actif }; });
  verifier(t.actif && t.pause && t.raison === "toucher", "téléphone : toucher la carte au doigt = pause", t);
  await capture(page, "tel-2-pause");
  await page.evaluate(function () { window.ItiSurvolCarte.arreter(); window.__s2.effacer(); });
  await page.context().close();
}

(async function main() {
  const nav = await lancerNavigateur(chromium);
  try {
    await sectionPc(nav);
    await sectionTelephone(nav);
  } catch (e) {
    problemes.push("exception : " + (e && e.stack || e));
    console.log("  ❌ exception : " + (e && e.stack || e));
  }
  await nav.close();
  console.log("");
  console.log(okN + " vérification(s) passée(s), " + problemes.length + " problème(s)");
  if (problemes.length) { console.log("❌ CHECKUP ROUGE — survol de l'itinéraire sur la carte"); process.exit(1); }
  console.log("🎉 CHECKUP VERT — survol de l'itinéraire sur la carte");
  process.exit(0);
})();
