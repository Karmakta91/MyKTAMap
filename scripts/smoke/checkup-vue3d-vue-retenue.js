#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-vue3d-vue-retenue.js — checkup (Playwright, pas un hook) : vue d'édition de la 3D retenue par plan, au
// doigt sur iPad émulé, stockage libre puis stockage du site PLEIN (js/vue3dApi.js > _lireEdition, _retenirEdition ;
// js/config.js > get/setPlanEditionVue3D, _readPlanPrefs, _writePlanPrefs, ktaStockagePlein)
// =====================================================================
// Bouton cube, ⚙️, ✏️ et ✕ touchés (tap), jamais l'API :
//   (a) stockage libre : ouverte à hauteur d'yeux, ✏️ → édition, ✕, rouverte en édition ; ✏️ → hauteur d'yeux, ✕,
//       rouverte à hauteur d'yeux (le cas signalé) ;
//   (b) stockage plein (localStorage rempli jusqu'au QuotaExceededError par le test) : édition retenue avant, ✏️ →
//       hauteur d'yeux, ✕, rouverte à hauteur d'yeux ; une autre préférence du plan gardée ; un seul toast warn
//       « mémoire pleine » malgré plusieurs écritures refusées ; place libérée : l'écriture suivante arrive au stockage.
// iPad simulé (UA « Macintosh », maxTouchPoints 5, toucher). Moteurs : KTA_MOTEURS (Chromium puis WebKit par défaut).
// Usage : node scripts/smoke/checkup-vue3d-vue-retenue.js (SMOKE_PORT pour une autre copie) ·
//   doc : docs/architecture/vue3d.md § vue d'édition retenue, docs/architecture/perf-memory.md § localStorage plein
// =====================================================================
"use strict";

const { moteurs, lancerMoteur } = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const UA_IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) " +
  "Version/18.0 Safari/605.1.15";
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
  console.log("  ❌ " + msg + (detail === undefined ? "" : " — " + JSON.stringify(detail)));
}

async function nouvellePage(nav) {
  const ctx = await nav.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: "block", hasTouch: true,
    deviceScaleFactor: 2, userAgent: UA_IPAD });
  const page = await ctx.newPage();
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* stockage refusé */ } }
    Object.defineProperty(Navigator.prototype, "maxTouchPoints", { get: function () { return 5; } });
  }, LS_PREGATES);
  page.on("pageerror", function (e) { verifier(false, "pageerror : " + e.message); });
  page.on("console", function (m) {
    const t = m.text();
    if (/\[I18n\] Clé manquante/.test(t)) verifier(false, "i18n : " + t);
  });
  return page;
}

async function ouvrirPlan(page) {
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await attendre(page, function () {
    return !!window.PlanRegistry && typeof window.chargerPlanDuRegistre === "function" &&
      window.PlanRegistry.getAll().length > 0;
  }, 20000);
  await page.waitForTimeout(1500);
  await page.evaluate(function () {
    const b = document.getElementById("kta-alert-ok"); if (b) b.click();
    const tous = window.PlanRegistry.getAll();
    const p = tous.find(function (x) { return /fictif/i.test(x.name || ""); }) || tous[0];
    window.__pret = false;
    Promise.resolve(window.chargerPlanDuRegistre(p.id)).then(function () { window.__pret = true; });
  });
  await attendre(page, function () { return window.__pret && !!window.map && !!window.PLAN_CONFIG; }, 40000);
  await attendre(page, function () {
    return !document.getElementById("splashOverlay") && !document.getElementById("kta-rideau-boot");
  }, 30000);
  await page.waitForTimeout(1000);
  await page.evaluate(function () {
    const m = document.getElementById("kta-session-modal");
    if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
    // Toasts émis comptés (ils partent seuls au bout de quelques secondes).
    window.__toasts = [];
    const o = window.OOMGuard.showToast;
    window.OOMGuard.showToast = function (msg, type) {
      window.__toasts.push({ msg: String(msg), type: type || "warn" });
      return o.apply(this, arguments);
    };
  });
  await page.evaluate(function () { return window.ktaChargerVue3D(); });
}

// Ouverture par le bouton cube, au doigt ; rend la vue de l'état (« yeux » | « plongee »).
async function ouvrir(page) {
  await page.tap(".kta-vue3d-ctrl a");
  await attendre(page, function () {
    return !!window.KtaVue3D && !!document.getElementById("kta-vue3d") && !!window.KtaVue3D.etat();
  }, 30000);
  await page.waitForTimeout(400);
  return page.evaluate(function () { return window.KtaVue3D.etat().vue; });
}
// « Regarder » dans la tuile ⚙️ (onglet Vue, celui du départ), au doigt : l'autre des deux vues.
async function basculer(page) {
  const ouverte = await page.evaluate(function () {
    const t = document.getElementById("kta-v3d-reglages"); return !!t && !t.hidden;
  });
  if (!ouverte) await page.tap('#kta-vue3d [data-v3d="reglages"]');
  const vers = await page.evaluate(function () { return window.KtaVue3D.etat().vue === "plongee" ? "yeux" : "vue"; });
  await page.tap('#kta-vue3d [data-v3d="' + vers + '"]');
  await page.waitForTimeout(200);
  return page.evaluate(function () { return window.KtaVue3D.etat().vue; });
}
// ✕ au doigt ; « Je suis ici ? » n'est pas posée (tracker arrêté).
async function fermer(page) {
  await page.tap('#kta-vue3d [data-v3d="fermer"]');
  await attendre(page, function () { return !document.getElementById("kta-vue3d"); }, 10000);
  await page.waitForTimeout(200);
}

