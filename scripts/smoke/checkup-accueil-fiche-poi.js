#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-accueil-fiche-poi.js — fiche d'un POI sur la carte de l'accueil : description, photos, ouvrir le plan
// =====================================================================
// Plan serveur fictif multi-niveau servi par interception (index, plan-config, calque de POI, image ; rien lu dans
// data/), calage fictif en mer, deux photos fictives déposées pour le point (IndexedDB des photos, par son uid).
// Joué sous chaque moteur (KTA_MOTEURS, Chromium et WebKit par défaut), écran de 1024 px puis téléphone (390 px,
// tactile) :
//   - thème clair puis sombre à chaud depuis l'accueil (ThemeManager.setTheme) : aucune erreur de page ;
//   - fiche de l'accueil : description entière (rien de tronqué, retours à la ligne gardés), tag et niveau, ligne
//     GPS, les deux photos du point (images chargées), rien de coupé ; description plus haute que la carte : sans
//     défiler, titre, croix et bouton « Ouvrir le plan sur ce point » visibles dans la bulle ET la carte (ou l'écran,
//     fenêtre), seul le corps défile ;
//   - téléphone : case « fiches dans une fenêtre » cochée → fiche dans la fenêtre floutée (croix en haut à droite),
//     décochée → bulle sur la carte ;
//   - le bouton ouvre le plan, centré sur le point, son niveau (−1) actif et SA fiche du plan ouverte (bouton
//     « Y aller » : la fiche du plan, pas celle de l'accueil) — en fenêtre au téléphone avec la case (elle y défile
//     entière) ; en bulle (écran large), hauteur bornée comme à l'accueil : titre, croix et actions visibles sans
//     défiler, seul le corps défile, le point reste à l'écran ; au téléphone, case décochée, la même bulle bornée.
// Usage : node scripts/smoke/checkup-accueil-fiche-poi.js (SMOKE_PORT pour une copie de travail ; KTA_AFP_CAPTURES=
// <dossier> pour des captures ; KTA_AFP_AVANT=1 : captures seulement, sur un arbre sans la fiche complète)
// Code : js/osmHomePreview.js > _fichePoiHtml, js/utils.js > ktaFichePointTeteHtml, js/fichePleinEcran.js > borner,
// js/interPlanLinks.js > goTo ·
// doc : vue-osm.md § Fiche d'un POI
// =====================================================================
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { moteurs, lancerPersistant } = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const CAPTURES = process.env.KTA_AFP_CAPTURES || "";
const AVANT = process.env.KTA_AFP_AVANT === "1";
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1",
  "myktamap_osm_view_opt_in": "1"
};
const LS_FICHE = "myktamap_fiche_plein_ecran_v1";
// PNG 1 × 1 gris neutre (fonds de carte, image du plan) : rien de sortant.
const PNG_1PX = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN4xrAFAANqAZsvHqYeAAAAAElFTkSuQmCC",
  "base64");

const ID = "fictif-fiche-accueil";
const W = 2000, H = 1200;
const DESC = "Première ligne de l'essai.\nDeuxième ligne, longue, pour vérifier que rien n'est tronqué :" +
  " mot".repeat(400) + " fin de la deuxième.\nTroisième ligne.";   // plus haute que la carte et que la fenêtre
const POI = [
  { nom: "P-fiche", uid: "pt_afp_fiche", x: 1300, y: 700, level: -1, tags: ["info"], description: DESC },
  { nom: "P-voisin", uid: "pt_afp_voisin", x: 600, y: 400, level: 0, tags: ["danger"], description: "" }
];
const CIBLE = POI[0];

const problemes = [];
let _prefixe = "";
function pb(m) { problemes.push(_prefixe + m); console.log("  ❌ " + m); }
function ok(m) { console.log("  ✅ " + m); }
function inf(m) { console.log("  •  " + m); }
function verif(lib, cond, detail) {
  if (AVANT) return;
  if (cond) ok(lib); else pb(lib + (detail !== undefined ? " — " + JSON.stringify(detail) : ""));
}

