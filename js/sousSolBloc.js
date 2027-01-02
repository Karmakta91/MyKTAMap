/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolBloc.js — « Bloc de terrain » (outil Sous-sol) : le terrain en 3D ouvert le long de la ligne A-B d'une coupe, galeries, structures et zones dessous.
//   Bouton et ce qui part (dans la coupe), demande du relief, fenêtre, étiquettes, et sous la scène trois onglets : Coupe A → B, Apparence, Infos.
// Expose window.KtaSousSolBloc : panneau(h), ouvrir(h), fermer(), oublier(), ouvert(), etat().
//   h (sousSolCoupe.js > _hoteBloc) = { cle, X (axe de la ligne), manque : clé de ce qui empêche le bloc | null, relief : source de la coupe,
//   niveaux() → [{ niveau, rang, zSol, zPlafond }], pieces(niveau) → [[[d, e]…]…], objets(niveau) (structures et zones, sousSolPlan.js, anneaux
//   en [d, e]), tubes(niveau) → { pieces, objets } (hors des salles à piliers), auRge(signal) → Promise(appliquer), forages() → [{ o, d, e,
//   prof, passes, rangs, sol }], foragesManquent() (BRGM en panne), ecart (m), coupe(e, profil(), entier) → { D, T, fond }, nom(niveau), dateIgn() }.
// ⚠️ contrat (décision produit) : un seul relief à l'écran. Le bloc prend celui de la coupe ; si le LiDAR HD manque quelque part dans le
//   bloc, bloc ET coupe passent au RGE ALTI, et c'est dit. La coupe 2D reste sous le bloc.
// ⚠️ contrat (décision produit) : la scène garde sa taille quand on règle, les onglets ont une hauteur fixe et défilent chez eux ; seul le
//   chevron les replie.
// ⚠️ contrat : niveaux à plat, épaisseurs approximatives, aucune couche en volume : l'écran le dit en permanence.
// 🔒 Ce qui part (KtaSousSol.relief, .photo) est écrit sous le bouton avant le geste ; la photo ne part qu'à son propre bouton.
// ⚠️ Consultation seule : rien dans la session, les exports, l'itinéraire ni la vue 3D du plan.
// Doc : docs/architecture/vue-osm.md (Outil Sous-sol, Bloc de terrain) · checkup : scripts/smoke/checkup-bloc-terrain.js.

