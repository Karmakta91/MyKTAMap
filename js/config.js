/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// =========================
// config.js — configuration de l'app : DEFAULT_CONFIG / APP_CONFIG, préférences globales (`app_user_prefs`),
// réglages par plan (`myktamap_plan_prefs_<planId>`), assets d'un ZIP importé, lecture bornée d'un plan-config.
// Expose : DEFAULT_CONFIG, APP_CONFIG, KTA_TRACKING_USINE, buildAppConfigFromPlan, loadAppConfig,
//          ktaAssainirPlanConfig, getPlan*/setPlan*, appliquer*PerPlan, setGlobalPodometre…
// Pièges : 🩸 DEFAULT_CONFIG est RÉÉCRIT à chaque plan (resetConfig rend le plan courant) : un générateur lit
//          KTA_TRACKING_USINE, jamais DEFAULT_CONFIG.
//          🩸 Podomètre (foulée, seuil, cooldown) = réglage GLOBAL de l'appareil, jamais lu dans un plan-config.
//          🩸 Prefs OFF par défaut : les lecteurs testent `=== true`, jamais `!== false` (undefined rallume).
//          🩸 Réglages par plan appliqués APRÈS la pose de _currentLoadedPlanId (appliquer*PerPlan).
// Garde-fous : check-tracking-defaults.js, check-podometre-global.js, check-plan-config-borne.js,
//              check-prefs-survival.js, check-portee-reglages.js · Doc : docs/architecture/data-formats.md
//          🩸 Stockage plein : une écriture refusée garde la valeur pour la page et prévient une fois (ktaStockagePlein).
// =========================

// ── Stockage local plein : prévenir une fois par page ──────────────────────
// 🩸 Une écriture localStorage refusée (quota atteint, vu sur iPad) passait en silence : le réglage revenait à son
// ancienne valeur au prochain usage. Une valeur plus COURTE passe encore (le navigateur compte la place libérée), une
// plus longue non : d'où des symptômes à sens unique (vue d'édition de la 3D retenue, hauteur d'yeux oubliée).
// ⚠️ contrat : ktaStockagePlein(err) → true si `err` est un quota dépassé ; la première fois de la page, un toast warn
// (OOMGuard, après I18n.init) renvoie vers Inspecteur › État mémoire ; les suivantes se taisent. Un accès refusé
// (SecurityError) n'est pas un quota : il a son message au démarrage (stockage.refuse).
// ⚠️ contrat : ktaStockagePlein.vu() → true dès qu'une écriture a été refusée dans la page, par ici ou par
// utils.js > ktaStockageLocal.ecrire (événement mktm:stockage-plein) ; l'Inspecteur le rappelle en tête.
// ⚠️ contrat : le premier refus de la page émet mktm:stockage-plein (comme ktaStockageLocal.ecrire) : la purge
// d'urgence des anciennes copies de session (sessionStore.js) et, en repli localStorage, la fenêtre « Mémoire
// pleine » (sessionPersist.js) l'écoutent. Une fois par page : chaque réglage refusé repasse ici.
// Déclaré AVANT les migrations, qui écrivent au chargement (pas de `let` en zone morte).
let _stockagePleinDit = false;
let _stockagePleinVu = false;
function ktaStockagePlein(err, cle) {
  const quota = !!err && (err.name === "QuotaExceededError" || err.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    err.code === 22 || err.code === 1014);
  if (!quota) return false;
  _stockagePleinVu = true;
  if (_stockagePleinDit) return true;
  _stockagePleinDit = true;
  console.warn("[Config] stockage local plein : écriture refusée, réglages gardés pour cette page seulement");
  try { window.dispatchEvent(new CustomEvent("mktm:stockage-plein", { detail: { cle: cle || null } })); }
  catch (e) { /* rien */ }
  const dire = function () {
    // Déjà dit au démarrage (utils.js > ktaStockageIndispo : message « Données non enregistrées ») : pas de doublon.
    if (window.ktaStockageIndispo) return;
    if (!window.OOMGuard || typeof window.OOMGuard.showToast !== "function" || !window.I18n) return;
    window.I18n.init().then(function () {
      window.OOMGuard.showToast(window.I18n.t("stockage.plein.toast"), "warn");
    });
  };
  // OOMGuard est chargé après ce fichier : une écriture refusée au chargement attend la fin des scripts.
  if (window.OOMGuard) dire(); else document.addEventListener("DOMContentLoaded", dire, { once: true });
  return true;
}
ktaStockagePlein.vu = function () { return _stockagePleinVu; };
window.addEventListener("mktm:stockage-plein", function () { _stockagePleinVu = true; });
window.ktaStockagePlein = ktaStockagePlein;
// Écriture commune : true si la valeur est sur l'appareil ; refusée → false (et l'avertissement ci-dessus).
function _ecrireStockage(cle, valeur) {
  try { localStorage.setItem(cle, valeur); return true; } catch (e) { ktaStockagePlein(e, cle); return false; }
}

// ── Migrations de préférences ──────────────────────
// Anciennes clés `motionDebug` → `debugMode` ; `perfMode` global supprimé (perfPreset est par plan). Idempotent.
(function _migrerPrefsUtilisateur() {
  try {
    const raw = localStorage.getItem("app_user_prefs");
    if (!raw) return;
    const saved = JSON.parse(raw);
    let changed = false;

    if ("motionDebug" in saved) {
      if (!("debugMode" in saved)) saved.debugMode = !!saved.motionDebug;
      delete saved.motionDebug;
      changed = true;
    }

    if ("perfMode" in saved) {
      delete saved.perfMode;
      changed = true;
    }

    if (changed && _ecrireStockage("app_user_prefs", JSON.stringify(saved))) {
      console.log("[Config] Préférences migrées (v1 → v2)");
    }
  } catch(e) {
    console.warn("[Config] Échec migration prefs :", e);
  }
})();

// Batterie = fonctionnalité optionnelle, OFF pour tous. 🩸 sauvegarderPrefsUtilisateur écrit toutes les clés : un
// défaut changé ne touche pas les installations qui l'ont stockée à `true`. Éteinte UNE fois (marqueur) ;
// l'utilisateur peut la rallumer, on n'y revient plus.
(function _migrerOptionnels() {
  const MARQUEUR = "myktamap_optionnels_migres_v1";
  try {
    if (localStorage.getItem(MARQUEUR)) return;
    const raw = localStorage.getItem("app_user_prefs");
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved.batterieEnabled === true) {
        saved.batterieEnabled = false;
        // Refusée : pas de marqueur, la migration sera refaite au prochain lancement.
        if (!_ecrireStockage("app_user_prefs", JSON.stringify(saved))) return;
        console.log("[Config] Batterie passée en fonctionnalité optionnelle (OFF)");
      }
    }
    _ecrireStockage(MARQUEUR, "1");
  } catch(e) {
    console.warn("[Config] Échec migration fonctionnalités optionnelles :", e);
  }
})();

// ── DEFAULT_CONFIG ──────────────────────
// ⚠️ MUTABLE : mis à jour à chaque chargement de plan pour que resetConfig() rende la config du plan courant.
let DEFAULT_CONFIG = {
  imageHeight:   610,
  imageWidth:    1044,
  scale:         4.9,
  stepLength:    0.7,
  startX:        345,
  startY:        519,
  stepThreshold: 13,
  stepCooldown:  400,
  debugMode:     false,
  perfPreset:    "auto",  // "auto" | "quality" | "balanced" | "performance"

  // Taille des icônes adaptée au zoom (sinon taille écran fixe, énormes au dézoom). Lu à creerIcones et au hook
  // zoom d'initMapFromConfig : changement = rechargement du plan.
  scaledMarkers: true,

  // Cercles aux intersections de tracés (road.js > renderRoads), à chaud sans reload.
  // ⚠️ OFF par défaut (décision produit) : _calculerIntersectionsRoads pose aussi un cercle quand une EXTRÉMITÉ
  // passe à moins de ROAD_PROXIMITY_TOLERANCE d'un segment voisin — deux tracés qui se frôlent affichent un faux
  // contact. Décision D0 : docs/DECISIONS_FERMEES.md.
  showRoadIntersections: false,

  // Nav intelligente (map-matching du tracker sur les tracés), lue à chaud par tracking.js > avancer(). Réglée PAR
  // PLAN (getPlanSmartNav) : la valeur globale n'est qu'un repli de migration. Sans réseau : sans effet
  // (RoadGraph.isReady()).
  smartNav: false,
  smartNavRadiusM:       6,    // tolérance latérale du verrou sur tracé (m)
  smartNavHeadingWeight: 0.7,  // poids du cap aux croisements (px/°)

  // Magnétisme au dessin (road.js > mousedown), pref GLOBALE, OFF par défaut.
  // ⚠️ INDÉPENDANT de smartNav malgré le rangement commun dans Réglages : il améliore le GRAPHE, donc sert aussi
  // au Pathfinder même nav intelligente OFF.
  snapDraw:   false,
  // Panneaux d'outils centrés par défaut : ancrés au bouton, ils passent sous le footer sur téléphone quand la liste
  // s'allonge (un plan importé ajoute un type par niveau).
  panneauxAncres: false,
  // Boutons de zoom +/− sur les cartes (plan, widget OSM, Vue OSM). OFF : on zoome au doigt ou à la molette.
  zoomBoutons: false,
  snapDrawPx: 14,   // ⚠️ rayon d'accrochage en pixels ÉCRAN, converti en unités plan au clic selon le zoom

  // Orientation du Nord, en degrés. ⚠️ 0° = Nord vers le HAUT du plan, croissant dans le sens HORAIRE (flèche Nord
  // vers la droite = 90°). Cascade getPlanNorthOffset() : LS myktamap_plan_prefs_<planId>.northOffsetDeg →
  // plan-config `plan.northOffsetDeg` → 0. Appliqué au cap du tracker, à la boussole et à la rose du header.
  northOffsetDeg: 0,

  // Vibration (window.kta_vibrate, point d'entrée unique), masquée si navigator.vibrate manque (iOS).
  // OFF par défaut (décision produit : surprend, et coûte de la batterie sous terre).
  // 🩸 Un défaut à false ne suffit pas : un test `!== false` rend vrai sur `undefined`. Lecteurs : `=== true`.
  vibrationEnabled: false,
  // Fonctionnalités optionnelles OFF par défaut (batterie, vibration, replay, heatmap), activables dans
  // Configuration › Fonctionnalités optionnelles. Lecteurs : `=== true`. Batterie : voir _migrerOptionnels.
  batterieEnabled: false,
  // Tuiles Replay et Heatmap du menu Tracker. ⚠️ Le module heatmap reste CHARGÉ option OFF : le Mode Secours s'en
  // sert indépendamment.
  replayEnabled: false,
  heatmapEnabled: false,

  // ── Multi-niveau (opt-in par plan : PlanRegistry[planId].multiLevel) ──────
  multiLevel:       false,
  activeLevel:      0,               // ⚠️ niveau où l'on DESSINE ; 0 = référence (objets sans `level`),
                                     // négatifs = sous-sols
  visibleLevels:    [0],             // niveaux AFFICHÉS ; une jonction s'affiche si fromLevel ou toLevel y est
  availableLevels:  [-2, -1, 0, 1, 2] // niveaux du sélecteur, extensibles (-/+), auto-étendus par main.js aux
                                     // niveaux trouvés dans les données
};

// 🩸 Réglages de podomètre figés à leur valeur d'usine, AVANT la première mutation de DEFAULT_CONFIG (réécrit à
// chaque plan). Les générateurs (SIG, GPX) écrivent CETTE copie, jamais un littéral : un seuil à 1,2 (au lieu de
// 13) est toujours dépassé par accelerationIncludingGravity (~9,81 téléphone posé) et fabrique des pas à l'arrêt.
const TRACKING_USINE = Object.freeze({
  stepLength:    DEFAULT_CONFIG.stepLength,
  stepThreshold: DEFAULT_CONFIG.stepThreshold,
  stepCooldown:  DEFAULT_CONFIG.stepCooldown
});
window.KTA_TRACKING_USINE = TRACKING_USINE;

let APP_CONFIG = { ...DEFAULT_CONFIG };

// Prefs globales restaurées dès le chargement, avant tout plan (le loader les lit/écrit sans plan ouvert ;
// scaledMarkers et showRoadIntersections doivent précéder creerIcones / renderRoads).
try {
  const saved = JSON.parse(localStorage.getItem("app_user_prefs") || "{}");
  if ("debugMode" in saved) APP_CONFIG.debugMode = !!saved.debugMode;
  if ("vibrationEnabled" in saved) APP_CONFIG.vibrationEnabled = !!saved.vibrationEnabled;
  if ("batterieEnabled" in saved) APP_CONFIG.batterieEnabled = !!saved.batterieEnabled;
  if ("replayEnabled" in saved) APP_CONFIG.replayEnabled = !!saved.replayEnabled;
  if ("heatmapEnabled" in saved) APP_CONFIG.heatmapEnabled = !!saved.heatmapEnabled;
  if ("scaledMarkers" in saved) APP_CONFIG.scaledMarkers = !!saved.scaledMarkers;
  if ("showRoadIntersections" in saved) APP_CONFIG.showRoadIntersections = !!saved.showRoadIntersections;
  if ("smartNav" in saved) APP_CONFIG.smartNav = !!saved.smartNav;
  if (Number.isFinite(saved.smartNavRadiusM))       APP_CONFIG.smartNavRadiusM       = saved.smartNavRadiusM;
  if (Number.isFinite(saved.smartNavHeadingWeight)) APP_CONFIG.smartNavHeadingWeight = saved.smartNavHeadingWeight;
  if ("snapDraw" in saved) APP_CONFIG.snapDraw = !!saved.snapDraw;
  if ("panneauxAncres" in saved) APP_CONFIG.panneauxAncres = !!saved.panneauxAncres;
  if ("zoomBoutons" in saved) APP_CONFIG.zoomBoutons = !!saved.zoomBoutons;
  if (Number.isFinite(saved.snapDrawPx) && saved.snapDrawPx > 0) APP_CONFIG.snapDrawPx = saved.snapDrawPx;
  // Podomètre GLOBAL : la foulée est celle de la personne, seuil et cooldown ceux du téléphone — jamais une
  // propriété du plan (décision produit).
  _appliquerPodometreGlobal(APP_CONFIG, saved);
} catch(e) {}

// ── Assets d'un ZIP importé (import navigateur) ──────────────────────
window.PLAN_CONFIG      = null;
window.RUNTIME_ASSETS   = {};

function normalizePath(path) {
  return String(path || "").replace(/\\/g, "/").trim();
}

function getBaseName(path) {
  return normalizePath(path).split("/").pop();
}

function getRuntimeAsset(path) {
  return window.RUNTIME_ASSETS[normalizePath(path)] || null;
}

function getRuntimeAssetUrl(path) {
  const e = getRuntimeAsset(path);
  return e ? e.url : null;
}

function resetRuntimeAssets() {
  Object.values(window.RUNTIME_ASSETS).forEach(function(entry) {
    if (entry?.url?.startsWith("blob:")) {
      try { URL.revokeObjectURL(entry.url); } catch(e) {}
    }
  });
  window.RUNTIME_ASSETS  = {};
  window.PLAN_CONFIG     = null;
  // 🩸 Référence au ZIP source libérée : sinon le JSZip et ses entrées (100 Mo de tuiles V2) restent en RAM.
  window._lazyZipRef = null;
}

function findMatchingFile(logicalPath, files) {
  const base = getBaseName(logicalPath);
  const normalizedLogical = normalizePath(logicalPath);
  for (const file of files) {
    const name = normalizePath(file.name);
    if (name === normalizedLogical || name === base) return file;
    // 🩸 Aussi via `_fullPath` (posé par extraireZip) : iOS Safari retire les `/` de File.name, et
    // `x0_y-1.jpg` seul est partagé par plusieurs niveaux de zoom.
    if (file._fullPath && normalizePath(file._fullPath) === normalizedLogical) return file;
  }
  return null;
}

async function registerAsset(logicalPath, file, opts) {
  const normalized = normalizePath(logicalPath);
  // Stub de tuile paresseuse (objet `_lazyTile: true`, pas un File, émis par extraireZip) : blob extrait au rendu
  // seulement (_extractLazyAsset, appelé par tiling.js > _renderNiveau).
  if (file && file._lazyTile === true) {
    window.RUNTIME_ASSETS[normalized] = {
      file: null,
      url: null,
      json: null,
      type: "binary",
      lazy: true,
      _zipPath: file._zipPath || file._fullPath || normalized
    };
    return;
  }
  const lower = file.name.toLowerCase();
  // opts.lazy (tuiles, 1000+ possibles) : pas de blob URL ici, créée à la demande (tiling.js > _resoudreUrlTuileLazy).
  if (lower.endsWith(".json")) {
    const text = await file.text();
    // JSON validé ici (un fichier illisible échoue à l'import, pas plus tard) mais l'objet n'est PAS gardé : les
    // calques sont relus par leur URL (utils.js) ; le garder doublait leurs structures en mémoire.
    // 🩸 `json` reste null : aucun lecteur, ne pas le remplir « pour servir ».
    JSON.parse(text);
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    window.RUNTIME_ASSETS[normalized] = { file, url, json: null, type: "json" };
  } else if (opts && opts.lazy === true) {
    window.RUNTIME_ASSETS[normalized] = { file, url: null, json: null, type: "binary", lazy: true };
  } else {
    const url = URL.createObjectURL(file);
    window.RUNTIME_ASSETS[normalized] = { file, url, json: null, type: "binary" };
  }
}

