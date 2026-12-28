#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-cibles-accueil.js — checkup (Playwright) : cibles au doigt de l'accueil et de la fenêtre Filtres
// =====================================================================
// Règle (décision produit) : au doigt (`any-pointer: coarse`), toute cible de ces deux écrans fait au moins 32 px dans
// les deux sens ; à la souris, la densité d'avant est gardée (mêmes tailles, au pixel près).
// Parcours, Chromium puis WebKit (KTA_MOTEURS) : téléphone 390 × 844, tablettes paysage 1180 × 820 et 1366 × 1024
// (tactiles : hasTouch + isMobile), PC 1366 × 768 (souris). Accueil en vue Tout, en vue Dossiers (un dossier et une
// étiquette créés en mémoire, sélection de plusieurs plans ouverte), Vue carte allumée ; puis relevé fictif ouvert et
// fenêtre ≡ Filtres.
// Mesure : chaque cible visible (bouton, lien, onglet, case et son libellé, curseur, résumé) est amenée à l'écran,
// puis sa zone de toucher est sondée au pixel par elementFromPoint sur sa ligne et sa colonne médianes (une zone
// étendue par un pseudo-élément compte, un voisin qui la couvre la coupe). Au doigt : zone ≥ 32 × 32 et rien ne
// dépasse à droite de l'écran. Souris : boîtes de TAILLES_SOURIS inchangées.
// Hors règle : marqueurs et tracés de la carte (contenu, pas interface), crédits de la carte.
// Usage : node scripts/smoke/checkup-cibles-accueil.js (SMOKE_PORT, KTA_MOTEURS ; CIBLES_SHOTS=<dossier> : captures)
// Doc : docs/architecture/ui.md, paragraphe « Accueil et fenêtre ≡ Filtres au doigt »
// =====================================================================
"use strict";

const path = require("path");
const lanceur = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const SHOTS = process.env.CIBLES_SHOTS || "";
const MIN = 32;
const LS = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1",
  "myktamap_osm_view_opt_in": "true",
  "myktamap_home_footer_replie_v1": "false"
};
const FORMATS = [
  { nom: "téléphone 390", vp: { width: 390, height: 844 }, tactile: true },
  { nom: "tablette 1180 × 820", vp: { width: 1180, height: 820 }, tactile: true },
  { nom: "tablette 1366 × 1024", vp: { width: 1366, height: 1024 }, tactile: true },
  { nom: "PC 1366 souris", vp: { width: 1366, height: 768 }, tactile: false }
];
// Souris : hauteur (et largeur quand elle est fixe) des cibles denses d'avant la règle, gardées telles quelles. Pas de
// <select> : sa hauteur native change avec le moteur (26 px sous Chromium, 34 sous WebKit).
const TAILLES_SOURIS = [
  { sel: ".plan-row-btn", w: 28, h: 28 },
  { sel: ".kta-plans-view-btn", h: 23 },
  { sel: ".kta-plans-head-btn", w: 30, h: 23 },
  { sel: ".loader-plans-filter-row", h: 14 },
  { sel: ".kta-osm-home-tag-chip", h: 20 },
  { sel: ".kta-footer-toggle", h: 24 },
  { sel: ".kta-offline-dot", w: 20, h: 20 },
  { sel: ".kta-fp-lvl-btn", h: 28 },
  { sel: ".kta-fp-mini-btn", h: 25 },
  { sel: ".kta-fp-row-cb", h: 30 }
];

const problemes = [];
let moteurCourant = "";
function pb(msg) { msg = "[" + moteurCourant + "] " + msg; problemes.push(msg); console.log("  ❌ " + msg); }
function ok(msg) { console.log("  ✅ " + msg); }
function verifier(c, msg, detail) { if (c) ok(msg); else pb(msg + (detail !== undefined ? " " + JSON.stringify(detail) : "")); }

// Dans la page : les cibles visibles sous `racineSel`, chacune marquée data-kta-cible="<n>" pour être ramenée à
// l'écran une à une. Une case dans un libellé se mesure par son libellé (c'est lui qu'on touche).
function lister(racineSel) {
  const racine = document.querySelector(racineSel);
  if (!racine) return [];
  const sel = "button, a[href], [role=button], [role=tab], summary, select, input, label";
  const vus = [];
  racine.querySelectorAll(sel).forEach(function (e) {
    if (e.closest(".leaflet-marker-pane, .leaflet-overlay-pane, .leaflet-control-attribution, .kta-osm-home-attr, [hidden]")) return;
    if (e.tagName === "INPUT" && (e.type === "hidden" || e.closest("label"))) return;
    if (e.tagName === "LABEL" && !e.querySelector("input")) return;
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (!(r.width > 0 && r.height > 0) || s.visibility === "hidden") return;
    e.setAttribute("data-kta-cible", String(vus.length));
    vus.push(vus.length);
  });
  return vus;
}

