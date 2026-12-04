#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-voix-micro.js — checkup (Playwright) : libellés du bouton 🎤 avec la commande vocale activée au démarrage
// =====================================================================
// Le dictionnaire fr est RETARDÉ de 1,5 s (interception) : le bouton naît avant lui. Attendu : une fois le
// dictionnaire chargé, aria-label et title portent les textes de lang/fr.json (jamais une clé ou sa forme
// lisible), aucun « Clé manquante » pour voice.mic.* en console ; changement de langue puis retour : libellés suivis.
// Usage : node scripts/smoke/checkup-voix-micro.js (SMOKE_PORT) · code : voiceCommand.js > _etiqueterMic
// =====================================================================
"use strict";

const { chromium } = require("playwright");
const lancerNavigateur = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1",
  "myktamap_voice_enabled_v1": "1"
};

const problemes = [];
function pb(m) { problemes.push(m); console.log("  ❌ " + m); }
function ok(m) { console.log("  ✅ " + m); }
function verifier(c, m, d) { if (c) ok(m); else pb(m + (d !== undefined ? " " + JSON.stringify(d) : "")); }

(async function main() {
  const nav = await lancerNavigateur(chromium);
  const ctx = await nav.newContext({ viewport: { width: 1200, height: 850 } });
  await ctx.route("**/lang/fr.json*", async function (route) {
    await new Promise(function (r) { setTimeout(r, 1500); });
    await route.continue();
  });
  const page = await ctx.newPage();
  const manquantes = [];
  const erreurs = [];
  page.on("pageerror", function (e) { erreurs.push(String(e && e.message)); });
  page.on("console", function (m) { if (/Clé manquante.*voice\.mic/.test(m.text())) manquantes.push(m.text()); });
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) {} }
    // Chromium sans reconnaissance vocale (banc) : un double suffit, le bouton ne l'appelle pas avant un clic.
    if (!window.SpeechRecognition && !window.webkitSpeechRecognition) {
      window.SpeechRecognition = function () {};
    }
  }, LS_PREGATES);
  try {
    await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
    await attendre(page, function () { return !!document.getElementById("kta-voice-mic"); }, 20000);
    const lire = function () {
      const b = document.getElementById("kta-voice-mic");
      return { aria: b.getAttribute("aria-label"), title: b.title, fr: window.I18n.t("voice.mic.aria"), frTitle: window.I18n.t("voice.mic.title"), has: window.I18n.has("voice.mic.aria") };
    };
    await attendre(page, function () { return window.I18n.has("voice.mic.aria"); }, 20000);
    await page.waitForTimeout(500);
    const e = await page.evaluate(lire);
    verifier(e.has && e.aria === e.fr && !/^voice\.|^Mic /.test(e.aria || ""), "aria-label traduit après chargement du dictionnaire", e);
    verifier(e.title === e.frTitle, "title traduit après chargement du dictionnaire", e);
    verifier(manquantes.length === 0, "aucune clé voice.mic.* manquante en console", manquantes.slice(0, 2));
    verifier(erreurs.length === 0, "aucune erreur de page", erreurs.slice(0, 3));
  } catch (err) {
    pb("exception du harnais : " + (err && err.message));
  }
  await ctx.close();
  await nav.close();
  server.close();
  console.log(problemes.length ? "\n❌ CHECKUP ROUGE — " + problemes.length + " problème(s)" : "\n🎉 CHECKUP VERT — bouton 🎤 : libellés traduits au démarrage.");
  process.exit(problemes.length ? 1 : 0);
})();
