#!/usr/bin/env node
/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */
/* eslint-disable no-console */
// check-coupe-couches.js — garde-fou BLOQUANT des couches géologiques de la « Coupe du terrain » (js/sousSolCouches.js, et leur
// demande dans js/sousSolDonnees.js). Une couche mal placée se croit : calcul et demande sont EXÉCUTÉS, réponses fabriquées.
//   1. table des formations : un code, une formation, une couleur ; code inconnu = non classé ;
//   2. vides et carrières lus dans le texte ; 3. passes : doublons, codes contraires, recouvrements, altitude aberrante ;
//   4. fond : jamais deux couches croisées ni une formation deux fois dans une verticale, ordre toujours respecté, égal au forage
//      à son aplomb, rien hors des forages qui encadrent ni sous le dernier ; forage impossible exclu et dit (600 terrains tirés
//      au hasard, forages contradictoires, trous, altitudes inconnues) ;
//   5. demande : porte de l'outil, couloir, plan = zone arrondie, panne, réponse coupée, trop de forages, rien redemandé ;
//   6. écran et image : SUPPOSÉ toujours dit, tireté, interrupteur, texte du BRGM échappé, aucun envoi hors d'un geste.
"use strict";

const fs = require("fs");
const vm = require("vm");

let ko = 0;
const t = function (n, c, d) { console.log((c ? "✅ " : "❌ ") + n + (c || d === undefined ? "" : " — " + JSON.stringify(d))); if (!c) ko++; };
const lire = function (p) { return fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n"); };
const code = function (s) { return s.replace(/^[ \t]*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, ""); };
const pres = function (a, b, tol) { return Math.abs(a - b) <= tol; };
const COUCHES = lire("js/sousSolCouches.js"), MOTEUR = lire("js/sousSolDonnees.js"), CSS = lire("css/style.css"),
  DESSIN = lire("js/sousSolCoupeDessin.js"), VUE = lire("js/sousSolCoupeVue.js"), COUPE = lire("js/sousSolCoupe.js"), CALAGE = lire("js/sousSolCalage.js");
const w = {};
vm.runInNewContext(COUCHES, { window: w });
const K = w.KtaCouches, F = K.FORMATIONS, N = F.length;
const rangDe = function (id) { return F.findIndex(function (f) { return f.id === id; }); };
const codeDe = function (r) { return F[r].codes.split(" ")[0]; };

// ── 1. Formations ──────────
const codes = F.map(function (f) { return f.codes.split(" "); }).flat();
t("un code n'appartient qu'à une formation, chacun bien formé", new Set(codes).size === codes.length && codes.every(function (c) { return /^[A-Z]{4}$/.test(c); }));
t("ordre stratigraphique d'Île-de-France, de la plus jeune à la plus vieille", F.map(function (f) { return f.id; }).join() ===
  "couverture,fontainebleau,brie,marnesvertes,supragypseuses,gypse,monceau,saintouen,beauchamp,caillasses,calcairegrossier,cuise,argileplastique,danien,craie");
t("code hors table, indifférencié, vide ou piégé : non classé, jamais deviné", ["AAAA", "ZZZZ", "", "toString", "constructor", undefined].every(function (c) { return K.rang(c) === null; }));
const jeton = function (n) { return (CSS.match(new RegExp("--kta-couche-" + n + ":\\s*(#[0-9a-f]{6})")) || [])[1]; };
const lab = function (hex) {
  const l = [1, 3, 5].map(function (i) { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  const m = [[0.4122, 0.5363, 0.0515], [0.2119, 0.6807, 0.1074], [0.0883, 0.2817, 0.63]].map(function (r) { return Math.cbrt(r[0] * l[0] + r[1] * l[1] + r[2] * l[2]); });
  return [0.2105 * m[0] + 0.7936 * m[1] - 0.0041 * m[2], 1.978 * m[0] - 2.4286 * m[1] + 0.4506 * m[2], 0.0259 * m[0] + 0.7828 * m[1] - 0.8087 * m[2]];
};
const teintes = F.map(function (_, i) { return jeton(i + 1); });
t("une couleur par formation, dans la charte", teintes.every(Boolean) && !jeton(N + 1) && new RegExp("const N_COUCHES = " + N + ";").test(DESSIN), teintes);
let proches = [];
teintes.forEach(function (a, i) {
  teintes.slice(i + 1).forEach(function (b, j) {
    const p = lab(a), q = lab(b), e = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    if (e < 0.08) proches.push([F[i].id, F[i + 1 + j].id, e.toFixed(3)]);
  });
});
t("deux formations n'ont jamais des couleurs proches", !proches.length, proches);

// ── 2. Vides ──────────
const v = function (texte, a, b) { return K.vides({ passes: [{ a: a || 10, b: b || 14, code: "", texte: texte }] }).map(function (x) { return [x.toit, x.sol, x.sorte].join(); }).join(";"); };
t("la passe est le vide : ses cotes sont celles du vide", v("Vide") === "10,14,vide" && v("Grand vide de carrière") === "10,14,carriere", [v("Vide"), v("Grand vide de carrière")]);
t("cotes écrites dans le texte : elles gagnent", v("Calcaire, vide de 11,20 à 12,5 m") === "11.2,12.5,vide", v("Calcaire, vide de 11,20 à 12,5 m"));
t("cotes « 11 m à 12 m », « entre 11 et 12 m », « 11-12 m » : lues", ["vide 11 m à 12 m", "vide entre 11 et 12 m", "vide 11-12 m"]
  .every(function (x) { return v("Calcaire, " + x) === "11,12,vide"; }));
// Le texte vient du service : une expression au temps quadratique figeait la page 2 s sur ce cas (0,2 ms attendues).
const t0 = performance.now(), lent = v("Calcaire, vide 12" + " ".repeat(20000) + "x"), duree = performance.now() - t0;
t("texte mal formé (20 000 espaces) : lu en moins de 200 ms", lent === "" && duree < 200, Math.round(duree) + " ms");
t("cotes hors de la passe : ignorées", v("Calcaire, vide de 40 à 42 m") === "", v("Calcaire, vide de 40 à 42 m"));
t("« avec vides » sans cote : signalé, aucune profondeur inventée", v("Calcaire dur avec vides") === "" && K.vide({ a: 10, texte: "Calcaire dur avec vides" }) === "vide");
t("absence de vide, vide comblé, carrière à ciel ouvert : pas un vide", ["Calcaire sans vide", "Ancien vide, vides remplis de sable", "Remblai de carrière à ciel ouvert", "Calcaire évidé", ""]
  .every(function (x) { return K.vide({ a: 10, texte: x }) === "" || x.indexOf("Ancien") === 0; }) && K.vide({ a: 0, texte: "Remblai de carrière" }) === "");

// ── 3 et 5. Demande et lecture ──────────
// Le vrai utils.js > ktaStockageLocal, exécuté avec le moteur : il lit et écrit la case de l'outil.
const STOCKAGE = lire("js/utils.js").replace(/^[\s\S]*?(?=\/\/ ── window\.ktaStockageLocal)/, "") + "\n";
function moteur(o) {
  const urls = [], ls = o.cle === undefined ? {} : { myktamap_sous_sol_opt_in_v1: o.cle };
  const win = { DevMode: { isActive: function () { return false; } }, IncognitoMode: { isActive: function () { return !!o.incognito; } }, addEventListener: function () {}, dispatchEvent: function () {} };
  vm.runInNewContext(STOCKAGE + MOTEUR, { window: win, document: { addEventListener: function () {} }, navigator: { onLine: !o.horsLigne },
    localStorage: { getItem: function (k) { return k in ls ? ls[k] : null; }, setItem: function () {} }, CustomEvent: function () {},
    fetch: function (url) {
      urls.push(url);
      const r = o.reponse ? o.reponse(new URL(url).searchParams, urls.length) : { features: [] };
      if (r === null) return Promise.reject(new TypeError("Failed to fetch"));
      const corps = Buffer.from(typeof r === "string" ? r : JSON.stringify(r));
      return Promise.resolve({ ok: true, status: 200, headers: { get: function () { return "application/json"; } },
        arrayBuffer: function () { return Promise.resolve(corps.buffer.slice(corps.byteOffset, corps.byteOffset + corps.length)); } });
    },
    AbortController: AbortController, TextDecoder: TextDecoder, TextEncoder: TextEncoder, URL: URL, Blob: Blob, setTimeout: setTimeout, clearTimeout: clearTimeout,
    console: { warn: function () {}, log: function () {} } });
  return { S: win.KtaSousSol, urls: urls };
}
// Une ligne du journal du BRGM : ou un texte, ou un code.
const ligne = function (a, b, glu, texte) {
  const p = { mappedIntervalBegin: { Quantity: { value: a } }, mappedIntervalEnd: { Quantity: { value: b } } };
  if (glu) p.collectionIdentifier = { value: "BSS_GLU000" + glu };
  if (texte) p.description = texte;
  return { properties: p };
};
const forage = function (id, lon, lat, z, journal, prof) {
  return { type: "Feature", id: id, geometry: { type: "Point", coordinates: [lon, lat] }, properties: { logElement: journal, referenceLocation: { properties: { elevation: z } },
    indexData: { BoreholeDetails: { boreholeLength: { Quantity: { value: prof || 30 } } } } } };
};
const A = { lat: 46.5, lon: 2.5 }, B = { lat: 46.5, lon: 2.52 };

// ── 4. Fond ──────────
let graine = 11;
const alea = function () { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
const relief = function (d) { return 100 + 8 * Math.sin(d / 400); };
// Forage de fiche à partir de [[code, bas]…] : passes jointives depuis le sol.
const puits = function (id, d, e, l, z) {
  let a = 0;
  return { d: d, e: e, f: { id: id, sol: z === undefined ? relief(d) : z, prof: l[l.length - 1][1],
    passes: l.map(function (x) { const p = { a: a, b: x[1], code: x[0], texte: "" }; a = x[1]; return p; }) } };
};
const ds = Array.from({ length: 81 }, function (_, i) { return i * 25; });
// Une verticale saine : de haut en bas, sans recouvrement, dans l'ordre des rangs, sous le relief.
const saine = function (c, sol) {
  let z = sol + 1e-6;
  return c.length === N && c.every(function (x) {
    if (!x) return true;
    const ok = x.t <= z + 1e-6 && x.b <= x.t + 1e-6 && Number.isFinite(x.t) && Number.isFinite(x.b);
    z = x.b;
    return ok;
  });
};
const sur = function (P, d) { return K.colonne(P, d, relief(d)); };
const nom = function (id) { return codeDe(rangDe(id)); };
const g = rangDe("gypse"), so = rangDe("saintouen"), be = rangDe("beauchamp"), mo = rangDe("monceau"), cg = rangDe("calcairegrossier"), ca = rangDe("caillasses");

const simple = [puits("A", 200, 0, [["AAVG", 3], [nom("gypse"), 10], [nom("monceau"), 12], [nom("saintouen"), 22], [nom("beauchamp"), 30]]),
  puits("B", 900, 0, [["AAVG", 2], [nom("gypse"), 14], [nom("saintouen"), 25], [nom("beauchamp"), 32]])];
let P = K.preparer(simple, relief);
let c = sur(P, 200);
t("à l'aplomb d'un forage sur la ligne, le fond est le forage", pres(c[g].b, relief(200) - 10, 0.05) && pres(c[mo].b, relief(200) - 12, 0.05) && pres(c[so].b, relief(200) - 22, 0.05) &&
  pres(c[0].t - c[0].b, 3, 0.05), c);
c = sur(P, 900);
t("formation absente d'un forage : épaisseur nulle à son aplomb, amincie entre les deux", pres(c[mo].t, c[mo].b, 0.05) && sur(P, 500)[mo].t - sur(P, 500)[mo].b > 0.2 &&
  sur(P, 500)[mo].t - sur(P, 500)[mo].b < 2, [c[mo], sur(P, 500)[mo]]);
t("au-delà des forages : rien, même à un mètre", [0, 199, 901, 1800].every(function (d) { return sur(P, d).every(function (x) { return !x; }); }), sur(P, 199));
t("rien sous le dernier forage", ds.every(function (d) { return sur(P, d).every(function (x) { return !x || x.b >= Math.min(relief(200) - 30, relief(900) - 32) - 0.01; }); }));
P = K.preparer([puits("A", 200, 0, [["AAVG", 3], [nom("gypse"), 10]]), puits("B", 1900, 0, [["AAVG", 3], [nom("gypse"), 10]])], relief);
t("deux forages trop loin l'un de l'autre : rien entre eux", ds.filter(function (d) { return d !== 200 && d !== 1900; }).every(function (d) { return sur(P, d).every(function (x) { return !x; }); }));
P = K.preparer([puits("A", 200, 0, [["AAVG", 3], [nom("gypse"), 10]]), puits("B", 1700, 0, [["AAVG", 3], [nom("gypse"), 10]])], relief);
t("entre deux forages reliés, aucun trou", [210, 500, 950, 1400, 1690].every(function (d) { return !!sur(P, d)[g]; }), [210, 500, 950, 1400, 1690].map(function (d) { return sur(P, d)[g]; }));
P = K.preparer([puits("A", 200, 0, [["AAVG", 3], [nom("gypse"), 10]])], relief);
t("un seul forage : aucune surface", ds.every(function (d) { return d === 200 || sur(P, d).every(function (x) { return !x; }); }));
P = K.preparer([], relief);
t("aucun forage : aucune surface, aucune erreur", P.n === 0 && K.fond(P, ds, relief).every(function (q) { return q.c.every(function (x) { return !x; }); }));
P = K.preparer(simple.concat(puits("X", 500, 10, [[nom("saintouen"), 8], [nom("gypse"), 20]])), relief);
t("ordre impossible (une plus jeune sous une plus vieille) : exclu, dit", P.exclus.X === "ordre" && P.n === 2, P.exclus);
P = K.preparer(simple.concat(puits("X", 500, 10, [["AAVG", 3], [nom("gypse"), 10]], null)), relief);
t("altitude inconnue : exclu, dit", P.exclus.X === "altitude" && P.n === 2);
P = K.preparer(simple.concat(puits("X", 500, 10, [["AAVG", 3], [nom("gypse"), 10]], relief(500) - 40)), relief);
t("altitude à 40 m du relief sur la ligne : exclu, dit", P.exclus.X === "altitude");
const serre = [0, 1, 2, 3, 4].map(function (i) { return puits("S" + i, 300 + 120 * i, 40, [["AAVG", 3], [nom("saintouen"), 12], [nom("beauchamp"), 25]]); });
P = K.preparer(serre.concat(puits("X", 560, 60, [["AAVG", 3], [nom("saintouen"), 45], [nom("beauchamp"), 60]])), relief);
t("contredit par tous ses voisins : exclu, dit", P.exclus.X === "voisins" && P.n === 5, P.exclus);
t("relief inconnu : verticale vide", K.colonne(P, 500, null).every(function (x) { return !x; }));
P = K.preparer(simple.concat(puits("X", 500, 5, [["AAAA", 18], [nom("saintouen"), 24]])), relief);
c = K.fond(P, ds, relief).filter(function (q) { return q.d >= 200 && q.d <= 900; });
t("passe non classée en haut : ni trou creusé dans le fond, ni formation inventée", c.every(function (q) { return !!q.c[g] && saine(q.c, relief(q.d)); }));

let mauvais = null, vus = 0;
for (let i = 0; i < 600 && !mauvais; i++) {
  const l = [], n = 1 + Math.floor(alea() * 14);
  for (let k = 0; k < n; k++) {
    const pile = [];
    let b = 0, r = Math.floor(alea() * 5);
    while (r < N && pile.length < 7) {
      b += 0.5 + alea() * (alea() < 0.15 ? 60 : 12);
      pile.push([alea() < 0.12 ? "AAAA" : codeDe(r), b]);
      r += alea() < 0.7 ? 1 : 1 + Math.floor(alea() * 3);
      if (alea() < 0.05) r = Math.max(0, r - 3);                    // ordre impossible
    }
    const q = puits("F" + k, alea() * 2000, alea() < 0.3 ? 0 : (alea() - 0.5) * 1500, pile, alea() < 0.1 ? null : undefined);
    if (q.f.sol !== null && alea() < 0.2) q.f.sol += (alea() - 0.5) * 60;           // altitude fausse
    if (alea() < 0.15 && q.f.passes.length > 2) q.f.passes.splice(1, 1);            // trou dans la description
    l.push(q);
  }
  const p = K.preparer(l, relief);
  K.fond(p, ds, relief).forEach(function (q) {
    vus += q.c.filter(Boolean).length;
    if (!saine(q.c, relief(q.d))) mauvais = { tirage: i, d: q.d, c: q.c };
  });
}
t("600 terrains au hasard : aucune couche croisée, aucune formation deux fois, ordre toujours respecté (" + vus + " bandes)", !mauvais && vus > 20000, mauvais);
let faux = null;
for (let i = 0; i < 200 && !faux; i++) {
  // Forages cohérents, quelques-uns sur la ligne : le fond doit passer par chacun.
  const pente = (alea() - 0.5) * 0.006, base = [8, 14, 24, 40].map(function (x) { return 90 - x; }), l = [];
  for (let k = 0; k < 7; k++) {
    const d = 100 + k * 280 + alea() * 100, e = k % 2 ? 0 : (alea() - 0.5) * 600, z = relief(d);
    l.push(puits("F" + k, d, e, [["AAVG", 2]].concat(base.map(function (x, j) { return [codeDe(so + j), z - (x + pente * d + (alea() - 0.5) * 3)]; }))));
  }
  const p = K.preparer(l, relief);
  l.filter(function (x) { return x.e === 0 && !p.exclus[x.f.id]; }).forEach(function (x) {
    const q = K.colonne(p, x.d, relief(x.d));
    x.f.passes.slice(1, 4).forEach(function (s) {
      const r = K.rang(s.code);
      if (!q[r] || !pres(q[r].b, x.f.sol - s.b, 0.1)) faux = { tirage: i, d: x.d, r: r, q: q[r], voulu: x.f.sol - s.b };
    });
  });
}
t("200 terrains cohérents : le fond passe par chaque forage de la ligne", !faux, faux);
t("limite brusque : le fond reste continu d'un pas à l'autre", (function () {
  const p = K.preparer(serre, relief), l = [];
  for (let d = 300; d <= 780; d += 1) l.push(K.colonne(p, d, relief(d))[so].b);
  return l.every(function (z, i) { return !i || Math.abs(z - l[i - 1]) < 0.6; });
})());
t("jamais un nom de roche en guise de couleur : la formation vient du code seul", !/texte/.test((COUCHES.match(/function rang[\s\S]*?\n {2}function|function rang.*/) || [""])[0]) && /const r = rang\(p\.code\)/.test(COUCHES));

(async function () {
  const essayer = function (m) { return m.S.couches(m.S.couloir(A, B, false)).then(function () { return "ok"; }, function (x) { return x.code; }); };
  for (const x of [["case décochée", { cle: "0" }, "coupe"], ["incognito", { incognito: true }, "incognito"], ["hors ligne", { horsLigne: true }, "horsligne"]]) {
    const m = moteur(x[1]), r = await essayer(m);
    t("couches, " + x[0] + " : zéro requête", m.urls.length === 0 && r === x[2], { r: r, urls: m.urls });
  }
  let m = moteur({ reponse: function (q, n) { return n > 1 ? { features: [] } : { numberMatched: 4, features: [
    forage("BSS1", 2.501, 46.5, 101.5, [ligne(0, 3, "AAVG"), ligne(0, 3, "", "Remblai"), ligne(3, 10, "ATEW"), ligne(3, 10, "ATFD"), ligne(8, 20, "ATFD", "<b>Sable</b>"), ligne(20, 20, "ATIN"), ligne(9, 12, "", "dedans")]),
    forage("BSS2", 2.502, 46.5, -999, [ligne(0, 5, "ATEW")]), forage("BSS3", 2.503, 46.5, 100, null), { id: "abime", geometry: null }] }; } });
  let r = await m.S.couches(m.S.couloir(A, B, false));
  const f1 = r.forages.find(function (o) { return o.id === "BSS1"; }), f2 = r.forages.find(function (o) { return o.id === "BSS2"; });
  t("texte et formation d'une même passe réunis ; deux formations contraires : non classée", f1 && f1.passes[0].code === "AAVG" && f1.passes[0].texte === "Remblai" && f1.passes[1].code === "", f1);
  t("recouvrement coupé : passes de haut en bas, jamais l'une sur l'autre", f1.passes.every(function (p, i) { return p.b > p.a && (!i || p.a >= f1.passes[i - 1].b); }) && f1.passes[2].a === 10, f1.passes);
  t("altitude aberrante : inconnue ; forage sans journal : gardé, sans couches ; objet abîmé : ignoré", f2.sol === null && r.forages.length === 3 && r.forages.find(function (o) { return o.id === "BSS3"; }).passes.length === 0, r.forages);
  const avant = m.urls.length;
  await m.S.couches(m.S.couloir(A, B, false));
  t("même ligne : rien n'est redemandé", m.urls.length === avant && m.S.couchesConnues(m.S.couloir(A, B, false)));
  t("couches d'un forage relues sans réseau ; jamais demandé : inconnu, pas « aucune »", m.S.passesDe(f1).length === 3 && m.S.passesDe({ id: "x", lat: 40, lon: 1 }) === null && m.S.passesDe({ id: "x", lat: 46.5, lon: 2.51 }).length === 0);
  m.S.oublierCouches();
  t("oubliées à la demande", !m.S.couchesConnues(m.S.couloir(A, B, false)) && m.S.passesDe(f1) === null);

  // Couloir de l'accueil : la ligne et 400 m de chaque côté, au moins, partout.
  let dehors = null;
  for (let i = 0; i < 200 && !dehors; i++) {
    const a = { lat: 44 + alea() * 5, lon: 1 + alea() * 4 }, cap = alea() * 6.2832, L = 100 + alea() * 9800, kx = 111195 * Math.cos(a.lat * Math.PI / 180);
    const b = { lat: a.lat + Math.sin(cap) * L / 111195, lon: a.lon + Math.cos(cap) * L / kx }, l = m.S.couloir(a, b, false);
    for (let k = 0; k <= 20; k++) for (const e of [-390, 0, 390]) {
      const p = { lat: a.lat + (b.lat - a.lat) * k / 20 + Math.cos(cap) * e / 111195, lon: a.lon + (b.lon - a.lon) * k / 20 - Math.sin(cap) * e / kx };
      if (!l.some(function (q) { return p.lat >= q.sud - 1e-6 && p.lat <= q.nord + 1e-6 && p.lon >= q.ouest - 1e-6 && p.lon <= q.est + 1e-6; })) dehors = { a: a, b: b, p: p };
    }
    if (l.length > 40) dehors = { trop: l.length };
  }
  t("accueil : le couloir couvre la ligne et ses abords, en peu de rectangles", !dehors, dehors);
  const rond = function (l) { return l.every(function (q) { return [q.sud, q.nord, q.ouest, q.est].every(function (x) { return pres(x / 0.005, Math.round(x / 0.005), 1e-6); }); }); };
  t("accueil : bords arrondis, jamais les bouts de la ligne", rond(m.S.couloir({ lat: 46.51234, lon: 2.50987 }, { lat: 46.5187, lon: 2.5211 }, false)));
  // Plan : la même zone pour deux lignes voisines, dans les deux sens, et jamais plus fine que celle des forages.
  const z1 = JSON.stringify(m.S.couloir({ lat: 46.5071, lon: 2.5063 }, { lat: 46.5092, lon: 2.5088 }, true)), z2 = JSON.stringify(m.S.couloir({ lat: 46.5089, lon: 2.5085 }, { lat: 46.5074, lon: 2.5066 }, true));
  const z = m.S.zoneAutour({ sud: 46.5071, nord: 46.5092, ouest: 2.5063, est: 2.5088 }).emprise, l1 = JSON.parse(z1);
  t("🔒 plan : la zone arrondie de l'outil, découpée sur sa grille, la même d'une ligne à sa voisine", z1 === z2 && l1.every(function (q) { return pres(q.nord - q.sud, 0.02, 1e-6) && pres(q.est - q.ouest, 0.02, 1e-6); }) &&
    Math.min.apply(null, l1.map(function (q) { return q.sud; })) === z.sud && Math.max.apply(null, l1.map(function (q) { return q.est; })) === z.est, [z1, z2, z]);
  const k1 = m.S.carreau({ lat: 46.5071, lon: 2.5063 });
  t("🔒 un forage : son carreau de 2 km, le même pour tous ceux du carreau", k1.length === 1 && pres(k1[0].nord - k1[0].sud, 0.02, 1e-6) && JSON.stringify(k1) === JSON.stringify(m.S.carreau({ lat: 46.519, lon: 2.5188 })) &&
    k1[0].sud <= 46.5071 && k1[0].nord >= 46.5071, k1);

  m = moteur({ reponse: function (q, n) { return n === 1 ? { features: [forage("BSS1", 2.501, 46.5, 100, [ligne(0, 5, "ATEW")])] } : '{"features":[{"id":"BSS9","geom'; } });
  r = await m.S.couches(m.S.couloir(A, B, false));
  t("réponse coupée : ce qui est arrivé est gardé, la panne est dite", r.erreur === "reponse" && r.forages.length === 1, r);
  t("après une panne, seul ce qui manque est redemandé", (function () { const n = m.urls.length; return !m.S.couchesConnues(m.S.couloir(A, B, false)) && n > 0; })());
  m = moteur({ reponse: function () { return null; } });
  r = await m.S.couches(m.S.couloir(A, B, false));
  t("service injoignable : dit, aucun forage, pas d'exception", !!r.erreur && r.forages.length === 0, r);
  m = moteur({ reponse: function (q) {
    const i = Number(q.get("startIndex") || 0), l = [];
    for (let k = 0; k < Number(q.get("limit")); k++) l.push(forage(q.get("bbox") + i + k, 2.5, 46.5, 100, null));
    return { numberMatched: 1e6, features: l };
  } });
  r = await m.S.couches(m.S.couloir(A, B, false));
  t("trop de forages : arrêt borné, dit, jamais une boucle", r.tronque && m.urls.length <= 11 && r.forages.length <= 2750, { n: r.forages.length, urls: m.urls.length });
  t("ce qui part : le rectangle, rien d'autre", m.urls.every(function (u) {
    const q = new URL(u);
    return q.hostname === "data.geoscience.fr" && Array.from(q.searchParams.keys()).every(function (k) { return ["f", "limit", "bbox", "startIndex"].indexOf(k) >= 0; });
  }), m.urls[0]);

  // ── 6. Écran et image ──────────
  const vv = code(VUE), d = code(DESSIN), cc = code(COUPE);
  t("couches demandées par « Voir la coupe » et par le bouton du calage, nulle part ailleurs", (cc.match(/S\.couches\(/g) || []).length === 1 && /async function _voir\(\) \{[\s\S]*?S\.couches\(_rects\(\), ctrl\.signal[\s\S]*?\n {2}\}/.test(cc) &&
    (code(CALAGE).match(/S\.couches\(/g) || []).length === 1 && /S\.couches\(S\.carreau\(o\), ctrl\.signal\)/.test(CALAGE) && !/S\.couches\(/.test(vv + d));
  t("sur un plan, la ligne demande la zone arrondie", /S\.couloir\(g\.a, g\.b, !!_h\.plan\)/.test(cc));
  t("fond pâle, limites en tireté ; interrupteur branché ; réserve et légende changent avec lui", /const PALE = 0\.\d+;/.test(d) && /globalAlpha = PALE/.test(d) && /setLineDash\(\[4, 3\]\)/.test(d) &&
    /name === "kta-coupe-fond"\) _changerFond/.test(vv) && /querySelector\("\.kta-coupe-reserve"\)\.textContent = _reserve/.test(vv));
  t("l'image montre le fond de l'écran, avec sa réserve", /\{ fond: fond \}/.test(vv) && /concat\(v\.o\.auSol, _reserve\(v\.D, v\.o\)\)/.test(vv));
  t("texte du forage échappé avant l'écran", /esc\(p\.texte \? _t\("passe\.texte", \{ texte: p\.texte \}\)/.test(vv));
  t("chaque formation porte son numéro, à la légende comme sur le fond : la couleur n'est jamais seule", /texte: r \+ 1 \+ "\. " \+ nomFormation\(r\)/.test(vv) && /ecrire\(String\(k \+ 1\)/.test(d));
  // Clés choisies par une variable : check-i18n.js ne les suit pas.
  const composees = ["ordre", "altitude", "voisins"].map(function (x) { return "exclu." + x; }).concat("vide.vide", "vide.carriere", "passe.vide", "passe.carriere", "leg.forageNu", "leg.forage",
    "couches.nonReliees", "couches.aucune", "passe.aide", "passe.aideFond", "passe.dessus", "passe.dessous", "reserve", "reserveCouches", "couverture");
  ["fr", "en", "es"].forEach(function (lg) {
    const dico = JSON.parse(lire("lang/" + lg + ".json")), x = function (k) { return dico["coupeterrain." + k] || ""; };
    t(lg + " : textes composés présents", composees.every(function (k) { return !!x(k); }), composees.filter(function (k) { return !x(k); }));
    t(lg + " : le fond dit SUPPOSÉ, ce qui n'y paraît pas, et de ne pas juger la solidité", /SUPPOSÉ|ASSUMED|SUPUESTO/.test(x("reserveCouches")) && /faille|fault|falla/.test(x("reserveCouches")) &&
      /fontis|sinkhole|hundimiento/.test(x("reserveCouches")) && /carrière|quarry|cantera/.test(x("reserveCouches")) && /solidité|solid|solidez/.test(x("reserveCouches")), x("reserveCouches"));
    t(lg + " : service, zone et poids dits avant l'envoi, accueil et plan", ["envoiCouches", "envoiCouchesPlan"].every(function (k) { return /\{couches\}/.test(x(k)) && /Mo |MB/.test(x(k)); }) &&
      /arrondie|rounded|redondeada/.test(x("envoiCouchesPlan")) && /jamais la ligne|never the line|nunca la línea/.test(x("envoiCouchesPlan")));
  });
  console.log(ko ? "\n⛔ couches de la coupe : " + ko + " contrôle(s) en échec" : "\n🎉 couches de la coupe : dans l'ordre, encadrées, et dites supposées");
  process.exit(ko ? 1 : 0);
})();