// Extrait à la demande une tuile depuis window._lazyZipRef (tiling.js > _renderNiveau, en Promise.all sur le
// niveau) et pose RUNTIME_ASSETS[path].file. Idempotent.
// ⚠️ Rend le File, ou null (ZIP ou entrée absents) : l'appelant traite null comme une tuile manquante.
async function _extractLazyAsset(logicalPath) {
  const normalized = normalizePath(logicalPath);
  const entry = window.RUNTIME_ASSETS[normalized];
  if (!entry) return null;                       // path inconnu
  if (entry.file) return entry.file;             // déjà extrait (cache hit)
  if (!entry._zipPath) return null;              // pas un stub lazy
  if (!window._lazyZipRef) {
    console.warn("[LazyTiles] _lazyZipRef indisponible — extraction impossible pour", logicalPath);
    return null;
  }
  const zipEntry = window._lazyZipRef.files[entry._zipPath];
  if (!zipEntry) {
    console.warn("[LazyTiles] Entrée ZIP introuvable :", entry._zipPath);
    return null;
  }
  try {
    const blob = await zipEntry.async("blob");
    const fileName = entry._zipPath.split("/").pop();
    const file = new File([blob], fileName, { type: "image/jpeg" });
    file._fullPath = entry._zipPath;
    entry.file = file;
    return file;
  } catch(e) {
    console.warn("[LazyTiles] Échec extraction :", entry._zipPath, e);
    return null;
  }
}
window._extractLazyAsset = _extractLazyAsset;

function cloneAndResolvePlanConfig(rawConfig) {
  const resolved = JSON.parse(JSON.stringify(rawConfig));
  ktaAssainirPlanConfig(resolved, "plan importé");   // 🔒 hoisting : défini plus bas
  if (resolved.plan?.baseImage)
    resolved.plan.baseImage = getRuntimeAssetUrl(resolved.plan.baseImage) || resolved.plan.baseImage;
  // PDF(s) du Mode Histoire (`plan.histoirePdf`, `plan.histoirePdfs`) résolus en blob URL (js/modeHistoire.js).
  if (resolved.plan?.histoirePdf)
    resolved.plan.histoirePdf = getRuntimeAssetUrl(resolved.plan.histoirePdf) || resolved.plan.histoirePdf;
  if (Array.isArray(resolved.plan?.histoirePdfs))
    resolved.plan.histoirePdfs = resolved.plan.histoirePdfs.map(function(p) {
      return getRuntimeAssetUrl(p) || p;
    });
  if (Array.isArray(resolved.imageLayers))
    resolved.imageLayers = resolved.imageLayers.map(function(l) {
      return { ...l, file: getRuntimeAssetUrl(l.file) || l.file };
    });
  if (Array.isArray(resolved.dataLayers))
    resolved.dataLayers = resolved.dataLayers.map(function(l) {
      return { ...l, file: getRuntimeAssetUrl(l.file) || l.file };
    });
  // Icônes embarquées dans le ZIP (main.js les enregistre) → blob URL ; une icône de l'app garde son chemin.
  if (resolved.icons && typeof resolved.icons === "object")
    Object.keys(resolved.icons).forEach(function(tag) {
      const v = resolved.icons[tag];
      if (typeof v === "string" && v) resolved.icons[tag] = getRuntimeAssetUrl(v) || v;
    });
  return resolved;
}

function validateImportedPlan(rawConfig) {
  const errors = [];
  if (!rawConfig?.plan) errors.push("plan-config.json invalide");
  if (!rawConfig?.plan?.baseImage) errors.push("plan.baseImage manquant");
  if (!rawConfig?.plan?.imageWidth) errors.push("plan.imageWidth manquant");
  if (!rawConfig?.plan?.imageHeight) errors.push("plan.imageHeight manquant");
  return { ok: errors.length === 0, errors };
}

// Angle quelconque → [0, 360[ (tolère string, null, NaN, négatif). Pour northOffsetDeg, défense en profondeur.
function _normalizeAngleDeg(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  let a = n % 360;
  if (a < 0) a += 360;
  return a;
}

// 🩸 Aucune valeur numérique d'un plan-config n'entre hors bornes : `scale` à 0 rend toute distance infinie (NaN
// si non numérique), des dimensions ≤ 0 cassent convertCoord et les bounds, un départ hors plan place le tracker
// hors carte. Critère : ce que l'écran de saisie REFUSE (setPlanScale > 0, cfg_scale `strict: true`) n'est pas un
// choix de l'user mais de la donnée corrompue → valeur d'usine, dite dans la console (garde-fou :
// check-plan-config-borne.js).
function _lireNombrePlan(brut, defaut, bornes, nom) {
  const v = Number(brut ?? defaut);
  const b = bornes || {};
  const ok = Number.isFinite(v)
             && (b.min === undefined || v >= b.min)
             && (b.max === undefined || v <= b.max)
             && (!b.positif || v > 0);
  if (ok) return v;
  console.warn("[Config] 🩸 " + nom + " hors bornes dans le plan-config (" +
               JSON.stringify(brut) + ") → valeur d'usine (" + defaut + ")");
  return Number(defaut);
}

// ── Construction d'APP_CONFIG depuis un plan ──────────────────────
function buildAppConfigFromPlan(planConfig) {
  const plan     = planConfig?.plan     || {};
  const tracking = planConfig?.tracking || {};

  const cfg = {
    imageHeight:   _lireNombrePlan(plan.imageHeight, DEFAULT_CONFIG.imageHeight, { positif: true }, "imageHeight"),
    imageWidth:    _lireNombrePlan(plan.imageWidth,  DEFAULT_CONFIG.imageWidth,  { positif: true }, "imageWidth"),
    // 🩸 L'échelle recalibrée par plan n'est PAS appliquée ici : on tourne AVANT la pose de _currentLoadedPlanId,
    // on lirait celle du plan PRÉCÉDENT. C'est appliquerScalePerPlan() (lancerApplication) qui s'en charge.
    scale:         _lireNombrePlan(tracking.scale, DEFAULT_CONFIG.scale, { positif: true }, "scale"),
    // 🩸 Le plan ne dit PAS la foulée : stepLength/stepThreshold/stepCooldown d'un plan-config sont IGNORÉS, même
    // présents (des générateurs ont écrit un seuil à 1,2 qui compte des pas à l'arrêt). Ce sont des réglages de la
    // personne et de son téléphone, globaux (app_user_prefs, appliqués plus bas).
    stepLength:    TRACKING_USINE.stepLength,
    startX:        _lireNombrePlan(tracking.startX, DEFAULT_CONFIG.startX, { min: 0 }, "startX"),
    startY:        _lireNombrePlan(tracking.startY, DEFAULT_CONFIG.startY, { min: 0 }, "startY"),
    stepThreshold: TRACKING_USINE.stepThreshold,
    stepCooldown:  TRACKING_USINE.stepCooldown,
    // `debugMode`, repli sur l'ancien `motionDebug` des plans non migrés.
    debugMode:     Boolean(tracking.debugMode ?? tracking.motionDebug ?? DEFAULT_CONFIG.debugMode),
    perfPreset:    DEFAULT_CONFIG.perfPreset,

    // Multi-niveau : défauts au chargement. multiLevel est ensuite écrasé par main.js (PlanRegistry) ;
    // activeLevel/visibleLevels repartent toujours de 0 / [0] au changement de plan.
    multiLevel:       false,
    activeLevel:      0,
    visibleLevels:    [0],
    availableLevels:  [-2, -1, 0, 1, 2],

    // plan.northOffsetDeg normalisé dans [0, 360[, 0 si absent.
    northOffsetDeg:   _normalizeAngleDeg(plan.northOffsetDeg)
  };

  // 🩸 Le départ doit tomber DANS le plan : le plafond dépend des dimensions, connues seulement ici. Hors plan →
  // centre (défaut documenté dans README_USER).
  if (cfg.startX > cfg.imageWidth || cfg.startY > cfg.imageHeight) {
    console.warn("[Config] 🩸 départ du tracker hors du plan (" + cfg.startX + ", " +
                 cfg.startY + " pour " + cfg.imageWidth + "x" + cfg.imageHeight +
                 ") → recentré");
    cfg.startX = Math.round(cfg.imageWidth  / 2);
    cfg.startY = Math.round(cfg.imageHeight / 2);
  }

  // 🩸 Prefs GLOBALES relues ici : APP_CONFIG est RECONSTRUIT à chaque plan, et toute pref absente de cette liste
  // retombe en silence sur DEFAULT_CONFIG (ex. le magnétisme repassait OFF à l'ouverture du plan, la vibration
  // aussi, puis la première sauvegarde écrasait le choix). ⚠️ Toute nouvelle pref globale va aux DEUX endroits :
  // restauration au boot (plus haut) ET cette liste (check-prefs-survival.js). perfPreset est par plan (main.js).
  try {
    const saved = JSON.parse(localStorage.getItem("app_user_prefs") || "{}");
    if ("debugMode"             in saved) cfg.debugMode             = !!saved.debugMode;
    if ("scaledMarkers"         in saved) cfg.scaledMarkers         = !!saved.scaledMarkers;
    if ("showRoadIntersections" in saved) cfg.showRoadIntersections = !!saved.showRoadIntersections;
    if ("smartNav"              in saved) cfg.smartNav              = !!saved.smartNav;
    if (Number.isFinite(saved.smartNavRadiusM))       cfg.smartNavRadiusM       = saved.smartNavRadiusM;
    if (Number.isFinite(saved.smartNavHeadingWeight)) cfg.smartNavHeadingWeight = saved.smartNavHeadingWeight;
    if ("snapDraw" in saved) cfg.snapDraw = !!saved.snapDraw;
    if ("panneauxAncres" in saved) cfg.panneauxAncres = !!saved.panneauxAncres;
    if ("zoomBoutons" in saved) cfg.zoomBoutons = !!saved.zoomBoutons;
    if ("batterieEnabled" in saved) cfg.batterieEnabled = !!saved.batterieEnabled;
    if ("vibrationEnabled" in saved) cfg.vibrationEnabled = !!saved.vibrationEnabled;
    if ("replayEnabled" in saved) cfg.replayEnabled = !!saved.replayEnabled;
    if ("heatmapEnabled" in saved) cfg.heatmapEnabled = !!saved.heatmapEnabled;
    // ⚠️ smartNav* lus ci-dessus seulement comme REPLI de migration : la nav intelligente est réglée PAR PLAN
    // (getPlanSmartNav, au chargement du plan).
    if (Number.isFinite(saved.snapDrawPx) && saved.snapDrawPx > 0) cfg.snapDrawPx = saved.snapDrawPx;
    _appliquerPodometreGlobal(cfg, saved);
  } catch(e) {}

  // Défauts explicites pour les prefs jamais touchées. 🩸 Défaut ON → `!== false` ; défaut OFF → `=== true`
  // (`!== false` rendrait vrai sur undefined).
  if (cfg.scaledMarkers === undefined)         cfg.scaledMarkers         = DEFAULT_CONFIG.scaledMarkers !== false;
  if (cfg.showRoadIntersections === undefined) cfg.showRoadIntersections = DEFAULT_CONFIG.showRoadIntersections === true;
  if (cfg.smartNav === undefined)              cfg.smartNav              = DEFAULT_CONFIG.smartNav === true;  // défaut OFF
  if (cfg.snapDraw === undefined)              cfg.snapDraw              = DEFAULT_CONFIG.snapDraw === true;  // défaut OFF
  if (!Number.isFinite(cfg.snapDrawPx))        cfg.snapDrawPx            = DEFAULT_CONFIG.snapDrawPx;
  if (cfg.panneauxAncres === undefined)        cfg.panneauxAncres        = DEFAULT_CONFIG.panneauxAncres === true;
  if (cfg.zoomBoutons === undefined)           cfg.zoomBoutons           = DEFAULT_CONFIG.zoomBoutons === true;  // défaut OFF
  if (cfg.batterieEnabled === undefined)       cfg.batterieEnabled       = DEFAULT_CONFIG.batterieEnabled === true;
  if (cfg.vibrationEnabled === undefined)      cfg.vibrationEnabled      = DEFAULT_CONFIG.vibrationEnabled === true;
  if (cfg.replayEnabled === undefined)         cfg.replayEnabled         = DEFAULT_CONFIG.replayEnabled === true;
  if (cfg.heatmapEnabled === undefined)        cfg.heatmapEnabled        = DEFAULT_CONFIG.heatmapEnabled === true;

  return cfg;
}

// ── Chargement serveur (data/plan-config.json ou <dossier>/plan-config.json) ──────────────────────
// loadAppConfig() → data/plan-config.json · loadAppConfig("data/x") → data/x/plan-config.json, chemins résolus
// relativement au dossier.

