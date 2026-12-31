#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-iti-alternative.js — checkup (Playwright) : deuxième trajet comparé à l'itinéraire
// =====================================================================
// Réseau FICTIF posé au centre de la vue (relevé fictif, ou le plan synthétique d'une copie sans data/test), calques du
// plan masqués le temps du test : galerie droite O → C → E avec une chatière entre C et E, détour par le nord depuis le
// carrefour C. Vue de 390 px (téléphone), puis 1024 px pour les captures du départ.
// A (départ, Y aller) : bouton « Évitements » sous la croix du bandeau de guidage (aucun bandeau en bas) ; petite
// fenêtre lue dans les préférences de l'itinéraire ; Annuler ne change rien ; Comparer → deux tracés (pointillé de
// l'autre sur son seul écart : 110 m dessinés sur 170, de C à E, carte et ruban 3D), comparaison exacte (distance et
// temps mesurés), Garder ne change rien mais garde l'autre dessiné (bouton Évitements allumé, « Masquer l'autre
// itinéraire » dans la fenêtre l'efface), Prendre bascule l'itinéraire, écrit la case (cochée dans la fenêtre
// Itinéraire) et dessine l'ancien sur son écart (60 m) ; nouveau Y aller → effacé ; « rien ne change », « aucun autre
// chemin », « aucun chemin » ;
// « Éviter : eau » par cran (sans cran = profondeur inconnue, genoux : contournées ; flaque décochée : gardée), zones
// du plan sur un niveau ≠ 0 dans la liste, jamais l'eau ;
// eau profonde sans case : le plus court la traverse, petite fenêtre d'avertissement (profonde seulement, une fois,
// jamais en urgence), « Éviter » → comparaison ;
// comparé depuis la position sur le trajet ; pastille de secours (guidage coupé, position inconnue), absente avec le
// bandeau et en urgence, sa croix (≥ 32 px) efface pastille et autre trajet jusqu'au Y aller suivant ; ni bouton ni
// pastille en urgence. Bouton allumé : anneau arrondi en retrait dans le bandeau, liseré sur la pilule entière dans la
// pastille (rien sur le bouton), focus clavier en retrait, thème clair.
// B (en marche) : autre sortie proposée dans le bandeau du guidage avant le carrefour seulement si elle évite un
// obstacle, un seul examen par carrefour, absente sans obstacle et en urgence, toucher = bascule, retirée une fois le
// carrefour passé, pointillé sur la carte et dans la vue 3D. Y aller depuis la vue 3D : bandeau et fenêtre au premier
// plan, bouton et pastille dans la vue. Coût en marche sur un réseau dense, processeur ×4 : aucune longue tâche pendant l'examen (Chromium).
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
    // Zones du PLAN (calque, registre _ktaDataPolygons) : eau de 10 m en travers du tracé entre C et E (`eau` = son
    // cran, "" sans cran) ; `eauNiveau1` : une eau et une pente posées au niveau 1, loin du trajet.
    const zp = [];
    const poly = function (q) { return q.map(function (p) { return { x: x + p[0] * e, y: y + p[1] * e }; }); };
    if (opts.eau !== undefined) {
      const z = { uid: "zn_ia_eau", type: "eau", level: 0, points: poly([[85, -5], [95, -5], [95, 5], [85, 5]]) };
      if (opts.eau) z.profondeurEau = opts.eau;
      zp.push(z);
    }
    if (opts.eauNiveau1) {
      zp.push({ uid: "zn_ia_eau1", type: "eau", level: 1, points: poly([[0, 40], [20, 40], [20, 60], [0, 60]]) });
      zp.push({ uid: "zn_ia_pente1", type: "pente", level: 1, points: poly([[30, 40], [50, 40], [50, 60], [30, 60]]) });
    }
    window._ktaDataPolygons = zp;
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
    // Position pilotée par le test : ramenée au départ (le battement du guidage la relit chaque seconde) ; aucune avec
    // `__iaSansPos` (position inconnue : pastille de secours).
    window.__iaPos = window.__iaSansPos ? null : { x: o.x, y: o.y };
    window.itineraireYAller(o.x + 120 * o.e, o.y, "Arrivée", { origine: { x: o.x, y: o.y, level: 0 }, urgence: !!urgence });
  }, !!urgence);
  await attendre(page, function () {
    return (window.getRoads() || []).some(function (r) { return r.type === "itinerary"; });
  }, 15000).catch(function () {});
  await page.evaluate(function () { window.ItiGuidage.rafraichir(); });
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

const BOUTON = "#kta-guid-bandeau .kta-guid-evitements";
async function comparerAvec(page, cases, zones) {
  await page.click(BOUTON);
  await attendre(page, function () { return !!document.getElementById("kta-iti-alt-fenetre"); }, 5000);
  // « eau:<cran> » : la case de ce cran d'eau (Flaque, Genoux-cuisses, Profonde, Profondeur inconnue).
  for (const c of cases) {
    await page.click(c.indexOf("eau:") === 0 ? '#kta-iti-alt-fenetre [data-iti-alt-eau="' + c.slice(4) + '"]'
      : '#kta-iti-alt-fenetre [data-iti-alt-passage="' + c + '"]');
  }
  for (const z of zones || []) await page.click('#kta-iti-alt-fenetre [data-iti-alt-zone="' + z + '"]');
  await page.click('#kta-iti-alt-fenetre [data-iti-alt-fen="comparer"]');
  await attendre(page, function () {
    const s = window.ItiAlternative.etat();
    return s.comparaison || !!s.message;
  }, 15000).catch(function () {});
  await page.waitForTimeout(300);
  return page.evaluate(function () { return window.ItiAlternative.etat(); });
}

