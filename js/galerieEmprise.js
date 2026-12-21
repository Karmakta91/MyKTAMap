/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// galerieEmprise.js — emprise des galeries d'un niveau : les tracés vus comme des couloirs d'une largeur par type
// (principal 2,5 m, secondaire 2 m, chemin 1,7 m, type perso 2 m ; ni l'itinéraire ni une jonction).
// Expose window.KtaGalerie : largeur(type) → m, modele(niveau[, mixte]) → modèle en coordonnées plan (px) | null,
//   dedans(x, y, niveau, sauf), segmentsBloques(segs, niveau) → [bool] (même forme que
//   tracking.js > ktaSegmentsBloquesParStructure), paroisBloquent(segs, niveau) (mode mixte), invalider(),
//   SEUIL_CHAMBRE_M, PASSAGE (dimensions des volumes de passage ; leur emprise est une pièce : _emprisesPassages),
//   PROCHE_M, versGalerie(x, y, niveau) (où poser un tracker recalé : tracking.js > _positionDansGalerie),
//   placePassage(p, niveau, rendu) (place, axe et côté d'entrée du volume de passage d'un POI en 3D : _placeVolume),
//   zonesBloquent(segs, niveau, depart, rendu, sauf), dansZone(x, y, niveau, rendu, sauf) (zones qui bouchent,
//   ZONES_BOUCHENT, et obstacles des accès de surface, BLOQUE, et margelles, margellePuits(p, niveau, rendu), dans les
//   3 rendus ; `sauf` : tags de POI dont l'obstacle ne compte pas, ceux qu'une greffe de la vue 3D masque),
//   CREUSABLES et dansCouloir(x, y, niveau) (Comblé et effondrement praticables dans l'emprise d'un tracé), ACCES / ACCES_DIM / PAROI (accès sans passage et
//   formes de POI : formes et dimensions des volumes, formes posées sur la paroi), comblementPorte(x, y, ang, w,
//   niveau, rendu) (pierre de taille d'un cavage), pente(r, niveau) / denivele(a, b) / demiPente(p, t) (galerie inclinée d'un tracé
//   jonction vue d'un niveau, lue par vue3d.js), altitude(de, vers) / niveauxQuiRecoupent(n, niveaux[, hN]) (niveaux
//   entremêlés : vue 3D et carte 2D), estZoneJonction(z) / penteDeZone(z) / zonesDePente(r) (zone jonction,
//   type `pente` : sa pente est celle du tracé jonction qui la traverse), memeObjet(a, b) (même tracé ou même zone,
//   copies des calques comprises).
// Modèle MIXTE (vue 3D par défaut) : chaque côté du tube est jugé à part ; une structure du niveau (intégrée ou
// perso) proche d'un côté ouvre CE côté (la paroi d'en face reste), un pan de retour relie la paroi gardée à la
// structure ; proche des deux côtés, le tracé traverse une CHAMBRE, sans parois. Un tube qui débouche dans une
// chambre s'y arrête sur un bout OUVERT (aucune paroi de fond) ; un tube plus court que TUBE_MIN_M entre deux
// chambres est ouvert aussi (pas de paroi orpheline). Règle du pas : on bute contre les parois dessinées et les
// pans de retour (paroisBloquent) et contre les structures (règle du tracker).
// Modèle : graphe plan des tracés (sommets confondus à 15 cm, croisements coupés, bout libre raccordé au tracé
// voisin s'il s'arrête à moins de 0,5 m de sa paroi) ; une PIÈCE convexe par tronçon (rectangle de sa largeur,
// d'un nœud à l'autre) et, à chaque nœud de degré ≥ 2, les triangles d'un joint : coude en onglet (borné à deux
// demi-largeurs, biseau au-delà) ou dalle de carrefour (degré ≥ 3) dont les parois relient les coins des tubes.
// ⚠️ contrat : l'emprise est l'UNION des pièces ; une paroi est un bord de pièce qui n'est dans aucune autre, d'où
// des tubes coupés au bord de la dalle et aucune paroi qui en traverse une autre, même pour des tracés presque
// parallèles qui se chevauchent. Règle du pas en mode galerie (vue 3D) : rester dans l'emprise (à moins d'une
// demi-largeur d'un tracé ou dans un joint). Dans les trois rendus, un remblais, un effondrement ou une zone
// inaccessible du niveau arrête aussi, comme le cône d'un puits comblé ou un cavage fermé (zonesBloquent).
// ⚠️ contrat : ces zones et obstacles ne bouchent que la vue 3D ; versGalerie
// (recalage du tracker) ne lit que l'emprise, l'itinéraire et le tracker ne passent pas par ici.
// 🩸 Le graphe de roadGraph.js ne sert pas ici : c'est un graphe d'itinéraire (croisements en arêtes virtuelles,
// tronçons non coupés, tronçon retiré s'il croise un mur en ligne, types perso exclus), pas une géométrie.
// Doc : docs/architecture/vue3d.md · Garde-fou : scripts/smoke/checkup-vue-3d.js

