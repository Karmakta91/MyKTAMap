#!/usr/bin/env node
/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */
/* eslint-disable no-console */
// check-schema-archi.js — schéma d'architecture du README (docs/architecture/overview.svg), fabriqué depuis la table PLAN
// ci-dessous, et garde-fou pré-commit BLOQUANT :
//   1. chaque fichier de js/ est rangé dans UNE case du schéma ou dans SOCLE (plomberie, sans case) ;
//   2. overview.svg est exactement le rendu de PLAN ;
//   3. chaque module d'une case est cité dans « Fonctionnalités principales » du README (un `prefixe*.js` vaut pour tous).
// 🩸 Sans lui, un module nouveau avait sa ligne dans la table des fichiers, et ni le schéma ni les fonctions ne suivaient.
// Usage : node scripts/check-schema-archi.js            vérifie
//         node scripts/check-schema-archi.js --ecrire   réécrit overview.svg (puis regarder le rendu)
"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const RACINE = path.join(__dirname, "..");
const SVG = path.join(RACINE, "docs/architecture/overview.svg");

// Une case : [genre, titre, description (2 lignes au plus, séparées par |), modules (les premiers sont affichés)].
// Genres : off (hors ligne) · net (réseau, sur geste ou avec une case à décocher) · sec (sécurité, secours) · hub.
const PLAN = [
  ["Démarrage", [
    ["sec", "Entrée", "Bienvenue, conditions d'utilisation,|mot de passe d'instance, code PIN", "bienvenue legalGate unlockGate pinLock firstRunFlow"],
    ["hub", "Accueil", "Mes plans, dossiers, ajout de ZIP,|KMZ, GPX, GeoTIFF, SIG", "homeLoader planRegistry importMasse kmzImport gpxImport sigImport tiffGeoref homeConfig"],
    ["net", "Alertes et mise à jour", "Alertes publiques, nouvelle version,|réinstallation du cache", "alertChecker updateChecker swRegister interfaceAlerts loaderSwModals"],
  ]],
  ["Depuis l'accueil", [
    ["net", "Vue carte", "Plans calés posés sur OpenStreetMap|ou sur les fonds IGN", "osmHomePreview osmView fondsCarte osmMesure osmCoords"],
    ["off", "Générateur de plans", "Nouveau plan, mise à jour, ×2 à ×4,|tuiles, calage GPS", "createConf majPlan planHD detectionGenerateur imageLayerCalibration imageLayerCalibrationPicker"],
    ["off", "Hors ligne", "Garder un plan ou un dossier entier|sur l'appareil", "planOffline dossierHorsLigne"],
    ["off", "Liaisons entre plans", "Portails, réseau de plans, itinéraire|d'un plan à l'autre", "interPlanLinks interPlanRoute planNetwork"],
    ["off", "Carnet et profil", "Sorties, photos, statistiques, rangs,|export du profil", "journal journalUi userProfile homeProfile profileGamification profileAchievements profileExportImport photosGalerie"],
    ["off", "Documentation et aide", "Guides en 3 langues, tutoriel,|aide IA, journal réseau", "interfaceDocs tutorial loaderNetAudit networkAudit"],
  ]],
  ["Écran plan : se repérer et se déplacer", [
    ["hub", "Carte du plan", "Image HD ou tuiles, calques, niveaux,|rotation, vue retrouvée", "map tiling mapBearing vuePlan interface refonteInterface interfaceConfig main"],
    ["off", "Tracker sans GPS", "Pas et boussole, recalage,|prise en main, calibrage", "tracking ktaPodometre compass boussoleCalage podoAssistant trackerReglages trackerPriseEnMain northPicker trackerReplay heatmap"],
    ["off", "Itinéraire et guidage", "Évitements, trajets comparés,|consignes, survol", "pathfinder itiGuidage roadGraph interfaceItineraire itiAlternative itiSurvol itiSurvolCarte"],
    ["off", "Vue 3D", "Galeries, niveaux, eau, matières,|guidage et dessin en relief", "vue3d vue3dApi vue3dObjets vue3dTextures vue3dNiveaux vue3dEau vue3dDeplacement vue3dInterface vue3dReglages vue3dOutils vue3dEnrichi vue3dHumide vue3dRoche vue3dCalcite vue3dMatieres vue3dMacon vue3dOuvrages vue3dGravats vue3dOmbres vue3dMiroir vue3dAvance vue3dMesure ktaAddons"],
    ["net", "Fond de carte et sous-sol", "OSM ou IGN sous le plan, forages et|cavités du BRGM, coupe du terrain", "fondOsmPlan sousSolPlan sousSolDonnees sousSolCarte sousSolFiches sousSolResultats sousSolCoupe sousSolCouches sousSolCoupeCalcul sousSolCoupeDessin sousSolCoupeVue sousSolCalage sousSolBloc sousSolBlocScene sousSolBlocCalcul"],
    ["off", "Recherche, filtres, légende", "Dans le plan ou dans tous les plans,|légende à soi, favoris", "searchPoints crossPlanSearch filterPanel interfaceLegende legendCustomization favoris"],
  ]],
  ["Écran plan : dessiner et vérifier", [
    ["off", "Points et photos", "Points d'intérêt, dangers, chatières,|jonctions, photos", "editor photos photoViewer poiJonction poiDanger poiChatiere poiPrecis voiceTts"],
    ["off", "Tracés, zones, structures", "Eau, effondrement, sol relevé, piliers,|fronts ; formes ajustables", "road zones structures masseSol galerieEmprise ajusterSommets additionnerStructures convertirObjet selectionMulti selectionZone historyManager"],
    ["off", "Détection sur l'image", "Piliers, fronts et galeries,|remplir au clic", "detectionStructures ktaDetection ktaDetectionWorker"],
    ["off", "Vérifier et recaler", "Contrôles du plan, raccords, éditeur|de données, repères GPS", "verifierPlan verifierPlanAuto raccordsTraces tableEditor recalageScan recalerSecteur reperesReleves calqueSession"],
    ["off", "Mesures", "Distance, surface, volume exploité,|profondeur des niveaux", "measure volumeExploite interfaceDistanceTotale profondeurNiveaux statsGlobales"],
    ["off", "Récit du plan", "Mode Histoire, documents PDF,|présentation", "modeHistoire visionneusePdf presentationMode"],
  ]],
  ["Garder, partager, secourir", [
    ["off", "Session", "Enregistrée toute seule,|10 copies de secours par plan", "sessionPersist sessionStore sessionBackups"],
    ["off", "Exports", "Image, PDF A0 à A4, KMZ, GPX,|GeoTIFF, GeoJSON, rapport", "exporter pdfExport kmzExport gpxIO geotiffExport geojsonExport sessionExporter sessionReport interfaceImportExport"],
    ["sec", "Urgence et secours", "Sortie la plus proche, Je suis perdu,|recherche par équipes", "emergencyMode lostMode sortieUrgence secoursMode secoursBalayage secoursPhotos"],
  ]],
  ["En arrière-plan", [
    ["off", "Langue, thème, commandes", "Français, anglais, espagnol ; clair ou|sombre ; clavier, voix", "langManager themeManager voiceCommand shortcuts shortcutsCheatsheet"],
    ["off", "Téléphone ménagé", "Mémoire, batterie, écran allumé,|plans lourds allégés", "oomGuard batteryGuard wakeLock perfUltra crashReports memInspector swInspector computeLoader"],
    ["sec", "Confidentialité", "Mode incognito, plans révoqués ;|connexion serveur facultative", "incognitoMode planDenylist ktaExtensions ktaPresences proLicense"],
  ]],
];

