#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-niveau-noye.js — checkup (Playwright, pas un hook pré-commit) : niveau noyé, de la saisie à la carte
// =====================================================================
// Plan multi-niveau FABRIQUÉ dans la page (image et ZIP en mémoire, rien lu ni écrit dans data/) : niveaux 0 / −1 /
// −2, le −2 noyé par le plan-config. Pour chaque moteur (Chromium puis WebKit) et chaque largeur (1024, 390) :
// A. Générateur (ZIP déposé, mode Modifier) : colonne « Noyé », −2 coché repris du ZIP ; −1 coché → ZIP généré relu :
//    niveauxNoye { "-1": true, "-2": true } (1024 seulement).
// B. Plan ouvert : getNiveauVertical(−2).noye, source « plan ».
// C. Réglages (fenêtre Niveaux : profondeur et hauteur) : −2 décoché, −1 coché → prefs, getNiveauxNoyes ; en-têtes et
//    valeurs entiers, aide de la colonne, table sans débordement à 390 px.
// D. Pastille : badge vague sur le niveau actif noyé seulement, titre qui le dit, avertissement à l'arrivée (vu en
//    notifications par défaut) ;
//    fenêtre Niveaux : vague sur le bouton du niveau noyé seulement ; badge parti quand la case est décochée.
// E. Itinéraire 0 → −2 à travers le −1 noyé : refusé, le message nomme le niveau ; C15 de « Vérifier le plan ».
// F. Vue 3D : s'ouvre et se ferme sans erreur sur ce plan (le niveau noyé n'y est pas encore montré).
// Toute erreur de page, toute clé i18n manquante : rouge.
// Usage : node scripts/smoke/checkup-niveau-noye.js (SMOKE_PORT pour une autre copie ; NN_SHOTS=<dossier> pour des
// captures, sombre et clair) · garde-fous logiques : scripts/check-niveau-noye.js, scripts/check-niveaux-verticaux.js
// =====================================================================
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { moteurs, lancerMoteur, fermerTout } = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};
const NOM_PLAN = "Plan fictif niveau noyé";

const problemes = [];
let prefixe = "";
function pb(msg) { problemes.push(prefixe + msg); console.log("  ❌ " + msg); }
function ok(msg) { console.log("  ✅ " + msg); }
function verifier(c, msg, detail) {
  if (c) ok(msg); else pb(msg + (detail !== undefined ? " " + JSON.stringify(detail) : ""));
}
async function capture(page, nom, clip) {
  if (!process.env.NN_SHOTS) return;
  fs.mkdirSync(process.env.NN_SHOTS, { recursive: true });
  await page.screenshot(Object.assign({ path: path.join(process.env.NN_SHOTS, prefixe.replace(/[^\w-]+/g, "-") +
    nom + ".png") }, clip ? { clip: clip } : {}));
}
async function deuxThemes(page, nom, clip) {
  if (!process.env.NN_SHOTS) return;
  await capture(page, nom + "-sombre", clip);
  await page.evaluate(function () { window.ThemeManager.setTheme("light"); });
  await page.waitForTimeout(250);
  await capture(page, nom + "-clair", clip);
  await page.evaluate(function () { window.ThemeManager.setTheme("dark"); });
  await page.waitForTimeout(150);
}

function fabriquerZip(page) {
  return page.evaluate(async function (nom) {
    const W = 1000, H = 800;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d");
    g.fillStyle = "#cfcfcf"; g.fillRect(0, 0, W, H);
    const png = await new Promise(function (r) { c.toBlob(r, "image/png"); });
    const zip = new JSZip();
    zip.file("fond.png", png);
    zip.file("plan-config.json", JSON.stringify({
      plan: { name: nom, version: "T1", imageWidth: W, imageHeight: H, baseImage: "fond.png", multiLevel: true,
        niveauxProfondeur: { "0": -25, "-1": -30, "-2": -35 }, niveauxNoye: { "-2": true } },
      dataLayers: [],
      tracking: { startX: 500, startY: 400, scale: 4 },
      iconsEmbarquees: []
    }));
    return zip.generateAsync({ type: "base64" });
  }, NOM_PLAN);
}

