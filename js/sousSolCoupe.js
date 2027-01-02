/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolCoupe.js — « Coupe du terrain » de l'outil Sous-sol : la ligne A-B sur la carte de l'accueil (sousSolCarte.js) ou d'un
//   plan (sousSolPlan.js), la demande de sa coupe, puis la carte et la coupe ensemble à l'écran (sousSolCoupeVue.js la dessine).
// Expose window.KtaSousSolCoupe : demarrer(hote), arreter(), actif(), ouverte(), remplir(bande), bouton(), grouper(objets, coches, px, r),
//   prendre(o), centrer(ll, zoom), recu(), calageChange(), profondeursChangees(), etat().
//   hote = { map, bande, ecran, versGps(ll), versCarte({ lat, lon }), res(), garde(), attente(), progression() (son HTML), erreur(), coches(), replie(), refaire(),
//   surPoints() (repères et crédit), remesurer(), zone(centre, m) → zone à chercher, chercher(zone), envoi(zone) → texte, fiche(o),
//   surAltitude(), plan? }. `plan` (carte d'un plan calé) = { sols() → [{ niveau, sol }], multi(), pieces(niveau) → [[[x, y]…]] | null, objets(niveau) (structures et zones, sousSolPlan.js), tubes(niveau) → { pieces, dedans(x, y) }
//   sans échelle (même réseau, même tableau), px(ll), gps(x, y), point() → LatLng | null, definirPoint(ll) }.
// Trois formes, une classe sur `ecran` (CSS) : "deux" (à côté de la carte), "plein" (coupe seule), "carte" (carte entière).
// Aucune requête ici : KtaSousSol.profil, .altitude et .couches, derrière sa porte. 🔒 Rien ne part avant « Voir la coupe » ;
//   ce qui part, arrondi, est écrit juste dessous. La même ligne revue, une autre forme, un forage touché ne redemandent rien.
// ⚠️ Forages de la coupe : posés sur la carte tant que l'outil et la ligne restent, sans recherche faite avant (grouper).
// 🩸 Le toucher qui pose un point est pris en CAPTURE : ni la fiche d'un objet ni celle du sol ne s'ouvre, la vue tournée le reste.
// 🩸 Poignées déplacées à la main (mouseEventToLatLng, adapté à la rotation) : pendant le glissé, des traits bougent, rien d'autre.
// Garde-fou : scripts/check-coupe-terrain.js · doc : docs/architecture/vue-osm.md (Outil Sous-sol, Coupe du terrain).

