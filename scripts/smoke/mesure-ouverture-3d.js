#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// mesure-ouverture-3d.js — outil de mesure (pas un garde-fou) : première ouverture de la vue 3D
// =====================================================================
// Téléphone émulé (Chromium, 393 × 852, x3, tactile), processeur ralenti x4 pendant la mesure, relevé fictif servi par
// server.js ; un contexte neuf par passage (rien en cache), médiane des passages. Relevé par passage :
//   tPret : ktaChargerVue3D() résolu (fichiers js/vue3d*.js téléchargés et exécutés, KtaVue3D posé) ;
//   parseFondMs / evaluateMs / compileMs : analyse en tâche de fond, exécution et compilation des fichiers de la vue
//     (trace Chromium : v8.parseOnBackground, EvaluateScript, v8.compile) ;
//   appelsMs : temps passé dans des appels à leurs fonctions pendant l'ouverture (FunctionCall) ;
//   tOuvert : KtaVue3D.ouvrir() résolu (three.js importé compris) ; tImage : deux images plus tard.
// Sert à décider ce qui vaut un chargement à la demande (docs/architecture/tracking.md § Fichiers de la vue 3D).
// Usage : node scripts/smoke/mesure-ouverture-3d.js [passages=5] [sortie.json]   (SMOKE_PORT pour une autre copie)
// =====================================================================
"use strict";

const fs = require("fs");
const { chromium } = require("playwright");
const lancerNavigateur = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app

const PASSAGES = parseInt(process.argv[2], 10) || 5;
const SORTIE = process.argv[3] || null;
process.argv.length = 2;   // server.js lit son port dans argv[2] : seul SMOKE_PORT compte ici
const server = require("./server.js");
const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};
const CLES = ["tPret", "parseFondMs", "evaluateMs", "compileMs", "appelsMs", "tOuvert", "tImage"];

function mediane(a) { const s = a.slice().sort(function (x, y) { return x - y; }); return s[Math.floor(s.length / 2)]; }

async function passage(nav, i) {
  const ctx = await nav.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true,
    hasTouch: true, serviceWorkers: "block" });
  await ctx.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* stockage refusé */ } }
  }, LS_PREGATES);
  const page = await ctx.newPage();
  const erreurs = [];
  page.on("pageerror", function (e) { erreurs.push(String(e && e.message)); });
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await attendre(page, function () {
    return !!window.PlanRegistry && typeof window.chargerPlanDuRegistre === "function" &&
      window.PlanRegistry.getAll().length > 0;
  }, 30000);
  await page.waitForTimeout(1500);
  await page.evaluate(function () {
    const b = document.getElementById("kta-alert-ok");
    if (b) b.click();
    const tous = window.PlanRegistry.getAll();
    const p = tous.find(function (x) { return /fictif/i.test(x.name || ""); }) || tous[0];
    window.__pret = false;
    Promise.resolve(window.chargerPlanDuRegistre(p.id)).then(function () { window.__pret = true; });
  });
  await attendre(page, function () { return window.__pret && !!window.map && !!window.PLAN_CONFIG; }, 60000);
  await page.waitForTimeout(2000);
  await page.evaluate(function () {
    const m = document.getElementById("kta-session-modal");
    if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
    if (window.getTrackingActif && window.getTrackingActif()) window.stopTracking();
  });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await nav.startTracing(page, { categories: ["devtools.timeline", "v8", "disabled-by-default-v8.compile"] });
  const r = await page.evaluate(async function () {
    const W = window.PLAN_CONFIG.plan.imageWidth, H = window.PLAN_CONFIG.plan.imageHeight;
    const t0 = performance.now();
    await window.ktaChargerVue3D();
    const tPret = performance.now() - t0;
    await window.KtaVue3D.ouvrir({ depart: { x: W / 2, y: H / 2, cap: 0, niveau: 0 }, commandes: "joystick" });
    const tOuvert = performance.now() - t0;
    await new Promise(function (ok) { requestAnimationFrame(function () { requestAnimationFrame(ok); }); });
    return { tPret: tPret, tOuvert: tOuvert, tImage: performance.now() - t0, ouvert: window.KtaVue3D.etat().ouvert };
  });
  const trace = JSON.parse((await nav.stopTracing()).toString("utf8"));
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  const somme = { "v8.parseOnBackground": 0, EvaluateScript: 0, "v8.compile": 0, FunctionCall: 0 };
  const fichiers = new Set();
  (trace.traceEvents || trace).forEach(function (e) {
    const d = e.args && (e.args.data || e.args);
    const url = (d && (d.url || d.fileName)) || "";
    if (!/\/js\/vue3d[A-Za-z0-9]*\.js/.test(url)) return;
    fichiers.add(url.replace(BASE, ""));
    if (e.name in somme) somme[e.name] += (e.dur || 0) / 1000;
  });
  r.parseFondMs = +somme["v8.parseOnBackground"].toFixed(1);
  r.evaluateMs = +somme.EvaluateScript.toFixed(1);
  r.compileMs = +somme["v8.compile"].toFixed(1);
  r.appelsMs = +somme.FunctionCall.toFixed(1);
  ["tPret", "tOuvert", "tImage"].forEach(function (k) { r[k] = Math.round(r[k]); });
  r.fichiers = fichiers.size;
  r.erreurs = erreurs;
  await ctx.close();
  console.log("passage " + (i + 1) + " : " + CLES.map(function (k) { return k + " " + r[k]; }).join(" · ") +
    " · fichiers " + r.fichiers + (erreurs.length ? " · erreurs " + erreurs.join(" | ") : ""));
  return r;
}

(async function main() {
  const nav = await lancerNavigateur(chromium, { args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });
  const passages = [];
  try {
    for (let i = 0; i < PASSAGES; i++) passages.push(await passage(nav, i));
  } finally {
    await nav.close();
    server.close();
  }
  const med = {};
  CLES.forEach(function (k) { med[k] = mediane(passages.map(function (p) { return p[k]; })); });
  console.log("médiane (" + PASSAGES + " passages) : " + CLES.map(function (k) { return k + " " + med[k]; }).join(" · "));
  if (SORTIE) fs.writeFileSync(SORTIE, JSON.stringify({ passages: passages, mediane: med }, null, 1));
  const ko = passages.some(function (p) { return !p.ouvert || p.erreurs.length; });
  process.exit(ko ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(2); });
