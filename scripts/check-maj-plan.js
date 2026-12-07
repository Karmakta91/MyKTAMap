#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// check-maj-plan.js — BLOQUANT (pré-commit) : assistant « Mettre à jour le plan » (js/majPlan.js)
// =====================================================================
// Le VRAI code tourne dans un `vm` : regroupement des objets (une étiquette / un type = un groupe, un objet dans
// un seul calque), construction des fichiers (remplacement des tableaux VIDES compris, autres champs gardés,
// objets versés datés de l'assistant), retrait de session (CalqueSession.retirerIntegres : trace sous la date
// du fichier, objet retouché depuis gardé, copies marquées jamais touchées), tuiles V2 reprises d'un plan rouvert et
// refus d'une image réduite par le navigateur. Le câblage est lu sur les fichiers.
// 🔒 Ne doit jamais arriver : une trace de suppression qui détruirait un objet du fichier à une fusion de calques ;
// un objet versé dans deux calques ; l'assistant ouvert en lecture seule ou sans le droit d'exporter tout le plan.
// Doc : docs/architecture/plans-loader.md (§ Mettre à jour le plan).
// =====================================================================
"use strict";

const fs = require("fs"), vm = require("vm");

let ko = 0;
const t = (n, c) => { console.log((c ? "✅" : "❌") + " " + n); if (!c) ko++; };
const lire = (f) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");

// ── 1. majPlan.js : fonctions pures ──────
const ctxMP = { console: { log() {}, warn() {} }, I18n: { t: (k) => k }, ktaEsc: (s) => String(s) };
ctxMP.window = ctxMP;
vm.createContext(ctxMP);
vm.runInContext(lire("js/majPlan.js"), ctxMP, { filename: "majPlan.js" });
const I = ctxMP.MajPlan && ctxMP.MajPlan._interne;
t("API : MajPlan.ouvrir et _interne.{grouper, slug, construire, libelleGroupe}", !!I && typeof ctxMP.MajPlan.ouvrir === "function" &&
  ["grouper", "slug", "construire", "libelleGroupe"].every((k) => typeof I[k] === "function"));

