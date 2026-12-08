#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-verifier-plan-auto.js — checkup (Playwright) : passe légère de « Vérifier le plan » (js/verifierPlanAuto.js)
// =====================================================================
// Sur le relevé fictif, objets FICTIFS posés hors de l'image (un tracé à travers une zone inaccessible, un tracé
// jonction du niveau 0 au niveau 0) :
//   · ouverture : passe au repos après le plan prêt ; pastille du nombre sur la carte Vérifier le plan de l'Éditeur
//     de données, ouvert par son bouton de la barre de gauche (plus de tuile dans Exporter), pastille aussi sur ce bouton (elle part à 0, suit « Vu, normal ») ; UN toast « warn » s'il y a des bloquants ;
//   · réouverture au même nombre : pas de second toast ; nombre changé : un nouveau toast ;
//   · « Vu, normal » : la pastille baisse sans nouvelle passe ;
//   · urgence (mode urgence actif) et plan en lecture seule : pastille seule, aucun toast ;
//   · moteur qui lève : ni pastille ni toast, console.warn [VerifierPlan], plan utilisable ;
//   · fin du Générateur pour le plan ouvert (planId) puis réouverture : le toast du Générateur seul, pastille présente ;
//   · temps : plus longue tranche de la passe et plus longue tâche du fil principal pendant la passe (< 50 ms).
// Usage : node scripts/smoke/checkup-verifier-plan-auto.js (SMOKE_PORT pour une autre copie, KTA_MOTEURS : un moteur)
// Code : js/verifierPlanAuto.js · doc : multilevel-pathfinding.md § Vérifier le plan
// =====================================================================
"use strict";

const { moteurs, lancerMoteur } = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};
const ECHELLE = 2.5;   // px/m

const problemes = [];
let _prefixe = "";
function pb(msg) { problemes.push(_prefixe + msg); console.log("  ❌ " + msg); }
function ok(msg) { console.log("  ✅ " + msg); }
function inf(msg) { console.log("  ℹ️  " + msg); }
function verifier(c, msg, detail) {
  if (c) ok(msg);
  else pb(msg + (detail !== undefined ? " " + JSON.stringify(detail) : ""));
}

// Toasts, tâches longues et avertissements relevés dès le chargement (avant les scripts de l'app).
function sonde() {
  window.__toasts = [];
  window.__longues = [];
  window.__warns = [];
  const w = console.warn;
  console.warn = function () {
    try { window.__warns.push(Array.prototype.map.call(arguments, String).join(" ")); } catch (e) { /* rien */ }
    return w.apply(console, arguments);
  };
  try {
    new PerformanceObserver(function (l) {
      l.getEntries().forEach(function (e) { window.__longues.push({ t: e.startTime, d: e.duration }); });
    }).observe({ type: "longtask", buffered: false });
  } catch (e) { /* moteur sans longtask */ }
  new MutationObserver(function (muts) {
    muts.forEach(function (m) {
      m.addedNodes.forEach(function (n) {
        if (n.nodeType === 1 && n.classList.contains("kta-toast")) {
          const msg = n.querySelector(".kta-toast-msg");
          window.__toasts.push({ type: n.getAttribute("data-kta-type"), msg: msg ? msg.textContent : "" });
        }
      });
    });
  }).observe(document, { childList: true, subtree: true });
}

function toastsAuto(page) {
  return page.evaluate(function () {
    return window.__toasts.filter(function (x) { return x.msg.indexOf("Vérifier le plan :") === 0; });
  });
}

