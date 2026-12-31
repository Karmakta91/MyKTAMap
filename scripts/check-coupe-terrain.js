#!/usr/bin/env node
/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */
/* eslint-disable no-console */
// check-coupe-terrain.js — garde-fou BLOQUANT de la « Coupe du terrain » (outil Sous-sol : js/sousSolCoupeCalcul.js,
// sousSolCoupeDessin.js, sousSolCoupeVue.js, sousSolCoupe.js). La coupe se lit comme une vérité de terrain : le calcul et
// la demande du relief sont EXÉCUTÉS ici, pas relus.
//   1. ligne : longueur, projection, retour au point ;
//   2. forages : écart, bouts de la ligne, pâles, profondeur inconnue ;
//   3. relief : entre deux points, jamais dans un trou ;
//   4. galeries : morceaux coupés par la ligne, sens des pièces indifférent, joints réunis ;
//   5. altitude des niveaux et épaisseur jusqu'au PLAFOND, niveau qui sort du sol ;
//   6. échelle : la valeur annoncée est celle du dessin, un forage très profond est coupé ;
//   7. demande : porte de l'outil, bouts toujours arrondis, une seule source par ligne (LiDAR HD, sinon RGE ALTI partout),
//      429 attendu puis dit, jamais deux demandes à la fois, réponse incomplète ;
//   8. réserve et grossissement toujours montrés, rien du plan dans l'image, aucune requête en dehors du geste « Voir la
//      coupe ». Couches géologiques : check-coupe-couches.js.
"use strict";

const fs = require("fs");
const vm = require("vm");

let ko = 0;
const t = function (n, c, d) { console.log((c ? "✅ " : "❌ ") + n + (c || d === undefined ? "" : " — " + JSON.stringify(d))); if (!c) ko++; };
const lire = function (p) { return fs.readFileSync(p, "utf8"); };
const code = function (s) { return s.replace(/^[ \t]*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, ""); };
const pres = function (a, b, tol) { return Math.abs(a - b) <= tol; };

const CALCUL = lire("js/sousSolCoupeCalcul.js"), DESSIN = lire("js/sousSolCoupeDessin.js"), VUE = lire("js/sousSolCoupeVue.js"),
  COUPE = lire("js/sousSolCoupe.js"), MOTEUR = lire("js/sousSolDonnees.js");
const w = {};
vm.runInNewContext(CALCUL, { window: w });
const C = w.KtaCoupeCalcul;

// ── 1. Ligne ──────────
const KM = Math.PI / 180 * 6371.0088;            // km par degré de latitude
const A = { lat: 46.5, lon: 2.5 }, EST = { lat: 46.5, lon: 2.5 + 1 / (KM * Math.cos(46.5 * Math.PI / 180)) };
const X = C.axe(A, EST);
t("longueur d'une ligne d'un kilomètre", pres(X.L, 1000, 0.5), X.L);
const nord = X.projeter({ lat: 46.5 + 0.08 / KM, lon: (A.lon + EST.lon) / 2 });
t("projection : à mi-ligne, 80 m sur le côté", pres(nord.d, 500, 0.5) && pres(Math.abs(nord.e), 80, 0.2), nord);
t("un point rendu par la ligne s'y reprojette au même endroit", [[0, 0], [300, -100], [1000, 250]].every(function (q) {
  const r = X.projeter(X.point(q[0], q[1]));
  return pres(r.d, q[0], 1e-6) && pres(r.e, q[1], 1e-6);
}));
const biais = C.axe({ lat: 46.5, lon: 2.5 }, { lat: 46.46, lon: 2.46 });
t("ligne en biais de plusieurs kilomètres : même exactitude", pres(biais.projeter({ lat: 46.48, lon: 2.48 }).e, 0, 0.5) && pres(biais.projeter({ lat: 46.48, lon: 2.48 }).d, biais.L / 2, 0.5));

