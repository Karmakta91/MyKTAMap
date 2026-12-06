#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-ktafenetre.js — checkup (Playwright, pas un hook pré-commit) : constructeur de fenêtres window.ktaFenetre
// (js/ktaFenetre.js) et fenêtres migrées, sous chaque moteur de KTA_MOTEURS (Chromium et WebKit)
// =====================================================================
// Relevé fictif seulement (plan synthétique servi par server.js quand data/test manque), calage FICTIF en mer.
//   1. API, à 1280 px : classes de la charte, rôle dialog, icône, titre échappé, croix en haut à droite et dernière de
//      l'en-tête, z-index 99999 ; Échap / croix / fond (garde de 300 ms, fond inerte par défaut) → onClose(raison),
//      overlay retiré ; écouteurs et minuteries de fen.on / fen.setTimeout coupés au close ; sous-modale à 100001 :
//      Échap ferme celle du dessus seulement ; ktaConfirm par-dessus : Échap ferme la confirmation, pas la fenêtre ;
//      overlay maison par-dessus : Échap ne ferme pas la fenêtre dessous ; Échap global (utils.js) : un overlay
//      .kta-modal-overlay ou [aria-modal] par-dessus une fenêtre se ferme seul, la fenêtre dessous reste ; fenêtre
//      cachée (display: none) : Échap sans effet ; avantFermeture → false refuse croix et Échap, close() passe ; même id → la première remplacée ;
//      overlay retiré par un autre code → onClose("detachee") au prochain Échap ; l'Échap fermé n'atteint pas un
//      écouteur du document ; aide contextuelle posée dans l'en-tête (MutationObserver d'interfaceDocs.js).
//   2. Chaque fenêtre migrée, à 390 puis 1280 px : ouverte par son module, construite par ktaFenetre, croix en haut à
//      droite dans l'écran, Échap la ferme (état du module remis à zéro), rouverte, la croix la ferme.
// Usage : NODE_PATH=<node_modules de scripts/smoke> SMOKE_PORT=8797 node scripts/smoke/checkup-ktafenetre.js
// Doc : docs/architecture/ui.md § Fenêtres
// =====================================================================
"use strict";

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

// Fenêtres migrées : ouverture par leur module, état du module « fermé » après Échap / croix.
const FENETRES = [
  { nom: "Recherche", id: "kta-search-modal", ouvrir: function () { window.ouvrirRecherche(); } },
  { nom: "Détails de la session", id: "kta-refonte-session-modal",
    ouvrir: function () { document.getElementById("kta-refonte-counters-btn").click(); } },
  { nom: "Statistiques du plan", id: "kta-stats-globales-modal", ouvrir: function () { window.StatsGlobales.ouvrir(); } },
  { nom: "Éditeur de données", id: "kta-tbl-modal", ouvrir: function () { window.ouvrirTableEditor(); } },
  { nom: "Vérifier le plan", id: "kta-verif-modal", ouvrir: function () { window.KtaVerifierPlan.ouvrir(); } },
  { nom: "Niveaux : profondeur et hauteur", id: "kta-prof-modal",
    ouvrir: function () { window.ProfondeurNiveaux.ouvrirSaisie(); } },
  { nom: "Profil en long", id: "kta-profil-modal", ouvrir: function () { window.ProfondeurNiveaux.ouvrirProfil([]); } },
  { nom: "Repères relevés", id: "kta-reperes-modal", ouvrir: function () { window.KtaReperes.ouvrirFenetre(); } },
  { nom: "Relever ma position", id: "kta-reperes-releve",
    ouvrir: function () { window.KtaReperes.ouvrirReleve("pt_ckfen_1"); },
    ferme: function () { return window.KtaReperes.etatReleve() === null; } },
  { nom: "Recaler une partie du plan", id: "kta-recsect-modal", ouvrir: function () { window.KtaRecalerSecteur.ouvrir(); },
    ferme: function () { return window.KtaRecalerSecteur.etat() === null; } },
  { nom: "Recaler le scan", id: "kta-recal-modal", ouvrir: function () { window.ktaOuvrirRecalageScan(); }, z: "100001" }
];

