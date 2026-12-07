#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-maj-tuiles-reprises.js — checkup (Playwright) : mise à jour d'un plan V2 sans retuiler, garde de l'image
// réduite par le navigateur
// =====================================================================
// Plan V2 FICTIF fabriqué dans la page (image JPEG unie à motifs, tuiles faites par le Générateur, un point dans le
// coin bas droit). Le navigateur « ment » : pour les images suivies, naturalWidth/Height rendent 75 % de la vraie
// taille (ce que fait un décodeur JPEG de téléphone à court de mémoire). Chaque décodage d'une image suivie (src
// posé sur un élément Image, createImageBitmap) est compté.
// 1. « Mettre à jour le plan » de bout en bout, image inchangée : tuiles et manifeste du ZIP produit identiques
//    octet pour octet, image de base jamais décodée, dimensions et rognage gardés, objet versé présent, plan rouvert
//    à la bonne taille avec ses tuiles. 🩸 Falsifié (retuilage d'office) : plan généré à 75 %.
// 2. Image remplacée, navigateur qui ment : refus (ktaAlerte), aucun ZIP. Capture à 390 px dans CAPTURE_DIR si posé.
// 3. Image remplacée, navigateur honnête : génération comme avant (tuiles refaites, dimensions de l'image).
// Usage : node scripts/smoke/checkup-maj-tuiles-reprises.js (SMOKE_PORT pour une autre copie) · doc : plans-loader.md
// =====================================================================
"use strict";

const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const lancerNavigateur = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};
// Dimensions fictives (multiples de rien : tuiles de bord partielles à chaque niveau).
const W = 3000, H = 2000;
const NOM_NOUVEAU = "Ajouts du checkup";

const problemes = [];
function pb(msg) { problemes.push(msg); console.log("  ❌ " + msg); }
function ok(msg) { console.log("  ✅ " + msg); }
function verifier(c, msg, detail) { if (c) ok(msg); else pb(msg + (detail !== undefined ? " " + JSON.stringify(detail) : "")); }

// Suivi des décodages et navigateur menteur, posés avant tout script de la page.
function espion() {
  const tailles = new Map();
  window.__ktaSuivi = { suivies: [], menteur: [], decodes: [] };
  const oCreer = URL.createObjectURL;
  URL.createObjectURL = function (o) {
    const u = oCreer.call(URL, o);
    if (o && typeof o.size === "number") tailles.set(u, o.size);
    return u;
  };
  const dSrc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
  Object.defineProperty(HTMLImageElement.prototype, "src", {
    configurable: true,
    get: function () { return dSrc.get.call(this); },
    set: function (v) {
      const t = tailles.get(String(v));
      if (t != null && window.__ktaSuivi.suivies.indexOf(t) >= 0) window.__ktaSuivi.decodes.push("img:" + t);
      dSrc.set.call(this, v);
    }
  });
  ["naturalWidth", "naturalHeight"].forEach(function (p) {
    const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, p);
    Object.defineProperty(HTMLImageElement.prototype, p, {
      configurable: true,
      get: function () {
        const v = d.get.call(this), t = tailles.get(this.src);
        return (t != null && window.__ktaSuivi.menteur.indexOf(t) >= 0) ? Math.floor(v * 0.75) : v;
      }
    });
  });
  if (typeof window.createImageBitmap === "function") {
    const oBmp = window.createImageBitmap;
    window.createImageBitmap = function (src) {
      if (src && typeof src.size === "number" && window.__ktaSuivi.suivies.indexOf(src.size) >= 0) {
        window.__ktaSuivi.decodes.push("bitmap:" + src.size);
      }
      return oBmp.apply(window, arguments);
    };
  }
}

async function nouvellePage(nav, largeur) {
  const page = await nav.newPage({ viewport: { width: largeur || 1200, height: 850 }, acceptDownloads: true });
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) {} }
  }, LS_PREGATES);
  await page.addInitScript(espion);
  const erreurs = [], journal = [];
  page.on("console", function (m) { if (/\[(Planner|MajPlan)/.test(m.text())) journal.push(m.text().slice(0, 240)); });
  page.on("pageerror", function (e) { erreurs.push(String(e && e.message)); });
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await attendre(page, function () {
    return !!window.PlanRegistry && typeof window.chargerZipFichier === "function" && typeof window.ktaGenerateurMaj === "function";
  }, 20000);
  await page.waitForTimeout(1500);
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
  return { page: page, erreurs: erreurs, journal: journal };
}

