#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-telechargements.js — checkup (Playwright, pas un hook pré-commit) : enregistrement des fichiers fabriqués
// par l'app (js/ktaFichier.js > ktaEnregistrerFichier), sous chaque moteur de KTA_MOTEURS (Chromium et WebKit)
// =====================================================================
// Relevé fictif seulement (plan synthétique servi par server.js quand data/test manque), calage FICTIF en mer.
//   1. Familles d'export, PC : chaque export lancé par son module produit un téléchargement (événement `download` de
//      Playwright, nom attendu, taille non nulle) — session JSON, export de session, PNG rapide, PDF du plan,
//      statistiques PDF et CSV, GPX, Secours (scénario, PDF, KMZ), favoris, profil, liste des plans, journal ; deux
//      fichiers d'un coup = deux téléchargements ; ConfAdmin (reglages.json, index.json).
//   2. iPhone simulé (ktaEstIos vrai, navigator.share / canShare factices qui refusent hors geste comme Safari) :
//      dans le geste → une feuille de partage, aucun lien ; hors geste → fenêtre « Fichier prêt » (croix en haut à
//      droite, capture à 390 px), son bouton relance le partage ; feuille fermée → la fenêtre reste ; plusieurs
//      fichiers → une seule feuille ; refus autre → lien ; canShare faux → lien ; vrais exports (favoris, PDF des
//      statistiques) partagés avec leur fichier.
// Usage : NODE_PATH=<node_modules de scripts/smoke> SMOKE_PORT=8797 node scripts/smoke/checkup-telechargements.js
//   KTA_CAPTURES=<dossier> : capture de la fenêtre « Fichier prêt » à 390 px. Doc : docs/architecture/exports.md
//   § Enregistrer un fichier.
// =====================================================================
"use strict";

const path = require("path");
const fs = require("fs");
const lancerNavigateur = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const PLAN = "Relevé fictif de test";
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};

const problemes = [];
let moteurCourant = "";
function pb(msg) { problemes.push("[" + moteurCourant + "] " + msg); console.log("  ❌ " + msg); }
function ok(msg) { console.log("  ✅ " + msg); }
function verifier(cond, msg, detail) {
  if (cond) ok(msg); else pb(msg + (detail !== undefined ? " — " + JSON.stringify(detail) : ""));
}

async function ouvrirPlan(page) {
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
  await page.getByText(PLAN, { exact: false }).first().click();
  await attendre(page, function () { return !!window.map && !!window.PLAN_CONFIG && !!window.KmzExport; }, 90000);
  await page.waitForTimeout(2000);
  await page.evaluate(function () {
    const W = window.APP_CONFIG.imageWidth, H = window.APP_CONFIG.imageHeight, k = 0.25, KE = window.KmzExport;
    const gps = function (x, y) { return Object.assign({ x: x, y: y }, KE.decalerGps(0.02, -20.0, x * k, -y * k)); };
    KE.setCalibration(window._currentLoadedPlanId, { pointA: gps(W * 0.1, H * 0.9), pointB: gps(W * 0.9, H * 0.1),
                                                     modele: KE.MODELE_LOCAL });
    window.setEditorPoints((window.getEditorPoints() || []).concat([{ id: "Puits fictif", nom: "Puits fictif",
      uid: "pt_cktel_1", updatedAt: 1, x: Math.round(W / 2), y: Math.round(H / 2), tags: ["default"] }]));
    window.setRoads((window.getRoads() || []).concat([{ uid: "rd_cktel_1", updatedAt: 1, type: "principal",
      points: [{ x: Math.round(W * 0.3), y: Math.round(H * 0.5) }, { x: Math.round(W * 0.7), y: Math.round(H * 0.5) }] }]));
  });
  await page.waitForTimeout(500);
}

// Un export lancé, son téléchargement attendu : { nom, taille } ou { erreur }.
async function telecharge(page, lancer, arg, delai) {
  try {
    const [dl] = await Promise.all([
      page.waitForEvent("download", { timeout: delai || 30000 }),
      typeof lancer === "string" ? page.click(lancer) : page.evaluate(lancer, arg)
    ]);
    const p = await dl.path();
    return { nom: dl.suggestedFilename(), taille: p ? fs.statSync(p).size : 0 };
  } catch (e) { return { erreur: String((e && e.message) || e).split("\n")[0] }; }
}

