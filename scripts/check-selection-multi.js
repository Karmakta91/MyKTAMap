#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// check-selection-multi.js — BLOQUANT (pré-commit) : sélection multiple et conversion EN LOT
// (`js/selectionMulti.js`, `js/convertirObjet.js`, chargés dans un `vm`).
// 🩸 Ce qui régresse sans bruit :
//   1. La compatibilité porte sur l'OUVERTURE (ligne vs surface fermée), pas sur la famille : tracé et
//      front de taille se mélangent, c'est le cas utile (décision produit).
//   2. Un refus se DIT : un clic sans effet ni mot se lit comme un bug de la carte.
//   3. Un lot = un geste, UN instantané, UNE entrée d'historique, une écriture par famille (pas N
//      re-rendus ni N Ctrl+Z).
//   4. Les trois listes sont lues d'un bloc AVANT toute écriture, sinon une conversion intra-famille relit
//      une liste amputée et perd des objets.
//   5. Les objets déjà du bon type sont SAUTÉS, ni en échec ni cause de refus.
//   6. `itinerary` (trajet calculé) et `jonction` (niveaux reliés) ne sont ni sources ni cibles, même dans un
//      lot : convertis, l'un deviendrait une donnée du relevé, l'autre un tracé qui ne relie plus rien.
//   7. Sélection par zone (`js/selectionZone.js`) : ENTIÈREMENT dedans seulement, niveaux VISIBLES par la règle du
//      clic (`window.ktaNiveauVisible`, jamais une copie : un niveau masqué n'est pas pris, un niveau visible autre
//      que l'actif l'est), objets de calque comptés jamais pris ; suppression en lot = un instantané, une entrée ⏪,
//      une écriture par famille.
// =====================================================================
"use strict";

const fs = require("fs"), vm = require("vm");

let ko = 0;
const t = (n, c) => { console.log((c ? "✅" : "❌") + " " + n); if (!c) ko++; };

// ── Harnais : convertirObjet + selectionMulti, sans Leaflet ──────
function contexte() {
  const journal = { snap: 0, record: [], saves: 0, rendus: {} };
  let R = [], Z = [], S = [], P = [];
  const ctx = {
    console: { log() {}, warn() {}, error() {} },
    setTimeout, JSON, Math, Array, Object, String, Number, Boolean, RegExp, Error,
    document: {
      createElement: () => ({ style: {}, className: "", id: "", innerHTML: "",
        querySelector: () => ({ addEventListener() {}, textContent: "", style: {}, disabled: false }),
        querySelectorAll: () => [], appendChild() {}, remove() {}, addEventListener() {} }),
      getElementById: () => null,
      body: { appendChild() {} },
      documentElement: { appendChild() {} }
    },
    I18n: { t: (k, p) => k + (p ? ":" + JSON.stringify(p) : "") },
    HistoryManager: {
      captureState: () => { journal.snap++; return { s: journal.snap }; },
      record: (label, avant) => { journal.record.push({ label, avant }); }
    },
    SessionPersist: { save: () => { journal.saves++; } },
    OOMGuard: { showToast: (m) => { journal.toast = m; } },
    APP_CONFIG: { imageHeight: 1000, multiLevel: false, visibleLevels: [0] },
    isStructurePolylineType: (ty) => (ty === "front-1" || ty === "front-2"),
    ktaIcone: () => "",   // icônes SVG des fenêtres Supprimer / Niveau (js/ktaIcones.js), sans objet ici
    addEventListener() {}, removeEventListener() {}
  };
  ctx.window = ctx;
  ctx.getRoads      = () => R;  ctx.setRoads      = (v) => { R = v; journal.rendus.roads = (journal.rendus.roads || 0) + 1; };
  ctx.getZones      = () => Z;  ctx.setZones      = (v) => { Z = v; journal.rendus.zones = (journal.rendus.zones || 0) + 1; };
  ctx.getStructures = () => S;  ctx.setStructures = (v) => { S = v; journal.rendus.structures = (journal.rendus.structures || 0) + 1; };
  ctx.getEditorPoints = () => P; ctx.setEditorPoints = (v) => { P = v; journal.rendus.editorPoints = (journal.rendus.editorPoints || 0) + 1; };
  vm.createContext(ctx);
  ["js/styleResolver.js", "js/legendCustomization.js", "js/convertirObjet.js", "js/selectionMulti.js",
   "js/selectionZone.js"]
    .forEach((f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f }));
  return {
    ctx, journal,
    get R() { return R; }, set R(v) { R = v; },
    get Z() { return Z; }, set Z(v) { Z = v; },
    get S() { return S; }, set S(v) { S = v; },
    get P() { return P; }, set P(v) { P = v; }
  };
}

// 🩸 Accès SÛR au résultat : une régression qui rend `null` ferait planter le script au lieu d'un échec lisible.
const vise = (r) => (r && r.cible) ? r.cible : {};
const refuse = (r) => (r && r.refus) ? r.refus : {};

const carre = (x, y, c) => [{ x: x, y: y }, { x: x + c, y: y }, { x: x + c, y: y + c }, { x: x, y: y + c }];
const ligne = (x, y, l) => [{ x: x, y: y }, { x: x + l, y: y }];