// Résout un chemin du plan-config relativement au dossier du plan : http(s)/blob/data et chemins absolus tels quels.
function resolveServerPath(p, baseDir) {
  if (!p) return p;
  if (/^(https?:|blob:|data:)/.test(p)) return p;
  if (p.charAt(0) === "/") return p;
  const base = String(baseDir || "").replace(/\/$/, "");

  // 🩸 `data/…` est relatif au ZIP, pas à la racine du site : déployé dans `data/x/`, le fichier est à
  // `data/x/data/…`. Préfixé par le dossier du plan, SAUF s'il le contient déjà (déploiements réécrits à la main).
  // baseDir === "data" est traité en amont (resolveServerPaths ne réécrit rien).
  if (p.indexOf("data/") === 0) {
    return (base && base !== "data" && p.indexOf(base + "/") !== 0) ? base + "/" + p : p;
  }

  // 🩸 `icon/…` reste TOUJOURS à la racine ici. Ne PAS deviner par catalogue : TAGS_BUILTIN liste des tags de POI,
  // pas toutes les icônes de l'app (icon/iconetrack.png n'y est pas → 404 du tracker). Savoir si le fichier est
  // dans le dossier du plan exige une requête : c'est resoudreIconesPlanServeur, en asynchrone.
  if (p.indexOf("icon/") === 0) return p;

  // 🩸 Dossiers de l'application, jamais relatifs à un plan (icons.default = lib/leaflet/images/marker-icon.png :
  // préfixé, l'icône par défaut de tous les points sans tag tomberait en 404).
  if (/^(lib|css|js|docs|assets)\//.test(p)) return p;

  // 🩸 Nom de fichier nu = `<dossier du plan>/data/<nom>` : d'anciens importeurs SIG/GPX/KMZ déclaraient les
  // fichiers sans préfixe (invisible en import local, où findMatchingFile cherche par nom de base ; 404 en mode
  // serveur). ⚠️ Ce n'est pas une sonde : dans un ZIP de l'app, un asset est TOUJOURS sous `data/` ou `icon/`.
  if (base && base !== "data" && p.indexOf("/") < 0) return base + "/data/" + p;

  return base + "/" + p;
}

// 🩸 Une valeur d'icône qui n'est pas un chemin n'en devient pas un. Cas réel : le LIBELLÉ « Icône SVG intégrée à
// l'application » écrit à la place du data-URI ; la règle « nom nu » en fait une URL morte qui GAGNE sur le
// catalogue (PLAN_CONFIG.icons prime dans utils.js) → marqueurs vides et un 404 chacun. Règle : data-URI image,
// blob:, ou fichier à extension d'image ; le reste est ignoré et le catalogue reprend la main.
// ⚠️ Seule la config en mémoire est nettoyée (le warn dit quel plan régénérer).
// 🔒 La valeur finit dans `src="…"` : tout caractère qui sort d'un attribut ou d'une URL (" < > ` \, contrôles)
// la rend impossible.
function ktaCheminIconePlausible(v) {
  if (typeof v !== "string") return false;
  const s = v.trim();
  if (!s || /["<>`\\\u0000-\u001f]/.test(s)) return false;   // ' admise : encodeURIComponent la laisse (SVG intégrés)
  if (s.indexOf("blob:") === 0) return true;
  if (s.indexOf("data:") === 0) return /^data:image\/[a-z0-9.+-]+[;,]/i.test(s);
  if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^https?:/i.test(s)) return false;   // javascript:, file:…
  return /\.(png|jpe?g|svg|webp|gif|bmp|ico|avif)$/i.test(s);
}
window.ktaCheminIconePlausible = ktaCheminIconePlausible;

// 🔒 Plan-config et session viennent d'un fichier PARTAGÉ et finissent dans du HTML. Couleur : #hex,
// rgb/rgba/hsl/hsla numériques ou nom simple, sinon null (le canon reprend la main). Texte : sans < > " `.
function ktaCouleurSure(v) {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (/^#[0-9a-f]{3,8}$/i.test(s)) return s;
  if (/^(rgb|rgba|hsl|hsla)\([0-9\s.,%deg]+\)$/i.test(s)) return s;
  if (/^[a-z]{3,20}$/i.test(s)) return s;
  return null;
}
function ktaTexteSur(v, max) {
  if (v === null || v === undefined) return v;
  return String(v).replace(/[<>"`]/g, "").slice(0, max || 200);
}
window.ktaCouleurSure = ktaCouleurSure;
window.ktaTexteSur = ktaTexteSur;

// Assainit un plan-config EN MÉMOIRE (le fichier n'est pas touché) : icônes, libellés et
// identifiants de calques, nom du plan. Appelé par les deux chemins d'ouverture (ZIP et site).
function ktaAssainirPlanConfig(config, ou) {
  if (!config || typeof config !== "object") return config;
  nettoyerIconesConfig(config, ou);
  // Repères relevés (js/reperesReleves.js) : seul le nom fixe du Générateur est une déclaration ; toute autre valeur
  // serait une adresse lue par fetch, elle est retirée.
  if (config.reperesReleves !== undefined && config.reperesReleves !== "data/kta-reperes.json") {
    delete config.reperesReleves;
  }
  if (config.plan && typeof config.plan === "object") {
    ["name", "author", "version"].forEach(function(k) {   // titre fixe de la carte, liste des plans
      if (typeof config.plan[k] === "string") config.plan[k] = ktaTexteSur(config.plan[k], 200);
    });
  }
  ["imageLayers", "dataLayers"].forEach(function(cle) {
    if (!Array.isArray(config[cle])) return;
    config[cle] = config[cle].filter(function(l) {
      if (!l || typeof l !== "object") return false;
      if (l.id !== undefined && !/^[\w.:-]{1,80}$/.test(String(l.id))) {
        console.warn("[Config] 🔒 calque à l'identifiant impossible ignoré (" + (ou || "plan") + ")");
        return false;
      }
      if (typeof l.label === "string") l.label = ktaTexteSur(l.label, 120);
      return true;
    });
  });
  return config;
}
window.ktaAssainirPlanConfig = ktaAssainirPlanConfig;

function nettoyerIconesConfig(config, ou) {
  if (!config || !config.icons || typeof config.icons !== "object") return config;
  // Ancienne porte du catalogue, écrite en data-URI SVG par le Générateur dans les plans d'avant le PNG : elle
  // figerait l'ancienne icône. Reconnue à sa forme (rien de personnel), retirée → le catalogue reprend la main.
  // ⚠️ Dans la fonction : check-* l'exécute seule dans un `vm`.
  const porte = config.icons.entree_plan;
  if (typeof porte === "string" && porte.indexOf("data:image/svg+xml") === 0) {
    let txt = porte;
    try { txt = decodeURIComponent(porte); } catch (e) { /* data-URI non encodée */ }
    if (txt.indexOf('<rect x="17" y="13" width="16" height="26"') !== -1 && txt.indexOf('fill="#f4c542"') !== -1) {
      delete config.icons.entree_plan;
    }
  }
  const morts = [];
  Object.keys(config.icons).forEach(function(k) {
    if (!ktaCheminIconePlausible(config.icons[k])) {
      morts.push(k + " = " + JSON.stringify(config.icons[k]));
      delete config.icons[k];
    }
  });
  if (morts.length) {
    console.warn("[Config] 🎨 " + morts.length + " icône(s) au chemin impossible ignorée(s)" +
                 (ou ? " (" + ou + ")" : "") + " — le catalogue de l'app reprend la main. " +
                 "Régénère ce plan pour nettoyer son plan-config : " + morts.join(" · "));
  }
  return config;
}

function resolveServerPaths(config, baseDir) {
  if (!baseDir || baseDir === "data") return config; // racine = pas de réécriture
  if (config.plan?.baseImage) config.plan.baseImage = resolveServerPath(config.plan.baseImage, baseDir);
  (config.imageLayers || []).forEach(function(l) { if (l.file) l.file = resolveServerPath(l.file, baseDir); });
  (config.dataLayers  || []).forEach(function(l) { if (l.file) l.file = resolveServerPath(l.file, baseDir); });
  if (typeof config.reperesReleves === "string") {
    config.reperesReleves = resolveServerPath(config.reperesReleves, baseDir);
  }
  // PDF du Mode Histoire : `data/…` est relatif au ZIP, donc au dossier du plan (sinon 404 à la racine du site).
  if (typeof config.plan?.histoirePdf === "string") {
    config.plan.histoirePdf = resolveServerPath(config.plan.histoirePdf, baseDir);
  }
  if (Array.isArray(config.plan?.histoirePdfs)) {
    config.plan.histoirePdfs = config.plan.histoirePdfs.map(function(p) {
      return typeof p === "string" ? resolveServerPath(p, baseDir) : p;
    });
  }
  // Icônes : traitées ici aussi (sinon les icônes personnalisées du plan restent cherchées à la racine).
  if (config.icons && typeof config.icons === "object") {
    // 🩸 D'abord jeter ce qui n'est pas un chemin, sinon on fabrique une URL vers un fichier qui n'existe pas.
    nettoyerIconesConfig(config, "plan serveur " + baseDir);
    Object.keys(config.icons).forEach(function(k) {
      if (typeof config.icons[k] === "string") {
        config.icons[k] = resolveServerPath(config.icons[k], baseDir);
      }
    });
  }
  return config;
}


// ── Icônes personnalisées d'un plan serveur ──────────────────────
// `icon/` est ambigu : icônes de l'app (racine du site) OU ajoutées au générateur (dans le ZIP, donc
// `<dossier du plan>/icon/`). 🩸 Ne jamais deviner par catalogue (icon/iconetrack.png n'est pas dans TAGS_BUILTIN) :
// une icône n'est réécrite vers le dossier du plan que si elle s'y trouve VRAIMENT. Toute erreur (réseau, 404,
// CORS) laisse le chemin à la racine.
async function resoudreIconesPlanServeur(config, baseDir) {
  const base = String(baseDir || "").replace(/\/+$/, "");
  if (!config || !config.icons || !base || base === "data") return config;
  const cles = Object.keys(config.icons).filter(function (k) {
    const v = config.icons[k];
    return typeof v === "string" && v.indexOf("icon/") === 0;
  });
  if (!cles.length) return config;

  // `iconsEmbarquees` (écrit par createConf.js) : le producteur du ZIP DÉCLARE ce qu'il embarque → aucune sonde,
  // seules les icônes déclarées sont réécrites. 🩸 Sans le champ, une sonde par icône (souvent toutes en 404), en
  // await AVANT le rendu des marqueurs, à chaque ouverture. ⚠️ Ce n'est pas un catalogue deviné : c'est déclaré.
  if (Array.isArray(config.iconsEmbarquees)) {
    const dansZip = {};
    config.iconsEmbarquees.forEach(function (p) {
      if (typeof p === "string" && p) dansZip[p] = true;
    });
    let n = 0;
    cles.forEach(function (k) {
      if (dansZip[config.icons[k]]) { config.icons[k] = base + "/" + config.icons[k]; n++; }
    });
    console.log("[Config] Icônes : " + n + " propre(s) au plan, 0 requête de sondage " +
                "(le plan déclare ce qu'il embarque)");
    return config;
  }
  await Promise.all(cles.map(async function (k) {
    const local = base + "/" + config.icons[k];
    try {
      const r = await fetch(local);
      if (r && r.status === 200) {
        config.icons[k] = local;
        console.log("[Config] Icône propre au plan :", local);
      }
    } catch (e) { /* on garde la racine */ }
  }));
  return config;
}

// ⚠️ Exposé : planOffline.js doit énumérer EXACTEMENT les mêmes icônes que le chargement, sinon pré-cache et rendu
// divergent ; la carte de l'accueil (osmHomePreview.js > _loadPlanDataServeur) montre les mêmes icônes que le plan.
window.resoudreIconesPlanServeur = resoudreIconesPlanServeur;

async function loadAppConfig(planPath) {
  const baseDir   = planPath || "data";
  const configUrl = baseDir.replace(/\/$/, "") + "/plan-config.json";

  try {
    const response = await fetch(configUrl);
    if (!response.ok) throw new Error("HTTP " + response.status);
    let config = await response.json();
    if (!config?.plan) throw new Error("plan-config.json invalide");

    // 🔒 Libellés, calques et icônes assainis avant tout usage (les icônes le sont aussi par
    // resolveServerPaths, pour ses autres appelants).
    ktaAssainirPlanConfig(config, "plan serveur " + baseDir);
    config = resolveServerPaths(config, baseDir);

    // ⚠️ Await : le rendu des marqueurs lit config.icons juste après.
    config = await resoudreIconesPlanServeur(config, baseDir);

    // 🩸 Dossier du plan retenu pour le tuilage : les tuiles sont toujours dans `<plan>/data/tiles`, alors que
    // l'image dépend du déploiement (dériver la racine des tuiles de baseImage se trompe).
    config._baseDir = baseDir;

    window.PLAN_CONFIG = config;
    const cfg = buildAppConfigFromPlan(config);

    // ⚠️ DEFAULT_CONFIG muté EN PLACE : resetConfig() rend les valeurs du plan.
    Object.assign(DEFAULT_CONFIG, cfg);
    window.DEFAULT_CONFIG = DEFAULT_CONFIG;

    APP_CONFIG = { ...cfg };
    window.APP_CONFIG = APP_CONFIG;

    console.log("[Config] Chargée depuis", configUrl, APP_CONFIG);
    return true;
  } catch(err) {
    console.warn("[Config] Pas de plan à", configUrl, ":", err.message);
    return false;
  }
}

// ── Sauvegarde des préférences globales ──────────────────────
// Prefs GLOBALES seulement ; les prefs par plan passent par PlanRegistry ou myktamap_plan_prefs_<planId>.
function sauvegarderPrefsUtilisateur() {
  try {
    // Relu d'abord : les clés inconnues éventuelles ne sont pas écrasées.
    const existing = JSON.parse(localStorage.getItem("app_user_prefs") || "{}");
    existing.debugMode             = !!APP_CONFIG.debugMode;
    existing.scaledMarkers         = APP_CONFIG.scaledMarkers !== false;          // défaut ON
    existing.showRoadIntersections = APP_CONFIG.showRoadIntersections === true;   // défaut OFF
    existing.smartNav              = APP_CONFIG.smartNav === true;                 // défaut OFF
    if (Number.isFinite(APP_CONFIG.smartNavRadiusM))       existing.smartNavRadiusM       = APP_CONFIG.smartNavRadiusM;
    if (Number.isFinite(APP_CONFIG.smartNavHeadingWeight)) existing.smartNavHeadingWeight = APP_CONFIG.smartNavHeadingWeight;
    existing.snapDraw              = APP_CONFIG.snapDraw === true;
    existing.zoomBoutons           = APP_CONFIG.zoomBoutons === true;           // défaut OFF
    existing.panneauxAncres        = APP_CONFIG.panneauxAncres === true;        // défaut centré
    existing.vibrationEnabled      = APP_CONFIG.vibrationEnabled === true;      // défaut OFF
    existing.batterieEnabled       = APP_CONFIG.batterieEnabled === true;       // défaut OFF
    existing.replayEnabled         = APP_CONFIG.replayEnabled === true;         // défaut OFF
    existing.heatmapEnabled        = APP_CONFIG.heatmapEnabled === true;        // défaut OFF
    if (Number.isFinite(APP_CONFIG.snapDrawPx) && APP_CONFIG.snapDrawPx > 0) existing.snapDrawPx = APP_CONFIG.snapDrawPx;
    _ecrireStockage("app_user_prefs", JSON.stringify(existing));
  } catch(e) {}
}

// Point d'entrée unique du flag debug (bouton du loader et Réglages).
function setDebugMode(value) {
  const newValue = !!value;
  const wasOff = !APP_CONFIG.debugMode;
  APP_CONFIG.debugMode = newValue;
  window.APP_CONFIG = APP_CONFIG;
  sauvegarderPrefsUtilisateur();
  console.log("[Config] debugMode →", APP_CONFIG.debugMode);
  if (window.KtaReleveGel) window.KtaReleveGel.suivre(newValue);

  // Passage OFF → ON : toast copyright (confirme le mode debug, rappelle la licence), sans exiger F12 ouvert.
  if (newValue && wasOff && typeof window.__MKM_showWarning__ === "function") {
    window.__MKM_showWarning__("debug-activated");
  }
}

// ── Réglages par plan (myktamap_plan_prefs_<planId>, JSON) ──────────────────────
// Cercles d'intersection : par plan, avec repli sur la pref globale app_user_prefs.showRoadIntersections tant que
// le plan n'a pas la sienne (le choix existant est gardé).
const PLAN_PREFS_KEY_PREFIX = "myktamap_plan_prefs_";

function _planPrefsKey(planId) {
  return PLAN_PREFS_KEY_PREFIX + (planId || "default");
}

// 🩸 Écriture refusée (stockage plein) : l'objet ENTIER est gardé pour la page (_PLAN_PREFS_PAGE, relu avant le
// stockage) — chaque setter relit puis réécrit tout l'objet, aucune autre préférence du plan n'est perdue. Une écriture
// qui passe efface la copie. ⚠️ contrat : effacer les préférences d'un plan passe par ktaEffacerPrefsPlan (sinon la
// copie de la page les ferait revenir jusqu'au rechargement).
const _PLAN_PREFS_PAGE = {};
function _readPlanPrefs(planId) {
  try {
    const cle = _planPrefsKey(planId);
    const raw = Object.prototype.hasOwnProperty.call(_PLAN_PREFS_PAGE, cle) ? _PLAN_PREFS_PAGE[cle]
      : localStorage.getItem(cle);
    if (!raw) return {};
    const obj = JSON.parse(raw);
    return (obj && typeof obj === "object") ? obj : {};
  } catch(e) { return {}; }
}

function _writePlanPrefs(planId, prefs) {
  const cle = _planPrefsKey(planId), json = JSON.stringify(prefs || {});
  if (_ecrireStockage(cle, json)) delete _PLAN_PREFS_PAGE[cle];
  else _PLAN_PREFS_PAGE[cle] = json;
}

function ktaEffacerPrefsPlan(planId) {
  const cle = _planPrefsKey(planId);
  delete _PLAN_PREFS_PAGE[cle];
  try { localStorage.removeItem(cle); } catch (e) { /* stockage indisponible : rien à retirer */ }
}
window.ktaEffacerPrefsPlan = ktaEffacerPrefsPlan;

// Cascade (boolean) : pref du plan → pref globale → false. Un choix explicite (plan ou global) est gardé.
function getPlanShowsIntersections(planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const prefs = _readPlanPrefs(pid);
  if (typeof prefs.showRoadIntersections === "boolean") {
    return prefs.showRoadIntersections;
  }
  if (window.APP_CONFIG && typeof window.APP_CONFIG.showRoadIntersections === "boolean") {
    return window.APP_CONFIG.showRoadIntersections;
  }
  return false;
}

// Écrit pour le plan et re-rend à chaud (case des Réglages de la carte).
function setPlanShowsIntersections(planId, value) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const newValue = !!value;
  const prefs = _readPlanPrefs(pid);
  prefs.showRoadIntersections = newValue;
  _writePlanPrefs(pid, prefs);
  console.log("[Config] showRoadIntersections (plan " + pid + ") →", newValue);
  if (typeof window.renderRoads === "function") {
    try { window.renderRoads(); } catch(e) {
      console.warn("[Config] renderRoads() failed:", e);
    }
  }
}

// Fond sous un plan TRANSPARENT (PNG/WebP/tuiles alpha), par plan car il dépend du dessin. Cascade : pref
// `fondPlan` → `plan.fondConseille` (Générateur) → « auto » (noir, beige en thème clair). Sur un plan opaque, il
// ne se voit qu'au-delà des bords et pendant le chargement des tuiles.
const FONDS_PLAN = { noir: "#000000", blanc: "#ffffff", gris: "#808080" };
// Choix explicite de l'utilisateur pour ce plan ("" = pas de choix : conseil du plan, sinon thème).
function getPlanFondChoisi(planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const v = _readPlanPrefs(pid).fondPlan;
  return FONDS_PLAN[v] ? v : "";
}
// Fond conseillé par le plan chargé ("" si aucun).
function getPlanFondConseille() {
  const c = window.PLAN_CONFIG && window.PLAN_CONFIG.plan && window.PLAN_CONFIG.plan.fondConseille;
  return FONDS_PLAN[c] ? c : "";
}
// Fond effectif : "noir" | "blanc" | "gris" | "auto".
function getPlanFond(planId) {
  return getPlanFondChoisi(planId) || getPlanFondConseille() || "auto";
}
// Couleur du fond effectif (null en « auto ») — sert aussi de fond par défaut à l'export image.
function ktaCouleurFondPlan() {
  return FONDS_PLAN[getPlanFond()] || null;
}
function ktaAppliquerFondPlan() {
  const b = document.body; if (!b) return;
  Object.keys(FONDS_PLAN).forEach(function (k) { b.classList.remove("kta-fond-" + k); });
  const f = getPlanFond();
  if (FONDS_PLAN[f]) b.classList.add("kta-fond-" + f);
}
function setPlanFond(planId, valeur) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const prefs = _readPlanPrefs(pid);
  if (FONDS_PLAN[valeur]) prefs.fondPlan = valeur; else delete prefs.fondPlan;
  _writePlanPrefs(pid, prefs);
  console.log("[Config] fondPlan (plan " + pid + ") →", valeur || "(défaut)");
  ktaAppliquerFondPlan();
}

// Navigation intelligente PAR PLAN : elle dépend de la qualité du réseau de tracés du plan (comme les cercles
// d'intersection). Repli sur la valeur GLOBALE tant que le plan n'a pas la sienne : aucun réglage perdu.
function getPlanSmartNav(planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const prefs = _readPlanPrefs(pid);
  const g = window.APP_CONFIG || {};
  const out = {};
  out.smartNav = (typeof prefs.smartNav === "boolean") ? prefs.smartNav
               : (g.smartNav === true);
  out.smartNavRadiusM = Number.isFinite(Number(prefs.smartNavRadiusM))
    ? Number(prefs.smartNavRadiusM)
    : (Number.isFinite(Number(g.smartNavRadiusM)) ? Number(g.smartNavRadiusM)
                                                  : DEFAULT_CONFIG.smartNavRadiusM);
  out.smartNavHeadingWeight = Number.isFinite(Number(prefs.smartNavHeadingWeight))
    ? Number(prefs.smartNavHeadingWeight)
    : (Number.isFinite(Number(g.smartNavHeadingWeight)) ? Number(g.smartNavHeadingWeight)
                                                        : DEFAULT_CONFIG.smartNavHeadingWeight);
  return out;
}

// Écrit pour LE PLAN COURANT et applique à chaud. `patch` = sous-ensemble de
// { smartNav, smartNavRadiusM, smartNavHeadingWeight }.
function setPlanSmartNav(planId, patch) {
  const pid = planId || window._currentLoadedPlanId || "default";
  if (!patch || typeof patch !== "object") return;
  const prefs = _readPlanPrefs(pid);
  if (typeof patch.smartNav === "boolean") prefs.smartNav = patch.smartNav;
  ["smartNavRadiusM", "smartNavHeadingWeight"].forEach(function (k) {
    const v = Number(patch[k]);
    // Hors bornes = saisie fautive, pas une préférence.
    if (Number.isFinite(v) && v > 0) prefs[k] = v;
  });
  _writePlanPrefs(pid, prefs);
  // ⚠️ Appliqué tout de suite : le tracker lit APP_CONFIG, pas les prefs.
  if (typeof prefs.smartNav === "boolean") APP_CONFIG.smartNav = prefs.smartNav;
  if (Number.isFinite(Number(prefs.smartNavRadiusM))) APP_CONFIG.smartNavRadiusM = Number(prefs.smartNavRadiusM);
  if (Number.isFinite(Number(prefs.smartNavHeadingWeight))) APP_CONFIG.smartNavHeadingWeight = Number(prefs.smartNavHeadingWeight);
  window.APP_CONFIG = APP_CONFIG;
  console.log("[Config] smartNav (plan " + pid + ") →", JSON.stringify(patch));
}

// Calibration du Nord, dans [0, 360[. Cascade : pref du plan (Réglages › Calibrer le Nord) → plan-config
// `plan.northOffsetDeg` (générateur avancé) → 0 (Nord en haut).
function getPlanNorthOffset(planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const prefs = _readPlanPrefs(pid);
  if (typeof prefs.northOffsetDeg === "number" && Number.isFinite(prefs.northOffsetDeg)) {
    return _normalizeAngleDeg(prefs.northOffsetDeg);
  }
  if (window.APP_CONFIG && typeof window.APP_CONFIG.northOffsetDeg === "number") {
    return _normalizeAngleDeg(window.APP_CONFIG.northOffsetDeg);
  }
  return 0;
}

// Le Nord de ce plan a-t-il été calibré (pref du plan ou plan-config) ? Sinon getPlanNorthOffset rend 0 par
// défaut : « Nord en haut » n'est qu'une supposition (rose de la vue 3D : « haut du plan »).
function getPlanNorthCalibre(planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const prefs = _readPlanPrefs(pid);
  if (typeof prefs.northOffsetDeg === "number" && Number.isFinite(prefs.northOffsetDeg)) return true;
  const brut = window.PLAN_CONFIG && window.PLAN_CONFIG.plan ? window.PLAN_CONFIG.plan.northOffsetDeg : undefined;
  return brut !== undefined && brut !== null && brut !== "" && Number.isFinite(Number(brut));
}

// Écrit pour le plan (string ou number, normalisé) et émet `kta:northOffsetChange` : tracker, boussole et rose des
// vents se re-rendent sans reload.
function setPlanNorthOffset(planId, value) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const newValue = _normalizeAngleDeg(value);
  const prefs = _readPlanPrefs(pid);
  prefs.northOffsetDeg = newValue;
  _writePlanPrefs(pid, prefs);
  console.log("[Config] northOffsetDeg (plan " + pid + ") →", newValue + "°");
  try {
    window.dispatchEvent(new CustomEvent("kta:northOffsetChange", {
      detail: { planId: pid, northOffsetDeg: newValue }
    }));
  } catch(e) {}
}

// Retire la pref du plan : la cascade retombe sur le plan-config ou 0 (bouton « Réinitialiser »).
function resetPlanNorthOffset(planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const prefs = _readPlanPrefs(pid);
  delete prefs.northOffsetDeg;
  _writePlanPrefs(pid, prefs);
  console.log("[Config] northOffsetDeg (plan " + pid + ") reset → cascade fallback");
  try {
    window.dispatchEvent(new CustomEvent("kta:northOffsetChange", {
      detail: { planId: pid, northOffsetDeg: getPlanNorthOffset(pid) }
    }));
  } catch(e) {}
}

// Échelle PAR PLAN (px/m), pref `scale` : cascade pref > plan-config > défaut.
// 🩸 Un réglage écrit dans APP_CONFIG seulement en mémoire est perdu au reload (buildAppConfigFromPlan relit le
// plan-config) : il doit être persisté ici.
function getPlanScale(planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const prefs = _readPlanPrefs(pid);
  if (typeof prefs.scale === "number" && Number.isFinite(prefs.scale) && prefs.scale > 0) {
    return prefs.scale;
  }
  return null;   // pas d'override → l'appelant garde la valeur plan-config
}

function setPlanScale(planId, value) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const v = Number(value);
  if (!Number.isFinite(v) || v <= 0) return false;   // refus, pas de clamp
  const prefs = _readPlanPrefs(pid);
  prefs.scale = v;
  _writePlanPrefs(pid, prefs);
  console.log("[Config] scale (plan " + pid + ") →", v, "px/m");
  return true;
}
// 🩸 À appeler une fois l'id du plan connu (lancerApplication), jamais depuis buildAppConfigFromPlan : on y lirait
// la pref du plan précédent.
function appliquerScalePerPlan() {
  const v = getPlanScale();
  if (v != null && window.APP_CONFIG) {
    window.APP_CONFIG.scale = v;
    console.log("[Config] échelle per-plan appliquée :", v, "px/m (prioritaire sur plan-config)");
  }
}
window.getPlanScale = getPlanScale;
window.setPlanScale = setPlanScale;
window.appliquerScalePerPlan = appliquerScalePerPlan;

// ── Podomètre et départ du tracker ──────────────────────
// Bornes = celles de l'écran de saisie (interfaceConfig.js). ⚠️ Refus SEC, pas de clamp : une valeur hors bornes
// est un bug d'appelant, la corriger en silence le masquerait.
const PODO_BORNES = {
  stepLength:    { min: 0,   max: 1.5  },
  // La magnitude inclut la gravité (~9,81 au repos) : un seuil < 10 est toujours franchi.
  stepThreshold: { min: 10,  max: 30   },
  stepCooldown:  { min: 300, max: 3000 },
  startX:        { min: 0,   max: Infinity },
  startY:        { min: 0,   max: Infinity }
};

// Les trois réglages de podomètre sont GLOBAUX (`app_user_prefs`) : un seul écrivain (Réglages, setGlobalPodometre)
// et un seul lecteur (_appliquerPodometreGlobal). startX/startY restent par plan (setPlanTracking).
const PODO_CLES = ["stepLength", "stepThreshold", "stepCooldown"];
// Options du comptage des pas, GLOBALES elles aussi (`app_user_prefs`), avec leur valeur d'usine. ⚠️ contrat : une
// option absente des préférences vaut sa valeur d'usine ; tout ce qui change le comportement du tracker est éteint
// à l'usine. Écrivain : setGlobalPodoOption ; lecteur : _appliquerPodometreGlobal.
//   podoNouveau : comptage par pics (js/ktaPodometre.js > creer) à la place du comptage à seuil fixe.
//   podoLongGalerie : avec la navigation intelligente, le pas avance de toute sa longueur le long du tracé.
//   podoCadence : la longueur du pas suit la cadence (KtaPodometre.longueurSelonCadence).
//   podoApprendre : proposer une taille de pas d'après les trajets entre deux « Je suis ici » (js/podoAssistant.js).
//     Allumé à l'usine (décision produit) : il ne fait que proposer, rien n'est appliqué sans accord.
const PODO_OPTIONS = Object.freeze({ podoNouveau: false, podoLongGalerie: false, podoCadence: false,
                                     podoApprendre: true });
// Cadence de marche de référence (pas par seconde), mesurée par le calibrage « marche 20 pas » ; sert à
// `podoCadence`. Globale, bornée ; absente = PODO_CADENCE_REF.usine.
const PODO_CADENCE_REF = Object.freeze({ usine: 1.8, min: 0.5, max: 3.5 });
function _appliquerPodometreGlobal(cible, saved) {
  PODO_CLES.forEach(function (k) {
    const v = Number(saved && saved[k]);
    const b = PODO_BORNES[k];
    if (Number.isFinite(v) && v >= b.min && v <= b.max) cible[k] = v;
  });
  Object.keys(PODO_OPTIONS).forEach(function (k) {
    cible[k] = (saved && typeof saved[k] === "boolean") ? saved[k] : PODO_OPTIONS[k];
  });
  const ref = Number(saved && saved.podoCadenceRef);
  cible.podoCadenceRef = (ref >= PODO_CADENCE_REF.min && ref <= PODO_CADENCE_REF.max) ? ref : PODO_CADENCE_REF.usine;
}
// `valeur` : pas par seconde dans les bornes, ou null pour revenir à l'usine.
function setGlobalPodoCadenceRef(valeur) {
  const v = Number(valeur);
  if (valeur !== null && !(v >= PODO_CADENCE_REF.min && v <= PODO_CADENCE_REF.max)) return false;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem("app_user_prefs") || "{}"); } catch (e) { saved = {}; }
  if (valeur === null) delete saved.podoCadenceRef; else saved.podoCadenceRef = Math.round(v * 100) / 100;
  if (window.APP_CONFIG) window.APP_CONFIG.podoCadenceRef = valeur === null ? PODO_CADENCE_REF.usine : saved.podoCadenceRef;
  _ecrireStockage("app_user_prefs", JSON.stringify(saved));
  return true;
}
// `valeur` : booléen, ou null pour revenir à l'usine (clé retirée des préférences).
function setGlobalPodoOption(cle, valeur) {
  if (!Object.prototype.hasOwnProperty.call(PODO_OPTIONS, cle)) return false;
  if (valeur !== null && typeof valeur !== "boolean") return false;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem("app_user_prefs") || "{}"); } catch (e) { saved = {}; }
  if (valeur === null) delete saved[cle]; else saved[cle] = valeur;
  if (window.APP_CONFIG) window.APP_CONFIG[cle] = valeur === null ? PODO_OPTIONS[cle] : valeur;
  _ecrireStockage("app_user_prefs", JSON.stringify(saved));
  console.log("[Config] 👣 option du podomètre " + cle + " →", valeur);
  return true;
}
function setGlobalPodometre(patch) {
  if (!patch || typeof patch !== "object") return false;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem("app_user_prefs") || "{}"); } catch (e) { saved = {}; }
  let n = 0;
  PODO_CLES.forEach(function (k) {
    if (!(k in patch)) return;
    if (patch[k] === null) { delete saved[k]; if (window.APP_CONFIG) window.APP_CONFIG[k] = TRACKING_USINE[k]; n++; return; }   // retour à l'usine
    const v = Number(patch[k]);
    const b = PODO_BORNES[k];
    if (!Number.isFinite(v) || v < b.min || v > b.max) return;
    saved[k] = v;
    if (window.APP_CONFIG) window.APP_CONFIG[k] = v;
    n++;
  });
  if (!n) return false;
  _ecrireStockage("app_user_prefs", JSON.stringify(saved));
  console.log("[Config] 👣 podomètre global →", n, "réglage(s) enregistré(s)");
  return true;
}
// Migration : d'anciens réglages de podomètre saisis PAR PLAN deviennent le réglage global, une seule fois (premier
// plan rouvert), puis sont retirés des prefs du plan. Ceux d'un plan-config ne migrent pas (pas un choix de l'user).
function _migrerPodometreParPlan(pid, prefs) {
  const aMigrer = {};
  let any = false;
  PODO_CLES.forEach(function (k) { if (k in prefs) { aMigrer[k] = prefs[k]; delete prefs[k]; any = true; } });
  if (!any) return false;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem("app_user_prefs") || "{}"); } catch (e) {}
  const dejaGlobal = PODO_CLES.some(function (k) { return Number.isFinite(Number(saved[k])); });
  if (!dejaGlobal) {
    setGlobalPodometre(aMigrer);
    console.log("[Config] 👣 podomètre : réglages du plan " + pid + " promus en réglage global (migration v1.96.0)");
  }
  _writePlanPrefs(pid, prefs);
  return true;
}

