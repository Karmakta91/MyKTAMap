#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-home-outils-fermes.js — outils de la carte de l'accueil fermés à l'ouverture d'un plan
// =====================================================================
// Relevé fictif, calage fictif en mer, position simulée (contexte Playwright) : rien de réel.
// Vérifie, sur la carte « Vue OSM » de l'accueil (js/osmHomePreview.js > fermerOutils) :
//   1. Mesurer ouvert puis un plan ouvert (chargerPlanDuRegistre) → bandeau absent, outil inactif ; retour à
//      l'accueil → réactivable, et refermé par son bouton ;
//   2. Coordonnées, même chose, plan ouvert par un clic dans la liste de l'accueil ;
//   3. « 📍 Moi » : marqueur posé, plan ouvert → marqueur retiré de la carte de l'accueil ; retour → réactivable ;
//      loin du plan sélectionné : position montrée quand même, distance dans la bulle ;
//   4. réponse de position arrivée APRÈS l'ouverture du plan (demande retardée) → ni marqueur ni recadrage ;
//   5. plein écran du widget puis un plan → verrou de défilement du <body> rendu ;
//   6. Vue OSM (fenêtre du mode plan) : Mesurer ouvert puis fenêtre fermée → bandeau absent ;
//   7. fiche d'un point de calque (calque fictif servi par interception) et d'un point de session : ligne GPS au
//      format de l'app, à la position du point, sans opacité, bouton qui copie la valeur (presse-papier simulé).
// Usage : node scripts/smoke/checkup-home-outils-fermes.js   (SMOKE_PORT pour une copie de travail)
// Code : js/osmHomePreview.js, js/osmMesure.js, js/osmCoords.js, js/main.js > _libererRessourcesPlanPrecedent ·
// doc : docs/architecture/vue-osm.md
// =====================================================================
"use strict";

const { chromium } = require("playwright");
const lancerNavigateur = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1",
  "myktamap_osm_view_opt_in": "1"
};
const PNG_TUILE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN4xrAFAANqAZsvHqYeAAAAAElFTkSuQmCC";

const problemes = [];
function pb(m) { problemes.push(m); console.log("  ❌ " + m); }
function ok(m) { console.log("  ✅ " + m); }
function verif(lib, cond, detail) { if (cond) ok(lib); else pb(lib + (detail !== undefined ? " — " + JSON.stringify(detail) : "")); }

// État lu dans la page : bandeaux, outils, marqueur « Moi » sur une carte donnée (window[nomCarte]).
function etat(page, nomCarte) {
  return page.evaluate(function (nom) {
    const m = window[nom || "__acc"];
    let gps = 0;
    if (m) {
      m.eachLayer(function (l) {
        if (l instanceof L.CircleMarker && l.options && l.options.fillColor === "#00d4ff") gps++;
      });
    }
    let centre = null;
    try { if (m) centre = [m.getCenter().lat, m.getCenter().lng, m.getZoom()]; } catch (e) { /* carte détruite */ }
    return {
      mes: !!document.getElementById("kta-osm-mes-floater"),
      crd: !!document.getElementById("kta-osm-coord-floater"),
      mesActif: window.OsmMesure.estActif(), crdActif: window.OsmCoords.estActif(),
      gps: gps,
      centre: centre,
      fsLock: document.body.classList.contains("kta-osm-home-fs-lock")
    };
  }, nomCarte);
}

