#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-accueil-icones-poi.js — icônes des POI d'un plan SERVEUR sur la carte de l'accueil
// =====================================================================
// Deux plans serveur fictifs, servis par interception (index, plan-config, calque de POI ; rien lu dans data/) :
//   A. plan-config sans table `icons` (écrit à la main) ;
//   B. table `icons` partielle : `info` en data-URI propre au plan, `danger` au chemin impossible (ignoré) ;
//   C. icône propre au plan rangée sous `icon/` dans son dossier (`info`, sondée), et `danger` sous `icon/` absent du
//      dossier (reste l'icône de l'app, à la racine) : config.js > resoudreIconesPlanServeur, comme le mode plan ;
//   D. la même icône déclarée par `iconsEmbarquees` (aucune sonde).
// Contrôles, par plan sélectionné dans le widget : un marqueur à icône par POI (aucun rond), l'icône du catalogue de
// l'app (`window._ktaBuiltinIconUrls`) pour un tag qu'il ne déclare pas, l'icône déclarée par le plan gardée (celle de
// son dossier pour C et D, jamais cherchée à la racine de l'app), l'icône
// par défaut de l'app pour un POI sans tag ou d'un tag personnalisé sans icône (comme la branche ZIP et le mode plan),
// chaque image chargée. Chromium puis WebKit (KTA_MOTEURS). Captures 1024 et 390 px dans $ACCPOI_SHOTS si fourni.
// Usage : node scripts/smoke/checkup-accueil-icones-poi.js   (SMOKE_PORT pour une copie de travail)
"use strict";

const path = require("path");
const { moteurs, lancerMoteur } = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const PORT = parseInt(process.env.SMOKE_PORT, 10) || 8123;
const BASE = "http://127.0.0.1:" + PORT;
const SHOTS = process.env.ACCPOI_SHOTS || null;
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1",
  "myktamap_osm_view_opt_in": "1"
};
// PNG 1 × 1 gris neutre (fonds de carte et image du plan) : rien de sortant, et les icônes restent lisibles.
const PNG_1PX = (function () {
  const zlib = require("zlib");
  function crc32(buf) {
    let c, crc = 0xffffffff;
    for (let n = 0; n < buf.length; n++) {
      c = (crc ^ buf[n]) & 0xff;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crc = (crc >>> 8) ^ c;
    }
    return (crc ^ 0xffffffff) >>> 0;
  }
  function morceau(type, data) {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const corps = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(corps));
    return Buffer.concat([len, corps, crc]);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), morceau("IHDR", ihdr),
    morceau("IDAT", zlib.deflateSync(Buffer.from([0, 0x9a, 0xa0, 0xa8]))), morceau("IEND", Buffer.alloc(0))]);
})();
const SVG_PLAN = "data:image/svg+xml," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><circle cx="12" cy="12" r="10" fill="#0a0"/></svg>');

const W = 2000, H = 1200;
// Icône propre aux plans C et D : servie dans le dossier du plan seulement (absente de la racine de l'app).
const ICONE_PROPRE = "fictif-propre.png";
// POI : nom = clé du contrôle. Tags du catalogue (info, danger, portail), sans tag, tag personnalisé.
const POI = [
  { nom: "P-info", tags: ["info"], x: 400, y: 300 },
  { nom: "P-danger", tags: ["danger"], x: 1000, y: 300 },
  { nom: "P-portail", tags: ["portail"], x: 1600, y: 300 },
  { nom: "P-sans-tag", tags: [], x: 700, y: 900 },
  { nom: "P-perso", tags: ["cust-fictif-sans-icone"], x: 1300, y: 900 }
];
const PLANS = {
  "fictif-icones-a": {
    nom: "Plan fictif sans table d'icônes", lat: 0.004, lng: 0.001,
    icons: null,
    attendu: { "P-info": "cat:info", "P-danger": "cat:danger", "P-portail": "cat:portail",
               "P-sans-tag": "defaut", "P-perso": "defaut" }
  },
  "fictif-icones-b": {
    nom: "Plan fictif aux icônes partielles", lat: 0.004, lng: 0.011,
    icons: { info: SVG_PLAN, danger: "Icône SVG intégrée à l'application" },
    attendu: { "P-info": "plan", "P-danger": "cat:danger", "P-portail": "cat:portail",
               "P-sans-tag": "defaut", "P-perso": "defaut" }
  },
  "fictif-icones-c": {
    nom: "Plan fictif à l'icône rangée dans son dossier", lat: 0.004, lng: 0.021,
    icons: { info: "icon/" + ICONE_PROPRE, danger: "icon/danger.png" },
    attendu: { "P-info": "url:data/fictif-icones-c/icon/" + ICONE_PROPRE, "P-danger": "url:icon/danger.png",
               "P-portail": "cat:portail", "P-sans-tag": "defaut", "P-perso": "defaut" }
  },
  "fictif-icones-d": {
    nom: "Plan fictif à l'icône déclarée embarquée", lat: 0.004, lng: 0.031,
    icons: { info: "icon/" + ICONE_PROPRE }, iconsEmbarquees: ["icon/" + ICONE_PROPRE],
    attendu: { "P-info": "url:data/fictif-icones-d/icon/" + ICONE_PROPRE, "P-danger": "cat:danger",
               "P-portail": "cat:portail", "P-sans-tag": "defaut", "P-perso": "defaut" }
  }
};
const DEG_PAR_PX = 2e-6;