// Ce que la carte DESSINE de l'autre trajet : longueur (m) des traits de la couche Leaflet (relus en px image),
// nombre de morceaux, premier et dernier point du premier / dernier morceau (m, depuis O), propriétaire du tracé, état
// du bouton « Évitements » (bandeau et pastille).
function dessin(page) {
  return page.evaluate(function () {
    const o = window.__ia, H = window.PLAN_CONFIG.plan.imageHeight;
    let couche = null;
    window.map.eachLayer(function (l) { if (l._ktaAlternative) couche = l; });
    let lls = couche ? couche.getLatLngs() : [];
    if (lls.length && !Array.isArray(lls[0])) lls = [lls];
    const m = lls.map(function (t) { return t.map(function (ll) { return { x: (ll.lng - o.x) / o.e, y: (H - ll.lat - o.y) / o.e }; }); });
    let L = 0;
    m.forEach(function (t) { for (let i = 1; i < t.length; i++) L += Math.hypot(t[i].x - t[i - 1].x, t[i].y - t[i - 1].y); });
    const tr = window.ItiAlternative.trace(), r1 = function (q) { return q ? [Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10] : null; };
    const ev = document.querySelector("#kta-guid-bandeau .kta-guid-evitements");
    const po = document.querySelector("#kta-guid-pastille .kta-guid-pastille-ouvrir");
    return { m: Math.round(L * 10) / 10, n: m.length, debut: m.length ? r1(m[0][0]) : null,
      fin: m.length ? r1(m[m.length - 1][m[m.length - 1].length - 1]) : null, proprio: tr ? tr.proprio : null,
      allume: !!ev && ev.getAttribute("aria-pressed") === "true", pastilleAllumee: !!po && po.getAttribute("aria-pressed") === "true" };
  });
}
const pres = function (a, b) { return !!a && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.3; };

