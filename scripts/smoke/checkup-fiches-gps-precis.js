#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-fiches-gps-precis.js — ligne GPS des fiches de point : position du point précis, trois fiches
// =====================================================================
// Relevé fictif, calage fictif en mer, POI fictifs (session et calque servi par interception) : rien de réel.
// Joué sous chaque moteur (KTA_MOTEURS, Chromium et WebKit par défaut), écran large puis téléphone (390 px).
// Vérifie la même ligne (utils.js > ktaLigneGpsHtml) dans la fiche du plan (buildPointPopupHtml), la fenêtre
// Vue OSM (osmView.js) et la carte de l'accueil (osmHomePreview.js) :
//   - POI à point précis (session, calque) : coordonnées du point précis, différentes de celles de l'icône,
//     libellé « Point précis » sur sa propre ligne ; chatière : milieu de son tracé (KtaPoiPrecis.centre) ;
//   - POI sans point précis : coordonnées de l'icône, sans libellé ;
//   - bouton copier : copie la valeur affichée (presse-papier simulé) ; rien de coupé dans la ligne ;
//   - aucune opacité sur le texte de la fiche (charte) ; plan sans calage : aucune ligne dans la fiche du plan.
// Usage : node scripts/smoke/checkup-fiches-gps-precis.js (SMOKE_PORT pour une copie de travail ;
// KTA_FG_CAPTURES=<dossier> pour des captures) · code : js/utils.js > ktaLigneGpsHtml · doc : vue-osm.md, ui.md
// § Point précis
// =====================================================================
"use strict";

const fs = require("fs");
const path = require("path");
const { moteurs, lancerMoteur } = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const CAPTURES = process.env.KTA_FG_CAPTURES || "";
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1",
  "myktamap_osm_view_opt_in": "1"
};
const PNG_TUILE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN4xrAFAANqAZsvHqYeAAAAAElFTkSuQmCC";

// POI fictifs : `vise` = où la ligne GPS doit pointer (point précis, milieu de la chatière, ou l'icône).
const CAS = [
  { nom: "Essai GPS precis", lib: "POI de session à point précis", precis: true,
    pt: { x: 1000, y: 600, tags: ["plaque"], precis: { x: 1300, y: 900 } }, vise: { x: 1300, y: 900 } },
  { nom: "Essai GPS chatiere", lib: "chatière de session", precis: true,
    pt: { x: 1600, y: 700, tags: ["chatiere"], precis: { pts: [{ x: 1500, y: 500 }, { x: 1900, y: 500 }] } },
    vise: { x: 1700, y: 500 } },
  { nom: "Essai GPS simple", lib: "POI de session sans point précis", precis: false,
    pt: { x: 400, y: 300, tags: ["default"] }, vise: { x: 400, y: 300 } },
  { nom: "Essai GPS calque", lib: "POI de calque à point précis", precis: true, calque: true,
    pt: { x: 800, y: 1000, tags: ["default"], precis: { x: 900, y: 1150 } }, vise: { x: 900, y: 1150 } }
];
// Calage fictif linéaire : lat = 0.004 − y·2e-6, lng = 0.001 + x·2e-6.
function gpsAttendu(p) { return { lat: 0.004 - p.y * 2e-6, lng: 0.001 + p.x * 2e-6 }; }

const problemes = [];
let _prefixe = "";
function pb(m) { problemes.push(_prefixe + m); console.log("  ❌ " + m); }
function ok(m) { console.log("  ✅ " + m); }
function inf(m) { console.log("  •  " + m); }
function verif(lib, cond, detail) { if (cond) ok(lib); else pb(lib + (detail !== undefined ? " — " + JSON.stringify(detail) : "")); }

async function capture(page, nom) {
  if (!CAPTURES) return;
  fs.mkdirSync(CAPTURES, { recursive: true });
  await page.screenshot({ path: path.join(CAPTURES, _prefixe.replace(/[^\w]+/g, "-") + nom + ".png") });
}