async function ouvrirPlan(page) {
  await page.evaluate(function () {
    const tous = window.PlanRegistry.getAll();
    const p = tous.find(function (x) { return /fictif/i.test(x.name || ""); }) || tous[0];
    window.__pret = false;
    window.__planTest = p.id;
    Promise.resolve(window.chargerPlanDuRegistre(p.id)).then(function () { window.__pret = true; });
  });
  await attendre(page, function () {
    return window.__pret && !!window.map && !!window.PLAN_CONFIG && !!window.KtaVerifierPlanAuto;
  }, 60000);
  await page.evaluate(function () {
    const m = document.getElementById("kta-session-modal");
    if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
  });
}
// Fin de la passe d'ouverture : etat() rempli pour le plan ouvert.
async function passeFaite(page, ms) {
  await attendre(page, function () {
    const e = window.KtaVerifierPlanAuto.etat();
    return !!e && e.planId === window._currentLoadedPlanId;
  }, ms || 20000);
  return page.evaluate(function () { return window.KtaVerifierPlanAuto.etat(); });
}
// Rejoue la passe d'ouverture comme le chargement (mktm:plan-pret), sans recharger le plan.
async function repasser(page) {
  await page.evaluate(function () {
    window.__debutPasse = performance.now();
    window.dispatchEvent(new CustomEvent("mktm:plan-pret", { detail: { planId: window._currentLoadedPlanId } }));
  });
}

// Objets en mètres, posés à (-4000, -4000) px : hors de l'image. `updatedAt` ancien : pas de toast de saisie.
function semer(page, avecJonction) {
  return page.evaluate(function (a) {
    const s = a.s, O = -4000, VIEUX = 1000;
    const P = function (q) { return { x: O + q[0] * s, y: O + q[1] * s }; };
    const O2 = function (uid, type, pts, extra) {
      return Object.assign({ uid: uid, updatedAt: VIEUX, type: type, level: 0, points: pts.map(P) }, extra || {});
    };
    const garder = function (l) { return l.filter(function (o) { return !/_vpa_/.test(String(o.uid)); }); };
    window.APP_CONFIG.scale = s;
    window.setZones(garder(window.getZones()).concat([
      O2("zn_vpa_dur", "inaccessible", [[20, -6], [30, -6], [30, 6], [20, 6]])]));
    const rs = [O2("rd_vpa_coupe", "principal", [[0, 0], [50, 0]])];
    if (a.j) rs.push(O2("rd_vpa_jmeme", "jonction", [[160, 0], [160, 20]], { fromLevel: 0, toLevel: 0 }));
    window.setRoads(garder(window.getRoads()).concat(rs));
    if (window.SessionPersist && typeof window.SessionPersist.save === "function") window.SessionPersist.save();
  }, { s: ECHELLE, j: !!avecJonction });
}

function pastilles(page) {
  return page.evaluate(async function () {
    const lire = function (sel) {
      const p = document.querySelector(sel + " [data-kta-verif-pastille]");
      return p ? Number(p.textContent) : 0;
    };
    window.ouvrirTableEditor();
    await new Promise(function (r) { setTimeout(r, 300); });
    const carte = lire("#kta-tbl-src-verif");
    const m = document.getElementById("kta-tbl-close-accueil");
    if (m) m.click();
    return { carte: carte, nombre: window.KtaVerifierPlanAuto.nombre() };
  });
}
// Bouton « Éditeur de données » de la barre de gauche (interface.js, groupe editeur-donnees) : ouvre l'éditeur ;
// le lanceur Exporter n'a plus de tuile pour lui.
function ouvertureParBouton(page) {
  return page.evaluate(async function () {
    const cherche = function (titre) {
      return Array.from(document.querySelectorAll("a[role='button']")).find(function (a) {
        return (a.getAttribute("title") || "") === titre;
      });
    };
    const bouton = cherche(window.I18n.t("ui.group.editeur"));
    if (!bouton) return { bouton: false };
    bouton.click();
    await new Promise(function (r) { setTimeout(r, 400); });
    const p = document.querySelector("#kta-tbl-src-verif [data-kta-verif-pastille]");
    const res = { bouton: true, ouvert: !!document.getElementById("kta-tbl-modal"), n: p ? Number(p.textContent) : 0 };
    const x = document.getElementById("kta-tbl-close-accueil");
    if (x) x.click();
    const exp = cherche(window.I18n.t("ui.group.save"));
    if (exp) {
      exp.click();
      await new Promise(function (r) { setTimeout(r, 600); });
      const m = document.getElementById("kta-export-lanceur");
      res.tuileExport = !!m && m.textContent.indexOf(window.I18n.t("ui.group.editeur")) >= 0;
      const f = m && m.querySelector(".kta-tracker-modal-close");
      if (f) f.click();
    }
    return res;
  });
}

