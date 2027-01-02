/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */


// vue3d.js — vue 3D à la première personne autour de la position du tracker, ouverte par le bouton cube de
// la barre de droite (interface.js > _ouvrirVue3D, qui la charge à la demande avec css/vue3d.css) ; three.js
// (lib/three/) n'est importé qu'à la première ouverture. Tout est précaché par sw.js (la 3D sert sous terre).
// Expose : window.KtaVue3D = { ouvrir(opts) → Promise<bool>, fermer(opts) → Promise<bool recalé>, etat(o), parois(),
//   textures(), mesurer(opts), basculerVue(), basculerSuivi(), basculerRendu(),
//   reglerQualite("desactive" | "bas" | "moyen" | "eleve" | "ultra"), incliner(deg), zoomer(facteur), panner(dx, dz),
//   surPlace(), niveauEdition(sens), reglerPortee(m), reglerPoints(m), reglerLampe(%), reglerFaisceau(°),
//   reglerPleinJour(bool), reglerLampePlace("main" | "frontale"), reglerNiveauxVus("voisins" | "tous" | "mien"), reglerEstomper(bool),
//   changerNiveau(sens), avancer(m), tourner(deg), suivre(), placer(x, y, cap), reglerHauteur(m), origineItineraire(),
//   placerSurTracker(), allerSurTracker(), trackerRecale(), charge(), gesteAnime(bool), greffer(g) (prise neutre
//   d'un add-on, _ctxGreffe), viser(cx, cy) (colonne d'outils de la vue d'édition : outils de la carte, _poserSommet),
//   allerA(choix) (résultat de la recherche, pris par SearchPoints.prendreChoix : la vue se tourne vers lui),
//   raccourcis() (touches et gestes, lus par shortcutsCheatsheet.js), altitude(x, y) / entremeles() (relevés du
//   checkup : sol en pente, niveaux entremêlés) } ;
//   code « six vers le bas » : kta:vue3dCode ;
//   opts : { distanceVue (m), tuiles (bool), depart {x, y, cap, niveau}, densiteMax, stats, attenteReprise (ms),
//   retourFocus, cacheNiveaux (false : caches par niveau coupés, checkup avant / après), avance (false : matières
//   non préparées, checkup qui compte ce que tient le GPU),
//   commandes ("joystick" | "pave" : sinon joystick au téléphone, pavé au PC ou option ⚙️, _commandesVoulues) }.
// Scène (m : x = x image / scale, z = y image / scale, y = hauteur), trois rendus retenus par plan : MIXTE (défaut :
// structures dressées partout, tracés en tubes seulement loin d'elles, ouverts en entrant dans une chambre),
// STRUCTURES seules (tracés au sol) ou GALERIE seule (tracés en tubes, js/galerieEmprise.js) ; zones, itinéraire
// (ruban plein, chevrons de sens, étapes, 🏁), ronds d'intersection et surlignage 📏 de la carte (_majDistTot), POI
// en panneaux (danger : halo rouge au sol ; favori : ⭐) ; membres, repères et itinéraires d'une extension
// (KtaPresences ; ma place libre leur est montrée, _publierPosition ; rien sans extension) ; un niveau actif et ses
// voisins à leur altitude (réglage ⚙️ Niveaux, _voisinsPreparer, sans pas ni panneaux), passages en
// volume (_construireVolume) comme les accès de surface sans passage (puits fermés, comblés, bouché, d'extraction,
// bassin, cavage) et les formes de POI (chatière, plaque, épure, portail, véhicule) : _volumeAcces ; changement de
// niveau derrière un fondu (_lancerGeste). Tuiles autour de soi, lampe frontale, rendu au mouvement seul.
// ⚠️ contrat : filtres = ceux de la carte (window._ktaRuntimeFilters, calques de données, niveaux visibles), lus à
// chaque construction et suivis par FilterPanel.onChange ; ≡ ouvre le même panneau (filterPanel.js) par-dessus.
// Masquer ne retire que le dessin : collisions, parois des tubes et passages 🪜 restent ; l'itinéraire, comme en 2D,
// ne suit aucun filtre et se redessine à `kta:itineraireChange` (road.js). Données du plan changées pendant la vue
// (session, calque rapatrié ou restitué, annulation, légende) : `kta:donneesPlanChange` (utils.js >
// ktaSignalerDonneesPlan), empreinte relue après la rafale, scène refaite sur place (_majDonnees). Guidage : bandeau,
// chevrons (_lireGuidage), recalcul auto en libre (_recalerLibre), survol de l'itinéraire (_majSurvol) ; toucher
// un POI ouvre sa fiche de la carte (_ouvrirFiche, « Y aller » : origineItineraire). En
// libre, un tracker choisi comme départ depuis la vue y amène la place (placerSurTracker), « 📍 Je suis ici » d'une
// fiche la pose au point (trackerRecale).
// ⚠️ contrat : hauteur = celle DU NIVEAU affiché (config.js > getNiveauVertical / setHauteurNiveau), la même que
// ⛏️ Volume exploité, réglée aussi en 3D ; un changement de niveau (passage 🪜, suivi) reprend la sienne (_reindexer).
// ⚠️ contrat : déplacement à hauteur d'yeux = règle du pas, jamais une copie (tracking.js >
// ktaSegmentsBloquesParStructure ; galerie : KtaGalerie.segmentsBloques ; mixte : les deux, et paroisBloquent ;
// partout, KtaGalerie.zonesBloquent : zones et obstacles des accès), sur la largeur d'un corps ; vue d'édition :
// survol (_pas). Le tracker n'est pas déplacé (décision produit) : à la fermeture, « Je suis ici ? » propose de le
// recaler (position, niveau), en saut : ni validation ni distance estimée, rien de « terrain » au Carnet.
// 🩸 three.js est un module ES : import() dynamique, URL absolue (pas d'import map, la CSP refuse tout script en
// ligne). Fermer libère le contexte WebGL (forceContextLoss) : un navigateur en garde peu (iOS ~ 8, Chrome 16).
// Fichiers, dans l'ordre de chargement (interface.js > _chargerVue3D) :
//   vue3d.js (ici : constantes, état, données du plan, géométrie, tuiles, scène, boucle, espace partagé),
//   vue3dObjets.js (structures, galeries, POI, passages, accès, itinéraire), vue3dTextures.js (textures peintes 🧱),
//   vue3dNiveaux.js (voisins, entremêlés, caches par niveau),
//   vue3dDeplacement.js (caméra, pas, portée et lampe, changement de niveau),
//   vue3dInterface.js (DOM, menus, fiches, recherche, réglages ⚙️),
//   vue3dOutils.js (dessin, guidage, survol, mini-carte, capture PNG, joystick),
//   vue3dEnrichi.js (cran « Élevé » : ombres aux raccords, taches, lampe, roche irrégulière),
//   vue3dHumide.js (cran « Élevé » : eau et roche mouillée), vue3dRoche.js (de même : roche redessinée),
//   vue3dMatieres.js (de même : effondrement, remblai, sol et ciel), vue3dMacon.js (de même : maçonneries irrégulières),
//   vue3dOuvrages.js (de même : métal et bois usés), vue3dGravats.js (de même : gravats au pied des parois),
//   vue3dAvance.js (matières prêtes avant d'être rencontrées),
//   vue3dApi.js (greffe, ouvrir / fermer, état, window.KtaVue3D).
// Doc : docs/ETUDE_VUE_3D.md, vue3d.md § ui.md § Vue 3D · Garde-fous : scripts/smoke/checkup-vue-3d.js, scripts/check-vue3d-fichiers.js

