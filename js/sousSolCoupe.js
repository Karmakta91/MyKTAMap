/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolCoupe.js — « Coupe du terrain » de l'outil Sous-sol : poser la ligne A-B sur la carte de l'accueil
//   (sousSolCarte.js) ou d'un plan (sousSolPlan.js), puis demander sa coupe (sousSolCoupeVue.js la montre).
// Expose window.KtaSousSolCoupe : demarrer(hote), arreter(), actif(), bandeHtml(), bouton(), calageChange(), etat().
//   hote = { map, bande, versGps(ll), versCarte({ lat, lon }), res(), garde(), attente(), replie(), refaire(), zone(centre, m) → zone
//   à chercher, chercher(zone), envoi(zone) → texte, montrer(o), surAltitude(), plan? }. `plan` (carte d'un plan calé) = { sols() → [{ niveau,
//   sol }], multi(), pieces(niveau) → [[[x, y]…]] | null sans échelle, px(ll), point() → LatLng | null, definirPoint(ll) }.
// Aucune requête ici : KtaSousSol.profil, .altitude et .couches, derrière sa porte. 🔒 Rien ne part avant « Voir la coupe » ;
//   ce qui part, arrondi, est écrit juste dessous. La même ligne revue ne redemande rien.
// ⚠️ Les couches apportent TOUS les forages du couloir : une recherche faite avant n'ajoute que leurs fiches. Service des couches
//   en panne ou refusé par le serveur : la coupe s'ouvre quand même, avec les forages de la recherche, et le dit.
// 🩸 Le toucher qui pose un point est pris en CAPTURE sur le conteneur : ni la fiche d'un objet ni celle du sol ne
//   s'ouvre, et la vue tournée le reste (armer un « mode clic carte » la redresserait, mapBearing.js).
// 🩸 Poignées déplacées à la main (pointeur → mouseEventToLatLng, adapté à la rotation) : le glissé des marqueurs de
//   Leaflet partirait de travers sur une vue tournée. Pendant le glissé, trois traits bougent, rien d'autre.
// Garde-fou : scripts/check-coupe-terrain.js · checkup : scripts/smoke/checkup-coupe-terrain.js
// Doc : docs/architecture/vue-osm.md (Outil Sous-sol, Coupe du terrain).

