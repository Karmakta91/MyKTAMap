#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-iti-passages.js — checkup (Playwright) : passages bas, chatières et eau dans l'itinéraire
// =====================================================================
// Objets FICTIFS posés au centre de la vue (relevé fictif, ou le plan synthétique d'une copie sans data/test) ; les
// calques du plan sont masqués le temps du test (réseau maîtrisé), puis rendus. Vue de 390 px (téléphone).
// Vérifie : fiche d'un POI chatière (champ « Hauteur libre », saisie illisible refusée, valeur relue, ligne de la fiche,
// champ retiré quand le POI change de type) ; fiche d'une eau (crans appliqués au toucher, rendu plus sombre, retour à
// « Inconnue ») ; options de l'itinéraire (trois cases décochées par défaut, retenues) ; « Y aller » qui contourne la
// chatière quand un détour existe, la traverse sinon et le dit (toast, fenêtre Itinéraire, feuille de route) ; eau
// (tout cran, renseigné ou non) et passage bas avec leur case. Chromium puis WebKit (KTA_MOTEURS).
// 🩸 check-iti-passages.js teste la règle dans un `vm` ; seul ce parcours voit les vrais registres, fiches et textes.
// Usage : node scripts/smoke/checkup-iti-passages.js (SMOKE_PORT pour une autre copie ; IP_SHOTS=<dossier> garde les
// captures) · code : pathfinder.js > _coutPassagesSegment · doc : docs/architecture/multilevel-pathfinding.md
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
const SORTIE = process.env.IP_SHOTS || "";

const problemes = [];
let moteurCourant = "";
function pb(msg) { problemes.push("[" + moteurCourant + "] " + msg); console.log("  ❌ " + msg); }
function ok(msg) { console.log("  ✅ " + msg); }
function verifier(c, msg, detail) { if (c) ok(msg); else pb(msg + (detail !== undefined ? " " + JSON.stringify(detail) : "")); }
async function capture(page, nom) {
  if (!SORTIE) return;
  fs.mkdirSync(SORTIE, { recursive: true });
  // Toasts retirés et animation d'ouverture finie : la capture montre la fenêtre, pas ce qui passe devant.
  await page.evaluate(function () { document.querySelectorAll(".kta-toast").forEach(function (t) { t.remove(); }); });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(SORTIE, moteurCourant + "-" + nom + ".png") });
}

