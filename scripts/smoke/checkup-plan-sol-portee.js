#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-plan-sol-portee.js — checkup (Playwright) : plan au sol de la vue 3D net de près, vu jusqu'à l'horizon
// =====================================================================
// Vue d'édition, plan au sol allumé, zoomé de près : case 🛡️ « Limiter la portée » cochée, puis décochée (« Tout le
// plan ») au MÊME recul. La texture PROCHE doit couvrir la même emprise (px de texture par mètre identiques) et, sur
// un plan tuilé V2, être peinte au même niveau de tuiles : elle suit le cadrage, jamais la portée. La texture
// LOINTAINE couvre le rayon vu case cochée ; décochée, tout le plan (posée une fois pour toutes) ou 1 200 m autour de
// la place sur un plan plus grand. Pixels des deux textures bornés (pointeur fin : 2 048 et 1 024 px de côté).
// Sur le relevé fictif, puis sur des plans V2 FICTIFS fabriqués par le test (planV2Fictif.js, 16 384 × 10 240 px,
// rien sur disque) : à 5 px/m (~3,8 km de diagonale) et à 40 px/m (plan dense).
// Vue rasante (plan V2 à 5 px/m, sans structure : l'horizon est dégagé), pixels d'une capture avec puis sans le plan
// au sol : de 8 à 40 px sous l'horizon (de ~600 à ~70 m de la caméra), chaque ligne montre le plan.
// Plan dense zoomé au plus près : texture proche à 40 px/m au moins.
// 🩸 Falsifié : avec l'emprise de la proche tirée de la portée (vue3dDeplacement.js > _rayonVue), 20 → 0,8 px/m sur le relevé
// fictif, niveau de tuiles plus grossier sur le plan V2 ; avec une seule texture tenue au cadrage, sol nu au-delà de
// ~70 m en vue rasante et 20 px/m au plus près sur le plan dense.
// Usage : node scripts/smoke/checkup-plan-sol-portee.js (SMOKE_PORT pour une autre copie ; KTA_CAPTURES=<dossier>
// hors dépôt pour les captures cochée / décochée)
// Doc : vue3dOutils.js > PLAN_SOL, _cotePlanProche, _empriseLoin (⚠️ contrat)
// =====================================================================
"use strict";

const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const lancerNavigateur = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const { servirPlanV2Fictif } = require("./planV2Fictif.js");
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const CAPTURES = process.env.KTA_CAPTURES || null;
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};

const problemes = [];
function pb(m) { problemes.push(m); console.log("  ❌ " + m); }
function ok(m) { console.log("  ✅ " + m); }
function inf(m) { console.log("  •  " + m); }
function verifier(c, m, d) { if (c) ok(m); else pb(m + (d !== undefined ? " " + JSON.stringify(d) : "")); }

// Plan au sol lu après sa (re)peinture : attend une texture faite à cette emprise.
async function lirePlanSol(page, nomCapture) {
  await attendre(page, function () {
    const d = window.KtaVue3D.etat().dessin || {}, s = d.planSol, l = d.planSolLoin;
    return !!(s && s.px && s.ok && l && l.ok);
  }, 30000);
  await page.waitForTimeout(1500);
  if (CAPTURES) await page.screenshot({ path: path.join(CAPTURES, nomCapture + ".png") });
  return page.evaluate(function () {
    const e = window.KtaVue3D.etat(), s = e.dessin.planSol, l = e.dessin.planSolLoin, C = window.APP_CONFIG;
    return { limitee: e.portee.limitee, distance: e.portee.distance, recul: +(+e.portee.recul).toFixed(1),
      rayonVue: e.portee.rayonVue, px: s.px, cote: s.cote, pxParM: +(s.px / s.cote).toFixed(2), v2: s.v2, z: s.z,
      loin: { px: l.px, cote: l.cote, fixe: l.fixe, z: l.z, faits: l.faits },
      octets: s.octets + l.octets, plan: Math.max(C.imageWidth, C.imageHeight) / C.scale, densite: C.scale };
  });
}

// Capture de la vue redessinée → { haut (px), pixels(x, y) → [r, v, b] } lus dans la page.
async function capturer(page) {
  await page.evaluate(async function () {
    for (let i = 0; i < 30; i++) {
      window.KtaVue3D.incliner(0);
      await new Promise(function (ok) { requestAnimationFrame(ok); });
    }
  });
  await page.waitForTimeout(300);
  return (await page.screenshot({ type: "png" })).toString("base64");
}

