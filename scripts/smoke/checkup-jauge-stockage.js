#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-jauge-stockage.js — checkup (Playwright, pas un hook) : jauge du stockage local dans l'Inspecteur
// (js/memInspector.js > _collectLocalStorage ; js/sessionStore.js > ktaCompteLocalStorage ;
// js/config.js > ktaStockagePlein.vu)
// =====================================================================
// Téléphone 390×844, Inspecteur ouvert par ⚙️ Configuration › Voir l'état mémoire (clics), Chromium puis WebKit :
//   (a) au démarrage : jauge basse, total = somme recalculée ici (nom + valeur, modèle de WebKit), clés triées ;
//   (b) rempli à ~95 % (clé ASCII, clé avec un signe hors Latin-1 comptée double, deux clés d'un autre outil) :
//       jauge en alerte (rouge, texte en kta-tx-err), total exact, plus grosses clés dans l'ordre, autres clés
//       groupées sans leur nom, rapport copié avec la ligne de jauge ;
//   (c) rempli jusqu'au refus du navigateur : la jauge dit 100 % (± 0,5) — le modèle colle au compte réel ;
//       réglage refusé (config.js) → rappel en tête de l'Inspecteur ;
//   (d) page neuve : écriture refusée par ktaStockageLocal.ecrire (événement mktm:stockage-plein) → rappel aussi.
// Captures 390 px dans $JAUGE_SHOTS (défaut : dossier temporaire). Moteurs : KTA_MOTEURS.
// Usage : node scripts/smoke/checkup-jauge-stockage.js (SMOKE_PORT pour une autre copie) ·
//   doc : docs/architecture/perf-memory.md §60.2
// =====================================================================
"use strict";

const path = require("path");
const os = require("os");
const fs = require("fs");
const { moteurs, lancerMoteur } = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const SHOTS = process.env.JAUGE_SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "kta-jauge-"));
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
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", hasTouch: true,
    deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* stockage refusé */ } }
    // 🩸 Journal de débogage figé pendant les mesures (debug.js réécrit kta_debug_logs à chaque log) : sinon le total
    // bouge entre le calcul du checkup et celui de l'Inspecteur.
    const vrai = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === "kta_debug_logs" && window.__figer) throw new DOMException("journal figé par le checkup", "QuotaExceededError");
      return vrai.call(this, k, v);
    };
  }, LS_PREGATES);
  page.on("pageerror", function (e) { verifier(false, "pageerror : " + e.message); });
  page.on("console", function (m) {
    const t = m.text();
    if (/\[I18n\] Clé manquante/.test(t)) verifier(false, "i18n : " + t);
  });
  return page;
}

async function accueil(page) {
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await attendre(page, function () {
    return !!window.MemInspector && !!document.getElementById("loaderConfigBtn") &&
      document.body.classList.contains("kta-loader-active");
  }, 30000);
  await page.waitForTimeout(1500);
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
}

// ⚙️ Configuration puis « Voir l'état mémoire », par de vrais clics (bouton hors écran : défilé d'abord).
async function ouvrirInspecteur(page) {
  await page.evaluate(function () { const m = document.getElementById("kta-mem-inspector-modal"); if (m) window.MemInspector.fermer(); });
  await page.locator("#loaderConfigBtn").click();
  await page.waitForTimeout(500);
  // Groupe « Système & maintenance » replié par défaut : ouvert par son titre s'il l'est.
  const groupe = page.locator('[data-cfg-group="config.group.system"] .kta-cfg-group-titre');
  if (!(await page.locator("#loaderMemInspectorBtn").isVisible())) {
    await groupe.scrollIntoViewIfNeeded();
    await groupe.click();
    await page.waitForTimeout(300);
  }
  const btn = page.locator("#loaderMemInspectorBtn");
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await attendre(page, function () { return !!document.getElementById("kta-mem-ls"); }, 15000);
}
async function rafraichir(page) {
  await page.evaluate(function () { const s = document.getElementById("kta-mem-ls"); if (s) s.remove(); });
  await page.locator("#kta-mem-refresh").click();
  await attendre(page, function () { return !!document.getElementById("kta-mem-ls"); }, 15000);
}

