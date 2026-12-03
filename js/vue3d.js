/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3d.js — vue 3D à la première personne autour de la position du tracker, ouverte par le bouton cube de
// la barre de droite (interface.js > _ouvrirVue3D, qui la charge à la demande avec css/vue3d.css) ; three.js
// (lib/three/) n'est importé qu'à la première ouverture. Tout est précaché par sw.js (la 3D sert sous terre).
// Expose : window.KtaVue3D = { ouvrir(opts) → Promise<bool>, fermer(opts) → Promise<bool recalé>, etat(o), parois(),
//   textures(), mesurer(opts), basculerVue(), basculerSuivi(), basculerRendu(), basculerTextures(),
//   basculerTexturesHD(), incliner(deg),
//   zoomer(facteur), panner(dx, dz), surPlace(), niveauEdition(sens), reglerPortee(m), reglerLampe(%),
//   reglerFaisceau(°), reglerPleinJour(bool), reglerNiveauxVus("voisins" | "tous" | "mien"), reglerEstomper(bool),
//   changerNiveau(sens), avancer(m), tourner(deg), suivre(), placer(x, y, cap), reglerHauteur(m), origineItineraire(),
//   placerSurTracker(), trackerRecale(), charge(), gesteAnime(bool), greffer(g) (prise neutre d'un add-on,
//   _ctxGreffe), viser(cx, cy) (colonne d'outils de la vue d'édition : outils de la carte, _poserSommet),
//   allerA(choix) (résultat de la recherche, pris par SearchPoints.prendreChoix : la vue se tourne vers lui),
//   raccourcis() (touches et gestes, lus par shortcutsCheatsheet.js), altitude(x, y) / entremeles() (relevés du
//   checkup : sol en pente, niveaux entremêlés) } ;
//   code « six vers le bas » : kta:vue3dCode ;
//   opts : { distanceVue (m), tuiles (bool), depart {x, y, cap, niveau}, densiteMax, stats, attenteReprise (ms),
//   retourFocus, cacheNiveaux (false : caches par niveau coupés, checkup avant / après),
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
// Doc : docs/ETUDE_VUE_3D.md, tracking.md § Vue 3D, ui.md § Vue 3D · Garde-fou : scripts/smoke/checkup-vue-3d.js

(function () {
  "use strict";

  const URL_THREE = "lib/three/three.module.js";
  // Portée (m) : au-delà, brouillard noir complet et tuiles masquées. Réglage ⚙️ de l'appareil (config.js >
  // getVue3DPortee, curseur : reglerPortee) ; ces bornes ne servent que sans config.js.
  const PORTEE = window.V3D_PORTEE || { min: 15, max: 100, defaut: 30 };
  const TUILE = 16;                 // m : côté d'une tuile de géométrie
  const TUILES_PAR_IMAGE = 3;       // tuiles construites au plus par image après l'ouverture (pas d'à-coup)
  // m : en marchant, tuiles, voisins et volumes ne sont revus qu'à ce pas du centre de la scène (_sceneARefaire).
  // 0,5 m = 3 % de la plus courte portée (15 m) ; une tuile entre en portée là où le brouillard est déjà noir complet :
  // ce retard ne se voit pas. La place arrêtée, la scène est revue aussitôt (aucune tuile manquante au repos).
  const SEUIL_SCENE = 0.5;
  const HAUTEUR_DEFAUT = 2;         // m, comme ⛏️ Volume exploité
  const HAUTEUR_REGLAGE = { min: 1.5, max: 20 };  // m, bornes du réglage ⛏️ (20 m : rarement au-delà, décision produit)
  const HAUTEUR_PAS_FIN = 5;                      // m : pas de 0,1 m jusque-là, 0,5 m au-delà (160 touches sinon)
  const OEIL = 1.6;                 // m
  const RAYON_CORPS = 0.4;          // m : demi-largeur du corps, gardée devant et sur les côtés (un mur en ligne
                                    // de 0,4 m est dessiné à 0,2 m de son axe : on reste à 0,2 m de sa face)
  const RAILS = [0, -1, 1];         // couloirs balayés, en part de RAYON_CORPS de part et d'autre de l'axe
  const RAYONS = 12;                // rayons de RAYON_CORPS autour du point d'arrivée (un tous les 30°)
  const VITESSE = 2.8;              // m/s au pavé et au clavier (explorer, pas marcher : le tracker n'en dépend pas)
  const FACTEUR_RAPIDE = 2.5;       // pas rapide : Maj maintenue, ou ▲ maintenu plus de APPUI_LONG
  // Lampe frontale : force, halo autour de soi, portée minimale (part de la distance de vue) d'une lampe baissée.
  const LAMPE = { force: 24, halo: 1.6, porteeMin: 0.06 };
  // Réglages ⚙️ de la lampe (config.js > V3D_LAMPE ; ces bornes ne servent que sans config.js) : intensité en % (100 =
  // la lampe d'origine), faisceau en ° de cône total (71° ≈ demi-angle de 0,62 rad), Plein jour à part.
  const REGLAGE_LAMPE = window.V3D_LAMPE ||
    { intensite: { min: 25, max: 300, defaut: 100 }, faisceau: { min: 40, max: 160, defaut: 71 } };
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
  const AMBIANCE_PLONGEE = 0.9;
  const APPUI_LONG = 600;           // ms
  const APPUI_CLIC = 1000;          // ms : click d'un toucher (pointerdown juste avant), pas du clavier (_brancher)
  const INCLINAISON = { defaut: 60, min: 15, max: 85, pas: 5 };   // ° de la vue plongeante (90 = verticale)
  // Recul (m) entre la caméra plongeante et le point visé (2 m devant soi, ou celui où le doigt l'a mené : _panner) :
  // zoom de la vue plongeante, borné, retenu tant que la vue est ouverte ; `pas` = facteur d'un cran (molette, + / −,
  // clavier). 🛡️ Portée non limitée (_limitee), `max` cède à la diagonale du plan (_reculMax) : tout le plan à l'écran.
  const RECUL = { defaut: 18.4, min: 6, max: 150, pas: 1.15 };
  // Gestes de la caméra libre (vue plongeante) : un doigt ne déplace la vue qu'au-delà de TAPE.bouge px (un toucher
  // qui pose un sommet bouge toujours d'un ou deux px). Deux doigts : la rotation du cap s'engage à `rot`° de la pose
  // (arc d'au moins `arc` px, sinon deux doigts serrés tourneraient au moindre tremblement), à `rotPince`° une fois le
  // pincement engagé (le seuil de la carte, mapBearing.js > SEUIL_ROTATION : un pincement dérive de quelques degrés).
  // `pasZoom` / `pasCap` : pas le plus grand d'un seul mouvement (filet contre un doigt qui saute).
  const CAMERA_LIBRE = { rot: 10, rotPince: 15, arc: 12, pasZoom: 1.5, pasCap: 30 };
  // Hauteur minimale à l'écran (px CSS) des lettres d'un panneau en vue plongeante : dézoomé, un panneau à l'échelle de
  // la scène n'avait plus que 3 px de texte.
  const PANNEAU_LETTRE_MIN = 13;
  // Rayon vu en plongée : 2,3 m de sol par mètre de recul (au recul par défaut, 1,4 × la portée de 30 m).
  const SOL_PAR_RECUL = 2.3;
  // Plan proche de la caméra plongeante par mètre de recul (_appliquerPortee) : 1/32 = un huitième de la hauteur de
  // la caméra à l'inclinaison la plus faible (recul · sin 15°), au-dessus de tout volume dès quelques mètres de recul.
  const PROCHE_PAR_RECUL = 1 / 32;
  // Rayon construit (tuiles, volumes, panneaux) que le recul peut atteindre (m). Au-delà, sol, plan au sol et
  // brouillard suivent la vue (_rayonVue), la scène non. 🩸 Vue de haut, tout le disque construit est à l'écran : le
  // coût suit ce rayon, pas le recul. Sans plafond, 150 m de recul = 345 m de tuiles, 50 ms par image et 29 s de
  // constructions saccadées en iPhone émulé ; à 100 m, ~22 ms et 1,5 s (ETUDE_VUE_3D.md).
  // ⚠️ contrat (décision produit) : ce plafond, PORTEE.max et RECUL.max sont la case 🛡️ « Limiter la portée » de la
  // tuile ⚙️ (_limitee), cochée par défaut ; décochée, portée jusqu'au plan entier (cran « Tout le plan »), recul
  // jusqu'à sa diagonale et scène construite sans plafond, au risque de la mémoire (message à la décoche).
  const RAYON_RECUL_MAX = 100;
  const ROTATION = 90;              // °/s
  const EPAISSEUR_MUR_LIGNE = 0.4;  // m
  const EPAISSEUR_FRONT = 0.3;      // m
  // Arc de soutènement (_arcSoutenement) : plein cintre en pierre de taille sur deux piédroits, paroi à paroi, clé au
  // ciel du niveau. ⚠️ contrat (décision produit) : on passe dessous ; jamais un obstacle (la règle du pas,
  // tracking.js > _OBST_TYPES, ne connaît pas `arc`), ni face où poser une forme, ni structure empruntée. Piédroits de
  // `pied` m en travers (au plus 20 % de la portée), claveaux de `ep` m d'épaisseur, `prof` m de profondeur le long
  // de la galerie, joints de `joint` m, un claveau tous les `claveau` m d'extrados (impair, `min` à `max`) ; clé
  // plus profonde de `cle` m ; imposte de `imposte` m débordant de `deborde` ; piédroits d'au moins `piedMin` m de
  // haut : plus large que le ciel ne le permet, l'arc est surbaissé (demi-ellipse). Portée sous `porteeMin` : rien.
  // Tympan : maçonnerie de même profondeur entre l'extrados, les piédroits, les parois et le ciel, faces reculées de
  // `retrait` m sous celles des claveaux ; joints entre claveaux bouchés au fond par un mortier reculé de `fond` m.
  // Matière et teinte (décision produit). 🧱 coupé : aplats à la couleur de la légende, nuancée de ± `nuance` par
  // claveau. 🧱 activé : pierre de taille texturée, partout à la teinte des parois de pierre (en tube comme en
  // chambre ou en rendu structures, quelle que soit la masse du niveau) — claveaux en pierre dressée (CLAVEAU), un
  // bloc de géométrie chacun, assombri d'au plus `nuance` ; piédroits et impostes dans l'appareil des parois (PIERRE),
  // à `piedroit` et `sommier` de la teinte ; tympan en moellons (BLOCAGE), à `tympan` ; faces des joints à
  // `mortier`.
  const ARC = { pied: 0.3, ep: 0.25, prof: 0.5, joint: 0.012, claveau: 0.32, min: 5, max: 15, cle: 0.04,
    imposte: 0.06, deborde: 0.03, piedMin: 0.6, porteeMin: 0.6, nuance: 0.1, mortier: 0.5, tube: 3,
    retrait: 0.005, fond: 0.006, piedroit: 0.92, sommier: 0.85, tympan: 0.94 };
  const LARGEUR_TRACE = 0.25;       // m
  // Itinéraire au sol (décision produit) : le dessin du trajet du jeu (addons/mkmg), à la couleur de l'itinéraire de
  // la carte (--kta-interaction ; le doré reste aux itinéraires publiés par l'équipe). Ruban PLEIN continu de
  // LARGEUR_ITI, liseré sombre (--kta-fond) de ITI.lisere sur chaque bord (le sol peut être clair : grain calcaire,
  // plan au sol, liseré vert d'un tracé dessous), chevrons « ^ » de sens --kta-fond (9,3:1 sur le ruban) tous les
  // ITI.pas m à partir de ITI.pas / 2, pointe vers l'arrivée, branches de ITI.chevron sur ITI.ep, ITI.dy au-dessus du
  // ruban. Posés à des abscisses fixes du trajet (ils ne glissent pas). Non éclairé : lisible hors du faisceau.
  const LARGEUR_ITI = 0.3;          // m
  const ITI = { lisere: 0.04, y: 0.05, pas: 2, chevron: 0.26, ep: 0.06, dy: 0.008 };
  // Marqueurs de l'itinéraire : disque et mât à chaque étape, 🏁 en panneau à l'arrivée (m).
  const MARQUEUR = { rayon: 0.25, mat: 0.6, epMat: 0.03, y: 0.055 };
  // Ronds d'intersection (option de la carte) : disque à la couleur du rond 2D, au-dessus des rubans des tracés.
  const ROND = { rayon: 0.35, cotes: 16, y: 0.04 };
  // Surlignage 📏 Distance totale (_majDistTot) : ruban plus large que le tracé (LARGEUR_TRACE), juste au-dessus de
  // son ruban au sol, sous les ronds et l'itinéraire, à la couleur du surlignage de la carte.
  const SURLIGNE = { larg: 0.5, y: 0.035 };
  // Joystick (téléphone) : débattement en px pour 0 → VITESSE, zone morte, course au-delà de `course` du
  // débattement tenu APPUI_LONG ; tailles de l'anneau et du bouton (px, posées par css/vue3d.css).
  const JOYSTICK = { debattement: 40, morte: 12, course: 0.85 };
  // Part de la hauteur du plan des deux volumes qui bouchent (même règle du pas, KtaGalerie) : ⚠️ contrat (décision
  // produit, révision du 14/11/2026) : Comblé (`remblais`) monte JUSQU'AU CIEL (comblement total) ; l'effondrement
  // garde 60 % (on voit par-dessus l'éboulis). Le long d'un tracé qui les traverse, la galerie est creusée dedans
  // (_volumeCreuse, couloir = KtaGalerie.dansCouloir).
  const HAUTEUR_ZONE = { remblais: 1, effondrement: 0.6 };
  // Effondrement : la hauteur des volumes posés « comme un éboulis » (cône d'un puits comblé, itinéraire enjambé).
  const HAUTEUR_REMBLAIS = HAUTEUR_ZONE.effondrement;
  // Comblé jusqu'au ciel : dessus un peu sous le plafond (pas de scintillement avec lui) ; faces du couloir décollées
  // de COULOIR_FACE vers l'intérieur (pas de scintillement avec la paroi d'un tube).
  const SOUS_CIEL = 0.004, COULOIR_FACE = 0.02;
  const PANNEAU = { l: 1.6, h: 0.5 };   // m : taille d'un panneau de POI de près
  // De près : rien sous PRES.min, fondu jusqu'à PRES.net ; jamais plus large que PRES.ecran de la largeur de l'écran
  // (au téléphone en portrait, un panneau de 1,6 m à 2 m couvrait tout l'écran).
  // `ecranEdition` : plafond en vue plongeante, plus large, pour qu'un panneau à icône garde ses lettres de
  // PANNEAU_LETTRE_MIN px sur un téléphone (393 px : 222 px de large).
  const PRES = { min: 1, net: 2.2, ecran: 0.45, ecranEdition: 0.6 };
  // Vue plongeante : un panneau de POI à lettres minimales fait toujours ~222 px de large ; dès qu'il couvre plus de
  // `sol` m de sol (un carrefour : il ne désigne plus un point, et l'écran d'un téléphone n'en tient plus qu'une
  // poignée — vers 30 m de profondeur), il se réduit à son icône de `px` px CSS (celle de la carte 2D), sans nom ;
  // le nom revient sous `solNom` m (hystérésis : pas de clignotement au bord). `toucher` : rayon (px) autour d'une
  // icône réduite qui la prend au doigt (_panneauVise). `opacite` : part perdue au bord de la scène (le panneau : 0,6).
  const PANNEAU_REDUIT = { sol: 12, solNom: 9, px: 28, toucher: 22, opacite: 0.3 };
  // Dé-chevauchement des panneaux à l'écran (_desencombrer) : grille de `cellule` px, `marge` px entre deux panneaux.
  // À hauteur d'yeux, seuls les panneaux à plus de `loinYeux` m peuvent être masqués (ceux de près ne bougent pas).
  const DESENCOMBRE = { cellule: 64, marge: 4, loinYeux: 12 };
  // Vignette photo du POI le plus proche (_majVignette) : `px` côté long de l'image réduite (cadre compris), `part`
  // hauteur rapportée à la largeur pleine d'un panneau (PANNEAU.l, avant sa coupe au texte), `ecart` part de sa
  // hauteur laissée au-dessus du panneau, `garde` avance du POI déjà montré (pas de clignotement entre deux POI).
  const VIGNETTE = { px: 256, cadre: 6, part: 0.45, ecart: 0.06, garde: 0.85 };
  const BRUIT_CAP = 2;              // ° : en suivi, un écart de cap plus petit (boussole) ne redessine pas
  const HAUTEUR_MUR = 0.98;         // vue d'édition : un mur passe sous pilier et front (_echelleMurs)
  // Sable calcaire : teinte de base du sol et des marches. Couleur de la scène, pas de la charte de l'UI.
  const COULEUR_CALCAIRE = "#c9b48c";
  const HACHURE_PAS = 0.6;   // m : période des hachures d'une zone inaccessible (sol et rideau)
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
  // Ciel de carrière (plafond, 🧱 activé ; _cielCarriere) : le banc laissé en place au toit, un joint de
  // stratification presque plan. `fissures` fissures longues en tous sens, bosses douces, taches larges, et peu de
  // traces d'outil (décision produit) : `passes` passes de pic par motif, de grandes plages nues entre elles. Plus
  // gris et plus sombre que le sol : le regard reste en bas. ⚠️ contrat (décision produit) : que des traits OUVERTS
  // (fissures, coups) — un contour fermé (plaque de banc, palier) se répète avec le motif et craquelle le plafond
  // d'une longue galerie. ⚠️ contrat : même `m` que SOL (une seule projection monde pour le sol et le plafond,
  // _dalleTexturee).
  // `trace` : une passe = `coups` coups droits, parallèles entre eux et régulièrement espacés de `pas` m le long
  // d'une rangée, tous à l'une des orientations `angles` (rad : une ou deux dominantes pour tout le motif) ; un
  // coup est long de `long` m (le même à `ecart` près dans sa passe), de rayon `rayon` m, creusé de `creux`
  // (hauteur dessinée) et assombri de `sombre` au fond. 🩸 Coups fins, rectilignes et de creux modéré, exprès : des
  // sillons larges et creux en faisceaux qui convergent se lisent comme les plis d'un tissu froissé, pas comme un
  // travail d'outil.
  const CIEL = { m: SOL.m, px: 256, couleur: "#c1b598", fissures: 11, passes: 6, grain: 0.07, relief: 2.6,
    trace: { angles: [0.55, 2.3], coups: [7, 13], long: [0.16, 0.3], ecart: 0.15, rayon: 0.02, pas: [0.055, 0.08],
      creux: 0.1, sombre: 0.1 }, graine: 89 };
  // Ordre de rendu du sol (carré qui suit et sol des galeries) : avant tout le reste, pour que le plan au sol
  // (PLAN_SOL.ordre) se pose dessus sans dépendre de la profondeur.
  const ORDRE_SOL = -0.6;
  // Transparents à hauteur d'yeux, réglage « Niveaux en transparence » : ceux des voisins d'abord, puis le voile du
  // niveau actif, avant ses propres transparents (eau, zones, rideaux).
  const ORDRE_FANTOME = -5, ORDRE_VOILE = -4;
  // 🩸 Sol (carré qui suit, pièces des galeries, sols des voisins : copies) reculé de quelques unités de profondeur :
  // eau (4 cm, profondeur stricte en tube), hachures, rubans et liserés posés dessus gagnent toujours, même quand la
  // profondeur ne sépare plus quelques centimètres (vue d'édition dézoomée : bandes et triangles du sol dans l'eau).
  // ⚠️ Facteur de pente NUL : il vaut un pixel de profondeur, des mètres au loin à angle rasant, et laissait passer
  // les volumes du niveau du dessous à travers le sol.
  const SOL_RECULE = { polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 4 };
  // Mode galerie : parois des galeries et des tubes en pierre de taille (🧱 Textures activé, PIERRE ci-dessous) ou
  // en moellons de calcaire taillés (🧱 coupé : assises horizontales à joints décalés, dessinées dans un canvas comme
  // le grain du sol), liseré au sol de la couleur du tracé, POI proches seulement. Pierre plus claire et plus grise
  // que le sol, joints de mortier : la paroi se détache du sol.
  const MOELLON = { couleur: "#d4c9b2", l: 0.4, h: 0.25, joint: 0.015 };   // teinte de base ; bloc et joint en m
  const MOELLONS_MOTIF = { l: 4, h: 4 };   // blocs par motif (1,6 × 1 m), répété en mètres sur la paroi
  const MOELLON_PX_M = 160;                // px du motif par mètre de paroi
  // Structures texturées (interrupteur 🧱 Textures de la tuile ⚙️, _textureDe) : appareil dessiné dans un canvas
  // (couleur et normal map), motif carré de `m` m sur `px` px (puissance de 2 : mipmaps). Coordonnées de texture en
  // mètres / m, posées face par face (_prisme). ⚠️ `px` borne le temps de dessin à l'ouverture (~4 ms par texture
  // de 256 px au PC, 4 fois plus au téléphone) : 512 px coûtait 0,4 s au téléphone ralenti, d'où le réglage
  // « Textures HD » (HD ci-dessous), coupé par défaut au doigt.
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
  // 2e masse (pilier-2, front-2) : la même roche, à peine plus chaude (teinte par sommet multipliée par la texture,
  // même matériau et même maillage que la 1re, blanche ; chacune nuancée par structure : NUANCE_ROCHE). Discrète
  // (décision produit) : on la devine, sans plus ; la distinction franche se lit 🧱 coupé (couleurs de la légende),
  // sur la carte 2D et la mini-carte. 🩸 Pas de second matériau : préparé au premier pilier de 2e masse, il
  // retardait d'une image le changement de niveau sous le fondu (WebKit).
  const MASSE_2 = { "pilier-2": true, "front-2": true }, TEINTE_MASSE_2 = "#eed6b8";
  // Face de roche de plus de `long` motifs (un front, le flanc d'un long pilier) : pans de `pan` motifs de long.
  // `essais` origines tirées par pan, la mieux raccordée en teinte gardée ; `ton` : cases par côté du motif pour
  // comparer les teintes (_tonRoche) ; `haut` : écart de v minimal (motifs) entre deux pans qui se suivent.
  const BRISE = { long: 2, pan: [1, 1.7], essais: 64, ton: 24, haut: 0.2 };
  // Nuance de roche par structure (🧱 activé, _nuanceRoche) : deux piliers voisins ne sortent plus du même moule. La
  // teinte de la structure (blanc, ou TEINTE_MASSE_2) est assombrie de 0 à `clair` et tirée vers le chaud ou le
  // froid d'au plus `chaud` (une composante abaissée : une couleur de sommet ne dépasse jamais 1). Discrète exprès.
  // ⚠️ contrat : les plages de la 1re et de la 2e masse ne se recouvrent pas (rapport bleu / rouge des sommets).
  const NUANCE_ROCHE = { clair: 0.16, chaud: 0.06 };
  // Textures HD (réglage de l'appareil, config.js > getVue3DTexturesHD ; sans effet 🧱 coupé) : chaque texture est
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
  // ⚠️ contrat (décision produit) : le mur en surface fermée (`mur`) est en parpaing, le mur tracé en ligne
  // (`mur-ligne`) en pierre de taille. La forme est portée par le type (isStructurePolylineType).
  // Pilier à bras : la roche des piliers, montée en assises de blocs (_pilierBras) ; 🧱 coupé, le bloc simple.
  const TEXTURE_TYPE = { "pilier-1": "roche", "pilier-2": "roche", "pilier-bras": "roche", "front-1": "roche",
    "front-2": "roche",
    "mur": "parpaing", "mur-ligne": "pierre" };
  // Pilier à bras (`pilier-bras`, 🧱 activé, _pilierBras) : pilier maçonné à la main, une colonne de blocs empilés en
  // assises du sol au plafond. `assise` m de haut visés (bornés à `min`..`max` assises, hauteurs tirées à ± `ecart`),
  // joints horizontaux et verticaux de `joint` m ouverts sur un cœur sombre (teinte × `coeurTeinte`) en retrait de
  // `coeur` m ; un bloc par assise ou deux (probabilité `deux`, partage à `partage` de la largeur, sens alterné d'une
  // assise à l'autre). Retrait de chaque bloc tiré dans `retrait` m (`bord` pour l'assise du pied et celle du
  // plafond : plus larges, le calage), puis décalé d'au plus `decale` m et tourné d'au plus `biais` rad, dans la marge
  // que le retrait laisse : aucun bloc ne sort du contour, aucun ne découvre le cœur. Nuance par bloc : × 1 − `nuance`
  // au plus. ⚠️ contrat : tirages de la graine de l'uid (_aleaGraine), jamais Math.random — le même pilier à chaque
  // ouverture et sur chaque appareil. Coût : 90 à 150 triangles par pilier (le prisme simple : 18), dans le lot
  // de la roche de la tuile — aucun maillage ni appel de dessin de plus (checkup-pilier-bras-3d.js).
  const PILIER_BRAS = { assise: 0.3, min: 6, max: 10, ecart: 0.22, joint: 0.016, coeur: 0.09, coeurTeinte: 0.3,
    deux: 0.7, partage: [0.38, 0.62], retrait: [0.015, 0.065], bord: [0.002, 0.012], decale: 0.03, biais: 0.05,
    nuance: 0.14 };
  const LISERE = 0.15;              // m
  // m : POI plus loin de l'axe d'un tracé = masqué en mode galerie (salles comprises). ⚠️ contrat : le rayon du
  // recalage du tracker (KtaGalerie.versGalerie), une seule valeur.
  const POI_GALERIE = window.KtaGalerie.PROCHE_M;
  const RECUL_PAROI = 0.08;         // m : POI hors du tube ramené contre la paroi, devant elle
  // POI danger : anneau au sol sous le panneau, rouge de la charte (--kta-erreur du thème sombre), non éclairé :
  // lisible hors du faisceau, éteint au loin par le brouillard comme le reste.
  const HALO = { r0: 0.45, r1: 0.7, y: 0.03, opacite: 0.85, fond: 0.18 };
  const MEMBRE = { rayon: 0.22, haut: 1.7, tete: 0.14 };   // m : silhouette d'un membre (extension)
  // Lampe frontale d'un membre (extension, _lampeMembre) : halo additif sur la tête, au blanc chaud de notre lampe
  // (`couleur`, celle du SpotLight de _monterScene) teinté de `teinte` de la couleur du membre. fog: false (vu au bout
  // d'une galerie, là où le brouillard a éteint la roche), profondeur testée (jamais à travers un pilier). `taille`
  // m, bornée à l'écran entre `pxMin` et `pxMax` px ; `jour` = force en Plein jour et en vue d'édition (scène
  // éclairée : discret). Une vraie lumière (SpotLight sans ombre, `distance` m) pour les `lumieres` membres les plus
  // proches de notre place, à moins de `portee` m : faisceau de `faisceau` rad devant lui si la présence donne un
  // cap (plus le cône visible `cone`, incliné de `inclinaison` rad vers le sol), sinon cône de `ouvert` rad vers le
  // bas (halo rond). 🩸 Sans ombre, cette lumière traverse la roche : sa portée reste courte exprès.
  const LAMPE_MEMBRE = { couleur: 0xfff1d6, teinte: 0.2, taille: 0.6, pxMin: 7, pxMax: 40, jour: 0.35, devant: 0.2,
    lumieres: 2, portee: 20, force: 4, distance: 7, decay: 1.5, faisceau: 0.6, ouvert: 1.45, penombre: 0.6,
    inclinaison: 0.25, cone: { long: 3, rayon: 0.6, opacite: 0.045 } };
  const PASSAGE = 2;                // m : distance d'un passage (POI jonction) qui montre 🪜
  // Panneau d'un passage (POI jonction) : lisible jusqu'à 1 m (là où 🪜 apparaît), effacé seulement sous 0,8 m.
  const PRES_PASSAGE = { min: 0.8, net: 1 };
  // Volumes des passages (_construireVolume) : `long` m sous le sol ou au-dessus du plafond (le reste se perd dans le
  // noir), escalier à `marches` marches, échelons tous les 0,3 m. Dimensions (escalier, puits, aération, largeur de la
  // galerie inclinée, cadre doré) : KtaGalerie.PASSAGE, d'où le tube s'ouvre sur la même emprise (galerieEmprise.js).
  const VOLUME = Object.assign({ long: 6, echelon: 0.3, marches: 10 }, window.KtaGalerie.PASSAGE);
  const COULEUR_FER = "#5e5a52";    // échelons, montants, grille : couleur de la scène, pas de la charte de l'UI
  // Accès de surface sans passage (_volumeAcces) : formes et dimensions dans KtaGalerie (ACCES, ACCES_DIM), d'où
  // leurs obstacles (cône, porte fermée) sont la règle du pas. Ici, ce que seule la 3D dessine (m) :
  // dalle sombre d'un accès fermé (esf, pef) à `fermeY` au-dessus du plafond, de `fermeEp` ; puits comblé (pc, psf) :
  // remblais à `comble` au-dessus du plafond ; puits bouché (pb) : dalle maçonnée de `boucheEp`, débordant de
  // `boucheDeborde` autour de la bouche, au ras du plafond.
  const DIM_ACCES = Object.assign({ fermeY: 2.5, fermeEp: 0.15, comble: 0.5, boucheEp: 0.06, boucheDeborde: 0.1 },
    window.KtaGalerie.ACCES_DIM);
  const COULEUR_DALLE = "#3b3731";  // dalle d'un accès fermé : couleur de la scène, sombre
  const COULEUR_FOND = "#2a2622";   // fond d'un bassin, sous l'eau
  // Porte d'un cavage (cao, caf) : battants de `ep` dans un cadre de fer de `cadre` (montants et linteau), hauteur
  // `haut` bornée par celle du plan ; au-dessus du linteau, la paroi jusqu'au plafond. Ouvert (cao) : battants
  // rabattus à 90° contre les parois. Bois dessiné (_bois) avec 🧱, couleur unie COULEUR_BOIS sinon.
  const PORTE = { haut: 2.1, cadre: 0.12, ep: 0.08, jeu: 0.02 };
  const COMBLE_ENFONCE = 0.05;      // m : comblement d'un cavage enfoncé dans la structure qu'il rejoint (_porte)
  const COULEUR_BOIS = "#4b3626";
  // Bois des battants (🧱) : un battant par motif (u en travers, v vers le haut), `planches` planches verticales,
  // `pentures` bandes de fer horizontales (centres en part de la hauteur) cloutées tous les `clou` px.
  const BOIS = { px: 256, couleur: "#5c412b", fer: "#3f3c38", planches: 5, pentures: [0.14, 0.5, 0.86], bande: 0.07,
    clou: 22, relief: 3, graine: 71 };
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
  // Profil du trou (t en part de `large`, y en part de `trou`, vers le haut) : sol droit, flancs bas, voûte surbaissée
  // (plus large que haut : on y passe en rampant, pas debout).
  const PROFIL_CHATIERE = [[-0.5, 0], [0.5, 0], [0.5, 0.7], [0.4, 0.9], [0.18, 1], [-0.18, 1], [-0.4, 0.9],
    [-0.5, 0.7]];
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
  const FAMILLE_PLAQUE = "'KTA Emoji', 'Bodoni Moda', 'Bodoni 72', Didot, 'Times New Roman', Georgia, serif";
  // Épure (epure) : trait gravé clair sur la paroi, `larg` m de trait, à `recul` m d'elle, centré à `y` m ; dessin
  // de `l` m (ligne, deux talons, une croix, une flèche). Géométrie seule : rien à couper avec 🧱. Couleur de la
  // scène (trait clair sur la pierre).
  const EPURE = { l: 1.2, y: 1.5, larg: 0.022, recul: 0.012, talon: 0.12, croix: 0.09, fleche: 0.1,
    couleur: "#d8cfb8" };
  // Portail (portail, liaison inter-plan) : cadre de porte de `l` × `h` m (au moins `plafond` m sous le plafond),
  // montants et linteau de `bord` m, `ep` m devant la paroi ; lumineux à --kta-interaction (jetons sombres) si le
  // point a une liaison, éteint (COULEUR_PORTAIL_ETEINT) sinon.
  const PORTAIL = { l: 1, h: 2, plafond: 0.1, bord: 0.09, ep: 0.08, recul: 0.005 };
  const COULEUR_PORTAIL_ETEINT = "#3d4048";   // couleur de la scène : un cadre de fer sombre
  // Véhicule (vehicule, _vehicule) : petite voiture à hayon, dimensions et obstacle dans KtaGalerie
  // (ACCES_DIM.vehicule*). ⚠️ contrat : toute la forme tient dans le rectangle au sol de l'obstacle et sous
  // vehiculeH (borné sous le plafond) — `marge` m de retrait sur chaque face. Caisse de `garde` m au-dessus du sol
  // jusqu'à la ceinture (`caisse` m), habitacle jusqu'au toit, flancs rentrés de `devers` m en haut des vitres ;
  // quatre roues de `roue` m de rayon et `roueL` m de large à `cotes` pans, axes à 0,2 m + un rayon des bouts,
  // dans des passages de roue de `passage` m de jeu. Profil (`profil`) : stations de l'avant (u = 1) à l'arrière
  // (u = −1), en parts de la demi-longueur — [u, demi-largeur (part), bas, ceinture (m pour une ceinture de
  // `caisse`), habitacle (0 : capot ou coffre, 1 : toit)] ; les passages de roue ajoutent leurs stations.
  // Couleurs de la scène, sobres (pas de la charte de l'UI) ; 🧱 activé, la poussière (`poussiere`) gagne le bas de
  // caisse (`voile` : part au sol, part au toit) et les faces à plat (`depot`), moins les vitres et les pneus.
  const VEHICULE = { garde: 0.2, caisse: 0.8, roue: 0.28, roueL: 0.18, cotes: 16, marge: 0.012, devers: 0.11,
    passage: 0.06,
    profil: [[1, 0.8, 0.34, 0.62, 0], [0.965, 0.93, 0.24, 0.67, 0], [0.9125, 0.98, 0.2, 0.7, 0],
      [0.4875, 1, 0.2, 0.77, 0], [0.4, 1, 0.2, 0.8, 0], [0.1, 1, 0.2, 0.8, 1], [-0.4875, 1, 0.2, 0.8, 1],
      [-0.9125, 0.98, 0.2, 0.82, 0], [-0.965, 0.93, 0.24, 0.7, 0], [-1, 0.82, 0.34, 0.6, 0]],
    carrosserie: "#5a6a72", bas: "#2b2e32", dessous: "#17181a", vitre: "#1d2228", pneu: "#1b1b1b",
    jante: "#8d9196", moyeu: "#4a4d52", phare: "#d8d2bc", feu: "#7a2a22", poussiere: "#b3a585",
    voile: [0.26, 0.03], depot: 0.08 };
  // Tôle du véhicule (🧱 activé ; _toleUsee) : carte claire qui module la couleur des sommets — peinture passée en
  // plaques larges, coulures verticales, piqûres de rouille, grain ; relief à peine bosselé. Motif de `m` m,
  // coordonnées de texture en motifs. Une seule carte pour toute la voiture, vitres et pneus compris (la
  // poussière ne choisit pas) : aucun appel de dessin de plus que le lot opaque qu'elle remplace.
  const TOLE = { m: 1, px: 256, couleur: "#f2eee4", plaques: 0.16, coulures: 0.07, piqures: 45, grain: 0.06,
    relief: 1.4, graine: 113 };
  // Ossuaire (_ossuaire) : pan de `h` m au plus, `plafond` m sous le ciel au moins ; bouts d'os de `bout` m tous les
  // `pas` m, rangées de `rang` m, en relief de `relief` m sur le fond, dôme de `dome` m à `cotesOs` pans ; crânes de
  // `l` × `h` × `p` m tous les `pas` m, `avance` m devant le pan, `longs` fuseaux, parallèles `lats` (rad) ; `rangs` :
  // [bas, haut (parts de la hauteur), genre]. Couleurs de la scène : ivoire sale, une teinte tirée par os et crâne.
  // 🩸 Coût : ~1 150 triangles (bouts d'os ×5, crânes ×40) ; plus d'os ou de pans le font vite doubler.
  const OSSUAIRE = { h: 1.6, plafond: 0.25, bout: 0.1, pas: 0.13, rang: 0.105, relief: 0.03, dome: 0.024,
    cotesOs: 5, cranes: { l: 0.16, h: 0.15, p: 0.09, pas: 0.24, avance: 0.03, longs: 5,
      lats: [-0.9, -0.2, 0.5, 1.1, Math.PI / 2] },
    rangs: [[0, 0.3, "os"], [0.3, 0.42, "cranes"], [0.42, 0.72, "os"], [0.72, 0.84, "cranes"], [0.84, 0.93, "os"],
      [0.93, 1, "couronne"]],
    os: ["#a89773", "#968462", "#b5a37f", "#8a7958", "#9e8c69", "#7f6f52"], fond: "#2a241c",
    crane: ["#b3a27e", "#a39170", "#bcab88"], orbite: "#17130e" };
  // Outil de carrier (_outilCarrier, concasseur) : dimensions et obstacle dans KtaGalerie (ACCES_DIM.outil*) ; roues
  // de `roue` m de rayon (jante de `jante` m, `roueL` de large, moyeu de `moyeu`, `rayons` rayons) à `roueRetrait`
  // m des bouts ; caisse du broyeur de `caisse` m de haut, `caisseB` de demi-largeur ; trémie évasée de `evase` m ;
  // volant de `volant` m ; moteur de `moteurR` × `moteurL` m, poulie de `poulie` m ; `cotes` faces par cercle ; rouille
  // tirée par pièce dans `rouilles` (brun-orangé oxydé), moteur gris acier sale.
  const OUTIL = { roue: 0.32, jante: 0.05, roueL: 0.06, moyeu: 0.05, rayons: 6, roueRetrait: 0.42, caisse: 0.62,
    caisseB: 0.36, evase: 0.18, volant: 0.26, moteurR: 0.17, moteurL: 0.45, poulie: 0.09, cotes: 10,
    rouilles: ["#4a2c1c", "#5c3520", "#3d2418", "#62402a", "#523222", "#33211a", "#6a4529"], rouilleSombre: "#2f1c12",
    metal: "#4a4642", moteur: "#55585a", courroie: "#1d1916", creux: "#241b16" };
  // Fontis (_fontis) : cloche de `r` m de rayon au ciel, qui monte de `haut` m ; `profil` : [hauteur au-dessus du
  // ciel (m), part du rayon] ; `roche` : teinte par anneau (matériau non éclairé : la lampe n'y porte pas), fondue
  // au noir vers le haut ; `cotes` faces.
  const FONTIS = { r: 0.65, haut: 2.4, cotes: 12,
    profil: [[0, 1], [0.3, 0.95], [0.8, 0.78], [1.3, 0.56], [1.8, 0.34], [2.15, 0.16]],
    roche: ["#241f19", "#120f0c", "#070605", "#020202", "#000000"] };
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
  const PASSAGE_ITI = 3;           // m : itinéraire à moins de cette distance de l'arrivée → cap vers sa consigne
  const ATTENTE_REPRISE = 8000;     // ms d'écran visible sans contexte avant de renoncer à la reprise
  const SEUIL_RECALAGE = 0.5;       // m d'écart avec le tracker sous lequel « Je suis ici ? » ne se pose pas
  // Chevrons au sol sur l'itinéraire, de sa position vers la prochaine consigne : un tous les `pas` m (posés à des
  // abscisses fixes du trajet : ils ne glissent pas quand on avance), sur `long` m au plus ; taille en m.
  const CHEVRON = { pas: 2, long: 30, l: 0.4, ep: 0.09, y: 0.07 };
  const GUIDAGE_MS = 250;           // ms entre deux lectures du guidage (bandeau, chevrons)
  // ⚠️ contrat (décision produit) : en libre, place 3D à plus de `ecartM` du trajet (tronçons de son niveau ; aucun =
  // écart) pendant `tenirMs`, au plus un recalcul toutes les `entreMs`, et pas deux du même endroit (`repriseM` à
  // parcourir depuis le dernier, réussi ou non : un départ hors des galeries garde son raccord à vol d'oiseau). 8 m =
  // la tolérance « sur le trajet » de la 2D sans navigation intelligente et de la coupe derrière (une salle large ou
  // un regard dans une galerie voisine ne recalcule rien) ; 2 s ≈ 5 m de marche au pas de la vue (on s'est engagé
  // ailleurs, ce n'est pas un écart d'un instant) ; 5 s bornent le coût d'un calcul sur un grand plan.
  const RECALCUL_LIBRE = { ecartM: 8, tenirMs: 2000, entreMs: 5000, repriseM: 8 };
  // Survol de l'itinéraire (_majSurvol) : ce qui est propre à la caméra. Vitesses, ralenti aux étapes et distances du
  // trajet : itiSurvol.js > REGLES, la règle commune avec la carte 2D. Regard `regard` m devant sur le trajet, tourné
  // à `virage` /s (× √fois) ; yeux baissés de `tangage` rad pour voir le ruban ; `fondu` m : départ plus loin que cela
  // = fondu au noir. Vu d'en haut : demi-longueur de la flèche = `fleche` × recul de la caméra, `flecheMin` m au moins.
  const SURVOL = { regard: 3, virage: 4, tangage: -0.1, fondu: 1, fleche: 0.04, flecheMin: 0.3 };
  // ⚠️ contrat (décision produit) : `n` appuis vers le bas (▼ du pavé, ↓ / S, coup bref du joystick vers le bas) en
  // moins de `ms`, sans autre commande de déplacement entre deux → `kta:vue3dCode` (detail.code = "bas6"). Coup de
  // joystick : relâché moins de `coup` ms après la sortie de la zone morte, toujours à plus de `angle`° de l'avant.
  const CODE_BAS = { n: 6, ms: 2000, coup: 500, angle: 135 };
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
  let _dernierGl = null;            // contexte de la dernière vue fermée (checkup : libéré ou non)
  let _derniereFermeture = null;    // "utilisateur" | "contexte" (checkup)
  // « Voir sur la carte » : surbrillance du contour sur la carte (ms) ; dernier objet montré (checkup).
  const SURBRILLANCE_MS = 5000;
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
        .then(function (m) { THREE = m; return m; })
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

  // POI montrés par les filtres de la carte (session et calques), tous niveaux.
  function _pointsMontres() {
    return _filtrer(_tab(window.getEditorPoints), _tab(window.getAllEmbeddedPoints), "tags", _premierTag);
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
  function _itiDuNiveau(sessionRoads, niveau) {
    const itiDuNiveau = [];
    if (!_permisGreffe("itineraire")) return itiDuNiveau;
    sessionRoads.forEach(function (r) {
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
        // Escalier en niche : au pied de la volée, contre la paroi (le centre est à 2,5 m de l'axe, hors de portée
        // de qui passe dans la galerie).
        const pl = window.KtaGalerie.placePassage(p, niveau, _e.rendu);
        const pied = pl && pl.niche ? window.KtaGalerie.PASSAGE.escalier[0] / 2 * _e.sc : 0;
        const ici = pl ? { x: pl.x - Math.cos(pl.ang) * pied, y: pl.y - Math.sin(pl.ang) * pied } : p;
        const cibles = nv.filter(function (n) { return n !== niveau; }).map(function (n) {
          const a = raccord(n);
          return { niveau: n, x: a ? a.x : Number.NaN, y: a ? a.y : Number.NaN };
        });
        out.push({ x: ici.x, y: ici.y, poi: p, cibles: cibles });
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
  function _solPlace() { return _solEn(_e.pos.x / _e.sc, _e.pos.y / _e.sc); }
  function _solEn(x, z) {
    const q = _surPente(x, z, 0);
    return q ? q.dy : _solMasse(x, z);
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
  // niveau de la zone (_etendueDebouche).
  // Niveau du dessous entremêlé (D < sa hauteur) : aucune roche, le trou suit l'union des vides.
  // Garde-fou : scripts/smoke/checkup-debouche.js.
  const DEBOUCHE = { hyst: 0.15, sonde: 0.05, eps: 0.01 };
  // pas des maillages : masseSol.js (KtaMasseSol), la règle partagée avec la fiche et l'itinéraire.
  // Ruban d'un tracé sur une masse au sol (_rubanSol) : marche (m) au-delà de laquelle on cherche un front, nombre de
  // pas de dichotomie (0,5 m / 2^10 ≈ 0,5 mm), décollement de la contremarche vers le côté bas (m).
  const FRONT_RUBAN = { seuil: 0.05, iter: 10, decolle: 0.01 };
  // Dessus et rampes d'un remblai (masse au sol positive, 🧱) : le sol damé du niveau multiplié par ce facteur —
  // même famille, assez sombre pour distinguer la masse du sol qui l'entoure (_matsPente().solMasse).
  const MASSE_SOL_SOMBRE = 0.6;
  const MASSE = { pas: window.KtaMasseSol.PAS, triMax: 2000, debout: 1.8, courbe: 1,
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
  // dessine, contrat : DEBOUCHE).
  function _horsDebouchesActifs(d) {
    const N = _e.niveau;
    d.zones = d.zones.filter(function (z) { return !_deboucheVers(z, N); });
    d.structures = d.structures.filter(function (s) { return !_plongeIci(s); });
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
  // débouché (contrat : DEBOUCHE) → { z, d } | null. Elle est du niveau de la zone ou de celui du dessous, en volume
  // (ni ligne, ni arc, ni pilier à bras : posé à la main sur un sol qui n'existe plus). Jamais en rendu galerie
  // (aucune structure). En cache par objet, jusqu'au prochain _reindexer.
  // ⚠️ contrat (décision produit) : une structure du niveau de la ZONE est prise dès qu'une PARTIE d'elle est
  // au-dessus du trou percé (contour et structure se recoupent, ou l'un contient l'autre) : elle descend ENTIÈRE,
  // même à cheval sur le bord ou centrée hors du contour — vue d'en bas, aucune structure du dessus ne reste
  // suspendue. Une structure du niveau du DESSOUS ne monte que si son centre est dans le contour (à cheval, elle
  // dresserait un pilier fantôme sur le sol du niveau de la zone, hors du trou).
  function _structureDansTrou(s) {
    const e = _e;
    if (e.rendu === "galerie" || !s || !Array.isArray(s.points) || s.points.length < 3) return null;
    if (!e.dansTrou) e.dansTrou = new WeakMap();
    if (e.dansTrou.has(s)) return e.dansTrou.get(s);
    let r = null;
    const L = _zonesDebouche();
    if (L.length && s.type !== "arc" && s.type !== "pilier-bras" && !_estLigne(s.type)) {
      const lvl = Number.isInteger(s.level) ? s.level : 0, c = _centreM(s.points, e.sc);
      const S = s.points.map(function (q) { return [q.x / e.sc, q.y / e.sc]; });
      for (let i = 0; i < L.length && !r; i++) {
        const d = L[i].d;
        if (lvl !== d.niveau && lvl !== d.dessous) continue;
        const p = _percesDe(L[i].z, d.dessous);
        if (p.aucun) continue;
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
  // (contrat : DEBOUCHE). Filtres de la carte appliqués.
  function _plongeantsDe(niveau) {
    if (_e.rendu === "galerie" || niveau !== _e.niveau || !_zonesDebouche().length) return [];
    return _filtrer(_tab(window.getStructures), _tab(window.getAllEmbeddedStructures), "structTypes", function (o) {
      return o.type;
    }).filter(_horsTrace).filter(_plongeIci);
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
    return out;
  }

  // Sol (m, négatif pour un sol abaissé) de la masse `m` en (x, z) m, la place supposée dans son contour. Débouché :
  // là où il ne perce pas, jamais plus bas que son fond borgne ; emprunté (m.decale = D), de 0 au pied à D en haut,
  // au-dessus du sol du niveau de la scène.
  function _solMasseDe(m, x, z) {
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
      // Débouché emprunté : il n'existe pour ce niveau que là où il perce (son fond borgne est dans le plancher).
      if (m.decale && !_perce(m.perces, x, z)) continue;
      const s = _solMasseDe(m, x, z);
      if (s > haut) { haut = s; mh = m; }
      if (s < bas) { bas = s; mb = m; }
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

  // Vide restant (m) au-dessus d'une masse en (x, z) m ; Infinity hors masse, sur un sol abaissé (plus de vide que le
  // niveau : rien ne change) ou dans une galerie inclinée (sa règle).
  function _videMasse(x, z) {
    const e = _e;
    if (!e.masses || !e.masses.length || _surPente(x, z, 0)) return Infinity;
    const q = _masseSous(x, z);
    // Débouché emprunté : le plafond du niveau est ouvert sur son contour, on monte vers le niveau du dessus.
    return q.sol > 0 && !(q.m && q.m.decale) ? e.hauteur - q.sol : Infinity;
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
  // (leur règle, _surPente) et hors masse.
  function _ralentiMasse(ux, uz) {
    const e = _e;
    if (!e.masses || !e.masses.length) return 1;
    const x = e.pos.x / e.sc, z = e.pos.y / e.sc;
    if (_surPente(x, z, 0)) return 1;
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
    if (!e.masses || !e.masses.length) return false;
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
      if (cy < 0) { cx = -cx; cy = -cy; cz = -cz; }
      lot.tri(a, b, c, [cx / l, cy / l, cz / l], ombre(cy / l), uv(a, b, c));
    };
    // Galerie : une case toute dans la roche (aucun coin dans l'emprise) n'est pas dessinée — vue d'en haut, la masse
    // ne déborde pas du tube de plus d'une case ; ce qui dépasse reste derrière les parois.
    const G = window.KtaGalerie, sc = _e.sc, niv = _e.niveau === null ? undefined : _e.niveau;
    // Sol abaissé : rien n'est coupé (il passe sous les parois du tube jusqu'à son contour, fermé par ses pans).
    const dansRoche = function (x0, z0, x1, z1) {
      if (!_e.galerie || m.H < 0 || !G || typeof G.dedans !== "function") return false;
      return !G.dedans(x0 * sc, z0 * sc, niv) && !G.dedans(x1 * sc, z0 * sc, niv) &&
        !G.dedans(x1 * sc, z1 * sc, niv) && !G.dedans(x0 * sc, z1 * sc, niv) &&
        !G.dedans((x0 + x1) / 2 * sc, (z0 + z1) / 2 * sc, niv);
    };
    const R = db ? _e.pansDebouche || (_e.pansDebouche = { roche: 0, tranche: 0, ouverts: 0, flanc: 0, marches: 0,
      percees: 0, borgnes: 0 }) : null;
    const ciel = db ? Math.min(m.decale, m.decale - db.D + db.hDessous) : 0;
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        const c = _caseDe(g, i, j), x0 = c[0], z0 = c[1], x1 = c[2], z1 = c[3];
        if (dansRoche(x0, z0, x1, z1)) continue;
        const poly = _decouperCase(m.ring, x0, z0, x1, z1);
        if (poly.length < 3) continue;
        if (db) {
          const perce = _perceCase(m.perces, i, j);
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
        let tris;
        if (poly.length === 3 || poly.length === 4) tris = poly.length === 3 ? [[0, 1, 2]] : [[0, 1, 2], [0, 2, 3]];
        else {
          try {
            const v2 = poly.map(function (q) { return new THREE.Vector2(q[0], q[1]); });
            tris = THREE.ShapeUtils.triangulateShape(v2, []);
          } catch (err) { continue; }
        }
        tris.forEach(function (t3) { tri(v3[t3[0]], v3[t3[1]], v3[t3[2]]); });
      }
    }
    // Sol abaissé qui débouche : ses bords suivent la roche et l'union des vides (_pansDebouche).
    if (m.debouche) _pansDebouche(P, m, pas, solCase);
    // Pans : le long de chaque bord, du sol (0) au dessus calculé (ou au fond, tournés vers l'intérieur, pour un sol
    // abaissé) ; nuls (talus) là où le bord est ouvert.
    for (let i = 0; !m.debouche && i < m.ring.length; i++) {
      const p = m.ring[i], q = m.ring[(i + 1) % m.ring.length];
      const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      const k = Math.max(1, Math.ceil(l / pas)), n = m.H < 0 ? [-dz / l, 0, dx / l] : [dz / l, 0, -dx / l];
      for (let j = 0; j < k; j++) {
        const ax = p[0] + dx * j / k, az = p[1] + dz * j / k;
        const bx = p[0] + dx * (j + 1) / k, bz = p[1] + dz * (j + 1) / k;
        const ha = H(ax, az), hb = H(bx, bz);
        if ((Math.abs(ha) < 0.01 && Math.abs(hb) < 0.01) || dansRoche(ax, az, bx, bz)) continue;
        const A = [ax, 0, az], B = [bx, 0, bz], Bh = [bx, hb, bz], Ah = [ax, ha, az];
        const su = function (a, b, c) {
          return P.tex ? [a[0] / mp + a[2] / mp, a[1] / mp, b[0] / mp + b[2] / mp, b[1] / mp, c[0] / mp + c[2] / mp,
            c[1] / mp] : undefined;
        };
        const cp = ombreDe(P.col, P.tex, 0);
        if (Math.abs(ha) > 0.01) lp.tri(A, B, Ah, n, cp, su(A, B, Ah));
        if (Math.abs(hb) > 0.01) lp.tri(B, Bh, Ah, n, cp, su(B, Bh, Ah));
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

  // Bords d'un sol abaissé qui débouche (contrat : DEBOUCHE), par morceaux de `pas` m, dans le lot des pans `P`
  // ({ lot, col, tex, motif }). Repère du contexte : b = sol du niveau de la zone (m.decale), fond = b − D (sol du
  // niveau du dessous), ciel = fond + sa hauteur. Par morceau, la classe de la case juste dedans et son sol s :
  //   borgne : paroi [s, b], le bord d'un sol abaissé ordinaire ;
  //   percée : roche [max(ciel, s), b], le plancher traversé, toujours ; tranche [s, ciel] seulement là où le niveau
  //            du dessous n'a PAS de vide juste dehors (la limite de son vide : sa propre règle du pas y arrête) ;
  //            flanc [fond, s], le corps de la pente vu du niveau du dessous.
  // Relevé dans e.pansDebouche ({ roche, tranche, ouverts, flanc, marches, percees, borgnes }), lu par
  // etat().debouches.
  function _pansDebouche(P, m, pas, solCase) {
    const e = _e, d = m.debouche, b = m.decale, fond = b - d.D, ciel = Math.min(b, fond + d.hDessous);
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
        if (_bandeDebouche(P, A, B, Math.max(ciel, sa), b, Math.max(ciel, sb), b, n)) R.roche++;
        const ox = mx - n[0] * DEBOUCHE.sonde, oz = mz - n[2] * DEBOUCHE.sonde;
        if (V.partout || V.vide(ox * e.sc, oz * e.sc)) {
          if (ciel - Math.min(sa, sb) > DEBOUCHE.eps) R.ouverts++;
        } else if (_bandeDebouche(P, A, B, sa, ciel, sb, ciel, n)) R.tranche++;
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
      if (m.decale) {
        trou(ici.plafond, e.hauteur, perces);
        trou(ici.sol, 0, perces);
        if (autre) trou(autre.sol, m.decale, [m.ring]);
      } else {
        trou(ici.sol, 0, [m.ring]);
        if (autre) {
          trou(autre.plafond, -d.D + d.hDessous, perces);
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
    const x = e.pos.x / e.sc, z = e.pos.y / e.sc;
    if (_surPente(x, z, 0)) return false;
    const m = _masseDebouche(x, z);
    if (!m) return false;
    const d = m.debouche, s = _solMasseDe(m, x, z) - m.decale, hy = Math.min(DEBOUCHE.hyst, d.D / 8);
    // s : sol dans le repère du niveau de la zone (0 en haut, −D au fond).
    if (m.decale ? s <= -d.bascule + hy : s >= -d.bascule - hy) return false;
    const descend = !m.decale;
    const cfg = window.APP_CONFIG || {};
    e.niveauLibre = d.autre;
    e.actifVu = Number.isInteger(cfg.activeLevel) ? cfg.activeLevel : 0;
    e.changementsNiveau++;
    e.debouchesFranchis = (e.debouchesFranchis || 0) + 1;
    console.log("[Vue3D] sol abaissé qui débouche : passage au niveau " + d.autre);
    _reindexer();
    if (descend) _degager();
    _majPassage();
    _annoncerNiveau();
    e.sale = true;
    return true;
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
        t.r.push({ type: r.type, a: a, b: b, s0: r.abscisses ? r.abscisses[j] : 0 });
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
  // `uv` facultatif : [ua, va, ub, vb, uc, vc] (lots texturés : sol, plafond, parois du mode galerie).
  Lot.prototype.tri = function (a, b, c, n, col, uv) {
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

  Lot.prototype.geometrie = function () {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(this.n), 3, true));
    g.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(this.c), 3, true));
    if (this.uv.length) g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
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
    const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
    const cle = p[0].toFixed(2) + "," + p[1].toFixed(2) + "," + q[0].toFixed(2) + "," + q[1].toFixed(2);
    const alea = _aleaGraine(_hachage("pan," + cle)), T = _tonRoche(), nt = BRISE.ton, sig = [];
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
      const a = [p[0] + dx * s / l, p[1] + dz * s / l], b = [p[0] + dx * (s + pan) / l, p[1] + dz * (s + pan) / l];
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
      if (lot.ombre) _faceOmbree(lot, a, b, y0, y1, n, col, u, u1, m, dv);
      else {
        lot.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], n, col,
          [u, y0 / m + dv, u1, y0 / m + dv, u1, y1 / m + dv, u, y1 / m + dv]);
      }
      s += pan;
    }
    _pansReleves().longues.set(cle, sig);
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
  // pas le même dessin. ⚠️ contrat : la même pour un remblais en chambre (_prisme) et découpé au tube (_remblaisGalerie).
  function _origineMotif(ring, m) { return ((ring[0][0] * 0.37 + ring[0][1] * 0.61) % m + m) % m; }

  // Mur d'épaisseur réelle le long d'une polyligne : un pavé par segment, prolongé d'une demi-épaisseur aux deux
  // bouts pour fermer les angles. `m` : texture comme _prisme, l'appareil suit la longueur parcourue.
  function _murLigne(lot, points, sc, ep, h, col, m) {
    const p0 = points[0];
    let parcouru = m && p0 ? ((p0.x / sc * 0.37 + p0.y / sc * 0.61) % m + m) % m : 0;
    _pavesLigne(points, sc, ep).forEach(function (q) {
      _prismePied(lot, q.ring, h, col, true, m, m ? parcouru : undefined);
      parcouru += q.l;
    });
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
    const ux = (bx - ax) / L, uz = (bz - az) / L, cols = _couleursIti(), m = ITI.lisere, w = LARGEUR_ITI / 2;
    const mc = _morceauxIti(ax, az, ux, uz, L);
    for (let i = 0; i < mc.length; i++) {
      const h = mc[i].h, e0 = i === 0 ? w : 0, e1 = i === mc.length - 1 ? w : 0;
      const q0 = mc[i].d0 - e0, q1 = mc[i].d1 + e1, m0 = e0 ? m : 0, m1 = e1 ? m : 0;
      // Sur une masse au sol, le ruban suit le talus : morceaux de MASSE.pas m au plus, inclinés de bout en bout.
      const k = _masseSurSegment(ax + ux * q0, az + uz * q0, ax + ux * q1, az + uz * q1)
        ? Math.max(1, Math.ceil((q1 - q0) / MASSE.pas)) : 1;
      const y = function (q) {
        if (k === 1) return h;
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

  // ── Itinéraire par-dessus un volume (mécanisme gardé, aucun type ne s'en sert) ─────────────────────────────
  // ⚠️ contrat : pour un type de ITI_SUR, ruban, chevrons (de sens et de guidage) et marqueurs de l'itinéraire passent
  // PAR-DESSUS la zone dessinée (zones montrées du niveau, _collecter) : posés sur son dessus à leur hauteur propre, une
  // contremarche verticale à ITI_FACE devant la face là où le trajet y entre et en sort. Comblé et effondrement n'y
  // sont plus (révision du 14/11/2026) : le tracé y creuse la galerie (_volumeCreuse), l'itinéraire y passe au sol.
  // Le tracé 2D ne change pas ; les rubans des tracés suivent le sol local (_rubanSol).
  const ITI_SUR = {};
  const ITI_FACE = 0.03;   // m : contremarche décollée de la face (pas de scintillement)

  // Volumes que l'itinéraire enjambe → [{ ring (m), x0, z0, x1, z1 }]. Refaits à _reindexer.
  function _volumesIti(zones) {
    const sc = _e.sc, out = [];
    zones.forEach(function (z) {
      if (!z || !ITI_SUR[z.type] || !Array.isArray(z.points)) return;
      const ring = _anneau(z.points, sc);
      if (ring.length < 3) return;
      const v = { ring: ring, x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
      ring.forEach(function (q) {
        v.x0 = Math.min(v.x0, q[0]); v.x1 = Math.max(v.x1, q[0]); v.z0 = Math.min(v.z0, q[1]); v.z1 = Math.max(v.z1, q[1]);
      });
      out.push(v);
    });
    return out;
  }

  // Hauteur (m) du dessus du volume sous (x, z), 0 hors volume.
  function _dessusIti(x, z) {
    const l = _e.volumesIti;
    if (!l || !l.length) return _solMasse(x, z);
    for (let i = 0; i < l.length; i++) {
      const v = l[i], a = v.ring;
      if (x < v.x0 || x > v.x1 || z < v.z0 || z > v.z1) continue;
      let r = false;
      for (let j = 0, k = a.length - 1; j < a.length; k = j++) {
        const p = a[j], q = a[k];
        if ((p[1] > z) !== (q[1] > z) && x < (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]) + p[0]) r = !r;
      }
      if (r) return Math.max(v.h !== undefined ? v.h : _e.hauteur * HAUTEUR_REMBLAIS, _solMasse(x, z));
    }
    return _solMasse(x, z);
  }

  // Segment de (ax, az), direction (ux, uz), longueur L (m) coupé aux bords des volumes → [{ d0, d1, h, face }] (d en
  // m depuis le début) ; face = direction normée du bord franchi à d0 (morceaux suivants).
  function _morceauxIti(ax, az, ux, uz, L) {
    const vols = _e.volumesIti || [], coupes = [], bx = ax + ux * L, bz = az + uz * L;
    const mx0 = Math.min(ax, bx), mx1 = Math.max(ax, bx), mz0 = Math.min(az, bz), mz1 = Math.max(az, bz);
    vols.forEach(function (v) {
      if (v.x1 < mx0 || v.x0 > mx1 || v.z1 < mz0 || v.z0 > mz1) return;
      for (let j = 0, k = v.ring.length - 1; j < v.ring.length; k = j++) {
        const p = v.ring[k], q = v.ring[j], ex = q[0] - p[0], ez = q[1] - p[1], d = ux * ez - uz * ex;
        if (Math.abs(d) < 1e-12) continue;
        const rx = p[0] - ax, rz = p[1] - az, t = (rx * ez - rz * ex) / d, u = (rx * uz - rz * ux) / d;
        if (t <= 0 || t >= L || u < 0 || u > 1) continue;
        const el = Math.hypot(ex, ez);
        coupes.push({ d: t, face: { ex: ex / el, ez: ez / el } });
      }
    });
    coupes.sort(function (a, b) { return a.d - b.d; });
    coupes.push({ d: L, face: null });
    const out = [];
    let d0 = 0, face = null;
    coupes.forEach(function (c) {
      if (c.d - d0 > 1e-6) {
        const dm = (d0 + c.d) / 2;
        out.push({ d0: d0, d1: c.d, h: _dessusIti(ax + ux * dm, az + uz * dm), face: face });
        d0 = c.d;
      }
      face = c.face || face;
    });
    return out;
  }

  // Contremarche du ruban en (cx, cz) (m) sur la face de direction `face`, de la hauteur hA à hB : bande verticale
  // dans le plan de la face, côté bas, à ITI_FACE devant elle, aussi large que le ruban vu sous l'angle d'entrée.
  function _contremarche(lot, cx, cz, ux, uz, face, hA, hB, cols) {
    if (!face) return;
    const ex = face.ex, ez = face.ez, haut = hB > hA ? -1 : 1;
    let nx = -ez, nz = ex;
    if ((nx * ux + nz * uz) * haut < 0) { nx = -nx; nz = -nz; }
    const sin = Math.max(0.35, Math.abs(ux * ez - uz * ex));
    const y0 = Math.min(hA, hB) + ITI.y, y1 = Math.max(hA, hB) + ITI.y;
    const bande = function (larg, off, col) {
      const w = larg / 2 / sin, px = cx + nx * off, pz = cz + nz * off;
      lot.quad([px - ex * w, y0, pz - ez * w], [px + ex * w, y0, pz + ez * w], [px + ex * w, y1, pz + ez * w],
        [px - ex * w, y1, pz - ez * w], [nx, 0, nz], col);
    };
    bande(LARGEUR_ITI + 2 * ITI.lisere, ITI_FACE, cols.lisere);
    bande(LARGEUR_ITI, ITI_FACE + 0.005, cols.ruban);
  }

  // Couleurs de l'itinéraire, jetons du thème sombre (la scène est noire dans les deux thèmes) : ruban
  // --kta-interaction, liseré et chevrons de sens --kta-fond.
  function _couleursIti() {
    const e = _e;
    if (e.itiCouleurs) return e.itiCouleurs;
    const j = _jetonsSombres(), ruban = new THREE.Color(), lisere = new THREE.Color();
    try { ruban.setStyle(j.interaction); } catch (err) { ruban.set(0x8cb4ff); }
    try { lisere.setStyle(j.fond); } catch (err) { lisere.set(0x0a0d18); }
    return (e.itiCouleurs = { ruban: ruban, lisere: lisere, hexRuban: j.interaction, hexLisere: j.fond });
  }

  // Teinte d'une structure en roche brute : celle de sa masse (blanc, TEINTE_MASSE_2), nuancée (NUANCE_ROCHE).
  // ⚠️ contrat : tirée de la position de son premier sommet (px du plan, comme l'origine du motif : _origineMotif),
  // jamais de Math.random — la même à chaque reconstruction de tuile, à chaque ouverture et sur chaque appareil.
  function _nuanceRoche(s) {
    const e = _e, N = NUANCE_ROCHE, p = s.points && s.points[0];
    const base = MASSE_2[s.type] ? (e.teinte2 || (e.teinte2 = new THREE.Color(TEINTE_MASSE_2))) : BLANC;
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return base;
    let h = (Math.imul(Math.round(p.x), 73856093) ^ Math.imul(Math.round(p.y), 19349663)) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
    h ^= h >>> 16;
    const k = 1 - N.clair * (h & 0xffff) / 65535, c = N.chaud * ((h >>> 16) / 65535 * 2 - 1);
    return { r: base.r * k * (c < 0 ? 1 + c : 1), g: base.g * k * (1 - Math.abs(c) * 0.4),
      b: base.b * k * (c > 0 ? 1 - c : 1) };
  }

  // Pilier à bras `s` (🧱 activé, PILIER_BRAS) dans le lot de la roche `lot`, à la hauteur `h` : assises de blocs et
  // cœur sombre vu par les joints, couleur `col` (_nuanceRoche) nuancée par bloc, motif `m` (ROCHE.m). Contour de
  // quatre sommets (le carré posé, sommets ajustés compris) : chaque bloc est un quadrilatère pris dans ce contour en
  // coordonnées bilinéaires, il suit donc les sommets réels ; autre contour : une assise = le contour resserré vers
  // son centre (un bloc). Pied au fond d'un sol abaissé (_fondPied, ombre de contact posée au nouveau pied) ; sur une
  // pente `pente`, construit à plat puis relevé (_releverPente). Coordonnées de texture en mètres comme _prisme,
  // origine du motif tirée par bloc. → false si le contour ne se prête pas au modèle (la structure garde son prisme).
  // 🩸 lot.brise coupé le temps du pilier : ses faces courtes ne vont pas au relevé des pans (_pansReleves).
  // Relevé du checkup : e.piliersBras (uid → { assises, blocs, tris, debord (m hors du contour), forme }).
  function _pilierBras(lot, s, pente, h, col, m) {
    const P = PILIER_BRAS, e = _e, ring = _anneau(s.points || [], e.sc);
    if (ring.length < 3) return false;
    const quad = ring.length === 4, nr = ring.length;
    let cx = 0, cz = 0;
    ring.forEach(function (q) { cx += q[0] / nr; cz += q[1] / nr; });
    const d = function (a, b) { return Math.hypot(b[0] - a[0], b[1] - a[1]); };
    let R = Infinity;   // distance du centre au côté le plus proche (contour resserré)
    for (let i = 0; i < nr; i++) {
      const a = ring[i], b = ring[(i + 1) % nr], l = d(a, b);
      if (l > 1e-6) R = Math.min(R, Math.abs((b[0] - a[0]) * (cz - a[1]) - (b[1] - a[1]) * (cx - a[0])) / l);
    }
    if (!(R > P.coeur * 2)) return false;
    const lu = quad ? (d(ring[0], ring[1]) + d(ring[3], ring[2])) / 2 : 0;
    const lv = quad ? (d(ring[0], ring[3]) + d(ring[1], ring[2])) / 2 : 0;
    const pt = function (u, v) {
      const A = ring[0], B = ring[1], C = ring[2], D = ring[3];
      return [(1 - u) * (1 - v) * A[0] + u * (1 - v) * B[0] + u * v * C[0] + (1 - u) * v * D[0],
        (1 - u) * (1 - v) * A[1] + u * (1 - v) * B[1] + u * v * C[1] + (1 - u) * v * D[1]];
    };
    // Case [u0, u1] × [v0, v1] du contour en retrait de g (côté u0), dr (u1), b (v0), ht (v1) m.
    const caseQuad = function (u0, u1, v0, v1, g, dr, b, ht) {
      const a0 = u0 + g / lu, a1 = u1 - dr / lu, b0 = v0 + b / lv, b1 = v1 - ht / lv;
      return [pt(a0, b0), pt(a1, b0), pt(a1, b1), pt(a0, b1)];
    };
    const resserre = function (r) {
      const k = 1 - r / R;
      return ring.map(function (q) { return [cx + (q[0] - cx) * k, cz + (q[1] - cz) * k]; });
    };
    // Débord d'un point hors du contour (m, 0 dedans ; contour de sens positif, convexe).
    const hors = function (q) {
      let out = 0;
      for (let i = 0; i < nr; i++) {
        const a = ring[i], b = ring[(i + 1) % nr], l = d(a, b);
        if (l > 1e-6) out = Math.max(out, ((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) / l);
      }
      return out;
    };
    const p0 = s.points[0];
    const alea = _aleaGraine(_hachage(String(s.uid || (p0 ? Math.round(p0.x) + "," + Math.round(p0.y) : ""))));
    const tire = function (a) { return a[0] + (a[1] - a[0]) * alea(); };
    const y0 = pente ? 0 : _fondPied(ring), H = h - y0, J = P.joint;
    const n = Math.max(P.min, Math.min(P.max, Math.round(H / P.assise)));
    const hs = [];
    let tot = 0;
    for (let i = 0; i < n; i++) { hs.push(1 + P.ecart * (2 * alea() - 1)); tot += hs[i]; }
    const sens0 = alea() < 0.5 ? 0 : 1, debut = lot.p.length, O = lot.ombre, brise = lot.brise, dv = lot.dv;
    const forme = [n];
    let blocs = 0, debord = 0, cum = 0;
    lot.brise = false;
    if (O && y0) lot.ombre = Object.assign({}, O, { sol: y0 });
    try {
      for (let i = 0; i < n; i++) {
        const yb = y0 + cum * H / tot + (i > 0 ? J / 2 : 0);
        cum += hs[i];
        const yt = y0 + cum * H / tot - (i < n - 1 ? J / 2 : 0), bord = i === 0 || i === n - 1;
        const deux = quad && alea() < P.deux, sens = (i + sens0) % 2, t = tire(P.partage);
        // [u0, u1, v0, v1, côté du partage : 0 aucun, 1 u0, 2 u1, 3 v0, 4 v1]
        const cases = !deux ? [[0, 1, 0, 1, 0]] : sens === 0 ? [[0, t, 0, 1, 2], [t, 1, 0, 1, 1]] :
          [[0, 1, 0, t, 4], [0, 1, t, 1, 3]];
        cases.forEach(function (cs) {
          const r = tire(bord ? P.bord : P.retrait), rp = J / 2 + 0.012 * alea(), ins = [r, r, r, r];
          if (cs[4]) ins[cs[4] - 1] = rp;
          // Jeu du bloc : jamais hors du contour, jamais sur le cœur, jamais sur le bloc voisin.
          const jeu = Math.max(0, Math.min(r, cs[4] ? rp - J / 4 : Infinity,
            P.coeur - 0.01 - Math.max(r, cs[4] ? rp : 0)));
          let c4 = quad ? caseQuad(cs[0], cs[1], cs[2], cs[3], ins[0], ins[1], ins[2], ins[3]) : resserre(r);
          let bx = 0, bz = 0, ray = 0;
          c4.forEach(function (q) { bx += q[0] / c4.length; bz += q[1] / c4.length; });
          c4.forEach(function (q) { ray = Math.max(ray, Math.hypot(q[0] - bx, q[1] - bz)); });
          const dec = Math.min(P.decale, jeu * 0.6) * Math.SQRT1_2;
          const ang = Math.min(P.biais, jeu * 0.4 / Math.max(ray, 0.01));
          const tx = dec * (2 * alea() - 1), tz = dec * (2 * alea() - 1), a = ang * (2 * alea() - 1);
          const ca = Math.cos(a), sa = Math.sin(a);
          c4 = c4.map(function (q) {
            const x = q[0] - bx, z = q[1] - bz;
            return [bx + x * ca - z * sa + tx, bz + x * sa + z * ca + tz];
          });
          c4.forEach(function (q) { debord = Math.max(debord, hors(q)); });
          const k = 1 - P.nuance * alea();
          lot.dv = alea();
          _prisme(lot, c4, yb, yt, { r: col.r * k, g: col.g * k, b: col.b * k }, i === n - 1, m, m * alea());
          blocs++;
          forme.push(c4.map(function (q) {
            return Math.round((q[0] - ring[0][0]) * 1000) + "," + Math.round((q[1] - ring[0][1]) * 1000);
          }).join(";") + "@" + Math.round((yb - y0) * 1000));
        });
      }
      const ct = P.coeurTeinte, c = P.coeur;
      lot.dv = 0;
      _prisme(lot, quad ? caseQuad(0, 1, 0, 1, c, c, c, c) : resserre(c), y0, h,
        { r: col.r * ct, g: col.g * ct, b: col.b * ct }, false, m);
    } finally {
      lot.brise = brise; lot.ombre = O; lot.dv = dv;
    }
    if (y0) e.piedsMasse = (e.piedsMasse || 0) + 1;
    if (pente) _releverPente(lot, debut, pente, e.hauteur, s.uid || null);
    (e.piliersBras || (e.piliersBras = new Map())).set(s.uid || forme[1], { assises: n, blocs: blocs,
      tris: (lot.p.length - debut) / 9, debord: +debord.toFixed(4), forme: _hachage(forme.join("|")) });
    return true;
  }

  // ⚠️ contrat (décision produit) : un mur (polygone ou en ligne) monte jusqu'au plafond du niveau quand la vue en a
  // un (hauteur d'yeux, suivi) : aucun jour sous le plafond. Construit à la hauteur h, il est ramené à HAUTEUR_MUR en
  // vue d'édition (sans plafond) par l'échelle de ses maillages (_echelleMurs : famille « murs », aucune
  // reconstruction au changement de vue, rien dans la clé des caches) : là où il chevauche un pilier ou un front, le
  // dessus du pilier reste visible. Son matériau est reculé en profondeur (polygonOffset) : aucun scintillement sur
  // les faces confondues. 🩸 L'échelle part de y = 0 : en vue d'édition, un mur posé sur une pente ou débordant dans
  // une trémie est ramené d'autant (2 %), sans conséquence vu d'en haut.
  function _estMur(type) { return type === "mur" || type === "mur-ligne"; }

  // Échelle verticale d'un maillage de murs selon la vue (contrat ci-dessus).
  function _echelleMur(o) {
    const k = _e.vue === "plongee" ? HAUTEUR_MUR : 1;
    if (o.scale.y === k) return;
    o.scale.y = k;
    o.updateMatrix();
  }

  // Murs des tuiles du niveau actif et des voisins remis à l'échelle de la vue (_appliquerVue).
  function _echelleMurs() {
    const e = _e, tuiles = function (l) {
      l.forEach(function (t) {
        if (t.obj) t.obj.children.forEach(function (o) { if (o.userData.famille === "murs") _echelleMur(o); });
      });
    };
    tuiles(e.tuiles);
    (e.voisins || []).forEach(function (v) { tuiles(v.tuiles); });
  }

  function _construireTuile(t) {
    if (t.iti) { _construireTuileIti(t); return; }
    if (_e.galerie) { _construireTuileGalerie(t); return; }
    const sc = _e.sc, h = _e.hauteur, mx = _e.mixte;
    const opaque = new Lot(), murs = new Lot(), transp = new Lot(), lumineux = new Lot(), rubans = new Lot();
    const rubansFond = new Lot();   // rubans au fond d'un creux (_rubanSol)
    const hachSol = new Lot(), hachRideau = new Lot();
    // Mixte : parois des tubes (pièces de la tuile, bouts ouverts exclus), zones des tubes découpées comme en galerie.
    const parois = new Lot(), paroisUnies = new Lot(), eauTube = new Lot(), remblaisTube = new Lot();
    // Ombre de contact (OMBRE_CONTACT, 🧱 activé) : pierre des parois et des murs en ligne, roche et parpaing, du
    // sol au plafond du niveau.
    const ombre = _e.textures === true ? { sol: 0, plafond: h } : null;
    if (ombre) parois.ombre = ombre;
    // Niveaux entremêlés et zones jonction (_paroiEntre, _trousEntre, _zoneJonction) : coupes, trous du gabarit et
    // chambres en pente.
    const trous = {}, solPente = new Lot(), plafondPente = new Lot(), solMasse = new Lot();
    if (mx) {
      t.parois = []; t.paroisY = [];
      for (let i = 0; i < t.g.length; i++) {
        const ps = mx.paroisDe(t.g[i]), col = _couleurParoi(mx.pieces[t.g[i]]);
        for (let k = 0; k < ps.length; k++) {
          const s = ps[k], x0 = s[0] / sc, z0 = s[1] / sc, x1 = s[2] / sc, z1 = s[3] / sc;
          _paroiEntre(col ? paroisUnies : parois, x0, z0, x1, z1, h, col, t.paroisY);
          t.parois.push([x0, z0, x1, z1]);
        }
      }
      _trousEntre(trous, mx, t.g, h);
    }
    // Textures (🧱) : roche, parpaing (murs en surface) et pierre de taille (murs en ligne) dans leurs lots, couleur
    // blanche (texture naturelle, jamais teintée par la légende) ; un type sans texture garde sa couleur unie dans
    // le lot d'origine. Remblais et effondrement (deux volumes) texturés : un lot chacun, chambres et tubes ensemble
    // (_zoneGalerie) ; 🧱 coupé, les lots d'origine.
    const roche = new Lot(), parpaing = new Lot(), pierreMur = new Lot(), tx = _e.textures === true;
    const remblaisTex = new Lot(), eboulis = new Lot(), arcs = _lotsArc(opaque, h);
    if (ombre) roche.ombre = parpaing.ombre = pierreMur.ombre = ombre;
    roche.brise = true;
    pierreMur.dv = -(h + MUR_PIERRE.tete) / MUR_PIERRE.m;
    const motifs = { roche: ROCHE.m, parpaing: PARPAING.m, pierre: MUR_PIERRE.m };
    const lotsTex = { roche: roche, parpaing: parpaing, pierre: pierreMur };
    const lotsTube = { opaque: opaque, eau: eauTube, hachSol: hachSol, hachRideau: hachRideau,
      remblais: tx ? remblaisTex : remblaisTube, eboulis: tx ? eboulis : null, texRemblais: tx };
    for (let i = 0; i < t.s.length; i++) {
      if (t.s[i].type === "arc") { _arcSoutenement(arcs, t.s[i], mx); continue; }
      const s = t.s[i], tex = _e.textures ? _textureDe(s.type) : null;
      const col = !tex ? _couleur("structures", s.type) : tex === "roche" ? _nuanceRoche(s) : BLANC;
      const m = tex ? motifs[tex] : undefined;
      const lot = tex ? lotsTex[tex] : _estMur(s.type) ? murs : opaque;
      const hs = h;   // mur compris : ramené en vue d'édition par _echelleMurs
      const pente = _structurePente(s);
      if (tex === "roche" && s.type === "pilier-bras" && _pilierBras(lot, s, pente, hs, col, m)) {
        if (!pente) _structureSurTremie(lot, s, hs, col, m);
        continue;
      }
      if (pente) {
        _structureSurPente(lot, s, pente, hs, col, m);
      } else if (_estLigne(s.type)) {
        _murLigne(lot, s.points, sc, _epaisseurLigne(s.type), hs, col, m);
      } else {
        // Prise dans un débouché (contrat : DEBOUCHE) : une seule géométrie sur toute son étendue.
        const ed = _etendueDebouche(s);
        if (ed) _prismeEtendu(lot, _anneau(s.points, sc), ed[0], ed[1], col, m);
        else _prismePied(lot, _anneau(s.points, sc), hs, col, true, m);
      }
      if (!pente) _structureSurTremie(lot, s, hs, col, m);
    }
    for (let i = 0; i < t.z.length; i++) {
      const z = t.z[i], ring = _anneau(z.points, sc);
      if (ring.length < 3) continue;
      // Masse au sol : son dessus en talus (_masseSol), en chambre comme en tube ; ni prisme ni découpe aux parois.
      if (z.type === "masse-sol") { _masseSol(remblaisTex, opaque, z, trous, solPente, solMasse, roche); continue; }
      const pz = _penteDeLaZone(z);
      if (pz) {
        _zoneJonction(z, pz, { solPente: solPente, plafondPente: plafondPente, parois: parois, trous: trous });
        continue;
      }
      if (z.type === "remblais" || z.type === "effondrement") {
        const rb = z.type === "remblais";
        _volumeCreuse(z, ring, rb ? (tx ? remblaisTex : opaque) : (tx ? eboulis : opaque),
          tx ? BLANC : _couleur("zones", z.type, "fillColor"), tx ? (rb ? REMBLAIS.m : EBOULIS.m) : undefined, false,
          rb ? "facesRemblais" : "facesEboulis");
        continue;
      }
      if (mx && _zoneDeTube(z, ring, mx)) { _e.zonesTube++; _zoneGalerie(z, mx, lotsTube); continue; }
      if (z.type === "eau") {
        _dessus(transp, ring, 0.04, _couleur("zones", z.type, "fillColor"));
      } else if (z.type === "inaccessible") {
        // Rouge hachuré comme sur la carte : sol et rideau (visible des deux côtés) en matériaux à hachures.
        _dessus(hachSol, ring, 0.02, _couleur("zones", z.type, "fillColor"));
        _prisme(hachRideau, ring, 0, h, _couleur("zones", z.type, "fillColor"), false);
      } else {
        _dessus(opaque, ring, 0.02, _couleur("zones", z.type, "fillColor"));   // types perso
      }
    }
    for (let i = 0; i < t.r.length; i++) {
      const r = t.r[i], col = _couleur("traces", r.type, "color");
      if (r.type !== "itinerary" && !_lignesSol()) continue;
      _compter(_e.rubans, r.type);
      if (r.type === "itinerary") _rubanIti(lumineux, r);
      else if (!_zoneSous((r.a.x + r.b.x) / 2 / sc, (r.a.y + r.b.y) / 2 / sc)) {
        _rubanSol(rubans, r.a, r.b, sc, LARGEUR_TRACE, 0.03, col, rubansFond);   // zone jonction : sous son sol
      }
    }
    const groupe = new THREE.Group();
    const ajouter = function (lot, mat, ordre, famille) {
      const g = lot.geometrie();
      if (!g) return;
      const m = new THREE.Mesh(g, mat);
      if (famille === "plafond") m.visible = _e.vue !== "plongee";
      m.renderOrder = ordre;
      m.matrixAutoUpdate = false;
      m.userData.famille = famille;
      if (famille === "murs") _echelleMur(m);
      groupe.add(m);
    };
    ajouter(opaque, _e.mats.opaque, 0, "opaque");
    ajouter(rubans, _e.mats.rubans, 0, "rubans");
    ajouter(rubansFond, _e.mats.rubansFond, 0, "rubans");
    ajouter(murs, _e.mats.murs, 0, "murs");
    if (roche.p.length || parpaing.p.length) _matsTextures();
    ajouter(roche, _e.mats.roche, 0, "opaque");
    ajouter(parpaing, _e.mats.parpaing, 0, "murs");
    if (pierreMur.p.length) ajouter(pierreMur, _matMurPierre(), 0, "murs");
    _poserArcs(arcs, ajouter);
    ajouter(lumineux, _e.mats.iti, 1, "itineraire");
    ajouter(transp, _e.mats.transp, 2);
    ajouter(hachSol, _e.mats.hachSol, 0, "opaque");
    ajouter(hachRideau, _e.mats.hachRideau, 2);
    if (parois.p.length) _paroiTexturee();
    ajouter(parois, _e.mats.paroi, 0, "parois");
    ajouter(paroisUnies, _e.mats.paroiUnie, 0, "parois");
    ajouter(remblaisTube, _e.mats.opaque, 0, "remblais");
    if (remblaisTex.p.length) _matZone("remblais");
    ajouter(remblaisTex, _e.mats.remblais, 0, "remblais");
    if (eboulis.p.length) _matZone("eboulis");
    ajouter(eboulis, _e.mats.eboulis, 0, "effondrement");
    ajouter(eauTube, _e.mats.eauGalerie, 2, "eau");
    if (solMasse.p.length) ajouter(solMasse, _matsPente().solMasse, 0, "remblais");
    if (solPente.p.length || plafondPente.p.length) {
      const mp = _matsPente();
      ajouter(solPente, mp.sol, ORDRE_SOL, "sol");
      ajouter(plafondPente, mp.plafond, 0, "plafond");
    }
    _ajouterTrous(groupe, trous);
    for (let i = 0; i < t.p.length; i++) {
      const p = t.p[i];
      // Mixte : POI dont l'axe le plus proche (10 m au plus) passe en tube → règle de la galerie (contre la paroi) ;
      // en chambre, près d'une structure ou loin de tout tracé → règle des structures (contre la face d'un pilier).
      const pp = mx && !mx.enChambre(p.x, p.y) ? mx.plusProche(p.x, p.y, POI_GALERIE * sc) : null;
      if (pp && mx.tubeAu(pp.arete, pp.t)) {
        _e.poiTube++;
        _ajouterPanneau(groupe, p, _placePanneau(p) || _contreParoi(p, pp));
      }
      else _ajouterPanneau(groupe, p, _placePanneau(p));
    }
    _e.scene.add(groupe);
    t.obj = groupe;
    _e.sale = true;
  }

  // Tuile de l'itinéraire seul (_poserTuilesIti) : son ruban et ses chevrons, même matériau et même ordre que dans une tuile du plan.
  function _construireTuileIti(t) {
    const lumineux = new Lot(), groupe = new THREE.Group();
    for (let i = 0; i < t.r.length; i++) { _compter(_e.rubans, t.r[i].type); _rubanIti(lumineux, t.r[i]); }
    const g = lumineux.geometrie();
    if (g) {
      const m = new THREE.Mesh(g, _e.mats.iti);
      m.renderOrder = 1;
      m.matrixAutoUpdate = false;
      m.userData.famille = "itineraire";
      groupe.add(m);
    }
    _e.scene.add(groupe);
    t.obj = groupe;
    _e.sale = true;
  }

  // ⚠️ contrat : l'itinéraire a ses propres tuiles dans e.tuiles (clé « i:… », t.iti), à part de celles du plan :
  // construites, montrées et jetées comme elles (_gererTuiles), seules refaites quand seul l'itinéraire change
  // (_refaireIti). Posées après _reprendreTuiles, elles ne sont jamais reprises : un trajet neuf peut garder le
  // compte de segments et l'emprise d'une tuile.
  function _poserTuilesIti(iti) {
    const e = _e, taille = e.tuilesActives ? TUILE : 0;
    _indexer({ structures: [], zones: [], roads: iti, points: [] }, e.sc, taille).forEach(function (t, k) {
      t.iti = true; t.cle = "i:" + k;
      e.tuiles.set(t.cle, t);
    });
    e.compteIti = iti.length;
  }

  // Itinéraire changé seul (`kta:itineraireChange`, données du plan inchangées) : ses tuiles et ses étapes refaites,
  // le reste de la scène gardé (tuiles du plan, volumes, passages, ronds). Chevrons et bandeau : relus par le
  // guidage (guidageForce). Les volumes que le ruban enjambe (_volumesIti) ne dépendent que des zones.
  function _refaireIti() {
    const e = _e, t0 = performance.now();
    e.tuiles.forEach(function (t, k) { if (t.iti) { _libererTuile(t); e.tuiles.delete(k); } });
    const sessionRoads = _tab(window.getRoads).filter(function (r) { return r && !r._preview; });
    const iti = _itiDuNiveau(sessionRoads, e.niveau);
    if (e.compte) e.compte.roads += iti.length - e.compteIti;
    delete e.rubans.itinerary;
    e.itiChevrons = 0;
    _poserTuilesIti(iti);
    _itiMiniCarte(iti);
    _gererTuiles(true);
    _majMarqueursIti();
    _majItiPentes();
    // ⚠️ contrat de la greffe : scene(ctx, "refaite") après un itinéraire changé aussi (son groupe reste le même).
    _sceneGreffe();
    e.itiRefaits++;
    e.msIti = performance.now() - t0;
    _sceneChangee();
    e.sale = true;
  }

  // Un objet de la scène libéré ou refait hors de _gererTuiles / _gererVoisins / _gererVolumes : la boucle les
  // repasse à l'image suivante (_sceneARefaire), même immobile. Repasser pour rien ne coûte qu'une image.
  function _sceneChangee() {
    if (_e) _e.revScene = (_e.revScene || 0) + 1;
  }

  function _libererTuile(t) {
    if (!t.obj) return;
    _sceneChangee();
    t.obj.traverse(function (o) {
      // 🩸 Un Sprite partage la géométrie de three.js : ne jamais la libérer, seulement sa texture. Un halo de danger
      // partage celle de la vue (userData.partage), libérée à la fermeture.
      if (o.geometry && !o.isSprite && !o.userData.partage) o.geometry.dispose();
      // Icône réduite (_iconeReduite) : la texture montrée est partagée, celle du panneau reste la sienne.
      if (o.isSprite && o.material) {
        const t = o.userData.texPanneau || o.material.map;
        if (t) t.dispose();
        o.material.dispose();
      }
      if (o.isSprite) _e.panneaux.delete(o);
    });
    _e.scene.remove(t.obj);
    t.obj = null;
    t.parois = null;
  }

  // ── Mode galerie : les tracés en tubes (window.KtaGalerie, js/galerieEmprise.js), sans les structures ─────
  // ⚠️ contrat : parois = KtaGalerie (modèle > paroisDe, union des pièces, bouts ouverts exclus) :
  // tubes coupés au bord des dalles, aucune paroi qui en traverse une autre. Sol et plafond = les pièces elles-mêmes,
  // superposées sans défaut visible (même texture, posée en coordonnées monde). Zones découpées à l'emprise.

  // Découpe (Sutherland-Hodgman) d'un contour de sens positif par une pièce convexe de sens positif → contour | null.
  function _decouper(sujet, clip) {
    let out = sujet;
    for (let i = 0; i < clip.length && out.length; i++) {
      const a = clip[i], b = clip[(i + 1) % clip.length], ex = b[0] - a[0], ey = b[1] - a[1];
      const cote = function (p) { return ex * (p[1] - a[1]) - ey * (p[0] - a[0]); };
      const entree = out;
      out = [];
      for (let k = 0; k < entree.length; k++) {
        const P = entree[k], Q = entree[(k + 1) % entree.length], sp = cote(P), sq = cote(Q);
        if (sp >= 0) out.push(P);
        if ((sp >= 0) !== (sq >= 0)) {
          const t = sp / (sp - sq);
          out.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]);
        }
      }
    }
    return out.length >= 3 ? out : null;
  }

  function _metres(pts, sc) { return pts.map(function (q) { return [q[0] / sc, q[1] / sc]; }); }

  // Pièce convexe (m) en éventail, à la hauteur y, normale vers le haut (sol) ou le bas (plafond), texture monde.
  function _dalleTexturee(lot, ring, y, haut) {
    const n = haut ? [0, 1, 0] : [0, -1, 0], g = SOL.m;
    for (let i = 1; i + 1 < ring.length; i++) {
      const a = ring[0], b = ring[i], c = ring[i + 1];
      lot.tri([a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], n, BLANC,
        [a[0] / g, a[1] / g, b[0] / g, b[1] / g, c[0] / g, c[1] / g]);
    }
  }

  // ⚠️ contrat (décision produit) : 🧱 coupé, une paroi de galerie ou de tube prend la couleur de légende du type de
  // tracé de sa pièce (le canon, types `cust-…` et couleurs choisies compris) ; carrefour et coude : le type de
  // l'arête la plus large (galerieEmprise.js > modèle, `type` de la pièce). 🧱 allumé : null, la pierre de taille.
  function _couleurParoi(piece) {
    return _e.textures === true || !piece ? null : _couleur("traces", piece.type, "color");
  }

  // Paroi verticale (m) du sol au plafond, face vers l'intérieur de la galerie (à gauche du bord) : _paroiY.
  function _paroi(lot, x0, z0, x1, z1, h) {
    _paroiY(lot, [x0, z0], [x1, z1], 0, h);
  }

  function _construireTuileGalerie(t) {
    const e = _e, m = e.galerie, sc = e.sc, h = e.hauteur;
    const sol = new Lot(), plafond = new Lot(), parois = new Lot(), opaque = new Lot(), lumineux = new Lot();
    const rubans = new Lot(), paroisUnies = new Lot(), rubansFond = new Lot();
    const eau = new Lot(), hachSol = new Lot(), hachRideau = new Lot(), remblais = new Lot(), eboulis = new Lot();
    if (e.textures === true) parois.ombre = { sol: 0, plafond: h };   // ombre de contact (OMBRE_CONTACT)
    t.parois = []; t.paroisY = [];
    const trous = {};
    for (let i = 0; i < t.g.length; i++) {
      const ring = _metres(m.pieces[t.g[i]].pts, sc);
      _dalleTexturee(sol, ring, 0, true);
      _dalleTexturee(plafond, ring, h, false);
      const ps = m.paroisDe(t.g[i]), col = _couleurParoi(m.pieces[t.g[i]]);
      for (let k = 0; k < ps.length; k++) {
        const s = ps[k], x0 = s[0] / sc, z0 = s[1] / sc, x1 = s[2] / sc, z1 = s[3] / sc;
        _paroiEntre(col ? paroisUnies : parois, x0, z0, x1, z1, h, col, t.paroisY);
        t.parois.push([x0, z0, x1, z1]);
      }
    }
    _trousEntre(trous, m, t.g, h);
    // Liseré au sol : la couleur du type de tracé dans la légende.
    for (let i = 0; i < t.a.length; i++) {
      const r = m.aretes[t.a[i]];
      if (!_lignesSol() || !_typeTraceMontre(r.type)) continue;
      const col = _couleur("traces", r.type, "color");
      _compter(e.liseres, r.type);
      _rubanSol(rubans, { x: r.ax, y: r.ay }, { x: r.bx, y: r.by }, sc, LISERE, 0.015, col, rubansFond);
    }
    // 🧱 : remblais et effondrement texturés (_zoneGalerie), le lot du remblais prend alors le matériau `remblais`.
    const tx = e.textures === true;
    const solCreux = new Lot(), solMasse = new Lot(), rocheMasse = new Lot();
    const lots = { trous: trous, solCreux: solCreux, solMasse: solMasse, rocheMasse: rocheMasse, opaque: opaque, eau: eau,
      hachSol: hachSol,
      hachRideau: hachRideau,
      remblais: remblais,
      eboulis: tx ? eboulis : null, texRemblais: tx };
    for (let i = 0; i < t.z.length; i++) _zoneGalerie(t.z[i], m, lots);
    const arcs = _lotsArc(opaque, h);
    for (let i = 0; i < t.s.length; i++) _arcSoutenement(arcs, t.s[i], m);
    for (let i = 0; i < t.r.length; i++) {
      const r = t.r[i], col = _couleur("traces", r.type, "color");
      if (r.type !== "itinerary" && !_lignesSol()) continue;
      _compter(_e.rubans, r.type);
      if (r.type === "itinerary") _rubanIti(lumineux, r);
      else _rubanSol(rubans, r.a, r.b, sc, LARGEUR_TRACE, 0.03, col, rubansFond);
    }
    const groupe = new THREE.Group();
    const ajouter = function (lot, mat, ordre, famille) {
      const g = lot.geometrie();
      if (!g) return;
      const me = new THREE.Mesh(g, mat);
      me.renderOrder = ordre;
      me.matrixAutoUpdate = false;
      me.userData.famille = famille;
      if (famille === "plafond") me.visible = e.vue !== "plongee";
      groupe.add(me);
    };
    ajouter(sol, e.mats.solGalerie, ORDRE_SOL, "sol");
    if (solCreux.p.length) ajouter(solCreux, _matsPente().sol, ORDRE_SOL, "sol");
    if (solMasse.p.length) ajouter(solMasse, _matsPente().solMasse, 0, "remblais");
    if (rocheMasse.p.length) { _matsTextures(); ajouter(rocheMasse, _e.mats.roche, 0, "opaque"); }
    ajouter(plafond, e.mats.plafondGalerie, 0, "plafond");
    if (parois.p.length) _paroiTexturee();
    ajouter(parois, e.mats.paroi, 0, "parois");
    ajouter(paroisUnies, e.mats.paroiUnie, 0, "parois");
    _poserArcs(arcs, ajouter);
    ajouter(opaque, e.mats.opaque, 0, "opaque");
    ajouter(rubans, e.mats.rubans, 0, "rubans");
    ajouter(rubansFond, e.mats.rubansFond, 0, "rubans");
    if (tx && remblais.p.length) _matZone("remblais");
    ajouter(remblais, tx ? e.mats.remblais : e.mats.opaque, 0, "remblais");
    if (eboulis.p.length) _matZone("eboulis");
    ajouter(eboulis, e.mats.eboulis, 0, "effondrement");
    ajouter(lumineux, e.mats.iti, 1, "itineraire");
    ajouter(eau, e.mats.eauGalerie, 2, "eau");
    ajouter(hachSol, e.mats.hachSol, 0, "inaccessible");
    ajouter(hachRideau, e.mats.hachRideau, 2, "rideau");
    _ajouterTrous(groupe, trous);
    for (let i = 0; i < t.p.length; i++) {
      const p = t.p[i];
      const pp = m.plusProche(p.x, p.y, POI_GALERIE * sc);
      if (!pp) { e.poiMasques++; continue; }
      _ajouterPanneau(groupe, p, _placePanneau(p) || _contreParoi(p, pp));
    }
    e.scene.add(groupe);
    t.obj = groupe;
    e.sale = true;
  }

  // Place [x, z] (m) du panneau d'un POI dont le volume de passage est posé ailleurs que lui (_volumesDuNiveau) :
  // au-dessus du volume, jamais à un endroit et le puits à un autre. null sinon.
  function _placePanneau(p) { return (_e.placesPassage && _e.placesPassage.get(p)) || null; }

  // Place [x, z] (m) d'un POI selon l'axe le plus proche `pp` (plusProche) : dans le tube, là où il est ; au-delà
  // de la paroi, ramené contre elle, RECUL_PAROI devant.
  function _contreParoi(p, pp) {
    const sc = _e.sc, w = pp.w / sc - RECUL_PAROI, d = pp.d / sc;
    let x = p.x / sc, z = p.y / sc;
    if (d > w && d > 1e-9) { x = pp.x / sc + (x - pp.x / sc) * w / d; z = pp.y / sc + (z - pp.y / sc) * w / d; }
    return [x, z];
  }

  // Mixte : une zone suit la règle de la galerie (découpée aux tubes) si elle touche un tube et qu'aucune structure
  // du niveau n'est à moins de SEUIL_CHAMBRE_M de son contour (échantillonné tous les mètres) ni de son centre ;
  // sinon elle est dans une chambre (ou hors de tout tube) et suit la règle des structures, dessinée entière.
  function _zoneDeTube(z, ring, m) {
    const sc = _e.sc;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, cx = 0, cz = 0;
    ring.forEach(function (q) {
      x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]);
      cx += q[0] / ring.length; cz += q[1] / ring.length;
    });
    const touche = m.piecesPres(x0 * sc, y0 * sc, x1 * sc, y1 * sc).some(function (i) {
      return _decouper(ring, _metres(m.pieces[i].pts, sc)) !== null;
    });
    if (!touche || m.enChambre(cx * sc, cz * sc)) return false;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])));
      for (let k = 0; k < n; k++) {
        if (m.enChambre((p[0] + (q[0] - p[0]) * k / n) * sc, (p[1] + (q[1] - p[1]) * k / n) * sc)) return false;
      }
    }
    return true;
  }

  // Zone en mode galerie : découpée à chaque pièce de l'emprise qu'elle touche. Eau à 4 cm ; remblais et
  // effondrement en volume (faces seulement là où il donne sur la galerie) ; inaccessible au sol + rideau en travers
  // du tube là où son contour coupe l'axe ; types perso au sol. `lots.texRemblais` / `lots.eboulis` (🧱) : remblais et
  // effondrement en blanc avec des coordonnées de texture en mètres, comme en chambre (_construireTuile) ; 🧱 coupé,
  // l'effondrement va au lot opaque, à la couleur de la légende.
  function _zoneGalerie(z, m, lots) {
    const e = _e, sc = e.sc, h = e.hauteur, ring = _anneau(z.points, sc);
    if (ring.length < 3) return;
    // Masse au sol : entière (les parois du tube cachent ce qui est dans la roche), pas découpée par pièce.
    if (z.type === "masse-sol") {
      _masseSol(lots.remblais, lots.opaque, z, lots.trous, lots.solCreux, lots.solMasse, lots.rocheMasse);
      return;
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    ring.forEach(function (q) {
      x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]);
    });
    const col = _couleur("zones", z.type, "fillColor");
    const pieces = m.piecesPres(x0 * sc, y0 * sc, x1 * sc, y1 * sc);
    for (let i = 0; i < pieces.length; i++) {
      const c = _decouper(ring, _metres(m.pieces[pieces[i]].pts, sc));
      if (!c) continue;
      e.zonesDecoupees[z.type] = (e.zonesDecoupees[z.type] || 0) + 1;
      if (z.type === "eau") _dessus(lots.eau, c, 0.04, col);
      else if (z.type === "inaccessible") _dessus(lots.hachSol, c, 0.02, col);
      else if (z.type === "remblais" || z.type === "effondrement") continue;   // _volumeCreuse, plus bas
      else _dessus(lots.opaque, c, 0.02, col);
    }
    // Comblé, effondrement : le tube EST le couloir du tracé (praticable) ; ses parois prises dans la zone sont
    // tapissées du remblai ou de l'éboulis (galerie creusée dedans), le reste de la zone est dans la roche.
    if (z.type === "remblais" || z.type === "effondrement") {
      const rb = z.type === "remblais", tx = !!lots.texRemblais;
      _volumeCreuse(z, ring, rb ? lots.remblais : (lots.eboulis || lots.opaque), tx ? BLANC : col,
        tx ? (rb ? REMBLAIS.m : EBOULIS.m) : undefined, true, rb ? "facesRemblais" : "facesEboulis");
      return;
    }
    if (z.type !== "inaccessible") return;
    m.aretesPres(x0 * sc, y0 * sc, x1 * sc, y1 * sc).forEach(function (k) {
      const r = m.aretes[k], ax = r.ax / sc, az = r.ay / sc, bx = r.bx / sc, bz = r.by / sc, w = r.w / sc;
      const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
      if (l < 1e-6) return;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const p = ring[j], q = ring[i], ex = q[0] - p[0], ez = q[1] - p[1], d = dx * ez - dz * ex;
        if (Math.abs(d) < 1e-12) continue;
        const rx = p[0] - ax, rz = p[1] - az, t = (rx * ez - rz * ex) / d, u = (rx * dz - rz * dx) / d;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const cx = ax + dx * t, cz = az + dz * t, nx = -dz / l * w, nz = dx / l * w;
        lots.hachRideau.quad([cx - nx, 0, cz - nz], [cx + nx, 0, cz + nz], [cx + nx, h, cz + nz], [cx - nx, h, cz - nz],
          [dx / l, 0, dz / l], col);
        e.rideaux.push([cx, cz]);
      }
    });
  }

  // Remblais (ou effondrement) découpé : dessus, et une face sur chaque bord qui donne sur la galerie (pas contre une
  // paroi ni à l'intérieur de la zone, où elle ne se verrait pas ou scintillerait contre la paroi). `tm` (m par
  // motif, 🧱) : coordonnées de texture de _prisme sur le contour entier de la zone (u = abscisse du bord sur `ring`,
  // même origine ; v = hauteur), dessus projeté au sol : une zone coupée par le tube garde le dessin d'une chambre.
  // `compteur` : compteur de faces de l'état (facesRemblais par défaut, facesEboulis).
  function _remblaisGalerie(lot, c, ring, m, hr, col, tm, compteur) {
    const sc = m.sc, dedansZone = function (x, z) {
      let r = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const p = ring[i], q = ring[j];
        if ((p[1] > z) !== (q[1] > z) && x < (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]) + p[0]) r = !r;
      }
      return r;
    };
    for (let i = 0; i < c.length; i++) {
      const p = c[i], q = c[(i + 1) % c.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      const x = (p[0] + q[0]) / 2 + dz / l * 0.01, z = (p[1] + q[1]) / 2 - dx / l * 0.01;
      if (!m.dedans(x * sc, z * sc) || dedansZone(x, z)) continue;
      let uv;
      if (tm) {
        const s = (_origineMotif(ring, tm) + _abscisse(ring, p[0], p[1])) / tm;
        uv = [s, 0, s + l / tm, 0, s + l / tm, hr / tm, s, hr / tm];
      }
      lot.quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], hr, q[1]], [p[0], hr, p[1]], [dz / l, 0, -dx / l], col, uv);
      _e[compteur || "facesRemblais"]++;
    }
    _dessus(lot, c, hr, col, tm);
  }

  // ── Comblé et effondrement creusés le long des tracés ─────────────────────────────────────────────────────────
  // ⚠️ contrat (décision produit, révision du 14/11/2026) : le volume d'un Comblé (jusqu'au ciel) ou d'un effondrement
  // (60 %) s'arrête au COULOIR des tracés qui le traversent (pièces du modèle galerie du niveau, la même emprise que
  // KtaGalerie.dansCouloir, la règle du pas) : dessus = zone moins les pièces (soustraction de polygones convexes,
  // _moinsConvexe) ; faces = bords de la zone hors des pièces, et parois des pièces prises dans la zone, tournées vers
  // le couloir et décollées de COULOIR_FACE. `galerie` : seules les parois du couloir (le reste de la zone est dans la
  // roche). `tm` (m par motif, 🧱) : coordonnées de texture en mètres. Compte ses faces dans _e[compteur].
  function _volumeCreuse(z, ring, lot, col, tm, galerie, compteur) {
    const e = _e, sc = e.sc, G = window.KtaGalerie, niv = e.niveau === null ? undefined : e.niveau;
    const hz = z.type === "remblais" ? e.hauteur - SOUS_CIEL : e.hauteur * HAUTEUR_ZONE.effondrement;
    const m = G && typeof G.modele === "function" ? G.modele(niv) : null;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    ring.forEach(function (q) {
      x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]);
    });
    const ids = m ? m.piecesPres(x0 * sc, z0 * sc, x1 * sc, z1 * sc).filter(function (i) {
      return m.pieces[i].genre !== "niche";
    }) : [];
    const pieces = ids.map(function (i) { return _sensPositif(_metres(m.pieces[i].pts, sc)); });
    const uvH = function (a, b, y0, y1) {
      if (!tm) return undefined;
      const s0 = (a[0] + a[1]) / tm, s1 = s0 + Math.hypot(b[0] - a[0], b[1] - a[1]) / tm;
      return [s0, y0 / tm, s1, y0 / tm, s1, y1 / tm, s0, y1 / tm];
    };
    const face = function (a, b, n) {
      lot.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], hz, b[1]], [a[0], hz, a[1]], [n[0], 0, n[1]], col, uvH(a, b, 0, hz));
      e[compteur] = (e[compteur] || 0) + 1;
    };
    if (!galerie) {
      // Dessus : triangles de la zone moins les pièces.
      let tris = [];
      try {
        tris = THREE.ShapeUtils.triangulateShape(ring.map(function (q) { return new THREE.Vector2(q[0], q[1]); }), []);
      } catch (err) { tris = []; }
      tris.forEach(function (t3) {
        let polys = [[ring[t3[0]], ring[t3[1]], ring[t3[2]]].map(function (q) { return [q[0], q[1]]; })];
        pieces.forEach(function (Q) {
          const out = [];
          polys.forEach(function (p) { _moinsConvexe(_sensPositif(p), Q).forEach(function (r) { out.push(r); }); });
          polys = out;
        });
        polys.forEach(function (p) { if (p.length >= 3) _dessus(lot, _sensPositif(p), hz, col, tm); });
      });
      // Faces : bords de la zone hors des pièces.
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i], q = ring[(i + 1) % ring.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
        if (l < 1e-6) continue;
        _horsConvexes(p, q, pieces).forEach(function (iv) {
          face([p[0] + dx * iv[0], p[1] + dz * iv[0]], [p[0] + dx * iv[1], p[1] + dz * iv[1]], [dz / l, -dx / l]);
        });
      }
    }
    // Parois du couloir prises dans la zone, tournées vers le couloir, décollées de COULOIR_FACE.
    ids.forEach(function (id, k) {
      const Q = pieces[k];
      let cx = 0, cz = 0;
      Q.forEach(function (q) { cx += q[0] / Q.length; cz += q[1] / Q.length; });
      m.paroisDe(id).forEach(function (w) {
        const a = [w[0] / sc, w[1] / sc], b = [w[2] / sc, w[3] / sc], dx = b[0] - a[0], dz = b[1] - a[1];
        const l = Math.hypot(dx, dz);
        if (l < 1e-6) return;
        let nx = -dz / l, nz = dx / l;
        if ((cx - a[0]) * nx + (cz - a[1]) * nz < 0) { nx = -nx; nz = -nz; }
        _dansAnneauIntervalles(ring, a, b).forEach(function (iv) {
          const A = [a[0] + dx * iv[0] + nx * COULOIR_FACE, a[1] + dz * iv[0] + nz * COULOIR_FACE];
          const B = [a[0] + dx * iv[1] + nx * COULOIR_FACE, a[1] + dz * iv[1] + nz * COULOIR_FACE];
          face(A, B, [nx, nz]);
        });
      });
    });
    e.zonesCreusees = (e.zonesCreusees || 0) + (ids.length ? 1 : 0);
  }

  // Polygone convexe P moins le polygone convexe Q (sens positifs, m) → morceaux convexes (Sutherland-Hodgman par
  // demi-plan : ce qui est hors de chaque bord de Q part, le reste continue au bord suivant).
  function _moinsConvexe(P, Q) {
    const out = [];
    let reste = P;
    for (let i = 0; i < Q.length && reste.length >= 3; i++) {
      const a = Q[i], b = Q[(i + 1) % Q.length], ex = b[0] - a[0], ez = b[1] - a[1];
      const cote = function (q) { return ex * (q[1] - a[1]) - ez * (q[0] - a[0]); };   // > 0 : dedans (sens positif)
      const couper = function (poly, garderDedans) {
        const r = [];
        for (let k = 0; k < poly.length; k++) {
          const A = poly[k], B = poly[(k + 1) % poly.length], ca = cote(A), cb = cote(B);
          const inA = garderDedans ? ca >= 0 : ca < 0, inB = garderDedans ? cb >= 0 : cb < 0;
          if (inA) r.push(A);
          if (inA !== inB) { const t = ca / (ca - cb); r.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); }
        }
        return r;
      };
      const hors = couper(reste, false);
      if (hors.length >= 3 && Math.abs(_aire(hors)) > 1e-6) out.push(hors);
      reste = couper(reste, true);
    }
    if (reste.length >= 3 && Math.abs(_aire(reste)) > 1e-6 && !Q.length) out.push(reste);
    return out;
  }

  function _aire(p) {
    let a = 0;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1];
    return a / 2;
  }

  // Segment A → B (m) : morceaux [t0, t1] hors de tous les polygones convexes `polys` (sens positifs).
  function _horsConvexes(A, B, polys) {
    let ivs = [[0, 1]];
    polys.forEach(function (Q) {
      let t0 = 0, t1 = 1;
      const dx = B[0] - A[0], dz = B[1] - A[1];
      for (let i = 0; i < Q.length && t0 <= t1; i++) {
        const a = Q[i], b = Q[(i + 1) % Q.length], ex = b[0] - a[0], ez = b[1] - a[1];
        const fA = ex * (A[1] - a[1]) - ez * (A[0] - a[0]), d = ex * dz - ez * dx;
        if (Math.abs(d) < 1e-12) { if (fA < 0) t1 = -1; continue; }
        const t = -fA / d;
        if (d > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
      }
      if (t1 - t0 <= 1e-6) return;
      const out = [];
      ivs.forEach(function (iv) {
        if (t1 <= iv[0] || t0 >= iv[1]) { out.push(iv); return; }
        if (t0 > iv[0]) out.push([iv[0], t0]);
        if (t1 < iv[1]) out.push([t1, iv[1]]);
      });
      ivs = out;
    });
    return ivs.filter(function (iv) { return iv[1] - iv[0] > 1e-6; });
  }

  // Segment A → B (m) : morceaux [t0, t1] dans le contour `ring` (coupé à chaque bord, milieu de chaque morceau testé).
  function _dansAnneauIntervalles(ring, A, B) {
    const dx = B[0] - A[0], dz = B[1] - A[1], ts = [0, 1];
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length], ex = q[0] - p[0], ez = q[1] - p[1], d = dx * ez - dz * ex;
      if (Math.abs(d) < 1e-12) continue;
      const rx = p[0] - A[0], rz = p[1] - A[1], t = (rx * ez - rz * ex) / d, u = (rx * dz - rz * dx) / d;
      if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
    }
    ts.sort(function (a, b) { return a - b; });
    const out = [];
    for (let i = 0; i + 1 < ts.length; i++) {
      const tm = (ts[i] + ts[i + 1]) / 2;
      if (ts[i + 1] - ts[i] > 1e-6 && _dansRing(ring, A[0] + dx * tm, A[1] + dz * tm)) out.push([ts[i], ts[i + 1]]);
    }
    return out;
  }

  // Abscisse (m) du point (x, z) sur le contour `ring`, depuis son premier sommet : celle du point le plus proche sur
  // le bord le plus proche (à égalité, le premier : un point posé sur ring[0] vaut 0, jamais le périmètre).
  function _abscisse(ring, x, z) {
    let best = Infinity, s = 0, cumul = 0;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length], dx = q[0] - p[0], dz = q[1] - p[1];
      const l2 = dx * dx + dz * dz, l = Math.sqrt(l2);
      const t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / l2)) : 0;
      const d = Math.hypot(p[0] + dx * t - x, p[1] + dz * t - z);
      if (d < best - 1e-9) { best = d; s = cumul + t * l; }
      cumul += l;
    }
    return s;
  }

  // ── POI : panneau (icône + nom) toujours face à la caméra, à hauteur de tête ─────────────────────────
  // ⚠️ contrat (décision produit) : un panneau n'est JAMAIS caché par la géométrie (depthTest coupé, dessiné après
  // tout) : un POI relevé dans un pilier ou derrière reste lisible. Borné à la distance de vue, plus petit et plus
  // pâle au loin (_majPanneaux). Un POI dans un volume fermé (pilier, mur, type perso) est collé contre la face de
  // ce volume la plus proche de la caméra, pour ne pas sembler flotter dans la roche. En mode galerie (et dans les
  // tubes du mode mixte), `ou` [x, z] (m) fixe la place du panneau, dans le tube (_contreParoi).
  // POI danger (poiDanger.js > estDanger) : liseré rouge et halo rouge au sol (_ajouterPanneau), visible de près
  // aussi ; POI favori (Favoris.isFav) : ⭐ dans le coin haut droit du panneau.

  // Jetons de la charte du thème SOMBRE, quel que soit le thème affiché : lus dans la règle `:root` des feuilles
  // (style.css), que le thème clair surcharge sur html.kta-theme-light — getComputedStyle rendrait le clair.
  // Repli : les valeurs sombres de la charte. Lus une fois par ouverture (_e.jetonsSombres).
  const JETONS = {
    surface: ["--kta-surface", "#1a1f2e"], fond: ["--kta-fond", "#0a0d18"], texte: ["--kta-texte", "#e8eaf0"],
    accent: ["--kta-accent", "#f4c542"], erreur: ["--kta-erreur", "#ff8c8c"],
    interaction: ["--kta-interaction", "#8cb4ff"], ok: ["--kta-ok", "#6ee287"], avert: ["--kta-avert", "#ffb380"],
    violet: ["--kta-violet", "#a78bfa"], magenta: ["--kta-magenta", "#ff4ecb"], neutre: ["--kta-texte-3", "#98a1b3"]
  };
  function _jetonsSombres() {
    if (_e.jetonsSombres) return _e.jetonsSombres;
    const j = {};
    Object.keys(JETONS).forEach(function (c) { j[c] = JETONS[c][1]; });
    const feuilles = document.styleSheets;
    for (let i = 0; i < feuilles.length; i++) {
      let regles = null;
      try { regles = feuilles[i].cssRules; } catch (err) { continue; }   // feuille d'une autre origine
      for (let k = 0; regles && k < regles.length; k++) {
        const r = regles[k];
        if (r.selectorText !== ":root" || !r.style.getPropertyValue("--kta-surface")) continue;
        Object.keys(JETONS).forEach(function (c) { j[c] = r.style.getPropertyValue(JETONS[c][0]).trim() || j[c]; });
        return (_e.jetonsSombres = j);
      }
    }
    return (_e.jetonsSombres = j);
  }

  function _estDanger(p) {
    const D = window.KtaPoiDanger;
    return D && typeof D.estDanger === "function" ? D.estDanger(p) : _premierTag(p) === "danger";
  }

  // Passage entre niveaux qu'on peut prendre : POI jonction avec un moyen (escalier, échelons, corde ; pas pa).
  function _estPassage(p) {
    const J = window.KtaPoiJonction;
    return !!J && !!p && J.estJonction(p) && !!J.moyen(_premierTag(p));
  }

  // Couleur du tracé `jonction` du canon (celle de la légende), repli : magenta de la charte sombre.
  function _couleurJonction(coul) {
    const s = typeof window.ktaResolveStyle === "function"
      ? window.ktaResolveStyle("traces", "jonction", { flat: true }) : null;
    return (s && s.color) || coul.magenta;
  }

  function _estFavori(p) {
    const F = window.Favoris;
    try { return !!F && typeof F.isFav === "function" && F.isFav(p.id, p.uid); } catch (err) { return false; }
  }

  // Étoile pleine à 5 branches (canvas), centre (cx, cy), rayon r.
  function _etoile(ctx, cx, cy, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
      if (i) ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      else ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
  }

  // Panneau aux couleurs de la charte, TOUJOURS celles du thème sombre (décision produit : la scène est noire dans
  // les deux thèmes, _jetonsSombres). Carte surface, liseré doré (rouge pour un danger, `opts.bord` pour un membre ou
  // un repère), icône dans un carré arrondi (sauf `opts.sansIcone`), nom ENTIER sur 3 lignes au plus (coupé aux
  // espaces, « … » au-delà), ⭐ en haut à droite d'un favori. `opts.y` : hauteur (m) à la place de la tête.
  // La hauteur du canvas suit le nombre de lignes ; `userData.ratio` garde la proportion pour l'échelle du sprite.
  function _panneau(p, ou, opts) {
    const o = opts || {};
    const W = 512, PAD = 18, ICONE = 76, LIGNE = 38, ETOILE = 40;
    const POLICE = "600 30px 'KTA Emoji', system-ui, -apple-system, sans-serif";
    const coul = _jetonsSombres();
    const danger = !o.bord && _estDanger(p), favori = !o.bord && _estFavori(p);
    const passage = !o.bord && _estPassage(p._v3dJonction || p);
    const bord = o.bord || (danger ? coul.erreur : passage ? _couleurJonction(coul) : coul.accent);
    // Même titre que la fiche 2D (utils.js > buildPointPopupHtml : `nom`) ; l'id n'est qu'un repli technique.
    const nom = String(p.nom || p.name || p.id || (Array.isArray(p.tags) && p.tags[0]) || "").slice(0, 120);
    let url = null;
    try {
      url = !o.sansIcone && typeof window.getIconUrlForPoint === "function" ? window.getIconUrlForPoint(p) : null;
    } catch (err) { url = null; }
    const cv = document.createElement("canvas");
    const ctx = cv.getContext("2d");
    ctx.font = POLICE;
    const xTexte = url ? PAD + ICONE + 16 : PAD + 4, largeur = W - xTexte - PAD - (favori ? ETOILE : 0);
    const lignes = [];
    let cur = "";
    nom.split(/\s+/).filter(Boolean).forEach(function (mot) {
      // Un mot plus long que la ligne est coupé à la lettre.
      while (ctx.measureText(mot).width > largeur) {
        let n = mot.length - 1;
        while (n > 1 && ctx.measureText(mot.slice(0, n)).width > largeur) n--;
        if (cur) { lignes.push(cur); cur = ""; }
        lignes.push(mot.slice(0, n));
        mot = mot.slice(n);
      }
      const essai = cur ? cur + " " + mot : mot;
      if (ctx.measureText(essai).width <= largeur) cur = essai;
      else { lignes.push(cur); cur = mot; }
    });
    if (cur) lignes.push(cur);
    if (lignes.length > 3) {
      lignes.length = 3;
      let d = lignes[2];
      while (d && ctx.measureText(d + "…").width > largeur) d = d.slice(0, -1);
      lignes[2] = d + "…";
    }
    const H = Math.max((url ? ICONE : LIGNE) + 2 * PAD, lignes.length * LIGNE + 2 * PAD);
    // Carte coupée à la largeur du texte (icône, étoile ou ↕ comprises), même taille de lettres (userData.part).
    const L = Math.min(W, Math.ceil(Math.max.apply(null, lignes.map(function (l) {
      return ctx.measureText(l).width;
    }).concat([0])) + xTexte + PAD + 4 + (favori ? ETOILE : 0) +
      (passage && !url ? 36 : 0)));
    cv.width = L; cv.height = H;
    const arrondi = function (x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    };
    const dessiner = function (img) {
      ctx.clearRect(0, 0, L, H);
      arrondi(2, 2, L - 4, H - 4, 18);
      ctx.globalAlpha = 0.92; ctx.fillStyle = coul.surface; ctx.fill(); ctx.globalAlpha = 1;
      ctx.lineWidth = danger ? 5 : 3; ctx.strokeStyle = bord; ctx.stroke();
      if (url) {
        arrondi(PAD, (H - ICONE) / 2, ICONE, ICONE, 14);
        ctx.fillStyle = coul.fond; ctx.fill();
        if (img) {
          try { ctx.drawImage(img, PAD + 8, (H - ICONE) / 2 + 8, ICONE - 16, ICONE - 16); } catch (err) { /* illisible */ }
        }
      }
      if (passage) {
        // ↕ dans une pastille à la couleur du liseré, au coin de l'icône : le passage entre niveaux.
        const bx = url ? PAD + ICONE - 4 : L - PAD - 18, by = url ? (H - ICONE) / 2 + 4 : PAD + 14;
        ctx.beginPath(); ctx.arc(bx, by, 17, 0, Math.PI * 2); ctx.fillStyle = bord; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = coul.fond; ctx.stroke();
        ctx.fillStyle = coul.fond; ctx.font = "700 26px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("↕", bx, by + 1);
        ctx.textAlign = "start";
      }
      if (favori) {
        _etoile(ctx, L - PAD - ETOILE / 2 + 4, PAD + ETOILE / 2 - 2, ETOILE / 2 - 2);
        ctx.fillStyle = coul.accent; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = coul.fond; ctx.stroke();
      }
      ctx.fillStyle = coul.texte;
      ctx.font = POLICE;
      ctx.textBaseline = "middle";
      const y0 = H / 2 - (lignes.length - 1) * LIGNE / 2;
      lignes.forEach(function (l, i) { ctx.fillText(l, xTexte, y0 + i * LIGNE); });
    };
    dessiner(null);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    // Canvas source libéré une fois la texture envoyée au GPU (le dessin est final : seul le chargement de l'icône
    // le refait, avant cette libération). 🩸 Après une perte de contexte les tuiles sont reconstruites : aucun
    // panneau d'avant n'est renvoyé au GPU depuis ce canvas vidé.
    const liberer = function () { tex.onUpdate = function () { cv.width = cv.height = 0; tex.onUpdate = null; }; };
    if (!url) liberer();
    const mat = new THREE.SpriteMaterial({ map: tex, fog: true, depthWrite: false, depthTest: false,
      transparent: true });
    const sp = new THREE.Sprite(mat);
    sp.userData.ratio = H / L;
    sp.userData.part = L / W;
    sp.userData.lettre = 30 / H;   // part de la hauteur du panneau prise par une ligne de texte (POLICE)
    sp.userData.fond = coul.surface;
    sp.scale.set(PANNEAU.l * sp.userData.part, PANNEAU.l * sp.userData.part * sp.userData.ratio, 1);
    const x = ou ? ou[0] : p.x / _e.sc, z = ou ? ou[1] : p.y / _e.sc;
    // Sol local (masse au sol : remblai ou sol abaissé, _solMasse) : le panneau garde sa hauteur au-dessus de lui.
    const solP = _solMasse(x, z);
    sp.position.set(x, Number.isFinite(o.y) ? o.y + solP : Math.min(solP + _e.oeil + 0.4, _e.hauteur - 0.3), z);
    sp.renderOrder = 10;
    const jonction = passage ? (p._v3dJonction || p) : null;
    // `point` : le POI d'origine (celui de la carte), dont la fiche s'ouvre au toucher (_toucher).
    sp.userData.texPanneau = tex;
    // `url`, `passage`, `lie` : l'icône réduite et le rang du dé-chevauchement (_majPanneaux, _desencombrer).
    sp.userData.poi = { x: x, z: z, anneau: ou ? null : _volumeContenant(x, z), nom: nom, jonction: jonction,
      danger: danger, favori: favori, bord: bord, genre: o.genre || "poi", point: p._v3dJonction || p,
      url: url, passage: passage, lie: !o.bord && _liaisonsPortail(p._v3dJonction || p).length > 0,
      icone: false, masque: false };
    _e.panneaux.add(sp);
    _e.panneauxGen++;
    if (url) {
      const img = new Image();
      img.addEventListener("load", function () {
        if (!_e || !mat.map) return;
        dessiner(img);
        liberer();
        tex.needsUpdate = true;
        _e.sale = true;
      });
      // Icône introuvable : le panneau reste tel qu'il est (sans icône), son canvas est libéré après envoi au GPU.
      img.addEventListener("error", function () {
        if (!_e || !mat.map) return;
        liberer();
        tex.needsUpdate = true;
        _e.sale = true;
      });
      img.src = url;
    }
    return sp;
  }

  // Panneau d'un POI ajouté au groupe d'une tuile, avec le halo au sol d'un danger (anneau et disque pâle, rouge de
  // la charte, non éclairés). Le halo suit la place du panneau (_majPanneaux : face du pilier vue) et reste montré
  // de près, quand le panneau s'efface : on se tient dessus.
  // ⚠️ contrat (décision produit) : un POI dont la plaque est posée sur une paroi n'a pas de panneau (la plaque porte
  // son nom, _plaque) ; `force` : le panneau de la plaque unie, au-delà de PLAQUE.max noms.
  function _ajouterPanneau(groupe, p, ou, force) {
    if (!force && _e.plaquesParoi && _e.plaquesParoi.has(p._v3dJonction || p)) return null;
    const sp = _panneau(p, ou);
    if (!sp) return null;
    groupe.add(sp);
    if (!sp.userData.poi.danger) return sp;
    const e = _e;
    if (!e.mats.halo) {
      const c = new THREE.Color();
      try { c.setStyle(_jetonsSombres().erreur); } catch (err) { c.set(0xff8c8c); }
      // toneMapped coupé : le rouge reste celui du jeton (ACES le délavait en saumon).
      e.mats.halo = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: HALO.opacite,
        toneMapped: false, depthWrite: false, side: THREE.DoubleSide });
      e.mats.haloFond = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: HALO.fond,
        toneMapped: false, depthWrite: false, side: THREE.DoubleSide });
    }
    if (!e.geoHalo) {
      e.geoHalo = { anneau: new THREE.RingGeometry(HALO.r0, HALO.r1, 40), fond: new THREE.CircleGeometry(HALO.r0, 40) };
      e.geoHalo.anneau.rotateX(-Math.PI / 2);
      e.geoHalo.fond.rotateX(-Math.PI / 2);
    }
    const halo = new THREE.Group();
    [[e.geoHalo.anneau, e.mats.halo], [e.geoHalo.fond, e.mats.haloFond]].forEach(function (g) {
      const me = new THREE.Mesh(g[0], g[1]);
      me.userData.partage = true;   // géométrie et matériau de la vue : jamais libérés avec la tuile
      me.renderOrder = 3;
      halo.add(me);
    });
    halo.position.set(sp.userData.poi.x, HALO.y + _solMasse(sp.userData.poi.x, sp.userData.poi.z), sp.userData.poi.z);
    halo.userData.famille = "halo";
    groupe.add(halo);
    sp.userData.halo = halo;
    e.halos++;
    return sp;
  }

  // Grille des volumes fermés du niveau (anneaux en mètres), faite à chaque _reindexer : un POI y trouve son pilier.
  function _grilleVolumes(structures) {
    const g = new Map(), c = 8;
    for (let i = 0; i < structures.length; i++) {
      const s = structures[i];
      if (_estLigne(s.type)) continue;
      const a = _anneau(s.points, _e.sc);
      if (a.length < 3) continue;
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      a.forEach(function (q) {
        x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]);
      });
      for (let gx = Math.floor(x0 / c); gx <= Math.floor(x1 / c); gx++) {
        for (let gz = Math.floor(z0 / c); gz <= Math.floor(z1 / c); gz++) {
          const k = gx + "," + gz;
          if (!g.has(k)) g.set(k, []);
          g.get(k).push(a);
        }
      }
    }
    _e.volumes = { cases: g, c: c };
  }

  function _volumeContenant(x, z) {
    const v = _e.volumes;
    if (!v) return null;
    const l = v.cases.get(Math.floor(x / v.c) + "," + Math.floor(z / v.c));
    if (!l) return null;
    for (let i = 0; i < l.length; i++) { if (_dansRing(l[i], x, z)) return l[i]; }
    return null;
  }

  // (x, z) (m) dans le contour `a` ([[x, z]], m) ?
  function _dansRing(a, x, z) {
    let dedans = false;
    for (let j = 0, k = a.length - 1; j < a.length; k = j++) {
      const p = a[j], q = a[k];
      if ((p[1] > z) !== (q[1] > z) && x < (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]) + p[0]) dedans = !dedans;
    }
    return dedans;
  }

  // Point du contour le plus proche de (cx, cz), avancé de 8 cm vers lui (devant la face, pas dedans).
  function _bordProche(a, cx, cz) {
    let best = null, d = Infinity;
    for (let i = 0; i < a.length; i++) {
      const p = a[i], q = a[(i + 1) % a.length], vx = q[0] - p[0], vz = q[1] - p[1], l2 = vx * vx + vz * vz;
      const t = l2 ? Math.max(0, Math.min(1, ((cx - p[0]) * vx + (cz - p[1]) * vz) / l2)) : 0;
      const x = p[0] + t * vx, z = p[1] + t * vz, dd = Math.hypot(cx - x, cz - z);
      if (dd < d) { d = dd; best = [x, z]; }
    }
    if (d > 1e-6) { best[0] += (cx - best[0]) / d * 0.08; best[1] += (cz - best[1]) / d * 0.08; }
    return best;
  }

  // Panneaux : dans le rayon de scène (_rayonScene, depuis son centre : _centreScene), échelle 1 → 0,5 et opacité
  // 1 → 0,4 vers la limite. De près (distance à la caméra) : rien sous PRES.min, fondu jusqu'à PRES.net, et jamais plus
  // large que PRES.ecran de l'écran (champ horizontal de la caméra à cette distance). En vue plongeante, jamais de
  // lettres sous PANNEAU_LETTRE_MIN px (décision produit : un panneau lu de loin reste lisible, la scène non).
  // ⚠️ contrat (décision produit, comme la carte 2D) : en vue plongeante, un panneau de POI qui couvrirait plus de
  // PANNEAU_REDUIT.sol m de sol devient son icône seule (PANNEAU_REDUIT.px px, _iconeReduite), le nom revient sous
  // PANNEAU_REDUIT.solNom m ; puis les panneaux qui se recouvrent à l'écran n'en gardent qu'un (_desencombrer). Membres,
  // repères, mesures et 🏁 ne se réduisent jamais ; membres et repères ne se masquent qu'entre eux (sécurité).
  function _majPanneaux() {
    const e = _e, cam = e.camera.position, c = _centreScene(), px = c.x, pz = c.z;
    const demiV = Math.tan(e.camera.fov * Math.PI / 360), demiChamp = demiV * (e.camera.aspect || 1);
    const hEcran = e.vue === "plongee" && e.cv ? e.cv.clientHeight : 0;
    const W = e.cv ? e.cv.clientWidth : 0, H = e.cv ? e.cv.clientHeight : 0;
    const v = e.v3 || (e.v3 = new THREE.Vector3());
    const R = PANNEAU_REDUIT, candidats = [];
    e.camera.updateMatrixWorld();
    e.panneaux.forEach(function (sp) {
      const u = sp.userData.poi;
      let x = u.x, z = u.z;
      if (u.anneau) { const b = _bordProche(u.anneau, cam.x, cam.z); x = b[0]; z = b[1]; }
      const k = Math.hypot(x - px, z - pz) / _rayonScene();
      const dc = Math.hypot(x - cam.x, sp.position.y - cam.y, z - cam.z);
      const halo = sp.userData.halo;
      if (halo) { halo.visible = k <= 1; halo.position.x = x; halo.position.z = z; }
      const pr = u.jonction ? PRES_PASSAGE : PRES;
      const avant = u.masque;
      u.ecran = null;
      u.masque = false;
      sp.visible = k <= 1 && dc >= pr.min;
      if (!sp.visible) return;
      sp.position.x = x; sp.position.z = z;
      // Profondeur devant la caméra (la largeur à l'écran en dépend) ; derrière elle, la distance suffit.
      v.copy(sp.position).applyMatrix4(e.camera.matrixWorldInverse);
      const prof = -v.z, vx = v.x, vy = v.y;
      const ratioNom = sp.userData.ratio || PANNEAU.h / PANNEAU.l;
      const f = sp.userData.part || 1;
      const pres = Math.min(1, (dc - pr.min) / (pr.net - pr.min));
      let l0 = PANNEAU.l * (1 - 0.5 * k), mpp = 0;
      if (hEcran > 0 && prof > 0 && sp.userData.lettre) {
        // Largeur (avant `f`) dont une ligne fait PANNEAU_LETTRE_MIN px à cette profondeur.
        mpp = 2 * prof * demiV / hEcran;
        l0 = Math.max(l0, PANNEAU_LETTRE_MIN * mpp / (sp.userData.lettre * ratioNom * f));
      }
      // Réduit à l'icône : POI seuls, en plongée ; hystérésis sur la largeur de sol du panneau entier.
      const sol = l0 * f;
      const icone = u.genre === "poi" && mpp > 0 && (u.icone ? sol > R.solNom : sol > R.sol);
      if (icone !== u.icone) _iconeReduite(sp, icone);
      let l, ratio;
      if (icone) {
        l = R.px * mpp; ratio = 1;
        sp.scale.set(l, l, 1);
        sp.material.opacity = (1 - R.opacite * k) * pres;
      } else {
        // En plongée, le plafond porte sur la largeur montrée (l × f), celle d'un panneau sans icône comprise.
        const plafond = hEcran > 0 ? PRES.ecranEdition / f : PRES.ecran;
        l = Math.min(l0, plafond * 2 * (prof > 0 ? prof : dc) * demiChamp) * f; ratio = ratioNom;
        sp.scale.set(l, l * ratio, 1);
        sp.material.opacity = (1 - 0.6 * k) * pres;
      }
      // Place et taille à l'écran (px CSS) pour le dé-chevauchement ; derrière la caméra ou hors champ : rien à
      // départager.
      if (prof <= 0 || !W || !H || !_montreDansScene(sp.parent)) return;
      const w = l / (2 * prof * demiChamp) * W, q = { x: (vx / (prof * demiChamp) + 1) / 2 * W,
        y: (1 - vy / (prof * demiV)) / 2 * H, w: w, h: w * ratio };
      if (q.x + w / 2 < 0 || q.x - w / 2 > W || q.y + q.h / 2 < 0 || q.y - q.h / 2 > H) return;
      u.ecran = q;
      if (u.genre === "poi" || u.genre === "membre" || u.genre === "repere") {
        candidats.push({ sp: sp, u: u, dc: dc, avant: avant, fixe: !hEcran && dc <= DESENCOMBRE.loinYeux });
      }
    });
    _desencombrer(candidats, W, H);
    _majVignette();
  }

  // Dé-chevauchement : par groupe (POI ; membres et repères), du plus prioritaire au moins prioritaire — membre
  // (un repère ne cache jamais un membre), danger, favori, passage entre niveaux, point lié à un autre plan, puis
  // le plus proche de la caméra (un panneau déjà
  // montré garde un peu d'avance : il ne clignote pas quand deux distances se croisent) —, un panneau qui recouvre
  // un panneau déjà gardé est masqué (visible = false : ni dessiné ni visé). Grille d'écran de DESENCOMBRE.cellule px :
  // chaque panneau ne se compare qu'aux panneaux gardés de ses cellules (jamais n²). `fixe` (près, à hauteur
  // d'yeux) : jamais masqué, il prend sa place d'abord.
  // ⚠️ contrat : refait seulement si la caméra, la taille de la vue ou les panneaux candidats ont changé
  // (e.sigDesencombre) ; sinon les masques de la fois d'avant sont reposés tels quels.
  function _desencombrer(candidats, W, H) {
    const e = _e, m = e.camera.matrixWorld.elements;
    let sig = W + "x" + H + "|" + e.panneauxGen + "|" + candidats.length;
    for (let i = 0; i < 16; i++) sig += "|" + m[i].toFixed(3);
    if (sig === e.sigDesencombre) {
      candidats.forEach(function (c) { c.u.masque = c.avant; if (c.avant) c.sp.visible = false; });
      return;
    }
    e.sigDesencombre = sig;
    const t0 = performance.now();
    const rang = function (u) {
      return u.genre === "membre" ? -1 : u.danger ? 0 : u.favori ? 1 : u.passage ? 2 : u.lie ? 3 : 4;
    };
    candidats.forEach(function (c) { c.r = rang(c.u); c.d = c.avant ? c.dc : c.dc * 0.85; });
    candidats.sort(function (a, b) {
      return (b.fixe - a.fixe) || (a.r - b.r) || (a.d - b.d);
    });
    const C = DESENCOMBRE.cellule, M = DESENCOMBRE.marge / 2, grilles = [new Map(), new Map()];
    let masques = 0;
    candidats.forEach(function (c) {
      const q = c.u.ecran, g = grilles[c.u.genre === "poi" ? 0 : 1];
      const x0 = q.x - q.w / 2 - M, x1 = q.x + q.w / 2 + M, y0 = q.y - q.h / 2 - M, y1 = q.y + q.h / 2 + M;
      const gx0 = Math.floor(x0 / C), gx1 = Math.floor(x1 / C), gy0 = Math.floor(y0 / C), gy1 = Math.floor(y1 / C);
      let couvre = false;
      for (let gx = gx0; gx <= gx1 && !couvre; gx++) {
        for (let gy = gy0; gy <= gy1 && !couvre; gy++) {
          const l = g.get(gx * 100003 + gy);
          for (let i = 0; l && i < l.length; i++) {
            const o = l[i];
            if (x0 < o[2] && x1 > o[0] && y0 < o[3] && y1 > o[1]) { couvre = true; break; }
          }
        }
      }
      c.u.masque = couvre && !c.fixe;
      if (c.u.masque) { c.sp.visible = false; masques++; return; }
      const boite = [x0, y0, x1, y1];
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gy = gy0; gy <= gy1; gy++) {
          const k = gx * 100003 + gy, l = g.get(k);
          if (l) l.push(boite); else g.set(k, [boite]);
        }
      }
    });
    e.desencombre = { candidats: candidats.length, masques: masques, ms: performance.now() - t0,
      fois: ((e.desencombre && e.desencombre.fois) || 0) + 1 };
  }

  // Bascule d'un panneau de POI entre son panneau (texture propre, userData.texPanneau) et son icône réduite (texture
  // partagée par icône et par marque, e.icones) : icône de la carte dans une pastille sombre (lisible sur le calcaire
  // clair), cerclée de rouge (danger) ou de la couleur des passages, ⭐ d'un favori ; sans icône connue, la pastille
  // et un point à la couleur du liseré. 🩸 Une texture partagée n'est jamais libérée avec le panneau (_libererTuile :
  // texPanneau d'abord).
  function _iconeReduite(sp, reduite) {
    const e = _e, u = sp.userData.poi;
    u.icone = reduite;
    u.masque = false;
    if (!reduite) {
      sp.material.map = sp.userData.texPanneau;
      sp.material.needsUpdate = true;
      return;
    }
    const cle = (u.url || "") + "|" + (u.danger || u.passage ? u.bord : "") + "|" + (u.favori ? "f" : "") +
      (u.url ? "" : "|" + u.bord);
    let tex = e.icones.get(cle);
    if (!tex) {
      const N = 96, cv = document.createElement("canvas"), ctx = cv.getContext("2d"), coul = _jetonsSombres();
      cv.width = cv.height = N;
      const dessiner = function (img) {
        ctx.clearRect(0, 0, N, N);
        ctx.beginPath(); ctx.arc(N / 2, N / 2, N / 2 - 4, 0, Math.PI * 2);
        ctx.globalAlpha = 0.85; ctx.fillStyle = coul.fond; ctx.fill(); ctx.globalAlpha = 1;
        if (u.danger || u.passage) { ctx.lineWidth = 6; ctx.strokeStyle = u.bord; ctx.stroke(); }
        if (img) {
          try { ctx.drawImage(img, 18, 18, N - 36, N - 36); } catch (err) { /* illisible */ }
        } else if (!u.url) {
          ctx.beginPath(); ctx.arc(N / 2, N / 2, 12, 0, Math.PI * 2); ctx.fillStyle = u.bord; ctx.fill();
        }
        if (u.favori) {
          _etoile(ctx, N - 18, 18, 15);
          ctx.fillStyle = coul.accent; ctx.fill();
          ctx.lineWidth = 2; ctx.strokeStyle = coul.fond; ctx.stroke();
        }
      };
      dessiner(null);
      tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      e.icones.set(cle, tex);
      if (u.url) {
        const img = new Image();
        img.addEventListener("load", function () {
          if (_e !== e) return;
          dessiner(img);
          tex.needsUpdate = true;
          e.sale = true;
        });
        img.src = u.url;
      }
    }
    sp.material.map = tex;
    sp.material.needsUpdate = true;
  }

  // ── Vignette photo du POI le plus proche ────────────────────────────────────────────────────────────
  // ⚠️ contrat (décision produit) : UNE vignette à la fois, au-dessus du panneau du POI le plus proche du centre de la
  // scène (_centreScene : soi à hauteur d'yeux, le point visé en plongée) parmi les panneaux de POI montrés — pas
  // réduits à l'icône, pas masqués par le dé-chevauchement ; les panneaux sont ceux du niveau de la vue. Image : la
  // première photo de sa fiche (photos.js > getPhotosForPointRef, même ordre que la fiche 2D), « 1/n » s'il y en a
  // plusieurs ; un POI sans photo garde son panneau tel quel. Toucher la vignette ouvre la fiche (même userData.poi
  // que le panneau, _panneauVise). Coupée sous une greffe qui coupe les fiches (ctx.regler({ fiches: false })).
  // Mémoire bornée : image réduite à VIGNETTE.px, canvas libéré après envoi au GPU, texture libérée dès que le POI
  // n'est plus le plus proche et à la fermeture ; aucune photo lue tant qu'aucun panneau de POI n'est montré.
  // 🩸 Lecture IndexedDB asynchrone : un jeton écarte une réponse arrivée après un changement de POI ou la fermeture.
  // 🩸 Reprise du contexte WebGL : _monterScene repart d'un état neuf, jamais dispose() de l'ancienne texture.

  // État neuf de la vignette ; `avant` (reprise du contexte) : jeton et compteurs gardés.
  function _vignetteNeuve(avant) {
    const a = avant || {};
    return { sp: null, cle: null, jeton: (a.jeton || 0) + 1, n: 0, sans: new Set(),
      lectures: a.lectures || 0, posees: a.posees || 0, liberees: a.liberees || 0 };
  }

  // Clé des photos d'un POI : plan, uid, nom (la fiche lit sous l'uid puis sous le nom) ; null sans identité.
  function _clePhotos(p) {
    if (!p || (!p.uid && !p.id)) return null;
    return (window._currentLoadedPlanId || "default") + "|" + (p.uid || "") + "|" + String(p.id || "");
  }

  // À chaque image où les panneaux sont revus (_majPanneaux, après le dé-chevauchement) : choisit le POI, charge ou
  // libère sa vignette, la pose au-dessus de son panneau (centre du sprite décalé : « au-dessus » à l'écran, vue
  // plongeante comprise), à son opacité et proportionnée à lui.
  function _majVignette() {
    const e = _e, V = e.vignette;
    if (!V) return;
    let cible = null;
    if (_permisGreffe("fiches") && window.MyKTAMapPhotos) {
      const c = _centreScene();
      let best = Infinity, cour = null, dCour = Infinity;
      e.panneaux.forEach(function (sp) {
        const u = sp.userData.poi;
        if (u.genre !== "poi" || !sp.visible || u.icone || u.masque || !sp.parent || !_montreDansScene(sp.parent)) {
          return;
        }
        const d = Math.hypot(sp.position.x - c.x, sp.position.z - c.z);
        if (d < best) { best = d; cible = sp; }
        if (V.cle && _clePhotos(u.point) === V.cle) { cour = sp; dCour = d; }
      });
      if (cour && dCour * VIGNETTE.garde <= best) cible = cour;
    }
    const cle = cible ? _clePhotos(cible.userData.poi.point) : null;
    if (cle !== V.cle) {
      _libererVignette();
      V.cle = cle;
      if (cle) _chargerVignette(cible.userData.poi.point, cle);
    }
    const s = V.sp;
    if (!s) return;
    const f = cible.userData.part || 1, h = cible.scale.x / f * VIGNETTE.part;
    s.position.copy(cible.position);
    s.scale.set(h / s.userData.ratio, h, 1);
    s.center.set(0.5, -(cible.scale.y / 2 / h + VIGNETTE.ecart));
    s.material.opacity = cible.material.opacity;
    s.userData.poi = cible.userData.poi;
    s.visible = true;
  }

  // Première photo de la fiche du POI, réduite puis posée (_poserVignette) ; aucune : retenu (V.sans) jusqu'à ce que
  // les photos du plan changent (mktm:photos-changees).
  function _chargerVignette(p, cle) {
    const e = _e, V = e.vignette, Ph = window.MyKTAMapPhotos, jeton = ++V.jeton;
    if (V.sans.has(cle)) return;
    const planId = window._currentLoadedPlanId || "default";
    const lire = p.uid && typeof Ph.getPhotosForPointRef === "function"
      ? Ph.getPhotosForPointRef(planId, { uid: p.uid, id: p.id }) : Ph.getPhotosForPoint(planId, String(p.id || ""));
    V.lectures++;
    Promise.resolve(lire).then(function (arr) {
      if (_e !== e || V.jeton !== jeton) return null;
      if (!arr || !arr.length || !arr[0].blob) { V.sans.add(cle); return null; }
      return _reduirePhoto(arr[0].blob).then(function (cv) {
        if (!cv) return;
        if (_e !== e || V.jeton !== jeton) { cv.width = cv.height = 0; return; }
        _poserVignette(cv, arr.length);
      });
    }).catch(function (err) { console.warn("[Vue3D] photo du POI :", err && err.message); });
  }

  // Photo → canvas d'au plus VIGNETTE.px de côté : cadre arrondi à la couleur du liseré du panneau (posé à l'image
  // suivante, _majVignette), « 1/n » en pastille. L'URL blob: est révoquée dès l'image décodée.
  function _reduirePhoto(blob) {
    return new Promise(function (ok) {
      const url = URL.createObjectURL(blob), img = new Image();
      const fin = function (cv) { try { URL.revokeObjectURL(url); } catch (err) { /* déjà révoquée */ } ok(cv); };
      img.addEventListener("load", function () {
        const B = VIGNETTE.cadre, iw = img.naturalWidth, ih = img.naturalHeight;
        if (!iw || !ih) { fin(null); return; }
        const k = (VIGNETTE.px - 2 * B) / Math.max(iw, ih);
        const w = Math.max(1, Math.round(iw * k)), h = Math.max(1, Math.round(ih * k));
        const cv = document.createElement("canvas");
        cv.width = w + 2 * B; cv.height = h + 2 * B;
        cv.getContext("2d").drawImage(img, B, B, w, h);
        fin(cv);
      });
      img.addEventListener("error", function () { fin(null); });
      img.src = url;
    });
  }

  // Cadre et compteur dessinés autour de l'image déjà réduite, puis sprite dans la scène (hors des tuiles : il ne
  // part pas avec elles). Canvas libéré une fois la texture envoyée au GPU.
  function _poserVignette(cv, n) {
    const e = _e, V = e.vignette, coul = _jetonsSombres(), ctx = cv.getContext("2d");
    const B = VIGNETTE.cadre, W = cv.width, H = cv.height, r = 14;
    const cible = Array.from(e.panneaux).find(function (sp) { return _clePhotos(sp.userData.poi.point) === V.cle; });
    const arrondi = function (x, y, w, h, rr) {
      ctx.beginPath();
      ctx.moveTo(x + rr, y); ctx.arcTo(x + w, y, x + w, y + h, rr); ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr); ctx.arcTo(x, y, x + w, y, rr); ctx.closePath();
    };
    // Coins arrondis : l'image garde sa place, le dehors du cadre est effacé, puis le liseré par-dessus.
    ctx.globalCompositeOperation = "destination-in";
    arrondi(B / 2, B / 2, W - B, H - B, r); ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    ctx.lineWidth = B; ctx.strokeStyle = (cible && cible.userData.poi.bord) || coul.accent; ctx.stroke();
    if (n > 1) {
      ctx.font = "600 24px 'KTA Emoji', system-ui, -apple-system, sans-serif";
      const t = "1/" + n, tw = ctx.measureText(t).width, ph = 34, pw = tw + 20;
      arrondi(W - B - 6 - pw, H - B - 6 - ph, pw, ph, ph / 2);
      ctx.globalAlpha = 0.9; ctx.fillStyle = coul.surface; ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = coul.texte; ctx.textBaseline = "middle";
      ctx.fillText(t, W - B - 6 - pw + 10, H - B - 6 - ph / 2 + 1);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.name = "vignette-photo";
    tex.onUpdate = function () { cv.width = cv.height = 0; tex.onUpdate = null; };
    const mat = new THREE.SpriteMaterial({ map: tex, fog: true, depthWrite: false, depthTest: false,
      transparent: true });
    const sp = new THREE.Sprite(mat);
    sp.renderOrder = 11;
    sp.visible = false;
    sp.userData.ratio = H / W;
    sp.userData.vignette = true;
    e.scene.add(sp);
    V.sp = sp;
    V.n = n;
    V.posees++;
    e.sigDesencombre = null;   // les panneaux sont revus à l'image suivante, la vignette y est placée
    e.sale = true;
  }

  // Retire la vignette (sprite, matériau, texture) ; toute lecture en cours est écartée (jeton).
  function _libererVignette() {
    const e = _e, V = e && e.vignette;
    if (!V) return;
    V.jeton++;
    V.cle = null;
    V.n = 0;
    if (!V.sp) return;
    if (V.sp.parent) V.sp.parent.remove(V.sp);
    if (V.sp.material.map) V.sp.material.map.dispose();
    V.sp.material.dispose();
    V.sp = null;
    V.liberees++;
    e.sale = true;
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

  // ── Textures des structures (🧱) ──────────────────────────────────────────────────────────────────────

  // Type de structure → "roche" | "parpaing" | "pierre" (TEXTURE_TYPE) | null (couleur unie), en cache pour la vue.
  // Un type perso `cust-…`
  // n'a pas de type de base, seulement la géométrie de son entrée de légende (styleResolver.js > _styleCustom) :
  // en ligne, un front de taille ; en polygone, un pilier (il monte à toute la hauteur comme un pilier, la règle
  // du mur ne vaut que pour les clés `mur` et `mur-ligne`) : roche brute dans les deux cas, s'il est résolu
  // par le canon. Un type inconnu du canon garde sa couleur.
  function _textureDe(type) {
    const e = _e, cache = e.texType || (e.texType = new Map());
    if (cache.has(type)) return cache.get(type);
    let t = Object.prototype.hasOwnProperty.call(TEXTURE_TYPE, type) ? TEXTURE_TYPE[type] : null;
    if (!t && /^cust-/.test(type) && typeof window.ktaResolveStyle === "function" &&
        window.ktaResolveStyle("structures", type)) t = "roche";
    cache.set(type, t);
    return t;
  }

  function _texturesVoulues() {
    return typeof window.getVue3DTextures !== "function" || window.getVue3DTextures() === true;
  }

  // Textures HD : la préférence de l'appareil (sans config.js : coupé) ; en vigueur seulement avec les textures.
  function _hdVoulu() { return typeof window.getVue3DTexturesHD === "function" && window.getVue3DTexturesHD() === true; }
  function _hdActif() { return !!_e && _e.textures === true && _e.hd === true; }

  // Finesse du dessin : 1, ou HD.px en Textures HD. Taille en pixels d'une texture décrite par O (ROCHE, SOL…).
  // ⚠️ contrat : une longueur écrite en pixels dans un dessin (rayon d'un creux, pas d'une marche, pore) est
  // multipliée par _fin(), jamais le nombre de tirages : le dessin HD est le même, plus fin.
  function _fin() { return _hdActif() ? HD.px : 1; }
  function _px(O) { return O.px * _fin(); }

  // Champ de bruit de valeur répétable n × n (Float32Array, [0, 1]) : grille gx × gy bouclée, interpolation douce,
  // indices et poids précalculés par colonne et par ligne (aucune division ni arrondi par pixel).
  function _champBoucle(alea, gx, gy, n) {
    const grille = new Float32Array(gx * gy), out = new Float32Array(n * n);
    for (let i = 0; i < gx * gy; i++) grille[i] = alea();
    const axe = function (g) {
      const i0 = new Int32Array(n), i1 = new Int32Array(n), w = new Float32Array(n);
      for (let p = 0; p < n; p++) {
        const f = p * g / n, k = Math.floor(f), t = f - k;
        i0[p] = k % g; i1[p] = (k + 1) % g; w[p] = t * t * (3 - 2 * t);
      }
      return { i0: i0, i1: i1, w: w };
    };
    const ax = axe(gx), ay = axe(gy);
    for (let y = 0; y < n; y++) {
      const l0 = ay.i0[y] * gx, l1 = ay.i1[y] * gx, sy = ay.w[y];
      for (let x = 0; x < n; x++) {
        const c0 = ax.i0[x], c1 = ax.i1[x], sx = ax.w[x];
        const a = grille[l0 + c0] + (grille[l0 + c1] - grille[l0 + c0]) * sx;
        const b = grille[l1 + c0] + (grille[l1 + c1] - grille[l1 + c0]) * sx;
        out[y * n + x] = a + (b - a) * sy;
      }
    }
    return out;
  }

  // Appareil répétable de `o.px` px → { couleur, normale } (canvas). `o.assises` : du bas du motif vers
  // le haut, { bas (px), demiLit (px : demi-joint du lit au-dessus), onde ([amplitude px, périodes, phase] | null),
  // blocs: [{ x (px : joint à gauche du bloc), pente (px par px de hauteur), demi (px), teinte [r, g, b] }] } ;
  // le lit d'en haut du motif est celui d'en bas (motif sans couture dans les deux sens).
  // Hauteur : 1 sur la face, descend en `biseau` px vers le joint (arête émoussée), mortier en creux ; normal map
  // tirée de cette hauteur (_carteNormale, force `relief`). 🩸 Le canvas a y vers le bas et la texture v vers le
  // haut (flipY) : la ligne y est écrite à la rangée n − 1 − y, et la pente selon v suit y.
  // ⚠️ Coût proportionnel au nombre de pixels (PARPAING.px, ROCHE.px) : tout ce qui ne dépend pas du pixel est
  // précalculé (lits ondulés par colonne, champs de bruit), aléa du grain par un générateur entier.
  function _appareil(o, alea) {
    const n = o.px, A = o.assises, na = A.length, haut = new Float32Array(n * n);
    const img = new Uint8ClampedArray(n * n * 4), base = new THREE.Color(o.couleur), mo = new THREE.Color(o.mortier);
    const tache = _champBoucle(alea, 8, 8, n), face = _champBoucle(alea, 32, 32, n), lits = _champBoucle(alea, 3, 28, n);
    // Lits (bas de chaque assise, plus le haut du motif = le premier lit + n) par colonne.
    const lit = new Float32Array((na + 1) * n);
    for (let i = 0; i <= na; i++) {
      const a = A[i % na], w = a.onde;
      for (let x = 0; x < n; x++) {
        lit[i * n + x] = a.bas + (i === na ? n : 0) + (w ? w[0] * Math.sin(2 * Math.PI * w[1] * x / n + w[2]) : 0);
      }
    }
    let graine = Math.floor(alea() * 2147483647) | 1;
    const grain = function () { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296; };
    const bR = base.r * 255, bG = base.g * 255, bB = base.b * 255, mR = mo.r * 255, mG = mo.g * 255, mB = mo.b * 255;
    const biseau = o.biseau, bosse = o.bosse, grR = o.grainRelief, grC = o.grain, ta = o.taches, li = o.lits;
    for (let y = 0; y < n; y++) {
      const ligne = (n - 1 - y) * n;
      for (let x = 0; x < n; x++) {
        let yy = y, i = 0;
        if (yy < lit[x]) yy += n;
        while (i < na - 1 && yy >= lit[(i + 1) * n + x]) i++;
        const a = A[i], bas = lit[i * n + x], yc = yy - bas;
        const eLit = Math.min(yc - A[(i + na - 1) % na].demiLit, lit[(i + 1) * n + x] - yy - a.demiLit);
        const blocs = a.blocs;
        let dx = n, demi = 0, k = 0, gauche = n;
        for (let j = 0; j < blocs.length; j++) {
          const b = blocs[j];
          let d = x - b.x - b.pente * yc;
          while (d < 0) d += n;
          while (d >= n) d -= n;
          if (d < gauche) { gauche = d; k = j; }
          const dd = d < n - d ? d : n - d;
          if (dd < dx) { dx = dd; demi = b.demi; }
        }
        const bord = Math.min(dx - demi, eLit), p = y * n + x, o4 = (ligne + x) * 4;
        if (bord < 0) {
          const f = 0.92 + grain() * 0.14;
          haut[p] = 0.05 + grain() * 0.08;
          img[o4] = mR * f; img[o4 + 1] = mG * f; img[o4 + 2] = mB * f;
        } else {
          const t = bord < biseau ? bord / biseau : 1, s = t * t * (3 - 2 * t), te = blocs[k].teinte;
          haut[p] = 0.3 + 0.7 * s + (face[p] - 0.5) * bosse + (grain() - 0.5) * grR;
          const f = (1 - ta / 2 + ta * tache[p]) * (1 + (grain() - 0.5) * grC) * (0.86 + 0.14 * s) *
            (1 + li * (lits[p] - 0.5) * 2);
          img[o4] = bR * te[0] * f; img[o4 + 1] = bG * te[1] * f; img[o4 + 2] = bB * te[2] * f;
        }
        img[o4 + 3] = 255;
      }
    }
    // Pores et éclats : creux ronds, un peu plus sombres.
    for (let p = 0; p < o.pores; p++) {
      const cx = alea() * n, cy = alea() * n, rr = o.pore[0] + alea() * (o.pore[1] - o.pore[0]), pr = alea() * 0.35 + 0.2;
      for (let y = Math.floor(cy - rr); y <= cy + rr; y++) {
        for (let x = Math.floor(cx - rr); x <= cx + rr; x++) {
          const d = Math.hypot(x - cx, y - cy);
          if (d > rr) continue;
          const xx = ((x % n) + n) % n, yy = ((y % n) + n) % n, k = 1 - d / rr, o4 = ((n - 1 - yy) * n + xx) * 4;
          haut[yy * n + xx] -= pr * k;
          for (let c = 0; c < 3; c++) img[o4 + c] *= 1 - 0.25 * k;
        }
      }
    }
    return { couleur: _canvasDe(img, n), normale: _carteNormale(haut, n, o.relief) };
  }

  // Pixels RVBA (n × n) → canvas.
  function _canvasDe(img, n) {
    const cv = document.createElement("canvas");
    cv.width = n; cv.height = n;
    const ctx = cv.getContext("2d"), id = ctx.createImageData(n, n);
    id.data.set(img);
    ctx.putImageData(id, 0, 0);
    return cv;
  }

  // Normal map d'un champ de hauteur n × n (rangée 0 = bas de la texture, v vers le haut) : différences centrées
  // bouclées (motif sans couture), force `s` ; écrite à l'endroit du canvas de couleur (flipY). Partagée par
  // l'appareil (parpaing) et la roche brute.
  function _carteNormale(haut, n, s) {
    const cv = document.createElement("canvas");
    cv.width = n; cv.height = n;
    const ctx = cv.getContext("2d"), id = ctx.createImageData(n, n), dn = id.data;
    for (let y = 0; y < n; y++) {
      const yb = ((y + n - 1) % n) * n, yh = ((y + 1) % n) * n;
      for (let x = 0; x < n; x++) {
        const nx = (haut[y * n + (x + n - 1) % n] - haut[y * n + (x + 1) % n]) * s;
        const ny = (haut[yb + x] - haut[yh + x]) * s, l = Math.sqrt(nx * nx + ny * ny + 1);
        const o4 = ((n - 1 - y) * n + x) * 4;
        dn[o4] = (nx / l * 0.5 + 0.5) * 255; dn[o4 + 1] = (ny / l * 0.5 + 0.5) * 255;
        dn[o4 + 2] = (1 / l * 0.5 + 0.5) * 255; dn[o4 + 3] = 255;
      }
    }
    ctx.putImageData(id, 0, 0);
    return cv;
  }

  // Creux rond de rayon r px dans C = { n, creux, sombre } (fissure, trace d'outil) : le plus profond gardé par pixel,
  // jamais la somme des passages ; motif bouclé.
  function _creuser(C, x, y, r, prof, assomb) {
    const n = C.n;
    for (let yy = Math.floor(y - r); yy <= y + r; yy++) {
      for (let xx = Math.floor(x - r); xx <= x + r; xx++) {
        const d = Math.hypot(xx - x, yy - y);
        if (d > r) continue;
        const p = (((yy % n) + n) % n) * n + (((xx % n) + n) % n), s = 1 - d / r;
        C.creux[p] = Math.max(C.creux[p], prof * s);
        C.sombre[p] = Math.max(C.sombre[p], assomb * s);
      }
    }
  }

  // Fissure dans C (_creuser) : fine, presque droite, partie de (x, y) px vers l'angle a, longue de l px, large de
  // w0 px au départ, qui s'amincit ; une branche parfois. `f` : force du creux et de son ombre (1 = roche brute).
  // Pas de C.q / 2 px (C.q : finesse du dessin, _fin) : autant de pas, donc de tirages, à toute finesse.
  function _fissurer(C, alea, x, y, a, l, w0, f) {
    const pas = 0.5 * C.q;
    for (let s = 0; s < l; s += pas) {
      a += (alea() - 0.5) * 0.18;
      x += Math.cos(a) * pas; y += Math.sin(a) * pas;
      _creuser(C, x, y, w0 * (1 - s / l) + pas, 0.25 * f, 0.22 * f);
      if (alea() < 0.004) {
        _fissurer(C, alea, x, y, a + (alea() < 0.5 ? -1 : 1) * (0.5 + alea() * 0.5), (l - s) * 0.4, w0 * 0.6, f);
      }
    }
  }

  // Sol de carrière (SOL) : calcaire damé en bosses douces à quatre échelles, plages de terre (masque à deux
  // échelles, bord irrégulier : à peine plus sombres, plus lisses, un peu en creux), cailloutis (éclats de calcaire ovales en
  // relief, gardés selon un semis à grande échelle : serrés par plages, absents ailleurs), grain fin.
  // → { couleur, normale } (canvas n × n). 🩸 Hauteur en v vers le haut (comme _appareil) : ligne y écrite à n − 1 − y.
  function _solDame(alea) {
    const S = SOL, n = _px(S), k = n / S.m, haut = new Float32Array(n * n), eclat = new Float32Array(n * n);
    const ton = new Float32Array(n * n);
    const large = _champBoucle(alea, 5, 5, n), moyen = _champBoucle(alea, 11, 11, n);
    const fin = _champBoucle(alea, 28, 28, n), tres = _champBoucle(alea, 72, 72, n);
    const terreA = _champBoucle(alea, 7, 7, n), terreB = _champBoucle(alea, 19, 19, n);
    const semis = _champBoucle(alea, 8, 8, n);
    // Seuil du masque de terre : la part SOL.terrePart la plus haute du champ (mesurée, pas supposée).
    const masque = new Float32Array(n * n);
    for (let p = 0; p < n * n; p++) masque[p] = 0.6 * terreA[p] + 0.4 * terreB[p];
    const seuil = Float32Array.from(masque).sort()[Math.floor(n * n * (1 - S.terrePart))];
    for (let c = 0; c < S.cailloux; c++) {
      const cx = alea() * n, cy = alea() * n, r = (S.caillou[0] + alea() * alea() * (S.caillou[1] - S.caillou[0])) * k;
      const a = alea() * Math.PI, al = 0.55 + alea() * 0.45, t = 0.88 + alea() * 0.2, garde = alea();
      if (garde > semis[Math.floor(cy) * n + Math.floor(cx)] * 1.5 - 0.25) continue;
      const ca = Math.cos(a), sa = Math.sin(a), R = Math.ceil(r) + 1, sail = 0.1 + 0.22 * r / (S.caillou[1] * k);
      for (let yy = Math.floor(cy - R); yy <= cy + R; yy++) {
        for (let xx = Math.floor(cx - R); xx <= cx + R; xx++) {
          const qx = xx - cx, qy = yy - cy, u = (qx * ca + qy * sa) / r, v = (qy * ca - qx * sa) / (r * al);
          const d = u * u + v * v;
          if (d >= 1) continue;
          const p = (((yy % n) + n) % n) * n + (((xx % n) + n) % n), h = sail * (1 - d);
          if (h > eclat[p]) { eclat[p] = h; ton[p] = t; }
        }
      }
    }
    const img = new Uint8ClampedArray(n * n * 4), base = new THREE.Color(S.couleur), terre = new THREE.Color(S.terre);
    const pierre = new THREE.Color(S.eclat);
    let graine = Math.floor(alea() * 2147483647) | 1;
    const grain = function () { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296; };
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = y * n + x, o4 = ((n - 1 - y) * n + x) * 4;
        const e = (masque[p] - seuil) / 0.16 + 0.5, pl = e <= 0 ? 0 : e >= 1 ? 1 : e * e * (3 - 2 * e);
        const mt = S.terreForce * pl, masse = 0.5 * large[p] + 0.3 * moyen[p] + 0.2 * fin[p];
        haut[p] = (0.34 * moyen[p] + 0.2 * fin[p] + 0.1 * tres[p]) * (1 - 0.42 * pl) - 0.035 * pl + eclat[p];
        const f = (1 - S.nuance + S.nuance * masse) * (1 + (grain() - 0.5) * S.grain);
        const ke = Math.min(1, eclat[p] * 9), fe = ke * ton[p];
        let r0 = base.r + (terre.r - base.r) * mt, g0 = base.g + (terre.g - base.g) * mt;
        let b0 = base.b + (terre.b - base.b) * mt;
        r0 = (r0 * (1 - ke) + pierre.r * fe) * f; g0 = (g0 * (1 - ke) + pierre.g * fe) * f;
        b0 = (b0 * (1 - ke) + pierre.b * fe) * f;
        img[o4] = r0 * 255; img[o4 + 1] = g0 * 255; img[o4 + 2] = b0 * 255; img[o4 + 3] = 255;
      }
    }
    return { couleur: _canvasDe(img, n), normale: _carteNormale(haut, n, S.relief * _fin()) };
  }

  // Ciel de carrière (CIEL) : le banc de calcaire laissé au toit, presque plan. Bosses douces à deux échelles,
  // fissures longues en tous sens, quelques passes de pic (rangées de coups courts, droits, parallèles et
  // régulièrement espacés, obliques à leur rangée ; CIEL.trace), taches larges (humidité, fumée de lampe). Aucun
  // contour fermé (contrat de CIEL).
  // → { couleur, normale (canvas n × n), traces: { passes, coups, orientations } (relevé du checkup) }.
  // 🩸 Hauteur en v vers le haut (comme _appareil) : ligne y écrite à n − 1 − y.
  function _cielCarriere(alea) {
    const T = CIEL, n = _px(T), k = n / T.m, q = _fin(), haut = new Float32Array(n * n), sombre = new Float32Array(n * n);
    const creux = new Float32Array(n * n);
    const moyen = _champBoucle(alea, 11, 11, n), fin = _champBoucle(alea, 34, 34, n);
    const tache = _champBoucle(alea, 3, 3, n), tache2 = _champBoucle(alea, 9, 9, n);
    for (let p = 0; p < n * n; p++) haut[p] = 0.22 * moyen[p] + 0.14 * fin[p];
    const C = { n: n, q: q, creux: creux, sombre: sombre };
    for (let f = 0; f < T.fissures; f++) {
      _fissurer(C, alea, alea() * n, alea() * n, alea() * 2 * Math.PI, (0.5 + alea() * 1.3) * k,
        (0.3 + alea() * 0.4) * q, 0.5);
    }
    const R = T.trace, tire = function (b) { return b[0] + alea() * (b[1] - b[0]); };
    const traces = { passes: T.passes, coups: 0, orientations: [] };
    for (let g = 0; g < T.passes; g++) {
      // Une passe : même orientation, même pas et (à peu près) même longueur pour tous ses coups ; la rangée court
      // en travers des coups, à 60–80° d'eux (coups obliques à leur rangée).
      const dominante = Math.floor(alea() * R.angles.length), a = R.angles[dominante] + (alea() - 0.5) * 0.12;
      if (traces.orientations.indexOf(dominante) < 0) traces.orientations.push(dominante);
      const rg = a + (alea() < 0.5 ? -1 : 1) * (1.05 + alea() * 0.35), nb = Math.round(tire(R.coups));
      const pas = tire(R.pas) * k, l0 = tire(R.long) * k, ca = Math.cos(a), sa = Math.sin(a);
      let ox = alea() * n, oy = alea() * n;
      traces.coups += nb;
      for (let i = 0; i < nb; i++) {
        const l = l0 * (1 + (alea() - 0.5) * 2 * R.ecart), f = 0.75 + alea() * 0.25;
        // Coup droit, plein sur toute sa longueur, effilé aux deux bouts seulement.
        for (let s = 0; s < l; s += 0.5 * q) {
          const t = Math.min(1, 5 * Math.min(s, l - s) / l);
          _creuser(C, ox + ca * s, oy + sa * s, R.rayon * k * (0.6 + 0.4 * t), R.creux * f * t, R.sombre * f * t);
        }
        ox += Math.cos(rg) * pas; oy += Math.sin(rg) * pas;
      }
    }
    const img = new Uint8ClampedArray(n * n * 4), base = new THREE.Color(T.couleur);
    let graine = Math.floor(alea() * 2147483647) | 1;
    const grain = function () { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296; };
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = y * n + x, o4 = ((n - 1 - y) * n + x) * 4;
        haut[p] -= creux[p];
        const f = (0.81 + 0.2 * tache[p]) * (0.94 + 0.12 * tache2[p]) * (1 - sombre[p]) *
          (1 + (grain() - 0.5) * T.grain);
        img[o4] = base.r * 255 * f; img[o4 + 1] = base.g * 255 * f;
        img[o4 + 2] = base.b * 255 * f * (1.02 - 0.04 * tache2[p]);
        img[o4 + 3] = 255;
      }
    }
    return { couleur: _canvasDe(img, n), normale: _carteNormale(haut, n, T.relief * q), traces: traces };
  }

  // Roche brute (piliers et fronts : la masse calcaire laissée en place, jamais appareillée) : relief en bosses à
  // trois échelles (champs bouclés), nuances de calcaire en taches larges, strates horizontales discrètes et
  // ondulées, fissures en creux (marches aléatoires bouclées) et traces d'outil en passes de coups parallèles
  // (ROCHE.pic : rangées de coups de pic courts, serrés, obliques ; ROCHE.lance : longues stries presque
  // verticales). Aucun joint, aucun bloc. Motif de ROCHE.m mètres (décalé par structure) : sans joints la répétition
  // se voit plus, d'où un motif plus grand que celui du parpaing et deux échelles de taches.
  // → { couleur, normale (canvas n × n), traces: { pic: { passes, coups, orientations }, lance: { passes, coups,
  // penteMax } } (relevé du checkup) }. 🩸 Hauteur en v vers le haut (comme _appareil) : ligne y écrite à n − 1 − y.
  function _rocheBrute(alea) {
    const R = ROCHE, n = _px(R), k = n / R.m, q = _fin(), haut = new Float32Array(n * n), sombre = new Float32Array(n * n);
    const creux = new Float32Array(n * n);
    const gros = _champBoucle(alea, 5, 5, n), moyen = _champBoucle(alea, 14, 14, n);
    const fin = _champBoucle(alea, 40, 40, n);
    const tache = _champBoucle(alea, 4, 4, n), tache2 = _champBoucle(alea, 11, 11, n);
    const onde = _champBoucle(alea, 3, 9, n), voile = _champBoucle(alea, 7, 3, n);
    // Bosses : trois échelles ; la grosse en valeur absolue recentrée (crêtes et cuvettes de la masse taillée).
    for (let p = 0; p < n * n; p++) {
      const g = 1 - Math.abs(gros[p] * 2 - 1);
      haut[p] = 0.5 * g + 0.32 * moyen[p] + 0.18 * fin[p];
    }
    // Strates : lits horizontaux tous les R.strate m, ondulés, visibles par endroits seulement (voile).
    const ns = Math.max(1, Math.round(R.m / R.strate)), lit = R.lit * k;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = y * n + x, f = (((y + (onde[p] - 0.5) * R.onde * k) * ns / n) % 1 + 1) % 1;
        const d = Math.min(f, 1 - f) * n / ns, v = Math.max(0, voile[p] * 2 - 0.7);
        if (d >= lit * 2) continue;
        const s = (1 - d / (lit * 2)) * v;
        creux[p] = Math.max(creux[p], 0.05 * s);
        sombre[p] += 0.05 * s;
      }
    }
    // Fissures : surtout verticales.
    const C = { n: n, q: q, creux: creux, sombre: sombre };
    for (let f = 0; f < R.fissures; f++) {
      _fissurer(C, alea, alea() * n, alea() * n, Math.PI / 2 + (alea() - 0.5) * 0.9, (0.3 + alea() * 0.9) * k,
        (0.3 + alea() * 0.4) * q, R.fissure);
    }
    // Traces d'outil. Un coup : droit, de (x, y) vers l'angle a, long de l px, effilé aux deux bouts.
    const tire = function (b) { return b[0] + alea() * (b[1] - b[0]); };
    const coup = function (O, x, y, a, l, f) {
      const ca = Math.cos(a), sa = Math.sin(a), r = Math.max(0.8 * q, O.rayon * k);
      for (let s = 0; s < l; s += 0.5 * q) {
        const t = Math.min(1, 4 * Math.min(s, l - s) / l);
        _creuser(C, x + ca * s, y + sa * s, r * (0.6 + 0.4 * t), O.creux * f * t, O.sombre * f * t);
      }
    };
    const traces = { fissures: R.fissures, pic: { passes: R.pic.passes, coups: 0, orientations: [] },
      lance: { passes: R.lance.passes, coups: 0, penteMax: 0 } };
    // Passes de pic : rangées superposées de coups obliques, même orientation, même pas et même longueur (à
    // `ecart` près) pour toute la passe ; la rangée court presque à l'horizontale.
    for (let g = 0; g < R.pic.passes; g++) {
      const O = R.pic, dominante = alea() < 0.7 ? 0 : O.angles.length - 1, a = O.angles[dominante] + (alea() - 0.5) * 0.1;
      if (traces.pic.orientations.indexOf(dominante) < 0) traces.pic.orientations.push(dominante);
      const rg = (alea() - 0.5) * 0.3, nb = Math.round(tire(O.coups)), pas = tire(O.pas) * k, l0 = tire(O.long) * k;
      const rangs = Math.round(tire(O.rangs)), haut0 = l0 * Math.abs(Math.sin(a));
      let rx = alea() * n, ry = alea() * n;
      for (let j = 0; j < rangs; j++) {
        for (let i = 0; i < nb; i++) {
          coup(O, rx + Math.cos(rg) * pas * i, ry + Math.sin(rg) * pas * i, a, l0 * (1 + (alea() - 0.5) * 2 * O.ecart),
            0.7 + alea() * 0.3);
        }
        traces.pic.coups += nb;
        rx += (alea() - 0.5) * pas + haut0 * Math.cos(a) / Math.abs(Math.sin(a));
        ry += haut0 * (0.95 + alea() * 0.2);
      }
    }
    // Passes de lance : quelques longues stries droites, parallèles, presque verticales, côte à côte.
    for (let g = 0; g < R.lance.passes; g++) {
      const O = R.lance, pente = (alea() - 0.5) * 2 * O.pente, a = Math.PI / 2 + pente, nb = Math.round(tire(O.coups));
      const pas = tire(O.pas) * k, l0 = tire(O.long) * k, ox = alea() * n, oy = alea() * n;
      traces.lance.penteMax = Math.max(traces.lance.penteMax, Math.abs(pente));
      traces.lance.coups += nb;
      for (let i = 0; i < nb; i++) {
        coup(O, ox + pas * i * (0.9 + alea() * 0.2), oy + (alea() - 0.5) * O.ecart * l0,
          a, l0 * (1 + (alea() - 0.5) * 2 * O.ecart), 0.7 + alea() * 0.3);
      }
    }
    for (let p = 0; p < n * n; p++) haut[p] -= creux[p];
    const img = new Uint8ClampedArray(n * n * 4), base = new THREE.Color(R.couleur);
    let graine = Math.floor(alea() * 2147483647) | 1;
    const grain = function () { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296; };
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = y * n + x, o4 = ((n - 1 - y) * n + x) * 4;
        const t = (0.86 + 0.2 * tache[p]) * (0.94 + 0.12 * tache2[p]), chaud = tache2[p];
        const f = t * (0.9 + 0.2 * haut[p]) * (1 - sombre[p]) * (1 + (grain() - 0.5) * R.grain);
        img[o4] = base.r * 255 * f * (0.99 + 0.03 * chaud);
        img[o4 + 1] = base.g * 255 * f;
        img[o4 + 2] = base.b * 255 * f * (1.01 - 0.05 * chaud);
        img[o4 + 3] = 255;
      }
    }
    for (let p = 0; p < n * n; p++) haut[p] += (grain() - 0.5) * 0.02;
    return { couleur: _canvasDe(img, n), normale: _carteNormale(haut, n, R.relief * q), traces: traces };
  }

  // Pierraille (REMBLAIS, EBOULIS) : sol de terre et de sable (bruit à trois échelles, grains clairs), cailloux et
  // blocs anguleux. Un bloc = intersection de demi-plans (o.facettes) autour d'un centre, allongé selon un axe tiré :
  // toujours convexe, arêtes droites. Hauteur en facettes (pente propre à chaque face, plateau au sommet) : les
  // arêtes accrochent la lampe par la normal map. Saillie selon la taille de la classe : un bloc dépasse plus qu'un
  // gravier, le pied de chacun reste sous la terre (à moitié enfoui) ; liseré de terre plus sombre autour. On garde
  // la plus haute surface par pixel : les blocs se recouvrent comme un tas. `o.fissures` : fissures par gros bloc.
  // → { couleur, normale } (canvas n × n). 🩸 Hauteur en v vers le haut (comme _appareil) : ligne y écrite à n − 1 − y.
  // ⚠️ Coût proportionnel à la surface des blocs × facettes : borné par `tailles` (~10 ms au PC par texture).
  function _pierraille(o, alea) {
    const n = _px(o), k = n / o.m, q = _fin(), img = new Uint8ClampedArray(n * n * 4);
    const S = { n: n, haut: new Float32Array(n * n), bloc: new Int32Array(n * n).fill(-1),
      ombre: new Float32Array(n * n), eclat: new Float32Array(n * n) };
    const haut = S.haut, bloc = S.bloc, ombre = S.ombre, eclat = S.eclat;
    const t1 = _champBoucle(alea, 6, 6, n), t2 = _champBoucle(alea, 22, 22, n), t3 = _champBoucle(alea, 64, 64, n);
    const terre = new THREE.Color(o.terre), pierre = new THREE.Color(o.pierre);
    let graine = Math.floor(alea() * 2147483647) | 1;
    const grain = function () { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296; };
    for (let p = 0; p < n * n; p++) haut[p] = 0.1 * t1[p] + 0.06 * t2[p] + 0.05 * t3[p];
    const teintes = [], hmax = o.tailles[o.tailles.length - 1][1], nfMax = o.facettes[1];
    // Un bloc : facettes en tableaux typés réutilisés (le tracé, _poserBloc, est appelé des centaines de fois).
    const B = { nf: 0, nx: new Float64Array(nfMax), ny: new Float64Array(nfMax), d: new Float64Array(nfMax),
      pente: new Float64Array(nfMax), ton: new Float64Array(nfMax), fis: new Float64Array(5 * o.fissures), nfis: 0,
      cx: 0, cy: 0, r: 0, sail: 0, gx: 0, gy: 0, id: 0 };
    // Des plus gros aux plus petits : un gravier tiré sur un bloc ne le recouvre que s'il le dépasse.
    for (let c = o.tailles.length - 1; c >= 0; c--) {
      const T = o.tailles[c], nb = Math.round(T[2] * (0.75 + alea() * 0.5));
      for (let b = 0; b < nb; b++, B.id++) {
        const r = (T[0] + alea() * (T[1] - T[0])) * k;
        B.r = r; B.cx = alea() * n; B.cy = alea() * n;
        B.nf = o.facettes[0] + Math.floor(alea() * (nfMax - o.facettes[0] + 1));
        const axe = alea() * Math.PI, al = 1 + alea() * o.allonge, a0 = alea() * 2 * Math.PI;
        for (let f = 0; f < B.nf; f++) {
          const a = a0 + (f + (alea() - 0.5) * 0.7) * 2 * Math.PI / B.nf;
          B.nx[f] = Math.cos(a); B.ny[f] = Math.sin(a);
          B.d[f] = r * (0.75 + alea() * 0.35) * (1 + (al - 1) * Math.abs(Math.cos(a - axe)));
          B.pente[f] = (0.6 + alea() * 1.1) / Math.max(1.5 * q, r * 0.45);
          B.ton[f] = 0.8 + alea() * 0.3;
        }
        // Saillie : part de la classe, plus la taille dans la classe ; plateau un peu incliné.
        B.sail = T[3] * (0.25 + 0.75 * r / (hmax * k)) * (0.8 + alea() * 0.4);
        B.gx = (alea() - 0.5) * 0.3 / r; B.gy = (alea() - 0.5) * 0.3 / r;
        const t = 0.86 + alea() * 0.18, chaud = alea(), gris = alea() < 0.3;
        teintes.push(gris ? [t * 0.96, t * 0.97, t] : [t * (1 + 0.04 * chaud), t, t * (0.95 - 0.06 * chaud)]);
        // Fissures des plus gros : droites, à un écart tiré du centre, sur une longueur tirée (cassure partielle).
        B.nfis = c === o.tailles.length - 1 ? o.fissures : 0;
        for (let f = 0; f < B.nfis; f++) {
          const a = alea() * Math.PI;
          B.fis[5 * f] = Math.cos(a); B.fis[5 * f + 1] = Math.sin(a);
          B.fis[5 * f + 2] = (alea() - 0.5) * r * 0.9; B.fis[5 * f + 3] = (0.6 + alea() * 0.6) * q;
          B.fis[5 * f + 4] = r * (0.3 + alea() * 0.7);
        }
        _poserBloc(B, S);
      }
    }
    // Grains de sable clairs dans la terre.
    const sable = new Uint8Array(n * n);
    for (let s = 0; s < o.sable * q * q; s++) sable[Math.floor(grain() * n * n)] = 1;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = y * n + x, o4 = ((n - 1 - y) * n + x) * 4, b = bloc[p];
        let r0, g0, b0;
        if (b >= 0) {
          const te = teintes[b], f = eclat[p] * (1 + (grain() - 0.5) * 0.08) * (0.94 + 0.12 * t3[p]);
          r0 = pierre.r * te[0] * f; g0 = pierre.g * te[1] * f; b0 = pierre.b * te[2] * f;
        } else {
          let f = (0.8 + 0.3 * t1[p]) * (0.9 + 0.2 * t2[p]) * (1 + (grain() - 0.5) * 0.16) * (1 - 0.3 * ombre[p]);
          if (sable[p]) f *= 1.35;
          r0 = terre.r * f; g0 = terre.g * f; b0 = terre.b * f;
          haut[p] += 0.04 * ombre[p] + (sable[p] ? 0.03 : 0);
        }
        img[o4] = r0 * 255; img[o4 + 1] = g0 * 255; img[o4 + 2] = b0 * 255; img[o4 + 3] = 255;
      }
    }
    return { couleur: _canvasDe(img, n), normale: _carteNormale(haut, n, o.relief * q) };
  }

  // Trace un bloc B (_pierraille) dans S : hauteur en facettes, plus haute surface gardée par pixel (bloc, éclat de
  // la facette), liseré de terre sombre (ombre) jusqu'à `lis` px autour. Motif bouclé (indices modulo n).
  function _poserBloc(B, S) {
    const n = S.n, haut = S.haut, nf = B.nf, nx = B.nx, ny = B.ny, d = B.d, pente = B.pente, fis = B.fis;
    let dmax = 0;
    for (let f = 0; f < nf; f++) dmax = Math.max(dmax, d[f]);
    const lis = Math.max(_fin(), B.r * 0.18), R = Math.ceil(dmax + lis) + 1, cx = B.cx, cy = B.cy;
    for (let yy = Math.floor(cy - R); yy <= cy + R; yy++) {
      const qy = yy - cy, ligne = (((yy % n) + n) % n) * n;
      for (let xx = Math.floor(cx - R); xx <= cx + R; xx++) {
        const qx = xx - cx;
        let dm = Infinity, fm = 0, h = Infinity;
        for (let f = 0; f < nf && dm > -lis; f++) {
          const e = d[f] - (qx * nx[f] + qy * ny[f]);
          if (e < dm) dm = e;
          const hf = e * pente[f];
          if (hf < h) { h = hf; fm = f; }
        }
        if (dm <= -lis) continue;
        const p = ligne + (((xx % n) + n) % n);
        if (dm < 0) {
          const o = 1 + dm / lis;
          if (o > S.ombre[p]) S.ombre[p] = o;
          continue;
        }
        const hc = h < 1 ? h : 1;
        let v = 0.2 + B.sail * (hc + qx * B.gx + qy * B.gy), fond = B.ton[fm] * (0.9 + 0.1 * hc);
        for (let f = 0; f < B.nfis; f++) {
          const w = fis[5 * f + 3], df = Math.abs(qx * fis[5 * f] + qy * fis[5 * f + 1] - fis[5 * f + 2]);
          if (df < w && Math.abs(qy * fis[5 * f] - qx * fis[5 * f + 1]) < fis[5 * f + 4]) { v -= 0.2 * (1 - df / w); fond *= 0.55 + 0.45 * df / w; }
        }
        if (v <= haut[p]) continue;
        haut[p] = v;
        S.bloc[p] = B.id;
        S.eclat[p] = fond;
      }
    }
  }

  // Assises d'une pierre de taille de carrière (PIERRE) : hauteurs tirées dont la somme fait le motif, blocs de
  // longueur tirée partant d'un décalage tiré (joints jamais alignés d'une assise à l'autre), joints irréguliers.
  function _assisesPierre(alea) {
    const P = PIERRE, q = _fin(), k = _px(P) / P.m, A = [], tire = function (b) { return b[0] + alea() * (b[1] - b[0]); };
    for (let y = 0; y < P.m - 1e-6;) {
      let h = tire(P.assise);
      const reste = P.m - y;
      if (reste - h < P.assise[0]) h = reste > P.assise[1] ? reste / 2 : reste;
      const blocs = [], dec = alea() * P.m;
      for (let x = 0; ;) {
        const t = 0.86 + alea() * 0.16, chaud = alea(), gris = alea() < 0.2;
        blocs.push({ x: ((dec + x) % P.m) * k, pente: (alea() - 0.5) * 2 * P.pente, demi: tire(P.joint) * k / 2,
          teinte: gris ? [t * 0.95, t * 0.97, t * 1.0] : [t * (1 + 0.03 * chaud), t, t * (0.97 - 0.05 * chaud)] });
        x += tire(P.bloc);
        if (P.m - x < P.bloc[0] * 0.8) break;
      }
      A.push({ bas: y * k, demiLit: tire(P.joint) * k / 2,
        onde: [(0.4 + alea() * 0.6) * P.onde * k, 1 + Math.floor(alea() * 3), alea() * 2 * Math.PI], blocs: blocs });
      y += h;
    }
    return { assises: A, couleur: P.couleur, mortier: P.mortier, biseau: P.biseau * k, relief: P.relief * q,
      bosse: 0.12, grainRelief: 0.06, taches: 0.16, grain: 0.08, lits: 0.05, pores: 120, pore: [0.6 * q, 1.8 * q],
      px: _px(P) };
  }

  // Assises de parpaings (PARPAING) : blocs réguliers posés à joints croisés (demi-bloc de décalage).
  function _assisesParpaing(alea) {
    const P = PARPAING, q = _fin(), k = _px(P) / P.m, A = [], nl = Math.round(P.m / P.l);
    for (let i = 0; i < Math.round(P.m / P.h); i++) {
      const blocs = [];
      for (let j = 0; j < nl; j++) {
        const t = 0.92 + alea() * 0.13;
        blocs.push({ x: (j * P.l + (i % 2) * P.l / 2) * k, pente: 0, demi: P.joint * k / 2, teinte: [t, t, t * 1.01] });
      }
      A.push({ bas: i * P.h * k, demiLit: P.joint * k / 2, onde: null, blocs: blocs });
    }
    return { assises: A, couleur: P.couleur, mortier: P.mortier, biseau: P.biseau * k, relief: P.relief * q,
      bosse: 0.08, grainRelief: 0.14, taches: 0.1, grain: 0.2, lits: 0, pores: 550, pore: [0.6 * q, 1.8 * q],
      px: _px(P) };
  }

  // Matériaux roche et parpaing, faits à la première structure texturée (aucun coût si l'interrupteur est coupé) :
  // couleur + normal map, couleurs des sommets (2e masse de la roche, ombre de contact : OMBRE_CONTACT). Normal map plutôt que bump map : une seule lecture par pixel, et la pente est calculée une
  // fois ici (une bump map relit la hauteur trois fois par pixel et scintille au loin avec les mipmaps). Parpaing
  // reculé en profondeur comme les murs (contrat de _estMur). Textures libérées à la fermeture (_demonter) ; les
  // canvas dessinés restent pour la page (_appareils, 1 Mo) : seule la première ouverture paie le dessin.
  function _matsTextures() {
    const e = _e;
    if (e.mats.roche) return;
    const t0 = performance.now();
    const fab = function (nom, dessin, O, recule) {
      const o = { vertexColors: true };
      if (recule) Object.assign(o, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      return _habiller(_detailler(new THREE.MeshLambertMaterial(o), O.m), nom, dessin, O.graine);
    };
    e.mats.roche = fab("roche", _rocheBrute, ROCHE, false);
    e.mats.parpaing = fab("parpaing", function (alea) { return _appareil(_assisesParpaing(alea), alea); },
      PARPAING, true);
    e.msTextures = performance.now() - t0;
  }

  // Matériau des murs tracés en ligne (🧱, MUR_PIERRE), fait au premier d'entre eux : la carte et le relief de la
  // pierre de taille des parois (e.texPierre) — ni dessin, ni texture de plus. Reculé en profondeur comme les murs
  // (contrat de _estMur), faces avant seules comme la roche et le parpaing : le même programme qu'eux.
  // ⚠️ contrat : il suit la carte des parois (_suivreMurPierre), redessinée quand la finesse change (Textures HD).
  function _matMurPierre() {
    const e = _e;
    _paroiTexturee();
    if (!e.mats.murPierre) {
      e.mats.murPierre = _detailler(new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true,
        polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), PIERRE.m);
      _suivreMurPierre();
    }
    return e.mats.murPierre;
  }

  function _suivreMurPierre() {
    const e = _e, m = e.mats.murPierre, t = e.texPierre;
    if (!m || !t || m.map === t.couleur) return;
    m.map = t.couleur;
    m.normalMap = t.normale;
    m.needsUpdate = true;
  }

  // Matériau d'une zone texturée (🧱) : `remblais` (REMBLAIS) ou `eboulis` (effondrement, EBOULIS), un seul par type
  // pour toutes les tuiles et les trois rendus, fait à la première zone de ce type (aucun coût sans elle ni 🧱
  // coupé). Couleur + normal map comme la roche, jamais teinté par la légende ; libéré avec la vue (_demonter).
  function _matZone(cle) {
    const e = _e;
    if (e.mats[cle]) return e.mats[cle];
    const t0 = performance.now(), P = cle === "remblais" ? REMBLAIS : EBOULIS;
    e.mats[cle] = _habiller(_detailler(new THREE.MeshLambertMaterial({}), P.m), cle,
      function (alea) { return _pierraille(P, alea); }, P.graine);
    e.msZones = (e.msZones || 0) + performance.now() - t0;
    return e.mats[cle];
  }

  // Matériau des claveaux d'un arc (🧱), fait au premier arc texturé : planche de pierres dressées (CLAVEAU),
  // couleur + normal map, teinte et nuance par sommet ; suit les Textures HD comme la roche (_habiller, _detailler).
  function _matClaveau() {
    const e = _e;
    if (e.mats.claveau) return e.mats.claveau;
    const t0 = performance.now();
    e.mats.claveau = _habiller(_detailler(new THREE.MeshLambertMaterial({ vertexColors: true }), CLAVEAU.m),
      "claveau", _pierresDressees, CLAVEAU.graine);
    e.msClaveau = performance.now() - t0;
    return e.mats.claveau;
  }

  // Matériau du tympan des arcs (🧱), fait au premier arc texturé : moellons de blocage (BLOCAGE), couleur + normal
  // map, teinte par sommet ; suit les Textures HD comme la roche (_habiller, _detailler).
  function _matBlocage() {
    const e = _e;
    if (e.mats.blocage) return e.mats.blocage;
    const t0 = performance.now();
    e.mats.blocage = _habiller(_detailler(new THREE.MeshLambertMaterial({ vertexColors: true }), BLOCAGE.m),
      "blocage", _moellonsBruts, BLOCAGE.graine);
    e.msBlocage = performance.now() - t0;
    return e.mats.blocage;
  }

  // Maçonnerie de moellons (BLOCAGE) : un germe par moellon, rangé en assises approximatives puis décalé ; chaque
  // pixel appartient au germe le plus proche, la distance étant rapportée à la taille du moellon et arrondie aux
  // angles (norme 4 : des pavés aux coins ronds, de tailles inégales, lits qui ondulent, mortier plus large là où
  // trois moellons se touchent) ; l'écart au second plus proche donne le joint (large, en creux, mortier grenu) et
  // le bombé de la face. Contours tordus par deux champs de bruit ; face gauchie (pente propre à chaque moellon),
  // bosselée, teinte tirée par moellon. Motif sans couture (distances bouclées).
  // → { couleur, normale } (canvas n × n). 🩸 Hauteur en v vers le haut (comme _appareil) : ligne y écrite à n − 1 − y.
  // ⚠️ Coût : neuf germes lus par pixel, jamais tous — ceux de son assise et des deux voisines, à sa colonne et de
  // part et d'autre (tables par ligne et par colonne).
  function _moellonsBruts(alea) {
    const B = BLOCAGE, n = _px(B), k = n / B.m, q = _fin(), tire = function (b) { return b[0] + alea() * (b[1] - b[0]); };
    const haut = new Float32Array(n * n), img = new Uint8ClampedArray(n * n * 4);
    const base = new THREE.Color(B.couleur), mo = new THREE.Color(B.mortier);
    const tache = _champBoucle(alea, 6, 6, n), face = _champBoucle(alea, 26, 26, n), fin = _champBoucle(alea, 60, 60, n);
    const tx = _champBoucle(alea, 12, 12, n), ty = _champBoucle(alea, 12, 12, n);
    // Longueurs tirées dont la somme fait le motif (la dernière prend le reste, coupée en deux si elle est trop grande).
    const decoupe = function (b) {
      const out = [];
      for (let x = 0; x < B.m - 1e-6;) {
        let l = tire(b);
        if (B.m - x - l < b[0]) l = B.m - x;
        if (l > b[1] * 1.2) l /= 2;
        out.push([x, l]);
        x += l;
      }
      return out;
    };
    // Assises : leurs moellons dans l'ordre, et pour chaque colonne de pixels le rang de celui qui la couvre.
    const A = [], rang = new Int16Array(n);
    decoupe(B.assise).forEach(function (a) {
      const dec = alea() * B.m, G = [], col = new Int16Array(n);
      for (let y = Math.round(a[0] * k); y < Math.round((a[0] + a[1]) * k) && y < n; y++) rang[y] = A.length;
      A.push({ G: G, col: col });
      decoupe(B.bloc).forEach(function (b) {
        const t = 0.86 + alea() * 0.18, chaud = alea(), gris = alea() < 0.25;
        const c1 = Math.round((dec + b[0] + b[1]) * k);
        for (let c = Math.round((dec + b[0]) * k); c < c1; c++) col[c % n] = G.length;
        const x = (((dec + b[0] + b[1] * (0.5 + (alea() - 0.5) * B.ecart)) % B.m) + B.m) % B.m * k;
        const y = (((a[0] + a[1] * (0.5 + (alea() - 0.5) * B.ecart)) % B.m) + B.m) % B.m * k;
        G.push({ x: x, y: y, hx: b[1] * k / 2, hy: a[1] * k / 2, demi: tire(B.joint) * k,
          gx: (alea() - 0.5) * 0.5 / (b[1] * k),
          gy: (alea() - 0.5) * 0.5 / (a[1] * k), bombe: 0.45 + alea() * 0.3,
          teinte: gris ? [t * 0.95, t * 0.97, t] : [t * (1 + 0.04 * chaud), t, t * (0.96 - 0.06 * chaud)] });
      });
    });
    const na = A.length;
    let graine = Math.floor(alea() * 2147483647) | 1;
    const grain = function () { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296; };
    const biseau = B.biseau * k, tors = 2 * B.tors * k, demiN = n / 2;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = y * n + x, o4 = ((n - 1 - y) * n + x) * 4;
        const px = x + (tx[p] - 0.5) * tors, py = y + (ty[p] - 0.5) * tors;
        const cx = ((Math.floor(px) % n) + n) % n, ra = rang[((Math.floor(py) % n) + n) % n];
        let d1 = Infinity, d2 = Infinity, g1 = null, g2 = null, x1 = 0, y1 = 0, x2 = 0, y2 = 0;
        for (let j = ra - 1; j <= ra + 1; j++) {
          const a = A[(j + na) % na], ng = a.G.length, c = a.col[cx];
          for (let i = c - 1; i <= c + 1; i++) {
            const g = a.G[(i + ng) % ng];
            let dx = g.x - px, dy = g.y - py;
            if (dx > demiN) dx -= n; else if (dx < -demiN) dx += n;
            if (dy > demiN) dy -= n; else if (dy < -demiN) dy += n;
            const u = dx * dx / (g.hx * g.hx), v = dy * dy / (g.hy * g.hy), d = u * u + v * v;
            if (d < d1) { d2 = d1; g2 = g1; x2 = x1; y2 = y1; d1 = d; g1 = g; x1 = dx; y1 = dy; } else if (d < d2) {
              d2 = d; g2 = g; x2 = dx; y2 = dy;
            }
          }
        }
        // Distance (px) à la frontière entre les deux moellons les plus proches, moins le demi-joint : l'écart des
        // deux distances réduites, rendu en pixels par la demi-taille de chaque moellon dans la direction du pixel.
        const h1 = Math.abs(x1) * g1.hy > Math.abs(y1) * g1.hx ? g1.hx : g1.hy;
        const h2 = !g2 ? h1 : Math.abs(x2) * g2.hy > Math.abs(y2) * g2.hx ? g2.hx : g2.hy;
        const bord = (Math.sqrt(Math.sqrt(d2)) - Math.sqrt(Math.sqrt(d1))) / (1 / h1 + 1 / h2) -
          g1.demi * (0.7 + 0.6 * fin[p]);
        if (bord < 0) {
          const f = 0.88 + grain() * 0.2, c = Math.min(1, -bord / (g1.demi || 1));
          haut[p] = 0.16 - 0.1 * c + grain() * 0.06;
          img[o4] = mo.r * 255 * f; img[o4 + 1] = mo.g * 255 * f; img[o4 + 2] = mo.b * 255 * f;
        } else {
          const t = bord < biseau ? bord / biseau : 1, s = t * (2 - t), te = g1.teinte;
          haut[p] = 0.22 + g1.bombe * s - (x1 * g1.gx + y1 * g1.gy) * s + (face[p] - 0.5) * 0.2 +
            (fin[p] - 0.5) * 0.1 + (grain() - 0.5) * 0.05;
          const f = (0.92 + 0.2 * tache[p]) * (0.93 + 0.14 * face[p]) * (1 + (grain() - 0.5) * 0.09) * (0.84 + 0.16 * s);
          img[o4] = base.r * 255 * te[0] * f; img[o4 + 1] = base.g * 255 * te[1] * f; img[o4 + 2] = base.b * 255 * te[2] * f;
        }
        img[o4 + 3] = 255;
      }
    }
    return { couleur: _canvasDe(img, n), normale: _carteNormale(haut, n, B.relief * q) };
  }

  // Planche de pierres dressées (CLAVEAU) : cases × cases pierres entières côte à côte. Chaque pierre : face
  // dressée presque plane (bosses très douces, grain fin), teinte propre, arêtes émoussées (la hauteur et la couleur
  // tombent vers le bord de la case : la lampe accroche le chanfrein), layage discret (CLAVEAU.layage : un profil
  // de coups tiré par pierre, en travers de leur direction — pas, profondeur et largeur inégaux, coups manquants —,
  // lu avec une légère ondulation et effacé par plages à deux échelles), quelques pores.
  // → { couleur, normale } (canvas n × n). 🩸 Hauteur en v vers le haut (comme _appareil) : ligne y écrite à n − 1 − y.
  function _pierresDressees(alea) {
    const V = CLAVEAU, n = _px(V), q = _fin(), nc = V.cases, c = n / nc, k = c / V.pierre;
    const haut = new Float32Array(n * n), img = new Uint8ClampedArray(n * n * 4), base = new THREE.Color(V.couleur);
    const tache = _champBoucle(alea, 9, 9, n), bosse = _champBoucle(alea, 20, 20, n), voile = _champBoucle(alea, 7, 7, n);
    const pierres = [];
    const Y = V.layage, lp = Math.ceil(c * 1.5) + 4;
    for (let i = 0; i < nc * nc; i++) {
      const t = 0.9 + alea() * 0.1, chaud = alea(), a = Y.angle + (alea() - 0.5) * 2 * Y.ecart;
      const pas = (Y.pas[0] + alea() * (Y.pas[1] - Y.pas[0])) * k, coups = new Float32Array(lp);
      for (let x = alea() * pas; x < lp; x += pas * (0.55 + alea() * 1.1)) {
        const f = alea() < Y.manque ? 0 : 0.3 + alea() * 0.7, w = Math.max(q, pas * (0.25 + alea() * 0.25));
        for (let j = Math.max(0, Math.floor(x - w)); j <= Math.min(lp - 1, Math.ceil(x + w)); j++) {
          coups[j] = Math.max(coups[j], f * Math.max(0, 1 - Math.abs(j - x) / w));
        }
      }
      pierres.push({ teinte: alea() < 0.2 ? [t * 0.96, t * 0.98, t] : [t * (1 + 0.02 * chaud), t, t * (0.98 - 0.04 * chaud)],
        ca: Math.cos(a), sa: Math.sin(a), coups: coups, onde: (0.4 + alea() * 0.8) * pas });
    }
    let graine = Math.floor(alea() * 2147483647) | 1;
    const grain = function () { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296; };
    const biseau = V.biseau * k;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = y * n + x, o4 = ((n - 1 - y) * n + x) * 4, lx = x % c, ly = y % c;
        const S = pierres[Math.floor(y / c) * nc + Math.floor(x / c)];
        const bord = Math.min(lx, c - 1 - lx, ly, c - 1 - ly) + 0.5, t = bord < biseau ? bord / biseau : 1;
        // Zones lisses : le layage s'efface là où l'un des deux voiles (large, moyen) tombe.
        const s = t * t * (3 - 2 * t), vu = Math.max(0, Math.min(1, voile[p] * 3 - 0.9)) *
          Math.max(0, Math.min(1, tache[p] * 2.6 - 0.55)) * s;
        const tt = Math.max(0, Math.min(lp - 2, lx * S.ca + ly * S.sa + (bosse[p] - 0.5) * S.onde)), i0 = Math.floor(tt);
        const coup = (S.coups[i0] + (S.coups[i0 + 1] - S.coups[i0]) * (tt - i0)) * vu;
        haut[p] = 0.35 + 0.65 * s + (bosse[p] - 0.5) * 0.1 - coup * Y.creux + (grain() - 0.5) * 0.05;
        const f = (0.93 + 0.14 * tache[p]) * (1 + (grain() - 0.5) * 0.07) * (0.8 + 0.2 * s) * (1 - Y.sombre * coup);
        img[o4] = base.r * 255 * S.teinte[0] * f; img[o4 + 1] = base.g * 255 * S.teinte[1] * f;
        img[o4 + 2] = base.b * 255 * S.teinte[2] * f; img[o4 + 3] = 255;
      }
    }
    for (let i = 0; i < 70; i++) {
      const cx = alea() * n, cy = alea() * n, rr = (0.6 + alea() * 1.1) * q, pr = 0.15 + alea() * 0.25;
      for (let y = Math.floor(cy - rr); y <= cy + rr; y++) {
        for (let x = Math.floor(cx - rr); x <= cx + rr; x++) {
          const d = Math.hypot(x - cx, y - cy);
          if (d > rr) continue;
          const xx = ((x % n) + n) % n, yy = ((y % n) + n) % n, e = 1 - d / rr, o4 = ((n - 1 - yy) * n + xx) * 4;
          haut[yy * n + xx] -= pr * e;
          for (let j = 0; j < 3; j++) img[o4 + j] *= 1 - 0.22 * e;
        }
      }
    }
    return { couleur: _canvasDe(img, n), normale: _carteNormale(haut, n, V.relief * q) };
  }

  // Couleur + normal map (CanvasTexture répétées, anisotropie ≤ 4, libérées avec la vue) d'une texture dessinée par
  // `dessin(alea)` → { couleur, normale } (canvas), une fois par page (_appareils ; durée de ce premier dessin dans
  // _appareilsMs, lue par le checkup).
  function _texturesPeintes(nom, dessin, graine) {
    const e = _e, aniso = Math.min(4, e.renderer.capabilities.getMaxAnisotropy());
    // Un dessin par finesse (« roche », « roche@2 » en Textures HD) : basculer ne redessine jamais deux fois.
    const cle = _fin() > 1 && dessin !== _bois ? nom + "@" + _fin() : nom;
    if (!_appareils[cle]) {
      const t0 = performance.now();
      let g = graine;
      const alea = function () { g = (g * 16807) % 2147483647; return g / 2147483647; };
      _appareils[cle] = dessin(alea);
      _appareilsMs[cle] = Math.round(performance.now() - t0);
    }
    const t = { couleur: new THREE.CanvasTexture(_appareils[cle].couleur),
      normale: new THREE.CanvasTexture(_appareils[cle].normale) };
    [t.couleur, t.normale].forEach(function (x) {
      x.wrapS = x.wrapT = THREE.RepeatWrapping;
      x.anisotropy = aniso;
      e.texStructures.push(x);
    });
    t.couleur.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // Carte et relief dessinés (_texturesPeintes) posés sur un matériau, retenus avec lui (e.habits) : en changeant de
  // finesse (_refaireCartes), le matériau reçoit le dessin de l'autre taille sans que rien ne soit reconstruit.
  function _habiller(mat, nom, dessin, graine) {
    const e = _e, t = _texturesPeintes(nom, dessin, graine);
    mat.map = t.couleur;
    mat.normalMap = t.normale;
    mat.needsUpdate = true;
    e.habits.set(mat, { nom: nom, dessin: dessin, graine: graine, t: t });
    return mat;
  }

  // Grain de détail des Textures HD (HD) : bruit fin répétable, gris moyen 0,5, une texture pour la vue.
  function _texGrain() {
    const e = _e;
    if (e.texGrain) return e.texGrain;
    const n = HD.grainPx, img = new Uint8ClampedArray(n * n * 4);
    let g = HD.graine;
    const alea = function () { g = (g * 16807) % 2147483647; return g / 2147483647; };
    const a = _champBoucle(alea, 9, 9, n), b = _champBoucle(alea, 21, 21, n);
    for (let p = 0; p < n * n; p++) {
      const v = 255 * Math.max(0, Math.min(1, 0.5 + (a[p] - 0.5) * 0.5 + (b[p] - 0.5) * 0.6 + (alea() - 0.5) * 0.5));
      img[p * 4] = img[p * 4 + 1] = img[p * 4 + 2] = v; img[p * 4 + 3] = 255;
    }
    const t = e.texGrain = new THREE.CanvasTexture(_canvasDe(img, n));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  // Grain de détail mêlé de près à la couleur d'un matériau texturé dont le motif fait `m` mètres (HD) : une
  // lecture de texture de plus pour les pixels à moins de HD.loin de l'œil, rien au-delà (branche), fondu entre
  // HD.pres et HD.loin. ⚠️ contrat : Textures HD coupé, onBeforeCompile ne touche à rien et la clé de programme est
  // vide — les shaders sont ceux de three.js ; la bascule recompile ces matériaux (needsUpdate posé par l'appelant).
  // 🩸 clone() ne reprend pas onBeforeCompile : une copie (voisins, voile, sol en pente) reste sans grain, voulu
  // (plus loin, ou transparente).
  function _detailler(mat, m) {
    mat.onBeforeCompile = function (sh) {
      if (!_hdActif()) return;
      sh.uniforms.ktaGrain = { value: _texGrain() };
      sh.uniforms.ktaGrainK = { value: m / HD.grainM };
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform sampler2D ktaGrain;\nuniform float ktaGrainK;")
        .replace("#include <map_fragment>", "#include <map_fragment>\n#ifdef USE_MAP\n" +
          "float ktaLoin = length( vViewPosition );\n" +
          "if ( ktaLoin < " + HD.loin.toFixed(2) + " ) diffuseColor.rgb *= 1.0 + " + HD.force.toFixed(2) +
          " * ( texture2D( ktaGrain, vMapUv * ktaGrainK ).r - 0.5 ) * ( 1.0 - smoothstep( " + HD.pres.toFixed(2) +
          ", " + HD.loin.toFixed(2) + ", ktaLoin ) );\n#endif");
    };
    mat.customProgramCacheKey = function () { return _hdActif() ? "kta-grain" : ""; };
    return mat;
  }

  // Changement de finesse (Textures HD basculé, 🧱 activé) : chaque matériau texturé reçoit le dessin de l'autre
  // taille, les anciennes textures sont libérées ; géométries, tuiles, greffe et position ne bougent pas (les
  // coordonnées de texture sont en mètres). Premier passage à une finesse : ses dessins sont faits ici.
  function _refaireCartes() {
    const e = _e, libres = [];
    e.habits.forEach(function (h, mat) {
      libres.push(h.t.couleur, h.t.normale);
      _habiller(mat, h.nom, h.dessin, h.graine);
    });
    if (e.texPierre) {
      libres.push(e.texPierre.couleur, e.texPierre.normale);
      const pierre = e.paroiPierre === true;
      e.texPierre = null; e.paroiPierre = null;
      if (pierre) _paroiTexturee();
    }
    if (e.cartesSol) {
      [e.cartesSol.sol, e.cartesSol.ciel].forEach(function (j) {
        libres.push(j.carre.couleur, j.carre.normale, j.monde.couleur, j.monde.normale);
      });
      e.cartesSol = null;
    }
    _grainSol(e.mats, e.textures === true);
    // Copies des matériaux du sol et du plafond (_suivreCartes) : pente, voiles, sol voilé ; les voisins suivent par
    // leur signature (_sigVoisins).
    if (e.matsPente) _matsPente();
    _majVoiles();
    _majSolActif();
    libres.forEach(function (t) {
      t.dispose();
      const i = e.texStructures.indexOf(t);
      if (i >= 0) e.texStructures.splice(i, 1);
    });
    e.mats.paroi.needsUpdate = true;
    e.sale = true;
  }

  // Parois (matériau `paroi`, un seul pour les galeries, les tubes et les puits) : pierre de taille avec relief si
  // 🧱 est activé, moellons d'origine sinon. On remplace la carte du matériau, jamais la géométrie (uv en mètres,
  // _paroiY) : aucun matériau de plus par image, et une paroi déjà construite suit la bascule. Pierre dessinée à la
  // première paroi texturée (aucun coût en rendu structures, ni 🧱 coupé). ⚠️ `repeat` = un motif par PIERRE.m
  // mètres, sur la couleur ET le relief (three.js transforme chaque carte avec la sienne).
  function _paroiTexturee() {
    const e = _e, pierre = e.textures === true, mat = e.mats.paroi;
    if (e.paroiPierre === pierre) return;
    if (pierre) {
      if (!e.texPierre) {
        const t0 = performance.now();
        e.texPierre = _texturesPeintes("pierre", function (alea) { return _appareil(_assisesPierre(alea), alea); },
          PIERRE.graine);
        e.texPierre.couleur.repeat.set(1 / PIERRE.m, 1 / PIERRE.m);
        e.texPierre.normale.repeat.set(1 / PIERRE.m, 1 / PIERRE.m);
        e.msParoi = performance.now() - t0;
      }
      mat.map = e.texPierre.couleur;
      mat.normalMap = e.texPierre.normale;
    } else {
      mat.map = e.moellons;
      mat.normalMap = null;
    }
    mat.needsUpdate = true;
    e.paroiPierre = pierre;
    _suivreMurPierre();
  }

  // Hachures à 45° en coordonnées monde (une bande sombre tous les HACHURE_PAS m) sur un matériau Lambert :
  // la couleur de la zone reste celle du canon, l'éclairage et le brouillard de la lampe restent ceux de three.js.
  function _hachurer(mat) {
    const vary = "#include <common>\nvarying vec3 vKtaMonde;";
    const bande = "if (fract((vKtaMonde.x + vKtaMonde.y + vKtaMonde.z) / " + HACHURE_PAS.toFixed(2) +
      ") < 0.4) diffuseColor.rgb *= 0.3;";
    mat.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", vary)
        .replace("#include <begin_vertex>",
          "#include <begin_vertex>\nvKtaMonde = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", vary)
        .replace("#include <color_fragment>", "#include <color_fragment>\n" + bande);
    };
    return mat;
  }

  function _materiaux() {
    _e.moellons = _moellons();
    // Sol, ciel, roche, parpaing et pierre des parois (🧱) : faits à la demande (_cartesSol, _matsTextures,
    // _paroiTexturee) ; refaits avec la scène (reprise du contexte). La paroi naît en moellons, le sol sans carte.
    _e.textures = _texturesVoulues();
    _e.hd = _hdVoulu();
    _e.habits = new Map();
    _e.texGrain = null;
    _e.texStructures = [];
    _e.cartesSol = null;
    _e.texPierre = null;
    _e.paroiPierre = false;
    const m = {
      opaque: new THREE.MeshLambertMaterial({ vertexColors: true }),
      murs: new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: 1,
        polygonOffsetUnits: 1 }),
      lumineux: new THREE.MeshBasicMaterial({ vertexColors: true }),
      // Rubans des tracés et liserés au sol : troués par la bouche d'un passage comme le sol (gabarit ci-dessous),
      // jamais suspendus au-dessus du vide. L'itinéraire n'y est pas : il mène au passage, ses marqueurs ont un mât.
      rubans: new THREE.MeshLambertMaterial({ vertexColors: true }),
      // Rubans au fond d'un creux (_rubanSol) : les mêmes, sans test du gabarit (le creux est un trou du sol, bit 1).
      rubansFond: new THREE.MeshLambertMaterial({ vertexColors: true }),
      // Itinéraire et ronds d'intersection : couleurs exactes du jeton et de la légende (sans compression de tons).
      iti: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      transp: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.45,
        depthWrite: false, side: THREE.DoubleSide }),
      hachSol: _hachurer(new THREE.MeshLambertMaterial({ vertexColors: true })),
      hachRideau: _hachurer(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.55,
        depthWrite: false, side: THREE.DoubleSide })),
      sol: _detailler(new THREE.MeshLambertMaterial(Object.assign({}, SOL_RECULE)), SOL.m),
      plafond: _detailler(new THREE.MeshLambertMaterial({ side: THREE.BackSide }), CIEL.m),
      avatar: new THREE.MeshBasicMaterial({ color: 0xf4c542 }),
      solGalerie: _detailler(new THREE.MeshLambertMaterial(Object.assign({}, SOL_RECULE)), SOL.m),
      plafondGalerie: _detailler(new THREE.MeshLambertMaterial({}), CIEL.m),
      // Couleurs des sommets : l'ombre de contact des parois de pierre (OMBRE_CONTACT) ; blanc partout ailleurs.
      paroi: _detailler(new THREE.MeshLambertMaterial({ map: _e.moellons, side: THREE.DoubleSide,
        vertexColors: true }), PIERRE.m),
      paroiUnie: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
      // 🩸 Eau découpée en plusieurs pièces qui se recouvrent : sans écriture de profondeur stricte, chaque
      // recouvrement serait mélangé deux fois (taches plus sombres).
      eauGalerie: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.45,
        depthWrite: true, depthFunc: THREE.LessDepth, side: THREE.DoubleSide })
    };
    // Bouches des passages (_construireVolume) : dessinées avant tout (renderOrder −1), sans couleur ni profondeur,
    // elles marquent le gabarit (1 = sol, 2 = plafond) ; sol et plafond ne se dessinent pas là : on voit dans le puits.
    // ⚠️ Le contexte est créé avec `stencil: true` (ouvrir) ; le gabarit est effacé à chaque image (three.js).
    const bouche = function (ref) {
      return new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide,
        stencilWrite: true, stencilRef: ref, stencilWriteMask: ref, stencilFunc: THREE.AlwaysStencilFunc,
        stencilZPass: THREE.ReplaceStencilOp });
    };
    _grainSol(m, _e.textures);
    m.boucheSol = bouche(1);
    m.bouchePlafond = bouche(2);
    // Bouche d'un conduit qui traverse la roche du niveau du dessus (_sommetPlafond) : bit du plafond et bit
    // GABARIT.conduit, que les sols et plafonds des voisins du dessus respectent (_matsVoisins).
    m.bouchePlafondConduit = bouche(2 | 64);
    [[m.sol, 1], [m.solGalerie, 1], [m.rubans, 1], [m.plafond, 2], [m.plafondGalerie, 2]].forEach(function (x) {
      x[0].stencilWrite = true;   // test du gabarit (opérations « garder » : rien n'y est écrit)
      x[0].stencilRef = x[1];
      x[0].stencilFuncMask = x[1];   // son bit seul (GABARIT : les voisins et les trous ont les leurs)
      x[0].stencilFunc = THREE.NotEqualStencilFunc;
    });
    // Sol et plafond : ni dans leur bouche, ni sous l'emprise d'un voisin montré en transparence à hauteur d'yeux
    // (GABARIT.transparence, _masqueTransparence) : dessinés si aucun des deux bits n'est posé. Les rubans non.
    [[m.sol, 1], [m.solGalerie, 1], [m.plafond, 2], [m.plafondGalerie, 2]].forEach(function (x) {
      x[0].stencilRef = 0;
      x[0].stencilFuncMask = x[1] | GABARIT.transparence;
      x[0].stencilFunc = THREE.EqualStencilFunc;
    });
    return m;
  }

  // ⚠️ contrat (décision produit) : 🧱 coupé, sol et plafond (carré qui suit et pièces des galeries) sont NOIRS dans
  // les trois rendus ; parois à la couleur de leur tracé, structures et zones à celle de la légende, panneaux,
  // itinéraire, liserés et plan au sol passent dessus. Allumé : le sol damé et le ciel de carrière, chacun sa carte
  // et son relief (_cartesSol). Rien à reconstruire : le matériau change.
  function _grainSol(m, oui) {
    const C = oui ? _cartesSol() : null;
    [[m.sol, "sol", "carre"], [m.plafond, "ciel", "carre"], [m.solGalerie, "sol", "monde"],
      [m.plafondGalerie, "ciel", "monde"]].forEach(function (q) {
      const t = C ? C[q[1]][q[2]] : null;
      q[0].map = t ? t.couleur : null;
      q[0].normalMap = t ? t.normale : null;
      q[0].color.set(oui ? 0xffffff : 0x000000);
      q[0].needsUpdate = true;
    });
  }

  // Cartes du sol (SOL, _solDame) et du ciel de carrière (CIEL, _cielCarriere), couleur et relief : dessinées à la
  // première vue texturée de la page (aucun coût 🧱 coupé). `carre` : celles du carré qui suit (_calerCarre) ;
  // `monde` : celles des pièces des galeries (coordonnées de texture = monde / SOL.m, _dalleTexturee). Deux jeux de
  // textures three.js sur la même image (clone) : un seul envoi au GPU.
  function _cartesSol() {
    const e = _e;
    if (e.cartesSol) return e.cartesSol;
    const t0 = performance.now();
    const jeu = function (nom, dessin, graine) {
      const carre = _texturesPeintes(nom, dessin, graine);
      const monde = { couleur: carre.couleur.clone(), normale: carre.normale.clone() };
      [monde.couleur, monde.normale].forEach(function (x) { x.needsUpdate = true; e.texStructures.push(x); });
      return { carre: carre, monde: monde };
    };
    e.cartesSol = { sol: jeu("sol", _solDame, SOL.graine), ciel: jeu("ciel", _cielCarriere, CIEL.graine) };
    e.msSol = performance.now() - t0;
    _calerCarre();
    return e.cartesSol;
  }

  // ⚠️ contrat : le carré de sol et de plafond (plan unité mis à l'échelle, qui suit la position) montre le motif en
  // coordonnées MONDE, u = x / SOL.m et v = z / SOL.m comme les pièces des galeries : fixe sous les pieds quand le
  // carré se déplace, sans saut quand la portée change sa taille. 🩸 Chaque carte a sa transformation (three.js) :
  // couleur et relief sont calés ensemble, sinon le relief glisse sous la couleur.
  function _calerCarre() {
    const e = _e, C = e.cartesSol;
    if (!C || !e.sol) return;
    const m = SOL.m, cote = e.sol.scale.x, x = e.sol.position.x, z = e.sol.position.z;
    [C.sol.carre, C.ciel.carre].forEach(function (j) {
      [j.couleur, j.normale].forEach(function (t) {
        t.repeat.set(cote / m, -cote / m);
        t.offset.set(x / m - cote / (2 * m), z / m + cote / (2 * m));
      });
    });
  }

  // ⚠️ contrat : une copie d'un matériau du sol ou du plafond (voisins, voile, sol en pente, sol voilé) suit sa carte,
  // son relief et sa couleur ; à appeler avant de s'en servir (🧱 basculé entre-temps).
  function _suivreCartes(copie, m) {
    if (copie.map === m.map && copie.normalMap === m.normalMap && copie.color.equals(m.color)) return;
    copie.map = m.map;
    copie.normalMap = m.normalMap;
    copie.color.copy(m.color);
    copie.needsUpdate = true;
  }

  function _monterScene() {
    const e = _e;
    // Reprise du contexte : les voisins de l'ancienne scène ne sont jamais libérés sur la nouvelle (_voisinsPreparer
    // les refait au _reindexer qui suit).
    e.voisins = []; e.matsV = null; e.matsEstompes = null; e.matsPente = null; e.matsTrous = null; e.entreSig = undefined;
    e.cachesNiveau = null;   // tuiles des voisins gardés : de l'ancien contexte
    e.panneaux = new Set();
    e.panneauxGen = 0;
    e.icones = new Map();
    e.vignette = _vignetteNeuve(e.vignette);
    e.sigDesencombre = null;
    e.scene = new THREE.Scene();
    e.scene.background = new THREE.Color(0x000000);
    e.scene.fog = new THREE.Fog(0x000000, e.distance * 0.45, e.distance);   // suit la portée : _appliquerPortee
    e.camera = new THREE.PerspectiveCamera(70, 1, 0.05, e.distance + 5);
    e.camera.rotation.order = "YXZ";
    e.scene.add(e.camera);
    e.mats = _materiaux();
    // 🩸 refaits avec la scène (reprise du contexte) : jamais ceux de l'ancien contexte
    e.texCiel = null; e.matCiel = null;
    e.plaques = new Map();   // contenu (nom, 2ᵉ ligne, variante) → texture d'une plaque (_texPlaque), de cette scène
    // Sol et plafond : un carré qui suit la position, plus grand que le rayon de scène ; carré unité mis à
    // l'échelle (_appliquerPortee), la répétition du grain suit.
    const plan = new THREE.PlaneGeometry(1, 1, 8, 8);
    plan.rotateX(-Math.PI / 2);
    e.sol = new THREE.Mesh(plan, e.mats.sol);
    e.sol.renderOrder = ORDRE_SOL;
    e.plafond = new THREE.Mesh(plan, e.mats.plafond);
    e.plafond.position.y = e.hauteur;
    e.scene.add(e.sol, e.plafond);
    _poserVoile(e.sol, GABARIT.sol);
    _poserVoile(e.plafond, GABARIT.plafond);
    // Tête (porte la lampe) et silhouette visible en vue plongeante.
    e.tete = new THREE.Object3D();
    e.tete.rotation.order = "YXZ";
    e.scene.add(e.tete);
    // Lampe frontale : portée = distance de vue (au-delà, le brouillard est noir de toute façon), décroissance douce ;
    // force, portée, décroissance et cône selon les réglages ⚙️ de la lampe et le facteur d'une greffe (_lampeGreffe).
    e.lampe = new THREE.SpotLight(0xfff1d6, LAMPE.force, e.distance, 0.62, PENOMBRE.defaut, 1.2);
    e.lampe.position.set(0, 0.05, 0);
    e.lampe.target.position.set(0, -0.3, -1);
    e.tete.add(e.lampe, e.lampe.target);
    e.halo = new THREE.PointLight(0xfff1d6, LAMPE.halo, 4.5, 2);
    e.tete.add(e.halo);
    _lampeGreffe();
    e.ambiance = new THREE.AmbientLight(0xffffff, AMBIANCE.nuit);
    e.scene.add(e.ambiance);
    // 🩸 Toujours dans la scène, à 0 hors Plein jour : le nombre de lumières entre dans les shaders de three.js, en
    // ajouter ou en retirer au gré de la case recompilerait tous les matériaux (à-coup). Cible laissée à l'origine
    // (hors scène) : la direction est sa seule position (_orienterSoleil).
    e.soleil = new THREE.DirectionalLight(SOLEIL.couleur, 0);
    e.scene.add(e.soleil);
    _orienterSoleil();
    // Membres, repères et itinéraires d'une extension (_majEquipe) ; géométries partagées refaites avec la scène.
    e.equipe = new THREE.Group();
    e.scene.add(e.equipe);
    e.equipeSig = null;
    e.matsEquipe = new Map();
    e.geoMembre = e.geoHalo = null;
    // Lampes des membres (_lampeMembre) : texture, cône et lumières refaits avec la scène (reprise du contexte).
    e.lampesMembres = []; e.lampesActives = []; e.lampesEquipe = null;
    e.texLampeMembre = e.geoFaisceau = e.matFaisceau = null;
    const cone = new THREE.ConeGeometry(0.35, 0.9, 12);
    cone.rotateX(-Math.PI / 2);
    e.avatar = new THREE.Mesh(cone, e.mats.avatar);
    e.avatar.visible = false;
    e.scene.add(e.avatar);
    // Reprise du contexte : la greffe retrouve un groupe neuf dans la nouvelle scène (_reindexer l'appelle ensuite).
    if (e.greffe) { e.greffe.groupe = new THREE.Group(); e.scene.add(e.greffe.groupe); e.greffe.raison = "reprise"; }
  }

  // ── Membres, repères et itinéraires d'une extension (KtaPresences, lecture seule) ─────────────────────
  // ⚠️ contrat (frontière) : la vue LIT ce que la prise neutre a posé sur la carte (afficherPresences,
  // afficherReperes, afficherItineraires → js/ktaPresences.js) ; elle ne demande rien et n'envoie rien. Sans
  // extension, ces listes sont vides : rien n'est dessiné. Masquages de la carte respectés (personne, itinéraire).
  // Au niveau affiché seulement (un niveau inconnu se montre partout). Refait quand KtaPresences.version(), le
  // niveau ou la hauteur changent ; sprites dans _e.panneaux (même fondu et même échelle que les POI). Chaque
  // silhouette porte une lampe frontale (_lampeMembre), visible jusqu'à la portée réglée, jamais au-delà.
  function _hauteurSilhouette() { return Math.min(MEMBRE.haut, _e.hauteur * 0.85); }

  function _matCouleur(hex) {
    const e = _e, k = String(hex);
    let m = e.matsEquipe.get(k);
    if (m) return m;
    const c = new THREE.Color();
    try { c.setStyle(k); } catch (err) { c.set(0x8cb4ff); }
    m = new THREE.MeshBasicMaterial({ color: c });
    e.matsEquipe.set(k, m);
    return m;
  }

  // Silhouette d'un membre : corps (cylindre) et tête (sphère) à sa couleur, non éclairés (visibles hors faisceau).
  function _silhouette(x, z, couleur) {
    const e = _e, h = _hauteurSilhouette();
    if (!e.geoMembre) {
      e.geoMembre = { corps: new THREE.CylinderGeometry(MEMBRE.rayon * 0.8, MEMBRE.rayon, 1, 12),
        tete: new THREE.SphereGeometry(MEMBRE.tete, 12, 8) };
    }
    const g = new THREE.Group(), mat = _matCouleur(couleur);
    const corps = new THREE.Mesh(e.geoMembre.corps, mat), tete = new THREE.Mesh(e.geoMembre.tete, mat);
    const hc = h - 2 * MEMBRE.tete - 0.04;
    corps.scale.y = hc;
    corps.position.y = hc / 2;
    tete.position.y = h - MEMBRE.tete;
    corps.userData.partage = tete.userData.partage = true;
    g.add(corps, tete);
    g.position.set(x, 0, z);
    g.userData.famille = "membre";
    return g;
  }

  // Lampe frontale d'un membre (LAMPE_MEMBRE) : halo sur la tête et, si la présence donne un cap, faisceau visible
  // devant lui ; taille, force et lumière réelle suivies à chaque image (_majLampesMembres). Jamais sur notre place :
  // notre avatar (vue d'édition) n'est pas un membre, et notre lampe est celle de la vue.
  function _lampeMembre(s, couleur, cap) {
    const e = _e, L = LAMPE_MEMBRE;
    if (!e.texLampeMembre) e.texLampeMembre = _texLampeMembre();
    const c = new THREE.Color(L.couleur), m = new THREE.Color();
    try { m.setStyle(String(couleur)); c.lerp(m, L.teinte); } catch (err) { /* blanc chaud seul */ }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: e.texLampeMembre, color: c, fog: false,
      depthTest: true, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, toneMapped: false }));
    sp.userData.partage = true;   // texture commune : libérée avec la vue (_demonter), pas avec le membre
    sp.userData.famille = "lampeMembre";
    s.add(sp);
    const y = _hauteurSilhouette() - MEMBRE.tete, aCap = Number.isFinite(cap);
    let faisceau = null;
    if (aCap) {
      if (!e.geoFaisceau) {
        // Sommet à l'origine (la tête), ouverture vers −z : tourné comme la tête de la vue (rotation.y = −cap).
        e.geoFaisceau = new THREE.ConeGeometry(L.cone.rayon, L.cone.long, 16, 1, true);
        e.geoFaisceau.translate(0, -L.cone.long / 2, 0);
        e.geoFaisceau.rotateX(Math.PI / 2);
        e.matFaisceau = new THREE.MeshBasicMaterial({ color: L.couleur, transparent: true, opacity: L.cone.opacite,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      }
      faisceau = new THREE.Mesh(e.geoFaisceau, e.matFaisceau);
      faisceau.rotation.order = "YXZ";
      faisceau.rotation.set(-L.inclinaison, -cap * Math.PI / 180, 0);
      faisceau.position.y = y;
      faisceau.userData.partage = true;
      s.add(faisceau);
    }
    e.lampesMembres.push({ g: s, sprite: sp, faisceau: faisceau, cap: aCap ? cap : null, y: y, px: 0, d: 0 });
  }

  // Masque du halo : dégradé radial en alpha seulement (blanc), la teinte vient du matériau (LAMPE_MEMBRE).
  function _texLampeMembre() {
    const cv = document.createElement("canvas"), n = 64;
    cv.width = cv.height = n;
    const g = cv.getContext("2d"), d = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    [[0, 1], [0.15, 0.85], [0.4, 0.22], [1, 0]].forEach(function (a) {
      d.addColorStop(a[0], "rgba(255,255,255," + a[1] + ")");
    });
    g.fillStyle = d;
    g.fillRect(0, 0, n, n);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // Lumières réelles des membres : créées au premier membre affiché, retirées quand il n'y en a plus. 🩸 Leur nombre
  // entre dans les shaders de three.js (en ajouter ou en retirer les recompile) : jamais au gré des distances, une
  // lumière sans membre proche reste allumée à 0. Sans extension, aucune : rien ne coûte.
  function _lumieresEquipe(oui) {
    const e = _e, L = LAMPE_MEMBRE;
    if (oui && !e.lampesEquipe) {
      e.lampesEquipe = [];
      for (let i = 0; i < L.lumieres; i++) {
        const l = new THREE.SpotLight(L.couleur, 0, L.distance, L.ouvert, L.penombre, L.decay);
        e.scene.add(l, l.target);
        e.lampesEquipe.push(l);
      }
    } else if (!oui && e.lampesEquipe) {
      e.lampesEquipe.forEach(function (l) { e.scene.remove(l, l.target); l.dispose(); });
      e.lampesEquipe = null;
    }
  }

  // À chaque image dessinée (_placerCamera) : halo devant la tête du côté de qui regarde (la sphère de la tête ne le
  // cache pas), taille bornée à l'écran, plus fort de face quand le cap est connu ; les LAMPE_MEMBRE.lumieres membres
  // les plus proches de notre place portent les lumières réelles. Plein jour et vue d'édition : discret.
  // ⚠️ contrat : jamais au-delà de la portée réglée (_rayonScene autour de _centreScene) : plus loin, parois et
  // piliers ne sont pas construits et le halo se verrait à travers la roche (camera.far la dépasse de quelques m).
  function _majLampesMembres() {
    const e = _e, L = LAMPE_MEMBRE, liste = e.lampesMembres;
    e.lampesActives = [];
    if (!liste || !liste.length) return;
    const cam = e.camera.position, h = (e.cv && e.cv.clientHeight) || 800;
    const f = h / (2 * Math.tan(e.camera.fov * Math.PI / 360));
    const discret = _lampeEnVigueur().jour || e.vue === "plongee", k = discret ? L.jour : 1;
    const px = e.pos.x / e.sc, pz = e.pos.y / e.sc, c0 = _centreScene(), r0 = _rayonScene(), proches = [];
    liste.forEach(function (m) {
      const gx = m.g.position.x, gz = m.g.position.z;
      const dans = Math.hypot(gx - c0.x, gz - c0.z) <= r0;
      m.sprite.visible = dans;
      if (m.faisceau) m.faisceau.visible = dans && !discret;
      const dx = cam.x - gx, dy = cam.y - m.y, dz = cam.z - gz, d = Math.hypot(dx, dy, dz) || 1e-3;
      m.d = d;
      if (!dans) return;
      m.sprite.position.set(dx / d * L.devant, m.y + dy / d * L.devant, dz / d * L.devant);
      m.px = Math.max(L.pxMin, Math.min(L.pxMax, L.taille * f / d));
      const s = m.px * d / f;
      m.sprite.scale.set(s, s, 1);
      let face = 1;
      if (m.cap !== null) {
        const c = m.cap * Math.PI / 180, dh = Math.hypot(dx, dz) || 1e-3;
        face = 0.55 + 0.45 * Math.max(0, (Math.sin(c) * dx - Math.cos(c) * dz) / dh);
      }
      m.sprite.material.opacity = face * k;
      const dp = Math.hypot(gx - px, gz - pz);
      if (dp <= Math.min(L.portee, e.distance)) proches.push({ m: m, d: dp });
    });
    proches.sort(function (a, b) { return a.d - b.d; });
    e.lampesActives = proches.slice(0, L.lumieres).map(function (q) { return q.m; });
    (e.lampesEquipe || []).forEach(function (l, i) {
      const m = e.lampesActives[i];
      l.intensity = m ? L.force * k : 0;
      if (!m) return;
      const gx = m.g.position.x, gz = m.g.position.z;
      l.position.set(gx, m.y, gz);
      if (m.cap !== null) {
        const c = m.cap * Math.PI / 180;
        l.angle = L.faisceau;
        l.target.position.set(gx + Math.sin(c) * 3, m.y - 1, gz - Math.cos(c) * 3);
      } else {
        l.angle = L.ouvert;
        l.target.position.set(gx, 0, gz);
      }
      l.target.updateMatrixWorld();
    });
  }

  function _viderEquipe() {
    const e = _e;
    if (!e.equipe) return;
    e.lampesMembres = [];
    e.lampesActives = [];
    e.equipe.children.slice().forEach(function (o) {
      o.traverse(function (q) {
        if (q.geometry && !q.isSprite && !q.userData.partage) q.geometry.dispose();
        if (q.isSprite && q.material) {
          if (q.material.map && !q.userData.partage) q.material.map.dispose();
          q.material.dispose();
        }
        if (q.isSprite) e.panneaux.delete(q);
      });
      e.equipe.remove(o);
    });
  }

  function _majEquipe() {
    const e = _e, P = window.KtaPresences;
    if (!e.equipe || !P || typeof P.version !== "function") return;
    const sig = P.version() + "|" + e.niveau + "|" + e.hauteur;
    if (sig === e.equipeSig) return;
    e.equipeSig = sig;
    _viderEquipe();
    const g = e.equipe, sc = e.sc, j = _jetonsSombres(), nb = { membres: 0, membres3d: 0, reperes: 0, itineraires: 0 };
    const auNiveau = function (n) { return e.niveau === null || !Number.isInteger(n) || n === e.niveau; };
    const liste = function (f) { try { return typeof f === "function" ? f() || [] : []; } catch (err) { return []; } };
    liste(P.liste).forEach(function (p) {
      if (typeof P.personneMasquee === "function" && P.personneMasquee(p.id)) return;
      if (!auNiveau(p.niveau) || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
      const couleur = p.couleur || (typeof P.couleurDe === "function" ? P.couleurDe(p.id) : j.interaction);
      const x = p.x / sc, z = p.y / sc;
      // Place d'un membre qui se déplace dans SA vue 3D : marquée « 3D » (jamais confondue avec son tracker).
      const en3d = p.source === "vue3d";
      const s = _silhouette(x, z, couleur);
      s.userData.vue3d = en3d;
      g.add(s);
      _lampeMembre(s, couleur, en3d ? p.cap : null);
      g.add(_panneau({ nom: p.pseudo + (en3d ? " · " + _t("presence.vue3d.marque") : "") }, [x, z],
        { bord: couleur, sansIcone: true, genre: "membre", y: Math.min(_hauteurSilhouette() + 0.35, e.hauteur - 0.15) }));
      nb.membres++;
      if (en3d) nb.membres3d++;
    });
    // Repères : pastille du calque (symbole et titre), liseré à la teinte de la charte qu'il porte.
    liste(P.calques).forEach(function (nom) {
      liste(function () { return P.reperes(nom); }).forEach(function (r) {
        if (!Number.isFinite(r.x) || !Number.isFinite(r.y)) return;
        if (e.niveau !== null && r.niveaux && r.niveaux.length && r.niveaux.indexOf(e.niveau) < 0) return;
        const texte = ((r.symbole || "•") + " " + (r.titre || "")).trim() + (r.nombre ? " ×" + r.nombre : "");
        g.add(_panneau({ nom: texte }, [r.x / sc, r.y / sc], { bord: j[r.teinte] || j.neutre, sansIcone: true,
          genre: "repere" }));
        nb.reperes++;
      });
    });
    // Itinéraires publiés : tirets jaunes (accent) au sol, comme les pointillés de la carte, sur le niveau affiché.
    const lot = new Lot(), jaune = new THREE.Color();
    try { jaune.setStyle(j.accent); } catch (err) { jaune.set(0xf4c542); }
    liste(P.itineraires).forEach(function (it) {
      if (typeof P.itineraireMasque === "function" && P.itineraireMasque(it.id)) return;
      let n = 0;
      for (let i = 0; i + 1 < it.points.length; i++) {
        const a = it.points[i], b = it.points[i + 1];
        if (!auNiveau(a[2]) || !auNiveau(b[2])) continue;
        n += _tirets(lot, a[0], a[1], b[0], b[1], jaune);
      }
      if (n) nb.itineraires++;
    });
    const geo = lot.geometrie();
    if (geo) {
      const me = new THREE.Mesh(geo, e.mats.lumineux);
      me.renderOrder = 1;
      me.userData.famille = "itineraireEquipe";
      g.add(me);
    }
    _lumieresEquipe(nb.membres > 0);
    e.nbEquipe = nb;
    e.sale = true;
  }

  // Tirets de 1 m tous les 1,6 m d'un segment (px), 0,35 m de large, à 6 cm du sol → nombre de tirets.
  function _tirets(lot, ax, ay, bx, by, col) {
    const sc = _e.sc, l = Math.hypot(bx - ax, by - ay) / sc;
    let n = 0;
    for (let d = 0; d < l; d += 1.6) {
      const f = Math.min(l, d + 1), t0 = d / l, t1 = f / l;
      if (f - d < 0.05) break;
      const a = { x: ax + (bx - ax) * t0, y: ay + (by - ay) * t0 }, b = { x: ax + (bx - ax) * t1, y: ay + (by - ay) * t1 };
      _ruban(lot, a, b, sc, 0.35, 0.06, col);
      n++;
    }
    return n;
  }

  // Compteurs tenus par la construction des tuiles (checkup), remis à zéro avec elles.
  function _razCompteurs() {
    const e = _e;
    e.poiMasques = 0; e.zonesDecoupees = {}; e.rideaux = []; e.facesRemblais = 0; e.facesEboulis = 0; e.rubans = {};
    e.liseres = {}; e.zonesTube = 0; e.poiTube = 0; e.halos = 0; e.itiChevrons = 0;
  }

  // Tuiles refaites sur place (hauteur, affichage) : même index, position, cap, niveau et rendu gardés.
  function _refaireTuiles() {
    const e = _e;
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
  function _reindexer(reprise) {
    const e = _e;
    e.reindexations++;
    const anciennes = e.tuiles;
    e.reprise = null;
    if (!reprise) anciennes.forEach(_libererTuile);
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
    e.structPente = new Map(); e.paroisCoupees = 0; e.zonesPente = 0;
    e.pansDebouche = null; e.debouchesDessines = 0;
    if (!reprise) e.piliersBras = null;   // relevé des piliers à bras (_pilierBras) : tuiles reprises gardées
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
    mes.indexer = performance.now() - tq;
    if (reprise) {
      _reprendreTuiles(anciennes, reprise,
        niveauAvant === e.niveau && renduAvant === e.rendu && hauteurAvant === e.hauteur);
    }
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
    mes.total = performance.now() - t0;
    Object.keys(mes).forEach(function (k) { mes[k] = Math.round(mes[k] * 10) / 10; });
    e.mesReindex = mes;
  }

  // ── Niveaux voisins : les autres niveaux à leur altitude (tuile ⚙️ « Niveaux » : voisins, tous, le mien) ─────
  // ⚠️ contrat (décision produit) : la scène est celle du niveau ACTIF de la 3D ; les autres niveaux montrés (« voisins » :
  // celui juste au-dessus et celui juste au-dessous parmi ceux qui portent quelque chose, ordre de _niveauxEdition ;
  // « tous » ; « le mien » : aucun) sont construits par les MÊMES fonctions de tuile (même rendu, mêmes filtres de la
  // carte : un niveau masqué au ≡ n'est pas montré), décalés de leur altitude (KtaGalerie.denivele : sols et hauteurs
  // de config.js > getNiveauVertical, repli sans sols d'une hauteur de galerie et du plancher réglé (2 m) par niveau,
  // comme la galerie inclinée). Ils se VOIENT et cachent ce qui est derrière eux, rien de plus : ni la règle du pas, ni la visée
  // (_pointVise), ni les passages, ni le suivi ne les lisent ; le niveau actif ne change que par un passage, une galerie
  // inclinée ou ▲▼. Sans panneaux de POI (décision produit : un panneau est dessiné par-dessus tout, sans profondeur,
  // pour rester lisible ; celui d'un autre niveau se lirait à travers la roche et se toucherait pour un objet qu'on ne
  // peut pas atteindre d'ici), sans volumes de passage (le puits du niveau actif descend jusqu'au niveau qu'il relie,
  // _etenduePassage). Vue d'édition : rien de ce qui est au-dessus du niveau actif (il couvrirait la scène, comme son
  // plafond qu'elle retire), ceux du dessous sans leur plafond.
  // Coût (décision produit, mesures : ETUDE_VUE_3D.md § Niveaux voisins) : seulement les tuiles à portée (même rayon et
  // même 🛡️ que le niveau actif), construites après les siennes, VOISINS_PAR_IMAGE par image au plus ; un voisin
  // inchangé (altitude, hauteur, rendu, textures, données, filtres) est gardé quand la scène change de niveau.
  // 🩸 Gabarit (stencil) : sol, plafond et rubans du niveau actif ne se dessinent pas dans la bouche d'un puits ; ceux
  // d'un voisin, vus par cette bouche, prennent des copies de ces matériaux SANS gabarit (_matsVoisins), sinon le
  // fond du puits serait troué lui aussi.
  const VOISINS_PAR_IMAGE = 2;
  const MATS_GABARIT = ["sol", "plafond", "solGalerie", "plafondGalerie", "rubans"];

  // Réglage à l'ouverture : au doigt, « voisins » à chaque fois (réécrit sur l'appareil) ; au pointeur fin, retenu.
  function _niveauxVusVoulu() {
    const tactile = typeof window.ktaAppareilTactile === "function" && window.ktaAppareilTactile();
    if (tactile) {
      if (typeof window.setVue3DNiveauxVus === "function") window.setVue3DNiveauxVus("voisins");
      return "voisins";
    }
    return typeof window.getVue3DNiveauxVus === "function" ? window.getVue3DNiveauxVus() : "voisins";
  }

  // Niveaux montrés en plus de celui de la scène (du plus haut au plus bas), sans ceux que le ≡ de la carte masque.
  // 🩸 Un niveau masqué gardé ici restait un voisin VIDE (ses objets filtrés) qui comptait pour « un niveau du dessous
  // montré » : sol du niveau actif voilé sur du noir (_maniereSol), grain presque effacé avec « Actif seul ».
  function _niveauxMontres() {
    const e = _e, l = _niveauxEdition(), i = l.indexOf(e.niveau);
    if (e.niveauxVus === "mien" || i < 0) return [];
    const vis = (window.APP_CONFIG || {}).visibleLevels;
    const vu = function (n) { return n !== e.niveau && (!Array.isArray(vis) || vis.indexOf(n) >= 0); };
    if (e.niveauxVus === "tous") return l.filter(vu);
    return [l[i - 1], l[i + 1]].filter(Number.isInteger).filter(vu);
  }

  // Altitude (m) du sol du niveau n au-dessus de celui de la scène, et son côté (_auDessus : l'ordre de ▲▼).
  // 🩸 Données incohérentes (deux sols égaux, sol du dessus plus bas que celui du dessous : signalées dans la table des
  // niveaux, profondeurNiveaux.js) : jamais du mauvais côté, au pire à la même altitude ; rien ne s'inverse.
  function _altitudeVoisin(n) {
    const G = window.KtaGalerie, N = _e.niveau, dessus = _auDessus(n, N);
    let dy = G && typeof G.denivele === "function" ? G.denivele(N, n) : 0;
    if (!Number.isFinite(dy) || (dessus && dy < 0) || (!dessus && dy > 0)) dy = 0;
    return { dy: dy, dessus: dessus };
  }

  // Ce qui, hors du niveau, fait refaire un voisin : rendu, textures, données, filtres de la carte, greffe.
  function _sigVoisins() {
    const e = _e, f = window._ktaRuntimeFilters || {}, g = window.dataLayerGroups || {}, map = window.map;
    let s = e.rendu + "|" + (e.textures === true) + "|" + _hdActif() + "|" + (e.donnees ? e.donnees.empreinte : "") + "|" +
      e.tuilesActives + "|" + _permisGreffe("traces") + "|" + _lignesSol() + "|";
    const cmp = function (a, b) { return String(a).localeCompare(String(b)); };
    Object.keys(f).sort(cmp).forEach(function (k) {
      const v = f[k];
      s += k + ":" + (v instanceof Set ? Array.from(v).sort(cmp).join(",") : String(v)) + ";";
    });
    Object.keys(g).sort(cmp).forEach(function (k) {
      s += k + (map && typeof map.hasLayer === "function" && map.hasLayer(g[k]) ? "1" : "0");
    });
    return s + "|" + JSON.stringify((window.APP_CONFIG || {}).visibleLevels || []);
  }

  // Copies des matériaux qui testent le gabarit, relues sur l'original (carte, couleur : 🧱 les change), une par côté
  // ("haut" | "bas") : elles ne lisent que le bit de leur côté (GABARIT : trous d'un niveau entremêlé, _trousEntre),
  // jamais les bouches du niveau actif ; celles du dessus lisent en plus GABARIT.conduit (_sommetPlafond).
  function _matsVoisins(cote) {
    const e = _e, k2 = cote === "haut" ? "haut" : "bas", bits = _bitsVoisin(k2 === "haut");
    if (!e.matsV) e.matsV = {};
    if (!e.matsV[k2]) {
      e.matsV[k2] = {};
      MATS_GABARIT.forEach(function (k) {
        const m = e.mats[k].clone(), bit = /^plafond/.test(k) ? bits.plafond : bits.sol;
        m.stencilWrite = true;
        if (k2 === "haut") {
          // Dessus : caché aussi dans la bouche d'un conduit qui traverse sa roche (dessiné si aucun des deux bits).
          m.stencilRef = 0;
          m.stencilFuncMask = bit | GABARIT.conduit;
          m.stencilFunc = THREE.EqualStencilFunc;
        } else {
          m.stencilRef = bit;
          m.stencilFuncMask = bit;
          m.stencilFunc = THREE.NotEqualStencilFunc;
        }
        e.matsV[k2][k] = m;
      });
    }
    MATS_GABARIT.forEach(function (k) {
      const a = e.mats[k], b = e.matsV[k2][k];
      _suivreCartes(b, a);
    });
    return e.matsV[k2];
  }

  function _libererVoisin(v) {
    const e = _e;
    _sceneChangee();
    v.tuiles.forEach(function (t) { if (t.obj && t.obj.parent === e.scene) _libererTuile(t); t.obj = null; });
    if (v.plans) { e.scene.remove(v.plans.sol, v.plans.plafond); v.plans = null; }   // géométrie : celle de e.sol
    (v.volumes || []).forEach(_libererVolume);
    v.volumes = []; v.volSig = null;
    e.sale = true;
  }

  // ── Passages et galeries inclinées des niveaux voisins ──────────────────────────────────────────────────────────
  // ⚠️ contrat (décision produit) : un passage (POI jonction : puits, escalier, échelle) ou une galerie inclinée
  // (tracé jonction) qui relie des niveaux montrés SANS toucher le niveau actif (celui-là les construit lui-même) est
  // construit par le niveau montré le plus haut qu'il relie, à l'altitude de ce voisin, et COUPÉ à mi-roche vers
  // chaque niveau qu'il relie et qui n'est pas montré (Lot.couper) : en « Voisins » au +1, la moitié côté 0 d'une
  // pente 0 ↔ −1 ; en « Tous », entier. Mêmes règles que les voisins (portée, VOISINS_PAR_IMAGE, côté caché en vue
  // d'édition), sans bouches ni panneau. Les passages du niveau actif (▲▼, arrivées, raccords, règle du pas) n'en
  // lisent rien.

  // Contexte d'un voisin (niveau, hauteur, modèle, galeries inclinées, matériaux sans gabarit) le temps de `fn`.
  function _avecVoisin(v, pentes, fn) {
    const e = _e, M = _matsVoisins(v.dessus ? "haut" : "bas");
    const garde = { niveau: e.niveau, hauteur: e.hauteur, galerie: e.galerie, mixte: e.mixte, pentes: e.pentes,
      placesPassage: e.placesPassage, msFaces: e.msFaces, facesStructures: e.facesStructures };
    const mats = {};
    MATS_GABARIT.forEach(function (k) { mats[k] = e.mats[k]; e.mats[k] = M[k]; });
    e.niveau = v.niveau; e.hauteur = v.hauteur; e.galerie = v.galerie; e.mixte = v.mixte;
    if (pentes) e.pentes = pentes;
    e.placesPassage = new Map();
    try {
      return fn();
    } finally {
      MATS_GABARIT.forEach(function (k) { e.mats[k] = mats[k]; });
      Object.keys(garde).forEach(function (k) { e[k] = garde[k]; });
    }
  }

  // Volumes que le voisin v construit (contrat ci-dessus), chacun avec sa tranche `coupe` [y0, y1] (m, repère du
  // voisin) et ses niveaux `relie`.
  function _volumesVoisin(v) {
    const e = _e, J = window.KtaPoiJonction, G = window.KtaGalerie, N0 = e.niveau;
    if (!J || !G || N0 === null) return [];
    const montres = [N0].concat(_niveauxMontres()), d = _collecter(v.niveau);
    d.ctx = "voisin";
    const vols = _avecVoisin(v, _pentesDuNiveau(v.niveau, d.jonctions), function () { return _volumesDuNiveau(d); });
    const out = [];
    vols.forEach(function (vol) {
      let relie = null;
      if (vol.genre === "pente") relie = [vol.p.r.fromLevel, vol.p.r.toLevel];
      else if (vol.point && J.estJonction(vol.point) && !vol.acces) relie = J.niveaux(vol.point);
      if (!relie || relie.indexOf(N0) >= 0) return;
      const vus = relie.filter(function (n) { return montres.indexOf(n) >= 0; });
      if (!vus.length || Math.max.apply(null, vus) !== v.niveau) return;
      let y0 = -Infinity, y1 = Infinity;
      relie.forEach(function (m) {
        if (m === v.niveau || montres.indexOf(m) >= 0) return;
        const a = G.denivele(v.niveau, m);
        if (!Number.isFinite(a)) return;
        if (a < 0) y0 = Math.max(y0, (a + _hauteurDuNiveau(m)) / 2);
        else y1 = Math.min(y1, (v.hauteur + a) / 2);
      });
      vol.coupe = [y0, y1];
      vol.relie = relie.slice().sort(function (a, b) { return b - a; });
      out.push(vol);
    });
    return out;
  }

  // Volumes du voisin refaits si le niveau actif ou les niveaux montrés ont changé (un voisin gardé les garde sinon).
  function _volumesVoisinAJour(v) {
    const e = _e, cle = e.niveau + "|" + _niveauxMontres().join(",") + "|" + _typeTraceMontre("jonction");
    if (v.volSig === cle) return;
    (v.volumes || []).forEach(_libererVolume);
    v.volSig = cle;
    v.volumes = _volumesVoisin(v);
  }

  function _construireVolumeVoisin(v, vol) {
    const e = _e;
    _avecVoisin(v, null, function () {
      e.volumeVoisin = { coupe: vol.coupe };
      try { _construireVolume(vol); } finally { e.volumeVoisin = null; }
    });
    if (!vol.obj) return;
    // Disque de ciel (puits de surface) : jamais au-dessus d'une coupe.
    if (Number.isFinite(vol.coupe[1])) {
      vol.obj.children.filter(function (o) { return o.userData.famille === "ciel"; })
        .forEach(function (o) { vol.obj.remove(o); o.geometry.dispose(); });   // matériau : celui de la vue
    }
    vol.obj.position.y = v.dy;
    vol.obj.userData.voisin = v.niveau;
    if (_voisinEstompe(v)) _estomperObjet(vol.obj, _voisinEstompe(v));
  }

  // Ce que le checkup lit des caches : touches, ratés, entrées par cache.
  function _etatCacheNiveaux() {
    const e = _e, c = e.cachesNiveau || {}, out = Object.assign({}, e.cacheStats);
    // Structures dans l'index de chaque voisin montré (une structure à cheval sur deux tuiles compte deux fois).
    out.voisinsStructures = (e.voisins || []).map(function (v) {
      let n = 0;
      v.tuiles.forEach(function (t) { n += t.s.length; });
      return [v.niveau, n];
    });
    Object.keys(c).forEach(function (k) { out[k] = c[k].size; });
    // Scènes encore en cache (niveaux, triés) : la borne les garde au niveau actif ± 1.
    const sc = new Set();
    Object.keys(c).forEach(function (k) { c[k].forEach(function (q) { sc.add(q.scene); }); });
    out.scenes = Array.from(sc).sort(function (a, b) { return a - b; });
    return out;
  }

  // Clé de l'index d'un voisin (_voisinNeuf) : sa signature (données, filtres, altitude, entremêlés) et le niveau de
  // la scène (_horsZonesActives retire ce que les zones jonction du niveau actif dessinent).
  function _cleVoisin(v) { return _e.niveau + "|" + v.niveau + "|" + v.sig; }

  // Voisin quitté (_voisinsPreparer, plus montré ou niveau de la scène changé) : ses tuiles construites restent, cachées
  // (sol et plafond d'un seul tenant retirés, volumes libérés), reprises telles quelles s'il revient avec la même clé
  // (_voisinNeuf) ; v.scene : la scène qui les montrait (borne : _bornerCachesNiveau).
  function _garderVoisin(v) {
    const e = _e;
    if (!v.cle || e.sansCache) { _libererVoisin(v); return; }
    _purgerCachesNiveau(false);
    v.tuiles.forEach(function (t) { if (t.obj) t.obj.visible = false; });
    if (v.plans) { e.scene.remove(v.plans.sol, v.plans.plafond); v.plans = null; }
    (v.volumes || []).forEach(_libererVolume);
    v.volumes = []; v.volSig = null;
    if (!e.cachesNiveau) e.cachesNiveau = {};
    const m = e.cachesNiveau.voisins || (e.cachesNiveau.voisins = new Map());
    if (m.has(v.cle) && m.get(v.cle) !== v) _libererVoisin(m.get(v.cle));
    m.delete(v.cle);
    m.set(v.cle, v);
    e.sale = true;
  }

  function _voisinNeuf(n, sig) {
    const e = _e, t0 = performance.now(), a = _altitudeVoisin(n), h = _hauteurDuNiveau(n);
    const entre = _entreDe(n, a.dy, h);
    const v = { niveau: n, dy: a.dy, dessus: a.dessus, hauteur: h, galerie: null, mixte: null, plans: null,
      sig: sig + "|" + a.dy + "|" + h + "|" + _sigEntre(entre), entre: entre, plansCaches: _plansCaches(entre, h) };
    v.cle = _cleVoisin(v);
    v.scene = e.sceneNiveau;
    _purgerCachesNiveau(false);
    const m = e.cachesNiveau && e.cachesNiveau.voisins, g = m ? m.get(v.cle) : null;
    if (g) {
      // Tuiles déjà construites (cachées) : montrées par _gererVoisins, estompées par _estomperVoisins.
      m.delete(v.cle);
      v.galerie = g.galerie; v.mixte = g.mixte; v.pentes = g.pentes; v.tuiles = g.tuiles;
      e.cacheStats.touches++;
      e.cacheStats.voisinsRepris++;
    } else {
      const d = _collecter(n);
      if (e.rendu === "galerie") v.galerie = d.galerie = window.KtaGalerie.modele(n);
      if (e.rendu === "mixte") v.mixte = d.mixte = window.KtaGalerie.modele(n, true);
      // Galeries inclinées du voisin (structures le long d'elles, zones jonction qu'il dessine), vues de son niveau.
      v.pentes = _avecVoisin(v, null, function () { return _pentesDuNiveau(n, d.jonctions); });
      _horsZonesActives(d, v.pentes);
      _horsDebouchesActifs(d);
      const plan = d.roads.filter(function (r) { return r.type !== "itinerary"; });
      v.tuiles = _indexer(Object.assign({}, d, { roads: plan, points: [] }), e.sc, e.tuilesActives ? TUILE : 0);
      e.cacheStats.rates++;
    }
    // Mixte et structures : sol et plafond d'un seul tenant, comme ceux du niveau actif (en galerie, ceux des pièces).
    if (!v.galerie) {
      const M = _matsVoisins(a.dessus ? "haut" : "bas");
      v.plans = { sol: new THREE.Mesh(e.sol.geometry, M.sol), plafond: new THREE.Mesh(e.sol.geometry, M.plafond) };
      v.plans.sol.userData.voisin = v.plans.plafond.userData.voisin = n;
      e.scene.add(v.plans.sol, v.plans.plafond);
      const mode = _voisinEstompe(v);
      if (mode) { _estomperObjet(v.plans.sol, mode); _estomperObjet(v.plans.plafond, mode); }
    }
    v.ms = performance.now() - t0;
    return v;
  }

  // Voisins voulus (réglage, niveau de la scène) : gardés s'ils n'ont pas changé, sinon refaits. `tout` : tous refaits
  // (hauteur, 🧱 : _refaireTuiles). Appelé par _reindexer et _refaireTuiles ; les tuiles viennent ensuite (_gererVoisins).
  function _voisinsPreparer(tout) {
    const e = _e, voulus = _niveauxMontres(), sig = _sigVoisins(), gardes = [];
    // Réfection voulue (hauteur, 🧱, cartes) : rien de gardé ne resservira.
    _purgerCachesNiveau(tout);
    _majConduits();
    (e.voisins || []).forEach(function (v) {
      const a = voulus.indexOf(v.niveau) >= 0 ? _altitudeVoisin(v.niveau) : null;
      const hv = a ? _hauteurDuNiveau(v.niveau) : 0;
      if (!tout && a && v.sig === sig + "|" + a.dy + "|" + hv + "|" + _sigEntre(_entreDe(v.niveau, a.dy, hv))) {
        v.dessus = a.dessus;
        gardes.push(v);
      } else if (tout) _libererVoisin(v);
      else _garderVoisin(v);   // sa clé le refuse si les données ou l'altitude ont changé (et la purge le libère)
    });
    const mv = { neuf: 0, volumes: 0 };
    let tv = performance.now();
    voulus.forEach(function (n) {
      if (!gardes.some(function (v) { return v.niveau === n; })) gardes.push(_voisinNeuf(n, sig));
    });
    mv.neuf = performance.now() - tv;
    e.voisins = gardes;
    if (e.matsV) { _matsVoisins("haut"); _matsVoisins("bas"); }
    // Niveaux montrés changés (réglage, côté) : les tuiles du niveau actif portent les trous et coupes de l'union des
    // vides, refaites si leur contexte a changé (les voisins viennent ensuite, _gererVoisins).
    if (_majEntreActif()) {
      e.tuiles.forEach(_libererTuile);
      _razCompteurs();
      _gererTuiles(true);
      (e.volPassages || []).forEach(function (v) { if (v.genre === "pente") _libererVolume(v); });
      _gererVolumes();
    }
    tv = performance.now();
    gardes.forEach(_volumesVoisinAJour);
    mv.volumes = performance.now() - tv;
    e.mesVoisins = mv;
    // Puits ouverts d'un niveau du dessous (_puitsTraversants) : leur pied et les sols troués suivent les niveaux
    // montrés.
    const cleTrav = voulus.join(",");
    if (e.travSig !== undefined && e.travSig !== cleTrav) {
      e.volPassages = (e.volPassages || []).filter(function (q) {
        if (Number.isInteger(q.traverse)) _libererVolume(q);
        return !Number.isInteger(q.traverse);
      }).concat(_puitsTraversants());
      _gererVolumes();
    }
    e.travSig = cleTrav;
    _estomperVoisins();
    _bornerCachesNiveau();
    _majSolActif();   // voisin du dessous montré ou non, 🧱 changé (_refaireTuiles)   // côté changé (voisins gardés), originaux changés (🧱)
    e.sale = true;
  }

  // Tuile d'un voisin : la fonction du niveau actif, avec le modèle, la hauteur et les matériaux du voisin ; compteurs
  // de la scène (checkup) laissés à ceux du niveau actif.
  function _construireTuileVoisin(v, t) {
    const e = _e, M = _matsVoisins(v.dessus ? "haut" : "bas");
    const garde = { galerie: e.galerie, mixte: e.mixte, hauteur: e.hauteur, poiMasques: e.poiMasques,
      niveau: e.niveau, pentes: e.pentes, entre: e.entre, bitsPlans: e.bitsPlans, dyContexte: e.dyContexte,
      zonesDecoupees: e.zonesDecoupees, rideaux: e.rideaux, facesRemblais: e.facesRemblais,
      facesEboulis: e.facesEboulis, rubans: e.rubans, liseres: e.liseres, zonesTube: e.zonesTube,
      poiTube: e.poiTube, halos: e.halos, itiChevrons: e.itiChevrons };
    const mats = {};
    MATS_GABARIT.forEach(function (k) { mats[k] = e.mats[k]; e.mats[k] = M[k]; });
    e.galerie = v.galerie; e.mixte = v.mixte; e.hauteur = v.hauteur;
    e.niveau = v.niveau; e.pentes = v.pentes || []; e.entre = v.entre || []; e.bitsPlans = _bitsVoisin(v.dessus);
    e.dyContexte = v.dy;
    _razCompteurs();
    try {
      _construireTuile(t);
    } finally {
      MATS_GABARIT.forEach(function (k) { e.mats[k] = mats[k]; });
      Object.keys(garde).forEach(function (k) { e[k] = garde[k]; });
    }
    if (!t.obj) return;
    t.obj.position.y = v.dy;
    t.obj.userData.voisin = v.niveau;
    _masqueTransparence(v, t);
    const plafond = _plafondVoisinVu();
    t.obj.children.forEach(function (o) { if (o.userData.famille === "plafond") o.visible = plafond; });
    if (_voisinEstompe(v)) _estomperObjet(t.obj, _voisinEstompe(v));
  }

  // À chaque image (et `tout` pour une mesure) : tuiles des voisins à portée construites, seulement quand celles du
  // niveau actif sont toutes posées (e.construitesImage), montrées, cachées ou jetées comme les siennes.
  // e.voisinsReste : une tuile ou un volume d'un voisin à portée attend encore (la boucle revient à l'image suivante).
  function _gererVoisins(tout) {
    const e = _e;
    e.voisinsReste = false;
    if (!e.voisins || !e.voisins.length) return;
    const c = _centreScene(), rVue = _rayonScene(), rGarde = rVue + 2 * TUILE;
    const t0 = performance.now();
    let n = tout ? 0 : (e.construitesImage ? VOISINS_PAR_IMAGE : 0), reste = false;
    e.voisins.forEach(function (v) {
      const cache = _voisinCache(v);
      v.tuiles.forEach(function (t) {
        const d = _distTuile(t, c.x, c.z);
        if (d <= rVue && !cache) {
          if (!t.obj && (tout || n < VOISINS_PAR_IMAGE)) { _construireTuileVoisin(v, t); n++; }
          if (!t.obj) reste = true;
          if (t.obj && !t.obj.visible) { t.obj.visible = true; e.sale = true; }
        } else if (d > rGarde) {
          if (t.obj) { _libererTuile(t); e.sale = true; }
        } else if (t.obj && t.obj.visible) {
          t.obj.visible = false; e.sale = true;
        }
      });
      (v.volumes || []).forEach(function (vol) {
        const d = Math.max(0, Math.hypot(vol.cx - c.x, vol.cz - c.z) - vol.r);
        if (d <= rVue && !cache) {
          if (!vol.obj && (tout || n < VOISINS_PAR_IMAGE)) { _construireVolumeVoisin(v, vol); n++; }
          if (!vol.obj) reste = true;
          if (vol.obj && !vol.obj.visible) { vol.obj.visible = true; e.sale = true; }
        } else if (d > rGarde) {
          if (vol.obj) _libererVolume(vol);
        } else if (vol.obj && vol.obj.visible) {
          vol.obj.visible = false; e.sale = true;
        }
      });
    });
    e.voisinsReste = reste;
    e.msVoisins += performance.now() - t0;
  }

  // Vue changée (yeux / édition) : plafonds des voisins (cachés en vue d'édition), manière estompée (_estomperVoisins) ;
  // montrés ou cachés par _gererVoisins (_voisinCache).
  function _voisinsVue() {
    _estomperVoisins();
    _majVoiles();
    _gererVoisins(false);
  }

  // Sol et plafond d'un seul tenant des voisins (mixte, structures) : suivent le centre de la scène et la taille du
  // carré du niveau actif (_placerCamera).
  function _placerVoisins(c) {
    const e = _e, haut = e.vue === "plongee", solPlein = _maniereSol() === "plein";
    (e.voisins || []).forEach(function (v) {
      if (!v.plans) return;
      const vu = !(haut && v.dessus);
      v.plans.sol.position.set(c.x, v.dy, c.z);
      v.plans.plafond.position.set(c.x, v.dy + v.hauteur, c.z);
      v.plans.sol.scale.copy(e.sol.scale);
      v.plans.plafond.scale.copy(e.plafond.scale);
      const cache = v.plansCaches || {};
      v.plans.sol.visible = vu && (solPlein || v.dessus) && !cache.sol;
      v.plans.plafond.visible = vu && _plafondVoisinVu() && !cache.plafond;
    });
  }


  // ── Niveaux entremêlés et zones jonction (lot D du multi-niveau en 3D) ─────────────────────────────────────────
  // ⚠️ contrat (décision produit) : deux niveaux MONTRÉS qui occupent la même tranche de hauteur (écart négatif,
  // getNiveauVertical) suivent l'UNION DES VIDES : c'est ouvert dès que l'un des deux y a un vide ; une paroi, un sol ou
  // un plafond ne reste que là où les deux sont de la roche. Vide d'un niveau : ses pièces en galerie, ses pièces et ses
  // chambres en mixte, partout en structures (_videDe). Parois des tubes coupées dans la tranche commune là où l'autre
  // niveau a un vide derrière elles (_paroiEntre) ; sol et plafond troués par le gabarit au-dessus des pièces de l'autre
  // (_trousEntre, bits GABARIT) ; en structures, une surface prise dans la tranche de l'autre n'est pas dessinée
  // (_plansCaches). Les structures (piliers, murs, fronts) restent pleines : celles d'un autre niveau qui montent dans
  // notre tranche ARRÊTENT le pas (_niveauxQuiBloquent, _juger), quel que soit le réglage « Niveaux » (masquer ne retire
  // que le dessin) ; tout le reste suit le niveau actif. Plan sans écart négatif : rien ne change ici.
  // 🩸 Entre deux niveaux montrés autres que le niveau actif (« Tous »), seules les parois sont coupées : le gabarit n'a
  // qu'un bit par côté pour les sols et plafonds des voisins. En mixte, le sol d'un seul tenant n'est troué qu'au-dessus
  // des pièces (tubes) de l'autre niveau, pas de ses chambres (sans contour).
  // ⚠️ contrat (décision produit) : une zone jonction (KtaGalerie.penteDeZone : zone `pente` sur deux niveaux,
  // traversée par un tracé jonction) est une chambre dont le sol et le plafond suivent la pente de ce tracé, bout à bout
  // (_surPenteDe, la règle de la galerie inclinée), en mixte et en structures ; en galerie, le tracé reste la galerie
  // inclinée seule. Piliers, murs et fronts dessinés dans la zone, et murs et fronts le long d'un tracé jonction (à
  // ENTRE.longe m du bord de sa galerie inclinée), reposent sur le sol en pente et montent jusqu'au plafond en pente
  // (_structurePente). La zone est dessinée par le niveau actif s'il est l'un des siens (ses structures des deux niveaux
  // aussi), sinon par le voisin montré qui la porte : jamais en double. Dans la zone, la règle du pas est celle des
  // structures de ses deux niveaux (_bloqueEnZone) ; on la quitte par un bord seulement là où son sol est à moins de
  // PENTE.sortie de celui du niveau ; la scène change de niveau à mi-longueur du tracé, comme dans la galerie inclinée.
  const ENTRE = { eps: 1e-3, pas: 0.25, zoneFace: 0.5, fin: 1, longe: 1 };
  // Bits du gabarit (stencil) : bouches et trous du sol et du plafond du niveau actif (1, 2), sols et plafonds des
  // voisins du dessus (4, 8) et du dessous (16, 32), conduit dans la roche du dessus (64 : bouche d'un passage,
  // _sommetPlafond). Chaque matériau ne lit et n'écrit que ses bits.
  const GABARIT = { sol: 1, plafond: 2, vSolHaut: 4, vPlafHaut: 8, vSolBas: 16, vPlafBas: 32, conduit: 64,
    transparence: 128 };

  function _bitsVoisin(dessus) {
    return dessus ? { sol: GABARIT.vSolHaut, plafond: GABARIT.vPlafHaut }
      : { sol: GABARIT.vSolBas, plafond: GABARIT.vPlafBas };
  }

  // Vide du niveau n dans le rendu affiché → { m (modèle, null en structures), partout, mixte, vide(x, y px) }.
  function _videDe(n) {
    const e = _e, G = window.KtaGalerie;
    if (e.rendu === "structures" || !G) {
      return { m: null, partout: true, mixte: false, vide: function () { return true; } };
    }
    const mixte = e.rendu === "mixte", m = G.modele(n, mixte);
    if (!m || !m.pieces.length) return { m: null, partout: false, mixte: mixte, vide: function () { return false; } };
    return { m: m, partout: false, mixte: mixte, vide: mixte
      ? function (x, y) { return m.dedans(x, y) || m.enChambre(x, y); }
      : function (x, y) { return m.dedans(x, y); } };
  }

  // Vide du niveau n pour un sol abaissé qui débouche (contrat : DEBOUCHE) → { partout, vide(x, y px) }. Seul le
  // rendu galerie a de la roche hors de ses tubes : l'emprise de son modèle. Mixte et structures dessinent sol et
  // plafond sur tout le plan (les tubes du mixte sont des parois, pas un volume fermé) : vide partout, sauf dans les
  // structures, qui restent pleines (_structureDansTrou). Niveau sans aucun tracé (relevé en structures seules) :
  // pas de modèle, vide partout dans les trois rendus.
  function _videDebouche(n) {
    const e = _e, G = window.KtaGalerie, m = e.rendu === "galerie" && G ? G.modele(n) : null;
    if (!m || !m.pieces.length) return { partout: true, vide: function () { return true; } };
    return { partout: false, vide: function (x, y) { return m.dedans(x, y); } };
  }

  // Niveau actif et niveaux montrés : altitude de leur sol au-dessus de celui du niveau actif, hauteur, côté.
  function _montresAlt() {
    const e = _e;
    return [{ n: e.niveau, dy: 0, h: e.hauteur, actif: true }].concat(_niveauxMontres().map(function (n) {
      const a = _altitudeVoisin(n);
      return { n: n, dy: a.dy, h: _hauteurDuNiveau(n), dessus: a.dessus, actif: false };
    }));
  }

  // Niveaux montrés entremêlés avec le niveau n (sol à dyN au-dessus du niveau actif, hauteur hN) → [{ niveau, d (sol,
  // repère de n), h, y0, y1 (tranche commune, repère de n), V (_videDe), bits (trous de son sol et de son plafond faits
  // de nos pièces : tous depuis le niveau actif ; depuis un voisin, ceux du niveau actif seulement ; null sinon) }].
  function _entreDe(n, dyN, hN) {
    const e = _e, out = [];
    if (!Number.isInteger(n) || !window.KtaGalerie) return out;
    const actifN = n === e.niveau;
    _montresAlt().forEach(function (o) {
      if (o.n === n) return;
      const d = o.dy - dyN, y0 = Math.max(0, d), y1 = Math.min(hN, d + o.h);
      if (y1 - y0 <= ENTRE.eps) return;
      const bits = actifN ? _bitsVoisin(o.dessus) : o.actif ? { sol: GABARIT.sol, plafond: GABARIT.plafond } : null;
      out.push({ niveau: o.n, d: d, h: o.h, y0: y0, y1: y1, V: _videDe(o.n), bits: bits });
    });
    return out;
  }

  function _sigEntre(l) {
    return (l || []).map(function (o) { return o.niveau + ":" + o.d.toFixed(3) + ":" + o.h; }).join(",");
  }

  // Rendu structures : sol ou plafond du niveau (hauteur h) pris dans la tranche d'un niveau entremêlé → non dessiné.
  function _plansCaches(L, h) {
    const r = { sol: false, plafond: false };
    if (_e.rendu !== "structures") return r;
    (L || []).forEach(function (o) {
      if (o.d < -ENTRE.eps && o.d + o.h > ENTRE.eps) r.sol = true;
      if (o.d < h - ENTRE.eps && o.d + o.h > h + ENTRE.eps) r.plafond = true;
    });
    return r;
  }

  // Contexte du niveau actif relu (ouverture, niveau, hauteur, réglage « Niveaux ») → true s'il a changé.
  function _majEntreActif() {
    const e = _e, L = _entreDe(e.niveau, 0, e.hauteur);
    // Galeries inclinées du niveau : leurs trémies (_plansTremie, _zoneJonction) suivent les niveaux montrés.
    const tremie = !(e.pentes || []).length ? ""
      : _montresAlt().map(function (o) { return o.n + ":" + o.dy; }).join(",");
    // Débouchés du niveau (les siens, les empruntés) : leurs trous dans les plans des voisins suivent les niveaux
    // montrés (_masseSol).
    const deb = !(e.masses || []).some(function (m) { return !!m.debouche; }) ? ""
      : _montresAlt().map(function (o) { return o.n + ":" + o.dy; }).join(",");
    const sig = _sigEntre(L) + "|" + e.rendu + "|" + tremie + "|" + deb;
    e.entre = L;
    e.plansCaches = _plansCaches(L, e.hauteur);
    e.autresBloquent = _niveauxQuiBloquent();
    const change = e.entreSig !== undefined && e.entreSig !== sig;
    e.entreSig = sig;
    return change;
  }

  // Niveaux dont les structures arrêtent le pas au niveau actif : leur tranche [sol, plafond] recoupe la nôtre
  // (décision produit), montrés ou non. Rendu galerie : aucun (les structures n'y bloquent pas).
  function _niveauxQuiBloquent() {
    const e = _e, out = [];
    if (!Number.isInteger(e.niveau) || e.rendu === "galerie") return out;
    _niveauxEdition().forEach(function (n) {
      if (n === e.niveau) return;
      const a = _altitudeVoisin(n), y0 = Math.max(0, a.dy), y1 = Math.min(e.hauteur, a.dy + _hauteurDuNiveau(n));
      if (y1 - y0 > ENTRE.eps) out.push(n);
    });
    return out;
  }

  function _dansAnneauM(a, x, z) {
    let r = false;
    for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
      const p = a[i], q = a[j];
      if ((p[1] > z) !== (q[1] > z) && x < (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]) + p[0]) r = !r;
    }
    return r;
  }

  // Zone jonction de la galerie inclinée p sous (x, z m), ou null.
  function _zoneDePente(p, x, z) {
    const l = p.zones || [];
    for (let i = 0; i < l.length; i++) {
      const en = l[i];
      if (x >= en.x0 && x <= en.x1 && z >= en.z0 && z <= en.z1 && _dansAnneauM(en.ring, x, z)) return en;
    }
    return null;
  }

  // Zone jonction de la scène (contexte : e.pentes) sous (x, z m) → { p, en } | null.
  function _zoneSous(x, z) {
    const l = (_e && _e.pentes) || [];
    for (let i = 0; i < l.length; i++) {
      const en = _zoneDePente(l[i], x, z);
      if (en) return { p: l[i], en: en };
    }
    return null;
  }

  // Galerie inclinée dont la zone jonction est z (KtaGalerie.memeObjet : copie d'un calque comprise), ou null.
  function _penteDeLaZone(z) {
    const l = (_e && _e.pentes) || [];
    for (let i = 0; i < l.length; i++) {
      if ((l[i].zones || []).some(function (en) { return window.KtaGalerie.memeObjet(en.z, z); })) return l[i];
    }
    return null;
  }

  // Une zone jonction qui touche le niveau actif est dessinée par lui (contrat ci-dessus).
  function _zoneDuNiveauActif(z) {
    const N = _e.niveau;
    return Number.isInteger(N) && typeof window.ktaNiveauxObjet === "function" &&
      window.ktaNiveauxObjet(z).indexOf(N) >= 0;
  }

  function _centreM(pts, sc) {
    let x = 0, z = 0, n = 0;
    pts.forEach(function (q) { if (q && Number.isFinite(q.x)) { x += q.x / sc; z += q.y / sc; n++; } });
    return n ? [x / n, z / n] : [Number.NaN, Number.NaN];
  }

  // Galerie inclinée dont la pente porte la structure s (contrat ci-dessus), ou null.
  function _structurePente(s) {
    const e = _e, l = e.pentes || [];
    if (!l.length || !Array.isArray(s.points)) return null;
    const c = _centreM(s.points, e.sc), z = _zoneSous(c[0], c[1]);
    if (z) return z.p;
    if (!_estLigne(s.type) && !_estMur(s.type)) return null;
    for (let i = 0; i < l.length; i++) {
      const p = l[i], b = ENTRE.longe;
      if (c[0] < p.x0 - b || c[0] > p.x1 + b || c[1] < p.z0 - b || c[1] > p.z1 + b) continue;
      const longe = s.points.every(function (q) {
        if (!q || !Number.isFinite(q.x)) return true;
        const r = _surPenteDe(p, q.x / e.sc, q.y / e.sc);
        return r.lat <= r.demi + ENTRE.longe;
      });
      const m = _surPenteDe(p, c[0], c[1]);
      if (longe && m.s > 1e-3 && m.s < p.tot - 1e-3) return p;
    }
    return null;
  }

  // Contour (m) aux côtés coupés à `max` m au plus (les faces suivent la pente).
  function _anneauFin(ring, max) {
    const out = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / max));
      for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
    }
    return out;
  }

  // Sommets du lot posés depuis `debut` relevés sur la pente p : y = 0 → sol en pente, y = h → plafond en pente
  // (proportionnel entre les deux). Relevé du checkup : emprise verticale dans e.structPente sous `cle`.
  function _releverPente(lot, debut, p, h, cle) {
    let y0 = Infinity, y1 = -Infinity;
    for (let i = debut; i < lot.p.length; i += 3) {
      const q = _surPenteDe(p, lot.p[i], lot.p[i + 2]), y = lot.p[i + 1];
      lot.p[i + 1] = q.dy + y * (q.plafond - q.dy) / h;
      y0 = Math.min(y0, lot.p[i + 1]); y1 = Math.max(y1, lot.p[i + 1]);
    }
    if (cle && _e.structPente && Number.isFinite(y0)) {
      const dy = _e.dyContexte || 0;
      _e.structPente.set(cle, { yMin: +(y0 + dy).toFixed(3), yMax: +(y1 + dy).toFixed(3), autre: p.autre });
    }
  }

  // Structure s posée sur la pente p (piliers, murs, fronts) : la forme plate, contour affiné, puis relevée.
  function _structureSurPente(lot, s, p, hs, col, m) {
    const e = _e, debut = lot.p.length;
    if (_estLigne(s.type)) {
      const p0 = s.points[0];
      let parcouru = m && p0 ? ((p0.x / e.sc * 0.37 + p0.y / e.sc * 0.61) % m + m) % m : 0;
      _pavesLigne(s.points, e.sc, _epaisseurLigne(s.type)).forEach(function (q) {
        _prisme(lot, _anneauFin(q.ring, ENTRE.fin), 0, hs, col, true, m, m ? parcouru : undefined);
        parcouru += q.l;
      });
    } else {
      _prisme(lot, _anneauFin(_anneau(s.points, e.sc), ENTRE.fin), 0, hs, col, true, m);
    }
    _releverPente(lot, debut, p, e.hauteur, s.uid || null);
  }

  // ⚠️ contrat (décision produit) : une structure (pilier, mur, front) qui n'est pas posée sur la pente mais déborde
  // sur une zone jonction n'est jamais suspendue dans la trémie, ni par sa base ni par son sommet. La part de son
  // emprise dans la zone :
  // - descend de sa base (sol de son niveau, 0 du contexte) jusqu'à l'appui : le plafond de la zone s'il passe sous la
  //   base (la roche qui porte), sinon son sol (la base serait dans le vide de la zone) ; rien là où le sol de la zone
  //   est déjà au-dessus de la base ;
  // - monte de son sommet (hs) jusqu'au plafond de la zone là où le sommet est dans le vide de la zone (sol de la zone
  //   dessous, plafond dessus) ; un mur comme un pilier (en vue d'édition, ramené par _echelleMurs).
  // Faces latérales seules, coupées aux bords de la zone : au-delà, c'est la roche (un prolongement hors de la zone
  // sortirait du sol ou du plafond, dans la tranche d'un niveau entremêlé). Repère du contexte (e.pentes : celles du
  // voisin dans sa tuile), même lot, couleur et motif que la structure.
  function _structureSurTremie(lot, s, hs, col, m) {
    const e = _e, l = (e.pentes || []).filter(function (p) { return p.zones && p.zones.length; });
    if (!l.length || !Array.isArray(s.points) || s.points.length < 2) return;
    let pieces;
    if (_estLigne(s.type)) {
      const p0 = s.points[0];
      let u = m && p0 ? ((p0.x / e.sc * 0.37 + p0.y / e.sc * 0.61) % m + m) % m : 0;
      pieces = _pavesLigne(s.points, e.sc, _epaisseurLigne(s.type)).map(function (q) {
        const o = { ring: q.ring, u0: u };
        u += q.l;
        return o;
      });
    } else {
      const ring = _anneau(s.points, e.sc);
      if (ring.length < 3) return;
      pieces = [{ ring: ring, u0: m ? _origineMotif(ring, m) : 0 }];
    }
    pieces.forEach(function (pc) {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      pc.ring.forEach(function (q) {
        x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]);
      });
      l.forEach(function (p) {
        p.zones.forEach(function (en) {
          if (en.x1 < x0 || en.x0 > x1 || en.z1 < z0 || en.z0 > z1) return;
          _prolongerDansZone(lot, pc.ring, pc.u0, p, en, hs, col, m);
        });
      });
    });
  }

  // Faces du pied et de la tête de la structure de contour `ring` (sens positif, comme _prisme ; sommet à hs) dans la
  // zone `en` de la pente p : chaque côté coupé aux bords de la zone, tous les ENTRE.pas m (sol et plafond suivent la
  // pente) et là où l'une des bornes change de règle (plafond de la zone qui passe la base ou le sommet, sol de la
  // zone qui passe le sommet) : chaque morceau garde la règle de son milieu.
  function _prolongerDansZone(lot, ring, u0, p, en, hs, col, m) {
    const g = _e.hauteur - hs, eps = ENTRE.eps;
    const bornes = [function (r) { return r.plafond - eps; }, function (r) { return r.plafond - g - hs; },
      function (r) { return hs - r.dy; }];
    let s = u0;
    for (let i = 0; i < ring.length; i++) {
      const P = ring[i], Q = ring[(i + 1) % ring.length], dx = Q[0] - P[0], dz = Q[1] - P[1], l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      const ts = [0, 1], a = en.ring;
      for (let k = 0, j = a.length - 1; k < a.length; j = k++) {
        const ex = a[k][0] - a[j][0], ez = a[k][1] - a[j][1], den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-12) continue;
        const t = ((a[j][0] - P[0]) * ez - (a[j][1] - P[1]) * ex) / den;
        const u = ((a[j][0] - P[0]) * dz - (a[j][1] - P[1]) * dx) / den;
        if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
      }
      for (let d = ENTRE.pas; d < l; d += ENTRE.pas) ts.push(d / l);
      ts.sort(function (x, y) { return x - y; });
      const pt = function (t) { return [P[0] + dx * t, P[1] + dz * t]; };
      const R = function (t) { const q = pt(t); return _surPenteDe(p, q[0], q[1]); };
      const morceaux = [];
      for (let k = 0; k + 1 < ts.length; k++) {
        const ta = ts[k], tb = ts[k + 1];
        if ((tb - ta) * l < 1e-6) continue;
        const ra = R(ta), rb = R(tb), coupes = [ta];
        bornes.forEach(function (f) {
          const fa = f(ra), fb = f(rb);
          if ((fa > 0) !== (fb > 0)) coupes.push(ta + (tb - ta) * fa / (fa - fb));
        });
        coupes.sort(function (x, y) { return x - y; }).push(tb);
        for (let c = 0; c + 1 < coupes.length; c++) morceaux.push([coupes[c], coupes[c + 1]]);
      }
      const n = [dz / l, 0, -dx / l];
      const quad = function (A, B, ya0, yb0, ya1, yb1, sa, sb) {
        lot.quad([A[0], ya0, A[1]], [B[0], yb0, B[1]], [B[0], yb1, B[1]], [A[0], ya1, A[1]], n, col,
          m ? [sa / m, ya0 / m, sb / m, yb0 / m, sb / m, yb1 / m, sa / m, ya1 / m] : undefined);
      };
      morceaux.forEach(function (mc) {
        const ta = mc[0], tb = mc[1], tm = (ta + tb) / 2, M = pt(tm);
        if ((tb - ta) * l < 1e-6 || !_dansAnneauM(a, M[0], M[1])) return;
        // Règle du milieu du morceau, valeurs à ses bouts (un saut de règle tombe sur une borne).
        const rm = R(tm), ra = R(ta), rb = R(tb), A = pt(ta), B = pt(tb), sa = s + ta * l, sb = s + tb * l;
        const appui = function (r) { return rm.plafond > eps ? Math.min(r.dy, 0) : Math.min(r.plafond, 0); };
        const ya = appui(ra), yb = appui(rb);
        if (ya < -eps || yb < -eps) quad(A, B, ya, yb, 0, 0, sa, sb);
        if (rm.dy < hs && rm.plafond - g > hs) {
          const ha = Math.max(hs, ra.plafond - g), hb = Math.max(hs, rb.plafond - g);
          if (ha > hs + eps || hb > hs + eps) quad(A, B, hs, hs, ha, hb, sa, sb);
        }
      });
      s += l;
    }
  }

  // Triangles (m) d'un contour, coupés au côté le plus long jusqu'à `max` m (le sol en pente reste fidèle à la
  // projection sur un tracé coudé ; sur un tracé droit, la pente est plane et aucune couture ne s'ouvre).
  function _trianglesFins(ring, max) {
    const v2 = ring.map(function (q) { return new THREE.Vector2(q[0], q[1]); }), out = [];
    let tris;
    try { tris = THREE.ShapeUtils.triangulateShape(v2, []); } catch (err) { return out; }
    const d = function (a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    const mi = function (a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    const couper = function (a, b, c, prof) {
      const ab = d(a, b), bc = d(b, c), ca = d(c, a), lm = Math.max(ab, bc, ca);
      if (lm <= max || prof > 14) { out.push([a, b, c]); return; }
      if (lm === ab) { const m = mi(a, b); couper(a, m, c, prof + 1); couper(m, b, c, prof + 1); }
      else if (lm === bc) { const m = mi(b, c); couper(a, b, m, prof + 1); couper(a, m, c, prof + 1); }
      else { const m = mi(c, a); couper(a, b, m, prof + 1); couper(m, b, c, prof + 1); }
    };
    tris.forEach(function (t) { couper(ring[t[0]], ring[t[1]], ring[t[2]], 0); });
    return out;
  }

  function _platFan(lot, ring, y) {
    for (let i = 1; i + 1 < ring.length; i++) {
      lot.tri([ring[0][0], y, ring[0][1]], [ring[i][0], y, ring[i][1]], [ring[i + 1][0], y, ring[i + 1][1]],
        [0, 1, 0], BLANC);
    }
  }

  // Trous (lots par bit) du sol et du plafond des niveaux entremêlés (contexte e.entre) au-dessus de nos pièces
  // `idx` du modèle m, dans notre tranche [0, h].
  function _trousEntre(trous, m, idx, h) {
    const e = _e, L = e.entre;
    if (!L || !L.length || !m) return;
    L.forEach(function (o) {
      if (!o.bits) return;
      [[o.d, o.bits.sol], [o.d + o.h, o.bits.plafond]].forEach(function (q) {
        if (!(q[0] > ENTRE.eps && q[0] < h - ENTRE.eps)) return;
        const lot = trous[q[1]] || (trous[q[1]] = new Lot());
        idx.forEach(function (i) { _platFan(lot, _metres(m.pieces[i].pts, e.sc), q[0]); });
      });
    });
  }

  function _matTrou(bit) {
    const e = _e;
    if (bit === GABARIT.sol) return e.mats.boucheSol;
    if (bit === GABARIT.plafond) return e.mats.bouchePlafond;
    if (!e.matsTrous) e.matsTrous = {};
    let m = e.matsTrous[bit];
    if (!m) {
      m = e.matsTrous[bit] = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false,
        side: THREE.DoubleSide, stencilWrite: true, stencilRef: bit, stencilWriteMask: bit,
        stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
    }
    return m;
  }

  // Maillages des trous dans le groupe d'une tuile (dessinés avant tout, sans couleur ni profondeur).
  function _ajouterTrous(groupe, trous) {
    Object.keys(trous).forEach(function (b) {
      const g = trous[b].geometrie();
      if (!g) return;
      const me = new THREE.Mesh(g, _matTrou(Number(b)));
      me.renderOrder = -1;
      me.matrixAutoUpdate = false;
      me.userData.famille = "trou";
      groupe.add(me);
    });
  }

  // Paroi de tube (m) du sol au plafond h, sans ses morceaux pris dans la tranche d'un niveau entremêlé là où il a un
  // vide derrière elle, ni ceux posés dans une zone jonction (sa chambre en pente la remplace). `out` : morceaux
  // dessinés [x0, z0, x1, z1, y0, y1] (relevé du checkup).
  function _paroiEntre(lot, x0, z0, x1, z1, h, col, out) {
    const e = _e, L = e.entre || [], C = _conduitsTraversant();
    const zones = !e.galerie && (e.pentes || []).some(function (p) { return p.zones && p.zones.length; });
    if (!L.length && !zones && !C.length) {
      _paroiY(lot, [x0, z0], [x1, z1], 0, h, col);
      if (out) out.push([x0, z0, x1, z1, 0, h]);
      return;
    }
    const sc = e.sc, dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz);
    if (l < 1e-6) return;
    const ts = [0, 1];
    const couper = function (ax, az, bx, bz) {
      const ex = bx - ax, ez = bz - az, den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-12) return;
      const t = ((ax - x0) * ez - (az - z0) * ex) / den, u = ((ax - x0) * dz - (az - z0) * dx) / den;
      if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
    };
    const bx0 = Math.min(x0, x1) * sc - 1, bx1 = Math.max(x0, x1) * sc + 1;
    const bz0 = Math.min(z0, z1) * sc - 1, bz1 = Math.max(z0, z1) * sc + 1;
    L.forEach(function (o) {
      if (!o.V.m) return;
      o.V.m.piecesPres(bx0, bz0, bx1, bz1).forEach(function (i) {
        const Q = o.V.m.pieces[i].pts;
        for (let k = 0, j = Q.length - 1; k < Q.length; j = k++) {
          couper(Q[j][0] / sc, Q[j][1] / sc, Q[k][0] / sc, Q[k][1] / sc);
        }
      });
      if (o.V.mixte) { for (let s = ENTRE.pas; s < l; s += ENTRE.pas) ts.push(s / l); }
    });
    if (zones) {
      e.pentes.forEach(function (p) {
        p.zones.forEach(function (en) {
          const a = en.ring;
          for (let k = 0, j = a.length - 1; k < a.length; j = k++) couper(a[j][0], a[j][1], a[k][0], a[k][1]);
        });
      });
    }
    C.forEach(function (c) {
      const a = c.ring;
      for (let k = 0, j = a.length - 1; k < a.length; j = k++) couper(a[j][0], a[j][1], a[k][0], a[k][1]);
    });
    ts.sort(function (a, b) { return a - b; });
    const ox = dz / l * 0.02, oz = -dx / l * 0.02;   // vers l'extérieur de la galerie (paroi : intérieur à gauche)
    let prec = null;
    const poser = function (m) {
      m.garde.forEach(function (g) {
        _paroiY(lot, [x0 + dx * m.t0, z0 + dz * m.t0], [x0 + dx * m.t1, z0 + dz * m.t1], g[0], g[1], col);
        if (out) out.push([x0 + dx * m.t0, z0 + dz * m.t0, x0 + dx * m.t1, z0 + dz * m.t1, g[0], g[1]]);
      });
    };
    for (let i = 0; i + 1 < ts.length; i++) {
      const t0 = ts[i], t1 = ts[i + 1];
      if ((t1 - t0) * l < 1e-6) continue;
      const tm = (t0 + t1) / 2, mx = x0 + dx * tm, mz = z0 + dz * tm;
      let garde = zones && _zoneSous(mx, mz) ? [] : [[0, h]];
      L.forEach(function (o) {
        if (!garde.length || !(o.V.partout || o.V.vide((mx + ox) * sc, (mz + oz) * sc))) return;
        const r = [];
        garde.forEach(function (g) {
          if (o.y0 > g[0] + ENTRE.eps) r.push([g[0], Math.min(g[1], o.y0)]);
          if (o.y1 < g[1] - ENTRE.eps) r.push([Math.max(g[0], o.y1), g[1]]);
        });
        garde = r.filter(function (g) { return g[1] - g[0] > ENTRE.eps; });
        e.paroisCoupees = (e.paroisCoupees || 0) + 1;
      });
      // Dans l'emprise d'un conduit qui traverse la tranche (_conduitsTraversant) : rien sur sa hauteur.
      C.forEach(function (c) {
        if (!garde.length || !_dansRing(c.ring, mx, mz)) return;
        const r = [];
        garde.forEach(function (g) {
          if (c.y0 > g[0] + ENTRE.eps) r.push([g[0], Math.min(g[1], c.y0)]);
          if (c.y1 < g[1] - ENTRE.eps) r.push([Math.max(g[0], c.y1), g[1]]);
        });
        garde = r.filter(function (g) { return g[1] - g[0] > ENTRE.eps; });
      });
      const cle = JSON.stringify(garde);
      if (prec && prec.cle === cle && Math.abs(prec.t1 - t0) < 1e-9) { prec.t1 = t1; continue; }
      if (prec) poser(prec);
      prec = { t0: t0, t1: t1, garde: garde, cle: cle };
    }
    if (prec) poser(prec);
  }

  // Matériaux du sol et du plafond d'une zone jonction : ceux des pièces des galeries, sans gabarit (le trou du sol
  // du niveau, posé sur la zone, ne doit pas trouer son sol en pente vu à travers lui).
  function _matsPente() {
    const e = _e;
    if (!e.matsPente) {
      e.matsPente = { sol: e.mats.solGalerie.clone(), plafond: e.mats.plafondGalerie.clone(),
        solMasse: e.mats.solGalerie.clone() };
      ["sol", "plafond", "solMasse"].forEach(function (k) {
        e.matsPente[k].stencilWrite = false;
        e.matsPente[k].stencilFunc = THREE.AlwaysStencilFunc;
        e.matsPente[k].side = THREE.DoubleSide;
      });
    }
    [["sol", "solGalerie"], ["plafond", "plafondGalerie"]].forEach(function (q) {
      const a = e.mats[q[1]], b = e.matsPente[q[0]];
      _suivreCartes(b, a);
    });
    // Dessus d'un remblai (_masseSol) : la carte du sol des galeries, couleur assombrie ; refait seulement si la carte
    // ou la couleur du sol a changé (needsUpdate recompile le matériau).
    const sm = e.matsPente.solMasse, sg = e.mats.solGalerie;
    const sombre = sg.color.clone().multiplyScalar(MASSE_SOL_SOMBRE);
    if (sm.map !== sg.map || sm.normalMap !== sg.normalMap || !sm.color.equals(sombre)) {
      sm.map = sg.map; sm.normalMap = sg.normalMap; sm.color.copy(sombre); sm.needsUpdate = true;
    }
    return e.matsPente;
  }

  // Intervalles [y0, y1] (triés, disjoints) présents dans un seul des deux ensembles.
  function _xorIntervalles(A, B) {
    const bornes = [];
    A.concat(B).forEach(function (g) { if (g[1] - g[0] > ENTRE.eps) bornes.push(g[0], g[1]); });
    bornes.sort(function (a, b) { return a - b; });
    const dans = function (L, y) { return L.some(function (g) { return y > g[0] && y < g[1]; }); };
    const out = [];
    for (let i = 0; i + 1 < bornes.length; i++) {
      const a = bornes[i], b = bornes[i + 1];
      if (b - a <= ENTRE.eps) continue;
      const m = (a + b) / 2;
      if (dans(A, m) === dans(B, m)) continue;
      const der = out[out.length - 1];
      if (der && Math.abs(der[1] - a) <= ENTRE.eps) der[1] = b; else out.push([a, b]);
    }
    return out;
  }

  // Zone jonction z sur la pente p, dans les lots L de la tuile (contrat ci-dessus) : sol et plafond en pente
  // (triangles fins, sommets projetés sur le tracé), faces du bord là où un seul côté est vide (dedans [sol, plafond] ;
  // dehors, la tranche de chacun des deux niveaux de la pente là où il a un vide), trous du sol et du plafond d'un seul
  // tenant du niveau (bits du contexte) et, au niveau actif, de ceux des voisins pris dans sa hauteur.
  function _zoneJonction(z, p, L) {
    const e = _e, ring = _anneau(z.points, e.sc), h = e.hauteur, g = SOL.m;
    if (ring.length < 3) return;
    let fmin = Infinity, cmax = -Infinity;
    const haut = function (q) {
      const r = _surPenteDe(p, q[0], q[1]);
      fmin = Math.min(fmin, r.dy); cmax = Math.max(cmax, r.plafond);
      return r;
    };
    _trianglesFins(ring, ENTRE.fin).forEach(function (t) {
      const r = t.map(haut);
      const P = function (k, y) { return [t[k][0], y, t[k][1]]; };
      const uv = [t[0][0] / g, t[0][1] / g, t[1][0] / g, t[1][1] / g, t[2][0] / g, t[2][1] / g];
      L.solPente.tri(P(0, r[0].dy), P(1, r[1].dy), P(2, r[2].dy), [0, 1, 0], BLANC, uv);
      L.plafondPente.tri(P(0, r[0].plafond), P(1, r[1].plafond), P(2, r[2].plafond), [0, -1, 0], BLANC, uv);
    });
    const Vici = _videDe(e.niveau), Vautre = _videDe(p.autre);
    const dehors = function (x, zz) {
      const l = [], q = _surPenteDe(p, x, zz);
      if (Vici.partout || Vici.vide(x * e.sc, zz * e.sc)) l.push([0, h]);
      if (Vautre.partout || Vautre.vide(x * e.sc, zz * e.sc)) l.push([p.dY, p.dY + p.hB]);
      if (q.lat <= q.demi) l.push([q.dy, q.plafond]);   // la galerie inclinée continue hors de la zone
      l.sort(function (a, b) { return a[0] - b[0]; });
      const u = [];
      l.forEach(function (q) {
        const der = u[u.length - 1];
        if (der && q[0] <= der[1]) der[1] = Math.max(der[1], q[1]); else u.push(q.slice());
      });
      return u;
    };
    const fin = _anneauFin(ring, ENTRE.zoneFace);
    for (let i = 0; i < fin.length; i++) {
      const A = fin[i], B = fin[(i + 1) % fin.length], dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      const ox = dz / l * 0.02, oz = -dx / l * 0.02;   // vers l'extérieur (contour de sens positif)
      const ra = haut(A), rb = haut(B);
      const xa = _xorIntervalles([[ra.dy, ra.plafond]], dehors(A[0] + ox, A[1] + oz));
      const xb = _xorIntervalles([[rb.dy, rb.plafond]], dehors(B[0] + ox, B[1] + oz));
      if (xa.length === xb.length) {
        for (let k = 0; k < xa.length; k++) _paroiPente(L.parois, A, B, xa[k][0], xa[k][1], xb[k][0], xb[k][1]);
      } else {
        const M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], rm = haut(M);
        _xorIntervalles([[rm.dy, rm.plafond]], dehors(M[0] + ox, M[1] + oz)).forEach(function (q) {
          _paroiPente(L.parois, A, B, q[0], q[1], q[0], q[1]);
        });
      }
    }
    const trou = function (bit, y) { _dessus(L.trous[bit] || (L.trous[bit] = new Lot()), ring, y, BLANC); };
    const bits = e.bitsPlans || { sol: GABARIT.sol, plafond: GABARIT.plafond };
    trou(bits.sol, 0);
    trou(bits.plafond, h);
    // 🩸 Voisins lus à leur source (_montresAlt), jamais e.voisins : les tuiles du niveau actif sont construites AVANT
    // _voisinsPreparer (_reindexer) ; à l'ouverture e.voisins est vide, après une galerie inclinée ce sont ceux de
    // l'ancien niveau, et le sol du niveau d'arrivée passait en travers de la zone pendant la montée.
    if (!e.dyContexte) {
      _montresAlt().forEach(function (v) {
        if (v.actif) return;
        const b = _bitsVoisin(v.dessus), ys = v.dy + v.h;
        if (v.dy > fmin + ENTRE.eps && v.dy < cmax - ENTRE.eps) trou(b.sol, v.dy);
        if (ys > fmin + ENTRE.eps && ys < cmax - ENTRE.eps) trou(b.plafond, ys);
      });
    }
    e.zonesPente = (e.zonesPente || 0) + 1;
  }

  // Structures des autres niveaux des zones jonction du niveau, dans ces zones : dessinées et bloquantes avec lui
  // (contrat ci-dessus). Filtres de la carte appliqués (_montre).
  function _structuresEmpruntees(niveau, pentes) {
    const e = _e, out = [];
    if (!pentes.some(function (p) { return p.zones.length; })) return out;
    _filtrer(_tab(window.getStructures), _tab(window.getAllEmbeddedStructures), "structTypes", function (o) {
      return o.type;
    }).filter(_horsTrace).forEach(function (s) {
      if (!s || !Array.isArray(s.points) || s.type === "arc") return;
      const lvl = Number.isInteger(s.level) ? s.level : 0;
      if (lvl === niveau) return;
      const c = _centreM(s.points, e.sc);
      if (pentes.some(function (p) { return p.autre === lvl && !!_zoneDePente(p, c[0], c[1]); })) out.push(s);
    });
    return out;
  }

  // Voisin : sans les zones jonction ni les structures que le niveau actif dessine déjà (contrat ci-dessus).
  function _horsZonesActives(d, pentes) {
    const e = _e, G = window.KtaGalerie;
    d.zones = d.zones.filter(function (z) {
      return !(G.estZoneJonction(z) && _zoneDuNiveauActif(z) && G.penteDeZone(z));
    });
    d.structures = d.structures.filter(function (s) {
      const c = _centreM(s.points, e.sc);
      return !pentes.some(function (p) {
        const en = _zoneDePente(p, c[0], c[1]);
        return !!en && _zoneDuNiveauActif(en.z);
      });
    });
  }

  // Règle du pas dans une zone jonction : structures des deux niveaux de la pente et zones qui bouchent (pas de
  // paroi de tube : on n'est plus au sol du niveau). → -1 (couloir coupé) ou rayons bloqués à l'arrivée.
  function _bloqueEnZone(x0, y0, x1, y1, ux, uy, autre) {
    const e = _e, r = RAYON_CORPS * e.sc, fx = x1 + ux * r, fy = y1 + uy * r, segs = [];
    if (x1 !== x0 || y1 !== y0) {
      for (let i = 0; i < RAILS.length; i++) {
        const ox = -uy * r * RAILS[i], oy = ux * r * RAILS[i];
        segs.push([x0 + ox, y0 + oy, fx + ox, fy + oy]);
      }
    }
    const nRails = segs.length;
    _rayons(segs, x1, y1, r);
    const n = _niveauPas(), S = window.ktaSegmentsBloquesParStructure;
    const z = window.KtaGalerie.zonesBloquent(segs, n, { x: x0, y: y0 }, e.rendu);
    const a = typeof S === "function" ? S(segs, n, true) : [], b = typeof S === "function" ? S(segs, autre, true) : [];
    let k = 0;
    for (let i = 0; i < segs.length; i++) {
      if (!(z[i] || a[i] || b[i])) continue;
      if (i < nRails) return -1;
      k++;
    }
    return k;
  }

  // Règle du pas dans un sol abaissé qui débouche, au niveau de la zone (contrat : DEBOUCHE), pour un pas qui en
  // part ou y arrive : son contour entier est un vide (pas de paroi de tube), seules arrêtent les structures du
  // niveau de la scène, celles du niveau du dessous qui montent par le trou (_monteIci) et les zones qui bouchent ;
  // une arrivée hors du contour doit être dans un vide du niveau de la scène (_videDebouche), jamais dans la roche.
  // → -1 (couloir coupé, arrivée dans la roche ou hors plan) ou rayons bloqués à l'arrivée.
  function _bloqueDebouche(x0, y0, x1, y1, ux, uy) {
    const e = _e, r = RAYON_CORPS * e.sc, fx = x1 + ux * r, fy = y1 + uy * r, segs = [];
    const pc = window.PLAN_CONFIG && window.PLAN_CONFIG.plan;
    if (pc && (fx < 0 || fy < 0 || fx > pc.imageWidth || fy > pc.imageHeight)) return -1;
    const m1 = _dansDebouche(x1 / e.sc, y1 / e.sc), md = m1 || _dansDebouche(x0 / e.sc, y0 / e.sc);
    if (!m1) {
      const V = _videDebouche(e.niveau);
      if (!V.partout && !V.vide(x1, y1)) return -1;
    }
    if (x1 !== x0 || y1 !== y0) {
      for (let i = 0; i < RAILS.length; i++) {
        const ox = -uy * r * RAILS[i], oy = ux * r * RAILS[i];
        segs.push([x0 + ox, y0 + oy, fx + ox, fy + oy]);
      }
    }
    const nRails = segs.length;
    _rayons(segs, x1, y1, r);
    const n = _niveauPas(), S = window.ktaSegmentsBloquesParStructure;
    const z = window.KtaGalerie.zonesBloquent(segs, n, { x: x0, y: y0 }, e.rendu);
    const a = e.galerie || typeof S !== "function" ? [] : S(segs, n, true);
    const b = e.galerie || typeof S !== "function" || !md ? [] : S(segs, md.debouche.dessous, true, _monteIci);
    let k = 0;
    for (let i = 0; i < segs.length; i++) {
      if (!(z[i] || a[i] || b[i])) continue;
      if (i < nRails) return -1;
      k++;
    }
    return k;
  }

  // Altitude du sol et du plafond (m, repère du niveau de la scène) au point (x, y px) : galerie inclinée ou zone
  // jonction, sinon 0 et la hauteur du niveau (checkup).
  function altitude(x, y) {
    if (!_e) return null;
    const e = _e, q = _surPente(x / e.sc, y / e.sc, 0);
    return { sol: q ? +q.dy.toFixed(3) : 0, plafond: q ? +q.plafond.toFixed(3) : e.hauteur, zone: !!(q && q.zone),
      pente: !!q, t: q ? +q.t.toFixed(4) : null };
  }

  // Relevé (checkup) : ce qu'on VOIT le long d'un rayon parti de (x, y px ; y0 m, repère du niveau de la scène) vers
  // `dir` [dx, dy, dz] (vers le haut par défaut) → { vu: { y, dist, mat, voisin } | null, faces : les 6 premières }.
  // Le gabarit est rejoué : une bouche ou un trou traversé par le rayon masque, sur lui, les matériaux qui testent son
  // bit (c'est ce que fait l'écran pour le pixel de ce rayon) ; une face tournée du mauvais côté ne compte pas.
  function rayon(x, y, y0, dir) {
    if (!_e) return null;
    const e = _e, d = dir || [0, 1, 0], mailles = [];
    e.scene.traverse(function (o) { if (o.isMesh && _montreDansScene(o)) mailles.push(o); });
    const r = new THREE.Raycaster(new THREE.Vector3(x / e.sc, y0, y / e.sc),
      new THREE.Vector3(d[0], d[1], d[2]).normalize(), 0, 400);
    const hits = r.intersectObjects(mailles, false);
    const nomMat = function (m) {
      let n = null;
      Object.keys(e.mats).forEach(function (k) { if (e.mats[k] === m) n = k; });
      Object.keys(e.matsV || {}).forEach(function (c) {
        Object.keys(e.matsV[c]).forEach(function (k) { if (e.matsV[c][k] === m) n = k + ":" + c; });
      });
      return n;
    };
    let bits = 0;
    hits.forEach(function (h) {
      const m = h.object.material;
      if (m.stencilWrite && m.stencilFunc === THREE.AlwaysStencilFunc) bits |= m.stencilRef;
    });
    const faces = hits.filter(function (h) {
      const m = h.object.material;
      if (m.colorWrite === false) return false;
      if (!m.stencilWrite) return true;
      if (m.stencilFunc === THREE.NotEqualStencilFunc) return !(bits & m.stencilFuncMask & m.stencilRef);
      if (m.stencilFunc === THREE.EqualStencilFunc) return (bits & m.stencilFuncMask) === m.stencilRef;
      return true;
    }).map(function (h) {
      let v = null;
      for (let q = h.object; q && v === null; q = q.parent) if (q.userData.voisin !== undefined) v = q.userData.voisin;
      return { y: +h.point.y.toFixed(3), dist: +h.distance.toFixed(3), mat: nomMat(h.object.material),
        famille: h.object.userData.famille || null, voisin: v };
    });
    return { vu: faces[0] || null, faces: faces.slice(0, 6), bits: bits };
  }

  // Relevé (checkup) : contexte entremêlé, parois dessinées (repère du niveau actif, voisins décalés de leur
  // altitude), trous, plans cachés, structures posées sur une pente.
  function entremeles() {
    if (!_e) return null;
    const e = _e, parois = [];
    let trous = 0;
    const lire = function (t, dy, niveau) {
      (t.paroisY || []).forEach(function (w) {
        parois.push({ niveau: niveau, x0: +w[0].toFixed(3), z0: +w[1].toFixed(3), x1: +w[2].toFixed(3),
          z1: +w[3].toFixed(3), y0: +(w[4] + dy).toFixed(3), y1: +(w[5] + dy).toFixed(3) });
      });
      t.obj.traverse(function (o) {
        if (o.isMesh && o.userData.famille === "trou") trous += o.geometry.attributes.position.count / 3;
      });
    };
    e.tuiles.forEach(function (t) { if (t.obj) lire(t, 0, e.niveau); });
    (e.voisins || []).forEach(function (v) {
      v.tuiles.forEach(function (t) { if (t.obj) lire(t, v.dy, v.niveau); });
    });
    return {
      niveaux: (e.entre || []).map(function (o) {
        return { niveau: o.niveau, d: +o.d.toFixed(3), h: o.h, y0: +o.y0.toFixed(3), y1: +o.y1.toFixed(3) };
      }),
      voisins: (e.voisins || []).map(function (v) {
        return { niveau: v.niveau, entre: (v.entre || []).map(function (o) { return o.niveau; }),
          plansCaches: v.plansCaches || null, plansVus: v.plans ? { sol: v.plans.sol.visible,
            plafond: v.plans.plafond.visible } : null };
      }),
      autresBloquent: (e.autresBloquent || []).slice(), plansCaches: Object.assign({}, e.plansCaches || {}),
      plansVus: { sol: !!e.sol && e.sol.visible, plafond: !!e.plafond && e.plafond.visible },
      parois: parois, trous: trous, paroisCoupees: e.paroisCoupees || 0, zonesPente: e.zonesPente || 0,
      structures: e.structPente ? Array.from(e.structPente.entries()).map(function (q) {
        return Object.assign({ uid: q[0] }, q[1]);
      }) : []
    };
  }

  // Réglage ⚙️ « Niveaux » : "voisins", "tous" ou "mien" (retenu sur l'appareil ; au téléphone, « voisins » revient à
  // l'ouverture). Rend le réglage en vigueur, null vue fermée.
  function reglerNiveauxVus(v) {
    const e = _e;
    if (!e) return null;
    const ok = ["voisins", "tous", "mien"].indexOf(v) >= 0 ? v : "voisins";
    e.niveauxVus = typeof window.setVue3DNiveauxVus === "function" ? window.setVue3DNiveauxVus(ok) : ok;
    _voisinsPreparer(false);
    _gererVoisins(false);
    _majNiveauxVus();
    return e.niveauxVus;
  }

  // Ligne « Niveaux » de la tuile : plan multi-niveau seulement ; le réglage en vigueur pressé.
  function _majNiveauxVus() {
    const e = _e, l = e && e.ligneNiveauxVus;
    if (!l) return;
    const multi = (window.APP_CONFIG || {}).multiLevel === true;
    l.hidden = !multi;
    (e.boutonsNiveauxVus || []).forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.niveauxVus === e.niveauxVus ? "true" : "false");
    });
    if (e.ligneEstomper) e.ligneEstomper.hidden = !multi;
    if (e.boutonEstomper) e.boutonEstomper.setAttribute("aria-pressed", _estomper() ? "true" : "false");
  }

  // ── Autres niveaux estompés en vue d'édition (réglage ⚙️ 🌫️, config.js > getVue3DEstomper) ─────────────────────
  // ⚠️ contrat (décision produit) : en vue d'édition, réglage activé (défaut), un voisin du DESSOUS (montré sans
  // plafond) est assombri (ESTOMPE.dessous : part de sa couleur gardée), pour qu'on le lise sous le niveau actif sans le
  // confondre avec lui ; un voisin du DESSUS est montré en FANTÔME (ESTOMPE.fantome : opacité, sans écriture de
  // profondeur, sans sol ni plafond) : on voit où passent ses galeries sans qu'il cache le niveau actif. Réglage coupé :
  // le dessous en rendu d'origine, le dessus pas montré (il couvrirait la scène). À hauteur d'yeux, jamais.
  // Copies des matériaux faites à la demande (_matEstompe, une par matériau d'origine et par manière), recolorées quand
  // l'original change (🧱 : carte et couleur du sol), libérées avec la vue ; un maillage garde son matériau d'origine
  // dans userData.matOrigine. Les voisins ne sont ni visés ni touchés (_pointVise ne lit que les tuiles du niveau
  // actif) : un fantôme ne capte aucun toucher. ESTOMPE.voile : opacité du sol et du plafond du niveau actif là où un
  // voisin se voit à travers, à hauteur d'yeux (_matVoile) ; le voisin y paraît à 1 - voile.
  const ESTOMPE = { dessous: 0.35, fantome: 0.35, voile: 0.65 };

  function _estomper() {
    return typeof window.getVue3DEstomper !== "function" || window.getVue3DEstomper() === true;
  }

  // Copie du matériau m pour la manière `mode` ("sombre" | "fantome" | "yeux").
  function _matEstompe(m, mode) {
    const e = _e;
    if (!m || !m.color) return m;
    if (!e.matsEstompes) e.matsEstompes = new Map();
    const cle = mode + "|" + m.uuid;
    let a = e.matsEstompes.get(cle);
    if (!a && mode === "yeux") {
      // Voisin à hauteur d'yeux : NON éclairé (sa couleur propre), sinon il reste noir hors du cône de la lampe ;
      // OPAQUE (un fantôme transparent coûte ~10 ms par image au téléphone) : caché partout par le niveau actif, il ne
      // paraît que sous le voile (_matVoile), qui suffit à l'estomper. Transparence d'origine gardée (eau, zones) ;
      // brouillard gardé ; le gabarit du voisin repris (bouches, trous d'un niveau entremêlé).
      // 🩸 Côté d'origine gardé : en DoubleSide, le sol du dessus (vu par-dessous) et le plafond du dessous (vu
      // par-dessus) deviennent des écrans opaques qui cachent la galerie qu'on veut voir.
      a = new THREE.MeshBasicMaterial({ map: m.map, vertexColors: !!m.vertexColors, side: m.side, fog: true,
        transparent: !!m.transparent, opacity: m.opacity === undefined ? 1 : m.opacity, depthWrite: m.depthWrite });
      ["stencilWrite", "stencilRef", "stencilFuncMask", "stencilWriteMask", "stencilFunc", "stencilFail",
        "stencilZFail", "stencilZPass"].forEach(function (k) { a[k] = m[k]; });
      e.matsEstompes.set(cle, a);
    }
    if (!a) {
      a = m.clone();
      // 🩸 clone() ne reprend pas onBeforeCompile (hachures d'une zone inaccessible, _hachurer).
      if (Object.prototype.hasOwnProperty.call(m, "onBeforeCompile")) a.onBeforeCompile = m.onBeforeCompile;
      if (mode === "fantome") {
        a.transparent = true;
        a.opacity = (m.opacity || 1) * ESTOMPE.fantome;
        a.depthWrite = false;
        a.side = THREE.DoubleSide;
      }
      e.matsEstompes.set(cle, a);
    }
    if (a.map !== m.map || !a.userData.base || !a.userData.base.equals(m.color)) {
      a.map = m.map;
      if (a.isMeshLambertMaterial) a.normalMap = m.normalMap;
      a.color.copy(m.color);
      if (mode === "sombre") a.color.multiplyScalar(ESTOMPE.dessous);
      a.userData.base = m.color.clone();
      a.needsUpdate = true;
    }
    return a;
  }

  // Matériaux d'un objet d'un voisin selon `mode` (false : d'origine). Fantôme : sol caché (le plafond l'est déjà en
  // vue d'édition), rendu à la sortie.
  function _estomperObjet(obj, mode) {
    if (!obj) return;
    const mat = mode === "fantomeYeux" ? "yeux" : mode;
    obj.traverse(function (o) {
      if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
      // Gabarit (bouches, masque de la transparence) : jamais transparent (dessiné avant tout). Disque de ciel : le
      // jour ne s'estompe pas.
      if (o.userData.famille === "trou" || o.userData.famille === "masqueNiveau" ||
          o.userData.famille === "ciel") return;
      const base = o.userData.matOrigine || o.material;
      if (mode) { o.userData.matOrigine = base; o.material = _matEstompe(base, mat); }
      else if (o.userData.matOrigine) { o.material = base; delete o.userData.matOrigine; }
      // Transparent d'un voisin à hauteur d'yeux (eau, zones) : avant le voile (ORDRE_FANTOME), qui passe dessus.
      if (mode === "fantomeYeux" && o.material.transparent) {
        if (o.userData.ordreOrigine === undefined) o.userData.ordreOrigine = o.renderOrder;
        o.renderOrder = ORDRE_FANTOME;
      } else if (o.userData.ordreOrigine !== undefined) {
        o.renderOrder = o.userData.ordreOrigine;
        delete o.userData.ordreOrigine;
      }
      if (mode === "fantome" && o.userData.famille === "sol") { o.visible = false; o.userData.solFantome = true; }
      else if (o.userData.solFantome) { o.visible = true; delete o.userData.solFantome; }
    });
  }

  // Manière d'un voisin : en vue d'édition, réglage activé, "sombre" (dessous) ou "fantome" (dessus) ; à hauteur
  // d'yeux, "fantomeYeux" s'il est montré en transparence (_transparenceYeux) ; sinon false.
  function _voisinEstompe(v) {
    if (!_estomper()) return false;
    if (_e.vue === "plongee") return v.dessus ? "fantome" : "sombre";
    return _transparenceYeux(v) ? "fantomeYeux" : false;
  }

  // ⚠️ contrat (décision produit) : à hauteur d'yeux, réglage activé, le voisin juste au-dessus et juste en dessous
  // (« Voisins » ou « Tous » : les deux plus proches seulement) se voient à travers le plafond et le sol, là seulement
  // où une de ses galeries passe à l'aplomb : plafond et sol du niveau actif VOILÉS sous son emprise (gabarit
  // GABARIT.transparence posé par _masqueTransparence ; l'opaque n'y est pas dessiné, sa copie voilée _matVoile à
  // ESTOMPE.voile si : le sol se lit toujours comme un sol, jamais un puits), le voisin OPAQUE et NON éclairé
  // (_matEstompe « yeux », côté d'origine : son sol vu par-dessous et son plafond vu par-dessus ne sont pas dessinés,
  // on voit dans sa galerie). Portée voulue : à
  // quelques mètres, le regard en biais n'atteint pas la géométrie du voisin (la roche entre les deux niveaux n'est
  // pas dessinée) ; on voit OÙ il passe (bande voilée), et sa galerie vraiment en passant dessous ou dessus. Un seul bit pour les
  // deux côtés, posé une fois par image et lu jusqu'aux transparents : l'œil est entre le sol et le plafond, un plan
  // sous l'œil et un plan au-dessus ne se recouvrent jamais à l'écran. Le sol reste solide : le pas et la
  // visée lisent les données et le maillage, jamais le dessin. Pas de transparence vers un niveau entremêlé (écart
  // négatif : son volume est déjà ouvert sur le nôtre), ni en rendu structures (aucune pièce de galerie), ni réglage
  // coupé (rien ne change).
  function _transparenceYeux(v) {
    const e = _e;
    if (e.vue === "plongee" || !_estomper() || !v) return false;
    const l = _niveauxEdition(), i = l.indexOf(e.niveau);
    if (i < 0 || (v.dessus ? l[i - 1] : l[i + 1]) !== v.niveau) return false;
    return v.dessus ? v.dy >= e.hauteur - ENTRE.eps : -v.dy >= v.hauteur - ENTRE.eps;
  }

  // Masque de la transparence dans la tuile t d'un voisin : ses pièces en éventail à la hauteur du plafond (voisin
  // du dessus) ou du sol (dessous) du niveau actif, repère de la tuile (posée à v.dy). Visible selon _transparenceYeux.
  function _masqueTransparence(v, t) {
    const e = _e, M = v.galerie || v.mixte;
    if (!M || !t.obj || !t.g || !t.g.length) return;
    const lot = new Lot(), y = (v.dessus ? e.hauteur : 0) - v.dy;
    t.g.forEach(function (i) { _platFan(lot, _metres(M.pieces[i].pts, e.sc), y); });
    const g = lot.geometrie();
    if (!g) return;
    const me = new THREE.Mesh(g, _matTrou(GABARIT.transparence));
    me.renderOrder = -1;
    me.matrixAutoUpdate = false;
    me.userData.famille = "masqueNiveau";
    me.visible = _transparenceYeux(v);
    t.obj.add(me);
  }

  // Copie voilée d'un sol ou d'un plafond du niveau actif : dessinée là seulement où le masque est posé (et hors de la
  // bouche d'un passage : bit 1 ou 2 à zéro), transparente, sans écriture de profondeur, recolorée sur l'original (🧱).
  function _matVoile(m, bit) {
    const e = _e;
    if (!e.matsVoile) e.matsVoile = new Map();
    let a = e.matsVoile.get(m.uuid);
    if (!a) {
      a = m.clone();
      a.transparent = true;
      a.opacity = ESTOMPE.voile;
      a.depthWrite = false;
      a.stencilWrite = true;
      a.stencilRef = GABARIT.transparence;
      a.stencilFuncMask = GABARIT.transparence | bit;
      a.stencilFunc = THREE.EqualStencilFunc;
      e.matsVoile.set(m.uuid, a);
    }
    _suivreCartes(a, m);
    return a;
  }

  // Voile sous un maillage de sol ou de plafond du niveau actif (enfant : il suit le carré qui se déplace).
  function _poserVoile(me, bit) {
    const v = new THREE.Mesh(me.geometry, _matVoile(me.material, bit));
    v.renderOrder = ORDRE_VOILE;
    v.matrixAutoUpdate = false;
    v.userData.famille = "voile";
    v.userData.baseVoile = me.material;
    v.userData.bitVoile = bit;
    v.visible = _voilesVus();
    me.add(v);
  }

  // Voiles d'une tuile active qui vient d'être construite (sols et plafonds des galeries).
  function _voilerTuile(t) {
    if (!t.obj) return;
    t.obj.children.slice().forEach(function (o) {
      if (!o.isMesh) return;
      if (o.userData.famille === "sol") _poserVoile(o, GABARIT.sol);
      else if (o.userData.famille === "plafond") _poserVoile(o, GABARIT.plafond);
    });
  }

  // Voiles montrés : à hauteur d'yeux, réglage activé (sans masque posé, ils ne dessinent rien).
  function _voilesVus() { return !!_e && _e.vue !== "plongee" && _estomper(); }

  function _majVoiles() {
    const e = _e, vu = _voilesVus();
    const maj = function (o) {
      if (o.userData.famille !== "voile") return;
      o.visible = vu;
      const m = _matVoile(o.userData.baseVoile, o.userData.bitVoile);
      if (o.material !== m) o.material = m;
    };
    if (e.sol) e.sol.children.forEach(maj);
    if (e.plafond) e.plafond.children.forEach(maj);
    (e.tuiles || []).forEach(function (t) {
      if (t.obj) t.obj.children.forEach(function (o) { if (o.isMesh) o.children.forEach(maj); });
    });
    e.sale = true;
  }

  // Plafond d'un voisin montré : jamais en vue d'édition (le voisin est vu d'en haut, son plafond le couvrirait).
  function _plafondVoisinVu() {
    return _e.vue !== "plongee";
  }

  // Voisin caché : celui du dessus en vue d'édition, réglage coupé.
  function _voisinCache(v) {
    return _e.vue === "plongee" && v.dessus && !_estomper();
  }

  function _estomperVoisin(v) {
    const mode = _voisinEstompe(v), transp = _transparenceYeux(v), plafond = _plafondVoisinVu();
    v.tuiles.forEach(function (t) {
      if (!t.obj) return;
      _estomperObjet(t.obj, mode);
      t.obj.children.forEach(function (o) {
        if (o.userData.famille === "masqueNiveau") o.visible = transp;
        else if (o.userData.famille === "plafond") o.visible = plafond;
      });
    });
    (v.volumes || []).forEach(function (vol) { if (vol.obj) _estomperObjet(vol.obj, mode); });
    if (v.plans) { _estomperObjet(v.plans.sol, mode); _estomperObjet(v.plans.plafond, mode); }
    _e.sale = true;
  }

  function _estomperVoisins() { (_e.voisins || []).forEach(_estomperVoisin); }

  // ⚠️ contrat (décision produit) : sol du niveau actif en vue d'édition, rendus structures et mixte (le carré d'un
  // seul tenant cachait entièrement les niveaux du dessous) ; 🌫️ activé, plan au sol éteint, niveau actif qui n'est PAS
  // le plus profond du plan (_niveauxEdition : au plus bas, rien dessous, sol plein) :
  // 🧱 coupé → sol INVISIBLE (ni couleur ni profondeur : on voit le dessous à travers) ; 🧱 allumé et un voisin du
  // dessous montré → sol VOILÉ (SOL_VOILE : opacité, sans écriture de profondeur) ; sinon, sol plein. Sol non plein :
  // le sol d'un seul tenant des voisins du dessous est caché aussi (_placerVoisins) : là où le dessous n'a rien, le
  // vide (noir), jamais un sol de remplacement. Le maillage du sol actif reste là : la visée (_pointVise, dessin,
  // touchers au sol) le lit toujours. 🌫️ coupé, 🗺️ plan au sol allumé (le plan est le sol : il se dessine sans
  // profondeur, le dessous passerait dessus), hauteur d'yeux ou rendu galerie (rien de plein sous les galeries) : sol
  // plein. 🩸 Copies du matériau du sol (gabarit, recul SOL_RECULE compris), jamais le
  // matériau lui-même : les copies des voisins (_matsVoisins) en naissent. Le sol garde ORDRE_SOL : voilé, il passe
  // AVANT l'eau et les zones transparentes (trié par renderOrder dans la liste des transparents).
  const SOL_VOILE = 0.5;

  function _maniereSol() {
    const e = _e;
    if (!e.sol || e.vue !== "plongee" || e.galerie || !_estomper() || (e.dessin && e.dessin.planSol)) return "plein";
    const l = _niveauxEdition(), i = l.indexOf(e.niveau);
    if (i < 0 || i === l.length - 1) return "plein";   // plan à un niveau, niveau le plus profond
    if (e.textures !== true) return "invisible";
    return (e.voisins || []).some(function (v) { return !v.dessus; }) ? "voile" : "plein";
  }

  function _majSolActif() {
    const e = _e;
    if (!e || !e.sol || !e.mats) return;
    const m = _maniereSol(), base = e.mats.sol;
    if (m === "plein") {
      if (e.sol.material !== base) { e.sol.material = base; e.sale = true; }
      return;
    }
    const cle = m === "voile" ? "solVoile" : "solInvisible";
    let a = e.mats[cle];
    if (!a) {
      a = e.mats[cle] = base.clone();
      a.depthWrite = false;
      if (m === "voile") { a.transparent = true; a.opacity = SOL_VOILE; } else a.colorWrite = false;
    }
    _suivreCartes(a, base);
    if (e.sol.material !== a) { e.sol.material = a; e.sale = true; }
  }

  // Bouton 🌫️ de la tuile ⚙️ : bascule (ou pose) le réglage de cet appareil. Rend l'état en vigueur, null vue fermée.
  function reglerEstomper(oui) {
    if (!_e) return null;
    const v = oui === undefined ? !_estomper() : oui !== false;
    if (typeof window.setVue3DEstomper === "function") window.setVue3DEstomper(v);
    _voisinsVue();
    _majSolActif();
    _majNiveauxVus();
    return _estomper();
  }

  // Relevé (checkup) des voisins : niveau, altitude, côté, hauteur, tuiles construites et montrées, plans.
  function _etatVoisins() {
    const e = _e;
    return { mode: e.niveauxVus, estomper: _estomper(), ms: +(e.msVoisins || 0).toFixed(1), niveaux: (e.voisins || []).map(function (v) {
      let construites = 0, montrees = 0, sansPlafond = 0, maillages = 0, estompes = 0, solsCaches = 0, masques = 0;
      v.tuiles.forEach(function (t) {
        if (!t.obj) return;
        construites++;
        if (_montreDansScene(t.obj)) montrees++;
        t.obj.children.forEach(function (o) { if (o.userData.famille === "plafond" && !o.visible) sansPlafond++; });
        t.obj.traverse(function (o) {
          if (!o.isMesh) return;
          if (o.userData.famille === "masqueNiveau") { if (o.visible) masques++; return; }
          maillages++;
          if (o.userData.matOrigine) estompes++;
          if (o.userData.solFantome && !o.visible) solsCaches++;
        });
      });
      return { niveau: v.niveau, dy: +v.dy.toFixed(3), dessus: v.dessus, hauteur: v.hauteur, tuiles: v.tuiles.size,
        maillages: maillages, estompes: estompes, solsCaches: solsCaches, maniere: _voisinEstompe(v) || null,
        masques: masques, transparence: _transparenceYeux(v),
        volumes: (v.volumes || []).map(function (vol) {
          // Emprise verticale construite (après coupe), repère du voisin.
          let y0 = Infinity, y1 = -Infinity, bouches = 0;
          if (vol.obj) {
            vol.obj.children.forEach(function (o) {
              if (/^bouche/.test(o.userData.famille || "")) bouches++;
              if (!o.geometry) return;
              if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
              y0 = Math.min(y0, o.geometry.boundingBox.min.y); y1 = Math.max(y1, o.geometry.boundingBox.max.y);
            });
          }
          const r = function (y) { return Number.isFinite(y) ? +y.toFixed(2) : null; };
          return { genre: vol.genre, forme: vol.forme || null, relie: vol.relie, coupe: vol.coupe.map(r),
            construit: !!vol.obj, montre: !!vol.obj && _montreDansScene(vol.obj),
            y: vol.obj ? +vol.obj.position.y.toFixed(3) : null, yMin: r(y0), yMax: r(y1), bouches: bouches,
            maillages: vol.obj ? vol.obj.children.length : 0 };
        }),
        construites: construites, montrees: montrees, plafondsCaches: sansPlafond, y: (function () {
          let y = null;
          v.tuiles.forEach(function (t) { if (t.obj && y === null) y = +t.obj.position.y.toFixed(3); });
          return y;
        })(), plans: v.plans ? { sol: +v.plans.sol.position.y.toFixed(3), plafond: +v.plans.plafond.position.y.toFixed(3),
          vus: v.plans.sol.visible } : null, ms: +(v.ms || 0).toFixed(1) };
    }) };
  }

  // Données du plan changées pendant la vue (signal `kta:donneesPlanChange`, utils.js > ktaSignalerDonneesPlan) :
  // après la rafale (RAFALE) et jamais pendant un geste de passage (rattrapé à sa fin), l'empreinte est relue.
  // Changée : caches de KtaGalerie vidés (sa signature ne voit pas tout), scène refaite sur place (_reindexer :
  // position, cap, tangage, niveau, mode, vue, réglages, itinéraire et guidage gardés), place dégagée en libre si un
  // obstacle neuf la recouvre (en suivi, la place est celle du tracker), fiche ouverte relue. Inchangée : rien.
  // ⚠️ contrat : scène refaite entière, pas tuile par tuile (coût mesuré au checkup, KTA_V3D_PERF=1). Un objet dessiné
  // depuis la vue d'édition attend sa fin : un sommet ne refait rien (_traceEnCours), la fin refait la scène une fois.
  function _majDonnees() {
    const e = _e, d = e.donnees, t = performance.now();
    if (!d.signal || e.geste || _traceEnCours()) return;
    if (t - d.signal < RAFALE.calme && t - d.premier < RAFALE.max) return;
    d.signal = d.premier = 0;
    const emp = _empreinteDonnees();
    d.msEmpreinte = performance.now() - t;
    d.verifs++;
    if (emp === d.empreinte) return;
    d.empreinte = emp;
    // 🩸 La légende est dans l'empreinte : les couleurs résolues (_couleur) sont relues, sinon une couleur changée
    // pendant la vue refaisait la scène à l'ancienne teinte.
    e.couleurs.clear();
    if (window.KtaGalerie && typeof window.KtaGalerie.invalider === "function") window.KtaGalerie.invalider();
    e.filtresChanges = false; e.itiChange = false; e.rondsChange = false;
    e.sortie = null;
    // Reprise locale : seulement juste après la fin d'un objet (une emprise oubliée ne sert jamais plus tard).
    _reindexer(e.reprise && t - e.reprise.t < 2000 ? e.reprise : null);
    // Volumes comptés, comme à l'ouverture : un pilier posé sur la place ne la coince pas pour la règle du pas.
    if (e.mode === "libre" && _degager(true)) d.degagees++;
    _majFicheDonnees();
    d.refaites++;
    d.ms = performance.now() - t;
    if (e.dessin && e.dessin.finT && e.dessin.msFin === null) e.dessin.msFin = performance.now() - e.dessin.finT;
    e.sale = true;
  }

  // 🩸 Jamais l'identité seule pour reconnaître un POI ou un objet : les lectures des calques (utils.js >
  // getAllEmbeddedPoints, getAllEmbeddedZones…) rendent des objets NEUFS à chaque appel, une annulation rend des
  // copies. Même uid ; sans uid (calque ancien), un POI = même id, même place et même niveau, un objet = même type et
  // même tableau de points (partagé par les copies d'un calque). La copie d'un POI jonction posée sur un autre de ses
  // niveaux (_collecter, _v3dJonction) est ramenée à son original.
  function _memeObjet(a, b) {
    a = a && a._v3dJonction || a; b = b && b._v3dJonction || b;
    if (a === b) return true;
    if (!a || !b) return false;
    if (a.uid || b.uid) return a.uid === b.uid;
    if (Array.isArray(a.points) || Array.isArray(b.points)) return a.points === b.points && a.type === b.type;
    return String(a.id || "") === String(b.id || "") && a.x === b.x && a.y === b.y &&
      (a.level || 0) === (b.level || 0);
  }

  // L'objet de `liste` qui est `o` (lui-même d'abord, sinon _memeObjet) → null s'il n'y est pas.
  function _retrouver(liste, o) {
    if (!o) return null;
    if (liste.indexOf(o) >= 0) return o;
    return liste.filter(function (q) { return _memeObjet(q, o); })[0] || null;
  }

  // Fiche ouverte : son POI retrouvé (_retrouver) est relu s'il a changé ; disparu (supprimé depuis la fiche
  // elle-même, annulé), la fiche se ferme.
  function _majFicheDonnees() {
    const e = _e, f = e.fiche;
    if (!f) return;
    if (f.objet) { _majFicheObjet(f); return; }
    const avant = f.point._v3dJonction || f.point;
    const p = _retrouver(_tab(window.getEditorPoints).concat(_tab(window.getAllEmbeddedPoints)), avant);
    if (!p) { _fermerFiche(); return; }
    if (p !== avant || _htmlFiche(p) !== f.html) _ouvrirFiche(p);
  }

  // Fiche d'un objet : retrouvé (_retrouver), elle reste, rouverte sur la copie s'il a été remplacé (annulation,
  // relecture d'un calque) ; disparu de la scène (supprimé, converti, passé à un autre niveau ou masqué), fermée.
  function _majFicheObjet(f) {
    const e = _e, l = _lecteurs(f.famille);
    const o = _retrouver(_tab(l[0]).concat(_tab(l[1])), f.objet);
    if (!o || !_retrouver((e.vus && e.vus[f.famille]) || [], o)) { _fermerFiche(); return; }
    if (o !== f.objet) _ouvrirFicheObjet(_objetVu(f.famille, o));
  }

  // ── Volumes des passages entre niveaux (POI jonction, puits de surface, tracé jonction) ─────────────────
  // ⚠️ contrat (décision produit) : un POI jonction ou un puits de surface montre son volume à la place
  // de KtaGalerie.placePassage (raccord validé du niveau, sinon le POI ramené dans le tube, un escalier dans une niche
  // latérale ; son panneau et 🪜 l'y suivent), selon son moyen (KtaPoiJonction.moyen) : escalier (jes, eso) = cage
  // de 2,5 × 1,5 m à marches ; échelons (jpe, peo) = puits carré de 1,2 m (paroi des galeries), échelons tous les 0,3 m ;
  // corde (jps) = puits nu. Ouvert dans le SOL vers un niveau lié au-dessous, dans le PLAFOND vers un niveau lié
  // au-dessus (le volume dépasse la hauteur et se perd dans le noir), les deux entre trois niveaux. Puits de surface
  // (peo, eso au plus haut de leurs niveaux ; pa partout) : plafond seulement, disque de ciel au sommet (peo, eso) ou
  // tube de 0,8 m à grille (pa, sans moyen : ni 🪜 ni passage). Cadre doré au sol d'un passage, panneau au-dessus.
  // Un tracé `jonction` devient une galerie inclinée (_pente, contrat de _pentesDuNiveau) : sol en pente, parois et
  // plafond là où elle sort de la tranche du niveau, ruban à la couleur du canon au milieu du sol.
  // Construits à portée seulement (_gererVolumes, la règle des tuiles) : rien hors de la distance de vue. Aucune
  // collision : le pas reste la règle du tracker (la galerie inclinée a la sienne : _pas). Les bouches trouent sol et
  // plafond par le gabarit (_materiaux). Un puits ouvert au jour d'un niveau du dessous traverse le niveau de la
  // scène (_puitsTraversants).

  // ── Caches par niveau (aller-retour de niveau sans rien recalculer) ─────────────────────────────────────────────
  // ⚠️ contrat : faces des structures (_facesStructures), volumes d'un niveau (_volumesDuNiveau) et index des tuiles
  // d'un voisin quitté (_voisinNeuf) sont gardés par clé _cleNiveau : niveau de la scène, données (empreinte de
  // _majDonnees), filtres de la carte, rendu, 🧱, HD (_sigVoisins), hauteur et altitude de chaque niveau (réglages
  // écart / hauteur). 🩸 Toute modification change l'empreinte, donc la clé : jamais une scène périmée (checkup :
  // pilier ajouté puis retiré au niveau 1 pendant qu'on est au 0) ; de plus, tout est vidé dès que _sigVoisins change
  // (_purgerCachesNiveau : aucune entrée d'un état passé ne reste en mémoire). Vivent dans _e (vidés à la fermeture).
  // ⚠️ contrat (mémoire bornée) : chaque entrée porte la SCÈNE (niveau actif, e.sceneNiveau) qui l'a lue en dernier ;
  // seules restent celles des scènes du niveau actif ± 1 dans l'ordre de ▲▼ (_bornerCachesNiveau, après chaque
  // _voisinsPreparer) : données, volumes et voisins gardés de ces trois scènes, de quoi revenir au niveau quitté sans
  // rien recalculer ; le reste est libéré. Seul le cache des voisins garde de la géométrie (tuiles d'un voisin quitté,
  // cachées), libérée quand l'entrée sort.

  // Caches vidés si l'état qu'ils supposent a changé (données, filtres, rendu, 🧱, HD) ou si `force` ; voisins gardés
  // libérés (GPU).
  function _purgerCachesNiveau(force) {
    const e = _e, sig = _sigVoisins();
    if (!force && e.cacheSig === sig) return;
    e.cacheSig = sig;
    const c = e.cachesNiveau;
    if (!c) return;
    if (c.voisins) c.voisins.forEach(_libererVoisin);
    e.cachesNiveau = null;
    e.cacheStats.purges++;
  }

  function _cleNiveau(ctx) {
    const e = _e, c = window.APP_CONFIG || {}, G = window.KtaGalerie;
    const niv = (Array.isArray(c.availableLevels) ? c.availableLevels : []).map(function (n) {
      const dy = G && typeof G.denivele === "function" && e.niveau !== null ? G.denivele(e.niveau, n) : 0;
      return n + ":" + _hauteurDuNiveau(n) + ":" + dy;
    }).join(",");
    return ctx + "|" + e.niveau + "|" + e.hauteur + "|" + niv + "|" + _sigVoisins();
  }

  // Valeur du cache « nom » à la clé « cle », calculée par « calcul » si absente → { v, neuf }.
  function _cacheNiveau(nom, cle, calcul) {
    const e = _e;
    _purgerCachesNiveau(false);
    if (e.sansCache) { e.cacheStats.rates++; return { v: calcul(), neuf: true }; }
    if (!e.cachesNiveau) e.cachesNiveau = {};
    const m = e.cachesNiveau[nom] || (e.cachesNiveau[nom] = new Map());
    if (m.has(cle)) {
      const q = m.get(cle);
      q.scene = e.sceneNiveau;
      e.cacheStats.touches++;
      return { v: q.v, neuf: false };
    }
    const v = calcul();
    m.set(cle, { v: v, scene: e.sceneNiveau });
    e.cacheStats.rates++;
    return { v: v, neuf: true };
  }

  // Niveaux dont les scènes restent en cache : le niveau actif et ceux juste au-dessus et au-dessous (_niveauxEdition)
  // ; null sur un plan à un niveau (rien à borner).
  function _scenesGardees() {
    const e = _e, l = _niveauxEdition(), i = l.indexOf(e.sceneNiveau);
    if (!Number.isInteger(e.sceneNiveau) || i < 0) return null;
    return [l[i - 1], l[i], l[i + 1]].filter(Number.isInteger);
  }

  // Entrées des scènes plus loin que le niveau actif ± 1 retirées, voisins gardés libérés (contrat ci-dessus).
  function _bornerCachesNiveau() {
    const e = _e, c = e.cachesNiveau, P = _scenesGardees();
    if (!c || !P) return;
    Object.keys(c).forEach(function (nom) {
      c[nom].forEach(function (q, k) {
        if (P.indexOf(q.scene) >= 0) return;
        if (nom === "voisins") _libererVoisin(q);
        c[nom].delete(k);
        e.cacheStats.bornes++;
      });
    });
  }

  // Volumes du niveau (_calculerVolumesDuNiveau) par le cache : modèles intacts gardés (copies faites avant toute
  // construction), rendus en copies neuves ; les places de panneau (e.placesPassage) reposées sur les POI de `d`, et
  // le POI de chaque volume retrouvé dans `d` (🩸 les calques rendent des objets neufs à chaque lecture : même uid,
  // sinon _memeObjet). `d.ctx` : "voisin" depuis _volumesVoisin (sans structures empruntées).
  function _volumesDuNiveau(d) {
    const e = _e, cle = _cleNiveau(d.ctx || "actif") + "|" + d.structures.length + "|" + d.points.length;
    let vivants = null;
    const r = _cacheNiveau("volumes", cle, function () {
      vivants = _calculerVolumesDuNiveau(d);
      const places = [];
      e.placesPassage.forEach(function (val, p) { places.push([p._v3dJonction || p, val]); });
      return { vols: vivants.map(function (v) { return Object.assign({}, v); }), places: places,
        msFaces: e.msFaces, faces: e.facesStructures };
    });
    if (r.neuf) return vivants;
    e.msFaces = 0; e.facesStructures = r.v.faces;
    const parOrig = new Map(), parUid = new Map(), origs = [];
    d.points.forEach(function (p) {
      const o = p._v3dJonction || p;
      parOrig.set(o, p);
      origs.push(o);
      if (o.uid) parUid.set(o.uid, o);
    });
    const retrouver = function (o) {
      if (!o || parOrig.has(o)) return o;
      if (o.uid) return parUid.get(o.uid) || o;
      for (let i = 0; i < origs.length; i++) { if (_memeObjet(origs[i], o)) return origs[i]; }
      return o;
    };
    r.v.places.forEach(function (q) {
      const p = parOrig.get(retrouver(q[0]));
      if (p) e.placesPassage.set(p, q[1]);
    });
    return r.v.vols.map(function (v) {
      const c = Object.assign({}, v);
      if (c.point) c.point = retrouver(c.point);
      return c;
    });
  }

  function _calculerVolumesDuNiveau(d) {
    const e = _e, J = window.KtaPoiJonction, N = e.niveau, out = [];
    e.msFaces = 0; e.facesStructures = 0;
    if (!J) return out;
    let F = null;
    // Faces des structures dessinées, indexées une fois par niveau et par état des données (_cacheNiveau), seulement
    // si une forme murale n'a pas de paroi de tube.
    const surStructure = function (pl, forme) {
      const t0 = performance.now();
      if (!F) {
        F = _cacheNiveau("faces", _cleNiveau("faces") + "|" + d.structures.length, function () {
          return _facesStructures(d.structures);
        }).v;
        e.facesStructures = F.faces.length;
      }
      const r = _surStructure(F, pl.x, pl.y, forme);
      e.msFaces += performance.now() - t0;
      return r;
    };
    // Champs de place d'un volume posé en `pl` (px, ang) ; `panneau` : le panneau du POI suit ce volume.
    const placer = function (v, pl, dim, p, src, panneau) {
      v.cote = pl.paroi || 0;
      v.appui = !v.surParoi ? null : pl.structure ? "structure" : "paroi";
      v.point = src;
      v.a = dim[0] / 2; v.b = dim[1] / 2;
      v.x = pl.x; v.y = pl.y; v.ramene = pl.ramene;
      // Escalier : repère retourné quand l'entrée (KtaGalerie, _entree) est du côté +ang, les marches partant de −a ;
      // en niche, ang est la normale vers le fond et l'entrée −1 (pied contre la paroi).
      v.dir = pl.ang + (v.forme === "escalier" && pl.entree === 1 ? Math.PI : 0);
      v.cx = pl.x / e.sc; v.cz = pl.y / e.sc;
      v.r = Math.hypot(v.a, v.b) + VOLUME.marge + VOLUME.cadre;
      // Volume ailleurs que le point (recalé, raccord validé) : son panneau le suit (_placePanneau).
      if (panneau && Math.hypot(pl.x - p.x, pl.y - p.y) > 1e-6) e.placesPassage.set(p, [v.cx, v.cz]);
      if (v.comble || v.fontis) {
        v.cone = pl.cone ? { cx: pl.cone.x / e.sc, cz: pl.cone.y / e.sc, R: pl.cone.R }
          : { cx: v.cx, cz: v.cz, R: DIM_ACCES.cone };
      }
      if (v.acces) _dimAcces(v);
    };
    d.points.forEach(function (p) {
      const src = p._v3dJonction || p, tag = _premierTag(src);
      if (!J.porteNiveaux(tag) && !window.KtaGalerie.ACCES[tag]) return;
      const moyen = J.moyen(tag);
      const autres = N === null || !J.estJonction(src) ? []
        : J.niveaux(src).filter(function (n) { return n !== N; });
      const dessus = autres.some(function (n) { return _auDessus(n, N); });
      const dessous = autres.some(function (n) { return !_auDessus(n, N); });
      const surface = J.TAGS_SURFACE_NIVEAUX.indexOf(tag) >= 0 && !dessus;
      const v = { genre: "poi", tag: tag, moyen: moyen, x: p.x, y: p.y, ext: _etenduePassage(autres),
        forme: !moyen ? "aeration" : moyen === "escalier" ? "escalier" : "puits",
        sol: !!moyen && dessous, plafond: !moyen || dessus || surface, ciel: !!moyen && surface, grille: !moyen,
        echelons: moyen === "echelons", passage: !!moyen && autres.length > 0 };
      if (window.KtaGalerie.ACCES[tag]) Object.assign(v, _volumeAcces(tag));
      if (!v.sol && !v.plafond && !v.acces) return;   // passage sans autre niveau (plan à un niveau) : rien à ouvrir
      const dim = v.forme === "escalier" ? VOLUME.escalier
        : v.forme === "puits" ? [VOLUME.puits, VOLUME.puits] : [VOLUME.aeration, VOLUME.aeration];
      // Chatière relevée en points (poiPrecis.js) : un volume par segment, placés et raccordés (_segmentsChatiere,
      // _joindreChatiere) ; panneau au segment du milieu du tracé.
      const segs = v.chatiere ? _segmentsChatiere(src, N) : null;
      if (segs) {
        const vols = segs.map(function (s) {
          const w = Object.assign({}, v, { seg: s });
          placer(w, s.pl, dim, p, src, s.milieu);
          return w;
        });
        _joindreChatiere(vols);
        vols.forEach(function (w) { out.push(w); });
        return;
      }
      // Place et axe : KtaGalerie.placePassage, le calcul de l'emprise qui ouvre le tube (une seule règle).
      let pl = window.KtaGalerie.placePassage(src, N, e.rendu) || { x: p.x, y: p.y, ang: 0, ramene: false };
      // Forme murale sans paroi de tube à cette place (structures, chambre, loin de tout axe) : sur la face de
      // structure la plus proche (_surStructure), hors rendu galerie ; aucune : le panneau seul.
      if (v.surParoi && !pl.paroi) {
        pl = e.rendu === "galerie" ? null : surStructure(pl, v.forme);
        if (!pl) return;
      }
      placer(v, pl, dim, p, src, true);
      out.push(v);
    });
    // Panneau d'un POI à point précis (poiPrecis.js > centre) que son volume n'a pas déjà placé : au point précis,
    // ramené contre la paroi s'il tombe dans la roche (_contreParoi, la règle des POI).
    const P = window.KtaPoiPrecis, mod = e.galerie || e.mixte;
    if (P) {
      d.points.forEach(function (p) {
        const c = e.placesPassage.has(p) ? null : P.centre(p._v3dJonction || p);
        if (!c) return;
        const pp = mod ? mod.plusProche(c.x, c.y, POI_GALERIE * e.sc) : null;
        e.placesPassage.set(p, pp ? _contreParoi(c, pp) : [c.x / e.sc, c.y / e.sc]);
      });
    }
    return out.concat(_volumesPentes());
  }

  // Étendue verticale (m, repère du niveau de la scène) d'un passage vers les niveaux qu'il relie : `bas` = sol du niveau
  // lié le plus proche au-dessous, `basParoi` = son plafond, `haut` = sol du niveau lié le plus proche au-dessus,
  // `niveauHaut` = ce niveau (null sans niveau de ce côté). ⚠️ contrat (décision produit) : puits, escalier et échelle
  // vont d'un niveau à l'autre à leur altitude réelle (_altitudeVoisin : la même que les niveaux voisins montrés) ; vers
  // le haut, le sommet du conduit suit _sommetPlafond ; jamais une géométrie inversée sur des données incohérentes.
  function _etenduePassage(autres) {
    const out = { bas: null, basParoi: null, haut: null, niveauHaut: null };
    autres.forEach(function (n) {
      const a = _altitudeVoisin(n);
      if (a.dessus) { if (out.haut === null || a.dy < out.haut) { out.haut = a.dy; out.niveauHaut = n; } }
      else if (out.bas === null || a.dy > out.bas) { out.bas = a.dy; out.basParoi = a.dy + _hauteurDuNiveau(n); }
    });
    return out;
  }

  // ⚠️ contrat (décision produit) : un puits ouvert au jour (peo, eso au plus haut de leurs niveaux : `ciel` de
  // _volumesDuNiveau) posé sur un niveau M du dessous traverse tous les niveaux au-dessus de M jusqu'au jour
  // (_sommetPlafond) ; vu depuis l'un d'eux, il y est un volume `traverse` (= M), M montré ou non, dans les trois
  // rendus : parois du plafond de M à notre sol et de notre plafond au sommet du conduit, à la place de
  // KtaGalerie.placePassage sur M ; trou dans notre sol (bouche au bit du sol) et notre plafond (bit GABARIT.conduit
  // sous un autre niveau, comme sur M) ; échelons (peo) dans les parois ; disque de ciel au sommet ; vers le bas, le
  // vide jusqu'au sol de M s'il est montré. Sols des niveaux montrés entre M et nous (« Tous ») troués à leur bit sur
  // l'emprise. Ni cadre, ni panneau, ni 🪜 : ce n'est pas un passage du niveau. Rien n'arrête le pas au-dessus du
  // trou (aucune bouche ne le fait : _volumesDuNiveau). Plafond de M au-dessus de notre sol (entremêlés) : rien.
  // 🩸 Les sols montrés entre M et nous ont le même bit que celui de M : en « Tous », le fond du puits est noir.
  function _puitsTraversants() {
    const e = _e, l = _niveauxEdition(), i = l.indexOf(e.niveau), vus = _niveauxMontres();
    return _puitsOuvertsSous().map(function (q) {
      // Sols des niveaux montrés entre M et nous, troués sur l'emprise (contrat ci-dessus).
      const entre = vus.filter(function (n) { return l.indexOf(n) > i && l.indexOf(n) < l.indexOf(q.M); })
        .map(function (n) { return _altitudeVoisin(n).dy; });
      return { genre: "poi", tag: q.tag, moyen: q.moyen, forme: q.forme, traverse: q.M, point: q.src, ext: {},
        sol: true, plafond: true, ciel: true, grille: false, echelons: q.moyen === "echelons", passage: false,
        fond: q.yb, pied: vus.indexOf(q.M) >= 0 ? q.aM : q.yb, solsEntre: entre, cote: 0, appui: null,
        a: q.a, b: q.b, x: q.x, y: q.y, ramene: q.ramene, dir: q.dir, cx: q.cx, cz: q.cz,
        r: Math.hypot(q.a, q.b) + VOLUME.marge + VOLUME.cadre };
    });
  }

  // Puits ouverts au jour posés sur un niveau M au-dessous du niveau en cours (e.niveau : celui de la scène, ou un
  // voisin en construction) et qui le traversent → [{ M, src, tag, moyen, forme, aM (sol de M), yb (plafond de M ; m,
  // repère du niveau en cours), place de _carre (a, b, dir, cx, cz), x, y (px), ramene }]. Plafond de M au-dessus de
  // notre sol (entremêlés) : aucun.
  function _puitsOuvertsSous() {
    const e = _e, J = window.KtaPoiJonction, G = window.KtaGalerie, N = e.niveau, out = [];
    const l = _niveauxEdition(), i = l.indexOf(N);
    if (!J || !G || i < 0 || i === l.length - 1) return out;
    const montres = _pointsMontres();
    l.slice(i + 1).forEach(function (M) {
      const aM = _altitudeVoisin(M).dy, yb = aM + _hauteurDuNiveau(M);
      if (yb > ENTRE.eps) return;
      _pointsDuNiveau(montres, M).forEach(function (p) {
        const src = p._v3dJonction || p, tag = _premierTag(src), moyen = J.moyen(tag);
        if (!moyen || J.TAGS_SURFACE_NIVEAUX.indexOf(tag) < 0) return;
        const autres = J.estJonction(src) ? J.niveaux(src).filter(function (n) { return n !== M; }) : [];
        if (autres.some(function (n) { return _auDessus(n, M); })) return;
        const forme = moyen === "escalier" ? "escalier" : "puits";
        const dim = forme === "escalier" ? VOLUME.escalier : [VOLUME.puits, VOLUME.puits];
        const pl = G.placePassage(src, M, e.rendu) || { x: p.x, y: p.y, ang: 0 };
        out.push({ M: M, src: src, tag: tag, moyen: moyen, forme: forme, aM: aM, yb: yb,
          a: dim[0] / 2, b: dim[1] / 2, x: pl.x, y: pl.y, ramene: !!pl.ramene,
          dir: pl.ang + (forme === "escalier" && pl.entree === 1 ? Math.PI : 0),
          cx: pl.x / e.sc, cz: pl.y / e.sc });
      });
    });
    return out;
  }

  // ⚠️ contrat : un conduit qui traverse la roche d'un niveau (bouche au bit GABARIT.conduit) coupe les parois de
  // tube de ce niveau sur son emprise, sur la hauteur qu'il y occupe (_paroiEntre) : une galerie qui ne couvre qu'une
  // partie de l'emprise ne le ferme pas. Les sols et plafonds le sont par le gabarit (_matsVoisins) ; une paroi est
  // verticale, le gabarit ne la cache que vue par la bouche : elle est coupée dans la géométrie.
  // Conduits ouverts dans le plafond du niveau de la scène (`vols` : ses volumes) → [{ ring (m), y0, y1 (m, repère de
  // la scène) }]. Aération, puits et escalier (reliés, fermés ou ouverts au jour) ; un accès comblé n'a pas de conduit.
  function _conduitsRoche(vols) {
    const h = _e.hauteur, out = [];
    (vols || []).forEach(function (v) {
      if (v.genre !== "poi" || !v.plafond || Number.isInteger(v.traverse)) return;
      if (v.acces && !v.ferme && !v.ciel) return;
      const ring = v.forme === "rond" ? _cercle(v, v.a) : _carre(v), S = _sommetPlafond(v, ring);
      if (S.roche) out.push({ ring: ring, y0: h, y1: S.cime });
    });
    return out;
  }

  // Conduits relus (volumes du niveau de la scène refaits, voisins refaits : altitudes, réglage « Niveaux »).
  function _majConduits() {
    const e = _e;
    e.conduitsRoche = _conduitsRoche(e.volPassages);
    e.conduitsMemo = null;
  }

  // Conduits qui traversent la tranche du niveau en cours (e.niveau ; un voisin sous _construireTuileVoisin, à
  // e.dyContexte au-dessus de la scène) → [{ ring (m), y0, y1 (m, repère de ce niveau) }] : puits ouverts au jour des
  // niveaux du dessous (toute la hauteur), conduits du niveau de la scène dans un voisin du dessus.
  function _conduitsTraversant() {
    const e = _e, n = e.niveau;
    if (!Number.isInteger(n)) return [];
    const memo = e.conduitsMemo || (e.conduitsMemo = new Map()), dy = n === e.sceneNiveau ? 0 : e.dyContexte || 0;
    const cle = n + "|" + dy + "|" + e.hauteur;
    if (memo.has(cle)) return memo.get(cle);
    const out = _puitsOuvertsSous().map(function (q) { return { ring: _carre(q), y0: 0, y1: e.hauteur }; });
    if (n !== e.sceneNiveau) {
      (e.conduitsRoche || []).forEach(function (c) {
        const y0 = Math.max(0, c.y0 - dy), y1 = Math.min(e.hauteur, c.y1 - dy);
        if (y1 - y0 > ENTRE.eps) out.push({ ring: c.ring, y0: y0, y1: y1 });
      });
    }
    memo.set(cle, out);
    return out;
  }

  // Volumes des galeries inclinées du niveau (e.pentes), si le type « jonction » est montré (filtres de la carte).
  function _volumesPentes() {
    const e = _e;
    if (!_typeTraceMontre("jonction")) return [];
    return (e.pentes || []).map(function (p) {
      return { genre: "pente", p: p, monte: p.dY > 0, sol: p.dY < 0, plafond: p.dY > 0, x: p.pts[0][0], y: p.pts[0][1],
        cx: (p.x0 + p.x1) / 2, cz: (p.z0 + p.z1) / 2, r: Math.hypot(p.x1 - p.x0, p.z1 - p.z0) / 2 };
    });
  }

  // ⚠️ contrat (décision produit) : plaque, épure et portail sans paroi de tube (KtaGalerie.placePassage passe
  // d'abord, sa paroi gagne toujours) se posent à plat sur la face verticale de structure DESSINÉE (filtres de la
  // carte appliqués : jamais contre un pilier masqué) la plus proche du POI, à FACE_STRUCTURE.portee m au plus, du
  // côté du POI (la face qui le regarde ; POI dans la structure : sa face la plus proche), en face de lui et gardée
  // sur la face quand elle est assez longue. Rien à portée : le panneau seul. Pilier, mur, mur en ligne, front et
  // types perso : les faces des prismes que la 3D dessine (_anneau, _pavesLigne), pas une copie.
  // 🩸 Une face peut être noyée dans une autre structure (mur sous un pilier, pavés d'un mur en ligne qui se
  // recouvrent aux coudes) : refusée si un point à `devant` m devant la forme (centre et bouts) tombe dans un contour.
  // Faces en grille de `cellule` m : seules celles des cases à portée du POI sont lues.
  const FACE_STRUCTURE = { portee: 3, cellule: 4, devant: 0.05 };

  // Demi-longueur (m) d'une forme murale le long de sa face, la plus grande qu'elle puisse prendre.
  function _demiForme(forme) {
    if (forme === "plaque") return PLAQUE.lMax / 2;
    if (forme === "ossuaire") return DIM_ACCES.ossuaireL / 2;
    return forme === "epure" ? EPURE.l / 2 : PORTAIL.l / 2;
  }

  // Faces verticales des structures (m) → { faces: [{ ax, az, ux, uz, l, r }], rings, gf, gr (grilles), c }.
  // Contours de sens positif : la normale extérieure d'une face est (uz, −ux), celle de _prisme.
  function _facesStructures(structures) {
    const sc = _e.sc, c = FACE_STRUCTURE.cellule, faces = [], rings = [], gf = new Map(), gr = new Map();
    const poser = function (g, k, x0, z0, x1, z1) {
      for (let gx = Math.floor(x0 / c); gx <= Math.floor(x1 / c); gx++) {
        for (let gz = Math.floor(z0 / c); gz <= Math.floor(z1 / c); gz++) {
          const cle = gx + "," + gz;
          if (!g.has(cle)) g.set(cle, []);
          g.get(cle).push(k);
        }
      }
    };
    structures.forEach(function (s) {
      if (!s || !Array.isArray(s.points) || s.type === "arc") return;
      const anneaux = _estLigne(s.type)
        ? _pavesLigne(s.points, sc, _epaisseurLigne(s.type)).map(function (q) { return q.ring; })
        : [_anneau(s.points, sc)];
      anneaux.forEach(function (ring) {
        if (ring.length < 3) return;
        const r = rings.length;
        rings.push(ring);
        let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (let i = 0; i < ring.length; i++) {
          const p = ring[i], q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
          x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]);
          if (l < 1e-6) continue;
          faces.push({ ax: p[0], az: p[1], ux: (q[0] - p[0]) / l, uz: (q[1] - p[1]) / l, l: l, r: r });
          poser(gf, faces.length - 1, Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]),
            Math.max(p[1], q[1]));
        }
        poser(gr, r, x0, z0, x1, z1);
      });
    });
    return { faces: faces, rings: rings, gf: gf, gr: gr, c: c };
  }

  // (x, z) (m) dans un contour de structure de F ?
  function _dansStructure(F, x, z) {
    const l = F.gr.get(Math.floor(x / F.c) + "," + Math.floor(z / F.c));
    if (!l) return false;
    for (let i = 0; i < l.length; i++) { if (_dansRing(F.rings[l[i]], x, z)) return true; }
    return false;
  }

  // Faces de F à FACE_STRUCTURE.portee m au plus de (px, pz) (m), du côté du point → [{ f, t (abscisse du point le
  // plus proche sur la face), d }], la plus proche d'abord.
  function _facesPres(F, px, pz) {
    const R = FACE_STRUCTURE.portee, c = F.c, vus = new Set(), out = [];
    for (let gx = Math.floor((px - R) / c); gx <= Math.floor((px + R) / c); gx++) {
      for (let gz = Math.floor((pz - R) / c); gz <= Math.floor((pz + R) / c); gz++) {
        const l = F.gf.get(gx + "," + gz) || [];
        for (let i = 0; i < l.length; i++) {
          if (vus.has(l[i])) continue;
          vus.add(l[i]);
          const f = F.faces[l[i]];
          const t = Math.max(0, Math.min(f.l, (px - f.ax) * f.ux + (pz - f.az) * f.uz));
          const qx = f.ax + f.ux * t, qz = f.az + f.uz * t, dist = Math.hypot(px - qx, pz - qz);
          // Côté du point : devant la face (normale extérieure (uz, −ux)), ou dans la structure.
          const devant = (px - qx) * f.uz - (pz - qz) * f.ux >= -1e-6;
          if (dist <= R && (devant || _dansRing(F.rings[f.r], px, pz))) out.push({ f: f, t: t, d: dist });
        }
      }
    }
    return out.sort(function (a, b) { return a.d - b.d; });
  }

  // Place d'une forme murale `forme` sur la face de structure la plus proche du POI en (x, y) (px) → place de
  // KtaGalerie.placePassage ({ x, y px : point de la face, ang : sens de la face, paroi : 1, structure : true }) |
  // null. ⚠️ contrat : paroi = 1 car la normale extérieure (uz, −ux) est −(−sin ang, cos ang) (_faceParoi).
  function _surStructure(F, x, y, forme) {
    const sc = _e.sc, L = _demiForme(forme), D = FACE_STRUCTURE.devant, cands = _facesPres(F, x / sc, y / sc);
    for (let k = 0; k < cands.length; k++) {
      const f = cands[k].f, tc = f.l >= 2 * L ? Math.max(L, Math.min(f.l - L, cands[k].t)) : f.l / 2;
      const libre = [tc - L, tc, tc + L].every(function (s) {
        return !_dansStructure(F, f.ax + f.ux * s + f.uz * D, f.az + f.uz * s - f.ux * D);
      });
      if (!libre) continue;
      return { x: (f.ax + f.ux * tc) * sc, y: (f.az + f.uz * tc) * sc, ang: Math.atan2(f.uz, f.ux), entree: 0,
        ramene: true, paroi: 1, structure: true };
    }
    return null;
  }

  // Volumes à portée construits, lointains libérés : la règle des tuiles (_gererTuiles).
  function _gererVolumes() {
    const e = _e;
    if (!e.volPassages || !e.volPassages.length) return;
    const c = _centreScene(), px = c.x, pz = c.z;
    const rVue = _rayonScene(), rGarde = rVue + 2 * TUILE;
    for (let i = 0; i < e.volPassages.length; i++) {
      const v = e.volPassages[i], d = Math.max(0, Math.hypot(v.cx - px, v.cz - pz) - v.r);
      if (d <= rVue) { if (!v.obj) _construireVolume(v); }
      else if (d > rGarde && v.obj) _libererVolume(v);
    }
  }

  function _libererVolume(v) {
    const e = _e;
    if (!v.obj) return;
    _sceneChangee();
    // 🩸 Après une perte du contexte, la scène a été remontée : un objet de l'ancienne n'est jamais libéré
    // (dispose() effacerait sur le nouveau contexte des objets qui n'en sont pas).
    if (v.obj.parent === e.scene) {
      v.obj.traverse(function (o) {
        if (o.geometry && !o.isSprite) o.geometry.dispose();
        // Un panneau (plaque unie) a sa texture ; le disque de ciel (maillage) rend sa géométrie ci-dessus, son
        // matériau est celui de la vue (_jour).
        if (o.isSprite && o.material) {
          if (o.userData.poi && (o.userData.texPanneau || o.material.map)) {
            (o.userData.texPanneau || o.material.map).dispose();
          }
          o.material.dispose();
        }
        if (o.isSprite) e.panneaux.delete(o);
        if (o.userData.plaqueCle !== undefined) _rendrePlaque(o.userData.plaqueCle);   // texture partagée par contenu
      });
      e.scene.remove(v.obj);
      e.sale = true;
    }
    v.obj = null;
  }

  function _couleurFixe(hex) {
    const k = "fixe|" + hex;
    let c = _e.couleurs.get(k);
    if (!c) { c = new THREE.Color(hex); _e.couleurs.set(k, c); }
    return c;
  }

  // Repère du volume (m) : s le long de v.dir (la galerie ; en travers pour un escalier en niche), t en travers de s,
  // centre (v.cx, v.cz).
  function _repere(v) {
    const ux = Math.cos(v.dir || 0), uz = Math.sin(v.dir || 0);
    return function (s, t) { return [v.cx + ux * s - uz * t, v.cz + uz * s + ux * t]; };
  }

  function _sensPositif(ring) {
    let aire = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) aire += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    return aire < 0 ? ring.slice().reverse() : ring;
  }

  // Pavé (repère du volume) de s0..s1 × t0..t1, de y0 à y1, dessus et dessous compris (échelons vus d'en bas).
  // `m`, `u0` facultatifs : coordonnées de texture comme _prisme (dessous : projection monde / m).
  function _pave(lot, Q, s0, s1, t0, t1, y0, y1, col, m, u0) {
    const ring = _sensPositif([Q(s0, t0), Q(s1, t0), Q(s1, t1), Q(s0, t1)]);
    _prisme(lot, ring, y0, y1, col, true, m, u0);
    lot.quad([ring[0][0], y0, ring[0][1]], [ring[1][0], y0, ring[1][1]], [ring[2][0], y0, ring[2][1]],
      [ring[3][0], y0, ring[3][1]], [0, -1, 0], col, m ? [ring[0][0] / m, ring[0][1] / m, ring[1][0] / m,
        ring[1][1] / m, ring[2][0] / m, ring[2][1] / m, ring[3][0] / m, ring[3][1] / m] : undefined);
  }

  // Paroi de y0 à y1 (m), matériau `paroi` (pierre de taille ou moellons, _paroiTexturee). ⚠️ contrat :
  // coordonnées de texture en MÈTRES, u le long de la paroi (projection sur sa direction : deux tronçons alignés se
  // suivent sans saut), v = hauteur depuis le sol (une assise part toujours de y = 0) ; la taille du motif est la
  // `repeat` de la texture, jamais la géométrie : aucun étirement quand la hauteur change, et la bascule 🧱 ne
  // refait rien ici. `col` : paroi unie à cette couleur, sans coordonnées de texture (matériau `paroiUnie`).
  function _paroiY(lot, p, q, y0, y1, col) {
    const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
    if (l < 1e-6 || y1 <= y0) return;
    const u0 = (p[0] * dx + p[1] * dz) / l, u1 = u0 + l;
    if (lot.ombre && !col) { _faceOmbree(lot, p, q, y0, y1, [-dz / l, 0, dx / l], BLANC, u0, u1, 1); return; }
    lot.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], [-dz / l, 0, dx / l],
      col || BLANC, col ? undefined : [u0, y0, u1, y0, u1, y1, u0, y1]);
  }

  function _quadPlat(lot, ring, y, col) {
    lot.quad([ring[0][0], y, ring[0][1]], [ring[1][0], y, ring[1][1]], [ring[2][0], y, ring[2][1]],
      [ring[3][0], y, ring[3][1]], [0, 1, 0], col || BLANC);
  }

  // Disque de ciel (sommet d'un puits de surface ouvert) : dégradé clair, non éclairé, une texture et un matériau
  // pour la vue (_jour).
  const COULEURS_CIEL = ["#fdfbf3", "#d5e2ee"];   // couleurs de la scène (jour au bout du puits), pas de l'UI
  // `plein` : part du côté du conduit que le disque occupe ; `echelle` m : retrait depuis la paroi quand une échelle
  // la longe (ses montants sont à 0,15 m, _echellePuits) ; `sous` m : sous le sommet du conduit.
  const JOUR = { plein: 0.95, echelle: 0.17, sous: 0.05 };
  function _texCiel() {
    const n = 64, cv = document.createElement("canvas");
    cv.width = n; cv.height = n;
    const ctx = cv.getContext("2d"), g = ctx.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    g.addColorStop(0, COULEURS_CIEL[0]);
    g.addColorStop(0.75, COULEURS_CIEL[1]);
    g.addColorStop(1, "rgba(213, 226, 238, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, n, n);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // Disque de ciel posé dans le groupe g : centre (x, z), diamètre d (m), sommet du conduit à `cime`.
  // ⚠️ contrat : maillage HORIZONTAL, non éclairé, hors brouillard, vu d'en bas comme d'en haut (vue d'édition), qui
  // tient entre les montants d'une échelle (JOUR.echelle). 🩸 Un sprite fait face à la caméra : regardé en biais, il
  // basculait dans le conduit et les montants de l'échelle, noirs à cette distance, le tranchaient d'un bord net.
  // 🩸 Profondeur plafonnée au plan lointain et maillage jamais écarté par le champ : camera.far suit la portée, un
  // conduit plus haut qu'elle perdrait son jour, et ce plan, oblique par rapport au disque, le couperait d'un trait.
  function _jour(g, x, z, d, cime) {
    const e = _e;
    if (!e.texCiel) e.texCiel = _texCiel();
    if (!e.matCiel) {
      e.matCiel = new THREE.MeshBasicMaterial({ map: e.texCiel, fog: false, depthWrite: false, toneMapped: false,
        transparent: true, side: THREE.DoubleSide });
      e.matCiel.onBeforeCompile = function (sh) {
        sh.vertexShader = sh.vertexShader.replace("#include <project_vertex>",
          "#include <project_vertex>\n\tgl_Position.z = min( gl_Position.z, gl_Position.w * 0.999999 );");
      };
    }
    const geo = new THREE.PlaneGeometry(d, d);
    geo.rotateX(Math.PI / 2);
    const me = new THREE.Mesh(geo, e.matCiel);
    me.position.set(x, cime - JOUR.sous, z);
    me.renderOrder = 2;
    me.frustumCulled = false;
    me.userData.famille = "ciel";
    g.add(me);
  }

  function _construireVolume(v) {
    const e = _e, lots = { parois: new Lot(), paroisPente: new Lot(), opaque: new Lot(), lumineux: new Lot(),
      sol: new Lot(), plafond: new Lot(), plafondConduit: new Lot(), trous: {} };
    const g = new THREE.Group();
    g.userData.famille = "passage";
    if (v.genre === "pente") _pente(v, lots); else if (v.acces) _acces(v, lots, g); else _puits(v, lots, g);
    // Volume d'un voisin (_construireVolumeVoisin) : sans bouches (le gabarit trouerait le sol du niveau actif, que
    // rien ne masque encore quand elles se dessinent), coupé à la tranche montrée.
    const vv = e.volumeVoisin;
    const ajouter = function (lot, mat, ordre, famille) {
      if (vv && (famille === "boucheSol" || famille === "bouchePlafond")) return;
      const geo = (vv && vv.coupe ? lot.couper(vv.coupe[0], vv.coupe[1]) : lot).geometrie();
      if (!geo) return;
      const me = new THREE.Mesh(geo, mat);
      me.renderOrder = ordre;
      me.matrixAutoUpdate = false;
      me.userData.famille = famille;
      if (famille === "paroiPente") me.visible = e.vue !== "plongee";
      g.add(me);
    };
    ajouter(lots.sol, e.mats.boucheSol, -1, "boucheSol");
    ajouter(lots.plafond, e.mats.bouchePlafond, -1, "bouchePlafond");
    ajouter(lots.plafondConduit, e.mats.bouchePlafondConduit, -1, "bouchePlafond");
    // Trémie d'une galerie inclinée (_tremiePente) ; jamais sur un volume de voisin (gabarit du niveau actif).
    if (!vv) Object.keys(lots.trous).forEach(function (b) { ajouter(lots.trous[b], _matTrou(Number(b)), -1, "trou"); });
    if (lots.parois.p.length || lots.paroisPente.p.length) _paroiTexturee();
    ajouter(lots.parois, e.mats.paroi, 0, "paroiPassage");
    ajouter(lots.paroisPente, e.mats.paroi, 0, "paroiPente");
    ajouter(lots.opaque, e.mats.opaque, 0, "passage");
    ajouter(lots.lumineux, e.mats.lumineux, 1, "cadre");
    if (v.acces) _ajouterAcces(lots, ajouter);
    let y0 = Infinity, y1 = -Infinity;
    [lots.parois, lots.paroisPente, lots.opaque].forEach(function (l) {
      for (let i = 1; i < l.p.length; i += 3) { y0 = Math.min(y0, l.p[i]); y1 = Math.max(y1, l.p[i]); }
    });
    const n = function (l) { return l.p.length / 9; };
    v.stats = { triangles: n(lots.parois) + n(lots.paroisPente) + n(lots.opaque) + n(lots.lumineux),
      bouchesSol: n(lots.sol),
      bouchesPlafond: n(lots.plafond) + n(lots.plafondConduit), conduit: v.conduit || null,
      cadre: n(lots.lumineux) > 0, yMin: Number.isFinite(y0) ? +y0.toFixed(2) : null,
      yMax: Number.isFinite(y1) ? +y1.toFixed(2) : null,
      cielVu: g.children.some(function (o) { return o.userData.famille === "ciel"; }),
      marches: v.relMarches || null };
    if (v.acces) Object.assign(v.stats, _statsAcces(v, lots, g));
    // Masse au sol : un volume sans bouche ni trémie (formes des POI : plaque, ossuaire, outil, fontis, véhicule,
    // porte…) est posé sur le sol local à son centre ; un passage troué (puits, galerie inclinée) reste au sol du
    // niveau (ses bouches marquent le gabarit à y = 0). La chatière suit le sol point par point (_coupesChatiere).
    if (!vv && v.genre !== "pente" && !v.chatiere && !n(lots.sol) && !n(lots.plafond) && !n(lots.plafondConduit) &&
        !Object.keys(lots.trous).length && Number.isFinite(v.cx) && Number.isFinite(v.cz)) {
      g.position.y = _solMasse(v.cx, v.cz);
      v.stats.solLocal = +g.position.y.toFixed(3);
    }
    e.scene.add(g);
    v.obj = g;
    e.sale = true;
  }

  function _puits(v, lots, g) {
    const e = _e, h = e.hauteur, L = VOLUME.long, Q = _repere(v), a = v.a, b = v.b, X = v.ext || {};
    const ring = _sensPositif([Q(-a, -b), Q(a, -b), Q(a, b), Q(-a, b)]);
    const murs = function (y0, y1) {
      for (let k = 0; k < 4; k++) _paroiY(lots.parois, ring[k], ring[(k + 1) % 4], y0, y1);
    };
    // Parois de notre sol au plafond du niveau lié dessous ; vers le haut, jusqu'au sommet du conduit (_sommetPlafond).
    // Puits ouvert d'un niveau du dessous (_puitsTraversants) : de son plafond (v.fond), sans marches.
    const trav = Number.isInteger(v.traverse);
    const fond = trav ? v.fond : Number.isFinite(X.basParoi) ? Math.min(X.basParoi, 0) : -L;
    const S = v.plafond ? _sommetPlafond(v, ring) : { cime: h, roche: false }, cime = S.cime;
    if (v.sol) { murs(fond, 0); _quadPlat(lots.sol, ring, 0); }
    if (v.plafond) { murs(h, cime); _quadPlat(S.roche ? lots.plafondConduit : lots.plafond, ring, h); }
    if (trav) {
      _paroisDansRoche(lots.parois, ring, 0, h);
      (v.solsEntre || []).forEach(function (y) {
        _quadPlat(lots.trous[GABARIT.vSolBas] || (lots.trous[GABARIT.vSolBas] = new Lot()), ring, y);
      });
    } else if (v.forme === "escalier") _marches(v, lots.opaque, Q, _couleurFixe(COULEUR_CALCAIRE));
    if (v.echelons && trav) {
      // Dans les parois seulement : rien ne pend dans notre galerie.
      _echellePuits(v, lots.opaque, Q, _couleurFixe(COULEUR_FER), [v.pied, 0]);
      _echellePuits(v, lots.opaque, Q, _couleurFixe(COULEUR_FER), [h, cime]);
    } else if (v.echelons) _echellePuits(v, lots.opaque, Q, _couleurFixe(COULEUR_FER));
    if (v.grille) {
      // Grille au-dessus du plafond : barreaux croisés tous les 15 cm.
      const fer = _couleurFixe(COULEUR_FER), y = h + 0.25;
      for (let k = -2; k <= 2; k++) {
        const c = k * 0.15;
        _pave(lots.opaque, Q, -a, a, c - 0.015, c + 0.015, y, y + 0.03, fer);
        _pave(lots.opaque, Q, c - 0.015, c + 0.015, -b, b, y + 0.03, y + 0.06, fer);
      }
    }
    if (v.ciel) {
      const c = Q(0, 0), cote = Math.min(a, b);
      _jour(g, c[0], c[1], 2 * (v.echelons ? cote - JOUR.echelle : cote * JOUR.plein), cime);
    }
    if (v.passage) {
      // Cadre doré au sol autour de la bouche (accent sombre, non éclairé : lisible hors du faisceau).
      const or = _couleurFixe(_jetonsSombres().accent), y = 0.025;
      const a1 = a + VOLUME.marge, b1 = b + VOLUME.marge, a2 = a1 + VOLUME.cadre, b2 = b1 + VOLUME.cadre;
      [[-a2, a2, -b2, -b1], [-a2, a2, b1, b2], [-a2, -a1, -b1, b1], [a1, a2, -b1, b1]].forEach(function (r) {
        _quadPlat(lots.lumineux, _sensPositif([Q(r[0], r[2]), Q(r[1], r[2]), Q(r[1], r[3]), Q(r[0], r[3])]), y, or);
      });
    }
  }

  // Parois du contour `ring` (m) de y0 à y1, là seulement où il passe dans la roche du niveau en cours (hors de son
  // vide, _videDe) : le puits ouvert d'un niveau du dessous à cheval sur une galerie y reste un conduit fermé du côté
  // de la roche, ouvert du côté de la galerie (sa paroi de tube est coupée sur l'emprise : _conduitsTraversant).
  // Rendu structures (vide partout) : rien. Bords du vide cherchés à CONDUIT.fin m près le long de chaque côté.
  const CONDUIT = { pas: 0.1, fin: 0.002 };
  function _paroisDansRoche(lot, ring, y0, y1) {
    const e = _e, V = _videDe(e.niveau), sc = e.sc;
    if (V.partout) return;
    const roche = function (p, q, t) {
      return !V.vide((p[0] + (q[0] - p[0]) * t) * sc, (p[1] + (q[1] - p[1]) * t) * sc);
    };
    for (let k = 0; k < ring.length; k++) {
      const p = ring[k], q = ring[(k + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l < 1e-6) continue;
      const n = Math.max(1, Math.ceil(l / CONDUIT.pas)), bornes = [0];
      let avant = roche(p, q, 0.5 / n);
      const etats = [avant];
      for (let i = 1; i < n; i++) {
        const ici = roche(p, q, (i + 0.5) / n);
        if (ici !== avant) {
          // Bord du vide entre deux sondes : par dichotomie.
          let a = (i - 0.5) / n, b = (i + 0.5) / n;
          while ((b - a) * l > CONDUIT.fin) {
            const m = (a + b) / 2;
            if (roche(p, q, m) === avant) a = m; else b = m;
          }
          bornes.push((a + b) / 2);
          etats.push(ici);
          avant = ici;
        }
      }
      bornes.push(1);
      etats.forEach(function (dansRoche, i) {
        if (!dansRoche) return;
        const t0 = bornes[i], t1 = bornes[i + 1];
        _paroiY(lot, [p[0] + (q[0] - p[0]) * t0, p[1] + (q[1] - p[1]) * t0],
          [p[0] + (q[0] - p[0]) * t1, p[1] + (q[1] - p[1]) * t1], y0, y1);
      });
    }
  }

  // Sommet (m) d'un conduit ouvert dans le plafond (contour `ring`, m) → { cime, roche } ; relevé dans v.conduit.
  // ⚠️ contrat (décision produit) : niveau du dessus = le niveau lié le plus proche au-dessus (_etenduePassage) ; sans
  // niveau lié (aération d'un seul niveau ; ni accès ni puits de surface), le niveau juste au-dessus
  // (_niveauxEdition), montré ou non. Toute l'emprise dans son vide (_videDe : galerie au droit du puits ; en
  // structures, galeries et chambres) :
  // le conduit DÉBOUCHE à son sol (au moins à notre plafond : écart nul ou négatif, rien à traverser). Sinon il
  // traverse sa roche : parois jusqu'à VOLUME.long au-delà de notre plafond (ou du sol lié, s'il est plus haut),
  // qui se perdent dans le noir, et bouche au bit GABARIT.conduit : les sols et plafonds des voisins du dessus ne se
  // dessinent pas en travers (_matsVoisins). Accès, rien au-dessus : VOLUME.long.
  // Puits ouvert au jour (ciel) sous d'autres niveaux (_niveauxEdition, montrés ou non) : il les traverse tous, galerie
  // ou roche, jusqu'à VOLUME.long au-dessus du plafond du plus haut (le jour est au-delà), bouche au bit
  // GABARIT.conduit : aucun sol ni plafond du dessus ne ferme le ciel. Sans niveau au-dessus : VOLUME.long. Même
  // sommet vu d'un niveau qu'il traverse (_puitsTraversants).
  // Une galerie du dessus qui ne couvre qu'une partie de l'emprise ne ferme pas le conduit : ses parois de tube sont
  // coupées sur l'emprise (_conduitsRoche).
  function _sommetPlafond(v, ring) {
    const e = _e, h = e.hauteur, L = VOLUME.long, X = v.ext || {};
    const base = Number.isFinite(X.haut) ? Math.max(X.haut, h) : h;
    if (v.ciel) {
      const l = _niveauxEdition(), i = l.indexOf(e.niveau);
      let toit = null, haut = null;
      l.slice(0, Math.max(i, 0)).forEach(function (m) {
        const t = _altitudeVoisin(m).dy + _hauteurDuNiveau(m);
        if (toit === null || t > toit) { toit = t; haut = m; }
      });
      const rc = toit === null ? { cime: base + L, roche: false } : { cime: Math.max(toit, base) + L, roche: true };
      v.conduit = { cime: +rc.cime.toFixed(3), roche: rc.roche, niveau: haut, jour: true };
      return rc;
    }
    let n = null, dy = null;
    if (Number.isFinite(X.haut) && Number.isInteger(X.niveauHaut)) { n = X.niveauHaut; dy = X.haut; }
    else if (!v.acces) {
      const l = _niveauxEdition(), i = l.indexOf(e.niveau);
      if (i > 0) { n = l[i - 1]; dy = _altitudeVoisin(n).dy; }
    }
    let r = { cime: base + L, roche: false };
    if (n !== null) {
      // Rendu structures (vide partout pour les sols et les parois) : le vide du modèle mixte, galeries et chambres du
      // niveau du dessus ; ailleurs, c'est sa roche.
      const V = e.rendu === "structures" && window.KtaGalerie ? (function () {
        const m = window.KtaGalerie.modele(n, true);
        return { partout: false, vide: function (x, y) { return !!m && (m.dedans(x, y) || m.enChambre(x, y)); } };
      })() : _videDe(n), sc = e.sc;
      let cx = 0, cz = 0;
      ring.forEach(function (q) { cx += q[0] / ring.length; cz += q[1] / ring.length; });
      const pts = [[cx, cz]].concat(ring.map(function (q) {
        return [cx + (q[0] - cx) * 0.95, cz + (q[1] - cz) * 0.95];
      }));
      const debouche = V.partout || pts.every(function (q) { return V.vide(q[0] * sc, q[1] * sc); });
      r = debouche ? { cime: Math.max(dy, h), roche: false } : { cime: base + L, roche: true };
    }
    v.conduit = { cime: +r.cime.toFixed(3), roche: r.roche, niveau: n };
    return r;
  }

  // Marches d'une cage d'escalier, le long de s : vers le haut (du sol, à travers le plafond) et / ou vers le
  // bas (du sol dans le puits) ; entre trois niveaux, une volée par moitié de largeur.
  // ⚠️ contrat : toute volée part de s = −a (pied de celle qui monte, haut de celle qui descend : l'entrée, côte à
  // côte entre trois niveaux) ; _volumesDuNiveau oriente le repère pour que −a soit le côté d'entrée de la place
  // (KtaGalerie.placePassage > entree : la paroi d'une niche ; dans l'axe, où la galerie continue le plus longtemps,
  // égalité : sens du tracé).
  // Volée qui monte : jusqu'au sol du niveau lié dessus ; qui descend : jusqu'au sol du niveau lié dessous
  // (_etenduePassage, au moins 0,3 m) ; sans ce niveau, à 0,4 m au-delà du plafond ou du sol.
  function _marches(v, lot, Q, col) {
    const h = _e.hauteur, n = VOLUME.marches, a = v.a, b = v.b, pas = 2 * a / n, X = v.ext || {};
    const haut = (Number.isFinite(X.haut) ? Math.max(X.haut, 0.3) : h + 0.4) / n;
    const bas = (Number.isFinite(X.bas) ? Math.max(-X.bas, 0.3) : h + 0.4) / n;
    const pied = -Math.max(n * bas, Number.isFinite(X.bas) ? 0 : VOLUME.long);
    const monte = v.plafond && !v.grille, deux = monte && v.sol;
    // Relevé (etat().volumes, checkup) : centre [x, z] des sommets les plus hauts posés depuis l'indice i0.
    const plusHaut = function (i0) {
      let best = -Infinity, sx = 0, sz = 0, nb = 0;
      for (let i = i0; i < lot.p.length; i += 3) {
        const y = lot.p[i + 1];
        if (y > best + 1e-6) { best = y; sx = 0; sz = 0; nb = 0; }
        if (y >= best - 1e-6) { sx += lot.p[i]; sz += lot.p[i + 2]; nb++; }
      }
      return nb ? [+(sx / nb).toFixed(3), +(sz / nb).toFixed(3)] : null;
    };
    const rel = { haut: null, entreeBas: null };
    let i0 = lot.p.length;
    if (monte) {
      for (let k = 0; k < n; k++) {
        const s0 = -a + k * pas;
        _pave(lot, Q, s0, s0 + pas, deux ? 0 : -b, b, 0, (k + 1) * haut, col);
      }
      rel.haut = plusHaut(i0);
    }
    i0 = lot.p.length;
    if (v.sol) {
      for (let k = 0; k < n; k++) {
        const s0 = -a + k * pas;
        if (-(k + 1) * bas - pied > 1e-3) _pave(lot, Q, s0, s0 + pas, -b, deux ? 0 : b, pied, -(k + 1) * bas, col);
      }
      rel.entreeBas = plusHaut(i0);
    }
    v.relMarches = rel;   // haut de la volée qui monte ; marche d'entrée (la plus haute) de celle qui descend
  }

  // Échelle scellée contre une paroi : échelons tous les VOLUME.echelon m et deux montants ; vers le bas, les montants
  // dépassent du sol d'un mètre (la sortie).
  // `bornes` [bas, haut] (m, facultatif) : échelons et montants entre les deux, sans sortie.
  function _echellePuits(v, lot, Q, col, bornes) {
    const h = _e.hauteur, L = VOLUME.long, tw = -v.b + 0.12, X = v.ext || {};
    // Du sol du niveau lié dessous au sol du niveau lié dessus (montants d'un mètre au-delà : la sortie) ; sans
    // niveau de ce côté, VOLUME.long.
    const cime = Number.isFinite(X.haut) ? Math.max(X.haut, h) : h + L;
    const yA = bornes ? bornes[0] : v.sol ? (Number.isFinite(X.bas) ? Math.min(X.bas, 0) : -L) : 0;
    const yB = bornes ? bornes[1] : v.plafond ? cime + (Number.isFinite(X.haut) ? 1 : 0) : 1;
    const yR = bornes ? bornes[1] : v.plafond ? cime : 0;
    for (let y = yA + VOLUME.echelon / 2; y <= yR; y += VOLUME.echelon) {
      _pave(lot, Q, -0.2, 0.2, tw - 0.02, tw + 0.02, y - 0.02, y + 0.02, col);
    }
    _pave(lot, Q, -0.25, -0.2, tw - 0.03, tw + 0.03, yA, yB, col);
    _pave(lot, Q, 0.2, 0.25, tw - 0.03, tw + 0.03, yA, yB, col);
  }

  // Galerie inclinée d'un tracé jonction (contrat : _pentesDuNiveau ; géométrie : KtaGalerie.pente), en moellons :
  // sol en pente sur toute la longueur, ruban à la couleur du canon au milieu ; parois et plafond seulement hors de la
  // tranche [0, h] du niveau. En descente : tranchée sous le sol (bouche au sol jusqu'à tOuvert), puis galerie couverte
  // sous lui. En montée : bouche au plafond et talus sous la rampe jusqu'à tOuvert, parois et plafond au-dessus du
  // plafond du niveau. Le bout d'en face reste ouvert : la scène a basculé avant d'y arriver (_suivrePente).
  // Parois et plafond du tube (lot paroisPente, famille « paroiPente ») cachés en vue d'édition (_paroisPenteVue) :
  // vus d'en haut, ce ne sont que des murs qui dépassent du niveau ; le sol en pente et son ruban restent.
  function _pente(v, lots) {
    const p = v.p, dY = p.dY, hA = p.hA, tO = p.tOuvert, col = _couleur("traces", "jonction", "color");
    const W = function (t) { return window.KtaGalerie.demiPente(p, t); };
    // Parois verticales posées (m, relevé du checkup : etat().volumes[].paroisPente) : [x0, z0, x1, z1, bas, haut].
    v.paroisPente = [];
    const mur = function (P, Q, y0p, y1p, y0q, y1q) {
      if (y1p - y0p < 1e-3 && y1q - y0q < 1e-3) return;
      _paroiPente(lots.paroisPente, P, Q, y0p, y1p, y0q, y1q);
      v.paroisPente.push([+P[0].toFixed(3), +P[1].toFixed(3), +Q[0].toFixed(3), +Q[1].toFixed(3),
        +Math.min(y0p, y0q).toFixed(3), +Math.max(y1p, y1q).toFixed(3)]);
    };
    const ys = function (t) { return dY * t; };
    const yc = function (t) { return dY * t + hA + (p.hB - hA) * t; };
    const plans = _e.volumeVoisin ? [] : _plansTremie(p);
    const st = [];   // stations (m) : sommets du tracé et bout de la part ouverte
    for (let i = 0; i < p.ptsM.length; i++) {
      const t = p.cum[i] / p.tot;
      if (i > 0 && st[st.length - 1].t < tO - 1e-6 && t > tO + 1e-6) {
        const a = p.ptsM[i - 1], b = p.ptsM[i], k = (tO * p.tot - p.cum[i - 1]) / (p.cum[i] - p.cum[i - 1]);
        st.push({ x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, t: tO });
      }
      st.push({ x: p.ptsM[i][0], z: p.ptsM[i][1], t: t });
    }
    // Zone jonction traversée : la chambre en pente remplace la galerie inclinée sur ce qu'elle couvre (_zoneJonction) ;
    // stations ajoutées là où le tracé franchit son bord.
    (p.zones || []).forEach(function (en) {
      for (let i = st.length - 2; i >= 0; i--) {
        const A = st[i], B = st[i + 1], cps = [];
        for (let k = 0, j = en.ring.length - 1; k < en.ring.length; j = k++) {
          const a = en.ring[j], b = en.ring[k], ex = b[0] - a[0], ez = b[1] - a[1];
          const dx = B.x - A.x, dz = B.z - A.z, den = dx * ez - dz * ex;
          if (Math.abs(den) < 1e-12) continue;
          const t = ((a[0] - A.x) * ez - (a[1] - A.z) * ex) / den, u = ((a[0] - A.x) * dz - (a[1] - A.z) * dx) / den;
          if (t > 1e-6 && t < 1 - 1e-6 && u >= 0 && u <= 1) cps.push(t);
        }
        cps.sort(function (a, b) { return b - a; }).forEach(function (t) {
          st.splice(i + 1, 0, { x: A.x + (B.x - A.x) * t, z: A.z + (B.z - A.z) * t, t: A.t + (B.t - A.t) * t });
        });
      }
    });
    const norme = function (n) { const l = Math.hypot(n[0], n[1], n[2]); return [n[0] / l, n[1] / l, n[2] / l]; };
    let pied = null;
    for (let i = 0; i + 1 < st.length; i++) {
      const A = st[i], B = st[i + 1], dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      if (_zoneDePente(p, (A.x + B.x) / 2, (A.z + B.z) / 2)) continue;
      const ux = dx / l, uz = dz / l, nx = -uz, nz = ux, ouvert = B.t <= tO + 1e-6;
      const G = function (S, c) { return [S.x + nx * c, S.z + nz * c]; };
      const wA = W(A.t), wB = W(B.t);
      const gA = G(A, -wA), dA = G(A, wA), gB = G(B, -wB), dB = G(B, wB);
      const yA = ys(A.t), yB = ys(B.t), uA = A.t * p.tot, uB = B.t * p.tot, k = (yB - yA) / l;
      plans.forEach(function (q) { _tremiePente(lots.trous, q, A, B, wA, wB, ys, yc, G); });
      const haut = norme([-ux * k, 1, -uz * k]), bas = norme([ux * k, -1, uz * k]);
      lots.parois.quad([gA[0], yA, gA[1]], [gB[0], yB, gB[1]], [dB[0], yB, dB[1]], [dA[0], yA, dA[1]], haut, BLANC,
        [uA, -wA, uB, -wB, uB, wB, uA, wA]);
      const r = LARGEUR_TRACE / 2, rgA = G(A, -r), rdA = G(A, r), rgB = G(B, -r), rdB = G(B, r);
      lots.opaque.quad([rgA[0], yA + 0.03, rgA[1]], [rgB[0], yB + 0.03, rgB[1]], [rdB[0], yB + 0.03, rdB[1]],
        [rdA[0], yA + 0.03, rdA[1]], haut, col);
      if (dY < 0) {
        mur(gA, gB, yA, Math.min(yc(A.t), 0), yB, Math.min(yc(B.t), 0));
        mur(dA, dB, yA, Math.min(yc(A.t), 0), yB, Math.min(yc(B.t), 0));
        if (ouvert) _quadPlat(lots.sol, [gA, gB, dB, dA], 0);
        else {
          lots.paroisPente.quad([gA[0], yc(A.t), gA[1]], [gB[0], yc(B.t), gB[1]], [dB[0], yc(B.t), dB[1]],
            [dA[0], yc(A.t), dA[1]], bas, BLANC, [uA, -wA, uB, -wB, uB, wB, uA, wA]);
        }
      } else if (dY > 0) {
        mur(gA, gB, Math.max(yA, hA), yc(A.t), Math.max(yB, hA), yc(B.t));
        mur(dA, dB, Math.max(yA, hA), yc(A.t), Math.max(yB, hA), yc(B.t));
        lots.paroisPente.quad([gA[0], yc(A.t), gA[1]], [gB[0], yc(B.t), gB[1]], [dB[0], yc(B.t), dB[1]],
          [dA[0], yc(A.t), dA[1]], bas, BLANC, [uA, -wA, uB, -wB, uB, wB, uA, wA]);
        if (ouvert) {
          _quadPlat(lots.plafond, [gA, gB, dB, dA], hA);
          const wtA = wA - PENTE.talus, wt = wB - PENTE.talus;
          mur(G(A, -wtA), G(B, -wt), 0, yA, 0, yB);
          mur(G(A, wtA), G(B, wt), 0, yA, 0, yB);
          if (tO < 1 && Math.abs(B.t - tO) < 1e-6) pied = { B: B, ux: ux, uz: uz, G: G, wt: wt };
        }
      }
    }
    // Pied du talus (montée) : face verticale sous le bout de la part ouverte, en retrait (paroi du modèle galerie).
    if (pied) {
      const c = { x: pied.B.x - pied.ux * PENTE.talus, z: pied.B.z - pied.uz * PENTE.talus };
      mur(pied.G(c, -pied.wt), pied.G(c, pied.wt), 0, hA, 0, hA);
    }
  }

  // ⚠️ contrat (décision produit) : trémie d'une galerie inclinée. Sol et plafond d'un niveau voisin montré
  // (_montresAlt, lus à leur source comme _zoneJonction) qui passent DANS la galerie, strictement entre son sol et son
  // plafond, ne s'y dessinent pas : trou plat du gabarit à leur bit (_matTrou, _matsVoisins) sur la bande de la
  // galerie, là seulement où le plan est dans sa section. En montant comme en descendant, rien ne coupe la vue ni la
  // tête ; plafond et parois de la galerie restent (sans gabarit) : rien d'ouvert sur le noir. Galerie d'un voisin
  // (_construireVolumeVoisin) : aucun trou. La zone jonction traversée pose les siens sur toute son emprise.
  // → [{ bit, y }] (m, repère du niveau de la scène) des plans qui recoupent la hauteur de la galerie p.
  function _plansTremie(p) {
    const out = [], bas = Math.min(0, p.dY), haut = Math.max(p.hA, p.dY + p.hB);
    _montresAlt().forEach(function (v) {
      if (v.actif) return;
      const b = _bitsVoisin(v.dessus);
      [[b.sol, v.dy], [b.plafond, v.dy + v.h]].forEach(function (q) {
        if (q[1] > bas + ENTRE.eps && q[1] < haut - ENTRE.eps) out.push({ bit: q[0], y: q[1] });
      });
    });
    return out;
  }

  // Trou du plan q sur le tronçon A → B de la galerie inclinée (demi-largeurs wA, wB ; sol ys(t), plafond yc(t) ;
  // G(station, décalage) : point latéral), sur la part où ys < q.y < yc (deux fonctions affines de la part du tronçon).
  function _tremiePente(trous, q, A, B, wA, wB, ys, yc, G) {
    let lo = 0, hi = 1;
    const borner = function (fa, fb) {   // garder où f > 0, f affine de fa (k = 0) à fb (k = 1)
      if (fa > ENTRE.eps && fb > ENTRE.eps) return;
      if (fa <= ENTRE.eps && fb <= ENTRE.eps) { hi = -1; return; }
      const k0 = (fa - ENTRE.eps) / (fa - fb);
      if (fa > fb) hi = Math.min(hi, k0); else lo = Math.max(lo, k0);
    };
    borner(q.y - ys(A.t), q.y - ys(B.t));
    borner(yc(A.t) - q.y, yc(B.t) - q.y);
    if (hi - lo < 1e-6) return;
    const S = function (k) {
      return { x: A.x + (B.x - A.x) * k, z: A.z + (B.z - A.z) * k };
    };
    const a = S(lo), b = S(hi), wa = wA + (wB - wA) * lo, wb = wA + (wB - wA) * hi;
    _quadPlat(trous[q.bit] || (trous[q.bit] = new Lot()), [G(a, -wa), G(b, -wb), G(b, wb), G(a, wa)], q.y);
  }

  // Paroi verticale de P à Q (m) dont le bas et le haut varient le long du mur (y0p, y1p en P ; y0q, y1q en Q).
  function _paroiPente(lot, P, Q, y0p, y1p, y0q, y1q) {
    if (y1p - y0p < 1e-4 && y1q - y0q < 1e-4) return;
    const dx = Q[0] - P[0], dz = Q[1] - P[1], l = Math.hypot(dx, dz);
    if (l < 1e-6) return;
    const u0 = (P[0] * dx + P[1] * dz) / l, u1 = u0 + l;
    lot.quad([P[0], y0p, P[1]], [Q[0], y0q, Q[1]], [Q[0], y1q, Q[1]], [P[0], y1p, P[1]], [-dz / l, 0, dx / l], BLANC,
      [u0, y0p, u1, y0q, u1, y1q, u0, y1p]);
  }

  // ── Accès de surface sans passage (esf, pef, pb, pc, psf, ps, pe, cao, caf) ──────────────────────────────
  // ⚠️ contrat (décision produit) : un volume à la place d'un passage (KtaGalerie.placePassage : le POI ramené dans
  // le tube, sur l'axe pour une porte, en niche pour esf ; _volumesDuNiveau), panneau au-dessus ; jamais de 🪜, de
  // cadre doré ni d'itinéraire (aucun moyen : KtaPoiJonction.moyen).
  //   esf / pef : cage à marches ou puits à échelons d'eso / peo, fermés par une dalle sombre (DIM_ACCES.fermeY) ;
  //   pb : dalle maçonnée au ras du plafond, sans bouche ;
  //   pc / psf : bouche au plafond (carrée / ronde) remplie de remblais, cône d'éboulis au sol, poussé vers la paroi
  //   du côté du POI dans un tube pour laisser un corps (ACCES_DIM.bassinLibre) en face (KtaGalerie.placePassage >
  //   cone : v.cone) ; il arrête le pas, on passe à côté ;
  //   ps : puits rond maçonné de DIM_ACCES.rond, sans échelons, ciel au sommet ;
  //   pe : bassin creusé dans le sol contre la paroi du côté du POI, margelle basse, eau à −DIM_ACCES.eau (couleur de
  //   la zone eau) ; il n'arrête pas le pas : on passe à côté ;
  //   cao / caf : porte à deux battants en travers de la galerie (sa largeur à cet endroit), ouverte (battants
  //   rabattus contre les parois) ou fermée ; en mixte et structures, pierre de taille du cadre jusqu'à la structure
  //   la plus proche de chaque côté (KtaGalerie.comblementPorte), qui ferme le passage autour de la porte.
  // Cône, porte fermée et comblement arrêtent le pas en 3D seulement (KtaGalerie.zonesBloquent : contours de
  // galerieEmprise.js > _obstaclesAcces, même cercle de COTES_CERCLE côtés que _cercle) ; l'itinéraire passe
  // par-dessus le cône et la margelle (_volumesItiAcces). Remblais et bois texturés avec 🧱, couleurs unies sinon :
  // la bascule refait les volumes (_refaireTuiles).

  // Champs d'un accès, posés sur ceux d'un passage (_volumesDuNiveau) ; dimensions : _dimAcces.
  function _volumeAcces(tag) {
    const f = window.KtaGalerie.ACCES[tag], paroi = !!window.KtaGalerie.PAROI[f];
    return { acces: true, moyen: null, forme: f, sol: f === "bassin",
      plafond: tag !== "pb" && f !== "bassin" && f !== "porte" && f !== "chatiere" && f !== "vehicule" &&
        f !== "outil" && !paroi,
      ciel: tag === "ps",
      grille: false, echelons: tag === "pef", passage: false, ferme: tag === "esf" || tag === "pef",
      bouche: tag === "pb", comble: tag === "pc" || tag === "psf", bassin: f === "bassin", porte: f === "porte",
      ouvert: tag === "cao", chatiere: f === "chatiere", surParoi: paroi, vehicule: f === "vehicule",
      ossuaire: f === "ossuaire", outil: f === "outil", fontis: f === "fontis" };
  }

  // Dimensions d'un accès placé (v.cx, v.cz, v.dir) : rond et bassin d'après DIM_ACCES ; porte de la largeur de la
  // galerie à sa place, comblée jusqu'aux structures (v.comblement = [côté −t, côté +t] m,
  // KtaGalerie.comblementPorte : la règle de l'obstacle) ; portée (v.r) qui couvre le cône (v.cone, décalé de la
  // bouche) et le comblement.
  function _dimAcces(v) {
    const D = DIM_ACCES;
    if (v.forme === "rond") v.a = v.b = D.rond / 2;
    else if (v.fontis) v.a = v.b = FONTIS.r;
    else if (v.ossuaire) { v.a = D.ossuaireL / 2; v.b = D.ossuaireEp; }
    else if (v.outil) { v.a = D.outilL / 2; v.b = D.outilW / 2; }
    else if (v.bassin) v.a = v.b = D.bassin / 2 + D.margelle;
    else if (v.chatiere) {
      v.b = _demiLargeurGalerie(v.cx, v.cz);
      const s = v.seg;
      v.a = !s ? CHATIERE.long / 2 : s.n === 1 ? Math.max(CHATIERE.court, s.l) / 2 : s.l / 2;
      if (s) v.dir = s.ang;
    } else if (v.surParoi) {
      v.a = Math.max(PLAQUE.lMax, EPURE.l, PORTAIL.l) / 2;
      v.b = PORTAIL.ep;
    } else if (v.vehicule) {
      v.a = D.vehiculeL / 2;
      v.b = D.vehiculeW / 2;
    } else if (v.porte) {
      v.b = _demiLargeurGalerie(v.cx, v.cz);
      v.a = v.ouvert ? v.b : PORTE.cadre;
      const sc = _e.sc, niv = _e.niveau === null ? undefined : _e.niveau;
      v.comblement = window.KtaGalerie.comblementPorte(v.cx * sc, v.cz * sc, v.dir || 0, v.b * sc, niv, _e.rendu);
    }
    const cb = v.comblement ? Math.max(v.comblement[0], v.comblement[1]) : 0;
    v.r = Math.hypot(v.a, v.b + cb) + VOLUME.marge + VOLUME.cadre;
    if (v.cone) v.r = Math.max(v.r, Math.hypot(v.cone.cx - v.cx, v.cone.cz - v.cz) + v.cone.R);
  }

  // Segments d'une chatière relevée en points (poiPrecis.js > lire : `pts`, 2 au moins, ancienne forme comprise) au
  // niveau N → [{ pl (place : x, y px, ang), l (m), ang (rad, repère de KtaGalerie.placePassage), coude0, coude1 (rad,
  // virage au début et à la fin, 0 aux bouts), i, n, debut, fin, milieu (porte le milieu du tracé en longueur) }] |
  // null. Chaque segment est décalé comme son milieu par placePassage (ramené sur l'axe de la galerie : la roche barre
  // toute sa largeur) ; un point intérieur prend la moyenne des décalages de ses deux segments, pour que les segments
  // se touchent. Deux points : le centre de placePassage, longueur et axe des deux points (la règle d'une chatière
  // courte). 🩸 Points confondus ignorés : un segment nul n'a pas d'axe.
  function _segmentsChatiere(p, N) {
    const q = window.KtaPoiPrecis && p ? window.KtaPoiPrecis.lire(p) : null;
    if (!q || !q.pts) return null;
    const pts = q.pts.filter(function (a, i, l) {
      return !i || Math.hypot(a.x - l[i - 1].x, a.y - l[i - 1].y) > 1e-6;
    });
    if (pts.length < 2) return null;
    const e = _e, G = window.KtaGalerie, n = pts.length - 1, dec = [];
    for (let i = 0; i < n; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
      const faux = Object.assign({}, p, { x: mx, y: my });
      delete faux.precis;
      const pl = G.placePassage(faux, N, e.rendu) || { x: mx, y: my, ramene: false };
      dec.push({ dx: pl.x - mx, dy: pl.y - my, ramene: !!pl.ramene });
    }
    const som = pts.map(function (a, k) {
      const d0 = dec[Math.max(0, k - 1)], d1 = dec[Math.min(n - 1, k)];
      return { x: a.x + (d0.dx + d1.dx) / 2, y: a.y + (d0.dy + d1.dy) / 2 };
    });
    const out = [];
    let tot = 0;
    for (let i = 0; i < n; i++) {
      const a = som[i], b = som[i + 1], dx = b.x - a.x, dy = b.y - a.y, ang = Math.atan2(dy, dx);
      out.push({ pl: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, ang: ang, ramene: dec[i].ramene },
        lpx: Math.hypot(dx, dy), l: Math.hypot(dx, dy) / e.sc, ang: ang, coude0: 0, coude1: 0, i: i, n: n,
        debut: i === 0, fin: i === n - 1, milieu: false });
      tot += Math.hypot(dx, dy);
    }
    let cum = 0;
    for (let i = 0; i < n; i++) {
      const s = out[i];
      if (i > 0) {
        let d = s.ang - out[i - 1].ang;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d <= -Math.PI) d += 2 * Math.PI;
        s.coude0 = out[i - 1].coude1 = d;
      }
      if (!out.some(function (o) { return o.milieu; }) && cum + s.lpx >= tot / 2) s.milieu = true;
      cum += s.lpx;
    }
    return out;
  }

  // Raccord des volumes d'une même chatière (_segmentsChatiere), une fois dimensionnés (_dimAcces) : trou de la même
  // largeur tout du long (la galerie la plus étroite), coupe en onglet à chaque coude (pente k = tan(virage / 2) des
  // bouts : s = a − k·t à la fin, −a + k·t au début, repère de _repere), bornée pour qu'aucun segment ne se retourne
  // sur la largeur de sa roche.
  function _joindreChatiere(vols) {
    const bTrou = Math.min.apply(null, vols.map(function (v) { return v.b; }));
    vols.forEach(function (v) { v.bTrou = bTrou; v.k0 = 0; v.k1 = 0; });
    for (let i = 1; i < vols.length; i++) {
      const A = vols[i - 1], B = vols[i], larg = Math.max(A.b, B.b) + CHATIERE.deborde;
      const kMax = 0.9 * Math.min(A.a, B.a) / larg, k = Math.tan(B.seg.coude0 / 2);
      A.k1 = B.k0 = Math.max(-kMax, Math.min(kMax, k));
    }
  }

  // Demi-largeur (m) de la galerie dont l'axe est le plus proche de (x, z) (m) à 10 m, modèle du rendu affiché :
  // DIM_ACCES.porteDefaut / 2 sans galerie (la règle de galerieEmprise.js > _indexObstacles : même porte).
  function _demiLargeurGalerie(x, z) {
    const e = _e, niv = e.niveau === null ? undefined : e.niveau;
    const m = e.galerie || e.mixte || (window.KtaGalerie ? window.KtaGalerie.modele(niv) : null);
    const pp = m ? m.plusProche(x * e.sc, z * e.sc, 10 * e.sc) : null;
    return pp ? pp.w / e.sc : DIM_ACCES.porteDefaut / 2;
  }

  function _lot(lots, nom) { return lots[nom] || (lots[nom] = new Lot()); }

  // Cercle de rayon R (m) autour de v (cx, cz : un volume ou son cône), COTES_CERCLE côtés à partir de l'axe x
  // (même contour que l'obstacle).
  function _cercle(v, R) {
    const n = window.KtaGalerie.COTES_CERCLE, out = [];
    for (let k = 0; k < n; k++) {
      const a = 2 * Math.PI * k / n;
      out.push([v.cx + R * Math.cos(a), v.cz + R * Math.sin(a)]);
    }
    return _sensPositif(out);
  }

  // Cône d'un puits comblé assez grand pour être dessiné et arrêter le pas (galerieEmprise.js > CONE_MIN_M).
  function _coneMontre(v) { return !!v.cone && v.cone.R >= window.KtaGalerie.CONE_MIN_M; }

  function _carre(v) {
    const Q = _repere(v);
    return _sensPositif([Q(-v.a, -v.b), Q(v.a, -v.b), Q(v.a, v.b), Q(-v.a, v.b)]);
  }

  // Disque plat (contour de sens positif) à y, face vers le haut (sens 1) ou le bas (−1) ; `m` : uv = x, z / m.
  function _disque(lot, ring, y, sens, col, m) {
    const v2 = ring.map(function (q) { return new THREE.Vector2(q[0], q[1]); });
    let tris;
    try { tris = THREE.ShapeUtils.triangulateShape(v2, []); } catch (err) { return; }
    for (let i = 0; i < tris.length; i++) {
      const a = ring[tris[i][0]], b = ring[tris[i][1]], c = ring[tris[i][2]];
      lot.tri([a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], [0, sens, 0], col,
        m ? [a[0] / m, a[1] / m, b[0] / m, b[1] / m, c[0] / m, c[1] / m] : undefined);
    }
  }

  function _acces(v, lots, g) {
    if (v.ferme) { _puits(v, lots, g); _dalleFermee(v, lots); return; }
    if (v.porte) { _porte(v, lots); return; }
    if (v.bassin) { _bassin(v, lots); return; }
    if (v.chatiere) { _chatiere(v, lots); return; }
    if (v.forme === "plaque") { _plaque(v, lots, g); return; }
    if (v.forme === "epure") { _epure(v, lots); return; }
    if (v.forme === "portail") { _portail(v, lots); return; }
    if (v.vehicule) { _vehicule(v, lots); return; }
    if (v.ossuaire) { _ossuaire(v, lots); return; }
    if (v.outil) { _outilCarrier(v, lots); return; }
    if (v.fontis) { _fontis(v, lots); if (_coneMontre(v)) _cone(v, lots); return; }
    const ring = v.forme === "rond" ? _cercle(v, v.a) : _carre(v);
    if (v.bouche) _dalleBouchee(v, lots);
    else if (v.comble) { _puitsComble(v, lots, ring); if (_coneMontre(v)) _cone(v, lots); }
    else _puitsOuvert(v, lots, g, ring);
  }

  // esf / pef : la dalle qui ferme la cage (vue d'en bas, à portée de la lampe), dessus et dessous.
  function _dalleFermee(v, lots) {
    const y = _e.hauteur + DIM_ACCES.fermeY;
    _pave(lots.opaque, _repere(v), -v.a, v.a, -v.b, v.b, y, y + DIM_ACCES.fermeEp, _couleurFixe(COULEUR_DALLE));
    v.trace = { dalleY: y };
  }

  // pb : dalle maçonnée (matériau des parois, pierre avec 🧱) au ras du plafond, débordant autour de la bouche ;
  // le plafond n'est pas troué.
  function _dalleBouchee(v, lots) {
    const h = _e.hauteur, d = DIM_ACCES.boucheDeborde, Q = _repere(v), a = v.a + d, b = v.b + d;
    const ring = _sensPositif([Q(-a, -b), Q(a, -b), Q(a, b), Q(-a, b)]), y0 = h - DIM_ACCES.boucheEp;
    for (let k = 0; k < 4; k++) _paroiY(lots.parois, ring[k], ring[(k + 1) % 4], y0, h);
    _disque(lots.parois, ring, y0, -1, BLANC, 1);
    v.trace = { dalleY: +y0.toFixed(3) };
  }

  // pc / psf : bouche au plafond, paroi sur DIM_ACCES.comble, remblais qui la remplit (vu d'en bas).
  function _puitsComble(v, lots, ring) {
    const h = _e.hauteur, yc = h + DIM_ACCES.comble, tx = _e.textures === true;
    for (let k = 0; k < ring.length; k++) _paroiY(lots.parois, ring[k], ring[(k + 1) % ring.length], h, yc + 0.02);
    _dessus(lots.plafond, ring, h, BLANC);
    _disque(tx ? _lot(lots, "remblais") : lots.opaque, ring, yc, -1,
      tx ? BLANC : _couleur("zones", "remblais", "fillColor"), tx ? REMBLAIS.m : undefined);
    v.trace = { combleY: yc };
  }

  // Cône d'éboulis au pied d'un puits comblé, à v.cone (centre et rayon de l'obstacle) : pied au rayon, mi-pente
  // bosselée (tirage fixe par place : le même cône à chaque construction), sommet. Hauteur réduite comme le rayon
  // (même pente) ; la part enfoncée dans la paroi reste cachée par la roche.
  function _cone(v, lots) {
    const c = v.cone, R = c.R, H = DIM_ACCES.coneH * Math.min(1, R / DIM_ACCES.cone);
    const n = window.KtaGalerie.COTES_CERCLE, tx = _e.textures === true;
    const lot = tx ? _lot(lots, "remblais") : lots.opaque, m = tx ? REMBLAIS.m : 0;
    const col = tx ? BLANC : _couleur("zones", "remblais", "fillColor");
    let gr = (Math.abs(Math.round(v.cx * 97 + v.cz * 13)) % 2147483646) + 1;
    const alea = function () { gr = (gr * 16807) % 2147483647; return gr / 2147483647; };
    const pied = _cercle(c, R), mi = [], sommet = [c.cx, H, c.cz];
    const bas = pied.map(function (q) { return [q[0], 0, q[1]]; });
    pied.forEach(function (q) {
      const f = 0.5 + (alea() - 0.5) * 0.12, y = H * 0.55 * (0.9 + alea() * 0.2);
      mi.push([c.cx + (q[0] - c.cx) * f, y, c.cz + (q[1] - c.cz) * f]);
    });
    const face = function (a, b, c) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const l = Math.hypot(nx, ny, nz) || 1;
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
      lot.tri(a, b, c, [nx / l, ny / l, nz / l], col,
        m ? [a[0] / m, a[2] / m, b[0] / m, b[2] / m, c[0] / m, c[2] / m] : undefined);
    };
    for (let k = 0; k < n; k++) {
      const k1 = (k + 1) % n;
      face(bas[k], bas[k1], mi[k1]);
      face(bas[k], mi[k1], mi[k]);
      face(mi[k], mi[k1], sommet);
    }
    v.trace = Object.assign(v.trace || {}, { cone: { R: R, H: +H.toFixed(3), x: +(c.cx * _e.sc).toFixed(3),
      y: +(c.cz * _e.sc).toFixed(3) } });
  }

  // ps : puits rond maçonné, ouvert dans le plafond, ciel au sommet (comme un puits de surface). Sous d'autres
  // niveaux, il les traverse jusqu'au jour comme tout puits ouvert (_sommetPlafond : bouche au bit GABARIT.conduit).
  function _puitsOuvert(v, lots, g, ring) {
    const e = _e, h = e.hauteur, S = _sommetPlafond(v, ring), cime = S.cime;
    for (let k = 0; k < ring.length; k++) _paroiY(lots.parois, ring[k], ring[(k + 1) % ring.length], h, cime);
    _dessus(S.roche ? lots.plafondConduit : lots.plafond, ring, h, BLANC);
    _jour(g, v.cx, v.cz, 2 * v.a * JOUR.plein, cime);
  }

  // pe : bassin rond creusé dans le sol (bouche au sol), parois jusqu'au fond, margelle basse, eau à −DIM_ACCES.eau.
  function _bassin(v, lots) {
    const D = DIM_ACCES, R = D.bassin / 2, mh = D.margelleH, ri = _cercle(v, R), re = _cercle(v, R + D.margelle);
    for (let k = 0; k < ri.length; k++) {
      const k1 = (k + 1) % ri.length, a = ri[k], b = ri[k1], c = re[k1], d = re[k];
      _paroiY(lots.parois, a, b, -D.fond, mh);
      _paroiY(lots.parois, d, c, 0, mh);
      lots.parois.quad([a[0], mh, a[1]], [b[0], mh, b[1]], [c[0], mh, c[1]], [d[0], mh, d[1]], [0, 1, 0], BLANC,
        [a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]]);
    }
    _dessus(lots.sol, ri, 0, BLANC);
    _disque(lots.opaque, ri, -D.fond, 1, _couleurFixe(COULEUR_FOND));
    _disque(_lot(lots, "eau"), ri, -D.eau, 1, _couleur("zones", "eau", "fillColor"));
    v.trace = { eauY: -D.eau, margelleH: mh, rayon: R + D.margelle };
  }

  // cao / caf : cadre de fer (deux montants, linteau) en travers de la galerie, paroi au-dessus jusqu'au plafond,
  // deux battants de bois : fermés dans le plan du cadre, ou ouverts à 90°, rabattus contre les parois. De chaque
  // côté du cadre, le comblement (v.comblement), dans le plan du cadre, du sol au plafond, enfoncé de COMBLE_ENFONCE
  // dans la structure (aucun jour au bord). Paroi au-dessus du linteau et comblement = un même mur : pierre de taille
  // des parois avec 🧱, unie (PIERRE.couleur) sinon (décision produit : mur de porte homogène).
  function _porte(v, lots) {
    const e = _e, h = e.hauteur, Q = _repere(v), w = v.b, c = PORTE.cadre, H = Math.min(PORTE.haut, h - c);
    const fer = _couleurFixe(COULEUR_FER);
    _pave(lots.opaque, Q, -c / 2, c / 2, -w, -w + c, 0, H, fer);
    _pave(lots.opaque, Q, -c / 2, c / 2, w - c, w, 0, H, fer);
    _pave(lots.opaque, Q, -c / 2, c / 2, -w, w, H, H + c, fer);
    // Mur de la porte (au-dessus du linteau, comblement) : un seul matériau, pierre des parois avec 🧱, uni sinon.
    const cb = v.comblement || [0, 0], uni = e.textures !== true ? _couleurFixe(PIERRE.couleur) : null;
    const mur = function (a, b, y0, y1) {
      if (uni) { _pave(lots.opaque, Q, -c / 2, c / 2, a, b, y0, y1, uni); return; }
      _paroiY(lots.parois, Q(-c / 2, a), Q(-c / 2, b), y0, y1);
      _paroiY(lots.parois, Q(c / 2, b), Q(c / 2, a), y0, y1);
    };
    const tympan = h > H + c + 0.01;
    if (tympan) mur(-w, w, H + c, h);
    [[-1, cb[0]], [1, cb[1]]].forEach(function (q) {
      if (!(q[1] > 0)) return;
      const t0 = q[0] * w, t1 = q[0] * (w + q[1] + COMBLE_ENFONCE);
      mur(Math.min(t0, t1), Math.max(t0, t1), 0, h);
    });
    const tx = e.textures === true, lot = tx ? _lot(lots, "bois") : lots.opaque;
    const col = tx ? BLANC : _couleurFixe(COULEUR_BOIS), lw = w - c, ep = PORTE.ep, j = PORTE.jeu;
    const battants = v.ouvert ? [[c / 2, c / 2 + lw, -lw, -lw + ep], [c / 2, c / 2 + lw, lw - ep, lw]]
      : [[-ep / 2, ep / 2, -lw, -j / 2], [-ep / 2, ep / 2, j / 2, lw]];
    battants.forEach(function (b) { _battant(lot, Q, b, j, H - j, col, tx); });
    v.trace = { largeur: +(2 * w).toFixed(3), haut: +H.toFixed(3), ouvert: !!v.ouvert,
      battants: battants.map(function (b) { return b.map(function (x) { return +x.toFixed(3); }); }),
      comble: cb.slice(), combleUni: !!uni, tympan: tympan, tympanUni: tympan && !!uni };
  }

  // Chatière : roche de -a à a le long de l'axe, de toute la largeur de la galerie (v.b) plus CHATIERE.deborde dans
  // les parois, du sol au plafond, percée au sol du trou (PROFIL_CHATIERE : CHATIERE.large × CHATIERE.trou, sur
  // l'axe, axe long de la roche le long de la galerie : le trou se traverse dans le sens de la marche) : deux faces
  // trouées, le tour du trou (vu du dedans) et le dessus (vue d'édition, plafond masqué). Roche brute des piliers
  // avec 🧱 (matériau `roche`, coordonnées de texture en mètres), couleur du pilier sinon. Segment d'une chatière en
  // plusieurs points (v.seg, _joindreChatiere) : face trouée au début et à la fin du tracé seulement, bouts coupés en
  // onglet aux coudes (v.k0, v.k1) : le boyau et le dessus se raccordent au segment voisin. ⚠️ contrat : aucune
  // emprise ni obstacle (galerieEmprise.js > ACCES) ; seule la caméra s'abaisse (_baisseChatiere).
  // ⚠️ contrat (décision produit) : sur une masse au sol, le haut de la roche reste au plafond du niveau et le trou
  // suit le sol local, coupe par coupe (_coupesChatiere) : plancher = le sol lui-même (jamais dessiné ici), flancs
  // descendus au sol le plus bas de la coupe, voûte à CHATIERE.trou au-dessus du plus haut (au plus 5 cm sous le
  // plafond). Front vertical traversé : la marche reste celle de la masse, la voûte passe au-dessus du sol haut dès la
  // coupe d'avant (jamais moins de CHATIERE.trou de vide). Hors masse : une seule coupe à 0, la forme d'avant.
  function _chatiere(v, lots) {
    const e = _e, h = e.hauteur, Q = _repere(v), a = v.a, B = v.b + CHATIERE.deborde, T = CHATIERE.trou;
    const Wt = Math.max(0.5, Math.min(CHATIERE.large, 2 * (v.bTrou || v.b) - CHATIERE.jeu));
    const k0 = v.k0 || 0, k1 = v.k1 || 0;
    const s0 = function (t) { return -a + k0 * t; }, s1 = function (t) { return a - k1 * t; };
    const faces = [];
    if (!v.seg || v.seg.debut) faces.push([-a, -1]);
    if (!v.seg || v.seg.fin) faces.push([a, 1]);
    const tx = e.textures === true, lot = tx ? _lot(lots, "roche") : lots.opaque, m = tx ? ROCHE.m : 0;
    const col = tx ? BLANC : _couleur("structures", "pilier-1");
    const C = _coupesChatiere(Q, a, Wt, B, s0, s1);
    // Profil du trou à la coupe j : plancher et flancs bas au sol le plus bas, voûte au-dessus du plus haut.
    const trouDe = function (j) {
      return PROFIL_CHATIERE.map(function (q) {
        return [q[0] * Wt, q[1] === 0 ? C.bas[j] : Math.min(C.haut[j] + q[1] * T, h - 0.05)];
      });
    };
    const trou = trouDe(0), ux = Math.cos(v.dir || 0), uz = Math.sin(v.dir || 0), debut = lot.p.length;
    const V2 = function (q) { return new THREE.Vector2(q[0], q[1]); };
    const P = function (s, q) { const w = Q(s, q[0]); return [w[0], q[1], w[1]]; };
    const uvF = function (q) { return [q[0] / m, q[1] / m]; };
    const bords = [];
    faces.forEach(function (f) {
      const j = f[1] < 0 ? 0 : C.n, tj = trouDe(j), yb = C.plat ? 0 : C.bord[j];
      const bord = [[-B, yb], [B, yb], [B, h], [-B, h]], tous = bord.concat(tj);
      let tris = [];
      try { tris = THREE.ShapeUtils.triangulateShape(bord.map(V2), [tj.map(V2)]); } catch (err) { tris = []; }
      const n = [ux * f[1], 0, uz * f[1]];
      bords.push(+yb.toFixed(3));
      tris.forEach(function (tr) {
        const A = tous[tr[0]], Bq = tous[tr[1]], Cq = tous[tr[2]];
        lot.tri(P(f[0], A), P(f[0], Bq), P(f[0], Cq), n, col, m ? uvF(A).concat(uvF(Bq), uvF(Cq)) : undefined);
      });
    });
    // Tour du trou (sauf le sol), coupe par coupe : normales vers l'intérieur du trou ; u le long du profil de base.
    const S = function (j, t) { return s0(t) + C.f[j] * (s1(t) - s0(t)); };
    let u = 0;
    for (let i = 1; i < trou.length; i++) {
      const i2 = (i + 1) % trou.length, p0 = PROFIL_CHATIERE[i], q0 = PROFIL_CHATIERE[i2];
      const lu = Math.hypot((q0[0] - p0[0]) * Wt, (q0[1] - p0[1]) * T);
      if (lu < 1e-6) continue;
      for (let j = 0; j < C.n; j++) {
        const A0 = trouDe(j), A1 = trouDe(j + 1), p = A0[i], q = A0[i2], p1 = A1[i], q1 = A1[i2];
        const dt = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dt, dy) || 1e-6;
        let nt = dy / l, ny = -dt / l;
        if (nt * -(p[0] + q[0]) / 2 + ny * ((C.bas[j] + C.haut[j] + T) / 2 - (p[1] + q[1]) / 2) < 0) {
          nt = -nt; ny = -ny;
        }
        const ap = S(j, p[0]), bp = S(j + 1, p[0]), aq = S(j, q[0]), bq = S(j + 1, q[0]);
        lot.quad(P(ap, p), P(bp, p1), P(bq, q1), P(aq, q), [-uz * nt, ny, ux * nt], col,
          m ? [ap / m, u / m, bp / m, u / m, bq / m, (u + lu) / m, aq / m, (u + lu) / m] : undefined);
      }
      u += lu;
    }
    _dessus(lot, _sensPositif([Q(s0(-B), -B), Q(s1(-B), -B), Q(s1(B), B), Q(s0(B), B)]), h, col, m || undefined);
    let toit = -Infinity;
    for (let i = debut + 1; i < lot.p.length; i += 3) toit = Math.max(toit, lot.p[i]);
    // Bouts (centre de la première et de la dernière coupe, m) : place, sol local, plancher et voûte (checkup).
    const bout = function (j) {
      const w = Q(S(j, 0), 0), tj = trouDe(j);
      return { x: +w[0].toFixed(3), z: +w[1].toFixed(3), sol: +_solMasse(w[0], w[1]).toFixed(3), bas: +C.bas[j].toFixed(3),
        voute: +Math.max.apply(null, tj.map(function (q) { return q[1]; })).toFixed(3) };
    };
    v.trace = { long: +(2 * a).toFixed(3), trou: T, largeur: +(2 * v.b).toFixed(3), largeTrou: +Wt.toFixed(3),
      hautTrou: +(Math.max.apply(null, trou.map(function (q) { return q[1]; })) - C.bas[0]).toFixed(3),
      dir: +((v.dir || 0) * 180 / Math.PI).toFixed(2), faces: faces.length,
      segment: v.seg ? [v.seg.i, v.seg.n] : null, onglet: [+k0.toFixed(4), +k1.toFixed(4)],
      coupes: C.n + 1, plat: C.plat, toit: +toit.toFixed(3), bordsFaces: bords, bouts: [bout(0), bout(C.n)],
      videMin: +Math.min.apply(null, C.haut.map(function (y, j) { return trouDe(j)[4][1] - y; })).toFixed(3) };
  }

  // Coupes d'une chatière le long de son axe, sol local des masses au sol (_solMasse : la règle du pas) →
  // { n (intervalles), f (fractions de s0 → s1, n + 1), bas, haut, bord (m, par coupe), plat }. Coupe j : les points
  // s0(t) + f·(s1(t) − s0(t)) sur la largeur du trou (aux bouts, la ligne d'onglet : les mêmes points du monde que la
  // coupe du segment voisin, raccord sans marche) ; autour de chacun, un disque qui couvre la moitié de l'écart aux
  // coupes voisines (jamais de sol plus haut que la voûte entre deux coupes) : bas = le sol le plus bas, haut = le plus
  // haut ; bord = sous le sol le plus bas de toute la largeur de la roche (bas des faces, caché sous le sol). Aucune
  // masse sous la roche (plat) : une coupe, tout à 0 (la chatière d'avant, à l'identique).
  function _coupesChatiere(Q, a, Wt, B, s0, s1) {
    const plat = { n: 1, f: [0, 1], bas: [0, 0], haut: [0, 0], bord: [0, 0], plat: true };
    if (!_e.masses || !_e.masses.length) return plat;
    const n = Math.max(1, Math.ceil(2 * a / CHATIERE.pas)), r = Math.max(a / n, Wt / 8) + 0.02;
    const lat = [-Wt / 2, -Wt / 4, 0, Wt / 4, Wt / 2], large = [-B, -B / 2, B / 2, B];
    const out = { n: n, f: [], bas: [], haut: [], bord: [], plat: false };
    let nul = true;
    for (let j = 0; j <= n; j++) {
      const fj = j / n;
      let lo = Infinity, hi = -Infinity;
      lat.forEach(function (t) {
        const c = Q(s0(t) + fj * (s1(t) - s0(t)), t);
        for (let k = -1; k < 6; k++) {
          const an = k * Math.PI / 3, d = k < 0 ? 0 : r;
          const y = _solMasse(c[0] + d * Math.cos(an), c[1] + d * Math.sin(an));
          lo = Math.min(lo, y); hi = Math.max(hi, y);
        }
      });
      let bd = Math.min(0, lo);
      large.forEach(function (t) {
        const c = Q(s0(t) + fj * (s1(t) - s0(t)), t);
        bd = Math.min(bd, _solMasse(c[0], c[1]));
      });
      if (lo !== 0 || hi !== 0 || bd !== 0) nul = false;
      out.f.push(fj); out.bas.push(lo); out.haut.push(hi); out.bord.push(bd - 0.05);
    }
    return nul ? plat : out;
  }

  // Repère d'une forme sur la paroi (v.cote : côté de la paroi, galerieEmprise.js > _surParoi) : Q(s, recul) = point
  // à `recul` m devant la paroi, côté galerie ; n = normale de la face (vers la galerie) ; droite = sens de s qui va
  // vers la droite de qui regarde la paroi (±1).
  function _faceParoi(v) {
    const Q = _repere(v), c = v.cote || -1, ux = Math.cos(v.dir || 0), uz = Math.sin(v.dir || 0);
    return { Q: function (s, recul) { return Q(s, -c * recul); }, n: [c * uz, 0, -c * ux], droite: -c };
  }

  // Rectangle plat sur la paroi, de s0 à s1 (repère du volume) et de y0 à y1, à `recul` m, face vers la galerie ;
  // `uv` (facultatif) : la texture entière, lue à l'endroit de face.
  function _rectParoi(lot, F, s0, s1, y0, y1, recul, col, uv) {
    const a = F.Q(s0, recul), b = F.Q(s1, recul), u0 = F.droite > 0 ? 0 : 1, u1 = 1 - u0;
    lot.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], F.n, col,
      uv ? [u0, 0, u1, 0, u1, 1, u0, 1] : undefined);
  }

  // Plaque gravée : chants (pierre unie) et face au nom du POI (_texPlaque, 🧱 allumé ou coupé), à la taille du nom
  // (_mesurePlaque) ; unie, liseré de joint, au-delà de PLAQUE.max textures vivantes, son panneau gardé alors (le
  // nom n'y est plus). ⚠️ contrat (décision produit) : une plaque posée porte le nom, le POI n'a pas de panneau
  // (_sansPanneau) ; toucher la plaque ouvre sa fiche (_plaqueVisee).
  function _plaque(v, lots, g) {
    const e = _e, F = _faceParoi(v), ep = PLAQUE.ep, r = PLAQUE.recul, B = PLAQUE.bord;
    const nom = _nomPlaque(v.point), l2 = _secondePlaque(v.point), m = _mesurePlaque(nom, l2), L = m.l / 2, h = m.h;
    const y = Math.min(PLAQUE.y, e.hauteur - PLAQUE.plafond - h / 2), y0 = y - h / 2, y1 = y0 + h;
    const fond = _couleurFixe(PLAQUE.pierre);
    const p = F.Q(-L, r), q = F.Q(L, r), p2 = F.Q(-L, r + ep), q2 = F.Q(L, r + ep);
    [[y1, 1], [y0, -1]].forEach(function (c) {
      lots.opaque.quad([p[0], c[0], p[1]], [q[0], c[0], q[1]], [q2[0], c[0], q2[1]], [p2[0], c[0], p2[1]],
        [0, c[1], 0], fond);
    });
    const variante = _variantePlaque(v.point), cle = nom + "\u0001" + l2 + "\u0001" + variante;
    const t = _texPlaque(cle, nom, m);
    v.trace = { plaqueY: +y.toFixed(3), texture: !!t, nom: nom, plaqueL: +m.l.toFixed(3), plaqueH: +h.toFixed(3),
      lignes: m.lignes.slice(), taillePx: m.taille, coupe: m.lignes.join(" ") !== nom.replaceAll(/\s+/g, " "),
      seconde: m.seconde, taille2Px: m.taille2, variante: variante };
    if (!t) {
      _rectParoi(lots.opaque, F, -L, L, y0, y1, r + ep, fond);
      _rectParoi(lots.opaque, F, -L + B, L - B, y0 + B, y1 - B, r + ep + 0.002, _couleurFixe(PLAQUE.joint));
      _rectParoi(lots.opaque, F, -L + 1.3 * B, L - 1.3 * B, y0 + 1.3 * B, y1 - 1.3 * B, r + ep + 0.004, fond);
      if (v.point) _ajouterPanneau(g, v.point, _placePanneau(v.point) || [v.cx, v.cz], true);
      return;
    }
    const face = new Lot();
    _rectParoi(face, F, -L, L, y0, y1, r + ep, BLANC, true);
    const me = new THREE.Mesh(face.geometrie(), t.mat);
    me.matrixAutoUpdate = false;
    me.userData.famille = "plaque";
    me.userData.plaqueCle = cle;
    me.userData.plaquePoint = v.point || null;
    g.add(me);
  }

  // 🩸 Nom entier (le panneau en garde 120 caractères) : une plaque ne coupe jamais le nom, elle s'élargit puis passe
  // sur deux lignes, puis réduit la police (_mesurePlaque).
  function _nomPlaque(p) { return String((p && (p.nom || p.name || p.id)) || "").slice(0, 120); }

  // 2ᵉ ligne gravée, plus petite : la 1re ligne de la description, seulement si elle COMMENCE par une date (1857,
  // 12/03/1890) ou un sigle de 1 à 4 capitales suivi d'un chiffre ou d'un point (« IGC 1902 », « R. 45 ») ; sinon
  // rien (décision produit : aucun champ de plus, une description ordinaire ne se grave pas). Au plus
  // PLAQUE.secondeMax caractères, coupée entre deux mots : la ligne est un millésime, pas un texte.
  const RX_SECONDE = /^(?:\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{4})(?!\d)|^[A-ZÀ-ÖØ-Þ]{1,4}(?:\.|\s*\d)/;
  function _secondePlaque(p) {
    const l = String((p && p.description) || "").trim().split(/\r?\n/)[0].trim().replaceAll(/\s+/g, " ");
    if (!RX_SECONDE.test(l)) return "";
    if (l.length <= PLAQUE.secondeMax) return l;
    const c = l.slice(0, PLAQUE.secondeMax), k = c.lastIndexOf(" ");
    return (k > 4 ? c.slice(0, k) : c).trim();
  }

  // Usure d'une plaque : une variante sur PLAQUE.variantes, tirée de l'uid du point (repli : id, puis nom).
  // ⚠️ contrat : FIXE pour un même point (jamais Math.random : graine → _aleaGraine) ; en nombre borné, pour que des
  // plaques au même texte partagent leurs textures (cache par contenu, _texPlaque).
  function _variantePlaque(p) {
    return _hachage(String((p && (p.uid || p.id || p.nom || p.name)) || "")) % PLAQUE.variantes;
  }

  // FNV-1a 32 bits d'une chaîne → entier non signé.
  function _hachage(s) {
    let h = 0x811c9dc5;
    for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }

  // Générateur à graine (mulberry32) → fonction () → [0, 1[ : même graine, même suite, sur tout navigateur.
  function _aleaGraine(graine) {
    let a = graine >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Police des plaques sur `ctx` : capitales Didone (Bodoni Moda une fois chargée, _chargerPolicePlaques, sinon le
  // serif du système), légèrement espacées comme une inscription gravée.
  function _fontePlaque(ctx, px, poids) {
    ctx.font = poids + " " + px + "px " + FAMILLE_PLAQUE;
    if ("letterSpacing" in ctx) ctx.letterSpacing = Math.round(px * 0.06) + "px";
  }

  function _largeurPlaque(ctx, texte, px, poids) {
    _fontePlaque(ctx, px, poids);
    return ctx.measureText(texte.toUpperCase()).width;
  }

  // Corps des deux lignes réduits jusqu'à tenir dans `utileW` × `utileH` px (jamais agrandis au-delà de m.taille0).
  // ⚠️ contrat (décision produit) : la 2ᵉ ligne ne réduit jamais le nom en largeur et garde PLAQUE.min2 px ; sous un
  // nom long (deux lignes ou resserré), c'est la plaque qui grandit en hauteur (_mesurePlaque : utileH infini).
  function _ajusterPlaque(ctx, m, utileW, utileH) {
    const plusLarge = function (px) {
      return Math.max.apply(null, m.lignes.map(function (l) { return _largeurPlaque(ctx, l, px, 700); }));
    };
    const corps2 = function (px) { return m.seconde ? Math.max(PLAQUE.min2, Math.round(px * PLAQUE.corps2)) : 0; };
    const haut = function (px, px2) { return (m.lignes.length - 1) * 1.15 * px + px + (px2 ? 0.35 * px + px2 : 0); };
    let taille = m.taille0;
    while (taille > 8 && (plusLarge(taille) > utileW || haut(taille, corps2(taille)) > utileH)) taille--;
    let t2 = corps2(taille);
    while (t2 > PLAQUE.min2 && _largeurPlaque(ctx, m.seconde, t2, 600) > utileW) t2--;
    // Trop large même à PLAQUE.min2 : la ligne perd ses derniers mots plutôt que de devenir illisible.
    if (t2) {
      while (m.seconde.indexOf(" ") > 0 && _largeurPlaque(ctx, m.seconde, t2, 600) > utileW) {
        m.seconde = m.seconde.slice(0, m.seconde.lastIndexOf(" ")).trim();
      }
    }
    m.taille = taille; m.taille2 = t2;
    m.pas = m.lignes.length > 1 ? 1.15 * taille : 0;
    m.largeTexte = Math.max(plusLarge(taille), t2 ? _largeurPlaque(ctx, m.seconde, t2, 600) : 0);
    m.hautTexte = haut(taille, t2);
    return m;
  }

  // Taille d'une plaque au nom `nom` et à la 2ᵉ ligne `l2` → { l, h (m), lignes, seconde, taille, taille2 (px de
  // police), W, H (px de texture) }. Police de PLAQUE.police de la hauteur d'une ligne ; une ligne si le nom tient
  // dans PLAQUE.lMax (plaque élargie de PLAQUE.l à lMax), au besoin resserré jusqu'à PLAQUE.serre du corps, sinon
  // deux lignes équilibrées (coupées entre deux mots) ; ce qui dépasse encore réduit la police. La 2ᵉ ligne, à
  // PLAQUE.corps2 du corps, ajoute sa hauteur.
  function _mesurePlaque(nom, l2) {
    const e = _e, R = PLAQUE.pxm, marge = 4 * PLAQUE.bord * R;
    const ctx = (e.ctxPlaque || (e.ctxPlaque = document.createElement("canvas").getContext("2d")));
    const taille0 = Math.round(PLAQUE.h * PLAQUE.police * R), utile = PLAQUE.lMax * R - marge;
    const large = function (t) { return _largeurPlaque(ctx, t, taille0, 700); };
    let lignes = [nom];
    const mots = nom.split(/\s+/).filter(Boolean);
    if (large(nom) * PLAQUE.serre > utile && mots.length > 1) {
      let mieux = null;
      for (let k = 1; k < mots.length; k++) {
        const a = mots.slice(0, k).join(" "), b = mots.slice(k).join(" "), w = Math.max(large(a), large(b));
        if (!mieux || w < mieux.w) mieux = { w: w, l: [a, b] };
      }
      lignes = mieux.l;
    }
    const m = _ajusterPlaque(ctx, { lignes: lignes, seconde: l2 || "", taille0: taille0 }, utile, Infinity);
    m.W = Math.round(Math.min(PLAQUE.lMax * R, Math.max(PLAQUE.l * R, m.largeTexte + marge)));
    m.H = Math.round(Math.max(PLAQUE.h * R, m.hautTexte + marge));
    m.l = m.W / R; m.h = m.H / R;
    return m;
  }

  // Texture et matériau d'une plaque de contenu `cle` (nom, 2ᵉ ligne, variante d'usure ; mesure `m` : _mesurePlaque),
  // partagés par toutes les plaques de ce contenu à portée (compte de références, rendu par _libererVolume) →
  // { tex, mat, n, octets, nom } | null au-delà de PLAQUE.max textures vivantes.
  function _texPlaque(cle, nom, m) {
    const e = _e;
    let t = e.plaques.get(cle);
    if (t) { t.n++; return t; }
    if (e.plaques.size >= PLAQUE.max) return null;
    const cv = document.createElement("canvas");
    cv.width = m.W; cv.height = m.H;
    t = { nom: nom, m: m, graine: _hachage(cle), n: 1, octets: m.W * m.H * 4, bodoni: false };
    _dessinerPlaque(cv, t);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    t.tex = tex;
    t.mat = new THREE.MeshLambertMaterial({ map: tex });
    e.plaques.set(cle, t);
    return t;
  }

  // Bloc de pierre de taille gravé (canvas `cv`, texture `t`) : calcaire teinté et marbré, grain, joint et
  // chanfrein au bord, lettres en creux (fond noir, ombre en haut, lèvre claire en bas), usées par endroits, puis
  // salissures. ⚠️ contrat : tout le hasard vient de _aleaGraine(t.graine), dans le même ordre d'appels — un même
  // point redonne la même plaque, à l'octet près (checkup § plaques). Redessiné sur place quand la police arrive
  // (_redessinerPlaques) : taille de texture inchangée, le texte se réajuste dedans.
  function _dessinerPlaque(cv, t) {
    const m = t.m, W = cv.width, H = cv.height, b = Math.round(PLAQUE.bord * PLAQUE.pxm);
    const alea = _aleaGraine(t.graine), entre = function (a, z) { return a + (z - a) * alea(); };
    const ctx = cv.getContext("2d");
    _ajusterPlaque(ctx, m, W - 4 * b, H - 4 * b);
    t.bodoni = _police.etat === "prete";
    ctx.save();
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
    // Pierre : teinte du calcaire (beige à ocre), marbrures larges, puis grain fin au pixel.
    const teinte = entre(33, 44), sat = entre(20, 36), lum = entre(58, 67);
    ctx.fillStyle = "hsl(" + teinte.toFixed(1) + "," + sat.toFixed(1) + "%," + lum.toFixed(1) + "%)";
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 9; i++) {
      const x = entre(0, W), y = entre(0, H), rr = entre(0.15, 0.5) * W, clair = alea() < 0.5;
      const gr = ctx.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, clair ? "rgba(255,248,232," + entre(0.05, 0.14).toFixed(3) + ")"
        : "rgba(92,72,44," + entre(0.04, 0.12).toFixed(3) + ")");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    }
    ctx.save();
    ctx.translate(-Math.floor(entre(0, 256)), -Math.floor(entre(0, 256)));
    ctx.fillStyle = ctx.createPattern(_grainPlaque(), "repeat");
    ctx.fillRect(0, 0, W + 256, H + 256);
    ctx.restore();
    // Joint de mortier tout autour, puis chanfrein (arête haute éclairée, basse dans l'ombre).
    ctx.strokeStyle = "rgba(78,66,50,0.9)"; ctx.lineWidth = b * 0.9;
    ctx.strokeRect(0, 0, W, H);
    const k = b * 0.6;
    ctx.lineWidth = Math.max(2, b * 0.25);
    ctx.strokeStyle = "rgba(255,246,226,0.45)";
    ctx.beginPath(); ctx.moveTo(k, H - k); ctx.lineTo(k, k); ctx.lineTo(W - k, k); ctx.stroke();
    ctx.strokeStyle = "rgba(48,36,22,0.4)";
    ctx.beginPath(); ctx.moveTo(W - k, k); ctx.lineTo(W - k, H - k); ctx.lineTo(k, H - k); ctx.stroke();
    // Lettres sur un calque (les user sans entamer la pierre) : lèvre claire, ombre du haut, fond noir.
    const cal = _e.calquePlaque || (_e.calquePlaque = document.createElement("canvas"));
    cal.width = W; cal.height = H;
    const c2 = cal.getContext("2d");
    c2.textAlign = "center"; c2.textBaseline = "middle";
    const relief = Math.max(1, m.taille * 0.045), encre = "hsl(30,15%," + entre(5, 10).toFixed(1) + "%)";
    const graver = function (texte, x, y, px, poids) {
      _fontePlaque(c2, px, poids);
      const T = texte.toUpperCase();
      c2.fillStyle = "rgba(255,248,232,0.7)"; c2.fillText(T, x + relief * 0.5, y + relief);
      c2.fillStyle = "rgba(20,14,8,0.85)"; c2.fillText(T, x - relief * 0.4, y - relief * 0.6);
      c2.fillStyle = encre; c2.fillText(T, x, y);
    };
    const yH = H / 2 - m.hautTexte / 2 + m.taille / 2 + 1;
    m.lignes.forEach(function (l, i) { graver(l, W / 2, yH + i * m.pas, m.taille, 700); });
    if (m.seconde) {
      graver(m.seconde, W / 2, yH + (m.lignes.length - 1) * m.pas + m.taille * 0.85 + m.taille2 / 2, m.taille2, 600);
    }
    // Usure : la peinture et l'arête des lettres partent par plaques et par points, jamais au point de ne plus lire.
    const usure = entre(0.3, 1);
    c2.globalCompositeOperation = "destination-out";
    const nTaches = Math.round(4 + 10 * usure);
    for (let i = 0; i < nTaches; i++) {
      const x = entre(2 * b, W - 2 * b), y = entre(2 * b, H - 2 * b), rr = entre(0.05, 0.18) * m.taille;
      const gr = c2.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, "rgba(0,0,0," + (entre(0.3, 0.6) * usure).toFixed(3) + ")");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      c2.fillStyle = gr; c2.fillRect(x - rr, y - rr, 2 * rr, 2 * rr);
    }
    c2.fillStyle = "rgba(0,0,0,0.55)";
    const nPoints = Math.round(150 + 350 * usure);
    for (let i = 0; i < nPoints; i++) c2.fillRect(entre(0, W), entre(0, H), entre(1, 2.5), entre(1, 2.5));
    c2.globalCompositeOperation = "source-over";
    ctx.drawImage(cal, 0, 0);
    // Salissures : pied du bloc encrassé, coulures depuis le haut, taches.
    const pied = ctx.createLinearGradient(0, H * 0.45, 0, H);
    pied.addColorStop(0, "rgba(60,46,30,0)");
    pied.addColorStop(1, "rgba(60,46,30," + entre(0.1, 0.28).toFixed(3) + ")");
    ctx.fillStyle = pied; ctx.fillRect(0, 0, W, H);
    const nCoulures = Math.floor(entre(0, 3));
    for (let i = 0; i < nCoulures; i++) {
      const x = entre(b, W - b), l = entre(0.01, 0.03) * W, bas = entre(0.4, 1) * H;
      const gc = ctx.createLinearGradient(0, 0, 0, bas);
      gc.addColorStop(0, "rgba(70,54,34," + entre(0.08, 0.16).toFixed(3) + ")");
      gc.addColorStop(1, "rgba(70,54,34,0)");
      ctx.fillStyle = gc; ctx.fillRect(x, 0, l, bas);
    }
    const nTachesS = Math.round(2 + 4 * usure);
    for (let i = 0; i < nTachesS; i++) {
      const x = entre(0, W), y = entre(0, H), rr = entre(0.03, 0.12) * W;
      const gt = ctx.createRadialGradient(x, y, 0, x, y, rr);
      gt.addColorStop(0, "rgba(74,58,36," + entre(0.05, 0.14).toFixed(3) + ")");
      gt.addColorStop(1, "rgba(74,58,36,0)");
      ctx.fillStyle = gt; ctx.fillRect(x - rr, y - rr, 2 * rr, 2 * rr);
    }
    ctx.restore();
  }

  // Grain de la pierre : tuile de 256 px de points clairs et sombres translucides, faite une fois (graine fixe) et
  // posée en motif, décalée par plaque. 🩸 Un grain au pixel par plaque (getImageData) coûtait ~5 ms par texture.
  let _grain = null;
  function _grainPlaque() {
    if (_grain) return _grain;
    const N = 256, cv = document.createElement("canvas"), alea = _aleaGraine(0x5eed);
    cv.width = N; cv.height = N;
    const g = cv.getContext("2d"), img = g.createImageData(N, N), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = alea() - 0.5, tache = alea() < 0.006;
      const v = tache || n < 0 ? 30 : 255;
      d[i] = v; d[i + 1] = v; d[i + 2] = v - (v > 128 ? 20 : 0);
      d[i + 3] = tache ? 90 : Math.round(Math.abs(n) * 46);
    }
    g.putImageData(img, 0, 0);
    _grain = cv;
    return cv;
  }

  // Police des plaques arrivée (_chargerPolicePlaques) : chaque texture vivante redessinée sur place, avec la même
  // graine (même usure), au même encombrement.
  function _redessinerPlaques() {
    const e = _e;
    if (!e || !e.plaques || !e.plaques.size) return;
    e.plaques.forEach(function (t) { _dessinerPlaque(t.tex.image, t); t.tex.needsUpdate = true; });
    e.sale = true;
  }

  function _rendrePlaque(cle) {
    const e = _e, t = e && e.plaques ? e.plaques.get(cle) : null;
    if (!t || --t.n > 0) return;
    t.tex.dispose(); t.mat.dispose();
    e.plaques.delete(cle);
  }

  // Épure : traits clairs à plat sur la paroi (ligne, talons aux bouts, croix au milieu, flèche vers la droite du
  // regard), lot opaque, couleur EPURE.couleur.
  function _epure(v, lots) {
    const e = _e, F = _faceParoi(v), E = EPURE, w = E.larg / 2, L = E.l / 2, col = _couleurFixe(E.couleur);
    const y = Math.min(E.y, e.hauteur - 0.3), d = F.droite;
    const trait = function (s0, y0, s1, y1) {
      const ds = s1 - s0, dy = y1 - y0, l = Math.hypot(ds, dy);
      if (l < 1e-6) return;
      const ns = -dy / l * w, ny = ds / l * w;
      const A = F.Q(s0 + ns, E.recul), B = F.Q(s1 + ns, E.recul), C = F.Q(s1 - ns, E.recul), D = F.Q(s0 - ns, E.recul);
      lots.opaque.quad([A[0], y0 + ny, A[1]], [B[0], y1 + ny, B[1]], [C[0], y1 - ny, C[1]], [D[0], y0 - ny, D[1]],
        F.n, col);
    };
    trait(-L, y, L, y);
    trait(-L, y - E.talon, -L, y + E.talon);
    trait(L, y - E.talon, L, y + E.talon);
    trait(-E.croix, y - E.croix, E.croix, y + E.croix);
    trait(-E.croix, y + E.croix, E.croix, y - E.croix);
    const bout = d * (L - 0.15);
    trait(bout, y, bout - d * E.fleche, y + E.fleche * 0.7);
    trait(bout, y, bout - d * E.fleche, y - E.fleche * 0.7);
    v.trace = { epureY: +y.toFixed(3), traits: 7 };
  }

  // Portail : cadre de porte (deux montants, linteau) à plat devant la paroi ; lumineux à la couleur d'interaction
  // (jetons sombres) si le point a une liaison (_liaisonsPortail), éteint sinon.
  function _portail(v, lots) {
    const e = _e, F = _faceParoi(v), L = PORTAIL.l / 2, b = PORTAIL.bord, r = PORTAIL.recul, ep = PORTAIL.ep;
    const H = Math.min(PORTAIL.h, e.hauteur - PORTAIL.plafond), ux = Math.cos(v.dir || 0), uz = Math.sin(v.dir || 0);
    v.allume = _liaisonsPortail(v.point).length > 0;
    const lot = v.allume ? lots.lumineux : lots.opaque;
    const col = _couleurFixe(v.allume ? _jetonsSombres().interaction : COULEUR_PORTAIL_ETEINT);
    const barre = function (s0, s1, y0, y1) {
      _rectParoi(lot, F, s0, s1, y0, y1, r + ep, col);
      [[s0, -1], [s1, 1]].forEach(function (q) {
        const p = F.Q(q[0], r), p2 = F.Q(q[0], r + ep);
        lot.quad([p[0], y0, p[1]], [p2[0], y0, p2[1]], [p2[0], y1, p2[1]], [p[0], y1, p[1]], [ux * q[1], 0, uz * q[1]],
          col);
      });
    };
    barre(-L, -L + b, 0, H);
    barre(L - b, L, 0, H);
    barre(-L + b, L - b, H - b, H);
    v.trace = { allume: v.allume, haut: +H.toFixed(3), largeur: PORTAIL.l };
  }

  // Véhicule : petite voiture à hayon le long de l'axe (v.dir), avant vers +s. Caisse = sections en travers
  // (_sectionVehicule) aux stations du profil (VEHICULE.profil, plus celles des passages de roue), reliées de proche
  // en proche et fermées aux deux bouts : capot, pare-brise et lunette inclinés, toit, flancs galbés et rentrés en
  // haut, bas de caisse et boucliers sombres ; normales lissées par sommet sauf aux arêtes vives (plus de 50°).
  // Vitres, phares, calandre et feux : plaques posées à VEHICULE.marge / 2 de la tôle. Roues : pneu à
  // VEHICULE.cotes pans (normales radiales), flanc, jante à branches. 🧱 activé : lot `tole` (matériau _matTole,
  // coordonnées de texture en motifs, projetées selon la face) et voile de poussière par triangle ; 🧱 coupé : la
  // même forme en aplats dans le lot opaque. ⚠️ contrat : l'obstacle est son rectangle au sol (galerieEmprise.js >
  // _obstaclesAcces) — aucun sommet n'en sort ni ne dépasse la hauteur (v.trace.boite : la boîte mesurée).
  // Relevé : v.trace { long, large, haut (m), boite: { long, large, bas, haut }, pans, texture }.
  function _vehicule(v, lots) {
    const e = _e, V = VEHICULE, tex = e.textures === true, lot = tex ? _lot(lots, "tole") : lots.opaque;
    const mg = V.marge, a = v.a - mg, b = v.b - mg;
    const haut = Math.min(DIM_ACCES.vehiculeH, e.hauteur - 0.05), toit = haut - mg;
    const ceinture = Math.min(V.caisse, haut - 0.2), ky = ceinture / V.caisse;
    const ux = Math.cos(v.dir || 0), uz = Math.sin(v.dir || 0), M = TOLE.m;
    const C = {};
    ["carrosserie", "bas", "dessous", "vitre", "pneu", "jante", "moyeu", "phare", "feu", "poussiere"]
      .forEach(function (k) { C[k] = _couleurFixe(V[k]); });
    const boite = { s: 0, t: 0, bas: Infinity, haut: -Infinity };
    // Triangle du repère de la voiture ([s, y, t]) → monde, normales par sommet (même repère), sens corrigé.
    const tri = function (A, B, Cc, nA, nB, nC, col) {
      let gx = (B[1] - A[1]) * (Cc[2] - A[2]) - (B[2] - A[2]) * (Cc[1] - A[1]);
      let gy = (B[2] - A[2]) * (Cc[0] - A[0]) - (B[0] - A[0]) * (Cc[2] - A[2]);
      let gz = (B[0] - A[0]) * (Cc[1] - A[1]) - (B[1] - A[1]) * (Cc[0] - A[0]);
      const l = Math.hypot(gx, gy, gz);
      if (l < 1e-9) return;
      gx /= l; gy /= l; gz /= l;
      if (gx * (nA[0] + nB[0] + nC[0]) + gy * (nA[1] + nB[1] + nC[1]) + gz * (nA[2] + nB[2] + nC[2]) < 0) {
        let x = B; B = Cc; Cc = x; x = nB; nB = nC; nC = x;
        gx = -gx; gy = -gy; gz = -gz;
      }
      const P = [A, B, Cc], N = [nA, nB, nC];
      let c = col;
      if (tex) {
        // Poussière : plus dense vers le sol, déposée sur les faces à plat.
        const ym = (A[1] + B[1] + Cc[1]) / 3;
        const k = Math.min(0.6, V.voile[0] + (V.voile[1] - V.voile[0]) * Math.min(1, ym / toit) +
          (gy > 0.7 ? V.depot : 0)) * (col === C.pneu || col === C.vitre || col === C.dessous ? 0.4 : 1);
        c = { r: col.r + (C.poussiere.r - col.r) * k, g: col.g + (C.poussiere.g - col.g) * k,
          b: col.b + (C.poussiere.b - col.b) * k };
      }
      const W = P.map(function (p) {
        boite.s = Math.max(boite.s, Math.abs(p[0])); boite.t = Math.max(boite.t, Math.abs(p[2]));
        boite.bas = Math.min(boite.bas, p[1]); boite.haut = Math.max(boite.haut, p[1]);
        return [v.cx + ux * p[0] - uz * p[2], p[1], v.cz + uz * p[0] + ux * p[2]];
      });
      // Coordonnées de texture : projection selon l'axe dominant de la face (flanc, dessus, bout).
      const ax = Math.abs(gx), ay = Math.abs(gy), az = Math.abs(gz);
      const uv = !tex ? undefined : [].concat.apply([], P.map(function (p) {
        return az >= ax && az >= ay ? [p[0] / M, p[1] / M] : ay >= ax ? [p[0] / M, p[2] / M] : [p[2] / M, p[1] / M];
      }));
      const i0 = lot.n.length;
      lot.tri(W[0], W[1], W[2], [ux * gx - uz * gz, gy, uz * gx + ux * gz], c, uv);
      for (let i = 0; i < 3; i++) {
        const n = N[i], ln = Math.hypot(n[0], n[1], n[2]) || 1;
        lot.n[i0 + i * 3] = Math.round((ux * n[0] - uz * n[2]) / ln * 127);
        lot.n[i0 + i * 3 + 1] = Math.round(n[1] / ln * 127);
        lot.n[i0 + i * 3 + 2] = Math.round((uz * n[0] + ux * n[2]) / ln * 127);
      }
    };
    // Plaque (vitre, phare) : quadrilatère plat, décollé de VEHICULE.marge / 2 le long de sa normale.
    const plaque = function (q, n, col) {
      const l = Math.hypot(n[0], n[1], n[2]) || 1, d = mg / 2 / l;
      const p = q.map(function (x) { return [x[0] + n[0] * d, x[1] + n[1] * d, x[2] + n[2] * d]; });
      tri(p[0], p[1], p[2], n, n, n, col);
      tri(p[0], p[2], p[3], n, n, n, col);
    };
    // Stations : celles du profil, et quatre par essieu pour le passage de roue (pieds et dessus de l'arche).
    const R = Math.min(V.roue, (ceinture - 0.1) / 2), xa = a - R - 0.2, ra = R + V.passage, rt = R * 0.55;
    const ya = 2 * R + V.passage * 0.8, cles = V.profil;
    const us = cles.map(function (k) { return k[0]; });
    [1, -1].forEach(function (c) {
      [xa - ra, xa - rt, xa + rt, xa + ra].forEach(function (s) {
        const u = c * s / a;
        if (!us.some(function (x) { return Math.abs(x - u) < 0.01; })) us.push(u);
      });
    });
    us.sort(function (x, y) { return y - x; });
    const station = function (u) {
      let i = 0;
      while (i < cles.length - 2 && u < cles[i + 1][0]) i++;
      const A = cles[i], B = cles[i + 1], f = Math.max(0, Math.min(1, (A[0] - u) / (A[0] - B[0])));
      const L = function (j) { return A[j] + (B[j] - A[j]) * f; };
      const s = u * a, d = Math.abs(Math.abs(s) - xa);
      const arche = d >= ra ? 0 : d <= rt ? ya : ya * (ra - d) / (ra - rt);
      const yc = L(3) * ky, cab = L(4);
      return { s: s, w: L(1) * b, yb: Math.max(L(2) * ky, Math.min(arche, yc - 0.06)), yc: yc,
        yt: yc + cab * (toit - yc), cab: cab, bout: Math.abs(u) > 0.9 };
    };
    const S = us.map(station), ns = S.length, np = 12;
    const anneaux = S.map(_sectionVehicule), T = [];
    // Bandes d'un anneau à l'autre : 0 et 10 bas de caisse, 1-2 et 8-9 flanc, 3 et 7 vitrage, 4 et 6 rive du toit,
    // 5 dessus (capot, pare-brise, toit, lunette, coffre), 11 dessous.
    for (let i = 0; i + 1 < ns; i++) {
      const bout = S[i].bout && S[i + 1].bout;
      for (let j = 0; j < np; j++) {
        const k = (j + 1) % np, bas = j === 0 || j === 10 || (bout && (j === 1 || j === 9));
        const col = j === 11 ? C.dessous : bas ? C.bas : C.carrosserie;
        T.push([anneaux[i][j], anneaux[i + 1][j], anneaux[i + 1][k], col, null],
          [anneaux[i][j], anneaux[i + 1][k], anneaux[i][k], col, null]);
      }
    }
    // Bouts : éventail autour du centre de l'anneau.
    [0, ns - 1].forEach(function (i) {
      const A = anneaux[i], c = [A[0][0], (S[i].yb + S[i].yc) / 2, 0];
      for (let j = 0; j < np; j++) T.push([c, A[j], A[(j + 1) % np], C.carrosserie, i ? -1 : 1]);
    });
    // Normales : par triangle, puis par sommet la somme de celles des triangles voisins à moins de 50° (arêtes
    // vives gardées : ceinture, boucliers ; galbe lissé). Vers l'extérieur : l'anneau tourne toujours dans le même
    // sens, la normale géométrique d'une bande pointe vers l'intérieur ; un bout regarde vers son côté de s.
    const par = new Map();
    const cle = function (p) { return p[0].toFixed(3) + "," + p[1].toFixed(3) + "," + p[2].toFixed(3); };
    T.forEach(function (t) {
      const A = t[0], B = t[1], D = t[2];
      let gx = (B[1] - A[1]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[1] - A[1]);
      let gy = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]);
      let gz = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]);
      const l = Math.hypot(gx, gy, gz);
      if (l < 1e-9) { t.n = null; return; }
      const sens = t[4] === null ? -1 : gx * t[4] < 0 ? -1 : 1;
      t.n = [sens * gx / l, sens * gy / l, sens * gz / l];
      t.aire = l;
      [A, B, D].forEach(function (p) {
        const k = cle(p);
        if (!par.has(k)) par.set(k, []);
        par.get(k).push(t);
      });
    });
    const lisse = function (t, p) {
      const n = [0, 0, 0];
      par.get(cle(p)).forEach(function (o) {
        if (o.n[0] * t.n[0] + o.n[1] * t.n[1] + o.n[2] * t.n[2] < 0.64) return;
        n[0] += o.n[0] * o.aire; n[1] += o.n[1] * o.aire; n[2] += o.n[2] * o.aire;
      });
      return n;
    };
    T.forEach(function (t) {
      if (t.n) tri(t[0], t[1], t[2], lisse(t, t[0]), lisse(t, t[1]), lisse(t, t[2]), t[3]);
    });
    // Vitrage : le flanc de l'habitacle est un plan (t ne dépend que de y), le pare-brise et la lunette aussi.
    const iC = cles.findIndex(function (k) { return k[4] === 1; }), sC = cles[iC - 1][0] * a, sF = cles[iC][0] * a;
    const sR = cles[iC + 1][0] * a, sH = cles[iC + 2][0] * a, yH = cles[iC + 2][3] * ky;
    const flanc = _sectionVehicule({ s: 0, w: b, yb: V.garde, yc: ceinture, yt: toit, cab: 1 });
    const t3 = flanc[3][2], y3 = flanc[3][1], t4 = flanc[4][2], y4 = flanc[4][1], t5 = flanc[5][2];
    const tY = function (y) { return t3 + (t4 - t3) * (y - y3) / (y4 - y3); };
    const y0 = ceinture + 0.05, y1 = y4 - 0.05, sB = (sF + sR) / 2;
    const sAv = function (y) { return sC + (sF - sC) * (y - ceinture) / (toit - ceinture) - 0.09; };
    const sAr = function (y) { return sH + (sR - sH) * (y - yH) / (toit - yH) + 0.09; };
    if (y1 > y0 + 0.03) {
      [1, -1].forEach(function (c) {
        const n = [0, t3 - t4, c * (y4 - y3)];
        const P = function (s, y) { return [s, y, c * tY(y)]; };
        plaque([P(sAv(y0), y0), P(sB + 0.03, y0), P(sB + 0.03, y1), P(sAv(y1), y1)], n, C.vitre);
        plaque([P(sB - 0.03, y0), P(sAr(y0), y0), P(sAr(y1), y1), P(sB - 0.03, y1)], n, C.vitre);
      });
      // Pare-brise (du capot au toit) et lunette (du toit au hayon) : trapèzes, 12 % de montant en bas et en haut.
      [[sC, ceinture, sF, 1], [sH, yH, sR, -1]].forEach(function (g) {
        const P = function (f, c) {
          return [g[0] + (g[2] - g[0]) * f, g[1] + (toit - g[1]) * f, c * (t3 + (t5 - t3) * f - 0.07)];
        };
        plaque([P(0.12, -1), P(0.12, 1), P(0.88, 1), P(0.88, -1)], [g[3] * (toit - g[1]), g[3] * (g[0] - g[2]), 0],
          C.vitre);
      });
    }
    // Phares et calandre sur le bout avant, feux sur le bout arrière.
    [[0, 1, C.phare], [ns - 1, -1, C.feu]].forEach(function (g) {
      const st = S[g[0]], n = [g[1], 0, 0], yh = st.yc - 0.03, yl = Math.max(st.yb + 0.03, yh - 0.1);
      const w = st.w - 0.09;
      if (yh - yl < 0.03) return;
      [1, -1].forEach(function (c) {
        plaque([[st.s, yl, c * w * 0.5], [st.s, yl, c * w], [st.s, yh, c * w], [st.s, yh, c * w * 0.5]], n, g[2]);
      });
      if (g[1] < 0) return;
      plaque([[st.s, yl, -w * 0.38], [st.s, yl, w * 0.38], [st.s, yh, w * 0.38], [st.s, yh, -w * 0.38]], n, C.bas);
    });
    // Roues : axe en travers (t), posées au sol, face extérieure dans le plan du flanc.
    const N = V.cotes, rj = R * 0.62;
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (r) {
      const sc = r[0] * xa, te = r[1] * b, ti = r[1] * (b - V.roueL), nf = [0, 0, r[1]], ni = [0, 0, -r[1]];
      const pt = function (k, rayon, t) {
        const an = 2 * Math.PI * k / N;
        return [sc + rayon * Math.cos(an), R + rayon * Math.sin(an), t];
      };
      const nr = function (k) { const an = 2 * Math.PI * k / N; return [Math.cos(an), Math.sin(an), 0]; };
      for (let k = 0; k < N; k++) {
        tri(pt(k, R, ti), pt(k + 1, R, ti), pt(k + 1, R, te), nr(k), nr(k + 1), nr(k + 1), C.pneu);
        tri(pt(k, R, ti), pt(k + 1, R, te), pt(k, R, te), nr(k), nr(k + 1), nr(k), C.pneu);
        tri(pt(k, rj, te), pt(k, R, te), pt(k + 1, R, te), nf, nf, nf, C.pneu);
        tri(pt(k, rj, te), pt(k + 1, R, te), pt(k + 1, rj, te), nf, nf, nf, C.pneu);
        // Jante à branches : un secteur clair, un secteur sombre.
        tri([sc, R, te], pt(k, rj, te), pt(k + 1, rj, te), nf, nf, nf, k % 2 ? C.moyeu : C.jante);
        tri([sc, R, ti], pt(k, R, ti), pt(k + 1, R, ti), ni, ni, ni, C.dessous);
      }
    });
    v.trace = { long: +(2 * v.a).toFixed(3), large: +(2 * v.b).toFixed(3), haut: +haut.toFixed(3),
      boite: { long: +(2 * boite.s).toFixed(4), large: +(2 * boite.t).toFixed(4), bas: +boite.bas.toFixed(4),
        haut: +boite.haut.toFixed(4) }, pans: N, texture: tex };
  }

  // Section en travers de la caisse à la station `o` (_vehicule) → 12 points [s, y, t], du bas du flanc +t au bas
  // du flanc −t en passant par le toit : bas de caisse rentré, flanc galbé (le plus large aux 7/10 de sa hauteur),
  // ceinture, haut des vitres rentré de VEHICULE.devers × `o.cab`, rive du toit. Capot et coffre (`o.cab` = 0) :
  // les trois derniers points se confondent à la ceinture.
  function _sectionVehicule(o) {
    const V = VEHICULE, h = o.yc - o.yb, w3 = o.w - 0.04, w4 = w3 - V.devers * o.cab;
    const demi = [[o.w - 0.07, o.yb], [o.w - 0.015, o.yb + Math.min(0.07, h * 0.4)], [o.w, o.yb + h * 0.7], [w3, o.yc],
      [w4, o.yt - 0.04 * o.cab], [w4 - 0.05 * o.cab, o.yt]];
    return demi.map(function (p) { return [o.s, p[1], p[0]]; })
      .concat(demi.slice().reverse().map(function (p) { return [o.s, p[1], -p[0]]; }));
  }

  // Matériau de la tôle du véhicule (🧱), fait au premier véhicule construit (aucun coût sans véhicule ni 🧱
  // coupé) : carte claire + normal map, couleurs par sommet ; suit les Textures HD (_habiller, _detailler).
  function _matTole() {
    const e = _e;
    if (e.mats.tole) return e.mats.tole;
    const t0 = performance.now();
    e.mats.tole = _habiller(_detailler(new THREE.MeshLambertMaterial({ vertexColors: true }), TOLE.m), "tole",
      _toleUsee, TOLE.graine);
    e.msTole = performance.now() - t0;
    return e.mats.tole;
  }

  // Tôle usée (TOLE) : peinture passée en plaques larges à deux échelles, coulures verticales (bruit étiré en
  // hauteur), piqûres sombres, grain fin ; hauteur presque plane (bosses très douces, piqûres en creux).
  // → { couleur, normale } (canvas n × n). 🩸 Hauteur en v vers le haut (comme _appareil) : ligne y écrite à n − 1 − y.
  function _toleUsee(alea) {
    const T = TOLE, n = _px(T), q = _fin(), haut = new Float32Array(n * n), img = new Uint8ClampedArray(n * n * 4);
    const base = new THREE.Color(T.couleur), large = _champBoucle(alea, 4, 4, n), moyen = _champBoucle(alea, 13, 13, n);
    const coule = _champBoucle(alea, 26, 3, n), bosse = _champBoucle(alea, 6, 6, n), pique = new Float32Array(n * n);
    for (let i = 0; i < T.piqures; i++) {
      const cx = alea() * n, cy = alea() * n, rr = (0.7 + alea() * 1.3) * q, f = 0.25 + alea() * 0.4;
      for (let y = Math.floor(cy - rr); y <= cy + rr; y++) {
        for (let x = Math.floor(cx - rr); x <= cx + rr; x++) {
          const d = Math.hypot(x - cx, y - cy);
          if (d > rr) continue;
          const p = (((y % n) + n) % n) * n + (((x % n) + n) % n);
          pique[p] = Math.max(pique[p], f * (1 - d / rr));
        }
      }
    }
    let graine = Math.floor(alea() * 2147483647) | 1;
    const grain = function () { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296; };
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = y * n + x, o4 = ((n - 1 - y) * n + x) * 4;
        const f = (1 - T.plaques * (0.6 * large[p] + 0.4 * moyen[p])) *
          (1 - T.coulures * Math.max(0, coule[p] * 2 - 1)) * (1 - pique[p]) * (1 + (grain() - 0.5) * T.grain);
        haut[p] = 0.3 * bosse[p] + 0.05 * moyen[p] - 0.25 * pique[p] + (grain() - 0.5) * 0.02;
        img[o4] = base.r * 255 * f; img[o4 + 1] = base.g * 255 * f * (1 - 0.05 * pique[p]);
        img[o4 + 2] = base.b * 255 * f * (1 - 0.12 * pique[p]); img[o4 + 3] = 255;
      }
    }
    return { couleur: _canvasDe(img, n), normale: _carteNormale(haut, n, T.relief * q) };
  }

  // ── Arc de soutènement ; ossuaire, outil de carrier, fontis ───────────────────────────────────────────────
  // Formes faites en code, sans fichier : peu de triangles, lot opaque du volume ou de la tuile (couleurs par
  // sommet). L'arc lit la charte 🧱 coupé (sa couleur de légende) et prend la pierre des parois 🧱 activé (ses deux
  // lots texturés, _lotsArc) ; le fontis lit la charte (remblais du cône) ; ossuaire et outil ont des couleurs de la
  // scène, comme le véhicule (_vehicule).

  // Lots d'une tuile pour ses arcs → { claveaux, pierre, tympan, tex }. 🧱 activé : trois lots à coordonnées de
  // texture, les claveaux (matériau `claveau`, _matClaveau), la pierre de taille des piédroits et des impostes
  // (matériau `paroi` : l'appareil des parois, avec son ombre de contact) et les moellons des tympans (matériau
  // `blocage`, _matBlocage) ; 🧱 coupé : le lot opaque de la tuile.
  // Pourquoi trois lots : un claveau est une pierre entière (planche CLAVEAU, une case par face), piédroits et
  // impostes réemploient l'appareil répété en mètres déjà dessiné pour les parois, et le tympan a sa maçonnerie
  // propre, plus rustique — dans l'appareil des parois il se fond en elles et l'arc ne se détache plus.
  function _lotsArc(opaque, h) {
    if (_e.textures !== true) return { claveaux: opaque, pierre: opaque, tympan: opaque, tex: false };
    const pierre = new Lot();
    pierre.ombre = { sol: 0, plafond: h };
    return { claveaux: new Lot(), pierre: pierre, tympan: new Lot(), tex: true };
  }

  // Maillages des arcs texturés d'une tuile (famille « arc ») : trois appels de dessin par tuile qui porte un arc,
  // aucun sans arc ni 🧱 coupé (les arcs sont alors dans le lot opaque).
  function _poserArcs(arcs, ajouter) {
    if (!arcs.tex || !arcs.claveaux.p.length) return;
    _paroiTexturee();
    ajouter(arcs.claveaux, _matClaveau(), 0, "arc");
    ajouter(arcs.pierre, _e.mats.paroi, 0, "arc");
    ajouter(arcs.tympan, _matBlocage(), 0, "arc");
  }

  // Arc de soutènement `s` (polyligne `arc`) dans les lots `lots` (_lotsArc) : un arc par segment
  // (_arcPleinCintre), dans les trois rendus. Mixte et galerie (`mx` : leur modèle) : un segment en travers d'un
  // tube va d'une paroi du tube à l'autre (_arcEntreParois) ; sinon (structures, chambre), tel que dessiné.
  // Relevé du checkup : e.arcs (structure → [{ niveau, a, b (px), portee, piedH, intradosY, cleY, claveaux, k,
  // tube, triangles, texture, teinte }]).
  function _arcSoutenement(lots, s, mx) {
    const e = _e, sc = e.sc, out = [];
    const pts = (s.points || []).filter(function (p) { return p && Number.isFinite(p.x) && Number.isFinite(p.y); });
    const taille = function () {
      return lots.claveaux.p.length + (lots.tex ? lots.pierre.p.length + lots.tympan.p.length : 0);
    };
    for (let i = 0; i + 1 < pts.length; i++) {
      const ab = _arcEntreParois(pts[i], pts[i + 1], mx);
      if (!ab) continue;
      const n0 = taille();
      const r = _arcPleinCintre(lots, ab.a.x / sc, ab.a.y / sc, ab.b.x / sc, ab.b.y / sc, ab.biais, !ab.tube);
      if (!r) continue;
      out.push(Object.assign(r, { niveau: e.niveau, tube: ab.tube, triangles: (taille() - n0) / 9,
        a: [+ab.a.x.toFixed(2), +ab.a.y.toFixed(2)], b: [+ab.b.x.toFixed(2), +ab.b.y.toFixed(2)] }));
    }
    (e.arcs || (e.arcs = new Map())).set(s, out);
  }

  // Bouts (px) de l'arc dessiné de a à b → { a, b, tube, biais } | null (segment nul). Mixte ou galerie, milieu dans
  // un tube (axe à ARC.tube m au plus, hors chambre, milieu dans sa largeur), segment en travers (à plus de 30° de
  // l'axe) : les points où la ligne du segment coupe les deux parois du tube (paroi à paroi, sens a → b gardé) ;
  // `biais` : pente des parois dans le repère de l'arc (ds/dw, le long de l'arc par unité de profondeur), pour que le
  // tympan d'un arc oblique suive la paroi. Sinon (chambre, rendu structures, arc le long de la galerie) : les bouts
  // dessinés, d'une structure à l'autre, biais nul.
  function _arcEntreParois(a, b, mx) {
    const sc = _e.sc, dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
    if (L < 1e-6) return null;
    const brut = { a: a, b: b, tube: false, biais: 0 };
    if (!mx) return brut;
    const xm = (a.x + b.x) / 2, ym = (a.y + b.y) / 2, pp = mx.plusProche(xm, ym, ARC.tube * sc);
    if (!pp || pp.d > pp.w || mx.enChambre(xm, ym) || !mx.tubeAu(pp.arete, pp.t)) return brut;
    const r = mx.aretes[pp.arete];
    if (!r || !r.l) return brut;
    const ex = dx / L, ey = dy / L, nx = -(r.by - r.ay) / r.l, ny = (r.bx - r.ax) / r.l, nd = nx * ex + ny * ey;
    if (Math.abs(nd) < 0.5) return brut;
    const off = nx * (xm - pp.x) + ny * (ym - pp.y);
    const u0 = (-pp.w - off) / nd, u1 = (pp.w - off) / nd, lo = Math.min(u0, u1), hi = Math.max(u0, u1);
    const ax = (r.bx - r.ax) / r.l, ay = (r.by - r.ay) / r.l, dn = ax * -ey + ay * ex;
    return { a: { x: xm + ex * lo, y: ym + ey * lo }, b: { x: xm + ex * hi, y: ym + ey * hi }, tube: true,
      biais: Math.abs(dn) > 1e-6 ? (ax * ex + ay * ey) / dn : 0 };
  }

  // Arc plein cintre de (ax, az) à (bx, bz) (m) : deux piédroits et leur imposte, claveaux en demi-cercle (demi-
  // ellipse surbaissée si la portée dépasse ce que le ciel permet), extrados à la clé au ciel du niveau (ARC) →
  // relevé | null (portée sous ARC.porteeMin). Joints : faces des claveaux en couleur de mortier (assombrie), fond
  // bouché. Tympan (_tympanArc) au-dessus de l'extrados ; `biais` : pente des parois (_arcEntreParois) ; `ferme` :
  // sans paroi de tube contre lui (structures, chambre), ses bouts sont fermés. `lots` (_lotsArc) : texturé
  // (`lots.tex`), chaque face d'un claveau, joints compris, prend une case entière de la planche CLAVEAU ; piédroits
  // et impostes prennent l'appareil des parois, en mètres (_pave) ; le tympan, ses moellons (BLOCAGE).
  function _arcPleinCintre(lots, ax, az, bx, bz, biais, ferme) {
    const e = _e, A = ARC, h = e.hauteur, dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    if (L < A.porteeMin) return null;
    const ux = dx / L, uz = dz / L, nx = -uz, nz = ux, cx = (ax + bx) / 2, cz = (az + bz) / 2;
    const pied = Math.min(A.pied, L * 0.2), ri = L / 2 - pied, ep = Math.min(A.ep, pied), re = ri + ep;
    const piedMin = Math.min(A.piedMin, h * 0.4);
    let ys = h - re, kv = 1;
    if (ys < piedMin) { ys = piedMin; kv = (h - ys) / re; }
    // 🧱 activé : la teinte des parois de pierre de taille, partout (décision produit) — la texture seule, jamais
    // la teinte plus chaude de la 2e masse : un arc est bâti, pas taillé dans la masse.
    const tex = lots.tex, base = tex ? BLANC : _couleur("structures", "arc");
    const teinte = function (f) {
      return { r: Math.min(1, base.r * f), g: Math.min(1, base.g * f), b: Math.min(1, base.b * f) };
    };
    const mortier = teinte(A.mortier), alea = _aleaGraine(_hachage(cx.toFixed(2) + "," + cz.toFixed(2)));
    const Q = function (s, t) { return [cx + ux * s + nx * t, cz + uz * s + nz * t]; };
    const P = A.prof / 2, yi = Math.max(0, ys - A.imposte);
    // Appareil des parois (matériau `paroi` : coordonnées de texture en mètres), origine tirée par arc.
    const mp = tex ? 1 : undefined, up = tex ? alea() * PIERRE.m : undefined;
    [-1, 1].forEach(function (c) {
      const s0 = c * (L / 2 - pied), s1 = c * L / 2, s2 = c * (L / 2 - pied - A.deborde);
      if (yi > 0.02) {
        _pave(lots.pierre, Q, Math.min(s0, s1), Math.max(s0, s1), -P, P, 0, yi, teinte(A.piedroit), mp, up);
      }
      _pave(lots.pierre, Q, Math.min(s2, s1), Math.max(s2, s1), -P - A.deborde, P + A.deborde, yi, ys,
        teinte(A.sommier), mp, up);
    });
    // Face d'un claveau : une case de la planche tirée par face, retournée une fois sur deux (CLAVEAU).
    const lot = lots.claveaux, nc = CLAVEAU.cases, bord = 0.02 / nc;
    const face = function (a, b, c, d, nrm, col) {
      if (!tex) { lot.quad(a, b, c, d, nrm, col); return; }
      const j = Math.floor(alea() * nc * nc), v0 = Math.floor(j / nc) / nc + bord, v1 = v0 + 1 / nc - 2 * bord;
      let u0 = (j % nc) / nc + bord, u1 = u0 + 1 / nc - 2 * bord;
      if (alea() < 0.5) { const u = u0; u0 = u1; u1 = u; }
      lot.quad(a, b, c, d, nrm, col, [u0, v0, u1, v0, u1, v1, u0, v1]);
    };
    let n = Math.round(Math.PI * (ri + re) / 2 / A.claveau);
    n = Math.max(A.min, Math.min(A.max, n));
    if (n % 2 === 0) n += n < A.max ? 1 : -1;
    const g = A.joint / ((ri + re) / 2);
    const V = function (r, th, w) {
      const u = r * Math.cos(th);
      return [cx + ux * u + nx * w, ys + kv * r * Math.sin(th), cz + uz * u + nz * w];
    };
    const N = function (gu, gy) {
      const l = Math.hypot(gu, gy) || 1;
      return [ux * gu / l, gy / l, uz * gu / l];
    };
    for (let k = 0; k < n; k++) {
      const t0 = Math.PI * k / n + (k ? g / 2 : 0), t1 = Math.PI * (k + 1) / n - (k < n - 1 ? g / 2 : 0);
      const w = P + (k === (n - 1) / 2 ? A.cle : 0), tm = (t0 + t1) / 2;
      // 🧱 activé : une couleur de sommet ne dépasse jamais 1, le claveau est seulement assombri.
      const col = teinte(tex ? 1 - A.nuance * alea() : 1 + A.nuance * (2 * alea() - 1));
      const I0 = V(ri, t0, w), I1 = V(ri, t1, w), E0 = V(re, t0, w), E1 = V(re, t1, w);
      const i0 = V(ri, t0, -w), i1 = V(ri, t1, -w), e0 = V(re, t0, -w), e1 = V(re, t1, -w);
      face(I0, I1, E1, E0, [nx, 0, nz], col);
      face(i0, i1, e1, e0, [-nx, 0, -nz], col);
      const gr = N(Math.cos(tm), Math.sin(tm) / kv);
      face(I0, I1, i1, i0, [-gr[0], -gr[1], -gr[2]], col);
      // Extrados noyé dans le tympan, sauf celui de la clé qui le dépasse en profondeur.
      if (w > P) face(E0, E1, e1, e0, gr, col);
      if (k) face(I0, E0, e0, i0, N(Math.sin(t0), -kv * Math.cos(t0)), mortier);
      if (k < n - 1) face(I1, E1, e1, i1, N(-Math.sin(t1), kv * Math.cos(t1)), mortier);
      // 🩸 Fond du joint : sans lui, le jour du joint traverse l'arc de part en part (fond de galerie vu à travers).
      if (k) {
        const tp = Math.PI * k / n - g / 2, wf = P - A.fond;
        [1, -1].forEach(function (c) {
          face(V(ri, tp, c * wf), V(ri, t0, c * wf), V(re, t0, c * wf), V(re, tp, c * wf),
            [c * nx, 0, c * nz], mortier);
        });
      }
    }
    _tympanArc(lots.tympan, { cx: cx, cz: cz, ux: ux, uz: uz, L: L, re: re, ys: ys, kv: kv, n: n, h: h, P: P,
      biais: biais || 0, ferme: !!ferme, u0: tex ? alea() * BLOCAGE.m : undefined }, teinte(A.tympan));
    return { portee: +L.toFixed(3), piedH: +ys.toFixed(3), intradosY: +(ys + kv * ri).toFixed(3),
      cleY: +(ys + kv * re).toFixed(3), claveaux: n, k: +kv.toFixed(3), pied: +pied.toFixed(3), tympan: true,
      texture: tex, teinte: "#" + new THREE.Color(base.r, base.g, base.b).getHexString() };
  }

  // Tympan de l'arc `a` (_arcPleinCintre) : maçonnerie pleine, de la profondeur de l'arc, entre l'extrados et le ciel
  // (h) d'un bout à l'autre de la portée ; seule l'ouverture sous l'intrados reste vide. Faces avant et arrière :
  // une bande par claveau (de l'extrados au ciel, mêmes angles que les joints) et une bande au-dessus de chaque
  // piédroit ; dessus au ciel (vu en vue d'édition) ; bouts fermés seulement sans paroi de tube (`a.ferme`). Arc
  // oblique dans un tube : les bandes des piédroits suivent la paroi (`a.biais`), jamais en deçà de l'extrados.
  // ⚠️ contrat : tout est au-dessus de l'imposte, hors de l'ouverture ; le pas ne change pas (l'arc n'est pas un
  // obstacle). Coût : 6n + 8 triangles de plus que l'arc seul (fonds de joint compris, extrados noyés retirés).
  // `a.u0` défini (🧱 activé) : moellons (BLOCAGE), coordonnées de texture en motifs (mètres / BLOCAGE.m, origine
  // `a.u0` m tirée par arc) — la portée et la hauteur sur les faces, la portée et la profondeur au dessus, la
  // profondeur et la hauteur aux bouts.
  function _tympanArc(lot, a, col) {
    const nx = -a.uz, nz = a.ux, h = a.h, w = a.P - ARC.retrait, re = a.re, tex = a.u0 !== undefined;
    const M = BLOCAGE.m;
    const W = function (s, y, t) { return [a.cx + a.ux * s + nx * t, y, a.cz + a.uz * s + nz * t]; };
    // Face verticale à la profondeur t, de quatre points (s, y).
    const pan = function (q, t, nrm) {
      lot.quad(W(q[0], q[1], t), W(q[2], q[3], t), W(q[4], q[5], t), W(q[6], q[7], t), nrm, col,
        tex ? [(q[0] + a.u0) / M, q[1] / M, (q[2] + a.u0) / M, q[3] / M, (q[4] + a.u0) / M, q[5] / M,
          (q[6] + a.u0) / M, q[7] / M] : undefined);
    };
    const bout = function (c, t) {
      const s = c * a.L / 2 + a.biais * t;
      return c > 0 ? Math.max(re, s) : Math.min(-re, s);
    };
    [1, -1].forEach(function (c) {
      const t = c * w, nrm = [c * nx, 0, c * nz];
      for (let j = 0; j < a.n; j++) {
        const t0 = Math.PI * j / a.n, t1 = Math.PI * (j + 1) / a.n;
        const u0 = re * Math.cos(t0), u1 = re * Math.cos(t1);
        pan([u0, a.ys + a.kv * re * Math.sin(t0), u1, a.ys + a.kv * re * Math.sin(t1), u1, h, u0, h], t, nrm);
      }
      [1, -1].forEach(function (d) {
        const sb = bout(d, t);
        if (Math.abs(sb) - re < 1e-4) return;
        pan([d * re, a.ys, sb, a.ys, sb, h, d * re, h], t, nrm);
      });
    });
    const b0 = bout(-1, w), b1 = bout(1, w), b2 = bout(1, -w), b3 = bout(-1, -w);
    lot.quad(W(b0, h, w), W(b1, h, w), W(b2, h, -w), W(b3, h, -w), [0, 1, 0], col,
      tex ? [(b0 + a.u0) / M, w / M, (b1 + a.u0) / M, w / M, (b2 + a.u0) / M, -w / M, (b3 + a.u0) / M, -w / M]
        : undefined);
    if (!a.ferme) return;
    [1, -1].forEach(function (d) {
      const s = d * a.L / 2;
      lot.quad(W(s, a.ys, -w), W(s, a.ys, w), W(s, h, w), W(s, h, -w), [d * a.ux, 0, d * a.uz], col,
        tex ? [-w / M, a.ys / M, w / M, a.ys / M, w / M, h / M, -w / M, h / M] : undefined);
    });
  }

  // Relevé des arcs construits (KtaVue3D.etat().arcs, checkup).
  function _etatArcs() {
    const out = [];
    if (_e && _e.arcs) _e.arcs.forEach(function (l) { l.forEach(function (a) { out.push(a); }); });
    return out;
  }

  // Quad de quatre points du repère du volume ([s, t, y]) → monde, normale [ns, ny, nt] du même repère (normée ici).
  function _quadRepere(lot, v, pts, n, col) {
    const Q = _repere(v), w = pts.map(function (p) { const q = Q(p[0], p[1]); return [q[0], p[2], q[1]]; });
    lot.quad(w[0], w[1], w[2], w[3], _normaleRepere(v, n), col);
  }

  // Normale [ns, ny, nt] du repère du volume → monde, normée.
  function _normaleRepere(v, n) {
    const ux = Math.cos(v.dir || 0), uz = Math.sin(v.dir || 0), l = Math.hypot(n[0], n[1], n[2]) || 1;
    return [(ux * n[0] - uz * n[2]) / l, n[1] / l, (uz * n[0] + ux * n[2]) / l];
  }

  // Cylindre d'axe t (repère du volume) : centre (s, y), rayon r, de t0 à t1, `cotes` faces et ses deux fonds.
  function _cylindreT(lot, v, s, y, r, t0, t1, cotes, col) {
    for (let k = 0; k < cotes; k++) {
      const a0 = 2 * Math.PI * k / cotes, a1 = 2 * Math.PI * (k + 1) / cotes, am = (a0 + a1) / 2;
      const s0 = s + r * Math.cos(a0), y0 = y + r * Math.sin(a0), s1 = s + r * Math.cos(a1), y1 = y + r * Math.sin(a1);
      _quadRepere(lot, v, [[s0, t0, y0], [s1, t0, y1], [s1, t1, y1], [s0, t1, y0]], [Math.cos(am), Math.sin(am), 0],
        col);
      [[t0, -1], [t1, 1]].forEach(function (f) {
        _triRepere(lot, v, [[s, f[0], y], [s0, f[0], y0], [s1, f[0], y1]], [0, 0, f[1]], col);
      });
    }
  }

  // Triangle de trois points du repère du volume ([s, t, y]) → monde (_quadRepere).
  function _triRepere(lot, v, pts, n, col) {
    const Q = _repere(v), w = pts.map(function (p) { const q = Q(p[0], p[1]); return [q[0], p[2], q[1]]; });
    lot.tri(w[0], w[1], w[2], _normaleRepere(v, n), col);
  }

  // Ossuaire : pan d'ossements rangés contre la paroi (_faceParoi, la place des formes murales), de OSSUAIRE.h au
  // plus (OSSUAIRE.plafond sous le ciel), ACCES_DIM.ossuaireL de long, ossuaireEp d'épaisseur : bouts d'os arrondis
  // (_boutOs) en rangées décalées sur un fond sombre, deux rangées de crânes (_crane), couronnement d'os longs
  // (OSSUAIRE.rangs, parts de la hauteur) ; ivoire sale tiré par os dans OSSUAIRE.os. ⚠️ contrat : l'obstacle est
  // galerieEmprise.js > _obstaclesAcces (genre « ossuaire »), le même pan.
  function _ossuaire(v, lots) {
    const e = _e, O = OSSUAIRE, D = DIM_ACCES, F = _faceParoi(v), lot = lots.opaque;
    const H = Math.min(O.h, e.hauteur - O.plafond), L = D.ossuaireL / 2, ep = D.ossuaireEp, fond = ep - O.relief;
    const alea = _aleaGraine(_hachage("ossuaire," + v.cx.toFixed(2) + "," + v.cz.toFixed(2)));
    const ux = Math.cos(v.dir || 0), uz = Math.sin(v.dir || 0), nf = F.n, sombre = _couleurFixe(O.fond);
    const tire = function (l) { return _couleurFixe(l[Math.floor(alea() * l.length)]); };
    const P = function (s, r, y) { const q = F.Q(s, r); return [q[0], y, q[1]]; };
    // Normale (ns le long du pan, nr vers la galerie, ny) → monde, normée.
    const N = function (ns, nr, ny) {
      const l = Math.hypot(ns, nr, ny) || 1;
      return [(ux * ns + nf[0] * nr) / l, ny / l, (uz * ns + nf[2] * nr) / l];
    };
    // Masse : face sombre, deux bouts (normale vers +s puis −s, celle de _repere) ; le dessus est le couronnement.
    _rectParoi(lot, F, -L, L, 0, H, fond, sombre);
    [[-L, -1], [L, 1]].forEach(function (b) {
      lot.quad(P(b[0], 0, 0), P(b[0], fond, 0), P(b[0], fond, H), P(b[0], 0, H), [ux * b[1], 0, uz * b[1]], sombre);
    });
    let cranes = 0;
    O.rangs.forEach(function (rg) {
      const y0 = rg[0] * H, y1 = rg[1] * H;
      if (rg[2] === "os") {
        for (let y = y0, j = 0; y + O.rang <= y1 + 1e-6; y += O.rang, j++) {
          for (let s = -L + O.pas / 2 + (j % 2 ? O.pas / 2 : 0); s + O.bout / 2 <= L; s += O.pas) {
            const b = O.bout * (0.8 + 0.3 * alea()) / 2, r = fond + O.relief * (0.3 + 0.5 * alea());
            _boutOs(lot, P, N, s + (alea() - 0.5) * 0.02, y + O.rang / 2, b, r, r + O.dome, alea(), tire(O.os));
          }
        }
      } else if (rg[2] === "cranes") {
        const C = O.cranes;
        for (let s = -L + C.pas / 2; s + C.l / 2 <= L; s += C.pas) {
          _crane(lot, P, N, s, (y0 + y1) / 2, C, ep + C.avance, tire(O.crane), _couleurFixe(O.orbite));
          cranes++;
        }
      } else {
        // Couronnement : un lit d'os longs couchés le long de la paroi.
        lot.quad(P(-L, ep, y0), P(L, ep, y0), P(L, ep, y1), P(-L, ep, y1), nf, tire(O.os));
        lot.quad(P(-L, 0, y1), P(L, 0, y1), P(L, ep, y1), P(-L, ep, y1), [0, 1, 0], tire(O.os));
      }
    });
    v.trace = { ossuaireH: +H.toFixed(3), long: +(2 * L).toFixed(3), ep: ep, cranes: cranes };
  }

  // Bout d'os vu de face : épiphyse en dôme bas à OSSUAIRE.cotesOs pans, centre (s, y), rayon b, bord au recul r0,
  // sommet à r1 ; `tour` (0 → 1) fait tourner le polygone (deux os voisins ne se ressemblent pas).
  function _boutOs(lot, P, N, s, y, b, r0, r1, tour, col) {
    const k = OSSUAIRE.cotesOs, d = r1 - r0, T = P(s, r1, y);
    for (let i = 0; i < k; i++) {
      const a0 = 2 * Math.PI * (i + tour) / k, a1 = 2 * Math.PI * (i + 1 + tour) / k, am = (a0 + a1) / 2;
      lot.tri(P(s + b * Math.cos(a0), r0, y + b * Math.sin(a0)), P(s + b * Math.cos(a1), r0, y + b * Math.sin(a1)), T,
        N(Math.cos(am) * d, b, Math.sin(am) * d), col);
    }
  }

  // Crâne d'un pan d'ossuaire : moitié avant d'une sphère aplatie (C.l × C.h, C.p de profondeur, nez au recul
  // `front`), centre (s, yc) ; C.longs fuseaux, C.lats (rad) les parallèles ; orbites et nez sombres posés devant.
  function _crane(lot, P, N, s, yc, C, front, col, sombre) {
    const ax = C.l / 2, ay = C.h / 2, az = C.p, rc = front - az, lats = C.lats, n = C.longs;
    const pt = function (ph, t) {
      return P(s + ax * Math.sin(ph) * Math.cos(t), rc + az * Math.cos(ph) * Math.cos(t), yc + ay * Math.sin(t));
    };
    const nm = function (ph, t) {
      return N(Math.sin(ph) * Math.cos(t) / ax, Math.cos(ph) * Math.cos(t) / az, Math.sin(t) / ay);
    };
    for (let i = 0; i < n; i++) {
      const p0 = -Math.PI / 2 + Math.PI * i / n, p1 = -Math.PI / 2 + Math.PI * (i + 1) / n, pm = (p0 + p1) / 2;
      for (let j = 0; j + 1 < lats.length; j++) {
        const t0 = lats[j], t1 = lats[j + 1], tm = (t0 + t1) / 2;
        if (j + 2 === lats.length) lot.tri(pt(p0, t0), pt(p1, t0), pt(0, t1), nm(pm, tm), col);
        else lot.quad(pt(p0, t0), pt(p1, t0), pt(p1, t1), pt(p0, t1), nm(pm, tm), col);
      }
    }
    const devant = function (ph, t) { return rc + az * Math.cos(ph) * Math.cos(t) + 0.006; };
    const eo = ax * 0.34, ye = yc + ay * 0.12;
    [-1, 1].forEach(function (c) {
      const sx = s + c * ax * 0.42, r = devant(c * 0.45, 0.12);
      lot.quad(P(sx - eo / 2, r, ye - eo * 0.45), P(sx + eo / 2, r, ye - eo * 0.45), P(sx + eo / 2, r, ye + eo * 0.5),
        P(sx - eo / 2, r, ye + eo * 0.5), N(0, 1, 0), sombre);
    });
    const rn = devant(0, -0.35), yn = yc - ay * 0.35;
    lot.tri(P(s - ax * 0.1, rn, yn - ay * 0.12), P(s + ax * 0.1, rn, yn - ay * 0.12), P(s, rn, yn + ay * 0.1),
      N(0, 1, 0), sombre);
  }

  // Outil de carrier : concasseur sur quatre roues à rayons, le long de l'axe (v.dir), dans le lot opaque : châssis,
  // caisse du broyeur et son volant, trémie ouverte au-dessus, moteur électrique (cylindre, poulie, courroie) sur
  // une plate-forme à côté ; rouille et métal oxydé (OUTIL). ⚠️ contrat : l'obstacle est son rectangle au sol
  // (galerieEmprise.js > _obstaclesAcces, genre « outil »), comme le véhicule.
  function _outilCarrier(v, lots) {
    const e = _e, O = OUTIL, Q = _repere(v), a = v.a, b = v.b, lot = lots.opaque;
    const H = Math.min(DIM_ACCES.outilH, e.hauteur - 0.1), R = O.roue;
    const alea = _aleaGraine(_hachage("outil," + v.cx.toFixed(2) + "," + v.cz.toFixed(2)));
    const rouille = function () { return _couleurFixe(O.rouilles[Math.floor(alea() * O.rouilles.length)]); };
    const sombre = _couleurFixe(O.rouilleSombre), metal = _couleurFixe(O.metal);
    const moteur = _couleurFixe(O.moteur), noir = _couleurFixe(O.courroie), creux = _couleurFixe(O.creux);
    const sr = a - O.roueRetrait, yC = R + 0.05, yC1 = yC + 0.12;
    // Roues et essieux.
    [-sr, sr].forEach(function (s) {
      _pave(lot, Q, s - 0.03, s + 0.03, -b + 0.04, b - 0.04, R - 0.03, R + 0.03, metal);
      [-1, 1].forEach(function (c) { _roueRayons(lot, v, s, R, c * (b - 0.04), c, sombre, metal); });
    });
    // Châssis : deux longerons, deux traverses.
    [-1, 1].forEach(function (c) {
      _pave(lot, Q, -a + 0.1, a - 0.1, Math.min(c * (b - 0.24), c * (b - 0.16)), Math.max(c * (b - 0.24),
        c * (b - 0.16)), yC, yC1, rouille());
      _pave(lot, Q, c * (a - 0.18) - 0.04, c * (a - 0.18) + 0.04, -b + 0.16, b - 0.16, yC, yC1, rouille());
    });
    // Caisse du broyeur, volant, trémie.
    const c0 = -a + 0.2, c1 = 0.12, cs = (c0 + c1) / 2, yb = yC1 + O.caisse, cb = O.caisseB;
    _pave(lot, Q, c0, c1, -cb, cb, yC1, yb, rouille());
    const yv = yC1 + O.caisse * 0.55;
    _cylindreT(lot, v, cs, yv, O.volant, cb + 0.02, cb + 0.06, O.cotes, sombre);
    _cylindreT(lot, v, cs, yv, 0.04, cb, cb + 0.02, 6, metal);
    const yt = Math.max(yb + 0.15, H), bs = (c1 - c0) / 2 - 0.02, bt = cb - 0.02;
    const hs = bs + O.evase, ht = bt + O.evase * 0.8, ev = yt - yb;
    // Quatre pans de la trémie : bas (bs × bt) au dessus de la caisse, haut évasé (hs × ht) ; dehors rouille,
    // dedans sombre (on la voit ouverte d'en haut, vue d'édition).
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
      const o = d[0] || d[1], bas = d[0] ? [o * bs, bt] : [bs, o * bt], hau = d[0] ? [o * hs, ht] : [hs, o * ht];
      const p = d[0] ? [[cs + bas[0], -bas[1], yb], [cs + bas[0], bas[1], yb], [cs + hau[0], hau[1], yt],
        [cs + hau[0], -hau[1], yt]] : [[cs - bas[0], bas[1], yb], [cs + bas[0], bas[1], yb],
        [cs + hau[0], hau[1], yt], [cs - hau[0], hau[1], yt]];
      const n = [d[0] * ev, -O.evase, d[1] * ev];
      _quadRepere(lot, v, p, n, rouille());
      _quadRepere(lot, v, p, [-n[0], -n[1], -n[2]], creux);
    });
    _quadRepere(lot, v, [[cs - bs, -bt, yb + 0.01], [cs + bs, -bt, yb + 0.01], [cs + bs, bt, yb + 0.01],
      [cs - bs, bt, yb + 0.01]], [0, 1, 0], noir);
    // Moteur : plate-forme, cylindre couché en travers, arbre, poulie dans le plan du volant, courroie.
    const m0 = c1 + 0.12, m1 = a - 0.1, ms = (m0 + m1) / 2, yp = yC1 + 0.07, ym = yp + O.moteurR;
    _pave(lot, Q, m0, m1, -cb, cb - 0.05, yC1, yp, metal);
    _cylindreT(lot, v, ms, ym, O.moteurR, -O.moteurL / 2, O.moteurL / 2, O.cotes, moteur);
    _cylindreT(lot, v, ms, ym, 0.025, O.moteurL / 2, cb + 0.02, 6, metal);
    _cylindreT(lot, v, ms, ym, O.poulie, cb + 0.02, cb + 0.06, O.cotes, sombre);
    const tc = cb + 0.04;
    [[O.volant, O.poulie], [-O.volant, -O.poulie]].forEach(function (r) {
      const A0 = [cs, tc - 0.015, yv + r[0]], B0 = [ms, tc - 0.015, ym + r[1]];
      const A1 = [cs, tc + 0.015, yv + r[0]], B1 = [ms, tc + 0.015, ym + r[1]];
      const ds = ms - cs, dy = ym + r[1] - yv - r[0], sg = r[0] > 0 ? 1 : -1;
      _quadRepere(lot, v, [A0, B0, B1, A1], [-dy * sg, ds * sg, 0], noir);
    });
    v.trace = { long: +(2 * a).toFixed(3), large: +(2 * b).toFixed(3), haut: +yt.toFixed(3), roues: 4 };
  }

  // Roue à rayons d'axe t, centre (s, R), plan à t, face extérieure vers c (±1) : jante (bande et ses deux flancs),
  // moyeu, OUTIL.rayons rayons plats (deux faces).
  function _roueRayons(lot, v, s, R, t, c, col, metal) {
    const O = OUTIL, n = O.cotes, rj = R - O.jante, l = O.roueL / 2, t0 = t - l, t1 = t + l;
    const P = function (r, a, tt) { return [s + r * Math.cos(a), tt, R + r * Math.sin(a)]; };
    for (let k = 0; k < n; k++) {
      const a0 = 2 * Math.PI * k / n, a1 = 2 * Math.PI * (k + 1) / n, am = (a0 + a1) / 2;
      const ca = Math.cos(am), sa = Math.sin(am);
      _quadRepere(lot, v, [P(R, a0, t0), P(R, a1, t0), P(R, a1, t1), P(R, a0, t1)], [ca, sa, 0], col);
      _quadRepere(lot, v, [P(rj, a0, t0), P(rj, a1, t0), P(rj, a1, t1), P(rj, a0, t1)], [-ca, -sa, 0], col);
      [[t0, -1], [t1, 1]].forEach(function (f) {
        _quadRepere(lot, v, [P(rj, a0, f[0]), P(R, a0, f[0]), P(R, a1, f[0]), P(rj, a1, f[0])], [0, 0, f[1]], col);
      });
    }
    _cylindreT(lot, v, s, R, O.moyeu, Math.min(t - l * 1.6 * c, t + l * 1.6 * c),
      Math.max(t - l * 1.6 * c, t + l * 1.6 * c), 6, metal);
    const w = 0.015, m = O.moyeu;
    for (let k = 0; k < O.rayons; k++) {
      const a = 2 * Math.PI * k / O.rayons + Math.PI / O.rayons, ca = Math.cos(a), sa = Math.sin(a);
      const p = [[s + ca * m - sa * w, t, R + sa * m + ca * w], [s + ca * rj - sa * w, t, R + sa * rj + ca * w],
        [s + ca * rj + sa * w, t, R + sa * rj - ca * w], [s + ca * m + sa * w, t, R + sa * m - ca * w]];
      _quadRepere(lot, v, p, [0, 0, 1], metal);
      _quadRepere(lot, v, p, [0, 0, -1], metal);
    }
  }

  // Fontis : cloche crevée dans le ciel au-dessus du volume, plafond troué (bouche du gabarit, comme un puits) sur
  // v.a (FONTIS.r) de rayon, voûte qui monte de FONTIS.haut en se resserrant (FONTIS.profil), dans le lot lumineux
  // (non éclairé) : un trou noir au bord net, que la lampe n'éclaire pas ; le cône d'éboulis (_cone) est posé à
  // part, à v.cone (la règle de pc / psf).
  function _fontis(v, lots) {
    const e = _e, F = FONTIS, h = e.hauteur, n = F.cotes, r0 = v.a, lot = lots.lumineux;
    const anneau = function (r, y) {
      const out = [];
      for (let k = 0; k < n; k++) {
        const a = 2 * Math.PI * k / n;
        out.push([v.cx + r * Math.cos(a), y, v.cz + r * Math.sin(a)]);
      }
      return out;
    };
    _dessus(lots.plafond, _sensPositif(anneau(r0, h).map(function (q) { return [q[0], q[2]]; })), h, BLANC);
    const pr = F.profil;
    for (let i = 0; i + 1 < pr.length; i++) {
      const A = anneau(r0 * pr[i][1], h + pr[i][0]), B = anneau(r0 * pr[i + 1][1], h + pr[i + 1][0]);
      const dy = pr[i + 1][0] - pr[i][0], dr = r0 * (pr[i + 1][1] - pr[i][1]), l = Math.hypot(dy, dr) || 1;
      const col = _couleurFixe(F.roche[Math.min(i, F.roche.length - 1)]);
      for (let k = 0; k < n; k++) {
        const k1 = (k + 1) % n, am = 2 * Math.PI * (k + 0.5) / n;
        lot.quad(A[k], A[k1], B[k1], B[k], [-Math.cos(am) * dy / l, dr / l, -Math.sin(am) * dy / l], col);
      }
    }
    const der = pr[pr.length - 1], top = anneau(r0 * der[1], h + der[0]), apex = [v.cx, h + F.haut, v.cz];
    const fond = _couleurFixe(F.roche[F.roche.length - 1]);
    for (let k = 0; k < n; k++) lot.tri(top[k], top[(k + 1) % n], apex, [0, -1, 0], fond);
    v.trace = Object.assign(v.trace || {}, { clocheR: +r0.toFixed(3), clocheH: F.haut });
  }

  // Battant : pavé b = [s0, s1, t0, t1] (repère du volume) de y0 à y1 ; ses deux grandes faces portent le motif
  // entier (u en travers, v vers le haut), les chants et les tranches un coin du motif.
  function _battant(lot, Q, b, y0, y1, col, tx) {
    const ring = _sensPositif([Q(b[0], b[2]), Q(b[1], b[2]), Q(b[1], b[3]), Q(b[0], b[3])]);
    const grand = Math.max(b[1] - b[0], b[3] - b[2]) * 0.5, zero = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let k = 0; k < 4; k++) {
      const p = ring[k], q = ring[(k + 1) % 4], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      lot.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], [dz / l, 0, -dx / l], col,
        tx ? (l > grand ? [0, 0, 1, 0, 1, 1, 0, 1] : zero) : undefined);
    }
    [[y1, 1], [y0, -1]].forEach(function (f) {
      lot.quad([ring[0][0], f[0], ring[0][1]], [ring[1][0], f[0], ring[1][1]], [ring[2][0], f[0], ring[2][1]],
        [ring[3][0], f[0], ring[3][1]], [0, f[1], 0], col, tx ? zero : undefined);
    });
  }

  // Bois des battants (🧱), dessiné une fois par page : planches verticales (fil, nuance par planche, rainures),
  // pentures de fer horizontales cloutées, en relief. → { couleur, normale } (canvas BOIS.px, puissance de 2 :
  // mipmaps). 🩸 Hauteur en v vers le haut (comme _appareil) : ligne y écrite à n − 1 − y.
  function _bois(alea) {
    const B = BOIS, n = B.px, haut = new Float32Array(n * n), img = new Uint8ClampedArray(n * n * 4);
    const fil = _champBoucle(alea, 24, 3, n), fin = _champBoucle(alea, 64, 8, n), nuance = _champBoucle(alea, 4, 4, n);
    const bois = new THREE.Color(B.couleur), fer = new THREE.Color(B.fer), larg = n / B.planches, teintes = [];
    for (let i = 0; i < B.planches; i++) teintes.push(0.82 + alea() * 0.3);
    const demi = B.bande * n / 2;
    const surBande = function (y) {
      return B.pentures.some(function (c) { return Math.abs(y - c * n) < demi; });
    };
    for (let y = 0; y < n; y++) {
      const bande = surBande(y);
      for (let x = 0; x < n; x++) {
        const p = y * n + x, o4 = ((n - 1 - y) * n + x) * 4, k = Math.min(B.planches - 1, Math.floor(x / larg));
        const dx = x - k * larg, joint = Math.min(dx, larg - dx), rainure = joint < 2 ? 1 - joint / 2 : 0;
        let c, f;
        if (bande) {
          haut[p] = 0.9 + 0.05 * fin[p];
          c = fer; f = 0.8 + 0.3 * nuance[p];
        } else {
          haut[p] = 0.45 + 0.12 * fil[p] + 0.05 * fin[p] - 0.4 * rainure;
          c = bois; f = teintes[k] * (0.72 + 0.4 * fil[p]) * (0.92 + 0.16 * fin[p]) * (1 - 0.6 * rainure);
        }
        img[o4] = c.r * 255 * f; img[o4 + 1] = c.g * 255 * f; img[o4 + 2] = c.b * 255 * f; img[o4 + 3] = 255;
      }
    }
    // Clous des pentures : têtes rondes en relief, un peu plus claires.
    B.pentures.forEach(function (cy) {
      for (let cx = B.clou / 2; cx < n; cx += B.clou) {
        for (let y = Math.floor(cy * n - 3); y <= cy * n + 3; y++) {
          for (let x = Math.floor(cx - 3); x <= cx + 3; x++) {
            const d = Math.hypot(x - cx, y - cy * n);
            if (d > 3 || y < 0 || y >= n || x < 0 || x >= n) continue;
            const p = y * n + x, o4 = ((n - 1 - y) * n + x) * 4, s = 1 - d / 3;
            haut[p] += 0.2 * s;
            for (let q = 0; q < 3; q++) img[o4 + q] = Math.min(255, img[o4 + q] * (1 + 0.35 * s));
          }
        }
      }
    });
    return { couleur: _canvasDe(img, n), normale: _carteNormale(haut, n, B.relief) };
  }

  // Matériau des battants (🧱), fait au premier cavage construit (aucun coût sans cavage ni 🧱 coupé) ; libéré avec
  // la vue (_demonter).
  function _matPorte() {
    const e = _e;
    if (e.mats.porte) return e.mats.porte;
    const t0 = performance.now(), t = _texturesPeintes("porte", _bois, BOIS.graine);
    e.mats.porte = new THREE.MeshLambertMaterial({ map: t.couleur, normalMap: t.normale });
    e.msPorte = performance.now() - t0;
    return e.mats.porte;
  }

  function _ajouterAcces(lots, ajouter) {
    if (lots.bois && lots.bois.p.length) ajouter(lots.bois, _matPorte(), 0, "porte");
    if (lots.roche && lots.roche.p.length) { _matsTextures(); ajouter(lots.roche, _e.mats.roche, 0, "chatiere"); }
    if (lots.tole && lots.tole.p.length) ajouter(lots.tole, _matTole(), 0, "vehicule");
    if (lots.remblais && lots.remblais.p.length) ajouter(lots.remblais, _matZone("remblais"), 0, "remblais");
    if (lots.eau) ajouter(lots.eau, _e.mats.eauGalerie, 2, "eau");
  }

  // Ce que le checkup lit d'un accès construit (KtaVue3D.etat().volumes) : genre, triangles par lot, matériaux.
  function _statsAcces(v, lots, g) {
    const n = function (l) { return l ? l.p.length / 9 : 0; };
    const maille = function (f) { return g.children.filter(function (o) { return o.userData.famille === f; })[0]; };
    const porte = maille("porte"), remblais = maille("remblais");
    return Object.assign({ acces: true, ferme: !!v.ferme, bouchee: !!v.bouche, comble: !!v.comble,
      bassin: !!v.bassin, porte: !!v.porte, ouvert: !!v.ouvert, chatiere: !!v.chatiere, surParoi: !!v.surParoi,
      cote: v.cote || 0, appui: v.appui || null,
      dirParoi: v.surParoi ? +((v.dir || 0) * 180 / Math.PI).toFixed(2) : null, vehicule: !!v.vehicule,
      ossuaire: !!v.ossuaire, outil: !!v.outil, fontis: !!v.fontis,
      roche: n(lots.roche), bois: n(lots.bois), tole: n(lots.tole),
      remblais: n(lots.remblais),
      eau: n(lots.eau), porteTexturee: !!(porte && porte.material.map), remblaisTexture: !!(remblais &&
      remblais.material.map), familles: g.children.map(function (o) { return o.userData.famille; }) }, v.trace || {});
  }

  // Cône et bassin que l'itinéraire enjambe (comme un remblais, _volumesIti), à leur hauteur propre (h).
  function _volumesItiAcces(vols) {
    const out = [];
    (vols || []).forEach(function (v) {
      const cone = v.comble || v.fontis;
      if (!v.acces || (!cone && !v.bassin) || (cone && !_coneMontre(v))) return;
      const D = DIM_ACCES, ring = cone ? _cercle(v.cone, v.cone.R) : _cercle(v, D.bassin / 2 + D.margelle);
      const h = cone ? D.coneH * Math.min(1, v.cone.R / D.cone) : D.margelleH;
      const o = { ring: ring, h: h, x0: Infinity, z0: Infinity, x1: -Infinity,
        z1: -Infinity };
      ring.forEach(function (q) {
        o.x0 = Math.min(o.x0, q[0]); o.x1 = Math.max(o.x1, q[0]);
        o.z0 = Math.min(o.z0, q[1]); o.z1 = Math.max(o.z1, q[1]);
      });
      out.push(o);
    });
    return out;
  }

  // ── Geste d'un passage : fondu noir, descente / montée, bandeau du niveau ────────────────────────────────
  // ⚠️ contrat (décision produit) : un changement de niveau se fait derrière un fondu noir (GESTE.fondu ms, voile
  // aux jetons sombres, _majFondu) ; la scène du niveau d'arrivée est construite pendant le noir (`bascule`).
  // Passage 🪜 ou fiche : la caméra s'enfonce (ou monte) dans le volume pendant la première moitié de GESTE.ms, puis
  // arrive du plafond (ou du sol) du niveau d'arrivée ; mouvement vertical lent, sans rotation, tenu par `dt` dans la
  // boucle d'image (rendu continu pendant le geste seulement). Niveau du tracker changé en suivi : le fondu seul.
  // Puis le bandeau « Niveau n » GESTE.bandeau ms. L'appareil demande moins de mouvement : fondu seul.
  function _mouvementReduit() {
    try {
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (err) { return false; }
  }

  function _lisse(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }

  // sens : 1 monte, −1 descend, 0 fondu seul ; bascule() : appelée au noir.
  function _lancerGeste(sens, bascule) {
    const e = _e, s = _mouvementReduit() ? 0 : sens;
    const bas = e.oeil + GESTE.auDela, haut = e.hauteur - e.oeil + GESTE.auDela;
    e.geste = { t: 0, sens: s, d1: s > 0 ? haut : bas, d2: s > 0 ? bas : haut, bascule: bascule, fait: false };
    e.sale = true;
  }

  function _majGeste(dt) {
    const e = _e, g = e.geste, F = GESTE.fondu, T = g.sens ? GESTE.ms : 2 * F, M = T / 2;
    g.t += dt * 1000;
    // 🩸 Bascule à l'image où le temps passe M, et le temps repart de M : sur une image lente (dt jusqu'à 0,1 s), il
    // dépassait M et la scène d'arrivée apparaissait sous un voile déjà levé de moitié (WebKit sous charge). L'image
    // de la bascule est noire ; le voile se lève ensuite.
    if (!g.fait && g.t >= M) {
      g.t = M;
      g.fait = true;
      try { g.bascule(); } catch (err) { console.warn("[Vue3D] bascule de niveau :", err && err.message); }
      if (!_e) return;
    }
    const t = Math.min(g.t, T);
    let op;
    if (t < M) {
      e.dy = g.sens * g.d1 * _lisse(t / M);
      op = (t - (M - F)) / F;
    } else {
      e.dy = -g.sens * g.d2 * (1 - _lisse((t - M) / M));
      op = 1 - (t - M) / F;
    }
    _majFondu(Math.max(0, Math.min(1, op)));
    e.sale = true;
    if (g.t >= T) { e.geste = null; e.dy = 0; _majFondu(0); }
  }

  // Voile noir (fond des jetons sombres, quel que soit le thème) au-dessus de la scène, sous les boutons.
  function _majFondu(op) {
    const e = _e;
    e.fonduOp = op;
    if (!e.fondu) {
      if (op <= 0) return;
      const f = document.createElement("div");
      f.className = "kta-v3d-fondu";
      f.setAttribute("aria-hidden", "true");
      f.style.setProperty("--kta-v3d-fondu-fond", _jetonsSombres().fond);
      e.ov.insertBefore(f, e.cv.nextSibling);
      e.fondu = f;
    }
    e.fondu.hidden = op <= 0;
    e.fondu.style.opacity = String(op);
  }

  function _annoncerNiveau() {
    const e = _e;
    if (!e || e.niveau === null || !e.ov) return;
    if (!e.bandeauNiveau) {
      const b = document.createElement("div");
      b.className = "kta-v3d-bandeau-niveau";
      b.setAttribute("role", "status");
      b.setAttribute("aria-live", "polite");
      e.ov.appendChild(b);
      e.bandeauNiveau = b;
    }
    e.bandeauNiveau.textContent = _t("vue3d.niveauBandeau", { n: _fmtNiveau(e.niveau) });
    e.bandeauNiveau.hidden = false;
    e.bandeauNiveauFin = performance.now() + GESTE.bandeau;
  }

  function _majBandeauNiveau(ts) {
    const e = _e, b = e.bandeauNiveau;
    if (b && !b.hidden && ts >= e.bandeauNiveauFin) b.hidden = true;
  }

  // ── Rendu mixte / structures / galerie (interrupteur à trois états, retenu par plan) ─────────────────────
  // ⚠️ contrat (décision produit) : MIXTE par défaut, sans regarder ce que le niveau contient (un niveau sans
  // structure y est tout en tubes, un niveau sans tracé tout en structures). Lu par config.js > getRenduVue3D :
  // choix retenu du plan, puis rendu par défaut du plan-config (Générateur), puis mixte. Sans KtaGalerie :
  // structures seules.
  const RENDUS = ["mixte", "structures", "galerie"];
  // Icônes de la barre de la carte (ktaIcones.js) : m-pilier = les structures, m-galerie = les tracés ; le mixte
  // montre les deux.
  const RENDU_UI = {
    mixte: { icones: ["m-pilier", "m-galerie"], nom: "vue3d.modeMixte", passer: "vue3d.passerMixte" },
    structures: { icones: ["m-pilier"], nom: "vue3d.modeStructures", passer: "vue3d.passerStructures" },
    galerie: { icones: ["m-galerie"], nom: "vue3d.modeGalerie", passer: "vue3d.passerGalerie" }
  };

  function _renduVoulu() {
    if (!window.KtaGalerie) return "structures";
    const r = typeof window.getRenduVue3D === "function" ? window.getRenduVue3D() : null;
    return RENDUS.indexOf(r) >= 0 ? r : "mixte";
  }

  function _renduSuivant(r) { return RENDUS[(RENDUS.indexOf(r) + 1) % RENDUS.length]; }

  // Sol et plafond d'un seul tenant en mixte et en structures ; en galerie, ceux des pièces (_construireTuileGalerie).
  function _appliquerRendu() {
    const e = _e, gal = !!e.galerie, b = e.boutonRendu;
    const cache = e.plansCaches || {};
    e.sol.visible = !gal && !cache.sol;
    _majSolActif();
    e.plafond.visible = !gal && e.vue !== "plongee" && !cache.plafond;
    if (b) {
      const ici = RENDU_UI[e.rendu] || RENDU_UI.structures, apres = RENDU_UI[_renduSuivant(e.rendu)];
      _poserIcone(b, ici.icones, _t(ici.nom));
      b.title = _t(apres.passer);
      b.setAttribute("aria-label", _t("vue3d.renduActuel", { mode: _t(ici.nom) }) + " · " + b.title);
      b.dataset.rendu = e.rendu;
    }
    _majRepere();
    e.sale = true;
  }

  // Rendu suivant (mixte → structures → galerie → mixte), ou `vers` s'il est donné ; retenu pour ce plan, scène
  // refaite. Rend le nouveau rendu.
  function basculerRendu(vers) {
    const e = _e;
    if (!e || !window.KtaGalerie) return null;
    const cible = RENDUS.indexOf(vers) >= 0 ? vers : _renduSuivant(e.rendu);
    if (typeof window.setPlanRenduVue3D === "function") window.setPlanRenduVue3D(null, cible);
    _reindexer();
    return e.rendu;
  }

  // Tuiles proches du centre de la scène (_centreScene) construites (toutes à l'ouverture, puis quelques-unes par
  // image), lointaines jetées. e.tuilesReste : une tuile à portée attend encore (la boucle revient à l'image suivante).
  function _gererTuiles(tout) {
    const e = _e, c = _centreScene(), px = c.x, pz = c.z;
    _boucle().tuiles++;
    const rVue = _rayonScene();
    const rGarde = rVue + 2 * TUILE;
    let construites = 0, reste = false;
    const t0 = performance.now();
    e.tuiles.forEach(function (t) {
      const d = _distTuile(t, px, pz);
      if (d <= rVue) {
        if (!t.obj && (tout || construites < TUILES_PAR_IMAGE)) { _construireTuile(t); _voilerTuile(t); construites++; }
        if (!t.obj) reste = true;
        if (t.obj && !t.obj.visible) { t.obj.visible = true; e.sale = true; }
      } else if (d > rGarde) {
        if (t.obj) { _libererTuile(t); e.sale = true; }
      } else if (t.obj && t.obj.visible) {
        t.obj.visible = false; e.sale = true;
      }
    });
    if (construites) e.msTuiles += performance.now() - t0;
    e.construitesImage = construites;
    e.tuilesReste = reste;
  }

  // Distance (m) de (px, pz) au carré d'une tuile (0 dedans).
  function _distTuile(t, px, pz) {
    return Math.hypot(Math.max(t.x0 - px, 0, px - t.x1), Math.max(t.z0 - pz, 0, pz - t.z1));
  }

  // Tuiles à portée pas encore montrées, et tuiles montrées hors de portée (checkup : 0 et 0 une fois posé).
  function _ecartTuiles() {
    const e = _e, c = _centreScene(), px = c.x, pz = c.z, r = _rayonScene();
    let manquantes = 0, hors = 0, montrees = 0;
    e.tuiles.forEach(function (t) {
      const d = _distTuile(t, px, pz), vue = !!t.obj && t.obj.visible;
      if (vue) montrees++;
      if (d <= r && !vue) manquantes++;
      if (vue && d > r) hors++;
    });
    return { manquantes: manquantes, hors: hors, montrees: montrees };
  }

  // Part (0..1) de l'abaissement dans une chatière à la place (x, z) m : 1 dans la roche (de −a à a le long de son
  // axe, sur la largeur de la galerie), décroissante (_lisse) sur CHATIERE.approche m de part et d'autre, 0 ailleurs.
  // ⚠️ contrat (décision produit) : la chatière n'arrête jamais le pas ; on la traverse en rampant, en suivi comme en
  // libre (la place est celle du tracker en suivi), à hauteur d'yeux seulement (la vue d'édition ne s'abaisse pas).
  function _baisseChatiere(x, z) {
    const vols = _e.volPassages || [];
    let k = 0;
    for (let i = 0; i < vols.length; i++) {
      const v = vols[i];
      if (!v.chatiere) continue;
      const ux = Math.cos(v.dir || 0), uz = Math.sin(v.dir || 0), dx = x - v.cx, dz = z - v.cz;
      if (Math.abs(-uz * dx + ux * dz) > v.b + CHATIERE.deborde) continue;
      const d = Math.abs(ux * dx + uz * dz) - v.a;
      k = Math.max(k, d <= 0 ? 1 : 1 - _lisse(d / CHATIERE.approche));
    }
    return k;
  }

  function _placerCamera() {
    const e = _e, x = e.pos.x / e.sc, z = e.pos.y / e.sc, cap = e.cap * Math.PI / 180, c = _centreScene();
    // Chatière (_baisseChatiere) : l'œil descend vers CHATIERE.oeil, jamais plus haut qu'il n'est.
    e.ramper = e.vue === "plongee" ? 0 : _baisseChatiere(x, z);
    let baisse = e.ramper * Math.max(0, e.oeil - CHATIERE.oeil);
    // Masse au sol (_oeilMasse) : sous 1,8 m de vide l'œil s'abaisse, sous 1 m on rampe ; la plus basse des deux
    // règles.
    const vide = e.vue === "plongee" ? Infinity : _videMasse(x, z);
    e.vide = vide;
    if (vide !== Infinity) {
      const om = _oeilMasse(vide);
      baisse = Math.max(baisse, e.oeil - om.oeil);
      e.ramper = Math.max(e.ramper, om.ramper);
    }
    // Geste d'un passage (_majGeste) : la caméra descend ou monte dans le volume ; galerie inclinée : sur sa pente.
    const sol = _solAffiche(_solPlace());
    // 🩸 Chute ou montée en cours (_pas) : l'abaissement de l'œil (vide de la place d'ARRIVÉE) suit la même fraction
    // que le sol affiché, depuis celui du départ (ch.b0) ; appliqué d'un coup, l'œil plongeait (ou se redressait)
    // avant que la caméra ne monte (ou ne tombe) : la hauteur de la caméra est monotone sur toute l'animation.
    const ch = e.chute;
    if (ch && Math.abs(ch.vers - ch.de) > 1e-6) {
      const fr = Math.max(0, Math.min(1, (sol - ch.de) / (ch.vers - ch.de)));
      baisse = ch.b0 + (baisse - ch.b0) * fr;
    }
    e.baisse = baisse;
    const dy = (e.dy || 0) - baisse + sol;
    e.tete.position.set(x, e.oeil + dy, z);
    e.tete.rotation.set(e.tangage, -cap, 0);
    e.sol.position.set(c.x, 0, c.z);
    _calerCarre();   // le carré suit le centre de la scène, le motif reste fixe sous les pieds
    e.plafond.position.set(c.x, e.hauteur, c.z);
    _placerVoisins(c);
    e.avatar.position.set(x, 0.45 + sol, z);
    e.avatar.rotation.set(0, -cap, 0);
    _majLampesMembres();
    if (e.vue === "plongee") {
      const fx = Math.sin(cap), fz = -Math.cos(cap), i = e.inclinaison * Math.PI / 180;
      const v = _viseeCamera(), vx = v.x, vz = v.z, h = e.recul * Math.cos(i), y0 = e.vise ? 0 : sol;
      e.camera.position.set(vx - fx * h, y0 + e.recul * Math.sin(i), vz - fz * h);
      e.camera.lookAt(vx, y0, vz);
    } else {
      e.camera.position.set(x, e.oeil + dy, z);
      e.camera.rotation.set(e.tangage, -cap, 0);
    }
    _majPanneaux();
    _majBoussole();
  }

  // ── Caméra libre de la vue plongeante ─────────────────────────────────────────────────────────────
  // ⚠️ contrat (décision produit : comme une carte) : un doigt glissé (la souris au PC) déplace le point visé `e.vise`
  // ({ x, z } m), jamais la place : avatar, position de la 3D et tracker restent (la 3D ne recale jamais le tracker sans
  // demande). e.vise null = la caméra suit la place (2 m devant soi). Tuiles, volumes, panneaux, sol et plan au sol
  // suivent le point visé (_centreScene) : la scène existe là où l'on regarde. Marcher (joystick, pavé, clavier :
  // _rattacher), ⌖ (surPlace) et le retour à hauteur d'yeux (_appliquerVue) ramènent la caméra sur la place.
  function _viseeCamera() {
    const e = _e;
    if (e.vise) return e.vise;
    const cap = e.cap * Math.PI / 180;
    return { x: e.pos.x / e.sc + Math.sin(cap) * 2, z: e.pos.y / e.sc - Math.cos(cap) * 2 };
  }

  // Centre de la scène (m) : le point visé en plongée détachée, sinon la place.
  function _centreScene() {
    const e = _e;
    return e.vue === "plongee" && e.vise ? e.vise : { x: e.pos.x / e.sc, z: e.pos.y / e.sc };
  }

  // Point visé déplacé de (dx, dz) m, gardé sur l'image du plan. Rend le point visé, null hors plongée.
  function panner(dx, dz) {
    const e = _e;
    if (!e || e.vue !== "plongee" || !Number.isFinite(dx) || !Number.isFinite(dz)) return null;
    const v = _viseeCamera(), pc = window.PLAN_CONFIG && window.PLAN_CONFIG.plan;
    let x = v.x + dx, z = v.z + dz;
    if (pc && pc.imageWidth && pc.imageHeight) {
      x = Math.max(0, Math.min(pc.imageWidth / e.sc, x));
      z = Math.max(0, Math.min(pc.imageHeight / e.sc, z));
    }
    e.vise = { x: x, z: z };
    _majBoutonPlace();
    e.sale = true;
    return { x: x, z: z };
  }

  // Doigt glissé de (x0, y0) à (x1, y1) px écran : le sol pris sous le doigt le suit (rayons contre le plan y = 0).
  // 🩸 La caméra ne fait que se translater : l'écart entre les deux points du sol vaut aussi avec la caméra de l'image
  // précédente (plusieurs mouvements entre deux images). Un rayon près de l'horizon partirait au loin : un pas est borné
  // au recul.
  function _panner(x0, y0, x1, y1) {
    const e = _e, plan = e.planSol0 || (e.planSol0 = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
    const sol = function (cx, cy) {
      if (!_rayonEcran(cx, cy)) return null;
      return e.rayon.ray.intersectPlane(plan, new THREE.Vector3());
    };
    const a = sol(x0, y0), b = sol(x1, y1);
    if (!a || !b) return;
    let dx = a.x - b.x, dz = a.z - b.z;
    const l = Math.hypot(dx, dz);
    if (l > e.recul) { dx *= e.recul / l; dz *= e.recul / l; }
    panner(dx, dz);
  }

  // Caméra ramenée sur la place (⌖, marcher, hauteur d'yeux). Rend true si elle était détachée.
  function surPlace() {
    const e = _e;
    if (!e || !e.vise) return false;
    e.vise = null;
    _majBoutonPlace();
    e.sale = true;
    return true;
  }
  function _rattacher() { if (_e.vise) surPlace(); }

  // ⌖ montré en plongée seulement, caméra détachée de la place.
  function _majBoutonPlace() {
    const e = _e;
    if (e.boutonPlace) e.boutonPlace.hidden = !(e.vue === "plongee" && e.vise);
  }

  // Rose des vents : même convention que la boussole 2D (compass.js, rotate(-cap)), sur le cap RÉEL de la vue :
  // cap plan − calibration Nord du plan (tracking.js > _getPlanRelHeading fait l'inverse). Sans calibration, la
  // rose montre le haut du plan ; seul son libellé accessible le dit (aucun texte à l'écran, décision produit).
  function _majBoussole() {
    const e = _e;
    if (!e.rose) return;
    const reel = ((e.cap - e.nord) % 360 + 360) % 360;
    if (Math.abs(reel - e.roseAngle) < 0.5) return;
    e.roseAngle = reel;
    e.rose.style.transform = "rotate(" + (-reel).toFixed(1) + "deg)";
  }

  function _lireNord() {
    const e = _e;
    e.nordCalibre = typeof window.getPlanNorthCalibre === "function" && window.getPlanNorthCalibre() === true;
    const lire = typeof window.getPlanNorthOffset === "function" ? window.getPlanNorthOffset : null;
    e.nord = e.nordCalibre && lire ? Number(lire()) || 0 : 0;
    _orienterSoleil();
    if (e.mc) e.mc.sale = true;
    e.roseAngle = Number.NaN;
    if (e.boussole) {
      const non = e.nordCalibre ? "" : " · " + _t("vue3d.nordNonCalibre");
      e.boussole.setAttribute("aria-label", _t("vue3d.boussole") + non);
    }
    e.sale = true;
  }

  // Soleil du Plein jour vers SOLEIL.azimut° du nord réel (e.nord = cap plan du nord ; angle plan 0 = haut de
  // l'image = −z, 90 = +x), SOLEIL.hauteur° au-dessus de l'horizon. Nord pas encore lu : le haut du plan.
  function _orienterSoleil() {
    const e = _e;
    if (!e || !e.soleil) return;
    const a = ((Number(e.nord) || 0) + SOLEIL.azimut) * Math.PI / 180, h = SOLEIL.hauteur * Math.PI / 180;
    e.soleil.position.set(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h)).multiplyScalar(10);
    e.sale = true;
  }

  // Inclinaison de la vue plongeante, bornée, retenue tant que la vue est ouverte.
  function incliner(deg) {
    if (!_e) return;
    _e.inclinaison = Math.max(INCLINAISON.min, Math.min(INCLINAISON.max, _e.inclinaison + deg));
    _e.sale = true;
    if (deg) _retenirEdition(false);
  }

  // Zoom de la vue plongeante : recul multiplié par `facteur` (< 1 = plus près), borné à RECUL, retenu tant que la vue
  // est ouverte. Refusé quand une greffe interdit la plongée (ctx.regler({ plongee: false })). Rend le recul.
  function zoomer(facteur) {
    const e = _e;
    if (!e) return null;
    const f = Number(facteur);
    if (!(f > 0) || !Number.isFinite(f) || !_permisGreffe("plongee")) return e.recul;
    const v = Math.max(RECUL.min, Math.min(_reculMax(), e.recul * f));
    if (v !== e.recul) { e.recul = v; _appliquerPortee(); _retenirEdition(false); }
    _majZoom();
    return e.recul;
  }

  // ⚠️ contrat : + − ▲ ▼ de la vue d'édition suivent la case « Boutons de zoom » de l'accueil (config.js >
  // ktaBoutonsZoom, APP_CONFIG.zoomBoutons, défaut OFF), relue à chaque application et à kta:zoomBoutonsChange
  // (case changée vue ouverte). Molette, clavier et doigts zooment et inclinent sans eux ; ⌖ n'en dépend pas.
  function _majBoutonsIncl() {
    const e = _e;
    if (!e || !e.boutonsIncl) return;
    e.boutonsIncl.hidden = e.vue !== "plongee" || !(window.APP_CONFIG && window.APP_CONFIG.zoomBoutons === true);
  }

  function _majZoom() {
    const e = _e;
    if (e.zoomPlus) e.zoomPlus.disabled = e.recul <= RECUL.min + 1e-6;
    if (e.zoomMoins) e.zoomMoins.disabled = e.recul >= _reculMax() - 1e-6;
  }

  // ── 🛡️ Limiter la portée (anti-crash mémoire) ─────────────────────────────────────────────────────────────
  // Limitée : la case cochée (préférence de l'appareil, recochée à chaque ouverture au doigt : _limiterVoulu), ou une
  // greffe qui fige les réglages (_fige : la partie garde la portée par défaut, case grisée, préférence jamais réécrite).
  function _limitee() {
    const e = _e;
    return !e || e.limiter !== false || _fige();
  }

  // Diagonale (m) de l'emprise du plan : image du plan et objets indexés (un objet peut déborder de l'image). Portée
  // « Tout le plan » et recul le plus grand : vu de n'importe où sur le plan, tout le plan est dans ce rayon.
  function _diagPlan() {
    const e = _e, pc = window.PLAN_CONFIG && window.PLAN_CONFIG.plan;
    let x0 = 0, z0 = 0, x1 = pc && pc.imageWidth ? pc.imageWidth / e.sc : 0;
    let z1 = pc && pc.imageHeight ? pc.imageHeight / e.sc : 0;
    e.tuiles.forEach(function (t) {
      if (!(t.x1 >= t.x0)) return;
      x0 = Math.min(x0, t.x0); z0 = Math.min(z0, t.z0); x1 = Math.max(x1, t.x1); z1 = Math.max(z1, t.z1);
    });
    return Math.ceil(Math.hypot(x1 - x0, z1 - z0));
  }

  function _reculMax() {
    const e = _e;
    return _limitee() ? RECUL.max : Math.max(RECUL.max, e.diag || 0);
  }

  // Portée en vigueur : celle de la partie (_fige), sinon le cran « Tout le plan » (case décochée), sinon la portée
  // voulue. 🩸 Jamais rebornée ici : `ouvrir({ distanceVue })` (mesures, checkup) peut sortir de PORTEE.
  function _distanceEnVigueur() {
    const e = _e;
    if (_fige()) return PORTEE.defaut;
    if (!_limitee() && e.porteeTout) return Math.max(PORTEE.max, e.diag || 0);
    return e.porteeVoulue;
  }

  // Case cochée ou non (retenue sur l'appareil) : portée, recul, rayon construit et brouillard suivent. Décocher pose
  // d'abord la question (ktaConfirm, comme 🛡️ « Limiter le dézoom sur mobile » de la carte) ; `o.confirme` la
  // saute (mesures). Rend (Promise) l'état en vigueur (true = limitée), false si une greffe fige les réglages
  // (refusée, rien d'écrit), null vue fermée.
  function limiterPortee(oui, o) {
    const e = _e;
    if (!e) return Promise.resolve(null);
    if (_fige()) return Promise.resolve(false);
    const v = oui !== false;
    if (v === (e.limiter !== false)) return Promise.resolve(v);
    const question = v || (o && o.confirme) || typeof window.ktaConfirm !== "function" ? Promise.resolve(true)
      : window.ktaConfirm(window.ktaEsc(_t("vue3d.limiterTexte")), {
        titre: window.ktaEsc(_t("vue3d.limiterTitre")),
        okLabel: window.ktaEsc(_t("vue3d.limiterOui")),
        cancelLabel: window.ktaEsc(_t("vue3d.limiterNon"))
      }).then(function (r) { _rendreFocus(e.boutonLimiter); return r; });
    return question.then(function (accord) {
      if (_e !== e) return null;
      if (accord && !_fige()) {
        e.limiter = typeof window.setVue3DLimiterPortee === "function" ? window.setVue3DLimiterPortee(v) : v;
        // ⚠️ contrat (décision produit) : décocher, c'est vouloir tout voir : la portée passe aussitôt au cran
        // « Tout le plan » (sinon le curseur restait sur sa portée en mètres jusqu'au premier toucher).
        if (!v) e.porteeTout = typeof window.setVue3DPorteeTout === "function" ? window.setVue3DPorteeTout(true) : true;
        _appliquerGreffeReglages();
      }
      return _limitee();
    });
  }

  function _majLimiter() {
    const e = _e, b = e && e.boutonLimiter;
    if (!b) return;
    const suffixe = _fige() ? " · " + _t("vue3d.reglageGreffe") : "";
    b.setAttribute("aria-pressed", _limitee() ? "true" : "false");
    b.disabled = _fige();
    b.title = _t("vue3d.limiterAide") + suffixe;
    b.setAttribute("aria-label", _t("vue3d.limiter") + suffixe);
  }

  // Rayon de scène (m autour de soi) : tuiles, volumes, panneaux. À hauteur d'yeux, la portée ; en plongée, il suit
  // aussi le recul (vu de plus haut, on voit plus loin), jusqu'à RAYON_RECUL_MAX (sans plafond, portée non limitée).
  function _rayonScene() {
    const e = _e, plafond = _limitee() ? RAYON_RECUL_MAX : Infinity;
    return e.vue === "plongee" ? Math.max(e.distance * 1.4, Math.min(plafond, e.recul * SOL_PAR_RECUL))
      : e.distance;
  }

  // Rayon vu (m) : sol, plafond, plan au sol et brouillard. Il suit le recul sans plafond (pas de bord noir en
  // dézoomant) ; entre _rayonScene et lui, le sol nu (et le plan au sol s'il est allumé) sans structures.
  function _rayonVue() {
    const e = _e;
    return e.vue === "plongee" ? Math.max(e.distance * 1.4, e.recul * SOL_PAR_RECUL) : e.distance;
  }

  // Brouillard, profondeur de la caméra, carré de sol, ambiance et lampe selon la vue, la portée, le recul et le
  // réglage de la lampe. En plongée, le brouillard se compte depuis la caméra : il part du recul.
  // ⚠️ contrat (décision produit) : la case ☀️ vaut dans les deux vues. Cochée : soleil rasant (SOLEIL), ambiance
  // baissée, brouillard et fond clairs (jeton neutre de la charte) ; la lampe garde son réglage et s'ajoute autour de
  // soi. Décochée : nuit à hauteur d'yeux, éclairage plat en vue d'édition (AMBIANCE_PLONGEE, lisible pour dessiner),
  // brouillard et fond noirs. En vue d'édition, le brouillard clair part du point visé (au-delà, le lointain pâlit ;
  // en deçà, net). Une greffe qui fige les réglages coupe Plein jour (_lampeEnVigueur).
  function _appliquerPortee() {
    const e = _e, haut = e.vue === "plongee", l = _lampeEnVigueur(), r = _rayonVue();
    const brume = l.jour ? AMBIANCE.brumeJour : l.courbe.brume;
    e.ambiance.intensity = l.jour ? AMBIANCE.jour : haut ? AMBIANCE_PLONGEE : AMBIANCE.nuit;
    e.soleil.intensity = l.jour ? SOLEIL.force : 0;
    // Fond clair seulement avec le brouillard clair du Plein jour (il s'y fond) ; sans brouillard (🛡️ décochée), ciel
    // noir comme la nuit (décision produit).
    const fond = l.jour && _limitee() ? _couleurFixe(_jetonsSombres().neutre) : _couleurFixe("#000000");
    e.scene.fog.color.copy(fond);
    e.scene.background.copy(fond);
    const loin = haut ? e.recul + r + 2 : e.distance;
    // ⚠️ contrat (décision produit) : portée non limitée (🛡️ décochée), aucun brouillard : on voit tout le plan.
    // Le brouillard est repoussé hors de vue plutôt que retiré (scene.fog = null recompilerait tous les shaders).
    const sansBrume = !_limitee();
    e.scene.fog.near = sansBrume ? 1e7 : haut ? e.recul + (l.jour ? 0 : r * 0.3) : e.distance * brume;
    e.scene.fog.far = sansBrume ? 1e7 + 1 : loin;
    e.camera.far = loin + (haut ? 10 : 5);
    // 🩸 En vue d'édition, le plan proche suit le recul (PROCHE_PAR_RECUL), sans saut : à 5 cm pour 150 m de recul
    // (cas du téléphone, 🛡️ recochée à chaque ouverture), la profondeur ne séparait plus l'eau du sol (10 cm d'écart
    // minimal en haut de l'écran). La caméra reste à plus de recul · sin(15°) du point visé, au-dessus des volumes.
    e.camera.near = haut ? Math.max(0.05, e.recul * PROCHE_PAR_RECUL) : 0.05;
    e.camera.updateProjectionMatrix();
    const cote = 2.4 * r;
    e.sol.scale.set(cote, 1, cote);
    e.plafond.scale.set(cote, 1, cote);
    _calerCarre();
    _lampeGreffe();
    e.sale = true;
  }

  // Parois et plafond des galeries inclinées (niveau actif et voisins) : cachés en vue d'édition (_pente).
  function _paroisPenteVue() {
    const vu = _e.vue !== "plongee";
    _e.scene.traverse(function (o) { if (o.userData.famille === "paroiPente") o.visible = vu; });
  }

  function _appliquerVue() {
    const e = _e, haut = e.vue === "plongee";
    // Retour à hauteur d'yeux : caméra sur la place ; la place survolée (_pas) peut être dans un pilier, elle en est
    // sortie par la règle de l'ouverture en libre. En suivi, la place est celle du tracker : rien n'est déplacé.
    if (!haut && e.vueAppliquee === "plongee") {
      e.vise = null;
      if (e.mode === "libre") _degager(true);
    }
    e.vueAppliquee = e.vue;
    if (e.ov) e.ov.classList.toggle("kta-v3d-edition", haut);
    _majBoutonPlace();
    _majNiveauEdition();
    e.plafond.visible = !haut && !e.galerie && !(e.plansCaches && e.plansCaches.plafond);
    e.tuiles.forEach(function (t) {
      if (t.obj) t.obj.children.forEach(function (o) { if (o.userData.famille === "plafond") o.visible = !haut; });
    });
    _echelleMurs();
    _paroisPenteVue();
    _voisinsVue();
    _majSolActif();
    e.avatar.visible = haut && _permisGreffe("avatar");
    _appliquerPortee();
    if (e.boutonVue) e.boutonVue.setAttribute("aria-pressed", haut ? "true" : "false");
    _majRepere();
    _majBoutonsIncl();
    _appliquerMiniCarte();
    // Dessin : en vue d'édition seulement ; la quitter éteint l'outil (_suivrePermisDessin).
    _suivrePermisDessin();
    _majBarreDessin();
    _majRechercheHaut();
    _majZoom();
    e.sale = true;
  }

  // ── Portée et lampe (tuile ⚙️, réglages de cet appareil) ─────────────────────────────────────────────────
  // ⚠️ contrat (décision produit) : une greffe qui fige les réglages (ctx.regler({ reglagesFiges: true }), _fige)
  // impose portée par défaut (PORTEE.defaut), lampe à 100 %, faisceau par défaut et Plein jour coupé, curseurs et
  // bouton grisés ; les réglages retenus (e.porteeVoulue, e.lampeVoulue, et ceux de l'appareil) ne sont jamais
  // réécrits et reviennent tels quels au retrait ou avec la clé à false (_appliquerGreffeReglages). Sans la clé, la
  // greffe garde portée et lampe de l'utilisateur (Plein jour compris), son facteur lampe s'y multiplie toujours.
  // e.distance = la portée en vigueur.
  function _fige() {
    const gr = _e && _e.greffe;
    return !!gr && gr.reglage.reglagesFiges === true;
  }

  // Aussi après la case 🛡️ (limiterPortee) : portée en vigueur, recul ramené sous sa borne.
  function _appliquerGreffeReglages() {
    const e = _e;
    const v = _distanceEnVigueur();
    if (v !== e.distance) e.distance = v;
    if (e.recul > _reculMax()) { e.recul = _reculMax(); if (!_fige()) _retenirEdition(false); }
    _appliquerPortee();
    _majPortee();
    _majLampe();
    _majLimiter();
    _majZoom();
    _majRepere();
  }

  // Portée bornée (config.js > V3D_PORTEE), retenue sur l'appareil ; brouillard, profondeur, lampe et rayon des tuiles
  // suivent à l'image suivante (_gererTuiles construit au plus TUILES_PAR_IMAGE par image : pas d'à-coup). Case 🛡️
  // décochée (_limitee), "tout" ou plus que PORTEE.max = le cran « Tout le plan » (diagonale du plan, retenu à part :
  // la portée en mètres reste celle qui revient case cochée). Rend la portée retenue ("tout" pour le cran), false si
  // une greffe fige les réglages (refusée, rien d'écrit), null vue fermée.
  function reglerPortee(m) {
    const e = _e;
    if (!e) return null;
    if (_fige()) return false;
    const n = m === "tout" ? Infinity : Math.round(Number(m));
    if (Number.isNaN(n)) return e.distance;
    const tout = n > PORTEE.max && !_limitee();
    if (!tout) {
      const v = Math.max(PORTEE.min, Math.min(PORTEE.max, n));
      if (typeof window.setVue3DPortee === "function") window.setVue3DPortee(v);
      e.porteeVoulue = v;
    }
    e.porteeTout = typeof window.setVue3DPorteeTout === "function" ? window.setVue3DPorteeTout(tout) : tout;
    const d = _distanceEnVigueur();
    if (d !== e.distance) { e.distance = d; _appliquerPortee(); }
    _majPortee();
    _majRepere();
    return tout ? "tout" : e.porteeVoulue;
  }

  function _porteeVoulue() {
    return typeof window.getVue3DPortee === "function" ? window.getVue3DPortee() : PORTEE.defaut;
  }

  // ⚠️ contrat (décision produit) : au doigt (ktaAppareilTactile), la case 🛡️ revient cochée à chaque ouverture
  // (réécrite sur l'appareil) ; au pointeur fin, la préférence retenue.
  function _limiterVoulu() {
    const tactile = typeof window.ktaAppareilTactile === "function" && window.ktaAppareilTactile();
    if (tactile && typeof window.setVue3DLimiterPortee === "function") window.setVue3DLimiterPortee(true);
    return tactile || typeof window.getVue3DLimiterPortee !== "function" || window.getVue3DLimiterPortee() !== false;
  }

  // Case 🛡️ décochée : un cran de plus au bout du curseur, « Tout le plan ».
  function _majPortee() {
    const e = _e;
    if (!e || !e.curseurPortee) return;
    const tout = !_limitee() && e.porteeTout;
    e.curseurPortee.max = String(_limitee() ? PORTEE.max : PORTEE.max + 1);
    const txt = tout ? _t("vue3d.porteeTout") : typeof window.formatDistance === "function"
      ? window.formatDistance(e.distance, 0) : e.distance + " m";
    _majCurseur(e.curseurPortee, e.porteeValeur, tout ? PORTEE.max + 1 : e.distance, "vue3d.porteeAide", txt);
  }

  // Lampe selon l'intensité k (part de 1 : 0,25 à 3) → facteurs de force, de coupure (part de la portée) et de halo,
  // décroissance, début du brouillard (part de la portée). ⚠️ contrat (décision produit) : plus on monte, plus la
  // lumière porte loin — c'est la décroissance qui porte (1,2 · k^−1,263 au-dessus de 100 %), la force ne monte que
  // de 25 % par 100 % (de près, rien ne brûle) ; coupure, halo et brouillard repoussés avec elle. k = 2 donne
  // exactement l'ancienne lampe « Forte » (config.js > V3D_LAMPE_FORTE : 1,25 · 1,3 · 1,5 · 0,5 · 0,8). Sous 100 % :
  // force et halo ∝ k, coupure √k, décroissance plus rapide, brouillard plus tôt.
  function _courbeLampe(k) {
    if (k >= 1) {
      return { force: 1 + 0.25 * (k - 1), coupure: 1 + 0.3 * (k - 1), halo: 1 + 0.5 * (k - 1),
        decay: +(1.2 * Math.pow(k, -Math.log2(2.4))).toFixed(3), brume: Math.min(0.85, 0.45 + 0.35 * (k - 1)) };
    }
    const b = (1 - k) / 0.75;   // 0 à 100 %, 1 à 25 %
    return { force: k, coupure: Math.sqrt(k), halo: k, decay: +(1.2 + 0.4 * b).toFixed(3), brume: 0.45 - 0.2 * b };
  }

  // Faisceau (° de cône total) → demi-angle (rad) et pénombre du SpotLight. 🩸 three.js borne le demi-angle à π/2 :
  // 160° = 80°, sous la borne. Pénombre linéaire de PENOMBRE.min (40°) à PENOMBRE.defaut (71°), puis jusqu'à
  // PENOMBRE.max (160° : le bord se fond dans le noir).
  function _coneLampe(deg) {
    const F = REGLAGE_LAMPE.faisceau, d = Math.max(F.min, Math.min(F.max, deg));
    const p = d <= F.defaut ? PENOMBRE.defaut - (PENOMBRE.defaut - PENOMBRE.min) * (F.defaut - d) / (F.defaut - F.min)
      : PENOMBRE.defaut + (PENOMBRE.max - PENOMBRE.defaut) * (d - F.defaut) / (F.max - F.defaut);
    return { angle: Math.min(Math.PI / 2, d * Math.PI / 360), penombre: +Math.max(0, Math.min(1, p)).toFixed(3) };
  }

  // Lampe en vigueur : la préférence, sauf réglages figés par une greffe (100 %, faisceau par défaut, Plein jour
  // coupé ; la préférence revient au retrait ou avec la clé à false, jamais réécrite).
  function _lampeEnVigueur() {
    const e = _e, v = e && e.lampeVoulue, L = REGLAGE_LAMPE;
    const r = !v || _fige() ? { intensite: L.intensite.defaut, faisceau: L.faisceau.defaut, jour: false }
      : { intensite: v.intensite, faisceau: v.faisceau, jour: v.jour };
    r.courbe = _courbeLampe(r.intensite / 100);
    r.cone = _coneLampe(r.faisceau);
    return r;
  }

  function _borner(v, b) {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.max(b.min, Math.min(b.max, n)) : null;
  }

  function _apresReglageLampe() {
    _appliquerPortee();
    _majLampe();
    _majRepere();
  }

  // Intensité de la lampe (%, bornée à REGLAGE_LAMPE.intensite), retenue sur l'appareil. Rend l'intensité en vigueur,
  // false si une greffe fige les réglages (refusée, rien d'écrit), null vue fermée.
  function reglerLampe(pourcent) {
    const e = _e;
    if (!e) return null;
    if (_fige()) return false;
    const v = _borner(pourcent, REGLAGE_LAMPE.intensite);
    if (v === null) return e.lampeVoulue.intensite;
    e.lampeVoulue.intensite = typeof window.setVue3DLampeIntensite === "function"
      ? window.setVue3DLampeIntensite(v) : v;
    _apresReglageLampe();
    return e.lampeVoulue.intensite;
  }

  // Largeur du faisceau (° de cône total, bornée à REGLAGE_LAMPE.faisceau), retenue sur l'appareil ; mêmes retours.
  function reglerFaisceau(deg) {
    const e = _e;
    if (!e) return null;
    if (_fige()) return false;
    const v = _borner(deg, REGLAGE_LAMPE.faisceau);
    if (v === null) return e.lampeVoulue.faisceau;
    e.lampeVoulue.faisceau = typeof window.setVue3DFaisceau === "function" ? window.setVue3DFaisceau(v) : v;
    _apresReglageLampe();
    return e.lampeVoulue.faisceau;
  }

  // ☀️ Plein jour (soleil rasant, brouillard clair : _appliquerPortee), retenu sur l'appareil. Rend l'état en vigueur ; une
  // greffe qui fige les réglages le refuse (false, rien d'écrit) ; null vue fermée.
  function reglerPleinJour(oui) {
    const e = _e;
    if (!e) return null;
    if (_fige()) return false;
    const v = !!oui;
    e.lampeVoulue.jour = typeof window.setVue3DPleinJour === "function" ? window.setVue3DPleinJour(v) : v;
    _apresReglageLampe();
    return _lampeEnVigueur().jour;
  }

  function _lampeVoulue() {
    const L = REGLAGE_LAMPE, w = window;
    return {
      intensite: _borner(typeof w.getVue3DLampeIntensite === "function" ? w.getVue3DLampeIntensite() : Number.NaN,
        L.intensite) || L.intensite.defaut,
      faisceau: _borner(typeof w.getVue3DFaisceau === "function" ? w.getVue3DFaisceau() : Number.NaN, L.faisceau) ||
        L.faisceau.defaut,
      jour: typeof w.getVue3DPleinJour === "function" ? w.getVue3DPleinJour() === true : false
    };
  }

  function _fmtPourcent(p) {
    try {
      const loc = typeof window.ktaLocale === "function" ? window.ktaLocale() : "fr-FR";
      return new Intl.NumberFormat(loc, { style: "percent", maximumFractionDigits: 0 }).format(p / 100);
    } catch (err) { return p + " %"; }
  }

  // Curseur de la tuile (valeur, grisé, titre, valeur dite) ; `txt` = la valeur écrite à côté.
  function _majCurseur(c, val, v, aide, txt) {
    if (Number(c.value) !== v) c.value = String(v);
    c.disabled = _fige();
    c.title = _t(aide) + (_fige() ? " · " + _t("vue3d.reglageGreffe") : "");
    val.textContent = txt;
    c.setAttribute("aria-valuetext", txt);
  }

  function _majLampe() {
    const e = _e;
    if (!e || !e.curseurLampe) return;
    const l = _lampeEnVigueur(), suffixe = _fige() ? " · " + _t("vue3d.reglageGreffe") : "";
    _majCurseur(e.curseurLampe, e.lampeValeur, l.intensite, "vue3d.lampeAide", _fmtPourcent(l.intensite));
    _majCurseur(e.curseurFaisceau, e.faisceauValeur, l.faisceau, "vue3d.faisceauAide", l.faisceau + "°");
    const b = e.boutonJour;
    b.setAttribute("aria-pressed", l.jour ? "true" : "false");
    b.disabled = _fige();
    b.title = _t("vue3d.lampeJourAide") + suffixe;
    b.setAttribute("aria-label", _t("vue3d.lampeJour") + suffixe);
  }

  // ── Déplacement ────────────────────────────────────────────────────────────────────────────────────

  // Pas de `m` mètres dans la direction `angle` (° plan, 0 = haut de l'image), glisse le long d'un mur si un seul
  // axe passe. ⚠️ Le corps a une largeur : le pas est BALAYÉ par trois segments parallèles (axe et ± RAYON_CORPS),
  // prolongés de RAYON_CORPS devant, puis l'arrivée doit laisser libres RAYONS segments de RAYON_CORPS en étoile
  // (un disque autour de soi) ; tous jugés par la règle du tracker, en un lot (ktaSegmentsBloquesParStructure,
  // types perso compris). Déjà à moins de RAYON_CORPS d'une face (ouvert sur la position du tracker) : l'arrivée
  // peut garder des rayons bloqués, pas plus qu'au départ, sinon on resterait figé contre le mur.
  // 🩸 Avec le seul axe, on frôlait une face à quelques centimètres en biais ou en glissant : la caméra passait
  // alors dans le pilier (plan proche à 5 cm) et l'on voyait au travers ; et les types perso, dessinés en volume,
  // n'arrêtaient rien.
  // ⚠️ contrat (décision produit) : un pas qui fait descendre le sol de plus de MASSE.marche (front d'une masse au sol)
  // déclenche une CHUTE : la caméra tombe du sol de départ au nouveau sol en MASSE.chute (0,3 à 0,5 s : accélération
  // simple, petit amorti à l'arrivée, jamais d'écran noir) ; pendant la chute, aucun pas ni rotation n'est pris. Un
  // pas qui le fait MONTER de plus de MASSE.marche (front d'une masse, partout : _masseBloque) = la chute à l'envers :
  // hissé sur le dessus en MASSE.chute (lissé, sans amorti), compté dans e.montees.
  function _pas(m, angle) {
    const e = _e;
    if (_enChute()) return false;
    const s0 = e.vue === "plongee" ? 0 : _solPlace();
    const ok = _pasSurPlace(m, angle);
    if (ok && e.vue !== "plongee") _chuteDepuis(s0);
    return ok;
  }

  // Place déplacée depuis un sol à `s0` m (_pas, survol de l'itinéraire) : chute ou montée lancée si le sol a changé
  // de plus de MASSE.marche (contrat de _pas).
  function _chuteDepuis(s0) {
    const e = _e, s1 = _solPlace();
    if (s0 - s1 > MASSE.marche) {
      const h = s0 - s1, d = Math.max(MASSE.chute[0], Math.min(MASSE.chute[1], Math.sqrt(2 * h / 9.81)));
      e.chute = { de: s0, vers: s1, t0: performance.now(), d: d, g: 2 * h / (d * d), b0: e.baisse || 0 };
      e.chutes = (e.chutes || 0) + 1;
      e.derniereChute = { h: +h.toFixed(3), d: +d.toFixed(3) };
      e.sale = true;
    } else if (s1 - s0 > MASSE.marche) {
      const h = s1 - s0, d = Math.max(MASSE.chute[0], Math.min(MASSE.chute[1], MASSE.chute[0] + 0.1 * h));
      e.chute = { de: s0, vers: s1, t0: performance.now(), d: d, monte: true, b0: e.baisse || 0 };
      e.montees = (e.montees || 0) + 1;
      e.derniereMontee = { h: +h.toFixed(3), d: +d.toFixed(3) };
      e.sale = true;
    }
  }

  // Chute en cours ? (finie : effacée, l'amorti commence).
  function _enChute() {
    const e = _e, c = e.chute;
    if (!c) return false;
    if (performance.now() - c.t0 >= c.d * 1000) {
      e.chute = null;
      if (!c.monte) e.atterri = performance.now();
      // 🩸 La bascule de niveau d'un débouché attend la fin de la chute (_suivreDebouche) : sans cette marque, elle
      // ne serait relue qu'au pas suivant ; immobile au fond, la scène resterait celle du niveau quitté, dont la
      // règle refuse un pas qui sort du contour.
      e.finChute = true;
      e.sale = true;
      return false;
    }
    return true;
  }

  // Sol vu par la caméra (m) : le sol de la place, sauf pendant une chute (de `de` vers `vers`, accélération g) et
  // l'amorti qui la suit (creux de MASSE.amorti m sur 0,2 s).
  function _solAffiche(sol) {
    const e = _e, t = performance.now();
    if (_enChute()) {
      const c = e.chute, dt = (t - c.t0) / 1000;
      e.sale = true;
      if (c.monte) return c.de + (c.vers - c.de) * _lisse(dt / c.d);
      return Math.max(c.vers, c.de - 0.5 * c.g * dt * dt);
    }
    if (e.atterri) {
      const a = (t - e.atterri) / 1000;
      if (a < 0.2) { e.sale = true; return sol - MASSE.amorti * Math.sin(Math.PI * a / 0.2); }
      e.atterri = 0;
    }
    return sol;
  }

  function _pasSurPlace(m, angle) {
    const e = _e, a = angle * Math.PI / 180;
    // Masse au sol : la marche ralentit sur un talus de plus de 15° (_ralentiMasse) ; jamais en vue plongeante.
    e.ralenti = e.vue === "plongee" ? 1 : _ralentiMasse(Math.sin(a), -Math.cos(a));
    m *= e.ralenti;
    const dx = Math.sin(a) * m * e.sc, dy = -Math.cos(a) * m * e.sc;
    // ⚠️ contrat (décision produit) : en vue plongeante, rien ne bloque, comme un survol (piliers, murs, fronts, zones,
    // portes, parois) ; seule l'image du plan borne la place. Une greffe qui en ferait tricher interdit la plongée
    // (ctx.regler({ plongee: false })) ; la règle du pas et ctx.libre restent celles de la hauteur d'yeux.
    if (e.vue === "plongee") {
      const pc = window.PLAN_CONFIG && window.PLAN_CONFIG.plan, x1 = e.pos.x + dx, y1 = e.pos.y + dy;
      if (pc && (x1 < 0 || y1 < 0 || x1 > pc.imageWidth || y1 > pc.imageHeight)) { e.butees++; return false; }
      _poser(x1, y1);
      return true;
    }
    const essais = [[dx, dy], [dx, 0], [0, dy]];
    let auDepart = -1;   // rayons bloqués au départ, lus seulement si une arrivée en a
    const depart = function () { if (auDepart < 0) auDepart = _rayonsBloques(e.pos.x, e.pos.y); return auDepart; };
    // ⚠️ contrat : dans une galerie inclinée (_pentesDuNiveau), la règle est sa largeur : le corps (RAYON_CORPS) reste
    // dans ses parois, jamais plus près du bord qu'au départ ; en sortir par le côté ou par notre bout n'est permis
    // que là où son sol est à moins de PENTE.sortie m de celui du niveau (la règle du rendu reprend alors).
    const pd = _surPente(e.pos.x / e.sc, e.pos.y / e.sc, 0);
    // Sol abaissé qui débouche : rayons bloqués au départ par sa règle (_bloqueDebouche), lus à la demande.
    let auDepartDb = -1;
    const departDb = function () {
      if (auDepartDb < 0) auDepartDb = Math.max(0, _bloqueDebouche(e.pos.x, e.pos.y, e.pos.x, e.pos.y, 1, 0));
      return auDepartDb;
    };
    const dansDb = !pd && !!_dansDebouche(e.pos.x / e.sc, e.pos.y / e.sc);
    let auDepartZone = -1;
    const departZone = function () {
      if (auDepartZone < 0) auDepartZone = Math.max(0, _bloqueEnZone(e.pos.x, e.pos.y, e.pos.x, e.pos.y, 1, 0, pd.p.autre));
      return auDepartZone;
    };
    for (let i = 0; i < essais.length; i++) {
      const sx = essais[i][0], sy = essais[i][1], l = Math.hypot(sx, sy);
      if (l < 1e-9) continue;
      const x1 = e.pos.x + sx, y1 = e.pos.y + sy;
      if (pd) {
        const pa = _surPenteDe(pd.p, x1 / e.sc, y1 / e.sc), za = _zoneDePente(pd.p, x1 / e.sc, y1 / e.sc);
        // Zone jonction (contrat : _entreDe) : on y reste tant qu'on est dans la zone ou dans la galerie inclinée ;
        // structures de ses deux niveaux.
        if (pd.zone || za) {
          if (za || pa.lat <= pa.demi - RAYON_CORPS + 1e-9) {
            const nz = _bloqueEnZone(e.pos.x, e.pos.y, x1, y1, sx / l, sy / l, pd.p.autre);
            if (nz === 0 || (nz > 0 && nz <= departZone())) { _poser(x1, y1); return true; }
            continue;
          }
        } else if (pa.lat <= Math.max(pa.demi - RAYON_CORPS, pd.lat) + 1e-9) { _poser(x1, y1); return true; }
        if (Math.abs(pd.dy) >= PENTE.sortie) continue;
      } else {
        // Entrer dans une zone jonction : seulement là où son sol est au niveau du nôtre.
        const qa = _surPente(x1 / e.sc, y1 / e.sc, 0);
        if (qa && qa.zone && Math.abs(qa.dy) >= PENTE.sortie) continue;
      }
      // Masse au sol : moins de MASSE.ramper de vide à l'arrivée arrête le pas (en sortir reste permis).
      if (_masseBloque(e.pos.x, e.pos.y, x1, y1, sx / l, sy / l)) continue;
      // Sol abaissé qui débouche, au départ ou à l'arrivée : sa règle (contour = vide, sans paroi de tube).
      if (!pd && (dansDb || _dansDebouche(x1 / e.sc, y1 / e.sc))) {
        const nd = _bloqueDebouche(e.pos.x, e.pos.y, x1, y1, sx / l, sy / l);
        if (nd === 0 || (nd > 0 && nd <= departDb())) { _poser(x1, y1); return true; }
        continue;
      }
      const n = _balayage(e.pos.x, e.pos.y, x1, y1, sx / l, sy / l);
      if (n < 0 || (n > 0 && n > depart())) continue;
      _poser(x1, y1);
      return true;
    }
    // Jamais coincé : parti d'une place d'où aucun pas n'est possible (dans un pilier, dans une zone qui bouche),
    // tout pas qui rapproche du point libre le plus proche passe (_sortie). Pas dans une galerie inclinée,
    // loin du sol du niveau : ses parois tiennent.
    if (pd && Math.abs(pd.dy) >= PENTE.sortie) { e.butees++; return false; }
    const s = _sortie();
    if (s) {
      const x1 = e.pos.x + dx, y1 = e.pos.y + dy, d0 = Math.hypot(s.x - e.pos.x, s.y - e.pos.y);
      if (s.x === undefined || Math.hypot(s.x - x1, s.y - y1) < d0) { _poser(x1, y1); return true; }
    }
    e.butees++;
    return false;
  }

  function _poser(x, y) {
    const e = _e;
    e.pos.x = x; e.pos.y = y;
    e.aBouge = true; e.libreBouge = true;
    e.sale = true;
  }

  // ── Jamais coincé (ouverture, arrivée d'un passage 🪜) ─────────────────────────────────────────────────
  // 🩸 Une accroche de POI jonction posée à côté de la galerie ou un POI dans un pilier : la règle du pas refusait
  // tout pas, la vue restait figée. ⚠️ contrat : une place
  // hors de l'emprise (galerie) ou d'où aucun pas n'est possible est ramenée au point libre le plus proche :
  // l'axe du tracé le plus proche (modèle KtaGalerie du rendu, plusProche) à moins de smartNavRadiusM (6 m par
  // défaut, le rayon du verrou sur tracé ; pas celui du recalage du tracker, KtaGalerie.PROCHE_M), sinon un point
  // libre cherché en couronnes de 0,25 m dans
  // ce rayon. Rien trouvé : _pas laisse passer tout pas qui rapproche de l'axe le plus proche (30 m), ou tout pas.

  // Un pas de 0,3 m est-il possible dans l'une des 8 directions, depuis (x, y) (px) ?
  function _pasPossible(x, y) {
    const e = _e, l = 0.3 * e.sc, bloques = _rayonsBloques(x, y);
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, ux = Math.cos(a), uy = Math.sin(a);
      const n = _balayage(x, y, x + ux * l, y + uy * l, ux, uy);
      if (n === 0 || (n > 0 && n <= bloques)) return true;
    }
    return false;
  }

  // 🩸 Mixte : une arrivée hors du tube mais près de son axe (accroche posée à côté) restait dans la roche, d'où
  // un pas était possible sans jamais pouvoir franchir la paroi pour entrer. ⚠️ contrat : comme en galerie, hors
  // des tubes et à moins de smartNavRadiusM d'un axe qui est en tube à cet endroit (pas dans une chambre) = coincé.
  // Corps dans une zone qui bouche ou contre elle (centre dedans, ou un rayon de RAYON_CORPS qui y entre), dans tous
  // les rendus : coincé (on en sortirait librement, mais la place serait dans le volume) ; le point libre est donc à
  // un corps du bord. `volumes` : aussi dans une structure dessinée ou à moins d'un corps d'elle (la règle du pas
  // ignore la structure où l'on est déjà : on en sortirait, mais la place serait dans le pilier), comme ctx.libre.
  function _coince(x, y, volumes) {
    const e = _e, G = window.KtaGalerie, n = _niveauPas();
    if (_surPente(x / e.sc, y / e.sc, 0)) return false;   // galerie inclinée : sa règle, pas celle du niveau (_pas)
    // Sol abaissé qui débouche : son contour est un vide, même hors des tubes (_bloqueDebouche).
    if (_dansDebouche(x / e.sc, y / e.sc)) return _bloqueDebouche(x, y, x, y, 1, 0) !== 0 && !_pasPossibleDb(x, y);
    if (volumes && (_volumeContenant(x / e.sc, y / e.sc) || _rayonsBloques(x, y) > 0)) return true;
    if (G.dansZone(x, y, n, e.rendu) ||
        G.zonesBloquent(_rayons([], x, y, RAYON_CORPS * e.sc), n, undefined, e.rendu).some(Boolean)) return true;
    if (_videMasse(x / e.sc, y / e.sc) < MASSE.ramper) return true;   // masse au sol : trop peu de vide pour y être
    if (e.galerie) return !G.dedans(x, y, n);
    const m = e.mixte;
    if (m && m.pieces.length && !m.dedans(x, y) && !m.enChambre(x, y)) {
      const pp = m.plusProche(x, y, _rayonLibre());
      if (pp && m.tubeAu(pp.arete, pp.t)) return true;
    }
    return !_pasPossible(x, y);
  }

  // Un pas de 0,3 m est-il possible dans l'une des 8 directions depuis (x, y) px, par la règle d'un débouché ?
  function _pasPossibleDb(x, y) {
    const l = 0.3 * _e.sc, bloques = Math.max(0, _bloqueDebouche(x, y, x, y, 1, 0));
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, ux = Math.cos(a), uy = Math.sin(a);
      const n = _bloqueDebouche(x, y, x + ux * l, y + uy * l, ux, uy);
      if (n === 0 || (n > 0 && n <= bloques)) return true;
    }
    return false;
  }

  function _rayonLibre() {
    const r = Number(window.APP_CONFIG && window.APP_CONFIG.smartNavRadiusM);
    return (Number.isFinite(r) && r > 0 ? r : 6) * _e.sc;
  }

  // Point libre le plus proche de (x, y) (px), ou null.
  function _pointLibre(x, y, volumes) {
    const e = _e, m = e.galerie || e.mixte, R = _rayonLibre();
    const pp = m ? m.plusProche(x, y, R) : null;
    if (pp && !_coince(pp.x, pp.y, volumes)) return { x: pp.x, y: pp.y };
    const pas = 0.25 * e.sc;
    for (let r = pas; r <= R; r += pas) {
      const n = Math.max(8, Math.ceil(2 * Math.PI * r / pas));
      for (let k = 0; k < n; k++) {
        const qx = x + r * Math.cos(2 * Math.PI * k / n), qy = y + r * Math.sin(2 * Math.PI * k / n);
        if (!_coince(qx, qy, volumes)) return { x: qx, y: qy };
      }
    }
    return null;
  }

  // Ramène la place au point libre le plus proche si elle est coincée. `volumes` : aussi si son centre est dans une
  // structure dessinée, et le point libre cherché à un corps de toute structure (_coince). 🩸 La place elle-même
  // n'est jugée que sur son centre : à moins d'un corps d'une face (galerie étroite), elle reste où elle est. → true si elle a bougé.
  function _degager(volumes) {
    const e = _e;
    const dedans = !!volumes && !!_volumeContenant(e.pos.x / e.sc, e.pos.y / e.sc);
    if (!dedans && !_coince(e.pos.x, e.pos.y)) return false;
    const p = _pointLibre(e.pos.x, e.pos.y, volumes);
    if (!p) {
      console.warn("[Vue3D] place coincée, aucun point libre à portée : tout pas qui en rapproche passera");
      return false;
    }
    e.pos.x = p.x; e.pos.y = p.y;
    e.degagements++;
    e.sale = true;
    console.log("[Vue3D] place ramenée dans la galerie (point libre le plus proche)");
    return true;
  }

  // Cible de sortie d'une place d'où aucun pas n'est possible (mise en cache par place) : l'axe le plus proche à
  // 30 m, sinon {} (tout pas passe). null si la place n'est pas coincée.
  function _sortie() {
    const e = _e, cle = Math.round(e.pos.x) + "," + Math.round(e.pos.y);
    if (e.sortie && e.sortie.cle === cle) return e.sortie.cible;
    let cible = null;
    if (!_pasPossible(e.pos.x, e.pos.y)) {
      const m = e.galerie || e.mixte, pp = m ? m.plusProche(e.pos.x, e.pos.y, 30 * e.sc) : null;
      cible = pp ? { x: pp.x, y: pp.y } : {};
    }
    e.sortie = { cle: cle, cible: cible };
    return cible;
  }

  // → -1 si un couloir est coupé (ou l'arrivée hors plan), sinon le nombre de rayons bloqués autour de l'arrivée.
  // Un seul lot de segments par essai (_juger : structures ou galerie).
  // Mode galerie : on bute contre les parois (KtaGalerie.segmentsBloques) et les zones qui bouchent ; parti d'en
  // dehors des galeries (tracker hors tracé, dans une zone qui bouche), on se déplace librement pour y entrer.
  // Mode mixte : règle des structures, parois dessinées des tubes et zones (_juger).
  function _balayage(x0, y0, x1, y1, ux, uy) {
    const r = RAYON_CORPS * _e.sc, fx = x1 + ux * r, fy = y1 + uy * r, gal = !!_e.galerie;
    const pc = window.PLAN_CONFIG && window.PLAN_CONFIG.plan;
    if (pc && (fx < 0 || fy < 0 || fx > pc.imageWidth || fy > pc.imageHeight)) return -1;
    if (gal && !window.KtaGalerie.dedans(x0, y0, _niveauPas())) return 0;
    const segs = [];
    for (let i = 0; i < RAILS.length; i++) {
      const ox = -uy * r * RAILS[i], oy = ux * r * RAILS[i];
      segs.push([x0 + ox, y0 + oy, fx + ox, fy + oy]);
    }
    _rayons(segs, x1, y1, r);
    const res = _juger(segs, { x: x0, y: y0 });
    for (let i = 0; i < RAILS.length; i++) { if (res[i]) return -1; }
    let n = 0;
    for (let i = RAILS.length; i < res.length; i++) { if (res[i]) n++; }
    return n;
  }

  function _rayons(segs, x, y, r) {
    for (let i = 0; i < RAYONS; i++) {
      const a = i * 2 * Math.PI / RAYONS;
      segs.push([x, y, x + Math.cos(a) * r, y + Math.sin(a) * r]);
    }
    return segs;
  }

  function _niveauPas() { return _e.niveau === null ? undefined : _e.niveau; }

  // Règle du rendu affiché : structures (tracking.js, types perso compris), emprise des galeries, ou en mixte les
  // deux à la fois : structures partout, parois des tubes là où elles sont dessinées (dans une chambre, aucune).
  // Dans les trois rendus, les zones qui bouchent (KtaGalerie.zonesBloquent : remblais, effondrement, inaccessible).
  // ⚠️ contrat : la 3D seulement ; ktaSegmentsBloquesParStructure (pas du tracker en 2D) ne lit aucune zone.
  // `depart` ({ x, y } px, facultatif) : place d'où part le pas ; une zone qui la contient ne l'arrête pas.
  function _juger(segs, depart) {
    const n = _niveauPas(), z = window.KtaGalerie.zonesBloquent(segs, n, depart, _e.rendu);
    let r;
    if (_e.galerie) r = window.KtaGalerie.segmentsBloques(segs, n);
    else {
      r = typeof window.ktaSegmentsBloquesParStructure === "function"
        ? window.ktaSegmentsBloquesParStructure(segs, n, true) : segs.map(function () { return false; });
      if (_e.mixte) {
        const p = window.KtaGalerie.paroisBloquent(segs, n);
        r = r.map(function (b, i) { return b || p[i]; });
      }
      // Structures du niveau du dessus qui plongent jusqu'à notre sol par un débouché (_plongeantsDe).
      (_e.plongeNiveaux || []).forEach(function (o) {
        if (typeof window.ktaSegmentsBloquesParStructure !== "function") return;
        const q = window.ktaSegmentsBloquesParStructure(segs, o, true, _plongeIci);
        r = r.map(function (b, i) { return b || q[i]; });
      });
      // Structures d'un niveau entremêlé qui montent dans notre tranche (_niveauxQuiBloquent).
      (_e.autresBloquent || []).forEach(function (o) {
        if (typeof window.ktaSegmentsBloquesParStructure !== "function") return;
        const q = window.ktaSegmentsBloquesParStructure(segs, o, true);
        r = r.map(function (b, i) { return b || q[i]; });
      });
    }
    return r.map(function (b, i) { return b || z[i]; });
  }

  function _rayonsBloques(x, y) {
    return _juger(_rayons([], x, y, RAYON_CORPS * _e.sc)).filter(Boolean).length;
  }

  function _passerEnLibre() { if (_e.mode !== "libre") { _e.mode = "libre"; _majBoutonSuivre(); } }

  // ── Changer de niveau par un passage (🪜, mode libre) ─────────────────────────────────────────────────
  // ⚠️ contrat (décision produit) : la 3D change seulement SON niveau ; ni le tracker ni le niveau actif de la
  // carte ne bougent (« Je suis ici ? » recale aussi le niveau à la fermeture). En suivi, le niveau est celui du
  // tracker : 🪜 n'apparaît qu'en libre. Arrivée au raccord validé du niveau choisi, sinon à la même position (au
  // passage touché s'il est à plus de PASSAGE m). Cap conservé. Un tracé jonction se marche (_suivrePente).

  // Niveau a au-dessus de b : d'après les profondeurs saisies si les deux en ont, sinon le plus grand numéro.
  function _auDessus(a, b) {
    const z = typeof window.getProfondeurNiveau === "function" ? window.getProfondeurNiveau : null;
    const za = z ? z(a) : null, zb = z ? z(b) : null;
    return Number.isFinite(za) && Number.isFinite(zb) && za !== zb ? za > zb : a > b;
  }

  // ── Niveau choisi en vue d'édition (▲ niveau ▼), sans passage ──────────────────────────────────────────
  // ⚠️ contrat (décision produit) : change le niveau DE LA 3D (`niveauLibre`, comme 🪜), sans geste de descente
  // (bandeau « Niveau n » seul) ; caméra et place gardent leur position plan (rien ne bloque en vue d'édition, la place
  // est dégagée au retour à hauteur d'yeux) ; ni le tracker ni le niveau actif de la carte ne bougent (« Je suis ici ? »
  // le propose à la fermeture). Niveaux = ceux qui portent quelque chose (main.js > ktaNiveauxOccupes) et le niveau
  // affiché, du plus haut au plus bas (_auDessus : profondeurs saisies, sinon numéro). Plan à un niveau : rien.
  function _niveauxEdition() {
    const e = _e, c = window.APP_CONFIG || {};
    if (c.multiLevel !== true || !Number.isInteger(e.niveau)) return [];
    // Niveaux occupés (main.js > ktaNiveauxOccupes parcourt tout le plan) : relus quand les données changent
    // (empreinte de _majDonnees) ou la source elle-même (fonction remplacée) ; _niveauxMontres les demande plusieurs
    // fois par passage.
    const cle = (e.donnees ? e.donnees.empreinte : "") + "|" + (window._ktaImageOverlays || []).length;
    const src = window.ktaNiveauxOccupes, M = e.occupesMemo;
    if (e.sansCache || !M || M.cle !== cle || M.src !== src) {
      e.occupesMemo = { cle: cle, src: src, l: _tab(src).filter(Number.isInteger) };
    }
    const l = e.occupesMemo.l.slice();
    if (l.indexOf(e.niveau) < 0) l.push(e.niveau);
    return l.filter(function (v, i) { return l.indexOf(v) === i; }).sort(function (a, b) {
      return _auDessus(a, b) ? -1 : _auDessus(b, a) ? 1 : 0;
    });
  }

  // `sens` : "haut", "bas" ou un niveau. Rend true si le niveau a changé.
  function niveauEdition(sens) {
    const e = _e;
    if (!e || e.vue !== "plongee" || e.geste) return false;
    const l = _niveauxEdition(), i = l.indexOf(e.niveau);
    if (l.length < 2 || i < 0) return false;
    const n = Number.isInteger(sens) ? sens : l[i + (sens === "haut" ? -1 : 1)];
    if (!Number.isInteger(n) || l.indexOf(n) < 0 || n === e.niveau) return false;
    _passerEnLibre();
    const cfg = window.APP_CONFIG || {};
    e.niveauLibre = n;
    e.actifVu = Number.isInteger(cfg.activeLevel) ? cfg.activeLevel : 0;
    e.aBouge = true; e.libreBouge = true;
    e.changementsNiveau++;
    console.log("[Vue3D] vue d'édition : niveau " + n);
    _reindexer();
    _majPassage();
    _annoncerNiveau();
    e.sale = true;
    return true;
  }

  function _majNiveauEdition() {
    const e = _e, b = e.boiteNiveauEdition;
    if (!b) return;
    const l = e.vue === "plongee" ? _niveauxEdition() : [], i = l.indexOf(e.niveau);
    // Tuile ⚙️ ouverte : caché (la tuile, large au téléphone, passerait dessus).
    b.hidden = l.length < 2 || i < 0 || (!!e.tuileReglages && !e.tuileReglages.hidden);
    if (b.hidden) return;
    e.niveauEditionValeur.textContent = _fmtNiveau(e.niveau);
    e.niveauEditionHaut.disabled = i <= 0;
    e.niveauEditionBas.disabled = i >= l.length - 1;
  }

  // Niveaux proposés : ceux des passages à moins de PASSAGE m, le plus proche d'abord.
  function _ciblesProches() {
    const e = _e;
    _boucle().cibles++;
    if (e.mode !== "libre" || !e.passages || !e.passages.length) return [];
    const loin = function (p) { return Math.hypot(p.x - e.pos.x, p.y - e.pos.y) / e.sc; };
    const liste = e.passages.map(function (p) { return { p: p, d: loin(p) }; })
      .filter(function (q) { return q.d <= PASSAGE; }).sort(function (a, b) { return a.d - b.d; });
    const vus = {}, out = [];
    liste.forEach(function (q) {
      q.p.cibles.forEach(function (c) {
        if (vus[c.niveau] || c.niveau === e.niveau) return;
        vus[c.niveau] = true;
        out.push({ niveau: c.niveau, x: c.x, y: c.y, depuis: q.p, proche: q.d <= PASSAGE });
      });
    });
    return out;
  }

  // Le plus proche au-dessus (haut) ou au-dessous du niveau affiché, parmi `cibles`.
  function _voisin(cibles, haut) {
    let best = null;
    cibles.forEach(function (c) {
      if (_auDessus(c.niveau, _e.niveau) !== haut) return;
      if (!best || (haut ? _auDessus(best.niveau, c.niveau) : _auDessus(c.niveau, best.niveau))) best = c;
    });
    return best;
  }

  // Boîte 🪜 : ▲ / ▼ (un niveau au plus de chaque côté), sinon la liste des niveaux liés. Refaite au changement.
  function _majPassage() {
    const e = _e, boite = e.boiteNiveaux;
    if (!boite) return;
    const cibles = _ciblesProches();
    const nHaut = cibles.filter(function (c) { return _auDessus(c.niveau, e.niveau); }).length;
    const liste = nHaut > 1 || cibles.length - nHaut > 1;
    // 🩸 Le nom du passage est dans la signature : deux passages vers le même niveau gardaient le libellé du premier.
    const sig = cibles.map(function (c) { return c.niveau + ":" + _textePassage(c).long; }).join(",") +
      (liste ? "|liste" : "") + "|" + e.niveau;
    if (sig === e.passageSig) return;
    e.passageSig = sig;
    e.passageCibles = { haut: null, bas: null, liste: [] };
    boite.textContent = "";
    boite.hidden = !cibles.length;
    if (!cibles.length) return;
    const marque = document.createElement("span");
    marque.className = "kta-v3d-niveaux-marque";
    marque.innerHTML = _ico("m-echelle");
    marque.setAttribute("aria-hidden", "true");
    boite.appendChild(marque);
    if (liste) {
      cibles.slice().sort(function (a, b) { return _auDessus(a.niveau, b.niveau) ? -1 : 1; }).forEach(function (c) {
        const t = _textePassage(c);
        e.passageCibles.liste.push(c);
        _bouton(boite, "kta-v3d-btn-mode kta-v3d-btn-passage", t.court,
          _t("vue3d.niveauAller", { n: _fmtNiveau(c.niveau) }) + " · " + t.long, "niveau")
          .dataset.indice = String(e.passageCibles.liste.length - 1);
      });
      return;
    }
    const h = e.passageCibles.haut = _voisin(cibles, true), b = e.passageCibles.bas = _voisin(cibles, false);
    if (h) {
      const t = _textePassage(h);
      _bouton(boite, "kta-v3d-btn-mode kta-v3d-btn-passage", t.court,
        _t("vue3d.niveauMonter", { n: _fmtNiveau(h.niveau) }) + " · " + t.long, "niveauHaut");
    }
    if (b) {
      const t = _textePassage(b);
      _bouton(boite, "kta-v3d-btn-mode kta-v3d-btn-passage", t.court,
        _t("vue3d.niveauDescendre", { n: _fmtNiveau(b.niveau) }) + " · " + t.long, "niveauBas");
    }
  }

  // Bouton d'un passage, nommé (« ▼ -1 · Nom du puits (échelle) ») : `court` à l'écran (nom coupé à 22 signes),
  // `long` au titre et au libellé accessible. POI sans nom : le moyen seul.
  function _textePassage(c) {
    const poi = c.depuis && c.depuis.poi, J = window.KtaPoiJonction;
    const moyen = _t("vue3d.moyen." + ((poi && J && J.moyen(_premierTag(poi))) || "trace"));
    const nom = poi ? String(poi.nom || poi.name || poi.id || "") : "";
    const p = { fleche: _auDessus(c.niveau, _e.niveau) ? "▲" : "▼", n: _fmtNiveau(c.niveau), moyen: moyen };
    const cle = nom ? "vue3d.passageNomme" : "vue3d.passageSansNom";
    return { court: _t(cle, Object.assign({}, p, { nom: nom.length > 22 ? nom.slice(0, 21) + "…" : nom })),
      long: _t(cle, Object.assign({}, p, { nom: nom })) };
  }

  // Passage vers le niveau de `c` derrière le geste (_lancerGeste : fondu, descente ou montée), bascule au noir. Un
  // geste déjà en cours : refusé (double toucher). → true si le passage est lancé (ou fait, sans geste).
  function _allerNiveau(c) {
    const e = _e;
    if (!e || !c || !Number.isInteger(c.niveau) || e.geste) return false;
    _passerEnLibre();
    if (!_gesteAnime) return _basculerNiveau(c);
    _lancerGeste(_auDessus(c.niveau, e.niveau) ? 1 : -1, function () { _basculerNiveau(c); });
    return true;
  }

  // ⚠️ contrat (décision produit) : arrivée au raccord validé du niveau, sinon au point ; ramenée dans le tube si
  // elle tombe à côté (_degager) ; cap vers la prochaine consigne si un itinéraire passe là, sinon vers la galerie
  // d'arrivée (_capArrivee).
  function _basculerNiveau(c) {
    const e = _e;
    if (!e) return false;
    const cfg = window.APP_CONFIG || {};
    e.niveauLibre = c.niveau;
    e.actifVu = Number.isInteger(cfg.activeLevel) ? cfg.activeLevel : 0;
    if (Number.isFinite(c.x) && Number.isFinite(c.y)) { e.pos.x = c.x; e.pos.y = c.y; }
    else if (c.depuis && !c.proche) { e.pos.x = c.depuis.x; e.pos.y = c.depuis.y; }
    e.aBouge = true; e.libreBouge = true;
    e.changementsNiveau++;
    console.log("[Vue3D] passage vers le niveau " + c.niveau);
    _reindexer();
    _degager();
    e.cap = _capArrivee();
    _majPassage();
    _annoncerNiveau();
    e.sale = true;
    return true;
  }

  // Cap à l'arrivée d'un passage : le long de l'itinéraire s'il passe à moins de PASSAGE_ITI m (vers sa prochaine
  // consigne, ItiGuidage.apercu > capTrajet), sinon le long de l'axe de galerie le plus proche, du côté où il est le
  // plus long ; rien de tout cela : cap gardé.
  function _capArrivee() {
    const e = _e, G = window.ItiGuidage, niv = e.niveau === null ? undefined : e.niveau;
    if (G && typeof G.apercu === "function" && _itineraire()) {
      const ap = G.apercu(e.pos, { niveau: niv });
      if (ap && ap.visible && ap.distM <= PASSAGE_ITI && Number.isFinite(ap.capTrajet)) return ap.capTrajet;
    }
    const m = e.galerie || e.mixte || (window.KtaGalerie ? window.KtaGalerie.modele(niv) : null);
    const pp = m ? m.plusProche(e.pos.x, e.pos.y, _rayonLibre()) : null;
    if (!pp) return e.cap;
    const r = m.aretes[pp.arete], sens = 1 - pp.t >= pp.t ? 1 : -1;
    const dx = (r.bx - r.ax) * sens, dy = (r.by - r.ay) * sens;
    if (Math.abs(dx) + Math.abs(dy) < 1e-9) return e.cap;
    return (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
  }

  // sens : "haut", "bas" ou un numéro de niveau, parmi les passages proches. → true si la scène a changé de niveau.
  function changerNiveau(sens) {
    if (!_e) return false;
    const cibles = _ciblesProches();
    const c = sens === "haut" ? _voisin(cibles, true) : sens === "bas" ? _voisin(cibles, false)
      : cibles.filter(function (q) { return q.niveau === sens; })[0];
    return _allerNiveau(c || null);
  }

  // Outil de dessin armé (vue d'édition) : le toucher pose un sommet, rien d'autre (_poserSommet).
  // Toucher bref sur la scène, par priorité : panneau de POI (sa fiche de la carte, _ouvrirFiche, POI jonction
  // compris : boutons de passage, _passagesFiche), puis l'objet sous le doigt, structure, zone, tracé (sa fiche de
  // la carte, _ouvrirFicheObjet). Rien dessous : rien. Une greffe coupe tout (ctx.regler({ fiches: false })).
  // 🩸 Les panneaux de membres et de repères d'une extension sont aussi dans _e.panneaux (même fondu) : ils ne sont
  // pas des POI, `point` n'y est qu'un { nom } — pas de fiche, un toast court avec leur nom (le 🏁 de l'arrivée
  // aussi). Ils arrêtent quand même le toucher : sinon la fiche d'un POI ou d'un pilier caché derrière s'ouvrirait.
  // ⚠️ contrat (utils.js > _modeClicCarteActif) : un outil de la carte armé hors du dessin de la vue (armé en 2D,
  // ✏️ fermé, vue à hauteur d'yeux) n'ouvre aucune fiche non plus ; le toucher est consommé sans rien poser.
  function _toucher(cx, cy) {
    if (_e.survolToucheT && performance.now() - _e.survolToucheT < TAPE.ms + 200) return true;
    const e = _e, A = _ajusteur();
    // Insertion de sommets ouverte (＋ au sommet) : le toucher est un point, rien d'autre (ni fiche, ni outil).
    if (A && A.insertionEnCours() && _dessinPermis()) return _insererAuSol(cx, cy);
    if (_dessinActif()) return _poserSommet(cx, cy);
    if (_outilArme()) {
      _refusDessin(e.vue !== "plongee" ? "vue à hauteur d'yeux (le dessin se fait en Édition)"
        : "une greffe coupe le dessin (fiches: false)");
    }
    if (_permisGreffe("fiches") && _poserAuSol(cx, cy)) return true;
    if (window._modeClicCarteActif && window._modeClicCarteActif()) return true;
    if (!_permisGreffe("fiches") || !_rayonEcran(cx, cy)) return false;
    const hit = _panneauVise();
    if (hit && hit.object.userData.poi.genre !== "poi") {
      e.toucheNom = hit.object.userData.poi.nom;
      _toast(e.toucheNom, "success");
      return true;
    }
    if (hit) return _ouvrirFiche(hit.object.userData.poi.point);
    const plaque = _plaqueVisee();
    if (plaque) return _ouvrirFiche(plaque);
    // ⚠️ contrat (décision produit) : réglage ⚙️ coupé, structure, zone ou tracé touchés n'ouvrent rien (le POI, si).
    if (!_fichesObjets()) return false;
    const o = _objetAuPoint(_pointVise());
    return o ? _ouvrirFicheObjet(o) : false;
  }

  // ── Visée : ce qui est sous le doigt (fiches ; fonctions sans état, prêtes pour le dessin depuis la vue) ─────
  // ⚠️ contrat : les tuiles fusionnent la géométrie (un maillage par matériau, plus d'objet par structure). La visée
  // prend donc le POINT touché (rayon contre les maillages montrés : tuiles, sol, plafond) puis cherche l'objet par
  // la géométrie des données, en px plan : point dans le contour d'une structure ou d'une zone, distance à un tracé.
  // Même règle dans les trois rendus et dans les deux vues (seule la face touchée change), indépendante de la
  // façon dont les tuiles sont construites.

  // Rayon de la caméra par le point écran (cx, cy) → false si la vue n'a pas de taille.
  function _rayonEcran(cx, cy) {
    const e = _e, r = e.cv.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    e.rayon = e.rayon || new THREE.Raycaster();
    e.viseEcran = { x: cx - r.left, y: cy - r.top };
    e.rayon.setFromCamera(new THREE.Vector2((cx - r.left) / r.width * 2 - 1, -(cy - r.top) / r.height * 2 + 1),
      e.camera);
    return true;
  }

  function _montreDansScene(o) {
    for (let q = o; q; q = q.parent) if (!q.visible) return false;
    return true;
  }

  // Panneau (POI, membre, repère) le plus proche sur le rayon, ou null. Rien sous le rayon : l'icône réduite
  // (_iconeReduite, PANNEAU_REDUIT.px px, plus petite qu'un doigt) la plus proche du point touché à
  // PANNEAU_REDUIT.toucher px près, rendue sous la forme d'un résultat de rayon ({ object }).
  function _panneauVise() {
    const e = _e, sprites = [];
    e.panneaux.forEach(function (sp) { if (sp.parent && _montreDansScene(sp)) sprites.push(sp); });
    // Vignette photo (_majVignette) : même userData.poi que son panneau, le toucher ouvre la même fiche.
    const vg = e.vignette && e.vignette.sp;
    if (vg && vg.visible && vg.parent && vg.userData.poi) sprites.push(vg);
    const hit = sprites.length ? e.rayon.intersectObjects(sprites, false)[0] || null : null;
    if (hit || !e.viseEcran) return hit;
    let best = null, d = PANNEAU_REDUIT.toucher;
    sprites.forEach(function (sp) {
      const q = sp.userData.poi.icone && sp.userData.poi.ecran;
      const k = q ? Math.hypot(q.x - e.viseEcran.x, q.y - e.viseEcran.y) : Infinity;
      if (k <= d) { d = k; best = sp; }
    });
    return best ? { object: best } : null;
  }

  // Premier maillage montré sur le rayon → { x, y (px plan), h (m au-dessus du sol), dist (m), sol (bool) }, ou null
  // (rien, au-delà de la portée — en plongée, du fond du brouillard : la caméra est au recul —, ou plafond : on ne
  // vise pas le plafond).
  // 🩸 three.js teste aussi les objets masqués (visible n'arrête pas le raycast) : tuiles hors portée et plafond de la
  // vue plongeante sont écartés à la main.
  function _pointVise() {
    const e = _e, cibles = [];
    e.tuiles.forEach(function (t) { if (t.obj && t.obj.visible) cibles.push(t.obj); });
    [e.sol, e.plafond].forEach(function (m) { if (m && m.visible) cibles.push(m); });
    const hits = e.rayon.intersectObjects(cibles, true);
    const loin = e.vue === "plongee" ? Math.max(e.distance, e.scene.fog.far) : e.distance;
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i], o = h.object;
      // Voile du réglage « Niveaux en transparence » : copie d'un sol ou d'un plafond, jamais visé à sa place.
      if (!o.isMesh || o.userData.famille === "voile" || !_montreDansScene(o)) continue;
      if (h.distance > loin || o === e.plafond || o.userData.famille === "plafond") return null;
      return { x: h.point.x * e.sc, y: h.point.z * e.sc, h: h.point.y, dist: h.distance,
        sol: o === e.sol || o.userData.famille === "sol" };
    }
    return null;
  }

  // POI dont la plaque (au nom, sans panneau : _plaque) est sous le rayon, devant toute paroi, ou null.
  function _plaqueVisee() {
    const e = _e, cibles = [];
    (e.volPassages || []).forEach(function (v) {
      if (!v.obj || v.forme !== "plaque") return;
      v.obj.children.forEach(function (o) { if (o.userData.plaquePoint && _montreDansScene(o)) cibles.push(o); });
    });
    const h = cibles.length ? e.rayon.intersectObjects(cibles, false)[0] : null;
    if (!h) return null;
    const devant = _pointVise();
    return devant && devant.dist < h.distance - 0.05 ? null : h.object.userData.plaquePoint;
  }

  // Distance (px) de p au contour (fermé ou non) d'une liste de points.
  function _distContour(p, pts, ferme) {
    let d = Infinity;
    for (let i = 0; i + 1 < pts.length; i++) d = Math.min(d, window.ktaDistPointSegment(p, pts[i], pts[i + 1]));
    if (ferme && pts.length > 2) d = Math.min(d, window.ktaDistPointSegment(p, pts[pts.length - 1], pts[0]));
    return d;
  }

  // Objet dessiné au point visé v (_pointVise) → { famille ("structures" | "zones" | "roads"), obj, session } ou
  // null. Priorité : structure, zone, tracé ; à famille égale, le plus proche. Tolérances (m) : une face de structure
  // est touchée sur son contour (VISEE.face) ; zone et tracé gagnent VISEE.parMetre par mètre de distance (le doigt
  // couvre plus de sol au loin) ; un tracé en tube prend toute la largeur de sa galerie (parois comprises).
  const VISEE = { face: 0.08, zone: 0.1, trace: 0.35, parMetre: 0.02 };
  function _objetAuPoint(v) {
    const e = _e, d = e.vus;
    const geo = typeof window.ktaPointInPolygon === "function" && typeof window.ktaDistPointSegment === "function";
    if (!v || !d || !geo) return null;
    const sc = e.sc, p = { x: v.x, y: v.y }, loin = VISEE.parMetre * v.dist;
    const meilleur = function (liste, ecart) {
      let o = null, best = Infinity;
      for (let i = 0; i < liste.length; i++) {
        const q = liste[i];
        if (!q || !Array.isArray(q.points) || q.points.length < 2) continue;
        const k = ecart(q);
        if (k < best) { best = k; o = q; }
      }
      return o;
    };
    const s = meilleur(d.structures, function (q) {
      if (_estLigne(q.type)) {
        const ep = _epaisseurLigne(q.type) / 2;
        const k = _distContour(p, q.points, false) / sc - ep;
        return k <= VISEE.face ? Math.max(0, k) : Infinity;
      }
      if (q.points.length > 2 && window.ktaPointInPolygon(p, q.points)) return 0;
      const k = _distContour(p, q.points, true) / sc;
      return k <= VISEE.face ? k : Infinity;
    });
    if (s) return _objetVu("structures", s);
    const z = meilleur(d.zones, function (q) {
      if (q.points.length > 2 && window.ktaPointInPolygon(p, q.points)) return 0;
      const k = _distContour(p, q.points, true) / sc;
      return k <= VISEE.zone + loin ? k : Infinity;
    });
    if (z) return _objetVu("zones", z);
    const tube = e.galerie || e.mixte ? _demiLargeurGalerie(v.x / sc, v.y / sc) : 0;
    const r = meilleur(d.roads, function (q) {
      const k = _distContour(p, q.points, false) / sc;
      return k <= Math.max(tube, LARGEUR_TRACE / 2 + VISEE.trace) + loin ? k : Infinity;
    });
    return r ? _objetVu("roads", r) : null;
  }

  // Lecteurs d'une famille : [session, calques embarqués], lus à l'appel (modules chargés avant la vue).
  function _lecteurs(famille) {
    const n = { structures: ["getStructures", "getAllEmbeddedStructures"], zones: ["getZones", "getAllEmbeddedZones"],
      roads: ["getRoads", "getAllEmbeddedRoads"] }[famille];
    return n ? [window[n[0]], window[n[1]]] : [null, null];
  }

  function _objetVu(famille, o) {
    return { famille: famille, obj: o, session: _tab(_lecteurs(famille)[0]).indexOf(o) >= 0 };
  }

  // Ce qui est sous le point écran (cx, cy), sans rien ouvrir (checkup, dessin depuis la vue) → { genre ("poi" |
  // "panneau" | famille d'objet | null), nom, x, y (px plan du point touché), h (m), sol, uid, type, session } ou
  // null (rien sous le doigt).
  function viser(cx, cy) {
    const e = _e;
    if (!e || !_rayonEcran(cx, cy)) return null;
    const sp = _panneauVise();
    if (sp) {
      const q = sp.object.userData.poi, pt = q.point || {};
      return { genre: q.genre === "poi" ? "poi" : "panneau", nom: String(q.genre === "poi" ? pt.nom || pt.id || "" :
        q.nom || ""), uid: pt.uid || null };
    }
    const v = _pointVise();
    if (!v) return null;
    const o = _objetAuPoint(v);
    return { genre: o ? o.famille : null, x: v.x, y: v.y, h: v.h, sol: v.sol, uid: o ? o.obj.uid || null : null,
      type: o ? o.obj.type : null, session: o ? o.session : null };
  }

  // ── Dessin depuis la vue d'édition (plongée) ──────────────────────────────────────────────────────────
  // ⚠️ contrat (décision produit) : en vue d'édition seulement, et toujours là, la colonne (🔍) 🗺️ 📐 ✏️ 🛣️ ⬛ 🏛️
  // (boutons .leaflet-bar de la barre de droite 2D, dans son ordre, icône et état recopiés de son bouton :
  // _majBarreDessin). Chaque bouton ouvre le panneau de son groupe 2D (interface.js > ktaOuvrirOutils : mêmes types,
  // customs, ➕ et ✅) ; ✏️ (ajout de point, sans panneau) joue le geste de son bouton 2D. Rien ne se dessine
  // tant qu'aucun outil n'est armé ; armer un outil suffit : un toucher bref de la scène pose un sommet AVANT toute
  // fiche (_toucher). Le désarmer (son bouton, son panneau) suffit pour arrêter.
  // Le toucher rejoue le geste de la carte (_poserSommet : map.fire mousedown puis click, latlng du point touché) :
  // undo, uid, styles, fermeture et droits restent ceux des outils 2D, jamais copiés. Le niveau de l'objet est celui
  // de la 3D : APP_CONFIG.activeLevel le prend le temps du geste, puis est rendu. Objet en cours : aperçu léger au sol
  // (_majApercu) et aucune reconstruction de la scène (_majDonnees attend sa fin). Sortir de la vue d'édition, fermer
  // la vue ou Échap désarment (_desactiverTousLesModes de la carte : un objet non fini se traite comme en 2D). Une
  // greffe `fiches: false` coupe aussi le dessin (ni colonne, ni sommet).
  // 🩸 Les outils 2D lisent `e.latlng` seul ; ce qui dépend de la carte est donné par la vue. Fermeture d'une zone ou
  // d'une structure (décision produit) : toucher le rond doré du 1er sommet, DESSIN.premier m de rayon dessiné à
  // l'échelle (le point est alors ce sommet exact) ; en mètres et non en px d'écran, sinon le 4e coin d'un mur de
  // 0,4 m fermait la forme au recul par défaut (zoomer agrandit la cible). Le rayon est celui de la carte
  // (utils.js > KTA_FERMETURE_M, ktaToleranceFermeture) : une seule règle en 2D et en 3D. Aimantation des tracés
  // (road.js > _snapSurSommetProche) au même rayon d'écran que la 2D, converti à la profondeur du point touché
  // (`ktaTolerancePlan`).
  const DESSIN = { larg: 0.12, sommet: 0.16, premier: window.KTA_FERMETURE_M || 0.3, y: 0.09 };
  // Toucher bref de la scène (_toucher) : moins de TAPE.bouge px et de TAPE.ms entre l'appui et le lâcher.
  // 🩸 Durée lue sur `ev.timeStamp` (instant du geste), jamais sur performance.now() au traitement : vue dézoomée,
  // une image de la scène peut prendre des centaines de ms et un clic de 150 ms arrivait « tenu 500 ms » (refusé).
  const TAPE = { bouge: 8, ms: 500 };
  // Toucher refusé alors qu'un outil est armé : une ligne de console qui dit pourquoi (diagnostic sur le terrain, le
  // geste semblait « ne rien faire »). Rien sans outil armé : la scène se touche aussi pour tourner et zoomer.
  function _refusDessin(raison) {
    if (!_e || !_e.dessin || !_outilArme()) return;
    _e.dessin.refus = raison;
    console.log("[Vue3D] toucher refusé : " + raison);
  }
  const DESSIN_AVALER = 700;          // ms : toucher qui ferme le panneau d'un groupe, avalé (comme sur la carte)
  // Ordre de la barre de droite 2D ; ✏️ « edition » = l'ajout de point (bouton seul, sans panneau : editor.js).
  const GROUPES_DESSIN = ["mesure", "edition", "traces", "zones", "structures"];
  const CAT_DESSIN = { structures: "structures", zones: "zones", roads: "traces" };
  const COULEUR_MESURE = "#ff0000";   // la mesure de la carte (measure.js : red), pas une couleur de la charte

  // Colonne (dans la vue, posée par _monterDom), en vue d'édition seulement, sous la rangée du haut : ▾ / ◂ la replie
  // (retenu sur l'appareil, LS_OUTILS_PLIE), 🗺️ plan au sol, 🧭 menu Tracker de la carte, puis un bouton par groupe.
  // 🔍 est dans la rangée du haut dans les deux vues (_majRechercheHaut, décision produit), sauf pendant une greffe qui
  // coupe les fiches (_rechercheDispo). Sans la barre de droite 2D (interface.js absent), pas de colonne.
  function _monterOutils(ov) {
    const e = _e;
    e.dessin = { permis: false, sig: null, apSig: null, apercu: null, etiquettes: [], poses: 0, msPoses: [],
      fermetures: 0, finT: 0, msFin: null, avaleJusqua: 0, renduBascule: null, barre: null, planSol: false,
      sol: null, suivi: null };
    e.ajuste = null;
    e.ajusteMenu = null;
    e.ajustements = { armes: 0, annules: 0, ajoute: 0, deplace: 0, supprime: 0, refus: 0, menu: 0, rien: 0,
      insertion: 0, insere: 0, insertionFin: 0, coupe: 0 };
    if (!window._groupes) return;
    const barre = document.createElement("div");
    barre.className = "leaflet-bar leaflet-control kta-v3d-outils";
    barre.setAttribute("role", "toolbar");
    barre.setAttribute("aria-label", _t("vue3d.dessin.barre"));
    barre.hidden = true;
    const lien = function (action, groupe) {
      const a = document.createElement("a");
      a.href = "#";
      a.className = "kta-group-toggle";
      a.setAttribute("role", "button");
      a.dataset.v3d = action;
      if (groupe) a.dataset.groupe = groupe;
      barre.appendChild(a);
      return a;
    };
    const d = e.dessin;
    // ▾ / ◂ En tête : replie la colonne comme le bouton de la barre 2D (refonteInterface.js > _creerBoutonReduction),
    // le mode en cours continue ; ici retenu sur l'appareil (décision produit).
    d.boutonPlier = lien("outilsPlier");
    d.boutonPlier.classList.add("kta-v3d-outils-plier");
    // Plan au sol (_majPlanSol) : interrupteur, au-dessus des outils (décision produit).
    d.boutonSol = lien("planSol");
    d.boutonSol.innerHTML = _ico("map");
    d.boutonSol.title = _t("vue3d.dessin.planSol");
    d.boutonSol.setAttribute("aria-label", _t("vue3d.dessin.planSol"));
    d.boutonSol.setAttribute("aria-pressed", "false");
    d.boutonSol.hidden = true;
    // 🧭 Menu Tracker de la carte, entre 🗺️ et 📐 (décision produit) : le même, complet (_ouvrirTracker).
    d.boutonTracker = lien("tracker");
    d.boutonTracker.hidden = true;
    d.outils = GROUPES_DESSIN.map(function (g) { const b = lien("outil", g); b.hidden = true; return b; });
    ov.appendChild(barre);
    d.barre = barre;
    _plierOutils(_lireOutilsPlie());
  }

  const LS_OUTILS_PLIE = "myktamap_v3d_outils_plie_v1";
  function _lireOutilsPlie() {
    try { return localStorage.getItem(LS_OUTILS_PLIE) === "1"; } catch (err) { return false; }
  }

  // Colonne repliée : seul ▾ / ◂ reste ; un panneau de groupe ouvert se ferme (il se rouvrirait au dépliage).
  function _plierOutils(plie, retenir) {
    const d = _e && _e.dessin;
    if (!d || !d.barre) return;
    d.barre.classList.toggle("kta-v3d-outils-plie", plie);
    d.boutonPlier.textContent = plie ? "◂" : "▾";
    const titre = _t(plie ? "ui.refonte.btn_sidebar_expand" : "ui.refonte.btn_sidebar_collapse");
    d.boutonPlier.title = titre;
    d.boutonPlier.setAttribute("aria-label", titre);
    d.boutonPlier.setAttribute("aria-pressed", plie ? "true" : "false");
    if (plie && typeof window.ktaOutilsOuverts === "function" && window.ktaOutilsOuverts()) window.ktaFermerOutils();
    if (retenir) {
      try { localStorage.setItem(LS_OUTILS_PLIE, plie ? "1" : "0"); } catch (err) { /* stockage refusé : non retenu */ }
    }
  }

  // 🧭 Le menu Tracker de la carte, par son bouton de la barre 2D. Une tuile qui agit sur la carte (`data-carte`,
  // interface.js > _creerTuileTracker) ferme d'abord la vue 3D ; les autres (suivi, itinéraire, guidage, verrou,
  // survol de l'itinéraire : celui de la vue, lancerSurvol) agissent dans la vue (décision produit).
  function _ouvrirTracker() {
    const g = window._groupes && window._groupes.tracker;
    if (!g || !g.btnPrincipal) return false;
    if (typeof window.ktaOutilsOuverts === "function" && window.ktaOutilsOuverts()) window.ktaFermerOutils();
    g.btnPrincipal.click();
    const ov = document.querySelector(".kta-tracker-modal-overlay");
    if (ov) {
      ov.addEventListener("click", function (ev) {
        const t = ev.target.closest && ev.target.closest(".kta-tracker-modal-tile[data-carte]");
        if (t && _e) fermer();
      }, true);
    }
    return !!ov;
  }

  function _outilArme() {
    if (window.modeEdition) return { famille: "points", type: "poi" };
    if (window.modeStructure) return { famille: "structures", type: window.modeStructure };
    if (window.modeZone) return { famille: "zones", type: window.modeZone };
    if (window.modeRoad) return { famille: "roads", type: window.modeRoad };
    if (window.modeMesure) {
      return { famille: "mesure", type: typeof window.getMeasureMode === "function" ? window.getMeasureMode() : "distance" };
    }
    return null;
  }

  function _dessinPermis() { return !!_e && !!_e.dessin && _e.vue === "plongee" && _permisGreffe("fiches"); }
  function _dessinActif() { return _dessinPermis() && !!_outilArme(); }

  function _enCours(f) { try { return typeof f === "function" ? f() || null : null; } catch (err) { return null; } }
  function _objetEnCours(famille) {
    return _enCours({ structures: window.getCurrentStructure, zones: window.getCurrentZone,
      roads: window.getCurrentRoad }[famille]);
  }
  // Objet commencé en vue d'édition : la scène attend sa fin (_majDonnees) et ne le montre pas encore (_collecter).
  function _traceEnCours() {
    return _dessinPermis() && !!(_objetEnCours("structures") || _objetEnCours("zones") || _objetEnCours("roads"));
  }
  function _horsTrace(o) {
    return !_dessinPermis() || (o !== _objetEnCours("structures") && o !== _objetEnCours("zones") &&
      o !== _objetEnCours("roads"));
  }

  // Dessin qui cesse d'être permis (vue d'édition quittée, greffe `fiches: false`) : l'outil s'éteint. ⚠️ contrat :
  // sur ce passage seulement ; un outil armé en 2D puis la vue ouverte à hauteur d'yeux reste armé (le toucher est
  // consommé sans fiche, _toucher).
  function _suivrePermisDessin() {
    const d = _e && _e.dessin;
    if (!d) return;
    const permis = _dessinPermis();
    if (d.permis && !permis) _desarmerDessin();
    if (d.permis !== permis) d.sig = null;
    d.permis = permis;
  }

  // Outil éteint comme sur la carte (interface.js > _desactiverTousLesModes : bouton, mode, objet non fini validé ou
  // abandonné) ; panneau d'un groupe fermé.
  function _desarmerDessin() {
    if (typeof window.ktaOutilsOuverts === "function" && window.ktaOutilsOuverts()) window.ktaFermerOutils();
    if (_outilArme() && typeof window._desactiverTousLesModes === "function") window._desactiverTousLesModes();
  }

  // Boutons des groupes = ceux de la barre de droite 2D : icône (pastille du type armé comprise), titre, mode actif
  // et lecture seule lus sur eux, jamais recalculés.
  function _majBarreDessin() {
    const e = _e, d = e.dessin;
    if (!d || !d.barre) return;
    const permis = _dessinPermis();
    d.barre.hidden = !permis;
    const ouvert = typeof window.ktaOutilsOuverts === "function" ? window.ktaOutilsOuverts() : null;
    d.outils.forEach(function (b) {
      const g = window._groupes && window._groupes[b.dataset.groupe], src = g && g.btnPrincipal;
      b.hidden = !src || !permis;
      if (!src) return;
      if (b.innerHTML !== src.innerHTML) b.innerHTML = src.innerHTML;
      if (b.title !== src.title) { b.title = src.title; b.setAttribute("aria-label", src.title); }
      b.classList.toggle("kta-group-mode-actif", src.classList.contains("kta-group-mode-actif"));
      b.classList.toggle("kta-outil-lecture-seule", src.classList.contains("kta-outil-lecture-seule"));
      b.classList.toggle("kta-group-open", ouvert === b.dataset.groupe);
    });
    const trk = window._groupes && window._groupes.tracker && window._groupes.tracker.btnPrincipal;
    d.boutonTracker.hidden = !trk || !permis;
    if (trk) {
      if (d.boutonTracker.innerHTML !== trk.innerHTML) d.boutonTracker.innerHTML = trk.innerHTML;
      if (d.boutonTracker.title !== trk.title) {
        d.boutonTracker.title = trk.title;
        d.boutonTracker.setAttribute("aria-label", trk.title);
      }
      d.boutonTracker.classList.toggle("kta-group-mode-actif", trk.classList.contains("kta-group-mode-actif"));
    }
    d.boutonSol.hidden = !permis;
    d.boutonSol.classList.toggle("kta-actif", !!d.planSol);
    d.boutonSol.setAttribute("aria-pressed", d.planSol ? "true" : "false");
  }

  // À chaque image, sur signature : barre suivie (outil armé ou éteint par le panneau, une annulation, une modale),
  // outil éteint si le dessin n'est plus permis, rendu galerie quitté pour une structure, aperçu refait.
  // 🔍 de la rangée du haut, dans les deux vues (décision produit), si la recherche est permise (pas pendant une greffe
  // qui coupe les fiches).
  function _majRechercheHaut() {
    const e = _e, b = e && e.boutonRechercheHaut;
    if (!b) return;
    const cache = !_rechercheDispo();
    if (b.hidden !== cache) b.hidden = cache;
    // ⭐ comme 🔍 (un favori s'ouvre comme un résultat) ; ↶ avec la colonne d'outils (vue d'édition).
    const f = e.boutonFavoris, h = e.boutonHistorique;
    const cacheF = !window.Favoris || cache, cacheH = !window.HistoryManager || !_dessinPermis();
    const change = (f && f.hidden !== cacheF) || (h && h.hidden !== cacheH);
    if (f && f.hidden !== cacheF) f.hidden = cacheF;
    if (h && h.hidden !== cacheH) h.hidden = cacheH;
    if (change) _majRangeeSerree();
    if (e.menuHaut && e.menuHaut.bouton.hidden) _fermerMenuHaut();
  }

  // (décision produit) La rangée du haut tient sur une ligne. Au téléphone en vue d'édition (↶ en plus), elle touchait
  // la pastille suivi / libre : l'écart entre ses boutons passe alors à 2 px (kta-v3d-haut-serre), seulement si elle
  // ne tient pas. Encore trop large (↶, ⭐ et « Survoler » ensemble) : ses boutons rétrécissent juste assez pour
  // tenir à droite de la pastille, jamais sous RANGEE_MIN px. Mesuré quand un bouton apparaît ou disparaît, et au
  // redimensionnement.
  const RANGEE_MIN = 30;
  function _majRangeeSerree() {
    const e = _e, haut = e && e.boutonRechercheHaut && e.boutonRechercheHaut.parentNode;
    if (!haut || !e.indicMode) return;
    haut.classList.remove("kta-v3d-haut-serre");
    haut.style.removeProperty("--kta-v3d-taille");
    const vus = Array.prototype.filter.call(haut.children, function (b) { return !b.hidden && b.offsetWidth > 0; });
    if (!vus.length) return;
    const gauche = Math.min.apply(null, vus.map(function (b) { return b.getBoundingClientRect().left; }));
    const ip = e.indicMode.getBoundingClientRect();
    const touche = ip.width > 0 && gauche < ip.right + 2 && haut.getBoundingClientRect().top < ip.bottom;
    const lignes = new Set(vus.map(function (b) { return Math.round(b.getBoundingClientRect().top); })).size;
    if (!touche && lignes <= 1) return;
    haut.classList.add("kta-v3d-haut-serre");
    const r = haut.getBoundingClientRect(), n = vus.length, plein = vus[0].offsetWidth;
    const ecart = parseFloat(getComputedStyle(haut).columnGap) || 0;
    const place = r.right - (ip.width > 0 && r.top < ip.bottom ? ip.right + 4 : 10);
    const cote = Math.floor((place - ecart * (n - 1)) / n);
    if (cote < plein) haut.style.setProperty("--kta-v3d-taille", Math.max(RANGEE_MIN, cote) + "px");
  }

  // ── Menus de la rangée du haut (⭐, ↶) : un seul ouvert, sous son bouton, jamais avec la tuile ⚙️ ──
  function _fermerMenuHaut() {
    const e = _e, m = e && e.menuHaut;
    if (!m) return false;
    m.el.remove();
    m.bouton.setAttribute("aria-expanded", "false");
    e.menuHaut = null;
    return true;
  }

  function _ouvrirMenuHaut(quel) {
    const e = _e;
    if (!e) return false;
    const bouton = quel === "favoris" ? e.boutonFavoris : e.boutonHistorique;
    const deja = !!e.menuHaut && e.menuHaut.quel === quel;
    _fermerMenuHaut();
    if (deja || !bouton || bouton.hidden) return false;
    _basculerReglages(false);
    const el = document.createElement("div");
    el.className = "kta-v3d-menu-haut";
    el.setAttribute("role", "menu");
    el.setAttribute("aria-label", bouton.title);
    e.ov.appendChild(el);
    e.menuHaut = { quel: quel, el: el, bouton: bouton };
    bouton.setAttribute("aria-expanded", "true");
    _remplirMenuHaut();
    // Sous le bouton, aligné sur son bord gauche, sans sortir de la vue à droite.
    const r = bouton.getBoundingClientRect(), o = e.ov.getBoundingClientRect();
    el.style.top = Math.round(r.bottom - o.top + 6) + "px";
    el.style.left = Math.round(Math.max(10, Math.min(r.left - o.left, o.width - el.offsetWidth - 10))) + "px";
    return true;
  }

  function _remplirMenuHaut() {
    const e = _e, m = e && e.menuHaut;
    if (!m) return;
    m.el.textContent = "";
    const ligne = function (action, ico, texte, titre) {
      const b = _bouton(m.el, "kta-v3d-menu-ligne", texte, titre || texte, action, ico);
      b.setAttribute("role", "menuitem");
      return b;
    };
    if (m.quel === "historique") {
      const H = window.HistoryManager;
      ligne("annuler", "undo-2", _t("vue3d.annuler"), _t("ui.subaction.undo")).disabled = !(H && H.canUndo());
      ligne("retablir", "redo-2", _t("vue3d.retablir"), _t("ui.subaction.redo")).disabled = !(H && H.canRedo());
      return;
    }
    const favs = window.Favoris ? window.Favoris.getAll() : [];
    if (!favs.length) {
      const v = document.createElement("p");
      v.className = "kta-v3d-menu-vide";
      v.textContent = _t("ui.favoris.empty");
      m.el.appendChild(v);
      return;
    }
    favs.forEach(function (f, i) {
      const b = ligne("favori", null, f.nom || f.pointId || "?");
      b.dataset.favori = String(i);
      const url = typeof window.getIconUrlForPoint === "function" ? window.getIconUrlForPoint({ tags: [f.tag] }) : null;
      if (url) {
        const img = document.createElement("img");
        img.src = url; img.alt = ""; img.className = "kta-v3d-menu-icone";
        b.insertBefore(img, b.firstChild);
      }
    });
  }

  // ↶ / ↷ : l'historique de la carte (historyManager.js) ; le menu reste ouvert pour enchaîner.
  function _historique(sens) {
    const H = window.HistoryManager;
    if (!H) return false;
    const peut = sens === "annuler" ? H.canUndo() : H.canRedo();
    if (!peut) {
      _toast(_t(sens === "annuler" ? "ui.toast.nothingUndo" : "ui.toast.nothingRedo"), "info");
    } else if (sens === "annuler") H.undo(); else H.redo();
    _remplirMenuHaut();
    if (_e) _e.sale = true;
    return peut;
  }

  // Favori choisi : comme un résultat 🔍 (allerA), sur le point retrouvé par son uid (sinon nom et coordonnées) ;
  // introuvable, sur sa place enregistrée.
  function _allerFavori(i) {
    const f = window.Favoris && window.Favoris.getAll()[i];
    _fermerMenuHaut();
    if (!f || !_e) return false;
    if (!_permisGreffe("fiches")) { _toast(_t("vue3d.rechercheGreffe"), "info"); return false; }
    const pts = _tab(window.getEditorPoints).concat(_tab(window.getAllEmbeddedPoints));
    const p = pts.filter(function (q) {
      if (f.pointUid && q.uid) return q.uid === f.pointUid;
      return String(q.id || q.name || "") === String(f.pointId || "") && q.x === f.x && q.y === f.y;
    })[0];
    const item = p || { id: f.pointId || f.nom || "", name: f.nom || "", x: f.x, y: f.y, tags: f.tag ? [f.tag] : [] };
    return allerA({ kind: "point", item: item, layerId: f.layerId || null });
  }

  function _majDessin() {
    const e = _e, d = e.dessin;
    _majRechercheHaut();
    if (!d || !d.barre) return;
    _suivrePermisDessin();
    if (!_dessinPermis()) {
      _ajusterAnnuler();
      _ajusterFermerMenu();
      const A = _ajusteur();
      if (A && A.insertionEnCours()) A.terminerInsertion();
    } else _placerMenuAjuster();
    const G = window._groupes || {}, o = _outilArme();
    const trk = window._groupes && window._groupes.tracker && window._groupes.tracker.btnPrincipal;
    let sig = (_dessinPermis() ? "1" : "0") + (d.planSol ? "1" : "0") + e.niveau +
      (trk ? trk.className + trk.innerHTML : "") +
      (o ? o.famille + ":" + o.type : "") + "|" +
      (typeof window.ktaOutilsOuverts === "function" ? window.ktaOutilsOuverts() || "" : "");
    GROUPES_DESSIN.forEach(function (g) {
      const b = G[g] && G[g].btnPrincipal;
      if (b) sig += "|" + b.className + b.innerHTML;
    });
    if (sig !== d.sig) {
      d.sig = sig;
      _majBarreDessin();
      // ⚠️ contrat (décision produit) : le rendu galerie ne dessine aucune structure ; armer un outil de structure y
      // passe en mixte (retenu par plan, comme un toucher du bouton), un toast le dit : on voit ce qu'on dessine.
      if (_dessinPermis() && o && o.famille === "structures" && e.rendu === "galerie") {
        basculerRendu("mixte");
        d.renduBascule = "mixte";
        _toast(_t("vue3d.dessin.renduMixte"), "success");
      }
    }
    // Objet fini autrement que par un toucher (✅ du panneau, annulation) : la reconstruction qui suit est locale.
    const cur = o && o.famille !== "mesure" ? _objetEnCours(o.famille) : null;
    if (d.suivi && d.suivi !== cur) _noterFin(d.suivi);
    d.suivi = cur;
    _majApercu(false);
    _majPlanSol();
    _majBandeauMesure();
  }

  // Bandeau fixe de la mesure 📐 (outil de mesure armé) : les lignes du libellé de la carte (measure.js >
  // _afficherMesureValeur : distance totale, surface, ou l'invite du mode actif), mêmes clés et mêmes formats
  // (formatDistance à 2 décimales, formatSurface à 1), relues à chaque sommet. Caché outil désarmé.
  function _majBandeauMesure() {
    const e = _e, b = e.bandeauMesure;
    if (!b) return;
    const o = _outilArme(), lignes = [];
    if (_dessinActif() && o && o.famille === "mesure") {
      const mD = _tab(window.getMeasurePoints), mS = _tab(window.getMeasurePointsSurface);
      if (mD.length && typeof window.calculDistance === "function" && typeof window.formatDistance === "function") {
        lignes.push(["distance", "ruler", _t("measure.label.distance",
          { val: window.formatDistance(window.calculDistance(), 2) })]);
      }
      if (mS.length && typeof window.calculSurface === "function") {
        const m2 = window.calculSurface();
        lignes.push(["surface", "square-dashed", _t("measure.label.surface", { val: typeof window.formatSurface === "function"
          ? window.formatSurface(m2, 1) : Math.round(m2) + " m²" })]);
      }
      if (!lignes.length) {
        lignes.push([o.type, o.type === "surface" ? "square-dashed" : "ruler",
          _t(o.type === "surface" ? "measure.hint.surface" : "measure.hint.distance")]);
      }
    }
    const sig = lignes.map(function (l) { return l.join("|"); }).join(";") + "|" + (o ? o.type : "");
    if (sig === e.mesureSig) return;
    e.mesureSig = sig;
    b.textContent = "";
    lignes.forEach(function (l) {
      const ligne = document.createElement("div");
      ligne.className = "kta-v3d-mesure-ligne" + (o && l[0] === o.type ? " kta-v3d-mesure-active" : "");
      _poserIcone(ligne, l[1], l[2]);
      b.appendChild(ligne);
    });
    b.hidden = !lignes.length;
  }

  // Groupe touché dans la barre : son panneau 2D, ancré au bouton ; retouché, fermé. Groupe grisé (lecture seule) :
  // le refus de la carte (ktaEditionRefusee le dit), rien d'ouvert.
  function _ouvrirOutil(groupe, ancre) {
    const g = window._groupes && window._groupes[groupe];
    if (!g || typeof window.ktaOuvrirOutils !== "function") return false;
    if (g.btnPrincipal.classList.contains("kta-outil-lecture-seule") &&
        typeof window.ktaEditionRefusee === "function" && window.ktaEditionRefusee()) return false;
    _e.dessin.sig = null;
    // Bouton seul (✏️ ajout de point) : son geste de la barre 2D, qui arme ou désarme (un seul outil armé).
    if (!g.useFlyout && !g.useModal && !(g.sousActionsConfig && g.sousActionsConfig.length)) {
      if (window.ktaOutilsOuverts()) window.ktaFermerOutils();
      g.btnPrincipal.click();
      return true;
    }
    if (window.ktaOutilsOuverts() === groupe) { window.ktaFermerOutils(); return false; }
    window.ktaOuvrirOutils(groupe, { ancre: ancre });
    return true;
  }

  // Point du sol sous le doigt (rayon posé par _rayonEcran) : le plan du sol y = 0, toujours → { x, y (px plan), dist
  // (m) } ou null (rayon vers le ciel).
  // ⚠️ contrat (décision produit) : jamais la surface d'un objet. Le dessus d'un pilier, le haut d'une paroi de tube ou
  // d'un mur touchés donnaient un sommet décalé du doigt d'autant que l'objet est haut (jusqu'à 1,3 m mesuré en vue
  // inclinée), alors que l'aperçu et le plan au sol se dessinent au sol, sous le doigt : on pose où l'on voit le trait.
  // Le plan est mathématique, aucun maillage requis : hors galerie (rendu Galerie, fond noir), au-delà du carré de sol
  // ou de la portée, le point visé se pose quand même.
  // ⚠️ contrat (décision produit) : un sol visé hors de l'image du plan (vue dézoomée : le bas ou un coin de l'écran
  // déborde) est refusé avec un toast, jamais ramené sur le bord (le sommet partait sans prévenir jusqu'à 100 m du
  // doigt). Plan sans dimensions connues : tout passe.
  function _dansPlan(v) {
    const W = window.PLAN_CONFIG && window.PLAN_CONFIG.plan ? Number(window.PLAN_CONFIG.plan.imageWidth) : 0;
    const H = window.APP_CONFIG ? Number(window.APP_CONFIG.imageHeight) : 0;
    return !(W > 0 && (v.x < 0 || v.x > W)) && !(H > 0 && (v.y < 0 || v.y > H));
  }

  function _pointSol() {
    const e = _e;
    const q = e.rayon.ray.intersectPlane(e.planSol0 || (e.planSol0 = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)),
      new THREE.Vector3());
    if (!q) return null;
    return { x: q.x * e.sc, y: q.z * e.sc, dist: q.distanceTo(e.camera.position) };
  }

  // Rayon d'aimantation des tracés de la carte (APP_CONFIG.snapDrawPx, px d'écran ; `pxVoulu` à la place s'il est donné)
  // à la profondeur `dist` (m) → px plan.
  function _tolerancePlan(dist, pxVoulu) {
    const e = _e, cfg = window.APP_CONFIG || {}, r = e.cv.getBoundingClientRect();
    const px = pxVoulu > 0 ? pxVoulu : Number.isFinite(cfg.snapDrawPx) && cfg.snapDrawPx > 0 ? cfg.snapDrawPx : 14;
    if (!r.height) return undefined;
    return px * 2 * dist * Math.tan(e.camera.fov * Math.PI / 360) / r.height * e.sc;
  }

  // Un toucher, outil armé : le geste de la carte au point du sol touché (voir l'en-tête de la section). Le toucher qui
  // ferme le panneau d'un groupe est avalé (comme la carte : interface.js > _onDocClickFlyout).
  function _poserSommet(cx, cy) {
    const e = _e, d = e.dessin, o = _outilArme();
    if (performance.now() < d.avaleJusqua) {
      _refusDessin("toucher avalé : il refermait le panneau de l'outil (" + DESSIN_AVALER + " ms)");
      return true;
    }
    if (!o || !window.map || typeof window.convertCoord !== "function" || !_rayonEcran(cx, cy)) {
      _refusDessin(!o ? "aucun outil armé" : !window.map ? "carte absente" : "canvas de taille nulle");
      return false;
    }
    const v = _pointSol();
    if (!v) {
      _refusDessin("aucun sol sous le pointeur (rayon vers le ciel)");
      _toast(_t("vue3d.dessin.horizon"), "info");
      return false;
    }
    if (!_dansPlan(v)) {
      _refusDessin("sol visé hors de l'image du plan");
      _toast(_t("vue3d.dessin.horsPlan"), "info");
      return false;
    }
    let x = v.x, y = v.y;
    const cur = _objetEnCours(o.famille);
    const poly = !!cur && (o.famille === "zones" || (o.famille === "structures" && !_estLigne(cur.type)));
    if (poly && cur.points.length >= 3) {
      const p0 = cur.points[0];
      if (Math.hypot(x - p0.x, y - p0.y) <= DESSIN.premier * e.sc) { x = p0.x; y = p0.y; }
    }
    const cfg = window.APP_CONFIG || {}, avant = cfg.activeLevel, niv = e.niveau;
    const ev = { latlng: L.latLng(window.convertCoord(x, y)), ktaVue3D: true, ktaTolerancePlan: _tolerancePlan(v.dist) };
    const t0 = performance.now();
    if (cfg.multiLevel === true && Number.isInteger(niv)) cfg.activeLevel = niv;
    try {
      window.map.fire("mousedown", ev);
      window.map.fire("click", ev);
    } catch (err) {
      console.warn("[Vue3D] sommet non posé :", err && err.message);
    } finally {
      cfg.activeLevel = avant;
    }
    d.poses++;
    d.refus = null;
    d.msPoses.push(performance.now() - t0);
    if (d.msPoses.length > 50) d.msPoses.shift();
    // Objet fini (re-toucher du 1er sommet) : la scène est refaite à l'image suivante, sans attendre la fin de rafale.
    d.suivi = _objetEnCours(o.famille);
    if (cur && !d.suivi) {
      _noterFin(cur);
      d.fermetures++;
      d.finT = performance.now();
      d.msFin = null;
      if (e.donnees.signal) e.donnees.premier = e.donnees.signal - RAFALE.max;
    }
    _majApercu(true);
    e.sale = true;
    return true;
  }

  // ── Ajuster une forme depuis la vue d'édition : appui long, les gestes et les règles de la carte ────────────────
  // ⚠️ contrat (décision produit) : une seule prise pour la carte et la vue (ajusterSommets.js > KtaAjusterSommets.plan :
  // familles, droits, minimum et toast, aimantation, une entrée ⏪, un rendu au lâcher). La vue ne mène que le geste :
  // appui long (APPUI_MS) sur un sommet ou au milieu d'un côté de ce qu'elle montre (son niveau, ses filtres : e.vus ;
  // la mesure toujours), au sol sous le point d'APPUI (_pointSol), sinon au maillage touché (le dessus d'un pilier :
  // _pointVise), RAYON_PX px d'écran convertis à la profondeur ;
  // puis glisser (aperçu au sol, ronds dorés, aucune reconstruction : la scène est refaite au lâcher) ou, sans bouger,
  // 🗑️ au sommet. Un outil de dessin armé passe avant (sauf 📐 pour la mesure), comme sur la carte.
  // 🩸 Caméra : plus de BOUGE_PX avant l'appui long = un pan (l'appui est oublié, le pan part à TAPE.bouge) ; armé, le
  // doigt ne tient plus que le sommet (ni pan, ni cap) ; un 2e doigt, une sortie de la vue d'édition ou Échap annulent
  // sans rien écrire.
  function _ajusteur() {
    const A = window.KtaAjusterSommets;
    return A && A.plan && typeof A.plan.saisir === "function" ? A : null;
  }
  function _garderVu(famille, o) {
    if (famille === "mesure") return true;
    const v = _e.vus && _e.vus[famille];
    if (!v) return false;
    // 🩸 Objets remplacés par des copies au contenu identique (annuler puis rétablir, relecture) : l'empreinte n'a pas
    // changé, la scène n'est pas refaite et e.vus garde les anciens objets (_memeObjet).
    return !!_retrouver(v, o);
  }

  // Appui d'un seul pointeur sur la scène (vue d'édition) : un sommet ou un milieu visé → l'appui long est attendu.
  function _ajusterAppui(ev) {
    const e = _e, A = _ajusteur();
    if (!A || e.ajuste || !_dessinPermis() || !_rayonEcran(ev.clientX, ev.clientY)) return false;
    const v = _pointSol();
    let c = v ? A.plan.saisir(v.x, v.y, _tolerancePlan(v.dist, A.RAYON_PX), _garderVu) : null;
    // 🩸 Un sommet se vise là où on le VOIT : le coin du dessus d'un pilier, à plus de RAYON_PX au-dessus de son pied à
    // l'écran en vue d'édition (pied caché ou loin) ; rien au sol, l'appui partait en pan (la souris, précise, vise ce
    // coin). Rien au sol : le point du maillage touché (_pointVise) est essayé. Le glisser reste mené au sol (depart =
    // v) : le sommet garde son écart au pointeur, sans saut.
    if (!c && v) {
      const m = _pointVise();
      if (m && !m.sol) c = A.plan.saisir(m.x, m.y, _tolerancePlan(m.dist, A.RAYON_PX), _garderVu);
    }
    if (!c) return false;
    e.ajuste = { id: ev.pointerId, cx: ev.clientX, cy: ev.clientY, depart: v, dist: v.dist, c: c, arme: false,
      bouge: false, n: 0, timer: setTimeout(_ajusterArmer, A.APPUI_MS) };
    return true;
  }

  function _ajusterArmer() {
    const e = _e, g = e && e.ajuste, A = _ajusteur();
    if (!g) return;
    g.timer = 0;
    const f = A && _dessinPermis() ? A.plan.forme(g.c) : null;
    if (!f) { _ajusterAnnuler(); return; }
    g.arme = true;
    g.pts = f.pts; g.idx = f.idx; g.ferme = f.ferme; g.avant = f.pts.slice();
    g.decalage = { x: f.pts[f.idx].x - g.depart.x, y: f.pts[f.idx].y - g.depart.y };
    e.ajustements.armes++;
    if (window.kta_vibrate && typeof window.kta_vibrate.light === "function") window.kta_vibrate.light();
    e.sale = true;
  }

  // Pointeur bougé → true s'il appartient à l'ajustement (la caméra ne le reçoit pas).
  function _ajusterBouge(ev) {
    const e = _e, g = e.ajuste, A = _ajusteur();
    if (!g || ev.pointerId !== g.id || !A) return false;
    const d = Math.hypot(ev.clientX - g.cx, ev.clientY - g.cy);
    if (!g.arme) {
      if (d > A.BOUGE_PX) { _ajusterAnnuler(); return false; }
      return true;
    }
    if (!g.bouge && d > A.GLISSE_PX) g.bouge = true;
    if (g.bouge && _rayonEcran(ev.clientX, ev.clientY)) {
      const v = _pointSol();
      if (v) {
        g.pts[g.idx] = { x: v.x + g.decalage.x, y: v.y + g.decalage.y };
        g.dist = v.dist;
        g.n++;
      }
    }
    return true;
  }

  // Pointeur levé → true si c'était un ajustement armé (le lâcher n'est pas un toucher).
  function _ajusterLacher(ev) {
    const e = _e, g = e.ajuste, A = _ajusteur();
    if (!g || ev.pointerId !== g.id) return false;
    if (!g.arme || !A) { _ajusterFin(); return false; }
    const p = g.bouge || g.c.genre === "milieu" ? g.pts[g.idx] : null;
    const r = A.plan.lacher(g.c, p, p ? _tolerancePlan(g.dist) : undefined);
    e.ajustements[r] = (e.ajustements[r] || 0) + 1;
    if (r === "menu" || r === "refus") _ajusterMenu(g, r === "refus");
    else if (r === "ajoute" || r === "deplace") _ajusterRefaire(g.avant.concat(g.pts));
    _ajusterFin();
    return true;
  }

  function _ajusterFin() {
    const e = _e, g = e && e.ajuste;
    if (!g) return;
    clearTimeout(g.timer);
    e.ajuste = null;
    e.sale = true;
  }
  function _ajusterAnnuler() {
    const e = _e, A = _ajusteur();
    if (!e || !e.ajuste) return false;
    if (A) A.plan.annule();
    e.ajustements.annules++;
    _ajusterFin();
    return true;
  }

  // Forme écrite : scène refaite à l'image suivante (sans attendre la fin de la rafale), sur l'emprise de l'avant et
  // de l'après seulement (_noterFin). La mesure n'est que dans l'aperçu : sa signature suffit.
  function _ajusterRefaire(pts) {
    const e = _e;
    _noterFin({ points: pts });
    if (e.donnees.signal) e.donnees.premier = e.donnees.signal - RAFALE.max;
    e.sale = true;
  }

  // ＋, ✂️ et 🗑️ au sommet (les boutons de la carte : ajusterSommets.js > htmlMenu ; pas de 🗑️ sous le minimum, ✂️
  // sur un sommet coupable), suivis à l'écran ; ils se retirent seuls (MENU_MS), au toucher suivant hors d'eux (avalé
  // sur la scène) ou par Échap.
  function _ajusterMenu(g, sansSuppr) {
    const e = _e, A = _ajusteur();
    _ajusterFermerMenu();
    if (!A) return;
    const boite = document.createElement("div");
    const V3D = { inserer: "ajusterInserer", couper: "ajusterCouper", supprimer: "ajusterSuppr" };
    boite.innerHTML = A.htmlMenu(function (action) {
      return ' data-v3d="' + V3D[action] + '"';
    }, sansSuppr, !!(A.plan.coupable && A.plan.coupable(g.c)));
    const b = boite.firstChild;
    b.classList.add("kta-v3d-ajuster-menu");
    e.ov.appendChild(b);
    e.ajusteMenu = { b: b, c: g.c, pts: g.avant, p: g.pts[g.idx],
      timer: setTimeout(_ajusterFermerMenu, A ? A.MENU_MS : 6000) };
    _placerMenuAjuster();
    e.sale = true;
  }
  function _placerMenuAjuster() {
    const e = _e, m = e.ajusteMenu;
    if (!m) return;
    const s = _ecran({ x: m.p.x / e.sc, y: DESSIN.y, z: m.p.y / e.sc }), r = e.ov.getBoundingClientRect();
    const x = Math.round(s.x - r.left - m.b.offsetWidth / 2) + "px", y = Math.round(s.y - r.top - 58) + "px";
    if (m.b.style.left !== x) m.b.style.left = x;
    if (m.b.style.top !== y) m.b.style.top = y;
    m.b.hidden = !s.devant;
  }
  function _ajusterFermerMenu() {
    const e = _e, m = e && e.ajusteMenu;
    if (!m) return false;
    clearTimeout(m.timer);
    if (m.b.parentNode) m.b.parentNode.removeChild(m.b);
    e.ajusteMenu = null;
    e.sale = true;
    return true;
  }
  // ＋ : l'insertion part de ce sommet ; chaque toucher au sol pose ensuite un point (_toucher → _insererAuSol).
  function _ajusterInserer() {
    const e = _e, m = e.ajusteMenu, A = _ajusteur();
    if (!m) return;
    _ajusterFermerMenu();
    if (A && A.plan.inserer(m.c)) e.ajustements.insertion++;
  }
  // Un toucher pendant l'insertion : le point du sol sous le doigt (refusé hors du plan), aimanté, et la fin au
  // sommet suivant, par les règles de la carte ; la scène est refaite sur l'emprise de la forme.
  function _insererAuSol(cx, cy) {
    const e = _e, A = _ajusteur();
    if (!A || !_rayonEcran(cx, cy)) return false;
    const v = _pointSol();
    if (!v) { _toast(_t("vue3d.dessin.horizon"), "info"); return true; }
    if (!_dansPlan(v)) { _toast(_t("vue3d.dessin.horsPlan"), "info"); return true; }
    const x = v.x, y = v.y;
    const r = A.plan.poser({ x: x, y: y }, _tolerancePlan(v.dist), _tolerancePlan(v.dist, A.RAYON_PX));
    e.ajustements[r === "ajoute" ? "insere" : r === "fin" ? "insertionFin" : "rien"]++;
    const ins = r === "ajoute" ? A.insertion() : null;
    if (ins) _ajusterRefaire(ins.pts);
    e.sale = true;
    return true;
  }
  // ✂️ : la forme coupée à ce sommet (règles de la carte : ajusterSommets.js > _couper) ; scène refaite sur son emprise.
  function _ajusterCouper() {
    const e = _e, m = e.ajusteMenu, A = _ajusteur();
    if (!m) return;
    _ajusterFermerMenu();
    if (A && A.plan.couper && A.plan.couper(m.c)) {
      e.ajustements.coupe++;
      _ajusterRefaire(m.pts);
    }
  }
  function _ajusterSupprimer() {
    const e = _e, m = e.ajusteMenu, A = _ajusteur();
    if (!m) return;
    _ajusterFermerMenu();
    if (A && A.plan.supprimer(m.c)) {
      e.ajustements.supprime++;
      _ajusterRefaire(m.pts);
    }
  }

  // ── Aperçu au sol : objet en cours (ruban et sommets, 1er sommet cerclé pour fermer) et mesures de la carte (ruban
  // rouge, total en panneau). Une géométrie de quelques triangles, refaite sur signature : jamais la scène.
  function _apercuSig() {
    const e = _e, o = _outilArme(), parts = [e.niveau, o ? o.famille + o.type : ""];
    const cur = o && o.famille !== "mesure" ? _objetEnCours(o.famille) : null;
    const pts = function (l) {
      const n = l ? l.length : 0;
      parts.push(n);
      if (n) parts.push(l[0].x, l[0].y, l[n - 1].x, l[n - 1].y);
    };
    pts(cur && cur.points);
    // Mesures : tous les sommets comptent (une annulation ⏪ remet en place un sommet du milieu ajusté sur la carte).
    [_tab(window.getMeasurePoints), _tab(window.getMeasurePointsSurface)].forEach(function (l) {
      let somme = 0;
      for (let i = 0; i < l.length; i++) somme += l[i].x * (i + 1) + l[i].y * (i + 2);
      parts.push(l.length, somme);
    });
    // Ajustement armé (chaque déplacement compte) ou 🗑️ proposé : ronds dorés de la forme touchée.
    const g = e.ajuste && e.ajuste.arme ? e.ajuste : null;
    parts.push(g ? "a" + g.n + ":" + g.idx : "", e.ajusteMenu ? "m" : "");
    // Insertion ouverte : ses ronds suivent chaque point posé ou annulé.
    const A = _ajusteur(), ins = A && A.insertionEnCours() ? A.insertion() : null;
    parts.push(ins ? "i" + ins.pts.length + ":" + ins.ancre : "");
    return parts.join(",");
  }

  function _libererApercu() {
    const e = _e, d = e.dessin;
    if (d.apercu) { e.scene.remove(d.apercu); d.apercu.geometry.dispose(); d.apercu = null; }
    d.etiquettes.forEach(function (sp) {
      if (sp.parent) sp.parent.remove(sp);
      e.panneaux.delete(sp);
      if (sp.material.map) sp.material.map.dispose();
      sp.material.dispose();
    });
    d.etiquettes = [];
  }

  function _majApercu(force) {
    const e = _e, d = e.dessin;
    if (!d || !e.scene) return;
    const sig = _apercuSig();
    if (!force && sig === d.apSig) return;
    d.apSig = sig;
    _libererApercu();
    const sc = e.sc, lot = new Lot(), o = _outilArme(), coul = _jetonsSombres();
    const disque = function (p, r, col) {
      const cx = p.x / sc, cz = p.y / sc, n = 16;
      for (let k = 0; k < n; k++) {
        const a0 = 2 * Math.PI * k / n, a1 = 2 * Math.PI * (k + 1) / n;
        lot.tri([cx, DESSIN.y, cz], [cx + Math.cos(a0) * r, DESSIN.y, cz + Math.sin(a0) * r],
          [cx + Math.cos(a1) * r, DESSIN.y, cz + Math.sin(a1) * r], [0, 1, 0], col);
      }
    };
    const ligne = function (pts, ferme, col) {
      for (let i = 0; i + 1 < pts.length; i++) _ruban(lot, pts[i], pts[i + 1], sc, DESSIN.larg, DESSIN.y, col);
      if (ferme && pts.length > 2) _ruban(lot, pts[pts.length - 1], pts[0], sc, DESSIN.larg, DESSIN.y, col);
    };
    const accent = new THREE.Color();
    try { accent.setStyle(coul.accent); } catch (err) { accent.set(0xf4c542); }
    const cur = o && o.famille !== "mesure" ? _objetEnCours(o.famille) : null;
    if (cur && Array.isArray(cur.points) && cur.points.length) {
      const champ = o.famille === "roads" || _estLigne(cur.type) ? "color" : "fillColor";
      const col = _couleur(CAT_DESSIN[o.famille], cur.type, champ);
      ligne(cur.points, false, col);
      const poly = o.famille === "zones" || (o.famille === "structures" && !_estLigne(cur.type));
      if (poly && cur.points.length >= 3) disque(cur.points[0], DESSIN.premier, accent);
      cur.points.forEach(function (p) { disque(p, DESSIN.sommet, col); });
    }
    const rouge = new THREE.Color(COULEUR_MESURE);
    const mD = _tab(window.getMeasurePoints), mS = _tab(window.getMeasurePointsSurface);
    ligne(mD, false, rouge);
    ligne(mS, true, rouge);
    // ⚠️ contrat (décision produit) : un rond doré à chaque sommet de la mesure, comme sur la carte (measure.js >
    // _majSommetsMesure) : on voit qu'il se déplace. Les autres formes n'en portent que pendant leur ajustement.
    mD.concat(mS).forEach(function (p) { disque(p, DESSIN.sommet, accent); });
    const g = e.ajuste && e.ajuste.arme ? e.ajuste : null, mm = e.ajusteMenu;
    if (g) {
      ligne(g.pts, g.ferme, accent);
      g.pts.forEach(function (p, i) { disque(p, i === g.idx ? DESSIN.sommet * 1.6 : DESSIN.sommet, accent); });
    } else if (mm) {
      mm.pts.forEach(function (p) { disque(p, DESSIN.sommet, accent); });
      disque(mm.p, DESSIN.sommet * 1.6, accent);
    }
    // Insertion ouverte : ronds dorés de la forme, le dernier point posé (l'ancre) plus gros.
    const A = _ajusteur(), ins = !g && !mm && A && A.insertionEnCours() ? A.insertion() : null;
    if (ins) {
      ins.pts.forEach(function (p, i) { disque(p, i === ins.ancre ? DESSIN.sommet * 1.6 : DESSIN.sommet, accent); });
    }
    const formeN = g ? g.pts.length : mm ? mm.pts.length : ins ? ins.pts.length : 0;
    d.ronds = { mesure: mD.length + mS.length, forme: formeN };
    const geo = lot.geometrie();
    if (geo) {
      if (!e.mats.apercu) {
        e.mats.apercu = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, depthTest: false,
          depthWrite: false, transparent: true, side: THREE.DoubleSide });
      }
      d.apercu = new THREE.Mesh(geo, e.mats.apercu);
      d.apercu.renderOrder = 20;
      d.apercu.matrixAutoUpdate = false;
      e.scene.add(d.apercu);
    }
    // Totaux de la carte (measure.js > calculDistance / calculSurface), libellés de la carte, au dernier point ;
    // longueur de chaque segment et angle à chaque sommet : les libellés que la carte a posés (ktaMesureLibelles),
    // lus tels quels. Lettres jamais sous PANNEAU_LETTRE_MIN px (_majPanneaux).
    const etiquette = function (texte, p, bord, y) {
      const sp = _panneau({ nom: texte }, [p.x / sc, p.y / sc], { sansIcone: true, bord: bord || COULEUR_MESURE,
        genre: "mesure", y: y || 0.6 });
      e.scene.add(sp);
      d.etiquettes.push(sp);
    };
    if (mD.length > 1 && typeof window.ktaMesureLibelles === "function") {
      window.ktaMesureLibelles().forEach(function (l) {
        if (l.texte) etiquette(l.texte, l, l.genre === "angle" ? coul.neutre : COULEUR_MESURE, 0.3);
      });
    }
    if (mD.length > 1 && typeof window.calculDistance === "function" && typeof window.formatDistance === "function") {
      etiquette("📐 " + _t("measure.label.distance", { val: window.formatDistance(window.calculDistance(), 2) }),
        mD[mD.length - 1]);
    }
    if (mS.length > 2 && typeof window.calculSurface === "function") {
      const m2 = window.calculSurface();
      const txt = typeof window.formatSurface === "function" ? window.formatSurface(m2, 1) : Math.round(m2) + " m²";
      etiquette("♦️ " + _t("measure.label.surface", { val: txt }), mS[mS.length - 1]);
    }
    e.sale = true;
  }

  // ── Plan au sol (🗺️ de la colonne d'outils, vue d'édition) : l'image du plan sous la scène, pour dessiner dessus ──
  // ⚠️ contrat (décision produit) : interrupteur de la colonne, coupé par défaut, gardé tant que la vue est ouverte.
  // DEUX textures carrées, posées à une place fixe et redessinées quand on s'en écarte d'un quart (place ou emprise) :
  // la PROCHE, nette, suit le cadrage seul (_cotePlanProche : le recul, jamais la portée) ; la LOINTAINE, grossière,
  // dessinée dessous, couvre ce qui se voit au-delà (_empriseLoin : le rayon vu case 🛡️ cochée, tout le plan case
  // décochée — elle n'est alors peinte qu'une fois par niveau). 🩸 Une seule texture ne peut pas être nette de près et
  // aller jusqu'à l'horizon : étendue à la portée « Tout le plan » elle tombait à moins d'un pixel par mètre, tenue au
  // cadrage elle laissait le sol nu au-delà de ~70 m en vue rasante.
  // ⚠️ contrat (mémoire bornée) : côté en pixels plafonné par l'appareil (`px` proche, `pxLoin` lointaine : doigt,
  // pointeur fin) et par le plan lui-même — `surEch` fois sa densité (APP_CONFIG.scale), au-delà la texture n'apporte
  // rien : un plan peu dense coûte moins qu'avec une seule texture. Lointaine : `loinMax` m de côté au plus (plan
  // plus grand : elle suit la place, comme la proche).
  // Source : les images que la carte a déjà (overlays du fond, direct ou tuiles V1 : leur <img> chargé) ; plan tuilé
  // V2 : tiling.js > ktaDessinerRegionTuiles (tuiles du ZIP en mémoire ou du cache, au niveau le moins détaillé qui
  // suffit : fin pour la proche, grossier pour la lointaine). Rien n'est téléchargé de plus.
  // ⚠️ contrat (décision produit) : offert à TOUS les niveaux. Un niveau ≠ 0 qui a ses calques image (Générateur,
  // `imageLayers[].level`, map.js > window._ktaImageOverlays) montre ceux-là, calés comme sur la carte ; sinon le plan
  // de base. Un calque jamais posé sur la carte (niveau masqué en 2D) est lu depuis son URL, déjà servie au plan.
  // 🩸 Posé 6 mm au-dessus du sol et départagé par la profondeur seule, le plan perdait contre le sol sous WebKit (le
  // grain calcaire restait seul à l'écran : précision de profondeur trop courte à 18 m de recul). ⚠️ contrat : il se
  // dessine juste après le sol (ORDRE_SOL < `ordreLoin` < `ordre` < tout le reste), sans test ni écriture de
  // profondeur, troué par les bouches des passages comme lui ; tout ce qui vient ensuite (tracés, zones, structures)
  // passe dessus par la profondeur du sol. Sans profondeur, camera.far (la diagonale du plan, case 🛡️ décochée) ne
  // lui coûte aucune précision.
  // 🩸 Sous WebKit sans anticrénelage (écran dense : iPhone), la première image qui montre une texture tout juste tirée
  // d'un canvas la montre absente ou noire, les suivantes sont justes ; or la vue ne redessine qu'au mouvement : le plan
  // restait invisible, vue immobile. `reprises` : images redessinées d'office après chaque nouvelle texture.
  const PLAN_SOL = { pxFin: 2048, pxDoigt: 1024, pxLoinFin: 1024, pxLoinDoigt: 512, pxMin: 256, surEch: 2, y: 0,
    ecart: 0.25, ordre: -0.45, ordreLoin: -0.5, reprises: 2, parRecul: 1.3, demiMin: 12, loinMax: 1200 };
  const COUCHES_SOL = ["sol", "solLoin"];   // états dans e.dessin : texture proche, texture lointaine

  // Calques image propres au niveau de la vue (le niveau 0 garde le plan de base : ses calques sont des surcouches).
  function _calquesNiveauSol() {
    const n = _e.niveau;
    if (!Number.isInteger(n) || n === 0) return [];
    return (window._ktaImageOverlays || []).filter(function (c) { return c && c.overlay && c.level === n; });
  }

  // <img> d'un overlay : celui de la carte s'il est chargé, sinon une copie lue depuis son URL (gardée sur l'overlay).
  function _imageOverlay(ov) {
    const pret = function (i) { return i && i.complete && i.naturalWidth > 0; };
    const vu = ov._rawImage || ov._image;
    if (pret(vu)) return Promise.resolve(vu);
    if (!ov._url) return Promise.resolve(null);
    if (!ov._ktaImgSol) {
      ov._ktaImgSol = new Promise(function (res) {
        const img = new Image();
        img.onload = function () { res(img); };
        img.onerror = function () { ov._ktaImgSol = null; res(null); };
        img.src = ov._url;
      });
    }
    return ov._ktaImgSol;
  }

  // Calques du niveau dessinés dans la texture : bornes du plan, ou parallélogramme d'un calque calé (3 coins Leaflet
  // du plugin Rotated → transformation affine de l'image).
  function _dessinerCalquesSol(ctx, calques, region, echelle, H) {
    return Promise.all(calques.map(function (c) { return _imageOverlay(c.overlay); })).then(function (imgs) {
      let n = 0;
      imgs.forEach(function (img, i) {
        if (!img) return;
        const ov = calques[i].overlay, w = img.naturalWidth, h = img.naturalHeight;
        const P = function (ll) { return { x: (ll.lng - region.x) * echelle, y: (H - ll.lat - region.y) * echelle }; };
        if (ov._topLeft && ov._topRight && ov._bottomLeft) {
          const tl = P(ov._topLeft), tr = P(ov._topRight), bl = P(ov._bottomLeft);
          ctx.setTransform((tr.x - tl.x) / w, (tr.y - tl.y) / w, (bl.x - tl.x) / h, (bl.y - tl.y) / h, tl.x, tl.y);
          ctx.drawImage(img, 0, 0);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
        } else {
          const b = ov.getBounds(), a = P(b.getNorthWest()), z = P(b.getSouthEast());
          ctx.drawImage(img, a.x, a.y, z.x - a.x, z.y - a.y);
        }
        n++;
      });
      return { ok: n > 0, calques: n };
    });
  }

  function _basculerPlanSol(oui) {
    const e = _e, d = e && e.dessin;
    if (!d) return false;
    d.planSol = oui === undefined ? !d.planSol : !!oui;
    if (!d.planSol) _libererPlansSol();
    _majSolActif();
    d.sig = null;
    e.sale = true;
    return d.planSol;
  }

  // Texture `cle` du plan au sol ("sol" | "solLoin") libérée ; une peinture en cours est abandonnée (jeton).
  function _libererPlanSol(cle) {
    const e = _e, d = e.dessin, s = d && d[cle];
    if (!s) return;
    s.jeton++;
    if (s.mesh) { e.scene.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh.material.dispose(); }
    if (s.tex) s.tex.dispose();
    d[cle] = { jeton: s.jeton };
    e.sale = true;
  }

  function _libererPlansSol() { COUCHES_SOL.forEach(_libererPlanSol); }

  // Overlays du fond posés par la carte (tiling.js : direct, tuiles V1) dont l'image est chargée.
  function _imagesFond() {
    const out = [];
    const prendre = function (ov) {
      const img = ov && ov._image;
      if (img && img.complete && img.naturalWidth && typeof ov.getBounds === "function") out.push({ img: img, b: ov.getBounds() });
    };
    (window._ktaBaseLayers || []).forEach(prendre);
    (window._baseTiles || []).forEach(function (t) { prendre(t && t.overlay); });
    return out;
  }

  // Rayon (m) que la texture lointaine couvre case 🛡️ cochée (_empriseLoin) : celui de _rayonVue, portée plafonnée à
  // celle de la case (e.porteeVoulue, bornée à PORTEE.max).
  function _rayonPlanSol() {
    const e = _e, d = Math.min(e.distance, e.porteeVoulue || PORTEE.defaut);
    return e.vue === "plongee" ? Math.max(d * 1.4, e.recul * SOL_PAR_RECUL) : d;
  }

  // Côté (m) de la texture proche : ce que le cadrage montre de près, PLAN_SOL.parRecul fois le recul de part et
  // d'autre du point visé (tout l'écran vu d'aplomb), jamais moins de PLAN_SOL.demiMin m.
  // ⚠️ contrat (décision produit, checkup-plan-sol-portee.js) : ni la portée ni la case 🛡️ n'y entrent.
  function _cotePlanProche() {
    return 2 * Math.max(PLAN_SOL.parRecul * _e.recul, PLAN_SOL.demiMin);
  }

  // Emprise de la texture lointaine → { cx, cz, cote (m), fixe }. Case 🛡️ cochée : le carré de sol vu
  // (2,4 × _rayonPlanSol), autour de la place. Décochée (« Tout le plan ») : le carré qui contient l'image du plan,
  // à sa place une fois pour toutes (`fixe`) ; plan plus grand que PLAN_SOL.loinMax : ce côté, autour de la place.
  function _empriseLoin(c) {
    const e = _e, C = window.APP_CONFIG || {};
    if (_limitee()) return { cx: c.x, cz: c.z, cote: 2.4 * _rayonPlanSol(), fixe: false };
    const w = (C.imageWidth || 0) / e.sc, h = (C.imageHeight || 0) / e.sc, plan = Math.max(w, h);
    if (!(plan > 0) || plan > PLAN_SOL.loinMax) return { cx: c.x, cz: c.z, cote: PLAN_SOL.loinMax, fixe: false };
    return { cx: w / 2, cz: h / 2, cote: plan, fixe: true };
  }

  // Côté (px) d'une texture qui couvre `cote` m : PLAN_SOL.surEch fois la densité du plan, bornée par `max`.
  function _pxPlanSol(cote, max) {
    const e = _e, lim = Math.min(max, e.renderer.capabilities.maxTextureSize || 2048);
    return Math.max(Math.min(PLAN_SOL.pxMin, lim), Math.min(lim, Math.ceil(cote * e.sc * PLAN_SOL.surEch)));
  }

  // À chaque image (_majDessin) : plan au sol voulu et permis → chaque texture (re)faite si sa place, son emprise ou
  // le niveau ont changé. Vue immobile : rien.
  function _majPlanSol() {
    const e = _e, d = e.dessin;
    const voulu = d.planSol && _dessinPermis();
    if (!voulu) { if (COUCHES_SOL.some(function (k) { return d[k] && d[k].mesh; })) _libererPlansSol(); return; }
    const c = _centreScene(), L = _empriseLoin(c);
    [{ cle: "sol", cx: c.x, cz: c.z, cote: _cotePlanProche(), fixe: false },
      { cle: "solLoin", cx: L.cx, cz: L.cz, cote: L.cote, fixe: L.fixe }].forEach(function (q) {
      const s = d[q.cle] || (d[q.cle] = { jeton: 0 });
      if (s.enCours) return;
      if (s.reprises > 0) { s.reprises--; e.sale = true; }
      const place = q.fixe ? Math.hypot(q.cx - s.cx, q.cz - s.cz) < 1e-6
        : Math.hypot(q.cx - s.cx, q.cz - s.cz) < s.cote * PLAN_SOL.ecart;
      if (s.mesh && s.niveau === e.niveau && place && Math.abs(q.cote - s.cote) < s.cote * PLAN_SOL.ecart) return;
      _dessinerPlanSol(q);
    });
  }

  // Texture `q.cle` ("sol" : proche ; "solLoin" : lointaine) peinte sur le carré de `q.cote` m centré en
  // (q.cx, q.cz), puis posée à son ordre de rendu.
  function _dessinerPlanSol(q) {
    const e = _e, d = e.dessin, s = d[q.cle], jeton = ++s.jeton, sc = e.sc, cx = q.cx, cz = q.cz, cote = q.cote;
    const fin = !!(window.matchMedia && window.matchMedia("(pointer: fine)").matches), loin = q.cle === "solLoin";
    const N = _pxPlanSol(cote, loin ? (fin ? PLAN_SOL.pxLoinFin : PLAN_SOL.pxLoinDoigt)
      : fin ? PLAN_SOL.pxFin : PLAN_SOL.pxDoigt);
    const cv = document.createElement("canvas");
    cv.width = cv.height = N;
    const ctx = cv.getContext("2d");
    // 🩸 Plan à canal alpha (PNG / WebP transparents) : le matériau est opaque, donc l'alpha de la texture est ignoré et
    // WebKit montrait la couleur cachée des pixels transparents (mosaïque multicolore). Fond opaque d'abord, celui de
    // la carte 2D (--kta-fond).
    ctx.fillStyle = _jetonsSombres().fond;
    ctx.fillRect(0, 0, N, N);
    // Région en px plan (origine en haut à gauche de l'image, comme les données) ; echelle = px de texture par px plan.
    const region = { x: (cx - cote / 2) * sc, y: (cz - cote / 2) * sc, w: cote * sc, h: cote * sc };
    const echelle = N / region.w, H = window.APP_CONFIG.imageHeight;
    s.enCours = true;
    const t0 = performance.now();
    const pc = window.PLAN_CONFIG, niveau = e.niveau, calques = _calquesNiveauSol();
    const v2 = !calques.length &&
      !!(pc && pc.plan && pc.plan.tiledV2 && pc.tiling && typeof window.ktaDessinerRegionTuiles === "function");
    const fait = calques.length ? _dessinerCalquesSol(ctx, calques, region, echelle, H)
      : v2 ? Promise.resolve(window.ktaDessinerRegionTuiles(ctx, pc, region, echelle, { aligner: true }))
      : Promise.resolve().then(function () {
        _imagesFond().forEach(function (f) {
          // Bornes Leaflet (lat = H − y) → rectangle plan, puis rectangle de la texture.
          const x0 = f.b.getWest(), x1 = f.b.getEast(), y0 = H - f.b.getNorth(), y1 = H - f.b.getSouth();
          ctx.drawImage(f.img, (x0 - region.x) * echelle, (y0 - region.y) * echelle, (x1 - x0) * echelle,
            (y1 - y0) * echelle);
        });
        return { ok: true };
      });
    return fait.catch(function (err) {
      console.warn("[Vue3D] plan au sol :", err && err.message);
      return { ok: false };
    }).then(function (r) {
      if (!_e || _e !== e || s.jeton !== jeton) return;
      s.enCours = false;
      if (s.mesh) { e.scene.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh.material.dispose(); }
      if (s.tex) s.tex.dispose();
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(4, e.renderer.capabilities.getMaxAnisotropy());
      const geo = new THREE.PlaneGeometry(cote, cote);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshLambertMaterial({ map: tex, depthTest: false, depthWrite: false,
        stencilWrite: true, stencilRef: 1, stencilFuncMask: 1, stencilFunc: THREE.NotEqualStencilFunc });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cx, PLAN_SOL.y, cz);
      mesh.renderOrder = loin ? PLAN_SOL.ordreLoin : PLAN_SOL.ordre;
      mesh.userData.famille = loin ? "planSolLoin" : "planSol";
      e.scene.add(mesh);
      Object.assign(s, { mesh: mesh, tex: tex, cx: cx, cz: cz, cote: cote, px: N, ok: !!(r && r.ok),
        v2: v2, niveau: niveau, calques: (r && r.calques) || 0, tuiles: r && r.tuiles, z: r ? r.z : undefined,
        fixe: !!q.fixe, ms: performance.now() - t0, faits: (s.faits || 0) + 1,
        reprises: PLAN_SOL.reprises });
      e.sale = true;
    });
  }

  // État du dessin (checkup) : barre, outil armé, sommets posés et leur coût (ms, geste de la carte compris), objet
  // fini et délai jusqu'à la scène refaite, aperçu (triangles) et étiquettes de mesure.
  function _etatDessin() {
    const e = _e, d = e.dessin;
    if (!d) return null;
    const o = _outilArme();
    // barre : les outils de dessin montrés ; colonne : la colonne elle-même (🔍 seul à hauteur d'yeux).
    const colonne = !!d.barre && !d.barre.hidden;
    return { barre: colonne && _dessinPermis(), colonne: colonne, actif: _dessinActif(), outil: o,
      boutons: d.outils ? d.outils.filter(function (b) { return !b.hidden; }).map(function (b) {
        return b.dataset.groupe; }) : [],
      poses: d.poses, msPoses: d.msPoses.slice(), fermetures: d.fermetures, msFin: d.msFin, refus: d.refus || null,
      apercu: d.apercu ? d.apercu.geometry.attributes.position.count / 3 : 0,
      etiquettes: d.etiquettes.map(function (sp) { return sp.userData.poi.nom; }), renduBascule: d.renduBascule,
      tuilesReprises: e.tuilesReprises || 0, textures: e.renderer.info.memory.textures,
      ajuste: e.ajuste ? { arme: e.ajuste.arme, bouge: e.ajuste.bouge, genre: e.ajuste.c.genre, famille: e.ajuste.c.f,
        pts: e.ajuste.pts ? e.ajuste.pts.length : 0 } : null,
      ajusteMenu: e.ajusteMenu ? { visible: !e.ajusteMenu.b.hidden, ecran: e.ajusteMenu.b.getBoundingClientRect() }
        : null,
      ajustements: Object.assign({}, e.ajustements), ronds: Object.assign({}, d.ronds || {}),
      planSol: _etatPlanSol(d.sol) || { voulu: !!d.planSol }, planSolLoin: _etatPlanSol(d.solLoin) };
  }

  // Relevé d'une texture du plan au sol (checkup), null si elle n'est pas posée. `octets` : ses pixels (RVBA), sans
  // les niveaux de réduction que la carte graphique en tire (un tiers de plus).
  function _etatPlanSol(s) {
    if (!s || !s.mesh) return null;
    return { px: s.px, cote: +s.cote.toFixed(1), ok: s.ok, v2: s.v2, tuiles: s.tuiles || null, z: s.z,
      ms: Math.round(s.ms), faits: s.faits, niveau: s.niveau, calques: s.calques, fixe: !!s.fixe,
      centre: [+s.cx.toFixed(2), +s.cz.toFixed(2)], octets: s.px * s.px * 4 };
  }

  // Objet fini depuis la vue : la reconstruction qui suit ne refait que les tuiles qu'il peut toucher (_reprendreTuiles).
  function _noterFin(o) {
    const e = _e, pts = o && Array.isArray(o.points) ? o.points : [];
    if (!pts.length) return;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    pts.forEach(function (p) {
      x0 = Math.min(x0, p.x / e.sc); x1 = Math.max(x1, p.x / e.sc);
      z0 = Math.min(z0, p.y / e.sc); z1 = Math.max(z1, p.y / e.sc);
    });
    const r = e.reprise;
    e.reprise = r ? { x0: Math.min(r.x0, x0), z0: Math.min(r.z0, z0), x1: Math.max(r.x1, x1), z1: Math.max(r.z1, z1),
      t: performance.now() } : { x0: x0, z0: z0, x1: x1, z1: z1, t: performance.now() };
  }

  // ⚠️ contrat : une tuile garde sa géométrie si elle a le même contenu (mêmes objets, segments, pièces : nombres
  // égaux) et que son emprise reste à plus de REPRISE_M de l'objet fini. Pourquoi cette marge : un pilier ouvre les
  // côtés des tubes à moins de 3 m (galerieEmprise.js > SEUIL_CHAMBRE_M), décide la règle d'une zone ou d'un POI à
  // 3 m (mixte) et attire un POI qui tombe dedans ; au-delà, rien de ce qu'une tuile dessine n'en dépend. Niveau ou
  // rendu changé entre-temps : tout est refait. 🩸 Les compteurs de construction (etat : rubans, halos, faces) ne
  // comptent alors que les tuiles refaites.
  const REPRISE_M = 4;
  function _reprendreTuiles(anciennes, b, memeScene) {
    const e = _e;
    let reprises = 0;
    const loin = function (t) {
      return t.x1 < b.x0 - REPRISE_M || t.x0 > b.x1 + REPRISE_M || t.z1 < b.z0 - REPRISE_M || t.z0 > b.z1 + REPRISE_M;
    };
    const meme = function (a, t) {
      return a.s.length === t.s.length && a.z.length === t.z.length && a.r.length === t.r.length &&
        a.p.length === t.p.length && a.g.length === t.g.length && a.a.length === t.a.length &&
        a.x0 === t.x0 && a.z0 === t.z0 && a.x1 === t.x1 && a.z1 === t.z1;
    };
    if (memeScene) {
      e.tuiles.forEach(function (t, k) {
        const a = anciennes.get(k);
        if (!a || !a.obj || !loin(t) || !loin(a) || !meme(a, t)) return;
        t.obj = a.obj; t.parois = a.parois; a.obj = null;
        reprises++;
      });
    }
    anciennes.forEach(_libererTuile);
    e.tuilesReprises = reprises;
  }

  // Fermeture de la vue : outil éteint (comme en 2D), aperçu libéré.
  function _quitterDessin() {
    const e = _e, d = e && e.dessin;
    if (!d) return;
    _ajusterAnnuler();
    _ajusterFermerMenu();
    _desarmerDessin();
    d.permis = false;
    if (e.scene) { _libererApercu(); _libererPlansSol(); }
  }

  // ── Guidage de l'itinéraire : bandeau et chevrons (js/itiGuidage.js, aucun calcul de chemin ici) ──────────

  function _itineraire() {
    if (!_permisGreffe("itineraire")) return null;
    const r = _tab(window.getRoads).filter(function (x) { return x && x.type === "itinerary" && !x._preview; })[0];
    return r && Array.isArray(r.points) && r.points.length >= 2 ? r : null;
  }

  // ⚠️ contrat (décision produit) : 🪧 Guidage montré dans ⚙️ suffit ; le bandeau 2D réglé sur « Jamais » (croix,
  // bouton de la barre) n'éteint pas la 3D, et la 3D ne touche pas ce réglage. En suivi, la consigne RÉELLE du
  // guidage (ItiGuidage.etat(), comme l'écran XL, avec ses boutons d'écart) quand le bandeau 2D parle, sinon un
  // APERÇU depuis la position du tracker ; en libre, un APERÇU depuis la position 3D (ItiGuidage.apercu, qui ne
  // touche pas l'état du guidage ; son `masque` ne vaut que pour la 2D). → { bandeau, chevrons } : consigne à
  // montrer (null = rien) et abscisses { s, sCible } (px le long du trajet) des chevrons. Guidage coupé dans ⚙️
  // (_guidageMontre) : ni bandeau ni chevrons, sauf un guidage d'urgence, toujours montré (comme en 2D).
  // Écart de la place libre au trajet (m, Infinity sans tronçon à son niveau ; null hors libre) : `e.ecartLibre`, lu
  // par _recalerLibre, mesuré par le même aperçu, même guidage coupé (le recalcul vise l'itinéraire, pas le bandeau).
  function _lireGuidage() {
    const e = _e, G = window.ItiGuidage;
    e.ecartLibre = null;
    if (!G || !_itineraire()) {
      e.apS = undefined;
      return { bandeau: null, chevrons: null };
    }
    let reel = null;
    if (e.mode === "suivi" && typeof G.etat === "function") {
      reel = G.etat();
      if (!reel || !reel.visible) reel = null;
    }
    let ap = null;
    if (!reel && typeof G.apercu === "function") {
      const tr = e.mode === "suivi" && typeof window.getTrackingPosition === "function"
        ? window.getTrackingPosition() : null;
      // Survol vu d'en haut : la consigne se lit depuis la flèche, pas depuis la place (elle n'avance pas).
      const fleche = e.survol && e.survol.haut ? e.survol.pos : null;
      const depuis = fleche || (tr && Number.isFinite(tr.x) && Number.isFinite(tr.y) ? tr : e.pos);
      // Survol : son abscisse fait foi (trajet qui repasse au même endroit).
      ap = G.apercu(depuis, { cap: e.cap, sPrec: e.survol ? e.survol.s : e.apS,
        niveau: e.niveau === null ? undefined : e.niveau });
      if (!ap || !ap.visible) ap = null;
    }
    e.apS = ap ? ap.s : undefined;
    if (e.mode === "libre" && typeof G.apercu === "function") e.ecartLibre = ap ? ap.distM : Infinity;
    if (!_permisGreffe("guidage")) return { bandeau: null, chevrons: null };
    const src = reel || ap;
    if (!_guidageMontre() && !e.survol && !(src && src.urgence)) return { bandeau: null, chevrons: null };
    return { bandeau: src, chevrons: src && Number.isFinite(src.s) && Number.isFinite(src.sCible) ? src : null };
  }

  function _majGuidage(ts) {
    const e = _e;
    if (!e.guidageForce && ts - (e.guidageT || 0) < GUIDAGE_MS) return;
    e.guidageT = ts;
    e.guidageForce = false;
    const g = _lireGuidage();
    _majBandeau(e.survol ? _bandeauSurvol(g.bandeau) : g.bandeau);
    _veillerSurvol();
    _majBarreSurvol();
    _majChevrons(g.chevrons);
    const cible = g.chevrons ? g.chevrons.sCible : null;
    if (cible !== e.mcCible) { e.mcCible = cible; if (e.mc) e.mc.sale = true; }
    _recalerLibre(ts);
  }

  // Recalcul automatique en libre (RECALCUL_LIBRE) : depuis la place et le niveau de la 3D, même destination, étapes
  // non validées dans l'ordre (interfaceItineraire.js > itineraireReplanifierDepuis, `discret`) ; le tracker ne bouge
  // pas. Rien en suivi (règle de la 2D : bandeau d'écart, ItiGuidage), en vue d'édition, pendant un geste de passage,
  // tant que la place n'a pas bougé depuis l'ouverture (l'écart serait celui du tracker), pour un parcours d'équipe ni
  // quand une greffe coupe l'itinéraire (_itineraire). Un calcul à la fois ; un résultat arrivé alors que la vue a
  // changé (fermée, suivi, édition, greffe) ou l'itinéraire aussi est jeté ; pas de chemin : l'itinéraire est gardé.
  function _recalerLibre(ts) {
    const e = _e, R = RECALCUL_LIBRE, road = _itineraire();
    const permis = e.mode === "libre" && e.libreBouge && e.vue !== "plongee" && !e.geste && !!road && !road.secours &&
      !e.survol && typeof window.itineraireReplanifierDepuis === "function";
    if (!permis || e.recalcul.enCours || !(e.ecartLibre > R.ecartM)) { e.recalcul.depuis = 0; return; }
    const der = e.recalcul.dernier;
    if (der && der.niveau === e.niveau && Math.hypot(e.pos.x - der.x, e.pos.y - der.y) / e.sc < R.repriseM) return;
    if (!e.recalcul.depuis) { e.recalcul.depuis = ts; return; }
    if (ts - e.recalcul.depuis < R.tenirMs || (der && ts - der.t < R.entreMs)) return;
    const vue = e, x = e.pos.x, y = e.pos.y, niveau = e.niveau, t0 = performance.now();
    e.recalcul.enCours = true;
    e.recalcul.depuis = 0;
    e.recalcul.dernier = { x: x, y: y, niveau: niveau, t: ts };
    const valide = function () {
      return _e === vue && vue.mode === "libre" && vue.vue !== "plongee" && _itineraire() === road;
    };
    Promise.resolve(window.itineraireReplanifierDepuis(x, y, Number.isInteger(niveau) ? niveau : undefined,
      { discret: true, valide: valide })).then(function (r) {
      vue.recalcul.enCours = false;
      vue.recalcul.ms = Math.round(performance.now() - t0);
      vue.recalcul.raison = r && r.raison ? r.raison : null;
      if (_e !== vue || !r) return;
      if (r.ok) {
        vue.recalcul.n++;
        _toast(_t("vue3d.itiRecalcule"), "success");
      } else if (r.raison === "chemin") {
        vue.recalcul.echecs++;
        _toast(_t("vue3d.itiRecalculEchec"), "warn");
      }
    }, function (err) {
      vue.recalcul.enCours = false;
      console.warn("[Vue3D] recalcul de l'itinéraire échoué :", err);
    });
  }

  // Bandeau compact dans _e.bandeau : icône (ou schéma du carrefour), consigne, ligne « puis… », encart « reste »
  // (destination, distance et temps restants sur une ligne : `resume` d'ItiGuidage, rendu par ItiGuidage.rendreEncart,
  // comme en 2D). Mêmes textes que le bandeau 2D. Le DOM n'est touché que si la consigne ou l'encart change.
  function _majBandeau(g) {
    const e = _e, b = e.bandeau;
    if (!b) return;
    // En suivi, sur un écart ou un demi-tour : les boutons du bandeau 2D (ItiGuidage.etat().actions, dans son ordre),
    // joués par _actionGuidage.
    const actions = g && Array.isArray(g.actions) ? g.actions : [];
    const G = window.ItiGuidage, resume = g && g.resume ? g.resume : null;
    const cle = g ? [g.apercu ? "a" : "r", g.mode, g.icone, g.picto, g.principal, g.sous, g.fleche, g.urgence,
      actions.map(function (a) { return a.id; }).join(), resume ? resume.texte : ""].join("|") : "";
    if (cle === e.bandeauCle) return;
    e.bandeauCle = cle;
    e.bandeauEtat = g ? { visible: true, apercu: !!g.apercu, mode: g.mode, principal: g.principal || "",
      sous: g.sous || "", actions: actions.map(function (a) { return a.id; }),
      resume: resume ? { texte: resume.texte, resteM: resume.resteM, tempsMin: resume.tempsMin } : null }
      : { visible: false };
    if (!g) { b.hidden = true; b.textContent = ""; _majSousHaut(); return; }
    b.textContent = "";
    b.classList.toggle("kta-v3d-guid-alerte", g.mode === "ecart" || g.mode === "demi" || g.mode === "danger");
    b.classList.toggle("kta-v3d-guid-urgence", !!g.urgence);
    const ic = document.createElement("span");
    ic.className = "kta-v3d-guid-icone";
    ic.setAttribute("aria-hidden", "true");
    if (g.picto) ic.innerHTML = g.picto;   // schéma du carrefour : SVG de nombres seuls (itiGuidage.js > _pictoSvg)
    else ic.textContent = g.icone || "";
    if (typeof g.fleche === "number") ic.style.transform = "rotate(" + g.fleche + "deg)";
    const txt = document.createElement("span");
    txt.className = "kta-v3d-guid-textes";
    const pr = document.createElement("span");
    pr.className = "kta-v3d-guid-principal";
    pr.textContent = g.principal || "";
    txt.appendChild(pr);
    if (g.sous) {
      const so = document.createElement("span");
      so.className = "kta-v3d-guid-sous";
      so.textContent = g.sous;
      txt.appendChild(so);
    }
    b.appendChild(ic);
    b.appendChild(txt);
    if (actions.length) {
      const boite = document.createElement("div");
      boite.className = "kta-v3d-guid-actions";
      actions.forEach(function (a, i) {
        const bt = document.createElement("button");
        bt.type = "button";
        bt.className = "kta-btn " + (i === 0 ? "kta-btn-primary" : "kta-btn-ghost") + " kta-v3d-guid-btn";
        bt.dataset.v3d = "guidAction";
        bt.dataset.guidAction = a.id;
        bt.textContent = a.label;
        boite.appendChild(bt);
      });
      b.appendChild(boite);
    }
    if (resume && G && typeof G.rendreEncart === "function") {
      const enc = document.createElement("div");
      enc.className = "kta-guid-resume kta-guid-resume-ligne";
      G.rendreEncart(enc, resume);
      b.appendChild(enc);
    }
    b.hidden = false;
    _majSousHaut();
  }

  // Bouton d'écart du bandeau (suivi) : la règle de la 2D, jouée par ItiGuidage.agir. « Je suis ici » : le picker se
  // joue sur la carte, la vue se ferme d'abord et se rouvre (au tracker recalé) une fois la position choisie ; picker
  // annulé : on reste sur la carte (comme interfaceItineraire.js > _repositionnerPuisAller).
  function _actionGuidage(id) {
    const G = window.ItiGuidage;
    if (!G || typeof G.agir !== "function") return;
    _e.bandeauCle = null;
    if (id !== "ici") { G.agir(id); _e.guidageForce = true; return; }
    fermer().then(function () {
      G.agir("ici", { apres: function () { ouvrir({}); } });
    });
  }

  function _libererChevrons() {
    const e = _e;
    if (!e.chevrons) return;
    if (e.chevrons.parent) e.chevrons.parent.remove(e.chevrons);
    e.chevrons.geometry.dispose();
    e.chevrons = null;
    e.sale = true;
  }

  // Chevrons « ^ » au sol sur le ruban de l'itinéraire, de la position vers la prochaine consigne, sur le niveau de
  // la scène seulement. Refaits quand l'itinéraire, le niveau ou la plage de chevrons change.
  function _majChevrons(g) {
    const e = _e, road = _itineraire(), sc = e.sc, pas = CHEVRON.pas * sc;
    const k0 = g ? Math.ceil(g.s / pas) : 0;
    const k1 = g ? Math.floor(Math.min(g.sCible, g.s + CHEVRON.long * sc) / pas) : -1;
    const sig = g && road && k1 >= k0 ? [k0, k1, e.niveau].join("|") : "";
    if (sig === e.chevSig && road === e.chevRoad && (!road || road.points === e.chevPts)) return;
    e.chevSig = sig; e.chevRoad = road; e.chevPts = road ? road.points : null;
    _libererChevrons();
    e.nChevrons = 0;
    if (!sig) return;
    const pts = road.points, lot = new Lot(), col = new THREE.Color(_jetonsSombres().accent);
    const l = CHEVRON.l, ep = CHEVRON.ep, haut = [0, 1, 0];
    let i = 1, cum = 0;
    for (let k = k0; k <= k1; k++) {
      const s = k * pas;
      // Segment qui porte l'abscisse s (le trajet est parcouru une seule fois, dans l'ordre).
      while (i < pts.length) {
        const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
        if (cum + d >= s) break;
        cum += d; i++;
      }
      if (i >= pts.length) break;
      const a = pts[i - 1], b = pts[i], d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d < 1e-6) continue;
      // Tronçon d'une galerie inclinée du niveau (ses deux bouts sur son axe) : chevrons posés sur sa pente.
      const pa = _segmentDuNiveau(road, a, b, e.niveau) ? null : _penteDuTroncon(a, b);
      if (!pa && !_segmentDuNiveau(road, a, b, e.niveau)) continue;
      const t = (s - cum) / d, ux = (b.x - a.x) / d, uz = (b.y - a.y) / d, nx = -uz, nz = ux;
      const cx = (a.x + t * (b.x - a.x)) / sc, cz = (a.y + t * (b.y - a.y)) / sc;
      // Par-dessus un remblais ou un effondrement, comme le ruban.
      const y0 = CHEVRON.y + (pa ? 0 : _dessusIti(cx, cz));
      const Y = function (x, z) { return pa ? y0 + _surPenteDe(pa, x, z).dy : y0; };
      // Pointe devant, deux branches vers l'arrière de part et d'autre.
      const px = cx + ux * l / 2, pz = cz + uz * l / 2;
      [-1, 1].forEach(function (cote) {
        const qx = cx - ux * l / 2 + cote * nx * l / 2, qz = cz - uz * l / 2 + cote * nz * l / 2;
        const bx = qx - px, bz = qz - pz, bl = Math.hypot(bx, bz), ox = -bz / bl * ep / 2, oz = bx / bl * ep / 2;
        lot.quad([px + ox, Y(px + ox, pz + oz), pz + oz], [qx + ox, Y(qx + ox, qz + oz), qz + oz],
          [qx - ox, Y(qx - ox, qz - oz), qz - oz], [px - ox, Y(px - ox, pz - oz), pz - oz], haut, col);
      });
      e.nChevrons++;
    }
    const geo = lot.geometrie();
    if (!geo) return;
    e.chevrons = new THREE.Mesh(geo, e.mats.lumineux);
    e.chevrons.renderOrder = 1;
    e.chevrons.matrixAutoUpdate = false;
    e.scene.add(e.chevrons);
    e.sale = true;
  }

  // ── Survol de l'itinéraire (préparer une sortie) ─────────────────────────────────────────────────────
  // ⚠️ contrat (décision produit) : « Survoler », petite icône de la rangée du haut entre 🔍 et ⚙️, n'existe que si
  // un itinéraire est calculé (jamais pour un guidage d'urgence : on sort, on ne prépare pas ; jamais sous une
  // greffe : un jeu en cours, KtaVue3D.greffer — une greffe posée en plein survol l'arrête). À hauteur d'yeux, la
  // caméra parcourt le
  // ruban à hauteur d'homme, regard dans le sens de la marche, en mode LIBRE : la place avance par e.pos, donc tuiles,
  // voisins, 🪜, galerie inclinée (_suivrePente : la caméra monte ou descend, la scène change de niveau au milieu),
  // chute d'une masse au sol (_chuteDepuis) suivent comme à la marche. ⚠️ contrat (décision produit) : la place
  // survolée n'est JAMAIS montrée à l'équipe (on n'est pas là où est la caméra : _publierPosition la retire pendant
  // le survol, la publication reprend à l'arrêt). Passage par un POI
  // jonction (`via` du trajet) : le geste d'un passage (_lancerGeste), reprise au premier point du niveau d'arrivée.
  // Pas de règle du pas : le trajet est sur des tracés. Consignes : celles du guidage (ItiGuidage.construire pour les
  // étapes, ItiGuidage.apercu pour le bandeau, montré même 🪧 décoché) ; un POI danger près du trajet passe en tête du
  // bandeau, la consigne dessous (_bandeauSurvol).
  // Lancé depuis la place si elle est sur le trajet (à son niveau, hors des `bout` m des extrémités), sinon du départ.
  // ⚠️ contrat (décision produit) : toucher la scène ou le joystick, une touche ou un bouton de déplacement, Échap
  // ou ■ arrêtent le survol et rendent la main LÀ OÙ L'ON EST (on s'arrête pour regarder un endroit ; « Survoler »
  // reprend de là). Arrêté aussi par une urgence ou le Secours ouverts par n'importe quel chemin (_urgenceEnCours), un
  // itinéraire changé ou effacé, un changement de vue, le suivi, une place déplacée par autre chose (recherche, favori,
  // 🪜), la perte du contexte WebGL ; la fermeture le jette. Une autre fenêtre de l'app par-dessus la vue (≡ Filtres,
  // Aide, confirmation : _recouverte) le met en pause.
  // Aucun recalcul automatique pendant le survol (_recalerLibre).
  // ⚠️ contrat (décision produit) : lancé en vue d'édition, le survol se regarde d'EN HAUT (sv.haut) sans la quitter.
  // Une flèche dorée (celle de la mini-carte, _marqueurSurvol) parcourt le ruban, tournée vers la marche ; la caméra
  // d'édition la suit par son point visé (e.vise), zoom, inclinaison et cap restent ceux de l'utilisateur. La PLACE
  // n'avance pas (avatar, « Je suis ici ? », tracker : rien ne bouge). Le niveau de la scène suit la flèche comme sur
  // la carte (itiSurvol.js > niveauAffiche, sans geste de passage) et reste celui de l'arrivée. Toucher ou déplacer
  // la vue met en PAUSE (on regarde autour ; le toucher n'ouvre rien), « Reprendre » ramène la vue sur la flèche ;
  // pincer, la molette, incliner et tourner la vue ne l'arrêtent pas. Marcher (pavé, clavier, joystick) l'arrête.
  // Changer de vue (édition ↔ hauteur d'yeux) arrête le survol, dans les deux sens.

  // ⚠️ contrat (décision produit) : urgence ou Secours en cours, lus à leur ÉTAT (itiSurvol.js > urgenceEnCours, la
  // même règle que le survol de la carte). → nom de l'état, ou null.
  function _urgenceEnCours() { return window.ItiSurvol.urgenceEnCours(_itineraire()); }

  // Lu à la cadence du guidage pendant le survol : urgence → arrêt ; autre fenêtre par-dessus la vue → pause.
  function _veillerSurvol() {
    const e = _e, sv = e.survol;
    if (!sv) return;
    const u = _urgenceEnCours();
    if (u) { e.survolUrgence = u; _arreterSurvol("urgence"); return; }
    if (!sv.pause && _recouverte()) pauseSurvol(true, "fenetre");
  }

  function _survolDispo() {
    const e = _e, S = window.ItiSurvol;
    return !!S && S.disponible(_itineraire()) && !e.greffe;
  }

  // ⚠️ contrat (décision produit) : l'icône « Survoler » est toujours dans la rangée du haut, GRISÉE sans itinéraire
  // calculé (la toucher dit pourquoi) ; cachée seulement sous une greffe (un jeu) et pour un guidage d'urgence.
  function _survolPropose() {
    const e = _e, r = _itineraire();
    return !!window.ItiSurvol && !e.greffe && !(r && r.urgence);
  }

  // Trajet préparé (itiSurvol.js > preparer) avec les POI danger montrés par les filtres de la vue.
  function _preparerSurvol(road) {
    return window.ItiSurvol.preparer(road, { sc: _e.sc, niveaux: _e.niveau !== null,
      dangers: _pointsMontres().filter(_estDanger) });
  }

  function _niveauSurvol(sv, s) { return window.ItiSurvol.niveauA(sv, s); }

  // Scène passée au niveau n (tenu comme après 🪜 : niveauLibre). → true si elle a changé.
  function _survolAuNiveau(n) {
    const e = _e, cfg = window.APP_CONFIG || {};
    if (e.niveau === null || !Number.isInteger(n) || n === e.niveau) return false;
    e.niveauLibre = n;
    e.actifVu = Number.isInteger(cfg.activeLevel) ? cfg.activeLevel : 0;
    e.changementsNiveau++;
    console.log("[Vue3D] survol : passage au niveau " + n);
    _reindexer();
    _majPassage();
    _annoncerNiveau();
    e.sale = true;
    return true;
  }

  // Regard du survol : cap du trajet devant son abscisse (° plan) et pente du sol jusque-là (rad, > 0 = ça monte :
  // galerie inclinée, talus d'une masse au sol), borné au prochain passage et à l'arrivée ; null au bout (regard
  // gardé).
  function _regardSurvol(sv) {
    const sc = _e.sc, r = window.ItiSurvol.devant(sv, sc, SURVOL.regard);
    if (!r) return null;
    return { cap: r.cap,
      pente: Math.atan2(_solEn(r.b.x / sc, r.b.y / sc) - _solEn(r.a.x / sc, r.a.y / sc), r.d / sc) };
  }

  // Place posée à l'abscisse du survol. `net` (départ, arrivée d'un passage) : regard pris d'un coup, sans chute ;
  // sinon cap et yeux tournés vers le regard en `dt` s (les yeux suivent la pente du sol, baissés de SURVOL.tangage),
  // chute ou montée d'une masse au sol comme à la marche.
  function _poserSurvol(sv, net, dt) {
    const e = _e, p = window.ItiGuidage.pointA(sv.guide, sv.s), sol0 = _solPlace();
    e.pos.x = p.x; e.pos.y = p.y;
    e.aBouge = true; e.libreBouge = true;
    e.sale = true;
    sv.x = p.x; sv.y = p.y;
    // Filet : galerie inclinée dont la bascule n'a pas joué (_suivrePente) — le trajet fait foi.
    if (_survolAuNiveau(_niveauSurvol(sv, sv.s))) net = true;
    else if (!net) _chuteDepuis(sol0);
    const r = _regardSurvol(sv);
    if (!r) return;
    const yeux = Math.max(-0.8, Math.min(0.8, SURVOL.tangage + r.pente));
    if (net) { e.cap = r.cap; e.tangage = yeux; return; }
    const k = 1 - Math.exp(-(dt || 0) * SURVOL.virage * Math.sqrt(sv.fois));
    e.cap = (e.cap + (((r.cap - e.cap + 540) % 360) - 180) * k + 360) % 360;
    e.tangage += (yeux - e.tangage) * k;
  }

  // Vitesse voulue (m/s) à l'abscisse du survol (itiSurvol.js > vitesse) ; étape ou danger changé : bandeau refait.
  function _vitesseSurvol(sv) {
    const etape = sv.etape, danger = sv.danger, v = window.ItiSurvol.vitesse(sv, _e.sc);
    if (etape !== sv.etape || danger !== sv.danger) _e.guidageForce = true;
    return v;
  }

  // Bandeau pendant le survol : la consigne du guidage, sauf près d'un POI danger — le danger en tête (triangle,
  // liseré rouge), la consigne en dessous.
  function _bandeauSurvol(b) {
    const sv = _e.survol, d = sv && sv.danger;
    if (!d) return b;
    return { apercu: true, mode: "danger", icone: "", picto: _ico("triangle-alert"),
      principal: window.ItiSurvol.texteDanger(d),
      sous: b ? b.principal || "" : "", fleche: null, urgence: false, actions: [], resume: b ? b.resume : null };
  }

  // → true si le survol est lancé.
  function lancerSurvol() {
    const e = _e;
    if (!e || e.survol || e.geste || !_survolDispo() || _urgenceEnCours()) return false;
    const road = _itineraire(), plan = _preparerSurvol(road);
    if (!plan) return false;
    _fermerFiche();
    _basculerReglages(false);
    _passerEnLibre();
    // Un survol de la carte resté en pause sous la vue : un seul survol à la fois.
    if (window.ItiSurvolCarte && window.ItiSurvolCarte.actif()) window.ItiSurvolCarte.arreter();
    const sc = e.sc, G = window.ItiGuidage;
    const ap = typeof G.apercu === "function"
      ? G.apercu(e.pos, { niveau: e.niveau === null ? undefined : e.niveau }) : null;
    const s0 = window.ItiSurvol.depart(plan, ap, e.niveau, sc);
    const sv = e.survol = Object.assign(plan, { road: road, pts: road.points, s: s0, depart: s0,
      fois: e.survolFois || 1, pause: false, attente: true, v: 0, etape: null, danger: null, x: e.pos.x, y: e.pos.y,
      t0: performance.now(), haut: e.vue === "plongee", raisonPause: null });
    e.survols = (e.survols || 0) + 1;
    if (sv.haut) {
      Object.assign(sv, { attente: false, cap: null, pos: null, doigts: new Map(), pince: false, niveaux: [] });
      sv.marqueur = _marqueurSurvol();
      _poserSurvolHaut(sv);
      console.log("[Vue3D] survol de l'itinéraire lancé vu d'en haut, " +
        (s0 > 0 ? "depuis la place" : "depuis le départ"));
      e.guidageForce = true;
      _majBarreSurvol();
      return true;
    }
    // Niveau du départ : celui de la place si l'on repart d'elle, sinon celui du premier point situé du trajet.
    let nDep = s0 > 0 ? e.niveau : null;
    for (let i = 0; i < sv.niv.length && nDep === null; i++) nDep = sv.niv[i];
    const p0 = G.pointA(sv.guide, s0);
    const loin = Math.hypot(p0.x - e.pos.x, p0.y - e.pos.y) / sc > SURVOL.fondu ||
      (e.niveau !== null && Number.isInteger(nDep) && nDep !== e.niveau);
    const arriver = function () {
      if (_e !== e || e.survol !== sv) return;
      sv.attente = false;
      _survolAuNiveau(nDep);
      _poserSurvol(sv, true);
    };
    console.log("[Vue3D] survol de l'itinéraire lancé" + (s0 > 0 ? " depuis la place" : " depuis le départ"));
    if (loin && _gesteAnime) _lancerGeste(0, arriver); else arriver();
    e.guidageForce = true;
    _majBarreSurvol();
    return true;
  }

  // Survol arrêté : la place reste où elle est, en libre ; vu d'en haut, la flèche est retirée, la vue et le niveau
  // restent où ils sont. `raison` : "fin" (arrivée atteinte), "toucher", "commande", "echap", "bouton", "urgence",
  // "itineraire", "vue", "deplace", "contexte", "greffe", "api", "recherche". → true s'il tournait.
  function _arreterSurvol(raison) {
    const e = _e, sv = e && e.survol;
    if (!sv) return false;
    e.survol = null;
    e.survolFois = sv.fois;
    _retirerMarqueurSurvol(sv);
    e.survolFin = { raison: raison, haut: sv.haut, sM: +(sv.s / e.sc).toFixed(2),
      totalM: +(sv.total / e.sc).toFixed(2), ms: Math.round(performance.now() - sv.t0), etapes: _etapesSurvol(sv),
      niveaux: sv.haut ? sv.niveaux.slice() : [] };
    // Le toucher qui arrête n'ouvre pas la fiche de ce qu'il y a dessous (_toucher).
    if (raison === "toucher") e.survolToucheT = performance.now();
    e.guidageForce = true;
    if (raison === "fin") _toast(_t(sv.haut ? "vue3d.survol.finEdition" : "vue3d.survol.fin"), "success");
    _majBarreSurvol();
    console.log("[Vue3D] survol arrêté (" + raison + ")");
    return true;
  }

  // ── Survol vu d'en haut (vue d'édition) : flèche au sol, caméra qui la suit ──

  // Flèche dorée de la mini-carte (_peindreMiniCarte, même tracé), couchée au sol, liseré sombre dessous. Dessinée
  // par-dessus la scène (ni profondeur ni brouillard) : un pilier ou un voile ne la cachent jamais.
  function _marqueurSurvol() {
    const e = _e, j = _jetonsSombres(), g = new THREE.Group(), f = new THREE.Shape();
    f.moveTo(0, 1); f.lineTo(0.7, -0.75); f.lineTo(0, -0.35); f.lineTo(-0.7, -0.75); f.closePath();
    const geo = new THREE.ShapeGeometry(f);
    geo.rotateX(-Math.PI / 2);   // pointe vers −z : le haut du plan, cap 0
    [[j.fond, 1.4, 9998], [j.accent, 1, 9999]].forEach(function (c) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(c[0]), fog: false,
        depthTest: false, depthWrite: false, transparent: true, toneMapped: false, side: THREE.DoubleSide }));
      m.scale.setScalar(c[1]);
      m.renderOrder = c[2];
      g.add(m);
    });
    g.userData.famille = "survol";
    e.scene.add(g);
    return g;
  }

  function _retirerMarqueurSurvol(sv) {
    const g = sv && sv.marqueur;
    if (!g) return;
    sv.marqueur = null;
    g.children[0].geometry.dispose();
    g.children.forEach(function (m) { m.material.dispose(); });
    if (g.parent) g.parent.remove(g);
    if (_e) _e.sale = true;
  }

  // Flèche à sa place, tournée du cap du trajet, à taille d'écran à peu près constante (elle grandit avec le recul).
  function _tailleMarqueurSurvol() { return Math.max(SURVOL.flecheMin, _e.recul * SURVOL.fleche); }
  function _placerMarqueurSurvol(sv) {
    const e = _e, g = sv.marqueur, x = sv.pos.x / e.sc, z = sv.pos.y / e.sc;
    const k = _tailleMarqueurSurvol(), cap = (sv.cap || 0) * Math.PI / 180;
    const y = _solEn(x, z) + 0.05;
    if (g.position.x === x && g.position.y === y && g.position.z === z && g.scale.x === k &&
        g.rotation.y === -cap) return;
    g.position.set(x, y, z);
    g.rotation.set(0, -cap, 0);
    g.scale.setScalar(k);
    e.sale = true;
  }

  // Flèche posée à l'abscisse du survol : niveau de la scène mis à celui du trajet, cap lu devant elle, point visé
  // de la caméra ramené dessus.
  // 🩸 La caméra vise le sol de référence (y = 0, _placerCamera) ; sur une galerie inclinée ou une masse au sol, la
  // flèche est plus bas ou plus haut : le point visé est décalé le long du regard pour qu'elle reste au centre.
  function _poserSurvolHaut(sv) {
    const e = _e, S = window.ItiSurvol, p = window.ItiGuidage.pointA(sv.guide, sv.s);
    sv.pos = { x: p.x, y: p.y };
    const n = S.niveauAffiche(sv, sv.s);
    if (_survolAuNiveau(n)) sv.niveaux.push(n);
    const d = S.devant(sv, e.sc, SURVOL.regard);
    if (d) sv.cap = d.cap;
    _placerMarqueurSurvol(sv);
    const cap = e.cap * Math.PI / 180, k = sv.marqueur.position.y / Math.tan(e.inclinaison * Math.PI / 180);
    const vx = p.x / e.sc + Math.sin(cap) * k, vz = p.y / e.sc - Math.cos(cap) * k;
    if (!e.vise || e.vise.x !== vx || e.vise.z !== vz) {
      e.vise = { x: vx, z: vz };
      _majBoutonPlace();
      e.sale = true;
    }
  }

  // Écart à l'écran (px) entre la flèche et le centre de la vue, que vise la caméra ; null sans survol vu d'en haut.
  function _ecartMarqueurSurvol(sv) {
    const e = _e;
    if (!sv || !sv.haut || !sv.marqueur || !e.cv) return null;
    const v = sv.marqueur.position.clone().project(e.camera);
    return +Math.hypot(v.x * e.cv.clientWidth / 2, v.y * e.cv.clientHeight / 2).toFixed(1);
  }

  // Une image du survol vu d'en haut. Rien n'attend les tuiles : la scène se remplit autour du point visé, comme
  // quand on déplace la vue.
  function _majSurvolHaut(sv, dt) {
    const e = _e, S = window.ItiSurvol;
    if (e.geste) return;
    // En pause, la boucle est au repos : seule la taille de la flèche suit le zoom.
    if (sv.pause) {
      sv.v = 0;
      if (sv.marqueur.scale.x !== _tailleMarqueurSurvol()) _placerMarqueurSurvol(sv);
      return;
    }
    sv.v = _vitesseSurvol(sv);
    // Passage par un POI jonction : la flèche reprend au premier point du niveau d'arrivée (le puits ne se parcourt
    // pas vu d'en haut), le niveau suit dans _poserSurvolHaut.
    const saut = S.avancer(sv, dt, e.sc);
    if (saut) sv.s = saut.s1;
    _poserSurvolHaut(sv);
    if (sv.s >= sv.total) _arreterSurvol("fin");
  }

  // Doigts posés sur la scène pendant le survol vu d'en haut (règle de la carte, itiSurvolCarte.js) : un toucher ou
  // un glisser d'un doigt met en pause, deux doigts (pincer, incliner, tourner) ne l'arrêtent pas.
  function _survolDoigtPose(ev) {
    const sv = _e.survol;
    // 🩸 Un lâcher perdu (iOS) laisserait un doigt compté : un toucher `isPrimary` est le premier de sa série.
    if (ev.pointerType === "touch" && ev.isPrimary) { sv.doigts.clear(); sv.pince = false; }
    sv.doigts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (sv.doigts.size >= 2) sv.pince = true;
  }
  function _survolDoigtBouge(ev) {
    const sv = _e && _e.survol, d = sv && sv.haut && sv.doigts.get(ev.pointerId);
    if (!d || sv.pince || sv.pause) return;
    if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) >= TAPE.bouge) pauseSurvol(true, "toucher");
  }
  function _survolDoigtLeve(ev) {
    const sv = _e && _e.survol;
    if (!sv || !sv.haut || !sv.doigts.delete(ev.pointerId)) return;
    const pince = sv.pince;
    if (sv.doigts.size === 0) sv.pince = false;
    if (pince || sv.pause || ev.type !== "pointerup") return;
    // Le toucher qui met en pause n'ouvre pas la fiche de ce qu'il y a dessous et ne pose aucun sommet (_toucher).
    _e.survolToucheT = performance.now();
    pauseSurvol(true, "toucher");
  }

  // Une image du survol (dt s). `commande` : une touche, un bouton ou le joystick demande un déplacement ; `tourne` :
  // une touche tourne le regard (à hauteur d'yeux, c'est reprendre la main ; vu d'en haut, la vue tourne, c'est tout).
  function _majSurvol(dt, commande, tourne) {
    const e = _e, sv = e.survol;
    if (commande || (tourne && !sv.haut)) { _arreterSurvol("commande"); return; }
    if (e.perdu) { _arreterSurvol("contexte"); return; }
    if (e.greffe) { _arreterSurvol("greffe"); return; }
    if (e.mode !== "libre" || (e.vue === "plongee") !== sv.haut) { _arreterSurvol("vue"); return; }
    const road = _itineraire();
    if (road !== sv.road || road.points !== sv.pts) {
      _arreterSurvol(road && road.urgence ? "urgence" : "itineraire");
      return;
    }
    if (sv.attente || e.geste || _enChute()) return;
    if (Math.abs(e.pos.x - sv.x) > 1e-6 || Math.abs(e.pos.y - sv.y) > 1e-6) { _arreterSurvol("deplace"); return; }
    if (sv.haut) { _majSurvolHaut(sv, dt); return; }
    if (sv.pause) { sv.v = 0; return; }
    // La scène d'abord : tant qu'une tuile à portée attend, on avance au pas.
    const S = window.ItiSurvol;
    sv.v = e.tuilesReste ? Math.min(_vitesseSurvol(sv), S.REGLES.lente) : _vitesseSurvol(sv);
    const saut = S.avancer(sv, dt, e.sc);
    if (saut) {
      _poserSurvol(sv, false, dt);
      const arriver = function () {
        if (_e !== e || e.survol !== sv) return;
        sv.s = saut.s1;
        _survolAuNiveau(saut.vers);
        _poserSurvol(sv, true);
      };
      if (_gesteAnime) _lancerGeste(_auDessus(saut.vers, saut.de) ? 1 : -1, arriver); else arriver();
      return;
    }
    _poserSurvol(sv, false, dt);
    if (sv.s >= sv.total) _arreterSurvol("fin");
  }

  // `oui` absent : bascule. `raison` de la pause : "bouton" (défaut), "toucher", "fenetre". Reprise vue d'en haut :
  // la vue revient sur la flèche, au zoom et à l'inclinaison courants.
  function pauseSurvol(oui, raison) {
    const sv = _e && _e.survol;
    if (!sv) return false;
    sv.pause = oui === undefined ? !sv.pause : !!oui;
    sv.raisonPause = sv.pause ? raison || "bouton" : null;
    if (sv.haut && !sv.pause) _poserSurvolHaut(sv);
    _majBarreSurvol();
    return true;
  }

  function vitesseSurvol(fois) {
    const sv = _e && _e.survol, n = Number(fois);
    if (!sv || window.ItiSurvol.REGLES.fois.indexOf(n) < 0) return false;
    sv.fois = n;
    _majBarreSurvol();
    return true;
  }

  // Icône « Survoler » de la rangée du haut (_e.boutonSurvol : cachée sans itinéraire et sous une greffe ; enfoncée
  // pendant le survol, où elle l'arrête ; son aide dit le survol de la vue où l'on est) et barre du survol en bas à
  // droite (_e.barreSurvol : pause ou reprise, ×1 ×2 ×4 ×8, ■, pendant le survol seulement). Barre refaite quand son
  // état change ; le focus clavier y reste.
  function _majBarreSurvol() {
    const e = _e, b = e.barreSurvol;
    if (!b) return;
    const sv = e.survol, dispo = !!sv || _survolDispo(), haut = sv ? sv.haut : e.vue === "plongee";
    const montre = !!sv || _survolPropose();
    // Icône de la rangée du haut : grisée sans itinéraire survolable, enfoncée pendant le survol (elle l'arrête).
    const h = e.boutonSurvol, sigHaut = [montre ? 1 : 0, dispo ? 1 : 0, sv ? 1 : 0, haut ? 1 : 0].join("|");
    if (h && sigHaut !== e.boutonSurvolSig) {
      e.boutonSurvolSig = sigHaut;
      h.hidden = !montre;
      h.classList.toggle("kta-v3d-inactif", !dispo);
      if (dispo) h.removeAttribute("aria-disabled"); else h.setAttribute("aria-disabled", "true");
      h.setAttribute("aria-pressed", sv ? "true" : "false");
      h.title = !dispo ? _t("survol2d.sansItineraire")
        : _t("vue3d.survol." + (sv ? "arreter" : "lancerAide") + (haut ? "Edition" : ""));
    }
    // Rangée remesurée quand le nombre de ses boutons change : l'icône montrée ou cachée ici, et ❓, posé après
    // coup par interfaceDocs.js.
    const nb = h ? Array.prototype.filter.call(h.parentNode.children, function (x) { return !x.hidden; }).length : 0;
    if (nb !== e.rangeeNb) { e.rangeeNb = nb; _majRangeeSerree(); }
    const sig = !sv ? "" : ["vol", sv.pause ? 1 : 0, sv.fois, haut ? 1 : 0].join("|");
    if (sig === e.barreSurvolSig) return;
    e.barreSurvolSig = sig;
    // Vue d'édition : la grille + − ▲ ▼ et ⌖ montent au-dessus de la barre (css/vue3d.css > .kta-v3d-en-survol).
    e.ov.classList.toggle("kta-v3d-en-survol", !!sv);
    const actif = document.activeElement, focus = actif && b.contains(actif)
      ? actif.dataset.v3d + "|" + (actif.dataset.fois || "") : null;
    b.textContent = "";
    b.hidden = !sv;
    if (sv) {
      _bouton(b, "kta-v3d-survol-btn", "",
        _t(!sv.pause ? "vue3d.survol.pause" : haut ? "vue3d.survol.reprendreEdition" : "vue3d.survol.reprendre"),
        "survolPause", sv.pause ? "play" : "pause");
      window.ItiSurvol.REGLES.fois.forEach(function (n) {
        const f = _bouton(b, "kta-v3d-survol-btn kta-v3d-survol-fois", _t("vue3d.survol.fois", { n: n }),
          _t("vue3d.survol.vitesse", { n: n }), "survolVitesse");
        f.dataset.fois = String(n);
        f.setAttribute("aria-pressed", sv.fois === n ? "true" : "false");
      });
      _bouton(b, "kta-v3d-survol-btn", "", _t(haut ? "vue3d.survol.arreterEdition" : "vue3d.survol.arreter"),
        "survolArret", "square");
    }
    if (focus === null) return;
    const cible = Array.prototype.filter.call(b.querySelectorAll("[data-v3d]"), function (x) {
      return x.dataset.v3d + "|" + (x.dataset.fois || "") === focus;
    })[0] || b.querySelector("[data-v3d]");
    if (cible) cible.focus();
  }

  function _etapesSurvol(sv) { return window.ItiSurvol.etapes(sv, _e.sc); }

  function _etatSurvol() {
    const e = _e, sv = e.survol, b = e.barreSurvol;
    const h = e.boutonSurvol, montre = !!h && !h.hidden, vu = montre && !h.classList.contains("kta-v3d-inactif");
    const haut = !!sv && sv.haut, mq = haut && sv.marqueur ? sv.marqueur : null;
    return { dispo: vu, montre: montre, enfonce: vu && h.getAttribute("aria-pressed") === "true", actif: !!sv,
      lances: e.survols || 0, fin: e.survolFin || null, titre: h ? h.title : "",
      // Survol vu d'en haut : flèche (m dans la scène, cap du trajet, demi-longueur), son écart au centre de la vue.
      haut: haut, raisonPause: sv ? sv.raisonPause : null, ecartCentrePx: _ecartMarqueurSurvol(sv),
      marqueur: mq ? { x: +mq.position.x.toFixed(3), y: +mq.position.y.toFixed(3), z: +mq.position.z.toFixed(3),
        cap: sv.cap, taille: +mq.scale.x.toFixed(3), dansScene: mq.parent === e.scene } : null,
      niveaux: haut ? sv.niveaux.slice() : [],
      pause: !!sv && sv.pause, attente: !!sv && sv.attente, fois: sv ? sv.fois : e.survolFois || 1,
      sM: sv ? +(sv.s / e.sc).toFixed(2) : null, departM: sv ? +(sv.depart / e.sc).toFixed(2) : null,
      totalM: sv ? +(sv.total / e.sc).toFixed(2) : null, vitesse: sv ? +sv.v.toFixed(2) : 0,
      etape: sv && sv.etape ? sv.etape.type : null, danger: sv && sv.danger ? sv.danger.nom : null,
      sauts: sv ? sv.sauts.length : 0, etapes: sv ? _etapesSurvol(sv) : [], urgence: e.survolUrgence || null,
      boutons: !sv ? (vu ? ["survol"] : []) : Array.prototype.map.call(b.querySelectorAll("[data-v3d]"), function (x) {
        return x.dataset.v3d + (x.dataset.fois || "") + (x.getAttribute("aria-pressed") === "true" ? "*" : "");
      }) };
  }

  // ── Itinéraire sur une galerie inclinée ───────────────────────────────────────────────────────────────
  // ⚠️ contrat : le tronçon de l'itinéraire qui emprunte un tracé jonction du niveau affiché (ses deux bouts dans le
  // trajet, l'un après l'autre) se dessine sur le sol de la galerie inclinée, du même ruban que le reste (liseré,
  // chevrons de sens dans le sens du trajet) ; _itiDuNiveau l'écarte des morceaux à plat. Refait avec la scène
  // (_reindexer) et avec l'itinéraire (_refaireIti).
  const BOUT_ITI = 0.3;   // m : écart toléré entre le bout d'un tracé jonction et le point du trajet (nœuds fusionnés)

  // Galerie inclinée du niveau qui porte le tronçon a → b (px, deux points du trajet), ou null.
  function _penteDuTroncon(a, b) {
    const e = _e, qa = _surPente(a.x / e.sc, a.y / e.sc, 0), qb = _surPente(b.x / e.sc, b.y / e.sc, 0);
    return qa && qb && qa.p === qb.p && qa.lat <= BOUT_ITI && qb.lat <= BOUT_ITI ? qa.p : null;
  }

  function _majItiPentes() {
    const e = _e, road = _itineraire();
    _viderGroupe(e.itiPentes);
    e.itiPentes = null;
    e.nItiPentes = 0;
    if (!road || !e.pentes || !e.pentes.length) return;
    const pts = road.points, tol = BOUT_ITI * e.sc, lot = new Lot(), cols = _couleursIti();
    const pres = function (q, P) { return !!q && Math.hypot(q.x - P[0], q.y - P[1]) <= tol; };
    e.pentes.forEach(function (p) {
      const A = p.pts[0], B = p.pts[p.pts.length - 1], n = p.pts.length - 1;
      let sens = 0;
      for (let i = 0; i < pts.length && !sens; i++) {
        if (!pres(pts[i], A)) continue;
        for (let k = Math.max(1, n - 2); k <= n + 2 && !sens; k++) {
          if (pres(pts[i + k], B)) sens = 1;
          else if (pres(pts[i - k], B)) sens = -1;
        }
      }
      if (!sens) return;
      _rubanPente(lot, p, sens, cols);
      e.nItiPentes++;
    });
    const geo = lot.geometrie();
    if (!geo) return;
    const g = new THREE.Group(), m = new THREE.Mesh(geo, e.mats.iti);
    m.renderOrder = 1;
    m.matrixAutoUpdate = false;
    m.userData.famille = "itineraire";
    g.add(m);
    e.scene.add(g);
    e.itiPentes = g;
    e.sale = true;
  }

  // Ruban de l'itinéraire sur la galerie inclinée p (sens 1 : de notre bout vers l'autre niveau) : liseré, ruban et
  // chevrons de sens tous les ITI.pas m, chaque sommet à la hauteur de la pente sous lui.
  function _rubanPente(lot, p, sens, cols) {
    const Y = function (s, dy) { return p.dY * Math.max(0, Math.min(1, s / p.tot)) + dy; };
    for (let i = 0; i + 1 < p.ptsM.length; i++) {
      const A = p.ptsM[i], B = p.ptsM[i + 1], dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      const nx = -dz / l, nz = dx / l, sA = p.cum[i], sB = p.cum[i + 1];
      const bandes = [[LARGEUR_ITI + 2 * ITI.lisere, ITI.y - 0.005, cols.lisere], [LARGEUR_ITI, ITI.y, cols.ruban]];
      bandes.forEach(function (b) {
        const w = b[0] / 2, yA = Y(sA, b[1]), yB = Y(sB, b[1]);
        lot.quad([A[0] + nx * w, yA, A[1] + nz * w], [B[0] + nx * w, yB, B[1] + nz * w],
          [B[0] - nx * w, yB, B[1] - nz * w], [A[0] - nx * w, yA, A[1] - nz * w], [0, 1, 0], b[2]);
      });
      for (let s = Math.ceil((sA - ITI.pas / 2) / ITI.pas) * ITI.pas + ITI.pas / 2; s < sB; s += ITI.pas) {
        if (s < sA) continue;
        const k = (s - sA) / l, cx = A[0] + dx * k, cz = A[1] + dz * k, ux = dx / l * sens, uz = dz / l * sens;
        const c = ITI.chevron, ep = ITI.ep, px = cx + ux * c / 2, pz = cz + uz * c / 2;
        const yv = function (x, z) { return Y(s + ((x - cx) * dx + (z - cz) * dz) / l, ITI.y + ITI.dy); };
        [-1, 1].forEach(function (cote) {
          const qx = cx - ux * c / 2 - cote * uz * c / 2, qz = cz - uz * c / 2 + cote * ux * c / 2;
          const bx = qx - px, bz = qz - pz, bl = Math.hypot(bx, bz), ox = -bz / bl * ep / 2, oz = bx / bl * ep / 2;
          lot.quad([px + ox, yv(px + ox, pz + oz), pz + oz], [qx + ox, yv(qx + ox, qz + oz), qz + oz],
            [qx - ox, yv(qx - ox, qz - oz), qz - oz], [px - ox, yv(px - ox, pz - oz), pz - oz], [0, 1, 0], cols.lisere);
        });
      }
    }
  }

  // ── Marqueurs de l'itinéraire : étapes (disque et mât) et arrivée (🏁) ──────────────────────────────────
  // ⚠️ contrat : étapes = `road.raccords` de rôle « etape » (pathfinder.js > computeRoute), posées à leur point SUR
  // le trajet (`vers`), au niveau du point du trajet le plus proche ; arrivée = dernier point du trajet, panneau
  // « 🏁 » (et le nom de l'arrivée s'il en a un), sans icône. Refaits à chaque _reindexer (itinéraire, niveau).

  function _viderGroupe(g) {
    const e = _e;
    if (!g) return;
    g.traverse(function (q) {
      if (q.geometry && !q.isSprite && !q.userData.partage) q.geometry.dispose();
      if (q.isSprite && q.material) { if (q.material.map) q.material.map.dispose(); q.material.dispose(); }
      if (q.isSprite) e.panneaux.delete(q);
    });
    if (g.parent) g.parent.remove(g);
    e.sale = true;
  }

  function _niveauPointIti(road, x, y) {
    const defaut = Number.isInteger(road.level) ? road.level : 0;
    let best = null, d = Infinity;
    road.points.forEach(function (q) {
      if (!q || !Number.isFinite(q.x)) return;
      const dd = Math.hypot(q.x - x, q.y - y);
      if (dd < d) { d = dd; best = q; }
    });
    return best && Number.isInteger(best.level) ? best.level : defaut;
  }

  function _majMarqueursIti() {
    const e = _e, road = _itineraire(), sc = e.sc;
    _viderGroupe(e.marqueursIti);
    e.marqueursIti = null;
    e.nbMarqueurs = { etapes: 0, arrivee: false };
    if (!road) return;
    const g = new THREE.Group(), cols = _couleursIti();
    if (!e.geoMarqueur) {
      const disque = new THREE.CircleGeometry(MARQUEUR.rayon, 24);
      disque.rotateX(-Math.PI / 2);
      const mat = new THREE.CylinderGeometry(MARQUEUR.epMat, MARQUEUR.epMat, MARQUEUR.mat, 8);
      mat.translate(0, MARQUEUR.mat / 2, 0);
      e.geoMarqueur = { disque: disque, mat: mat };
    }
    if (!e.mats.marqueur) {
      e.mats.marqueur = new THREE.MeshBasicMaterial({ color: cols.ruban, toneMapped: false });
    }
    const auNiveau = function (n) { return e.niveau === null || n === e.niveau; };
    (Array.isArray(road.raccords) ? road.raccords : []).forEach(function (r) {
      if (!r || r.role !== "etape" || !r.vers || !Number.isFinite(r.vers.x)) return;
      if (!auNiveau(_niveauPointIti(road, r.vers.x, r.vers.y))) return;
      const m = new THREE.Group();
      [e.geoMarqueur.disque, e.geoMarqueur.mat].forEach(function (geo) {
        const me = new THREE.Mesh(geo, e.mats.marqueur);
        me.userData.partage = true;   // géométrie et matériau de la vue : libérés à la fermeture
        m.add(me);
      });
      m.children[0].position.y = MARQUEUR.y;
      m.position.set(r.vers.x / sc, _dessusIti(r.vers.x / sc, r.vers.y / sc), r.vers.y / sc);
      m.userData.famille = "etape";
      g.add(m);
      e.nbMarqueurs.etapes++;
    });
    const pts = road.points.filter(function (q) { return q && Number.isFinite(q.x) && Number.isFinite(q.y); });
    const fin = pts[pts.length - 1];
    const defaut = Number.isInteger(road.level) ? road.level : 0;
    if (fin && auNiveau(Number.isInteger(fin.level) ? fin.level : defaut)) {
      const rArr = (Array.isArray(road.raccords) ? road.raccords : []).filter(function (r) {
        return r && r.role === "arrivee";
      })[0];
      const nom = "🏁" + (rArr && rArr.label ? " " + rArr.label : "");
      g.add(_panneau({ nom: nom }, [fin.x / sc, fin.y / sc], { bord: _jetonsSombres().interaction, sansIcone: true,
        genre: "arrivee", y: Math.min(_dessusIti(fin.x / sc, fin.y / sc) + MARQUEUR.mat + 0.5, e.hauteur - 0.15) }));
      e.nbMarqueurs.arrivee = true;
    }
    e.scene.add(g);
    e.marqueursIti = g;
    e.sale = true;
  }

  // ── Ronds d'intersection (option ⚙️ de la carte, getPlanShowsIntersections) ───────────────────────────
  // ⚠️ contrat : la 3D ne calcule rien ; elle lit les ronds DESSINÉS par la carte (road.js > getRoadIntersections :
  // mêmes filtres, liste vide option coupée), garde ceux du niveau affiché et pose un disque de ROND.rayon à la
  // couleur du rond, au-dessus des rubans (et du liseré en galerie). Refaits à _reindexer et à
  // `kta:intersectionsChange`.
  function _majRonds() {
    const e = _e, sc = e.sc;
    if (e.ronds) {
      if (e.ronds.parent) e.ronds.parent.remove(e.ronds);
      e.ronds.geometry.dispose();
      e.ronds = null;
      e.sale = true;
    }
    e.listeRonds = [];
    const montre = typeof window.getPlanShowsIntersections === "function" && window.getPlanShowsIntersections();
    if (!montre || !_lignesSol() || typeof window.getRoadIntersections !== "function") return;
    let liste = [];
    try { liste = window.getRoadIntersections() || []; } catch (err) { liste = []; }
    const lot = new Lot(), haut = [0, 1, 0], n = ROND.cotes;
    liste.forEach(function (it) {
      if (!it || !it.point || !Number.isFinite(it.point.x)) return;
      if (e.niveau !== null && Number.isInteger(it.level) && it.level !== e.niveau) return;
      const col = new THREE.Color();
      try { col.setStyle(it.color); } catch (err) { col.set(0xffffff); }
      const cx = it.point.x / sc, cz = it.point.y / sc, ry = ROND.y + _solMasse(cx, cz);   // sol local (masse au sol)
      for (let k = 0; k < n; k++) {
        const a0 = 2 * Math.PI * k / n, a1 = 2 * Math.PI * (k + 1) / n;
        lot.tri([cx, ry, cz], [cx + Math.cos(a0) * ROND.rayon, ry, cz + Math.sin(a0) * ROND.rayon],
          [cx + Math.cos(a1) * ROND.rayon, ry, cz + Math.sin(a1) * ROND.rayon], haut, col);
      }
      e.listeRonds.push({ x: cx, z: cz, couleur: it.color, niveau: Number.isInteger(it.level) ? it.level : null });
    });
    const geo = lot.geometrie();
    if (!geo) return;
    e.ronds = new THREE.Mesh(geo, e.mats.iti);
    e.ronds.renderOrder = 1;
    e.ronds.matrixAutoUpdate = false;
    e.scene.add(e.ronds);
    e.sale = true;
  }

  // ── Surlignage 📏 Distance totale des tracés (groupe 📐, vue d'édition) ─────────────────────────────────
  // ⚠️ contrat : la 3D ne compte rien ; elle lit les tronçons COMPTÉS par la carte (interfaceDistanceTotale.js >
  // ktaDistanceTotaleSurlignage : cases du panneau, niveau de la vue) et pose un ruban au sol par segment, à la
  // couleur du surlignage 2D, dans un seul maillage hors tuiles. Refait à _reindexer et à `kta:distanceTotaleChange`
  // (panneau ouvert, case cochée, ❌ Effacer) : jamais de reconstruction de la scène. Sur le sol local comme les rubans
  // des tracés (_rubanSol : masse au sol suivie ; pas par-dessus un remblais : c'est le tracé qui est surligné).
  function _majDistTot() {
    const e = _e, sc = e.sc;
    if (e.distTot) {
      if (e.distTot.parent) e.distTot.parent.remove(e.distTot);
      e.distTot.geometry.dispose();
      e.distTot = null;
      e.sale = true;
    }
    e.listeDistTot = null;
    const S = typeof window.ktaDistanceTotaleSurlignage === "function" ? window.ktaDistanceTotaleSurlignage() : null;
    if (!S) return;
    const col = new THREE.Color();
    try { col.setStyle(S.couleur); } catch (err) { col.set(0xff4ecb); }
    const lot = new Lot();
    let segments = 0;
    S.troncons.forEach(function (r) {
      if (!r || !Array.isArray(r.points) || !_surNiveau(r, e.niveau)) return;
      for (let j = 0; j + 1 < r.points.length; j++) {
        const a = r.points[j], b = r.points[j + 1];
        if (!a || !b || !Number.isFinite(a.x) || !Number.isFinite(b.x)) continue;
        _rubanSol(lot, a, b, sc, SURLIGNE.larg, SURLIGNE.y, col);
        segments++;
      }
    });
    e.listeDistTot = { couleur: S.couleur, troncons: S.troncons.length, segments: segments };
    const geo = lot.geometrie();
    if (!geo) return;
    e.distTot = new THREE.Mesh(geo, e.mats.iti);
    e.distTot.renderOrder = 1;
    e.distTot.matrixAutoUpdate = false;
    e.distTot.userData.famille = "distTot";
    e.scene.add(e.distTot);
    e.sale = true;
  }

  // ── Fiche d'un POI (la fiche de la carte, utils.js > buildPointPopupHtml) ───────────────────────────────
  // Ouverte par-dessus la scène, dans la vue : ses boutons agissent par l'écouteur unique de la carte
  // (utils.js > _ktaPopupAction, en capture sur document). ⚠️ La fiche de la carte sans ✏️ / Repositionner / 🗑️ ;
  // un POI de session dans la vue d'édition y gagne ✏️ Modifier, 📍 Déplacer et 🎯 point précis (_editionFiche),
  // 🗑️ reste sur la carte (décision produit). Photos : utils.js > attachPopupPhotos, branché sur un marqueur
  // de substitution qui n'offre que on / isPopupOpen (les deux seules méthodes qu'il appelle).

  // Calque d'un POI de calque de données : id et libellé (favoris), comme utils.js > ajouterPointsDepuisJSON.
  function _infoCalque(id) {
    if (!id) return { layerId: "data", layerLabel: "" };
    const cfg = window.PLAN_CONFIG && window.PLAN_CONFIG.dataLayers;
    const lc = Array.isArray(cfg) ? cfg.filter(function (d) { return d && d.id === id; })[0] : null;
    return { layerId: id, layerLabel: lc && lc.label ? lc.label : id };
  }

  // POI de session qui est `p` (_retrouver : une copie identique remplace l'objet sans refaire la scène, les panneaux
  // gardent l'ancien) → null pour un POI de calque.
  function _pointSession(p) { return _retrouver(_tab(window.getEditorPoints), p); }

  function _htmlFiche(p) {
    const session = !!_pointSession(p);
    const info = session ? { layerId: "editor", layerLabel: _t("editor.popup.myAdds") } : _infoCalque(p.layerId);
    return window.buildPointPopupHtml(p, false, info);   // HTML échappé par la fiche elle-même
  }

  // 🩸 Au doigt, le navigateur envoie un click après le toucher, au même point : il tombait sur la fiche qui venait de
  // s'ouvrir sous le doigt (« 🗺️ Voir sur la carte » fermait la vue). La fiche ignore le pointeur FICHE_NEUVE ms.
  const FICHE_NEUVE = 400;
  function _ficheNeuve(boite) {
    boite.classList.add("kta-v3d-fiche-neuve");
    setTimeout(function () { boite.classList.remove("kta-v3d-fiche-neuve"); }, FICHE_NEUVE);
  }

  function _ouvrirFiche(p) {
    const e = _e;
    if (!p || typeof window.buildPointPopupHtml !== "function") return false;
    _fermerFiche();
    const html = _htmlFiche(p);
    const boite = document.createElement("div");
    boite.className = "kta-v3d-fiche";
    boite.setAttribute("role", "group");
    boite.tabIndex = -1;
    boite.setAttribute("aria-label", String(p.nom || p.id || ""));
    _bouton(boite, "kta-v3d-btn-petit kta-v3d-fiche-fermer", "✕", _t("vue3d.ficheFermer"), "ficheFermer");
    const corps = document.createElement("div");
    corps.className = "kta-v3d-fiche-corps";
    corps.innerHTML = html;
    _passagesFiche(boite, p);
    _passerPlanFiche(boite, p);
    boite.appendChild(corps);
    _editionFiche(boite, p);
    e.ov.appendChild(boite);
    _ficheNeuve(boite);
    const marqueur = {
      h: {}, ouvert: true,
      on: function (type, f) { (this.h[type] = this.h[type] || []).push(f); return this; },
      isPopupOpen: function () { return this.ouvert; },
      emettre: function (type, ev) { (this.h[type] || []).forEach(function (f) { f(ev); }); }
    };
    e.fiche = { boite: boite, point: p, marqueur: marqueur, html: html };
    if (typeof window.attachPopupPhotos === "function") {
      try {
        window.attachPopupPhotos(marqueur, String(p.id || ""), p.uid);
        marqueur.emettre("popupopen", { popup: { getElement: function () { return corps; } } });
      } catch (err) { console.warn("[Vue3D] photos de la fiche :", err && err.message); }
    }
    try { boite.focus({ preventScroll: true }); } catch (err) { /* focus refusé : la fiche reste lisible */ }
    return true;
  }

  // Vue d'édition, POI de session, droit de modifier (ktaEditionRefusee : lecture seule ; un POI de calque non
  // rapatrié n'est pas en session) : Modifier ouvre le formulaire de la carte au-dessus de la vue (editor.js >
  // modifierPointEditor ; la scène suit par kta:donneesPlanChange) ; Déplacer et la précision arment le mode de pose de
  // poiPrecis.js (son bandeau, Échap / ✕), le toucher au sol le sert (_poserAuSol). La fiche se ferme d'abord.
  function _editionFiche(boite, pVu) {
    const e = _e, P = window.KtaPoiPrecis, p = _pointSession(pVu);
    if (e.vue !== "plongee" || !_permisGreffe("fiches") || !p) return;
    if (typeof window.ktaEditionRefusee === "function" && window.ktaEditionRefusee(true)) return;
    const zone = document.createElement("div");
    zone.className = "kta-v3d-fiche-passages kta-v3d-fiche-edition";
    zone.setAttribute("role", "group");
    const ajout = function (act, cle, titre, ico) {
      _bouton(zone, "kta-v3d-btn-mode kta-v3d-fiche-passage", _t(cle), _t(titre), null, ico).dataset.v3dEdit = act;
    };
    ajout("modifier", "poi.editBtn", "poi.editPoint", "pencil");
    if (P) ajout("deplacer", "poiPrecis.deplacer", "poiPrecis.deplacerTitre", "move");
    if (P && P.applicable(p)) {
      const pose = !!P.lire(p);
      ajout("precis", pose ? "poiPrecis.refaire" : "poiPrecis.augmenter", "poiPrecis.titre", "crosshair");
      if (pose) ajout("precis-retirer", "poiPrecis.retirer", "poiPrecis.retirerTitre");
    }
    zone.addEventListener("click", function (ev) {
      const b = ev.target.closest && ev.target.closest("[data-v3d-edit]");
      if (!b || !_e) return;
      const act = b.dataset.v3dEdit, x = p.x, y = p.y, id = p.id;
      _fermerFiche();
      if (act === "modifier" && typeof window.modifierPointEditor === "function") window.modifierPointEditor(id, x, y);
      else if (act === "deplacer" && P) P.armer(id, x, y, "deplacer");
      else if (act === "precis" && P) P.armer(id, x, y, "precis");
      else if (act === "precis-retirer" && P) P.retirer(id, x, y);
    });
    boite.appendChild(zone);
  }

  // Mode de pose de poiPrecis.js armé (📍 Déplacer, 🎯 point précis) : le toucher au sol (_pointSol, refus hors de
  // l'image du plan comme le dessin) devient un clic de la carte à cet endroit. Pas d'aimantation : un POI n'en a
  // pas, ni sur la carte ni en dessin depuis la vue. → true si le toucher est pris.
  function _poserAuSol(cx, cy) {
    const P = window.KtaPoiPrecis;
    if (!P || !P.enCours() || !window.map || typeof window.convertCoord !== "function") return false;
    if (!_rayonEcran(cx, cy)) return true;
    const v = _pointSol();
    if (!v) { _toast(_t("vue3d.dessin.horizon"), "info"); return true; }
    if (!_dansPlan(v)) { _toast(_t("vue3d.dessin.horsPlan"), "info"); return true; }
    try { window.map.fire("click", { latlng: L.latLng(window.convertCoord(v.x, v.y)), ktaVue3D: true }); }
    catch (err) { console.warn("[Vue3D] pose au sol :", err && err.message); }
    _e.sale = true;
    return true;
  }

  // Fiche d'un POI jonction : un bouton par niveau lié (« ▼ Descendre au niveau -1 (échelle) », le plus haut
  // d'abord), d'où que l'on soit ; même arrivée que 🪜 (_allerNiveau). Ses boutons n'ont pas de data-v3d : les
  // écouteurs de la vue (_brancher) les ignorent, celui de la fiche les joue.
  function _passagesFiche(boite, p) {
    const e = _e, J = window.KtaPoiJonction;
    // POI de calque : e.passages et le panneau touché viennent de deux lectures (objets distincts, _memeObjet).
    const pas = (e.passages || []).filter(function (q) { return q.poi && _memeObjet(q.poi, p); })[0];
    if (!pas || !J) return;
    const cibles = pas.cibles.filter(function (c) { return c.niveau !== e.niveau; })
      .sort(function (a, b) { return _auDessus(a.niveau, b.niveau) ? -1 : 1; });
    if (!cibles.length) return;
    const zone = document.createElement("div");
    zone.className = "kta-v3d-fiche-passages";
    zone.setAttribute("role", "group");
    zone.setAttribute("aria-label", _t("vue3d.passage"));
    const moyen = _t("vue3d.moyen." + (J.moyen(_premierTag(p)) || "trace"));
    cibles.forEach(function (c, i) {
      const cle = _auDessus(c.niveau, e.niveau) ? "vue3d.ficheMonter" : "vue3d.ficheDescendre";
      const txt = _t(cle, { n: _fmtNiveau(c.niveau), moyen: moyen });
      _bouton(zone, "kta-v3d-btn-mode kta-v3d-fiche-passage", txt, txt, null).dataset.v3dPassage = String(i);
    });
    zone.addEventListener("click", function (ev) {
      const b = ev.target.closest && ev.target.closest("[data-v3d-passage]");
      if (!b || !_e) return;
      const c = cibles[Number(b.dataset.v3dPassage)];
      const proche = Math.hypot(pas.x - _e.pos.x, pas.y - _e.pos.y) / _e.sc <= PASSAGE;
      _fermerFiche();
      _allerNiveau(Object.assign({ depuis: pas, proche: proche }, c));
    });
    boite.appendChild(zone);
  }

  // Liaisons inter-plan d'un point (InterPlanLinks.liaisonsDuPoint : registre et liaisons embarquées) → [] sans
  // module ou sans liaison.
  function _liaisonsPortail(p) {
    const L = window.InterPlanLinks;
    try { return p && L && typeof L.liaisonsDuPoint === "function" ? L.liaisonsDuPoint(p) || [] : []; }
    catch (err) { return []; }
  }

  // Fiche de tout point lié à un autre plan (décision produit ; le cadre lumineux reste au tag portail) : un bouton
  // « Passer au plan X » par liaison, qui passe par la mini-confirmation de la carte (InterPlanLinks.naviguerVers),
  // posée au-dessus de la vue ; confirmé, le changement de plan ferme la vue sans « Je suis ici ? »
  // (kta:avantChangementPlan, _fermerPourPlan : la liaison recale elle-même le tracker à l'arrivée). Plan absent de
  // l'appareil : bouton inactif. Sans liaison : rien.
  function _passerPlanFiche(boite, p) {
    const liens = _liaisonsPortail(p);
    if (!liens.length) return;
    const zone = document.createElement("div");
    zone.className = "kta-v3d-fiche-passages kta-v3d-fiche-portail";
    zone.setAttribute("role", "group");
    zone.setAttribute("aria-label", _t("vue3d.liaisonsPlan"));
    liens.forEach(function (l, i) {
      const txt = _t("vue3d.passerPlan", { plan: l.planName || l.planId || "?" });
      const b = _bouton(zone, "kta-v3d-btn-mode kta-v3d-fiche-passage", txt, l.dispo ? txt : _t("ipl.popup.planAbsent"),
        null);
      b.dataset.v3dPortail = String(i);
      if (!l.dispo) b.disabled = true;
    });
    zone.addEventListener("click", function (ev) {
      const b = ev.target.closest && ev.target.closest("[data-v3d-portail]");
      const l = b && !b.disabled ? liens[Number(b.dataset.v3dPortail)] : null;
      if (!l || !_e || !window.InterPlanLinks) return;
      window.InterPlanLinks.naviguerVers(l.id, l.cote);
    });
    boite.appendChild(zone);
  }

  // Changement de plan demandé pendant la vue (« Passer au plan » ou ➜ d'une fiche, confirmés) : la vue se ferme sans
  // question ni carte replacée (le plan change sous elle ; InterPlanLinks recale le tracker à l'arrivée).
  function _fermerPourPlan() {
    if (!_e) return;
    _retenirEdition(true);
    _demonter("utilisateur");
    console.log("[Vue3D] fermée : changement de plan");
  }

  // Liaisons changées pendant la vue : cadres des portails rallumés ou éteints (volume refait à l'image suivante).
  function _majPortails() {
    const e = _e;
    if (!e) return;
    (e.volPassages || []).forEach(function (v) {
      if (v.forme !== "portail" || !v.obj) return;
      if ((_liaisonsPortail(v.point).length > 0) !== !!v.allume) _libererVolume(v);
    });
    _gererVolumes();
    e.sale = true;
  }

  // ── Fiche d'une structure, d'une zone ou d'un tracé (la fiche de la carte, utils.js > attacherNotePopup) ─────
  // ⚠️ contrat : la MÊME fiche que le clic sur la carte, rejouée sur un hôte de substitution : arguments relus dans
  // le registre de la carte (utils.js > ktaFicheObjetDe), donc mêmes droits — calque de données en lecture seule,
  // copie de session d'un calque en « Modifier » modifiable, lecture seule d'une extension (ktaEditionRefusee).
  // Objet sans fiche sur la carte (calque de données sans note, dessin en cours en 2D) : titre et note en lecture
  // seule (décision produit : on voit ce qu'on touche, rien de plus n'est permis). Note, Convertir, Niveau et 🗑️
  // écrivent par la carte ; la scène suit par `kta:donneesPlanChange` (_majFicheDonnees ferme la fiche d'un objet
  // disparu). « Voir sur la carte » : _voirSurCarte.
  // 🩸 L'hôte de la fiche est un faux layer : bindPopup garde le HTML, on / closePopup / l'événement popupopen sont
  // ceux que attacherNotePopup appelle ; le corps porte .leaflet-popup-content, la racine qu'il cherche.
  const CAT_FAMILLE = { structures: "structures", zones: "zones", roads: "traces" };

  function _titreObjet(cat, type) {
    const L = window.LegendCustomization;
    if (L && typeof L.findCustomEntry === "function" && String(type).indexOf("cust-") === 0) {
      const c = L.findCustomEntry(type);
      if (c && c.label) return c.label;
    }
    return L && typeof L.getLabel === "function" ? L.getLabel(cat, type) || String(type) : String(type);
  }

  function _ouvrirFicheObjet(v) {
    const e = _e, o = v && v.obj;
    if (!o || typeof window.attacherNotePopup !== "function") return false;
    _fermerFiche();
    const cat = CAT_FAMILLE[v.famille];
    const boite = document.createElement("div");
    boite.className = "kta-v3d-fiche kta-v3d-fiche-objet";
    boite.setAttribute("role", "dialog");
    boite.tabIndex = -1;
    boite.setAttribute("aria-label", _titreObjet(cat, o.type));
    _bouton(boite, "kta-v3d-btn-petit kta-v3d-fiche-fermer", "✕", _t("vue3d.ficheFermer"), "ficheFermer");
    const corps = document.createElement("div");
    corps.className = "kta-v3d-fiche-corps leaflet-popup-content";
    boite.appendChild(corps);
    // « Voir sur la carte » : un bouton de fiche comme ceux de la note (kta-popup-btn), hors du corps que la fiche
    // réécrit à chaque ouverture.
    const ligne = document.createElement("div");
    ligne.className = "kta-popup-actions kta-v3d-fiche-voir-ligne";
    const voir = document.createElement("button");
    voir.type = "button";
    voir.className = "kta-popup-btn kta-v3d-fiche-voir";
    _poserIcone(voir, "map", _t("vue3d.voirSurCarte"));
    voir.title = _t("vue3d.voirSurCarteTitre");
    voir.dataset.v3d = "ficheVoir";
    ligne.appendChild(voir);
    boite.appendChild(ligne);
    e.ov.appendChild(boite);
    _ficheNeuve(boite);
    const fiche = { boite: boite, objet: o, famille: v.famille, session: v.session, marqueur: null };
    const hote = {
      h: {}, html: "", ouvert: true,
      bindPopup: function (html) { this.html = html; return this; },
      on: function (type, f) { (this.h[type] = this.h[type] || []).push(f); return this; },
      closePopup: function () { if (_e && _e.fiche === fiche) _fermerFiche(); },
      emettre: function (type, ev) { (this.h[type] || []).forEach(function (f) { f(ev); }); }
    };
    fiche.marqueur = hote;
    const reg = typeof window.ktaFicheObjetDe === "function" ? window.ktaFicheObjetDe(o) : null;
    const args = reg ? reg.args.slice() : [function () { return o.description; }, null,
      function () { return _titreObjet(cat, o.type); }, { mode: "readonly", pastille: { cat: cat, cle: o.type } }];
    args[3] = Object.assign({}, args[3], { horsCarte: true });   // le registre garde le layer de la carte
    fiche.registre = !!reg;
    e.fiche = fiche;
    try {
      window.attacherNotePopup.apply(null, [hote].concat(args));
      corps.innerHTML = hote.html;
      hote.emettre("popupopen", { popup: {
        setContent: function (h) { corps.innerHTML = h; },
        getElement: function () { return boite; }
      } });
    } catch (err) {
      console.warn("[Vue3D] fiche de l'objet :", err && err.message);
      _fermerFiche();
      return false;
    }
    try { boite.focus({ preventScroll: true }); } catch (err) { /* focus refusé : la fiche reste lisible */ }
    return true;
  }

  // « Voir sur la carte » : la vue se ferme (carte placée là où l'on était, « Je suis ici ? » comme ✕), puis la carte
  // montre l'objet (_montrerObjetCarte).
  function _voirSurCarte() {
    const f = _e && _e.fiche;
    if (!f || !f.objet) return;
    const famille = f.famille, o = f.objet;
    fermer();
    _montrerObjetCarte(famille, o);
  }

  // La carte montre l'objet comme après un clic dessus, le geste 2D le plus proche : centrée sur lui (dézoomée
  // seulement s'il ne tient pas à l'écran), sa fiche ouverte sur la carte s'il en a une, contour en surbrillance
  // quelques secondes (couleur d'interaction de la charte, sans clic). La 2D ne retouche pas une forme sommet par
  // sommet : sa fiche (Convertir, Niveau, 🗑️) et l'annulation sont les gestes qu'elle offre.
  // → { centre: bool, fiche: bool } (checkup).
  function _montrerObjetCarte(famille, o) {
    const map = window.map, L = window.L, out = { centre: false, fiche: false };
    if (!map || !L || typeof window.convertCoord !== "function" || !o || !Array.isArray(o.points)) return out;
    const lls = o.points.filter(function (p) { return p && Number.isFinite(p.x) && Number.isFinite(p.y); })
      .map(function (p) { return window.convertCoord(p.x, p.y); });
    if (!lls.length) return out;
    const b = L.latLngBounds(lls);
    try {
      const z = Math.min(map.getZoom(), map.getBoundsZoom(b, false, L.point(80, 80)));
      map.setView(b.getCenter(), z, { animate: false });
      out.centre = true;
    } catch (err) { console.warn("[Vue3D] carte non centrée sur l'objet :", err && err.message); }
    // 🩸 Un tracé hors de l'écran au dernier rendu n'a pas sa zone de clic sur la carte (road.js > renderRoads) :
    // rendu refait une fois la carte centrée.
    if (famille === "roads" && typeof window.renderRoads === "function") {
      try { window.renderRoads(); } catch (err) { /* la fiche ne s'ouvre pas, la surbrillance reste */ }
    }
    const ferme = famille === "zones" || (famille === "structures" && !_estLigne(o.type));
    const reg = typeof window.ktaFicheObjetDe === "function" ? window.ktaFicheObjetDe(o) : null;
    if (reg && reg.layer && reg.layer._map && typeof reg.layer.openPopup === "function") {
      try { reg.layer.openPopup(ferme ? b.getCenter() : lls[Math.floor(lls.length / 2)]); out.fiche = true; }
      catch (err) { console.warn("[Vue3D] fiche de la carte non ouverte :", err && err.message); }
    }
    let col = "";
    try { col = getComputedStyle(document.documentElement).getPropertyValue("--kta-interaction").trim(); }
    catch (err) { col = ""; }
    const style = { weight: 5, opacity: 0.95, dashArray: "7 5", fill: false, interactive: false };
    if (col) style.color = col;
    const trait = (ferme ? L.polygon : L.polyline)(lls, style).addTo(map);
    let fini = false;
    const retirer = function () {
      if (fini) return;
      fini = true;
      try { map.removeLayer(trait); } catch (err) { /* carte déjà déchargée */ }
      map.off("click", retirer);
    };
    map.on("click", retirer);
    setTimeout(retirer, SURBRILLANCE_MS);
    _derniereMontre = { famille: famille, uid: o.uid || null, centre: out.centre, fiche: out.fiche,
      trait: trait, at: Date.now() };
    return out;
  }

  // ── Résultat de la recherche (🔍 de la rangée du haut, Ctrl/Cmd+K) : se tourner vers lui ───────────────────────
  // ⚠️ contrat (décision produit) : fenêtre, portée et filtres de la recherche de la carte (searchPoints.js) ;
  // le résultat choisi est pris par la vue (SearchPoints.prendreChoix, posé à l'ouverture, retiré à la fermeture) : la
  // carte dessous ne bouge pas. La vue NE se déplace PAS (cohérence avec le guidage : « Y aller » part d'où l'on est) :
  // place, niveau et mode gardés, la caméra pivote vers la cible (cap seulement, même loin ou derrière un mur ; caméra
  // rattachée en vue d'édition), puis sa fiche s'ouvre : fiche du point, ou fiche de l'objet comme un toucher, même
  // réglage 🗂️ coupé (le choix est explicite). En suivi, le cap est celui de l'appareil : le regard reste tenu vers la
  // cible tant que cette fiche est ouverte (e.regard, _lireTracker), le suivi continue. Objet d'un autre niveau : pivot
  // vers sa position en plan, le bandeau du niveau le dit (_annoncerAutreNiveau). Cible : le point précis d'un POI
  // (KtaPoiPrecis.cible), le milieu d'un tracé ou d'une structure en ligne (à mi-longueur), le centre des sommets
  // d'une zone ou d'une structure (celui de la carte). « 📍 Je suis ici » de la fiche, lui, y pose la vue
  // (trackerRecale → _placerPres). Une greffe qui coupe les fiches (jeu) refuse : 🔍 caché, choix refusé avec un toast.
  const ALLER = { recul: [2, 3.5, 5, 8], directions: 12 };
  const FAMILLE_RECHERCHE = { road: "roads", zone: "zones", structure: "structures" };

  function _rechercheDispo() { return typeof window.ouvrirRecherche === "function" && _permisGreffe("fiches"); }

  function _ouvrirRecherche() {
    if (!_e || !_rechercheDispo()) return false;
    _basculerReglages(false);
    window.ouvrirRecherche();
    return true;
  }

  // Point à mi-longueur d'une ligne (px plan).
  function _milieuLigne(pts) {
    const l = [];
    let tot = 0;
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      l.push(d); tot += d;
    }
    let r = tot / 2;
    for (let i = 1; i < pts.length; i++) {
      if (l[i - 1] > 0 && r <= l[i - 1]) {
        const t = r / l[i - 1];
        return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t };
      }
      r -= l[i - 1];
    }
    return { x: pts[0].x, y: pts[0].y };
  }

  // Niveau où aller voir `o` : celui de la vue s'il en est (zone ou POI sur plusieurs niveaux), sinon le sien (un
  // tracé jonction : son niveau de départ). null : plan à un niveau.
  function _niveauCible(o) {
    const e = _e;
    if (!Number.isInteger(e.niveau)) return null;
    let l;
    if (o.type === "jonction" && (Number.isInteger(o.fromLevel) || Number.isInteger(o.toLevel))) {
      l = [o.fromLevel, o.toLevel].filter(Number.isInteger);
    } else {
      const lv = Number.isInteger(o.level) ? o.level : 0;
      l = typeof window.ktaNiveauxObjet === "function" ? window.ktaNiveauxObjet(o) : [];
      l = [lv].concat(l.filter(function (n) { return n !== lv; }));
    }
    return l.indexOf(e.niveau) >= 0 ? e.niveau : l[0];
  }

  function _cibleRecherche(c) {
    const o = c && c.item;
    if (!o) return null;
    const ok = function (p) { return !!p && Number.isFinite(p.x) && Number.isFinite(p.y); };
    if (c.kind === "point") {
      if (!ok(o)) return null;
      const P = window.KtaPoiPrecis, q = P && typeof P.cible === "function" ? P.cible(o) : o;
      return ok(q) ? { x: q.x, y: q.y } : { x: o.x, y: o.y };
    }
    const f = FAMILLE_RECHERCHE[c.kind], pts = Array.isArray(o.points) ? o.points.filter(ok) : [];
    if (!f || !pts.length) return null;
    if (f === "roads" || (f === "structures" && _estLigne(o.type))) return _milieuLigne(pts);
    let x = 0, y = 0;
    pts.forEach(function (p) { x += p.x; y += p.y; });
    return { x: x / pts.length, y: y / pts.length };
  }

  // Cap (°) de la place vers t (px plan) ; null si t est sous les pieds (cap gardé).
  function _capVers(t) {
    const e = _e, dx = t.x - e.pos.x, dy = t.y - e.pos.y;
    if (Math.hypot(dx, dy) < 0.05 * e.sc) return null;
    return (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
  }

  // Place devant la cible t (px plan) → { x, y, cap }. Vue d'édition : à ALLER.recul[0] m, cap gardé (la caméra vise
  // 2 m devant la place : la cible au centre). Hauteur d'yeux : la première place libre (_coince, structures comprises)
  // à ALLER.recul m, du côté d'où l'on vient d'abord, face à la cible ; aucune : le point libre le plus proche.
  function _placeDevant(t) {
    const e = _e, sc = e.sc;
    if (e.vue === "plongee") {
      const a = e.cap * Math.PI / 180, d = ALLER.recul[0] * sc;
      return { x: t.x - Math.sin(a) * d, y: t.y + Math.cos(a) * d, cap: e.cap };
    }
    const face = function (x, y) {
      return Math.hypot(t.x - x, t.y - y) < 0.05 * sc ? e.cap :
        (Math.atan2(t.x - x, -(t.y - y)) * 180 / Math.PI + 360) % 360;
    };
    const a0 = Math.atan2(e.pos.y - t.y, e.pos.x - t.x);
    for (let i = 0; i < ALLER.recul.length; i++) {
      const d = ALLER.recul[i] * sc;
      for (let k = 0; k < ALLER.directions; k++) {
        // Du côté d'où l'on vient, puis en s'en écartant de part et d'autre (0, +30°, −30°, +60°…).
        const pas = Math.ceil(k / 2) * (k % 2 ? 1 : -1), a = a0 + pas * 2 * Math.PI / ALLER.directions;
        const x = t.x + Math.cos(a) * d, y = t.y + Math.sin(a) * d;
        if (!_coince(x, y, true)) return { x: x, y: y, cap: face(x, y) };
      }
    }
    const p = _pointLibre(t.x, t.y, true) || { x: t.x, y: t.y };
    return { x: p.x, y: p.y, cap: face(p.x, p.y) };
  }

  // Résultat choisi (SearchPoints.prendreChoix) → true : pris (la carte ne le montre pas).
  function _choixRecherche(c) {
    if (!_e) return false;
    if (!_permisGreffe("fiches")) { _toast(_t("vue3d.rechercheGreffe"), "info"); return true; }
    allerA(c);
    return true;
  }

  // c : { kind ("point" | "road" | "zone" | "structure"), item, layerId } (le choix de la recherche, un favori). → true
  // si la vue s'est tournée vers l'objet (fiche ouverte ou non : objet masqué).
  function allerA(c) {
    const e = _e;
    if (!e || !c || !c.item || e.geste) return false;
    const t = _cibleRecherche(c);
    if (!t) { _toast(_t("vue3d.rechercheSansPlace"), "info"); return false; }
    const f = FAMILLE_RECHERCHE[c.kind];
    let o = c.item;
    // L'objet tel que la vue le lit (POI d'un calque : la recherche a pu le lire dans le fichier du calque).
    if (f) o = _retrouver(_tab(_lecteurs(f)[0]).concat(_tab(_lecteurs(f)[1])), o) || o;
    else {
      o = _retrouver(_tab(window.getEditorPoints).concat(_tab(window.getAllEmbeddedPoints)), o) ||
        (o.layerId || !c.layerId || c.layerId === "editor" ? o : Object.assign({}, o, { layerId: c.layerId }));
    }
    const n = _niveauCible(o), autre = Number.isInteger(n) && n !== e.niveau;
    _fermerFiche();
    _ajusterAnnuler();
    _arreterSurvol("recherche");   // le survol reprendrait le regard à l'image suivante
    _rattacher();
    const cap = _capVers(t);
    if (cap !== null) e.cap = cap;
    e.recherche = { allees: (e.recherche ? e.recherche.allees : 0) + 1, kind: c.kind, cible: { x: t.x, y: t.y },
      niveau: e.niveau, niveauObjet: Number.isInteger(n) ? n : null, autreNiveau: autre,
      place: { x: e.pos.x, y: e.pos.y }, cap: e.cap, fiche: false, masque: false };
    e.sale = true;
    e.recherche.fiche = !!(f ? _ouvrirFicheObjet(_objetVu(f, o)) : _ouvrirFiche(o));
    e.regard = e.mode === "suivi" && cap !== null && e.fiche ? { x: t.x, y: t.y, fiche: e.fiche } : null;
    console.log("[Vue3D] recherche : regard vers " + c.kind + (autre ? " (niveau " + n + ")" : ""));
    if (autre) _annoncerAutreNiveau(n);
    // Objet masqué (filtre, calque, niveau décoché) : sa fiche se fermera à la première relecture (_majFicheObjet).
    else if (f && !_retrouver((e.vus && e.vus[f]) || [], o)) {
      e.recherche.masque = true;
      _toast(_t("vue3d.rechercheMasque"), "info");
    }
    return true;
  }

  // Objet choisi sur un autre niveau que celui de la vue : le bandeau du niveau (le même qu'après un passage) le dit,
  // la vue reste sur le sien.
  function _annoncerAutreNiveau(n) {
    const e = _e;
    _annoncerNiveau();
    if (!e.bandeauNiveau) return;
    e.bandeauNiveau.textContent = _t("vue3d.rechercheAutreNiveau", { n: _fmtNiveau(n), ici: _fmtNiveau(e.niveau) });
    e.bandeauNiveauFin = performance.now() + 2 * GESTE.bandeau;
  }

  // Pose la vue en libre devant t (px plan, _placeDevant) au niveau n (null : le sien), derrière le geste d'un passage
  // s'il change (niveau de la 3D seul, comme ▲ ▼ de la vue d'édition) ; apres(place) à l'arrivée. → false si refusé
  // (geste déjà en cours).
  function _placerPres(t, n, apres) {
    const e = _e;
    if (!e || e.geste) return false;
    const autre = Number.isInteger(n) && n !== e.niveau;
    const arriver = function () {
      if (_e !== e) return;   // vue fermée (ou rouverte) pendant le geste
      const cfg = window.APP_CONFIG || {};
      _passerEnLibre();
      if (Number.isInteger(n)) {
        e.niveauLibre = n;
        e.actifVu = Number.isInteger(cfg.activeLevel) ? cfg.activeLevel : 0;
      }
      if (autre) {
        e.changementsNiveau++;
        console.log("[Vue3D] placée au niveau " + n);
        _reindexer();
      }
      _rattacher();
      const p = _placeDevant(t);
      e.pos.x = p.x; e.pos.y = p.y; e.cap = p.cap;
      e.sortie = null;
      if (autre) { _majPassage(); _annoncerNiveau(); }
      e.sale = true;
      if (apres) apres(p);
    };
    if (autre && _gesteAnime) _lancerGeste(_auDessus(n, e.niveau) ? 1 : -1, arriver);
    else arriver();
    return true;
  }

  function _fermerFiche() {
    const e = _e, f = e && e.fiche;
    if (!f) return false;
    e.fiche = null;
    f.marqueur.ouvert = false;
    try { f.marqueur.emettre("popupclose", {}); } catch (err) { /* photos déjà libérées */ }
    // Focus rendu à la vue s'il était dans la fiche (sinon il tombe sur <body>, hors de la fenêtre).
    const focus = f.boite.contains(document.activeElement);
    if (f.boite.parentNode) f.boite.parentNode.removeChild(f.boite);
    if (focus) { try { e.ov.focus({ preventScroll: true }); } catch (err) { /* sans effet sur la vue */ } }
    return true;
  }

  // Origine de « Y aller » pendant la vue (interfaceItineraire.js > itineraireYAller) : mode, position, niveau et
  // cap de la 3D, ou null vue fermée. En libre, l'itinéraire part d'ici sans recaler le tracker (décision produit).
  function origineItineraire() {
    if (!_e) return null;
    return { mode: _e.mode, x: _e.pos.x, y: _e.pos.y, niveau: _e.niveau, cap: _e.cap };
  }

  // Le tracker vient d'être recalé pendant la vue (tracking.js > _notifierRecalage : « 📍 Je suis ici » d'une fiche,
  // « Ici » de « D'où pars-tu ? », Secours…) ; pt : { x, y (px plan, le point du recalage), niveau (null : plan à un
  // niveau) }. ⚠️ contrat (décision produit) : « 📍 Je suis ici » d'une fiche (`opts.dansGalerie`, fiche ouverte par
  // la recherche ou par un toucher, bulle de l'urgence) POSE la vue au point : en libre, première place libre devant
  // lui et à son niveau (_placerPres, derrière le geste d'un passage s'il change) ; en suivi, rien à faire, la vue suit
  // le tracker recalé (place et niveau, fondu du suivi). Un autre recalage ne déplace pas la place (« Ici » : le
  // tracker vient d'elle ; Secours). Dans tous les cas, la question « Je suis ici ? » de la fermeture est retirée tant
  // qu'on n'avance pas (on vient de dire où l'on est). Fermée : rien. → true si la vue est posée au point.
  function trackerRecale(opts, pt) {
    const e = _e;
    if (!e) return false;
    e.aBouge = false;
    if (e.mode === "suivi" || !(opts && opts.dansGalerie)) return false;
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return false;
    const n = Number.isInteger(pt.niveau) && e.niveau !== null ? pt.niveau : null;
    return _placerPres({ x: pt.x, y: pt.y }, n, function () {
      // La place est au tracker (à un pas près) : ni « Je suis ici ? », ni pseudo « 3D » pour l'équipe.
      e.aBouge = false; e.libreBouge = false;
      console.log("[Vue3D] « Je suis ici » : vue posée au point");
    });
  }

  // Le tracker est choisi comme départ DEPUIS la vue (« D'où pars-tu ? » → « Ma dernière position ») : en mode libre,
  // la place vient à la position RÉELLE du tracker et à son niveau, cap gardé. Appelant :
  // interfaceItineraire.js > _demanderDepart. Vue fermée ou en suivi (elle suit déjà) : rien.
  // ⚠️ contrat : rien n'est recalé ici (lecture seule du tracker) ; la place est celle du tracker au centimètre et la
  // vue n'a plus « bougé » : la fermeture ne pose pas « Je suis ici ? » tant qu'on n'avance pas. → true si posée.
  function placerSurTracker() {
    const e = _e;
    if (!e || e.mode !== "libre" || typeof window.getTrackingPosition !== "function") return false;
    const p = window.getTrackingPosition();
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
    e.pos.x = p.x; e.pos.y = p.y;
    e.aBouge = false; e.libreBouge = false;   // la place est celle du tracker : pas de pseudo « 3D » pour l'équipe
    e.sortie = null;
    const cfg = window.APP_CONFIG || {};
    if (cfg.multiLevel === true && typeof window.getTrackerLevel === "function") {
      const n = window.getTrackerLevel();
      // Comme un passage 🪜 : niveau tenu tant que le niveau actif de la carte ne change pas (_niveauCourant).
      if (Number.isInteger(n)) { e.niveauLibre = n; e.actifVu = Number.isInteger(cfg.activeLevel) ? cfg.activeLevel : 0; }
    }
    e.sale = true;
    console.log("[Vue3D] place posée sur le tracker");
    return true;
  }

  function _trackerActif() {
    return typeof window.getTrackingActif === "function" && window.getTrackingActif() === true;
  }

  // Bouton 🧭 = interrupteur « suivi » / « libre ». Grisé (mais touchable : il explique) tracker éteint.
  function _majBoutonSuivre() {
    const e = _e, b = e.boutonSuivre;
    if (!b) return;
    const dispo = _trackerActif();
    e.suiviDispo = dispo;
    b.setAttribute("aria-pressed", e.mode === "suivi" ? "true" : "false");
    b.classList.toggle("kta-v3d-inactif", !dispo);
    const t = !dispo ? _t("vue3d.suiviIndispo") : _t(e.mode === "suivi" ? "vue3d.passerLibre" : "vue3d.suivre");
    b.title = t;
    b.setAttribute("aria-label", t);
    // Mode écrit en clair : sans lui, rien ne disait qu'on était passé en libre ni comment revenir au suivi.
    // navigation = le tracker, comme son menu sur la carte ; joystick = le déplacement à la main.
    _poserIcone(b, e.mode === "suivi" ? "navigation" : "joystick",
      _t(e.mode === "suivi" ? "vue3d.etatSuivi" : "vue3d.etatLibre"));
    _majRepere();
  }

  // Mode « suivi » : position du tracker et cap de l'appareil, la même source que le mode « plan orienté »
  // (tracking.js > getPlanRelHeading, offset Nord du plan compris ; mapBearing.js la lit aussi). Tracker
  // arrêté en route : retour au mode libre, là où l'on est.
  function basculerSuivi() {
    const e = _e;
    if (!e) return false;
    if (e.mode === "suivi") { _passerEnLibre(); return true; }
    if (!_trackerActif()) {
      _majBoutonSuivre();
      if (window.OOMGuard && typeof window.OOMGuard.showToast === "function") {
        window.OOMGuard.showToast(_t("vue3d.suiviIndispo"), "warn");
      }
      return false;
    }
    suivre();
    return true;
  }

  // ── Place libre montrée à l'équipe (prise de présence) ─────────────────────────────────────────────────
  // ⚠️ contrat (décision produit) : en libre, après un déplacement à la main, la place d'où l'on regarde part à
  // l'extension de présence (KtaExtensions.positionVue3D), qui ne la remet que si l'utilisateur partage déjà sa
  // position (sinon rien ne sort) ; null en repassant en suivi et à la fermeture (_demonter) : l'équipe revoit
  // la position du tracker, qui n'est jamais recalé ici. Cadence : place arrondie, remise seulement si elle a
  // bougé de PUB_DISTANCE m, tourné de PUB_CAP° ou changé de niveau (pas un appel par image). Sans extension : rien.
  const PUB_DISTANCE = 0.5, PUB_CAP = 10;
  function _prisePresence(p) {
    const X = window.KtaExtensions;
    if (!X || typeof X.positionVue3D !== "function") return false;
    try { return X.positionVue3D(p) === true; } catch (err) { return false; }
  }
  function _publierPosition() {
    const e = _e;
    if (e.mode !== "libre" || !e.libreBouge) {
      if (e.publiee) { e.publiee = null; _prisePresence(null); }
      return;
    }
    // Survol de l'itinéraire : on n'est pas là où est la caméra, la place est retirée jusqu'à l'arrêt.
    if (e.survol) {
      if (e.publiee) { e.publiee = null; _prisePresence(null); }
      return;
    }
    const p = { x: Math.round(e.pos.x * 10) / 10, y: Math.round(e.pos.y * 10) / 10,
      niveau: Number.isInteger(e.niveau) ? e.niveau : null, cap: Math.round(e.cap) % 360 };
    const d = e.publiee;
    if (d && d.niveau === p.niveau && Math.hypot(p.x - d.x, p.y - d.y) / e.sc < PUB_DISTANCE &&
        Math.abs(((p.cap - d.cap + 540) % 360) - 180) < PUB_CAP) return;
    if (!_prisePresence(p)) return;
    e.publiee = p;
    e.publications++;
    // Dit une fois par ouverture : la place libre est vue de l'équipe (vie privée), marquée « en vue 3D ».
    // « success » (décision produit) : jamais une alerte, et toujours vu (« info » est tu par défaut, oomGuard.js).
    if (!e.publicationDite) { e.publicationDite = true; _toast(_t("vue3d.presencePartagee"), "success"); }
  }

  function _lireTracker() {
    const e = _e;
    // Regard tenu vers un résultat de la recherche (allerA) tant que sa fiche est ouverte ; sinon, la boussole.
    if (e.regard && e.regard.fiche !== e.fiche) e.regard = null;
    if (typeof window.getTrackingPosition !== "function") return;
    const p = window.getTrackingPosition();
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    // Lissage : un pas du tracker (~0,7 m d'un coup) glisse sur quelques images au lieu de sauter.
    // Sous 1 cm, la position est posée d'un coup : la scène ne se redessine plus pour rien.
    const kx = p.x - e.pos.x, ky = p.y - e.pos.y;
    if (Math.abs(kx) + Math.abs(ky) > 0.01) {
      const saut = Math.hypot(kx, ky) > 10 * e.sc, fin = Math.hypot(kx, ky) < 0.01 * e.sc;
      e.pos.x = saut || fin ? p.x : e.pos.x + kx * 0.25;
      e.pos.y = saut || fin ? p.y : e.pos.y + ky * 0.25;
      e.sale = true;
    }
    // Cap : le bruit de la boussole (écart < BRUIT_CAP) ne relance pas le rendu ; un vrai virage se suit jusqu'au
    // bout (à 0,2° près), puis la vue se repose. Sans ce seuil, on redessinait à chaque image en restant immobile.
    if (e.regard) {
      const c = _capVers(e.regard);
      if (c !== null && Math.abs(((c - e.cap + 540) % 360) - 180) > 0.2) { e.cap = c; e.sale = true; }
      e.virage = false;
    } else if (typeof window.getPlanRelHeading === "function") {
      const c = Number(window.getPlanRelHeading());
      if (Number.isFinite(c)) {
        const dc = ((c - e.cap + 540) % 360) - 180, adc = Math.abs(dc);
        if (adc > BRUIT_CAP) e.virage = true;
        if (e.virage && adc > 0.2) { e.cap = (e.cap + dc * 0.3 + 360) % 360; e.sale = true; }
        else e.virage = false;
      }
    }
  }

  // ── Boucle ─────────────────────────────────────────────────────────────────────────────────────────

  // Compteurs de la boucle (checkup : etat().boucle) : appels de _gererTuiles et de _ciblesProches, images où la
  // scène a été revue (refaites), temps JS du corps de l'image (rendu compris quand il a lieu).
  function _boucle() {
    const e = _e;
    return e.boucle || (e.boucle = { images: 0, ms: 0, tuiles: 0, cibles: 0, refaites: 0 });
  }

  // ⚠️ contrat : la boucle tourne à chaque image, mais tuiles, voisins, volumes (_sceneARefaire), 🪜 et galerie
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

  function _image(ts) {
    const e = _e;
    if (!e) return;
    e.raf = requestAnimationFrame(_image);
    const b = _boucle(), t0 = performance.now();
    _imageCorps(e, ts);
    b.images++;
    b.ms += performance.now() - t0;
  }

  function _imageCorps(e, ts) {
    const dt = e.tsPrec ? Math.min(0.1, (ts - e.tsPrec) / 1000) : 0;
    e.tsPrec = ts;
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
      if (!_suivrePente()) _suivreDebouche();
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
        e.filtresChanges = false; e.itiChange = false; e.rondsChange = false; e.distTotChange = false;
        _reindexer();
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
    _majBandeauNiveau(ts);
    _majEquipe();
    _publierPosition();
    _majGuidage(ts);
    _majMiniCarte(ts);
    if (e.perdu) return;
    _redimensionner();
    if (e.greffe) { e.greffe.appels.image++; _appelGreffe("surImage", dt); }
    if (!e.sale) return;
    e.sale = false;
    _placerCamera();
    e.renderer.render(e.scene, e.camera);
    e.images++;
    _mesurerImage(ts, dt);
    if (e.compteur) {
      e.compteurN++;
      if (ts - e.compteurT0 > 1000) {
        e.compteur.textContent = _t("vue3d.stats", { ips: Math.round(e.compteurN * 1000 / (ts - e.compteurT0)),
          tri: e.renderer.info.render.triangles, appels: e.renderer.info.render.calls });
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
  const DENSITE = { paliers: [1.5, 1.25], fenetre: 30, seuilMs: 25, seuilBasMs: 18, stables: 3, stablesMax: 12,
    memoire: 10, facteurHaut: 1.5, facteurBas: 1.15, baseMax: 34 };

  // Densité voulue : celle de l'écran (relue : la fenêtre peut changer d'écran), plafonnée, puis le cran adaptatif.
  function _densiteCible() {
    const e = _e, d = e.dens, dpr = window.devicePixelRatio || 1, base = Math.min(dpr, e.densiteMax || 2);
    const palier = d && d.cran > 0 ? DENSITE.paliers[d.cran - 1] : Infinity;
    return Math.max(Math.min(base, palier), Math.min(base, 1));
  }

  // Appelée à chaque image dessinée (dt = durée du tick en s). Seules les images dessinées sur deux ticks successifs
  // comptent : un tick au repos ou un onglet masqué ne dit rien du coût de rendu.
  function _mesurerImage(ts, dt) {
    const e = _e;
    const d = e.dens || (e.dens = { cran: 0, ms: [], dernierTs: 0, bas: 0, requis: DENSITE.stables, monte: false,
      bases: [] });
    const suite = d.dernierTs > 0 && ts - d.dernierTs <= dt * 1000 + 1 && dt < 0.1;
    d.dernierTs = ts;
    if (!suite || document.hidden) { d.ms.length = 0; return; }
    d.ms.push(dt * 1000);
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
        e.renderer.setPixelRatio(_densiteCible());
      }
    } else if (med < Math.max(DENSITE.seuilBasMs, DENSITE.facteurBas * base) && d.cran > 0) {
      if (++d.bas >= d.requis) {
        d.cran--; d.bas = 0; d.monte = true; e.sale = true;
        e.renderer.setPixelRatio(_densiteCible());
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

  // ── Interface (aucun script en ligne : écouteurs posés ici) ──────────────────────────────────────────

  // Déplacement par la place de la touche (ev.code) : ZQSD en AZERTY comme WASD en QWERTY.
  const TOUCHES = {
    ArrowUp: "av", KeyW: "av", KeyZ: "av", ArrowDown: "ar", KeyS: "ar",
    ArrowLeft: "tg", ArrowRight: "td", KeyA: "ga", KeyQ: "ga", KeyD: "dr", KeyE: "dr"
  };
  // Vue d'édition, par le caractère tapé (ev.key) : +1 = plus près (zoom), plus verticale (inclinaison).
  const TOUCHES_ZOOM = { "+": 1, "=": 1, "-": -1, "_": -1 };
  const TOUCHES_INCLINAISON = { PageUp: 1, PageDown: -1 };
  const TOUCHE_VUE = "KeyV";   // ev.code : la même place sur toutes les dispositions

  // Touches et gestes de la vue pour la fiche des raccourcis (shortcutsCheatsheet.js), lus dans les tables ci-dessus
  // et les gestes de souris de _brancher : une touche ajoutée là s'affiche dans la fiche.
  // Rend [{ id, touches: [[jeton, …], …] (une combinaison par sous-liste), edition (vue d'édition seulement) }] ;
  // jeton = ev.code (« KeyW », « ArrowUp »), ev.key (« + », « PageUp », « Escape », « Shift », « Control », « Tab »)
  // ou geste (« Molette », « ClicDroit », « Glisser »).
  // ⚠️ contrat : scripts/smoke/checkup-raccourcis.js joue chaque ligne et vérifie son effet.
  function raccourcis() {
    const par = {};
    Object.keys(TOUCHES).forEach(function (c) { (par[TOUCHES[c]] = par[TOUCHES[c]] || []).push([c]); });
    const de = function (table, sens) {
      return Object.keys(table).filter(function (k) { return table[k] === sens; }).map(function (k) { return [k]; });
    };
    return [
      { id: "avancer", touches: par.av }, { id: "reculer", touches: par.ar },
      { id: "gauche", touches: par.ga }, { id: "droite", touches: par.dr },
      { id: "tournerGauche", touches: par.tg }, { id: "tournerDroite", touches: par.td },
      { id: "courir", touches: [["Shift"]] },
      { id: "vue", touches: [[TOUCHE_VUE]] },
      { id: "zoomPlus", touches: de(TOUCHES_ZOOM, 1), edition: true },
      { id: "zoomMoins", touches: de(TOUCHES_ZOOM, -1), edition: true },
      { id: "zoomMolette", touches: [["Molette"]], edition: true },
      { id: "inclinerPlus", touches: de(TOUCHES_INCLINAISON, 1), edition: true },
      { id: "inclinerMoins", touches: de(TOUCHES_INCLINAISON, -1), edition: true },
      { id: "inclinerMolette", touches: [["Shift", "Molette"]], edition: true },
      { id: "panner", touches: [["Glisser"]], edition: true },
      { id: "cap", touches: [["ClicDroit", "Glisser"], ["Control", "Glisser"]], edition: true },
      { id: "sommet", touches: [["ClicLong", "Glisser"]], edition: true },
      { id: "tab", touches: [["Tab"]] },
      { id: "echap", touches: [["Escape"]] }
    ].map(function (r) { return { id: r.id, touches: r.touches, edition: r.edition === true }; });
  }

  // Icône(s) SVG de l'interface (ktaIcones.js) : chaîne vide si le module manque (la vue reste utilisable).
  function _ico(noms) {
    if (typeof window.ktaIcone !== "function") return "";
    return [].concat(noms).map(function (n) { return window.ktaIcone(n); }).join("");
  }
  // Icône puis libellé (nœud texte : jamais interprété comme du HTML).
  function _poserIcone(el, noms, texte) {
    el.innerHTML = _ico(noms);
    if (texte) el.appendChild(document.createTextNode(" " + texte));
  }
  // Pour etat() (checkups) : « [nom+nom] libellé », icônes SVG lues par leur classe kta-ico-<nom>.
  function _texteIco(el) {
    if (!el) return "";
    const noms = Array.prototype.map.call(el.querySelectorAll("svg.kta-ico"), function (s) {
      const c = Array.prototype.find.call(s.classList, function (x) { return x.indexOf("kta-ico-") === 0; });
      return c ? c.slice(8) : "?";
    });
    const t = el.textContent.trim();
    return (noms.length ? "[" + noms.join("+") + "]" + (t ? " " : "") : "") + t;
  }

  // `ico` : nom(s) d'icône SVG à la place du texte ; `txt` reste le libellé écrit à côté (vide = icône seule).
  function _bouton(parent, cls, txt, titre, action, ico) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "kta-v3d-btn " + cls;
    if (ico) _poserIcone(b, ico, txt); else b.textContent = txt;
    b.title = titre;
    b.setAttribute("aria-label", titre);
    if (action) b.dataset.v3d = action;
    parent.appendChild(b);
    return b;
  }

  // Commandes de déplacement (décision produit) : joystick au téléphone, pavé ▲ ▼ ◀ ▶ ↶ ↷ au PC (pointeur fin) ou
  // quand l'option « Pavé classique » est cochée sur cet appareil (config.js > getVue3DPave). `force` (ouvrir) :
  // "pave" | "joystick" (checkup).
  function _commandesVoulues(force) {
    if (force === "pave" || force === "joystick") return force;
    const fin = !!(window.matchMedia && window.matchMedia("(pointer: fine)").matches);
    const pave = typeof window.getVue3DPave === "function" && window.getVue3DPave() === true;
    return fin || pave ? "pave" : "joystick";
  }

  // Rangée du haut, à droite (row-reverse : l'ordre CSS de chaque élément dit sa place, de droite à gauche) : ✕
  // toujours au coin haut droit, même quand la rangée passe sur deux lignes au téléphone, ≡ collé à sa gauche
  // (décision produit), puis 🚨, ❓ (posé par interfaceDocs.js > _aidePoserBouton dans l'en-tête marqué
  // kta-aide-ctx-entete) et ⚙️ : une seule ligne, même au téléphone (décision produit). Suivi / libre, vue, hauteur
  // (et son − / +), rendu et boussole sont dans la tuile ⚙️ (_basculerReglages) ; le mode reste montré par une
  // pastille hors de la tuile. Ordre de tabulation = ordre du DOM. Joystick (zone gauche) posé juste après la scène,
  // tuile en dernier : tout le reste passe au-dessus du joystick, la tuile au-dessus de tout.
  function _monterDom(stats) {
    const e = _e;
    const ov = document.createElement("div");
    ov.id = "kta-vue3d";
    ov.className = "kta-vue3d";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", _t("vue3d.titre"));
    ov.tabIndex = -1;
    const cv = document.createElement("canvas");
    cv.className = "kta-v3d-canvas";
    ov.appendChild(cv);
    if (e.commandes === "joystick") {
      // Zone du pouce gauche, sous la rangée du haut et au-dessus de la boussole (css/vue3d.css) ; l'anneau attend
      // en bas de la zone et vient sous le doigt où il se pose (_brancherStick).
      const zone = document.createElement("div");
      zone.className = "kta-v3d-stick-zone";
      zone.setAttribute("role", "group");
      zone.setAttribute("aria-label", _t("vue3d.joystick"));
      const anneau = document.createElement("div");
      anneau.className = "kta-v3d-stick kta-v3d-stick-repos";
      const bouton = document.createElement("div");
      bouton.className = "kta-v3d-stick-bouton";
      anneau.appendChild(bouton);
      zone.appendChild(anneau);
      ov.appendChild(zone);
      e.stickZone = zone; e.stickAnneau = anneau; e.stickBouton = bouton;
    }
    const haut = document.createElement("div");
    haut.className = "kta-v3d-haut kta-aide-ctx-entete";
    const fermer = _bouton(haut, "kta-v3d-fermer", "✕", _t("vue3d.fermer"), "fermer");
    fermer.setAttribute("data-aide-croix", "");
    // ≡ = le panneau ≡ Filtres de la carte ; titre et pastille posés par FilterPanel.majBadge
    // (data-kta-pastille-filtres).
    // ⚠️ contrat : le glyphe du bouton de la carte (☰, interface.js > ktaFilterControl), pas ≡ (U+2261).
    e.boutonFiltres = _bouton(haut, "kta-v3d-filtres", "☰", _t("ui.filter.title"), "filtres");
    e.boutonFiltres.setAttribute("aria-label", _t("ui.filter.aria"));
    e.boutonFiltres.setAttribute("data-kta-pastille-filtres", "");
    // ⚠️ contrat : même icône que la Sortie d'urgence de la barre du haut de la carte (refonteInterface.js).
    const urgence = _bouton(haut, "kta-v3d-urgence", "", _t("ui.refonte.counter_sortie_title"), "urgence",
      "siren");
    urgence.setAttribute("aria-label", _t("ui.refonte.counter_sortie_title"));
    // ⚙️ ouvre la tuile des réglages de la vue (_basculerReglages) ; point doré si l'un n'est pas celui par défaut.
    // ⚠️ contrat : même icône que Réglages de la carte (ktaIcones.js), sinon les deux barres divergent.
    e.boutonReglages = _bouton(haut, "kta-v3d-btn-reglages", "", _t("vue3d.reglages"), "reglages", "settings");
    e.boutonReglages.setAttribute("aria-expanded", "false");
    e.boutonReglages.setAttribute("aria-controls", "kta-v3d-reglages");
    // Survol de l'itinéraire (décision produit) : petite icône entre 🔍 et ⚙️, montrée par _majBarreSurvol.
    e.boutonSurvol = _bouton(haut, "kta-v3d-survol-haut", "", _t("vue3d.survol.lancerAide"), "survol", "clapperboard");
    e.boutonSurvol.setAttribute("aria-label", _t("vue3d.survol.lancer"));
    e.boutonSurvol.setAttribute("aria-pressed", "false");
    e.boutonSurvol.hidden = true;
    // 🔍 La recherche de la carte (allerA) à hauteur d'yeux, à gauche de ⚙️ (décision produit) ; en vue d'édition, celle
    // de la tête de la colonne d'outils (_monterOutils). Montrée par _majRechercheHaut.
    e.boutonRechercheHaut = _bouton(haut, "kta-v3d-recherche", "", _t("vue3d.recherche"), "recherche", "search");
    e.boutonRechercheHaut.setAttribute("aria-keyshortcuts", "Control+K Meta+K");
    e.boutonRechercheHaut.hidden = true;
    // ⭐ Favoris (les deux vues) et ↶ Annuler / Rétablir (vue d'édition), à gauche de 🔍 (décision produit) : chacun
    // déplie un menu vertical dessous (_ouvrirMenuHaut). Montrés par _majRechercheHaut.
    e.boutonFavoris = _bouton(haut, "kta-v3d-favoris", "", _t("ui.group.favoris"), "favoris", "star");
    e.boutonFavoris.setAttribute("aria-haspopup", "menu");
    e.boutonFavoris.setAttribute("aria-expanded", "false");
    e.boutonFavoris.hidden = true;
    e.boutonHistorique = _bouton(haut, "kta-v3d-historique", "", _t("ui.group.history"), "historique", "undo-2");
    e.boutonHistorique.setAttribute("aria-haspopup", "menu");
    e.boutonHistorique.setAttribute("aria-expanded", "false");
    e.boutonHistorique.hidden = true;
    // Tuile des réglages (décision produit : la rangée du haut tient sur une ligne au téléphone) : suivi / libre, vue,
    // hauteur et son − / +, rendu, chacun écrit en clair avec son état. Petit panneau ancré sous ⚙️.
    const tuile = document.createElement("div");
    tuile.id = "kta-v3d-reglages";
    tuile.className = "kta-v3d-reglages";
    tuile.setAttribute("role", "group");
    tuile.setAttribute("aria-label", _t("vue3d.reglages"));
    tuile.hidden = true;
    e.tuileReglages = tuile;
    e.boutonSuivre = _bouton(tuile, "kta-v3d-btn-mode kta-v3d-btn-suivre", "", _t("vue3d.suivre"), "suivre",
      "navigation");
    e.boutonVue = _bouton(tuile, "kta-v3d-btn-mode kta-v3d-vue", _t("vue3d.plongee"), _t("vue3d.plongee"), "vue",
      "pencil");
    e.boutonHauteur = _bouton(tuile, "kta-v3d-btn-mode kta-v3d-btn-hauteur", "", _t("vue3d.hauteur"), "hauteur");
    e.boutonHauteur.setAttribute("aria-expanded", "false");
    // Réglage de la hauteur : − valeur +, dans la tuile sous ⛏️, ouvert par lui.
    const regl = document.createElement("div");
    regl.className = "kta-v3d-hauteur";
    regl.setAttribute("role", "group");
    regl.setAttribute("aria-label", _t("vue3d.hauteurReglage"));
    regl.hidden = true;
    e.hauteurMoins = _bouton(regl, "", "−", _t("vue3d.hauteurMoins"), "hauteurMoins");
    e.hauteurValeur = document.createElement("span");
    e.hauteurValeur.className = "kta-v3d-hauteur-valeur";
    e.hauteurValeur.setAttribute("aria-live", "polite");
    regl.appendChild(e.hauteurValeur);
    e.hauteurPlus = _bouton(regl, "", "+", _t("vue3d.hauteurPlus"), "hauteurPlus");
    tuile.appendChild(regl);
    e.reglageHauteur = regl;
    // Rendu et textures des structures (🧱, réglage de cet appareil, actif par défaut) côte à côte : la tuile tient
    // au téléphone en hauteur (393 × 852 : elle finit au-dessus des boutons + − ▲ ▼ de la vue plongeante).
    const ligneRendu = document.createElement("div");
    ligneRendu.className = "kta-v3d-reglages-ligne";
    tuile.appendChild(ligneRendu);
    e.boutonRendu = _bouton(ligneRendu, "kta-v3d-btn-mode kta-v3d-btn-rendu", "", "", "rendu");
    e.boutonTextures = _bouton(ligneRendu, "kta-v3d-btn-mode kta-v3d-btn-textures", "", _t("vue3d.texturesMontrer"),
      "textures");
    const icT = document.createElement("span");
    icT.className = "kta-v3d-btn-icone";
    icT.setAttribute("aria-hidden", "true");
    icT.innerHTML = _ico("brick-wall");
    e.boutonTextures.appendChild(icT);
    e.boutonTextures.appendChild(document.createTextNode(_t("vue3d.texturesNom")));
    // Textures HD (réglage de cet appareil, coupé par défaut au doigt) : à côté de 🧱, grisé tant qu'il est coupé.
    e.boutonTexturesHD = _bouton(ligneRendu, "kta-v3d-btn-mode kta-v3d-btn-textures-hd", _t("vue3d.texturesHdNom"),
      _t("vue3d.texturesHdMontrer"), "texturesHD", "sparkles");
    // Lignes au sol (rubans des tracés, liseré des galeries, ronds) : 3D seulement, l'itinéraire reste.
    const ligneSol = document.createElement("div");
    ligneSol.className = "kta-v3d-reglages-ligne";
    tuile.appendChild(ligneSol);
    e.boutonLignesSol = _bouton(ligneSol, "kta-v3d-btn-mode kta-v3d-btn-lignessol", "", _t("vue3d.lignesSolMontrer"),
      "lignesSol");
    const icLs = document.createElement("span");
    icLs.className = "kta-v3d-btn-icone";
    icLs.setAttribute("aria-hidden", "true");
    icLs.innerHTML = _ico("route");
    e.boutonLignesSol.appendChild(icLs);
    e.boutonLignesSol.appendChild(document.createTextNode(_t("vue3d.lignesSolNom")));
    e.boutonLignesSol.setAttribute("aria-pressed", _lignesSol() ? "true" : "false");
    // Boussole et mini-carte montrées ou non (réglages de cet appareil, montrées par défaut), côte à côte, même
    // raison ; guidage et fiches sur la ligne suivante.
    const ligne = document.createElement("div");
    ligne.className = "kta-v3d-reglages-ligne";
    tuile.appendChild(ligne);
    // Boussole : la rose de la boussole 2D en icône.
    e.boutonBoussole = _bouton(ligne, "kta-v3d-btn-mode kta-v3d-btn-boussole", "", _t("vue3d.boussoleMontrer"),
      "boussole");
    const ic = document.createElement("img");
    ic.src = "icon/compass.svg"; ic.alt = ""; ic.className = "kta-v3d-btn-icone"; ic.draggable = false;
    e.boutonBoussole.appendChild(ic);
    e.boutonBoussole.appendChild(document.createTextNode(_t("vue3d.boussoleNom")));
    // Mini-carte : le médaillon en haut à droite (_appliquerMiniCarte).
    e.boutonMiniCarte = _bouton(ligne, "kta-v3d-btn-mode kta-v3d-btn-minicarte", "", _t("vue3d.miniCarteMontrer"),
      "miniCarte");
    const icM = document.createElement("span");
    icM.className = "kta-v3d-btn-icone";
    icM.setAttribute("aria-hidden", "true");
    icM.innerHTML = _ico("map");
    e.boutonMiniCarte.appendChild(icM);
    e.boutonMiniCarte.appendChild(document.createTextNode(_t("vue3d.miniCarteNom")));
    // Fiches des objets au toucher (structure, zone, tracé ; jamais les POI) : réglage de cet appareil, coupé par
    // défaut au doigt (config.js > getVue3DFichesObjets). Guidage (bandeau et chevrons, pas l'itinéraire) à sa gauche.
    const ligneF = document.createElement("div");
    ligneF.className = "kta-v3d-reglages-ligne";
    tuile.appendChild(ligneF);
    e.boutonGuidage = _bouton(ligneF, "kta-v3d-btn-mode kta-v3d-btn-guidage", "", _t("vue3d.guidageMontrer"),
      "guidage");
    const icG = document.createElement("span");
    icG.className = "kta-v3d-btn-icone";
    icG.setAttribute("aria-hidden", "true");
    icG.innerHTML = _ico("signpost");
    e.boutonGuidage.appendChild(icG);
    e.boutonGuidage.appendChild(document.createTextNode(_t("vue3d.guidageNom")));
    e.boutonFiches = _bouton(ligneF, "kta-v3d-btn-mode kta-v3d-btn-fiches", "", _t("vue3d.fichesMontrer"),
      "fichesObjets");
    const icF = document.createElement("span");
    icF.className = "kta-v3d-btn-icone";
    icF.setAttribute("aria-hidden", "true");
    icF.innerHTML = _ico("info");
    e.boutonFiches.appendChild(icF);
    e.boutonFiches.appendChild(document.createTextNode(_t("vue3d.fichesNom")));
    // Portée, intensité et faisceau de la lampe : curseurs libres (réglages de cet appareil : reglerPortee,
    // reglerLampe, reglerFaisceau), valeur écrite à côté ; flèches, Origine et Fin au clavier (le clavier de la vue
    // leur laisse leurs touches, _brancher). Grisés pendant une greffe qui fige les réglages (_majCurseur).
    const curseur = function (id, icone, nom, aide, b, pas, valeur) {
      const ligne = document.createElement("div");
      ligne.className = "kta-v3d-curseur";
      const lab = document.createElement("label");
      lab.className = "kta-v3d-curseur-nom";
      lab.htmlFor = id;
      _poserIcone(lab, icone, _t(nom));
      const c = document.createElement("input");
      c.type = "range";
      c.id = id;
      c.className = "kta-v3d-curseur-champ";
      c.min = String(b.min); c.max = String(b.max); c.step = String(pas);
      c.value = String(valeur);
      c.title = _t(aide);
      const val = document.createElement("span");
      val.className = "kta-v3d-curseur-valeur";
      val.setAttribute("aria-hidden", "true");   // dite par aria-valuetext du curseur
      ligne.appendChild(lab); ligne.appendChild(c); ligne.appendChild(val);
      tuile.appendChild(ligne);
      return [c, val];
    };
    const lv = _lampeEnVigueur();
    let cc = curseur("kta-v3d-portee", "telescope", "vue3d.portee", "vue3d.porteeAide", PORTEE, 1, e.distance);
    e.curseurPortee = cc[0]; e.porteeValeur = cc[1];
    cc = curseur("kta-v3d-lampe", "lightbulb", "vue3d.lampe", "vue3d.lampeAide", REGLAGE_LAMPE.intensite, 5, lv.intensite);
    e.curseurLampe = cc[0]; e.lampeValeur = cc[1];
    cc = curseur("kta-v3d-faisceau", "flashlight", "vue3d.faisceau", "vue3d.faisceauAide", REGLAGE_LAMPE.faisceau, 1,
      lv.faisceau);
    e.curseurFaisceau = cc[0]; e.faisceauValeur = cc[1];
    _majPortee();
    // Plein jour et Limiter la portée : interrupteurs (aria-pressed : reglerPleinJour, limiterPortee), comme le suivi
    // ou le guidage, côte à côte (la tuile tient au téléphone en hauteur).
    const ligneJ = document.createElement("div");
    ligneJ.className = "kta-v3d-reglages-ligne";
    tuile.appendChild(ligneJ);
    e.boutonJour = _bouton(ligneJ, "kta-v3d-btn-mode kta-v3d-btn-jour", "", _t("vue3d.lampeJour"), "pleinJour");
    const icJ = document.createElement("span");
    icJ.className = "kta-v3d-btn-icone";
    icJ.setAttribute("aria-hidden", "true");
    icJ.innerHTML = _ico("sun");
    e.boutonJour.appendChild(icJ);
    e.boutonJour.appendChild(document.createTextNode(_t("vue3d.lampeJour")));
    e.boutonLimiter = _bouton(ligneJ, "kta-v3d-btn-mode kta-v3d-btn-limiter", "", _t("vue3d.limiter"), "limiter");
    const icL = document.createElement("span");
    icL.className = "kta-v3d-btn-icone";
    icL.setAttribute("aria-hidden", "true");
    icL.innerHTML = _ico("shield");
    e.boutonLimiter.appendChild(icL);
    e.boutonLimiter.appendChild(document.createTextNode(_t("vue3d.limiterNom")));
    _majLampe();
    _majLimiter();
    // 🏗️ Niveaux montrés (reglerNiveauxVus) : trois choix côte à côte, plan multi-niveau seulement (_majNiveauxVus).
    const ligneN = document.createElement("div");
    ligneN.className = "kta-v3d-reglages-ligne kta-v3d-niveaux-vus";
    ligneN.setAttribute("role", "group");
    ligneN.setAttribute("aria-label", _t("vue3d.niveauxVusTitre"));
    tuile.appendChild(ligneN);
    const nomN = document.createElement("span");
    nomN.className = "kta-v3d-niveaux-vus-nom";
    nomN.setAttribute("aria-hidden", "true");
    _poserIcone(nomN, "m-niveaux", _t("vue3d.niveauxVusNom"));
    ligneN.appendChild(nomN);
    e.ligneNiveauxVus = ligneN;
    e.boutonsNiveauxVus = ["voisins", "tous", "mien"].map(function (k) {
      const b = _bouton(ligneN, "kta-v3d-btn-mode kta-v3d-btn-niveaux", _t("vue3d.niveauxVus." + k),
        _t("vue3d.niveauxVus." + k + "Aide"), "niveauxVus");
      b.dataset.niveauxVus = k;
      return b;
    });
    const ligneE = document.createElement("div");
    ligneE.className = "kta-v3d-reglages-ligne";
    tuile.appendChild(ligneE);
    e.ligneEstomper = ligneE;
    e.boutonEstomper = _bouton(ligneE, "kta-v3d-btn-mode kta-v3d-btn-estomper", "", _t("vue3d.estomperAide"),
      "estomper");
    const icE = document.createElement("span");
    icE.className = "kta-v3d-btn-icone";
    icE.setAttribute("aria-hidden", "true");
    icE.innerHTML = _ico("cloud-fog");
    e.boutonEstomper.appendChild(icE);
    e.boutonEstomper.appendChild(document.createTextNode(_t("vue3d.estomperNom")));
    // Capture de la vue : une ligne seule en bas de la tuile (la rangée du haut tient déjà 9 boutons au téléphone).
    const ligneC = document.createElement("div");
    ligneC.className = "kta-v3d-reglages-ligne";
    tuile.appendChild(ligneC);
    e.boutonCapturer = _bouton(ligneC, "kta-v3d-btn-mode kta-v3d-btn-capturer", "", _t("vue3d.capturerAide"),
      "capturer");
    const icC = document.createElement("span");
    icC.className = "kta-v3d-btn-icone";
    icC.setAttribute("aria-hidden", "true");
    icC.innerHTML = _ico("camera");
    e.boutonCapturer.appendChild(icC);
    e.boutonCapturer.appendChild(document.createTextNode(_t("vue3d.capturerNom")));
    _majNiveauxVus();
    ov.appendChild(haut);
    e.haut = haut;
    // Mode suivi / libre toujours visible hors de la tuile (c'est ce qui compte en marchant) : pastille discrète en
    // haut à gauche, non touchable (la bascule est dans la tuile, et la scène reste touchable autour).
    const indic = document.createElement("div");
    indic.className = "kta-v3d-mode-indic";
    indic.setAttribute("role", "status");
    ov.appendChild(indic);
    e.indicMode = indic;
    // Bandeau sous la rangée du haut : guidage de l'itinéraire (_majBandeau) ; les toasts de l'app et la fiche d'un
    // POI passent dessous (_majSousHaut).
    const bandeau = document.createElement("div");
    bandeau.className = "kta-v3d-bandeau";
    bandeau.setAttribute("aria-live", "polite");
    bandeau.hidden = true;
    ov.appendChild(bandeau);
    e.bandeau = bandeau;
    if (e.commandes === "pave") {
      const pad = document.createElement("div");
      pad.className = "kta-v3d-pad";
      _bouton(pad, "kta-v3d-tg", "↶", _t("vue3d.tournerGauche"), "tg");
      _bouton(pad, "kta-v3d-av", "▲", _t("vue3d.avancer"), "av");
      _bouton(pad, "kta-v3d-td", "↷", _t("vue3d.tournerDroite"), "td");
      _bouton(pad, "kta-v3d-ga", "◀", _t("vue3d.pasGauche"), "ga");
      _bouton(pad, "kta-v3d-ar", "▼", _t("vue3d.reculer"), "ar");
      _bouton(pad, "kta-v3d-dr", "▶", _t("vue3d.pasDroite"), "dr");
      ov.appendChild(pad);
      e.pave = pad;
      ov.classList.add("kta-v3d-avec-pave");   // le bandeau de mesure passe au-dessus du pavé (css)
    }
    // Zoom et inclinaison (vue plongeante seulement) : + − à gauche de ▲ ▼, en bas à droite (la tuile ⚙️ ouverte ne
    // les recouvre pas). Ordre du DOM = ordre de tabulation : +, ▲, −, ▼ (grille de deux colonnes).
    const incl = document.createElement("div");
    incl.className = "kta-v3d-incl";
    incl.hidden = true;
    e.zoomPlus = _bouton(incl, "kta-v3d-btn-petit", "+", _t("vue3d.zoomPlus"), "zoomPlus");
    _bouton(incl, "kta-v3d-btn-petit", "▲", _t("vue3d.inclinaisonPlus"), "inclPlus");
    e.zoomMoins = _bouton(incl, "kta-v3d-btn-petit", "−", _t("vue3d.zoomMoins"), "zoomMoins");
    _bouton(incl, "kta-v3d-btn-petit", "▼", _t("vue3d.inclinaisonMoins"), "inclMoins");
    ov.appendChild(incl);
    e.boutonsIncl = incl;
    // ⌖ : caméra de la vue plongeante ramenée sur la place, au-dessus de la grille ; montré caméra détachée seulement.
    e.boutonPlace = _bouton(ov, "kta-v3d-btn-petit kta-v3d-place", "⌖", _t("vue3d.surPlace"), "place");
    e.boutonPlace.hidden = true;
    // Niveau en vue d'édition (_majNiveauEdition) : ▲ niveau ▼ à gauche, sous la rangée du haut.
    const nivE = document.createElement("div");
    nivE.className = "kta-v3d-niveau-edition";
    nivE.setAttribute("role", "group");
    nivE.setAttribute("aria-label", _t("vue3d.niveauEdition"));
    nivE.hidden = true;
    e.niveauEditionHaut = _bouton(nivE, "kta-v3d-btn-petit", "▲", _t("vue3d.niveauEditionHaut"), "niveauEditionHaut");
    e.niveauEditionValeur = document.createElement("span");
    e.niveauEditionValeur.className = "kta-v3d-niveau-edition-valeur";
    e.niveauEditionValeur.setAttribute("aria-live", "polite");
    nivE.appendChild(e.niveauEditionValeur);
    e.niveauEditionBas = _bouton(nivE, "kta-v3d-btn-petit", "▼", _t("vue3d.niveauEditionBas"), "niveauEditionBas");
    ov.appendChild(nivE);
    e.boiteNiveauEdition = nivE;
    // Bandeau de la mesure 📐 en cours (_majBandeauMesure) : en bas, entre la boussole et la grille, lu à voix haute.
    const mes = document.createElement("div");
    mes.className = "kta-v3d-mesure";
    mes.setAttribute("role", "status");
    mes.setAttribute("aria-live", "polite");
    mes.hidden = true;
    ov.appendChild(mes);
    e.bandeauMesure = mes;
    // Rose des vents (image de la boussole 2D, précachée).
    const bous = document.createElement("div");
    bous.className = "kta-v3d-boussole";
    bous.setAttribute("role", "img");
    bous.setAttribute("aria-label", _t("vue3d.boussole"));
    const rose = document.createElement("img");
    rose.className = "kta-v3d-rose";
    rose.src = "icon/compass.svg";
    rose.alt = "";
    rose.draggable = false;
    bous.appendChild(rose);
    ov.appendChild(bous);
    e.rose = rose; e.boussole = bous;
    _appliquerBoussole();
    // Mini-carte : après la zone du joystick dans le document (agrandie au centre, elle passe au-dessus).
    _monterMiniCarte(ov);
    _appliquerGuidage();
    _appliquerFichesObjets();
    _appliquerTextures();
    if (stats) {
      e.compteur = document.createElement("div");
      e.compteur.className = "kta-v3d-stats";
      ov.appendChild(e.compteur);
    }
    // Passage vers un autre niveau (🪜), à gauche, montré près d'un passage en mode libre (_majPassage).
    const niv = document.createElement("div");
    niv.className = "kta-v3d-niveaux";
    niv.setAttribute("role", "group");
    niv.setAttribute("aria-label", _t("vue3d.passage"));
    niv.hidden = true;
    ov.appendChild(niv);
    e.boiteNiveaux = niv;
    // Commandes du survol de l'itinéraire (_majBarreSurvol), en bas à droite ; vide et cachée hors survol.
    const survol = document.createElement("div");
    survol.className = "kta-v3d-survol";
    survol.setAttribute("role", "group");
    survol.setAttribute("aria-label", _t("vue3d.survol.groupe"));
    survol.hidden = true;
    ov.appendChild(survol);
    e.barreSurvol = survol;
    _monterOutils(ov);
    // 🎮 Add-ons visibles (manifeste sans `secret`, allumés dans Configuration › Add-ons) : dernière ligne de la tuile,
    // masquée tant qu'il n'y en a aucun (la rangée du haut tient sur une ligne au téléphone, décision produit).
    e.boutonAddons = _bouton(e.tuileReglages, "kta-v3d-btn-mode kta-v3d-btn-addons", _t("vue3d.addons"),
      _t("vue3d.addons"), "addons", "gamepad-2");
    e.boutonAddons.hidden = true;
    _majBoutonAddons();
    ov.appendChild(e.tuileReglages);
    document.body.appendChild(ov);
    e.ov = ov; e.cv = cv;
    document.documentElement.classList.add("kta-vue3d-ouverte");
    _majBoutonSuivre();
    _majHauteur();
    if (window.FilterPanel && typeof window.FilterPanel.majBadge === "function") window.FilterPanel.majBadge();
    _majSousHaut();
    _majBarreSurvol();
  }

  // ── Tuile des réglages (⚙️) ─────────────────────────────────────────────────────────────────────────
  // Ouverte sous ⚙️, alignée à droite ; fermée par ⚙️, Échap ou un toucher ailleurs dans la vue (_brancher).
  function _basculerReglages(ouvrir) {
    const e = _e, t = e && e.tuileReglages;
    if (!t) return false;
    const voulu = typeof ouvrir === "boolean" ? ouvrir : t.hidden;
    if (voulu) _fermerMenuHaut();
    if (voulu === !t.hidden) return voulu;
    if (voulu) {
      const b = e.boutonReglages.getBoundingClientRect(), o = e.ov.getBoundingClientRect();
      t.style.top = Math.round(b.bottom - o.top + 6) + "px";
    } else if (e.reglageHauteur && !e.reglageHauteur.hidden) {
      _basculerReglageHauteur();
    }
    t.hidden = !voulu;
    e.boutonReglages.setAttribute("aria-expanded", voulu ? "true" : "false");
    _majNiveauEdition();
    return voulu;
  }

  // Boussole montrée ou masquée (config.js > getVue3DBoussole) ; masquée, rien ne bouge autour (joystick, 🪜).
  function _appliquerBoussole() {
    const e = _e, oui = typeof window.getVue3DBoussole !== "function" || window.getVue3DBoussole() === true;
    if (e.boussole) e.boussole.hidden = !oui;
    if (e.boutonBoussole) e.boutonBoussole.setAttribute("aria-pressed", oui ? "true" : "false");
    _majRepere();
    return oui;
  }

  function _basculerBoussole() {
    const e = _e;
    if (!e) return null;
    const oui = !(e.boussole && !e.boussole.hidden);
    if (typeof window.setVue3DBoussole === "function") window.setVue3DBoussole(oui);
    else if (e.boussole) e.boussole.hidden = !oui;
    return _appliquerBoussole();
  }

  // ── Mini-carte (médaillon en haut à droite) ──────────────────────────────────────────────────────────
  // ⚠️ contrat (décision produit) : un canvas 2D dessiné à partir des objets que la scène a déjà lus (_reindexer :
  // mêmes filtres ≡ de la carte, niveau ACTIF de la 3D seulement), jamais une seconde carte Leaflet, une image du plan
  // ni une seconde caméra. Plan FIXE, nord réel en haut (sans nord calibré : le haut du plan, comme la boussole,
  // _majBoussole) ; la place = une flèche au centre qui tourne avec le cap réel, dans un cône de vue. Zones qui
  // bouchent (KtaGalerie.ZONES_BOUCHENT), structures, tracés (sans les jonctions, jamais dessinées), POI importants
  // (passage ↕ vers un autre niveau, danger, sortie : SortieUrgence.estUneSortie), itinéraire (ruban, étapes, arrivée,
  // prochaine consigne du guidage) et membres d'une extension (KtaPresences). Montrée par défaut (config.js >
  // getVue3DMiniCarte, tuile ⚙️), jamais en vue d'édition ni quand une greffe la coupe (ctx.regler({ miniCarte:
  // false })). Toucher = agrandie au centre de l'écran (sous le bandeau), toucher encore = refermée ; pincer ou la molette = rayon
  // montré (MINI_CARTE.min / max) ; aucun geste posé sur elle n'atteint la scène (_brancherMiniCarte).
  // ⚠️ contrat (css/vue3d.css) : posée sous --kta-v3d-sous-haut (rangée du haut ET bandeau de guidage visible,
  // _majSousHaut) ; sa taille cède à la hauteur qui reste, elle ne recouvre jamais le bandeau. En paysage bas, montrée
  // et pas agrandie (classe kta-v3d-mc-cote sur la vue, _majMiniCarteCote) : sous la rangée seule
  // (--kta-v3d-sous-rangee), à DROITE du bandeau, qui se rétrécit pour lui laisser la place.
  // 🩸 Ces deux variables suivent la taille de la rangée et du bandeau par un ResizeObserver (_brancher), pas
  // seulement `resize` : sur iOS, `resize` part avant la remise en page d'une rotation (bandeau encore à sa hauteur
  // de paysage), et la mini-carte restait sur le bandeau jusqu'à la consigne suivante.
  // Coût : le FOND (zones, structures, tracés, POI) est dessiné une fois dans un canvas hors écran, une fenêtre de
  // MINI_CARTE.fenetre rayons autour de la place, à la résolution du médaillon, déjà tourné vers le nord : refait au
  // changement de niveau, de filtres, de données ou de légende (_reindexer), de nord, de rayon ou de taille, ou quand
  // la place approche du bord de la fenêtre. Une mise à jour pose ce fond décalé, puis l'itinéraire, les membres et la
  // flèche : au plus toutes les MINI_CARTE.ms, seulement si la place a bougé de MINI_CARTE.bouge m, tourné de
  // BRUIT_CAP ou si quelque chose a changé. Jamais un rendu three.js de plus.
  // 🩸 Pas tout le niveau d'un coup : un réseau de 2 km à la résolution d'un médaillon dépasse ce qu'un téléphone
  // accepte pour un canvas (iOS : ~16 M pixels) ; la fenêtre est plafonnée à MINI_CARTE.fondMax px de côté.
  // `rayon` (m) par défaut, bornes ; `grande` : facteur du rayon une fois agrandie ; `fenetre` : demi-côté du fond en
  // rayons montrés ; `ms` entre deux mises à jour ; `bouge` (m) ; `densite` : pixels par px CSS au plus ; `fondMax` :
  // côté du fond (px) ; `cone` : demi-angle du cône (°) ; `traitM` : largeur d'un tracé (m), jamais moins de
  // `traitPx` px CSS ; `poiPx` : rayon d'une pastille de POI (px CSS).
  const MINI_CARTE = { rayon: 30, min: 10, max: 100, grande: 2, fenetre: 3, ms: 100, bouge: 0.3, densite: 2,
    fondMax: 2048, cone: 35, traitM: 1, traitPx: 1.5, poiPx: 8, voisinAlpha: 0.35,
    // Masse au sol : opacité du sable = masse[0] + masse[1] × |cran| (¼ clair → ¾ dense) ; sol abaissé : creux.
    masse: [0.2, 0.7], creux: 0.12 };
  let _rayonMiniCarte = MINI_CARTE.rayon;   // retenu tant que la page vit (vue refermée puis rouverte)
  let _observateursTaille = 0;              // ResizeObserver de la rangée et du bandeau branchés (checkup : 0 fermée)
  const _iconesMiniCarte = new Map();       // url → Image (icônes des POI, chargées une fois)

  function _monterMiniCarte(ov) {
    const e = _e;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "kta-v3d-minicarte";
    b.setAttribute("aria-pressed", "false");
    const cv = document.createElement("canvas");
    cv.className = "kta-v3d-minicarte-canvas";
    cv.setAttribute("aria-hidden", "true");
    b.appendChild(cv);
    ov.appendChild(b);
    e.mc = { el: b, cv: cv, ctx: cv.getContext("2d"), fond: document.createElement("canvas"), fondCtx: null,
      grande: false, taille: 0, densite: 1, fondSale: true, sale: true, t: 0, x: Number.NaN, z: Number.NaN,
      cap: Number.NaN, f: null, presences: null, pinces: new Map(), pince: null, tape: null, appui: 0,
      fonds: 0, majs: 0, msFond: 0, msFondMax: 0, msMaj: 0, msMajMax: 0, msMajSomme: 0, dernieres: [],
      fleche: 0 };
    e.mc.fondCtx = e.mc.fond.getContext("2d");
    _majLibelleMiniCarte();
  }

  function _majLibelleMiniCarte() {
    const m = _e && _e.mc;
    if (!m) return;
    const t = _t(m.grande ? "vue3d.miniCarteGrande" : "vue3d.miniCarte");
    m.el.title = t;
    m.el.setAttribute("aria-label", t);
    m.el.setAttribute("aria-pressed", m.grande ? "true" : "false");
  }

  // 🩸 vue3d.js est chargé à la demande, config.js avec la page : une page ouverte avant une mise à jour garde l'ancien
  // config.js (sans le réglage) et reçoit le nouveau vue3d.js. Sans repli, le bouton se décochait sans effet et le
  // choix ne restait pas. Repli : la même clé, lue et écrite ici (config.js reste la source quand il l'a).
  function _reglageAppareil(get, set, cle) {
    return {
      lire: function () {
        if (typeof window[get] === "function") return window[get]() === true;
        try { return localStorage.getItem(cle) !== "0"; } catch (err) { return true; }
      },
      ecrire: function (oui) {
        if (typeof window[set] === "function") { window[set](oui); return; }
        try { localStorage.setItem(cle, oui ? "1" : "0"); } catch (err) { /* stockage refusé : la session seule */ }
      }
    };
  }
  const _regMiniCarte = _reglageAppareil("getVue3DMiniCarte", "setVue3DMiniCarte", "myktamap_v3d_minicarte_v1");
  const _regLignesSol = _reglageAppareil("getVue3DLignesSol", "setVue3DLignesSol", "myktamap_v3d_lignessol_v1");

  function _miniCarteVoulue() { return _regMiniCarte.lire(); }

  // Montrée = réglage de l'appareil, hors vue d'édition, permise par la greffe. Masquée, elle se referme.
  function _appliquerMiniCarte() {
    const e = _e;
    if (!e || !e.mc) return false;
    const voulue = _miniCarteVoulue(), oui = voulue && e.vue !== "plongee" && _permisGreffe("miniCarte");
    if (e.boutonMiniCarte) e.boutonMiniCarte.setAttribute("aria-pressed", voulue ? "true" : "false");
    if (!oui && e.mc.grande) _agrandirMiniCarte(false);
    e.mc.el.hidden = !oui;
    e.mc.sale = true;
    _majMiniCarteCote();
    return oui;
  }

  // Classe kta-v3d-mc-cote sur la vue : mini-carte montrée et pas agrandie (css/vue3d.css, paysage bas : bandeau
  // rétréci, mini-carte à sa droite). La hauteur du bandeau qui en change est relue par le ResizeObserver (_brancher).
  function _majMiniCarteCote() {
    const m = _e && _e.mc, vue = m && m.el.parentNode;
    if (!vue) return;
    vue.classList.toggle("kta-v3d-mc-cote", !m.el.hidden && !m.grande);
    _majSousHaut();
  }

  function _basculerMiniCarte() {
    const e = _e;
    if (!e) return null;
    const oui = !_miniCarteVoulue();
    _regMiniCarte.ecrire(oui);
    _appliquerMiniCarte();
    return oui;
  }

  function _agrandirMiniCarte(oui) {
    const m = _e && _e.mc;
    if (!m) return false;
    const v = typeof oui === "boolean" ? oui : !m.grande;
    m.grande = v;
    m.el.classList.toggle("kta-v3d-minicarte-grande", v);
    m.sale = true;
    _majLibelleMiniCarte();
    _majMiniCarteCote();
    return v;
  }

  // Rayon montré (m) : borné, retenu pour la page.
  function _reglerRayonMiniCarte(r) {
    if (!Number.isFinite(r)) return _rayonMiniCarte;
    _rayonMiniCarte = Math.max(MINI_CARTE.min, Math.min(MINI_CARTE.max, r));
    if (_e && _e.mc) _e.mc.sale = true;
    return _rayonMiniCarte;
  }

  // Objets du niveau (_reindexer, `d` = _collecter, filtres appliqués) en mètres, avec leur emprise ; fond à refaire.
  function _donneesMiniCarte(d) {
    const e = _e, sc = e.sc, B = (window.KtaGalerie && window.KtaGalerie.ZONES_BOUCHENT) || {};
    const SU = window.SortieUrgence, formes = [], pois = [];
    const forme = function (o, cat, ferme, voisin) {
      const pts = [];
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let i = 0; i < o.points.length; i++) {
        const q = o.points[i];
        if (!q || !Number.isFinite(q.x) || !Number.isFinite(q.y)) continue;
        const x = q.x / sc, z = q.y / sc;
        pts.push(x, z);
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (z < z0) z0 = z;
        if (z > z1) z1 = z;
      }
      if (pts.length < 4) return null;
      const fo = { cat: cat, cle: o.type, pts: pts, ferme: ferme, x0: x0, z0: z0, x1: x1, z1: z1, voisin: voisin || null };
      formes.push(fo);
      return fo;
    };
    // ⚠️ contrat (décision produit) : une masse au sol n'est jamais dessinée comme un obstacle, sauf si son cran laisse
    // moins de MASSE.ramper sous le plafond (on ne passe plus) ; ses rampes en chevrons (KtaMasseSol.chevrons). Comblé et
    // effondrement : le couloir des tracés qui les traversent (pièces du modèle galerie, KtaGalerie.dansCouloir) est
    // laissé ouvert, comme en 3D.
    const G = window.KtaGalerie, CR = (G && G.CREUSABLES) || {}, niv = e.niveau === null ? undefined : e.niveau;
    let modele;
    const couloirDe = function (fo) {
      if (modele === undefined) modele = G && typeof G.modele === "function" ? G.modele(niv) : null;
      if (!modele || typeof modele.piecesPres !== "function") return [];
      return modele.piecesPres(fo.x0 * sc, fo.z0 * sc, fo.x1 * sc, fo.z1 * sc).filter(function (i) {
        return modele.pieces[i].genre !== "niche";
      }).map(function (i) {
        const out = [];
        modele.pieces[i].pts.forEach(function (q) { out.push(q[0] / sc, q[1] / sc); });
        return out;
      });
    };
    const masseDe = function (fo, z) {
      const c = typeof window.ktaCombleZone === "function" ? window.ktaCombleZone(z) : 0.5;
      fo.cran = c;
      fo.bloque = c > 0 && e.hauteur * (1 - Math.min(1, c)) < MASSE.ramper;
      const M = window.KtaMasseSol;
      fo.chevrons = M && typeof M.chevrons === "function" && Array.isArray(z.rampes) && z.rampes.length
        ? M.chevrons(z, sc).map(function (l) {
          const out = [];
          l.forEach(function (q) { out.push(q.x / sc, q.y / sc); });
          return out;
        }) : [];
    };
    // Niveaux voisins (celui du dessus et celui du dessous, ordre de ▲▼ : _niveauxEdition), mêmes filtres que la
    // carte : structures et tracés seulement, dessinés estompés SOUS le niveau actif (_dessinerFondMiniCarte).
    const ln = _niveauxEdition(), iN = ln.indexOf(e.niveau);
    if (iN >= 0) {
      [[ln[iN - 1], "dessus"], [ln[iN + 1], "dessous"]].forEach(function (v) {
        if (!Number.isInteger(v[0])) return;
        const dv = _collecter(v[0]);
        dv.structures.forEach(function (o) { forme(o, "structures", !_estLigne(o.type), v[1]); });
        dv.roads.forEach(function (r) {
          if (r.type !== "itinerary" && r.type !== "jonction") forme(r, "traces", false, v[1]);
        });
      });
    }
    // Zones : celles qui bouchent, la masse au sol, et l'eau (pas un obstacle, mais un repère qu'on voit en 3D et qui
    // aide à s'orienter ; dessinée en aplat sous les structures et les tracés).
    d.zones.forEach(function (z) {
      if (!B[z.type] && z.type !== "masse-sol" && z.type !== "eau") return;
      const fo = forme(z, "zones", true);
      if (!fo) return;
      if (z.type === "masse-sol") masseDe(fo, z);
      else if (CR[z.type]) fo.couloir = couloirDe(fo);
    });
    d.structures.forEach(function (s) { forme(s, "structures", !_estLigne(s.type)); });
    d.roads.forEach(function (r) { if (r.type !== "itinerary" && r.type !== "jonction") forme(r, "traces", false); });
    d.points.forEach(function (p) {
      const vrai = p._v3dJonction || p;
      let genre = null;
      if (_estPassage(vrai)) genre = "passage";
      else if (_estDanger(vrai)) genre = "danger";
      else if (SU && typeof SU.estUneSortie === "function" && SU.estUneSortie(vrai)) genre = "sortie";
      pois.push({ x: p.x / sc, z: p.y / sc, genre: genre || "autre", p: vrai });
    });
    // Les POI ordinaires d'abord : passages, dangers et sorties sont dessinés par-dessus.
    pois.sort(function (a, b) { return (a.genre === "autre" ? 0 : 1) - (b.genre === "autre" ? 0 : 1); });
    e.mcDonnees = { formes: formes, pois: pois };
    if (e.mc) e.mc.fondSale = true;
  }

  // Itinéraire du niveau (_itiDuNiveau : morceaux avec leurs abscisses en px) et ses marqueurs, en mètres.
  function _itiMiniCarte(morceaux) {
    const e = _e, sc = e.sc, road = _itineraire(), marques = [];
    const auNiveau = function (n) { return e.niveau === null || n === e.niveau; };
    if (road) {
      (Array.isArray(road.raccords) ? road.raccords : []).forEach(function (r) {
        if (!r || r.role !== "etape" || !r.vers || !Number.isFinite(r.vers.x)) return;
        if (auNiveau(_niveauPointIti(road, r.vers.x, r.vers.y))) {
          marques.push({ x: r.vers.x / sc, z: r.vers.y / sc, genre: "etape" });
        }
      });
      const pts = road.points.filter(function (q) { return q && Number.isFinite(q.x) && Number.isFinite(q.y); });
      const fin = pts[pts.length - 1], defaut = Number.isInteger(road.level) ? road.level : 0;
      if (fin && auNiveau(Number.isInteger(fin.level) ? fin.level : defaut)) {
        marques.push({ x: fin.x / sc, z: fin.y / sc, genre: "arrivee" });
      }
    }
    e.mcIti = { morceaux: (morceaux || []).map(function (r) {
      const pts = [], abs = [];
      r.points.forEach(function (q, i) {
        if (!q || !Number.isFinite(q.x) || !Number.isFinite(q.y)) return;
        pts.push(q.x / sc, q.y / sc);
        abs.push(r.abscisses ? r.abscisses[i] : 0);
      });
      return { pts: pts, abs: abs };
    }), marques: marques };
    if (e.mc) e.mc.sale = true;
  }

  // Point (m) de l'itinéraire du niveau à l'abscisse `s` (px depuis le début du trajet), null hors des morceaux.
  function _pointItiMiniCarte(s) {
    const it = _e.mcIti;
    if (!it || !Number.isFinite(s)) return null;
    for (let k = 0; k < it.morceaux.length; k++) {
      const m = it.morceaux[k], a = m.abs;
      for (let i = 0; i + 1 < a.length; i++) {
        if (s < a[i] || s > a[i + 1]) continue;
        const u = a[i + 1] > a[i] ? (s - a[i]) / (a[i + 1] - a[i]) : 0;
        return { x: m.pts[2 * i] + (m.pts[2 * i + 2] - m.pts[2 * i]) * u,
          z: m.pts[2 * i + 1] + (m.pts[2 * i + 3] - m.pts[2 * i + 1]) * u };
      }
    }
    return null;
  }

  function _iconeMiniCarte(p) {
    let url = null;
    try {
      url = typeof window.getIconUrlForPoint === "function" ? window.getIconUrlForPoint(p) : null;
    } catch (err) { url = null; }
    if (!url) return null;
    let img = _iconesMiniCarte.get(url);
    if (!img) {
      img = new Image();
      img.decoding = "async";
      // Arrivée après le dessin du fond : il est refait à la prochaine mise à jour.
      img.onload = function () { if (_e && _e.mc) _e.mc.fondSale = true; };
      img.src = url;
      _iconesMiniCarte.set(url, img);
    }
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  function _rayonMontre() { return _rayonMiniCarte * (_e.mc.grande ? MINI_CARTE.grande : 1); }

  // Masse au sol `f` (chemin du contour déjà posé, repère en mètres) : sable du canon (`s`, aplat), opacité selon
  // |cran|, contour tireté ; sol abaissé presque transparent ; hachures de l'obstacle (`so`, inaccessible) seulement si
  // f.bloque ; chevrons des rampes. Note ce qui a été dessiné dans `vues`.
  function _masseMiniCarte(ctx, f, s, so, trait, vues) {
    const c = Number.isFinite(f.cran) ? f.cran : 0.5, sable = s.fillColor || s.color || "#888888";
    const a = c > 0 ? Math.min(1, MINI_CARTE.masse[0] + MINI_CARTE.masse[1] * Math.min(1, c)) : MINI_CARTE.creux;
    ctx.globalAlpha = a;
    ctx.fillStyle = sable;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = sable;
    ctx.lineWidth = trait * 0.5;
    ctx.setLineDash([trait * 1.2, trait * 0.9]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (f.bloque) {
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = so.fillColor || so.color || sable;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = trait * 0.4;
      ctx.beginPath();
      const pas = trait * 2.5, d = (f.x1 - f.x0) + (f.z1 - f.z0);
      for (let t = -d; t <= d; t += pas) { ctx.moveTo(f.x0 + t, f.z0); ctx.lineTo(f.x0 + t + d, f.z0 + d); }
      ctx.stroke();
      ctx.restore();
    }
    (f.chevrons || []).forEach(function (q) {
      ctx.beginPath();
      ctx.moveTo(q[0], q[1]);
      for (let i = 2; i < q.length; i += 2) ctx.lineTo(q[i], q[i + 1]);
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = s.color || sable;
      ctx.lineWidth = trait * 0.4;
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
    vues.push({ cle: "masse-sol", cran: c, alpha: +a.toFixed(3), bloque: !!f.bloque,
      chevrons: (f.chevrons || []).length, tirets: true });
  }

  // Matrice monde (m) → pixels d'un canvas de côté `cote`, centré sur (cx, cz), nord réel en haut, `k` px / m.
  function _matriceMiniCarte(cx, cz, k, cote) {
    const n = -(Number(_e.nord) || 0) * Math.PI / 180, a = k * Math.cos(n), b = k * Math.sin(n);
    return [a, b, -b, a, cote / 2 - cx * a + cz * b, cote / 2 - cx * b - cz * a];
  }

  // Fond de la fenêtre autour de la place : zones, structures, tracés (en mètres), puis POI droits (en pixels).
  function _dessinerFondMiniCarte() {
    const e = _e, m = e.mc, t0 = performance.now(), D = e.mcDonnees || { formes: [], pois: [] };
    const k = m.taille / (2 * _rayonMontre());
    const cote = Math.min(MINI_CARTE.fondMax, Math.ceil(m.taille * MINI_CARTE.fenetre));
    if (m.fond.width !== cote) { m.fond.width = cote; m.fond.height = cote; }
    const cx = e.pos.x / e.sc, cz = e.pos.y / e.sc, M = _matriceMiniCarte(cx, cz, k, cote), ctx = m.fondCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cote, cote);
    // Emprise de la fenêtre tournée : son cercle circonscrit, en mètres.
    const r = cote / 2 / k * Math.SQRT2;
    const styles = new Map();
    const style = function (cat, cle) {
      const c = cat + "|" + cle;
      if (!styles.has(c)) {
        styles.set(c, typeof window.ktaResolveStyle === "function" ? window.ktaResolveStyle(cat, cle, { flat: true })
          : null);
      }
      return styles.get(c) || {};
    };
    const trait = Math.max(MINI_CARTE.traitM, MINI_CARTE.traitPx * m.densite / k);
    ctx.setTransform(M[0], M[1], M[2], M[3], M[4], M[5]);
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    let n = 0;
    const zonesVues = [];   // checkup : ce que la mini-carte a fait de chaque zone (_etatMiniCarte)
    // Niveaux voisins d'abord, en contour estompé (dessous en tirets) : le niveau actif se lit par-dessus.
    const jv = _jetonsSombres();
    D.formes.forEach(function (f) {
      if (!f.voisin || f.x1 < cx - r || f.x0 > cx + r || f.z1 < cz - r || f.z0 > cz + r) return;
      const p = f.pts;
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
      if (f.ferme) ctx.closePath();
      ctx.globalAlpha = MINI_CARTE.voisinAlpha;
      ctx.strokeStyle = f.voisin === "dessus" ? jv.interaction : jv.neutre;
      ctx.lineWidth = trait * 0.6;
      ctx.setLineDash(f.voisin === "dessous" ? [trait * 1.5, trait * 1.5] : []);
      ctx.stroke();
      n++;
    });
    ctx.setLineDash([]);
    // Ordre de la carte : zones, puis structures, puis tracés par-dessus, puis les structures rayées (arc) au-dessus
    // des tracés qu'elles traversent (structures.js > ktaArcsAuDessus).
    ["zones", "structures", "traces", "rayees"].forEach(function (passe) {
      D.formes.forEach(function (f) {
        if (f.voisin || f.x1 < cx - r || f.x0 > cx + r || f.z1 < cz - r || f.z0 > cz + r) return;
        const cat = f.cat, s = style(cat, f.cle), p = f.pts, raye = !f.ferme && !!(s.rayures && s.rayures.color);
        if (passe === "rayees" ? !raye : (cat !== passe || raye)) return;
        ctx.beginPath();
        ctx.moveTo(p[0], p[1]);
        for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
        if (f.ferme && f.cle === "masse-sol") {
          ctx.closePath();
          _masseMiniCarte(ctx, f, s, style("zones", "inaccessible"), trait, zonesVues);
        } else if (f.ferme) {
          ctx.closePath();
          ctx.globalAlpha = Number.isFinite(s.fillOpacity) ? s.fillOpacity : 0.8;
          ctx.fillStyle = s.fillColor || s.color || "#888888";
          ctx.fill();
          if (f.couloir && f.couloir.length) {
            // Couloir creusé : effacé du remplissage, dans le contour de la zone seulement.
            ctx.save();
            ctx.clip();
            ctx.globalCompositeOperation = "destination-out";
            ctx.globalAlpha = 1;
            ctx.beginPath();
            f.couloir.forEach(function (q) {
              ctx.moveTo(q[0], q[1]);
              for (let i = 2; i < q.length; i += 2) ctx.lineTo(q[i], q[i + 1]);
              ctx.closePath();
            });
            ctx.fill();
            ctx.restore();
          }
          if (cat === "zones") zonesVues.push({ cle: f.cle, couloir: f.couloir ? f.couloir.length : 0 });
        } else {
          ctx.globalAlpha = Number.isFinite(s.opacity) ? s.opacity : 1;
          ctx.strokeStyle = s.color || s.fillColor || "#888888";
          ctx.lineWidth = cat === "traces" ? trait : trait * 0.6;
          ctx.stroke();
          if (raye && typeof window.ktaPeindreRayures === "function") {
            // 🩸 Tirets de ktaPeindreRayures en pixels (3 px au moins) : repère identité, le chemin déjà construit
            // garde sa place ; en mètres, un tiret de 3 m couvrirait l'arc entier.
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            window.ktaPeindreRayures(ctx, s.rayures.color, ctx.lineWidth * k, ctx.globalAlpha);
            ctx.setTransform(M[0], M[1], M[2], M[3], M[4], M[5]);
          }
        }
        n++;
      });
    });
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const j = _jetonsSombres(), rp = MINI_CARTE.poiPx * m.densite;
    const bords = { passage: _couleurJonction(j), danger: j.erreur, sortie: j.ok, autre: j.neutre };
    D.pois.forEach(function (q) {
      const u = M[0] * q.x + M[2] * q.z + M[4], v = M[1] * q.x + M[3] * q.z + M[5];
      if (u < -rp || v < -rp || u > cote + rp || v > cote + rp) return;
      ctx.beginPath(); ctx.arc(u, v, rp, 0, Math.PI * 2);
      ctx.fillStyle = j.fond; ctx.fill();
      ctx.lineWidth = Math.max(1, 1.5 * m.densite); ctx.strokeStyle = bords[q.genre]; ctx.stroke();
      const img = _iconeMiniCarte(q.p);
      if (img) {
        try { ctx.drawImage(img, u - rp * 0.7, v - rp * 0.7, rp * 1.4, rp * 1.4); } catch (err) { /* illisible */ }
      }
      if (q.genre === "passage") {
        // ↕ dans une pastille au coin : le passage vers un autre niveau (même marque que le panneau, _panneau).
        const bx = u + rp * 0.8, by = v - rp * 0.8, br = rp * 0.55;
        ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fillStyle = bords.passage; ctx.fill();
        ctx.fillStyle = j.fond; ctx.font = "700 " + Math.round(br * 1.6) + "px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("↕", bx, by + 1);
      }
      n++;
    });
    m.f = { x: cx, z: cz, k: k, cote: cote, nord: Number(e.nord) || 0, demi: cote / 2 / k, objets: n, zones: zonesVues };
    m.fondSale = false;
    m.fonds++;
    m.msFond = performance.now() - t0;
    m.msFondMax = Math.max(m.msFondMax, m.msFond);
  }

  // Mise à jour du médaillon, depuis _image : rien si masquée, trop tôt ou si rien n'a bougé.
  function _majMiniCarte(ts) {
    const e = _e, m = e.mc;
    if (!m || m.el.hidden || e.perdu) return;
    if (ts - m.t < MINI_CARTE.ms) return;
    const P = window.KtaPresences, pv = P && typeof P.version === "function" ? P.version() : null;
    if (pv !== m.presences) { m.presences = pv; m.sale = true; }
    // Taille du médaillon (CSS, agrandi ou non, réduit par la place qui reste) : canvas à la densité de l'écran.
    const css = m.el.clientWidth, densite = Math.min(MINI_CARTE.densite, window.devicePixelRatio || 1);
    const taille = Math.round(css * densite);
    if (!taille) return;
    if (taille !== m.taille) {
      m.taille = taille; m.densite = densite; m.cv.width = taille; m.cv.height = taille;
      m.fondSale = true; m.sale = true;
    }
    const x = e.pos.x / e.sc, z = e.pos.y / e.sc;
    const dc = Math.abs(((e.cap - m.cap + 540) % 360) - 180);
    const bouge = !(Math.hypot(x - m.x, z - m.z) < MINI_CARTE.bouge) || !(dc < BRUIT_CAP);
    if (!bouge && !m.sale && !m.fondSale) return;
    const t0 = performance.now();
    m.t = ts;
    const R = _rayonMontre(), k = taille / (2 * R), f = m.f;
    // Fond à refaire : signalé, nord ou échelle changés (pas pendant un pincement : le fond est mis à l'échelle), ou
    // place trop près du bord de la fenêtre pour y tenir le disque montré.
    if (!f || m.fondSale || f.nord !== (Number(e.nord) || 0) || (!m.pince && Math.abs(f.k / k - 1) > 0.01) ||
        Math.hypot(x - f.x, z - f.z) > f.demi - R * Math.SQRT2) {
      _dessinerFondMiniCarte();
    }
    _peindreMiniCarte(x, z, k);
    m.x = x; m.z = z; m.cap = e.cap; m.sale = false;
    m.majs++;
    m.msMaj = performance.now() - t0;
    m.msMajMax = Math.max(m.msMajMax, m.msMaj);
    m.msMajSomme += m.msMaj;
    m.dernieres.push(m.msMaj);
    if (m.dernieres.length > 30) m.dernieres.shift();
  }

  function _peindreMiniCarte(x, z, k) {
    const e = _e, m = e.mc, ctx = m.ctx, S = m.taille, f = m.f, j = _jetonsSombres(), d = m.densite;
    const ruban = _couleursIti().hexRuban;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); ctx.clip();
    ctx.globalAlpha = 0.9; ctx.fillStyle = j.fond; ctx.fillRect(0, 0, S, S); ctx.globalAlpha = 1;
    // Fond posé sous la place : son point (x, z) au centre, mis à l'échelle si le rayon a changé depuis.
    const Mf = _matriceMiniCarte(f.x, f.z, f.k, f.cote), s = k / f.k;
    const u = Mf[0] * x + Mf[2] * z + Mf[4], v = Mf[1] * x + Mf[3] * z + Mf[5];
    ctx.setTransform(s, 0, 0, s, S / 2 - u * s, S / 2 - v * s);
    ctx.drawImage(m.fond, 0, 0);
    const M = _matriceMiniCarte(x, z, k, S);
    ctx.setTransform(M[0], M[1], M[2], M[3], M[4], M[5]);
    // Itinéraire : ruban de la couleur de celui de la scène, liseré sombre (lisible sur un tracé de même teinte).
    const it = e.mcIti;
    if (it && it.morceaux.length) {
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      [[j.fond, 4], [ruban, 2.2]].forEach(function (c) {
        ctx.strokeStyle = c[0];
        ctx.lineWidth = c[1] * d / k;
        ctx.beginPath();
        it.morceaux.forEach(function (mo) {
          const p = mo.pts;
          for (let i = 0; i + 1 < p.length; i += 2) {
            if (i === 0) ctx.moveTo(p[i], p[i + 1]); else ctx.lineTo(p[i], p[i + 1]);
          }
        });
        ctx.stroke();
      });
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const rond = function (qx, qz, r, fond, bord, lw) {
      const px = M[0] * qx + M[2] * qz + M[4], py = M[1] * qx + M[3] * qz + M[5];
      ctx.beginPath(); ctx.arc(px, py, r * d, 0, Math.PI * 2);
      if (fond) { ctx.fillStyle = fond; ctx.fill(); }
      if (bord) { ctx.lineWidth = lw * d; ctx.strokeStyle = bord; ctx.stroke(); }
      return [px, py];
    };
    if (it) {
      it.marques.forEach(function (q) {
        const p = rond(q.x, q.z, q.genre === "arrivee" ? 6 : 4.5, ruban, j.fond, 1.5);
        if (q.genre === "arrivee") {
          ctx.fillStyle = j.fond; ctx.font = "700 " + Math.round(8 * d) + "px system-ui, -apple-system, sans-serif";
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText("⚑", p[0], p[1] + 0.5);
        }
      });
      // Prochaine consigne du guidage (le point que visent les chevrons) : anneau doré.
      const c = _pointItiMiniCarte(e.mcCible);
      if (c) rond(c.x, c.z, 6, null, j.accent, 2.5);
    }
    // Membres d'une extension au niveau affiché (place en direct, rien sans extension).
    const P = window.KtaPresences;
    if (P && typeof P.liste === "function") {
      let liste = [];
      try { liste = P.liste() || []; } catch (err) { liste = []; }
      liste.forEach(function (p) {
        if (typeof P.personneMasquee === "function" && P.personneMasquee(p.id)) return;
        if (e.niveau !== null && Number.isInteger(p.niveau) && p.niveau !== e.niveau) return;
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
        const col = p.couleur || (typeof P.couleurDe === "function" ? P.couleurDe(p.id) : j.interaction);
        rond(p.x / e.sc, p.y / e.sc, 4.5, col, j.fond, 1.5);
      });
    }
    // Place : cône de vue puis flèche, tournés du cap RÉEL (cap plan − nord, comme la rose).
    const reel = ((e.cap - (Number(e.nord) || 0)) % 360 + 360) % 360;
    ctx.translate(S / 2, S / 2);
    ctx.rotate(reel * Math.PI / 180);
    const cone = MINI_CARTE.cone * Math.PI / 180, rc = Math.min(S * 0.32, 48 * d);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, rc, -Math.PI / 2 - cone, -Math.PI / 2 + cone); ctx.closePath();
    ctx.globalAlpha = 0.22; ctx.fillStyle = j.accent; ctx.fill(); ctx.globalAlpha = 1;
    const L = 10 * d;
    ctx.beginPath(); ctx.moveTo(0, -L); ctx.lineTo(L * 0.7, L * 0.75); ctx.lineTo(0, L * 0.35);
    ctx.lineTo(-L * 0.7, L * 0.75); ctx.closePath();
    ctx.fillStyle = j.accent; ctx.fill();
    ctx.lineWidth = 1.5 * d; ctx.strokeStyle = j.fond; ctx.stroke();
    ctx.restore();
    m.fleche = reel;
  }

  // Gestes sur le médaillon : un toucher bref l'agrandit ou le referme, deux doigts règlent le rayon, la molette
  // aussi. ⚠️ contrat : rien n'atteint la scène, le joystick ni les gestes de la vue (propagation arrêtée, touch-action
  // none) ; un glisser d'un doigt ne fait rien (le plan reste centré sur la place).
  function _brancherMiniCarte(on) {
    const e = _e, m = e.mc, el = m.el;
    const stop = function (ev) { ev.stopPropagation(); };
    const ecart = function () {
      const it = m.pinces.values(), p = it.next().value, q = it.next().value;
      return Math.hypot(q.x - p.x, q.y - p.y);
    };
    on(el, "pointerdown", function (ev) {
      ev.stopPropagation();
      ev.preventDefault();
      m.appui = performance.now();
      m.tape = m.pinces.size ? null : { id: ev.pointerId, x: ev.clientX, y: ev.clientY, t: ev.timeStamp };
      m.pinces.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      try { el.setPointerCapture(ev.pointerId); } catch (err) { /* pointeur synthétique ou déjà relâché */ }
      if (m.pinces.size === 2) m.pince = { d0: ecart(), r0: _rayonMiniCarte };
    });
    on(el, "pointermove", function (ev) {
      ev.stopPropagation();
      const p = m.pinces.get(ev.pointerId);
      if (!p) return;
      p.x = ev.clientX; p.y = ev.clientY;
      if (m.tape && Math.hypot(ev.clientX - m.tape.x, ev.clientY - m.tape.y) > TAPE.bouge) m.tape = null;
      if (m.pince && m.pinces.size >= 2) {
        const d = ecart();
        if (d > 1) _reglerRayonMiniCarte(m.pince.r0 * m.pince.d0 / d);
      }
    });
    const lever = function (ev) {
      ev.stopPropagation();
      if (!m.pinces.delete(ev.pointerId)) return;
      const t = m.tape;
      if (ev.type === "pointerup" && t && t.id === ev.pointerId && ev.timeStamp - t.t < TAPE.ms) _agrandirMiniCarte();
      m.tape = null;
      if (m.pinces.size < 2 && m.pince) { m.pince = null; m.sale = true; }
    };
    on(el, "pointerup", lever);
    on(el, "pointercancel", lever);
    // Entrée / Espace (le navigateur n'envoie qu'un click) ; le click qui suit un toucher est ignoré (déjà joué).
    on(el, "click", function (ev) {
      ev.stopPropagation();
      if (performance.now() - m.appui < APPUI_CLIC) return;
      _agrandirMiniCarte();
    });
    on(el, "wheel", function (ev) {
      ev.stopPropagation();
      ev.preventDefault();
      _reglerRayonMiniCarte(_rayonMiniCarte * (ev.deltaY > 0 ? 1.15 : 1 / 1.15));
    }, { passive: false });
    ["touchstart", "touchmove", "contextmenu", "dblclick"].forEach(function (t) { on(el, t, stop); });
  }

  function _libererMiniCarte() {
    const m = _e && _e.mc;
    if (!m) return;
    // 🩸 iOS ne rend la mémoire d'un canvas qu'à sa remise à 0 × 0, pas quand il quitte le document.
    m.fond.width = m.fond.height = 0;
    m.cv.width = m.cv.height = 0;
  }

  function _etatMiniCarte() {
    const e = _e, m = e.mc;
    if (!m) return null;
    const r = m.el.getBoundingClientRect(), fm = e.mcDonnees ? e.mcDonnees.formes : [];
    return { montree: !m.el.hidden, voulue: _miniCarteVoulue(), grande: m.grande, rayon: _rayonMiniCarte,
      rayonMontre: _rayonMontre(), nordFond: m.f ? m.f.nord : null, fleche: +m.fleche.toFixed(1),
      fonds: m.fonds, majs: m.majs, objets: m.f ? m.f.objets : 0, coteFond: m.f ? m.f.cote : 0, taille: m.taille,
      msFond: +m.msFond.toFixed(2), msFondMax: +m.msFondMax.toFixed(2), msMaj: +m.msMaj.toFixed(2),
      msMajMax: +m.msMajMax.toFixed(2), msMajMoy: m.majs ? +(m.msMajSomme / m.majs).toFixed(3) : 0,
      msDernieres: m.dernieres.map(function (v) { return +v.toFixed(2); }),
      pois: e.mcDonnees ? e.mcDonnees.pois.map(function (q) { return q.genre; }) : [],
      formes: fm.filter(function (f) { return !f.voisin; }).length, zones: m.f ? m.f.zones : [],
      voisins: fm.filter(function (f) { return f.voisin; }).map(function (f) { return f.voisin; }),
      iti: e.mcIti ? { morceaux: e.mcIti.morceaux.length, marques: e.mcIti.marques.length,
        cible: !!_pointItiMiniCarte(e.mcCible) } : null,
      boite: { x: r.left, y: r.top, w: r.width, h: r.height },
      cote: !!m.el.parentNode && m.el.parentNode.classList.contains("kta-v3d-mc-cote"),
      observateurs: _observateursTaille };
  }

  // Guidage montré ou coupé en 3D (config.js > getVue3DGuidage) : relu au prochain passage de _majGuidage.
  function _guidageMontre() {
    return typeof window.getVue3DGuidage !== "function" || window.getVue3DGuidage() === true;
  }

  function _appliquerGuidage() {
    const e = _e, oui = _guidageMontre();
    if (e.boutonGuidage) e.boutonGuidage.setAttribute("aria-pressed", oui ? "true" : "false");
    e.guidageForce = true;
    e.sale = true;
    _majRepere();
    return oui;
  }

  // Fiches des structures, zones et tracés au toucher (config.js > getVue3DFichesObjets), lu à chaque toucher.
  function _fichesObjets() {
    return typeof window.getVue3DFichesObjets !== "function" || window.getVue3DFichesObjets() === true;
  }
  function _appliquerFichesObjets() {
    const e = _e, oui = _fichesObjets();
    if (e.boutonFiches) e.boutonFiches.setAttribute("aria-pressed", oui ? "true" : "false");
    return oui;
  }
  function _basculerFichesObjets() {
    if (!_e) return null;
    if (typeof window.setVue3DFichesObjets === "function") window.setVue3DFichesObjets(!_fichesObjets());
    return _appliquerFichesObjets();
  }

  function _basculerGuidage() {
    if (!_e) return null;
    const oui = !_guidageMontre();
    if (typeof window.setVue3DGuidage === "function") window.setVue3DGuidage(oui);
    return _appliquerGuidage();
  }

  // Structures texturées (🧱) ou aux couleurs de la légende (config.js > getVue3DTextures). Avant la scène,
  // l'état est la préférence ; ensuite celui de la vue (_materiaux).
  function _texturesActives() {
    return _e && typeof _e.textures === "boolean" ? _e.textures : _texturesVoulues();
  }

  function _appliquerTextures() {
    const e = _e;
    if (e.boutonTextures) e.boutonTextures.setAttribute("aria-pressed", _texturesActives() ? "true" : "false");
    if (e.boutonTexturesHD) {
      const hd = typeof e.hd === "boolean" ? e.hd : _hdVoulu();
      e.boutonTexturesHD.setAttribute("aria-pressed", hd ? "true" : "false");
      e.boutonTexturesHD.disabled = !_texturesActives();
    }
    _majRepere();
  }

  // Bascule des Textures HD : retenue sur l'appareil ; avec 🧱, les matériaux changent de dessin sur place
  // (_refaireCartes), les voisins suivent (_voisinsPreparer). 🧱 coupé : refusée (bouton grisé), rien n'est écrit.
  // Rend le réglage en vigueur, null vue fermée.
  function _basculerTexturesHD() {
    const e = _e;
    if (!e) return null;
    if (!_texturesActives()) return e.hd === true;
    e.hd = !e.hd;
    if (typeof window.setVue3DTexturesHD === "function") window.setVue3DTexturesHD(e.hd);
    if (e.mats) { _refaireCartes(); _voisinsPreparer(true); }
    _appliquerTextures();
    return e.hd;
  }

  // Bascule : retenue sur l'appareil, tuiles refaites sur place (la scène, la greffe et la position ne bougent pas).
  // Lignes au sol montrées (config.js > getVue3DLignesSol, montrées par défaut). ⚠️ contrat : 3D seulement ; les
  // tracés restent dans les filtres ≡, sur la carte 2D, sur la mini-carte, dans les tubes des galeries et dans le pas.
  // L'itinéraire (ruban, chevrons) n'est jamais masqué par cette option.
  function _lignesSol() { return _regLignesSol.lire(); }

  function _basculerLignesSol() {
    const e = _e;
    if (!e) return null;
    const oui = !_lignesSol();
    _regLignesSol.ecrire(oui);
    if (e.boutonLignesSol) e.boutonLignesSol.setAttribute("aria-pressed", oui ? "true" : "false");
    if (e.tuiles) _refaireTuiles();
    _majRonds();
    e.sale = true;
    return oui;
  }

  function _basculerTextures() {
    const e = _e;
    if (!e) return null;
    const oui = !_texturesActives();
    if (typeof window.setVue3DTextures === "function") window.setVue3DTextures(oui);
    e.textures = oui;
    if (e.mats) { _grainSol(e.mats, oui); e.sale = true; }
    if (e.tuiles) _refaireTuiles();
    _appliquerTextures();
    return oui;
  }

  // Pastille du mode, hors de la tuile. ⚠️ contrat (décision produit) : aucun repère sur ⚙️, même quand un réglage
  // n'est pas celui par défaut (le ≡ garde le sien : un filtre actif cache des objets).
  function _majRepere() {
    const e = _e;
    if (!e || !e.boutonReglages) return;
    const titre = _t("vue3d.reglages");
    e.boutonReglages.title = titre;
    e.boutonReglages.setAttribute("aria-label", titre);
    if (e.indicMode) {
      const suivi = e.mode === "suivi", txt = _t(suivi ? "vue3d.etatSuivi" : "vue3d.etatLibre");
      e.indicMode.innerHTML = _ico(suivi ? "navigation" : "joystick");
      e.indicMode.title = txt;
      e.indicMode.setAttribute("aria-label", txt);
      e.indicMode.classList.toggle("kta-v3d-mode-libre", !suivi);
    }
  }

  // Bas de la rangée du haut (et du bandeau s'il est montré), en px, posé sur <html> : --kta-v3d-sous-haut, sous
  // lequel css/vue3d.css descend la mini-carte, la fiche, le joystick et la pile des toasts de l'app pendant la vue ;
  // --kta-v3d-sous-rangee : sous la rangée seule (mini-carte à droite du bandeau, paysage bas). Refait par le
  // ResizeObserver de la rangée et du bandeau (_brancher), au redimensionnement et à chaque ouverture / fermeture
  // d'un réglage ou du bandeau.
  // 🩸 N'écrit que `top` du bandeau et des variables qui ne changent ni sa taille ni celle de la rangée (la largeur
  // du bandeau suit la mini-carte, dont la taille dépend de la rangée seule) : pas de boucle de l'observateur.
  function _majSousHaut() {
    const e = _e;
    if (!e || !e.haut) return;
    const rangee = e.haut.getBoundingClientRect().bottom;
    let bas = rangee;
    // 🩸 Le bandeau se place sous la rangée seule : posé sous --kta-v3d-sous-haut, qui le compte, il descendrait
    // d'autant à chaque appel.
    if (e.bandeau) e.bandeau.style.top = Math.round(rangee - e.ov.getBoundingClientRect().top + 8) + "px";
    if (e.bandeau && !e.bandeau.hidden) bas = Math.max(bas, e.bandeau.getBoundingClientRect().bottom);
    const r = Math.round(rangee + 8) + "px";
    if (r !== e.sousRangee) {
      e.sousRangee = r;
      document.documentElement.style.setProperty("--kta-v3d-sous-rangee", r);
    }
    const v = Math.round(bas + 8) + "px";
    if (v === e.sousHaut) return;
    e.sousHaut = v;
    document.documentElement.style.setProperty("--kta-v3d-sous-haut", v);
  }

  // ── Hauteur des galeries (même chiffre que ⛏️ Volume exploité) ──────────────────────────────────────

  // Hauteur de galerie d'un niveau (null : plan à un niveau), défaut sans config.js.
  function _hauteurDuNiveau(niveau) {
    const v = typeof window.getNiveauVertical === "function" ? window.getNiveauVertical(niveau).hauteurM : null;
    return v > 0 ? v : HAUTEUR_DEFAUT;
  }

  // Niveau changé (ou hauteur réglée ailleurs, ⛏️) : la scène prend la hauteur de son niveau avant d'être refaite.
  function _prendreHauteurDuNiveau() {
    const e = _e, h = _hauteurDuNiveau(e.niveau);
    if (h === e.hauteur) return;
    e.hauteur = h;
    e.oeil = _oeil(h);
    e.chevSig = null;
    if (e.boutonHauteur) _majHauteur();
  }

  function _oeil(h) { return Math.min(OEIL, Math.max(0.4, h * 0.8)); }

  // (décision produit) Plan multi-niveau : ⛏️ n'ouvre pas le − / + : il ouvre la table « Profondeur et hauteur des
  // niveaux » (profondeurNiveaux.js > ouvrirSaisie, celle de Réglages), où chaque niveau a sa hauteur — la régler seule
  // ici recalculerait les pentes des jonctions sans montrer les autres niveaux. À la fermeture, la scène est refaite.
  // reglerHauteur (API) suit la même règle : sur un tel plan elle rend la hauteur courante sans rien écrire.
  function _hauteurFigee() { return (window.APP_CONFIG || {}).multiLevel === true; }

  function _majHauteur() {
    const e = _e, txt = typeof window.formatDistance === "function" ? window.formatDistance(e.hauteur, 1)
      : e.hauteur.toFixed(1) + " m";
    // Icône de l'outil Volume exploité, dont c'est le même chiffre (↕ dit déjà « passage entre niveaux » en 2D).
    if (e.boutonHauteur) {
      _poserIcone(e.boutonHauteur, "pickaxe", txt);
      const fige = _hauteurFigee(), titre = _t(fige ? "vue3d.hauteurNiveaux" : "vue3d.hauteur");
      e.boutonHauteur.classList.toggle("kta-v3d-btn-hauteur-niveaux", fige);
      e.boutonHauteur.title = titre;
      e.boutonHauteur.setAttribute("aria-label", titre);
      if (fige && e.reglageHauteur && !e.reglageHauteur.hidden) _basculerReglageHauteur();
    }
    if (e.hauteurValeur) e.hauteurValeur.textContent = txt;
    if (e.hauteurMoins) e.hauteurMoins.disabled = e.hauteur <= HAUTEUR_REGLAGE.min;
    if (e.hauteurPlus) e.hauteurPlus.disabled = e.hauteur >= HAUTEUR_REGLAGE.max;
  }

  // Plan multi-niveau : la table des niveaux par-dessus la vue ; fermée, la scène reprend hauteurs et sols.
  function _ouvrirHauteursNiveaux() {
    if (!window.ProfondeurNiveaux || typeof window.ProfondeurNiveaux.ouvrirSaisie !== "function") return;
    window.ProfondeurNiveaux.ouvrirSaisie({ apres: function () {
      const e = _e;
      if (!e) return;
      _reindexer();
      _majMarqueursIti();
      _majItiPentes();
      _majHauteur();
      e.chevSig = null;
      e.sale = true;
    } });
  }

  function _basculerReglageHauteur() {
    const e = _e, r = e.reglageHauteur;
    if (!r || (r.hidden && _hauteurFigee())) return;   // multi-niveau : se referme, ne s'ouvre pas
    r.hidden = !r.hidden;
    e.boutonHauteur.setAttribute("aria-expanded", r.hidden ? "false" : "true");
    _majSousHaut();
  }

  // Hauteur bornée à HAUTEUR_REGLAGE et arrondie à 0,1 m, écrite pour le plan (⛏️ Volume exploité la relit), puis
  // tuiles refaites à cette hauteur (structures, tubes, remblais, murs, rideaux, plafond, œil) ; position, cap, niveau
  // et rendu gardés. Une hauteur saisie hors bornes dans ⛏️ est montrée telle quelle jusqu'au premier − / +.
  // Rend la hauteur retenue (null : vue fermée). Plan multi-niveau : sans effet, rend la hauteur courante.
  function reglerHauteur(m) {
    const e = _e;
    if (!e) return null;
    if (_hauteurFigee()) return e.hauteur;
    const v = Math.round(Math.max(HAUTEUR_REGLAGE.min, Math.min(HAUTEUR_REGLAGE.max, Number(m))) * 10) / 10;
    if (!Number.isFinite(v)) return e.hauteur;
    if (typeof window.setHauteurNiveau === "function") window.setHauteurNiveau(e.niveau, v);
    if (v !== e.hauteur) {
      e.hauteur = v;
      e.oeil = _oeil(v);
      // Galeries inclinées : leur hauteur de départ (et leur dénivelé sans sols) suit celle du niveau.
      e.pentes = _pentesDuNiveau(e.niveau, e.jonctions || []);
      e.volPassages = (e.volPassages || []).filter(function (q) {
        if (q.genre === "pente") _libererVolume(q);
        return q.genre !== "pente";
      }).concat(_volumesPentes());
      _refaireTuiles();
      _majMarqueursIti();   // étapes et 🏁 posées sur un volume : elles suivent sa hauteur
      _majItiPentes();
      e.chevSig = null;
    }
    _majHauteur();
    return v;
  }

  function _compter(o, cle) { o[cle] = (o[cle] || 0) + 1; }

  // ── Fenêtres de l'app au-dessus de la vue, clavier ──────────────────────────────────────────────────

  // Une fenêtre de l'app couvre la vue (au centre de l'écran, un élément qui n'est pas de la vue) ? Les toasts ne
  // comptent pas : ils laissent passer les touchers (pointer-events: none), elementFromPoint les ignore aussi.
  function _recouverte() {
    const e = _e, r = e.ov.getBoundingClientRect();
    const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!el && !e.ov.contains(el);
  }

  // Touche tapée dans un champ de la fiche (note, niveau) ?
  function _champFiche(ev) {
    return !!(ev.target && ev.target.closest && ev.target.closest(".kta-v3d-fiche textarea, .kta-v3d-fiche select"));
  }

  // Raccourci de la carte (shortcuts.js : E M Z S T P L B R) que la vue ne traite pas : arrêté, sinon l'édition, la
  // légende ou la recherche s'ouvrent derrière la vue. « ? » (aide-mémoire, avec Maj), un modificateur ou un champ
  // de saisie passent : shortcuts.js les ignore déjà, et le champ garde ses écouteurs.
  // 🩸 stopPropagation en capture sur document : un écouteur de document en phase de bouillonnement ne reçoit plus
  // ces lettres non plus. Un add-on qui veut une lettre de la carte l'écoute sur window en capture (mkmg : R).
  function _raccourciCarte(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey) return false;
    const t = ev.target, tag = t && t.tagName ? t.tagName.toUpperCase() : "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (t && t.isContentEditable)) return false;
    const S = window.KtaShortcuts, k = (ev.key || "").toUpperCase();
    return !!S && typeof S.listMapping === "function" && S.listMapping().some(function (m) { return m.key === k; });
  }

  // Tab reste dans la vue (fenêtre modale) : du dernier bouton on revient au premier, et inversement.
  function _tabulation(ev) {
    const e = _e, champs = e.ov.querySelectorAll("button, input, textarea, select");
    const liste = Array.prototype.filter.call(champs, function (b) {
      return !b.disabled && b.offsetParent !== null;
    });
    if (!liste.length) return;
    const i = liste.indexOf(document.activeElement), der = liste.length - 1;
    const cible = ev.shiftKey ? (i <= 0 ? liste[der] : null) : (i < 0 || i === der ? liste[0] : null);
    if (!cible) return;
    ev.preventDefault();
    ev.stopPropagation();
    cible.focus();
  }

  // ≡ = le panneau ≡ Filtres de la carte (filterPanel.js), posé par-dessus la vue : un seul état, partagé.
  function _ouvrirFiltres() {
    if (window.FilterPanel && typeof window.FilterPanel.ouvrir === "function") window.FilterPanel.ouvrir();
  }

  // 🚨 = le bouton de l'en-tête (SortieUrgence.declencher). Sans position connue du tracker, elle se demande sur la
  // carte 2D : la vue se ferme d'abord, sinon le pointeur « Où es-tu ? » resterait sous elle.
  function _urgence() {
    _arreterSurvol("urgence");
    const S = window.SortieUrgence;
    if (!S || typeof S.declencher !== "function") {
      if (window.OOMGuard && typeof window.OOMGuard.showToast === "function") {
        window.OOMGuard.showToast(_t("ui.refonte.sortie_indispo"), "error");
      }
      return;
    }
    if (typeof S.demandeLaCarte === "function" && S.demandeLaCarte()) {
      fermer().then(function () { S.declencher(); });
      return;
    }
    S.declencher();
  }

  // ── Capture de la vue en PNG ──────────────────────────────────────────────────────────────────────
  // ⚠️ contrat : l'image est celle du canvas WebGL seul (sans boutons ni bandeaux). Le tampon d'un contexte sans
  // preserveDrawingBuffer est vidé une fois l'image montrée : la scène est donc rendue ICI et lue aussitôt. Aucun coût
  // permanent, contrairement à preserveDrawingBuffer: true. Agit au click (jamais au pointerdown) : navigator.share,
  // utilisé sur iPhone par ktaEnregistrerFichier, exige une activation que le toucher ne donne qu'à son relâchement.
  // 🩸 Lecture SYNCHRONE (toDataURL → Blob), pas toBlob : son rappel arrive plus tard, et iOS peut alors refuser le
  // partage (activation expirée) et retomber sur le lien d'un Blob, celui qui est capricieux dans la PWA.
  function capturer() {
    const e = _e;
    if (!e || !e.renderer || e.perdu || !e.cv) return false;
    const d = new Date(), n2 = function (v) { return (v < 10 ? "0" : "") + v; };
    const nom = "myktamap-vue3d-" + d.getFullYear() + n2(d.getMonth() + 1) + n2(d.getDate()) + "-" +
      n2(d.getHours()) + n2(d.getMinutes()) + n2(d.getSeconds()) + ".png";
    const echec = function () { _toast(_t("vue3d.captureEchec"), "error"); };
    try {
      _placerCamera();
      e.renderer.render(e.scene, e.camera);
      const url = e.cv.toDataURL("image/png"), bin = atob(url.slice(url.indexOf(",") + 1));
      const octets = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) octets[i] = bin.charCodeAt(i);
      if (!octets.length || typeof window.ktaEnregistrerFichier !== "function") { echec(); return false; }
      window.ktaEnregistrerFichier(new Blob([octets], { type: "image/png" }), nom, function () {
        _toast(_t("vue3d.capturee", { name: nom }), "success");
      });
    } catch (err) {
      console.warn("[Vue3D] capture impossible :", err && err.message);
      echec();
      return false;
    }
    return true;
  }

  // Bouton qui agit d'un coup (au pointerdown, ou au click venu du clavier) : bascules de la tuile, − / +, zoom,
  // inclinaison, passages. Rend false pour un bouton de déplacement (maintenu) ou inconnu. `ev` absent : clavier.
  function _agirBouton(a, b, ev) {
    const e = _e;
    if (a === "vue") { basculerVue(); return true; }
    if (a === "boussole") { _basculerBoussole(); return true; }
    if (a === "miniCarte") { _basculerMiniCarte(); return true; }
    if (a === "guidage") { _basculerGuidage(); return true; }
    if (a === "fichesObjets") { _basculerFichesObjets(); return true; }
    if (a === "textures") { _basculerTextures(); return true; }
    if (a === "texturesHD") { _basculerTexturesHD(); return true; }
    if (a === "lignesSol") { _basculerLignesSol(); return true; }
    if (a === "rendu") { basculerRendu(); return true; }
    if (a === "hauteur") {
      if (_hauteurFigee()) _ouvrirHauteursNiveaux(); else _basculerReglageHauteur();
      return true;
    }
    if (a === "hauteurMoins" || a === "hauteurPlus") {
      if (ev) ev.preventDefault();
      const pas = (a === "hauteurPlus" ? e.hauteur : e.hauteur - 0.1) >= HAUTEUR_PAS_FIN ? 0.5 : 0.1;
      reglerHauteur(e.hauteur + (a === "hauteurPlus" ? pas : -pas));
      return true;
    }
    if (a === "niveauEditionHaut" || a === "niveauEditionBas") {
      niveauEdition(a === "niveauEditionHaut" ? "haut" : "bas");
      return true;
    }
    if (a === "niveauHaut" || a === "niveauBas") { changerNiveau(a === "niveauHaut" ? "haut" : "bas"); return true; }
    if (a === "niveau") {
      _allerNiveau(e.passageCibles && e.passageCibles.liste[Number(b.dataset.indice)]);
      return true;
    }
    if (a === "suivre") { basculerSuivi(); return true; }
    if (a === "inclPlus" || a === "inclMoins") {
      if (ev) ev.preventDefault();
      incliner(a === "inclPlus" ? INCLINAISON.pas * 2 : -INCLINAISON.pas * 2);
      return true;
    }
    if (a === "zoomPlus" || a === "zoomMoins") {
      if (ev) ev.preventDefault();
      zoomer(a === "zoomPlus" ? 1 / (RECUL.pas * RECUL.pas) : RECUL.pas * RECUL.pas);
      return true;
    }
    if (a === "pleinJour") { reglerPleinJour(!_lampeEnVigueur().jour); return true; }
    if (a === "limiter") { limiterPortee(!_limitee()); return true; }
    if (a === "niveauxVus") { reglerNiveauxVus(b.dataset.niveauxVus); return true; }
    if (a === "estomper") { reglerEstomper(); return true; }
    return false;
  }

  function _brancher() {
    const e = _e, l = e.ecouteurs;
    const on = function (cible, type, f, opt) { cible.addEventListener(type, f, opt); l.push([cible, type, f, opt]); };
    // Boutons maintenus (déplacement) : pointerdown → actif jusqu'au relâchement ou à la sortie du bouton.
    const relacher = function () {
      ["av", "ar", "tg", "td", "ga", "dr"].forEach(function (k) { e.touches[k] = false; });
      e.avDepuis = 0;
    };
    // 🩸 ✕, ≡ et 🚨 agissent au `click`, jamais au pointerdown : ce qui s'ouvre ou disparaît sous le doigt recevait
    // le clic du même toucher (vue retirée : 🚨 de l'en-tête dessous ; panneau ouvert : son fond, qui le referme).
    on(e.ov, "click", function (ev) {
      const b = ev.target.closest && ev.target.closest('[data-v3d]');
      const a = b && b.dataset.v3d;
      if (a === "fermer") fermer();
      else if (a === "filtres") _ouvrirFiltres();
      else if (a === "reglages") _basculerReglages();
      else if (a === "capturer") { ev.preventDefault(); capturer(); }
      else if (a === "urgence") _urgence();
      else if (a === "ficheFermer") _fermerFiche();
      else if (a === "ficheVoir") _voirSurCarte();
      else if (a === "outil") { ev.preventDefault(); _ouvrirOutil(b.dataset.groupe, b); }
      else if (a === "planSol") { ev.preventDefault(); _basculerPlanSol(); }
      else if (a === "recherche") { ev.preventDefault(); _ouvrirRecherche(); }
      else if (a === "favoris" || a === "historique") { ev.preventDefault(); _ouvrirMenuHaut(a); }
      else if (a === "annuler" || a === "retablir") { ev.preventDefault(); _historique(a); }
      else if (a === "favori") { ev.preventDefault(); _allerFavori(Number(b.dataset.favori)); }
      else if (a === "outilsPlier") {
        ev.preventDefault();
        _plierOutils(!_e.dessin.barre.classList.contains("kta-v3d-outils-plie"), true);
      } else if (a === "tracker") { ev.preventDefault(); _ouvrirTracker(); }
      else if (a === "ajusterSuppr") { ev.preventDefault(); _ajusterSupprimer(); }
      else if (a === "ajusterInserer") { ev.preventDefault(); _ajusterInserer(); }
      else if (a === "ajusterCouper") { ev.preventDefault(); _ajusterCouper(); }
      else if (a === "place") surPlace();
      else if (a === "guidAction") _actionGuidage(b.dataset.guidAction);
      else if (a === "addons") { ev.preventDefault(); _choisirAddon(); }
      else if (a === "survol") {
        ev.preventDefault();
        // Grisée (aucun itinéraire) : la toucher dit pourquoi.
        if (!_arreterSurvol("bouton")) {
          if (_survolDispo()) lancerSurvol(); else _toast(_t("survol2d.sansItineraire"), "warn");
        }
      }
      else if (a === "survolPause") { ev.preventDefault(); pauseSurvol(); }
      else if (a === "survolVitesse") { ev.preventDefault(); vitesseSurvol(b.dataset.fois); }
      else if (a === "survolArret") { ev.preventDefault(); _arreterSurvol("bouton"); }
      // Entrée / Espace sur un bouton qui agit au pointerdown (bascules de la tuile, − / +, passages) : le navigateur
      // n'envoie qu'un click. 🩸 Un toucher envoie pointerdown PUIS click : ce click-là est ignoré (même bouton,
      // pointerdown récent), sinon la bascule jouerait deux fois.
      else if (a && !(e.appui && e.appui.b === b && performance.now() - e.appui.t < APPUI_CLIC)) {
        _agirBouton(a, b, null);
      }
      // Action de la fiche qui mène ailleurs (déjà jouée par utils.js > _ktaPopupAction, en capture) : la fiche se
      // ferme, comme la bulle de la carte.
      const act = !a && ev.target.closest && ev.target.closest(".kta-v3d-fiche [data-kta-act]");
      if (act && ["ici", "aller", "etape"].indexOf(act.dataset.ktaAct) >= 0) _fermerFiche();
    });
    on(e.ov, "pointerdown", function (ev) {
      const b = ev.target.closest && ev.target.closest("[data-v3d]");
      if (!b) return;
      const a = b.dataset.v3d;
      e.appui = { b: b, t: performance.now() };
      if (a === "fermer" || a === "filtres" || a === "urgence" || a === "ficheFermer" || a === "reglages" ||
        a === "ficheVoir" || a === "outil" || a === "planSol" || a === "recherche" || a === "place" ||
        a === "guidAction" || a === "ajusterSuppr" || a === "ajusterInserer" || a === "ajusterCouper" ||
        a === "addons" || a === "favoris" || a === "historique" || a === "annuler" || a === "retablir" ||
        a === "favori" || a === "survol" || a === "survolPause" || a === "survolVitesse" || a === "survolArret" ||
        a === "outilsPlier" || a === "tracker" || a === "capturer") return;
      // Au doigt, + / − et inclinaison attendent le click : un doigt de pincement posé dessus n'agit pas (_brancher,
      // geste de la scène).
      if (ev.pointerType === "touch" && /^(zoom|incl)(Plus|Moins)$/.test(a)) { e.appui = null; return; }
      if (_agirBouton(a, b, ev)) return;
      ev.preventDefault();
      _codeBas(a === "ar");
      e.touches[a] = true;
      // Appui long sur ▲ = pas rapide (pendant de Maj au clavier). Même base de temps que requestAnimationFrame.
      if (a === "av") e.avDepuis = performance.now();
    });
    on(window, "pointerup", relacher);
    on(window, "pointercancel", relacher);
    // Survol : un toucher sur la scène ou dans la zone du joystick l'arrête (le geste continue : regard, joystick) ;
    // vu d'en haut, la scène touchée le met en pause (_survolDoigtLeve), le joystick l'arrête en marchant.
    on(e.ov, "pointerdown", function (ev) {
      const sv = e.survol;
      if (!sv) return;
      if (sv.haut) { if (ev.target === e.cv) _survolDoigtPose(ev); return; }
      if (ev.target !== e.cv && !(e.stickZone && e.stickZone.contains(ev.target))) return;
      _arreterSurvol("toucher");
    }, true);
    on(window, "pointermove", _survolDoigtBouge, true);
    on(window, "pointerup", _survolDoigtLeve, true);
    on(window, "pointercancel", _survolDoigtLeve, true);
    // Toucher ailleurs que dans la tuile ou sur ⚙️ : la tuile se ferme (le toucher garde son effet).
    on(e.ov, "pointerdown", function (ev) {
      const t = e.tuileReglages;
      if (!t || t.hidden || t.contains(ev.target) || e.boutonReglages.contains(ev.target)) return;
      _basculerReglages(false);
    }, true);
    // 🗑️ d'un ajustement ouvert : le toucher suivant hors de lui le retire ; sur la scène, il ne fait rien d'autre
    // (sauf un appui long sur un sommet : appuiScene).
    on(e.ov, "pointerdown", function (ev) {
      if (!e.ajusteMenu || e.ajusteMenu.b.contains(ev.target)) return;
      _ajusterFermerMenu();
      if (ev.target === e.cv) e.ajusteAvale = ev.pointerId;
    }, true);
    // Panneau d'un groupe de dessin ouvert : le toucher qui le ferme ne pose aucun sommet (_poserSommet). Posé avant
    // l'écouteur du panneau (interface.js > _onDocClickFlyout, qui le retire aussitôt) : il le voit encore ouvert.
    on(document, "pointerdown", function (ev) {
      const m = e.menuHaut;
      if (m && ev.target && !m.el.contains(ev.target) && !m.bouton.contains(ev.target)) _fermerMenuHaut();
    }, true);
    on(document, "pointerdown", function (ev) {
      const fly = typeof window.ktaOutilsOuverts === "function" && window.ktaOutilsOuverts();
      const dans = ev.target && ev.target.closest && ev.target.closest(".kta-group-flyout, .kta-v3d-outils");
      if (fly && !dans && e.dessin) e.dessin.avaleJusqua = performance.now() + DESSIN_AVALER;
    }, true);
    if (e.stickZone) _brancherStick(on);
    if (e.mc) _brancherMiniCarte(on);
    on(e.ov, "pointerout", function (ev) { if (ev.target.dataset && ev.target.dataset.v3d) relacher(); });
    on(window, "resize", _majRangeeSerree);
    // Photos ajoutées, supprimées ou rattachées : la vignette est relue à l'image suivante (_majVignette).
    on(window, "mktm:photos-changees", function () {
      if (!e.vignette) return;
      e.vignette.sans.clear();
      _libererVignette();
      e.sigDesencombre = null;
    });
    on(e.curseurPortee, "input", function () { reglerPortee(e.curseurPortee.value); });
    on(e.curseurLampe, "input", function () { reglerLampe(e.curseurLampe.value); });
    on(e.curseurFaisceau, "input", function () { reglerFaisceau(e.curseurFaisceau.value); });
    // Glisser sur la scène : à hauteur d'yeux, un doigt tourne (horizontal) et lève / baisse les yeux (vertical). En
    // vue plongeante, comme une carte : un doigt (la souris) déplace le point visé (_panner) au-delà de
    // TAPE.bouge px ; clic droit ou Ctrl + glisser à la souris = cap. Deux doigts, comme la carte 2D : pincer = zoom
    // (écarter = plus près), tourner = cap (le décor suit les doigts), les deux ensemble ; glisser ensemble à la
    // verticale = inclinaison seule (vers le haut = plus rasante). Le geste est tranché une fois (deux.mode) : « incl »
    // si le milieu a bougé de GESTE_SEUIL px plus que l'écart et l'arc, sinon « pince » dès que l'écart a bougé de
    // GESTE_SEUIL px ou que l'angle a franchi CAMERA_LIBRE.rot ; la rotation s'engage sans saut (comme
    // mapBearing.js > _gesteSuivre) puis suit les doigts. En suivi, le cap reste celui de l'appareil.
    // 🩸 La référence (écart, angle, milieu) est reprise à chaque changement du nombre de doigts : un doigt levé puis
    // reposé, ou un 3e doigt, ne fait jamais sauter la vue.
    // 🩸 Un doigt posé sur une commande de la vue (+ / −, colonne d'outils, zone du joystick…) pendant qu'un autre est
    // sur la scène rejoint le geste de la scène : il n'était pas compté (le pincement devenait un glisser d'un doigt)
    // et + / − zoomaient d'un coup au milieu d'un dézoom. Même chose pour le doigt posé AVANT sur une commande, quand
    // le 2e arrive sur la scène (adopter) ; d'où + / − et inclinaison qui agissent au click au doigt (un pincement
    // n'en produit pas), au pointerdown à la souris.
    const GESTE_SEUIL = 12;
    // Deux doigts : en deçà de `immobile` px depuis sa pose, un doigt n'a pas bougé ; un doigt seul tranche le geste
    // à `seul` px (l'autre resté à sa pose).
    const DEUX_DOIGTS = { immobile: 4, seul: 40 };
    const _ecartPose = function (a, b) {
      if (!a || !b) return { x: 0, y: 0, l: 0 };
      return { x: b.x - a.x, y: b.y - a.y, l: Math.hypot(b.x - a.x, b.y - a.y) };
    };
    let glisse = null, deux = null;
    const doigts = new Map();
    // Doigts posés sur une commande de la vue (pointerId → { x, y, b }), candidats à rejoindre un geste de la scène.
    const surCommande = new Map();
    // Toucher bref et immobile (< 8 px, < 0,5 s) : un panneau de POI jonction ? (_toucher).
    let tape = null;
    const reprendre = function () {
      glisse = null;
      deux = null;
      if (doigts.size !== 2) return;
      const it = doigts.values(), p = it.next().value, q = it.next().value;
      deux = { mode: null, rot: false, d0: Math.hypot(q.x - p.x, q.y - p.y), y0: (p.y + q.y) / 2,
        a0: Math.atan2(q.y - p.y, q.x - p.x), pose: new Map() };
      doigts.forEach(function (v, id) { deux.pose.set(id, { x: v.x, y: v.y }); });
    };
    // Commande que le doigt d'un geste peut traverser : tout ce qui est dans la vue sauf la saisie (curseurs de la
    // tuile, champs de la fiche), la fiche et le ＋ / 🗑️ d'un ajustement.
    const traversable = function (t) {
      if (!t || t === e.cv || !e.ov.contains(t) || !t.closest) return false;
      if (t.closest("input, select, textarea, label, .kta-v3d-fiche, .kta-ajuster-boutons")) return false;
      return !(e.tuileReglages && e.tuileReglages.contains(t));
    };
    const adopter = function (id, p) {
      if (e.stick && e.stick.id === id) {
        if (e.stick.bouge) return;   // le joystick marche déjà : il garde son doigt
        _lacherStick();
      }
      if (p.b) e.appui = { b: p.b, t: performance.now() };   // son click éventuel n'agira pas
      try { e.cv.setPointerCapture(id); } catch (err) { /* pointeur synthétique ou déjà relâché */ }
      doigts.set(id, { x: p.x, y: p.y });
    };
    // 🩸 Doigt fantôme : iOS perd parfois le lâcher d'un doigt (geste du système, appli repliée) ; resté compté, le
    // doigt suivant passait pour le 2e d'un pincement (un seul doigt zoomait). Un toucher `isPrimary` est le premier
    // d'une série, aucun autre doigt n'est posé : tout ce qui reste compté est périmé.
    const purgerFantomes = function (ev) {
      if (ev.pointerType !== "touch" || !ev.isPrimary || (!doigts.size && !surCommande.size)) return;
      doigts.clear();
      surCommande.clear();
      reprendre();
    };
    const appuiScene = function (ev) {
      purgerFantomes(ev);
      if (ev.pointerType === "touch" && e.vue === "plongee" && surCommande.size) {
        surCommande.forEach(function (p, id) { if (id !== ev.pointerId) adopter(id, p); });
        surCommande.clear();
      }
      tape = doigts.size === 0 ? { id: ev.pointerId, x: ev.clientX, y: ev.clientY, t: ev.timeStamp } : null;
      doigts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      reprendre();
      if (doigts.size === 1) {
        glisse = { x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, parti: false,
          cap: ev.pointerType === "mouse" && (ev.button === 2 || ev.ctrlKey) };
      }
      try { e.cv.setPointerCapture(ev.pointerId); } catch (err) { /* pointeur déjà relâché */ }
      // Ajustement (_ajusterAppui) : un seul pointeur, bouton principal, vue d'édition ; un 2e doigt l'annule.
      // 🩸 Le toucher qui referme ＋ / 🗑️ est avalé (ni fiche, ni sommet posé), mais pas l'appui long : posé sur un
      // sommet, il l'ajuste. Une souris tenue immobile ouvre ce menu à coup sûr (moins de GLISSE_PX), et l'appui
      // suivant sur la pastille agrandie, avalé, partait en pan au lieu de la saisir.
      const avale = e.ajusteAvale === ev.pointerId;
      if (avale) { e.ajusteAvale = null; tape = null; }
      if (e.ajuste) _ajusterAnnuler();
      else if (doigts.size === 1 && e.vue === "plongee" && glisse && !glisse.cap &&
        (ev.pointerType !== "mouse" || ev.button === 0)) _ajusterAppui(ev);
    };
    on(e.cv, "pointerdown", appuiScene);
    // Capture sur la vue : passe avant le bouton, le joystick et l'écouteur des boutons (_agirBouton).
    on(e.ov, "pointerdown", function (ev) {
      if (ev.pointerType !== "touch" || e.vue !== "plongee" || !traversable(ev.target)) return;
      purgerFantomes(ev);
      if (doigts.size) {
        ev.stopPropagation();
        ev.preventDefault();
        appuiScene(ev);
        return;
      }
      surCommande.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, b: ev.target.closest("[data-v3d]") });
    }, true);
    on(window, "pointermove", function (ev) {
      const p = surCommande.get(ev.pointerId);
      if (p) { p.x = ev.clientX; p.y = ev.clientY; }
    }, true);
    // Fin lue sur window : un doigt de la scène dont la capture a échoué lève ailleurs que sur le canevas ; resté
    // compté, chaque doigt suivant passerait pour le 2e d'un pincement.
    const quitterCommande = function (ev) {
      surCommande.delete(ev.pointerId);
      if (ev.target !== e.cv && doigts.delete(ev.pointerId)) reprendre();
    };
    on(window, "pointerup", quitterCommande, true);
    on(window, "pointercancel", quitterCommande, true);
    on(e.cv, "pointermove", function (ev) {
      if (e.ajuste && _ajusterBouge(ev)) return;
      if (doigts.size >= 2 && doigts.has(ev.pointerId)) {
        const it = doigts.values(), a0 = it.next().value, b0 = it.next().value;
        const d0 = Math.hypot(a0.x - b0.x, a0.y - b0.y), y0 = (a0.y + b0.y) / 2;
        const t0 = Math.atan2(b0.y - a0.y, b0.x - a0.x);
        doigts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
        if (e.vue !== "plongee" || !deux) return;
        const it1 = doigts.values(), a1 = it1.next().value, b1 = it1.next().value;
        const d1 = Math.hypot(a1.x - b1.x, a1.y - b1.y), ym = (a1.y + b1.y) / 2;
        const t1 = Math.atan2(b1.y - a1.y, b1.x - a1.x);
        const norm = function (r) { const v = r * 180 / Math.PI; return ((v + 540) % 360) - 180; };
        // Doigts tournés dans le sens des aiguilles : le décor tourne avec eux, le cap de la vue recule d'autant.
        const tourner = function (deg) {
          const v = Math.max(-CAMERA_LIBRE.pasCap, Math.min(CAMERA_LIBRE.pasCap, deg));
          if (v && e.mode !== "suivi") { e.cap = (e.cap - v + 360) % 360; e.sale = true; }
        };
        const zoomerPas = function (f) {
          if (f > 0 && Number.isFinite(f)) zoomer(Math.max(1 / CAMERA_LIBRE.pasZoom, Math.min(CAMERA_LIBRE.pasZoom, f)));
        };
        // Depuis la pose : écart, milieu, angle et arc parcouru (px). 🩸 Les doigts arrivent l'un après l'autre (un
        // événement par doigt) : un seul doigt bougé de 8 px tourne déjà la paire de 15° à 30 px d'écart.
        const dD = d1 - deux.d0, dY = ym - deux.y0, aT = norm(t1 - deux.a0);
        const arc = Math.abs(aT) * Math.PI / 180 * d1 / 2;
        if (!deux.mode) {
          // 🩸 Scène lourde (multi-niveau) : les mouvements sont livrés moins souvent, un doigt arrive avec 20 à 40 px
          // d'avance sur l'autre, encore lu à sa pose ; tranché là, un glisser vertical à deux doigts ressemblait à un
          // doigt qui tourne autour de l'autre (rotation, zoom). On attend que les deux aient bougé
          // (DEUX_DOIGTS.immobile), sauf un doigt seul qui a parcouru DEUX_DOIGTS.seul px (il tourne autour de l'autre).
          const ids = Array.from(doigts.keys()).slice(0, 2);
          const va = _ecartPose(deux.pose.get(ids[0]), doigts.get(ids[0]));
          const vb = _ecartPose(deux.pose.get(ids[1]), doigts.get(ids[1]));
          const lents = Math.min(va.l, vb.l), vifs = Math.max(va.l, vb.l);
          if (lents < DEUX_DOIGTS.immobile && vifs < DEUX_DOIGTS.seul) return;
          // Les deux montent ou descendent ensemble, chacun plus vertical qu'horizontal : inclinaison.
          const ensemble = lents >= DEUX_DOIGTS.immobile && va.y * vb.y > 0 &&
            Math.abs(va.y) > Math.abs(va.x) && Math.abs(vb.y) > Math.abs(vb.x);
          const tourne = !ensemble && Math.abs(aT) >= CAMERA_LIBRE.rot && arc >= CAMERA_LIBRE.arc;
          if (ensemble && Math.abs(dY) > GESTE_SEUIL && Math.abs(dY) > Math.abs(dD)) {
            deux.mode = "incl";
            incliner(dY * 0.15);
          } else if (!tourne && Math.abs(dY) > GESTE_SEUIL && Math.abs(dY) > Math.abs(dD) && Math.abs(dY) > 1.5 * arc) {
            deux.mode = "incl";
            incliner(dY * 0.15);
          } else if (tourne || Math.abs(dD) > GESTE_SEUIL) {
            deux.mode = "pince";
            deux.rot = tourne;
            // L'écart parcouru avant de trancher est rattrapé : le décor reste sous les doigts.
            if (deux.d0 > 1 && d1 > 1) zoomerPas(deux.d0 / d1);
          }
          return;
        }
        if (deux.mode === "incl") { if (ym !== y0) incliner((ym - y0) * 0.15); return; }
        if (d0 > 1 && d1 > 1) zoomerPas(d0 / d1);
        if (deux.rot) tourner(norm(t1 - t0));
        else if (Math.abs(aT) >= CAMERA_LIBRE.rotPince && arc >= CAMERA_LIBRE.arc) deux.rot = true;
        return;
      }
      if (!glisse) return;
      if (e.vue === "plongee") {
        // Même seuil que le toucher bref (TAPE) : en deçà c'est un tap, au-delà un déplacement de la caméra.
        if (!glisse.parti && Math.hypot(ev.clientX - glisse.x0, ev.clientY - glisse.y0) < TAPE.bouge) return;
        glisse.parti = true;
        if (glisse.cap) {
          if (e.mode !== "suivi") e.cap = (e.cap + (ev.clientX - glisse.x) * 0.25 + 360) % 360;
        } else {
          _panner(glisse.x, glisse.y, ev.clientX, ev.clientY);
        }
        glisse.x = ev.clientX; glisse.y = ev.clientY;
        e.sale = true;
        return;
      }
      const dx = ev.clientX - glisse.x, dy = ev.clientY - glisse.y;
      glisse.x = ev.clientX; glisse.y = ev.clientY;
      // 🩸 En suivi, le cap est celui de l'appareil : glisser ne règle que le regard haut/bas. Tourner au doigt
      // quittait le suivi au moindre toucher (un tap bouge toujours d'un pixel ou deux).
      if (dx && e.mode !== "suivi") e.cap = (e.cap + dx * 0.25 + 360) % 360;
      e.tangage = Math.max(-1, Math.min(1, e.tangage - dy * 0.004));
      e.sale = true;
    });
    const lever = function (ev) {
      const ajuste = ev.type === "pointerup" ? _ajusterLacher(ev)
        : !!(e.ajuste && e.ajuste.id === ev.pointerId && _ajusterAnnuler());
      if (doigts.delete(ev.pointerId)) reprendre();
      if (ev.type === "pointerup" && !ajuste) {
        const bouge = tape ? Math.hypot(ev.clientX - tape.x, ev.clientY - tape.y) : 0;
        const duree = tape ? ev.timeStamp - tape.t : 0;
        if (tape && tape.id === ev.pointerId && doigts.size === 0 && bouge < TAPE.bouge && duree < TAPE.ms) {
          // Caméra déplacée depuis la dernière image (glisser, pincer) : posée avant le rayon du toucher.
          if (e.sale) _placerCamera();
          // 🩸 Point d'APPUI, pas de lâcher : un doigt roule de quelques px en se levant (jusqu'à 6 px mesurés, 0,2 m
          // posé à côté en vue dézoomée) ; la caméra n'a pas bougé (moins de TAPE.bouge px).
          _toucher(tape.x, tape.y);
        } else {
          _refusDessin(!tape ? "un autre pointeur était déjà posé sur la scène"
            : doigts.size ? "un autre pointeur est encore posé"
              : bouge >= TAPE.bouge ? "pointeur déplacé de " + Math.round(bouge) + " px (≥ " + TAPE.bouge + ")"
                : "appui tenu " + Math.round(duree) + " ms (≥ " + TAPE.ms + ")");
        }
      }
      tape = null;
    };
    on(e.cv, "pointerup", lever);
    on(e.cv, "pointercancel", lever);
    // Ajustement en cours quand l'appli se replie ou perd la main : annulé sans rien écrire (son lâcher ne viendra
    // pas ; même règle que la carte, ajusterSommets.js).
    on(window, "blur", function () { _ajusterAnnuler(); });
    on(document, "visibilitychange", function () { if (document.hidden) _ajusterAnnuler(); });
    // Molette (PC), vue plongeante, comme une carte : zoom (vers l'avant = plus près), d'un cran par 100 px de
    // défilement (pavé tactile : en continu) ; Maj + molette : inclinaison (vers soi = plus verticale).
    // 🩸 Avec Maj, Chrome et Safari font défiler à l'horizontale : le défilement arrive en deltaX.
    on(e.cv, "wheel", function (ev) {
      if (e.ajuste) _ajusterAnnuler();
      if (e.vue !== "plongee") return;
      ev.preventDefault();
      const k = ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 400 : 1;
      if (ev.shiftKey) {
        const d = ev.deltaY || ev.deltaX;
        if (d) incliner(d < 0 ? INCLINAISON.pas : -INCLINAISON.pas);
        return;
      }
      const crans = Math.max(-3, Math.min(3, ev.deltaY * k / 100));
      if (crans) zoomer(Math.pow(RECUL.pas, crans));
    }, { passive: false });
    on(window, "kta:northOffsetChange", function () { _lireNord(); });
    on(window, "kta:zoomBoutonsChange", _majBoutonsIncl);
    on(window, "kta:avantChangementPlan", function () { _fermerPourPlan(); });
    on(window, "mktm:liaisons-changees", function () { _majPortails(); });
    // Itinéraire tracé, remplacé ou effacé pendant la vue (🚨, fiche, guidage) : scène refaite à l'image suivante,
    // bandeau et chevrons relus aussitôt.
    on(window, "kta:itineraireChange", function () { e.itiChange = true; e.guidageForce = true; e.apS = undefined; });
    // Ronds d'intersection redessinés par la carte (option, filtres, tracés) : refaits à l'image suivante.
    on(window, "kta:intersectionsChange", function () { e.rondsChange = true; });
    on(window, "kta:distanceTotaleChange", function () { e.distTotChange = true; });
    // Données du plan peut-être changées (session, calques, légende) : relues après la rafale (_majDonnees).
    on(window, "kta:donneesPlanChange", function () {
      const d = e.donnees, t = performance.now();
      d.signaux++;
      if (!d.signal) d.premier = t;
      d.signal = t;
    });
    on(e.cv, "contextmenu", function (ev) { ev.preventDefault(); });
    // « Sélection multiple » de la fenêtre Convertir (ouverte depuis la fiche d'un objet) se joue sur la carte : la
    // vue se ferme avant que la fenêtre ne passe la main (convertirObjet.js), sinon la carte resterait dessous.
    on(document, "click", function (ev) {
      if (ev.target && ev.target.closest && ev.target.closest("#kta-convert-multi")) fermer();
    }, true);
    // Clavier : capturé pendant que la vue est ouverte (les raccourcis de la carte ne partent pas dessous,
    // _raccourciCarte).
    // Une fenêtre de l'app par-dessus la vue (≡ Filtres, Aide, Sortie d'urgence, confirmation) garde ses touches :
    // Échap la ferme, elle, et les flèches ne déplacent pas la scène dessous.
    on(document, "keydown", function (ev) {
      if (_recouverte()) return;
      // Saisie dans la fiche (note, niveau) : ses touches restent les siennes (ni pas, ni raccourci de la carte).
      if (_champFiche(ev) && ev.key !== "Escape" && ev.key !== "Tab") { ev.stopPropagation(); return; }
      if (ev.key === "Escape") {
        ev.stopPropagation(); ev.preventDefault();
        // Un ajustement en cours ou son menu passent avant tout le reste, puis l'insertion de sommets ouverte.
        const ajuste = _ajusterAnnuler(), A = _ajusteur();
        if (_ajusterFermerMenu() || ajuste) return;
        if (A && A.terminerInsertion()) return;
        // Échap ferme d'abord la tuile des réglages (et la hauteur qu'elle montre), éteint l'outil de dessin armé,
        // ferme une fiche, puis la vue.
        if (_fermerMenuHaut()) return;
        if (e.tuileReglages && !e.tuileReglages.hidden) { _basculerReglages(false); return; }
        if (e.reglageHauteur && !e.reglageHauteur.hidden) { _basculerReglageHauteur(); return; }
        if (_dessinActif()) { _desarmerDessin(); return; }
        if (_arreterSurvol("echap")) return;
        if (_fermerFiche()) return;
        fermer();
        return;
      }
      if (ev.key === "Tab") { _tabulation(ev); return; }
      // Ctrl / Cmd + Z, Y : l'annulation de la carte (historyManager.js, écouteur de document), pas le pas avant de Z.
      if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && /^[zy]$/i.test(ev.key || "")) return;
      // Curseurs de la tuile au clavier : leurs touches restent les leurs (ni pas, ni inclinaison, ni raccourci de la
      // carte dessous).
      const champ = ev.target === e.curseurPortee || ev.target === e.curseurLampe || ev.target === e.curseurFaisceau;
      if (champ && /^(Arrow|Page|Home$|End$)/.test(ev.key)) { ev.stopPropagation(); return; }
      if (e.vue === "plongee" && TOUCHES_ZOOM[ev.key]) {
        ev.stopPropagation(); ev.preventDefault();
        zoomer(TOUCHES_ZOOM[ev.key] > 0 ? 1 / RECUL.pas : RECUL.pas);
        return;
      }
      if (ev.code === TOUCHE_VUE) { ev.stopPropagation(); basculerVue(); return; }
      if (TOUCHES_INCLINAISON[ev.key]) {
        ev.stopPropagation(); ev.preventDefault();
        incliner(TOUCHES_INCLINAISON[ev.key] * INCLINAISON.pas);
        return;
      }
      if (ev.key === "Shift") e.touches.Shift = true;
      const a = TOUCHES[ev.code];
      if (!a) { if (_raccourciCarte(ev)) ev.stopPropagation(); return; }
      ev.stopPropagation(); ev.preventDefault();
      if (!ev.repeat) _codeBas(a === "ar");
      e.touches[a] = true;
    }, true);
    on(document, "keyup", function (ev) {
      if (_champFiche(ev)) return;
      if (ev.key === "Shift") e.touches.Shift = false;
      const a = TOUCHES[ev.code];
      if (a) { e.touches[a] = false; ev.stopPropagation(); }
    }, true);
    on(window, "blur", function () { relacher(); _lacherStick(); });
    on(window, "resize", function () { _majSousHaut(); });
    // Rangée du haut et bandeau suivis en taille (rotation, consigne plus longue, rangée sur deux lignes) : voir
    // l'en-tête de la mini-carte. Débranché par _demonter.
    if (typeof ResizeObserver === "function") {
      e.observateurTaille = new ResizeObserver(function () { _majSousHaut(); });
      e.observateurTaille.observe(e.haut);
      if (e.bandeau) e.observateurTaille.observe(e.bandeau);
      _observateursTaille++;
    }
    // Filtres de la carte changés (ici ou en 2D) : la scène est refaite à l'image suivante, une fois même si
    // plusieurs cases changent d'un coup (« Tout masquer »).
    if (window.FilterPanel && typeof window.FilterPanel.onChange === "function") {
      e.desabonner = window.FilterPanel.onChange(function () { if (_e) _e.filtresChanges = true; });
    }
    // Recherche (🔍, Ctrl/Cmd+K) : le résultat choisi va à la vue, pas à la carte dessous (allerA).
    if (window.SearchPoints && typeof window.SearchPoints.prendreChoix === "function") {
      e.rendreRecherche = window.SearchPoints.prendreChoix(_choixRecherche);
    }
    // 🩸 Contexte perdu (mémoire graphique iOS, onglet longtemps en fond) : preventDefault demande au navigateur de
    // le rendre. On attend ATTENTE_REPRISE d'écran visible (un onglet caché n'est pas rendu avant d'être revu),
    // puis on ferme avec un message plutôt qu'un écran noir figé.
    on(e.cv, "webglcontextlost", function (ev) {
      ev.preventDefault();
      console.warn("[Vue3D] contexte WebGL perdu : attente de la reprise");
      _arreterSurvol("contexte");
      e.perdu = true;
      e.msPerdu = 0;
      relacher();
      let t0 = performance.now();
      clearInterval(e.minuterie);
      e.minuterie = setInterval(function () {
        const t = performance.now();
        if (document.visibilityState !== "hidden") e.msPerdu += t - t0;
        t0 = t;
        if (e.perdu && e.msPerdu >= e.attenteReprise) _fermerSansContexte();
      }, Math.min(500, e.attenteReprise));
    });
    // Reprise : three.js a déjà refait son état (son écouteur passe avant celui-ci). La scène est remontée à neuf.
    // 🩸 Jamais dispose() sur les objets d'avant la perte : leurs écouteurs appartiennent à l'ancien état de
    // three.js et effaceraient sur le nouveau contexte des objets qui n'en sont pas (« object does not belong to
    // this context »). Leur mémoire GPU est morte avec l'ancien contexte ; le ramasse-miettes prend le reste.
    on(e.cv, "webglcontextrestored", function () {
      clearInterval(e.minuterie);
      e.perdu = false;
      e.reprises++;
      e.tuiles.forEach(function (t) { t.obj = null; });
      e.chevrons = null; e.chevSig = null; e.guidageForce = true;   // même règle : jamais dispose() d'avant la perte
      e.marqueursIti = null; e.ronds = null; e.distTot = null; e.geoMarqueur = null; e.itiPentes = null;
      if (e.dessin) {   // aperçu et plan au sol refaits à l'image suivante (même règle : rien de l'ancien contexte)
        e.dessin.apercu = null; e.dessin.etiquettes = []; e.dessin.apSig = null;
        COUCHES_SOL.forEach(function (k) { e.dessin[k] = e.dessin[k] ? { jeton: e.dessin[k].jeton + 1 } : null; });
      }
      _monterScene();
      _reindexer();
      _appliquerVue();
      e.w = 0;          // taille et projection reposées à la prochaine image
      e.sale = true;
      console.log("[Vue3D] contexte WebGL repris, scène remontée");
    });
  }

  // ── Joystick (téléphone) ─────────────────────────────────────────────────────────────────────────────
  // ⚠️ contrat (décision produit) : un doigt posé dans la zone gauche fait apparaître l'anneau sous lui ; le bouton
  // suit le doigt jusqu'à JOYSTICK.debattement px. Au-delà de la zone morte, vitesse proportionnelle (0 → VITESSE),
  // axe vertical = avancer / reculer, horizontal = pas de côté, dans une seule direction (_image) ; débattement au-delà
  // de JOYSTICK.course tenu APPUI_LONG = course (× FACTEUR_RAPIDE). Sortir de la zone morte passe en libre (un
  // toucher bref sans bouger ne quitte pas le suivi : c'est peut-être un panneau, ouvert par _toucher). Un doigt à la
  // fois ; le doigt du joystick n'est pas sur la scène, il ne compte ni pour le regard ni pour l'inclinaison à deux
  // doigts. 🩸 `touch-action: none` sur la zone (css), sinon le navigateur fait défiler ou zoomer.
  function _brancherStick(on) {
    const e = _e, zone = e.stickZone;
    on(zone, "pointerdown", function (ev) {
      if (e.stick) return;
      ev.preventDefault();
      const r = zone.getBoundingClientRect();
      e.stick = { id: ev.pointerId, cx: ev.clientX, cy: ev.clientY, x0: ev.clientX - r.left, y0: ev.clientY - r.top,
        m: 0, ang: 0, d: 0, fortDepuis: 0, t: ev.timeStamp, bouge: false, bas: false, ailleurs: false,
        horsMorte: 0 };
      try { zone.setPointerCapture(ev.pointerId); } catch (err) { /* pointeur synthétique ou déjà relâché */ }
      e.stickAnneau.classList.remove("kta-v3d-stick-repos");
      e.stickAnneau.classList.add("kta-v3d-stick-actif");
      e.stickAnneau.style.left = Math.round(e.stick.x0) + "px";
      e.stickAnneau.style.top = Math.round(e.stick.y0) + "px";
      e.stickBouton.style.transform = "";
    });
    on(zone, "pointermove", function (ev) {
      const st = e.stick;
      if (!st || ev.pointerId !== st.id) return;
      const dx = ev.clientX - st.cx, dy = ev.clientY - st.cy, d = Math.hypot(dx, dy), D = JOYSTICK.debattement;
      const k = d > D ? D / d : 1;
      e.stickBouton.style.transform = "translate(" + Math.round(dx * k) + "px, " + Math.round(dy * k) + "px)";
      st.d = d;
      st.m = d <= JOYSTICK.morte ? 0 : Math.min(1, (d - JOYSTICK.morte) / (D - JOYSTICK.morte));
      st.ang = Math.atan2(dx, -dy) * 180 / Math.PI;   // 0 = devant, 90 = pas à droite
      if (d > JOYSTICK.course * D) { if (!st.fortDepuis) st.fortDepuis = performance.now(); } else st.fortDepuis = 0;
      if (st.m > 0 && !st.bouge) { st.bouge = true; e.stickLibres++; _passerEnLibre(); }
      if (st.m > 0) {
        if (!st.horsMorte) st.horsMorte = performance.now();
        if (Math.abs(st.ang) > CODE_BAS.angle) st.bas = true; else st.ailleurs = true;
      }
      e.sale = true;
    });
    const lacher = function (ev) {
      const st = e.stick;
      if (!st || ev.pointerId !== st.id) return;
      const tape = ev.type === "pointerup" && !st.bouge && st.d < TAPE.bouge && ev.timeStamp - st.t < TAPE.ms;
      if (ev.type === "pointerup" && st.bouge) {
        _codeBas(st.bas && !st.ailleurs && performance.now() - st.horsMorte < CODE_BAS.coup);
      }
      _lacherStick();
      if (tape) _toucher(ev.clientX, ev.clientY);
    };
    on(zone, "pointerup", lacher);
    on(zone, "pointercancel", lacher);
  }

  function _lacherStick() {
    const e = _e;
    if (!e || !e.stickAnneau) return;
    e.stick = null;
    e.stickAnneau.classList.add("kta-v3d-stick-repos");
    e.stickAnneau.classList.remove("kta-v3d-stick-actif");
    e.stickAnneau.style.left = e.stickAnneau.style.top = "";
    e.stickBouton.style.transform = "";
  }

  // « Six pieds sous terre » (CODE_BAS) : un appui vers le bas compte, toute autre commande de déplacement remet à 0.
  function _codeBas(bas) {
    const e = _e, c = e.codeBas, t = performance.now();
    if (!bas) { c.n = 0; return; }
    if (!c.n || t - c.t0 > CODE_BAS.ms) { c.n = 0; c.t0 = t; }
    if (++c.n < CODE_BAS.n) return;
    c.n = 0;
    e.codesBas++;
    window.dispatchEvent(new CustomEvent("kta:vue3dCode", { detail: { code: "bas6" } }));
    _lancerAddon("bas6");
  }

  // ⚠️ contrat : un code lance l'add-on dont le manifeste le déclare (addons/<nom>/addon.json, lu par
  // js/ktaAddons.js), chargé à la première fois (script classique, même origine, précaché par sw.js). L'add-on
  // s'inscrit dans window.KtaAddons[<nom>] = { lancer() } ; c'est lui qui décide s'il démarre (refus, confirmation)
  // puis se greffe (greffer). Un code répété pendant la lecture du manifeste ou le chargement ne lance qu'une fois.
  // Un add-on visible éteint dans Configuration › Add-ons ne se lance ni par code ni par 🎮 (KtaRegistreAddons.actif).
  const _addonsEnCours = {};
  function _lancerManifeste(cle, trouver) {
    const R = window.KtaRegistreAddons;
    if (!R || _addonsEnCours[cle]) return;
    _addonsEnCours[cle] = true;
    trouver(R).then(function (m) {
      return m && R.actif(m) ? R.charger(m).then(function (ok) { return ok ? m : null; }) : null;
    }).then(function (m) {
      _addonsEnCours[cle] = false;
      const x = m && window.KtaAddons && window.KtaAddons[m.nom];
      if (x && typeof x.lancer === "function" && _e) x.lancer();
    }, function () { _addonsEnCours[cle] = false; });
  }

  function _lancerAddon(code) {
    _lancerManifeste("code:" + code, function (R) { return R.parCode(code); });
  }

  function _addonsVisibles(R) {
    return R.liste().then(function (ms) { return ms.filter(function (m) { return !m.secret && R.actif(m); }); });
  }

  function _majBoutonAddons() {
    const R = window.KtaRegistreAddons, e = _e;
    if (!R || !e || !e.boutonAddons) return;
    _addonsVisibles(R).then(function (vis) { if (_e === e) e.boutonAddons.hidden = !vis.length; });
  }

  // 🎮 : un seul add-on visible se lance tout de suite, plusieurs passent par un choix (boutons radio de ktaConfirm).
  // Rien pendant une greffe (une à la fois).
  function _choisirAddon() {
    const R = window.KtaRegistreAddons, e = _e;
    if (!R || !e || e.greffe) return;
    _basculerReglages(false);
    _addonsVisibles(R).then(function (vis) {
      if (!vis.length || _e !== e) return null;
      if (vis.length === 1) return vis[0];
      const choix = { valeur: vis[0].nom, options: vis.map(function (m) {
        return { valeur: m.nom, titre: R.titre(m) };
      }) };
      return window.ktaConfirm("", { titre: window.ktaEsc(_t("vue3d.addons")),
        okLabel: window.ktaEsc(_t("vue3d.addonsLancer")), choix: choix }).then(function (oui) {
        return oui ? vis.filter(function (m) { return m.nom === choix.valeur; })[0] || null : null;
      });
    }).then(function (m) {
      if (m) _lancerManifeste("nom:" + m.nom, function () { return Promise.resolve(m); });
    });
  }

  // ── Greffe : prise NEUTRE pour un add-on (addons/<nom>/), rien sans greffon ──────────────────────────────
  // ⚠️ contrat : KtaVue3D.greffer(g) → fonction qui retire la greffe, ou null (vue fermée, greffe déjà posée).
  // Une greffe à la fois, qui vit avec la vue ouverte. g = { nom, scene(ctx, raison), surImage(ctx, dt),
  // demonter(ctx, raison) }, tous facultatifs :
  //   scene : appelé à la greffe ("greffe"), après chaque scène refaite ("refaite" : niveau, rendu, hauteur, filtres,
  //     itinéraire, données du plan changées pendant la vue) et après une perte du contexte WebGL ("reprise" : ctx.groupe est NEUF, les objets d'avant sont
  //     morts avec l'ancien contexte, jamais dispose()) ;
  //   surImage : à chaque image tant que la vue rend (pas pendant une perte de contexte) ; la vue ne dessine que si
  //     quelque chose a bougé : un greffon animé appelle ctx.sale() ;
  //   demonter : retrait ("degreffe"), fermeture de la vue ("fermeture"), contexte non repris ("contexte"),
  //     erreur du greffon ("erreur") ; le greffon y libère ce qu'il a créé, la vue retire ctx.groupe et ctx.hud.
  // ctx (lu à l'appel) : THREE, groupe (THREE.Group dans la scène, mètres), hud (calque sous le bandeau, au-dessus
  // de la scène, sous les commandes ; pointer-events à poser par le greffon sur ses enfants), camera, niveau, hauteur,
  // sc (px/m), pos {x, y} (px plan), cap, rendu, mode, vue, commandes, sale() ; règle du pas de la vue, jamais une
  // copie (px plan) : bloque(x0, y0, x1, y1) = un corps ne passe pas, ligneBloquee(x0, y0, x1, y1) = ligne de vue
  // coupée, libre(x, y) = place où un corps tient (hors des structures DESSINÉES : un calque masqué n'y compte pas).
  // court = pas rapide en cours ; miniCarte = médaillon montré en haut à droite (le greffon y libère la place).
  // regler({ traces, itineraire, guidage, course, avatar, commandes, plongee, fiches }) :
  // false masque, pour la greffe seulement, les tracés au sol (les tubes des galeries restent), l'itinéraire de l'app
  // (ruban, étapes, 🏁), son guidage (bandeau, chevrons), la silhouette dorée de la vue plongeante, le joystick et le
  // pavé, ou interdit le pas rapide, la vue plongeante (retour à hauteur d'yeux) ou les fiches au toucher (ni POI,
  // ni objet, ni nom de membre : le toucher est au greffon, une fiche ouverte se ferme) ; levé au retrait. Les
  // filtres de la carte n'en savent rien. Deux facteurs (nombre de 0 à 1, 1 = normal) : lampe = force et portée de la
  // lampe frontale (vue à hauteur d'yeux), vitesse = pas au pavé, au clavier et au joystick.
  // 🔒 Une exception dans un appel retire la greffe (la vue continue). La greffe ne touche ni tracker, ni session, ni
  // filtres : elle n'a que ce ctx.
  function greffer(g) {
    const e = _e;
    if (!e || e.greffe || !g || typeof g !== "object") return null;
    const hud = document.createElement("div");
    hud.className = "kta-v3d-greffe";
    e.cv.insertAdjacentElement("afterend", hud);
    const gr = { g: g, nom: String(g.nom || "greffe"), hud: hud, groupe: new THREE.Group(), raison: "greffe",
      appels: { scene: 0, image: 0 }, reglage: {} };
    e.scene.add(gr.groupe);
    gr.ctx = _ctxGreffe(gr);
    e.greffe = gr;
    _appliquerGreffeReglages();   // sans effet tant que la greffe ne fige rien (ctx.regler({ reglagesFiges }))
    console.log("[Vue3D] greffe « " + gr.nom + " » posée");
    _sceneGreffe();
    if (_e) _e.sale = true;
    return function () { if (_e && _e.greffe === gr) _degreffer("degreffe"); };
  }

  function _ctxGreffe(gr) {
    return {
      THREE: THREE, hud: gr.hud,
      get groupe() { return gr.groupe; },
      get camera() { return _e.camera; },
      get niveau() { return _e.niveau; },
      get hauteur() { return _e.hauteur; },
      get sc() { return _e.sc; },
      get pos() { return { x: _e.pos.x, y: _e.pos.y }; },
      get cap() { return _e.cap; },
      get rendu() { return _e.rendu; },
      get mode() { return _e.mode; },
      get vue() { return _e.vue; },
      get commandes() { return _e.commandes; },
      get court() { return !!_e.rapide; },
      get miniCarte() { return !!(_e.mc && !_e.mc.el.hidden); },
      sale: function () { if (_e) _e.sale = true; },
      regler: function (r) {
        if (!_e || _e.greffe !== gr || !r) return;
        const change = {};
        ["traces", "itineraire", "guidage", "course", "avatar", "commandes", "plongee", "fiches",
          "miniCarte"].forEach(function (k) {
          if ((r[k] === true || r[k] === false) && _permisGreffe(k) !== r[k]) { gr.reglage[k] = r[k]; change[k] = true; }
        });
        ["lampe", "vitesse"].forEach(function (k) {
          if (typeof r[k] === "number" && Number.isFinite(r[k])) gr.reglage[k] = Math.max(0, Math.min(1, r[k]));
        });
        if (typeof r.lampe === "number") _lampeGreffe();
        if ((r.reglagesFiges === true || r.reglagesFiges === false) && r.reglagesFiges !== _fige()) {
          gr.reglage.reglagesFiges = r.reglagesFiges;
          _appliquerGreffeReglages();
        }
        // Scène refaite seulement si ce qu'elle dessine change (la course ne coûte rien).
        if (change.traces || change.itineraire) _e.filtresChanges = true;
        if (change.guidage || change.itineraire) { _e.guidageForce = true; _e.apS = undefined; }
        if (change.avatar) _e.avatar.visible = _e.vue === "plongee" && _permisGreffe("avatar");
        if (change.commandes) _montrerCommandes(_permisGreffe("commandes"));
        if (change.plongee) _permettrePlongee(_permisGreffe("plongee"));
        if (change.fiches && !_permisGreffe("fiches")) _fermerFiche();
        if (change.miniCarte) _appliquerMiniCarte();
        _e.sale = true;
      },
      // Règle du pas, masses au sol comprises (_masseBloque : seule la règle du vide), sans toucher au compteur du
      // joueur (e.frontsMasse).
      bloque: function (x0, y0, x1, y1) {
        const l = Math.hypot(x1 - x0, y1 - y0);
        if (!_e || l < 1e-9) return false;
        const ux = (x1 - x0) / l, uy = (y1 - y0) / l, n = _balayage(x0, y0, x1, y1, ux, uy);
        if (n < 0 || (n > 0 && n > _rayonsBloques(x0, y0))) return true;
        const fm = _e.frontsMasse, b = _masseBloque(x0, y0, x1, y1, ux, uy);
        _e.frontsMasse = fm;
        return b;
      },
      // Sol local (m) sous (x, y) px : galerie inclinée ou masse au sol (_surPente, _solMasse : la règle de la place,
      // jamais une copie) ; 0 ailleurs. Lecture seule.
      sol: function (x, y) {
        if (!_e) return 0;
        const q = _surPente(x / _e.sc, y / _e.sc, 0);
        return q ? q.dy : _solMasse(x / _e.sc, y / _e.sc);
      },
      ligneBloquee: function (x0, y0, x1, y1) { return !!_e && !!_juger([[x0, y0, x1, y1]])[0]; },
      // 🩸 La règle du pas ignore la structure où l'on se trouve déjà (on en sort) : la place est donc aussi
      // testée hors des volumes dessinés et corps dégagé (aucun rayon bloqué).
      // Dans une galerie inclinée, sa règle : un corps entre ses parois (_pas).
      libre: function (x, y) {
        if (!_e) return false;
        const q = _surPente(x / _e.sc, y / _e.sc, 0);
        if (q) return q.lat <= q.demi - RAYON_CORPS + 1e-9;
        return !_coince(x, y) && !_volumeContenant(x / _e.sc, y / _e.sc) && _rayonsBloques(x, y) === 0;
      }
    };
  }

  // Joystick et pavé montrés ou retirés (greffe : regler({ commandes: false }), ex. une carte à toucher là où est le
  // pouce). 🩸 display en style, pas `hidden` : le pavé est en display: grid (css/vue3d.css), qui l'emporte.
  function _montrerCommandes(oui) {
    const e = _e;
    if (!e) return;
    if (!oui) { _lacherStick(); e.touches = {}; }
    [e.stickZone, e.pave].forEach(function (el) { if (el) el.style.display = oui ? "" : "none"; });
  }

  // Réglage de la greffe (ctx.regler) : false = masqué / interdit ; sans greffe ou sans réglage, tout est permis.
  function _permisGreffe(k) {
    const gr = _e && _e.greffe;
    return !gr || gr.reglage[k] !== false;
  }

  // Vue plongeante permise ou non (greffe : regler({ plongee: false }), ex. un jeu où voir d'en haut serait
  // tricher) : bouton ✏️ grisé, basculement refusé, et retour à hauteur d'yeux si l'on y était.
  function _permettrePlongee(oui) {
    const e = _e;
    if (!e) return;
    if (e.boutonVue) e.boutonVue.disabled = !oui;
    if (!oui && e.vue === "plongee") { e.vue = "yeux"; _appliquerVue(); }
  }

  // Facteur de la greffe (ctx.regler : lampe, vitesse) ; 1 sans greffe ou sans réglage.
  function _facteurGreffe(k) {
    const gr = _e && _e.greffe, v = gr && gr.reglage[k];
    return typeof v === "number" ? v : 1;
  }

  // Lampe frontale : réglages ⚙️ en vigueur (_lampeEnVigueur : intensité, faisceau) multipliés par le facteur de la
  // greffe ; force et portée baissent ensemble (au-delà, noir : l'ambiance de nuit est à 0,04). Portée comptée sur la
  // portée réglée (e.distance) : elle y revient au retrait de la greffe.
  // 🩸 Refaite avec la scène (reprise du contexte) : réappliquée par _monterScene.
  function _lampeGreffe() {
    const e = _e;
    if (!e || !e.lampe) return;
    const k = _facteurGreffe("lampe"), l = _lampeEnVigueur(), m = l.courbe;
    e.lampe.intensity = LAMPE.force * m.force * k;
    e.lampe.decay = m.decay;
    e.lampe.distance = e.distance * m.coupure * Math.max(LAMPE.porteeMin, k);
    e.lampe.angle = l.cone.angle;
    e.lampe.penumbra = l.cone.penombre;
    if (e.halo) e.halo.intensity = LAMPE.halo * m.halo * Math.max(0.35, k);
  }

  function _sceneGreffe() {
    const gr = _e && _e.greffe;
    if (!gr) return;
    const raison = gr.raison || "refaite";
    gr.raison = null;
    gr.appels.scene++;
    _appelGreffe("scene", raison);
  }

  function _appelGreffe(nom, arg) {
    const gr = _e && _e.greffe;
    if (!gr || typeof gr.g[nom] !== "function") return;
    try { gr.g[nom](gr.ctx, arg); } catch (err) {
      console.warn("[Vue3D] greffe « " + gr.nom + " » retirée (" + nom + ") :", err && err.message);
      _degreffer("erreur");
    }
  }

  function _degreffer(raison) {
    const e = _e, gr = e && e.greffe;
    if (!gr) return;
    e.greffe = null;
    if (typeof gr.g.demonter === "function") {
      try { gr.g.demonter(gr.ctx, raison); } catch (err) {
        console.warn("[Vue3D] greffe « " + gr.nom + " » : démontage en erreur :", err && err.message);
      }
    }
    if (gr.groupe.parent) gr.groupe.parent.remove(gr.groupe);
    if (gr.hud.parentNode) gr.hud.parentNode.removeChild(gr.hud);
    if (Object.keys(gr.reglage).length) { e.filtresChanges = true; e.guidageForce = true; e.apS = undefined; }
    if (gr.reglage.avatar === false && e.avatar) e.avatar.visible = e.vue === "plongee";
    if (gr.reglage.commandes === false) _montrerCommandes(true);
    if (gr.reglage.plongee === false) _permettrePlongee(true);
    if (gr.reglage.miniCarte === false) _appliquerMiniCarte();
    _appliquerGreffeReglages();   // portée et lampe retenues rendues telles quelles
    e.sale = true;
    console.log("[Vue3D] greffe « " + gr.nom + " » retirée (" + raison + ")");
  }

  function _fermerSansContexte() {
    console.warn("[Vue3D] contexte WebGL non repris : vue fermée");
    _demonter("contexte");
    _toast(_t("vue3d.contextePerdu"));
  }

  // ── API ────────────────────────────────────────────────────────────────────────────────────────────

  // Refus avec un message (le bouton de la barre fait le même test avant de charger quoi que ce soit) : sans
  // échelle, 1 px vaudrait 1 m et la scène serait fausse sans le dire.
  function ouvrir(opts) {
    const o = opts || {};
    if (_e) return Promise.resolve(true);
    if (!window.map || !window.PLAN_CONFIG || !window.APP_CONFIG) {
      _alerte("vue3d.sansPlan");
      return Promise.resolve(false);
    }
    if (!_echelle()) { _alerte("vue3d.sansEchelle"); return Promise.resolve(false); }
    _chargerPolicePlaques();
    return Promise.all([_chargerThree(), _chargerCss()]).catch(function (err) {
      console.warn("[Vue3D] three.js introuvable :", err && err.message);
      _alerte("vue3d.chargementImpossible");
      return null;
    }).then(function (charges) {
      if (!charges) return false;
      if (_e) return true;
      const sc = _echelle();
      const hauteur = _hauteurDuNiveau(_niveauCourant());
      const pos = o.depart ||
        (typeof window.getTrackingPosition === "function" ? window.getTrackingPosition() : null) ||
        { x: window.PLAN_CONFIG.plan.imageWidth / 2, y: window.PLAN_CONFIG.plan.imageHeight / 2 };
      const cap = o.depart && Number.isFinite(o.depart.cap) ? o.depart.cap
        : (typeof window.getPlanRelHeading === "function" ? Number(window.getPlanRelHeading()) || 0 : 0);
      _e = {
        sc: sc, hauteur: hauteur, oeil: _oeil(hauteur),
        distance: o.distanceVue > 0 ? o.distanceVue : _porteeVoulue(), tuilesActives: o.tuiles !== false,
        recul: RECUL.defaut, lampeVoulue: _lampeVoulue(),
        porteeVoulue: o.distanceVue > 0 ? o.distanceVue : _porteeVoulue(),
        limiter: _limiterVoulu(), diag: 0, niveauxVus: _niveauxVusVoulu(), voisins: [], matsV: null, msVoisins: 0,
        construitesImage: 0,
        porteeTout: !(o.distanceVue > 0) && typeof window.getVue3DPorteeTout === "function" &&
          window.getVue3DPorteeTout() === true,
        pos: { x: pos.x, y: pos.y }, cap: cap, tangage: 0, vue: "yeux",
        mode: o.depart || !_trackerActif() ? "libre" : "suivi",
        touches: {}, ecouteurs: [], tuiles: new Map(), couleurs: new Map(), sale: true, images: 0, butees: 0,
        msIndex: 0, msTuiles: 0, compteurN: 0, compteurT0: 0, w: 0, h: 0, aBouge: false, perdu: false,
        msPerdu: 0, reprises: 0, minuterie: null, inclinaison: INCLINAISON.defaut, nord: 0, nordCalibre: false,
        roseAngle: Number.NaN, rendu: "structures", galerie: null, passages: [], passageSig: null, passageCibles: null,
        volPassages: [], geste: null, dy: 0, fondu: null, fonduOp: 0, bandeauNiveau: null, bandeauNiveauFin: 0,
        niveauLibre: null, actifVu: null, changementsNiveau: 0, poiMasques: 0,
        pentes: [], jonctions: [], pentesFranchies: 0, itiPentes: null, nItiPentes: 0,
        zonesDecoupees: {}, rideaux: [], facesRemblais: 0, facesEboulis: 0, zonesCreusees: 0, rubans: {}, liseres: {},
        filtresChanges: false, reindexations: 0, cacheStats: { touches: 0, rates: 0, purges: 0, voisinsRepris: 0, bornes: 0 }, cachesNiveau: null, itiRefaits: 0, msIti: 0, compteIti: 0,
        donnees: { empreinte: null, signal: 0, premier: 0, signaux: 0, verifs: 0, refaites: 0, degagees: 0, ms: 0,
          msEmpreinte: 0 },
        virage: false, desabonner: null, sousHaut: null, degagements: 0, sortie: null,
        itiChange: false, guidageT: 0, guidageForce: true,
        apS: undefined, bandeauCle: null, bandeauEtat: { visible: false }, chevrons: null, chevSig: null,
        chevRoad: null, chevPts: null, nChevrons: 0, fiche: null, publiee: null, publications: 0,
        publicationDite: false, libreBouge: false,
        commandes: _commandesVoulues(o.commandes), stick: null,
        recalcul: { enCours: false, depuis: 0, dernier: null, n: 0, echecs: 0, ms: null, raison: null },
        stickLibres: 0, toucheNom: null, itiChevrons: 0, nbMarqueurs: { etapes: 0, arrivee: false }, listeRonds: [],
        rondsChange: false, distTot: null, distTotChange: false, listeDistTot: null, greffe: null, codeBas: { n: 0, t0: 0 }, codesBas: 0,
        retourFocus: o.retourFocus || document.activeElement || null,
        attenteReprise: o.attenteReprise > 0 ? o.attenteReprise : ATTENTE_REPRISE, sansCache: o.cacheNiveaux === false
      };
      // 🩸 Ouverte en libre sur la place du tracker, la vue prend aussi son niveau : un « Je suis ici » sur un POI
      // du −1 visible depuis le 0 laisse le niveau actif de la carte au 0, et la scène du 0 entourerait le tracker.
      // Tenu comme après un passage 🪜 (_niveauCourant). Tracker jamais recalé : le niveau affiché, comme avant.
      const etatTr = typeof window.getTrackingPositionEtat === "function" ? window.getTrackingPositionEtat() : null;
      const nivTr = typeof window.getTrackerLevel === "function" ? window.getTrackerLevel() : null;
      if (!o.depart && _e.mode === "libre" && window.APP_CONFIG.multiLevel === true && etatTr && etatTr.confirmee &&
          Number.isInteger(nivTr)) {
        _e.niveauLibre = nivTr;
        _e.actifVu = Number.isInteger(window.APP_CONFIG.activeLevel) ? window.APP_CONFIG.activeLevel : 0;
      }
      // Départ à un niveau donné (`depart.niveau`) : tenu comme après un passage 🪜, carte inchangée.
      if (o.depart && Number.isInteger(o.depart.niveau) && window.APP_CONFIG.multiLevel === true) {
        _e.niveauLibre = o.depart.niveau;
        _e.actifVu = Number.isInteger(window.APP_CONFIG.activeLevel) ? window.APP_CONFIG.activeLevel : 0;
      }
      const t0 = performance.now();
      _monterDom(!!o.stats);
      try {
        _e.renderer = new THREE.WebGLRenderer({ canvas: _e.cv, stencil: true, antialias: (window.devicePixelRatio || 1) < 2,
          powerPreference: "default" });
      } catch (err) {
        console.warn("[Vue3D] WebGL indisponible :", err && err.message);
        _demonter("indisponible");
        _alerte("vue3d.indisponible");
        return false;
      }
      // Densité plafonnée : au-delà de 2, le coût de remplissage (x 2,25 de 2 à 3) ne se voit pas à l'œil.
      _e.densiteMax = o.densiteMax > 0 ? o.densiteMax : 2;
      _e.renderer.setPixelRatio(_densiteCible());
      // Tons compressés : une face claire (pilier doré) éclairée de près ne sature pas en aplat.
      _e.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      _monterScene();
      _lireNord();
      _brancher();
      _redimensionner();
      // 🩸 Empreinte AVANT le premier _reindexer : les caches du niveau de départ et ses voisins sont faits sous sa clé
      // (_sigVoisins) ; calculée après, elle changeait la clé et le premier retour au niveau de départ gelait.
      const tE = performance.now();
      _e.donnees.empreinte = _empreinteDonnees();
      _e.donnees.msEmpreinte = performance.now() - tE;
      _reindexer();
      // En suivi, la place est celle du tracker ; en libre, dégagée aussi d'une structure dessinée (_coince).
      if (_e.mode === "libre") _degager(true);
      _lireEdition();
      _appliquerVue();
      _placerCamera();
      _e.msOuverture = performance.now() - t0;
      _e.raf = requestAnimationFrame(_image);
      // Focus dans la fenêtre (Tab y reste, _tabulation) ; rendu à l'appelant à la fermeture.
      try { _e.ov.focus({ preventScroll: true }); } catch (err) { /* focus refusé : sans effet sur la vue */ }
      console.log("[Vue3D] ouverte en " + Math.round(_e.msOuverture) + " ms (" + _e.tuiles.size + " tuiles)");
      return true;
    });
  }

  function _demonter(raison) {
    const e = _e;
    if (!e) return;
    _derniereFermeture = raison || "utilisateur";
    _retirerMarqueurSurvol(e.survol);
    e.survol = null;
    if (e.greffe) _degreffer(_derniereFermeture === "utilisateur" ? "fermeture" : _derniereFermeture);
    if (e.raf) cancelAnimationFrame(e.raf);
    clearInterval(e.minuterie);
    clearTimeout(e.minuterieEdition);
    e.ecouteurs.forEach(function (x) { x[0].removeEventListener(x[1], x[2], x[3]); });
    if (e.desabonner) e.desabonner();
    if (e.rendreRecherche) e.rendreRecherche();
    // Place libre retirée : l'équipe revoit la position du tracker (ou le partage tel qu'avant la 3D).
    if (e.publiee) { e.publiee = null; _prisePresence(null); }
    if (e.observateurTaille) { e.observateurTaille.disconnect(); e.observateurTaille = null; _observateursTaille--; }
    _quitterDessin();
    _fermerFiche();
    _libererMiniCarte();
    _libererVignette();
    document.documentElement.classList.remove("kta-vue3d-ouverte");
    document.documentElement.style.removeProperty("--kta-v3d-sous-haut");
    document.documentElement.style.removeProperty("--kta-v3d-sous-rangee");
    if (e.renderer) {
      e.tuiles.forEach(_libererTuile);
      (e.volPassages || []).forEach(_libererVolume);
      (e.voisins || []).forEach(_libererVoisin);
      if (e.cachesNiveau && e.cachesNiveau.voisins) e.cachesNiveau.voisins.forEach(_libererVoisin);
      e.cachesNiveau = null;
      if (e.matsV) {
        Object.keys(e.matsV).forEach(function (c) {
          Object.keys(e.matsV[c]).forEach(function (k) { e.matsV[c][k].dispose(); });
        });
      }
      if (e.matsPente) { e.matsPente.sol.dispose(); e.matsPente.plafond.dispose(); }
      if (e.matsTrous) Object.keys(e.matsTrous).forEach(function (k) { e.matsTrous[k].dispose(); });
      if (e.matsEstompes) e.matsEstompes.forEach(function (m) { m.dispose(); });
      if (e.texCiel) e.texCiel.dispose();
      if (e.matCiel) e.matCiel.dispose();
      if (e.icones) e.icones.forEach(function (t) { t.dispose(); });
      if (e.plaques) e.plaques.forEach(function (t) { t.tex.dispose(); t.mat.dispose(); });
      _libererChevrons();
      _viderGroupe(e.marqueursIti);
      _viderGroupe(e.itiPentes);
      if (e.ronds) e.ronds.geometry.dispose();
      if (e.distTot) e.distTot.geometry.dispose();
      if (e.sol) e.sol.geometry.dispose();
      if (e.avatar) e.avatar.geometry.dispose();
      if (e.mats) Object.keys(e.mats).forEach(function (k) { e.mats[k].dispose(); });
      if (e.moellons) e.moellons.dispose();
      if (e.texGrain) e.texGrain.dispose();
      (e.texStructures || []).forEach(function (t) { t.dispose(); });
      if (e.equipe) _viderEquipe();
      if (e.matsEquipe) e.matsEquipe.forEach(function (m) { m.dispose(); });
      [e.geoMembre, e.geoHalo, e.geoMarqueur].forEach(function (g) {
        if (g) Object.keys(g).forEach(function (k) { g[k].dispose(); });
      });
      [e.texLampeMembre, e.geoFaisceau, e.matFaisceau].forEach(function (o) { if (o) o.dispose(); });
      (e.lampesEquipe || []).forEach(function (l) { l.dispose(); });
      if (e.lampe) e.lampe.dispose();
      e.renderer.dispose();
      const gl = e.renderer.getContext();
      if (!gl.isContextLost()) e.renderer.forceContextLoss();
      _dernierGl = gl;
    }
    if (e.ov && e.ov.parentNode) e.ov.parentNode.removeChild(e.ov);
    _e = null;
    // 📏 compte de nouveau tous les niveaux sur la carte (niveauVue → undefined).
    if (typeof window.ktaDistanceTotaleRafraichir === "function") window.ktaDistanceTotaleRafraichir();
    _rendreFocus(e.retourFocus);
  }

  // Focus rendu à ce qui l'avait (le bouton cube), sinon au bouton de la barre.
  function _rendreFocus(el) {
    const r = el && el.isConnected ? el : document.querySelector(".kta-vue3d-ctrl a");
    if (r && typeof r.focus === "function") { try { r.focus({ preventScroll: true }); } catch (err) { /* rien */ } }
  }

  // Fermeture par l'utilisateur (✕, Échap, API). Suivi actif et position 3D écartée du tracker par un
  // déplacement : « Je suis ici ? » (Oui = recalage du tracker, Non = rien ne change). Rend true si recalé.
  // ⚠️ contrat : `opts.question === false` (choix d'urgence sur la carte, utils.js > ktaCarteAuPremierPlan) : jamais
  // la question, tracker jamais recalé ; la carte se place quand même là où était la vue.
  function fermer(opts) {
    const e = _e;
    if (!e) return Promise.resolve(false);
    // ⚠️ contrat : une place survolée (vue d'édition) dans un obstacle est dégagée avant « Je suis ici ? » et avant de
    // placer la carte : jamais un tracker recalé dans un pilier.
    if (e.mode === "libre" && e.libreBouge) _degager(true);
    const pos = { x: e.pos.x, y: e.pos.y }, niveau = e.niveau, sc = e.sc, bouge = e.aBouge;
    const suivi = e.mode === "suivi", retour = e.retourFocus;
    _retenirEdition(true);
    _demonter("utilisateur");
    console.log("[Vue3D] fermée");
    const actif = typeof window.getTrackingActif === "function" && window.getTrackingActif() === true;
    const tr = typeof window.getTrackingPosition === "function" ? window.getTrackingPosition() : null;
    // En suivi sans déplacement libre, la place est celle du tracker (la vue n'en garde qu'une version lissée).
    const ici = suivi && !bouge && tr && Number.isFinite(tr.x) && Number.isFinite(tr.y) ? { x: tr.x, y: tr.y } : pos;
    _placerCarte(ici, niveau);
    if (opts && opts.question === false) return Promise.resolve(false);
    if (!bouge || !actif || !tr || typeof window.recalerTrackerSurPoint !== "function" ||
        typeof window.ktaConfirm !== "function") return Promise.resolve(false);
    // Passé à un autre niveau que celui du tracker (🪜) : la question se pose aussi, et recale le niveau.
    const nivTr = typeof window.getTrackerLevel === "function" ? window.getTrackerLevel() : null;
    const autreNiveau = niveau !== null && Number.isInteger(nivTr) && niveau !== nivTr;
    if (Math.hypot(pos.x - tr.x, pos.y - tr.y) / sc < SEUIL_RECALAGE && !autreNiveau) return Promise.resolve(false);
    const texte = autreNiveau ? _t("vue3d.jeSuisIci.texteNiveau", { n: _fmtNiveau(niveau) })
      : _t("vue3d.jeSuisIci.texte");
    return window.ktaConfirm(window.ktaEsc(texte), {
      titre: window.ktaEsc(_t("vue3d.jeSuisIci.titre")),
      okLabel: window.ktaEsc(_t("vue3d.jeSuisIci.oui")),
      cancelLabel: window.ktaEsc(_t("vue3d.jeSuisIci.non"))
    }).then(function (oui) {
      // 🩸 La fenêtre de la question prend le focus et le rend à <html> en se fermant : il revient au bouton cube.
      _rendreFocus(retour);
      if (!oui) return false;
      // ⚠️ contrat (décision produit) : un recalage venu de la balade 3D est un SAUT (ancre `tp`) : ni validation, ni
      // distance estimée, la sortie n'en devient pas « terrain » au Carnet (journal.js > _classer). Hook inchangé.
      window.recalerTrackerSurPoint(pos.x, pos.y, niveau === null ? undefined : niveau, { teleport: true });
      return true;
    });
  }

  // ⚠️ contrat (décision produit) : à la sortie, la carte 2D se place là où l'on était en 3D, quelle que soit la
  // réponse à « Je suis ici ? » : niveau de la 3D (s'il diffère, après un passage 🪜), centre sur la position, sans
  // animation, zoom gardé (au moins 0). Pendant la 3D, la carte ne bouge pas. Plan orienté actif : setView ne
  // touche pas à la rotation (portée par le pane intercalaire de mapBearing.js, réappliquée au déplacement).
  function _placerCarte(p, niveau) {
    const map = window.map, cfg = window.APP_CONFIG || {};
    if (!map || typeof window.convertCoord !== "function" || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    if (cfg.multiLevel === true && Number.isInteger(niveau) && cfg.activeLevel !== niveau &&
        typeof window.ktaSetActiveLevel === "function") {
      try { window.ktaSetActiveLevel(niveau, { source: "vue3d" }); } catch (err) { /* niveau absent */ }
    }
    try {
      map.setView(window.convertCoord(p.x, p.y), Math.max(map.getZoom(), 0), { animate: false });
    } catch (err) { console.warn("[Vue3D] carte non recentrée :", err && err.message); }
  }

  function basculerVue() {
    if (!_e || (_e.vue !== "plongee" && !_permisGreffe("plongee"))) return;
    _e.vue = _e.vue === "plongee" ? "yeux" : "plongee";
    _appliquerVue();
    _retenirEdition(true);
  }

  // ⚠️ contrat (décision produit) : vue d'édition, zoom et inclinaison retenus par plan sur cet appareil
  // (config.js > get/setPlanEditionVue3D) ; jamais la place de la caméra libre (on rouvre sur sa place) ni un outil
  // armé. Ouverte en vue d'édition, tracker en marche compris (la caméra suit alors le tracker). Une greffe qui
  // interdit la vue d'édition ouvre à hauteur d'yeux (_permettrePlongee) et n'écrit rien : le réglage reste intact.
  function _lireEdition() {
    const e = _e, v = typeof window.getPlanEditionVue3D === "function" ? window.getPlanEditionVue3D() : null;
    if (!v) return;
    if (Number.isFinite(v.recul)) e.recul = Math.max(RECUL.min, Math.min(_reculMax(), v.recul));
    if (Number.isFinite(v.inclinaison)) {
      e.inclinaison = Math.max(INCLINAISON.min, Math.min(INCLINAISON.max, v.inclinaison));
    }
    if (v.on && _permisGreffe("plongee")) e.vue = "plongee";
  }

  // `tout de suite` : bascule et fermeture ; sinon après 400 ms sans changement (molette, pincement).
  function _retenirEdition(toutDeSuite) {
    const e = _e;
    if (!e || typeof window.setPlanEditionVue3D !== "function") return;
    clearTimeout(e.minuterieEdition);
    const ecrire = function () {
      if (_e !== e || !_permisGreffe("plongee")) return;
      window.setPlanEditionVue3D(null, { on: e.vue === "plongee", recul: e.recul, inclinaison: e.inclinaison });
    };
    if (toutDeSuite) ecrire(); else e.minuterieEdition = setTimeout(ecrire, 400);
  }

  function suivre() {
    if (!_e || !_trackerActif()) return;
    _e.mode = "suivi";
    _e.libreBouge = false;   // repasser en libre sans bouger ne remontre pas la place du tracker comme « en 3D »
    _e.niveauLibre = null;
    _e.tangage = 0;
    _majBoutonSuivre();
    _e.sale = true;
  }

  // Pose la position (coordonnées plan) sans test de collision : mesures, et plus tard « aller à » un point.
  function placer(x, y, cap) {
    if (!_e || !Number.isFinite(x) || !Number.isFinite(y)) return;
    _passerEnLibre();
    _e.pos.x = x; _e.pos.y = y;
    _e.aBouge = true; _e.libreBouge = true;
    if (Number.isFinite(cap)) _e.cap = (cap % 360 + 360) % 360;
    _e.sale = true;
  }

  function avancer(m) { if (!_e) return false; _passerEnLibre(); _rattacher(); return _pas(m, _e.cap); }

  function tourner(deg) { if (!_e || _enChute()) return; _passerEnLibre(); _e.cap = (_e.cap + deg + 360) % 360; _e.sale = true; }

  // `o.profilIti` : ajoute le profil de l'itinéraire (_profilIti), coûteux : jamais lu image par image.
  function etat(o) {
    if (!_e) {
      return { ouvert: false, contexteLibere: _dernierGl ? _dernierGl.isContextLost() : null,
        fermeture: _derniereFermeture, observateursTaille: _observateursTaille };
    }
    const e = _e, info = e.renderer.info, lv = _lampeEnVigueur();
    let construites = 0, visibles = 0;
    const yMax = { opaque: 0, murs: 0 }, boites = {};
    e.tuiles.forEach(function (t) {
      if (!t.obj) return;
      construites++;
      if (t.obj.visible) visibles++;
      t.obj.children.forEach(function (m) {
        const f = m.userData && m.userData.famille;
        if (f && m.geometry) {
          // Emprise de chaque famille (m), toutes tuiles construites : zones découpées au tube (checkup).
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          const bb = m.geometry.boundingBox, b = boites[f] || (boites[f] = { x0: Infinity, x1: -Infinity,
            y1: -Infinity, z0: Infinity, z1: -Infinity });
          b.x0 = Math.min(b.x0, bb.min.x); b.x1 = Math.max(b.x1, bb.max.x); b.y1 = Math.max(b.y1, bb.max.y);
          b.z0 = Math.min(b.z0, bb.min.z); b.z1 = Math.max(b.z1, bb.max.z);
        }
        if (f !== "opaque" && f !== "murs") return;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        yMax[f] = Math.max(yMax[f], m.geometry.boundingBox.max.y * m.scale.y);   // hauteur montrée (_echelleMurs)
      });
    });
    return {
      ouvert: true, contexteVivant: !e.renderer.getContext().isContextLost(), perdu: e.perdu, reprises: e.reprises,
      lampe: e.lampe ? +(e.lampe.intensity / (LAMPE.force * lv.courbe.force)).toFixed(2) : null,
      eclairage: { voulue: Object.assign({}, e.lampeVoulue), porteeVoulue: e.porteeVoulue,
        active: { intensite: lv.intensite, faisceau: lv.faisceau, jour: lv.jour },
        intensite: e.lampe ? +e.lampe.intensity.toFixed(2) : null,
        portee: e.lampe ? +e.lampe.distance.toFixed(2) : null, decay: e.lampe ? e.lampe.decay : null,
        angle: e.lampe ? +e.lampe.angle.toFixed(4) : null, penombre: e.lampe ? e.lampe.penumbra : null,
        halo: e.halo ? +e.halo.intensity.toFixed(3) : null, ambiance: e.ambiance ? e.ambiance.intensity : null,
        soleil: e.soleil ? { intensite: e.soleil.intensity, direction: e.soleil.position.clone().normalize().toArray()
          .map(function (v) { return +v.toFixed(3); }) } : null,
        fond: e.scene ? "#" + e.scene.background.getHexString() : null,
        brouillard: e.scene ? "#" + e.scene.fog.color.getHexString() : null,
        curseurs: [[e.curseurLampe, e.lampeValeur], [e.curseurFaisceau, e.faisceauValeur]].map(function (q) {
          const c = q[0];
          return c ? { id: c.id, valeur: Number(c.value), min: Number(c.min), max: Number(c.max), grise: c.disabled,
            texte: q[1].textContent, valuetext: c.getAttribute("aria-valuetext"),
            libelle: !!document.querySelector('label[for="' + c.id + '"]') } : null;
        }),
        jour: e.boutonJour ? { presse: e.boutonJour.getAttribute("aria-pressed"), grise: e.boutonJour.disabled }
          : null },
      portee: { distance: e.distance, rayon: +_rayonScene().toFixed(2), rayonVue: +_rayonVue().toFixed(2),
        recul: +e.recul.toFixed(3), limitee: _limitee(), tout: !_limitee() && !!e.porteeTout, diag: e.diag,
        reculMax: _reculMax(), near: e.camera ? e.camera.near : null,
        limiter: e.boutonLimiter ? { presse: e.boutonLimiter.getAttribute("aria-pressed"),
          grise: e.boutonLimiter.disabled, titre: e.boutonLimiter.title } : null,
        brume: e.scene ? [+e.scene.fog.near.toFixed(2), +e.scene.fog.far.toFixed(2)] : null,
        far: e.camera ? +e.camera.far.toFixed(2) : null, sol: e.sol ? +e.sol.scale.x.toFixed(2) : null,
        curseur: e.curseurPortee ? { valeur: Number(e.curseurPortee.value), min: Number(e.curseurPortee.min),
          grise: e.curseurPortee.disabled,
          max: Number(e.curseurPortee.max), texte: e.porteeValeur.textContent } : null,
        tuiles: _ecartTuiles(), zoomVisible: !!e.boutonsIncl && !e.boutonsIncl.hidden,
        zoomPlusGrise: !!e.zoomPlus && e.zoomPlus.disabled, zoomMoinsGrise: !!e.zoomMoins && e.zoomMoins.disabled },
      aBouge: e.aBouge, rapide: !!e.rapide, suiviDispo: !!e.suiviDispo, vue: e.vue, mode: e.mode,
      inclinaison: e.inclinaison,
      boussole: { angle: e.roseAngle, nord: e.nord, calibre: e.nordCalibre,
        libelle: e.boussole ? e.boussole.getAttribute("aria-label") : "",
        inclinaisonVisible: !!e.boutonsIncl && !e.boutonsIncl.hidden },
      niveau: e.niveau, niveauLibre: Number.isInteger(e.niveauLibre) ? e.niveauLibre : null,
      boucle: Object.assign({}, _boucle()),
      reindexations: e.reindexations, reindex: e.mesReindex || null, cacheNiveaux: _etatCacheNiveaux(),
      itiRefaits: e.itiRefaits,
      msIti: +e.msIti.toFixed(1),
      donnees: { signaux: e.donnees.signaux, verifs: e.donnees.verifs, refaites: e.donnees.refaites,
        degagees: e.donnees.degagees, attente: !!e.donnees.signal, ms: +e.donnees.ms.toFixed(1),
        msEmpreinte: +e.donnees.msEmpreinte.toFixed(2) },
      changementsNiveau: e.changementsNiveau, hauteur: e.hauteur, oeil: e.oeil, distance: e.distance,
      degagements: e.degagements,
      reglageHauteur: { visible: !!e.reglageHauteur && !e.reglageHauteur.hidden,
        bouton: _texteIco(e.boutonHauteur),
        valeur: e.hauteurValeur ? e.hauteurValeur.textContent : "" },
      rendu: e.rendu, poiMasques: e.poiMasques, zonesDecoupees: e.zonesDecoupees, rideaux: e.rideaux.slice(),
      facesRemblais: e.facesRemblais, facesEboulis: e.facesEboulis, zonesCreusees: e.zonesCreusees || 0,
      volumesIti: (e.volumesIti || []).length, rubans: Object.assign({}, e.rubans),
      liseres: Object.assign({}, e.liseres), arcs: _etatArcs(),
      piliersBras: e.piliersBras ? Object.fromEntries(e.piliersBras) : {},
      zonesTube: e.zonesTube, poiTube: e.poiTube, halos: e.halos,
      equipe: Object.assign({ membres: 0, membres3d: 0, reperes: 0, itineraires: 0 }, e.nbEquipe || {}),
      membres: e.equipe ? e.equipe.children.filter(function (o) { return o.userData.famille === "membre"; })
        .map(function (o) { return { x: o.position.x, z: o.position.z, vue3d: !!o.userData.vue3d }; }) : [],
      presence: { publiee: e.publiee ? Object.assign({}, e.publiee) : null, publications: e.publications },
      // Lampes des membres : une par silhouette (_lampeMembre), lumières réelles allumées (_majLampesMembres).
      lampesMembres: (e.lampesMembres || []).map(function (m) {
        const w = m.sprite.getWorldPosition(new THREE.Vector3());
        return { x: +m.g.position.x.toFixed(2), z: +m.g.position.z.toFixed(2), y: +w.y.toFixed(2), cap: m.cap,
          visible: m.sprite.visible, faisceau: !!m.faisceau && m.faisceau.visible,
          opacite: +m.sprite.material.opacity.toFixed(2), fog: m.sprite.material.fog,
          depthTest: m.sprite.material.depthTest, px: +m.px.toFixed(1), d: +m.d.toFixed(2), ecran: _ecran(w),
          lumiere: (e.lampesActives || []).indexOf(m) >= 0 };
      }),
      lumieresEquipe: e.lampesEquipe ? { nombre: e.lampesEquipe.length,
        allumees: e.lampesEquipe.filter(function (l) { return l.intensity > 0; }).length } : null,
      avatarEnfants: e.avatar ? e.avatar.children.length : 0,
      brouillard: e.scene ? { near: +e.scene.fog.near.toFixed(2), far: +e.scene.fog.far.toFixed(2) } : null,
      filtres: { panneauOuvert: !!(window.FilterPanel && window.FilterPanel.isVisible()),
        pastille: !!e.boutonFiltres && e.boutonFiltres.classList.contains("kta-filter-ctrl-actif") },
      recouverte: _recouverte(),
      passage: { visible: !!e.boiteNiveaux && !e.boiteNiveaux.hidden,
        haut: e.passageCibles && e.passageCibles.haut ? e.passageCibles.haut.niveau : null,
        bas: e.passageCibles && e.passageCibles.bas ? e.passageCibles.bas.niveau : null,
        liste: e.passageCibles ? e.passageCibles.liste.map(function (c) { return c.niveau; }) : [] },
      boutonRendu: _texteIco(e.boutonRendu),
      bandeau: Object.assign({ affiche: !!e.bandeau && !e.bandeau.hidden }, e.bandeauEtat),
      chevrons: e.nChevrons, chevronsVisibles: !!e.chevrons && !!e.chevrons.parent,
      survol: _etatSurvol(),
      recalcul: { enCours: e.recalcul.enCours, n: e.recalcul.n, echecs: e.recalcul.echecs, ms: e.recalcul.ms,
        raison: e.recalcul.raison, ecartM: e.ecartLibre === null || e.ecartLibre === undefined ? null :
          (Number.isFinite(e.ecartLibre) ? +e.ecartLibre.toFixed(2) : -1) },
      dessin: _etatDessin(),
      fichesObjets: { voulu: _fichesObjets(), bouton: e.boutonFiches ? e.boutonFiches.getAttribute("aria-pressed") : null },
      // Dernier résultat de la recherche (allerA), regard tenu en suivi et 🔍 de la rangée du haut montré ou non.
      recherche: Object.assign({ haut: !!(e.boutonRechercheHaut && !e.boutonRechercheHaut.hidden),
        preneur: !!e.rendreRecherche, regard: !!e.regard }, e.recherche || { allees: 0 }),
      fiche: e.fiche && e.fiche.objet ? { famille: e.fiche.famille, uid: e.fiche.objet.uid || null,
        type: e.fiche.objet.type, session: e.fiche.session, registre: e.fiche.registre,
        note: !!e.fiche.boite.querySelector(".kta-note-popup-textarea"),
        supprimer: !!e.fiche.boite.querySelector(".kta-note-popup-supprimer"),
        voir: !!e.fiche.boite.querySelector('[data-v3d="ficheVoir"]'),
        focus: e.fiche.boite.contains(document.activeElement) } :
        e.fiche ? { nom: String(e.fiche.point.nom || ""), x: e.fiche.point.x, y: e.fiche.point.y,
        passages: Array.prototype.map.call(e.fiche.boite.querySelectorAll("[data-v3d-passage]"), function (b) {
          return b.textContent;
        }) } : null,
      volumes: (e.volPassages || []).map(function (v) {
        return Object.assign({ genre: v.genre, tag: v.tag || null, forme: v.forme || null, moyen: v.moyen || null,
          sol: !!v.sol, plafond: !!v.plafond, ciel: !!v.ciel, grille: !!v.grille, echelons: !!v.echelons,
          passage: !!v.passage, monte: v.monte === undefined ? null : v.monte, construit: !!v.obj, x: v.x, y: v.y,
          solLocal: v.obj ? +v.obj.position.y.toFixed(3) : null,
          traverse: Number.isInteger(v.traverse) ? v.traverse : null,
          bouche: v.genre === "poi" ? [[-v.a, -v.b], [v.a, -v.b], [v.a, v.b], [-v.a, v.b]].map(function (q) {
            return _repere(v)(q[0], q[1]);
          }) : null,
          pente: v.p ? { dY: +v.p.dY.toFixed(3), tOuvert: +v.p.tOuvert.toFixed(3), autre: v.p.autre } : null,
          paroisPente: v.paroisPente || null,
          paroisPenteVues: v.obj ? v.obj.children.some(function (o) {
            return o.userData.famille === "paroiPente" && o.visible;
          }) : null },
          v.stats || {});
      }),
      voisins: _etatVoisins(),
      // Galeries inclinées du niveau et celle sous la place (_surPente) : t, s (m), sol (dy, m).
      pentes: (e.pentes || []).map(function (p) {
        return { autre: p.autre, dY: +p.dY.toFixed(3), hA: p.hA, hB: p.hB, tot: +p.tot.toFixed(3),
          tOuvert: +p.tOuvert.toFixed(3), sansSols: p.sansSols, demiA: +p.demiA.toFixed(3), demiB: +p.demiB.toFixed(3),
          raccordA: p.raccordA, raccordB: p.raccordB };
      }),
      pente: (function () {
        const q = _surPente(e.pos.x / e.sc, e.pos.y / e.sc, 0);
        return { sur: !!q, t: q ? +q.t.toFixed(4) : null, s: q ? +q.s.toFixed(3) : null, dy: q ? +q.dy.toFixed(3) : 0,
          plafond: q ? +q.plafond.toFixed(3) : null, autre: q ? q.p.autre : null, zone: !!(q && q.zone),
          franchies: e.pentesFranchies,
          itineraire: e.nItiPentes };
      })(),
      geste: e.geste ? { sens: e.geste.sens, t: Math.round(e.geste.t), bascule: e.geste.fait } : null,
      cameraY: +e.camera.position.y.toFixed(3), ramper: +(e.ramper || 0).toFixed(3),
      masses: { n: (e.masses || []).length, triangles: e.trianglesMasses || 0, triMax: e.trianglesMasseMax || 0,
        ms: +(e.msMasses || 0).toFixed(1), ralenti: +(e.ralenti === undefined ? 1 : e.ralenti).toFixed(3),
        sol: +_solMasse(e.pos.x / e.sc, e.pos.y / e.sc).toFixed(3),
        vide: Number.isFinite(e.vide) ? +e.vide.toFixed(3) : null,
        ouverts: (e.masses || []).map(function (m) { return m.ouverts.length; }),
        fermes: (e.masses || []).map(function (m) { return m.fermes; }),
        fonds: (e.masses || []).map(function (m) { return +m.H.toFixed(3); }),
        rampes: (e.masses || []).map(function (m) { return (m.rampes || []).map(function (r) { return r.bord; }); }),
        aspect: Object.assign({}, e.masseAspect || {}),
        chute: !!e.chute, chutes: e.chutes || 0, derniereChute: e.derniereChute || null,
        montees: e.montees || 0, derniereMontee: e.derniereMontee || null,
        fronts: e.frontsMasse || 0,
        bornes: (e.masses || []).map(function (m) { return !!m.borne; }), pieds: e.piedsMasse || 0 },
      // Sols abaissés qui débouchent (contrat : DEBOUCHE) : masses du niveau (les siennes, decale 0 ; les empruntées,
      // decale = D), dessins, bords posés, bascules de scène.
      debouches: { masses: (e.masses || []).filter(function (m) { return !!m.debouche; }).map(function (m) {
        return { uid: m.z.uid || null, D: +m.debouche.D.toFixed(3), decale: +m.decale.toFixed(3),
          roche: +m.debouche.roche.toFixed(3), autre: m.debouche.autre, borgne: +m.debouche.borgne.toFixed(3),
          bascule: +m.debouche.bascule.toFixed(3), aucun: m.perces.aucun, tout: m.perces.tout };
      }), dessines: e.debouchesDessines || 0, pans: Object.assign({}, e.pansDebouche || {}),
      franchis: e.debouchesFranchis || 0, piliers: e.piliersDebouche || 0,
      plongeants: (e.plongeNiveaux || []).slice(),
      dedans: !!_masseDebouche(e.pos.x / e.sc, e.pos.y / e.sc) },
      plaques: e.plaques ? { n: e.plaques.size, octets: Array.from(e.plaques.values()).reduce(function (s, t) {
        return s + t.octets;
      }, 0), noms: Array.from(e.plaques.values()).map(function (t) { return t.nom; }),
      bodoni: Array.from(e.plaques.values()).filter(function (t) { return t.bodoni; }).length,
      police: _police.etat } : null,
      fondu: +(e.fonduOp || 0).toFixed(2),
      fonduPresent: !!e.fondu && !!e.fondu.parentNode && !e.fondu.hidden,
      bandeauNiveau: e.bandeauNiveau && !e.bandeauNiveau.hidden ? e.bandeauNiveau.textContent : null,
      pos: { x: e.pos.x, y: e.pos.y }, cap: e.cap, butees: e.butees, images: e.images,
      densite: e.renderer.getPixelRatio(), densiteCran: e.dens ? e.dens.cran : 0,
      densiteBaseMs: e.dens && e.dens.base ? +e.dens.base.toFixed(1) : null,
      niveauEdition: e.boiteNiveauEdition ? { visible: !e.boiteNiveauEdition.hidden,
        texte: e.niveauEditionValeur.textContent, haut: !e.niveauEditionHaut.disabled,
        bas: !e.niveauEditionBas.disabled } : null,
      camera: { vise: e.vise ? { x: e.vise.x, z: e.vise.z } : null, centre: Object.assign({}, _centreScene()),
        visee: Object.assign({}, _viseeCamera()), place: !!e.boutonPlace && !e.boutonPlace.hidden,
        edition: !!e.ov && e.ov.classList.contains("kta-v3d-edition") },
      mesure: e.bandeauMesure ? { affiche: !e.bandeauMesure.hidden,
        lignes: Array.prototype.map.call(e.bandeauMesure.children, function (l) { return l.textContent; }) } : null,
      tuiles: e.tuiles.size, construites: construites, visibles: visibles, compte: e.compte, yMax: yMax,
      boites: boites,
      panneaux: Array.from(e.panneaux).map(function (sp) {
        return { visible: sp.visible && !!sp.parent && sp.parent.visible, x: sp.position.x, z: sp.position.z,
          y: +sp.position.y.toFixed(3), haloY: sp.userData.halo ? +sp.userData.halo.position.y.toFixed(3) : null,
          nom: sp.userData.poi.nom, jonction: !!sp.userData.poi.jonction, ecran: _ecran(sp.position),
          dansVolume: !!sp.userData.poi.anneau, depthTest: sp.material.depthTest, ordre: sp.renderOrder,
          genre: sp.userData.poi.genre, danger: !!sp.userData.poi.danger, favori: !!sp.userData.poi.favori,
          bord: sp.userData.poi.bord, halo: !!sp.userData.halo && sp.userData.halo.visible,
          haloXZ: sp.userData.halo ? [sp.userData.halo.position.x, sp.userData.halo.position.z] : null,
          opacite: +sp.material.opacity.toFixed(2), echelle: +sp.scale.x.toFixed(2), fond: sp.userData.fond,
          icone: !!sp.userData.poi.icone, masque: !!sp.userData.poi.masque, lie: !!sp.userData.poi.lie,
          part: +(sp.userData.part || 1).toFixed(3),
          canvasLibere: !!sp.userData.texPanneau && sp.userData.texPanneau.image.width === 0,
          passage: !!sp.userData.poi.passage,
          boite: sp.userData.poi.ecran ? ["x", "y", "w", "h"].map(function (c) {
            return +sp.userData.poi.ecran[c].toFixed(1);
          }) : null,
          largeurEcran: +_largeurEcran(sp).toFixed(3),
          lettrePx: +(_largeurEcran(sp) * (sp.userData.ratio || 0) * (e.camera.aspect || 1) * (sp.userData.lettre || 0) *
            (e.cv.clientHeight || 0)).toFixed(1) };
      }),
      desencombre: e.desencombre ? Object.assign({}, e.desencombre) : null,
      vignette: _etatVignette(),
      murDecale: e.mats.murs.polygonOffset === true,
      // Recul en profondeur du sol (SOL_RECULE) et des matériaux posés dessus, plans de la caméra (checkup § 45).
      profondeur: (function () {
        const d = function (m) {
          return { decale: m.polygonOffset === true, facteur: m.polygonOffsetFactor, unites: m.polygonOffsetUnits };
        };
        const sol = [e.mats.sol, e.mats.solGalerie].concat(["haut", "bas"].reduce(function (l, k) {
          return e.matsV && e.matsV[k] ? l.concat([e.matsV[k].sol, e.matsV[k].solGalerie]) : l;
        }, [])).map(d);
        const zones = ["transp", "hachSol", "opaque", "eauGalerie", "rubans"].map(function (k) {
          const m = e.mats[k];
          return { mat: k, recule: m.polygonOffset === true && (m.polygonOffsetFactor > 0 || m.polygonOffsetUnits > 0) };
        });
        return { near: e.camera.near, far: e.camera.far, sol: sol, zones: zones, maniereSol: _maniereSol(),
          solMat: { transparent: e.sol.material.transparent, opacite: e.sol.material.opacity,
            couleur: e.sol.material.colorWrite, profondeur: e.sol.material.depthWrite, ordre: e.sol.renderOrder } };
      })(),
      commandes: e.commandes, pave: !!e.pave && e.pave.isConnected,
      stick: e.stickZone ? _etatStick() : null, toucheNom: e.toucheNom, codesBas: e.codesBas,
      greffe: e.greffe ? { nom: e.greffe.nom, appels: Object.assign({}, e.greffe.appels),
        objets: e.greffe.groupe.children.length, dansScene: e.greffe.groupe.parent === e.scene,
        hud: e.greffe.hud.isConnected, reglage: Object.assign({}, e.greffe.reglage) } : null,
      menusHaut: { favoris: !!e.boutonFavoris && !e.boutonFavoris.hidden,
        historique: !!e.boutonHistorique && !e.boutonHistorique.hidden, ouvert: e.menuHaut ? e.menuHaut.quel : null,
        lignes: e.menuHaut ? Array.prototype.map.call(e.menuHaut.el.querySelectorAll(".kta-v3d-menu-ligne"),
          function (b) { return { texte: b.textContent.trim(), actif: !b.disabled }; }) : [] },
      reglages: { ouvert: !!e.tuileReglages && !e.tuileReglages.hidden,
        repere: !!e.boutonReglages && e.boutonReglages.classList.contains("kta-v3d-modifie"),
        indic: _texteIco(e.indicMode), boussole: !!e.boussole && !e.boussole.hidden,
        guidage: _guidageMontre() },
      miniCarte: _etatMiniCarte(),
      itineraire: Object.assign({ largeurVoulue: LARGEUR_ITI, lisereVoulu: ITI.lisere, couleur: _couleursIti().hexRuban,
        couleurLisere: _couleursIti().hexLisere, couleurChevrons: _couleursIti().hexLisere, chevrons: e.itiChevrons },
      e.nbMarqueurs, _mesureIti(!!(o && o.profilIti))),
      ronds: e.listeRonds.map(function (r) { return Object.assign({}, r); }),
      distanceTotale: e.listeDistTot ? Object.assign({ dansScene: !!(e.distTot && e.distTot.parent === e.scene),
        largeur: SURLIGNE.larg, y: SURLIGNE.y,
        emprise: e.distTot ? (e.distTot.geometry.computeBoundingBox(), {
          x0: +e.distTot.geometry.boundingBox.min.x.toFixed(3), x1: +e.distTot.geometry.boundingBox.max.x.toFixed(3),
          z0: +e.distTot.geometry.boundingBox.min.z.toFixed(3), z1: +e.distTot.geometry.boundingBox.max.z.toFixed(3),
          y1: +e.distTot.geometry.boundingBox.max.y.toFixed(3) }) : null }, e.listeDistTot) : null,
      triangles: info.render.triangles, appels: info.render.calls,
      geometries: info.memory.geometries, textures: info.memory.textures,
      msOuverture: Math.round(e.msOuverture || 0), msIndex: Math.round(e.msIndex), msTuiles: Math.round(e.msTuiles),
      msFaces: +(e.msFaces || 0).toFixed(2), facesStructures: e.facesStructures || 0
    };
  }

  // Vignette photo (checkup) : POI, nombre de photos, place à l'écran (centre de l'image, décalée au-dessus du
  // panneau), taille en px CSS, compteurs de lectures, de vignettes posées et libérées.
  function _etatVignette() {
    const e = _e, V = e.vignette;
    if (!V) return null;
    const s = V.sp, r = { cle: V.cle, n: V.n, visible: !!s && s.visible && !!s.parent, lectures: V.lectures,
      posees: V.posees, liberees: V.liberees, sans: V.sans.size, nom: s && s.userData.poi ? s.userData.poi.nom : null };
    if (!r.visible) return r;
    const haut = new THREE.Vector3().setFromMatrixColumn(e.camera.matrixWorld, 1);
    const h = s.scale.y, centre = s.position.clone().addScaledVector(haut, (0.5 - s.center.y) * h);
    const c = _ecran(centre), b = _ecran(s.position.clone().addScaledVector(haut, -s.center.y * h));
    r.ecran = c;
    r.hPx = c && b ? +Math.abs(b.y - c.y).toFixed(1) * 2 : null;
    r.opacite = +s.material.opacity.toFixed(2);
    return r;
  }

  // Joystick (checkup) : zone et anneau en px de la page, débattement, vitesse relative, direction, course.
  function _etatStick() {
    const e = _e, z = e.stickZone.getBoundingClientRect(), a = e.stickAnneau.getBoundingClientRect();
    const st = e.stick;
    return { zone: { x: z.left, y: z.top, w: z.width, h: z.height },
      anneau: { x: a.left + a.width / 2, y: a.top + a.height / 2, w: a.width },
      bouton: e.stickBouton.getBoundingClientRect().width, actif: !!st, m: st ? +st.m.toFixed(3) : 0,
      ang: st ? Math.round(st.ang) : 0, course: !!(st && st.fortDepuis && performance.now() - st.fortDepuis > APPUI_LONG),
      libres: e.stickLibres };
  }

  // Ruban de l'itinéraire tel que construit (checkup), lu dans la géométrie des tuiles construites (m) : largeur
  // médiane de la bande claire et du liseré, nombre de bandes claires et leur longueur totale, chevrons de sens
  // (nombre, centres [x, z], composante de la pointe sur +x du premier). Hauteur des bandes : sol seulement.
  function _mesureIti(profil) {
    const ruban = [], lisere = [], chev = [], centres = [];
    let bandes = 0, longueur = 0, pointeX = null;
    _e.tuiles.forEach(function (t) {
      if (!t.obj) return;
      t.obj.children.forEach(function (m) {
        if (m.userData.famille !== "itineraire" || !m.geometry) return;
        const p = m.geometry.attributes.position.array;
        for (let q = 0; q + 17 < p.length; q += 18) {
          const d = function (i, j) { return Math.hypot(p[q + 3 * i] - p[q + 3 * j], p[q + 3 * i + 2] - p[q + 3 * j + 2]); };
          const l = [d(0, 1), d(1, 2), d(0, 2)].sort(function (a, b) { return a - b; }), y = p[q + 1];
          if (Math.abs(y - ITI.y - ITI.dy) < 1e-4) chev.push(q);
          else if (Math.abs(y - ITI.y) < 1e-4) { ruban.push(l[0]); bandes++; longueur += l[1]; }
          else if (Math.abs(y - ITI.y + 0.005) < 1e-4) lisere.push(l[0]);
        }
        // Chevron = deux quadrilatères consécutifs : centre = moyenne de leurs 12 sommets ; pointe = sommet commun.
        for (let k = 0; k + 1 < chev.length; k += 2) {
          let x = 0, z = 0;
          for (let i = 0; i < 6; i++) {
            x += (p[chev[k] + 3 * i] + p[chev[k + 1] + 3 * i]) / 12;
            z += (p[chev[k] + 3 * i + 2] + p[chev[k + 1] + 3 * i + 2]) / 12;
          }
          if (pointeX === null) pointeX = +((p[chev[k]] + p[chev[k + 1]]) / 2 - x).toFixed(3);
          centres.push([+x.toFixed(3), +z.toFixed(3)]);
        }
        chev.length = 0;
      });
    });
    const med = function (t) {
      if (!t.length) return null;
      t.sort(function (a, b) { return a - b; });
      return +t[t.length >> 1].toFixed(3);
    };
    return Object.assign({ ruban: med(ruban), lisere: med(lisere), bandes: bandes, longueurRuban: +longueur.toFixed(3),
      chevronsGeo: centres.length, chevronsXZ: centres, pointeX: pointeX }, profil ? _profilIti() : null);
  }

  // Profil de l'itinéraire construit (checkup : par-dessus les volumes) : un quadrilatère par entrée
  // [x, z, yMin, yMax, clair] (m, centre ; clair = bande du ruban, sinon liseré), chevrons [x, z, y], étapes
  // [x, z, y], la plus haute bande des rubans des tracés (rubansYMax) et leurs quadrilatères [x, z, yMin, yMax].
  function _profilIti() {
    const e = _e, cols = _couleursIti(), rouge = Math.round(cols.ruban.r * 255), profil = [], rubansY = [], rubansQ = [];
    const quads = function (m, f) {
      const p = m.geometry.attributes.position.array, c = m.geometry.attributes.color.array;
      for (let q = 0; q + 17 < p.length; q += 18) {
        let x = 0, z = 0, y0 = Infinity, y1 = -Infinity;
        for (let i = 0; i < 6; i++) {
          x += p[q + 3 * i] / 6; z += p[q + 3 * i + 2] / 6;
          y0 = Math.min(y0, p[q + 3 * i + 1]); y1 = Math.max(y1, p[q + 3 * i + 1]);
        }
        f(+x.toFixed(3), +z.toFixed(3), +y0.toFixed(3), +y1.toFixed(3), c[q] === rouge);
      }
    };
    e.tuiles.forEach(function (t) {
      if (!t.obj) return;
      t.obj.children.forEach(function (m) {
        if (!m.geometry) return;
        if (m.userData.famille === "itineraire") {
          quads(m, function (x, z, y0, y1, clair) { profil.push([x, z, y0, y1, clair ? 1 : 0]); });
        } else if (m.userData.famille === "rubans") {
          quads(m, function (x, z, y0, y1) { rubansY.push(y1); rubansQ.push([x, z, y0, y1]); });
        }
      });
    });
    const chevronsY = [];
    if (e.chevrons && e.chevrons.geometry) quads(e.chevrons, function (x, z, y0) { chevronsY.push([x, z, y0]); });
    const etapesY = [];
    if (e.marqueursIti) {
      e.marqueursIti.children.forEach(function (g) {
        if (g.userData.famille === "etape") etapesY.push([+g.position.x.toFixed(3), +g.position.z.toFixed(3),
          +g.position.y.toFixed(3)]);
      });
    }
    return { profil: profil, chevronsY: chevronsY, etapesY: etapesY,
      rubansYMax: rubansY.length ? Math.max.apply(null, rubansY) : null, rubans: rubansQ };
  }

  // Part de la largeur de l'écran couverte par un panneau visible (checkup : pas plus que PRES.ecran de près).
  function _largeurEcran(sp) {
    if (!sp.visible) return 0;
    const c = _e.camera, d = sp.position.clone().applyMatrix4(c.matrixWorldInverse).z;
    if (d >= 0) return 0;
    return sp.scale.x / (2 * -d * Math.tan(c.fov * Math.PI / 360) * (c.aspect || 1));
  }

  // Point de la scène → position à l'écran (px de la page), pour viser un panneau (checkup).
  function _ecran(v) {
    const r = _e.cv.getBoundingClientRect(), q = new THREE.Vector3(v.x, v.y, v.z).project(_e.camera);
    return { x: r.left + (q.x + 1) / 2 * r.width, y: r.top + (1 - q.y) / 2 * r.height, devant: q.z < 1 };
  }

  // Parois des tuiles construites du mode galerie, en mètres [[x0, z0, x1, z1]] (checkup : aucune ne se croise).
  function parois() {
    if (!_e) return [];
    const out = [];
    _e.tuiles.forEach(function (t) { if (t.obj && t.parois) Array.prototype.push.apply(out, t.parois); });
    return out;
  }

  // Textures des structures et des parois (checkup) : interrupteur, maillages des tuiles construites par matériau,
  // couleurs des sommets des maillages à couleur unie, matériaux texturés (tailles, mipmaps, anisotropie, `lits` :
  // écart relatif de la rangée la plus éloignée de la médiane, haut pour un appareil à lits de mortier, faible pour la
  // roche brute ; paroi : `pierre` ou moellons) et échelle mesurée sur les arêtes horizontales et verticales des
  // faces texturées : { x, z (milieu, m), sens "h" | "v", uvParM } (paroi : uv de la géométrie × `repeat` de sa
  // carte, l'échelle vue). Remblais et effondrement : matériaux `remblais` et `eboulis` (aretes au plus 4 000 par
  // matériau). ms : dessin des matériaux des structures, de la pierre des parois et des zones à cette ouverture ;
  // dessins : durée du premier dessin de chaque texture dans la page.
  function textures() {
    if (!_e) return null;
    const e = _e, mats = { roche: e.mats.roche, parpaing: e.mats.parpaing, opaque: e.mats.opaque, murs: e.mats.murs,
      paroi: e.mats.paroi, paroiUnie: e.mats.paroiUnie, remblais: e.mats.remblais, eboulis: e.mats.eboulis,
      porte: e.mats.porte, tole: e.mats.tole, murPierre: e.mats.murPierre };
    const r = { actives: _texturesActives(), bouton: !!e.boutonTextures && e.boutonTextures.getAttribute("aria-pressed"),
      uvParMetre: { roche: 1 / ROCHE.m, parpaing: 1 / PARPAING.m, pierre: 1 / PIERRE.m, remblais: 1 / REMBLAIS.m,
        eboulis: 1 / EBOULIS.m,
        moellons: { h: 1 / (MOELLON.l * MOELLONS_MOTIF.l), v: 1 / (MOELLON.h * MOELLONS_MOTIF.h) } },
      maillages: {}, couleurs: {}, teintes: {}, aretes: [], ms: Math.round(e.msTextures || 0), msParoi: Math.round(e.msParoi || 0),
      msZones: Math.round(e.msZones || 0),
      dessins: Object.assign({}, _appareilsMs), materiaux: {} };
    const lits = function (cv) {
      const w = cv.width, h = cv.height, d = cv.getContext("2d").getImageData(0, 0, w, h).data, l = [];
      for (let y = 0; y < h; y++) {
        let t = 0;
        for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; t += d[o] + d[o + 1] + d[o + 2]; }
        l.push(t / w);
      }
      const med = l.slice().sort(function (a, b) { return a - b; })[h >> 1];
      return +(l.reduce(function (m, v) { return Math.max(m, Math.abs(v - med)); }, 0) / med).toFixed(3);
    };
    // Pente moyenne de la normal map (0 = plat) : force du relief que la lampe fait ressortir.
    const pente = function (cv) {
      const w = cv.width, h = cv.height, d = cv.getContext("2d").getImageData(0, 0, w, h).data;
      let t = 0;
      for (let i = 0; i < d.length; i += 4) t += Math.hypot(d[i] / 127.5 - 1, d[i + 1] / 127.5 - 1);
      return +(t / (w * h)).toFixed(3);
    };
    ["roche", "parpaing", "paroi", "remblais", "eboulis", "porte", "tole", "murPierre"].forEach(function (k) {
      const m = mats[k];
      if (!m || !m.map) return;
      r.materiaux[k] = { pente: m.normalMap ? pente(m.normalMap.image) : 0, carte: m.map.image.width + "x" + m.map.image.height, normale: !!m.normalMap,
        relief: m.normalMap ? m.normalMap.image.width : 0,
        mipmaps: m.map.generateMipmaps && (!m.normalMap || m.normalMap.generateMipmaps),
        anisotropie: m.map.anisotropy, couleursSommets: m.vertexColors, recule: m.polygonOffset,
        lits: lits(m.map.image) };
    });
    r.materiaux.paroi.pierre = !!e.texPierre && e.mats.paroi.map === e.texPierre.couleur;
    // Mur en ligne : la carte et le relief mêmes de la pierre des parois, calage de sa tête (MUR_PIERRE).
    if (r.materiaux.murPierre) {
      r.materiaux.murPierre.pierre = !!e.texPierre && mats.murPierre.map === e.texPierre.couleur &&
        mats.murPierre.normalMap === e.texPierre.normale;
      r.materiaux.murPierre.tete = MUR_PIERRE.tete;
    }
    // Traces d'outil de la roche dessinée à la finesse en vigueur (_rocheBrute).
    const tr = (_appareils[_fin() > 1 ? "roche@" + _fin() : "roche"] || {}).traces;
    if (r.materiaux.roche && tr) {
      r.materiaux.roche.traces = { fissures: tr.fissures, pic: { passes: tr.pic.passes, coups: tr.pic.coups,
        orientations: tr.pic.orientations.length }, lance: { passes: tr.lance.passes, coups: tr.lance.coups,
        penteMax: +tr.lance.penteMax.toFixed(3) } };
    }
    // Claveaux des arcs (matériau fait au premier arc texturé) et teinte moyenne des cartes ([r, v, b] sur 255) de
    // la pierre des claveaux et de celle des parois, à comparer.
    const moyenne = function (cv) {
      const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data, t = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) { t[0] += d[i]; t[1] += d[i + 1]; t[2] += d[i + 2]; }
      return t.map(function (v) { return +(v / (d.length / 4)).toFixed(1); });
    };
    const mc = e.mats.claveau;
    if (mc) {
      r.materiaux.claveau = { pente: pente(mc.normalMap.image), carte: mc.map.image.width + "x" + mc.map.image.height,
        normale: !!mc.normalMap, couleursSommets: mc.vertexColors, moyenne: moyenne(mc.map.image),
        ms: Math.round(e.msClaveau || 0) };
    }
    const mb = e.mats.blocage;
    if (mb) {
      r.materiaux.blocage = { pente: pente(mb.normalMap.image), carte: mb.map.image.width + "x" + mb.map.image.height,
        normale: !!mb.normalMap, couleursSommets: mb.vertexColors, moyenne: moyenne(mb.map.image),
        ms: Math.round(e.msBlocage || 0) };
    }
    if (r.materiaux.paroi.pierre) r.materiaux.paroi.moyenne = moyenne(e.mats.paroi.map.image);
    if (r.materiaux.murPierre) r.materiaux.murPierre.moyenne = moyenne(mats.murPierre.map.image);
    // Textures HD : préférence, état en vigueur, bouton, grain de détail ; mémoire des textures de la vue (images
    // distinctes × 4 octets, mipmaps compris : × 4 / 3).
    const images = new Set();
    (e.texStructures || []).forEach(function (t) { if (t.image) images.add(t.image); });
    let octets = 0;
    images.forEach(function (im) { octets += im.width * im.height * 4 * 4 / 3; });
    // Faces de roche : longues brisées en pans (nombre, pans, empreinte de leurs origines), courtes entières.
    const pans = e.pans || { longues: new Map(), courtes: new Set() }, lignes = [];
    let nbPans = 0;
    pans.longues.forEach(function (sig, k) { nbPans += sig.length; lignes.push(k + ":" + sig.join("|")); });
    r.pans = { longues: pans.longues.size, pans: nbPans, courtes: pans.courtes.size,
      empreinte: _hachage(lignes.sort(function (a, b) { return a < b ? -1 : (a > b ? 1 : 0); }).join(";")) };
    r.hd = { voulu: e.hd === true, actif: _hdActif(), finesse: _fin(),
      bouton: e.boutonTexturesHD ? e.boutonTexturesHD.getAttribute("aria-pressed") : null,
      grise: e.boutonTexturesHD ? e.boutonTexturesHD.disabled : null, grain: !!e.texGrain,
      cle: e.mats.sol.customProgramCacheKey ? e.mats.sol.customProgramCacheKey() : null,
      images: images.size, mo: +(octets / 1048576).toFixed(2) };
    // Sol et plafond (🧱 coupé : noirs, sans carte ni relief). `motif` : "sol" | "ciel" ; `calage` : coordonnées de
    // texture rendues au coin (x0, z0) du carré, à comparer à (x0, z0) / SOL.m (_calerCarre).
    r.sols = {};
    r.msSol = Math.round(e.msSol || 0);
    r.uvParMetre.sol = 1 / SOL.m;
    const C = e.cartesSol;
    ["sol", "plafond", "solGalerie", "plafondGalerie"].forEach(function (k) {
      const m = e.mats[k], q = r.sols[k] = { carte: !!m.map, relief: !!m.normalMap, couleur: "#" + m.color.getHexString() };
      if (!m.map || !C) return;
      q.motif = m.map.image === C.sol.carre.couleur.image ? "sol" : m.map.image === C.ciel.carre.couleur.image ? "ciel" : "?";
      q.taille = m.map.image.width;
      q.memeCalage = m.map.repeat.equals(m.normalMap.repeat) && m.map.offset.equals(m.normalMap.offset);
      q.repetition = [m.map.repeat.x, m.map.repeat.y];
    });
    if (C) {
      const cote = e.sol.scale.x, x0 = e.sol.position.x - cote / 2, z0 = e.sol.position.z + cote / 2;
      const t = C.sol.carre.couleur;
      // Coin (u, v) = (0, 0) du plan unité : x = x0, z = z0 (v du plan opposé à z).
      r.calage = { rendu: [t.offset.x, t.offset.y], attendu: [x0 / SOL.m, z0 / SOL.m], cote: cote };
      // Motif : luminance moyenne, écart type et 95e centile (0 à 255), luminance relative du 5e centile (WCAG),
      // couture (écart moyen entre la dernière et la première rangée, et colonne, rapporté à l'écart moyen entre deux
      // rangées voisines : ~1 = sans couture), pente du relief.
      r.motifs = {};
      [["sol", C.sol.carre], ["ciel", C.ciel.carre]].forEach(function (q) {
        const cv = q[1].couleur.image, n = cv.width, d = cv.getContext("2d").getImageData(0, 0, n, n).data;
        const L = new Float32Array(n * n);
        let s = 0, s2 = 0, bord = 0, dedans = 0;
        for (let p = 0; p < n * n; p++) {
          L[p] = 0.2126 * d[p * 4] + 0.7152 * d[p * 4 + 1] + 0.0722 * d[p * 4 + 2];
          s += L[p]; s2 += L[p] * L[p];
        }
        for (let i = 0; i < n; i++) {
          bord += Math.abs(L[i] - L[(n - 1) * n + i]) + Math.abs(L[i * n] - L[i * n + n - 1]);
          dedans += Math.abs(L[(n >> 1) * n + i] - L[((n >> 1) - 1) * n + i]) +
            Math.abs(L[i * n + (n >> 1)] - L[i * n + (n >> 1) - 1]);
        }
        const moy = s / (n * n), tri = Float32Array.from(L).sort(), lin = function (v) {
          v /= 255;
          return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
        };
        r.motifs[q[0]] = { moyenne: +moy.toFixed(1), ecart: +Math.sqrt(s2 / (n * n) - moy * moy).toFixed(1),
          p95: +tri[Math.floor(n * n * 0.95)].toFixed(1), lum5: +lin(tri[Math.floor(n * n * 0.05)]).toFixed(4),
          couture: +(bord / dedans).toFixed(2), pente: pente(q[1].normale.image), taille: n };
      });
      // Traces d'outil du ciel dessiné à la finesse en vigueur (_cielCarriere).
      const dessinCiel = _appareils[_fin() > 1 ? "ciel@" + _fin() : "ciel"];
      r.motifs.ciel.traces = dessinCiel && dessinCiel.traces ? { passes: dessinCiel.traces.passes,
        coups: dessinCiel.traces.coups, orientations: dessinCiel.traces.orientations.length } : null;
    }
    r.materiaux.paroi.repetition = [e.mats.paroi.map.repeat.x, e.mats.paroi.map.repeat.y];
    if (e.mats.paroi.normalMap) {
      r.materiaux.paroi.repetitionRelief = [e.mats.paroi.normalMap.repeat.x, e.mats.paroi.normalMap.repeat.y];
    }
    const parMat = {};
    e.tuiles.forEach(function (t) {
      if (!t.obj) return;
      t.obj.children.forEach(function (me) {
        const nom = Object.keys(mats).filter(function (k) { return mats[k] && me.material === mats[k]; })[0];
        if (!nom || !me.geometry) return;
        r.maillages[nom] = (r.maillages[nom] || 0) + 1;
        const g = me.geometry, p = g.attributes.position.array, uv = g.attributes.uv && g.attributes.uv.array;
        // Couleurs des sommets : `couleurs` des maillages unis, `teintes` des texturés qui en tiennent compte (roche).
        if (!uv || me.material.vertexColors) {
          const c = g.attributes.color.array, table = uv ? r.teintes : r.couleurs;
          const vus = table[nom] || (table[nom] = []);
          for (let i = 0; i < c.length; i += 3) {
            const hex = "#" + [c[i], c[i + 1], c[i + 2]].map(function (v) { return v.toString(16).padStart(2, "0"); }).join("");
            if (vus.indexOf(hex) < 0) vus.push(hex);
          }
          if (!uv) return;
        }
        for (let tr = 0; tr < p.length / 9 && (parMat[nom] || 0) < 4000; tr++) {
          for (let k = 0; k < 3; k++) {
            const a = tr * 3 + k, b = tr * 3 + (k + 1) % 3;
            const dx = p[b * 3] - p[a * 3], dy = p[b * 3 + 1] - p[a * 3 + 1], dz = p[b * 3 + 2] - p[a * 3 + 2];
            const lh = Math.hypot(dx, dz), sens = Math.abs(dy) < 1e-6 ? "h" : lh < 1e-6 ? "v" : null;
            const l = Math.hypot(lh, dy);
            if (!sens || l < 0.05) continue;
            const rep = nom === "paroi" || nom === "murPierre" ? me.material.map.repeat : null;
            const du = (uv[b * 2] - uv[a * 2]) * (rep ? rep.x : 1), dv = (uv[b * 2 + 1] - uv[a * 2 + 1]) * (rep ? rep.y : 1);
            parMat[nom] = (parMat[nom] || 0) + 1;
            r.aretes.push({ x: (p[a * 3] + p[b * 3]) / 2, z: (p[a * 3 + 2] + p[b * 3 + 2]) / 2, y: p[a * 3 + 1],
              y1: p[b * 3 + 1], v0: uv[a * 2 + 1], sens: sens, mat: nom, uvParM: Math.hypot(du, dv) / l });
          }
        }
      });
    });
    return r;
  }

  // Mesure : `images` rendus en tournant sur place (un tour complet), chacun suivi d'une lecture d'un pixel qui
  // attend la fin du travail du GPU. Temps par image = CPU + GPU, sans la synchronisation à l'écran. Un premier
  // tour non compté compile les shaders et envoie géométries et textures au GPU.
  function mesurer(opts) {
    if (!_e) return null;
    const e = _e, n = (opts && opts.images) || 120, gl = e.renderer.getContext();
    const px = new Uint8Array(4), temps = [];
    const cap0 = e.cap;
    _gererTuiles(true);
    _gererVoisins(true);
    let tri = 0, appels = 0;
    const t00 = performance.now();
    for (let i = 0; i < 12; i++) {
      e.cap = (cap0 + i * 30) % 360;
      _placerCamera();
      e.renderer.render(e.scene, e.camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    }
    const msPremierTour = performance.now() - t00;
    for (let i = 0; i < n; i++) {
      e.cap = (cap0 + i * 360 / n) % 360;
      _placerCamera();
      const t0 = performance.now();
      e.renderer.render(e.scene, e.camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      temps.push(performance.now() - t0);
      tri = Math.max(tri, e.renderer.info.render.triangles);
      appels = Math.max(appels, e.renderer.info.render.calls);
    }
    e.cap = cap0;
    e.sale = true;
    temps.sort(function (a, b) { return a - b; });
    const moy = temps.reduce(function (s, v) { return s + v; }, 0) / n;
    return {
      images: n, msPremierTour: Math.round(msPremierTour), msMoy: +moy.toFixed(2),
      msMed: +temps[Math.floor(n / 2)].toFixed(2), msP95: +temps[Math.floor(n * 0.95)].toFixed(2),
      msMax: +temps[n - 1].toFixed(2), trianglesMax: tri, appelsMax: appels,
      memoire: { geometries: e.renderer.info.memory.geometries, textures: e.renderer.info.memory.textures }
    };
  }

  window.KtaVue3D = {
    ouvrir: ouvrir, fermer: fermer, etat: etat, mesurer: mesurer, basculerVue: basculerVue, incliner: incliner,
    raccourcis: raccourcis,
    panner: panner, surPlace: surPlace, niveauEdition: niveauEdition,
    basculerSuivi: basculerSuivi, basculerRendu: basculerRendu, changerNiveau: changerNiveau, parois: parois,
    textures: textures, basculerTextures: function () { return _basculerTextures(); },
    basculerTexturesHD: function () { return _basculerTexturesHD(); },
    avancer: avancer, tourner: tourner, suivre: suivre, placer: placer, reglerHauteur: reglerHauteur,
    reglerPortee: reglerPortee, reglerLampe: reglerLampe, reglerFaisceau: reglerFaisceau,
    reglerPleinJour: reglerPleinJour, limiterPortee: limiterPortee, zoomer: zoomer, reglerNiveauxVus: reglerNiveauxVus,
    reglerEstomper: reglerEstomper, altitude: altitude, entremeles: entremeles, rayon: rayon,
    origineItineraire: origineItineraire, placerSurTracker: placerSurTracker, trackerRecale: trackerRecale,
    charge: function () { return !!THREE; },
    greffer: greffer,
    viser: viser,
    allerA: allerA,
    // Survol de l'itinéraire, à hauteur d'yeux ou vu d'en haut selon la vue : lancer() → true s'il part ;
    // pause([oui]) ; vitesse(1 | 2 | 4 | 8) ; arreter() ; actif() ; propose() : vue ouverte et survol possible.
    survol: { lancer: lancerSurvol, pause: function (oui) { return pauseSurvol(oui); }, vitesse: vitesseSurvol,
      arreter: function () { return _arreterSurvol("api"); },
      actif: function () { return !!(_e && _e.survol); },
      propose: function () { return !!_e && (!!_e.survol || (_survolDispo() && !_urgenceEnCours())); } },
    // Niveau de la scène : undefined vue fermée, null plan à un niveau. Lu par 📏 et ⛏️ (groupe 📐) : la mesure
    // compte le niveau de la vue, pas forcément le niveau actif de la carte (passage 🪜, suivi).
    niveauVue: function () { return _e ? _e.niveau : undefined; },
    // Dernier objet montré sur la carte par « Voir sur la carte » (checkup) : { famille, uid, centre, fiche, at }.
    derniereMontre: function () {
      return _derniereMontre ? { famille: _derniereMontre.famille, uid: _derniereMontre.uid,
        centre: _derniereMontre.centre, fiche: _derniereMontre.fiche,
        surbrillance: !!(_derniereMontre.trait && _derniereMontre.trait._map), at: _derniereMontre.at } : null;
    },
    // Passages avec ou sans geste (fondu, descente) : false = bascule immédiate (mesures, checkup).
    gesteAnime: function (oui) { if (oui !== undefined) _gesteAnime = oui !== false; return _gesteAnime; }
  };
})();
