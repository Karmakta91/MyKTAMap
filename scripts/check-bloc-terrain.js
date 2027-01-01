#!/usr/bin/env node
/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */
/* eslint-disable no-console */
// check-bloc-terrain.js — garde-fou BLOQUANT du « Bloc de terrain » (outil Sous-sol : js/sousSolBlocCalcul.js, sousSolBlocScene.js,
// sousSolBloc.js). Le calcul et la demande du relief sont EXÉCUTÉS ici, pas relus.
//   1. cadre : toute la ligne et tout le réseau, galeries lointaines comptées, jamais oubliées en silence ;
//   2. grille : altitudes à leur place (nord, sens de la ligne), relief inconnu jamais inventé ;
//   3. géométries : face à la coupe, flancs, galeries à plat et à leur taille, forages sans couche inventée ;
//   4. toucher : dedans, à côté, trop loin ;
//   5. demande : porte de l'outil, rectangle élargi et arrondi, une seule source, réponse d'erreur, 429, jamais deux à la fois ;
//   6. scène et écran : à la demande, contexte rendu, réserves écrites, coupe et bloc dans le même relief ; textes des trois langues.
"use strict";

const fs = require("fs");
const vm = require("vm");

let ko = 0;
const t = function (n, c, d) { console.log((c ? "✅ " : "❌ ") + n + (c || d === undefined ? "" : " — " + JSON.stringify(d))); if (!c) ko++; };
const lire = function (p) { return fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n"); };
const code = function (s) { return s.replace(/^[ \t]*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, ""); };
const pres = function (a, b, tol) { return Math.abs(a - b) <= tol; };

const CALCUL = lire("js/sousSolBlocCalcul.js"), SCENE = lire("js/sousSolBlocScene.js"), BLOC = lire("js/sousSolBloc.js"), COUPE = lire("js/sousSolCoupe.js"), MOTEUR = lire("js/sousSolDonnees.js");
const w = {};
vm.runInNewContext(lire("js/sousSolCoupeCalcul.js"), { window: w });
vm.runInNewContext(CALCUL, { window: w });
const K = w.KtaBlocCalcul, C = w.KtaCoupeCalcul;

// ── 1. Cadre ──────────
const carre = function (d, e, r) { return [[d - r, e - r], [d + r, e - r], [d + r, e + r], [d - r, e + r]]; };
let c = K.cadre(1000, [carre(300, 200, 2), carre(1200, -350, 2)]);
t("cadre : la ligne et tout le réseau, avec une marge", c.d0 === 0 && c.d1 > 1202 + 30 && c.e0 < -352 - 30 && c.e1 > 202 + 30 && c.hors === 0, c);
c = K.cadre(1000, []);
t("cadre sans galerie : du terrain des deux côtés de la ligne", c.d0 === 0 && c.d1 === 1000 && c.e0 <= -60 && c.e1 >= 60, c);
c = K.cadre(1000, [carre(500, 100, 2), carre(500, 9000, 2)]);
t("galerie à 9 km de la ligne : laissée de côté, et comptée", c.hors === 1 && c.e1 < 1000, c);
t("les galeries montrées sont celles du cadre", K.dedans([carre(500, 100, 2), carre(500, 9000, 2)], c).length === 1);

// ── 2. Grille ──────────
// Ligne en biais ; relief penché connu en tout point : un axe retourné ou une ligne prise à l'envers se voit.
const A = { lat: 46.51, lon: 2.51 }, B = { lat: 46.516, lon: 2.518 }, X = C.axe(A, B), E = { sud: 46.48, ouest: 2.48, nord: 46.54, est: 2.54 };
const plan = function (lat, lon) { return 100 + 2000 * (lat - 46.51) - 900 * (lon - 2.51); };
const image = function (l, h, f) {
  const z = new Float32Array(l * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < l; i++) z[j * l + i] = f(E.nord - (j + 0.5) / h * (E.nord - E.sud), E.ouest + (i + 0.5) / l * (E.est - E.ouest));
  return { emprise: E, l: l, h: h, z: z };
};
const alti = function (z) { return z >= -50 && z <= 5000 ? z : null; };
c = K.cadre(X.L, [carre(200, 150, 2), carre(400, -260, 2)]);
let g = K.grille(X, c, image(700, 900, plan), alti);
const points = [[0, 0], [X.L, 0], [200, 150], [400, -260], [c.d0 + 5, c.e1 - 5], [c.d1 - 5, c.e0 + 5]];
t("altitude à sa place partout, au nord comme au sud, ligne en biais", points.every(function (q) { const p = X.point(q[0], q[1]); return pres(K.solA(g, q[0], q[1]), plan(p.lat, p.lon), 0.05); }),
  points.map(function (q) { const p = X.point(q[0], q[1]); return [K.solA(g, q[0], q[1]), plan(p.lat, p.lon)]; }));
t("hors du bloc : inconnu", K.solA(g, c.d1 + 5, 0) === null && K.solA(g, 0, c.e0 - 5) === null);
t("grille bornée : jamais plus de 322 points de côté", g.n <= 322 && g.m <= 322 && K.grille(X, K.cadre(9000, []), image(700, 900, plan), alti).n <= 322, [g.n, g.m]);
const pr = K.profil(g, X.L, 0);
t("profil du bloc : de A à B, même altitudes", pr[0].d === 0 && pres(pr[pr.length - 1].d, X.L, 1e-9) && pr.every(function (p) { return pres(p.z, K.solA(g, p.d, 0), 1e-9); }));
// Un trou d'un seul coin de l'image : ni altitude, ni triangle.
const mi = X.point(X.L / 2, 100), troue = function (lat, lon) { return Math.abs(lat - mi.lat) < 0.0004 && Math.abs(lon - mi.lon) < 0.0006 ? -9999 : plan(lat, lon); };
const g2 = K.grille(X, c, image(700, 900, troue), alti);
t("relief inconnu : aucune altitude, part comptée, le reste intact", K.solA(g2, X.L / 2, 100) === null && g2.trous > 0 && g2.trous < 0.2 && pres(K.solA(g2, 10, 0), K.solA(g, 10, 0), 1e-3) && g2.min > 0, g2.trous);
const T1 = K.terrain(g, 50), T2 = K.terrain(g2, 50);
t("relief inconnu : aucun triangle n'y touche", T1.idx.length === (g.n - 1) * (g.m - 1) * 6 && T2.idx.length < T1.idx.length && Array.from(T2.idx).every(function (i) { return g2.z[i] === g2.z[i]; }));
t("sommet du terrain : x le long de la ligne, hauteur au-dessus du bas, côté ouvert vers l'observateur", pres(T1.pos[0], c.d0, 1e-3) && pres(T1.pos[1], g.z[0] - 50, 1e-3) && pres(T1.pos[2], -c.e0, 1e-3) && T1.pos[2] > 0);

// ── 3. Géométries ──────────
const niveaux = [{ zSol: 70, zPlafond: 72 }, { zSol: 55, zPlafond: 57 }], base = K.plancher(g, niveaux, [{ tete: 100, prof: 40 }]);
t("bas du bloc : sous le relief et sous le niveau le plus bas", base < 55 && base < g.min);
t("un forage très profond ne creuse pas tout le bloc", K.plancher(g, niveaux, [{ tete: 100, prof: 3000 }]) > 55 - 0.2 * Math.max(c.d1 - c.d0, c.e1 - c.e0));
const face = K.face(g, base, 120);
t("face de coupe : dans le plan de la coupe, du bas à la surface", face.paroi.length > 0 && Array.from({ length: face.paroi.length / 3 }, function (_, i) { return i; }).every(function (i) {
  const y = face.paroi[3 * i + 1]; return pres(face.paroi[3 * i + 2], -120, 1e-3) && (y === 0 || pres(y, K.solA(g, face.paroi[3 * i], 120) - base, 0.01)); }));
t("lignes d'altitude : rondes, jamais au-dessus du sol", face.lignes.length > 0 && Array.from({ length: face.lignes.length / 6 }, function (_, i) { return i; }).every(function (i) {
  const z = face.lignes[6 * i + 1] + base; return pres(z / face.pas, Math.round(z / face.pas), 1e-3) && z <= K.solA(g, face.lignes[6 * i], 120) + 0.01; }), face.pas);
const trou = K.face(g2, base, 100);
t("coupe dans un trou du relief : la face s'interrompt", trou.paroi.length < K.face(g, base, 100).paroi.length);
t("flancs : les quatre côtés", K.flancs(g, base).length === 2 * ((g.n - 1) + (g.m - 1)) * 18);
const piece = [[100, 10], [140, 10], [140, 13], [100, 13]], horaire = piece.slice().reverse(), G1 = K.galeries([piece], 70, 72, 50), G2 = K.galeries([horaire], 70, 72, 50);
const hauteurs = function (x) { return Array.from(new Set(Array.from({ length: x.pos.length / 3 }, function (_, i) { return x.pos[3 * i + 1]; }))).sort().join(); };
t("galerie : à plat, du sol au plafond du niveau, dessus d'abord", hauteurs(G1) === "20,22" && G1.dessus === 6 && Array.from({ length: 6 }, function (_, i) { return G1.pos[3 * i + 1]; }).every(function (y) { return y === 22; }));
// ── Structures et zones ──────────
const eventail = function (r) { return r.slice(2).map(function (q, i) { return [0, i + 1, i + 2]; }); };
const objet = function (plus) { return Object.assign({ genre: "structures", anneaux: [[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]]], bas: 0, haut: 1, dessus: 0.5 }, plus); };
const V1 = K.volumes([objet(), objet({ genre: "zones", haut: 0.25, dessus: 0, anneaux: [[[9, 9], [9, 12], [12, 12]], [[20, 0], [21, 0]]] })], 70, 78, 50, eventail);
const ysDe = function (v, r) { return Array.from(new Set(v.rang.map(function (x, i) { return x === r ? v.pos[3 * i + 1] : null; }).filter(function (y) { return y !== null; }))).sort().join(); };
t("structure : du sol au plafond du niveau ; zone : à sa part de la hauteur", ysDe(V1, 0) === "20,28.5" && ysDe(V1, 1) === "20,22", [ysDe(V1, 0), ysDe(V1, 1)]);
t("volumes : dessus d'abord, contour refermé compté une fois, moins de trois points : rien", V1.dessus === 9 && V1.pos.length / 3 === 9 + 24 + 18 && V1.rang.length === V1.pos.length / 3, [V1.dessus, V1.pos.length / 3]);
t("volumes : faces tournées vers l'extérieur, même contour à l'envers", [V1, K.volumes([objet({ anneaux: [[[0, 4], [4, 4], [4, 0], [0, 0]]] })], 70, 78, 50, eventail)].every(function (v) {
  return v.rang.every(function (r, i) { return r || i < v.dessus || v.norm[3 * i] * (v.pos[3 * i] - 2) + v.norm[3 * i + 2] * (v.pos[3 * i + 2] + 2) > 0; }); }));