// ── 2. Forages ──────────
const F = function (d, e, prof, c) { return Object.assign({ c: c || "forages", id: d + "/" + e, prof: prof }, X.point(d, e)); };
const objets = [F(500, 40, 12), F(200, -90, null), F(800, 100.5, 30), F(-5, 0, 9), F(1005, 0, 9), F(600, 60, 25), F(400, 10, 5, "cavites")];
const f100 = C.forages(objets, A, EST, 100);
t("forages : à 100 m au plus, entre A et B, rangés de A vers B, les autres calques écartés", f100.map(function (f) { return f.o.id; }).join() === "200/-90,500/40,600/60", f100);
t("distance d'un forage à la ligne, sans signe", pres(f100[0].e, 90, 0.01) && pres(f100[1].e, 40, 0.01), f100);
t("pâle au-delà de la moitié de l'écart", f100.map(function (f) { return f.pale; }).join() === "true,false,true", f100);
t("profondeur inconnue : rendue inconnue, pas zéro", f100[0].prof === null && f100[1].prof === 12);
t("écart de 250 m : le forage à 100,5 m entre ; de 50 m : un seul", C.forages(objets, A, EST, 250).length === 4 && C.forages(objets, A, EST, 50).length === 1);
const pSol = C.auSol(objets.concat(F(100, 60, null, "carrieres"), F(900, -100.5, null, "mouvements"), F(-3, 0, null, "carrieres")), A, EST, 100);
t("carrières, cavités, mouvements : même bande que les forages, sans les forages, pâles au-delà de la moitié", pSol.map(function (f) { return f.o.c + ":" + f.o.id + ":" + f.pale; }).join() ===
  "carrieres:100/60:true,cavites:400/10:false", pSol);
t("trois écarts proposés, bornes de longueur", C.ECARTS.join() === "50,100,250" && C.LONG_MIN === 50 && C.LONG_MAX === 10000);

// ── 3. Relief ──────────
const sol = [{ d: 0, z: 100 }, { d: 200, z: 120 }, { d: 400, z: null }, { d: 600, z: 110 }, { d: 1000, z: 90 }];
t("altitude entre deux points connus", pres(C.altitudeA(sol, 100), 110, 1e-9) && pres(C.altitudeA(sol, 800), 100, 1e-9) && C.altitudeA(sol, 0) === 100 && C.altitudeA(sol, 1000) === 90);
t("trou dans le relief : inconnu de part et d'autre, rien d'inventé", C.altitudeA(sol, 300) === null && C.altitudeA(sol, 400) === null && C.altitudeA(sol, 500) === null);

// ── 4. Galeries coupées ──────────
const carre = function (x0, y0, x1, y1) { return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; };
const p0 = { x: 0, y: 50 }, p1 = { x: 1000, y: 50 };
const seg = function (l) { return JSON.stringify(l.map(function (s) { return s.map(function (v) { return Math.round(v * 100) / 100; }); })); };
t("une pièce traversée : sa part de ligne, en mètres", seg(C.intervalles([carre(100, 0, 140, 100)], p0, p1, 500)) === "[[50,70]]", C.intervalles([carre(100, 0, 140, 100)], p0, p1, 500));
t("sens de parcours des sommets indifférent", seg(C.intervalles([carre(100, 0, 140, 100).reverse()], p0, p1, 500)) === "[[50,70]]");
t("pièce à côté de la ligne, ou au-delà d'un bout : rien", C.intervalles([carre(100, 60, 140, 100), carre(1100, 0, 1200, 100), carre(-50, 0, -10, 100)], p0, p1, 500).length === 0);
t("deux pièces jointes n'en font qu'une, deux séparées restent deux", seg(C.intervalles([carre(140, 0, 180, 100), carre(100, 0, 140, 100), carre(300, 0, 310, 100)], p0, p1, 500)) === "[[50,90],[150,155]]");
t("pièce en biais", seg(C.intervalles([[[100, 0], [140, 0], [240, 100], [200, 100]]], p0, p1, 1000)) === "[[150,190]]");
t("ligne qui commence dans la pièce ; pièce sans surface ignorée", seg(C.intervalles([carre(-10, 0, 20, 100), [[50, 0], [50, 100], [50, 50]]], p0, p1, 1000)) === "[[0,20]]");

