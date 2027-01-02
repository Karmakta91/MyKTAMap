/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolCoupeVue.js — « Coupe du terrain » (outil Sous-sol) : la coupe telle qu'elle se lit. Dessin, repère qui suit le doigt, forage,
//   couche ou point touché, légende, réserves, liste, image à enregistrer.
// Expose window.KtaCoupeVue : montrer(cadre, D, o), forme(changer, geste), choisir(o), perimer(oui), fermer(), btn(geste, html, classe, off),
//   textes(D, o) → { T, fond } (de quoi redessiner cette coupe ailleurs : sousSolBloc.js), nomFormation(rang), etat().
// Le dessin ne défile pas : sous lui, l'état (attente, pannes) puis quatre onglets, Lecture, Couches, Réglages, Infos, qui défilent chacun chez eux.
//   D = { L, profil, forages, points, niveaux, fond, exclus } (sousSolCoupeCalcul.js, sousSolCouches.js ; un forage décrit : sousSolCoupeDessin.js).
//   o = { ecart, multi, plan, notes [texte], cherche (les forages ont été reçus et sont montrés), relief ("lidar" | "rge"), dateIgn, dateBrgm, dateSol, HTML déjà
//   sûr : bloc { bouton, note, infos } (la vue en 3D), etat, puces, ecarts, manques (ce qu'une recherche apporterait), galeries, point, avert ; pannes [texte] :
//   celles des `notes` que `etat` dit déjà ; nbManques ; recu (date) ; auSol [texte] : les manques de la recherche, pour l'image ; surRepere(d),
//   surChoix(objet | null, poser) }.
// UN SEUL nœud pour toutes les formes (à côté de la carte, plein écran, carte entière) : changer de forme pose une classe (sousSolCoupe.js),
//   rien n'est refait, donc ni le forage lu, ni la couche, ni le défilement ne se perdent. `montrer` rappelé refait le contenu et les garde aussi.
// ⚠️ contrat (décision produit) : l'avertissement est sous le titre ; la réserve est courte avec la légende, entière dans Infos et sur l'image ;
//   la source du relief se lit à côté du trait du sol comme au pied ; au LiDAR HD, elle dit qu'il ne voit que la surface. Fond montré, elle dit SUPPOSÉ, et
//   qu'une faille, un fontis ou une carrière entre deux forages n'y paraît pas ; le grossissement affiché est celui du dessin fait.
// 🔒 L'image ne porte ni nom de plan ni coordonnées ; sur un plan, la coupe dit quand même ce qu'elle montre.
// 🩸 Le repère et le cadre de ce qui est choisi sont posés par-dessus le canvas : les suivre ne redessine rien.
// Garde-fou : scripts/check-coupe-terrain.js · doc : docs/architecture/vue-osm.md (Outil Sous-sol, Coupe du terrain).

