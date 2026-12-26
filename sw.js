/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * Site : https://myktamap.fr
 * Licence : CC BY-NC-SA 4.0 — Usage commercial interdit sans accord ecrit prealable.
 * Voir LICENSE a la racine du projet.
 */

// =========================
// SERVICE WORKER — MyKtaMAP
// =========================
// sw.js — précache de l'app pour le hors-ligne et stratégie réseau / cache par type de requête.
// Définit : CACHE_NAME (version servie) · ASSETS_TO_CACHE (précache) · CRITICAL_APP_SHELL (précache avec retry).
// Précaché : l'app shell, lang/*.json, LICENSE et les seules docs lues par l'app, toutes sous
//   docs/applications/ (guides utilisateur, Aide IA, CGU, audit réseau). README.md, CLAUDE.md et le
//   reste de docs/ ne partent pas dans l'app. Add-ons livrés : index et manifestes seuls (_assetsAddons) ; leurs
//   fichiers entrent dans ADDONS_CACHE au premier lancement (_preparerAddon).
// Jamais précachés : version.json, alert.json, ping.html (lus avec un cache-bust `?_=` : servis par le
//   cache, ils figeraient la mise à jour, les alertes et la sonde de santé).
// Réseau seul (handler fetch) : killsw.html, Licence-pro.json, denylist.json (hors ligne : liste vide), ZIP
//   de plan déclarés par l'index, sondes de fraîcheur, requêtes d'extension ou authentifiées, repère de
//   déploiement (deploiement.json, réponse normalisée : cf _repereDeploiement).
// Installation : précache revalidé (cache "no-cache") ; inscrit par js/swRegister.js après l'entrée dans l'app.
// Réseau d'abord : docs/applications, lang/*.json, data/index.json, pages et feuilles de style des dossiers
//   de modules déclarés par l'index (cf _reseauDabordPageExt).
// Caches gardés à l'activation : CACHE_NAME, plans hors-ligne (PLAN_CACHE_PREFIX), modules greffés et leurs
//   pages (EXT_CACHE_PREFIX), add-ons lancés (ADDONS_CACHE) ; tout autre cache est supprimé.
// Pièges : 🩸 scripts/release/etat-sites.ps1 lit la PREMIÈRE occurrence du nom de cache versionné dans ce
//   fichier : ne jamais le citer au-dessus de CACHE_NAME.
// Garde-fous : scripts/check-icon-catalog.js (précache des icônes), scripts/check-plan-offline.js,
//   scripts/check-html-integrite.js, scripts/check-extensions.js (stratégies des modules déclarés) · Doc : docs/architecture/infra-versioning.md
// =========================

// ⚠️ Bumpé avec version.json > version et js/copyright.js > __MKM__.build (skill `release`).
const CACHE_NAME = "myktamap-cache-v2.42.1";

// CACHES DE PLAN HORS-LIGNE (un par plan serveur pré-téléchargé).
// 🩸 POURQUOI UN CACHE À PART, et pas le cache principal :
//   1. le cache principal a un PLAFOND de MAX_DYNAMIC_ENTRIES (800) avec
//      éviction FIFO. Un plan V2 de 20000×12000 fait 1275 tuiles — son SEUL
//      niveau z=0 en fait 960. Il s'évinçait donc lui-même en se chargeant, et
//      hors-ligne on obtenait une carte TROUÉE, pas une erreur ;
//   2. `activate` supprime tout cache dont la clé ≠ CACHE_NAME → à chaque
//      release, un plan « disponible hors-ligne » repartait à zéro.
// Ces caches sont donc EXCLUS des deux mécanismes. Ils sont écrits depuis la
// page (`js/planOffline.js` via l'API Cache), le SW ne fait que les préserver
// et les servir.
const PLAN_CACHE_PREFIX = "myktamap-plan-";
function _estCachePlan(cle) { return typeof cle === "string" && cle.indexOf(PLAN_CACHE_PREFIX) === 0; }
// Caches des modules greffés : chaque module remplit et
// versionne SON cache « myktamap-ext-<module> » ; l'activation du SW le garde
// (une release community ne doit pas vider le hors-ligne d'un module, et une
// release du module n'impose pas de bumper CACHE_NAME). Jamais dans
// ASSETS_TO_CACHE : sur myktamap.fr, ces caches n'existent pas.
const EXT_CACHE_PREFIX = "myktamap-ext-";
function _estCacheExt(cle) { return typeof cle === "string" && cle.indexOf(EXT_CACHE_PREFIX) === 0; }
// Modules déclarés par `index.json > config.serverConnection.modules` : gardés dans un cache
// DURABLE (préfixe ext, survit aux releases) et préchargés dès que l'index est lu en ligne.
// Sans ça, le 1er lancement hors ligne après une mise à jour = « Installation indisponible »
// (le cache principal, vidé au bump, ne les tient pas au-delà). Sans modules déclarés
// (myktamap.fr) : ce cache n'existe pas.
const MODULES_EXT_CACHE = EXT_CACHE_PREFIX + "modules";
// URL absolues des modules déclarés par un texte d'index ; null = index illisible.
function _modulesDeclares(texteIndex) {
  let mods = [];
  try {
    const cfg = (JSON.parse(texteIndex) || {}).config || {};
    const sc = cfg.serverConnection || {};
    mods = Array.isArray(sc.modules) ? sc.modules : [];
  } catch (e) { return null; }
  return mods.filter(function(m) { return typeof m === "string" && m && m.indexOf("://") < 0 && m.indexOf("//") !== 0; })
    .slice(0, 32)
    .map(function(m) { try { return new URL(m, self.registration.scope).href; } catch (e) { return null; } })
    .filter(function(u) { return u && new URL(u).origin === self.location.origin; });
}