function setPlanTracking(planId, patch) {
  const pid = planId || window._currentLoadedPlanId || "default";
  if (!patch || typeof patch !== "object") return false;
  const prefs = _readPlanPrefs(pid);
  let n = 0;
  Object.keys(PODO_BORNES).forEach(function (k) {
    if (!(k in patch)) return;
    if (PODO_CLES.indexOf(k) >= 0) { console.warn("[Config] 👣 " + k + " est global depuis v1.96.0 : utiliser setGlobalPodometre"); return; }
    const v = Number(patch[k]);
    const b = PODO_BORNES[k];
    if (!Number.isFinite(v) || v < b.min || v > b.max) return;
    prefs[k] = v; n++;
  });
  if (!n) return false;
  _writePlanPrefs(pid, prefs);
  console.log("[Config] podomètre (plan " + pid + ") →", n, "réglage(s) enregistré(s)");
  return true;
}

// 🩸 Même contrainte qu'appliquerScalePerPlan : une fois l'id du plan connu.
function appliquerTrackingPerPlan() {
  const pid = window._currentLoadedPlanId || "default";
  const prefs = _readPlanPrefs(pid);
  if (!window.APP_CONFIG) return;
  if (_migrerPodometreParPlan(pid, prefs)) {
    // Le global vient peut-être d'être posé : rejoué sur la config courante.
    try { _appliquerPodometreGlobal(window.APP_CONFIG, JSON.parse(localStorage.getItem("app_user_prefs") || "{}")); } catch (e) {}
  }
  Object.keys(PODO_BORNES).forEach(function (k) {
    if (PODO_CLES.indexOf(k) >= 0) return;   // global, jamais par plan
    const v = Number(prefs[k]);
    const b = PODO_BORNES[k];
    if (!Number.isFinite(v) || v < b.min || v > b.max) return;
    window.APP_CONFIG[k] = v;
    console.log("[Config] " + k + " per-plan appliqué :", v);
  });
}
window.setPlanTracking         = setPlanTracking;
window.appliquerTrackingPerPlan = appliquerTrackingPerPlan;
window.setGlobalPodometre      = setGlobalPodometre;
window.setGlobalPodoOption     = setGlobalPodoOption;
window.setGlobalPodoCadenceRef = setGlobalPodoCadenceRef;
window.KTA_PODO_OPTIONS        = PODO_OPTIONS;

// 🩸 Même contrainte pour la nav intelligente : une fois l'id du plan connu.
function appliquerSmartNavPerPlan() {
  const v = getPlanSmartNav();
  APP_CONFIG.smartNav              = v.smartNav === true;
  APP_CONFIG.smartNavRadiusM       = v.smartNavRadiusM;
  APP_CONFIG.smartNavHeadingWeight = v.smartNavHeadingWeight;
  window.APP_CONFIG = APP_CONFIG;
  console.log("[Config] smartNav applique pour ce plan :", v.smartNav);
}
window.appliquerSmartNavPerPlan = appliquerSmartNavPerPlan;

// ── Profondeur des niveaux ──────────────────────
// ⚠️ Référence : la SURFACE, négatif vers le bas (décision produit) ; un profil ne lit que des différences.
// Trois états : absent = NON RENSEIGNÉ (jamais inventé : ça changerait les distances en silence) · nombre = mètres
// sous la surface · null = SANS PROFONDEUR explicite (ex. niveau +1 de l'import SIG : convention d'empilement de
// deux relevés du même endroit, pas un étage). absent et null sortent du profil (jonctions en 2D) ; seul
// l'affichage les distingue.
const PROF_NIVEAU0_DEFAUT = -25;   // mètres sous la surface
const PROF_PAS_DEFAUT     = 5;     // mètres entre deux étages

// Profondeurs d'un plan : { "<niveau>": nombre|null }, {} = rien renseigné. Cascade : pref du plan → plan-config.
function getPlanProfondeurs(planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const prefs = _readPlanPrefs(pid);
  if (prefs.niveauxProfondeur && typeof prefs.niveauxProfondeur === "object") {
    return prefs.niveauxProfondeur;
  }
  // 🩸 PLAN_CONFIG = le plan OUVERT : il ne répond pas pour un autre plan (itinéraire inter-plans).
  if (planId && window._currentLoadedPlanId && planId !== window._currentLoadedPlanId) return {};
  const duPlan = window.PLAN_CONFIG && window.PLAN_CONFIG.plan
                 && window.PLAN_CONFIG.plan.niveauxProfondeur;
  return (duPlan && typeof duPlan === "object") ? duPlan : {};
}

// Sols, hauteurs, planchers ou noyés des niveaux changés : `kta:niveauxVerticauxChange` (la carte regrise les
// structures d'un niveau entremêlé, structures.js > ktaPrevoirStructuresRecoupe ; la pastille suit l'état noyé).
function _signalerNiveauxVerticaux() {
  try { window.dispatchEvent(new CustomEvent("kta:niveauxVerticauxChange")); } catch (e) { /* vieux navigateur */ }
}

function setPlanProfondeurs(planId, table) {
  const pid = planId || window._currentLoadedPlanId || "default";
  if (!table || typeof table !== "object") return false;
  const propre = {};
  Object.keys(table).forEach(function (k) {
    if (!/^-?\d+$/.test(k)) return;
    const v = table[k];
    if (v === null) { propre[k] = null; return; }   // sans profondeur, explicite
    const n = Number(v);
    if (Number.isFinite(n)) propre[k] = n;
  });
  const prefs = _readPlanPrefs(pid);
  prefs.niveauxProfondeur = propre;
  _writePlanPrefs(pid, prefs);
  _signalerNiveauxVerticaux();
  console.log("[Config] profondeurs (plan " + pid + ") →", propre);
  return true;
}

// Profondeur d'UN niveau, ou null (non renseignée et sans profondeur se traitent pareil).
// ⚠️ contrat : toujours null sur le plan ouvert s'il n'a qu'UN niveau. Sa profondeur, facultative, ne sert qu'à l'outil
// Sous-sol (qui lit getPlanProfondeurs) : itinéraire, profil en long, 3D, Secours et exports lisent ici et restent les
// mêmes, saisie ou non. 🩸 Ses objets portent un niveau 0 ou aucun : un KMZ en enterrerait la moitié.
function getProfondeurNiveau(niveau, planId) {
  const ouvert = !planId || !window._currentLoadedPlanId || planId === window._currentLoadedPlanId;
  if (ouvert && window.APP_CONFIG && window.APP_CONFIG.multiLevel === false) return null;
  const t = getPlanProfondeurs(planId);
  const v = t[String(niveau)];
  return Number.isFinite(v) ? v : null;
}