async function sectionStockageLibre(page) {
  await page.evaluate(function () { window.setPlanEditionVue3D(null, { on: false }); });
  const v0 = await ouvrir(page);
  const v1 = await basculer(page);
  await fermer(page);
  const v2 = await ouvrir(page);
  verifier(v0 === "yeux" && v1 === "plongee" && v2 === "plongee",
    "(a) ✏️ → édition, ✕, rouverte en édition", { v0: v0, v1: v1, v2: v2 });
  const v3 = await basculer(page);
  await fermer(page);
  const v4 = await ouvrir(page);
  await fermer(page);
  verifier(v3 === "yeux" && v4 === "yeux", "(a) ✏️ → hauteur d'yeux, ✕, rouverte à hauteur d'yeux", { v3: v3, v4: v4 });
  const t = await page.evaluate(function () { return window.__toasts.length; });
  verifier(t === 0 || (await page.evaluate(function () {
    const msg = window.I18n.t("stockage.plein.toast");
    return !window.__toasts.some(function (x) { return x.msg === msg; });
  })), "(a) stockage libre : aucun toast « mémoire pleine »");
}

// Remplissage jusqu'au refus, par blocs de plus en plus petits, puis des clés d'un caractère : plus rien ne passe.
// Rappelable (complète) ; clés gardées dans window.__remplissage pour les retirer.
function remplir(page) {
  return page.evaluate(function () {
    // 🩸 Journal de débogage figé (debug.js > _save réécrit kta_debug_logs à chaque log, 300 lignes tournantes) : en
    // raccourcissant, il libère quelques octets et l'écriture suivante passerait au hasard (vu sous WebKit).
    if (!window.__ecrireVrai) {
      const vrai = window.__ecrireVrai = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (k === "kta_debug_logs" && window.__remplissage && window.__remplissage.length) {
          throw new DOMException("journal figé par le checkup", "QuotaExceededError");
        }
        const r = vrai.call(this, k, v);
        if (window.__remplissage && window.__remplissage.length) window.__passes.push(k + " " + String(v).length);
        return r;
      };
      const retirerVrai = Storage.prototype.removeItem;
      Storage.prototype.removeItem = function (k) {
        if (window.__remplissage && window.__remplissage.length && window.__remplissage.indexOf(k) < 0) {
          window.__passes.push("retirée " + k);
        }
        return retirerVrai.call(this, k);
      };
    }
    window.__passes = [];
    const cles = window.__remplissage || (window.__remplissage = []);
    let taille = 512 * 1024, erreur = null;
    while (taille >= 1) {
      const k = "kta_test_remplir_" + cles.length;
      try { localStorage.setItem(k, "x".repeat(taille)); cles.push(k); } catch (e) {
        erreur = e.name; taille = Math.floor(taille / 2);
      }
    }
    for (let c = 0; c < 4000; c++) {
      const k = String.fromCharCode(0x4e00 + c);
      if (localStorage.getItem(k) !== null) continue;
      try { localStorage.setItem(k, ""); cles.push(k); } catch (e) { break; }
    }
    // 🩸 WebKit refuse une clé NOUVELLE avec ~1 000 caractères encore libres, mais laisse grandir une clé existante :
    // la dernière clé de remplissage est allongée jusqu'au refus.
    const der = cles.filter(function (k) { return /^kta_test_remplir_/.test(k); }).pop();
    for (let ajout = 4096; der && ajout >= 1;) {
      try { localStorage.setItem(der, localStorage.getItem(der) + "x".repeat(ajout)); } catch (e) { ajout = Math.floor(ajout / 2); }
    }
    let refuse = false;
    try { localStorage.setItem("k", "1"); localStorage.removeItem("k"); } catch (e) { refuse = true; }
    return { cles: cles.length, erreur: erreur, refuse: refuse };
  });
}

