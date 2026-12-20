#!/usr/bin/env node
/*
 * MyKTAMap — check-iti-passages.js
 * Garde-fou BLOQUANT des passages difficiles de l'itinéraire : passages bas, chatières, eau. CHARGE styleResolver.js,
 * masseSol.js, poiChatiere.js, poiJonction.js et pathfinder.js dans un bac à sable, sur des réseaux FICTIFS en mémoire
 * (aucune donnée de data/ ici).
 *
 * Il fige (coûts calculés à la main, échelle 4 px/m, galerie droite de 200 px et détour de 400 px) :
 *   • cases décochées : seul le ralentissement compte (chatière ×1,5 / ×3 sur 1,8 m ; eau genoux ×1,5, profonde ×3
 *     dans le TEMPS seulement : l'eau ne fait jamais détourner sans sa case),
 *     la distance rendue reste la vraie ;
 *   • case cochée : contourné dès qu'un autre chemin existe, traversé sinon (jamais « aucun chemin ») et dit
 *     inévitable ; passage bas = vide de masse sous 1,5 m, chatière sous 1 m ou sans hauteur, eau de tout cran ;
 *   • chatière jamais coupée (même à 0,3 m), ignorée loin du tracé, sur un autre niveau ou sans échelle ; brancard ;
 *   • eau : inconnue et flaque sans ralentissement, la case « eau » vise toute eau (tout cran, renseigné ou non),
 *     traversée courte (< 1 m) ignorée, inter-plans (computeRouteOnRoads) ;
 *   • résumé (resumeMasseTrajet), ralentissement cumulé du guidage (surcoutMasseTrajet), phrases (textesPassages) ;
 *   • modèle : hauteur de chatière validée (poiChatiere.js), crans d'eau et bleu plus sombre à chaque cran.
 *
 * Usage : node scripts/check-iti-passages.js   (exit 1 si un contrôle échoue)
 */
"use strict";

const fs = require("fs");
const vm = require("vm");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const lire = f => fs.readFileSync(path.join(ROOT, f), "utf8");

let ko = 0;
const t = (n, c, detail) => {
  console.log((c ? "✅" : "❌") + " " + n + (!c && detail !== undefined ? " " + JSON.stringify(detail) : ""));
  if (!c) ko++;
};

const ECHELLE = 4;   // px/m
const P = (x, y) => ({ x: x, y: y });
const R = (uid, type, pts, extra) => Object.assign({ uid: uid, type: type, points: pts.map(p => P(p[0], p[1])) },
  extra || {});
const FICHIERS = ["js/styleResolver.js", "js/masseSol.js", "js/poiChatiere.js", "js/poiJonction.js",
  "js/pathfinder.js"];

function bac(d, cfg) {
  const win = {
    console: { log() {}, warn() {}, error() {} },
    APP_CONFIG: Object.assign({ scale: ECHELLE, multiLevel: false, imageHeight: 1000 }, cfg || {}),
    I18n: { t: (k, p) => k + (p ? JSON.stringify(p) : "") },
    formatDistance: (m, dec) => m.toFixed(dec === undefined ? 1 : dec) + " m",
    getRoads: () => d.roads || [],
    getAllEmbeddedRoads: () => [],
    getZones: () => d.zones || [],
    getStructures: () => [],
    getEditorPoints: () => d.points || [],
    getAllEmbeddedPoints: () => [],
    getProfondeurNiveau: () => null,
    _ktaDataPolygons: [],
    _ktaDataStructurePolygons: [],
    addEventListener() {},
    ktaEsc: s => String(s),
    ktaIcone: () => "",
    // Masse posée entre deux parois : bords tous fermés (sol = part × hauteur partout).
    KtaGalerie: { zonesBloquent: s2 => s2.map(() => true) }
  };
  win.window = win;
  const ctx = vm.createContext(win);
  FICHIERS.forEach(f => vm.runInContext("var window = this;" + lire(f), ctx));
  return win;
}

const A = { x: 0, y: 0 }, B = { x: 200, y: 0 };
const droite = R("rd_droit", "principal", [[0, 0], [100, 0], [200, 0]]);
const detour = R("rd_detour", "principal", [[0, 0], [0, 100], [200, 100], [200, 0]]);
const chatiere = (h, extra) => Object.assign({ uid: "pt_ch", nom: "Ch", x: 100, y: 0, tags: ["chatiere"] },
  h === undefined ? {} : { hauteurLibre: h }, extra || {});