// ── 1. Surface d'API ──────
{
  const h = contexte();
  ["convertirLot", "listerCiblesLot"].forEach((m) =>
    t("API : KtaConvertir." + m + "()", typeof h.ctx.KtaConvertir[m] === "function"));
  ["ouvrir", "fermer", "liste", "estActif"].forEach((m) =>
    t("API : SelectionMulti." + m + "()", typeof h.ctx.SelectionMulti[m] === "function"));
  t("API : le cœur de la visée est exposé au harnais",
    typeof h.ctx.SelectionMulti._choisir === "function");
  // Foyer canonique de la géométrie (pas de copie locale de `_pointInPolygon`).
  t("🧭 géométrie : `ktaPointInPolygon` est exposé", typeof h.ctx.ktaPointInPolygon === "function");
  t("🧭 géométrie : `ktaDistPointSegment` est exposé", typeof h.ctx.ktaDistPointSegment === "function");
  const poly = carre(0, 0, 10);
  t("géométrie : un point DEDANS est dedans", h.ctx.ktaPointInPolygon({ x: 5, y: 5 }, poly) === true);
  t("géométrie : un point DEHORS est dehors", h.ctx.ktaPointInPolygon({ x: 50, y: 5 }, poly) === false);
  t("géométrie : distance à un segment", h.ctx.ktaDistPointSegment({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 }) === 3);
}

// ── 2. Visée et règle de compatibilité ──────
{
  const h = contexte();
  const SM = h.ctx.SelectionMulti;
  const trace  = { type: "principal", points: ligne(0, 0, 100) };
  const front  = { type: "front-1",   points: ligne(0, 50, 100) };
  const zone   = { type: "eau",       points: carre(200, 200, 60) };
  const pilier = { type: "pilier-1",  points: carre(400, 400, 60) };
  const cands = [
    { famille: "roads", obj: trace }, { famille: "structures", obj: front },
    { famille: "zones", obj: zone },  { famille: "structures", obj: pilier }
  ];

  t("visée : on attrape le tracé en cliquant dessus",
    vise(SM._choisir(cands, 50, 0, true)).obj === trace);
  t("visée : on attrape une surface en cliquant DEDANS (pas que le contour)",
    vise(SM._choisir(cands, 230, 230, false)).obj === zone);
  t("visée : on attrape une surface en cliquant sur son CONTOUR",
    vise(SM._choisir(cands, 200, 201, false)).obj === zone);
  t("visée : loin de tout, rien n'est attrapé",
    SM._choisir(cands, 900, 900, true).cible === null);
  t("visée : le plus PROCHE gagne quand deux objets sont voisins",
    vise(SM._choisir(cands, 50, 45, true)).obj === front);

  t("🩸 règle : depuis une LIGNE, un FRONT de taille est accepté (l'autre famille !)",
    vise(SM._choisir(cands, 50, 50, true)).obj === front);
  const refus = SM._choisir(cands, 230, 230, true);
  t("🩸 règle : depuis une LIGNE, une surface fermée est REFUSÉE", refus.cible === null);
  t("🩸 refus : et l'objet fautif est RENDU, pour pouvoir dire pourquoi",
    refuse(refus).obj === zone);
  const refus2 = SM._choisir(cands, 50, 0, false);
  t("🩸 règle : depuis une SURFACE, une ligne est refusée symétriquement",
    refus2.cible === null && refuse(refus2).obj === trace);
  t("règle : depuis une SURFACE, un pilier (autre famille) est accepté",
    vise(SM._choisir(cands, 430, 430, false)).obj === pilier);
  t("sans référence d'ouverture, tout passe (1er clic)",
    vise(SM._choisir(cands, 230, 230, null)).obj === zone);
}

// ── 3. Le lot : un geste, un instantané, une entrée ──────
{
  const h = contexte();
  const CV = h.ctx.KtaConvertir;
  const f1 = { type: "front-1", level: -2, points: ligne(0, 0, 10), description: "note" };
  const f2 = { type: "front-1", level: -2, points: ligne(0, 10, 10) };
  const ch = { type: "chemin",  level: -2, points: ligne(0, 20, 10) };
  const dejaLa = { type: "principal", level: 0, points: ligne(0, 30, 10) };
  const temoin = { type: "eau", points: carre(0, 0, 5) };
  h.S = [f1, f2];
  h.R = [ch, dejaLa];
  h.Z = [temoin];

  const items = [
    { famille: "structures", obj: f1 }, { famille: "structures", obj: f2 },
    { famille: "roads", obj: ch },      { famille: "roads", obj: dejaLa }
  ];
  const bilan = CV.convertirLot(items, "roads", "principal");

  t("lot : 3 objets convertis", bilan.convertis === 3);
  t("🩸 lot : celui qui était DÉJÀ du bon type est SAUTÉ, pas en échec",
    bilan.sautes === 1 && bilan.echecs === 0);
  t("lot : les structures ont été vidées", h.S.length === 0);
  t("lot : les tracés portent tout le monde", h.R.length === 4);
  t("lot : tous du type demandé", h.R.every((r) => r.type === "principal"));
  t("lot : le NIVEAU de chacun est conservé",
    h.R.filter((r) => r.level === -2).length === 3);
  t("lot : la note d'un objet survit", h.R.some((r) => r.description === "note"));
  t("lot : la famille non concernée est intacte", h.Z.length === 1 && h.Z[0] === temoin);

  t("🩸 lot : UN SEUL instantané d'historique (sinon N Ctrl+Z pour annuler)",
    h.journal.snap === 1);
  t("🩸 lot : UNE SEULE entrée d'historique", h.journal.record.length === 1);
  t("🩸 lot : UNE SEULE écriture par famille touchée (sinon N re-rendus complets)",
    h.journal.rendus.roads === 1 && h.journal.rendus.structures === 1);
  t("lot : la famille non touchée n'est PAS réécrite", h.journal.rendus.zones === undefined);
  t("lot : la session est sauvegardée une fois", h.journal.saves === 1);
}

