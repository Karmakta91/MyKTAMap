#!/usr/bin/env node
/*
 * MyKTAMap — check-masse-sol.js
 * Filet de la zone « Masse au sol » (`masse-sol`, remblai partiel) et de sa part comblée (`comble`, 0-1, absente = ½).
 *
 * ⚠️ Contrat (docs/ETUDE_REMBLAIS.md, décisions du 11/11/2026) : style du canon (sable, grains dont le nombre suit la
 * part, contour tireté court), valeur par crans ¼ ½ ¾ ou libre, ≥ 1 = un Comblé (`remblais`) ; champ gardé par
 * chaque copie et à l'aller-retour KMZ (`mkm:comble`, style `#zone_masse-sol`), GeoJSON (propriété `comble`) et import
 * SIG (synonymes ms / masse au sol / remblai partiel, colonne de hauteur facultative) ; DÉFAUT d'un polygone SIG non
 * reconnu = masse au sol (un Comblé posé en silence deviendrait un obstacle), compté pour l'écran de correspondance.
 *
 * CHARGE les vrais modules dans un bac à sable, sur des objets FICTIFS (aucune donnée de data/ ici). La relecture
 * d'un KMZ (DOMParser), la fiche, le Tableur et la légende se jouent dans scripts/smoke/checkup-masse-sol.js.
 *
 * Usage : node scripts/check-masse-sol.js   (exit 1 si un contrôle échoue)
 */
"use strict";

const fs = require("fs");
const vm = require("vm");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const lire = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const KTA_ESC = (function () {
  const m = lire("js/langManager.js").match(/window\.ktaEsc = (function\(s\) \{[\s\S]*?\n\};)/);
  if (!m) throw new Error("window.ktaEsc introuvable dans js/langManager.js");
  return vm.runInNewContext("(" + m[1].replace(/;$/, "") + ")");
})();

let ko = 0;
const t = (n, c, d) => { console.log((c ? "✅" : "❌") + " " + n + (!c && d !== undefined ? " " + JSON.stringify(d) : "")); if (!c) ko++; };
const J = JSON.stringify;
const carre = (cx, cy, r) => [{ x: cx - r, y: cy - r }, { x: cx + r, y: cy - r }, { x: cx + r, y: cy + r }, { x: cx - r, y: cy + r }];

function contexte(cfg) {
  const win = {
    console: { log() {}, warn() {}, error() {} },
    APP_CONFIG: Object.assign({ multiLevel: false, imageHeight: 1000, scale: 4, visibleLevels: [0] }, cfg || {}),
    I18n: { t: (k, p) => k + (p ? J(p) : ""), has: () => false },
    formatDistance: (m) => (Math.round(m * 10) / 10) + " m",
    ktaLocale: () => "fr-FR",
    ktaEsc: KTA_ESC,
    ktaRetirerCalque: function (l) { if (l) l.remove(); },
    Blob, Uint8Array, ArrayBuffer, DataView, Math, JSON, Promise, Error, Date, Set, Map,
    isFinite, Number, Array, String, Object, RegExp
  };
  win.window = win; win.globalThis = win;
  vm.createContext(win);
  return win;
}
function charger(win, fichiers) {
  fichiers.forEach(function (f) { vm.runInContext(lire(f), win, { filename: f }); });
}