const FAMILLES = [
  { nom: "Session JSON (Charger / Enregistrer)", motif: /^devmap-session\.json$/,
    lancer: function () { window.telechargerSessionJSON(); } },
  { nom: "Export de session (fenêtre ⬆️ Exporter)", motif: /\.(json|zip)$/, delai: 60000,
    lancer: function () {
      window.ouvrirExportSessionModal();
      return new Promise(function (r) { setTimeout(r, 800); })
        .then(function () { document.getElementById("kta-ses-download").click(); });
    } },
  { nom: "PNG rapide du plan", motif: /_complet\.(png|jpg)$/, delai: 90000,
    lancer: function () { window.telechargerPlan(); } },
  { nom: "PDF du plan", motif: /\.pdf$/, delai: 120000, avant: async function (page) {
    await page.evaluate(function () { window.MyKTAMapPdfExport.afficherModale(); });
    await attendre(page, function () { return !!document.getElementById("kta-pdf-generer"); }, 5000);
  }, lancer: "#kta-pdf-generer" },
  { nom: "Statistiques : PDF", motif: /^MyKTAMap_Stats_.*\.pdf$/, delai: 60000,
    lancer: function () { window.StatsGlobales.exportToPDF(); } },
  { nom: "Statistiques : CSV (ZIP)", motif: /^MyKTAMap_CSV_.*\.zip$/, delai: 60000,
    lancer: function () { window.StatsGlobales.exportToCSV(); } },
  { nom: "GPX", motif: /\.gpx$/, lancer: function () { window.GpxIO.exporter({}); } },
  { nom: "Secours : scénario (.mkmsec.json)", motif: /^Secours_.*\.mkmsec\.json$/,
    lancer: function () {
      const s = window.SecoursMode.create("Scénario fictif");
      window.__cktelSecours = s && s.id;
      window.SecoursMode.exporterScenario(window.__cktelSecours);
    } },
  { nom: "Secours : PDF des équipes", motif: /^Secours_.*\.pdf$/, delai: 90000,
    lancer: function () {
      window.SecoursMode.addGroupe(window.__cktelSecours, "Équipe fictive");
      window.SecoursMode.exporterPDF(window.__cktelSecours);
    } },
  { nom: "Secours : briefing PDF", motif: /^Briefing_pompiers_.*\.pdf$/, delai: 90000,
    lancer: function () { window.SecoursMode.genererBriefingPompiersPDF(window.__cktelSecours, {}); } },
  { nom: "Secours : KMZ", motif: /^Secours_.*\.kmz$/, delai: 60000,
    lancer: function () { window.SecoursMode.exporterKMZ(window.__cktelSecours); } },
  { nom: "Favoris", motif: /^myktamap_favoris_.*\.json$/,
    lancer: function () { window.Favoris.exportToFile({ scope: "all" }); } },
  { nom: "Profil", motif: /^myktamap_profile_\d{8}\.json$/,
    lancer: function () { window.ProfileExportImport.exportToFile({}); } },
  { nom: "Liste des plans", motif: /^myktamap_plans_\d{8}\.config$/,
    lancer: function () { window.PlanRegistry.exportToFile(); } },
  { nom: "Journal (.txt)", motif: /^myktamap-journal-\d{8}-\d{4}\.txt$/, avant: async function (page) {
    await page.evaluate(function () { window.afficherLogsDebug(); });
    await attendre(page, function () { return !!document.getElementById("kta-debug-exporter"); }, 5000);
  }, lancer: "#kta-debug-exporter", apres: async function (page) {
    await page.evaluate(function () { const m = document.getElementById("kta-debug-modal"); if (m) m.remove(); });
  } }
];

