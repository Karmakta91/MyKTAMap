/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolCoupeVue.js — « Coupe du terrain » (outil Sous-sol) : la fenêtre où elle se lit. Dessin, repère qui suit le
//   doigt, couche touchée, légende, réserves, liste des forages, image à enregistrer.
// Expose window.KtaCoupeVue : ouvrir(D, o), fermer(), btn(geste, html, classe, off), etat().
//   D = { L, profil, forages, niveaux, fond, exclus } (sousSolCoupeCalcul.js, sousSolCouches.js ; un forage décrit : sousSolCoupeDessin.js).
//   o = { ecart, multi, plan, notes [texte], cherche (les forages ont été reçus), galeries (HTML : quoi faire pour les voir), dateIgn,
//   dateBrgm, montrer(forage), geste(nom) }.
// ⚠️ contrat (décision produit) : la réserve est toujours là, à l'écran comme sur l'image. Fond montré, elle dit SUPPOSÉ, et
//   qu'une faille, un fontis ou une carrière entre deux forages n'y paraît pas ; le grossissement affiché est celui du dessin fait.
// 🔒 L'image ne porte ni nom de plan ni coordonnées ; sur un plan, la fenêtre dit quand même ce qu'elle montre.
// 🩸 Le repère est un trait posé par-dessus le canvas : le suivre ne redessine rien.
// Garde-fou : scripts/check-coupe-terrain.js · doc : docs/architecture/vue-osm.md (Outil Sous-sol, Coupe du terrain).