// Table PROPOSÉE à la saisie (niveau 0 = -25 m, pas de 5 m) : un réseau réel n'a pas de pas régulier, tout reste
// éditable.
function proposerProfondeurs(niveaux, niveau0, pas) {
  const z0 = Number.isFinite(niveau0) ? niveau0 : PROF_NIVEAU0_DEFAUT;
  const dz = Number.isFinite(pas) && pas > 0 ? pas : PROF_PAS_DEFAUT;
  const out = {};
  (Array.isArray(niveaux) ? niveaux : []).forEach(function (n) {
    if (Number.isInteger(n)) out[String(n)] = z0 + n * dz;
  });
  return out;
}

window.getPlanProfondeurs   = getPlanProfondeurs;
window.setPlanProfondeurs   = setPlanProfondeurs;
window.getProfondeurNiveau  = getProfondeurNiveau;
window.proposerProfondeurs  = proposerProfondeurs;

// ── Géométrie verticale des niveaux : hauteur de galerie, écart avec le niveau du dessus ──────────────────────
// ⚠️ contrat (vue 3D, ⛏️ Volume exploité, et tout ce qui place un niveau en hauteur) : la position verticale d'un
// niveau se lit par getNiveauVertical(niveau, planId), jamais en relisant les tables :
//   { niveau, solM, hauteurM, plafondM, ecartM, sourceHauteur }
//   solM     = profondeur du sol (= getProfondeurNiveau : null si non renseignée ou « sans profondeur »)
//   hauteurM = hauteur de galerie, toujours un nombre > 0 (HAUTEUR_GALERIE_DEFAUT sans réglage)
//   plafondM = solM + hauteurM (null sans sol)
//   ecartM   = sol du niveau n + 1 − plafond du niveau n (null si l'un des deux sols manque) ; NÉGATIF = entremêlé
//              d'autant (−1,5 : le plafond monte 1,5 m au-dessus du sol du niveau du dessus)
//   sourceHauteur = "pref" | "plan" | "defaut"
//   plancherM = épaisseur de roche sous le sol du niveau, RÉGLÉE (> 0, PLANCHER_NIVEAU_DEFAUT sans réglage) ;
//               sourcePlancher = "pref" | "plan" | "defaut". ⚠️ Elle ne sert que là où les sols ne disent rien (sol de
//               ce niveau ou de celui du dessous non renseigné) : avec deux sols, l'épaisseur EST l'écart du niveau du
//               dessous (galerieEmprise.js > denivele, la seule lecture : vue 3D, galerie inclinée, sol abaissé qui
//               débouche). Niveau ENTREMÊLÉ (écart du niveau du dessous négatif) : le plancher réglé est l'épaisseur
//               de la DALLE sous son sol (vue3dNiveaux.js > _epDalleEntre) ; sans réglage, DALLE_ENTRE_DEFAUT.
//   noye     = niveau NOYÉ (tout le niveau sous l'eau, retenu par ses fronts) : obstacle dur de l'itinéraire
//              (pathfinder.js > _niveauNoye), pastille de la carte ; sourceNoye = "pref" | "plan" | "defaut".
//              ⚠️ Plan multi-niveau seulement : un plan à un niveau n'a jamais de niveau noyé (getNiveauxNoyes).
// Une seule vérité verticale : le SOL (niveauxProfondeur, que l'itinéraire lit déjà) et la HAUTEUR (niveauxHauteur).
// L'écart n'est jamais stocké : le garder en plus des sols ferait deux vérités qui se contredisent, le stocker à la
// place ferait bouger les sols (donc les distances de l'itinéraire) à chaque hauteur changée. Saisir un écart
// déplace le sol du niveau et ceux du dessous (ecartVersProfondeurs).
// Cascade de la hauteur d'un niveau : pref du niveau (`niveauxHauteur`) → ancienne pref unique du plan
// (`hauteurGalerieM`, plus écrite, relue pour ne rien perdre) → plan-config (`plan.niveauxHauteur`) → défaut.
// Cascade du plancher : pref du niveau (`niveauxPlancher`) → plan-config (`plan.niveauxPlancher`) → défaut.
// Cascade du noyé : pref du niveau (`niveauxNoye`, vrai OU faux : la pref peut lever un noyé du plan) → plan-config
// (`plan.niveauxNoye`, vrai seulement) → faux.
// 🩸 Plan à un seul niveau : le niveau `null` des appelants se range sous la clé "0".
// Garde-fou : scripts/check-niveaux-verticaux.js
const HAUTEUR_GALERIE_DEFAUT = 2;   // m, comme ⛏️ Volume exploité et la vue 3D
const PLANCHER_NIVEAU_DEFAUT = 2;   // m de roche entre deux niveaux dont les sols ne sont pas renseignés
const DALLE_ENTRE_DEFAUT = 0.5;     // m de dalle sous le sol d'un niveau entremêlé sans plancher réglé (décision produit)

function _cleNiveau(niveau) {
  const n = Number(niveau);
  return (niveau === null || niveau === undefined || !Number.isInteger(n)) ? "0" : String(n);
}
function _hauteurValide(v) { return typeof v === "number" && Number.isFinite(v) && v > 0; }
function _tableHauteursPropre(t) {
  const out = {};
  if (!t || typeof t !== "object") return out;
  Object.keys(t).forEach(function (k) {
    if (!/^-?\d+$/.test(k) || t[k] === null || t[k] === "") return;
    const v = Number(t[k]);
    if (_hauteurValide(v)) out[k] = v;
  });
  return out;
}
function _arrondiMm(v) { return Math.round(v * 1000) / 1000; }

// Hauteurs du plan-config. 🩸 Même limite que getPlanProfondeurs : PLAN_CONFIG ne répond que pour le plan ouvert.
function _hauteursDuPlan(planId) {
  if (planId && window._currentLoadedPlanId && planId !== window._currentLoadedPlanId) return {};
  const p = window.PLAN_CONFIG && window.PLAN_CONFIG.plan;
  return _tableHauteursPropre(p && p.niveauxHauteur);
}

// Hauteur d'un niveau sans les prefs (plan-config, sinon défaut) : la valeur à laquelle « ↺ » revient.
function getHauteurNiveauDuPlan(niveau, planId) {
  const v = _hauteursDuPlan(planId)[_cleNiveau(niveau)];
  return _hauteurValide(v) ? v : HAUTEUR_GALERIE_DEFAUT;
}

function _hauteurResolue(niveau, planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const k = _cleNiveau(niveau);
  const prefs = _readPlanPrefs(pid);
  const parNiveau = _tableHauteursPropre(prefs.niveauxHauteur)[k];
  if (_hauteurValide(parNiveau)) return { m: parNiveau, source: "pref" };
  if (_hauteurValide(prefs.hauteurGalerieM)) return { m: prefs.hauteurGalerieM, source: "pref" };
  const duPlan = _hauteursDuPlan(planId)[k];
  if (_hauteurValide(duPlan)) return { m: duPlan, source: "plan" };
  return { m: HAUTEUR_GALERIE_DEFAUT, source: "defaut" };
}

function getHauteurNiveau(niveau, planId) { return _hauteurResolue(niveau, planId).m; }

// Planchers du plan-config. 🩸 Même limite que _hauteursDuPlan : PLAN_CONFIG ne répond que pour le plan ouvert.
function _planchersDuPlan(planId) {
  if (planId && window._currentLoadedPlanId && planId !== window._currentLoadedPlanId) return {};
  const p = window.PLAN_CONFIG && window.PLAN_CONFIG.plan;
  return _tableHauteursPropre(p && p.niveauxPlancher);
}

// Plancher d'un niveau sans les prefs (plan-config, sinon défaut) : la valeur à laquelle « ↺ » revient.
function getPlancherNiveauDuPlan(niveau, planId) {
  const v = _planchersDuPlan(planId)[_cleNiveau(niveau)];
  return _hauteurValide(v) ? v : PLANCHER_NIVEAU_DEFAUT;
}

function _plancherResolu(niveau, planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const k = _cleNiveau(niveau);
  const parNiveau = _tableHauteursPropre(_readPlanPrefs(pid).niveauxPlancher)[k];
  if (_hauteurValide(parNiveau)) return { m: parNiveau, source: "pref" };
  const duPlan = _planchersDuPlan(planId)[k];
  if (_hauteurValide(duPlan)) return { m: duPlan, source: "plan" };
  return { m: PLANCHER_NIVEAU_DEFAUT, source: "defaut" };
}

// Calcul pur (ni prefs ni plan) : partagé par l'accès, la saisie de ⚙️ et le Générateur.
// `profondeurs` = { "<n>": nombre|null } ; `hauteurDe(clé)` = hauteur du niveau de cette clé.
function calculerNiveauVertical(niveau, profondeurs, hauteurDe) {
  const k = _cleNiveau(niveau);
  const t = (profondeurs && typeof profondeurs === "object") ? profondeurs : {};
  const sol = Number.isFinite(t[k]) ? t[k] : null;
  const h = hauteurDe(k);
  const dessus = t[String(Number(k) + 1)];
  const plafond = sol === null ? null : _arrondiMm(sol + h);
  return {
    niveau: Number(k), solM: sol, hauteurM: h, plafondM: plafond,
    ecartM: (plafond !== null && Number.isFinite(dessus)) ? _arrondiMm(dessus - plafond) : null
  };
}

// ── Niveau noyé ──
// Table propre { "<n>": booléen } ; `seulVrai` (plan-config) ne garde que les vrais : le plan ne dit que « noyé ».
function _tableNoyePropre(t, seulVrai) {
  const out = {};
  if (!t || typeof t !== "object") return out;
  Object.keys(t).forEach(function (k) {
    if (!/^-?\d+$/.test(k)) return;
    if (t[k] === true) out[k] = true;
    else if (t[k] === false && !seulVrai) out[k] = false;
  });
  return out;
}
// Noyés du plan-config. 🩸 Même limite que _hauteursDuPlan : PLAN_CONFIG ne répond que pour le plan ouvert.
function _noyesDuPlan(planId) {
  if (planId && window._currentLoadedPlanId && planId !== window._currentLoadedPlanId) return {};
  const p = window.PLAN_CONFIG && window.PLAN_CONFIG.plan;
  return _tableNoyePropre(p && p.niveauxNoye, true);
}
// Résolution pure (pref du plan, plan-config) → { noye, source } : partagée avec l'inter-plans (interPlanLinks.js),
// qui lit les tables d'un plan non chargé.
function resoudreNiveauNoye(niveau, prefsNoye, planNoye) {
  const k = _cleNiveau(niveau);
  const pr = _tableNoyePropre(prefsNoye, false), pl = _tableNoyePropre(planNoye, true);
  if (Object.prototype.hasOwnProperty.call(pr, k)) return { noye: pr[k], source: "pref" };
  if (pl[k] === true) return { noye: true, source: "plan" };
  return { noye: false, source: "defaut" };
}
// Niveaux noyés (entiers, du haut vers le bas) d'après les deux tables : `niveaux` = niveaux à juger (absent : ceux
// qu'elles citent).
function niveauxNoyesDe(prefsNoye, planNoye, niveaux) {
  const vus = {};
  (Array.isArray(niveaux) ? niveaux.map(String)
    : Object.keys(_tableNoyePropre(prefsNoye, false)).concat(Object.keys(_tableNoyePropre(planNoye, true))))
    .forEach(function (k) { if (/^-?\d+$/.test(k)) vus[k] = 1; });
  return Object.keys(vus).filter(function (k) { return resoudreNiveauNoye(k, prefsNoye, planNoye).noye; })
    .map(Number).sort(function (a, b) { return b - a; });
}
function _noyeResolu(niveau, planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  return resoudreNiveauNoye(niveau, _readPlanPrefs(pid).niveauxNoye, _noyesDuPlan(planId));
}
function _planMultiNiveau(planId) {
  const ouvert = !planId || !window._currentLoadedPlanId || planId === window._currentLoadedPlanId;
  return ouvert && !!(window.APP_CONFIG && window.APP_CONFIG.multiLevel === true);
}
// Niveaux noyés du plan ouvert (entiers, du haut vers le bas) ; [] pour un plan à un niveau.
// ⚠️ contrat : la seule liste que lit l'itinéraire (pathfinder.js > _niveauxNoyesDuPlan) et Vérifier le plan.
function getNiveauxNoyes(planId) {
  if (!_planMultiNiveau(planId)) return [];
  const pid = planId || window._currentLoadedPlanId || "default";
  return niveauxNoyesDe(_readPlanPrefs(pid).niveauxNoye, _noyesDuPlan(planId));
}
// Niveau noyé d'après le plan-config seul (la valeur à laquelle « ↺ » revient).
function getNiveauNoyeDuPlan(niveau, planId) { return _noyesDuPlan(planId)[_cleNiveau(niveau)] === true; }

function getNiveauVertical(niveau, planId) {
  const r = _hauteurResolue(niveau, planId);
  const out = calculerNiveauVertical(niveau, getPlanProfondeurs(planId), function () { return r.m; });
  out.sourceHauteur = r.source;
  const pl = _plancherResolu(niveau, planId);
  out.plancherM = pl.m;
  out.sourcePlancher = pl.source;
  const ny = _noyeResolu(niveau, planId);
  out.noye = ny.noye && _planMultiNiveau(planId);
  out.sourceNoye = ny.source;
  return out;
}

// Tous les niveaux connus du plan (sols, hauteurs, niveaux du plan ouvert), du haut vers le bas.
function getPlanNiveauxVerticaux(planId, niveaux) {
  let liste = Array.isArray(niveaux) ? niveaux.slice() : null;
  if (!liste) {
    const vus = {};
    const pid = planId || window._currentLoadedPlanId || "default";
    const ouvert = !planId || !window._currentLoadedPlanId || planId === window._currentLoadedPlanId;
    Object.keys(getPlanProfondeurs(planId)).forEach(function (k) { vus[k] = 1; });
    Object.keys(_hauteursDuPlan(planId)).forEach(function (k) { vus[k] = 1; });
    Object.keys(_tableHauteursPropre(_readPlanPrefs(pid).niveauxHauteur)).forEach(function (k) { vus[k] = 1; });
    Object.keys(_planchersDuPlan(planId)).forEach(function (k) { vus[k] = 1; });
    Object.keys(_tableHauteursPropre(_readPlanPrefs(pid).niveauxPlancher)).forEach(function (k) { vus[k] = 1; });
    Object.keys(_noyesDuPlan(planId)).forEach(function (k) { vus[k] = 1; });
    Object.keys(_tableNoyePropre(_readPlanPrefs(pid).niveauxNoye, false)).forEach(function (k) { vus[k] = 1; });
    const lv = window.APP_CONFIG && window.APP_CONFIG.availableLevels;
    if (ouvert && Array.isArray(lv)) lv.forEach(function (n) { vus[String(n)] = 1; });
    liste = Object.keys(vus).filter(function (k) { return /^-?\d+$/.test(k); }).map(Number);
  }
  return liste.filter(Number.isInteger).sort(function (a, b) { return b - a; })
    .map(function (n) { return getNiveauVertical(n, planId); });
}

// Sols après saisie de l'écart du niveau `niveau` : son sol devient sol(n + 1) − hauteur − écart, et les niveaux
// du dessous qui ont un sol suivent du même déplacement (leurs écarts sont gardés). Rend une NOUVELLE table, ou
// null si le niveau du dessus n'a pas de sol (l'écart n'a alors aucun point d'appui).
function ecartVersProfondeurs(profondeurs, hauteurs, niveau, ecart) {
  const t = Object.assign({}, profondeurs || {});
  const k = _cleNiveau(niveau);
  const dessus = t[String(Number(k) + 1)];
  const hSaisie = Number(hauteurs && hauteurs[k]);
  const h = _hauteurValide(hSaisie) ? hSaisie : HAUTEUR_GALERIE_DEFAUT;
  const e = (ecart === null || ecart === "") ? Number.NaN : Number(ecart);
  if (!Number.isFinite(dessus) || !Number.isFinite(e)) return null;
  const nouveau = _arrondiMm(dessus - h - e);
  const ancien = t[k];
  t[k] = nouveau;
  if (Number.isFinite(ancien)) {
    const delta = nouveau - ancien;
    Object.keys(t).forEach(function (j) {
      if (Number(j) < Number(k) && Number.isFinite(t[j])) t[j] = _arrondiMm(t[j] + delta);
    });
  }
  return t;
}

// Sols après calage d'UN niveau sur une profondeur lue (js/sousSolCalage.js) : son sol devient `sol` (négatif vers le bas)
// et TOUS les niveaux qui ont un sol suivent du même déplacement, au-dessus comme au-dessous : aucun écart ne change.
// Rend une NOUVELLE table, ou null si ce niveau n'a pas de sol.
function decalerProfondeurs(profondeurs, niveau, sol) {
  const t = Object.assign({}, profondeurs || {}), ancien = t[_cleNiveau(niveau)];
  if (!Number.isFinite(ancien) || !Number.isFinite(sol)) return null;
  const delta = _arrondiMm(sol - ancien);
  Object.keys(t).forEach(function (k) { if (Number.isFinite(t[k])) t[k] = _arrondiMm(t[k] + delta); });
  return t;
}