t("contour noir : les structures seules", V1.contour.length === 4 * 12 && K.volumes([objet({ genre: "zones" })], 70, 78, 50, eventail).contour.length === 0, V1.contour.length);
const Lc = [[0, 0], [12, 0], [12, 4], [4, 4], [4, 12], [0, 12]];
t("dans un contour creux : le creux est dehors", K.dansAnneau(Lc, 2, 10) && K.dansAnneau(Lc, 10, 2) && !K.dansAnneau(Lc, 10, 10));
const G3 = K.galeries([piece], 70, 72, 50, true);
t("galerie d'une salle à piliers : une bande au sol", Math.max.apply(null, Array.from({ length: G3.pos.length / 3 }, function (_, i) { return G3.pos[3 * i + 1]; })) < 20.5 && G3.pos.length === G1.pos.length);
const dehors = function (x) { return Array.from({ length: x.pos.length / 3 - x.dessus }, function (_, i) { return x.dessus + i; }).every(function (i) { return x.norm[3 * i] * (x.pos[3 * i] - 120) + x.norm[3 * i + 2] * (x.pos[3 * i + 2] + 11.5) > 0; }); };
t("côtés éclairés de l'extérieur, quel que soit le sens de la pièce", dehors(G1) && dehors(G2));
t("élargie à l'écran : en travers seulement, vers l'extérieur", Array.from({ length: G1.pos.length / 3 }, function (_, i) { return i; }).every(function (i) {
  return G1.ecart[2 * i] === 0 && pres(Math.abs(G1.ecart[2 * i + 1]), 1, 1e-6) && G1.ecart[2 * i + 1] * (G1.pos[3 * i + 2] + 11.5) > 0; }));
