#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-accueil-select.js — textes lisibles, mesurés à l'écran : sélecteur de plan de l'accueil, textes secondaires
// =====================================================================
// Contraste mesuré sur les PIXELS du sélecteur, pas sur le style calculé : 🩸 WebKit peint un <select> d'apparence
// native avec le fond du système, sans lire `background` (style calculé juste, texte clair sur blanc à l'écran).
// Plan fictif servi par interception ; Chromium et WebKit, 390 px tactile et 1280 px, thèmes sombre et clair ;
// ≥ 4,5:1, flèche visible à droite (≥ 3:1), 32 px de haut au doigt.
// Textes secondaires (1280 px, densité 3 : un petit texte y atteint sa vraie couleur), ≥ 4,5:1 dans les deux thèmes :
// aide en bas de « Mon profil », liste d'équipes inactive de « Lancer le plan », sous-textes des boutons bleus du
// rapport Secours et du choix d'un point, au repos et au survol.
// Usage : node scripts/smoke/checkup-accueil-select.js (SMOKE_PORT, KTA_MOTEURS ; KTA_SEL_CAPTURES=<dossier>)
"use strict";

const path = require("path");
const { moteurs, lancerMoteur } = require("./navigateur.js");
const contrastes = require("./contrastes.js");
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

// Contraste d'un élément sur sa capture ; survol : pointeur posé sur `survole`, transition finie.
async function lire(page, quoi, sel, survole) {
  const el = page.locator(sel).first();
  await el.scrollIntoViewIfNeeded();
  if (survole) await page.locator(survole).first().hover(); else await page.mouse.move(2, 2);
  await page.waitForTimeout(350);
  const m = await page.evaluate(contrastes, (await el.screenshot()).toString("base64"));
  verif(quoi + (survole ? ", survolé" : "") + " à " + m.texte.ratio + ":1 (≥ 4,5)", m.texte.ratio >= 4.5, m.texte);
}
async function photo(page, sel, nom) {
  if (CAPTURES) await page.locator(sel).first().screenshot({ path: path.join(CAPTURES, nom + ".png") });
}
async function jouerTextes(nav, moteur, theme) {
  _prefixe = "[" + moteur + " textes " + theme + "] ";
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 3, serviceWorkers: "block" });
  try {
    await routes(ctx);
    const page = await ctx.newPage();
    await page.addInitScript(function (ls) {
      for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* stockage refusé */ } }
    }, Object.assign({ "myktamap_theme_v1": theme }, LS_PREGATES));
    await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#splashOverlay", { state: "detached", timeout: 25000 }).catch(function () {});
    await attendre(page, function () { return !!window.PlanRegistry && (window.PlanRegistry.getAll() || []).length >= 1; },
      30000);
    const nom = moteur + "-" + theme;
    await page.evaluate(function () {
      const b = document.getElementById("kta-alert-ok");
      if (b) b.click();
      document.getElementById("kta-loader-profile-bar").click();
    });
    await page.waitForTimeout(900);
    await lire(page, "aide en bas de « Mon profil »", ".kta-profile-details-footer-hint");
    await photo(page, ".kta-profile-details-footer-hint", nom + "-profil");

    await page.evaluate(function () { return window.chargerPlanDuRegistre(window.PlanRegistry.getAll()[0].id); });
    await attendre(page, function () { return window.ktaPlanAffiche() && !!window.SecoursMode; }, 30000);
    await page.waitForTimeout(2500);
    const agir = async function (action) {
      await page.evaluate(function (x) { document.querySelector('[data-action="' + x + '"]').click(); }, action);
      await page.waitForTimeout(700);
    };
    await page.evaluate(function () {
      const m = document.getElementById("kta-session-modal"), S = window.SecoursMode;
      if (m) m.remove();
      const s = S.create("Exercice fictif"), g = S.addGroupe(s.id, "Équipe 1", 0);
      const pt = function (x, l) { return { x: x, y: 600, level: 0, label: l, pointId: l }; };
      S.updateGroupe(s.id, g.id, { entree: pt(500, "A"), sortie: pt(900, "B") });
      S.ouvrir(s.id);
    });
    await page.waitForTimeout(900);
    await page.evaluate(function () { const t = document.querySelector("[data-action='toggle-groupe']"); if (t) t.click(); });
    await page.waitForTimeout(500);
    await agir("pick-waypoint");
    const PICK = ".kta-secours-pick-clic";
    await lire(page, "« Cliquer sur la carte », sous-texte", PICK + " small");
    await lire(page, "« Cliquer sur la carte », sous-texte", PICK + " small", PICK);
    await photo(page, PICK, nom + "-choix-survol");
    await page.evaluate(function () { document.getElementById("kta-secours-pick-modal").remove(); });

    await agir("ouvrir-lancer-modale");
    const LISTE = "#kta-lancer-equipe-select";
    const etats = await page.evaluate(function (s) {
      const e = document.querySelector(s), lire = function () {
        const c = getComputedStyle(e);
        return [e.disabled, c.color, c.borderTopStyle];
      };
      const inactif = lire();
      e.disabled = false;
      const actif = lire();
      e.disabled = true;
      return { inactif: inactif, actif: actif };
    }, LISTE);
    verif("« Lancer le plan » : liste d'équipes inactive au départ, elle se distingue d'une liste active",
      etats.inactif[0] && etats.inactif[1] !== etats.actif[1] && etats.inactif[2] !== etats.actif[2], etats);
    await lire(page, "« Lancer le plan », liste d'équipes inactive", LISTE);
    await photo(page, ".kta-secours-lancer-roles", nom + "-lancer");
    await agir("confirm-lancer");
    await agir("live-rapport");
    for (const b of ["pdf", "json"]) {
      const btn = "[data-action='rapport-export-" + b + "']";
      await lire(page, "rapport " + b + ", sous-texte", btn + " .kta-secours-rapport-fmt-sub");
      await lire(page, "rapport " + b + ", sous-texte", btn + " .kta-secours-rapport-fmt-sub", btn);
      if (b === "pdf") await photo(page, ".kta-secours-rapport-formats", nom + "-rapport-survol");
    }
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
        for (const t of ["dark", "light"]) await jouerTextes(nav, m, t);
      } catch (err) { verif("exception : " + (err && err.message), false); }
      finally { await nav.close(); }
    }
  } finally {
    server.close();
    console.log(problemes.length ? "\n❌ CHECKUP ROUGE — " + problemes.length + " problème(s)\n  " + problemes.join("\n  ")
      : "\n🎉 CHECKUP VERT — sélecteur de plan de l'accueil et textes secondaires lisibles dans les deux thèmes.");
    process.exit(problemes.length ? 1 : 0);
  }
})();