// ── 5. Niveaux ──────────
const plat = [{ d: 0, z: 100 }, { d: 500, z: 110 }, { d: 1000, z: 100 }];
const n = C.niveaux([{ niveau: -1, sol: 12, hauteur: 2, segments: [[400, 600]] }, { niveau: -2, sol: 3, hauteur: 2, segments: [[0, 10]] }, { niveau: -3, sol: 30, hauteur: 2, segments: [] }], 104, plat);
t("altitude du niveau : sol au point choisi moins sa profondeur, à plat", n[0].zSol === 92 && n[0].zPlafond === 94, n[0]);
t("épaisseur du sol au plafond, la plus faible et la plus forte, relief compris entre les bouts", pres(n[0].epMin, 14, 1e-9) && pres(n[0].epMax, 16, 1e-9) && !n[0].dehors, n[0]);
t("galerie au-dessus du sol : épaisseur négative, dite dehors", n[1].epMin < 0 && n[1].dehors, n[1]);
t("niveau sans galerie sous la ligne : aucune épaisseur", n[2].epMin === null && !n[2].dehors, n[2]);
t("relief inconnu au-dessus : épaisseur inconnue", C.niveaux([{ niveau: 0, sol: 5, hauteur: 2, segments: [[390, 410]] }], 104, sol)[0].epMin === null);
const R = C.lecture({ L: 1000, profil: plat, forages: [{ d: 505, e: 3, prof: 9 }], niveaux: n }, 500, 12);
t("lecture au repère : sol, épaisseur, forage voisin", R.z === 110 && R.niveaux.length === 1 && R.niveaux[0].ep === 16 && R.forage.d === 505, R);

// ── 6. Échelle ──────────
const D = { L: 1000, profil: plat, forages: [{ d: 500, e: 0, prof: 20 }, { d: 300, e: 0, prof: 900 }], niveaux: n };
const e = C.echelle(D, 400, 250);
t("grossissement annoncé = celui du dessin", pres(e.grossissement, (250 / (e.zHaut - e.zBas)) / (400 / 1000), 1e-9), e);
t("un forage de 900 m est coupé, il n'écrase pas le reste", e.coupes === 1 && e.zHaut - e.zBas < 150, e);
t("tout ce qui compte tient dans le cadre", e.zHaut > 110 && e.zBas < 92 && e.graduations.every(function (z) { return z >= e.zBas && z <= e.zHaut; }) && e.graduations.length >= 2, e);
const ras = C.echelle({ L: 1000, profil: [{ d: 0, z: 50 }, { d: 1000, z: 50.4 }], forages: [], niveaux: [] }, 400, 250);
t("terrain plat : trente mètres montrés au moins, pas une falaise", ras.zHaut - ras.zBas >= 30, ras);