(async function main() {
  const nav = await lancerNavigateur(chromium);
  const erreurs = [];
  try {
    // Service Worker bloqué : il servirait le plan sans passer par les interceptions du § 7.
    const ctx = await nav.newContext({ viewport: { width: 1280, height: 820 }, serviceWorkers: "block" });
    await ctx.grantPermissions(["geolocation"], { origin: BASE });
    const page = await ctx.newPage();
    // Calque de données fictif ajouté au plan servi : un point de calque pour la fiche de l'accueil (§ 7).
    await page.route("**/data/test/plan-config.json", async function (route) {
      const rep = await route.fetch();
      const cfg = await rep.json();
      cfg.dataLayers = (cfg.dataLayers || []).concat([{ id: "essai-gps", label: "Essai GPS", file: "essai-gps-calque.json" }]);
      await route.fulfill({ response: rep, json: cfg });
    });
    await page.route("**/essai-gps-calque.json", function (route) {
      route.fulfill({ json: { data: [{ id: "essai-gps-calque", x: 400, y: 300, nom: "Essai calque GPS", tags: ["default"] }] } });
    });
    page.on("pageerror", function (e) { erreurs.push(String(e)); });
    await page.addInitScript(function (ls) {
      for (const k in ls) { try { if (localStorage.getItem(k) === null) localStorage.setItem(k, ls[k]); } catch (e) {} }
    }, LS_PREGATES);
    await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
    await attendre(page, function () {
      return !!window.PlanRegistry && typeof window.chargerPlanDuRegistre === "function" &&
        window.PlanRegistry.getAll().some(function (x) { return /fictif/i.test(x.name || ""); });
    }, 30000);
    await page.waitForTimeout(1500);
    await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });

    const ouvrirPlan = async function (parLaListe) {
      await page.evaluate(function () { window.__planPret = false; });
      if (parLaListe) {
        const nom = await page.evaluate(function () {
          const p = window.PlanRegistry.getAll().find(function (x) { return /fictif/i.test(x.name || ""); });
          return window.PlanRegistry.displayName ? window.PlanRegistry.displayName(p) : p.name;
        });
        await page.locator("#planLoaderOverlay").getByText(nom, { exact: false }).first().click();
      } else {
        await page.evaluate(function () {
          const p = window.PlanRegistry.getAll().find(function (x) { return /fictif/i.test(x.name || ""); });
          window.chargerPlanDuRegistre(p.id);
        });
      }
      await attendre(page, function () {
        return window.L && window.map instanceof window.L.Map && !!window.PLAN_CONFIG && !!window.PLAN_CONFIG.plan &&
          !!window._currentLoadedPlanId && document.getElementById("planLoaderOverlay").style.display === "none";
      }, 90000);
      await page.waitForTimeout(1500);
      await page.evaluate(function () {
        const m = document.getElementById("kta-session-modal");
        if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
      });
    };
    const retourAccueil = async function () {
      await page.evaluate(function () { window.__acc = null; window.afficherLoader(); });
      await attendre(page, function () {
        return !!document.getElementById("ktaOsmHomeMesureBtn") && !!window.__acc && window.__acc._loaded;
      }, 30000);
      await page.waitForTimeout(800);
    };

    // Premier passage dans le plan : calage fictif (et tuilage prêté pour la Vue OSM), poignées des cartes.
    await ouvrirPlan(false);
    const centre = await page.evaluate(function (png) {
      L.Map.addInitHook(function () {
        const id = this.getContainer().id;
        if (id === "ktaOsmHomeMap") window.__acc = this;
        if (id === "kta-osm-map") window.__ktaOsmCarte = this;
      });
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
      return { lat: 0.004 - H * 1e-6, lng: 0.001 + W * 1e-6 };
    }, PNG_TUILE);
    await ctx.setGeolocation({ latitude: centre.lat, longitude: centre.lng, accuracy: 5 });

    // ── 6. Vue OSM du mode plan : fermer la fenêtre ferme Mesurer ──
    console.log("— Vue OSM (fenêtre du mode plan) —");
    await page.evaluate(function () { window.__ktaOsmCarte = null; window.OsmView.open(); });
    await attendre(page, function () { return !!document.getElementById("kta-osm-view-overlay") && !!window.__ktaOsmCarte; }, 30000);
    await page.waitForTimeout(800);
    await page.click("#kta-osm-mesure");
    verif("Vue OSM : Mesurer ouvert (bandeau présent)", (await etat(page, "__ktaOsmCarte")).mes);
    await page.evaluate(function () { window.OsmView.close(); });
    await page.waitForTimeout(300);
    const vo = await etat(page, "__ktaOsmCarte");
    verif("Vue OSM fermée : bandeau de mesure retiré, outil inactif", !vo.mes && !vo.mesActif, vo);

    await retourAccueil();

    // ── 1. Mesurer ──
    console.log("— Mesurer —");
    await page.click("#ktaOsmHomeMesureBtn");
    verif("accueil : Mesurer ouvert (bandeau présent)", (await etat(page)).mes);
    await page.evaluate(function () { window.__accAvant = window.__acc; });
    await ouvrirPlan(false);
    let e = await etat(page, "__accAvant");
    verif("plan ouvert : bandeau de mesure absent, outil inactif", !e.mes && !e.mesActif, e);
    await retourAccueil();
    e = await etat(page);
    verif("retour à l'accueil : Mesurer éteint", !e.mes && !e.mesActif, e);
    await page.click("#ktaOsmHomeMesureBtn");
    verif("retour à l'accueil : Mesurer réactivable", (await etat(page)).mes);
    await page.click("#kta-osm-mes-close");
    e = await etat(page);
    verif("croix du bandeau : Mesurer refermé", !e.mes && !e.mesActif, e);

    // ── 2. Coordonnées (plan ouvert par la liste) ──
    console.log("— Coordonnées —");
    await page.click("#ktaOsmHomeCoordBtn");
    verif("accueil : Coordonnées ouvert (bandeau présent)", (await etat(page)).crd);
    await ouvrirPlan(true);
    e = await etat(page);
    verif("plan ouvert par la liste : bandeau des coordonnées absent, outil inactif", !e.crd && !e.crdActif, e);
    await retourAccueil();
    await page.click("#ktaOsmHomeCoordBtn");
    verif("retour à l'accueil : Coordonnées réactivable", (await etat(page)).crd);
    await page.click("#kta-osm-coord-close");
    e = await etat(page);
    verif("croix du bandeau : Coordonnées refermé", !e.crd && !e.crdActif, e);

    // ── 3. « 📍 Moi » ──
    console.log("— 📍 Moi —");
    await page.click("#ktaOsmHomeMyGpsBtn");
    await attendre(page, function () {
      let n = 0;
      window.__acc.eachLayer(function (l) { if (l instanceof L.CircleMarker && l.options.fillColor === "#00d4ff") n++; });
      return n > 0;
    }, 15000).catch(function () {});
    verif("accueil : marqueur « Moi » posé", (await etat(page)).gps > 0);
    await page.evaluate(function () { window.__accAvant = window.__acc; });
    await ouvrirPlan(false);
    e = await etat(page, "__accAvant");
    verif("plan ouvert : marqueur « Moi » retiré de la carte de l'accueil", e.gps === 0, e);
    await retourAccueil();
    verif("retour à l'accueil : aucun marqueur « Moi »", (await etat(page)).gps === 0);
    await page.click("#ktaOsmHomeMyGpsBtn");
    await page.waitForTimeout(1500);
    verif("retour à l'accueil : « Moi » réactivable", (await etat(page)).gps > 0);

    const fix = await page.evaluate(function () { const c = window.__acc.getCenter(); return { lat: c.lat, lng: c.lng }; });
    await ctx.setGeolocation({ latitude: fix.lat + 3, longitude: fix.lng, accuracy: 5 });
    await page.waitForTimeout(300);
    await page.evaluate(function () {   // fix de moins de 30 s accepté par le bouton : demande neuve imposée
      const geo = navigator.geolocation, orig = geo.getCurrentPosition.bind(geo);
      geo.getCurrentPosition = function (okFn, koFn) { orig(okFn, koFn, { maximumAge: 0 }); };
    });
    await page.click("#ktaOsmHomeMyGpsBtn");
    await page.waitForTimeout(2000);
    const loin = await page.evaluate(function () {
      const b = window.__acc.getContainer().querySelector(".leaflet-popup-content");
      const f = document.querySelector(".kta-fiche-modale");
      return { lat: window.__acc.getCenter().lat, bulle: ((b || f || {}).textContent || "").trim() };
    });
    verif("position loin du plan sélectionné : montrée sur la carte de l'accueil, distance dans la bulle",
      Math.abs(loin.lat - fix.lat - 3) < 0.05 && /33\d\.\d+ km/.test(loin.bulle), loin);
    await page.evaluate(function () { delete navigator.geolocation.getCurrentPosition; });
    await ctx.setGeolocation({ latitude: fix.lat, longitude: fix.lng, accuracy: 5 });

    // ── 4. réponse de position arrivée après l'ouverture du plan ──
    console.log("— 📍 Moi, réponse tardive —");
    await retourAccueil();   // carte neuve, sans marqueur
    await page.evaluate(function () {
      const geo = navigator.geolocation, orig = geo.getCurrentPosition.bind(geo);
      geo.getCurrentPosition = function (okFn, koFn, o) {
        setTimeout(function () { orig(okFn, koFn, o); }, 2500);
      };
      window.__accAvant = window.__acc;
    });
    const centreAvant = (await etat(page)).centre;
    await page.click("#ktaOsmHomeMyGpsBtn");
    await ouvrirPlan(false);
    await page.waitForTimeout(3500);
    e = await etat(page, "__accAvant");
    verif("réponse tardive : aucun marqueur posé sur la carte de l'accueil", e.gps === 0, e);
    // la réponse recadrerait sur la position au zoom 17 au moins ; un léger glissement vient du redimensionnement
    verif("réponse tardive : carte de l'accueil non recadrée sur la position",
      !!e.centre && e.centre[2] === centreAvant[2] && e.centre[2] < 17,
      { avant: centreAvant, apres: e.centre });
    await page.evaluate(function () { delete navigator.geolocation.getCurrentPosition; });

    // ── 5. plein écran du widget ──
    console.log("— plein écran —");
    await retourAccueil();
    await page.click("#ktaOsmHomeFullBtn");
    verif("accueil : plein écran (verrou du <body>)", (await etat(page)).fsLock);
    await ouvrirPlan(false);
    verif("plan ouvert : verrou du plein écran rendu", !(await etat(page)).fsLock);

    // ── 7. fiche d'un point sur la carte de l'accueil : ligne GPS et copie ──
    console.log("— fiche d'un point : ligne GPS —");
    await page.evaluate(function () {
      window.setEditorPoints([{ id: "essai-gps-session", x: 1000, y: 600, nom: "Essai session GPS", tags: ["default"] }]);
      window.SessionPersist.save();
    });
    await retourAccueil();
    await page.evaluate(function () {
      window.__copie = null;
      navigator.clipboard.writeText = function (t) { window.__copie = t; return Promise.resolve(); };
    });
    for (const cas of [{ nom: "Essai calque GPS", x: 400, y: 300, lib: "point de calque" },
                       { nom: "Essai session GPS", x: 1000, y: 600, lib: "point de session" }]) {
      await page.evaluate(function (n) { window.__nomCherche = n; }, cas.nom);
      await attendre(page, function () {
        const n = window.__nomCherche;
        let ok = false;
        window.__acc.eachLayer(function (l) {
          const c = l.getPopup && l.getPopup() && l.getPopup().getContent();
          if (typeof c === "string" && c.indexOf(n) >= 0) ok = true;
        });
        return ok;
      }, 20000).catch(function () {});
      const fiche = await page.evaluate(function (n) {
        let m = null;
        window.__acc.eachLayer(function (l) {
          const c = l.getPopup && l.getPopup() && l.getPopup().getContent();
          if (typeof c === "string" && c.indexOf(n) >= 0) m = l;
        });
        if (!m) return null;
        window.__acc.setView(m.getLatLng(), 17, { animate: false });
        m.openPopup();
        const el = m.getPopup().getElement();
        const v = el && el.querySelector(".kta-popup-gps-val");
        const bt = el && el.querySelector(".kta-popup-gps-copy");
        const tous = el ? Array.prototype.slice.call(el.querySelectorAll("*")) : [];
        return { val: v ? v.textContent : null, bouton: !!bt, ico: !!(el && el.querySelector(".kta-popup-gps-icon svg")),
                 opacite: tous.some(function (x) { return /opacity/.test(x.getAttribute("style") || ""); }) };
      }, cas.nom);
      if (!fiche) { pb(cas.lib + " : marqueur introuvable sur la carte de l'accueil"); continue; }
      // calage fictif linéaire : lat = 0.004 − y·2e-6, lng = 0.001 + x·2e-6 (valeur attendue calculée à part)
      const lat = 0.004 - cas.y * 2e-6, lng = 0.001 + cas.x * 2e-6;
      const mm = /^([0-9.]+)° N, ([0-9.]+)° E$/.exec(fiche.val || "");
      verif(cas.lib + " : ligne GPS au format de l'app (" + fiche.val + ")", !!mm && fiche.ico && fiche.bouton, fiche);
      verif(cas.lib + " : position = celle du point (5 décimales)",
        !!mm && Math.abs(Number(mm[1]) - lat) <= 1.5e-5 && Math.abs(Number(mm[2]) - lng) <= 1.5e-5, { attendu: [lat, lng] });
      verif(cas.lib + " : aucune opacité sur le texte de la fiche", !fiche.opacite);
      await page.evaluate(function () { window.__copie = null; });
      await page.click(".leaflet-popup .kta-popup-gps-copy");
      await page.waitForTimeout(300);
      const copie = await page.evaluate(function () { return window.__copie; });
      verif(cas.lib + " : le bouton copie la valeur affichée", copie === fiche.val, { copie: copie });
      await page.evaluate(function () { window.__acc.closePopup(); });
    }

    if (erreurs.length) pb("erreurs de page : " + erreurs.slice(0, 3).join(" | "));
    await ctx.close();
  } catch (err) {
    pb("exception : " + (err && err.message));
  } finally {
    await nav.close();
    server.close();
    console.log(problemes.length ? "\n❌ " + problemes.length + " problème(s)"
      : "\n✅ Outils de la carte de l'accueil fermés à l'ouverture d'un plan, réactivables au retour");
    process.exit(problemes.length ? 1 : 0);
  }
})();
