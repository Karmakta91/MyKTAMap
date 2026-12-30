/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dNiveaux.js — niveaux de la vue 3D : voisins à leur altitude (réglage ⚙️ Niveaux), leurs passages et galeries
// inclinées, niveaux entremêlés et zones jonction (dalle), autres niveaux estompés, volumes des passages entre
// niveaux et caches par niveau (aller-retour sans rien recalculer). Partie de la vue 3D : espace partagé et contrats
// en tête de vue3d.js.

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { BLANC, DIM_ACCES, EPURE, Lot, MASSE, MASSE_SOL_SOMBRE, PLAQUE, POI_GALERIE, PORTAIL, RAFALE, RAILS,
    RAYON_CORPS, SOL, TUILE, VOLUME, _anneau, _cercle, _collecter, _construireTuile, _construireVolume, _contour,
    _contreParoi, _dansDebouche, _dansRing, _dessus, _dimAcces, _empreinteDonnees, _epaisseurLigne, _estLigne,
    _estMur, _filtrer, _hdActif, _heliceDe, _horsDebouchesActifs, _indexer, _joindreChatiere, _libererTuile, _metres,
    _monteIci, _origineMotif, _paroiPente, _paroiY, _pavesLigne, _pentesDuNiveau, _poiMasques, _pointsDuNiveau,
    _pointsMontres, _premierTag, _prisme, _razCompteurs, _reindexer, _rendrePlaque, _sceneChangee, _segmentsChatiere,
    _sigFiltres, _sommetPlafond, _suivreCartes, _surPente, _surPenteDe, _tab, _typeTraceMontre, _volumeAcces } = V;
  // Définis dans un fichier chargé après celui-ci : liés à la fin du chargement (V.aLier).
  let _auDessus, _centreScene, _degager, _distTuile, _fermerFiche, _fondEauNiveau, _gererTuiles, _hauteurDuNiveau,
    _horsTrace, _htmlFiche, _lecteurs, _lignesSol, _montreDansScene, _mouillable, _niveauPas, _niveauxEdition,
    _objetVu, _ouvrirFiche,
    _ouvrirFicheObjet, _paroiTexturee, _permisGreffe, _rayonScene, _rayons, _rocheEstompee, _tasEstompe, _traceEnCours;
  V.aLier.push(function () { ({ _auDessus, _centreScene, _degager, _distTuile, _fermerFiche, _fondEauNiveau,
    _gererTuiles, _hauteurDuNiveau, _horsTrace, _htmlFiche, _lecteurs, _lignesSol, _montreDansScene, _mouillable,
    _niveauPas, _niveauxEdition, _objetVu, _ouvrirFiche, _ouvrirFicheObjet, _paroiTexturee, _permisGreffe,
    _rayonScene, _rayons, _rocheEstompee, _tasEstompe, _traceEnCours } = V); });
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  // Transparents à hauteur d'yeux, réglage « Niveaux en transparence » : ceux des voisins d'abord, puis le voile du
  // niveau actif, avant ses propres transparents (eau, zones, rideaux).
  const ORDRE_FANTOME = -5, ORDRE_VOILE = -4;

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

  // Altitude (m) du sol du niveau n au-dessus de celui de la scène, et son côté (l'ordre de ▲▼) : la règle de la carte
  // (galerieEmprise.js > altitude, données incohérentes comprises).
  function _altitudeVoisin(n) {
    const G = window.KtaGalerie;
    return G && typeof G.altitude === "function" ? G.altitude(_e.niveau, n) : { dy: 0, dessus: _auDessus(n, _e.niveau) };
  }

  // Ce qui, hors du niveau, fait refaire un voisin : rendu, textures, données, filtres de la carte, greffe.
  function _sigVoisins() {
    const e = _e;
    return e.rendu + "|" + (e.textures === true) + "|" + _hdActif() + "|" + (e.donnees ? e.donnees.empreinte : "") + "|" +
      e.tuilesActives + "|" + _permisGreffe("traces") + "|" + _lignesSol() + "|" + _sigFiltres();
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
    // Géométrie : celle de e.sol, jamais libérée ici.
    if (v.plans) { e.scene.remove(v.plans.sol, v.plans.plafond, v.plans.dalle); _libererEmprise(v); v.plans = null; }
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
    if (v.plans) { e.scene.remove(v.plans.sol, v.plans.plafond, v.plans.dalle); _libererEmprise(v); v.plans = null; }
    (v.volumes || []).forEach(_libererVolume);
    v.volumes = []; v.volSig = null;
    if (!e.cachesNiveau) e.cachesNiveau = {};
    const m = e.cachesNiveau.voisins || (e.cachesNiveau.voisins = new Map());
    if (m.has(v.cle) && m.get(v.cle) !== v) _libererVoisin(m.get(v.cle));
    m.delete(v.cle);
    m.set(v.cle, v);
    e.sale = true;
  }

  // Dalles au-dessus du voisin n (hauteur h, dessus : son côté), vues de son niveau (_dallesDe dans son contexte).
  function _dallesVoisin(n, h, dessus) {
    return _avecVoisin({ niveau: n, hauteur: h, dessus: dessus, galerie: null, mixte: null }, null, _dallesDe);
  }

  // Signature d'un voisin (_voisinNeuf, _voisinsPreparer) : celle de la scène, son altitude, sa hauteur, ses
  // entremêlés et les faces de ses dalles (le ciel de ses eaux en part : _basDalleEntre).
  function _sigVoisin(sig, a, h, entre, dalles) {
    return sig + "|" + a.dy + "|" + h + "|" + _sigEntre(entre) + "|" + dalles.pas.join(",");
  }

  function _voisinNeuf(n, sig) {
    const e = _e, t0 = performance.now(), a = _altitudeVoisin(n), h = _hauteurDuNiveau(n);
    const entre = _entreDe(n, a.dy, h), dalles = _dallesVoisin(n, h, a.dessus);
    const v = { niveau: n, dy: a.dy, dessus: a.dessus, hauteur: h, galerie: null, mixte: null, plans: null,
      sig: _sigVoisin(sig, a, h, entre, dalles), entre: entre, dalles: dalles,
      plansCaches: _plansCaches(entre, h, n) };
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
      if (!tout && a && v.sig === _sigVoisin(sig, a, hv, _entreDe(v.niveau, a.dy, hv),
        _dallesVoisin(v.niveau, hv, a.dessus))) {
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
      dallesPas: e.dallesPas, dallesPasV: e.dallesPasV, dallesPasE: e.dallesPasE,
      zonesDecoupees: e.zonesDecoupees, rideaux: e.rideaux, facesRemblais: e.facesRemblais,
      facesEboulis: e.facesEboulis, rubans: e.rubans, liseres: e.liseres, zonesTube: e.zonesTube,
      poiTube: e.poiTube, halos: e.halos, itiChevrons: e.itiChevrons };
    const mats = {};
    MATS_GABARIT.forEach(function (k) { mats[k] = e.mats[k]; e.mats[k] = M[k]; });
    e.galerie = v.galerie; e.mixte = v.mixte; e.hauteur = v.hauteur;
    e.niveau = v.niveau; e.pentes = v.pentes || []; e.entre = v.entre || []; e.bitsPlans = _bitsVoisin(v.dessus);
    e.dyContexte = v.dy;
    const D = v.dalles || { pas: [], V: [], E: [] };
    e.dallesPas = D.pas; e.dallesPasV = D.V; e.dallesPasE = D.E;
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
    t.obj.children.forEach(function (o) { if (_vuSousPlafond(o.userData.famille)) o.visible = plafond; });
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

  // Matériau de la face du dessous d'une dalle (contrat de la dalle des niveaux entremêlés) : celui du plafond (vu
  // d'en bas ; `base` : "plafond" pour le plan d'un seul tenant, "plafondGalerie" pour les pièces du rendu galerie,
  // texture calée au monde), au gabarit du sol qu'elle porte (`masque` : ses bits, dessinée si aucun n'est posé).
  // 🩸 Peut être créé pendant la tuile d'un voisin (e.mats.plafond* y sont ses copies) : seul le gabarit diffère, et
  // il est reposé ici.
  function _matDalle(cle, masque, base) {
    const e = _e, b = e.mats[base || "plafond"];
    if (!e.matsDalle) e.matsDalle = {};
    let m = e.matsDalle[cle];
    if (!m) {
      m = e.matsDalle[cle] = b.clone();
      m.stencilWrite = true;
      m.stencilRef = 0;
      m.stencilFuncMask = masque;
      m.stencilFunc = THREE.EqualStencilFunc;
    }
    _suivreCartes(m, b);
    return m;
  }

  // Dalle sous le sol du niveau actif (e.dalleActif, m) : suit le sol, vue à hauteur d'yeux seulement.
  function _placerDalleActif(c) {
    const e = _e, d = e.dalle;
    if (!d) return;
    const vu = e.dalleActif > 0 && e.vue !== "plongee" && !e.galerie && e.sol.visible;
    if (d.visible !== vu) { d.visible = vu; e.sale = true; }
    if (!vu) return;
    d.material = _matDalle("actif", GABARIT.sol | GABARIT.transparence);
    d.position.set(c.x, -e.dalleActif, c.z);
    d.scale.copy(e.sol.scale);
  }

  // Épaisseur de la dalle sous le sol du voisin v, vue du niveau actif (e.entre), 0 sans dalle.
  function _dalleVoisin(v) {
    const o = (_e.entre || []).find(function (q) { return q.niveau === v.niveau; });
    return o && o.ep > 0 ? o.ep : 0;
  }

  // Sol et plafond d'un seul tenant des voisins (mixte, structures) : suivent le centre de la scène et la taille du
  // carré du niveau actif (_placerCamera) ; sous le sol d'un voisin du dessus entremêlé, sa dalle (mixte).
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
      const ep = v.dessus ? _dalleVoisin(v) : 0;
      if (!ep && !v.plans.dalle) return;
      if (!v.plans.dalle) {
        v.plans.dalle = new THREE.Mesh(e.sol.geometry, _matDalle("haut", GABARIT.vSolHaut | GABARIT.conduit));
        v.plans.dalle.renderOrder = ORDRE_DALLE.face;
        v.plans.dalle.userData.voisin = v.niveau;
        v.plans.dalle.userData.famille = "dalleEntre";
        e.scene.add(v.plans.dalle);
      }
      const dalle = v.plans.dalle;
      dalle.material = _matDalle("haut", GABARIT.vSolHaut | GABARIT.conduit);
      dalle.position.set(c.x, v.dy - ep, c.z);
      dalle.scale.copy(e.sol.scale);
      dalle.visible = ep > 0 && v.plans.sol.visible;
      _placerEmprise(v, ep);
    });
  }

  // Rendu structures, voisin du dessus entremêlé avec une dalle (contrat de la dalle) : hors de son emprise
  // (_empriseDessus), son sol et sa dalle sont troués (le niveau n'existe pas là) — quatre bandes de trou autour du
  // rectangle, à la hauteur du sol et à celle de la face du dessous (_capDalle) — et un flanc de pierre borde la dalle.
  // Construit une fois par emprise, épaisseur et altitude (v.plans.emprise, coordonnées du monde).
  function _placerEmprise(v, ep) {
    const e = _e, E = v.dessus && ep > 0 ? _empriseDessus(v.niveau) : null;
    const cle = E ? [E.x0, E.y0, E.x1, E.y1, ep, v.dy].map(function (q) { return q.toFixed(3); }).join(",") : "";
    if (v.plans.empriseCle !== cle) {
      _libererEmprise(v);
      v.plans.empriseCle = cle;
      if (E) {
        const sc = e.sc, x0 = E.x0 / sc, z0 = E.y0 / sc, x1 = E.x1 / sc, z1 = E.y1 / sc, L = 5000, y = v.dy - ep;
        const trous = {}, flancs = new Lot();
        trous[GABARIT.vSolHaut] = new Lot();
        [[[x0 - L, z0 - L], [x1 + L, z0 - L], [x1 + L, z0], [x0 - L, z0]],
          [[x0 - L, z1], [x1 + L, z1], [x1 + L, z1 + L], [x0 - L, z1 + L]],
          [[x0 - L, z0], [x0, z0], [x0, z1], [x0 - L, z1]],
          [[x1, z0], [x1 + L, z0], [x1 + L, z1], [x1, z1]]].forEach(function (r) {
          _platFan(trous[GABARIT.vSolHaut], r, v.dy);
          _capDalle(trous, GABARIT.vSolHaut, r, v.dy, ep);
        });
        // Tournés vers l'extérieur du rectangle, d'où on les voit (le trou).
        const c = [[x1, z0], [x0, z0], [x0, z1], [x1, z1]];
        for (let i = 0; i < 4; i++) _paroiY(flancs, c[i], c[(i + 1) % 4], y, v.dy, null);
        const g = new THREE.Group();
        _maillesTrous(trous, function (geo, mat, ordre) {
          const mt = new THREE.Mesh(geo, mat);
          mt.renderOrder = ordre;
          mt.userData.famille = "trou";
          g.add(mt);
        });
        _paroiTexturee();
        const mf = new THREE.Mesh(flancs.geometrie(), e.mats.paroi);
        mf.userData.famille = "dalleEntre";
        g.add(mf);
        g.userData.voisin = v.niveau;
        v.plans.emprise = g;
        e.scene.add(g);
      }
    }
    const g = v.plans.emprise;
    if (g) g.visible = !!v.plans.dalle && v.plans.dalle.visible;
  }

  function _libererEmprise(v) {
    const g = v.plans && v.plans.emprise;
    if (!g) return;
    _e.scene.remove(g);
    g.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
    v.plans.emprise = null;
  }


  // ── Niveaux entremêlés et zones jonction (lot D du multi-niveau en 3D) ─────────────────────────────────────────
  // ⚠️ contrat (décision produit) : deux niveaux MONTRÉS qui occupent la même tranche de hauteur (écart négatif,
  // getNiveauVertical) suivent l'UNION DES VIDES pour les parois et les plafonds : c'est ouvert dès que l'un des deux y
  // a un vide ; une paroi ou un plafond ne reste que là où les deux sont de la roche. Vide d'un niveau : ses pièces en
  // galerie, ses pièces et ses chambres en mixte, partout en structures (_videDe). Parois des tubes coupées dans la
  // tranche commune là où l'autre niveau a un vide derrière elles (_paroiEntre) ; plafond du dessous troué par le
  // gabarit au-dessus des pièces du dessus (_trousEntre, bits GABARIT) ; en structures, le plafond du dessous pris
  // dans la tranche du dessus n'est pas dessiné (_plansCaches). Les structures (piliers, murs, fronts) restent pleines :
  // celles d'un autre niveau qui montent dans notre tranche ARRÊTENT le pas (_niveauxQuiBloquent, _juger), quel que
  // soit le réglage « Niveaux » (masquer ne retire que le dessin) ; tout le reste suit le niveau actif. Plan sans écart
  // négatif : rien ne change ici.
  // ⚠️ contrat (décision produit) — UNE GALERIE DU DESSUS A TOUJOURS UN SOL (trois rendus) : sous chaque vide du
  // niveau du dessus, son sol est dessiné, avec l'épaisseur de la dalle, MÊME au-dessus d'un vide (tube, chambre) du
  // niveau du dessous. Le gabarit ne troue le sol du dessus au-dessus des pièces du dessous que là où le dessus est de
  // la roche (_trousEntre, _solGarde : pièce du dessous moins le vide du dessus) ; là, la galerie du dessous monte
  // librement dans la tranche commune. On ne passe de l'un à l'autre que par un trou explicite : sol abaissé qui
  // débouche, zone jonction (trémie), passage de niveau (POI jonction, ▲▼) ; ils percent le sol et sa dalle
  // (ORDRE_DALLE : percement sans parallaxe). Rendu structures (vide partout, aucune pièce) : le sol du dessus et
  // sa dalle couvrent l'EMPRISE du niveau du dessus (_empriseDessus : boîte de ses calques image ; sans calque, ou
  // niveau 0, tout le plan) ; un voisin du dessus est troué hors de son emprise, bordé d'un flanc (_placerEmprise).
  // Le niveau du dessous y est donc fermé à hauteur de dalle tant qu'aucun trou explicite n'est posé (décision
  // produit). Niveau actif au-dessus : son sol (celui qu'on marche) reste dessiné sur tout le plan, emprise ou non.
  // 🩸 Entre deux niveaux montrés autres que le niveau actif (« Tous »), seules les parois sont coupées : le gabarit n'a
  // qu'un bit par côté pour les sols et plafonds des voisins. Une chambre du dessus (mixte, sans contour) est retirée
  // du trou par cases de DALLE_ENTRE.caseChambre m (bord en escalier, flancs compris).
  // ⚠️ contrat (décision produit) — DALLE sous le sol du dessus : là où ce sol passe au-dessus du vide du niveau du
  // dessous, il a l'épaisseur du plancher RÉGLÉ du niveau du dessus (getNiveauVertical().plancherM,
  // sourcePlancher ≠ "defaut") ; sans réglage, DALLE_ENTRE.defaut (0,5 m : les 2 m par défaut du plancher, pensés pour
  // des niveaux éloignés, faisaient ramper partout entre deux niveaux entremêlés), bornée : sa face du dessous reste au
  // moins DALLE_ENTRE.passage au-dessus du sol du dessous. Moins de place que cela : pas de dalle, et le sol du dessus
  // reste troué au-dessus de toutes les pièces du dessous (union des vides) ; jamais sous ce sol, jamais la galerie
  // fermée. Trois rendus (_epDalleEntre).
  // Dessin. Face du dessous : mixte et structures, d'un seul tenant (e.dalle, v.plans.dalle) au gabarit du sol du
  // dessus ; galerie, pièces du dessous ∩ pièces du dessus (_dallesGalerie). Flancs : au bord de chaque trou là où la dalle continue
  // (_flancsTrou) ; mixte, aussi le long des tubes du dessous qui bordent la roche ou une chambre (_flancsDalleEntre).
  // Entre le niveau actif et un niveau montré seulement.
  // Marche, niveau actif dessous (e.dallesPas, _basDalleEntre) : plafond = face du dessous partout où le sol du dessus
  // n'est pas troué (dans un tube du dessous : sous le vide du dessus seulement ; structures : dans son emprise) ;
  // vide = dalle − sol local, la règle de la masse au sol (_videMasse, _oeilMasse, _masseBloque : debout, courbé, à
  // plat ventre), quel que soit le réglage « Niveaux » (comme les structures). L'itinéraire de la carte ne la voit pas. Garde-fous :
  // scripts/smoke/checkup-vue-3d.js > sectionDalle, sectionDalleDessus.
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
  // Dalle (contrat ci-dessus) : passage laissé sous elle (m) = MASSE.ramper + MASSE.marge, on y passe à plat ventre,
  // l'œil sous la face ; épaisseur sans plancher réglé (m) ; flancs décollés des parois du dessous vers la roche (m), comme une paroi coupée.
  // L'épaisseur par défaut vient de config.js (DALLE_ENTRE_DEFAUT, la valeur qu'affiche la table des niveaux) ;
  // caseChambre : côté des cases qui retirent une chambre du dessus d'un trou (m).
  const DALLE_ENTRE = { passage: MASSE.ramper + MASSE.marge,
    defaut: Number(window.DALLE_ENTRE_DEFAUT) > 0 ? Number(window.DALLE_ENTRE_DEFAUT) : 0.5, decolle: 0.02, sonde: 0.05,
    caseChambre: 0.5 };
  // Bits du gabarit (stencil) : bouches et trous du sol et du plafond du niveau actif (1, 2), sols et plafonds des
  // voisins du dessus (4, 8) et du dessous (16, 32), conduit dans la roche du dessus (64 : bouche d'un passage,
  // _sommetPlafond). Chaque matériau ne lit et n'écrit que ses bits.
  const GABARIT = { sol: 1, plafond: 2, vSolHaut: 4, vPlafHaut: 8, vSolBas: 16, vPlafBas: 32, conduit: 64,
    transparence: 128 };
  // ⚠️ contrat (décision produit) — la dalle est un VOLUME, percée sans parallaxe : son sol et sa face du dessous
  // sont deux plans à deux hauteurs ; un trou plat posé à une seule hauteur se décalait sur l'autre selon l'œil.
  // Chaque ouverture (trou de l'union des vides, sol abaissé qui débouche, zone jonction, galerie inclinée, passage,
  // bord de l'emprise) pose son trou à la hauteur du sol (ordre −1, lu par le sol) ET à celle de la face du dessous
  // (_capDalle) ; les faces du dessous se dessinent entre la pose et l'effacement de ces derniers (ORDRE_DALLE :
  // cap → face → effacer, avant les trous du sol), chacune trouée à sa propre hauteur. Leur tranche (flancs, pans du
  // débouché, faces de la zone jonction, parois du passage ou de la galerie inclinée) ferme le percement. Seuls les
  // sols qui portent une dalle en ont : GABARIT.sol (niveau actif au-dessus) et GABARIT.vSolHaut (voisin du dessus).
  // 🩸 Une face du dessous transparente quitterait l'ordre des opaques (trous du sol à la place des siens) : jamais
  // estompée. Le bit GABARIT.transparence (posé à l'ordre −1) ne la touche pas : jamais vers un niveau entremêlé.
  const ORDRE_DALLE = { cap: -3, face: -2.5, effacer: -2 };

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

  // Épaisseur (m) de la dalle sous le sol du niveau n, posé à d m au-dessus du sol d'un niveau entremêlé de hauteur hD
  // (contrat ci-dessus) ; 0 sans dalle (sol hors de la tranche, place sous la borne).
  function _epDalleEntre(n, d, hD) {
    if (!(d > ENTRE.eps) || !(d < hD - ENTRE.eps)) return 0;
    const v = typeof window.getNiveauVertical === "function" ? window.getNiveauVertical(n) : null;
    const pl = v && v.sourcePlancher && v.sourcePlancher !== "defaut" && v.plancherM > 0 ? v.plancherM
      : DALLE_ENTRE.defaut;
    const bas = Math.max(d - pl, DALLE_ENTRE.passage);
    return bas < d - ENTRE.eps ? d - bas : 0;
  }

  // Rendu structures : emprise du niveau n (rectangle { x0, y0, x1, y1 } px plan) = union des boîtes de ses calques
  // image, affichés ou non (map.js > ktaEmpriseCalques) ; null = tout le plan (niveau 0, dont l'image est celle du
  // plan, ou niveau sans calque). Autres rendus : null (le vide du niveau suit ses pièces, _videDe).
  function _empriseDessus(n) {
    if (_e.rendu !== "structures" || n === 0 || typeof window.ktaEmpriseCalques !== "function") return null;
    const r = window.ktaEmpriseCalques(n);
    return r && r.x1 > r.x0 && r.y1 > r.y0 ? r : null;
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
      // Dalle sous son sol (contrat de la dalle) quand il passe dans notre tranche et que nos tuiles portent ses trous
      // (bits) : ses flancs, et en galerie ses faces du dessous, sont dans nos tuiles.
      const ep = bits ? _epDalleEntre(o.n, d, hN) : 0;
      out.push({ niveau: o.n, d: d, h: o.h, y0: y0, y1: y1, V: _videDe(o.n), bits: bits, ep: ep });
    });
    return out;
  }

  function _sigEntre(l) {
    return (l || []).map(function (o) {
      return o.niveau + ":" + o.d.toFixed(3) + ":" + o.h + (o.ep ? ":" + o.ep.toFixed(3) : "");
    }).join(",");
  }

  // Rendu structures : plafond du niveau n (hauteur h) pris dans la tranche d'un niveau entremêlé du dessus → non
  // dessiné ; son sol pris dans celle d'un niveau du dessous, seulement s'il n'a pas de dalle (place sous la borne :
  // contrat, une galerie du dessus a toujours un sol).
  function _plansCaches(L, h, n) {
    const r = { sol: false, plafond: false };
    if (_e.rendu !== "structures") return r;
    (L || []).forEach(function (o) {
      if (o.d < -ENTRE.eps && o.d + o.h > ENTRE.eps && !(_epDalleEntre(n, -o.d, o.h) > 0)) r.sol = true;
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
    e.dallesPas = _dallesPas();
    // Dalle sous notre sol, au-dessus d'un niveau montré du dessous : la plus mince (sa borne la plus haute).
    e.dalleActif = 0;
    L.forEach(function (o) {
      if (!(o.d < -ENTRE.eps)) return;
      const ep = _epDalleEntre(e.niveau, -o.d, o.h);
      if (ep > 0) e.dalleActif = e.dalleActif ? Math.min(e.dalleActif, ep) : ep;
    });
    const sig = _sigEntre(L) + "|" + e.rendu + "|" + tremie + "|" + deb + "|" + e.dalleActif.toFixed(3) + "|" +
      e.dallesPas.join(",") + "|" + JSON.stringify(e.dallesPasE);
    e.entre = L;
    e.plansCaches = _plansCaches(L, e.hauteur, e.niveau);
    e.autresBloquent = _niveauxQuiBloquent();
    const change = e.entreSig !== undefined && e.entreSig !== sig;
    e.entreSig = sig;
    return change;
  }

  // Niveaux dont les structures arrêtent le pas au niveau actif : leur tranche [sol, plafond] recoupe la nôtre
  // (décision produit), montrés ou non, des deux côtés. Rendu galerie : aucun (les structures n'y bloquent pas).
  // ⚠️ contrat : la règle de la carte 2D (galerieEmprise.js > niveauxQuiRecoupent), qui grise les mêmes quand leur
  // niveau n'est pas affiché.
  function _niveauxQuiBloquent() {
    const e = _e, G = window.KtaGalerie;
    if (!Number.isInteger(e.niveau) || e.rendu === "galerie" || !G || typeof G.niveauxQuiRecoupent !== "function") {
      return [];
    }
    return G.niveauxQuiRecoupent(e.niveau, _niveauxEdition(), e.hauteur).map(function (o) { return o.niveau; });
  }

  // Faces du dessous des dalles au-dessus du niveau du contexte (e.niveau, e.hauteur : le niveau actif, ou un voisin)
  // → { pas (m, repère de ce niveau), V (le vide du niveau de chacune, _videDe), E (son emprise en rendu structures,
  // _empriseDessus, null = tout le plan) }, montrées ou non (contrat de la dalle : la marche ne suit pas le réglage
  // « Niveaux »). Ne touche pas la scène.
  function _dallesDe() {
    const e = _e, r = { pas: [], V: [], E: [] };
    if (!Number.isInteger(e.niveau)) return r;
    _niveauxEdition().forEach(function (n) {
      if (n === e.niveau) return;
      const a = _altitudeVoisin(n);
      if (!a.dessus) return;
      const ep = _epDalleEntre(n, a.dy, e.hauteur);
      if (!(ep > 0)) return;
      r.pas.push(+(a.dy - ep).toFixed(4));
      r.V.push(_videDe(n));
      r.E.push(_empriseDessus(n));
    });
    return r;
  }

  // Dalles au-dessus du niveau actif (_dallesDe) : e.dallesPasV et e.dallesPasE posés, les faces rendues.
  function _dallesPas() {
    const e = _e, r = _dallesDe();
    e.dallesPasV = r.V; e.dallesPasE = r.E;
    return r.pas;
  }

  // Face du dessous de la dalle la plus basse au-dessus de (x, z) m, niveau du contexte (niveau actif, ou voisin
  // pendant la construction de ses tuiles : _construireTuileVoisin pose ses dalles, v.dalles) ; Infinity sans dalle.
  // Là où le sol du dessus est troué (contrat : dans un tube du niveau, hors du vide du dessus), pas de dalle ; en
  // galerie, le sol du dessus n'existe que dans son vide. Galerie inclinée, débouché : écartés par _videMasse.
  // 🩸 Le ciel d'une eau creusée en part (vue3dEau.js > _cielBassin) : sans les dalles du voisin, l'eau d'un niveau
  // entremêlé du dessous, construite comme voisin, partait de sa hauteur nominale et son ciel sortait du sol du dessus.
  // Hors des tubes du niveau (roche, galerie comme mixte), la dalle vaut partout : sinon le ciel d'une eau dessinée
  // au-delà d'une paroi remontait à la hauteur nominale, et ses triangles à cheval sur la paroi pointaient dans la
  // galerie du dessus.
  function _basDalleEntre(x, z) {
    const e = _e, l = e.dallesPas;
    if (!l || !l.length) return Infinity;
    const m = e.mixte || e.galerie, px = x * e.sc, pz = z * e.sc;
    const tube = !!(m && m.pieces.length && m.dedans(px, pz));
    let bas = Infinity;
    l.forEach(function (y, i) {
      const V = (e.dallesPasV || [])[i], E = (e.dallesPasE || [])[i];
      if ((tube || !m) && !(V && V.vide(px, pz))) return;
      if (E && !(px >= E.x0 && px <= E.x1 && pz >= E.y0 && pz <= E.y1)) return;
      if (y < bas) bas = y;
    });
    return bas;
  }

  // Flancs des dalles des niveaux entremêlés du dessus (contexte e.entre, o.ep) le long des pièces `idx` du modèle m :
  // de la face du dessous au sol du dessus, sur chaque côté qui borde la roche ou une chambre (jamais entre deux
  // pièces), décollés de DALLE_ENTRE.decolle vers l'extérieur (derrière la paroi du tube quand elle est là).
  function _flancsDalleEntre(lot, m, idx) {
    const e = _e, L = (e.entre || []).filter(function (o) { return o.ep > 0; });
    if (!L.length || !m) return 0;
    const sc = e.sc, s = DALLE_ENTRE.sonde * sc;
    let n = 0;
    idx.forEach(function (i) {
      const Q = m.pieces[i].pts;
      for (let k = 0, j = Q.length - 1; k < Q.length; j = k++) {
        const ax = Q[j][0], ay = Q[j][1], bx = Q[k][0], by = Q[k][1], l = Math.hypot(bx - ax, by - ay);
        if (l < 1e-6) continue;
        let nx = (by - ay) / l, ny = -(bx - ax) / l;
        const mx = (ax + bx) / 2, my = (ay + by) / 2;
        if (m.dedans(mx + nx * s, my + ny * s)) { nx = -nx; ny = -ny; }
        if (m.dedans(mx + nx * s, my + ny * s)) continue;
        const ox = nx * DALLE_ENTRE.decolle, oz = ny * DALLE_ENTRE.decolle;
        L.forEach(function (o) {
          _paroiY(lot, [ax / sc + ox, ay / sc + oz], [bx / sc + ox, by / sc + oz], o.d - o.ep, o.d, null);
          n++;
        });
      }
    });
    return n;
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
      let u = m && p0 ? _origineMotif([[p0.x / e.sc, p0.y / e.sc]], m) : 0;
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
  // `idx` du modèle m, dans notre tranche [0, h] : le plafond du dessous au-dessus de toutes nos pièces ; le sol du
  // dessus au-dessus de nos pièces moins son vide (contrat : une galerie du dessus a toujours un sol, _solGarde), ou
  // de toutes nos pièces s'il n'a pas de dalle (place sous la borne). `flancs` (Lot) : flancs de sa dalle au bord de
  // ces trous (_flancsTrou). Rend le nombre de flancs. Le trou du sol est posé à sa hauteur, celui de la face du
  // dessous de sa dalle à la sienne (_capDalle : contrat de la dalle, percement sans parallaxe).
  function _trousEntre(trous, m, idx, h, flancs) {
    const e = _e, L = e.entre;
    let n = 0;
    if (!L || !L.length || !m) return n;
    L.forEach(function (o) {
      if (!o.bits) return;
      const ep = o.ep > 0 ? o.ep : 0;
      [[o.d, o.bits.sol, true], [o.d + o.h, o.bits.plafond, false]].forEach(function (q) {
        if (!(q[0] > ENTRE.eps && q[0] < h - ENTRE.eps)) return;
        const lot = trous[q[1]] || (trous[q[1]] = new Lot());
        idx.forEach(function (i) {
          const ring = _metres(m.pieces[i].pts, e.sc);
          if (!q[2] || !ep) { _platFan(lot, ring, q[0]); return; }
          _solGarde(ring, o.V).forEach(function (r) {
            _platFan(lot, r, o.d);
            _capDalle(trous, q[1], r, o.d, ep);
            if (flancs) n += _flancsTrou(flancs, r, m, o);
          });
        });
      });
    });
    return n;
  }

  // ── Trous du sol du dessus (contrat : une galerie du dessus a toujours un sol) ──────────────────────────────────
  // Polygones convexes en mètres [[x, z]] ; les pièces des modèles de galerie sont convexes (galerieEmprise.js >
  // dansPiece).
  function _aireM(P) {
    let a = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += P[j][0] * P[i][1] - P[i][0] * P[j][1];
    return a / 2;
  }

  function _centreConvexe(P) {
    let x = 0, z = 0;
    P.forEach(function (p) { x += p[0]; z += p[1]; });
    return [x / P.length, z / P.length];
  }

  // Polygone convexe P coupé par la droite a → b : garde le côté où (b − a) × (p − a) a le signe de `s` → polygone
  // ou null (vide ou sans aire).
  function _couperConvexe(P, a, b, s) {
    const out = [], ux = b[0] - a[0], uz = b[1] - a[1];
    const cote = function (p) { return s * (ux * (p[1] - a[1]) - uz * (p[0] - a[0])); };
    for (let i = 0; i < P.length; i++) {
      const p = P[i], q = P[(i + 1) % P.length], cp = cote(p), cq = cote(q);
      if (cp >= 0) out.push(p);
      if ((cp > 0 && cq < 0) || (cp < 0 && cq > 0)) {
        const t = cp / (cp - cq);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    return out.length >= 3 && Math.abs(_aireM(out)) > 1e-6 ? out : null;
  }

  function _boiteM(P) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    P.forEach(function (p) {
      b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]);
      b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]);
    });
    return b;
  }

  // Signe du côté intérieur du bord i du convexe Q (centre c) pour _couperConvexe.
  function _signeDedans(Q, i, c) {
    const a = Q[i], b = Q[(i + 1) % Q.length];
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) >= 0 ? 1 : -1;
  }

  // P ∩ Q (convexes) → polygone convexe ou null.
  function _interConvexe(P, Q) {
    const c = _centreConvexe(Q);
    let r = P;
    for (let i = 0; i < Q.length && r; i++) r = _couperConvexe(r, Q[i], Q[(i + 1) % Q.length], _signeDedans(Q, i, c));
    return r;
  }

  // P \ Q (convexes) → polygones convexes : la part de P hors de chaque bord de Q, dans les bords précédents.
  function _moinsConvexe(P, Q) {
    const bp = _boiteM(P), bq = _boiteM(Q);
    if (bp[2] <= bq[0] || bq[2] <= bp[0] || bp[3] <= bq[1] || bq[3] <= bp[1]) return [P];
    const c = _centreConvexe(Q), out = [];
    let r = P;
    for (let i = 0; i < Q.length && r; i++) {
      const s = _signeDedans(Q, i, c), a = Q[i], b = Q[(i + 1) % Q.length];
      const dehors = _couperConvexe(r, a, b, -s);
      if (dehors) out.push(dehors);
      r = _couperConvexe(r, a, b, s);
    }
    return out;
  }

  // Part de la pièce `ring` (m) du dessous où le sol du dessus est troué : hors du vide V du dessus (_videDe) — ses
  // pièces exactement, ses chambres (mixte, sans contour) par cases de DALLE_ENTRE.caseChambre → polygones convexes.
  function _solGarde(ring, V) {
    const e = _e, sc = e.sc, U = V && V.m;
    if (!U || !U.pieces.length) return V && V.partout ? [] : [ring];
    const b = _boiteM(ring);
    let res = [ring];
    U.piecesPres(b[0] * sc, b[1] * sc, b[2] * sc, b[3] * sc).forEach(function (j) {
      const Q = _metres(U.pieces[j].pts, sc);
      res = res.reduce(function (acc, P) { return acc.concat(_moinsConvexe(P, Q)); }, []);
    });
    if (!V.mixte || !res.length) return res;
    const k = DALLE_ENTRE.caseChambre, out = [];
    res.forEach(function (P) {
      const bb = _boiteM(P), cases = [];
      let touche = false;
      for (let x = Math.floor(bb[0] / k) * k; x < bb[2]; x += k) {
        for (let z = Math.floor(bb[1] / k) * k; z < bb[3]; z += k) {
          const I = _interConvexe(P, [[x, z], [x + k, z], [x + k, z + k], [x, z + k]]);
          if (!I) continue;
          const c = _centreConvexe(I);
          if (U.enChambre(c[0] * sc, c[1] * sc)) touche = true;
          else cases.push(I);
        }
      }
      if (!touche) out.push(P);
      else Array.prototype.push.apply(out, cases);
    });
    return out;
  }

  // Flancs de la dalle du niveau o (contexte e.entre) au bord du trou r (m, polygone de _solGarde) : sur chaque côté
  // où la dalle continue (juste au-delà : une de nos pièces m et le vide du dessus), de la face du dessous au sol du
  // dessus, tournés vers le trou. Rend le nombre de flancs posés.
  function _flancsTrou(lot, r, m, o) {
    const sc = _e.sc, c = _centreConvexe(r), s = DALLE_ENTRE.sonde;
    let n = 0;
    for (let i = 0; i < r.length; i++) {
      let p = r[i], q = r[(i + 1) % r.length];
      const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
      if (l < 1e-4) continue;
      const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
      let nx = -dz / l, nz = dx / l;
      if (nx * (c[0] - mx) + nz * (c[1] - mz) < 0) { nx = -nx; nz = -nz; const t = p; p = q; q = t; }
      const bx = (mx - nx * s) * sc, bz = (mz - nz * s) * sc;
      if (!m.dedans(bx, bz) || !o.V.vide(bx, bz)) continue;
      _paroiY(lot, p, q, o.d - o.ep, o.d, null);
      n++;
    }
    return n;
  }

  // Rendu galerie (pas de plan d'un seul tenant) : faces du dessous des dalles des niveaux entremêlés du dessus
  // (contexte e.entre, o.ep) sous leurs pièces, au-dessus de nos pièces `idx` du modèle m (pièce ∩ pièce), au gabarit
  // du sol qu'elles portent (un débouché les troue) → { cle de _matDalleGalerie: Lot }.
  function _dallesGalerie(m, idx) {
    const e = _e, sc = e.sc, out = {}, g = SOL.m;
    (e.entre || []).forEach(function (o) {
      if (!(o.ep > 0) || !o.bits || !(o.d > ENTRE.eps) || !o.V || !o.V.m || !o.V.m.pieces.length) return;
      const cle = o.bits.sol === GABARIT.sol ? "galerieActif" : "galerieHaut", U = o.V.m, y = o.d - o.ep;
      const lot = out[cle] || (out[cle] = new Lot());
      idx.forEach(function (i) {
        const P = _metres(m.pieces[i].pts, sc), b = _boiteM(P);
        U.piecesPres(b[0] * sc, b[1] * sc, b[2] * sc, b[3] * sc).forEach(function (j) {
          const I = _interConvexe(P, _metres(U.pieces[j].pts, sc));
          if (!I) return;
          for (let k = 1; k + 1 < I.length; k++) {
            const a = I[0], bb = I[k], cc = I[k + 1];
            lot.tri([a[0], y, a[1]], [bb[0], y, bb[1]], [cc[0], y, cc[1]], [0, -1, 0], BLANC,
              [a[0] / g, a[1] / g, bb[0] / g, bb[1] / g, cc[0] / g, cc[1] / g]);
          }
        });
      });
    });
    return out;
  }

  // Matériau des faces de _dallesGalerie ("galerieActif" : sous le sol du niveau actif, dans les tuiles d'un voisin
  // du dessous ; "galerieHaut" : sous celui d'un voisin du dessus).
  function _matDalleGalerie(cle) {
    return cle === "galerieActif" ? _matDalle(cle, GABARIT.sol | GABARIT.transparence, "plafondGalerie")
      : _matDalle(cle, GABARIT.vSolHaut | GABARIT.conduit, "plafondGalerie");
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

  // Trou de la face du dessous d'une dalle (contrat de la dalle : percement) : posé (ORDRE_DALLE.cap) puis effacé
  // (ORDRE_DALLE.effacer, sans test de profondeur : tout ce qu'il a posé) autour du dessin des faces du dessous.
  function _matsCapDalle(bit) {
    const e = _e;
    if (!e.matsCapDalle) e.matsCapDalle = {};
    let m = e.matsCapDalle[bit];
    if (!m) {
      const base = { colorWrite: false, depthWrite: false, side: THREE.DoubleSide, stencilWrite: true,
        stencilRef: bit, stencilWriteMask: bit, stencilFunc: THREE.AlwaysStencilFunc };
      m = e.matsCapDalle[bit] = {
        poser: new THREE.MeshBasicMaterial(Object.assign({ stencilZPass: THREE.ReplaceStencilOp }, base)),
        effacer: new THREE.MeshBasicMaterial(Object.assign({ depthTest: false, stencilFail: THREE.ZeroStencilOp,
          stencilZFail: THREE.ZeroStencilOp, stencilZPass: THREE.ZeroStencilOp }, base))
      };
    }
    return m;
  }

  // Trou de la face du dessous de la dalle (épaisseur ep) sous le sol troué au bit `bit` à la hauteur y : le contour
  // `ring` (m) à y − ep, dans le lot "d<bit>" de `trous`. Rien sans dalle ni pour un sol qui n'en porte pas.
  function _capDalle(trous, bit, ring, y, ep) {
    if (!(ep > 0) || (bit !== GABARIT.sol && bit !== GABARIT.vSolHaut)) return;
    const cle = "d" + bit;
    _platFan(trous[cle] || (trous[cle] = new Lot()), ring, y - ep);
  }

  // Maillages des trous `trous` ({ bit | "d<bit>": Lot }) → ajouter(géométrie, matériau, ordre) pour chacun : trou du
  // gabarit (ordre −1), ou trou d'une face du dessous posé puis effacé (_matsCapDalle).
  function _maillesTrous(trous, ajouter) {
    Object.keys(trous).forEach(function (b) {
      const g = trous[b].geometrie();
      if (!g) return;
      if (b.charAt(0) !== "d") { ajouter(g, _matTrou(Number(b)), -1); return; }
      const m = _matsCapDalle(Number(b.slice(1)));
      ajouter(g, m.poser, ORDRE_DALLE.cap);
      ajouter(g, m.effacer, ORDRE_DALLE.effacer);
    });
  }

  // Maillages des trous dans le groupe d'une tuile (dessinés avant tout, sans couleur ni profondeur).
  function _ajouterTrous(groupe, trous) {
    _maillesTrous(trous, function (g, mat, ordre) {
      const me = new THREE.Mesh(g, mat);
      me.renderOrder = ordre;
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
      // 🩸 Dessus d'un remblai : sans le recul du sol qu'il copie (vue3dTextures.js > SOL_RECULE), sinon rien ne départage
      // les deux au pied d'une rampe.
      e.matsPente.solMasse.polygonOffset = false;
      // Rendu enrichi : mouillés le long de l'eau, comme le sol du niveau.
      _mouillable(e.matsPente.sol);
      _mouillable(e.matsPente.solMasse);
      _mouillable(e.matsPente.plafond, "toit");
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
    // Dalle sous le sol du plus haut des deux niveaux (contrat de la dalle) : dehors, là où les deux ont un vide, le
    // vide du plus bas s'arrête à sa face du dessous ; la face du bord ferme alors la tranche du percement.
    const epHaut = p.dY > 0 ? _epDalleEntre(p.autre, p.dY, h) : p.dY < 0 ? _epDalleEntre(e.niveau, -p.dY, p.hB) : 0;
    const dehors = function (x, zz) {
      const l = [], q = _surPenteDe(p, x, zz);
      const ici = Vici.partout || Vici.vide(x * e.sc, zz * e.sc);
      const autre = Vautre.partout || Vautre.vide(x * e.sc, zz * e.sc);
      const coupe = ici && autre && epHaut > 0;
      if (ici) l.push([0, coupe && p.dY > 0 ? Math.min(h, p.dY - epHaut) : h]);
      if (autre) l.push([p.dY, coupe && p.dY < 0 ? Math.min(p.dY + p.hB, -epHaut) : p.dY + p.hB]);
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
    // Faces du dessous des dalles traversées, à leur hauteur (contrat de la dalle : percement).
    const face = function (bit, y, ep) {
      if (ep > 0 && (bit === GABARIT.sol || bit === GABARIT.vSolHaut)) trou("d" + bit, y - ep);
    };
    if (p.dY < 0) face(bits.sol, 0, epHaut);
    // 🩸 Voisins lus à leur source (_montresAlt), jamais e.voisins : les tuiles du niveau actif sont construites AVANT
    // _voisinsPreparer (_reindexer) ; à l'ouverture e.voisins est vide, après une galerie inclinée ce sont ceux de
    // l'ancien niveau, et le sol du niveau d'arrivée passait en travers de la zone pendant la montée.
    if (!e.dyContexte) {
      _montresAlt().forEach(function (v) {
        if (v.actif) return;
        const b = _bitsVoisin(v.dessus), ys = v.dy + v.h;
        if (v.dy > fmin + ENTRE.eps && v.dy < cmax - ENTRE.eps) {
          trou(b.sol, v.dy);
          if (v.dessus) face(b.sol, v.dy, _epDalleEntre(v.n, v.dy, h));
        }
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
    const z = window.KtaGalerie.zonesBloquent(segs, n, { x: x0, y: y0 }, e.rendu, _poiMasques());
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
    const z = window.KtaGalerie.zonesBloquent(segs, n, { x: x0, y: y0 }, e.rendu, _poiMasques());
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
  // `dir` [dx, dy, dz] (vers le haut par défaut) → { vu: { y, dist, mat, voisin, u (texture) } | null,
  // faces : les 6 premières }.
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
    // Gabarit rejoué dans l'ordre du dessin de three.js (opaques puis transparents, chacun par renderOrder) : un trou
    // pose ses bits, un effacement (_matsCapDalle) les retire, chaque surface lit l'état à son tour (contrat de la
    // dalle : percement). Profondeur ignorée : les trous se dessinent avant ce qu'ils masquent.
    let bits = 0, etat = 0;
    const vue = new Map();
    const rang = function (o) { return (o.material.transparent ? 1e6 : 0) + o.renderOrder; };
    hits.map(function (h, i) { return { h: h, i: i }; }).sort(function (a, b) {
      return (rang(a.h.object) - rang(b.h.object)) || (a.i - b.i);
    }).forEach(function (q) {
      const m = q.h.object.material;
      if (m.stencilWrite && m.stencilFunc === THREE.AlwaysStencilFunc) {
        if (m.stencilZPass === THREE.ZeroStencilOp) etat &= ~m.stencilWriteMask;
        else { etat |= m.stencilRef; bits |= m.stencilRef; }
        return;
      }
      let ok = m.colorWrite !== false;
      if (ok && m.stencilWrite && m.stencilFunc === THREE.NotEqualStencilFunc) {
        ok = !(etat & m.stencilFuncMask & m.stencilRef);
      } else if (ok && m.stencilWrite && m.stencilFunc === THREE.EqualStencilFunc) {
        ok = (etat & m.stencilFuncMask) === m.stencilRef;
      }
      vue.set(q.h, ok);
    });
    const faces = hits.filter(function (h) { return vue.get(h) === true; }).map(function (h) {
      let v = null;
      for (let q = h.object; q && v === null; q = q.parent) if (q.userData.voisin !== undefined) v = q.userData.voisin;
      return { y: +h.point.y.toFixed(3), dist: +h.distance.toFixed(3), mat: nomMat(h.object.material),
        famille: h.object.userData.famille || null, voisin: v, u: h.uv ? h.uv.x : null };
    });
    return { vu: faces[0] || null, faces: faces.slice(0, 6), bits: bits };
  }

  // Relevé (checkup) : contexte entremêlé, parois dessinées (repère du niveau actif, voisins décalés de leur
  // altitude), trous, plans cachés, structures posées sur une pente, dalles (faces du dessous, flancs, marche).
  function entremeles() {
    if (!_e) return null;
    const e = _e, parois = [];
    let trous = 0, flancs = 0;
    const lire = function (t, dy, niveau) {
      (t.paroisY || []).forEach(function (w) {
        parois.push({ niveau: niveau, x0: +w[0].toFixed(3), z0: +w[1].toFixed(3), x1: +w[2].toFixed(3),
          z1: +w[3].toFixed(3), y0: +(w[4] + dy).toFixed(3), y1: +(w[5] + dy).toFixed(3) });
      });
      t.obj.traverse(function (o) {
        if (o.isMesh && o.userData.famille === "trou") trous += o.geometry.attributes.position.count / 3;
      });
      flancs += t.flancsDalle || 0;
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
      dalles: { actif: +(e.dalleActif || 0).toFixed(3),
        actifY: e.dalle && e.dalle.visible ? +e.dalle.position.y.toFixed(3) : null, pas: (e.dallesPas || []).slice(),
        voisins: (e.voisins || []).filter(function (v) { return v.plans && v.plans.dalle; }).map(function (v) {
          return { niveau: v.niveau, y: +v.plans.dalle.position.y.toFixed(3), vue: v.plans.dalle.visible };
        }), flancs: flancs },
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
      if (m === e.mats.roche) _rocheEstompee(a);
      else if (m === e.mats.eboulis || m === e.mats.remblais) _tasEstompe(a, m === e.mats.eboulis ? "eboulis" : "remblais");
      e.matsEstompes.set(cle, a);
    }
    if (!a) {
      a = m.clone();
      // 🩸 clone() ne reprend pas onBeforeCompile (hachures d'une zone inaccessible, _hachurer).
      if (Object.prototype.hasOwnProperty.call(m, "onBeforeCompile")) a.onBeforeCompile = m.onBeforeCompile;
      // … ni la clé de programme qui va avec : sans elle, la copie partagerait le programme d'un matériau sans ce
      // shader (eau, grain HD).
      if (Object.prototype.hasOwnProperty.call(m, "customProgramCacheKey")) {
        a.customProgramCacheKey = m.customProgramCacheKey;
      }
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
      // jour ne s'estompe pas. Face du dessous d'une dalle : lue entre ses trous (ORDRE_DALLE), opaque.
      if (o.userData.famille === "trou" || o.userData.famille === "masqueNiveau" ||
          o.userData.famille === "ciel" || o.renderOrder === ORDRE_DALLE.face) return;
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
      a.forceSinglePass = true;   // à plat, vu d'un seul côté : une passe, même image (vue3dEnrichi.js > _caseOmbre)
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

  // Familles montrées à hauteur d'yeux seulement, cachées en vue d'édition : plafonds, flancs des dalles des niveaux
  // entremêlés (leur face du dessous et le sol qui les porte n'y sont pas : un linteau resterait suspendu).
  function _vuSousPlafond(f) { return f === "plafond" || f === "dalleEntre"; }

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
        else if (_vuSousPlafond(o.userData.famille)) o.visible = plafond;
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

  // Version des données du plan (utils.js > ktaVersionDonneesPlan) → nombre, ou null sans elle (empreinte en repli).
  function _versionDonnees() {
    const f = window.ktaVersionDonneesPlan;
    let v = Number.NaN;
    try { v = typeof f === "function" ? f() : Number.NaN; } catch (err) { v = Number.NaN; }
    return Number.isFinite(v) ? v : null;
  }

  // Données du plan changées pendant la vue (signal `kta:donneesPlanChange`, utils.js > ktaSignalerDonneesPlan) :
  // après la rafale (RAFALE) et jamais pendant un geste de passage (rattrapé à sa fin), l'empreinte est relue, sauf
  // si la version des données (_versionDonnees) n'a pas bougé depuis la dernière lecture : rafale d'affichage seul
  // (niveau, filtres), rien n'a pu écrire. Sans version (fonction absente), l'empreinte est toujours relue.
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
    const version = _versionDonnees();
    if (version !== null && version === d.version) { d.sautees++; return; }
    const emp = _empreinteDonnees();
    d.version = version;
    d.msEmpreinte = performance.now() - t;
    d.verifs++;
    if (emp === d.empreinte) return;
    d.empreinte = emp;
    // 🩸 La légende est dans l'empreinte : les couleurs résolues (_couleur) sont relues, sinon une couleur changée
    // pendant la vue refaisait la scène à l'ancienne teinte.
    e.couleurs.clear();
    if (window.KtaGalerie && typeof window.KtaGalerie.invalider === "function") window.KtaGalerie.invalider();
    e.filtresChanges = false; e.filtresCarte = false; e.itiChange = false; e.rondsChange = false;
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
  // niveaux (_collecter, _v3dJonction) est ramenée à son original, comme le morceau d'une structure en ligne coupée
  // à un débouché (_v3dSource).
  function _memeObjet(a, b) {
    a = a && (a._v3dJonction || a._v3dSource) || a; b = b && (b._v3dJonction || b._v3dSource) || b;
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
  // de 2 m de côté à colimaçon (vue3d.js > COLIMACON) ; échelons (jpe, peo) = puits carré de 1,2 m (paroi des galeries), échelons tous les 0,3 m ;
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
    // POI masqués par la greffe : un volume caché sous un masque n'est pas repris sans lui (ni l'inverse).
    return ctx + "|" + e.niveau + "|" + e.hauteur + "|" + niv + "|" + _sigVoisins() + "|" +
      (_poiMasques() || []).join(",");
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
      // Pied dans l'eau (contrat : _etenduePassage), avant la vis (_heliceDe) : à la place du volume.
      if (v.moyen && !v.acces && !v.chatiere) _piedDansEau(v, pl.x / e.sc, pl.y / e.sc);
      v.cote = pl.paroi || 0;
      v.appui = !v.surParoi ? null : pl.structure ? "structure" : "paroi";
      v.point = src;
      v.a = dim[0] / 2; v.b = dim[1] / 2;
      v.x = pl.x; v.y = pl.y; v.ramene = pl.ramene;
      // Escalier : repère retourné quand l'entrée (KtaGalerie, _entree) est du côté +ang, le palier étant du côté −a ;
      // en niche, ang est la normale vers le fond et l'entrée −1 (palier contre la paroi).
      v.dir = pl.ang + (v.forme === "escalier" && pl.entree === 1 ? Math.PI : 0);
      // Escalier à ciel ouvert (galerieEmprise.js > _placeCielOuvert) : `ang` oriente le palier du niveau du trou ;
      // au niveau du dessous, la vis est tournée de −quarts de tour pour que son palier d'arrivée soit celui-là (la
      // même vis aux deux niveaux : vue3d.js > _suivreColimacon reporte la place sans saut).
      v.aCiel = v.forme === "escalier" && pl.aCiel ? pl.aCiel : null;
      if (v.aCiel === "fond") {
        const f = _heliceDe(v).haut;
        if (f) v.dir -= f.quarts * Math.PI / 2;
      }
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
      // Bouche du sol d'un passage relié (puits à échelons, à corde, escalier) : margelle (KtaGalerie.margellePuits) ;
      // l'échelle d'un puits à échelons tourne vers le côté libre (l'axe de sa margelle). Celles du puits à corde et
      // de l'escalier sont dans le repère du volume (escalier : retourné quand l'entrée est du côté +ang, `placer`).
      const mg = v.sol && v.passage && !v.acces ? window.KtaGalerie.margellePuits(src, N, e.rendu) : null;
      if (mg) {
        if (v.echelons) pl = Object.assign({}, pl, { ang: mg.ang });
        v.margelle = { cotes: mg.cotes, rects: mg.rects || null, polys: mg.polys, forme: mg.forme, ep: mg.ep,
          ferme: mg.ferme, arcs: mg.arcs || null, ouverture: mg.ouverture || 0 };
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
  // `niveauHaut`, `niveauBas` = ces niveaux (null sans niveau de ce côté), `basFin` = le passage s'arrête à ce niveau
  // (aucun niveau lié plus bas). ⚠️ contrat (décision produit) : puits, escalier et échelle vont d'un niveau à l'autre
  // à leur altitude réelle (_altitudeVoisin : la même que les niveaux voisins montrés) ; vers le haut, le sommet du
  // conduit suit _sommetPlafond ; jamais une géométrie inversée sur des données incohérentes.
  // ⚠️ contrat (décision produit) — pied dans l'eau (_piedDansEau, tous crans) : le bas d'un passage qui part d'un
  // niveau ayant de l'eau à sa place est le FOND de cette eau, pas sa surface (le sol du niveau) — `pied` (m, ≤ 0) au
  // niveau de la scène quand le passage ne fait qu'en monter, et `bas` abaissé du fond de l'eau du niveau lié dessous
  // quand le passage s'y arrête (`basFin`). Un passage qui traverse un niveau en eau (lié au-dessus et au-dessous) y
  // garde son palier au sol. Le ciel de l'eau est ouvert au droit du passage (vue3dEau.js > _passagesCiel) ; à pied, la
  // vis part du fond (vue3d.js > _heliceDe). Le fond est celui des eaux montrées par les filtres, que le niveau soit
  // montré ou non (vue3dEau.js > _fondEauNiveau) : la vis est la même vue des deux niveaux.
  function _etenduePassage(autres) {
    const out = { bas: null, basParoi: null, haut: null, niveauHaut: null, niveauBas: null, basFin: false, pied: 0 };
    let dessous = 0;
    autres.forEach(function (n) {
      const a = _altitudeVoisin(n);
      if (a.dessus) { if (out.haut === null || a.dy < out.haut) { out.haut = a.dy; out.niveauHaut = n; } }
      else {
        dessous++;
        if (out.bas === null || a.dy > out.bas) {
          out.bas = a.dy; out.basParoi = a.dy + _hauteurDuNiveau(n); out.niveauBas = n;
        }
      }
    });
    out.basFin = dessous === 1;
    return out;
  }

  // Pied du passage `v` dans l'eau, place (x, z) m (contrat : _etenduePassage) : v.ext.pied et v.ext.bas.
  function _piedDansEau(v, x, z) {
    const X = v.ext, e = _e;
    if (!X || typeof _fondEauNiveau !== "function" || !Number.isFinite(x) || !Number.isFinite(z)) return;
    if (v.plafond && !v.sol && Number.isInteger(e.niveau)) X.pied = _fondEauNiveau(e.niveau, x, z);
    if (v.sol && X.basFin && Number.isInteger(X.niveauBas) && Number.isFinite(X.bas)) {
      X.bas += _fondEauNiveau(X.niveauBas, x, z);
    }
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
        // Échelle du côté où M l'a tournée (sa margelle : KtaGalerie.margellePuits).
        const mg = forme === "puits" ? G.margellePuits(src, M, e.rendu) : null;
        if (mg) pl.ang = mg.ang;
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
      const ring = v.forme === "rond" ? _cercle(v, v.a) : _contour(v), S = _sommetPlafond(v, ring);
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
    const out = _puitsOuvertsSous().map(function (q) { return { ring: _contour(q), y0: 0, y1: e.hauteur }; });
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

  // Clé numérique d'une case (gx, gz) des grilles de faces (_facesStructures) : une chaîne par case coûtait l'essentiel
  // de l'index sur un plan dense. Cases de ±32 768 au plus de chaque côté de l'origine.
  function _caseFace(gx, gz) { return (gx + 32768) * 65536 + gz + 32768; }

  // Faces verticales des structures (m) → { faces: [{ ax, az, ux, uz, l, r }], rings, gf, gr (grilles), c }.
  // Contours de sens positif : la normale extérieure d'une face est (uz, −ux), celle de _prisme.
  function _facesStructures(structures) {
    const sc = _e.sc, c = FACE_STRUCTURE.cellule, faces = [], rings = [], gf = new Map(), gr = new Map();
    const poser = function (g, k, x0, z0, x1, z1) {
      for (let gx = Math.floor(x0 / c); gx <= Math.floor(x1 / c); gx++) {
        for (let gz = Math.floor(z0 / c); gz <= Math.floor(z1 / c); gz++) {
          const cle = _caseFace(gx, gz), l = g.get(cle);
          if (l) l.push(k);
          else g.set(cle, [k]);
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
    const l = F.gr.get(_caseFace(Math.floor(x / F.c), Math.floor(z / F.c)));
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
        const l = F.gf.get(_caseFace(gx, gz)) || [];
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

  Object.assign(V, { ENTRE, GABARIT, ORDRE_DALLE, _ajouterTrous, _altitudeVoisin, _basDalleEntre, _bitsVoisin,
    _bloqueDebouche, _bloqueEnZone, _capDalle, _epDalleEntre, _maillesTrous, _cacheNiveau, _centreM, _cleNiveau,
    _dallesGalerie, _estomper, _etatCacheNiveaux, _etatVoisins,
    _flancsDalleEntre, _gererVoisins, _gererVolumes, _libererVoisin, _libererVolume, _majConduits, _majDonnees,
    _majEntreActif, _majNiveauxVus, _majSolActif, _majVoiles, _maniereSol, _matDalle, _matDalleGalerie, _matTrou,
    _matsPente, _memeObjet, _montresAlt, _niveauxVusVoulu, _paroiEntre, _penteDeLaZone, _placerDalleActif,
    _placerVoisins, _poserVoile, _puitsTraversants, _releverPente, _retrouver, _sigVoisins, _structurePente,
    _structureSurPente, _structureSurTremie, _structuresEmpruntees, _trousEntre, _versionDonnees, _videDe,
    _videDebouche, _voilerTuile, _voisinsPreparer, _voisinsVue, _volumesDuNiveau, _volumesPentes, _vuSousPlafond,
    _zoneDePente, _zoneJonction, _zoneSous, altitude, entremeles, rayon, reglerEstomper, reglerNiveauxVus });
})();