const eau = (cran, x0, x1) => R("zn_eau", "eau", [[x0 || 80, -20], [x1 || 120, -20], [x1 || 120, 20], [x0 || 80, 20]],
  cran ? { profondeurEau: cran } : {});
const masse = c => R("zn_ms", "masse-sol", [[80, -20], [120, -20], [120, 20], [80, 20]], { comble: c });
const proche = (a, b, tol) => Math.abs(a - b) <= (tol || 1e-6);

async function route(w, opts) {
  try {
    return await w.Pathfinder.computeRoute([A, B], Object.assign({ allowedTypes: ["principal"] }, opts || {}));
  } catch (e) { return { erreur: e.code || String(e.message) }; }
}

(async function () {
  // ── Modèle ──────────
  {
    const w = bac({});
    const C = w.KtaPoiChatiere;
    t("hauteur de chatière : « 0,6 » → 0,6 ; 0.654 → 0,65 ; bornes 0,1 et 5 ; texte → null",
      C.hauteurValide("0,6") === 0.6 && C.hauteurValide(0.654) === 0.65 && C.hauteurValide(0.1) === 0.1 &&
      C.hauteurValide(5) === 5 && C.hauteurValide(0.05) === null && C.hauteurValide(6) === null &&
      C.hauteurValide("abc") === null && C.hauteurValide("") === null);
    t("hauteur lue sur une chatière seulement (autre tag : null)", C.hauteur(chatiere(0.8)) === 0.8 &&
      C.hauteur({ tags: ["salle"], hauteurLibre: 0.8 }) === null && C.hauteur(chatiere()) === null);
    t("appliquer : hauteur posée, vidée = champ retiré, saisie illisible = rien ne change", (function () {
      const p = chatiere();
      const a = C.appliquer(p, { applicable: true, hauteurLibre: 0.7 }) && p.hauteurLibre === 0.7;
      const b = !C.appliquer(p, { applicable: true, hauteurLibre: null, illisible: true }) && p.hauteurLibre === 0.7;
      const c = C.appliquer(p, { applicable: true, hauteurLibre: null }) && !("hauteurLibre" in p);
      return a && b && c;
    })());
    t("crans d'eau : flaque, genoux, profonde, noyee ; autre valeur ou autre type = inconnue",
      JSON.stringify(w.KTA_CRANS_EAU) === JSON.stringify(["flaque", "genoux", "profonde", "noyee"]) &&
      w.ktaProfondeurEau(eau("noyee")) === "noyee" &&
      w.ktaProfondeurEau(eau("genoux")) === "genoux" && w.ktaProfondeurEau(eau("abysse")) === null &&
      w.ktaProfondeurEau(eau()) === null && w.ktaProfondeurEau({ type: "remblais", profondeurEau: "profonde" }) === null);
    const lum = hex => {
      const n = parseInt(hex.slice(1), 16);
      return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
    };
    const fonds = [undefined, "flaque", "genoux", "profonde", "noyee"].map(c =>
      w.ktaResolveStyle("zones", "eau", c ? { profondeurEau: c } : undefined).fillColor);
    t("rendu : bleu plus sombre à chaque cran (inconnue > flaque > genoux > profonde > noyée), par le canon",
      fonds.every(f => /^#[0-9a-f]{6}$/i.test(f)) && lum(fonds[0]) > lum(fonds[1]) && lum(fonds[1]) > lum(fonds[2]) &&
      lum(fonds[2]) > lum(fonds[3]) && lum(fonds[3]) > lum(fonds[4]), fonds);
    t("ktaStyleOptsZone : cran d'une eau transmis, rien pour une eau inconnue",
      w.ktaStyleOptsZone(eau("profonde")).profondeurEau === "profonde" && w.ktaStyleOptsZone(eau()) === undefined);
  }

  // ── Chatière ──────────
  // Disque de 1,8 m (7,2 px) sur la droite ; sans hauteur = ramper ×3 → 200 + 7,2 × 2 = 214,4 px.
  {
    let w = bac({ roads: [droite, detour], points: [chatiere()] });
    let r = await route(w);
    t("chatière sans hauteur, case décochée : passe, coût 214,4 px (×3 sur 1,8 m), distance 200 px",
      !r.erreur && proche(r.cout, 214.4, 1e-6) && proche(r.totalDistance, 200), r.erreur || [r.cout, r.totalDistance]);
    t("résultat : cases du calcul rendues (toutes décochées)", r.eviter && r.eviter.bas === false &&
      r.eviter.chatieres === false && r.eviter.eau === false, r.eviter);
    r = await route(w, { eviterChatieres: true });
    t("case « chatières < 1 m » + chatière sans hauteur : détour pris (400 px)", !r.erreur &&
      proche(r.totalDistance, 400), r.erreur || r.totalDistance);
    w = bac({ roads: [droite, detour], points: [chatiere(1.2)] });
    r = await route(w, { eviterChatieres: true });
    t("chatière de 1,2 m, case cochée : pas visée, droite prise, courbé ×1,5 → 203,6 px", !r.erreur &&
      proche(r.totalDistance, 200) && proche(r.cout, 203.6, 1e-6), r.erreur || [r.totalDistance, r.cout]);
    r = await route(w, { brancard: true });
    t("brancard : chatière de 1,2 m (< 1,8) évitée, détour pris", !r.erreur && proche(r.totalDistance, 400),
      r.erreur || r.totalDistance);
    w = bac({ roads: [droite, detour], points: [chatiere(2)] });
    r = await route(w, { brancard: true, eviterChatieres: true });
    t("chatière de 2 m : ni ralentie ni évitée (coût = distance)", !r.erreur && proche(r.cout, 200),
      r.erreur || r.cout);
    w = bac({ roads: [droite], points: [chatiere(0.3)] });
    r = await route(w, { eviterChatieres: true });
    t("chatière de 0,3 m, seul chemin, case cochée : l'itinéraire passe (jamais coupée)", !r.erreur &&
      proche(r.totalDistance, 200) && r.cout > 1e5, r.erreur || r.cout);
    const res = w.Pathfinder.resumeMasseTrajet(r.path || []);
    t("résumé : la chatière et sa hauteur, ralentissement 14,4 px", res.chatieres.length === 1 &&
      res.chatieres[0].h === 0.3 && proche(res.extraPx, 14.4, 1e-6), res);
    const sc = w.Pathfinder.surcoutMasseTrajet(r.path || []);
    t("guidage : ralentissement cumulé jusqu'à l'arrivée = 14,4 px", proche(sc[sc.length - 1], 14.4, 1e-6), sc);
    const txt = w.Pathfinder.textesPassages(res, r.eviter);
    t("phrase : « passe par une chatière (~0,3 m) » + « aucun autre chemin ne l'évite »", txt.length === 1 &&
      txt[0].indexOf("iti.passages.chatiere1") === 0 && txt[0].indexOf("0.3 m") > 0 &&
      txt[0].indexOf("iti.passages.inevitable") > 0, txt);
    const txt2 = w.Pathfinder.textesPassages(res, null);
    t("phrase sans case : la chatière dite, pas « inévitable »", txt2.length === 1 &&
      txt2[0].indexOf("iti.passages.inevitable") < 0, txt2);
    w = bac({ roads: [droite], points: [chatiere(), Object.assign(chatiere(0.6), { uid: "pt_ch2", x: 150 })] });
    r = await route(w);
    const t3 = w.Pathfinder.textesPassages(w.Pathfinder.resumeMasseTrajet(r.path), r.eviter);
    t("deux chatières : une phrase, hauteur inconnue puis ~0,6 m", t3.length === 1 &&
      t3[0].indexOf("iti.passages.chatiereN") === 0 && t3[0].indexOf("hauteurInconnue") > 0 &&
      t3[0].indexOf("0.6 m") > 0, t3);
    w = bac({ roads: [droite, detour], points: [chatiere(undefined, { y: 20 })] });
    r = await route(w, { eviterChatieres: true });
    t("chatière à 5 m du tracé (tolérance 3 m) : ignorée, coût = distance", !r.erreur && proche(r.cout, 200),
      r.erreur || r.cout);
    w = bac({ roads: [droite, detour], points: [chatiere()] }, { scale: 0 });
    r = await route(w, { eviterChatieres: true });
    t("plan sans échelle : aucune chatière ne compte", !r.erreur && proche(r.cout, 200), r.erreur || r.cout);
    w = bac({ roads: [Object.assign({}, droite, { level: 0 }), Object.assign({}, detour, { level: 0 })],
      points: [chatiere(undefined, { level: 1 })] }, { multiLevel: true });
    r = await w.Pathfinder.computeRoute([Object.assign({ level: 0 }, A), Object.assign({ level: 0 }, B)],
      { allowedTypes: ["principal"], eviterChatieres: true }).catch(e => ({ erreur: e.code }));
    t("multi-niveau : chatière du niveau 1 sans effet sur une galerie du niveau 0", !r.erreur &&
      proche(r.totalDistance, 200) && proche(r.cout, 200), r.erreur || [r.totalDistance, r.cout]);
  }

  // ── Eau ──────────
  // Zone de 40 px (10 m) en travers de la droite. Case décochée : l'eau ne pèse pas sur le choix du chemin (coût =
  // distance, 200 px), elle ralentit seulement le temps (genoux 40 × 0,5 = 20 px, profonde 40 × 2 = 80 px).
  {
    for (const cas of [[null, 0], ["flaque", 0], ["genoux", 20], ["profonde", 80]]) {
      const w = bac({ roads: [droite, detour], zones: [eau(cas[0])] });
      const r = await route(w);
      const res = w.Pathfinder.resumeMasseTrajet(r.path || []);
      t("eau " + (cas[0] || "inconnue") + " sans case : droite prise au coût de la distance (200 px), temps ralenti de " +
        cas[1] + " px", !r.erreur && proche(r.cout, 200, 1e-6) && proche(r.totalDistance, 200) &&
        proche(res.extraPx, cas[1], 1e-6), r.erreur || [r.cout, r.totalDistance, res.extraPx]);
    }
    {
      // Détour de 250 px hors de l'eau : plus long que la droite (200 px), plus court que son temps dans une profonde
      // (280 px). Sans case, le plus court passe dans l'eau profonde.
      const court = R("rd_court", "principal", [[0, 0], [0, 25], [200, 25], [200, 0]]);
      const w = bac({ roads: [droite, court], zones: [eau("profonde")] });
      const r = await route(w);
      t("eau profonde sans case, détour de 250 px : le plus court passe dans l'eau (200 px)", !r.erreur &&
        proche(r.totalDistance, 200), r.erreur || r.totalDistance);
      // Sortie d'urgence et Secours (`eauPesee`) : l'ancienne règle, le ralentissement pèse sur le choix du chemin.
      let ru = await route(w, { eauPesee: true });
      t("eauPesee (urgence, Secours) : eau profonde contournée par le détour de 250 px (coût 280 > 250)", !ru.erreur &&
        proche(ru.totalDistance, 250), ru.erreur || ru.totalDistance);
      const court2 = R("rd_court2", "principal", [[0, 0], [0, 21], [200, 21], [200, 0]]);
      for (const cas of [["genoux", 220], [null, 200]]) {
        const w2 = bac({ roads: [droite, court2], zones: [eau(cas[0])] });
        ru = await route(w2, { eauPesee: true });
        t("eauPesee, eau " + (cas[0] || "sans cran") + " : pesée comme avant (coût " + cas[1] + " px < 242), droite prise",
          !ru.erreur && proche(ru.totalDistance, 200) && proche(ru.cout, cas[1], 1e-6), ru.erreur || [ru.totalDistance, ru.cout]);
      }
    }
    // Ancienne case unique « Éviter : eau » (`eviterEau: true`) = tous les crans (renseigné ou non).
    let w, r;
    for (const cran of [null, "flaque", "genoux", "profonde"]) {
      w = bac({ roads: [droite, detour], zones: [eau(cran)] });
      r = await route(w, { eviterEau: true });
      t("ancienne case « eau » sur une eau " + (cran || "sans cran") + " : détour pris (400 px)", !r.erreur &&
        proche(r.totalDistance, 400), r.erreur || r.totalDistance);
    }
    // Une case par cran (eviterEauCrans) : profonde + genoux cochées, flaque et inconnue non → la flaque et l'eau
    // sans cran restent sur le plus court, genoux et profonde sont contournées.
    for (const cas of [["flaque", 200], [null, 200], ["genoux", 400], ["profonde", 400]]) {
      w = bac({ roads: [droite, detour], zones: [eau(cas[0])] });
      r = await route(w, { eviterEauCrans: ["profonde", "genoux"] });
      t("crans profonde + genoux cochés, eau " + (cas[0] || "sans cran") + " : " + (cas[1] === 200 ? "gardée (200 px)"
        : "contournée (400 px)"), !r.erreur && proche(r.totalDistance, cas[1]), r.erreur || r.totalDistance);
    }
    w = bac({ roads: [droite, detour], zones: [eau()] });
    r = await route(w, { eviterEauCrans: ["inconnue"] });
    t("cran « profondeur inconnue » coché : l'eau sans cran est contournée (400 px)", !r.erreur &&
      proche(r.totalDistance, 400), r.erreur || r.totalDistance);
    w = bac({ roads: [droite, detour], zones: [eau("flaque"), eau("genoux", 40, 60)] });
    r = await route(w, { eviterEauCrans: ["genoux"] });
    t("trajet coupé par une flaque et une eau aux genoux, genoux coché : détour (400 px)", !r.erreur &&
      proche(r.totalDistance, 400), r.erreur || r.totalDistance);
    t("cases gardées sur l'itinéraire : eviter.eauCrans = [\"genoux\"]", !r.erreur && r.eviter &&
      JSON.stringify(r.eviter.eauCrans) === '["genoux"]' && r.eviter.eau === true, r.eviter);
    {
      const C = w.Pathfinder.cransEauEvites, tous = '["flaque","genoux","profonde","inconnue"]';
      t("migration : ancienne case unique → tous les crans", JSON.stringify(C({ eviterEau: true })) === tous);
      t("migration : « eau » dans les zones à éviter → tous les crans",
        JSON.stringify(C({ zones: ["eau", "pente"] })) === tous);
      t("crans cochés : la liste fait foi (ordre canonique, inconnus écartés)",
        JSON.stringify(C({ eviterEauCrans: ["profonde", "zz", "flaque"], eviterEau: true, zones: ["eau"] })) ===
        '["flaque","profonde"]' && JSON.stringify(C({ eviterEauCrans: [] })) === "[]" && C(null).length === 0);
      const wz = bac({ roads: [droite], zones: [eau("profonde"), Object.assign(eau(), { type: "pente" })] });
      const types = wz.getAvoidableZoneTypes().map(function (z) { return z.type; });
      t("« Zones à éviter » : jamais le type eau (réglé par cran plus haut)", types.indexOf("eau") < 0 &&
        types.indexOf("pente") >= 0, types);
    }
    w = bac({ roads: [droite], zones: [eau()] });
    r = await route(w, { eviterEau: true });
    const resI = w.Pathfinder.resumeMasseTrajet(r.path || []);
    const txtI = w.Pathfinder.textesPassages(resI, r.eviter);
    t("eau sans cran, seul chemin, case cochée : passe, 10 m mesurés, sans ralentissement, dite inévitable",
      !r.erreur && proche(r.totalDistance, 200) && proche(resI.eauAutrePx, 40, 1e-6) &&
      proche(resI.extraPx, 0, 1e-6) && txtI.length === 1 && txtI[0].indexOf("iti.passages.eau") === 0 &&
      txtI[0].indexOf("inevitable") > 0, r.erreur || [resI, txtI]);
    r = await route(w);
    t("eau sans cran, case décochée : rien n'est dit", !r.erreur &&
      w.Pathfinder.textesPassages(w.Pathfinder.resumeMasseTrajet(r.path || []), r.eviter).length === 0,
      r.erreur);
    w = bac({ roads: [droite], zones: [eau("profonde")] });
    r = await route(w, { eviterEau: true });
    t("eau profonde, seul chemin, case cochée : l'itinéraire passe", !r.erreur && proche(r.totalDistance, 200),
      r.erreur);
    const res = w.Pathfinder.resumeMasseTrajet(r.path || []);
    const txt = w.Pathfinder.textesPassages(res, r.eviter);
    t("résumé : 10 m d'eau profonde, ralentissement 80 px ; phrase « eau profonde sur ~10 m » + inévitable",
      proche(res.eauProfondePx, 40, 1e-6) && proche(res.extraPx, 80, 1e-6) && txt.length === 1 &&
      txt[0].indexOf("iti.passages.eauProfonde") === 0 && txt[0].indexOf("10 m") > 0 &&
      txt[0].indexOf("inevitable") > 0, [res, txt]);
    w = bac({ roads: [droite, detour], zones: [eau("profonde", 99, 101)] });
    r = await route(w, { eviterEau: true });
    t("traversée de 0,5 m (contour un peu large) : ignorée, droite au coût de la distance", !r.erreur &&
      proche(r.totalDistance, 200) && proche(r.cout, 200), r.erreur || [r.totalDistance, r.cout]);
    w = bac({});
    let ro;
    try {
      ro = w.Pathfinder.computeRouteOnRoads([A, B], [droite, detour], { allowedTypes: ["principal"],
        zones: [eau()], echelle: ECHELLE, profondeurs: {}, eviterEau: true });
    } catch (e) { ro = { erreur: e.code }; }
    t("inter-plans (computeRouteOnRoads) : eau sans cran, même règle, détour pris", !ro.erreur && proche(ro.totalDistance, 400),
      ro.erreur || ro.totalDistance);
  }

  // ── Eau noyée (siphon) : obstacle dur, comme une zone inaccessible ──────────
  {
    let w = bac({ roads: [droite, detour], zones: [eau("noyee")] });
    let r = await route(w);
    t("noyée : contournée sans aucune case (détour, 400 px)", !r.erreur && proche(r.totalDistance, 400),
      r.erreur || r.totalDistance);
    w = bac({ roads: [droite], zones: [eau("noyee")] });
    r = await route(w);
    t("noyée, seul chemin : aucun itinéraire (jamais traversée)", !!r.erreur, r.erreur || r.totalDistance);
    r = await route(w, { respecterInaccessibles: false });
    t("noyée, case « Respecter… » décochée : traversée, temps d'une eau profonde (80 px de plus)", !r.erreur &&
      proche(r.totalDistance, 200) && proche(w.Pathfinder.resumeMasseTrajet(r.path).extraPx, 80, 1e-6),
      r.erreur || [r.totalDistance, r.cout]);
    t("zoneDure : eau noyée oui ; eau profonde, eau sans cran et type « eau » seul non",
      w.Pathfinder.zoneDure(eau("noyee")) && !w.Pathfinder.zoneDure(eau("profonde")) &&
      !w.Pathfinder.zoneDure(eau()) && !w.Pathfinder.estZoneDure("eau") &&
      w.Pathfinder.zoneDure({ type: "inaccessible" }) && w.Pathfinder.nbObstaclesDurs() === 1);
    w = bac({ roads: [droite, detour], zones: [eau("noyee", 99, 101)] });
    r = await route(w);
    t("noyée de 0,5 m de large : dure quand même (aucune tolérance de contour), détour pris", !r.erreur &&
      proche(r.totalDistance, 400), r.erreur || r.totalDistance);
    w = bac({});
    let ro;
    try {
      ro = w.Pathfinder.computeRouteOnRoads([A, B], [droite, detour], { allowedTypes: ["principal"],
        zones: [eau("noyee")], echelle: ECHELLE, profondeurs: {} });
    } catch (e) { ro = { erreur: e.code }; }
    t("inter-plans (computeRouteOnRoads) : noyée contournée", !ro.erreur && proche(ro.totalDistance, 400),
      ro.erreur || ro.totalDistance);
  }

  // ── Passages bas (masse au sol) ──────────
  // ½ : vide 1 m (< 1,5) ; ¼ : vide 1,5 m (pas « bas »). Niveau de 2 m par défaut.
  {
    let w = bac({ roads: [droite, detour], zones: [masse(0.5)] });
    let r = await route(w);
    t("masse ½ sans case : droite, coût 220 px (courbé, inchangé)", !r.erreur && proche(r.cout, 220, 1e-6),
      r.erreur || r.cout);
    r = await route(w, { eviterBas: true });
    t("case « passages bas » + masse ½ (vide 1 m) : détour pris", !r.erreur && proche(r.totalDistance, 400),
      r.erreur || r.totalDistance);
    w = bac({ roads: [droite, detour], zones: [masse(0.25)] });
    r = await route(w, { eviterBas: true });
    t("case « passages bas » + masse ¼ (vide 1,5 m) : pas visée, droite (220 px)", !r.erreur &&
      proche(r.totalDistance, 200) && proche(r.cout, 220, 1e-6), r.erreur || [r.totalDistance, r.cout]);
    w = bac({ roads: [droite], zones: [masse(0.5)] });
    r = await route(w, { eviterBas: true });
    t("masse ½, seul chemin, case cochée : l'itinéraire passe", !r.erreur && proche(r.totalDistance, 200), r.erreur);
    const res = w.Pathfinder.resumeMasseTrajet(r.path || []);
    const txt = w.Pathfinder.textesPassages(res, r.eviter);
    t("résumé : 10 m sous 1,5 m ; phrase « passage bas sur ~10 m » + inévitable (case cochée seulement)",
      proche(res.basPx, 40, 1e-6) && txt.length === 1 && txt[0].indexOf("iti.passages.bas") === 0 &&
      txt[0].indexOf("inevitable") > 0 && w.Pathfinder.textesPassages(res, null).length === 0, [res, txt]);
  }

  // ── Câblage ──────────
  {
    const pc = lire(".githooks/pre-commit");
    t("branché au pre-commit", /node scripts\/check-iti-passages\.js/.test(pc));
    const nb = (f, motif) => (lire(f).match(motif) || []).length;
    t("câblage eauPesee : sortie d'urgence, Y aller en urgence / évacuation et sa replanification, Secours (3 calculs)",
      nb("js/sortieUrgence.js", /eauPesee: true/g) >= 1 && nb("js/secoursMode.js", /eauPesee: true/g) >= 3 &&
      nb("js/interfaceItineraire.js", /eauPesee: true/g) >= 3,
      [nb("js/sortieUrgence.js", /eauPesee: true/g), nb("js/secoursMode.js", /eauPesee: true/g),
        nb("js/interfaceItineraire.js", /eauPesee: true/g)]);
    const ui = lire("js/interfaceItineraire.js");
    t("fenêtre Itinéraire : cases eviterBas, eviterChatieres et l'eau par cran, retenues avec les préférences",
      /"eviterBas", "iti\.passages\.eviterBas"/.test(ui) && /"eviterChatieres", "iti\.passages\.eviterChatieres"/.test(ui) &&
      /itineraireCasesEauHtml\("data-kta-eau-cran"/.test(ui) && /eviterEauCrans: _cransEau\(obj\)/.test(ui) &&
      /eviterBas: obj\.eviterBas === true/.test(ui));
    t("fenêtre des évitements : les MÊMES cases d'eau (fonction partagée), le même jeu de préférences",
      /itineraireCasesEauHtml\("data-iti-alt-eau"/.test(lire("js/itiAlternative.js")) &&
      /itineraireCransCoches\(fen\.corps, "data-iti-alt-eau"\)/.test(lire("js/itiAlternative.js")));
    const dicos = ["fr", "en", "es"].map(l => JSON.parse(lire("lang/" + l + ".json")));
    const cles = ["iti.passages.title", "iti.passages.eviterBas", "iti.passages.eviterChatieres",
      "iti.passages.eviterEau", "iti.passages.eauFlaque", "iti.passages.eauGenouxCase", "iti.passages.eauProfondeCase",
      "iti.passages.eauInconnue", "iti.alt.obs.eauFlaque", "iti.alt.obs.eauInconnue", "iti.passages.chatiere1", "iti.passages.chatiereN", "iti.passages.eauGenoux",
      "iti.passages.eauProfonde", "iti.passages.bas", "iti.passages.inevitable", "poiChatiere.label",
      "eau.profondeur.titre", "eau.cran.inconnue", "eau.cran.flaque", "eau.cran.genoux", "eau.cran.profonde",
      "eau.cran.noyee"];
    t("textes en fr / en / es", dicos.every(d => cles.every(k => typeof d[k] === "string" && d[k] &&
      !/<[a-z/]/i.test(d[k]))));
  }

  console.log(ko ? "\n⚠️ " + ko + " échec(s)" : "\n🎉 check-iti-passages : passages bas, chatières et eau conformes");
  process.exit(ko ? 1 : 0);
})();
