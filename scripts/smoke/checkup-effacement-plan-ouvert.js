#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-effacement-plan-ouvert.js — checkup (Playwright, Chromium) : effacement à la déconnexion du plan OUVERT
// =====================================================================
// KtaExtensions.effacerDonneesExtension promet que les données d'un plan ☁️ quittent l'appareil. Le plan ouvert
// garde ses objets en mémoire : sans gel, le tick de SessionPersist, son filet de fermeture (beforeunload /
// pagehide) et la vue du plan (KtaVuePlan, pagehide) les réécrivaient juste après, et le rechargement qui suit une
// déconnexion retrouvait la session. Relevé proposé par l'index, entrée du registre présentée comme `type: "ext"` :
// 1. session et vue enregistrées avant l'effacement ;
// 2. effacement : slot, tampon et vue retirés tout de suite, l'écriture du retrait confirmée avant la promesse ;
// 3. objet encore ajouté en mémoire après l'effacement (synchro, nettoyage d'un module) : le tick n'écrit rien, le
//    recalcul différé des décomptes du profil non plus ;
// 4. rechargement (filets de fermeture) : ni session, ni tampon, ni vue de ce plan sur l'appareil.
// Contrat : docs/architecture/community-server-line.md §3 (effacement à la déconnexion).
// Usage : node scripts/smoke/checkup-effacement-plan-ouvert.js (SMOKE_PORT pour une autre copie)
// =====================================================================
"use strict";

const { chromium } = require("playwright");
const lancerNavigateur = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};
const TICK_MS = 2300;   // un tick (1,5 s) et de la marge
const problemes = [];
function pb(m) { problemes.push(m); console.log("  ❌ " + m); }
function ok(m) { console.log("  ✅ " + m); }
function verifier(c, m, d) { if (c) ok(m); else pb(m + (d !== undefined ? " " + JSON.stringify(d) : "")); }

// Ce que l'appareil garde de ce plan : slot de session (mémoire du stockage), tampon de fermeture, vue mémorisée.
function traces(page, id) {
  return page.evaluate(function (pid) {
    const S = window.KtaSessionStore;
    return {
      session: S.ids().indexOf(pid) >= 0,
      tampon: localStorage.getItem("myktamap_session_tampon_v1_" + pid) !== null,
      vue: localStorage.getItem("myktamap_vue_v1_" + pid) !== null,
      stats: localStorage.getItem("myktamap_plan_stats_v1_" + pid) !== null
    };
  }, id);
}

(async () => {
  const browser = await lancerNavigateur(chromium);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(function (ls) {
    try { for (const k in ls) localStorage.setItem(k, ls[k]); } catch (e) { /* rien */ }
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
  const id = await page.evaluate(function () {
    const b = document.getElementById("kta-alert-ok"); if (b) b.click();
    const tous = window.PlanRegistry.getAll();
    const p = tous.find(function (x) { return /fictif/i.test(x.name || ""); }) || tous[0];
    window.__pret = false;
    Promise.resolve(window.chargerPlanDuRegistre(p.id)).then(function () { window.__pret = true; });
    return p.id;
  });
  await attendre(page, function () {
    return window.__pret && !!window.map && !!window.SessionPersist && !!window.KtaVuePlan;
  }, 60000);
  await page.waitForTimeout(4000);
  await page.evaluate(function () { const m = document.getElementById("kta-session-modal"); if (m) m.remove(); });

  // ── 1. Avant l'effacement ──
  console.log("\n══ avant l'effacement ══");
  await page.evaluate(function () {
    const c = window.map.getCenter(), H = window.APP_CONFIG.imageHeight;
    window.setEditorPoints(window.getEditorPoints().concat([{ uid: "pt_eff1", id: "PoiEff1", name: "PoiEff1",
      x: c.lng, y: H - c.lat, level: 0, tags: ["salle"], description: "" }]));
    window.KtaVuePlan.memoriser();
  });
  await page.waitForTimeout(TICK_MS);
  await page.evaluate(function () { return window.KtaSessionStore.attendre(); });
  const t1 = await traces(page, id);
  verifier(t1.session && t1.vue, "session et vue du plan enregistrées sur l'appareil", t1);

  // ── 2. Effacement (le plan se présente comme celui d'une extension) ──
  console.log("\n══ effacement du plan ouvert ══");
  const r = await page.evaluate(function (pid) {
    const PR = window.PlanRegistry, f = PR.findById;
    PR.findById = function (x) {
      const e = f.call(PR, x);
      return (e && x === pid) ? Object.assign({}, e, { type: "ext" }) : e;
    };
    return window.KtaExtensions.effacerDonneesExtension([pid]).then(function (res) {
      return { res: res, enVol: window.KtaSessionStore.etat().enVol };
    });
  }, id);
  verifier(r.res && r.res.effaces === 1, "effacement accepté pour le plan ouvert", r.res);
  verifier(r.enVol === 0, "🩸 retrait déjà écrit quand la promesse se résout (l'extension recharge juste après)", r);
  const t2 = await traces(page, id);
  verifier(!t2.session && !t2.tampon && !t2.vue, "slot, tampon et vue retirés", t2);

  // ── 3. Objet encore ajouté en mémoire après l'effacement ──
  console.log("\n══ modification en mémoire après l'effacement ══");
  await page.evaluate(function () {
    const c = window.map.getCenter(), H = window.APP_CONFIG.imageHeight;
    window.setEditorPoints(window.getEditorPoints().concat([{ uid: "pt_eff2", id: "PoiEff2", name: "PoiEff2",
      x: c.lng + 20, y: H - c.lat, level: 0, tags: ["salle"], description: "" }]));
  });
  // Lot de synchro appliqué juste avant la déconnexion : décomptes du plan recalculés 2 s plus tard (homeProfile.js).
  await page.evaluate(function () { window.dispatchEvent(new CustomEvent("mktm:changements-appliques")); });
  await page.waitForTimeout(TICK_MS * 2);
  const t3 = await traces(page, id);
  verifier(!t3.session, "🩸 tick de l'enregistrement : la session du plan effacé n'est pas réécrite", t3);
  verifier(!t3.stats, "🩸 décomptes du plan (profil) : pas réécrits après un lot de synchro", t3);

  // ── 4. Rechargement (comme après une déconnexion) ──
  console.log("\n══ rechargement ══");
  await page.reload({ waitUntil: "domcontentloaded" });
  await attendre(page, function () { return !!window.KtaSessionStore && !!window.PlanRegistry; }, 30000);
  await page.evaluate(function () { return window.KtaSessionStore.pret; });
  const t4 = await traces(page, id);
  verifier(!t4.session && !t4.tampon, "🩸 filets de fermeture : aucune session de ce plan après le rechargement", t4);
  verifier(!t4.vue, "🩸 vue du plan : pas réécrite à la fermeture de la page", t4);

  verifier(erreurs.length === 0, "aucune erreur de page", erreurs.slice(0, 5));
  await browser.close();
  console.log("\n" + (problemes.length ? "❌ " + problemes.length + " problème(s)" :
    "✅ Effacement du plan ouvert : rien n'est réécrit après coup"));
  process.exit(problemes.length ? 1 : 0);
})().catch(function (e) {
  console.error(e);
  lancerNavigateur.fermerTout().then(function () { process.exit(2); });   // navigateurs fermés avant de sortir
});