async function ouvrirPlan(page) {
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
  await page.getByText(PLAN, { exact: false }).first().click();
  await attendre(page, function () { return !!window.map && !!window.PLAN_CONFIG && !!window.KtaReperes; }, 90000);
  await page.waitForTimeout(2000);
  await page.evaluate(function () {
    const W = window.APP_CONFIG.imageWidth, H = window.APP_CONFIG.imageHeight, k = 0.25, KE = window.KmzExport;
    const gps = function (x, y) { return Object.assign({ x: x, y: y }, KE.decalerGps(0.02, -20.0, x * k, -y * k)); };
    KE.setCalibration(window._currentLoadedPlanId, { pointA: gps(W * 0.1, H * 0.9), pointB: gps(W * 0.9, H * 0.1),
                                                     modele: KE.MODELE_LOCAL });
    window.setEditorPoints((window.getEditorPoints() || []).concat([{ id: "Puits fictif", nom: "Puits fictif",
      uid: "pt_ckfen_1", updatedAt: 1, x: Math.round(W / 2), y: Math.round(H / 2), tags: ["default"] }]));
    return window.KtaReperes.pret();
  });
  await page.waitForTimeout(800);
}

// Géométrie de la croix d'une fenêtre : coin haut droit de la boîte, dernière de l'en-tête, dans l'écran.
function geometrie(id) {
  const m = document.getElementById(id);
  if (!m) return null;
  const b = m.querySelector(".kta-readme-modal-boite").getBoundingClientRect();
  const h = m.querySelector(".kta-readme-modal-header");
  const x = h && h.querySelector(".kta-panneau-close");
  const t = h && h.querySelector(".kta-readme-modal-titre");
  if (!x || !t) return { sansCroix: true };
  const r = x.getBoundingClientRect(), rt = t.getBoundingClientRect();
  return {
    derniere: h.lastElementChild === x, droite: Math.round(b.right - r.right), haut: Math.round(r.top - b.top),
    apresTitre: r.left >= rt.right - 1, dansEcran: r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
    z: getComputedStyle(m).zIndex, fen: window.ktaFenetre.ouvertes().some(function (f) { return f.el === m; }),
    dialog: m.querySelector(".kta-readme-modal-boite").getAttribute("role") === "dialog"
  };
}