// ── 4. Lot : refus propres ──────
{
  const h = contexte();
  const CV = h.ctx.KtaConvertir;
  const a = { type: "front-1", points: ligne(0, 0, 10) };
  h.S = [a];

  t("lot : liste vide → rien, sans planter",
    CV.convertirLot([], "roads", "principal").convertis === 0);
  t("lot : arguments manquants → rien", CV.convertirLot(null, "roads", "principal").convertis === 0);
  const orphelin = CV.convertirLot([{ famille: "structures", obj: { type: "mur", points: [] } }], "roads", "chemin");
  t("lot : un objet absent de sa famille compte en ÉCHEC, pas en converti",
    orphelin.echecs === 1 && orphelin.convertis === 0);
  t("🩸 lot : zéro conversion → AUCUNE entrée d'historique (rien à annuler)",
    h.journal.record.length === 0);
  t("lot : zéro conversion → aucune écriture", h.journal.rendus.roads === undefined);

  // 🩸 Une jonction n'est jamais convertie, même glissée dans un lot : devenue tracé ordinaire, elle perdrait
  // fromLevel / toLevel et le passage d'itinéraire entre niveaux (la fiche ne propose pas Convertir pour elle).
  const jonc = { type: "jonction", fromLevel: 0, toLevel: -1, points: ligne(0, 0, 5) };
  const autre = { type: "chemin", points: ligne(0, 10, 5) };
  h.R = [jonc, autre];
  const bj = CV.convertirLot([{ famille: "roads", obj: jonc }, { famille: "roads", obj: autre }],
    "structures", "front-2");
  t("🩸 lot : la jonction est SAUTÉE (comptée à part), le reste converti",
    bj.convertis === 1 && bj.sautes === 1 && bj.echecs === 0);
  t("🩸 lot : la jonction reste une jonction avec ses niveaux",
    h.R.length === 1 && h.R[0].type === "jonction" && h.R[0].fromLevel === 0 && h.R[0].toLevel === -1);
  t("lot : fromLevel/toLevel absents de l'objet reclassé",
    h.S.some((s) => s.type === "front-2" && s.fromLevel === undefined && s.toLevel === undefined));
  const iti = { type: "itinerary", points: ligne(0, 20, 5) };
  h.R = h.R.concat([iti]);
  const bi = CV.convertirLot([{ famille: "roads", obj: iti }], "structures", "front-2");
  t("lot : `itinerary` non plus n'est jamais converti", bi.convertis === 0 && bi.sautes === 1);
}

// ── 5. Cibles d'un lot : UNION, pas intersection ──────
{
  const h = contexte();
  const CV = h.ctx.KtaConvertir;
  const items = [
    { famille: "structures", obj: { type: "front-1" } },
    { famille: "roads",      obj: { type: "principal" } }
  ];
  const cibles = CV.listerCiblesLot(items).map((c) => c.famille + ":" + c.type);
  // « principal », source du 2e, reste une cible légitime pour le 1er (une intersection l'effacerait).
  t("🩸 cibles du lot : UNION — « principal » reste proposé malgré la source",
    cibles.indexOf("roads:principal") >= 0);
  t("cibles du lot : « front-2 » y est aussi", cibles.indexOf("structures:front-2") >= 0);
  t("cibles du lot : aucun doublon", new Set(cibles).size === cibles.length);
  t("🩸 cibles du lot : AUCUNE surface fermée (la règle d'ouverture tient)",
    !cibles.some((c) => c.indexOf("zones:") === 0 || c === "structures:pilier-1"));
  t("cibles du lot : `itinerary` et `jonction` restent interdits",
    cibles.indexOf("roads:itinerary") < 0 && cibles.indexOf("roads:jonction") < 0);
}

// ── 6. `itinerary` n'est pas sélectionnable ──────
{
  const h = contexte();
  const SM = h.ctx.SelectionMulti;
  const iti = { type: "itinerary", points: ligne(0, 0, 100) };
  h.R = [iti];
  // règle interne à _candidats(), vérifiée sur la source
  const SRC = fs.readFileSync("js/selectionMulti.js", "utf8");
  t("🩸 `itinerary` est exclu de la sélection (c'est le trajet calculé)",
    /EXCLUS\s*=\s*\{[^}]*itinerary:\s*true/.test(SRC));
  t("🩸 `jonction` est exclue de la sélection (ses niveaux ne survivent pas à une conversion)",
    /EXCLUS\s*=\s*\{[^}]*jonction:\s*true/.test(SRC));
  t("sélection : les objets à moins de 2 points sont écartés",
    SRC.indexOf("obj.points.length < 2") >= 0);
}