// Ligne GPS de la fiche ouverte (visible), où qu'elle soit hébergée (popup ou fenêtre du téléphone).
function lireLigne(page) {
  return page.evaluate(function () {
    const vis = function (el) { return !!el && el.getClientRects().length > 0; };
    const fiches = Array.prototype.filter.call(document.querySelectorAll(".kta-popup-point"), vis);
    if (!fiches.length) return { fiche: false };
    const f = fiches[fiches.length - 1];
    const l = f.querySelector(".kta-popup-gps");
    if (!l) return { fiche: true, ligne: false };
    const v = l.querySelector(".kta-popup-gps-val"), lib = l.querySelector(".kta-popup-gps-lib");
    const bt = l.querySelector(".kta-popup-gps-copy");
    const coupe = function (el) { return !!el && el.scrollWidth > el.clientWidth + 1; };
    const rl = l.getBoundingClientRect(), rb = bt ? bt.getBoundingClientRect() : null;
    return {
      fiche: true, ligne: true,
      val: v ? v.textContent : null,
      lib: lib ? lib.textContent : null,
      libAttendu: window.I18n.t("poi.gpsPrecis"),
      bouton: !!bt, ico: !!l.querySelector(".kta-popup-gps-icon svg"),
      coupe: coupe(v) || coupe(lib) || (!!rb && (rb.right > rl.right + 1 || rb.left < rl.left - 1)),
      libSeul: !!lib && !!v && lib.getBoundingClientRect().bottom <= v.getBoundingClientRect().top + 1,
      opacite: Array.prototype.some.call(f.querySelectorAll("[style]"), function (x) {
        return /opacity/.test(x.getAttribute("style") || "");
      })
    };
  });
}

async function verifierLigne(page, ou, cas) {
  const r = await lireLigne(page);
  if (!r.fiche) { pb(ou + " · " + cas.lib + " : fiche introuvable"); return; }
  if (!r.ligne) { pb(ou + " · " + cas.lib + " : pas de ligne GPS"); return; }
  const mm = /^([0-9.]+)° N, ([0-9.]+)° E$/.exec(r.val || "");
  const a = gpsAttendu(cas.vise), ic = gpsAttendu(cas.pt);
  const proche = function (g) { return !!mm && Math.abs(Number(mm[1]) - g.lat) <= 1.5e-5 && Math.abs(Number(mm[2]) - g.lng) <= 1.5e-5; };
  verif(ou + " · " + cas.lib + " : position " + (cas.precis ? "du point précis" : "de l'icône") + " (" + r.val + ")",
    proche(a) && r.ico && r.bouton, { attendu: a, lu: r });
  if (cas.precis) {
    verif(ou + " · " + cas.lib + " : différente de celle de l'icône", !proche(ic), { icone: ic });
    verif(ou + " · " + cas.lib + " : libellé « " + r.libAttendu + " » sur sa propre ligne",
      r.lib === r.libAttendu && r.libSeul, r);
  } else {
    verif(ou + " · " + cas.lib + " : sans libellé de point précis", r.lib === null, r);
  }
  verif(ou + " · " + cas.lib + " : rien de coupé dans la ligne", !r.coupe, r);
  verif(ou + " · " + cas.lib + " : aucune opacité sur le texte de la fiche", !r.opacite);
  await page.evaluate(function () { window.__copie = null; });
  await page.locator(".kta-popup-point .kta-popup-gps-copy:visible").last().click();
  await page.waitForTimeout(300);
  const copie = await page.evaluate(function () { return window.__copie; });
  verif(ou + " · " + cas.lib + " : le bouton copie la valeur affichée", copie === r.val, { copie: copie });
}

// Marqueur d'une carte (window[nomCarte]) dont la fiche (texte) contient `nom` : ouvert, carte centrée dessus.
async function ouvrirSurCarteOsm(page, nomCarte, nom) {
  await page.evaluate(function (a) { window.__fgCherche = a; }, [nomCarte, nom]);
  await attendre(page, function () {
    const a = window.__fgCherche, m = window[a[0]];
    let trouve = false;
    if (m) m.eachLayer(function (l) {
      const c = l.getPopup && l.getPopup() && l.getPopup().getContent();
      if (typeof c === "string" && c.indexOf(a[1]) >= 0) trouve = true;
    });
    return trouve;
  }, 20000).catch(function () {});
  return page.evaluate(function (a) {
    const m = window[a[0]];
    let mk = null;
    if (m) m.eachLayer(function (l) {
      const c = l.getPopup && l.getPopup() && l.getPopup().getContent();
      if (typeof c === "string" && c.indexOf(a[1]) >= 0) mk = l;
    });
    if (!mk) return false;
    m.closePopup();
    m.setView(mk.getLatLng(), 17, { animate: false });
    mk.openPopup();
    return true;
  }, [nomCarte, nom]);
}