// Lecture de la jauge rendue + recalcul indépendant (même évaluation, journal figé).
function lire(page) {
  return page.evaluate(function (limite) {
    const octets = function (s) { s = String(s == null ? "" : s); return /[^\u0000-\u00ff]/.test(s) ? s.length * 2 : s.length; };
    let total = 0, car = 0;
    const app = [], autres = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i), v = localStorage.getItem(k) || "";
      const n = octets(k) + octets(v);
      total += n; car += k.length + v.length;
      if (/^myktamap_/i.test(k) || k === "app_user_prefs" || /^kta_/i.test(k)) app.push({ k: k, n: n }); else autres.push({ k: k, n: n });
    }
    app.sort(function (a, b) { return b.n - a.n; });
    const loc = window.ktaLocale ? window.ktaLocale() : "fr-FR";
    const mo = function (o) {
      const enMo = o >= 0.1 * 1048576;
      return (o / (enMo ? 1048576 : 1024)).toLocaleString(loc, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) +
        " " + window.I18n.t(enMo ? "meminsp.ls.unite" : "meminsp.ls.uniteKo");
    };
    const sec = document.getElementById("kta-mem-ls");
    const chiffres = document.getElementById("kta-mem-ls-chiffres");
    const barre = sec.querySelector(".kta-memoire-barre");
    const meter = sec.querySelector("[role=meter]");
    const lignes = Array.prototype.map.call(sec.querySelectorAll("#kta-mem-ls-table tbody tr"), function (tr) {
      const code = tr.querySelector("code");
      return { cle: code ? code.textContent : null, autres: tr.getAttribute("data-autres") === "1",
        n: Number(tr.querySelector("[data-octets]").getAttribute("data-octets")), texte: tr.textContent };
    });
    const boite = document.querySelector("#kta-mem-inspector-modal .kta-readme-modal-boite").getBoundingClientRect();
    const croix = document.getElementById("kta-mem-close").getBoundingClientRect();
    const corps = document.getElementById("kta-mem-corps");
    return {
      total: total, car: car, app: app, autresN: autres.length, autresOctets: autres.reduce(function (s, x) { return s + x.n; }, 0),
      autresNoms: autres.map(function (x) { return x.k; }),
      attendu: mo(total), pctAttendu: Math.round(total / limite * 100),
      phrase: window.I18n.t("meminsp.ls.jauge", { occupe: mo(total), limite: mo(limite), pct: Math.round(total / limite * 100) }),
      chiffres: chiffres.textContent, erreur: chiffres.classList.contains("kta-tx-err"),
      couleur: getComputedStyle(chiffres).color, barreClasse: barre.className, largeur: barre.style.width,
      aria: Number(meter.getAttribute("aria-valuenow")), lignes: lignes, sectionTexte: sec.textContent,
      aide: !!document.getElementById("kta-mem-ls-aide"), rappel: !!document.getElementById("kta-mem-plein-vu"),
      rappelPremier: (function () {
        const r = document.getElementById("kta-mem-plein-vu");
        return !!r && r.previousElementSibling && r.previousElementSibling.classList.contains("kta-mem-header-stamp");
      })(),
      debordeH: corps.scrollWidth > corps.clientWidth + 1,
      croixHautDroite: croix.right <= boite.right + 1 && croix.right > boite.right - 60 && croix.top < boite.top + 60,
      vu: window.ktaStockagePlein.vu()
    };
  }, LIMITE);
}

function verifierTotal(r, etiquette) {
  verifier(r.chiffres === r.phrase,
    etiquette + " : chiffres = somme recalculée (" + r.chiffres + ")", r);
  const somme = r.lignes.reduce(function (s, l) { return s + l.n; }, 0);
  verifier(somme === r.total, etiquette + " : lignes du tableau = total exact (" + somme + " octets)", { somme: somme, total: r.total });
  const tri = r.lignes.every(function (l, i) { return i === 0 || r.lignes[i - 1].n >= l.n; });
  verifier(tri, etiquette + " : lignes triées de la plus grosse à la plus petite");
  const appLignes = r.lignes.filter(function (l) { return !l.autres; });
  const ordre = appLignes.every(function (l, i) { return r.app[i] && l.n === r.app[i].n; });
  verifier(ordre && appLignes.length === r.app.length, etiquette + " : chaque clé compte nom + valeur", { ui: appLignes.slice(0, 4), calc: r.app.slice(0, 4) });
  verifier(!r.debordeH && r.croixHautDroite, etiquette + " : rien ne déborde à 390 px, croix en haut à droite", r);
}

