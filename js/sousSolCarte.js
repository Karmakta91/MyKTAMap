/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolCarte.js — interface de l'outil « Sous-sol » sur la carte de l'accueil en plein écran.
// Fenêtre de recherche (ville, point GPS, endroit affiché, rayon, zones gardées), bande de résultats sous la carte
//   (calques à cocher, états, avertissement), marqueurs regroupés, fiche au toucher.
// Expose window.KtaSousSolCarte : monter(map, hote), demonter(map), ouvrirRecherche, aDesResultats, creditHtml,
//   majVisibilite, etat. `hote` = { bande, zoneVue(pad), fermer(), surCredit() } (osmHomePreview.js).
// Aucune requête ici : tout passe par window.KtaSousSol (sousSolDonnees.js), sa porte et sa question d'accord.
// ⚠️ Consultation seule : rien n'est écrit dans un plan ni une session.
// 🔒 Tout texte venu du réseau passe par ktaEsc avant d'entrer dans le HTML.
// 🩸 La fiche est une popup de la CARTE, pas du marqueur : l'autoPan déplace la vue, qui retire et repose les
//   marqueurs ; liée au marqueur, elle se fermerait en s'ouvrant.
// Doc : docs/architecture/vue-osm.md (Outil Sous-sol).

(function () {
  "use strict";

  const S = window.KtaSousSol;
  if (!S) { console.warn("[SousSol] sousSolDonnees.js absent : outil indisponible"); return; }

  const RAYON_GROUPE = 44;      // px : deux points plus proches se regroupent
  const ZOOM_DETAIL = 18;       // à partir d'ici, seuls les points superposés restent groupés
  const LISTE_MAX = 40;         // lignes de la fiche d'un groupe
  const ICONES = { forages: "circle-dot", carrieres: "pickaxe", mouvements: "triangle-alert", cavites: "m-sous-sol" };

  let _map = null, _hote = null, _couche = null, _cercle = null;
  let _res = null;              // dernier résultat : gardé quand l'outil se ferme, jamais redemandé au réseau
  let _garde = null;            // id de la zone gardée hors ligne que montre _res, ou null
  let _attente = null;          // { zone, faites: { id: etat } } pendant une recherche
  let _erreur = null;           // code d'erreur de la recherche entière
  let _dernierRayon = 1;
  let _ignCite = false;         // une donnée de l'IGN (ville, altitude) est affichée : son crédit aussi
  const _coches = { forages: true, carrieres: true, mouvements: true, cavites: true };
  let _groupes = null;          // { zoom, liste } : regroupement calculé une fois par zoom et jeu de calques
  let _poses = new Map();       // clé du groupe → marqueur posé
  let _fen = null;

  const esc = function (s) { return window.ktaEsc(s); };
  function _t(cle, p) { return window.I18n && window.I18n.t ? window.I18n.t(cle, p) : cle; }
  function _ico(n) { return window.ktaIcone(n); }
  function _locale() { return window.ktaLocale ? window.ktaLocale() : "fr-FR"; }
  function _nb(n) { return Number(n).toLocaleString(_locale()); }
  function _poids(o) {
    return o < 1048576 ? _t("soussol.poids.ko", { n: _nb(Math.max(1, Math.round(o / 1024))) })
      : _t("soussol.poids.mo", { n: _nb(Math.round(o / 104857.6) / 10) });
  }
  function _jour(iso, heure) {
    if (/^\d{4}$/.test(iso)) return iso;
    const d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleDateString(_locale()) + (heure ? " " + d.toLocaleTimeString(_locale(), { hour: "2-digit", minute: "2-digit" }) : "");
  }
  function _toast(msg, type) { if (window.OOMGuard && window.OOMGuard.showToast) window.OOMGuard.showToast(msg, type || "info"); }
  function _texteErreur(code) {
    return _t("soussol.err." + code, { brgm: S.DOMAINES.brgm, ign: S.DOMAINES.ign });
  }

  // ── Accord avant le premier envoi ──────────
  S.definirDemande(function () {
    return window.ktaConfirm(_t("soussol.accord.corps", { brgm: S.DOMAINES.brgm, ign: S.DOMAINES.ign }), {
      id: "kta-sous-sol-accord", titre: _t("soussol.accord.titre"), icone: "globe",
      okLabel: _t("soussol.accord.oui"), cancelLabel: _t("soussol.accord.non")
    });
  });

  // ── Avertissement ──────────
  function _ouvrirAvertissement() {
    const points = ["indicatif", "position", "absence", "decision", "acces", "doublon"].map(function (k) {
      return "<li>" + esc(_t("soussol.avert." + k)) + "</li>";
    }).join("");
    const garde = _garde && _res ? '<p class="kta-soussol-note">' + esc(_t("soussol.avert.garde", { date: _jour(_res.date, true) })) + "</p>" : "";
    // La licence demande de citer la source et la date des données : elle est ici aussi, pas seulement au pied de la carte.
    const source = '<p class="kta-soussol-source">' + esc(_t(_res ? "soussol.avert.sourceDate" : "soussol.avert.source",
      _res ? { date: _jour(_res.date, true) } : {})) + " (" + window.KtaFondsCarte.LIEN_LICENCE_OUVERTE + ")</p>";
    window.ktaFenetre({ id: "kta-sous-sol-avert", titre: _t("soussol.avert.titre"), icone: "triangle-alert", largeur: 460,
      zIndex: "sous-modale", fondFerme: true, corps: '<ul class="kta-soussol-avert-liste">' + points + "</ul>" + garde + source });
  }

  // ── Fiches ──────────
  function _ligne(cle, valeur) {
    return valeur ? '<div class="kta-popup-desc"><span class="kta-tx-muted">' + esc(_t("soussol.fiche." + cle)) + "</span> " +
      esc(valeur) + "</div>" : "";
  }
  function _metres(v) { return v === null || v === undefined ? "" : window.formatDistance(v, v % 1 ? 1 : 0); }
  // Altitude : jamais en kilomètres, donc pas formatDistance.
  function _alti(v) { return v === null || v === undefined ? "" : _nb(Math.round(v * 10) / 10) + " m"; }
  // Libellé d'un code du BRGM s'il est au dictionnaire, sinon le texte reçu (échappé par l'appelant).
  function _valeur(famille, v) {
    const cle = "soussol." + famille + "." + String(v).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]+/g, "-");
    return window.I18n && window.I18n.has && window.I18n.has(cle) ? _t(cle) : String(v);
  }
  function _nomDe(o) {
    return o.nom || (o.c === "mouvements" && o.type ? _t("soussol.mvt." + o.type) : "") || _t("soussol.sansNom");
  }
  function _corpsFiche(o) {
    let h = '<div class="kta-popup-desc kta-tx-muted">' + _ico(ICONES[o.c]) + " " + esc(_t("soussol.un." + o.c)) +
      (o.id ? " · " + esc(o.id) : "") + "</div>";
    if (o.c === "forages") {
      h += _ligne("nature", o.nature && _valeur("nature", o.nature)) + _ligne("profondeur", o.prof > 0 ? _metres(o.prof) : "") +
        _ligne("sol", _alti(o.sol)) +
        _ligne("eau", o.eau === null ? "" : _metres(o.eau) + (o.dateEau ? " (" + _jour(o.dateEau) + ")" : "")) +
        _ligne("date", o.date && _jour(o.date)) +
        _ligne("coupe", o.coupe ? _t("soussol.coupe." + o.coupe) : "") + _ligne("precision", o.precision);
    } else if (o.c === "carrieres") {
      h += o.doublon ? '<div class="kta-popup-desc">' + esc(_t("soussol.fiche.doublon", { ref: o.doublon })) + "</div>" : "";
    } else if (o.c === "mouvements") {
      h += _ligne("nature", o.type ? _t("soussol.mvt." + o.type) : "") + _ligne("date", o.date && _jour(o.date)) + _ligne("note", o.note);
    } else {
      h += _ligne("nature", o.type && _valeur("cavite", o.type)) + _ligne("reperage", o.reperage) + _ligne("dateFiche", o.date && _jour(o.date));
    }
    return h;
  }
  const OPTS_POPUP = { closeButton: true, autoClose: true, autoPan: true, minWidth: 200, maxWidth: 270, className: "kta-osm-popup" };
  function _popup(latlng, html, fiche) {
    // Fiche d'un objet : fenêtre au téléphone, comme celle d'un POI (fichePleinEcran.js). Le sol reste une bulle.
    const opts = Object.assign({ autoPanPaddingTopLeft: L.point(20, 60), autoPanPaddingBottomRight: L.point(20, 20) },
      OPTS_POPUP, fiche ? { ktaFiche: true, ktaBorneFenetre: true } : null);
    const p = L.popup(opts).setLatLng(latlng).setContent(html);
    p.openOn(_map);
    return p;
  }
  function _boutonAltitude() {
    return '<button class="kta-popup-btn" type="button" data-soussol-alti="1" title="' + esc(_t("soussol.alti.titre", { ign: S.DOMAINES.ign })) +
      '">' + _ico("m-sous-sol") + " " + esc(_t("soussol.alti.btn")) + "</button>";
  }
  // « à la demande » : l'altitude ne part au réseau que si on touche ce bouton.
  function _brancherAltitude(popup, lat, lon) {
    const el = popup.getElement && popup.getElement();
    const b = el && el.querySelector("[data-soussol-alti]");
    if (!b) return;
    b.addEventListener("click", function (e) {
      e.preventDefault(); e.stopPropagation();
      b.disabled = true;
      b.innerHTML = _ico("loader-circle") + " " + esc(_t("soussol.alti.attente"));
      S.altitude(lat, lon).then(function (z) {
        _ignCite = true;
        _majCredit();
        b.textContent = z === null ? _t("soussol.alti.aucune") : _t("soussol.alti.valeur", { z: _alti(z) });
      }, function (x) { b.disabled = false; b.textContent = _texteErreur(x.code || "reseau"); });
    });
  }
  function _ouvrirFiche(o) {
    const p = _popup([o.lat, o.lon], '<div class="kta-popup-point"><b>' + esc(_nomDe(o)) + '</b><div data-kta-fiche-corps="1">' +
      _corpsFiche(o) + '</div><div class="kta-popup-actions">' + _boutonAltitude() + "</div></div>", true);
    _brancherAltitude(p, o.lat, o.lon);
  }
  function _ouvrirListe(g) {
    const l = g.objets.slice(0, LISTE_MAX);
    const p = _popup([g.lat, g.lon], '<div class="kta-popup-point"><b>' + esc(_t("soussol.groupe.titre", { n: _nb(g.objets.length) })) +
      '</b><div data-kta-fiche-corps="1">' + l.map(function (o, i) {
        return '<button type="button" class="kta-soussol-ligne" data-i="' + i + '"><i class="kta-soussol-forme" data-c="' + o.c + '"></i><span>' +
          esc(_nomDe(o)) + '<small class="kta-tx-muted">' + esc(_t("soussol.un." + o.c)) + "</small></span></button>";
      }).join("") + (g.objets.length > LISTE_MAX ? '<div class="kta-popup-desc kta-tx-muted">' +
        esc(_t("soussol.groupe.reste", { n: _nb(g.objets.length - LISTE_MAX) })) + "</div>" : "") + "</div></div>", true);
    const el = p.getElement && p.getElement();
    if (el) el.querySelectorAll(".kta-soussol-ligne").forEach(function (b) {
      b.addEventListener("click", function (e) { e.stopPropagation(); _ouvrirFiche(l[Number(b.getAttribute("data-i"))]); });
    });
  }
  // Toucher le sol : coordonnées, altitude à la demande, « Chercher ici ». Muet si Mesurer ou Coordonnées est armé.
  function _surClic(e) {
    if (!_map || _attente) return;
    const arme = function (m) { return !!(window[m] && window[m].estActif && window[m].estActif()); };
    if (arme("OsmMesure") || arme("OsmCoords")) return;
    const cible = e.originalEvent && e.originalEvent.target;
    if (cible && cible.closest && cible.closest(".leaflet-interactive, .leaflet-popup, .leaflet-control")) return;
    const lat = e.latlng.lat, lon = e.latlng.lng;
    const p = _popup(e.latlng, '<div class="kta-popup-point"><b>' + esc(_t("soussol.sol.titre")) + '</b><div class="kta-popup-desc">' +
      esc(window.formatGpsCoords(Number(lat.toFixed(5)), Number(lon.toFixed(5)))) + '</div><div class="kta-popup-actions">' + _boutonAltitude() +
      '<button class="kta-popup-btn" type="button" data-soussol-ici="1">' + _ico("search") + " " +
      esc(_t("soussol.sol.chercher", { km: _dernierRayon })) + "</button></div></div>", false);
    _brancherAltitude(p, lat, lon);
    const b = p.getElement() && p.getElement().querySelector("[data-soussol-ici]");
    if (b) b.addEventListener("click", function (ev) { ev.stopPropagation(); _lancer({ lat: lat, lon: lon, rayonKm: _dernierRayon, nom: "" }); });
  }

  // ── Marqueurs ──────────
  // Regroupement glouton au pixel, sur TOUS les objets cochés et non sur la vue : déplacer la carte ne rebat pas les
  // groupes. Recalculé au changement de zoom ou de calques.
  function _grouper() {
    const z = _map.getZoom();
    if (_groupes && _groupes.zoom === z) return _groupes.liste;
    const r = z >= ZOOM_DETAIL ? 12 : RAYON_GROUPE, cases = new Map(), liste = [];
    (_res ? _res.objets : []).forEach(function (o) {
      if (!_coches[o.c]) return;
      const p = _map.project([o.lat, o.lon], z), cx = Math.floor(p.x / r), cy = Math.floor(p.y / r);
      let g = null;
      for (let i = -1; i <= 1 && !g; i++) for (let j = -1; j <= 1 && !g; j++) {
        const l = cases.get((cx + i) + ":" + (cy + j));
        if (l) g = l.find(function (x) { return Math.hypot(x.px - p.x, x.py - p.y) < r; }) || null;
      }
      if (g) { g.objets.push(o); return; }
      g = { cle: o.c + o.id + "@" + p.x.toFixed(1) + "," + p.y.toFixed(1), px: p.x, py: p.y, lat: o.lat, lon: o.lon, objets: [o] };
      liste.push(g);
      const k = cx + ":" + cy;
      if (cases.has(k)) cases.get(k).push(g); else cases.set(k, [g]);
    });
    _groupes = { zoom: z, liste: liste };
    return liste;
  }
  function _iconeGroupe(g) {
    if (g.objets.length === 1) {
      return L.divIcon({ className: "kta-soussol-pt", iconSize: [28, 28], html: '<i class="kta-soussol-forme" data-c="' + g.objets[0].c + '"></i>' });
    }
    // Anneau partagé selon les calques présents : la couleur ne porte pas seule l'information, la fiche liste les noms.
    const n = {};
    g.objets.forEach(function (o) { n[o.c] = (n[o.c] || 0) + 1; });
    let a = 0;
    const parts = S.COUCHES.filter(function (c) { return n[c.id]; }).map(function (c) {
      const d = a;
      a += n[c.id] / g.objets.length * 100;
      return "var(--kta-soussol-" + c.id + ") " + d.toFixed(1) + "% " + a.toFixed(1) + "%";
    });
    const t = g.objets.length < 10 ? 32 : g.objets.length < 100 ? 38 : 46;
    return L.divIcon({ className: "kta-soussol-pt", iconSize: [t, t],
      html: '<span class="kta-soussol-groupe" style="background:conic-gradient(' + parts.join(",") + ')"><b>' + _nb(g.objets.length) + "</b></span>" });
  }
  function _toucher(g) {
    if (g.objets.length === 1) { _ouvrirFiche(g.objets[0]); return; }
    const z = _map.getZoom(), max = Math.min(19, _map.getMaxZoom());
    const b = L.latLngBounds(g.objets.map(function (o) { return [o.lat, o.lon]; }));
    if (z >= max || b.getSouthWest().distanceTo(b.getNorthEast()) < 4) { _ouvrirListe(g); return; }
    _map.setView(b.getCenter(), Math.max(z + 1, Math.min(max, _map.getBoundsZoom(b, false, L.point(40, 40)))));
  }
  function _dessiner() {
    if (!_map || !_couche) return;
    if (!_groupes || _groupes.zoom !== _map.getZoom()) { _couche.clearLayers(); _poses = new Map(); }
    const vue = _hote.zoneVue(0.15), garder = new Set();
    _grouper().forEach(function (g) {
      if (!vue.contains([g.lat, g.lon])) return;
      garder.add(g.cle);
      if (_poses.has(g.cle)) return;
      const nom = g.objets.length === 1 ? _nomDe(g.objets[0]) : _t("soussol.groupe.titre", { n: _nb(g.objets.length) });
      const m = L.marker([g.lat, g.lon], { icon: _iconeGroupe(g), title: nom, alt: nom });
      m.on("click", function () { _toucher(g); });
      m.addTo(_couche);
      _poses.set(g.cle, m);
    });
    _poses.forEach(function (m, cle) { if (!garder.has(cle)) { _couche.removeLayer(m); _poses.delete(cle); } });
  }
  function _redessiner() { _groupes = null; _dessiner(); }
  function _poserCercle(zone, cadrer) {
    if (!_map) return;
    if (_cercle) _map.removeLayer(_cercle);
    // SVG imposé : la carte dessine sur canvas, qui ne lit pas la couleur du thème posée en CSS.
    _cercle = L.circle([zone.lat, zone.lon], { renderer: L.svg(), radius: zone.rayonKm * 1000, interactive: false,
      fill: false, weight: 2, dashArray: "6 6", className: "kta-soussol-cercle" }).addTo(_map);
    if (cadrer) { _map.invalidateSize(false); _map.fitBounds(_cercle.getBounds(), { padding: [12, 12], maxZoom: 17 }); }
  }

  // ── Bande de résultats ──────────
  function _titreZone(z) { return (z.nom || window.formatGpsCoords(Number(z.lat.toFixed(4)), Number(z.lon.toFixed(4)))) + " · " + z.rayonKm + " km"; }
  function _puces() {
    return S.COUCHES.map(function (c) {
      const e = _attente ? _attente.faites[c.id] : _res && _res.couches[c.id];
      const compte = !e ? _ico("loader-circle") : e.erreur && !e.n ? _ico("circle-x") : _nb(e.n) + (e.tronque || e.erreur ? "+" : "");
      return '<button type="button" class="kta-soussol-puce" data-c="' + c.id + '" aria-pressed="' + _coches[c.id] + '">' +
        '<i class="kta-soussol-forme" data-c="' + c.id + '"></i><span>' + esc(_t("soussol.couche." + c.id)) + "</span><b>" + compte + "</b></button>";
    }).join("");
  }
  // Messages de la zone, du plus gênant au plus simple. → HTML de lignes déjà échappées.
  function _messages() {
    const l = [];
    const dire = function (txt, classe) { l.push('<div class="' + (classe || "kta-tx-warn") + '">' + esc(txt) + "</div>"); };
    if (_attente) { dire(_t("soussol.etat.attente"), "kta-tx-muted"); return l.join(""); }
    if (_erreur) { dire(_texteErreur(_erreur)); return l.join(""); }
    if (S.autorise() === false) dire(_texteErreur("coupe"), "kta-tx-muted");
    if (!_res) return l.join("");
    const enPanne = S.COUCHES.filter(function (c) { return _res.couches[c.id] && _res.couches[c.id].erreur; });
    const codes = enPanne.map(function (c) { return _res.couches[c.id].erreur; });
    if (enPanne.length === S.COUCHES.length && codes.every(function (c) { return c === codes[0]; })) dire(_texteErreur(codes[0]));
    else enPanne.forEach(function (c, i) {
      dire(_t("soussol.couche." + c.id) + _t("soussol.deuxPoints") + _texteErreur(codes[i]));
    });
    S.COUCHES.forEach(function (c) {
      const e = _res.couches[c.id];
      if (e && e.tronque) dire(_t("soussol.etat.tronque", { couche: _t("soussol.couche." + c.id), n: _nb(e.n) }));
    });
    const cav = _res.couches.cavites;
    if (cav && !cav.erreur && !cav.n && S.cavitesNonPubliees(_res.zone)) {
      dire(_t("soussol.etat.cavitesIdf", { deps: S.DEPS_SANS_CAVITES.join(", ") }));
    }
    if (!_res.objets.length && !enPanne.length) dire(_t("soussol.etat.vide"), "kta-tx-muted");
    return l.join("");
  }
  // Au moins un calque reçu : sans cela, ni date de réception, ni crédit, ni zone à garder.
  function _reussie() {
    return !!_res && !_attente && !_erreur && S.COUCHES.some(function (c) { const e = _res.couches[c.id]; return e && !e.erreur; });
  }
  function _majBande() {
    const b = _hote && _hote.bande;
    if (!b) return;
    const zone = _attente ? _attente.zone : _res && _res.zone;
    const reussie = _reussie();
    const rejouer = !_attente && zone && (_erreur ? _erreur !== "coupe" : _res && S.COUCHES.some(function (c) { return _res.couches[c.id].erreur; }));
    const bouton = function (geste, ico, cle, off) {
      return '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-g="' + geste + '" title="' + esc(_t(cle)) +
        '" aria-label="' + esc(_t(cle)) + '"' + (off ? " disabled" : "") + ">" + _ico(ico) + "</button>";
    };
    b.className = "kta-soussol-bande";
    b.innerHTML =
      '<div class="kta-soussol-tete"><span class="kta-soussol-titre">' + _ico("m-sous-sol") + " <span>" +
        esc(zone ? _titreZone(zone) : _t("soussol.nom")) + "</span></span>" +
        bouton("chercher", "search", "soussol.btn.chercher") +
        bouton("garder", _garde ? "circle-check" : "save", _garde ? "soussol.btn.gardee" : "soussol.btn.garder", !reussie || !!_garde) +
        '<button type="button" class="kta-panneau-close" data-g="fermer" aria-label="' + esc(_t("soussol.btn.fermer")) + '">✕</button></div>' +
      (zone ? '<div class="kta-soussol-puces">' + _puces() + "</div>" : "") +
      '<div class="kta-soussol-messages" role="status">' + _messages() + "</div>" +
      (_erreur === "coupe" ? '<button type="button" class="kta-btn kta-btn-primary kta-btn-small" data-g="autoriser">' + esc(_t("soussol.btn.autoriser")) + "</button>" : "") +
      (rejouer ? '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-g="rejouer">' + _ico("refresh-cw") + " " + esc(_t("soussol.btn.rejouer")) + "</button>" : "") +
      // Toujours là, résultats, zone vide ou zone gardée : une carte sans point se lit sinon comme « rien dessous ».
      '<button type="button" class="kta-soussol-avert" data-g="avert">' + _ico("triangle-alert") + " <span>" +
        (reussie
          ? esc(_t(_garde ? "soussol.avert.ligneGarde" : "soussol.avert.ligneDate", { date: _jour(_res.date, true) })) + " " : "") +
        esc(_t("soussol.avert.ligne")) + " <u>" + esc(_t("soussol.avert.lire")) + "</u></span></button>";
    // La bande prend sa hauteur à la carte ; centre gardé : « L'endroit affiché » le lit.
    requestAnimationFrame(function () { if (_map) _map.invalidateSize(); });
  }
  function _surBande(e) {
    const p = e.target.closest(".kta-soussol-puce");
    if (p) {
      const c = p.getAttribute("data-c");
      _coches[c] = !_coches[c];
      p.setAttribute("aria-pressed", String(_coches[c]));
      _redessiner();
      return;
    }
    const g = e.target.closest("[data-g]");
    if (!g) return;
    const quoi = g.getAttribute("data-g");
    if (quoi === "chercher") ouvrirRecherche();
    else if (quoi === "fermer") _hote.fermer();
    else if (quoi === "avert") _ouvrirAvertissement();
    else if (quoi === "garder") _garder();
    else if (quoi === "rejouer") _lancer((_derniereZone || _res.zone));
    else if (quoi === "autoriser") {
      S.demanderAccord().then(function (oui) { if (oui && _derniereZone) _lancer(_derniereZone); });
    }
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
    _dernierRayon = zone.rayonKm;
    _attente = { zone: zone, faites: {} };
    _erreur = null; _res = null; _garde = null;
    _redessiner();
    _majBande();
    _poserCercle(zone, true);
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
    _attente = null; _erreur = null;
    _res = r; _garde = r.id; _derniereZone = r.zone; _dernierRayon = r.zone.rayonKm;
    _majBande();
    _poserCercle(r.zone, true);
    _redessiner();
    _majCredit();
  }

  function _htmlRecherche() {
    const bloque = S.raison();
    return (bloque ? '<div class="kta-soussol-note" id="kta-soussol-bloque"><span>' + esc(_texteErreur(bloque)) + " " + esc(_t("soussol.rech.seulesGardees")) + "</span>" +
        (bloque === "coupe" ? '<button type="button" class="kta-btn kta-btn-primary kta-btn-small" data-r="autoriser">' + esc(_t("soussol.btn.autoriser")) + "</button>" : "") + "</div>" : "") +
      '<fieldset class="kta-soussol-form"' + (bloque ? " disabled" : "") + ">" +
        '<label for="kta-soussol-lieu">' + esc(_t("soussol.rech.lieu")) + "</label>" +
        '<input type="text" id="kta-soussol-lieu" autocomplete="off" enterkeyhint="search" maxlength="120" placeholder="' + esc(_t("soussol.rech.exemple")) + '">' +
        '<div class="kta-soussol-rayons" role="radiogroup" aria-label="' + esc(_t("soussol.rech.rayon")) + '"><span>' + esc(_t("soussol.rech.rayon")) + "</span>" +
          S.RAYONS.map(function (r) {
            return '<label><input type="radio" name="kta-soussol-rayon" value="' + r + '"' + (r === _dernierRayon ? " checked" : "") + "><span>" + r + " km</span></label>";
          }).join("") + "</div>" +
        '<p class="kta-soussol-aide">' + esc(_t("soussol.rech.poids")) + "</p>" +
        '<div class="kta-soussol-actions"><button type="button" class="kta-btn kta-btn-primary" data-r="chercher">' + _ico("search") + " " + esc(_t("soussol.rech.chercher")) + "</button>" +
          '<button type="button" class="kta-btn kta-btn-ghost" data-r="ici">' + _ico("crosshair") + " " + esc(_t("soussol.rech.ici")) + "</button></div>" +
        '<p class="kta-soussol-aide">' + esc(_t("soussol.rech.envoi")) + "</p></fieldset>" +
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
      else if (geste === "ici") {
        const c = _map.getCenter();
        if (_map.getZoom() < 9) { note(_t("soussol.rech.tropLoin")); return; }
        _lancer({ lat: c.lat, lon: c.lng, rayonKm: rayon(), nom: "" });
      } else if (geste === "autoriser") {
        S.demanderAccord().then(function () { if (f.alive) { corps.innerHTML = _htmlRecherche(); _rendreGardees(corps); } });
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
    _map = map; _hote = hote;
    _couche = L.layerGroup().addTo(map);
    _groupes = null; _poses = new Map();
    map.on("moveend zoomend", _dessiner);
    map.on("click", _surClic);
    hote.bande.addEventListener("click", _surBande);
    _majBande();
    const zone = _attente ? _attente.zone : _res && _res.zone;
    if (zone) { _poserCercle(zone, true); _dessiner(); }
    _majCredit();
  }
  function demonter(map) {
    if (!_map || (map && map !== _map)) return;
    if (_fen && !_fen.closed) _fen.close();
    if (_attente) { S.annuler(); _tour++; _attente = null; }
    _map.off("moveend zoomend", _dessiner);
    _map.off("click", _surClic);
    _map.closePopup();
    _map.removeLayer(_couche);
    if (_cercle) _map.removeLayer(_cercle);
    const h = _hote;
    h.bande.removeEventListener("click", _surBande);
    h.bande.className = "";
    h.bande.innerHTML = "";
    _map = _hote = _couche = _cercle = _groupes = null;
    _poses = new Map();
    if (h.surCredit) h.surCredit();
  }

  // Crédit des données affichées, ajouté au pied de la carte (osmHomePreview.js > _majPied), "" outil fermé.
  function creditHtml() {
    if (!_map || !_reussie()) return "";
    return '&copy; <a href="https://www.brgm.fr/" target="_blank" rel="noopener noreferrer">BRGM</a>' +
      (_ignCite ? ' et <a href="https://cartes.gouv.fr/" target="_blank" rel="noopener noreferrer">IGN</a>' : "") +
      " (" + window.KtaFondsCarte.LIEN_LICENCE_OUVERTE + ")";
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
      if (window.OsmHomePreview) window.OsmHomePreview.ouvrirSousSol({ recherche: true });
    });
  }
  window.addEventListener("kta:modeDevChange", majVisibilite);
  // Coupé depuis Configuration pendant qu'un résultat est à l'écran : la bande dit pourquoi plus rien ne part.
  window.addEventListener("kta:sousSolOptInChange", function () { if (_map && !_attente) _majBande(); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", _boot); else _boot();

  window.KtaSousSolCarte = {
    monter: monter,
    demonter: demonter,
    ouvrirRecherche: ouvrirRecherche,
    aDesResultats: function () { return !!(_res || _attente); },
    creditHtml: creditHtml,
    majVisibilite: majVisibilite,
    texteErreur: _texteErreur,
    // Lecture pour le harnais : jamais une voie d'écriture.
    etat: function () { return { res: _res, garde: _garde, attente: !!_attente, erreur: _erreur, marqueurs: _poses.size }; }
  };
})();
