/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dApi.js — dernier fichier de la vue 3D (ordre : interface.js > _chargerVue3D) : greffe d'un add-on
// (greffer, _ctxGreffe : prise neutre, rien sans greffon), ouverture et fermeture de la vue (ouvrir, _demonter,
// fermer), état relu par les checkups (etat, parois, textures, mesurer), puis liaison des noms partagés et
// window.KtaVue3D. L'API publique et ses contrats sont décrits en tête de vue3d.js.
// ⚠️ contrat : window.KtaVue3D n'est posé qu'ici, après la liaison (V.aLier) : il n'existe que si tous les fichiers
// de la vue se sont exécutés.

(function () {
  "use strict";

  // Ordre de sort() sans argument (texte, unités UTF-16), écrit en clair : une empreinte doit rester stable.
  function _ordreTexte(a, b) {
    const x = String(a), y = String(b);
    return x < y ? -1 : x > y ? 1 : 0;
  }

  const V = window.KtaVue3DInterne;
  const { EAU, _arreterEau, _etatEau, reglerCielEau } = V;   // vue3dEau.js
  const { _demonterEnrichi, _etatEnrichi, _lampeEnrichie, _reglerEnrichi } = V;   // vue3dEnrichi.js
  const { _etatAvance } = V;   // vue3dAvance.js
  const { _arreterMesure } = V;   // vue3dMesure.js
  const { _etatReglages } = V;   // vue3dReglages.js
  const { _finirMacon } = V;   // vue3dMacon.js
  const { APPUI_LONG, EBOULIS, INCLINAISON, ITI, LAMPE, LARGEUR_ITI, MOELLON, MOELLONS_MOTIF, MUR_PIERRE, PARPAING,
    PIERRE, RAYON_CORPS, RECUL, REMBLAIS, ROCHE, SOL, SURLIGNE, DRAPEAUX_REVEIL, VEILLE_MS, _alerte, _appareils,
    _appareilsMs, _armerReveil, _reveiller, _veille,
    _appliquerGreffeReglages, _appliquerMiniCarte, _appliquerVue, _arreterSurvol, _balayage, _boucle, _brancher,
    _centreScene, _chargerCss, _chargerPolicePlaques, _chargerThree, _coince,
    _commandesVoulues, _contour, _couleursIti, _degager, _densiteCible, _deplie, _ecartTuiles, _echelle, _empreinteDonnees, _enChute,
    _etatArcs, _etatCacheNiveaux, _etatDessin, _etatMiniCarte, _etatSurvol, _etatVoisins, _fermerFiche, _fichesObjets,
    _fige, _fin, _fmtNiveau, _gererTuiles, _gererVoisins, _guidageMontre, _hachage, _hauteurDuNiveau, _hdActif,
    _itiSession, _juger, _lacherStick, _lampeEnVigueur, _lampeVoulue, _libererChevrons, _libererMiniCarte,
    _libererTuile, _libererVignette, _libererVoisin, _libererVolume, _limitee, _limiterVoulu, _lireNord,
    _majBoutonSuivre, _maniereSol, _masseBloque, _masseDebouche, _modeleVehicule, _monterDom, _monterScene,
    _niveauCourant,
    _niveauxVusVoulu, _oeil, _pas, _passerEnLibre, _placerCamera, _pointsEnVigueur, _pointsVoulus, _police, _porteeVoulue, _prisePresence,
    _qualite, _quitterDessin, _rattacher, _rayonScene, _rayonVue, _rayonsBloques, _recouverte, _reculMax, _redimensionner,
    _reindexer, _rendreBandeau, _repere, _retirerMarqueurSurvol, _solMasse, _surColimacon, _surPente, _survolMontre, _survolRaison,
    _t, _texteIco, _toast, _trackerActif, _versionDonnees, _viderEquipe, _viderGroupe, _viseeCamera,
    _volumeContenant, allerA, allerSurTracker, altitude, basculerRendu, basculerSuivi, changerNiveau, entremeles,
    incliner, lancerSurvol, limiterPortee, niveauEdition, origineItineraire, panner, pauseSurvol, placerSurTracker,
    raccourcis, rayon, reglerEstomper, reglerFaisceau, reglerHauteur, reglerLampe, reglerNiveauxVus, reglerPleinJour,
    reglerLampePlace, reglerPoints, reglerPortee, reglerQualite, surPlace, trackerRecale, viser, vitesseSurvol, zoomer } = V;
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _dernierGl = V._dernierGl;
  V.suivreEtat("_dernierGl", function (v) { _dernierGl = v; });
  let _derniereFermeture = V._derniereFermeture;
  V.suivreEtat("_derniereFermeture", function (v) { _derniereFermeture = v; });
  let _derniereMontre = V._derniereMontre;
  V.suivreEtat("_derniereMontre", function (v) { _derniereMontre = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });
  let _gesteAnime = V._gesteAnime;
  V.suivreEtat("_gesteAnime", function (v) { _gesteAnime = v; });
  let _observateursTaille = V._observateursTaille;
  V.suivreEtat("_observateursTaille", function (v) { _observateursTaille = v; });

  const ATTENTE_REPRISE = 8000;     // ms d'écran visible sans contexte avant de renoncer à la reprise
  const SEUIL_RECALAGE = 0.5;       // m d'écart avec le tracker sous lequel « Je suis ici ? » ne se pose pas
  const VEILLE_TERRAIN = 500;       // ms entre deux lectures du refus de terrain pendant une greffe (_veillerTerrain)

  // ── Greffe : prise NEUTRE pour un add-on (addons/<nom>/), rien sans greffon ──────────────────────────────
  // ⚠️ contrat : KtaVue3D.greffer(g) → fonction qui retire la greffe, ou null (vue fermée, greffe déjà posée).
  // Une greffe à la fois, qui vit avec la vue ouverte. g = { nom, scene(ctx, raison), surImage(ctx, dt),
  // demonter(ctx, raison) }, tous facultatifs :
  //   scene : appelé à la greffe ("greffe"), après chaque scène refaite ("refaite" : niveau, rendu, hauteur, filtres,
  //     itinéraire, données du plan changées pendant la vue) et après une perte du contexte WebGL ("reprise" : ctx.groupe est NEUF, les objets d'avant sont
  //     morts avec l'ancien contexte, jamais dispose()) ;
  //   surImage : à chaque image tant que la vue rend (pas pendant une perte de contexte) : une greffe posée tient la
  //     boucle éveillée (vue3d.js > _eveillee) ; la vue ne dessine que si quelque chose a bougé : un greffon animé
  //     appelle ctx.sale() ;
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
  // lampe frontale (vue à hauteur d'yeux), vitesse = pas au pavé, au clavier et au joystick. masquerPoi: [tags] =
  // volumes de ces POI ni dessinés ni dans la règle du pas ; rendu: "mixte" | "structures" | "galerie" = rendu imposé
  // (jamais retenu pour le plan) ; null ou [] les rend. placer(x, y, cap) = pas de la greffe, jugé par la règle de la
  // vue (le pas entier ou rien) → true / false ; placer(x, y, cap, { saut: true }) = saut vers une place libre du
  // même niveau, sans pas ; la place d'avant revient au retrait. modele("vehicule", { carrosserie }) = géométrie neuve
  // du volume véhicule de la vue (le greffon la libère).
  // 🔒 Refus de terrain (_terrainRefuse : tracker, urgence, Secours) : placer refusé, masquerPoi et rendu ni posés ni
  // gardés. Une exception dans un appel retire la greffe (la vue continue). La greffe ne touche ni tracker, ni
  // session, ni filtres, ni le rendu retenu du plan : elle n'a que ce ctx.
  function greffer(g) {
    const e = _e;
    if (!e || e.greffe || !g || typeof g !== "object") return null;
    const hud = document.createElement("div");
    hud.className = "kta-v3d-greffe";
    e.cv.insertAdjacentElement("afterend", hud);
    const gr = { g: g, nom: String(g.nom || "greffe"), hud: hud, groupe: new THREE.Group(), raison: "greffe",
      appels: { scene: 0, image: 0 }, reglage: {}, place: null, pas: 0, veille: 0 };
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
      placer: function (x, y, cap, o) { return _placerGreffe(gr, x, y, cap, o); },
      modele: function (nom, o) { return _modeleGreffe(gr, nom, o); },
      regler: function (r) {
        if (!_e || _e.greffe !== gr || !r || typeof r !== "object") return;
        const change = {};
        if ("masquerPoi" in r || "rendu" in r) _reglerScene(gr, r);
        ["traces", "itineraire", "guidage", "course", "avatar", "commandes", "plongee", "fiches",
          "miniCarte"].forEach(function (k) {
          if ((r[k] === true || r[k] === false) && _permisGreffe(k) !== r[k]) { gr.reglage[k] = r[k]; change[k] = true; }
        });
        ["lampe", "vitesse"].forEach(function (k) {
          if (typeof r[k] === "number" && Number.isFinite(r[k])) gr.reglage[k] = Math.max(0, Math.min(1, r[k]));
        });
        if (typeof r.lampe === "number") _lampeGreffe();
        // true = valeurs d'usine ; { portee, intensite } = figés à celles-là (bornées comme les curseurs).
        const f = r.reglagesFiges, valeurs = !!f && typeof f === "object";
        if (valeurs || ((f === true || f === false) && (f !== _fige() || gr.reglage.figes))) {
          gr.reglage.reglagesFiges = f !== false;
          gr.reglage.figes = valeurs ? { portee: f.portee, intensite: f.intensite } : null;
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
      libre: function (x, y) { return !!_e && _libreGreffe(x, y); }
    };
  }

  function _libreGreffe(x, y) {
    const q = _surPente(x / _e.sc, y / _e.sc, 0);
    if (q) return q.lat <= q.demi - RAYON_CORPS + 1e-9;
    return !_coince(x, y) && !_volumeContenant(x / _e.sc, y / _e.sc) && _rayonsBloques(x, y) === 0;
  }

  // ⚠️ contrat : refus de terrain des add-ons (addons.md) — tracker en marche, itinéraire d'urgence, Secours, sortie
  // d'urgence, position partagée en urgence, mode perdu, XL, alerte d'urgence (ItiSurvol.urgenceEnCours) → raison,
  // null si permis. Lu à chaque ctx.placer et, la greffe posée, toutes les VEILLE_TERRAIN ms (_veillerTerrain).
  function _terrainRefuse() {
    const w = window;
    if (_trackerActif()) return "suivi";
    const roads = typeof w.getRoads === "function" ? w.getRoads() || [] : [];
    if (roads.some(function (r) { return r && r.type === "itinerary" && r.urgence; })) return "itineraire";
    if (w.ItiSurvol && typeof w.ItiSurvol.urgenceEnCours === "function") return w.ItiSurvol.urgenceEnCours(null);
    if (w.SecoursMode && typeof w.SecoursMode.isOpen === "function" && w.SecoursMode.isOpen()) return "secours";
    if (w.EmergencyMode && typeof w.EmergencyMode.isActif === "function" && w.EmergencyMode.isActif()) return "xl";
    return null;
  }

  // ctx.placer : le pas de la greffe vers (x, y) px, jugé par la règle de la vue (_pas exact : le pas entier ou rien,
  // chute d'un front comprise), niveau inchangé ; cap (°) posé seulement si le pas passe. Refusé : rien ne bouge.
  // o.saut : saut sans pas (rien entre les deux n'est jugé) vers une place où un corps tient (_libreGreffe, celle de
  // ctx.libre) dans l'image, même niveau, sans chute ; mêmes refus (vue, survol, chute, terrain).
  // ⚠️ contrat : n'écrit que la place de la VUE (ni tracker, ni session, ni carte) ; la place d'avant le premier pas
  // (gr.place) revient au retrait, et tant qu'elle est gardée la place n'est pas partagée (_publierPosition).
  function _placerGreffe(gr, x, y, cap, o) {
    const e = _e;
    if (!e || e.greffe !== gr || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (e.survol || e.geste || e.perdu || _enChute() || _terrainRefuse()) return false;
    const avant = { x: e.pos.x, y: e.pos.y, cap: e.cap, niveau: e.niveau, mode: e.mode, libreBouge: e.libreBouge };
    const dx = x - e.pos.x, dy = y - e.pos.y, l = Math.hypot(dx, dy);
    if (o && o.saut === true) {
      const pc = window.PLAN_CONFIG && window.PLAN_CONFIG.plan;
      if (pc && (x < 0 || y < 0 || x > pc.imageWidth || y > pc.imageHeight)) return false;
      if (!_libreGreffe(x, y)) return false;
      e.pos.x = x; e.pos.y = y;
      e.chute = null;
      e.aBouge = true; e.libreBouge = true;
    } else if (l > 1e-6 && !_pas(l / e.sc, Math.atan2(dx, -dy) * 180 / Math.PI, true)) return false;
    if (!gr.place) gr.place = avant;
    _passerEnLibre();
    _rattacher();
    if (Number.isFinite(cap)) e.cap = (cap % 360 + 360) % 360;
    gr.pas++;
    e.sale = true;
    return true;
  }

  // ctx.modele(nom, o) : géométrie neuve d'un volume de la vue, hors scène, à poser et libérer par le greffon (rien
  // n'est gardé ici). « vehicule » seul (vue3dObjets.js > _modeleVehicule : avant vers +x, roues au sol) ;
  // o.carrosserie « #rrggbb » change la couleur de la caisse. Autre nom, vue fermée ou greffe retirée : null.
  function _modeleGreffe(gr, nom, o) {
    if (!_e || _e.greffe !== gr || nom !== "vehicule") return null;
    const c = o && typeof o.carrosserie === "string" && /^#[0-9a-f]{6}$/i.test(o.carrosserie) ? o.carrosserie : null;
    return _modeleVehicule(c ? { carrosserie: c } : null);
  }

  // ctx.regler({ masquerPoi, rendu }) : posés hors refus de terrain seulement ; null, [] ou une valeur inconnue les
  // rend. Appliqués à la scène refaite suivante (filtresChanges), puis scene(ctx, "refaite").
  function _reglerScene(gr, r) {
    const permis = !_terrainRefuse();
    let change = false;
    if ("masquerPoi" in r) {
      const l = permis && Array.isArray(r.masquerPoi) ? r.masquerPoi.filter(function (t, i, a) {
        return typeof t === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(t) && a.indexOf(t) === i;
      }).slice(0, 64).sort() : [];
      const v = l.length ? l : undefined;
      if (String(v) !== String(gr.reglage.masquerPoi)) { gr.reglage.masquerPoi = v; change = true; }
    }
    if ("rendu" in r) {
      const v = permis && ["mixte", "structures", "galerie"].indexOf(r.rendu) >= 0 ? r.rendu : undefined;
      if (v !== gr.reglage.rendu) { gr.reglage.rendu = v; change = true; }
    }
    if (change) { _e.filtresChanges = true; _e.sale = true; }
  }

  // La greffe posée : un refus de terrain venu en cours de route lève masquerPoi et rendu (la vue redevient celle du
  // terrain) ; l'add-on les redemande une fois le refus passé.
  function _veillerTerrain(gr) {
    const t = performance.now();
    if (t - (gr.veille || 0) < VEILLE_TERRAIN) return;
    gr.veille = t;
    if ((gr.reglage.masquerPoi || gr.reglage.rendu) && _terrainRefuse()) {
      _reglerScene(gr, { masquerPoi: null, rendu: null });
    }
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
    // Tête sous l'eau (vue3dEau.js) : lampe atténuée et plus courte.
    const sous = !!e.sousEau;
    e.lampe.intensity = LAMPE.force * m.force * k * (sous ? EAU.lampe : 1);
    e.lampe.decay = m.decay;
    e.lampe.distance = e.distance * m.coupure * Math.max(LAMPE.porteeMin, k) * (sous ? EAU.lampePortee : 1);
    e.lampe.angle = l.cone.angle;
    e.lampe.penumbra = l.cone.penombre;
    if (e.halo) e.halo.intensity = LAMPE.halo * m.halo * Math.max(0.35, k);
    _lampeEnrichie();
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
    if (gr && nom === "surImage") _veillerTerrain(gr);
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
    _rendrePlace(gr);
    _appliquerGreffeReglages();   // portée et lampe retenues rendues telles quelles
    e.sale = true;
    console.log("[Vue3D] greffe « " + gr.nom + " » retirée (" + raison + ")");
  }

  // Place d'avant le premier ctx.placer rendue au retrait (cap, mode, place partagée ou non), sur le même niveau
  // seulement : passé à un autre niveau (🪜) pendant la greffe, la vue reste où elle est.
  function _rendrePlace(gr) {
    const e = _e, p = gr.place;
    if (!e || !p || e.niveau !== p.niveau) return;
    e.pos.x = p.x; e.pos.y = p.y; e.cap = p.cap;
    e.mode = p.mode; e.libreBouge = p.libreBouge; e.chute = null;
    e.aBouge = true;
    _majBoutonSuivre();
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
      V.poserEtat("_e", {
        sc: sc, hauteur: hauteur, oeil: _oeil(hauteur),
        distance: o.distanceVue > 0 ? o.distanceVue : _porteeVoulue(), tuilesActives: o.tuiles !== false,
        recul: RECUL.defaut, lampeVoulue: _lampeVoulue(),
        porteeVoulue: o.distanceVue > 0 ? o.distanceVue : _porteeVoulue(),
        pointsVoulus: _pointsVoulus(), limiter: _limiterVoulu(), diag: 0, niveauxVus: _niveauxVusVoulu(), voisins: [], matsV: null, msVoisins: 0,
        construitesImage: 0,
        porteeTout: !(o.distanceVue > 0) && typeof window.getVue3DPorteeTout === "function" &&
          window.getVue3DPorteeTout() === true,
        pos: { x: pos.x, y: pos.y }, cap: cap, tangage: 0, vue: "yeux",
        mode: o.depart || !_trackerActif() ? "libre" : "suivi",
        touches: {}, ecouteurs: [], tuiles: new Map(), couleurs: new Map(), sale: true, images: 0, butees: 0,
        msIndex: 0, msTuiles: 0, compteurN: 0, compteurT0: 0, compteurVu: 0, w: 0, h: 0, aBouge: false, perdu: false,
        msPerdu: 0, reprises: 0, minuterie: null, inclinaison: INCLINAISON.defaut, nord: 0, nordCalibre: false,
        roseAngle: Number.NaN, rendu: "structures", galerie: null, passages: [], passageSig: null, passageCibles: null,
        volPassages: [], geste: null, dy: 0, fondu: null, fonduOp: 0, bandeauNiveau: null, bandeauNiveauFin: 0,
        niveauLibre: null, actifVu: null, changementsNiveau: 0, poiMasques: 0,
        pentes: [], jonctions: [], pentesFranchies: 0, itiPentes: null, nItiPentes: 0,
        zonesDecoupees: {}, rideaux: [], facesRemblais: 0, facesEboulis: 0, zonesCreusees: 0, rubans: {}, liseres: {},
        filtresChanges: false, filtresCarte: false, filtresSautes: 0, reindexations: 0, cacheStats: { touches: 0, rates: 0, purges: 0, voisinsRepris: 0, bornes: 0 }, cachesNiveau: null, itiRefaits: 0, msIti: 0, compteIti: 0,
        donnees: { empreinte: null, version: null, signal: 0, premier: 0, signaux: 0, verifs: 0, sautees: 0,
          refaites: 0, degagees: 0, ms: 0, msEmpreinte: 0 },
        virage: false, desabonner: null, sousHaut: null, degagements: 0, sortie: null,
        itiChange: false, guidageT: 0, guidageForce: true,
        apS: undefined, bandeauVu: false, bandeauEtat: { visible: false }, itiAvant: null, chevrons: null, chevSig: null,
        chevRoad: null, chevPts: null, nChevrons: 0, fiche: null, publiee: null, publications: 0,
        publicationDite: false, libreBouge: false,
        commandes: _commandesVoulues(o.commandes), stick: null,
        recalcul: { enCours: false, depuis: 0, dernier: null, n: 0, echecs: 0, ms: null, raison: null },
        stickLibres: 0, toucheNom: null, itiChevrons: 0, nbMarqueurs: { etapes: 0, arrivee: false }, listeRonds: [],
        rondsChange: false, distTot: null, distTotChange: false, listeDistTot: null, greffe: null, codeBas: { n: 0, t0: 0 }, codesBas: 0,
        retourFocus: o.retourFocus || document.activeElement || null,
        attenteReprise: o.attenteReprise > 0 ? o.attenteReprise : ATTENTE_REPRISE, sansCache: o.cacheNiveaux === false,
        sansAvance: o.avance === false
      });
      // Boucle au repos (vue3d.js > _reveiller) : écrire un drapeau d'état la réveille ; ronde de la minuterie.
      _armerReveil(_e, DRAPEAUX_REVEIL);
      _armerReveil(_e.donnees, ["signal"]);
      _e.veilleId = setInterval(_veille, VEILLE_MS);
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
      // 🩸 Page ouverte avant une mise à jour de l'app : ses fichiers sont anciens, ceux de la vue, chargés à la
      // demande, récents. Un réglage lu dans config.js peut donc manquer.
      _monterDom(!!o.stats || (typeof window.getVue3DIps === "function" && window.getVue3DIps() && !!window.DevMode &&
        window.DevMode.isActive()));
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
      _e.donnees.version = _versionDonnees();
      _e.donnees.empreinte = _empreinteDonnees();
      _e.donnees.msEmpreinte = performance.now() - tE;
      _reindexer();
      // En suivi, la place est celle du tracker ; en libre, dégagée aussi d'une structure dessinée (_coince).
      if (_e.mode === "libre") _degager(true);
      _lireEdition();
      _appliquerVue();
      _placerCamera();
      _e.msOuverture = performance.now() - t0;
      _reveiller();
      // Focus dans la fenêtre (Tab y reste, _tabulation) ; rendu à l'appelant à la fermeture.
      try { _e.ov.focus({ preventScroll: true }); } catch (err) { /* focus refusé : sans effet sur la vue */ }
      console.log("[Vue3D] ouverte en " + Math.round(_e.msOuverture) + " ms (" + _e.tuiles.size + " tuiles)");
      return true;
    }).catch(function (err) {
      console.error("[Vue3D] ouverture interrompue :", err && err.message);
      _abandonner();
      _alerte("vue3d.ouvertureEchec");
      return false;
    });
  }

  // Vue restée à moitié montée après une erreur d'ouverture : tout retirer. 🩸 Sans cela, la ronde de la minuterie
  // relance la boucle sans fin sur un état incomplet, et la vue ne s'ouvre plus de la page (_e n'est pas vide).
  function _abandonner() {
    const e = _e;
    if (!e) return;
    try { _demonter("echec"); } catch (err) { console.warn("[Vue3D] démontage incomplet :", err && err.message); }
    if (!_e) return;
    clearInterval(e.veilleId);
    clearInterval(e.minuterie);
    if (e.raf) cancelAnimationFrame(e.raf);
    e.ecouteurs.forEach(function (x) { x[0].removeEventListener(x[1], x[2], x[3]); });
    document.documentElement.classList.remove("kta-vue3d-ouverte");
    if (e.ov) e.ov.remove();
    V.poserEtat("_e", null);
  }

  function _demonter(raison) {
    const e = _e;
    if (!e) return;
    V.poserEtat("_derniereFermeture", raison || "utilisateur");
    _retirerMarqueurSurvol(e.survol);
    e.survol = null;
    if (e.greffe) _degreffer(_derniereFermeture === "utilisateur" ? "fermeture" : _derniereFermeture);
    if (e.raf) cancelAnimationFrame(e.raf);
    _arreterEau();
    clearInterval(e.minuterie);
    clearTimeout(e.minuterieEdition);
    e.ecouteurs.forEach(function (x) { x[0].removeEventListener(x[1], x[2], x[3]); });
    if (e.desabonner) e.desabonner();
    if (e.rendreRecherche) e.rendreRecherche();
    // Place libre retirée : l'équipe revoit la position du tracker (ou le partage tel qu'avant la 3D).
    if (e.publiee) { e.publiee = null; _prisePresence(null); }
    _arreterMesure(e);
    // Ronde de la minuterie arrêtée ; un réveil demandé pendant le démontage trouve _e vide (vue3d.js > _image).
    clearInterval(e.veilleId);
    // Feuille de route ouverte depuis la consigne (_ouvrirFeuille) : sans lien vers la carte, elle part avec la vue.
    const feuille = document.querySelector("#kta-guid-feuille.kta-guid-feuille-sans-carte");
    if (feuille) feuille.remove();
    // Le bandeau du guidage revient à la carte avant que la vue ne quitte le document.
    _rendreBandeau();
    if (e.observateurSuite) { e.observateurSuite.disconnect(); e.observateurSuite = null; }
    if (e.observateurTaille) { e.observateurTaille.disconnect(); e.observateurTaille = null; V.poserEtat("_observateursTaille", _observateursTaille - 1); }
    _quitterDessin();
    _fermerFiche();
    _libererMiniCarte();
    _libererVignette();
    document.documentElement.classList.remove("kta-vue3d-ouverte");
    document.documentElement.style.removeProperty("--kta-v3d-sous-haut");
    document.documentElement.style.removeProperty("--kta-v3d-sous-rangee");
    if (e.renderer) {
      _demonterEnrichi();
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
      if (e.matsPente) Object.keys(e.matsPente).forEach(function (k) { e.matsPente[k].dispose(); });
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
      if (e.avance && e.avance.geo) e.avance.geo.dispose();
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
      V.poserEtat("_dernierGl", gl);
    }
    if (e.ov && e.ov.parentNode) e.ov.parentNode.removeChild(e.ov);
    V.poserEtat("_e", null);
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
  // déplacement : « Je suis ici ? ». ⚠️ contrat (décision produit) : Oui = recalage du tracker, itinéraire de la vue
  // gardé ; Non = tracker inchangé, itinéraire d'avant la vue remis tel quel (_remettreItineraire) ; sans question
  // (tracker arrêté, place non déplacée, `question: false`), l'itinéraire de la vue est gardé. Rend true si recalé.
  // ⚠️ contrat : `opts.question === false` (choix d'urgence sur la carte, utils.js > ktaCarteAuPremierPlan) : jamais
  // la question, tracker jamais recalé ; la carte se place quand même là où était la vue.
  function fermer(opts) {
    const e = _e;
    if (!e) return Promise.resolve(false);
    // 🩸 Vue d'édition retenue AVANT le retrait de la greffe : une greffe qui l'interdit l'a ramenée à hauteur d'yeux
    // sans rien écrire ; retirée d'abord, ce « yeux » écraserait le réglage de l'utilisateur.
    _retenirEdition(true);
    // ⚠️ contrat : la greffe part ensuite (_degreffer rend la place d'avant ctx.placer) : ni la carte ni « Je suis
    // ici ? » ne prennent la place d'un jeu.
    if (e.greffe) _degreffer("fermeture");
    // ⚠️ contrat : une place survolée (vue d'édition) dans un obstacle est dégagée avant « Je suis ici ? » et avant de
    // placer la carte : jamais un tracker recalé dans un pilier.
    if (e.mode === "libre" && e.libreBouge) _degager(true);
    const pos = { x: e.pos.x, y: e.pos.y }, niveau = e.niveau, sc = e.sc, bouge = e.aBouge;
    const suivi = e.mode === "suivi", retour = e.retourFocus, copie = e.itiAvant ? e.itiAvant.copie : null;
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
    return window.ktaConfirm(texte, {
      titre: _t("vue3d.jeSuisIci.titre"),
      okLabel: _t("vue3d.jeSuisIci.oui"),
      cancelLabel: _t("vue3d.jeSuisIci.non")
    }).then(function (oui) {
      // 🩸 La fenêtre de la question prend le focus et le rend à <html> en se fermant : il revient au bouton cube.
      _rendreFocus(retour);
      if (!oui) { _remettreItineraire(copie); return false; }
      // ⚠️ contrat (décision produit) : un recalage venu de la balade 3D est un SAUT (ancre `tp`) : ni validation, ni
      // distance estimée, la sortie n'en devient pas « terrain » au Carnet (journal.js > _classer). Hook inchangé.
      window.recalerTrackerSurPoint(pos.x, pos.y, niveau === null ? undefined : niveau, { teleport: true });
      return true;
    });
  }

  // « Je suis ici ? » Non : l'itinéraire d'avant la vue (copie prise au premier changement, vue3dOutils.js >
  // _noterItineraire) remis à l'identique, ou retiré s'il n'y en avait pas. Aucune copie : rien n'a changé, rien à
  // faire. 🔒 Un guidage d'urgence en cours n'est jamais remplacé ni retiré par cette réponse (on sort : la sortie
  // tracée prime). → true si l'itinéraire a été remis ou retiré.
  function _remettreItineraire(copie) {
    if (!copie) return false;
    const r = _itiSession();
    if (r && r.urgence) return false;
    if (copie.road && typeof window.itineraireActiverRoad === "function") {
      window.itineraireActiverRoad(copie.road, { silencieux: true });
    } else if (!copie.road && r && typeof window.itineraireEffacer === "function") {
      window.itineraireEffacer();
    } else return false;
    console.log("[Vue3D] « Je suis ici ? » Non : " +
      (copie.road ? "itinéraire d'avant la vue remis" : "itinéraire retiré"));
    return true;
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

  // Empreinte de ce que la scène dessine (checkup : scène refaite en partie = scène refaite entière) : par tuile
  // construite du niveau actif et par voisin, chaque maillage (famille, visible, ordre, sommets, somme pondérée des
  // positions, normales, couleurs et coordonnées de texture) et chaque panneau (nom, place) ; volumes des passages ;
  // compteurs du relevé. Rien d'une identité three.js (uuid, matériau partagé ou non) : deux constructions des mêmes
  // objets donnent la même empreinte.
  function _empreinteScene() {
    const e = _e;
    const somme = function (a) {
      if (!a) return 0;
      let s = 0;
      for (let i = 0; i < a.array.length; i++) s += a.array[i] * ((i % 7) + 1);
      return Math.round(s * 100) / 100;
    };
    const objet = function (racine) {
      const out = [];
      racine.traverse(function (o) {
        if (o === racine) return;
        if (o.isSprite) {
          const p = o.userData.poi || {};
          out.push("sprite|" + (p.nom || "") + "|" + o.position.x.toFixed(3) + "," + o.position.z.toFixed(3));
          return;
        }
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        const g = o.geometry.attributes;
        out.push((o.userData.famille || "") + "|" + (o.visible ? 1 : 0) + "|" + o.renderOrder + "|" +
          g.position.count + "|" + somme(g.position) + "|" + somme(g.normal) + "|" + somme(g.color) + "|" + somme(g.uv));
      });
      return out.sort(_ordreTexte);
    };
    const tuiles = {};
    e.tuiles.forEach(function (t, k) { if (t.obj) tuiles[k] = objet(t.obj); });
    const voisins = {};
    (e.voisins || []).forEach(function (v) {
      const l = {};
      v.tuiles.forEach(function (t, k) { if (t.obj) l[k] = objet(t.obj); });
      voisins[v.niveau] = { tuiles: l, volumes: (v.volumes || []).map(function (vol) {
        return vol.genre + "|" + (vol.obj ? objet(vol.obj).join(";") : "-");
      }).sort() };
    });
    // Compte des objets sans msGalerie (une durée, pas un dessin).
    const compte = Object.assign({}, e.compte);
    delete compte.msGalerie;
    return { niveau: e.niveau, rendu: e.rendu, compte: compte, tuiles: tuiles, voisins: voisins,
      volumes: (e.volPassages || []).map(function (v) {
        return v.genre + "|" + (v.tag || "") + "|" + v.x + "," + v.y + "|" + (v.obj ? objet(v.obj).join(";") : "-");
      }).sort(),
      compteurs: { poiMasques: e.poiMasques, zonesDecoupees: e.zonesDecoupees, rideaux: e.rideaux.length,
        facesRemblais: e.facesRemblais, facesEboulis: e.facesEboulis, rubans: e.rubans, liseres: e.liseres,
        zonesTube: e.zonesTube, poiTube: e.poiTube, halos: e.halos,
        piliersBras: e.piliersBras ? Array.from(e.piliersBras.keys()).sort(_ordreTexte) : [] },
      panneaux: e.panneaux.size };
  }

  // `o.profilIti` : ajoute le profil de l'itinéraire (_profilIti), coûteux : jamais lu image par image.
  // `o.scene` : ajoute l'empreinte de la scène (_empreinteScene), maçonneries bâties ; coûteuse aussi.
  function etat(o) {
    if (!_e) {
      return { ouvert: false, contexteLibere: _dernierGl ? _dernierGl.isContextLost() : null,
        fermeture: _derniereFermeture, observateursTaille: _observateursTaille };
    }
    if (o && o.scene) _finirMacon(Infinity);
    const e = _e, info = e.renderer.info, lv = _lampeEnVigueur();
    // Masses au sol proprement dites : les bassins d'eau (mêmes règles du sol) sont relevés à part (eau).
    const seches = (e.masses || []).filter(function (m) { return !m.eau; });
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
      points: { distance: _pointsEnVigueur() === Infinity ? "tout" : _pointsEnVigueur(), leve: !!e.pointsLeves,
        curseur: e.curseurPoints ? { valeur: Number(e.curseurPoints.value), max: Number(e.curseurPoints.max),
          grise: e.curseurPoints.disabled, texte: e.pointsValeur.textContent } : null },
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
      boucle: Object.assign({ endormie: !e.raf }, _boucle()),
      reindexations: e.reindexations, filtresSautes: e.filtresSautes, tuilesReprises: e.tuilesReprises || 0,
      reindex: e.mesReindex || null, cacheNiveaux: _etatCacheNiveaux(),
      itiRefaits: e.itiRefaits,
      msIti: +e.msIti.toFixed(1),
      donnees: { signaux: e.donnees.signaux, verifs: e.donnees.verifs, sautees: e.donnees.sautees,
        version: e.donnees.version, refaites: e.donnees.refaites,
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
      itiAlternatifM: e.itiAlternatifM || 0,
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
        bord: !!(e.passageCibles && e.passageCibles.haut && e.passageCibles.haut.bord),
        liste: e.passageCibles ? e.passageCibles.liste.map(function (c) { return c.niveau; }) : [] },
      boutonRendu: _texteIco((e.boutonsRendu || []).find(function (b) { return b.dataset.rendu === e.rendu; })),
      bandeau: Object.assign({ affiche: !!e.bandeau && e.bandeau.style.display !== "none" && e.ov.contains(e.bandeau) },
        e.bandeauEtat),
      // Itinéraire d'avant la vue : copie prise (premier changement), et s'il y en avait un.
      itiAvant: { copie: !!(e.itiAvant && e.itiAvant.copie), avecItineraire: !!(e.itiAvant && e.itiAvant.copie &&
        e.itiAvant.copie.road) },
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
          aCiel: v.aCiel || null,
          solLocal: v.obj ? +v.obj.position.y.toFixed(3) : null,
          traverse: Number.isInteger(v.traverse) ? v.traverse : null,
          bouche: v.genre === "poi" ? [[-v.a, -v.b], [v.a, -v.b], [v.a, v.b], [-v.a, v.b]].map(function (q) {
            return _repere(v)(q[0], q[1]);
          }) : null,
          // Contour réel de la bouche (m) : la cage ronde d'un escalier ; `bouche` reste son carré englobant (repère).
          contour: v.genre === "poi" && v.forme === "escalier" ? _contour(v) : null,
          pente: v.p ? { dY: +v.p.dY.toFixed(3), tOuvert: +v.p.tOuvert.toFixed(3), autre: v.p.autre } : null,
          paroisPente: v.paroisPente || null,
          paroisPenteVues: v.obj ? v.obj.children.some(function (o) {
            return o.userData.famille === "paroiPente" && o.visible;
          }) : null },
          v.stats || {});
      }),
      voisins: _etatVoisins(),
      scene: o && o.scene ? _empreinteScene() : undefined,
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
      // Colimaçon sous la place (_surColimacon) : dessus de la marche tenue (m), hauteur lissée, marches depuis le
      // palier du niveau, palier d'arrivée ; bascules de niveau faites à pied.
      colimacon: (function () {
        const c = _surColimacon();
        return { sur: !!c, y: c ? +c.y.toFixed(3) : null, vu: c ? +c.vu.toFixed(3) : null, k: c ? c.k : null,
          bout: !!(c && c.bout), franchis: e.colimaconsFranchis || 0 };
      })(),
      geste: e.geste ? { sens: e.geste.sens, t: Math.round(e.geste.t), bascule: e.geste.fait } : null,
      cameraY: +e.camera.position.y.toFixed(3), ramper: +(e.ramper || 0).toFixed(3),
      masses: { n: seches.length, triangles: e.trianglesMasses || 0, triMax: e.trianglesMasseMax || 0,
        ms: +(e.msMasses || 0).toFixed(1), ralenti: +(e.ralenti === undefined ? 1 : e.ralenti).toFixed(3),
        sol: +_solMasse(e.pos.x / e.sc, e.pos.y / e.sc).toFixed(3),
        vide: Number.isFinite(e.vide) ? +e.vide.toFixed(3) : null,
        ouverts: seches.map(function (m) { return m.ouverts.length; }),
        fermes: seches.map(function (m) { return m.fermes; }),
        fonds: seches.map(function (m) { return +m.H.toFixed(3); }),
        rampes: seches.map(function (m) { return (m.rampes || []).map(function (r) { return r.bord; }); }),
        aspect: Object.assign({}, e.masseAspect || {}),
        chute: !!e.chute, chutes: e.chutes || 0, derniereChute: e.derniereChute || null,
        montees: e.montees || 0, derniereMontee: e.derniereMontee || null,
        fronts: e.frontsMasse || 0,
        bornes: seches.map(function (m) { return !!m.borne; }), pieds: e.piedsMasse || 0 },
      // Eau creusée (vue3dEau.js) : bassins, vue sous l'eau, animation.
      eau: _etatEau(),
      // Sols abaissés qui débouchent (contrat : DEBOUCHE) : masses du niveau (les siennes, decale 0 ; les empruntées,
      // decale = D), dessins, bords posés, bascules de scène.
      debouches: { masses: (e.masses || []).filter(function (m) { return !!m.debouche; }).map(function (m) {
        return { uid: m.z.uid || null, D: +m.debouche.D.toFixed(3), decale: +m.decale.toFixed(3),
          roche: +m.debouche.roche.toFixed(3), autre: m.debouche.autre, borgne: +m.debouche.borgne.toFixed(3),
          bascule: +m.debouche.bascule.toFixed(3), aucun: m.perces.aucun, tout: m.perces.tout };
      }), dessines: e.debouchesDessines || 0, pans: Object.assign({}, e.pansDebouche || {}),
      franchis: e.debouchesFranchis || 0, piliers: e.piliersDebouche || 0,
      // Arrivées d'un passage 🪜 dans le trou (_arriveeHorsTrou) : posées au bord, refusées faute de bord libre.
      auBord: e.arriveesAuBord || 0, sansBord: e.arriveesSansBord || 0,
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
          genre: sp.userData.poi.genre, danger: !!sp.userData.poi.danger, sortie: !!sp.userData.poi.sortie,
          favori: !!sp.userData.poi.favori,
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
        hud: e.greffe.hud.isConnected, reglage: Object.assign({}, e.greffe.reglage), place: !!e.greffe.place,
        pas: e.greffe.pas } : null,
      menusHaut: { favoris: !!e.boutonFavoris && !e.boutonFavoris.hidden,
        historique: !!e.boutonHistorique && !e.boutonHistorique.hidden, ouvert: e.menuHaut ? e.menuHaut.quel : null,
        lignes: e.menuHaut ? Array.prototype.map.call(e.menuHaut.el.querySelectorAll(".kta-v3d-menu-ligne"),
          function (b) { return { texte: b.textContent.trim(), actif: !b.disabled }; }) : [] },
      reglages: { ouvert: !!e.tuileReglages && !e.tuileReglages.hidden,
        repere: !!e.boutonReglages && e.boutonReglages.classList.contains("kta-v3d-modifie"),
        indic: _texteIco(e.indicMode), boussole: !!e.boussole && !e.boussole.hidden,
        guidage: _guidageMontre(), tuile: _etatReglages() },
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
      geometries: info.memory.geometries, textures: info.memory.textures, enrichi: _etatEnrichi(!!(o && o.gravats)),
      avance: _etatAvance(),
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
    const r = { actives: e.textures === true, qualite: _qualite(), menu: e.champQualite ? e.champQualite.value : null,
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
      if (m.userData.habitDu) { r.materiaux[k] = { redessine: true }; return; }   // pas de motif peint à relever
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
    // Textures HD (crans Moyen et Élevé) : en vigueur, finesse, grain de détail ; mémoire des textures de la vue (images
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
    r.hd = { actif: _hdActif(), finesse: _fin(), grain: !!e.texGrain,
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
        const g = _deplie(me.geometry), p = g.attributes.position.array, uv = g.attributes.uv && g.attributes.uv.array;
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
    _finirMacon(Infinity);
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

  Object.assign(V, { _appelGreffe, _degreffer, _demonter, _ecran, _facteurGreffe, _fermerSansContexte, _lampeGreffe,
    _permisGreffe, _rendreFocus, _retenirEdition, _sceneGreffe, basculerVue, fermer, ouvrir, suivre });

  // Tous les fichiers sont chargés : les noms venus d'un fichier suivant sont liés, puis l'espace interne quitte window.
  V.aLier.forEach(function (f) { f(); });
  delete window.KtaVue3DInterne;

  window.KtaVue3D = {
    ouvrir: ouvrir, fermer: fermer, etat: etat, mesurer: mesurer, basculerVue: basculerVue, incliner: incliner,
    raccourcis: raccourcis,
    panner: panner, surPlace: surPlace, niveauEdition: niveauEdition,
    basculerSuivi: basculerSuivi, basculerRendu: basculerRendu, changerNiveau: changerNiveau, parois: parois,
    textures: textures, reglerQualite: reglerQualite,
    // Effets du rendu enrichi (cran Élevé, vue3dEnrichi.js) un à un, pour le checkup et les comparaisons.
    reglerEnrichi: function (effets) { return _reglerEnrichi(effets); },
    avancer: avancer, tourner: tourner, suivre: suivre, placer: placer, reglerHauteur: reglerHauteur,
    reglerPortee: reglerPortee, reglerPoints: reglerPoints, reglerLampe: reglerLampe, reglerFaisceau: reglerFaisceau,
    reglerPleinJour: reglerPleinJour, limiterPortee: limiterPortee, zoomer: zoomer, reglerNiveauxVus: reglerNiveauxVus,
    reglerCielEau: reglerCielEau, reglerLampePlace: reglerLampePlace,
    reglerEstomper: reglerEstomper, altitude: altitude, entremeles: entremeles, rayon: rayon,
    origineItineraire: origineItineraire, placerSurTracker: placerSurTracker, allerSurTracker: allerSurTracker,
    trackerRecale: trackerRecale,
    charge: function () { return !!THREE; },
    greffer: greffer,
    viser: viser,
    allerA: allerA,
    // Survol de l'itinéraire, à hauteur d'yeux ou vu d'en haut selon la vue : lancer() → true s'il part ;
    // pause([oui]) ; vitesse(1 | 2 | 4 | 8) ; arreter() ; actif() ; proposee() : vue ouverte, hors greffe et hors
    // urgence ; raison() : clé i18n de ce qui empêche de lancer (aucun itinéraire calculé), null sinon.
    survol: { lancer: lancerSurvol, pause: function (oui) { return pauseSurvol(oui); }, vitesse: vitesseSurvol,
      arreter: function () { return _arreterSurvol("api"); },
      actif: function () { return !!(_e && _e.survol); },
      proposee: _survolMontre, raison: _survolRaison },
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
    gesteAnime: function (oui) { if (oui !== undefined) V.poserEtat("_gesteAnime", oui !== false); return _gesteAnime; }
  };
})();
