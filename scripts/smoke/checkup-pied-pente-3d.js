#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-pied-pente-3d.js — checkup (WebKit) : au pied d'une pente de masse au sol, les deux sols ne se mélangent pas
// =====================================================================
// Relevé fictif SEULEMENT, masse FICTIVE dont le contour déborde du bas de la rampe (hauteur nulle : confondue avec le
// sol). Dessus de la masse peint en rouge, sol du niveau en bleu (mêmes recul et gabarit que les vrais matériaux) ;
// une colonne de l'image qui passe plus de 3 fois de l'un à l'autre est un mélange (textures qui clignotent). Sol
// relevé et sol abaissé, à hauteur d'yeux et vu d'en haut, plusieurs places à 1,3 cm d'écart.
// 🩸 WebKit seulement : le rendu logiciel de Chromium sans carte graphique découpe mal le grand sol.
// KTA_REF=<commit> : sert vue3d.js et vue3dNiveaux.js de ce commit (preuve que le test voit le défaut).
// Usage : node scripts/smoke/checkup-pied-pente-3d.js (SMOKE_PORT) · code : vue3d.js > _maillageMasse,
// vue3dNiveaux.js > _matsPente · doc : vue3d.md (masse au sol)
// =====================================================================
"use strict";

const { execFileSync } = require("child_process");
const { lancerMoteur } = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const LS = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1",
  "myktamap_v3d_qualite_v1": "moyen"
};
// [comblé (négatif : sol abaissé), distance au pied (m), vue d'en haut]
const CAS = [[0.5, 5, false], [0.5, 14, false], [-0.4, 5, false], [0.5, 5, true], [-0.4, 5, true]];

let ko = 0;
function verifier(c, m, d) { if (!c) ko++; console.log((c ? "  ✅ " : "  ❌ ") + m + (c || d === undefined ? "" : " " + JSON.stringify(d))); }

// Scène du cas, sols peints. → true
function preparer(page, cas) {
  return page.evaluate(async function (a) {
    const C = window.APP_CONFIG, sc = C.scale, pl = window.PLAN_CONFIG.plan, K = window.KtaVue3D;
    const P = function (x, z) { return { x: pl.imageWidth / 2 + x * sc, y: pl.imageHeight / 2 + z * sc }; };
    const img = function () { return new Promise(function (r) { requestAnimationFrame(r); }); };
    if (K.etat().ouvert) await K.fermer();
    window.setZones([{ uid: "zn_pied", type: "masse-sol", level: 0, comble: a[0],
      points: [P(-2, -6), P(0, -2), P(0, 2), P(-2, 6), P(30, 6), P(30, -6)],
      rampes: [{ bord: 1, fin: P(Math.abs(a[0]) * 2.4 / Math.tan(12 * Math.PI / 180), 0) }] }]);
    window.setPlanRenduVue3D(null, "structures");
    window.KtaGalerie.invalider();
    await K.ouvrir({ depart: Object.assign(P(-a[1], 0), { cap: 90, niveau: 0 }), commandes: "pave" });
    if (a[2]) K.basculerVue();
    for (let i = 0; i < 3000 && K.etat().portee.tuiles.manquantes; i++) await img();
    for (let i = 0; i < 10; i++) await img();
    let ctx = null;
    const retirer = K.greffer({ nom: "checkup-pied", scene: function (c) { ctx = c; } });
    let scene = ctx.groupe;
    while (scene.parent) scene = scene.parent;
    const T = ctx.THREE;
    retirer();
    const peint = function (couleur, o) {
      return new T.MeshBasicMaterial({ color: couleur, fog: false, toneMapped: false, side: T.DoubleSide,
        polygonOffset: o.polygonOffset, polygonOffsetFactor: o.polygonOffsetFactor,
        polygonOffsetUnits: o.polygonOffsetUnits, stencilWrite: o.stencilWrite, stencilRef: o.stencilRef,
        stencilFuncMask: o.stencilFuncMask, stencilFunc: o.stencilFunc });
    };
    const vus = { masse: 0, sol: 0 };
    scene.traverse(function (o) {
      if (!o.isMesh || !o.material) return;
      const m = o.material, sol = o.renderOrder === -0.6 && m.polygonOffset && !m.transparent;
      // Dessus d'un remblai (lot « remblais » sans couleurs de sommet) ou fond d'un creux (sol sans gabarit).
      if ((o.userData.famille === "remblais" && !m.vertexColors) || (sol && !m.stencilWrite)) {
        o.material = peint(0xff0000, m); vus.masse++;
      } else if (sol) { o.material = peint(0x0000ff, m); vus.sol++; }
      else if (o.userData.famille === "ombreEnrichie") o.visible = false;
    });
    return vus;
  }, cas);
}