const passes = [{ a: 0, b: 4 }, { a: 6, b: 10 }], tr = function (f, bas) { return K.troncons(f, bas).map(function (x) { return [x.a, x.b, x.i]; }); };
t("forage : ses passes à leur place, le non décrit reste non décrit", JSON.stringify(tr({ tete: 100, prof: 15, passes: passes }, 0)) === "[[0,4,0],[4,6,null],[6,10,1],[10,15,null]]", tr({ tete: 100, prof: 15, passes: passes }, 0));
t("forage coupé au bas du bloc ; sans profondeur ni passe, aucune colonne", JSON.stringify(tr({ tete: 100, prof: 15, passes: passes }, 92)) === "[[0,4,0],[4,6,null],[6,8,1]]" && tr({ tete: 100, prof: null, passes: null }, 0).length === 0);
const nord = K.nord(X), loin = X.projeter({ lat: A.lat + 0.01, lon: A.lon });
t("nord du bloc : celui de la carte", pres(nord.d, loin.d / Math.hypot(loin.d, loin.e), 1e-3) && pres(nord.e, loin.e / Math.hypot(loin.d, loin.e), 1e-3), nord);

const fm = function (e, tranche, ouvert) { return K.forageMontre({ e: e }, tranche, ouvert, 100); };
t("côté ouvert, un forage n'est montré qu'à l'écart de la tranche ; côté terrain, toujours", fm(-100, 0, true) && !fm(-101, 0, true) && fm(900, 0, true) && !fm(-60, 60, true) && fm(-150, -60, true));
t("bloc fermé : tous les forages", fm(-900, 0, false) && fm(-60, 60, false));