// Cases « Noyé » d'une table : { "<n>": coché }, et en-têtes / champs coupés, aide de la colonne.
function etatTable(page, sel) {
  return page.evaluate(function (sel) {
    const r = document.querySelector(sel);
    if (!r) return null;
    const cases = {};
    r.querySelectorAll(".kta-prof-ligne[data-ligne]").forEach(function (l) {
      const c = l.querySelector("[data-noye]");
      cases[l.getAttribute("data-ligne")] = c ? { coche: c.checked, visible: !!c.offsetParent } : null;
    });
    const cols = Array.prototype.slice.call(r.querySelectorAll(".kta-prof-entete .kta-prof-col"))
      .filter(function (c) { return !!c.offsetParent; });
    const champs = Array.prototype.slice.call(r.querySelectorAll(".kta-prof-ligne input[type=number]"))
      .filter(function (c) { return !!c.offsetParent; });
    const coupes = champs.filter(function (c) {
      if (!c.value) return false;
      const st = getComputedStyle(c), cv = document.createElement("canvas").getContext("2d");
      cv.font = st.fontSize + " " + st.fontFamily;
      const place = c.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight);
      return cv.measureText(c.value).width > place + 0.5;
    }).map(function (c) { return c.value; });
    const dts = Array.prototype.map.call(r.querySelectorAll(".kta-prof-aide dt"), function (d) {
      return d.textContent;
    });
    const table = r.querySelector(".kta-prof-table");
    return { cases: cases, entetes: cols.map(function (c) { return c.textContent; }),
      tronques: cols.filter(function (c) { return c.scrollWidth > c.clientWidth + 1; }).map(function (c) {
        return c.textContent; }),
      coupes: coupes, aide: dts, attenduCol: window.I18n.t("prof.col.noye"),
      deborde: !!table && table.scrollWidth > table.clientWidth + 1,
      minChamp: champs.length ? Math.min.apply(null, champs.map(function (c) {
        return c.getBoundingClientRect().width;
      })) : 0 };
  }, sel);
}
function cocher(page, sel, k, oui) {
  return page.evaluate(function (a) {
    const c = document.querySelector(a.sel + ' [data-noye="' + a.k + '"]');
    if (c.checked !== a.oui) c.click();
  }, { sel: sel, k: k, oui: oui });
}