(async function main() {
  // ── 1. Canon : type, part comblée par défaut, texte des crans, empilement ──
  {
    const w = contexte();
    charger(w, ["js/styleResolver.js"]);
    t("type built-in : ktaStyleBuiltins(zones) contient masse-sol", w.ktaStyleBuiltins("zones").indexOf("masse-sol") >= 0);
    const C = w.ktaCombleZone;
    t("part comblée : absente, nulle ou illisible = ½, nombre gardé, ≥ 1 gardé (la fiche propose Comblé)",
      C({}) === 0.5 && C({ comble: 0.75 }) === 0.75 && C({ comble: "x" }) === 0.5 && C({ comble: 0 }) === 0.5 &&
      C({ comble: 1.2 }) === 1.2 && C(null) === 0.5);
    t("sol abaissé : part négative gardée (−½), bornée à −1 (−2 → −1)",
      C({ comble: -0.5 }) === -0.5 && C({ comble: -1 }) === -1 && C({ comble: -2 }) === -1);
    const V = w.ktaCombleValide;
    t("saisie et import : [−1 ; 1[ sauf 0 (ktaCombleValide)", V(-1) && V(-0.25) && V(0.9) && !V(0) && !V(1) &&
      !V(-1.01) && !V(NaN) && !V("0,5"));
    const T = w.ktaTexteComble;
    t("texte : crans ¼ ½ ¾, valeur libre en décimale locale (0,9)",
      T(0.25) === "¼" && T(0.5) === "½" && T(0.75) === "¾" && T(0.9) === "0,9" && T(-0.25) === "−¼" &&
      T(-0.5) === "−½" && T(-0.75) === "−¾" && T(-0.9) === "-0,9");
    w.getNiveauVertical = (n) => ({ hauteurM: n === -1 ? 10 : 2 });
    const M = w.ktaMetresComble;
    t("mètres : d'après la hauteur du niveau de la zone (½ de 10 m = 5 m ; ¾ de 2 m = 1,5 m)",
      M({ level: -1 }, 0.5).m === 5 && M({ level: -1 }, 0.5).h === 10 && M({}, 0.75).m === 1.5 &&
      M({}, -0.5).m === -1);
    const O = w.KTA_ORDRE_ZONES;
    t("empilement : eau < masse au sol < remblais (Comblé) < effondrement < inaccessible",
      O.eau < O["masse-sol"] && O["masse-sol"] < O.remblais && O.remblais < O.effondrement &&
      O.effondrement < O.inaccessible);
    t("aplat (exports, KMZ, OSM) : sable léger, contour brun",
      J(w.ktaResolveStyle("zones", "masse-sol", { flat: true })).indexOf('"fillColor":"#c9b48c"') >= 0);
  }

  // ── 2. Carte : la zone passe sa part comblée au canon (densité des grains) ──
  {
    const w = contexte();
    const recus = [];
    const couche = function () { return { addTo() { return this; }, remove() {}, bindPopup() {}, on() {} }; };
    w.L = { polygon: couche, polyline: couche, circleMarker: couche };
    w.map = { on() {} };
    w.convertCoord = (x, y) => [1000 - y, x];
    w._aucunModeEditionActif = () => true;
    charger(w, ["js/styleResolver.js"]);
    const vrai = w.ktaResolveStyle;
    w.ktaResolveStyle = function (cat, cle, opts) { recus.push({ cle: cle, opts: opts }); return vrai(cat, cle, opts); };
    charger(w, ["js/zones.js"]);
    w.setZones([{ type: "masse-sol", comble: 0.75, points: carre(100, 100, 20) },
      { type: "masse-sol", points: carre(300, 100, 20) }]);
    const ms = recus.filter(r => r.cle === "masse-sol");
    t("rendu : chaque masse au sol demande son style avec sa part (¾, puis ½ par défaut)",
      ms.length >= 2 && ms.some(r => r.opts && r.opts.comble === 0.75) && ms.some(r => r.opts && r.opts.comble === 0.5));
  }

  // ── 3. Fiche et Tableur (convertirObjet.js) ──
  {
    const w = contexte();
    let zones = [{ uid: "zn_m", type: "masse-sol", level: 0, points: carre(1, 1, 1) },
      { uid: "zn_e", type: "eau", level: 0, points: carre(5, 5, 1) }];
    const notes = [];
    w.getZones = () => zones; w.setZones = (l) => { zones = l; };
    w.getRoads = () => []; w.setRoads = () => {};
    w.getStructures = () => []; w.setStructures = () => {};
    w.HistoryManager = { captureState: () => ({}), record: (lbl) => notes.push(lbl) };
    w.KtaUid = { touch: (o) => { o.updatedAt = 1; }, getTombstones: () => [], getTracesCopie: () => [] };
    w.ktaTexteComble = (v) => String(v);
    charger(w, ["js/styleResolver.js", "js/poiJonction.js", "js/convertirObjet.js"]);
    const C = w.KtaConvertir;
    t("fiche : ¾ appliqué en place (même objet, horodaté), une entrée d'historique",
      C.changerComble(zones[0], 0.75) === true && zones[0].comble === 0.75 && zones[0].updatedAt === 1 &&
      notes.length === 1);
    t("fiche : même valeur = rien à annuler (pas d'entrée)", C.changerComble(zones[0], 0.75) === false && notes.length === 1);
    t("fiche : ≥ 1 refusé ici (la fiche propose d'abord Comblé), 0, sous −1 et texte refusés",
      C.changerComble(zones[0], 1) === false && C.changerComble(zones[0], 0) === false &&
      C.changerComble(zones[0], -1.5) === false && C.changerComble(zones[0], "x") === false &&
      zones[0].comble === 0.75);
    t("fiche : sol abaissé −½ appliqué (une entrée), puis ¾ remis",
      C.changerComble(zones[0], -0.5) === true && zones[0].comble === -0.5 && notes.length === 2 &&
      C.changerComble(zones[0], 0.75) === true && zones[0].comble === 0.75);
    t("fiche : refusé sur une zone qui n'est pas une masse au sol", C.changerComble(zones[1], 0.5) === false);
    t("changement de type : passer en Comblé (remblais) retire la part comblée",
      C.convertir("zones", zones[0], "zones", "remblais") === true &&
      zones.some(z => z.uid === "zn_m" && z.type === "remblais" && !("comble" in z)));
    // Tableur : seule une part lisible dans [−1 ; 1[ sauf 0 passe ; la première ligne fautive arrête tout.
    zones = [{ uid: "zn_t", type: "masse-sol", level: 0, points: carre(1, 1, 1) }];
    const orig = JSON.parse(J(zones));
    const ligne = (c) => [Object.assign({}, orig[0], { comble: c })];
    const appliquer = (l) => C.appliquerTableau("zones", l, { origines: new Map([[l[0], orig[0]]]) });
    const r1 = appliquer(ligne(1.5));
    t("Tableur : 1,5 refusé (code comble), rien d'écrit", r1 && r1.erreur && r1.erreur.code === "comble" && !("comble" in zones[0]));
    const rb = appliquer(ligne(-1.5));
    t("Tableur : −1,5 refusé (code comble)", rb && rb.erreur && rb.erreur.code === "comble");
    const r0 = appliquer(ligne(0));
    t("Tableur : 0 refusé (code comble)", r0 && r0.erreur && r0.erreur.code === "comble");
    const rn = appliquer(ligne(-0.25));
    t("Tableur : −0,25 (sol abaissé) accepté", rn && !rn.erreur && zones[0].comble === -0.25, rn);
  }

  // ── 4. KMZ et GeoJSON ──
  {
    const w = contexte();
    charger(w, ["js/poiJonction.js", "js/styleResolver.js", "js/kmzExport.js", "js/geojsonExport.js"]);
    const KE = w.KmzExport, GJ = w.GeojsonExport;
    const tr = KE.buildTransformCalib({
      pointA: { x: 300, y: 2700, lat: 46.5, lng: 3.0 },
      pointB: { x: 3600, y: 400, lat: 46.50845, lng: 3.02631 },
      pointC: { x: 3500, y: 2800, lat: 46.49840, lng: 3.02560 }
    });
    w.APP_CONFIG.imageHeight = 3000;
    const data = { editorPoints: [], roads: [], structures: [], zones: [
      { type: "masse-sol", comble: 0.75, points: carre(1000, 1000, 50), description: "MasseTroisQuarts" },
      { type: "masse-sol", points: carre(1500, 1000, 50), description: "MasseSansValeur" },
      { type: "masse-sol", comble: -0.5, points: carre(2000, 1000, 50), description: "MasseCreuse" },
      { type: "masse-sol", comble: 0.5, nature: "non-exploitee", points: carre(2500, 1000, 50),
        description: "MasseNonExploitee" },
      { type: "masse-sol", comble: -0.25, nature: "non-exploitee", points: carre(2500, 1500, 50),
        description: "CreuxNatureIgnoree" }
    ] };
    const inc = { points: false, roads: false, zones: true, structures: false, jonctions: false, itineraire: false };
    const kml = KE.genererKml({ transform: tr, planName: "Test", include: inc, levels: null, data: data });
    t("KMZ : style #zone_masse-sol déclaré et utilisé",
      kml.indexOf('<Style id="zone_masse-sol">') >= 0 && kml.indexOf("<styleUrl>#zone_masse-sol</styleUrl>") >= 0);
    const pm = kml.split("<Placemark>").slice(1);
    const pmDe = (txt) => pm.find(p => p.indexOf(txt) >= 0) || "";
    t("KMZ : mkm:comble 0.75 sur la zone ¾, absent sur la zone sans valeur (relue à ½)",
      pmDe("MasseTroisQuarts").indexOf('mkm:comble"><value>0.75<') >= 0 && pmDe("MasseSansValeur").indexOf("mkm:comble") < 0);
    t("KMZ : sol abaissé écrit signé (mkm:comble -0.5)", pmDe("MasseCreuse").indexOf('mkm:comble"><value>-0.5<') >= 0);
    const ki = lire("js/kmzImport.js");
    t("KMZ relu : #zone_masse-sol reconnu, mkm:comble reposé sur la zone (masse au sol seulement)",
      /#zone_\(eau\|masse-sol\|remblais/.test(ki) && /name === "mkm:comble"/.test(ki) &&
      /zoneType === "masse-sol" && _mkmData\.comble !== null\) _zn\.comble = _mkmData\.comble/.test(ki) &&
      /Number\.isFinite\(c\) && c !== 0 && c >= -1\) out\.comble = c/.test(ki));
    const fc = GJ.generer({ transform: tr, epsg: 4326, planName: "Test", include: inc, levels: null, data: data });
    const f = fc.features.filter(x => x.properties.type === "masse-sol");
    t("GeoJSON : propriété comble (¾, ½ pour la zone sans valeur, −½ signée)",
      f.length === 5 && f.some(x => x.properties.comble === 0.75) && f.some(x => x.properties.comble === 0.5) &&
      f.some(x => x.properties.comble === -0.5));
    // Masse non exploitée : `nature` transportée seulement pour une part > 0 (contrat ktaMasseNonExploitee).
    t("KMZ : mkm:nature non-exploitee sur la masse non exploitée, absent sur un remblai et sur un creux",
      pmDe("MasseNonExploitee").indexOf('mkm:nature"><value>non-exploitee<') >= 0 &&
      pmDe("MasseTroisQuarts").indexOf("mkm:nature") < 0 && pmDe("CreuxNatureIgnoree").indexOf("mkm:nature") < 0);
    t("KMZ relu : mkm:nature reposée sur une masse au sol de part positive seulement",
      /name === "mkm:nature"/.test(ki) &&
      /zoneType === "masse-sol" && _mkmData\.nature && !\(_mkmData\.comble < 0\)\) _zn\.nature/.test(ki));
    const nat = f.filter(x => x.properties.nature === "non-exploitee");
    t("GeoJSON : propriété nature sur la seule masse non exploitée de part positive",
      nat.length === 1 && nat[0].properties.comble === 0.5);
  }

  // ── 5. Import SIG (sigImport.js) ──
  {
    const w = contexte();
    w.KmzExport = { gpsToPlan: (t2, lat, lng) => ({ x: lng * 1000, y: lat * 1000 }) };
    charger(w, ["js/sigImport.js"]);
    const S = w.SigImport;
    const pm = S.proposerMapping(["ms", "Masse au sol", "remblai partiel", "masse au ciel", "MC", "comble",
      "remblai", "Remblais", "truc"], "zones");
    t("synonymes : ms / masse au sol / remblai partiel → masse-sol",
      pm.ms === "masse-sol" && pm["Masse au sol"] === "masse-sol" && pm["remblai partiel"] === "masse-sol");
    t("synonymes : masse au ciel / mc / comble → Comblé (remblais) ; remblai(s) seul reste Comblé ; inconnu = défaut",
      pm["masse au ciel"] === "remblais" && pm.MC === "remblais" && pm.comble === "remblais" &&
      pm.remblai === "remblais" && pm.Remblais === "remblais" && pm.truc === null);
    const c = (v) => S.combleDe({ h: v }, "h");
    t("colonne de hauteur : 0,5 / 0.75 = part, 50 % ou 90 = pourcentage",
      c("0,5") === 0.5 && c(0.75) === 0.75 && c("50 %") === 0.5 && c(90) === 0.9);
    t("colonne de hauteur : vide, texte, 0, ≥ 1 (100 %) → rien (½ par défaut)",
      c("") === null && c("abc") === null && c(0) === null && c("100%") === null && c(1) === null &&
      c("-150 %") === null &&
      S.combleDe({}, "h") === null && S.combleDe({ h: 0.5 }, null) === null);
    t("colonne de hauteur : sol abaissé « -0,5 », « -50 % », « −0,25 », -1 (aller-retour GeoJSON → SIG)",
      c("-0,5") === -0.5 && c("-50 %") === -0.5 && c("−0,25") === -0.25 && c(-1) === -1 && c(-0.5) === -0.5);
    const poly = (type, h) => ({ props: { type: type, h: h, niv: "-1" },
      coords: [{ lat: 1, lng: 1 }, { lat: 1, lng: 2 }, { lat: 2, lng: 2 }, { lat: 2, lng: 1 }] });
    const normalise = { points: [], lignes: [], polygones: [poly("ms", "0,25"), poly("truc", "0,5"), poly("", "x"),
      poly("mc", "0,9")] };
    const map = S.proposerMapping(["ms", "truc", "mc"], "zones");
    const r = S.ingest(normalise, {}, { cleType: "type", mapZones: map, cleComble: "h" });
    const ty = r.zones.map(z => z.type);
    t("défaut d'un polygone non reconnu (valeur inconnue ou vide) = masse-sol, jamais Comblé",
      J(ty) === J(["masse-sol", "masse-sol", "masse-sol", "remblais"]));
    t("part comblée lue sur les masses au sol (¼, ½), illisible = absente, jamais posée sur un Comblé",
      r.zones[0].comble === 0.25 && r.zones[1].comble === 0.5 && !("comble" in r.zones[2]) && !("comble" in r.zones[3]));
    t("compte du défaut : 2 polygones sans type reconnu (stats.zonesDefaut)", r.stats.zonesDefaut === 2);
    // Colonne « nature » (export GeoJSON de MyKTAMap) : non-exploitee, sans casse ni accents ; autre = remblai.
    t("SIG : nature « non-exploitee », « Non exploitée », « NON_EXPLOITEE » reconnues ; autre ou absente = remblai",
      S.natureDe({ nature: "non-exploitee" }) && S.natureDe({ Nature: "Non exploitée" }) &&
      S.natureDe({ NATURE: "NON_EXPLOITEE" }) && !S.natureDe({ nature: "remblai" }) && !S.natureDe({}));
    const polyN = (h, nature) => ({ props: { type: "ms", h: h, nature: nature },
      coords: [{ lat: 1, lng: 1 }, { lat: 1, lng: 2 }, { lat: 2, lng: 2 }, { lat: 2, lng: 1 }] });
    const polysN = [polyN("0,5", "non-exploitee"), polyN("-0,5", "non-exploitee"), polyN("0,5", "remblai")];
    const rNat = S.ingest({ points: [], lignes: [], polygones: polysN }, {},
      { cleType: "type", mapZones: map, cleComble: "h" });
    t("SIG : nature posée sur la masse positive, jamais sur un creux ni sur un remblai (aller-retour GeoJSON → SIG)",
      rNat.zones[0].nature === "non-exploitee" && !("nature" in rNat.zones[1]) && !("nature" in rNat.zones[2]));
    t("écran de correspondance : même compte (compterPolygonesDefaut)", S.compterPolygonesDefaut(normalise, "type") === 2 &&
      S.compterPolygonesDefaut(normalise, null) === 4);
    const rN = S.ingest(normalise, {}, { cleType: "type", mapZones: map, cleNiveau: "niv", couleurParNiveau: true });
    t("couleur par niveau : la masse au sol garde SA clé (sa part se lit par masse-sol), le Comblé prend un type de niveau",
      rN.zones[0].type === "masse-sol" && /^cust-/.test(rN.zones[3].type));
  }

  // ── 5 bis. Rampes : règle partagée (masseSol.js), fiche (poser / retirer), type changé, KMZ, GeoJSON, SIG ──
  {
    const w = contexte();
    let zones = [{ uid: "zn_r", type: "masse-sol", level: 0, comble: 0.5,
      points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 60 }, { x: 0, y: 60 }] }];
    const notes = [];
    w.getZones = () => zones; w.setZones = (l) => { zones = l; };
    w.getRoads = () => []; w.setRoads = () => {};
    w.getStructures = () => []; w.setStructures = () => {};
    w.HistoryManager = { captureState: () => ({}), record: (lbl) => notes.push(lbl) };
    w.KtaUid = { touch: (o) => { o.updatedAt = (o.updatedAt || 0) + 1; }, getTombstones: () => [],
      getTracesCopie: () => [] };
    charger(w, ["js/styleResolver.js", "js/poiJonction.js", "js/masseSol.js", "js/convertirObjet.js"]);
    const M = w.KtaMasseSol, C = w.KtaConvertir;
    // Rampes ouest (bord 3) et est (bord 1), échelle 10 px / m : 10 × 6 m, hauteur 1,2 m.
    t("règle : bords bas valides seulement (entiers, dans le contour, une fois)",
      J(M.rampesValides({ points: zones[0].points, rampes: [{ bord: 3 }, { bord: 1 }, { bord: 1 }, { bord: 9 },
        { bord: "2" }, null] })) === "[1,3]");
    const m = M.masse({ points: zones[0].points, rampes: [{ bord: 3 }, { bord: 1 }] }, 10, 1.2, () => false);
    const sol = (x) => +M.sol(m, x, 3).toFixed(3);
    t("règle : minimum des profils (0 aux bords bas, 0,6 au milieu), plafonné au cran", sol(0) === 0 && sol(10) === 0 &&
      sol(5) === 0.6 && sol(2.5) === 0.3 && M.atteinte(m) > 0.59 && M.atteinte(m) <= 0.6);
    const m1 = M.masse({ points: zones[0].points, rampes: [{ bord: 3 }] }, 10, -1.2, () => false);
    t("règle : une rampe seule monte (descend en négatif) de 0 au cran à l'extrémité opposée",
      M.sol(m1, 0, 3) === 0 && +M.sol(m1, 10, 3).toFixed(3) === -1.2 && +M.sol(m1, 5, 3).toFixed(3) === -0.6);
    const mt = M.masse({ points: zones[0].points }, 10, 1.2, () => false);
    t("règle : sans rampe, pleine hauteur partout (plus de talus automatique), atteinte = cran",
      M.sol(mt, 0.1, 3) === 1.2 && M.sol(mt, 5, 3) === 1.2 && M.atteinte(mt) === 1.2);
    const mf = M.masse({ points: zones[0].points, rampes: [{ bord: 3, fin: { x: 30, y: 30 } }] }, 10, 1.2);
    t("règle : rampe avec fin à 3 m → pente jusqu'à la fin (0,6 à 1,5 m), plat au cran au-delà",
      +M.sol(mf, 1.5, 3).toFixed(3) === 0.6 && +M.sol(mf, 3, 3).toFixed(3) === 1.2 && M.sol(mf, 8, 3) === 1.2);
    const mf2 = M.masse({ points: zones[0].points, rampes: [{ bord: 3, fin: { x: 20, y: 30 } }, { bord: 1, fin: { x: 80, y: 30 } }] },
      10, 1.2);
    t("règle : deux rampes à fin (2 m chacune) → plateau au cran entre les deux, minimum des profils",
      +M.sol(mf2, 1, 3).toFixed(3) === 0.6 && M.sol(mf2, 5, 3) === 1.2 && +M.sol(mf2, 9, 3).toFixed(3) === 0.6);
    t("chevrons : rampe à fin = chevrons sur la longueur de pente + un trait de fin",
      M.chevrons({ points: zones[0].points, rampes: [{ bord: 3, fin: { x: 30, y: 30 } }] }, 10).some(function (p) {
        return p.length >= 2 && p.every(function (q) { return Math.abs(q.x - 30) < 1e-6; });
      }));
    {
      // Eau profonde, pente sans fin sur le bord ouest : chevrons sur la berge du cran (6,92 m), pas toute la zone.
      const pz = zones[0].points, xMax = (l) => Math.max.apply(null, l.map(p => Math.max.apply(null, p.map(q => q.x))));
      w.ktaProfondeurEau = (z) => z.profondeurEau || null;
      const ce = M.chevrons({ type: "eau", profondeurEau: "profonde", points: pz, rampes: [{ bord: 3 }] }, 10);
      const cm = M.chevrons({ type: "masse-sol", points: pz, rampes: [{ bord: 3 }] }, 10);
      t("chevrons d'une eau : pente sans fin sur la berge de son cran (6,92 m), une masse au sol sur toute la zone",
        Math.abs(M.bergeEau(1.5) - 6.9245) < 1e-3 && ce.length > 0 && xMax(ce) <= 69.3 && xMax(cm) > 75,
        { eau: xMax(ce), masse: xMax(cm) });
      // Découpe exacte (decouper) : aires des morceaux, m².
      const R = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
      const S = (r) => r.reduce((s, p, i) => {
        const q = r[(i + 1) % r.length];
        return s + p[0] * q[1] - q[0] * p[1];
      }, 0) / 2;
      const D = (a, b) => {
        const d = M.decouper(a, b);
        return [d.dedans, d.dehors].map(l => l.map(r => +S(r).toFixed(1)).sort((x, y) => x - y));
      };
      const L = [[0, 0], [6, 0], [6, 2], [2, 2], [2, 6], [0, 6]];
      const P2 = R(0, 0, 10, 4), D2 = (b) => D(P2, b);
      t("decouper : à cheval, traversée, disjointes, dans un sens comme dans l'autre",
        J(D2(R(6, -1, 12, 5))) === J([[16], [24]]) && J(D2(R(4, -1, 6, 5))) === J([[8], [16, 16]]) &&
        J(D2(R(20, 0, 22, 4))) === J([[], [40]]) && J(D2(R(6, -1, 12, 5).reverse())) === J([[16], [24]]) &&
        J(D(P2.slice().reverse(), R(6, -1, 12, 5))) === J([[16], [24]]), D2(R(4, -1, 6, 5)));
      t("decouper : deux contours concaves (L et C), plusieurs morceaux",
        J(D(L, [[1, 1], [8, 1], [8, 8], [1, 8], [1, 5], [5, 5], [5, 3], [1, 3]])) === J([[1, 6], [13]]));
      t("decouper : même contour, bord commun, accolées, sommets à 0,5 mm du bord — aucun morceau fantôme",
        J(D2(P2)) === J([[40], []]) && J(D2(R(-3, 0, 4, 4))) === J([[16], [24]]) &&
        J(D2(R(10, 0, 14, 4))) === J([[], [40]]) &&
        J(D2(R(-0.0005, 0.0004, 10.0005, 4.0004))) === J([[40], []]), [D2(P2), D2(R(-3, 0, 4, 4))]);
      const trou = M.decouper(P2, R(4, 1, 6, 3)), h = trou.dehors[0] || [];
      t("decouper : B tout entier dans A → un trou, relié par un aller-retour marqué (ponts)",
        J(D2(R(4, 1, 6, 3))) === J([[4], [36]]) && (h.ponts || []).filter(Boolean).length === 2 &&
        !trou.dedans[0].ponts && J(M.ponts(h)) === J(h.ponts), h.ponts);
      t("berge de l'eau : la vue 3D lit la table de masseSol.js (BERGE_EAU), aucune copie",
        /const BERGE = window\.KtaMasseSol\.BERGE_EAU;/.test(lire("js/vue3dEau.js")) &&
        !/flaque: 0\.15/.test(lire("js/vue3dEau.js")));
    }
    t("chevrons : un jeu par rampe, pointés vers le haut, dans le contour",
      M.chevrons({ points: zones[0].points, rampes: [{ bord: 3 }] }, 10).length > 0 &&
      M.chevrons({ points: zones[0].points, rampes: [{ bord: 3 }, { bord: 1 }] }, 10).length ===
        2 * M.chevrons({ points: zones[0].points, rampes: [{ bord: 3 }] }, 10).length);
    t("fiche : poser l'ouest puis l'est (deux entrées ⏪, horodaté), le même bord refusé",
      C.ajouterRampe(zones[0], 3) && C.ajouterRampe(zones[0], 1) && !C.ajouterRampe(zones[0], 1) &&
      J(zones[0].rampes) === J([{ bord: 1 }, { bord: 3 }]) && notes.length === 2 && zones[0].updatedAt === 2);
    t("fiche : bord hors du contour ou zone sans pentes (ni masse au sol ni eau) refusés",
      !C.ajouterRampe(zones[0], 7) && !C.ajouterRampe({ type: "remblais", points: zones[0].points }, 0));
    t("pentes : la masse au sol et l'eau seules en portent (KtaMasseSol.pentesPermises, TYPES_PENTES)",
      J(M.TYPES_PENTES) === J(["masse-sol", "eau"]) && M.pentesPermises({ type: "eau" }) &&
      M.pentesPermises({ type: "masse-sol" }) && !M.pentesPermises({ type: "remblais" }) && !M.pentesPermises(null));
    t("fiche : retirer l'est, puis l'ouest → champ retiré (pleine hauteur)",
      C.retirerRampe(zones[0], 1) && J(zones[0].rampes) === J([{ bord: 3 }]) && C.retirerRampe(zones[0], 3) &&
      !("rampes" in zones[0]) && !C.retirerRampe(zones[0], 3));
    C.ajouterRampe(zones[0], 3);
    t("fiche : fin posée à la pose, déplacée, retirée (une entrée ⏪ chacune), les autres fins gardées",
      C.ajouterRampe(zones[0], 1, { x: 70, y: 30 }) && J(zones[0].rampes[0]) === J({ bord: 1, fin: { x: 70, y: 30 } }) &&
      C.changerFinRampe(zones[0], 1, { x: 60, y: 30 }) && zones[0].rampes[0].fin.x === 60 &&
      C.ajouterRampe(zones[0], 0) && zones[0].rampes.filter(function (r) { return r.bord === 1; })[0].fin &&
      C.changerFinRampe(zones[0], 1, null) &&
      !zones[0].rampes.some(function (r) { return r.fin; }) && !C.changerFinRampe(zones[0], 2, { x: 1, y: 1 }));
    C.retirerRampe(zones[0], 0);
    C.retirerRampe(zones[0], 1);
    {
      const sq = () => ({ type: "masse-sol", points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 6 }, { x: 0, y: 6 }],
        rampes: [{ bord: 1 }, { bord: 3, fin: { x: 3, y: 3 } }] });
      const a = sq(), b = sq(), c = sq(), d = sq(), e = sq(), f = sq();
      t("suivre les bords : insertion à 1 → bords ≥ 1 avancent (1 → 2, 3 → 4), fin gardée",
        M.suivreBords(a, "insere", 1, 4) && J(a.rampes) === J([{ bord: 2 }, { bord: 4, fin: { x: 3, y: 3 } }]));
      t("suivre les bords : insertion au bout (côté de fermeture) → rien ne bouge, le côté coupé garde sa rampe",
        !M.suivreBords(b, "insere", 4, 4) && J(b.rampes) === J(sq().rampes));
      t("suivre les bords : sommet 0 retiré → côtés 3 et 0 disparus (rampe 3 retirée), 1 → 0",
        M.suivreBords(c, "retire", 0, 4) && J(c.rampes) === J([{ bord: 0 }]));
      t("suivre les bords : sommet 2 retiré → côtés 1 et 2 disparus (rampe 1 retirée), 3 → 2",
        M.suivreBords(d, "retire", 2, 4) && J(d.rampes) === J([{ bord: 2, fin: { x: 3, y: 3 } }]));
      t("suivre les bords : doublon 2 retiré → côté nul 1 disparu, 3 → 2 (même segment)",
        M.suivreBords(e, "doublon", 2, 4) && J(e.rampes) === J([{ bord: 2, fin: { x: 3, y: 3 } }]));
      M.suivreBords(f, "retire", 0, 4);
      // Dédoublonnage du Tableur (tableEditor.js > _dedupliquerFichier, privée : lue dans la source).
      const src = lire("js/tableEditor.js"), d0 = src.indexOf("  function _dedupliquerFichier(obj) {");
      const d1 = src.indexOf("\n  }", d0);
      vm.runInContext(src.slice(d0, d1 + 4) + "; window.__dedup = _dedupliquerFichier;", w);
      const fic = { zones: [{ type: "masse-sol", points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 6 },
        { x: 10, y: 6 }, { x: 0, y: 6 }], rampes: [{ bord: 2 }, { bord: 5, fin: { x: 3, y: 3 } }] }] };
      const bil = w.__dedup(fic), zf = fic.zones[0], seg = (r) => [zf.points[r.bord], zf.points[(r.bord + 1) % 4]];
      t("Tableur, dédoublonnage : 2 sommets doublons retirés, chaque rampe reste sur son segment (2 → 1 ; 5 → 3, fin)",
        d0 > 0 && bil.sommets === 2 && zf.points.length === 4 &&
        J(zf.rampes) === J([{ bord: 1 }, { bord: 3, fin: { x: 3, y: 3 } }]) &&
        J(seg(zf.rampes[0])) === J([{ x: 10, y: 0 }, { x: 10, y: 6 }]) &&
        J(seg(zf.rampes[1])) === J([{ x: 0, y: 6 }, { x: 0, y: 0 }]));
      t("suivre les bords : plus aucune rampe → champ retiré",
        M.suivreBords(f, "retire", 1, 3) && !("rampes" in f) && !M.suivreBords({ type: "eau", points: [] }, "insere", 0, 3));
    }
    t("changement de type : passer en Comblé retire les rampes",
      C.convertir("zones", zones[0], "zones", "remblais") === true &&
      zones.some(z => z.uid === "zn_r" && z.type === "remblais" && !("rampes" in z)));
    // Eau : même saisie (poser, fin, retirer), gardée en passant de l'eau à la masse au sol et retour.
    zones.push({ uid: "zn_w", type: "eau", level: 0, profondeurEau: "genoux",
      points: [{ x: 0, y: 100 }, { x: 100, y: 100 }, { x: 100, y: 160 }, { x: 0, y: 160 }] });
    const zw = () => zones.filter(z => z.uid === "zn_w")[0];
    t("eau : poser une pente (bord 3), sa fin, puis une 2e (bord 1) ; le même bord refusé",
      C.ajouterRampe(zw(), 3) && C.changerFinRampe(zw(), 3, { x: 40, y: 130 }) && C.ajouterRampe(zw(), 1) &&
      !C.ajouterRampe(zw(), 1) && J(zw().rampes) === J([{ bord: 1 }, { bord: 3, fin: { x: 40, y: 130 } }]));
    t("eau : retirer la pente du bord 1, la fin de l'autre gardée",
      C.retirerRampe(zw(), 1) && J(zw().rampes) === J([{ bord: 3, fin: { x: 40, y: 130 } }]));
    t("eau → masse au sol → eau : les pentes suivent la zone ; eau → Comblé : retirées",
      C.convertir("zones", zw(), "zones", "masse-sol") === true &&
      J(zw().rampes) === J([{ bord: 3, fin: { x: 40, y: 130 } }]) &&
      C.convertir("zones", zw(), "zones", "eau") === true && zw().type === "eau" &&
      J(zw().rampes) === J([{ bord: 3, fin: { x: 40, y: 130 } }]) &&
      C.convertir("zones", zw(), "zones", "remblais") === true && !("rampes" in zw()));
  }
  {
    const w = contexte();
    charger(w, ["js/poiJonction.js", "js/styleResolver.js", "js/masseSol.js", "js/kmzExport.js",
      "js/geojsonExport.js"]);
    const KE = w.KmzExport, GJ = w.GeojsonExport;
    const tr = KE.buildTransformCalib({
      pointA: { x: 300, y: 2700, lat: 46.5, lng: 3.0 },
      pointB: { x: 3600, y: 400, lat: 46.50845, lng: 3.02631 },
      pointC: { x: 3500, y: 2800, lat: 46.49840, lng: 3.02560 }
    });
    w.APP_CONFIG.imageHeight = 3000;
    const data = { editorPoints: [], roads: [], structures: [], zones: [
      { type: "masse-sol", comble: 0.5, rampes: [{ bord: 3 }, { bord: 1 }], points: carre(1000, 1000, 50),
        description: "MasseRampes" },
      { type: "masse-sol", comble: 0.5, rampes: [{ bord: 0, fin: { x: 1000, y: 1020 } }], points: carre(2000, 1000, 50),
        description: "MasseFin" },
      { type: "masse-sol", points: carre(1500, 1000, 50), description: "MasseSansRampe" },
      { type: "eau", profondeurEau: "profonde", rampes: [{ bord: 2 }], points: carre(2500, 1000, 50),
        description: "EauPente" }
    ] };
    const inc = { points: false, roads: false, zones: true, structures: false, jonctions: false, itineraire: false };
    const kml = KE.genererKml({ transform: tr, planName: "Test", include: inc, levels: null, data: data });
    const pm = kml.split("<Placemark>").slice(1), pmDe = (txt) => pm.find(p => p.indexOf(txt) >= 0) || "";
    t("KMZ : mkm:rampes « 1,3 » sur la zone à rampes, absent sur l'autre",
      pmDe("MasseRampes").indexOf('mkm:rampes"><value>1,3<') >= 0 && pmDe("MasseSansRampe").indexOf("mkm:rampes") < 0);
    const ki = lire("js/kmzImport.js");
    t("KMZ relu : mkm:rampes reposé sur la masse au sol, revalidé sur le contour",
      /name === "mkm:rampes"/.test(ki) && /_zn\.rampes = _mkmData\.rampes\.map/.test(ki) &&
      /window\.KtaMasseSol\.rampesValides\(_zn\)/.test(ki));
    const vf = (pmDe("MasseFin").match(/mkm:rampes"><value>([^<]*)</) || [])[1] || "";
    const mm = vf.match(/^0:(-?[\d.]+);(-?[\d.]+)$/), back = mm ? w.KmzExport.gpsToPlan(tr, Number(mm[2]), Number(mm[1])) : null;
    t("KMZ : fin écrite en WGS84 (« 0:lng;lat ») et relue au même point du plan (< 1 cm)",
      !!back && Math.abs(back.x - 1000) < 0.01 && Math.abs(back.y - 1020) < 0.01, vf);
    t("KMZ relu : « b:lng;lat » reprojeté (gpsToPixel), « b » seul gardé (rétrocompatible)",
      /finLL/.test(ki) && /gpsToPixel\(transform, r\.finLL\.lat, r\.finLL\.lng\)/.test(ki));
    const fc = GJ.generer({ transform: tr, epsg: 4326, planName: "Test", include: inc, levels: null, data: data });
    const g = fc.features.filter(x => x.properties.type === "masse-sol");
    t("GeoJSON : propriété rampes [1, 3] sur la zone à rampes, absente sur l'autre",
      g.some(x => J(x.properties.rampes) === "[1,3]") && g.some(x => !("rampes" in x.properties)));
    t("KMZ : mkm:rampes « 2 » sur l'eau à pente", pmDe("EauPente").indexOf('mkm:rampes"><value>2<') >= 0);
    t("KMZ relu : les pentes d'une eau reposées comme celles d'une masse au sol",
      /pentesPermises\(\{ type: zoneType \}\) && _mkmData\.rampes/.test(ki));
    t("GeoJSON : propriété rampes [2] sur l'eau à pente",
      fc.features.some(x => x.properties.type === "eau" && J(x.properties.rampes) === "[2]"));
    const gf = g.filter(x => Array.isArray(x.properties.rampes) && typeof x.properties.rampes[0] === "object")[0];
    const gb = gf ? w.KmzExport.gpsToPlan(tr, gf.properties.rampes[0].fin[1], gf.properties.rampes[0].fin[0]) : null;
    t("GeoJSON : rampe à fin = { bord, fin: [lng, lat] }, au même point du plan (< 1 cm)",
      !!gb && gf.properties.rampes[0].bord === 0 && Math.abs(gb.x - 1000) < 0.01 && Math.abs(gb.y - 1020) < 0.01, gf);
  }
  {
    const w = contexte();
    w.KmzExport = { gpsToPlan: (t2, lat, lng) => ({ x: lng * 1000, y: lat * 1000 }) };
    charger(w, ["js/sigImport.js"]);
    const S = w.SigImport;
    t("SIG : colonne rampes relue (liste ou « 1,3 »), bords hors contour et doublons écartés",
      J(S.rampesDe({ rampes: [3, 1, 1, 9] }, 4)) === J([{ bord: 1 }, { bord: 3 }]) &&
      J(S.rampesDe({ Rampes: "1,3" }, 4)) === J([{ bord: 1 }, { bord: 3 }]) && S.rampesDe({ rampes: "x" }, 4) === null &&
      S.rampesDe({}, 4) === null);
    const poly = { props: { type: "ms", rampes: [0] },
      coords: [{ lat: 1, lng: 1 }, { lat: 1, lng: 2 }, { lat: 2, lng: 2 }, { lat: 2, lng: 1 }] };
    const r = S.ingest({ points: [], lignes: [], polygones: [poly] }, {},
      { cleType: "type", mapZones: S.proposerMapping(["ms"], "zones") });
    t("SIG : aller-retour GeoJSON → masse au sol avec sa rampe", r.zones[0].type === "masse-sol" &&
      J(r.zones[0].rampes) === J([{ bord: 0 }]));
    const pe = { props: { type: "eau", rampes: [2] },
      coords: [{ lat: 1, lng: 1 }, { lat: 1, lng: 2 }, { lat: 2, lng: 2 }, { lat: 2, lng: 1 }] };
    const re = S.ingest({ points: [], lignes: [], polygones: [pe] }, {},
      { cleType: "type", mapZones: S.proposerMapping(["eau"], "zones") });
    t("SIG : aller-retour GeoJSON → eau avec sa pente", re.zones[0].type === "eau" &&
      J(re.zones[0].rampes) === J([{ bord: 2 }]), re.zones[0]);
    const g2p = (lat, lng) => ({ x: lng * 100, y: lat * 100 });
    t("SIG : { bord, fin: [lng, lat] } relu et reprojeté", J(S.rampesDe({ rampes: [{ bord: 2, fin: [1.5, 2.5] }, 0] }, 4, g2p)) ===
      J([{ bord: 0 }, { bord: 2, fin: { x: 150, y: 250 } }]));
  }

  // ── 5 ter. Sol abaissé qui débouche : getter unique (masseSol.js > debouche), case, raccord, échanges ──
  {
    const w = contexte({ multiLevel: true, availableLevels: [-1, 0, 2], scale: 10 });
    const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 60 }, { x: 0, y: 60 }];
    let zones = [{ uid: "zn_d", type: "masse-sol", level: 0, comble: -0.5, points: pts }];
    let roads = [{ uid: "rd_0", type: "principal", level: 0, points: [{ x: -200, y: 30 }, { x: 10, y: 30 }] },
      { uid: "rd_m1", type: "principal", level: -1, points: [{ x: 90, y: -200 }, { x: 90, y: 200 }] }];
    const notes = [];
    w.getZones = () => zones; w.setZones = (l) => { zones = l; };
    w.getRoads = () => roads; w.setRoads = (l) => { roads = l; };
    w.getStructures = () => []; w.setStructures = () => {};
    w.HistoryManager = { captureState: () => ({}), record: (lbl) => notes.push(lbl) };
    w.KtaUid = { touch: (o) => { o.updatedAt = (o.updatedAt || 0) + 1; }, ensure: (o) => { o.uid = o.uid || "rd_neuf"; },
      getTombstones: () => [], getTracesCopie: () => [] };
    // Dénivelé fictif : 5 m par niveau franchi (galerieEmprise.js > denivele dans l'app).
    w.KtaGalerie = { denivele: (a, b) => (b - a) * 5 };
    w.getNiveauVertical = () => ({ hauteurM: 2 });
    charger(w, ["js/styleResolver.js", "js/poiJonction.js", "js/masseSol.js", "js/convertirObjet.js",
      "js/kmzExport.js", "js/geojsonExport.js"]);
    const M = w.KtaMasseSol, C = w.KtaConvertir, z = () => zones[0];
    t("débouché : rien sans le champ (aucun plan existant ne change), getter exposé (ktaDeboucheZone)",
      M.debouche(z()) === null && w.ktaDeboucheZone === M.debouche && w.ktaStyleOptsZone(z()).debouche === false);
    t("fiche : case cochée → `debouche: true`, horodaté, une entrée ⏪ ; recochée : rien à annuler",
      C.changerDebouche(z(), true) && z().debouche === true && z().updatedAt === 1 && notes.length === 1 &&
      !C.changerDebouche(z(), true));
    const d = M.debouche(z());
    t("débouché : niveau du dessous = le plus grand niveau du plan sous le sien, profondeur = dénivelé",
      d && d.niveau === 0 && d.dessous === -1 && d.profondeur === 5 && M.niveauDessous(2) === 0 &&
      M.niveauDessous(-1) === null, d);
    t("débouché : la masse de la carte (fiche, itinéraire) descend au sol du dessous (−5 m, plus −½ × 2 m)",
      M.masseCarte(z()).m.H === -5 && w.ktaStyleOptsZone(z()).debouche === true);
    t("débouché : sans effet sur plusieurs niveaux, sans niveau dessous, en part positive, hors multi-niveau",
      M.debouche(Object.assign({}, z(), { niveaux: [0, 2] })) === null &&
      M.debouche(Object.assign({}, z(), { level: -1 })) === null &&
      M.debouche(Object.assign({}, z(), { comble: 0.5 })) === null &&
      (function () { w.APP_CONFIG.multiLevel = false; const r = M.debouche(z()); w.APP_CONFIG.multiLevel = true; return r; })() === null);
    const jonction = (a, b, de, vers) => ({ type: "jonction", fromLevel: de, toLevel: vers, points: [a, b] });
    t("raccord : tracé jonction entre les deux niveaux qui touche le contour (sommet dedans ou segment qui coupe)",
      M.estRaccord(jonction({ x: -20, y: 30 }, { x: 50, y: 30 }, 0, -1), z(), d) &&
      M.estRaccord(jonction({ x: -20, y: 30 }, { x: 150, y: 30 }, -1, 0), z(), d) &&
      !M.estRaccord(jonction({ x: -20, y: 90 }, { x: 150, y: 90 }, 0, -1), z(), d) &&
      !M.estRaccord(jonction({ x: -20, y: 30 }, { x: 50, y: 30 }, 0, 2), z(), d) &&
      !M.estRaccord({ type: "principal", level: 0, points: [{ x: -20, y: 30 }, { x: 50, y: 30 }] }, z(), d) &&
      M.raccordDebouche(z()) === null);
    const p = M.proposerRaccord(z());
    t("raccord proposé (jamais écrit) : de la galerie du niveau au centre, puis à la galerie du dessous",
      p && p.fromLevel === 0 && p.toLevel === -1 && p.manque.length === 0 && p.points.length === 3 &&
      p.points[0].x === 10 && p.points[1].x === 50 && p.points[2].x === 90 && roads.length === 2, p);
    C.ajouterRampe(z(), 3);
    const pr = M.proposerRaccord(z());
    t("raccord proposé avec une pente : par le haut (milieu du bord bas) puis le bout de la descente",
      pr.points.length === 3 && pr.points[0].x === 0 && pr.points[0].y === 30 && pr.points[1].x === 100 &&
      pr.points[2].x === 90, pr.points);
    const cree = C.creerRaccordDebouche(p.points, p.fromLevel, p.toLevel);
    t("raccord validé : tracé jonction créé (uid, date, ⏪), premier point au niveau de départ, reconnu ensuite",
      cree && roads.length === 3 && cree.type === "jonction" && cree.fromLevel === 0 && cree.toLevel === -1 &&
      !!cree.uid && cree.updatedAt === 1 && M.raccordDebouche(z()) === cree &&
      M.deboucheDuTrace(cree).zone === z() && M.deboucheDuTrace(roads[0]) === null);
    roads = roads.slice(0, 1);
    const ps = M.proposerRaccord(z());
    t("raccord proposé : un niveau sans galerie à portée est dit (manque), rien à créer", J(ps.manque) === "[-1]", ps);
    const mq = M.marquesDebouche(z(), 10);
    t("marques : flèche ↓ (hampe et pointe) dans le contour, ancre de l'étiquette à sa droite",
      mq && mq.fleche.length === 2 && mq.fleche[0][1].y > mq.fleche[0][0].y && mq.ancre.x > mq.fleche[0][0].x &&
      M.marquesDebouche(Object.assign({}, z(), { debouche: undefined }), 10) === null);
    t("fiche : une part positive retire le champ ; décochée : champ retiré (jamais false)",
      C.changerComble(z(), 0.5) && z().debouche === undefined && C.changerComble(z(), -0.5) &&
      !C.changerDebouche(Object.assign(z(), { comble: 0.5 }), true) && (z().comble = -0.5, true) &&
      C.changerDebouche(z(), true) && C.changerDebouche(z(), false) && !("debouche" in z()));
    const sR = w.ktaResolveStyle;
    // Part choisie dans la fiche sans « Appliquer », puis case cochée : part et débouché en une entrée ⏪.
    {
      const avant = notes.length;
      z().comble = 0.5; delete z().debouche;
      t("fiche : case cochée avec une part négative non appliquée → part et `debouche` écrits, une entrée ⏪",
        C.changerDebouche(z(), true, -0.75) && z().comble === -0.75 && z().debouche === true &&
        notes.length === avant + 1);
      t("fiche : part positive, nulle ou sous −1 passée avec la case → refus, rien d'écrit",
        (z().comble = 0.5, delete z().debouche, true) && !C.changerDebouche(z(), true, 0.5) &&
        !C.changerDebouche(z(), true, 0) && !C.changerDebouche(z(), true, -3) && z().comble === 0.5 &&
        !("debouche" in z()) && notes.length === avant + 1);
      z().comble = -0.5;
    }
    // Y a-t-il un dessous ici ? (releveDessous : la règle de la fiche, de Vérifier le plan et de la vue 3D)
    {
      z().debouche = true;
      const dessous = [{ type: "principal", level: -1, points: [{ x: 90, y: -200 }, { x: 90, y: 200 }] }];
      const loin = [{ type: "principal", level: -1, points: [{ x: 900, y: -200 }, { x: 900, y: 200 }] }];
      const jonction = [{ type: "jonction", fromLevel: 0, toLevel: -1, points: [{ x: -50, y: 30 }, { x: 50, y: 30 }] }];
      const autreNiveau = [{ type: "principal", level: 2, points: [{ x: 50, y: -50 }, { x: 50, y: 90 }] }];
      t("dessous relevé : un tracé du niveau du dessous qui coupe le contour suffit",
        M.releveDessous(z(), { traces: dessous, zones: [] }) === true &&
        (roads = roads.concat(dessous), M.releveDessous(z()) === true) &&
        (roads = roads.filter(function (r) { return r !== dessous[0]; }), M.releveDessous(z()) === false));
      t("dessous relevé : faux sans rien sous le contour ; un tracé jonction ou un autre niveau ne comptent pas",
        M.releveDessous(z(), { traces: loin, zones: [], structures: [] }) === false &&
        M.releveDessous(z(), { traces: jonction.concat(autreNiveau), zones: [] }) === false);
      t("dessous relevé : une zone du niveau du dessous qui recoupe (ou contient) le contour suffit",
        M.releveDessous(z(), { traces: [], zones: [{ type: "eau", level: -1,
          points: [{ x: 80, y: 20 }, { x: 300, y: 20 }, { x: 300, y: 40 }, { x: 80, y: 40 }] }] }) === true &&
        M.releveDessous(z(), { traces: [], zones: [{ type: "eau", level: -1,
          points: [{ x: -500, y: -500 }, { x: 500, y: -500 }, { x: 500, y: 500 }, { x: -500, y: 500 }] }] }) === true &&
        M.releveDessous(z(), { traces: [], zones: [{ type: "eau", level: 0,
          points: [{ x: 80, y: 20 }, { x: 300, y: 20 }, { x: 300, y: 40 }, { x: 80, y: 40 }] }, z()] }) === false);
      t("dessous relevé : une structure du niveau du dessous sous le contour suffit (pilier, mur en ligne)",
        M.releveDessous(z(), { traces: [], zones: [], structures: [{ type: "pilier-1", level: -1,
          points: [{ x: 40, y: 20 }, { x: 60, y: 20 }, { x: 60, y: 40 }, { x: 40, y: 40 }] }] }) === true &&
        M.releveDessous(z(), { traces: [], zones: [], structures: [{ type: "mur-ligne", level: -1,
          points: [{ x: -50, y: 30 }, { x: 50, y: 30 }] }] }) === true &&
        M.releveDessous(z(), { traces: [], zones: [], structures: [{ type: "pilier-1", level: 0,
          points: [{ x: 40, y: 20 }, { x: 60, y: 20 }, { x: 60, y: 40 }, { x: 40, y: 40 }] }] }) === false);
      t("dessous relevé : sans objet (null) quand la zone ne débouche pas",
        M.releveDessous(Object.assign({}, z(), { debouche: undefined })) === null &&
        M.releveDessous(Object.assign({}, z(), { level: -1 })) === null);
      delete z().debouche;
    }
    t("canon : aplat du débouché plus dense que celui d'un sol abaissé (exports, KMZ), clés internes retirées",
      sR("zones", "masse-sol", { flat: true, comble: -0.5, debouche: true }).fillOpacity === 0.32 &&
      sR("zones", "masse-sol", { flat: true, comble: -0.5 }).fillOpacity === 0.2 &&
      !("_flatFillOpacityDb" in sR("zones", "masse-sol", { debouche: true })));
    // Échanges : KMZ, GeoJSON, SIG.
    const KE = w.KmzExport, GJ = w.GeojsonExport;
    const tr = KE.buildTransformCalib({
      pointA: { x: 300, y: 2700, lat: 46.5, lng: 3.0 },
      pointB: { x: 3600, y: 400, lat: 46.50845, lng: 3.02631 },
      pointC: { x: 3500, y: 2800, lat: 46.49840, lng: 3.02560 }
    });
    w.APP_CONFIG.imageHeight = 3000;
    const data = { editorPoints: [], roads: [], structures: [], zones: [
      { type: "masse-sol", level: 0, comble: -0.5, debouche: true, points: carre(1000, 1000, 50), description: "Debouche" },
      { type: "masse-sol", level: 0, comble: -0.5, points: carre(1500, 1000, 50), description: "CreuxSimple" },
      { type: "masse-sol", level: 0, comble: 0.5, debouche: true, points: carre(2000, 1000, 50), description: "PositifIgnore" }
    ] };
    const inc = { points: false, roads: false, zones: true, structures: false, jonctions: false, itineraire: false };
    const kml = KE.genererKml({ transform: tr, planName: "Test", include: inc, levels: null, data: data });
    const pm = kml.split("<Placemark>").slice(1), pmDe = (txt) => pm.find(q => q.indexOf(txt) >= 0) || "";
    t("KMZ : mkm:debouche sur le sol abaissé coché, absent sans la case et sur une part positive",
      pmDe("Debouche").indexOf('mkm:debouche"><value>1<') >= 0 && pmDe("CreuxSimple").indexOf("mkm:debouche") < 0 &&
      pmDe("PositifIgnore").indexOf("mkm:debouche") < 0);
    const ki = lire("js/kmzImport.js");
    t("KMZ relu : mkm:debouche reposé sur une masse au sol de part négative seulement",
      /name === "mkm:debouche"/.test(ki) &&
      /zoneType === "masse-sol" && _mkmData\.debouche && _mkmData\.comble < 0\) _zn\.debouche = true/.test(ki));
    const fc = GJ.generer({ transform: tr, epsg: 4326, planName: "Test", include: inc, levels: null, data: data });
    t("GeoJSON : propriété debouche sur le seul sol abaissé coché",
      fc.features.filter(x => x.properties.debouche === true).length === 1 &&
      fc.features.filter(x => x.properties.debouche === true)[0].properties.comble === -0.5);
    w.KmzExport = Object.assign({}, KE, { gpsToPlan: (t2, lat, lng) => ({ x: lng * 1000, y: lat * 1000 }) });
    charger(w, ["js/sigImport.js"]);
    const S = w.SigImport;
    const polyD = (h, db) => ({ props: { type: "ms", h: h, debouche: db },
      coords: [{ lat: 1, lng: 1 }, { lat: 1, lng: 2 }, { lat: 2, lng: 2 }, { lat: 2, lng: 1 }] });
    const rD = S.ingest({ points: [], lignes: [], polygones: [polyD("-0,5", true), polyD("-0,5", "oui"),
      polyD("0,5", true), polyD("-0,5", "non")] }, {},
    { cleType: "type", mapZones: S.proposerMapping(["ms"], "zones"), cleComble: "h" });
    t("SIG : colonne « debouche » (vrai, oui) posée sur un sol abaissé, jamais sur une part positive",
      rD.zones[0].debouche === true && rD.zones[1].debouche === true && !("debouche" in rD.zones[2]) &&
      !("debouche" in rD.zones[3]));
    const u = lire("js/utils.js"), te = lire("js/tableEditor.js");
    t("zone embarquée : registre et getAllEmbeddedZones gardent `debouche`, marques dessinées",
      /debouche:\s+\(zone\.type === "masse-sol" && zone\.debouche === true\) \? true : undefined/.test(u) &&
      /if \(e\.debouche === true\) out\.debouche = true;/.test(u) &&
      /window\.ktaMarquesDebouche\(zone, layer, style\.color, "dessous"\)/.test(u));
    t("Tableur : `debouche` n'est pas une colonne (case de la fiche), retiré quand la part passe en positif",
      /set\.delete\("debouche"\);/.test(te) && /if \(v > 0\) delete p\.debouche;/.test(te));
  }

  // ── 6. Copies champ par champ et défauts du Générateur (lecture du code) ──
  {
    const u = lire("js/utils.js");
    t("zone embarquée : le registre garde `comble` (entrée _ktaDataPolygons)",
      /comble:\s+Number\.isFinite\(zone\.comble\) \? zone\.comble : undefined/.test(u));
    t("getAllEmbeddedZones recopie `comble`", /if \(Number\.isFinite\(e\.comble\)\) out\.comble = e\.comble;/.test(u));
    t("zone embarquée : registre et getAllEmbeddedZones gardent `rampes`, chevrons dessinés",
      /rampes:\s+Array\.isArray\(zone\.rampes\)/.test(u) && /out\.rampes = e\.rampes\.map/.test(u) &&
      /window\.ktaChevronsRampes\(zone, layer, style\.color\)/.test(u));
    t("zone embarquée : registre et getAllEmbeddedZones gardent `nature` (masse non exploitée)",
      /nature:\s+\(zone\.type === "masse-sol" && zone\.nature === "non-exploitee"\)/.test(u) &&
      /if \(e\.nature\) out\.nature = e\.nature;/.test(u));
    t("zone embarquée : style avec sa part et sa sorte (ktaStyleOptsZone), fiche même sans note",
      /_ktaStyleMap\("zones", zone\.type, "remblais",\s*typeof window\.ktaStyleOptsZone === "function"/.test(u) &&
      /\? window\.ktaStyleOptsZone\(zone\) : undefined\);/.test(u) &&
      /\|\| zone\.type === "masse-sol";/.test(u));
    const cc = lire("js/createConf.js");
    t("Générateur, import KMZ : masse au sol présélectionnée", /<option value="masse-sol" selected>/.test(cc) &&
      !/<option value="remblais" selected>/.test(cc));
    t("Générateur, import SIG : masse-sol en tête des polygones (1re option = type d'une valeur non reconnue)",
      /polygones: \["masse-sol", "remblais"/.test(cc));
    // Libellés : l'objet se nomme « Sol relevé » / « Sol abaissé », le type « Sol relevé / abaissé » ; l'ancien nom et
    // « part comblée » ne reviennent ni dans les dictionnaires, ni dans les guides, ni dans le contexte de l'Aide IA.
    const anciens = /masses? au sol|part comblée|partial fills?|fill level|rellenos? parcial(?:es)?|parte rellena/i;
    const restes = [];
    ["fr", "en", "es"].forEach(function (l) {
      const d = JSON.parse(lire("lang/" + l + ".json"));
      Object.keys(d).forEach(function (k) { if (anciens.test(String(d[k]))) restes.push(l + ":" + k); });
    });
    ["README_USER.md", "README_USER.en.md", "README_USER.es.md", "AI_CONTEXT.md"].forEach(function (g) {
      lire("docs/applications/" + g).split(/\r?\n/).forEach(function (ligne, i) {
        if (anciens.test(ligne)) restes.push(g + ":" + (i + 1));
      });
    });
    t("libellés : plus de « masse au sol » ni de « part comblée » dans les dictionnaires, les guides et l'Aide IA",
      restes.length === 0, restes.slice(0, 12));
    const fr = JSON.parse(lire("lang/fr.json"));
    t("libellés : type « Sol relevé / abaissé » (légende, exports), objet « Sol relevé » / « Sol abaissé »",
      fr["legend.label.zones.masse-sol"] === "Sol relevé / abaissé" && fr["imgexport.legLabel.masseSol"] ===
      "Sol relevé / abaissé" && fr["ui.sol.releve"] === "Sol relevé" && fr["ui.sol.abaisse"] === "Sol abaissé" &&
      /KtaMasseSol\.titre\(zone\)/.test(lire("js/kmzExport.js")) && /KtaMasseSol\.titre\(z\)/.test(lire("js/geojsonExport.js")) &&
      /KtaMasseSol\.titre\(o\)/.test(lire("js/verifierPlan.js")) && /KtaMasseSol\.titre\(z\)/.test(lire("js/searchPoints.js")));
    t("Générateur : la colonne de hauteur voyage avec le mapping (cleComble)", /cleComble: \(document\.getElementById\("kta-sig-imp-comble"\)/.test(cc));
  }

  console.log("");
  if (ko) { console.log("❌ check-masse-sol : " + ko + " échec(s)"); process.exit(1); }
  console.log("✅ check-masse-sol : masse au sol et part comblée tenues (canon, fiche, Tableur, KMZ, GeoJSON, SIG).");
})().catch(function (e) { console.log("❌ check-masse-sol : exception " + (e && e.stack || e)); process.exit(1); });
