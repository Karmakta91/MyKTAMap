/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolCoupeVue.js — « Coupe du terrain » (outil Sous-sol) : la fenêtre où elle se lit. Dessin, repère qui suit le
//   doigt, légende, réserves, liste des forages, image à enregistrer.
// Expose window.KtaCoupeVue : ouvrir(D, o), fermer(), btn(geste, html, classe, off), etat().
//   D = { L, profil, forages, niveaux } (sousSolCoupeCalcul.js). o = { ecart, multi, plan, notes [texte], cherche (une
//   recherche BRGM est affichée), galeries (HTML : quoi faire pour les voir), dateIgn, dateBrgm, montrer(forage),
//   geste(nom) }.
// ⚠️ contrat (décision produit) : la réserve (« rien n'est supposé », ordre de grandeur) est toujours là, à l'écran comme
//   sur l'image ; le grossissement des hauteurs affiché est celui du dessin fait.
// 🔒 L'image ne porte ni nom de plan ni coordonnées ; sur un plan, la fenêtre dit quand même ce qu'elle montre.
// 🩸 Le repère est un trait posé par-dessus le canvas : le suivre ne redessine rien.
// Garde-fou : scripts/check-coupe-terrain.js · doc : docs/architecture/vue-osm.md (Outil Sous-sol, Coupe du terrain).