const problemes = [];
let moteurCourant = "";
function pb(m) { problemes.push("[" + moteurCourant + "] " + m); console.log("  ❌ " + m); }
function ok(m) { console.log("  ✅ " + m); }

function configDe(id) {
  const p = PLANS[id];
  const cfg = {
    plan: { name: p.nom, version: "V1", imageWidth: W, imageHeight: H, baseImage: "data/base.png" },
    dataLayers: [{ id: "poi", label: "Points fictifs", file: "data/poi.json", visible: true }],
    tracking: { startX: W / 2, startY: H / 2, scale: 5 }
  };
  if (p.icons) cfg.icons = p.icons;
  if (p.iconsEmbarquees) cfg.iconsEmbarquees = p.iconsEmbarquees;
  return cfg;
}

async function routes(ctx) {
  await ctx.route("**/*", function (route) {
    const url = new URL(route.request().url());
    // aucun appel sortant : fonds de carte servis en image unie
    if (url.hostname !== "127.0.0.1") {
      return route.fulfill({ status: 200, contentType: "image/png", body: PNG_1PX });
    }
    const p = url.pathname;
    if (p === "/data/index.json") {
      const plans = Object.keys(PLANS).map(function (id) { return { id: id, path: "data/" + id, name: PLANS[id].nom }; });
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ plans: plans }) });
    }
    const m = p.match(/^\/data\/(fictif-icones-[a-d])\/(.+)$/);
    if (m) {
      if (m[2] === "plan-config.json") {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(configDe(m[1])) });
      }
      if (m[2] === "data/poi.json") {
        const data = POI.map(function (q, i) {
          return { id: "pt_" + i, uid: "pt_" + m[1] + "_" + i, nom: q.nom, x: q.x, y: q.y, level: 0, tags: q.tags,
                   description: "" };
        });
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: data }) });
      }
      // dossier icon/ du plan : seule l'icône propre y est ; une autre (danger.png) y est absente
      if (m[2].indexOf("icon/") === 0 && m[2] !== "icon/" + ICONE_PROPRE) {
        return route.fulfill({ status: 404, contentType: "text/plain", body: "absent" });
      }
      return route.fulfill({ status: 200, contentType: "image/png", body: PNG_1PX });
    }
    if (p === "/icon/" + ICONE_PROPRE) return route.fulfill({ status: 404, contentType: "text/plain", body: "absent" });
    return route.continue();
  });
}

// Dans la page : chaque POI du pane du plan → { nom, rond, url, chargee }.
function releve(pane) {
  const m = window.__ktaOsmAccueil;
  const out = [];
  if (!m) return out;
  m.eachLayer(function (l) {
    const popup = l.getPopup && l.getPopup();
    if (!popup) return;
    const html = String(popup.getContent() || "");
    const nom = (html.match(/<b>([^<]*)<\/b>/) || [])[1];
    if (!nom || nom.indexOf("P-") !== 0) return;
    if ((l.options.pane || "") !== pane && !(l.options.renderer && l.options.renderer.options.pane === pane)) return;
    if (!(l instanceof L.Marker)) { out.push({ nom: nom, rond: true }); return; }
    const ic = l.options.icon || {};
    const el = l.getElement && l.getElement();
    const img = el ? (el.tagName === "IMG" ? el : el.querySelector("img")) : null;
    out.push({ nom: nom, rond: false, url: ic._kta_iconUrl || (ic.options && ic.options.iconUrl) || null,
               chargee: !!(img && img.complete && img.naturalWidth > 0) });
  });
  return out;
}

