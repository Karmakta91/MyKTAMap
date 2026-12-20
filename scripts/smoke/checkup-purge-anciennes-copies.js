#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-purge-anciennes-copies.js — checkup (Playwright, pas un hook) : anciennes copies de session en localStorage
// et refus d'écriture qui préviennent (js/sessionStore.js > purgerAnciennesCopies, _migrer ; js/config.js >
// ktaStockagePlein ; js/sessionPersist.js > fenêtre « Mémoire des sessions pleine »)
// =====================================================================
// Téléphone 390×844, Chromium puis WebKit, une page rechargée entre les étapes (IndexedDB du contexte gardé) :
//   (a) copies localStorage migrées vers IndexedDB (copie relue identique, registre `migration`) ;
//   (b) garde de 7 jours : la copie migrée il y a 8 jours part, celle de 6 jours reste, la copie IDB reste ;
//   (c) démarrage en repli `ls` (base des sessions coupée) puis retour en IndexedDB : la session plus récente est
//       recopiée, la date de PREMIÈRE copie vérifiée est gardée (le compteur ne repart pas de zéro) ;
//   (d) purge d'urgence dès 80 % du localStorage (compte de WebKit) : rien à 72 %, à 85 % les copies partent
//       après un 📦 Backup (raison `migration-idb`) ;
//   (e) réglage refusé faute de place (config.js > ktaStockagePlein) : un seul événement `mktm:stockage-plein`,
//       la purge d'urgence s'en déclenche une fois (un second événement ne la relance pas) ;
//   (f) repli `ls`, plan ouvert, session refusée faute de place : un seul événement, une seule fenêtre « Mémoire
//       des sessions pleine » (capture 390 px dans $PURGE_SHOTS, défaut : dossier temporaire).
// Usage : node scripts/smoke/checkup-purge-anciennes-copies.js (SMOKE_PORT pour une autre copie ; KTA_MOTEURS) ·
//   doc : docs/architecture/session-data.md §9.0
// =====================================================================
"use strict";

const path = require("path");
const os = require("os");
const fs = require("fs");
const { moteurs, lancerMoteur } = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const SHOTS = process.env.PURGE_SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "kta-purge-"));
const JOUR = 24 * 3600 * 1000;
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
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* stockage plein : déjà posé */ } }
    // Base des sessions seule coupée (repli « ls ») : le reste de l'app garde IndexedDB (registre des plans, Backups).
    if (sessionStorage.getItem("kta_test_sans_idb") === "1") {
      const vrai = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function (nom) {
        if (nom === "myktamap_sessions") throw new DOMException("coupée par le checkup", "InvalidStateError");
        return vrai.apply(this, arguments);
      };
    }
    // 🩸 Journal de débogage figé (debug.js réécrit kta_debug_logs à chaque log) : sinon le remplissage visé bouge.
    const vraiSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === "kta_debug_logs") return undefined;
      return vraiSet.call(this, k, v);
    };
    window.__evtPlein = 0;
    window.addEventListener("mktm:stockage-plein", function () { window.__evtPlein++; });
  }, LS_PREGATES);
  page.on("pageerror", function (e) { verifier(false, "pageerror : " + e.message); });
  page.on("console", function (m) {
    const t = m.text();
    if (/\[I18n\] Clé manquante/.test(t)) verifier(false, "i18n : " + t);
  });
  return page;
}

async function charger(page, sansIdb) {
  await page.evaluate(function (s) {
    if (s) sessionStorage.setItem("kta_test_sans_idb", "1"); else sessionStorage.removeItem("kta_test_sans_idb");
  }, !!sansIdb).catch(function () { /* première page : about:blank */ });
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await attendre(page, function () {
    return !!window.KtaSessionStore && window.KtaSessionStore.mode() !== "attente" &&
      document.body.classList.contains("kta-loader-active");
  }, 30000);
  await page.waitForTimeout(1500);   // purge de fin de démarrage (Backup éventuel) hors de la chaîne d'init
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
}