async function scenario(nav, nom, largeur, fichierZip, b64) {
  prefixe = nom + " " + largeur + " : ";
  console.log("\n── " + nom + ", " + largeur + " px");
  const tel = largeur < 500;
  const ctx = await nav.newContext({ viewport: { width: largeur, height: tel ? 844 : 800 }, acceptDownloads: true,
    hasTouch: tel, isMobile: false });
  const page = await ctx.newPage();
  await page.route(/tile\.openstreetmap\.org/, function (r) { return r.abort(); });
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* stockage indisponible */ } }
  }, LS_PREGATES);
  const erreurs = [];
  page.on("pageerror", function (e) { erreurs.push("pageerror : " + e.message); });
  page.on("console", function (m) {
    const t = m.text();
    if (/\[I18n\] Clé manquante/.test(t)) erreurs.push(t);
    // WebKit de Playwright : aucun Blob en IndexedDB dans un contexte éphémère (limite connue, smoke/README.md).
    else if (nom === "webkit" && /Mémorisation ZIP échouée/.test(t)) return;
    else if (m.type() === "error" &&
      !/version\.json|ping\.html|live-config|favicon|Licence-pro\.json|404|tile/i.test(t)) {
      erreurs.push(t);
    }
  });
  try {
    await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
    await attendre(page, function () {
      return !!window.PlanRegistry && typeof window.chargerZipFichier === "function";
    }, 20000);
    await page.waitForTimeout(1500);
    await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });

    // ── A. Générateur ──
    if (!tel) {
      await page.evaluate(function () { window.afficherPlanner(); });
      await attendre(page, function () { return !!document.getElementById("kta-planner-zip-input"); }, 10000);
      await page.setInputFiles("#kta-planner-zip-input", fichierZip);
      await attendre(page, function () {
        return !!document.querySelector('#pl_niveaux_table .kta-prof-ligne[data-ligne="-2"]');
      }, 15000);
      await page.waitForTimeout(400);
      let tb = await etatTable(page, "#pl_niveaux_table");
      verifier(tb && tb.cases["-2"] && tb.cases["-2"].coche && !tb.cases["-1"].coche && !tb.cases["0"].coche &&
        tb.entetes.indexOf(tb.attenduCol) >= 0,
        "Générateur : colonne « " + (tb && tb.attenduCol) + " », −2 noyé repris du ZIP, les autres non", tb);
      await cocher(page, "#pl_niveaux_table", "-1", true);
      const lu = await page.evaluate(function () {
        return window.ProfondeurNiveaux.lireTable(document.getElementById("pl_niveaux_table")).noyes;
      });
      verifier(lu["-1"] === true && lu["-2"] === true && lu["0"] === false, "Générateur : cases relues", lu);
      const [dl] = await Promise.all([
        page.waitForEvent("download", { timeout: 60000 }),
        page.evaluate(function () { document.getElementById("kta-planner-generer").click(); })
      ]);
      const zb64 = fs.readFileSync(await dl.path()).toString("base64");
      const cfg = await page.evaluate(async function (b) {
        const z = await JSZip.loadAsync(b, { base64: true });
        return JSON.parse(await z.file("plan-config.json").async("string")).plan;
      }, zb64);
      verifier(JSON.stringify(cfg.niveauxNoye) === JSON.stringify({ "-1": true, "-2": true }),
        "ZIP généré : niveauxNoye des seules cases cochées", cfg.niveauxNoye);
      await page.evaluate(function () { const m = document.getElementById("kta-planner-modal"); if (m) m.remove(); });
    }

    // ── B. Plan ouvert ──
    await page.evaluate(async function (b) {
      const z = Uint8Array.from(atob(b), function (c) { return c.charCodeAt(0); });
      await window.chargerZipFichier(new File([z], "fictif-noye.zip", { type: "application/zip" }), "auto",
        { storeBlob: true });
    }, b64);
    await attendre(page, function () { return !!window.PLAN_CONFIG && !!window.map && !!window._currentLoadedPlanId; },
      30000);
    await attendre(page, function () {
      return !document.getElementById("splashOverlay") && !document.getElementById("kta-rideau-boot");
    }, 30000);
    await page.waitForTimeout(1500);
    await page.evaluate(function () {
      const m = document.getElementById("kta-session-modal");
      if (m) { const k = m.querySelector('[data-action="keep"]'); if (k) k.click(); else m.remove(); }
      window.__toasts = [];
      const o = window.OOMGuard.showToast;
      window.OOMGuard.showToast = function (msg, type) {
        window.__toasts.push({ msg: String(msg), type: type || "warn" });
        return o.apply(this, arguments);
      };
    });
    const acces = await page.evaluate(function () {
      return { m2: window.getNiveauVertical(-2), liste: window.getNiveauxNoyes(), multi: window.APP_CONFIG.multiLevel };
    });
    verifier(acces.multi === true && acces.m2.noye === true && acces.m2.sourceNoye === "plan" &&
      JSON.stringify(acces.liste) === "[-2]", "plan ouvert : −2 noyé lu du plan-config", acces);

    // ── C. Réglages : la même table ──
    const avantPastille = await page.evaluate(function () {
      return !!document.querySelector(".kta-level-btn .kta-niv-noye-badge");
    });
    verifier(!avantPastille, "niveau actif 0 (pas noyé) : pas de badge");
    await page.evaluate(function () { window.ProfondeurNiveaux.ouvrirSaisie(); });
    await attendre(page, function () { return !!document.getElementById("kta-prof-table"); }, 5000);
    await page.waitForTimeout(300);
    await deuxThemes(page, "table-avant");
    await cocher(page, "#kta-prof-table", "-2", false);
    await cocher(page, "#kta-prof-table", "-1", true);
    const tr = await etatTable(page, "#kta-prof-table");
    verifier(tr && tr.cases["-1"].coche && tr.cases["-1"].visible && !tr.cases["-2"].coche &&
      tr.aide.indexOf(tr.attenduCol) >= 0 && !tr.tronques.length && !tr.coupes.length && !tr.deborde &&
      tr.minChamp >= 44,
      "Réglages : cases cochables, aide de la colonne, en-têtes et valeurs entiers, sans débordement",
      tr);
    await deuxThemes(page, "table-apres");
    await page.evaluate(function () { document.getElementById("kta-prof-ok").click(); });
    const apres = await page.evaluate(function () {
      const pr = JSON.parse(localStorage.getItem("myktamap_plan_prefs_" + window._currentLoadedPlanId) || "{}");
      return { pref: pr.niveauxNoye, liste: window.getNiveauxNoyes(), m1: window.getNiveauVertical(-1) };
    });
    verifier(JSON.stringify(apres.pref) === JSON.stringify({ "-1": true, "-2": false }) &&
      JSON.stringify(apres.liste) === "[-1]" && apres.m1.sourceNoye === "pref",
      "validé : pref (−1 vrai, −2 faux qui lève le plan), getNiveauxNoyes = [−1]", apres);

    // ── D. Pastille, message, fenêtre Niveaux ──
    await page.evaluate(function () { window.__toasts = []; window.ktaSetActiveLevel(-1, { source: "checkup" }); });
    await page.waitForTimeout(500);
    const pas = await page.evaluate(function () {
      const a = document.querySelector(".kta-level-btn"), b = a && a.querySelector(".kta-niv-noye-badge");
      const r = b && b.getBoundingClientRect(), ra = a && a.getBoundingClientRect();
      return { badge: !!b && !!b.querySelector(".kta-ico-waves"), titre: a && a.title,
        chiffre: document.getElementById("kta-niv-pastille-icone").textContent,
        dedans: !!r && r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth,
        fond: b ? getComputedStyle(b).backgroundColor : "", toasts: window.__toasts.slice(),
        attendu: window.I18n.t("config.niveaux.noyeArrivee", { lvl: "-1" }),
        reglage: window.OOMGuard.niveauNotifs(),
        affiche: Array.prototype.some.call(document.querySelectorAll("#kta-toasts .kta-toast"), function (t) {
          return t.textContent.indexOf(window.I18n.t("config.niveaux.noyeArrivee", { lvl: "-1" })) >= 0;
        }),
        clip: ra ? { x: Math.max(0, ra.left - 10), y: Math.max(0, ra.top - 40), width: 160, height: 110 } : null,
        // Badge entier dans le bouton (le conteneur de la barre coupe ce qui dépasse au PC).
        dansBouton: !!r && !!ra && r.right <= ra.right + 0.5 && r.bottom <= ra.bottom + 0.5 };
    });
    verifier(pas.badge && pas.chiffre === "-1" && /noy|flood|inund/i.test(pas.titre) && pas.dedans && pas.dansBouton &&
      pas.fond === "rgb(26, 95, 214)", "pastille du −1 : badge vague (bleu de la charte), chiffre gardé, titre", pas);
    verifier(pas.toasts.length === 1 && pas.toasts[0].type === "warn" && pas.toasts[0].msg === pas.attendu &&
      pas.affiche && pas.reglage === "essential",
      "arrivée sur le −1 : un avertissement qui le dit, affiché en notifications par défaut (Essentiel)",
      { toasts: pas.toasts, affiche: pas.affiche, reglage: pas.reglage });
    await deuxThemes(page, "message");
    // Le message couvre la pastille au téléphone : retiré pour la capture de la pastille.
    await page.evaluate(function () {
      document.querySelectorAll("#kta-toasts .kta-toast").forEach(function (t) { t.remove(); });
    });
    await deuxThemes(page, "pastille", pas.clip);
    await page.evaluate(function () { window.__toasts = []; window.ktaSetActiveLevel(-1, { source: "checkup" }); });
    const reste = await page.evaluate(function () { return window.__toasts.length; });
    verifier(reste === 0, "déjà sur le −1 : pas de second message");
    // Fenêtre Niveaux ouverte depuis le 0 : le −1 noyé n'est pas le niveau actif (vague en bleu, pas sur le doré).
    await page.evaluate(function () { window.ktaSetActiveLevel(0, { source: "checkup" }); });

    await page.click(".kta-level-btn");
    await attendre(page, function () { return !!document.getElementById("kta-niv-modal"); }, 5000);
    await page.waitForTimeout(300);
    const fen = await page.evaluate(function () {
      const out = {};
      document.querySelectorAll("#kta-niv-modal .kta-niv-seg-btn[data-level]").forEach(function (b) {
        out[b.getAttribute("data-level")] = !!b.querySelector(".kta-niv-noye-ico");
      });
      const croix = document.getElementById("kta-niv-close").getBoundingClientRect();
      const boite = document.querySelector("#kta-niv-modal .kta-readme-modal-boite").getBoundingClientRect();
      return { vagues: out, croixHautDroite: croix.right > boite.right - 60 && croix.top < boite.top + 60 };
    });
    verifier(fen.vagues["-1"] === true && fen.vagues["0"] === false && fen.vagues["-2"] === false &&
      fen.croixHautDroite,
      "fenêtre Niveaux : vague sur le −1 seul, croix en haut à droite", fen);
    await deuxThemes(page, "fenetre-niveaux");
    await page.keyboard.press("Escape");
    const badge = function () { return !!document.querySelector(".kta-level-btn .kta-niv-noye-badge"); };
    const sur0 = await page.evaluate(badge);
    verifier(!sur0, "retour au 0 : badge parti");

    // ── E. Itinéraire et Vérifier le plan ──
    const iti = await page.evaluate(async function () {
      const R = function (uid, type, pts, x) {
        const points = pts.map(function (p) { return { x: p[0], y: p[1] }; });
        return Object.assign({ uid: uid, type: type, points: points }, x);
      };
      window.setRoads([
        R("rd_n0", "principal", [[100, 100], [600, 100]], { level: 0 }),
        R("rd_n1", "principal", [[100, 300], [600, 300]], { level: -1 }),
        R("rd_n2", "principal", [[100, 500], [600, 500]], { level: -2 }),
        R("jn_02", "jonction", [[600, 100], [600, 500]], { fromLevel: 0, toLevel: -2 })
      ]);
      let err = null, ok = null;
      try { await window.Pathfinder.computeRoute([{ x: 200, y: 100, level: 0 }, { x: 200, y: 500, level: -2 }]); }
      catch (e) { err = { code: e.code, texte: window.I18n.t(e.i18nKey, e.i18nParams || {}) }; }
      try {
        ok = !!(await window.Pathfinder.computeRoute([{ x: 200, y: 100, level: 0 }, { x: 200, y: 500, level: -2 }],
          { respecterNiveauxNoyes: false })).path;
      } catch (e) { ok = false; }
      const c15 = window.KtaVerifierPlan.analyser().liste.filter(function (c) { return c.controle === "C15"; });
      window.setRoads([]);
      return { err: err, leve: ok, c15: c15.map(function (c) {
        return { niveau: c.niveau, traces: c.traces, traversent: c.traversent }; }) };
    });
    verifier(iti.err && iti.err.code === "NO_PATH" && /-1/.test(iti.err.texte) && !/iti\.err/.test(iti.err.texte) &&
      iti.leve === true, "itinéraire 0 → −2 à travers le −1 noyé : refusé, le message nomme le −1 ; case levée : passe",
      iti);
    verifier(iti.c15.length === 1 && iti.c15[0].niveau === -1 && iti.c15[0].traces === 1 && iti.c15[0].traversent === 1,
      "Vérifier le plan : C15 du −1 (1 tracé, 1 jonction qui le traverse)", iti.c15);

    // ── F. Vue 3D ──
    await page.evaluate(function () { return window.ktaChargerVue3D(); });
    await page.click(".kta-vue3d-ctrl a");
    await attendre(page, function () {
      return !!window.KtaVue3D && !!document.getElementById("kta-vue3d") && !!window.KtaVue3D.etat();
    }, 30000);
    await page.waitForTimeout(1500);
    await page.click('#kta-vue3d [data-v3d="fermer"]');
    await attendre(page, function () { return !document.getElementById("kta-vue3d"); }, 10000);
    ok("vue 3D ouverte et fermée sur le plan au niveau noyé");

    // Décoché : badge parti (événement kta:niveauxVerticauxChange), sans rouvrir la carte.
    await page.evaluate(function () { window.ktaSetActiveLevel(-1, { source: "checkup" }); });
    await page.evaluate(function () { window.setPlanNiveauxNoyes(null, { "-1": false }); });
    const parti = await page.evaluate(badge);
    verifier(!parti, "case décochée pendant qu'on est sur le −1 : badge parti aussitôt");
  } catch (e) {
    pb("exception du harnais : " + (e && e.message));
  } finally {
    erreurs.slice(0, 10).forEach(function (m) { pb("console : " + m); });
    await ctx.close();
  }
}