async function sectionStockagePlein(page) {
  // Édition retenue et une autre préférence du plan posée, stockage encore libre.
  const avant = await page.evaluate(function () {
    // 🩸 Zoom et inclinaison courts : la bascule vers « yeux » allonge la valeur (« false » au lieu de « true »). Une
    // valeur qui raccourcit passe même stockage plein (le navigateur compte la place libérée) : c'est pourquoi
    // l'édition se retenait et la hauteur d'yeux non.
    window.setPlanEditionVue3D(null, { on: true, recul: 20, inclinaison: 60 });
    window.setPlanDistTotTousNiveaux(null, true);
    return { edition: window.getPlanEditionVue3D(), dist: window.getPlanDistTotTousNiveaux() };
  });
  verifier(avant.edition && avant.edition.on === true && avant.dist === true,
    "(b) avant : édition retenue, 📏 tous niveaux coché", avant);
  // 🩸 Rempli APRÈS l'ouverture et juste avant la bascule : l'app libère parfois quelques octets entre-temps (une clé
  // retirée ou raccourcie), et la bascule passerait.
  const v0 = await ouvrir(page);
  const plein = await remplir(page);
  verifier(plein.refuse && /quota/i.test(plein.erreur || ""), "(b) localStorage plein (QuotaExceededError)", plein);
  const v1 = await basculer(page);
  await fermer(page);
  const v2 = await ouvrir(page);
  verifier(v0 === "plongee" && v1 === "yeux" && v2 === "yeux",
    "(b) stockage plein : ✏️ → hauteur d'yeux, ✕, rouverte à hauteur d'yeux", { v0: v0, v1: v1, v2: v2,
      passees: await page.evaluate(function () { return window.__passes; }) });
  // D'autres écritures refusées : un seul toast.
  await remplir(page);
  await basculer(page);
  await basculer(page);
  await fermer(page);
  await page.evaluate(function () { window.setPlanDistTotTousNiveaux(null, true); });
  await page.waitForTimeout(800);
  const t = await page.evaluate(function () {
    const msg = window.I18n.t("stockage.plein.toast");
    const dom = Array.prototype.some.call(document.querySelectorAll(".kta-toast.kta-toast-warn .kta-toast-msg"),
      function (el) { return el.textContent === msg; });
    return { n: window.__toasts.filter(function (x) { return x.msg === msg; }).length,
      types: window.__toasts.filter(function (x) { return x.msg === msg; }).map(function (x) { return x.type; }),
      dom: dom, msg: msg, dist: window.getPlanDistTotTousNiveaux(), edition: window.getPlanEditionVue3D() };
  });
  verifier(t.n === 1 && t.types[0] === "warn" && t.dom && !/stockage\.plein/.test(t.msg),
    "(b) un seul toast warn « mémoire pleine », affiché, texte du dictionnaire", t);
  verifier(t.dist === true && t.edition && t.edition.on === false,
    "(b) autres préférences du plan gardées (📏 tous niveaux), vue retenue pour la session", t);
  // Réglages du plan effacés stockage plein (Réglages › réinitialiser, plan supprimé) : la copie de la page part aussi.
  const efface = await page.evaluate(function () {
    const autre = "v3d-checkup-plein-efface";
    window.setPlanDistTotTousNiveaux(autre, true);
    const avant = window.getPlanDistTotTousNiveaux(autre);
    window.ktaEffacerPrefsPlan(autre);
    return { avant: avant, apres: window.getPlanDistTotTousNiveaux(autre) };
  });
  verifier(efface.avant === true && efface.apres === false,
    "(b) stockage plein : réglages d'un plan effacés, la copie de la page ne les fait pas revenir", efface);
  // Place libérée : l'écriture suivante arrive au stockage (plus de copie en mémoire qui masquerait la suite).
  const libre = await page.evaluate(function () {
    window.__remplissage.forEach(function (k) { localStorage.removeItem(k); });
    window.__remplissage = [];
    window.setPlanEditionVue3D(null, { on: true });
    const brut = localStorage.getItem("myktamap_plan_prefs_" + (window._currentLoadedPlanId || "default"));
    let p = null;
    try { p = JSON.parse(brut); } catch (e) { p = null; }
    return { on: p && p.vue3dEdition ? p.vue3dEdition.on : null, dist: p ? p.distTotTousNiveaux : null };
  });
  verifier(libre.on === true && libre.dist === true,
    "(b) place libérée : vue et autres préférences écrites au stockage", libre);
  const v3 = await ouvrir(page);
  await fermer(page);
  verifier(v3 === "plongee", "(b) place libérée : rouverte en édition", v3);
  await page.evaluate(function () { window.setPlanEditionVue3D(null, { on: false }); window.setPlanDistTotTousNiveaux(null, false); });
}

(async function main() {
  for (const m of moteurs()) {
    let nav = null;
    MOTEUR = m;
    console.log("\n══ " + m + " (iPad émulé, au doigt) ══");
    try {
      nav = await lancerMoteur(m);
      if (!nav) { problemes.push(m + " absent : moteur non joué"); continue; }
      const page = await nouvellePage(nav);
      await ouvrirPlan(page);
      await sectionStockageLibre(page);
      await sectionStockagePlein(page);
      await page.context().close();
    } catch (e) {
      problemes.push(m + " : exception : " + (e && e.stack || e));
      console.log("  ❌ exception : " + (e && e.stack || e));
    } finally {
      if (nav) await nav.close();
    }
  }
  console.log("\n" + (problemes.length ? "❌ " + problemes.length + " problème(s)" :
    "✅ vue d'édition retenue : " + okN + " vérifications OK"));
  process.exit(problemes.length ? 1 : 0);
})();