async function jouer(nav, moteur, vp) {
  _prefixe = "[" + moteur + " " + vp.width + "] ";
  console.log("\n══ " + _prefixe + "══");
  const ctx = await nav.newContext({ viewport: vp, serviceWorkers: "block" });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on("pageerror", function (e) { erreurs.push(String(e)); });
  // Calque de données fictif ajouté au plan servi : un POI de calque à point précis.
  const calque = CAS.filter(function (c) { return c.calque; }).map(function (c) {
    return Object.assign({ id: "fg-" + c.nom, nom: c.nom, uid: "fg-" + c.nom.replace(/\s+/g, "-") }, c.pt);
  });
  await page.route("**/data/test/plan-config.json", async function (route) {
    const rep = await route.fetch();
    const cfg = await rep.json();
    cfg.dataLayers = (cfg.dataLayers || []).concat([{ id: "essai-fg", label: "Essai GPS", file: "essai-fg-calque.json", visible: true }]);
    await route.fulfill({ response: rep, json: cfg });
  });
  await page.route("**/essai-fg-calque.json", function (route) { route.fulfill({ json: { data: calque } }); });
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { if (localStorage.getItem(k) === null) localStorage.setItem(k, ls[k]); } catch (e) {} }
    // Presse-papier simulé (WebKit n'en donne pas sans geste ni permission).
    window.__copie = null;
    try {
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
        writeText: function (t) { window.__copie = t; return Promise.resolve(); } } });
    } catch (e) { /* lu tel quel */ }
  }, LS_PREGATES);

  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await attendre(page, function () {
    return !!window.PlanRegistry && typeof window.chargerPlanDuRegistre === "function" &&
      window.PlanRegistry.getAll().some(function (x) { return /fictif/i.test(x.name || ""); });
  }, 30000);
  await page.waitForTimeout(1500);
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });

  const ouvrirPlan = async function () {
    await page.evaluate(function () {
      const p = window.PlanRegistry.getAll().find(function (x) { return /fictif/i.test(x.name || ""); });
      window.chargerPlanDuRegistre(p.id);
    });
    await attendre(page, function () {
      return window.L && window.map instanceof window.L.Map && !!window.PLAN_CONFIG && !!window.PLAN_CONFIG.plan &&
        !!window._currentLoadedPlanId && !!window.KtaPoiPrecis &&
        document.getElementById("planLoaderOverlay").style.display === "none";
    }, 90000);
    await page.waitForTimeout(1500);
    await page.evaluate(function () {
      const m = document.getElementById("kta-session-modal");
      if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
    });
  };
  await ouvrirPlan();
  // Poignées des cartes de la Vue OSM et de l'accueil, créées plus tard.
  await page.evaluate(function () {
    window.L.Map.addInitHook(function () {
      const id = this.getContainer().id;
      if (id === "ktaOsmHomeMap") window.__acc = this;
      if (id === "kta-osm-map") window.__osm = this;
    });
  });

  // Calage fictif (et tuilage prêté pour la Vue OSM), POI de session.
  await page.evaluate(function (a) {
    const png = a[0], cas = a[1];
    const id = window._currentLoadedPlanId;
    const pc = window.PLAN_CONFIG, p = pc.plan;
    const W = p.imageWidth || window.APP_CONFIG.imageWidth, H = p.imageHeight || window.APP_CONFIG.imageHeight;
    p.imageWidth = W; p.imageHeight = H;
    p.tiledV2 = true;
    pc.tiling = { minNativeZoom: -3, maxNativeZoom: 0, tileSize: 256, format: "png" };
    const ext = (typeof window.ktaTileExt === "function") ? window.ktaTileExt(pc.tiling) : "jpg";
    window.RUNTIME_ASSETS = window.RUNTIME_ASSETS || {};
    for (let z = -3; z <= 0; z++) {
      const sc = Math.pow(2, -z);
      const cols = Math.ceil(Math.ceil(W / sc) / 256), rows = Math.ceil(Math.ceil(H / sc) / 256);
      for (let c = 0; c < cols; c++) for (let k = 1; k <= rows; k++) {
        window.RUNTIME_ASSETS["data/tiles/z" + z + "/x" + c + "_y" + (-k) + "." + ext] = { url: png };
      }
    }
    const g = { pointA: { x: 0, y: 0, lat: 0.004, lng: 0.001 },
                pointB: { x: W, y: H, lat: 0.004 - H * 2e-6, lng: 0.001 + W * 2e-6 } };
    window.KmzExport.setCalibration(id, g);
    p.georef = g;
    const cfg = window.APP_CONFIG;
    if (cfg.multiLevel === true) { cfg.activeLevel = 0; if (cfg.visibleLevels.indexOf(0) < 0) cfg.visibleLevels.push(0); }
    window.setEditorPoints(cas.filter(function (c) { return !c.calque; }).map(function (c) {
      return Object.assign({ id: "fg-" + c.nom, nom: c.nom, uid: "fg-" + c.nom.replace(/\s+/g, "-"), level: 0,
        description: "", source: "editor", updatedAt: 1000 }, c.pt);
    }));
    window.SessionPersist.save({ force: true });
  }, [PNG_TUILE, CAS]);
  await page.waitForTimeout(800);

  // ── 1. fiche du plan ──
  console.log("— fiche du plan —");
  for (const cas of CAS) {
    const ouvert = await page.evaluate(function (c) {
      window.map.closePopup();
      const ll = window.convertCoord(c.x, c.y);
      let mk = null;
      window.map.eachLayer(function (l) {
        if (!(l instanceof window.L.Marker) || !l.getPopup || !l.getPopup()) return;
        const p = l.getLatLng();
        if (Math.abs(p.lat - ll[0]) < 0.01 && Math.abs(p.lng - ll[1]) < 0.01) mk = l;
      });
      if (!mk) return false;
      window.map.setView(mk.getLatLng(), window.map.getZoom(), { animate: false });
      mk.openPopup();
      return true;
    }, cas.pt);
    if (!ouvert) { pb("plan · " + cas.lib + " : marqueur introuvable"); continue; }
    await page.waitForTimeout(500);
    await verifierLigne(page, "plan", cas);
    if (cas === CAS[0]) await capture(page, "plan");
  }
  await page.evaluate(function () { window.map.closePopup(); });
  await page.waitForTimeout(300);

  // ── 2. fenêtre Vue OSM ──
  console.log("— fenêtre Vue OSM —");
  await page.evaluate(function () { window.__osm = null; window.OsmView.open(); });
  await attendre(page, function () { return !!document.getElementById("kta-osm-view-overlay") && !!window.__osm; }, 30000)
    .catch(function () {});
  await page.waitForTimeout(1000);
  for (const cas of CAS) {
    if (!(await ouvrirSurCarteOsm(page, "__osm", cas.nom))) { pb("Vue OSM · " + cas.lib + " : marqueur introuvable"); continue; }
    await page.waitForTimeout(500);
    await verifierLigne(page, "Vue OSM", cas);
    if (cas === CAS[0]) await capture(page, "vue-osm");
  }
  await page.evaluate(function () { window.OsmView.close(); });
  await page.waitForTimeout(300);

  // ── 3. carte de l'accueil ──
  console.log("— carte de l'accueil —");
  await page.evaluate(function () { window.__acc = null; window.afficherLoader(); });
  await attendre(page, function () { return !!window.__acc && window.__acc._loaded; }, 30000).catch(function () {});
  await page.waitForTimeout(1200);
  for (const cas of CAS) {
    if (!(await ouvrirSurCarteOsm(page, "__acc", cas.nom))) { pb("accueil · " + cas.lib + " : marqueur introuvable"); continue; }
    await page.waitForTimeout(500);
    await verifierLigne(page, "accueil", cas);
    if (cas === CAS[0]) await capture(page, "accueil");
  }

  // ── 4. plan sans calage : pas de ligne ──
  console.log("— plan sans calage —");
  await page.evaluate(function () { if (window.__acc) window.__acc.closePopup(); });
  await ouvrirPlan();
  await page.evaluate(function (c) {
    const id = window._currentLoadedPlanId;
    window.KmzExport.setCalibration(id, null);
    if (window.PLAN_CONFIG.plan) window.PLAN_CONFIG.plan.georef = null;
    window.map.closePopup();
    const ll = window.convertCoord(c.x, c.y);
    window.map.eachLayer(function (l) {
      if (!(l instanceof window.L.Marker) || !l.getPopup || !l.getPopup()) return;
      const p = l.getLatLng();
      if (Math.abs(p.lat - ll[0]) < 0.01 && Math.abs(p.lng - ll[1]) < 0.01) l.openPopup();
    });
  }, CAS[0].pt);
  await page.waitForTimeout(500);
  const sans = await lireLigne(page);
  verif("plan sans calage : fiche ouverte, aucune ligne GPS", sans.fiche && !sans.ligne, sans);

  if (erreurs.length) pb("erreurs de page : " + erreurs.slice(0, 3).join(" | "));
  await ctx.close();
}

(async function main() {
  try {
    for (const m of moteurs()) {
      const nav = await lancerMoteur(m);
      if (!nav) { inf(m + " absent : moteur sauté"); continue; }
      try {
        for (const vp of [{ width: 1280, height: 820 }, { width: 390, height: 844 }]) await jouer(nav, m, vp);
      } catch (err) {
        pb("exception : " + (err && err.message));
      } finally {
        await nav.close();
      }
    }
  } finally {
    server.close();
    console.log(problemes.length ? "\n❌ " + problemes.length + " problème(s)\n  " + problemes.join("\n  ")
      : "\n✅ Fiches du plan, de la Vue OSM et de l'accueil : position GPS du point précis, copie");
    process.exit(problemes.length ? 1 : 0);
  }
})();
