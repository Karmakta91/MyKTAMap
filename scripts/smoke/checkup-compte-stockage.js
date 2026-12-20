#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-compte-stockage.js — checkup (Playwright, pas un hook) : un seul compte du localStorage, celui de WebKit
// (js/sessionStore.js > ktaCompteLocalStorage ; js/utils.js > ktaStockageLocal.mesurer ; js/memInspector.js)
// =====================================================================
// Téléphone 390×844, IndexedDB coupé (sessions en repli localStorage), Chromium puis WebKit :
//   (a) une session dont le texte porte une apostrophe typographique et un emoji : ktaStockageLocal.mesurer(),
//       la jauge de l'Inspecteur et KtaSessionStore.etat().lsRatio rendent le MÊME total, égal au compte de WebKit
//       recalculé ici (nom + valeur, 2 octets par caractère pour une chaîne hors Latin-1), limite 5 Mio ; l'ancien
//       compte (1 par caractère sur 5 000 000) y voyait moitié moins ;
//   (b) la session grossit jusqu'au refus du navigateur : à la dernière taille acceptée, la mesure dépasse le seuil
//       d'alerte (ktaStockageLocal.SEUIL_ALERTE) — l'alerte sonne avant le refus, même sous WebKit.
// Usage : node scripts/smoke/checkup-compte-stockage.js (SMOKE_PORT pour une autre copie ; KTA_MOTEURS) ·
//   doc : docs/architecture/perf-memory.md §60.2 · docs/architecture/session-data.md §9.0
// =====================================================================
"use strict";

const { moteurs, lancerMoteur } = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const LIMITE = 5 * 1024 * 1024;
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};
let MOTEUR = "", okN = 0;
const problemes = [];
function verifier(cond, msg, detail) {
  if (cond) { okN++; console.log("  ✅ " + msg); return; }
  problemes.push(MOTEUR + " : " + msg);
  console.log("  ❌ " + msg + (detail === undefined ? "" : " — " + JSON.stringify(detail).slice(0, 900)));
}

async function nouvellePage(nav) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", hasTouch: true });
  const page = await ctx.newPage();
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* stockage refusé */ } }
    // IndexedDB absent : KtaSessionStore passe en mode « ls », le cas où la limite du localStorage décide.
    try { Object.defineProperty(window, "indexedDB", { configurable: true, get: function () { return undefined; } }); }
    catch (e) { /* propriété figée : le checkup le verra au mode */ }
    // 🩸 Journal de débogage figé pendant les mesures (debug.js réécrit kta_debug_logs à chaque log) : sinon le total
    // bouge entre deux lectures et la recherche du refus ne converge pas.
    const vrai = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === "kta_debug_logs" && window.__figer) throw new DOMException("journal figé par le checkup", "QuotaExceededError");
      return vrai.call(this, k, v);
    };
  }, LS_PREGATES);
  page.on("pageerror", function (e) { verifier(false, "pageerror : " + e.message); });
  return page;
}

async function accueil(page) {
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await attendre(page, function () {
    return !!window.MemInspector && !!window.ktaStockageLocal && !!window.KtaSessionStore &&
      window.KtaSessionStore.mode() !== "attente" && document.body.classList.contains("kta-loader-active");
  }, 30000);
  await page.waitForTimeout(1000);
  await page.evaluate(function () { window.__figer = true; const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
}

// Les trois mesures de l'app et le compte de WebKit recalculé ici, indépendamment du code de l'app.
function mesures(page) {
  return page.evaluate(async function () {
    const octets = function (s) { s = String(s == null ? "" : s); return /[^\u0000-\u00ff]/.test(s) ? s.length * 2 : s.length; };
    let webkit = 0, car = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i), v = localStorage.getItem(k) || "";
      webkit += octets(k) + octets(v); car += k.length + v.length;
    }
    const m = window.ktaStockageLocal.mesurer();
    const rep = await window.MemInspector.collecter();
    const etat = window.KtaSessionStore.etat();
    const essai = (m.sessions || []).find(function (s) { return s.planId === "essai-compte"; }) || null;
    return {
      mode: window.KtaSessionStore.mode(), webkit: webkit, ancien: car, ancienRatio: car / 5000000,
      mesurer: { mode: m.mode, car: m.car, limite: m.limite, ratio: m.ratio, carSessions: m.carSessions,
        essai: essai && essai.car },
      jauge: { total: rep.localStorage.totalBytes, limite: rep.localStorage.limite },
      lsRatio: etat.lsRatio, seuil: window.ktaStockageLocal.SEUIL_ALERTE
    };
  });
}

