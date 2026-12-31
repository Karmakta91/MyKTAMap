#!/usr/bin/env node
/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */
/* eslint-disable no-console */
// check-sous-sol.js — garde-fou BLOQUANT de l'outil Sous-sol (js/sousSolDonnees.js, moteur ; js/sousSolFiches.js,
// js/sousSolResultats.js, js/sousSolCarte.js et js/sousSolPlan.js, interfaces).
// L'outil envoie une zone cherchée au BRGM et à l'IGN : la promesse tient à ce qu'AUCUNE requête ne parte sans un geste
// de recherche ni après un refus, et à ce que chaque domaine soit dit avant. Le moteur est EXÉCUTÉ (faux navigateur, fetch espionné), pas relu au grep :
//   1. une seule porte : un seul fetch dans le moteur, aucun dans l'interface, domaines écrits nulle part ailleurs ;
//   2. zéro requête : outil réservé et Mode Développeur éteint, incognito, case décochée ; clé absente = allumé, refus
//      jamais réécrasé ;
//   3. les deux valeurs de OUVERT_A_TOUS ; ouvert, aucun texte ne le dit réservé au Mode Développeur ;
//   4. coupure qui abandonne les requêtes en vol ;
//   5. décodage (octets invalides), pages, couche en panne, saisie d'un point ;
//   5 bis. zone d'un plan : élargie, calée sur la grille, la même pour deux plans voisins, jamais l'emprise ; altitude
//      arrondie ; zones gardées qui couvrent ou non un plan ; l'interface du plan ne demande que cette zone ;
//   5 ter. altitude : celle du BRGM si elle tient debout, sinon l'IGN au toucher d'un bouton, jamais à l'ouverture ;
//   5 quater. liste et fichiers : tri, source et licence, formule neutralisée, plan jamais situé ; repères sans dégradé ni ombre ;
//   6. domaines cités par les interfaces avant l'envoi, la case, la fenêtre de transparence, NETWORK_AUDIT.md et les trois CSP.
"use strict";

const fs = require("fs");
const vm = require("vm");

let ko = 0;
const t = function (n, c, d) { console.log((c ? "✅ " : "❌ ") + n + (c || d === undefined ? "" : " — " + JSON.stringify(d))); if (!c) ko++; };
const lire = function (p) { return fs.readFileSync(p, "utf8"); };
const code = function (s) { return s.replace(/^[ \t]*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, ""); };

const MOTEUR = lire("js/sousSolDonnees.js"), CARTE = lire("js/sousSolCarte.js"), FICHES = lire("js/sousSolFiches.js"), PLAN = lire("js/sousSolPlan.js"),
  RESULTATS = lire("js/sousSolResultats.js"),
  COUPE = ["CoupeCalcul", "CoupeDessin", "CoupeVue", "Coupe", "Couches", "Calage", "BlocCalcul", "BlocScene", "Bloc"].map(function (x) { return lire("js/sousSol" + x + ".js"); }).join("\n");   // détail : check-coupe-terrain.js
const CONSTANTE = /const OUVERT_A_TOUS = (true|false);/;
const OUVERT = MOTEUR.replace(CONSTANTE, "const OUVERT_A_TOUS = true;"), RESERVE = MOTEUR.replace(CONSTANTE, "const OUVERT_A_TOUS = false;");
const DOMAINES = ["geoservices.brgm.fr", "data.geopf.fr", "data.geoscience.fr"];