// Correction locale d'UNE hauteur (vue 3D, ⛏️ Volume exploité). Refus si ≤ 0.
function setHauteurNiveau(niveau, value, planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const v = Number(value);
  if (!_hauteurValide(v)) return false;
  const prefs = _readPlanPrefs(pid);
  const t = _tableHauteursPropre(prefs.niveauxHauteur);
  t[_cleNiveau(niveau)] = v;
  prefs.niveauxHauteur = t;
  _writePlanPrefs(pid, prefs);
  _signalerNiveauxVerticaux();
  return true;
}

// Correction de toute la table (⚙️ Réglages du plan) : seule une hauteur qui diffère de celle du plan reste en
// pref, sinon une mise à jour du plan ne passerait plus. L'ancienne pref unique est remplacée par la table.
function setPlanHauteursNiveaux(planId, table) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const propre = _tableHauteursPropre(table);
  const garde = {};
  Object.keys(propre).forEach(function (k) {
    if (propre[k] !== getHauteurNiveauDuPlan(Number(k), planId)) garde[k] = propre[k];
  });
  const prefs = _readPlanPrefs(pid);
  delete prefs.hauteurGalerieM;
  if (Object.keys(garde).length) prefs.niveauxHauteur = garde; else delete prefs.niveauxHauteur;
  _writePlanPrefs(pid, prefs);
  _signalerNiveauxVerticaux();
  console.log("[Config] hauteurs des niveaux (plan " + pid + ") →", garde);
  return true;
}

// Correction de toute la table des planchers (⚙️ Réglages du plan) : `table` ne porte que les planchers RÉGLÉS
// (profondeurNiveaux.js > lireTable : un champ laissé au défaut n'y est pas) ; seul celui qui diffère du plan-config
// reste en pref. ⚠️ Comparé au plan-config seul, pas au défaut : 2 m saisis comme dalle d'un niveau entremêlé
// doivent rester réglés (sans réglage, la dalle vaut DALLE_ENTRE_DEFAUT, pas PLANCHER_NIVEAU_DEFAUT).
function setPlanPlanchersNiveaux(planId, table) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const propre = _tableHauteursPropre(table);
  const duPlan = _planchersDuPlan(planId);
  const garde = {};
  Object.keys(propre).forEach(function (k) {
    if (propre[k] !== duPlan[k]) garde[k] = propre[k];
  });
  const prefs = _readPlanPrefs(pid);
  if (Object.keys(garde).length) prefs.niveauxPlancher = garde; else delete prefs.niveauxPlancher;
  _writePlanPrefs(pid, prefs);
  _signalerNiveauxVerticaux();
  console.log("[Config] planchers des niveaux (plan " + pid + ") →", garde);
  return true;
}

// Correction de la table des noyés (⚙️ Réglages du plan) : `table` = { "<n>": booléen } de la saisie ; seul l'état
// qui diffère du plan-config reste en pref (faux compris : la pref lève alors un noyé du plan).
function setPlanNiveauxNoyes(planId, table) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const propre = _tableNoyePropre(table, false);
  const duPlan = _noyesDuPlan(planId);
  const garde = {};
  Object.keys(propre).forEach(function (k) {
    if (propre[k] !== (duPlan[k] === true)) garde[k] = propre[k];
  });
  const prefs = _readPlanPrefs(pid);
  if (Object.keys(garde).length) prefs.niveauxNoye = garde; else delete prefs.niveauxNoye;
  _writePlanPrefs(pid, prefs);
  _signalerNiveauxVerticaux();
  console.log("[Config] niveaux noyés (plan " + pid + ") →", garde);
  return true;
}

// « ↺ Valeurs du plan » : sols, hauteurs, planchers et noyés reviennent au plan-config (prefs retirées).
function effacerReglagesNiveaux(planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const prefs = _readPlanPrefs(pid);
  delete prefs.niveauxProfondeur;
  delete prefs.niveauxHauteur;
  delete prefs.niveauxPlancher;
  delete prefs.niveauxNoye;
  delete prefs.hauteurGalerieM;
  _writePlanPrefs(pid, prefs);
  _signalerNiveauxVerticaux();
  return true;
}

window.HAUTEUR_GALERIE_DEFAUT  = HAUTEUR_GALERIE_DEFAUT;
window.getNiveauVertical       = getNiveauVertical;
window.getPlanNiveauxVerticaux = getPlanNiveauxVerticaux;
window.calculerNiveauVertical  = calculerNiveauVertical;
window.ecartVersProfondeurs    = ecartVersProfondeurs;
window.decalerProfondeurs      = decalerProfondeurs;
window.getHauteurNiveau        = getHauteurNiveau;
window.getHauteurNiveauDuPlan  = getHauteurNiveauDuPlan;
window.setHauteurNiveau        = setHauteurNiveau;
window.setPlanHauteursNiveaux  = setPlanHauteursNiveaux;
window.effacerReglagesNiveaux  = effacerReglagesNiveaux;
window.PLANCHER_NIVEAU_DEFAUT   = PLANCHER_NIVEAU_DEFAUT;
window.DALLE_ENTRE_DEFAUT       = DALLE_ENTRE_DEFAUT;
window.getPlancherNiveauDuPlan = getPlancherNiveauDuPlan;
window.setPlanPlanchersNiveaux = setPlanPlanchersNiveaux;
window.getNiveauxNoyes         = getNiveauxNoyes;
window.getNiveauNoyeDuPlan     = getNiveauNoyeDuPlan;
window.setPlanNiveauxNoyes     = setPlanNiveauxNoyes;
window.resoudreNiveauNoye      = resoudreNiveauNoye;
window.niveauxNoyesDe          = niveauxNoyesDe;

// ── Raccords ignorés (🔗 Raccords à vérifier, js/raccordsTraces.js) ──────────────────────
// Par plan, pref `raccordsIgnores` = clés d'écart (chaînes) que l'auteur a déclarées voulues ; absente → [].
// Plafond RACCORDS_IGNORES_MAX (les plus anciennes partent) : la pref vit dans localStorage.
const RACCORDS_IGNORES_MAX = 2000;
function getPlanRaccordsIgnores(planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const v = _readPlanPrefs(pid).raccordsIgnores;
  return Array.isArray(v) ? v.filter(function (k) { return typeof k === "string" && k; }) : [];
}
function setPlanRaccordsIgnores(planId, cles) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const prefs = _readPlanPrefs(pid);
  const liste = Array.isArray(cles) ? cles.filter(function (k) { return typeof k === "string" && k; }) : [];
  if (liste.length) prefs.raccordsIgnores = liste.slice(-RACCORDS_IGNORES_MAX);
  else delete prefs.raccordsIgnores;
  _writePlanPrefs(pid, prefs);
  return true;
}
window.getPlanRaccordsIgnores = getPlanRaccordsIgnores;
window.setPlanRaccordsIgnores = setPlanRaccordsIgnores;

// ── « Vu, normal » de « Vérifier le plan » (js/verifierPlan.js) ──────────────────────
// Par plan, pref `verifVus` = clés de constat (« contrôle|identité[|identité…] ») déclarées normales sur CET appareil
// (avis personnel, jamais synchronisé ni exporté) ; absente → []. Même plafond que les raccords ignorés.
function getPlanVerifVus(planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const v = _readPlanPrefs(pid).verifVus;
  return Array.isArray(v) ? v.filter(function (k) { return typeof k === "string" && k; }) : [];
}
function setPlanVerifVus(planId, cles) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const prefs = _readPlanPrefs(pid);
  const liste = Array.isArray(cles) ? cles.filter(function (k) { return typeof k === "string" && k; }) : [];
  if (liste.length) prefs.verifVus = liste.slice(-RACCORDS_IGNORES_MAX);
  else delete prefs.verifVus;
  _writePlanPrefs(pid, prefs);
  return true;
}
window.getPlanVerifVus = getPlanVerifVus;
window.setPlanVerifVus = setPlanVerifVus;

// ── Point du plan où les profondeurs des niveaux sont vraies (« Coupe du terrain », js/sousSolCoupe.js) ─────
// Par plan, pref `pointSol` = { fx, fy }, en FRACTION de l'image (0 à 1 depuis son coin haut gauche) : une image refaite à
// une autre résolution le laisse à sa place. Propre à CET appareil, jamais exporté (profileExportImport.js) ; absent → null.
function _pointSolValide(p) {
  return !!p && Number.isFinite(p.fx) && Number.isFinite(p.fy) && Math.abs(p.fx) < 10 && Math.abs(p.fy) < 10;
}
function getPlanPointSol(planId) {
  const p = _readPlanPrefs(planId || window._currentLoadedPlanId || "default").pointSol;
  return _pointSolValide(p) ? { fx: p.fx, fy: p.fy } : null;
}
function setPlanPointSol(planId, p) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const prefs = _readPlanPrefs(pid);
  if (_pointSolValide(p)) prefs.pointSol = { fx: p.fx, fy: p.fy };
  else delete prefs.pointSol;
  _writePlanPrefs(pid, prefs);
  return true;
}
window.getPlanPointSol = getPlanPointSol;
window.setPlanPointSol = setPlanPointSol;

// ── Profondeurs calées sur un forage (outil Sous-sol, js/sousSolCalage.js) ─────
// Par plan, pref `calageForage` = { lus: [{ id, nom, niveau, lu (m sous la surface), toit (vrai : toit du vide, faux : sol) }],
//   sert (id du forage qui sert, ou null), avant: { sols (table de la pref, ou null : celle du plan), point, sert } (pour
//   annuler), apres: { sols, point } (ce que le calage a posé) }. Propre à CET appareil, jamais exporté.
// ⚠️ contrat : `sert` et l'annulation ne valent que tant que les sols sont ceux du calage. Une saisie faite ensuite dans les
//   Réglages gagne, l'annuler l'effacerait. Se lit par getPlanCalageForage, qui rend { lus, sert, annulable }.
const FORAGES_LUS_MAX = 50;
function _memesSols(a, b) {
  const ka = Object.keys(a || {}), kb = Object.keys(b || {});
  return ka.length === kb.length && ka.every(function (k) { return a[k] === b[k]; });
}
function _memePoint(a, b) { return a && b ? a.fx === b.fx && a.fy === b.fy : !a && !b; }
function _lusValides(l) {
  return (Array.isArray(l) ? l : []).filter(function (f) {
    return f && typeof f.id === "string" && Number.isInteger(f.niveau) && Number.isFinite(f.lu) && f.lu > 0;
  });
}
function getPlanCalageForage(planId) {
  const prefs = _readPlanPrefs(planId || window._currentLoadedPlanId || "default"), c = prefs.calageForage || {};
  const enPlace = !!c.sert && !!c.apres && !!prefs.niveauxProfondeur && _memesSols(prefs.niveauxProfondeur, c.apres.sols);
  return { lus: _lusValides(c.lus), sert: enPlace ? c.sert : null, annulable: enPlace && !!c.avant };
}
// Retient ce qu'on a lu dans un forage, sans rien changer aux profondeurs.
function noterForageLu(planId, lu) {
  const pid = planId || window._currentLoadedPlanId || "default", prefs = _readPlanPrefs(pid);
  const c = Object.assign({}, prefs.calageForage);
  if (!_lusValides([lu]).length) return false;
  c.lus = _lusValides(c.lus).filter(function (f) { return f.id !== lu.id; })
    .concat({ id: lu.id, nom: String(lu.nom || ""), niveau: lu.niveau, lu: lu.lu, toit: lu.toit === true }).slice(-FORAGES_LUS_MAX);
  prefs.calageForage = c;
  _writePlanPrefs(pid, prefs);
  return true;
}
// Pose la table `sols` (decalerProfondeurs) et le point du forage, et garde l'état d'avant.
function calerPlanSurForage(planId, sols, point, lu) {
  const pid = planId || window._currentLoadedPlanId || "default", p0 = _readPlanPrefs(pid);
  const avant = { sols: p0.niveauxProfondeur || null, point: getPlanPointSol(pid), sert: getPlanCalageForage(pid).sert };
  if (!_pointSolValide(point) || !noterForageLu(pid, lu) || !setPlanProfondeurs(pid, sols)) return false;
  setPlanPointSol(pid, point);
  const prefs = _readPlanPrefs(pid), c = prefs.calageForage;
  const inchange = avant.sert === lu.id && _memesSols(avant.sols, prefs.niveauxProfondeur) && _memePoint(avant.point, prefs.pointSol);
  if (!inchange) c.avant = avant;    // revalider la même chose ne doit pas faire oublier l'état d'avant
  c.sert = lu.id;
  c.apres = { sols: prefs.niveauxProfondeur, point: prefs.pointSol };
  _writePlanPrefs(pid, prefs);
  return true;
}
// Un pas en arrière : sols d'avant (pref retirée si le plan donnait les siens) ; le point, seulement s'il est encore celui
// du calage. Ce qui a été lu reste noté.
function annulerCalageForage(planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  if (!getPlanCalageForage(pid).annulable) return false;
  const prefs = _readPlanPrefs(pid), c = prefs.calageForage, avant = c.avant;
  if (avant.sols) prefs.niveauxProfondeur = avant.sols; else delete prefs.niveauxProfondeur;
  if (_memePoint(prefs.pointSol, c.apres.point)) {
    if (avant.point) prefs.pointSol = avant.point; else delete prefs.pointSol;
  }
  c.sert = avant.sert;
  c.apres = { sols: avant.sols, point: avant.point };
  delete c.avant;
  _writePlanPrefs(pid, prefs);
  _signalerNiveauxVerticaux();
  return true;
}
window.getPlanCalageForage = getPlanCalageForage;
window.noterForageLu       = noterForageLu;
window.calerPlanSurForage  = calerPlanSurForage;
window.annulerCalageForage = annulerCalageForage;

// ── Rendu de la vue 3D (js/vue3d.js) : "mixte", "structures" ou "galerie", retenu par plan ──────────────────
// Par plan, pref `vue3dRendu` (le choix de l'utilisateur) ; absente → null. Autre valeur refusée.
// ⚠️ contrat : le rendu à afficher se lit par getRenduVue3D, jamais en relisant pref ou plan-config :
//   choix retenu (getPlanRenduVue3D) → plan-config `plan.vue3dRendu` (Générateur) → "mixte" (décision produit).
// Une valeur inconnue du plan-config est ignorée (un ancien plan ou un ZIP abîmé s'ouvre en mixte).
const RENDUS_VUE3D = ["mixte", "structures", "galerie"];
function _renduVue3DValide(v) { return RENDUS_VUE3D.indexOf(v) >= 0 ? v : null; }
// 🩸 Même limite que getPlanProfondeurs : PLAN_CONFIG ne répond que pour le plan ouvert.
function getPlanRenduVue3DDuPlan(planId) {
  if (planId && window._currentLoadedPlanId && planId !== window._currentLoadedPlanId) return null;
  const p = window.PLAN_CONFIG && window.PLAN_CONFIG.plan;
  return _renduVue3DValide(p && p.vue3dRendu);
}
function getRenduVue3D(planId) {
  return getPlanRenduVue3D(planId) || getPlanRenduVue3DDuPlan(planId) || "mixte";
}
function getPlanRenduVue3D(planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const v = _readPlanPrefs(pid).vue3dRendu;
  return _renduVue3DValide(v);
}
function setPlanRenduVue3D(planId, value) {
  if (!_renduVue3DValide(value)) return false;
  const pid = planId || window._currentLoadedPlanId || "default";
  const prefs = _readPlanPrefs(pid);
  prefs.vue3dRendu = value;
  _writePlanPrefs(pid, prefs);
  return true;
}
window.getPlanRenduVue3D = getPlanRenduVue3D;
window.setPlanRenduVue3D = setPlanRenduVue3D;
window.getPlanRenduVue3DDuPlan = getPlanRenduVue3DDuPlan;
window.getRenduVue3D = getRenduVue3D;

// ── Ciel qui descend sur l'eau (js/vue3dEau.js) : "toujours", "noyee" ou "jamais", retenu par plan ──────────────
// Par plan, pref `vue3dCielEau` (le choix fait sur cet appareil) ; absente → null. Autre valeur refusée.
// ⚠️ contrat : le cran à appliquer se lit par getCielEauVue3D, jamais en relisant pref ou plan-config :
//   choix de l'appareil (getPlanCielEauVue3D) → plan-config `plan.vue3dCielEau` (Générateur) → "noyee" (décision
//   produit : l'eau à l'air ne fait plus descendre le plafond, la Noyée garde son siphon).
const CIELS_EAU_VUE3D = ["toujours", "noyee", "jamais"];
function _cielEauValide(v) { return CIELS_EAU_VUE3D.indexOf(v) >= 0 ? v : null; }
// 🩸 Même limite que getPlanRenduVue3DDuPlan : PLAN_CONFIG ne répond que pour le plan ouvert.
function getPlanCielEauVue3DDuPlan(planId) {
  if (planId && window._currentLoadedPlanId && planId !== window._currentLoadedPlanId) return null;
  const p = window.PLAN_CONFIG && window.PLAN_CONFIG.plan;
  return _cielEauValide(p && p.vue3dCielEau);
}
function getPlanCielEauVue3D(planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  return _cielEauValide(_readPlanPrefs(pid).vue3dCielEau);
}
function getCielEauVue3D(planId) {
  return getPlanCielEauVue3D(planId) || getPlanCielEauVue3DDuPlan(planId) || "noyee";
}
// `value` null : le choix de l'appareil est retiré (le plan-config, sinon le défaut, revient).
function setPlanCielEauVue3D(planId, value) {
  if (value !== null && !_cielEauValide(value)) return false;
  const pid = planId || window._currentLoadedPlanId || "default";
  const prefs = _readPlanPrefs(pid);
  if (value === null) delete prefs.vue3dCielEau; else prefs.vue3dCielEau = value;
  _writePlanPrefs(pid, prefs);
  return true;
}
window.CIELS_EAU_VUE3D = CIELS_EAU_VUE3D;
window.getPlanCielEauVue3D = getPlanCielEauVue3D;
window.getPlanCielEauVue3DDuPlan = getPlanCielEauVue3DDuPlan;
window.getCielEauVue3D = getCielEauVue3D;
window.setPlanCielEauVue3D = setPlanCielEauVue3D;