(function () {
  "use strict";

  const F = window.KtaSousSolFiches, C = window.KtaCoupeCalcul, D = window.KtaCoupeDessin, G = window.KtaCouches;
  if (!F || !C || !D || !G) return;

  const LISTE_MAX = 60;         // forages listés, les plus proches de la ligne
  const TOUCHER = 12;           // px : un forage à cette distance du repère est lu

  let _fen = null, _vue = null; // fenêtre ouverte ; { D, T, o, geo, d, choix } de son dessin
  let _montrerFond = true;      // couches supposées montrées : retenu tant que la page est ouverte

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
  function nomFormation(r) { return G.FORMATIONS[r].nom || _t("couverture"); }
  function _fondVu(c) { return !!c.fond && _montrerFond; }
  // Formations visibles, de la plus jeune à la plus vieille ; une épaisseur de moins de 30 cm partout ne se verrait pas.
  function _formations(c) {
    const vus = new Set();
    c.forages.forEach(function (f) { (f.rangs || []).forEach(function (r) { if (r !== null) vus.add(r); }); });
    if (_fondVu(c)) c.fond.forEach(function (q) { q.c.forEach(function (x, r) { if (x && x.t - x.b > 0.3) vus.add(r); }); });
    return Array.from(vus).sort(function (a, b) { return a - b; }).map(function (r) { return { rang: r, texte: r + 1 + ". " + nomFormation(r) }; });
  }
  function _legende(c, o) {
    const nus = c.forages.filter(function (f) { return !f.passes; }), decrits = c.forages.filter(function (f) { return f.passes; });
    const sansProf = nus.filter(function (f) { return !f.prof; }).length, l = [{ forme: "trait", jeton: "sol", texte: _t("leg.sol") }];
    if (decrits.some(function (f) { return f.rangs.indexOf(null) >= 0; })) l.push({ forme: "sans", jeton: "sans", texte: _t("leg.sansFormation") });
    if (decrits.some(function (f) { return f.marques.some(Boolean); })) l.push({ forme: "vide", jeton: "vide", texte: _t("leg.vide") });
    if (_fondVu(c)) l.push({ forme: "uni", jeton: "terre", texte: _t("leg.inconnu") });
    if (nus.length) {
      const cle = decrits.length ? "leg.forageNu" : "leg.forage";
      l.push({ forme: "rond", jeton: "forage", texte: _t(cle, { m: _m(o.ecart / 2) }) +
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
  function _reserve(c) { return _t(_fondVu(c) ? "reserveCouches" : "reserve") + (c.niveaux.length ? " " + _t("reservePlan") : ""); }
  function _textes(c, o) {
    return {
      titre: _t("titreAB"), legende: _legende(c, o), formations: _formations(c), notes: _notes(c, o),
      sources: [_t("source.ign", { date: F.jour(o.dateIgn) })].concat(o.dateBrgm ? _t("source.brgm", { date: F.jour(o.dateBrgm) }) : []),
      axe: function (k) { return _m(c.L) + " · " + _grossissement(k); },
      alti: function (z, unite) { return F.nb(Math.round(z * 10) / 10 || 0) + (unite ? " m" : ""); },
      prof: function (f) { return _m(f.prof); },
      ecart: function (f) { return _t("aCote", { m: _m(f.e) }); },
      niveau: function (n) { return o.multi ? _t("niveauCourt", { n: _signe(n.niveau) }) : _t("galeries"); }
    };
  }

  // ── Fenêtre ──────────
  function _detailForage(c, f) {
    const l = [_t("liste.place", { d: _m(f.d), e: _m(f.e) })];
    if (f.passes) l.push(_t("liste.couches", { n: F.nb(f.passes.length) }));
    (f.vides || []).forEach(function (v) { l.push(_t("vide." + v.sorte, { toit: _cote(v.toit), sol: _cote(v.sol) })); });
    if (f.marques && f.marques.some(Boolean) && !f.vides.length) l.push(_t("vide.sansCote"));
    if (c.exclus && c.exclus[f.o.id]) l.push(_t("exclu." + c.exclus[f.o.id]));
    return l.join(" · ");
  }
  function _ligneForage(c, f, i) {
    return '<button type="button" class="kta-soussol-ligne" data-i="' + i + '"><i class="kta-soussol-forme" data-c="forages"></i><span>' + esc(F.nomDe(f.o)) +
      '<small class="kta-tx-muted">' + esc(_detailForage(c, f)) + '</small></span><span class="kta-soussol-mesures"><b>' +
      esc(f.prof ? _m(f.prof) : _t("liste.sansProf")) + "</b></span></button>";
  }
  function _listeHtml(c, liste) {
    if (!liste.length) return "";
    return '<p class="kta-soussol-aide kta-coupe-dessines"></p><details class="kta-coupe-liste"><summary>' + esc(_t("liste.titre", { n: F.nb(c.forages.length) })) + "</summary>" + liste.map(function (f, i) { return _ligneForage(c, f, i); }).join("") +
      (c.forages.length > liste.length ? '<p class="kta-soussol-aide">' + esc(_t("liste.reste", { n: F.nb(liste.length) })) + "</p>" : "") + "</details>";
  }
  function _corps(c, T, o, liste) {
    return '<div class="kta-coupe-vue" role="slider" tabindex="0" aria-label="' + esc(_t("repere")) + '" aria-valuemin="0" aria-valuemax="' + Math.round(c.L) +
        '"><canvas aria-hidden="true"></canvas><i class="kta-coupe-curseur"><b hidden></b></i></div>' +
      '<p class="kta-coupe-lecture" aria-live="polite"></p>' +
      (_decrits(c) || c.fond ? '<div class="kta-coupe-passe" role="status"></div>' : "") +
      (c.fond ? '<label class="kta-coupe-fond-choix"><input type="checkbox" name="kta-coupe-fond"' + (_montrerFond ? " checked" : "") + "><span>" +
        esc(_t("fond")) + '<small class="kta-tx-muted">' + esc(_t("fondAide")) + "</small></span></label>" : "") +
      '<div class="kta-coupe-legendes">' + _legendesHtml(T) + "</div>" + T.notes.map(function (x) { return F.ligneMessage(x); }).join("") + o.galeries +
      '<p class="kta-coupe-reserve">' + esc(_reserve(c)) + "</p>" +
      '<div class="kta-coupe-actions">' + btn("image", F.ico("save") + " " + esc(_t("image")), "kta-btn-primary") + btn("carte", esc(_t("carte")), "kta-btn-ghost") + "</div>" +
      (o.plan ? '<p class="kta-soussol-aide">' + esc(_t("imagePlan")) + "</p>" : "") + _listeHtml(c, liste) +
      '<p class="kta-soussol-source">' + T.sources.map(esc).join("<br>") + " (" + window.KtaFondsCarte.LIEN_LICENCE_OUVERTE + ")</p>";
  }
  function _decrits(c) { return c.forages.some(function (f) { return f.passes; }); }
  function _cleCouche(r) { return '<i class="kta-coupe-cle" data-jeton="couche" style="background:var(--kta-couche-' + (r + 1) + ')"></i>'; }
  function _legendesHtml(T) {
    return (T.formations.length ? '<p class="kta-coupe-sous-titre">' + esc(_t("leg.formations")) + '</p><ul class="kta-coupe-legende kta-coupe-formations">' +
      T.formations.map(function (x) { return "<li>" + _cleCouche(x.rang) + "<span>" + esc(x.texte) + "</span></li>"; }).join("") + "</ul>" : "") +
      '<ul class="kta-coupe-legende">' + T.legende.map(function (x) {
        return '<li><i class="kta-coupe-cle" data-jeton="' + x.jeton + '"></i><span>' + esc(x.texte) + "</span></li>";
      }).join("") + "</ul>";
  }

  // ── Couche touchée ──────────
  // Cote d'une passe : au décimètre, comme le BRGM les donne.
  function _cote(v) { return F.nb(Math.round(v * 100) / 100) + " m"; }
  function _entre(a, b) { return _t("passe.entre", { a: _cote(a), b: _cote(b) }); }
  function _passeHtml(v) {
    const x = v.choix;
    if (!x) return '<p class="kta-tx-muted">' + esc(_t(_decrits(v.D) ? "passe.aide" : "passe.aideFond")) + "</p>";
    if (x.k !== undefined) {
      return "<p>" + _cleCouche(x.k) + " <b>" + esc(x.k + 1 + ". " + nomFormation(x.k)) + "</b></p><p>" + esc(_t("passe.suppose") + " " + _entre(x.a, x.b)) + "</p>";
    }
    const f = x.f, p = f.passes[x.i], r = f.rangs[x.i], n = f.passes.length;
    const dir = function (geste, ico, cle, off) {
      return '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-passe="' + geste + '" title="' + esc(_t(cle)) + '" aria-label="' + esc(_t(cle)) + '"' +
        (off ? " disabled" : "") + ">" + F.ico(ico) + "</button>";
    };
    return '<div class="kta-coupe-passe-tete"><span>' + esc(F.nomDe(f.o)) + " · " + esc(_t("passe.rang", { i: x.i + 1, n: n })) + "</span>" +
      dir("-1", "chevron-up", "passe.dessus", !x.i) + dir("1", "chevron-down", "passe.dessous", x.i === n - 1) + "</div>" +
      "<p>" + (r === null ? '<i class="kta-coupe-cle" data-jeton="sans"></i>' : _cleCouche(r)) + " <b>" + esc(r === null ? _t("passe.sansFormation") : r + 1 + ". " + nomFormation(r)) + "</b></p>" +
      "<p>" + esc(_entre(p.a, p.b)) + (f.marques[x.i] ? ' · <b class="kta-tx-warn">' + esc(_t("passe." + f.marques[x.i])) + "</b>" : "") + "</p>" +
      '<p class="kta-tx-muted">' + esc(p.texte ? _t("passe.texte", { texte: p.texte }) : _t("passe.sansTexte")) + "</p>";
  }
  function _choisir(corps, v, choix) {
    const a = v.choix;
    if (a === choix || (a && choix && a.f && a.f === choix.f && a.i === choix.i)) return;
    v.choix = choix;
    const e = corps.querySelector(".kta-coupe-passe");
    if (e) e.innerHTML = _passeHtml(v);
    _peindre(corps.querySelector(".kta-coupe-vue"), v);
    if (choix && choix.f) v.d = choix.f.d;
    _placerRepere(corps, v);
  }
  // Ce que le doigt touche : la passe la plus proche dans une colonne, sinon la formation supposée du fond.
  function _toucher(v, x, y, ferme) {
    const g = v.geo;
    let f = null;
    g.dessines.forEach(function (q) {
      if (q.passes && Math.abs(g.x(q.d) - x) <= g.large / 2 + 7 && (!f || Math.abs(g.x(q.d) - x) < Math.abs(g.x(f.d) - x))) f = q;
    });
    if (f && y >= g.y(f.z) - 12) {
      let i = 0, mieux = Infinity;
      f.passes.forEach(function (p, n) {
        const a = g.y(f.z - p.a), b = g.y(f.z - p.b), e = y < a ? a - y : y > b ? y - b : 0;
        if (e < mieux) { mieux = e; i = n; }
      });
      if (mieux < 14) return { f: f, i: i };
    }
    if (!ferme) return v.choix;         // survol à la souris : la couche lue reste, on va peut-être vers ses boutons
    if (!_fondVu(v.D)) return null;
    const d = g.d(x), q = v.D.fond.reduce(function (a, b) { return Math.abs(b.d - d) < Math.abs(a.d - d) ? b : a; }), sol = C.altitudeA(v.D.profil, q.d);
    const k = sol === null ? -1 : q.c.findIndex(function (c) { return c && y >= g.y(c.t) && y < g.y(c.b); });
    return k < 0 ? null : { k: k, a: Math.max(0, sol - q.c[k].t), b: sol - q.c[k].b };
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
    const v = { D: c, T: T, o: o, geo: null, d: _depart(c), choix: null };
    const f = _fen = window.ktaFenetre({ id: "kta-soussol-coupe", titre: T.titre, icone: "m-sol-relief", largeur: 1100, zIndex: "sous-modale",
      corps: _corps(c, T, o, liste), onClose: function () { if (_vue === v) { _fen = null; _vue = null; } } });
    _vue = v;
    const passe = f.corps.querySelector(".kta-coupe-passe");
    if (passe) passe.innerHTML = _passeHtml(v);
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
    f.on(f.corps, "change", function (e) { if (e.target.name === "kta-coupe-fond") _changerFond(f.corps, v, e.target.checked); });
    f.on(f.corps, "click", function (e) {
      const b = e.target.closest("button");
      if (!b || b.disabled) return;
      const quoi = b.getAttribute("data-coupe"), pas = Number(b.getAttribute("data-passe"));
      if (pas) {
        _choisir(f.corps, v, { f: v.choix.f, i: v.choix.i + pas });
        const suite = f.corps.querySelector('[data-passe="' + pas + '"]:not([disabled])') || f.corps.querySelector("[data-passe]:not([disabled])");
        if (suite) suite.focus();
        return;
      }
      if (quoi === "image") _enregistrer(b, v);
      else if (quoi === "carte") f.close();
      else if (quoi) o.geste(quoi);
      else if (b.hasAttribute("data-i")) { f.close(); o.montrer(liste[Number(b.getAttribute("data-i"))].o); }
    });
  }
  // Couches supposées montrées ou non : dessin, légende et réserve changent ensemble.
  function _changerFond(corps, v, oui) {
    _montrerFond = oui;
    v.T = _textes(v.D, v.o);
    if (v.choix && v.choix.k !== undefined) v.choix = null;
    corps.querySelector(".kta-coupe-legendes").innerHTML = _legendesHtml(v.T);
    corps.querySelector(".kta-coupe-reserve").textContent = _reserve(v.D);
    corps.querySelector(".kta-coupe-passe").innerHTML = _passeHtml(v);
    _peindre(corps.querySelector(".kta-coupe-vue"), v);
    _placerRepere(corps, v);
  }
  function fermer() { if (_fen && !_fen.closed) _fen.close(); _fen = null; _vue = null; }

  // ── Dessin et repère ──────────
  function _peindre(zone, v) {
    const cv = zone.querySelector("canvas"), l = zone.clientWidth, h = zone.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(l * dpr); cv.height = Math.round(h * dpr);
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    v.geo = D.tracer(ctx, { x: 0, y: 0, l: l, h: h }, v.D, v.T, D.teintes(), { fond: _fondVu(v.D), choix: v.choix && v.choix.f ? v.choix : null });
    const e = _fen && _fen.corps.querySelector(".kta-coupe-dessines"), n = v.geo.dessines.length, tous = v.D.forages.length;
    if (e) e.textContent = n < tous ? _t("dessines", { n: F.nb(n), tous: F.nb(tous) }) : "";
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
    const texte = _lire(v, R), x1 = v.choix && v.choix.f ? v.choix : null;
    corps.querySelector(".kta-coupe-lecture").textContent = texte;
    zone.setAttribute("aria-valuenow", String(Math.round(v.d)));
    zone.setAttribute("aria-valuetext", texte + (x1 ? " · " + (x1.f.rangs[x1.i] === null ? _t("passe.sansFormation") : nomFormation(x1.f.rangs[x1.i])) + ", " +
      _entre(x1.f.passes[x1.i].a, x1.f.passes[x1.i].b) + (x1.f.passes[x1.i].texte ? ", " + x1.f.passes[x1.i].texte : "") : ""));
  }
  // Doigt, souris, flèches ; haut et bas passent d'une couche à l'autre du forage décrit le plus proche. Le geste vertical reste au défilement de la fenêtre (touch-action: pan-y).
  function _brancherRepere(f, zone, v) {
    let tenu = null;
    const aller = function (d) { v.d = Math.max(0, Math.min(v.D.L, d)); _placerRepere(f.corps, v); };
    const viser = function (e) {
      if (!v.geo) return;
      const r = zone.getBoundingClientRect(), x = e.clientX - r.left, choix = _toucher(v, x, e.clientY - r.top, e.type === "pointerdown");
      aller(v.geo.d(x));
      _choisir(f.corps, v, choix);
    };
    f.on(zone, "pointerdown", function (e) { tenu = e.pointerId; viser(e); });
    f.on(zone, "pointermove", function (e) { if (e.pointerId === tenu || e.pointerType === "mouse") viser(e); });
    ["pointerup", "pointercancel"].forEach(function (n) { f.on(zone, n, function () { tenu = null; }); });
    f.on(zone, "keydown", function (e) {
      const sens = { ArrowUp: -1, ArrowDown: 1 }[e.key], decrits = v.geo ? v.geo.dessines.filter(function (q) { return q.passes; }) : [];
      if (sens && decrits.length) {
        e.preventDefault();
        const ici = v.choix && v.choix.f && Math.abs(v.choix.f.d - v.d) < 1 ? v.choix : null;
        const q = ici ? ici.f : decrits.reduce(function (a, b) { return Math.abs(b.d - v.d) < Math.abs(a.d - v.d) ? b : a; });
        _choisir(f.corps, v, { f: q, i: ici ? Math.max(0, Math.min(q.passes.length - 1, ici.i + sens)) : 0 });
        return;
      }
      const pas = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[e.key];
      if (!pas) return;
      e.preventDefault();
      aller(v.d + pas * v.D.L / 100);
    });
  }
  function _enregistrer(b, v) {
    b.disabled = true;
    const fond = _fondVu(v.D);
    D.image(v.D, Object.assign({}, v.T, { notes: v.T.notes.concat(_reserve(v.D)), sources: v.T.sources.concat(_t("source.licence")) }), { fond: fond }).then(function (blob) {
      window.ktaEnregistrerFichier(blob, "MyKTAMap_Coupe_" + v.o.dateIgn.slice(0, 10) + ".png", function () { F.toast(_t("imageOk"), "success"); });
    }).catch(function (x) {
      console.warn("[Coupe] image :", x);
      F.toast(_t("imageRefusee"), "error");
    }).then(function () { b.disabled = false; });
  }

  window.KtaCoupeVue = {
    ouvrir: ouvrir, fermer: fermer, btn: btn, nomFormation: nomFormation,
    // Lecture pour le harnais : jamais une voie d'écriture.
    etat: function () { return _vue ? { D: _vue.D, T: _vue.T, d: _vue.d, choix: _vue.choix, fond: _fondVu(_vue.D), geo: _vue.geo, grossissement: _vue.geo ? _vue.geo.ech.grossissement : null } : null; }
  };
})();
