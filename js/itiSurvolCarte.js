/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// =========================
// SURVOL DE L'ITINÉRAIRE SUR LA CARTE — un marqueur parcourt le trajet, la carte le suit
// =========================
// Le pendant 2D du survol de la vue 3D, lancé depuis la fenêtre Tracker (js/interface.js). La règle (trajet
// préparé, vitesses, ralenti aux étapes, niveau à l'abscisse, état d'urgence) est celle d'itiSurvol.js, la consigne
// celle du guidage (ItiGuidage.survol : le bandeau 2D parle pour le survol et porte ses commandes).
// ⚠️ contrat (décision produit) : le marqueur est FICTIF — le tracker n'est jamais déplacé, rien n'est publié à
//   l'équipe, aucun recalcul d'itinéraire. Toucher ou déplacer la carte met en PAUSE (« Reprendre » recentre et
//   repart) ; pincer ou la molette changent le zoom sans rien arrêter. La carte ne tourne que si le mode « plan
//   orienté » est choisi (MapBearing.survol). Le niveau actif suit le marqueur et reste celui de l'arrivée.
// 🩸 `window.map` est remplacée à chaque plan : les écouteurs sont posés sur la carte du survol et retirés à son
//   arrêt, jamais derrière un drapeau global.
// Expose window.ItiSurvolCarte : proposee() · raison() · disponible() · lancer() · pause([oui]) · vitesse(n) ·
//   arreter() · etat()
// Garde-fou : scripts/smoke/checkup-survol-2d.js · Doc : docs/architecture/tracking.md § Survol de l'itinéraire
// =========================