async function capture(page, nom) {
  if (!CAPTURES) return;
  fs.mkdirSync(CAPTURES, { recursive: true });
  await page.screenshot({ path: path.join(CAPTURES, (AVANT ? "avant-" : "apres-") +
    _prefixe.replace(/[^\w]+/g, "-") + nom + ".png") });
}
// Même vue en thème clair, puis retour au sombre (themeManager.js > setTheme, écouteurs compris).
async function captureClair(page, nom) {
  if (!CAPTURES) return;
  await page.evaluate(function () { window.ThemeManager.setTheme("light"); });
  await page.waitForTimeout(300);
  await capture(page, nom + "-clair");
  await page.evaluate(function () { window.ThemeManager.setTheme("dark"); });
}

// Point du plan vu à l'écran : dans la fenêtre du navigateur, sous l'en-tête et au-dessus de la barre d'état (la carte
// du plan descend sous elles : ses bords cachés ne comptent pas), à 10 px des bords au moins.
function pointVu(a) {
  const rc = window.map.getContainer().getBoundingClientRect();
  const p = window.map.latLngToContainerPoint(window.convertCoord(a.x, a.y));
  const x = rc.left + p.x, y = rc.top + p.y;
  const barre = document.querySelector(".kta-refonte-statusbar"), rb = barre && barre.getBoundingClientRect();
  const bas = Math.min(window.innerHeight, rb && rb.height > 0 ? rb.top : Infinity);
  return x >= Math.max(0, rc.left) + 10 && x <= Math.min(window.innerWidth, rc.right) - 10 &&
    y >= Math.max(0, rc.top) + 10 && y <= bas - 10;
}

// Fiche du plan du point cible rouverte sur la carte du plan (marqueur trouvé à ses coordonnées).
function ouvrirFichePlan(a) {
  const ll = window.convertCoord(a.x, a.y);
  let mk = null;
  window.map.eachLayer(function (l) {
    if (!mk && l instanceof window.L.Marker && l.getPopup && l.getPopup() && l.getLatLng &&
      l.getLatLng().equals(window.L.latLng(ll[0], ll[1]))) mk = l;
  });
  if (!mk) return false;
  window.map.closePopup();
  window.map.setView(mk.getLatLng(), window.map.getZoom(), { animate: false });
  mk.openPopup();
  return true;
}

function configDe() {
  return {
    plan: { name: "Plan fictif de la fiche d'accueil", version: "V1", imageWidth: W, imageHeight: H,
            baseImage: "data/base.png", multiLevel: true },
    dataLayers: [{ id: "poi", label: "Points fictifs", file: "data/poi.json", visible: true }],
    tracking: { startX: W / 2, startY: H / 2, scale: 5 }
  };
}

async function routes(ctx) {
  await ctx.route("**/*", function (route) {
    const url = new URL(route.request().url());
    if (url.hostname !== "127.0.0.1") return route.fulfill({ status: 200, contentType: "image/png", body: PNG_1PX });
    const p = url.pathname;
    if (p === "/data/index.json") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ plans: [
        { id: ID, path: "data/" + ID, name: "Plan fictif de la fiche d'accueil", multiLevel: true }] }) });
    }
    if (p.indexOf("/data/" + ID + "/") === 0) {
      const f = p.slice(("/data/" + ID + "/").length);
      if (f === "plan-config.json") {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(configDe()) });
      }
      if (f === "data/poi.json") {
        const data = POI.map(function (q) {
          return { id: q.nom, uid: q.uid, nom: q.nom, x: q.x, y: q.y, level: q.level, tags: q.tags,
                   description: q.description };
        });
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: data }) });
      }
      return route.fulfill({ status: 200, contentType: "image/png", body: PNG_1PX });
    }
    return route.continue();
  });
}