// ── 4. Toucher ──────────
t("toucher : 0 dedans, la distance à côté, rien trop loin", K.toucherGalerie([piece], 120, 11, 5) === 0 && pres(K.toucherGalerie([piece], 120, 16, 5), 3, 1e-9) && K.toucherGalerie([piece], 120, 30, 5) === null && K.toucherGalerie([horaire], 120, 11, 5) === 0);

// ── 5. Demande ──────────
const STOCKAGE = lire("js/utils.js").replace(/^[\s\S]*?(?=\/\/ ── window\.ktaStockageLocal)/, "") + "\n";
function moteur(o) {
  const urls = [], pauses = [], ls = o.cle === undefined ? {} : { myktamap_sous_sol_opt_in_v1: o.cle };
  let enVol = 0, ensemble = 0;
  const win = { DevMode: { isActive: function () { return false; } }, IncognitoMode: { isActive: function () { return !!o.incognito; } }, addEventListener: function () {}, dispatchEvent: function () {} };
  const ctx = { window: win, document: { addEventListener: function () {} }, navigator: { onLine: !o.horsLigne },
    localStorage: { getItem: function (k) { return k in ls ? ls[k] : null; }, setItem: function () {} }, CustomEvent: function () {},
    fetch: function (url) {
      urls.push(url);
      ensemble = Math.max(ensemble, ++enVol);
      const q = new URL(url).searchParams, statut = o.statut ? o.statut(q, urls.length) : 200, corps = o.reponse ? o.reponse(q) : new ArrayBuffer(Number(q.get("WIDTH")) * Number(q.get("HEIGHT")) * 4);
      return new Promise(function (fin) { setImmediate(fin); }).then(function () {
        enVol--;
        const l = o.flux ? o.flux(corps) : null;
        return { ok: statut === 200, status: statut, headers: { get: function () { return null; } }, arrayBuffer: function () { return Promise.resolve(corps); },
          body: l && { getReader: function () { return { read: function () { return Promise.resolve(l.length ? { value: l.shift(), done: false } : { done: true }); } }; } } };
      });
    },
    setTimeout: function (f, ms) { if (ms > 5000) return setTimeout(f, ms); pauses.push(ms); return setTimeout(f, 0); },
    AbortController: AbortController, TextDecoder: TextDecoder, TextEncoder: TextEncoder, URL: URL, Blob: Blob, clearTimeout: clearTimeout, console: { warn: function () {}, log: function () {} } };
  vm.runInNewContext(STOCKAGE + MOTEUR, ctx);
  return { S: win.KtaSousSol, urls: urls, pauses: pauses, ensemble: function () { return ensemble; } };
}
const BOITE = { sud: 46.123456, nord: 46.127891, ouest: 2.123456, est: 2.131234 };
const source = function (u) { const l = new URL(u).searchParams.get("LAYERS"); return /LIDAR-HD_MNT/.test(l) ? "lidar" : /HIGHRES$/.test(l) ? "rge" : /ORTHOPHOTOS$/.test(l) ? "photo" : l; };
const code2 = function (p) { return p.then(function () { return "ok"; }, function (x) { return x.code; }); };
const plein = function () { return true; };
(async function () {
  for (const x of [["case décochée", { cle: "0" }, "coupe"], ["incognito", { incognito: true }, "incognito"], ["hors ligne", { horsLigne: true }, "horsligne"]]) {
    const m = moteur(x[1]), r = [await code2(m.S.relief(BOITE, undefined, undefined, plein)), await code2(m.S.photo(BOITE))];
    t("relief et photo, " + x[0] + " : zéro requête", m.urls.length === 0 && r.join() === x[2] + "," + x[2], { r: r, urls: m.urls });
  }
  let m = moteur({}), r = await m.S.relief(BOITE, undefined, undefined, plein), q = new URL(m.urls[0]).searchParams;
  const b = q.get("BBOX").split(",").map(Number), z = m.S.zoneAutour(BOITE).emprise;
  t("relief : une seule requête, le LiDAR HD, à l'IGN", m.urls.length === 1 && source(m.urls[0]) === "lidar" && /^https:\/\/data\.geopf\.fr\/wms-r\/wms\?/.test(m.urls[0]) && r.source === "lidar", m.urls);
  t("rectangle envoyé : celui du mode plan (élargi, calé sur la grille), rien d'autre", b.join() === [z.sud, z.ouest, z.nord, z.est].map(function (v) { return Number(v.toFixed(3)); }).join() &&
    b.every(function (v) { return pres(v / 0.02, Math.round(v / 0.02), 1e-6); }) && b[0] < BOITE.sud - 0.005 && b[2] > BOITE.nord + 0.005 &&
    Array.from(q.keys()).sort().join() === "BBOX,CRS,FORMAT,HEIGHT,LAYERS,REQUEST,SERVICE,STYLES,VERSION,WIDTH", m.urls[0]);
  const m2 = moteur({});
  await m2.S.relief({ sud: 46.1241, nord: 46.1265, ouest: 2.1251, est: 2.1305 }, undefined, undefined, plein);
  t("deux réseaux voisins : la même requête", m2.urls[0] === m.urls[0], m2.urls);
  t("taille reçue annoncée tenue : 4 Mo environ, points carrés", r.z.length === r.l * r.h && pres(r.z.length * 4 / 1e6, 4, 0.1) && /const MO_RELIEF = 4;/.test(BLOC), r.z.length);
  m = moteur({}); r = await m.S.relief(BOITE, undefined, undefined, function () { return false; });
  t("LiDAR HD incomplet : tout le rectangle au RGE ALTI, aucun mélange", m.urls.map(source).join() === "lidar,rge" && r.source === "rge", m.urls);
  const quarts = function (c) { const u = new Uint8Array(c).map(function (_, i) { return i % 251; }), q4 = Math.ceil(u.length / 4) + 1; return [0, 1, 2, 3].map(function (i) { return u.slice(i * q4, (i + 1) * q4); }); };
  const avance = [];
  m = moteur({ flux: quarts }); r = await m.S.relief(BOITE, undefined, undefined, plein, function (src, n, total) { avance.push([src, n / total]); });
  const recu = new Uint8Array(r.z.buffer);
  t("réponse suivie morceau par morceau : part vraiment reçue, octets remis bout à bout", avance.length === 5 && avance[0][1] === 0 && avance[4][1] === 1 && pres(avance[2][1], 0.5, 0.01) && avance.every(function (x) { return x[0] === "lidar"; }) &&
    recu.every(function (v, i) { return v === i % 251; }), avance);
  m = moteur({}); r = await m.S.relief(BOITE, undefined, "rge", function () { return false; });
  t("relief demandé dans une source précise : celle-là seulement", m.urls.map(source).join() === "rge" && r.source === "rge", m.urls);
  m = moteur({ reponse: function () { return new TextEncoder().encode("<ServiceExceptionReport/>").buffer; } });
  t("message d'erreur rendu en 200 : pas pris pour un relief", await code2(m.S.relief(BOITE, undefined, undefined, plein)) === "reponse" && m.urls.length === 2, m.urls.length);
  t("ni pour une photo", await code2(m.S.photo(BOITE)) === "reponse");
  m = moteur({ statut: function (x, i) { return i < 3 ? 429 : 200; } });
  r = await m.S.relief(BOITE, undefined, undefined, plein);
  t("429 passager : attendu puis redemandé", r.source === "lidar" && m.urls.length === 3 && m.pauses.length === 2, m.pauses);
  m = moteur({ reponse: function (x) { return x.get("LAYERS") && /ORTHO/.test(x.get("LAYERS")) ? new Uint8Array([0xFF, 0xD8, 1]).buffer : new ArrayBuffer(Number(x.get("WIDTH")) * Number(x.get("HEIGHT")) * 4); } });
  const deux = await Promise.all([m.S.relief(BOITE, undefined, undefined, plein), m.S.photo(BOITE), m.S.relief(BOITE, undefined, undefined, plein)]);
  t("jamais deux demandes à la fois ; la photo demande le même rectangle", m.ensemble() === 1 && m.urls.length === 3 && new URL(m.urls[1]).searchParams.get("BBOX") === new URL(m.urls[0]).searchParams.get("BBOX") && deux[1].l > 0, m.urls);
  t("altitude sans donnée reconnue comme pour la coupe", m.S.altiRecue(-9999) === null && m.S.altiRecue(-99999) === null && m.S.altiRecue(-352.8) === null && m.S.altiRecue(12.5) === 12.5);

  // ── 6. Scène et écran ──────────
  const s = code(SCENE), e = code(BLOC), co = code(COUPE), relief = (e.match(/S\.relief\(/g) || []).length, photo = (e.match(/S\.photo\(/g) || []).length;
  t("relief demandé à l'ouverture du bloc seulement, photo à son bouton seulement", relief === 1 && /async function _charger\(v\) \{[\s\S]*?S\.relief\([\s\S]*?\n {2}\}/.test(e) && photo === 1 && /async function _photo\(v\) \{[\s\S]*?S\.photo\(/.test(e) &&
    /quoi === "bloc"\) B\.ouvrir\(_hoteBloc\(\)\);/.test(co) && !/S\.(relief|photo)\(/.test(co), [relief, photo]);
  t("aucune image au repos : pas de boucle, une image attendue à la fois", (s.match(/requestAnimationFrame\(/g) || []).length === 1 && /if \(!attendue && !fini\) attendue = requestAnimationFrame\(image\)/.test(s) && !/setInterval|setAnimationLoop/.test(s));
  t("à la fermeture, tout est rendu à la carte graphique", /rd\.forceContextLoss\(\);\n\s*cv\.width = cv\.height = 0;/.test(s) && /onClose: function \(\) \{ _liberer\(v\); \}/.test(e) && /v\.scene\.liberer\(\)/.test(e));
  t("three.js : le fichier de la vue 3D, chargé à l'ouverture seulement", /const URL_THREE = "lib\/three\/three\.module\.js";/.test(e) && fs.existsSync("lib/three/three.module.js") && !/src="[^"]*three/.test(lire("index.html")));
  t("même relief pour le bloc et la coupe : passage au RGE ALTI des deux, en une fois", /if \(r\.source !== depart\) \{\s*const appliquer = await h\.auRge\(v\.ctrl\.signal\);\s*if \(!ici\(\)\) return;\s*appliquer\(\);/.test(e));
  t("attente : la barre commune de l'outil, aucune autre", (e.match(/F\.progression\(/g) || []).length === 1 && /F\.avancer\(boite, part, etapes\)/.test(e) && !/kta-soussol-tourne|spinner|loader/.test(e) && !/_dire\(v, _t\("attente"\)\)/.test(e));
  t("forages non reçus : le bloc s'ouvre et le dit sur la scène", /foragesManquent: function/.test(co) && /v\.sansForages \? '<li class="kta-tx-warn">/.test(e) && !/foragesManquent\(\)\) (return|throw)/.test(e));
  t("un forage masqué ne se touche pas, n'a plus d'étiquette ni de bulle", /if \(!q\.montre\) return;/.test(s) && /if \(x\.f\) x\.cache = !v\.scene\.montre\(x\.f\)/.test(e) && (e.match(/_lacherMasque\(v\);/g) || []).length === 2);
  t("à plat et approximatif : écrit en permanence sur la scène", /class="kta-bloc-reserve">' \+ esc\(_t\("plat"\)\) \+ "<br>" \+ esc\(_t\("reserve"\)\)/.test(e));
  t("consultation seule : ni session, ni préférence, ni nom ou place du plan", !/localStorage|sessionStorage|indexedDB|saveSession|PLAN_CONFIG|_currentLoadedPlanId|formatGpsCoords|ktaEnregistrerFichier/.test(e + s + code(CALCUL)));
  const cles = Array.from(new Set(Array.from(e.matchAll(/_t\("([\w.]+)"[,)]/g), function (x) { return x[1]; }).concat(["relancer", "reessayer", "coupe", "transparence", "hauteurs"],
    Array.from(co.matchAll(/manque: "(\w+)"/g), function (x) { return "manque." + x[1]; }), Array.from((co.match(/function _manqueBloc\(\) \{[\s\S]*?\n {2}\}/) || [""])[0].matchAll(/"(\w+)"/g), function (x) { return "manque." + x[1]; }))));
  t("clés relevées dans le code", cles.length > 40, cles.length);
  ["fr", "en", "es"].forEach(function (lg) {
    const dico = JSON.parse(lire("lang/" + lg + ".json")), x = function (k) { return dico["coupeterrain.bloc." + k] || ""; }, manque = cles.filter(function (k) { return !x(k); });
    t(lg + " : tous les textes du bloc existent", !manque.length, manque);
    t(lg + " : ce qui part est dit avant (domaine, rectangle, arrondi, taille), pour le relief comme pour la photo", /\{ign\}/.test(x("envoi")) && /\{largeur\}.*\{hauteur\}/.test(x("envoi")) && /arrondi|rounded|redondeado/.test(x("envoi")) && /\{mo\}/.test(x("envoi")) &&
      /\{ign\}/.test(x("photoEnvoi")) && /rectangle|rectángulo/.test(x("photoEnvoi")), [x("envoi"), x("photoEnvoi")]);
    t(lg + " : à plat, à la profondeur saisie ; approximatif, jamais pour la solidité", /à plat|flat|plano/.test(x("plat")) && /approxima|aproxima/i.test(x("reserve")) && /solidité|solid|solidez/.test(x("reserve")), [x("plat"), x("reserve")]);
    t(lg + " : l'épaisseur touchée est dite « environ »", /environ|about|unos/.test(x("bulle.niveau")), x("bulle.niveau"));
  });
  console.log(ko ? "\n⛔ bloc de terrain : " + ko + " contrôle(s) en échec" : "\n🎉 bloc de terrain : le relief est à sa place, rien ne part sans un geste");
  process.exit(ko ? 1 : 0);
})();