(function () {
  "use strict";

  const S = window.KtaSousSol, F = window.KtaSousSolFiches, C = window.KtaCoupeCalcul, V = window.KtaCoupeVue, G = window.KtaCouches;
  if (!S || !F || !C || !V || !G) { console.warn("[Coupe] module absent : coupe du terrain indisponible"); return; }

  const PANE = "ktaCoupe";

  let _h = null;                // carte servie
  let _phase = null;            // "A" | "B" (points à poser) | "point" (profondeurs vraies ici) | "pret"
  let _a = null, _b = null;     // LatLng de la carte servie
  let _ecart = 100;
  let _groupe = null, _traits = null, _poignees = {}, _repere = null;
  let _profil = null;           // { cle, l: [{ t, z }], date }
  let _sol = null;              // { cle, z, erreur } : altitude du sol au point choisi
  let _couches = null;          // { cle, forages, date, tronque, erreur } : KtaSousSol.couches pour cette ligne
  let _recus = 0;               // forages reçus pendant la demande
  let _ctrl = null;             // demande en cours
  let _message = "";
  let _appui = null;

  const esc = function (s) { return window.ktaEsc(s); };
  const _t = function (cle, p) { return F.t("coupeterrain." + cle, p); };
  const _m = function (v) { return window.formatDistance(v, 0); };

  function _gps() { return _a && _b ? { a: _h.versGps(_a), b: _h.versGps(_b) } : null; }
  function _axe() { const g = _gps(); return g ? C.axe(g.a, g.b) : null; }
  function _longueur() { const X = _axe(); return X ? X.L : 0; }
  function _rects() { const g = _gps(); return S.couloir(g.a, g.b, !!_h.plan); }
  // Couches de la ligne posée, ou null si elle a bougé depuis.
  function _couchesIci() { return _couches && _b && _couches.cle === _cle(_gps()) ? _couches : null; }
  // Forages de la recherche, plus ceux que seules les couches ont apportés.
  function _tousForages() {
    const r = _h.res(), l = r ? r.objets : [], c = _couchesIci();
    if (!c) return l;
    const vus = new Set(l.map(function (o) { return o.id; }));
    return l.concat(c.forages.filter(function (o) { return !vus.has(o.id); }));
  }
  function _forages() {
    const g = _gps();
    return g ? C.forages(_tousForages(), g.a, g.b, _ecart) : [];
  }
  // 🩸 Une ligne au diamètre de sa zone a ses quatre coins dehors de quelques mètres : tolérés, à la précision des bouts
  // envoyés. Sans cela, la plus longue ligne permise ne serait jamais couverte, même par la plus grande zone.
  const TOLERANCE_M = 10;
  function _zoneLigne() { const X = _axe(); return _h.zone(X.point(X.L / 2, 0), Math.hypot(X.L / 2, _ecart) - TOLERANCE_M); }
  // Cette recherche couvre-t-elle toute la ligne, bords compris ?
  function _couverte(r) {
    const X = _axe();
    if (!r || !X) return false;
    const m = X.L / 2, k = Math.max(0, 1 - TOLERANCE_M / Math.hypot(m, _ecart));
    return [[-m, -_ecart], [-m, _ecart], [m, -_ecart], [m, _ecart]].every(function (p) {
      const q = X.point(m + p[0] * k, p[1] * k);
      return S.couvre(r.zone, { sud: q.lat, nord: q.lat, ouest: q.lon, est: q.lon });
    });
  }

  // ── Ligne sur la carte ──────────
  function _pane(map) {
    if (map.getPane(PANE)) return;
    const rot = map._ktaRotatePane && map._ktaRotatePane.parentNode ? map._ktaRotatePane : undefined;
    map.createPane(PANE, rot).style.zIndex = "620";   // au-dessus des POI : une poignée se reprend toujours
  }
  function _monterLigne() {
    const map = _h.map;
    _pane(map);
    _groupe = L.layerGroup().addTo(map);
    // SVG imposé : les cartes dessinent sur canvas, qui repeindrait tout le plan à chaque image du glissé.
    const svg = L.svg({ pane: PANE, padding: 0.5 });
    const trait = function (classe, o) {
      return L.polyline([], Object.assign({ renderer: svg, pane: PANE, interactive: false, className: classe }, o)).addTo(_groupe);
    };
    const bord = { weight: 2, dashArray: "5 6" };
    _traits = { svg: svg, bords: [trait("kta-coupe-bord", bord), trait("kta-coupe-bord", bord)],
      fond: trait("kta-coupe-fond", { weight: 6 }), ligne: trait("kta-coupe-ligne", { weight: 3, dashArray: "9 7" }) };
  }
  function _tracerLigne() {
    const X = _axe(), bouts = X ? [_a, _b] : [];
    _traits.fond.setLatLngs(bouts);
    _traits.ligne.setLatLngs(bouts);
    _traits.bords.forEach(function (x, i) {
      const e = i ? _ecart : -_ecart;
      x.setLatLngs(X ? [_h.versCarte(X.point(0, e)), _h.versCarte(X.point(X.L, e))] : []);
    });
  }
  // Ligne trop longue : le bout touché revient, dans la même direction, à la longueur permise. → { ll, bornee }
  function _borner(fixe, ll) {
    const X = C.axe(_h.versGps(fixe), _h.versGps(ll));
    return X.L <= C.LONG_MAX ? { ll: ll, bornee: false } : { ll: L.latLng(_h.versCarte(X.point(C.LONG_MAX - 1, 0))), bornee: true };
  }
  function _direBornee(oui) { _message = oui ? _t("tropLongue", { m: _m(C.LONG_MAX) }) : ""; }

  function _poignee(nom) {
    const m = L.marker(nom === "A" ? _a : _b, { pane: PANE, keyboard: false, interactive: false,
      icon: L.divIcon({ className: "kta-coupe-poignee", iconSize: [44, 44], html: "<b>" + nom + "</b>" }) }).addTo(_groupe);
    const el = m.getElement(), map = _h.map;
    let doigt = null, dx = 0, dy = 0, dernier = null, image = 0, bornee = false;
    // La carte ne voit rien de ce geste : ni glissé, ni pincement, ni clic.
    ["mousedown", "touchstart", "dblclick", "click", "contextmenu"].forEach(function (n) {
      el.addEventListener(n, function (e) { e.stopPropagation(); });
    });
    const suivre = function () {
      image = 0;
      if (!dernier || !_h) return;
      const x = _borner(nom === "A" ? _b : _a, map.mouseEventToLatLng({ clientX: dernier.x - dx, clientY: dernier.y - dy }));
      if (nom === "A") _a = x.ll; else _b = x.ll;
      bornee = x.bornee;
      m.setLatLng(x.ll);
      _tracerLigne();
      const n = _h.bande.querySelector(".kta-coupe-longueur");
      if (n) n.textContent = _t("ligne", { m: _m(_longueur()) });
    };
    el.addEventListener("pointerdown", function (e) {
      e.stopPropagation();
      if (doigt !== null || _phase !== "pret" || _ctrl || (e.pointerType === "mouse" && e.button)) return;
      const r = el.getBoundingClientRect();
      doigt = e.pointerId; dernier = null;
      dx = e.clientX - r.left - r.width / 2; dy = e.clientY - r.top - r.height / 2;
      try { el.setPointerCapture(doigt); } catch (x) { /* doigt déjà levé */ }
      el.classList.add("kta-coupe-prise");
    });
    el.addEventListener("pointermove", function (e) {
      if (e.pointerId !== doigt) return;
      e.stopPropagation();
      dernier = { x: e.clientX, y: e.clientY };
      if (!image) image = requestAnimationFrame(suivre);
    });
    const fin = function (e) {
      if (e.pointerId !== doigt) return;
      e.stopPropagation();
      doigt = null;
      el.classList.remove("kta-coupe-prise");
      if (image) cancelAnimationFrame(image);
      suivre();
      if (!dernier || !_h) return;
      dernier = null;
      _direBornee(bornee);
      _h.refaire();
    };
    ["pointerup", "pointercancel"].forEach(function (n) { el.addEventListener(n, fin); });
    _poignees[nom] = m;
  }
  // Le point choisi se relit sur le plan tant que la coupe est ouverte.
  function _majRepere() {
    if (_repere) { _groupe.removeLayer(_repere); _repere = null; }
    const p = _h.plan && _h.plan.sols().length ? _h.plan.point() : null;
    if (p) {
      _repere = L.marker(p, { pane: PANE, interactive: false, keyboard: false, zIndexOffset: -100,
        icon: L.divIcon({ className: "kta-coupe-repere", iconSize: [30, 30], html: "<b>" + F.ico("m-sol-relief") + "</b>" }) }).addTo(_groupe);
    }
  }

  // ── Toucher la carte ──────────
  function _surAppui(e) { _appui = { x: e.clientX, y: e.clientY }; }
  function _surToucher(e) {
    if (!_h || _phase === "pret") return;
    if (e.target.closest && e.target.closest(".leaflet-control, .leaflet-popup, .kta-coupe-poignee")) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    if (_ctrl || e.detail > 1 || (_appui && Math.hypot(e.clientX - _appui.x, e.clientY - _appui.y) > 8)) return;   // fin d'un glissé de la carte
    _poser(_h.map.mouseEventToLatLng(e));
  }
  // Deux touchers rapides ne zooment pas la carte pendant la pose.
  function _surDouble(e) { if (_phase !== "pret") e.stopPropagation(); }
  function _poser(ll) {
    _message = "";
    if (_phase === "A") { _a = ll; _poignee("A"); _phase = "B"; }
    else if (_phase === "B") {
      const x = _borner(_a, ll);
      _b = x.ll;
      _direBornee(x.bornee);
      _poignee("B");
      _phase = "pret";
      _tracerLigne();
      requestAnimationFrame(function () { requestAnimationFrame(function () { _montrerLigne(x.bornee); }); });   // bande dessinée, carte remesurée
    } else { _h.plan.definirPoint(ll); _majRepere(); _phase = "pret"; }
    _majCurseur();
    _h.refaire();
  }
  // La bande vient de grandir : un bout passé dessous ne se reprendrait plus. `approcher` : carte trop large pour la ligne
  // permise, ses deux bouts se confondraient. Tout se lit à l'écran : la vue peut être tournée.
  function _montrerLigne(approcher) {
    if (!_h || _phase !== "pret") return;
    const map = _h.map, c = map.getContainer().getBoundingClientRect(), b = _h.bande.getBoundingClientRect();
    const haut = Math.min(c.bottom, b.top), x0 = c.left + 50, y0 = c.top + 50;
    // Bande en coin (écran large) : la plus grande des deux places libres, au-dessus d'elle ou à sa gauche.
    const cote = b.left > c.left + c.width * 0.3 && (b.left - c.left) * c.height > c.width * (haut - c.top);
    const x1 = (cote ? b.left : c.right) - 50, y1 = (cote ? c.bottom : haut) - 18;
    if (x1 - x0 < 40 || y1 - y0 < 30) return;
    const p = ["A", "B"].map(function (n) { const r = _poignees[n].getElement().getBoundingClientRect(); return { x: r.left + 22, y: r.top + 22 }; });
    const k = Math.max(Math.abs(p[0].x - p[1].x) / (x1 - x0), Math.abs(p[0].y - p[1].y) / (y1 - y0)), pres = approcher && k < 0.4;
    if (!pres && p.every(function (q) { return q.x >= x0 - 15 && q.x <= x1 + 15 && q.y >= y0 - 15 && q.y <= y1 + 4; })) return;
    if (k > 1 || pres) {
      const cran = map.options.zoomSnap || 1;
      map.setZoom(Math.floor((map.getZoom() - Math.log2(k)) / cran) * cran, { animate: false });
    }
    const vu = map.mouseEventToLatLng({ clientX: (x0 + x1) / 2, clientY: (y0 + y1) / 2 }), o = map.getCenter();
    map.setView([o.lat + (_a.lat + _b.lat) / 2 - vu.lat, o.lng + (_a.lng + _b.lng) / 2 - vu.lng], map.getZoom(), { animate: false });
  }
  function _majCurseur() { _h.map.getContainer().classList.toggle("kta-coupe-poser", _phase !== "pret"); }
  function _refaire() {
    _annuler();
    Object.keys(_poignees).forEach(function (n) { _groupe.removeLayer(_poignees[n]); });
    _poignees = {}; _a = _b = null; _phase = "A"; _message = "";
    _tracerLigne(); _majCurseur();
    _h.refaire();
  }

  // ── Bande ──────────
  function bouton() {
    return '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-g="coupe">' + F.ico("m-sol-relief") + " " + esc(_t("titre")) + "</button>";
  }
  // Où en sont les galeries d'un plan → { texte, geste?, bouton?, ok? } | null (carte de l'accueil).
  function _etatGaleries() {
    const p = _h.plan;
    if (!p) return null;
    const sols = p.sols();
    if (!sols.length) return { texte: _t(p.multi() ? "gal.sansProfondeur" : "gal.sansProfondeurMono"), geste: "profondeurs", bouton: _t("gal.saisir") };
    if (p.pieces(sols[0].niveau) === null) return { texte: _t("gal.sansEchelle") };
    return p.point() ? { ok: true, texte: _t("gal.ok"), geste: "point", bouton: _t("gal.changer") }
      : { texte: _t("gal.sansPoint"), geste: "point", bouton: _t("gal.choisir") };
  }
  function _galeriesHtml(g) {
    return g ? '<div class="kta-coupe-galeries"><span>' + esc(g.texte) + "</span>" +
      (g.geste ? V.btn(g.geste, esc(g.bouton), "kta-btn-ghost kta-btn-small") : "") + "</div>" : "";
  }
  function _cle(g) {
    return [g.a.lat, g.a.lon, g.b.lat, g.b.lon].map(function (v) { return v.toFixed(4); }).join();
  }
  // Ce qui part, ou pourquoi rien ne peut partir.
  function _envoiHtml(bloque, dejaVue, g) {
    if (!bloque) return '<div class="kta-tx-muted">' + esc(dejaVue ? _t("envoiFait")
      : _t(g && g.ok ? "envoiPoint" : "envoi", S.DOMAINES) + " " + _t(_h.plan ? "envoiCouchesPlan" : "envoiCouches", S.DOMAINES)) + "</div>";
    return F.ligneMessage(F.texteErreur(bloque)) +
      (bloque === "coupe" ? V.btn("rallumer", esc(F.t("soussol.btn.rallumer")), "kta-btn-primary kta-btn-small") : "");
  }
  // Couches non reçues et pas de recherche sous la ligne : la coupe serait vide sans le dire.
  function _rechercheHtml(res) {
    const c = _couchesIci();
    if (_h.attente()) return F.ligneMessage(F.t("soussol.etat.attente"), "kta-tx-muted");
    if (!c || !c.erreur) return "";
    if (_couverte(res)) return (res.couches.forages || {}).erreur ? F.ligneMessage(_t("note.incomplet")) : "";
    // Déjà cherché, et la même recherche ne couvrirait pas mieux (ligne en marge d'un plan) : la refaire ne sert à rien.
    const z = _zoneLigne(), ferme = !!S.raison() || (!!res && !_couverte({ zone: z }));
    return '<div class="kta-coupe-galeries"><span>' + esc(_t(res ? "horsZone" : "sansRecherche") + (ferme ? "" : " " + _h.envoi(z))) + "</span>" +
      (ferme ? "" : V.btn("chercher", F.ico("search") + " " + esc(_t("chercher")), "kta-btn-ghost kta-btn-small")) + "</div>";
  }
  function _attente() { return _t("attente") + (_recus ? " " + _t("attenteRecus", { n: F.nb(_recus) }) : ""); }
  function _corpsPret() {
    const res = _h.res(), long = _longueur(), court = long < C.LONG_MIN, g = _etatGaleries();
    // Une ligne déjà demandée se revoit sans réseau ; le point du sol changé depuis, lui, repartirait.
    const c = _couchesIci(), dejaVue = !!_profil && _profil.cle === _cle(_gps()) && !!c && !c.erreur && (!g || !g.ok || (!!_sol && !_sol.erreur && _sol.cle === _cleSol()));
    const bloque = dejaVue ? null : S.raison();
    return '<div><b class="kta-coupe-longueur">' + esc(_t("ligne", { m: _m(long) })) + "</b>" +
        (res || c ? " · " + esc(_t("compte", { n: F.nb(_forages().length), m: _m(_ecart) })) : "") + "</div>" +
      (court ? F.ligneMessage(_t("tropCourte", { m: _m(C.LONG_MIN) })) : "") +
      (_ctrl ? F.ligneMessage(_attente(), "kta-tx-muted kta-coupe-attente") : "") +
      '<div class="kta-coupe-actions">' + V.btn("voir", F.ico("m-sol-relief") + " " + esc(_t("voir")), "kta-btn-primary", court || !!bloque || !!_ctrl) +
        V.btn("refaire", esc(_t("refaire")), "kta-btn-ghost") + "</div>" +
      _envoiHtml(bloque, dejaVue, g) +
      '<div class="kta-soussol-rayons" role="radiogroup" aria-label="' + esc(_t("ecart")) + '"><span>' + esc(_t("ecart")) + "</span>" +
        C.ECARTS.map(function (e) {
          return '<label><input type="radio" name="kta-coupe-ecart" value="' + e + '"' + (e === _ecart ? " checked" : "") + "><span>" + _m(e) + "</span></label>";
        }).join("") + "</div>" +
      _galeriesHtml(g) + _rechercheHtml(res);
  }
  function bandeHtml() {
    const res = _h.res();
    return '<div class="kta-soussol-tete"><span class="kta-soussol-titre">' + F.ico("m-sol-relief") + " <span>" + esc(_t("titre")) + "</span></span>" +
      F.boutonReplier(_h.replie()) + '<button type="button" class="kta-panneau-close" data-coupe="fermer" aria-label="' + esc(_t("fermer")) + '">✕</button></div>' +
      '<div class="kta-soussol-messages kta-coupe-messages" role="status">' + (_phase === "pret" ? (_message ? F.ligneMessage(_message) : "")
        : '<div class="kta-coupe-consigne">' + esc(_t("poser" + _phase)) + "</div>") + "</div>" +
      (_phase === "pret" ? _corpsPret() : _phase === "point" ? V.btn("annulerPoint", esc(_t("annuler")), "kta-btn-ghost kta-btn-small") : "") +
      F.ligneAvertissement(F.reussie(res) ? res : null, !!_h.garde(), false);
  }
  function _surBande(e) {
    const b = e.target.closest("[data-coupe]");
    if (b && !b.disabled) _geste(b.getAttribute("data-coupe"));
  }
  function _changerPhase(p) { _phase = p; _message = ""; _majCurseur(); _h.refaire(); }
  function _geste(quoi) {
    if (quoi === "fermer") { const h = _h; arreter(); h.refaire(); }
    else if (quoi === "voir") _voir();
    else if (quoi === "refaire") _refaire();
    else if (quoi === "rallumer") S.definirAutorise(true);
    else if (quoi === "chercher") _h.chercher(_zoneLigne());
    else if (quoi === "point") { _annuler(); V.fermer(); _changerPhase("point"); }
    else if (quoi === "annulerPoint") _changerPhase("pret");
    else if (quoi === "profondeurs") {
      const h = _h;
      V.fermer();
      window.ProfondeurNiveaux.ouvrirSaisie({ apres: function () { if (_h === h) { _majRepere(); h.refaire(); } } });
    }
  }
  function _surEcart(e) {
    if (e.target.name !== "kta-coupe-ecart") return;
    _ecart = Number(e.target.value);
    _tracerLigne();
    _h.refaire();
  }

  // ── Demande ──────────
  function _annuler() { if (_ctrl) { _ctrl.abort(); _ctrl = null; } }
  function _cleSol() { const p = _h.versGps(_h.plan.point()); return p.lat.toFixed(4) + "," + p.lon.toFixed(4); }
  async function _voir() {
    const g = _gps(), h = _h;
    if (!g || _ctrl || C.axe(g.a, g.b).L < C.LONG_MIN) return;
    const ctrl = _ctrl = new AbortController(), cle = _cle(g), gal = _etatGaleries(), avecSol = !!gal && !!gal.ok;
    _message = "";
    _recus = 0;
    h.map.closePopup();
    h.refaire();
    try {
      // Relief d'abord : sans lui il n'y a pas de coupe, et les couches pèsent bien plus.
      if (!_profil || _profil.cle !== cle) {
        const l = await S.profil(g.a, g.b, ctrl.signal);
        if (_ctrl !== ctrl) return;
        _profil = { cle: cle, l: l, date: new Date().toISOString() };
        h.surAltitude();
      }
      if ((!_couchesIci() || _couches.erreur) && _profil.l.some(function (x) { return x.z !== null; })) {
        const r = await S.couches(_rects(), ctrl.signal, function (n) {
          if (_ctrl !== ctrl) return;
          _recus = n;
          const e = h.bande.querySelector(".kta-coupe-attente");
          if (e) e.textContent = _attente();
        });
        if (_ctrl !== ctrl) return;
        _couches = Object.assign(r, { cle: cle });
      }
      if (avecSol && (!_sol || _sol.erreur || _sol.cle !== _cleSol())) {
        const p = h.versGps(h.plan.point()), k = _cleSol();
        // Le relief est là : ce point en panne, la coupe s'ouvre quand même, sans galeries, et le dit.
        const sol = await S.altitude(p.lat, p.lon, ctrl.signal, 4).then(function (z) { return { cle: k, z: z }; },
          function (x) { return { cle: k, z: null, erreur: x.code || "reseau" }; });
        if (_ctrl !== ctrl) return;
        _sol = sol;
      }
      _ctrl = null;
      if (_profil.l.every(function (x) { return x.z === null; })) _message = _t("solInconnu"); else _montrer(g, avecSol, gal);
    } catch (x) {
      if (_ctrl !== ctrl) return;
      _ctrl = null;
      _message = F.texteErreur(x.code === "annule" ? S.raison() || "annule" : x.code || "reseau");
      if (!x.code) console.warn("[Coupe] demande :", x);
    }
    if (_h === h) h.refaire();
  }
  // Passes posées sur les forages montrés, et fond supposé : tous les forages décrits autour de la ligne y servent, montrés ou non.
  // → { fond | null, exclus, decrits }
  function _couchesDeLaCoupe(g, profil, montres, recus) {
    const X = C.axe(g.a, g.b), solA = function (d) { return C.altitudeA(profil, d); }, autour = [];
    recus.forEach(function (o) {
      if (!o.passes.length) return;
      const p = X.projeter(o);
      if (Math.abs(p.e) < G.RAYON_M && p.d > -G.RAYON_M && p.d < X.L + G.RAYON_M) autour.push({ f: o, d: p.d, e: p.e });
    });
    const P = G.preparer(autour, solA), par = new Map(recus.map(function (o) { return [o.id, o]; }));
    montres.forEach(function (f) {
      const o = par.get(f.o.id);
      if (!o || !o.passes.length) return;
      f.passes = o.passes;
      f.rangs = o.passes.map(function (p) { return G.rang(p.code); });
      f.marques = o.passes.map(G.vide);
      f.vides = G.vides(o);
      f.z = o.sol !== null && P.exclus[o.id] !== "altitude" ? o.sol : solA(f.d);
      if (!Number.isFinite(f.z)) delete f.passes;       // ni altitude ni relief : rien où l'accrocher
    });
    const ds = Array.from(new Set(profil.map(function (p) { return p.d; }).concat(montres.filter(function (f) { return f.passes; })
      .map(function (f) { return f.d; })))).sort(function (a, b) { return a - b; });
    const fond = P.n > 1 ? G.fond(P, ds, solA) : null, exclus = {};
    montres.forEach(function (f) { if (P.exclus[f.o.id]) exclus[f.o.id] = P.exclus[f.o.id]; });
    return { fond: fond && fond.some(function (q) { return q.c.some(function (x, k) { return k && x && x.t - x.b > 0.3; }); }) ? fond : null,
      exclus: exclus, decrits: montres.filter(function (f) { return f.passes; }).length };
  }
  function _montrer(g, avecSol, gal) {
    const h = _h, long = C.axe(g.a, g.b).L, plan = h.plan, res = h.res();
    const profil = _profil.l.map(function (p) { return { d: p.t * long, z: p.z }; });
    let niveaux = [];
    if (avecSol && _sol.z !== null) {
      const p0 = plan.px(_a), p1 = plan.px(_b);
      niveaux = C.niveaux(plan.sols().map(function (n, i) {
        return { niveau: n.niveau, rang: i, sol: n.sol, hauteur: window.getNiveauVertical(n.niveau).hauteurM,
          segments: C.intervalles(plan.pieces(n.niveau), p0, p1, long) };
      }), _sol.z, profil);
    }
    const c = _couchesIci(), forages = _forages(), notes = [];
    const K = c ? _couchesDeLaCoupe(g, profil, forages, c.forages) : { fond: null, exclus: {} };
    if (!c || c.erreur) {
      notes.push(!c ? _t("couches.erreur") : c.erreur === "csp" ? _t("couches.csp", S.DOMAINES) : _t("couches.erreur") + " " + F.texteErreur(c.erreur));
    } else if (c.tronque) notes.push(_t("couches.tronque"));
    const sansFond = K.decrits ? "couches.nonReliees" : "couches.aucune";
    if (c && !K.fond && !c.erreur) notes.push(_t(sansFond));
    const n = Object.keys(K.exclus).length;
    if (K.fond && n) notes.push(_t("couches.exclus", { n: F.nb(n) }));
    if (c && !c.erreur) { /* les couches ont apporté tous les forages du couloir */ } else if (!res) notes.push(_t("sansRecherche"));
    else {
      const e = res.couches.forages;
      if (!_couverte(res)) notes.push(_t("horsZone"));
      if (e && (e.erreur || e.tronque)) notes.push(_t("note.incomplet"));
    }
    if (avecSol && _sol.z === null) notes.push(_sol.erreur ? _t("gal.solErreur") + " " + F.texteErreur(_sol.erreur) : _t("gal.solInconnu"));
    V.ouvrir({ L: long, profil: profil, forages: forages, niveaux: niveaux, fond: K.fond, exclus: K.exclus }, {
      ecart: _ecart, multi: !!plan && plan.multi(), plan: !!plan, notes: notes, cherche: !!res || (!!c && !c.erreur),
      galeries: gal && !gal.ok ? _galeriesHtml(gal) : "", dateIgn: _profil.date, dateBrgm: c && c.forages.length ? c.date : res ? res.date : "",
      montrer: h.montrer, geste: _geste
    });
  }

  // ── Ouvrir, fermer ──────────
  function demarrer(hote) {
    if (_h) arreter();
    F.desarmerAutres(hote.map);
    _h = hote;
    _phase = "A";
    _monterLigne();
    _majRepere();
    const c = hote.map.getContainer();
    c.addEventListener("pointerdown", _surAppui, true);
    c.addEventListener("click", _surToucher, true);
    c.addEventListener("dblclick", _surDouble, true);
    hote.bande.addEventListener("click", _surBande);
    hote.bande.addEventListener("change", _surEcart);
    hote.map.closePopup();
    _majCurseur();
    hote.refaire();
  }
  // Ne redessine pas la bande : l'appelant reprend la sienne.
  function arreter() {
    if (!_h) return;
    _annuler();
    V.fermer();
    const h = _h, c = h.map.getContainer();
    c.classList.remove("kta-coupe-poser");
    c.removeEventListener("pointerdown", _surAppui, true);
    c.removeEventListener("click", _surToucher, true);
    c.removeEventListener("dblclick", _surDouble, true);
    h.bande.removeEventListener("click", _surBande);
    h.bande.removeEventListener("change", _surEcart);
    _groupe.remove();
    _traits.svg.remove();
    _h = _phase = _a = _b = _groupe = _traits = _repere = _profil = _sol = _couches = _appui = null;
    _poignees = {}; _message = "";
  }
  // Calage du plan modifié : la ligne garde sa place sur l'image, sa place au sol change.
  function calageChange() {
    if (!_h) return;
    _annuler();
    V.fermer();
    _profil = _sol = _couches = null;
    _tracerLigne();
  }

  // Profondeurs ou point changés depuis la fiche d'un forage : repère et bande relus, la ligne reste.
  function profondeursChangees() {
    if (!_h) return;
    _annuler();
    _majRepere();
    _h.refaire();
  }

  window.KtaSousSolCoupe = {
    demarrer: demarrer, arreter: arreter, actif: function () { return !!_h; }, bandeHtml: bandeHtml, bouton: bouton, calageChange: calageChange,
    profondeursChangees: profondeursChangees,
    // Lecture pour le harnais : jamais une voie d'écriture.
    etat: function () {
      return { phase: _phase, a: _a, b: _b, L: _h ? _longueur() : 0, ecart: _ecart, forages: _h ? _forages().length : 0, attente: !!_ctrl,
        couches: _h && _couchesIci() ? { n: _couches.forages.length, erreur: _couches.erreur, tronque: _couches.tronque } : null };
    }
  };
})();