async function suite(nav) {
  const ctx = await nav.newContext({ viewport: { width: 1024, height: 768 }, serviceWorkers: "block" });
  await routes(ctx);
  const page = await ctx.newPage();
  const erreurs = [];
  page.on("pageerror", function (e) { erreurs.push(String(e)); });
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* stockage refusé */ } }
    const iv = setInterval(function () {
      if (!window.L || !L.Map) return;
      clearInterval(iv);
      L.Map.addInitHook(function () {
        if (this.getContainer().id === "ktaOsmHomeMap") window.__ktaOsmAccueil = this;
      });
    }, 5);
  }, LS_PREGATES);

  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  // 🩸 Le splash couvre l'accueil quelques secondes : capturé avant, le widget est caché dessous.
  await page.waitForSelector("#splashOverlay", { state: "detached", timeout: 25000 }).catch(function () {});
  await attendre(page, new Function("return !!window.PlanRegistry && (window.PlanRegistry.getAll() || []).length >= " +
    Object.keys(PLANS).length), 30000);
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
  const catalogue = await page.evaluate(function (a) {
    // le registre préfixe l'identifiant d'un plan serveur (server_<id>)
    const ids = {};
    (window.PlanRegistry.getAll() || []).forEach(function (r) {
      Object.keys(a.plans).forEach(function (id) { if (r.id === id || r.id === "server_" + id) ids[id] = r.id; });
    });
    Object.keys(a.plans).forEach(function (id) {
      const p = a.plans[id];
      if (!ids[id]) return;
      window.KmzExport.setCalibration(ids[id], {
        pointA: { x: 0, y: 0, lat: p.lat, lng: p.lng },
        pointB: { x: 1000, y: 1000, lat: p.lat - 1000 * a.deg, lng: p.lng + 1000 * a.deg }
      });
    });
    window.OsmHomePreview.refresh();
    return { cat: window._ktaBuiltinIconUrls || {}, defaut: window._ktaIconeDefaut || "icon/default.png", ids: ids };
  }, { plans: PLANS, deg: DEG_PAR_PX });

  for (const id of Object.keys(PLANS)) {
    const plan = PLANS[id];
    console.log("— " + plan.nom + " —");
    const rid = catalogue.ids[id];
    if (!rid) { pb(plan.nom + " : absent du registre des plans"); continue; }
    const pane = "ktaOsmPlan_" + rid.replace(/[^a-zA-Z0-9_-]/g, "_");
    await page.evaluate(function (pid) { window.OsmHomePreview.selectPlan(pid); }, rid);
    try {
      await attendre(page, new Function("return (" + releve.toString() + ")(" + JSON.stringify(pane) +
        ").length >= " + POI.length), 30000);
    } catch (e) { /* relevé partiel : dit plus bas */ }
    // centrer le widget sur ce plan, images chargées
    await page.evaluate(function (a) {
      const m = window.__ktaOsmAccueil;
      if (m) m.setView([a.lat - 600 * a.deg, a.lng + 1000 * a.deg], 17, { animate: false });
    }, { lat: plan.lat, lng: plan.lng, deg: DEG_PAR_PX });
    await page.waitForTimeout(1500);
    const vus = await page.evaluate(releve, pane);
    if (!vus.length) {
      console.log("  •  diagnostic : " + JSON.stringify(await page.evaluate(function () {
        const m = window.__ktaOsmAccueil;
        let n = 0;
        if (m) m.eachLayer(function () { n++; });
        return { carte: !!m, conteneur: !!document.getElementById("ktaOsmHomeMap"), calques: n,
                 plans: (window.PlanRegistry.getAll() || []).map(function (p) { return p.id; }) };
      })));
    }
    const parNom = {};
    vus.forEach(function (v) { parNom[v.nom] = v; });
    for (const q of POI) {
      const v = parNom[q.nom];
      const att = plan.attendu[q.nom];
      if (!v) { pb(q.nom + " : aucun marqueur sur la carte de l'accueil"); continue; }
      if (v.rond) { pb(q.nom + " : rond au lieu d'une icône (attendu " + att + ")"); continue; }
      let urlAttendue;
      if (att === "plan") urlAttendue = plan.icons.info;
      else if (att.indexOf("url:") === 0) urlAttendue = att.slice(4);
      else if (att === "defaut") urlAttendue = catalogue.defaut;
      else urlAttendue = catalogue.cat[att.slice(4)];
      const lib = att === "plan" ? "icône déclarée par le plan" : att === "defaut" ? "icône par défaut" :
        att.indexOf("url:") === 0 ? "icône " + urlAttendue :
        "icône du catalogue " + path.basename(String(urlAttendue));
      if (v.url !== urlAttendue) pb(q.nom + " : " + String(v.url).slice(0, 60) + " au lieu de l'" + lib);
      else if (!v.chargee) pb(q.nom + " : " + lib + " non chargée");
      else ok(q.nom + " : " + lib);
    }
    if (SHOTS) {
      const el = await page.$("#ktaOsmHomeMap");
      if (el) await el.screenshot({ path: path.join(SHOTS, moteurCourant + "-" + id + "-1024.png") });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(800);
      await page.evaluate(function (a) {
        const m = window.__ktaOsmAccueil;
        if (m) { m.invalidateSize(); m.setView([a.lat - 600 * a.deg, a.lng + 1000 * a.deg], 16, { animate: false }); }
      }, { lat: plan.lat, lng: plan.lng, deg: DEG_PAR_PX });
      await page.waitForTimeout(1200);
      const el2 = await page.$("#ktaOsmHomeMap");
      if (el2) {
        await el2.scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(SHOTS, moteurCourant + "-" + id + "-390.png") });
      }
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.waitForTimeout(800);
      await page.evaluate(function () { const m = window.__ktaOsmAccueil; if (m) m.invalidateSize(); });
    }
  }
  if (erreurs.length) pb("erreurs de page : " + erreurs.slice(0, 3).join(" | "));
  else ok("aucune erreur de page");
  await ctx.close();
}

(async function main() {
  try {
    for (const nom of moteurs()) {
      moteurCourant = nom;
      console.log("\n══ Moteur : " + nom + " ══");
      const nav = await lancerMoteur(nom);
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
  console.log("🎉 CHECKUP VERT — accueil : icônes des POI d'un plan serveur, avec ou sans table `icons`, " +
    "icône du dossier du plan comprise.");
  process.exit(0);
})();
