#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-accueil-select.js — sélecteur de plan de la Vue carte de l'accueil : texte lisible, mesuré à l'écran
// =====================================================================
// Contraste mesuré sur les PIXELS du sélecteur, pas sur le style calculé : 🩸 WebKit peint un <select> d'apparence
// native avec le fond du système, sans lire `background` (style calculé juste, texte clair sur blanc à l'écran).
// Plan fictif servi par interception ; Chromium et WebKit, 390 px tactile et 1280 px, thèmes sombre et clair ;
// ≥ 4,5:1, flèche visible à droite (≥ 3:1), 32 px de haut au doigt.
// Usage : node scripts/smoke/checkup-accueil-select.js (SMOKE_PORT, KTA_MOTEURS ; KTA_SEL_CAPTURES=<dossier>)
"use strict";

const path = require("path");
const { moteurs, lancerMoteur } = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const CAPTURES = process.env.KTA_SEL_CAPTURES || "";
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1",
  "myktamap_osm_view_opt_in": "1"
};
const PNG_1PX = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN4xrAFAANqAZsvHqYeAAAAAElFTkSuQmCC",
  "base64");
const NOM = "Plan fictif du sélecteur";
const problemes = [];
let _prefixe = "";
function verif(lib, cond, detail) {
  if (cond) { console.log("  ✅ " + _prefixe + lib); return; }
  problemes.push(_prefixe + lib + (detail !== undefined ? " — " + JSON.stringify(detail) : ""));
  console.log("  ❌ " + problemes[problemes.length - 1]);
}

async function routes(ctx) {
  await ctx.route("**/*", function (route) {
    const url = new URL(route.request().url()), p = url.pathname;
    const json = function (o) { return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) }); };
    if (url.hostname !== "127.0.0.1") return route.fulfill({ status: 200, contentType: "image/png", body: PNG_1PX });
    if (p === "/data/index.json") return json({ plans: [{ id: "fictif-select", path: "data/fictif-select", name: NOM }] });
    if (p.indexOf("/data/fictif-select/") === 0) {
      if (!/plan-config\.json$/.test(p)) return route.fulfill({ status: 200, contentType: "image/png", body: PNG_1PX });
      return json({ plan: { name: NOM, version: "V1", imageWidth: 2000, imageHeight: 1200, baseImage: "data/base.png" },
        dataLayers: [], tracking: { startX: 1000, startY: 600, scale: 5 } });
    }
    return route.continue();
  });
}

// Capture PNG du sélecteur → fond (couleur la plus fréquente) et meilleur contraste contre lui, dans la zone du texte
// (gauche) et dans celle de la flèche (30 px de droite, sans la bordure).
async function contrastes(b64) {
  const im = new Image();
  im.src = "data:image/png;base64," + b64;
  await im.decode();
  const c = document.createElement("canvas");
  c.width = im.width; c.height = im.height;
  const g = c.getContext("2d");
  g.drawImage(im, 0, 0);
  const lum = function (k) {
    const v = k.split(",").map(function (x) {
      const n = Number(x) / 255;
      return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const zone = function (x, l) {
    const d = g.getImageData(x, 4, l, im.height - 8).data, n = {};
    for (let i = 0; i < d.length; i += 4) { const k = d[i] + "," + d[i + 1] + "," + d[i + 2]; n[k] = (n[k] || 0) + 1; }
    const fond = Object.keys(n).sort(function (a, b) { return n[b] - n[a]; })[0], lf = lum(fond);
    let r = 1;
    Object.keys(n).forEach(function (k) {
      const t = lum(k);
      r = Math.max(r, (Math.max(t, lf) + 0.05) / (Math.min(t, lf) + 0.05));
    });
    return { fond: fond, ratio: +r.toFixed(2) };
  };
  return { texte: zone(4, Math.floor(im.width * 0.6)), fleche: zone(im.width - 34, 30) };
}

async function jouer(nav, moteur, vp, tactile, theme) {
  _prefixe = "[" + moteur + " " + vp.width + " " + theme + "] ";
  const ctx = await nav.newContext({ viewport: vp, hasTouch: tactile, serviceWorkers: "block" });
  try {
    await routes(ctx);
    const page = await ctx.newPage();
    const erreurs = [];
    page.on("pageerror", function (e) { erreurs.push(String(e)); });
    await page.addInitScript(function (ls) {
      for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* stockage refusé */ } }
    }, LS_PREGATES);
    await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#splashOverlay", { state: "detached", timeout: 25000 }).catch(function () {});
    await attendre(page, function () { return !!window.PlanRegistry && (window.PlanRegistry.getAll() || []).length >= 1; },
      30000);
    await page.evaluate(function (t) {
      const b = document.getElementById("kta-alert-ok");
      if (b) b.click();
      window.ThemeManager.setTheme(t);
      const r = window.PlanRegistry.getAll()[0];
      window.KmzExport.setCalibration(r.id, { pointA: { x: 0, y: 0, lat: 0.004, lng: 0.001 },
        pointB: { x: 1000, y: 1000, lat: 0.002, lng: 0.003 } });
      window.OsmHomePreview.refresh();
      window.OsmHomePreview.selectPlan(r.id);
    }, theme);
    await page.waitForTimeout(1200);
    const sel = page.locator("#ktaOsmHomePlanSelect");
    await sel.scrollIntoViewIfNeeded();
    const boite = await sel.evaluate(function (e) {
      return { texte: e.selectedOptions[0] ? e.selectedOptions[0].textContent : "", h: e.offsetHeight };
    });
    const png = await sel.screenshot();
    if (CAPTURES) {
      await page.locator(".kta-osm-home-bandeau").first().screenshot({
        path: path.join(CAPTURES, moteur + "-" + vp.width + "-" + theme + ".png") });
    }
    const m = await page.evaluate(contrastes, png.toString("base64"));
    verif("nom du plan à " + m.texte.ratio + ":1 (≥ 4,5)", boite.texte.indexOf(NOM) >= 0 && m.texte.ratio >= 4.5, m.texte);
    verif("flèche visible à " + m.fleche.ratio + ":1 (≥ 3)", m.fleche.ratio >= 3, m.fleche);
    if (tactile) verif("hauteur au doigt : " + boite.h + " px (≥ 32)", boite.h >= 32, boite);
    if (erreurs.length) verif("aucune erreur de page", false, erreurs.slice(0, 3));
  } finally { await ctx.close(); }
}

(async function main() {
  try {
    for (const m of moteurs()) {
      console.log("\n══ Moteur : " + m + " ══");
      const nav = await lancerMoteur(m);
      if (!nav) { verif("moteur " + m + " présent", false); continue; }
      try {
        for (const e of [[{ width: 390, height: 844 }, true], [{ width: 1280, height: 800 }, false]]) {
          for (const t of ["dark", "light"]) await jouer(nav, m, e[0], e[1], t);
        }
      } catch (err) { verif("exception : " + (err && err.message), false); }
      finally { await nav.close(); }
    }
  } finally {
    server.close();
    console.log(problemes.length ? "\n❌ CHECKUP ROUGE — " + problemes.length + " problème(s)\n  " + problemes.join("\n  ")
      : "\n🎉 CHECKUP VERT — sélecteur de plan de l'accueil lisible dans les deux thèmes.");
    process.exit(problemes.length ? 1 : 0);
  }
})();