// Réseau : O au centre, galerie droite O → E (200 px) ; détour O → (0,100) → (200,100) → E (400 px). Chatière au
// milieu de la droite (x + 100), zone (eau ou masse) de x + 80 à x + 120. Niveau de 2 m (seuils de la masse).
function semer(page, opts) {
  return page.evaluate(function (opts) {
    window.setHauteurNiveau(0, 2);
    const c = window.map.getCenter();
    const x = Math.round(c.lng), y = Math.round(window.PLAN_CONFIG.plan.imageHeight - c.lat);
    window.__cip = { x: x, y: y };
    const rd = function (uid, pts) {
      return { uid: uid, type: "principal", level: 0, points: pts.map(function (p) { return { x: x + p[0], y: y + p[1] }; }) };
    };
    const roads = [rd("rd_cip_est", [[0, 0], [50, 0], [100, 0], [150, 0], [200, 0]])];
    if (opts.detour) roads.push(rd("rd_cip_detour", [[0, 0], [0, 100], [200, 100], [200, 0]]));
    window.setRoads(roads);
    const zones = [];
    if (opts.zone) {
      const z = { uid: "zn_cip", type: opts.zone, level: 0,
        points: [[80, -20], [120, -20], [120, 20], [80, 20]].map(function (p) { return { x: x + p[0], y: y + p[1] }; }) };
      if (opts.cran) z.profondeurEau = opts.cran;
      if (opts.comble !== undefined) z.comble = opts.comble;
      zones.push(z);
    }
    window.setZones(zones);
    const pts = [];
    if (opts.chatiere) {
      const p = { uid: "pt_cip_ch", id: "Chatière test", nom: "Chatière test", tags: ["chatiere"], x: x + 100, y: y,
        level: 0 };
      if (typeof opts.hauteur === "number") p.hauteurLibre = opts.hauteur;
      pts.push(p);
    }
    window.setEditorPoints(pts);
    if (typeof window.renderRoads === "function") window.renderRoads();
    if (typeof window.renderZones === "function") window.renderZones();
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

// « Y aller » de O vers E → { longueur du tracé (px), toasts warn reçus }.
async function yAller(page) {
  await page.evaluate(function () {
    window.setRoads((window.getRoads() || []).filter(function (x) { return x.type !== "itinerary"; }));
    window.__toasts = [];
    const o = window.__cip;
    window.itineraireYAller(o.x + 200, o.y, "Arrivée", { origine: { x: o.x, y: o.y, level: 0 } });
  });
  await attendre(page, function () {
    return (window.getRoads() || []).some(function (r) { return r.type === "itinerary"; });
  }, 10000).catch(function () {});
  await page.waitForTimeout(400);
  return page.evaluate(function () {
    const it = (window.getRoads() || []).find(function (r) { return r.type === "itinerary"; });
    let L = 0;
    if (it) for (let i = 1; i < it.points.length; i++) {
      L += Math.hypot(it.points[i].x - it.points[i - 1].x, it.points[i].y - it.points[i - 1].y);
    }
    return { L: Math.round(L), eviter: it ? it.eviter : null,
      warns: window.__toasts.filter(function (t) { return t.type === "warn"; }).map(function (t) { return t.msg; }),
      inevitable: window.I18n.t("iti.passages.inevitable") };
  });
}

async function fermerItineraire(page) {
  await page.evaluate(function () {
    const m = document.getElementById("kta-itinerary-modal");
    if (m) m.remove();
    const f = document.getElementById("kta-guid-feuille");
    if (f) f.remove();
  });
}

async function suite(nav) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) {} }
  }, LS_PREGATES);
  const erreurs = [];
  page.on("pageerror", function (e) { erreurs.push(String(e && e.message)); });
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
    return window.__pret && !!window.map && !!window.PLAN_CONFIG && !!window.Pathfinder && !!window.KtaPoiChatiere &&
      !!window.ItiGuidage;
  }, 40000);
  await page.waitForTimeout(1500);
  await page.evaluate(function () {
    const m = document.getElementById("kta-session-modal");
    if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
    if (window.APP_CONFIG && window.APP_CONFIG.multiLevel === true) window.APP_CONFIG.activeLevel = 0;
    window.__cipOrig = { r: window.getAllEmbeddedRoads, p: window.getAllEmbeddedPoints, z: window._ktaDataPolygons,
      s: window._ktaDataStructurePolygons, toast: window.OOMGuard.showToast };
    window.getAllEmbeddedRoads = function () { return []; };
    window.getAllEmbeddedPoints = function () { return []; };
    window._ktaDataPolygons = [];
    window._ktaDataStructurePolygons = [];
    window.__toasts = [];
    window.OOMGuard.showToast = function (msg, type) {
      window.__toasts.push({ msg: String(msg), type: type });
      return window.__cipOrig.toast.apply(this, arguments);
    };
    if (typeof window.setStructures === "function") window.setStructures([]);
  });

  try {
    // ── A. Fiche d'un POI chatière ──
    console.log("— fiche chatière");
    await semer(page, {});
    await page.evaluate(function () { const o = window.__cip; window.afficherFormulaire(o.x + 100, o.y); });
    await attendre(page, function () { return !!document.getElementById("kta-poi-modal"); }, 5000);
    const avant = await page.evaluate(function () {
      const b = document.getElementById("kta-poi-chatiere");
      return { existe: !!b, cache: !!b && b.hasAttribute("hidden") };
    });
    verifier(avant.existe && avant.cache, "formulaire : bloc « Hauteur libre » présent, masqué tant que le type n'est pas chatière", avant);
    await page.fill("#kta-poi-nom", "Chatière test");
    await page.selectOption("#kta-poi-type", "chatiere");
    const visible = await page.evaluate(function () {
      const b = document.getElementById("kta-poi-chatiere");
      return !!b && !b.hasAttribute("hidden") && b.getBoundingClientRect().width > 0;
    });
    verifier(visible, "type chatière choisi : le champ apparaît");
    await page.fill("#kta-poi-hauteur-libre", "beaucoup");
    await page.click("#kta-poi-valider");
    await page.waitForTimeout(300);
    const refus = await page.evaluate(function () {
      const e = document.querySelector(".kta-poi-chatiere-erreur");
      return { ouvert: !!document.getElementById("kta-poi-modal"), erreur: !!e && !e.hasAttribute("hidden"),
        n: window.getEditorPoints().length };
    });
    verifier(refus.ouvert && refus.erreur && refus.n === 0, "saisie illisible : refusée, dite sous le champ, rien d'enregistré", refus);
    await page.fill("#kta-poi-hauteur-libre", "0,6");
    await page.evaluate(function () {
      const b = document.getElementById("kta-poi-chatiere");
      if (b) b.scrollIntoView({ block: "center" });
    });
    await capture(page, "a1-formulaire-chatiere");
    const geom = await page.evaluate(function () {
      const b = document.getElementById("kta-poi-chatiere").getBoundingClientRect();
      const x = document.getElementById("kta-poi-close").getBoundingClientRect();
      return { bloc: [Math.round(b.left), Math.round(b.right)], croix: [Math.round(x.left), Math.round(x.top)], w: window.innerWidth };
    });
    verifier(geom.bloc[0] >= 0 && geom.bloc[1] <= geom.w && geom.croix[0] > geom.w / 2,
      "390 px : bloc entier dans la largeur, croix en haut à droite", geom);
    await page.click("#kta-poi-valider");
    await attendre(page, function () { return !document.getElementById("kta-poi-modal"); }, 5000);
    const pt = await page.evaluate(function () {
      const p = window.getEditorPoints().find(function (q) { return q.nom === "Chatière test"; });
      return p ? { h: p.hauteurLibre, tags: p.tags, x: p.x, y: p.y, uid: p.uid } : null;
    });
    verifier(!!pt && pt.h === 0.6, "enregistré : hauteurLibre = 0,6 sur le point", pt);
    const fiche = await page.evaluate(function () {
      const p = window.getEditorPoints()[0];
      const html = window.buildPointPopupHtml(p, true);
      const d = document.createElement("div");
      d.innerHTML = html;
      const l = d.querySelector(".kta-popup-chatiere");
      return { ligne: l ? l.textContent : null, attendu: window.I18n.t("poiChatiere.fiche.hauteur", { h: window.formatDistance(0.6, 1) }) };
    });
    verifier(!!fiche.ligne && fiche.ligne === fiche.attendu, "fiche du point : « " + fiche.attendu + " »", fiche);
    await page.evaluate(function () {
      const p = window.getEditorPoints()[0];
      window.afficherFormulaire(p.x, p.y, p);
    });
    await attendre(page, function () { return !!document.getElementById("kta-poi-modal"); }, 5000);
    const relu = await page.evaluate(function () { return document.getElementById("kta-poi-hauteur-libre").value; });
    verifier(/^0[,.]6$/.test(relu), "formulaire rouvert : la hauteur est relue (" + relu + ")", relu);
    await page.selectOption("#kta-poi-type", "salle");
    await page.click("#kta-poi-valider");
    await attendre(page, function () { return !document.getElementById("kta-poi-modal"); }, 5000);
    const sansChamp = await page.evaluate(function () { return "hauteurLibre" in window.getEditorPoints()[0]; });
    verifier(!sansChamp, "le POI devient une salle : le champ part");

    // ── B. Fiche d'une eau ──
    console.log("— fiche eau");
    await semer(page, { zone: "eau" });
    await page.evaluate(function () { window.ktaRouvrirFicheZone(window.getZones()[0]); });
    await attendre(page, function () { return !!document.querySelector(".kta-note-popup-eau input[name='kta-eau']"); }, 5000);
    const radios = await page.evaluate(function () {
      return Array.from(document.querySelectorAll(".kta-note-popup-eau input[name='kta-eau']")).map(function (r) {
        return r.value + (r.checked ? "*" : "");
      });
    });
    verifier(JSON.stringify(radios) === JSON.stringify(["inconnue*", "flaque", "genoux", "profonde", "noyee"]),
      "fiche d'une eau : cinq choix (quatre crans, noyée comprise), « Inconnue » cochée par défaut", radios);
    const fondAvant = await page.evaluate(function () {
      let f = null;
      window.map.eachLayer(function (l) { if (l._ktaUid === "zn_cip" && l.options) f = l.options.fillColor; });
      return f;
    });
    await page.click(".kta-note-popup-eau input[value='profonde']");
    await page.waitForTimeout(500);
    const apres = await page.evaluate(function () {
      let f = null;
      window.map.eachLayer(function (l) { if (l._ktaUid === "zn_cip" && l.options) f = l.options.fillColor; });
      const r = document.querySelector(".kta-note-popup-eau input[value='profonde']");
      return { cran: window.getZones()[0].profondeurEau, fond: f, coche: !!r && r.checked,
        attendu: window.ktaResolveStyle("zones", "eau", { profondeurEau: "profonde" }).fillColor };
    });
    verifier(apres.cran === "profonde" && apres.coche, "cran « Profonde » appliqué au toucher, fiche rouverte sur ce cran", apres);
    verifier(apres.fond === apres.attendu && apres.fond !== fondAvant,
      "rendu 2D : bleu du cran profond (canon), différent de l'eau inconnue", { avant: fondAvant, apres: apres.fond });
    await capture(page, "b1-fiche-eau");
    await page.click(".kta-note-popup-eau input[value='inconnue']");
    await page.waitForTimeout(500);
    const inconnue = await page.evaluate(function () { return "profondeurEau" in window.getZones()[0]; });
    verifier(!inconnue, "« Inconnue » : le champ est retiré");
    await page.waitForTimeout(500);
    await page.evaluate(function () { window.map.closePopup(); });

    // ── C. Options et itinéraire autour d'une chatière ──
    console.log("— itinéraire et chatière");
    await semer(page, { detour: true, chatiere: true });
    await page.evaluate(function () { window.ouvrirItinerairModal(); });
    await attendre(page, function () { return !!document.getElementById("kta-iti-eviter-chatieres"); }, 5000);
    const cases = await page.evaluate(function () {
      const d = document.querySelector(".kta-iti-avoid-details");
      if (d) d.open = true;
      const ids = ["kta-iti-eviter-bas", "kta-iti-eviter-chatieres"];
      const el = document.getElementById("kta-iti-eviter-bas");
      if (el) el.scrollIntoView({ block: "center" });
      return ids.map(function (id) { const c = document.getElementById(id); return c ? c.checked : null; })
        .concat(Array.prototype.map.call(document.querySelectorAll("input[data-kta-eau-cran]"), function (c) {
          return c.getAttribute("data-kta-eau-cran") + ":" + c.checked;
        }));
    });
    verifier(JSON.stringify(cases) === '[false,false,"flaque:false","genoux:false","profonde:false","inconnue:false"]',
      "options : « Éviter » passages bas, chatières et l'eau par cran (4 cases), décochées par défaut", cases);
    await capture(page, "c1-options-passages");
    await page.click("#kta-iti-eviter-chatieres");
    const lu = await prefs(page);
    verifier(lu.eviterChatieres === true && !lu.eviterBas && !(lu.eviterEauCrans || []).length,
      "case cochée : retenue sur l'appareil (préférences du plan)", lu);
    await fermerItineraire(page);

    let r = await yAller(page);
    verifier(r.L === 400 && r.eviter && r.eviter.chatieres === true, "« Y aller » + case cochée + détour : chatière contournée (400 px)", r);
    verifier(!r.warns.some(function (w) { return w.indexOf(r.inevitable) >= 0; }), "contournée : aucun avertissement", r.warns);
    await semer(page, { chatiere: true });
    r = await yAller(page);
    verifier(r.L === 200, "seul chemin : la chatière est traversée (200 px), jamais une impasse", r);
    verifier(r.warns.some(function (w) { return w.indexOf(r.inevitable) >= 0; }), "« Y aller » : le toast dit qu'aucun autre chemin ne l'évite", r.warns);
    await page.evaluate(function () { window.ouvrirItinerairModal(); });
    await attendre(page, function () { return !!document.getElementById("kta-iti-status-block"); }, 5000);
    const bloc = await page.evaluate(function () {
      const l = document.querySelector("#kta-iti-status-block .kta-iti-passages");
      if (l) l.scrollIntoView({ block: "center" });
      return { ligne: l ? l.textContent : null, debut: window.I18n.t("iti.passages.chatiere1", { hauteur: "§" }).split("§")[0],
        inconnue: window.I18n.t("iti.passages.hauteurInconnue") };
    });
    verifier(!!bloc.ligne && bloc.ligne.indexOf(bloc.debut) >= 0 && bloc.ligne.indexOf(bloc.inconnue) >= 0,
      "fenêtre Itinéraire : « passe par une chatière (hauteur inconnue) »", bloc);
    await capture(page, "c2-resume-chatiere");
    await fermerItineraire(page);
    const feuille = await page.evaluate(function () {
      const it = (window.getRoads() || []).find(function (x) { return x.type === "itinerary"; });
      window.ItiGuidage.ouvrirFeuilleDeRoute(it);
      const l = document.querySelector("#kta-guid-feuille .kta-guid-passage");
      return l ? l.textContent : null;
    });
    verifier(!!feuille && feuille.indexOf(r.inevitable) >= 0, "feuille de route : la chatière et « aucun autre chemin ne l'évite »", feuille);
    await capture(page, "c3-feuille-de-route");
    await fermerItineraire(page);
    await semer(page, { chatiere: true, hauteur: 1.2, detour: true });
    r = await yAller(page);
    verifier(r.L === 200, "chatière de 1,2 m, case cochée : pas visée, chemin direct (200 px)", r);

    // ── D. Eau et passage bas ──
    console.log("— eau et passage bas");
    // Ancienne préférence (case unique, ou « eau » dans les zones à éviter) : reprise en tous les crans.
    // (eviterEauCrans: undefined = champ retiré : une préférence écrite avant les crans ne l'a pas.)
    await prefs(page, { eviterChatieres: false, eviterEau: true, eviterEauCrans: undefined, eviterBas: true });
    await semer(page, { zone: "eau", detour: true });
    r = await yAller(page);
    verifier(r.L === 400, "ancienne case « eau » + détour : eau sans profondeur renseignée contournée (400 px)", r);
    await prefs(page, { eviterEau: false, zones: ["eau"] });
    await page.evaluate(function () { window.ouvrirItinerairModal(); });
    await attendre(page, function () { return !!document.querySelector("input[data-kta-eau-cran]"); }, 5000);
    const migre = await page.evaluate(function () {
      const d = document.querySelector(".kta-iti-avoid-details");
      if (d) d.open = true;
      return { coches: Array.prototype.filter.call(document.querySelectorAll("input[data-kta-eau-cran]"),
        function (c) { return c.checked; }).length,
        zoneEau: !!document.querySelector('.kta-iti-avoid-zone-cb[data-ztype="eau"]') };
    });
    verifier(migre.coches === 4 && !migre.zoneEau,
      "« eau » dans les anciennes zones à éviter : reprise dans les 4 crans, absente de « Zones à éviter »", migre);
    // Une case par cran, cochées au doigt dans la fenêtre Itinéraire : profonde + genoux, flaque décochée.
    await page.evaluate(function () {
      document.querySelectorAll("input[data-kta-eau-cran]").forEach(function (c) { if (c.checked) c.click(); });
    });
    await page.click('input[data-kta-eau-cran="profonde"]');
    await page.click('input[data-kta-eau-cran="genoux"]');
    await capture(page, "d0-crans-eau-390");
    const luC = await prefs(page);
    verifier(JSON.stringify(luC.eviterEauCrans) === '["genoux","profonde"]' && (luC.zones || []).indexOf("eau") < 0,
      "crans cochés : retenus (genoux, profonde), « eau » retirée des zones", luC);
    await fermerItineraire(page);
    await semer(page, { zone: "eau", cran: "profonde", detour: true });
    r = await yAller(page);
    verifier(r.L === 400, "cran profonde coché + détour : eau profonde contournée (400 px)", r);
    await semer(page, { zone: "eau", cran: "genoux", detour: true });
    r = await yAller(page);
    verifier(r.L === 400, "cran genoux coché + détour : eau genoux-cuisses contournée (400 px)", r);
    await semer(page, { zone: "eau", cran: "flaque", detour: true });
    r = await yAller(page);
    verifier(r.L === 200, "flaque décochée : le trajet garde la flaque (200 px)", r);
    await semer(page, { zone: "eau", detour: true });
    r = await yAller(page);
    verifier(r.L === 200, "profondeur inconnue décochée : le trajet garde l'eau sans cran (200 px)", r);
    // Même préférence dans la fenêtre des évitements (bandeau de guidage) : les mêmes cases cochées.
    const fen = await page.evaluate(function () {
      window.ItiAlternative.ouvrirFenetre();
      const f = document.getElementById("kta-iti-alt-fenetre");
      const coches = f ? Array.prototype.filter.call(f.querySelectorAll("input[data-iti-alt-eau]"), function (c) {
        return c.checked; }).map(function (c) { return c.getAttribute("data-iti-alt-eau"); }) : null;
      return { coches: coches, n: f ? f.querySelectorAll("input[data-iti-alt-eau]").length : 0,
        zoneEau: !!(f && f.querySelector('[data-iti-alt-zone="eau"]')) };
    });
    await capture(page, "d1-fenetre-evitements-crans-390");
    verifier(fen.n === 4 && JSON.stringify(fen.coches) === '["genoux","profonde"]' && !fen.zoneEau,
      "fenêtre des évitements : les 4 crans, les mêmes cochés, pas d'« Eau » dans les zones", fen);
    await page.evaluate(function () {
      const x = document.querySelector('#kta-iti-alt-fenetre [data-iti-alt-fen="annuler"]'); if (x) x.click();
    });
    await prefs(page, { eviterEauCrans: [] });
    await semer(page, { zone: "masse-sol", comble: 0.5, detour: true });
    r = await yAller(page);
    verifier(r.L === 400, "case « passages bas » + masse ½ (vide 1 m) + détour : contournée (400 px)", r);
    await semer(page, { zone: "masse-sol", comble: 0.5 });
    r = await yAller(page);
    verifier(r.L === 200 && r.warns.some(function (w) { return w.indexOf(r.inevitable) >= 0; }),
      "masse ½ seul chemin : traversée et dite (toast)", r);
    await prefs(page, { eviterChatieres: false, eviterEau: false, eviterEauCrans: [], eviterBas: false });

    verifier(erreurs.length === 0, "aucune erreur de page", erreurs.slice(0, 4));
  } finally {
    await page.evaluate(function () {
      const o = window.__cipOrig;
      if (!o) return;
      window.getAllEmbeddedRoads = o.r; window.getAllEmbeddedPoints = o.p;
      window._ktaDataPolygons = o.z; window._ktaDataStructurePolygons = o.s; window.OOMGuard.showToast = o.toast;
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
  console.log("🎉 CHECKUP VERT — chatière (fiche, hauteur), eau (crans, rendu), cases « Éviter » : contourné si possible, " +
    "traversé et dit sinon.");
  process.exit(0);
})();