// Pastille du bouton « Éditeur de données » de la barre : nombre affiché, 0 si absente.
function pastilleBouton(page) {
  return page.evaluate(function () {
    const titre = window.I18n.t("ui.group.editeur");
    const b = Array.from(document.querySelectorAll("a[role='button']")).find(function (a) {
      return (a.getAttribute("title") || "") === titre;
    });
    const p = b ? b.querySelector("[data-kta-verif-pastille]") : null;
    return p ? Number(p.textContent) : 0;
  });
}

// Pastille du bouton de la barre entière : dans la boîte de chaque ancêtre qui rogne, et ses 4 coins (à 2 px du
// bord) tombent dans son bouton (rien ne la recouvre ; pointer-events: none, elementFromPoint rend le bouton).
function pastilleBoutonEntiere(page) {
  return page.evaluate(function () {
    const titre = window.I18n.t("ui.group.editeur");
    const b = Array.from(document.querySelectorAll("a[role='button']")).find(function (a) {
      return (a.getAttribute("title") || "") === titre;
    });
    const p = b ? b.querySelector("[data-kta-verif-pastille]") : null;
    if (!p) return { entiere: false, raison: "absente" };
    const r = p.getBoundingClientRect();
    const rognes = [];
    for (let el = p.parentElement; el && el !== document.documentElement; el = el.parentElement) {
      const s = getComputedStyle(el);
      if (s.overflowX === "visible" && s.overflowY === "visible") continue;
      const a = el.getBoundingClientRect();
      if (r.left < a.left - 0.5 || r.right > a.right + 0.5 || r.top < a.top - 0.5 || r.bottom > a.bottom + 0.5) {
        rognes.push((el.className && String(el.className).slice(0, 60)) || el.tagName);
      }
    }
    const coins = [[r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + 2, r.bottom - 2],
      [r.right - 2, r.bottom - 2]];
    const caches = coins.filter(function (c) {
      const x = document.elementFromPoint(c[0], c[1]);
      return !(x && (x === b || b.contains(x)));
    }).length;
    return { entiere: rognes.length === 0 && caches === 0, rognes: rognes, caches: caches,
      boite: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] };
  });
}