// ── 📏 Distance totale : case « Tous les niveaux » (js/interfaceDistanceTotale.js), retenue par plan ──────────
// Par plan, pref `distTotTousNiveaux` ; absente → false (le niveau affiché seul compte).
function getPlanDistTotTousNiveaux(planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  return _readPlanPrefs(pid).distTotTousNiveaux === true;
}
function setPlanDistTotTousNiveaux(planId, value) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const prefs = _readPlanPrefs(pid);
  if (value === true) prefs.distTotTousNiveaux = true;
  else delete prefs.distTotTousNiveaux;
  _writePlanPrefs(pid, prefs);
  return true;
}
window.getPlanDistTotTousNiveaux = getPlanDistTotTousNiveaux;
window.setPlanDistTotTousNiveaux = setPlanDistTotTousNiveaux;

// ── Vue d'édition de la 3D retenue, par plan, sur cet appareil (vue3dApi.js > _retenirEdition) ──────────────────
// Pref `vue3dEdition` = { on: bool, recul: m, inclinaison: ° } ; absente ou illisible → null (hauteur d'yeux, zoom et
// inclinaison par défaut). Bornes appliquées par la vue. La place de la caméra libre ne se retient pas.
function getPlanEditionVue3D(planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const v = _readPlanPrefs(pid).vue3dEdition;
  if (!v || typeof v !== "object") return null;
  return { on: v.on === true, recul: Number.isFinite(v.recul) ? v.recul : null,
    inclinaison: Number.isFinite(v.inclinaison) ? v.inclinaison : null };
}
function setPlanEditionVue3D(planId, value) {
  if (!value || typeof value !== "object") return false;
  const pid = planId || window._currentLoadedPlanId || "default";
  const prefs = _readPlanPrefs(pid);
  prefs.vue3dEdition = { on: value.on === true, recul: Number.isFinite(value.recul) ? value.recul : null,
    inclinaison: Number.isFinite(value.inclinaison) ? value.inclinaison : null };
  _writePlanPrefs(pid, prefs);
  return true;
}
window.getPlanEditionVue3D = getPlanEditionVue3D;
window.setPlanEditionVue3D = setPlanEditionVue3D;

// ── Réglages de la vue 3D sur CET appareil : lecture et écriture communes ────────────────────────────────────────
// 🩸 Stockage du site plein ou refusé (setItem lève) : chaque réglage est relu du stockage à chaque usage (case de la
// tuile ⚙️ comprise), il ne basculait donc plus — la case restait sur l'ancien état alors que le toucher était reçu.
// L'écriture refusée garde la valeur pour la page (_V3D_PAGE, relue avant le stockage) ; une écriture qui passe
// l'efface. _ecrireReglageV3D rend true si la valeur est retenue sur l'appareil.
const _V3D_PAGE = {};
function _lireReglageV3D(cle) {
  if (Object.prototype.hasOwnProperty.call(_V3D_PAGE, cle)) return _V3D_PAGE[cle];
  try { return localStorage.getItem(cle); } catch (e) { return null; }
}
function _ecrireReglageV3D(cle, v) {
  if (!_ecrireStockage(cle, v)) { _V3D_PAGE[cle] = v; return false; }
  delete _V3D_PAGE[cle];
  return true;
}

// ── Commandes de la vue 3D : « Pavé classique » au lieu du joystick au téléphone, réglage de CET appareil ──────
// localStorage["myktamap_v3d_pave_v1"] = "1" | "0" (défaut : joystick). Lu à l'ouverture de la vue
// (vue3dInterface.js > _commandesVoulues) ; au PC (pointeur fin) le pavé est là de toute façon.
const V3D_PAVE_CLE = "myktamap_v3d_pave_v1";
function getVue3DPave() {
  return _lireReglageV3D(V3D_PAVE_CLE) === "1";
}
function setVue3DPave(oui) {
  return _ecrireReglageV3D(V3D_PAVE_CLE, oui ? "1" : "0");
}
window.getVue3DPave = getVue3DPave;
window.setVue3DPave = setVue3DPave;

// ── Images par seconde de la vue 3D, réglage de CET appareil, proposé dans le Mode Développeur (devMode.js) ─────
// localStorage["myktamap_v3d_ips_v1"] = "1" | "0" (défaut : éteint). Lu à l'ouverture de la vue (vue3dApi.js > ouvrir),
// sans effet quand le Mode Développeur est éteint.
const V3D_IPS_CLE = "myktamap_v3d_ips_v1";
function getVue3DIps() {
  return _lireReglageV3D(V3D_IPS_CLE) === "1";
}
function setVue3DIps(oui) {
  return _ecrireReglageV3D(V3D_IPS_CLE, oui ? "1" : "0");
}
window.getVue3DIps = getVue3DIps;
window.setVue3DIps = setVue3DIps;

// ── Boussole de la vue 3D (rose en bas à gauche) : montrée ou non, réglage de CET appareil ─────────────────────
// localStorage["myktamap_v3d_boussole_v1"] = "0" (masquée) | "1" ; absente → montrée. Réglée dans la tuile ⚙️ de la
// vue (vue3dInterface.js > _basculerBoussole).
const V3D_BOUSSOLE_CLE = "myktamap_v3d_boussole_v1";
function getVue3DBoussole() {
  return _lireReglageV3D(V3D_BOUSSOLE_CLE) !== "0";
}
function setVue3DBoussole(oui) {
  return _ecrireReglageV3D(V3D_BOUSSOLE_CLE, oui ? "1" : "0");
}
window.getVue3DBoussole = getVue3DBoussole;
window.setVue3DBoussole = setVue3DBoussole;

// ── Mini-carte de la vue 3D (médaillon en haut à droite) : montrée ou non, réglage de CET appareil ───────────────
// localStorage["myktamap_v3d_minicarte_v1"] = "0" (masquée) | "1" ; absente → montrée. Réglée dans la tuile ⚙️ de la
// vue, à côté de la boussole (vue3dOutils.js > _basculerMiniCarte).
const V3D_MINICARTE_CLE = "myktamap_v3d_minicarte_v1";
function getVue3DMiniCarte() {
  return _lireReglageV3D(V3D_MINICARTE_CLE) !== "0";
}
function setVue3DMiniCarte(oui) {
  return _ecrireReglageV3D(V3D_MINICARTE_CLE, oui ? "1" : "0");
}
window.getVue3DMiniCarte = getVue3DMiniCarte;
window.setVue3DMiniCarte = setVue3DMiniCarte;

// ── Lignes au sol de la vue 3D (rubans des tracés, liseré des galeries, ronds d'intersection) : réglage de CET appareil
// localStorage["myktamap_v3d_lignessol_v1"] = "0" (masquées) | "1" ; absente → montrées. Réglée dans la tuile ⚙️ de la
// vue (vue3dOutils.js > _basculerLignesSol) ; la carte 2D n'en sait rien (ses filtres ≡ restent la seule règle des tracés).
const V3D_LIGNES_SOL_CLE = "myktamap_v3d_lignessol_v1";
function getVue3DLignesSol() {
  return _lireReglageV3D(V3D_LIGNES_SOL_CLE) !== "0";
}
function setVue3DLignesSol(oui) {
  return _ecrireReglageV3D(V3D_LIGNES_SOL_CLE, oui ? "1" : "0");
}
window.getVue3DLignesSol = getVue3DLignesSol;
window.setVue3DLignesSol = setVue3DLignesSol;

// ── Guidage dans la vue 3D : pas de réglage propre, c'est celui de l'app (itiGuidage.js > getPref / setPref) ──
// 🩸 L'ancienne clé de la vue (localStorage["myktamap_v3d_guidage_v1"]) est ignorée puis retirée : un « 0 » qui y
// reste ne coupe pas le guidage 2D d'un appareil à son insu (décision produit).
try { localStorage.removeItem("myktamap_v3d_guidage_v1"); } catch (e) { /* stockage indisponible : rien à retirer */ }

// ── Qualité graphique de la vue 3D, réglage de CET appareil ───────────────────────────────────────────────────────
// localStorage["myktamap_v3d_qualite_v1"] = un cran de V3D_QUALITES, chacun contenant le précédent : "desactive"
// (couleurs exactes de la légende, sol et plafond noirs), "bas" (textures), "moyen" (textures HD : 512 px et grain de
// détail de près), "eleve" (rendu enrichi, vue3dEnrichi.js), "ultra" (le même et ses effets les
// plus lourds, vue3dEnrichi.js > ULTRA). Réglé dans la tuile ⚙️ de la vue (vue3dOutils.js > reglerQualite).
// Absent → les trois réglages d'avant (V3D_QUALITE_AVANT), relus sans rien écrire et retirés au premier choix retenu ;
// aucun touché → défaut selon l'appareil (décision produit) : "bas" au doigt (window.ktaAppareilTactile : en HD,
// quatre fois plus de pixels à dessiner à l'ouverture et à garder en mémoire), "moyen" au pointeur fin.
// ⚠️ contrat (décision produit) : "eleve" et "ultra" ne sont le défaut d'aucun appareil ; un "eleve" retenu, ou un ancien
// réglage repris, ne devient jamais "ultra" tout seul.
const V3D_QUALITE_CLE = "myktamap_v3d_qualite_v1";
const V3D_QUALITES = ["desactive", "bas", "moyen", "eleve", "ultra"];
const V3D_QUALITE_AVANT = { textures: "myktamap_v3d_textures_v1", hd: "myktamap_v3d_textures_hd_v1",
  enrichi: "myktamap_v3d_rendu_enrichi_v1" };
function getVue3DQualite() {
  const v = _lireReglageV3D(V3D_QUALITE_CLE);
  if (V3D_QUALITES.indexOf(v) >= 0) return v;
  if (_lireReglageV3D(V3D_QUALITE_AVANT.textures) === "0") return "desactive";
  if (_lireReglageV3D(V3D_QUALITE_AVANT.enrichi) === "1") return "eleve";
  const hd = _lireReglageV3D(V3D_QUALITE_AVANT.hd);
  if (hd === "1" || hd === "0") return hd === "1" ? "moyen" : "bas";
  return typeof window.ktaAppareilTactile === "function" && window.ktaAppareilTactile() ? "bas" : "moyen";
}
function setVue3DQualite(cran) {
  if (V3D_QUALITES.indexOf(cran) < 0) return false;
  if (!_ecrireReglageV3D(V3D_QUALITE_CLE, cran)) return false;
  Object.keys(V3D_QUALITE_AVANT).forEach(function (k) {
    try { localStorage.removeItem(V3D_QUALITE_AVANT[k]); } catch (e) { /* stockage indisponible : le cran est retenu */ }
  });
  return true;
}
window.V3D_QUALITES = V3D_QUALITES;
window.getVue3DQualite = getVue3DQualite;
window.setVue3DQualite = setVue3DQualite;

// ── Fiches des objets au toucher dans la vue 3D (structure, zone, tracé), réglage de CET appareil ───────────────
// localStorage["myktamap_v3d_fiches_objets_v1"] = "0" (coupé) | "1" ; absente → selon le pointeur (décision produit) :
// coupé au doigt (window.ktaAppareilTactile, pointer: coarse : une fiche ouverte par erreur gêne l'écran), ouvert au
// pointeur fin. Réglé dans la tuile ⚙️ de la vue (vue3dOutils.js > _basculerFichesObjets). ⚠️ contrat : un panneau de POI
// ouvre toujours sa fiche ; une greffe `fiches: false` coupe tout, quel que soit ce réglage.
const V3D_FICHES_CLE = "myktamap_v3d_fiches_objets_v1";
function getVue3DFichesObjets() {
  const v = _lireReglageV3D(V3D_FICHES_CLE);
  if (v === "1" || v === "0") return v === "1";
  return !(typeof window.ktaAppareilTactile === "function" && window.ktaAppareilTactile());
}
function setVue3DFichesObjets(oui) {
  return _ecrireReglageV3D(V3D_FICHES_CLE, oui ? "1" : "0");
}
window.getVue3DFichesObjets = getVue3DFichesObjets;
window.setVue3DFichesObjets = setVue3DFichesObjets;

// ── Portée de la vue 3D (brouillard, profondeur, lampe, tuiles), réglage de CET appareil ────────────────────────
// localStorage["myktamap_v3d_portee_v2"] = mètres entiers, bornés à V3D_PORTEE ; absente ou illisible → défaut.
// Ancienne clé _v1 (le défaut y valait 30 m) lue tant que la nouvelle est absente, 30 = le défaut ; jamais réécrite.
// Réglée par le curseur de la tuile ⚙️ (vue3dDeplacement.js > reglerPortee). ⚠️ contrat : la borne haute coûte des tuiles et
// du temps par image (mesures : checkup-vue-3d.js, KTA_V3D_PERF) ; ne la monter qu'avec de nouvelles mesures.
const V3D_PORTEE_CLE = "myktamap_v3d_portee_v2";
const V3D_PORTEE_ANCIENNE = { cle: "myktamap_v3d_portee_v1", defaut: 30 };
const V3D_PORTEE = { min: 15, max: 100, defaut: 40 };
function _bornerPortee(v) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(V3D_PORTEE.min, Math.min(V3D_PORTEE.max, n)) : V3D_PORTEE.defaut;
}
function getVue3DPortee() {
  const v = _lireReglageV3D(V3D_PORTEE_CLE);
  if (v !== null) return _bornerPortee(v);
  const vieux = _lireReglageV3D(V3D_PORTEE_ANCIENNE.cle);
  return vieux === null || Number(vieux) === V3D_PORTEE_ANCIENNE.defaut ? V3D_PORTEE.defaut : _bornerPortee(vieux);
}
function setVue3DPortee(m) {
  const v = _bornerPortee(m);
  _ecrireReglageV3D(V3D_PORTEE_CLE, String(v));
  return v;
}
window.V3D_PORTEE = V3D_PORTEE;
window.getVue3DPortee = getVue3DPortee;
window.setVue3DPortee = setVue3DPortee;

// ── Distance des points dans la vue 3D (panneaux de POI à hauteur d'yeux), réglage de CET appareil ───────────────
// localStorage["myktamap_v3d_points_v1"] = mètres entiers, bornés à V3D_POINTS, ou "tout" (toute la portée) ; absente
// ou illisible → défaut. Réglée par le curseur de la tuile ⚙️ (vue3dDeplacement.js > reglerPoints) ; ce qu'elle ne
// borne jamais : vue3dObjets.js > _majPanneaux. Le getter rend Infinity pour "tout".
const V3D_POINTS_CLE = "myktamap_v3d_points_v1";
const V3D_POINTS = { min: 5, max: 100, pas: 5, defaut: 15 };
function _bornerPoints(v) {
  if (v === "tout" || Number(v) > V3D_POINTS.max) return Infinity;
  const n = Math.round(Number(v));
  return Number.isFinite(n) && v !== "" ? Math.max(V3D_POINTS.min, n) : V3D_POINTS.defaut;
}
function getVue3DPoints() {
  const v = _lireReglageV3D(V3D_POINTS_CLE);
  return v === null ? V3D_POINTS.defaut : _bornerPoints(v);
}
function setVue3DPoints(m) {
  const v = _bornerPoints(m);
  _ecrireReglageV3D(V3D_POINTS_CLE, v === Infinity ? "tout" : String(v));
  return v;
}
window.V3D_POINTS = V3D_POINTS;
window.getVue3DPoints = getVue3DPoints;
window.setVue3DPoints = setVue3DPoints;

// ── 🛡️ Portée limitée de la vue 3D (anti-crash mémoire), réglage de CET appareil ───────────────────────────────
// localStorage["myktamap_v3d_limiter_portee_v1"] = "0" (décochée) | "1" ; absente ou illisible → cochée (portée
// bornée à V3D_PORTEE, recul et scène plafonnés : vue3dDeplacement.js > _limitee). ["myktamap_v3d_portee_tout_v1"] = "1" : cran
// « Tout le plan » du curseur de portée, qui ne vaut que décochée. ⚠️ contrat (décision produit) : au doigt
// (window.ktaAppareilTactile), la vue la recoche à chaque ouverture (vue3dApi.js > ouvrir) ; au pointeur fin, décochée
// reste décochée.
const V3D_LIMITER_PORTEE_CLE = "myktamap_v3d_limiter_portee_v1";
const V3D_PORTEE_TOUT_CLE = "myktamap_v3d_portee_tout_v1";
function getVue3DLimiterPortee() {
  return _lireReglageV3D(V3D_LIMITER_PORTEE_CLE) !== "0";
}
function setVue3DLimiterPortee(oui) {
  _ecrireReglageV3D(V3D_LIMITER_PORTEE_CLE, oui ? "1" : "0");
  return !!oui;
}
function getVue3DPorteeTout() {
  return _lireReglageV3D(V3D_PORTEE_TOUT_CLE) === "1";
}
function setVue3DPorteeTout(oui) {
  _ecrireReglageV3D(V3D_PORTEE_TOUT_CLE, oui ? "1" : "0");
  return !!oui;
}
window.getVue3DLimiterPortee = getVue3DLimiterPortee;
window.setVue3DLimiterPortee = setVue3DLimiterPortee;
window.getVue3DPorteeTout = getVue3DPorteeTout;
window.setVue3DPorteeTout = setVue3DPorteeTout;