// Session minimale, JSON ASCII (le compte du localStorage reste simple à viser).
function brut(planId, savedAt, note) {
  return JSON.stringify({ version: 1, planId: planId, planName: "Essai " + planId, savedAt: savedAt,
    editorPoints: [{ uid: "pt_" + planId, name: note, x: 10, y: 10, level: 0, tags: ["salle"] }],
    roads: [], zones: [], measure: [] });
}

function lireMigration(page) {
  return page.evaluate(function () {
    return new Promise(function (res, rej) {
      const r = indexedDB.open("myktamap_sessions");
      r.onerror = function () { rej(r.error); };
      r.onsuccess = function () {
        const db = r.result, out = {};
        const req = db.transaction(["migration"], "readonly").objectStore("migration").getAll();
        req.onsuccess = function () { (req.result || []).forEach(function (x) { out[x.planId] = x.le; }); db.close(); res(out); };
        req.onerror = function () { db.close(); rej(req.error); };
      };
    });
  });
}
function poserMigration(page, valeurs) {
  return page.evaluate(function (v) {
    return new Promise(function (res, rej) {
      const r = indexedDB.open("myktamap_sessions");
      r.onerror = function () { rej(r.error); };
      r.onsuccess = function () {
        const db = r.result, tx = db.transaction(["migration"], "readwrite");
        for (const k in v) tx.objectStore("migration").put({ planId: k, le: v[k] });
        tx.oncomplete = function () { db.close(); res(true); };
        tx.onerror = function () { db.close(); rej(tx.error); };
      };
    });
  }, valeurs);
}
function etat(page, ids) {
  return page.evaluate(function (ids) {
    const S = window.KtaSessionStore, out = { mode: S.mode(), ratio: S.etat().lsRatio, ls: {}, idb: {} };
    ids.forEach(function (id) {
      out.ls[id] = localStorage.getItem(S.PREFIXE_LS + id);
      out.idb[id] = S.mode() === "idb" ? S.lire(id) : null;
    });
    return out;
  }, ids);
}
// Remplit le localStorage jusqu'à `part` de la limite (clé de remplissage d'un autre outil, ASCII).
function remplir(page, part) {
  return page.evaluate(function (part) {
    const C = window.ktaCompteLocalStorage, cle = "kta_test_remplissage";
    localStorage.removeItem(cle);
    const reste = Math.round(C.LIMITE * part) - C.total() - cle.length;
    if (reste > 0) localStorage.setItem(cle, "r".repeat(reste));
    return C.total() / C.LIMITE;
  }, part);
}
function backups(page, planId) {
  return page.evaluate(function (id) {
    return window.SessionBackups.listAll().then(function (a) {
      return a.filter(function (b) { return b.planId === id; }).map(function (b) { return b.reason; });
    });
  }, planId);
}