// PAGES, FEUILLES DE STYLE ET GUIDES (.md) DES DOSSIERS DE MODULES : RÉSEAU D'ABORD.
// Un dossier de module = le dossier d'un module déclaré (`x/mod.js` → `<scope>/x/`), strictement sous le
// scope : un module posé à la racine ne fait jamais passer l'app elle-même (index.html, css/) en réseau
// d'abord. Les .html/.css/.md de ces dossiers ne portent pas de `?v=` : en cache d'abord, ils resteraient figés
// jusqu'au prochain CACHE_NAME. Gardés dans un cache durable (préfixe ext) sous leur URL SANS requête —
// 🔒 une requête de page peut porter un jeton (lien d'invitation) qui ne doit pas rester sur l'appareil.
// Sans module déclaré (myktamap.fr) : aucun dossier, rien ne change.
// 🩸 Le SW redémarre sans mémoire : les dossiers se relisent dans l'index en cache (une fois par réveil),
// puis suivent chaque index lu en ligne (`_garderModulesDeclares`).
const PAGES_EXT_CACHE = EXT_CACHE_PREFIX + "pages";
let _dossiersExt = null;
function _dossiersDe(urls) {
  const scope = self.registration.scope;
  const vus = new Set();
  (urls || []).forEach(function(u) {
    // Dossier = jusqu'au dernier « / » (lastIndexOf : pas de [^/]*$, retour arrière super-linéaire, Sonar).
    const sansRequete = u.split(/[?#]/)[0];
    const d = sansRequete.slice(0, sansRequete.lastIndexOf("/") + 1);
    if (d.indexOf(scope) === 0 && d.length > scope.length) vus.add(d);
  });
  return Array.from(vus);
}
function _dossiersExtPrets() {
  if (_dossiersExt) return _dossiersExt;
  _dossiersExt = caches.open(CACHE_NAME)
    .then(function(c) { return c.match("./data/index.json", { ignoreSearch: true }); })
    .then(function(r) { return r ? r.text() : ""; })
    .then(function(texte) { return _dossiersDe(_modulesDeclares(texte)); })
    .catch(function() { return []; });
  return _dossiersExt;
}
// Candidat (synchrone, sans lecture de cache) : page, feuille de style ou guide dans un sous-dossier du scope.
function _candidatPageExt(url, destination) {
  const chemin = url.split(/[?#]/)[0];
  const scope = self.registration && self.registration.scope;
  if (!scope || chemin.indexOf(scope) !== 0 || chemin.slice(scope.length).indexOf("/") < 0) return false;
  return destination === "document" || destination === "iframe" || destination === "style" ||
    /(\.html?|\.css|\.md|\/)$/i.test(chemin);
}
function _dansDossierExt(url, dossiers) {
  const chemin = url.split(/[?#]/)[0];
  return dossiers.some(function(d) { return chemin.indexOf(d) === 0; });
}
function _reseauDabordPageExt(request) {
  const cle = request.url.split(/[?#]/)[0];
  const reseau = fetch(request, { cache: "no-store" }).then(function(r) {
    if (r && r.ok && r.type === "basic") {
      const copie = r.clone();
      caches.open(PAGES_EXT_CACHE).then(function(c) { return c.put(cle, copie); }).catch(function() {});
    }
    return r;
  });
  const enCache = function() {
    return caches.open(PAGES_EXT_CACHE).then(function(c) { return c.match(cle); }).catch(function() { return null; });
  };
  const horsLigne = function() {
    return new Response("Page indisponible hors ligne.",
      { status: 504, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  };
  // Réponse du serveur (même 404 ou redirection) = vérité ; 5xx, panne ou délai dépassé = copie gardée.
  // Délai dépassé sans copie : on continue d'attendre le réseau (première visite sur réseau lent).
  return new Promise(function(resoudre) {
    let fini = false;
    const finir = function(r) { if (!fini) { fini = true; clearTimeout(minuteur); resoudre(r); } };
    const minuteur = setTimeout(function() {
      enCache().then(function(c) { if (c) finir(c); });
    }, 3000);
    reseau.then(function(r) {
      if (r.status >= 500) return enCache().then(function(c) { finir(c || r); });
      finir(r);
    }).catch(function() {
      enCache().then(function(c) { finir(c || horsLigne()); });
    });
  });
}

function _garderModulesDeclares(texteIndex) {
  const urls = _modulesDeclares(texteIndex);
  if (!urls) return Promise.resolve();
  const dossiers = _dossiersDe(urls);
  _dossiersExt = Promise.resolve(dossiers);
  // Copies de pages hors des dossiers actuels : retirées (sans créer le cache s'il n'existe pas).
  caches.has(PAGES_EXT_CACHE).then(function(existe) {
    if (!existe) return;
    return caches.open(PAGES_EXT_CACHE).then(function(c) {
      return c.keys().then(function(cles) {
        return Promise.all(cles.filter(function(r) { return !_dansDossierExt(r.url, dossiers); })
          .map(function(r) { return c.delete(r); }));
      });
    });
  }).catch(function() {});
  if (!urls.length) return Promise.resolve();   // aucun module déclaré : aucun cache créé
  return caches.open(MODULES_EXT_CACHE).then(function(cache) {
    return cache.keys().then(function(cles) {
      const voulues = new Set(urls);
      const purges = cles.filter(function(r) { return !voulues.has(r.url); }).map(function(r) { return cache.delete(r); });
      const presentes = new Set(cles.map(function(r) { return r.url; }));
      const ajouts = urls.filter(function(u) { return !presentes.has(u); }).map(function(u) {
        return fetch(u, { cache: "no-store" }).then(function(r) { if (r && r.ok) return cache.put(u, r); }).catch(function() {});
      });
      return Promise.all(purges.concat(ajouts));
    });
  }).catch(function() {});
}

const ASSETS_TO_CACHE = [
  "./",
  "./index.html",
  "./manifest.json",

  // Doc utilisateur (consommée par le modal Documentation)
  // Toutes les docs lues par l'app (modale Documentation,
  // Aide IA, Audit) regroupées sous docs/applications/. À la racine :
  // README.md (GitHub) + CLAUDE.md (agents IA). Le reste dans docs/.
  "./docs/applications/README_USER.md",
  "./docs/applications/README_USER.en.md",
  // Doc user espagnole, précachée comme ses sœurs : sans ça, un hispanophone hors-ligne tomberait sur
  // un fetch en échec et la modale Documentation replierait sur le FR sans rien expliquer.
  "./docs/applications/README_USER.es.md",
  // guide installation Docker pas-à-pas (FR + EN). Consultable
  // offline pour l'user qui veut self-host mais n'a jamais utilisé Docker.
  // Cf section "🐳 Self-host avec Docker" du README_USER qui linke ces docs.
  "./docs/applications/DOCKER_INSTALL.md",
  "./docs/applications/DOCKER_INSTALL.en.md",
  // Squelette enrichi pour la fonctionnalité 🤖 Aide IA (modale Téléchargement contexte IA)
  "./docs/applications/AI_CONTEXT.md",
  // Conditions d'utilisation + avertissement légal (textes de loi
  // intégraux : arrêté du 2 novembre 1955 + réponse Sénat n° 03710). Consultable
  // offline. Cf js/legalGate.js (mirror des textes) + lien Documentation.
  "./docs/applications/CGU.md",

  // dicos i18n multi-langue (lus par js/langManager.js via fetch).
  // fr.json = langue de référence + fallback obligatoire ; en.json = anglais.
  // Précachés ici pour un fonctionnement offline instantané dès le 1er install.
  // Pour ajouter une langue : déposer lang/<code>.json + l'ajouter ici.
  "./lang/fr.json",
  "./lang/en.json",
  "./lang/es.json",
  // Licence (consultable offline si l'utilisateur veut verifier les conditions d'usage)
  "./LICENSE",
  // page de transparence détaillée pour l'audit réseau, en 2
  // versions :
  //   - .html : page HTML formatée (style cohérent charte) ouverte depuis le
  //     bouton "Doc complète" de la modale audit. C'est CELLE que les
  //     utilisateurs voient. Cachée car servie en mode "document" → si on
  //     servait du .md brut, le SW fallback `caches.match(index.html)`
  //     pourrait servir le splash à la place en cas d'échec/non-cache.
  //   - .md : la SOURCE (le .html en est généré par scripts/audit-html.js),
  //     gardée pour audit de code (GitHub web view, lecture par IA, etc.).
  //     Pas exposée directement à l'UI mais cachée par cohérence.
  //   - audit.css + audit-pied.js : feuille et pied (licence community/pro)
  //     des deux pages — sans eux, la page hors ligne s'affiche nue.
  "./docs/applications/NETWORK_AUDIT.html",
  "./docs/applications/NETWORK_AUDIT.md",
  "./docs/applications/NETWORK_AUDIT_HISTORIQUE.html",
  "./docs/applications/NETWORK_AUDIT_HISTORIQUE.md",
  "./docs/applications/audit-pied.js",
  "./docs/applications/audit.css",

  // CSS
  "./css/style.css",
  // Feuille CSS dédiée au Mode Secours, chargée à la demande au boot de
  // secoursMode.js via _loadCssOnce (hors style.css : parse du boot allégé).
  "./css/style-secours.css",
  // Autres feuilles chargées à la demande (hors style.css) :
  //   - style-meminspector.css : modale 📊 Inspecteur + section Crash Reports
  //   - style-stats-globales.css : modale 📈 Stats globales du plan
  //   - style-filtres.css : modale Filtres unifiée ≡
  // Chargés au boot de leur module consumer respectif via _loadCssOnce.
  "./css/style-meminspector.css",
  "./css/style-stats-globales.css",
  "./css/style-filtres.css",
  // Visionneuse PDF (Mode Histoire, Carnet) : feuille et PDF.js chargés à la première ouverture, jamais au démarrage ;
  // précachés pour que la visionneuse s'ouvre hors ligne (~3 Mo : bibliothèque, worker, polices standard, décodeurs
  // JPEG 2000 et JBIG2 en JavaScript). Pas de cmaps : un PDF à police CJK non embarquée s'affiche sans ce texte.
  "./css/style-visionneuse-pdf.css",
  "./lib/pdfjs/pdf.min.js",
  "./lib/pdfjs/pdf.worker.min.js",
  "./lib/pdfjs/wasm/openjpeg_nowasm_fallback.js",
  "./lib/pdfjs/wasm/jbig2_nowasm_fallback.js",
  "./lib/pdfjs/standard_fonts/FoxitDingbats.pfb",
  "./lib/pdfjs/standard_fonts/FoxitFixed.pfb",
  "./lib/pdfjs/standard_fonts/FoxitFixedBold.pfb",
  "./lib/pdfjs/standard_fonts/FoxitFixedBoldItalic.pfb",
  "./lib/pdfjs/standard_fonts/FoxitFixedItalic.pfb",
  "./lib/pdfjs/standard_fonts/FoxitSerif.pfb",
  "./lib/pdfjs/standard_fonts/FoxitSerifBold.pfb",
  "./lib/pdfjs/standard_fonts/FoxitSerifBoldItalic.pfb",
  "./lib/pdfjs/standard_fonts/FoxitSerifItalic.pfb",
  "./lib/pdfjs/standard_fonts/FoxitSymbol.pfb",
  "./lib/pdfjs/standard_fonts/LiberationSans-Bold.ttf",
  "./lib/pdfjs/standard_fonts/LiberationSans-BoldItalic.ttf",
  "./lib/pdfjs/standard_fonts/LiberationSans-Italic.ttf",
  "./lib/pdfjs/standard_fonts/LiberationSans-Regular.ttf",
  // Écran Bienvenue (instance sans mot de passe) : feuille, script et polices chargés par unlockGate.js
  // seulement quand l'écran s'affiche ; précachés pour un premier lancement qui se poursuit hors ligne.
  "./css/bienvenue.css",
  "./js/bienvenue.js",
  // Vue 3D (bouton cube de la barre de droite) : ses fichiers sont chargés par interface.js > _chargerVue3D au premier
  // toucher (liste VUE3D_FICHIERS, mêmes fichiers ici : scripts/check-vue3d-fichiers.js), jamais par la page au
  // démarrage ; précachés ici parce qu'elle sert sous terre, hors réseau (~2,1 Mo, three.js compris).
  "./css/vue3d.css",
  "./js/vue3d.js",
  "./js/vue3dObjets.js",
  "./js/vue3dTextures.js",
  "./js/vue3dNiveaux.js",
  "./js/vue3dEau.js",
  "./js/vue3dDeplacement.js",
  "./js/vue3dInterface.js",
  "./js/vue3dOutils.js",
  "./js/vue3dEnrichi.js",
  "./js/vue3dHumide.js",
  "./js/vue3dRoche.js",
  "./js/vue3dApi.js",
  "./lib/three/three.module.js",
  "./lib/three/three.core.js",
  // Capitales des plaques gravées, chargées par vue3d.js > _chargerPolicePlaques à l'ouverture de la 3D.
  "./lib/bodoni-moda/bodoni-moda-latin-600-normal.woff2",
  "./lib/bodoni-moda/bodoni-moda-latin-700-normal.woff2",
  // Add-ons (addons/<nom>/) : jamais listés ici, leurs manifestes disent leurs fichiers (_assetsAddons). Le registre
  // qui les lit est, lui, de l'app.
  "./js/ktaAddons.js",
  "./fonts/montserrat-400.woff2",
  "./fonts/montserrat-600.woff2",
  "./fonts/montserrat-800.woff2",
  "./fonts/permanent-marker-400.woff2",
  // Police « KTA Emoji » (Twemoji réduit aux emoji de l'app, ~47 Ko) : chaque pile font-family l'ouvre.
  "./css/kta-emoji.css",
  "./fonts/kta-emoji.woff2",

  // JS principaux
  // Splash de démarrage : premier script d'index.html (version, fermeture, plafond)
  "./js/ktaSplash.js",
  // Worker des galeries du splash (new Worker dans ktaSplash.js) : absent du cache, le splash garde son SVG animé
  "./js/ktaSplashWorker.js",
  // Copyright + watermark + détection DevTools : premier module après le splash
  "./js/copyright.js",
  // I18n — helper multi-langue (window.I18n). Chargé tôt dans
  // index.html (après copyright). Précharge lang/fr.json + langue active.
  "./js/langManager.js",
  // Incognito Mode — shim Storage + IDB en in-memory si
  // ?incognito=1. Chargé SYNC juste après copyright pour intercepter avant
  // tout autre module. Mode normal : pose juste window.IncognitoMode = {...}.
  "./js/incognitoMode.js",
  "./js/sessionStore.js",
  // détecteur de licence pro via présence de /Licence-pro.json.
  // 100% transparent côté community (fichier absent → 404 silencieux → mode
  // community par défaut). Module sans effet visible si pas de Licence-pro.json.
  "./js/proLicense.js",
  // connexion serveur de l'instance (état + pastille), aucune requête.
  "./js/ktaExtensions.js",
  "./js/ktaPresences.js",
  // identifiants stables des objets de carte (uid + updatedAt).
  "./js/ktaUid.js",
  // ThemeManager — toggle thème clair/sombre limité mode carte
  "./js/themeManager.js",
  "./js/networkAudit.js",
  // Modales du home (journal/doc réseau + gestion SW), hors de index.html : pas de
  // script inline (CSP).
  "./js/loaderNetAudit.js",
  "./js/loaderSwModals.js",
  // CrashReports — archive auto des kills mémoire (IDB myktamap_crashes)
  "./js/crashReports.js",
  // MemInspector — topo lisible mémoire (localStorage, IDB, cache, runtime, crashes)
  "./js/memInspector.js",
  "./js/modalLifecycle.js",
  "./js/ktaFenetre.js",
  // ktaFichier — enregistrer un fichier fabriqué (partage iPhone, sinon téléchargement)
  "./js/ktaFichier.js",
  // SwInspector — inspecteur cache Service Worker (diff attendus vs présents)
  "./js/swInspector.js",
  // StatsGlobales — modale stats agrégées plan complet (session + embedded)
  "./js/statsGlobales.js",
  // Tutorial — onboarding cards premier-lancement (8 cards)
  "./js/tutorial.js",
  // UserProfile — mini profil utilisateur (surnom + photo) en IDB dédiée (myktamap_profile)
  "./js/userProfile.js",
  // gamification du profil (rangs / badges)
  "./js/profileGamification.js",
  // hauts faits / succès du profil
  "./js/profileAchievements.js",
  // ProfileExportImport — profil utilisateur complet (remplace l'ancien export liste plans)
  "./js/profileExportImport.js",
  // (U4) : Raccourcis clavier globaux (E M Z S T L B R)
  "./js/shortcuts.js",
  // Cheatsheet des raccourcis (touche ?)
  "./js/shortcutsCheatsheet.js",
  // (U1) : Mode présentation (touche F, cache UI sauf carte+zoom+boussole)
  "./js/presentationMode.js",
  // Wake Lock API — toggle "Garder l'écran allumé" dans Réglages
  "./js/wakeLock.js",
  "./js/debug.js",
  "./js/devMode.js",
  "./js/perfUltra.js",
  // pictos au trait partagés (écran Bienvenue, bouton de la vue 3D).
  "./js/ktaPictos.js",
  "./js/ktaIcones.js",
  // 🎨 Interface refondue. Module no-op si le flag
  // localStorage["myktamap_refonte_v1"] est absent. Précaché pour que le toggle
  // marche aussi hors ligne.
  "./js/refonteInterface.js",
  // config d'instance lue une fois avant les gates.
  "./js/ktaInstance.js",
  "./js/unlockGate.js",
  // code d'accès local optionnel (PIN/biométrie). Indispensable
  // offline (la gate s'affiche au boot avant tout fetch réseau, donc le
  // module DOIT être en cache).
  "./js/pinLock.js",
  "./js/config.js",
  "./js/utils.js",
  "./js/measure.js",
  "./js/tiling.js",
  // Helpers calage image layers (cascade per-plan, math 2 ancres → 3 coins)
  "./js/imageLayerCalibration.js",
  // UI Picker calage image layers (modale split-screen 2 minimaps)
  "./js/imageLayerCalibrationPicker.js",
  "./js/map.js",
  "./js/fichePleinEcran.js",
  "./js/mapBearing.js",
  "./js/ktaPodometre.js",
  "./js/tracking.js",
  "./js/podoAssistant.js",
  "./js/poiJonction.js",
  "./js/poiDanger.js",
  "./js/poiChatiere.js",
  "./js/poiPrecis.js",
  "./js/editor.js",
  "./js/road.js",
  "./js/zones.js",
  // module structures (piliers 1ère/2e masse + murs).
  // Doit être caché pour fonctionner offline comme le reste.
  "./js/structures.js",
  // reclassement d'un objet (front de taille → tracé, etc.).
  // Sans lui en cache, le bouton « Convertir » serait mort hors ligne.
  "./js/convertirObjet.js",
  "./js/selectionMulti.js",
  "./js/selectionZone.js",
  "./js/ajusterSommets.js",
  "./js/additionnerStructures.js",
  "./js/calqueSession.js",
  "./js/majPlan.js",
  "./js/planHD.js",
  // profondeur des niveaux + profil en long.
  "./js/profondeurNiveaux.js",
  // mesure dans la Vue OSM.
  "./js/osmMesure.js",
  "./js/osmCoords.js",
  // module photos (backend IndexedDB + compression).
  // Self-contained, exposé via window.MyKTAMapPhotos. Doit être caché
  // pour que l'attachement photo fonctionne offline.
  "./js/photos.js",
  // viewer photo plein écran (pinch-zoom + pan + swipe).
  // Self-contained, exposé via window.MyKTAMapPhotoViewer. Caché pour
  // visionnage offline des photos déjà attachées aux POI.
  "./js/photoViewer.js",
  // Undo/Redo global (snapshot RAM + raccourcis clavier).
  // Doit être caché pour fonctionner offline (l'historique est lui-même
  // en RAM, mais le module JS doit être disponible offline pour réagir
  // aux Ctrl+Z / Ctrl+Y).
  "./js/historyManager.js",
  // BatteryGuard (indicateur batterie + warnings).
  // Module léger, no-op gracieux si Battery API indispo (Safari iOS).
  "./js/batteryGuard.js",
  // TrackerReplay (modale replay timeline tracker + export CSV).
  "./js/trackerReplay.js",
  // Heatmap : agrège les trajectoires multi-sessions, possible parce que la
  // timeline du tracker est persistée (SessionPersist + SessionBackups).
  "./js/heatmap.js",
  // module de personnalisation de la légende (cascade
  // session > plan > default). Doit être caché pour fonctionner offline.
  "./js/legendCustomization.js",
  "./js/styleResolver.js",
  // module Favoris (points POI par plan)
  "./js/favoris.js",
  // module SessionBackups (10 snapshots FIFO en IDB)
  "./js/sessionBackups.js",
  "./js/exporter.js",
  // module Export PDF imprimable (jsPDF + canvas exporter).
  // Doit être caché pour fonctionner offline.
  "./js/pdfExport.js",
  "./js/sessionExporter.js",
  // SessionReport — rapport post-mission PDF/JSON/Texte
  "./js/sessionReport.js",
  // VoiceCommand — commandes vocales push-to-talk Web Speech API
  "./js/voiceCommand.js",
  "./js/voiceTts.js",
  // SortieUrgence — Mode Sortie d'urgence (POIs sortie + pathfinder)
  "./js/sortieUrgence.js",
  // mdParser — parser MD inline minimaliste (utilisé par modeHistoire)
  "./js/mdParser.js",
  "./js/modeHistoire.js",
  "./js/visionneusePdf.js",
  "./js/kmzExport.js",
  // Vue OSM (plan au-dessus OpenStreetMap)
  "./js/osmView.js",
  "./js/fondOsmPlan.js",
  "./js/sousSolDonnees.js",
  "./js/sousSolCarte.js",
  "./js/osmHomePreview.js",
  "./js/kmzImport.js",
  // GPX import + export (réutilise calibrage KMZ)
  "./js/gpxIO.js",
  // GPX → ZIP MyKTAMap (canvas vierge auto-calibré)
  "./js/gpxImport.js",
  "./js/sigImport.js",
  // 🗺️ GeoTIFF : calage embarqué + décodage LZW/Deflate/brut
  "./js/tiffGeoref.js",
  // Exports SIG : GeoTIFF calé (écriture maison) et GeoJSON
  "./js/geotiffExport.js",
  "./js/geojsonExport.js",
  // 📦 Import multiple : N archives ajoutées à la liste sans ouverture
  "./js/importMasse.js",
  "./js/tableEditor.js",
  "./js/recalageScan.js",
  "./js/recalerSecteur.js",
  "./js/reperesReleves.js",
  "./js/raccordsTraces.js",
  "./js/verifierPlan.js",
  "./js/verifierPlanAuto.js",
  "./js/ktaDetection.js",
  // Worker de la détection (importScripts ktaDetection.js) : absent du cache, le calcul se fait dans la page
  "./js/ktaDetectionWorker.js",
  "./js/detectionStructures.js",
  "./js/detectionGenerateur.js",
  "./js/searchPoints.js",
  "./js/createConf.js",
  "./js/vuePlan.js",
  "./js/planRegistry.js",
  "./js/planDenylist.js",
  "./js/fondsCarte.js",
  "./js/osmTilesCache.js",
  "./js/sessionPersist.js",
  "./js/journal.js",
  "./js/journalUi.js",
  "./js/oomGuard.js",
  "./js/computeLoader.js",
  "./js/legalGate.js",
  "./js/firstRunFlow.js",
  "./js/interPlanLinks.js",
  "./js/crossPlanSearch.js",
  "./js/photosGalerie.js",
  "./js/interPlanRoute.js",
  "./js/planNetwork.js",
  // 🩸 Chargé par index.html, donc précaché : le module qui rend un plan serveur
  // disponible hors-ligne doit l'être lui-même. Garde : scripts/check-html-integrite.js §5.
  "./js/planOffline.js",
  "./js/dossierHorsLigne.js",
  "./js/homeLoader.js",
  "./js/homeProfile.js",
  "./js/homeConfig.js",
  "./js/homeDemarrage.js",
  "./js/swRegister.js",
  "./js/pathfinder.js",
  "./js/roadGraph.js",
  "./js/galerieEmprise.js",
  "./js/masseSol.js",
  "./js/updateChecker.js",
  "./js/alertChecker.js",
  "./js/lostMode.js",
  // Mode urgence (panique) — module léger, indispensable
  // offline (l'user peut être en sous-sol sans réseau quand il en a besoin).
  "./js/emergencyMode.js",
  "./js/compass.js",
  "./js/boussoleCalage.js",
  "./js/interface.js",
  // Module issu d'interface.js — modales
  // alertes publiques + sélecteur multi-alertes + modale update dispo
  "./js/interfaceAlerts.js",
  // Module issu d'interface.js — panneau
  // Distance totale des tracés (filtres + surlignage magenta)
  "./js/interfaceDistanceTotale.js",
  // Volume exploité (défruitement du secteur ♦️, piliers et remblais coupés au secteur)
  "./js/volumeExploite.js",
  // Module issu d'interface.js — modale
  // Légende plein écran (4 sections + cascade LegendCustomization)
  "./js/interfaceLegende.js",
  // Module issu d'interface.js — modales
  // documentation (README + Aide intégrée + Aide IA téléchargement)
  "./js/interfaceDocs.js",
  // Module issu d'interface.js — export
  // session JSON + import (JSON/GPX/KMZ) + modale de choix d'import
  "./js/interfaceImportExport.js",
  // Module issu d'interface.js — modale
  // Itinéraire + POPUP POI + LABEL DISTANCE + Presets + Évitements
  "./js/interfaceItineraire.js",
  // Guidage de l'itinéraire (consignes, feuille de route, bandeau)
  "./js/itiGuidage.js",
  // Deuxième trajet comparé (évitements de Y aller, autre sortie d'un carrefour)
  "./js/itiAlternative.js",
  // Survol de l'itinéraire : règle commune (vue 3D et carte) puis survol de la carte
  "./js/itiSurvol.js",
  "./js/itiSurvolCarte.js",
  // Module issu d'interface.js — calibrage
  // échelle + reset complet + mise à jour douce + helpers ping
  "./js/interfaceMaintenance.js",
  // Picker calibration Nord 2 clics (chargé avant interfaceConfig)
  "./js/northPicker.js",
  // Module issu d'interface.js — modale Réglages + sections Perf ULTRA + M-LVL + Géoref + helpers
  "./js/interfaceConfig.js",
  // Fenêtre « Réglages du tracker » (pas, calibrage, navigation intelligente)
  "./js/trackerReglages.js",
  "./js/trackerPriseEnMain.js",
  // FilterPanel (modale unifiée Filtres ≡)
  "./js/filterPanel.js",
  // Helper window._loadCssOnce(href, id).
  // Chargé AVANT secoursMode.js dans index.html (consommateur).
  "./js/cssLazy.js",
  // Mode Secours (assignment équipes de recherche)
  "./js/secoursMode.js",
  // Secteurs + parcours de balayage du Mode Secours
  "./js/secoursBalayage.js",
  // Store IDB dédié photos Mode Secours (vue Live)
  "./js/secoursPhotos.js",
  "./js/main.js",

  // Librairies
  "./lib/jszip.min.js",
  // jsPDF UMD pour l'export PDF imprimable.
  "./lib/jspdf.umd.min.js",
  // html2canvas pour capture du rendu Leaflet OSM (PDF Briefing pompiers).
  "./lib/html2canvas.min.js",
  "./lib/leaflet/leaflet.css",
  "./lib/leaflet/leaflet.js",
  // Hors précache : leaflet-src.js + leaflet-src.esm.js (~500 KB chacun),
  // versions de debug JAMAIS chargées par index.html (qui ne charge que
  // leaflet.js minifié + leaflet.css + leaflet-imageoverlay-rotated.js).
  // Install plus rapide (~10 s sur 4G) → moins de risque d'interruption.
  // Plugin Leaflet.ImageOverlay.Rotated (vendored)
  "./lib/leaflet-imageoverlay-rotated.js",

  // Images Leaflet
  "./lib/leaflet/images/layers.png",
  "./lib/leaflet/images/layers-2x.png",
  "./lib/leaflet/images/marker-icon.png",
  "./lib/leaflet/images/marker-icon-2x.png",
  "./lib/leaflet/images/marker-shadow.png",

  // Données JSON
  "./data/index.json",
  // 🩸 LE PLAN DE DÉMO N'EST PAS PRÉ-CACHÉ.
  // Ses fichiers pèsent ~2 Mo, l'image du plan pour l'essentiel,
  // téléchargés à l'INSTALL par tout le monde — y compris
  // ceux qui ne l'ouvriront jamais.
  // Et surtout, pré-caché, il serait INÉVINÇABLE (cf _staticAssetUrls
  // et l'éviction LRU) : tester le hors-ligne avec lui donnerait un faux
  // « ça marche », alors qu'un plan ajouté par l'utilisateur, lui, peut
  // s'évincer tout seul.
  // Il se comporte comme n'importe quel plan servi : mis en cache
  // au premier chargement, évinçable, et pré-téléchargeable via 💾
  // Disponibilité hors-ligne. `data/index.json` reste pré-caché — c'est le
  // canal de configuration d'instance, et il est minuscule.

  // Icônes app / points
  "./icon/mkm-full.png",
  "./icon/karma.png",
  "./icon/compass-180.png",
  "./icon/compass-192.png",
  "./icon/compass-512.png",
  "./icon/marker-icon.png",
  "./icon/vehicule.png",
  "./icon/pc.png",
  "./icon/pb.png",
  "./icon/pa.png",
  "./icon/pe.png",
  "./icon/house.png",
  "./icon/info.png",
  "./icon/passage.png",
  "./icon/ps.png",
  "./icon/psf.png",
  "./icon/elec.png",
  "./icon/epure.png",
  "./icon/chatiere.png",
  "./icon/danger.png",
  "./icon/iconetrack.png",
  "./icon/peo.png",
  "./icon/pef.png",
  "./icon/eso.png",
  "./icon/esf.png",
  "./icon/cao.png",
  "./icon/caf.png",
  "./icon/jes.png",
  "./icon/jpe.png",
  "./icon/jps.png",
  "./icon/plaque.png",
  "./icon/portail.png",
  "./icon/ossuaire.png",
  "./icon/outil.png",
  "./icon/fontis.png",
  "./icon/entree_plan.png",
  "./icon/default.png",
  "./icon/compass.png",
  "./icon/compass.svg",
];

// =========================
// INSTALL
// =========================

// App shell CRITIQUE (cache d'abord, avec retry x3). Si l'install
// est interrompue (reload user, perte réseau brève, navigateur kill SW pour
// quota), au moins ces assets seront en cache → fallback document offline du
// fetch handler trouvera index.html. Le reste de ASSETS_TO_CACHE continue
// best-effort après ce bloc.
// Note : on garde tout ASSETS_TO_CACHE dans la boucle normale ensuite — le
// pré-cache critique est un SUR-ENSEMBLE mais avec retry. Aucune perte.
const CRITICAL_APP_SHELL = [
  "./index.html",
  "./",
  "./css/style.css",
  "./js/ktaSplash.js",
  "./js/copyright.js",
  // I18n + dico fallback. langManager.js est AWAIT-é au boot (main.js) et
  // fr.json est le fallback universel → tous deux critiques pour un boot offline
  // correct (sinon I18n.t retournerait les clés brutes au 1er install hors ligne).
  "./js/langManager.js",
  "./lang/fr.json",
  "./js/main.js",
  "./manifest.json",
  // Docs consultables offline : pages ouvertes depuis les modales in-app qui doivent
  // être disponibles sans réseau. Sans retry+self-heal, un fetch d'install
  // raté (FTP en cours de déploiement, réseau lent) laisse l'asset absent.
  "./docs/applications/NETWORK_AUDIT.html",
  "./docs/applications/NETWORK_AUDIT_HISTORIQUE.html",
  "./docs/applications/audit-pied.js",
  "./docs/applications/audit.css",
  "./docs/applications/README_USER.md",
  "./docs/applications/README_USER.en.md",
  "./docs/applications/README_USER.es.md",
  "./docs/applications/AI_CONTEXT.md"
];

async function _cacheWithRetry(cache, asset, attempts) {
  attempts = attempts || 3;
  let lastResult = null;
  for (let i = 0; i < attempts; i++) {
    // Utilise _cacheAddDiag (au lieu de cache.add direct)
    // pour catégoriser précisément l'erreur (404 vs réseau vs quota...).
    // Le log IDB est rempli automatiquement par _cacheAddDiag.
    const result = await _cacheAddDiag(cache, asset, "critical");
    if (result.ok) return true;
    lastResult = result;
    // Backoff léger pour laisser le réseau respirer (200ms, 500ms)
    if (i < attempts - 1) {
      await new Promise(function(r) { setTimeout(r, 200 * (i + 1)); });
    }
  }
  console.warn("[SW] CRITIQUE non caché après", attempts, "essais :", asset,
               "type=" + (lastResult && lastResult.type),
               "status=" + (lastResult && lastResult.status));
  return false;
}

// ADD-ONS (addons/<nom>/) : le précache ne prend que addons/index.json et chaque addon.json (🎮, Configuration et
// ConfAdmin lisibles hors ligne). Les fichiers d'un add-on et ceux des bibliothèques de son `utilise` entrent dans
// ADDONS_CACHE à son premier lancement (message ADDON_PREPARER de js/ktaAddons.js > charger) : personne ne télécharge
// un jeu qu'il ne lance pas. Ce cache survit aux bumps (gardé par l'activation) ; il garde aussi le texte de chaque
// manifeste lancé, sous son URL : un manifeste servi différent au lancement suivant (avec réseau) = fichiers repris
// avant le lancement ; inchangé = lancement sur la copie, fichiers revalidés en arrière-plan (un fichier changé sans
// manifeste changé arrive au lancement d'après). Un dossier retiré de addons/index.json est purgé à l'installation.
// Mêmes règles de nom et de chemin que js/ktaAddons.js (check-addons.js) ; un manifeste illisible est sauté.
// 🩸 Réseau d'abord, cache ensuite : l'install lit la version déployée, l'inspecteur hors ligne celle déjà en cache.
const ADDONS_CACHE = "myktamap-addons";
const RX_ADDON_NOM = /^[a-z0-9-]{1,32}$/;
async function _jsonAddons(url) {
  try {
    const r = await fetch(url, { cache: "no-store" });
    if (r.ok) return await r.json();
  } catch (e) { /* hors ligne : le cache */ }
  const c = await caches.match(url, { ignoreSearch: true });
  return c ? c.json() : null;
}

function _fichiersManifeste(m) {
  return (m && Array.isArray(m.fichiers) ? m.fichiers : []).filter(function (f) {
    return typeof f === "string" && /^(js|css|img)\/[A-Za-z0-9_-]+(\.[A-Za-z0-9]+)+$/.test(f);
  });
}

// Index et manifestes seulement (précache et inspecteur) ; `noms` = dossiers de l'index lu, null s'il est illisible.
async function _assetsAddons() {
  const out = [];
  out.noms = null;
  try {
    const idx = await _jsonAddons("./addons/index.json");
    if (!idx || !Array.isArray(idx.addons)) return out;
    out.push("./addons/index.json");
    out.noms = idx.addons.filter(function (n) { return RX_ADDON_NOM.test(n); });
    out.noms.forEach(function (nom) { out.push("./addons/" + nom + "/addon.json"); });
  } catch (e) { console.warn("[SW] add-ons :", e && e.message); }
  return out;
}

// Chemin "<nom>/<fichier>" d'un fichier d'add-on (js/ css/ img/) sous le scope, sinon null. addon.json n'en est pas un.
function _fichierAddon(url) {
  const scope = self.registration && self.registration.scope;
  const chemin = String(url || "").split(/[?#]/)[0];
  if (!scope || chemin.indexOf(scope + "addons/") !== 0) return null;
  const rel = chemin.slice(scope.length + 7);
  const i = rel.indexOf("/");
  if (i < 0 || !RX_ADDON_NOM.test(rel.slice(0, i))) return null;
  return _fichiersManifeste({ fichiers: [rel.slice(i + 1)] }).length ? rel : null;
}

// Fichier d'add-on demandé par la page : la copie d'ADDONS_CACHE, sinon le réseau seul (jamais rangé dans CACHE_NAME).
function _servirFichierAddon(request) {
  return caches.open(ADDONS_CACHE).then(function (c) { return c.match(request, { ignoreSearch: true }); })
    .catch(function () { return null; })
    .then(function (r) {
      return r || fetch(request).catch(function () {
        return new Response("", { status: 504, statusText: "Offline (add-on not cached)" });
      });
    });
}

// 🩸 Un serveur qui répond 200 avec la page de l'app à une adresse inconnue ne doit pas faire garder du HTML à la
// place d'un script : seule une réponse 200 qui n'est pas du HTML entre dans le cache.
async function _garderFichierAddon(cache, url) {
  try {
    const r = await fetch(url, { cache: "no-cache" });
    if (!r.ok || r.type !== "basic" || /text\/html/i.test(r.headers.get("Content-Type") || "")) return false;
    await cache.put(url, r);
    return true;
  } catch (e) { return false; }
}

async function _texteReseau(url, delai) {
  try {
    const r = await Promise.race([fetch(url, { cache: "no-store" }), new Promise(function (_, refus) {
      setTimeout(function () { refus(new Error("délai")); }, delai);
    })]);
    return r.ok ? await r.text() : null;
  } catch (e) { return null; }
}

// Prépare le lancement de `nom` : son dossier et ceux de son `utilise`, de proche en proche. → { ok, raison? } ;
// raison "hors-ligne" = un fichier manque et le réseau ne répond pas (jamais lancé avec du réseau), "reseau" = le
// serveur n'a pas rendu un fichier. `arriere` reçoit les revalidations à finir après la réponse.
async function _preparerAddon(nom, arriere) {
  const cache = await caches.open(ADDONS_CACHE);
  const vus = [];
  const file = [nom];
  while (file.length) {
    const n = file.shift();
    if (!RX_ADDON_NOM.test(n) || vus.indexOf(n) >= 0) continue;
    vus.push(n);
    const base = "./addons/" + n + "/";
    const reseau = await _texteReseau(base + "addon.json", 4000);
    const garde = await cache.match(base + "addon.json").then(function (r) { return r ? r.text() : null; });
    let m = null;
    try { m = JSON.parse(reseau || garde || "null"); } catch (e) { m = null; }
    if (!m || m.nom !== n) return { ok: false, raison: reseau === null ? "hors-ligne" : "manifeste" };
    const fichiers = _fichiersManifeste(m).map(function (f) { return base + f; });
    const presents = await Promise.all(fichiers.map(function (u) { return cache.match(u).then(Boolean); }));
    const manque = presents.indexOf(false) >= 0;
    if (reseau === null && manque) return { ok: false, raison: "hors-ligne" };
    if (reseau !== null && (manque || reseau !== garde)) {
      const oks = await Promise.all(fichiers.map(function (u) { return _garderFichierAddon(cache, u); }));
      if (oks.indexOf(false) >= 0) return { ok: false, raison: "reseau" };
      const voulus = new Set(fichiers.map(function (u) { return new URL(u, self.registration.scope).href; }));
      const prefixe = new URL(base, self.registration.scope).href;
      const cles = await cache.keys();
      await Promise.all(cles.filter(function (r) {
        return r.url.indexOf(prefixe) === 0 && !/\/addon\.json$/.test(r.url) && !voulus.has(r.url);
      }).map(function (r) { return cache.delete(r); }));
      // Manifeste écrit en dernier : un rafraîchissement interrompu se refait au lancement suivant.
      await cache.put(base + "addon.json", new Response(reseau, { headers: { "Content-Type": "application/json" } }));
    } else if (reseau !== null) {
      fichiers.forEach(function (u) { arriere.push(_garderFichierAddon(cache, u)); });
    }
    (Array.isArray(m.utilise) ? m.utilise : []).forEach(function (u) { file.push(u); });
  }
  return { ok: true };
}

// Dossiers absents de l'index : leurs fichiers et leur manifeste quittent ADDONS_CACHE (sans le créer).
async function _purgerAddonsRetires(noms) {
  if (!Array.isArray(noms) || !(await caches.has(ADDONS_CACHE))) return;
  const cache = await caches.open(ADDONS_CACHE);
  const racine = new URL("./addons/", self.registration.scope).href;
  const cles = await cache.keys();
  await Promise.all(cles.filter(function (r) {
    const rel = r.url.indexOf(racine) === 0 ? r.url.slice(racine.length) : "";
    return noms.indexOf(rel.split("/")[0]) < 0;
  }).map(function (r) { return cache.delete(r); }));
}

self.addEventListener("install", (event) => {
  console.log("[SW] Installation");

  event.waitUntil(
    // Vide le log des échecs précédents avant de commencer.
    // Sinon les anciennes erreurs (déjà résolues par un FTP postérieur)
    // continueraient d'apparaître dans l'Inspecteur SW.
    _clearInstallFailures().catch(function(){}).then(function() {
      return caches.open(CACHE_NAME);
    }).then(async (cache) => {
      // ⚡ Phase 1 — App shell critique (retry x3). Garantit qu'index.html est
      // cached même si l'install est interrompue après cette phase.
      console.log("[SW] Phase 1 — App shell critique...");
      for (const asset of CRITICAL_APP_SHELL) {
        const ok = await _cacheWithRetry(cache, asset, 3);
        if (ok) console.log("[SW] ✅ Critique caché :", asset);
      }
      console.log("[SW] Phase 1 OK. Phase 2 — reste assets (batchs parallèles)...");

      // Phase 2 PARALLÉLISÉE en batchs de 10 : un `for-of await` séquentiel sur
      // ~150 assets prend 30-60 s sur 4G, fenêtre d'interruption énorme (Safari iOS
      // kill SW, reload user, throttling Chrome Android background). Promise.allSettled
      // par batch de 10 → install ~5-10× plus rapide → fenêtre minuscule.
      // BATCH_SIZE = 10 : compromis raisonnable. Trop bas = trop séquentiel ;
      // trop haut (50+) = risque DDoS sur serveur dev nginx peu puissant.
      // HTTP/2 multiplexing géré nativement par le navigateur — pas besoin
      // de keepalive manuel.
      // `_cacheAddDiag` catch toutes ses propres exceptions et alimente le
      // log IDB d'install — on n'a pas besoin de wrapper try/catch ici.
      const BATCH_SIZE = 10;
      const addons = await _assetsAddons();
      await _purgerAddonsRetires(addons.noms).catch(function() { /* purge au prochain passage */ });
      const phase2Assets = ASSETS_TO_CACHE.concat(addons).filter(function(a) {
        return CRITICAL_APP_SHELL.indexOf(a) === -1;
      });
      for (let i = 0; i < phase2Assets.length; i += BATCH_SIZE) {
        const batch = phase2Assets.slice(i, i + BATCH_SIZE);
        const results = await Promise.allSettled(
          batch.map(function(asset) { return _cacheAddDiag(cache, asset, "phase2"); })
        );
        results.forEach(function(r, idx) {
          const asset = batch[idx];
          if (r.status === "fulfilled" && r.value && r.value.ok) {
            console.log("[SW] Caché :", asset);
          } else if (r.status === "fulfilled") {
            console.warn("[SW] Non caché :", asset,
                         "type=" + (r.value && r.value.type),
                         "status=" + (r.value && r.value.status || "-"));
          } else {
            // Cas rarissime : exception non-catchée par _cacheAddDiag
            console.warn("[SW] Non caché (exception batch) :", asset, r.reason);
          }
        });
      }
    })
  );

  self.skipWaiting();
});


// =========================
// ACTIVATE
// =========================

self.addEventListener("activate", (event) => {
  console.log("[SW] Activation");

  // si le SW redémarre (mais que le cache existe
  // déjà installé via une session précédente), on doit re-populer
  // _staticAssetUrls avant le 1er fetch. Sinon la LRU eviction au prochain
  // appel à _scheduleEviction pourrait considérer les statics comme évinçables.
  ASSETS_TO_CACHE.forEach((asset) => {
    const absUrl = _cacheKeyOf(asset);
    if (absUrl) _staticAssetUrls.add(absUrl);
  });

  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          // les caches de plan hors-ligne SURVIVENT au bump.
          .filter((key) => key !== CACHE_NAME && !_estCachePlan(key) && !_estCacheExt(key) && key !== ADDONS_CACHE)
          .map((key) => {
            console.log("[SW] Suppression ancien cache :", key);
            return caches.delete(key);
          })
      );
    }).then(async function() {
      // Fichiers d'add-ons laissés dans CACHE_NAME (précache d'avant, ou rangés au passage) : ils vivent dans
      // ADDONS_CACHE, lancés seulement.
      try {
        const cache = await caches.open(CACHE_NAME);
        const cles = await cache.keys();
        await Promise.all(cles.filter(function(r) { return _fichierAddon(r.url); }).map(function(r) { return cache.delete(r); }));
      } catch (e) { console.warn("[SW] add-ons hors de leur cache :", e && e.message); }
      // Self-heal app shell. Si l'install a été interrompue
      // (reload user pendant le pré-cache, navigateur a kill le SW pour
      // quota, etc.), CRITICAL_APP_SHELL peut être absent. À l'activate,
      // on vérifie et re-cache au besoin. Sans ça : page d'erreur
      // "index.html non enregistré" persistante après update du SW.
      try {
        const cache = await caches.open(CACHE_NAME);
        for (const asset of CRITICAL_APP_SHELL) {
          const cached = await cache.match(asset);
          if (!cached) {
            console.warn("[SW] Self-heal : " + asset + " absent du cache, re-fetch...");
            try {
              await _cacheWithRetry(cache, asset, 3);
              console.log("[SW] Self-heal OK :", asset);
            } catch (e) {
              console.error("[SW] Self-heal ÉCHEC :", asset, e);
            }
          }
        }
      } catch (e) {
        console.warn("[SW] Self-heal activate erreur :", e);
      }
    })
  );

  self.clients.claim();
});

// =========================
// MESSAGE
// =========================
// Handler de messages client → SW. Permet au client de :
//   1. Récupérer le CACHE_NAME courant (via MessageChannel) — utilisé par
//      mettreAJourCodeSeul() pour ne PAS purger le cache qu'on vient juste
//      de remplir au cours de reg.update(). Sans ça, la soft update
//      télécharge ~100 assets via install puis les supprime juste
//      après, forçant un re-download au reload = double latence inutile.
//   2. Déclencher skipWaiting explicitement si une nouvelle version attend.
//      Notre install fait déjà self.skipWaiting() mais on garde le handler
//      pour future flexibilité (rollout staged, etc.).
//
// Pattern MessageChannel : le client crée un channel, envoie port2 au SW,
// le SW répond via event.ports[0] (= port2). Garantit que la réponse
// arrive au bon client même si plusieurs onglets ouverts.
self.addEventListener("message", (event) => {
  // 🔒 Defense-in-depth : reject les messages
  // d'une origine différente. Standard SW garantit déjà l'isolation par
  // origine (un SW ne reçoit que les postMessage de clients dans son scope),
  // mais on ajoute le check explicite par paranoia/lecture audit. Coût zéro,
  // protège contre une éventuelle régression du browser ou un bug futur où
  // un mécanisme indirect (BroadcastChannel mal scopé, etc.) ferait passer
  // un message cross-origin.
  if (event.origin && event.origin !== self.origin) {
    console.warn("[SW] message reject : origine étrangère " + event.origin);
    return;
  }

  const data = event.data || {};
  if (data.type === "GET_CACHE_NAME") {
    if (event.ports && event.ports[0]) {
      event.ports[0].postMessage({ type: "CACHE_NAME", name: CACHE_NAME });
    }
    return;
  }
  if (data.type === "SKIP_WAITING") {
    // No-op pratique aujourd'hui car install fait déjà skipWaiting(),
    // mais permet un déclenchement explicite si jamais on retirait
    // skipWaiting() de install (rollout progressif futur).
    self.skipWaiting();
    return;
  }
  // Inspecteur Service Worker (cf js/swInspector.js).
  // Retourne la liste des assets attendus + critiques pour permettre
  // au client de comparer avec ce qui est vraiment en cache.
  // La page vient d'écrire ou de supprimer un cache de plan
  // hors-ligne : on invalide la mémoïsation pour que le prochain miss du cache
  // principal aille bien y regarder (sinon jusqu'à 30 s de décalage).
  if (data.type === "PLAN_CACHE_CHANGED") {
    _planCachesMemo = null;
    _planCachesMemoAt = 0;
    console.log("[SW] Caches de plan : mémo invalidée");
    return;
  }

  // Lancement d'un add-on (js/ktaAddons.js > charger) : accusé tout de suite (un SW d'avant, qui ne connaît pas ce
  // message, se repère à son silence), puis { ok, raison? } quand ses fichiers sont en cache.
  if (data.type === "ADDON_PREPARER") {
    const port = event.ports && event.ports[0];
    if (!port || typeof data.nom !== "string" || !RX_ADDON_NOM.test(data.nom)) return;
    port.postMessage({ type: "ADDON_RECU" });
    const arriere = [];
    const fin = _preparerAddon(data.nom, arriere).catch(function(e) {
      return { ok: false, raison: "erreur", message: String(e && e.message || e) };
    }).then(function(r) {
      port.postMessage(Object.assign({ type: "ADDON_PRET" }, r));
      return Promise.all(arriere);
    });
    if (event.waitUntil) event.waitUntil(fin);
    return;
  }

  if (data.type === "GET_EXPECTED_ASSETS") {
    if (event.ports && event.ports[0]) {
      const port = event.ports[0];
      const envoi = _assetsAddons().then(function(addons) {
        port.postMessage({
          type:      "EXPECTED_ASSETS",
          cacheName: CACHE_NAME,
          assets:    ASSETS_TO_CACHE.concat(addons),
          critical:  CRITICAL_APP_SHELL.slice()
        });
      });
      if (event.waitUntil) event.waitUntil(envoi);
    }
    return;
  }
  // Force re-fetch des assets manquants. Le client passe
  // la liste à re-cacher (typiquement le diff calculé par SwInspector),
  // on tente cache.add avec retry x3 pour chaque, on retourne le rapport.
  if (data.type === "REFETCH_MISSING_ASSETS") {
    const assets = Array.isArray(data.assets) ? data.assets : [];
    caches.open(CACHE_NAME).then(async function(cache) {
      // Paralléliser aussi le refetch user (clic bouton
      // "Récupérer manquants" ou auto-heal). Même logique batch=10 que
      // l'install phase 2 — gain de vitesse identique. Retry x3 conservé
      // par asset, mais les 10 assets du batch retentent en parallèle.
      const BATCH_SIZE = 10;
      const results = [];
      for (let i = 0; i < assets.length; i += BATCH_SIZE) {
        const batch = assets.slice(i, i + BATCH_SIZE);
        const batchResults = await Promise.allSettled(batch.map(async function(asset) {
          let ok = false;
          let lastResult = null;
          for (let attempt = 0; attempt < 3; attempt++) {
            const r = await _cacheAddDiag(cache, asset, "refetch");
            if (r.ok) { ok = true; break; }
            lastResult = r;
            if (attempt < 2) await new Promise(function(r2) { setTimeout(r2, 200 * (attempt + 1)); });
          }
          return {
            asset:  asset,
            ok:     ok,
            error:  ok ? null : (lastResult && lastResult.type) || "unknown",
            status: ok ? null : (lastResult && lastResult.status) || 0
          };
        }));
        batchResults.forEach(function(br, idx) {
          if (br.status === "fulfilled") {
            results.push(br.value);
          } else {
            results.push({ asset: batch[idx], ok: false, error: "exception", status: 0 });
          }
        });
      }
      if (event.ports && event.ports[0]) {
        event.ports[0].postMessage({ type: "REFETCH_DONE", results: results });
      }
    }).catch(function(e) {
      if (event.ports && event.ports[0]) {
        event.ports[0].postMessage({ type: "REFETCH_DONE", error: String(e.message || e), results: [] });
      }
    });
    return;
  }
  // Inspecteur SW : renvoie l'historique des échecs
  // d'install (stockés dans IDB myktamap_sw_install_log). Permet au
  // client d'afficher non seulement QUELS assets manquent (déjà connu
  // via diff ASSETS_TO_CACHE vs cache), mais POURQUOI (404 = FTP partiel,
  // 5xx = serveur en erreur, network = offline, quota = IDB plein, etc.).
  if (data.type === "GET_INSTALL_FAILURES") {
    _getInstallFailures().then(function(failures) {
      if (event.ports && event.ports[0]) {
        event.ports[0].postMessage({ type: "INSTALL_FAILURES", failures: failures });
      }
    });
    return;
  }
});

// =========================
// FETCH
// =========================

// LRU cap pour le cache dynamique. Sans plafond, chaque requête réseau
// s'ajoute au cache : en consultant 20 plans différents il grossit de
// plusieurs centaines de Mo, jusqu'à la purge OS qui détruit aussi les assets
// app critiques (cycle CacheStorage+IDB atomique). Cap à MAX_DYNAMIC_ENTRIES,
// URLs précachées au install exclues (elles restent intouchables).
const MAX_DYNAMIC_ENTRIES = 800;  // cap en ENTRÉES, appliqué aux seules tuiles

// 🩸 UNE ÉVICTION AVEUGLE DÉTRUIT L'ACCÈS HORS-LIGNE DU PLAN QU'ELLE VIENT
// DE METTRE EN CACHE.
//
// Mesuré sur un relevé tuilé : ouvrir le plan met 1 066 entrées en cache ;
// 30 s plus tard (le debounce ci-dessous) l'éviction FIFO en retire 136 —
// dont `plan-config.json`, les quatre fichiers de données du plan et le
// dictionnaire de langue, parce qu'ils sont arrivés AVANT les tuiles.
// Vérifié dans les deux sens : rechargement hors-ligne AVANT l'éviction → le
// plan s'ouvre, 864/864 tuiles ; APRÈS → il ne s'ouvre plus du tout, alors
// que 750 de ses tuiles sont toujours là, inutiles.
//
// Le cap visait « ~120 Mo si tiles ~150 KB ». Taille réelle mesurée ici :
// 38 Ko par tuile — 800 entrées valent donc ~30 Mo, soit 4× moins que son
// propre objectif, ET moins qu'un seul plan.
//
// L'invariant : **on n'évince jamais la clé de lecture d'un
// contenu qu'on garde.** Une tuile perdue se retélécharge ou se remplace par
// l'image de base ; un `plan-config.json` perdu rend tout le reste illisible.
// Seules les tuiles sont donc évincables.
function _estTuile(url) {
  try { return /\/tiles\/z-?\d+\/x\d+_y-?\d+\.[a-z0-9]+$/i.test(new URL(url).pathname); }
  catch (e) { return false; }
}
const _staticAssetUrls = new Set(); // populé au install ci-dessous

// Lookup dans les caches de plan (après miss du cache principal).
// Mémoïsé : `caches.keys()` à chaque requête non cachée serait du gaspillage.
// La page invalide via postMessage PLAN_CACHE_CHANGED après un pré-cache ou
// une suppression ; TTL de secours au cas où le message se perdrait.
let _planCachesMemo = null;
let _planCachesMemoAt = 0;
const PLAN_CACHES_TTL = 30000;
function _listerCachesPlan() {
  const now = Date.now();
  if (_planCachesMemo && (now - _planCachesMemoAt) < PLAN_CACHES_TTL) {
    return Promise.resolve(_planCachesMemo);
  }
  return caches.keys().then(function(keys) {
    _planCachesMemo = keys.filter(_estCachePlan);
    _planCachesMemoAt = Date.now();
    return _planCachesMemo;
  }).catch(function() { return []; });
}
function _matchCachesPlan(request) {
  return _listerCachesPlan().then(function(cles) {
    if (!cles.length) return null;
    return cles.reduce(function(p, cle) {
      return p.then(function(r) {
        return r || caches.open(cle).then(function(c) { return c.match(request); }).catch(function() { return null; });
      });
    }, Promise.resolve(null));
  });
}

// Helper : normalise un URL ou request en une clé de comparaison
function _cacheKeyOf(reqOrUrl) {
  try {
    if (typeof reqOrUrl === "string") return new URL(reqOrUrl, self.location.origin).href;
    if (reqOrUrl && reqOrUrl.url) return reqOrUrl.url;
  } catch(e) {}
  return null;
}

// LRU debounced : déclenché après un cache.put, en async. Au lieu de tourner
// à chaque requête, on planifie 1× toutes les 30s max via un flag.
let _evictionScheduled = false;
function _scheduleEviction() {
  if (_evictionScheduled) return;
  _evictionScheduled = true;
  // setTimeout n'est pas dispo dans tous les SW (workers limitent les timers)
  // mais Chrome/Safari modernes supportent. Fallback : run direct.
  const _run = () => {
    _evictionScheduled = false;
    caches.open(CACHE_NAME).then((cache) => cache.keys().then((reqs) => {
      // Filtre : entrées DYNAMIQUES (pas précachées au install) ET évinçables.
      // Tout ce qui n'est pas une tuile est une clé de lecture : on n'y touche
      // pas (cf le pavé sur MAX_DYNAMIC_ENTRIES).
      const dynamic = reqs.filter((r) => !_staticAssetUrls.has(_cacheKeyOf(r)) && _estTuile(r.url));
      if (dynamic.length <= MAX_DYNAMIC_ENTRIES) return;
      // FIFO : delete les plus anciens (en début d'array = insertion plus
      // ancienne, c'est la sémantique Cache API standard).
      const toEvict = dynamic.length - MAX_DYNAMIC_ENTRIES + 50;  // +50 = buffer pour éviter le yo-yo
      const slice = dynamic.slice(0, toEvict);
      return Promise.all(slice.map((r) => cache.delete(r))).then(() => {
        console.log("[SW] LRU eviction :", slice.length, "tuile(s) (cap " + MAX_DYNAMIC_ENTRIES +
                    ") — les fichiers de lecture des plans ne sont jamais évincés");
      });
    })).catch((e) => console.warn("[SW] LRU eviction erreur :", e));
  };
  // Délai pour debounce (évite N evictions consécutives sur burst de fetch)
  try { setTimeout(_run, 30000); } catch(e) { _run(); }
}

// Helper IDB lookup pour OSM tiles cache (cf js/osmTilesCache.js).
// Doit être appelé depuis le fetch handler. Retourne Promise<Blob | null>.
// IDB ouvert à chaque appel (overhead minime — IDB est rapide pour lookup
// par primary key). Pas de cache mémoire pour éviter divergence avec
// l'IDB modifié côté app.
function _osmTilesCacheLookup(z, x, y) {
  return new Promise(function(resolve) {
    if (!self.indexedDB) { resolve(null); return; }
    let req;
    try { req = self.indexedDB.open("myktamap_osm_tiles", 1); }
    catch(e) { resolve(null); return; }
    req.onerror = function() { resolve(null); };
    req.onsuccess = function() {
      const db = req.result;
      if (!db.objectStoreNames.contains("tiles")) { resolve(null); return; }
      try {
        const tx  = db.transaction("tiles", "readonly");
        const st  = tx.objectStore("tiles");
        const get = st.get(z + "/" + x + "/" + y);
        get.onsuccess = function() {
          const rec = get.result;
          resolve(rec && rec.blob ? rec.blob : null);
        };
        get.onerror = function() { resolve(null); };
      } catch(e) { resolve(null); }
    };
    // Pas d'upgradeneeded ici : si la DB n'existe pas encore (= jamais
    // d'écriture côté app), on retourne juste null (miss).
  });
}

// =========================
// INSTALL LOG DB (SwInspector V2)
// =========================
// IDB store pour tracer les échecs d'install (FTP partiel = 404 serveur,
// coupure réseau, quota dépassé, etc.). Permet à l'Inspecteur SW d'afficher
// non seulement QUELS assets manquent, mais POURQUOI (404/5xx/network/quota/
// parse/unknown). Vidé au début de chaque install pour ne pas accumuler
// d'anciens échecs résolus.
const INSTALL_LOG_DB = "myktamap_sw_install_log";
const INSTALL_LOG_VER = 1;
const INSTALL_LOG_STORE = "install_failures";

function _openInstallLogDB() {
  return new Promise(function(resolve, reject) {
    if (!self.indexedDB) { reject(new Error("IDB indispo")); return; }
    let req;
    try { req = self.indexedDB.open(INSTALL_LOG_DB, INSTALL_LOG_VER); }
    catch(e) { reject(e); return; }
    req.onupgradeneeded = function(e) {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(INSTALL_LOG_STORE)) {
        db.createObjectStore(INSTALL_LOG_STORE, { keyPath: "asset" });
      }
    };
    req.onsuccess = function() { resolve(req.result); };
    req.onerror   = function() { reject(req.error); };
  });
}

function _logInstallFailure(failure) {
  return new Promise(function(resolve) {
    _openInstallLogDB().then(function(db) {
      try {
        const tx = db.transaction(INSTALL_LOG_STORE, "readwrite");
        tx.objectStore(INSTALL_LOG_STORE).put({
          asset:     failure.asset,
          type:      failure.type     || "unknown",
          status:    failure.status   || 0,
          message:   failure.message  || "",
          timestamp: new Date().toISOString(),
          phase:     failure.phase    || "unknown"
        });
        tx.oncomplete = function() { resolve(true); };
        tx.onerror    = function() { resolve(false); };
      } catch(e) { resolve(false); }
    }).catch(function() { resolve(false); });
  });
}

function _clearInstallFailures() {
  return new Promise(function(resolve) {
    _openInstallLogDB().then(function(db) {
      try {
        const tx = db.transaction(INSTALL_LOG_STORE, "readwrite");
        tx.objectStore(INSTALL_LOG_STORE).clear();
        tx.oncomplete = function() { resolve(true); };
        tx.onerror    = function() { resolve(false); };
      } catch(e) { resolve(false); }
    }).catch(function() { resolve(false); });
  });
}

function _getInstallFailures() {
  return new Promise(function(resolve) {
    _openInstallLogDB().then(function(db) {
      try {
        const tx  = db.transaction(INSTALL_LOG_STORE, "readonly");
        const req = tx.objectStore(INSTALL_LOG_STORE).getAll();
        req.onsuccess = function() { resolve(req.result || []); };
        req.onerror   = function() { resolve([]); };
      } catch(e) { resolve([]); }
    }).catch(function() { resolve([]); });
  });
}

// =========================
// CACHE ADD AVEC DIAGNOSTIC
// =========================
// Remplace cache.add() (opaque) par un fetch + analyse explicite de la
// réponse + cache.put. Permet de catégoriser précisément l'erreur :
//   - "404"      : fichier absent du serveur (= bug FTP partiel)
//   - "5xx"      : serveur en erreur transitoire (502/503/504...)
//   - "4xx"      : autre erreur HTTP cliente (403, etc.)
//   - "network"  : TypeError fetch = offline / DNS / CORS
//   - "quota"    : IDB plein (QuotaExceededError sur cache.put)
//   - "parse"    : réponse mal formée
//   - "unknown"  : reste
async function _cacheAddDiag(cache, asset, phase) {
  let resp = null;
  // Étape 1 : fetch
  try {
    // "no-cache" : revalidé auprès du serveur (ETag / Last-Modified), jamais servi périmé par le cache HTTP, mais un
    // fichier inchangé répond 304 et ne repart pas. "reload" retéléchargeait tout le précache à chaque installation.
    resp = await fetch(new Request(asset, { cache: "no-cache" }));
  } catch (err) {
    const type = (err && err.name === "TypeError") ? "network" : "unknown";
    await _logInstallFailure({
      asset:   asset,
      type:    type,
      status:  0,
      message: (err && err.message) || String(err),
      phase:   phase
    });
    return { ok: false, type: type, message: (err && err.message) || String(err) };
  }
  // Étape 2 : analyse status HTTP
  if (!resp || !resp.ok) {
    const status = resp ? resp.status : 0;
    const type   = status === 404 ? "404"
                : (status >= 500 && status <= 599) ? "5xx"
                : (status >= 400 && status <= 499) ? "4xx"
                : "unknown";
    await _logInstallFailure({
      asset:   asset,
      type:    type,
      status:  status,
      message: resp ? (resp.statusText || "") : "no response",
      phase:   phase
    });
    return { ok: false, type: type, status: status };
  }
  // Étape 3 : cache.put
  try {
    await cache.put(asset, resp);
    const absUrl = _cacheKeyOf(asset);
    if (absUrl) _staticAssetUrls.add(absUrl);
    return { ok: true };
  } catch (err) {
    const type = (err && err.name === "QuotaExceededError") ? "quota"
              : (err && err.name === "SyntaxError")        ? "parse"
              : "unknown";
    await _logInstallFailure({
      asset:   asset,
      type:    type,
      status:  resp.status || 0,
      message: (err && err.message) || String(err),
      phase:   phase
    });
    return { ok: false, type: type, message: (err && err.message) || String(err) };
  }
}

// Repère de déploiement (cf. le handler fetch) : seule l'adresse à la racine du scope est normalisée.
function _estRepereDeploiement(url) {
  const scope = self.registration && self.registration.scope;
  return !!scope && url.split(/[?#]/)[0] === scope + "deploiement.json";
}
function _lireRepere(chemin) {
  return fetch(new URL(chemin, self.registration.scope).href, { cache: "no-store", credentials: "omit" })
    .then(function(r) {
      if (!r.ok || !/json/i.test(r.headers.get("Content-Type") || "")) return null;
      return r.json().then(function(j) {
        const c = j && j.commit;
        return typeof c === "string" && /^[0-9a-f]{7,40}$/.test(c) ? c : null;
      });
    })
    .catch(function() { return null; });
}
function _repereDeploiement() {
  return _lireRepere("deploiement.json")
    .then(function(c) { return c || _lireRepere("data/deploiement.json"); })
    .then(function(c) {
      return new Response(JSON.stringify({ commit: c }),
        { status: 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    });
}

// NOTIFICATIONS POUSSÉES (Web Push) — prise NEUTRE, contrat minimal : community-server-line.md §3.
// Un abonnement n'existe que si une extension l'a pris (pushManager, sur l'installation qui la greffe) ; myktamap.fr
// n'en prend jamais. Sans extension déclarée par l'index en cache (_extensionDeclaree), un message reçu est ignoré.
// Message (JSON, chiffré de bout en bout par le serveur pour CET appareil, RFC 8291) :
//   { titre?, corps?, url?, pastille?, tag?, urgent? } — titre 80 car. (défaut « MyKTAMap »), corps 240, url = un
//   chemin de l'app (même origine, sous le scope ; sinon l'accueil), pastille = nombre de l'icône (0 à 999 ; 0 la
//   retire), tag [A-Za-z0-9:_-] 64 car. (remplace la notification du même tag), urgent = reste à l'écran et resonne.
// Touchée : l'app ouverte prend le focus (message mktm:notification-ouverte { url }), sinon elle s'ouvre sur l'url.
// 🔒 Aucun script d'extension n'est importé ici (pas d'importScripts) : le SW n'exécute que ce contrat, texte seul.
// 🩸 Un message sans notification affichée est puni par le navigateur (avis générique, puis abonnement retiré) :
// tout message d'une installation reliée en affiche une.
function _pushTexte(v, max) { return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : ""; }
function _pushUrl(u) {
  const scope = self.registration.scope;
  try {
    const x = new URL(typeof u === "string" && u ? u : "./", scope);
    if (x.origin === self.location.origin && x.href.indexOf(scope) === 0) return x.href;
  } catch (e) { /* adresse illisible : l'accueil */ }
  return scope;
}
function _pushPropre(d) {
  const o = d && typeof d === "object" ? d : {};
  const n = Number(o.pastille);
  return {
    titre: _pushTexte(o.titre, 80) || "MyKTAMap",
    corps: _pushTexte(o.corps, 240),
    url: _pushUrl(o.url),
    pastille: Number.isInteger(n) && n >= 0 ? Math.min(n, 999) : null,
    tag: typeof o.tag === "string" && /^[A-Za-z0-9:_-]{1,64}$/.test(o.tag) ? o.tag : "kta-push",
    urgent: o.urgent === true
  };
}
function _pushPastille(n) {
  const nav = self.navigator;
  if (n === null || !nav || typeof nav.setAppBadge !== "function") return Promise.resolve();
  // Exception éventuelle de l'API : rejet de la promesse, ignoré comme un refus.
  return new Promise(function(r) {
    r(n > 0 ? nav.setAppBadge(n) : (typeof nav.clearAppBadge === "function" ? nav.clearAppBadge() : nav.setAppBadge(0)));
  }).catch(function() {});
}
function _pushAuxPages(message) {
  return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function(liste) {
    liste.forEach(function(c) { try { c.postMessage(message); } catch (e) { /* page fermée */ } });
    return liste;
  }).catch(function() { return []; });
}
// Une extension est-elle déclarée (index en cache : connexion « on » et au moins un module) ? Relu à chaque message :
// le SW réveillé par un push n'a aucune mémoire.
function _extensionDeclaree() {
  return caches.open(CACHE_NAME)
    .then(function(c) { return c.match("./data/index.json", { ignoreSearch: true }); })
    .then(function(r) { return r ? r.text() : ""; })
    .then(function(texte) {
      let sc = null;
      try { sc = ((JSON.parse(texte) || {}).config || {}).serverConnection; } catch (e) { return false; }
      const mods = _modulesDeclares(texte);
      return !!(sc && sc.state === "on" && mods && mods.length);
    })
    .catch(function() { return false; });
}
function _pushRecu(event) {
  return _extensionDeclaree().then(function(declaree) {
    if (!declaree) return;
    let brut = null;
    try { brut = event.data ? event.data.json() : null; } catch (e) { brut = null; }
    const m = _pushPropre(brut);
    return Promise.all([
      self.registration.showNotification(m.titre, { body: m.corps, tag: m.tag, renotify: m.urgent,
        requireInteraction: m.urgent, icon: "icon/compass-192.png", data: { url: m.url } }),
      _pushPastille(m.pastille),
      _pushAuxPages({ type: "mktm:notification-recue" })
    ]);
  });
}
self.addEventListener("push", function(event) { event.waitUntil(_pushRecu(event)); });
self.addEventListener("notificationclick", function(event) {
  event.notification.close();
  const url = _pushUrl(event.notification.data && event.notification.data.url);
  event.waitUntil(_pushAuxPages({ type: "mktm:notification-ouverte", url: url }).then(function(liste) {
    const page = liste.filter(function(c) { return c.url && c.url.indexOf(self.registration.scope) === 0; })[0];
    if (page && typeof page.focus === "function") return page.focus();
    return self.clients.openWindow(url);
  }));
});
// Abonnement renouvelé ou retiré par le navigateur : les pages ouvertes le disent à l'extension, qui se réabonne.
self.addEventListener("pushsubscriptionchange", function(event) {
  event.waitUntil(_pushAuxPages({ type: "mktm:abonnement-push-change" }));
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  // Ignore les schemes non-http(s) (chrome-extension://,
  // moz-extension://, safari-web-extension://, etc.). Les extensions
  // installées par l'user (adblocker, password manager, etc.) peuvent
  // émettre des fetch vers leurs propres ressources via la page MyKTAMap.
  // Le SW intercepte ces requêtes, mais le Cache API REFUSE les schemes
  // ≠ http/https → TypeError "Failed to execute 'put' on 'Cache': Request
  // scheme 'chrome-extension' is unsupported".
  // Bénin (l'extension reçoit sa réponse réseau normale) mais pollue la
  // console avec un error répété → confusion avec un vrai bug.
  // Fix : early-return sans event.respondWith → le SW n'intervient pas,
  // le navigateur résout la requête directement.
  const reqProtocol = (event.request.url || "").split(":")[0];
  if (reqProtocol !== "http" && reqProtocol !== "https") return;

  // 🩸 `reqUrl` est declare ICI, en TETE du handler : une branche inseree
  // avant une declaration `const` la lit en zone morte temporelle ->
  // ReferenceError a CHAQUE requete, handler fetch mort, hors-ligne contourne.
  // Toute branche ajoutee plus bas doit pouvoir lire reqUrl sans y penser.
  const reqUrl = event.request.url || "";

  // JAMAIS DE CACHE POUR UNE REQUÊTE D'EXTENSION OU AUTHENTIFIÉE.
  // Une installation peut servir le backend d'un module greffé à la même
  // adresse que l'app : sans cette règle, ses réponses (données de compte,
  // synchro) seraient mises en cache par le SW, servies périmées hors ligne et
  // conservées sur l'appareil. Le garde KtaExtensions.requete marque ses
  // requêtes (en-tête X-Kta-Ext) ; une requête portant Authorization ne se met
  // jamais en cache non plus (sémantique HTTP). On ne répond pas : le réseau
  // seul décide, comme sans SW.
  try {
    const h = event.request.headers;
    if (h && (h.get("X-Kta-Ext") || h.get("Authorization"))) return;
  } catch (e) { /* en-têtes illisibles : on continue normalement */ }

  // 🔒 FONDS IGN (data.geopf.fr, js/fondsCarte.js) : RÉSEAU SEUL, JAMAIS DE CACHE.
  // Le hors ligne des fonds de carte est OpenStreetMap seul (cache IndexedDB plus bas). Sans cette sortie, la branche
  // par défaut rangerait chaque tuile IGN dans CACHE_NAME (réponse CORS 200) : un hors ligne IGN en silence, et des
  // centaines d'entrées comptées dans le plafond du cache de l'app.
  // Même sortie pour l'outil Sous-sol (BRGM, recherche de ville et altitude IGN) : ses zones gardées vivent dans sa
  // base (js/sousSolDonnees.js), et rien d'une zone cherchée ne doit rester dans CACHE_NAME.
  if (/^https?:\/\/(?:data\.geopf|geoservices\.brgm)\.fr\//i.test(reqUrl)) return;

  // PLAN ZIP DÉCLARÉ PAR L'INDEX (`"zip": "data/x.zip"`) : RÉSEAU SEUL.
  // Le hors-ligne d'un tel plan est la copie gardée en IndexedDB (PlanRegistry.saveBlob),
  // pas le cache du SW : sans cette sortie, la branche par défaut rangerait chaque archive
  // (des centaines de Mo) une seconde fois dans CACHE_NAME, et la servirait cache-first —
  // la requête conditionnelle de fraîcheur n'atteindrait jamais le serveur.
  if (/\.zip(\?|$)/i.test(reqUrl)) return;

  // SONDES DE FRAÎCHEUR : RÉSEAU SEUL, JAMAIS DE CACHE.
  // `planOffline.verifierMaj()` envoie des requêtes CONDITIONNELLES sur les
  // fichiers d'un plan pré-téléchargé pour savoir s'ils ont changé côté
  // serveur. 🩸 Sans cette sortie anticipée, la branche par défaut (cache-first)
  // les servirait depuis le cache : la sonde n'atteindrait JAMAIS le serveur et
  // répondrait toujours « rien n'a changé » — exactement le mensonge qu'elle
  // est censée lever.
  // Le marqueur est dans la query : il rend aussi la requête distincte pour le
  // Cache API (pas de collision avec l'entrée réelle). On ne met RIEN en cache
  // ici — sinon chaque vérification polluerait le cache de N entrées jetables,
  // comptées dans le plafond de 800.
  if (/[?&]_ktacheck=1(&|$)/.test(reqUrl)) {
    event.respondWith(
      fetch(event.request).catch(function() {
        return new Response("", { status: 504, statusText: "Sonde impossible (hors-ligne)" });
      })
    );
    return;
  }

  // 🆘 Bypass cache TOTAL pour /killsw.html (page de reset
  // d'urgence). Si on cachait cette page, le SW coincé servirait
  // l'ancienne version qui ne ferait pas le bon kill switch. Toujours
  // récupérer la dernière version depuis le serveur, JAMAIS cacher.
  // Le `network-only + no-store` garantit qu'elle est toujours fraîche
  // même si le SW est zombie ailleurs.
  if (/\/killsw\.html(\?|$)/.test(reqUrl)) {
    event.respondWith(
      fetch(event.request, { cache: "no-store" })
        .catch(() => new Response("<!doctype html><h1>killsw.html indispo offline</h1>", {
          status: 503,
          headers: { "Content-Type": "text/html" }
        }))
    );
    return;
  }

  // REPÈRE DE DÉPLOIEMENT : RÉSEAU SEUL, RÉPONSE NORMALISÉE (lu par js/swRegister.js).
  // `deploiement.json` porte le commit servi (`commit`) ; le script de déploiement l'écrit à la racine, ou sous data/
  // quand l'installation sert son propre dossier de données. Chaque commit nouveau réinscrit le SW (sw.js?d=<commit>) :
  // un correctif sans changement de CACHE_NAME arrive au chargement suivant. La page reçoit TOUJOURS 200
  // { commit: <sha> | null } : ni 404 (installation sans script de déploiement), ni page de l'app (adresse inconnue
  // servie en 200 par le serveur), ni copie en cache. 🔒 Un repère qui n'est pas un sha hexadécimal vaut null.
  if (_estRepereDeploiement(reqUrl)) {
    event.respondWith(_repereDeploiement());
    return;
  }

  // Bypass cache TOTAL pour /Licence-pro.json (signal
  // d'instance pro). Doit être TOUJOURS fetched live depuis le serveur :
  //  - Sur community (myktamap.fr) : 404 attendu → mode community
  //  - Sur instance pro : 200 attendu → mode pro activé côté client
  //  - Si un déployeur retire le fichier, le mode pro doit s'éteindre
  //    instantanément au prochain check (pas de cache LRU qui le maintient).
  // Le `cache: "no-store"` force la requête vers le réseau. Hors ligne, le `catch`
  // répond 503 marqué `X-Kta-Hors-Ligne` — PAS 404 : un 404 veut dire « pas de
  // licence » et effacerait celle de l'appareil (hors wifi : gate community au lieu
  // du dernier compte, état « licence requise » au lieu de « injoignable »).
  if (/\/Licence-pro\.json(\?|$)/.test(reqUrl)) {
    event.respondWith(
      fetch(event.request, { cache: "no-store" })
        .catch(() => new Response("", {
          status: 503,
          headers: { "Content-Type": "application/json", "X-Kta-Hors-Ligne": "1" }
        }))
    );
    return;
  }

  // OSM TILES CACHE OFFLINE — Intercept des requêtes vers
  // tile.openstreetmap.org pour servir depuis IndexedDB si l'user a
  // pré-caché les tuiles via le bouton « 💾 Cacher pour offline » de
  // Vue OSM (modale + Home widget). Permet d'utiliser Vue OSM en mode
  // hors-réseau (= sortie terrain Mode Secours cellular faible/coupé).
  // Architecture :
  //   1. Match URL `*://*.tile.openstreetmap.org/{z}/{x}/{y}.png`
  //   2. Lookup IDB store "myktamap_osm_tiles/tiles" (key="z/x/y")
  //   3. Hit → return new Response(blob, {200, content-type:image/png})
  //   4. Miss → fetch réseau (= comportement normal)
  // Privacy : tout local, jamais transmis. Pattern cohérent avec
  // Licence-pro.json et denylist.json (bypass conditionnel).
  if (/(?:^https?:)?\/\/(?:[a-z]+\.)?tile\.openstreetmap\.org\/(\d+)\/(\d+)\/(\d+)\.png/.test(reqUrl)) {
    const m = reqUrl.match(/(\d+)\/(\d+)\/(\d+)\.png/);
    if (m) {
      const z = m[1], x = m[2], y = m[3];
      event.respondWith(
        _osmTilesCacheLookup(z, x, y).then(function(blob) {
          if (blob) {
            return new Response(blob, {
              status: 200,
              headers: { "Content-Type": "image/png", "X-OSM-Cache": "hit" }
            });
          }
          // Miss : fetch réseau normal (peut échouer si offline → tile vide)
          return fetch(event.request, { mode: "cors", credentials: "omit" });
        }).catch(function() {
          // Fail-safe : tentative réseau ultime
          return fetch(event.request, { mode: "cors", credentials: "omit" })
            .catch(function() {
              // Vraiment offline + pas en cache → réponse vide pour ne pas casser
              return new Response("", { status: 504 });
            });
        })
      );
      return;
    }
  }

  // Bypass cache TOTAL pour /denylist.json (kill-switch
  // anti-fuite des plans qui ont leaké publiquement). Doit toujours être
  // fetched live pour propager les updates sans devoir bump le CACHE_NAME.
  //  - 404 attendu si aucune denylist publiée → aucun blocage actif
  //  - 200 attendu si denylist publiée → check client-side au prochain load
  // Le cache 24h côté client (localStorage) gère le mode offline.
  // Pattern identique à Licence-pro.json — fichier de control serveur.
  if (/\/denylist\.json(\?|$)/.test(reqUrl)) {
    event.respondWith(
      fetch(event.request, { cache: "no-store" })
        .catch(() => new Response('{"version":1,"deny":[]}', {
          status: 200,
          headers: { "Content-Type": "application/json" }
        }))
    );
    return;
  }

  // STRATEGIE NETWORK-FIRST POUR LES DOCS
  // 🩸 Les docs HTML/MD changent à chaque release MAIS un cache-first les sert "stale" tant
  // que CACHE_NAME ne change pas et que l'asset est piégé dans le cache.
  // Plus grave : déploiement FTP non-atomique → pendant install, l'asset
  // peut être en cours d'upload (fichier tronqué) → 3 retries `_cacheWithRetry`
  // (0.7s) échouent → asset absent → fallback réseau ultérieur peut récupérer
  // une version partielle et la cacher → version invalide piégée pour toujours.
  //
  // D'où, pour /docs/applications/*.html et *.md (= modale Documentation +
  // Audit + README + AI Context), on fait du network-first avec timeout 3s
  // et fallback cache. Garantit la fraîcheur en online (cas standard) +
  // résilience offline (= cache valide servi seulement si réseau échoue).
  // Le cache.put silencieux maintient le cache à jour pour l'usage offline.
  if (/\/docs\/applications\/.*\.(html|md)(\?|$)/.test(reqUrl)) {
    event.respondWith((async function() {
      const cache = await caches.open(CACHE_NAME);
      try {
        const networkPromise = fetch(event.request, { cache: "no-store" });
        const timeoutPromise = new Promise(function(_, reject) {
          setTimeout(function() { reject(new Error("network timeout")); }, 3000);
        });
        const networkResp = await Promise.race([networkPromise, timeoutPromise]);
        if (networkResp && networkResp.ok) {
          // Met à jour le cache silencieusement (best-effort)
          try { cache.put(event.request, networkResp.clone()); } catch(e) {}
          return networkResp;
        }
        // 304 / autres → fallback cache
        throw new Error("non-ok status " + (networkResp && networkResp.status));
      } catch (e) {
        // Réseau KO ou timeout → fallback cache (peut être stale mais utilisable)
        const cachedResp = await cache.match(event.request);
        if (cachedResp) return cachedResp;
        // Pas en cache + offline → réponse explicite (mieux que 504 vide)
        return new Response(
          "Document indisponible hors-ligne. Reconnecte-toi pour le consulter.",
          { status: 504, headers: { "Content-Type": "text/plain; charset=utf-8" } }
        );
      }
    })());
    return;
  }

  // STRATEGIE NETWORK-FIRST POUR LES DICOS i18n (lang/*.json)
  // 🩸 Les dicos changent souvent, mais le cache-first les sert « stale » tant
  // que CACHE_NAME ne bump pas ET que le SW se réinstalle : des clés récentes
  // s'affichent humanisées (« Change Btn »), et un SW zombie qui ne se met
  // jamais à jour garde la traduction périmée INDÉFINIMENT.
  //
  // D'où : network-first + timeout 2.5s + fallback cache. Online → dico TOUJOURS
  // frais (nouvelles clés visibles dès le déploiement, sans dépendre du bump
  // CACHE_NAME ni de l'état du SW). Offline / réseau lent → fallback cache
  // précaché (boot offline préservé ; `fr.json` reste le fallback universel).
  // langManager fetch les dicos au boot → reçoit la version réseau fraîche →
  // plus jamais de clé humanisée affichée à l'user dès qu'il est en ligne.
  if (/\/lang\/[a-z-]+\.json(\?|$)/.test(reqUrl)) {
    event.respondWith((async function() {
      const cache = await caches.open(CACHE_NAME);
      try {
        const networkPromise = fetch(event.request, { cache: "no-store" });
        const timeoutPromise = new Promise(function(_, reject) {
          setTimeout(function() { reject(new Error("network timeout")); }, 2500);
        });
        const networkResp = await Promise.race([networkPromise, timeoutPromise]);
        if (networkResp && networkResp.ok) {
          // Met à jour le cache silencieusement (best-effort) pour l'offline.
          try { cache.put(event.request, networkResp.clone()); } catch(e) {}
          return networkResp;
        }
        throw new Error("non-ok status " + (networkResp && networkResp.status));
      } catch (e) {
        // Réseau KO/timeout → fallback cache. `ignoreSearch:true` car langManager
        // ajoute `?v=<build>` à l'URL (cache-buster) → il faut matcher
        // l'entrée PRÉCACHÉE (sans query) pour un boot offline.
        const cachedResp = await cache.match(event.request, { ignoreSearch: true });
        if (cachedResp) return cachedResp;
        // Pas en cache + offline → dico vide en 200 (JAMAIS rejeter : sinon
        // langManager._loadDict throw et I18n.init plante au boot). Dégrade
        // proprement vers le fallback FR puis la clé humanisée.
        return new Response("{}", {
          status: 200,
          headers: { "Content-Type": "application/json; charset=utf-8" }
        });
      }
    })());
    return;
  }

  // data/reglages.json (réglages facultatifs de l'installation, js/ktaInstance.js) : réseau d'abord comme l'index,
  // gardé en cache pour le hors-ligne. Jamais précaché : absent par défaut (404 nominal). 🩸 Un 404 du SERVEUR
  // (fichier retiré) vide le cache : sinon le repli rejouerait pour toujours un réglage supprimé.
  if (/\/data\/reglages\.json(\?|$)/.test(reqUrl)) {
    event.respondWith((async function() {
      const cache = await caches.open(CACHE_NAME);
      try {
        const rep = await Promise.race([fetch(event.request, { cache: "no-store" }), new Promise(function(_, reject) {
          setTimeout(function() { reject(new Error("network timeout")); }, 3000);
        })]);
        if (rep.ok) cache.put(event.request, rep.clone()).catch(function() { /* quota : la réponse part quand même */ });
        else if (rep.status === 404) cache.delete(event.request, { ignoreSearch: true }).catch(function() { /* idem */ });
        return rep;
      } catch (e) {
        const enCache = await cache.match(event.request, { ignoreSearch: true });
        return enCache || new Response("", { status: 404, headers: { "Content-Type": "application/json" } });
      }
    })());
    return;
  }

  // NETWORK-FIRST POUR data/index.json (mode serveur kiosque).
  // Le fichier est précaché (boot offline) MAIS il est aussi le canal de
  // configuration d'une instance auto-hébergée (plans, flags, sous-titre,
  // liaisons — cf community-server-line.md). En cache-first, un admin qui
  // modifie son index ne propage RIEN avant réinstallation du SW. Pattern
  // identique aux dicos i18n : réseau (no-store, timeout 3s) → maj cache
  // silencieuse → fallback cache si offline/lent.
  if (/\/data\/index\.json(\?|$)/.test(reqUrl)) {
    event.respondWith((async function() {
      const cache = await caches.open(CACHE_NAME);
      try {
        const networkPromise = fetch(event.request, { cache: "no-store" });
        const timeoutPromise = new Promise(function(_, reject) {
          setTimeout(function() { reject(new Error("network timeout")); }, 3000);
        });
        const networkResp = await Promise.race([networkPromise, timeoutPromise]);
        if (networkResp && networkResp.ok) {
          try { cache.put(event.request, networkResp.clone()); } catch(e) {}
          try { networkResp.clone().text().then(_garderModulesDeclares).catch(function() {}); } catch(e) {}
          return networkResp;
        }
        throw new Error("non-ok status " + (networkResp && networkResp.status));
      } catch (e) {
        const cachedResp = await cache.match(event.request, { ignoreSearch: true });
        if (cachedResp) return cachedResp;
        // Pas en cache + offline → 404 JSON propre (decouvrirPlansServeur
        // log « absent » et continue — jamais de crash au boot).
        return new Response("", { status: 404, headers: { "Content-Type": "application/json" } });
      }
    })());
    return;
  }

  // FICHIERS D'ADD-ONS : leur cache à eux (rempli au lancement, cf _preparerAddon), sinon le réseau seul.
  if (_fichierAddon(reqUrl)) {
    event.respondWith(_servirFichierAddon(event.request));
    return;
  }

  // PAGES ET FEUILLES DE STYLE DES DOSSIERS DE MODULES (cf _reseauDabordPageExt). Le test synchrone écarte
  // d'emblée index.html et tout fichier à la racine : le démarrage hors ligne de l'app ne lit rien de plus.
  if (_candidatPageExt(reqUrl, event.request.destination)) {
    event.respondWith(_dossiersExtPrets().then(function(dossiers) {
      return _dansDossierExt(reqUrl, dossiers) ? _reseauDabordPageExt(event.request) : _parDefaut();
    }));
    return;
  }

  event.respondWith(_parDefaut());
  return;

  // ⚠️ Déclarée en fonction (hissée) : les branches au-dessus peuvent s'y replier.
  function _parDefaut() { return (
    // On scope `caches.match()` au
    // CACHE_NAME courant uniquement. Le `caches.match()` global cherche
    // dans TOUS les caches existants — y compris d'anciens caches pas
    // encore supprimés par l'activate (qui est async). Sans ce scope,
    // le SW peut servir une entrée d'un ancien cache après bump.
    caches.open(CACHE_NAME).then(function(c) { return c.match(event.request); })
      // miss du cache principal → on regarde les caches de plan
      // hors-ligne avant de sortir sur le réseau.
      .then(function(r) { return r || _matchCachesPlan(event.request); })
      // Module d'extension déclaré (cache durable, cf _garderModulesDeclares).
      .then(function(r) {
        if (r) return r;
        return caches.has(MODULES_EXT_CACHE).then(function(existe) {
          return existe ? caches.open(MODULES_EXT_CACHE).then(function(c) { return c.match(event.request); }) : null;
        }).catch(function() { return null; });
      })
      .then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(event.request)
        .then((networkResponse) => {
          if (
            !networkResponse ||
            networkResponse.status !== 200 ||
            networkResponse.type === "opaque"
          ) {
            return networkResponse;
          }

          const responseClone = networkResponse.clone();

          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
            // Planifie une eviction LRU si on a dépassé le cap.
            _scheduleEviction();
          });

          return networkResponse;
        })
        .catch(() => {
          // le .catch() doit
          // TOUJOURS retourner une Response valide.
          //
          // Pour les navigations document (HTML), on essaie PLUSIEURS clés
          // de cache car index.html peut être stocké sous différentes URL
          // selon comment il a été demandé à l'install :
          //   - "./" → résolu à <origin>/
          //   - "./index.html" → résolu à <origin>/index.html
          //   - et leurs variantes absolues
          // L'install met les DEUX (cf ASSETS_TO_CACHE), mais en cas de
          // bug install partiel (un seul des deux cachés), on tente
          // chaque clé jusqu'à trouver. Sinon page d'erreur claire avec
          // bouton recovery vers killsw.html.
          //
          // Pour les assets non-document (CSS/JS/img/json/…) → 504
          // explicite. Côté consumer, le browser traite ça comme un fetch
          // échoué normal — c'est ce qu'attend le link.onerror de
          // _loadCssOnce (fallback dégradé) et les fetch métier .catch().
          if (event.request.destination === "document") {
            // On scope tous les
            // caches.match() au CACHE_NAME courant pour éviter de servir
            // une entrée d'un ancien cache pas encore supprimé.
            return caches.open(CACHE_NAME).then(function(c) {
              return c.match("./index.html")
                .then((r) => r || c.match("./"))
                .then((r) => r || c.match("/index.html"))
                .then((r) => r || c.match("/"));
            })
              .then((r) => r || new Response(
                "<!doctype html><html lang=fr><head><meta charset=utf-8>" +
                "<title>MyKTAMap — Hors-ligne</title>" +
                "<style>body{font-family:system-ui,sans-serif;background:#0a0d18;color:#e8eaf0;padding:24px;line-height:1.6;max-width:640px;margin:0 auto}" +
                "h1{color:#f4c542}code{background:#1a1f2e;padding:2px 6px;border-radius:4px;color:#8cb4ff}" +
                "a{color:#8cb4ff;text-decoration:underline}a:hover{color:#f4c542}" +
                "button{background:#f4c542;color:#1a1f2e;border:0;padding:10px 20px;border-radius:6px;font-weight:700;cursor:pointer;margin-top:16px}</style></head><body>" +
                "<h1>⚠️ Hors-ligne</h1>" +
                "<p>L'application n'a pas pu se charger en mode hors-ligne. Le Service Worker n'a pas trouvé <code>index.html</code> dans son cache local.</p>" +
                "<p><strong>Solutions :</strong></p>" +
                "<ol>" +
                "<li>Reconnecte-toi à Internet puis rafraîchis la page (F5 ou Ctrl+R).</li>" +
                "<li>Si le problème persiste, va sur <a href='/killsw.html'>/killsw.html</a> pour réinitialiser le Service Worker (tes données locales sont conservées).</li>" +
                "</ol>" +
                "<button onclick='location.reload()'>↻ Recharger la page</button>" +
                "</body></html>",
                { status: 504, headers: { "Content-Type": "text/html; charset=utf-8" } }
              ));
          }
          return new Response("", {
            status: 504,
            statusText: "Offline (asset not cached)"
          });
        });
    })
  ); }
});