// Fiche visible (bulle ou fenêtre du téléphone) : contenu, place, photos, bouton.
function lireFiche() {
  const vis = function (el) { return !!el && el.getClientRects().length > 0; };
  const fiches = Array.prototype.filter.call(document.querySelectorAll(".kta-popup-point"), vis);
  if (!fiches.length) return { fiche: false };
  const f = fiches[fiches.length - 1];
  const fen = f.closest(".kta-fiche-modale");
  const desc = f.querySelector(".kta-popup-desc");
  const lh = desc ? parseFloat(getComputedStyle(desc).lineHeight) || 16 : 16;
  const minis = Array.prototype.slice.call(f.querySelectorAll("img.kta-popup-photo-mini"));
  const bouton = f.querySelector("[data-kta-ouvrir-plan]");
  const rb = bouton ? bouton.getBoundingClientRect() : null;
  const boite = fen ? fen.querySelector(".kta-fiche-modale-boite") : f.closest(".leaflet-popup");
  const rbo = boite ? boite.getBoundingClientRect() : null;
  const croix = fen ? fen.querySelector(".kta-fiche-modale-fermer") : null;
  const rc = croix ? croix.getBoundingClientRect() : null;
  // Texte de la description sans le bouton de lecture (icône seule).
  let texteDesc = null;
  if (desc) {
    const cl = desc.cloneNode(true);
    cl.querySelectorAll("button").forEach(function (b) { b.remove(); });
    texteDesc = cl.textContent;
  }
  // Rien qui dépasse le bord droit de la fiche (texte, photos, boutons).
  const rf = f.getBoundingClientRect();
  const deborde = Array.prototype.filter.call(f.querySelectorAll("*"), function (x) {
    const r = x.getBoundingClientRect();
    return r.width > 0 && (r.right > rf.right + 1 || r.left < rf.left - 1);
  }).map(function (x) { return x.tagName + "." + String(x.className && x.className.baseVal !== undefined ? x.className.baseVal : x.className); })
    .slice(0, 4);
  return {
    fiche: true,
    fenetre: !!fen,
    nom: (f.querySelector("b") || {}).textContent || "",
    desc: texteDesc,
    whiteSpace: desc ? getComputedStyle(desc).whiteSpace : null,
    lignesDesc: desc ? Math.round(desc.getBoundingClientRect().height / lh) : 0,
    meta: Array.prototype.map.call(f.querySelectorAll(".kta-popup-desc"), function (x) { return x.textContent.trim(); }),
    gps: !!f.querySelector(".kta-popup-gps"),
    photos: minis.length,
    photosChargees: minis.filter(function (i) { return i.complete && i.naturalWidth > 0; }).length,
    bouton: !!bouton,
    boutonTexte: bouton ? bouton.textContent.trim() : "",
    boutonHaut: rb ? Math.round(rb.height) : 0,
    boutonDedans: !!rb && !!rbo && rb.left >= rbo.left - 1 && rb.right <= rbo.right + 1 &&
      rb.right <= window.innerWidth + 1 && rb.left >= -1,
    boiteDansEcran: !!rbo && rbo.left >= -1 && rbo.right <= window.innerWidth + 1,
    hautDansEcran: !!rbo && rbo.top >= -1 && rbo.bottom <= window.innerHeight + 1,
    croixHautDroite: !!rc && !!rbo && rc.right >= rbo.right - 40 && rc.top <= rbo.top + 40,
    deborde: deborde.length ? deborde : null,
    aller: !!f.querySelector(".kta-popup-btn-aller"),
    vu: (function () {
      // Sans défiler : bouton, titre et croix dans la zone visible — la bulle ET la carte de l'accueil (bulle), l'écran
      // (fenêtre). Le corps défile seul.
      const r = function (x) { return x ? x.getBoundingClientRect() : null; };
      let z = fen ? { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
        : r(f.closest(".leaflet-popup-content-wrapper"));
      const carte = !fen && f.closest("#ktaOsmHomeMap");
      if (z && carte) {
        const c = r(carte);
        z = { left: Math.max(z.left, c.left), top: Math.max(z.top, c.top), right: Math.min(z.right, c.right),
              bottom: Math.min(z.bottom, c.bottom) };
      }
      const dans = function (x) {
        const q = r(x);
        return !!q && !!z && q.width > 0 && q.left >= z.left - 1 && q.right <= z.right + 1 && q.top >= z.top - 1 &&
          q.bottom <= z.bottom + 1;
      };
      const corps = f.querySelector("[data-kta-fiche-corps]");
      return {
        bouton: dans(bouton),
        titre: dans(fen ? fen.querySelector(".kta-fiche-modale-titre") : f.querySelector("b")),
        croix: dans(fen ? croix : (f.closest(".leaflet-popup") || document).querySelector(".leaflet-popup-close-button")),
        corpsDefile: !!corps && corps.scrollHeight > corps.clientHeight + 1,
        zone: z ? [z.left, z.top, z.right, z.bottom].map(Math.round) : null,
        rectBouton: bouton ? (function (q) { return [q.left, q.top, q.right, q.bottom].map(Math.round); })(r(bouton)) : null,
        toutDefile: !!f.closest(".leaflet-popup-content") &&
          f.closest(".leaflet-popup-content").scrollHeight > f.closest(".leaflet-popup-content").clientHeight + 1
      };
    })(),
    // Fiche du plan : chaque bouton d'action dans la bulle ET la carte du plan (écran pour la fenêtre), corps borné ou non.
    vuPlan: (function () {
      const btns = Array.prototype.slice.call(f.querySelectorAll(".kta-popup-actions .kta-popup-btn"));
      const z0 = fen ? { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
        : f.closest(".leaflet-popup-content-wrapper").getBoundingClientRect();
      const carte = !fen && window.map && window.map.getContainer && window.map.getContainer().getBoundingClientRect();
      const z = carte ? { left: Math.max(z0.left, carte.left), top: Math.max(z0.top, carte.top),
        right: Math.min(z0.right, carte.right), bottom: Math.min(z0.bottom, carte.bottom) } : z0;
      const hors = btns.filter(function (b) {
        const q = b.getBoundingClientRect();
        return !(q.width > 0 && q.left >= z.left - 1 && q.right <= z.right + 1 && q.top >= z.top - 1 &&
          q.bottom <= z.bottom + 1);
      });
      const corps = f.querySelector("[data-kta-fiche-corps]");
      return { actions: btns.length, actionsVues: btns.length > 0 && !hors.length,
               hors: hors.map(function (b) { return b.className; }).slice(0, 4),
               corpsBorne: !!corps && !!corps.style.maxHeight };
    })()
  };
}

async function ouvrirFicheAccueil(page) {
  await attendre(page, function () {
    const m = window.__afpAcc;
    let trouve = false;
    if (m) m.eachLayer(function (l) {
      const c = l.getPopup && l.getPopup() && l.getPopup().getContent();
      if (typeof c === "string" && c.indexOf("P-fiche") >= 0) trouve = true;
    });
    return trouve;
  }, 30000).catch(function () {});
  return page.evaluate(function () {
    const m = window.__afpAcc;
    let mk = null;
    if (m) m.eachLayer(function (l) {
      const c = l.getPopup && l.getPopup() && l.getPopup().getContent();
      if (typeof c === "string" && c.indexOf("P-fiche") >= 0) mk = l;
    });
    if (!mk) return false;
    m.closePopup();
    m.setView(mk.getLatLng(), 17, { animate: false });
    mk.openPopup();
    return true;
  });
}

// 🩸 Profil PERSISTANT : WebKit refuse un Blob en IndexedDB (les photos) dans un contexte éphémère.
async function jouer(ctx, moteur, vp, telephone) {
  _prefixe = "[" + moteur + " " + vp.width + "] ";
  console.log("\n══ " + _prefixe + "══");
  await routes(ctx);
  const page = await ctx.newPage();
  const erreurs = [];
  page.on("pageerror", function (e) { erreurs.push(String(e)); });
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { if (localStorage.getItem(k) === null) localStorage.setItem(k, ls[k]); } catch (e) {} }
    const iv = setInterval(function () {
      if (!window.L || !L.Map) return;
      clearInterval(iv);
      L.Map.addInitHook(function () { if (this.getContainer().id === "ktaOsmHomeMap") window.__afpAcc = this; });
    }, 5);
  }, LS_PREGATES);

  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#splashOverlay", { state: "detached", timeout: 25000 }).catch(function () {});
  await attendre(page, function () { return !!window.PlanRegistry && (window.PlanRegistry.getAll() || []).length >= 1; },
    30000);
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });

  // Calage fictif, photos fictives du point (rangées sous son uid, comme une photo prise dans le plan).
  const rid = await page.evaluate(async function (a) {
    const r = (window.PlanRegistry.getAll() || []).find(function (x) { return x.id === a.id || x.id === "server_" + a.id; });
    if (!r) return null;
    window.KmzExport.setCalibration(r.id, {
      pointA: { x: 0, y: 0, lat: 0.004, lng: 0.001 },
      pointB: { x: 1000, y: 1000, lat: 0.004 - 1000 * 2e-6, lng: 0.001 + 1000 * 2e-6 }
    });
    const blob = function (teinte) {
      return new Promise(function (res) {
        const c = document.createElement("canvas");
        c.width = 32; c.height = 32;
        const g = c.getContext("2d");
        g.fillStyle = teinte; g.fillRect(0, 0, 32, 32);
        c.toBlob(res, "image/png");
      });
    };
    await window.MyKTAMapPhotos.init();
    const ids = ["afp00001", "afp00002"], teintes = ["#3a6", "#36a"];
    for (let i = 0; i < ids.length; i++) {
      const b = await blob(teintes[i]);
      await window.MyKTAMapPhotos.restorePhoto({ id: ids[i], planId: r.id, pointId: a.uid, blob: b, mime: "image/png",
        size: b.size }, { source: "import" });
    }
    window.OsmHomePreview.refresh();
    window.OsmHomePreview.selectPlan(r.id);
    return r.id;
  }, { id: ID, uid: CIBLE.uid });
  if (!rid) { pb("plan fictif absent du registre"); return; }

  // ── 0. thème changé à chaud depuis l'accueil (commande vocale « thème clair ») : aucun écouteur ne suppose une carte
  // du plan (window.map y est l'élément #map) ──
  console.log("— thème clair puis sombre depuis l'accueil —");
  const avantTheme = erreurs.length;
  const themes = await page.evaluate(async function () {
    const T = window.ThemeManager, vus = [];
    for (const t of ["light", "dark"]) {
      T.setTheme(t);
      await new Promise(function (r) { setTimeout(r, 400); });
      vus.push(T.getCurrent() + ":" + document.documentElement.classList.contains("kta-theme-light"));
    }
    return { vus: vus, carte: !!(window.map && window.L && window.map instanceof window.L.Map) };
  });
  verif("setTheme clair puis sombre à l'accueil : thème appliqué, aucune erreur de page",
    themes.vus.join() === "light:true,dark:false" && !themes.carte && erreurs.length === avantTheme,
    { themes: themes, erreurs: erreurs.slice(avantTheme, avantTheme + 3) });

  // ── 1. fiche de l'accueil ──
  const cas = telephone ? [{ lib: "case cochée", v: "1" }, { lib: "case décochée", v: "0" }] : [{ lib: "", v: null }];
  for (const c of cas) {
    console.log("— fiche de l'accueil" + (c.lib ? " (" + c.lib + ")" : "") + " —");
    if (c.v !== null) await page.evaluate(function (a) { localStorage.setItem(a[0], a[1]); }, [LS_FICHE, c.v]);
    if (!(await ouvrirFicheAccueil(page))) { pb("marqueur du POI introuvable sur la carte de l'accueil"); continue; }
    await page.waitForTimeout(900);
    const f = await page.evaluate(lireFiche);
    if (!f.fiche) { pb("fiche de l'accueil introuvable"); continue; }
    await capture(page, "accueil" + (c.v === null ? "" : (c.v === "1" ? "-fenetre" : "-bulle")));
    await captureClair(page, "accueil" + (c.v === null ? "" : (c.v === "1" ? "-fenetre" : "-bulle")));
    verif("description entière, retours à la ligne gardés (" + f.lignesDesc + " lignes)",
      f.desc === DESC && f.whiteSpace === "pre-line" && f.lignesDesc >= 4, { desc: f.desc && f.desc.slice(0, 60), ws: f.whiteSpace });
    verif("tag et niveau du point sous la description", f.meta.some(function (m) { return /^info\b/.test(m) && /-1/.test(m); }),
      f.meta.slice(1));
    verif("ligne GPS", f.gps);
    verif("les deux photos du point, images chargées", f.photos === 2 && f.photosChargees === 2,
      { photos: f.photos, chargees: f.photosChargees });
    verif("bouton « " + f.boutonTexte + " » dans la fiche, à l'écran (" + f.boutonHaut + " px)",
      f.bouton && f.boutonDedans && f.boutonHaut >= 28, f);
    verif("sans défiler : bouton, titre et croix visibles, seul le corps défile (longue description)",
      f.vu.bouton && f.vu.titre && f.vu.croix && f.vu.corpsDefile && !f.vu.toutDefile, f.vu);
    verif("fiche dans l'écran, rien de coupé", f.boiteDansEcran && !f.deborde, { dansEcran: f.boiteDansEcran, deborde: f.deborde });
    if (c.v === "1") {
      verif("téléphone, case cochée : fiche dans la fenêtre, croix en haut à droite", f.fenetre && f.croixHautDroite, f);
    } else if (c.v === "0") {
      verif("téléphone, case décochée : bulle sur la carte", !f.fenetre, f);
    } else {
      verif("écran large : bulle sur la carte", !f.fenetre, f);
    }
  }
  if (telephone) await page.evaluate(function (a) { localStorage.setItem(a[0], a[1]); }, [LS_FICHE, "1"]);

  // ── 2. « Ouvrir le plan sur ce point » ──
  console.log("— ouvrir le plan sur ce point —");
  if (AVANT) return;
  if (!(await ouvrirFicheAccueil(page))) { pb("marqueur du POI introuvable (2e ouverture)"); return; }
  await page.waitForTimeout(600);
  await page.locator(".kta-popup-point [data-kta-ouvrir-plan]:visible").last().click();
  try {
    await attendre(page, function () {
      return window.L && window.map instanceof window.L.Map && !!window.PLAN_CONFIG && !!window.PLAN_CONFIG.plan &&
        typeof window.ktaPlanAffiche === "function" && window.ktaPlanAffiche() &&
        document.getElementById("planLoaderOverlay").style.display === "none";
    }, 90000);
  } catch (e) { pb("le plan ne s'ouvre pas"); return; }
  // Fiche ouverte juste après le recentrage ; attente au-delà des derniers différés du chargement (session, niveaux).
  await page.waitForTimeout(3800);
  const arr = await page.evaluate(function (a) {
    const c = window.map.getSize(), p = window.map.latLngToContainerPoint(window.convertCoord(a.x, a.y));
    return { plan: window._currentLoadedPlanId, niveau: window.APP_CONFIG.activeLevel,
             ecart: Math.round(Math.hypot(p.x - c.x / 2, p.y - c.y / 2)) };
  }, CIBLE);
  arr.visible = await page.evaluate(pointVu, CIBLE);
  const f2 = await page.evaluate(lireFiche);
  await capture(page, "plan-arrivee");
  await captureClair(page, "plan-arrivee");
  verif("le plan du point est ouvert", arr.plan === rid, arr);
  // Fenêtre : la carte ne bouge pas derrière, le point reste au centre. Bulle : Leaflet a décalé la carte pour la faire
  // tenir (autoPan), le point reste à l'écran.
  if (f2.fenetre) verif("carte centrée sur le point (écart " + arr.ecart + " px)", arr.ecart <= 3, arr);
  // Bulle de la fiche du PLAN : hauteur bornée comme celle de l'accueil (fichePleinEcran.js > borner), la longue
  // description défile seule, l'autoPan garde le point à l'écran.
  if (!f2.fenetre) {
    verif("carte centrée sur le point puis décalée pour la bulle : point à l'écran (écart " + arr.ecart + " px)",
      arr.visible, arr);
    verif("bulle du plan, sans défiler : titre, croix et actions (" + f2.vuPlan.actions + ") visibles, seul le corps " +
      "défile", f2.vu.titre && f2.vu.croix && f2.vuPlan.actionsVues && f2.vu.corpsDefile && !f2.vu.toutDefile,
      { vu: f2.vu, plan: f2.vuPlan });
  } else {
    verif("fenêtre du plan : la fiche défile entière dans la fenêtre (corps non borné)", !f2.vuPlan.corpsBorne,
      f2.vuPlan);
  }
  verif("fiche du plan dans l'écran, rien de coupé", f2.boiteDansEcran && !f2.deborde && f2.hautDansEcran,
    { dansEcran: f2.boiteDansEcran, deborde: f2.deborde, haut: f2.hautDansEcran });
  verif("niveau du point (−1) actif", arr.niveau === -1, arr);
  verif("fiche du plan du point ouverte (nom, « Y aller »)", f2.fiche && f2.nom.indexOf("P-fiche") >= 0 && f2.aller, f2);
  if (telephone) verif("téléphone, case cochée : fiche du plan en fenêtre", f2.fenetre, f2);
  verif("photos dans la fiche du plan", f2.photos === 2, f2);

  // ── 3. téléphone, case décochée : la fiche du plan en bulle, bornée comme sur PC ──
  if (telephone) {
    console.log("— fiche du plan en bulle au téléphone (case décochée) —");
    await page.evaluate(function (a) { localStorage.setItem(a[0], a[1]); }, [LS_FICHE, "0"]);
    if (!(await page.evaluate(ouvrirFichePlan, CIBLE))) { pb("marqueur du point introuvable sur la carte du plan"); }
    else {
      await page.waitForTimeout(900);
      const f3 = await page.evaluate(lireFiche);
      const vis = await page.evaluate(pointVu, CIBLE);
      await capture(page, "plan-bulle");
      await captureClair(page, "plan-bulle");
      verif("téléphone, case décochée : fiche du plan en bulle", f3.fiche && !f3.fenetre, f3);
      verif("bulle du plan au téléphone, sans défiler : titre, croix et actions (" + f3.vuPlan.actions + ") visibles, " +
        "seul le corps défile", f3.vu.titre && f3.vu.croix && f3.vuPlan.actionsVues && f3.vu.corpsDefile &&
        !f3.vu.toutDefile, { vu: f3.vu, plan: f3.vuPlan });
      verif("bulle du plan au téléphone dans l'écran, point à l'écran", f3.boiteDansEcran && f3.hautDansEcran &&
        !f3.deborde && vis, { dansEcran: f3.boiteDansEcran, haut: f3.hautDansEcran, deborde: f3.deborde, point: vis });
    }
  }

  if (erreurs.length) pb("erreurs de page : " + erreurs.slice(0, 3).join(" | "));
}

(async function main() {
  try {
    for (const m of moteurs()) {
      for (const [vp, tel] of [[{ width: 1024, height: 768 }, false], [{ width: 390, height: 844 }, true]]) {
        const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "kta-afp-"));
        const ctx = await lancerPersistant(m, dossier, { viewport: vp, hasTouch: tel, serviceWorkers: "block" });
        if (!ctx) { inf(m + " absent : moteur sauté"); break; }
        try {
          await jouer(ctx, m, vp, tel);
        } catch (err) {
          pb("exception : " + (err && err.message));
        } finally {
          await ctx.close();
          try { fs.rmSync(dossier, { recursive: true, force: true }); } catch (e) { /* verrou Windows : dossier temporaire */ }
        }
      }
    }
  } finally {
    server.close();
    console.log(problemes.length ? "\n❌ " + problemes.length + " problème(s)\n  " + problemes.join("\n  ")
      : "\n✅ Fiche de l'accueil : description entière, photos, « Ouvrir le plan sur ce point » (centré, niveau, fiche)");
    process.exit(problemes.length ? 1 : 0);
  }
})();