(function () {
  "use strict";

  // ⚠️ contrat : la vue 3D tient en plusieurs fichiers, chargés dans un ordre fixe par interface.js > _chargerVue3D
  // (carte : vue3d.md). Ils partagent cet espace interne : chacun y dépose en fin de fichier ce que les
  // autres lisent (Object.assign(V, …)) et en tire en tête ce qu'il lit (const { … } = V) ; un nom défini dans un
  // fichier chargé après est lié à la fin du chargement (V.aLier). Le dernier fichier le retire de window : ce n'est
  // pas une API (garde-fou : scripts/check-vue3d-fichiers.js).
  // 🩸 Une variable d'état réassignée (_e, THREE…) a une copie par fichier qui la lit : on l'écrit par
  // V.poserEtat(nom, valeur), jamais par `nom = valeur` (seule la copie du fichier changerait).
  const V = window.KtaVue3DInterne = { aLier: [], suivisEtat: {} };
  V.suivreEtat = function (nom, f) { (V.suivisEtat[nom] = V.suivisEtat[nom] || []).push(f); };
  V.partagerEtat = function (nom, valeur, f) { V[nom] = valeur; V.suivreEtat(nom, f); };
  V.poserEtat = function (nom, valeur) {
    V[nom] = valeur;
    V.suivisEtat[nom].forEach(function (f) { f(valeur); });
    return valeur;
  };

  // Définis dans un fichier chargé après celui-ci : liés à la fin du chargement (V.aLier).
  let MACON_MS, _finirMacon;   // vue3dMacon.js
  V.aLier.push(function () { ({ MACON_MS, _finirMacon } = V); });
  let _apresRendu, _avantRendu, _preparer;   // vue3dAvance.js
  V.aLier.push(function () { ({ _apresRendu, _avantRendu, _preparer } = V); });
  let _noterImage;   // vue3dMesure.js
  V.aLier.push(function () { ({ _noterImage } = V); });
  let GABARIT, _aleaGraine, _altitudeVoisin, _annoncerNiveau, _appelGreffe, _appliquerPortee, _appliquerRendu,
    _bassinsDuNiveau, _bordEau, _casesAnneau, _cielBassin, _cotesBord, _eauCouvre, _eauDecoupe, _eauxSousDebouche,
    _horsEaux, _majEau, _portionsPan,
    _passageOuvert, _planifierEau, _plongerDansEau, _solBassin, _solHorsEaux, _basDalleEntre, _bitsVoisin,
    _bordDebouche, _arriveeHorsTrou, _cacheNiveau, _capArrivee,
    _centreM, _centreScene, _cleNiveau, _majEnrichi,
    _contremarche, _couleursIti, _dansRing, _degager, _dessusIti, _diagPlan, _distanceEnVigueur, _donneesMiniCarte, _enChute,
    _epDalleEntre, _estomper, _facteurGreffe, _gererTuiles, _gererVoisins, _gererVolumes, _grilleVolumes,
    _guidageAttend, _hachage,
    _hauteurDuNiveau, _horsTrace, _itiMiniCarte, _lancerGeste, _libererTuile, _libererVolume, _lireTracker, _lisse,
    _majBandeauNiveau, _majBoutonSuivre, _majConduits, _majDessin, _majDistTot, _majDonnees, _majEntreActif,
    _majEquipe, _majGeste, _majGuidage, _majItiPentes, _majMarqueursIti, _majMiniCarte, _majNiveauEdition,
    _majPassage, _majRonds, _majSurvol, _matsTextures, _miniCarteAttend, _montresAlt, _morceauxIti, _niveauxEdition,
    _pas,
    _passerEnLibre, _permisGreffe, _placerCamera, _plageRoche, _poserTuilesIti, _prendreHauteurDuNiveau, _publierPosition,
    _puitsTraversants, _rattacher, _rayonScene, _redessinerPlaques, _refaireIti, _renduVoulu, _reprendreTuiles,
    _sceneGreffe, _sigVoisins, _structuresEmpruntees, _traceEnCours, _trackerActif, _versionDonnees, _videDebouche,
    _voisinsPreparer,
    _volumesDuNiveau, _volumesIti, _volumesItiAcces, _zoneDePente;
  V.aLier.push(function () { ({ GABARIT, _aleaGraine, _altitudeVoisin, _annoncerNiveau, _appelGreffe,
    _bassinsDuNiveau, _bordEau, _casesAnneau, _cielBassin, _cotesBord, _eauCouvre, _eauDecoupe, _eauxSousDebouche,
    _horsEaux, _majEau, _portionsPan,
    _passageOuvert, _planifierEau, _plongerDansEau, _solBassin, _solHorsEaux, _appliquerPortee, _appliquerRendu,
    _basDalleEntre, _bitsVoisin,
    _arriveeHorsTrou, _bordDebouche, _cacheNiveau, _capArrivee, _centreM,
    _centreScene, _cleNiveau, _majEnrichi, _contremarche, _couleursIti, _dansRing, _degager, _dessusIti,
    _diagPlan, _distanceEnVigueur, _donneesMiniCarte, _enChute, _epDalleEntre, _estomper, _facteurGreffe, _gererTuiles,
    _gererVoisins,
    _gererVolumes, _grilleVolumes, _guidageAttend, _hachage, _hauteurDuNiveau, _horsTrace, _itiMiniCarte, _lancerGeste,
    _libererTuile, _libererVolume, _lireTracker, _lisse, _majBandeauNiveau, _majBoutonSuivre, _majConduits,
    _majDessin, _majDistTot, _majDonnees, _majEntreActif, _majEquipe, _majGeste, _majGuidage, _majItiPentes,
    _majMarqueursIti, _majMiniCarte, _majNiveauEdition, _majPassage, _majRonds, _majSurvol, _matsTextures,
    _miniCarteAttend, _montresAlt, _morceauxIti, _niveauxEdition, _pas, _passerEnLibre, _permisGreffe, _placerCamera,
    _plageRoche, _poserTuilesIti,
    _prendreHauteurDuNiveau, _publierPosition, _puitsTraversants, _rattacher, _rayonScene, _redessinerPlaques,
    _refaireIti, _renduVoulu, _reprendreTuiles, _sceneGreffe, _sigVoisins, _structuresEmpruntees, _traceEnCours,
    _trackerActif, _versionDonnees, _videDebouche, _voisinsPreparer, _volumesDuNiveau, _volumesIti, _volumesItiAcces,
    _zoneDePente } = V); });

  const URL_THREE = "lib/three/three.module.js";
  // Portée (m) : au-delà, brouillard noir complet et tuiles masquées. Réglage ⚙️ de l'appareil (config.js >
  // getVue3DPortee, curseur : reglerPortee) ; ces bornes ne servent que sans config.js.
  const PORTEE = window.V3D_PORTEE || { min: 15, max: 100, defaut: 40 };
  const POINTS = window.V3D_POINTS || { min: 5, max: 100, pas: 5, defaut: 15 };   // panneaux de POI (reglerPoints)
  const TUILE = 16;                 // m : côté d'une tuile de géométrie
  // m : en marchant, tuiles, voisins et volumes ne sont revus qu'à ce pas du centre de la scène (_sceneARefaire).
  // 0,5 m = 3 % de la plus courte portée (15 m) ; une tuile entre en portée là où le brouillard est déjà noir complet :
  // ce retard ne se voit pas. La place arrêtée, la scène est revue aussitôt (aucune tuile manquante au repos).
  const SEUIL_SCENE = 0.5;
  const RAYON_CORPS = 0.4;          // m : demi-largeur du corps, gardée devant et sur les côtés (un mur en ligne
                                    // de 0,4 m est dessiné à 0,2 m de son axe : on reste à 0,2 m de sa face)
  const RAILS = [0, -1, 1];         // couloirs balayés, en part de RAYON_CORPS de part et d'autre de l'axe
  const VITESSE = 2.8;              // m/s au pavé et au clavier (explorer, pas marcher : le tracker n'en dépend pas)
  const FACTEUR_RAPIDE = 2.5;       // pas rapide : Maj maintenue, ou ▲ maintenu plus de APPUI_LONG
  // Lampe frontale : force, halo autour de soi, portée minimale (part de la distance de vue) d'une lampe baissée, et
  // `cent` : ce que vaut 100 % du curseur sur la courbe (vue3dDeplacement.js > _courbeLampe, k = 1,3 ; décision produit).
  const LAMPE = { force: 24, halo: 1.6, porteeMin: 0.06, cent: 1.3 };
  // Réglages ⚙️ de la lampe (config.js > V3D_LAMPE ; ces bornes ne servent que sans config.js) : intensité en % (100 =
  // LAMPE.cent), faisceau en ° de cône total (71° ≈ demi-angle de 0,62 rad), Plein jour à part.
  const REGLAGE_LAMPE = window.V3D_LAMPE ||
    { intensite: { min: 20, max: 230, defaut: 100 }, faisceau: { min: 40, max: 160, defaut: 71 } };
  // Éclairage d'ambiance : nuit (la lampe seule), Plein jour (fond baissé : c'est le soleil qui éclaire). Plein jour
  // commence le brouillard clair à 40 % de la portée à hauteur d'yeux (il pâlit le lointain et cache le bord de la
  // scène construite, fond de la même couleur), la portée restant le seul réglage de « jusqu'où l'on voit ».
  const AMBIANCE = { nuit: 0.04, jour: 0.25, brumeJour: 0.4 };
  // ☀️ Soleil du Plein jour (décision produit) : une lumière directionnelle rasante, sans ombre portée ni occlusion
  // (coût iPhone), qui vient de `azimut`° du nord RÉEL du plan (315 = nord-ouest, la convention des cartes en relief :
  // un relief éclairé du haut à gauche se lit en bosse) et `hauteur`° au-dessus de l'horizon : faces tournées vers
  // lui claires, les autres dans l'ambiance, relief et joints lisibles partout ; l'ombre tombe toujours du même côté
  // (repère d'orientation). Plan sans nord calibré : le haut du plan, comme la boussole. `couleur` = blanc chaud,
  // constante physique (pas une couleur de la charte).
  const SOLEIL = { force: 1.8, azimut: 315, hauteur: 30, couleur: 0xfff4e0 };
  // Pénombre du faisceau (part du cône fondue) aux bornes et au défaut : un faisceau large se fond dans le noir au
  // lieu de dessiner un rond net sur les parois ; 0,55 au défaut (la lampe d'origine).
  const PENOMBRE = { min: 0.4, defaut: 0.55, max: 1 };
  const APPUI_LONG = 600;           // ms
  const INCLINAISON = { defaut: 60, min: 15, max: 85, pas: 5 };   // ° de la vue plongeante (90 = verticale)
  // Recul (m) entre la caméra plongeante et le point visé (2 m devant soi, ou celui où le doigt l'a mené : _panner) :
  // zoom de la vue plongeante, borné, retenu tant que la vue est ouverte ; `pas` = facteur d'un cran (molette, + / −,
  // clavier). 🛡️ Portée non limitée (_limitee), `max` cède à la diagonale du plan (_reculMax) : tout le plan à l'écran.
  const RECUL = { defaut: 18.4, min: 6, max: 150, pas: 1.15 };
  // Rayon vu en plongée : 2,3 m de sol par mètre de recul (au recul par défaut, 42 m ; jamais moins de 1,4 × la portée).
  const SOL_PAR_RECUL = 2.3;
  const ROTATION = 90;              // °/s
  const EPAISSEUR_MUR_LIGNE = 0.4;  // m
  const EPAISSEUR_FRONT = 0.3;      // m
  const LARGEUR_TRACE = 0.25;       // m
  // Itinéraire au sol (décision produit) : le dessin du trajet du jeu (addons/mkmg), à la couleur de l'itinéraire de
  // la carte (--kta-interaction ; le doré reste aux itinéraires publiés par l'équipe). Ruban PLEIN continu de
  // LARGEUR_ITI, liseré sombre (--kta-fond) de ITI.lisere sur chaque bord (le sol peut être clair : grain calcaire,
  // plan au sol, liseré vert d'un tracé dessous), chevrons « ^ » de sens --kta-fond (9,3:1 sur le ruban) tous les
  // ITI.pas m à partir de ITI.pas / 2, pointe vers l'arrivée, branches de ITI.chevron sur ITI.ep, ITI.dy au-dessus du
  // ruban. Posés à des abscisses fixes du trajet (ils ne glissent pas). Non éclairé : lisible hors du faisceau.
  const LARGEUR_ITI = 0.3;          // m
  const ITI = { lisere: 0.04, y: 0.05, pas: 2, chevron: 0.26, ep: 0.06, dy: 0.008 };
  // Surlignage 📏 Distance totale (_majDistTot) : ruban plus large que le tracé (LARGEUR_TRACE), juste au-dessus de
  // son ruban au sol, sous les ronds et l'itinéraire, à la couleur du surlignage de la carte.
  const SURLIGNE = { larg: 0.5, y: 0.035 };
  // Vue plongeante : un panneau de POI à lettres minimales fait toujours ~222 px de large ; dès qu'il couvre plus de
  // `sol` m de sol (un carrefour : il ne désigne plus un point, et l'écran d'un téléphone n'en tient plus qu'une
  // poignée — vers 30 m de profondeur), il se réduit à son icône de `px` px CSS (celle de la carte 2D), sans nom ;
  // le nom revient sous `solNom` m (hystérésis : pas de clignotement au bord). `toucher` : rayon (px) autour d'une
  // icône réduite qui la prend au doigt (_panneauVise). `opacite` : part perdue au bord de la scène (le panneau : 0,6).
  const PANNEAU_REDUIT = { sol: 12, solNom: 9, px: 28, toucher: 22, opacite: 0.3 };
  const BRUIT_CAP = 2;              // ° : en suivi, un écart de cap plus petit (boussole) ne redessine pas
  // Sable calcaire : teinte de base du sol et des marches. Couleur de la scène, pas de la charte de l'UI.
  const COULEUR_CALCAIRE = "#c9b48c";
  // Sol de carrière (carré qui suit et pièces des galeries, 🧱 activé ; _solDame) : calcaire damé, plages de terre
  // (`terrePart` de la surface, plus lisses ; teinte tirée vers `terre` d'au plus `terreForce` au cœur d'une plage),
  // cailloutis (`cailloux` éclats de `caillou` m de rayon par motif, serrés par plages), couleur et normal map
  // dessinées dans un canvas, aucune image téléchargée. Motif de `m` m : plus grand que celui d'une paroi, un sol se
  // voit sur des dizaines de mètres et rien n'y cache la répétition. 🩸 `terreForce` et `nuance` (écart de teinte
  // des taches larges) restent faibles : vues d'en haut (vue d'édition), des plages marquées dessinent la grille
  // du motif. ⚠️ contrat (décision produit) : peu contrasté et jamais plus clair que COULEUR_CALCAIRE — rubans,
  // liserés, zones et plan au sol se lisent dessus.
  const SOL = { m: 4, px: 256, couleur: COULEUR_CALCAIRE, terre: "#bda881", eclat: "#d3c6a8", terrePart: 0.35,
    terreForce: 0.35, nuance: 0.07, cailloux: 1300, caillou: [0.008, 0.035], grain: 0.1, relief: 1.7, graine: 83 };
  // Ordre de rendu du sol (carré qui suit et sol des galeries) : avant tout le reste, pour que le plan au sol
  // (PLAN_SOL.ordre) se pose dessus sans dépendre de la profondeur.
  const ORDRE_SOL = -0.6;
  // Mode galerie : parois des galeries et des tubes en pierre de taille (🧱 textures activées, PIERRE ci-dessous) ou
  // en moellons de calcaire taillés (🧱 coupé : assises horizontales à joints décalés, dessinées dans un canvas comme
  // le grain du sol), liseré au sol de la couleur du tracé, POI proches seulement. Pierre plus claire et plus grise
  // que le sol, joints de mortier : la paroi se détache du sol.
  const MOELLON = { couleur: "#d4c9b2", l: 0.4, h: 0.25, joint: 0.015 };   // teinte de base ; bloc et joint en m
  const MOELLONS_MOTIF = { l: 4, h: 4 };   // blocs par motif (1,6 × 1 m), répété en mètres sur la paroi
  const MOELLON_PX_M = 160;                // px du motif par mètre de paroi
  // Structures texturées (🧱 : dès le cran « Bas » de la qualité graphique, _textureDe) : appareil dessiné dans un
  // canvas (couleur et normal map), motif carré de `m` m sur `px` px (puissance de 2 : mipmaps). Coordonnées de texture en
  // mètres / m, posées face par face (_prisme). ⚠️ `px` borne le temps de dessin à l'ouverture (~4 ms par texture
  // de 256 px au PC, 4 fois plus au téléphone) : 512 px coûtait 0,4 s au téléphone ralenti, d'où les
  // Textures HD (HD ci-dessous) à partir du cran « Moyen », jamais par défaut au doigt.
  // Roche brute (piliers, fronts : la masse calcaire laissée en place, décision produit, jamais appareillée) :
  // motif de 3 m (85 px/m) — sans joints la répétition se voit plus, d'où un motif plus grand que l'appareil et des
  // taches à deux échelles ; strates tous les `strate` m (lit de `lit` m, ondulé de `onde` m), `fissures` fissures.
  // Traces d'outil en PASSES de coups parallèles, comme le carrier les laisse, de grandes plages nues entre elles :
  // `pic` (souchevage) — `passes` passes de `rangs` rangées superposées de `coups` coups courts (`long` m), serrés
  // (`pas` m) et obliques, toutes les rangées d'une passe à la même orientation, l'une des `angles` (rad : une ou
  // deux dominantes pour tout le motif) ; `lance` (défermage) — `passes` passes de `coups` longues stries droites
  // (`long` m), parallèles, à `pente` rad au plus de la verticale, espacées de `pas` m. `ecart` : écart de longueur
  // d'un coup à l'autre dans sa passe ; `rayon` (m), `creux` (hauteur dessinée) et `sombre` d'un coup. ⚠️ contrat
  // (décision produit) : jamais d'angle tiré au hasard dans une passe. 🩸 Stries de lance peu nombreuses et peu
  // creusées : longues et droites, elles se reconnaissent d'un motif à l'autre sur un long front. Longueurs en m.
  // Fissures rares et fines (`fissures` par motif, de force `fissure` : 1 = creux et ombre pleins) : longues et
  // sombres, ce sont elles qui signent le motif quand il se répète. Longue face (BRISE) : le motif y est décalé de
  // pan en pan (_faceBrisee).
  const ROCHE = { m: 3, px: 256, couleur: "#cdc1a3", strate: 0.42, lit: 0.012, onde: 0.15, fissures: 4, fissure: 0.55,
    pic: { passes: 5, angles: [1.0, 2.15], rangs: [2, 4], coups: [9, 17], long: [0.12, 0.2], pas: [0.04, 0.06],
      ecart: 0.15, rayon: 0.015, creux: 0.11, sombre: 0.06 },
    lance: { passes: 2, coups: [3, 6], long: [0.5, 1.1], pas: [0.07, 0.12], pente: 0.07, ecart: 0.2, rayon: 0.015,
      creux: 0.09, sombre: 0.05 },
    grain: 0.07, relief: 4, graine: 53 };
  // Face de roche de plus de `long` motifs (un front, le flanc d'un long pilier) : pans de `pan` motifs de long.
  // `essais` origines tirées par pan, la mieux raccordée en teinte gardée ; `ton` : cases par côté du motif pour
  // comparer les teintes (_tonRoche) ; `haut` : écart de v minimal (motifs) entre deux pans qui se suivent.
  const BRISE = { long: 2, pan: [1, 1.7], essais: 64, ton: 24, haut: 0.2 };
  // Textures HD (qualité graphique « Moyen » et « Élevé », config.js > getVue3DQualite) : chaque texture est
  // dessinée à `px` fois sa taille (512 px pour 256 ; jamais 1024 : seize fois les pixels), le même dessin plus fin
  // (longueurs en pixels et force du relief multipliées d'autant, tirages inchangés : _px, _fin), et un grain de
  // détail est mêlé de près à la couleur (_detailler) : petite texture `grainPx` px répétée tous les `grainM` m,
  // de force `force` (± la moitié), pleine jusqu'à `pres` m de l'œil, éteinte à `loin` m. ⚠️ contrat : HD coupé, les
  // shaders sont ceux de three.js, sans une ligne de plus.
  const HD = { px: 2, grainPx: 64, grainM: 0.25, force: 0.36, pres: 1.2, loin: 4, graine: 97 };
  // Ombre de contact (🧱 activé) : au pied des piliers, des fronts, des murs et des parois des galeries et des tubes,
  // la teinte descend à `force` au contact du sol et revient à 1 en `haut` m — les volumes tiennent au sol au lieu d'y
  // flotter. Au pied seul (décision produit) : une ombre en tête dessinait un collier sombre sous le dessus des
  // piliers en vue d'édition, où le plafond est caché. ⚠️ contrat (décision batterie) : posée PAR SOMMET, dans la
  // couleur du maillage (_faceOmbree) ; ni ombre calculée, ni passe de rendu, ni lumière en plus, aucun coût par
  // image hors des sommets de la bande (une bande de plus par face verticale). Multipliée par la texture et par la
  // teinte de la 2e masse ; les coordonnées de texture restent en mètres.
  const OMBRE_CONTACT = { haut: 0.28, force: 0.5 };
  // Pierre de taille de carrière (parois des galeries et des tubes, murs tracés en ligne, 🧱 activé ; jamais les
  // piliers ni les fronts) : motif de 2 m (128 px/m), assises de hauteur tirée, blocs de longueur tirée, joints
  // irréguliers (largeur, pente, lit ondulé), arêtes émoussées. Longueurs en m.
  const PIERRE = { m: 2, px: 256, couleur: "#d5c9ad", mortier: "#8f8571", assise: [0.28, 0.46], bloc: [0.5, 1.1],
    joint: [0.008, 0.02], onde: 0.008, pente: 0.05, biseau: 0.03, relief: 2.2, graine: 29 };
  // Pierre dressée des claveaux d'un arc (🧱 activé ; _pierresDressees) : planche de `cases` × `cases` pierres
  // entières, une case par face de claveau (tirée par face, parfois retournée : deux claveaux voisins ne sortent pas
  // du même moule). Une case vaut `pierre` m de pierre : grain fin, nuance légère, arêtes émoussées sur `biseau` m,
  // et un layage discret, irrégulier comme un travail à la main (`layage`) : coups parallèles à `angle` rad, à
  // ± `ecart` près d'une pierre à l'autre, espacés de `pas` m en moyenne (de 0,55 à 1,65 fois, tiré à chaque
  // coup), de profondeur tirée, `manque` des coups absents, effacés par plages (zones lisses) ; creux de `creux`
  // (hauteur dessinée) et assombri de `sombre` au plus. 🩸 Jamais une onde régulière ni un creux marqué : de très
  // près, surtout en Textures HD, elle raye la pierre comme une tôle. Même teinte de base que la pierre des
  // parois. `m` : mètres couverts par la planche, pour le grain des Textures HD.
  const CLAVEAU = { px: 256, cases: 4, pierre: 0.32, m: 1.28, couleur: PIERRE.couleur, biseau: 0.014,
    layage: { angle: 0.8, ecart: 0.2, pas: [0.016, 0.028], manque: 0.25, creux: 0.05, sombre: 0.045 },
    relief: 2.2, graine: 37 };
  // Moellons du tympan d'un arc (🧱 activé ; _moellonsBruts) : maçonnerie de blocage, plus rustique que la pierre de
  // taille des parois, de la même teinte. Motif de `m` m ; assises approximatives de hauteur `assise`, moellons de
  // longueur `bloc`, chacun décalé d'au plus `ecart` de sa taille (formes et lits irréguliers), contours tordus de
  // ± `tors` m ; joints larges (`joint` : demi-largeur) et creux, faces bombées sur `biseau` m et gauchies. Longueurs
  // en m. ⚠️ contrat : coordonnées de texture en motifs (mètres / `m`), posées par _tympanArc.
  const BLOCAGE = { m: 2, px: 256, couleur: PIERRE.couleur, mortier: "#a69a83", assise: [0.1, 0.2],
    bloc: [0.14, 0.5], ecart: 0.3, joint: [0.006, 0.013], biseau: 0.03, tors: 0.016, relief: 2.6, graine: 71 };
  // Parpaing (murs en surface, type `mur`) : motif de 1 m (256 px/m, un joint de 1 cm fait 2,6 px ; un appareil
  // régulier se répète de toute façon), blocs de 50 × 20 cm à joints droits, gris béton, pores.
  const PARPAING = { m: 1, px: 256, couleur: "#a3a29c", mortier: "#b5b1a6", l: 0.5, h: 0.2, joint: 0.01,
    biseau: 0.006, relief: 2.4, graine: 41 };
  // Remblais (zones `remblais`, 🧱 activé) : terre et sable calcaire tassés, cailloux et blocs de calcaire anguleux à
  // moitié enfouis, sans joints ni appareil (_pierraille). Motif de 2 m (128 px/m), coordonnées de texture en mètres
  // comme la roche : un caillou garde sa taille sur une zone de 1 m comme de 50 m. `tailles` : [rayon min, rayon
  // max (m), nombre par motif, saillie (part de la hauteur d'un bloc)], du gravier aux blocs ; `couvre` : part des
  // cailloux de la classe qui gardent leur nombre (le reste est tiré, la densité varie d'un motif à l'autre).
  const REMBLAIS = { m: 2, px: 256, terre: "#b09e7e", pierre: "#d6cdb7", tailles: [[0.008, 0.02, 520, 0.35],
    [0.025, 0.06, 90, 0.5], [0.07, 0.13, 14, 0.6], [0.16, 0.24, 3, 0.7]], facettes: [5, 8], allonge: 0.5,
    sable: 900, fissures: 0, relief: 3.2, graine: 61 };
  // Effondrement (fontis : éboulis du ciel tombé, 🧱 activé), volume comme le remblais (HAUTEUR_REMBLAIS) :
  // gros blocs cassés empilés en désordre, arêtes vives, fissures, débris, peu de terre. Motif de 4 m (64 px/m) :
  // les gros blocs se répéteraient à l'œil sur un motif plus petit ; relief plus fort, la lampe accroche les arêtes.
  const EBOULIS = { m: 4, px: 256, terre: "#857864", pierre: "#cbc2ab", tailles: [[0.02, 0.05, 460, 0.4],
    [0.07, 0.16, 125, 0.7], [0.2, 0.36, 39, 0.9], [0.42, 0.62, 12, 1]], facettes: [4, 7], allonge: 0.7,
    sable: 250, fissures: 3, relief: 5, graine: 67 };
  // Mur tracé en ligne (`mur-ligne`, 🧱 activé) : bâti dans la pierre de taille des parois, sa carte et son relief
  // (PIERRE, _matMurPierre) — même teinte, aucune nuance par structure. `m` : coordonnées de texture en mètres (la
  // carte des parois porte l'échelle dans son `repeat`). Une paroi de galerie part d'un lit au sol et est coupée
  // où tombe le ciel ; le mur, lui, finit sur une assise entière : son appareil est calé sur sa tête, `tete` m sous
  // un lit (au-delà de la demi-largeur d'un joint et de l'onde du lit), l'assise entamée est au pied, dans l'ombre
  // de contact.
  const MUR_PIERRE = { m: 1, tete: 0.02 };
  // m : POI plus loin de l'axe d'un tracé = masqué en mode galerie (salles comprises). ⚠️ contrat : le rayon du
  // recalage du tracker (KtaGalerie.versGalerie), une seule valeur.
  const POI_GALERIE = window.KtaGalerie.PROCHE_M;
  const PASSAGE = 2;                // m : distance d'un passage (POI jonction) qui montre 🪜
  // Volumes des passages (_construireVolume) : `long` m sous le sol ou au-dessus du plafond (le reste se perd dans le
  // noir), échelons tous les 0,3 m. Dimensions (cage d'escalier, puits, aération, largeur de la galerie inclinée,
  // cadre doré) : KtaGalerie.PASSAGE, d'où le tube s'ouvre sur la même emprise (galerieEmprise.js). Escalier :
  // COLIMACON.
  // `sortie` (décision produit) : les montants d'une échelle dépassent d'autant le sol où elle arrive, juste plus haut
  // que la margelle d'un puits.
  const VOLUME = Object.assign({ long: 6, echelon: 0.3, sortie: 0.45 }, window.KtaGalerie.PASSAGE);
  // Accès de surface sans passage (_volumeAcces) : formes et dimensions dans KtaGalerie (ACCES, ACCES_DIM), d'où
  // leurs obstacles (cône, porte fermée) sont la règle du pas. Ici, ce que seule la 3D dessine (m) :
  // dalle sombre d'un accès fermé (esf, pef) à `fermeY` au-dessus du plafond, de `fermeEp` ; puits comblé (pc, psf) :
  // remblais à `comble` au-dessus du plafond ; puits bouché (pb) : dalle maçonnée de `boucheEp`, débordant de
  // `boucheDeborde` autour de la bouche, au ras du plafond.
  const DIM_ACCES = Object.assign({ fermeY: 2.5, fermeEp: 0.15, comble: 0.5, boucheEp: 0.06, boucheDeborde: 0.1 },
    window.KtaGalerie.ACCES_DIM);
  // Chatière (chatiere, décision produit) : roche brute en travers de la galerie sur `long` m, percée au ras du sol
  // d'un passage BAS de `trou` m de haut sur `large` m de large (centré ; au plus la galerie moins `jeu` m), roche
  // au-dessus jusqu'au plafond et sur les côtés ; elle n'arrête rien, la caméra s'y abaisse à `oeil` m (on rampe), en
  // descendant sur `approche` m avant l'entrée (et remontant d'autant après la sortie). La roche déborde de
  // `deborde` m dans les parois (aucun jour au bord). Longueur : 1,8 m par défaut, une chatière courte (un corps
  // allongé, à peine plus), assez pour qu'on la sente passer à hauteur d'yeux ; point précis en points (poiPrecis.js :
  // du début à la fin) : une roche par segment qui suit les coudes (_segmentsChatiere) ; deux points : leur distance,
  // `court` m au moins, et leur axe. Sur une masse au sol, le trou suit le sol local par coupes de `pas` m au plus
  // (_coupesChatiere) ; la roche va toujours jusqu'au plafond du niveau.
  const CHATIERE = { long: 1.8, court: 0.4, trou: 0.6, large: 0.9, jeu: 0.2, oeil: 0.35, approche: 1, deborde: 0.3,
    pas: 0.25 };
  // Plaque indicatrice (plaque) : inscription gravée en creux dans un bloc de pierre de taille (décision produit :
  // le style des inscriptions de carrière, capitales Didone noires), de `l` × `h` m au moins, élargie au nom jusqu'à
  // `lMax` m puis sur deux lignes (_mesurePlaque), `ep` d'épaisseur, centrée à `y` m (et au moins `plafond` m sous le
  // plafond), à `recul` m de la paroi ; dessinée au canvas à `pxm` px par mètre, police de `police` × `h`
  // (resserrée jusqu'à `serre` avant de passer sur deux lignes), 2ᵉ ligne (_secondePlaque) à `corps2` du corps et
  // `secondeMax` caractères au plus, jamais sous `min2` px (la plaque grandit en hauteur) ; usure en `variantes` tirées du point (_variantePlaque). Une texture par contenu,
  // au plus `max` vivantes : au-delà, la plaque unie (`pierre`, liseré `joint`). Couleurs de la scène, pas de la
  // charte de l'UI. Le nom reste avec 🧱 coupé (décision produit : un repère).
  const PLAQUE = { l: 0.6, lMax: 1, h: 0.3, police: 0.36, serre: 0.8, ep: 0.015, y: 1.45, plafond: 0.3, recul: 0.01,
    pxm: 400, max: 32, pierre: "#c4b08c", joint: "#5e5140", bord: 0.03, corps2: 0.55, min2: 14, secondeMax: 40,
    variantes: 4 };
  // Police des plaques (lib/bodoni-moda, SIL OFL) : chargée à l'ouverture de la 3D (_chargerPolicePlaques), jamais
  // au démarrage ; tant qu'elle manque, le serif du système, puis les plaques sont redessinées (_redessinerPlaques).
  const URL_POLICES_PLAQUE = { 600: "lib/bodoni-moda/bodoni-moda-latin-600-normal.woff2",
    700: "lib/bodoni-moda/bodoni-moda-latin-700-normal.woff2" };
  // Épure (epure) : trait gravé clair sur la paroi, `larg` m de trait, à `recul` m d'elle, centré à `y` m ; dessin
  // de `l` m (ligne, deux talons, une croix, une flèche). Géométrie seule : rien à couper avec 🧱. Couleur de la
  // scène (trait clair sur la pierre).
  const EPURE = { l: 1.2, y: 1.5, larg: 0.022, recul: 0.012, talon: 0.12, croix: 0.09, fleche: 0.1,
    couleur: "#d8cfb8" };
  // Portail (portail, liaison inter-plan) : cadre de porte de `l` × `h` m (au moins `plafond` m sous le plafond),
  // montants et linteau de `bord` m, `ep` m devant la paroi ; lumineux à --kta-interaction (jetons sombres) si le
  // point a une liaison, éteint (COULEUR_PORTAIL_ETEINT) sinon.
  const PORTAIL = { l: 1, h: 2, plafond: 0.1, bord: 0.09, ep: 0.08, recul: 0.005 };
  // Geste d'un passage : fondu noir de `fondu` ms de part et d'autre de la bascule ; descente / montée de `ms` en tout
  // (la moitié dans chaque niveau), la caméra passant `auDela` m sous le sol ou au-dessus du plafond ; bandeau
  // « Niveau n » `bandeau` ms.
  const GESTE = { ms: 1000, fondu: 250, auDela: 0.8, bandeau: 2000 };
  // Galerie inclinée d'un tracé jonction (_pentesDuNiveau, KtaGalerie.pente) : la scène passe au niveau d'en face à
  // mi-longueur, `hyst` m au-delà (au plus le quart du tracé : pas d'aller-retour en restant sur place) ; on n'en sort
  // par le côté que là où son sol est à moins de `sortie` m de celui du niveau ; en suivi, une bascule du tracker à
  // moins de `suivi` m de la galerie se fait sans fondu ; talus (sous la rampe qui monte) en retrait de `talus` m des
  // bords (jamais confondu avec la paroi du modèle galerie).
  const PENTE = { hyst: 0.3, sortie: 0.3, suivi: 1, talus: 0.03 };
  // Rafale de `kta:donneesPlanChange` (annulations répétées, import, « Tout afficher ») : données relues une fois,
  // `calme` ms après le dernier signal, au plus tard `max` ms après le premier (une rafale continue ne retarde pas
  // la scène sans fin). _majDonnees.
  const RAFALE = { calme: 120, max: 600 };

  let THREE = null;
  let _import = null;
  let _e = null;                    // état de la vue ouverte (null = fermée)
  // Police des plaques : etat "absente" | "charge" | "prete" | "echec" | "indisponible" (pas de FontFace).
  const _police = { etat: "absente", promesse: null };
  let _appareils = {};               // canvas des textures déjà dessinés (_texturesPeintes : structures, parois, sol)
  const _appareilsMs = {};          // ms du premier dessin de chacun (checkup)
  let _tonMotif = null;             // teinte du motif de la roche par case (_tonRoche), une fois par page
  const _pansMemo = new Map();      // découpage en pans d'une longue face de roche (_faceBrisee), une fois par page
  let _dernierGl = null;            // contexte de la dernière vue fermée (checkup : libéré ou non)
  let _derniereFermeture = null;    // "utilisateur" | "contexte" (checkup)
  let _derniereMontre = null;
  let _gesteAnime = true;           // false : passage sans fondu ni descente (checkup des parties anciennes)

  // Textes lus au rendu (langue courante) ; sans I18n, la clé.
  function _t(cle, p) { return window.I18n && typeof window.I18n.t === "function" ? window.I18n.t(cle, p) : cle; }

  function _fmtNiveau(n) {
    return typeof window.ktaFormatNiveau === "function" ? window.ktaFormatNiveau(n) : String(n);
  }

  // Toast de la vue ; `type` « warn » par défaut (un avertissement : perte du contexte WebGL).
  function _toast(texte, type) {
    if (window.OOMGuard && typeof window.OOMGuard.showToast === "function") {
      window.OOMGuard.showToast(texte, type || "warn");
    }
  }

  function _alerte(cle) {
    if (typeof window.ktaAlerte === "function") window.ktaAlerte(_t(cle), { type: "erreur" });
  }

  function _echelle() {
    const sc = Number(window.APP_CONFIG && window.APP_CONFIG.scale);
    return Number.isFinite(sc) && sc > 0 ? sc : 0;
  }

  function _chargerThree() {
    if (THREE) return Promise.resolve(THREE);
    if (!_import) {
      _import = import(new URL(URL_THREE, document.baseURI).href)
        .then(function (m) { V.poserEtat("THREE", m); return m; })
        .catch(function (err) { _import = null; throw err; });
    }
    return _import;
  }

  // 🔒 Police servie par le site (CSP font-src 'self'), par FontFace : aucune feuille, aucun script en ligne.
  // Jamais attendue par l'ouverture : les plaques se dessinent au serif du système et se redessinent à l'arrivée.
  // Un échec (hors ligne sans précache) se retente à l'ouverture suivante.
  function _chargerPolicePlaques() {
    if (_police.promesse) return _police.promesse;
    if (typeof FontFace !== "function" || !document.fonts) {
      _police.etat = "indisponible";
      return Promise.resolve(false);
    }
    _police.etat = "charge";
    const faces = [600, 700].map(function (g) {
      const url = new URL(URL_POLICES_PLAQUE[g], document.baseURI).href;
      return new FontFace("Bodoni Moda", "url(" + url + ") format('woff2')", { weight: String(g), style: "normal" });
    });
    _police.promesse = Promise.all(faces.map(function (f) { return f.load(); })).then(function (ok) {
      ok.forEach(function (f) { document.fonts.add(f); });
      _police.etat = "prete";
      _redessinerPlaques();
      return true;
    }).catch(function (err) {
      console.warn("[Vue3D] police des plaques indisponible, serif du système :", err && err.message);
      _police.etat = "echec";
      _police.promesse = null;
      return false;
    });
    return _police.promesse;
  }

  function _chargerCss() {
    if (document.getElementById("kta-vue3d-css")) return Promise.resolve(true);
    return new Promise(function (resolve) {
      const l = document.createElement("link");
      l.id = "kta-vue3d-css";
      l.rel = "stylesheet";
      l.href = "css/vue3d.css";
      l.addEventListener("load", function () { resolve(true); });
      l.addEventListener("error", function () { resolve(false); });
      document.head.appendChild(l);
    });
  }

  // ── Données du plan (session + calques embarqués) et filtres de la carte ─────────────────────────────

  function _tab(f) { try { return (typeof f === "function" ? f() : []) || []; } catch (err) { return []; } }

  function _niveauCourant() {
    const c = window.APP_CONFIG || {};
    if (c.multiLevel !== true) return null;
    const suivi = typeof window.getTrackingActif === "function" && window.getTrackingActif();
    const lvlTracker = typeof window.getTrackerLevel === "function";
    if (_e && _e.mode === "suivi" && suivi && lvlTracker) return window.getTrackerLevel();
    const actif = Number.isInteger(c.activeLevel) ? c.activeLevel : 0;
    // Niveau pris par un passage (🪜) : gardé tant que le niveau actif de la carte ne change pas.
    if (_e && Number.isInteger(_e.niveauLibre)) {
      if (_e.actifVu === actif) return _e.niveauLibre;
      _e.niveauLibre = null;
    }
    return actif;
  }

  function _surNiveau(o, niveau) {
    return niveau === null || (Number.isInteger(o.level) ? o.level : 0) === niveau;
  }

  // Zone : sur CHACUN de ses niveaux (`niveaux`, règle commune poiJonction.js > ktaNiveauxObjet) ; même contour,
  // dessinée et bloquante sur chacun (galerieEmprise.js > _zoneSurNiveau pour la règle du pas).
  function _zoneSurNiveau(z, niveau) {
    if (niveau === null || typeof window.ktaNiveauxObjet !== "function") return _surNiveau(z, niveau);
    return window.ktaNiveauxObjet(z).indexOf(niveau) >= 0;
  }

  function _premierTag(p) { return (Array.isArray(p.tags) && p.tags[0]) || "default"; }

  // ⚠️ Les mêmes règles que la carte, lues à leur source : filtres ≡ (Set = types montrés, null = tout ;
  // filterPanel.js), calque coché (dataLayerGroups ; la session vit dans « editor »), niveau visible
  // (road.js > passeFiltreNiveau, POI jonction compris). Un objet sans calque connu reste montré.
  function _montre(o, cle, set, session) {
    const f = window._ktaRuntimeFilters || {}, g = window.dataLayerGroups || {}, map = window.map;
    if (f[set] instanceof Set && !f[set].has(cle)) return false;
    const calque = session ? "editor" : o.layerId;
    if (calque && g[calque] && map && typeof map.hasLayer === "function" && !map.hasLayer(g[calque])) return false;
    return typeof window.passeFiltreNiveau !== "function" || window.passeFiltreNiveau(o);
  }

  // État des filtres de la carte que la scène lit (_montre) : types et tags, calques cochés, niveaux visibles. Clé de
  // _sigVoisins et garde du clic de filtre : FilterPanel notifie aussi sans rien changer (appliquerFiltreNiveau, 200 ms
  // après la case), la scène n'est pas refaite pour autant (_imageCorps).
  function _sigFiltres() {
    const f = window._ktaRuntimeFilters || {}, g = window.dataLayerGroups || {}, map = window.map;
    const cmp = function (a, b) { return String(a).localeCompare(String(b)); };
    let s = "";
    Object.keys(f).sort(cmp).forEach(function (k) {
      const v = f[k];
      s += k + ":" + (v instanceof Set ? Array.from(v).sort(cmp).join(",") : String(v)) + ";";
    });
    Object.keys(g).sort(cmp).forEach(function (k) {
      s += k + (map && typeof map.hasLayer === "function" && map.hasLayer(g[k]) ? "1" : "0");
    });
    return s + "|" + JSON.stringify((window.APP_CONFIG || {}).visibleLevels || []);
  }

  function _filtrer(session, embarques, set, cle) {
    const out = [];
    session.forEach(function (o) { if (o && _montre(o, cle(o), set, true)) out.push(o); });
    embarques.forEach(function (o) { if (o && _montre(o, cle(o), set, false)) out.push(o); });
    return out;
  }

  // Structures et zones montrées par les filtres (tous niveaux), relues seulement quand _sigVoisins change (données :
  // empreinte de _majDonnees, filtres ≡, calques, niveaux visibles, rendu) : un changement de niveau ne refiltre pas
  // tout le plan. ⚠️ contrat : listes partagées, jamais modifiées (_collecter en filtre des copies).
  function _structuresZonesMontrees() {
    const e = _e, type = function (o) { return o.type; };
    const cle = e ? _sigVoisins() : null;
    if (e && !e.sansCache && e.montresMemo && e.montresMemo.cle === cle) return e.montresMemo;
    const m = { cle: cle,
      structures: _filtrer(_tab(window.getStructures), _tab(window.getAllEmbeddedStructures), "structTypes", type),
      zones: _filtrer(_tab(window.getZones), _tab(window.getAllEmbeddedZones), "zoneTypes", type) };
    if (e) e.montresMemo = m;
    return m;
  }

  // POI montrés par les filtres de la carte (session et calques), tous niveaux, sans ceux que la greffe masque
  // (_poiMasques : premier tag ; un POI jonction reste, ses passages 🪜 et raccords en dépendent).
  function _pointsMontres() {
    const l = _filtrer(_tab(window.getEditorPoints), _tab(window.getAllEmbeddedPoints), "tags", _premierTag);
    const sauf = _poiMasques(), J = window.KtaPoiJonction;
    if (!sauf) return l;
    return l.filter(function (p) { return sauf.indexOf(_premierTag(p)) < 0 || (!!J && J.estJonction(p)); });
  }

  // Tags de POI masqués par la greffe (ctx.regler({ masquerPoi }), liste triée) : ni dessinés par la vue, ni dans sa
  // règle du pas (KtaGalerie.zonesBloquent, dansZone, dedans : `sauf`) ; null sans greffe ou sans masque.
  function _poiMasques() {
    const gr = _e && _e.greffe;
    return (gr && gr.reglage.masquerPoi) || null;
  }

  // POI de `montres` posés au niveau : un POI jonction se montre sur chacun de ses niveaux, à son raccord validé de ce
  // niveau s'il en a un (copie qui garde l'original dans _v3dJonction).
  function _pointsDuNiveau(montres, niveau) {
    const J = window.KtaPoiJonction, points = [];
    montres.forEach(function (p) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
      if (_surNiveau(p, niveau)) { points.push(p); return; }
      if (niveau === null || !J || !J.estJonction(p) || J.niveaux(p).indexOf(niveau) < 0) return;
      const a = J.accroches(p).filter(function (q) { return q.level === niveau; })[0];
      points.push(Object.assign({}, p, { x: a ? a.x : p.x, y: a ? a.y : p.y, level: niveau, _v3dJonction: p }));
    });
    return points;
  }

  // Objets DESSINÉS du niveau (filtres de la carte appliqués ; l'itinéraire n'en suit aucun, comme en 2D) ; les
  // tracés jonction tous (galeries inclinées : _pentesDuNiveau, la règle du pas les suit même masqués).
  function _collecter(niveau) {
    const ok = function (o) { return o && Array.isArray(o.points) && _surNiveau(o, niveau); };
    const type = function (o) { return o.type; };
    const sessionRoads = _tab(window.getRoads).filter(function (r) { return r && !r._preview; });
    const embRoads = _tab(window.getAllEmbeddedRoads);
    const roads = _itiDuNiveau(sessionRoads, niveau)
      .concat(!_permisGreffe("traces") ? [] : _filtrer(sessionRoads.filter(function (r) {
        return r.type !== "itinerary";
      }), embRoads, "roadTypes", type));
    const points = _pointsDuNiveau(_pointsMontres(), niveau), sz = _structuresZonesMontrees();
    // Objet en cours de dessin depuis la vue : montré par l'aperçu seulement, jusqu'à sa fin (_horsTrace).
    return {
      structures: sz.structures.filter(ok).filter(_horsTrace),
      zones: sz.zones.filter(function (z) {
        return z && Array.isArray(z.points) && _zoneSurNiveau(z, niveau);
      }).filter(_horsTrace),
      roads: roads.filter(ok).filter(_horsTrace),
      jonctions: sessionRoads.concat(embRoads).filter(function (r) {
        return r && r.type === "jonction" && Array.isArray(r.points);
      }),
      points: points
    };
  }

  // Morceaux de l'itinéraire au niveau affiché (_collecter ; _refaireIti quand il change seul), [] si une greffe le
  // coupe. `sessionRoads` : tracés de la session sans les aperçus.
  // 🩸 L'itinéraire est UN tracé dont chaque point porte son niveau (pathfinder.js) : il est découpé en morceaux
  // du niveau affiché, sinon un itinéraire au −1 (tracé sans `level` = 0) disparaissait tout entier.
  // Chaque morceau garde l'abscisse (px, depuis le début du trajet, tronçons des autres niveaux compris) de ses
  // points : chevrons de sens réguliers d'un morceau et d'une tuile à l'autre.
  // L'autre trajet comparé (itiAlternative.js > trace) : ses écarts seulement (`morceaux`, là où il quitte le trajet
  // suivi), même découpe, marqués `alternative` : pointillé sans chevrons (_rubanIti), hors de la mini-carte.
  function _itiDuNiveau(sessionRoads, niveau) {
    const itiDuNiveau = [];
    if (!_permisGreffe("itineraire")) return itiDuNiveau;
    const IA = window.ItiAlternative, alt = IA && typeof IA.trace === "function" ? IA.trace() : null;
    const roads = alt ? sessionRoads.concat((alt.morceaux || []).map(function (m) {
      return { type: "itinerary", alternative: true, points: m };
    })) : sessionRoads;
    roads.forEach(function (r) {
      if (r.type !== "itinerary" || !Array.isArray(r.points)) return;
      const defaut = Number.isInteger(r.level) ? r.level : 0;
      let cur = [], abs = [], s = 0, prec = null;
      const fin = function (lvl) {
        if (cur.length > 1) itiDuNiveau.push(Object.assign({}, r, { points: cur, level: lvl, abscisses: abs }));
        cur = []; abs = [];
      };
      r.points.forEach(function (q) {
        if (q && prec && Number.isFinite(q.x) && Number.isFinite(prec.x)) s += Math.hypot(q.x - prec.x, q.y - prec.y);
        if (q) prec = q;
        // Milieu d'un tracé jonction (niveau null sans moyen, pathfinder.js) : d'aucun niveau ; la galerie inclinée
        // porte ce tronçon (_majItiPentes).
        const transit = !!q && q.level === null && !q.via;
        const n = q && Number.isInteger(q.level) ? q.level : transit ? null : defaut;
        if (niveau === null || n === niveau) { cur.push(q); abs.push(s); return; }
        fin(niveau);
      });
      fin(niveau === null ? defaut : niveau);
    });
    return itiDuNiveau;
  }

  // Type de tracé montré par les filtres de la carte : liseré du mode galerie (le tube, lui, reste : collision).
  // Empreinte de ce que la scène lit des données : session et calques (filtres ignorés : ils ont leur signal,
  // FilterPanel.onChange), chaque sommet, chaque champ simple d'un objet (type, niveau, nom, tags, updatedAt…),
  // niveaux et raccords des POI jonction, légende personnalisée de la session (couleurs, types `cust-…`). Relue sur
  // signal seulement (_majDonnees), jamais à l'image ; coût au checkup (etat().donnees.msEmpreinte).
  // ⚠️ contrat : ni l'itinéraire (`type: "itinerary"`) ni les aperçus (`_preview`) n'y entrent : rien de la scène
  // n'en dépend hors de ce que _refaireIti refait (ruban, étapes ; chevrons par le guidage). Un itinéraire changé
  // passe par `kta:itineraireChange`, sans reconstruction (un recalcul en libre figeait l'image sur un plan dense).
  // 🩸 Pas la signature de KtaGalerie : bon marché à dessein (premier et dernier sommets), elle ne voit ni un sommet
  // du milieu déplacé, ni un renommage, ni une couleur. Champs « _… » sautés : état d'exécution (marqueur Leaflet,
  // copie de prévisualisation), pas de la donnée, et parfois des cycles.
  function _empreinteDonnees() {
    let h = 2166136261;
    const mel = function (v) { h = Math.imul(h ^ v, 16777619); };
    const num = function (v) { mel(Number.isFinite(v) ? Math.round(v * 1000) : -7); };
    const txt = function (s) { mel(s.length); for (let i = 0; i < s.length; i++) mel(s.codePointAt(i)); };
    const val = function (v, prof) {
      const t = typeof v;
      if (v === null || v === undefined) mel(-1);
      else if (t === "number") num(v);
      else if (t === "string") txt(v);
      else if (t === "boolean") mel(v ? -2 : -3);
      else if (prof > 0 && Array.isArray(v)) { mel(v.length); for (let i = 0; i < v.length; i++) val(v[i], prof - 1); }
      else if (prof > 0 && t === "object" && Object.getPrototypeOf(v) === Object.prototype) objet(v, prof - 1);
    };
    const objet = function (o, prof) {
      for (const k in o) {
        if (k.codePointAt(0) === 95 || !Object.prototype.hasOwnProperty.call(o, k)) continue;
        txt(k);
        const v = o[k];
        if (k !== "points" || !Array.isArray(v)) { val(v, prof); continue; }
        mel(v.length);
        for (let i = 0; i < v.length; i++) {
          const q = v[i];
          if (q) { num(q.x); num(q.y); if (q.level !== undefined) num(q.level); }
        }
      }
    };
    const liste = function (l) {
      mel(-9);
      let n = 0;
      for (let i = 0; i < l.length; i++) {
        const o = l[i];
        if (!o) { mel(-4); continue; }
        if (o._preview || o.type === "itinerary") continue;
        objet(o, 2);
        n++;
      }
      mel(n);
    };
    [window.getRoads, window.getAllEmbeddedRoads, window.getZones, window.getAllEmbeddedZones, window.getStructures,
      window.getAllEmbeddedStructures, window.getEditorPoints, window.getAllEmbeddedPoints].forEach(function (f) {
      liste(_tab(f));
    });
    const L = window.LegendCustomization;
    if (L && typeof L.getSessionState === "function") {
      try { txt(JSON.stringify(L.getSessionState()) || ""); } catch (err) { mel(-5); }
    }
    return h;
  }

  function _typeTraceMontre(type) {
    const f = window._ktaRuntimeFilters || {};
    return type === "itinerary" || !(f.roadTypes instanceof Set) || f.roadTypes.has(type);
  }

  // Passages 🪜 du niveau vers un autre : POI jonction (niveaux liés, raccords validés). Un tracé `jonction` n'en est
  // pas un : c'est une galerie inclinée qu'on parcourt (_pentesDuNiveau).
  // → [{ x, y (px), poi, cibles: [{ niveau, x, y (NaN = même position) }] }].
  function _passages(niveau) {
    const out = [], J = window.KtaPoiJonction;
    if (niveau === null) return out;
    if (J && typeof J.pointsJonction === "function") {
      J.pointsJonction().forEach(function (p) {
        if (!J.moyen(_premierTag(p))) return;   // puits d'aération (pa) : ni 🪜 ni passage
        const nv = J.niveaux(p), acc = J.accroches(p);
        if (nv.indexOf(niveau) < 0) return;
        const raccord = function (n) { return acc.filter(function (a) { return a.level === n; })[0] || null; };
        // 🪜 là où est le volume (KtaGalerie.placePassage) : un POI posé à côté de l'axe est atteint depuis le tube.
        // Escalier en niche : au palier du colimaçon, sur la paroi (le centre de la cage est hors de portée de qui
        // passe dans une galerie large).
        const pl = window.KtaGalerie.placePassage(p, niveau, _e.rendu);
        const pied = pl && pl.niche ? window.KtaGalerie.PASSAGE.escalier[0] / 2 * _e.sc : 0;
        const ici = pl ? { x: pl.x - Math.cos(pl.ang) * pied, y: pl.y - Math.sin(pl.ang) * pied } : p;
        // POI qui raccorde un sol abaissé qui débouche (masseSol.js > deboucheDuPoi) : en bas, le passage est au POI
        // (le fond du trou) et monte au bord du trou, côté sol du niveau de la zone ; en haut, il est à ce bord et
        // descend au POI.
        const db = typeof J.debouche === "function" ? J.debouche(p) : null;
        const bord = db ? _bordDebouche(db.zone, db.d, p.x / _e.sc, p.y / _e.sc, Infinity) : null;
        const cibles = nv.filter(function (n) { return n !== niveau; }).map(function (n) {
          if (db && bord && n === db.d.niveau && niveau === db.d.dessous) return { niveau: n, x: bord.x, y: bord.y };
          if (db && n === db.d.dessous && niveau === db.d.niveau) return { niveau: n, x: p.x, y: p.y };
          const a = raccord(n);
          return { niveau: n, x: a ? a.x : Number.NaN, y: a ? a.y : Number.NaN };
        });
        if (db && bord && niveau === db.d.niveau) out.push({ x: bord.x, y: bord.y, poi: p, cibles: cibles });
        else out.push({ x: ici.x, y: ici.y, poi: p, cibles: cibles });
      });
    }
    return out;
  }

  // ── Galeries inclinées des tracés jonction (KtaGalerie.pente : dénivelé, hauteurs, part ouverte) ──────────
  // ⚠️ contrat (décision produit) : un tracé `jonction` qui part du niveau affiché ou y arrive se MARCHE. Le sol suit
  // la pente d'un bout à l'autre du tracé (caméra, avatar, ruban de l'itinéraire, chevrons) ; au milieu de sa longueur
  // (plus PENTE.hyst), la scène passe au niveau d'en face SANS fondu (_suivrePente) : les deux scènes dessinent la
  // même galerie à la même place autour de la caméra, décalée du dénivelé, rien ne saute. Dans la galerie, la règle du
  // pas est sa largeur (ni structures ni parois du niveau : on n'est plus à son sol) ; on n'en sort par le côté que
  // près du bout du niveau (_pas). Masquer le type « jonction » ne retire que le dessin. En suivi, le tracker change
  // de niveau au bout du tracé (tracking.js > _basculerNiveauSiTraversee) : la scène suit sans fondu là aussi.
  // → [{ ...KtaGalerie.pente, r, ptsM ([[x, z] m]), x0, z0, x1, z1 (m, boîte élargie de la demi-largeur) }].
  function _pentesDuNiveau(niveau, jonctions) {
    const e = _e, G = window.KtaGalerie, out = [];
    if (niveau === null || !G || typeof G.pente !== "function") return out;
    jonctions.forEach(function (r) {
      const p = G.pente(r, niveau);
      if (!p) return;
      p.r = r;
      p.ptsM = p.pts.map(function (q) { return [q[0] / e.sc, q[1] / e.sc]; });
      p.x0 = Infinity; p.z0 = Infinity; p.x1 = -Infinity; p.z1 = -Infinity;
      p.ptsM.forEach(function (q) {
        p.x0 = Math.min(p.x0, q[0] - p.demi); p.x1 = Math.max(p.x1, q[0] + p.demi);
        p.z0 = Math.min(p.z0, q[1] - p.demi); p.z1 = Math.max(p.z1, q[1] + p.demi);
      });
      // Zones jonction qu'il traverse (KtaGalerie.zonesDePente ; contrat : _entreDe plus bas), en mixte et structures.
      p.zones = e.rendu === "galerie" || typeof G.zonesDePente !== "function" ? [] : G.zonesDePente(r).map(function (z) {
        const en = { z: z, ring: _anneau(z.points, e.sc), x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
        en.ring.forEach(function (q) {
          en.x0 = Math.min(en.x0, q[0]); en.x1 = Math.max(en.x1, q[0]);
          en.z0 = Math.min(en.z0, q[1]); en.z1 = Math.max(en.z1, q[1]);
        });
        p.x0 = Math.min(p.x0, en.x0); p.x1 = Math.max(p.x1, en.x1);
        p.z0 = Math.min(p.z0, en.z0); p.z1 = Math.max(p.z1, en.z1);
        return en;
      }).filter(function (en) { return en.ring.length >= 3; });
      out.push(p);
    });
    return out;
  }

  // Place (x, z m) projetée sur la galerie inclinée p → { p, s (m depuis notre bout), t, lat (m de l'axe, bouts
  // compris), demi (m : demi-largeur de la galerie inclinée à cet endroit, KtaGalerie.demiPente), dy (sol), plafond
  // (m, au-dessus du sol du niveau) }.
  function _surPenteDe(p, x, z) {
    let best = null;
    for (let i = 0; i + 1 < p.ptsM.length; i++) {
      const A = p.ptsM[i], B = p.ptsM[i + 1], dx = B[0] - A[0], dz = B[1] - A[1], l2 = dx * dx + dz * dz;
      const k = l2 > 1e-12 ? Math.max(0, Math.min(1, ((x - A[0]) * dx + (z - A[1]) * dz) / l2)) : 0;
      const lat = Math.hypot(x - A[0] - dx * k, z - A[1] - dz * k);
      if (!best || lat < best.lat) best = { lat: lat, s: p.cum[i] + (p.cum[i + 1] - p.cum[i]) * k };
    }
    const t = best.s / p.tot, dy = p.dY * t;
    return { p: p, s: best.s, t: t, lat: best.lat, demi: window.KtaGalerie.demiPente(p, t), dy: dy,
      plafond: dy + p.hA + (p.hB - p.hA) * t };
  }

  // Galerie inclinée sous la place (x, z m) : la plus proche dont l'axe est à moins de sa demi-largeur + `marge` m, ou
  // celle dont une zone jonction contient la place (`zone` posée sur le résultat), ou null.
  function _surPente(x, z, marge) {
    const l = (_e && _e.pentes) || [], m = marge || 0;
    let best = null;
    for (let i = 0; i < l.length; i++) {
      const p = l[i];
      if (x < p.x0 - m || x > p.x1 + m || z < p.z0 - m || z > p.z1 + m) continue;
      const q = _surPenteDe(p, x, z), en = _zoneDePente(p, x, z);
      if (en) q.zone = en;
      // Zone jonction : toute la chambre porte la pente ; la galerie inclinée la plus proche passe d'abord.
      if ((q.lat <= q.demi + m || en) && (!best || (q.lat <= q.demi + m && q.lat < best.lat))) best = q;
    }
    return best;
  }

  // Sol sous la place : dénivelé de la galerie inclinée qui la porte (m) ; sinon le dessus d'une masse au sol
  // (_solMasse) ; 0 ailleurs. ⚠️ contrat (décision produit) : jonction et masse superposées, la jonction d'abord.
  // Sur les marches d'un colimaçon (_surColimacon) : la hauteur lissée de sa vis.
  function _solPlace() {
    const c = _surColimacon();
    return c ? c.vu : _solEn(_e.pos.x / _e.sc, _e.pos.y / _e.sc);
  }
  function _solEn(x, z) {
    const q = _surPente(x, z, 0);
    return q ? q.dy : _solMasse(x, z);
  }

  // ── Escalier en colimaçon (POI jes, eso, esf) ───────────────────────────────────────────────────────────────────
  // ⚠️ contrat (décision produit) : tout escalier est une vis à noyau plein dans une cage RONDE de VOLUME.escalier
  // (2 m de diamètre, contour de KtaGalerie.CAGE_COTES côtés : les marches vont jusqu'à ses parois). Marches de
  // COLIMACON.marche de haut, jamais étirées : n = dénivelé / marche, arrondi au-dessus ; la dernière, celle qui
  // arrive au palier du haut, est ajustée (≤ marche). Dalle d'une marche : une hauteur de marche (la vis est pleine).
  // Angle a autour du centre : 0 = le côté d'entrée (−s du repère du volume, vue3dObjets.js > _repere), sens direct.
  // Palier du niveau sur COLIMACON.palier autour de 0 ; la volée qui monte tourne vers les a croissants, celle qui
  // descend vers les a décroissants : une seule vis traverse le niveau. Angle d'une marche (`delta`) : le plus proche
  // d'un tour par COLIMACON.tour m tel que palier + (n − 1) · delta fasse un nombre entier de quarts de tour (le
  // palier d'arrivée tombe sur un quart de la cage, et la vis vue du niveau d'en face se superpose à celle-ci :
  // _suivreColimacon) et que le passage de tête reste ≥ COLIMACON.tete sous toute marche et tout palier.
  // Sans niveau lié au-dessus (eso vers le jour, esf fermé) : la volée monte de la hauteur du niveau plus
  // VOLUME.long (DIM_ACCES.fermeY sous la dalle d'un accès fermé), mais le pas s'arrête au plafond du niveau (`toit` :
  // aucune marche plus haute ne se tient) — la vis continue au jour pour l'œil seulement, rien ne se gravit sans issue.
  // Rien du colimaçon ne dépasse le dessus de son palier le plus haut (le noyau s'y arrête) : vu du niveau d'arrivée,
  // rien ne se dresse au-dessus de son sol.
  // À pied (mode libre, hauteur d'yeux ; vue3dDeplacement.js > _pasSurPlace) : dans la cage, on ne se tient que sur
  // une marche ou un palier ; un pas passe si la marche d'arrivée la plus proche de la hauteur des pieds est à
  // COLIMACON.pas au plus (on monte et l'on descend marche à marche, on entre et l'on sort par le palier ou les
  // premières marches), jamais dans le noyau ; hors de la tranche du niveau, le corps reste à COLIMACON.paroi des
  // parois de la cage. La caméra suit la vis lissée (`vu` : une rampe par les milieux des marches).
  // `min` : dénivelé minimal d'une volée (données incohérentes) ; `hyst` : hystérésis de la bascule de niveau ;
  // `foulee` : pas découpé près d'une cage (m) ; `lent` : allure sur les marches (part de la vitesse).
  const COLIMACON = { marche: 0.2, tour: 2.5, tete: 1.9, noyau: 0.15, corps: 0.12, palier: Math.PI / 3, pas: 0.25,
    paroi: 0.15, min: 0.3, hyst: 0.15, cotesNoyau: 8, foulee: 0.08, lent: 0.5 };

  // Volée haute de H m → { H, n (contremarches), dernier (m, la dernière), delta (rad), quarts (quarts de tour du
  // palier de départ au palier d'arrivée) } ; en cache par hauteur.
  const _voleesMemo = new Map();
  function _volee(H) {
    const C = COLIMACON, cle = H.toFixed(3);
    if (_voleesMemo.has(cle)) return _voleesMemo.get(cle);
    const n = Math.max(1, Math.ceil(H / C.marche - 1e-6)), d0 = 2 * Math.PI * C.marche / C.tour;
    const v = { H: H, n: n, dernier: +(H - (n - 1) * C.marche).toFixed(4), delta: d0, quarts: 1 };
    // Surfaces où l'on se tient : [a0, a1, y] depuis le début du palier de départ.
    const surfaces = function (d) {
      const l = [[0, C.palier, 0]];
      for (let k = 1; k < n; k++) l.push([C.palier + (k - 1) * d, C.palier + k * d, k * C.marche]);
      l.push([C.palier + (n - 1) * d, 2 * C.palier + (n - 1) * d, H]);
      return l;
    };
    const tete = function (d) {
      const l = surfaces(d), T = 2 * Math.PI;
      for (let i = 0; i < l.length; i++) {
        for (let j = i + 1; j < l.length; j++) {
          for (let q = T; l[i][0] + q < l[j][1] - 1e-9; q += T) {
            if (l[i][1] + q > l[j][0] + 1e-9 && l[j][2] - C.marche - l[i][2] < C.tete - 1e-9) return false;
          }
        }
      }
      return true;
    };
    let best = null;
    const mMax = n > 1 ? 4 * Math.ceil(H / C.marche / 8) + 8 : 0;
    for (let m = 1; m <= mMax; m++) {
      const d = (m * Math.PI / 2 - C.palier) / (n - 1);
      if (d <= 1e-6 || (best !== null && Math.abs(d - d0) >= Math.abs(best.d - d0)) || !tete(d)) continue;
      best = { d: d, m: m };
    }
    if (best) { v.delta = best.d; v.quarts = best.m; }
    else if (n === 1) { v.delta = Math.PI / 2 - C.palier; v.quarts = 1; }
    _voleesMemo.set(cle, v);
    return v;
  }

  // Vis du volume v (forme « escalier », jamais un puits traversant) → { haut, bas (_volee | null), nHaut, nBas
  // (niveau lié de ce côté | null), hBas (m : hauteur du niveau lié dessous), toit (m : plus haute marche où l'on se
  // tient, volée qui monte sans niveau lié ; null sinon), pied (m, ≤ 0 : palier du niveau) } ; gardée sur le volume.
  // ⚠️ contrat (vue3dNiveaux.js > _etenduePassage, pied dans l'eau) : la volée qui monte part de `pied`, le fond de
  // l'eau sous l'escalier (0 hors de l'eau) : palier, marches, bout et seuils de bascule sont décalés d'autant ; la
  // volée qui descend va jusqu'à X.bas, déjà au fond de l'eau du niveau du dessous.
  function _heliceDe(v) {
    if (v.helice) return v.helice;
    const X = v.ext || {}, lie = Number.isFinite(X.haut), C = COLIMACON;
    const monte = !!v.plafond && !v.grille && !Number.isInteger(v.traverse);
    const descend = !!v.sol && Number.isFinite(X.bas) && !Number.isInteger(v.traverse);
    const pied = monte && !v.sol && Number.isFinite(X.pied) ? Math.min(X.pied, 0) : 0;
    v.helice = {
      pied: pied,
      haut: !monte ? null
        : _volee(lie ? Math.max(X.haut - pied, C.min) : _e.hauteur + (v.ferme ? DIM_ACCES.fermeY : VOLUME.long) - pied),
      bas: descend ? _volee(Math.max(-X.bas, C.min)) : null,
      nHaut: monte && lie && Number.isInteger(X.niveauHaut) ? X.niveauHaut : null,
      nBas: descend && Number.isInteger(X.niveauBas) ? X.niveauBas : null,
      hBas: descend && Number.isFinite(X.basParoi) ? X.basParoi - X.bas : 0,
      toit: monte && !lie ? _e.hauteur : null
    };
    return v.helice;
  }

  // Place (x, z m) dans le repère de la cage de v → { s, t, a (rad, 0 = entrée, ]−π, π]), r (m du centre) }.
  function _dansCage(v, x, z) {
    const ux = Math.cos(v.dir || 0), uz = Math.sin(v.dir || 0), dx = x - v.cx, dz = z - v.cz;
    const s = ux * dx + uz * dz, t = -uz * dx + ux * dz;
    let a = Math.atan2(t, s) - Math.PI;
    if (a <= -Math.PI) a += 2 * Math.PI;
    return { s: s, t: t, a: a, r: Math.hypot(s, t) };
  }

  // Colimaçon dont la cage contient (x, z) m, parmi les volumes du niveau, ou null.
  function _colimaconEn(x, z) {
    const l = (_e && _e.volPassages) || [];
    for (let i = 0; i < l.length; i++) {
      const v = l[i];
      if (v.forme !== "escalier" || Number.isInteger(v.traverse) || Math.hypot(x - v.cx, z - v.cz) > v.r) continue;
      const q = _dansCage(v, x, z);
      if (q.r > v.a) continue;
      const H = _heliceDe(v);
      if (H.haut || H.bas) return v;
    }
    return null;
  }

  // Où l'on se tient dans la cage de v en (x, z) m, les pieds près de `yRef` m → { y (dessus de la marche ou du
  // palier), vu (hauteur lissée), k (marches depuis le palier du niveau : > 0 en montant, < 0 en descendant, 0 =
  // palier ou sol), bout (palier d'arrivée d'une volée) } ; false = nulle part (noyau, vide, trop près d'une paroi
  // hors de la tranche du niveau). La surface la plus proche de yRef parmi celles qui passent à cet angle.
  function _solColimacon(v, x, z, yRef) {
    const C = COLIMACON, H = _heliceDe(v), q = _dansCage(v, x, z), T = 2 * Math.PI, p0 = H.pied;
    if (q.r < C.noyau + C.corps) return false;
    const norme = function (u) { u %= T; return u < 0 ? u + T : u; };
    let best = null, basse = Infinity;
    const voir = function (o) { if (!best || Math.abs(o.y - yRef) < Math.abs(best.y - yRef)) best = o; };
    if (Math.abs(q.a) <= C.palier / 2) voir({ y: p0, vu: p0, k: 0, bout: false });
    let f = H.haut;
    if (f) {
      for (let u = norme(q.a - C.palier / 2); u < (f.n - 1) * f.delta + C.palier; u += T) {
        const k = Math.floor(u / f.delta + 1e-9) + 1;
        const o = k >= f.n ? { y: p0 + f.H, vu: p0 + f.H, k: f.n, bout: true }
          : { y: p0 + k * C.marche, vu: p0 + Math.min(f.H, C.marche * (u / f.delta + 0.5)), k: k, bout: false };
        basse = Math.min(basse, o.y);
        if (H.toit === null || o.y <= H.toit + 1e-6) voir(o);
      }
    }
    f = H.bas;
    if (f) {
      for (let w = norme(-C.palier / 2 - q.a); w < (f.n - 1) * f.delta + C.palier; w += T) {
        const j = Math.floor(w / f.delta + 1e-9) + 1;
        voir(j >= f.n ? { y: -f.H, vu: -f.H, k: -f.n, bout: true }
          : { y: -f.H + (f.n - j) * C.marche, vu: Math.max(-f.H, Math.min(0, -f.H + C.marche * (f.n - 0.5 - w / f.delta))),
            k: -j, bout: false });
      }
    }
    // Sol du niveau (le fond de l'eau sous l'escalier) dans la cage d'une volée qui monte seule (aucune bouche), là
    // où aucune marche ne le couvre de près.
    if (!v.sol && basse - p0 > C.tete + C.marche) voir({ y: p0, vu: p0, k: 0, bout: false });
    if (!best) return false;
    // Hors de la tranche du niveau (du palier à son sol) : à COLIMACON.paroi des parois de la cage.
    const m = best.y - p0 > C.pas || best.y < Math.min(p0, 0) - C.pas ? C.paroi : 0;
    return q.r > v.a - m ? false : best;
  }

  // Marche tenue par la place (posée par le pas, _pasSurPlace) → { v, y, vu, k, bout } | null. Perdue dès que la
  // place change autrement (tracker en suivi, passage 🪜, ouverture) : le sol redevient celui du niveau.
  function _surColimacon() {
    const e = _e, c = e && e.esc;
    return c && c.px === e.pos.x && c.py === e.pos.y && c.niveau === e.niveau && e.mode === "libre" &&
      e.vue !== "plongee" ? c : null;
  }

  // Pose la place sur ce que _solColimacon a rendu (`o`) dans la cage de v ; `o` faux : plus sur un escalier.
  function _tenirColimacon(v, o) {
    const e = _e;
    e.esc = o ? { v: v, y: o.y, vu: o.vu, k: o.k, bout: o.bout, px: e.pos.x, py: e.pos.y, niveau: e.niveau } : null;
  }

  // ── Masse au sol (zone `masse-sol`, remblai partiel : docs/ETUDE_REMBLAIS.md § 6-7) ────────────────────────────
  // ⚠️ contrat (décision produit, révision du 15/11/2026) : la masse comble `comble` (styleResolver.js >
  // ktaCombleZone, absente = ½) de la hauteur du niveau. SANS rampe, elle est à pleine hauteur partout : son dessus est
  // plat au cran, ses bords sont des FRONTS verticaux. Une rampe (`zone.rampes`, posée par l'utilisateur) monte de son
  // bord bas jusqu'à sa fin puis reste plate ; plusieurs rampes : le minimum des profils (masseSol.js > sol, la règle
  // partagée avec la fiche et l'itinéraire). Part NÉGATIVE (sol abaissé) : la même chose en descente ; le sol du
  // niveau y
  // est troué (gabarit, comme la bouche d'un puits) ; jamais plus bas que le plafond du niveau du dessous +
  // MASSE.margeDessous (_fondMasse, m.borne). Le sol sous les pieds vient de cette formule (_solMasse), jamais du
  // maillage (_maillageMasse, qui la dessine). Vide restant = hauteur du niveau − sol : ≥ MASSE.courbe debout (œil
  // abaissé à vide − MASSE.marge s'il le faut : 1 à 1,8 m), sous MASSE.courbe on rampe (œil CHATIERE.oeil, transition
  // lissée sur MASSE.transition m de vide), sous MASSE.ramper le pas s'arrête (_masseBloque ; sortir vers plus de vide
  // reste permis). Front : le monter hisse sur le dessus, le descendre fait chuter (_pas). Plafond inchangé. N'entre pas dans
  // les zones qui bouchent (galerieEmprise.js > ZONES_BOUCHENT) : règle par point. L'itinéraire lit le même sol
  // (KtaMasseSol.sol). Sur une rampe, la marche ralentit au-delà de 15° (_ralentiMasse, jusqu'à ½ à 30°).
  // Garde-fou : scripts/smoke/checkup-vue-3d.js > sectionMasseSol.
  // ⚠️ contrat (décision produit) — sol abaissé qui DÉBOUCHE (masseSol.js > debouche, case de la fiche) : un TROU
  // DANS LE PLANCHER. Le sol du niveau de la zone est ouvert sur tout le contour ; le trou ne PERCE jusqu'au sol du
  // niveau du dessous (profondeur D = dénivelé des deux sols) que là où ce niveau a un VIDE (_videDebouche, par case
  // de la grille de la masse : _percesDe) ; au-dessus de sa roche, il s'arrête à la part réglée, bornée comme un sol
  // abaissé ordinaire (d.borgne : puits borgne). Seul le rendu galerie a de la roche hors de ses tubes ; en mixte et
  // en structures, et à un niveau sans aucun tracé (relevé en structures seules), le dessous est vide partout sauf
  // dans ses structures, qui restent pleines : tout le contour perce, sans tracé ni raccord à dessiner. Rien de
  // relevé au niveau du dessous sous le contour (masseSol.js > releveDessous, la règle de la fiche) : borgne partout,
  // dans tous les rendus.
  // Dessin : le plafond et le sol du niveau du dessous sont découpés sur les cases percées seulement ; roche du
  // plancher autour du trou (bords du contour et marches entre cases percées et borgnes), jamais de paroi propre au
  // débouché sous le plafond du dessous hors de la limite de son vide (_pansDebouche). Il est dessiné par le niveau
  // actif s'il est l'un de ses deux niveaux (le sien : m.decale = 0 ; celui du dessous, qui l'EMPRUNTE : m.decale = D),
  // sinon par le voisin qui le porte (_debouchesEmpruntes, _horsDebouchesActifs : jamais en double).
  // Marche : y tomber pose sur le sol du niveau du dessous, où la règle du pas est celle de ce niveau, sans rien
  // d'ajouté (une case percée est dans son vide : jamais d'enfermement) ; une pente posée se descend et se remonte à
  // pied. Au niveau de la zone, dans le contour, la règle du pas ignore les parois de tube (_bloqueDebouche). La
  // scène passe à l'autre niveau quand les pieds franchissent d.bascule (le plafond du dessous, au moins la
  // mi-profondeur), sans fondu (_suivreDebouche) ; le fond borgne reste au niveau de la zone.
  // Piliers (rendus à structures, _structureDansTrou) : une structure du niveau de la zone dont une partie est
  // au-dessus du trou percé descend entière en roche pleine jusqu'au sol du dessous, où elle arrête le pas
  // (_plongeantsDe) ; une structure du niveau du dessous dont le centre est sous le trou monte jusqu'au plafond du
  // niveau de la zone (_etendueDebouche). Pilier à bras compris. Structure en ligne (front, mur) du niveau de la
  // zone : seuls ses morceaux au-dessus du trou percé descendent, le reste garde son niveau (_morceauxLigne) ; un arc
  // de soutènement tient au plafond, il ne descend pas.
  // Niveau du dessous entremêlé (D < sa hauteur) : aucune roche, le trou suit l'union des vides.
  // Au-dessus d'une eau du niveau du dessous (décision produit : le trou donne dans l'eau) : le fond des cases percées
  // n'est pas dessiné sur ses bassins (_maillageMasse, vue3dEau.js > _eauxSousDebouche) : la surface de l'eau du
  // dessous est le fond du trou, à sa hauteur ; le ciel du bassin est ouvert sous le trou et le puits a ses parois de
  // l'eau à la roche du plancher (vue3dEau.js > _cielEau). On y tombe : la caméra plonge depuis sa hauteur de chute,
  // sans saut (vue3dEau.js > _plongerDansEau) ; sous le trou, le vide est ouvert vers le haut (_videMasse,
  // _deboucheOuvert).
  // L'itinéraire n'en sait rien : une Noyée reste un obstacle dur, même par un débouché.
  // Garde-fous : scripts/smoke/checkup-debouche.js ; au-dessus d'une eau, checkup-vue-3d.js § 61 quater.
  const DEBOUCHE = { hyst: 0.15, sonde: 0.05, eps: 0.01 };
  // pas des maillages : masseSol.js (KtaMasseSol), la règle partagée avec la fiche et l'itinéraire.
  // Ruban d'un tracé sur une masse au sol (_rubanSol) : marche (m) au-delà de laquelle on cherche un front, nombre de
  // pas de dichotomie (0,5 m / 2^10 ≈ 0,5 mm), décollement de la contremarche vers le côté bas (m).
  const FRONT_RUBAN = { seuil: 0.05, iter: 10, decolle: 0.01 };
  // Dessus et rampes d'un remblai (masse au sol positive, 🧱) : le sol damé du niveau multiplié par ce facteur —
  // même famille, assez sombre pour distinguer la masse du sol qui l'entoure (_matsPente().solMasse).
  const MASSE_SOL_SOMBRE = 0.6;
  const MASSE = { pas: window.KtaMasseSol.PAS, triMax: 2000, nul: 1e-3, debout: 1.8, courbe: 1,
    ramper: 0.5, marge: 0.2, transition: 0.3, margeDessous: 0.3, ombre: 5, ombreMin: 0.4,
    lent: 15, lentPlancher: 0.5, marche: 0.2, chute: [0.3, 0.5], amorti: 0.06 };

  // Masse au sol de la zone `z` au niveau de la scène → { z, ring (m, sens positif), H (m), rampes, x0, z0, x1, z1 },
  // null si son contour est vide. En cache par contour, niveau, hauteur, rendu, état des données et rampes (fins
  // comprises : les voisins le lisent dans leur propre contexte).
  function _masseDe(z) {
    const e = _e;
    if (!z || !Array.isArray(z.points)) return null;
    const cle = (e.donnees ? e.donnees.empreinte : "") + "|" + e.niveau + "|" + e.hauteur + "|" + e.rendu;
    if (!e.massesCache || e.massesCache.cle !== cle) e.massesCache = { cle: cle, parPoints: new Map() };
    const C = e.massesCache.parPoints;
    // Rampes et leurs fins : dans la clé, une rampe posée, retirée ou dont la fin bouge refait la masse ; le débouché
    // (case, profondeur, côté) aussi.
    const db = _deboucheDe(z);
    const sig = JSON.stringify(Array.isArray(z.rampes) ? z.rampes : []) +
      (db ? "|" + db.D + ":" + db.decale + ":" + db.borgne : "");
    if (C.has(z.points) && (!C.get(z.points) || C.get(z.points).sigRampes === sig)) return C.get(z.points);
    const ring = _anneau(z.points, e.sc);
    let m = null;
    if (ring.length >= 3) {
      const c = typeof window.ktaCombleZone === "function" ? window.ktaCombleZone(z) : 0.5;
      let H = Math.max(-1, Math.min(1, c)) * e.hauteur, borne = false;
      if (db) H = -db.D;
      else if (H < 0) {
        const b = _fondMasse();
        if (H < b) { H = b; borne = true; }
      }
      m = { z: z, ring: ring, H: H, borne: borne, ouverts: [], fermes: 0, debouche: db, decale: db ? db.decale : 0,
        x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
      ring.forEach(function (q) {
        m.x0 = Math.min(m.x0, q[0]); m.x1 = Math.max(m.x1, q[0]);
        m.z0 = Math.min(m.z0, q[1]); m.z1 = Math.max(m.z1, q[1]);
      });
      m.rampes = window.KtaMasseSol.rampes(z, e.sc);
      m.sigRampes = sig;
      if (db) m.perces = _percesDe(z, db.dessous);
    }
    C.set(z.points, m);
    return m;
  }

  // Grille d'une masse (contour `ring` en m) → { x0, z0, x1, z1, pas, nx, nz }. Budget : 2 triangles par case
  // (≈ w × d / pas²) + 2 par pan (≈ périmètre / pas) ≤ 90 % de MASSE.triMax (les cases découpées au contour en
  // ajoutent un peu) → plus petit pas qui tient, jamais sous MASSE.pas.
  function _grilleMasse(ring) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, per = 0;
    ring.forEach(function (q, i) {
      const r = ring[(i + 1) % ring.length];
      per += Math.hypot(r[0] - q[0], r[1] - q[1]);
      x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]);
    });
    const w = x1 - x0, d = z1 - z0, T = MASSE.triMax * 0.9;
    const pas = Math.max(MASSE.pas, (2 * per + Math.sqrt(4 * per * per + 8 * T * w * d)) / (2 * T));
    return { x0: x0, z0: z0, x1: x1, z1: z1, pas: pas, nx: Math.max(1, Math.ceil(w / pas)),
      nz: Math.max(1, Math.ceil(d / pas)) };
  }

  // Bornes de la case (i, j) d'une grille : les mêmes nombres pour deux cases voisines (aucun jour entre elles).
  function _caseDe(g, i, j) {
    const X = function (k) { return k >= g.nx ? g.x1 : g.x0 + k * g.pas; };
    const Z = function (k) { return k >= g.nz ? g.z1 : g.z0 + k * g.pas; };
    return [X(i), Z(j), X(i + 1), Z(j + 1)];
  }

  // Morceau de case `poly` (_decouperCase) → triangles [[i, j, k]] ; [] sans surface. 🩸 Quatre sommets ne font pas
  // toujours un convexe (coin rentrant du contour dans la case) : l'éventail seulement si ses deux triangles tournent
  // dans le même sens.
  function _trisCase(poly) {
    if (poly.length < 3) return [];
    if (poly.length === 3) return [[0, 1, 2]];
    if (poly.length === 4) {
      const cote = function (a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); };
      if (cote(poly[0], poly[1], poly[2]) > 0 && cote(poly[0], poly[2], poly[3]) > 0) return [[0, 1, 2], [0, 2, 3]];
    }
    try {
      return THREE.ShapeUtils.triangulateShape(poly.map(function (q) { return new THREE.Vector2(q[0], q[1]); }), []);
    } catch (err) { return []; }
  }

  // Découpe (Sutherland-Hodgman) de l'anneau par la case [x0, x1] × [z0, z1] (convexe : l'anneau peut être concave).
  function _decouperCase(ring, x0, z0, x1, z1) {
    let p = ring;
    const bords = [[0, x0, 1], [0, x1, -1], [1, z0, 1], [1, z1, -1]];
    for (let b = 0; b < 4 && p.length; b++) {
      const ax = bords[b][0], v = bords[b][1], s = bords[b][2], q = [];
      for (let i = 0; i < p.length; i++) {
        const A = p[i], B = p[(i + 1) % p.length], ia = (A[ax] - v) * s >= 0, ib = (B[ax] - v) * s >= 0;
        if (ia) q.push(A);
        if (ia !== ib) {
          const t = (v - A[ax]) / (B[ax] - A[ax]);
          const c = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
          c[ax] = v;
          q.push(c);
        }
      }
      p = q;
    }
    return p;
  }

  // Cases PERCÉES d'un sol abaissé qui débouche (contrat : DEBOUCHE), les mêmes dans tout contexte (niveau de la
  // zone, niveau du dessous, voisin) : grille de la masse, une case est percée si le niveau du dessous a un vide à
  // son centre (lu à la demande). → { ring, x0…z1, pas, nx, nz, cases, V, aucun (borgne partout), tout }. En cache
  // par contour, état des données et rendu.
  function _percesDe(z, dessous) {
    const e = _e, cle = (e.donnees ? e.donnees.empreinte : "") + "|" + e.rendu;
    if (!e.percesCache || e.percesCache.cle !== cle) e.percesCache = { cle: cle, parPoints: new Map() };
    const C = e.percesCache.parPoints;
    let p = C.get(z.points);
    if (p && p.dessous === dessous) return p;
    const ring = _anneau(z.points, e.sc), M = window.KtaMasseSol, V = _videDebouche(dessous);
    const aucun = !!M && typeof M.releveDessous === "function" && M.releveDessous(z) === false;
    p = Object.assign(_grilleMasse(ring), { ring: ring, dessous: dessous, V: V, aucun: aucun,
      tout: !aucun && V.partout, polys: null });
    p.cases = new Uint8Array(p.nx * p.nz);
    C.set(z.points, p);
    return p;
  }

  function _perceCase(p, i, j) {
    if (p.aucun) return false;
    if (p.tout) return true;
    const k = i * p.nz + j;
    if (!p.cases[k]) {
      const c = _caseDe(p, i, j), sc = _e.sc;
      p.cases[k] = p.V.vide((c[0] + c[2]) / 2 * sc, (c[1] + c[3]) / 2 * sc) ? 1 : 2;
    }
    return p.cases[k] === 1;
  }

  // Le trou perce-t-il en (x, z) m (la place supposée dans le contour) ?
  function _perce(p, x, z) {
    if (p.aucun || p.tout) return p.tout;
    return _perceCase(p, Math.max(0, Math.min(p.nx - 1, Math.floor((x - p.x0) / p.pas))),
      Math.max(0, Math.min(p.nz - 1, Math.floor((z - p.z0) / p.pas))));
  }

  // Contours (m) des cases percées, découpées au contour de la zone : les trous du plafond et du sol du niveau du
  // dessous (_masseSol) ; le contour entier si tout perce.
  function _polysPerces(p) {
    if (p.polys) return p.polys;
    const out = [];
    if (p.tout) out.push(p.ring);
    else if (!p.aucun) {
      for (let i = 0; i < p.nx; i++) {
        for (let j = 0; j < p.nz; j++) {
          if (!_perceCase(p, i, j)) continue;
          const c = _caseDe(p, i, j), poly = _decouperCase(p.ring, c[0], c[1], c[2], c[3]);
          if (poly.length >= 3) out.push(poly);
        }
      }
    }
    p.polys = out;
    return out;
  }

  // Débouché de la zone `z` vu du niveau du contexte (le sien ou celui du dessous) → { niveau, dessous, D (m),
  // hDessous (hauteur du niveau du dessous), roche (m de roche entre son plafond et le sol du niveau, ≥ 0), decale
  // (0 au niveau de la zone, D à celui du dessous), autre (l'autre niveau), borgne (fond du trou au-dessus de la
  // roche du dessous, m ≤ 0 : la part réglée, jamais plus bas que le plafond du dessous + MASSE.margeDessous),
  // bascule (m > 0 : profondeur des pieds où la scène change de niveau) } | null.
  function _deboucheDe(z) {
    const e = _e, M = window.KtaMasseSol;
    if (!z || z.debouche !== true || !M || typeof M.debouche !== "function" || !Number.isInteger(e.niveau)) return null;
    const d = M.debouche(z);
    if (!d || !(d.profondeur > 0) || (e.niveau !== d.niveau && e.niveau !== d.dessous)) return null;
    const hD = _hauteurDuNiveau(d.dessous), ici = e.niveau === d.niveau, D = d.profondeur;
    const c = typeof window.ktaCombleZone === "function" ? window.ktaCombleZone(z) : -0.5;
    const hN = ici ? e.hauteur : _hauteurDuNiveau(d.niveau);
    return { niveau: d.niveau, dessous: d.dessous, D: D, hDessous: hD, hNiveau: hN,
      roche: Math.max(0, D - hD), decale: ici ? 0 : D, autre: ici ? d.dessous : d.niveau,
      borgne: Math.min(0, Math.max(Math.max(-1, c) * hN, -D + hD + MASSE.margeDessous)),
      bascule: Math.max(D / 2, D - hD) };
  }

  // Zone `z` d'un autre niveau qui débouche sur `niveau` (masseSol.js > debouche) ?
  function _deboucheVers(z, niveau) {
    const M = window.KtaMasseSol;
    if (!z || z.debouche !== true || !M || typeof M.debouche !== "function" || !Number.isInteger(niveau)) return false;
    const d = M.debouche(z);
    return !!d && d.profondeur > 0 && d.dessous === niveau;
  }

  // Sols abaissés des autres niveaux qui débouchent sur `niveau` : dessinés par lui quand il est le niveau actif
  // (contrat : DEBOUCHE). Filtres de type et de calque de la carte ; le niveau jugé est celui où ils débouchent.
  function _debouchesEmpruntes(niveau) {
    const f = window._ktaRuntimeFilters || {}, g = window.dataLayerGroups || {}, map = window.map, out = [];
    if (f.zoneTypes instanceof Set && !f.zoneTypes.has("masse-sol")) return out;
    const vu = function (z, session) {
      const calque = session ? "editor" : z.layerId;
      return !(calque && g[calque] && map && typeof map.hasLayer === "function" && !map.hasLayer(g[calque]));
    };
    _tab(window.getZones).forEach(function (z) { if (_deboucheVers(z, niveau) && vu(z, true)) out.push(z); });
    _tab(window.getAllEmbeddedZones).forEach(function (z) {
      if (_deboucheVers(z, niveau) && vu(z, false)) out.push(z);
    });
    return out.filter(_horsTrace);
  }


  // Voisin : sans les sols abaissés qui débouchent sur le niveau actif ni les structures qui y plongent (il les
  // dessine, contrat : DEBOUCHE) ; d'une structure en ligne, il garde les morceaux hors du trou.
  function _horsDebouchesActifs(d) {
    const N = _e.niveau, out = [];
    d.zones = d.zones.filter(function (z) { return !_deboucheVers(z, N); });
    d.structures.forEach(function (s) {
      if (!_plongeIci(s)) { out.push(s); return; }
      if (!_estLigne(s.type)) return;
      _morceauxLigne(s).dehors.forEach(function (pts) {
        out.push(Object.assign({}, s, { points: pts, _v3dHors: true, _v3dSource: s }));
      });
    });
    d.structures = out;
  }

  // Masse d'un débouché du niveau de la scène (le sien, m.decale = 0) qui contient la place (x, z m), ou null : la
  // règle du pas propre au contour (_bloqueDebouche) ne vaut qu'au niveau de la zone.
  function _dansDebouche(x, z) {
    const l = (_e && _e.masses) || [];
    for (let i = 0; i < l.length; i++) {
      const m = l[i];
      if (m.debouche && !m.decale && x >= m.x0 && x <= m.x1 && z >= m.z0 && z <= m.z1 && _dansRing(m.ring, x, z)) {
        return m;
      }
    }
    return null;
  }

  // Masse d'un débouché sous la place (x, z m) : le sien, ou un emprunté là où il perce (au-dessus de la roche du
  // niveau du dessous, le trou n'existe pas pour lui) ; null sinon.
  function _masseDebouche(x, z) {
    const l = (_e && _e.masses) || [];
    for (let i = 0; i < l.length; i++) {
      const m = l[i];
      if (!m.debouche || x < m.x0 || x > m.x1 || z < m.z0 || z > m.z1 || !_dansRing(m.ring, x, z)) continue;
      if (!m.decale || _perce(m.perces, x, z)) return m;
    }
    return null;
  }

  // Débouché du niveau du dessus, emprunté (m.decale = D), qui perce en (x, z) m au niveau de la scène, ou null : le
  // plafond y est ouvert vers le niveau du dessus, même au-dessus d'une eau (son ciel y est ouvert : vue3dEau.js >
  // _cielEau). Niveau actif seulement (e.masses).
  function _deboucheOuvert(x, z) {
    const l = (_e && _e.masses) || [];
    for (let i = 0; i < l.length; i++) {
      const m = l[i];
      if (!m.decale || !m.debouche || x < m.x0 || x > m.x1 || z < m.z0 || z > m.z1) continue;
      if (_dansRing(m.ring, x, z) && _perce(m.perces, x, z)) return m;
    }
    return null;
  }

  // Sols abaissés qui débouchent, vus par les filtres de type et de calque de la carte → [{ z, d }] ; relus à chaque
  // _reindexer (e.zonesDb).
  function _zonesDebouche() {
    const e = _e, M = window.KtaMasseSol;
    if (e.zonesDb) return e.zonesDb;
    const f = window._ktaRuntimeFilters || {}, g = window.dataLayerGroups || {}, map = window.map, out = [];
    e.zonesDb = out;
    if (!M || typeof M.debouche !== "function" || (f.zoneTypes instanceof Set && !f.zoneTypes.has("masse-sol"))) {
      return out;
    }
    const voir = function (liste, session) {
      liste.forEach(function (z) {
        if (!z || z.debouche !== true || !_horsTrace(z)) return;
        const calque = session ? "editor" : z.layerId;
        if (calque && g[calque] && map && typeof map.hasLayer === "function" && !map.hasLayer(g[calque])) return;
        const d = M.debouche(z);
        if (d && d.profondeur > 0 && Array.isArray(z.points)) out.push({ z: z, d: d });
      });
    };
    voir(_tab(window.getZones), true);
    voir(_tab(window.getAllEmbeddedZones), false);
    return out;
  }

  // Structure `s` (objet de la session, d'un calque ou de l'index du tracker) prise dans la partie PERCÉE d'un
  // débouché (contrat : DEBOUCHE) → { z, d } | null. Elle est du niveau de la zone ou de celui du dessous ; jamais
  // un arc. Jamais en rendu galerie (aucune structure). En cache par objet, jusqu'au prochain _reindexer.
  // Structure en ligne : du niveau de la zone seulement, prise si un de ses morceaux est au-dessus du trou percé
  // (_coupesLigne). Ses morceaux posés par _plongeantsDe portent leur débouché (_v3dDedans) ; ceux que le voisin
  // garde (_horsDebouchesActifs, _v3dHors) ne sont jamais pris.
  // ⚠️ contrat (décision produit) : une structure du niveau de la ZONE est prise dès qu'une PARTIE d'elle est
  // au-dessus du trou percé (contour et structure se recoupent, ou l'un contient l'autre) : elle descend ENTIÈRE,
  // même à cheval sur le bord ou centrée hors du contour — vue d'en bas, aucune structure du dessus ne reste
  // suspendue. Une structure du niveau du DESSOUS ne monte que si son centre est dans le contour (à cheval, elle
  // dresserait un pilier fantôme sur le sol du niveau de la zone, hors du trou).
  function _structureDansTrou(s) {
    const e = _e;
    if (e.rendu === "galerie" || !s || !Array.isArray(s.points) || s._v3dHors) return null;
    if (s._v3dDedans) return s._v3dDedans;
    const ligne = s.type !== "arc" && _estLigne(s.type);
    if (s.points.length < (ligne ? 2 : 3)) return null;
    if (!e.dansTrou) e.dansTrou = new WeakMap();
    if (e.dansTrou.has(s)) return e.dansTrou.get(s);
    let r = null;
    const L = _zonesDebouche();
    if (L.length && s.type !== "arc") {
      const lvl = Number.isInteger(s.level) ? s.level : 0, c = _centreM(s.points, e.sc);
      const S = s.points.map(function (q) { return [q.x / e.sc, q.y / e.sc]; });
      for (let i = 0; i < L.length && !r; i++) {
        const d = L[i].d;
        if (lvl !== d.niveau && lvl !== d.dessous) continue;
        const p = _percesDe(L[i].z, d.dessous);
        if (p.aucun) continue;
        if (ligne) {
          if (lvl === d.niveau && _coupesLigne(s.points, p).dedans.length) r = L[i];
          continue;
        }
        const centre = c[0] >= p.x0 && c[0] <= p.x1 && c[1] >= p.z0 && c[1] <= p.z1 && _dansRing(p.ring, c[0], c[1]);
        if (!centre && lvl !== d.niveau) continue;
        // Places de la structure au-dessus du contour : son centre, ses sommets, les milieux de ses côtés ; sommets
        // du contour sous elle ; croisements de leurs côtés.
        const places = centre ? [c] : [];
        S.forEach(function (q, k) {
          const t = S[(k + 1) % S.length];
          [q, [(q[0] + t[0]) / 2, (q[1] + t[1]) / 2]].forEach(function (v) {
            if (_dansRing(p.ring, v[0], v[1])) places.push(v);
          });
        });
        p.ring.forEach(function (q) { if (_dansRing(S, q[0], q[1])) places.push(q); });
        for (let k = 0; k < S.length; k++) {
          for (let j = 0; j < p.ring.length; j++) {
            const x = _croisement(S[k], S[(k + 1) % S.length], p.ring[j], p.ring[(j + 1) % p.ring.length]);
            if (x) places.push(x);
          }
        }
        if (places.some(function (v) { return p.tout || _perce(p, v[0], v[1]); })) r = L[i];
      }
    }
    e.dansTrou.set(s, r);
    return r;
  }

  // Polyligne `points` (px) coupée au contour `p` (_percesDe) → { dedans, dehors } : suites de points (px) au-dessus
  // du trou percé, et hors de lui. Deux suites voisines partagent leur point de coupe.
  function _coupesLigne(points, p) {
    const sc = _e.sc, R = { dedans: [], dehors: [] };
    let cur = null, dans = null;
    for (let i = 0; i + 1 < points.length; i++) {
      const a = points[i], b = points[i + 1];
      if (!a || !b || !Number.isFinite(a.x) || !Number.isFinite(b.x)) { cur = null; continue; }
      const A = [a.x / sc, a.y / sc], B = [b.x / sc, b.y / sc], l = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (l < 1e-9) continue;
      const ts = [0, 1];
      for (let j = 0; j < p.ring.length; j++) {
        const x = _croisement(A, B, p.ring[j], p.ring[(j + 1) % p.ring.length]);
        if (x) ts.push(Math.hypot(x[0] - A[0], x[1] - A[1]) / l);
      }
      ts.sort(function (u, v) { return u - v; });
      const pt = function (t) {
        return t <= 0 ? a : t >= 1 ? b : { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      };
      for (let k = 0; k + 1 < ts.length; k++) {
        if ((ts[k + 1] - ts[k]) * l < 1e-6) continue;
        const t = (ts[k] + ts[k + 1]) / 2, mx = A[0] + (B[0] - A[0]) * t, mz = A[1] + (B[1] - A[1]) * t;
        const d = mx >= p.x0 && mx <= p.x1 && mz >= p.z0 && mz <= p.z1 && _dansRing(p.ring, mx, mz) &&
          (p.tout || _perce(p, mx, mz));
        if (cur && dans === d) { cur.push(pt(ts[k + 1])); continue; }
        cur = [pt(ts[k]), pt(ts[k + 1])];
        dans = d;
        (d ? R.dedans : R.dehors).push(cur);
      }
    }
    return R;
  }

  // Morceaux (_coupesLigne) d'une structure en ligne prise dans un débouché (_structureDansTrou).
  function _morceauxLigne(s) {
    const t = _structureDansTrou(s);
    return t ? _coupesLigne(s.points, _percesDe(t.z, t.d.dessous)) : { dedans: [], dehors: [s.points] };
  }

  // Point de croisement des segments [a, b] et [c, d] ([x, z] m), ou null (parallèles ou disjoints).
  function _croisement(a, b, c, d) {
    const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-12) return null;
    const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + rx * t, a[1] + rz * t] : null;
  }

  // Structure du niveau du dessus qui plonge, par un débouché, jusqu'au sol du niveau de la scène ?
  function _plongeIci(s) {
    const t = _structureDansTrou(s);
    return !!t && t.d.dessous === _e.niveau && (Number.isInteger(s.level) ? s.level : 0) === t.d.niveau;
  }

  // Structure du niveau du dessous qui monte, par un débouché du niveau de la scène, jusqu'à son plafond ?
  function _monteIci(s) {
    const t = _structureDansTrou(s);
    return !!t && t.d.niveau === _e.niveau && (Number.isInteger(s.level) ? s.level : 0) === t.d.dessous;
  }

  // Structures du niveau du dessus qui plongent jusqu'au sol de `niveau` : dessinées par lui et bloquantes avec lui
  // (contrat : DEBOUCHE). Filtres de la carte appliqués. D'une structure en ligne, ses morceaux au-dessus du trou
  // seulement : des copies qui portent leur débouché (_v3dDedans) et gardent l'original dans _v3dSource (la visée et
  // la fiche le retrouvent : _objetVu, _memeObjet).
  function _plongeantsDe(niveau) {
    const out = [];
    if (_e.rendu === "galerie" || niveau !== _e.niveau || !_zonesDebouche().length) return out;
    _filtrer(_tab(window.getStructures), _tab(window.getAllEmbeddedStructures), "structTypes", function (o) {
      return o.type;
    }).filter(_horsTrace).filter(_plongeIci).forEach(function (s) {
      if (!_estLigne(s.type)) { out.push(s); return; }
      const t = _structureDansTrou(s);
      _morceauxLigne(s).dedans.forEach(function (pts) {
        out.push(Object.assign({}, s, { points: pts, _v3dDedans: t, _v3dSource: s }));
      });
    });
    return out;
  }

  // Étendue verticale [bas, haut] (m, repère du niveau du contexte) d'une structure prise dans un débouché (contrat :
  // DEBOUCHE), ou null : au niveau du dessous, du sol jusqu'au plafond du niveau de la zone (la structure du dessus
  // qui plonge, celle du dessous qui monte) ; au niveau de la zone, sa structure descend au sol du dessous.
  function _etendueDebouche(s) {
    const e = _e, t = _structureDansTrou(s);
    if (!t) return null;
    const D = t.d.profondeur;
    if (e.niveau === t.d.dessous) return [0, D + _hauteurDuNiveau(t.d.niveau)];
    if (e.niveau === t.d.niveau && (Number.isInteger(s.level) ? s.level : 0) === t.d.niveau) return [-D, e.hauteur];
    return null;
  }

  // Bits du gabarit des plans (sol, plafond) du niveau n vus du contexte : le niveau actif depuis un voisin, un voisin
  // montré depuis le niveau actif ; null sinon (entre deux voisins, pas de trou : même limite que les entremêlés).
  function _bitsPlansDe(n) {
    const e = _e;
    if (e.dyContexte !== undefined && e.dyContexte !== null && e.niveau !== e.sceneNiveau) {
      return n === e.sceneNiveau ? { sol: GABARIT.sol, plafond: GABARIT.plafond } : null;
    }
    const v = _montresAlt().filter(function (o) { return !o.actif && o.n === n; })[0];
    return v ? _bitsVoisin(v.dessus) : null;
  }

  // Plus bas permis (m, ≤ 0) pour un sol abaissé au niveau de la scène (contexte d'un voisin compris) : le plafond du
  // niveau du dessous (ordre de ▲▼) + MASSE.margeDessous ; sans niveau dessous, une hauteur de niveau.
  function _fondMasse() {
    const e = _e, l = _niveauxEdition(), i = l.indexOf(e.niveau);
    let b = -e.hauteur;
    if (i < 0) return b;
    [l[i - 1], l[i + 1]].forEach(function (n) {
      if (!Number.isInteger(n)) return;
      const a = _altitudeVoisin(n);
      if (a.dessus) return;
      b = Math.max(b, Math.min(0, a.dy + _hauteurDuNiveau(n) + MASSE.margeDessous));
    });
    return b;
  }

  // Masses au sol du niveau de la scène (toutes : un filtre ≡ ne retire que le dessin), refaites à _reindexer.
  function _massesDuNiveau() {
    const e = _e, out = [];
    _tab(window.getZones).concat(_tab(window.getAllEmbeddedZones)).forEach(function (z) {
      // Les siennes, et les sols abaissés du niveau du dessus qui débouchent ici (empruntés : contrat DEBOUCHE).
      if (!z || z.type !== "masse-sol" || !(_zoneSurNiveau(z, e.niveau) || _deboucheVers(z, e.niveau))) return;
      const m = _masseDe(z);
      if (m) out.push(m);
    });
    // Eaux creusées (vue3dEau.js > _bassinsZone) : la même règle du sol, des pieds des structures et des rubans.
    return out.concat(_bassinsDuNiveau());
  }

  // Sol (m, négatif pour un sol abaissé) de la masse `m` en (x, z) m, la place supposée dans son contour. Débouché :
  // là où il ne perce pas, jamais plus bas que son fond borgne ; emprunté (m.decale = D), de 0 au pied à D en haut,
  // au-dessus du sol du niveau de la scène.
  function _solMasseDe(m, x, z) {
    if (m.eau) return _solBassin(m, x, z);
    const s = window.KtaMasseSol.sol(m, x, z);
    if (!m.perces) return (m.decale || 0) + s;
    return m.decale + (_perce(m.perces, x, z) ? s : Math.max(s, m.debouche.borgne));
  }

  // Sol (m) des masses au sol du niveau sous (x, z) m : le plus haut des remblais s'il y en a, sinon le plus bas des
  // sols abaissés, 0 hors de toute masse.
  function _solMasse(x, z) { return _masseSous(x, z).sol; }

  // Masse qui donne le sol en (x, z) m (la même règle que _solMasse) → { sol, m } ; m = null sur le sol du niveau.
  function _masseSous(x, z) {
    const l = (_e && _e.masses) || [];
    let haut = 0, bas = 0, mh = null, mb = null;
    for (let i = 0; i < l.length; i++) {
      const m = l[i];
      if (x < m.x0 || x > m.x1 || z < m.z0 || z > m.z1 || !_dansRing(m.ring, x, z)) continue;
      // Eau sous une eau de rang plus haut : ce point est à celle-ci (vue3dEau.js > _eauCouvre).
      if (m.eau && _eauCouvre(m, x, z)) continue;
      // Débouché emprunté : il n'existe pour ce niveau que là où il perce (son fond borgne est dans le plancher).
      if (m.decale && !_perce(m.perces, x, z)) continue;
      const s = _solMasseDe(m, x, z);
      if (s > haut) { haut = s; mh = m; }
      // À sol égal, la Noyée à cheval sur le creux : son fond peut être le sien (niveau du dessous trop proche).
      if (s < bas || (s < 0 && s === bas && m.eau && m.eau.cheval)) { bas = s; mb = m; }
    }
    return haut > 0 ? { sol: haut, m: mh } : { sol: bas, m: mb };
  }

  // Fond (m, ≤ 0) sous une structure (contour en m) posée dans un sol abaissé : le sol local le plus bas (sommets et
  // centre, _solMasse) ; 0 ailleurs. Niveau actif seulement (les masses de e.masses sont les siennes : un voisin
  // construit n'a pas les siennes ici).
  function _fondPied(ring) {
    const e = _e;
    if (!e.masses || !e.masses.length || e.dyContexte || e.massesNiveau !== e.niveau || ring.length < 3) return 0;
    let cx = 0, cz = 0, fond = 0;
    ring.forEach(function (q) {
      cx += q[0] / ring.length; cz += q[1] / ring.length;
      fond = Math.min(fond, _solMasse(q[0], q[1]));
    });
    fond = Math.min(fond, _solMasse(cx, cz));
    return fond > -0.01 ? 0 : fond;
  }

  // ⚠️ contrat (décision produit) : une structure posée dans un sol abaissé est UNE géométrie qui descend jusqu'au fond
  // (_prisme de `fond` au sommet) : même nuance, mêmes coordonnées de texture calées au monde (v = y / motif), mêmes
  // normales, ombre de contact posée au nouveau pied (lot.ombre.sol le temps de ce prisme) — jamais un pavé ajouté.
  function _prismePied(lot, ring, y1, col, dessus, m, u0) {
    const fond = _fondPied(ring);
    if (!fond) { _prisme(lot, ring, 0, y1, col, dessus, m, u0); return; }
    const O = lot.ombre;
    if (O) lot.ombre = Object.assign({}, O, { sol: fond });
    try { _prisme(lot, ring, fond, y1, col, dessus, m, u0); } finally { if (O) lot.ombre = O; }
    _e.piedsMasse = (_e.piedsMasse || 0) + 1;
  }

  // Prisme d'une structure prise dans un débouché, de y0 à y1 (_etendueDebouche) : ombre de contact du lot posée à
  // ses deux bouts le temps de ce prisme. Compté dans e.piliersDebouche (checkup).
  function _prismeEtendu(lot, ring, y0, y1, col, m) {
    const O = lot.ombre;
    if (O) lot.ombre = Object.assign({}, O, { sol: y0, plafond: y1 });
    try { _prisme(lot, ring, y0, y1, col, true, m); } finally { if (O) lot.ombre = O; }
    _e.piliersDebouche = (_e.piliersDebouche || 0) + 1;
  }

  // Vide restant (m) en (x, z) m au-dessus d'une masse, ou sous la dalle d'un niveau entremêlé du dessus (plafond
  // abaissé, _basDalleEntre) : la même règle pour les deux ; Infinity hors des deux, sur un sol abaissé sans dalle
  // (plus de vide que le niveau : rien ne change) ou dans une galerie inclinée (sa règle). Sur la vis d'un colimaçon
  // qui monte au travers de la dalle, celui de la dalle s'efface (_videVis).
  function _videMasse(x, z) {
    const e = _e, dalle = _basDalleEntre(x, z), masses = !!(e.masses && e.masses.length);
    if ((!masses && dalle === Infinity) || _surPente(x, z, 0)) return Infinity;
    const q = masses ? _masseSous(x, z) : { sol: 0, m: null };
    // Débouché emprunté : le plafond du niveau est ouvert sur son contour, on monte vers le niveau du dessus. Jugé
    // avant l'eau : au-dessus d'un bassin, le sol est le sien (_masseSous), mais le trou est là et le ciel du bassin y
    // est ouvert (vue3dEau.js > _cielEau) — lire son siphon abaissait l'œil sous le trou.
    if (q.m && (q.m.decale || (q.m.eau && _deboucheOuvert(x, z)))) return Infinity;
    // Eau : le ciel du bassin descend avec le fond (vue3dEau.js > _cielBassin, dalle comprise) — même vide qu'à la
    // rive ; noyée : son ciel abaissé, jamais sous EAU.passage de vide, sauf au droit d'un passage qui monte
    // (vue3dEau.js > _passageOuvert : ciel ouvert sur sa bouche) — le vide de la rive, celui de l'escalier à sec.
    if (q.m && q.m.eau) {
      // Le vide de la rive : sous une dalle, compté depuis le sol où l'eau est posée (le fond d'un creux compris).
      return q.m.eau.noyee && !_passageOuvert(x, z) ? _cielBassin(q.m, x, z) - q.sol
        : _videVis(x, z, dalle - (q.m.eau.base || 0));
    }
    const v = q.sol > 0 ? e.hauteur - q.sol : Infinity;
    return dalle === Infinity ? v : Math.min(v, _videVis(x, z, dalle - q.sol));
  }

  // ⚠️ contrat — vide `v` (m) sous la dalle d'un entremêlé du dessus, en (x, z) m, sur la vis d'un colimaçon qui la
  // traverse en montant (sa cage en est le trou) : l'œil, baissé sous la face de la dalle au palier comme dans la
  // galerie, se redresse à mesure que les pieds montent — rien de la baisse à la première marche, plus rien à la
  // hauteur où la scène du dessus, sans dalle au-dessus de ses yeux, revient en descendant (seuil de bascule moins
  // l'hystérésis et une marche : la hauteur lissée y suit la marche à 0,1 m près). 🩸 Sinon, la caméra sautait de la
  // baisse (0,32 m sous une dalle à 1,5 m) à chaque bascule, dans les deux sens, à sec comme dans l'eau. Ailleurs : v.
  function _videVis(x, z, v) {
    const e = _e, c = _surColimacon(), C = COLIMACON;
    if (!c || !Number.isFinite(v)) return v;
    const w = c.v, H = _heliceDe(w), q = _dansCage(w, x, z);
    if (!H.haut || H.nHaut === null || q.r > w.a) return v;
    const a = H.pied + C.marche, b = H.pied + _seuilVolee(H.haut, e.hauteur - H.pied) - C.hyst - C.marche;
    const f = b > a + 1e-6 ? Math.max(0, Math.min(1, (c.vu - a) / (b - a))) : (c.vu > a ? 1 : 0);
    return v + f * Math.max(0, e.oeil + MASSE.marge - v);
  }

  // Œil (m au-dessus du sol) pour un vide `v` : debout (e.oeil, abaissé à v − marge), puis ramper sous MASSE.courbe,
  // sans saut. → { oeil, ramper (0..1) }.
  function _oeilMasse(v) {
    const e = _e, haut = Math.min(e.oeil, v - MASSE.marge);
    if (v >= MASSE.courbe) return { oeil: haut, ramper: 0 };
    const k = _lisse((MASSE.courbe - v) / MASSE.transition), bas = Math.min(e.oeil, CHATIERE.oeil);
    return { oeil: Math.min(e.oeil, MASSE.courbe - MASSE.marge) * (1 - k) + bas * k, ramper: k };
  }

  // Facteur de vitesse (0..1) sur une masse au sol, dans le sens (ux, uz) : pente du sol sous les pieds (différence
  // centrée sur ±0,1 m, montée comme descente) ; 1 jusqu'à MASSE.lent degrés, puis décroît jusqu'à MASSE.lentPlancher
  // à 30° (la pente du talus), sans descendre plus bas. ⚠️ contrat : 1 dans une galerie inclinée ou une zone jonction
  // (leur règle, _surPente), dans une eau et hors masse.
  function _ralentiMasse(ux, uz) {
    const e = _e;
    if (!e.masses || !e.masses.length) return 1;
    const x = e.pos.x / e.sc, z = e.pos.y / e.sc;
    if (_surPente(x, z, 0)) return 1;
    // Berge d'une eau (vue3dEau.js) : on y entre et on en sort à pied, sans ralenti.
    const ici = _masseSous(x, z).m;
    if (ici && ici.eau) return 1;
    const h = 0.1, ds = _solMasse(x + ux * h, z + uz * h) - _solMasse(x - ux * h, z - uz * h);
    const deg = Math.atan(Math.abs(ds) / (2 * h)) * 180 / Math.PI;
    if (deg <= MASSE.lent) return 1;
    const t = Math.min(1, (deg - MASSE.lent) / (30 - MASSE.lent));
    return 1 - (1 - MASSE.lentPlancher) * t;
  }

  // Pas de (x0, y0) à (x1, y1) px arrêté par une masse au sol : vide sous MASSE.ramper à l'arrivée (centre ou devant,
  // à un corps), sauf s'il y a plus de vide qu'au départ (on peut toujours en sortir). Compté dans e.frontsMasse.
  // ⚠️ contrat (décision produit) : un FRONT (bord sans rampe, bord commun de deux masses de hauteurs différentes) se
  // MONTE et se DESCEND partout, quelle que soit sa hauteur : monté, on est hissé sur le dessus ; descendu, on chute
  // (_pas, _solAffiche) ; un creux ou une masse plus basse sans rampe se quitte donc toujours en remontant. Une rampe
  // est la pente douce qu'on marche, sans saut (ralentie au-delà de 15°). Seule limite : la règle du vide ci-dessus
  // (une masse qui laisse moins de 0,5 m sous le plafond reste fermée). Ni la géométrie, ni l'itinéraire n'en dépendent.
  function _masseBloque(x0, y0, x1, y1, ux, uy) {
    const e = _e, sc = e.sc;
    if ((!e.masses || !e.masses.length) && !(e.dallesPas && e.dallesPas.length)) return false;
    const v0 = _videMasse(x0 / sc, y0 / sc);
    const v1 = Math.min(_videMasse(x1 / sc, y1 / sc),
      _videMasse((x1 + ux * RAYON_CORPS * sc) / sc, (y1 + uy * RAYON_CORPS * sc) / sc));
    if (!(v1 < MASSE.ramper && v1 < v0 - 1e-6)) return false;
    e.frontsMasse = (e.frontsMasse || 0) + 1;
    return true;
  }

  // Dessus de la masse `m` dans le lot (grille découpée au contour, MASSE.pas m, plus large si la zone dépasserait
  // MASSE.triMax triangles) et ses pans verticaux (le long de chaque bord, du sol du niveau au dessus : le front ;
  // rien là où une rampe part de 0). `tex` : coordonnées de texture en mètres / `motif` (REMBLAIS.m par défaut, lot
  // texturé 🧱). `pans` (facultatif) { lot, col, tex, motif } : les pans dans un autre lot que le dessus (remblai : le
  // dessus en sol damé, la coupe en terre et cailloux, _masseSol). Rend le nombre de triangles posés.
  function _maillageMasse(lot, m, col, tex, motif, pans) {
    // Débouché : la grille de ses cases percées (_percesDe, la même formule) ; le sol de chaque case suit SA classe
    // (percée : la pente jusqu'au sol du dessous ; borgne : jamais sous d.borgne), marche verticale entre les deux.
    const g = m.perces || _grilleMasse(m.ring), pas = g.pas, nx = g.nx, nz = g.nz, db = m.debouche;
    const mt = motif || REMBLAIS.m, P = pans || { lot: lot, col: col, tex: tex, motif: mt };
    const lp = P.lot, mp = P.motif || REMBLAIS.m, avant = lot.p.length + (lp !== lot ? lp.p.length : 0);
    const solCase = function (perce, x, z) {
      const v = window.KtaMasseSol.sol(m, x, z);
      return m.decale + (perce ? v : Math.max(v, db.borgne));
    };
    let H = function (x, z) { return _solMasseDe(m, x, z); };
    const uv = function (a, b, c) {
      return tex ? [a[0] / mt, a[2] / mt, b[0] / mt, b[2] / mt, c[0] / mt, c[2] / mt] : undefined;
    };
    // ⚠️ contrat (décision produit) : 🧱 coupé (aplat), la couleur du canon est assombrie selon la pente de la face
    // (ny = composante verticale de sa normale tournée vers le haut) : plateau et fond à la couleur, talus à 30° ≈ 0,4,
    // pans à MASSE.ombreMin — la pente se lit sans texture, dans le même sens pour un sol abaissé. 🧱 : la texture.
    const ombreDe = function (c, t, ny) {
      if (t) return c;
      const k = Math.max(MASSE.ombreMin, 1 - MASSE.ombre * (1 - ny));
      return { r: c.r * k, g: c.g * k, b: c.b * k };
    };
    const ombre = function (ny) { return ombreDe(col, tex, ny); };
    const tri = function (a, b, c) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      const l = Math.hypot(cx, cy, cz);
      if (l < 1e-9) return;
      // 🩸 Remblai texturé de hauteur nulle (contour qui déborde du bas d'une rampe) : confondu avec le sol du niveau,
      // les deux textures s'y mélangeaient en bandes qui clignotent. Rien à dessiner : c'est le sol.
      if (tex && m.H > 0 && Math.max(a[1], b[1], c[1]) < MASSE.nul) return;
      if (cy < 0) { cx = -cx; cy = -cy; cz = -cz; }
      lot.tri(a, b, c, [cx / l, cy / l, cz / l], ombre(cy / l), uv(a, b, c));
    };
    // Galerie : une case toute dans la roche (aucun coin dans l'emprise) n'est pas dessinée — vue d'en haut, la masse
    // ne déborde pas du tube de plus d'une case ; ce qui dépasse reste derrière les parois.
    const G = window.KtaGalerie, sc = _e.sc, niv = _e.niveau === null ? undefined : _e.niveau;
    // Sol abaissé : rien n'est coupé (il passe sous les parois du tube jusqu'à son contour, fermé par ses pans).
    const dansRoche = function (x0, z0, x1, z1) {
      if (!_e.galerie || m.H < 0 || !G || typeof G.dedans !== "function") return false;
      const s = _poiMasques();
      return !G.dedans(x0 * sc, z0 * sc, niv, s) && !G.dedans(x1 * sc, z0 * sc, niv, s) &&
        !G.dedans(x1 * sc, z1 * sc, niv, s) && !G.dedans(x0 * sc, z1 * sc, niv, s) &&
        !G.dedans((x0 + x1) / 2 * sc, (z0 + z1) / 2 * sc, niv, s);
    };
    const R = db ? _e.pansDebouche || (_e.pansDebouche = { roche: 0, tranche: 0, ouverts: 0, flanc: 0, marches: 0,
      percees: 0, borgnes: 0 }) : null;
    const ciel = db ? Math.min(m.decale, m.decale - db.D + db.hDessous) : 0;
    // Au-dessus d'une eau du niveau du dessous (contrat : DEBOUCHE) : bassins sous le contour, et le fond du trou (sol
    // du niveau du dessous) ; une pente posée plus haut garde son dessus.
    const eaux = db ? _eauxSousDebouche(m) : null, fondDb = db ? m.decale - db.D + DEBOUCHE.eps : 0;
    // Sol abaissé qui porte une eau, fond d'une Noyée à cheval (vue3dEau.js > _solHorsEaux) : sur des contours exacts,
    // chacun avec son sol, à la place de la grille ; coupé au contour d'une eau de rang plus haut.
    const sec = _solHorsEaux(m);
    (sec || []).forEach(function (r) {
      _casesAnneau(r.ring, function (poly, tris) {
        tris.forEach(function (t) {
          _eauDecoupe(m, poly[t[0]], poly[t[1]], poly[t[2]]).forEach(function (T) {
            const v = T.map(function (q) { return [q[0], r.sol(q[0], q[1]), q[1]]; });
            tri(v[0], v[1], v[2]);
          });
        });
      });
    });
    const colonnes = sec ? 0 : nx;
    for (let i = 0; i < colonnes; i++) {
      for (let j = 0; j < nz; j++) {
        const c = _caseDe(g, i, j), x0 = c[0], z0 = c[1], x1 = c[2], z1 = c[3];
        if (dansRoche(x0, z0, x1, z1)) continue;
        const poly = _decouperCase(m.ring, x0, z0, x1, z1), tris = _trisCase(poly);
        if (!tris.length) continue;
        let surEau = false;
        if (db) {
          const perce = _perceCase(m.perces, i, j);
          surEau = perce && eaux.length > 0;
          H = function (x, z) { return solCase(perce, x, z); };
          if (perce) R.percees++; else R.borgnes++;
          // Marche : côté de la case borgne partagé avec une case percée, de la roche du plancher (au plus bas le
          // plafond du niveau du dessous) jusqu'au fond borgne, tournée vers le trou.
          for (let k = 0; !perce && k < poly.length; k++) {
            const A = poly[k], B = poly[(k + 1) % poly.length];
            const cote = A[0] === x0 && B[0] === x0 ? [i - 1, j, -1, 0] : A[0] === x1 && B[0] === x1 ? [i + 1, j, 1, 0]
              : A[1] === z0 && B[1] === z0 ? [i, j - 1, 0, -1] : A[1] === z1 && B[1] === z1 ? [i, j + 1, 0, 1] : null;
            if (!cote || cote[0] < 0 || cote[0] >= nx || cote[1] < 0 || cote[1] >= nz) continue;
            if (!_perceCase(m.perces, cote[0], cote[1])) continue;
            if (_bandeDebouche(P, A, B, Math.max(ciel, solCase(true, A[0], A[1])), H(A[0], A[1]),
              Math.max(ciel, solCase(true, B[0], B[1])), H(B[0], B[1]), [cote[2], 0, cote[3]])) R.marches++;
          }
        }
        const v3 = poly.map(function (q) { return [q[0], H(q[0], q[1]), q[1]]; });
        if (m.eau && m.eau.dessus.length) {
          // Eau recouverte en partie par une eau de rang plus haut : son fond s'arrête au contour de celle-ci.
          tris.forEach(function (t3) {
            _eauDecoupe(m, poly[t3[0]], poly[t3[1]], poly[t3[2]]).forEach(function (T) {
              tri([T[0][0], H(T[0][0], T[0][1]), T[0][1]], [T[1][0], H(T[1][0], T[1][1]), T[1][1]],
                [T[2][0], H(T[2][0], T[2][1]), T[2][1]]);
            });
          });
        } else if (surEau) {
          // Le trou donne dans l'eau : rien sur ses bassins, au fond du trou ; ailleurs le fond (ou la pente).
          tris.forEach(function (t3) {
            const a = v3[t3[0]], b = v3[t3[1]], c = v3[t3[2]];
            if (a[1] > fondDb || b[1] > fondDb || c[1] > fondDb) { tri(a, b, c); return; }
            _horsEaux(eaux, poly[t3[0]], poly[t3[1]], poly[t3[2]]).forEach(function (T) {
              tri([T[0][0], H(T[0][0], T[0][1]), T[0][1]], [T[1][0], H(T[1][0], T[1][1]), T[1][1]],
                [T[2][0], H(T[2][0], T[2][1]), T[2][1]]);
            });
          });
        } else tris.forEach(function (t3) { tri(v3[t3[0]], v3[t3[1]], v3[t3[2]]); });
      }
    }
    // Sol abaissé qui débouche : ses bords suivent la roche et l'union des vides (_pansDebouche).
    if (m.debouche) _pansDebouche(P, m, pas, solCase);
    // Pans : le long de chaque bord, du sol (0) au dessus calculé (ou au fond, tournés vers l'intérieur, pour un sol
    // abaissé) ; nuls (talus) là où le bord est ouvert ; aucun sur un pont vers un trou (masseSol.js >
    // decouper). Eau contre une autre eau : du fond à celui de la voisine, ou rien (vue3dEau.js > _bordEau) ; Noyée à
    // cheval sur un creux : ses bords et ceux du creux par portions (_portionsPan).
    const bords = [];
    for (let i = 0; !m.debouche && i < m.ring.length; i++) {
      if (m.ring.ponts && m.ring.ponts[i]) continue;
      _portionsPan(m, m.ring[i], m.ring[(i + 1) % m.ring.length]).forEach(function (b) { bords.push(b); });
    }
    for (let i = 0; i < bords.length; i++) {
      const p = bords[i][0], q = bords[i][1], cotes = m.eau ? _cotesBord(m, p[0], p[1], q[0], q[1]) : null;
      const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      const k = Math.max(1, Math.ceil(l / pas)), n = m.H < 0 ? [-dz / l, 0, dx / l] : [dz / l, 0, -dx / l];
      for (let j = 0; j < k; j++) {
        const ax = p[0] + dx * j / k, az = p[1] + dz * j / k;
        const bx = p[0] + dx * (j + 1) / k, bz = p[1] + dz * (j + 1) / k;
        const ha = m.eau ? _solBassin(m, ax, az, cotes[0]) : H(ax, az);
        const hb = m.eau ? _solBassin(m, bx, bz, cotes[0]) : H(bx, bz);
        const bord = m.eau ? _bordEau(m, ax, az, bx, bz, cotes) : null;
        if (m.eau && !bord) continue;
        const ta = bord ? bord[0] : 0, tb = bord ? bord[1] : 0, nn = bord && bord[2] ? [-n[0], 0, -n[2]] : n;
        if ((Math.abs(ha - ta) < 0.01 && Math.abs(hb - tb) < 0.01) || dansRoche(ax, az, bx, bz)) continue;
        const A = [ax, ta, az], B = [bx, tb, bz], Bh = [bx, hb, bz], Ah = [ax, ha, az];
        const su = function (a, b, c) {
          return P.tex ? [a[0] / mp + a[2] / mp, a[1] / mp, b[0] / mp + b[2] / mp, b[1] / mp, c[0] / mp + c[2] / mp,
            c[1] / mp] : undefined;
        };
        const cp = ombreDe(P.col, P.tex, 0);
        if (Math.abs(ha - ta) > 0.01) lp.tri(A, B, Ah, nn, cp, su(A, B, Ah));
        if (Math.abs(hb - tb) > 0.01) lp.tri(B, Bh, Ah, nn, cp, su(B, Bh, Ah));
      }
    }
    return (lot.p.length + (lp !== lot ? lp.p.length : 0) - avant) / 9;
  }

  // Bande verticale d'un débouché entre A et B ([x, z] m), de [basA, hautA] à [basB, hautB], normale `nn`, dans le
  // lot des pans `P` ({ lot, col, tex, motif }). → false si elle est nulle.
  function _bandeDebouche(P, A, B, basA, hautA, basB, hautB, nn) {
    if (hautA - basA < DEBOUCHE.eps && hautB - basB < DEBOUCHE.eps) return false;
    const mp = P.motif || REMBLAIS.m, cp = P.tex ? P.col
      : { r: P.col.r * MASSE.ombreMin, g: P.col.g * MASSE.ombreMin, b: P.col.b * MASSE.ombreMin };
    const su = function (a, q, c) {
      return P.tex ? [a[0] / mp + a[2] / mp, a[1] / mp, q[0] / mp + q[2] / mp, q[1] / mp, c[0] / mp + c[2] / mp,
        c[1] / mp] : undefined;
    };
    const A0 = [A[0], basA, A[1]], B0 = [B[0], basB, B[1]], B1 = [B[0], Math.max(basB, hautB), B[1]];
    const A1 = [A[0], Math.max(basA, hautA), A[1]];
    P.lot.tri(A0, B0, A1, nn, cp, su(A0, B0, A1));
    P.lot.tri(B0, B1, A1, nn, cp, su(B0, B1, A1));
    return true;
  }

  // Bas de la roche du plancher d'un débouché `m` (m, repère du contexte) : le plafond du niveau du dessous, ou entre
  // deux niveaux entremêlés la face du dessous de la dalle (contrat de la dalle : la tranche du percement). Sous lui,
  // au-dessus d'une eau, les parois du puits (vue3dEau.js > _cielEau).
  function _toitDebouche(m) {
    const d = m.debouche, b = m.decale, ciel = Math.min(b, b - d.D + d.hDessous);
    return Math.min(ciel, b - _epDalleEntre(d.niveau, d.D, d.hDessous));
  }

  // Bords d'un sol abaissé qui débouche (contrat : DEBOUCHE), par morceaux de `pas` m, dans le lot des pans `P`
  // ({ lot, col, tex, motif }). Repère du contexte : b = sol du niveau de la zone (m.decale), fond = b − D (sol du
  // niveau du dessous), ciel = fond + sa hauteur. Par morceau, la classe de la case juste dedans et son sol s :
  //   borgne : paroi [s, b], le bord d'un sol abaissé ordinaire ;
  //   percée : roche [max(toit, s), b], le plancher traversé, toujours (toit : le plafond du dessous, ou entre deux
  //            niveaux entremêlés la face du dessous de la dalle, b − son épaisseur : contrat de la dalle, la tranche
  //            du percement) ; tranche [s, toit] seulement là où le niveau du dessous n'a PAS de vide juste dehors
  //            (la limite de son vide : sa propre règle du pas y arrête) ; flanc [fond, s], le corps de la pente vu du
  //            niveau du dessous.
  // Relevé dans e.pansDebouche ({ roche, tranche, ouverts, flanc, marches, percees, borgnes }), lu par
  // etat().debouches.
  function _pansDebouche(P, m, pas, solCase) {
    const e = _e, d = m.debouche, b = m.decale, fond = b - d.D, ciel = Math.min(b, fond + d.hDessous);
    const toit = _toitDebouche(m);
    const V = m.perces.V, R = e.pansDebouche;
    for (let i = 0; i < m.ring.length; i++) {
      const p = m.ring[i], q = m.ring[(i + 1) % m.ring.length];
      const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      const k = Math.max(1, Math.ceil(l / pas)), n = [-dz / l, 0, dx / l];   // vers l'intérieur (sens positif)
      for (let j = 0; j < k; j++) {
        const A = [p[0] + dx * j / k, p[1] + dz * j / k], B = [p[0] + dx * (j + 1) / k, p[1] + dz * (j + 1) / k];
        const mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2;
        const perce = _perce(m.perces, mx + n[0] * DEBOUCHE.sonde, mz + n[2] * DEBOUCHE.sonde);
        const sa = Math.min(b, solCase(perce, A[0], A[1])), sb = Math.min(b, solCase(perce, B[0], B[1]));
        if (!perce) {
          if (_bandeDebouche(P, A, B, sa, b, sb, b, n)) R.roche++;
          continue;
        }
        if (_bandeDebouche(P, A, B, Math.max(toit, sa), b, Math.max(toit, sb), b, n)) R.roche++;
        const ox = mx - n[0] * DEBOUCHE.sonde, oz = mz - n[2] * DEBOUCHE.sonde;
        if (V.partout || V.vide(ox * e.sc, oz * e.sc)) {
          if (toit - Math.min(sa, sb) > DEBOUCHE.eps) R.ouverts++;
        } else if (_bandeDebouche(P, A, B, sa, toit, sb, toit, n)) R.tranche++;
        if (_bandeDebouche(P, A, B, fond, Math.min(sa, ciel), fond, Math.min(sb, ciel), [-n[0], 0, -n[2]])) R.flanc++;
      }
    }
  }

  // Masse au sol `z` dessinée dans la tuile : texturée (🧱 : lot du remblais, terre et cailloux) ou à la couleur de la
  // légende (aplat). Compte ses triangles (checkup, mesure de perf : e.trianglesMasses).
  // ⚠️ contrat (décision produit) : un sol abaissé est un creusement dans la roche, pas un tas : son fond et son talus
  // prennent le sol de pierre du niveau (`lotCreux`, matériau des sols des galeries sans gabarit : _matsPente, même
  // carte et même grain HD, coordonnées en mètres / SOL.m comme les dalles) ; 🧱 coupé, la couleur de ce sol.
  // ⚠️ contrat (décision produit) : le remblai (part positive), 🧱 allumé, a ses surfaces de MARCHE (dessus, rampes) en
  // sol damé du niveau un peu plus foncé (`lotDessus`, matériau _matsPente().solMasse : la même carte, grain HD suivi,
  // assombri de MASSE_SOL_SOMBRE) ; ses FRONTS verticaux gardent terre et cailloux (la coupe du remblai, `lotTex`).
  // 🧱 coupé : la couleur de la légende, ombrée selon la pente (le sol du niveau est noir en aplat).
  // Masse NON EXPLOITÉE (styleResolver.js > ktaMasseNonExploitee, la règle unique) : la roche laissée en place, pas un
  // remblai. ⚠️ contrat (décision produit) : seul l'aspect change, et seulement 🧱 allumé (dessus et rampes au sol
  // normal du niveau, fronts en roche des piliers) ; 🧱 coupé, la couleur de la légende comme tout objet 3D hors POI,
  // donc l'aspect du remblai. Pente, montée, chute, vide et itinéraire sont ceux du remblai.
  function _masseNonExploitee(z) {
    return typeof window.ktaMasseNonExploitee === "function" && !!window.ktaMasseNonExploitee(z);
  }

  function _masseSol(lotTex, lotUni, z, trous, lotCreux, lotDessus, lotRoche) {
    const e = _e, t0 = performance.now(), m = _masseDe(z);
    if (!m) return;
    // Sol abaissé : le sol du niveau (ou du voisin construit) est troué sur le contour, comme la bouche d'un puits.
    if (m.H < 0 && !m.debouche && trous) {
      const bit = (e.bitsPlans || { sol: GABARIT.sol }).sol;
      _dessus(trous[bit] || (trous[bit] = new Lot()), m.ring, 0, BLANC);
    }
    // Débouché (contrat : DEBOUCHE) : le sol du niveau de la zone est ouvert sur tout le contour ; le plafond et le
    // sol du niveau du dessous (le fond de la masse le remplace) seulement sur les cases percées. Emprunté : le
    // contexte est le niveau du dessous.
    if (m.debouche && trous) {
      const d = m.debouche, ici = e.bitsPlans || { sol: GABARIT.sol, plafond: GABARIT.plafond };
      const trou = function (bit, y, polys) {
        if (!bit) return;
        const lot = trous[bit] || (trous[bit] = new Lot());
        polys.forEach(function (poly) { _dessus(lot, poly, y, BLANC); });
      };
      const autre = _bitsPlansDe(d.autre), perces = _polysPerces(m.perces);
      // Face du dessous de la dalle sous le sol de la zone (contrat de la dalle : percement), à sa hauteur.
      const ep = _epDalleEntre(d.niveau, d.D, d.hDessous);
      const face = function (bit, y) {
        if (!(ep > 0) || (bit !== GABARIT.sol && bit !== GABARIT.vSolHaut)) return;
        trou("d" + bit, y - ep, [m.ring]);
      };
      // 🩸 Le plafond du dessous n'est pas percé quand il passe au-dessus de celui de la zone (le niveau de la zone
      // tient tout entier dans la hauteur du dessous) : c'est lui qui ferme le dessus du trou (union des vides : le
      // plafond de la zone n'y est pas dessiné) ; le percer ouvrait le noir.
      const plafondDessous = d.hDessous - d.D <= d.hNiveau + 1e-6;
      if (m.decale) {
        if (plafondDessous) trou(ici.plafond, e.hauteur, perces);
        trou(ici.sol, 0, perces);
        if (autre) { trou(autre.sol, m.decale, [m.ring]); face(autre.sol, m.decale); }
      } else {
        trou(ici.sol, 0, [m.ring]);
        face(ici.sol, 0);
        if (autre) {
          if (plafondDessous) trou(autre.plafond, -d.D + d.hDessous, perces);
          trou(autre.sol, -d.D, perces);
        }
      }
      e.debouchesDessines = (e.debouchesDessines || 0) + 1;
    }
    const tex = e.textures === true, roche = m.H > 0 && _masseNonExploitee(z);
    let n;
    if (m.H < 0 && lotCreux) n = _maillageMasse(lotCreux, m, BLANC, true, SOL.m);
    else if (roche && tex && lotCreux && lotRoche) {
      // Non exploitée, 🧱 : dessus au sol normal du niveau (lot du sol des pentes), fronts en roche des piliers.
      n = _maillageMasse(lotCreux, m, BLANC, true, SOL.m, { lot: lotRoche, col: BLANC, tex: true, motif: ROCHE.m });
    } else if (tex && lotDessus) {
      n = _maillageMasse(lotDessus, m, BLANC, true, SOL.m, { lot: lotTex, col: BLANC, tex: true, motif: REMBLAIS.m });
    } else n = _maillageMasse(tex ? lotTex : lotUni, m, tex ? BLANC : _couleur("zones", "masse-sol", "fillColor"), tex);
    e.trianglesMasses = (e.trianglesMasses || 0) + n;
    e.trianglesMasseMax = Math.max(e.trianglesMasseMax || 0, n);
    // Ce que le checkup lit (etat().masses.aspect) : lot du dessus et des fronts de chaque masse dessinée.
    if (z.uid && !e.dyContexte) {
      e.masseAspect = e.masseAspect || {};
      e.masseAspect[z.uid] = m.H < 0 ? { dessus: "sol", fronts: "sol" }
        : roche && tex ? { dessus: "sol", fronts: "roche" }
          : (tex ? (lotDessus ? { dessus: "solMasse", fronts: "remblais" } : { dessus: "remblais", fronts: "remblais" })
            : { dessus: "uni", fronts: "uni" });
    }
    e.msMasses = (e.msMasses || 0) + performance.now() - t0;
  }

  // Au-delà du milieu d'une galerie inclinée (libre, hauteur d'yeux) : la scène passe au niveau d'en face, à la même
  // place, sans fondu ni geste (contrat ci-dessus). Le niveau est tenu comme après 🪜 (niveauLibre). → true si basculé.
  function _suivrePente() {
    const e = _e;
    if (e.mode !== "libre" || e.geste || e.vue === "plongee" || !Number.isInteger(e.niveau)) return false;
    const q = _surPente(e.pos.x / e.sc, e.pos.y / e.sc, 0);
    if (!q || q.s <= q.p.tot / 2 + Math.min(PENTE.hyst, q.p.tot / 4)) return false;
    const cfg = window.APP_CONFIG || {};
    e.niveauLibre = q.p.autre;
    e.actifVu = Number.isInteger(cfg.activeLevel) ? cfg.activeLevel : 0;
    e.changementsNiveau++;
    e.pentesFranchies++;
    console.log("[Vue3D] galerie inclinée : passage au niveau " + q.p.autre);
    _reindexer();
    _majPassage();
    _annoncerNiveau();
    e.sale = true;
    return true;
  }

  // Sol abaissé qui débouche (contrat : DEBOUCHE) : les pieds passés sous d.bascule (plus DEBOUCHE.hyst), la scène
  // passe au niveau d'en face, à la même place, sans fondu ni geste ; jamais pendant une chute (elle finit dans son
  // repère). Le niveau est tenu comme après 🪜 (niveauLibre). Arrivé au niveau du dessous, une place que sa règle
  // jugerait coincée (bord d'une case percée) est ramenée au point libre le plus proche. → true si basculé.
  function _suivreDebouche() {
    const e = _e;
    if (e.mode !== "libre" || e.geste || e.vue === "plongee" || !Number.isInteger(e.niveau) || _enChute()) return false;
    const m = _basculeDebouche(e.pos.x / e.sc, e.pos.y / e.sc);
    if (!m) return false;
    const d = m.debouche;
    // 🩸 Hauteur de la caméra seulement si elle a été posée à ce niveau (vue3dDeplacement.js > _placerCamera,
    // e.cameraNiveau) : arrivé dans le trou sans bord libre (colimaçon gravi à pied, _suivreColimacon ; ailleurs,
    // posé au bord : vue3dDeplacement.js > _arriveeHorsTrou), la bascule tombe à l'image qui suit, caméra encore au
    // niveau quitté ; son plongeon partait alors du plafond du dessous, voire de la dalle.
    const descend = !m.decale;
    const yOeil = e.camera && e.cameraNiveau === e.niveau ? e.camera.position.y : null;
    const cfg = window.APP_CONFIG || {};
    e.niveauLibre = d.autre;
    e.actifVu = Number.isInteger(cfg.activeLevel) ? cfg.activeLevel : 0;
    e.changementsNiveau++;
    e.debouchesFranchis = (e.debouchesFranchis || 0) + 1;
    console.log("[Vue3D] sol abaissé qui débouche : passage au niveau " + d.autre);
    _reindexer();
    if (descend) {
      _degager();
      // Tombé dans une eau du niveau du dessous : la caméra part d'où elle était (repère du dessous : plus haut du
      // dénivelé) et plonge (vue3dEau.js > _plongerDansEau) ; posée d'un coup à sa hauteur dans l'eau, elle sautait.
      if (yOeil !== null) _plongerDansEau(yOeil + d.D);
    }
    _majPassage();
    _annoncerNiveau();
    e.sale = true;
    return true;
  }

  // Débouché dont la place (x, z m) a les pieds au-delà de d.bascule (plus DEBOUCHE.hyst), hors d'une galerie
  // inclinée : la scène y passerait au niveau d'en face (_suivreDebouche). → la masse, ou null.
  function _basculeDebouche(x, z) {
    if (_surPente(x, z, 0)) return null;
    const m = _masseDebouche(x, z);
    if (!m) return null;
    const d = m.debouche, s = _solMasseDe(m, x, z) - m.decale, hy = Math.min(DEBOUCHE.hyst, d.D / 8);
    // s : sol dans le repère du niveau de la zone (0 en haut, −D au fond).
    return (m.decale ? s <= -d.bascule + hy : s >= -d.bascule - hy) ? null : m;
  }

  // Colimaçon gravi ou descendu à pied (contrat : COLIMACON) : les pieds passés au-delà du seuil de la volée, la scène
  // passe au niveau qu'elle relie, sans fondu ni geste. Le niveau d'en face dessine la même vis de son côté (même
  // nombre de marches, même angle), tournée d'un nombre entier de quarts de tour : la place et le cap sont reportés
  // sur elle, la caméra ne saute pas. Seuil : l'œil à mi-épaisseur de la roche entre les deux niveaux (dans la cage
  // fermée, où les deux scènes dessinent la même chose) ; niveaux entremêlés : la mi-hauteur de la volée. Sans vis
  // superposable en face (volume absent) : l'arrivée d'un passage 🪜 (raccord validé, sinon le POI ; _degager,
  // _capArrivee). Arrivée dans le trou d'un sol abaissé qui débouche : posée au bord (_palierDansTrou). Le niveau est
  // tenu comme après 🪜 (niveauLibre). → true si basculé (ou posé au bord).
  function _suivreColimacon() {
    const e = _e, c = _surColimacon(), C = COLIMACON;
    if (!c || e.geste || !Number.isInteger(e.niveau)) return false;
    if (_palierDansTrou(c)) return true;
    const v = c.v, H = _heliceDe(v), seuil = _seuilVolee;
    let vers = null, f = null, sens = 0;
    if (H.haut && H.nHaut !== null && c.y > H.pied + seuil(H.haut, e.hauteur - H.pied) + C.hyst) {
      vers = H.nHaut; f = H.haut; sens = 1;
    }
    else if (H.bas && H.nBas !== null && c.y < -H.bas.H + seuil(H.bas, H.hBas) - C.hyst) {
      vers = H.nBas; f = H.bas; sens = -1;
    }
    if (vers === null) return false;
    const q = _dansCage(v, e.pos.x / e.sc, e.pos.y / e.sc), src = v.point, cfg = window.APP_CONFIG || {};
    const cible = ((e.passages || []).filter(function (p) { return _memePoi(p.poi, src); })[0] || { cibles: [] })
      .cibles.filter(function (o) { return o.niveau === vers; })[0] || null;
    e.niveauLibre = vers;
    e.actifVu = Number.isInteger(cfg.activeLevel) ? cfg.activeLevel : 0;
    e.changementsNiveau++;
    e.colimaconsFranchis = (e.colimaconsFranchis || 0) + 1;
    console.log("[Vue3D] escalier en colimaçon : passage au niveau " + vers);
    _reindexer();
    const w = (e.volPassages || []).filter(function (o) {
      return o.forme === "escalier" && !Number.isInteger(o.traverse) && _memePoi(o.point, src);
    })[0] || null;
    const g = w ? (sens > 0 ? _heliceDe(w).bas : _heliceDe(w).haut) : null;
    e.colimaconArrivee = null;
    if (g && g.n === f.n && Math.abs(g.delta - f.delta) < 1e-9 && Math.abs(w.a - v.a) < 1e-6) {
      // Monter : la vis d'en face est celle-ci tournée de −quarts de tour autour de son axe ; descendre : +quarts.
      const rot = -sens * f.quarts * Math.PI / 2, ca = Math.cos(rot), sa = Math.sin(rot);
      const s2 = q.s * ca - q.t * sa, t2 = q.s * sa + q.t * ca, ux = Math.cos(w.dir || 0), uz = Math.sin(w.dir || 0);
      const x = w.cx + ux * s2 - uz * t2, z = w.cz + uz * s2 + ux * t2;
      e.pos.x = x * e.sc; e.pos.y = z * e.sc;
      e.cap = ((e.cap + ((w.dir || 0) - (v.dir || 0) + rot) * 180 / Math.PI) % 360 + 360) % 360;
      // Hauteur des pieds dans le repère d'arrivée : le palier d'en face est au pied de la vis qui monte (_heliceDe).
      _tenirColimacon(w, _solColimacon(w, x, z, sens > 0 ? c.y - H.pied - f.H : c.y + f.H + _heliceDe(w).pied));
      // Son palier d'arrivée, une fois atteint, est jugé comme l'arrivée d'un 🪜 (_palierDansTrou).
      if (!w.aCiel) e.colimaconArrivee = { point: src, niveau: vers };
    } else {
      if (cible && Number.isFinite(cible.x) && Number.isFinite(cible.y)) { e.pos.x = cible.x; e.pos.y = cible.y; }
      e.esc = null;
      _degager();
      const bord = _arriveeHorsTrou(_horsCage);
      e.cap = _capArrivee(bord || undefined);
    }
    e.aBouge = true; e.libreBouge = true;
    _majPassage();
    _annoncerNiveau();
    e.sale = true;
    return true;
  }

  // Seuil de bascule d'une volée `f` (m au-dessus de son pied), sous un niveau de `hDessous` m (contrat ci-dessus) :
  // l'œil à mi-épaisseur de la roche entre les deux niveaux, la mi-hauteur de la volée s'ils sont entremêlés.
  function _seuilVolee(f, hDessous) {
    const C = COLIMACON;
    if (f.H < 4 * C.hyst) return f.H / 2;
    const y = f.H > hDessous ? (hDessous + f.H) / 2 - _e.oeil : f.H / 2;
    return Math.max(2 * C.hyst, Math.min(f.H - 2 * C.hyst, y));
  }

  // ⚠️ contrat : ARRIVÉE HORS DU TROU, la règle du 🪜 (vue3dDeplacement.js > _arriveeHorsTrou), pour un colimaçon
  // gravi à pied dont l'arrivée tombe dans la partie percée d'un sol abaissé qui débouche : sans vis en face, le
  // raccord, dès la bascule (_suivreColimacon) ; avec elle, son palier d'arrivée, une fois atteint (on y restait
  // au milieu du vide, sans pouvoir en descendre) — posé debout au bord libre le plus proche, hors de toute cage
  // d'escalier (_horsCage : sinon au-dessus de la vis, au niveau du sol), dos au trou (_capArrivee). Escalier à ciel
  // ouvert (aCiel) : son palier est au bord par construction, rien ne change. Aucun bord libre : l'arrivée reste où
  // elle est. → true si la place a été posée au bord.
  function _palierDansTrou(c) {
    const e = _e, a = e.colimaconArrivee;
    if (!a || c.k !== 0 || a.niveau !== e.niveau || !_memePoi(a.point, c.v.point)) return false;
    // Le palier peut être à cheval sur le bord : jugé à chaque place tenue, jusqu'à celle qui est dans le trou.
    const bord = _arriveeHorsTrou(_horsCage);
    if (bord === null) return false;
    e.colimaconArrivee = null;
    if (!bord) return false;
    e.esc = null;
    e.cap = _capArrivee(bord);
    e.aBouge = true; e.libreBouge = true;
    _majPassage();
    e.sale = true;
    return true;
  }

  function _horsCage(px, py) { return !_colimaconEn(px / _e.sc, py / _e.sc); }

  // Même POI (objets relus à chaque scène : identifiant stable, sinon la place et le tag).
  function _memePoi(a, b) {
    a = a && a._v3dJonction || a; b = b && b._v3dJonction || b;
    if (a === b) return !!a;
    if (!a || !b) return false;
    if (a.uid || b.uid) return a.uid === b.uid;
    return a.x === b.x && a.y === b.y && _premierTag(a) === _premierTag(b);
  }

  function _estLigne(type) {
    if (typeof window.isStructurePolylineType === "function") return window.isStructurePolylineType(type);
    return type === "mur-ligne" || type === "front-1" || type === "front-2" || type === "arc";
  }

  // Couleur du canon (aplat, couleur choisie par l'utilisateur comprise) → THREE.Color, en cache par clé.
  function _couleur(cat, cle, champ) {
    const k = cat + "|" + cle + "|" + (champ || "");
    let c = _e.couleurs.get(k);
    if (c) return c;
    let hex = null;
    if (champ && typeof window.ktaResolveStyle === "function") {
      const s = window.ktaResolveStyle(cat, cle, { flat: true });
      hex = s && s[champ];
    }
    if (!hex && typeof window.ktaSwatchColor === "function") hex = window.ktaSwatchColor(cat, cle);
    c = new THREE.Color();
    try { c.setStyle(hex || "#888888"); } catch (err) { c.set(0x888888); }
    _e.couleurs.set(k, c);
    return c;
  }

  // ── Index des tuiles : chaque objet va dans la tuile de son centre ; la tuile retient l'emprise réelle ──────

  function _indexer(d, sc, taille) {
    const tuiles = new Map();
    const range = function (ix, iz) {
      const k = ix + "," + iz;
      let t = tuiles.get(k);
      if (!t) {
        t = { cle: k, s: [], z: [], r: [], p: [], g: [], a: [], x0: Infinity, z0: Infinity, x1: -Infinity,
          z1: -Infinity, obj: null, parois: null };
        tuiles.set(k, t);
      }
      return t;
    };
    const emprise = function (t, pts) {
      for (let i = 0; i < pts.length; i++) {
        const x = pts[i].x / sc, z = pts[i].y / sc;
        if (x < t.x0) t.x0 = x; if (x > t.x1) t.x1 = x;
        if (z < t.z0) t.z0 = z; if (z > t.z1) t.z1 = z;
      }
    };
    const centre = function (pts) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x;
        if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
      }
      return [(x0 + x1) / 2 / sc, (y0 + y1) / 2 / sc];
    };
    const cle = function (x, z) { return taille ? [Math.floor(x / taille), Math.floor(z / taille)] : [0, 0]; };
    const objets = function (liste, champ) {
      for (let i = 0; i < liste.length; i++) {
        const o = liste[i];
        if (o.points.length < 2) continue;
        const c = centre(o.points), k = cle(c[0], c[1]);
        const t = range(k[0], k[1]);
        t[champ].push(o);
        emprise(t, o.points);
      }
    };
    // Galerie : d.galerie ; mixte : d.mixte (structures ET pièces des tubes, tracés en rubans au sol). Galerie : des
    // structures, les arcs de soutènement seuls (_arcSoutenement, paroi à paroi de la galerie dessinée).
    const g = d.galerie, m = g || d.mixte;
    objets(g ? d.structures.filter(function (s) { return s.type === "arc"; }) : d.structures, "s");
    objets(d.zones, "z");
    // Pièces de l'emprise à la tuile de leur centre ; galerie : axes (liseré) aussi, et parmi les tracés seul
    // l'itinéraire reste un ruban.
    if (m) {
      for (let i = 0; i < m.pieces.length; i++) {
        const P = m.pieces[i], k = cle((P.x0 + P.x1) / 2 / sc, (P.y0 + P.y1) / 2 / sc), t = range(k[0], k[1]);
        t.g.push(i);
        emprise(t, [{ x: P.x0, y: P.y0 }, { x: P.x1, y: P.y1 }]);
      }
    }
    if (g) {
      for (let i = 0; i < m.aretes.length; i++) {
        const r = m.aretes[i], k = cle((r.ax + r.bx) / 2 / sc, (r.ay + r.by) / 2 / sc);
        range(k[0], k[1]).a.push(i);
      }
    }
    // Tracés : par segment (un tracé traverse tout le plan).
    for (let i = 0; i < d.roads.length; i++) {
      const r = d.roads[i], pts = r.points;
      // Jonctions jamais dessinées (décision produit) : le passage de niveau passe par 🪜 (_passages).
      if (r.type === "jonction") continue;
      if (g && r.type !== "itinerary") continue;
      for (let j = 0; j + 1 < pts.length; j++) {
        const a = pts[j], b = pts[j + 1];
        if (!a || !b) continue;
        const k = cle((a.x + b.x) / 2 / sc, (a.y + b.y) / 2 / sc);
        const t = range(k[0], k[1]);
        const seg = { type: r.type, a: a, b: b, s0: r.abscisses ? r.abscisses[j] : 0 };
        if (r.alternative) seg.alternative = true;
        t.r.push(seg);
        emprise(t, [a, b]);
      }
    }
    for (let i = 0; i < d.points.length; i++) {
      const p = d.points[i], k = cle(p.x / sc, p.y / sc);
      const t = range(k[0], k[1]);
      t.p.push(p);
      emprise(t, [p]);
    }
    return tuiles;
  }

  // Contenu de chaque tuile du plan (t.contenu = { cles, boites }) : une clé par objet, segment, pièce et arête qu'elle
  // dessine, avec son emprise (liste de boîtes m [x0, z0, x1, z1] : une par segment d'une structure en ligne, qui peut
  // traverser le plan). Lu par _reprendreTuiles : même contenu = même géométrie, et les entrées apparues ou disparues
  // entre deux index (_boitesChangees) disent où la scène a changé.
  // ⚠️ contrat : la clé dit tout ce que la tuile lit d'un objet qui peut changer sans que les données changent (filtre
  // du liseré en galerie) ; la donnée elle-même est gardée par l'empreinte (_majDonnees), jamais reprise si elle a bougé.
  function _contenuTuiles(tuiles, m, sc) {
    const pts = function (o) {
      const l = o.points, a = l[0], b = l[l.length - 1];
      return (o.uid || "") + "|" + o.type + "|" + o.level + "|" + l.length + "|" + a.x + "," + a.y + "|" + b.x + "," +
        b.y + (o._v3dDedans ? "|d" : "");
    };
    const boite = function (l) {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let i = 0; i < l.length; i++) {
        const q = l[i];
        if (!q) continue;
        x0 = Math.min(x0, q.x / sc); x1 = Math.max(x1, q.x / sc);
        z0 = Math.min(z0, q.y / sc); z1 = Math.max(z1, q.y / sc);
      }
      return [x0, z0, x1, z1];
    };
    tuiles.forEach(function (t) {
      if (t.iti) return;
      const cles = [], boites = [];
      t.s.forEach(function (o) {
        cles.push("s|" + pts(o));
        if (!_estLigne(o.type)) { boites.push([boite(o.points)]); return; }
        const l = [];
        for (let i = 0; i + 1 < o.points.length; i++) l.push(boite([o.points[i], o.points[i + 1]]));
        boites.push(l.length ? l : [boite(o.points)]);
      });
      t.z.forEach(function (o) { cles.push("z|" + pts(o)); boites.push([boite(o.points)]); });
      t.r.forEach(function (r) {
        cles.push("r|" + r.type + "|" + r.a.x + "," + r.a.y + "|" + r.b.x + "," + r.b.y + "|" + r.s0);
        boites.push([boite([r.a, r.b])]);
      });
      t.p.forEach(function (p) {
        cles.push("p|" + (p.uid || "") + "|" + _premierTag(p) + "|" + p.x + "," + p.y + "|" + p.level + "|" +
          (p.nom || ""));
        boites.push([boite([p])]);
      });
      t.g.forEach(function (i) {
        const P = m.pieces[i];
        cles.push("g|" + i);
        boites.push([[P.x0 / sc, P.y0 / sc, P.x1 / sc, P.y1 / sc]]);
      });
      t.a.forEach(function (i) {
        const r = m.aretes[i];
        cles.push("a|" + i + "|" + (_typeTraceMontre(r.type) ? 1 : 0));
        boites.push([boite([{ x: r.ax, y: r.ay }, { x: r.bx, y: r.by }])]);
      });
      t.contenu = { cles: cles, boites: boites };
    });
  }

  // Segment d'itinéraire du niveau de la scène (chevrons) : chaque point du chemin porte son niveau (pathfinder.js >
  // computeRoute), sinon celui du tracé (0 par défaut), la règle du ruban (_collecter).
  function _segmentDuNiveau(road, a, b, niveau) {
    if (niveau === null) return true;
    const defaut = Number.isInteger(road.level) ? road.level : 0;
    return (Number.isInteger(a.level) ? a.level : defaut) === niveau &&
      (Number.isInteger(b.level) ? b.level : defaut) === niveau;
  }

  // ── Géométrie : triangles non indexés, normales int8, couleurs uint8 (18 octets par sommet) ───────────

  function Lot() { this.p = []; this.n = []; this.c = []; this.uv = []; }

  const BLANC = { r: 1, g: 1, b: 1 };

  // Triangle orienté vers `n` (l'ordre des sommets est corrigé au besoin : face avant = côté de la normale).
  // `uv` facultatif : [ua, va, ub, vb, uc, vc] (lots texturés : sol, plafond, parois du mode galerie). `col` : une
  // couleur { r, g, b }, ou une par sommet [ca, cb, cc] (surface de l'eau fondue au bord commun : vue3dEau.js).
  Lot.prototype.tri = function (a, b, c, n, col, uv) {
    if (Array.isArray(col)) {
      const i0 = this.c.length;
      this.tri(a, b, c, n, col[0], uv);
      // Ordre des sommets posés : a, puis b et c échangés si le triangle a été retourné (même test que ci-dessous).
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const inv = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0;
      const s = [col[0], inv ? col[2] : col[1], inv ? col[1] : col[2]];
      for (let i = 0; i < 3; i++) {
        this.c[i0 + i * 3] = Math.round(s[i].r * 255);
        this.c[i0 + i * 3 + 1] = Math.round(s[i].g * 255);
        this.c[i0 + i * 3 + 2] = Math.round(s[i].b * 255);
      }
      return;
    }
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    const inverse = cx * n[0] + cy * n[1] + cz * n[2] < 0;
    if (inverse) { const t = b; b = c; c = t; }
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    if (uv) {
      if (inverse) this.uv.push(uv[0], uv[1], uv[4], uv[5], uv[2], uv[3]);
      else this.uv.push(uv[0], uv[1], uv[2], uv[3], uv[4], uv[5]);
    }
    const nx = Math.round(n[0] * 127), ny = Math.round(n[1] * 127), nz = Math.round(n[2] * 127);
    const r = Math.round(col.r * 255), g = Math.round(col.g * 255), bl = Math.round(col.b * 255);
    for (let i = 0; i < 3; i++) { this.n.push(nx, ny, nz); this.c.push(r, g, bl); }
  };

  Lot.prototype.quad = function (a, b, c, d, n, col, uv) {
    this.tri(a, b, c, n, col, uv && [uv[0], uv[1], uv[2], uv[3], uv[4], uv[5]]);
    this.tri(a, c, d, n, col, uv && [uv[0], uv[1], uv[4], uv[5], uv[6], uv[7]]);
  };

  // Quadrilatère en dégradé : `col` × k0 sur l'arête a-b, × k1 sur l'arête d-c (ombre de contact, _faceOmbree).
  Lot.prototype.quadDegrade = function (a, b, c, d, n, col, k0, k1, uv) {
    const i0 = this.c.length, p0 = this.p.length;
    this.quad(a, b, c, d, n, col, uv);
    // Chaque sommet écrit reçoit le facteur de son arête : il est sur a-b s'il a la hauteur de a.
    for (let i = 0; i < 6; i++) {
      const k = Math.abs(this.p[p0 + i * 3 + 1] - a[1]) < Math.abs(this.p[p0 + i * 3 + 1] - d[1]) ? k0 : k1;
      for (let j = 0; j < 3; j++) this.c[i0 + i * 3 + j] = Math.round(this.c[i0 + i * 3 + j] * k);
    }
  };

  // Lot coupé à la tranche y0 ≤ y ≤ y1 (m ; ±Infinity : pas de coupe de ce côté) : chaque triangle rogné aux deux
  // plans (coordonnées de texture interpolées), sa normale et sa couleur gardées, le sens des sommets aussi.
  // Volumes de passage d'un niveau voisin tronqués à ce qui est montré (_volumesVoisin).
  Lot.prototype.couper = function (y0, y1) {
    const out = new Lot(), p = this.p, uv = this.uv, avecUv = uv.length > 0;
    const rogner = function (poly, y, sens) {
      if (!Number.isFinite(y)) return poly;
      const r = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], da = sens * (a[1] - y), db = sens * (b[1] - y);
        if (da >= 0) r.push(a);
        if ((da >= 0) !== (db >= 0)) {
          const k = da / (da - db);
          r.push(a.map(function (v, j) { return v + (b[j] - v) * k; }));
        }
      }
      return r;
    };
    for (let t = 0; t < p.length / 9; t++) {
      let poly = [];
      for (let k = 0; k < 3; k++) {
        const i = t * 3 + k;
        poly.push([p[i * 3], p[i * 3 + 1], p[i * 3 + 2], avecUv ? uv[i * 2] : 0, avecUv ? uv[i * 2 + 1] : 0]);
      }
      poly = rogner(rogner(poly, y0, 1), y1, -1);
      for (let k = 1; k + 1 < poly.length; k++) {
        [poly[0], poly[k], poly[k + 1]].forEach(function (q) {
          out.p.push(q[0], q[1], q[2]);
          if (avecUv) out.uv.push(q[3], q[4]);
          out.n.push(this.n[t * 9], this.n[t * 9 + 1], this.n[t * 9 + 2]);
          out.c.push(this.c[t * 9], this.c[t * 9 + 1], this.c[t * 9 + 2]);
        }, this);
      }
    }
    return out;
  };

  // Morceau déjà fait (tableaux typés p, n, c, uv : _murLigneMemo) posé à la suite de ce que le lot contient : copié
  // une seule fois, par geometrie(), à sa place dans l'ordre des triangles. ⚠️ contrat : un lot qui a des morceaux
  // n'est pas vide même si ses tableaux le sont (Lot.plein) ; couper() ne les lit pas (lots des volumes seulement).
  Lot.prototype.ajouterMorceau = function (g) {
    (this.morceaux || (this.morceaux = [])).push({ p: this.p.length, n: this.n.length, c: this.c.length,
      uv: this.uv.length, g: g });
  };

  Lot.prototype.plein = function () { return this.p.length > 0 || !!this.morceaux; };

  // Tableau typé `Type` : le tableau `k` du lot, ses morceaux insérés à leur place.
  Lot.prototype._avecMorceaux = function (k, Type) {
    const src = this[k], M = this.morceaux;
    let n = src.length;
    for (let i = 0; i < M.length; i++) n += M[i].g[k].length;
    const out = new Type(n);
    let de = 0, o = 0;
    for (let i = 0; i < M.length; i++) {
      const at = M[i][k], g = M[i].g[k];
      out.set(src.slice(de, at), o); o += at - de; de = at;
      out.set(g, o); o += g.length;
    }
    out.set(src.slice(de), o);
    return out;
  };

  // Sommets posés depuis `de` (rang du premier dans le lot) tenus pour une maille : `i`, trois rangs par triangle,
  // comptés depuis `de`. Un sommet y sert à tous ses triangles ; le reste du lot garde trois sommets par triangle.
  // ⚠️ contrat : la géométrie porte alors un index, geometry.attributes seul ne dit plus les triangles (V._deplie).
  Lot.prototype.mailler = function (de, i) {
    (this.mailles || (this.mailles = [])).push({ de: de, n: this.p.length / 3 - de, i: i });
  };

  Lot.prototype.triangles = function () {
    return (this.mailles || []).reduce(function (s, q) { return s + (q.i.length - q.n) / 3; }, this.p.length / 9);
  };

  Lot.prototype._index = function (n) {   // n : sommets de la géométrie, morceaux compris
    const M = this.morceaux || [], Q = this.mailles, out = new Uint32Array(Q.reduce(function (s, q) {
      return s + q.i.length - q.n; }, n));
    let v = 0, o = 0, k = 0, dec = 0;
    Q.forEach(function (q) {
      for (; k < M.length && M[k].p / 3 <= q.de; k++) dec += M[k].g.p.length / 3;
      const de = q.de + dec;
      while (v < de) out[o++] = v++;
      for (let j = 0; j < q.i.length; j++) out[o++] = de + q.i[j];
      v = de + q.n;
    });
    while (v < n) out[o++] = v++;
    return out;
  };

  // Géométrie sans index : trois sommets par triangle, pour qui lit ses tableaux (relevés).
  function _deplie(g) { return g.index ? g.toNonIndexed() : g; }

  Lot.prototype.geometrie = function () {
    if (!this.plein()) return null;
    const g = new THREE.BufferGeometry();
    if (this.morceaux) {
      const uv = this._avecMorceaux("uv", Float32Array);
      g.setAttribute("position", new THREE.BufferAttribute(this._avecMorceaux("p", Float32Array), 3));
      g.setAttribute("normal", new THREE.BufferAttribute(this._avecMorceaux("n", Int8Array), 3, true));
      g.setAttribute("color", new THREE.BufferAttribute(this._avecMorceaux("c", Uint8Array), 3, true));
      if (uv.length) g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    } else {
      g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(this.n), 3, true));
      g.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(this.c), 3, true));
      if (this.uv.length) g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    }
    if (this.mailles) g.setIndex(new THREE.BufferAttribute(this._index(g.attributes.position.count), 1));
    g.computeBoundingSphere();
    return g;
  };

  // Contour en mètres, sans doublon de fermeture ; sens rendu positif (aire > 0 en x, z).
  function _anneau(points, sc) {
    const out = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      const x = p.x / sc, z = p.y / sc;
      const der = out[out.length - 1];
      if (der && Math.abs(der[0] - x) < 1e-6 && Math.abs(der[1] - z) < 1e-6) continue;
      out.push([x, z]);
    }
    if (out.length > 2 && Math.abs(out[0][0] - out[out.length - 1][0]) < 1e-6 &&
        Math.abs(out[0][1] - out[out.length - 1][1]) < 1e-6) out.pop();
    let aire = 0;
    for (let i = 0, j = out.length - 1; i < out.length; j = i++) aire += out[j][0] * out[i][1] - out[i][0] * out[j][1];
    if (aire < 0) out.reverse();
    return out;
  }

  // `m` facultatif (m par motif) : coordonnées de texture en projection monde (x, z) / m, sans étirement.
  function _dessus(lot, ring, y, col, m) {
    const v2 = ring.map(function (q) { return new THREE.Vector2(q[0], q[1]); });
    let tris;
    try { tris = THREE.ShapeUtils.triangulateShape(v2, []); } catch (err) { return; }
    const haut = [0, 1, 0];
    for (let i = 0; i < tris.length; i++) {
      const a = ring[tris[i][0]], b = ring[tris[i][1]], c = ring[tris[i][2]];
      lot.tri([a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], haut, col,
        m ? [a[0] / m, a[1] / m, b[0] / m, b[1] / m, c[0] / m, c[1] / m] : undefined);
    }
  }

  // Prisme : faces latérales vers l'extérieur (contour de sens positif), dessus facultatif.
  // `m` facultatif (m par motif) : coordonnées de texture en mètres, u = longueur de contour cumulée depuis `u0` m
  // (l'appareil tourne l'angle sans saut ; tiré de la position du premier sommet si absent : deux piliers voisins
  // ne montrent pas le même dessin), v = hauteur depuis le sol (une assise part toujours du sol), décalée de
  // `lot.dv` motifs si le lot en porte un (mur en pierre de taille : MUR_PIERRE).
  function _prisme(lot, ring, y0, y1, col, dessus, m, u0) {
    if (ring.length < 3) return;
    let s = !m ? 0 : u0 !== undefined ? u0 : _origineMotif(ring, m);
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      const n = [dz / l, 0, -dx / l];
      if (lot.brise && m && l > BRISE.long * m) _faceBrisee(lot, p, q, y0, y1, n, col, m);
      else if (lot.ombre && m) {
        if (lot.brise) _pansReleves().courtes.add(p[0].toFixed(2) + "," + p[1].toFixed(2) + "," + q[0].toFixed(2));
        _faceOmbree(lot, p, q, y0, y1, n, col, s / m, (s + l) / m, m, lot.dv);
      }
      else {
        const dv = lot.dv || 0;
        lot.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], n, col, m ? [s / m,
          y0 / m + dv, (s + l) / m, y0 / m + dv, (s + l) / m, y1 / m + dv, s / m, y1 / m + dv] : undefined);
      }
      s += l;
    }
    if (dessus) _dessus(lot, ring, y1, col, m);
  }

  // Face verticale texturée de p à q (m), de y0 à y1, avec l'ombre de contact du lot (OMBRE_CONTACT ; lot.ombre =
  // { sol, plafond } : hauteurs en m du sol qu'elle touche et du plafond, qui borne la bande au tiers de la hauteur) :
  // découpée à la hauteur où le dégradé du pied s'arrête, teinte par sommet, coordonnées de texture u0..u1 et
  // v = y / mv (inchangées : la texture ne voit pas le découpage). Une face qui ne descend pas dans la bande du pied
  // reste un quadrilatère à pleine teinte.
  // `dv` facultatif (motifs) : décalage de v, pour une face de roche brisée en pans (_faceBrisee).
  function _faceOmbree(lot, p, q, y0, y1, n, col, u0, u1, mv, dv) {
    dv = dv || 0;
    const O = lot.ombre, a = Math.min(OMBRE_CONTACT.haut, (O.plafond - O.sol) / 3), f = OMBRE_CONTACT.force;
    const k = function (y) {
      const d = y - O.sol;
      return d >= a ? 1 : d <= 0 ? f : f + (1 - f) * d / a;
    };
    const ya = O.sol + a, ys = ya > y0 + 1e-4 && ya < y1 - 1e-4 ? [y0, ya, y1] : [y0, y1];
    for (let i = 0; i + 1 < ys.length; i++) {
      const b = ys[i], h = ys[i + 1];
      lot.quadDegrade([p[0], b, p[1]], [q[0], b, q[1]], [q[0], h, q[1]], [p[0], h, p[1]], n, col, k(b), k(h),
        [u0, b / mv + dv, u1, b / mv + dv, u1, h / mv + dv, u0, h / mv + dv]);
    }
  }

  // Longue face de roche (lot.brise, plus de BRISE.long motifs) de p à q : découpée en pans de BRISE.pan motifs de
  // long, chacun à sa propre origine du motif (u et v décalés, sens de u retourné une fois sur deux) — sur un long
  // front, le même groupe de fissures et de stries ne revient plus à pas fixe et à la même hauteur. Tirages
  // dérivés de la position de la face (cm) : les mêmes à chaque reconstruction de tuile, à chaque ouverture et sur
  // chaque appareil. ⚠️ contrat : même géométrie (pans coplanaires jointifs), même matériau ; coût : douze sommets
  // par pan avec l'ombre de contact (six sans), au lieu d'autant pour la face entière.
  // 🩸 Jointure sans saut de nuance : l'origine d'un pan est choisie parmi BRISE.essais tirages, celle dont la
  // colonne de départ a la teinte la plus proche de la colonne où finit le pan d'avant, sur toute la hauteur de la
  // face (_tonRoche) — deux origines prises au hasard se raccordent sur des taches larges différentes, et la
  // jointure se lit comme une ligne verticale. Relevé du checkup : e.pans (face → pans et leurs origines).
  function _faceBrisee(lot, p, q, y0, y1, n, col, m) {
    const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), tir = _pansFace(p, q, y0, y1, m);
    let s = 0;
    for (let i = 0; i < tir.pans.length; i++) {
      const t = tir.pans[i], pan = t[0], u = t[1], dv = t[2], u1 = u + t[3] * pan / m;
      const a = [p[0] + dx * s / l, p[1] + dz * s / l], b = [p[0] + dx * (s + pan) / l, p[1] + dz * (s + pan) / l];
      if (lot.ombre) _faceOmbree(lot, a, b, y0, y1, n, col, u, u1, m, dv);
      else {
        lot.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], n, col,
          [u, y0 / m + dv, u1, y0 / m + dv, u1, y1 / m + dv, u, y1 / m + dv]);
      }
      s += pan;
    }
  }

  // Pans de la face p → q (_tirerPans), relevés pour le checkup.
  function _pansFace(p, q, y0, y1, m) {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const cle = p[0].toFixed(2) + "," + p[1].toFixed(2) + "," + q[0].toFixed(2) + "," + q[1].toFixed(2);
    const T = _tonRoche();
    // Découpage tiré une fois par page et par face exacte (_pansMemo) : le choix des origines (BRISE.essais tirages
    // comparés sur toute la hauteur) faisait l'essentiel du coût d'une tuile ; refaire une tuile (filtre, hauteur,
    // données) rejoue le même découpage, à l'identique.
    const cleMemo = p[0] + "," + p[1] + "," + q[0] + "," + q[1] + "," + y0 + "," + y1 + "," + m + "," + (T ? 1 : 0);
    let tir = _pansMemo.get(cleMemo);
    if (!tir) {
      tir = _tirerPans(cle, l, y0, y1, m, T);
      if (_pansMemo.size >= PANS_MEMO_MAX) _pansMemo.clear();
      _pansMemo.set(cleMemo, tir);
    }
    _pansReleves().longues.set(cle, tir.sig);
    return tir;
  }

  // Pans d'une face de longueur l (m) → { pans: [[longueur m, u, décalage de v, sens]], sig (relevé du checkup) }.
  // ⚠️ contrat : fonction pure de ses arguments (tirages graines par `cle`, teinte T fixée pour la page).
  const PANS_MEMO_MAX = 20000;
  function _tirerPans(cle, l, y0, y1, m, T) {
    const alea = _aleaGraine(_hachage("pan," + cle)), nt = BRISE.ton, sig = [], pans = [];
    const case1 = function (x) { return ((Math.floor(x * nt) % nt) + nt) % nt; };
    // Écart de teinte entre deux colonnes du motif (u, décalage de v), sur la hauteur de la face.
    const ecart = function (ua, va, ub, vb) {
      let d = 0;
      for (let y = y0; y < y1; y += m / nt) {
        d += Math.abs(T[case1(y / m + va) * nt + case1(ua)] - T[case1(y / m + vb) * nt + case1(ub)]);
      }
      return d;
    };
    let fin = null;
    for (let s = 0; s < l - 1e-6;) {
      let pan = (BRISE.pan[0] + alea() * (BRISE.pan[1] - BRISE.pan[0])) * m;
      if (l - s - pan < BRISE.pan[0] * m / 2) pan = l - s;
      let u = 0, dv = 0, sens = 1, mieux = Infinity;
      for (let k = 0; k < (fin && T ? BRISE.essais : 1); k++) {
        const uk = alea(), vk = alea(), sk = alea() < 0.5 ? -1 : 1;
        // Jamais à la hauteur du pan d'avant (à moins de BRISE.haut motif près) : le même dessin reviendrait à côté.
        const dh = fin ? Math.abs(((vk - fin[1]) % 1 + 1.5) % 1 - 0.5) : 1;
        const d = !fin || !T ? 0 : ecart(fin[0], fin[1], uk, vk) + (dh < BRISE.haut ? 1e6 : 0);
        if (d < mieux) { mieux = d; u = uk; dv = vk; sens = sk; }
      }
      const u1 = u + sens * pan / m;
      // Colonne où finit ce pan : la dernière qu'il montre (juste en deçà de u1).
      fin = [u1 - sens * 0.5 / nt, dv];
      sig.push(u.toFixed(4) + "/" + dv.toFixed(4) + "/" + sens + "/" + pan.toFixed(3));
      pans.push([pan, u, dv, sens]);
      s += pan;
    }
    return { pans: pans, sig: sig };
  }

  // Relevé des faces de roche (checkup, KtaVue3D.textures().pans) : longues → leurs pans, courtes laissées entières.
  function _pansReleves() { return _e.pans || (_e.pans = { longues: new Map(), courtes: new Set() }); }

  // Teinte moyenne du motif de la roche par case (BRISE.ton × BRISE.ton, v vers le haut ; somme R + V + B), lue une
  // fois par page sur la carte dessinée — la roche est dessinée ici si elle ne l'est pas encore (_matsTextures).
  // Lue sur le premier dessin fait dans la page (256 px, ou 512 en Textures HD : le même dessin plus fin, des cases
  // à très peu près égales — deux appareils de finesse différente peuvent choisir des origines différentes).
  function _tonRoche() {
    if (_tonMotif) return _tonMotif;
    let d = _appareils.roche || _appareils["roche@" + HD.px];
    if (!d) { _matsTextures(); d = _appareils.roche || _appareils["roche@" + HD.px]; }
    if (!d) return null;
    const cv = d.couleur, n = cv.width, nt = BRISE.ton, c = n / nt, T = new Float32Array(nt * nt);
    const px = cv.getContext("2d").getImageData(0, 0, n, n).data;
    for (let y = 0; y < n; y++) {
      const r = nt - 1 - Math.min(nt - 1, Math.floor(y / c));
      for (let x = 0; x < n; x++) {
        const o = (y * n + x) * 4;
        T[r * nt + Math.min(nt - 1, Math.floor(x / c))] += px[o] + px[o + 1] + px[o + 2];
      }
    }
    for (let i = 0; i < nt * nt; i++) T[i] /= c * c;
    _tonMotif = T;
    return T;
  }

  // Origine du motif sur un contour (m) : tirée de la position de son premier sommet, deux volumes voisins ne montrent
  // pas le même dessin. ⚠️ contrat : la même pour un prisme (_prisme) et pour une structure dessinée par morceaux
  // (vue3dNiveaux.js).
  // Roche redessinée (vue3dRoche.js) : chaque contour a en plus sa plage à lui, ses tirages ne reviennent sur aucun autre.
  function _origineMotif(ring, m) {
    return ((ring[0][0] * 0.37 + ring[0][1] * 0.61) % m + m) % m + (m === ROCHE.m ? _plageRoche(ring[0]) * m : 0);
  }

  // Mur d'épaisseur réelle le long d'une polyligne : un pavé par segment, prolongé d'une demi-épaisseur aux deux
  // bouts pour fermer les angles. `m` : texture comme _prisme, l'appareil suit la longueur parcourue.
  // `etendue` ([y0, y1], facultatif) : morceau pris dans un débouché (_etendueDebouche), ombre de contact à ses
  // bouts.
  function _murLigne(lot, points, sc, ep, h, col, m, etendue) {
    const p0 = points[0], O = lot.ombre;
    let parcouru = m && p0 ? _origineMotif([[p0.x / sc, p0.y / sc]], m) : 0;
    if (etendue && O) lot.ombre = Object.assign({}, O, { sol: etendue[0], plafond: etendue[1] });
    try {
      _pavesLigne(points, sc, ep).forEach(function (q) {
        if (etendue) _prisme(lot, q.ring, etendue[0], etendue[1], col, true, m, m ? parcouru : undefined);
        else _prismePied(lot, q.ring, h, col, true, m, m ? parcouru : undefined);
        parcouru += q.l;
      });
    } finally { lot.ombre = O; }
    if (etendue) _e.piliersDebouche = (_e.piliersDebouche || 0) + 1;
  }

  // Mur en ligne de la structure `s` au pied du niveau (_murLigne sans débouché), sa géométrie gardée pour la vue
  // ouverte (e.lignesMemo) : une structure en ligne peut traverser tout le plan, sa tuile est refaite à presque chaque
  // filtre (_reprendreTuiles : elle est près de tout) et elle en était l'essentiel du coût. Rejouée à l'identique :
  // mêmes sommets (Float32 relus en Float32), normales, couleurs, coordonnées de texture et relevé des pans, posés
  // comme un morceau du lot (Lot.ajouterMorceau : copié une fois, à sa place).
  // ⚠️ contrat : la clé dit tout ce qui fait la géométrie (sommets de `s`, échelle, épaisseur, hauteur, couleur,
  // motif, ombre et décalage du lot, teinte de la roche) ; hors du niveau de la scène (voisin) ou sur un niveau à
  // masses au sol (pied sur le fond : _fondPied), rien n'est gardé.
  const LIGNES_MEMO_MAX = 1500000;   // nombres de position gardés au plus (Float32 : ~6 Mo), puis tout est vidé
  function _murLigneMemo(lot, s, sc, ep, h, col, m) {
    const e = _e;
    if (e.niveau !== e.sceneNiveau || (e.masses && e.masses.length)) {
      _murLigne(lot, s.points, sc, ep, h, col, m, null);
      return;
    }
    let hp = 2166136261;
    for (let i = 0; i < s.points.length; i++) {
      const q = s.points[i];
      hp = Math.imul(hp ^ (q ? Math.round(q.x * 1000) : -1), 16777619);
      hp = Math.imul(hp ^ (q ? Math.round(q.y * 1000) : -1), 16777619);
    }
    const O = lot.ombre;
    const cle = (s.uid || "") + "|" + s.type + "|" + s.points.length + "|" + hp + "|" + sc + "|" + ep + "|" + h + "|" +
      col.r + "," + col.g + "," + col.b + "|" + m + "|" + (O ? O.sol + "," + O.plafond : "") + "|" + (lot.dv || 0) +
      "|" + (lot.brise && m ? (_tonRoche() ? 2 : 1) : 0);
    const memo = e.lignesMemo || (e.lignesMemo = { m: new Map(), n: 0 });
    const g = memo.m.get(cle);
    const pans = _pansReleves();
    if (g) {
      lot.ajouterMorceau(g);
      g.longues.forEach(function (q) { pans.longues.set(q[0], q[1]); });
      g.courtes.forEach(function (k) { pans.courtes.add(k); });
      return;
    }
    const a = { p: lot.p.length, n: lot.n.length, c: lot.c.length, uv: lot.uv.length };
    const sien = { longues: new Map(), courtes: new Set() };
    e.pans = sien;
    try { _murLigne(lot, s.points, sc, ep, h, col, m, null); } finally { e.pans = pans; }
    sien.longues.forEach(function (v, k) { pans.longues.set(k, v); });
    sien.courtes.forEach(function (k) { pans.courtes.add(k); });
    if (memo.n > LIGNES_MEMO_MAX) { memo.m.clear(); memo.n = 0; }
    memo.m.set(cle, { p: new Float32Array(lot.p.slice(a.p)), n: new Int8Array(lot.n.slice(a.n)),
      c: new Uint8Array(lot.c.slice(a.c)), uv: new Float32Array(lot.uv.slice(a.uv)),
      longues: Array.from(sien.longues.entries()), courtes: Array.from(sien.courtes) });
    memo.n += lot.p.length - a.p;
  }

  // Pavés d'une structure en ligne (_murLigne) → [{ ring (contour de sens positif, m), l (longueur du segment, m) }].
  // ⚠️ contrat : les faces que la 3D dessine, relues par _facesStructures (formes posées sur une structure).
  function _pavesLigne(points, sc, ep) {
    const out = [];
    for (let i = 0; i + 1 < points.length; i++) {
      const a = points[i], b = points[i + 1];
      if (!a || !b) continue;
      let ax = a.x / sc, az = a.y / sc, bx = b.x / sc, bz = b.y / sc;
      const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      const ux = dx / l, uz = dz / l, e = ep / 2;
      ax -= ux * e; az -= uz * e; bx += ux * e; bz += uz * e;
      const nx = -uz * e, nz = ux * e;
      const ring = [[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]];
      let aire = 0;
      for (let k = 0, j = 3; k < 4; j = k++) aire += ring[j][0] * ring[k][1] - ring[k][0] * ring[j][1];
      if (aire < 0) ring.reverse();
      out.push({ ring: ring, l: l });
    }
    return out;
  }

  // Épaisseur (m) d'une structure en ligne : mur en ligne, sinon celle d'un front (fronts, types perso en ligne).
  function _epaisseurLigne(type) { return type === "mur-ligne" ? EPAISSEUR_MUR_LIGNE : EPAISSEUR_FRONT; }

  function _ruban(lot, a, b, sc, larg, y, col) {
    const ax = a.x / sc, az = a.y / sc, bx = b.x / sc, bz = b.y / sc;
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
    if (l < 1e-6) return;
    const nx = -dz / l * larg / 2, nz = dx / l * larg / 2;
    const ex = dx / l * larg / 2, ez = dz / l * larg / 2;   // recouvrement aux jointures
    lot.quad([ax - ex + nx, y, az - ez + nz], [bx + ex + nx, y, bz + ez + nz], [bx + ex - nx, y, bz + ez - nz],
      [ax - ex - nx, y, az - ez - nz], [0, 1, 0], col);
  }

  // Bande de `larg` m de large de (ax, az) à (bx, bz) (m), à la hauteur y, sans recouvrement aux bouts.
  function _bande(lot, ax, az, bx, bz, larg, y, col, yb) {
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
    if (l < 1e-6) return;
    const nx = -dz / l * larg / 2, nz = dx / l * larg / 2, y1 = yb === undefined ? y : yb;
    lot.quad([ax + nx, y, az + nz], [bx + nx, y1, bz + nz], [bx - nx, y1, bz - nz], [ax - nx, y, az - nz], [0, 1, 0],
      col);
  }

  // Une masse au sol du niveau touche-t-elle le rectangle englobant de A–B (m) ?
  function _masseSurSegment(ax, az, bx, bz) {
    const l = _e.masses || [], x0 = Math.min(ax, bx), x1 = Math.max(ax, bx);
    const z0 = Math.min(az, bz), z1 = Math.max(az, bz);
    for (let i = 0; i < l.length; i++) {
      if (l[i].x1 >= x0 && l[i].x0 <= x1 && l[i].z1 >= z0 && l[i].z0 <= z1) return true;
    }
    return false;
  }

  // Ruban d'un tracé ordinaire (liseré du mode galerie, surlignage 📏 compris) sur le SOL LOCAL : hors masse au sol,
  // _ruban à `y` du sol du niveau ; sur une masse (remblai ou creux) du niveau, morceaux de MASSE.pas m au plus posés
  // à sol + y (_solMasse : la règle du pas, des POI et du ruban d'itinéraire), pentes des rampes comprises.
  // Niveau actif seulement : les tracés d'un niveau voisin restent au sol de leur niveau.
  // ⚠️ contrat : un FRONT vertical (la marche ne se resserre pas à la dichotomie, FRONT_RUBAN.iter) se dessine en palier
  // puis contremarche verticale au droit du front, décollée de FRONT_RUBAN.decolle vers le côté bas : pas de trou, pas
  // de scintillement avec la face de la masse. Coût borné : L / MASSE.pas appels à _solMasse par segment (plus la
  // dichotomie aux fronts), à la construction de la tuile seulement, jamais à l'image.
  // 🩸 Un creux est un trou du sol du niveau par le gabarit (bit 1), que le matériau des rubans respecte (pas de ruban
  // dans une bouche de puits) : les morceaux sous le sol du niveau (fond, pente et contremarche d'un creux) vont dans
  // `lotFond` (matériau rubansFond, sans test du gabarit) ; sans lotFond, dans `lot`.
  function _rubanSol(lot, a, b, sc, larg, y, col, lotFond) {
    const ax = a.x / sc, az = a.y / sc, bx = b.x / sc, bz = b.y / sc, L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-6) return;
    // Niveau actif seulement (comme _fondPied) : un voisin construit n'a pas ses masses dans e.masses.
    const e = _e, actif = !e.dyContexte && e.massesNiveau === e.niveau;
    if (!actif || !_masseSurSegment(ax, az, bx, bz)) { _ruban(lot, a, b, sc, larg, y, col); return; }
    const ux = (bx - ax) / L, uz = (bz - az) / L, w = larg / 2, nx = -uz * w, nz = ux * w;
    const sol = function (q) { return _solMasse(ax + ux * q, az + uz * q); };
    const vers = function (s1, s2) { return lotFond && Math.min(s1, s2) < -0.001 ? lotFond : lot; };
    // Recouvrement aux jointures (comme _ruban) : de −w à L + w.
    const q0 = -w, q1 = L + w, k = Math.max(1, Math.ceil((q1 - q0) / MASSE.pas));
    let qa = q0, sa = sol(Math.max(0, Math.min(L, qa)));
    for (let j = 1; j <= k; j++) {
      const qb = q0 + (q1 - q0) * j / k, sb = sol(Math.max(0, Math.min(L, qb)));
      let lo = qa, hi = qb, slo = sa, shi = sb;
      if (Math.abs(sb - sa) > FRONT_RUBAN.seuil) {
        for (let i = 0; i < FRONT_RUBAN.iter; i++) {
          const mi = (lo + hi) / 2, sm = sol(Math.max(0, Math.min(L, mi)));
          if (Math.abs(sm - slo) >= Math.abs(shi - sm)) { hi = mi; shi = sm; } else { lo = mi; slo = sm; }
        }
      }
      if (Math.abs(shi - slo) > FRONT_RUBAN.seuil) {
        const fq = (lo + hi) / 2, bas = slo < shi ? -1 : 1, d = FRONT_RUBAN.decolle * bas;
        const px = ax + ux * (fq + d), pz = az + uz * (fq + d), y0 = Math.min(slo, shi) + y, y1 = Math.max(slo, shi) + y;
        _bande(vers(sa, slo), ax + ux * qa, az + uz * qa, ax + ux * fq, az + uz * fq, larg, sa + y, col, slo + y);
        vers(slo, shi).quad([px + nx, y0, pz + nz], [px - nx, y0, pz - nz], [px - nx, y1, pz - nz],
          [px + nx, y1, pz + nz], [ux * bas, 0, uz * bas], col);
        _bande(vers(shi, sb), ax + ux * fq, az + uz * fq, ax + ux * qb, az + uz * qb, larg, shi + y, col, sb + y);
      } else {
        _bande(vers(sa, sb), ax + ux * qa, az + uz * qa, ax + ux * qb, az + uz * qb, larg, sa + y, col, sb + y);
      }
      qa = qb; sa = sb;
    }
  }

  // Segment d'itinéraire { a, b (px), s0 (abscisse de a, px) } : bande claire pleine posée sur une bande sombre plus
  // large de 2 × ITI.lisere (le liseré), prolongées d'une demi-largeur aux bouts du segment (coude fermé), puis les
  // chevrons de sens dont l'abscisse tombe dans [s0, s0 + longueur[ (un raccord n'en porte qu'un).
  // Par-dessus un remblais ou un effondrement (_morceauxIti), chaque morceau est posé sur le dessus du volume (sans
  // prolongement contre une face), et une contremarche monte (descend) le long de la face franchie.
  function _rubanIti(lot, r) {
    const e = _e, sc = e.sc, ax = r.a.x / sc, az = r.a.y / sc, bx = r.b.x / sc, bz = r.b.y / sc;
    const L = Math.hypot(bx - ax, bz - az), s0 = (r.s0 || 0) / sc, P = ITI.pas;
    if (L < 1e-6) return;
    if (r.alternative) { _rubanAlternatif(lot, ax, az, bx, bz, L, s0); return; }
    const ux = (bx - ax) / L, uz = (bz - az) / L, cols = _couleursIti(), m = ITI.lisere, w = LARGEUR_ITI / 2;
    const mc = _morceauxIti(ax, az, ux, uz, L);
    for (let i = 0; i < mc.length; i++) {
      const h = mc[i].h, e0 = i === 0 ? w : 0, e1 = i === mc.length - 1 ? w : 0;
      const q0 = mc[i].d0 - e0, q1 = mc[i].d1 + e1, m0 = e0 ? m : 0, m1 = e1 ? m : 0;
      // Sur une masse au sol, le ruban suit le talus : morceaux de MASSE.pas m au plus, inclinés de bout en bout
      // (un segment plus court que MASSE.pas lit le sol à ses deux bouts, comme les autres).
      const sur = _masseSurSegment(ax + ux * q0, az + uz * q0, ax + ux * q1, az + uz * q1);
      const k = sur ? Math.max(1, Math.ceil((q1 - q0) / MASSE.pas)) : 1;
      const y = function (q) {
        if (!sur) return h;
        const sm = _solMasse(ax + ux * q, az + uz * q);
        return h > 0 ? Math.max(h, sm) : sm;
      };
      for (let j = 0; j < k; j++) {
        const a = q0 + (q1 - q0) * j / k, b = q0 + (q1 - q0) * (j + 1) / k, ya = y(a), yb = y(b);
        const la = j === 0 ? a - m0 : a, lb = j === k - 1 ? b + m1 : b;
        _bande(lot, ax + ux * la, az + uz * la, ax + ux * lb, az + uz * lb, LARGEUR_ITI + 2 * m, ya + ITI.y - 0.005,
          cols.lisere, yb + ITI.y - 0.005);
        _bande(lot, ax + ux * a, az + uz * a, ax + ux * b, az + uz * b, LARGEUR_ITI, ya + ITI.y, cols.ruban,
          yb + ITI.y);
      }
      if (i > 0 && mc[i].h !== mc[i - 1].h) {
        _contremarche(lot, ax + ux * mc[i].d0, az + uz * mc[i].d0, ux, uz, mc[i].face, mc[i - 1].h, mc[i].h, cols);
      }
    }
    for (let k = Math.ceil((s0 - P / 2) / P); P / 2 + k * P < s0 + L; k++) {
      const d = Math.max(0, P / 2 + k * P - s0), cx = ax + ux * d, cz = az + uz * d;
      _chevronIti(lot, cx, cz, ux, uz, _dessusIti(cx, cz) + ITI.y + ITI.dy, cols.lisere);
      e.itiChevrons++;
    }
  }

  // Autre trajet comparé (itiAlternative.js) : tirets magenta (_couleursIti().alt, canon de la carte), plus étroits que
  // le ruban, sans liseré ni chevrons,
  // posés sur le dessus du sol comme lui (_dessusIti) ; tirets réguliers d'un segment à l'autre (abscisse s0, m).
  const ALT_TIRET = { long: 0.9, pas: 1.6, largeur: 0.6 };
  function _rubanAlternatif(lot, ax, az, bx, bz, L, s0) {
    const ux = (bx - ax) / L, uz = (bz - az) / L, col = _couleursIti().alt, w = LARGEUR_ITI * ALT_TIRET.largeur;
    for (let k = Math.floor(s0 / ALT_TIRET.pas); k * ALT_TIRET.pas < s0 + L; k++) {
      const d0 = Math.max(0, k * ALT_TIRET.pas - s0), d1 = Math.min(L, k * ALT_TIRET.pas + ALT_TIRET.long - s0);
      if (d1 - d0 < 0.05) continue;
      const x0 = ax + ux * d0, z0 = az + uz * d0, x1 = ax + ux * d1, z1 = az + uz * d1;
      _bande(lot, x0, z0, x1, z1, w, _dessusIti(x0, z0) + ITI.y, col, _dessusIti(x1, z1) + ITI.y);
    }
  }

  // Chevron « ^ » de sens au sol en (cx, cz) m, pointe dans le sens (ux, uz) : deux branches, un quadrilatère chacune.
  // ⚠️ contrat : ses deux quadrilatères se suivent dans le lot (_mesureIti les lit par paire).
  function _chevronIti(lot, cx, cz, ux, uz, y, col) {
    const l = ITI.chevron, ep = ITI.ep, nx = -uz, nz = ux, px = cx + ux * l / 2, pz = cz + uz * l / 2;
    [-1, 1].forEach(function (cote) {
      const qx = cx - ux * l / 2 + cote * nx * l / 2, qz = cz - uz * l / 2 + cote * nz * l / 2;
      const bx = qx - px, bz = qz - pz, bl = Math.hypot(bx, bz), ox = -bz / bl * ep / 2, oz = bx / bl * ep / 2;
      lot.quad([px + ox, y, pz + oz], [qx + ox, y, qz + oz], [qx - ox, y, qz - oz], [px - ox, y, pz - oz], [0, 1, 0],
        col);
    });
  }

  // ── Scène ──────────────────────────────────────────────────────────────────────────────────────────

  // Appareil de moellons des parois du mode galerie (galeries consolidées des carrières) : MOELLONS_MOTIF.h assises
  // de blocs MOELLON.l × MOELLON.h, joints décalés (chaque assise part d'un décalage tiré, les blocs bouclent sur la
  // largeur : motif sans couture), longueur de bloc ± 25 %, teinte par bloc autour de MOELLON.couleur, arêtes un peu
  // éclairées en haut et ombrées en bas, joints de mortier plus sombres ou plus clairs, grain fin. ~3 ms, 160 Ko de
  // texture ; aucune image téléchargée. `repeat` = un motif par MOELLON × MOELLONS_MOTIF mètres (uv en m, _paroiY).
  function _moellons() {
    const k = MOELLON_PX_M, bl = Math.round(MOELLON.l * k), bh = Math.round(MOELLON.h * k);
    const L = bl * MOELLONS_MOTIF.l, H = bh * MOELLONS_MOTIF.h, jt = Math.max(1, Math.round(MOELLON.joint * k));
    const cv = document.createElement("canvas");
    cv.width = L; cv.height = H;
    const ctx = cv.getContext("2d"), img = ctx.createImageData(L, H), base = new THREE.Color(MOELLON.couleur);
    let graine = 13;
    const alea = function () { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
    for (let a = 0; a < MOELLONS_MOTIF.h; a++) {
      // Blocs de l'assise : longueurs tirées, la dernière ajuste la somme à L.
      const bords = [0];
      for (let x = 0; ;) {
        const w = Math.round(bl * (0.75 + alea() * 0.5));
        if (L - (x + w) < bl * 0.6) break;
        x += w; bords.push(x);
      }
      bords.push(L);
      const dec = Math.floor(alea() * L), y0 = a * bh;
      for (let b = 0; b + 1 < bords.length; b++) {
        const t = 0.88 + alea() * 0.17, chaud = alea();
        const fj = alea() < 0.25 ? 1.05 : 0.6 + alea() * 0.1;   // mortier du joint : sombre le plus souvent, ou clair
        const r0 = base.r * t, g0 = base.g * t * (0.98 + 0.03 * chaud), b0 = base.b * t * (0.93 + 0.1 * chaud);
        const w = bords[b + 1] - bords[b];
        for (let dy = 0; dy < bh; dy++) {
          for (let dx = 0; dx < w; dx++) {
            const x = (bords[b] + dx + dec) % L, y = y0 + dy, o = (y * L + x) * 4;
            let f = 1 + (alea() - 0.5) * 0.1;
            const joint = dy < jt || dx < jt;
            if (joint) f = fj * (1 + (alea() - 0.5) * 0.06);
            else if (dy < jt + 2) f *= 1.06;              // arête haute éclairée
            else if (dy >= bh - 2) f *= 0.86;             // arête basse ombrée
            else if (dx >= w - 2) f *= 0.92;
            img.data[o] = Math.min(255, r0 * f * 255);
            img.data[o + 1] = Math.min(255, g0 * f * 255);
            img.data[o + 2] = Math.min(255, b0 * f * 255);
            img.data[o + 3] = 255;
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1 / (MOELLON.l * MOELLONS_MOTIF.l), 1 / (MOELLON.h * MOELLONS_MOTIF.h));
    tex.anisotropy = 4;
    return tex;
  }

  // Compteurs tenus par la construction des tuiles (checkup), remis à zéro avec elles.
  function _razCompteurs() {
    const e = _e;
    e.poiMasques = 0; e.zonesDecoupees = {}; e.rideaux = []; e.facesRemblais = 0; e.facesEboulis = 0; e.rubans = {};
    e.paroisIrregulieres = 0; e.trianglesIrreguliers = 0;
    e.liseres = {}; e.zonesTube = 0; e.poiTube = 0; e.halos = 0; e.itiChevrons = 0;
  }

  // Tuiles refaites sur place (hauteur, affichage) : même index, position, cap, niveau et rendu gardés.
  function _refaireTuiles() {
    const e = _e;
    _majEnrichi();
    e.tuiles.forEach(_libererTuile);
    _razCompteurs();
    _majEntreActif();
    e.structPente = new Map(); e.paroisCoupees = 0; e.zonesPente = 0; e.piliersBras = null;
    _gererTuiles(true);
    (e.volPassages || []).forEach(_libererVolume);
    _gererVolumes();
    _voisinsPreparer(true);
    e.sale = true;
  }

  // `reprise` (passé par _majDonnees seul) : emprise d'un objet fini depuis la vue (_noterFin) ; les tuiles loin
  // de lui sont reprises telles quelles (_reprendreTuiles). Tout autre appel refait tout.
  function _reindexer(opts) {
    const e = _e, filtres = !!(opts && opts.filtres), reprise = filtres ? null : opts;
    e.reindexations++;
    const anciennes = e.tuiles;
    e.reprise = null;
    if (!reprise && !filtres) anciennes.forEach(_libererTuile);
    const t0 = performance.now();
    const niveauAvant = e.niveau, renduAvant = e.rendu, hauteurAvant = e.hauteur;
    e.niveau = _niveauCourant();
    e.sceneNiveau = e.niveau;   // scène des entrées de cache (_cacheNiveau), jamais changée par _avecVoisin
    _prendreHauteurDuNiveau();
    const d = _collecter(e.niveau);
    // Coût de chaque étape (checkup : etat().reindex) ; ms depuis t0.
    const mes = { collecter: performance.now() - t0 };
    e.rendu = _renduVoulu();
    e.galerie = e.mixte = null;
    if (e.rendu === "galerie") e.galerie = d.galerie = window.KtaGalerie.modele(e.niveau);
    if (e.rendu === "mixte") e.mixte = d.mixte = window.KtaGalerie.modele(e.niveau, true);
    const m = e.galerie || e.mixte;
    mes.modele = performance.now() - t0 - mes.collecter;
    e.compte = { structures: d.structures.length, zones: d.zones.length, roads: d.roads.length,
      points: d.points.length, pieces: m ? m.pieces.length : 0, aretes: m ? m.aretes.length : 0,
      dalles: m ? m.dalles : 0, coudes: m ? m.coudes : 0, bouts: m ? m.bouts : 0,
      chambres: m ? m.chambres : 0, ouverts: m ? m.ouverts : 0,
      msGalerie: m ? Math.round(m.msConstruction) : 0 };
    _razCompteurs();
    e.jonctions = d.jonctions;
    e.pentes = _pentesDuNiveau(e.niveau, d.jonctions);
    // Zones jonction du niveau : leurs structures des autres niveaux sont dessinées et bloquent avec lui.
    if (!e.galerie) d.structures = d.structures.concat(_structuresEmpruntees(e.niveau, e.pentes));
    // Sols abaissés du niveau du dessus qui débouchent ici : dessinés par le niveau actif, avec les structures de ce
    // niveau qui plongent jusqu'à notre sol (contrat : DEBOUCHE).
    e.zonesDb = null; e.dansTrou = null;
    d.zones = d.zones.concat(_debouchesEmpruntes(e.niveau));
    const plongeants = _plongeantsDe(e.niveau);
    d.structures = d.structures.concat(plongeants);
    e.plongeNiveaux = plongeants.map(function (s) { return Number.isInteger(s.level) ? s.level : 0; })
      .filter(function (n, i, t) { return t.indexOf(n) === i; });
    e.plongeLignes = plongeants.filter(function (s) { return !!s._v3dDedans; });
    e.structPente = new Map(); e.paroisCoupees = 0; e.zonesPente = 0;
    e.pansDebouche = null; e.debouchesDessines = 0;
    e.piliersBras = null;   // relevé des piliers à bras (_pilierBras) : rejoué par les tuiles reprises
    let tg = performance.now();
    // Grille des structures du niveau : par le cache (_cacheNiveau, lue seulement : _volumeContenant).
    if (e.galerie) e.volumes = null;
    else {
      e.volumes = _cacheNiveau("grille", _cleNiveau("grille") + "|" + d.structures.length, function () {
        _grilleVolumes(d.structures);
        return e.volumes;
      }).v;
    }
    mes.grille = performance.now() - tg;
    e.volumesNiveau = e.niveau;
    // Masses au sol du niveau (sol, talus, seuils) : après le modèle du rendu et la grille des structures (bords
    // fermés).
    e.massesCache = null; e.trianglesMasses = 0; e.trianglesMasseMax = 0; e.msMasses = 0; e.piedsMasse = 0;
    e.piliersDebouche = 0;
    e.masses = _massesDuNiveau();
    e.massesNiveau = e.niveau;
    e.volumesIti = _volumesIti(d.zones);
    e.passages = _passages(e.niveau);
    e.passageSig = null;
    (e.volPassages || []).forEach(_libererVolume);
    e.placesPassage = new Map();
    let tq = performance.now();
    e.volPassages = _volumesDuNiveau(d).concat(_puitsTraversants());
    _majConduits();
    mes.volumes = performance.now() - tq; mes.faces = e.msFaces;
    tq = performance.now();
    e.plaquesParoi = new Set(e.volPassages.filter(function (v) { return v.forme === "plaque" && v.point; })
      .map(function (v) { return v.point; }));
    e.volumesIti = e.volumesIti.concat(_volumesItiAcces(e.volPassages));
    const plan = d.roads.filter(function (r) { return r.type !== "itinerary"; });
    e.tuiles = _indexer(Object.assign({}, d, { roads: plan }), e.sc, e.tuilesActives ? TUILE : 0);
    _contenuTuiles(e.tuiles, m, e.sc);
    mes.indexer = performance.now() - tq;
    if (reprise || filtres) {
      // Filtres seuls : tuiles reprises si les données sont celles de leur construction (version et empreinte lues).
      const v = _versionDonnees(), lues = !filtres || (v !== null && v === e.donnees.version &&
        e.tuilesEmpreinte === e.donnees.empreinte);
      _reprendreTuiles(anciennes, reprise, lues &&
        niveauAvant === e.niveau && renduAvant === e.rendu && hauteurAvant === e.hauteur);
    }
    e.tuilesEmpreinte = e.donnees.empreinte;
    _poserTuilesIti(d.roads.filter(function (r) { return r.type === "itinerary"; }));
    // Objets dessinés que la visée cherche sous le doigt (_objetAuPoint) : ni structures en galerie (pas dessinées),
    // ni itinéraire (calculé), ni jonction (jamais dessinée).
    _donneesMiniCarte(d);
    _itiMiniCarte(d.roads.filter(function (r) { return r.type === "itinerary"; }));
    e.vus = { structures: e.galerie ? [] : d.structures, zones: d.zones,
      roads: d.roads.filter(function (r) { return r.type !== "itinerary" && r.type !== "jonction"; }) };
    e.msIndex = performance.now() - t0;
    // Emprise relue (un objet ajouté peut déborder) : le cran « Tout le plan » et le recul la suivent.
    e.diag = _diagPlan();
    if (e.scene && _distanceEnVigueur() !== e.distance) { e.distance = _distanceEnVigueur(); _appliquerPortee(); }
    _majEntreActif();
    _appliquerRendu();
    tg = performance.now();
    _gererTuiles(true);
    mes.tuiles = performance.now() - tg;
    _majMarqueursIti();
    _majItiPentes();
    _majRonds();
    _majDistTot();
    // Niveau compté par 📏 = celui de la vue : la carte rejoue son surlignage et son panneau (ouvert) sur lui.
    if (niveauAvant !== e.niveau && typeof window.ktaDistanceTotaleRafraichir === "function") {
      window.ktaDistanceTotaleRafraichir();
    }
    _gererVolumes();
    _sceneGreffe();
    _majNiveauEdition();
    tq = performance.now();
    _voisinsPreparer(false);
    mes.voisinsPreparer = performance.now() - tq;
    mes.voisinsNeufs = (e.mesVoisins || {}).neuf || 0; mes.voisinsVolumes = (e.mesVoisins || {}).volumes || 0;
    tq = performance.now();
    _gererVoisins(false);
    mes.gererVoisins = performance.now() - tq;
    e.filtresSig = _sigFiltres();
    mes.total = performance.now() - t0;
    Object.keys(mes).forEach(function (k) { mes[k] = Math.round(mes[k] * 10) / 10; });
    e.mesReindex = mes;
  }

  // ── Boucle ─────────────────────────────────────────────────────────────────────────────────────────

  // Compteurs de la boucle (checkup : etat().boucle) : images JS (requestAnimationFrame) et leur temps (rendu compris
  // quand il a lieu), appels de _gererTuiles et de _ciblesProches, images où la scène a été revue (refaites) ; au
  // repos : rondes de la minuterie (veilles, msVeilles), réveils demandés, endormissements (sommeils).
  function _boucle() {
    const e = _e;
    return e.boucle || (e.boucle = { images: 0, ms: 0, tuiles: 0, cibles: 0, refaites: 0, veilles: 0, msVeilles: 0,
      reveils: 0, sommeils: 0 });
  }

  // ⚠️ contrat : boucle endormie au repos. Une image (requestAnimationFrame) n'en demande une autre que si quelque
  // chose reste à faire (_eveillee) : image dessinée (une de plus, la scène peut encore bouger), dessin demandé
  // (`sale`), touche ou bouton de pas tenu, joystick, geste de passage, chute, survol en marche, tuiles ou voisins
  // à construire, données en attente de la fin de leur rafale, mini-carte ou guidage en retard sur la place (leur
  // cadence), greffe posée (surImage et
  // veille du refus de terrain à chaque image, comme avant). Sinon la boucle s'endort : aucune image JS.
  // Exceptions au repos : de l'eau en vue (vue3dEau.js > _planifierEau) redemande une image par minuterie, à
  // EAU.ips images par seconde au plus ; rien sans eau à l'écran, page cachée ou vue fermée. L'œil lissé dans
  // l'eau pas encore à sa hauteur (vue3dEau.js > _lisserOeilEau) : une minuterie à la fin du délai de repos, puis
  // `sale` jusqu'à l'arrivée.
  // Réveil (_reveiller, une image demandée) : toute écriture vraie d'un drapeau d'état (`sale`, filtres, itinéraire,
  // ronds, distance, guidage, scène, données, mini-carte : _armerReveil, posé par vue3dApi.js > ouvrir et
  // vue3dOutils.js > _monterMiniCarte), tout geste, touche, saisie ou molette sur le document, taille ou orientation
  // changée, onglet revu, capteurs du tracker qui bougent en suivi (vue3dOutils.js > _brancher). Filet : toutes les
  // VEILLE_MS, une ronde sans dessin (_veille : le corps de l'image, dt = 0) relit ce qui n'a pas d'événement
  // (tracker, niveau de la carte, équipe, guidage, densité d'écran) et réveille si besoin ; rien onglet masqué.
  // 🩸 Une source neuve qui change la scène sans écrire un de ces drapeaux attend la ronde (≤ VEILLE_MS) : écrire
  // `e.sale = true` (ou appeler _reveiller) là où elle change. Filet : checkup-vue-3d.js § boucle au repos.
  const VEILLE_MS = 250;
  const DRAPEAUX_REVEIL = ["sale", "filtresChanges", "filtresCarte", "itiChange", "rondsChange", "distTotChange",
    "guidageForce", "revScene"];

  function _reveiller() {
    const e = _e;
    if (!e || e.raf || e.dansImage) return;
    e.raf = requestAnimationFrame(_image);
    _boucle().reveils++;
  }

  // Propriétés `noms` de `o` changées en accesseurs : une valeur vraie écrite réveille la boucle. Lecture et écriture
  // inchangées pour le reste du code.
  function _armerReveil(o, noms) {
    noms.forEach(function (k) {
      let v = o[k];
      Object.defineProperty(o, k, { enumerable: true, configurable: true,
        get: function () { return v; },
        set: function (x) { v = x; if (x) _reveiller(); } });
    });
    return o;
  }

  // Encore une image ? (voir le contrat ci-dessus). Contexte perdu : non, la reprise réveille (`sale`).
  function _eveillee(e) {
    if (e.perdu) return false;
    if (e.sale || e.dessinee) return true;
    const k = e.touches;
    if (k.av || k.ar || k.tg || k.td || k.ga || k.dr) return true;
    if ((e.stick && e.stick.m > 0) || e.geste || e.chute || e.atterri) return true;
    if (e.survol && !e.survol.pause) return true;
    if (e.tuilesReste || e.voisinsReste || e.maconReste) return true;
    if (e.donnees.signal && !_traceEnCours()) return true;
    if (e.greffe) return true;
    return _miniCarteAttend() || _guidageAttend();
  }

  // Ronde de la minuterie (VEILLE_MS), boucle endormie seulement : le corps de l'image sans dessin ; une image est
  // demandée s'il reste quelque chose à faire.
  function _veille() {
    const e = _e;
    if (!e || e.raf || e.dansImage || document.hidden) return;
    const b = _boucle(), t0 = performance.now();
    b.veilles++;
    e.dansImage = true;
    try {
      _imageCorps(e, t0, true);
    } finally {
      e.dansImage = false;
      b.msVeilles += performance.now() - t0;
    }
    if (_e === e && _eveillee(e)) _reveiller();
  }

  // ⚠️ contrat : tuiles, voisins, volumes (_sceneARefaire), 🪜 et galerie
  // inclinée (_imageCorps) ne sont revus que si ce dont ils dépendent a changé. Hors de la place : les objets que
  // remplace une réindexation (_reindexer : données, filtres, niveau, rendu, reprise du contexte) ou les voisins
  // (_voisinsPreparer), le niveau, le mode, la vue, le geste, le rayon de la scène (portée, recul, limite), le
  // voisin du dessus caché en vue d'édition (_voisinCache) et tout objet libéré hors de ces fonctions (_sceneChangee).
  // 🩸 Une dépendance nouvelle de _gererTuiles, _gererVoisins, _gererVolumes, _majPassage ou _suivrePente va dans
  // _etatScene, sinon la vue reste figée sur l'ancienne scène tant qu'on ne bouge pas.
  const CLES_SCENE = ["r", "tuiles", "voisins", "volumes", "passages", "pentes", "niveau", "mode", "vue", "geste",
    "estompe", "rev"];

  function _etatScene() {
    const e = _e, c = _centreScene();
    return { x: c.x, z: c.z, px: e.pos.x, py: e.pos.y, r: _rayonScene(), tuiles: e.tuiles, voisins: e.voisins,
      volumes: e.volPassages, passages: e.passages, pentes: e.pentes, niveau: e.niveau, mode: e.mode, vue: e.vue,
      geste: !!e.geste, estompe: e.vue === "plongee" ? _estomper() : null, rev: e.revScene || 0 };
  }

  function _memeScene(a, b) {
    if (!a) return false;
    for (let i = 0; i < CLES_SCENE.length; i++) if (a[CLES_SCENE[i]] !== b[CLES_SCENE[i]]) return false;
    return true;
  }

  // Tuiles, voisins et volumes à revoir : scène changée (_memeScene), une tuile ou un voisin à portée qui attend
  // encore (construits quelques-uns par image), centre de la scène à plus de SEUIL_SCENE de sa dernière revue, ou
  // centre arrêté (le même qu'à l'image d'avant) ailleurs qu'à sa dernière revue : au repos, la scène est exacte.
  function _sceneARefaire() {
    const e = _e, s = _etatScene(), g = e.sceneTuiles, p = e.scenePrec;
    e.scenePrec = s;
    let refaire = !!e.tuilesReste || !!e.voisinsReste || !_memeScene(g, s);
    if (!refaire) {
      const d = Math.hypot(s.x - g.x, s.z - g.z);
      refaire = d > SEUIL_SCENE || (d > 0 && !!p && p.x === s.x && p.z === s.z);
    }
    if (refaire) e.sceneTuiles = s;
    return refaire;
  }

  // 🩸 L'image suivante est demandée dans le finally : une exception du corps n'arrête pas la boucle.
  function _image(ts) {
    const e = _e;
    if (!e) return;
    e.raf = 0;
    e.dansImage = true;
    const b = _boucle(), t0 = performance.now();
    try {
      _imageCorps(e, ts, false);
    } finally {
      e.dansImage = false;
      b.images++;
      b.ms += performance.now() - t0;
      if (_e === e && !e.raf) {
        if (_eveillee(e)) e.raf = requestAnimationFrame(_image);
        else { e.endormie = true; b.sommeils++; _planifierEau(); }
      }
    }
  }

  // veille : ronde de la minuterie (_veille), dt = 0, rien n'est dessiné. Première image après un sommeil : dt d'une
  // image à 60 Hz (le temps endormi ne compte pas, et un pas tenu avance dès cette image).
  function _imageCorps(e, ts, veille) {
    e.dessinee = false;
    if (e.mesure) { e.tsPrec = 0; return; }   // « Mesurer la 3D » dessine elle-même
    const brut = !veille && e.tsPrec && !e.endormie ? ts - e.tsPrec : 0;
    const dt = veille ? 0 : e.tsPrec && !e.endormie ? Math.min(0.1, (ts - e.tsPrec) / 1000) : e.endormie ? 1 / 60 : 0;
    if (!veille) { e.tsPrec = ts; e.endormie = false; }
    const k = e.touches;
    const rapide = _permisGreffe("course") && (k.Shift || (k.av && e.avDepuis > 0 && ts - e.avDepuis > APPUI_LONG));
    const vit = VITESSE * _facteurGreffe("vitesse") * (rapide ? FACTEUR_RAPIDE : 1);
    const av = (k.av ? 1 : 0) - (k.ar ? 1 : 0), lat = (k.dr ? 1 : 0) - (k.ga ? 1 : 0);
    const rot = (k.td ? 1 : 0) - (k.tg ? 1 : 0);
    e.rapide = !!rapide && !!(av || lat);
    if (e.survol) _majSurvol(dt, !!(av || lat || (e.stick && e.stick.m > 0)), !!rot);
    if (av || lat || rot) _passerEnLibre();
    if (av || lat) _rattacher();
    if (rot && !_enChute()) { e.cap = (e.cap + rot * ROTATION * dt + 360) % 360; e.sale = true; }
    if (av) _pas(vit * dt * av, e.cap);
    if (lat) _pas(vit * dt, e.cap + 90 * lat);
    // Joystick : un seul pas dans la direction du bouton, à sa vitesse ; course = pleine vitesse × FACTEUR_RAPIDE.
    const st = e.stick;
    if (st && st.m > 0) {
      const course = _permisGreffe("course") && st.fortDepuis > 0 && ts - st.fortDepuis > APPUI_LONG;
      _passerEnLibre();
      _rattacher();
      _pas(VITESSE * _facteurGreffe("vitesse") * (course ? FACTEUR_RAPIDE : st.m) * dt, e.cap + st.ang);
      e.rapide = e.rapide || course;
    }
    if (_trackerActif() !== e.suiviDispo) {
      if (e.mode === "suivi" && !_trackerActif()) e.mode = "libre";
      _majBoutonSuivre();
    }
    if (e.mode === "suivi") _lireTracker();
    if (e.geste) _majGeste(dt);
    _majDonnees();
    if (e.dessin) _majDessin();
    // Galerie inclinée franchie et 🪜 : relus dès que la place bouge (au cm, sans seuil : l'hystérésis de la pente
    // est de 0,3 m, le 🪜 se montre à 2 m), que la scène a changé ou qu'une chute vient de finir ; immobile, rien.
    const s0 = _etatScene(), sp = e.scenePas;
    if (!_memeScene(sp, s0) || s0.px !== sp.px || s0.py !== sp.py || e.passageSig === null || e.finChute) {
      e.scenePas = s0;
      e.finChute = false;
      // Sur les marches d'un colimaçon, sa bascule seule : dans un sol abaissé qui débouche, le sol sous la vis
      // est celui du trou, pas celui des pieds.
      if (_surColimacon()) _suivreColimacon();
      else {
        e.colimaconArrivee = null;
        if (!_suivrePente()) _suivreDebouche();
      }
      _majPassage();
    }
    const niv = _niveauCourant();
    // Pendant un geste, la scène attend sa bascule (au noir). Niveau changé hors passage (tracker en suivi, niveau
    // de la carte) : même fondu, sans descente ; tracker au bout d'une galerie inclinée vers ce niveau : sans fondu
    // (la caméra y est déjà à la hauteur de son sol).
    if (!e.geste) {
      const penteVers = niv !== e.niveau && e.mode === "suivi" && Number.isInteger(niv) &&
        (function () {
          const q = _surPente(e.pos.x / e.sc, e.pos.y / e.sc, PENTE.suivi);
          return !!q && q.p.autre === niv;
        })();
      if (penteVers) {
        e.pentesFranchies++;
        _reindexer();
        _annoncerNiveau();
      } else if (niv !== e.niveau && e.niveau !== null && niv !== null && _gesteAnime) {
        _lancerGeste(0, function () { _reindexer(); _annoncerNiveau(); });
      } else if (niv !== e.niveau || (e.filtresChanges && !e.donnees.signal)) {
        // Filtres changés avec des données en attente (annulation, import) : une seule reconstruction, celle de
        // _majDonnees ; données inchangées, faite ici ensuite.
        e.filtresChanges = false; e.filtresCarte = false;
        e.itiChange = false; e.rondsChange = false; e.distTotChange = false;
        _reindexer();
      } else if (e.filtresCarte && !e.donnees.signal) {
        // Filtres de la carte (FilterPanel.onChange) : refaits seulement s'ils ont changé depuis la dernière scène
        // (_sigFiltres), et sans refaire les tuiles qu'ils ne touchent pas (_reindexer({ filtres })).
        e.filtresCarte = false;
        if (_sigFiltres() !== e.filtresSig) {
          e.itiChange = false; e.rondsChange = false; e.distTotChange = false;
          _reindexer({ filtres: true });
        } else e.filtresSautes = (e.filtresSautes || 0) + 1;
      } else if (e.itiChange && !e.donnees.signal) {
        // Itinéraire seul changé : setRoads annonce aussi les données, leur relecture passe d'abord (elle refait
        // tout si le plan a changé avec lui) ; sinon ses tuiles et ses étapes, rien d'autre.
        e.itiChange = false;
        _refaireIti();
      }
    }
    if (e.rondsChange) { e.rondsChange = false; _majRonds(); }
    if (e.distTotChange) { e.distTotChange = false; _majDistTot(); }
    if (_sceneARefaire()) {
      _boucle().refaites++;
      _gererTuiles(false);
      _gererVoisins(false);
      _gererVolumes();
    } else e.construitesImage = 0;
    if (e.maconReste) _finirMacon(MACON_MS);
    _majBandeauNiveau(ts);
    _majEquipe();
    _publierPosition();
    _majGuidage(ts);
    _majMiniCarte(ts);
    if (e.perdu) return;
    _preparer(ts);
    _redimensionner();
    if (veille) return;
    if (e.greffe) { e.greffe.appels.image++; _appelGreffe("surImage", dt); }
    if (!e.sale) return;
    e.sale = false;
    _placerCamera();
    _majEau(ts);
    _avantRendu();
    e.renderer.render(e.scene, e.camera);
    _apresRendu();
    e.images++;
    e.dessinee = true;
    _mesurerImage(ts, brut);
    if (e.compteur) {
      _noterImage(brut);
      // Images qui se suivent seulement : la boucle dort au repos, un trou ne compte pas ; la dernière valeur reste.
      if (ts - e.compteurVu > 250) { e.compteurT0 = ts; e.compteurN = 0; } else e.compteurN++;
      e.compteurVu = ts;
      if (ts - e.compteurT0 > 600) {
        e.compteur.textContent = _t("vue3d.stats", { ips: Math.round(e.compteurN * 1000 / (ts - e.compteurT0)),
          dens: e.renderer.getPixelRatio() });
        e.compteurN = 0; e.compteurT0 = ts;
      }
    }
  }

  // Densité adaptative : paliers de rendu sous le plafond (2 par défaut), descendus quand la médiane du temps entre
  // deux images dessinées d'affilée dépasse DENSITE.seuilMs sur DENSITE.fenetre images ET DENSITE.facteurHaut fois la
  // période de base de l'appareil, remontés d'un cran après DENSITE.stables fenêtres sous max(seuilBasMs,
  // facteurBas × base). La base = le plus petit des p10 des DENSITE.memoire dernières fenêtres : un appareil dont
  // l'image est plafonnée à 30 Hz (économie d'énergie) a une base de 33 ms et ne descend pas sans charge réelle.
  // Base plafonnée à 34 ms (aucun affichage n'est plus lent que 30 Hz) : un appareil chargé dès l'ouverture, sans
  // image rapide à mesurer, descend quand même. Jamais sous 1,25.
  // 🩸 Le cran change ici, la toile avant l'image suivante (_redimensionner) : la redimensionner après le rendu l'efface,
  // et une image noire passe à l'écran. `stablesMax` long : une remontée qui échoue se voit (netteté qui bat).
  const DENSITE = { paliers: [1.5, 1.25], fenetre: 30, seuilMs: 25, seuilBasMs: 18, stables: 3, stablesMax: 96,
    memoire: 10, facteurHaut: 1.5, facteurBas: 1.15, baseMax: 34, arretMs: 1000 };

  // Densité voulue : celle de l'écran (relue : la fenêtre peut changer d'écran), plafonnée, puis le cran adaptatif.
  function _densiteCible() {
    const e = _e, d = e.dens, dpr = window.devicePixelRatio || 1, base = Math.min(dpr, e.densiteMax || 2);
    const palier = d && d.cran > 0 ? DENSITE.paliers[d.cran - 1] : Infinity;
    return Math.max(Math.min(base, palier), Math.min(base, 1));
  }

  // Appelée à chaque image dessinée (brut = durée du tick en ms, 0 au réveil). Seules les images dessinées sur deux
  // ticks successifs comptent : un tick au repos ou un onglet masqué ne dit rien du coût de rendu.
  // 🩸 Durée VRAIE du tick, pas le `dt` des déplacements (plafonné à 0,1 s) : un appareil sous 10 images par seconde
  // n'aurait aucune image mesurable, lui qui a le plus besoin de descendre. Au-delà de DENSITE.arretMs, c'est un arrêt
  // (fenêtre, chargement), pas une image ; un arrêt plus court reste sans effet, la médiane l'écarte.
  function _mesurerImage(ts, brut) {
    const e = _e;
    const d = e.dens || (e.dens = { cran: 0, ms: [], dernierTs: 0, bas: 0, requis: DENSITE.stables, monte: false,
      bases: [] });
    const suite = d.dernierTs > 0 && brut > 0 && ts - d.dernierTs <= brut + 1 && brut < DENSITE.arretMs;
    d.dernierTs = ts;
    if (!suite || document.hidden) { d.ms.length = 0; return; }
    d.ms.push(brut);
    if (d.ms.length < DENSITE.fenetre) return;
    const tri = d.ms.slice().sort(function (a, b) { return a - b; });
    const med = tri[tri.length >> 1];
    d.ms.length = 0;
    d.mediane = med;
    d.bases.push(tri[Math.floor(tri.length / 10)]);
    if (d.bases.length > DENSITE.memoire) d.bases.shift();
    const base = Math.min(DENSITE.baseMax, Math.min.apply(null, d.bases));
    d.base = base;
    if (med > DENSITE.seuilMs && med > DENSITE.facteurHaut * base) {
      d.bas = 0;
      if (d.cran < DENSITE.paliers.length && _densiteCible() > DENSITE.paliers[d.cran]) {
        // Descente aussitôt après une remontée : la remontée suivante attend deux fois plus (pas de pompage).
        if (d.monte) d.requis = Math.min(DENSITE.stablesMax, d.requis * 2);
        d.cran++; d.monte = false; e.sale = true;
      }
    } else if (med < Math.max(DENSITE.seuilBasMs, DENSITE.facteurBas * base) && d.cran > 0) {
      if (++d.bas >= d.requis) {
        d.cran--; d.bas = 0; d.monte = true; e.sale = true;
      }
    } else d.bas = 0;
  }

  function _redimensionner() {
    const e = _e, w = e.cv.clientWidth, h = e.cv.clientHeight;
    const dens = _densiteCible();
    if (dens !== e.renderer.getPixelRatio()) {
      e.renderer.setPixelRatio(dens);
      e.sale = true;
    }
    if (!w || !h || (w === e.w && h === e.h)) return;
    e.w = w; e.h = h;
    e.renderer.setSize(w, h, false);
    e.camera.aspect = w / h;
    e.camera.updateProjectionMatrix();
    e.sale = true;
  }

  Object.assign(V, { AMBIANCE, APPUI_LONG, BLANC, BLOCAGE, BRISE, BRUIT_CAP, CHATIERE, CLAVEAU, COULEUR_CALCAIRE,
    DEBOUCHE, COLIMACON, DIM_ACCES, EBOULIS, EPURE, GESTE, HD, INCLINAISON, ITI, LAMPE, LARGEUR_ITI, LARGEUR_TRACE, Lot,
    MASSE, MASSE_SOL_SOMBRE, MOELLON, MOELLONS_MOTIF, MUR_PIERRE, OMBRE_CONTACT, ORDRE_SOL, PANNEAU_REDUIT, PARPAING,
    PASSAGE, PENOMBRE, PENTE, PIERRE, PLAQUE, POINTS, POI_GALERIE, PORTAIL, PORTEE, RAFALE, RAILS, RAYON_CORPS, RECUL, REGLAGE_LAMPE,
    REMBLAIS, ROCHE, SOL, SOLEIL, SOL_PAR_RECUL, SURLIGNE, TUILE, VEILLE_MS, VOLUME, DRAPEAUX_REVEIL, _alerte, _anneau,
    _appareils, _appareilsMs, _armerReveil, _boucle,
    _chargerCss, _chargerPolicePlaques, _chargerThree, _colimaconEn, _collecter, _couleur, _croisement, _dansCage,
    _bitsPlansDe, _dansDebouche, _deboucheOuvert, _debouchesEmpruntes, _polysPerces, _toitDebouche, _caseDe,
    _decouperCase, _grilleMasse, _maillageMasse, _masseDe, _masseSous, _trisCase, _zoneSurNiveau,
    _densiteCible, _deplie, _dessus, _echelle, _empreinteDonnees, _epaisseurLigne, _estLigne, _etendueDebouche, _faceOmbree,
    _filtrer, _fmtNiveau, _fondPied, _heliceDe, _horsDebouchesActifs, _image, _indexer, _itiDuNiveau, _masseBloque,
    _basculeDebouche, _masseDebouche, _masseSol, _moellons, _monteIci, _murLigne, _murLigneMemo, _niveauCourant,
    _oeilMasse, _origineMotif, _pansFace,
    _pavesLigne, _pentesDuNiveau, _perce, _percesDe, _plongeIci, _poiMasques, _pointsDuNiveau, _pointsMontres,
    _police, _premierTag, _prisme, _prismeEtendu, _prismePied, _ralentiMasse, _razCompteurs, _redimensionner,
    _refaireTuiles, _reveiller, _sigFiltres, _structuresZonesMontrees, _veille,
    _reindexer, _ruban, _rubanIti, _rubanSol, _segmentDuNiveau, _solColimacon, _solEn, _solMasse, _solMasseDe, _solPlace,
    _surColimacon, _surNiveau, _surPente, _surPenteDe, _t, _tab, _tenirColimacon, _toast, _typeTraceMontre, _videMasse, _zonesDebouche });
  V.partagerEtat("THREE", THREE, function (v) { THREE = v; });
  V.partagerEtat("_dernierGl", _dernierGl, function (v) { _dernierGl = v; });
  V.partagerEtat("_derniereFermeture", _derniereFermeture, function (v) { _derniereFermeture = v; });
  V.partagerEtat("_derniereMontre", _derniereMontre, function (v) { _derniereMontre = v; });
  V.partagerEtat("_e", _e, function (v) { _e = v; });
  V.partagerEtat("_gesteAnime", _gesteAnime, function (v) { _gesteAnime = v; });
})();