{
  const cand = {
    editorPoints: [{ uid: "pt_1", tags: ["pa", "info"] }, { uid: "pt_2", tags: ["pa"] }, { uid: "pt_3", tags: [] }],
    roads: [{ uid: "rd_1", type: "principal" }, { uid: "rd_2", type: "cust-x" }, { uid: "rd_3", type: "principal" }],
    zones: [{ uid: "zn_1", type: "eau" }], structures: []
  };
  const g = I.grouper(cand);
  const cle = g.map((x) => x.cle);
  t("groupes : points par PREMIÈRE étiquette, « sans étiquette » à part, tracés par type (custom compris)",
    JSON.stringify(cle) === JSON.stringify(["editorPoints|", "editorPoints|pa", "roads|cust-x", "roads|principal", "zones|eau"]));
  const total = g.reduce((s, x) => s + x.objets.length, 0);
  t("🩸 un objet n'est que dans UN groupe (point à deux étiquettes compris)", total === 7);
}
{
  // Un type perso se nomme par son entrée de légende (getLabel rend l'identifiant brut), un type intégré par getLabel.
  ctxMP.LegendCustomization = {
    findCustomEntry: (id) => (id === "cust-x" ? { id: "cust-x", label: "Métro fictif" } : null),
    getLabel: (cat, cle) => (cle === "principal" ? "Galerie principale" : cle)
  };
  t("groupe d'un type perso : nom de la légende, pas « cust-… »",
    I.libelleGroupe({ famille: "roads", type: "cust-x", objets: [] }) === "Métro fictif");
  t("groupe d'un type intégré : libellé de getLabel",
    I.libelleGroupe({ famille: "roads", type: "principal", objets: [] }) === "Galerie principale");
  delete ctxMP.LegendCustomization;
}
{
  const pris = new Set(["editor", "galeries"]);
  t("slug : minuscules sans accent, caractères sûrs", I.slug("Galeries Été 2", new Set()) === "galeries_ete_2");
  t("slug : unique (suffixe)", I.slug("Galeries", pris) === "galeries_2");
  t("slug : jamais « editor », jamais vide", I.slug("editor", new Set()) === "calque" && I.slug("!!!", new Set()) === "calque");
}
{
  const T = 1760000000000;
  const r = I.construire({
    T: T,
    calques: [{ id: "sig", label: "SIG", base: { type: "sig", version: 1, customLegend: { a: 1 }, editorPoints: [{ uid: "old" }],
                roads: [{ uid: "ancien" }], zones: [{ uid: "zz" }] },
                copies: { data: [{ uid: "pt_c" }], roads: [{ uid: "rd_c" }], zones: [], structures: [] } }],
    groupes: [
      { famille: "roads", objets: [{ uid: "rd_m", type: "principal", updatedAt: 5 }], cible: { id: "sig", label: "SIG" } },
      { famille: "editorPoints", objets: [{ uid: "pt_m", tags: ["pa"] }], cible: { id: "neuf", label: "Neuf", nouveau: true } },
      { famille: "zones", objets: [{ uid: "zn_m" }], cible: { id: "autre", label: "Autre", base: { zones: [{ uid: "z0" }] } } }
    ]
  });
  const sig = r.calques.find((c) => c.id === "sig"), neuf = r.calques.find((c) => c.id === "neuf");
  const autre = r.calques.find((c) => c.id === "autre");
  t("remplacement : les tableaux de la copie remplacent ceux du fichier, VIDES compris (zones supprimées)",
    sig && sig.payload.zones.length === 0 && sig.payload.data.length === 1 && sig.payload.data[0].uid === "pt_c");
  t("remplacement : les autres champs du fichier d'origine restent (type, légende…), `editorPoints` retiré",
    sig.payload.type === "sig" && sig.payload.customLegend && sig.payload.customLegend.a === 1 && !("editorPoints" in sig.payload));
  t("objets versés ajoutés APRÈS la copie, datés de l'assistant (updatedAt = T)",
    sig.payload.roads.length === 2 && sig.payload.roads[1].uid === "rd_m" && sig.payload.roads[1].updatedAt === T);
  t("nouveau calque : marqué nouveau, objets dedans", neuf && neuf.nouveau === true && neuf.payload.data.length === 1);
  t("calque existant non remplacé : ses objets d'origine restent, les versés s'ajoutent",
    autre && autre.payload.zones.length === 2 && autre.payload.zones[0].uid === "z0");
  t("uids versés listés (pour le retrait de session), copies exclues",
    JSON.stringify(r.uids.slice().sort()) === JSON.stringify(["pt_m", "rd_m", "zn_m"]));
}