// Plomberie partagée ou outils internes : ni case, ni ligne dans les fonctionnalités.
const SOCLE = ("ktaSplash ktaSplashWorker copyright cssLazy modalLifecycle ktaFenetre ktaOnglets ktaFichier ktaPictos ktaIcones ktaInstance " +
  "ktaUid styleResolver utils config fichePleinEcran mdParser devMode debug interfaceMaintenance homeDemarrage confadmin").split(" ");

// ── Rendu ──────────
const L = 960, MARGE = 24, COL = 3, ECART = 14, H_CASE = 92, H_TITRE = 34;
const W = (L - 2 * MARGE - 2 * 12 - (COL - 1) * ECART) / COL;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const modules = (c) => c[3].split(" ");

function dessiner() {
  const out = [];
  let y = 52;
  PLAN.forEach(([titre, cases], n) => {
    const rangs = Math.ceil(cases.length / COL), h = H_TITRE + rangs * (H_CASE + ECART);
    if (n) out.push(`  <path class="arr" d="M${L / 2} ${y - 18}V${y - 5}" marker-end="url(#fleche)"/>`);
    out.push(`  <rect class="cont" x="${MARGE}" y="${y}" width="${L - 2 * MARGE}" height="${h}" rx="8"/>`,
      `  <text class="lbl g" x="${MARGE + 14}" y="${y + 18}">${esc(titre)}</text>`);
    cases.forEach((c, i) => {
      const x = MARGE + 12 + (i % COL) * (W + ECART), yc = y + H_TITRE + Math.floor(i / COL) * (H_CASE + ECART), cx = x + W / 2;
      const noms = modules(c), reste = noms.length - 2;
      out.push(`  <rect class="${c[0]}" x="${x.toFixed(1)}" y="${yc}" width="${W.toFixed(1)}" height="${H_CASE}" rx="5"/>`,
        `  <text class="t t-${c[0]}" x="${cx.toFixed(1)}" y="${yc + 18}">${esc(c[1])}</text>`);
      c[2].split("|").forEach((l, k) => out.push(`  <text class="d" x="${cx.toFixed(1)}" y="${yc + 38 + k * 16}">${esc(l)}</text>`));
      out.push(`  <text class="m" x="${cx.toFixed(1)}" y="${yc + 77}">${esc(noms.slice(0, 2).join(" · ") + (reste > 0 ? " · +" + reste : ""))}</text>`);
    });
    y += h + 20;
  });
  const legende = [["hub", "Point de passage"], ["off", "Hors ligne"], ["net", "Réseau, au choix de l'utilisateur"], ["sec", "Sécurité et secours"]];
  let x = MARGE + 12;
  legende.forEach(([g, txt]) => {
    out.push(`  <rect class="${g}" x="${x}" y="${y}" width="14" height="14" rx="2"/>`, `  <text class="d g" x="${x + 22}" y="${y + 7}">${esc(txt)}</text>`);
    x += 60 + txt.length * 7;
  });
  const H = y + 38;
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Fabriqué par scripts/check-schema-archi.js : modifier sa table PLAN, puis « --ecrire ». Jamais à la main. -->
<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${H}" viewBox="0 0 ${L} ${H}">
  <title>MyKTAMap — architecture générale</title>
  <desc>${esc(PLAN.map((s) => s[0] + " : " + s[1].map((c) => c[1]).join(", ")).join(". "))}.</desc>
  <defs>
    <marker id="fleche" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M2 1L8 5L2 9" fill="none" stroke="#98a1b3" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
    </marker>
    <style>
      text { text-anchor: middle; dominant-baseline: central; font-family: 'Segoe UI', Arial, sans-serif; }
      .g { text-anchor: start; }
      .h { font-size: 17px; font-weight: 600; fill: #f4c542; }
      .lbl { font-size: 14px; font-weight: 600; fill: #c8d0e0; }
      .t { font-size: 15px; font-weight: 600; fill: #e8eaf0; }
      .d { font-size: 13px; fill: #c8d0e0; }
      .m { font-size: 11.5px; font-family: Consolas, 'Courier New', monospace; fill: #98a1b3; }
      .off { fill: #222b40; stroke: #45557a; }
      .net { fill: #1e2c4a; stroke: #8cb4ff; }
      .sec { fill: #2e2230; stroke: #e0796b; }
      .hub { fill: #332b16; stroke: #f4c542; }
      .cont { fill: none; stroke: #4a5570; stroke-dasharray: 6 4; }
      .arr { stroke: #98a1b3; stroke-width: 1.5; fill: none; }
      .t-net { fill: #8cb4ff; } .t-sec { fill: #f2b0a5; } .t-hub { fill: #f4c542; }
    </style>
  </defs>
  <rect width="${L}" height="${H}" fill="#151a28"/>
  <text class="h g" x="${MARGE}" y="28">MyKTAMap — architecture générale</text>
${out.join("\n")}
</svg>
`;
}

// ── Contrôles ──────────
// Modules absents, inconnus ou rangés deux fois → messages.
function ranger(fichiers, ranges) {
  const pb = [], vus = new Set();
  ranges.forEach((n) => {
    if (vus.has(n)) pb.push("`" + n + ".js` est rangé deux fois");
    vus.add(n);
    if (!fichiers.includes(n)) pb.push("`" + n + ".js` est rangé mais n'existe pas dans js/");
  });
  fichiers.forEach((n) => { if (!vus.has(n)) pb.push("`js/" + n + ".js` n'est dans aucune case de PLAN (ni dans SOCLE)"); });
  return pb;
}
// Modules qu'aucun `nom.js` ou `prefixe*.js` du texte ne cite.
function nonCites(texte, noms) {
  const motifs = (texte.match(/`[^`]+`/g) || []).map((s) => (/([A-Za-z0-9]+\*?)\.js\b/.exec(s) || [])[1]).filter(Boolean)
    .map((s) => new RegExp("^" + s.replace(/\*/g, ".*") + "$"));
  return noms.filter((n) => !motifs.some((m) => m.test(n)));
}
(function autoTest() {
  const ok = ranger(["a", "b"], ["a", "b"]).length === 0 && ranger(["a", "b"], ["a"]).length === 1 && ranger(["a"], ["a", "a"]).length === 1 &&
    ranger(["a"], ["a", "z"]).length === 1 && nonCites("| x | `a*.js`, `b.js > f`, `lang/*.json` |", ["ab", "b", "c"]).join() === "c";
  if (!ok) { console.error("❌ [check-schema-archi] auto-test en échec"); process.exit(1); }
})();

const lire = (f) => fs.readFileSync(path.join(RACINE, f), "utf8").replace(/\r\n/g, "\n");
const fichiers = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "--", "js/*.js"], { cwd: RACINE, encoding: "utf8" })
  .split("\n").filter((f) => f && fs.existsSync(path.join(RACINE, f)) && !/^js\/.*\//.test(f)).map((f) => f.slice(3, -3));
const cases = PLAN.reduce((l, s) => l.concat(s[1]), []), enCase = cases.reduce((l, c) => l.concat(modules(c)), []);
const problemes = ranger(fichiers, enCase.concat(SOCLE));

const rendu = dessiner();
if (process.argv.includes("--ecrire")) fs.writeFileSync(SVG, rendu);
else if (lire("docs/architecture/overview.svg") !== rendu) {
  problemes.push("overview.svg n'est pas le rendu de PLAN → node scripts/check-schema-archi.js --ecrire");
}
const md = lire("README.md"), i = md.indexOf("## 🛠️ Fonctionnalités principales"), j = md.indexOf("\n## ", i + 5);
if (i < 0 || j < 0) problemes.push("section « ## 🛠️ Fonctionnalités principales » introuvable dans README.md");
else {
  nonCites(md.slice(i, j), enCase).forEach((n) => problemes.push("`" + n + ".js` n'est cité par aucune ligne de « Fonctionnalités principales » " +
    "du README → ajouter ou compléter la fonction (ou le ranger dans SOCLE s'il n'apporte rien à l'utilisateur)"));
}

if (problemes.length) {
  console.error("❌ [check-schema-archi] schéma ou fonctionnalités du README en retard sur js/ (" + problemes.length + ") :");
  problemes.forEach((p) => console.error("   - " + p));
  process.exit(1);
}
console.log("✅ [check-schema-archi] " + fichiers.length + " modules rangés, overview.svg et « Fonctionnalités principales » à jour.");