async function testerFamilles(page) {
  console.log("\n— Familles d'export (PC)");
  for (const f of FAMILLES) {
    if (f.avant) await f.avant(page);
    const r = await telecharge(page, f.lancer, null, f.delai);
    verifier(!r.erreur && f.motif.test(r.nom) && r.taille > 0, f.nom + " : fichier produit", r);
    if (f.apres) await f.apres(page);
    await page.evaluate(function () {
      document.querySelectorAll(".kta-readme-modal-overlay, .kta-modal-overlay").forEach(function (o) { o.remove(); });
    });
  }
  // Deux fichiers d'un coup hors iPhone : deux téléchargements, noms gardés.
  const noms = [];
  const ecoute = function (d) { noms.push(d.suggestedFilename()); };
  page.on("download", ecoute);
  await page.evaluate(function () {
    window.ktaEnregistrerFichiers([{ blob: new Blob(["{}"], { type: "application/json" }), nom: "a_conv.json" },
                                   { blob: new Blob(["{}"], { type: "application/json" }), nom: "b_conv.json" }]);
  });
  await page.waitForTimeout(2500);
  page.off("download", ecoute);
  verifier(noms.length === 2 && noms.indexOf("a_conv.json") >= 0 && noms.indexOf("b_conv.json") >= 0,
    "ktaEnregistrerFichiers : deux fichiers = deux téléchargements", noms);
}

async function testerConfAdmin(ctx) {
  console.log("\n— ConfAdmin");
  const page = await ctx.newPage();
  await page.goto(BASE + "/confadmin.html", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1000);
  const r1 = await telecharge(page, "#caReglagesDownload");
  verifier(!r1.erreur && r1.nom === "reglages.json" && r1.taille > 0, "ConfAdmin : reglages.json", r1);
  const r2 = await telecharge(page, "#caDownload");
  verifier(!r2.erreur && r2.nom === "index.json" && r2.taille > 0, "ConfAdmin : index.json", r2);
  await page.close();
}

// iPhone simulé : navigator.share refuse sans geste (NotAllowedError), comme Safari. 🩸 Le geste est simulé par un
// drapeau, pas lu dans navigator.userActivation : page.evaluate de Playwright compte pour un geste sous Chromium.
function simulerIphone(page) {
  return page.evaluate(function () {
    window.__cktel = { partages: [], liens: [], reponse: "ok", horsGeste: false };
    window.ktaEstIos = function () { return true; };
    document.addEventListener("click", function (e) {
      if (e.target && e.target.tagName === "A" && e.target.download) { window.__cktel.liens.push(e.target.download); e.preventDefault(); }
    }, true);
    Object.defineProperty(navigator, "canShare", { configurable: true, value: function (d) {
      return !!(d && d.files && d.files.length) && window.__cktel.reponse !== "pasDePartage";
    } });
    Object.defineProperty(navigator, "share", { configurable: true, value: function (d) {
      const geste = !window.__cktel.horsGeste;
      window.__cktel.horsGeste = false;
      if (!geste) return Promise.reject(new DOMException("pas de geste", "NotAllowedError"));
      const fichiers = Array.from(d.files || []);
      window.__cktel.partages.push(fichiers.map(function (f) { return { nom: f.name, taille: f.size, type: f.type }; }));
      if (window.__cktel.reponse === "abandon") { window.__cktel.reponse = "ok"; return Promise.reject(new DOMException("fermée", "AbortError")); }
      if (window.__cktel.reponse === "panne") return Promise.reject(new TypeError("partage en panne"));
      return Promise.resolve();
    } });
    // Bouton de test : export lancé dans le geste (vrai clic Playwright).
    const b = document.createElement("button");
    b.id = "cktel-geste"; b.type = "button"; b.textContent = "test";
    b.style.cssText = "position:fixed;left:0;bottom:0;z-index:2147483647;width:40px;height:40px;";
    b.addEventListener("click", function () {
      const n = window.__cktel.nbFichiers || 1;
      const liste = [];
      for (let i = 0; i < n; i++) liste.push({ blob: new Blob(["x" + i], { type: "text/plain" }), nom: "geste-" + i + ".txt" });
      window.ktaEnregistrerFichiers(liste, function () { window.__cktel.ok = (window.__cktel.ok || 0) + 1; });
    });
    document.body.appendChild(b);
  });
}
function etat(page) {
  return page.evaluate(function () {
    const f = document.getElementById("kta-fichier-pret");
    return { partages: window.__cktel.partages.slice(), liens: window.__cktel.liens.slice(), ok: window.__cktel.ok || 0,
      fenetre: !!f };
  });
}
function remettre(page, opts) {
  return page.evaluate(function (o) {
    const c = window.__cktel;
    c.partages = []; c.liens = []; c.ok = 0; c.reponse = o.reponse || "ok"; c.nbFichiers = o.n || 1;
    c.horsGeste = !!o.horsGeste;
    const f = document.getElementById("kta-fichier-pret");
    if (f) f.remove();
  }, opts || {});
}
function geometrie() {
  const m = document.getElementById("kta-fichier-pret");
  if (!m) return null;
  const b = m.querySelector(".kta-readme-modal-boite").getBoundingClientRect();
  const h = m.querySelector(".kta-readme-modal-header");
  const x = h.querySelector(".kta-panneau-close");
  const bouton = m.querySelector("[data-kta-fichier-enregistrer]");
  const r = x.getBoundingClientRect(), rb = bouton.getBoundingClientRect();
  const texte = m.querySelector(".kta-fichier-pret p");
  return { derniere: h.lastElementChild === x, droite: Math.round(b.right - r.right), haut: Math.round(r.top - b.top),
    dansEcran: b.left >= 0 && b.right <= innerWidth && rb.bottom <= innerHeight, z: getComputedStyle(m).zIndex,
    primaire: /kta-btn-primary/.test(bouton.className), hauteurBouton: Math.round(rb.height),
    texte: texte ? texte.textContent : "", deborde: texte ? texte.scrollWidth > texte.clientWidth + 1 : true };
}

