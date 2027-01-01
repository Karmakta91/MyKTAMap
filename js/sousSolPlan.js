/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolPlan.js — outil « Sous-sol » sur la carte du plan : points du BRGM posés sur un plan calé, altitude au toucher.
// Ouvert par le panneau du fond de carte (fondOsmPlan.js). Expose window.KtaSousSolPlan : basculer, ouvrir, fermer,
//   ouvert, calageAbsent, etat.
// Aucune requête ici : tout passe par window.KtaSousSol (sousSolDonnees.js), sa porte.
// 🔒 La zone demandée est KtaSousSol.zoneAutour (élargie, calée sur une grille), jamais l'emprise du plan ; l'altitude
//   part arrondie à DECIMALES_ALTI, et la fiche le dit avant le toucher. Ouvrir l'outil n'envoie rien : la bande dit ce
//   qui partira, « Chercher » l'envoie.
// ⚠️ Consultation seule : calque à part, absent de layerEditor, de la session, des exports, de l'itinéraire et de la 3D.
//   Plan quitté : tout est oublié (une zone gardée reste, sans rien du plan).
// 🩸 Pane DANS le pane de rotation (plan orienté), sous les POI du plan (600) : un POI touché ouvre sa propre fiche.
// Garde-fou : scripts/check-sous-sol.js · checkup : scripts/smoke/checkup-sous-sol-plan.js
// Doc : docs/architecture/vue-osm.md (Outil Sous-sol).