// Forme du bouton « Évitements » allumé (css/style.css § bouton allumé) : styles calculés du bouton du bandeau (anneau
// ::after en retrait), de la pastille (liseré sur la pilule entière, rien sur le bouton) et du focus clavier ; couleurs
// comparées au jeton --kta-accent / --kta-focus résolu par le navigateur.
function formeAllumee(page) {
  return page.evaluate(function () {
    const jeton = function (nom) {
      const t = document.createElement("span");
      t.style.color = "var(" + nom + ")";
      document.body.appendChild(t);
      const c = getComputedStyle(t).color;
      t.remove();
      return c;
    };
    const r = { accent: jeton("--kta-accent"), focus: jeton("--kta-focus") };
    const ev = document.querySelector("#kta-guid-bandeau .kta-guid-evitements");
    if (ev && ev.offsetParent) {
      const cs = getComputedStyle(ev), ap = getComputedStyle(ev, "::after");
      r.bandeau = { ombre: cs.boxShadow, anneau: ap.borderTopColor, epaisseur: ap.borderTopWidth,
        rayon: parseFloat(ap.borderTopLeftRadius), retrait: parseFloat(ap.top), contenu: ap.content };
    }
    const pa = document.getElementById("kta-guid-pastille");
    if (pa && pa.style.display !== "none") {
      const cp = getComputedStyle(pa), o = pa.querySelector(".kta-guid-pastille-ouvrir"), co = getComputedStyle(o);
      const x = pa.querySelector(".kta-guid-fermer"), cx = getComputedStyle(x);
      r.pastille = { bord: cp.borderTopColor, lisere: cp.outlineStyle + " " + cp.outlineColor, ombreBouton: co.boxShadow,
        fondBouton: co.backgroundColor, rayonBouton: parseFloat(co.borderTopLeftRadius),
        rayonCroix: parseFloat(cx.borderTopRightRadius), filetCroix: cx.borderLeftStyle };
    }
    const f = document.activeElement;
    if (f && f !== document.body) {
      const cf = getComputedStyle(f);
      r.focusEl = { cls: f.className, visible: f.matches(":focus-visible"), outline: cf.outlineStyle + " " + cf.outlineColor,
        retrait: cf.outlineOffset };
    }
    return r;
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
    // Position du tracker pilotée par le test (yAller la pose au départ), confirmée : le bandeau de guidage parle.
    window.getTrackingPosition = function () { return window.__iaPos; };
    window.getTrackingPositionEtat = function () { return { confirmee: !!window.__iaPos, ts: Date.now(), suiviActif: true }; };
  });
  await prefs(page, { eviterBas: false, eviterChatieres: false, eviterEauCrans: [], zones: [], points: [], tags: [] });

  try {
    // ── A. Au départ : Y aller ──
    console.log("— A. départ (Y aller)");
    await semer(page, { chatiere: true });
    let L = await yAller(page);
    verifier(L === 120, "Y aller sans case : tout droit par la chatière (120 m)", L);
    // Le bouton sous la croix du bandeau de guidage : même colonne, sous elle, cible ≥ 32 px, dans le bandeau, sans
    // empiéter sur la consigne ; plus de bandeau en bas, pas de pastille.
    const geo = function () {
      return page.evaluate(function () {
        const b = document.getElementById("kta-guid-bandeau");
        const vu = function (el) { return !!el && el.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).display !== "none"; };
        const x = b && b.querySelector(".kta-guid-fermer"), ev = b && b.querySelector(".kta-guid-evitements");
        const corps = b && b.querySelector(".kta-guid-corps");
        const r = function (el) { const q = el.getBoundingClientRect(); return { l: q.left, r: q.right, t: q.top, b: q.bottom, h: q.height }; };
        const past = document.getElementById("kta-guid-pastille");
        return { bandeau: vu(b), bouton: vu(ev), croix: vu(x), rb: b ? r(b) : null, rx: x ? r(x) : null, rev: ev ? r(ev) : null,
          rc: corps ? r(corps) : null, nom: ev ? ev.getAttribute("aria-label") : "", attendu: window.I18n.t("guid.bandeau.evitements"),
          bas: !!document.getElementById("kta-iti-alt-bandeau"), pastille: vu(past), w: innerWidth };
      });
    };
    const b0 = await geo();
    const sous = b0.rx && b0.rev && b0.rev.t >= b0.rx.b - 1 && Math.abs(b0.rev.l - b0.rx.l) < 2 && Math.abs(b0.rev.r - b0.rx.r) < 2;
    verifier(b0.bandeau && b0.bouton && b0.croix && sous && b0.nom === b0.attendu,
      "bandeau de guidage : bouton « " + b0.attendu + " » sous la croix, même colonne", b0);
    verifier(b0.rev && b0.rev.h >= 32 && b0.rx.h >= 32 && b0.rev.b <= b0.rb.b + 1 && b0.rb.l >= 0 && b0.rb.r <= b0.w &&
      b0.rc.r <= b0.rx.l + 1, "390 px : croix et bouton ≥ 32 px, dans le bandeau, la consigne à leur gauche", b0);
    verifier(!b0.bas && !b0.pastille, "ni bandeau en bas de l'écran ni pastille quand le bandeau de guidage est là", b0);
    await capture(page, "a1-bandeau-390");
    await page.click(BOUTON);
    await attendre(page, function () { return !!document.getElementById("kta-iti-alt-fenetre"); }, 5000);
    const f0 = await page.evaluate(function () {
      const f = document.getElementById("kta-iti-alt-fenetre");
      const cases = Array.from(f.querySelectorAll("[data-iti-alt-passage]")).map(function (c) { return c.checked; });
      const croix = f.querySelector(".kta-panneau-close").getBoundingClientRect();
      const boite = f.querySelector(".kta-readme-modal-boite").getBoundingClientRect();
      return { cases: cases, croixDroite: croix.right > boite.right - 60 && croix.top < boite.top + 60,
        boite: [Math.round(boite.left), Math.round(boite.right)], w: innerWidth,
        crans: Array.from(f.querySelectorAll("[data-iti-alt-eau]")).map(function (c) {
          return c.getAttribute("data-iti-alt-eau") + ":" + c.checked; }),
        titreEau: f.textContent.indexOf(window.I18n.t("iti.passages.eviterEau")) >= 0 };
    });
    verifier(JSON.stringify(f0.cases) === "[false,false]", "fenêtre : cases passages bas et chatières lues dans les préférences (décochées)", f0);
    verifier(JSON.stringify(f0.crans) === '["flaque:false","genoux:false","profonde:false","inconnue:false"]' && f0.titreEau,
      "« Éviter : eau » : une case par cran (flaque, genoux, profonde, inconnue), décochées", f0);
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
        bandeau: !document.getElementById("kta-iti-alt-bandeau") &&
          !!document.querySelector("#kta-guid-bandeau .kta-guid-evitements") };
    });
    const pAnnule = await prefs(page);
    verifier(!annule.fen && !annule.trace && annule.pts === avantAnnuler && annule.bandeau && pAnnule.eviterChatieres === false,
      "Annuler : rien ne change (case non écrite, itinéraire inchangé, rien en bas, bouton toujours là)", { annule: annule, prefs: pAnnule });

    let s = await comparerAvec(page, ["eviterChatieres"]);
    const deux = await page.evaluate(function () {
      const it = window.getRoads().find(function (r) { return r.type === "itinerary"; });
      const e = window.__ia.e, len = function (p) {
        let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y); return L / e;
      };
      const tr = window.ItiAlternative.trace();
      let couche = 0, style = null;
      window.map.eachLayer(function (l) { if (l._ktaAlternative) { couche++; style = l.options; } });
      const canon = window.ktaResolveStyle("calcules", "itinerary-alt"), bleu = window.ktaResolveStyle("traces", "itinerary");
      const cmp = window.ItiAlternative.etat().cmp;
      const t = function (m) { return window.getItiTempsMinutes(m, 2); };
      const extra = function (pts) { return window.Pathfinder.resumeMasseTrajet(pts).extraPx / e; };
      return { actuel: Math.round(len(it.points)), alt: tr ? Math.round(len(tr.points)) : 0, couche: couche,
        couleur: style && style.color, dash: style && style.dashArray, canon: canon && canon.color, bleu: bleu.color,
        dashCanon: canon && canon.dashArray,
        dDist: cmp ? cmp.dDistM : null, dMin: cmp ? cmp.dMin : null,
        dMinAttendu: tr ? t(len(tr.points) + extra(tr.points)) - t(len(it.points) + extra(it.points)) : null,
        evites: cmp ? cmp.evites : null, texte: document.querySelector("#kta-iti-alt-bandeau .kta-racc-info").textContent,
        ligne: cmp ? window.ItiAlternative.texteComparaison(cmp) : "",
        boutons: Array.from(document.querySelectorAll("#kta-iti-alt-bandeau [data-iti-alt]")).map(function (b) {
          return b.getAttribute("data-iti-alt"); }) };
    });
    verifier(s.comparaison && deux.actuel === 120 && deux.alt === 170 && deux.couche === 1,
      "Comparer : deux tracés, l'actuel (120 m) gardé et l'autre en pointillé (170 m)", deux);
    // Seul l'écart est dessiné : C → nord → E (110 m), pas le tronçon O → C commun aux deux ; il part de C et
    // revient à E, sur le trait bleu (raccords sans trou ni chevauchement).
    let d = await dessin(page);
    verifier(Math.abs(d.m - 110) < 0.5 && d.n === 1 && pres(d.debut, [60, 0]) && pres(d.fin, [120, 0]),
      "carte : seul l'écart est dessiné (" + d.m + " m sur 170, de C à E), rien sur le tronçon commun", d);
    verifier(!!deux.canon && deux.couleur === deux.canon && deux.couleur !== deux.bleu && deux.dash === deux.dashCanon,
      "autre trajet au style canon « itinerary-alt » (" + deux.couleur + ", points " + deux.dash + "), pas le bleu de l'itinéraire", deux);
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
    d = await dessin(page);
    const bGarde = await geo();
    verifier(L === 120 && !!garde.trace && garde.trace.proprio === "retenu" && !garde.bandeau &&
      (await prefs(page)).eviterChatieres === false,
      "Garder l'actuel : itinéraire inchangé, panneau refermé, case non écrite, l'autre reste dessiné", { L: L, garde: garde });
    verifier(Math.abs(d.m - 110) < 0.5 && d.allume && bGarde.bandeau && bGarde.bouton,
      "après Garder : l'autre dessiné là où il diffère (" + d.m + " m), bouton Évitements allumé, guidage visible", { d: d, b: bGarde });
    await capture(page, "a3b-autre-garde-390");
    const fb = await formeAllumee(page);
    verifier(!!fb.bandeau && fb.bandeau.ombre === "none" && fb.bandeau.anneau === fb.accent && fb.bandeau.rayon >= 6 &&
      fb.bandeau.retrait >= 3, "bandeau, bouton allumé : anneau doré arrondi en retrait, aucun liseré sur le bord", fb);
    // Le bouton allumé rouvre la fenêtre : « Masquer l'autre itinéraire » et « Comparer à nouveau ».
    await page.click(BOUTON);
    await attendre(page, function () { return !!document.getElementById("kta-iti-alt-fenetre"); }, 5000);
    const fm = await page.evaluate(function () {
      const f = document.getElementById("kta-iti-alt-fenetre"), b = f.querySelector('[data-iti-alt-fen="masquer"]');
      const c = f.querySelector('[data-iti-alt-fen="comparer"]');
      return { masquer: b ? b.textContent.trim() : "", h: b ? b.getBoundingClientRect().height : 0,
        comparer: c ? c.textContent.trim() : "", attM: window.I18n.t("iti.alt.masquerAutre"),
        attC: window.I18n.t("iti.alt.comparerEncore"), trace: !!window.ItiAlternative.trace() };
    });
    verifier(fm.masquer === fm.attM && fm.h >= 32 && fm.comparer === fm.attC && fm.trace,
      "fenêtre rouverte : « " + fm.attM + " » et « " + fm.attC + " », l'autre toujours dessiné", fm);
    await capture(page, "a3c-fenetre-masquer-390");
    await page.click('#kta-iti-alt-fenetre [data-iti-alt-fen="masquer"]');
    await page.waitForTimeout(300);
    d = await dessin(page);
    L = await longueur(page);
    const bMasque = await geo();
    verifier(!d.proprio && d.n === 0 && !d.allume && L === 120 && bMasque.bandeau && bMasque.bouton &&
      !(await page.evaluate(function () { return !!document.getElementById("kta-iti-alt-fenetre"); })),
      "« Masquer l'autre itinéraire » : tracé effacé, bouton éteint, itinéraire et guidage intacts", { d: d, L: L, b: bMasque });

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
    verifier(L === 170 && pris.guide, "Prendre celui-ci : l'itinéraire devient le détour (170 m), guidage refait dessus", { L: L, pris: pris });
    // Rôles inversés : l'ancien trajet (tout droit) devient l'autre, dessiné sur son seul écart C → E (60 m).
    await page.evaluate(function () { const m = document.getElementById("kta-itinerary-modal"); if (m) m.remove(); });
    d = await dessin(page);
    verifier(!!pris.trace && pris.trace.proprio === "retenu" && Math.abs(d.m - 60) < 0.5 && pres(d.debut, [60, 0]) &&
      pres(d.fin, [120, 0]) && d.allume, "après Prendre : rôles inversés, l'ancien trajet dessiné sur son écart (" + d.m +
      " m, C → E), bouton allumé", { d: d, trace: pris.trace && pris.trace.proprio });
    // Recalcul depuis la position (30 m) : l'autre suit le nouveau trajet, rien n'est dessiné derrière soi.
    const rec = await page.evaluate(async function () {
      const o = window.__ia;
      const r = await window.itineraireReplanifierDepuis(o.x + 30 * o.e, o.y, 0, { discret: true });
      return { ok: !!(r && r.ok) };
    });
    await page.waitForTimeout(300);
    d = await dessin(page);
    verifier(rec.ok && d.proprio === "retenu" && Math.abs(d.m - 60) < 0.5 && pres(d.debut, [60, 0]),
      "recalcul depuis la position : l'autre suit (" + d.m + " m, C → E), pas de trace derrière soi", { rec: rec, d: d });
    await yAller(page);
    d = await dessin(page);
    verifier(!d.proprio && d.n === 0 && !d.allume, "nouveau « Y aller » : l'autre itinéraire est effacé", d);
    // L'autre ne s'écarte plus du trajet suivi (même trajet pris par ailleurs) : il disparaît, bouton éteint.
    await comparerAvec(page, ["eviterChatieres"]);
    await page.click('#kta-iti-alt-bandeau [data-iti-alt="garder"]');
    await page.waitForTimeout(300);
    const avantConf = await dessin(page);
    await page.evaluate(function () {
      const it = window.getRoads().find(function (r) { return r.type === "itinerary"; });
      const autre = window.ItiAlternative.trace().points.map(function (q) { return Object.assign({}, q); });
      window.itineraireActiverRoad(Object.assign({}, it, { points: autre }), { silencieux: true });
    });
    await page.waitForTimeout(300);
    d = await dessin(page);
    verifier(avantConf.proprio === "retenu" && !d.proprio && d.n === 0 && !d.allume,
      "l'autre confondu avec le trajet suivi : il disparaît, bouton éteint", { avant: avantConf, d: d });
    verifier(pPris.eviterChatieres === true && pris.coche, "la case est écrite : cochée dans la fenêtre Itinéraire", { prefs: pPris, pris: pris });
    await page.evaluate(function () { const m = document.getElementById("kta-itinerary-modal"); if (m) m.remove(); });
    await prefs(page, { eviterChatieres: false });

    // Rien ne change : aucune chatière, case cochée.
    await semer(page, { chatiere: false });
    await yAller(page);
    s = await comparerAvec(page, ["eau:profonde"]);
    verifier(!s.comparaison && !s.trace && s.message === await page.evaluate(function () { return window.I18n.t("iti.alt.rienNeChange"); }),
      "rien ne change : dit, un seul tracé", s);
    await capture(page, "a4-rien-ne-change-390");
    await page.click('#kta-iti-alt-bandeau [data-iti-alt="ok"]');
    await prefs(page, { eviterEauCrans: [] });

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
    await page.click('#kta-iti-alt-bandeau [data-iti-alt="ok"]').catch(function () {});
    await prefs(page, { eviterChatieres: false });

    // ── Eau : une case par cran (sans cran = « profondeur inconnue », genoux-cuisses), zone d'eau du PLAN (calque) ──
    for (const cas of [{ cran: null, cat: "eauInconnue", nom: "sans cran", c: "inconnue" },
      { cran: "genoux", cat: "eauGenoux", nom: "genoux", c: "genoux" }]) {
      await semer(page, { eau: cas.cran || "" });
      L = await yAller(page);
      s = await comparerAvec(page, ["eau:" + cas.c]);
      const alt = await page.evaluate(function () {
        const tr = window.ItiAlternative.trace(), e = window.__ia.e;
        let l = 0; if (tr) for (let i = 1; i < tr.points.length; i++) l += Math.hypot(tr.points[i].x - tr.points[i - 1].x, tr.points[i].y - tr.points[i - 1].y);
        return Math.round(l / e);
      });
      verifier(L === 120 && s.comparaison && alt === 170 && s.cmp && JSON.stringify(s.cmp.evites) === JSON.stringify([cas.cat]),
        "eau " + cas.nom + " du plan sur le trajet, son cran coché : 2e trajet qui la contourne (170 m, évite " + cas.cat + ")",
        { L: L, alt: alt, s: s });
      await page.click('#kta-iti-alt-bandeau [data-iti-alt="garder"]').catch(function () {});
      await prefs(page, { eviterEauCrans: [] });
    }
    // Flaque sur le trajet, genoux + profonde cochés (flaque décochée) : rien ne change, la flaque est gardée.
    await semer(page, { eau: "flaque" });
    L = await yAller(page);
    s = await comparerAvec(page, ["eau:genoux", "eau:profonde"]);
    verifier(L === 120 && !s.comparaison && !s.trace && !!s.message,
      "flaque sur le trajet, genoux et profonde cochés : rien ne change, la flaque est gardée", { L: L, s: s });
    await page.click('#kta-iti-alt-bandeau [data-iti-alt="ok"]').catch(function () {});
    await prefs(page, { eviterEauCrans: [] });
    await capture(page, "a9-eau-390");
    // Sans case, l'eau ne fait jamais détourner : le plus court traverse l'eau profonde, une petite fenêtre l'avertit
    // (profonde seulement, une fois) ; « Éviter » mène à la comparaison avec l'eau évitée.
    const fenEau = function () {
      return page.evaluate(function () {
        const f = document.getElementById("kta-iti-eau-fenetre");
        return { fen: !!f, texte: f ? f.querySelector(".kta-readme-modal-corps").textContent : "",
          alerte: !!document.getElementById("kta-confirm-oui"), avert: window.ItiAlternative.etat().avertissements || 0 };
      });
    };
    for (const cran of ["genoux", ""]) {
      await semer(page, { eau: cran });
      await yAller(page);
      const f = await fenEau();
      verifier(!f.fen, "eau " + (cran || "sans cran") + " sur le trajet : pas d'avertissement", f);
    }
    await semer(page, { eau: "profonde" });
    L = await yAller(page);
    let fe = await fenEau();
    verifier(L === 120 && fe.fen && /10/.test(fe.texte) && !fe.alerte,
      "eau profonde, case décochée : le plus court la traverse (120 m), petite fenêtre « eaux profondes » (~10 m)", { L: L, fe: fe });
    await page.evaluate(function () { document.querySelectorAll(".kta-toast").forEach(function (t) { t.remove(); }); });
    await capture(page, "a12-eau-profonde-390");
    await page.click('#kta-iti-eau-fenetre [data-iti-eau="eviter"]');
    await attendre(page, function () { return window.ItiAlternative.etat().comparaison; }, 15000).catch(function () {});
    s = await page.evaluate(function () { return window.ItiAlternative.etat(); });
    verifier(s.comparaison && s.cmp && JSON.stringify(s.cmp.evites) === '["eauProfonde"]' && Math.abs(s.cmp.dDistM - 50) < 0.05,
      "« Éviter » : comparaison avec l'eau évitée (+50 m, évite l'eau profonde)", s);
    await page.click('#kta-iti-alt-bandeau [data-iti-alt="garder"]').catch(function () {});
    await page.evaluate(function () { window.ItiGuidage.onPosition({ x: window.__ia.x + 2 * window.__ia.e, y: window.__ia.y }); });
    await page.waitForTimeout(300);
    fe = await fenEau();
    verifier(!fe.fen, "une fois par itinéraire : pas de nouvel avertissement en avançant", fe);
    await yAller(page, true);
    fe = await fenEau();
    verifier(!fe.fen, "sortie d'urgence dans l'eau profonde : pas d'avertissement", fe);
    await prefs(page, { eviterEauCrans: [] });
    // Zones du plan sur un autre niveau (calque) : listées dans « Zones à éviter », jamais l'eau (réglée par cran
    // dans « Passages difficiles »).
    await semer(page, { eau: "", eauNiveau1: true });
    await yAller(page);
    await page.click(BOUTON);
    await attendre(page, function () { return !!document.getElementById("kta-iti-alt-fenetre"); }, 5000);
    const zl = await page.evaluate(function () {
      return Array.from(document.querySelectorAll("#kta-iti-alt-fenetre [data-iti-alt-zone]")).map(function (c) {
        return c.getAttribute("data-iti-alt-zone"); });
    });
    verifier(zl.indexOf("eau") < 0 && zl.indexOf("pente") >= 0,
      "zones du plan (calque, niveau 1 compris) listées dans « Zones à éviter », sans l'eau (pas de doublon)", zl);
    await page.click('#kta-iti-alt-fenetre [data-iti-alt-fen="annuler"]');
    await prefs(page, { zones: [] });

    // Comparé depuis la position sur le trajet (5 m après le départ, avant le carrefour), la partie faite gardée.
    await semer(page, { chatiere: true });
    await yAller(page);
    await page.evaluate(function () {
      const o = window.__ia;
      window.__iaPos = { x: o.x + 5 * o.e, y: o.y };
      window.ItiGuidage.onPosition(window.__iaPos);
    });
    s = await comparerAvec(page, ["eviterChatieres"]);
    const ici = await page.evaluate(function () {
      const tr = window.ItiAlternative.trace(), e = window.__ia.e;
      let l = 0; if (tr) for (let i = 1; i < tr.points.length; i++) l += Math.hypot(tr.points[i].x - tr.points[i - 1].x, tr.points[i].y - tr.points[i - 1].y);
      return { alt: Math.round(l / e), depuis: window.ItiAlternative.etat().depuis };
    });
    verifier(s.comparaison && ici.depuis === "ici" && ici.alt === 170 && Math.abs(s.cmp.dDistM - 50) < 0.05,
      "depuis la position (5 m) : comparé de là, partie faite gardée (170 m, +50 m)", { s: s, ici: ici });
    await page.click('#kta-iti-alt-bandeau [data-iti-alt="prendre"]');
    await page.waitForTimeout(500);
    L = await longueur(page);
    verifier(L === 170, "Prendre depuis la position : l'itinéraire passe par le nord (170 m)", L);
    await prefs(page, { eviterChatieres: false });
    await semer(page, { chatiere: false });
    await yAller(page);
    await page.evaluate(function () {
      const o = window.__ia;
      window.__iaPos = { x: o.x + 5 * o.e, y: o.y };
      window.ItiGuidage.onPosition(window.__iaPos);
    });
    s = await comparerAvec(page, ["eviterChatieres"]);
    verifier(!s.comparaison && s.depuis === "ici" && s.message === await page.evaluate(function () { return window.I18n.t("iti.alt.rienNeChange"); }),
      "depuis la position, rien à éviter : « rien ne change » (même trajet reconnu)", s);
    await page.click('#kta-iti-alt-bandeau [data-iti-alt="ok"]').catch(function () {});
    await prefs(page, { eviterChatieres: false });

    // ── Pastille de secours : bandeau absent (guidage coupé, position inconnue) juste après « Y aller » ──
    await semer(page, { chatiere: true });
    await page.evaluate(function () { window.ItiGuidage.setPref("jamais"); });
    await yAller(page);
    let pa = await geo();
    const pastGeo = await page.evaluate(function () {
      const p = document.getElementById("kta-guid-pastille");
      const r = p ? p.getBoundingClientRect() : null, x = p && p.querySelector(".kta-guid-fermer");
      const rx = x ? x.getBoundingClientRect() : null;
      return r ? { t: Math.round(r.top), b: Math.round(r.bottom), l: Math.round(r.left), r: Math.round(r.right), h: Math.round(r.height),
        texte: p.textContent.trim(), attendu: window.I18n.t("iti.alt.btn"),
        croix: rx ? { w: Math.round(rx.width), h: Math.round(rx.height), droite: rx.right >= r.right - 4, ico: !!x.querySelector(".kta-ico-x"),
          nom: x.getAttribute("aria-label"), attendu: window.I18n.t("guid.pastille.fermer") } : null } : null;
    });
    verifier(!pa.bandeau && pa.pastille && pastGeo && pastGeo.h >= 32 && pastGeo.t < 140 && pastGeo.l >= 0 && pastGeo.r <= pa.w &&
      pastGeo.texte === pastGeo.attendu, "guidage coupé : pastille « " + (pastGeo && pastGeo.texte) + " » en haut (≥ 32 px)", { pa: pa, g: pastGeo });
    const cx = pastGeo && pastGeo.croix;
    verifier(!!cx && cx.w >= 32 && cx.h >= 32 && cx.droite && cx.ico && cx.nom === cx.attendu,
      "pastille : croix à droite (icône x, ≥ 32 px, « " + (cx && cx.nom) + " »)", pastGeo);
    // Les toasts du haut (passent devant, quelques secondes) : retirés pour la capture seulement.
    await page.evaluate(function () { document.querySelectorAll(".kta-toast").forEach(function (t) { t.remove(); }); });
    await capture(page, "a10-pastille-390");
    await page.click("#kta-guid-pastille .kta-guid-pastille-ouvrir");
    await attendre(page, function () { return !!document.getElementById("kta-iti-alt-fenetre"); }, 5000).catch(function () {});
    const fp = await page.evaluate(function () {
      return { fen: !!document.getElementById("kta-iti-alt-fenetre"), pastille: document.getElementById("kta-guid-pastille").style.display !== "none" };
    });
    verifier(fp.fen && !fp.pastille, "toucher la pastille : la fenêtre des évitements, pastille rangée", fp);
    // Comparer puis Garder : l'autre reste dessiné, la pastille revient allumée ; sa croix efface pastille + autre.
    await page.click('#kta-iti-alt-fenetre [data-iti-alt-passage="eviterChatieres"]');
    await page.click('#kta-iti-alt-fenetre [data-iti-alt-fen="comparer"]');
    await attendre(page, function () { return window.ItiAlternative.etat().comparaison; }, 15000).catch(function () {});
    await page.click('#kta-iti-alt-bandeau [data-iti-alt="garder"]');
    await page.waitForTimeout(400);
    d = await dessin(page);
    pa = await geo();
    verifier(d.proprio === "retenu" && Math.abs(d.m - 110) < 0.5 && pa.pastille && d.pastilleAllumee && !pa.bandeau,
      "guidage coupé, après Garder : pastille revenue allumée, l'autre dessiné (" + d.m + " m)", { d: d, pa: pa });
    await page.evaluate(function () { document.querySelectorAll(".kta-toast").forEach(function (t) { t.remove(); }); });
    await capture(page, "a10b-pastille-allumee-390");
    // Allumée : le liseré et le fond suivent la pilule, croix comprise ; rien de rectangulaire sur le bouton.
    const fp1 = await formeAllumee(page);
    verifier(!!fp1.pastille && fp1.pastille.bord === fp1.accent && fp1.pastille.lisere === "solid " + fp1.accent &&
      fp1.pastille.ombreBouton === "none" && fp1.pastille.fondBouton === "rgba(0, 0, 0, 0)" &&
      fp1.pastille.rayonBouton > 100 && fp1.pastille.rayonCroix > 100 && fp1.pastille.filetCroix === "solid",
      "pastille allumée : liseré doré sur la pilule entière, aucun liseré ni fond sur le bouton, filet discret avant la croix",
      fp1);
    // Focus clavier (Tab / Maj+Tab depuis l'autre bouton : WebKit ne montre pas :focus-visible sur un focus posé par
    // le script après un clic) : anneau --kta-focus en retrait sur chaque bouton de la pastille.
    for (const c of [[".kta-guid-pastille-ouvrir", ".kta-guid-fermer", "Shift+Tab"],
      [".kta-guid-fermer", ".kta-guid-pastille-ouvrir", "Tab"]]) {
      const cible = c[0];
      await page.evaluate(function (d) { document.querySelector("#kta-guid-pastille " + d).focus(); }, c[1]);
      await page.keyboard.press(c[2]);
      const ff = await formeAllumee(page);
      verifier(!!ff.focusEl && ff.focusEl.visible && ff.focusEl.outline === "solid " + ff.focus && ff.focusEl.retrait === "-3px",
        "pastille, focus clavier sur " + cible + " : anneau --kta-focus en retrait (non rogné)", ff.focusEl);
      if (cible === ".kta-guid-pastille-ouvrir") await capture(page, "a10c-pastille-focus-390");
    }
    await page.evaluate(function () { document.activeElement.blur(); });
    // Thème clair : mêmes règles, jetons du thème clair.
    await page.evaluate(function () {
      document.documentElement.classList.add("kta-theme-light"); document.body.classList.add("kta-theme-light");
    });
    await page.waitForTimeout(200);
    await capture(page, "a10d-pastille-allumee-clair-390");
    const fp2 = await formeAllumee(page);
    await page.evaluate(function () {
      document.documentElement.classList.remove("kta-theme-light"); document.body.classList.remove("kta-theme-light");
    });
    verifier(!!fp2.pastille && fp2.pastille.bord === fp2.accent && fp2.pastille.ombreBouton === "none",
      "pastille allumée, thème clair : liseré au doré du thème clair sur la pilule", fp2);
    await page.click("#kta-guid-pastille .kta-guid-fermer");
    await page.waitForTimeout(300);
    d = await dessin(page);
    pa = await geo();
    L = await longueur(page);
    const prefG = await page.evaluate(function () { return window.ItiGuidage.getPref(); });
    verifier(!pa.pastille && !d.proprio && d.n === 0 && L === 120 && prefG === "jamais",
      "croix de la pastille : pastille et autre itinéraire effacés, itinéraire et réglage du guidage inchangés", { d: d, pa: pa, L: L, prefG: prefG });
    await page.evaluate(function () { window.ItiGuidage.rafraichir(); });
    await page.waitForTimeout(300);
    pa = await geo();
    verifier(!pa.pastille, "pastille écartée : ne revient pas pour cet itinéraire", pa);
    await yAller(page);
    pa = await geo();
    verifier(pa.pastille, "nouveau « Y aller » : la pastille revient", pa);
    await page.evaluate(function () { window.ItiGuidage.setPref("auto"); window.__iaSansPos = true; });
    await yAller(page);
    pa = await geo();
    verifier(!pa.bandeau && pa.pastille, "position inconnue : pastille présente, pas de bandeau", pa);
    await page.evaluate(function () { window.__iaSansPos = false; window.__iaPos = { x: window.__ia.x, y: window.__ia.y }; window.ItiGuidage.rafraichir(); });
    await page.waitForTimeout(300);
    pa = await geo();
    verifier(pa.bandeau && pa.bouton && !pa.pastille, "position connue : le bandeau revient avec son bouton, la pastille s'efface", pa);

    // Urgence : ni bouton, ni pastille, ni bandeau en bas.
    await yAller(page, true);
    pa = await geo();
    verifier(pa.bandeau && !pa.bouton && !pa.pastille && !pa.bas, "sortie d'urgence : ni bouton Évitements, ni pastille, rien en bas", pa);
    await page.evaluate(function () { window.ItiGuidage.setPref("jamais"); });
    await yAller(page, true);
    pa = await geo();
    verifier(!pa.pastille, "sortie d'urgence, guidage coupé : pas de pastille", pa);
    await page.evaluate(function () { window.ItiGuidage.setPref("auto"); });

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
          altM: Math.round(st.itiAlternatifM * 10) / 10, actions: st.bandeau && st.bandeau.actions, affiche: st.bandeau && st.bandeau.affiche };
      });
      const d2 = await dessin(page);
      verifier(v3.alt > 0 && v3.iti > 0, "vue 3D : itinéraire et pointillé de l'autre sortie dessinés", v3);
      verifier(d2.m > 50 && d2.m < 125 && Math.abs(v3.altM - d2.m) < 0.5,
        "autre sortie : seul l'écart dessiné, carte " + d2.m + " m = ruban 3D " + v3.altM + " m", { v3: v3, d2: d2 });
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
    await marcher(0, 20);
    await attendre(page, function () { return !!window.ItiAlternative.trace(); }, 15000).catch(function () {});
    await marcher(20, 70);
    b = await lireB();
    verifier(!b.bouton && !b.trace, "carrefour passé : proposition et pointillé retirés", b);

    // Eau, aucune case cochée : une eau PROFONDE fait toujours proposer l'autre sortie ; genoux-cuisses, non.
    for (const cas of [{ cran: "profonde", propose: true }, { cran: "genoux", propose: false }]) {
      await prefs(page, { eviterEauCrans: [] });
      await semer(page, { eau: cas.cran });
      await yAller(page);
      await page.evaluate(function () {
        const c = document.querySelector('#kta-iti-eau-fenetre [data-iti-eau="continuer"]'); if (c) c.click();
      });
      await marcher(0, 30);
      if (cas.propose) {
        await attendre(page, function () { return !!document.querySelector('#kta-guid-bandeau [data-guid-action="alternative"]'); }, 15000)
          .catch(function () {});
      } else {
        await page.waitForTimeout(2500);
      }
      await marcher(30, 45);
      b = await lireB();
      verifier(cas.propose ? (!!b.bouton && b.trace === "carrefour") : (!b.bouton && !b.trace),
        "eau " + cas.cran + " après le carrefour, aucune case cochée : " + (cas.propose ? "autre sortie proposée"
          : "rien de proposé"), b);
    }

    // Sans obstacle : examiné, rien de proposé.
    await semer(page, { chatiere: false });
    await yAller(page);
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
    const v3a = { bandeau: await dessus("#kta-vue3d " + BOUTON) };
    await capture(page, "a7-vue3d-bandeau-390");
    await page.click("#kta-vue3d " + BOUTON);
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
    v3a.altM = await page.evaluate(function () { return Math.round(window.KtaVue3D.etat().itiAlternatifM * 10) / 10; });
    verifier(Math.abs(v3a.altM - 110) < 0.5, "vue 3D : le ruban magenta ne couvre que l'écart (" + v3a.altM + " m sur 170)", v3a);
    v3a.choix = await dessus('#kta-iti-alt-bandeau [data-iti-alt="prendre"]');
    await capture(page, "a8-vue3d-comparaison-390");
    verifier(v3a.bandeau && v3a.fenetre && v3a.choix && v3a.ruban > 0,
      "vue 3D : bouton sous la croix du bandeau, fenêtre et choix au premier plan, autre trajet en tirets dans la scène", v3a);
    await page.click('#kta-iti-alt-bandeau [data-iti-alt="garder"]').catch(function () {});
    await page.waitForTimeout(1200);
    const g3 = await page.evaluate(function () {
      return { proprio: (window.ItiAlternative.trace() || {}).proprio, altM: Math.round(window.KtaVue3D.etat().itiAlternatifM * 10) / 10,
        allume: (document.querySelector("#kta-vue3d .kta-guid-evitements") || { getAttribute: function () { return ""; } })
          .getAttribute("aria-pressed") === "true" };
    });
    verifier(g3.proprio === "retenu" && Math.abs(g3.altM - 110) < 0.5 && g3.allume,
      "vue 3D, après Garder : l'autre reste en tirets sur son seul écart (" + g3.altM + " m), bouton allumé", g3);
    // Vue d'en haut (Édition, celle de l'ouverture) reculée : les deux trajets ensemble pour la capture.
    await page.evaluate(function () { window.KtaVue3D.zoomer(2); });
    await page.waitForTimeout(1500);
    await capture(page, "a8b-vue3d-autre-garde-dessus-390");
    await page.evaluate(function () { window.KtaVue3D.zoomer(0.5); });
    await page.waitForTimeout(600);
    // Vue 3D, guidage coupé : la pastille, dans la vue et au premier plan.
    await page.evaluate(function () { window.ItiGuidage.setPref("jamais"); });
    await yAller(page);
    await page.waitForTimeout(1200);
    const p3 = { dans: await page.evaluate(function () { return !!document.querySelector("#kta-vue3d #kta-guid-pastille"); }),
      dessus: await dessus("#kta-guid-pastille") };
    await capture(page, "a11-vue3d-pastille-390");
    verifier(p3.dans && p3.dessus, "vue 3D, guidage coupé : pastille dans la vue, au premier plan", p3);
    await page.evaluate(function () { window.ItiGuidage.setPref("auto"); });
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
      // Une tâche longue venue d'ailleurs (poste occupé, ramasse-miettes) tombe une fois sur six : rejoué, trois fois au
      // plus. Un vrai blocage revient à chaque essai.
      const cdp = await ctx.newCDPSession(page);
      let cout = null;
      for (let essai = 1; essai <= 3 && (!cout || cout.nbSup50 > 0); essai++) {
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
        });
        await page.waitForTimeout(4000);
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
        cout = await page.evaluate(async function () {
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
          // Coût des écarts dessinés (ItiAlternative.ecarts, refait à chaque montrer), au même ralentissement.
          const tr = window.ItiAlternative.trace(), it = window.getRoads().find(function (r) { return r.type === "itinerary"; });
          const te = performance.now();
          if (tr && it) window.ItiAlternative.ecarts(tr.points, it.points);
          const ecartsMs = Math.round(performance.now() - te);
          return { prop: prop, delaiMs: delaiMs, ecartsMs: ecartsMs, plusLongue: longues.length ? Math.max.apply(null, longues) : 0,
            nbSup50: longues.filter(function (d) { return d > 50; }).length, examens: ia.examens - avant,
            tranches: ia.tranches };
        });
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
        console.log("  ℹ️ " + JSON.stringify(cout));
      }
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
