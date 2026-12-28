/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolCalage.js — caler la profondeur des niveaux d'un plan sur ce qu'un forage a rencontré (outil Sous-sol).
// Expose window.KtaSousSolCalage : fiche(hote, o) → ce que la fiche du forage ajoute, fermer, et le calcul pur (galeries,
//   calculer, autres, lireMetres). Hôte : sousSolPlan.js > _pourCalage { plan: { multi, table, niveaux, pieces(n), echelle,
//   px(o), fraction(o) }, fermerFiche, revenir(o), change }.
// ⚠️ contrat (décision produit) : le BRGM ne donne que la profondeur ATTEINTE par le forage, qui a pu traverser le vide et
//   continuer. Elle n'est jamais proposée comme celle du vide : l'utilisateur saisit ce qu'il a lu, et rien ne change sans
//   « Valider ». Deux forages en désaccord : il choisit, jamais de moyenne.
// ⚠️ contrat : on règle le SOL du niveau (toit lu + hauteur de galerie) ; tous les niveaux suivent (config.js >
//   decalerProfondeurs), hauteurs et écarts ne bougent pas.
// 🩸 Forage et calage du plan ont chacun quelques mètres d'erreur, plus qu'une galerie n'est large : la fiche dit où le
//   point tombe sans l'affirmer, et un point tout près d'une galerie compte (MARGE_M).
// Aucune requête ici. Garde-fou : scripts/check-calage-forage.js · doc : docs/architecture/vue-osm.md (Outil Sous-sol).

