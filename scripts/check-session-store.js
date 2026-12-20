#!/usr/bin/env node
/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */
/* eslint-disable no-console */
// =====================================================================
// check-session-store.js — garde-fou BLOQUANT : les sessions passent TOUTES par KtaSessionStore
// =====================================================================
// Les sessions auto-sauvegardées vivent en IndexedDB (js/sessionStore.js), lues depuis la mémoire.
// 🩸 Relire `localStorage["myktamap_session_v1_<planId>"]` rend une ANCIENNE copie (gardée 7 jours après la
// migration) ou rien ; y écrire est ignoré, ou recopié par-dessus la session à jour au démarrage suivant
// (la plus récente gagne). Vérifie aussi le câblage : chargement avant les modules de l'accueil, précache
// hors ligne, init attendue au démarrage, et le compte unique du localStorage (ktaCompteLocalStorage).
// =====================================================================
"use strict";
const fs = require("fs");
const path = require("path");

let ko = 0;
const t = (n, c, d) => { console.log((c ? "✅" : "❌") + " [check-session-store] " + n + (c || !d ? "" : " — " + d)); if (!c) ko++; };
// 🩸 CRLF normalisé : sinon les commentaires ne sont pas retirés et passent pour du code
const lire = (f) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");

// Seuls à nommer la clé : le module (migration, repli), SessionPersist (repli sans module), utils.js (mesure)
const PERMIS = new Set(["sessionStore.js", "sessionPersist.js", "utils.js"]);
const fautifs = [];
// Add-ons (addons/<nom>/**) : mêmes règles que js/ (docs/architecture/addons.md).
const jsAddons = (d = "addons") => (!fs.existsSync(d) ? [] : fs.readdirSync(d, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? jsAddons(d + "/" + e.name) : e.name.endsWith(".js") ? [d + "/" + e.name] : [])));
fs.readdirSync("js").filter((f) => f.endsWith(".js") && !PERMIS.has(f)).map((f) => "js/" + f).concat(jsAddons())
  .forEach((f) => {
    lire(f).split("\n").forEach((l, i) => {
      const code = l.replace(/^\s*\/\/.*$/, "").replace(/^\s*\*.*$/, "");
      if (/myktamap_session_v1_/.test(code)) fautifs.push(f + ":" + (i + 1));
    });
  });
t("aucun module ne lit ni n'écrit myktamap_session_v1_<planId> en direct (window.KtaSessionStore)",
  fautifs.length === 0, fautifs.join(", "));

const html = lire("index.html");
const iStore = html.indexOf('src="js/sessionStore.js"');
const iHome = html.indexOf('src="js/homeProfile.js"');
t("index.html charge js/sessionStore.js, sans defer, avant les modules de l'accueil",
  iStore > 0 && iHome > iStore && !/src="js\/sessionStore\.js"[^>]*defer/.test(html));
t("sw.js précache js/sessionStore.js (hors ligne)", /"\.\/js\/sessionStore\.js"/.test(lire("sw.js")));
t("main.js attend KtaSessionStore.init() au démarrage", /await window\.KtaSessionStore\.init\(\)/.test(lire("js/main.js")));
const sp = lire("js/sessionPersist.js");
t("SessionPersist passe par le module (ecrire / lire / retirer)",
  /_store\(\)\.ecrire\(|S\.ecrire\(/.test(sp) && /_store\(\)\.lire\(/.test(sp) && /_store\(\)\.retirer\(/.test(sp));
const st = lire("js/sessionStore.js");
t("la migration relit et compare la copie avant de la compter (copie vérifiée)", /relu !== brut/.test(st));
t("tampon de fermeture posé au pagehide", /addEventListener\("pagehide"/.test(st));

// 🩸 Une recopie après un démarrage en repli remettait la date de migration à zéro : sur un appareil souvent en
// repli, les anciennes copies ne partaient jamais. La date n'est posée qu'une fois (_marquerMigree).
t("anciennes copies gardées 7 jours, purge d'urgence dès 80 %",
  /GARDE_ANCIENNE_COPIE_MS = 7 \* 24 \* 3600 \* 1000;/.test(st) && /SEUIL_LS_URGENCE = 0\.8;/.test(st));
const poses = st.match(/_migrees\.set\(id, Date\.now\(\)\)/g) || [];
t("la date de migration n'est posée qu'à la première copie vérifiée (_marquerMigree)",
  poses.length === 1 && /if \(!_migrees\.has\(id\)\) _migrees\.set\(id, Date\.now\(\)\)/.test(st), poses.length + " pose(s)");
// Refus faute de place des préférences (config.js) et d'une session en repli : même événement que ktaStockageLocal.
t("config.js > ktaStockagePlein et l'écriture en repli émettent mktm:stockage-plein",
  /dispatchEvent\(new CustomEvent\("mktm:stockage-plein"/.test(lire("js/config.js")) &&
  /_signalerPlein\(PREFIXE_LS \+ planId\)/.test(st));

// 🩸 Un compte du localStorage à part (« 1 caractère = 1 » sur 5 000 000) sous-estimait Safari jusqu'à 2× : la
// jauge, la mesure des sessions et la purge d'urgence passent toutes par sessionStore.js > ktaCompteLocalStorage.
t("sessionStore.js définit window.ktaCompteLocalStorage (compte de WebKit, limite 5 Mio)",
  /window\.ktaCompteLocalStorage\s*=/.test(st) && /5 \* 1024 \* 1024/.test(st));
t("utils.js (mesure des sessions) et memInspector.js (jauge) comptent par ktaCompteLocalStorage",
  /ktaCompteLocalStorage/.test(lire("js/utils.js")) && /ktaCompteLocalStorage/.test(lire("js/memInspector.js")));
const copies = fs.readdirSync("js").filter((f) => f.endsWith(".js") && f !== "sessionStore.js").map((f) => "js/" + f)
  .concat(jsAddons()).filter((f) => /u00ff\]|\b5000000\b|\b5242880\b/i.test(lire(f)));
t("aucune autre copie de la règle de compte (plage Latin-1, limite en dur)", copies.length === 0, copies.join(", "));

if (ko) { console.log("❌ [check-session-store] " + ko + " échec(s)"); process.exit(1); }
console.log("✅ [check-session-store] sessions : un seul chemin d'accès");
