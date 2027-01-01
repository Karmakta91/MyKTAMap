#!/usr/bin/env node
/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */
/* eslint-disable no-console */
// checkup-sous-sol.js — checkup de release de l'outil « Sous-sol » (js/sousSolDonnees.js, js/sousSolCarte.js), sous
// Chromium et WebKit. Réponses du BRGM et de l'IGN FABRIQUÉES ici (page.route) : aucune requête ne sort. 🩸 Service
// worker bloqué, sinon page.route ne voit pas la page (sa sortie est prouvée par check-sous-sol.js).
// S1 sans Mode Développeur : tuile, bouton de carte, case ; outil réservé : rien de tout cela, zéro requête · S2 allumé d'office, ce qui part
//   et à qui écrit avant l'envoi ; case décochée = zéro requête, dit, rallumable · S3 aucun plan calé, plus de 1 000 points, avertissement,
//   compteurs, crédit, calque décoché, fiche, altitude · S4 texte piégé et octets invalides · S5 couche en panne ·
//   S6 zone vide, recherches qui se remplacent · S8 zone gardée, relue hors ligne, supprimée · S9 case décochée,
//   incognito, Vue carte coupée · S10 CSP du serveur sans les domaines · S11 fenêtre de transparence : tout domaine
//   contacté y est cité · S12 viser : ouvrir, bouger,
//   changer le rayon n'envoient rien, « Chercher ici » envoie le cercle montré ; plan calé · S13 icône de la carte de 320 px au
//   PC, avertissement court · S14 résumé, liste triée, copier, partager, CSV et GeoJSON · S15 volume maximal : éléments bornés · T 390 px et tablette, deux thèmes : écran, cibles, contrastes.
// Usage : node scripts/smoke/checkup-sous-sol.js   (SMOKE_PORT ; KTA_MOTEURS=chromium|webkit ; PARTIE=icone,ecrans ; CAPTURES=<dossier>)
// Doc : docs/architecture/vue-osm.md (Outil Sous-sol)
"use strict";

const zlib = require("zlib");
const nav = require("./navigateur.js");
const attendre = require("./attendre.js");
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const CAPTURES = process.env.CAPTURES || null;
const CLE = "myktamap_sous_sol_opt_in_v1", DEV = "myktamap_devmode_active_v1";
const LS = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1",
  "myktamap_osm_view_opt_in": "1"
};
const RE_BRGM = /^https:\/\/geoservices\.brgm\.fr\//, RE_IGN = /^https:\/\/data\.geopf\.fr\/(geocodage|altimetrie)/;
const RE_TUILE = /^https:\/\/(tile\.openstreetmap\.org|data\.geopf\.fr\/wmts)/;
const CORS = { "access-control-allow-origin": "*" };
const CENTRE = { lat: 46.5, lon: 2.5 };   // centre de la France, aucun lieu visé
const FENETRE = "#kta-sous-sol-recherche", BANDE = "#ktaSousSolBande";
const FICHE = ".kta-popup-point [data-kta-fiche-corps] > .kta-popup-desc";   // la liste d'un groupe n'en a pas en tête

let moteur = "";
const problemes = [];
function verif(lib, cond, detail) {
  if (cond) { console.log("  ✅ " + lib); return; }
  problemes.push(moteur + " · " + lib);
  console.log("  ❌ " + lib + (detail !== undefined ? " — " + JSON.stringify(detail) : ""));
}

// ── Réponses fabriquées ──────────
function crc32(b) {
  let r = 0xffffffff;
  for (const x of b) { r ^= x; for (let k = 0; k < 8; k++) r = r & 1 ? 0xedb88320 ^ (r >>> 1) : r >>> 1; }
  return (r ^ 0xffffffff) >>> 0;
}
const TUILE = (function () {   // PNG gris 256 × 256
  const bloc = function (type, d) {
    const l = Buffer.alloc(4), c = Buffer.alloc(4), td = Buffer.concat([Buffer.from(type), d]);
    l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(td));
    return Buffer.concat([l, td, c]);
  };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(256, 0); ih.writeUInt32BE(256, 4); ih[8] = 8; ih[9] = 2;
  const ligne = Buffer.alloc(769, 0xC8); ligne[0] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloc("IHDR", ih),
    bloc("IDAT", zlib.deflateSync(Buffer.concat(new Array(256).fill(ligne)))), bloc("IEND", Buffer.alloc(0))]);
})();
// Points en spirale dans le kilomètre, toujours les mêmes d'une page à l'autre.
function entite(couche, i, props, etale) {
  const a = i * 2.399963, r = etale ? 0.008 * Math.sqrt(i / 6000) : 0.0075 * Math.sqrt((i % 1300) / 1300);
  const base = {
    BSS_TOTAL_SANS_LABEL: { bss_id: "BSS" + i, lieu_dit: "Point " + i, nature: i % 3 ? "FORAGE" : "PUITS", prof_atteinte: String(5 + i % 40),
      zsol: "101.5", prof_eau_sol: null, date_realisation: "1978-01-01T00:00:00", precision_xy: "Précis: 25 m", log_geol_valide: "Present" },
    EXPLOIT_FERMEE_P: { id_exploitation: "EX" + i, nom_exploitation: i ? "Carrière " + i : "POINT BSS - 00000X0001" },
    MVT_LOCALISE: { id_mvt: "MV" + i, lieu_dit: "", type_mvt: "4", date_deb_mvt: "2001-05-12", com_lieu: "au bord du chemin" },
    CAVITE_LOCALISEE: { identifiant: "CA" + i, nom_cavite: "Cavité " + i, type_cavite: "carrière", reperage_geographique: "approché" }
  }[couche];
  return { type: "Feature", geometry: { type: "Point", coordinates: [CENTRE.lon + r * 1.4 * Math.cos(a), CENTRE.lat + r * Math.sin(a)] },
    properties: Object.assign({}, base, props || {}) };
}
const COMBIEN = { BSS_TOTAL_SANS_LABEL: 1250, EXPLOIT_FERMEE_P: 7, MVT_LOCALISE: 12, CAVITE_LOCALISEE: 40 };
// Volume maximal de l'outil : cinq pages pleines de forages, et bien plus d'autres points que dans la vraie vie.
const MAXIMUM = { BSS_TOTAL_SANS_LABEL: 6000, EXPLOIT_FERMEE_P: 900, MVT_LOCALISE: 600, CAVITE_LOCALISEE: 900 };
const TOTAL = 1309;

