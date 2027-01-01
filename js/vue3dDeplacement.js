/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dDeplacement.js — déplacement et caméra de la vue 3D : geste d'un passage (fondu, descente), rendu mixte /
// structures / galerie, caméra libre de la vue plongeante, 🛡️ Limiter la portée, portée et lampe, pas à la règle
// du tracker, jamais coincé, changement de niveau (passage 🪜, vue d'édition). Partie de la vue 3D : espace partagé
// et contrats en tête de vue3d.js.

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { _brumeEau, _cielIci, _lisserOeilEau, _majSousEau, _poseEau, _teteSousEau } = V;   // vue3dEau.js
  const { _masseSous } = V;
  const { AMBIANCE, CHATIERE, COLIMACON, DEBOUCHE, GESTE, INCLINAISON, MASSE, PASSAGE, PENOMBRE, PENTE, POINTS, PORTEE, RAILS,
    RAYON_CORPS, RECUL, REGLAGE_LAMPE, SOLEIL, SOL_PAR_RECUL, TUILE, _bloqueDebouche, _bloqueEnZone, _boucle,
    _basculeDebouche, _calerCarre, _colimaconEn, _construireTuile, _couleurFixe, _croisement, _dansDebouche, _dansRing,
    _echelleMurs, _estLigne,
    _fmtNiveau, _jetonsSombres, _libererTuile, _majLampesMembres, _majPanneaux, _majSolActif, _masseBloque,
    _masseDebouche, _oeilMasse, _perce, _percesDe, _placerDalleActif, _placerVoisins, _plongeIci, _poiMasques,
    _premierTag,
    _ralentiMasse, _reindexer, _solColimacon, _solEn, _solMasseDe, _solPlace, _surColimacon, _surPente, _surPenteDe,
    _t, _tab, _tenirColimacon, _toast, _videMasse,
    _voilerTuile, _voisinsVue, _volumeContenant, _vuSousPlafond, _zoneDePente, _zonesDebouche } = V;
  // Définis dans un fichier chargé après celui-ci : liés à la fin du chargement (V.aLier).
  let TAPE, _ajusteur, _appliquerMiniCarte, _bouton, _dessinActif, _dessinPermis, _fichesObjets, _ico,
    _insererAuSol, _itineraire, _lampeGreffe, _majBarreDessin, _majBoutonSuivre, _majRechercheHaut, _majRepere,
    _objetAuPoint, _outilArme, _ouvrirFiche, _ouvrirFicheObjet, _panneauVise, _permisGreffe, _plaqueVisee,
    _pointVise, _poserAuSol, _poserIcone, _poserSommet, _rayonEcran, _refusDessin, _rendreFocus, _retenirEdition,
    _qualite, _suivrePermisDessin;
  V.aLier.push(function () { ({ TAPE, _ajusteur, _appliquerMiniCarte, _bouton, _dessinActif, _dessinPermis,
    _fichesObjets, _ico, _insererAuSol, _itineraire, _lampeGreffe, _majBarreDessin, _majBoutonSuivre,
    _majRechercheHaut, _majRepere, _objetAuPoint, _outilArme, _ouvrirFiche, _ouvrirFicheObjet, _panneauVise,
    _permisGreffe, _plaqueVisee, _pointVise, _poserAuSol, _poserIcone, _poserSommet, _rayonEcran, _refusDessin,
    _qualite, _rendreFocus, _retenirEdition, _suivrePermisDessin } = V); });
  let _gererOmbres, _majEnrichi, _montre, _suivreEnrichi;   // vue3dEnrichi.js
  let _gererGravats;   // vue3dGravats.js
  V.aLier.push(function () { ({ _gererGravats } = V); });
  V.aLier.push(function () { ({ _gererOmbres, _majEnrichi, _montre, _suivreEnrichi } = V); });
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });
  let _gesteAnime = V._gesteAnime;
  V.suivreEtat("_gesteAnime", function (v) { _gesteAnime = v; });

  const TUILES_PAR_IMAGE = 3;       // tuiles construites au plus par image après l'ouverture (pas d'à-coup)
  const RAYONS = 12;                // rayons de RAYON_CORPS autour du point d'arrivée (un tous les 30°)
  const AMBIANCE_PLONGEE = 0.9;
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
  const PASSAGE_ITI = 3;           // m : itinéraire à moins de cette distance de l'arrivée → cap vers sa consigne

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
    e.bandeauNiveau.classList.remove("kta-v3d-bandeau-phrase");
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
    const g = _renduGreffe();
    if (g) return g;
    const r = typeof window.getRenduVue3D === "function" ? window.getRenduVue3D() : null;
    return RENDUS.indexOf(r) >= 0 ? r : "mixte";
  }

  // Rendu imposé par la greffe (ctx.regler({ rendu })), null sinon. ⚠️ contrat : jamais retenu pour le plan
  // (setPlanRenduVue3D) ; le choix de l'utilisateur revient tel quel au retrait.
  function _renduGreffe() {
    const gr = _e && _e.greffe, r = gr && gr.reglage.rendu;
    return RENDUS.indexOf(r) >= 0 ? r : null;
  }

  function _renduSuivant(r) { return RENDUS[(RENDUS.indexOf(r) + 1) % RENDUS.length]; }

  // Sol et plafond d'un seul tenant en mixte et en structures ; en galerie, ceux des pièces (_construireTuileGalerie).
  function _appliquerRendu() {
    const e = _e, gal = !!e.galerie, b = e.boutonRendu;
    const cache = e.plansCaches || {};
    _majEnrichi();
    e.sol.visible = !gal && !cache.sol;
    _majSolActif();
    e.plafond.visible = !gal && e.vue !== "plongee" && !cache.plafond;
    if (b) {
      const ici = RENDU_UI[e.rendu] || RENDU_UI.structures, apres = RENDU_UI[_renduSuivant(e.rendu)];
      _poserIcone(b, ici.icones, _t(ici.nom));
      b.title = _t(apres.passer);
      // Rendu imposé par la greffe : bouton grisé, il dit pourquoi.
      b.disabled = !!_renduGreffe();
      if (b.disabled) b.title += " · " + _t("vue3d.reglageGreffe");
      b.setAttribute("aria-label", _t("vue3d.renduActuel", { mode: _t(ici.nom) }) + " · " + b.title);
      b.dataset.rendu = e.rendu;
    }
    _majRepere();
    e.sale = true;
  }

  // Rendu suivant (mixte → structures → galerie → mixte), ou `vers` s'il est donné ; retenu pour ce plan, scène
  // refaite. Rend le nouveau rendu. Refusé (rend le rendu en cours) tant qu'une greffe impose le sien.
  function basculerRendu(vers) {
    const e = _e;
    if (!e || !window.KtaGalerie) return null;
    if (_renduGreffe()) return e.rendu;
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
        if (!t.obj && (tout || construites < TUILES_PAR_IMAGE)) {
          const avant = _releverCompteurs();
          _construireTuile(t);
          _voilerTuile(t);
          t.compteurs = _partCompteurs(avant);
          construites++;
        }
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
    if (_montre("macon")) e.maconReste = true;   // tuiles neuves ou montrées de nouveau (vue3dMacon.js > _finirMacon)
    _gererOmbres(tout);
    _gererGravats(tout);
  }

  // Compteurs du relevé (etat) tenus par la construction d'une tuile : sa part est gardée sur elle (t.compteurs) et
  // rejouée quand elle est reprise telle quelle (_reprendreTuiles) ; sans cela, une scène refaite en partie ne
  // compterait que ses tuiles refaites. ⚠️ contrat : un compteur ajouté à la construction d'une tuile va dans une de
  // ces listes (nombres ajoutés ; tables nom → nombre ; tableaux ; Map par objet).
  const COMPTEURS = { nombres: ["poiMasques", "facesRemblais", "facesEboulis", "paroisIrregulieres",
    "trianglesIrreguliers", "zonesTube", "poiTube", "halos",
    "zonesCreusees", "paroisCoupees", "zonesPente", "piliersDebouche", "debouchesDessines", "piedsMasse", "frontsMasse",
    "trianglesMasses"], tables: ["zonesDecoupees", "rubans", "liseres", "pansDebouche"], tableaux: ["rideaux"],
    maps: ["piliersBras"] };

  function _releverCompteurs() {
    const e = _e, r = {};
    COMPTEURS.nombres.forEach(function (k) { r[k] = e[k] || 0; });
    COMPTEURS.tables.forEach(function (k) { r[k] = Object.assign({}, e[k] || {}); });
    COMPTEURS.tableaux.forEach(function (k) { r[k] = (e[k] || []).length; });
    COMPTEURS.maps.forEach(function (k) { r[k] = new Map(e[k] || []); });
    r.trianglesMasseMax = e.trianglesMasseMax || 0;
    return r;
  }

  function _partCompteurs(avant) {
    const e = _e, p = { nombres: {}, tables: {}, tableaux: {}, maps: {} };
    COMPTEURS.nombres.forEach(function (k) { if ((e[k] || 0) !== avant[k]) p.nombres[k] = (e[k] || 0) - avant[k]; });
    COMPTEURS.tables.forEach(function (k) {
      const t = e[k] || {}, a = avant[k];
      Object.keys(t).forEach(function (c) {
        if (typeof t[c] !== "number" || t[c] === (a[c] || 0)) return;
        (p.tables[k] || (p.tables[k] = {}))[c] = t[c] - (a[c] || 0);
      });
    });
    COMPTEURS.tableaux.forEach(function (k) {
      if ((e[k] || []).length > avant[k]) p.tableaux[k] = e[k].slice(avant[k]);
    });
    COMPTEURS.maps.forEach(function (k) {
      (e[k] || new Map()).forEach(function (v, c) {
        if (avant[k].get(c) !== v) (p.maps[k] || (p.maps[k] = new Map())).set(c, v);
      });
    });
    if ((e.trianglesMasseMax || 0) > avant.trianglesMasseMax) p.trianglesMasseMax = e.trianglesMasseMax;
    return p;
  }

  function _rejouerCompteurs(p) {
    const e = _e;
    if (!p) return;
    Object.keys(p.nombres).forEach(function (k) { e[k] = (e[k] || 0) + p.nombres[k]; });
    Object.keys(p.tables).forEach(function (k) {
      if (!e[k]) e[k] = {};
      Object.keys(p.tables[k]).forEach(function (c) { e[k][c] = (e[k][c] || 0) + p.tables[k][c]; });
    });
    Object.keys(p.tableaux).forEach(function (k) { e[k] = (e[k] || []).concat(p.tableaux[k]); });
    Object.keys(p.maps).forEach(function (k) {
      if (!e[k]) e[k] = new Map();
      p.maps[k].forEach(function (v, c) { e[k].set(c, v); });
    });
    if (p.trianglesMasseMax) e.trianglesMasseMax = Math.max(e.trianglesMasseMax || 0, p.trianglesMasseMax);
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
    // Eau profonde : la tête plonge avec le fond (vue3dEau.js > _teteSousEau), jamais au ras de l'eau ; le plus bas
    // des deux abaissements (ciel d'une noyée, plongée), sans les ajouter.
    if (e.vue === "plongee") e.dansEau = null;
    else baisse += _teteSousEau(x, z, baisse);
    // 🩸 Chute ou montée en cours (_pas) : l'abaissement de l'œil (vide et eau de la place d'ARRIVÉE) suit la même
    // fraction que le sol affiché, depuis celui du départ (ch.b0) ; appliqué d'un coup, l'œil plongeait (ou se
    // redressait) avant que la caméra ne monte (ou ne tombe) : la hauteur de la caméra est monotone sur toute
    // l'animation.
    const ch = e.chute;
    if (ch && Math.abs(ch.vers - ch.de) > 1e-6) {
      const fr = Math.max(0, Math.min(1, (sol - ch.de) / (ch.vers - ch.de)));
      baisse = ch.b0 + (baisse - ch.b0) * fr;
    }
    e.baisse = baisse;
    let dy = (e.dy || 0) - baisse + sol;
    // Dans l'eau, la hauteur d'yeux est lissée (berge raide d'une zone courte : vue3dEau.js > _lisserOeilEau).
    dy = _lisserOeilEau(x, z, e.oeil + dy, sol + (e.dy || 0) + 0.3, (e.dy || 0) + _cielIci(x, z) - 0.1, e.dy) - e.oeil;
    _majSousEau(e.oeil + dy);
    e.solTete = sol + (e.dy || 0);   // sol sous la tête : vue3dOmbres.js
    e.tete.position.set(x, e.oeil + dy, z);
    e.tete.rotation.set(e.tangage, -cap, 0);
    e.sol.position.set(c.x, 0, c.z);
    _calerCarre();   // le carré suit le centre de la scène, le motif reste fixe sous les pieds
    e.plafond.position.set(c.x, e.hauteur, c.z);
    _placerDalleActif(c);
    _placerVoisins(c);
    e.avatar.position.set(x, 0.45 + sol, z);
    e.avatar.rotation.set(0, -cap, 0);
    _majLampesMembres();
    if (e.vue === "plongee") {
      const fx = Math.sin(cap), fz = -Math.cos(cap), i = e.inclinaison * Math.PI / 180;
      const v = _viseeCamera(), vx = v.x, vz = v.z, h = e.recul * Math.cos(i), y0 = e.vise ? 0 : sol;
      e.camera.position.set(vx - fx * h, y0 + e.recul * Math.sin(i), vz - fz * h);
      e.camera.lookAt(vx, y0, vz);
      e.cameraNiveau = null;
    } else {
      e.camera.position.set(x, e.oeil + dy, z);
      e.camera.rotation.set(e.tangage, -cap, 0);
      // Niveau où la caméra est posée à hauteur d'yeux : un passage change e.niveau avant l'image suivante
      // (vue3d.js > _suivreDebouche ne lit la hauteur de la caméra que si elle est de ce niveau).
      e.cameraNiveau = e.niveau;
    }
    _suivreEnrichi();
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
    if (_fige()) return _figeA("portee", PORTEE);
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
      : window.ktaConfirm(_t("vue3d.limiterTexte"), {
        titre: _t("vue3d.limiterTitre"),
        okLabel: _t("vue3d.limiterOui"),
        cancelLabel: _t("vue3d.limiterNon")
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
    // Tête sous l'eau (vue3dEau.js > _brumeEau) : brouillard et fond à la teinte de l'eau, courts, même portée non
    // limitée ; la lampe est atténuée par _lampeGreffe.
    const eau = haut ? null : _brumeEau();
    const fond = eau ? eau.couleur
      : l.jour && _limitee() ? _couleurFixe(_jetonsSombres().neutre) : _couleurFixe("#000000");
    e.scene.fog.color.copy(fond);
    e.scene.background.copy(fond);
    const loin = haut ? e.recul + r + 2 : e.distance;
    // ⚠️ contrat (décision produit) : portée non limitée (🛡️ décochée), aucun brouillard : on voit tout le plan.
    // Le brouillard est repoussé hors de vue plutôt que retiré (scene.fog = null recompilerait tous les shaders).
    const sansBrume = !_limitee() && !eau;
    e.scene.fog.near = eau ? eau.near : sansBrume ? 1e7 : haut ? e.recul + (l.jour ? 0 : r * 0.3) : e.distance * brume;
    e.scene.fog.far = eau ? Math.min(loin, eau.far) : sansBrume ? 1e7 + 1 : loin;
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
      if (t.obj) t.obj.children.forEach(function (o) { if (_vuSousPlafond(o.userData.famille)) o.visible = !haut; });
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
  // impose portée et distance des points par défaut (PORTEE.defaut, POINTS.defaut), lampe à 100 %, faisceau par défaut et
  // Plein jour coupé ({ portee, intensite } à la place de true : ces deux valeurs-là, _figeA), curseurs et
  // bouton grisés ; les réglages retenus (e.porteeVoulue, e.lampeVoulue, et ceux de l'appareil) ne sont jamais
  // réécrits et reviennent tels quels au retrait ou avec la clé à false (_appliquerGreffeReglages). Sans la clé, la
  // greffe garde portée et lampe de l'utilisateur (Plein jour compris), son facteur lampe s'y multiplie toujours.
  // e.distance = la portée en vigueur.
  function _fige() {
    const gr = _e && _e.greffe;
    return !!gr && gr.reglage.reglagesFiges === true;
  }

  // Valeur figée par la greffe (ctx.regler({ reglagesFiges: { portee, intensite } })), bornée ; celle d'usine sans elle.
  function _figeA(cle, b) {
    const f = _e.greffe.reglage.figes, v = f && typeof f[cle] === "number" ? _borner(f[cle], b) : null;
    return v === null ? b.defaut : v;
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

  // Distance des points (config.js > V3D_POINTS), retenue sur l'appareil : jusqu'où _majPanneaux montre un POI
  // ordinaire à hauteur d'yeux. "tout" ou plus que POINTS.max = toute la portée (Infinity). Rend la distance retenue
  // ("tout" pour le cran), false si une greffe fige les réglages, null vue fermée.
  function reglerPoints(m) {
    const e = _e;
    if (!e) return null;
    if (_fige()) return false;
    const n = m === "tout" ? Infinity : Math.round(Number(m));
    if (!Number.isNaN(n)) {
      const v = n > POINTS.max ? Infinity : Math.max(POINTS.min, n);
      if (typeof window.setVue3DPoints === "function") window.setVue3DPoints(v === Infinity ? "tout" : v);
      e.pointsVoulus = v;
    }
    _majPortee();
    e.sigDesencombre = null;   // le tri des panneaux ne se refait sinon qu'au mouvement de la caméra
    e.sale = true;
    return e.pointsVoulus === Infinity ? "tout" : e.pointsVoulus;
  }

  function _pointsVoulus() {
    return typeof window.getVue3DPoints === "function" ? window.getVue3DPoints() : POINTS.defaut;
  }

  // En vigueur : celle d'usine pendant une greffe qui fige les réglages (_fige), sinon la voulue.
  function _pointsEnVigueur() {
    return _fige() ? POINTS.defaut : _e.pointsVoulus;
  }

  // ⚠️ contrat (décision produit) : au doigt (ktaAppareilTactile), la case 🛡️ revient cochée à chaque ouverture
  // (réécrite sur l'appareil) ; au pointeur fin, la préférence retenue.
  function _limiterVoulu() {
    const tactile = typeof window.ktaAppareilTactile === "function" && window.ktaAppareilTactile();
    if (tactile && typeof window.setVue3DLimiterPortee === "function") window.setVue3DLimiterPortee(true);
    return tactile || typeof window.getVue3DLimiterPortee !== "function" || window.getVue3DLimiterPortee() !== false;
  }

  // Case 🛡️ décochée : un cran de plus au bout du curseur, « Tout le plan ». Le curseur des points a toujours le sien,
  // « Portée » (toute la portée ; mot court : la valeur tient sur une ligne au téléphone).
  function _majPortee() {
    const e = _e;
    if (!e || !e.curseurPortee) return;
    const tout = !_limitee() && e.porteeTout;
    e.curseurPortee.max = String(_limitee() ? PORTEE.max : PORTEE.max + 1);
    const txt = tout ? _t("vue3d.porteeTout") : typeof window.formatDistance === "function"
      ? window.formatDistance(e.distance, 0) : e.distance + " m";
    _majCurseur(e.curseurPortee, e.porteeValeur, tout ? PORTEE.max + 1 : e.distance, "vue3d.porteeAide", txt);
    const p = _pointsEnVigueur(), sans = p === Infinity;
    _majCurseur(e.curseurPoints, e.pointsValeur, sans ? POINTS.max + POINTS.pas : p, "vue3d.pointsAide",
      sans ? _t("vue3d.pointsTout") : typeof window.formatDistance === "function" ? window.formatDistance(p, 0) : p + " m");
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
    const r = !v || _fige() ? { intensite: _fige() ? _figeA("intensite", L.intensite) : L.intensite.defaut, faisceau: L.faisceau.defaut, jour: false }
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

  // D'où part la lumière au cran Ultra (vue3dOmbres.js > OMBRES.places) : "main" ou "frontale", retenu sur l'appareil.
  // Une greffe qui fige les réglages ne la touche pas : elle relève du cran choisi, pas de ce que l'on voit de plus.
  function reglerLampePlace(place) {
    const e = _e;
    if (!e) return null;
    const v = place === "frontale" ? "frontale" : "main";
    e.lampeVoulue.place = typeof window.setVue3DLampePlace === "function" ? window.setVue3DLampePlace(v) : v;
    _majLampePlace();
    e.sale = true;
    return e.lampeVoulue.place;
  }

  // Ligne « Place de la lampe » de la tuile : au cran Ultra seulement ; ailleurs la lampe reste à l'œil.
  function _majLampePlace() {
    const e = _e, l = e && e.ligneLampePlace;
    if (!l) return;
    l.hidden = _qualite() !== "ultra";
    e.boutonsLampePlace.forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.lampePlace === e.lampeVoulue.place ? "true" : "false");
    });
  }

  function _lampeVoulue() {
    const L = REGLAGE_LAMPE, w = window;
    return {
      intensite: _borner(typeof w.getVue3DLampeIntensite === "function" ? w.getVue3DLampeIntensite() : Number.NaN,
        L.intensite) || L.intensite.defaut,
      faisceau: _borner(typeof w.getVue3DFaisceau === "function" ? w.getVue3DFaisceau() : Number.NaN, L.faisceau) ||
        L.faisceau.defaut,
      jour: typeof w.getVue3DPleinJour === "function" ? w.getVue3DPleinJour() === true : false,
      place: typeof w.getVue3DLampePlace === "function" ? w.getVue3DLampePlace() : "main"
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
  // Colimaçon (contrat : vue3d.js > COLIMACON) : près d'une cage d'escalier, le pas est fait par foulées de
  // COLIMACON.foulee m (aucune marche sautée), et monter ou descendre ses marches n'est jamais une chute.
  // `exact` (ctx.placer d'une greffe) : le pas entier ou rien — ni glissement le long d'un mur, ni ralenti sur un
  // talus, ni sortie « jamais coincé » ; une foulée refusée en chemin ramène au départ.
  function _pas(m, angle, exact) {
    const e = _e;
    if (_enChute()) return false;
    const s0 = e.vue === "plongee" ? 0 : _solPlace();
    const n = e.vue !== "plongee" && m > COLIMACON.foulee && _presColimacon(m) ? Math.ceil(m / COLIMACON.foulee) : 1;
    const x0 = e.pos.x, y0 = e.pos.y;
    let ok = false;
    e.pasEscalier = false;
    for (let i = 0; i < n; i++) {
      if (!_pasSurPlace(m / n, angle, exact)) {
        if (exact && ok) { e.pos.x = x0; e.pos.y = y0; ok = false; }
        break;
      }
      ok = true;
    }
    if (ok && e.vue !== "plongee" && !e.pasEscalier) _chuteDepuis(s0);
    return ok;
  }

  // Une cage d'escalier à moins de `m` m de la place ?
  function _presColimacon(m) {
    const e = _e, x = e.pos.x / e.sc, z = e.pos.y / e.sc, l = e.volPassages || [];
    for (let i = 0; i < l.length; i++) {
      const v = l[i];
      if (v.forme === "escalier" && !Number.isInteger(v.traverse) && Math.hypot(x - v.cx, z - v.cz) <= v.r + m) return true;
    }
    return false;
  }

  // Place déplacée depuis un sol à `s0` m (_pas, survol de l'itinéraire) : chute ou montée lancée si le sol a changé
  // de plus de MASSE.marche (contrat de _pas).
  function _chuteDepuis(s0) {
    const e = _e, s1 = _solPlace();
    // Berge d'une eau (vue3dEau.js) : une pente qu'on marche, jamais une chute ni une montée, même d'un grand pas, tant
    // qu'on reste dans des eaux posées au même sol ; entré dans l'eau d'un pas depuis plus haut (bord à pic, front du
    // creux qui la porte, part de la même eau dehors), la caméra plonge (vue3dEau.js > _lisserOeilEau). ⚠️ contrat
    // (décision produit) : sorti de l'eau par un bord à pic, ou remonté par le front d'un creux jusqu'à une eau posée
    // plus haut (ou dans un même siphon : e.poseEau, _teteSousEau), hissé comme sur un front de sol abaissé ; sorti
    // par un front qui descend, la chute — l'œil lissé de l'eau oublié (sinon il traînerait derrière).
    const avant = e.dansEau, q = e.masses && e.masses.length ? _masseSous(e.pos.x / e.sc, e.pos.y / e.sc).m : null;
    const ici = q && q.eau ? q : null;
    const pose = ici ? _poseEau(ici, e.pos.x / e.sc, e.pos.y / e.sc) : 0;
    if (ici && ((avant && e.poseEau === pose) || !(s1 - s0 > MASSE.marche))) return;
    if (avant && Math.abs(s1 - s0) > MASSE.marche) e.oeilEau = null;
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

  function _pasSurPlace(m, angle, exact) {
    const e = _e, a = angle * Math.PI / 180;
    // Masse au sol : la marche ralentit sur un talus de plus de 15° (_ralentiMasse) ; jamais en vue plongeante.
    // Sur les marches d'un colimaçon : COLIMACON.lent.
    e.ralenti = e.vue === "plongee" || exact ? 1
      : _surColimacon() ? COLIMACON.lent : _ralentiMasse(Math.sin(a), -Math.cos(a));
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
    const essais = exact ? [[dx, dy]] : [[dx, dy], [dx, 0], [0, dy]];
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
    // ⚠️ contrat (vue3d.js > COLIMACON) : dans la cage d'un colimaçon, au départ ou à l'arrivée, sa règle — on se
    // tient sur la marche la plus proche de la hauteur des pieds, à COLIMACON.pas au plus ; en sortir vers le sol du
    // niveau suit aussi la règle du niveau (parois de la niche). Départ hors règle (place posée dans la cage
    // autrement que par un pas : arrivée d'un 🪜 au raccord, ouverture, retour de la vue d'édition) : jamais coincé,
    // tout pas passe, au sol du niveau, jusqu'à sortir de la cage ou trouver une marche à hauteur des pieds.
    const v0 = pd ? null : _colimaconEn(e.pos.x / e.sc, e.pos.y / e.sc);
    let pieds = null;
    const lirePieds = function () {
      if (pieds) return pieds;
      const c = _surColimacon(), y = c ? c.y : _solEn(e.pos.x / e.sc, e.pos.y / e.sc);
      const o = v0 ? _solColimacon(v0, e.pos.x / e.sc, e.pos.y / e.sc, y) : null;
      pieds = { y: y, tenu: !v0 || (!!o && Math.abs(o.y - y) <= COLIMACON.pas) };
      return pieds;
    };
    let auDepartZone = -1;
    const departZone = function () {
      if (auDepartZone < 0) auDepartZone = Math.max(0, _bloqueEnZone(e.pos.x, e.pos.y, e.pos.x, e.pos.y, 1, 0, pd.p.autre));
      return auDepartZone;
    };
    for (let i = 0; i < essais.length; i++) {
      const sx = essais[i][0], sy = essais[i][1], l = Math.hypot(sx, sy);
      if (l < 1e-9) continue;
      const x1 = e.pos.x + sx, y1 = e.pos.y + sy;
      const v1 = pd ? null : _colimaconEn(x1 / e.sc, y1 / e.sc);
      if (v0 || v1) {
        const P = lirePieds();
        let o = null;
        if (v1) {
          o = _solColimacon(v1, x1 / e.sc, y1 / e.sc, P.y);
          if (!o || Math.abs(o.y - P.y) > COLIMACON.pas) {
            if (P.tenu) continue;
            o = null;
          }
        } else {
          if (P.tenu && Math.abs(_solEn(x1 / e.sc, y1 / e.sc) - P.y) > COLIMACON.pas) continue;
          const n = _balayage(e.pos.x, e.pos.y, x1, y1, sx / l, sy / l);
          if (n < 0 || (n > 0 && n > depart())) continue;
        }
        _poser(x1, y1);
        _tenirColimacon(v1, o);
        e.pasEscalier = true;
        return true;
      }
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
    if (exact || (pd && Math.abs(pd.dy) >= PENTE.sortie)) { e.butees++; return false; }
    // Sur une marche : le noyau, les parois de la cage et la marche trop haute tiennent.
    if (v0 && lirePieds().tenu) { e.butees++; return false; }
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
    const sauf = _poiMasques();
    if (G.dansZone(x, y, n, e.rendu, sauf) ||
        G.zonesBloquent(_rayons([], x, y, RAYON_CORPS * e.sc), n, undefined, e.rendu, sauf).some(Boolean)) return true;
    if (_videMasse(x / e.sc, y / e.sc) < MASSE.ramper) return true;   // masse au sol : trop peu de vide pour y être
    if (e.galerie) return !G.dedans(x, y, n, sauf);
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
    const hors = _horsMargelleFermee(e.pos.x, e.pos.y);
    if (hors) {
      e.pos.x = hors.x; e.pos.y = hors.y;
      e.degagements++;
      e.sale = true;
      return true;
    }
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

  // 🩸 Margelle FERMÉE (puits à corde, galerieEmprise.js > _margelleFermee) : une place dans sa bouche (arrivée au
  // point du POI ou à son raccord, vue ouverte là) y enfermerait le corps sans que _coince le voie (au centre, il ne
  // touche pas la pierre). → place au bord extérieur de la margelle, d'abord du côté de l'axe de galerie le plus
  // proche, puis par pas de 15° de part et d'autre ; null si (x, y) px n'est dans aucune margelle fermée.
  function _horsMargelleFermee(x, y) {
    const e = _e, sc = e.sc, xm = x / sc, zm = y / sc;
    const dans = function (q, px, pz, marge) {
      const ep = (q.margelle.ep || 0) + marge, dx = px - q.cx, dz = pz - q.cz;
      const c = Math.cos(q.dir || 0), s = Math.sin(q.dir || 0);
      return Math.abs(dx * c + dz * s) < q.a + ep && Math.abs(-dx * s + dz * c) < q.b + ep;
    };
    const v = (e.volPassages || []).filter(function (q) {
      return q.sol && q.margelle && q.margelle.ferme && Number.isFinite(q.cx) && dans(q, xm, zm, 0);
    })[0];
    if (!v) return null;
    const m = e.galerie || e.mixte, pp = m ? m.plusProche(v.cx * sc, v.cz * sc, _rayonLibre()) : null;
    const a0 = pp && Math.hypot(pp.x / sc - v.cx, pp.y / sc - v.cz) > 0.01
      ? Math.atan2(pp.y / sc - v.cz, pp.x / sc - v.cx) : (v.dir || 0);
    const r0 = Math.max(v.a, v.b) + (v.margelle.ep || 0) + 0.05;
    for (let r = r0; r <= r0 + 2.5; r += 0.25) {
      for (let k = 0; k < 24; k++) {
        const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 12;
        const qx = v.cx + r * Math.cos(a), qz = v.cz + r * Math.sin(a);
        if (!dans(v, qx, qz, RAYON_CORPS) && !_coince(qx * sc, qz * sc)) return { x: qx * sc, y: qz * sc };
      }
    }
    return null;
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
    if (gal && !window.KtaGalerie.dedans(x0, y0, _niveauPas(), _poiMasques())) return 0;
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
  // Le segment sg ([x0, y0, x1, y1] px) coupe-t-il un morceau de ligne qui plonge jusqu'au sol du niveau
  // (e.plongeLignes) ?
  function _coupeLignePlongeante(sg) {
    const l = _e.plongeLignes, a = [sg[0], sg[1]], b = [sg[2], sg[3]];
    for (let i = 0; i < l.length; i++) {
      const pts = l[i].points;
      for (let k = 0; k + 1 < pts.length; k++) {
        if (_croisement(a, b, [pts[k].x, pts[k].y], [pts[k + 1].x, pts[k + 1].y])) return true;
      }
    }
    return false;
  }

  function _juger(segs, depart) {
    const n = _niveauPas(), z = window.KtaGalerie.zonesBloquent(segs, n, depart, _e.rendu, _poiMasques());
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
        const q = window.ktaSegmentsBloquesParStructure(segs, o, true, function (s) {
          return _plongeIci(s) && !_estLigne(s.type);
        });
        r = r.map(function (b, i) { return b || q[i]; });
      });
      // Leurs lignes (fronts, murs) : les morceaux au-dessus du trou seulement, un pas qui les coupe est refusé.
      if ((_e.plongeLignes || []).length) {
        r = r.map(function (b, i) { return b || _coupeLignePlongeante(segs[i]); });
      }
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

  // ⚠️ contrat (décision produit) — REMONTER d'un débouché sans pente ni passage : au niveau du dessous, dans la
  // partie percée, à moins de PASSAGE m d'un bord du trou, la boîte 🪜 propose de remonter (_ciblesProches) ; le
  // toucher pose sur le sol du niveau de la zone, juste au bord, côté extérieur (_bordDebouche), scène passée à ce
  // niveau, par le geste des passages. Ni tracé ni POI requis ; l'itinéraire n'en sait rien.
  // Place libre (px du plan) sur le sol du niveau de la zone `z` (débouché `d`), à REMONTEE.dehors m hors du
  // contour, en face du point du bord percé le plus proche de (x, zz) m, à `max` m au plus → { x, y, d (m), bx, by
  // (px, ce point du bord) } | null.
  // Libre : hors de tout contour qui débouche, de toute structure de ce niveau et de toute zone qui bouche, dans
  // l'emprise de ses tubes en rendu galerie, dans l'image du plan ; `garder(px, py)`, s'il est donné, en plus.
  // 🩸 Rendu mixte : la règle du pas de ce niveau (_juger, _coince) jugée avec SON modèle, la place étant lue depuis le
  // niveau du dessous (remonter) — jamais dans la roche entre les parois d'un tube (hors tube et chambre, à moins de
  // smartNavRadiusM d'un axe en tube), ni un corps qui touche une paroi ; sinon, posé à 10 cm d'une paroi ou derrière
  // elle, on voyait au travers.
  const REMONTEE = { dehors: 0.7, pas: 0.5 };
  function _bordDebouche(z, d, x, zz, max, garder) {
    const e = _e, sc = e.sc, G = window.KtaGalerie, p = _percesDe(z, d.dessous), ring = p.ring, cand = [];
    if (p.aucun || ring.length < 3) return null;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      const nx = dz / l, nz = -dx / l;   // vers l'extérieur (anneau en sens positif)
      const tp = Math.max(0, Math.min(1, ((x - a[0]) * dx + (zz - a[1]) * dz) / (l * l)));
      const k = Math.max(1, Math.ceil(l / REMONTEE.pas)), ts = [tp];
      for (let j = 0; j <= k; j++) ts.push(j / k);
      ts.forEach(function (t) {
        const bx = a[0] + dx * t, bz = a[1] + dz * t, dist = Math.hypot(bx - x, bz - zz);
        if (dist <= max) cand.push({ bx: bx, bz: bz, x: bx + nx * REMONTEE.dehors, z: bz + nz * REMONTEE.dehors,
          ix: bx - nx * DEBOUCHE.sonde, iz: bz - nz * DEBOUCHE.sonde, d: dist });
      });
    }
    cand.sort(function (u, v) { return u.d - v.d; });
    const pc = window.PLAN_CONFIG && window.PLAN_CONFIG.plan, S = window.ktaSegmentsBloquesParStructure;
    const mod = e.rendu === "galerie" && G ? G.modele(d.niveau) : null;
    const mix = e.rendu === "mixte" && G ? G.modele(d.niveau, true) : null, R = _rayonLibre();
    const trous = _zonesDebouche().map(function (o) { return _percesDe(o.z, o.d.dessous).ring; });
    for (let i = 0; i < cand.length; i++) {
      const c = cand[i], px = c.x * sc, py = c.z * sc;
      if (!_perce(p, c.ix, c.iz)) continue;
      if (pc && (px < 0 || py < 0 || px > pc.imageWidth || py > pc.imageHeight)) continue;
      if (trous.some(function (r) { return _dansRing(r, c.x, c.z); })) continue;
      // Rendu galerie : la place et un corps autour d'elle dans l'emprise des tubes (sinon le premier pas bute).
      if (mod && mod.pieces.length && (!mod.dedans(px, py) || _rayons([], px, py, RAYON_CORPS * sc).some(function (r) {
        return !mod.dedans(r[2], r[3]);
      }))) continue;
      if (G && typeof G.dansZone === "function" && G.dansZone(px, py, d.niveau, e.rendu, _poiMasques())) continue;
      if (mix && mix.pieces.length && !mix.dedans(px, py) && !mix.enChambre(px, py)) {
        const pp = mix.plusProche(px, py, R);
        if (pp && mix.tubeAu(pp.arete, pp.t)) continue;
      }
      if (e.rendu !== "galerie" && typeof S === "function") {
        const segs = _rayons([[c.bx * sc, c.bz * sc, px, py]], px, py, RAYON_CORPS * sc);
        if (S(segs, d.niveau, true).some(Boolean)) continue;
        if (mix && G.paroisBloquent(segs, d.niveau).some(Boolean)) continue;
      }
      if (garder && !garder(px, py)) continue;
      return { x: px, y: py, d: c.d, bx: c.bx * sc, by: c.bz * sc };
    }
    return null;
  }

  // ⚠️ contrat (décision produit) — ARRIVÉE HORS DU TROU : l'arrivée d'un passage 🪜, ou d'un colimaçon gravi à pied
  // (vue3d.js > _suivreColimacon), dans la partie percée d'un sol abaissé qui débouche du niveau d'arrivée (raccord ou
  // POI posé dans le trou) y ferait retomber à l'image suivante (vue3d.js > _suivreDebouche). Elle est posée au bord
  // libre le plus proche (_bordDebouche, à toute distance), debout sur le sol du niveau, à une place que la règle du
  // pas du niveau d'arrivée ne juge pas coincée (_coince : en rendu mixte, hors des parois des tubes) et que
  // `garder(px, py)`, s'il est donné, accepte. → null hors du trou ; posée au bord : { x, y } (px, du bord vers la
  // place : la direction qui s'éloigne du trou, _capArrivee) ; false si aucun bord libre (trou de paroi à paroi,
  // entouré de structures) : l'appelant reste au niveau quitté.
  function _arriveeHorsTrou(garder) {
    const e = _e, x = e.pos.x / e.sc, z = e.pos.y / e.sc, m = _basculeDebouche(x, z);
    if (!m || m.decale) return null;
    const b = _bordDebouche(m.z, { niveau: m.debouche.niveau, dessous: m.debouche.dessous }, x, z, Infinity,
      function (px, py) { return !_coince(px, py) && (!garder || garder(px, py)); });
    if (!b) return false;
    e.pos.x = b.x; e.pos.y = b.y;
    e.arriveesAuBord = (e.arriveesAuBord || 0) + 1;
    console.log("[Vue3D] arrivée dans le trou d'un sol abaissé qui débouche : posée au bord, à " + b.d.toFixed(2) +
      " m");
    return { x: b.x - b.bx, y: b.y - b.by };
  }

  // Niveaux proposés : ceux des passages à moins de PASSAGE m, le plus proche d'abord.
  function _ciblesProches() {
    const e = _e;
    _boucle().cibles++;
    if (e.mode !== "libre") return [];
    const loin = function (p) { return Math.hypot(p.x - e.pos.x, p.y - e.pos.y) / e.sc; };
    const liste = (e.passages || []).map(function (p) { return { p: p, d: loin(p) }; })
      .filter(function (q) { return q.d <= PASSAGE; }).sort(function (a, b) { return a.d - b.d; });
    const vus = {}, out = [];
    liste.forEach(function (q) {
      q.p.cibles.forEach(function (c) {
        if (vus[c.niveau] || c.niveau === e.niveau) return;
        vus[c.niveau] = true;
        out.push({ niveau: c.niveau, x: c.x, y: c.y, depuis: q.p, proche: q.d <= PASSAGE });
      });
    });
    // Au fond d'un débouché emprunté, près d'un bord du trou : remonter au niveau de la zone (contrat : REMONTEE),
    // si aucun passage proche n'y mène déjà.
    if (e.vue !== "plongee" && Number.isInteger(e.niveau)) {
      const x = e.pos.x / e.sc, z = e.pos.y / e.sc, m = _masseDebouche(x, z);
      if (m && m.decale && !vus[m.debouche.niveau] && _solMasseDe(m, x, z) < MASSE.marche) {
        const b = _bordDebouche(m.z, { niveau: m.debouche.niveau, dessous: m.debouche.dessous }, x, z, PASSAGE);
        if (b) out.push({ niveau: m.debouche.niveau, x: b.x, y: b.y, depuis: null, proche: true, bord: true,
          dos: { x: b.x - b.bx, y: b.y - b.by } });
      }
    }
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
    if (c.bord) {
      const t = _t("vue3d.passageBord", { fleche: "▲", n: _fmtNiveau(c.niveau) });
      return { court: t, long: t };
    }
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
  // d'arrivée (_capArrivee). Arrivée dans le trou d'un débouché : au bord libre le plus proche, sinon le passage est
  // refusé, place et niveau quittés rendus, avertissement (_arriveeHorsTrou). Posée au bord (là, ou par « remonter »,
  // c.dos) : dos au trou.
  function _basculerNiveau(c) {
    const e = _e;
    if (!e) return false;
    const cfg = window.APP_CONFIG || {};
    const avant = { niveauLibre: e.niveauLibre, actifVu: e.actifVu, x: e.pos.x, y: e.pos.y };
    e.niveauLibre = c.niveau;
    e.actifVu = Number.isInteger(cfg.activeLevel) ? cfg.activeLevel : 0;
    if (Number.isFinite(c.x) && Number.isFinite(c.y)) { e.pos.x = c.x; e.pos.y = c.y; }
    else if (c.depuis && !c.proche) { e.pos.x = c.depuis.x; e.pos.y = c.depuis.y; }
    e.aBouge = true; e.libreBouge = true;
    console.log("[Vue3D] passage vers le niveau " + c.niveau);
    _reindexer();
    _degager();
    const bord = _arriveeHorsTrou();
    if (bord === false) {
      e.niveauLibre = avant.niveauLibre; e.actifVu = avant.actifVu;
      e.pos.x = avant.x; e.pos.y = avant.y;
      e.arriveesSansBord = (e.arriveesSansBord || 0) + 1;
      console.log("[Vue3D] arrivée dans le trou d'un sol abaissé qui débouche, sans bord libre : passage refusé");
      _reindexer();
      _majPassage();
      _toast(_t("vue3d.passageSansBord"), "warn");
      e.sale = true;
      return false;
    }
    e.changementsNiveau++;
    // Remonter au bord (c.dos) : la place est déjà hors du trou, _arriveeHorsTrou n'a rien posé ; même regard que
    // l'échelle posée au bord, sinon l'axe pris du côté le plus long pouvait faire face au trou.
    e.cap = _capArrivee(bord || c.dos || null);
    _majPassage();
    _annoncerNiveau();
    e.sale = true;
    return true;
  }

  // Cap à l'arrivée d'un passage : le long de l'itinéraire s'il passe à moins de PASSAGE_ITI m (vers sa prochaine
  // consigne, ItiGuidage.apercu > capTrajet), sinon le long de l'axe de galerie le plus proche, du côté où il est le
  // plus long ; rien de tout cela : cap gardé. Arrivée posée au bord d'un trou (`dos` : direction px qui s'en
  // éloigne, _arriveeHorsTrou) : l'axe dans le sens qui s'éloigne du trou s'il le quitte à moins de 60°, sinon son
  // côté le plus long (il longe le bord) ; sans axe, `dos` lui-même.
  function _capArrivee(dos) {
    const e = _e, G = window.ItiGuidage, niv = e.niveau === null ? undefined : e.niveau;
    if (G && typeof G.apercu === "function" && _itineraire()) {
      const ap = G.apercu(e.pos, { niveau: niv });
      if (ap && ap.visible && ap.distM <= PASSAGE_ITI && Number.isFinite(ap.capTrajet)) return ap.capTrajet;
    }
    const m = e.galerie || e.mixte || (window.KtaGalerie ? window.KtaGalerie.modele(niv) : null);
    const pp = m ? m.plusProche(e.pos.x, e.pos.y, _rayonLibre()) : null;
    const ld = dos ? Math.hypot(dos.x, dos.y) : 0;
    const cap = function (dx, dy) { return (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360; };
    if (!pp) return ld > 1e-9 ? cap(dos.x, dos.y) : e.cap;
    const r = m.aretes[pp.arete];
    let sens = 1 - pp.t >= pp.t ? 1 : -1;
    const ax = r.bx - r.ax, ay = r.by - r.ay, la = Math.hypot(ax, ay);
    if (la < 1e-9) return ld > 1e-9 ? cap(dos.x, dos.y) : e.cap;
    if (ld > 1e-9) {
      const p = (ax * dos.x + ay * dos.y) / (la * ld);
      if (Math.abs(p) >= 0.5) sens = p > 0 ? 1 : -1;
    }
    return cap(ax * sens, ay * sens);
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

  Object.assign(V, { _mouvementReduit, _allerNiveau, _annoncerNiveau, _appliquerGreffeReglages, _appliquerPortee, _appliquerRendu,
    _appliquerVue, _arriveeHorsTrou, _auDessus, _balayage, _bordDebouche, _capArrivee, _centreScene, _chuteDepuis,
    _coince, _degager, _diagPlan,
    _distTuile, _distanceEnVigueur, _ecartTuiles, _enChute, _fige, _gererTuiles, _juger, _lampeEnVigueur,
    _lampeVoulue, _lancerGeste, _limitee, _limiterVoulu, _lireNord, _lisse, _majBandeauNiveau, _majBoutonPlace,
    _majBoutonsIncl, _majGeste, _majLampe, _majLampePlace, _majLimiter, _majNiveauEdition, _majPassage, _majPortee, _niveauPas,
    _niveauxEdition, _orienterSoleil, _panner, _pas, _passerEnLibre, _placerCamera, _pointLibre, _pointsEnVigueur, _pointsVoulus, _porteeVoulue,
    _rattacher, _rayonScene, _rayonVue, _rayons, _rayonsBloques, _reculMax, _rejouerCompteurs, _renduVoulu, _toucher,
    _viseeCamera,
    basculerRendu, changerNiveau, incliner, limiterPortee, niveauEdition, panner, reglerFaisceau, reglerLampe,
    reglerLampePlace, reglerPleinJour, reglerPoints, reglerPortee, surPlace, zoomer });
})();