// ── 1. Une seule porte ──────────
const RESEAU = /\bfetch\s*\(|XMLHttpRequest|sendBeacon|new\s+WebSocket|new\s+EventSource|\.src\s*=/g;
t("un seul appel réseau dans le moteur", (code(MOTEUR).match(RESEAU) || []).length === 1, code(MOTEUR).match(RESEAU));
t("l'appel réseau passe d'abord la porte", /async function _requete\([^)]*\)\s*\{\s*_porte\(\);/.test(MOTEUR));
t("aucun appel réseau dans les interfaces", !code(CARTE + FICHES + PLAN + RESULTATS + COUPE).match(RESEAU));
const AILLEURS = fs.readdirSync("js").filter(function (f) { return f.endsWith(".js"); }).filter(function (f) {
  return f !== "sousSolDonnees.js" && f !== "networkAudit.js" && code(lire("js/" + f)).indexOf("geoservices.brgm.fr") >= 0;
});
t("domaine du BRGM écrit dans le moteur seul (et la liste de transparence)", AILLEURS.length === 0, AILLEURS);

// ── Faux navigateur ──────────
// Le vrai utils.js > ktaStockageLocal, exécuté avec le moteur : il lit et écrit la case de l'outil.
const STOCKAGE = lire("js/utils.js").replace(/^[\s\S]*?(?=\/\/ ── window\.ktaStockageLocal)/, "") + "\n";
// o : { source, dev, incognito, cle, plein (écriture refusée), indispo (stockage refusé dès l'ouverture), reponse(url, n) } → { S, urls, ls, etat }
function monter(o) {
  const urls = [], ls = {}, ecouteurs = {};
  const etat = { abandons: 0, dev: !!o.dev, incognito: !!o.incognito, plein: !!o.plein };
  if (o.cle !== undefined) ls.myktamap_sous_sol_opt_in_v1 = o.cle;
  const win = {
    ktaStockageIndispo: o.indispo || null,
    DevMode: { isActive: function () { return etat.dev; } },
    IncognitoMode: { isActive: function () { return etat.incognito; } },
    addEventListener: function (n, f) { (ecouteurs[n] = ecouteurs[n] || []).push(f); },
    dispatchEvent: function (e) { (ecouteurs[e.type] || []).forEach(function (f) { f(e); }); }
  };
  const ctx = { window: win, document: { addEventListener: function () {} }, navigator: { onLine: true },
    localStorage: { getItem: function (k) { return k in ls ? ls[k] : null; }, setItem: function (k, v) {
      if (etat.plein) { const e = new Error("quota"); e.name = "QuotaExceededError"; throw e; }
      ls[k] = String(v);
    } },
    CustomEvent: function (type, i) { this.type = type; this.detail = i && i.detail; },
    fetch: function (url, opts) {
      urls.push(url);
      return new Promise(function (resolve, reject) {
        opts.signal.addEventListener("abort", function () { etat.abandons++; reject(new Error("abort")); });
        const r = o.reponse ? o.reponse(url, urls.length) : { features: [] };
        if (r === null) return;                    // ne répond jamais
        const corps = Buffer.isBuffer(r) ? r : Buffer.from(JSON.stringify(r));
        resolve({ ok: !r.http, status: r.http || 200,
          headers: { get: function () { return o.type || "application/json; subtype=geojson; charset=utf-8"; } },
          arrayBuffer: function () { return Promise.resolve(corps.buffer.slice(corps.byteOffset, corps.byteOffset + corps.length)); } });
      });
    },
    AbortController: AbortController, TextDecoder: TextDecoder, TextEncoder: TextEncoder, URL: URL, Blob: Blob,
    setTimeout: setTimeout, clearTimeout: clearTimeout, console: { warn: function () {}, log: function () {} } };
  vm.createContext(ctx);
  vm.runInContext(STOCKAGE + (o.source || MOTEUR), ctx);
  const S = win.KtaSousSol;
  return { S: S, urls: urls, ls: ls, etat: etat, win: win };
}
const ids4 = function (r) { return ["forages", "carrieres", "mouvements", "cavites"].map(function (i) { return r.couches[i]; }); };
const ZONE = { lat: 46.5, lon: 2.5, rayonKm: 1, nom: "" };
async function tout(m) {
  const codes = [];
  for (const g of [function () { return m.S.chercher(ZONE); }, function () { return m.S.chercherVille("Orléans"); },
    function () { return m.S.centreVille({ nom: "Orléans", code: "45234", lat: 47.87, lon: 1.91 }); },
    function () { return m.S.altitude(46.5, 2.5); }, function () { return m.S.profil(ZONE, { lat: 46.51, lon: 2.5 }).catch(function (e) { if (e.code !== "reponse") throw e; }); },
    function () { return m.S.couches(m.S.carreau(ZONE)); }]) {
    try { await g(); codes.push("ok"); } catch (e) { codes.push(e.code || String(e)); }
  }
  return codes;
}
const point = function (i, extra) {
  return { type: "Feature", geometry: { type: "Point", coordinates: [2.5 + i * 1e-7, 46.5] },
    properties: Object.assign({ bss_id: "F" + i, identifiant: "C" + i, id_mvt: "M" + i, id_exploitation: "E" + i }, extra || {}) };
};

(async function () {
  // ── 2. Zéro requête ──────────
  const REFUS = [
    ["outil réservé, Mode Développeur éteint, case pourtant cochée", { source: RESERVE, dev: false, cle: "1" }, "service"],
    ["incognito, case pourtant cochée", { dev: true, incognito: true, cle: "1" }, "incognito"],
    ["case décochée", { dev: true, cle: "0" }, "coupe"]
  ];
  for (const r of REFUS) {
    const m = monter(r[1]), codes = await tout(m);
    t("zéro requête : " + r[0], m.urls.length === 0 && codes.every(function (c) { return c === r[2]; }), { urls: m.urls.length, codes: codes });
  }
  let m = monter({ dev: true, cle: "0" });
  await tout(m);
  t("refus jamais réécrasé", m.ls.myktamap_sous_sol_opt_in_v1 === "0" && m.S.autorise() === false, m.ls);
  m = monter({ dev: true });
  const neuf = m.S.autorise() === true && m.urls.length === 0;
  const codesNeuf = await tout(m);
  t("appareil neuf : allumé d'office, rien d'envoyé au chargement, aucune clé écrite", neuf && codesNeuf.every(function (c) { return c === "ok"; }) &&
    !("myktamap_sous_sol_opt_in_v1" in m.ls), { codes: codesNeuf, ls: m.ls });

  // Stockage plein : un refus que le stockage n'a pas pris reste un refus, dans la page et à l'ouverture suivante.
  m = monter({ dev: true, plein: true });
  m.S.definirAutorise(false);
  const codesPlein = await tout(m);
  t("refus, stockage plein : zéro requête dans la page", !("myktamap_sous_sol_opt_in_v1" in m.ls) && m.urls.length === 0 &&
    codesPlein.every(function (c) { return c === "coupe"; }), { codes: codesPlein });
  m = monter({ dev: true, plein: true, indispo: "QuotaExceededError" });
  const codesRouvert = await tout(m);
  t("ouverture suivante, stockage encore plein, aucune clé : zéro requête (un refus a pu se perdre)", m.urls.length === 0 &&
    codesRouvert.every(function (c) { return c === "coupe"; }), { codes: codesRouvert });
  m.S.definirAutorise(true);
  t("…et la case recochée rallume l'outil pour la page", m.S.autorise() === true);

  // ── 3. Ouvert à tous ou non ──────────
  t("constante OUVERT_A_TOUS lisible (une seule)", (MOTEUR.match(/const OUVERT_A_TOUS = (true|false);/g) || []).length === 1);
  t("outil réservé : service fermé sans Mode Développeur, ouvert avec",
    monter({ source: RESERVE, dev: false }).S.enService() === false && monter({ source: RESERVE, dev: true }).S.enService() === true);
  m = monter({ source: OUVERT, dev: false, cle: "0" });
  const codes = await tout(m);
  t("outil ouvert à tous : service ouvert sans Mode Développeur, la case coupe toujours",
    m.S.enService() === true && m.urls.length === 0 && codes[0] === "coupe", codes);
  // Ouvert, un texte qui le dit réservé envoie chercher un réglage inutile, et fait mentir la transparence réseau.
  if (/const OUVERT_A_TOUS = true;/.test(MOTEUR)) {
    const DEV = /mode d[ée]veloppeur|developer mode|modo desarrollador/i, SOL = /sous-sol|subsurface|subsuelo/i;
    const reserves = [];
    ["fr", "en", "es"].forEach(function (l) {
      const d = JSON.parse(lire("lang/" + l + ".json"));
      Object.keys(d).forEach(function (k) { if (DEV.test(d[k]) && SOL.test(d[k])) reserves.push(l + " " + k); });
    });
    ["index.html", "js/networkAudit.js", "CLAUDE.md", "docs/applications/NETWORK_AUDIT.md", "docs/applications/AI_CONTEXT.md",
      "docs/applications/README_USER.md", "docs/applications/README_USER.en.md", "docs/applications/README_USER.es.md"].forEach(function (f) {
      // Même phrase : une ligne de guide peut citer l'outil et, plus loin, un autre usage du Mode Développeur.
      lire(f).split(/[.;:]\s|\n\s*\n/).forEach(function (p) { if (DEV.test(p) && SOL.test(p)) reserves.push(f + " : " + p.trim().slice(0, 60)); });
    });
    t("outil ouvert à tous : aucun texte ne le dit réservé au Mode Développeur", !reserves.length, reserves);
  }

  // ── 3 bis. Centre d'une ville : la mairie du même nom, jamais une annexe ──────────
  const mairies = function (l) {
    return { features: l.map(function (n, i) { return { geometry: { coordinates: [2 + i, 46 + i] }, properties: { toponym: n } }; }) };
  };
  for (const c of [
    ["annexe en tête", "Orléans", ["Orléans - Mairie de Proximité Nord", "Mairie d'Orléans"], 47],
    ["arrondissement en tête", "Lyon", ["Mairie de Lyon - 7e Arrondissement", "Mairie de Lyon"], 47],
    ["commune déléguée en tête", "Saumur", ["Mairie de la Commune Déléguée de Dampierre-sur-Loire", "Mairie de Saumur"], 47],
    ["article, accents, apostrophe courbe", "L’Haÿ-les-Roses", ["Mairie de L'Haÿ-les-Roses"], 46],
    ["article contracté", "Le Mans", ["Mairie du Mans"], 46],
    ["aucune mairie du même nom : point de la commune", "Paris", ["Mairie de Paris Centre"], 40],
    ["aucune réponse", "Paris", [], 40]
  ]) {
    m = monter({ dev: true, cle: "1", reponse: function () { return mairies(c[2]); } });
    const v = await m.S.centreVille({ nom: c[1], code: "45234", lat: 40, lon: 1 });
    t("centre de la ville, " + c[0], v.lat === c[3], v);
  }
  m = monter({ dev: true, cle: "1", reponse: function () { return { http: 500 }; } });
  const replie = await m.S.centreVille({ nom: "Orléans", code: "45234", lat: 40, lon: 1 });
  t("centre de la ville, service en panne : point de la commune", replie.lat === 40, replie);

  // ── 4. Domaines, coupure ──────────
  m = monter({ dev: true });
  await tout(m);
  const horsListe = m.urls.filter(function (u) { return DOMAINES.indexOf(new URL(u).hostname) < 0; });
  t("aucun autre domaine appelé", horsListe.length === 0, horsListe);
  m = monter({ dev: true, cle: "1", reponse: function () { return null; } });
  let p = m.S.chercher(ZONE).then(function () { return "ok"; }, function (e) { return e.code; });
  await new Promise(function (r) { setTimeout(r, 10); });
  const parties = m.urls.length;
  m.S.definirAutorise(false);
  let fin = await p;
  t("case décochée en cours de route : requêtes abandonnées, aucune nouvelle",
    parties === 4 && m.etat.abandons === 4 && m.urls.length === 4 && fin !== "ok", { parties: parties, abandons: m.etat.abandons, fin: fin });
  m = monter({ source: RESERVE, dev: true, cle: "1", reponse: function () { return null; } });
  p = m.S.chercher(ZONE).then(function () { return "ok"; }, function (e) { return e.code; });
  await new Promise(function (r) { setTimeout(r, 10); });
  m.etat.dev = false; m.win.dispatchEvent({ type: "kta:modeDevChange" });
  fin = await p;
  t("outil réservé, Mode Développeur éteint en cours de route : requêtes abandonnées", m.etat.abandons === 4 && fin !== "ok", { abandons: m.etat.abandons, fin: fin });

  // ── 5. Données ──────────
  const dec = monter({ dev: true }).S.decoder;
  const buf = function (l) { const b = Buffer.from(l); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
  t("UTF-8 valide inchangé", dec(buf([...Buffer.from("créé Œuvre")])) === "créé Œuvre");
  t("octet latin-1 isolé relu, lettres saines gardées", dec(buf([...Buffer.from("é"), 0x20, 0xE9, 0x61])) === "é éa", dec(buf([...Buffer.from("é"), 0x20, 0xE9, 0x61])));
  t("lettre coupée en fin de champ retirée", dec(buf([0x61, 0xC3, 0x22])) === 'a"');
  m = monter({ dev: true, cle: "1", reponse: function (u) {
    const q = new URL(u).searchParams, debut = Number(q.get("STARTINDEX"));
    if (q.get("TYPENAMES") !== "ms:BSS_TOTAL_SANS_LABEL") return q.get("TYPENAMES") === "ms:MVT_LOCALISE" ? { http: 500 } : { features: [point(1)] };
    const n = debut === 0 ? 1000 : 618;
    return { features: Array.from({ length: n }, function (_, i) { return point(debut + i); }) };
  } });
  let r = await m.S.chercher(ZONE);
  t("plus de 1 000 forages : deuxième page lue, rien de tronqué", r.couches.forages.n === 1618 && !r.couches.forages.tronque, r.couches);
  t("une couche en panne ne bloque pas les autres", r.couches.mouvements.erreur === "http" && r.couches.cavites.n === 1 && r.couches.carrieres.n === 1, r.couches);
  m = monter({ dev: true, cle: "1", reponse: function () { return { features: Array.from({ length: 1000 }, function (_, i) { return point(i); }) }; } });
  r = await m.S.chercher(ZONE);
  t("serveur qui rend toujours la même page : arrêt, couche dite tronquée", m.urls.length === 8 && r.couches.forages.n === 1000 && r.couches.forages.tronque, { req: m.urls.length, c: r.couches.forages });
  m = monter({ dev: true, cle: "1", reponse: function () { return Buffer.alloc(0); } });
  r = await m.S.chercher(ZONE);
  t("JSON au corps vide : zéro objet, pas une panne", ids4(r).every(function (c) { return c.n === 0 && !c.erreur && !c.tronque; }), r.couches);
  m = monter({ dev: true, cle: "1", type: "text/html", reponse: function () { return Buffer.alloc(0); } });
  r = await m.S.chercher(ZONE);
  t("corps vide d'un autre type : panne, pas un zéro", ids4(r).every(function (c) { return c.erreur === "reponse"; }), r.couches);
  t("un code postal est une ville, un point est un point", !m.S.ressembleAUnPoint("45000") && !m.S.ressembleAUnPoint("Orléans") &&
    ["47.9029, 1.9093", "47,9029 1,9093", "47°54'10\"N 1°54'33\"E"].every(m.S.ressembleAUnPoint));
  const b = new URL(m.urls[0]).searchParams.get("BBOX").split(",").slice(0, 4).map(Number);
  t("emprise envoyée au millième de degré, latitude d'abord", /BBOX=\d+\.\d{3},\d+\.\d{3},\d+\.\d{3},\d+\.\d{3},urn:/.test(m.urls[0]) &&
    b[0] < 46.5 && b[2] > 46.5 && b[1] < 2.5 && b[3] > 2.5, b);

  // ── 5 bis. Plan : la requête ne dit pas l'endroit ──────────
  const PLAN_A = { sud: 46.5031, ouest: 2.5112, nord: 46.5068, est: 2.5187 };
  const decale = function (b, dLat, dLon) { return { sud: b.sud + dLat, nord: b.nord + dLat, ouest: b.ouest + dLon, est: b.est + dLon }; };
  m = monter({ dev: true, cle: "1" });
  const zA = m.S.zoneAutour(PLAN_A), eA = zA.emprise;
  t("zone d'un plan : débordée d'au moins 0,01° de chaque côté", PLAN_A.sud - eA.sud >= 0.01 && PLAN_A.ouest - eA.ouest >= 0.01 &&
    eA.nord - PLAN_A.nord >= 0.01 && eA.est - PLAN_A.est >= 0.01, eA);
  const surGrille = function (e) { return [e.sud, e.ouest, e.nord, e.est].every(function (v) { return Math.abs(v / 0.02 - Math.round(v / 0.02)) < 1e-6; }); };
  t("zone d'un plan : bords sur la grille de 0,02°", surGrille(eA) && surGrille(m.S.zoneAutour(decale(PLAN_A, -60, -7)).emprise), eA);
  t("deux plans voisins (300 m) : même demande ; plan lointain : une autre", JSON.stringify(m.S.zoneAutour(decale(PLAN_A, 0.0025, -0.001)).emprise) ===
    JSON.stringify(eA) && JSON.stringify(m.S.zoneAutour(decale(PLAN_A, 0.05, 0)).emprise) !== JSON.stringify(eA));
  await m.S.chercher(zA);
  const attendu = "BBOX=" + [eA.sud, eA.ouest, eA.nord, eA.est].map(function (v) { return v.toFixed(3); }).join(",") + ",urn:";
  t("la requête porte ce rectangle, aucun bord du plan ni son centre", m.urls.length === 4 && m.urls.every(function (u) {
    return u.indexOf(attendu) >= 0 && [PLAN_A.sud, PLAN_A.ouest, PLAN_A.nord, PLAN_A.est, (PLAN_A.sud + PLAN_A.nord) / 2, (PLAN_A.ouest + PLAN_A.est) / 2]
      .every(function (v) { return u.indexOf(v.toFixed(3)) < 0; });
  }), m.urls[0]);
  m = monter({ dev: true, cle: "1", reponse: function () { return { features: [point(1), Object.assign(point(2), { geometry: { type: "Point", coordinates: [3.5, 46.5] } })] }; } });
  r = await m.S.chercher(m.S.zoneAutour({ sud: 46.499, ouest: 2.499, nord: 46.501, est: 2.501 }));
  t("zone rectangulaire : les points hors du rectangle sont écartés", r.couches.forages.n === 1, r.couches);
  t("zone gardée : couvre le plan ou non, cercle et rectangle", m.S.couvre(zA, PLAN_A) && !m.S.couvre(zA, decale(PLAN_A, 0.05, 0)) &&
    m.S.couvre({ lat: 46.505, lon: 2.515, rayonKm: 1 }, PLAN_A) && !m.S.couvre({ lat: 46.505, lon: 2.515, rayonKm: 1 }, decale(PLAN_A, 0, 0.012)));
  m = monter({ dev: true, cle: "1", reponse: function () { return { elevations: [100] }; } });
  await m.S.altitude(46.123456, 2.123456, undefined, 4);
  t("altitude d'un point du plan : quatre décimales envoyées (~10 m)", /lon=2\.1235&lat=46\.1235&/.test(m.urls[0]), m.urls[0]);
  t("accueil : une seule recherche, lancée par un geste (« Chercher ici », relancer, fiche du sol, ville ou point, forages d'une coupe)",
    (code(CARTE).match(/S\.chercher\(/g) || []).length === 1 && (code(CARTE).match(/_lancer\(/g) || []).length === 7 && !/S\.chercher\(/.test(code(COUPE)));
  t("l'interface du plan ne cherche que la zone élargie, et arrondit l'altitude", (code(PLAN).match(/S\.chercher\(/g) || []).length === 1 &&
    /S\.chercher\(_zone\(\)/.test(PLAN) && /function _zone\(\) \{ return S\.zoneAutour\(/.test(PLAN) && !/S\.altitude\(/.test(code(PLAN)) &&
    /const DECIMALES_ALTI = 4;/.test(PLAN) && /decimales: DECIMALES_ALTI/.test(PLAN));

  // ── 5 ter. Altitude d'une fiche ──────────
  const zsol = ["101.5", "0", "", null, "-99999", "99999", "-2,5"].map(function (z) { return m.S.convertir("forages", point(1, { zsol: z })).sol; });
  t("altitude du BRGM : gardée si elle tient debout, sinon « non fournie »", JSON.stringify(zsol) === "[101.5,null,null,null,null,null,-2.5]", zsol);
  t("altitude de l'IGN : un seul appel, dans le toucher du bouton ; pas de bouton si le BRGM la donne",
    (code(FICHES + CARTE + PLAN + RESULTATS).match(/S\.altitude\(/g) || []).length === 1 &&
    /b\.addEventListener\("click", function \(e\) \{[^}]*S\.altitude\(/.test(code(FICHES)) && /\(connue \? "" : /.test(FICHES));

  // ── 5 quater. Liste, fichiers, repères ──────────
  const f4 = { window: { KtaSousSol: m.S, KtaSousSolFiches: { t: function (k) { return k; }, ico: String, nb: String, nomDe: function (o) { return o.nom; },
    virgule: function () { return ","; }, urlLicence: function () { return "https://licence"; } } } };
  vm.runInNewContext(lire("js/ktaFichier.js"), f4);   // ktaCelluleCsv, la vraie
  vm.runInNewContext(RESULTATS, f4);
  const R = f4.window.KtaSousSolResultats, res4 = { date: "2026-01-02T03:04:05.000Z" };
  const o4 = [["loin", 46.51, 12, "x"], ["près", 46.5001, null, "@SUM(A1)"], ["milieu", 46.505, 80, "-1+1"]].map(function (x) {
    return m.S.convertir("forages", { geometry: { type: "Point", coordinates: [-2.5, x[1]] }, properties: { bss_id: x[0], lieu_dit: x[3], prof_atteinte: x[2], zsol: "-3.5" } });
  });
  const ordre = function (tri) { return R.trier(o4, { lat: 46.5, lon: -2.5 }, tri).map(function (x) { return x.o.id; }).join(); };
  t("tri : par distance, puis par profondeur (inconnue à la fin)", ordre("distance") === "près,milieu,loin" && ordre("profondeur") === "milieu,loin,près", [ordre("distance"), ordre("profondeur")]);
  const c4 = R.csv(R.trier(o4, { lat: 46.5, lon: -2.5 }, "distance"), res4).split("\r\n");
  t("CSV : formule neutralisée, nombre négatif intact, source, licence et date par ligne", /;'@SUM\(A1\);/.test(c4[1]) && /;'-1\+1;/.test(c4[2]) &&
    [1, 2, 3].every(function (i) { return /;-2,5;.*;-3,5;/.test(c4[i]) && /;BRGM;Licence Ouverte 2\.0 \(Etalab\);https:\/\/licence;2026-01-02$/.test(c4[i]); }), c4);
  const sansD = o4.map(function (o) { return { o: o }; });
  t("fichier d'un plan : aucune distance, ni colonne ni propriété", !/distance/.test(R.csv(sansD, res4)) && !/distance/.test(JSON.stringify(R.geojson(sansD, res4))) &&
    /ctx\.secteur \? _coches\(ctx, ctx\.secteur\)\.map\(function \(o\) \{ return \{ o: o \}; \}\)/.test(RESULTATS) && /secteur: _res\.objets/.test(PLAN));
  t("le texte partagé d'une fiche ne porte pas les niveaux du plan", !/niveaux/.test(FICHES.slice(FICHES.indexOf("function texteFiche"), FICHES.indexOf("function urlLicence"))));
  const css = lire("css/style.css"), regle = css.slice(css.indexOf(".kta-soussol-groupe {"), css.indexOf(".kta-soussol-cercle"));
  t("pastille d'un groupe : une image, ni dégradé ni ombre à repeindre", regle.length > 50 && !/gradient|box-shadow|filter/.test(regle + (FICHES.match(/kta-soussol-groupe" style="[^"]*/) || [""])[0]));

  // ── 6. Domaines dits partout ──────────
  ["fr", "en", "es"].forEach(function (l) {
    const d = JSON.parse(lire("lang/" + l + ".json"));
    const cite = function (txt) { return DOMAINES.every(function (x) { return String(txt).indexOf(x) >= 0; }); };
    t(l + " : la case et la fenêtre de transparence citent les trois domaines", cite(d["home.privacy.sousSolToggle"]) && cite(d["home.netdoc.verify3"]) &&
      cite(d["netaudit.whitelist.brgm"] + d["netaudit.whitelist.ignSousSol"]));
    t(l + " : la fenêtre de recherche et la bande du plan les citent avant l'envoi", ["soussol.rech.envoi", "soussol.plan.invite"].every(function (k) {
      return /\{brgm\}/.test(d[k]) && /\{ign\}/.test(d[k]);
    }));
    // Clés composées (« soussol.<famille>. » + valeur) : check-i18n.js ne les voit pas.
    const ids = ["forages", "carrieres", "mouvements", "cavites"], manque = [].concat(
      ids.map(function (i) { return "couche." + i; }), ids.map(function (i) { return "un." + i; }),
      ["service", "incognito", "coupe", "horsligne", "csp", "delai", "reseau", "http", "reponse", "annule", "stockage"].map(function (i) { return "err." + i; }),
      ["glissement", "eboulement", "coulee", "effondrement", "erosion"].map(function (i) { return "mvt." + i; }),
      ["indicatif", "position", "absence", "decision", "acces", "doublon"].map(function (i) { return "avert." + i; }),
      ["court", "gardee"].map(function (i) { return "avert." + i; }), ids.map(function (i) { return "court." + i; }),
      ["distance", "profondeur"].map(function (i) { return "res.tri." + i; }),
      ((FICHES.slice(FICHES.indexOf("function _lignes"), FICHES.indexOf("function _corpsFiche"))).match(/\["(\w+)", /g) || []).map(function (x) { return "fiche." + x.slice(2, -3); })
    ).filter(function (k) { return !d["soussol." + k]; });
    t(l + " : toutes les clés composées existent", manque.length === 0, manque);
  });
  const audit = lire("docs/applications/NETWORK_AUDIT.md");
  t("NETWORK_AUDIT.md cite les trois domaines, la base locale et la clé", DOMAINES.concat(["myktamap_sous_sol", "myktamap_sous_sol_opt_in_v1"])
    .every(function (x) { return audit.indexOf(x) >= 0; }));
  ["docker/nginx-docker.conf", "docs/nginx-csp-config.conf", "docs/nginx-myktamap.conf"].forEach(function (f) {
    const l = (lire(f).match(/connect-src [^;"]+/g) || []).filter(function (x) { return /openstreetmap/.test(x); });
    t(f + " : connect-src ouvre les trois domaines", l.length > 0 && l.every(function (x) { return DOMAINES.every(function (d) { return x.indexOf("https://" + d) >= 0; }); }), l.length);
  });
  const sorties = (lire("sw.js").match(/if \(\/\^https.*?\/i\.test\(reqUrl\)\) return;/g) || []).map(function (l) {
    return vm.runInNewContext(l.slice(4, l.indexOf(".test(")));
  });
  t("le service worker laisse passer les trois domaines", DOMAINES.every(function (d) {
    return sorties.some(function (re) { return re.test("https://" + d + "/x"); });
  }), sorties.map(String));

  console.log(ko ? "\n⛔ outil Sous-sol : " + ko + " contrôle(s) en échec" : "\n🎉 outil Sous-sol : rien ne part sans un geste, tout est dit");
  process.exit(ko ? 1 : 0);
})();
