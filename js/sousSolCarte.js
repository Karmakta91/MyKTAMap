/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolCarte.js — interface de l'outil « Sous-sol » sur la carte de l'accueil en plein écran.
// Bande sous la carte, prête dès l'ouverture : « Chercher ici » envoie la zone du cercle pointillé (centre de la carte,
//   rayon choisi), puis calques à cocher, états, avertissement. Fenêtre (loupe) : ville, point GPS, zones gardées.
//   Fiches, repères et textes communs avec la carte du plan : sousSolFiches.js ; résumé, liste, fichiers :
//   sousSolResultats.js ; ligne A-B et profil du terrain : sousSolCoupe.js.
// Expose window.KtaSousSolCarte : monter(map, hote), demonter(map), ouvrirRecherche, creditHtml, majVisibilite,
//   arreterCoupe, texteErreur, etat. `hote` = { bande, zoneVue(pad), fermer(), surCredit() } (osmHomePreview.js).
// Aucune requête ici : tout passe par window.KtaSousSol (sousSolDonnees.js), sa porte. ⚠️ Ouvrir
//   la bande, bouger la carte ou changer le rayon n'envoie rien ; ce qui part et à qui est écrit avant (bande, fenêtre).
// ⚠️ Consultation seule : rien n'est écrit dans un plan ni une session.
// 🔒 Tout texte venu du réseau passe par ktaEsc avant d'entrer dans le HTML.
// Doc : docs/architecture/vue-osm.md (Outil Sous-sol).

