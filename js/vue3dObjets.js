/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dObjets.js — rendu des objets de la vue 3D : structures dressées et itinéraire par-dessus, mode galerie
// (tubes, js/galerieEmprise.js), Comblé et effondrement, POI en panneaux et vignette photo, membres d'une extension
// (lecture seule), accès de surface sans passage, arc de soutènement et formes de patrimoine, itinéraire (galerie
// inclinée, étapes, 🏁), ronds d'intersection, surlignage 📏. Partie de la vue 3D : espace partagé et contrats en
// tête de vue3d.js.

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { BLANC, BLOCAGE, CHATIERE, CLAVEAU, COLIMACON, COULEUR_CALCAIRE, DIM_ACCES, EBOULIS, EPURE, ITI, LARGEUR_ITI,
    LARGEUR_TRACE, Lot, MUR_PIERRE, ORDRE_SOL, PANNEAU_REDUIT, PARPAING, PENTE, PIERRE, PLAQUE, POI_GALERIE,
    PORTAIL, REMBLAIS, ROCHE, SOL, SURLIGNE, TUILE, VOLUME, _anneau, _couleur, _dessus, _epaisseurLigne, _estLigne,
    _etendueDebouche, _faceOmbree, _fondPied, _heliceDe, _indexer, _itiDuNiveau, _masseSol, _murLigne, _murLigneMemo,
    _police,
    _premierTag, _prisme, _prismeEtendu, _prismePied, _ruban, _rubanIti, _rubanSol, _solMasse, _surNiveau,
    _surPente, _t, _tab, _typeTraceMontre } = V;
  // Définis dans un fichier chargé après celui-ci : liés à la fin du chargement (V.aLier).
  let _eauCreusee, _eauNoyeeDebouche, _eauNoyeePassage, _fondSous, _lotsEau, _nappe, _paroiSousEau, _poserEau;
  V.aLier.push(function () {
    ({ _eauCreusee, _eauNoyeeDebouche, _eauNoyeePassage, _fondSous, _lotsEau, _nappe, _paroiSousEau, _poserEau } = V);
  });
  let ENTRE, GABARIT, ORDRE_DALLE, _capDalle, _epDalleEntre, _maillesTrous,
    _ajouterTrous, _altitudeVoisin, _bitsVoisin, _canvasDe, _carteNormale, _centreScene,
    _champBoucle, _compter, _dallesGalerie, _detailler, _fin, _flancsDalleEntre, _gererTuiles, _habiller,
    _hauteurDuNiveau, _itiMiniCarte, _itineraire, _lampeEnVigueur, _liaisonsPortail, _lignesSol, _matBlocage,
    _matClaveau, _matDalleGalerie, _matMurPierre, _matTrou, _matZone, _matsPente, _matsTextures, _montreDansScene,
    _montresAlt, _niveauxEdition, _paroiEntre, _paroiTexturee, _penteDeLaZone, _permisGreffe, _px, _rayonScene,
    _releverPente, _sceneGreffe, _structurePente, _structureSurPente, _structureSurTremie, _textureDe,
    _pointsEnVigueur, _texturesPeintes, _trousEntre, _urgenceEnCours, _videDe, _vuSousPlafond, _zoneDePente, _zoneJonction, _zoneSous;
  V.aLier.push(function () { ({ ENTRE, GABARIT, ORDRE_DALLE, _capDalle, _epDalleEntre, _maillesTrous,
    _ajouterTrous, _altitudeVoisin, _bitsVoisin, _canvasDe, _carteNormale,
    _centreScene, _champBoucle, _compter, _dallesGalerie, _detailler, _fin, _flancsDalleEntre, _gererTuiles,
    _habiller, _hauteurDuNiveau, _itiMiniCarte, _itineraire, _lampeEnVigueur, _liaisonsPortail, _lignesSol,
    _matBlocage, _matClaveau, _matDalleGalerie, _matMurPierre, _matTrou, _matZone, _matsPente, _matsTextures,
    _montreDansScene, _montresAlt, _niveauxEdition, _paroiEntre, _paroiTexturee, _penteDeLaZone, _permisGreffe, _px,
    _rayonScene, _releverPente, _sceneGreffe, _structurePente, _structureSurPente, _structureSurTremie, _textureDe,
    _pointsEnVigueur, _texturesPeintes, _trousEntre, _urgenceEnCours, _videDe, _vuSousPlafond, _zoneDePente,
    _zoneJonction, _zoneSous } = V); });
  let _paroisIrregulieres = V._paroisIrregulieres;   // vue3dEnrichi.js
  let _decalageBloc, _montre;   // vue3dRoche.js, vue3dEnrichi.js
  V.aLier.push(function () { ({ _decalageBloc, _montre, _paroisIrregulieres } = V); });
  let CLAVEAU_BRUT, _aFinir, _blocBras, _bornerFinition, _entre, _feuilleMacon, _murMacon;   // vue3dMacon.js
  let _piedMacon, _pierreMargelle, _tirage;   // vue3dMacon.js
  V.aLier.push(function () {
    ({ CLAVEAU_BRUT, _aFinir, _blocBras, _bornerFinition, _entre, _feuilleMacon, _murMacon, _piedMacon,
      _pierreMargelle, _tirage } = V);
  });
  let _ajouterOuvrages, _battantUse, _fer, _ouvrager;   // vue3dOuvrages.js
  V.aLier.push(function () { ({ _ajouterOuvrages, _battantUse, _fer, _ouvrager } = V); });
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  // Hauteur minimale à l'écran (px CSS) des lettres d'un panneau en vue plongeante : dézoomé, un panneau à l'échelle de
  // la scène n'avait plus que 3 px de texte.
  const PANNEAU_LETTRE_MIN = 13;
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
  // Marqueurs de l'itinéraire : disque et mât à chaque étape, 🏁 en panneau à l'arrivée (m).
  const MARQUEUR = { rayon: 0.25, mat: 0.6, epMat: 0.03, y: 0.055 };
  // Ronds d'intersection (option de la carte) : disque à la couleur du rond 2D, au-dessus des rubans des tracés.
  const ROND = { rayon: 0.35, cotes: 16, y: 0.04 };
  // Part de la hauteur du plan des deux volumes qui bouchent (même règle du pas, KtaGalerie) : ⚠️ contrat (décision
  // produit, révision du 14/11/2026) : Comblé (`remblais`) monte JUSQU'AU CIEL (comblement total) ; l'effondrement
  // garde 60 % (on voit par-dessus l'éboulis). Le long d'un tracé qui les traverse, la galerie est creusée dedans
  // (_volumeCreuse, couloir = KtaGalerie.dansCouloir). Dans une eau creusée ou un sol abaissé, ils descendent au fond.
  const HAUTEUR_ZONE = { remblais: 1, effondrement: 0.6 };
  // Effondrement : la hauteur des volumes posés « comme un éboulis » (cône d'un puits comblé, itinéraire enjambé).
  const HAUTEUR_REMBLAIS = HAUTEUR_ZONE.effondrement;
  // Comblé jusqu'au ciel : dessus un peu sous le plafond (pas de scintillement avec lui) ; faces du couloir décollées
  // de COULOIR_FACE vers l'intérieur (pas de scintillement avec la paroi d'un tube).
  const SOUS_CIEL = 0.004, COULOIR_FACE = 0.02;
  // Pas (m) des faces du Comblé et de l'effondrement qui descendent au fond d'une eau ou d'un sol abaissé (celui des
  // parois de tube : vue3dEau.js > EAU.paroi).
  const FOND_PAS = 0.25;
  const PANNEAU = { l: 1.6, h: 0.5 };   // m : taille d'un panneau de POI de près
  // De près : rien sous PRES.min, fondu jusqu'à PRES.net ; jamais plus large que PRES.ecran de la largeur de l'écran
  // (au téléphone en portrait, un panneau de 1,6 m à 2 m couvrait tout l'écran).
  // `ecranEdition` : plafond en vue plongeante, plus large, pour qu'un panneau à icône garde ses lettres de
  // PANNEAU_LETTRE_MIN px sur un téléphone (393 px : 222 px de large).
  const PRES = { min: 1, net: 2.2, ecran: 0.45, ecranEdition: 0.6 };
  // Dé-chevauchement des panneaux à l'écran (_desencombrer) : grille de `cellule` px, `marge` px entre deux panneaux.
  // À hauteur d'yeux, seuls les panneaux à plus de `loinYeux` m peuvent être masqués (ceux de près ne bougent pas).
  const DESENCOMBRE = { cellule: 64, marge: 4, loinYeux: 12 };
  // Distance des points (_majPanneaux) : le panneau s'efface sur la dernière `fondu` part ; urgence relue tous les `ms`.
  const LOIN = { fondu: 0.2, ms: 400 };
  // Vignette photo du POI le plus proche (_majVignette) : `px` côté long de l'image réduite (cadre compris), `part`
  // hauteur rapportée à la largeur pleine d'un panneau (PANNEAU.l, avant sa coupe au texte), `ecart` part de sa
  // hauteur laissée au-dessus du panneau, `garde` avance du POI déjà montré (pas de clignotement entre deux POI).
  const VIGNETTE = { px: 256, cadre: 6, part: 0.45, ecart: 0.06, garde: 0.85 };
  const HAUTEUR_MUR = 0.98;         // vue d'édition : un mur passe sous pilier et front (_echelleMurs)
  // 2e masse (pilier-2, front-2) : la même roche, à peine plus chaude (teinte par sommet multipliée par la texture,
  // même matériau et même maillage que la 1re, blanche ; chacune nuancée par structure : NUANCE_ROCHE). Discrète
  // (décision produit) : on la devine, sans plus ; la distinction franche se lit 🧱 coupé (couleurs de la légende),
  // sur la carte 2D et la mini-carte. 🩸 Pas de second matériau : préparé au premier pilier de 2e masse, il
  // retardait d'une image le changement de niveau sous le fondu (WebKit).
  const MASSE_2 = { "pilier-2": true, "front-2": true }, TEINTE_MASSE_2 = "#eed6b8";
  // Nuance de roche par structure (🧱 activé, _nuanceRoche) : deux piliers voisins ne sortent plus du même moule. La
  // teinte de la structure (blanc, ou TEINTE_MASSE_2) est assombrie de 0 à `clair` et tirée vers le chaud ou le
  // froid d'au plus `chaud` (une composante abaissée : une couleur de sommet ne dépasse jamais 1). Discrète exprès.
  // ⚠️ contrat : les plages de la 1re et de la 2e masse ne se recouvrent pas (rapport bleu / rouge des sommets).
  const NUANCE_ROCHE = { clair: 0.16, chaud: 0.06 };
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
  // Panneau d'un passage (POI jonction) : lisible jusqu'à 1 m (là où 🪜 apparaît), effacé seulement sous 0,8 m.
  const PRES_PASSAGE = { min: 0.8, net: 1 };
  const COULEUR_FER = "#5e5a52";    // échelons, montants, grille : couleur de la scène, pas de la charte de l'UI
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
  // Profil du trou (t en part de `large`, y en part de `trou`, vers le haut) : sol droit, flancs bas, voûte surbaissée
  // (plus large que haut : on y passe en rampant, pas debout).
  const PROFIL_CHATIERE = [[-0.5, 0], [0.5, 0], [0.5, 0.7], [0.4, 0.9], [0.18, 1], [-0.18, 1], [-0.4, 0.9],
    [-0.5, 0.7]];
  const FAMILLE_PLAQUE = "'KTA Emoji', 'Bodoni Moda', 'Bodoni 72', Didot, 'Times New Roman', Georgia, serif";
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

  // Hauteur (m) du dessus du volume enjambé (ITI_SUR) sous (x, z), 0 hors de tout volume. Sans le sol des masses.
  function _volumeIti(x, z) {
    const l = _e.volumesIti || [];
    for (let i = 0; i < l.length; i++) {
      const v = l[i], a = v.ring;
      if (x < v.x0 || x > v.x1 || z < v.z0 || z > v.z1) continue;
      let r = false;
      for (let j = 0, k = a.length - 1; j < a.length; k = j++) {
        const p = a[j], q = a[k];
        if ((p[1] > z) !== (q[1] > z) && x < (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]) + p[0]) r = !r;
      }
      if (r) return v.h !== undefined ? v.h : _e.hauteur * HAUTEUR_REMBLAIS;
    }
    return 0;
  }

  // Hauteur (m) où poser un repère de l'itinéraire en (x, z) : le dessus du volume enjambé, sinon le sol local
  // (masse au sol : _solMasse, négatif dans un creux).
  function _dessusIti(x, z) {
    const h = _volumeIti(x, z), s = _solMasse(x, z);
    return h > 0 ? Math.max(h, s) : s;
  }

  // Segment de (ax, az), direction (ux, uz), longueur L (m) coupé aux bords des volumes → [{ d0, d1, h, face }] (d en
  // m depuis le début) ; face = direction normée du bord franchi à d0 (morceaux suivants).
  // 🩸 h = le dessus du VOLUME seul (_volumeIti), constant sur le morceau. Jamais le sol d'une masse lu au milieu :
  // il varie le long d'une rampe, et _rubanIti le prenait pour un plancher (ruban à plat en l'air au pied de la pente).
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
        out.push({ d0: d0, d1: c.d, h: _volumeIti(ax + ux * dm, az + uz * dm), face: face });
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
  // `alt` : l'autre itinéraire comparé, à la teinte de la carte (canon `calcules/itinerary-alt`, magenta), pas au bleu.
  function _couleursIti() {
    const e = _e;
    if (e.itiCouleurs) return e.itiCouleurs;
    const j = _jetonsSombres(), ruban = new THREE.Color(), lisere = new THREE.Color(), alt = new THREE.Color();
    try { ruban.setStyle(j.interaction); } catch (err) { ruban.set(0x8cb4ff); }
    try { lisere.setStyle(j.fond); } catch (err) { lisere.set(0x0a0d18); }
    const sa = typeof window.ktaResolveStyle === "function" ? window.ktaResolveStyle("calcules", "itinerary-alt") : null;
    try { alt.setStyle(sa && sa.color ? sa.color : j.interaction); } catch (err) { alt.copy(ruban); }
    return (e.itiCouleurs = { ruban: ruban, lisere: lisere, alt: alt, hexRuban: j.interaction, hexLisere: j.fond });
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
    const forme = [n], brut = _faconDe(null) !== null;   // blocs écornés (rendu enrichi)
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
          lot.dv = alea() + _decalageBloc();
          const cb = { r: col.r * k, g: col.g * k, b: col.b * k }, ub = m * alea() * (_decalageBloc() || 1);
          // Coin abattu au plus de ce qui laisse le cœur couvert ; à peine, le long du bloc voisin.
          const prises = [[], [0, 3], [1, 2], [0, 1], [2, 3]][cs[4]];
          if (brut) _blocBras(lot, c4, yb, yt, cb, m, ub, c4.map(function (q, j) {
            return prises.indexOf(j) < 0 ? 0.16 - 2 * r : 0.02;
          }), i === 0, i === n - 1);
          else _prisme(lot, c4, yb, yt, cb, i === n - 1, m, ub);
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
    parois.macon = _faconDe(null);
    if (parois.macon) parois.finir = [];
    // Niveaux entremêlés et zones jonction (_paroiEntre, _trousEntre, _zoneJonction) : coupes, trous du gabarit et
    // chambres en pente.
    const trous = {}, solPente = new Lot(), plafondPente = new Lot(), solMasse = new Lot(), flancsDalle = new Lot();
    const eaux = _lotsEau(trous);   // eau creusée (vue3dEau.js)
    if (mx) {
      t.parois = []; t.paroisY = [];
      for (let i = 0; i < t.g.length; i++) {
        const ps = mx.paroisDe(t.g[i]), col = _couleurParoi(mx.pieces[t.g[i]]);
        for (let k = 0; k < ps.length; k++) {
          const s = ps[k], x0 = s[0] / sc, z0 = s[1] / sc, x1 = s[2] / sc, z1 = s[3] / sc;
          _paroiEntre(col ? paroisUnies : parois, x0, z0, x1, z1, h, col, t.paroisY);
          _paroiSousEau(col ? paroisUnies : parois, x0, z0, x1, z1, col);
          t.parois.push([x0, z0, x1, z1]);
        }
      }
      t.flancsDalle = _trousEntre(trous, mx, t.g, h, flancsDalle) + _flancsDalleEntre(flancsDalle, mx, t.g);
    }
    // Textures (🧱) : roche, parpaing (murs en surface) et pierre de taille (murs en ligne) dans leurs lots, couleur
    // blanche (texture naturelle, jamais teintée par la légende) ; un type sans texture garde sa couleur unie dans
    // le lot d'origine. Remblais et effondrement (deux volumes) texturés : un lot chacun, chambres et tubes ensemble
    // (_zoneGalerie) ; 🧱 coupé, les lots d'origine.
    const roche = new Lot(), parpaing = new Lot(), pierreMur = new Lot(), tx = _e.textures === true;
    const remblaisTex = new Lot(), eboulis = new Lot(), arcs = _lotsArc(opaque, h);
    if (ombre) roche.ombre = parpaing.ombre = pierreMur.ombre = ombre;
    if (parois.macon) { parpaing.finir = []; pierreMur.finir = []; }
    roche.brise = !_montre("roche");
    pierreMur.dv = -(h + MUR_PIERRE.tete) / MUR_PIERRE.m;
    const motifs = { roche: ROCHE.m, parpaing: PARPAING.m, pierre: MUR_PIERRE.m };
    const lotsTex = { roche: roche, parpaing: parpaing, pierre: pierreMur };
    const lotsTube = { opaque: opaque, eau: eauTube, eaux: eaux, hachSol: hachSol, hachRideau: hachRideau,
      remblais: tx ? remblaisTex : remblaisTube, eboulis: tx ? eboulis : null, texRemblais: tx };
    for (let i = 0; i < t.s.length; i++) {
      if (t.s[i].type === "arc") { _arcSoutenement(arcs, t.s[i], mx); continue; }
      const s = t.s[i], tex = _e.textures ? _textureDe(s.type) : null;
      const col = !tex ? _couleur("structures", s.type) : tex === "roche" ? _nuanceRoche(s) : BLANC;
      const m = tex ? motifs[tex] : undefined;
      const lot = tex ? lotsTex[tex] : _estMur(s.type) ? murs : opaque;
      const hs = h;   // mur compris : ramené en vue d'édition par _echelleMurs
      const pente = _structurePente(s);
      // Prise dans un débouché (contrat : DEBOUCHE) : une seule géométrie sur toute son étendue. Vue du niveau du
      // dessous (pied à 0), elle monte jusqu'au plafond du niveau de la zone ; vue du niveau de la zone, le pied d'un
      // pilier à bras et d'une ligne suit le fond (_fondPied).
      const ed = pente ? null : _etendueDebouche(s), monte = ed && ed[0] === 0 ? ed : null;
      if (tex === "roche" && s.type === "pilier-bras") {
        const O = lot.ombre;
        if (monte && O) lot.ombre = Object.assign({}, O, { plafond: monte[1] });
        let fait;
        try { fait = _pilierBras(lot, s, pente, monte ? monte[1] : hs, col, m); } finally { lot.ombre = O; }
        if (fait) {
          if (monte) _e.piliersDebouche = (_e.piliersDebouche || 0) + 1;
          if (!pente) _structureSurTremie(lot, s, hs, col, m);
          continue;
        }
      }
      // Rendu enrichi : mur dessiné droit, puis bâti pierre par pierre quelques images plus tard (vue3dMacon.js).
      if (lot.finir && !pente && !ed) _aFinir(lot, function (l) { return _murMacon(l, s, hs, tex); });
      if (pente) {
        _structureSurPente(lot, s, pente, hs, col, m);
      } else if (tex === "roche" && !ed && _paroisIrregulieres(lot, s, hs, col, m)) {
        // Rendu enrichi : faces creusées, même pied et même tête (vue3dEnrichi.js).
      } else if (_estLigne(s.type)) {
        if (monte) _murLigne(lot, s.points, sc, _epaisseurLigne(s.type), hs, col, m, monte);
        else _murLigneMemo(lot, s, sc, _epaisseurLigne(s.type), hs, col, m);
      } else {
        if (ed) _prismeEtendu(lot, _anneau(s.points, sc), ed[0], ed[1], col, m);
        else _prismePied(lot, _anneau(s.points, sc), hs, col, true, m);
      }
      _bornerFinition(lot);
      if (!pente) _structureSurTremie(lot, s, hs, col, m);
    }
    for (let i = 0; i < t.z.length; i++) {
      const z = t.z[i], ring = _anneau(z.points, sc);
      if (ring.length < 3) continue;
      // Masse au sol : son dessus en talus (_masseSol), en chambre comme en tube ; ni prisme ni découpe aux parois.
      if (z.type === "masse-sol") {
        _masseSol(remblaisTex, opaque, z, trous, solPente, solMasse, roche);
        _eauNoyeeDebouche(z, eaux.surface);   // trou d'un débouché au-dessus d'un niveau noyé (vue3dEau.js)
        continue;
      }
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
        // Creusée à sa profondeur (vue3dEau.js) ; là où il n'y a pas de bassin (sol en pente, masse au sol, fond
        // impossible) : la nappe posée sur le sol réel (vue3dEau.js > _nappe).
        _eauCreusee(z, eaux).forEach(function (r) { _nappe(transp, r, _couleur("zones", z.type, "fillColor")); });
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
      if (_vuSousPlafond(famille)) m.visible = _e.vue !== "plongee";
      m.renderOrder = ordre;
      m.matrixAutoUpdate = false;
      m.userData.famille = famille;
      if (famille === "murs") _echelleMur(m);
      if (lot.finir && lot.finir.length) (t.finir || (t.finir = [])).push({ lot: lot, mesh: m, i: 0 });
      groupe.add(m);
    };
    ajouter(opaque, _e.mats.opaque, 0, "opaque");
    ajouter(rubans, _e.mats.rubans, 0, "rubans");
    ajouter(rubansFond, _e.mats.rubansFond, 0, "rubans");
    ajouter(murs, _e.mats.murs, 0, "murs");
    if (roche.plein() || parpaing.plein()) _matsTextures();
    ajouter(roche, _e.mats.roche, 0, "opaque");
    ajouter(parpaing, _e.mats.parpaing, 0, "murs");
    if (pierreMur.plein()) ajouter(pierreMur, _matMurPierre(), 0, "murs");
    _poserArcs(arcs, ajouter);
    ajouter(lumineux, _e.mats.iti, 1, "itineraire");
    ajouter(transp, _e.mats.transp, 2);
    ajouter(hachSol, _e.mats.hachSol, 0, "opaque");
    ajouter(hachRideau, _e.mats.hachRideau, 2);
    if (parois.p.length || flancsDalle.p.length) _paroiTexturee();
    ajouter(parois, _e.mats.paroi, 0, "parois");
    ajouter(paroisUnies, _e.mats.paroiUnie, 0, "parois");
    ajouter(flancsDalle, _e.mats.paroi, 0, _familleFlancs());
    ajouter(remblaisTube, _e.mats.opaque, 0, "remblais");
    if (remblaisTex.p.length) _matZone("remblais");
    ajouter(remblaisTex, _e.mats.remblais, 0, "remblais");
    if (eboulis.p.length) _matZone("eboulis");
    ajouter(eboulis, _e.mats.eboulis, 0, "effondrement");
    ajouter(eauTube, _e.mats.eauGalerie, 2, "eau");
    _poserEau(t, groupe, eaux, ajouter);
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
    for (let i = 0; i < t.r.length; i++) {
      _compter(_e.rubans, t.r[i].alternative ? "itineraireAlternatif" : t.r[i].type);
      _rubanIti(lumineux, t.r[i]);
    }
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
  // e.itiAlternatifM : longueur (m) de l'autre trajet confiée au ruban (ses écarts au niveau affiché ; checkup).
  function _poserTuilesIti(iti) {
    const e = _e, taille = e.tuilesActives ? TUILE : 0;
    e.itiAlternatifM = iti.reduce(function (s, r) {
      if (!r.alternative) return s;
      for (let i = 1; i < r.points.length; i++) {
        s += Math.hypot(r.points[i].x - r.points[i - 1].x, r.points[i].y - r.points[i - 1].y) / e.sc;
      }
      return s;
    }, 0);
    _indexer({ structures: [], zones: [], roads: iti, points: [] }, e.sc, taille).forEach(function (t, k) {
      t.iti = true; t.cle = "i:" + k;
      e.tuiles.set(t.cle, t);
    });
    e.compteIti = iti.length;
    e.itiPoses = (e.itiPoses || 0) + 1;   // relu par les gravats, qui s'écartent du ruban (vue3dGravats.js)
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
    delete e.rubans.itineraireAlternatif;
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
    t.eau = null;
    t.finir = t.macon = null;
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
  // Famille des flancs de dalle d'une tuile : dans celle du niveau actif, ceux d'un voisin du dessus (cachés en vue
  // d'édition, comme les plafonds : _vuSousPlafond) ; dans celle d'un voisin, ceux de la dalle sous le sol du niveau
  // actif (_entreDe : bits du niveau actif seulement), vus d'en haut aussi.
  function _familleFlancs() {
    return _e.bitsPlans ? "dalleSous" : "dalleEntre";
  }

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

  function _construireTuileGalerie(t) {
    const e = _e, m = e.galerie, sc = e.sc, h = e.hauteur;
    const sol = new Lot(), plafond = new Lot(), parois = new Lot(), opaque = new Lot(), lumineux = new Lot();
    const rubans = new Lot(), paroisUnies = new Lot(), rubansFond = new Lot();
    const eau = new Lot(), hachSol = new Lot(), hachRideau = new Lot(), remblais = new Lot(), eboulis = new Lot();
    if (e.textures === true) parois.ombre = { sol: 0, plafond: h };   // ombre de contact (OMBRE_CONTACT)
    // Rendu enrichi : parois bâties pierre par pierre quelques images plus tard (vue3dMacon.js), comme les tubes du Mixte.
    parois.macon = _faconDe(null);
    if (parois.macon) parois.finir = [];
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
        _paroiSousEau(col ? paroisUnies : parois, x0, z0, x1, z1, col);
        t.parois.push([x0, z0, x1, z1]);
      }
    }
    // Niveau entremêlé du dessus (contrat : une galerie du dessus a toujours un sol) : flancs au bord des trous de son
    // sol, faces du dessous de sa dalle au-dessus de nos pièces.
    const flancsDalle = new Lot(), dalles = _dallesGalerie(m, t.g);
    t.flancsDalle = _trousEntre(trous, m, t.g, h, flancsDalle);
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
    if (_montre("roche")) rocheMasse.ombre = parois.ombre;
    const eaux = _lotsEau(trous);
    const lots = { trous: trous, solCreux: solCreux, solMasse: solMasse, rocheMasse: rocheMasse, opaque: opaque, eau: eau,
      eaux: eaux,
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
      if (_vuSousPlafond(famille)) me.visible = e.vue !== "plongee";
      if (lot.finir && lot.finir.length) (t.finir || (t.finir = [])).push({ lot: lot, mesh: me, i: 0 });
      groupe.add(me);
    };
    ajouter(sol, e.mats.solGalerie, ORDRE_SOL, "sol");
    if (solCreux.p.length) ajouter(solCreux, _matsPente().sol, ORDRE_SOL, "sol");
    if (solMasse.p.length) ajouter(solMasse, _matsPente().solMasse, 0, "remblais");
    if (rocheMasse.p.length) { _matsTextures(); ajouter(rocheMasse, _e.mats.roche, 0, "opaque"); }
    ajouter(plafond, e.mats.plafondGalerie, 0, "plafond");
    if (parois.p.length || flancsDalle.p.length) _paroiTexturee();
    ajouter(parois, e.mats.paroi, 0, "parois");
    ajouter(paroisUnies, e.mats.paroiUnie, 0, "parois");
    ajouter(flancsDalle, e.mats.paroi, 0, _familleFlancs());
    Object.keys(dalles).forEach(function (k) {
      ajouter(dalles[k], _matDalleGalerie(k), ORDRE_DALLE.face, "dalleEntre");
    });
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
    _poserEau(t, groupe, eaux, ajouter);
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

  // Zone en mode galerie : découpée à chaque pièce de l'emprise qu'elle touche. Eau sans bassin : la nappe sur le sol
  // réel (vue3dEau.js > _nappe) ; remblais et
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
      _eauNoyeeDebouche(z, lots.eaux && lots.eaux.surface);
      return;
    }
    // Eau creusée à sa profondeur : entière comme la masse (son fond passe sous les parois, prolongées jusqu'à lui :
    // vue3dEau.js > _paroiSousEau) ; là où il n'y a pas de bassin, la nappe découpée aux pièces ci-dessous.
    const nappes = z.type === "eau" ? _eauCreusee(z, lots.eaux) : [];
    if (z.type === "eau" && !nappes.length) {
      e.zonesDecoupees.eau = (e.zonesDecoupees.eau || 0) + 1;
      return;
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    ring.forEach(function (q) {
      x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]);
    });
    const col = _couleur("zones", z.type, "fillColor");
    const pieces = m.piecesPres(x0 * sc, y0 * sc, x1 * sc, y1 * sc);
    for (let i = 0; i < pieces.length; i++) {
      const piece = _metres(m.pieces[pieces[i]].pts, sc), c = _decouper(ring, piece);
      if (!c) continue;
      e.zonesDecoupees[z.type] = (e.zonesDecoupees[z.type] || 0) + 1;
      if (z.type === "eau") {
        nappes.forEach(function (r) {
          const n = _decouper(r, piece);
          if (n) _nappe(lots.eau, n, col);
        });
      } else if (z.type === "inaccessible") _dessus(lots.hachSol, c, 0.02, col);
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

  // ── Comblé et effondrement creusés le long des tracés ─────────────────────────────────────────────────────────
  // ⚠️ contrat (décision produit, révision du 14/11/2026) : le volume d'un Comblé (jusqu'au ciel) ou d'un effondrement
  // (60 %) s'arrête au COULOIR des tracés qui le traversent (pièces du modèle galerie du niveau, la même emprise que
  // KtaGalerie.dansCouloir, la règle du pas) : dessus = zone moins les pièces (soustraction de polygones convexes,
  // _moinsConvexe) ; faces = bords de la zone hors des pièces, et parois des pièces prises dans la zone, tournées vers
  // le couloir et décollées de COULOIR_FACE. `galerie` : seules les parois du couloir (le reste de la zone est dans la
  // roche). `tm` (m par motif, 🧱) : coordonnées de texture en mètres. Compte ses faces dans _e[compteur].
  // ⚠️ contrat (décision produit) : chaque face descend au sol le plus bas sous elle, fond d'une eau creusée ou sol
  // local d'un sol abaissé, rampes comprises (vue3dEau.js > _fondSous, par pas de FOND_PAS m) : le volume est planté
  // dans l'eau et dans le creux, jamais posé à la hauteur de l'ancien sol ; ailleurs (sol relevé compris : son pied
  // reste caché dans le relief), la face part du sol du niveau (rien sous le sol). Bassin, masse au sol et itinéraire
  // n'en savent rien ; le dessus ne bouge pas.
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
    const fond = _fondSous(x0, z0, x1, z1);
    // Face de a à b (m), du fond sous chaque point (0 hors de l'eau et du creux) au dessus du volume ; texture :
    // u = abscisse depuis a (origine tirée de a), v = hauteur.
    const face = function (a, b, n) {
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), s0 = (a[0] + a[1]) / (tm || 1);
      let k = 1, fonds = [0, 0];
      if (fond) {
        k = Math.max(1, Math.ceil(l / FOND_PAS));
        fonds = [];
        for (let j = 0; j <= k; j++) fonds.push(fond(a[0] + dx * j / k, a[1] + dz * j / k));
        if (fonds.every(function (f) { return f > -0.01; })) { k = 1; fonds = [0, 0]; }
      }
      for (let j = 0; j < k; j++) {
        const A = [a[0] + dx * j / k, a[1] + dz * j / k], B = [a[0] + dx * (j + 1) / k, a[1] + dz * (j + 1) / k];
        const fa = fonds[j], fb = fonds[j + 1], ua = s0 + l * j / k / (tm || 1), ub = s0 + l * (j + 1) / k / (tm || 1);
        lot.quad([A[0], fa, A[1]], [B[0], fb, B[1]], [B[0], hz, B[1]], [A[0], hz, A[1]], [n[0], 0, n[1]], col,
          tm ? [ua, fa / tm, ub, fb / tm, ub, hz / tm, ua, hz / tm] : undefined);
      }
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

  // ── POI : panneau (icône + nom) toujours face à la caméra, à hauteur de tête ─────────────────────────
  // ⚠️ contrat (décision produit) : un panneau n'est JAMAIS caché par la géométrie (depthTest coupé, dessiné après
  // tout) : un POI relevé dans un pilier ou derrière reste lisible. Borné à la distance de vue et à celle des points,
  // plus petit et plus pâle au loin (_majPanneaux). Un POI dans un volume fermé (pilier, mur, type perso) est collé contre la face de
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

  function _estSortie(p) {
    const S = window.SortieUrgence;
    return !!S && typeof S.estUneSortie === "function" && S.estUneSortie(p);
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
      danger: danger, sortie: !o.bord && _estSortie(p._v3dJonction || p), favori: favori, bord: bord, genre: o.genre || "poi", point: p._v3dJonction || p,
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
  // ⚠️ contrat (décision produit) : à hauteur d'yeux, un POI ordinaire n'est montré que jusqu'à la distance des points
  // (⚙️, _pointsEnVigueur), effacé en fondu avant elle. Danger et sortie (SortieUrgence.estUneSortie) : toute la
  // portée ; membres, repères, mesures et 🏁 aussi (seul le genre "poi" est borné). Urgence ou Secours en cours :
  // aucune borne (_urgenceEnCours).
  function _distancePoints() {
    const e = _e, t = performance.now();
    if (e.vue === "plongee") return Infinity;
    if (!(t - e.pointsLevesT < LOIN.ms)) { e.pointsLeves = !!_urgenceEnCours(); e.pointsLevesT = t; }
    return e.pointsLeves ? Infinity : _pointsEnVigueur();
  }

  function _majPanneaux() {
    const e = _e, cam = e.camera.position, c = _centreScene(), px = c.x, pz = c.z;
    const demiV = Math.tan(e.camera.fov * Math.PI / 360), demiChamp = demiV * (e.camera.aspect || 1);
    const hEcran = e.vue === "plongee" && e.cv ? e.cv.clientHeight : 0;
    const W = e.cv ? e.cv.clientWidth : 0, H = e.cv ? e.cv.clientHeight : 0;
    const v = e.v3 || (e.v3 = new THREE.Vector3());
    const R = PANNEAU_REDUIT, candidats = [], loin = _distancePoints();
    e.camera.updateMatrixWorld();
    e.panneaux.forEach(function (sp) {
      const u = sp.userData.poi;
      let x = u.x, z = u.z;
      if (u.anneau) { const b = _bordProche(u.anneau, cam.x, cam.z); x = b[0]; z = b[1]; }
      const d = Math.hypot(x - px, z - pz), k = d / _rayonScene();
      const net = u.genre !== "poi" || u.danger || u.sortie || loin === Infinity ? 1
        : Math.min(1, (loin - d) / (loin * LOIN.fondu));
      const dc = Math.hypot(x - cam.x, sp.position.y - cam.y, z - cam.z);
      const halo = sp.userData.halo;
      if (halo) { halo.visible = k <= 1; halo.position.x = x; halo.position.z = z; }
      const pr = u.jonction ? PRES_PASSAGE : PRES;
      const avant = u.masque;
      u.ecran = null;
      u.masque = false;
      sp.visible = k <= 1 && dc >= pr.min && net > 0;
      if (!sp.visible) return;
      sp.position.x = x; sp.position.z = z;
      // Profondeur devant la caméra (la largeur à l'écran en dépend) ; derrière elle, la distance suffit.
      v.copy(sp.position).applyMatrix4(e.camera.matrixWorldInverse);
      const prof = -v.z, vx = v.x, vy = v.y;
      const ratioNom = sp.userData.ratio || PANNEAU.h / PANNEAU.l;
      const f = sp.userData.part || 1;
      const pres = Math.min(1, (dc - pr.min) / (pr.net - pr.min)) * net;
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
    if (lot.piece) lot.piece();   // métal usé (vue3dOuvrages.js > _fer) : chaque pavé a sa matière
    _prisme(lot, ring, y0, y1, col, true, m, u0);
    lot.quad([ring[0][0], y0, ring[0][1]], [ring[1][0], y0, ring[1][1]], [ring[2][0], y0, ring[2][1]],
      [ring[3][0], y0, ring[3][1]], [0, -1, 0], col, m ? [ring[0][0] / m, ring[0][1] / m, ring[1][0] / m,
        ring[1][1] / m, ring[2][0] / m, ring[2][1] / m, ring[3][0] / m, ring[3][1] / m] : undefined);
  }

  // Paroi de y0 à y1 (m), matériau `paroi` (pierre de taille ou moellons, _paroiTexturee). ⚠️ contrat :
  // coordonnées de texture en MÈTRES, u le long de la paroi (projection sur sa direction : deux tronçons alignés se
  // suivent sans saut), v = hauteur depuis le sol (une assise part toujours de y = 0) ; la taille du motif est la
  // `repeat` de la texture, jamais la géométrie : aucun étirement quand la hauteur change, et la bascule 🧱 ne
  // refait rien ici. lot.macon : bâtie pierre par pierre (rendu enrichi, vue3dMacon.js > _feuilleMacon), tout
  // de suite ou, avec lot.finir, quelques images plus tard. `col` : paroi unie à cette couleur, sans coordonnées de
  // texture (matériau `paroiUnie`).
  function _paroiY(lot, p, q, y0, y1, col) {
    const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
    if (l < 1e-6 || y1 <= y0) return;
    if (lot.finir && !col) _aFinir(lot, function (b) { return _feuilleMacon(b, p, q, y0, y1); });
    else if (lot.macon && !col && _feuilleMacon(lot, p, q, y0, y1)) return;
    const u0 = (p[0] * dx + p[1] * dz) / l, u1 = u0 + l;
    if (lot.ombre && !col) {
      _faceOmbree(lot, p, q, y0, y1, [-dz / l, 0, dx / l], BLANC, u0, u1, 1);
      _bornerFinition(lot);
      return;
    }
    lot.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], [-dz / l, 0, dx / l],
      col || BLANC, col ? undefined : [u0, y0, u1, y0, u1, y1, u0, y1]);
    _bornerFinition(lot);
  }

  // Façon des parois de pierre du volume `v` (null : des tubes d'une tuile) → réglage de vue3dMacon.js > MACON, ou
  // null : droites (hors rendu enrichi, 🧱 coupé, niveau voisin).
  function _faconDe(v) {
    const e = _e;
    if (!_montre("macon") || e.textures !== true || e.volumeVoisin || e.niveau !== e.sceneNiveau) return null;
    return v && v.porte ? "mince" : "pierre";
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

  function _matCiel() {
    const e = _e;
    if (e.matCiel) return e.matCiel;
    e.texCiel = e.texCiel || _texCiel();
    const mat = e.matCiel = new THREE.MeshBasicMaterial({ map: e.texCiel, fog: false, depthWrite: false,
      toneMapped: false, transparent: true, side: THREE.DoubleSide, forceSinglePass: true });
    mat.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace("#include <project_vertex>",
        "#include <project_vertex>\n\tgl_Position.z = min( gl_Position.z, gl_Position.w * 0.999999 );");
    };
    return mat;
  }

  // Disque de ciel posé dans le groupe g : centre (x, z), diamètre d (m), sommet du conduit à `cime`.
  // ⚠️ contrat : maillage HORIZONTAL, non éclairé, hors brouillard, vu d'en bas comme d'en haut (vue d'édition), qui
  // tient entre les montants d'une échelle (JOUR.echelle). 🩸 Un sprite fait face à la caméra : regardé en biais, il
  // basculait dans le conduit et les montants de l'échelle, noirs à cette distance, le tranchaient d'un bord net.
  // 🩸 Profondeur plafonnée au plan lointain et maillage jamais écarté par le champ : camera.far suit la portée, un
  // conduit plus haut qu'elle perdrait son jour, et ce plan, oblique par rapport au disque, le couperait d'un trait.
  function _jour(g, x, z, d, cime) {
    const mat = _matCiel();
    const geo = new THREE.PlaneGeometry(d, d);
    geo.rotateX(Math.PI / 2);
    const me = new THREE.Mesh(geo, mat);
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
    lots.parois.macon = _faconDe(v);
    _ouvrager(v, lots);
    v.margelleRel = null;
    v.yCage = null;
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
    if (!vv) {
      _maillesTrous(lots.trous, function (geo, mat, ordre) {
        const me = new THREE.Mesh(geo, mat);
        me.renderOrder = ordre;
        me.matrixAutoUpdate = false;
        me.userData.famille = "trou";
        g.add(me);
      });
    }
    if (lots.parois.p.length || lots.paroisPente.p.length) _paroiTexturee();
    ajouter(lots.parois, e.mats.paroi, 0, "paroiPassage");
    ajouter(lots.paroisPente, e.mats.paroi, 0, "paroiPente");
    ajouter(lots.opaque, e.mats.opaque, 0, "passage");
    _ajouterOuvrages(lots, ajouter);
    ajouter(lots.lumineux, e.mats.lumineux, 1, "cadre");
    // Niveau noyé au pied ou au bas du passage : la surface de son eau dans le puits (vue3dEau.js > _eauNoyeePassage).
    if (v.genre !== "pente" && !v.acces) _eauNoyeePassage(v, ajouter);
    if (v.acces) _ajouterAcces(lots, ajouter);
    let y0 = Infinity, y1 = -Infinity, yo = -Infinity;
    const pleins = lots.metal ? [lots.opaque, lots.metal, lots.planches] : [lots.opaque];
    [lots.parois, lots.paroisPente].concat(pleins).forEach(function (l) {
      for (let i = 1; i < l.p.length; i += 3) { y0 = Math.min(y0, l.p[i]); y1 = Math.max(y1, l.p[i]); }
    });
    pleins.forEach(function (l) { for (let i = 1; i < l.p.length; i += 3) yo = Math.max(yo, l.p[i]); });
    const n = function (l) { return l.p.length / 9; };
    v.stats = { triangles: pleins.concat(lots.parois, lots.paroisPente, lots.lumineux).reduce(function (t, l) {
      return t + n(l);
    }, 0),
      paroisPassage: n(lots.parois), bouchesSol: n(lots.sol),
      bouchesPlafond: n(lots.plafond) + n(lots.plafondConduit), conduit: v.conduit || null,
      cadre: n(lots.lumineux) > 0, yMin: Number.isFinite(y0) ? +y0.toFixed(2) : null,
      yMax: Number.isFinite(y1) ? +y1.toFixed(2) : null, yMaxOpaque: Number.isFinite(yo) ? +yo.toFixed(3) : null,
      cielVu: g.children.some(function (o) { return o.userData.famille === "ciel"; }),
      marches: v.relMarches || null, margelle: v.margelleRel || null, yMaxCage: v.yCage,
      cage: v.forme === "escalier" ? { rond: true, rayon: v.a, cotes: window.KtaGalerie.CAGE_COTES } : null };
    if (v.acces) Object.assign(v.stats, _statsAcces(v, lots, g));
    // Masse au sol : un volume sans bouche ni trémie (formes des POI : plaque, ossuaire, outil, fontis, véhicule,
    // porte…) est posé sur le sol local à son centre ; un passage troué (puits, galerie inclinée) reste au sol du
    // niveau (ses bouches marquent le gabarit à y = 0), l'escalier à ciel ouvert aussi (sans bouche, dans le trou d'un
    // débouché : posé au fond, il descendait de toute la profondeur). La chatière suit le sol point par point
    // (_coupesChatiere).
    if (!vv && v.genre !== "pente" && !v.chatiere && !v.aCiel && !n(lots.sol) && !n(lots.plafond) &&
        !n(lots.plafondConduit) && !Object.keys(lots.trous).length && Number.isFinite(v.cx) && Number.isFinite(v.cz)) {
      g.position.y = _solMasse(v.cx, v.cz);
      v.stats.solLocal = +g.position.y.toFixed(3);
    }
    e.scene.add(g);
    v.obj = g;
    e.sale = true;
  }

  function _puits(v, lots, g) {
    const e = _e, h = e.hauteur, L = VOLUME.long, Q = _repere(v), a = v.a, b = v.b, X = v.ext || {};
    // Escalier : cage ronde (_contourCage) ; puits et aération : bouche carrée.
    const ring = _contour(v);
    // Haut des parois posées (relevé du checkup : v.stats.yMaxCage ; rien au-dessus du sol du niveau d'arrivée).
    let yCage = -Infinity;
    const murs = function (y0, y1) {
      for (let k = 0; k < ring.length; k++) _paroiY(lots.parois, ring[k], ring[(k + 1) % ring.length], y0, y1);
      yCage = Math.max(yCage, y1);
    };
    // Parois de notre sol au plafond du niveau lié dessous ; vers le haut, jusqu'au sommet du conduit (_sommetPlafond).
    // Puits ouvert d'un niveau du dessous (_puitsTraversants) : de son plafond (v.fond), sans marches.
    const trav = Number.isInteger(v.traverse);
    const fond = trav ? v.fond : Number.isFinite(X.basParoi) ? Math.min(X.basParoi, 0) : -L;
    const S = v.plafond ? _sommetPlafond(v, ring) : { cime: h, roche: false }, cime = S.cime;
    // Escalier à ciel ouvert dans un sol abaissé qui débouche (galerieEmprise.js > _placeCielOuvert : `aCiel` =
    // « zone » au niveau du trou, « fond » au niveau du dessous) : du côté du trou, ni parois, ni bouche, ni dalle
    // percée — le trou du débouché les remplace (sinon une cheminée et sa bouche restaient en l'air dans le vide).
    const solOuvert = v.aCiel === "zone", plafondOuvert = v.aCiel === "fond";
    if (v.sol && !solOuvert) {
      // Dalle sous notre sol (contrat de la dalle : percement) : les parois descendent au moins jusqu'à sa face du
      // dessous. 🩸 Niveau lié du dessous entremêlé : son plafond est au-dessus de notre sol et `fond` vaut 0 ; sans
      // ce minimum, la tranche serait ouverte autour de la bouche vue du dessus (fermée vue du dessous seulement).
      const ep = !trav && !e.bitsPlans && !e.volumeVoisin && e.dalleActif > 0 ? e.dalleActif : 0;
      murs(ep ? Math.min(fond, -ep) : fond, 0);
      _plat(lots.sol, ring, 0);
      if (!e.bitsPlans && (ep > 0 || fond < -e.dalleActif)) _capDalle(lots.trous, GABARIT.sol, ring, 0, e.dalleActif);
      if (v.margelle && !trav) _margellePuits(v, lots, Q);
    }
    if (v.plafond && !S.sous && !plafondOuvert) {
      murs(h, cime);
      _plat(S.roche ? lots.plafondConduit : lots.plafond, ring, h);
    }
    // Dalle d'un voisin du dessus entremêlé traversée par le puits qui monte (contrat de la dalle : percement) : son
    // sol et sa face du dessous troués, chacun à sa hauteur, et la tranche fermée par les parois du puits.
    if (v.plafond && !e.bitsPlans && !plafondOuvert) {
      (e.entre || []).forEach(function (o) {
        if (!(o.ep > 0) || !o.bits || o.bits.sol !== GABARIT.vSolHaut || !(o.d > ENTRE.eps && o.d < h)) return;
        _plat(lots.trous[GABARIT.vSolHaut] || (lots.trous[GABARIT.vSolHaut] = new Lot()), ring, o.d);
        _capDalle(lots.trous, GABARIT.vSolHaut, ring, o.d, o.ep);
        murs(o.d - o.ep, o.d);
      });
    }
    if (trav) {
      _paroisDansRoche(lots.parois, ring, 0, h);
      (v.solsEntre || []).forEach(function (y) {
        _plat(lots.trous[GABARIT.vSolBas] || (lots.trous[GABARIT.vSolBas] = new Lot()), ring, y);
      });
    } else if (v.forme === "escalier") _colimacon(v, lots, Q, _couleurFixe(COULEUR_CALCAIRE));
    if (v.echelons && trav) {
      // Dans les parois seulement : rien ne pend dans notre galerie.
      _echellePuits(v, lots, Q, _couleurFixe(COULEUR_FER), [v.pied, 0]);
      _echellePuits(v, lots, Q, _couleurFixe(COULEUR_FER), [h, cime]);
    } else if (v.echelons) _echellePuits(v, lots, Q, _couleurFixe(COULEUR_FER));
    if (v.grille) {
      // Grille au-dessus du plafond : barreaux croisés tous les 15 cm.
      const fer = _couleurFixe(COULEUR_FER), y = h + 0.25, lot = _fer(lots, "grille", { pied: null });
      for (let k = -2; k <= 2; k++) {
        const c = k * 0.15;
        _pave(lot, Q, -a, a, c - 0.015, c + 0.015, y, y + 0.03, fer);
        _pave(lot, Q, c - 0.015, c + 0.015, -b, b, y + 0.03, y + 0.06, fer);
      }
    }
    if (v.ciel) {
      const c = Q(0, 0), cote = Math.min(a, b);
      _jour(g, c[0], c[1], 2 * (v.echelons ? cote - JOUR.echelle : cote * JOUR.plein), cime);
    }
    v.yCage = Number.isFinite(yCage) ? +yCage.toFixed(3) : null;
    // Pied dans l'eau (vue3dNiveaux.js > _etenduePassage) : le cadre est posé au fond, autour du pied.
    const p0 = !v.sol && Number.isFinite(X.pied) ? Math.min(X.pied, 0) : 0;
    if (v.passage && !v.aCiel && v.forme === "escalier") _cadreRond(v, lots, trav, p0);
    else if (v.passage && !v.aCiel && v.margelle && v.margelle.ferme && v.sol && !trav) _cadreFerme(v, lots, Q);
    else if (v.passage && !v.aCiel) {
      // Cadre doré au sol autour de la bouche (accent sombre, non éclairé : lisible hors du faisceau).
      const or = _couleurFixe(_jetonsSombres().accent), y = 0.025 + p0;
      const a1 = a + VOLUME.marge, b1 = b + VOLUME.marge, a2 = a1 + VOLUME.cadre, b2 = b1 + VOLUME.cadre;
      // Sur une margelle (_margellePuits) : posé sur sa pierre, au sol du côté de l'échelle et hors de la pierre.
      const P = v.sol && !trav && v.margelle ? v.margelle.cotes : null, haut = DIM_ACCES.margelleH + 0.005;
      const sur = function (j) { return !!P && P[j].pierre; };
      const s0 = sur(3) ? -a2 : -a, s1 = sur(1) ? a2 : a;
      const bandes = [[-a2, a2, -b2, -b1, y]];
      [[3, -a2, -a1], [1, a1, a2]].forEach(function (c) {
        if (!sur(c[0])) { bandes.push([c[1], c[2], -b1, b1, y]); return; }
        bandes.push([c[1], c[2], -b, sur(2) ? b1 : b, haut], [c[1], c[2], -b1, -b, y]);
        if (!sur(2)) bandes.push([c[1], c[2], b, b1, y]);
      });
      if (sur(2)) {
        bandes.push([s0, s1, b1, b2, haut]);
        if (s0 > -a2) bandes.push([-a2, s0, b1, b2, y]);
        if (s1 < a2) bandes.push([s1, a2, b1, b2, y]);
      } else bandes.push([-a2, a2, b1, b2, y]);
      bandes.forEach(function (r) {
        _quadPlat(lots.lumineux, _sensPositif([Q(r[0], r[2]), Q(r[1], r[2]), Q(r[1], r[3]), Q(r[0], r[3])]), r[4], or);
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
  // Mixte et structures, niveau du dessus sans aucun tracé (relevé en structures seules) : vide partout, il débouche
  // (même règle que le sol abaissé qui débouche).
  // 🩸 Débouché dans un niveau lié du dessus entremêlé (son sol sous notre plafond) : le passage arrive à ce sol, dans
  // notre hauteur → { cime: h, sous: true } : pas de bouche dans notre plafond. Elle perçait le plafond qui ferme le
  // dessus quand le niveau du dessus tient dans notre hauteur (le sien n'est pas dessiné : union des vides).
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
      // niveau du dessus ; ailleurs, c'est sa roche. Sans aucun tracé (mixte, structures) : vide partout.
      const G = window.KtaGalerie, mx = e.rendu !== "galerie" && G ? G.modele(n, true) : null;
      const V = e.rendu !== "galerie" && G && (!mx || !mx.pieces.length) ? { partout: true }
        : e.rendu === "structures" && G ? {
          partout: false, vide: function (x, y) { return mx.dedans(x, y) || mx.enChambre(x, y); } }
          : _videDe(n), sc = e.sc;
      let cx = 0, cz = 0;
      ring.forEach(function (q) { cx += q[0] / ring.length; cz += q[1] / ring.length; });
      const pts = [[cx, cz]].concat(ring.map(function (q) {
        return [cx + (q[0] - cx) * 0.95, cz + (q[1] - cz) * 0.95];
      }));
      // ⚠️ contrat (décision produit) : un escalier relié au-dessus débouche toujours au sol de son niveau d'arrivée —
      // il y arrive sur le sol ou dans une niche creusée (galerieEmprise.js > _nicheRoche) ; rien de sa cage ne monte
      // au-delà (en structures, une arrivée hors des galeries du modèle mixte dressait 6 m de parois).
      const escalier = v.forme === "escalier" && Number.isInteger(X.niveauHaut);
      const debouche = escalier || V.partout || pts.every(function (q) { return V.vide(q[0] * sc, q[1] * sc); });
      r = debouche ? { cime: Math.max(dy, h), roche: false, sous: dy < h - ENTRE.eps }
        : { cime: base + L, roche: true };
    }
    v.conduit = { cime: +r.cime.toFixed(3), roche: r.roche, niveau: n };
    if (r.sous) v.conduit.sous = true;
    return r;
  }

  // Contour de la bouche d'un volume (m, sens positif) : la cage ronde d'un escalier (_contourCage), le carré des
  // autres.
  function _contour(v) { return v.forme === "escalier" ? _contourCage(v) : _carre(v); }

  // Cage ronde d'un escalier (contrat : galerieEmprise.js > contourCage, la même que son emprise) → contour (m, sens
  // positif) de rayon v.a autour du centre, dans le repère du volume.
  function _contourCage(v) {
    const Q = _repere(v);
    return _sensPositif(window.KtaGalerie.contourCage(v.a).map(function (q) { return Q(q[0], q[1]); }));
  }

  // Plat horizontal sur un contour convexe (bouche, trou du gabarit) : un quadrilatère, ou un disque.
  function _plat(lot, ring, y) {
    if (ring.length === 4) _quadPlat(lot, ring, y);
    else _disque(lot, ring, y, 1, BLANC);
  }

  // Secteur de la cage de v entre les angles a0 < a1 (rad, 0 = le côté d'entrée ; moins d'un demi-tour) : du noyau
  // aux parois de la cage ronde (contour de CAGE_COTES côtés : sommets compris) → contour (m, sens positif).
  function _secteurCage(v, Q, a0, a1) {
    const r0 = COLIMACON.noyau * 0.9, T = 2 * Math.PI, N = window.KtaGalerie.CAGE_COTES, pas = T / N;
    const dir = function (a) { return [Math.cos(a + Math.PI), Math.sin(a + Math.PI)]; };
    // Bord du polygone (sommets en φ = k · pas, φ = a + π) dans la direction a.
    const bord = function (a) {
      const u = dir(a), phi = ((a + Math.PI) % T + T) % T, mi = (Math.floor(phi / pas) + 0.5) * pas;
      const k = v.a * Math.cos(pas / 2) / Math.cos(phi - mi);
      return [u[0] * k, u[1] * k];
    };
    const coins = [];
    for (let i = 0; i < N; i++) {
      let ac = i * pas - Math.PI;
      while (ac < a0) ac += T;
      while (ac >= a0 + T) ac -= T;
      if (ac > a0 + 1e-6 && ac < a1 - 1e-6) coins.push([ac, [v.a * Math.cos(i * pas), v.a * Math.sin(i * pas)]]);
    }
    coins.sort(function (p, q) { return p[0] - q[0]; });
    const u0 = dir(a0), u1 = dir(a1);
    const pts = [bord(a0)].concat(coins.map(function (c) { return c[1]; }),
      [bord(a1), [u1[0] * r0, u1[1] * r0], [u0[0] * r0, u0[1] * r0]]);
    return _sensPositif(pts.map(function (p) { return Q(p[0], p[1]); }));
  }

  // Colimaçon d'une cage d'escalier (contrat : vue3d.js > COLIMACON, _heliceDe) : noyau plein, une dalle par marche
  // (du noyau aux parois, épaisse d'une hauteur de marche), palier du niveau au-dessus de la bouche quand une volée
  // descend, palier d'arrivée de la volée qui monte. Un seul lot : un maillage par escalier. ⚠️ contrat : le noyau
  // s'arrête au dessus du palier le plus haut (vu du niveau d'arrivée, rien ne dépasse de son sol). Escalier à ciel
  // ouvert du côté du sol (v.aCiel « zone », _puits) : le palier du niveau 2 mm sous son sol, comme celui d'arrivée
  // (aucune bouche ne retire le sol autour de lui hors du trou).
  // Relevé (etat().volumes > marches) : { haut, bas : { n, marche, dernier, H (m), delta (°), quarts } | null,
  // palier : centre [x, z] du palier du niveau, sommet : celui du palier d'arrivée de la volée qui monte, entreeBas :
  // celui de la première marche de la volée qui descend, noyau : rayon (m), noyauHaut : dessus du noyau (m),
  // dalles : nombre de dalles posées, rampe : { barreaux, haut (m : dessus de la main courante la plus haute) },
  // pied : palier du niveau (m, ≤ 0 : le fond de l'eau sous l'escalier, vue3d.js > _heliceDe) }.
  // Rampe (décision produit) : métal, au bord extérieur des marches de chaque volée (à RAMPE.retrait de la paroi de la
  // cage, même contre elle), un barreau par marche et une main courante à GARDE_CORPS.haut au-dessus de chaque marche,
  // de la première à la dernière avant le palier d'arrivée : ouverte en bas et en haut. Dessin seul (le pas ne la lit
  // pas : sur la vis, le corps reste déjà à COLIMACON.paroi de la paroi). Près du niveau d'arrivée, elle dépasse
  // de son sol au bord de la bouche, comme toute rampe qui mène à une sortie.
  function _colimacon(v, lots, Q, col) {
    const lot = lots.opaque, C = COLIMACON, H = _heliceDe(v), hm = C.marche, d = C.palier / 2;
    let dalles = 0;
    const dalle = function (a0, a1, y) {
      const ring = _secteurCage(v, Q, a0, a1);
      _prisme(lot, ring, y - hm, y, col, true);
      _disque(lot, ring, y - hm, -1, col);
      dalles++;
    };
    const milieu = function (a) {
      const q = Q(0.6 * Math.cos(a + Math.PI), 0.6 * Math.sin(a + Math.PI));
      return [+q[0].toFixed(3), +q[1].toFixed(3)];
    };
    const rel = function (f) {
      return { n: f.n, marche: hm, dernier: f.dernier, H: +f.H.toFixed(3), delta: +(f.delta * 180 / Math.PI).toFixed(3),
        quarts: f.quarts };
    };
    const R = { haut: null, bas: null, palier: milieu(0), sommet: null, entreeBas: null, noyau: C.noyau, dalles: 0,
      pied: H.pied };
    // Pied dans l'eau (vue3d.js > _heliceDe) : la volée qui monte part de p0, le fond de l'eau sous l'escalier.
    const p0 = H.pied;
    let y0 = p0, y1 = v.aCiel === "zone" ? -0.002 : p0;
    if (H.haut) {
      const f = H.haut, fin = d + (f.n - 1) * f.delta;
      // Palier du niveau au fond de l'eau : une dalle sous les pieds, là où le fond descend encore autour de lui.
      if (p0 < 0) dalle(-d, d, p0);
      for (let k = 1; k < f.n; k++) dalle(d + (k - 1) * f.delta, d + k * f.delta, p0 + k * hm);
      // Palier d'arrivée, 2 mm sous le sol du niveau du dessus (pas de scintillement avec lui quand il est montré).
      dalle(fin, fin + C.palier, p0 + f.H - 0.002);
      y1 = p0 + f.H - 0.002;
      R.haut = rel(f);
      R.sommet = milieu(fin + d);
    }
    if (H.bas) {
      const f = H.bas;
      dalle(-d, d, H.haut ? 0 : y1);
      for (let j = 1; j < f.n; j++) dalle(-d - j * f.delta, -d - (j - 1) * f.delta, -f.H + (f.n - j) * hm);
      y0 = -f.H;
      R.bas = rel(f);
      R.entreeBas = milieu(-d - f.delta / 2);
    }
    if (!H.haut && !H.bas) { v.relMarches = R; return; }
    R.rampe = _rampeColimacon(v, lots, Q, H, p0);
    const noyau = [];
    for (let k = 0; k < C.cotesNoyau; k++) {
      const a = 2 * Math.PI * k / C.cotesNoyau;
      noyau.push(Q(C.noyau * Math.cos(a), C.noyau * Math.sin(a)));
    }
    _prisme(lot, _sensPositif(noyau), y0, y1, col, true);
    R.noyauHaut = +y1.toFixed(3);
    R.dalles = dalles;
    v.relMarches = R;
  }

  // Rampe des volées du colimaçon de v (contrat : _colimacon) → relevé { barreaux, haut }.
  const RAMPE = { retrait: 0.06, barreau: 0.012, main: 0.022 };
  function _rampeColimacon(v, lots, Q, H, p0) {
    const C = COLIMACON, hm = C.marche, d = C.palier / 2, r = v.a - RAMPE.retrait, haut = GARDE_CORPS.haut;
    const metal = _couleurFixe(COULEUR_METAL), out = { barreaux: 0, haut: null };
    const lot = _fer(lots, "barreaux", { pied: null, fond: 0.34, clair: 0.6 });
    const main = _fer(lots, "main", { pied: null, fond: 0.2, clair: 0.8 });
    const pt = function (a, y) {
      const q = Q(r * Math.cos(a + Math.PI), r * Math.sin(a + Math.PI));
      return [q[0], y, q[1]];
    };
    // Marches [angle du milieu, dessus] d'une volée → barreaux et main courante.
    const poser = function (marches) {
      let avant = null;
      marches.forEach(function (m) {
        const tete = m[1] + haut, ici = pt(m[0], tete - RAMPE.main / 2);
        _barre(lot, pt(m[0], m[1]), pt(m[0], tete - RAMPE.main), RAMPE.barreau, metal);
        if (avant) _barre(main, avant, ici, RAMPE.main, metal, true);
        avant = ici;
        out.barreaux++;
        out.haut = out.haut === null ? tete : Math.max(out.haut, tete);
      });
    };
    const monte = [], descend = [];
    if (H.haut) for (let k = 1; k < H.haut.n; k++) monte.push([d + (k - 0.5) * H.haut.delta, (p0 || 0) + k * hm]);
    if (H.bas) {
      for (let j = 1; j < H.bas.n; j++) descend.push([-d - (j - 0.5) * H.bas.delta, -H.bas.H + (H.bas.n - j) * hm]);
    }
    poser(monte);
    poser(descend);
    if (out.haut !== null) out.haut = +out.haut.toFixed(3);
    return out;
  }

  // Barre de section carrée (demi-côté w, m) de p à q ([x, y, z] m), quatre faces vers l'extérieur, sans bouts.
  // `suite` : prolonge la précédente de son lot (main courante) ; ne sert qu'au métal usé (vue3dOuvrages.js > _fer).
  function _barre(lot, p, q, w, col, suite) {
    if (lot.barre) { lot.barre(p, q, w, 4, suite ? null : [1, 1], suite); return; }
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(d[0], d[1], d[2]);
    if (l < 1e-6) return;
    const u = [d[0] / l, d[1] / l, d[2] / l];
    let e1 = [-u[2], 0, u[0]], n1 = Math.hypot(e1[0], e1[2]);
    if (n1 < 1e-6) { e1 = [1, 0, 0]; n1 = 1; }
    e1 = [e1[0] / n1, 0, e1[2] / n1];
    const e2 = [u[1] * e1[2] - u[2] * e1[1], u[2] * e1[0] - u[0] * e1[2], u[0] * e1[1] - u[1] * e1[0]];
    const coin = function (P, a, c) {
      return [P[0] + (e1[0] * a + e2[0] * c) * w, P[1] + (e1[1] * a + e2[1] * c) * w,
        P[2] + (e1[2] * a + e2[2] * c) * w];
    };
    const K = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    for (let k = 0; k < 4; k++) {
      const A = K[k], B = K[(k + 1) % 4], na = A[0] + B[0], nc = A[1] + B[1], nl = Math.hypot(na, nc) || 1;
      const n = [(e1[0] * na + e2[0] * nc) / nl, (e1[1] * na + e2[1] * nc) / nl, (e1[2] * na + e2[2] * nc) / nl];
      lot.quad(coin(p, A[0], A[1]), coin(p, B[0], B[1]), coin(q, B[0], B[1]), coin(q, A[0], A[1]), n, col);
    }
  }

  // Échelle scellée contre une paroi : échelons tous les VOLUME.echelon m et deux montants, qui dépassent de
  // VOLUME.sortie le sol où l'on sort, vu du haut comme du bas. ⚠️ contrat (décision produit) : la même forme à tous
  // les crans ; en Élevé, elle prend seulement la matière du fer rouillé (vue3dOuvrages.js > _fer).
  // `bornes` [bas, haut] (m, facultatif) : échelons et montants entre les deux, sans sortie.
  function _echellePuits(v, lots, Q, col, bornes) {
    const h = _e.hauteur, L = VOLUME.long, tw = -v.b + 0.12, X = v.ext || {};
    // Du sol du niveau lié dessous au sol du niveau lié dessus (montants au-delà : la sortie), même sous
    // notre plafond (niveau du dessus entremêlé) ; sans niveau de ce côté, VOLUME.long.
    const cime = Number.isFinite(X.haut) ? Math.max(X.haut, 0) : h + L;
    // Pied dans l'eau (vue3dNiveaux.js > _etenduePassage) : X.bas et X.pied sont au fond de l'eau.
    const yA = bornes ? bornes[0] : v.sol ? (Number.isFinite(X.bas) ? Math.min(X.bas, 0) : -L)
      : Number.isFinite(X.pied) ? Math.min(X.pied, 0) : 0;
    const yB = bornes ? bornes[1] : v.plafond ? cime + (Number.isFinite(X.haut) ? VOLUME.sortie : 0) : VOLUME.sortie;
    const yR = bornes ? bornes[1] : v.plafond ? cime : 0;
    const lot = _fer(lots, "echelle" + yA.toFixed(2), { pied: yA });
    for (let y = yA + VOLUME.echelon / 2; y <= yR; y += VOLUME.echelon) {
      _pave(lot, Q, -0.2, 0.2, tw - 0.02, tw + 0.02, y - 0.02, y + 0.02, col);
    }
    _pave(lot, Q, -0.25, -0.2, tw - 0.03, tw + 0.03, yA, yB, col);
    _pave(lot, Q, 0.2, 0.25, tw - 0.03, tw + 0.03, yA, yB, col);
  }

  // Margelle d'un puits à échelons autour de sa bouche du sol (côtés, pavés de pierre et règle de l'obstacle :
  // KtaGalerie.margellePuits, v.margelle ; repère déjà tourné, l'échelle au côté −t, ouverture de ce côté) : pierre des
  // parois (lot `parois` : 🧱 comme la margelle du bassin, unie sinon) de DIM_ACCES.margelleH. Garde-corps de métal
  // sur l'axe de la pierre des côtés sur du vide : main courante à GARDE_CORPS.haut, barreaux tous les GARDE_CORPS.pas
  // au plus ; il s'arrête au bout de la pierre côté échelle (les deux ouvertures sont alignées, de la largeur de la
  // bouche). Même règle et même dessin pour la margelle FERMÉE d'un puits à corde (quatre côtés, repère de la place)
  // et la margelle RONDE d'un escalier (arcs de pierre, garde-corps le long de l'arc des quarts sur du vide ; repère
  // du volume, sortie côté −s). Relevé : v.margelleRel (checkup : etat().volumes[].margelle).
  const GARDE_CORPS = { haut: 1, pas: 0.12, barreau: 0.02, main: 0.04, bout: 0.03 };
  const COULEUR_METAL = "#8a8e93";   // garde-corps, rampe : couleur de la scène, pas de la charte de l'UI
  function _margellePuits(v, lots, Q) {
    const D = DIM_ACCES, mh = D.margelleH, a = v.a, M = v.margelle, G = GARDE_CORPS, ep = M.ep || D.margelle;
    const c = a + ep / 2, rond = M.forme === "rond";
    const ouv = rond ? [Q(a * Math.cos(Math.PI + M.ouverture), a * Math.sin(Math.PI + M.ouverture)),
      Q(a * Math.cos(Math.PI - M.ouverture), a * Math.sin(Math.PI - M.ouverture))] : [Q(-a, -a), Q(a, -a)];
    const rel = { h: mh, ep: ep, forme: rond ? "rond" : "carre", ferme: !!M.ferme,
      cotes: (M.ferme ? M.cotes : M.cotes.slice(1)).map(function (o) { return Object.assign({}, o); }),
      pierres: [], barreaux: 0, ouverture: M.ferme ? null : ouv };
    M.polys.forEach(function (pp) {
      const ring = _sensPositif(pp.map(function (z) { return Q(z[0], z[1]); }));
      if (lots.parois.macon) _pierreMargelle(lots.parois, ring, 0, mh, 1);
      else {
        for (let k = 0; k < ring.length; k++) _paroiY(lots.parois, ring[(k + 1) % ring.length], ring[k], 0, mh);
        _dessus(lots.parois, ring, mh, BLANC, 1);
      }
      rel.pierres.push(ring);
    });
    const metal = _couleurFixe(COULEUR_METAL), w = G.barreau / 2, m = G.main / 2, pierre = function (j) {
      return M.cotes[j].pierre;
    };
    const lot = _fer(lots, "garde-corps", { pied: mh, fond: 0.34, clair: 0.6 });
    const main = _fer(lots, "main", { pied: null, fond: 0.2, clair: 0.8 });
    const barreau = function (s, t) {
      const p = Q(s, t), y1 = G.haut - G.main;
      if (lot.barre) lot.barre([p[0], mh, p[1]], [p[0], y1, p[1]], w, 4, [1, 1]);
      else _pave(lot, Q, s - w, s + w, t - w, t + w, mh, y1, metal);
    };
    if (rond) {
      // Le long de l'arc (rayon c) des quarts sur du vide, arrêté à G.bout du bord de l'ouverture.
      const bout = G.bout / c, debut = Math.PI + M.ouverture, fin = 3 * Math.PI - M.ouverture;
      (M.arcs || []).forEach(function (q) {
        if (!M.cotes[q.cote].barreaux) return;
        const a0 = q.a0 <= debut + 1e-9 ? q.a0 + bout : q.a0, a1 = q.a1 >= fin - 1e-9 ? q.a1 - bout : q.a1;
        const n = Math.max(1, Math.ceil(c * (a1 - a0) / G.pas));
        let avant = null;
        for (let i = 0; i <= n; i++) {
          const u = a0 + (a1 - a0) * i / n, s = c * Math.cos(u), t = c * Math.sin(u), p = Q(s, t);
          barreau(s, t);
          const ici = [p[0], G.haut - m, p[1]];
          if (avant) _barre(main, avant, ici, m, metal, true);
          avant = ici;
        }
        rel.barreaux += n + 1;
      });
      v.margelleRel = rel;
      return;
    }
    // Garde-corps de (s0, t0) à (s1, t1) (m, le long de s ou de t).
    const rampe = function (s0, t0, s1, t1) {
      const l = Math.hypot(s1 - s0, t1 - t0), n = Math.max(1, Math.ceil(l / G.pas));
      for (let i = 0; i <= n; i++) {
        const s = s0 + (s1 - s0) * i / n, t = t0 + (t1 - t0) * i / n;
        barreau(s, t);
      }
      rel.barreaux += n + 1;
      _pave(main, Q, Math.min(s0, s1) - m, Math.max(s0, s1) + m, Math.min(t0, t1) - m, Math.max(t0, t1) + m,
        G.haut - G.main, G.haut, metal);
    };
    if (M.ferme) {
      // Quatre côtés : chacun d'un bout à l'autre de sa pierre (coins compris quand le voisin en a).
      const lo = function (j) { return pierre(j) ? -c : -a + G.bout; }, hi = function (j) {
        return pierre(j) ? c : a - G.bout;
      };
      if (M.cotes[0].barreaux) rampe(lo(3), -c, hi(1), -c);
      if (M.cotes[2].barreaux) rampe(lo(3), c, hi(1), c);
      if (M.cotes[1].barreaux) rampe(c, lo(0), c, hi(2));
      if (M.cotes[3].barreaux) rampe(-c, lo(0), -c, hi(2));
      v.margelleRel = rel;
      return;
    }
    const fin = pierre(2) ? c : a - G.bout;
    if (M.cotes[1].barreaux) rampe(c, -a + G.bout, c, fin);
    if (M.cotes[3].barreaux) rampe(-c, -a + G.bout, -c, fin);
    if (M.cotes[2].barreaux) rampe(pierre(3) ? -c : -a + G.bout, c, pierre(1) ? c : a - G.bout, c);
    v.margelleRel = rel;
  }

  // Cadre doré rond autour de la bouche d'un escalier (cage ronde : _contourCage), de VOLUME.marge à VOLUME.marge +
  // VOLUME.cadre de son bord, un morceau par pas de l'arc de la margelle (MARGELLE.arc) : posé sur la pierre d'une
  // margelle ronde (_margellePuits), au sol ailleurs (ouverture, sans margelle).
  function _cadreRond(v, lots, trav, p0) {
    const Q = _repere(v), or = _couleurFixe(_jetonsSombres().accent), T = 2 * Math.PI;
    const r1 = v.a + VOLUME.marge, r2 = r1 + VOLUME.cadre, haut = DIM_ACCES.margelleH + 0.005;
    const M = v.sol && !trav && v.margelle && v.margelle.forme === "rond" ? v.margelle : null;
    const n = Math.round(T / window.KtaGalerie.MARGELLE.arc) * 2;
    const surPierre = function (u) {
      if (!M) return false;
      const w = ((u - Math.PI) % T + T) % T + Math.PI;
      return M.arcs.some(function (q) { return w >= q.a0 - 1e-9 && w <= q.a1 + 1e-9; });
    };
    for (let i = 0; i < n; i++) {
      const u = T * i / n, w = T * (i + 1) / n, y = surPierre((u + w) / 2) ? haut : 0.025 + (p0 || 0);
      const P = function (r, z) { return Q(r * Math.cos(z), r * Math.sin(z)); };
      _quadPlat(lots.lumineux, _sensPositif([P(r1, u), P(r2, u), P(r2, w), P(r1, w)]), y, or);
    }
  }

  // Cadre doré autour de la bouche d'un puits à margelle fermée (_margelleFermee) : quatre bandes, sur la pierre de
  // leur côté (au sol là où la règle commune l'a retirée) ; les bandes ±t gardent les coins.
  function _cadreFerme(v, lots, Q) {
    const or = _couleurFixe(_jetonsSombres().accent), a = v.a, b = v.b, P = v.margelle.cotes;
    const a1 = a + VOLUME.marge, b1 = b + VOLUME.marge, a2 = a1 + VOLUME.cadre, b2 = b1 + VOLUME.cadre;
    const y = function (j) { return P[j].pierre ? DIM_ACCES.margelleH + 0.005 : 0.025; };
    [[-a2, a2, -b2, -b1, y(0)], [-a2, a2, b1, b2, y(2)], [a1, a2, -b1, b1, y(1)], [-a2, -a1, -b1, b1, y(3)]]
      .forEach(function (r) {
        _quadPlat(lots.lumineux, _sensPositif([Q(r[0], r[2]), Q(r[1], r[2]), Q(r[1], r[3]), Q(r[0], r[3])]), r[4],
          or);
      });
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
  // Face du dessous d'une dalle traversée (contrat de la dalle : percement) : la sienne, à sa hauteur ("d<bit>") —
  // celle du voisin du dessus, et celle du niveau actif quand la galerie descend.
  // → [{ bit, y }] (m, repère du niveau de la scène) des plans qui recoupent la hauteur de la galerie p.
  function _plansTremie(p) {
    const e = _e, out = [], bas = Math.min(0, p.dY), haut = Math.max(p.hA, p.dY + p.hB);
    const garder = function (bit, y) {
      if (y > bas + ENTRE.eps && y < haut - ENTRE.eps) out.push({ bit: bit, y: y });
    };
    _montresAlt().forEach(function (v) {
      if (v.actif) return;
      const b = _bitsVoisin(v.dessus);
      garder(b.sol, v.dy);
      garder(b.plafond, v.dy + v.h);
      const ep = v.dessus ? _epDalleEntre(v.n, v.dy, e.hauteur) : 0;
      if (ep > 0) garder("d" + b.sol, v.dy - ep);
    });
    if (e.dalleActif > 0 && p.dY < 0) garder("d" + GABARIT.sol, -e.dalleActif);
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
    const y = _e.hauteur + DIM_ACCES.fermeY, col = _couleurFixe(COULEUR_DALLE);
    if (v.forme === "escalier") {
      // Cage ronde : la dalle a son contour.
      const ring = _contourCage(v);
      _prisme(lots.opaque, ring, y, y + DIM_ACCES.fermeEp, col, true);
      _disque(lots.opaque, ring, y, -1, col);
    } else _pave(lots.opaque, _repere(v), -v.a, v.a, -v.b, v.b, y, y + DIM_ACCES.fermeEp, col);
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
      if (lots.parois.macon) {   // une pierre par côté, sur les parois du bassin
        _paroiY(lots.parois, a, b, -D.fond, 0);
        _pierreMargelle(lots.parois, _sensPositif([a, b, c, d]), 0, mh, 1);
        continue;
      }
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
    const fer = _couleurFixe(COULEUR_FER), cadre = _fer(lots, "cadre");
    _pave(cadre, Q, -c / 2, c / 2, -w, -w + c, 0, H, fer);
    _pave(cadre, Q, -c / 2, c / 2, w - c, w, 0, H, fer);
    _pave(cadre, Q, -c / 2, c / 2, -w, w, H, H + c, fer);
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
    battants.forEach(function (b, i) {
      if (lots.planches) _battantUse(lots, Q, b, j, H - j, i && !v.ouvert ? 1 : -1);
      else _battant(lot, Q, b, j, H - j, col, tx);
    });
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
    const lot = v.allume ? lots.lumineux : _fer(lots, "portail");
    const col = _couleurFixe(v.allume ? _jetonsSombres().interaction : COULEUR_PORTAIL_ETEINT);
    const barre = function (s0, s1, y0, y1) {
      if (lot.piece) lot.piece();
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
    const e = _e, V = VEHICULE, tex = e.textures === true && !v.modele, lot = tex ? _lot(lots, "tole") : lots.opaque;
    const mg = V.marge, a = v.a - mg, b = v.b - mg;
    const haut = Math.min(DIM_ACCES.vehiculeH, e.hauteur - 0.05), toit = haut - mg;
    const ceinture = Math.min(V.caisse, haut - 0.2), ky = ceinture / V.caisse;
    const ux = Math.cos(v.dir || 0), uz = Math.sin(v.dir || 0), M = TOLE.m;
    const C = {};
    ["carrosserie", "bas", "dessous", "vitre", "pneu", "jante", "moyeu", "phare", "feu", "poussiere"]
      .forEach(function (k) { C[k] = _couleurFixe((v.couleurs && v.couleurs[k]) || V[k]); });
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

  // Véhicule hors scène pour une greffe (vue3dApi.js > ctx.modele) : la forme de _vehicule en aplats (ni tôle, ni
  // poussière), centrée sur l'origine, avant vers +x, roues au sol (y = 0) ; `couleurs` remplace des couleurs de
  // VEHICULE (« #rrggbb »). → BufferGeometry neuve (couleurs par sommet), à libérer par l'appelant.
  function _modeleVehicule(couleurs) {
    const D = DIM_ACCES, lots = { opaque: new Lot() };
    _vehicule({ cx: 0, cz: 0, dir: 0, a: D.vehiculeL / 2, b: D.vehiculeW / 2, modele: true, couleurs: couleurs },
      lots);
    return lots.opaque.geometrie();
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
    const mp = tex ? 1 : undefined, up = tex ? alea() * PIERRE.m : undefined, brut = tex && _faconDe(null) !== null;
    [-1, 1].forEach(function (c) {
      const s0 = c * (L / 2 - pied), s1 = c * L / 2, s2 = c * (L / 2 - pied - A.deborde);
      if (brut) {   // rendu enrichi : piédroit bâti, imposte écornée (vue3dMacon.js)
        const bord = Q(s1, 0), carre = function (a, d) {
          return _sensPositif([Q(a, -d), Q(s1, -d), Q(s1, d), Q(a, d)]);
        };
        if (yi > 0.02) _piedMacon(lots.pierre, carre(s0, P), yi, up, A.piedroit, bord[0], bord[1], nx, nz);
        const im = carre(s2, P + A.deborde), g = teinte(A.sommier);
        _pierreMargelle(lots.pierre, im, yi, ys, A.sommier);
        lots.pierre.quad([im[0][0], yi, im[0][1]], [im[1][0], yi, im[1][1]], [im[2][0], yi, im[2][1]],
          [im[3][0], yi, im[3][1]], [0, -1, 0], g, [].concat(im[0], im[1], im[2], im[3]));
        return;
      }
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
      if (brut) { _claveauBrut(face, V, N, { k: k, n: n, t0: t0, t1: t1, w: w, ri: ri, re: re, kv: kv, P: P, g: g,
        graine: [Math.round(cx * 100), Math.round(cz * 100)], nx: nx, nz: nz }, col, mortier); continue; }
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
      biais: biais || 0, ferme: !!ferme, retrait: brut ? CLAVEAU_BRUT.fond + 0.002 : A.retrait,
      u0: tex ? alea() * BLOCAGE.m : undefined }, teinte(A.tympan));
    return { portee: +L.toFixed(3), piedH: +ys.toFixed(3), intradosY: +(ys + kv * ri).toFixed(3),
      cleY: +(ys + kv * re).toFixed(3), claveaux: n, k: +kv.toFixed(3), pied: +pied.toFixed(3), tympan: true,
      texture: tex, teinte: "#" + new THREE.Color(base.r, base.g, base.b).getHexString() };
  }

  // Claveau `c` du rendu enrichi (CLAVEAU_BRUT) : en retrait devant et derrière, un peu de travers, intrados relevé,
  // arête de l'intrados abattue. `face`, `V`, `N` : dessin d'un quadrilatère, point et normale de _arcPleinCintre.
  // ⚠️ contrat : rien sous l'intrados ni devant le nu de l'arc ; ses flancs vont jusqu'au nu et le joint est bouché
  // devant, derrière et dessous : aucun jour.
  function _claveauBrut(face, V, N, c, col, mortier) {
    const B = CLAVEAU_BRUT, h = function (i) { return _tirage(c.graine[0], c.graine[1], c.k, i); };
    const r0 = c.ri + B.leve * h(0), ch = _entre(B.chant, h(1)), rc = r0 + ch, tm = (c.t0 + c.t1) / 2;
    const gr = N(Math.cos(tm), Math.sin(tm) / c.kv), bas = [-gr[0], -gr[1], -gr[2]], cotes = [];
    [1, -1].forEach(function (d, i) {
      const w = d * (c.w - B.recul * h(2 + i)), b = d * B.biais, nw = [d * c.nx, 0, d * c.nz];
      const p = function (r, t, j) { return V(r, t, w - b * h(10 + 4 * i + j)); };
      const C0 = p(rc, c.t0, 0), C1 = p(rc, c.t1, 1), E1 = p(c.re, c.t1, 2), E0 = p(c.re, c.t0, 3);
      const I0 = V(r0, c.t0, w - d * ch), I1 = V(r0, c.t1, w - d * ch);
      face(C0, C1, E1, E0, nw, col);
      face(I0, I1, C1, C0, [0, 1, 2].map(function (j) { return (nw[j] + bas[j]) * Math.SQRT1_2; }), col);
      cotes.push([I0, I1, C1, C0, E1, E0]);
    });
    const A = cotes[0], Z = cotes[1], cote = function (q, nrm) {   // flanc : de l'intrados à l'arête, puis à l'extrados
      face(A[q[0]], A[q[1]], Z[q[1]], Z[q[0]], nrm, mortier);
      face(A[q[1]], A[q[2]], Z[q[2]], Z[q[1]], nrm, mortier);
    };
    face(A[0], A[1], Z[1], Z[0], bas, col);
    face(A[5], A[4], Z[4], Z[5], gr, col);
    if (c.k) cote([0, 3, 5], N(Math.sin(c.t0), -c.kv * Math.cos(c.t0)));
    if (c.k < c.n - 1) cote([1, 2, 4], N(-Math.sin(c.t1), c.kv * Math.cos(c.t1)));
    if (!c.k) return;
    const tp = Math.PI * c.k / c.n - c.g / 2, wf = c.P - B.fond, rj = c.ri + B.joint;
    [1, -1].forEach(function (d) {
      face(V(rj, tp, d * wf), V(rj, c.t0, d * wf), V(c.re, c.t0, d * wf), V(c.re, tp, d * wf),
        [d * c.nx, 0, d * c.nz], mortier);
    });
    face(V(rj, tp, wf), V(rj, c.t0, wf), V(rj, c.t0, -wf), V(rj, tp, -wf), bas, mortier);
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
    const nx = -a.uz, nz = a.ux, h = a.h, w = a.P - a.retrait, re = a.re, tex = a.u0 !== undefined;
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
    if (lot.piece) lot.piece(true);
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
    const e = _e, O = OUTIL, Q = _repere(v), a = v.a, b = v.b, lot = _fer(lots, "outil", { fond: 0.5, clair: 0.3 });
    const noirci = _fer(lots, "roues", { fond: 0.34, clair: 0 });   // roues, volant, poulie
    const H = Math.min(DIM_ACCES.outilH, e.hauteur - 0.1), R = O.roue;
    const alea = _aleaGraine(_hachage("outil," + v.cx.toFixed(2) + "," + v.cz.toFixed(2)));
    const rouille = function () { return _couleurFixe(O.rouilles[Math.floor(alea() * O.rouilles.length)]); };
    const sombre = _couleurFixe(O.rouilleSombre), metal = _couleurFixe(O.metal);
    const moteur = _couleurFixe(O.moteur), noir = _couleurFixe(O.courroie), creux = _couleurFixe(O.creux);
    const sr = a - O.roueRetrait, yC = R + 0.05, yC1 = yC + 0.12;
    // Roues et essieux.
    [-sr, sr].forEach(function (s) {
      _pave(lot, Q, s - 0.03, s + 0.03, -b + 0.04, b - 0.04, R - 0.03, R + 0.03, metal);
      [-1, 1].forEach(function (c) { _roueRayons(noirci, v, s, R, c * (b - 0.04), c, sombre, metal); });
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
    _cylindreT(noirci, v, cs, yv, O.volant, cb + 0.02, cb + 0.06, O.cotes, sombre);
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
      _quadRepere(lots.opaque, v, p, [-n[0], -n[1], -n[2]], creux);
    });
    _quadRepere(lots.opaque, v, [[cs - bs, -bt, yb + 0.01], [cs + bs, -bt, yb + 0.01], [cs + bs, bt, yb + 0.01],
      [cs - bs, bt, yb + 0.01]], [0, 1, 0], noir);
    // Moteur : plate-forme, cylindre couché en travers, arbre, poulie dans le plan du volant, courroie.
    const m0 = c1 + 0.12, m1 = a - 0.1, ms = (m0 + m1) / 2, yp = yC1 + 0.07, ym = yp + O.moteurR;
    _pave(lot, Q, m0, m1, -cb, cb - 0.05, yC1, yp, metal);
    _cylindreT(lot, v, ms, ym, O.moteurR, -O.moteurL / 2, O.moteurL / 2, O.cotes, moteur);
    _cylindreT(lot, v, ms, ym, 0.025, O.moteurL / 2, cb + 0.02, 6, metal);
    _cylindreT(noirci, v, ms, ym, O.poulie, cb + 0.02, cb + 0.06, O.cotes, sombre);
    const tc = cb + 0.04;
    [[O.volant, O.poulie], [-O.volant, -O.poulie]].forEach(function (r) {
      const A0 = [cs, tc - 0.015, yv + r[0]], B0 = [ms, tc - 0.015, ym + r[1]];
      const A1 = [cs, tc + 0.015, yv + r[0]], B1 = [ms, tc + 0.015, ym + r[1]];
      const ds = ms - cs, dy = ym + r[1] - yv - r[0], sg = r[0] > 0 ? 1 : -1;
      _quadRepere(lots.opaque, v, [A0, B0, B1, A1], [-dy * sg, ds * sg, 0], noir);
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
      roche: n(lots.roche), bois: n(lots.bois) + n(lots.planches), tole: n(lots.tole),
      remblais: n(lots.remblais),
      eau: n(lots.eau), porteTexturee: !!(porte && porte.material.map), remblaisTexture: !!(remblais &&
      remblais.material.map), familles: g.children.map(function (o) { return o.userData.famille; }) }, v.trace || {});
  }

  // Cône, bassin et margelle d'une bouche du sol (ses pierres) que l'itinéraire enjambe (comme un remblais,
  // _volumesIti), à leur hauteur propre (h).
  function _volumesItiAcces(vols) {
    const out = [], D = DIM_ACCES;
    const poser = function (ring, h) {
      const o = { ring: ring, h: h, x0: Infinity, z0: Infinity, x1: -Infinity,
        z1: -Infinity };
      ring.forEach(function (q) {
        o.x0 = Math.min(o.x0, q[0]); o.x1 = Math.max(o.x1, q[0]);
        o.z0 = Math.min(o.z0, q[1]); o.z1 = Math.max(o.z1, q[1]);
      });
      out.push(o);
    };
    (vols || []).forEach(function (v) {
      if (v.margelle && v.sol && !Number.isInteger(v.traverse)) {
        const Q = _repere(v);
        v.margelle.polys.forEach(function (pp) {
          poser(_sensPositif(pp.map(function (z) { return Q(z[0], z[1]); })), D.margelleH);
        });
        return;
      }
      const cone = v.comble || v.fontis;
      if (!v.acces || (!cone && !v.bassin) || (cone && !_coneMontre(v))) return;
      const ring = cone ? _cercle(v.cone, v.cone.R) : _cercle(v, D.bassin / 2 + D.margelle);
      poser(ring, cone ? D.coneH * Math.min(1, v.cone.R / D.cone) : D.margelleH);
    });
    return out;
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

  Object.assign(V, { ARC, _aleaGraine, _bois, _carre, _cercle, _construireTuile, _construireVolume, _contour,
    _contreParoi, _contremarche, _couleurFixe, _couleurJonction, _couleursIti, _dansRing, _demiLargeurGalerie,
    _dessusIti, _dimAcces, _echelleMurs, _estDanger, _estMur, _estPassage, _etatArcs, _grilleVolumes, _hachage,
    _jetonsSombres,
    _joindreChatiere, _libererTuile, _libererVignette, _majDistTot, _majEquipe, _majItiPentes, _majLampesMembres,
    _majMarqueursIti, _majPanneaux, _majRonds, _matCiel,
    _matPorte, _matTole, _metres, _modeleVehicule, _morceauxIti, _niveauPointIti, _panneau, _paroiPente,
    _paroiY, _penteDuTroncon, _poserTuilesIti, _redessinerPlaques, _refaireIti, _rendrePlaque, _repere,
    _sceneChangee, _segmentsChatiere, _sommetPlafond, _viderEquipe, _viderGroupe, _vignetteNeuve, _volumeAcces,
    _volumeContenant, _volumesIti, _volumesItiAcces });
})();