// Dans la page : zone de toucher de la cible n, sondée au pixel (ligne et colonne médianes, 48 px au plus).
function sonder(n) {
  const e = document.querySelector('[data-kta-cible="' + n + '"]');
  if (!e) return null;
  e.scrollIntoView({ block: "center", inline: "nearest" });
  const r = e.getBoundingClientRect();
  const touche = function (x, y) {
    const t = document.elementFromPoint(x, y);
    return !!t && (t === e || e.contains(t) || (t.tagName === "LABEL" && t.control === e));
  };
  const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
  let g = cx, d = cx, h = cy, b = cy;
  const atteint = touche(cx, cy);
  if (atteint) {
    while (g > cx - 48 && touche(g - 1, cy)) g--;
    while (d < cx + 48 && touche(d + 1, cy)) d++;
    while (h > cy - 48 && touche(cx, h - 1)) h--;
    while (b < cy + 48 && touche(cx, b + 1)) b++;
  }
  const cls = String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className || "");
  return {
    nom: e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (cls ? "." + cls.trim().split(/\s+/).slice(0, 2).join(".") : ""),
    txt: (e.getAttribute("aria-label") || e.title || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 28),
    w: +r.width.toFixed(1), h: +r.height.toFixed(1), zoneL: atteint ? d - g + 1 : 0, zoneH: atteint ? b - h + 1 : 0,
    atteint: atteint, droite: Math.round(r.right), vw: document.documentElement.clientWidth
  };
}

async function mesurerEcran(page, racineSel, nomEcran, f) {
  const nb = (await page.evaluate(lister, racineSel)).length;
  const res = [];
  for (let i = 0; i < nb; i++) {
    const m = await page.evaluate(sonder, i);
    if (m) res.push(m);
  }
  await page.evaluate(function () {
    document.querySelectorAll("[data-kta-cible]").forEach(function (e) { e.removeAttribute("data-kta-cible"); });
    window.scrollTo(0, 0);
  });
  verifier(res.length >= 5, nomEcran + " : " + res.length + " cibles mesurées");
  if (f.tactile) {
    const petites = res.filter(function (m) { return m.zoneL < MIN || m.zoneH < MIN; });
    verifier(petites.length === 0, nomEcran + " : toutes les cibles ≥ " + MIN + " × " + MIN + " px au doigt",
      petites.slice(0, 40).map(function (m) { return m.nom + " «" + m.txt + "» zone " + m.zoneL + "×" + m.zoneH; }));
    const coupees = res.filter(function (m) { return m.droite > m.vw + 1; });
    verifier(coupees.length === 0, nomEcran + " : aucune cible ne dépasse à droite de l'écran",
      coupees.slice(0, 5).map(function (m) { return m.nom + " droite " + m.droite + " > " + m.vw; }));
  }
  return res;
}

async function dedans(page) {
  const deb = await page.evaluate(function () {
    return document.documentElement.scrollWidth - document.documentElement.clientWidth;
  });
  return deb;
}

async function tailleSouris(page) {
  return page.evaluate(function (liste) {
    return liste.map(function (t) {
      const e = Array.from(document.querySelectorAll(t.sel)).find(function (x) {
        const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0;
      });
      if (!e) return { sel: t.sel, absent: true };
      const r = e.getBoundingClientRect();
      return { sel: t.sel, w: Math.round(r.width), h: Math.round(r.height), attendu: t };
    });
  }, TAILLES_SOURIS);
}

async function capture(page, nom) {
  if (!SHOTS) return;
  await page.screenshot({ path: path.join(SHOTS, moteurCourant + "-" + nom + ".png") });
}