(function () {
  "use strict";

  const MARGE_M = 10;

  // ── Calcul ──────────
  // Distance (px) du point aux pièces convexes [[x, y]…] : 0 dedans, Infinity sans pièce.
  function _distance(pieces, p) {
    let min = Infinity;
    for (const pts of pieces) {
      let plus = false, moins = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const ax = pts[j][0], ay = pts[j][1], bx = pts[i][0] - ax, by = pts[i][1] - ay, l2 = bx * bx + by * by;
        const c = bx * (p.y - ay) - by * (p.x - ax);
        if (c > 0) plus = true; else if (c < 0) moins = true;
        const t = l2 ? Math.max(0, Math.min(1, ((p.x - ax) * bx + (p.y - ay) * by) / l2)) : 0;
        min = Math.min(min, Math.hypot(p.x - ax - t * bx, p.y - ay - t * by));
      }
      if (!(plus && moins)) return 0;
    }
    return min;
  }
  // Niveaux qui ont une galerie sous le point, ou à MARGE_M au plus, du plus haut au plus bas d'après leur sol RÉGLÉ (des
  // niveaux peuvent être entremêlés), ceux sans sol à la fin → { l: [{ niveau, sol | null, m }], choix } | null sans échelle.
  // `choix` : le plus haut de ceux où le point tombe dedans, sinon le plus haut des voisins. Un niveau réglé au-dessus de
  // la surface n'est pas sous le forage.
  function galeries(plan, p) {
    const t = plan.table(), l = [];
    for (const n of plan.niveaux()) {
      const pieces = plan.pieces(n), z = t[String(n)];
      if (pieces === null) return null;
      const m = _distance(pieces, p) / plan.echelle(), sol = Number.isFinite(z) ? z : null;
      if (m <= MARGE_M && !(sol > 0)) l.push({ niveau: n, sol: sol, m: m });
    }
    l.sort(function (a, b) {
      return a.sol === null || b.sol === null ? (a.sol === null) - (b.sol === null) || b.niveau - a.niveau : b.sol - a.sol || b.niveau - a.niveau;
    });
    const regles = l.filter(function (g) { return g.sol !== null; }), parmi = regles.length ? regles : l;
    return { l: l, choix: parmi.find(function (g) { return !g.m; }) || parmi[0] || null };
  }
  function _solDe(f) { return f.lu + (f.toit ? window.getNiveauVertical(f.niveau).hauteurM : 0); }
  // Table des sols si le vide lu est celui de ce niveau → { sol (m sous la surface), delta (> 0 : on descend), table,
  //   erreur: null | "surface" }, null si le niveau n'a pas de sol. "surface" : un plafond sortirait du sol.
  function calculer(table, f) {
    const sol = Math.round(_solDe(f) * 1000) / 1000, apres = window.decalerProfondeurs(table, f.niveau, -sol);
    if (!apres) return null;
    const delta = Math.round((table[String(f.niveau)] + sol) * 1000) / 1000;
    const sort = Object.keys(apres).some(function (k) {
      return Number.isFinite(apres[k]) && apres[k] + window.getNiveauVertical(Number(k)).hauteurM > 1e-6 && (delta < 0 || Number(k) === f.niveau);
    });
    return { sol: sol, delta: delta, table: apres, erreur: sort ? "surface" : null };
  }
  // Ce que les autres forages lus disent d'une table de sols → [{ f, ecart }] : `ecart` en m, > 0 si ce forage met la
  // galerie plus haut que la table.
  function autres(lus, id, table) {
    return lus.filter(function (f) { return f.id !== id && Number.isFinite(table[String(f.niveau)]); }).map(function (f) {
      return { f: f, ecart: Math.round((-table[String(f.niveau)] - _solDe(f)) * 100) / 100 };
    });
  }
  // « 35 », « 35,5 », « 35.5 m » → mètres ; NaN sinon.
  function lireMetres(txt) {
    const m = /^(\d{1,4}(?:[.,]\d{1,2})?)\s*m?$/i.exec(String(txt).trim()), v = m ? Number(m[1].replace(",", ".")) : 0;
    return v > 0 ? v : NaN;
  }

  window.KtaSousSolCalage = { MARGE_M: MARGE_M, galeries: galeries, calculer: calculer, autres: autres, lireMetres: lireMetres };
  const F = window.KtaSousSolFiches;
  if (!F) return;

  // ── Textes ──────────
  const esc = function (s) { return window.ktaEsc(s); };
  const _t = function (cle, p) { return F.t("calforage." + cle, p); };
  const _niv = function (n) { return (n > 0 ? "+" : "") + n; };
  function _m(v) {
    const cm = Math.round(v * 100);
    return window.formatDistance(cm / 100, cm % 10 ? 2 : cm % 100 ? 1 : 0);
  }
  // Sol réglé (négatif vers le bas) : « 20 m », ou « +3 m » au-dessus de la surface.
  function _sol(z) { return Number.isFinite(z) ? (z > 0 ? "+" : "") + _m(Math.abs(z)) : _t("nonRegle"); }
  function _cle(o) { return String(o.id || F.nomDe(o)); }
  function _luDe(id) { return window.getPlanCalageForage().lus.find(function (f) { return f.id === id; }) || null; }
  // `un` : "Mono" sur un plan à un niveau (textes sans numéro de niveau), sinon "".
  function _un(plan) { return plan.multi() ? "" : "Mono"; }
  function _phraseLu(f, un) { return _t((f.toit ? "luToit" : "luSol") + un, { m: _m(f.lu), niveau: _niv(f.niveau) }); }
  function _phraseEcart(x, un) {
    const p = { nom: x.f.nom || x.f.id, lu: _phraseLu(x.f, un), m: _m(Math.abs(x.ecart)) };
    return _t(!x.ecart ? "autre.accord" : x.ecart > 0 ? "autre.haut" : "autre.bas", p);
  }

  // ── Fiche du forage ──────────
  function fiche(hote, o) {
    if (o.c !== "forages") return null;
    const plan = hote.plan, g = galeries(plan, plan.px(o));
    if (!g) return null;
    const x = g.choix, textes = [], boutons = [], c = window.getPlanCalageForage(), lu = _luDe(_cle(o)), sert = !!lu && c.sert === lu.id, un = _un(plan);
    const p = x && { niveau: _niv(x.niveau), sol: _sol(x.sol), m: _m(Math.max(1, Math.round(x.m))) }, ou = x && x.m ? "pres" : "dedans";
    if (!x) textes.push(_t("aucune", { m: _m(MARGE_M) }));
    else {
      textes.push(_t(ou + (x.sol === null ? "SansSol" : "") + un, p));
      boutons.push(x.sol === null ? { geste: "saisir", ico: "m-niveaux", texte: F.t("coupeterrain.gal.saisir") }
        : { geste: "caler", ico: "m-niveaux", texte: _t(sert ? "btnRevoir" : "btnCaler") });
    }
    if (lu) textes.push(_t(sert ? "sert" : "note") + " " + _phraseLu(lu, un));
    if (sert && c.annulable) boutons.push({ geste: "annuler", ico: "undo-2", texte: _t("btnAnnuler") });
    if (x) textes.push(_t("approx"));
    return { textes: textes, boutons: boutons, agir: function (geste) {
      if (geste === "caler") _ouvrir(hote, o, g);
      else if (geste === "saisir") {
        hote.fermerFiche();
        window.ProfondeurNiveaux.ouvrirSaisie({ apres: function () { hote.change(); hote.revenir(o); } });
      } else if (geste === "annuler" && window.annulerCalageForage()) {
        F.toast(_t("annule"), "success");
        hote.change();
        hote.revenir(o);
      }
    } };
  }

  // ── Fenêtre ──────────
  let _fen = null;
  function _tableHtml(plan, avant, r, niveau) {
    const l = plan.niveaux().sort(function (a, b) { return b - a; }), multi = plan.multi();
    return '<table class="kta-calage-table"><thead><tr>' + (multi ? '<th scope="col">' + esc(_t("col.niveau")) + "</th>" : "") + '<th scope="col">' + esc(_t("col.avant")) +
      '</th><th scope="col">' + esc(_t("col.apres")) + "</th></tr></thead><tbody>" + l.map(function (n) {
        const z = avant[String(n)], regle = Number.isFinite(z);
        return "<tr" + (n === niveau ? ' class="kta-calage-vise"' : "") + ">" + (multi ? '<th scope="row">' + esc(_niv(n)) + "</th>" : "") + "<td>" + esc(_sol(z)) + "</td><td>" +
          (r && regle ? "<b>" + esc(_sol(r.table[String(n)])) + "</b>" : "—") + "</td></tr>";
      }).join("") + "</tbody></table>";
  }
  function _choixHtml(nom, legende, l, choisi) {
    return '<div class="kta-soussol-rayons kta-calage-choix" role="radiogroup" aria-label="' + esc(legende) + '"><span>' + esc(legende) + "</span>" +
      l.map(function (x) {
        return '<label><input type="radio" name="' + nom + '" value="' + x[0] + '"' + (x[0] === choisi ? " checked" : "") + "><span>" + esc(x[1]) + "</span></label>";
      }).join("") + "</div>";
  }
  function _corps(o, l, niveau, lu) {
    const p = function (txt, classe) { return '<p class="kta-calage-texte ' + (classe || "") + '">' + esc(txt) + "</p>"; };
    return p(_t(o.prof > 0 ? "intro" : "introSansProf", { m: _m(o.prof || 0) })) +
      p(o.coupe ? _t("coupe", { ref: o.id }) : _t("sansCoupe"), "kta-tx-muted") +
      (l.length > 1 ? _choixHtml("kta-calage-niveau", _t("galerie"), l.map(function (g) {
        return [String(g.niveau), _t(g.m ? "choixPres" : "choix", { niveau: _niv(g.niveau), sol: _sol(g.sol), m: _m(Math.max(1, Math.round(g.m))) })];
      }), String(niveau)) : "") +
      _choixHtml("kta-calage-mode", _t("mode"), [["toit", _t("toit")], ["sol", _t("sol")]], lu ? (lu.toit ? "toit" : "sol") : "") +
      '<label class="kta-calage-saisie"><span>' + esc(_t("saisie")) + '</span><input type="text" inputmode="decimal" autocomplete="off" class="kta-cfg-input" ' +
        'name="kta-calage-lu" maxlength="9" value="' + esc(lu ? String(lu.lu).replace(".", F.virgule()) : "") + '"></label>' +
      '<div class="kta-calage-apercu" role="status"></div>' +
      '<div class="kta-coupe-actions">' +
        '<button type="button" class="kta-btn kta-btn-primary" data-calage="valider">' + esc(_t("btnValider")) + "</button>" +
        '<button type="button" class="kta-btn kta-btn-ghost" data-calage="garder" hidden></button></div>';
  }
  function _ouvrir(hote, o, g) {
    const plan = hote.plan, id = _cle(o), point = plan.fraction(o), table = plan.table(), lu0 = _luDe(id), un = _un(plan);
    const l = g.l.filter(function (x) { return x.sol !== null; });
    const depart = lu0 && l.some(function (x) { return x.niveau === lu0.niveau; }) ? lu0.niveau : g.choix.niveau;
    fermer();
    hote.fermerFiche();
    const f = _fen = window.ktaFenetre({ id: "kta-soussol-calage", titre: _t("titre"), icone: "m-niveaux", largeur: 460,
      corps: _corps(o, l, depart, lu0), onClose: function () { if (_fen === f) { _fen = null; hote.revenir(o); } } });
    const c = f.corps, coche = function (nom) { const e = c.querySelector('input[name="' + nom + '"]:checked'); return e ? e.value : ""; };
    const champ = c.querySelector('[name="kta-calage-lu"]'), valider = c.querySelector('[data-calage="valider"]'), garder = c.querySelector('[data-calage="garder"]');
    const lire = function () {
      const v = lireMetres(champ.value), mode = coche("kta-calage-mode"), n = coche("kta-calage-niveau");
      return mode && v > 0 ? { id: id, nom: F.nomDe(o), niveau: n === "" ? l[0].niveau : Number(n), lu: v, toit: mode === "toit" } : null;
    };
    const maj = function () {
      const x = lire(), r = x && calculer(table, x), n = x ? x.niveau : Number(coche("kta-calage-niveau") || l[0].niveau), k = window.getPlanCalageForage();
      const dit = [], ligne = function (txt, classe) { dit.push('<div class="kta-calage-ligne ' + (classe || "") + '">' + esc(txt) + "</div>"); };
      const ok = !!r && !r.erreur, ecarts = ok ? autres(k.lus, id, r.table) : [];
      if (!x) ligne(_t(champ.value.trim() && !(lireMetres(champ.value) > 0) ? "illisible" : "attend"), "kta-tx-muted");
      if (r) {
        if (x.toit) ligne(_t("calcul", { lu: _m(x.lu), h: _m(window.getNiveauVertical(n).hauteurM), sol: _m(r.sol) }));
        if (r.erreur) ligne(_t("surface"), "kta-tx-err");
        else ligne(_t(!r.delta ? "pareil" : (r.delta > 0 ? "descend" : "monte") + un, { m: _m(Math.abs(r.delta)) }));
        if (o.prof > 0 && x.lu > o.prof) ligne(_t("tropProfond", { m: _m(o.prof) }), "kta-tx-warn");
      }
      ecarts.forEach(function (e) { ligne(_phraseEcart(e, un), e.ecart ? "kta-tx-warn" : "kta-tx-muted"); });
      if (ok) {
        const p0 = window.getPlanPointSol(), ici = p0 && Math.abs(p0.fx - point.fx) < 1e-6 && Math.abs(p0.fy - point.fy) < 1e-6;
        if (!ici) ligne(_t(p0 ? "pointChange" : "point"), "kta-tx-muted");
      }
      c.querySelector(".kta-calage-apercu").innerHTML = _tableHtml(plan, table, ok ? r : null, n) + dit.join("");
      valider.disabled = !ok;
      // Un autre forage sert et ne dit pas la même chose : le choix est à l'utilisateur.
      const autre = k.sert && k.sert !== id ? ecarts.find(function (e) { return e.f.id === k.sert && e.ecart; }) : null;
      garder.hidden = !autre;
      if (autre) garder.textContent = _t("btnGarder", { nom: autre.f.nom || autre.f.id });
      valider.textContent = _t(autre ? "btnCeluici" : "btnValider");
    };
    // 🩸 « input » seul : « change » part quand le champ perd le focus, donc entre l'appui et le relâché sur « Valider » ;
    // le texte du bouton récrit à ce moment, WebKit n'émet pas le clic.
    f.on(c, "input", maj);
    f.delegate(c, "click", "[data-calage]", function () {
      const x = lire(), r = x && calculer(table, x);
      if (!r || r.erreur) return;
      if (this.getAttribute("data-calage") === "garder") {
        window.noterForageLu(null, x);
        F.toast(_t("gardee"), "success");
      } else if (window.calerPlanSurForage(null, r.table, point, x)) {
        F.toast(_t("fait" + un, { niveau: _niv(x.niveau), m: _m(r.sol) }), "success");
        hote.change();
      }
      f.close();
    });
    maj();
  }
  // Fermée par l'outil (plan quitté, calage GPS modifié) : la fiche ne revient pas.
  function fermer() { const f = _fen; _fen = null; if (f) f.close(); }

  Object.assign(window.KtaSousSolCalage, { fiche: fiche, fermer: fermer });
})();