// Vue rasante : lignes de 8 à 40 px sous l'horizon, à 30 % de la largeur (ni boutons ni colonne d'outils), où la
// capture avec le plan au sol diffère de la capture sans lui → { horizon, lignes, couvertes, lus }.
// 🩸 Seuil de 15 (somme des écarts des trois canaux) : la tuile fictive du niveau −2, assombrie par l'éclairage, est
// à 25 environ du brun du sol nu ; sans plan à cet endroit, les deux captures sont identiques (écart 0).
async function bandeLointaine(page, avec, sans) {
  return page.evaluate(function (a) {
    const lire = function (b) {
      return new Promise(function (ok) {
        const img = new Image();
        img.onload = function () {
          const c = document.createElement("canvas");
          c.width = img.width; c.height = img.height;
          const g = c.getContext("2d");
          g.drawImage(img, 0, 0);
          ok({ w: img.width, h: img.height, d: g.getImageData(Math.round(img.width * 0.3), 0, 1, img.height).data });
        };
        img.src = "data:image/png;base64," + b;
      });
    };
    return Promise.all([lire(a.avec), lire(a.sans)]).then(function (q) {
      const A = q[0], S = q[1];
      let horizon = -1;
      for (let y = 0; y < S.h && horizon < 0; y++) { if (S.d[y * 4] + S.d[y * 4 + 1] + S.d[y * 4 + 2] > 24) horizon = y; }
      let lignes = 0, couvertes = 0;
      for (let y = horizon + 8; y <= horizon + 40; y++) {
        const i = y * 4;
        lignes++;
        if (Math.abs(A.d[i] - S.d[i]) + Math.abs(A.d[i + 1] - S.d[i + 1]) + Math.abs(A.d[i + 2] - S.d[i + 2]) > 15) {
          couvertes++;
        }
      }
      const lus = [8, 16, 24, 32, 40].map(function (k) {
        const i = (horizon + k) * 4;
        return { sous: k, avec: [A.d[i], A.d[i + 1], A.d[i + 2]], sans: [S.d[i], S.d[i + 1], S.d[i + 2]] };
      });
      return { horizon: horizon, lignes: lignes, couvertes: couvertes, lus: lus };
    });
  }, { avec: avec, sans: sans });
}

async function scenario(page, nom, depart, opts) {
  const o = opts || {};
  console.log("— " + nom + " —");
  await page.evaluate(async function (d) {
    if (!window.KtaVue3D) await window.ktaChargerVue3D();
    const K = window.KtaVue3D;
    K.gesteAnime(false);
    window.setVue3DLimiterPortee(true); window.setVue3DPorteeTout(false); window.setVue3DPortee(30);
    await K.ouvrir({ depart: d, commandes: "pave" });
    if (K.etat().vue !== "plongee") K.basculerVue();
    for (let i = 0; i < 4; i++) K.zoomer(0.7);
    const b = document.querySelector('[data-v3d="planSol"]');
    if (b && b.getAttribute("aria-pressed") !== "true") b.click();
  }, depart);
  const avant = await lirePlanSol(page, nom + "-1-cochee");
  inf("cochée : " + JSON.stringify(avant));
  await page.evaluate(async function () {
    const K = window.KtaVue3D;
    await K.limiterPortee(false, { confirme: true });
    K.reglerPortee("tout");
  });
  await attendre(page, function () {
    const e = window.KtaVue3D.etat();
    return e.portee.limitee === false && !(e.portee.tuiles.manquantes);
  }, 60000);
  const apres = await lirePlanSol(page, nom + "-2-decochee");
  inf("décochée : " + JSON.stringify(apres));
  verifier(apres.limitee === false && apres.distance > avant.distance,
    nom + " : case décochée, portée « Tout le plan » (" + avant.distance + " → " + apres.distance + " m)");
  verifier(apres.recul === avant.recul, nom + " : même recul (" + avant.recul + " m)");
  verifier(apres.cote === avant.cote && apres.pxParM === avant.pxParM,
    nom + " : plan au sol aussi net cochée et décochée (" + avant.pxParM + " px/m)", { avant: avant, apres: apres });
  verifier(avant.pxParM >= 10, nom + " : plan au sol lisible de près (≥ 10 px/m)", avant.pxParM);
  if (o.dense) {
    verifier(avant.pxParM >= o.dense, nom + " : plan dense (" + avant.densite + " px/m) net de près (≥ " + o.dense +
      " px/m, " + avant.pxParM + " lus)", avant);
  }
  if (avant.v2 || apres.v2) {
    verifier(apres.v2 && apres.z === avant.z && Number.isInteger(avant.z),
      nom + " : même niveau de tuiles V2 (z = " + avant.z + ")", { avant: avant.z, apres: apres.z });
  }
  // Texture lointaine : le rayon vu case cochée ; décochée, tout le plan (fixe) ou 1 200 m autour de la place.
  const coteTout = apres.plan <= 1200 ? apres.plan : 1200;
  verifier(avant.loin.cote >= 2 * avant.rayonVue && avant.loin.fixe === false,
    nom + " : case cochée, texture lointaine sur le rayon vu (" + avant.loin.cote + " m de côté)", avant);
  verifier(Math.abs(apres.loin.cote - coteTout) < 0.5 && apres.loin.fixe === (apres.plan <= 1200),
    nom + " : case décochée, texture lointaine sur " + (apres.plan <= 1200 ? "tout le plan" : "1 200 m") + " (" +
    apres.loin.cote + " m de côté)", apres);
  verifier(avant.px <= 2048 && apres.px <= 2048 && avant.loin.px <= 1024 && apres.loin.px <= 1024,
    nom + " : pixels bornés (proche " + apres.px + " px, lointaine " + apres.loin.px + " px, " +
    (apres.octets / 1048576).toFixed(1) + " Mo)", { avant: avant, apres: apres });
  // Déplacement de 30 m, case décochée : la proche suit, la lointaine posée sur tout le plan n'est pas repeinte.
  if (apres.loin.fixe) {
    await page.evaluate(function () { window.KtaVue3D.panner(30, 0); });
    await page.waitForTimeout(1500);
    const suivi = await lirePlanSol(page, nom + "-3-deplace");
    verifier(suivi.loin.faits === apres.loin.faits && suivi.loin.fixe,
      nom + " : déplacé de 30 m, la texture lointaine n'est pas repeinte (" + suivi.loin.faits + " peinture(s))",
      { avant: apres.loin, apres: suivi.loin });
  }
  // Vue rasante, horizon dégagé : le plan se voit de ~70 à ~600 m (lignes de 8 à 40 px sous l'horizon).
  if (o.rasante) {
    await page.evaluate(function () { window.KtaVue3D.incliner(-90); });
    await page.waitForTimeout(800);
    const avec = await capturer(page);
    if (CAPTURES) await page.screenshot({ path: path.join(CAPTURES, nom + "-4-rasante.png") });
    await page.evaluate(function () { document.querySelector('[data-v3d="planSol"]').click(); });
    const sans = await capturer(page);
    const b = await bandeLointaine(page, avec, sans);
    verifier(b.horizon > 0 && b.lignes === 33 && b.couvertes === b.lignes,
      nom + " : vue rasante, plan au sol vu jusqu'à l'horizon (" + b.couvertes + " / " + b.lignes +
      " lignes de 8 à 40 px sous l'horizon)", b);
  }
  await page.evaluate(async function () {
    const K = window.KtaVue3D;
    await K.fermer();
    window.setVue3DLimiterPortee(true); window.setVue3DPorteeTout(false); window.setVue3DPortee(30);
  });
}