async function testerIphone(nav) {
  console.log("\n— iPhone simulé (390 px)");
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, hasTouch: false });
  await ctx.addInitScript(function (ls) { for (const k in ls) localStorage.setItem(k, ls[k]); }, LS_PREGATES);
  const page = await ctx.newPage();
  const erreurs = [];
  page.on("pageerror", function (e) { erreurs.push(e.message); });
  await ouvrirPlan(page);
  await simulerIphone(page);

  await remettre(page, {});
  await page.click("#cktel-geste");
  await page.waitForTimeout(400);
  let e = await etat(page);
  verifier(e.partages.length === 1 && e.partages[0].length === 1 && e.partages[0][0].nom === "geste-0.txt" &&
    e.partages[0][0].taille > 0 && e.liens.length === 0 && e.ok === 1 && !e.fenetre,
    "dans le geste : une feuille de partage avec le fichier, aucun lien, surOk appelé", e);

  await remettre(page, { n: 3 });
  await page.click("#cktel-geste");
  await page.waitForTimeout(400);
  e = await etat(page);
  verifier(e.partages.length === 1 && e.partages[0].length === 3 && e.liens.length === 0 && e.ok === 1,
    "trois fichiers d'un coup : une seule feuille de partage avec les trois", e);

  // Hors geste : export qui a attendu (minuterie), refus NotAllowedError → fenêtre « Fichier prêt ».
  await remettre(page, { horsGeste: true });
  await page.evaluate(function () {
    setTimeout(function () {
      window.ktaEnregistrerFichier(new Blob(["{\"a\":1}"], { type: "application/json" }), "export-long.json",
        function () { window.__cktel.ok = (window.__cktel.ok || 0) + 1; });
    }, 50);
  });
  await attendre(page, function () { return !!document.getElementById("kta-fichier-pret"); }, 5000).catch(function () {});
  e = await etat(page);
  verifier(e.fenetre && e.partages.length === 0 && e.liens.length === 0 && e.ok === 0,
    "hors geste : fenêtre « Fichier prêt », ni partage ni lien", e);
  const g = await page.evaluate(geometrie);
  verifier(!!g && g.derniere && g.droite <= 24 && g.haut <= 30 && g.dansEcran && g.z === "100001" && g.primaire &&
    g.hauteurBouton >= 32 && /export-long\.json/.test(g.texte) && !g.deborde,
    "fenêtre « Fichier prêt » : croix en haut à droite, dans l'écran à 390 px, sous-modale, bouton bleu ≥ 32 px", g);
  if (process.env.KTA_CAPTURES) {
    fs.mkdirSync(process.env.KTA_CAPTURES, { recursive: true });
    await page.screenshot({ path: path.join(process.env.KTA_CAPTURES, "fichier-pret-" + moteurCourant + "-390.png") });
  }
  await page.evaluate(function () { window.__cktel.reponse = "abandon"; });
  await page.click("[data-kta-fichier-enregistrer]");
  await page.waitForTimeout(400);
  e = await etat(page);
  verifier(e.fenetre && e.partages.length === 1 && e.ok === 0, "feuille fermée sans choix : la fenêtre reste", e);
  await page.click("[data-kta-fichier-enregistrer]");
  await page.waitForTimeout(400);
  e = await etat(page);
  verifier(!e.fenetre && e.partages.length === 2 && e.partages[1][0].nom === "export-long.json" &&
    e.partages[1][0].taille > 0 && e.ok === 1 && e.liens.length === 0,
    "bouton Enregistrer : partage relancé dans le geste, fenêtre fermée, surOk appelé", e);

  // Partage en panne (autre refus) : repli sur le lien ; canShare faux : lien directement.
  await remettre(page, { reponse: "panne" });
  await page.click("#cktel-geste");
  await page.waitForTimeout(400);
  e = await etat(page);
  verifier(e.partages.length === 1 && e.liens.length === 1 && e.liens[0] === "geste-0.txt" && !e.fenetre,
    "partage en panne : repli sur le lien download", e);
  await remettre(page, { reponse: "pasDePartage" });
  await page.click("#cktel-geste");
  await page.waitForTimeout(400);
  e = await etat(page);
  verifier(e.partages.length === 0 && e.liens.length === 1 && e.ok === 1, "canShare faux : lien download directement", e);

  // Vrais exports lancés hors geste (evaluate) : la fenêtre, puis le fichier de l'export dans la feuille.
  const vrais = [
    { nom: "Favoris", motif: /^myktamap_favoris_.*\.json$/, lancer: function () { window.Favoris.exportToFile({ scope: "all" }); } },
    { nom: "Statistiques : PDF", motif: /^MyKTAMap_Stats_.*\.pdf$/, lancer: function () { window.StatsGlobales.exportToPDF(); } }
  ];
  for (const v of vrais) {
    await remettre(page, { horsGeste: true });
    await page.evaluate(v.lancer);
    await attendre(page, function () { return !!document.getElementById("kta-fichier-pret"); }, 30000).catch(function () {});
    const avant = await etat(page);
    if (avant.fenetre) await page.click("[data-kta-fichier-enregistrer]");
    await page.waitForTimeout(500);
    e = await etat(page);
    const f = e.partages[0] && e.partages[0][0];
    verifier(avant.fenetre && !!f && v.motif.test(f.nom) && f.taille > 0 && e.liens.length === 0,
      v.nom + " sur iPhone : fenêtre puis feuille de partage avec le fichier", { avant: avant, apres: e });
  }
  verifier(erreurs.length === 0, "iPhone simulé : aucune erreur de page", erreurs.slice(0, 3));
  await ctx.close();
}