// Texte d'une session réelle : JSON ASCII, puis un nom de point avec apostrophe typographique et emoji.
function poser(page, n) {
  return page.evaluate(function (n) {
    const brut = JSON.stringify({ planId: "essai-compte", savedAt: new Date().toISOString(),
      editorPoints: [{ titre: "Salle de l’essai 💧", description: "x".repeat(n) }] });
    try { window.KtaSessionStore.ecrire("essai-compte", brut); return { ok: true, n: brut.length }; }
    catch (e) { return { ok: false, nom: e && e.name }; }
  }, n);
}

async function sectionCompte(page) {
  const p = await poser(page, 600000);
  verifier(p.ok, "(a) session de ~600 000 caractères écrite (repli localStorage)", p);
  const r = await mesures(page);
  verifier(r.mode === "ls" && r.mesurer.mode === "ls", "(a) sessions en repli localStorage (IndexedDB coupé)", r);
  verifier(r.webkit > r.ancien * 1.8, "(a) le compte de WebKit pèse ~2× le nombre de caractères (" +
    r.webkit + " octets / " + r.ancien + " car.)", r);
  verifier(r.mesurer.car === r.webkit, "(a) ktaStockageLocal.mesurer = compte de WebKit (" + r.mesurer.car + ")", r);
  verifier(r.jauge.total === r.webkit, "(a) jauge de l'Inspecteur = même total (" + r.jauge.total + ")", r);
  verifier(r.mesurer.limite === LIMITE && r.jauge.limite === LIMITE, "(a) limite commune 5 Mio (5 242 880)", r);
  verifier(typeof r.lsRatio === "number" && Math.abs(r.lsRatio - r.webkit / LIMITE) < 1e-9,
    "(a) KtaSessionStore suit le même compte (lsRatio " + (r.lsRatio && r.lsRatio.toFixed(4)) + ")", r);
  verifier(r.mesurer.essai > 0 && r.mesurer.essai === r.mesurer.carSessions,
    "(a) la session est comptée nom + valeur au même compte (" + r.mesurer.essai + ")", r);
}

async function sectionRefus(page) {
  // Recherche par dichotomie de la plus grosse session que le navigateur accepte (une réécriture libère l'ancienne).
  let bas = 600000, haut = 6000000;
  while (haut - bas > 2000) {
    const mil = Math.floor((bas + haut) / 2);
    const p = await poser(page, mil);
    if (p.ok) bas = mil; else haut = mil;
  }
  const p = await poser(page, bas);
  verifier(p.ok, "(b) plus grosse session acceptée par le navigateur : " + p.n + " caractères", p);
  const refus = await poser(page, bas + 4000);
  verifier(!refus.ok && /quota/i.test(String(refus.nom)), "(b) 4 000 caractères de plus : refus du navigateur (" + refus.nom + ")", refus);
  await poser(page, bas);
  const r = await mesures(page);
  verifier(r.mesurer.ratio >= r.seuil, "(b) à la dernière taille acceptée, la mesure dépasse le seuil d'alerte (" +
    Math.round(r.mesurer.ratio * 1000) / 10 + " % ≥ " + Math.round(r.seuil * 100) + " % ; ancien compte : " +
    Math.round(r.ancienRatio * 1000) / 10 + " %)", r);
  verifier(r.jauge.total === r.mesurer.car && Math.abs(r.lsRatio - r.mesurer.ratio) < 1e-9,
    "(b) jauge, mesure des sessions et module de stockage disent la même chose au refus", r);
}

(async function main() {
  for (const m of moteurs()) {
    let nav = null;
    MOTEUR = m;
    console.log("\n══ " + m + " (téléphone 390×844, IndexedDB coupé) ══");
    try {
      nav = await lancerMoteur(m);
      if (!nav) { problemes.push(m + " absent : moteur non joué"); continue; }
      const page = await nouvellePage(nav);
      await accueil(page);
      await sectionCompte(page);
      await sectionRefus(page);
      await page.context().close();
    } catch (e) {
      problemes.push(m + " : exception : " + (e && e.stack || e));
      console.log("  ❌ exception : " + (e && e.stack || e));
    } finally {
      if (nav) await nav.close();
    }
  }
  console.log("\n" + (problemes.length ? "❌ " + problemes.length + " problème(s)" :
    "✅ compte du stockage local : " + okN + " vérifications OK"));
  process.exit(problemes.length ? 1 : 0);
})();