(function () {
  "use strict";

  const S = window.KtaSousSol, F = window.KtaSousSolFiches, K = window.KtaBlocCalcul, B = window.KtaBlocScene, D2 = window.KtaCoupeDessin, V = window.KtaCoupeVue,
    G = window.KtaCouches;
  if (!S || !F || !K || !B || !D2 || !V || !G) return;

  const URL_THREE = "lib/three/three.module.js";      // celui de la vue 3D : un seul fichier, une seule copie en mémoire
  const MO_RELIEF = 4;
  const FORAGES_MAX = 150, NOMS_MAX = 8;
  const ECART_ALTITUDE_M = 12;      // altitude du BRGM plus loin du relief : le forage est posé sur le relief (même règle que la coupe)
  const HAUTEURS_MAX = 5;
  const DEPART = { transparence: 35, hauteurs: 2 };      // décision produit : le bloc s'ouvre entier, réseau lisible au travers
  const PHOTO_PX = 2048;            // grand côté de la photo drapée
  const LENT_MS = 8000;             // rien reçu depuis : l'écran dit que la réponse tarde

  let _vue = null;
  let _recu = null;                 // { cle, G, source, date } : relief du dernier bloc, réduit à sa grille
  let _cadre = null;                // { cle, pieces, c } : terrain à montrer pour cette ligne et ce réseau
  let _import = null;
  let _replie = false;              // onglets repliés : retenu tant que la page est ouverte

  const esc = function (s) { return window.ktaEsc(s); };
  const _t = function (cle, p) { return F.t("coupeterrain.bloc." + cle, p); };
  const _tc = function (cle, p) { return F.t("coupeterrain." + cle, p); };
  const _m = function (v) { return window.formatDistance(v, 0); };

  function _three() {
    if (!_import) _import = import(new URL(URL_THREE, document.baseURI).href).catch(function (x) { _import = null; throw x; });
    return _import;
  }

  // ── Terrain à montrer, et ce qui part ──────────
  function _preparer(h) {
    const pieces = h.niveaux().map(function (n) { return { niveau: n.niveau, l: h.pieces(n.niveau), o: h.objets(n.niveau) }; });
    if (_cadre && _cadre.ligne === h.cle && _cadre.pieces.length === pieces.length && pieces.every(function (p, i) { return p.l === _cadre.pieces[i].l && p.o === _cadre.pieces[i].o; })) return _cadre;
    const tout = [];
    pieces.forEach(function (p) { p.l.forEach(function (x) { tout.push(x); }); p.o.forEach(function (x) { x.anneaux.forEach(function (a) { tout.push(a); }); }); });
    const c = K.cadre(h.X.L, tout);
    _cadre = { ligne: h.cle, pieces: pieces, c: c, cle: h.cle + "|" + [c.d0, c.d1, c.e0, c.e1].map(Math.round).join() };
    return _cadre;
  }
  function _dejaRecu(h) { return !!_recu && _recu.cle === _preparer(h).cle && _recu.source === h.relief; }
  // Dans la coupe → { bouton, note : ce qu'il envoie, ou ce qui manque, attend : il reste quelque chose à demander }.
  function panneau(h) {
    if (h.manque) return { bouton: "", attend: false, note: '<p class="kta-bloc-manque kta-tx-muted">' + F.ico("box") + " <span>" + esc(_t("manque." + h.manque)) + "</span></p>" };
    const deja = _dejaRecu(h), bloque = deja ? null : S.raison();
    let note = bloque ? "" : '<p class="kta-soussol-aide">' + esc(_t("envoiFait")) + "</p>";
    if (!deja && !bloque) {
      const e = S.zoneAutour(K.rectangle(h.X, _preparer(h).c)).emprise, lat = (e.sud + e.nord) / 2;
      const km = function (a, b) { return window.formatDistance(S.distanceM(a, b), 1); };
      const p = { ign: S.DOMAINES.ign, mo: MO_RELIEF, largeur: km({ lat: lat, lon: e.ouest }, { lat: lat, lon: e.est }), hauteur: km({ lat: e.sud, lon: e.ouest }, { lat: e.nord, lon: e.ouest }) };
      note = F.envoi(_t("envoiCourt", p), _t("envoi", p));
    }
    return { bouton: V.btn("bloc", F.ico("box") + " " + esc(_t("voir")), "kta-btn-primary", !!bloque), attend: !deja, note: note };
  }

  // ── Fenêtre ──────────
  function _curseur(nom, min, max, pas, val) {
    return '<label class="kta-bloc-curseur"><span>' + esc(_t(nom)) + '</span><input type="range" name="kta-bloc-' + nom + '" min="' + min + '" max="' + max + '" step="' + pas + '" value="' + val +
      '"><output></output></label>';
  }
  function _html() {
    return '<div class="kta-bloc-scene">' +
        '<div class="kta-bloc-etiquettes"></div><ul class="kta-bloc-legende"></ul>' +
        '<p class="kta-bloc-reserve">' + esc(_t("plat")) + "<br>" + esc(_t("reserve")) + "</p>" +
        '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small kta-bloc-recadrer" data-bloc="recadrer" title="' + esc(_t("recadrer")) + '" aria-label="' + esc(_t("recadrer")) + '" hidden>' + F.ico("rotate-ccw") + "</button>" +
        '<div class="kta-bloc-attente" role="status"></div><div class="kta-bloc-etat" role="status"></div></div>' +
      '<div class="kta-bloc-bas" hidden></div>';
  }
  function _pasCoupe(c) { return Math.max(1, Math.round((c.e1 - c.e0) / 200)); }
  // Curseur au minimum : rien n'est retiré. La coupe 2D reste alors celle de la ligne, pas celle du bord du bloc.
  function _entier(v, x) { return x <= v.G.c.e0 + _pasCoupe(v.G.c); }
  function _tranche2d(v) { return _entier(v, v.e) ? 0 : v.e; }
  function _ongletsHtml(v) {
    const c = v.G.c, pas = _pasCoupe(c), borne = function (x) { return Math.trunc(x / pas) * pas; };
    return F.onglets("kta-bloc", _t("titre"), [
      { id: "coupe", texte: _tc("titreAB"), html: '<div class="kta-bloc-barre"><span class="kta-bloc-compte kta-tx-muted" role="status"></span>' +
          '<label class="kta-bloc-ouvrir"><input type="checkbox" name="kta-bloc-ouvrir" checked><span>' + esc(_t("ouvrirCoupe")) + "</span></label></div>" +
          '<canvas class="kta-bloc-coupe" role="img"></canvas>' + _curseur("coupe", borne(c.e0), borne(c.e1), pas, v.e) },
      { id: "apparence", texte: _t("onglet.apparence"), html: '<div class="kta-bloc-curseurs">' + _curseur("transparence", 0, 90, 5, DEPART.transparence) + _curseur("hauteurs", 1, HAUTEURS_MAX, 0.5, DEPART.hauteurs) + "</div>" +
          '<div class="kta-bloc-boutons"><button type="button" class="kta-btn kta-btn-ghost kta-bloc-bascule" data-bloc="photo" aria-pressed="false">' + F.ico("satellite") + " " + esc(_t("photoPoids")) + "</button>" +
          '<div class="kta-bloc-photo-envoi">' + F.envoi(_t("photoCourt"), _t("photoEnvoi", S.DOMAINES)) + "</div></div>" },
      { id: "infos", texte: _tc("onglet.infos"), nb: v.notes.length, html: '<div class="kta-bloc-notes"></div>' }
    ], v.onglet) + '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small kta-bloc-chevron" data-bloc="replier"></button>' +
      '<p class="kta-bloc-credit">' + F.creditHtml(true) + "</p>";
  }
  function _q(v, sel) { return v.fen.corps.querySelector(sel); }
  // Message par-dessus la scène ; `geste` : bouton proposé.
  function _dire(v, texte, geste, erreur) {
    const e = _q(v, ".kta-bloc-etat");
    e.removeAttribute("aria-busy");
    e.innerHTML = texte ? '<div class="' + (erreur ? "kta-tx-warn" : "") + '">' + esc(texte) + "</div>" +
      (geste ? '<button type="button" class="kta-btn kta-btn-primary" data-bloc="' + geste + '">' + esc(_t(geste)) + "</button>" : "") : "";
  }

  function _mo(octets) { return F.nb(Math.round(octets / 1e5) / 10); }
  // Attente dans `boite` (sousSolFiches.js > progression) → suivre(part, étapes) ; suivre.fin() quand elle s'arrête.
  function _attendre(v, boite, titre) {
    let nb = 0, guet = 0;
    boite.setAttribute("aria-busy", "true");      // sinon chaque morceau reçu serait lu à voix haute
    const poser = function (part, etapes) {
      if (etapes.length === nb) F.avancer(boite, part, etapes); else boite.innerHTML = F.progression(titre, part, etapes);
      nb = etapes.length;
    };
    const suivre = function (part, etapes) {
      clearTimeout(guet);
      poser(part, etapes);
      guet = setTimeout(function () {
        poser(part, etapes.map(function (x) { return x.etat === "cours" ? Object.assign({}, x, { note: _tc("attenteLente") }) : x; }));
      }, LENT_MS);
    };
    suivre.fin = function () { clearTimeout(guet); boite.removeAttribute("aria-busy"); };
    v.ctrl.signal.addEventListener("abort", suivre.fin, { once: true });
    return suivre;
  }
  // Étapes du bloc : son relief, le même au RGE ALTI si le LiDAR HD manque, puis la scène. Seul le relief pèse sur la barre.
  function _suivreRelief(v, depart) {
    const suivre = _attendre(v, _q(v, ".kta-bloc-etat"), _t("attente"));
    let rge = false;
    const dire = function (part, note) {
      const fini = part >= 1, l = [{ texte: _t("etape.relief"), etat: rge || fini ? "fait" : "cours", note: rge ? _t("etape.lidarManque") : note }];
      if (rge) l.push({ texte: _t("etape.rge"), etat: fini ? "fait" : "cours", note: note });
      l.push({ texte: _t("etape.scene"), etat: fini ? "cours" : "attend", note: "" });
      suivre(fini ? 0.95 : 0.9 * (rge ? 0.5 + part / 2 : part), l);
    };
    return { recu: function (source, n, total) { rge = source !== depart; dire(Math.min(0.99, n / total), n ? _t("etape.recus", { n: _mo(n), total: _mo(total) }) : ""); },
      scene: function () { dire(1, ""); }, fin: suivre.fin };
  }

  async function ouvrir(h) {
    if (_vue || h.manque) return;
    const bloque = _dejaRecu(h) ? null : S.raison();
    if (bloque) { F.toast(F.texteErreur(bloque), "warn"); return; }
    const v = _vue = { h: h, ctrl: new AbortController(), scene: null, G: null, e: 0, etiquettes: [], bulle: null, photo: null, notes: [], obs: null, image2d: 0, onglet: "coupe", hauts: {} };
    v.fen = window.ktaFenetre({ titre: _t("titre"), icone: "box", classe: "kta-bloc-overlay", classeBoite: "kta-bloc-boite", classeCorps: "kta-bloc-corps", corps: _html(),
      label: "Bloc de terrain", onClose: function () { _liberer(v); } });
    v.fen.on(v.fen.corps, "click", function (e) { const b = e.target.closest("[data-bloc]"); if (b && !b.disabled) _geste(v, b.getAttribute("data-bloc")); });
    v.fen.on(v.fen.corps, "input", function (e) { _regler(v, e.target, false); });
    v.fen.on(v.fen.corps, "change", function (e) { _regler(v, e.target, true); });
    F.brancherOnglets(v.fen.corps, function (id) { _ouvrirOnglet(v, id); });
    await _charger(v);
  }
  async function _charger(v) {
    const h = v.h, ici = function () { return _vue === v; };
    let etape = "relief";
    const suivi = _suivreRelief(v, h.relief);
    try {
      const three = _three();
      three.catch(function () { /* dite plus bas, par le même await */ });
      if (_dejaRecu(h)) v.G = _recu.G;
      else {
        const p = _preparer(h), depart = h.relief;
        let g = null;
        const r = await S.relief(K.rectangle(h.X, p.c), v.ctrl.signal, depart === "rge" ? "rge" : undefined, function (x) { g = K.grille(h.X, p.c, x, S.altiRecue); return g.trous === 0; },
          function (source, n, total) { if (ici()) suivi.recu(source, n, total); });
        if (!ici()) return;
        if (r.source === "rge") g = K.grille(h.X, p.c, r, S.altiRecue);
        if (g.trous === 1) { _dire(v, _t("solInconnu"), null, true); return; }
        // ⚠️ La coupe change de relief avec le bloc, en une fois : si l'un des deux manque, rien ne change.
        if (r.source !== depart) {
          const appliquer = await h.auRge(v.ctrl.signal);
          if (!ici()) return;
          appliquer();
        }
        v.G = g;
        _recu = { cle: p.cle, G: g, source: r.source, date: new Date().toISOString() };
        v.passeAuRge = r.source !== depart;
      }
      etape = "three";
      suivi.scene();
      v.THREE = await three;
      if (!ici()) return;
      etape = "scene";
      _rassembler(v);
      _monterScene(v);
      _remplir(v);
    } catch (x) {
      if (!ici()) return;
      if (!x.code || typeof x.code !== "string") console.warn("[Bloc] " + etape + " :", x);
      _dire(v, etape === "scene" ? _t("sansWebgl") : etape === "three" ? _t("echec") : x.code === "annule" ? F.texteErreur(S.raison() || "annule") : _t("echec") + " " + F.texteErreur(x.code || "reseau"),
        etape === "scene" ? null : "reessayer", true);
    } finally { suivi.fin(); }
  }
  // Ce que la scène montre : niveaux, forages du plus proche de la ligne au plus loin.
  function _rassembler(v) {
    const h = v.h, p = _preparer(h), c = p.c, sol = function (d, e) { return K.solA(v.G, d, e); };
    v.niveaux = h.niveaux().map(function (n, i) {
      const q = p.pieces[i], pieces = K.dedans(q.l, c), x = q.o.length ? h.tubes(n.niveau) : null, salles = !!x && q.o.some(function (o) { return o.genre === "structures"; });
      return Object.assign({}, n, { pieces: pieces, tubes: salles ? K.dedans(x.pieces, c) : pieces,
        // Dans un couloir, une zone posée au sol serait cachée par sa galerie : elle en prend toute la hauteur.
        objets: q.o.map(function (o, j) { return o.genre === "zones" && x.objets[j] ? Object.assign({}, o, { haut: 1 }) : o; }).filter(function (o) { return K.dedans(o.anneaux, c).length === o.anneaux.length; }) });
    });
    const l = [];
    h.forages().forEach(function (f) {
      const z = f.d < c.d0 || f.d > c.d1 || f.e < c.e0 || f.e > c.e1 ? null : sol(f.d, f.e);
      if (z !== null) l.push(Object.assign({}, f, { tete: f.sol !== null && Math.abs(f.sol - z) <= ECART_ALTITUDE_M ? f.sol : z }));
    });
    l.sort(function (a, b) { return Math.abs(a.e) - Math.abs(b.e); });
    v.forages = l.slice(0, FORAGES_MAX);
    v.notes = [];
    v.sansForages = h.foragesManquent() && !l.length;
    if (h.foragesManquent()) v.notes.push(v.sansForages ? _t("note.sansForages") : _tc("couches.erreur"));
    if (v.passeAuRge) v.notes.push(_t("note.rge"));
    if (v.G.trous) v.notes.push(_t("note.trou", { p: F.nb(Math.max(1, Math.round(v.G.trous * 100))) }));
    if (c.hors) v.notes.push(_t("note.hors"));
    if (l.length > FORAGES_MAX) v.notes.push(_t("note.forages", { n: F.nb(FORAGES_MAX), tous: F.nb(l.length) }));
  }
  function _teintes() {
    const s = getComputedStyle(document.body), lire = function (x) { return s.getPropertyValue(x).trim(); };
    return Object.assign(D2.teintes(), { fond: lire("--kta-fond"), relief: lire("--kta-bloc-relief"), flanc: lire("--kta-bloc-flanc"), face: lire("--kta-bloc-face"),
      lignes: lire("--kta-bloc-lignes"), trait: lire("--kta-texte"), sans: lire("--kta-couche-sans") });
  }
  // Un canvas neuf à chaque scène : celui d'un contexte perdu ou rendu ne ressert pas.
  function _monterScene(v) {
    const zone = _q(v, ".kta-bloc-scene"), cv = document.createElement("canvas"), avant = zone.querySelector("canvas");
    cv.className = "kta-bloc-vue";
    cv.tabIndex = 0;
    cv.setAttribute("role", "application");
    cv.setAttribute("aria-label", _t("scene"));
    if (avant) avant.replaceWith(cv); else zone.insertBefore(cv, zone.firstChild);
    v.t = _teintes();
    v.base = K.plancher(v.G, v.niveaux, v.forages);
    v.scene = B.creer({ THREE: v.THREE, canvas: cv, X: v.h.X, G: v.G, base: v.base, ligne: v.h.X.L, niveaux: v.niveaux, forages: v.forages, ecart: v.h.ecart, teintes: v.t,
      surImage: function () { _placerEtiquettes(v); }, surToucher: function (x, y) { _toucher(v, x, y); },
      surPerte: function (perdue) { if (perdue) _dire(v, _t("perdue"), "relancer", true); else _dire(v, ""); } });
    _dire(v, "");
    _etiqueter(v);
  }
  function _remplir(v) {
    _q(v, ".kta-bloc-bas").hidden = false;
    _q(v, ".kta-bloc-recadrer").hidden = false;
    v.e = Math.trunc(v.G.c.e0 / _pasCoupe(v.G.c)) * _pasCoupe(v.G.c);
    _q(v, ".kta-bloc-legende").innerHTML = v.niveaux.map(function (n) {
      return '<li><i class="kta-coupe-cle" data-jeton="' + n.rang + '"></i>' + esc(v.h.nom(n.niveau)) + "</li>";
    }).join("") + '<li class="kta-bloc-grossi"></li>' + (v.sansForages ? '<li class="kta-tx-warn">' + esc(_t("sansForages")) + "</li>" : v.h.foragesManquent() ? '<li class="kta-tx-warn">' + esc(_t("foragesPartiels")) + "</li>" : "");
    _q(v, ".kta-bloc-bas").innerHTML = _ongletsHtml(v);
    v.scene.opacite(1 - DEPART.transparence / 100);
    v.scene.hauteurs(DEPART.hauteurs);
    _trancher(v);
    _valeurs(v);
    _direNotes(v);
    _replier(v, _replie);
    if (typeof ResizeObserver === "function") {
      v.obs = new ResizeObserver(function () { if (v.scene) v.scene.redessiner(); _demanderCoupe(v, true); });
      v.obs.observe(_q(v, ".kta-bloc-scene"));
    }
    v.scene.recadrer();                // les onglets viennent de prendre leur place
    _demanderCoupe(v, true);
    _q(v, ".kta-bloc-vue").focus({ preventScroll: true });
  }
  function _direNotes(v) {
    const l = [_tc("source.ign." + v.h.relief, { date: F.jour(_recu ? _recu.date : v.h.dateIgn()) })];
    if (v.photo) l.push(_t("sourcePhoto", { date: F.jour(v.photo.date) }));
    _q(v, ".kta-bloc-notes").innerHTML = v.notes.map(function (x) { return F.ligneMessage(x); }).join("") +
      '<p class="kta-soussol-aide">' + esc(_t("aide") + " " + _t("pas", { m: _m(Math.max(1, v.G.pd)) }) + (v.h.relief === "lidar" ? " " + _tc("reserveLidar") : "")) + "</p>" +
      '<p class="kta-soussol-source">' + l.map(esc).join("<br>") + " (" + window.KtaFondsCarte.LIEN_LICENCE_OUVERTE + ")</p>";
  }

  // ── Réglages ──────────
  function _ecart(e) { return e ? (e > 0 ? "+" : "−") + _m(Math.abs(e)) : "A-B"; }
  function _valeurs(v) {
    const dire = function (nom, texte) { const i = _q(v, '[name="kta-bloc-' + nom + '"]'); i.nextElementSibling.textContent = texte; i.setAttribute("aria-valuetext", texte); return Number(i.value); };
    const lire = function (nom) { return Number(_q(v, '[name="kta-bloc-' + nom + '"]').value); };
    const entier = _entier(v, lire("coupe"));
    dire("coupe", entier ? _t("entier") : _ecart(lire("coupe")));
    _q(v, ".kta-bloc-ouvrir").style.visibility = entier ? "hidden" : "";        // rien à ouvrir ; sa place reste, le dessin ne bouge pas
    dire("transparence", F.nb(lire("transparence")) + " %");
    const k = dire("hauteurs", "×" + F.nb(lire("hauteurs"))), g = _q(v, ".kta-bloc-grossi");
    g.style.display = k === 1 ? "none" : "";
    g.textContent = _t("grossi", { k: F.nb(k) });
  }
  function _trancher(v) { v.scene.coupe(_entier(v, v.e) ? v.G.c.e0 : v.e); }
  function _regler(v, i, fini) {
    if (!v.scene || !i.name) return;
    const x = Number(i.value);
    if (i.name === "kta-bloc-coupe") { if (x !== v.e) { v.e = x; _trancher(v); _lacherMasque(v); } _demanderCoupe(v, fini); }
    else if (i.name === "kta-bloc-transparence") v.scene.opacite(1 - x / 100);
    else if (i.name === "kta-bloc-hauteurs") v.scene.hauteurs(x);
    else if (i.name === "kta-bloc-ouvrir" && fini) {
      v.scene.ouvrir(i.checked);
      _lacherMasque(v);
      _q(v, '[name="kta-bloc-coupe"]').disabled = !i.checked;
    }
    _valeurs(v);
  }
  function _geste(v, quoi) {
    if (quoi === "reessayer") { _charger(v); return; }
    if (!v.scene) return;
    if (quoi === "relancer") _relancer(v);
    else if (quoi === "recadrer") v.scene.recadrer();
    else if (quoi === "replier") _replier(v, !_replie);
    else if (quoi === "photo") _photo(v);
  }
  function _ouvrirOnglet(v, id) {
    v.onglet = id;
    if (_replie) _replier(v, false);
    F.ouvrirOnglet(v.fen.corps, id, v.hauts);
    _demanderCoupe(v, true);
  }
  // Panneaux cachés, les onglets restent : en toucher un les rouvre.
  function _replier(v, oui) {
    const b = _q(v, '[data-bloc="replier"]'), nom = _t(oui ? "deplier" : "replier");
    _replie = oui;
    v.fen.corps.classList.toggle("kta-bloc-replie", oui);
    b.innerHTML = F.ico(oui ? "chevron-up" : "chevron-down");
    b.title = nom;
    b.setAttribute("aria-label", nom);
    b.setAttribute("aria-expanded", String(!oui));
    _demanderCoupe(v, true);
  }
  // Contexte rendu impossible : une scène neuve, avec les mêmes réglages, sans rien redemander.
  function _relancer(v) {
    const e = v.scene.etat();
    v.scene.liberer();
    try { _monterScene(v); } catch (x) {
      console.warn("[Bloc] scène :", x);
      _dire(v, _t("sansWebgl"), "relancer", true);
      return;
    }
    v.scene.opacite(e.opacite); v.scene.hauteurs(e.k);
    if (e.coupe) v.scene.coupe(e.coupe);
    if (!e.ouvert) v.scene.ouvrir(false);
    if (v.photo && e.photo) v.scene.photo(v.photo.image);
    v.scene.recadrer();
  }

  // ── Photo aérienne ──────────
  async function _photo(v) {
    const b = _q(v, '[data-bloc="photo"]'), poser = function (oui) { v.scene.photo(oui ? v.photo.image : null); b.setAttribute("aria-pressed", String(oui)); };
    if (v.photo) { poser(!v.scene.etat().photo); return; }
    const bloque = S.raison();
    if (bloque) { F.toast(F.texteErreur(bloque), "warn"); return; }
    b.disabled = true;
    // Sur la scène : l'attente se voit quel que soit l'onglet.
    const attente = _q(v, ".kta-bloc-attente"), suivre = _attendre(v, attente, _t("photoAttente"));
    const recu = function (n, total) {
      if (_vue !== v) return;
      suivre(total ? Math.min(0.95, n / total) : 0, [{ texte: _t("etape.photo"), etat: "cours", note: !n ? "" : total ? _t("etape.recus", { n: _mo(n), total: _mo(total) }) : _t("etape.recusSeul", { n: _mo(n) }) }]);
    };
    recu(0, 0);
    try {
      const c = v.G.c, r = await S.photo(K.rectangle(v.h.X, c), v.ctrl.signal, recu), img = await createImageBitmap(r.blob);
      if (_vue !== v) { img.close(); return; }
      v.photo = { image: _draper(v.h.X, c, r, img), date: new Date().toISOString() };
      img.close();
      _q(v, ".kta-bloc-photo-envoi").hidden = true;
      b.innerHTML = F.ico("satellite") + " " + esc(_t("photo"));      // reçue : plus rien ne pèse
      poser(true);
      _direNotes(v);
    } catch (x) {
      if (_vue !== v) return;
      if (!x.code) console.warn("[Bloc] photo :", x);
      F.toast(_t("photoErreur") + " " + F.texteErreur(x.code === "annule" ? S.raison() || "annule" : x.code || "reponse"), "warn");
    } finally { suivre.fin(); attente.textContent = ""; }
    b.disabled = false;
  }
  // Le morceau de photo du bloc, tourné dans le sens de la ligne : le reste du rectangle reçu n'est pas gardé.
  function _draper(X, c, r, img) {
    const ld = c.d1 - c.d0, le = c.e1 - c.e0, k = PHOTO_PX / Math.max(ld, le), cv = document.createElement("canvas");
    cv.width = Math.round(ld * k); cv.height = Math.round(le * k);
    const px = function (u, w) { return K.pixel(r, X.point(c.d0 + u / cv.width * ld, c.e1 - w / cv.height * le)); };
    const o = px(0, 0), x = px(1, 0), y = px(0, 1), ctx = cv.getContext("2d");
    ctx.setTransform(new DOMMatrix([x.x - o.x, x.y - o.y, y.x - o.x, y.y - o.y, o.x, o.y]).inverse());
    ctx.drawImage(img, 0, 0, r.l, r.h);
    return cv;
  }

  // ── Coupe 2D sous le bloc ──────────
  // `entier` : couches supposées comprises. Pendant un glissé, elles attendent le lâcher.
  function _demanderCoupe(v, entier) {
    v.entier = entier || (v.entier && !!v.image2d);
    if (!v.image2d) v.image2d = requestAnimationFrame(function () { v.image2d = 0; if (_vue === v && v.scene) _dessinerCoupe(v); });
  }
  function _dessinerCoupe(v) {
    const e = _tranche2d(v), x = v.h.coupe(e, function () { return K.profil(v.G, v.h.X.L, e); }, v.entier);
    v.coupe = x;
    const n = x.D.niveaux.reduce(function (a, y) { return a + y.segments.length; }, 0);
    _q(v, ".kta-bloc-compte").textContent = n ? _t("traversees", { n: F.nb(n) }) : _t("aucuneTraversee");
    const cv = _q(v, ".kta-bloc-coupe"), l = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1);
    if (!l || !h || x.D.profil.every(function (p) { return p.z === null; })) return;
    cv.width = Math.round(l * dpr); cv.height = Math.round(h * dpr);
    cv.setAttribute("aria-label", _tc("titreAB") + ", " + x.T.legende.map(function (y) { return y.texte; }).join(" ; "));
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    D2.tracer(ctx, { x: 0, y: 0, l: l, h: h }, x.D, x.T, D2.teintes(), { fond: x.fond, dabord: null });
  }

  // ── Étiquettes et toucher ──────────
  function _etiquette(v, texte, d, e, z, classe) {
    const el = document.createElement("span");
    el.className = "kta-bloc-etiquette" + (classe ? " " + classe : "");
    el.textContent = texte;
    _q(v, ".kta-bloc-etiquettes").appendChild(el);
    const x = { el: el, d: d, e: e, z: z };
    v.etiquettes.push(x);
    return x;
  }
  function _etiqueter(v) {
    _q(v, ".kta-bloc-etiquettes").textContent = "";
    v.etiquettes = [];
    v.bulle = null;
    const c = v.G.c, L = v.h.X.L;
    v.bouts = [_etiquette(v, "A", 0, 0, 0, "kta-bloc-bout"), _etiquette(v, "B", L, 0, 0, "kta-bloc-bout")];
    // Au bord du bloc, du côté du nord.
    const n = K.nord(v.h.X), md = (c.d0 + c.d1) / 2, me = (c.e0 + c.e1) / 2;
    const k = Math.min((c.d1 - c.d0) / 2 / Math.max(1e-6, Math.abs(n.d)), (c.e1 - c.e0) / 2 / Math.max(1e-6, Math.abs(n.e)));
    const nd = md + n.d * k, ne = me + n.e * k, zn = K.solA(v.G, nd - n.d, ne - n.e);
    _etiquette(v, _t("nord"), nd + n.d * k * 0.04, ne + n.e * k * 0.04, (zn === null ? v.G.max : zn), "kta-bloc-nord");
    v.forages.slice(0, NOMS_MAX).forEach(function (f) { _etiquette(v, F.nomDe(f.o), f.d, f.e, f.tete).f = f; });
  }
  // Les premières de la liste gardent leur place ; une étiquette qui en couvrirait une autre, ou que le bord couperait, se tait.
  function _placerEtiquettes(v) {
    if (!v.scene) return;
    const zone = _q(v, ".kta-bloc-scene"), l = zone.clientWidth, haut = zone.clientHeight, pris = [];
    v.bouts.forEach(function (x) { x.e = _tranche2d(v); const z = K.solA(v.G, x.d, x.e); x.cache = z === null; if (z !== null) x.z = z; });
    v.etiquettes.forEach(function (x) { if (x.f) x.cache = !v.scene.montre(x.f); });
    (v.bulle ? [v.bulle] : []).concat(v.etiquettes.filter(function (x) { return x !== v.bulle; })).forEach(function (x) {
      const p = x.cache ? null : v.scene.vers(x.d, x.e, x.z);
      if (!p) { x.el.style.visibility = "hidden"; return; }
      const w = (x.large = x.large || x.el.offsetWidth) / 2 + 4, h = (x.haut = x.haut || x.el.offsetHeight) + (x === v.bulle ? 18 : 6), est = x === v.bulle || v.bouts.indexOf(x) >= 0;
      const px = est ? Math.max(w, Math.min(l - w, p.x)) : p.x, py = est ? Math.max(h, Math.min(haut, p.y)) : p.y, r = [px - w, py - h, px + w, py];
      const gene = r[0] < -1 || r[2] > l + 1 || r[1] < -1 || r[3] > haut + 1 || pris.some(function (q) { return r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]; });
      x.el.style.visibility = gene ? "hidden" : "visible";
      if (gene) return;
      pris.push(r);
      x.el.style.transform = "translate(" + px.toFixed(1) + "px," + (py - (x === v.bulle ? 18 : 6)).toFixed(1) + "px) translate(-50%,-100%)";
    });
  }
  function _cote(x) { return F.nb(Math.round(x * 100) / 100) + " m"; }
  // Ce que dit une galerie touchée : son niveau et ce qu'il y a de terrain au-dessus.
  function _lireGalerie(v, x) {
    const n = v.niveaux[x.niveau], z = K.solA(v.G, x.d, x.e), nom = v.h.nom(n.niveau), ep = z === null ? null : z - n.zPlafond;
    return { d: x.d, e: x.e, z: z === null || ep < 0 ? n.zPlafond : z, fil: ep > 0 ? { d: x.d, e: x.e, z0: n.zPlafond, z1: z } : null, niveau: n.niveau, ep: ep,
      texte: (x.objet === undefined ? "" : n.objets[x.objet].nom + " · ") +
        (ep === null ? _tc("niv.inconnue", { niveau: nom }) : ep <= 0 ? _tc("niv.dehors", { niveau: nom }) : _t("bulle.niveau", { niveau: nom, m: _m(ep) })) };
  }
  function _lireForage(f, i) {
    const p = i === null || !f.passes ? null : f.passes[i], nom = F.nomDe(f.o), r = p ? f.rangs[i] : null;
    const texte = !p ? nom + " · " + (f.prof ? _tc("choix.forage", { m: _m(f.prof) }) : _tc("choix.forageSans"))
      : nom + " · " + (r === null ? _tc("passe.sansFormation") : V.nomFormation(r)) + " · " + _tc("passe.entre", { a: _cote(p.a), b: _cote(p.b) }) +
        (r === null && p.texte ? " · « " + (p.texte.length > 60 ? p.texte.slice(0, 59) + "…" : p.texte) + " »" : "");
    return { d: f.d, e: f.e, z: f.tete, fil: null, f: f, texte: f.passes && !p ? nom + " · " + _t("bulle.nonDecrit") : texte };
  }
  function _toucher(v, x, y) {
    const q = v.scene.toucher(x, y), lu = !q ? null : q.forage ? _lireForage(q.forage, q.i) : _lireGalerie(v, q);
    _lire(v, lu);
  }
  // Un forage lu que la tranche vient de laisser trop loin : sa bulle part avec lui.
  function _lacherMasque(v) { if (v.lu && v.lu.f && !v.scene.montre(v.lu.f)) _lire(v, null); }
  function _lire(v, lu) {
    if (v.bulle) { v.bulle.el.remove(); v.etiquettes.splice(v.etiquettes.indexOf(v.bulle), 1); v.bulle = null; }
    v.lu = lu;
    if (lu) { v.bulle = _etiquette(v, lu.texte, lu.d, lu.e, lu.z, "kta-bloc-bulle"); v.bulle.el.setAttribute("role", "status"); }
    v.scene.fil(lu ? lu.fil : null);
  }

  // ── Fermer ──────────
  function _liberer(v) {
    if (_vue !== v) return;
    _vue = null;
    v.ctrl.abort();
    if (v.obs) v.obs.disconnect();
    if (v.image2d) cancelAnimationFrame(v.image2d);
    if (v.scene) v.scene.liberer();
    if (v.photo) v.photo.image.width = v.photo.image.height = 0;
    const cv = _q(v, ".kta-bloc-coupe");
    if (cv) cv.width = cv.height = 0;
    v.scene = v.photo = v.G = null;
    const b = document.querySelector('.kta-coupe-racine [data-coupe="bloc"]');
    if (b) b.focus({ preventScroll: true });
  }
  function fermer() { if (_vue) _vue.fen.close(); }

  window.KtaSousSolBloc = {
    panneau: panneau, ouvrir: ouvrir, fermer: fermer, ouvert: function () { return !!_vue; },
    // Ligne, calage ou plan changés : le relief reçu ne sert plus.
    oublier: function () { fermer(); _recu = _cadre = null; },
    // Lecture pour le harnais : jamais une voie d'écriture.
    etat: function () {
      const v = _vue;
      return !v ? null : { pret: !!v.scene, cadre: v.G ? v.G.c : null, grille: v.G ? { n: v.G.n, m: v.G.m, trous: v.G.trous, min: v.G.min, max: v.G.max } : null, base: v.base, e: v.e, relief: v.h.relief,
        niveaux: (v.niveaux || []).map(function (n) { return { niveau: n.niveau, rang: n.rang, zSol: n.zSol, zPlafond: n.zPlafond, pieces: n.pieces.length, tubes: n.tubes,
          objets: n.objets.map(function (o) { return { genre: o.genre, type: o.type, haut: o.haut, anneaux: o.anneaux }; }) }; }),
        forages: (v.forages || []).length, colonnes: v.forages, sol: function (d, e) { return K.solA(v.G, d, e); }, lu: v.lu || null, onglet: v.onglet, scene: v.scene ? v.scene.etat() : null, coupe: v.coupe ? v.coupe.D : null, notes: v.notes || [] };
    },
    vers: function (d, e, z) { return _vue && _vue.scene ? _vue.scene.vers(d, e, z) : null; }
  };
})();