(function () {
  "use strict";

  const LARGEURS = { principal: 2.5, secondaire: 2, chemin: 1.7 };
  const LARGEUR_PERSO = 2;          // m : type perso, en attendant un réglage par type
  const SANS_TUBE = { itinerary: true, jonction: true };
  const FUSION_M = 0.15;            // m : deux sommets plus proches sont un même nœud
  const ACCROCHE_M = 0.5;           // m : bout libre arrêté à moins de ça de la paroi d'un autre tracé → raccordé
  const ONGLET_MAX = 2;             // en demi-largeurs : pointe d'onglet plus loin du nœud → biseau
  const DALLE_MAX_M = 4;            // m : recul maximal d'une coupe autour d'un nœud (angles très aigus)
  const CASE_M = 4;                 // m : maille des grilles de recherche
  const PAS_M = 0.05;               // m : pas d'échantillonnage d'un segment jugé par segmentsBloques
  const MEMO_MS = 250;              // signature des données relue au plus tous les MEMO_MS
  // Zone inaccessible : obstacle de la 3D comme le remblais (décision produit, réversible ici seul : son rendu, hachures
  // au sol et rideau, ne dépend pas de ce choix).
  const INACCESSIBLE_BOUCHE = true;
  // Zones qui arrêtent la règle du pas de la vue 3D, dans les trois rendus (zonesBloquent, dedans, segmentsBloques) ;
  // jamais la 2D (carte, tracker, itinéraire, recalage).
  const ZONES_BOUCHENT = { remblais: true, effondrement: true, inaccessible: INACCESSIBLE_BOUCHE };
  // ⚠️ contrat (décision produit, révision du 14/11/2026, docs/ETUDE_REMBLAIS.md) : Comblé (`remblais`) et effondrement
  // bouchent, SAUF le long d'un tracé qui les traverse : dans le COULOIR (emprise des tubes du modèle galerie du niveau,
  // dansCouloir), la galerie reste praticable, creusée dans le volume. L'inaccessible bouche toujours, même avec un
  // tracé. Masse au sol : hors de ces zones (sa règle est par point, vue3d.js > _masseBloque).
  const CREUSABLES = { remblais: true, effondrement: true };
  // Mode mixte. 3 m : un tube principal a sa paroi à 1,25 m de l'axe ; une structure plus proche que 3 m de l'axe
  // laisserait entre elle et la paroi moins de 1,75 m (la largeur d'un chemin) : une lame de roche doublée qui ne
  // ressemble à rien. Elle borde donc la galerie elle-même (front de taille, mur de consolidation, pilier de
  // chambre) : on dessine la structure, pas le tube. Plus bas (2 m), les piliers d'une chambre traversée en son
  // milieu (rangées tous les 5 à 7 m) laissaient des tronçons de tube entre eux ; plus haut (4 à 5 m), une galerie
  // de liaison qui longe un pilier isolé perdait ses parois sur une longueur sans rien à dessiner à la place.
  const SEUIL_CHAMBRE_M = 3;
  const PAS_CHAMBRE_M = 0.5;        // m : pas d'échantillonnage de l'axe pour ce test (coupe affinée par dichotomie)
  const TUBE_MIN_M = 3;             // m : tube plus court entre deux chambres (ou chambre et bout libre) → ouvert
  const RECUL_CHAMBRE_M = 0.5;      // m au-delà de la plus grande demi-largeur : tubes arrêtés avant un nœud en chambre
  // Côté par côté : chaque échantillon de l'axe juge sa paroi gauche et sa paroi droite à part, au point posé à
  // w + COTE_MARGE_M de l'axe (w = demi-largeur) : une structure à moins de SEUIL_CHAMBRE_M − w de ce point ouvre
  // ce côté seulement. Les deux côtés ouverts = chambre (sans parois ni joint).
  const COTE_MARGE_M = 0.5;
  // Retour de paroi : à chaque bout d'un côté ouvert, un pan perpendiculaire part du bord du tube vers la
  // structure, au plus RETOUR_MAX_M, coupé à sa face (règle du pas des structures) ; le bout est avancé par pas de
  // RETOUR_PAS_M jusqu'à ce que ce pan touche la structure (sinon une fente resterait entre lui et elle).
  const RETOUR_MAX_M = 1.5;
  const RETOUR_PAS_M = 0.1;
  // Passages entre niveaux (m) : dimensions des volumes de la vue 3D (vue3d.js > VOLUME les lit ici) : escalier
  // (jes, eso, esf) cage RONDE de 2 m de diamètre, celle du colimaçon (vue3d.js > COLIMACON ; contour de CAGE_COTES
  // côtés, contourCage, le même pour la cage, la bouche, le trou de la dalle et l'emprise), puits
  // carré (jpe, jps, peo) 1,2, aération (pa) 0,8 ; cadre doré au
  // sol de `cadre` à `marge` de la bouche ; galerie inclinée d'un tracé jonction de `pente` de large quand un de ses
  // bouts n'est raccordé à aucune galerie (pente() : sinon la largeur de la galerie raccordée, RACCORD_PENTE_M). Le
  // volume s'aligne sur l'axe le plus proche à moins de DIR_PASSAGE_M (plusProche, même règle).
  const PASSAGE = { escalier: [2, 2], puits: 1.2, aeration: 0.8, pente: 1.6, marge: 0.12, cadre: 0.08 };
  const CAGE_COTES = 24;
  // Niche ronde d'un escalier qui arrive dans la roche (décision produit ; _nicheRoche) : ouverte sur toute sa
  // largeur vers une galerie à NICHE_OUVERTE_M ou moins de son bord, sans issue au-delà (jamais de couloir inventé).
  // NICHE_ENTRE_M : le couloir d'ouverture entre d'autant dans la galerie (au plus la moitié de sa largeur), pour
  // en couper la paroi.
  const NICHE_OUVERTE_M = 1;
  const NICHE_ENTRE_M = 0.3;
  const DIR_PASSAGE_M = 10;
  // m : un bout de tracé jonction dont l'axe d'une galerie de son niveau passe à moins de cette distance y est raccordé
  // (pente() prend sa largeur). Un bout posé sur la galerie (accroché par la carte) est à 0 ; 1,5 m tolère un bout
  // posé à la main au bord d'une galerie large sans attraper la galerie voisine d'un réseau serré.
  const RACCORD_PENTE_M = 1.5;
  // Accès de surface SANS passage et formes de POI (vue 3D seule) : tag → forme du volume (vue3dObjets.js > _volumeAcces).
  // Aucun n'a de moyen (poiJonction.js > MOYEN) : ni 🪜, ni itinéraire, ni coût vertical. esf / pef = eso / peo
  // fermés en haut ; pb bouché au ras du plafond ; pc / psf comblés (cône d'éboulis au sol) ; ps puits d'extraction
  // rond ouvert ; pe bassin creusé dans le sol, contre la paroi ; cao / caf cavage, porte à deux battants en travers
  // de la galerie ; chatiere : roche en travers de la galerie percée d'un trou où l'on rampe (rien n'arrête le pas) ;
  // plaque, epure, portail : à plat sur la paroi (PAROI, _surParoi) ou une structure ; vehicule : voiture simplifiée
  // dans la galerie, le long de l'axe, qui arrête le pas comme un pilier ; ossuaire : pan d'ossements contre la paroi
  // (PAROI, mince : il arrête le pas) ; outil : concasseur de carrier sur roues, posé comme le véhicule ; fontis :
  // cloche crevée dans le ciel, cône d'éboulis au sol dessous (le cône de pc / psf).
  // ⚠️ contrat : aucune emprise de galerie (pas de pièce, d'où versGalerie et le recalage inchangés), sauf la niche
  // d'un esf (_niche, comme eso ; versGalerie l'ignore) ; seuls les obstacles (BLOQUE) comptent, pour la règle du pas
  // de la 3D seulement (zonesBloquent, dansZone, dedans).
  const ACCES = { esf: "escalier", pef: "puits", pb: "puits", pc: "puits", psf: "rond", ps: "rond", pe: "bassin",
    cao: "porte", caf: "porte", chatiere: "chatiere", plaque: "plaque", epure: "epure", portail: "portail",
    vehicule: "vehicule", ossuaire: "ossuaire", outil: "outil", fontis: "fontis" };
  // Formes posées à plat sur la paroi du côté du POI (_surParoi). Sans tube à cette place (rendu structures,
  // chambre, aucun axe à PROCHE_M), placePassage rend le point tel quel, sans `paroi` : vue3dNiveaux.js > _surStructure
  // pose alors la forme sur la face de structure la plus proche, sinon le POI garde son seul panneau.
  const PAROI = { plaque: true, epure: true, portail: true, ossuaire: true };
  // Obstacles d'un accès (décision produit) : cône d'éboulis d'un puits comblé, porte fermée ; cavage ouvert : son
  // comblement seul (comblementPorte), l'ouverture du cadre laisse passer. Le bassin (pe) n'arrête pas : posé contre
  // la paroi (_placeVolume, `contre`), on passe à côté. Le cône ne ferme jamais une galerie non plus : poussé vers la
  // paroi du côté du POI, il laisse au moins `bassinLibre` en face (_coneDans) ; on bute dessus, on passe à côté.
  // Véhicule : son emprise au sol, comme un pilier (dans une galerie étroite, il la ferme : voulu, c'est un vrai
  // véhicule). La chatière n'arrête rien (on y rampe : vue3dDeplacement.js > _baisseChatiere). Outil de carrier : son emprise
  // au sol, comme le véhicule. Ossuaire : le pan, de la paroi à `ossuaireEp` devant elle, posé sur une paroi de tube
  // seulement (sur une structure, vue3dNiveaux.js > _surStructure, il n'a pas d'obstacle : `ossuaireEp` reste sous
  // vue3d.js > RAYON_CORPS, le corps gardé devant la structure ne l'atteint jamais). Fontis : le cône de pc / psf.
  const BLOQUE = { pc: "cone", psf: "cone", caf: "porte", cao: "porteOuverte", vehicule: "vehicule",
    ossuaire: "ossuaire", outil: "outil", fontis: "cone" };
  // Dimensions (m) des accès : puits rond d'extraction `rond` de diamètre ; bassin `bassin` de diamètre intérieur,
  // margelle de `margelle` d'épaisseur et `margelleH` de haut, eau à `eau` sous le sol, fond à `fond` ; cône
  // d'éboulis de `cone` de rayon et `coneH` de haut ; porte de la largeur de la galerie (demi-largeur de l'axe le
  // plus proche à DIR_PASSAGE_M), `porteDefaut` sans galerie, obstacle de `porteEp` d'épaisseur qui déborde de
  // `porteDeborde` dans la paroi (aucune fente au bord) ; passage d'au moins `bassinLibre` (la largeur d'un corps,
  // vue3d.js > RAYON_CORPS) entre la margelle et la paroi d'en face (_placeVolume) ; voiture de `vehiculeL` de long,
  // `vehiculeW` de large et `vehiculeH` de haut (son emprise au sol est l'obstacle) ; outil de carrier de `outilL` ×
  // `outilW` × `outilH` (idem) ; ossuaire de `ossuaireL` le long de la paroi, `ossuaireEp` devant elle, obstacle
  // enfoncé de `porteDeborde` dans la roche (aucune fente contre la paroi).
  const ACCES_DIM = { rond: 2.5, bassin: 1.6, margelle: 0.2, margelleH: 0.4, eau: 0.8, fond: 1.2, cone: 0.9,
    coneH: 0.6, porteDefaut: 2, porteEp: 0.2, porteDeborde: 0.4, bassinLibre: 0.8, vehiculeL: 3.2, vehiculeW: 1.4,
    vehiculeH: 1.3, outilL: 2.1, outilW: 1.2, outilH: 1.6, ossuaireL: 1.8, ossuaireEp: 0.3 };
  const CONE_MIN_M = 0.05;          // rayon de cône plus petit (galerie de moins de 0,95 m) : aucun cône
  // 🩸 Jeu laissé en plus d'un corps à côté d'un cône : un passage de bassinLibre tout juste, le corps touche le cône
  // et la paroi d'en face à la fois, et la règle du pas (rayons de RAYON_CORPS, bord compris) l'arrête.
  const CONE_JEU_M = 0.1;
  const COTES_CERCLE = 16;          // côtés d'un cercle d'obstacle (cône, margelle), les mêmes que la 3D
  // Margelle d'un puits à échelons qui descend de ce niveau (jpe, peo ; décision produit, margellePuits) : pierre de
  // ACCES_DIM.margelle d'épaisseur et margelleH de haut (celles du bassin) autour de la bouche du SOL, ouverte du
  // côté de l'échelle ; elle arrête le pas (zonesBloquent, dansZone). Garde-corps sur ses côtés qui donnent sur du
  // vide (dessin seul : la pierre arrête déjà). Côté « libre » : on peut s'y tenir devant la bouche (trois rayons de
  // `libre` m sur la largeur d'un corps, depuis son bord, que la règle du rendu laisse passer). Côté « sur du vide » :
  // `vide` m libres devant toute sa pierre, et au moins `large` m de large en travers, mesurés par pas de `pas` m de
  // part et d'autre de son milieu, `recul` m en avant (une salle ; une galerie plus étroite n'en est pas une, une
  // paroi encore moins).
  // Même règle, étendue (décision produit) : margelle RONDE autour de la bouche du sol d'un escalier (jes, eso),
  // ouverte du côté où l'on sort de la vis (le palier du niveau), jamais dans une niche creusée ; margelle FERMÉE sur
  // tout le contour d'un puits à corde (jps). Même pierre que celle du puits à échelons (`ep` = ACCES_DIM.margelle
  // d'épaisseur, margelleH de haut) : plus épaisse, celle d'un jps contre la paroi d'une galerie de 2,5 m ne laissait
  // plus passer un corps. L'ouverture de la margelle ronde a la largeur de la bouche d'un puits (PASSAGE.puits,
  // mesurée au bord de la bouche) ; `arc` : pas de son découpage (rad).
  const MARGELLE = { libre: 0.9, vide: 1.2, large: 3, recul: 0.6, pas: 0.25, ep: ACCES_DIM.margelle,
    arc: Math.PI / 12 };
  // Comblement d'un cavage (décision produit) : la porte garde la largeur de la galerie (tracé le plus proche) ; entre
  // son cadre et la structure la plus proche de chaque côté (mur, pilier, front), cherchée dans le plan de la porte
  // au plus COMBLE_MAX_M au-delà du cadre, de la pierre de taille ferme le passage jusqu'au plafond. Plus loin, rien :
  // à plus de 3 m du cadre, on n'est plus dans une galerie bordée mais dans une chambre.
  const COMBLE_MAX_M = 3;
  const COMBLE_MIN_M = 0.01;        // écart plus petit : la porte touche déjà la structure
  // ⚠️ contrat : un point est « dans la galerie » s'il a un axe à moins de PROCHE_M ; c'est le rayon unique de la vue
  // 3D (vue3d.js > POI_GALERIE : POI montré contre la paroi ; volume de passage recalé, _placeVolume) et du
  // recalage du tracker (versGalerie). Une seule valeur : deux rayons divergents remettaient le tracker dans la roche
  // à côté d'un POI que la 3D montrait.
  const PROCHE_M = 10;

  const _cache = new Map();         // "niveau|m" → { sig, modele }
  const _cacheZones = new Map();    // niveau → { sig, index } (_indexZones)
  const _cacheObstacles = new Map(); // niveau|rendu|sauf → { sig, index } (_indexObstacles)
  const _cacheStructures = new Map(); // niveau → { sig, S } (_structuresDe : comblement des cavages)
  const _cacheMargelles = new Map(); // "niveau|rendu" → { sig, liste: Map(POI → margelle), index } (_margelles)
  let _sig = null, _sigT = 0;

  function largeur(type) { return SANS_TUBE[type] ? 0 : (LARGEURS[type] || LARGEUR_PERSO); }

  function _echelle() {
    const sc = Number(window.APP_CONFIG && window.APP_CONFIG.scale);
    return Number.isFinite(sc) && sc > 0 ? sc : 0;
  }

  function _tab(f) { try { return (typeof f === "function" ? f() : []) || []; } catch (err) { return []; } }

  function _routes() {
    return _tab(window.getRoads).filter(function (r) { return r && !r._preview; })
      .concat(_tab(window.getAllEmbeddedRoads));
  }

  function _zones() { return _tab(window.getZones).concat(_tab(window.getAllEmbeddedZones)); }

  // ── Galerie inclinée d'un tracé jonction ──────────────────────────────────────────────────────────────
  // ⚠️ contrat (décision produit) : un tracé `jonction` (fromLevel → toLevel) est une galerie inclinée qu'on parcourt
  // en 3D ; la pente va du sol du niveau de départ au sol du niveau d'arrivée, répartie sur la longueur 2D du tracé
  // (rien à saisir). Dénivelé = sol(arrivée) − sol(départ) (config.js > getNiveauVertical) quand les deux sols sont
  // renseignés (l'écart saisi fait foi, négatif compris) ; sinon, par niveau franchi, la hauteur de galerie du niveau
  // du dessous plus le plancher du niveau du dessus (config.js > getNiveauVertical().plancherM, réglé par niveau),
  // dans le sens des numéros (plan sans réglage : 4 m par niveau).
  // Hauteur sous plafond :
  // interpolée de celle du niveau de départ à celle du niveau d'arrivée. Vue d'un niveau, la galerie part
  // TOUJOURS de son bout (y = 0 au sol du niveau) : t ∈ [0, 1] le long du tracé, sol à dY·t, plafond à
  // dY·t + hA + (hB − hA)·t. `tOuvert` : jusqu'où la galerie inclinée recoupe la tranche [0, hA] du niveau (plafond
  // au-dessus du sol en descente, sol sous le plafond en montée) : la bouche ouverte dans le sol ou le plafond, et
  // l'emprise du modèle (_emprisesPassages) ; au-delà, elle passe sous le sol ou au-dessus du plafond, dans la roche.
  // Lue par vue3d.js (volume, caméra, pas, itinéraire) : une seule règle.
  // m : épaisseur de roche entre deux niveaux quand leurs sols manquent (décision produit) : sans elle, la bouche
  // d'un puits s'ouvrait directement sur le niveau du dessous (trou noir en « Le mien », aucune paroi). Une seule
  // règle pour la galerie inclinée, les niveaux voisins, les passages de la 3D et le sol abaissé qui débouche (tous
  // lisent denivele). Repli quand config.js ne répond pas ; sinon le plancher réglé du niveau (`plancher`).
  const ROCHE_SANS_SOLS_M = 2;

  function _vertical(n) {
    const f = window.getNiveauVertical;
    const v = typeof f === "function" ? f(n) : null;
    return { sol: v && Number.isFinite(v.solM) ? v.solM : null,
      h: v && Number.isFinite(v.hauteurM) && v.hauteurM > 0 ? v.hauteurM : 2,
      plancher: v && Number.isFinite(v.plancherM) && v.plancherM > 0 ? v.plancherM : ROCHE_SANS_SOLS_M };
  }

  // Largeur (m) de la galerie du niveau `niveau` dont l'axe passe au plus près de (x, y) px, à moins de
  // RACCORD_PENTE_M ; jonctions, itinéraires, aperçus et types sans tube (SANS_TUBE) ignorés ; aucune : null.
  function _largeurRaccord(x, y, niveau, sc) {
    const R = RACCORD_PENTE_M * sc;
    let best = null, dMin = Infinity;
    _routes().forEach(function (r) {
      if (!r || r.type === "jonction" || r.type === "itinerary" || !Array.isArray(r.points)) return;
      if (!_surNiveau(r, niveau)) return;
      const l = largeur(r.type);
      if (!l) return;
      for (let i = 0; i + 1 < r.points.length; i++) {
        const a = r.points[i], b = r.points[i + 1];
        if (!a || !b || !Number.isFinite(a.x) || !Number.isFinite(b.x)) continue;
        if (Math.min(a.x, b.x) > x + R || Math.max(a.x, b.x) < x - R || Math.min(a.y, b.y) > y + R ||
          Math.max(a.y, b.y) < y - R) continue;
        const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
        const k = l2 > 1e-12 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2)) : 0;
        const d = Math.hypot(x - a.x - dx * k, y - a.y - dy * k);
        // À égalité (bout commun de deux galeries), la plus large : la pente ne se pose jamais dans une galerie.
        if (d <= R && (d < dMin - 1e-6 || (Math.abs(d - dMin) <= 1e-6 && l > best))) { dMin = d; best = l; }
      }
    });
    return best;
  }

  // Demi-largeur (m) de la galerie inclinée p à la part t de sa longueur (depuis notre bout).
  function demiPente(p, t) {
    if (!p) return PASSAGE.pente / 2;
    const k = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
    return p.demiA + (p.demiB - p.demiA) * k;
  }

  // Dénivelé (m) du sol du niveau a au sol du niveau b (> 0 : b plus haut).
  function denivele(a, b) {
    if (!Number.isInteger(a) || !Number.isInteger(b) || a === b) return 0;
    const va = _vertical(a), vb = _vertical(b);
    if (va.sol !== null && vb.sol !== null) return vb.sol - va.sol;
    let d = 0;
    for (let n = Math.min(a, b); n < Math.max(a, b); n++) d += _vertical(n).h + _vertical(n + 1).plancher;
    return b > a ? d : -d;
  }

  // Altitude (m) du sol du niveau `vers` au-dessus de celui du niveau `de`, et son côté (_auDessus).
  // 🩸 Données incohérentes (deux sols égaux, sol du dessus plus bas que celui du dessous : signalées dans la table des
  // niveaux, profondeurNiveaux.js) : jamais du mauvais côté, au pire à la même altitude ; rien ne s'inverse.
  function altitude(de, vers) {
    const dessus = _auDessus(vers, de);
    let dy = denivele(de, vers);
    if (!Number.isFinite(dy) || (dessus && dy < 0) || (!dessus && dy > 0)) dy = 0;
    return { dy: dy, dessus: dessus };
  }

  // Niveaux de `niveaux` dont la tranche [sol, plafond] recoupe celle du niveau n (hauteur hN, absente = la sienne)
  // → [{ niveau, dessus, y0, y1 (tranche commune, repère de n) }].
  // ⚠️ contrat (décision produit) : la seule règle « une structure d'un autre niveau entre dans ma tranche ». Lue par
  // la vue 3D (vue3dNiveaux.js > _niveauxQuiBloquent : ses structures arrêtent le pas) et par la carte 2D
  // (structures.js > ktaRendreStructuresRecoupe : celles d'un niveau non affiché en grisé, dans les deux sens).
  function niveauxQuiRecoupent(n, niveaux, hN) {
    const out = [];
    if (!Number.isInteger(n) || !Array.isArray(niveaux)) return out;
    const h = Number.isFinite(hN) && hN > 0 ? hN : _vertical(n).h;
    niveaux.forEach(function (m) {
      if (!Number.isInteger(m) || m === n) return;
      const a = altitude(n, m), y0 = Math.max(0, a.dy), y1 = Math.min(h, a.dy + _vertical(m).h);
      if (y1 - y0 > 1e-3) out.push({ niveau: m, dessus: a.dessus, y0: y0, y1: y1 });
    });
    return out;
  }

  // Tracé r vu du niveau `niveau` → { pts: [[x, y] px] depuis le bout du niveau, cum (m), tot (m), dY, hA, hB, autre,
  // demiA, demiB (m : demi-largeur à notre bout et au bout d'en face), demi (la plus grande des deux : boîtes),
  // raccordA, raccordB (bout raccordé à une galerie), tOuvert, sansSols } | null (pas une jonction de ce niveau, moins
  // de 2 points, longueur nulle).
  // ⚠️ contrat (décision produit) : la galerie inclinée a la LARGEUR DE LA GALERIE qu'elle prolonge à chaque bout
  // (_largeurRaccord : la largeur du modèle galerie, par type), interpolée de l'une à l'autre le long du tracé : ses
  // parois se confondent avec celles des galeries raccordées, jamais un pan de mur ni un talus au milieu d'une galerie
  // plus large. Un bout raccordé à rien prend la largeur de l'autre bout, ou PASSAGE.pente si aucun ne l'est.
  // Largeur à t : demiPente(p, t), lue par la 3D (parois, règle du pas) et l'emprise du modèle (_emprisesPassages).
  function pente(r, niveau) {
    const sc = _echelle();
    if (!sc || !r || r.type !== "jonction" || !Array.isArray(r.points)) return null;
    if (!Number.isInteger(r.fromLevel) || !Number.isInteger(r.toLevel) || r.fromLevel === r.toLevel) return null;
    if (r.fromLevel !== niveau && r.toLevel !== niveau) return null;
    // ⚠️ contrat (décision produit) : le raccord d'un sol abaissé qui débouche (masseSol.js > deboucheDuTrace) n'est
    // pas une galerie inclinée : la masse porte la descente (son sol, ses pentes posées), le tracé ne sert que
    // l'itinéraire.
    if (window.KtaMasseSol && typeof window.KtaMasseSol.deboucheDuTrace === "function" &&
        window.KtaMasseSol.deboucheDuTrace(r)) return null;
    let pts = r.points.filter(function (q) { return q && Number.isFinite(q.x) && Number.isFinite(q.y); })
      .map(function (q) { return [q.x, q.y]; });
    if (pts.length < 2) return null;
    if (r.fromLevel !== niveau) pts = pts.reverse();
    const cum = [0];
    for (let i = 1; i < pts.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / sc);
    }
    const tot = cum[cum.length - 1];
    if (!(tot > 1e-3)) return null;
    const autre = r.fromLevel === niveau ? r.toLevel : r.fromLevel;
    const va = _vertical(niveau), vb = _vertical(autre), dY = denivele(niveau, autre), hA = va.h, hB = vb.h;
    const lA = _largeurRaccord(pts[0][0], pts[0][1], niveau, sc);
    const lB = _largeurRaccord(pts[pts.length - 1][0], pts[pts.length - 1][1], autre, sc);
    const demiA = (lA || lB || PASSAGE.pente) / 2, demiB = (lB || lA || PASSAGE.pente) / 2;
    let tOuvert = 1;
    if (dY < 0 && hA - hB - dY > 1e-9) tOuvert = Math.min(1, hA / (hA - hB - dY));
    else if (dY > 0) tOuvert = Math.min(1, hA / dY);
    return { pts: pts, cum: cum, tot: tot, dY: dY, hA: hA, hB: hB, autre: autre, demiA: demiA, demiB: demiB,
      demi: Math.max(demiA, demiB), raccordA: lA !== null, raccordB: lB !== null, tOuvert: tOuvert, sansSols: va.sol === null || vb.sol === null };
  }

  // ── Zone jonction de niveau (chambre dont le sol monte d'un niveau à l'autre) ──────────────────────────────
  // ⚠️ contrat (décision produit) : une zone de type `pente` (« Jonction » du menu Zone) posée sur au moins deux
  // niveaux (`niveaux`, règle poiJonction.js > ktaNiveauxObjet ; l'ancien marqueur `jonction: true` est converti à
  // l'entrée : zones.js > ktaZoneJonctionEnType) n'a pas de sens propre : le SENS et la pente sont ceux du tracé
  // jonction qui la traverse (premier tracé dont les deux niveaux sont parmi ceux de la zone et qui entre dans son
  // contour), sol projeté sur ce tracé bout à bout (même règle que la galerie inclinée : pente()). Sans tracé qui la
  // traverse, la zone reste à plat et sa fiche le dit, avec « Tracer la jonction » (utils.js > attacherNotePopup).
  // Une seule règle, lue par la fiche et la 3D.
  function estZoneJonction(z) {
    if (!z || z.type !== "pente" || !Array.isArray(z.points) || z.points.length < 3) return false;
    const nv = typeof window.ktaNiveauxObjet === "function" ? window.ktaNiveauxObjet(z) : [];
    return nv.length >= 2;
  }

  function _coupeSegments(ax, ay, bx, by, cx, cy, dx, dy) {
    const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
    if (Math.abs(d) < 1e-12) return false;
    const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d;
    const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
  }

  // Le tracé r (points px) entre-t-il dans le contour z (un sommet dedans ou un segment qui coupe un bord) ?
  function _traverse(r, z) {
    const a = z.points.filter(function (q) { return q && Number.isFinite(q.x) && Number.isFinite(q.y); });
    const pts = r.points.filter(function (q) { return q && Number.isFinite(q.x) && Number.isFinite(q.y); });
    for (let i = 0; i < pts.length; i++) { if (_dansAnneau(a, pts[i].x, pts[i].y)) return true; }
    for (let i = 0; i + 1 < pts.length; i++) {
      for (let k = 0, j = a.length - 1; k < a.length; j = k++) {
        if (_coupeSegments(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, a[j].x, a[j].y, a[k].x, a[k].y)) return true;
      }
    }
    return false;
  }

  // Tracé jonction qui donne sa pente à la zone jonction z, ou null (pas une zone jonction, aucun tracé qui la
  // traverse entre deux de ses niveaux).
  function penteDeZone(z) {
    if (!estZoneJonction(z)) return null;
    const nv = window.ktaNiveauxObjet(z), routes = _routes();
    for (let i = 0; i < routes.length; i++) {
      const r = routes[i];
      if (!r || r.type !== "jonction" || !Array.isArray(r.points) || r.points.length < 2) continue;
      if (!Number.isInteger(r.fromLevel) || !Number.isInteger(r.toLevel) || r.fromLevel === r.toLevel) continue;
      if (nv.indexOf(r.fromLevel) < 0 || nv.indexOf(r.toLevel) < 0) continue;
      if (_traverse(r, z)) return r;
    }
    return null;
  }

  // Même tracé ou même zone du relevé. 🩸 getAllEmbeddedRoads et getAllEmbeddedZones rendent des COPIES à chaque
  // appel (road.js, utils.js) : comparés par ===, un tracé ou une zone d'un calque n'était jamais le même d'un appel
  // à l'autre (zone jonction d'un calque ignorée, galerie inclinée en tube au travers). Même uid, sinon même tableau
  // de points (les copies le partagent).
  function memeObjet(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    if (a.uid && b.uid) return a.uid === b.uid;
    return Array.isArray(a.points) && a.points === b.points;
  }

  // Zones jonction auxquelles le tracé jonction r donne sa pente (penteDeZone(z), memeObjet), filtres ignorés.
  function zonesDePente(r) {
    if (!r || r.type !== "jonction") return [];
    return _zones().filter(function (z) { return estZoneJonction(z) && memeObjet(penteDeZone(z), r); });
  }

  function _points() { return _tab(window.getEditorPoints).concat(_tab(window.getAllEmbeddedPoints)); }

  // Toutes les structures, filtres de la carte ignorés (masquer ne retire que le dessin, comme la règle du pas).
  function _structures() { return _tab(window.getStructures).concat(_tab(window.getAllEmbeddedStructures)); }

  function _estLigne(type) {
    if (typeof window.isStructurePolylineType === "function") return window.isStructurePolylineType(type);
    return type === "mur-ligne" || type === "front-1" || type === "front-2" || type === "arc";
  }

  // Signature bon marché (comme roadGraph.js) : nombre, sommets et niveaux des tracés, zones et structures ; place,
  // tag, niveaux et raccords des POI (passages) ; échelle.
  // `frais` : relue quoi qu'il arrive (geste ponctuel, pas une image : des données changées à l'instant comptent).
  function _signature(frais) {
    const t = performance.now();
    if (!frais && _sig !== null && t - _sigT < MEMO_MS) return _sig;
    let h = 0;
    const mel = function (v) { h = Math.imul(h ^ v, 16777619); };
    const lire = function (liste) {
      mel(liste.length);
      for (let i = 0; i < liste.length; i++) {
        const o = liste[i];
        if (!o || !Array.isArray(o.points)) continue;
        // 🩸 Le type entier, pas sa longueur : un tracé passé d'un type perso `cust-…` à un autre gardait, vue
        // rouverte, le modèle (largeur, couleur des parois) de l'ancien.
        const ty = String(o.type || "");
        mel(o.points.length); mel(o.level); mel(ty.length);
        for (let k = 0; k < ty.length; k++) mel(ty.codePointAt(k));
        if (Array.isArray(o.niveaux)) o.niveaux.forEach(mel);   // zone sur plusieurs niveaux
        if (o.debouche === true) mel(7);   // sol abaissé qui débouche : son raccord n'est plus une galerie inclinée
        const p = o.points[0], q = o.points[o.points.length - 1];
        if (p && q) { mel(p.x * 10); mel(p.y * 10); mel(q.x * 10); mel(q.y * 10); }
      }
    };
    const routes = _routes();
    lire(routes);
    // Jonctions : la part ouverte de leur galerie inclinée suit les sols et hauteurs des niveaux (pente).
    routes.forEach(function (r) {
      if (!r || r.type !== "jonction" || !Number.isInteger(r.fromLevel) || !Number.isInteger(r.toLevel)) return;
      mel(r.fromLevel); mel(r.toLevel); mel(denivele(r.fromLevel, r.toLevel) * 1000);
      mel(_vertical(r.fromLevel).h * 1000); mel(_vertical(r.toLevel).h * 1000);
    });
    lire(_zones());
    lire(_structures());
    const pts = _points();
    mel(pts.length);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (!p) continue;
      // 🩸 Le tag entier, pas sa longueur : cao → caf (porte fermée) ou pa → pe ne changeaient rien sinon.
      const tg = String((p.tags && p.tags[0]) || "");
      mel(p.x * 10); mel(p.y * 10); mel(p.level); mel(tg.length);
      for (let k = 0; k < tg.length; k++) mel(tg.codePointAt(k));
      (Array.isArray(p.niveaux) ? p.niveaux : []).forEach(mel);
      (Array.isArray(p.accroches) ? p.accroches : []).forEach(function (a) {
        if (a) { mel(a.level); mel(a.x * 10); mel(a.y * 10); }
      });
      const q = p.precis;   // point précis (poiPrecis.js) : la forme s'y pose
      if (q && Array.isArray(q.pts)) {
        mel(q.pts.length);
        q.pts.forEach(function (a) { if (a) { mel(a.x * 10); mel(a.y * 10); } });
      } else if (q) { mel(q.x * 10); mel(q.y * 10); mel((q.x2 || 0) * 10); mel((q.y2 || 0) * 10); }
    }
    _sig = h + ":" + _echelle();
    _sigT = t;
    return _sig;
  }

  function invalider() {
    _cache.clear(); _cacheZones.clear(); _cacheObstacles.clear(); _cacheStructures.clear(); _cacheMargelles.clear();
    _sig = null;
  }

  function _surNiveau(o, niveau) {
    return niveau === null || niveau === undefined || (Number.isInteger(o.level) ? o.level : 0) === niveau;
  }

  // Zone : sur CHACUN de ses niveaux (`niveaux`, règle commune poiJonction.js > ktaNiveauxObjet), pas son seul `level`.
  function _zoneSurNiveau(z, niveau) {
    if (niveau === null || niveau === undefined || typeof window.ktaNiveauxObjet !== "function") {
      return _surNiveau(z, niveau);
    }
    return window.ktaNiveauxObjet(z).indexOf(niveau) >= 0;
  }

  // ── Grille de recherche (px) ──────────────────────────────────────────────────────────────────────

  // Clé numérique de case (une chaîne par case coûtait une allocation à chaque lecture : des centaines de milliers à
  // la construction du mode mixte). Les cases font CASE_M : 2^20 cases de côté suffisent à tout plan.
  function _cle(gx, gy) { return gx * 1048576 + gy; }

  function Grille(c) { this.c = c; this.m = new Map(); }
  Grille.prototype.poser = function (i, x0, y0, x1, y1) {
    const c = this.c;
    for (let gx = Math.floor(x0 / c); gx <= Math.floor(x1 / c); gx++) {
      for (let gy = Math.floor(y0 / c); gy <= Math.floor(y1 / c); gy++) {
        const k = _cle(gx, gy);
        let l = this.m.get(k);
        if (!l) this.m.set(k, l = []);
        l.push(i);
      }
    }
  };
  Grille.prototype.pres = function (x0, y0, x1, y1) {
    const c = this.c, vus = new Set();
    for (let gx = Math.floor(x0 / c); gx <= Math.floor(x1 / c); gx++) {
      for (let gy = Math.floor(y0 / c); gy <= Math.floor(y1 / c); gy++) {
        const l = this.m.get(_cle(gx, gy));
        if (l) for (let n = 0; n < l.length; n++) vus.add(l[n]);
      }
    }
    return Array.from(vus);
  };
  Grille.prototype.case = function (x, y) {
    return this.m.get(_cle(Math.floor(x / this.c), Math.floor(y / this.c))) || [];
  };

  // ── Géométrie ────────────────────────────────────────────────────────────────────────────────────

  function _aire(pts) {
    let a = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
    return a / 2;
  }

  // Pièce convexe de sens positif (intérieur à gauche de chaque bord).
  function _piece(pts, type, genre) {
    if (_aire(pts) < 0) pts.reverse();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      x0 = Math.min(x0, pts[i][0]); x1 = Math.max(x1, pts[i][0]);
      y0 = Math.min(y0, pts[i][1]); y1 = Math.max(y1, pts[i][1]);
    }
    return { pts: pts, type: type, genre: genre, x0: x0, y0: y0, x1: x1, y1: y1 };
  }

  // Point dans une pièce convexe de sens positif ; `tol` (px) > 0 élargit, < 0 resserre.
  function dansPiece(P, x, y, tol) {
    const pts = P.pts, t = tol || 0;
    if (x < P.x0 - t || x > P.x1 + t || y < P.y0 - t || y > P.y1 + t) return false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const ax = pts[j][0], ay = pts[j][1], bx = pts[i][0], by = pts[i][1];
      const l = Math.hypot(bx - ax, by - ay);
      if (l < 1e-9) continue;
      if (((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / l < -t) return false;
    }
    return true;
  }

  function _dansAnneau(a, x, y) {
    let r = false;
    for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
      const p = a[i], q = a[j];
      if ((p.y > y) !== (q.y > y) && x < (q.x - p.x) * (y - p.y) / (q.y - p.y) + p.x) r = !r;
    }
    return r;
  }

  // ── Zones qui bouchent (règle du pas de la 3D) ───────────────────────────────────────────────────

  // Couloir du niveau en (x, y) px : dans l'emprise d'un tracé (pièces du modèle galerie, niches d'escalier exclues).
  // Lu à la demande (jamais pendant la construction du modèle : _construire lit _indexZones).
  function dansCouloir(x, y, niveau) {
    const m = modele(niveau);
    return !!m && m.dedans(x, y, true);
  }

  // Zones ZONES_BOUCHENT du niveau (null = tous) en grille → { n, dedans(x, y), bloque(x0, y0, x1, y1, dx, dy) } (px),
  // gardé tant que la signature des données ne change pas. Deux familles : les dures (inaccessible : _indexAnneaux) et
  // les CREUSABLES, qui ne bouchent que hors du couloir d'un tracé (_indexCreusables). Le rendu structures n'a pas de
  // modèle à lui : le couloir est toujours celui du modèle galerie.
  function _indexZones(niveau) {
    const n = Number.isInteger(niveau) ? niveau : null, sig = _signature(false), c = _cacheZones.get(n);
    if (c && c.sig === sig) return c.index;
    const durs = [], creus = [];
    _zones().forEach(function (z) {
      if (!z || !ZONES_BOUCHENT[z.type] || !Array.isArray(z.points) || !_zoneSurNiveau(z, n)) return;
      const a = z.points.filter(function (p) { return p && Number.isFinite(p.x) && Number.isFinite(p.y); });
      if (a.length >= 3) (CREUSABLES[z.type] ? creus : durs).push(a);
    });
    const D = _indexAnneaux(durs), C = _indexCreusables(creus, function (x, y) { return dansCouloir(x, y, n); });
    const index = {
      n: durs.length + creus.length, durs: D, creusables: C,
      dedans: function (x, y) { return D.dedans(x, y) || C.dedans(x, y); },
      bloque: function (x0, y0, x1, y1, dx, dy) { return D.bloque(x0, y0, x1, y1, dx, dy) || C.bloque(x0, y0, x1, y1, dx, dy); }
    };
    _cacheZones.set(n, { sig: sig, index: index });
    return index;
  }

  // Zones creusables (contours px) → { n, dedans(x, y), bloque(x0, y0, x1, y1, dx, dy) } : un point bouche s'il est dans
  // un contour et hors du couloir (`couloir(x, y)`). Segment échantillonné tous les PAS_M : bloqué si l'un de ses points
  // bouche. ⚠️ contrat (jamais coincé, comme _indexAnneaux) : une zone où le segment commence hors couloir, ou qui
  // contient le départ du pas (dx, dy) hors couloir, ne l'arrête pas.
  function _indexCreusables(anneaux, couloir) {
    const g = new Grille(CASE_M * (_echelle() || 1)), pas = PAS_M * (_echelle() || 1);
    anneaux.forEach(function (a, i) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      a.forEach(function (p) {
        x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
      });
      g.poser(i, x0, y0, x1, y1);
    });
    const bouche = function (a, x, y) { return _dansAnneau(a, x, y) && !couloir(x, y); };
    return {
      n: anneaux.length,
      dedans: function (x, y) {
        if (!anneaux.length) return false;
        const l = g.case(x, y);
        for (let i = 0; i < l.length; i++) { if (bouche(anneaux[l[i]], x, y)) return true; }
        return false;
      },
      bloque: function (x0, y0, x1, y1, dx, dy) {
        if (!anneaux.length) return false;
        const l = g.pres(Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1));
        if (!l.length) return false;
        const k = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / pas));
        for (let i = 0; i < l.length; i++) {
          const a = anneaux[l[i]];
          if (bouche(a, x0, y0) || (dx !== undefined && bouche(a, dx, dy))) continue;
          for (let j = 1; j <= k; j++) {
            if (bouche(a, x0 + (x1 - x0) * j / k, y0 + (y1 - y0) * j / k)) return true;
          }
        }
        return false;
      }
    };
  }

  // Contours [{x, y}] (px) en grille → { n, dedans(x, y), bloque(x0, y0, x1, y1, dx, dy) } : la règle commune des
  // zones qui bouchent et des obstacles des accès (_indexObstacles).
  function _indexAnneaux(anneaux) {
    const g = new Grille(CASE_M * (_echelle() || 1));
    anneaux.forEach(function (a, i) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      a.forEach(function (p) {
        x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
      });
      g.poser(i, x0, y0, x1, y1);
    });
    return {
      n: anneaux.length,
      dedans: function (x, y) {
        if (!anneaux.length) return false;
        const l = g.case(x, y);
        for (let i = 0; i < l.length; i++) { if (_dansAnneau(anneaux[l[i]], x, y)) return true; }
        return false;
      },
      // ⚠️ contrat (jamais coincé) : une zone où le segment commence, ou qui contient le départ du pas (dx, dy :
      // facultatif), ne l'arrête pas, on en sort librement ; une autre l'arrête s'il finit dedans ou entre dans son
      // contour (un contact au point de départ, sur le bord, ne compte pas : on s'en éloigne).
      bloque: function (x0, y0, x1, y1, dx, dy) {
        if (!anneaux.length) return false;
        const l = g.pres(Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1));
        for (let i = 0; i < l.length; i++) {
          const a = anneaux[l[i]];
          if (_dansAnneau(a, x0, y0) || (dx !== undefined && _dansAnneau(a, dx, dy))) continue;
          if (_dansAnneau(a, x1, y1) || _coupeAnneau(a, x0, y0, x1, y1)) return true;
        }
        return false;
      }
    };
  }

  // Obstacles des accès (BLOQUE) du niveau dans un rendu ("mixte" par défaut, "galerie", "structures") → même index
  // que les zones. ⚠️ contrat : place et axe = placePassage (la règle unique du volume, du panneau et de l'emprise),
  // largeur d'une porte = demi-largeur de l'axe le plus proche de cette place (DIR_PASSAGE_M), comblement =
  // comblementPorte ; vue3dObjets.js > _dimAcces dessine les mêmes. Aucun modèle construit sur un niveau sans POI qui
  // bouche (rien de plus à l'ouverture). `sauf` : tags (premier tag du POI) écartés, liste triée ou absente.
  function _indexObstacles(niveau, rendu, sauf) {
    const n = Number.isInteger(niveau) ? niveau : null, r = rendu || "mixte";
    const ecartes = Array.isArray(sauf) && sauf.length ? sauf : null;
    const cle = n + "|" + r + (ecartes ? "|" + ecartes.join(",") : "");
    const sig = _signature(false), c = _cacheObstacles.get(cle);
    if (c && c.sig === sig) return c.index;
    const anneaux = [], sc = _echelle();
    _points().forEach(function (p) {
      const tag = p && Array.isArray(p.tags) ? p.tags[0] : "";
      if (!BLOQUE[tag] || !sc || !_surNiveau(p, n) || (ecartes && ecartes.indexOf(tag) >= 0)) return;
      const pl = placePassage(p, n, r), m = modele(n, r === "mixte");
      if (!pl) return;
      const pp = m ? m.plusProche(pl.x, pl.y, DIR_PASSAGE_M * sc) : null;
      const w = pp ? pp.w : ACCES_DIM.porteDefaut / 2 * sc;
      const cb = ACCES[tag] === "porte" ? comblementPorte(pl.x, pl.y, pl.ang, w, n, r) : null;
      _obstaclesAcces(tag, pl, w, cb, sc).forEach(function (a) { anneaux.push(a); });
    });
    const index = _indexAnneaux(anneaux);
    _cacheObstacles.set(cle, { sig: sig, index: index });
    return index;
  }

  // Obstacles d'un accès (BLOQUE[tag]) à la place `pl` (placePassage : x, y px, axe `ang` rad, `cone`), galerie de
  // demi-largeur `w` px, comblement `cb` ([côté −, côté +] en m, comblementPorte) → contours [[{x, y}]]. Cône :
  // cercle de COTES_CERCLE côtés à pl.cone (sans lui : centré sur la place, de son rayon ; aucun sous CONE_MIN_M).
  // Porte : rectangles de porteEp le long de l'axe, en travers ; fermée, d'un bout de comblement à l'autre (la
  // largeur de la galerie sans comblement) ; ouverte, chaque comblement seul, du cadre à la structure (l'ouverture
  // reste libre). porteDeborde de plus au bout : aucune fente contre la paroi ou la structure. Voiture, outil : leur
  // rectangle au sol, le long de l'axe. Ossuaire : de la paroi (pl.paroi, côté de la normale) à ossuaireEp devant
  // elle, porteDeborde dans la roche ; rien sans paroi de tube (contrat de BLOQUE).
  function _obstaclesAcces(tag, pl, w, cb, sc) {
    const D = ACCES_DIM, genre = BLOQUE[tag], x = pl.x, y = pl.y, ang = pl.ang;
    if (genre === "vehicule" || genre === "outil") {
      const v = genre === "vehicule", ux = Math.cos(ang), uy = Math.sin(ang);
      const a = (v ? D.vehiculeL : D.outilL) / 2 * sc, b = (v ? D.vehiculeW : D.outilW) / 2 * sc;
      const Q = function (s, t) { return { x: x + ux * s - uy * t, y: y + uy * s + ux * t }; };
      return [[Q(-a, -b), Q(a, -b), Q(a, b), Q(-a, b)]];
    }
    if (genre === "ossuaire") {
      if (!pl.paroi) return [];
      const ux = Math.cos(ang), uy = Math.sin(ang), a = D.ossuaireL / 2 * sc, c = pl.paroi;
      const t0 = c * D.porteDeborde * sc, t1 = -c * D.ossuaireEp * sc;
      const Q = function (s, t) { return { x: x + ux * s - uy * t, y: y + uy * s + ux * t }; };
      return [[Q(-a, t0), Q(a, t0), Q(a, t1), Q(-a, t1)]];
    }
    if (genre === "porte" || genre === "porteOuverte") {
      const ux = Math.cos(ang), uy = Math.sin(ang), s = D.porteEp / 2 * sc, deb = D.porteDeborde * sc;
      const g0 = (cb ? cb[0] : 0) * sc, g1 = (cb ? cb[1] : 0) * sc;
      const Q = function (a, b) { return { x: x + ux * a - uy * b, y: y + uy * a + ux * b }; };
      const rect = function (b0, b1) { return [Q(-s, b0), Q(s, b0), Q(s, b1), Q(-s, b1)]; };
      if (genre === "porte") return [rect(-(w + g0 + deb), w + g1 + deb)];
      const out = [];
      if (g0 > 0) out.push(rect(-(w + g0 + deb), -w));
      if (g1 > 0) out.push(rect(w, w + g1 + deb));
      return out;
    }
    const c = pl.cone || { x: x, y: y, R: D.cone }, R = c.R * sc, out = [];
    if (!(c.R >= CONE_MIN_M)) return [];
    for (let k = 0; k < COTES_CERCLE; k++) {
      const a = 2 * Math.PI * k / COTES_CERCLE;
      out.push({ x: c.x + R * Math.cos(a), y: c.y + R * Math.sin(a) });
    }
    return [out];
  }

  // ── Margelles et garde-corps des bouches du sol (MARGELLE ; décision produit) ─────────────────────────────────
  // ⚠️ contrat : une seule règle pour trois passages reliés (pas un accès), seulement autour de la bouche du SOL sur
  // un niveau qui a un niveau relié au-dessous (la règle de vue3dNiveaux.js > _calculerVolumesDuNiveau, `sol`),
  // jamais celle du plafond ; aucune dans le contour d'un sol abaissé qui débouche sur ce niveau (le sol y est déjà
  // ouvert). Genre : "echelons" (jpe, peo : carrée, ouverte côté échelle), "corde" (jps : carrée, fermée),
  // "escalier" (jes, eso : ronde, ouverte côté sortie ; rien en niche, _margelleDe) | null.
  function _genreMargelle(p, n) {
    const J = window.KtaPoiJonction, tag = p && Array.isArray(p.tags) ? p.tags[0] : "";
    if (!J || !Number.isInteger(n) || ACCES[tag] || !J.estJonction(p)) return null;
    const g = J.moyen(tag);
    if (g !== "echelons" && g !== "corde" && g !== "escalier") return null;
    const nv = J.niveaux(p);
    if (nv.indexOf(n) < 0) return null;
    const db = typeof J.debouche === "function" ? J.debouche(p) : null;
    if (db && db.d && db.d.niveau === n) return null;
    return nv.some(function (m) { return m !== n && !_auDessus(m, n); }) ? g : null;
  }
  function _aMargelle(p, n) { return _genreMargelle(p, n) !== null; }

  // ⚠️ contrat : l'ordre des niveaux de la vue 3D (vue3dDeplacement.js > _auDessus) : profondeurs saisies, sinon numéro.
  function _auDessus(a, b) {
    const z = typeof window.getProfondeurNiveau === "function" ? window.getProfondeurNiveau : null;
    const za = z ? z(a) : null, zb = z ? z(b) : null;
    return Number.isFinite(za) && Number.isFinite(zb) && za !== zb ? za > zb : a > b;
  }

  // Segments [x0, y0, x1, y1] (px) → [bool] : coupés par une paroi ou une structure de la règle du pas du rendu
  // (galerie : emprise ; mixte : parois dessinées et structures ; structures : structures).
  function _jugeRendu(n, r, sc) {
    const S = r === "galerie" ? null : _structuresDe(n, sc);
    return function (segs) {
      const t = r === "galerie" ? segmentsBloques(segs, n) : r === "mixte" ? paroisBloquent(segs, n) : [];
      return segs.map(function (s, i) {
        if (t[i]) return true;
        if (!S || !S.n) return false;
        const dx = s[2] - s[0], dy = s[3] - s[1], l = Math.hypot(dx, dy);
        return l > 1e-9 && S.rayon(s[0], s[1], dx / l, dy / l, l) !== null;
      });
    };
  }

  // Margelle d'un POI à sa place (placePassage) → { x, y (px), ang (rad), echelle, cotes, rects } | null.
  // Côtés : 0 = −t (repère des volumes, vue3dObjets.js > _repere), 1 = +s, 2 = +t, 3 = −s. Échelle et ouverture : le
  // premier côté libre (MARGELLE.libre) dans l'ordre 0, 2, 1, 3, aucun : 0 ; `ang` est l'axe tourné d'autant de
  // quarts de tour (la bouche est carrée), l'échelle restant au côté −t du repère tourné (_echellePuits). Pierre sur les
  // trois autres côtés, sauf un côté libre dont aucun voisin ne l'est (bouche au travers d'une galerie trop étroite
  // pour la contourner : la margelle la fermerait, on passe au-dessus du trou comme sans elle). Garde-corps : côté
  // de pierre sur du vide. `cotes[j]` = { pierre, barreaux, libre } (j = 1..3, repère tourné) ; `rects` = pavés de
  // pierre [s0, s1, t0, t1] (m, repère tourné) : le côté +t garde les coins, les côtés ±s s'arrêtent au bord de la
  // bouche côté échelle (l'ouverture a la largeur de la bouche, PASSAGE.puits). Puits à corde : _margelleFermee ;
  // escalier : _margelleRonde. Toutes rendent aussi `polys` (pierre, contours [[s, t]] en m du repère `ang` : ce que
  // lisent l'obstacle, le ruban de l'itinéraire et le dessin), `forme` ("carre" | "rond") et `ep` (m).
  function _margelleDe(p, n, r, sc) {
    const g = _genreMargelle(p, n);
    if (g === "corde") return _margelleFermee(p, n, r, sc);
    if (g === "escalier") return _margelleRonde(p, n, r, sc);
    const pl = placePassage(p, n, r);
    if (!pl) return null;
    const a = PASSAGE.puits / 2, e = ACCES_DIM.margelle, juge = _jugeRendu(n, r, sc);
    // Repère tourné de k quarts de tour : (s, t) m → px.
    const F = function (k) {
      const g = pl.ang + k * Math.PI / 2, c = Math.cos(g), d = Math.sin(g);
      return function (s, t) { return [pl.x + (c * s - d * t) * sc, pl.y + (d * s + c * t) * sc]; };
    };
    const libres = [0, 1, 2, 3].map(function (k) { return _libreDevant(juge, F(k), a); });
    const ech = [0, 2, 1, 3].filter(function (k) { return libres[k]; })[0] || 0;
    const libre = function (j) { return libres[(ech + j) % 4]; };
    const cotes = [null];
    for (let j = 1; j <= 3; j++) cotes.push({ libre: libre(j), pierre: !(libre(j) && !libre(j - 1) && !libre(j + 1)) });
    for (let j = 1; j <= 3; j++) {
      cotes[j].barreaux = cotes[j].pierre && _surVide(juge, F(ech + j), -a - e, [-a, 0, a]);
    }
    const rects = [];
    if (cotes[1].pierre) rects.push([a, a + e, -a, a]);
    if (cotes[3].pierre) rects.push([-a - e, -a, -a, a]);
    if (cotes[2].pierre) rects.push([cotes[3].pierre ? -a - e : -a, cotes[1].pierre ? a + e : a, a, a + e]);
    return { x: pl.x, y: pl.y, ang: pl.ang + ech * Math.PI / 2, echelle: ech, cotes: cotes, rects: rects,
      polys: rects.map(_rectPoly), forme: "carre", ep: e, ferme: false };
  }

  // Pavé [s0, s1, t0, t1] (m) → contour [[s, t]].
  function _rectPoly(q) { return [[q[0], q[2]], [q[1], q[2]], [q[1], q[3]], [q[0], q[3]]]; }

  // Côté de pierre sur du vide (la règle des garde-corps) : `Q` repère du côté (s le long, t vers l'intérieur : la
  // pierre est vers −t), `b` (m, < 0) bord extérieur de la pierre, `bouts` les s (m) d'où partent les rayons de
  // MARGELLE.vide → au moins `large` m libres en travers, à `recul` m devant `b`.
  function _surVide(juge, Q, b, bouts) {
    const M = MARGELLE, f = b - M.recul, n = Math.round(M.large / M.pas);
    const segs = bouts.map(function (s) { return Q(s, b).concat(Q(s, b - M.vide)); });
    for (let i = 1; i <= n; i++) segs.push(Q(0, f).concat(Q(i * M.pas, f)), Q(0, f).concat(Q(-i * M.pas, f)));
    const res = juge(segs), k = bouts.length, large = [0, 0];
    // Largeur libre de chaque côté : le dernier pas avant la première paroi.
    [0, 1].forEach(function (c) {
      for (let i = 1; i <= n && !res[k - 2 + 2 * i + c]; i++) large[c] = i * M.pas;
    });
    return !res.slice(0, k).some(Boolean) && large[0] + large[1] >= M.large - 1e-9;
  }

  // Côté « libre » (on peut se tenir devant la bouche) : trois rayons de MARGELLE.libre sur la largeur d'un corps,
  // depuis le bord de la bouche (t = −a du repère `Q`).
  function _libreDevant(juge, Q, a) {
    const segs = [-0.4, 0, 0.4].map(function (s) { return Q(s, -a).concat(Q(s, -a - MARGELLE.libre)); });
    return !juge(segs).some(Boolean);
  }

  // Puits à corde (jps) : margelle carrée FERMÉE de MARGELLE.ep (décision produit) dans le repère de la place (aucun
  // quart de tour : rien à ouvrir). Côtés 0 = −t, 1 = +s, 2 = +t, 3 = −s ; pierre sur chacun sauf un côté libre dont
  // aucun voisin ne l'est (la règle commune : la bouche au travers d'une galerie trop étroite ne la ferme pas, on passe
  // au-dessus du trou) ; garde-corps sur un côté de pierre sur du vide. Les côtés ±t gardent les coins.
  function _margelleFermee(p, n, r, sc) {
    const pl = placePassage(p, n, r);
    if (!pl) return null;
    const a = PASSAGE.puits / 2, e = MARGELLE.ep, juge = _jugeRendu(n, r, sc);
    const F = function (k) {
      const g = pl.ang + k * Math.PI / 2, c = Math.cos(g), d = Math.sin(g);
      return function (s, t) { return [pl.x + (c * s - d * t) * sc, pl.y + (d * s + c * t) * sc]; };
    };
    const libres = [0, 1, 2, 3].map(function (k) { return _libreDevant(juge, F(k), a); });
    const cotes = [0, 1, 2, 3].map(function (k) {
      const pierre = !(libres[k] && !libres[(k + 3) % 4] && !libres[(k + 1) % 4]);
      return { libre: libres[k], pierre: pierre, barreaux: pierre && _surVide(juge, F(k), -a - e, [-a, 0, a]) };
    });
    const P = function (k) { return cotes[k].pierre; }, rects = [];
    const s0 = P(3) ? -a - e : -a, s1 = P(1) ? a + e : a;
    if (P(0)) rects.push([s0, s1, -a - e, -a]);
    if (P(2)) rects.push([s0, s1, a, a + e]);
    if (P(1)) rects.push([a, a + e, -a, a]);
    if (P(3)) rects.push([-a - e, -a, -a, a]);
    return { x: pl.x, y: pl.y, ang: pl.ang, echelle: null, cotes: cotes, rects: rects, polys: rects.map(_rectPoly),
      forme: "carre", ep: e, ferme: true };
  }

  // Escalier (jes, eso) : margelle RONDE de MARGELLE.ep autour de la bouche du sol (contourCage), ouverte du côté où
  // l'on sort de la vis — le palier du niveau, côté −s du repère du volume (vue3d.js > COLIMACON : angle 0 = −s ;
  // ang = axe + demi-tour quand l'entrée est du côté +ang, comme vue3dNiveaux.js > _calculerVolumesDuNiveau). Rien
  // en niche latérale (pl.niche), dans une niche creusée dans la roche (_nicheRoche) ni à ciel ouvert : pas de vide
  // autour. Quarts (repère du volume, angle φ depuis +s) : 0 = la sortie (φ = π), puis 1, 2, 3 tous les quarts de
  // tour ; chacun jugé comme un côté de puits (libre, pierre, garde-corps). Ouverture de la largeur d'une bouche de
  // puits au bord de la bouche (demi-angle `ouverture`) ; les quarts 1 et 3 vont jusqu'à elle.
  function _margelleRonde(p, n, r, sc) {
    const pl = placePassage(p, n, r);
    if (!pl || pl.niche || pl.aCiel) return null;
    if (r !== "structures") {
      const m = modele(n, r === "mixte");
      if (m && m.creuses && m.creuses.has(_clePoi(p))) return null;
    }
    const R0 = PASSAGE.escalier[0] / 2, e = MARGELLE.ep, juge = _jugeRendu(n, r, sc);
    const ang = pl.ang + (pl.entree === 1 ? Math.PI : 0), ca = Math.cos(ang), sa = Math.sin(ang);
    const px = function (s, t) { return [pl.x + (ca * s - sa * t) * sc, pl.y + (sa * s + ca * t) * sc]; };
    // Repère d'un côté vu de l'extérieur : φ = direction vers l'extérieur, s le long, t = −(distance au centre).
    const F = function (phi) {
      const u = [Math.cos(phi), Math.sin(phi)], w = [-Math.sin(phi), Math.cos(phi)];
      return function (s, t) { return px(w[0] * s - u[0] * t, w[1] * s - u[1] * t); };
    };
    const phi = function (j) { return Math.PI + j * Math.PI / 2; };
    const libres = [0, 1, 2, 3].map(function (j) { return _libreDevant(juge, F(phi(j)), R0); });
    const cotes = [null];
    for (let j = 1; j <= 3; j++) {
      const pierre = !(libres[j] && !libres[j - 1] && !libres[(j + 1) % 4]);
      const h = (R0 + e) * Math.SQRT1_2;
      cotes.push({ libre: libres[j], pierre: pierre,
        barreaux: pierre && _surVide(juge, F(phi(j)), -(R0 + e), [-h, 0, h]) });
    }
    const ouv = Math.asin(Math.min(0.95, PASSAGE.puits / 2 / R0)), q = Math.PI / 4;
    const bornes = [null, [phi(0) + ouv, phi(1) + q], [phi(2) - q, phi(2) + q],
      [phi(3) - q, phi(0) + 2 * Math.PI - ouv]];
    const arcs = [], polys = [];
    for (let j = 1; j <= 3; j++) {
      if (!cotes[j].pierre) continue;
      const a0 = bornes[j][0], a1 = bornes[j][1], k = Math.max(1, Math.ceil((a1 - a0) / MARGELLE.arc - 1e-9));
      arcs.push({ cote: j, a0: a0, a1: a1, n: k });
      for (let i = 0; i < k; i++) {
        const u = a0 + (a1 - a0) * i / k, v = a0 + (a1 - a0) * (i + 1) / k, r1 = R0 + e;
        polys.push([[R0 * Math.cos(u), R0 * Math.sin(u)], [r1 * Math.cos(u), r1 * Math.sin(u)],
          [r1 * Math.cos(v), r1 * Math.sin(v)], [R0 * Math.cos(v), R0 * Math.sin(v)]]);
      }
    }
    return { x: pl.x, y: pl.y, ang: ang, echelle: null, cotes: cotes, polys: polys, arcs: arcs, forme: "rond",
      ep: e, rayon: R0, ouverture: ouv, ferme: false };
  }

  // Margelles du niveau dans un rendu → { liste: Map(POI → margelle), index (contours, _indexAnneaux) }, refaites
  // quand les données changent (_signature).
  function _margelles(niveau, rendu) {
    const n = Number.isInteger(niveau) ? niveau : null, r = rendu || "mixte", cle = n + "|" + r;
    const sig = _signature(false), c = _cacheMargelles.get(cle);
    if (c && c.sig === sig) return c;
    const liste = new Map(), anneaux = [], sc = _echelle();
    if (sc && n !== null) {
      _points().forEach(function (p) {
        if (!_aMargelle(p, n)) return;
        const m = _margelleDe(p, n, r, sc);
        if (!m) return;
        liste.set(p, m);
        const ux = Math.cos(m.ang), uy = Math.sin(m.ang);
        const Q = function (s, t) { return { x: m.x + (ux * s - uy * t) * sc, y: m.y + (uy * s + ux * t) * sc }; };
        m.polys.forEach(function (q) { anneaux.push(q.map(function (z) { return Q(z[0], z[1]); })); });
      });
    }
    const o = { sig: sig, liste: liste, index: _indexAnneaux(anneaux) };
    _cacheMargelles.set(cle, o);
    return o;
  }

  // Margelle de la bouche du sol du passage `p` (puits à échelons, puits à corde, escalier) au niveau donné dans un
  // rendu (_margelleDe) | null. Lue par la 3D (dessin, axe de l'échelle : vue3dNiveaux.js >
  // _calculerVolumesDuNiveau, _puitsOuvertsSous ; ruban de l'itinéraire : vue3dObjets.js > _volumesItiAcces).
  function margellePuits(p, niveau, rendu) {
    if (!p || !_aMargelle(p, Number.isInteger(niveau) ? niveau : null)) return null;
    return _margelles(niveau, rendu).liste.get(p) || null;
  }

  // Structures du niveau pour le comblement des cavages, refaites quand les données changent (_signature).
  function _structuresDe(niveau, sc) {
    const cle = Number.isInteger(niveau) ? niveau : null, sig = _signature(false), c = _cacheStructures.get(cle);
    if (c && c.sig === sig) return c.S;
    const S = _indexStructures(cle, sc);
    _cacheStructures.set(cle, { sig: sig, S: S });
    return S;
  }

  // Comblement d'une porte de cavage posée en (x, y) px sur l'axe `ang` (rad), demi-largeur `w` px, dans un rendu →
  // [côté −, côté +] (m) : de chaque côté, distance du cadre (à w de l'axe) au premier bord de structure du niveau
  // croisé dans le plan de la porte (S.rayon, parti de l'axe : une structure qui empiète sur la porte donne 0), au
  // plus COMBLE_MAX_M ; 0 sans structure à portée. Côtés − / + = sens de la normale (−sin ang, cos ang), celui du
  // repère des volumes (vue3dObjets.js > _repere). ⚠️ contrat (décision produit) : rendu galerie = [0, 0] (aucune
  // structure n'y est dessinée, les parois du tube bordent la porte).
  function comblementPorte(x, y, ang, w, niveau, rendu) {
    const sc = _echelle();
    if (!sc || rendu === "galerie" || !(w >= 0)) return [0, 0];
    const S = _structuresDe(niveau, sc);
    if (!S.n) return [0, 0];
    const nx = -Math.sin(ang), ny = Math.cos(ang), L = w + COMBLE_MAX_M * sc;
    return [-1, 1].map(function (sgn) {
      const d = S.rayon(x, y, nx * sgn, ny * sgn, L), g = d === null ? 0 : (d - w) / sc;
      return g >= COMBLE_MIN_M ? +g.toFixed(3) : 0;
    });
  }

  // Demi-emprise (m) d'un accès en travers de la galerie, pour _placeVolume : il est ramené au plus à w − demi de
  // l'axe. Porte : sur l'axe (elle barre toute la largeur) ; puits comblé : son cône.
  function _demiAcces(tag) {
    const D = ACCES_DIM, f = ACCES[tag];
    if (f === "porte" || f === "chatiere") return Infinity;
    if (PAROI[f]) return 0;
    if (f === "vehicule") return D.vehiculeW / 2;
    if (f === "outil") return D.outilW / 2;
    if (f === "bassin") return D.bassin / 2 + D.margelle;
    if (f === "rond") return Math.max(D.rond / 2, BLOQUE[tag] ? D.cone : 0);
    const t = f === "escalier" ? PASSAGE.escalier[1] / 2 : PASSAGE.puits / 2;
    return BLOQUE[tag] ? Math.max(t, D.cone) : t;
  }

  function _coupeAnneau(a, x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0;
    for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
      const p = a[j], q = a[i], ex = q.x - p.x, ey = q.y - p.y, d = dx * ey - dy * ex;
      if (Math.abs(d) < 1e-12) continue;
      const rx = p.x - x0, ry = p.y - y0, t = (rx * ey - ry * ex) / d, u = (rx * dy - ry * dx) / d;
      if (t > 1e-9 && t <= 1 && u >= 0 && u <= 1) return true;
    }
    return false;
  }

  // ── Mode mixte : structures proches de l'axe ──────────────────────────────────────────────────────

  // Structures du niveau (bords des contours, segments des lignes) en grille → proche(x, y) : une structure est à
  // moins de SEUIL_CHAMBRE_M, ou le point est dans un contour fermé.
  function _indexStructures(niveau, sc) {
    const segs = [], polys = [], g = new Grille(CASE_M * sc), gp = new Grille(CASE_M * sc);
    _structures().forEach(function (s) {
      // Un arc de soutènement enjambe la galerie, il n'en fait pas une chambre.
      if (!s || !Array.isArray(s.points) || s.type === "arc" || !_surNiveau(s, niveau)) return;
      const pts = s.points.filter(function (p) { return p && Number.isFinite(p.x) && Number.isFinite(p.y); });
      if (!pts.length) return;
      const ligne = _estLigne(s.type), n = pts.length;
      const fin = ligne || n < 3 ? Math.max(1, n - 1) : n;
      for (let i = 0; i < fin; i++) {
        const p = pts[i], q = pts[Math.min((i + 1) % n, n - 1)];
        segs.push([p.x, p.y, q.x, q.y]);
        g.poser(segs.length - 1, Math.min(p.x, q.x), Math.min(p.y, q.y), Math.max(p.x, q.x), Math.max(p.y, q.y));
      }
      if (ligne || n < 3) return;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      pts.forEach(function (p) {
        x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
      });
      polys.push(pts);
      gp.poser(polys.length - 1, x0, y0, x1, y1);
    });
    const seuil = SEUIL_CHAMBRE_M * sc;
    // Une structure à moins de r (px) de (x, y), ou (x, y) dans un contour fermé ?
    // Cases lues une à une (sans Grille.pres, qui dédoublonne dans un Set) : appelé des dizaines de milliers de
    // fois à la construction, et un segment vu deux fois ne change pas la réponse.
    const pres = function (x, y, r) {
      if (!segs.length) return false;
      const c = g.c, r2 = r * r;
      for (let gx = Math.floor((x - r) / c); gx <= Math.floor((x + r) / c); gx++) {
        for (let gy = Math.floor((y - r) / c); gy <= Math.floor((y + r) / c); gy++) {
          const l = g.m.get(_cle(gx, gy));
          if (!l) continue;
          for (let i = 0; i < l.length; i++) {
            const s = segs[l[i]], dx = s[2] - s[0], dy = s[3] - s[1], q = dx * dx + dy * dy;
            const t = q ? Math.max(0, Math.min(1, ((x - s[0]) * dx + (y - s[1]) * dy) / q)) : 0;
            const ex = s[0] + t * dx - x, ey = s[1] + t * dy - y;
            if (ex * ex + ey * ey <= r2) return true;
          }
        }
      }
      const lp = gp.case(x, y);
      for (let i = 0; i < lp.length; i++) { if (_dansAnneau(polys[lp[i]], x, y)) return true; }
      return false;
    };
    return {
      n: segs.length,
      // Aucune structure dans les cases autour du rectangle (px), marge `r` (px) comprise : rien à échantillonner.
      aucuneAutour: function (x0, y0, x1, y1, r) {
        const c = g.c;
        for (let gx = Math.floor((x0 - r) / c); gx <= Math.floor((x1 + r) / c); gx++) {
          for (let gy = Math.floor((y0 - r) / c); gy <= Math.floor((y1 + r) / c); gy++) {
            if (g.m.has(_cle(gx, gy)) || gp.m.has(_cle(gx, gy))) return false;
          }
        }
        return true;
      },
      pres: pres,
      proche: function (x, y) { return pres(x, y, seuil); },
      // Distance (px) de (x, y) au premier bord de structure croisé dans la direction (ux, uy), au plus L ; null
      // sinon. Bords = ceux que juge la règle du pas (contours fermés, segments des lignes : l'axe d'un front).
      rayon: function (x, y, ux, uy, L) {
        const x1 = x + ux * L, y1 = y + uy * L, c = g.c;
        let best = null;
        for (let gx = Math.floor(Math.min(x, x1) / c); gx <= Math.floor(Math.max(x, x1) / c); gx++) {
          for (let gy = Math.floor(Math.min(y, y1) / c); gy <= Math.floor(Math.max(y, y1) / c); gy++) {
            const l = g.m.get(_cle(gx, gy));
            if (!l) continue;
            for (let i = 0; i < l.length; i++) {
              const s = segs[l[i]], ex = s[2] - s[0], ey = s[3] - s[1], dx = x1 - x, dy = y1 - y;
              const d = dx * ey - dy * ex;
              if (Math.abs(d) < 1e-12) continue;
              const rx = s[0] - x, ry = s[1] - y, t = (rx * ey - ry * ex) / d, u = (rx * dy - ry * dx) / d;
              if (t >= 0 && t <= 1 && u >= 0 && u <= 1 && (best === null || t < best)) best = t;
            }
          }
        }
        return best === null ? null : best * L;
      }
    };
  }

  // Côtés d'un échantillon de l'arête r (point (x, y) de l'axe) : [côté +, côté −] ouverts ? Côté + = du côté de la
  // normale (−dy, dx) de a vers b, celui des pièces (_construire) et des coins `cote` +1 du joint quand r part de v.
  function _cotesOuverts(S, r, x, y, sc) {
    const nx = -(r.by - r.ay) / r.l, ny = (r.bx - r.ax) / r.l, d = r.w + COTE_MARGE_M * sc;
    const rs = Math.max(0.1 * sc, SEUIL_CHAMBRE_M * sc - r.w);
    return [S.pres(x + nx * d, y + ny * d, rs), S.pres(x - nx * d, y - ny * d, rs)];
  }

  // Classe chaque arête en morceaux de tube et de chambre → r.tubes = [[t0, t1, ouvertDebut, ouvertFin]] (t le long
  // de l'arête, de a vers b) et, par échantillon, ses côtés ouverts (e.cotes) ; rend les nœuds en chambre (aucun
  // joint n'y est construit). Échantillons tous les PAS_CHAMBRE_M : un échantillon est en chambre si ses DEUX côtés
  // sont ouverts (_cotesOuverts ; une structure dans l'axe ouvre les deux) ; un nœud l'est si l'échantillon d'une
  // de ses arêtes, à lui ou voisin, l'est ; autour d'un nœud en chambre, les tubes s'arrêtent à la plus grande
  // demi-largeur + RECUL_CHAMBRE_M (sinon la paroi d'une branche fermerait l'entrée d'une autre) ; un tube trop
  // court sans joint devient chambre.
  function _chambres(noeuds, aretes, incid, S, sc) {
    const nc = noeuds.map(function () { return false; });
    const portee = SEUIL_CHAMBRE_M * sc + COTE_MARGE_M * sc;
    const ech = aretes.map(function (r) {
      const n = Math.max(1, Math.ceil(r.l / (PAS_CHAMBRE_M * sc))), brut = [], cotes = [];
      const loin = S.aucuneAutour(Math.min(r.ax, r.bx), Math.min(r.ay, r.by), Math.max(r.ax, r.bx),
        Math.max(r.ay, r.by), portee);
      for (let i = 0; i <= n; i++) {
        const x = r.ax + (r.bx - r.ax) * i / n, y = r.ay + (r.by - r.ay) * i / n;
        // Rien à moins de la portée des deux tests de côté : les deux fermés sans les faire.
        const c = !loin && S.pres(x, y, portee) ? _cotesOuverts(S, r, x, y, sc) : [false, false];
        cotes.push(c);
        brut.push(c[0] && c[1]);
      }
      return { n: n, brut: brut, cotes: cotes };
    });
    aretes.forEach(function (r, k) {
      const e = ech[k];
      if (e.brut[0]) nc[r.a] = true;
      if (e.brut[e.n]) nc[r.b] = true;
      if (e.n < 2) return;
      if (e.brut[1]) nc[r.a] = true;
      if (e.brut[e.n - 1]) nc[r.b] = true;
    });
    const demi = noeuds.map(function (n, v) {
      return incid[v].reduce(function (m, i) { return Math.max(m, aretes[i].w); }, 0) + RECUL_CHAMBRE_M * sc;
    });
    aretes.forEach(function (r, k) {
      const e = ech[k], s = e.brut.slice();
      s[0] = nc[r.a]; s[e.n] = nc[r.b];
      for (let i = 0; i <= e.n; i++) {
        const d = r.l * i / e.n;
        if ((nc[r.a] && d <= demi[r.a]) || (nc[r.b] && r.l - d <= demi[r.b])) s[i] = true;
      }
      // Tubes trop courts sans joint (entre deux chambres, ou chambre et bout libre) : ouverts.
      for (let i = 0; i <= e.n;) {
        if (s[i]) { i++; continue; }
        let j = i;
        while (j + 1 <= e.n && !s[j + 1]) j++;
        const joint = (i === 0 && incid[r.a].length >= 2) || (j === e.n && incid[r.b].length >= 2);
        const chambreAutour = i > 0 || j < e.n;
        if (chambreAutour && !joint && (j - i) / e.n * r.l < TUBE_MIN_M * sc) {
          for (let q = i; q <= j; q++) s[q] = true;
          if (i === 0) nc[r.a] = true;
          if (j === e.n) nc[r.b] = true;
        }
        i = j + 1;
      }
      e.s = s;
    });
    // Coupe entre un échantillon de chambre et un de tube : au seuil exact si la proximité brute change entre eux
    // (dichotomie), sinon sur l'échantillon de tube (recul, tube court : le tube est raccourci, jamais allongé).
    const coupe = function (r, e, iCh, iTu) {
      const tCh = iCh / e.n, tTu = iTu / e.n;
      if (!e.brut[iCh] || e.brut[iTu]) return tTu;
      let a = tCh, b = tTu;
      for (let k = 0; k < 6; k++) {
        const m = (a + b) / 2;
        const c = _cotesOuverts(S, r, r.ax + (r.bx - r.ax) * m, r.ay + (r.by - r.ay) * m, sc);
        if (c[0] && c[1]) a = m; else b = m;
      }
      return b;
    };
    aretes.forEach(function (r, k) {
      const e = ech[k], s = e.s, tubes = [];
      for (let i = 0; i <= e.n;) {
        if (s[i]) { i++; continue; }
        let j = i;
        while (j + 1 <= e.n && !s[j + 1]) j++;
        const t0 = i === 0 ? 0 : coupe(r, e, i - 1, i), t1 = j === e.n ? 1 : coupe(r, e, j + 1, j);
        if ((t1 - t0) * r.l > 1e-6 * sc) tubes.push([t0, t1, i > 0, j < e.n]);
        i = j + 1;
      }
      r.tubes = tubes;
      r.ech = { n: e.n, cotes: e.cotes };
    });
    return nc;
  }

  // Longueur (px) du pan de retour partant de (x, y) dans la direction (ux, uy) : jusqu'au premier bord de structure
  // du niveau (S.rayon : les bords que juge la règle du pas des structures, types perso compris, donc on bute là où
  // le pan s'arrête), ou null si aucun n'est à moins de RETOUR_MAX_M.
  // 🩸 Pas de ktaSegmentsBloquesParStructure ici : chaque appel relit ses sources et ses exclusions, et ne dit que
  // oui / non ; des milliers d'appels (pas de 10 cm, dichotomie) portaient le modèle d'un plan dense à 2 s sous
  // émulation téléphone. S.rayon donne le premier bord croisé en un appel.
  function _retour(S, x, y, ux, uy, sc) {
    return S.rayon(x, y, ux, uy, RETOUR_MAX_M * sc);
  }

  // Morceau de tube u = [t0, t1, ouvertDebut, ouvertFin] de l'arête r découpé là où un côté s'ouvre ou se ferme →
  // { morceaux: [[ta, tb, ouvert+, ouvert−, ouvertDebut, ouvertFin]], retours: [[x0, y0, x1, y1, ta]] } (px).
  // ⚠️ contrat : un côté ouvert ne commence (ne finit) que là où un pan perpendiculaire de RETOUR_MAX_M au plus
  // touche la structure : le pan relie la paroi gardée à la structure, ni fente ni bout de paroi orphelin. Un
  // côté dont aucun pan ne touche la structure reste fermé. Au bout du morceau (chambre, nœud), pas de pan : le
  // tube s'y ouvre déjà ou le joint prend le relais.
  function _cotesDuTube(r, u, S, sc) {
    const n = r.ech.n, ux = (r.bx - r.ax) / r.l, uy = (r.by - r.ay) / r.l, nx = -uy, ny = ux;
    const pasT = RETOUR_PAS_M * sc / r.l, eps = 1e-9;
    const retours = [], intervalles = [[], []];
    [1, -1].forEach(function (sgn, c) {
      const ox = nx * sgn, oy = ny * sgn;
      const bord = function (t) { return [r.ax + (r.bx - r.ax) * t + ox * r.w, r.ay + (r.by - r.ay) * t + oy * r.w]; };
      const touche = function (t) { const p = bord(t); return _retour(S, p[0], p[1], ox, oy, sc); };
      for (let i = 0; i <= n;) {
        const ti = i / n;
        if (!r.ech.cotes[i][c] || ti < u[0] - 0.5 / n || ti > u[1] + 0.5 / n) { i++; continue; }
        let j = i;
        while (j + 1 <= n && r.ech.cotes[j + 1][c] && (j + 1) / n <= u[1] + 0.5 / n) j++;
        let ta = Math.max(u[0], (i - 0.5) / n), tb = Math.min(u[1], (j + 0.5) / n);
        i = j + 1;
        let la = null, lb = null;
        if (ta > u[0] + eps) {
          for (; ta < tb; ta += pasT) { la = touche(ta); if (la !== null) break; }
          if (la === null) continue;
        }
        if (tb < u[1] - eps) {
          for (; tb > ta; tb -= pasT) { lb = touche(tb); if (lb !== null) break; }
          if (lb === null) continue;
        }
        if (tb - ta < eps) continue;
        [[ta, la], [tb, lb]].forEach(function (q) {
          if (q[1] === null) return;
          const p = bord(q[0]);
          retours.push([p[0], p[1], p[0] + ox * q[1], p[1] + oy * q[1], q[0]]);
        });
        intervalles[c].push([ta, tb]);
      }
    });
    const coupes = [u[0], u[1]];
    intervalles.forEach(function (l) { l.forEach(function (iv) { coupes.push(iv[0], iv[1]); }); });
    coupes.sort(function (a, b) { return a - b; });
    const dans = function (l, t) { return l.some(function (iv) { return t > iv[0] && t < iv[1]; }); };
    const morceaux = [];
    for (let k = 0; k + 1 < coupes.length; k++) {
      const ta = coupes[k], tb = coupes[k + 1];
      if ((tb - ta) * r.l < 1e-3 * sc) continue;
      const tm = (ta + tb) / 2;
      morceaux.push([ta, tb, dans(intervalles[0], tm), dans(intervalles[1], tm),
        ta <= u[0] + eps && u[2], tb >= u[1] - eps && u[3]]);
    }
    return { morceaux: morceaux, retours: retours };
  }

  // Bords ouverts d'une pièce : ceux dont le milieu est l'un des points `milieux` (px) → indices dans p.ouverts.
  function _marquerOuverts(p, milieux) {
    if (!milieux.length) return;
    p.ouverts = p.ouverts || [];
    for (let k = 0; k < p.pts.length; k++) {
      const a = p.pts[k], b = p.pts[(k + 1) % p.pts.length], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      if (milieux.some(function (c) { return Math.hypot(c[0] - mx, c[1] - my) < 1e-3; })) p.ouverts.push(k);
    }
  }

  // ── Passages entre niveaux ───────────────────────────────────────────────────────────────────────

  // Deux pièces convexes de sens positif se recouvrent-elles de plus de `tol` px (axes séparateurs) ?
  function _chevauche(P, Q, tol) {
    if (P.x1 <= Q.x0 + tol || Q.x1 <= P.x0 + tol || P.y1 <= Q.y0 + tol || Q.y1 <= P.y0 + tol) return false;
    const separe = function (A, B) {
      for (let i = 0, j = A.length - 1; i < A.length; j = i++) {
        const ex = A[i][0] - A[j][0], ey = A[i][1] - A[j][1], l = Math.hypot(ex, ey);
        if (l < 1e-9) continue;
        // Intérieur à gauche du bord : B tout entier à sa droite (à `tol` près) = séparés.
        let max = -Infinity;
        for (let k = 0; k < B.length; k++) {
          max = Math.max(max, (ex * (B[k][1] - A[j][1]) - ey * (B[k][0] - A[j][0])) / l);
        }
        if (max <= tol) return true;
      }
      return false;
    };
    return !separe(P.pts, Q.pts) && !separe(Q.pts, P.pts);
  }

  // Point de départ du volume de passage de p au niveau donné → { x, y, raccord } (px) | null s'il n'y passe pas :
  // le raccord validé de ce niveau (celui du niveau du POI compris), sinon son point précis (poiPrecis.js > centre :
  // jamais pour un passage entre niveaux), sinon le POI lui-même.
  function _departPassage(p, niveau) {
    const J = window.KtaPoiJonction;
    if (!J || !p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
    if (niveau !== null && niveau !== undefined && J.estJonction(p)) {
      if (J.niveaux(p).indexOf(niveau) < 0) return null;
      const a = J.accroches(p).filter(function (q) { return q.level === niveau; })[0];
      return a ? { x: a.x, y: a.y, raccord: true } : { x: p.x, y: p.y, raccord: false };
    }
    if (!_surNiveau(p, niveau)) return null;
    const c = window.KtaPoiPrecis ? window.KtaPoiPrecis.centre(p) : null;
    return c ? { x: c.x, y: c.y, raccord: false } : { x: p.x, y: p.y, raccord: false };
  }

  // Demi-largeur (m) d'une emprise de passage en travers de la galerie, cadre doré compris.
  function _demiTravers(tag) {
    if (ACCES[tag]) return _demiAcces(tag);
    const J = window.KtaPoiJonction, moyen = J && J.moyen(tag);
    const t = moyen === "escalier" ? PASSAGE.escalier[1] : moyen ? PASSAGE.puits : PASSAGE.aeration;
    return t / 2 + PASSAGE.marge + PASSAGE.cadre;
  }

  // Bord de pièce le plus proche de (x, y) à moins de R px → { d, x, y, i } | null ; `liste` = indices de pièces.
  function _bordProche(pieces, liste, x, y, R) {
    let best = null;
    liste.forEach(function (i) {
      const q = _bordLePlusProche(pieces[i], x, y);
      if (q && q.d <= R && (!best || q.d < best.d)) best = { d: q.d, x: q.x, y: q.y, i: i };
    });
    return best;
  }

  // Du bord atteint (_bordProche) à l'axe : celui de la même pièce (tube), sinon l'axe le plus proche du bord (joint,
  // passage) → { x, y, w (demi-largeur, px) }. C : { pieces, aretes, plusProche }.
  function _axeDuBord(C, best, R) {
    const P = C.pieces[best.i];
    if (P.genre === "tube" && C.aretes[P.arete]) {
      const r = C.aretes[P.arete], dx = r.bx - r.ax, dy = r.by - r.ay, l2 = dx * dx + dy * dy;
      let t = l2 ? ((best.x - r.ax) * dx + (best.y - r.ay) * dy) / l2 : 0;
      t = Math.max(P.t0 || 0, Math.min(P.t1 === undefined ? 1 : P.t1, t));
      return { x: r.ax + t * dx, y: r.ay + t * dy, w: r.w };
    }
    const pp = C.plusProche(best.x, best.y, R);
    return pp ? { x: pp.x, y: pp.y, w: pp.w } : { x: best.x, y: best.y, w: 0 };
  }

  // ⚠️ contrat : place (px) et axe (rad) d'un volume de passage, LA règle de la vue 3D (volume, cadre doré, panneau,
  // 🪜 : vue3dNiveaux.js > _volumesDuNiveau, _passages, via placePassage) et de son emprise (_emprisesPassages). Un raccord
  // validé du niveau est pris au point exact (un escalier dans un tube : en niche à cette place, _nicheAuRaccord).
  // Sinon le POI (souvent posé à côté de l'axe pour la lecture en 2D) : en
  // mode galerie, ou dans un tube du mixte (hors chambre, comme son panneau), à moins de PROCHE_M d'un axe, le volume
  // est posé dans le tube du côté du POI, son emprise (`demi` m en travers) gardée entre les parois (au plus w − demi
  // de l'axe ; sur l'axe si le tube est plus étroit) ; `contre` (bassin, pe) : contre la paroi du côté du POI, à
  // w − demi de l'axe même au-delà du POI (margelle tangente à la paroi) ; galerie trop étroite pour laisser
  // ACCES_DIM.bassinLibre entre la margelle et la paroi d'en face : enfoncé dans SA paroi d'autant (centre à
  // bassinLibre + demi − w de l'axe), centre jamais de l'autre côté de l'axe, sans niche ; `contre` = "puits" (puits à
  // échelons ou à corde relié, jpe / peo / jps entre niveaux : sa margelle, margellePuits, laisse le passage) :
  // tangent à la paroi du côté du POI (w − demi de l'axe, sur l'axe si le tube est plus étroit), jamais enfoncé ;
  // POI sur l'axe (à 1 cm près)
  // à gauche du sens du tracé ; sur chacun de ses niveaux (le conduit reste d'aplomb ; un puits de surface d'un seul
  // niveau n'a pas de margelle et garde la règle commune). Hors de l'emprise, la
  // galerie est d'abord gagnée par le trajet de versGalerie (jamais à travers la roche vers une autre). 🩸 Sinon un POI dans la roche dessinait son puits
  // derrière la paroi, bouche hors du sol dessiné : invisible. 🩸 Près d'un carrefour, la galerie retenue est celle
  // dont l'emprise est la plus près du POI, pas forcément celle voulue : seul un raccord validé du niveau tranche.
  // Rendu structures, chambre, rien à PROCHE_M : le point tel quel. L'axe (DIR_PASSAGE_M) est lu à la place finale,
  // avec le côté d'entrée (_entree). `niche` (escalier : jes, eso, esf ; décision produit, jamais en plein milieu de
  // la galerie) : cage en niche latérale (_niche), sauf POI au bout d'un cul-de-sac ou au-delà (_auFond : cage dans
  // l'axe vers le fond, règle ci-dessus). `paroi` (PAROI) : sur la paroi du côté du POI (_surParoi).
  // `cone` (pc, psf, fontis) : dans un tube, la place porte aussi celle du cône d'éboulis (_coneDans) ; ailleurs,
  // aucune (cône centré sur la place, de son rayon : rien ne change en chambre, en structures ni sans axe).
  // C : { sc, pieces, aretes, plusProche, pres(x0, y0, x1, y1) → indices, tubes (bool), enChambre, tubeAu }.
  function _placeVolume(x, y, demi, C, contre, niche, cone, paroi) {
    const sc = C.sc, R = PROCHE_M * sc;
    const axeA = function (px, py, pl) {
      const pp = C.plusProche(px, py, DIR_PASSAGE_M * sc), r = pp ? C.aretes[pp.arete] : null;
      pl.ang = r ? Math.atan2(r.by - r.ay, r.bx - r.ax) : 0;
      pl.entree = r ? _entree(C.aretes, pp, sc) : 0;
      return pl;
    };
    const brut = axeA(x, y, { x: x, y: y, ramene: false });
    if (!C.tubes) return brut;
    const pp = C.plusProche(x, y, R);
    if (!pp || C.enChambre(x, y) || !C.tubeAu(pp.arete, pp.t)) return brut;
    // Les emprises de passage elles-mêmes ne comptent pas : le volume se pose dans la galerie, pas dans une niche.
    const liste = C.pres(x - R, y - R, x + R, y + R).filter(function (i) { return !_estPassage(C.pieces[i]); });
    let axe;
    if (liste.some(function (i) { return dansPiece(C.pieces[i], x, y, 1e-6); })) {
      axe = { x: pp.x, y: pp.y, w: pp.w };
    } else {
      const best = _bordProche(C.pieces, liste, x, y, R);
      if (!best) return brut;
      axe = _axeDuBord(C, best, R);
    }
    if (niche && !_auFond(C, pp)) return _niche(C, axe, x, y) || brut;
    if (paroi) return _surParoi(C, axe, x, y) || brut;
    let dx = x - axe.x, dy = y - axe.y, d = Math.hypot(dx, dy);
    if (contre === "puits" && d < 0.01 * sc) {
      // Puits à échelons, POI sur l'axe : à gauche du sens du tracé (la règle de _niche).
      const q = C.plusProche(axe.x, axe.y, DIR_PASSAGE_M * sc), r = q ? C.aretes[q.arete] : null;
      if (r && r.l) { dx = (r.by - r.ay) / r.l * sc; dy = -(r.bx - r.ax) / r.l * sc; d = sc; }
    }
    // Puits : tangent à la paroi, jamais enfoncé (sa bouche et son cadre restent dans le tube).
    const off = contre === "puits" ? Math.max(0, axe.w - demi * sc)
      : contre ? Math.max(axe.w - demi * sc, (ACCES_DIM.bassinLibre + demi) * sc - axe.w) : axe.w - demi * sc;
    const k = d <= 1e-9 ? 0 : contre ? off / d : Math.min(d, Math.max(0, off)) / d;
    const nx = axe.x + dx * k, ny = axe.y + dy * k;
    const pl = Math.hypot(nx - x, ny - y) < 1e-6 ? brut : axeA(nx, ny, { x: nx, y: ny, ramene: true });
    if (cone) pl.cone = _coneDans(C, axe, x, y, pl);
    return pl;
  }

  // Cône d'éboulis d'un puits comblé dont la bouche est à `pl`, dans le tube de `axe` ({ x, y, w } : point de l'axe
  // et demi-largeur, px), POI en (x, y) → { x, y (px), R (m) }. ⚠️ contrat (décision produit) : le cône ne ferme
  // jamais la galerie, il laisse ACCES_DIM.bassinLibre (un corps) plus CONE_JEU_M jusqu'à la paroi d'en face. Sous
  // la bouche si elle le laisse déjà ; sinon poussé vers la paroi du côté du POI juste assez, enfoncé dans SA paroi
  // (la roche en cache une part : il se couche contre elle, gardant sa taille), centre au plus sur la paroi ; plus
  // étroit encore (moins de 1,8 m), rayon réduit pour garder le passage, aucun sous CONE_MIN_M (moins de 0,95 m).
  // POI sur l'axe (à 1 cm près) : à gauche du sens du tracé (la règle de _niche). La bouche ne bouge pas.
  function _coneDans(C, axe, x, y, pl) {
    const sc = C.sc, L = ACCES_DIM.bassinLibre + CONE_JEU_M, w = axe.w / sc;
    let ux = x - axe.x, uy = y - axe.y, d = Math.hypot(ux, uy);
    if (d < 0.01 * sc) {
      const pp = C.plusProche(axe.x, axe.y, DIR_PASSAGE_M * sc), r = pp ? C.aretes[pp.arete] : null;
      if (!r || !r.l) return { x: pl.x, y: pl.y, R: ACCES_DIM.cone };
      ux = (r.by - r.ay) / r.l; uy = -(r.bx - r.ax) / r.l; d = 1;
    }
    ux /= d; uy /= d;
    const kb = ((pl.x - axe.x) * ux + (pl.y - axe.y) * uy) / sc;
    const c = Math.min(w, Math.max(kb, ACCES_DIM.cone + L - w)), R = Math.min(ACCES_DIM.cone, w + c - L);
    return { x: axe.x + ux * c * sc, y: axe.y + uy * c * sc, R: +Math.max(0, R).toFixed(4) };
  }

  // Pièce d'une emprise de passage (_emprisesPassages) : bouche dans le tube (« passage ») ou niche d'escalier.
  function _estPassage(P) { return P.genre === "passage" || P.genre === "niche"; }

  // Niche latérale d'un escalier → place | null. Cage du colimaçon hors de la galerie de `axe` ({ x, y, w } : point de
  // l'axe et demi-largeur), cage ronde tangente à la paroi (centre à w + 1 m de l'axe), du côté du POI ; POI sur
  // l'axe (à 1 cm près) : à gauche du sens du tracé, carte nord en haut. ⚠️ contrat : ang = normale vers la niche, entree = −1
  // (vue3d.js > _heliceDe : le palier, côté −a, contre la paroi) ; son emprise (_emprisesPassages, pièce « niche ») ouvre la
  // paroi, le passage de la galerie reste libre. 🩸 POI loin de la paroi : la niche reste contre elle (profondeur de
  // la cage), jamais au POI ; une galerie voisine à moins de cette profondeur n'est pas évitée.
  function _niche(C, axe, x, y) {
    const sc = C.sc, pp = C.plusProche(axe.x, axe.y, DIR_PASSAGE_M * sc), r = pp ? C.aretes[pp.arete] : null;
    if (!r || !r.l) return null;
    const ux = (r.bx - r.ax) / r.l, uy = (r.by - r.ay) / r.l, c = ux * (y - axe.y) - uy * (x - axe.x);
    // Côté + = normale (−uy, ux) ; plan en y vers le bas : la gauche du sens du tracé est le côté −.
    const s = Math.abs(c) < 0.01 * sc ? -1 : Math.sign(c), nx = -uy * s, ny = ux * s;
    const d = axe.w + PASSAGE.escalier[0] / 2 * sc;
    return { x: axe.x + nx * d, y: axe.y + ny * d, ang: Math.atan2(ny, nx), entree: -1, ramene: true, niche: true };
  }

  // Contour de la cage ronde d'un escalier de rayon R (m) → [[s, t]] (m, repère du volume), CAGE_COTES sommets tous
  // les 2π / CAGE_COTES depuis +s. ⚠️ contrat : le même contour pour l'emprise (_emprisesPassages) et la 3D (cage,
  // bouche, trou de la dalle, marches : vue3dObjets.js > _contourCage).
  function contourCage(R) {
    const out = [];
    for (let k = 0; k < CAGE_COTES; k++) {
      const a = 2 * Math.PI * k / CAGE_COTES;
      out.push([R * Math.cos(a), R * Math.sin(a)]);
    }
    return out;
  }

  // Clé d'un POI : identifiant stable, sinon place et tag (les niches creusées d'un modèle, m.creuses).
  function _clePoi(p) {
    return p.uid ? "u:" + p.uid : p.x + "," + p.y + "," + ((Array.isArray(p.tags) && p.tags[0]) || "");
  }

  // ⚠️ contrat (décision produit) — niche creusée d'un escalier dont l'emprise `e` (contour de la cage et de son
  // cadre, centre e.c, rayon e.R px) ne touche aucun tube : pièce « niche » ronde, du sol au plafond du niveau. Une
  // pièce de tube (indices < nTubes) à NICHE_OUVERTE_M ou moins de son bord : un couloir de toute la largeur de la
  // niche la rejoint, droit vers le point de son bord le plus proche, et y entre de NICHE_ENTRE_M (au plus la
  // demi-largeur du tube) pour en couper la paroi ; plus loin, la niche reste SANS ISSUE (jamais de couloir
  // inventé). Pièces « niche » : versGalerie ne les connaît pas (recalage de la 2D inchangé). C : { sc, aretes, pres }.
  function _nicheRoche(e, pieces, nTubes, C) {
    const sc = C.sc, cx = e.c[0], cy = e.c[1], R = e.R, lim = R + NICHE_OUVERTE_M * sc;
    let best = null;
    C.pres(cx - lim, cy - lim, cx + lim, cy + lim).forEach(function (i) {
      if (i >= nTubes) return;
      const q = _bordLePlusProche(pieces[i], cx, cy);
      if (q && q.d <= lim + 1e-6 && (!best || q.d < best.d)) best = { d: q.d, x: q.x, y: q.y, i: i };
    });
    const T = best ? pieces[best.i] : null, niche = _piece(e.slice(), T ? T.type : null, "niche");
    if (!best || best.d < 1e-9) return [niche];
    const ux = (best.x - cx) / best.d, uy = (best.y - cy) / best.d, nx = -uy * R, ny = ux * R;
    const r = T.genre === "tube" && C.aretes[T.arete] ? C.aretes[T.arete] : null;
    const ov = Math.min(NICHE_ENTRE_M * sc, r ? r.w : NICHE_ENTRE_M * sc);
    const ex = best.x + ux * ov, ey = best.y + uy * ov;
    const couloir = _piece([[cx + nx, cy + ny], [cx - nx, cy - ny], [ex - nx, ey - ny], [ex + nx, ey + ny]], T.type,
      "niche");
    return [niche, couloir];
  }

  // Place sur la paroi (PAROI) → place | null : point de la paroi du tube de `axe` ({ x, y, w } :
  // point de l'axe et demi-largeur, px) du côté du POI, en face de lui le long de l'axe ; POI sur l'axe (à 1 cm
  // près) : à gauche du sens du tracé (la règle de _niche). ⚠️ contrat : ang = sens de l'axe, `paroi` = côté (±1)
  // de la normale (−sin ang, cos ang) où est la paroi (vue3dObjets.js > _repere : la paroi est en t = paroi · w, la face
  // regarde vers −paroi) ; aucune emprise, aucun obstacle.
  function _surParoi(C, axe, x, y) {
    const sc = C.sc, pp = C.plusProche(axe.x, axe.y, DIR_PASSAGE_M * sc), r = pp ? C.aretes[pp.arete] : null;
    if (!r || !r.l) return null;
    const ux = (r.bx - r.ax) / r.l, uy = (r.by - r.ay) / r.l, c = ux * (y - axe.y) - uy * (x - axe.x);
    const s = Math.abs(c) < 0.01 * sc ? -1 : Math.sign(c);
    return { x: axe.x - uy * s * axe.w, y: axe.y + ux * s * axe.w, ang: Math.atan2(uy, ux), entree: 0,
      ramene: true, paroi: s };
  }

  // POI au bout d'un cul-de-sac ou au-delà ? pp : axe le plus proche du POI, projection bornée à un nœud de degré 1
  // (la cage y prolonge la galerie).
  function _auFond(C, pp) {
    const r = C.aretes[pp.arete], bout = pp.t <= 1e-9 ? r.a : pp.t >= 1 - 1e-9 ? r.b : null;
    return bout !== null && (_graphe(C.aretes).adj.get(bout) || []).length === 1;
  }

  // Côté d'entrée d'un volume posé sur l'axe pp (plusProche) : +1 = vers b (le sens de `ang`), −1 = vers a, 0 =
  // égalité à 1 cm près ou boucle. ⚠️ contrat (vue3d.js > _heliceDe) : la galerie continue le plus longtemps de ce
  // côté (le tronçon jusqu'au nœud, puis toute la galerie atteinte de ce nœud sans repasser par l'arête) : on arrive
  // le plus souvent par là ; au bout d'un cul-de-sac, c'est le côté ouvert. Arête dans une boucle (l'autre nœud
  // atteint sans elle) : les deux côtés mènent partout, 0. 🩸 Le sens a → b d'une arête est celui du dessin du
  // tracé, arbitraire : jamais une règle à lui seul. Portées calculées une fois par arête et par modèle.
  const _portees = new WeakMap();   // aretes (d'un modèle) → { adj, par: Map(arête → [depuis a, depuis b]) }
  function _graphe(aretes) {
    let g = _portees.get(aretes);
    if (!g) {
      const adj = new Map();
      aretes.forEach(function (r, k) {
        [r.a, r.b].forEach(function (n) { if (!adj.has(n)) adj.set(n, []); adj.get(n).push(k); });
      });
      g = { adj: adj, par: new Map() };
      _portees.set(aretes, g);
    }
    return g;
  }
  function _entree(aretes, pp, sc) {
    const g = _graphe(aretes), i = pp.arete, r = aretes[i];
    let p = g.par.get(i);
    if (!p) {
      // Longueur (px) atteinte depuis le nœud `de` sans l'arête i ; `boucle` : l'autre bout de i atteint.
      const portee = function (de, autre) {
        const vus = new Set([de]), faites = new Set([i]), pile = [de];
        let l = 0, boucle = false;
        while (pile.length) {
          const n = pile.pop();
          (g.adj.get(n) || []).forEach(function (k) {
            if (faites.has(k)) return;
            faites.add(k);
            const q = aretes[k], m = q.a === n ? q.b : q.a;
            l += q.l || 0;
            if (m === autre) boucle = true;
            if (!vus.has(m)) { vus.add(m); pile.push(m); }
          });
        }
        return { l: l, boucle: boucle };
      };
      p = [portee(r.a, r.b), portee(r.b, r.a)];
      g.par.set(i, p);
    }
    if (p[0].boucle) return 0;
    const versA = pp.t * r.l + p[0].l, versB = (1 - pp.t) * r.l + p[1].l;
    if (Math.abs(versA - versB) < 0.01 * sc) return 0;
    return versB > versA ? 1 : -1;
  }

  // Escalier (jes, eso par leur moyen ; esf, accès sans passage) : colimaçon en niche (_niche).
  function _estEscalier(tag) {
    const J = window.KtaPoiJonction;
    return ACCES[tag] === "escalier" || (!!J && J.moyen(tag) === "escalier");
  }

  // Escalier au raccord validé (x, y) dans un tube : en niche (_niche) à sa place exacte le long de la galerie, du
  // côté du raccord (sur l'axe : la règle de _niche) → place | null (hors tube, chambre, bout de cul-de-sac : le point).
  function _nicheAuRaccord(C, x, y) {
    if (!C.tubes) return null;
    const pp = C.plusProche(x, y, PROCHE_M * C.sc);
    if (!pp || C.enChambre(x, y) || !C.tubeAu(pp.arete, pp.t) || _auFond(C, pp)) return null;
    return _niche(C, { x: pp.x, y: pp.y, w: pp.w }, x, y);
  }

  // ⚠️ contrat (décision produit) — escalier à CIEL OUVERT : un escalier (jes, eso) qui raccorde un sol abaissé qui
  // débouche (poiJonction.js > debouche : POI dans le contour, sans raccord validé à ce niveau) est posé dans le trou,
  // aux deux niveaux du débouché, à la même place et dans le même sens (la vis vue d'en bas se superpose à celle vue
  // d'en haut) : ni niche, ni bouche, ni cadre (vue3dObjets.js > _puits). Le palier du niveau de la zone regarde le
  // bord du contour le plus proche du POI ; la cage est poussée jusqu'à ce bord (côté du palier sur le bord) si elle
  // y tient tout entière dans le contour, sinon elle reste au POI, tournée vers lui. Ne dépend que du POI et du
  // contour (aucun rendu, aucun tracé). → place (`aCiel` : « zone » au niveau du trou, « fond » à celui du dessous ;
  // vue3dNiveaux.js > _calculerVolumesDuNiveau tourne la vis du fond pour que son palier d'arrivée soit celui-ci) |
  // null. 🩸 Un contour plus petit que la cage : elle déborde du trou (cachée par le sol et le plafond autour).
  function _placeCielOuvert(p, niveau, sc) {
    const J = window.KtaPoiJonction, tag = (Array.isArray(p.tags) && p.tags[0]) || "";
    if (!J || typeof J.debouche !== "function" || J.moyen(tag) !== "escalier") return null;
    const db = J.debouche(p), P = db && db.zone && Array.isArray(db.zone.points) ? db.zone.points : null;
    if (!P || P.length < 3 || (niveau !== db.d.niveau && niveau !== db.d.dessous)) return null;
    if (J.accroches(p).some(function (q) { return q.level === niveau; })) return null;
    let best = null;
    for (let i = 0; i < P.length; i++) {
      const A = P[i], B = P[(i + 1) % P.length], dx = B.x - A.x, dy = B.y - A.y, l2 = dx * dx + dy * dy;
      if (!(l2 > 1e-12)) continue;
      const t = Math.max(0, Math.min(1, ((p.x - A.x) * dx + (p.y - A.y) * dy) / l2));
      const bx = A.x + t * dx, by = A.y + t * dy, dist = Math.hypot(bx - p.x, by - p.y);
      if (!best || dist < best.d - 1e-9) best = { d: dist, x: bx, y: by, nx: -dy, ny: dx };
    }
    if (!best) return null;
    // Vers le bord : du POI au point le plus proche ; POI sur le bord, la normale du côté hors du contour.
    let ux = best.x - p.x, uy = best.y - p.y, l = Math.hypot(ux, uy);
    if (l < 0.01 * sc) {
      l = Math.hypot(best.nx, best.ny);
      ux = best.nx / l; uy = best.ny / l;
      if (_dansAnneau(P, best.x + ux * 0.05 * sc, best.y + uy * 0.05 * sc)) { ux = -ux; uy = -uy; }
    } else { ux /= l; uy /= l; }
    const a = PASSAGE.escalier[0] / 2 * sc, b = PASSAGE.escalier[1] / 2 * sc, jeu = 0.01 * sc;
    const cx = best.x - ux * a, cy = best.y - uy * a;
    // Cage poussée au bord : ses coins, rentrés d'un centimètre, tous dans le contour.
    const tient = [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(function (k) {
      const s = k[0] * (a - jeu), t = k[1] * (b - jeu);
      return _dansAnneau(P, cx - ux * s + uy * t, cy - uy * s - ux * t);
    });
    const x = tient ? cx : p.x, y = tient ? cy : p.y;
    return { x: x, y: y, ang: Math.atan2(-uy, -ux), entree: -1, ramene: Math.hypot(x - p.x, y - p.y) > 1e-6,
      raccord: false, aCiel: niveau === db.d.niveau ? "zone" : "fond" };
  }

  // Place du volume de passage de p au niveau donné (_placeVolume) → { x, y, ang, entree, ramene, raccord, niche,
  // aCiel } | null.
  function _placePassageDans(p, niveau, C) {
    const d = _departPassage(p, niveau);
    if (!d) return null;
    const tag = (Array.isArray(p.tags) && p.tags[0]) || "default", esc = _estEscalier(tag);
    // Puits à échelons et puits à corde reliés : contre la paroi (leur margelle laisse le passage, _margelleDe).
    const J = window.KtaPoiJonction, mo = J ? J.moyen(tag) : null;
    const ech = !ACCES[tag] && (mo === "echelons" || mo === "corde") && J.estJonction(p);
    const ciel = esc ? _placeCielOuvert(p, niveau, C.sc) : null;
    if (ciel) return ciel;
    const pl = (d.raccord && esc && _nicheAuRaccord(C, d.x, d.y)) ||
      _placeVolume(d.x, d.y, _demiTravers(tag), d.raccord ? Object.assign({}, C, { tubes: false }) : C,
        ech ? "puits" : ACCES[tag] === "bassin", esc, BLOQUE[tag] === "cone", !!PAROI[ACCES[tag]]);
    pl.raccord = d.raccord;
    return pl;
  }

  // Emprises (px, rectangles) des volumes de passage du niveau, cadre doré compris.
  // ⚠️ contrat : mêmes règles que vue3dNiveaux.js > _volumesDuNiveau (quels POI ont un volume, quelle forme) ; place et axe
  // par _placeVolume, le même calcul que la 3D ; filtres de la carte ignorés (masquer ne retire que le dessin, comme
  // la règle du pas). jes / jpe / jps seulement s'ils relient un autre niveau ; puits de surface (peo, eso) et
  // aération (pa) toujours. Tracé jonction qui part de ce niveau ou y arrive (plan multi-niveau) : un rectangle par
  // segment, de la largeur de sa galerie inclinée, sur sa part ouverte seulement (pente : tOuvert).
  function _emprisesPassages(niveau, C) {
    const J = window.KtaPoiJonction, out = [], sc = C.sc;
    if (!J || typeof J.porteNiveaux !== "function") return out;
    const surface = J.TAGS_SURFACE_NIVEAUX || [], bord = PASSAGE.marge + PASSAGE.cadre;
    const multi = niveau !== null && niveau !== undefined;
    _points().forEach(function (p) {
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
      const tag = (Array.isArray(p.tags) && p.tags[0]) || "default";
      // esf (accès sans passage) : une emprise seulement en niche, celle d'eso (sinon aucune : ACCES).
      const esf = ACCES[tag] === "escalier";
      if (!J.porteNiveaux(tag) && !esf) return;
      const moyen = esf ? "escalier" : J.moyen(tag);
      const autres = multi && J.estJonction(p) ? J.niveaux(p).filter(function (n) { return n !== niveau; }).length : 0;
      if (!esf && moyen && surface.indexOf(tag) < 0 && !autres) return;
      const pl = _placePassageDans(p, niveau, C);
      if (!pl || (esf && !pl.niche)) return;
      const dim = moyen === "escalier" ? PASSAGE.escalier
        : moyen ? [PASSAGE.puits, PASSAGE.puits] : [PASSAGE.aeration, PASSAGE.aeration];
      const a = (dim[0] / 2 + bord) * sc, b = (dim[1] / 2 + bord) * sc;
      const x = pl.x, y = pl.y, ux = Math.cos(pl.ang), uy = Math.sin(pl.ang);
      const Q = function (s, t) { return [x + ux * s - uy * t, y + uy * s + ux * t]; };
      // Escalier : la cage ronde (contourCage) et son cadre ; les autres, un rectangle.
      const e = moyen === "escalier" ? contourCage(a / sc).map(function (q) { return Q(q[0] * sc, q[1] * sc); })
        : [Q(-a, -b), Q(a, -b), Q(a, b), Q(-a, b)];
      e.niche = !!pl.niche;
      if (moyen === "escalier") {
        // De quoi creuser une niche si elle tombe dans la roche (_construire, _nicheRoche).
        e.roche = !esf && !pl.niche && !pl.aCiel;
        e.c = [x, y]; e.R = a; e.cle = _clePoi(p);
      }
      out.push(e);
    });
    if (!multi) return out;
    _routes().forEach(function (r) {
      const pe = pente(r, niveau);
      if (!pe) return;
      const fin = pe.tOuvert * pe.tot;
      for (let i = 0; i + 1 < pe.pts.length && pe.cum[i] < fin - 1e-6; i++) {
        const A = pe.pts[i], B0 = pe.pts[i + 1], l = Math.hypot(B0[0] - A[0], B0[1] - A[1]);
        if (l < 1e-9) continue;
        const k = Math.min(1, (fin - pe.cum[i]) / (pe.cum[i + 1] - pe.cum[i]));
        const B = [A[0] + (B0[0] - A[0]) * k, A[1] + (B0[1] - A[1]) * k];
        const sB = pe.cum[i] + (pe.cum[i + 1] - pe.cum[i]) * k;
        const wA = demiPente(pe, pe.cum[i] / pe.tot) * sc, wB = demiPente(pe, sB / pe.tot) * sc;
        const ux = -(B0[1] - A[1]) / l, uy = (B0[0] - A[0]) / l;
        out.push([[A[0] - ux * wA, A[1] - uy * wA], [B[0] - ux * wB, B[1] - uy * wB], [B[0] + ux * wB, B[1] + uy * wB],
          [A[0] + ux * wA, A[1] + uy * wA]]);
      }
    });
    return out;
  }

  // ── Construction du modèle ───────────────────────────────────────────────────────────────────────

  function _construire(niveau, sc, mixte) {
    const fusion = FUSION_M * sc, noeuds = [], gN = new Grille(CASE_M * sc);
    const noeud = function (x, y) {
      const l = gN.pres(x - fusion, y - fusion, x + fusion, y + fusion);
      for (let i = 0; i < l.length; i++) {
        const n = noeuds[l[i]];
        if (Math.hypot(n.x - x, n.y - y) <= fusion) return l[i];
      }
      noeuds.push({ x: x, y: y });
      gN.poser(noeuds.length - 1, x, y, x, y);
      return noeuds.length - 1;
    };
    // 1. Tronçons bruts.
    const segs = [];
    _routes().forEach(function (r) {
      if (!r || !Array.isArray(r.points) || r.points.length < 2 || !_surNiveau(r, niveau)) return;
      const l = largeur(r.type);
      if (!l) return;
      let prec = null;
      for (let i = 0; i < r.points.length; i++) {
        const p = r.points[i];
        if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
        const n = noeud(p.x, p.y);
        if (prec !== null && prec !== n) segs.push({ a: prec, b: n, w: l * sc / 2, type: r.type, coupes: [] });
        prec = n;
      }
    });
    const gS = new Grille(CASE_M * sc);
    const poserSeg = function (i) {
      const s = segs[i], a = noeuds[s.a], b = noeuds[s.b];
      gS.poser(i, Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y));
    };
    for (let i = 0; i < segs.length; i++) poserSeg(i);
    // 2. Croisements : un nœud au point de croisement, les deux tronçons y seront coupés.
    const nSegs = segs.length;
    for (let i = 0; i < nSegs; i++) {
      const s = segs[i], a = noeuds[s.a], b = noeuds[s.b];
      const cand = gS.pres(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y));
      for (let c = 0; c < cand.length; c++) {
        const j = cand[c];
        if (j <= i) continue;
        const u = segs[j];
        if (u.a === s.a || u.a === s.b || u.b === s.a || u.b === s.b) continue;
        const p = noeuds[u.a], q = noeuds[u.b];
        const d = (b.x - a.x) * (q.y - p.y) - (b.y - a.y) * (q.x - p.x);
        if (Math.abs(d) < 1e-9) continue;
        const t = ((p.x - a.x) * (q.y - p.y) - (p.y - a.y) * (q.x - p.x)) / d;
        const v = ((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / d;
        if (t < 0 || t > 1 || v < 0 || v > 1) continue;
        const n = noeud(a.x + t * (b.x - a.x), a.y + t * (b.y - a.y));
        if (n !== s.a && n !== s.b) s.coupes.push(n);
        if (n !== u.a && n !== u.b) u.coupes.push(n);
      }
    }
    // 3. Bouts libres raccordés au tracé voisin (dessin imprécis : arrêté juste avant ou après la paroi).
    const degre = new Array(noeuds.length).fill(0);
    segs.forEach(function (s) { degre[s.a]++; degre[s.b]++; s.coupes.forEach(function (n) { degre[n] += 2; }); });
    const ajouts = [];
    for (let i = 0; i < nSegs; i++) {
      const s = segs[i];
      [s.a, s.b].forEach(function (e) {
        if (degre[e] !== 1) return;
        const E = noeuds[e], marge = ACCROCHE_M * sc + 1.5 * sc;
        let best = null;
        gS.pres(E.x - marge, E.y - marge, E.x + marge, E.y + marge).forEach(function (j) {
          const u = segs[j];
          if (j === i || u.a === e || u.b === e) return;
          const p = noeuds[u.a], q = noeuds[u.b], dx = q.x - p.x, dy = q.y - p.y, l2 = dx * dx + dy * dy;
          const t = l2 ? Math.max(0, Math.min(1, ((E.x - p.x) * dx + (E.y - p.y) * dy) / l2)) : 0;
          const x = p.x + t * dx, y = p.y + t * dy, d = Math.hypot(E.x - x, E.y - y);
          if (d <= u.w + ACCROCHE_M * sc && (!best || d < best.d)) best = { d: d, j: j, x: x, y: y };
        });
        if (!best) return;
        const n = noeud(best.x, best.y), u = segs[best.j];
        if (n === e) return;
        if (n !== u.a && n !== u.b) u.coupes.push(n);
        degre[e]++;
        ajouts.push({ a: e, b: n, w: s.w, type: s.type, coupes: [] });
      });
    }
    // 4. Arêtes finales : chaque tronçon coupé à ses nœuds intérieurs, doublons fusionnés (plus large gardée).
    const aretes = [], vues = new Map();
    segs.concat(ajouts).forEach(function (s) {
      const a = noeuds[s.a], b = noeuds[s.b], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
      const chaine = [s.a].concat(s.coupes.filter(function (n, k, t) { return t.indexOf(n) === k; })
        .sort(function (m, n) {
          const P = noeuds[m], Q = noeuds[n];
          return ((P.x - a.x) * dx + (P.y - a.y) * dy) / l2 - ((Q.x - a.x) * dx + (Q.y - a.y) * dy) / l2;
        }), [s.b]);
      for (let k = 0; k + 1 < chaine.length; k++) {
        const m = chaine[k], n = chaine[k + 1];
        if (m === n) continue;
        const cle = Math.min(m, n) + "," + Math.max(m, n);
        const deja = vues.get(cle);
        if (deja !== undefined) {
          if (s.w > aretes[deja].w) { aretes[deja].w = s.w; aretes[deja].type = s.type; }
          continue;
        }
        vues.set(cle, aretes.length);
        aretes.push({ a: m, b: n, w: s.w, type: s.type });
      }
    });
    const incid = noeuds.map(function () { return []; }), gA = new Grille(CASE_M * sc);
    aretes.forEach(function (r, i) {
      const A = noeuds[r.a], B = noeuds[r.b];
      r.ax = A.x; r.ay = A.y; r.bx = B.x; r.by = B.y; r.l = Math.hypot(B.x - A.x, B.y - A.y);
      incid[r.a].push(i); incid[r.b].push(i);
      gA.poser(i, Math.min(r.ax, r.bx) - r.w, Math.min(r.ay, r.by) - r.w, Math.max(r.ax, r.bx) + r.w,
        Math.max(r.ay, r.by) + r.w);
    });
    // Axe le plus proche à moins de `rayon` px → { d, x, y (projection), w, arete, t } | null.
    const plusProche = function (x, y, rayon) {
      let best = null;
      gA.pres(x - rayon, y - rayon, x + rayon, y + rayon).forEach(function (i) {
        const r = aretes[i], dx = r.bx - r.ax, dy = r.by - r.ay, l2 = dx * dx + dy * dy;
        const t = l2 ? Math.max(0, Math.min(1, ((x - r.ax) * dx + (y - r.ay) * dy) / l2)) : 0;
        const px = r.ax + t * dx, py = r.ay + t * dy, d = Math.hypot(x - px, y - py);
        if (d <= rayon && (!best || d < best.d)) best = { d: d, x: px, y: py, w: r.w, arete: i, t: t };
      });
      return best;
    };
    // 5. Pièces : rectangle par arête (par morceau de tube en mixte), joint (triangles en éventail autour du nœud)
    // par nœud de degré ≥ 2 (hors chambre). Bout ouvert d'un tube : son bord est noté dans `ouverts` (pas de paroi).
    // 🩸 Index pris dans _cacheStructures, pas refait : le modèle le garde (enChambre) et comblementPorte en tenait
    // un second, identique, pour le même niveau (deux index des structures en mémoire sur un relevé lourd).
    const S = mixte ? _structuresDe(niveau, sc) : null;
    const nc = S ? _chambres(noeuds, aretes, incid, S, sc) : null;
    const pieces = [], retours = [];
    let cotesOuverts = 0;
    aretes.forEach(function (r, i) {
      if (r.l < 1e-9) return;
      const nx = -(r.by - r.ay) / r.l * r.w, ny = (r.bx - r.ax) / r.l * r.w;
      // Mixte : chaque morceau de tube recoupé là où un côté s'ouvre (_cotesDuTube) ; côtés aux nœuds pour le joint.
      (r.tubes || [[0, 1, false, false]]).forEach(function (u) {
        const dec = r.ech ? _cotesDuTube(r, u, S, sc)
          : { morceaux: [[u[0], u[1], false, false, u[2], u[3]]], retours: [] };
        const premiere = pieces.length;
        dec.morceaux.forEach(function (q) {
          const ax = r.ax + (r.bx - r.ax) * q[0], ay = r.ay + (r.by - r.ay) * q[0];
          const bx = r.ax + (r.bx - r.ax) * q[1], by = r.ay + (r.by - r.ay) * q[1];
          const p = _piece([[ax - nx, ay - ny], [bx - nx, by - ny], [bx + nx, by + ny], [ax + nx, ay + ny]], r.type,
            "tube");
          p.arete = i;
          p.t0 = q[0]; p.t1 = q[1];
          const mx = (ax + bx) / 2, my = (ay + by) / 2, ouv = [];
          if (q[4]) ouv.push([ax, ay]);
          if (q[5]) ouv.push([bx, by]);
          if (q[2]) ouv.push([mx + nx, my + ny]);
          if (q[3]) ouv.push([mx - nx, my - ny]);
          cotesOuverts += (q[2] ? 1 : 0) + (q[3] ? 1 : 0);
          _marquerOuverts(p, ouv);
          if (q[0] <= 1e-9) r.cotesA = [q[2], q[3]];
          if (q[1] >= 1 - 1e-9) r.cotesB = [q[2], q[3]];
          pieces.push(p);
        });
        // Pans de retour : dessinés avec le morceau qui les touche (paroisDe), jugés aussi seuls (paroisBloquent).
        dec.retours.forEach(function (w) {
          let k = premiere;
          while (k + 1 < pieces.length && pieces[k].t1 < w[4] - 1e-9) k++;
          const P = pieces[k];
          if (!P) return;
          (P.retours = P.retours || []).push([w[0], w[1], w[2], w[3]]);
          retours.push([w[0], w[1], w[2], w[3]]);
        });
      });
    });
    // Longueur de tube contre le nœud v (mixte : le morceau qui le touche) : borne la dalle du joint.
    const longueurAu = function (r, v) {
      if (!r.tubes) return r.l;
      const u = r.a === v ? r.tubes[0] : r.tubes[r.tubes.length - 1];
      return u ? (u[1] - u[0]) * r.l : 0;
    };
    let dalles = 0, coudes = 0, bouts = 0;
    for (let v = 0; v < noeuds.length; v++) {
      const k = incid[v].length;
      if (k === 1 && !(nc && nc[v])) bouts++;
      if (k < 2 || (nc && nc[v])) continue;
      const J = _joint(noeuds[v], incid[v].map(function (i) {
        return nc ? Object.assign({}, aretes[i], { lTube: longueurAu(aretes[i], v) }) : aretes[i];
      }), v, sc);
      if (!J.tri.length) continue;
      if (k >= 3) dalles++; else coudes++;
      const larges = incid[v].map(function (i) { return aretes[i]; }).sort(function (p, q) { return q.w - p.w; });
      J.tri.forEach(function (t, n) {
        const p = _piece(t, larges[0].type, k >= 3 ? "dalle" : "coude");
        p.noeud = v;
        if (J.ouvert[n]) _marquerOuverts(p, [[(t[1][0] + t[2][0]) / 2, (t[1][1] + t[2][1]) / 2]]);
        pieces.push(p);
      });
    }
    // 6. Passages entre niveaux : l'emprise d'un volume qui chevauche un tube devient une pièce. L'emprise étant
    // l'union des pièces, aucune paroi de tube ne reste dans le volume (bout de tube, paroi qui longe ou coupe la
    // bouche) ; ses bords hors des tubes sont des parois : le tube s'ouvre sur une niche autour de la bouche.
    // Une emprise qui ne touche aucun tube n'ajoute rien (pas de boîte murée autour d'un passage isolé), sauf celle
    // d'un escalier : on ne peut arriver par sa vis que dans du vide, d'où une niche creusée (_nicheRoche). La place
    // de chaque volume (_placeVolume) est jugée sur les tubes et joints, avant toute emprise de passage.
    const enChambre = function (x, y) { return !!S && S.proche(x, y); };
    const tubeAu = function (i, t) {
      const r = aretes[i];
      return !r || !r.tubes || r.tubes.some(function (u) { return t >= u[0] - 1e-9 && t <= u[1] + 1e-9; });
    };
    const gP = new Grille(CASE_M * sc);
    pieces.forEach(function (p, i) { gP.poser(i, p.x0, p.y0, p.x1, p.y1); });
    const C = { sc: sc, pieces: pieces, aretes: aretes, plusProche: plusProche, tubes: true, enChambre: enChambre,
      tubeAu: tubeAu, pres: function (x0, y0, x1, y1) { return gP.pres(x0, y0, x1, y1); } };
    const nTubes = pieces.length, creuses = new Set();
    let passages = 0;
    const ajouter = function (P) {
      pieces.push(P);
      gP.poser(pieces.length - 1, P.x0, P.y0, P.x1, P.y1);
      passages++;
    };
    _emprisesPassages(niveau, C).forEach(function (pts) {
      const P = _piece(pts, null, pts.niche ? "niche" : "passage");
      for (let i = 0; i < nTubes; i++) {
        if (!_chevauche(P, pieces[i], 1e-3 * sc)) continue;
        P.type = pieces[i].type;
        ajouter(P);
        return;
      }
      // Escalier dans la roche (hors de tout tube ; en mixte, hors d'une chambre aussi) : niche ronde creusée.
      if (pts.roche && !enChambre(pts.c[0], pts.c[1])) {
        _nicheRoche(pts, pieces, nTubes, C).forEach(ajouter);
        creuses.add(pts.cle);
      }
    });
    const gW = new Grille(CASE_M * sc);
    retours.forEach(function (w, i) {
      gW.poser(i, Math.min(w[0], w[2]), Math.min(w[1], w[3]), Math.max(w[0], w[2]), Math.max(w[1], w[3]));
    });
    // Zones qui bouchent la galerie : les dures seules (inaccessible). Un tube est le couloir de son tracé : Comblé et
    // effondrement n'y bouchent pas (CREUSABLES). Lues à la demande : l'index des creusables lit ce modèle.
    const ZD = function (x, y) { return _indexZones(niveau).durs.dedans(x, y); };
    const m = {
      niveau: niveau, sc: sc, mixte: !!mixte, noeuds: noeuds, aretes: aretes, pieces: pieces,
      degres: incid.map(function (l) { return l.length; }),
      dalles: dalles, coudes: coudes, bouts: bouts, passages: passages,
      // Escaliers posés dans une niche creusée dans la roche (clés _clePoi) : ni margelle ni vide autour.
      creuses: creuses,
      chambres: nc ? nc.filter(Boolean).length : 0,
      ouverts: pieces.reduce(function (n, p) { return n + (p.ouverts ? p.ouverts.length : 0); }, 0),
      // Mixte : bords de tube ouverts d'un seul côté, et pans de retour [[x0, y0, x1, y1]] (px) qui les bornent.
      cotesOuverts: cotesOuverts, retours: retours,
      retoursPres: function (x0, y0, x1, y1) { return gW.pres(x0, y0, x1, y1).map(function (i) { return retours[i]; }); },
      // Mixte : une structure du niveau est à moins de SEUIL_CHAMBRE_M (chambre) ? Toujours faux sinon.
      enChambre: enChambre,
      // Mixte : le point t (0 → 1, de a vers b) de l'arête i est-il dans un morceau de tube ? Toujours vrai sinon.
      tubeAu: tubeAu,
      // Parois de la pièce i → [[x0, y0, x1, y1]] (px), calculées une fois (_parois), pans de retour compris.
      paroisDe: function (i) {
        const c = m._parois || (m._parois = new Map());
        let l = c.get(i);
        if (!l) { l = _parois(m, i).concat(pieces[i].retours || []); c.set(i, l); }
        return l;
      },
      piecesPres: function (x0, y0, x1, y1) { return gP.pres(x0, y0, x1, y1); },
      aretesPres: function (x0, y0, x1, y1) { return gA.pres(x0, y0, x1, y1); },
      // sansNiches : les niches d'escalier ne comptent pas (versGalerie : le recalage de la 2D ne les connaît pas).
      dedans: function (x, y, sansNiches) {
        const l = gP.case(x, y);
        for (let i = 0; i < l.length; i++) {
          const P = pieces[l[i]];
          if ((!sansNiches || P.genre !== "niche") && dansPiece(P, x, y, 1e-6)) return true;
        }
        return false;
      },
      enRemblais: ZD,
      plusProche: plusProche
    };
    return m;
  }

  // Bords visibles de la pièce i (px) → [[x0, y0, x1, y1]]. Chaque bord est coupé là où il croise une pièce voisine
  // (ou longe un de ses bords) ; un morceau est une paroi si le point juste à l'extérieur, en son milieu, n'est dans
  // aucune autre pièce. Un bord ouvert (bout de tube qui débouche dans une chambre) n'en donne aucune.
  // ⚠️ contrat : l'emprise est l'union des pièces, d'où aucune paroi qui en traverse une autre ; la 3D dessine ces
  // parois (vue3dObjets.js > _construireTuileGalerie) et le mode mixte bute contre elles (paroisBloquent) : une seule source.
  function _parois(m, i) {
    const P = m.pieces[i], pts = P.pts, eps = 0.004 * m.sc, out = [];
    const vois = m.piecesPres(P.x0 - eps, P.y0 - eps, P.x1 + eps, P.y1 + eps).filter(function (j) { return j !== i; });
    for (let k = 0; k < pts.length; k++) {
      if (P.ouverts && P.ouverts.indexOf(k) >= 0) continue;
      const p = pts[k], q = pts[(k + 1) % pts.length], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy);
      if (l < 1e-9) continue;
      const ts = [0, 1];
      for (let v = 0; v < vois.length; v++) {
        const Q = m.pieces[vois[v]].pts;
        for (let a = 0; a < Q.length; a++) {
          const r = Q[a], s = Q[(a + 1) % Q.length], ex = s[0] - r[0], ey = s[1] - r[1];
          const rx = r[0] - p[0], ry = r[1] - p[1], d = dx * ey - dy * ex;
          if (Math.abs(d) > 1e-9 * l * Math.hypot(ex, ey)) {
            const t = (rx * ey - ry * ex) / d, u = (rx * dy - ry * dx) / d;
            if (t > 0 && t < 1 && u >= -1e-9 && u <= 1 + 1e-9) ts.push(t);
          } else if (Math.abs(rx * dy - ry * dx) / l < eps) {
            // Bords alignés : les bouts de l'autre bord coupent celui-ci.
            [r, s].forEach(function (z) {
              const t = ((z[0] - p[0]) * dx + (z[1] - p[1]) * dy) / (l * l);
              if (t > 0 && t < 1) ts.push(t);
            });
          }
        }
      }
      ts.sort(function (a, b) { return a - b; });
      const ox = dy / l * eps, oy = -dx / l * eps;   // vers l'extérieur (pièce de sens positif : intérieur à gauche)
      let deb = null, fin = null;
      const morceau = function (a, b) { return [p[0] + dx * a, p[1] + dy * a, p[0] + dx * b, p[1] + dy * b]; };
      for (let n = 0; n + 1 < ts.length; n++) {
        const t0 = ts[n], t1 = ts[n + 1];
        if ((t1 - t0) * l < 1e-6) continue;
        const tm = (t0 + t1) / 2, x = p[0] + dx * tm + ox, y = p[1] + dy * tm + oy;
        let couvert = false;
        for (let v = 0; v < vois.length && !couvert; v++) couvert = dansPiece(m.pieces[vois[v]], x, y, 0);
        if (!couvert) { if (deb === null) deb = t0; fin = t1; continue; }
        if (deb !== null) { out.push(morceau(deb, fin)); deb = null; }
      }
      if (deb !== null) out.push(morceau(deb, fin));
    }
    return out;
  }

  // Joint d'un nœud (px) → triangles convexes de sens positif autour de lui. Arêtes triées par angle ; entre deux
  // voisines : ouverture < 180° → coins au point où leurs parois se coupent (coupe reculée d'autant, bornée) ;
  // ouverture ≥ 180° → coins au nœud, plus la pointe d'onglet si elle reste à ONGLET_MAX demi-largeurs.
  // Les parois entre deux branches relient leurs coins (dalle) : elles ne traversent aucun tube voisin.
  // Mixte : le bord du joint entre deux branches est ouvert (sans paroi) si le côté de l'une d'elles qui le borde
  // est ouvert au nœud (r.cotesA / r.cotesB, _cotesDuTube) → { tri, ouvert: [bool] (bord extérieur, tri[n][1] →
  // tri[n][2]) }.
  function _joint(V, aretes, v, sc) {
    const br = aretes.map(function (r) {
      const sens = r.a === v ? 1 : -1;
      const dx = (r.bx - r.ax) * sens, dy = (r.by - r.ay) * sens, l = r.l || 1;
      // lTube (mixte) : longueur du morceau de tube contre le nœud, qui borne la dalle ; la direction reste l'arête.
      const lb = r.lTube !== undefined ? r.lTube : l;
      // Coin `cote` +1 = côté + de l'arête quand elle part du nœud, côté − quand elle y arrive.
      const c = (sens === 1 ? r.cotesA : r.cotesB) || [false, false];
      const ouv = sens === 1 ? { "1": c[0], "-1": c[1] } : { "1": c[1], "-1": c[0] };
      return { ux: dx / l, uy: dy / l, w: r.w, l: lb, ang: Math.atan2(dy, dx), recul: 0, ouv: ouv };
    }).sort(function (p, q) { return p.ang - q.ang; });
    const k = br.length, ouv = [];
    for (let i = 0; i < k; i++) {
      const p = br[i], q = br[(i + 1) % k];
      let a = q.ang - p.ang;
      if (i === k - 1) a += 2 * Math.PI;
      ouv.push(a);
      if (a < Math.PI - 1e-3 && a > 1e-6) {
        const s = Math.sin(a), c = Math.cos(a);
        p.recul = Math.max(p.recul, (q.w + p.w * c) / s);
        q.recul = Math.max(q.recul, (p.w + q.w * c) / s);
      }
    }
    br.forEach(function (b) { b.d = Math.max(0, Math.min(b.recul, DALLE_MAX_M * sc, b.l / 2)); });
    const coin = function (b, d, cote) {   // cote +1 = côté de la branche suivante (angle croissant)
      return [V.x + d * b.ux - cote * b.w * b.uy, V.y + d * b.uy + cote * b.w * b.ux];
    };
    const pts = [], tags = [];   // tags : [branche, cote] d'un coin, null pour une pointe d'onglet
    for (let i = 0; i < k; i++) {
      const b = br[i], avant = ouv[(i - 1 + k) % k], apres = ouv[i], q = br[(i + 1) % k];
      pts.push(coin(b, avant < Math.PI - 1e-3 ? b.d : 0, -1)); tags.push([b, -1]);
      pts.push(coin(b, apres < Math.PI - 1e-3 ? b.d : 0, 1)); tags.push([b, 1]);
      if (apres >= Math.PI - 1e-3) {
        // Pointe d'onglet : intersection des parois prolongées en arrière du nœud.
        const P = coin(b, 0, 1), Q = coin(q, 0, -1);
        const det = b.ux * (-q.uy) - b.uy * (-q.ux);
        if (Math.abs(det) > 1e-9) {
          const rx = Q[0] - P[0], ry = Q[1] - P[1];
          const s = (rx * (-q.uy) - ry * (-q.ux)) / det, t = (b.ux * ry - b.uy * rx) / det;
          const M = [P[0] + s * b.ux, P[1] + s * b.uy];
          const loin = Math.hypot(M[0] - V.x, M[1] - V.y) > ONGLET_MAX * Math.max(b.w, q.w);
          if (s <= 1e-6 && t <= 1e-6 && !loin) { pts.push(M); tags.push(null); }
        }
      }
    }
    const tri = [], ouvert = [], c = [V.x, V.y], seuil = 1e-4 * sc * sc;
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length, p = pts[i], q = pts[j];
      const t = [c, p, q];
      if (_aire(t) <= seuil) continue;
      tri.push([[c[0], c[1]], [p[0], p[1]], [q[0], q[1]]]);
      ouvert.push(!!((tags[i] && tags[i][1] === 1 && tags[i][0].ouv["1"]) ||
        (tags[j] && tags[j][1] === -1 && tags[j][0].ouv["-1"])));
    }
    return { tri: tri, ouvert: ouvert };
  }

  // ── API ──────────────────────────────────────────────────────────────────────────────────────────

  // mixte : modèle du mode mixte (tubes seulement loin des structures), gardé à part de celui du mode galerie.
  // frais : signature relue sans attendre MEMO_MS (versGalerie).
  function modele(niveau, mixte, frais) {
    const sc = _echelle();
    if (!sc) return null;
    const n = Number.isInteger(niveau) ? niveau : null, cle = n + (mixte ? "|m" : "");
    const sig = _signature(!!frais), c = _cache.get(cle);
    if (c && c.sig === sig) return c.modele;
    const t0 = performance.now();
    const m = _construire(n, sc, !!mixte);
    m.msConstruction = performance.now() - t0;
    _cache.set(cle, { sig: sig, modele: m });
    return m;
  }

  function dedans(x, y, niveau, sauf) {
    const m = modele(niveau);
    return !!m && m.dedans(x, y) && !m.enRemblais(x, y) && !_indexObstacles(niveau, "galerie", sauf).dedans(x, y);
  }

  // Segments [x0, y0, x1, y1] (px) → true si une partie sort de l'emprise (les zones qui bouchent : zonesBloquent).
  // Niveau sans galerie : rien n'arrête (true partout figerait la vue dans le vide).
  function segmentsBloques(segs, niveau) {
    const m = modele(niveau);
    if (!m || !m.pieces.length) return segs.map(function () { return false; });
    const pas = PAS_M * m.sc;
    return segs.map(function (s) {
      const l = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.max(1, Math.ceil(l / pas));
      for (let i = 0; i <= n; i++) {
        if (!m.dedans(s[0] + (s[2] - s[0]) * i / n, s[1] + (s[3] - s[1]) * i / n)) return true;
      }
      return false;
    });
  }

  // Mode mixte : segments [x0, y0, x1, y1] (px) → true s'il coupe ou touche une paroi dessinée (bouts ouverts
  // exclus : on entre dans une chambre par là). Dans une chambre, rien ici n'arrête : les structures y bloquent par
  // la règle du tracker, les zones par zonesBloquent (vue3dDeplacement.js > _juger).
  function paroisBloquent(segs, niveau) {
    const m = modele(niveau, true);
    if (!m || !m.pieces.length) return segs.map(function () { return false; });
    const e = 1e-9;
    return segs.map(function (s) {
      const x0 = Math.min(s[0], s[2]), x1 = Math.max(s[0], s[2]), y0 = Math.min(s[1], s[3]), y1 = Math.max(s[1], s[3]);
      const dx = s[2] - s[0], dy = s[3] - s[1], ps = m.piecesPres(x0 - 1, y0 - 1, x1 + 1, y1 + 1);
      const coupe = function (p) {
        const ex = p[2] - p[0], ey = p[3] - p[1], d = dx * ey - dy * ex;
        if (Math.abs(d) < 1e-12) return false;
        const rx = p[0] - s[0], ry = p[1] - s[1], t = (rx * ey - ry * ex) / d, u = (rx * dy - ry * dx) / d;
        return t >= -e && t <= 1 + e && u >= -e && u <= 1 + e;
      };
      for (let k = 0; k < ps.length; k++) { if (m.paroisDe(ps[k]).some(coupe)) return true; }
      // Pans de retour : ils sortent de l'emprise de leur pièce (jusqu'à la structure), cherchés à part.
      return m.retoursPres(x0 - 1, y0 - 1, x1 + 1, y1 + 1).some(coupe);
    });
  }

  // Segments [x0, y0, x1, y1] (px) → true s'il entre dans une zone ZONES_BOUCHENT du niveau ou dans l'obstacle d'un
  // accès (BLOQUE : cône d'un puits comblé, porte fermée) — contour coupé ou touché, arrivée dedans ; un
  // contour où il commence, ou qui contient `depart` ({ x, y } px, la place d'où part le pas), ne l'arrête pas
  // (jamais coincé). Lu par la 3D dans les trois rendus (vue3dDeplacement.js > _juger), en plus de la règle du rendu.
  // Margelles des puits à échelons (margellePuits) : même règle que les obstacles des accès. `sauf` : tags de POI dont
  // l'obstacle ne compte pas (_indexObstacles).
  function zonesBloquent(segs, niveau, depart, rendu, sauf) {
    const Z = _indexZones(niveau), O = _indexObstacles(niveau, rendu, sauf), M = _margelles(niveau, rendu).index;
    const dx = depart ? depart.x : undefined, dy = depart ? depart.y : undefined;
    return segs.map(function (s) {
      return Z.bloque(s[0], s[1], s[2], s[3], dx, dy) || O.bloque(s[0], s[1], s[2], s[3], dx, dy) ||
        M.bloque(s[0], s[1], s[2], s[3], dx, dy);
    });
  }

  // Point dans une zone ZONES_BOUCHENT, un obstacle d'accès ou une margelle du niveau (vue3dDeplacement.js > _coince :
  // départ dedans = ramené au bord). ⚠️ contrat : dedans() ne lit pas les margelles (emprise des galeries inchangée).
  function dansZone(x, y, niveau, rendu, sauf) {
    return _indexZones(niveau).dedans(x, y) || _indexObstacles(niveau, rendu, sauf).dedans(x, y) ||
      _margelles(niveau, rendu).index.dedans(x, y);
  }

  // Distance (px) d'un point extérieur à une pièce convexe, et le point du bord atteint → { d, x, y }.
  function _bordLePlusProche(P, x, y) {
    const pts = P.pts;
    let best = null;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const ax = pts[j][0], ay = pts[j][1], dx = pts[i][0] - ax, dy = pts[i][1] - ay, l2 = dx * dx + dy * dy;
      const t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
      const qx = ax + t * dx, qy = ay + t * dy, d = Math.hypot(x - qx, y - qy);
      if (!best || d < best.d) best = { d: d, x: qx, y: qy };
    }
    return best;
  }

  // Où poser le tracker recalé sur (x, y) au niveau donné (null = tous) : la galerie de la vue 3D (modèle du mode
  // galerie : tous les types de tracé, perso compris, ni itinéraire ni jonction). → { etat, x, y } :
  //   "dedans" : déjà dans l'emprise → (x, y) inchangé ;
  //   "ramene" : hors emprise, un axe à moins de PROCHE_M (règle de la 3D pour montrer un POI) → point sur l'axe
  //              de la galerie dont l'EMPRISE est la plus proche ;
  //   "loin"   : aucun axe à portée → (x, y) inchangé ; "sans" : niveau sans galerie → (x, y) inchangé.
  // ⚠️ contrat : jamais à travers la roche vers une autre galerie. Dedans, on ne bouge pas (le plus proche axe peut
  // être celui d'à côté, derrière la paroi). Dehors, le segment du point au bord de l'emprise la plus proche ne
  // traverse aucune autre emprise (elle serait plus proche) : la seule roche franchie est celle qui sépare le point
  // de SA galerie. L'axe le plus proche ne le garantit pas : avec des largeurs différentes, l'axe d'un chemin peut
  // être plus près que celui d'un principal dont la paroi est plus près. Du bord, on va à l'axe de la même pièce
  // (tube) ou à l'axe le plus proche du bord (joint, passage) : le trajet reste dans l'emprise.
  function versGalerie(x, y, niveau) {
    const m = modele(niveau, false, true);
    if (!m || !m.pieces.length) return { etat: "sans", x: x, y: y };
    if (m.dedans(x, y, true)) return { etat: "dedans", x: x, y: y };
    const R = PROCHE_M * m.sc;
    if (!m.plusProche(x, y, R)) return { etat: "loin", x: x, y: y };
    const best = _bordProche(m.pieces, m.piecesPres(x - R, y - R, x + R, y + R).filter(function (i) {
      return m.pieces[i].genre !== "niche";
    }), x, y, R);
    if (!best) return { etat: "loin", x: x, y: y };
    const a = _axeDuBord(m, best, R);
    return { etat: "ramene", x: a.x, y: a.y };
  }

  // Place du volume de passage du POI p au niveau donné dans un rendu ("mixte" | "galerie" | "structures") →
  // { x, y (px), ang (rad, axe de la galerie), entree (+1 / −1 / 0 : côté d'entrée le long de `ang`, _entree), ramene,
  // raccord, cone ({ x, y px, R m } : cône d'un puits comblé dans un tube, _coneDans) } | null (p ne passe pas par ce
  // niveau). La règle (_placeVolume) est celle de l'emprise du modèle : vue3d.js y lit la place du volume, du
  // panneau, du cône et de 🪜, et le sens des marches. Rendu structures : le point tel
  // quel, aligné sur l'axe du mode galerie.
  function placePassage(p, niveau, rendu) {
    const n = Number.isInteger(niveau) ? niveau : null;
    const m = modele(n, rendu === "mixte");
    if (!m) {
      const d = _departPassage(p, n), sc = Number(window.APP_CONFIG && window.APP_CONFIG.scale) || 1;
      const ciel = d && _estEscalier((Array.isArray(p.tags) && p.tags[0]) || "") ? _placeCielOuvert(p, n, sc) : null;
      return ciel || (d ? { x: d.x, y: d.y, ang: 0, entree: 0, ramene: false, raccord: d.raccord } : null);
    }
    const C = { sc: m.sc, pieces: m.pieces, aretes: m.aretes, plusProche: m.plusProche, pres: m.piecesPres,
      tubes: rendu === "mixte" || rendu === "galerie", enChambre: m.enChambre, tubeAu: m.tubeAu };
    return _placePassageDans(p, n, C);
  }

  window.KtaGalerie = {
    SEUIL_CHAMBRE_M: SEUIL_CHAMBRE_M, paroisBloquent: paroisBloquent, PASSAGE: PASSAGE,
    LARGEURS: Object.assign({}, LARGEURS), LARGEUR_PERSO: LARGEUR_PERSO,
    largeur: largeur, modele: modele, dedans: dedans, segmentsBloques: segmentsBloques, invalider: invalider,
    dansPiece: dansPiece, PROCHE_M: PROCHE_M, versGalerie: versGalerie, placePassage: placePassage,
    zonesBloquent: zonesBloquent, dansZone: dansZone, ZONES_BOUCHENT: Object.assign({}, ZONES_BOUCHENT),
    CREUSABLES: Object.assign({}, CREUSABLES), dansCouloir: dansCouloir,
    ACCES: Object.assign({}, ACCES), BLOQUE: Object.assign({}, BLOQUE), ACCES_DIM: Object.assign({}, ACCES_DIM),
    PAROI: Object.assign({}, PAROI),
    COTES_CERCLE: COTES_CERCLE, comblementPorte: comblementPorte, COMBLE_MAX_M: COMBLE_MAX_M,
    pente: pente, denivele: denivele, demiPente: demiPente, ROCHE_SANS_SOLS_M: ROCHE_SANS_SOLS_M,
    altitude: altitude, niveauxQuiRecoupent: niveauxQuiRecoupent,
    estZoneJonction: estZoneJonction, penteDeZone: penteDeZone, zonesDePente: zonesDePente, memeObjet: memeObjet,
    CONE_MIN_M: CONE_MIN_M, margellePuits: margellePuits, MARGELLE: Object.assign({}, MARGELLE),
    CAGE_COTES: CAGE_COTES, contourCage: contourCage, NICHE_OUVERTE_M: NICHE_OUVERTE_M
  };
})();