async function repondre(route, etat) {
  const u = new URL(route.request().url()), q = u.searchParams;
  const envoyer = function (corps, statut) {
    return route.fulfill({ status: statut || 200, contentType: "application/json; subtype=geojson; charset=utf-8", headers: CORS, body: corps })
      .catch(function () { /* requête abandonnée par la page */ });
  };
  if (/geocodage/.test(u.pathname)) {
    // Mairies : une annexe en tête (à ne pas prendre), puis celle de la commune, au milieu des points fabriqués.
    if (q.get("index") === "poi") {
      return envoyer(JSON.stringify({ features: [["Orléans - Mairie de Proximité Nord", 0.05], ["Mairie d'Orléans", 0]].map(function (m) {
        return { geometry: { type: "Point", coordinates: [CENTRE.lon, CENTRE.lat + m[1]] }, properties: { toponym: m[0] } };
      }) }));
    }
    return envoyer(JSON.stringify({ features: (etat.villes || [["Orléans", "45, Loiret"]]).map(function (v) {
      // Commune d'office : son point est à 5 km de sa mairie, une recherche centrée dessus ne trouverait rien.
      return { geometry: { type: "Point", coordinates: [CENTRE.lon, CENTRE.lat + (etat.villes ? 0 : 0.045)] },
        properties: { label: v[0], context: v[1], citycode: "45234" } };
    }) }));
  }
  if (/altimetrie/.test(u.pathname)) return envoyer('{"elevations":[111.92]}');
  const couche = q.get("TYPENAMES").slice(3), debut = Number(q.get("STARTINDEX"));
  if (etat.retard) await new Promise(function (r) { setTimeout(r, etat.retard); });
  if (etat.panne === couche) return envoyer("<ExceptionReport/>", 500);
  if (etat.vide) return envoyer("");   // le vrai service répond 200 et zéro octet quand l'emprise est sans objet
  const n = Math.max(0, Math.min(1000, (etat.maximum ? MAXIMUM : COMBIEN)[couche] - debut));
  const l = Array.from({ length: n }, function (_, i) { return entite(couche, debut + i, etat.props && etat.props[couche], etat.maximum); });
  let corps = Buffer.from(JSON.stringify({ type: "FeatureCollection", features: l }));
  // Latin-1 au milieu de l'UTF-8 (« @@ » → E9) et lettre coupée en fin de champ (« ## » → C3), comme le vrai service.
  if (etat.octets) corps = Buffer.from(corps.toString("latin1").replace(/@@/g, "\xE9").replace(/##/g, "\xC3"), "latin1");
  return envoyer(corps);
}

// ── Pages ──────────
// Interrupteur OUVERT_A_TOUS baissé à la volée : l'outil redevient réservé au Mode Développeur.
async function reserver(page) {
  await page.route(/\/js\/sousSolDonnees\.js/, async function (route) {
    const r = await route.fetch();
    return route.fulfill({ response: r, body: (await r.text()).replace("const OUVERT_A_TOUS = true;", "const OUVERT_A_TOUS = false;") });
  });
}
const PRET = function () {
  return !!window.KtaSousSolCarte && !!(window.I18n && window.I18n.has && window.I18n.has("soussol.nom")) &&
    !!document.getElementById("ktaOsmHomeContent");
};
async function ouvrir(navig, o) {
  o = o || {};
  const ctx = await navig.newContext({ viewport: o.taille || { width: 1280, height: 820 }, serviceWorkers: "block", hasTouch: !!o.tactile });
  const page = await ctx.newPage();
  const etat = { brgm: [], ign: [], tuiles: 0, autres: [], erreurs: [], reponse: {} };
  page.on("pageerror", function (e) { etat.erreurs.push(String(e)); });
  page.on("console", function (m) { if (/Clé manquante/.test(m.text())) etat.erreurs.push(m.text()); });
  page.on("request", function (r) {
    const u = r.url();
    if (RE_BRGM.test(u)) etat.brgm.push(u);
    else if (RE_IGN.test(u)) etat.ign.push(u);
    else if (RE_TUILE.test(u)) etat.tuiles++;
    else if (/^https?:/.test(u) && u.indexOf(BASE) !== 0) etat.autres.push(u);
  });
  await page.addInitScript(function (ls) {
    for (const k in ls) {
      try { if (ls[k] !== null && localStorage.getItem(k) === null) localStorage.setItem(k, ls[k]); } catch (e) { /* refusé */ }
    }
  }, Object.assign({}, LS, o.ls || {}));
  if (o.reserve) await reserver(page);
  if (o.csp) {
    // Vraies adresses, jamais atteintes : c'est la CSP qui doit les arrêter. Filet : abandon si elle laisse passer.
    await page.route(BASE + "/index.html*", async function (route) {
      const r = await route.fetch(), h = Object.assign({}, r.headers());
      h["content-security-policy"] = o.csp(h["content-security-policy"] || "");
      return route.fulfill({ response: r, headers: h });
    });
    await page.route(RE_BRGM, function (r) { return r.abort(); });
    await page.route(RE_IGN, function (r) { return r.abort(); });
  } else {
    await page.route(RE_BRGM, function (r) { return repondre(r, etat.reponse); });
    await page.route(RE_IGN, function (r) { return repondre(r, etat.reponse); });
  }
  await page.route(RE_TUILE, function (r) { return r.fulfill({ status: 200, contentType: "image/png", headers: CORS, body: TUILE }); });
  await page.goto(BASE + "/index.html" + (o.incognito ? "?incognito=1" : ""), { waitUntil: "domcontentloaded" });
  await attendre(page, PRET, 20000);
  // L'écran d'ouverture couvre la page : une mesure ou une capture prise dessous ne prouverait rien.
  await page.waitForSelector("#splashOverlay", { state: "detached", timeout: 25000 });
  await page.waitForTimeout(500);
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
  return { ctx: ctx, page: page, etat: etat, n: function () { return etat.brgm.length + etat.ign.length; } };
}
const vu = function (page, sel) {
  return page.evaluate(function (s) { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, sel);
};
const texte = function (page, sel) {
  return page.evaluate(function (s) { const e = document.querySelector(s); return e ? e.textContent : ""; }, sel);
};
const lireEtat = function (page) { return page.evaluate(function () { return window.KtaSousSolCarte.etat(); }); };
async function parTuile(page) {
  await page.evaluate(function () { document.getElementById("loaderSousSolBtn").click(); });
  await attendre(page, function () { return !!document.querySelector("#ktaSousSolBande .kta-soussol-viser"); }, 5000);
  await page.waitForTimeout(400);
}
// « Détail » d'une ligne d'envoi : le texte entier, lu dans sa fenêtre, refermée par sa croix.
async function detail(p, sel) {
  await p.click(sel + " [data-soussol-envoi]");
  await p.waitForTimeout(250);
  const t = await texte(p, "#kta-soussol-envoi");
  await p.click("#kta-soussol-envoi .kta-panneau-close");
  await p.waitForTimeout(150);
  return t;
}
// Loupe de la bande : ville, point GPS, zones gardées.
async function parLoupe(page) {
  await page.click(BANDE + " .kta-soussol-tete [data-g='chercher']");
  await attendre(page, function () { return !!document.getElementById("kta-sous-sol-recherche"); }, 5000);
  await page.waitForTimeout(300);
}
async function chercher(page, saisie, rayon) {
  if (!await vu(page, FENETRE)) await parLoupe(page);
  await page.fill("#kta-soussol-lieu", saisie);
  if (rayon) await page.check("[name='kta-soussol-rayon'][value='" + rayon + "']");
  await page.click(FENETRE + " [data-r='chercher']");
}
// Fenêtre fermée = recherche lancée : tant que la mairie est demandée, `etat()` porte encore le résultat d'avant.
function fini(page) {
  return attendre(page, function () {
    const e = window.KtaSousSolCarte.etat();
    return !document.getElementById("kta-sous-sol-recherche") && !e.attente && !!(e.res || e.erreur);
  }, 20000);
}
// Ne garde que `seul` coché, puis touche des repères jusqu'à ouvrir une fiche de point.
async function ouvrirUneFiche(page, seul) {
  await page.evaluate(function (c) {
    document.querySelectorAll(".kta-soussol-puce").forEach(function (b) {
      if ((b.getAttribute("aria-pressed") === "true") !== (b.getAttribute("data-c") === c)) b.click();
    });
  }, seul);
  for (let i = 0; i < 8 && !await vu(page, FICHE); i++) {
    await page.waitForTimeout(700);
    await page.evaluate(function () { const m = document.querySelector(".kta-soussol-pt"); if (m) m.click(); });
    await page.waitForTimeout(300);
  }
}
async function toutCocher(page) {
  await page.evaluate(function () {
    document.querySelectorAll(".kta-soussol-puce[aria-pressed='false']").forEach(function (b) { b.click(); });
  });
}
async function capture(page, nom) {
  if (!CAPTURES) return;
  await page.waitForTimeout(500);   // ouverture animée des fenêtres
  await page.screenshot({ path: CAPTURES + "/" + moteur + "-" + nom + ".png" });
}

// Éléments visibles qui sortent de l'écran, ou trop petits pour le doigt.
const MESURE = function (sel) {
  const hors = [], petits = [];
  document.querySelectorAll(sel).forEach(function (racine) {
    racine.querySelectorAll("button, input, label, p, .kta-soussol-messages > div").forEach(function (e) {
      const r = e.getBoundingClientRect();
      if (!r.width) return;
      const nom = (e.getAttribute("aria-label") || e.textContent || e.id).trim().slice(0, 30);
      if (r.left < -0.5 || r.right > window.innerWidth + 0.5) hors.push(nom);
      if (e.tagName === "BUTTON" && (r.height < 31.5 || r.width < 31.5)) petits.push(nom + " " + Math.round(r.width) + "×" + Math.round(r.height));
    });
  });
  return { hors: hors, petits: petits };
};
// Textes sous 4,5:1 contre leur fond peint (couleurs opaques et voiles empilés).
const CONTRASTE = function (sel) {
  const lire = function (c) {
    const m = (c.match(/[\d.]+/g) || []).map(Number), k = /color\(srgb/.test(c) ? 255 : 1;
    return [m[0] * k, m[1] * k, m[2] * k, m[3] === undefined ? 1 : m[3]];
  };
  const mix = function (h, b) { return [0, 1, 2].map(function (i) { return h[i] * h[3] + b[i] * (1 - h[3]); }).concat(1); };
  const lum = function (c) {
    const f = c.slice(0, 3).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
  };
  const mauvais = [];
  document.querySelectorAll(sel).forEach(function (e) {
    if (!e.getClientRects().length || !Array.from(e.childNodes).some(function (n) { return n.nodeType === 3 && n.data.trim(); })) return;
    const pile = [];
    for (let p = e; p; p = p.parentElement) {
      const f = lire(getComputedStyle(p).backgroundColor);
      if (f[3] > 0) pile.push(f);
      if (f[3] === 1) break;
    }
    let f = [128, 128, 128, 1];
    pile.reverse().forEach(function (c) { f = mix(c, f); });
    const a = lum(mix(lire(getComputedStyle(e).color), f)), b = lum(f), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (r < 4.5) mauvais.push(e.textContent.trim().slice(0, 25) + " " + r.toFixed(2));
  });
  return mauvais;
};

// ── Scénarios ──────────
async function envoiEtResultats(navig, fermer) {
  console.log("— S1 : ouvert à tous, ou réservé au Mode Développeur —");
  let s = await ouvrir(navig), p = s.page;
  verif("sans Mode Développeur : tuile « Outils » et case de Configuration, zéro requête", await vu(p, "#loaderSousSolBtn") && s.n() === 0 &&
    await p.evaluate(function () { return !window.DevMode.isActive() && !document.getElementById("loaderSousSolCb").closest("label").hidden; }));
  await parTuile(p);
  // Sans plan calé, la carte montre la France entière : trop loin pour « Chercher ici ».
  verif("sans Mode Développeur : la bande s'ouvre et propose une ville ou un point GPS", await vu(p, BANDE + " .kta-soussol-loin"));
  await fermer(s);
  s = await ouvrir(navig, { reserve: true, ls: { [CLE]: "1" } }); p = s.page;
  verif("outil réservé : ni tuile, ni bouton de carte, ni case", !await vu(p, "#loaderSousSolBtn") && !await vu(p, "#ktaOsmHomeSousSolBtn") &&
    await p.evaluate(function () { return document.getElementById("loaderSousSolCb").closest("label").hidden; }));
  await p.evaluate(function () {
    window.OsmHomePreview.ouvrirSousSol();
    return window.KtaSousSol.chercher({ lat: 46.5, lon: 2.5, rayonKm: 1 }).catch(function () { /* attendu */ });
  });
  verif("outil appelé par le code : rien ne s'ouvre, zéro requête", s.n() === 0 && !await vu(p, FENETRE), s.n());
  await fermer(s);

  console.log("— S2 : allumé d'office, dit avant l'envoi —");
  s = await ouvrir(navig); p = s.page;
  verif("appareil neuf : tuile « Outils » visible, case cochée, zéro requête", s.n() === 0 && await p.evaluate(function () {
    return !document.getElementById("loaderSousSolBtn").hidden && document.getElementById("loaderSousSolCb").checked;
  }));
  await parTuile(p);
  await parLoupe(p);
  await capture(p, "s2-recherche");
  const dit = await texte(p, FENETRE + " .kta-soussol-envoi"), tout = await detail(p, FENETRE);
  verif("fenêtre ouverte : ce qui part et à qui, au-dessus du bouton, les deux domaines sous « Détail », zéro requête", s.n() === 0 && await vu(p, FENETRE + " .kta-soussol-envoi") &&
    /BRGM/.test(dit) && /IGN/.test(dit) && [/geoservices\.brgm\.fr/, /data\.geopf\.fr/, /arrondie/].every(function (r) { return r.test(tout); }) && await p.evaluate(function () {
    return document.querySelector("#kta-sous-sol-recherche .kta-soussol-envoi").getBoundingClientRect().bottom <= document.querySelector("[data-r='chercher']").getBoundingClientRect().top;
  }), { n: s.n(), dit: dit, tout: tout });
  await p.evaluate(function () { const c = document.getElementById("loaderSousSolCb"); c.checked = false; c.dispatchEvent(new Event("change", { bubbles: true })); });
  await chercher(p, "Orléans");
  await attendre(p, function () { return !!document.getElementById("kta-soussol-bloque"); }, 5000);
  verif("case décochée : zéro requête, dit dans la fenêtre, recherche inactive, retenu", s.n() === 0 && await vu(p, "#kta-soussol-bloque") &&
    await p.evaluate(function (k) { return document.querySelector(".kta-soussol-form").disabled && localStorage.getItem(k) === "0"; }, CLE));
  await capture(p, "s2-coupe");
  await p.click(FENETRE + " [data-r='rallumer']");
  await attendre(p, function () { return !document.getElementById("kta-soussol-bloque"); }, 5000);
  verif("rallumé d'un geste, sans rien envoyer ; la case de Configuration suit", s.n() === 0 &&
    await p.evaluate(function () { return document.getElementById("loaderSousSolCb").checked; }));

  console.log("— S3 : aucun plan calé, plus de 1 000 points —");
  await chercher(p, "Orléans");
  await fini(p);
  let e = await lireEtat(p);
  verif("carte plein écran sans plan calé, 1 250 forages lus en deux pages", await vu(p, ".kta-osm-home-fullscreen-active #ktaOsmHomeMap") &&
    e.res && e.res.couches.forages.n === 1250 && s.etat.brgm.length === 5, { c: e.res && e.res.couches, r: s.etat.brgm.length, err: e.erreur });
  await p.waitForTimeout(700);
  const total = await p.evaluate(function () {
    let n = 0;
    document.querySelectorAll(".kta-soussol-pt").forEach(function (m) { const b = m.querySelector("b"); n += b ? Number(b.textContent.replace(/\D/g, "")) : 1; });
    return n;
  });
  verif("points regroupés, aucun perdu", total === TOTAL, total);
  const av0 = await texte(p, ".kta-soussol-avert");
  verif("avertissement sous le titre, date de réception dans la bande", await vu(p, ".kta-soussol-nom .kta-soussol-avert") && /^\s*Indicatif, incomplet · En savoir plus/.test(av0) &&
    /^Reçu le \d\d\/\d\d \d\d:\d\d$/.test(await texte(p, BANDE + " .kta-soussol-date")) && await vu(p, BANDE + " .kta-soussol-date"), av0);
  verif("crédit BRGM et IGN avec leur licence au pied de la carte", /BRGM.*IGN.*Licence Ouverte 2\.0/.test(await texte(p, "#ktaOsmHomeAttr")), await texte(p, "#ktaOsmHomeAttr"));
  await capture(p, "s3-resultats");
  await p.click(".kta-soussol-avert");
  const av = await texte(p, "#kta-sous-sol-avert");
  verif("détail au toucher : incomplet, approximatif, absence, descente, accès",
    [/jamais complets/, /approximatives/, /Aucun point ne veut pas dire aucun danger/, /descente/, /droit d'accès/].every(function (r) { return r.test(av); }), av);
  verif("détail : sources, date des données et licence, avec son lien", /Sources : BRGM.*\d{4}.*IGN.*Licence Ouverte 2\.0/s.test(av) &&
    await p.evaluate(function () { return !!document.querySelector('#kta-sous-sol-avert a[href*="etalab"]'); }), av);
  await capture(p, "s3-avertissement");
  await p.keyboard.press("Escape");
  await p.waitForTimeout(200);
  verif("Échap ferme le détail, pas la carte", !await vu(p, "#kta-sous-sol-avert") && await vu(p, ".kta-soussol-bande"));
  await p.click(".kta-soussol-puce[data-c='forages']");
  await p.waitForTimeout(300);
  verif("calque décoché : ses points quittent la carte", await p.evaluate(function () {
    return document.querySelectorAll(".kta-soussol-pt .kta-soussol-forme[data-c='forages']").length;
  }) === 0 && await p.getAttribute(".kta-soussol-puce[data-c='forages']", "aria-pressed") === "false");
  const avant = s.n();
  await ouvrirUneFiche(p, "carrieres");
  verif("toucher un groupe zoome, toucher un point ouvre sa fiche", await vu(p, FICHE), await texte(p, ".kta-popup-point"));
  await capture(p, "s3-fiche");
  verif("altitude non fournie par le BRGM : bouton, aucune requête à l'ouverture", await vu(p, "[data-soussol-alti]") && s.n() === avant,
    { avant: avant, n: s.n() });
  await p.evaluate(function () { document.querySelector("[data-soussol-alti]").click(); });
  await p.waitForTimeout(500);
  verif("altitude demandée : une requête IGN, la ligne prend la place du bouton", s.n() === avant + 1 && !await vu(p, "[data-soussol-alti]") &&
    /Altitude du sol : 111,9 m \(IGN, LiDAR HD, 50 cm\)/.test(await texte(p, ".kta-popup-point")), await texte(p, ".kta-popup-point"));
  await capture(p, "s3-altitude");
  await p.evaluate(function () { document.querySelector(".kta-osm-popup .leaflet-popup-close-button").click(); });
  await p.waitForTimeout(400);
  await ouvrirUneFiche(p, "forages");
  const forage = await texte(p, ".kta-popup-point");
  verif("altitude donnée par le BRGM : sa ligne, pas de bouton, aucune requête", /Altitude du sol : 101,5 m/.test(forage) && !/IGN/.test(forage) &&
    !await vu(p, "[data-soussol-alti]") && s.n() === avant + 1, forage);
  verif("précision du point : deux-points à la française", /Précision du point : Précis : 25 m/.test(forage), forage);

  console.log("— S4 : texte piégé, octets invalides —");
  const PIEGE = "<img src=x onerror=window.__pirate=1>";
  s.etat.reponse = { octets: true, villes: [[PIEGE + "Ville", "<svg onload=window.__pirate=1>"], ["Orléans", "45"]], props: {
    CAVITE_LOCALISEE: { nom_cavite: PIEGE + "Carri@@re l'##", type_cavite: "<b>x</b>" },
    MVT_LOCALISE: { lieu_dit: "\"><script>window.__pirate=1</script>", com_lieu: PIEGE } } };
  await chercher(p, "Orléans");
  await attendre(p, function () { return !!document.querySelector("[data-ville]"); }, 5000);
  verif("ville à plusieurs réponses : choix proposé, texte piégé inerte", await p.evaluate(function () {
    return document.querySelectorAll("#kta-soussol-reponse img, #kta-soussol-reponse svg[onload]").length;
  }) === 0);
  await p.click("[data-ville='0']");
  await fini(p);
  e = await lireEtat(p);
  const nomCav = e.res.objets.find(function (o) { return o.c === "cavites"; }).nom;
  verif("octet latin-1 relu, lettre coupée retirée", /Carriére l'$/.test(nomCav), nomCav);
  for (const c of ["cavites", "mouvements"]) {
    await ouvrirUneFiche(p, c);
    const f = await texte(p, ".kta-popup-point");
    verif("fiche piégée (" + c + ") : montrée en texte, rien ne s'exécute", /<img src=x/.test(f) && await p.evaluate(function () {
      return !window.__pirate && !document.querySelector(".kta-popup-point img, #ktaSousSolBande img, #ktaSousSolBande script, .kta-popup-point script");
    }), f);
    await p.evaluate(function () { const x = document.querySelector(".kta-osm-popup .leaflet-popup-close-button"); if (x) x.click(); });
    await p.waitForTimeout(400);
  }
  await toutCocher(p);

  console.log("— S5 : une couche en panne —");
  s.etat.reponse = { panne: "MVT_LOCALISE" };
  await chercher(p, "46,5000 2,5000");
  await fini(p);
  e = await lireEtat(p);
  verif("les trois autres s'affichent, la panne est dite, relance proposée", e.res && e.res.couches.mouvements.erreur === "http" &&
    e.res.couches.forages.n === 1250 && /Mouvements de terrain/.test(await texte(p, ".kta-soussol-messages")) && await vu(p, "[data-g='rejouer']"),
    await texte(p, ".kta-soussol-messages"));
  await capture(p, "s5-panne");

  console.log("— S6 : zone vide, recherches qui se remplacent —");
  s.etat.reponse = { vide: true };
  const ign6 = s.etat.ign.length;
  await chercher(p, "46.5, 2.5");
  await fini(p);
  verif("zone vide : dite, avertissement en entier à l'écran, point GPS sans requête IGN", /Aucun point.*aucun point ne veut pas dire aucun danger/s.test(await texte(p, ".kta-soussol-messages")) &&
    await vu(p, ".kta-soussol-messages") && s.etat.ign.length === ign6, await texte(p, ".kta-soussol-messages"));
  await capture(p, "s6-vide");
  s.etat.reponse = { retard: 1500 };
  await chercher(p, "46.5, 2.5", 1);
  await p.waitForTimeout(300);
  verif("recherche en cours : dite", /en cours/.test(await texte(p, ".kta-soussol-messages")));
  await chercher(p, "46.6, 2.5", 3);
  await fini(p);
  e = await lireEtat(p);
  verif("nouvelle recherche : l'ancienne est abandonnée", e.res && e.res.zone.lat === 46.6 && e.res.zone.rayonKm === 3, e.res && e.res.zone);
  s.etat.reponse = {};
  await chercher(p, "95.2, 400.1");
  verif("point illisible : dit, avec un exemple", /illisible/.test(await texte(p, "#kta-soussol-reponse")), await texte(p, "#kta-soussol-reponse"));

  console.log("— S8 : zone gardée hors ligne —");
  await chercher(p, "46.5, 2.5", 1);
  await fini(p);
  await p.click(BANDE + " [data-g='garder']");
  await attendre(p, function () { return !!window.KtaSousSolCarte.etat().garde; }, 5000);
  verif("zone gardée : bouton éteint, date du relevé dans la bande", await p.evaluate(function () {
    return document.querySelector("[data-g='garder']").disabled;
  }) && /^Gardée le \d\d\/\d\d$/.test(await texte(p, ".kta-soussol-date")), await texte(p, ".kta-soussol-date"));
  await p.click(BANDE + " [data-g='fermer']");
  verif("fermer : bande retirée, page rendue", !await vu(p, ".kta-soussol-bande") &&
    !await p.evaluate(function () { return document.body.classList.contains("kta-osm-home-fs-lock"); }));
  await p.reload({ waitUntil: "domcontentloaded" });
  await attendre(p, PRET, 20000);
  await p.waitForSelector("#splashOverlay", { state: "detached", timeout: 25000 });
  await s.ctx.setOffline(true);
  const n8 = s.n();
  await parTuile(p);
  verif("hors ligne : la bande le dit, « Chercher ici » grisé, zones gardées à un toucher", /hors ligne/.test(await texte(p, BANDE + " .kta-soussol-raison")) &&
    await p.isDisabled(BANDE + " [data-g='ici']"), await texte(p, BANDE));
  await capture(p, "s8-bande-hors-ligne");
  await p.click(BANDE + " > [data-g='chercher']");
  await attendre(p, function () { return !!document.querySelector("#kta-soussol-gardees [data-ouvrir]"); }, 5000);
  verif("hors ligne : dit, zone listée avec son poids", /hors ligne/.test(await texte(p, "#kta-soussol-bloque")) && /(Ko|Mo)/.test(await texte(p, "#kta-soussol-gardees")),
    await texte(p, "#kta-soussol-gardees"));
  await capture(p, "s8-hors-ligne");
  await p.click("[data-ouvrir]");
  await attendre(p, function () { return !!window.KtaSousSolCarte.etat().res; }, 5000);
  await p.waitForTimeout(600);
  e = await lireEtat(p);
  verif("zone relue hors ligne : points, avertissement et date, zéro requête", e.res.objets.length === TOTAL && e.marqueurs > 0 &&
    /^Gardée le/.test(await texte(p, ".kta-soussol-date")) && s.n() === n8, { n: e.res.objets.length, m: e.marqueurs });
  await capture(p, "s8-relue");
  await p.click(BANDE + " [data-g='chercher']");
  await p.click("[data-suppr]");
  await p.click("#kta-confirm-oui");
  await p.waitForTimeout(500);
  verif("zone supprimée de l'appareil", (await p.evaluate(function () { return window.KtaSousSol.zones.lister(); })).length === 0 &&
    /Aucune/.test(await texte(p, "#kta-soussol-gardees")));
  await s.ctx.setOffline(false);
  verif("aucun autre domaine contacté", s.etat.autres.length === 0, s.etat.autres.slice(0, 3));
  await fermer(s);
}

async function coupuresEtTransparence(navig, fermer) {
  console.log("— S9 : coupures —");
  let s = await ouvrir(navig, { ls: { [CLE]: "0" } }), p = s.page;
  await parTuile(p);
  verif("case décochée : bande ouverte, dit coupé, « Chercher ici » grisé, zones gardées à un toucher", await p.evaluate(function (b) {
    const x = document.querySelector(b);
    return x.querySelector("[data-g='ici']").disabled && /coupé/.test(x.querySelector(".kta-soussol-raison").textContent) &&
      !!x.querySelector("[data-g='rallumer']") && /Zones gardées/.test(x.textContent);
  }, BANDE), await texte(p, BANDE));
  await capture(p, "s9-coupe");
  await parLoupe(p);
  verif("case décochée : fenêtre coupée, zones gardées seules", await vu(p, "#kta-soussol-bloque [data-r='rallumer']") && await vu(p, "#kta-soussol-gardees"));
  await p.evaluate(function () {
    const S = window.KtaSousSol;
    return Promise.all([S.chercher({ lat: 46.5, lon: 2.5, rayonKm: 1 }), S.chercherVille("Orléans"), S.altitude(46.5, 2.5)].map(function (x) {
      return x.catch(function () { /* attendu */ });
    }));
  });
  verif("case décochée : zéro requête, même appelé par le code", s.n() === 0, s.n());
  await fermer(s);
  s = await ouvrir(navig, { ls: { [CLE]: "1" }, incognito: true }); p = s.page;
  await p.evaluate(function () {
    document.getElementById("loaderSousSolBtn").click();
    return window.KtaSousSol.chercher({ lat: 46.5, lon: 2.5, rayonKm: 1 }).catch(function () { /* attendu */ });
  });
  await p.waitForTimeout(800);
  verif("incognito : outil fermé, zéro requête", s.n() === 0 && s.etat.tuiles === 0 && !await vu(p, FENETRE), s.n());
  await fermer(s);
  s = await ouvrir(navig, { ls: { [CLE]: "1", "myktamap_osm_view_opt_in": "0" } }); p = s.page;
  await parTuile(p);
  await chercher(p, "46.5, 2.5");
  await fini(p);
  verif("Vue carte coupée : résultats sur fond nu, aucune tuile demandée", (await lireEtat(p)).marqueurs > 0 && s.etat.tuiles === 0 &&
    /coupé/.test(await texte(p, "#ktaOsmHomeTuiles")), { t: s.etat.tuiles, pied: await texte(p, "#ktaOsmHomeTuiles") });
  await capture(p, "s9-fond-coupe");
  await p.click(BANDE + " [data-g='fermer']");
  await p.waitForTimeout(400);
  verif("fermé : la colonne Vue carte redevient masquée", !await vu(p, "#ktaOsmHomeMap") && s.etat.tuiles === 0);
  await fermer(s);

  console.log("— S10 : serveur dont la CSP ne connaît pas les domaines —");
  s = await ouvrir(navig, { ls: { [CLE]: "1" }, csp: function (c) {
    return c.replace(/(connect-src[^;]*) https:\/\/geoservices\.brgm\.fr https:\/\/data\.geoscience\.fr https:\/\/data\.geopf\.fr/, "$1"); } });
  p = s.page;
  await parTuile(p);
  await chercher(p, "46.5, 2.5");
  await fini(p);
  verif("message clair, sans parler de panne", /connect-src/.test(await texte(p, ".kta-soussol-messages")), await texte(p, ".kta-soussol-messages"));
  // Rien n'a été reçu : une date de réception ou un crédit BRGM laisserait croire le contraire.
  verif("rien de reçu : ni date, ni crédit BRGM, ni zone à garder", await p.evaluate(function (b) {
    const bande = document.querySelector(b);
    return !/\d\d\/\d\d|Reçues/i.test(bande.textContent + bande.querySelector(".kta-soussol-avert").getAttribute("aria-label")) && window.KtaSousSolCarte.creditHtml() === "" &&
      !bande.querySelector('[data-g="garder"], .kta-soussol-date');
  }, BANDE), await texte(p, BANDE));
  await capture(p, "s10-csp");
  await fermer(s);

  console.log("— S11 : transparence —");
  s = await ouvrir(navig, { ls: { [CLE]: "1" } }); p = s.page;
  await parTuile(p);
  await chercher(p, "Orléans");
  await fini(p);
  const contactes = Array.from(new Set(s.etat.brgm.concat(s.etat.ign).map(function (u) { return new URL(u).hostname; }))).concat("tile.openstreetmap.org", s.etat.autres);
  const dit = await p.evaluate(function () { return window.NetworkAudit.WHITELIST_HUMAN.join(" ") + " " + document.getElementById("loaderNetDocModal").textContent; });
  verif("tout domaine contacté est cité par « Que fait l'app sur le réseau ? »", contactes.length === 3 &&
    contactes.every(function (d) { return dit.indexOf(d) >= 0; }), contactes);
  verif("le journal réseau de l'app a vu les requêtes", await p.evaluate(function () {
    return window.NetworkAudit.getLog().filter(function (x) { return /geoservices\.brgm\.fr/.test(x.url); }).length;
  }) >= 5);
  await fermer(s);
}

// Cale le relevé fictif au milieu des points fabriqués : la carte de l'accueil montre ce plan.
async function caler(p) {
  await p.evaluate(function (c) {
    const id = window.PlanRegistry.getAll()[0].id;
    window.KmzExport.setCalibration(id, { pointA: { x: 0, y: 0, lat: c.lat + 0.002, lng: c.lon - 0.003 },
      pointB: { x: 4000, y: 2251, lat: c.lat - 0.002, lng: c.lon + 0.003 } });
    window.OsmHomePreview.refresh();
  }, CENTRE);
  await p.waitForTimeout(1500);
}

// Rectangle et entourage de l'icône : nom, taille de toucher, rangée partagée avec ses voisines, rien de recouvert.
const ICONE = function () {
  const b = document.getElementById("ktaOsmHomeSousSolBtn");
  b.scrollIntoView({ block: "center" });
  const r = b.getBoundingClientRect(), z = getComputedStyle(b, "::after"), num = function (v) { return parseFloat(v) || 0; };
  const bandeau = b.closest(".kta-osm-home-bandeau");
  const voisins = bandeau ? Array.from(bandeau.querySelectorAll("button")).filter(function (x) { return x !== b && x.getClientRects().length; }) : [];
  const q = voisins.map(function (x) { return x.getBoundingClientRect(); });
  // Le bandeau garde sa hauteur sans l'icône : elle n'a rien poussé.
  const haut = bandeau ? bandeau.getBoundingClientRect().height : 0;
  b.style.setProperty("display", "none", "important");
  const sans = bandeau ? bandeau.getBoundingClientRect().height : 0;
  b.style.removeProperty("display");
  const dessus = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { nom: b.getAttribute("aria-label"), titre: b.title, texte: b.textContent.trim(), w: r.width, h: Math.max(r.height, num(z.height)),
    dedans: r.left >= 0 && r.right <= window.innerWidth, touchable: !!dessus && !!dessus.closest("#ktaOsmHomeSousSolBtn"), voisins: voisins.length,
    pousse: haut - sans,
    recouvre: q.some(function (x) { return x.left < r.right - 0.5 && x.right > r.left + 0.5 && x.top < r.bottom - 0.5 && x.bottom > r.top + 0.5; }) };
};
async function icone(navig, fermer) {
  console.log("— S13 : l'icône de la carte —");
  const TAILLES = [["320", { width: 320, height: 640 }, "dark"], ["390", { width: 390, height: 844 }, "light"], ["390", { width: 390, height: 844 }, "dark"],
    ["tablette", { width: 820, height: 1180 }, "light"], ["pc", { width: 1440, height: 900 }, "dark"]];
  for (const t of TAILLES) {
    const nom = "s13-" + t[0] + "-" + t[2], doigt = t[0] !== "pc";
    const s = await ouvrir(navig, { taille: t[1], tactile: doigt, ls: { "myktamap_theme_v1": t[2] } }), p = s.page;
    verif(nom + " : aucun plan calé, l'icône est sous le message, nommée, sans texte", await vu(p, ".kta-osm-home-empty #ktaOsmHomeSousSolBtn"));
    let i = await p.evaluate(ICONE);
    verif(nom + " : 44 px, touchable", i.nom === "Sous-sol" && /BRGM/.test(i.titre) && !i.texte && i.w >= 44 && i.h >= 44 && i.dedans && i.touchable, i);
    await capture(p, nom + "-sans-plan");
    await caler(p);
    i = await p.evaluate(ICONE);
    verif(nom + " : plan calé, avec les autres outils, rien de poussé ni de recouvert", i.voisins >= 5 && i.pousse < 1 && !i.recouvre && i.dedans && i.touchable &&
      !i.texte && i.nom === "Sous-sol" && (!doigt || (i.w >= 32 && i.h >= 40)), i);
    await capture(p, nom + "-reduite");
    await p.evaluate(function () { document.getElementById("ktaOsmHomeFullBtn").click(); });
    await p.waitForTimeout(500);
    i = await p.evaluate(ICONE);
    verif(nom + " : carte agrandie, l'icône est là, dans l'écran", i.dedans && i.touchable && !i.recouvre && i.pousse < 1, i);
    await capture(p, nom + "-agrandie");
    await p.click("#ktaOsmHomeSousSolBtn");
    await p.waitForTimeout(700);
    const m = await p.evaluate(function (b) {
      const c = document.getElementById("ktaOsmHomeMap").getBoundingClientRect(), ici = document.querySelector(b + " [data-g='ici']").getBoundingClientRect();
      const bande = document.querySelector(b).getBoundingClientRect();
      return { carte: c.height / window.innerHeight, ici: ici.height > 0 && ici.bottom <= bande.bottom + 0.5 && ici.bottom <= window.innerHeight };
    }, BANDE);
    verif(nom + " : outil ouvert, carte à 35 % au moins, « Chercher ici » visible sans défiler", m.carte >= 0.35 && m.ici && s.n() === 0, m);
    await capture(p, nom + "-outil");
    await p.click(BANDE + " [data-g='ici']");
    await fini(p);
    await p.waitForTimeout(600);
    const g = await p.evaluate(function (b) {
      const c = document.getElementById("ktaOsmHomeMap").getBoundingClientRect(), a = document.querySelector(b + " .kta-soussol-avert"), t = a.querySelector("span");
      const l = parseFloat(getComputedStyle(t).lineHeight);
      return { carte: c.height / window.innerHeight, lignes: Math.round(t.getBoundingClientRect().height / l), h: a.getBoundingClientRect().height, texte: t.textContent, nom: a.getAttribute("aria-label") };
    }, BANDE);
    verif(nom + " : résultats, carte à 35 % au moins, zone entière recadrée, « Nouvelle recherche »", g.carte >= 0.35 && await vu(p, BANDE + " [data-g='nouvelle']") && !await vu(p, BANDE + " [data-g='ici']") &&
      await p.evaluate(function () {
        const m = document.getElementById("ktaOsmHomeMap").getBoundingClientRect(), c = document.querySelector(".kta-soussol-cercle").getBoundingClientRect();
        return !document.querySelector(".kta-soussol-vise") && c.top >= m.top && c.bottom <= m.bottom && c.left >= m.left && c.right <= m.right;
      }), g.carte);
    verif(nom + " : avertissement court, " + (t[0] === "320" ? "deux lignes au plus" : "une ligne") + ", 44 px, libellé entier", g.lignes <= (t[0] === "320" ? 2 : 1) && g.h >= 44 &&
      /^Indicatif, incomplet · En savoir plus$/.test(g.texte) && /aucun point ne veut pas dire aucun danger/.test(g.nom) && /\d{4}/.test(g.nom), g);
    await capture(p, nom + "-resultats");
    await p.click(BANDE + " [data-g='replier']");
    await p.waitForTimeout(500);
    const pli = await p.evaluate(function (b) {
      const c = document.getElementById("ktaOsmHomeMap").getBoundingClientRect(), x = document.querySelector(b).getBoundingClientRect();
      return { carte: c.height / window.innerHeight, contigu: Math.abs(c.bottom - x.top) < 1.5 };
    }, BANDE);
    verif(nom + " : bande réduite, la carte prend sa place, le titre seul reste", pli.carte > g.carte + 0.05 && pli.contigu && !await vu(p, BANDE + " .kta-soussol-puce") &&
      !await vu(p, BANDE + " .kta-soussol-avert") && await vu(p, BANDE + " [data-g='replier']"), { avant: g.carte, apres: pli });
    await capture(p, nom + "-bande-reduite");
    const pied = await p.evaluate(function () {
      const e = document.querySelector(".kta-osm-home-footer");
      return { h: e.getBoundingClientRect().height, texte: e.textContent.trim() };
    });
    verif(nom + " : pied réduit aux crédits, chaque source une fois, une ligne (deux au téléphone)", pied.h > 0 && pied.h <= (/^(320|390)/.test(t[0]) ? 46 : 26) &&
      pied.texte.split("OpenStreetMap").length === 2 && /BRGM/.test(pied.texte) && !/tile\.|⛶|🔒/.test(pied.texte), pied);
    await fermer(s);
  }
}

// Fichier et partage : ce que la page aurait enregistré, copié ou partagé, gardé en mémoire.
function espionner(page) {
  return page.evaluate(function () {
    window.__sorties = [];
    window.ktaEnregistrerFichier = function (blob, nom, surOk) { blob.text().then(function (x) { window.__sorties.push({ nom: nom, texte: x }); surOk(); }); };
    window.ktaCopierTexte = function (x) { window.__sorties.push({ nom: "copie", texte: x }); return Promise.resolve(true); };
  });
}
async function sortie(page) {
  await attendre(page, function () { return window.__sorties.length > 0; }, 5000);
  return page.evaluate(function () { return window.__sorties.shift(); });
}
async function resultats(navig, fermer) {
  console.log("— S14 : résumé, liste, copie, fichiers —");
  let s = await ouvrir(navig, { taille: { width: 390, height: 844 }, tactile: true }), p = s.page;
  await espionner(p);
  await p.evaluate(function () { navigator.share = function () { return Promise.resolve(); }; });   // appareil qui sait partager
  // Nom qu'un tableur prendrait pour une formule, altitude négative : l'un est neutralisé, l'autre reste un nombre.
  s.etat.reponse = { props: { CAVITE_LOCALISEE: { nom_cavite: "=HYPERLINK(\"http://x\";\"y\")" }, BSS_TOTAL_SANS_LABEL: { zsol: "-2.5" } } };
  await parTuile(p);
  await chercher(p, "46.5, 2.5", 1);
  await fini(p);
  await p.waitForTimeout(700);
  const cases = await p.evaluate(function () { return Array.from(document.querySelectorAll(".kta-soussol-case")).map(function (b) { return b.textContent; }); });
  verif("résumé : le plus proche, le forage le plus profond, la liste, puis la coupe", cases.length === 4 && /proche0 m/.test(cases[0]) && /profond44 m/.test(cases[1]) && /1.309/.test(cases[2]), cases);
  await p.click(".kta-soussol-case[data-g='profond']");
  await p.waitForTimeout(700);
  const fiche = await texte(p, ".kta-popup-point");
  verif("toucher « le plus profond » : sa fiche, point au milieu de la carte", /Profondeur atteinte : 44 m/.test(fiche) && await vu(p, "[data-soussol-copier]"), fiche);
  const n = s.n();
  await p.evaluate(function () { document.querySelector("[data-soussol-copier]").click(); });
  let x = await sortie(p);
  verif("copier : texte, position, source, licence avec son lien, date, avertissement", /Profondeur atteinte : 44 m/.test(x.texte) && /Position : 46[.,]\d+/.test(x.texte) &&
    /BRGM, Licence Ouverte 2\.0 \(https:\/\/\S*etalab\S*\).*\d{4}/.test(x.texte) && /aucun danger/.test(x.texte), x.texte);
  const boutons = await p.evaluate(function () {
    return Array.from(document.querySelectorAll(".kta-popup-point button")).map(function (b) { return b.textContent.trim(); });
  });
  verif("copier sans requête ; aucun bouton Partager, même si l'appareil le permet", s.n() === n && !boutons.some(function (b) { return /partag/i.test(b); }), boutons);
  await capture(p, "s14-fiche");
  await p.evaluate(function () { const f = document.querySelector(".kta-popup-fermer, .kta-osm-popup .leaflet-popup-close-button"); if (f) f.click(); });
  await p.waitForTimeout(400);
  await p.click(".kta-soussol-case[data-g='liste']");
  await p.waitForTimeout(400);
  const lignes = function () {
    return p.evaluate(function () {
      return Array.from(document.querySelectorAll(".kta-soussol-liste .kta-soussol-ligne")).map(function (l) {
        return { d: Number(l.querySelector(".kta-soussol-mesures b").textContent.replace(/[^\d]/g, "")), p: Number(((l.querySelector(".kta-soussol-mesures small") || {}).textContent || "").replace(/[^\d]/g, "")) };
      });
    });
  };
  let l = await lignes();
  verif("liste : cent lignes d'abord, de la plus proche à la plus lointaine", l.length === 100 && l.every(function (v, i) { return !i || v.d >= l[i - 1].d; }), l.length);
  await p.click(".kta-soussol-liste [data-l='suite']");
  verif("« Afficher la suite » : cent de plus", (await lignes()).length === 200);
  await capture(p, "s14-liste");
  const LISTE = "#kta-sous-sol-liste", c = await p.evaluate(CONTRASTE, LISTE + " *"), m = await p.evaluate(MESURE, LISTE);
  verif("liste : entière, touchable, lisible", !m.hors.length && !m.petits.length && !c.length, { m: m, c: c });
  await p.check("[name='kta-soussol-tri'][value='profondeur']");
  l = await lignes();
  verif("tri par profondeur : la plus grande d'abord", l.length === 100 && l[0].p === 44 && l.every(function (v, i) { return !i || v.p <= l[i - 1].p; }), l.slice(0, 3));
  await p.click(LISTE + " .kta-soussol-puce[data-c='forages']");
  await p.waitForTimeout(300);
  verif("case décochée dans la liste : la liste, la carte et la bande suivent", (await lignes()).length === 59 &&
    await p.getAttribute(BANDE + " .kta-soussol-puce[data-c='forages']", "aria-pressed") === "false" && /59/.test(await texte(p, ".kta-soussol-case[data-g='liste']")));
  await p.click(LISTE + " [data-l='fichier']");
  await p.waitForTimeout(300);
  verif("enregistrer : ce que le fichier révèle est écrit avant les boutons", await p.evaluate(function () {
    const f = document.getElementById("kta-sous-sol-fichier");
    return /voit l'endroit/.test(f.textContent) && f.querySelector(".kta-soussol-note").getBoundingClientRect().bottom <= f.querySelector("[data-f='csv']").getBoundingClientRect().top;
  }), await texte(p, "#kta-sous-sol-fichier"));
  await capture(p, "s14-fichier");
  await p.click("[data-f='csv']");
  x = await sortie(p);
  const rangs = x.texte.split("\r\n");
  verif("tableur : calques cochés seulement, source, licence et date sur chaque ligne, formule neutralisée", /^MyKTAMap_SousSol_\d{4}-\d\d-\d\d\.csv$/.test(x.nom) && rangs.length === 61 &&
    rangs.slice(1, 60).every(function (r) { return /;BRGM;Licence Ouverte 2\.0 \(Etalab\);https:.*;\d{4}-\d\d-\d\d$/.test(r); }) && /;"'=HYPERLINK/.test(x.texte) && !/;"?=/.test(x.texte), { nom: x.nom, r: rangs.length, l: rangs[1] });
  await p.waitForTimeout(400);
  await p.click(LISTE + " .kta-soussol-puce[data-c='forages']");
  await p.click(LISTE + " [data-l='fichier']");
  await p.waitForTimeout(300);
  await p.click("[data-f='geojson']");
  x = await sortie(p);
  const g = JSON.parse(x.texte);
  verif("carte : GeoJSON complet, nombre négatif gardé, source et licence", g.features.length === TOTAL && g.licence === "Licence Ouverte 2.0 (Etalab)" && /etalab/.test(g.licence_url) &&
    g.features.some(function (f) { return f.properties.altitude_sol_m === -2.5 && f.geometry.coordinates[0] > 2 && f.geometry.coordinates[1] > 46; }), g.features[0]);
  await p.waitForTimeout(400);
  await p.click(".kta-soussol-liste .kta-soussol-ligne");
  await p.waitForTimeout(700);
  verif("toucher une ligne : liste fermée, sa fiche ouverte, aucune requête", !await vu(p, LISTE) && await vu(p, FICHE) && s.n() === n);
  await fermer(s);

  console.log("— S15 : volume maximal —");
  s = await ouvrir(navig, { taille: { width: 1024, height: 1366 }, tactile: true }); p = s.page;
  s.etat.reponse = { maximum: true };
  await parTuile(p);
  await chercher(p, "46.5, 2.5", 1);
  // Repères ajoutés par image affichée : posés d'un coup, plusieurs centaines figent l'écran d'une tablette.
  await p.evaluate(function () {
    window.__lots = [0];
    const tour = function () { window.__lots.push(0); requestAnimationFrame(tour); };
    requestAnimationFrame(tour);
    new MutationObserver(function (l) {
      l.forEach(function (m) { m.addedNodes.forEach(function (x) { if (x.classList && x.classList.contains("kta-soussol-pt")) window.__lots[window.__lots.length - 1]++; }); });
    }).observe(document.getElementById("ktaOsmHomeMap"), { childList: true, subtree: true });
  });
  await fini(p);
  await p.waitForTimeout(1500);
  const poids = function () {
    return p.evaluate(function () {
      const t = Array.from(document.querySelectorAll(".kta-soussol-pt")), images = new Set();
      let somme = 0, lourds = 0;
      t.forEach(function (e) {
        const b = e.querySelector("b"), r = e.querySelector(".kta-soussol-groupe");
        somme += b ? Number(b.textContent.replace(/\D/g, "")) : 1;
        if (!r) return;
        const st = getComputedStyle(r);
        images.add(st.backgroundImage);
        if (st.boxShadow !== "none" || /gradient/.test(st.backgroundImage)) lourds++;
      });
      const m = document.getElementById("ktaOsmHomeMap").getBoundingClientRect();
      return { n: t.length, somme: somme, lourds: lourds, images: images.size, lot: Math.max.apply(null, window.__lots), place: Math.round(m.width * m.height / (44 * 44)), etat: window.KtaSousSolCarte.etat().marqueurs };
    });
  };
  const v = await poids(), e = await lireEtat(p);
  verif("cinq pages lues, dites tronquées, aucun point perdu au regroupement", e.res.couches.forages.n === 5000 && e.res.couches.forages.tronque && e.res.objets.length === 7400 && v.somme === 7400, { s: v.somme, c: e.res.couches });
  verif("repères bornés par la place à l'écran, posés cent par image au plus", v.n < v.place && v.n === v.etat && v.lot <= 100, v);
  verif("pastilles en images partagées : ni dégradé ni ombre repeints à chaque image", v.lourds === 0 && v.images < 120, v);
  await p.evaluate(function () { window.__lots = [0]; });
  await p.mouse.move(512, 500);
  await p.mouse.wheel(0, -120);
  await p.waitForTimeout(1500);
  const w = await poids();
  verif("zoom : mêmes bornes", w.n < w.place * 1.7 && w.n > 50 && w.n === w.etat && w.lot <= 100, w);
  await p.click(".kta-soussol-case[data-g='liste']");
  await p.waitForTimeout(400);
  verif("liste du volume maximal : cent lignes dans la page", await p.evaluate(function () { return document.querySelectorAll(".kta-soussol-liste .kta-soussol-ligne").length; }) === 100);
  await fermer(s);
}

async function avecPlanCale(navig, fermer) {
  console.log("— S12 : avec un plan calé —");
  const s = await ouvrir(navig, { ls: { [CLE]: "1" } }), p = s.page;
  await caler(p);
  verif("bouton de la carte visible au PC", await vu(p, "#ktaOsmHomeSousSolBtn") && await vu(p, "#ktaOsmHomePlanSelect"));
  await p.click("#ktaOsmHomeSousSolBtn");
  await attendre(p, function () { return !!window.KtaSousSolCarte.etat().visee; }, 5000);
  await p.waitForTimeout(600);
  // Cercle entier à l'écran, posé au centre de la carte ; `etat().visee` est lu sur le cercle dessiné.
  const cercle = function () {
    return p.evaluate(function () {
      const c = document.querySelector(".kta-soussol-vise"), m = document.getElementById("ktaOsmHomeMap").getBoundingClientRect();
      if (!c) return null;
      const r = c.getBoundingClientRect();
      return { dx: Math.abs(r.left + r.width / 2 - m.left - m.width / 2), dy: Math.abs(r.top + r.height / 2 - m.top - m.height / 2),
        entier: r.left >= m.left && r.right <= m.right && r.top >= m.top && r.bottom <= m.bottom, w: r.width, v: window.KtaSousSolCarte.etat().visee };
    });
  };
  const c0 = await cercle();
  verif("bouton de la carte : bande prête, ni fenêtre ni requête, cercle entier au centre, ce qui part est écrit", s.n() === 0 && !await vu(p, FENETRE) &&
    c0 && c0.entier && c0.dx < 3 && c0.dy < 3 && c0.v.rayonM === 1000 && /geoservices\.brgm\.fr/.test(await texte(p, BANDE)), c0);
  await capture(p, "s12-prete");
  await p.mouse.move(600, 300);
  await p.mouse.down();
  await p.mouse.move(520, 260, { steps: 6 });
  await p.waitForTimeout(200);     // sans élan : la carte ne quitte pas les points fabriqués
  await p.mouse.up();
  await p.waitForTimeout(700);
  await p.check("[name='kta-soussol-rayon-ici'][value='3']");
  await p.waitForTimeout(400);
  const c1 = await cercle();
  verif("carte bougée, rayon changé : le cercle suit, reste entier, zéro requête", s.n() === 0 && c1 && c1.entier && c1.dx < 3 && c1.dy < 3 &&
    c1.v.rayonM === 3000 && c1.v.lon !== c0.v.lon, c1);
  await p.click(BANDE + " [data-g='ici']");
  await fini(p);
  let e = await lireEtat(p);
  const env = new URL(s.etat.brgm[0]).searchParams.get("BBOX").split(",").slice(0, 4).map(Number), dLat = 3 / 111.32, dLon = dLat / Math.cos(c1.v.lat * Math.PI / 180);
  verif("« Chercher ici » envoie la zone du cercle montré", e.res && e.res.zone.lat === c1.v.lat && e.res.zone.lon === c1.v.lon && e.res.zone.rayonKm === 3 &&
    [c1.v.lat - dLat, c1.v.lon - dLon, c1.v.lat + dLat, c1.v.lon + dLon].every(function (v, i) { return Math.abs(v - env[i]) < 0.002; }), { env: env, c: c1.v });
  await p.waitForTimeout(600);
  verif("zone affichée : « Nouvelle recherche » à la place de « Chercher ici », plus de cercle visé", await vu(p, BANDE + " [data-g='nouvelle']") && !await vu(p, BANDE + " [data-g='ici']") && !await vu(p, ".kta-soussol-vise"));
  await p.mouse.move(600, 300);
  await p.mouse.down();
  await p.mouse.move(450, 300, { steps: 6 });
  await p.mouse.up();
  await p.waitForTimeout(700);
  const n1 = s.n();
  verif("carte bougée : aucun cercle pointillé, rien ne se prépare", !await vu(p, ".kta-soussol-vise") && !await vu(p, BANDE + " [data-g='ici']"));
  await capture(p, "s12-bougee-calme");
  await p.click(BANDE + " [data-g='nouvelle']");
  await p.waitForTimeout(500);
  verif("« Nouvelle recherche » : « Chercher ici » revient, avec son cercle, rien d'envoyé", !await p.isDisabled(BANDE + " [data-g='ici']") && await vu(p, ".kta-soussol-vise") && s.n() === n1);
  await capture(p, "s12-bougee");
  await p.click(BANDE + " [data-g='annulerVise']");
  await p.waitForTimeout(300);
  verif("« Annuler » : le cercle repart, les résultats restent", !await vu(p, ".kta-soussol-vise") && !!(await lireEtat(p)).res && s.n() === n1);
  verif("plan toujours sélectionné, aucune session écrite", await vu(p, "#ktaOsmHomePlanSelect") && await p.evaluate(function () {
    return !Object.keys(localStorage).some(function (k) { return /session_v1/.test(k); });
  }));
  await capture(p, "s12-plan");
  await p.evaluate(function () { document.getElementById("ktaOsmHomeFullBtn").click(); });
  await p.waitForTimeout(300);
  verif("réduire la carte ferme l'outil", !await vu(p, ".kta-soussol-bande") && await vu(p, "#ktaOsmHomeMap"));
  const n = s.n();
  await p.evaluate(function () { document.getElementById("ktaOsmHomeSousSolBtn").click(); });
  await p.waitForTimeout(600);
  e = await lireEtat(p);
  verif("rouvert : mêmes résultats, zéro requête, pas de fenêtre", e.res && e.marqueurs > 0 && s.n() === n && !await vu(p, FENETRE), { n: s.n() - n, m: e.marqueurs });
  await fermer(s);
}

async function ecrans(navig, fermer) {
  console.log("— T : cases de Configuration, 390 px —");
  for (const theme of ["dark", "light"]) {
    const s = await ouvrir(navig, { taille: { width: 390, height: 844 }, tactile: true, ls: { "myktamap_theme_v1": theme } }), p = s.page;
    await p.evaluate(function () {
      document.getElementById("loaderConfigBtn").click();
      document.getElementById("loaderSousSolCb").closest(".kta-aide-section").scrollIntoView({ block: "center" });
    });
    await p.waitForTimeout(500);
    const cases = await p.evaluate(function () {
      return ["loaderOsmOptInCb", "loaderSousSolCb"].map(function (id) {
        const c = document.getElementById(id), l = c.closest("label"), r = l.getBoundingClientRect();
        return { coche: c.checked, titre: l.querySelector("strong").textContent, dedans: r.width > 0 && r.left >= 0 && r.right <= window.innerWidth };
      });
    });
    verif("deux cases, une par usage, cochées par défaut, entières (" + theme + ")", cases[0].titre === "Fonds de carte" && cases[1].titre === "Outil Sous-sol" &&
      cases.every(function (x) { return x.coche && x.dedans; }), cases);
    await capture(p, "cases-" + theme);
    await fermer(s);
  }
  const TAILLES = [["390px", { width: 390, height: 844 }, "dark"], ["390px", { width: 390, height: 844 }, "light"],
    ["tablette", { width: 820, height: 1180 }, "dark"], ["paysage", { width: 1180, height: 820 }, "light"], ["couche", { width: 844, height: 390 }, "dark"]];
  for (const t of TAILLES) {
    const nom = t[0] + "-" + (t[2] === "light" ? "clair" : "sombre");
    console.log("— T : " + nom + " —");
    const s = await ouvrir(navig, { taille: t[1], tactile: true, ls: { [CLE]: "1", "myktamap_theme_v1": t[2] } }), p = s.page;
    verif("thème appliqué", await p.evaluate(function () { return document.documentElement.classList.contains("kta-theme-light"); }) === (t[2] === "light"));
    await parTuile(p);
    await capture(p, nom + "-prete");
    const pr = await p.evaluate(MESURE, BANDE), cp = await p.evaluate(CONTRASTE, BANDE + " *");
    const part = await p.evaluate(function () { return document.getElementById("ktaOsmHomeMap").getBoundingClientRect().height / window.innerHeight; });
    const mini = t[0] === "couche" ? 0.35 : 0.4;   // téléphone couché : bandeau et pied prennent déjà un tiers de l'écran
    verif("bande prête : entière, touchable, lisible, carte à " + mini * 100 + " % au moins, zéro requête", !pr.hors.length && !pr.petits.length && !cp.length && part >= mini && s.n() === 0,
      { m: pr, c: cp, part: part });
    await parLoupe(p);
    await capture(p, nom + "-recherche");
    let m = await p.evaluate(MESURE, FENETRE), c = await p.evaluate(CONTRASTE, FENETRE + " *");
    verif("fenêtre de recherche : entière, touchable, lisible", !m.hors.length && !m.petits.length && !c.length, { m: m, c: c });
    const croix = await p.evaluate(function (f) {
      const r = document.querySelector(f + " .kta-panneau-close").getBoundingClientRect();
      const b = document.querySelector(f + " .kta-readme-modal-boite").getBoundingClientRect();
      return { haut: r.top - b.top, droite: b.right - r.right };
    }, FENETRE);
    verif("croix en haut à droite", croix.haut < 30 && croix.droite >= 0 && croix.droite < 30, croix);
    await chercher(p, "Orléans", 1);
    await fini(p);
    await p.waitForTimeout(600);
    await capture(p, nom + "-resultats");
    m = await p.evaluate(MESURE, BANDE);
    c = await p.evaluate(CONTRASTE, BANDE + " *");
    verif("bande de résultats : entière, touchable, lisible", !m.hors.length && !m.petits.length && !c.length, { m: m, c: c });
    const h = await p.evaluate(function () { return document.getElementById("ktaOsmHomeMap").getBoundingClientRect().height / window.innerHeight; });
    verif("la carte garde au moins " + mini * 100 + " % de l'écran", h >= mini, h);
    await ouvrirUneFiche(p, "carrieres");
    await p.waitForTimeout(300);
    await capture(p, nom + "-fiche");
    c = await p.evaluate(CONTRASTE, ".kta-popup-point *");
    verif("fiche d'un point lisible", await vu(p, "[data-soussol-alti]") && !c.length, c);
    await fermer(s);
  }
}

async function jouer(navig) {
  const erreurs = [];
  const fermer = async function (s) { erreurs.push.apply(erreurs, s.etat.erreurs); await s.ctx.close(); };
  for (const partie of [envoiEtResultats, coupuresEtTransparence, avecPlanCale, icone, resultats, ecrans]) {
    if (process.env.PARTIE && process.env.PARTIE.split(",").indexOf(partie.name) < 0) continue;
    try { await partie(navig, fermer); } catch (e) { verif(partie.name + " interrompu : " + (e && e.stack || e), false); }
  }
  verif("aucune erreur de page ni clé de texte manquante", erreurs.length === 0, erreurs.slice(0, 4));
}

(async function () {
  try {
    for (const nom of nav.moteurs()) {
      moteur = nom;
      const navig = await nav.lancerMoteur(nom);
      if (!navig) continue;
      console.log("\n══ " + nom + " ══");
      await jouer(navig);
      await navig.close();
    }
  } finally {
    await nav.fermerTout();
    server.close();
    console.log(problemes.length ? "\n❌ " + problemes.length + " problème(s)" : "\n✅ outil Sous-sol");
    process.exit(problemes.length ? 1 : 0);
  }
})();