// Fabrique dans la page : window.__ktaFixture = { zip (File), base (taille), tuiles { nom: sha }, manifeste }.
// `teinte` : couleur de fond, pour une seconde image de mêmes dimensions (window.__ktaImage(teinte) → File).
async function fabriquerPlan(page) {
  return page.evaluate(async function (d) {
    window.__ktaImage = async function (teinte, nom) {
      const c = document.createElement("canvas");
      c.width = d.W; c.height = d.H;
      const g = c.getContext("2d");
      g.fillStyle = teinte; g.fillRect(0, 0, d.W, d.H);
      g.fillStyle = "#202020";
      for (let x = 0; x < d.W; x += 250) g.fillRect(x, 0, 6, d.H);
      for (let y = 0; y < d.H; y += 250) g.fillRect(0, y, d.W, 6);
      g.fillStyle = "#c03030"; g.fillRect(d.W - 200, d.H - 200, 150, 150);   // repère du coin bas droit
      const b = await new Promise(function (r) { c.toBlob(r, "image/jpeg", 0.9); });
      c.width = c.height = 0;
      return new File([b], nom || "fond.jpg", { type: "image/jpeg" });
    };
    const sha = async function (u8) {
      const h = await crypto.subtle.digest("SHA-256", u8);
      return Array.from(new Uint8Array(h)).map(function (x) { return x.toString(16).padStart(2, "0"); }).join("");
    };
    window.__ktaSha = sha;
    const fond = await window.__ktaImage("#d8cfb8", "fond.jpg");
    const zip = new JSZip();
    const v2 = await window.MyKTAMapTilingV2(fond, zip, null);
    zip.file("data/fond.jpg", fond);
    zip.file("data/points.json", JSON.stringify({ type: "points", version: 1,
      data: [{ x: d.W - 120, y: d.H - 120, nom: "coin bas droit", tags: ["pa"] }] }));
    const cfg = {
      plan: { name: "Plan tuilé du checkup", version: "V1", author: "checkup", imageWidth: v2.dims.width,
              imageHeight: v2.dims.height, baseImage: "data/fond.jpg", tiledV2: true },
      imageLayers: [],
      dataLayers: [{ id: "points", label: "Points", file: "data/points.json", visible: true }],
      tracking: { startX: d.W - 150, startY: d.H - 150, scale: 5 },
      icons: {}, iconsEmbarquees: [], tiling: v2.manifest
    };
    zip.file("plan-config.json", JSON.stringify(cfg, null, 2));
    const tuiles = {};
    for (const nom of Object.keys(zip.files)) {
      if (/^data\/tiles\/.+\.\w+$/.test(nom)) tuiles[nom] = await sha(await zip.file(nom).async("uint8array"));
    }
    const blob = await zip.generateAsync({ type: "blob" });
    window.__ktaFixture = { zip: new File([blob], "plan-checkup.zip", { type: "application/zip" }), base: fond.size,
      tuiles: tuiles, manifeste: v2.manifest, dims: v2.dims };
    return { tuiles: Object.keys(tuiles).length, dims: v2.dims, base: fond.size };
  }, { W: W, H: H });
}

// ZIP produit (Uint8Array en base64 côté Node, ou Blob côté page) relu : dimensions, tuiles comparées à l'origine.
async function relireZip(page, expr) {
  return page.evaluate(async function (a) {
    const src = a.b64 ? Uint8Array.from(atob(a.b64), function (c) { return c.charCodeAt(0); }) : window.__ktaZipProduit;
    const z = await JSZip.loadAsync(src);
    const cfg = JSON.parse(await z.file("plan-config.json").async("string"));
    const F = window.__ktaFixture;
    const noms = Object.keys(z.files).filter(function (n) { return /^data\/tiles\/.+\.\w+$/.test(n); });
    let identiques = 0, differentes = 0;
    for (const n of noms) {
      const h = await window.__ktaSha(await z.file(n).async("uint8array"));
      if (F.tuiles[n] === h) identiques++; else differentes++;
    }
    const pts = [];
    for (const l of cfg.dataLayers || []) {
      const f = z.file(l.file);
      if (!f) continue;
      try { (JSON.parse(await f.async("string")).data || []).forEach(function (p) { pts.push({ calque: l.label, x: p.x, y: p.y, uid: p.uid }); }); }
      catch (e) { /* calque non JSON */ }
    }
    return {
      w: cfg.plan.imageWidth, h: cfg.plan.imageHeight, rognage: cfg.plan.rognage || null,
      manifeste: JSON.stringify(cfg.tiling) === JSON.stringify(F.manifeste),
      tuiles: noms.length, attendues: Object.keys(F.tuiles).length, identiques: identiques, differentes: differentes,
      points: pts
    };
  }, expr || {});
}