async function capture(page, nom) {
  await page.evaluate(function () { document.getElementById("kta-mem-ls").scrollIntoView({ block: "start" }); });
  await page.waitForTimeout(250);
  const f = path.join(SHOTS, MOTEUR + "-" + nom + ".png");
  await page.screenshot({ path: f });
  console.log("  📷 " + f);
}

async function sectionVide(page) {
  await ouvrirInspecteur(page);
  await page.evaluate(function () { window.__figer = true; });
  await rafraichir(page);
  const r = await lire(page);
  verifier(r.pctAttendu < 20 && /kta-memoire-ok/.test(r.barreClasse) && !r.erreur,
    "(a) démarrage : jauge basse, barre verte, pas d'alerte (" + r.chiffres + ")", r);
  verifier(!r.rappel && !r.vu, "(a) aucun rappel de stockage plein", { rappel: r.rappel, vu: r.vu });
  verifier(r.aide, "(a) ligne d'aide présente");
  verifierTotal(r, "(a)");
  await capture(page, "a-demarrage");
}

async function sectionRemplie(page) {
  const pose = await page.evaluate(function (limite) {
    const octets = function (s) { return /[^\u0000-\u00ff]/.test(s) ? s.length * 2 : s.length; };
    let deja = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i); deja += octets(k) + octets(localStorage.getItem(k) || "");
    }
    // Clé avec apostrophe typographique : 2 octets par caractère sous WebKit.
    localStorage.setItem("kta_test_jauge_typo", "’".repeat(200000));
    localStorage.setItem("outil_voisin_a", "a".repeat(150000));
    localStorage.setItem("outil_voisin_b", "b".repeat(50000));
    const cle = "myktamap_test_jauge_gros";
    const reste = Math.round(limite * 0.95) - deja - (19 + 400000) - (14 + 150000) - (14 + 50000) - cle.length;
    localStorage.setItem(cle, "x".repeat(reste));
    return { deja: deja, reste: reste };
  }, LIMITE);
  await rafraichir(page);
  const r = await lire(page);
  verifier(r.pctAttendu === 95 && r.erreur && /kta-memoire-plein/.test(r.barreClasse) && r.aria === 95,
    "(b) ~95 % : jauge en alerte (barre rouge, chiffres en kta-tx-err) — " + r.chiffres, { r: r, pose: pose });
  verifierTotal(r, "(b)");
  const t = r.lignes.slice(0, 3).map(function (l) { return l.autres ? "autres" : l.cle; });
  verifier(t[0] === "myktamap_test_jauge_gros" && t[1] === "kta_test_jauge_typo" && t[2] === "autres",
    "(b) plus grosses clés dans l'ordre : grosse clé, clé hors Latin-1 (comptée double), autres", t);
  const ligneAutres = r.lignes.find(function (l) { return l.autres; });
  verifier(!!ligneAutres && ligneAutres.n === r.autresOctets && r.autresN === 2 &&
    r.autresNoms.every(function (k) { return r.sectionTexte.indexOf(k) < 0; }),
    "(b) clés d'un autre outil groupées (" + r.autresN + ", " + r.autresOctets + " octets), sans leur nom", ligneAutres);
  const rapport = await page.evaluate(function () {
    return window.MemInspector.collecter().then(function (rep) { return window.MemInspector.getReportText(rep); });
  });
  verifier(rapport.indexOf(r.attendu.trim()) > 0 && rapport.indexOf("95 %") > 0 &&
    !/outil_voisin/.test(rapport), "(b) rapport copiable : ligne de jauge, autres clés sans nom");
  await capture(page, "b-95pc");
}