async function jouer(nav, moteur) {
  _prefixe = "[" + moteur + "] ";
  console.log("\n══ " + moteur + " ══");
  const page = await nav.newPage({ viewport: { width: 1200, height: 850 } });
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* rien */ } }
  }, LS_PREGATES);
  await page.addInitScript(sonde);
  const erreurs = [];
  page.on("pageerror", function (e) { erreurs.push(String(e && e.message)); });
  try {
    await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
    await attendre(page, function () {
      return !!window.PlanRegistry && typeof window.chargerPlanDuRegistre === "function" &&
        window.PlanRegistry.getAll().length > 0;
    }, 30000);
    await page.waitForTimeout(1500);
    await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });

    // ── 1. Première ouverture ──
    await ouvrirPlan(page);
    const aPlanPret = await page.evaluate(function () { return !!window.KtaVerifierPlanAuto.etat(); });
    verifier(!aPlanPret, "rien n'est calculé au plan prêt (attente du premier rendu, puis repos)");
    let e = await passeFaite(page);
    const multi = await page.evaluate(function () { return window.APP_CONFIG.multiLevel === true; });
    const n0 = e.nombre;
    inf("relevé fictif seul : " + n0 + " bloquant(s), " + e.tranches + " tranche(s), plus longue " +
      e.maxMs.toFixed(1) + " ms, passe " + Math.round(e.ms) + " ms");
    let t = await toastsAuto(page);
    verifier(t.length === (n0 ? 1 : 0), "première ouverture : " + (n0 ? "un toast" : "aucun toast (0 bloquant)"), t);

    // ── 2. Bloquants ajoutés, réouverture : un nouveau toast ──
    await semer(page, multi);
    await page.waitForTimeout(800);
    await ouvrirPlan(page);
    e = await passeFaite(page);
    const n1 = e.nombre;
    const ajout = multi ? 2 : 1;
    verifier(n1 === n0 + ajout, "réouverture : " + ajout + " bloquant(s) de plus comptés (" + n0 + " → " + n1 + ")",
      { n0: n0, n1: n1 });
    t = await toastsAuto(page);
    const dernier = t[t.length - 1];
    verifier(t.length === (n0 ? 2 : 1) && dernier && dernier.type === "warn" && dernier.msg.indexOf(String(n1)) > 0,
      "nombre changé : un nouveau toast « warn » avec le nombre", t);

    // ── 3. Pastilles ──
    const p = await pastilles(page);
    verifier(p.carte === n1, "pastille " + n1 + " sur la carte Vérifier le plan (📊 Éditeur de données)", p);
    const tu = await ouvertureParBouton(page);
    verifier(tu.bouton && tu.ouvert && tu.n === n1,
      "le bouton Éditeur de données de la barre ouvre l'éditeur (pastille " + n1 + " sur Vérifier le plan)", tu);
    verifier(tu.tuileExport === false, "plus de tuile Éditeur de données dans le lanceur Exporter", tu);

    const pb = await pastilleBouton(page);
    verifier(pb === n1, "pastille " + n1 + " sur le bouton Éditeur de données de la barre", pb);
    const vue = await pastilleBoutonEntiere(page);
    verifier(vue.entiere, "pastille du bouton entière à l'écran (ni rognée par la barre, ni cachée)", vue);

    // ── 4. Même nombre à la réouverture : pas de second toast ──
    await ouvrirPlan(page);
    e = await passeFaite(page);
    t = await toastsAuto(page);
    verifier(e.nombre === n1 && t.length === (n0 ? 2 : 1), "réouverture au même nombre : pas de nouveau toast",
      { nombre: e.nombre, toasts: t.length });

    // ── 5. « Vu, normal » : la pastille baisse sans nouvelle passe ──
    const vu = await page.evaluate(function () {
      window.setPlanVerifVus(null, ["C1|rd_vpa_coupe|zn_vpa_dur"]);
      return window.KtaVerifierPlanAuto.nombre();
    });
    verifier(vu === n1 - 1, "« Vu, normal » exclu du compte, aussitôt (" + n1 + " → " + vu + ")");
    await page.evaluate(function () { window.setPlanVerifVus(null, []); });
    // Par l'outil (KtaVerifierPlan.marquerVu / retablirTout) : le bouton de la barre suit aussitôt.
    const apresVu = await page.evaluate(function () {
      window.KtaVerifierPlan.marquerVu({ cle: "C1|rd_vpa_coupe|zn_vpa_dur" });
      const lire = function () {
        const titre = window.I18n.t("ui.group.editeur");
        const b = Array.from(document.querySelectorAll("a[role='button']")).find(function (a) {
          return (a.getAttribute("title") || "") === titre;
        });
        const p = b && b.querySelector("[data-kta-verif-pastille]");
        return p ? Number(p.textContent) : 0;
      };
      const vu = lire();
      window.KtaVerifierPlan.retablirTout();
      return { vu: vu, rendu: lire() };
    });
    verifier(apresVu.vu === n1 - 1 && apresVu.rendu === n1,
      "« Vu, normal » puis rétabli : la pastille du bouton baisse puis remonte", apresVu);

    // ── 6. Urgence : nombre changé, pastille seule ──
    const ls0 = await page.evaluate(function () { return localStorage.getItem("myktamap_verif_auto_v1"); });
    await page.evaluate(function () {
      window.setRoads(window.getRoads().filter(function (r) { return r.uid !== "rd_vpa_coupe"; }));
      window.EmergencyMode.activer();
    });
    const urg = await page.evaluate(function () { return window.EmergencyMode.isActif(); });
    await repasser(page);
    e = await passeFaite(page);
    t = await toastsAuto(page);
    const ls1 = await page.evaluate(function () { return localStorage.getItem("myktamap_verif_auto_v1"); });
    verifier(urg && e.nombre === n1 - 1 && t.length === (n0 ? 2 : 1) && ls1 === ls0,
      "urgence active, nombre changé (" + e.nombre + ") : pastille seule, aucun toast, rien retenu",
      { urgence: urg, nombre: e.nombre, toasts: t.length });
    await page.evaluate(function () { window.EmergencyMode.desactiver(); });

    // ── 7. Lecture seule : pastille seule ──
    await page.evaluate(function () {
      window.__refus = window.ktaEditionRefusee;
      window.ktaEditionRefusee = function () { return true; };
    });
    await repasser(page);
    e = await passeFaite(page);
    t = await toastsAuto(page);
    const pRo = await page.evaluate(function () { return window.KtaVerifierPlanAuto.pastilleHtml(); });
    verifier(e.nombre === n1 - 1 && t.length === (n0 ? 2 : 1) && pRo.indexOf(">" + (n1 - 1) + "<") > 0,
      "plan en lecture seule : pastille seule (" + (n1 - 1) + "), aucun toast",
      { nombre: e.nombre, toasts: t.length, pastille: pRo });
    await page.evaluate(function () { window.ktaEditionRefusee = window.__refus; });

    // ── 8. Temps : relevé fictif + objets du test, passe rejouée seule ──
    await repasser(page);
    e = await passeFaite(page);
    t = await toastsAuto(page);
    verifier(t.length === (n0 ? 3 : 2), "hors urgence, nombre changé depuis le dernier toast : un toast", t.length);
    const longues = await page.evaluate(function () {
      return window.__longues.filter(function (x) { return x.t >= window.__debutPasse; })
        .map(function (x) { return Math.round(x.d); });
    });
    const maxLongue = longues.length ? Math.max.apply(null, longues) : 0;
    inf("passe rejouée : " + e.tranches + " tranche(s), plus longue " + e.maxMs.toFixed(1) + " ms, tâches longues " +
      "du fil pendant la passe : " + JSON.stringify(longues));
    verifier(e.maxMs < 50, "plus longue tranche < 50 ms (" + e.maxMs.toFixed(1) + " ms)");
    verifier(maxLongue < 50, "aucune tâche du fil principal ≥ 50 ms pendant la passe (" + maxLongue + " ms)", longues);

    // ── 9. Moteur qui lève : ni pastille ni toast, warn, plan utilisable ──
    // Le tracé du test a été retiré au § 6 et le relevé synthétique n'a aucune galerie : sans lui, C1 n'a aucune
    // unité à contrôler et le moteur piégé n'est jamais appelé.
    await semer(page, multi);
    await page.evaluate(function () {
      window.__c1 = window.KtaVerifierPlan.bloquants.C1;
      window.KtaVerifierPlan.bloquants.C1 = function () { throw new Error("moteur cassé (checkup)"); };
      window.__warns = [];
    });
    await repasser(page);
    await page.waitForTimeout(4000);
    const casse = await page.evaluate(async function () {
      window.ouvrirTableEditor();
      await new Promise(function (r) { setTimeout(r, 300); });
      const pastille = !!document.querySelector("#kta-tbl-src-verif [data-kta-verif-pastille]");
      const m = document.getElementById("kta-tbl-close-accueil");
      if (m) m.click();
      const z = window.map.getZoom();
      window.map.setZoom(z - 1, { animate: false });
      return { etat: window.KtaVerifierPlanAuto.etat(), nombre: window.KtaVerifierPlanAuto.nombre(),
        pastille: pastille, warn: window.__warns.filter(function (w) { return w.indexOf("[VerifierPlan]") === 0; }),
        carte: window.map.getZoom() === z - 1 };
    });
    t = await toastsAuto(page);
    verifier(casse.etat === null && casse.nombre === null && !casse.pastille && t.length === (n0 ? 3 : 2),
      "moteur qui lève : ni pastille ni toast", casse);
    verifier(casse.warn.length === 1, "moteur qui lève : un console.warn [VerifierPlan]", casse.warn);
    verifier(casse.carte, "moteur qui lève : la carte répond", casse);
    await page.evaluate(function () { window.KtaVerifierPlan.bloquants.C1 = window.__c1; });

    // ── 10. Fin du Générateur (plan mis à jour) puis ouverture : un seul toast, pastille présente ──
    // Bloquants du test remis (nombre n1, différent du dernier annoncé) : sans la marque, l'ouverture aurait son toast.
    await semer(page, multi);
    await page.waitForTimeout(800);
    const nGen = await page.evaluate(function () {
      const vpa = function (l) { return l.filter(function (o) { return /_vpa_/.test(String(o.uid)); }); };
      const f = { "data/galeries.json": JSON.stringify({ roads: vpa(window.getRoads()) }),
        "data/obstacles.json": JSON.stringify({ zones: vpa(window.getZones()) }) };
      const zip = { file: function (re) {
        return Object.keys(f).filter(function (k) { return re.test(k); })
          .map(function (k) { return { async: function () { return Promise.resolve(f[k]); } }; });
      } };
      const C = window.APP_CONFIG;
      return window.KtaVerifierPlanAuto.verifierZip(zip, { multiLevel: C.multiLevel === true, echelle: C.scale,
        image: { w: C.imageWidth, h: C.imageHeight }, planId: window._currentLoadedPlanId });
    });
    const avantOuv = (await toastsAuto(page)).length;
    await ouvrirPlan(page);
    e = await passeFaite(page);
    t = await toastsAuto(page);
    const gen = await page.evaluate(function () {
      return window.__toasts.filter(function (x) { return x.msg.indexOf("Plan généré") === 0; }).length;
    });
    const pGen = await pastilles(page);
    verifier(nGen === ajout && gen === 1, "fin du Générateur : un toast « Plan généré » (" + nGen + " bloquant(s))",
      { nGen: nGen, toasts: gen });
    verifier(e.nombre === n1 && t.length === avantOuv && pGen.carte === n1,
      "ouverture qui suit : pas de second toast, pastille " + n1 + " présente",
      { nombre: e.nombre, toastsAvant: avantOuv, toastsApres: t.length, pastille: pGen });

    // Nettoyage des objets du test (la session du relevé fictif reste celle d'avant).
    await page.evaluate(function () {
      const garder = function (l) { return l.filter(function (o) { return !/_vpa_/.test(String(o.uid)); }); };
      window.setRoads(garder(window.getRoads()));
      window.setZones(garder(window.getZones()));
      if (window.SessionPersist && typeof window.SessionPersist.save === "function") window.SessionPersist.save();
    });
    // Corrigé : le plan repasse au nombre d'origine, la pastille du bouton part si plus aucun bloquant.
    await repasser(page);
    e = await passeFaite(page);
    const pFin = await pastilleBouton(page);
    verifier(e.nombre === n0 && pFin === n0,
      "bloquants corrigés : " + (n0 ? "pastille " + n0 : "plus de pastille") + " sur le bouton de la barre",
      { nombre: e.nombre, pastille: pFin });
    verifier(erreurs.length === 0, "aucune erreur de page", erreurs);
  } finally {
    await page.close();
  }
}

(async function main() {
  const liste = moteurs();
  try {
    for (const m of liste) {
      const nav = await lancerMoteur(m);
      if (!nav) { inf(m + " absent : moteur sauté"); continue; }
      try { await jouer(nav, m); } finally { await nav.close(); }
    }
  } finally {
    server.close();
  }
  console.log("");
  if (problemes.length) {
    console.log("❌ CHECKUP ROUGE — " + problemes.length + " problème(s)");
    problemes.forEach(function (p) { console.log("   " + p); });
    process.exit(1);
  }
  console.log("🎉 CHECKUP VERT — pastille, un seul toast, rien à la réouverture au même nombre, un nouveau s'il " +
    "change, " +
    "rien pendant l'urgence ni en lecture seule, moteur cassé sans effet, passe sous 50 ms.");
  process.exit(0);
})();