// ── 1. « Mettre à jour le plan », image inchangée, navigateur qui ment sur l'image de base ──
async function parcoursMaj(nav) {
  console.log("\n══ 1. Mettre à jour le plan, image inchangée (navigateur qui décode à 75 %) ══");
  const { page, erreurs, journal } = await nouvellePage(nav);
  const fab = await fabriquerPlan(page);
  verifier(fab.dims.width === W && fab.dims.height === H && fab.tuiles > 20, "plan V2 fictif fabriqué", fab);
  await page.evaluate(async function () {
    const F = window.__ktaFixture;
    await window.chargerZipFichier(F.zip, "auto", { storeBlob: true });
  });
  await attendre(page, function () { return !!window.PLAN_CONFIG && !!window.map && !!window.CalqueSession && !!window._currentLoadedPlanId; }, 30000);
  await page.waitForTimeout(2500);
  const prep = await page.evaluate(async function (d) {
    const pt = { x: d.W - 60, y: d.H - 60, nom: "point du checkup", tags: ["pa"] };
    window.KtaUid.ensure(pt, "pt"); window.KtaUid.touch(pt);
    window.setEditorPoints((window.getEditorPoints() || []).concat([pt]));
    await window.SessionPersist.save({ force: true });
    // À partir d'ici : l'image de base est suivie, et le navigateur la « réduit ».
    window.__ktaSuivi.suivies.push(window.__ktaFixture.base);
    window.__ktaSuivi.menteur.push(window.__ktaFixture.base);
    window.__ktaSuivi.decodes = [];
    return { id: window._currentLoadedPlanId, pt: pt.uid };
  }, { W: W, H: H });
  await page.evaluate(function () { return window.MajPlan.ouvrir(); });
  await attendre(page, function () { return !!document.getElementById("kta-maj-plan"); }, 5000);
  const etape = await page.evaluate(function (nom) {
    const ov = document.getElementById("kta-maj-plan");
    const s = ov.querySelector("[data-maj-groupe]");
    if (!s) return false;
    s.value = "n"; s.dispatchEvent(new Event("change", { bubbles: true }));
    ov.querySelector('[data-maj-nom="' + s.getAttribute("data-maj-groupe") + '"]').value = nom;
    document.getElementById("kta-maj-suivant").click();
    return true;
  }, NOM_NOUVEAU);
  verifier(etape, "assistant : le point dessiné part dans un nouveau calque");
  await attendre(page, function () { return document.querySelectorAll(".kta-planner-layer-maj").length > 0; }, 30000);
  const v2 = await page.evaluate(function () { return !!document.getElementById("pl_tilingV2").checked; });
  verifier(v2, "Générateur en mode Modifier, tuilage V2 coché (plan déjà V2)");
  const t0 = Date.now();
  await page.evaluate(function () { document.getElementById("kta-planner-generer").click(); });
  // Plan ouvert : la fermeture avant génération est demandée (inchangé).
  await attendre(page, function () { return !!document.getElementById("kta-confirm-oui"); }, 10000);
  await page.waitForTimeout(600);
  await page.evaluate(function () { document.getElementById("kta-confirm-oui").click(); });
  try { await attendre(page, function () { return !!document.getElementById("kta-maj-fin"); }, 90000); }
  catch (e) {
    const err = await page.evaluate(function () { const el = document.getElementById("kta-planner-erreur"); return el ? el.textContent : "(pas de Générateur)"; });
    throw new Error("génération sans suite : " + err + " · " + journal.slice(-4).join(" | "));
  }
  const duree = Date.now() - t0;
  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 15000 }),
    page.evaluate(function () { document.querySelector('#kta-maj-fin [data-maj-fin="telecharger"]').click(); })
  ]);
  const b64 = fs.readFileSync(await dl.path()).toString("base64");
  const z = await relireZip(page, { b64: b64 });
  const decodes = await page.evaluate(function () { return window.__ktaSuivi.decodes.slice(); });
  console.log("     génération : " + duree + " ms · tuiles " + z.tuiles + " (identiques " + z.identiques + ", différentes " +
              z.differentes + ") · décodages de l'image de base : " + decodes.length);
  verifier(z.w === W && z.h === H && z.rognage === null, "ZIP : dimensions et rognage du plan gardés", { w: z.w, h: z.h, rognage: z.rognage });
  verifier(z.tuiles === z.attendues && z.identiques === z.attendues && z.differentes === 0,
    "ZIP : tuiles du plan d'origine reprises octet pour octet", z);
  verifier(z.manifeste, "ZIP : manifeste du tuilage repris tel quel");
  verifier(decodes.length === 0, "image de base jamais décodée pendant la mise à jour", decodes);
  verifier(z.points.some(function (p) { return p.uid === prep.pt && p.calque === NOM_NOUVEAU; }),
    "ZIP : le point dessiné est versé dans le nouveau calque", z.points);
  verifier(!journal.some(function (l) { return /Repère du plan introuvable/.test(l); }), "aucun « Repère du plan introuvable »");

  // Remplacer dans l'app, retrait accepté, puis plan rouvert.
  await page.evaluate(function () { document.querySelector('#kta-maj-fin [data-maj-fin="remplacer"]').click(); });
  await attendre(page, function () { return !!document.getElementById("kta-confirm-oui"); }, 30000);
  await page.waitForTimeout(600);
  await page.evaluate(function () { document.getElementById("kta-confirm-oui").click(); });
  await attendre(page, function () {
    return !!window.PLAN_CONFIG && (window.PLAN_CONFIG.dataLayers || []).some(function (d) { return d.label === "Ajouts du checkup"; });
  }, 30000);
  await page.waitForTimeout(3000);
  const rouvert = await page.evaluate(function () {
    const pc = window.PLAN_CONFIG;
    // Tuiles posées et décodées (un L.imageOverlay par tuile, tiling.js).
    const imgs = Array.prototype.filter.call(document.querySelectorAll("img.leaflet-image-layer"), function (i) {
      return i.complete && i.naturalWidth > 0 && /tiles|blob:/.test(i.src);
    });
    return { id: window._currentLoadedPlanId, w: pc.plan.imageWidth, h: pc.plan.imageHeight,
             depart: [pc.tracking.startX, pc.tracking.startY], tuiles: imgs.length };
  });
  verifier(rouvert.id === prep.id && rouvert.w === W && rouvert.h === H && rouvert.tuiles > 0 &&
    rouvert.depart[0] < W && rouvert.depart[1] < H, "plan rouvert : même entrée, bonne taille, tuiles affichées, départ dans le plan", rouvert);
  verifier(erreurs.length === 0, "aucune erreur JavaScript", erreurs.slice(0, 3));
  await page.close();
}