(function () {
  "use strict";

  const F = window.KtaSousSolFiches, C = window.KtaCoupeCalcul, D = window.KtaCoupeDessin;
  if (!F || !C || !D) return;

  const LISTE_MAX = 60;         // forages listés, les plus proches de la ligne
  const TOUCHER = 12;           // px : un forage à cette distance du repère est lu

  let _fen = null, _vue = null; // fenêtre ouverte ; { D, T, o, geo, d } de son dessin

  const esc = function (s) { return window.ktaEsc(s); };
  const _t = function (cle, p) { return F.t("coupeterrain." + cle, p); };
  const _m = function (v) { return window.formatDistance(v, 0); };

  function btn(geste, html, classe, off) {
    return '<button type="button" class="kta-btn ' + classe + '" data-coupe="' + geste + '"' + (off ? " disabled" : "") + ">" + html + "</button>";
  }

  // ── Textes ──────────
  function _signe(n) { return (n > 0 ? "+" : "") + n; }
  function _nomNiveau(o, n) { return o.multi ? _t("niveau", { n: _signe(n) }) : _t("galeries"); }
  function _epaisseur(o, n) {
    const nom = _nomNiveau(o, n.niveau);
    if (!n.segments.length) return _t("niv.aucune", { niveau: nom });
    if (n.epMin === null) return _t("niv.inconnue", { niveau: nom });
    if (n.epMax <= 0) return _t("niv.dehors", { niveau: nom });
    const min = _m(Math.max(0, n.epMin)), max = _m(n.epMax);
    return min === max ? _t("niv.une", { niveau: nom, m: max }) : _t("niv.entre", { niveau: nom, min: min, max: max });
  }
  function _legende(c, o) {
    const sansProf = c.forages.filter(function (f) { return !f.prof; }).length, l = [{ forme: "trait", jeton: "sol", texte: _t("leg.sol") }];
    if (c.forages.length) {
      l.push({ forme: "rond", jeton: "forage", texte: _t("leg.forage", { m: _m(o.ecart / 2) }) +
        (sansProf ? " " + _t("leg.sansProf", { n: F.nb(sansProf) }) : "") });
    }
    return l.concat(c.niveaux.map(function (n) { return { forme: "barre", jeton: n.rang, texte: _epaisseur(o, n) }; }));
  }
  function _notes(c, o) {
    const trous = c.profil.filter(function (p) { return p.z === null; }).length, l = [];
    if (trous) l.push(_t("note.trou", { p: F.nb(Math.max(1, Math.round(trous / c.profil.length * 100))) }));
    if (c.niveaux.some(function (n) { return n.dehors; })) l.push(_t("note.dehors"));
    if (o.cherche && !c.forages.length) l.push(_t("note.aucun", { m: _m(o.ecart) }));
    return l.concat(o.notes);
  }
  function _grossissement(k) {
    const dire = function (v) { return F.nb(v >= 10 ? Math.round(v) : Math.round(v * 10) / 10); };
    return k >= 1.05 ? _t("grossies", { k: dire(k) }) : k > 0.95 ? _t("vraies") : _t("reduites", { k: dire(1 / k) });
  }
  function _reserve(c) { return _t("reserve") + (c.niveaux.length ? " " + _t("reservePlan") : ""); }
  function _textes(c, o) {
    return {
      titre: _t("titreAB"), legende: _legende(c, o), notes: _notes(c, o),
      sources: [_t("source.ign", { date: F.jour(o.dateIgn) })].concat(o.dateBrgm ? _t("source.brgm", { date: F.jour(o.dateBrgm) }) : []),
      axe: function (k) { return _m(c.L) + " · " + _grossissement(k); },
      alti: function (z, unite) { return F.nb(Math.round(z * 10) / 10) + (unite ? " m" : ""); },
      prof: function (f) { return _m(f.prof); },
      ecart: function (f) { return _t("aCote", { m: _m(f.e) }); },
      niveau: function (n) { return o.multi ? _t("niveauCourt", { n: _signe(n.niveau) }) : _t("galeries"); }
    };
  }

  // ── Fenêtre ──────────
  function _ligneForage(f, i) {
    return '<button type="button" class="kta-soussol-ligne" data-i="' + i + '"><i class="kta-soussol-forme" data-c="forages"></i><span>' + esc(F.nomDe(f.o)) +
      '<small class="kta-tx-muted">' + esc(_t("liste.place", { d: _m(f.d), e: _m(f.e) })) + '</small></span><span class="kta-soussol-mesures"><b>' +
      esc(f.prof ? _m(f.prof) : _t("liste.sansProf")) + "</b></span></button>";
  }
  function _listeHtml(c, liste) {
    if (!liste.length) return "";
    return '<details class="kta-coupe-liste"><summary>' + esc(_t("liste.titre", { n: F.nb(c.forages.length) })) + "</summary>" + liste.map(_ligneForage).join("") +
      (c.forages.length > liste.length ? '<p class="kta-soussol-aide">' + esc(_t("liste.reste", { n: F.nb(liste.length) })) + "</p>" : "") + "</details>";
  }
  function _corps(c, T, o, liste) {
    return '<div class="kta-coupe-vue" role="slider" tabindex="0" aria-label="' + esc(_t("repere")) + '" aria-valuemin="0" aria-valuemax="' + Math.round(c.L) +
        '"><canvas aria-hidden="true"></canvas><i class="kta-coupe-curseur"><b hidden></b></i></div>' +
      '<p class="kta-coupe-lecture" aria-live="polite"></p>' +
      '<ul class="kta-coupe-legende">' + T.legende.map(function (x) {
        return '<li><i class="kta-coupe-cle" data-jeton="' + x.jeton + '"></i>' + esc(x.texte) + "</li>";
      }).join("") + "</ul>" + T.notes.map(function (x) { return F.ligneMessage(x); }).join("") + o.galeries +
      '<p class="kta-coupe-reserve">' + esc(_reserve(c)) + "</p>" +
      '<div class="kta-coupe-actions">' + btn("image", F.ico("save") + " " + esc(_t("image")), "kta-btn-primary") + btn("carte", esc(_t("carte")), "kta-btn-ghost") + "</div>" +
      (o.plan ? '<p class="kta-soussol-aide">' + esc(_t("imagePlan")) + "</p>" : "") + _listeHtml(c, liste) +
      '<p class="kta-soussol-source">' + T.sources.map(esc).join("<br>") + " (" + window.KtaFondsCarte.LIEN_LICENCE_OUVERTE + ")</p>";
  }
  // Repère au départ : la galerie la plus proche du milieu, sinon le forage, sinon le milieu.
  function _depart(c) {
    const m = c.L / 2, l = [];
    c.niveaux.forEach(function (n) { n.segments.forEach(function (s) { l.push((s[0] + s[1]) / 2); }); });
    if (!l.length) c.forages.forEach(function (f) { l.push(f.d); });
    return l.reduce(function (a, b) { return a === null || Math.abs(b - m) < Math.abs(a - m) ? b : a; }, null) || m;
  }
  function ouvrir(c, o) {
    fermer();
    const T = _textes(c, o), liste = c.forages.slice().sort(function (a, b) { return a.e - b.e; }).slice(0, LISTE_MAX);
    const v = { D: c, T: T, o: o, geo: null, d: _depart(c) };
    const f = _fen = window.ktaFenetre({ id: "kta-soussol-coupe", titre: T.titre, icone: "m-sol-relief", largeur: 760, zIndex: "sous-modale",
      corps: _corps(c, T, o, liste), onClose: function () { if (_vue === v) { _fen = null; _vue = null; } } });
    _vue = v;
    const zone = f.corps.querySelector(".kta-coupe-vue");
    let attendu = 0, taille = "";
    const dessiner = function () {
      attendu = 0;
      if (!f.alive || !zone.clientWidth || taille === zone.clientWidth + "x" + zone.clientHeight) return;
      taille = zone.clientWidth + "x" + zone.clientHeight;
      _peindre(zone, v);
      _placerRepere(f.corps, v);
    };
    const redessiner = function () { if (!attendu) attendu = requestAnimationFrame(dessiner); };
    dessiner();
    if (typeof ResizeObserver === "function") {
      const obs = new ResizeObserver(redessiner);
      obs.observe(zone);
      f.onClose(function () { obs.disconnect(); });
    } else f.on(window, "resize", redessiner);
    _brancherRepere(f, zone, v);
    f.on(f.corps, "click", function (e) {
      const b = e.target.closest("button");
      if (!b || b.disabled) return;
      const quoi = b.getAttribute("data-coupe");
      if (quoi === "image") _enregistrer(b, v);
      else if (quoi === "carte") f.close();
      else if (quoi) o.geste(quoi);
      else if (b.hasAttribute("data-i")) { f.close(); o.montrer(liste[Number(b.getAttribute("data-i"))].o); }
    });
  }
  function fermer() { if (_fen && !_fen.closed) _fen.close(); _fen = null; _vue = null; }

  // ── Dessin et repère ──────────
  function _peindre(zone, v) {
    const cv = zone.querySelector("canvas"), l = zone.clientWidth, h = zone.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(l * dpr); cv.height = Math.round(h * dpr);
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    v.geo = D.tracer(ctx, { x: 0, y: 0, l: l, h: h }, v.D, v.T, D.teintes());
  }
  function _lire(v, R) {
    const l = [_t("lu.place", { m: _m(v.d) }), R.z === null ? _t("lu.solInconnu") : _t("lu.sol", { z: F.nb(Math.round(R.z)) + " m" })];
    R.niveaux.forEach(function (n) {
      const nom = _nomNiveau(v.o, n.niveau);
      if (n.ep !== null) l.push(n.ep > 0 ? _t("niv.une", { niveau: nom, m: _m(n.ep) }) : _t("niv.dehors", { niveau: nom }));
    });
    const f = R.forage;
    if (f) {
      const x = { nom: F.nomDe(f.o), m: f.prof ? _m(f.prof) : "", e: _m(f.e) };
      l.push(f.prof ? _t("lu.forage", x) : _t("lu.forageSans", x));
    }
    return l.join(" · ");
  }
  function _placerRepere(corps, v) {
    if (!v.geo) return;
    const zone = corps.querySelector(".kta-coupe-vue"), i = zone.querySelector("i"), b = i.querySelector("b"), l = zone.clientWidth;
    const R = C.lecture(v.D, v.d, v.D.L / l * TOUCHER), x = v.geo.x(v.d), haut = R.z === null ? v.geo.haut : v.geo.y(R.z);
    // Du sol au plafond de la première galerie dessous, son épaisseur écrite dessus ; sans galerie, toute la hauteur.
    const dessous = R.niveaux.filter(function (n) { return n.ep !== null && n.ep > 0; }).sort(function (p, q) { return p.ep - q.ep; })[0];
    i.style.transform = "translate(" + x + "px," + haut + "px)";
    i.style.height = Math.max(0, (dessous ? v.geo.y(R.z - dessous.ep) : v.geo.bas) - haut) + "px";
    b.hidden = !dessous;
    if (dessous) {
      b.textContent = _m(dessous.ep);
      const demi = b.offsetWidth / 2 + 2;
      b.style.marginLeft = Math.max(0, demi - x) - Math.max(0, x + demi - l) + "px";     // l'étiquette ne sort pas du dessin
    }
    const texte = _lire(v, R);
    corps.querySelector(".kta-coupe-lecture").textContent = texte;
    zone.setAttribute("aria-valuenow", String(Math.round(v.d)));
    zone.setAttribute("aria-valuetext", texte);
  }
  // Doigt, souris, flèches. Le geste vertical reste au défilement de la fenêtre (touch-action: pan-y).
  function _brancherRepere(f, zone, v) {
    let tenu = null;
    const aller = function (d) { v.d = Math.max(0, Math.min(v.D.L, d)); _placerRepere(f.corps, v); };
    const viser = function (e) { if (v.geo) aller(v.geo.d(e.clientX - zone.getBoundingClientRect().left)); };
    f.on(zone, "pointerdown", function (e) { tenu = e.pointerId; viser(e); });
    f.on(zone, "pointermove", function (e) { if (e.pointerId === tenu || e.pointerType === "mouse") viser(e); });
    ["pointerup", "pointercancel"].forEach(function (n) { f.on(zone, n, function () { tenu = null; }); });
    f.on(zone, "keydown", function (e) {
      const pas = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[e.key];
      if (!pas) return;
      e.preventDefault();
      aller(v.d + pas * v.D.L / 100);
    });
  }
  function _enregistrer(b, v) {
    b.disabled = true;
    D.image(v.D, Object.assign({}, v.T, { notes: v.T.notes.concat(_reserve(v.D)), sources: v.T.sources.concat(_t("source.licence")) })).then(function (blob) {
      window.ktaEnregistrerFichier(blob, "MyKTAMap_Coupe_" + v.o.dateIgn.slice(0, 10) + ".png", function () { F.toast(_t("imageOk"), "success"); });
    }).catch(function (x) {
      console.warn("[Coupe] image :", x);
      F.toast(_t("imageRefusee"), "error");
    }).then(function () { b.disabled = false; });
  }

  window.KtaCoupeVue = {
    ouvrir: ouvrir, fermer: fermer, btn: btn,
    // Lecture pour le harnais : jamais une voie d'écriture.
    etat: function () { return _vue ? { D: _vue.D, T: _vue.T, d: _vue.d, grossissement: _vue.geo ? _vue.geo.ech.grossissement : null } : null; }
  };
})();