// Colonnes de l'image où rouge et bleu alternent plus de 3 fois, et pixels des deux sols.
function melange(page, b64) {
  return page.evaluate(async function (b) {
    const im = await createImageBitmap(new Blob([Uint8Array.from(atob(b), function (c) { return c.charCodeAt(0); })],
      { type: "image/png" }));
    const cv = document.createElement("canvas");
    cv.width = im.width; cv.height = im.height;
    const x = cv.getContext("2d");
    x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, cv.width, cv.height).data, r = { melanges: 0, rouge: 0, bleu: 0 };
    for (let c = 100; c < cv.width - 60; c++) {
      let avant = 0, n = 0;
      for (let y = 80; y < cv.height - 130; y++) {
        const i = (y * cv.width + c) * 4;
        const q = d[i] > 200 && d[i + 2] < 60 ? 1 : d[i + 2] > 200 && d[i] < 60 ? 2 : 0;
        if (!q) continue;
        if (q === 1) r.rouge++; else r.bleu++;
        if (avant && q !== avant) n++;
        avant = q;
      }
      if (n > 3) r.melanges++;
    }
    return r;
  }, b64);
}

(async function main() {
  const nav = await lancerMoteur("webkit");
  if (!nav) { console.log("❌ WebKit absent : checkup impossible"); process.exit(1); }
  try {
    const page = await nav.newPage({ viewport: { width: 1000, height: 700 }, serviceWorkers: "block" });
    const erreurs = [];
    page.on("pageerror", function (e) { erreurs.push(String(e && e.message)); });
    await page.addInitScript(function (l) { for (const k in l) localStorage.setItem(k, l[k]); }, LS);
    if (process.env.KTA_REF) {
      const servis = {};
      process.on("exit", function () { console.log("  ℹ️ servis depuis " + process.env.KTA_REF + " : " + JSON.stringify(servis)); });
      for (const f of ["vue3d.js", "vue3dNiveaux.js"]) {
        const src = execFileSync("git", ["show", process.env.KTA_REF + ":js/" + f], { maxBuffer: 1e8 });
        servis[f] = 0;
        await page.route("**/js/" + f + "*", function (r) { servis[f]++; return r.fulfill({ contentType: "text/javascript", body: src }); });
      }
    }
    await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
    await attendre(page, function () {
      return !!window.PlanRegistry && typeof window.chargerPlanDuRegistre === "function" &&
        window.PlanRegistry.getAll().length > 0;
    }, 20000);
    await page.waitForTimeout(1200);
    const fictif = await page.evaluate(function () {
      const b = document.getElementById("kta-alert-ok"); if (b) b.click();
      const p = window.PlanRegistry.getAll().find(function (x) { return /fictif/i.test(x.name || ""); });
      if (!p) return false;
      window.__pret = false;
      Promise.resolve(window.chargerPlanDuRegistre(p.id)).then(function () { window.__pret = true; });
      return true;
    });
    if (!fictif) throw new Error("relevé fictif absent de l'index : checkup refusé sur un autre plan");
    await attendre(page, function () { return window.__pret && !!window.map && !!window.PLAN_CONFIG; }, 40000);
    await page.waitForTimeout(1000);
    await page.evaluate(function () {
      const m = document.getElementById("kta-session-modal");
      if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
      if (window.APP_CONFIG.multiLevel === true) window.ktaSetActiveLevel(0);
      if (window.getTrackingActif()) window.stopTracking();
      window.getPlanEditionVue3D = function () { return null; };
      window.getAllEmbeddedRoads = window.getAllEmbeddedZones = window.getAllEmbeddedPoints = function () { return []; };
      window.getAllEmbeddedStructures = window.getAllEmbeddedPoints;
      window.setEditorPoints([]); window.setRoads([]); window.setStructures([]);
      window.setVue3DLignesSol(false);
      return window.ktaChargerVue3D();
    });
    for (const cas of CAS) {
      const vus = await preparer(page, cas);
      const r = { melanges: 0, rouge: 0, bleu: 0 };
      for (let k = 0; k < 4; k++) {
        await page.evaluate(async function () {
          window.KtaVue3D.avancer(0.013);
          for (let i = 0; i < 2; i++) await new Promise(function (ok) { requestAnimationFrame(ok); });
        });
        const q = await melange(page, (await page.screenshot()).toString("base64"));
        r.melanges = Math.max(r.melanges, q.melanges); r.rouge = q.rouge; r.bleu = q.bleu;
      }
      verifier(vus.masse > 0 && vus.sol > 0 && r.rouge > 2000 && r.bleu > 2000 && r.melanges === 0,
        (cas[0] > 0 ? "sol relevé" : "sol abaissé") + ", pied à " + cas[1] + " m, " +
        (cas[2] ? "vu d'en haut" : "à hauteur d'yeux") + " : aucun mélange des deux sols", [vus, r]);
    }
    verifier(erreurs.length === 0, "aucune erreur de page", erreurs.slice(0, 4));
  } catch (err) {
    verifier(false, "exception : " + (err && err.message));
  } finally {
    await nav.close();
    server.close();
  }
  console.log(ko ? "\n❌ " + ko + " problème(s)" : "\n✅ Pied des pentes en 3D : tout est vert");
  process.exit(ko ? 1 : 0);
})();