async function testerApi(page) {
  console.log("\n— API window.ktaFenetre (1280 px)");
  const r = await page.evaluate(async function () {
    const attendreMs = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
    const echap = function (cible) {
      (cible || document.activeElement || document.body).dispatchEvent(new KeyboardEvent("keydown",
        { key: "Escape", bubbles: true, cancelable: true }));
    };
    const res = {};
    const raisons = [];
    // 1. construction
    let f = window.ktaFenetre({ id: "kta-ckfen-a", titre: "Titre <b>échappé</b>", icone: "search", largeur: 420,
      corps: '<p id="kta-ckfen-p">corps</p>', onClose: function (r) { raisons.push(r); } });
    const b = f.boite.getBoundingClientRect(), x = f.croix.getBoundingClientRect();
    res.construction = {
      overlay: f.el.className === "kta-readme-modal-overlay" && f.el.parentNode === document.documentElement,
      boite: f.boite.classList.contains("kta-readme-modal-boite") && f.boite.getAttribute("role") === "dialog" &&
        f.boite.getAttribute("aria-modal") === "true" && f.boite.style.maxWidth === "420px",
      titre: f.titreEl.textContent.trim() === "Titre <b>échappé</b>" && !!f.titreEl.querySelector("svg.kta-ico-search"),
      croix: f.entete.lastElementChild === f.croix && f.croix.classList.contains("kta-panneau-close") &&
        f.croix.getAttribute("aria-label") === window.I18n.t("ui.fenetre.fermer"),
      coin: Math.round(b.right - x.right) <= 24 && Math.round(x.top - b.top) <= 24,
      corps: !!f.corps.querySelector("#kta-ckfen-p") && f.corps.classList.contains("kta-readme-modal-corps"),
      z: getComputedStyle(f.el).zIndex
    };
    // 2. Échap
    let docVu = 0;
    const docEcoute = function (e) { if (e.key === "Escape") docVu++; };
    document.addEventListener("keydown", docEcoute);
    echap();
    res.echap = { ferme: !document.getElementById("kta-ckfen-a") && f.closed, raison: raisons[0], docVu: docVu };
    // 3. croix
    f = window.ktaFenetre({ titre: "B", onClose: function (r) { raisons.push(r); } });
    f.croix.click();
    res.croix = { ferme: !f.el.isConnected, raison: raisons[1] };
    // 4. fond : inerte par défaut, garde de 300 ms, puis ferme
    f = window.ktaFenetre({ titre: "C" });
    f.el.click();
    res.fondInerte = f.el.isConnected;
    f.close();
    f = window.ktaFenetre({ titre: "D", fondFerme: true, onClose: function (r) { raisons.push(r); } });
    f.el.click();
    const garde = f.el.isConnected;
    await attendreMs(350);
    f.boite.click();
    const boiteInerte = f.el.isConnected;
    f.el.click();
    res.fond = { garde: garde, boiteInerte: boiteInerte, ferme: !f.el.isConnected, raison: raisons[2] };
    // 5. nettoyage du cycle de vie
    f = window.ktaFenetre({ titre: "E" });
    let evt = 0, minuterie = 0;
    f.on(document, "kta-ckfen-evt", function () { evt++; });
    f.setTimeout(function () { minuterie++; }, 50);
    document.dispatchEvent(new Event("kta-ckfen-evt"));
    f.close();
    document.dispatchEvent(new Event("kta-ckfen-evt"));
    await attendreMs(120);
    res.nettoyage = { evt: evt, minuterie: minuterie, alive: f.alive, ouvertes: window.ktaFenetre.ouvertes().length };
    // 6. sous-modale
    const a = window.ktaFenetre({ titre: "A" });
    const s = window.ktaFenetre({ titre: "S", zIndex: "sous-modale" });
    res.sous = { zA: getComputedStyle(a.el).zIndex, zS: getComputedStyle(s.el).zIndex };
    echap();
    res.sous.apres1 = { a: a.el.isConnected, s: s.el.isConnected };
    echap();
    res.sous.apres2 = { a: a.el.isConnected };
    // 7. ktaConfirm par-dessus
    const c1 = window.ktaFenetre({ titre: "Sous la confirmation" });
    let reponse = "attente";
    window.ktaConfirm("Question ?").then(function (v) { reponse = v; });
    await attendreMs(60);
    echap();
    await attendreMs(30);
    res.confirm = { reponse: reponse, fenetre: c1.el.isConnected, confirmPartie: !document.getElementById("kta-confirm-oui") };
    c1.close();
    // 8. overlay maison par-dessus
    const d1 = window.ktaFenetre({ titre: "Sous un overlay maison" });
    const maison = document.createElement("div");
    maison.className = "kta-readme-modal-overlay";
    maison.style.zIndex = "100005";
    document.documentElement.appendChild(maison);
    echap();
    res.maison = d1.el.isConnected;
    maison.remove();
    d1.close();
    // 8 bis. Échap global (utils.js) : fenêtre de la charte faite à la main, puis overlays d'autres types par-dessus
    const main = function () {
      const o = document.createElement("div");
      o.className = "kta-readme-modal-overlay";
      o.innerHTML = '<div class="kta-readme-modal-boite"><div class="kta-readme-modal-header">' +
        '<span class="kta-readme-modal-titre">Main</span><button type="button" class="kta-panneau-close">✕</button>' +
        '</div><div class="kta-readme-modal-corps"></div></div>';
      o.querySelector(".kta-panneau-close").addEventListener("click", function () { o.remove(); });
      document.documentElement.appendChild(o);
      return o;
    };
    const dessus = function (classe, aria) {
      const o = document.createElement("div");
      if (classe) o.className = classe;
      if (aria) o.setAttribute("aria-modal", "true");
      o.style.cssText = "position:fixed; inset:0; z-index:100005;";
      // Son propre Échap, comme les overlays de ce type dans l'app.
      const k = function (e) { if (e.key === "Escape") { o.remove(); document.removeEventListener("keydown", k); } };
      document.addEventListener("keydown", k);
      document.documentElement.appendChild(o);
      return o;
    };
    res.global = {};
    const m0 = main();
    echap();
    res.global.seule = !m0.isConnected;
    [["kta-modal-overlay", false], ["", true]].forEach(function (c) {
      const m = main();
      const o = dessus(c[0], c[1]);
      echap();
      res.global[c[0] || "aria-modal"] = { dessusFerme: !o.isConnected, dessousOuvert: m.isConnected };
      echap();
      res.global[c[0] || "aria-modal"].puisDessous = !m.isConnected;
      if (o.isConnected) o.remove();
      if (m.isConnected) m.remove();
    });
    const f8 = window.ktaFenetre({ titre: "Sous un overlay kta-modal-overlay" });
    const o8 = dessus("kta-modal-overlay", false);
    echap();
    res.global.ktaFenetre = { dessusFerme: !o8.isConnected, dessousOuvert: f8.el.isConnected };
    f8.close();
    // 9. fenêtre cachée
    const h1 = window.ktaFenetre({ titre: "Cachée" });
    h1.el.style.display = "none";
    echap();
    res.cachee = h1.el.isConnected;
    h1.close();
    // 10. avantFermeture
    let refus = 0;
    const v1 = window.ktaFenetre({ titre: "Refus", avantFermeture: function () { refus++; return false; } });
    v1.croix.click();
    echap();
    const resteOuverte = v1.el.isConnected;
    v1.close();
    res.avantFermeture = { refus: refus, resteOuverte: resteOuverte, codeFerme: !v1.el.isConnected };
    // 11. même id
    const r1raisons = [];
    const r1 = window.ktaFenetre({ id: "kta-ckfen-id", titre: "1", onClose: function (r) { r1raisons.push(r); } });
    const r2 = window.ktaFenetre({ id: "kta-ckfen-id", titre: "2" });
    res.memeId = { n: document.querySelectorAll("#kta-ckfen-id").length, raison: r1raisons[0], r1: r1.closed };
    r2.close();
    // 12. retirée par un autre code
    const draisons = [];
    const det = window.ktaFenetre({ titre: "Détachée", onClose: function (r) { draisons.push(r); } });
    det.el.remove();
    echap();
    res.detachee = { raison: draisons[0], ouvertes: window.ktaFenetre.ouvertes().length };
    document.removeEventListener("keydown", docEcoute);
    // 13. aide contextuelle (fenêtre d'un id connu de la table d'aide)
    const aide = window.ktaFenetre({ id: "kta-search-modal", titre: "Aide" });
    await attendreMs(80);
    const btnAide = aide.entete.querySelector(".kta-aide-ctx-btn");
    res.aide = !!btnAide && btnAide.nextElementSibling === aide.croix;
    aide.close();
    res.reste = Array.from(document.querySelectorAll(".kta-readme-modal-overlay")).filter(function (o) {
      return o.getClientRects().length > 0;
    }).length;
    return res;
  });
  const c = r.construction;
  verifier(c.overlay && c.boite && c.titre && c.croix && c.coin && c.corps && c.z === "99999",
    "construction : classes de la charte, dialog, icône, titre échappé, croix en haut à droite, z 99999", c);
  verifier(r.echap.ferme && r.echap.raison === "echap" && r.echap.docVu === 0,
    "Échap ferme, onClose(\"echap\"), l'Échap n'atteint pas le document", r.echap);
  verifier(r.croix.ferme && r.croix.raison === "croix", "croix ferme, onClose(\"croix\")", r.croix);
  verifier(r.fondInerte, "fond inerte par défaut (une saisie ne se perd pas)");
  verifier(r.fond.garde && r.fond.boiteInerte && r.fond.ferme && r.fond.raison === "fond",
    "fondFerme : garde de 300 ms, clic dans la boîte inerte, puis fond ferme", r.fond);
  verifier(r.nettoyage.evt === 1 && r.nettoyage.minuterie === 0 && r.nettoyage.alive === false &&
    r.nettoyage.ouvertes === 0, "close() retire écouteurs et minuteries (fen.on, fen.setTimeout)", r.nettoyage);
  verifier(r.sous.zA === "99999" && r.sous.zS === "100001" && r.sous.apres1.a && !r.sous.apres1.s && !r.sous.apres2.a,
    "sous-modale à 100001 ; Échap ferme celle du dessus, puis la modale", r.sous);
  verifier(r.confirm.reponse === false && r.confirm.fenetre && r.confirm.confirmPartie,
    "ktaConfirm par-dessus : Échap ferme la confirmation, pas la fenêtre", r.confirm);
  verifier(r.maison, "overlay maison par-dessus : Échap ne ferme pas la fenêtre dessous");
  const g = r.global;
  verifier(g.seule && g["kta-modal-overlay"].dessusFerme && g["kta-modal-overlay"].dessousOuvert &&
    g["kta-modal-overlay"].puisDessous && g["aria-modal"].dessusFerme && g["aria-modal"].dessousOuvert &&
    g["aria-modal"].puisDessous && g.ktaFenetre.dessusFerme && g.ktaFenetre.dessousOuvert,
    "Échap global : overlay .kta-modal-overlay ou [aria-modal] par-dessus une fenêtre → il se ferme seul, la fenêtre " +
    "dessous au 2e Échap ; fenêtre faite à la main seule → fermée", g);
  verifier(r.cachee, "fenêtre cachée (display: none) : Échap sans effet");
  verifier(r.avantFermeture.refus === 2 && r.avantFermeture.resteOuverte && r.avantFermeture.codeFerme,
    "avantFermeture → false : croix et Échap refusés, close() passe", r.avantFermeture);
  verifier(r.memeId.n === 1 && r.memeId.raison === "remplacee" && r.memeId.r1, "même id : la première remplacée", r.memeId);
  verifier(r.detachee.raison === "detachee" && r.detachee.ouvertes === 0,
    "overlay retiré par un autre code : onClose(\"detachee\"), plus suivie", r.detachee);
  verifier(r.aide, "aide contextuelle posée dans l'en-tête, avant la croix");
  verifier(r.reste === 0, "aucun overlay résiduel", r.reste);
}