async function parcours(nav) {
  const page = await nouvellePage(nav);
  const T0 = new Date(Date.now() - 10 * JOUR).toISOString();
  const IDS = ["essai-8j", "essai-6j", "essai-repli"];

  // (a) copies d'avant la migration
  await charger(page);
  await page.evaluate(function (a) {
    a.ids.forEach(function (id) { localStorage.setItem("myktamap_session_v1_" + id, a.b[id]); });
  }, { ids: IDS, b: Object.fromEntries(IDS.map(function (id) { return [id, brut(id, T0, "avant " + id)]; })) });
  await charger(page);
  let e = await etat(page, IDS);
  let mig = await lireMigration(page);
  verifier(e.mode === "idb" && IDS.every(function (id) { return e.idb[id] && e.idb[id] === e.ls[id] && mig[id] > 0; }),
    "(a) trois copies localStorage migrées (copie IDB identique, registre de migration)", { e: e, mig: mig });

  // (b) garde de 7 jours
  const now = Date.now();
  await poserMigration(page, { "essai-8j": now - 8 * JOUR, "essai-6j": now - 6 * JOUR, "essai-repli": now - 5 * JOUR });
  await charger(page);
  e = await etat(page, IDS);
  verifier(e.ls["essai-8j"] === null && !!e.idb["essai-8j"],
    "(b) copie migrée il y a 8 jours : retirée du localStorage, session IDB intacte", e);
  verifier(!!e.ls["essai-6j"] && !!e.ls["essai-repli"], "(b) copies de 6 et 5 jours : gardées", e);

  // (c) démarrage en repli ls, puis retour en IndexedDB
  await charger(page, true);
  const T1 = new Date().toISOString();
  const recente = brut("essai-repli", T1, "écrite en repli");
  const ecrit = await page.evaluate(function (b) {
    try { return window.KtaSessionStore.mode() === "ls" && window.KtaSessionStore.ecrire("essai-repli", b); }
    catch (err) { return String(err); }
  }, recente);
  verifier(ecrit === true, "(c) base des sessions coupée : repli ls, session plus récente écrite en localStorage", ecrit);
  await charger(page);
  e = await etat(page, IDS);
  mig = await lireMigration(page);
  verifier(e.mode === "idb" && e.idb["essai-repli"] === recente, "(c) retour en IndexedDB : session du repli recopiée", e);
  verifier(Math.abs(mig["essai-repli"] - (now - 5 * JOUR)) < 60000,
    "(c) date de première copie gardée (" + ((Date.now() - mig["essai-repli"]) / JOUR).toFixed(2) + " j), le compteur ne repart pas de zéro",
    { le: mig["essai-repli"], attendu: now - 5 * JOUR });
  verifier(e.ls["essai-repli"] === recente, "(c) ancienne copie gardée (5 jours < 7)", e.ls["essai-repli"] && e.ls["essai-repli"].length);

  // (d) purge d'urgence dès 80 %
  const r72 = await remplir(page, 0.72);
  await charger(page);
  e = await etat(page, IDS);
  verifier(!!e.ls["essai-6j"] && !!e.ls["essai-repli"], "(d) localStorage à " + Math.round(r72 * 100) + " % : rien retiré", e.ratio);
  const r85 = await remplir(page, 0.85);
  await charger(page);
  await attendre(page, function () { return localStorage.getItem("myktamap_session_v1_essai-6j") === null; }, 8000).catch(function () { /* vu ci-dessous */ });
  e = await etat(page, IDS);
  const b6 = await backups(page, "essai-6j");
  verifier(e.ls["essai-6j"] === null && e.ls["essai-repli"] === null && !!e.idb["essai-6j"] && e.idb["essai-repli"] === recente,
    "(d) localStorage à " + Math.round(r85 * 100) + " % : copies retirées, sessions IDB intactes", e);
  verifier(b6.indexOf("migration-idb") >= 0, "(d) 📦 Backup pris avant le retrait (raison migration-idb)", b6);
  await page.evaluate(function () { localStorage.removeItem("kta_test_remplissage"); });

  // (e) réglage refusé faute de place → événement, purge d'urgence une fois
  await page.evaluate(function (b) { localStorage.setItem("myktamap_session_v1_essai-evt", b); }, brut("essai-evt", T0, "évt"));
  await charger(page);
  const avant = await etat(page, ["essai-evt"]);
  verifier(!!avant.ls["essai-evt"] && !!avant.idb["essai-evt"], "(e) copie fraîchement migrée, gardée (localStorage bas)", avant);
  const refus = await page.evaluate(function () {
    const vrai = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === "app_user_prefs") throw new DOMException("plein", "QuotaExceededError");
      return vrai.call(this, k, v);
    };
    window.setGlobalPodoOption("podoNouveau", true);
    window.setGlobalPodoOption("podoNouveau", false);
    Storage.prototype.setItem = vrai;
    return { evt: window.__evtPlein, vu: window.ktaStockagePlein.vu() };
  });
  verifier(refus.evt === 1 && refus.vu, "(e) deux réglages refusés : un seul événement mktm:stockage-plein", refus);
  await attendre(page, function () { return localStorage.getItem("myktamap_session_v1_essai-evt") === null; }, 8000).catch(function () { /* vu ci-dessous */ });
  e = await etat(page, ["essai-evt"]);
  const bEvt = await backups(page, "essai-evt");
  verifier(e.ls["essai-evt"] === null && !!e.idb["essai-evt"] && bEvt.indexOf("migration-idb") >= 0,
    "(e) la purge d'urgence s'en déclenche : copie retirée après Backup, session IDB intacte", { e: e, b: bEvt });
  const purges = await page.evaluate(function () {
    const avant = window.KtaSessionStore.etat().purgesUrgence;
    window.dispatchEvent(new CustomEvent("mktm:stockage-plein"));
    return { avant: avant, apres: window.KtaSessionStore.etat().purgesUrgence };
  });
  verifier(purges.avant === 1 && purges.apres === 1, "(e) second événement : la purge d'urgence ne repart pas", purges);

  // (f) repli ls, plan ouvert, session refusée
  await charger(page, true);
  await page.evaluate(function () {
    const tous = window.PlanRegistry.getAll();
    const p = tous.find(function (x) { return /fictif/i.test(x.name || ""); }) || tous[0];
    window.__pret = false;
    Promise.resolve(window.chargerPlanDuRegistre(p.id)).then(function () { window.__pret = true; });
  });
  await attendre(page, function () { return window.__pret && !!window.map && !!window.SessionPersist; }, 60000);
  await page.waitForTimeout(3000);
  await page.evaluate(function () {
    const m = document.getElementById("kta-session-modal"); if (m) m.remove();
    window.__evtPlein = 0;
    const vrai = Storage.prototype.setItem;
    window.__vraiSet = vrai;
    Storage.prototype.setItem = function (k, v) {
      if (k.indexOf("myktamap_session_v1_") === 0) throw new DOMException("plein", "QuotaExceededError");
      return vrai.call(this, k, v);
    };
    const c = window.map.getCenter(), H = window.APP_CONFIG.imageHeight;
    window.setEditorPoints(window.getEditorPoints().concat([{ uid: "pt_refus", id: "PoiRefus", name: "PoiRefus",
      x: c.lng, y: H - c.lat, level: 0, tags: ["salle"], description: "" }]));
  });
  await page.waitForTimeout(6000);   // plusieurs ticks : chaque essai est refusé
  const f = await page.evaluate(function () {
    const titre = window.I18n.t("session.memoire.pleinTitre").replace(/^\W+/, "");
    const fen = Array.prototype.filter.call(document.querySelectorAll(".kta-readme-modal-titre"), function (t) {
      return t.textContent.indexOf(titre) >= 0 && t.getBoundingClientRect().width > 0;
    });
    return { mode: window.KtaSessionStore.mode(), evt: window.__evtPlein, fenetres: fen.length,
      ko: window.SessionPersist.getLastSaveInfo ? window.SessionPersist.getLastSaveInfo() : null };
  });
  verifier(f.mode === "ls" && f.evt === 1, "(f) repli ls, session refusée à chaque tick : un seul événement mktm:stockage-plein", f);
  verifier(f.fenetres === 1, "(f) une seule fenêtre « Mémoire des sessions pleine »", f);
  const shot = path.join(SHOTS, MOTEUR + "-f-memoire-pleine.png");
  await page.screenshot({ path: shot });
  console.log("  📷 " + shot);
  await page.evaluate(function () { Storage.prototype.setItem = window.__vraiSet; });
  await page.context().close();
}

(async function main() {
  for (const m of moteurs()) {
    let nav = null;
    MOTEUR = m;
    console.log("\n══ " + m + " (téléphone 390×844) ══");
    try {
      nav = await lancerMoteur(m);
      if (!nav) { problemes.push(m + " absent : moteur non joué"); continue; }
      await parcours(nav);
    } catch (e) {
      problemes.push(m + " : exception : " + (e && e.stack || e));
      console.log("  ❌ exception : " + (e && e.stack || e));
    } finally {
      if (nav) await nav.close();
    }
  }
  console.log("\n" + (problemes.length ? "❌ " + problemes.length + " problème(s)" :
    "✅ anciennes copies et refus d'écriture : " + okN + " vérifications OK"));
  process.exit(problemes.length ? 1 : 0);
})();