async function format(nav, f) {
  console.log("\n▶ " + moteurCourant + " — " + f.nom);
  const ctx = await nav.newContext({ viewport: f.vp, hasTouch: f.tactile, isMobile: f.tactile,
    deviceScaleFactor: f.tactile ? 2 : 1, serviceWorkers: "block" });
  // Ni tuiles ni réseau extérieur : la Vue carte garde son cadre, sans fond.
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, function (r) { return r.abort(); });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on("pageerror", function (e) { erreurs.push(String(e && e.message)); });
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* stockage refusé */ } }
  }, LS);
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await attendre(page, function () {
    return !!window.PlanRegistry && typeof window.chargerPlanDuRegistre === "function" &&
      typeof window.refreshPlansList === "function" && window.PlanRegistry.getAll().length > 0;
  }, 30000);
  await page.waitForSelector("#splashOverlay", { state: "detached", timeout: 25000 }).catch(function () {});
  await page.waitForTimeout(800);
  // En mémoire (contexte éphémère) : un dossier, une étiquette (puces, en-tête de dossier et son menu) et un calage
  // fictif au large (0° N, 0° E) pour que la Vue carte montre sa barre d'outils et ses puces ; puis rechargement.
  const fictif = await page.evaluate(function () {
    const PR = window.PlanRegistry, tous = PR.getAll();
    const p = tous.find(function (x) { return /fictif/i.test(x.name || ""); }) || tous[0];
    PR.setTags(p.id, ["essai"]);
    const d = PR.createFolder("Dossier d'essai");
    if (d) PR.setPlanFolder(p.id, d.id);
    window.KmzExport.setCalibration(p.id, { pointA: { x: 0, y: 0, lat: 0.004, lng: 0.001 },
      pointB: { x: 1000, y: 1000, lat: 0.002, lng: 0.003 } });
    return /fictif/i.test(p.name || "");
  });
  if (!fictif) console.log("  •  relevé fictif absent de l'index : premier plan utilisé (nom non affiché)");
  await page.reload({ waitUntil: "domcontentloaded" });
  await attendre(page, function () {
    return typeof window.refreshPlansList === "function" && !!document.querySelector("#allPlansList .plan-row");
  }, 30000);
  await page.waitForSelector("#splashOverlay", { state: "detached", timeout: 25000 }).catch(function () {});
  await page.waitForTimeout(1500);
  await page.evaluate(function () { const m = document.getElementById("kta-alert-modal"); if (m) m.remove(); });
  const coarse = await page.evaluate(function () { return matchMedia("(any-pointer: coarse)").matches; });
  verifier(coarse === f.tactile, "any-pointer: coarse = " + f.tactile);
  const slug = f.vp.width + "x" + f.vp.height + (f.tactile ? "" : "-souris");

  // 1) Accueil, vue Tout
  await capture(page, "accueil-" + slug);
  if (SHOTS) {
    await page.evaluate(function () { document.getElementById("loaderFooterBlock").scrollIntoView({ block: "end" }); });
    await capture(page, "pied-" + slug);
    await page.evaluate(function () { document.getElementById("planLoaderBox").scrollIntoView({ block: "start" }); });
  }
  verifier((await dedans(page)) <= 1, "accueil : pas de défilement horizontal");
  if (f.vp.width >= 1024) {
    // Paysage en grille : la colonne Ajouter un plan ne doit pas cacher son bouton (checkup-home-scroll.js, souris).
    const prim = await page.evaluate(function () {
      const pz = document.getElementById("panelZip").getBoundingClientRect();
      const b = document.getElementById("loadPlanBtn").getBoundingClientRect();
      return { visible: b.top >= pz.top - 1 && b.bottom <= pz.bottom + 1 && b.bottom <= innerHeight + 1,
        bas: Math.round(b.bottom), cadre: Math.round(pz.bottom), vh: innerHeight };
    });
    verifier(prim.visible, "accueil : « Charger ce plan » visible sans défiler", prim);
  }
  await mesurerEcran(page, "#planLoaderOverlay", "accueil (Tout)", f);
  const souris = f.tactile ? null : await tailleSouris(page);

  // 2) Vue Dossiers, puis sélection de plusieurs plans
  await page.evaluate(function () { document.querySelector('.kta-plans-view-btn[data-view="folders"]').click(); });
  await page.waitForTimeout(500);
  await page.evaluate(function () { document.getElementById("myPlansBox").scrollIntoView({ block: "start" }); });
  await capture(page, "dossiers-" + slug);
  await mesurerEcran(page, "#planLoaderOverlay", "accueil (Dossiers)", f);
  const sourisDossiers = f.tactile ? null : await tailleSouris(page);
  await page.evaluate(function () { document.getElementById("loaderPlansSelect").click(); });
  await page.waitForTimeout(400);
  await mesurerEcran(page, "#myPlansBox", "accueil (sélection)", f);
  await page.evaluate(function () {
    const b = document.getElementById("loaderPlansSelectDone"); if (b) b.click();
    document.querySelector('.kta-plans-view-btn[data-view="all"]').click();
  });

  // 3) Relevé fictif ouvert, fenêtre Filtres
  await page.evaluate(function () {
    const PR = window.PlanRegistry, tous = PR.getAll();
    const p = tous.find(function (x) { return /fictif/i.test(x.name || ""); }) || tous[0];
    window.__pret = false;
    Promise.resolve(window.chargerPlanDuRegistre(p.id)).then(function () { window.__pret = true; });
  });
  await attendre(page, function () { return window.__pret && !!window.map && !!window.FilterPanel; }, 60000);
  await page.waitForTimeout(1500);
  await page.evaluate(function () {
    const b = document.getElementById("kta-alert-ok"); if (b) b.click();
    const s = document.getElementById("kta-session-modal");
    if (s) { const x = s.querySelector(".kta-panneau-close"); if (x) x.click(); else s.remove(); }
    window.FilterPanel.ouvrir();
  });
  await page.waitForTimeout(800);
  await capture(page, "filtres-" + slug);
  const boite = await page.evaluate(function () {
    const b = document.querySelector("#kta-fp-modal .kta-readme-modal-boite").getBoundingClientRect();
    const c = document.querySelector("#kta-fp-modal .kta-fp-corps");
    return { gauche: b.left, droite: b.right, bas: b.bottom, vw: innerWidth, vh: innerHeight,
      debordeX: c.scrollWidth - c.clientWidth };
  });
  verifier(boite.gauche >= 0 && boite.droite <= boite.vw && boite.bas <= boite.vh + 1 && boite.debordeX <= 1,
    "Filtres : fenêtre entière à l'écran, sans défilement horizontal", boite);
  const fil = await mesurerEcran(page, "#kta-fp-modal", "Filtres", f);
  if (!f.tactile) {
    const sourisFil = await tailleSouris(page);
    const toutes = [].concat(souris, sourisDossiers, sourisFil).filter(function (m) { return m && !m.absent; });
    const vus = {};
    const ecarts = [];
    toutes.forEach(function (m) {
      if (vus[m.sel]) return;
      vus[m.sel] = true;
      if (Math.abs(m.h - m.attendu.h) > 1 || (m.attendu.w && Math.abs(m.w - m.attendu.w) > 1)) ecarts.push(m);
    });
    verifier(Object.keys(vus).length === TAILLES_SOURIS.length && ecarts.length === 0,
      "souris : tailles d'avant gardées (" + Object.keys(vus).length + "/" + TAILLES_SOURIS.length + " cibles vues)",
      ecarts.concat(TAILLES_SOURIS.filter(function (t) { return !vus[t.sel]; }).map(function (t) { return t.sel + " absent"; })));
    verifier(fil.some(function (m) { return m.zoneH < MIN; }), "souris : la fenêtre Filtres garde ses cibles denses");
  }
  verifier(erreurs.length === 0, "aucune erreur de page", erreurs.slice(0, 3));
  await ctx.close();
}

(async function main() {
  let joues = 0;
  try {
    for (const moteur of lanceur.moteurs()) {
      moteurCourant = moteur;
      const nav = await lanceur.lancerMoteur(moteur);
      if (!nav) continue;   // WebKit absent : annoncé par lancerMoteur
      joues++;
      try {
        for (const f of FORMATS) await format(nav, f);
      } finally {
        await nav.close();
      }
    }
    if (!joues) pb("aucun moteur lancé");
  } catch (e) {
    pb("exception du harnais : " + (e && e.message));
  } finally {
    await lanceur.fermerTout();
    server.close();
  }
  console.log("");
  if (problemes.length) {
    console.log("❌ CHECKUP ROUGE — " + problemes.length + " problème(s)");
    process.exit(1);
  }
  console.log("🎉 CHECKUP VERT — accueil et Filtres : cibles ≥ " + MIN + " px au doigt, densité gardée à la souris.");
  process.exit(0);
})();