async function testerFenetres(page, largeur) {
  console.log("\n— Fenêtres migrées (" + largeur + " px)");
  for (const f of FENETRES) {
    await page.evaluate(f.ouvrir);
    await page.waitForTimeout(f.id === "kta-stats-globales-modal" ? 1200 : 400);
    const g = await page.evaluate(geometrie, f.id);
    verifier(g && !g.sansCroix && g.fen && g.dialog && g.derniere && g.droite <= 24 && g.haut <= 30 && g.apresTitre &&
      g.dansEcran && g.z === (f.z || "99999"), f.nom + " : ktaFenetre, croix en haut à droite, z " + (f.z || "99999"), g);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    const apresEchap = await page.evaluate(function (id) { return { dom: !!document.getElementById(id) }; }, f.id);
    const etatFerme = f.ferme ? await page.evaluate(f.ferme) : true;
    verifier(!apresEchap.dom && etatFerme, f.nom + " : Échap la ferme", { dom: apresEchap.dom, etatFerme: etatFerme });
    await page.evaluate(f.ouvrir);
    await page.waitForTimeout(400);
    await page.evaluate(function (id) { document.querySelector("#" + id + " .kta-readme-modal-header > .kta-panneau-close").click(); }, f.id);
    await page.waitForTimeout(300);
    const apresCroix = await page.evaluate(function (id) { return !!document.getElementById(id); }, f.id);
    const etatFerme2 = f.ferme ? await page.evaluate(f.ferme) : true;
    verifier(!apresCroix && etatFerme2, f.nom + " : la croix la ferme");
  }
  const reste = await page.evaluate(function () {
    const visibles = Array.from(document.querySelectorAll(".kta-readme-modal-overlay")).filter(function (o) {
      return o.getClientRects().length > 0;
    });
    return { overlays: visibles.length, fen: window.ktaFenetre.ouvertes().length };
  });
  verifier(reste.overlays === 0 && reste.fen === 0, "aucune fenêtre résiduelle", reste);
}

async function suite(nav) {
  const erreurs = [];
  for (const largeur of [1280, 390]) {
    const ctx = await nav.newContext({ viewport: { width: largeur, height: largeur > 400 ? 800 : 844 } });
    await ctx.addInitScript(function (ls) { for (const k in ls) localStorage.setItem(k, ls[k]); }, LS_PREGATES);
    const page = await ctx.newPage();
    page.on("pageerror", function (e) { erreurs.push(e.message); });
    await ouvrirPlan(page);
    if (largeur === 1280) await testerApi(page);
    await testerFenetres(page, largeur);
    await ctx.close();
  }
  verifier(erreurs.length === 0, "aucune erreur de page", erreurs.slice(0, 3));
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
  console.log("🎉 CHECKUP VERT — ktaFenetre : construction, Échap, croix, fond, cycle de vie, empilement ; " +
    FENETRES.length + " fenêtres migrées ouvertes et fermées.");
  process.exit(0);
})();