async function suite(nav) {
  const erreurs = [];
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
  await ctx.addInitScript(function (ls) { for (const k in ls) localStorage.setItem(k, ls[k]); }, LS_PREGATES);
  const page = await ctx.newPage();
  page.on("pageerror", function (e) { erreurs.push(e.message); });
  await ouvrirPlan(page);
  await testerFamilles(page);
  await testerConfAdmin(ctx);
  verifier(erreurs.length === 0, "familles d'export : aucune erreur de page", erreurs.slice(0, 3));
  await ctx.close();
  await testerIphone(nav);
}

(async function main() {
  const liste = lancerNavigateur.moteurs();
  try {
    for (const nom of liste) {
      moteurCourant = nom;
      console.log("\n══ Moteur : " + nom + " ══");
      const nav = await lancerNavigateur.lancerMoteur(nom);
      if (!nav) { pb("moteur absent : rien n'a été vérifié"); continue; }
      try { await suite(nav); }
      catch (err) { pb("exception du harnais : " + (err && err.message)); }
      finally { await nav.close(); }
    }
  } finally {
    server.close();
  }
  console.log("");
  if (problemes.length) {
    console.log("❌ CHECKUP ROUGE — " + problemes.length + " problème(s) :");
    problemes.forEach(function (p) { console.log("   • " + p); });
    process.exit(1);
  }
  console.log("🎉 CHECKUP VERT — téléchargements : " + FAMILLES.length + " familles d'export et ConfAdmin produisent " +
    "leur fichier ; iPhone simulé : partage dans le geste, fenêtre « Fichier prêt » hors geste, replis.");
  process.exit(0);
})();