(function () {
  "use strict";

  const S = window.KtaSousSol, F = window.KtaSousSolFiches, R = window.KtaSousSolResultats, K = window.KtaSousSolCoupe;
  if (!S || !F || !R || !K) { console.warn("[SousSol] module de l'outil absent : outil indisponible"); return; }

  const RAYON_GROUPE = 44;      // px : deux points plus proches se regroupent
  const ZOOM_DETAIL = 18;       // à partir d'ici, seuls les points superposés restent groupés
  const ZOOM_MIN = 9;           // en dessous, le centre de la carte ne désigne plus un endroit
  const ZOOM_MONTRER = 16;      // point choisi dans la liste : sa rue, avec ses voisins
  const DEPLACE = 0.1;          // part du rayon : en dessous, la carte montre encore la zone déjà affichée

  let _map = null, _hote = null, _couche = null, _cercle = null;
  let _vise = null, _svg = null; // cercle de la zone qui sera demandée ; rendu SVG commun aux deux cercles
  let _res = null;              // dernier résultat : gardé quand l'outil se ferme, jamais redemandé au réseau
  let _garde = null;            // id de la zone gardée hors ligne que montre _res, ou null
  let _attente = null;          // { zone, faites: { id: etat } } pendant une recherche
  let _erreur = null;           // code d'erreur de la recherche entière
  let _dernierRayon = 1;
  let _ignCite = false;         // une donnée de l'IGN (ville, altitude) est affichée : son crédit aussi
  const _coches = { forages: true, carrieres: true, mouvements: true, cavites: true };
  let _groupes = null;          // { zoom, liste } : regroupement calculé une fois par zoom et jeu de calques
  let _poseur = null;           // sousSolFiches.js > poseur
  let _fen = null;
  let _replie = false;          // bande réduite à son titre : la carte prend la place
  let _reviser = false;         // résultats affichés, et une autre zone se vise

  const esc = function (s) { return window.ktaEsc(s); };
  const _t = F.t, _ico = F.ico, _nb = F.nb, _poids = F.poids, _jour = F.jour, _toast = F.toast, _texteErreur = F.texteErreur;
  const _vue = {
    get map() { return _map; },
    get res() { return _res || K.recu(); },
    prendre: K.prendre,
    versCarte: function (o) { return [o.lat, o.lon]; },
    surAltitude: function () { _ignCite = true; _majCredit(); },
    get noteAltitude() { return _t("soussol.alti.note", { ign: S.DOMAINES.ign }); }
  };
  // Carte servie à la coupe du terrain (sousSolCoupe.js).
  const _pourCoupe = {
    get map() { return _map; },
    get bande() { return _hote.bande; },
    get ecran() { return _hote.bande.parentNode; },
    versGps: function (ll) { return { lat: ll.lat, lon: ll.lng }; },
    versCarte: _vue.versCarte,
    res: function () { return _res; },
    garde: function () { return _garde; },
    attente: function () { return !!_attente; },
    progression: function () { return F.attenteRecherche(_attente.faites); },
    erreur: function () { return _erreur; },
    coches: function () { return _coches; },
    surPoints: function () { _redessiner(); _majCredit(); },
    remesurer: function () { _map.invalidateSize({ pan: false }); },
    replie: function () { return _replie; },
    refaire: _majBande,
    zone: function (centre, m) {
      return { lat: centre.lat, lon: centre.lon, nom: "", rayonKm: S.RAYONS.find(function (r) { return r * 1000 >= m; }) || S.RAYONS[S.RAYONS.length - 1] };
    },
    chercher: function (zone) { _lancer(zone); },
    envoi: function (zone) {
      return { court: _t("coupeterrain.envoiZoneCourt", { km: zone.rayonKm }), entier: [_t("coupeterrain.envoiZone", { km: zone.rayonKm, brgm: S.DOMAINES.brgm }), _t("soussol.viser.envoiDetail")] };
    },
    fiche: function (o) { F.ouvrirFiche(_vue, o); },
    surAltitude: _vue.surAltitude
  };

  // Toucher le sol : coordonnées, altitude à la demande, recherche autour. Muet si Mesurer ou Coordonnées est armé.
  function _surClic(e) {
    if (!_map || _attente || K.actif()) return;
    const arme = function (m) { return !!(window[m] && window[m].estActif && window[m].estActif()); };
    if (arme("OsmMesure") || arme("OsmCoords")) return;
    const cible = e.originalEvent && e.originalEvent.target;
    if (cible && cible.closest && cible.closest(".leaflet-interactive, .leaflet-popup, .leaflet-control")) return;
    const lat = e.latlng.lat, lon = e.latlng.lng;
    const p = F.popup(_vue, { lat: lat, lon: lon }, '<div class="kta-popup-point"><b>' + esc(_t("soussol.sol.titre")) + '</b><div class="kta-popup-desc">' +
      esc(window.formatGpsCoords(Number(lat.toFixed(5)), Number(lon.toFixed(5)))) + '</div><div class="kta-popup-actions">' + F.boutonAltitude(_vue) +
      '<button class="kta-popup-btn" type="button" data-soussol-ici="1">' + _ico("search") + " " +
      esc(_t("soussol.sol.chercher", { km: _dernierRayon })) + "</button></div></div>", false);
    F.brancherAltitude(_vue, p, lat, lon);
    const b = p.getElement() && p.getElement().querySelector("[data-soussol-ici]");
    if (b) b.addEventListener("click", function (ev) { ev.stopPropagation(); _lancer({ lat: lat, lon: lon, rayonKm: _dernierRayon, nom: "" }); });
  }

  // ── Marqueurs ──────────
  // Regroupement sur TOUS les objets cochés et non sur la vue : déplacer la carte ne rebat pas les groupes. Recalculé au
  // changement de zoom ou de calques.
  function _toucher(g) {
    if (g.objets.length === 1) { if (!K.prendre(g.objets[0])) F.ouvrirFiche(_vue, g.objets[0]); return; }
    const z = _map.getZoom(), max = Math.min(19, _map.getMaxZoom());
    const b = L.latLngBounds(g.objets.map(function (o) { return [o.lat, o.lon]; }));
    if (z >= max || b.getSouthWest().distanceTo(b.getNorthEast()) < 4) { F.ouvrirListe(_vue, g); return; }
    const zoom = Math.max(z + 1, Math.min(max, _map.getBoundsZoom(b, false, L.point(40, 40))));
    if (K.ouverte()) K.centrer(b.getCenter(), zoom); else _map.setView(b.getCenter(), zoom);
  }
  let _boite = null;            // vue élargie de la dernière passe
  function _dansVue(g) { return _boite.contains([g.lat, g.lon]); }
  function _dessiner() {
    if (!_map || !_couche) return;
    const z = _map.getZoom(), neuf = !_groupes || _groupes.zoom !== z;
    if (neuf) {
      _groupes = { zoom: z, liste: K.grouper(_res ? _res.objets : [], _coches,
        function (o) { return _map.project([o.lat, o.lon], z); }, z >= ZOOM_DETAIL ? 12 : RAYON_GROUPE) };
    }
    _boite = _hote.zoneVue(0.15);
    _poseur.maj(_groupes.liste, neuf);
  }
  function _redessiner() { _groupes = null; _dessiner(); }
  function _poserCercle(zone, cadrer, sansAnimation) {
    if (!_map) return;
    if (_cercle) _map.removeLayer(_cercle);
    const trait = { renderer: _svg, interactive: false, fill: false, weight: 2, className: "kta-soussol-cercle" };
    const e = zone.emprise;     // zone gardée depuis un plan : un rectangle, sans rayon
    _cercle = (e ? L.rectangle([[e.sud, e.ouest], [e.nord, e.est]], trait)
      : L.circle([zone.lat, zone.lon], Object.assign({ radius: zone.rayonKm * 1000 }, trait))).addTo(_map);
    if (cadrer) _cadrerZone(sansAnimation);
  }
  let _aCadrer = false;         // zone cherchée, pas encore recadrée après sa bande de résultats
  function _surGlisser() { _aCadrer = false; }
  function _cadrerZone(sansAnimation) {
    _map.invalidateSize(false);
    _map.fitBounds(_cercle.getBounds(), Object.assign({ padding: [12, 12], maxZoom: 17 }, sansAnimation ? { animate: false } : {}));
  }

  // ── Résumé et liste ──────────
  function _ctx() {
    return { res: _res, garde: _garde, objets: _res.objets, coches: _coches, centre: _res.zone, distances: _t("soussol.res.depuisZone"),
      etatDe: function (id) { return _res.couches[id]; }, montrer: _montrer, cocher: _cocher, noteFichier: _t("soussol.fichier.secteur") };
  }
  function _montrer(o) {
    if (!_map) return;
    _map.setView([o.lat, o.lon], Math.max(_map.getZoom(), ZOOM_MONTRER), { animate: false });
    F.ouvrirFiche(_vue, o);
  }
  function _cocher(c) {
    _coches[c] = !_coches[c];
    if (!_hote) return;
    const p = _hote.bande.querySelector('.kta-soussol-puce[data-c="' + c + '"]'), r = _hote.bande.querySelector(".kta-soussol-resume");
    if (p) p.setAttribute("aria-pressed", String(_coches[c]));
    if (r) r.outerHTML = R.resumeHtml(_ctx());
    if (K.actif()) _majBande();
    _redessiner();
  }

  // ── Viser : la zone du centre de la carte ──────────
  // Le cercle pointillé suit la carte tant qu'aucune zone n'est affichée ; ensuite, seulement à la demande (« Nouvelle
  // recherche ») : la carte se déplace sans qu'une autre recherche ait l'air de se préparer.
  function _onVise() { return !_attente && (!_res || _reviser); }
  function _zoneVisee() { const c = _map.getCenter().wrap(); return { lat: c.lat, lon: c.lng, rayonKm: _dernierRayon, nom: "" }; }
  // La carte montre-t-elle encore la zone déjà affichée ?
  function _dejaLa() {
    const z = _res && _res.zone;
    return !!z && !z.emprise && z.rayonKm === _dernierRayon && S.distanceM(z, _zoneVisee()) < z.rayonKm * 1000 * DEPLACE;
  }
  function _majVise() {
    if (!_map) return;
    const z = _zoneVisee(), montrer = _onVise() && !K.actif() && !_dejaLa() && _map.getZoom() >= ZOOM_MIN;
    if (!montrer) { if (_vise) { _map.removeLayer(_vise); _vise = null; } }
    else if (_vise) {
      _vise.setLatLng([z.lat, z.lon]);
      if (_vise.getRadius() !== z.rayonKm * 1000) _vise.setRadius(z.rayonKm * 1000);   // chacun redessine le cercle
    }
    else _vise = L.circle([z.lat, z.lon], { renderer: _svg, interactive: false, fill: false, weight: 2, dashArray: "6 6",
      className: "kta-soussol-cercle kta-soussol-vise", radius: z.rayonKm * 1000 }).addTo(_map);
    const b = _hote.bande.querySelector("[data-g='ici']"), r = _hote.bande.querySelector(".kta-soussol-raison");
    if (!b) return;
    const bloque = S.raison(), loin = _map.getZoom() < ZOOM_MIN, deja = _dejaLa();
    b.disabled = !!bloque || loin || deja;
    const txt = bloque ? _texteErreur(bloque) : loin ? _t("soussol.rech.tropLoin") : deja ? _t("soussol.viser.deja") : "";
    r.className = "kta-soussol-raison " + (bloque || loin ? "kta-tx-warn" : "kta-tx-muted");
    if (r.textContent !== txt) r.textContent = txt;
    // Carte trop large (aucun plan calé : la France entière) : la ville ou le point devient le geste principal.
    b.hidden = loin && !bloque;
    _hote.bande.querySelector(".kta-soussol-loin").hidden = !loin || !!bloque;
  }
  // Cercle plus grand que l'écran : la carte recule, son centre ne bouge pas.
  function _cadrerVise() {
    if (!_vise || _map.getBounds().contains(_vise.getBounds())) return;
    _map.setView(_map.getCenter(), _map.getBoundsZoom(_vise.getBounds(), false, L.point(12, 12)), { animate: false });
  }
  function _htmlViser() {
    if (_zoneSeule()) return "";
    return '<div class="kta-soussol-viser"><span class="kta-soussol-rayons" role="radiogroup" aria-label="' + esc(_t("soussol.rech.rayon")) + '">' +
      _rayons("kta-soussol-rayon-ici") + '</span><span class="kta-coupe-actions"><button type="button" class="kta-btn kta-btn-primary kta-btn-small" data-g="ici">' + _ico("crosshair") + " " +
      esc(_t("soussol.viser.btn")) + '</button><button type="button" class="kta-btn kta-btn-primary kta-btn-small kta-soussol-loin" ' +
      'data-g="chercher" hidden>' + _ico("search") + " " + esc(_t("soussol.rech.lieu")) + "</button>" + (_reviser ? _btn("annulerVise", esc(_t("soussol.viser.annuler"))) : "") +
      (_reussie() ? "" : K.bouton()) + '</span></div><div class="kta-soussol-raison kta-tx-warn" role="status"></div>' +
      (_res ? "" : F.envoi(_t("soussol.viser.envoiCourt"), [_t("soussol.viser.envoi", S.DOMAINES), _t("soussol.viser.envoiDetail")]));
  }
  // Une zone est affichée : plus rien à viser avant « Nouvelle recherche ».
  function _zoneSeule() { return !_onVise() && !S.raison(); }
  function _btn(geste, html) { return '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-g="' + geste + '">' + html + "</button>"; }
  function _viser(oui) { _reviser = oui; _majBande(); if (oui) _cadrerVise(); }
  function _rayons(nom) {
    return S.RAYONS.map(function (r) {
      return '<label><input type="radio" name="' + nom + '" value="' + r + '"' + (r === _dernierRayon ? " checked" : "") + "><span>" + r + " km</span></label>";
    }).join("");
  }
  function _surRayon(e) {
    if (e.target.name !== "kta-soussol-rayon-ici") return;
    _dernierRayon = Number(e.target.value);
    _majVise();
    _cadrerVise();
  }

  // ── Bande ──────────
  function _titreZone(z) {
    const e = z.emprise;
    const taille = e ? window.formatDistance(S.distanceM({ lat: z.lat, lon: e.ouest }, { lat: z.lat, lon: e.est }), 1) + " × " +
      window.formatDistance(S.distanceM({ lat: e.sud, lon: z.lon }, { lat: e.nord, lon: z.lon }), 1) : z.rayonKm + " km";
    return (z.nom || window.formatGpsCoords(Number(z.lat.toFixed(4)), Number(z.lon.toFixed(4)))) + " · " + taille;
  }
  // Messages de la zone, du plus gênant au plus simple. → HTML de lignes déjà échappées.
  function _messages() {
    const l = [];
    const dire = function (txt, classe) { l.push(F.ligneMessage(txt, classe)); };
    if (_attente) return F.attenteRecherche(_attente.faites);
    // Ce qui bloque encore se lit sous « Chercher ici » (_majVise) : pas deux fois.
    if (_erreur) { if (_erreur !== S.raison()) dire(_texteErreur(_erreur)); return l.join(""); }
    if (!_res) return l.join("");
    const pannes = F.pannes(_res), muettes = F.cavitesMuettes(_res);
    pannes.forEach(function (txt) { dire(txt); });
    S.COUCHES.forEach(function (c) {
      const e = _res.couches[c.id];
      if (e && e.tronque) dire(_t("soussol.etat.tronque", { couche: _t("soussol.couche." + c.id), n: _nb(e.n) }));
    });
    if (muettes) dire(muettes);
    if (!_res.objets.length && !pannes.length) l.push(F.vide("soussol.etat.vide"));
    return l.join("");
  }
  function _reussie() { return !_attente && !_erreur && F.reussie(_res); }
  function _majBande() {
    const b = _hote && _hote.bande;
    if (!b) return;
    b.className = "kta-soussol-bande" + (_replie && !K.ouverte() ? " kta-soussol-repliee" : "");
    if (K.actif()) K.remplir(b); else b.innerHTML = _htmlBande();
    _majVise();
    // La bande prend sa hauteur à la carte ; centre gardé : « Chercher ici » le lit. Fin de recherche : la zone entière
    // est recadrée dans la carte restante, sauf si l'utilisateur l'a déplacée entre-temps. Coupe : rien ne bouge sous le
    // doigt, un bout de ligne qu'il vient de poser reste où il l'a mis.
    requestAnimationFrame(function () {
      if (!_map) return;
      if (!_attente && _aCadrer && _cercle) { _aCadrer = false; _cadrerZone(true); } else _map.invalidateSize(K.actif() ? { pan: false } : undefined);
    });
  }
  function _htmlBande() {
    const zone = _attente ? _attente.zone : _res && _res.zone;
    const reussie = _reussie(), bloque = S.raison();
    const rejouer = !_attente && !bloque && zone && (_erreur ? true : _res && S.COUCHES.some(function (c) { return _res.couches[c.id].erreur; }));
    return F.tete("m-sous-sol", zone ? _titreZone(zone) : _t("soussol.nom"), F.ligneAvertissement(reussie ? _res : null, !!_garde),
        F.bouton("chercher", "search", "soussol.btn.chercher") + F.boutonReplier(_replie) +
        '<button type="button" class="kta-panneau-close" data-g="fermer" aria-label="' + esc(_t("soussol.btn.fermer")) + '">✕</button>') +
      (zone ? '<div class="kta-soussol-puces">' + F.puces(_coches, function (id) {
        return _attente ? _attente.faites[id] : _res && _res.couches[id];
      }) + "</div>" : "") +
      (reussie ? R.resumeHtml(_ctx()) : "") +
      F.etatRecherche(reussie ? _res : null, !!_garde, _messages(), (!_attente && _zoneSeule() ? _btn("nouvelle", _ico("crosshair") + " " + esc(_t("soussol.viser.nouvelle"))) : "") + (!reussie ? ""
        : F.bouton("garder", _garde ? "circle-check" : "save", _garde ? "soussol.btn.gardee" : "soussol.btn.garder", !!_garde))) +
      (_attente ? "" : _htmlViser()) +
      (bloque === "coupe" ? '<button type="button" class="kta-btn kta-btn-primary kta-btn-small" data-g="rallumer">' + esc(_t("soussol.btn.rallumer")) + "</button>" : "") +
      (bloque && !_attente ? '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-g="chercher">' + _ico("save") + " " + esc(_t("soussol.garde.titre")) + "</button>" : "") +
      (rejouer ? '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-g="rejouer">' + _ico("refresh-cw") + " " + esc(_t("soussol.btn.rejouer")) + "</button>" : "");
  }
  function _surBande(e) {
    const p = e.target.closest(".kta-soussol-puce");
    if (p) {
      _cocher(p.getAttribute("data-c"));
      return;
    }
    const g = e.target.closest("[data-g]");
    if (!g) return;
    const quoi = g.getAttribute("data-g");
    if (quoi === "chercher") ouvrirRecherche();
    else if (quoi === "ici") _lancer(_zoneVisee());
    else if (quoi === "nouvelle" || quoi === "annulerVise") _viser(quoi === "nouvelle");
    else if (quoi === "replier") { _replie = !_replie; _majBande(); }
    else if (quoi === "fermer") _hote.fermer();
    else if (quoi === "avert") F.ouvrirAvertissement(_res, !!_garde);
    else if (quoi === "garder") _garder();
    else if (quoi === "rejouer") _lancer((_derniereZone || _res.zone));
    else if (quoi === "rallumer") S.definirAutorise(true);
    else if (quoi === "coupe") K.demarrer(_pourCoupe);
    else if (_res) R.geste(quoi, _ctx());
  }
  function _majCredit() { if (_hote && _hote.surCredit) _hote.surCredit(); }

  // ── Recherche ──────────
  let _derniereZone = null;
  let _tour = 0;
  async function _lancer(zone) {
    if (_fen && !_fen.closed) _fen.close();
    if (!_map) return;
    _map.closePopup();
    // Rien ne peut partir : ce qui est à l'écran reste, la raison se dit à part.
    const bloque = S.raison();
    if (bloque && _res) { _toast(_texteErreur(bloque), "warn"); return; }
    const tour = ++_tour;
    _derniereZone = zone;
    _dernierRayon = zone.rayonKm || _dernierRayon;
    _attente = { zone: zone, faites: {} };
    _erreur = null; _res = null; _garde = null;
    _reviser = false; _replie = false;   // l'attente, une panne ou un calque muet doivent se lire
    _redessiner();
    _majBande();
    const cadrer = !K.ouverte();       // coupe à l'écran : sa ligne reste où elle est
    _poserCercle(zone, cadrer);
    _aCadrer = cadrer;
    try {
      const r = await S.chercher(zone, { surCouche: function (id, etat) {
        if (tour === _tour && _attente) { _attente.faites[id] = etat; _majBande(); }
      } });
      if (tour !== _tour) return;
      _res = r;
    } catch (x) {
      if (tour !== _tour) return;       // remplacée par une autre recherche : c'est elle qui parle
      _erreur = x.code === "annule" ? (S.raison() || "annule") : (x.code || "reseau");
      if (!x.code) console.warn("[SousSol] recherche :", x);
    }
    _attente = null;
    _majBande();
    _redessiner();
    _majCredit();
  }
  function _garder() {
    if (!_res) return;
    const r = _res;
    S.zones.garder(r).then(function (g) {
      if (_res === r) { _garde = g.id; _majBande(); }
      _toast(_t("soussol.garde.ok", { poids: _poids(g.octets) }), "success");
    }, function (x) { _toast(_texteErreur(x.code || "stockage"), "error"); });
  }
  async function _ouvrirGardee(id) {
    const r = await S.zones.lire(id);
    if (!r || !_map) return;
    if (_fen && !_fen.closed) _fen.close();
    S.annuler();
    _tour++;
    _attente = null; _erreur = null; _reviser = false;
    _res = r; _garde = r.id; _derniereZone = r.zone; _dernierRayon = r.zone.rayonKm || _dernierRayon;
    _majBande();
    _poserCercle(r.zone, true);
    _redessiner();
    _majCredit();
  }

  function _htmlRecherche() {
    const bloque = S.raison();
    return (bloque ? '<div class="kta-soussol-note" id="kta-soussol-bloque"><span>' + esc(_texteErreur(bloque)) + " " + esc(_t("soussol.rech.seulesGardees")) + "</span>" +
        (bloque === "coupe" ? '<button type="button" class="kta-btn kta-btn-primary kta-btn-small" data-r="rallumer">' + esc(_t("soussol.btn.rallumer")) + "</button>" : "") + "</div>" : "") +
      '<fieldset class="kta-soussol-form"' + (bloque ? " disabled" : "") + ">" +
        '<label for="kta-soussol-lieu">' + esc(_t("soussol.rech.lieu")) + "</label>" +
        '<input type="text" id="kta-soussol-lieu" autocomplete="off" enterkeyhint="search" maxlength="120" placeholder="' + esc(_t("soussol.rech.exemple")) + '">' +
        '<div class="kta-soussol-rayons" role="radiogroup" aria-label="' + esc(_t("soussol.rech.rayon")) + '"><span>' + esc(_t("soussol.rech.rayon")) + "</span>" +
          _rayons("kta-soussol-rayon") + "</div>" +
        '<p class="kta-soussol-aide">' + esc(_t("soussol.rech.poids")) + "</p>" +
        F.envoi(_t("soussol.rech.envoiCourt"), [_t("soussol.rech.envoi", S.DOMAINES), _t("soussol.viser.envoiDetail")]) +
        '<div class="kta-soussol-actions"><button type="button" class="kta-btn kta-btn-primary" data-r="chercher">' + _ico("search") + " " + esc(_t("soussol.rech.chercher")) + "</button></div></fieldset>" +
      '<div id="kta-soussol-reponse" role="status"></div>' +
      '<div class="kta-soussol-section">' + _ico("save") + " " + esc(_t("soussol.garde.titre")) + "</div>" +
      '<div id="kta-soussol-gardees"></div>';
  }
  async function _rendreGardees(corps) {
    const cont = corps.querySelector("#kta-soussol-gardees");
    let l = [];
    try { l = await S.zones.lister(); } catch (x) { cont.textContent = _texteErreur(x.code || "stockage"); return; }
    if (!l.length) { cont.innerHTML = '<p class="kta-soussol-aide">' + esc(_t("soussol.garde.aucune")) + "</p>"; return; }
    const total = l.reduce(function (s, z) { return s + (z.octets || 0); }, 0);
    cont.innerHTML = l.map(function (z) {
      return '<div class="kta-soussol-gardee"><button type="button" class="kta-soussol-ligne" data-ouvrir="' + esc(z.id) + '"><span>' + esc(_titreZone(z.zone)) +
        '<small class="kta-tx-muted">' + esc(_t("soussol.garde.detail", { date: _jour(z.date, true), n: _nb(z.n), poids: _poids(z.octets) })) + "</small></span></button>" +
        '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-suppr="' + esc(z.id) + '" aria-label="' + esc(_t("soussol.garde.suppr")) + '" title="' +
        esc(_t("soussol.garde.suppr")) + '">' + _ico("trash-2") + "</button></div>";
    }).join("") + '<p class="kta-soussol-aide">' + esc(_t("soussol.garde.total", { poids: _poids(total) })) + "</p>";
  }
  function ouvrirRecherche() {
    if (!_map) return;
    _fen = window.ktaFenetre({ id: "kta-sous-sol-recherche", titre: _t("soussol.nom"), icone: "m-sous-sol", largeur: 460, zIndex: "sous-modale", corps: _htmlRecherche() });
    const f = _fen, corps = f.corps;
    const rep = function (html) { corps.querySelector("#kta-soussol-reponse").innerHTML = html; };
    const note = function (txt) { rep('<p class="kta-soussol-note">' + esc(txt) + "</p>"); };
    const rayon = function () { const r = corps.querySelector("[name='kta-soussol-rayon']:checked"); return r ? Number(r.value) : _dernierRayon; };
    let villes = [], enCours = null;
    f.onClose(function () { if (enCours) enCours.abort(); });
    // Ville choisie : sa mairie d'abord (une requête de plus), puis la recherche.
    const viser = async function (v) {
      if (enCours) enCours.abort();
      const c = enCours = new AbortController();
      note(_t("soussol.rech.attenteVille"));
      try {
        const p = await S.centreVille(v, c.signal);
        if (!c.signal.aborted && f.alive) _lancer({ lat: p.lat, lon: p.lon, rayonKm: rayon(), nom: v.nom });
      } catch (x) {
        if (x.code === "annule" || !f.alive) return;
        corps.innerHTML = _htmlRecherche();
        _rendreGardees(corps);
      }
    };
    const chercher = async function () {
      const texte = corps.querySelector("#kta-soussol-lieu").value.trim();
      if (!texte) { note(_t("soussol.rech.videSaisie")); return; }
      if (S.ressembleAUnPoint(texte)) {
        const p = S.lirePoint(texte);
        if (p) _lancer({ lat: p.lat, lon: p.lon, rayonKm: rayon(), nom: "" }); else note(_t("soussol.rech.pointIllisible"));
        return;
      }
      if (enCours) enCours.abort();
      const c = enCours = new AbortController();
      note(_t("soussol.rech.attenteVille"));
      try {
        const l = await S.chercherVille(texte, c.signal);
        if (c.signal.aborted || !f.alive) return;
        villes = l;
        _ignCite = _ignCite || l.length > 0;
        if (!l.length) note(_t("soussol.rech.villeInconnue"));
        else if (l.length === 1) viser(l[0]);
        else rep('<p class="kta-soussol-aide">' + esc(_t("soussol.rech.choisir")) + "</p>" + l.map(function (v, i) {
          return '<button type="button" class="kta-soussol-ligne" data-ville="' + i + '"><span>' + esc(v.nom) + '<small class="kta-tx-muted">' + esc(v.detail) + "</small></span></button>";
        }).join(""));
      } catch (x) {
        if (x.code === "annule" || !f.alive) return;
        if (x.code === "coupe") { corps.innerHTML = _htmlRecherche(); _rendreGardees(corps); } else note(_texteErreur(x.code || "reseau"));
      }
    };
    f.on(corps, "click", function (e) {
      const cible = e.target.closest("[data-r],[data-ville],[data-ouvrir],[data-suppr]");
      if (!cible || cible.disabled) return;
      const geste = cible.getAttribute("data-r");
      if (geste === "chercher") chercher();
      else if (geste === "rallumer") {
        S.definirAutorise(true);
        corps.innerHTML = _htmlRecherche();
        _rendreGardees(corps);
      } else if (cible.hasAttribute("data-ville")) {
        const v = villes[Number(cible.getAttribute("data-ville"))];
        if (v) viser(v);
      } else if (cible.hasAttribute("data-ouvrir")) {
        _ouvrirGardee(cible.getAttribute("data-ouvrir"));
      } else if (cible.hasAttribute("data-suppr")) {
        const id = cible.getAttribute("data-suppr");
        window.ktaConfirm(_t("soussol.garde.supprConfirm"), { icone: "trash-2", okLabel: _t("soussol.garde.suppr") }).then(async function (oui) {
          if (!oui) return;
          await S.zones.supprimer(id);
          if (_garde === id) { _garde = null; _majBande(); }
          if (f.alive) _rendreGardees(corps);
        });
      }
    });
    f.on(corps, "keydown", function (e) {
      if (e.key === "Enter" && e.target.id === "kta-soussol-lieu") { e.preventDefault(); chercher(); }
    });
    _rendreGardees(corps);
    // Au doigt, le focus ouvrirait le clavier par-dessus les zones gardées.
    if (!S.raison() && !window.matchMedia("(pointer: coarse)").matches) corps.querySelector("#kta-soussol-lieu").focus();
  }

  // ── Montage sur une carte ──────────
  function monter(map, hote) {
    if (_map === map && _hote && _hote.bande === hote.bande) return;
    if (_map) demonter(_map);
    F.desarmerAutres(map);
    _map = map; _hote = hote;
    _couche = L.layerGroup().addTo(map);
    _groupes = null;
    _poseur = F.poseur(_vue, _couche, _dansVue, _toucher);
    // SVG imposé : la carte dessine sur canvas, qui ne lit pas la couleur du thème posée en CSS.
    _svg = L.svg();
    map.on("moveend", _dessiner);           // suit aussi tout zoom : zoomend en plus dessinerait deux fois
    map.on("move zoomend", _majVise);
    map.on("dragstart", _surGlisser);
    map.on("click", _surClic);
    hote.bande.addEventListener("click", _surBande);
    hote.bande.addEventListener("change", _surRayon);
    const zone = _attente ? _attente.zone : _res && _res.zone;
    // Sans animation : les points se posent selon la vue finale, pas celle d'avant.
    if (zone) { _poserCercle(zone, true, true); _dessiner(); }
    _majBande();
    // Carte agrandie et mesurée (openFullScreen) : le cercle visé doit y tenir.
    if (!zone) setTimeout(function () { if (_map === map) { _majVise(); _cadrerVise(); } }, 200);
    _majCredit();
  }
  function demonter(map) {
    if (!_map || (map && map !== _map)) return;
    if (_fen && !_fen.closed) _fen.close();
    K.arreter();
    R.fermer();
    if (_attente) { S.annuler(); _tour++; _attente = null; }
    _map.off("moveend", _dessiner);
    _map.off("move zoomend", _majVise);
    _map.off("dragstart", _surGlisser);
    _map.off("click", _surClic);
    _map.closePopup();
    _poseur.vider();
    _map.removeLayer(_couche);
    [_cercle, _vise, _svg].forEach(function (c) { if (c) c.remove(); });
    const h = _hote;
    h.bande.removeEventListener("click", _surBande);
    h.bande.removeEventListener("change", _surRayon);
    h.bande.className = "";
    h.bande.innerHTML = "";
    _map = _hote = _couche = _cercle = _vise = _svg = _groupes = _poseur = null;
    if (h.surCredit) h.surCredit();
  }

  // Crédit des données affichées, ajouté au pied de la carte (osmHomePreview.js > _majPied), "" outil fermé.
  // `ignDeja` : le fond affiché cite déjà l'IGN.
  function creditHtml(ignDeja) {
    if (!_map || (!_reussie() && !K.recu())) return "";
    return F.creditHtml(_ignCite && !ignDeja);
  }

  // Tuile « Outils », boutons de la carte, case de Configuration : marqués data-kta-sous-sol, montrés ensemble.
  function majVisibilite() {
    const oui = S.enService();
    document.querySelectorAll("[data-kta-sous-sol]").forEach(function (el) { el.hidden = !oui; });
    if (!oui && _hote) _hote.fermer();
  }
  function _boot() {
    majVisibilite();
    const tuile = document.getElementById("loaderSousSolBtn");
    if (tuile) tuile.addEventListener("click", function () {
      if (window.OsmHomePreview) window.OsmHomePreview.ouvrirSousSol();
    });
  }
  window.addEventListener("kta:modeDevChange", majVisibilite);
  // Coupé depuis Configuration pendant qu'un résultat est à l'écran : la bande dit pourquoi plus rien ne part.
  window.addEventListener("kta:sousSolOptInChange", function (e) {
    if (_erreur === "coupe" && e.detail.autorise) _erreur = null;
    if (_map && !_attente) _majBande();
  });
  ["online", "offline"].forEach(function (n) {
    window.addEventListener(n, function () { if (_map && !_attente) { if (_erreur === "horsligne") _erreur = null; _majBande(); } });
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", _boot); else _boot();

  // Mesurer ou Coordonnées s'arme sur la carte : la coupe, qui prend tous les touchers, lui laisse la place.
  function arreterCoupe() { if (_map && K.actif()) { K.arreter(); _majBande(); _redessiner(); _majCredit(); } }

  window.KtaSousSolCarte = {
    arreterCoupe: arreterCoupe,
    monter: monter,
    demonter: demonter,
    ouvrirRecherche: ouvrirRecherche,
    creditHtml: creditHtml,
    majVisibilite: majVisibilite,
    texteErreur: _texteErreur,
    // Lecture pour le harnais : jamais une voie d'écriture.
    etat: function () { return { res: _res, garde: _garde, attente: !!_attente, erreur: _erreur, marqueurs: _poseur ? _poseur.n() : 0,
      visee: _vise ? { lat: _vise.getLatLng().lat, lon: _vise.getLatLng().lng, rayonM: _vise.getRadius() } : null }; }
  };
})();