(async function main() {
  if (CAPTURES) fs.mkdirSync(CAPTURES, { recursive: true });
  const nav = await lancerNavigateur(chromium);
  const erreurs = [];
  try {
    const ctx = await nav.newContext({ viewport: { width: 1400, height: 850 }, serviceWorkers: "block" });
    // Une page par plan fictif : chacune sert le sien dans sa réponse de data/index.json.
    const nouvellePage = async function () {
      const page = await ctx.newPage();
      page.on("pageerror", function (e) { erreurs.push(String(e && e.message)); });
      await page.addInitScript(function (ls) {
        for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) {} }
      }, LS_PREGATES);
      return page;
    };
    const ouvrirPlan = async function (page, nom) {
      await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(2500);
      await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
      await page.getByText(nom, { exact: false }).first().click();
      await attendre(page, function () { return !!window.PLAN_CONFIG && !!window.map && !!window.APP_CONFIG.scale; }, 90000);
      await page.waitForTimeout(3000);
      await page.evaluate(function () {
        const m = document.getElementById("kta-session-modal");
        if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
      });
    };
    const page = await nouvellePage();
    const v2 = await servirPlanV2Fictif(page, { scale: 5, nom: "Plan V2 fictif (plan au sol)" });
    await ouvrirPlan(page, "Relevé fictif de test");
    await scenario(page, "relevé fictif", { x: 1606, y: 1450, cap: 188 });
    await ouvrirPlan(page, v2.nom);
    await scenario(page, "plan V2 fictif", { x: v2.config.plan.imageWidth / 2, y: v2.config.plan.imageHeight / 2, cap: 0 },
      { rasante: true });
    await page.close();
    const page2 = await nouvellePage();
    const dense = await servirPlanV2Fictif(page2, { scale: 40, nom: "Plan V2 fictif dense (plan au sol)",
      id: "checkup_v2_dense" });
    await ouvrirPlan(page2, dense.nom);
    await scenario(page2, "plan V2 dense", { x: dense.config.plan.imageWidth / 2,
      y: dense.config.plan.imageHeight / 2, cap: 0 }, { dense: 40 });
    verifier(erreurs.length === 0, "aucune erreur de page", erreurs.slice(0, 3));
  } catch (e) {
    pb("exception du harnais : " + (e && e.message));
  } finally {
    await nav.close();
    server.close();
  }
  console.log("");
  if (problemes.length) {
    console.log("❌ CHECKUP ROUGE — " + problemes.length + " problème(s)");
    process.exit(1);
  }
  console.log("🎉 CHECKUP VERT — plan au sol de la vue 3D net de près au même cadrage, case 🛡️ cochée ou décochée, " +
    "et vu jusqu'à l'horizon.");
  process.exit(0);
})();