// ── Niveaux montrés par la vue 3D, réglage de CET appareil ──────────────────────────────────────────────────────
// localStorage["myktamap_v3d_niveaux_vus_v1"] = "voisins" (le niveau actif et ceux juste au-dessus et au-dessous) |
// "tous" | "mien" (le niveau actif seul) ; absente ou illisible → "voisins". ⚠️ contrat (décision produit) : au doigt
// (window.ktaAppareilTactile), la vue revient à « voisins » à chaque ouverture (vue3dNiveaux.js > _niveauxVusVoulu, la
// mémoire d'un téléphone) ; au pointeur fin, le choix est retenu.
const V3D_NIVEAUX_VUS = ["voisins", "tous", "mien"];
const V3D_NIVEAUX_VUS_CLE = "myktamap_v3d_niveaux_vus_v1";
function getVue3DNiveauxVus() {
  const v = _lireReglageV3D(V3D_NIVEAUX_VUS_CLE);
  return V3D_NIVEAUX_VUS.indexOf(v) >= 0 ? v : "voisins";
}
function setVue3DNiveauxVus(v) {
  const ok = V3D_NIVEAUX_VUS.indexOf(v) >= 0 ? v : "voisins";
  _ecrireReglageV3D(V3D_NIVEAUX_VUS_CLE, ok);
  return ok;
}
// localStorage["myktamap_v3d_estomper_v1"] = "1" | "0" ; absente ou illisible → "1" (décision produit : estompés par
// défaut, retenu sur l'appareil, au doigt comme au pointeur). En vue d'édition seulement, les autres niveaux montrés
// sont estompés (vue3dNiveaux.js > _estomperVoisins) ; à hauteur d'yeux, rien ne change.
const V3D_ESTOMPER_CLE = "myktamap_v3d_estomper_v1";
function getVue3DEstomper() {
  return _lireReglageV3D(V3D_ESTOMPER_CLE) !== "0";
}
function setVue3DEstomper(oui) {
  _ecrireReglageV3D(V3D_ESTOMPER_CLE, oui ? "1" : "0");
  return !!oui;
}
window.getVue3DEstomper = getVue3DEstomper;
window.setVue3DEstomper = setVue3DEstomper;
window.V3D_NIVEAUX_VUS = V3D_NIVEAUX_VUS;
window.getVue3DNiveauxVus = getVue3DNiveauxVus;
window.setVue3DNiveauxVus = setVue3DNiveauxVus;

// ── Lampe de la vue 3D : intensité, faisceau, Plein jour, place, réglages de CET appareil ───────────────────────
// localStorage["myktamap_v3d_lampe_intensite_v2"] = % entier (V3D_LAMPE.intensite, 100 = vue3d.js > LAMPE.cent),
// ["myktamap_v3d_faisceau_v1"] = ° entiers de cône total (V3D_LAMPE.faisceau), ["myktamap_v3d_jour_v1"] = "1" | "0" ;
// absente ou illisible → défaut. Réglés dans la tuile ⚙️ (vue3dDeplacement.js > reglerLampe, reglerFaisceau, reglerPleinJour).
// ["myktamap_v3d_lampe_place_v1"] = "main" (défaut, décision produit) | "frontale" : d'où part la lumière au cran Ultra,
// le seul où la lampe quitte l'œil (vue3dOmbres.js > OMBRES.places, vue3dDeplacement.js > reglerLampePlace).
// Anciennes clés, lues tant que la nouvelle est absente, jamais réécrites : myktamap_v3d_lampe_intensite_v1 (autre
// échelle : ses V3D_LAMPE_ANCIENNE.cent % valent 100 ; son 100, le défaut d'alors, rend le défaut ; toute autre valeur
// garde la même lampe, au pas de 5 près) et myktamap_v3d_lampe_v1 ("normale" | "forte" = 200 % de l'ancienne échelle
// | "jour" = Plein jour).
// ⚠️ contrat : c'est la préférence ; la vue peut l'ignorer un temps (greffe qui fige les réglages) sans la réécrire.
const V3D_LAMPE = { intensite: { min: 20, max: 230, defaut: 100 }, faisceau: { min: 40, max: 160, defaut: 71 } };
const V3D_LAMPE_ANCIENNE = { cle: "myktamap_v3d_lampe_intensite_v1", cent: 130, defaut: 100, forte: 200 };
const V3D_LAMPE_ANCIENNE_CLE = "myktamap_v3d_lampe_v1";
const V3D_LAMPE_INTENSITE_CLE = "myktamap_v3d_lampe_intensite_v2";
const V3D_FAISCEAU_CLE = "myktamap_v3d_faisceau_v1";
const V3D_JOUR_CLE = "myktamap_v3d_jour_v1";
const V3D_LAMPE_PLACE_CLE = "myktamap_v3d_lampe_place_v1";
function _bornerLampe(v, b) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(b.min, Math.min(b.max, n)) : b.defaut;
}
function _ancienneLampeV3D() {
  try { return localStorage.getItem(V3D_LAMPE_ANCIENNE_CLE); } catch (e) { return null; }
}
function getVue3DLampeIntensite() {
  const v = _lireReglageV3D(V3D_LAMPE_INTENSITE_CLE);
  if (v !== null) return _bornerLampe(v, V3D_LAMPE.intensite);
  const A = V3D_LAMPE_ANCIENNE, vieux = _lireReglageV3D(A.cle);
  const p = vieux !== null ? Number(vieux) : _ancienneLampeV3D() === "forte" ? A.forte : A.defaut;
  return p === A.defaut ? V3D_LAMPE.intensite.defaut : _bornerLampe(Math.round(p * 100 / A.cent / 5) * 5, V3D_LAMPE.intensite);
}
function setVue3DLampeIntensite(p) {
  const v = _bornerLampe(p, V3D_LAMPE.intensite);
  _ecrireReglageV3D(V3D_LAMPE_INTENSITE_CLE, String(v));
  return v;
}
function getVue3DFaisceau() {
  const v = _lireReglageV3D(V3D_FAISCEAU_CLE);
  return v === null ? V3D_LAMPE.faisceau.defaut : _bornerLampe(v, V3D_LAMPE.faisceau);
}
function setVue3DFaisceau(d) {
  const v = _bornerLampe(d, V3D_LAMPE.faisceau);
  _ecrireReglageV3D(V3D_FAISCEAU_CLE, String(v));
  return v;
}
function getVue3DPleinJour() {
  const v = _lireReglageV3D(V3D_JOUR_CLE);
  return v === null ? _ancienneLampeV3D() === "jour" : v === "1";
}
function setVue3DPleinJour(oui) {
  _ecrireReglageV3D(V3D_JOUR_CLE, oui ? "1" : "0");
  return !!oui;
}
function getVue3DLampePlace() {
  return _lireReglageV3D(V3D_LAMPE_PLACE_CLE) === "frontale" ? "frontale" : "main";
}
function setVue3DLampePlace(place) {
  const v = place === "frontale" ? "frontale" : "main";
  _ecrireReglageV3D(V3D_LAMPE_PLACE_CLE, v);
  return v;
}
window.V3D_LAMPE = V3D_LAMPE;
window.getVue3DLampeIntensite = getVue3DLampeIntensite;
window.setVue3DLampeIntensite = setVue3DLampeIntensite;
window.getVue3DFaisceau = getVue3DFaisceau;
window.setVue3DFaisceau = setVue3DFaisceau;
window.getVue3DPleinJour = getVue3DPleinJour;
window.setVue3DPleinJour = setVue3DPleinJour;
window.getVue3DLampePlace = getVue3DLampePlace;
window.setVue3DLampePlace = setVue3DLampePlace;

// ── Estimation du point B de géoréférencement ──────────────────────
// GPS d'UN seul point A + échelle fiable (px/m) + Nord calibré suffisent à DÉDUIRE B.
// Math : Δpixels → mètres (échelle), rotation ANTI-horaire de +northOffsetDeg (image → géographique : offset 90°,
// un vecteur vers la droite de l'image devient plein Nord), puis mètres → degrés par le plan tangent du moteur
// (`KmzExport.decalerGps`, le même que le calage "local" : B tombe à la distance saisie, au mm près).
// ⚠️ Refus, pas de clamp : null si A incomplet, échelle ≤ 0 ou non finie, |lat| > 85°, moteur absent.
// Rend { x, y, lat, lng, estimated: true }, format EXACT d'un point de calibration (Vue OSM, KMZ/GPX, Secours le
// consomment tel quel) ; `estimated` est affiché par les UI. Garde-fou : check-georef-estimation.js.
function ktaEstimerPointB(pointA, pixelB, scalePxM, northOffsetDeg) {
  if (!pointA || !pixelB) return null;
  // 🩸 null/undefined testés AVANT Number() : Number(null) vaut 0, un A à lat:null serait estimé depuis l'équateur.
  if ([pointA.x, pointA.y, pointA.lat, pointA.lng, pixelB.x, pixelB.y]
        .some(function(v) { return v == null || v === ""; })) return null;
  const ax = Number(pointA.x), ay = Number(pointA.y);
  const alat = Number(pointA.lat), alng = Number(pointA.lng);
  const bx = Number(pixelB.x), by = Number(pixelB.y);
  const s = Number(scalePxM);
  if (![ax, ay, alat, alng, bx, by].every(Number.isFinite)) return null;
  if (!Number.isFinite(s) || s <= 0) return null;
  if (Math.abs(alat) > 85) return null;

  const theta = ((Number(northOffsetDeg) || 0) * Math.PI) / 180;
  // Repère image : x → droite, y → BAS. En « plan » : est = Δx, nord = −Δy.
  const estPlan  = (bx - ax) / s;
  const nordPlan = -(by - ay) / s;
  // Rotation anti-horaire de +theta.
  const estVrai  = estPlan * Math.cos(theta) - nordPlan * Math.sin(theta);
  const nordVrai = estPlan * Math.sin(theta) + nordPlan * Math.cos(theta);

  const KE = window.KmzExport;
  if (!KE || typeof KE.decalerGps !== "function") return null;
  const g = KE.decalerGps(alat, alng, estVrai, nordVrai);
  if (!g || !Number.isFinite(g.lat) || !Number.isFinite(g.lng)) return null;
  return { x: bx, y: by, lat: g.lat, lng: g.lng, estimated: true };
}
window.ktaEstimerPointB = ktaEstimerPointB;

// Coin d'image le plus éloigné de A : position du B virtuel (longue base = moins de bruit numérique ; position sans
// sens physique, le point est synthétique).
function ktaCoinLePlusLoin(pointA, imageWidth, imageHeight) {
  const w = Number(imageWidth), h = Number(imageHeight);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0 || !pointA) return null;
  let best = null, bestD = -1;
  [[0, 0], [w, 0], [0, h], [w, h]].forEach(function(c) {
    const d = Math.hypot(c[0] - Number(pointA.x), c[1] - Number(pointA.y));
    if (d > bestD) { bestD = d; best = { x: c[0], y: c[1] }; }
  });
  return best;
}
window.ktaCoinLePlusLoin = ktaCoinLePlusLoin;

// ── Exports globaux ──────────────────────
window.APP_CONFIG                  = APP_CONFIG;
window.DEFAULT_CONFIG              = DEFAULT_CONFIG;
window.loadAppConfig               = loadAppConfig;
window.buildAppConfigFromPlan      = buildAppConfigFromPlan;
window.sauvegarderPrefsUtilisateur = sauvegarderPrefsUtilisateur;
window.setDebugMode                = setDebugMode;

// Boutons de zoom selon `zoomBoutons` : une carte créée avec `zoomControl: false` s'inscrit ici, et le réglage
// changé à chaud repasse sur toutes les cartes encore en vie.
const _cartesZoom = [];
function ktaBoutonsZoom(carte) {
  if (!carte || typeof L === "undefined" || !L.control || !L.control.zoom) return;
  if (_cartesZoom.indexOf(carte) < 0) {
    _cartesZoom.push(carte);
    carte.once("unload", function () {
      const i = _cartesZoom.indexOf(carte);
      if (i >= 0) _cartesZoom.splice(i, 1);
    });
  }
  const voulu = !!(window.APP_CONFIG && window.APP_CONFIG.zoomBoutons === true);
  if (voulu && !carte._ktaZoomCtl) {
    carte._ktaZoomCtl = L.control.zoom().addTo(carte);
  } else if (!voulu && carte._ktaZoomCtl) {
    carte.removeControl(carte._ktaZoomCtl);
    carte._ktaZoomCtl = null;
  }
}
window.ktaBoutonsZoom = ktaBoutonsZoom;
window.ktaBoutonsZoomPartout = function () {
  _cartesZoom.slice().forEach(function (c) {
    try { ktaBoutonsZoom(c); } catch (e) { console.warn("[Config] Boutons de zoom :", e); }
  });
  // La vue 3D (vue3dDeplacement.js > _majBoutonsIncl) relit le réglage à ce signal.
  try { window.dispatchEvent(new CustomEvent("kta:zoomBoutonsChange")); } catch (e) { /* vieux navigateur */ }
};
window.getPlanShowsIntersections   = getPlanShowsIntersections;
window.getPlanFond                 = getPlanFond;
window.getPlanFondChoisi           = getPlanFondChoisi;
window.getPlanFondConseille        = getPlanFondConseille;
window.setPlanFond                 = setPlanFond;
window.ktaAppliquerFondPlan        = ktaAppliquerFondPlan;
window.ktaCouleurFondPlan          = ktaCouleurFondPlan;
window.setPlanShowsIntersections   = setPlanShowsIntersections;
window.getPlanSmartNav             = getPlanSmartNav;    // par plan
window.setPlanSmartNav             = setPlanSmartNav;
window.getPlanNorthOffset          = getPlanNorthOffset;
window.getPlanNorthCalibre         = getPlanNorthCalibre;
window.setPlanNorthOffset          = setPlanNorthOffset;
window.resetPlanNorthOffset        = resetPlanNorthOffset;
window.normalizePath               = normalizePath;
window.getRuntimeAsset             = getRuntimeAsset;
window.getRuntimeAssetUrl          = getRuntimeAssetUrl;
window.registerAsset               = registerAsset;
window.resetRuntimeAssets          = resetRuntimeAssets;
window.findMatchingFile            = findMatchingFile;
window.cloneAndResolvePlanConfig   = cloneAndResolvePlanConfig;
window.validateImportedPlan        = validateImportedPlan;

// ── Opacité des calques image (curseur des filtres ≡, js/filterPanel.js), retenue par calque et par plan ──────
// Pref `imageLayerOpacity[layerId]` = 0.1 à 1 ; absente → 1. ⚠️ contrat : 100 % retire l'entrée (et l'objet vide),
// sans réglage rien n'est écrit et le rendu ne change pas. Lue à la pose du calque (map.js > _registerOverlay) et
// par l'export PNG (exporter.js), jamais par la détection ni la vue 3D, qui lisent l'image pleine.
// 🩸 Prefs illisibles (JSON abîmé) ou stockage bloqué : on n'écrit rien, pour ne pas écraser les autres réglages
// du plan (calages des calques, Nord…) par un objet neuf.
const OPACITE_CALQUE_MIN = 0.1;
function _opaciteCalqueValide(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 1;
  return Math.max(OPACITE_CALQUE_MIN, Math.min(1, Math.round(n * 100) / 100));
}
function getPlanOpaciteCalque(planId, layerId) {
  if (!layerId) return 1;
  const pid = planId || window._currentLoadedPlanId || "default";
  const t = _readPlanPrefs(pid).imageLayerOpacity;
  return (t && typeof t === "object" && layerId in t) ? _opaciteCalqueValide(t[layerId]) : 1;
}
// Écriture commune aux deux opacités : `modifier(prefs)` change l'objet en place ; rien n'est créé pour une valeur
// opaque sur un plan sans prefs.
function _ecrireOpacitePlan(pid, opaque, modifier) {
  let prefs;
  try {
    const raw = localStorage.getItem(_planPrefsKey(pid));
    if (!raw && opaque) return true;
    prefs = raw ? JSON.parse(raw) : {};
  } catch (e) { return false; }
  if (!prefs || typeof prefs !== "object" || Array.isArray(prefs)) return false;
  modifier(prefs);
  _writePlanPrefs(pid, prefs);
  return true;
}
function setPlanOpaciteCalque(planId, layerId, valeur) {
  if (!layerId) return false;
  const pid = planId || window._currentLoadedPlanId || "default";
  const v = _opaciteCalqueValide(valeur);
  return _ecrireOpacitePlan(pid, v >= 1, function(prefs) {
    const t = (prefs.imageLayerOpacity && typeof prefs.imageLayerOpacity === "object") ? prefs.imageLayerOpacity : {};
    if (v >= 1) delete t[layerId];
    else t[layerId] = v;
    if (Object.keys(t).length) prefs.imageLayerOpacity = t;
    else delete prefs.imageLayerOpacity;
  });
}
window.getPlanOpaciteCalque = getPlanOpaciteCalque;
window.setPlanOpaciteCalque = setPlanOpaciteCalque;

// ── Opacité de l'image principale (curseur sous « Afficher le plan de base », js/filterPanel.js) ──────────────
// Pref `baseImageOpacity` = 0.1 à 1, même objet et mêmes règles que les calques : absente → 1, 100 % la retire,
// rien d'écrit sans réglage. Appliquée par tiling.js > ktaAppliquerOpacitePlanDeBase (multipliée par la transparence
// du fond OSM sous le plan) et lue par l'export ; jamais par la détection ni la vue 3D.
function getPlanOpaciteFond(planId) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const prefs = _readPlanPrefs(pid);
  return ("baseImageOpacity" in prefs) ? _opaciteCalqueValide(prefs.baseImageOpacity) : 1;
}
function setPlanOpaciteFond(planId, valeur) {
  const pid = planId || window._currentLoadedPlanId || "default";
  const v = _opaciteCalqueValide(valeur);
  return _ecrireOpacitePlan(pid, v >= 1, function(prefs) {
    if (v >= 1) delete prefs.baseImageOpacity;
    else prefs.baseImageOpacity = v;
  });
}
window.getPlanOpaciteFond = getPlanOpaciteFond;
window.setPlanOpaciteFond = setPlanOpaciteFond;