(function () {
  "use strict";

  const F = window.KtaSousSolFiches, C = window.KtaCoupeCalcul, D = window.KtaCoupeDessin, G = window.KtaCouches;
  if (!F || !C || !D || !G) return;

  const LISTE_MAX = 60;         // forages et points listés, les plus proches de la ligne
  const ONGLETS = ["lecture", "couches", "reglages", "infos"];
  const TOUCHER = 12;           // px : un forage à cette distance du repère est lu

  // Coupe montrée : { racine, D, T, o, liste, geo, d, choix, dabord, taille, onglet, hauts (défilement de chaque onglet), fin }. `choix` = { f, i } passe d'un forage décrit, { f }
  // forage sans couches, { p } point au sol, { k, a, b } formation supposée, ou null.
  let _vue = null;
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
    const sansProf = nus.filter(function (f) { return !f.prof; }).length, l = [{ forme: "trait", jeton: "sol", texte: _t("leg.sol", { relief: _t("relief." + o.relief) }) }];
    if (decrits.some(function (f) { return f.rangs.indexOf(null) >= 0; })) l.push({ forme: "sans", jeton: "sans", texte: _t("leg.sansFormation") });
    if (decrits.some(function (f) { return f.marques.some(Boolean); })) l.push({ forme: "vide", jeton: "vide", texte: _t("leg.vide") });
    if (_fondVu(c)) l.push({ forme: "uni", jeton: "terre", texte: _t("leg.inconnu") });
    if (nus.length) {
      const cle = decrits.length ? "leg.forageNu" : "leg.forage";
      l.push({ forme: "rond", jeton: "forage", texte: _t(cle, { m: _m(o.ecart / 2) }) +
        (sansProf ? " " + _t("leg.sansProf", { n: F.nb(sansProf) }) : "") });
    }
    ["carrieres", "mouvements", "cavites"].forEach(function (t) {
      if (c.points.some(function (p) { return p.o.c === t; })) l.push({ forme: t, jeton: t, texte: _t("leg.auSol", { couche: F.t("soussol.couche." + t), m: _m(o.ecart / 2) }) });
    });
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
  function _reserve(c, o) {
    return _t(_fondVu(c) ? "reserveCouches" : "reserve") + (c.niveaux.length ? " " + _t("reservePlan") : "") + (o.relief === "lidar" ? " " + _t("reserveLidar") : "");
  }
  function _textes(c, o) {
    return {
      titre: _t("titreAB"), legende: _legende(c, o), formations: _formations(c), notes: _notes(c, o),
      sources: [_t("source.ign." + o.relief, { date: F.jour(o.dateIgn) })].concat(o.dateBrgm ? _t("source.brgm", { date: F.jour(o.dateBrgm) }) : [],
        c.points.length ? _t("source.brgmSol", { date: F.jour(o.dateSol) }) : []),
      axe: function (k) { return _m(c.L) + " · " + _grossissement(k); },
      alti: function (z, unite) { return F.nb(Math.round(z * 10) / 10 || 0) + (unite ? " m" : ""); },
      prof: function (f) { return _m(f.prof); },
      ecart: function (f) { return _t("aCote", { m: _m(f.e) }); },
      niveau: function (n) { return o.multi ? _t("niveauCourt", { n: _signe(n.niveau) }) : _t("galeries"); }
    };
  }

  // ── Contenu ──────────
  function _place(f) { return _t("liste.place", { d: _m(f.d), e: _m(f.e) }); }
  function _detail(c, f) {
    if (f.o.c !== "forages") return F.t("soussol.un." + f.o.c) + " · " + _place(f);
    const l = [_place(f)];
    if (f.passes) l.push(_t("liste.couches", { n: F.nb(f.passes.length) }));
    (f.vides || []).forEach(function (v) { l.push(_t("vide." + v.sorte, { toit: _cote(v.toit), sol: _cote(v.sol) })); });
    if (f.marques && f.marques.some(Boolean) && !f.vides.length) l.push(_t("vide.sansCote"));
    if (c.exclus && c.exclus[f.o.id]) l.push(_t("exclu." + c.exclus[f.o.id]));
    return l.join(" · ");
  }
  function _ligne(c, f, i) {
    return '<button type="button" class="kta-soussol-ligne" data-i="' + i + '"><i class="kta-soussol-forme" data-c="' + f.o.c + '"></i><span>' + esc(F.nomDe(f.o)) +
      '<small class="kta-tx-muted">' + esc(_detail(c, f)) + '</small></span><span class="kta-soussol-mesures"><b>' +
      esc(f.o.c !== "forages" ? "" : f.prof ? _m(f.prof) : _t("liste.sansProf")) + "</b></span></button>";
  }
  function _listeHtml(c, liste) {
    if (!liste.length) return "";
    const n = c.forages.length + c.points.length;
    const cle = c.points.length ? "liste.titreTous" : "liste.titre";
    return '<p class="kta-soussol-aide kta-coupe-dessines"></p><details class="kta-coupe-liste"><summary>' + esc(_t(cle, { n: F.nb(n) })) + "</summary>" +
      liste.map(function (f, i) { return _ligne(c, f, i); }).join("") +
      (n > liste.length ? '<p class="kta-soussol-aide">' + esc(_t("liste.reste", { n: F.nb(liste.length) })) + "</p>" : "") + "</details>";
  }
  // Bouton à icône seule, nommé pour la lecture d'écran.
  function _icone(geste, ico, cle) {
    return '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-coupe="' + geste + '" title="' + esc(_t(cle)) + '" aria-label="' + esc(_t(cle)) + '">' + F.ico(ico) + "</button>";
  }
  function _html(c, T, o, liste, onglet) {
    return F.tete("m-sol-relief", T.titre, o.avert, _icone("carte", "map", "carteEntiere") + _icone("agrandir", "maximize", "agrandir") + _icone("reduire", "panels-top-left", "reduire") +
        '<button type="button" class="kta-panneau-close" data-coupe="quitter" aria-label="' + esc(_t("fermer")) + '">✕</button>') +
      '<p class="kta-coupe-perimee kta-tx-warn" role="status" hidden>' + esc(_t("perimee")) + "</p>" +
      '<div class="kta-coupe-corps">' + _vueHtml(c) + '<div class="kta-coupe-cote"><div class="kta-coupe-etat" role="status">' + o.etat + "</div>" +
        F.onglets("kta-coupe", _t("titreAB"), [
          { id: "lecture", html: _lectureHtml(c, o) },
          { id: "couches", html: _couchesHtml(c, T) },
          { id: "reglages", html: _reglagesHtml(c, o), nb: o.nbManques },
          { id: "infos", html: _infosHtml(c, T, o, liste), nb: _notesInfos(T, o).length }
        ].map(function (x) { return Object.assign(x, { texte: _t("onglet." + x.id) }); }), onglet) + "</div></div>" +
      '<div class="kta-coupe-retour"><span class="kta-coupe-nom"></span>' + btn("retour", F.ico("m-sol-relief") + " " + esc(_t("retour")), "kta-btn-primary") + "</div>";
  }
  function _vueHtml(c) {
    return '<div class="kta-coupe-vue" role="slider" tabindex="0" aria-label="' + esc(_t("repere")) + '" aria-valuemin="0" aria-valuemax="' + Math.round(c.L) +
        '"><canvas aria-hidden="true"></canvas><i class="kta-coupe-curseur"><b hidden></b></i><i class="kta-coupe-marque" hidden></i></div>';
  }
  // Le repère, ce qui est touché, puis ce qu'on fait de la coupe.
  function _lectureHtml(c, o) {
    return '<p class="kta-coupe-lecture" aria-live="polite"></p>' +
      (c.forages.length || c.points.length || c.fond ? '<div class="kta-coupe-passe" role="status"></div>' : "") +
      '<div class="kta-coupe-actions">' + o.bloc.bouton +
        '<button type="button" class="kta-btn ' + (o.bloc.bouton ? "kta-btn-ghost" : "kta-btn-primary") + '" data-coupe="image" title="' + esc(_t("image")) + '" aria-label="' + esc(_t("image")) + '">' +
        F.ico("save") + " " + esc(_t("imageCourt")) + "</button>" + btn("refaire", esc(_t("refaire")), "kta-btn-ghost") + "</div>" + o.bloc.note + o.galeries;
  }
  // Ce qu'il ne faut pas faire dire au dessin, avant la légende : en dessous, une longue légende le cacherait.
  function _solidite(c) { return _t(_fondVu(c) ? "solidite.couches" : "solidite.sans"); }
  function _couchesHtml(c, T) {
    return '<p class="kta-coupe-solidite"><span>' + esc(_solidite(c)) + '</span> <button type="button" data-onglet-vers="infos">' + esc(_t("lireSuite")) + "</button></p>" +
      '<div class="kta-coupe-legendes">' + _legendesHtml(T) + "</div>";
  }
  function _reglagesHtml(c, o) {
    return o.puces + o.ecarts +
      (c.fond ? '<label class="kta-coupe-fond-choix"><input type="checkbox" name="kta-coupe-fond"' + (_montrerFond ? " checked" : "") + "><span>" +
        esc(_t("fond")) + '<small class="kta-tx-muted">' + esc(_t("fondAide")) + "</small></span></label>" : "") + o.manques + o.point;
  }
  function _notesInfos(T, o) { return T.notes.filter(function (x) { return o.pannes.indexOf(x) < 0; }); }
  function _infosHtml(c, T, o, liste) {
    return (o.recu ? F.ligneMessage(o.recu, "kta-soussol-date") : "") + _notesInfos(T, o).map(function (x) { return F.ligneMessage(x); }).join("") +
      '<p class="kta-coupe-reserve">' + esc(_reserve(c, o)) + "</p>" + o.bloc.infos +
      (o.plan ? '<p class="kta-soussol-aide">' + esc(_t("imagePlan")) + "</p>" : "") + _listeHtml(c, liste) +
      '<p class="kta-soussol-source">' + T.sources.map(esc).join("<br>") + " (" + window.KtaFondsCarte.LIEN_LICENCE_OUVERTE + ")</p>";
  }
  function _cleCouche(r) { return '<i class="kta-coupe-cle" data-jeton="couche" style="background:var(--kta-couche-' + (r + 1) + ')"></i>'; }
  function _legendesHtml(T) {
    return (T.formations.length ? '<p class="kta-coupe-sous-titre">' + esc(_t("leg.formations")) + '</p><ul class="kta-coupe-legende kta-coupe-formations">' +
      T.formations.map(function (x) { return '<li data-rang="' + x.rang + '">' + _cleCouche(x.rang) + "<span>" + esc(x.texte) + "</span></li>"; }).join("") + "</ul>" : "") +
      '<ul class="kta-coupe-legende">' + T.legende.map(function (x) {
        const auSol = ["carrieres", "mouvements", "cavites"].indexOf(x.jeton) >= 0;
        return "<li><i class=" + (auSol ? '"kta-soussol-forme" data-c="' : '"kta-coupe-cle" data-jeton="') + x.jeton + '"></i><span>' + esc(x.texte) + "</span></li>";
      }).join("") + "</ul>";
  }

  // ── Ce qui est choisi ──────────
  // Cote d'une passe : au décimètre, comme le BRGM les donne.
  function _cote(v) { return F.nb(Math.round(v * 100) / 100) + " m"; }
  function _entre(a, b) { return _t("passe.entre", { a: _cote(a), b: _cote(b) }); }
  function _objet(x) { return x && (x.f || x.p) || null; }
  // La passe lue, sans son forage : formation, cotes, ce que le forage en dit.
  function _passeHtml(f, i) {
    const p = f.passes[i], r = f.rangs[i], n = f.passes.length;
    const dir = function (geste, ico, cle, off) {
      return '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-passe="' + geste + '" title="' + esc(_t(cle)) + '" aria-label="' + esc(_t(cle)) + '"' +
        (off ? " disabled" : "") + ">" + F.ico(ico) + "</button>";
    };
    return '<div class="kta-coupe-passe-tete"><span>' + (r === null ? '<i class="kta-coupe-cle" data-jeton="sans"></i>' : _cleCouche(r)) + " <b>" +
        esc(r === null ? _t("passe.sansFormation") : r + 1 + ". " + nomFormation(r)) + "</b><br>" + esc(_entre(p.a, p.b) + " · " + _t("passe.rang", { i: i + 1, n: n })) +
        (f.marques[i] ? ' · <b class="kta-tx-warn">' + esc(_t("passe." + f.marques[i])) + "</b>" : "") + "</span>" +
        dir("-1", "chevron-up", "passe.dessus", !i) + dir("1", "chevron-down", "passe.dessous", i === n - 1) + "</div>" +
      '<p class="kta-tx-muted">' + esc(p.texte ? _t("passe.texte", { texte: p.texte }) : _t("passe.sansTexte")) + "</p>";
  }
  function _choixHtml(v) {
    const x = v.choix, q = _objet(x);
    const aide = v.D.forages.length + v.D.points.length ? "passe.aide" : "passe.aideFond";
    if (!x) return '<p class="kta-tx-muted">' + esc(_t(aide)) + "</p>";
    if (!q) {
      return "<p>" + _cleCouche(x.k) + " <b>" + esc(x.k + 1 + ". " + nomFormation(x.k)) + "</b></p><p>" + esc(_t("passe.suppose") + " " + _entre(x.a, x.b)) + "</p>";
    }
    return '<div class="kta-coupe-objet"><i class="kta-soussol-forme" data-c="' + q.o.c + '"></i><span>' + esc(F.nomDe(q.o)) + '<small class="kta-tx-muted">' + esc(_place(q)) + "</small></span>" +
        btn("carte", F.ico("map") + " " + esc(_t("carte")), "kta-btn-ghost kta-btn-small") + _icone("fiche", "info", "fiche") + "</div>" +
      (q.passes ? _passeHtml(q, x.i) : "<p>" + esc(x.p ? F.t("soussol.un." + q.o.c) + ". " + _t("choix.auSol") : q.prof ? _t("choix.forage", { m: _m(q.prof) }) : _t("choix.forageSans")) + "</p>");
  }
  function _direChoix(v) {
    const e = v.racine.querySelector(".kta-coupe-passe"), q = _objet(v.choix);
    if (e) e.innerHTML = _choixHtml(v);
    // La légende montre la formation touchée.
    const rang = !v.choix ? null : q ? (q.passes ? q.rangs[v.choix.i] : null) : v.choix.k;
    v.racine.querySelectorAll(".kta-coupe-formations li").forEach(function (li) { li.classList.toggle("kta-coupe-touchee", rang !== null && Number(li.getAttribute("data-rang")) === rang); });
    v.racine.querySelector(".kta-coupe-nom").innerHTML = q ? '<i class="kta-soussol-forme" data-c="' + q.o.c + '"></i> ' + esc(F.nomDe(q.o))
      : esc(v.T.titre + " · " + _m(v.D.L));
  }
  // `poser` : le geste est fini, la carte peut venir au forage s'il n'y est pas visible.
  function _choisir(v, choix, poser) {
    const a = v.choix, q = _objet(choix);
    const meme = a === choix || (a && choix && _objet(a) === q && a.i === choix.i && a.k === choix.k);
    if (!meme) {
      v.choix = choix;
      if (choix && v.onglet !== "couches") _ouvrir(v, "lecture");       // ce qu'on touche se lit tout de suite, ou s'allume dans la légende
      _direChoix(v);
      if (q) {
        v.d = q.d;
        // Choisi ailleurs que sur le dessin, où il n'avait pas trouvé place : redessiné, lui d'abord.
        if (v.geo && v.geo.dessines.concat(v.geo.points).indexOf(q) < 0) { v.dabord = q; _peindre(v); }
      }
      _placerRepere(v);
    }
    if (!meme || poser) v.o.surChoix(q ? q.o : null, !!poser);
  }
  // Ce que le doigt touche de plus près : une passe, un forage sans couches, un point au sol. → choix | null
  function _toucher(v, x, y) {
    const g = v.geo;
    let mieux = null, pres = Infinity;
    const essayer = function (e, max, choix) { if (e <= max && e < pres) { pres = e; mieux = choix; } };
    g.points.forEach(function (p) { essayer(Math.max(0, Math.hypot(g.x(p.d) - x, g.ySol(p.d) - y) - 8), 8, { p: p }); });
    g.dessines.forEach(function (f) {
      const e = Math.abs(g.x(f.d) - x), z = C.tete(v.D, f), hors = function (h, b) { return y < h ? h - y : y > b ? y - b : 0; };
      if (z === null) return;
      if (f.passes) f.passes.forEach(function (p, i) { essayer(Math.hypot(Math.max(0, e - g.large / 2), hors(g.y(z - p.a), g.y(z - p.b))), 14, { f: f, i: i }); });
      else essayer(Math.hypot(e, hors(g.y(z) - 5, f.prof ? Math.min(g.bas, g.y(z - f.prof)) : g.y(z) + 5)), 12, { f: f });
    });
    return mieux;
  }
  // La formation supposée sous le doigt → { k, a, b } | null
  function _fondSous(v, x, y) {
    if (!_fondVu(v.D)) return null;
    const g = v.geo, d = g.d(x), q = v.D.fond.reduce(function (a, b) { return Math.abs(b.d - d) < Math.abs(a.d - d) ? b : a; }), sol = C.altitudeA(v.D.profil, q.d);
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
  // Le même élément d'un contenu refait : le clavier y reste.
  function _cle(e) {
    return ["data-coupe", "data-passe", "data-c", "data-i", "data-onglet", "data-panneau"].map(function (a) { return e.hasAttribute(a) ? "[" + a + '="' + e.getAttribute(a) + '"]' : ""; }).join("") ||
      (e.name ? '[name="' + e.name + '"]' + (e.type === "radio" ? '[value="' + e.value + '"]' : "") : e.className === "kta-coupe-vue" ? ".kta-coupe-vue" : "");
  }
  // Le choix d'avant, retrouvé dans des forages et des points refaits.
  function _retrouver(c, x) {
    const a = _objet(x), l = a ? c.forages.concat(c.points) : [], q = l.find(function (y) { return y.o.c === a.o.c && y.o.id === a.o.id && y.d === a.d; });
    return !q ? null : x.p ? { p: q } : q.passes ? { f: q, i: Math.min(x.i || 0, q.passes.length - 1) } : { f: q };
  }
  function montrer(cadre, c, o) {
    const neuf = !_vue;
    if (neuf) _creer(_depart(c));
    const v = _vue, r = v.racine, actif = r.contains(document.activeElement) ? _cle(document.activeElement) : "", details = r.querySelector("details");
    if (!neuf) _garderHaut(v);
    const choisi = _objet(v.choix);
    v.D = c; v.o = o; v.T = _textes(c, o); v.taille = "";
    v.choix = _retrouver(c, v.choix);
    v.dabord = _objet(v.choix);
    v.liste = c.forages.concat(c.points).sort(function (a, b) { return a.e - b.e; }).slice(0, LISTE_MAX);
    r.innerHTML = _html(c, v.T, o, v.liste, v.onglet);
    if (r.parentNode !== cadre) { cadre.textContent = ""; cadre.appendChild(r); }
    if (details && details.open && r.querySelector("details")) r.querySelector("details").open = true;
    _rendreHaut(v);
    _direChoix(v);
    _dessiner(v);
    if (v.obs) { v.obs.disconnect(); v.obs.observe(r.querySelector(".kta-coupe-vue")); }
    const e = neuf || actif ? r.querySelector(neuf ? ".kta-coupe-vue" : actif) : null;
    if (e) e.focus({ preventScroll: true });
    if (choisi && !v.choix) o.surChoix(null, false);
  }
  function _creer(d) {
    const v = _vue = { racine: document.createElement("div"), geo: null, d: d, choix: null, dabord: null, taille: "", onglet: ONGLETS[0], hauts: {}, tenu: null, obs: null, fin: null };
    v.racine.className = "kta-coupe-racine";
    v.racine.setAttribute("role", "region");
    v.racine.setAttribute("aria-label", _t("titreAB"));
    let attendu = 0;
    const redessiner = function () { if (!attendu) attendu = requestAnimationFrame(function () { attendu = 0; if (_vue === v) _dessiner(v); }); };
    if (typeof ResizeObserver === "function") { v.obs = new ResizeObserver(redessiner); v.fin = function () { v.obs.disconnect(); }; }
    else { window.addEventListener("resize", redessiner); v.fin = function () { window.removeEventListener("resize", redessiner); }; }
    _brancher(v);
  }
  // Redessine si la place a changé ; cachée (carte entière), elle n'en a pas et le dessin reste.
  function _dessiner(v) {
    const z = v.racine.querySelector(".kta-coupe-vue"), t = z.clientWidth + "x" + z.clientHeight;
    if (!z.clientWidth || v.taille === t) return;
    v.taille = t;
    _peindre(v);
    _placerRepere(v);
  }
  // 🩸 Un élément caché oublie son défilement : retenu avant de le cacher.
  function _panneau(v) { return v.racine.querySelector('[data-panneau="' + v.onglet + '"]'); }
  function _garderHaut(v) { const c = _panneau(v); if (c.clientHeight) v.hauts[v.onglet] = c.scrollTop; }
  function _rendreHaut(v) { _panneau(v).scrollTop = v.hauts[v.onglet] || 0; }
  function _ouvrir(v, id) {
    if (v.onglet === id) return;
    v.onglet = id;
    F.ouvrirOnglet(v.racine, id, v.hauts);
  }
  // Autour d'un changement de forme (la classe est posée par `changer`) : défilement rendu, clavier sur le bouton du retour.
  function forme(changer, geste) {
    const v = _vue, dedans = v.racine.contains(document.activeElement);
    _garderHaut(v);
    changer();
    _rendreHaut(v);
    const b = dedans && v.racine.querySelector('[data-coupe="' + geste + '"]');
    if (b) b.focus({ preventScroll: true });
    _dessiner(v);
  }
  // Objet touché sur la carte : choisi ici s'il est à la coupe. → oui ou non
  function choisir(o) {
    const v = _vue, q = v && v.D.forages.concat(v.D.points).find(function (x) { return x.o === o || (!!o.id && x.o.c === o.c && x.o.id === o.id); });
    if (!q) return false;
    _montrerObjet(v, q);
    return true;
  }
  function _montrerObjet(v, q) {
    _ouvrir(v, "lecture");
    v.hauts.lecture = _panneau(v).scrollTop = 0;
    _choisir(v, q.o.c !== "forages" ? { p: q } : q.passes ? { f: q, i: v.choix && v.choix.f === q ? v.choix.i : 0 } : { f: q }, true);
  }
  // La ligne bouge : ce qui est montré n'est plus sa coupe, et c'est dit dessus.
  function perimer(oui) {
    if (!_vue) return;
    _vue.racine.classList.toggle("kta-coupe-perime", oui);
    _vue.racine.querySelector(".kta-coupe-perimee").hidden = !oui;
  }
  // Couches supposées montrées ou non : dessin, légende et réserve changent ensemble.
  function _changerFond(v, oui) {
    _montrerFond = oui;
    v.T = _textes(v.D, v.o);
    if (v.choix && v.choix.k !== undefined) v.choix = null;
    v.racine.querySelector(".kta-coupe-legendes").innerHTML = _legendesHtml(v.T);
    v.racine.querySelector(".kta-coupe-reserve").textContent = _reserve(v.D, v.o);
    v.racine.querySelector(".kta-coupe-solidite span").textContent = _solidite(v.D);
    _direChoix(v);
    _peindre(v);
    _placerRepere(v);
  }
  function fermer() {
    if (!_vue) return;
    _vue.fin();
    _vue.racine.remove();
    _vue = null;
  }

  // ── Dessin et repère ──────────
  function _peindre(v) {
    const zone = v.racine.querySelector(".kta-coupe-vue"), cv = zone.querySelector("canvas"), l = zone.clientWidth, h = zone.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1);
    if (!l) return;
    cv.width = Math.round(l * dpr); cv.height = Math.round(h * dpr);
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    v.geo = D.tracer(ctx, { x: 0, y: 0, l: l, h: h }, v.D, v.T, D.teintes(), { fond: _fondVu(v.D), dabord: v.dabord });
    const e = v.racine.querySelector(".kta-coupe-dessines"), n = v.geo.dessines.length, tous = v.D.forages.length, ns = v.geo.points.length, tousSol = v.D.points.length;
    if (e) e.textContent = (n < tous ? _t("dessines", { n: F.nb(n), tous: F.nb(tous) }) + " " : "") + (ns < tousSol ? _t("dessinesSol", { n: F.nb(ns), tous: F.nb(tousSol) }) : "");
  }
  // Repère sur le point au sol choisi : son nom est juste dessous, celui d'un forage voisin se lirait comme le sien.
  function _lire(v, R, tol) {
    const l = [_t("lu.place", { m: _m(v.d) }), R.z === null ? _t("lu.solInconnu") : _t("lu.sol", { z: F.nb(Math.round(R.z)) + " m" })];
    R.niveaux.forEach(function (n) {
      const nom = _nomNiveau(v.o, n.niveau);
      if (n.ep !== null) l.push(n.ep > 0 ? _t("niv.une", { niveau: nom, m: _m(n.ep) }) : _t("niv.dehors", { niveau: nom }));
    });
    const f = R.forage, p = v.choix && v.choix.p;
    if (f && !(p && Math.abs(p.d - v.d) <= tol)) {
      const x = { nom: F.nomDe(f.o), m: f.prof ? _m(f.prof) : "", e: _m(f.e) };
      l.push(f.prof ? _t("lu.forage", x) : _t("lu.forageSans", x));
    }
    return l.join(" · ");
  }
  // Cadre doré de la passe choisie, anneau d'un forage sans couches ou d'un point au sol.
  function _placerMarque(v) {
    const e = v.racine.querySelector(".kta-coupe-marque"), x = v.choix, q = _objet(x), g = v.geo, z = q ? (x.p ? C.altitudeA(v.D.profil, q.d) : C.tete(v.D, q)) : null;
    e.hidden = z === null;
    if (z === null) return;
    const rond = !q.passes, r = 11, y = x.p ? g.ySol(q.d) : g.y(z);
    const p = rond ? null : q.passes[x.i], a = rond ? y - r : Math.min(g.bas, g.y(z - p.a)), h = rond ? 2 * r : Math.max(4, Math.min(g.bas, g.y(z - p.b)) - a);
    const l = rond ? 2 * r : g.large + 4;
    e.classList.toggle("kta-coupe-marque-rond", rond);
    e.style.transform = "translate(" + (g.x(q.d) - l / 2) + "px," + a + "px)";
    e.style.width = l + "px"; e.style.height = h + "px";
  }
  function _placerRepere(v) {
    v.o.surRepere(v.d);
    if (!v.geo) return;
    _placerMarque(v);
    const zone = v.racine.querySelector(".kta-coupe-vue"), i = zone.querySelector("i"), b = i.querySelector("b"), l = zone.clientWidth;
    const tol = v.D.L / l * TOUCHER, R = C.lecture(v.D, v.d, tol), x = v.geo.x(v.d), haut = R.z === null ? v.geo.haut : v.geo.y(R.z);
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
    const texte = _lire(v, R, tol), x1 = v.choix && v.choix.i !== undefined ? v.choix : null;
    v.racine.querySelector(".kta-coupe-lecture").textContent = texte;
    zone.setAttribute("aria-valuenow", String(Math.round(v.d)));
    zone.setAttribute("aria-valuetext", texte + (x1 ? " · " + (x1.f.rangs[x1.i] === null ? _t("passe.sansFormation") : nomFormation(x1.f.rangs[x1.i])) + ", " +
      _entre(x1.f.passes[x1.i].a, x1.f.passes[x1.i].b) + (x1.f.passes[x1.i].texte ? ", " + x1.f.passes[x1.i].texte : "") : ""));
  }
  // Doigt, souris, flèches ; haut et bas passent d'une couche à l'autre du forage décrit le plus proche. Le geste vertical reste au
  // défilement (touch-action: pan-y). La souris qui survole déplace le repère sans rien choisir : elle va peut-être vers un bouton.
  function _brancher(v) {
    const r = v.racine, sur = function (n, f) { r.addEventListener(n, f); };
    const aller = function (d) { v.d = Math.max(0, Math.min(v.D.L, d)); _placerRepere(v); };
    const viser = function (e, zone, debut) {
      if (!v.geo) return;
      const b = zone.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
      aller(v.geo.d(x));
      if (v.tenu === null) return;
      const choix = _toucher(v, x, y);
      if (choix || debut) _choisir(v, choix || _fondSous(v, x, y), false);
    };
    F.brancherOnglets(r, function (id) { _ouvrir(v, id); });
    const zoneDe = function (e) { return e.target.closest(".kta-coupe-vue"); };
    sur("pointerdown", function (e) { const z = zoneDe(e); if (z) { v.tenu = e.pointerId; viser(e, z, true); } });
    sur("pointermove", function (e) { const z = zoneDe(e); if (z && (e.pointerId === v.tenu || (v.tenu === null && e.pointerType === "mouse"))) viser(e, z); });
    ["pointerup", "pointercancel"].forEach(function (n) {
      sur(n, function (e) {
        if (e.pointerId !== v.tenu) return;
        v.tenu = null;
        if (_objet(v.choix)) _choisir(v, v.choix, true);
      });
    });
    sur("change", function (e) { if (e.target.name === "kta-coupe-fond") _changerFond(v, e.target.checked); });
    sur("click", function (e) {
      const b = e.target.closest("button");
      if (!b || b.disabled) return;
      const pas = Number(b.getAttribute("data-passe"));
      if (pas) {
        _choisir(v, { f: v.choix.f, i: v.choix.i + pas }, true);
        const suite = r.querySelector('[data-passe="' + pas + '"]:not([disabled])') || r.querySelector("[data-passe]:not([disabled])");
        if (suite) suite.focus();
      } else if (b.getAttribute("data-coupe") === "image") _enregistrer(b, v);
      else if (b.hasAttribute("data-i")) _montrerObjet(v, v.liste[Number(b.getAttribute("data-i"))]);
    });
    sur("keydown", function (e) {
      if (!zoneDe(e)) return;
      const sens = { ArrowUp: -1, ArrowDown: 1 }[e.key], decrits = v.geo ? v.geo.dessines.filter(function (q) { return q.passes; }) : [];
      if (sens && decrits.length) {
        e.preventDefault();
        const ici = v.choix && v.choix.i !== undefined && Math.abs(v.choix.f.d - v.d) < 1 ? v.choix : null;
        const q = ici ? ici.f : decrits.reduce(function (a, b) { return Math.abs(b.d - v.d) < Math.abs(a.d - v.d) ? b : a; });
        _choisir(v, { f: q, i: ici ? Math.max(0, Math.min(q.passes.length - 1, ici.i + sens)) : 0 }, true);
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
    D.image(v.D, Object.assign({}, v.T, { notes: v.T.notes.concat(v.o.auSol, _reserve(v.D, v.o)), sources: v.T.sources.concat(_t("source.licence")) }), { fond: fond }).then(function (blob) {
      window.ktaEnregistrerFichier(blob, "MyKTAMap_Coupe_" + v.o.dateIgn.slice(0, 10) + ".png", function () { F.toast(_t("imageOk"), "success"); });
    }).catch(function (x) {
      console.warn("[Coupe] image :", x);
      F.toast(_t("imageRefusee"), "error");
    }).then(function () { b.disabled = false; });
  }

  window.KtaCoupeVue = {
    montrer: montrer, forme: forme, choisir: choisir, perimer: perimer, fermer: fermer, btn: btn, nomFormation: nomFormation,
    textes: function (c, o) { return { T: _textes(c, o), fond: _fondVu(c) }; },
    // Lecture pour le harnais : jamais une voie d'écriture.
    etat: function () { return _vue ? { D: _vue.D, T: _vue.T, d: _vue.d, choix: _vue.choix, objet: _objet(_vue.choix) && _objet(_vue.choix).o, fond: _fondVu(_vue.D), geo: _vue.geo, onglet: _vue.onglet, grossissement: _vue.geo ? _vue.geo.ech.grossissement : null } : null; }
  };
})();