// ── 7. Câblage, que l'extraction ne voit pas ──────
{
  const IDX = fs.readFileSync("index.html", "utf8");
  const SW  = fs.readFileSync("sw.js", "utf8");
  const CV  = fs.readFileSync("js/convertirObjet.js", "utf8");
  const SM  = fs.readFileSync("js/selectionMulti.js", "utf8");
  const FR  = JSON.parse(fs.readFileSync("lang/fr.json", "utf8"));

  t("câblage : selectionMulti.js est chargé par index.html", /src="js\/selectionMulti\.js"/.test(IDX));
  t("câblage : il est précaché", SW.indexOf('"./js/selectionMulti.js"') >= 0);
  t("🩸 câblage : chargé APRÈS convertirObjet.js (il l'interroge)",
    IDX.indexOf("js/convertirObjet.js") < IDX.indexOf("js/selectionMulti.js"));
  t("câblage : la modale de conversion ouvre le mode",
    /SelectionMulti\.ouvrir\(/.test(CV));
  t("câblage : et revient avec le lot", /ouvrir\(famille, obj, \{ lot: sel \}\)/.test(CV));
  t("câblage : le bouton d'entrée existe", /id="kta-convert-multi"/.test(CV));

  // 🩸 Classe du floater lue par _modeClicCarteActif() : sans elle, les popups d'annotation avalent le clic.
  t("🩸 câblage : le bandeau porte `kta-iti-floater`", /kta-iti-floater kta-selm-floater/.test(SM));
  // 🩸 Viser l'OBJET DE STYLE : un commentaire aux mêmes mots satisferait une recherche de chaîne.
  t("🩸 câblage : la surbrillance est NON interactive (sinon elle mange les clics)",
    /Object\.assign\(\{\}, SURBRILLANCE, \{ fill: false, interactive: false \}\)/.test(SM));
  t("🩸 câblage : le listener `click` est retiré à la fermeture",
    /map\.off\("click", _handler\)/.test(SM));
  t("câblage : le calque de surbrillance est retiré à la fermeture",
    /removeLayer\(_groupe\)/.test(SM));
  t("🎨 la surbrillance utilise l'accent d'interaction de la charte",
    SM.indexOf("#8cb4ff") >= 0);

  ["convert.selMulti", "convert.lotSource", "convert.lotBilan", "convert.histoireLot",
   "selm.compte", "selm.valider", "selm.annuler", "selm.tousDuType", "selm.ajoutes",
   "selm.aucunAjout", "selm.retire", "selm.rien", "selm.refusOuvert", "selm.refusFerme"
  ].forEach(function (k) {
    ["fr", "en", "es"].forEach(function (l) {
      const D = JSON.parse(fs.readFileSync("lang/" + l + ".json", "utf8"));
      t("i18n " + l + " : " + k, typeof D[k] === "string" && D[k].length > 0);
    });
  });
  t("le refus est EXPLIQUÉ, pas silencieux (les deux sens ont leur message)",
    /LIGNE/.test(FR["selm.refusOuvert"]) && /SURFACE/.test(FR["selm.refusFerme"]));
}

// ── 8. Sélection par zone et suppression en lot ──────
{
  const h = contexte();
  const SZ = h.ctx.KtaSelectionZone;
  t("API : KtaSelectionZone.dansZone / supprimerLot / confirmerEtSupprimer / commencer / terminer / abandonner",
    !!SZ && ["dansZone", "supprimerLot", "confirmerEtSupprimer", "commencer", "terminer", "abandonner"]
      .every((m) => typeof SZ[m] === "function"));
  h.ctx.APP_CONFIG.multiLevel = true;
  h.ctx.APP_CONFIG.activeLevel = 0;
  h.ctx.APP_CONFIG.imageHeight = 1000;
  const zone = carre(0, 0, 100);
  const dedans = { uid: "rd_in", type: "chemin", level: 0, points: ligne(10, 10, 50) };
  const cheval = { uid: "rd_cheval", type: "chemin", level: 0, points: ligne(80, 20, 50) };
  const autreNiv = { uid: "rd_niv", type: "chemin", level: -1, points: ligne(10, 30, 50) };
  const jonc = { uid: "rd_j", type: "jonction", fromLevel: 0, toLevel: -1, points: ligne(10, 40, 20) };
  const iti = { type: "itinerary", points: ligne(10, 50, 20) };
  const pil = { uid: "st_in", type: "pilier-1", level: 0, points: carre(20, 60, 10) };
  const eau = { uid: "zn_in", type: "eau", points: carre(60, 60, 10) };
  const pt = { uid: "pt_in", id: "P1", x: 50, y: 50, level: 0 };
  const ptDehors = { uid: "pt_out", id: "P2", x: 150, y: 50, level: 0 };
  h.R = [dedans, cheval, autreNiv, jonc, iti];
  h.S = [pil]; h.Z = [eau]; h.P = [pt, ptDehors];
  // Calques : un tracé dedans (compté), un à cheval (non), un d'un calque en « Modifier » (déjà en session), un rond
  // de jonction sans points ; un point dedans (compté).
  h.ctx._ktaDataPolylines = [
    { layerId: "c1", type: "chemin", level: 0, points: ligne(10, 90, 20) },
    { layerId: "c1", type: "chemin", level: 0, points: ligne(90, 90, 40) },
    { layerId: "c2", type: "chemin", level: 0, points: ligne(10, 80, 20) },
    { layerId: "c1", type: "jonction", level: 0 }
  ];
  h.ctx._ktaDataMarkers = [{ _ktaLayerId: "c1", _ktaLevel: 0, getLatLng: () => ({ lat: 1000 - 20, lng: 20 }) }];
  h.ctx.CalqueSession = { estRapatrie: (id) => id === "c2" };
  const r = SZ.dansZone(zone);
  const uids = r.items.map((i) => i.obj.uid).sort();
  t("zone : objets ENTIÈREMENT dedans pris (tracé, pilier, zone, point)",
    JSON.stringify(uids) === JSON.stringify(["pt_in", "rd_in", "st_in", "zn_in"]));
  t("🩸 zone : un objet À CHEVAL n'est pas pris", uids.indexOf("rd_cheval") < 0);
  t("🩸 zone : un objet d'un AUTRE niveau n'est pas pris", uids.indexOf("rd_niv") < 0);
  t("zone : ni jonction ni itinéraire", uids.indexOf("rd_j") < 0 && !r.items.some((i) => i.obj === iti));
  t("zone : objets de calque COMPTÉS (tracé + point dedans) ; à cheval et calque en Modifier exclus",
    r.calque.length === 2);
  t("zone : moins de 3 sommets = rien", SZ.dansZone(carre(0, 0, 10).slice(0, 2)).items.length === 0);

  const avant = h.journal.snap;
  const b = SZ.supprimerLot({ editorPoints: [pt], roads: [dedans], zones: [], structures: [pil] });
  t("suppression : 3 objets supprimés", b.supprimes === 3 && b.echecs === 0);
  t("🩸 suppression : UN instantané, UNE entrée ⏪",
    h.journal.snap === avant + 1 && h.journal.record.length === 1);
  t("🩸 suppression : une écriture par famille touchée, aucune pour les autres",
    h.journal.rendus.roads === 1 && h.journal.rendus.structures === 1 && h.journal.rendus.editorPoints === 1 &&
    h.journal.rendus.zones === undefined);
  t("suppression : les autres objets restent",
    h.R.length === 4 && h.P.length === 1 && h.P[0] === ptDehors && h.Z.length === 1 && h.S.length === 0);
  const b2 = SZ.supprimerLot({ roads: [dedans] });
  t("suppression : objet déjà parti = introuvable, rien écrit, rien à annuler",
    b2.supprimes === 0 && b2.echecs === 1 && h.journal.record.length === 1);
  h.ctx.ktaEditionRefusee = () => true;
  const b3 = SZ.supprimerLot({ roads: [cheval] });
  t("🔒 suppression : plan en lecture seule = rien", b3.supprimes === 0 && h.R.indexOf(cheval) >= 0);
  delete h.ctx.ktaEditionRefusee;
  const prep = SZ.preparer([{ famille: "roads", obj: jonc }, { famille: "roads", obj: iti },
    { famille: "roads", obj: cheval }]);
  t("suppression : jonction et itinéraire écartés même glissés dans le lot",
    prep.parFamille.roads.length === 1 && prep.parFamille.roads[0] === cheval);

  // Re-clic : un point sélectionné se vise (pour le retirer), jamais refusé pour son ouverture.
  const SM = h.ctx.SelectionMulti;
  const c = SM._choisir([{ famille: "editorPoints", obj: ptDehors }], 152, 50, true);
  t("visée : un POINT se vise, sans refus d'ouverture", vise(c).obj === ptDehors && !c.refus);
  const SRC = fs.readFileSync("js/selectionMulti.js", "utf8");
  t("câblage : ✅ Convertir ne passe que les convertibles", /const lot = _convertibles\(\);/.test(SRC));
  t("câblage : la fermeture rend la mesure ♦️ d'avant si une zone est en cours",
    /_zoneEnCours\(\)\) window\.KtaSelectionZone\.abandonner\(\)/.test(SRC));
  const IDX = fs.readFileSync("index.html", "utf8");
  t("câblage : selectionZone.js chargé après selectionMulti.js (géométrie partagée)",
    IDX.indexOf("js/selectionMulti.js") >= 0 && IDX.indexOf("js/selectionMulti.js") < IDX.indexOf("js/selectionZone.js"));
  t("câblage : selectionZone.js précaché", fs.readFileSync("sw.js", "utf8").indexOf('"./js/selectionZone.js"') >= 0);
  t("sans graine : ouvrirZone exposé, ✅ Convertir masqué sans modale qui attend le lot, tracé lancé d'emblée",
    typeof SM.ouvrirZone === "function" && /if \(ok && !_onValide\) ok\.style\.display = "none";/.test(SRC) &&
    /if \(!ouvrir\(null, null\)\) return false;[\s\S]{0,300}_commencerZone\(\);/.test(SRC));
  const ITF = fs.readFileSync("js/interface.js", "utf8");
  t("câblage : « ✏️ Par zone » dans les 3 modes « supprimer au clic », mode quitté, famille du mode cochée",
    /_boutonSuppParZone\(_suppTraceFloater, "roads", _desactiverModeSuppressionTrace\)/.test(ITF) &&
    /_boutonSuppParZone\(_suppZoneFloater, "zones", _desactiverModeSuppressionZone\)/.test(ITF) &&
    /_boutonSuppParZone\(_suppStructureFloater, "structures", _desactiverModeSuppressionStructure\)/.test(ITF) &&
    /quitterMode\(\);\s*\n?\s*if \(window\.SelectionMulti[^\n]*\n\s*window\.SelectionMulti\.ouvrirZone\(\{ familles: \[famille\] \}\)/.test(
      ITF.replace(/\r\n/g, "\n")));
  ["selm.supprimer", "ui.suppClic.parZone", "selm.suppr.refuseExtension", "selm.zone.bouton", "selm.zone.trace", "selm.zone.prendre", "selm.suppr.fam.editorPoints",
   "selm.suppr.fam.roads", "selm.suppr.fam.zones", "selm.suppr.fam.structures", "selm.suppr.photos",
   "selm.suppr.calques", "selm.suppr.ok", "selm.suppr.histoire", "selm.suppr.bilan"].forEach(function (k) {
    ["fr", "en", "es"].forEach(function (l) {
      const D = JSON.parse(fs.readFileSync("lang/" + l + ".json", "utf8"));
      t("i18n " + l + " : " + k, typeof D[k] === "string" && D[k].length > 0);
    });
  });
}

// ── 8 bis. Zone = niveaux VISIBLES, règle du clic (une seule définition) ──────
{
  const h = contexte();
  const SZ = h.ctx.KtaSelectionZone;
  // poiJonction.js > ktaNiveauxObjet, réduit à ce que la règle lit (niveaux d'une zone, sinon son niveau).
  h.ctx.ktaNiveauxObjet = (o) => Array.isArray(o.niveaux) ? o.niveaux.slice() : [Number.isInteger(o.level) ? o.level : 0];
  Object.assign(h.ctx.APP_CONFIG, { multiLevel: true, activeLevel: 0, visibleLevels: [0, 1] });
  const zone = carre(0, 0, 100);
  const n0 = { uid: "rd_n0", type: "chemin", level: 0, points: ligne(10, 10, 50) };
  const n1 = { uid: "rd_n1", type: "chemin", level: 1, points: ligne(10, 20, 50) };
  const n1Cheval = { uid: "rd_n1c", type: "chemin", level: 1, points: ligne(80, 30, 50) };
  const nMasque = { uid: "rd_m", type: "chemin", level: -1, points: ligne(10, 40, 50) };
  const pil1 = { uid: "st_n1", type: "pilier-1", level: 1, points: carre(20, 60, 10) };
  const zMulti = { uid: "zn_m", type: "eau", level: -1, niveaux: [-1, 1], points: carre(60, 60, 10) };
  const zMasquee = { uid: "zn_x", type: "eau", level: -1, niveaux: [-1, 2], points: carre(40, 60, 10) };
  const pt1 = { uid: "pt_n1", id: "P", x: 50, y: 50, level: 1 };
  const joncVis = { uid: "rd_jv", type: "jonction", fromLevel: 1, toLevel: 2, points: ligne(10, 80, 20) };
  const joncMasq = { uid: "rd_jm", type: "jonction", fromLevel: -1, toLevel: 2, points: ligne(10, 85, 20) };
  h.R = [n0, n1, n1Cheval, nMasque, joncVis, joncMasq];
  h.S = [pil1]; h.Z = [zMulti, zMasquee]; h.P = [pt1];
  h.ctx._ktaDataPolylines = [
    { layerId: "c1", type: "chemin", level: 1, points: ligne(10, 90, 20) },
    { layerId: "c1", type: "chemin", level: -1, points: ligne(30, 90, 20) }
  ];
  h.ctx._ktaDataMarkers = [
    { _ktaLayerId: "c1", _ktaLevel: 1, getLatLng: () => ({ lat: 1000 - 20, lng: 20 }) },
    { _ktaLayerId: "c1", _ktaLevel: -1, getLatLng: () => ({ lat: 1000 - 25, lng: 25 }) }
  ];
  const r = SZ.dansZone(zone);
  const uids = r.items.map((i) => i.obj.uid).sort();
  t("🩸 zone : un objet d'un niveau VISIBLE autre que l'actif est pris (tracé, pilier, point)",
    ["rd_n1", "st_n1", "pt_n1"].every((u) => uids.indexOf(u) >= 0));
  t("zone : l'objet du niveau actif reste pris", uids.indexOf("rd_n0") >= 0);
  t("🩸 zone : un objet d'un niveau MASQUÉ n'est pas pris", uids.indexOf("rd_m") < 0);
  t("zone : à cheval sur un niveau visible = pas pris", uids.indexOf("rd_n1c") < 0);
  t("zone sur plusieurs niveaux : prise si l'un des siens est visible, sinon non",
    uids.indexOf("zn_m") >= 0 && uids.indexOf("zn_x") < 0);
  t("jonction comptée si l'un de ses bouts est visible, jamais dans le lot",
    r.jonctions.length === 1 && r.jonctions[0] === joncVis && !r.items.some((i) => i.obj.type === "jonction"));
  t("calque : seuls ses objets des niveaux visibles sont comptés", r.calque.length === 2);
  h.ctx.APP_CONFIG.visibleLevels = [0];
  const r2 = SZ.dansZone(zone).items.map((i) => i.obj.uid);
  t("🩸 zone : niveau 1 masqué → ses objets ne sont plus pris",
    JSON.stringify(r2) === JSON.stringify(["rd_n0"]));
  h.ctx.APP_CONFIG.multiLevel = false;
  t("plan à un niveau : tout ce qui est entièrement dedans, quel que soit son champ niveau",
    SZ.dansZone(zone).items.length === 7);
  const SMSRC = fs.readFileSync("js/selectionMulti.js", "utf8");
  const SZSRC = fs.readFileSync("js/selectionZone.js", "utf8");
  t("🩸 règle partagée : selectionMulti.js expose window.ktaNiveauVisible = _niveauVisible (clic et Tous du type)",
    /window\.ktaNiveauVisible = _niveauVisible;/.test(SMSRC) &&
    /EXCLUS\[obj\.type\] \|\| !_niveauVisible\(obj\)/.test(SMSRC) && /if \(!_niveauVisible\(obj\)\) return;/.test(SMSRC));
  // Corps de dansZone et de ses aides de niveau (jusqu'au dessin de la zone), commentaires ôtés.
  const corps = SZSRC.slice(SZSRC.indexOf("function _visible("), SZSRC.indexOf("// ── Dessin de la zone"))
    .replace(/^\s*\/\/.*$/gm, "");
  t("🩸 règle partagée : selectionZone.js la relit, sans copie de la règle de niveau",
    /window\.ktaNiveauVisible\(obj\)/.test(corps) && /function dansZone\(/.test(corps) &&
    !/activeLevel|visibleLevels|ktaNiveauxObjet|fromLevel|toLevel/.test(corps));
}

// ── 9. Niveau en lot (🏗️ Niveau du bandeau) ──────
{
  const h = contexte();
  vm.runInContext(fs.readFileSync("js/poiJonction.js", "utf8"), h.ctx, { filename: "poiJonction.js" });
  const SZ = h.ctx.KtaSelectionZone;
  t("API : KtaSelectionZone.niveauLot / confirmerEtChangerNiveau, KtaConvertir.poserNiveau",
    typeof SZ.niveauLot === "function" && typeof SZ.confirmerEtChangerNiveau === "function" &&
    typeof h.ctx.KtaConvertir.poserNiveau === "function");
  Object.assign(h.ctx.APP_CONFIG, { multiLevel: true, activeLevel: 0, visibleLevels: [0], availableLevels: [-1, 0] });
  let touches = 0, graphe = 0;
  h.ctx.KtaUid = { touch: (o) => { touches++; o.updatedAt = 1; return o; } };
  h.ctx.RoadGraph = { invalidate: () => { graphe++; } };
  const tr = { uid: "rd_a", type: "chemin", level: 0, points: ligne(0, 0, 50) };
  const jonc = { uid: "rd_j", type: "jonction", fromLevel: 0, toLevel: -1, points: ligne(0, 10, 20) };
  const zMulti = { uid: "zn_m", type: "eau", level: 0, niveaux: [0, 1], points: carre(0, 0, 10) };
  const pil = { uid: "st_a", type: "pilier-1", level: -1, points: carre(30, 30, 5) };
  const pt = { uid: "pt_a", id: "A", x: 5, y: 5, level: 0 };
  const poiJ = { uid: "pt_j", id: "J", x: 6, y: 6, level: 0, niveaux: [0, -1], tags: ["jes"] };
  h.R = [tr, jonc]; h.Z = [zMulti]; h.S = [pil]; h.P = [pt, poiJ];
  const prep = SZ.preparer([{ famille: "roads", obj: tr }, { famille: "roads", obj: jonc },
    { famille: "editorPoints", obj: poiJ }, { famille: "editorPoints", obj: pt }], true);
  t("🩸 niveau : jonction (tracé) et POI jonction écartés du lot ET comptés",
    prep.jonctions === 2 && prep.parFamille.roads.length === 1 && prep.parFamille.editorPoints.length === 1);
  const zoneSel = SZ.dansZone(carre(-1, -1, 100));
  t("niveau : une zone dessinée rend ses jonctions à part (comptées, jamais dans le lot)",
    zoneSel.jonctions.length === 2 && !zoneSel.items.some((i) => i.obj === jonc || i.obj === poiJ));

  const snap0 = h.journal.snap, rec0 = h.journal.record.length;
  const b = SZ.niveauLot({ editorPoints: [pt], roads: [tr, jonc], zones: [zMulti], structures: [pil] }, -1);
  t("niveau : tout le lot passe au niveau choisi (points compris)",
    tr.level === -1 && pt.level === -1 && zMulti.level === -1 && b.changes === 3);
  t("niveau : un objet déjà au niveau est sauté (ni échec, ni écriture)", b.deja === 1 && pil.level === -1);
  t("🩸 niveau : une jonction glissée dans le lot n'est pas touchée",
    jonc.level === undefined && jonc.fromLevel === 0 && jonc.toLevel === -1 && b.echecs === 1);
  t("🩸 niveau : zone sur plusieurs niveaux = seul son niveau d'origine remplacé (les autres restent)",
    JSON.stringify(zMulti.niveaux) === JSON.stringify([-1, 1]));
  t("🩸 niveau : UN instantané, UNE entrée ⏪",
    h.journal.snap === snap0 + 1 && h.journal.record.length === rec0 + 1);
  t("niveau : une écriture par famille touchée, aucune pour les autres",
    h.journal.rendus.roads === 1 && h.journal.rendus.zones === 1 && h.journal.rendus.editorPoints === 1 &&
    h.journal.rendus.structures === undefined);
  t("niveau : KtaUid.touch sur chaque objet changé (la synchro voit partir), graphe invalidé",
    touches === 3 && graphe === 1);
  const b2 = SZ.niveauLot({ roads: [tr] }, -1);
  t("niveau : rien à changer = rien écrit, rien à annuler",
    b2.changes === 0 && h.journal.record.length === rec0 + 1);
  h.ctx.ktaEditionRefusee = () => true;
  const b3 = SZ.niveauLot({ roads: [tr] }, 0);
  t("🔒 niveau : plan en lecture seule = rien", b3.changes === 0 && tr.level === -1);
  delete h.ctx.ktaEditionRefusee;

  // Fenêtre : objets de calque et jonctions annoncés, liste des niveaux de la fiche, bouton qui compte.
  let msg = null, optsVus = null;
  h.ctx.ktaOptionsNiveauHtml = () => '<option value="-1">-1</option><option value="0" selected>0</option>';
  h.ctx.ktaEsc = (s) => String(s);
  h.ctx.document.querySelectorAll = () => [];
  h.ctx.ktaConfirm = (m, o) => { msg = m; optsVus = o; return Promise.resolve(false); };
  SZ.confirmerEtChangerNiveau([{ famille: "roads", obj: tr }, { famille: "roads", obj: jonc }], 4, 1);
  t("fenêtre : la liste des niveaux du plan est dans le message (ktaConfirm, pas de popup native)",
    typeof msg === "string" && /data-kta-selm-niv/.test(msg) && /<option value="-1">/.test(msg));
  t("fenêtre : jonctions comptées (lot + zone) et objets de calque annoncés",
    /selm\.niveau\.jonctions:\{"n":2\}/.test(msg) && /selm\.niveau\.calques:\{"n":4\}/.test(msg));
  t("fenêtre : une case par famille", (String(msg).match(/data-kta-selm-niv-fam="/g) || []).length === 4);
  t("fenêtre : le bouton compte les objets qui changent (le tracé au niveau -1, cible 0 → 1)",
    !!optsVus && /selm\.niveau\.ok:\{"n":1\}/.test(optsVus.okLabel));
  h.ctx.APP_CONFIG.multiLevel = false;
  h.ctx.ktaOptionsNiveauHtml = () => "";
  msg = null;
  SZ.confirmerEtChangerNiveau([{ famille: "roads", obj: tr }], 0, 0);
  t("fenêtre : plan à un niveau = aucune fenêtre", msg === null);

  const SRC = fs.readFileSync("js/selectionMulti.js", "utf8").replace(/\r\n/g, "\n");
  t("câblage : bouton 🏗️ Niveau dans le bandeau, à côté de 🗑️ Supprimer",
    /id="kta-selm-niveau"[^\n]*\n[^\n]*id="kta-selm-suppr"/.test(SRC));
  t("câblage : jonctions et objets de calque des zones passés à la fenêtre",
    /confirmerEtChangerNiveau\(_sel\.slice\(\), _calque\.length, _jonctions\.length/.test(SRC));
  const SZSRC = fs.readFileSync("js/selectionZone.js", "utf8");
  t("🩸 câblage : le niveau se pose par KtaConvertir.poserNiveau (règle unique, pas de copie)",
    /CV\.poserNiveau\(cible, niveau\)/.test(SZSRC) && !/\.niveaux\.filter/.test(SZSRC));
  ["selm.niveau.bouton", "selm.niveau.titre", "selm.niveau.question", "selm.niveau.jonctions", "selm.niveau.calques",
   "selm.niveau.multi", "selm.niveau.annuler", "selm.niveau.ok", "selm.niveau.histoire", "selm.niveau.bilan",
   "selm.niveau.rien"].forEach(function (k) {
    ["fr", "en", "es"].forEach(function (l) {
      const D = JSON.parse(fs.readFileSync("lang/" + l + ".json", "utf8"));
      t("i18n " + l + " : " + k, typeof D[k] === "string" && D[k].length > 0);
    });
  });
}

// ── 9 bis. ⏪ / ⏩ du niveau en lot : la liaison du portail suit (vrai historique) ──────
{
  const h = contexte();
  delete h.ctx.HistoryManager;
  h.ctx.document.addEventListener = () => {};   // raccourcis clavier de historyManager.js, sans objet ici
  vm.runInContext(fs.readFileSync("js/historyManager.js", "utf8"), h.ctx, { filename: "js/historyManager.js" });
  const SZ = h.ctx.KtaSelectionZone, HM = h.ctx.HistoryManager;
  Object.assign(h.ctx.APP_CONFIG, { multiLevel: true, activeLevel: 0, visibleLevels: [0], availableLevels: [-1, 0] });
  h.ctx._currentLoadedPlanId = "plan_a";
  // Liaison factice : un côté par point, au niveau que le dernier geste lui a écrit (onPointLevelChanged).
  const cote = { pt_p: 0 }, appels = [];
  h.ctx.InterPlanLinks = {
    onPointLevelChanged: (planId, o) => {
      appels.push(planId + ":" + o.uid);
      if (o.uid in cote) cote[o.uid] = o.level || 0;
    }
  };
  h.P = [{ uid: "pt_p", id: "P", x: 5, y: 5, level: 0 }, { uid: "pt_q", id: "Q", x: 9, y: 9, level: -1 }];
  SZ.niveauLot({ editorPoints: [h.P[0]] }, -1);
  t("niveau en lot : la liaison du portail suit le point (-1)", cote.pt_p === -1);
  appels.length = 0;
  HM.undo();
  t("🩸 ⏪ du niveau en lot : point ET liaison remis à l'ancien niveau",
    h.P[0].level === 0 && cote.pt_p === 0);
  t("⏪ : seul le point dont le niveau a changé repasse par la liaison (planId courant)",
    appels.length === 1 && appels[0] === "plan_a:pt_p");
  HM.redo();
  t("⏩ : point et liaison reviennent au niveau choisi", h.P[0].level === -1 && cote.pt_p === -1);
  const SRC = fs.readFileSync("js/historyManager.js", "utf8");
  t("câblage : undo ET redo appellent _liaisonsSuivent",
    (SRC.match(/_liaisonsSuivent\(currentState\)/g) || []).length === 2);
}

console.log(ko === 0 ? "\n🎉 sélection multiple + conversion en lot : tout passe" : "\n⚠️ " + ko + " echec(s)");
process.exit(ko === 0 ? 0 : 1);