async function sectionPleine(page) {
  const plein = await page.evaluate(function () {
    const cles = [];
    let taille = 256 * 1024, erreur = null;
    while (taille >= 1) {
      const k = "kta_test_jauge_r" + cles.length;
      try { localStorage.setItem(k, "x".repeat(taille)); cles.push(k); } catch (e) { erreur = e.name; taille = Math.floor(taille / 2); }
    }
    // WebKit refuse une clé neuve avant la dernière place : la dernière clé de remplissage grandit jusqu'au refus.
    const der = cles[cles.length - 1];
    for (let ajout = 4096; der && ajout >= 1;) {
      try { localStorage.setItem(der, localStorage.getItem(der) + "x".repeat(ajout)); } catch (e) { ajout = Math.floor(ajout / 2); }
    }
    return { erreur: erreur, cles: cles.length };
  });
  // Réglage refusé par le vrai chemin de config.js (préférences plus longues).
  const refus = await page.evaluate(function () {
    window.__figer = false;
    const ok = window.setGlobalPodoOption ? window.setGlobalPodoOption("podoNouveau", true) : null;
    const relu = JSON.parse(localStorage.getItem("app_user_prefs") || "{}");
    window.__figer = true;
    return { fonction: ok, ecrit: relu.podoNouveau === true, vu: window.ktaStockagePlein.vu() };
  });
  verifier(/quota/i.test(plein.erreur || "") && refus.fonction !== null && !refus.ecrit && refus.vu,
    "(c) stockage plein : réglage refusé, vu par ktaStockagePlein", { plein: plein, refus: refus });
  await rafraichir(page);
  const r = await lire(page);
  // Seule l'apostrophe typographique (200 000 car.) est comptée double sous Chromium : marge de 400 000 octets.
  const marge = MOTEUR === "webkit" ? 0.005 : 400000 / LIMITE + 0.005;
  const ratio = r.total / LIMITE;
  verifier(ratio >= 0.995 && ratio <= 1 + marge,
    "(c) plein réel du navigateur : jauge à " + (ratio * 100).toFixed(2) + " % (" + r.car + " caractères)", { ratio: ratio, marge: marge });
  verifier(r.rappel && r.rappelPremier, "(c) rappel « stockage plein » en tête, juste sous l'horodatage", r);
  verifierTotal(r, "(c)");
  await page.evaluate(function () { document.getElementById("kta-mem-corps").scrollTop = 0; });
  await page.waitForTimeout(200);
  const f = path.join(SHOTS, MOTEUR + "-c-rappel.png");
  await page.screenshot({ path: f });
  console.log("  📷 " + f);
}

async function sectionEvenement(nav) {
  const page = await nouvellePage(nav);
  await accueil(page);
  const r = await page.evaluate(function () {
    const avant = window.ktaStockagePlein.vu();
    const vrai = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === "myktamap_test_jauge_evt") throw new DOMException("plein", "QuotaExceededError");
      return vrai.call(this, k, v);
    };
    const ecrit = window.ktaStockageLocal.ecrire("myktamap_test_jauge_evt", "1");
    Storage.prototype.setItem = vrai;
    return { avant: avant, ecrit: ecrit, apres: window.ktaStockagePlein.vu() };
  });
  verifier(!r.avant && !r.ecrit && r.apres, "(d) écriture refusée par ktaStockageLocal.ecrire : vue aussi", r);
  await ouvrirInspecteur(page);
  const rappel = await page.evaluate(function () { return !!document.getElementById("kta-mem-plein-vu"); });
  verifier(rappel, "(d) rappel en tête de l'Inspecteur");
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
      const page = await nouvellePage(nav);
      await accueil(page);
      await sectionVide(page);
      await sectionRemplie(page);
      await sectionPleine(page);
      await page.context().close();
      await sectionEvenement(nav);
    } catch (e) {
      problemes.push(m + " : exception : " + (e && e.stack || e));
      console.log("  ❌ exception : " + (e && e.stack || e));
    } finally {
      if (nav) await nav.close();
    }
  }
  console.log("\n" + (problemes.length ? "❌ " + problemes.length + " problème(s)" :
    "✅ jauge du stockage local : " + okN + " vérifications OK"));
  process.exit(problemes.length ? 1 : 0);
})();
