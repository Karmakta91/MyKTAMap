/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dOutils.js — outils de la vue 3D : visée et dessin depuis la vue d'édition (_poserSommet, ajuster une forme,
// aperçu au sol, plan au sol), guidage de l'itinéraire (bandeau et chevrons, js/itiGuidage.js), survol de
// l'itinéraire (à hauteur d'yeux et vu d'en haut, js/itiSurvol.js), mini-carte, capture PNG de la vue et joystick
// du téléphone. Partie de la vue 3D : espace partagé et contrats en tête de vue3d.js.

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { _arreterEau } = V;   // vue3dEau.js
  const { _basculerExplications, _choisirOnglet, _clavierOnglets, _majExplications, _majForme,
    _placerReglages } = V;   // vue3dReglages.js
  const { BRUIT_CAP, INCLINAISON, LARGEUR_TRACE, Lot, MASSE, PANNEAU_REDUIT, PORTEE, RAFALE, RECUL, SOL_PAR_RECUL,
    TOUCHES, TOUCHES_INCLINAISON, TOUCHES_ZOOM, TOUCHE_VUE, _allerFavori, _annoncerNiveau, _appliquerVue, _armerReveil,
    _auDessus,
    _basculerBoussole, _basculerReglageHauteur, _basculerReglages, _bouton, _centreScene, _champFiche,
    _choixRecherche, _chuteDepuis, _collecter, _couleur, _couleurJonction, _couleursIti, _dansPlan,
    _demiLargeurGalerie, _dessusIti, _enChute, _epaisseurLigne, _estDanger, _estLigne, _estPassage, _fermerFiche,
    _fermerMenuHaut, _fermerPourPlan, _grainSol, _hauteurFigee, _historique, _ico, _jetonsSombres,
    _lampeEnVigueur, _lancerGeste, _libererTextures, _libererTuile, _libererVignette, _limitee, _lireNord,
    _majBoutonPlace,
    _majBoutonsIncl, _majPassage, _majPortails, _majRonds, _majSolActif, _monterScene, _niveauPointIti,
    _niveauxEdition, _ouvrirFiltres, _ouvrirHauteursNiveaux, _ouvrirMenuHaut, _ouvrirOutil, _ouvrirRecherche,
    _panneau, _panner, _passerEnLibre, _penteDuTroncon, _placerCamera, _pointSol, _pointsMontres, _poserQualite,
    _qualiteVoulue, _raccourciCarte,
    _rechercheDispo, _recompilerTous, _recouverte, _refaireCartes,
    _refaireTuiles, _reindexer, _rejouerCompteurs, _retrouver, _reveiller,
    _ruban,
    _segmentDuNiveau,
    _solEn, _solPlace, _surPenteDe, _t, _tab, _tabulation, _telephone, _toast, _tolerancePlan, _toucher,
    _trackerAttend,
    _urgence, _voirSurCarte, _voisinsPreparer, basculerRendu, basculerSuivi, changerNiveau, incliner, limiterPortee,
    niveauEdition, reglerEstomper, reglerFaisceau, reglerHauteur, reglerLampe, reglerNiveauxVus, reglerPleinJour,
    _majLampePlace, reglerLampePlace, reglerCielEau, reglerPoints, reglerPortee, surPlace, zoomer } = V;
  // Définis dans un fichier chargé après celui-ci : liés à la fin du chargement (V.aLier).
  let _ecran, _fermerSansContexte, _permisGreffe, basculerVue, fermer, ouvrir;
  V.aLier.push(function () { ({ _ecran, _fermerSansContexte, _permisGreffe, basculerVue, fermer, ouvrir } = V); });
  let _apresEnrichi;   // vue3dEnrichi.js
  V.aLier.push(function () { ({ _apresEnrichi } = V); });
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });
  let _gesteAnime = V._gesteAnime;
  V.suivreEtat("_gesteAnime", function (v) { _gesteAnime = v; });

  const HAUTEUR_PAS_FIN = 5;                      // m : pas de 0,1 m jusque-là, 0,5 m au-delà (160 touches sinon)
  const APPUI_CLIC = 1000;          // ms : click d'un toucher (pointerdown juste avant), pas du clavier (_brancher)
  const TUILE_GLISSE = 8;           // px : au-delà, un doigt posé sur une ligne de la tuile ⚙️ défile (_brancher)
  // Gestes de la caméra libre (vue plongeante) : un doigt ne déplace la vue qu'au-delà de TAPE.bouge px (un toucher
  // qui pose un sommet bouge toujours d'un ou deux px). Deux doigts : la rotation du cap s'engage à `rot`° de la pose
  // (arc d'au moins `arc` px, sinon deux doigts serrés tourneraient au moindre tremblement), à `rotPince`° une fois le
  // pincement engagé (le seuil de la carte, mapBearing.js > SEUIL_ROTATION : un pincement dérive de quelques degrés).
  // `pasZoom` / `pasCap` : pas le plus grand d'un seul mouvement (filet contre un doigt qui saute).
  const CAMERA_LIBRE = { rot: 10, rotPince: 15, arc: 12, pasZoom: 1.5, pasCap: 30 };
  // Joystick (téléphone) : débattement en px pour 0 → VITESSE, zone morte, course au-delà de `course` du
  // débattement tenu APPUI_LONG ; tailles de l'anneau et du bouton (px, posées par css/vue3d.css).
  const JOYSTICK = { debattement: 40, morte: 12, course: 0.85 };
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
    o = o._v3dSource || o;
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
  // ⚠️ contrat (décision produit) : en vue d'édition seulement, et toujours là, la colonne (🔍) 🗺️ 📐 ✏️ ⬛ 🛣️ ⬛ 🏛️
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
  // Ordre de la barre de droite 2D ; ✏️ « edition » = l'ajout de point (bouton seul, sans panneau : editor.js) ;
  // « sol » = Sol et relief (sol relevé, sol abaissé : la zone jonction, hors vue 3D, n'y est pas proposée).
  const GROUPES_DESSIN = ["mesure", "edition", "sol", "traces", "zones", "structures"];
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
    return window.ktaStockageLocal.lire(LS_OUTILS_PLIE) === "1";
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
    if (retenir) window.ktaStockageLocal.ecrire(LS_OUTILS_PLIE, plie ? "1" : "0");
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
    // 🧭 à hauteur d'yeux seulement (en vue d'édition : celui de la colonne d'outils), sous la même permission
    // qu'elle. ⚠️ contrat : jamais caché par une urgence, son menu porte le guidage. Nom et état lus sur le bouton de
    // la carte, jamais recalculés.
    const t = e.boutonTrackerHaut;
    const trk = window._groupes && window._groupes.tracker && window._groupes.tracker.btnPrincipal;
    const cacheT = !trk || e.vue === "plongee" || !_permisGreffe("fiches");
    if (t && trk) {
      if (t.title !== trk.title) { t.title = trk.title; t.setAttribute("aria-label", trk.title); }
      t.classList.toggle("kta-group-mode-actif", trk.classList.contains("kta-group-mode-actif"));
    }
    const change = (f && f.hidden !== cacheF) || (h && h.hidden !== cacheH) || (t && t.hidden !== cacheT);
    if (f && f.hidden !== cacheF) f.hidden = cacheF;
    if (h && h.hidden !== cacheH) h.hidden = cacheH;
    if (t && t.hidden !== cacheT) t.hidden = cacheT;
    if (change) _majRangeeSerree();
    if (e.menuHaut && e.menuHaut.bouton.hidden) _fermerMenuHaut();
  }

  // (décision produit) La rangée du haut tient sur une ligne. Au téléphone en vue d'édition (↶ en plus), elle touchait
  // la pastille suivi / libre : l'écart entre ses boutons passe alors à 2 px (kta-v3d-haut-serre), seulement si elle
  // ne tient pas. Encore trop large (↶ et ⭐ ensemble) : ses boutons rétrécissent juste assez pour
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
    const ecart = Number.parseFloat(getComputedStyle(haut).columnGap) || 0;
    const place = r.right - (ip.width > 0 && r.top < ip.bottom ? ip.right + 4 : 10);
    const cote = Math.floor((place - ecart * (n - 1)) / n);
    if (cote < plein) haut.style.setProperty("--kta-v3d-taille", Math.max(RANGEE_MIN, cote) + "px");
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

  // ⚠️ contrat : une tuile garde sa géométrie si elle a le même contenu (t.contenu, _contenuTuiles : mêmes objets,
  // segments, pièces, arêtes et liseré montré, dans le même ordre) et que ce qu'elle dessine (les emprises de son
  // contenu, segment par segment pour une structure en ligne) reste à plus de REPRISE_M de tout ce qui a changé :
  // l'objet fini depuis la vue (`b`), ou chaque objet apparu ou disparu de l'index (filtres de la carte, `b` null). Pourquoi cette marge : un pilier ouvre les côtés des tubes à moins de 3 m
  // (galerieEmprise.js > SEUIL_CHAMBRE_M), décide la règle d'une zone ou d'un POI à 3 m (mixte) et attire un POI qui
  // tombe dedans ; au-delà, rien de ce qu'une tuile dessine n'en dépend. Niveau, rendu ou hauteur changés
  // entre-temps (`memeScene` faux) : tout est refait. Les compteurs du relevé d'une tuile reprise sont rejoués
  // (_rejouerCompteurs) : etat compte toute la scène, comme après une reconstruction entière.
  // 🩸 Une tuile ne doit rien lire d'un filtre hors de son contenu : un liseré masqué en galerie (_typeTraceMontre)
  // est dans t.contenu, sinon une tuile reprise le garderait.
  const REPRISE_M = 4;
  function _reprendreTuiles(anciennes, b, memeScene) {
    const e = _e;
    let reprises = 0;
    const boites = b ? [[b.x0, b.z0, b.x1, b.z1]] : _boitesChangees(anciennes, e.tuiles);
    const pres = function (t, q) {
      return !(t[2] < q[0] - REPRISE_M || t[0] > q[2] + REPRISE_M || t[3] < q[1] - REPRISE_M ||
        t[1] > q[3] + REPRISE_M);
    };
    const loin = function (t) {
      const em = [t.x0, t.z0, t.x1, t.z1];
      for (let i = 0; i < boites.length; i++) {
        const q = boites[i];
        if (!pres(em, q)) continue;
        for (let j = 0; j < t.contenu.boites.length; j++) {
          const l = t.contenu.boites[j];
          for (let k = 0; k < l.length; k++) if (pres(l[k], q)) return false;
        }
      }
      return true;
    };
    const meme = function (a, t) {
      return a.x0 === t.x0 && a.z0 === t.z0 && a.x1 === t.x1 && a.z1 === t.z1 && !!a.contenu && !!t.contenu &&
        a.contenu.cles.length === t.contenu.cles.length && a.contenu.cles.every(function (c, i) {
          return c === t.contenu.cles[i];
        });
    };
    if (memeScene) {
      e.tuiles.forEach(function (t, k) {
        const a = anciennes.get(k);
        if (!a || !a.obj || !meme(a, t) || !loin(t)) return;
        t.obj = a.obj; t.parois = a.parois; t.paroisY = a.paroisY; t.flancsDalle = a.flancsDalle;
        t.eau = a.eau;   // maillages d'eau animés (vue3dEau.js > _eauEnVue)
        t.compteurs = a.compteurs; t.macon = a.macon; t.finir = a.finir;
        a.obj = null;
        _rejouerCompteurs(t.compteurs);
        reprises++;
      });
    }
    anciennes.forEach(_libererTuile);
    e.tuilesReprises = reprises;
  }

  // Emprises (m, [x0, z0, x1, z1]) des entrées de contenu présentes d'un côté et pas de l'autre (en nombre : deux
  // objets de même clé comptent deux fois) entre deux index de tuiles.
  function _boitesChangees(anciennes, nouvelles) {
    const n = new Map();
    const noter = function (t, sens) {
      if (!t.contenu) return;
      for (let i = 0; i < t.contenu.cles.length; i++) {
        const c = t.contenu.cles[i], q = n.get(c);
        if (q) q.n += sens;
        else n.set(c, { n: sens, b: t.contenu.boites[i] });
      }
    };
    anciennes.forEach(function (t) { noter(t, -1); });
    nouvelles.forEach(function (t) { noter(t, 1); });
    const out = [];
    n.forEach(function (q) { if (q.n !== 0) Array.prototype.push.apply(out, q.b); });
    return out;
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

  // En suivi, la consigne RÉELLE du guidage (ItiGuidage.etat(), comme l'écran XL, avec ses boutons d'écart) quand
  // le guidage parle, sinon un APERÇU depuis la position du tracker ; en libre, un APERÇU depuis la position 3D
  // (ItiGuidage.apercu, qui ne touche pas l'état du guidage). → { bandeau, chevrons } : consigne à montrer (null =
  // rien) et abscisses { s, sCible } (px le long du trajet) des chevrons. Réglé sur « Jamais » (_guidageMontre : croix
  // du bandeau, tuile 🪧 du menu Tracker ou 🪧 de ⚙️, un seul réglage) : ni bandeau ni chevrons, sauf un guidage
  // d'urgence ou un survol, toujours montrés (comme en 2D, ItiGuidage.montrer) ; `coupe` : consigne retenue par là.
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
    if (!_guidageMontre() && !e.survol && !(src && src.urgence)) return { bandeau: null, chevrons: null, coupe: !!src };
    return { bandeau: src, chevrons: src && Number.isFinite(src.s) && Number.isFinite(src.sCible) ? src : null };
  }

  function _sigGuidage() {
    const e = _e;
    return e.pos.x + "|" + e.pos.y + "|" + Math.round(e.cap) + "|" + e.niveau + "|" + e.mode;
  }

  // Guidage en retard (sa cadence : GUIDAGE_MS) : relecture forcée, ou place, cap, niveau ou mode changés depuis sa
  // dernière lecture avec un itinéraire tracé. La boucle reste éveillée jusqu'à la lecture suivante (vue3d.js >
  // _eveillee) : endormie, la ronde de la minuterie pouvait la repousser jusqu'à 2 × GUIDAGE_MS.
  function _guidageAttend() {
    const e = _e;
    return !!e.guidageForce || (_sigGuidage() !== e.guidageSig && !!_itineraire());
  }

  function _majGuidage(ts) {
    const e = _e;
    if (!e.guidageForce && ts - (e.guidageT || 0) < GUIDAGE_MS) return;
    e.guidageT = ts;
    e.guidageForce = false;
    e.guidageSig = _sigGuidage();
    const g = _lireGuidage();
    _placerBandeau(e.survol ? _bandeauSurvol(g.bandeau) : g.bandeau, false, g.coupe);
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

  // ⚠️ contrat (décision produit) : un seul bandeau, celui de la carte (itiGuidage.js > heberger) : la vue le pose
  // sous sa rangée du haut (`top` par _majSousHaut, classe de placement .kta-v3d-bandeau) et lui dit quoi montrer ;
  // mêmes textes, même croix (« Jamais », cachée en urgence et en survol), même encart. Toucher la consigne : la
  // feuille de route devant la vue (_ouvrirFeuille) ; un bouton d'écart (suivi) : _actionGuidage. Rendu au <body>
  // par _rendreBandeau (vue3dApi.js > _demonter). → l'élément du bandeau.
  function _hebergerBandeau(ov) {
    const G = window.ItiGuidage;
    if (!G || typeof G.heberger !== "function") return null;
    return G.heberger({ parent: ov, classe: "kta-v3d-bandeau", feuille: _ouvrirFeuille, agir: _actionGuidage,
      maj: _bandeauCoupe });
  }

  // Croix du bandeau touchée dans la vue : le bandeau vient d'être caché par le guidage. Le focus, resté sur la croix
  // cachée, revient à la vue (sinon il tombe sur <body>, hors de la fenêtre, et Échap ne la ferme plus).
  function _bandeauCoupe() {
    const e = _e;
    if (!e) return;
    e.guidageForce = true;
    _placerBandeau(null, true);
    if (e.bandeau && e.bandeau.contains(document.activeElement)) {
      try { e.ov.focus({ preventScroll: true }); } catch (err) { /* sans effet sur la vue */ }
    }
  }

  function _rendreBandeau() {
    const G = window.ItiGuidage, e = _e;
    if (!e || !e.bandeau || !G || typeof G.heberger !== "function") return;
    e.bandeau = null;
    G.heberger(null);
  }

  // Consigne `g` (null = rien) passée au bandeau hébergé ; `e.bandeauEtat` (etat().bandeau) dit ce qui est montré.
  // `vide` : croix touchée, le bandeau vient d'être caché par le guidage (pas de nouvel appel à montrer) ; `coupe` :
  // une consigne existait, retenue par « Jamais » (_lireGuidage).
  function _placerBandeau(g, vide, coupe) {
    const e = _e, G = window.ItiGuidage;
    if (!e.bandeau || !G || typeof G.montrer !== "function") return;
    const montre = !vide && G.montrer(g);
    const resume = montre && g.resume ? g.resume : null;
    e.bandeauEtat = montre ? { visible: true, apercu: !!g.apercu, mode: g.mode, principal: g.principal || "",
      sous: g.sous || "", actions: (Array.isArray(g.actions) ? g.actions : []).map(function (a) { return a.id; }),
      resume: resume ? { texte: resume.texte, resteM: resume.resteM, tempsMin: resume.tempsMin } : null }
      : { visible: false, jamais: (vide || coupe || !!g) && G.getPref() !== "auto" };
    if (montre !== e.bandeauVu) { e.bandeauVu = montre; _majSousHaut(); }
  }

  // ── Itinéraire d'avant la vue (rendu par « Je suis ici ? » Non, vue3dApi.js > fermer) ──
  // ⚠️ contrat (décision produit) : en libre, le guidage suit la place 3D, recalcul d'itinéraire compris. Au PREMIER
  // changement d'itinéraire pendant une ouverture (recalcul en libre, itinéraire lancé depuis la vue, tout setRoads qui
  // annonce `kta:itineraireChange`), une copie exacte de celui d'avant est prise : la road entière (points, étapes,
  // origine, options d'évitement, urgence, suite inter-plans), ou « aucun » (copie.road null). Une seule copie par
  // ouverture ; aucune copie = rien n'a changé. 🩸 La copie se fait au changement, sur l'objet retenu : il n'est plus
  // dans les tracés de la session, plus rien ne le modifie (une étape validée avant le changement y reste validée).
  function _itiSession() {
    return _tab(window.getRoads).filter(function (x) { return x && x.type === "itinerary" && !x._preview; })[0] || null;
  }

  function _retenirItineraire() {
    const r = _itiSession();
    _e.itiAvant = { vu: r, pts: r ? r.points : null, copie: null };
  }

  function _copieRoad(r) {
    try { return structuredClone(r); } catch (err) { return JSON.parse(JSON.stringify(r)); }
  }

  function _noterItineraire() {
    const a = _e && _e.itiAvant;
    if (!a) return;
    const r = _itiSession(), pts = r ? r.points : null;
    if (r === a.vu && pts === a.pts) return;
    if (!a.copie) a.copie = { road: a.vu ? _copieRoad(Object.assign({}, a.vu, { points: a.pts })) : null };
    a.vu = r; a.pts = pts;
    console.log("[Vue3D] itinéraire changé pendant la vue : celui d'avant est gardé pour la fermeture");
  }

  // Feuille de route de l'itinéraire, ouverte DEVANT la vue qui reste ouverte (rang de sous-modale, css/style.css >
  // .kta-guid-feuille-overlay) : clavier et survol la voient comme toute fenêtre posée sur la vue (_recouverte : Échap
  // et flèches ne vont plus à la scène, un survol passe en pause). `carte: false` : ses lignes ne mènent pas à la
  // carte, cachée sous la vue. → true si elle s'est ouverte.
  function _ouvrirFeuille() {
    const G = window.ItiGuidage, r = _itineraire();
    if (!r || !G || typeof G.ouvrirFeuilleDeRoute !== "function") return false;
    G.ouvrirFeuilleDeRoute(r, { carte: false });
    return !!document.getElementById("kta-guid-feuille");
  }

  // Bouton d'écart du bandeau (suivi) : la règle de la 2D, jouée par ItiGuidage.agir. « Je suis ici » : le picker se
  // joue sur la carte, la vue se ferme d'abord et se rouvre (au tracker recalé) une fois la position choisie ; picker
  // annulé : on reste sur la carte (comme interfaceItineraire.js > _repositionnerPuisAller).
  function _actionGuidage(id) {
    const G = window.ItiGuidage;
    if (!G || typeof G.agir !== "function") return;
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

  // ⚠️ contrat (décision produit) : la tuile « Survoler » du menu Tracker ouvert sur la vue est toujours là, GRISÉE
  // sans itinéraire calculé (la raison sous son nom) ; cachée seulement sous une greffe (un jeu) et en urgence.
  function _survolPropose() {
    const e = _e, r = _itineraire();
    return !!window.ItiSurvol && !e.greffe && !(r && r.urgence) && !_urgenceEnCours();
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
  // liseré rouge), la consigne en dessous. `survol` : montré même réglé sur « Jamais », sans croix ni bouton d'écart
  // (les commandes du survol sont dans sa barre).
  function _bandeauSurvol(b) {
    const sv = _e.survol, d = sv && sv.danger;
    if (!d) return b ? Object.assign({}, b, { survol: true, actions: [] }) : null;
    return { apercu: true, mode: "danger", danger: true, survol: true, icone: "", picto: _ico("triangle-alert"),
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
  function _proche(a, b) { return Math.abs(a - b) < 1e-6; }
  function _tailleMarqueurSurvol() { return Math.max(SURVOL.flecheMin, _e.recul * SURVOL.fleche); }
  function _placerMarqueurSurvol(sv) {
    const e = _e, g = sv.marqueur, x = sv.pos.x / e.sc, z = sv.pos.y / e.sc;
    const k = _tailleMarqueurSurvol(), cap = (sv.cap || 0) * Math.PI / 180;
    const y = _solEn(x, z) + 0.05;
    // Rien n'a bougé (au millionième près) : pas de redessin.
    if (_proche(g.position.x, x) && _proche(g.position.y, y) && _proche(g.position.z, z) && _proche(g.scale.x, k) &&
        _proche(g.rotation.y, -cap)) return;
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
    _reveiller();
    return true;
  }

  function vitesseSurvol(fois) {
    const sv = _e && _e.survol, n = Number(fois);
    if (!sv || window.ItiSurvol.REGLES.fois.indexOf(n) < 0) return false;
    sv.fois = n;
    _majBarreSurvol();
    return true;
  }

  // Barre du survol en bas à droite (_e.barreSurvol : pause ou reprise, ×1 ×2 ×4 ×8, ■, pendant le survol
  // seulement ; le lancement est la tuile « Survoler » du menu Tracker). Barre refaite quand son état change ; le
  // focus clavier y reste.
  function _majBarreSurvol() {
    const e = _e, b = e.barreSurvol;
    if (!b) return;
    const sv = e.survol, haut = sv ? sv.haut : e.vue === "plongee";
    // Rangée du haut remesurée quand le nombre de ses boutons change : ❓ y est posé après coup par interfaceDocs.js.
    const r = e.boutonReglages;
    const nb = r ? Array.prototype.filter.call(r.parentNode.children, function (x) { return !x.hidden; }).length : 0;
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

  // Tuile « Survoler » du menu Tracker ouvert sur la vue (interface.js) : proposée ou non, et ce qui l'empêche (clé
  // i18n, null si rien).
  function _survolMontre() { return !!_e && (!!_e.survol || _survolPropose()); }
  function _survolRaison() { return !_e || _e.survol || _survolDispo() ? null : "survol2d.sansItineraire"; }

  function _etapesSurvol(sv) { return window.ItiSurvol.etapes(sv, _e.sc); }

  function _etatSurvol() {
    const e = _e, sv = e.survol, b = e.barreSurvol;
    // montre : la tuile du menu Tracker est proposée ; dispo : elle lancerait (ou arrêterait) un survol.
    const montre = _survolMontre(), vu = montre && _survolRaison() === null;
    const haut = !!sv && sv.haut, mq = haut && sv.marqueur ? sv.marqueur : null;
    return { dispo: vu, montre: montre, actif: !!sv, lances: e.survols || 0, fin: e.survolFin || null,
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
      boutons: !sv ? [] : Array.prototype.map.call(b.querySelectorAll("[data-v3d]"), function (x) {
        return x.dataset.v3d + (x.dataset.fois || "") + (x.getAttribute("aria-pressed") === "true" ? "*" : "");
      }) };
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
  // `traitPx` px CSS ; `poiPx` : rayon d'une pastille de POI (px CSS) ; `altPx` : diamètre des points de l'autre
  // trajet (px CSS).
  const MINI_CARTE = { rayon: 30, min: 10, max: 100, grande: 2, fenetre: 3, ms: 100, bouge: 0.3, densite: 2,
    fondMax: 2048, cone: 35, traitM: 1, traitPx: 1.5, poiPx: 8, voisinAlpha: 0.35, altPx: 3,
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
    _armerReveil(e.mc, ["sale", "fondSale"]);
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
    };
    // Pentes posées (masse au sol, eau) : les chevrons de la carte (masseSol.js > chevrons), en mètres.
    const chevronsDe = function (z) {
      const M = window.KtaMasseSol;
      if (!M || !M.pentesPermises(z) || !Array.isArray(z.rampes) || !z.rampes.length) return [];
      return M.chevrons(z, sc).map(function (l) {
        const out = [];
        l.forEach(function (q) { out.push(q.x / sc, q.y / sc); });
        return out;
      });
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
      fo.chevrons = chevronsDe(z);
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

  // Itinéraire du niveau (_itiDuNiveau : morceaux avec leurs abscisses en px) et ses marqueurs, en mètres. Les morceaux
  // marqués `alternative` (autre trajet comparé, proposé au carrefour ou gardé : ses seuls écarts, itiAlternative.js >
  // trace) vont à part, `alt`, avec le style canon `calcules/itinerary-alt` lu ici (pas à chaque image).
  function _itiMiniCarte(tous) {
    const e = _e, sc = e.sc, road = _itineraire(), marques = [];
    const enMetres = function (r) {
      const pts = [], abs = [];
      r.points.forEach(function (q, i) {
        if (!q || !Number.isFinite(q.x) || !Number.isFinite(q.y)) return;
        pts.push(q.x / sc, q.y / sc);
        abs.push(r.abscisses ? r.abscisses[i] : 0);
      });
      return { pts: pts, abs: abs };
    };
    const morceaux = (tous || []).filter(function (r) { return !r.alternative; });
    const alt = (tous || []).filter(function (r) { return r.alternative; }).map(enMetres);
    const styleAlt = alt.length && typeof window.ktaResolveStyle === "function"
      ? window.ktaResolveStyle("calcules", "itinerary-alt", { flat: true }) : null;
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
    e.mcIti = { morceaux: morceaux.map(enMetres), marques: marques, alt: alt,
      styleAlt: styleAlt && styleAlt.color ? styleAlt : null };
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
    vues.push({ cle: "masse-sol", cran: c, alpha: +a.toFixed(3), bloque: !!f.bloque,
      chevrons: _chevronsMiniCarte(ctx, f, s.color || sable, trait), tirets: true });
  }

  // Chevrons des pentes posées de la zone `f` (masse au sol, eau), à la couleur de son contour → nombre dessiné.
  // `lisere` : liseré blanc dessous, comme sur la carte (zones.js > ktaChevronsRampes) ; sans lui, le bleu du contour
  // d'une eau se perd dans son aplat (≈ 1,3:1).
  function _chevronsMiniCarte(ctx, f, couleur, trait, lisere) {
    const l = f.chevrons || [];
    l.forEach(function (q) {
      ctx.beginPath();
      ctx.moveTo(q[0], q[1]);
      for (let i = 2; i < q.length; i += 2) ctx.lineTo(q[i], q[i + 1]);
      if (lisere) {
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = trait * 1.2;
        ctx.stroke();
      }
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = couleur;
      ctx.lineWidth = trait * 0.4;
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
    return l.length;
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
          if (cat === "zones") {
            const nc = _chevronsMiniCarte(ctx, f, s.color || s.fillColor || "#888888", trait, true);
            zonesVues.push({ cle: f.cle, couloir: f.couloir ? f.couloir.length : 0, chevrons: nc });
          }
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

  // Mini-carte en retard sur la place, le cap ou un signal (sa cadence : MINI_CARTE.ms) : la boucle reste éveillée
  // jusqu'à son dessin (vue3d.js > _eveillee). Médaillon sans taille (rien à peindre) : non.
  function _miniCarteAttend() {
    const e = _e, m = e.mc;
    if (!m || m.el.hidden || e.perdu) return false;
    const dc = Math.abs(((e.cap - m.cap + 540) % 360) - 180);
    const loin = !(Math.hypot(e.pos.x / e.sc - m.x, e.pos.y / e.sc - m.z) < MINI_CARTE.bouge);
    const attend = m.sale || m.fondSale || loin || !(dc < BRUIT_CAP);
    return attend && m.el.clientWidth > 0;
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
    const it = e.mcIti;
    // Autre trajet (ses écarts) SOUS l'itinéraire : points ronds du canon sur un halo en points plus larges, comme la
    // carte (itiAlternative.js > montrer) ; écart des points et largeurs donnés en px CSS, ramenés en mètres (matrice M).
    if (it && it.alt.length && it.styleAlt) {
      const sa = it.styleAlt, w = MINI_CARTE.altPx, pas = w / 6;
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.setLineDash([pas * d / k, 11 * pas * d / k]);
      [[sa.halo, w + 2], [sa.color, w]].forEach(function (c) {
        if (!c[0]) return;
        ctx.strokeStyle = c[0];
        ctx.lineWidth = c[1] * d / k;
        ctx.beginPath();
        it.alt.forEach(function (mo) {
          const p = mo.pts;
          for (let i = 0; i + 1 < p.length; i += 2) {
            if (i === 0) ctx.moveTo(p[i], p[i + 1]); else ctx.lineTo(p[i], p[i + 1]);
          }
        });
        ctx.stroke();
      });
      ctx.setLineDash([]);
    }
    // Itinéraire : ruban de la couleur de celui de la scène, liseré sombre (lisible sur un tracé de même teinte).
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
      iti: e.mcIti ? { morceaux: e.mcIti.morceaux.length, marques: e.mcIti.marques.length, alt: e.mcIti.alt.length,
        cible: !!_pointItiMiniCarte(e.mcCible) } : null,
      boite: { x: r.left, y: r.top, w: r.width, h: r.height },
      cote: !!m.el.parentNode && m.el.parentNode.classList.contains("kta-v3d-mc-cote"),
      observateurs: _observateursTaille };
  }

  // Guidage montré ou coupé : le réglage de l'app (itiGuidage.js > getPref, « auto » | « jamais »), seul interrupteur,
  // relu au prochain passage de _majGuidage. ⚠️ contrat (décision produit) : pas de réglage propre à la vue.
  function _guidageMontre() {
    const G = window.ItiGuidage;
    return !G || typeof G.getPref !== "function" || G.getPref() === "auto";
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

  // 🪧 de la tuile ⚙️ : le même réglage que la tuile Guidage du menu Tracker (même toast) ; setPref annonce
  // `kta:guidagePrefChange`, qui repasse par _appliquerGuidage (écouteur posé par _brancher).
  function _basculerGuidage() {
    const G = window.ItiGuidage;
    if (!_e || !G || typeof G.setPref !== "function") return null;
    const oui = !_guidageMontre();
    G.setPref(oui ? "auto" : "jamais");
    _toast(_t(oui ? "guid.toast.on" : "guid.toast.off"), "info");
    return _appliquerGuidage();
  }

  // Qualité graphique (config.js > getVue3DQualite) : `cran` retenu sur l'appareil et appliqué dans la vue ouverte ;
  // place, niveau et greffe ne bougent pas. Rend le cran en vigueur (inconnu ou déjà là : rien n'est refait), null vue
  // fermée. Contexte WebGL perdu : la scène remontée le reprendra (_materiaux).
  function reglerQualite(cran) {
    const e = _e;
    if (!e) return null;
    const avant = _qualite();
    if ((window.V3D_QUALITES || []).indexOf(cran) < 0 || cran === avant) { _majQualite(); return avant; }
    window.setVue3DQualite(cran);
    if (e.mats && !e.perdu) _changerQualite(cran); else e.qualite = cran;
    _majQualite();
    return cran;
  }

  // Avant la scène, le cran est la préférence ; ensuite celui de la vue (_materiaux).
  function _qualite() { return _e.qualite || _qualiteVoulue(); }

  // D'un cran à l'autre, seul ce qui change est refait : cartes et shaders entre Bas et Moyen (_refaireCartes), tuiles
  // quand les textures ou les parois irrégulières viennent ou s'en vont ; le cran quitté rend ses ressources.
  function _changerQualite(cran) {
    const e = _e, tx = e.textures, hd = e.hd;
    _poserQualite(cran);
    const cartes = tx && e.textures && hd !== e.hd;
    if (cartes) _refaireCartes();
    else if (tx !== e.textures) { _grainSol(e.mats, e.textures); _recompilerTous(e.detailles); }
    const refaites = _apresEnrichi(tx !== e.textures);
    if (cartes && !refaites) _voisinsPreparer(true);
    if (tx && !e.textures) _libererTextures();
    e.sale = true;
  }

  function _majQualite() {
    const e = _e, c = e.champQualite;
    if (!c) return;
    const cran = _qualite();
    if (c.value !== cran) c.value = cran;
    e.aideQualite.textContent = _t("vue3d.qualite.aide." + cran);
    _majLampePlace();
    _majExplications();
  }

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
    const vu = e.bandeau && e.bandeau.style.display !== "none";
    if (vu) bas = Math.max(bas, e.bandeau.getBoundingClientRect().bottom);
    const r = Math.round(rangee + 8) + "px";
    if (r !== e.sousRangee) {
      e.sousRangee = r;
      document.documentElement.style.setProperty("--kta-v3d-sous-rangee", r);
    }
    const v = Math.round(bas + 8) + "px";
    if (v !== e.sousHaut) {
      e.sousHaut = v;
      document.documentElement.style.setProperty("--kta-v3d-sous-haut", v);
    }
    _placerReglages();   // la feuille des réglages du téléphone s'arrête sous le bandeau et la mini-carte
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
      for (let i = 0; i < bin.length; i++) octets[i] = bin.codePointAt(i);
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
    if (e.reglagesAide && e.tuileReglages.contains(b)) Promise.resolve().then(_majExplications);
    if (a === "onglet") { _choisirOnglet(b.dataset.onglet); return true; }
    if (a === "reglagesAide") { _basculerExplications(); return true; }
    if (a === "yeux" || a === "vue") {
      const haut = a === "vue";
      if ((e.vue === "plongee") !== haut) basculerVue();
      // Au téléphone, la tuile cache la vue d'en haut que l'on vient de demander.
      if (haut && e.vue === "plongee" && _telephone()) _basculerReglages(false);
      return true;
    }
    if (a === "boussole") { _basculerBoussole(); return true; }
    if (a === "miniCarte") { _basculerMiniCarte(); return true; }
    if (a === "guidage") { _basculerGuidage(); return true; }
    if (a === "fichesObjets") { _basculerFichesObjets(); return true; }
    if (a === "lignesSol") { _basculerLignesSol(); return true; }
    if (a === "rendu") { basculerRendu(b.dataset.rendu); return true; }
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
      // Cible relue au toucher : le bord d'un débouché suit la place (contrat : REMONTEE).
      const c = e.passageCibles && e.passageCibles.liste[Number(b.dataset.indice)];
      if (c) changerNiveau(c.niveau);
      return true;
    }
    if (a === "suivre" || a === "libre") {
      if ((e.mode === "suivi") !== (a === "suivre")) basculerSuivi();
      return true;
    }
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
    if (a === "lampePlace") { reglerLampePlace(b.dataset.lampePlace); return true; }
    if (a === "limiter") { limiterPortee(!_limitee()); return true; }
    if (a === "niveauxVus") { reglerNiveauxVus(b.dataset.niveauxVus); return true; }
    if (a === "cielEau") { reglerCielEau(b.dataset.cielEau); return true; }
    if (a === "estomper") { reglerEstomper(); return true; }
    return false;
  }

  function _brancher() {
    const e = _e, l = e.ecouteurs;
    const on = function (cible, type, f, opt) { cible.addEventListener(type, f, opt); l.push([cible, type, f, opt]); };
    // Réveil de la boucle au repos (vue3d.js > _reveiller) : tout toucher, clic, touche, saisie ou molette, dans la
    // vue comme dans une fenêtre de l'app posée dessus (≡, Tracker…), en capture (avant qu'un écouteur ne l'arrête) ;
    // un survol de la souris sur la vue ; taille, orientation ; onglet revu. L'image qui suit relit tout ; rien à
    // faire, la boucle se rendort.
    const reveil = function () { _reveiller(); };
    const passif = { capture: true, passive: true };
    ["pointerdown", "pointerup", "pointercancel", "click", "keydown", "keyup", "input", "change", "wheel"]
      .forEach(function (t) { on(document, t, reveil, passif); });
    on(e.ov, "pointermove", reveil, passif);
    on(window, "resize", reveil);
    on(window, "orientationchange", reveil);
    // Page cachée : l'animation de l'eau s'arrête (vue3dEau.js > _arreterEau) ; revue, l'image demandée la relance.
    on(document, "visibilitychange", function () { if (document.hidden) _arreterEau(); else _reveiller(); });
    // Capteurs du tracker (tracking.js : cap par deviceorientation, pas par devicemotion) : en suivi, réveil seulement
    // si la place ou le cap du tracker ont bougé (_trackerAttend) ; un appareil posé ne réveille rien.
    const sonde = function () { if (_e === e && !e.raf && _trackerAttend()) _reveiller(); };
    ["deviceorientationabsolute", "deviceorientation", "devicemotion"].forEach(function (t) {
      on(window, t, sonde, { passive: true });
    });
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
      else if (a === "reglagesFermer") _basculerReglages(false);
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
      else if (a === "addons") { ev.preventDefault(); _choisirAddon(); }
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
        a === "reglagesFermer" ||
        a === "ficheVoir" || a === "outil" || a === "planSol" || a === "recherche" || a === "place" ||
        a === "ajusterSuppr" || a === "ajusterInserer" || a === "ajusterCouper" ||
        a === "addons" || a === "favoris" || a === "historique" || a === "annuler" || a === "retablir" ||
        a === "favori" || a === "survolPause" || a === "survolVitesse" || a === "survolArret" ||
        a === "outilsPlier" || a === "tracker" || a === "capturer") return;
      // Au doigt, + / − et inclinaison attendent le click : un doigt de pincement posé dessus n'agit pas (_brancher,
      // geste de la scène).
      if (ev.pointerType === "touch" && /^(zoom|incl)(Plus|Moins)$/.test(a)) { e.appui = null; return; }
      // Ligne de la tuile ⚙️ au doigt (ou au stylet) : agit au lâcher, si le doigt n'a ni bougé ni fait défiler la
      // tuile (décision produit : un défilement commencé sur une ligne ne la bascule pas) ; souris et autres : au
      // pointerdown.
      if ((ev.pointerType === "touch" || ev.pointerType === "pen") && e.tuileReglages && e.tuileReglages.contains(b)) {
        e.appuiTuile = { b: b, a: a, id: ev.pointerId, x: ev.clientX, y: ev.clientY, 
          haut: e.corpsReglages.scrollTop };
        return;
      }
      if (_agirBouton(a, b, ev)) return;
      ev.preventDefault();
      _codeBas(a === "ar");
      e.touches[a] = true;
      // Appui long sur ▲ = pas rapide (pendant de Maj au clavier). Même base de temps que requestAnimationFrame.
      if (a === "av") e.avDepuis = performance.now();
    });
    on(window, "pointerup", relacher);
    on(window, "pointercancel", relacher);
    // Lâcher d'un doigt posé sur une ligne de la tuile ⚙️ : l'action, sauf défilement (TUILE_GLISSE px du doigt ou de
    // la tuile) ou annulation (pointercancel : le navigateur a pris le geste pour défiler). 🩸 Le click qui suit (pas
    // toujours envoyé) n'agit pas une 2e fois : appui posé au lâcher (APPUI_CLIC).
    const lacherTuile = function (ev) {
      const p = e.appuiTuile, t = e.tuileReglages, c = e.corpsReglages;
      if (!p || p.id !== ev.pointerId) return;
      e.appuiTuile = null;
      e.appui = { b: p.b, t: performance.now() };
      if (ev.type !== "pointerup" || !t || t.hidden || !p.b.isConnected || p.b.disabled) return;
      if (Math.hypot(ev.clientX - p.x, ev.clientY - p.y) > TUILE_GLISSE) return;
      if (Math.abs(c.scrollTop - p.haut) > TUILE_GLISSE) return;
      _agirBouton(p.a, p.b, null);
    };
    on(window, "pointerup", lacherTuile, true);
    on(window, "pointercancel", lacherTuile, true);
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
    on(e.curseurPoints, "input", function () { reglerPoints(e.curseurPoints.value); });
    on(e.curseurLampe, "input", function () { reglerLampe(e.curseurLampe.value); });
    on(e.curseurFaisceau, "input", function () { reglerFaisceau(e.curseurFaisceau.value); });
    // Menu « Textures ». Cran choisi à la souris ou au doigt : le focus revient à la vue, sinon ▲ ▼ changerait
    // de cran au lieu d'avancer ; choisi au clavier, le menu le garde.
    let auPointeur = false;
    on(e.champQualite, "pointerdown", function () { auPointeur = true; });
    on(e.champQualite, "keydown", function () { auPointeur = false; });
    on(e.champQualite, "change", function () {
      reglerQualite(e.champQualite.value);
      if (!auPointeur) return;
      try { e.ov.focus({ preventScroll: true }); } catch (err) { /* sans effet sur la vue */ }
    });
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
    _retenirItineraire();
    on(window, "kta:itineraireChange", function () {
      _noterItineraire();
      e.itiChange = true; e.guidageForce = true; e.apS = undefined;
    });
    // Autre trajet comparé montré ou retiré (itiAlternative.js) : ses tuiles refaites avec celles de l'itinéraire.
    on(window, "kta:itiAlternativeChange", function () { e.itiChange = true; e.guidageForce = true; });
    // Réglage du guidage changé (🪧 du menu Tracker ouvert devant la vue, croix, 🪧 de ⚙️) : bouton, bandeau et
    // chevrons relus aussitôt.
    on(window, "kta:guidagePrefChange", function () { _appliquerGuidage(); });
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
      if (_clavierOnglets(ev)) return;
      // Ctrl / Cmd + Z, Y : l'annulation de la carte (historyManager.js, écouteur de document), pas le pas avant de Z.
      if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && /^[zy]$/i.test(ev.key || "")) return;
      // Menu « Textures » : ses touches l'ouvrent et choisissent ; les lettres (ZQSD) restent à la marche.
      if (ev.target === e.champQualite && /^(Arrow|Page|Home$|End$|Enter$| $|F4$)/.test(ev.key)) {
        ev.stopPropagation();
        return;
      }
      // Curseurs de la tuile au clavier : leurs touches restent les leurs (ni pas, ni inclinaison, ni raccourci de la
      // carte dessous).
      const champ = [e.curseurPortee, e.curseurPoints, e.curseurLampe, e.curseurFaisceau].indexOf(ev.target) >= 0;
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
    on(window, "resize", function () { _majForme(); _majSousHaut(); });
    // Rangée du haut et bandeau suivis en taille (rotation, consigne plus longue, rangée sur deux lignes) : voir
    // l'en-tête de la mini-carte ; le canevas aussi (sa taille change sans redimensionner la fenêtre : la boucle
    // endormie se réveille, _redimensionner). Débranché par _demonter.
    if (typeof ResizeObserver === "function") {
      e.observateurTaille = new ResizeObserver(function () { _majSousHaut(); _reveiller(); });
      e.observateurTaille.observe(e.haut);
      e.observateurTaille.observe(e.cv);
      if (e.bandeau) e.observateurTaille.observe(e.bandeau);
      V.poserEtat("_observateursTaille", _observateursTaille + 1);
    }
    // Filtres de la carte changés (ici ou en 2D) : la scène est revue à l'image suivante, une fois même si
    // plusieurs cases changent d'un coup (« Tout masquer ») ; refaite seulement si leur état a changé (_imageCorps).
    if (window.FilterPanel && typeof window.FilterPanel.onChange === "function") {
      e.desabonner = window.FilterPanel.onChange(function () { if (_e) _e.filtresCarte = true; });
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
  // js/ktaAddons.js), chargé à la première fois (script classique, même origine, mis en cache par sw.js au premier
  // lancement). L'add-on s'inscrit dans window.KtaAddons[<nom>] = { lancer() } ; c'est lui qui décide s'il démarre
  // (refus, confirmation) puis se greffe (greffer). Un code répété pendant la lecture du manifeste ou le chargement
  // ne lance qu'une fois.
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
      return window.ktaConfirm("", { titre: _t("vue3d.addons"),
        okLabel: _t("vue3d.addonsLancer"), choix: choix }).then(function (oui) {
        return oui ? vis.filter(function (m) { return m.nom === choix.valeur; })[0] || null : null;
      });
    }).then(function (m) {
      if (m) _lancerManifeste("nom:" + m.nom, function () { return Promise.resolve(m); });
    });
  }

  Object.assign(V, { DESSIN, DESSIN_AVALER, GROUPES_DESSIN, TAPE, _ajusterAnnuler, _ajusterFermerMenu, _ajusteur,
    _changerQualite,
    _guidageAttend, _miniCarteAttend,
    _appliquerFichesObjets, _appliquerGuidage, _appliquerMiniCarte, _arreterSurvol, _brancher, _dessinActif,
    _dessinPermis, _donneesMiniCarte, _etatDessin,
    _etatMiniCarte, _etatSurvol, _fichesObjets, _guidageMontre, _hebergerBandeau, _horsTrace, _insererAuSol,
    _itiMiniCarte, _itiSession, _itineraire, _lacherStick, _lecteurs, _libererChevrons, _libererMiniCarte, _lignesSol,
    _majApercu, _majBarreDessin, _majBarreSurvol, _majBoutonAddons, _majGuidage, _majMiniCarte, _majPlanSol,
    _majQualite, _majRechercheHaut, _majRepere, _majSousHaut, _majSurvol, _monterMiniCarte, _monterOutils, _agrandirMiniCarte,
    _montreDansScene, _noterFin, _objetAuPoint, _objetEnCours, _objetVu, _outilArme, _panneauVise, _placerMenuAjuster,
    _plaqueVisee, _pointVise, _qualite, _quitterDessin, _rayonEcran, _refusDessin, _rendreBandeau, _reprendreTuiles, _retirerMarqueurSurvol,
    _suivrePermisDessin, _survolMontre, _survolRaison, _traceEnCours, _urgenceEnCours, lancerSurvol, pauseSurvol, reglerQualite,
    viser, vitesseSurvol });
  V.partagerEtat("_observateursTaille", _observateursTaille, function (v) { _observateursTaille = v; });
})();