(async function main() {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "kta-nn-"));
  try {
    for (const nom of moteurs()) {
      const nav = await lancerMoteur(nom);
      if (!nav) { console.log("⚠️ " + nom + " absent : sauté"); continue; }
      try {
        const p0 = await nav.newPage();
        await p0.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
        await attendre(p0, function () { return typeof window.JSZip === "function"; }, 20000);
        const b64 = await fabriquerZip(p0);
        await p0.close();
        const fichierZip = path.join(dossier, "fictif-noye.zip");
        fs.writeFileSync(fichierZip, Buffer.from(b64, "base64"));
        for (const l of [1024, 390]) await scenario(nav, nom, l, fichierZip, b64);
      } finally { await nav.close(); }
    }
  } catch (e) {
    pb("exception : " + (e && e.message));
  } finally {
    await fermerTout();
    server.close();
    try { fs.rmSync(dossier, { recursive: true, force: true }); } catch (e) { /* dossier temporaire */ }
  }
  console.log("");
  if (problemes.length) {
    console.log("❌ CHECKUP ROUGE — " + problemes.length + " problème(s) :");
    problemes.forEach(function (p) { console.log("   • " + p); });
    process.exit(1);
  }
  console.log("🎉 CHECKUP VERT — niveau noyé : Générateur, Réglages, pastille, fenêtre Niveaux, itinéraire, 3D.");
})();