(function () {
  "use strict";

  // `largeurM` : au départ, le petit côté de la carte montre cette distance (zoom rapproché, borné par le plan) ;
  // `capM` : le cap se lit sur le trajet à cette distance devant le marqueur ; `suivrePx` : la carte se recentre dès
  // que le marqueur s'écarte du centre de plus que cela ; `tapePx` : au-delà, un doigt posé déplace la carte (en
  // deçà, c'est un toucher) ; `veilleMs` : cadence de la veille (urgence, fenêtre par-dessus) et du bandeau.
  const CARTE = { largeurM: 40, capM: 3, suivrePx: 2, tapePx: 8, veilleMs: 250 };

  // Flèche dorée de la mini-carte de la vue 3D (vue3dOutils.js > _peindreMiniCarte), même tracé : le marqueur dit le sens
  // de la marche. 🩸 La rotation se pose sur le <svg> ENFANT, jamais sur l'icône que Leaflet place en `transform`.
  const FLECHE = '<svg class="kta-survol-fleche" viewBox="-12 -12 24 24" aria-hidden="true">' +
    '<path d="M0 -10 L7 7.5 L0 3.5 L-7 7.5 Z"/></svg>';

  let _sv = null;        // survol en cours
  let _fois = 1;         // vitesse gardée d'un survol à l'autre
  let _fin = null;       // dernier arrêt : { raison, sM, totalM, ms, etapes }
  let _lances = 0;
  let _urgence = null;   // dernier état d'urgence qui a coupé un survol

  function _t(k, p) {
    return (window.I18n && typeof window.I18n.t === "function") ? window.I18n.t(k, p) : k;
  }

  function _toast(msg, type) {
    if (window.OOMGuard && typeof window.OOMGuard.showToast === "function") window.OOMGuard.showToast(msg, type);
  }

  function _echelle() {
    const s = window.APP_CONFIG && Number(window.APP_CONFIG.scale);
    return s > 0 ? s : 0;
  }

  function _multi() { return !!(window.APP_CONFIG && window.APP_CONFIG.multiLevel === true); }

  function _itineraire() {
    const roads = (typeof window.getRoads === "function") ? (window.getRoads() || []) : [];
    return roads.find(function (r) { return r && r.type === "itinerary" && !r._preview; }) || null;
  }

  function _outilArme() {
    try { return !!(window._modeClicCarteActif && window._modeClicCarteActif()); } catch (e) { return false; }
  }

  // ⚠️ contrat (décision produit) : la tuile est toujours montrée sur un plan, sauf pour un guidage d'urgence ou
  // pendant un état d'urgence ou le Secours. Sans itinéraire calculé, ou sur un plan sans échelle (les vitesses sont
  // en mètres), elle est grisée et dit pourquoi : raison() → clé i18n du motif, null si rien n'empêche.
  function proposee() {
    const S = window.ItiSurvol, road = _itineraire();
    return !!S && !!window.map && typeof window.convertCoord === "function" && !(road && road.urgence) &&
      !S.urgenceEnCours(road);
  }
  function raison() {
    if (!window.ItiSurvol.disponible(_itineraire())) return "survol2d.sansItineraire";
    return _echelle() > 0 ? null : "survol2d.sansEchelle";
  }
  function disponible() { return proposee() && raison() === null; }

  // Place du tracker si elle veut dire quelque chose (suivi en cours ou position confirmée ; sinon elle vaut le
  // départ du plan) → { pos, niveau }, ou null.
  function _placeTracker() {
    try {
      const e = typeof window.getTrackingPositionEtat === "function" ? window.getTrackingPositionEtat() : null;
      if (!e || (!e.suiviActif && !e.confirmee) || typeof window.getTrackingPosition !== "function") return null;
      const p = window.getTrackingPosition();
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
      const n = _multi() && typeof window.getTrackerLevel === "function" ? window.getTrackerLevel() : null;
      return { pos: p, niveau: Number.isInteger(n) ? n : null };
    } catch (err) { return null; }
  }

  // POI danger que la carte montre : type coché dans ≡ Filtres et calque affiché. Le niveau n'est pas filtré : il
  // suit le marqueur, un danger d'un niveau encore masqué sera à l'écran quand le marqueur y arrivera.
  function _dangers() {
    const D = window.KtaPoiDanger, f = window._ktaRuntimeFilters || {}, g = window.dataLayerGroups || {};
    const map = window.map, out = [];
    const danger = function (p) {
      return D && typeof D.estDanger === "function" ? D.estDanger(p)
        : ((Array.isArray(p.tags) && p.tags[0]) || "default") === "danger";
    };
    const lire = function (fn, session) {
      let liste = [];
      try { liste = (typeof fn === "function" ? fn() : []) || []; } catch (e) { liste = []; }
      liste.forEach(function (p) {
        if (!p || !danger(p)) return;
        const tag = (Array.isArray(p.tags) && p.tags[0]) || "default";
        if (f.tags instanceof Set && !f.tags.has(tag)) return;
        const calque = session ? "editor" : p.layerId;
        if (calque && g[calque] && map && !map.hasLayer(g[calque])) return;
        out.push(p);
      });
    };
    lire(window.getEditorPoints, true);
    lire(window.getAllEmbeddedPoints, false);
    return out;
  }

  // Une fenêtre de l'app couvre la carte (au centre, un élément qui n'est pas de la carte) ? Les toasts ne comptent
  // pas (pointer-events: none).
  function _recouverte(carte) {
    const r = carte.getContainer().getBoundingClientRect();
    const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!el && !carte.getContainer().contains(el);
  }

  function _latlng(p) { return window.convertCoord(p.x, p.y); }

  // Écart (px d'écran) entre le marqueur et le centre de la carte ; invariant sous la rotation du plan orienté.
  function _ecartCentre(sv) {
    try {
      const c = sv.carte.latLngToContainerPoint(sv.marqueur.getLatLng()), t = sv.carte.getSize();
      return Math.hypot(c.x - t.x / 2, c.y - t.y / 2);
    } catch (e) { return 0; }
  }

  function _recentrer(sv) {
    try { sv.carte.setView(sv.marqueur.getLatLng(), sv.carte.getZoom(), { animate: false }); }
    catch (e) { /* carte retirée avec son plan */ }
  }

  // Marqueur posé à l'abscisse, niveau actif mis à celui du trajet, cap donné au plan orienté, carte recentrée.
  // `net` : recentrage même pendant un zoom (départ, reprise).
  function _poser(sv, net) {
    const S = window.ItiSurvol, p = window.ItiGuidage.pointA(sv.guide, sv.s);
    sv.pos = p;
    sv.marqueur.setLatLng(_latlng(p));
    const n = S.niveauAffiche(sv, sv.s);
    if (sv.multi && Number.isInteger(n) && n !== window.APP_CONFIG.activeLevel &&
        typeof window.ktaSetActiveLevel === "function") {
      window.ktaSetActiveLevel(n, { source: "survol" });
      sv.niveaux.push(n);
    }
    const d = S.devant(sv, sv.sc, CARTE.capM);
    if (d) sv.cap = d.cap;
    const svg = sv.marqueur.getElement() && sv.marqueur.getElement().querySelector(".kta-survol-fleche");
    // Cap du plan (0 = haut) : la carte est dessinée plan en haut ; en plan orienté, le pane la tourne avec elle.
    if (svg && sv.cap !== null) svg.style.transform = "rotate(" + sv.cap.toFixed(1) + "deg)";
    // Cap inconnu (trajet plus court que le regard) : NaN tient la vue sans la tourner ; null y mettrait fin.
    sv.tourne = !!(window.MapBearing && typeof window.MapBearing.survol === "function" &&
      window.MapBearing.survol(sv.cap === null ? Number.NaN : sv.cap));
    // 🩸 Pendant un pincement ou l'animation d'un zoom, Leaflet tient le centre : un recentrage par image casserait
    // le geste. La carte rattrape le marqueur dès qu'il est fini.
    if (!net && (sv.doigts.size >= 2 || sv.carte._animatingZoom)) return;
    if (net || _ecartCentre(sv) > CARTE.suivrePx) _recentrer(sv);
  }

  function _commandes(sv) {
    const S = window.ItiSurvol;
    const c = [{ id: "pause", ico: sv.pause ? "play" : "pause",
      titre: _t(sv.pause ? "survol2d.reprendre" : "survol2d.pause") }];
    S.REGLES.fois.forEach(function (n) {
      c.push({ id: "x" + n, label: _t("vue3d.survol.fois", { n: n }), titre: _t("survol2d.vitesse", { n: n }),
        presse: sv.fois === n });
    });
    c.push({ id: "arret", ico: "square", titre: _t("survol2d.arreter") });
    return c;
  }

  // État lu par le bandeau du guidage (ItiGuidage.survol) ; `agir` rappelé au clic d'une commande.
  function _pourBandeau() {
    const sv = _sv;
    if (!sv) return null;
    return { pos: sv.pos, s: sv.s, niveau: sv.multi ? window.ItiSurvol.niveauAffiche(sv, sv.s) : null,
      danger: sv.danger ? window.ItiSurvol.texteDanger(sv.danger) : "", commandes: _commandes(sv) };
  }
  _pourBandeau.agir = function (id) {
    if (id === "pause") pause();
    else if (id === "arret") arreter("bouton");
    else if (/^x\d+$/.test(id)) vitesse(Number(id.slice(1)));
  };

  function _bandeau() {
    if (window.ItiGuidage && typeof window.ItiGuidage.rafraichir === "function") window.ItiGuidage.rafraichir();
  }

  // ── Toucher la carte : pause ; deux doigts (pincer) : zoom, le survol continue ──
  function _horsCarte(ev) {
    return !!(ev.target && ev.target.closest && ev.target.closest(".leaflet-control"));
  }
  function _doigtPose(ev) {
    const sv = _sv;
    if (!sv || _horsCarte(ev)) return;
    sv.doigts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (sv.doigts.size >= 2) sv.pince = true;
  }
  function _doigtBouge(ev) {
    const sv = _sv, d = sv && sv.doigts.get(ev.pointerId);
    if (!d || sv.pince || sv.pause) return;
    if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > CARTE.tapePx) pause(true, "toucher");
  }
  function _doigtLeve(ev) {
    const sv = _sv;
    if (!sv || !sv.doigts.delete(ev.pointerId)) return;
    const pince = sv.pince;
    if (sv.doigts.size === 0) sv.pince = false;
    if (!pince && !sv.pause && ev.type === "pointerup") pause(true, "toucher");
  }

  function _ecouter(sv, oui) {
    const c = sv.carte.getContainer(), f = oui ? "addEventListener" : "removeEventListener";
    c[f]("pointerdown", _doigtPose, true);
    window[f]("pointermove", _doigtBouge, true);
    window[f]("pointerup", _doigtLeve, true);
    window[f]("pointercancel", _doigtLeve, true);
  }

  // ── Boucle ──
  function _veiller(sv, ts) {
    if (ts - sv.veilleT < CARTE.veilleMs) return true;
    sv.veilleT = ts;
    const u = window.ItiSurvol.urgenceEnCours(_itineraire());
    if (u) { _urgence = u; arreter("urgence"); return false; }
    if (_outilArme()) { arreter("outil"); return false; }
    if (!sv.pause && _recouverte(sv.carte)) pause(true, "fenetre");
    _bandeau();
    return true;
  }

  function _image(ts) {
    const sv = _sv;
    if (!sv) return;
    sv.raf = requestAnimationFrame(_image);
    const dt = sv.t ? Math.min((ts - sv.t) / 1000, 0.1) : 0;
    sv.t = ts;
    if (window.map !== sv.carte) { arreter("plan"); return; }
    const road = _itineraire();
    if (road !== sv.road || !road || road.points !== sv.pts) {
      if (road && road.urgence) _urgence = "itineraire";
      arreter(road && road.urgence ? "urgence" : "itineraire");
      return;
    }
    if (!_veiller(sv, ts)) return;
    if (sv.pause) { sv.v = 0; return; }
    const S = window.ItiSurvol, etape = sv.etape, danger = sv.danger;
    sv.v = S.vitesse(sv, sv.sc);
    const saut = S.avancer(sv, dt, sv.sc);
    // Passage par un POI jonction : le marqueur reprend au premier point du niveau d'arrivée (le puits ne se
    // parcourt pas sur un plan), le niveau suit dans _poser.
    if (saut) sv.s = saut.s1;
    _poser(sv, !!saut);
    if (saut || etape !== sv.etape || danger !== sv.danger) _bandeau();
    if (sv.s >= sv.total) arreter("fin");
  }

  // → true si le survol est lancé.
  function lancer() {
    if (_sv || !proposee()) return false;
    if (raison()) { _toast(_t(raison()), "warn"); return false; }
    if (_outilArme()) { _toast(_t("survol2d.outil"), "warn"); return false; }
    const S = window.ItiSurvol, road = _itineraire(), sc = _echelle(), carte = window.map;
    const plan = S.preparer(road, { sc: sc, niveaux: _multi(), dangers: _dangers() });
    if (!plan) return false;
    // Départ comme en vue 3D (décision produit) : de la place du tracker si elle est sur le trajet à son niveau,
    // hors des bouts ; sinon du début. Le tracker est lu, jamais déplacé.
    const tr = _placeTracker(), G = window.ItiGuidage;
    const ap = tr && typeof G.apercu === "function"
      ? G.apercu(tr.pos, { niveau: tr.niveau === null ? undefined : tr.niveau }) : null;
    const s0 = S.depart(plan, ap, tr ? tr.niveau : null, sc);
    const sv = _sv = Object.assign(plan, { road: road, pts: road.points, carte: carte, sc: sc, multi: _multi(),
      s: s0, depart: s0, fois: _fois, pause: false, raisonPause: null, v: 0, etape: null, danger: null, cap: null, tourne: false,
      doigts: new Map(), pince: false, niveaux: [], t: 0, veilleT: 0, t0: performance.now(), pos: null });
    sv.marqueur = window.L.marker(_latlng(window.ItiGuidage.pointA(sv.guide, s0)), {
      icon: window.L.divIcon({ className: "kta-survol-marqueur", html: FLECHE, iconSize: [30, 30],
        iconAnchor: [15, 15] }),
      interactive: false, keyboard: false, zIndexOffset: 10000
    }).addTo(carte);
    // Zoom rapproché, une fois : ensuite il appartient à l'utilisateur.
    const t = carte.getSize();
    let zoom = Math.log2(Math.min(t.x, t.y) / (CARTE.largeurM * sc));
    zoom = Math.max(carte.getMinZoom(), Math.min(carte.getMaxZoom(), zoom));
    try { carte.setView(sv.marqueur.getLatLng(), zoom, { animate: false }); } catch (e) { /* zoom gardé */ }
    _ecouter(sv, true);
    _lances++;
    _poser(sv, true);
    window.ItiGuidage.survol(_pourBandeau);
    console.log("[ItiSurvolCarte] survol de l'itinéraire lancé" + (s0 > 0 ? " depuis le tracker" : " depuis le départ"));
    sv.raf = requestAnimationFrame(_image);
    return true;
  }

  // Survol arrêté : le marqueur est retiré, la carte et le niveau restent où ils sont. `raison` : "fin" (arrivée
  // atteinte), "bouton", "api", "urgence", "itineraire", "plan", "outil". → true s'il tournait.
  function arreter(raison) {
    const sv = _sv;
    if (!sv) return false;
    _sv = null;
    _fois = sv.fois;
    cancelAnimationFrame(sv.raf);
    _ecouter(sv, false);
    try { sv.carte.removeLayer(sv.marqueur); } catch (e) { /* carte retirée avec son plan */ }
    if (window.MapBearing && typeof window.MapBearing.survol === "function") window.MapBearing.survol(null);
    _fin = { raison: raison || "api", sM: +(sv.s / sv.sc).toFixed(2), totalM: +(sv.total / sv.sc).toFixed(2),
      ms: Math.round(performance.now() - sv.t0), etapes: window.ItiSurvol.etapes(sv, sv.sc),
      niveaux: sv.niveaux.slice() };
    if (window.ItiGuidage && typeof window.ItiGuidage.survol === "function") window.ItiGuidage.survol(null);
    if (raison === "fin") _toast(_t("survol2d.fin"), "success");
    console.log("[ItiSurvolCarte] survol arrêté (" + _fin.raison + ")");
    return true;
  }

  // `oui` absent : bascule. Reprise : la carte revient sur le marqueur, au zoom courant.
  function pause(oui, raison) {
    const sv = _sv;
    if (!sv) return false;
    const p = oui === undefined ? !sv.pause : !!oui;
    if (p === sv.pause) return true;
    sv.pause = p;
    sv.raisonPause = p ? (raison || "bouton") : null;
    if (!p) { sv.t = 0; _poser(sv, true); }
    _bandeau();
    return true;
  }

  function vitesse(fois) {
    const sv = _sv, n = Number(fois);
    if (!sv || window.ItiSurvol.REGLES.fois.indexOf(n) < 0) return false;
    sv.fois = n;
    _bandeau();
    return true;
  }

  function etat() {
    const sv = _sv;
    return { dispo: disponible(), proposee: proposee(), raison: raison(),
      departM: sv ? +(sv.depart / sv.sc).toFixed(2) : null, actif: !!sv, lances: _lances, fin: _fin, urgence: _urgence,
      pause: !!sv && sv.pause, raisonPause: sv ? sv.raisonPause : null, fois: sv ? sv.fois : _fois,
      sM: sv ? +(sv.s / sv.sc).toFixed(2) : null, totalM: sv ? +(sv.total / sv.sc).toFixed(2) : null,
      vitesse: sv ? +sv.v.toFixed(2) : 0, etape: sv && sv.etape ? sv.etape.type : null,
      danger: sv && sv.danger ? sv.danger.nom : null, sauts: sv ? sv.sauts.length : 0,
      etapes: sv ? window.ItiSurvol.etapes(sv, sv.sc) : [], pos: sv && sv.pos ? { x: sv.pos.x, y: sv.pos.y } : null,
      cap: sv ? sv.cap : null, tourne: !!sv && sv.tourne, ecartCentrePx: sv ? +_ecartCentre(sv).toFixed(1) : null,
      zoom: sv ? sv.carte.getZoom() : null };
  }

  window.ItiSurvolCarte = { proposee: proposee, raison: raison, disponible: disponible, lancer: lancer, pause: function (oui) { return pause(oui); },
    vitesse: vitesse, arreter: function () { return arreter("api"); }, etat: etat,
    actif: function () { return !!_sv; } };
  console.log("[ItiSurvolCarte] Module chargé");
})();