// Générateur en mode Modifier sur le ZIP fictif (depuis l'accueil), image de base remplacée par une autre de mêmes
// dimensions. `menteur` : le navigateur réduit la nouvelle image. → { page, … } après le clic sur Générer.
async function genererImageRemplacee(nav, menteur, largeur) {
  const ctx = await nouvellePage(nav, largeur);
  const page = ctx.page;
  await fabriquerPlan(page);
  await page.evaluate(async function () {
    window.__ktaZipProduit = null;
    await window.ktaGenerateurMaj({ zip: window.__ktaFixture.zip, calques: [], legende: null,
      onZip: function (blob) { window.__ktaZipProduit = blob; } });
  });
  await attendre(page, function () { return !!document.getElementById("pl_tilingV2"); }, 15000);
  await page.evaluate(async function (m) {
    const neuve = await window.__ktaImage("#b8c8d8", "fond-neuf.jpg");
    window.__ktaSuivi.suivies.push(neuve.size);
    if (m) window.__ktaSuivi.menteur.push(neuve.size);
    const dt = new DataTransfer();
    dt.items.add(neuve);
    const input = document.getElementById("pl_baseImage");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, menteur);
  await page.waitForTimeout(1500);
  await page.evaluate(function () {
    const c = document.getElementById("pl_tilingV2");
    if (!c.checked) c.click();
    document.getElementById("kta-planner-generer").click();
  });
  return ctx;
}

async function parcoursRefus(nav) {
  console.log("\n══ 2. Image remplacée, navigateur qui réduit l'image : refus ══");
  const { page, erreurs } = await genererImageRemplacee(nav, true, 390);
  let alerte = null;
  try {
    await attendre(page, function () { return !!document.getElementById("kta-confirm-oui"); }, 60000);
    await page.waitForTimeout(800);
    alerte = await page.evaluate(function () {
      const ov = document.getElementById("kta-confirm-oui").closest("[class*='overlay'], [role='dialog']") || document.body;
      return { texte: ov.textContent.replace(/\s+/g, " "), attendu: window.I18n.t("gen.err.imageReduite"),
               annuler: !!document.getElementById("kta-confirm-non") };
    });
  } catch (e) { /* pas de fenêtre : vérifié plus bas */ }
  if (process.env.CAPTURE_DIR && alerte) {
    const f = path.join(process.env.CAPTURE_DIR, "refus-image-reduite-390.png");
    await page.screenshot({ path: f });
    console.log("     capture : " + f);
  }
  if (alerte) await page.evaluate(function () { document.getElementById("kta-confirm-oui").click(); });
  await page.waitForTimeout(1500);
  const etat = await page.evaluate(function () {
    const b = document.getElementById("kta-planner-generer");
    return { zip: !!window.__ktaZipProduit, generateur: !!document.getElementById("kta-planner-modal"),
             bouton: !!b && !b.disabled };
  });
  verifier(!!alerte && alerte.texte.indexOf(alerte.attendu) >= 0 && !alerte.annuler,
    "refus clair dans une alerte (message à lire, un seul bouton)", alerte);
  verifier(!etat.zip, "aucun ZIP produit", etat);
  verifier(etat.generateur && etat.bouton, "Générateur intact, bouton Générer rendu", etat);
  verifier(erreurs.length === 0, "aucune erreur JavaScript", erreurs.slice(0, 3));
  await page.close();
}

async function parcoursRemplaceeNormale(nav) {
  console.log("\n══ 3. Image remplacée, navigateur honnête : génération comme avant ══");
  const { page, erreurs, journal } = await genererImageRemplacee(nav, false);
  try { await attendre(page, function () { return !!window.__ktaZipProduit; }, 90000); }
  catch (e) { pb("aucun ZIP produit · " + journal.slice(-4).join(" | ")); await page.close(); return; }
  const z = await relireZip(page);
  const decodes = await page.evaluate(function () { return window.__ktaSuivi.decodes.slice(); });
  verifier(z.w === W && z.h === H, "ZIP : dimensions de la nouvelle image", { w: z.w, h: z.h });
  verifier(z.tuiles === z.attendues && z.differentes === z.attendues, "ZIP : tuiles refaites depuis la nouvelle image", z);
  verifier(decodes.length >= 1, "la nouvelle image est décodée pour le tuilage", decodes);
  verifier(erreurs.length === 0, "aucune erreur JavaScript", erreurs.slice(0, 3));
  await page.close();
}

(async function main() {
  const nav = await lancerNavigateur(chromium);
  try {
    for (const p of [parcoursMaj, parcoursRefus, parcoursRemplaceeNormale]) {
      try { await p(nav); } catch (e) { pb("exception du harnais : " + (e && e.message)); }
    }
  } finally {
    await nav.close();
    server.close();
  }
  console.log("");
  if (problemes.length) {
    console.log("❌ CHECKUP ROUGE — " + problemes.length + " problème(s) :");
    problemes.forEach(function (p) { console.log("   • " + p); });
    process.exit(1);
  }
  console.log("🎉 CHECKUP VERT — mise à jour d'un plan V2 : tuiles reprises sans décoder l'image ; image réduite refusée");
})();