// ── 2. CalqueSession.retirerIntegres ──────
{
  const etat = {
    editorPoints: [{ uid: "pt_m", updatedAt: 100 }, { uid: "pt_tard", updatedAt: 2000 }, { uid: "pt_autre", updatedAt: 1 }],
    roads: [{ uid: "rd_c", _srcCalque: "sig", updatedAt: 10 }], zones: [], structures: []
  };
  const traces = [];
  const ctx = {
    console: { log() {}, warn() {} }, Promise, JSON, Array, Object, String, Number, Set, Map, Date,
    getEditorPoints: () => etat.editorPoints, setEditorPoints: (a) => { etat.editorPoints = a; },
    getRoads: () => etat.roads, setRoads: (a) => { etat.roads = a; },
    getZones: () => etat.zones, setZones: (a) => { etat.zones = a; },
    getStructures: () => etat.structures, setStructures: (a) => { etat.structures = a; },
    KtaUid: { tombstone: (u, d) => traces.push({ u, d }) },
    I18n: { t: (k) => k }
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(lire("js/calqueSession.js"), ctx, { filename: "calqueSession.js" });
  const CS = ctx.CalqueSession;
  const r = CS.retirerIntegres(["pt_m", "pt_tard", "rd_c"], 1000);
  t("retrait : l'objet versé quitte la session", r.ok && !etat.editorPoints.some((o) => o.uid === "pt_m"));
  t("🔒 trace posée à T - 1 : plus ancienne que l'objet du fichier (daté T), il gagne toute fusion",
    traces.length === 1 && traces[0].u === "pt_m" && traces[0].d === 999);
  t("objet retouché APRÈS la génération : gardé (sa retouche n'est pas dans le fichier), compté",
    r.gardes === 1 && etat.editorPoints.some((o) => o.uid === "pt_tard"));
  t("🩸 copie marquée d'un calque : jamais retirée ici (la restitution s'en charge)", etat.roads.length === 1);
  t("objet non choisi : intact", etat.editorPoints.some((o) => o.uid === "pt_autre"));
  t("date absente ou invalide : refus", CS.retirerIntegres(["pt_autre"], NaN).ok === false);
  ctx.ktaEditionRefusee = () => true;
  t("🔒 lecture seule : refus", CS.retirerIntegres(["pt_autre"], 5000).code === "lectureSeule");
  t("contenuCalque : exposé, refuse un calque qui n'est pas en modification", CS.contenuCalque("x").code === "pasRapatrie");
}

// ── 3. Câblage ──────
{
  const MP = lire("js/majPlan.js"), GEN = lire("js/createConf.js"), IDX = lire("index.html"), SW = lire("sw.js");
  const IF = lire("js/interface.js"), FP = lire("js/filterPanel.js"), SE = lire("js/sessionExporter.js");
  const MAIN = lire("js/main.js");
  t("chargé par index.html APRÈS createConf.js, précaché par sw.js",
    IDX.indexOf('src="js/majPlan.js"') > IDX.indexOf('src="js/createConf.js"') && SW.indexOf('"./js/majPlan.js"') >= 0);
  t("🔒 entrée refusée en lecture seule et sans export complet du plan (jamais limitePermise)",
    /function ouvrir\(\)[\s\S]{0,400}ktaEditionRefusee\(\)[\s\S]{0,200}ktaExportPlanRefuse\(\)/.test(MP) &&
    MP.indexOf("limitePermise") < 0);
  t("tuile dans ⬆️ Exporter (section Plan)", /titreCle: "export\.lanceur\.majPlan", section: "plan"[\s\S]{0,120}MajPlan\.ouvrir\(\)/.test(IF) &&
    /cle: "plan",\s+titreCle: "export\.lanceur\.sectionPlan"/.test(IF));
  t("raccourci en tête des calques (≡ Filtres), absent en lecture seule, branché au clic",
    /window\.MajPlan && CS && !lectureSeule[\s\S]{0,200}data-maj-plan/.test(FP) && /matches\('\[data-maj-plan\]'\)[\s\S]{0,120}MajPlan\.ouvrir\(\)/.test(FP));
  t("Générateur : ktaGenerateurMaj ouvre en mode Modifier sur le ZIP, puis applique les calques",
    /window\.ktaGenerateurMaj = async function/.test(GEN) && /_plannerMode = "modifier";\s+await _chargerZipModifier\(opts\.zip\)/.test(GEN) &&
    /if \(_plannerMaj\) _appliquerMaj\(\);/.test(GEN));
  t("Générateur : fichier de la ligne choisi à la main > fichier de l'assistant > fichier d'origine > <id>.json",
    /_getFile\(lid \+ "_file", null\) \|\| item\._ktaFichierMaj \|\|[\s\S]{0,120}item\.dataset\.ktaFichier[\s\S]{0,80}_getFile\(null, dlId \+ "\.json"\)/.test(GEN));
  t("Générateur : état de mise à jour remis à zéro à chaque ouverture", /_plannerMode       = "nouveau";\s+_plannerMaj        = null;/.test(GEN));
  t("légende des types versés : même sous-ensemble que la conversion, anciens tags du plan rendus modifiables compris",
    /window\.ktaLegendePourCalque = function\(payload, idsIcones\) \{ return _legendePourPayload\(payload \|\| \{\}, idsIcones\)/.test(SE) &&
    /ktaLegendePourCalque\(tout, iconesPlan\)/.test(MP));
  t("plan local : remplacement sous le MÊME id (session, calage, photos restent attachés), retrait proposé AVANT",
    /if \(avant\) await _proposerNettoyage\(etat, false\);[\s\S]{0,500}chargerZipFichier\(fichier, [\s\S]{0,80}\{ planId: entree\.id, storeBlob: true/.test(MP));
  {
    const SPj = lire("js/sessionPersist.js");
    t("🩸 remplacement : nouveau nom déclaré et fenêtre de session retenue (plan fermé) AVANT le chargement, " +
      "libérée dans un finally (sinon « Session précédente restaurée » annonce les objets que le retrait enlève)",
      /SP\.renommerSession\(etat\.planId, etat\.nom\);\s+if \(!avant\) SP\.retenirModale\(etat\.planId\);[\s\S]{0,200}chargerZipFichier\(/.test(MP) &&
      /\} finally \{\s+if \(contrat\) SP\.libererModale\(\);/.test(MP) && /etat\.nom = \(infos && infos\.nom\)/.test(MP));
    t("🔒 session : retenue et renommage valables pour la seule ouverture suivante (consommés par onPlanLoaded) ; " +
      "un autre nom n'est accepté que s'il est celui déclaré pour CE plan",
      /_retenue = null; _modaleRetenue = null; _renommage = null;\s+_migrerAncienSlotUniqueSiBesoin|const retenir = [^\n]+\n[^\n]+\n\s+_retenue = null; _modaleRetenue = null; _renommage = null;/.test(SPj) &&
      /_renommage\.planId === _currentPlanId/.test(SPj) &&
      /const renomme = !nameMatch && !!renom && _normNomPlan\(renom\) === _normNomPlan\(currentName\);/.test(SPj));
  }
  t("🩸 plan fermé par le Générateur : retrait APRÈS la réouverture (la session d'un plan fermé ne s'enregistre plus)",
    /function _planOuvert\(etat\) \{\s+return !etat\.planFerme/.test(MP) &&
    (MP.match(/if \(!avant && window\._currentLoadedPlanId === etat\.planId\) await _proposerNettoyage/g) || []).length === 2 &&
    /etat\.planFerme = !!\(infos && infos\.planFerme\)/.test(MP));
  t("tuilage V2 : plan affiché fermé APRÈS confirmation (refus = rien de généré), photos lues par l'id relevé avant",
    /const planIdPhotos = window\._currentLoadedPlanId \|\| null;[\s\S]{0,200}const planFerme = tilingV2On \? await _fermerPlanAvantTuilage\(\) : false;\s+if \(planFerme === null\) return;/.test(GEN) &&
    /getAllPhotosForPlan\(planIdPhotos\)/.test(GEN) &&
    /ktaConfirm\(window\.I18n\.t\("gen\.fermerPlan\.texte"\)[\s\S]{0,300}if \(!ok\) return null;/.test(GEN) &&
    /maj\.onZip\(blob, nomZip, \{ nom: name, version: version, planFerme: planFerme \}\)/.test(GEN));
  t("fermeture = retour à l'accueil, qui démonte la carte comme un changement de plan (session enregistrée)",
    /function ktaFermerPlanPourMemoire\(\) \{[\s\S]{0,400}window\.map instanceof window\.L\.Map[\s\S]{0,120}afficherLoader\(\);/.test(MAIN) &&
    /function afficherLoader\(\) \{[\s\S]{0,1200}window\.map instanceof window\.L\.Map\) \{\s+_libererRessourcesPlanPrecedent\("accueil"\);/.test(MAIN) &&
    /window\.ktaFermerPlanPourMemoire = ktaFermerPlanPourMemoire;/.test(MAIN));
  t("tuiles rangées sans recompression (STORE)", /const TUILE_ZIP_OPTS = \{ compression: "STORE" \};/.test(GEN) &&
    (GEN.match(/fmt\.ext, (?:_tuileUnieBuf|arrBuf), TUILE_ZIP_OPTS\)/g) || []).length === 2);
  t("remplacement raté : le ZIP part en téléchargement (rien de perdu)", /catch \(er\) \{[\s\S]{0,120}_telecharger\(blob, nomZip\)/.test(MP));
  t("assistant : « Publier la nouvelle version » seulement si versionAutorisee, envoi par la prise publierVersion",
    /X\.versionAutorisee\(etat\.planId\)/.test(MP) && /window\.KtaExtensions\.publierVersion\(\{ planId: etat\.planId/.test(MP));
  t("assistant : jamais publierPlan (un nouveau plan serait un doublon, pas une version)", MP.indexOf("publierPlan") < 0);
  t("Générateur en mise à jour : la suite revient à l'assistant AVANT le téléchargement et « Publier »",
    /if \(_plannerMaj && typeof _plannerMaj\.onZip === "function"\) \{[\s\S]{0,400}return;\s*\}[\s\S]*aPrise\("publierPlan"\)/.test(GEN));
  t("retrait : restitution des calques versés + retirerIntegres daté de l'assistant",
    /CS\.restituer\(id\)/.test(MP) && /CS\.retirerIntegres\(etat\.uids, etat\.T\)/.test(MP));
}

// ── 4. Échelle recalibrée dans l'app reprise par le Générateur ──────
// 🩸 Sans elle, le nouveau ZIP repartait avec l'ancienne échelle (et une autre version perdait la recalibration).
{
  const GEN = lire("js/createConf.js");
  const MP = lire("js/majPlan.js");
  const i = GEN.indexOf("function _appliquerEchelleRecalibree(");
  const j = i >= 0 ? GEN.indexOf("\n}\n", i) : -1;
  t("Générateur : _appliquerEchelleRecalibree présente", i >= 0 && j > i);
  const essai = function (champ, recal, planId) {
    const els = { pl_scale: { value: String(champ) }, pl_scale_recal: { textContent: "", style: { display: "none" } } };
    const ctx = {
      document: { getElementById: function (id) { return els[id] || null; } },
      window: { getPlanScale: function (id) { return id === "p1" ? recal : null; },
                I18n: { t: function (k, p) { return k + ":" + p.recal + "/" + p.plan; } } }
    };
    ctx.window.document = ctx.document;
    vm.createContext(ctx);
    vm.runInContext("const window = this.window; const document = this.document;" + GEN.slice(i, j + 2) +
      "\nthis.r = _appliquerEchelleRecalibree(" + JSON.stringify(planId) + ");", ctx);
    return { r: ctx.r, champ: String(els.pl_scale.value), note: els.pl_scale_recal.style.display };
  };
  const a = essai(4.9, 5.2349, "p1");
  t("échelle recalibrée ≠ ZIP : le champ prend la recalibrée (3 décimales) et on le dit",
    a.champ === "5.235" && /echelleRecalibree:5\.235\/4\.9/.test(a.r) && a.note === "");
  const b = essai(5.2, 5.2, "p1"), c = essai(4.9, null, "p1");
  t("même échelle : rien ne change, rien n'est dit", b.r === "" && b.champ === "5.2");
  t("pas de recalibration pour ce plan : champ du ZIP gardé", c.r === "" && c.champ === "4.9");
  t("sans id de plan : rien (jamais l'échelle d'un autre plan)", essai(4.9, 5.2, null).r === "");
  t("câblage : l'assistant passe l'id du plan, _appliquerMaj applique l'échelle",
    /ktaGenerateurMaj\(\{\s*planId: entree\.id/.test(MP) && /_appliquerEchelleRecalibree\(maj\.planId\)/.test(GEN));
}

// ── 5. Plan V2 : tuiles du ZIP reprises (image inchangée), image réduite par le navigateur refusée ──────
// 🩸 Un téléphone à court de mémoire décode un grand JPEG à 6/8 en mentant sur naturalWidth : retuilé, le plan sortait
// à 75 %, ses calques hors de l'image. Checkup navigateur : scripts/smoke/checkup-maj-tuiles-reprises.js.
{
  const GEN = lire("js/createConf.js");
  const DET = lire("js/detectionGenerateur.js");
  const corps = function (nom) {
    let i = GEN.indexOf("function " + nom + "(");
    if (i >= 6 && GEN.slice(i - 6, i) === "async ") i -= 6;
    const j = i >= 0 ? GEN.indexOf("\n}\n", i) : -1;
    return (i >= 0 && j > i) ? GEN.slice(i, j + 2) : "";
  };
  const noms = ["_lireDimensionsEntete", "_tuilesAttendues", "_sourceTuilesV2", "_tuilesReprisables", "_imageReduite"];
  const sources = noms.map(corps);
  t("Générateur : " + noms.join(", ") + " présentes", sources.every(Boolean));
  const ctx = {
    console: { log() {}, warn() {} },
    window: { ktaTileExt: (m) => (m && m.format === "png" ? "png" : "jpg") },
    _plannerMode: "modifier", _plannerRepere: { w: 3000, h: 2000, rognage: null }, _plannerTuilesSource: null,
    _choisie: null
  };
  vm.createContext(ctx);
  vm.runInContext("var window = this.window; function _getFile() { return this._choisie || null; }\n" +
    sources.join("\n") + "\nthis.f = { _tuilesAttendues, _sourceTuilesV2, _tuilesReprisables, _imageReduite };", ctx);
  const F = ctx.f;
  const til = { version: 2, tileSize: 512, format: "jpeg", minNativeZoom: -3, maxNativeZoom: 0 };
  const att = F._tuilesAttendues(3000, 2000, til);
  t("tuiles attendues : même découpe que le tuilage (24 + 6 + 2 + 1 pour 3000 × 2000, rangées en y négatif)",
    !!att && att.length === 33 && att.indexOf("data/tiles/z0/x5_y-4.jpg") >= 0 &&
    att.indexOf("data/tiles/z-3/x0_y-1.jpg") >= 0 && att.indexOf("data/tiles/z0/x6_y-1.jpg") < 0);
  t("manifeste inconnu (version 1, zoom max ≠ 0) : aucune tuile attendue",
    F._tuilesAttendues(3000, 2000, Object.assign({}, til, { version: 1 })) === null &&
    F._tuilesAttendues(3000, 2000, Object.assign({}, til, { maxNativeZoom: 1 })) === null);
  const cfg = { plan: { baseImage: "data/fond.jpg", imageWidth: 3000, imageHeight: 2000 }, tiling: til };
  const src = F._sourceTuilesV2("zip", cfg, att.concat(["data/autre.json"]), ctx._plannerRepere);
  t("jeu complet : source retenue (ZIP, noms, dimensions, rognage, image du plan-config)",
    !!src && src.zip === "zip" && src.noms.length === 33 && src.w === 3000 && src.rognage === null && src.image === "fond.jpg");
  t("🩸 une tuile manquante, ou pas de tuilage V2 (plan V1, ZIP du plan HD) : rien n'est repris, l'image est retuilée",
    F._sourceTuilesV2("zip", cfg, att.slice(1), ctx._plannerRepere) === null &&
    F._sourceTuilesV2("zip", { plan: cfg.plan }, att, ctx._plannerRepere) === null);
  ctx._plannerTuilesSource = src;
  t("reprise : mode Modifier, aucune image choisie, image du ZIP = celle du plan-config", F._tuilesReprisables("fond.jpg") === true);
  ctx._choisie = { name: "fond.jpg" };
  const imageChoisie = F._tuilesReprisables("fond.jpg");
  ctx._choisie = null;
  ctx._plannerMode = "nouveau";
  const nouveau = F._tuilesReprisables("fond.jpg");
  ctx._plannerMode = "modifier";
  t("🩸 pas de reprise : image choisie, autre image, nouveau plan",
    imageChoisie === false && F._tuilesReprisables("autre.jpg") === false && nouveau === false);

  // En-tête JPEG minimal : SOI, APP0 court, SOF0 2000 × 3000 (hauteur, largeur).
  const jpeg = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x04, 0x00, 0x00,
    0xFF, 0xC0, 0x00, 0x11, 0x08, 0x07, 0xD0, 0x0B, 0xB8, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
    0x00, 0x00, 0x00, 0x00, 0x00]).buffer;
  const fichier = { slice: () => ({ arrayBuffer: () => Promise.resolve(jpeg) }) };
  Promise.all([
    F._imageReduite({ naturalWidth: 2250, naturalHeight: 1500 }, fichier),
    F._imageReduite({ naturalWidth: 3000, naturalHeight: 2000 }, fichier),
    F._imageReduite({ naturalWidth: 2000, naturalHeight: 3000 }, fichier),
    F._imageReduite({ naturalWidth: 10, naturalHeight: 10 }, { slice: () => ({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(40)) }) })
  ]).then(function (r) {
    t("🩸 image décodée à 75 % de son en-tête (SOF) : réduite", !!r[0] && r[0].vrai.width === 3000 && r[0].lu.width === 2250);
    t("image entière, ou tournée par l'EXIF (côtés échangés) : pas réduite", r[1] === null && r[2] === null);
    t("en-tête illisible : pas de verdict (tuilage comme avant)", r[3] === null);
    fin();
  }).catch(function (e) { t("contrôle de l'image réduite exécuté — " + (e && e.message), false); fin(); });

  const gz = corps("_genererZip"), tv2 = corps("_genererTuilesV2");
  t("câblage : _genererZip reprend les tuiles (_tuilesReprisables → _reprendreTuilesV2) et dit le refus (ktaAlerte)",
    /const reprise = _tuilesReprisables\(imageFile\.name\);/.test(gz) &&
    /v2Result = reprise \? await _reprendreTuilesV2\(zip, avancer\)/.test(gz) &&
    /v2Error && v2Error\.imageReduite\) \{\s*await _alerterImageReduite\(\);/.test(gz));
  t("câblage : le tuilage vérifie l'image AVANT toute tuile, le chargement du ZIP retient la source des tuiles",
    tv2.indexOf("_imageReduite(img, imageFile)") > 0 && tv2.indexOf("_imageReduite(") < tv2.indexOf("tileCanvas") &&
    /_plannerTuilesSource = _sourceTuilesV2\(file, config, nomsTuiles, _plannerRepere\);/.test(GEN));
  t("câblage : « Détecter » du Générateur refuse aussi une image réduite (option verifier)",
    /verifier: async function\(img\) \{\s*const r = await _imageReduite\(img, image\);/.test(GEN) &&
    /if \(opts\.verifier && !\(await opts\.verifier\(dec\.img\)\)\)/.test(DET));
}

function fin() {
  console.log("");
  if (ko) { console.log("❌ check-maj-plan : " + ko + " problème(s)"); process.exit(1); }
  console.log("🎉 mise à jour du plan : regroupement, fichiers, retrait de session, tuiles reprises et câblage tiennent");
}