(function () {
  "use strict";

  const S = window.KtaSousSol, F = window.KtaSousSolFiches, R = window.KtaSousSolResultats, K = window.KtaSousSolCoupe, P = window.KtaSousSolCalage;
  if (!S || !F || !R || !K || !P) { console.warn("[SousSolPlan] module de l'outil absent : outil indisponible"); return; }

  const PANE = "ktaSousSol";
  const RAYON_GROUPE = 44;      // px : deux points plus proches se regroupent
  const DECIMALES_ALTI = 4;     // point envoyé à l'IGN : ~10 m
  const VEILLE_MS = 1000;       // relecture de l'urgence et de la carte : aucun des deux n'émet d'événement commun
  const VAR_HAUTEUR = "--kta-soussol-bande-h";   // hauteur de la bande : boussole et bouton nord passent au-dessus
  const VAR_CREDIT = "--kta-soussol-credit-h";   // hauteur du crédit : il ne bouge pas, la bande se pose dessus

  let _map = null, _couche = null, _bande = null, _obs = null, _veille = null, _credit = null, _creditVu = null;
  let _transfo = null;          // KmzExport.buildTransformCalib du calage effectif
  let _planId = null;           // plan des résultats en mémoire
  let _res = null;              // dernier résultat : gardé quand l'outil se ferme
  let _surPlan = [];            // objets de _res dans les limites de la carte du plan
  let _garde = null;            // id de la zone gardée hors ligne que montre _res, ou null
  let _attente = null;          // { faites: { id: etat } } pendant une recherche
  let _erreur = null;           // code d'erreur de la recherche entière
  let _ignCite = false;
  let _replie = false;
  let _groupes = null, _poseur = null;   // _poseur : sousSolFiches.js > poseur
  let _origine = null, _abaissees = null, _zLimites = null;  // maxBounds du plan, celles posées ici, et à quel zoom
  let _tour = 0;
  let _popupFermee = 0;         // heure de la dernière popup fermée : le toucher qui ferme une fiche n'en ouvre pas une autre
  const _coches = { forages: true, carrieres: true, mouvements: true, cavites: true };

  const esc = function (s) { return window.ktaEsc(s); };
  const _t = F.t, _ico = F.ico, _nb = F.nb;

  // ── Calage : GPS ↔ carte du plan ──────────
  function _hauteur() { return Number((window.APP_CONFIG || {}).imageHeight); }
  function _lireCalage() {
    const g = window.OsmView && typeof window.OsmView.getGeorefEffectif === "function" ? window.OsmView.getGeorefEffectif() : null;
    if (!window.map || !window.PLAN_CONFIG || !g || !window.KmzExport || !(_hauteur() > 0)) return null;
    try { return window.KmzExport.buildTransformCalib(g); }
    catch (e) { console.warn("[SousSolPlan] calage inutilisable :", e); return null; }
  }
  function calageAbsent() { return !!window.PLAN_CONFIG && !_lireCalage(); }
  function _versCarte(o) {
    const p = window.KmzExport.gpsToPlan(_transfo, o.lat, o.lon);
    return L.latLng(window.convertCoord(p.x, p.y));
  }
  function _versGps(ll) {
    const g = window.KmzExport.planToGps(_transfo, ll.lng, _hauteur() - ll.lat);
    return { lat: g.lat, lon: g.lng };
  }
  // Rectangle GPS d'un rectangle de la carte du plan (ses 4 coins, le plan peut être tourné par rapport au nord).
  function _boite(b) {
    const c = [b.getSouthWest(), b.getNorthWest(), b.getNorthEast(), b.getSouthEast()].map(_versGps);
    const lat = c.map(function (p) { return p.lat; }), lon = c.map(function (p) { return p.lon; });
    return { sud: Math.min.apply(null, lat), nord: Math.max.apply(null, lat), ouest: Math.min.apply(null, lon), est: Math.max.apply(null, lon) };
  }
  // Ce que la bande cache de la carte, en pixels : tout son bas, ou son côté droit quand la coupe est posée à côté.
  function _cache() {
    const r = _bande && _bande.getBoundingClientRect(), c = _map.getContainer().getBoundingClientRect();
    if (!r || !r.height) return { bas: 0, droite: 0 };
    return K.ouverte() && r.left > c.left + 60 ? { bas: 0, droite: Math.max(0, c.right - r.left) } : { bas: Math.max(0, c.bottom - r.top), droite: 0 };
  }
  function _image() { return L.latLngBounds([[0, 0], [_hauteur(), Number(window.APP_CONFIG.imageWidth)]]); }
  // Tout ce que la carte peut montrer (image, calques image, marge : map.js > _ktaLimitesCarte), outil fermé.
  // 🔒 Jamais les limites abaissées ci-dessous : la zone demandée au BRGM en grandirait.
  function _limites() {
    const m = _map.options.maxBounds;
    if (m !== _abaissees) _origine = m;     // reposées entre-temps (map.js > ktaRecalculerLimitesCarte)
    return _origine ? L.latLngBounds(_origine) : _image();
  }
  // La bande cache un bord de la carte : la limite recule d'autant, sinon ce bord du plan resterait dessous. Compté en
  // pixels d'écran, donc refait au zoom, au changement de taille et par la veille.
  // ⚠️ Écrit options.maxBounds sans setMaxBounds : Leaflet et mapBearing.js le relisent à chaque geste, et la carte
  // garde son écouteur. Vue tournée : le bas de l'écran peut être n'importe quel côté du plan, tous reculent.
  function _abaisser() {
    if (!_map || !_bande) return;
    const l = _limites(), cache = _cache();
    if (!_origine) return;
    const tournee = !!window.MapBearing && Math.abs(window.MapBearing.getBearing()) > 0.01;
    const px = function (v) { return v / _map.options.crs.scale(_map.getZoom()); }, bas = px(cache.bas), droite = px(cache.droite);
    const cote = tournee ? bas + droite : 0;
    _zLimites = _map.getZoom();
    const n = L.latLngBounds([[l.getSouth() - (cote || bas), l.getWest() - cote], [l.getNorth() + cote, l.getEast() + (cote || droite)]]);
    if (_abaissees && _map.options.maxBounds === _abaissees && n.equals(_abaissees, 0.01)) return;
    _map.options.maxBounds = _abaissees = n;
  }
  // Limites changées hors d'un zoom : une vue devenue hors limites y revient tout de suite.
  // 🩸 Pendant un pincement le zoom varie sans zoomend : ramener la vue ferait sauter la carte sous les doigts.
  function _suivreBande() {
    if (!_map || (_abaissees && _map.getZoom() !== _zLimites)) return;
    const avant = _abaissees;
    _abaisser();
    if (_abaissees && _abaissees !== avant) _map.panInsideBounds(_abaissees, { animate: false });
  }
  function _rendreLimites(map) {
    if (_abaissees && map.options.maxBounds === _abaissees) {
      map.options.maxBounds = _origine;
      if (map === window.map) map.panInsideBounds(_origine, { animate: false });
    }
    _origine = _abaissees = null;
  }
  function _zone() { return S.zoneAutour(_boite(_limites())); }

  // ── Profondeur d'un forage face aux niveaux du plan ──────────
  // Sols des niveaux SOUS la surface (config.js > getPlanProfondeurs, négatif vers le bas), du plus haut au plus bas. Plan à
  // un niveau : le niveau 0, le seul que sa fenêtre de saisie écrit (profondeurNiveaux.js).
  // 🩸 Le Générateur pré-remplit sa table (config.js > proposerProfondeurs) : une table du plan-config égale à cette
  // proposition n'a peut-être jamais été mesurée. Elle est tenue pour inconnue, sauf validée dans les Réglages du plan
  // (préférence) : mieux vaut ne rien dire que situer un forage sur une valeur supposée.
  function _tableSaisie() {
    const t = (typeof window.getPlanProfondeurs === "function" && window.getPlanProfondeurs()) || {}, cles = Object.keys(t);
    if (window.PLAN_CONFIG && window.PLAN_CONFIG.plan && window.PLAN_CONFIG.plan.niveauxProfondeur === t) {
      const p = window.proposerProfondeurs(cles.map(Number));
      if (cles.every(function (k) { return t[k] === p[k]; })) return {};
    }
    return t;
  }
  function _solsDesNiveaux() {
    const t = _tableSaisie();
    return Object.keys(t).filter(function (k) { return Number.isFinite(t[k]) && t[k] < 0 && (_multi() || k === "0"); })
      .map(function (k) { return { niveau: Number(k), sol: -t[k] }; }).sort(function (a, b) { return a.sol - b.sol; });
  }
  // → [phrase, réserve], ou [] sans profondeur connue d'un côté ou de l'autre.
  function _faceAuxNiveaux(o) {
    const l = o.c === "forages" && o.prof > 0 ? _solsDesNiveaux() : [];
    if (!l.length) return [];
    const dire = function (x) {
      return x && { niveau: (x.niveau > 0 ? "+" : "") + x.niveau, sol: window.formatDistance(x.sol, x.sol % 1 ? 1 : 0) };
    };
    const n = l.filter(function (x) { return o.prof >= x.sol; }).length, a = dire(l[n - 1]), b = dire(l[n]), un = _multi() ? "" : "Mono";
    return [!a ? _t("soussol.niveaux.audessus" + un, b) : !b ? _t("soussol.niveaux.audessous" + un, a)
      : _t("soussol.niveaux.entre", { niveau: a.niveau, sol: a.sol, niveau2: b.niveau, sol2: b.sol }), _t("soussol.niveaux.reserve")];
  }

  const _vue = {
    get map() { return _map; },
    get res() { return _res || K.recu(); },
    prendre: K.prendre,
    versCarte: _versCarte,
    niveaux: _faceAuxNiveaux,
    calage: function (o) { return P.fiche(_pourCalage, o); },
    surAltitude: function () { _ignCite = true; _majCredit(); },
    decimales: DECIMALES_ALTI,
    get noteAltitude() { return _t("soussol.plan.altiNote"); },
    cote: 50,   // les barres d'outils couvrent les deux bords
    // La bande cache le bas de la carte : la fiche s'ouvre au-dessus d'elle.
    marges: function () { return Math.max(20, Math.ceil(_cache().bas) + 12); },
    droite: function () { return _cache().droite; }
  };
  // Carte servie à la coupe du terrain (sousSolCoupe.js), avec les galeries du plan.
  // ⚠️ `pieces` : les galeries comme la vue 3D les bâtit, à leur largeur en mètres ; null sans échelle.
  // 🔒 La zone cherchée reste _zone() : la place de la ligne n'y change rien.
  function _multi() { return window.APP_CONFIG.multiLevel === true; }
  const _pieces = new WeakMap();
  // ── Structures et zones d'un niveau, pour le bloc de terrain ──────────
  // Part de la hauteur du niveau : pleine pour ce qui bouche, le reste posé au sol.
  const HAUT_ZONE = { remblais: 1, effondrement: 1, inaccessible: 1, eau: 0.2 }, AU_SOL = 0.14;
  const LIGNE_M = { "mur-ligne": 0.4 }, FRONT_M = 0.3;      // épaisseurs de la vue 3D
  const _objets = new Map();    // niveau → { cle, l }
  function _hautZone(z) {
    if (z.type === "eau" && z.profondeurEau === "noyee") return 1;
    if (z.type === "masse-sol") return Math.max(AU_SOL, Math.min(1, typeof window.ktaCombleZone === "function" ? window.ktaCombleZone(z) : 0.5));
    return HAUT_ZONE[z.type] || AU_SOL;
  }
  // Ligne épaissie : un rectangle par tronçon, prolongé d'une demi-épaisseur pour fermer les angles.
  function _epaissir(pts, demi) {
    const l = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], g = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (g < 1e-6) continue;
      const u = (b[0] - a[0]) / g * demi, v = (b[1] - a[1]) / g * demi;
      l.push([[a[0] - u + v, a[1] - v - u], [b[0] + u + v, b[1] + v - u], [b[0] + u - v, b[1] + v + u], [a[0] - u - v, a[1] - v + u]]);
    }
    return l;
  }
  // ⚠️ contrat : types et calques masqués sur la carte le sont ici aussi ; le filtre des niveaux, non (le bloc les montre tous).
  // Même état, même tableau rendu : l'appelant y reconnaît un relevé inchangé.
  function _objetsDe(n) {
    const sc = Number(window.APP_CONFIG.scale), f = window._ktaRuntimeFilters || {}, calques = window.dataLayerGroups || {}, niveau = _multi() ? n : null;
    if (!(sc > 0)) return [];
    const garder = function (genre, set, session, embarques) {
      const montre = function (calque) { return function (o) {
        const c = calque || (o && o.layerId);
        return !!o && Array.isArray(o.points) && o.points.length > 1 && !(f[set] instanceof Set && !f[set].has(o.type)) && !(c && calques[c] && window.map && !window.map.hasLayer(calques[c])) &&
          (niveau === null || (genre === "zones" && typeof window.ktaNiveauxObjet === "function" ? window.ktaNiveauxObjet(o).indexOf(niveau) >= 0 : (Number.isInteger(o.level) ? o.level : 0) === niveau));
      }; };
      return ((window[session] && window[session]()) || []).filter(montre("editor")).concat(((window[embarques] && window[embarques]()) || []).filter(montre(null)))
        .map(function (o) { return { genre: genre, o: o }; });
    };
    const bruts = garder("zones", "zoneTypes", "getZones", "getAllEmbeddedZones").concat(garder("structures", "structTypes", "getStructures", "getAllEmbeddedStructures"));
    let h = bruts.length;
    const mel = function (v) { h = Math.imul(h ^ Math.round(Number(v) * 10 || 0), 16777619); };
    bruts.forEach(function (x) {
      const o = x.o, t = String(o.type);
      for (let i = 0; i < t.length; i++) mel(t.charCodeAt(i));
      o.points.forEach(function (p) { mel(p.x); mel(p.y); });
      if (x.genre === "zones") mel(_hautZone(o));
    });
    const cle = sc + "|" + h, garde = _objets.get(n);
    if (garde && garde.cle === cle) return garde.l;
    const LC = window.LegendCustomization, l = [];
    bruts.forEach(function (x) {
      const o = x.o, zone = x.genre === "zones", ligne = !zone && window.isStructurePolylineType(o.type), pts = o.points.map(function (p) { return [Number(p.x), Number(p.y)]; });
      const anneaux = ligne ? _epaissir(pts, (LIGNE_M[o.type] || FRONT_M) / 2 * sc) : pts.length > 2 ? [pts] : [];
      if (!anneaux.length || pts.some(function (p) { return !Number.isFinite(p[0] + p[1]); })) return;
      l.push({ genre: x.genre, type: o.type, anneaux: anneaux, bas: 0, haut: zone ? _hautZone(o) : 1, dessus: zone ? 0.04 : 0.08,
        couleur: (zone && (o.fillColor || o.color)) || window.ktaSwatchColor(x.genre, o.type) || "#888888", nom: (LC && LC.getLabel(x.genre, o.type)) || String(o.type) });
    });
    _objets.set(n, { cle: cle, l: l });
    return l;
  }
  const _pourCoupe = {
    get map() { return _map; },
    get bande() { return _bande; },
    get ecran() { return document.body; },
    versGps: _versGps,
    versCarte: _versCarte,
    res: function () { return _res; },
    garde: function () { return _garde; },
    attente: function () { return !!_attente; },
    progression: function () { return F.attenteRecherche(_attente.faites); },
    erreur: function () { return _erreur; },
    coches: function () { return _coches; },
    surPoints: function () { _redessiner(); _majCredit(); },
    remesurer: _mesurer,
    refaire: _majBande,
    replie: function () { return _replie; },
    zone: function () { return _zone(); },
    chercher: function () { _lancer(); },
    envoi: function () { return _t("coupeterrain.envoiPlan", { brgm: S.DOMAINES.brgm }); },
    fiche: function (o) { F.ouvrirFiche(_vue, o); },
    surAltitude: _vue.surAltitude,
    plan: {
      sols: _solsDesNiveaux,
      multi: _multi,
      // Même modèle, même tableau rendu : l'appelant y reconnaît un réseau inchangé.
      pieces: function (n) {
        const m = window.KtaGalerie ? window.KtaGalerie.modele(_multi() ? n : null) : null;
        if (m && !_pieces.has(m)) _pieces.set(m, m.pieces.map(function (p) { return p.pts; }));
        return m ? _pieces.get(m) : null;
      },
      objets: _objetsDe,
      // Galeries hors des salles à piliers, comme le mode Mixte de la vue 3D → { pieces, dedans(x, y) }.
      tubes: function (n) {
        const m = window.KtaGalerie.modele(_multi() ? n : null, true);
        if (!_pieces.has(m)) _pieces.set(m, m.pieces.map(function (p) { return p.pts; }));
        return { pieces: _pieces.get(m), dedans: m.dedans };
      },
      gps: function (x, y) { return _versGps({ lat: _hauteur() - y, lng: x }); },
      px: function (ll) { return { x: ll.lng, y: _hauteur() - ll.lat }; },
      point: function () {
        const p = window.getPlanPointSol();
        return p ? L.latLng(window.convertCoord(p.fx * Number(window.APP_CONFIG.imageWidth), p.fy * _hauteur())) : null;
      },
      definirPoint: function (ll) {
        window.setPlanPointSol(null, _fraction(ll));
      }
    }
  };
  function _fraction(ll) { return { fx: ll.lng / Number(window.APP_CONFIG.imageWidth), fy: 1 - ll.lat / _hauteur() }; }
  // Ce que le calage de la profondeur sur un forage (sousSolCalage.js) lit du plan.
  const _pourCalage = {
    plan: {
      multi: _multi,
      table: _tableSaisie,
      niveaux: function () {
        if (!_multi()) return [0];
        return (window.APP_CONFIG.availableLevels || []).concat(Object.keys(_tableSaisie()).map(Number)).filter(function (n, i, x) { return Number.isInteger(n) && x.indexOf(n) === i; });
      },
      pieces: _pourCoupe.plan.pieces,
      echelle: function () { return Number(window.APP_CONFIG.scale); },
      px: function (o) { return _pourCoupe.plan.px(_versCarte(o)); },
      fraction: function (o) { return _fraction(_versCarte(o)); }
    },
    fermerFiche: function () { if (_map) _map.closePopup(); },
    // Le plan a pu être quitté ou l'outil fermé pendant que la fenêtre était ouverte.
    revenir: function (o) { if (_map && _transfo) F.ouvrirFiche(_vue, o); },
    change: function () { K.profondeursChangees(); }
  };

  // ── Marqueurs ──────────
  function _pane(map) {
    let p = map.getPane(PANE);
    if (p) return;
    // ⚠️ dans le pane de rotation s'il existe déjà ; sinon dans le map-pane, que mapBearing déplacera dans le sien
    const rot = map._ktaRotatePane && map._ktaRotatePane.parentNode ? map._ktaRotatePane : undefined;
    p = map.createPane(PANE, rot);
    p.style.zIndex = "590";
  }
  function _placer() {
    const l = _res && _transfo && _map ? _limites() : null;
    _surPlan = l ? _res.objets.filter(function (o) { return l.contains(_versCarte(o)); }) : [];
  }
  function _toucher(g) {
    if (g.objets.length === 1) { if (!K.prendre(g.objets[0])) F.ouvrirFiche(_vue, g.objets[0]); return; }
    const z = _map.getZoom(), max = _map.getMaxZoom();
    const b = L.latLngBounds(g.objets.map(_versCarte));
    // Encore groupés au zoom le plus fort : la liste, sinon le zoom qui les sépare.
    if (z >= max || _map.project(b.getSouthWest(), max).distanceTo(_map.project(b.getNorthEast(), max)) < 12) { F.ouvrirListe(_vue, g); return; }
    const zoom = Math.min(max, Math.max(z + 1, _map.getBoundsZoom(b, false, L.point(60, 60))));
    if (K.ouverte()) K.centrer(b.getCenter(), zoom); else _map.setView(b.getCenter(), zoom);
  }
  let _dansVue = null;
  function _dessiner() {
    if (!_map || !_couche) return;
    const z = _map.getZoom(), neuf = !_groupes || _groupes.zoom !== z;
    if (neuf) {
      _groupes = { zoom: z, liste: K.grouper(_surPlan, _coches, function (o) { return _map.project(_versCarte(o), z); },
        z >= _map.getMaxZoom() ? 12 : RAYON_GROUPE) };
    }
    // Zone gardée : un cercle, pas l'écran. La vue tourne sans moveend (plan orienté) : ses coins restent dedans.
    const c = _map.project(_map.getCenter(), z), t = _map.getSize(), r = Math.hypot(t.x, t.y) * 0.65;
    _dansVue = function (g) { return Math.hypot(g.px - c.x, g.py - c.y) <= r; };
    _poseur.maj(_groupes.liste, neuf);
  }
  function _redessiner() { _groupes = null; _dessiner(); }

  // Toucher le sol du plan : coordonnées, altitude à la demande. Muet si un outil est armé, si le toucher a ouvert la
  // fiche d'un objet du plan ou s'il vient d'en fermer une.
  // 🩸 Plan orienté : le glissé n'est pas celui de Leaflet (mapBearing.js), le navigateur l'achève par un clic.
  let _appui = null;
  function _surAppui(e) { _appui = e.originalEvent; }
  function _surClic(e) {
    if (!_map || _attente || K.actif() || Date.now() - _popupFermee < 80) return;
    const o = e.originalEvent, a = _appui;
    _appui = null;
    if (a && o && Math.hypot(o.clientX - a.clientX, o.clientY - a.clientY) > 6) return;
    if (window._modeClicCarteActif && window._modeClicCarteActif()) return;
    const cible = e.originalEvent && e.originalEvent.target;
    if (cible && cible.closest && cible.closest(".leaflet-marker-icon, .leaflet-popup, .leaflet-control")) return;
    const map = _map, ll = e.latlng;
    setTimeout(function () {
      if (_map !== map || (map._popup && map.hasLayer(map._popup))) return;
      const g = _versGps(ll);
      const p = F.popup(_vue, g, '<div class="kta-popup-point"><b>' + esc(_t("soussol.sol.titre")) + '</b><div class="kta-popup-desc">' +
        esc(window.formatGpsCoords(Number(g.lat.toFixed(5)), Number(g.lon.toFixed(5)))) + '</div><div class="kta-popup-actions">' +
        F.boutonAltitude(_vue) + "</div></div>", false);
      F.brancherAltitude(_vue, p, g.lat, g.lon);
    }, 0);
  }
  function _surPopupFermee() { _popupFermee = Date.now(); }

  // ── Résumé et liste ──────────
  // 🔒 Les distances partent du centre du plan : à l'écran seulement, jamais dans un fichier (`secteur`).
  function _ctx() {
    return { res: _res, garde: _garde, objets: _surPlan, secteur: _res.objets, coches: _coches, centre: _versGps(_image().getCenter()),
      distances: _t("soussol.res.depuisPlan"), etatDe: _compter, montrer: _montrer, cocher: _cocher, noteFichier: _t("soussol.fichier.plan") };
  }
  function _montrer(o) {
    if (!_map) return;
    const entier = _map.getBoundsZoom(_image());      // deux crans plus près que le plan entier
    _map.setView(_versCarte(o), Math.min(_map.getMaxZoom(), Math.max(_map.getZoom(), entier + 2)), { animate: false });
    F.ouvrirFiche(_vue, o);
  }
  function _cocher(c) {
    _coches[c] = !_coches[c];
    if (!_bande) return;
    const p = _bande.querySelector('.kta-soussol-puce[data-c="' + c + '"]'), r = _bande.querySelector(".kta-soussol-resume");
    if (p) p.setAttribute("aria-pressed", String(_coches[c]));
    if (r) r.outerHTML = R.resumeHtml(_ctx());
    if (K.actif()) _majBande();
    _redessiner();
  }

  // ── Bande ──────────
  function _reussie() { return !_attente && !_erreur && F.reussie(_res); }
  function _compter(id) {
    if (_attente) return _attente.faites[id] ? { n: _attente.faites[id].n, erreur: _attente.faites[id].erreur } : null;
    const e = _res && _res.couches[id];
    return e ? { n: _surPlan.filter(function (o) { return o.c === id; }).length, tronque: e.tronque, erreur: e.erreur } : null;
  }
  function _messages() {
    const l = [];
    const dire = function (txt, classe) { l.push(F.ligneMessage(txt, classe)); };
    if (_attente) return F.attenteRecherche(_attente.faites);
    if (_erreur) dire(F.texteErreur(_erreur));
    if (!_res) {
      const r = S.raison();
      if (r && r !== _erreur) dire(F.texteErreur(r));
      if (r === "horsligne") dire(_t("soussol.plan.horsLigne"), "kta-tx-muted");
      else if (!r) {
        const e = _zone().emprise;
        dire(_t("soussol.plan.invite", {
          largeur: window.formatDistance(S.distanceM({ lat: e.sud, lon: e.ouest }, { lat: e.sud, lon: e.est }), 1),
          hauteur: window.formatDistance(S.distanceM({ lat: e.sud, lon: e.ouest }, { lat: e.nord, lon: e.ouest }), 1),
          brgm: S.DOMAINES.brgm, ign: S.DOMAINES.ign
        }), "kta-tx-muted");
      }
      return l.join("");
    }
    if (!S.autorise()) dire(F.texteErreur("coupe"), "kta-tx-muted");
    const pannes = F.pannes(_res), muettes = F.cavitesMuettes(_res), autres = _res.objets.length - _surPlan.length;
    pannes.forEach(function (txt) { dire(txt); });
    S.COUCHES.forEach(function (c) {
      if (_res.couches[c.id] && _res.couches[c.id].tronque) dire(_t("soussol.plan.tronque", { couche: _t("soussol.couche." + c.id) }));
    });
    if (muettes) dire(muettes);
    if (!_surPlan.length && !pannes.length) dire(_t("soussol.plan.vide"), "kta-tx-muted");
    if (autres > 0) dire(_t("soussol.plan.autres", { n: _nb(autres) }), "kta-tx-muted");
    return l.join("");
  }
  function _majBande() {
    if (!_bande) return;
    _bande.classList.toggle("kta-soussol-repliee", _replie && !K.ouverte());
    if (K.actif()) { K.remplir(_bande); return; }
    const reussie = _reussie(), coupe = !S.autorise();
    _bande.innerHTML =
      '<div class="kta-soussol-tete"><span class="kta-soussol-titre">' + _ico("m-sous-sol") + " <span>" +
        esc(_t("soussol.nom") + (_reussie() ? " · " + _t("soussol.plan.compte", { n: _nb(_surPlan.length) }) : "")) + "</span></span>" +
        (_res && !_attente ? F.bouton("chercher", "refresh-cw", "soussol.btn.rejouer") : "") +
        (_res || _attente ? F.bouton("garder", _garde ? "circle-check" : "save", _garde ? "soussol.btn.gardee" : "soussol.btn.garder", !reussie || !!_garde) : "") +
        F.boutonReplier(_replie) +
        '<button type="button" class="kta-panneau-close" data-g="fermer" aria-label="' + esc(_t("soussol.btn.fermer")) + '">✕</button></div>' +
      (_res || _attente ? '<div class="kta-soussol-puces">' + F.puces(_coches, _compter) + "</div>" : "") +
      (reussie ? R.resumeHtml(_ctx()) : "") +
      '<div class="kta-soussol-messages" role="status">' + _messages() + "</div>" +
      (_res || _attente ? "" : coupe
        ? '<button type="button" class="kta-btn kta-btn-primary kta-btn-small" data-g="rallumer">' + esc(_t("soussol.btn.rallumer")) + "</button>"
        : '<button type="button" class="kta-btn kta-btn-primary kta-btn-small" data-g="chercher">' + _ico("search") + " " + esc(_t("soussol.plan.chercher")) + "</button>") +
      (reussie || _attente ? "" : K.bouton()) +
      F.ligneAvertissement(reussie ? _res : null, !!_garde, reussie && !_surPlan.length);
  }
  function _surBande(e) {
    const p = e.target.closest(".kta-soussol-puce");
    if (p) {
      _cocher(p.getAttribute("data-c"));
      return;
    }
    const g = e.target.closest("[data-g]"), quoi = g && g.getAttribute("data-g");
    if (quoi === "chercher") _lancer();
    else if (quoi === "garder") _garder();
    else if (quoi === "replier") { _replie = !_replie; _majBande(); }
    else if (quoi === "fermer") fermer();
    else if (quoi === "avert") F.ouvrirAvertissement(_res, !!_garde, [_t("soussol.plan.surface"), _t("soussol.plan.calage")]);
    else if (quoi === "rallumer") S.definirAutorise(true);   // la bande redit ce qui part, « Chercher » l'envoie
    else if (quoi === "coupe") K.demarrer(_pourCoupe);
    else if (_res) R.geste(quoi, _ctx());
  }
  // Crédit dans le contrôle d'attribution de la carte du plan, à côté de celui du fond (fondsCarte.js > montrerCredits).
  function _majCredit() {
    const C = window.KtaFondsCarte, texte = _map && (_reussie() || K.recu()) ? F.creditHtml(_ignCite) : null;
    if (_credit && (_credit.map !== _map || _credit.texte !== texte)) {
      if (_credit.map.attributionControl) _credit.map.attributionControl.removeAttribution(_credit.texte);
      C.montrerCredits(_credit.map, false, "sous-sol");
      _credit = null;
    }
    if (!texte || _credit) return;
    const ctrl = C.montrerCredits(_map, true, "sous-sol");
    if (!ctrl) return;
    ctrl.addAttribution(texte);
    _credit = { map: _map, texte: texte };
    _mesurer();
  }
  function _toutRedire() { _placer(); _majBande(); _redessiner(); _majCredit(); }

  // ── Recherche ──────────
  async function _lancer() {
    if (!_map || _attente) return;
    _map.closePopup();
    // Rien ne peut partir : ce qui est à l'écran reste, la raison se dit à part.
    const bloque = S.raison();
    if (bloque && _res) { F.toast(F.texteErreur(bloque), "warn"); return; }
    const tour = ++_tour, avant = { res: _res, garde: _garde };
    _attente = { faites: {} };
    _erreur = null; _res = null; _garde = null;
    _toutRedire();
    try {
      const r = await S.chercher(_zone(), { surCouche: function (id, etat) {
        if (tour === _tour && _attente) { _attente.faites[id] = etat; _majBande(); }
      } });
      if (tour !== _tour) return;
      _res = r;
      // Nouvelle demande sans aucune réponse : les points d'avant valent mieux qu'un plan vide.
      if (avant.res && !F.reussie(r)) {
        F.toast(F.pannes(r)[0] || F.texteErreur("reseau"), "warn");
        _res = avant.res; _garde = avant.garde;
      }
    } catch (x) {
      if (tour !== _tour) return;
      _erreur = x.code === "annule" ? (S.raison() || "annule") : (x.code || "reseau");
      if (!x.code) console.warn("[SousSolPlan] recherche :", x);
    }
    _attente = null;
    _toutRedire();
  }
  function _garder() {
    const r = _res;
    if (!r) return;
    S.zones.garder(r).then(function (g) {
      if (_res === r) { _garde = g.id; _majBande(); }
      F.toast(_t("soussol.garde.ok", { poids: F.poids(g.octets) }), "success");
    }, function (x) { F.toast(F.texteErreur(x.code || "stockage"), "error"); });
  }
  // Zone gardée la plus récente qui couvre toute l'image du plan : relue sans rien demander au réseau.
  async function _relireGardee() {
    const tour = ++_tour;
    let r = null;
    try { r = await S.zones.couvrant(_boite(_image())); } catch (x) { console.warn("[SousSolPlan] zones gardées :", x.message); }
    if (!r || tour !== _tour || !_map || _res || _attente) return;
    _res = r; _garde = r.id; _erreur = null;
    _toutRedire();
  }

  // ── Ouvrir, fermer ──────────
  function _oublier() {
    if (_attente) S.annuler();
    _tour++;
    _res = _garde = _attente = _erreur = _planId = _transfo = null;
    _surPlan = [];
    _ignCite = false;
  }
  function _urgence() {
    if (!window.ItiSurvol) return false;
    const roads = typeof window.getRoads === "function" ? window.getRoads() || [] : [];
    return !!window.ItiSurvol.urgenceEnCours(roads.find(function (r) { return r && r.type === "itinerary" && !r._preview; }) || null);
  }
  // Bandeau d'un geste en cours (choisir un point, recaler, supprimer…) : il flotte au même endroit que la bande.
  function _autreBandeau() {
    return Array.from(document.querySelectorAll(".kta-iti-floater, .kta-supp-trace-floater, .kta-recal-barre, .kta-racc-bandeau:not(.kta-iti-alt-haut), .kta-ajuster-bandeau"))
      .some(function (e) { return e.getClientRects().length > 0; });
  }
  function _veiller() {
    if (_map && (_map !== window.map || _urgence() || _autreBandeau())) fermer();
    _suivreBande();
  }
  function _surMouvement() { _suivreBande(); _dessiner(); }
  // Hauteurs de la bande et du crédit (nulle quand il est caché). Le crédit change de hauteur avec ses textes (fond allumé
  // ou éteint) et son contrôle peut naître après la bande : observé dès qu'il existe.
  function _mesurer() {
    if (!_bande) return;
    const c = _map.attributionControl ? _map.attributionControl.getContainer() : null, st = document.documentElement.style;
    if (_obs && c && c !== _creditVu) { _creditVu = c; _obs.observe(c); }
    st.setProperty(VAR_CREDIT, (c ? c.getBoundingClientRect().height : 0) + "px");
    // À côté de la carte, elle ne prend rien au bas : la boussole et la barre d'outils y restent.
    st.setProperty(VAR_HAUTEUR, (_cache().droite ? 0 : Math.ceil(_bande.getBoundingClientRect().height)) + "px");
    _suivreBande();
  }
  function ouvrir() {
    if (_map) return true;
    if (!S.enService()) return false;
    if (S.raison() === "incognito") { F.toast(F.texteErreur("incognito"), "warn"); return false; }
    if (_urgence()) { F.toast(_t("soussol.plan.urgence"), "warn"); return false; }
    const id = window._currentLoadedPlanId || null, t = _lireCalage();
    if (_planId !== id) _oublier();
    if (!t) { F.toast(_t("soussol.plan.sansCalage"), "warn"); return false; }
    F.desarmerAutres(window.map);
    if (_autreBandeau()) { F.toast(_t("soussol.plan.autreOutil"), "warn"); return false; }
    _transfo = t;
    _planId = id;
    _map = window.map;
    _pane(_map);
    _couche = L.layerGroup().addTo(_map);
    _groupes = null;
    _poseur = F.poseur(_vue, _couche, function (g) { return _dansVue(g); }, _toucher, PANE);
    _map.on("zoomend", _abaisser);          // avant moveend, où Leaflet ramène la vue dans les limites
    _map.on("moveend", _surMouvement);      // suit aussi tout zoom : dessiner à zoomend le ferait deux fois
    _map.on("mousedown", _surAppui);
    _map.on("click", _surClic);
    _map.on("popupclose", _surPopupFermee);
    _bande = document.createElement("section");
    _bande.id = "kta-soussol-plan";
    _bande.className = "kta-soussol-bande kta-soussol-bande-plan";
    _bande.setAttribute("aria-label", _t("soussol.nom"));
    _bande.addEventListener("click", _surBande);
    document.body.appendChild(_bande);
    document.body.classList.add("kta-soussol-ouvert");
    if (typeof ResizeObserver === "function") { _obs = new ResizeObserver(_mesurer); _obs.observe(_bande); }
    _veille = setInterval(_veiller, VEILLE_MS);
    _toutRedire();
    _mesurer();
    if (!_res) _relireGardee();
    console.log("[SousSolPlan] outil ouvert");
    return true;
  }
  // Les résultats restent en mémoire jusqu'au changement de plan : rouvrir ne redemande rien.
  function fermer() {
    if (!_map) return;
    if (_attente) { S.annuler(); _tour++; _attente = null; }
    K.arreter();
    P.fermer();
    R.fermer();
    const map = _map;
    map.off("zoomend", _abaisser);
    map.off("moveend", _surMouvement);
    _rendreLimites(map);
    map.off("mousedown", _surAppui);
    map.off("click", _surClic);
    map.off("popupclose", _surPopupFermee);
    _poseur.vider();
    if (map === window.map) { map.closePopup(); map.removeLayer(_couche); }
    clearInterval(_veille);
    if (_obs) _obs.disconnect();
    _bande.remove();
    document.body.classList.remove("kta-soussol-ouvert");
    [VAR_HAUTEUR, VAR_CREDIT].forEach(function (v) { document.documentElement.style.removeProperty(v); });
    _map = _couche = _bande = _obs = _veille = _groupes = _poseur = _creditVu = null;
    _majCredit();
  }
  function basculer() { if (_map) fermer(); else ouvrir(); }

  window.addEventListener("mktm:plan-ferme", function () { fermer(); _oublier(); S.oublierCouches(); });
  window.addEventListener("kta:modeDevChange", function () { if (!S.enService()) fermer(); });
  window.addEventListener("kta:sousSolOptInChange", function (e) {
    if (_erreur === "coupe" && e.detail.autorise) _erreur = null;
    if (_map && !_attente) _majBande();
  });
  ["online", "offline"].forEach(function (n) {
    window.addEventListener(n, function () { if (_map && !_attente) { if (_erreur === "horsligne") _erreur = null; _majBande(); } });
  });
  // Calage modifié : points reposés d'après le nouveau ; résultats oubliés s'ils ne couvrent plus le plan.
  window.addEventListener("kta:georefChange", function (e) {
    const id = e && e.detail && e.detail.planId;
    if (!_planId || (id && id !== (window._currentLoadedPlanId || "default"))) return;
    if (!_map) { _oublier(); return; }
    _transfo = _lireCalage();
    if (!_transfo) { fermer(); _oublier(); return; }
    P.fermer();
    _map.closePopup();
    if (_attente) { S.annuler(); _tour++; _attente = null; }
    if (_res && !S.couvre(_res.zone, _boite(_image()))) { _res = null; _garde = null; }
    K.calageChange();
    _toutRedire();
    if (!_res) _relireGardee();
  });

  window.KtaSousSolPlan = {
    basculer: basculer,
    ouvrir: ouvrir,
    fermer: fermer,
    ouvert: function () { return !!_map; },
    calageAbsent: calageAbsent,
    // Lecture pour le harnais : jamais une voie d'écriture.
    etat: function () {
      return { res: _res, garde: _garde, attente: !!_attente, erreur: _erreur, surPlan: _surPlan.length, marqueurs: _poseur ? _poseur.n() : 0,
        zone: _map ? _zone() : null, boite: _map ? _boite(_image()) : null };
    }
  };
})();