// ── 7. Demande du relief ──────────
// Le vrai utils.js > ktaStockageLocal, exécuté avec le moteur : il lit et écrit la case de l'outil.
const STOCKAGE = lire("js/utils.js").replace(/^[\s\S]*?(?=\/\/ ── window\.ktaStockageLocal)/, "") + "\n";
function moteur(o) {
  const urls = [], pauses = [], ls = o.cle === undefined ? {} : { myktamap_sous_sol_opt_in_v1: o.cle };
  let enVol = 0, ensemble = 0;
  const win = { DevMode: { isActive: function () { return false; } }, IncognitoMode: { isActive: function () { return !!o.incognito; } },
    addEventListener: function () {}, dispatchEvent: function () {} };
  const ctx = { window: win, document: { addEventListener: function () {} }, navigator: { onLine: !o.horsLigne },
    localStorage: { getItem: function (k) { return k in ls ? ls[k] : null; }, setItem: function () {} }, CustomEvent: function () {},
    fetch: function (url) {
      urls.push(url);
      ensemble = Math.max(ensemble, ++enVol);
      const q = new URL(url).searchParams, statut = o.statut ? o.statut(q, urls.length) : 200;
      const corps = Buffer.from(JSON.stringify(o.reponse && statut === 200 ? o.reponse(q) : {}));
      return new Promise(function (fin) { setImmediate(fin); }).then(function () {
        enVol--;
        return { ok: statut === 200, status: statut, headers: { get: function () { return "application/json"; } },
          arrayBuffer: function () { return Promise.resolve(corps.buffer.slice(corps.byteOffset, corps.byteOffset + corps.length)); } };
      });
    },
    // Les attentes d'un 429 (5 s au plus) passent tout de suite et se comptent ; les délais de garde restent vrais.
    setTimeout: function (f, ms) { if (ms > 5000) return setTimeout(f, ms); pauses.push(ms); if (o.surPause) o.surPause(ls); return setTimeout(f, 0); },
    AbortController: AbortController, TextDecoder: TextDecoder, TextEncoder: TextEncoder, URL: URL, Blob: Blob, clearTimeout: clearTimeout,
    console: { warn: function () {}, log: function () {} } };
  vm.runInNewContext(STOCKAGE + MOTEUR, ctx);
  return { S: win.KtaSousSol, urls: urls, pauses: pauses, ensemble: function () { return ensemble; } };
}
const PA = { lat: 46.123456, lon: 2.123456 }, PB = { lat: 46.126789, lon: 2.129876 };
const reponse = function (z) {
  return function (q) {
    const lon = q.get("lon").split("|").map(Number), lat = q.get("lat").split("|").map(Number), nb = Number(q.get("sampling"));
    return { elevations: Array.from({ length: nb }, function (_, i) {
      const k = i / (nb - 1);
      return { lon: lon[0] + (lon[1] - lon[0]) * k, lat: lat[0] + (lat[1] - lat[0]) * k, z: z(k) };
    }) };
  };
};
(async function () {
  const essayer = function (m) { return m.S.profil(PA, PB).then(function () { return "ok"; }, function (x) { return x.code; }); };
  for (const c of [["case décochée", { cle: "0" }, "coupe"], ["incognito", { incognito: true }, "incognito"], ["hors ligne", { horsLigne: true }, "horsligne"]]) {
    const m = moteur(c[1]), r = await essayer(m);
    t("relief, " + c[0] + " : zéro requête", m.urls.length === 0 && r === c[2], { r: r, urls: m.urls });
  }
  // Sources demandées, dans l'ordre : « lidar » ou « rge ».
  const LIDAR = /^ign_lidar_hd_mnt_mono_wld$/, estLidar = function (x) { return LIDAR.test(x.get("resource")); };
  const sources = function (x) { return x.urls.map(function (u) { const r = new URL(u).searchParams.get("resource"); return LIDAR.test(r) ? "lidar" : r === "ign_rge_alti_wld" ? "rge" : r; }).join(); };
  const selon = function (lidar, rge) { return function (x) { return reponse(estLidar(x) ? lidar : rge)(x); }; };
  let m = moteur({ reponse: reponse(function (k) { return 100 + k; }) });
  let r = await m.S.profil(PA, PB), q = new URL(m.urls[0]).searchParams;
  t("LiDAR HD sur toute la ligne : une seule requête, au service d'altitude de l'IGN, source rendue", m.urls.length === 1 && sources(m) === "lidar" && r.source === "lidar" &&
    r.l[0].z === 100 && r.l[r.l.length - 1].z === 101 && /^https:\/\/data\.geopf\.fr\/altimetrie\/.*elevationLine\.json\?/.test(m.urls[0]), m.urls);
  t("bouts arrondis à quatre décimales (~10 m), et rien d'autre de la ligne", q.get("lon") === "2.1235|2.1299" && q.get("lat") === "46.1235|46.1268" &&
    Array.from(q.keys()).sort().join() === "lat,lon,profile_mode,resource,sampling", m.urls[0]);
  t("aucun réglage ne permet d'envoyer plus fin", /const DECIMALES_LIGNE = 4;/.test(MOTEUR) && /function profil\(a, b, signal, source\)/.test(MOTEUR));
  m = moteur({ reponse: reponse(function () { return 10; }) });
  await m.S.profil(PA, PB);
  await m.S.profil({ lat: 46.12354, lon: 2.12354 }, { lat: 46.12676, lon: 2.12986 });
  t("le nombre de points ne dit pas la longueur vraie : compté sur les bouts arrondis", m.urls[0] === m.urls[1], m.urls);
  // Trous vus au service : -99999, -9999, et valeurs mêlées au bord d'une dalle.
  for (const c of [["-99999", -99999], ["-9999", -9999], ["bord de dalle, -352,8", -352.8], ["bord de dalle, -4999,3", -4999.3], ["sans nombre", null]]) {
    m = moteur({ reponse: selon(function (k) { return k > 0.4 && k < 0.6 ? c[1] : 500; }, function () { return 100; }) });
    r = await m.S.profil(PA, PB);
    t("LiDAR HD absent sur une partie (" + c[0] + ") : toute la ligne au RGE ALTI, aucun mélange", sources(m) === "lidar,rge" && r.source === "rge" && r.l.every(function (p) { return p.z === 100; }), { s: sources(m), r: r.source });
  }
  m = moteur({ reponse: function (x) { const y = reponse(function () { return 10; })(x); if (estLidar(x)) y.elevations = y.elevations.slice(0, 30); return y; } });
  r = await m.S.profil(PA, PB);
  t("LiDAR HD coupé en route : toute la ligne au RGE ALTI", sources(m) === "lidar,rge" && r.source === "rge" && r.l[r.l.length - 1].t === 1, sources(m));
  for (const s of [404, 500]) {
    m = moteur({ statut: function (x) { return estLidar(x) ? s : 200; }, reponse: reponse(function () { return 100; }) });
    r = await m.S.profil(PA, PB);
    t("LiDAR HD en erreur " + s + " : RGE ALTI, deux demandes au plus", sources(m) === "lidar,rge" && r.source === "rge", sources(m));
  }
  // Trop de demandes (429).
  m = moteur({ statut: function (x, i) { return i < 3 ? 429 : 200; }, reponse: reponse(function () { return 100; }) });
  r = await m.S.profil(PA, PB);
  t("429 passager : attendu puis redemandé, l'utilisateur ne voit rien", r.source === "lidar" && sources(m) === "lidar,lidar,lidar" && m.pauses.length === 2 && m.pauses[1] > m.pauses[0], { s: sources(m), p: m.pauses });
  m = moteur({ statut: function () { return 429; } });
  t("429 qui dure : panne dite après trois attentes, sans essayer l'autre relief", await essayer(m) === "http" && sources(m) === "lidar,lidar,lidar,lidar" && m.pauses.length === 3, { s: sources(m), p: m.pauses });
  m = moteur({ statut: function () { return 429; }, surPause: function (ls) { ls.myktamap_sous_sol_opt_in_v1 = "0"; } });
  t("case décochée pendant l'attente : plus rien ne part", await essayer(m) === "coupe" && m.urls.length === 1, m.urls);
  m = moteur({ statut: function () { return 429; } });
  const ab = new AbortController();
  setImmediate(function () { ab.abort(); });
  t("demande abandonnée : rien ne repart", await m.S.profil(PA, PB, ab.signal).then(function () { return "ok"; }, function (x) { return x.code; }) === "annule" && m.urls.length <= 2, m.urls.length);
  m = moteur({ reponse: function (x) { return x.get("sampling") ? reponse(function () { return 100; })(x) : { elevations: [100] }; } });
  await Promise.all([m.S.profil(PA, PB), m.S.altitude(46.1, 2.1), m.S.altitude(46.2, 2.2), m.S.profil(PB, PA)]);
  t("jamais deux demandes d'altitude à la fois", m.urls.length === 4 && m.ensemble() === 1, m.ensemble && m.ensemble());
  // Altitude d'un point.
  for (const c of [["LiDAR HD", 81.55, 80, "lidar", 81.55, "lidar"], ["hors LiDAR HD (-99999)", -99999, 80, "rge", 80, "lidar,rge"], ["hors LiDAR HD (-9999)", -9999, 80, "rge", 80, "lidar,rge"],
    ["hors de tout relief", -99999, -99999.02, "rge", null, "lidar,rge"], ["sous le niveau de la mer, mais plausible", -2.4, 5, "lidar", -2.4, "lidar"]]) {
    m = moteur({ reponse: function (x) { return { elevations: [estLidar(x) ? c[1] : c[2]] }; } });
    r = await m.S.altitude(46.1, 2.1);
    t("altitude d'un point, " + c[0], r.source === c[3] && r.z === c[4] && sources(m) === c[5], { r: r, s: sources(m) });
  }
  m = moteur({ reponse: function () { return { elevations: [80] }; } });
  r = await m.S.altitude(46.1, 2.1, undefined, 4, "rge");
  t("altitude demandée dans un relief précis : celui-là seulement", r.source === "rge" && sources(m) === "rge", sources(m));
  m = moteur({ reponse: reponse(function (k) { return k > 0.5 ? -99999 : 100 + k; }) });
  r = await m.S.profil(PA, PB);
  const l = r.l;
  t("trou dans les deux reliefs (mer, étranger) : RGE ALTI, le trou est gardé", r.source === "rge" && sources(m) === "lidar,rge");
  t("relief rangé de A à B, valeur « sans donnée » de l'IGN rendue inconnue", l[0].t === 0 && l[l.length - 1].t === 1 && l[0].z === 100 && l[l.length - 1].z === null &&
    l.every(function (p) { return p.z === null || p.z > 0; }), [l[0], l[l.length - 1]]);
  m = moteur({ reponse: reponse(function () { return 10; }) });
  await m.S.profil({ lat: 46, lon: 2 }, { lat: 46.08, lon: 2 });
  const nMax = Number(new URL(m.urls[0]).searchParams.get("sampling"));
  await m.S.profil({ lat: 46, lon: 2 }, { lat: 46.004, lon: 2 });
  const nLidar = Number(new URL(m.urls[1]).searchParams.get("sampling"));
  t("LiDAR HD : un point tous les deux mètres environ", nLidar > 200 && nLidar < 250, nLidar);
  await m.S.profil({ lat: 46, lon: 2 }, { lat: 46.0003, lon: 2 });
  t("nombre de points demandés borné (20 à 400)", nMax === 400 && Number(new URL(m.urls[2]).searchParams.get("sampling")) === 20, nMax);
  m = moteur({ reponse: function (x) { const r = reponse(function () { return 10; })(x); r.elevations = r.elevations.slice(0, 10); return r; } });
  const court = await m.S.profil(PA, PB);
  t("réponse coupée en route : elle ne s'étire pas jusqu'à B", court.l[court.l.length - 1].t < 0.5, court.l[court.l.length - 1]);
  m = moteur({ reponse: function () { return { elevations: [] }; } });
  t("réponse vide : panne dite, pas une coupe plate", await essayer(m) === "reponse");

  // ── 8. Ce que l'écran et l'image promettent ──────────
  const c = code(COUPE), v = code(VUE), d = code(DESSIN);
  // Le point choisi : une seule porte (_memeRelief), dans le relief de la ligne, qui redemande la ligne s'il lui en faut un autre.
  const meme = (c.match(/async function _memeRelief\([\s\S]*?\n {2}\}/) || [""])[0];
  t("relief et altitude demandés par « Voir la coupe », ou par le bloc 3D qui passe au RGE ALTI, seulement", (c.match(/S\.profil\(/g) || []).length === 2 && (c.match(/S\.altitude\(/g) || []).length === 1 &&
    /S\.altitude\([\s\S]*S\.profil\(/.test(meme) && (c.match(/_memeRelief\(/g) || []).length === 3 && /auRge: async function \(signal\) \{[^}]*_memeRelief\(g, [^}]*, signal, true\);/.test(c) &&
    /async function _voir\(\) \{[\s\S]*?S\.profil\([\s\S]*?_memeRelief\([\s\S]*?\n {2}\}/.test(c) && (c.match(/_voir\(\)/g) || []).length === 2 && /quoi === "voir"\) _voir\(\);/.test(c) &&
    !/S\.(profil|altitude|chercher)\(/.test(v + d));
  // Un objet du sol n'a pas de profondeur connue : son dessin ne lit que l'altitude du terrain.
  const formeSol = (d.match(/function _formeSol\([\s\S]*?\n {2}\}/) || [""])[0];
  t("carrières, cavités, mouvements : dessinés au sol, jamais à une profondeur", formeSol.length > 0 && !/\.prof|passes/.test(formeSol) && /ySol/.test(d), formeSol);
  t("altitude du point choisi demandée arrondie", /S\.altitude\(p\.lat, p\.lon, signal, 4, source\)/.test(meme));
  t("aucun dégradé ni motif dans le terrain : rien ne passe pour une couche", !/createLinearGradient|createRadialGradient|createPattern/.test(d));
  t("réserve montrée à l'écran et portée par l'image", /esc\(_reserve\(c, o\)\)/.test(v) && /notes: v\.T\.notes\.concat\(v\.o\.auSol, _reserve\(v\.D, v\.o\)\)/.test(v));
  t("relief utilisé dit à l'écran et dans l'image : légende, source datée, limite du LiDAR", /"relief\." \+ /.test(v) && /"source\.ign\." \+ /.test(v) && /reserveLidar/.test(v) && /relief: _profil\.source/.test(c));
  t("grossissement écrit sous le dessin, valeur calculée", /T\.axe\(ech\.grossissement\)/.test(d));
  t("rien du plan dans la fenêtre ni dans l'image : ni son nom, ni son id, ni une position", !/PLAN_CONFIG|_currentLoadedPlanId|formatGpsCoords|\.lat\b|\.lon\b/.test(v + d));
  t("image enregistrée par la fonction commune", /window\.ktaEnregistrerFichier\(blob, "MyKTAMap_Coupe_" \+ v\.o\.dateIgn\.slice\(0, 10\) \+ "\.png"/.test(v));
  t("le point choisi reste sur l'appareil", /PLAN_PREFS_APPAREIL = \[[^\]]*"pointSol"/.test(lire("js/profileExportImport.js")));
  // Textes : les clés composées échappent à check-i18n.js, et la réserve ne doit pas se perdre à la traduction.
  const cles = ["poserA", "poserB", "poserpoint", "envoi", "envoiPoint", "envoiFait", "sansRecherche", "horsZone", "liste.titre", "liste.titreTous", "leg.auSol", "choix.auSol", "choix.forage", "choix.forageSans",
    "carte", "fiche", "carteEntiere", "agrandir", "reduire", "retour", "perimee", "deplacee", "sol.sansRecherche", "sol.horsZone", "sol.panne", "sol.tronque", "relief.lidar", "relief.rge", "source.ign.lidar", "source.ign.rge"].concat(
    Array.from((COUPE + VUE + CALCUL).matchAll(/_t\("([\w.]+)"[,)]/g), function (x) { return x[1]; }));
  ["fr", "en", "es"].forEach(function (lg) {
    const dico = JSON.parse(lire("lang/" + lg + ".json")), x = function (k) { return dico["coupeterrain." + k] || ""; };
    const manque = cles.filter(function (k) { return !x(k); });
    t(lg + " : tous les textes de la coupe existent", !manque.length, manque);
    t(lg + " : la légende et la source nomment le relief ; ce que le LiDAR ne voit pas est dit", /\{relief\}/.test(x("leg.sol")) && /LiDAR HD/.test(x("source.ign.lidar")) &&
      /RGE ALTI/.test(x("source.ign.rge")) && /galerie|gallery|galería/.test(x("reserveLidar")) && /fontis|sinkhole|hundimiento/.test(x("reserveLidar")));
    t(lg + " : la légende dit que la profondeur d'une carrière n'est pas donnée", /profondeur|depth|profundidad/.test(x("leg.auSol")), x("leg.auSol"));
    t(lg + " : ce qui part à l'IGN est dit arrondi, domaine cité ; sans couches, la réserve dit qu'on ne les connaît pas, et pas de solidité", [x("envoi"), x("envoiPoint")].every(function (s) {
      return /\{ign\}/.test(s) && /arrondis|rounded|redondeados/.test(s);
    }) && /on ne les connaît pas|are not known|no se conocen/.test(x("reserve")) && /solidité|solid|solidez/.test(x("reserve")), [x("envoi"), x("reserve")]);
  });
  console.log(ko ? "\n⛔ coupe du terrain : " + ko + " contrôle(s) en échec" : "\n🎉 coupe du terrain : le calcul tient, rien ne part sans un geste");
  process.exit(ko ? 1 : 0);
})();