(function () {
  "use strict";

  const S = window.KtaSousSol, F = window.KtaSousSolFiches, C = window.KtaCoupeCalcul, V = window.KtaCoupeVue, G = window.KtaCouches, B = window.KtaSousSolBloc;
  if (!S || !F || !C || !V || !G || !B) { console.warn("[Coupe] module absent : coupe du terrain indisponible"); return; }

  const PANE = "ktaCoupe";

  let _h = null;                // carte servie
  let _phase = null;            // "A" | "B" (points à poser) | "point" (profondeurs vraies ici) | "pret"
  let _a = null, _b = null;     // LatLng de la carte servie
  let _ecart = 100;
  let _groupe = null, _traits = null, _poignees = {}, _repere = null;
  let _profil = null;           // { cle, source, l: [{ t, z }], date } : KtaSousSol.profil pour cette ligne
  let _sol = null;              // { cle, source, z, erreur } : altitude du sol au point choisi, dans le même relief que la ligne
  let _couches = null;          // { cle, forages, date, tronque, erreur } : KtaSousSol.couches pour cette ligne
  let _avance = null;           // demande en cours : { etape: "relief" | "couches" | "point", point: à demander ?, recus, part des couches, lent }
  const LENT_MS = 8000;         // sans rien recevoir depuis : l'écran dit que le service tarde (il est abandonné à 30 s)
  let _guetLent = 0;
  let _ctrl = null;             // demande en cours
  let _message = "";
  let _appui = null;
  let _ouverte = false;         // coupe à l'écran ; sinon la bande où la ligne se prépare
  let _forme = "deux";          // "deux" | "plein" | "carte"
  let _avantCarte = "deux";     // forme où revient « Revenir à la coupe »
  let _anneau = null, _suiveur = null;   // sur la carte : l'objet choisi, le repère du doigt
  let _calc = null;             // ce que la ligne montre, gardé tant que rien n'a changé (_calcul)
  let _taille = 0;              // attente de la fin d'un changement de taille d'écran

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
  // Une recherche porte aussi les carrières, les cavités et les mouvements de terrain, que rien d'autre n'apporte.
  function _proches() {
    const g = _gps(), l = _tousForages();
    return { forages: C.forages(l, g.a, g.b, _ecart), points: C.auSol(l, g.a, g.b, _ecart) };
  }
  // Le relief de cette ligne est là : c'est elle que la coupe montre.
  function _lue() { return !!_profil && !!_b && _profil.cle === _cle(_gps()); }
  // La coupe de la ligne, sans les niveaux du plan → { L, profil, forages, points, K }.
  function _calcul() {
    const cle = [_a, _b, _ecart, _h.res(), _couchesIci(), _profil];
    if (_calc && _calc.cle.every(function (x, i) { return x === cle[i]; })) return _calc;
    const g = _gps(), L0 = _longueur(), profil = _profil.l.map(function (p) { return { d: p.t * L0, z: p.z }; }), q = _proches(), c = _couchesIci();
    _calc = { cle: cle, L: L0, profil: profil, forages: q.forages, points: q.points,
      K: c ? _couchesDeLaCoupe(g, profil, q.forages, c.forages) : { fond: null, exclus: {}, decrits: 0 } };
    return _calc;
  }
  function _id(o) { return o.c + "|" + (o.id || o.lat + "," + o.lon); }
  const COTE_GROUPE = 32;       // px : deux objets de la coupe plus proches que cela partagent un repère
  // Groupes à poser sur la carte. Ceux de la coupe passent devant et se groupent moins : chacun doit pouvoir se toucher.
  function grouper(objets, coches, px, r) {
    const x = _h && _lue() ? _calcul() : null, l = x ? x.forages.concat(x.points).map(function (f) { return f.o; }) : [];
    if (!l.length) return F.grouper(objets, coches, px, r);
    const vus = new Set(l.map(_id)), devant = F.grouper(l, coches, px, Math.min(r, COTE_GROUPE));
    devant.forEach(function (g) { g.dessus = true; });
    return F.grouper(objets.filter(function (o) { return !vus.has(_id(o)); }), coches, px, r).concat(devant);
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
    const m = L.marker(nom === "A" ? _a : _b, { pane: PANE, keyboard: false, interactive: false, zIndexOffset: 20000,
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
      if (_ouverte) { V.perimer(true); _surRepere(V.etat().d); }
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
      if (_ouverte && !_lue()) {
        if (!bornee) _message = _t("deplacee");
        _fermerVue();
      }
      _toutRefaire();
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
      _apresBande(function () { _montrerLigne(x.bornee); });
    } else { _h.plan.definirPoint(ll); _majRepere(); _phase = "pret"; }
    _majCurseur();
    _toutRefaire();
  }
  // Bande dessinée, carte remesurée.
  function _apresBande(f) { requestAnimationFrame(function () { requestAnimationFrame(function () { if (_h) { _h.remesurer(); f(); } }); }); }
  // Place de la carte que ni la bande ni les barres d'outils ne cachent, en pixels de la fenêtre ; null si rien n'en reste.
  function _libre() {
    const c = _h.map.getContainer().getBoundingClientRect(), b = _h.bande.getBoundingClientRect(), haut = Math.min(c.bottom, b.top);
    // Bande en coin ou à côté (écran large) : la plus grande des deux places libres, au-dessus d'elle ou à sa gauche.
    const cote = b.left > c.left + c.width * 0.3 && (b.left - c.left) * c.height > c.width * (haut - c.top);
    const R = { x0: c.left + 50, y0: c.top + 50, x1: (cote ? Math.min(b.left, c.right) : c.right) - 50, y1: (cote ? c.bottom : haut) - 18 };
    return R.x1 - R.x0 < 40 || R.y1 - R.y0 < 30 ? null : R;
  }
  // `ll` au milieu de cette place. Lu à l'écran : la vue peut être tournée.
  function centrer(ll, zoom) {
    const map = _h.map, R = _libre();
    if (zoom !== undefined && zoom !== map.getZoom()) map.setView(ll, zoom, { animate: false });
    if (!R) { map.setView(ll, map.getZoom(), { animate: false }); return; }
    const vu = map.mouseEventToLatLng({ clientX: (R.x0 + R.x1) / 2, clientY: (R.y0 + R.y1) / 2 }), o = map.getCenter(), x = L.latLng(ll);
    map.setView([o.lat + x.lat - vu.lat, o.lng + x.lng - vu.lng], map.getZoom(), { animate: false });
  }
  // La bande vient de grandir : un bout passé dessous ne se reprendrait plus. `approcher` : carte trop large pour la ligne
  // permise, ses deux bouts se confondraient. Tout se lit à l'écran : la vue peut être tournée.
  function _montrerLigne(approcher) {
    if (!_h || _phase !== "pret") return;
    const map = _h.map, R = _libre();
    if (!R) return;
    const x0 = R.x0, y0 = R.y0, x1 = R.x1, y1 = R.y1;
    const p = ["A", "B"].map(function (n) { const r = _poignees[n].getElement().getBoundingClientRect(); return { x: r.left + 22, y: r.top + 22 }; });
    const k = Math.max(Math.abs(p[0].x - p[1].x) / (x1 - x0), Math.abs(p[0].y - p[1].y) / (y1 - y0)), pres = approcher && k < 0.4;
    if (!pres && p.every(function (q) { return q.x >= x0 - 15 && q.x <= x1 + 15 && q.y >= y0 - 15 && q.y <= y1 + 4; })) return;
    const cran = map.options.zoomSnap || 1, milieu = L.latLng((_a.lat + _b.lat) / 2, (_a.lng + _b.lng) / 2);
    centrer(milieu, k > 1 || pres ? Math.min(map.getMaxZoom(), Math.floor((map.getZoom() - Math.log2(k)) / cran) * cran) : undefined);
  }

  // ── Carte et coupe ensemble ──────────
  const FORMES = { deux: "kta-coupe-en-deux", plein: "kta-coupe-en-plein", carte: "kta-coupe-en-carte" };
  function _poserForme() {
    Object.keys(FORMES).forEach(function (f) { _h.ecran.classList.toggle(FORMES[f], _ouverte && _forme === f); });
  }
  // La carte n'est remesurée qu'en entrant dans la carte entière ou en en sortant : la coupe agrandie passe par-dessus.
  function _former(f, geste) {
    if (f === _forme) return;
    const taille = f === "carte" || _forme === "carte";
    if (f === "carte") _avantCarte = _forme;
    _forme = f;
    V.forme(_poserForme, geste);
    if (taille) _h.remesurer();
    if (f !== "plein" && !_voirChoisi()) _montrerLigne(false);
  }
  function _reduire() {
    if (_forme === "carte") _former(_avantCarte, "carte");
    else if (_forme === "plein") _former("deux", "agrandir");
    else _quitterVue();
  }
  function _fermerVue() {
    if (!_ouverte) return;
    _ouverte = false;
    _forme = "deux";
    V.fermer();
    B.fermer();
    [_anneau, _suiveur].forEach(function (m) { if (m) _groupe.removeLayer(m); });
    _anneau = _suiveur = null;
    _poserForme();
  }
  // Retour à la bande : la ligne et ses forages restent sur la carte, la revoir ne redemande rien.
  function _quitterVue() {
    _fermerVue();
    _toutRefaire();
    const b = _h.bande.querySelector('[data-coupe="voir"]');
    if (b) b.focus({ preventScroll: true });
  }
  function _toutRefaire() { _h.refaire(); _h.surPoints(); }
  // 🩸 En capture : l'accueil quitterait son plein écran sous la coupe. Une fenêtre posée au-dessus garde son Échap.
  function _surTouche(e) {
    if (e.key !== "Escape" || !_ouverte || window.ktaFenetre.overlayDessus()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    _reduire();
  }
  // Écran tourné ou redimensionné : l'objet choisi reste en vue.
  function _surTaille() {
    clearTimeout(_taille);
    _taille = setTimeout(function () { if (_ouverte && _forme !== "plein") _voirChoisi(); }, 250);
  }
  function _signe(ll, classe, cote, dessus) {
    return L.marker(ll, { pane: PANE, interactive: false, keyboard: false, zIndexOffset: dessus,
      icon: L.divIcon({ className: classe, iconSize: [cote, cote], html: "<i></i>" }) }).addTo(_groupe);
  }
  function _surRepere(d) {
    const ll = _h.versCarte(_axe().point(d, 0));
    if (_suiveur) _suiveur.setLatLng(ll); else _suiveur = _signe(ll, "kta-coupe-suiveur", 14, 0);
  }
  function _surChoix(o, poser) {
    if (!o) { if (_anneau) { _groupe.removeLayer(_anneau); _anneau = null; } return; }
    const ll = _h.versCarte(o);
    if (_anneau) _anneau.setLatLng(ll); else _anneau = _signe(ll, "kta-coupe-anneau", 40, 10000);
    // Son repère redessiné dans l'anneau : groupé avec d'autres, il n'a pas le sien sur la carte.
    const i = _anneau.getElement().firstElementChild;
    i.className = "kta-soussol-forme";
    i.setAttribute("data-c", o.c);
    if (poser && _forme !== "plein") _voirChoisi();
  }
  // La carte ne vient à l'objet choisi que s'il est hors de vue. → faux sans objet choisi
  function _voirChoisi() {
    if (!_anneau) return false;
    const r = _anneau.getElement().getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, R = _libre();
    if (!R || x < R.x0 + 10 || x > R.x1 - 10 || y < R.y0 + 15 || y > R.y1 - 4) centrer(_anneau.getLatLng());
    return true;
  }
  // Objet touché sur la carte : choisi dans la coupe s'il y est. Touché une seconde fois, il ouvre sa fiche. → pris ou non
  function prendre(o) {
    if (!_ouverte || V.etat().objet === o) return false;
    return V.choisir(o);
  }
  function _majCurseur() { _h.map.getContainer().classList.toggle("kta-coupe-poser", _phase !== "pret"); }
  function _refaire() {
    _annuler();
    _fermerVue();
    Object.keys(_poignees).forEach(function (n) { _groupe.removeLayer(_poignees[n]); });
    _poignees = {}; _a = _b = null; _phase = "A"; _message = "";
    _tracerLigne(); _majCurseur();
    _toutRefaire();
  }

  // ── Bande ──────────
  function bouton() {
    return '<button type="button" class="kta-btn kta-btn-ghost" data-g="coupe" title="' + esc(_t("titre")) + '" aria-label="' + esc(_t("titre")) + '">' + F.ico("m-sol-relief") + " " + esc(_t("bouton")) + "</button>";
  }
  // Où en sont les galeries d'un plan → { texte, geste?, bouton?, ok?, manque? } | null (carte de l'accueil).
  function _etatGaleries() {
    const p = _h.plan;
    if (!p) return null;
    const sols = p.sols();
    if (!sols.length) return { texte: _t(p.multi() ? "gal.sansProfondeur" : "gal.sansProfondeurMono"), geste: "profondeurs", bouton: _t("gal.saisir"), manque: p.multi() ? "profondeur" : "profondeurMono" };
    if (p.pieces(sols[0].niveau) === null) return { texte: _t("gal.sansEchelle"), manque: "echelle" };
    return p.point() ? { ok: true, texte: _t("gal.ok"), geste: "point", bouton: _t("gal.changer") }
      : { texte: _t("gal.sansPoint"), geste: "point", bouton: _t("gal.choisir"), manque: "point" };
  }
  function _galeriesHtml(g) {
    return g ? '<div class="kta-coupe-galeries"><span>' + esc(g.texte) + "</span>" +
      (g.geste ? V.btn(g.geste, esc(g.bouton), "kta-btn-ghost kta-btn-small") : "") + "</div>" : "";
  }
  // Point déjà choisi : le changer est un geste rare, son bouton dit le reste à qui le lit ou le survole.
  function _pointHtml(g) {
    return '<button type="button" class="kta-btn kta-btn-ghost" data-coupe="point" title="' + esc(g.texte) + '" aria-label="' + esc(g.bouton + ". " + g.texte) + '">' + esc(_t("gal.point")) + "</button>";
  }
  function _cle(g) {
    return [g.a.lat, g.a.lon, g.b.lat, g.b.lon].map(function (v) { return v.toFixed(4); }).join();
  }
  // Ce qui part, ou pourquoi rien ne peut partir.
  function _envoiHtml(bloque, dejaVue, g) {
    if (!bloque) return dejaVue ? '<div class="kta-tx-muted kta-soussol-envoi">' + esc(_t("envoiFait")) + "</div>"
      : F.envoi(_t(!_h.plan ? "envoiCourt" : g && g.ok ? "envoiCourtPoint" : "envoiCourtPlan"),
        [_t(g && g.ok ? "envoiPoint" : "envoi", S.DOMAINES), _t(_h.plan ? "envoiCouchesPlan" : "envoiCouches", S.DOMAINES)]);
    return F.ligneMessage(F.texteErreur(bloque)) +
      (bloque === "coupe" ? V.btn("rallumer", esc(F.t("soussol.btn.rallumer")), "kta-btn-primary kta-btn-small") : "");
  }
  // Ce que seule une recherche apporte (carrières, cavités, mouvements ; les forages aussi si leurs couches manquent) et ce qui en
  // manque → { textes, pannes (celles des textes qui disent un échec), nb, html : les manques, avec de quoi chercher }.
  function _recherche() {
    const res = _h.res(), c = _couchesIci(), l = [], erreur = _h.erreur();
    if (_h.attente()) return { textes: [], pannes: [], nb: 0, html: "" };
    const forages = !c || !!c.erreur, noms = function (cle) {
      return S.COUCHES.filter(function (x) { return (forages || x.id !== "forages") && (res.couches[x.id] || {})[cle]; }).map(function (x) { return F.t("soussol.couche." + x.id); }).join(", ");
    };
    const couverte = _couverte(res), pannes = res ? noms("erreur") : "", coupees = res ? noms("tronque") : "", echecs = [];
    if (erreur) echecs.push(F.texteErreur(erreur));
    if (!res) l.push(_t("sol.sansRecherche")); else if (!couverte) l.push(_t("sol.horsZone"));
    if (forages && c && !couverte) l.push(_t(res ? "horsZone" : "sansRecherche"));
    if (pannes) echecs.push(_t("sol.panne", { couches: pannes }));
    if (coupees) l.push(_t("sol.tronque", { couches: coupees }));
    if (res && F.cavitesMuettes(res)) l.push(F.cavitesMuettes(res));
    // Déjà cherché, et la même recherche ne couvrirait pas mieux (ligne en marge d'un plan) : la refaire ne sert à rien.
    const z = _zoneLigne(), utile = !S.raison() && (!res || (couverte ? !!pannes : _couverte({ zone: z })));
    const envoi = utile ? _h.envoi(z) : null;
    const tout = echecs.concat(l);
    return { textes: tout, pannes: echecs, nb: l.length, html: !tout.length ? "" : '<div class="kta-coupe-galeries kta-coupe-manques"><span>' + tout.map(function (x) { return esc(x); }).join("<br>") + "</span>" +
      (utile ? V.btn("chercher", F.ico("search") + " " + esc(_t("chercher")), "kta-btn-ghost kta-btn-small") + F.envoi(envoi.court, envoi.entier) : "") + "</div>" };
  }
  function _ecartHtml() {
    return '<div class="kta-soussol-rayons" role="radiogroup" aria-label="' + esc(_t("ecart")) + '"><span>' + esc(_t("ecart")) + "</span>" +
      C.ECARTS.map(function (e) {
        return '<label><input type="radio" name="kta-coupe-ecart" value="' + e + '"' + (e === _ecart ? " checked" : "") + "><span>" + _m(e) + "</span></label>";
      }).join("") + "</div>";
  }
  // Étapes de la demande, dans l'ordre où elles partent, et leur part de la barre : les couches pèsent presque tout.
  function _etapes() {
    const l = _avance.point ? ["relief", "couches", "point"] : ["relief", "couches"], ici = l.indexOf(_avance.etape), c = _couchesIci();
    return l.map(function (nom, i) {
      return { texte: _t("etape." + nom), etat: i > ici ? "attend" : i === ici ? "cours" : nom === "couches" && c && c.erreur ? "panne" : "fait",
        note: i === ici && _avance.lent ? _t("attenteLente") : nom === "couches" && _avance.recus ? _t("attenteRecus", { n: F.nb(_avance.recus) }) : "" };
    });
  }
  function _part() { return _avance.etape === "relief" ? 0.04 : _avance.etape === "point" ? 0.96 : 0.12 + 0.84 * _avance.part; }
  function _avancer(plus) {
    Object.assign(_avance, { lent: false }, plus);
    clearTimeout(_guetLent);
    if (!_avance.lent) _guetLent = setTimeout(function () { if (_ctrl && _h) _avancer({ lent: true }); }, LENT_MS);
    F.avancer(_h.bande, _part(), _etapes());
  }
  function _corpsPret() {
    const res = _h.res(), long = _longueur(), court = long < C.LONG_MIN, g = _etatGaleries();
    // Une ligne déjà demandée se revoit sans réseau ; le point du sol changé depuis, lui, repartirait.
    const c = _couchesIci(), dejaVue = !!_profil && _profil.cle === _cle(_gps()) && !!c && !c.erreur && (!g || !g.ok || (_solConnu() && !_sol.erreur));
    const bloque = dejaVue ? null : S.raison();
    return '<div><b class="kta-coupe-longueur">' + esc(_t("ligne", { m: _m(long) })) + "</b>" +
        (!_ctrl && (res || c) ? " · " + esc(_t("compte", { n: F.nb(_proches().forages.length), m: _m(_ecart) })) +
          (_resRecu() ? ' <span class="kta-soussol-date">· ' + esc(F.dateRecue(res, !!_h.garde())) + "</span>" : "") : "") + "</div>" +
      (court ? F.ligneMessage(_t("tropCourte", { m: _m(C.LONG_MIN) })) : "") +
      (_ctrl ? F.progression(_t("attente"), _part(), _etapes()) : "") + _ecartHtml() +
      '<div class="kta-coupe-actions">' + V.btn("voir", F.ico("m-sol-relief") + " " + esc(_t("voir")), "kta-btn-primary", court || !!bloque || !!_ctrl) +
        V.btn("refaire", esc(_t("refaire")), "kta-btn-ghost") + (g && g.ok ? _pointHtml(g) : "") + "</div>" +
      _envoiHtml(bloque, dejaVue, g) + (g && g.ok ? "" : _galeriesHtml(g)) + (c && c.erreur ? _recherche().html : "");
  }
  function _resRecu() { const res = _h.res(); return F.reussie(res) ? res : null; }
  function _avertHtml() { return F.ligneAvertissement(_resRecu(), !!_h.garde()); }
  // Remplit la bande de la carte : la coupe si elle est ouverte, sinon la ligne à préparer.
  function remplir(bande) {
    _poserForme();
    if (_ouverte) { _montrer(bande); return; }
    bande.innerHTML = F.tete("m-sol-relief", _t("titre"), _avertHtml(),
      F.boutonReplier(_h.replie()) + '<button type="button" class="kta-panneau-close" data-coupe="fermer" aria-label="' + esc(_t("fermer")) + '">✕</button>') +
      '<div class="kta-soussol-messages kta-coupe-messages" role="status">' + (_phase === "pret" ? (_message ? F.ligneMessage(_message) : "")
        : '<div class="kta-coupe-consigne">' + esc(_t("poser" + _phase)) + "</div>") + "</div>" +
      (_phase === "pret" ? _corpsPret() : _phase === "point" ? V.btn("annulerPoint", esc(_t("annuler")), "kta-btn-ghost kta-btn-small") : "");
  }
  function _surBande(e) {
    const b = e.target.closest("[data-coupe]");
    if (b && !b.disabled) _geste(b.getAttribute("data-coupe"));
  }
  function _changerPhase(p) { _fermerVue(); _phase = p; _message = ""; _majCurseur(); _h.refaire(); }
  function _geste(quoi) {
    if (quoi === "fermer") { const h = _h; arreter(); h.refaire(); h.surPoints(); }
    else if (quoi === "voir") _voir();
    else if (quoi === "refaire") _refaire();
    else if (quoi === "rallumer") S.definirAutorise(true);
    else if (quoi === "chercher") _h.chercher(_zoneLigne());
    else if (quoi === "bloc") B.ouvrir(_hoteBloc());
    else if (quoi === "point") { _annuler(); _changerPhase("point"); }
    else if (quoi === "annulerPoint") _changerPhase("pret");
    else if (quoi === "profondeurs") {
      const h = _h;
      window.ProfondeurNiveaux.ouvrirSaisie({ apres: function () { if (_h === h) profondeursChangees(); } });
    }
    else if (quoi === "quitter") _quitterVue();
    else if (quoi === "agrandir") _former("plein", "reduire");
    else if (quoi === "reduire" || quoi === "retour") _reduire();
    else if (quoi === "carte") _former("carte", "retour");
    else if (quoi === "fiche") {
      const o = V.etat().objet;
      if (_forme === "plein") _former("carte", "retour");   // la fiche s'ouvre sur la carte
      _h.fiche(o);
    }
  }
  function _surEcart(e) {
    if (e.target.name !== "kta-coupe-ecart") return;
    _ecart = Number(e.target.value);
    _tracerLigne();
    _toutRefaire();
  }

  // ── Demande ──────────
  function _annuler() { if (_ctrl) { _ctrl.abort(); _ctrl = null; } }
  function _cleSol() { const p = _h.versGps(_h.plan.point()); return p.lat.toFixed(4) + "," + p.lon.toFixed(4); }
  // Altitude au point choisi, dans le relief de la ligne : l'épaisseur de terrain compare les deux. ⚠️ LiDAR HD absent à ce point
  // seulement, ou dans le bloc 3D (`auRge`) : la ligne se redemande au RGE ALTI, jamais deux reliefs. → { z, profil? (celui qui remplace la ligne) }
  async function _memeRelief(g, p, signal, auRge) {
    const lire = function (source) { return S.altitude(p.lat, p.lon, signal, 4, source); };
    if (!auRge) {
      const r = await lire(_profil.source);
      if (r.z !== null || _profil.source === "rge") return r;
    }
    const q = await lire("rge");
    return q.z === null ? q : { z: q.z, profil: await S.profil(g.a, g.b, signal, "rge") };
  }
  async function _voir() {
    const g = _gps(), h = _h;
    if (!g || _ctrl || C.axe(g.a, g.b).L < C.LONG_MIN) return;
    const ctrl = _ctrl = new AbortController(), cle = _cle(g), gal = _etatGaleries(), avecSol = !!gal && !!gal.ok;
    _message = "";
    _avance = { etape: "relief", point: avecSol && (!_solConnu() || !!_sol.erreur), recus: 0, part: 0 };
    h.map.closePopup();
    h.refaire();
    _avancer({});
    try {
      // Relief d'abord : sans lui il n'y a pas de coupe, et les couches pèsent bien plus.
      if (!_profil || _profil.cle !== cle) {
        const r = await S.profil(g.a, g.b, ctrl.signal);
        if (_ctrl !== ctrl) return;
        _profil = Object.assign(r, { cle: cle, date: new Date().toISOString() });
        h.surAltitude();
      }
      _avancer({ etape: "couches" });
      if ((!_couchesIci() || _couches.erreur) && _profil.l.some(function (x) { return x.z !== null; })) {
        const r = await S.couches(_rects(), ctrl.signal, function (n, part) { if (_ctrl === ctrl) _avancer({ recus: n, part: part }); });
        if (_ctrl !== ctrl) return;
        _couches = Object.assign(r, { cle: cle });
      }
      if (avecSol && (!_solConnu() || _sol.erreur)) {
        _avancer({ etape: "point" });
        const p = h.versGps(h.plan.point()), k = _cleSol();
        // Le relief est là : ce point en panne, la coupe s'ouvre quand même, sans galeries, et le dit.
        const r = await _memeRelief(g, p, ctrl.signal).catch(function (x) { return { z: null, erreur: x.code || "reseau" }; });
        if (_ctrl !== ctrl) return;
        if (r.profil) _profil = Object.assign(r.profil, { cle: cle, date: new Date().toISOString() });
        _sol = { cle: k, source: _profil.source, z: r.z, erreur: r.erreur };
      }
      _ctrl = null;
      if (_profil.l.every(function (x) { return x.z === null; })) _message = _t("solInconnu");
      else { _ouverte = true; _forme = "deux"; }
    } catch (x) {
      if (_ctrl !== ctrl) return;
      _ctrl = null;
      _message = F.texteErreur(x.code === "annule" ? S.raison() || "annule" : x.code || "reseau");
      if (!x.code) console.warn("[Coupe] demande :", x);
    }
    if (_h !== h) return;
    _toutRefaire();
    if (_ouverte) _apresBande(function () { if (_ouverte) _montrerLigne(true); });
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
  // Altitude du sol au point choisi, déjà demandée, dans le relief de la ligne ?
  function _solConnu() { return !!_sol && !!_profil && _sol.cle === _cleSol() && _sol.source === _profil.source; }
  function _niveaux(x, a, b) {
    const plan = _h.plan, p0 = plan.px(a || _a), p1 = plan.px(b || _b);
    return C.niveaux(plan.sols().map(function (n, i) {
      return { niveau: n.niveau, rang: i, sol: n.sol, hauteur: window.getNiveauVertical(n.niveau).hauteurM,
        segments: C.intervalles(plan.pieces(n.niveau), p0, p1, x.L) };
    }), _sol.z, x.profil);
  }
  // Ce que la coupe ne montre pas des couches du BRGM, ou en écarte.
  function _notesCouches(K) {
    const c = _couchesIci(), notes = [], n = Object.keys(K.exclus).length, sansFond = K.decrits ? "couches.nonReliees" : "couches.aucune";
    if (!c || c.erreur) notes.push(!c ? _t("couches.erreur") : c.erreur === "csp" ? _t("couches.csp", S.DOMAINES) : _t("couches.erreur") + " " + F.texteErreur(c.erreur));
    else if (c.tronque) notes.push(_t("couches.tronque"));
    if (c && !K.fond && !c.erreur) notes.push(_t(sansFond));
    if (K.fond && n) notes.push(_t("couches.exclus", { n: F.nb(n) }));
    return notes;
  }
  // Calques de la coupe : les forages toujours, les autres dès qu'une recherche les a apportés ; comptés autour de la ligne.
  function _pucesHtml(x) {
    const res = _h.res(), c = _couchesIci(), attente = _h.attente();
    return '<div class="kta-soussol-puces">' + F.puces(_h.coches(), function (id) {
      if (id === "forages") return { n: x.forages.length, tronque: !!c && c.tronque, erreur: c && !c.erreur ? null : c && c.erreur };
      const e = !attente && res && res.couches[id];
      return e ? { n: x.points.filter(function (p) { return p.o.c === id; }).length, tronque: e.tronque, erreur: e.erreur } : null;
    }, res || attente ? null : ["forages"]) + "</div>";
  }
  // Entre le dessin et les onglets, sans rien ouvrir : la recherche en cours, sinon ce qui a échoué et pourquoi rien ne peut partir.
  // `attend` : il reste quelque chose à demander ; sans cela, être hors ligne n'empêche rien.
  function _etatHtml(pannes, attend) {
    if (_h.attente()) return _h.progression();
    const bloque = S.raison(), l = pannes.concat(bloque && (attend || pannes.length) && pannes.indexOf(F.texteErreur(bloque)) < 0 ? F.texteErreur(bloque) : []);
    return l.map(function (x) { return F.ligneMessage(x); }).join("");
  }
  // La coupe à l'écran → { D, o } (sousSolCoupeVue.js).
  function _contenu() {
    const x = _calcul(), plan = _h.plan, res = _h.res(), c = _couchesIci(), coches = _h.coches(), gal = _etatGaleries(), r = _recherche();
    const sol = !!gal && !!gal.ok && _solConnu(), notes = _notesCouches(x.K);
    if (sol && _sol.z === null) notes.push(_sol.erreur ? _t("gal.solErreur") + " " + F.texteErreur(_sol.erreur) : _t("gal.solInconnu"));
    const bloc = B.panneau(_hoteBloc()), pannes = r.pannes.concat(c && c.erreur ? notes[0] : [], sol && _sol.erreur ? notes[notes.length - 1] : []);
    return { D: { L: x.L, profil: x.profil, forages: coches.forages ? x.forages : [], points: x.points.filter(function (p) { return coches[p.o.c]; }),
      niveaux: sol && _sol.z !== null ? _niveaux(x) : [], fond: x.K.fond, exclus: x.K.exclus }, o: {
      ecart: _ecart, multi: !!plan && plan.multi(), plan: !!plan, notes: notes, auSol: r.textes, cherche: coches.forages && (!!res || (!!c && !c.erreur)),
      relief: _profil.source, dateIgn: _profil.date, dateBrgm: c && c.forages.length ? c.date : res ? res.date : "", dateSol: res ? res.date : "",
      etat: _etatHtml(pannes, r.nb > 0 || bloc.attend), pannes: pannes, nbManques: r.nb, recu: _resRecu() ? F.dateRecue(res, !!_h.garde()) : "",
      puces: _pucesHtml(x), ecarts: _ecartHtml(), manques: r.html, galeries: gal && !gal.ok ? _galeriesHtml(gal) : "", point: gal && gal.ok ? _galeriesHtml(gal) : "", avert: _avertHtml(),
      // Ce qui manque au bloc est déjà demandé par les galeries, ou ne s'applique pas à la carte de l'accueil : dit dans Infos.
      bloc: { bouton: bloc.bouton, note: gal && !(gal.ok || bloc.bouton) ? "" : plan ? bloc.note : "", infos: bloc.bouton || (gal && gal.ok) ? "" : bloc.note }, surRepere: _surRepere, surChoix: _surChoix
    } };
  }
  function _montrer(bande) { const x = _contenu(); V.montrer(bande, x.D, x.o); }

  // ── Bloc de terrain (sousSolBloc.js) ──────────
  let _reseau = null;           // { a, b, par: Map(pièces ou objets du plan → les mêmes dans le repère de la ligne) }
  function _surLigne(X, l, f) {
    if (!_reseau || _reseau.a !== _a || _reseau.b !== _b) _reseau = { a: _a, b: _b, par: new WeakMap() };
    const plan = _h.plan, vers = function (pts) { return pts.map(function (p) { const q = X.projeter(plan.gps(p[0], p[1])); return [q.d, q.e]; }); };
    if (!_reseau.par.has(l)) _reseau.par.set(l, l.map(function (x) { return f(x, vers); }));
    return _reseau.par.get(l);
  }
  function _piecesLigne(X, niveau) { return _surLigne(X, _h.plan.pieces(niveau), function (pts, vers) { return vers(pts); }); }
  function _objetsLigne(X, niveau) { return _surLigne(X, _h.plan.objets(niveau), function (o, vers) { return Object.assign({}, o, { anneaux: o.anneaux.map(vers) }); }); }
  // Galeries hors des salles à piliers → { pieces, objets : par objet du niveau, son centre est-il dans l'une d'elles ? }.
  function _tubesLigne(X, niveau) {
    const t = _h.plan.tubes(niveau);
    return { pieces: _surLigne(X, t.pieces, function (pts, vers) { return vers(pts); }), objets: _h.plan.objets(niveau).map(function (o) {
      const pts = o.anneaux[0], n = pts.length, c = pts.reduce(function (a, p) { return [a[0] + p[0] / n, a[1] + p[1] / n]; }, [0, 0]);
      return t.dedans(c[0], c[1]);
    }) };
  }
  function _manqueBloc() {
    const g = _etatGaleries();
    if (!g) return "plan";
    if (!g.ok) return g.manque;
    if (!_solConnu() || _sol.z === null) return "sol";
    return _h.plan.sols().some(function (n) { return _h.plan.pieces(n.niveau).length || _h.plan.objets(n.niveau).length; }) ? null : "galeries";
  }
  // Tous les forages reçus, dans le repère de la ligne ; aucun si leur calque est masqué.
  function _foragesBloc(X) {
    if (!_h.coches().forages) return [];
    return _tousForages().filter(function (o) { return o.c === "forages"; }).map(function (o) {
      const p = X.projeter(o), passes = o.passes && o.passes.length ? o.passes : null;
      return { o: o, d: p.d, e: p.e, prof: o.prof > 0 ? o.prof : null, sol: Number.isFinite(o.sol) ? o.sol : null, passes: passes,
        rangs: passes && passes.map(function (x) { return G.rang(x.code); }) };
    });
  }
  // La coupe `e` mètres à côté de la ligne, sur le relief déjà reçu du bloc ; `entier` : couches supposées comprises. À 0, celle de l'écran.
  function _coupeA(base, X, e, profil, entier) {
    const x = { D: base.D, o: base.o }, c = _couchesIci(), coches = _h.coches();
    if (e) {
      const g = { a: X.point(0, e), b: X.point(X.L, e) }, l = _tousForages(), pr = profil(), f = C.forages(l, g.a, g.b, _ecart);
      const q = c ? _couchesDeLaCoupe(g, pr, f, c.forages) : { fond: null, exclus: {} }, vers = function (p) { return L.latLng(_h.versCarte(p)); };
      x.D = { L: X.L, profil: pr, forages: coches.forages ? f : [], points: C.auSol(l, g.a, g.b, _ecart).filter(function (p) { return coches[p.o.c]; }),
        niveaux: _niveaux({ L: X.L, profil: pr }, vers(g.a), vers(g.b)), fond: entier ? q.fond : null, exclus: q.exclus };
    }
    return Object.assign({ D: x.D }, V.textes(x.D, x.o));
  }
  function _hoteBloc() {
    const h = _h, X = _axe(), g = _gps(), manque = _manqueBloc();
    let base = null, lu = null;       // la coupe à l'écran, relue quand le relief change
    return { cle: _cle(g), X: X, manque: manque,
      get relief() { return _profil.source; },
      get ecart() { return _ecart; },
      dateIgn: function () { return _profil.date; },
      niveaux: function () { return _niveaux(_calcul()); },
      pieces: function (n) { return _piecesLigne(X, n); },
      objets: function (n) { return _objetsLigne(X, n); },
      tubes: function (n) { return _tubesLigne(X, n); },
      forages: function () { return _foragesBloc(X); },
      // Couches demandées et pas (ou mal) reçues ; un calque masqué est un choix, pas un manque.
      foragesManquent: function () { const c = _couchesIci(); return h.coches().forages && (!c || !!c.erreur); },
      nom: function (n) { const s = h.plan.multi() ? _t("niveau", { n: (n > 0 ? "+" : "") + n }) : _t("galeries"); return s.charAt(0).toUpperCase() + s.slice(1); },
      coupe: function (e, profil, entier) {
        if (lu !== _profil) { lu = _profil; base = _contenu(); }
        return _coupeA(base, X, e, profil, entier);
      },
      // Demande la ligne et le point choisi au RGE ALTI ; la coupe ne change qu'à l'appel de la fonction rendue.
      auRge: async function (signal) {
        const k = _cleSol(), r = await _memeRelief(g, h.versGps(h.plan.point()), signal, true);
        if (r.z === null) throw Object.assign(new Error("[Coupe] altitude inconnue au point choisi"), { code: "reponse" });
        return function () {
          _profil = Object.assign(r.profil, { cle: _cle(g), date: new Date().toISOString() });
          _sol = { cle: k, source: "rge", z: r.z };
          _toutRefaire();
        };
      }
    };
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
    window.addEventListener("keydown", _surTouche, true);
    window.addEventListener("resize", _surTaille);
    hote.map.closePopup();
    _majCurseur();
    hote.refaire();
  }
  // Ne redessine ni la bande ni les repères : l'appelant reprend les siens.
  function arreter() {
    if (!_h) return;
    _annuler();
    _fermerVue();
    clearTimeout(_taille);
    const h = _h, c = h.map.getContainer();
    c.classList.remove("kta-coupe-poser");
    c.removeEventListener("pointerdown", _surAppui, true);
    c.removeEventListener("click", _surToucher, true);
    c.removeEventListener("dblclick", _surDouble, true);
    h.bande.removeEventListener("click", _surBande);
    h.bande.removeEventListener("change", _surEcart);
    window.removeEventListener("keydown", _surTouche, true);
    window.removeEventListener("resize", _surTaille);
    B.oublier();
    _groupe.remove();
    _traits.svg.remove();
    _h = _phase = _a = _b = _groupe = _traits = _repere = _profil = _sol = _couches = _appui = _calc = _reseau = null;
    _poignees = {}; _message = "";
  }
  // Calage du plan modifié : la ligne garde sa place sur l'image, sa place au sol change.
  function calageChange() {
    if (!_h) return;
    _annuler();
    _fermerVue();
    _profil = _sol = _couches = _reseau = null;
    B.oublier();
    _tracerLigne();
  }

  // Profondeurs ou point changés : repère et niveaux relus, la ligne reste. Point dont l'altitude n'a pas été demandée : retour à la
  // bande, qui dit ce qui partirait.
  function profondeursChangees() {
    if (!_h) return;
    _annuler();
    _majRepere();
    const g = _etatGaleries();
    if (_ouverte && g && g.ok && !_solConnu()) _fermerVue();
    _toutRefaire();
  }

  window.KtaSousSolCoupe = {
    demarrer: demarrer, arreter: arreter, actif: function () { return !!_h; }, ouverte: function () { return _ouverte; }, remplir: remplir, bouton: bouton,
    grouper: grouper, prendre: prendre, centrer: centrer, calageChange: calageChange, profondeursChangees: profondeursChangees,
    // Reçu pour la ligne en place : ce qu'une fiche et le crédit de la carte en citent → { date } | null.
    recu: function () { const c = _h && _lue() ? _couchesIci() : null; return c && c.forages.length ? { date: c.date } : null; },
    // Lecture pour le harnais : jamais une voie d'écriture.
    etat: function () {
      return { phase: _phase, a: _a, b: _b, L: _h ? _longueur() : 0, ecart: _ecart, forages: _h && _b ? _proches().forages.length : 0, attente: !!_ctrl,
        ouverte: _ouverte, forme: _forme, couches: _h && _couchesIci() ? { n: _couches.forages.length, erreur: _couches.erreur, tronque: _couches.tronque } : null };
    }
  };
})();
