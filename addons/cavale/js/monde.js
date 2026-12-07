/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// addons/cavale/js/monde.js — le monde de Cavale : passants (de POI en POI, fuient un délit, témoignent), policiers à pied
// (poursuivent, tirent), voitures qui circulent le long des tracés (le volume véhicule de la vue : ctx.modele), voitures
// de police (même volume, gyrophare deux tons et éclat blanc, déposent deux agents), munitions aux POI.
// Expose window.KtaAddons.cavaleMonde = { REGLES, peupler, dessiner, changerNiveau, recaler, animer, temoins, cibles,
// toucher, disperser, sireneLaPlusProche, liberer, etat, poserEssai }.
// Personnages : silhouettes basses en polygones (addons/commun/js/corps.js), sans sang : touché à mort = tombe, puis
// disparaît. Déplacements : cartes des distances (addons/commun/js/reseau.js) — une vers le joueur (police, fuite),
// une par POI de destination (passants), faites à la demande ; règle du pas de la vue (ctx.bloque) près du joueur
// seulement. Pensée à 15 Hz, nombre de personnages et de voitures borné (téléphone).
// ⚠️ contrat : rien n'apparaît dans un remblais, un effondrement ni une zone inaccessible (reseau.placeOk), ni à vue
// du joueur (apparition hors de sa ligne de vue quand c'est possible). Les voitures ne roulent que sur les tracés du
// niveau et freinent devant le joueur ou un passant (personne n'est renversé : lot « en voiture »).
// 🩸 Reprise du contexte WebGL : géométries et matériaux morts avec l'ancien contexte (jamais dispose()), tout est refait.

(function () {
  "use strict";

  const REGLES = {
    penseHz: 15, regleM: 25, populationMs: 1000,
    passants: { max: 8, vitesse: 1.25, fuite: 2.8, fuiteS: 8, attenteS: [2, 6], vueM: 20, entendreM: 14,
      arriveeM: 1.5, pv: 1, eloignesM: 15 },
    // Policiers à pied par cran de recherche (0 à 5), dépôts des voitures compris, plafond `max`.
    policiers: { parCran: [0, 1, 2, 3, 4, 6], max: 6, vitesse: 1.9, parCranV: 0.22, vitesseMax: 3.0, vueM: 25,
      porteeM: 18, premierS: 0.8, cadenceS: 1.5, cadenceParCran: 0.12, cadenceMin: 0.7, precision: 0.6, parM: 0.02,
      precisionMin: 0.15, pv: 3, apparitionM: [22, 40], contactM: 1.2, quitteM: 30 },
    voitures: { civiles: 3, vitesse: 4, police: [0, 0, 1, 1, 2, 2], vitessePolice: 6.5, deposerM: 14, voitM: 22,
      freinM: 4.5, largeurM: 1.3, apparitionM: [20, 45], quitteM: 40,
      couleurs: ["#7a3b2e", "#3e5a3a", "#8c8a7e", "#5b4a6a", "#6b5a3a"], police: "#1d2c52" },
    // Gyrophare : deux tons (bleu, rouge) et un éclat blanc, `pasMs` par temps.
    gyrophare: { pasMs: 170, suite: ["b", "r", "b", "r", "w"] },
    munitions: { max: 6, gainPistolet: 12, gainCartouches: 4, rayonM: 1, loinM: 5, partPistolet: 0.65 },
    chuteMs: 600, disparaitMs: 2600
  };
  const COULEURS = {
    passants: [0x6d5a43, 0x4f5d6e, 0x7a4e4e], pantalon: 0x2e2f33, peau: 0xb58a68,
    police: 0x22407f, policePantalon: 0x16213c, lampe: 0xe8e0a0, eclair: 0xffd36b,
    socle: 0x18191c, bleu: 0x2a5cff, rouge: 0xff2a2a, blanc: 0xf2f2ff, pistolet: 0x2b2d33, cartouches: 0x8a2a22,
    bande: 0xd8b25a
  };

  function _C() { return window.KtaAddonsCommun; }
  function _R() { return window.KtaAddonsCommun.reseau; }
  function _d(a, b, sc) { return Math.hypot(a.x - b.x, a.y - b.y) / sc; }
  function _hasard(a, b) { return a + Math.random() * (b - a); }

  // ── Gabarits (géométries et matériaux partagés) ─────────────────────────────────────────────────────

  function _gabarits(p, ctx) {
    const T = ctx.THREE, C = _C().corps, h = Math.min(1.75, ctx.hauteur * 0.85);
    const g = {
      passants: COULEURS.passants.map(function (c) {
        return C.gabarit(T, { haut: h, tenue: c, pantalon: COULEURS.pantalon, peau: COULEURS.peau, tete: "nue" });
      }),
      policier: C.gabarit(T, { haut: h, tenue: COULEURS.police, pantalon: COULEURS.policePantalon, peau: COULEURS.peau,
        tete: "casquette", lampe: COULEURS.lampe }),
      voitures: {}, h: h,
      socle: new T.BoxGeometry(0.9, 0.08, 0.3), feu: new T.BoxGeometry(0.32, 0.12, 0.22),
      eclair: new T.BoxGeometry(0.08, 0.08, 0.08),
      pistolet: new T.BoxGeometry(0.28, 0.12, 0.2), cartouches: new T.BoxGeometry(0.3, 0.16, 0.18),
      bande: new T.BoxGeometry(0.31, 0.04, 0.19)
    };
    const lam = function (c) { return new T.MeshLambertMaterial({ color: c }); };
    const nu = function (c) { return new T.MeshBasicMaterial({ color: c }); };
    const m = { corps: new T.MeshLambertMaterial({ vertexColors: true }), socle: lam(COULEURS.socle),
      bleu: nu(COULEURS.bleu), rouge: nu(COULEURS.rouge), blanc: nu(COULEURS.blanc), eclair: nu(COULEURS.eclair),
      pistolet: lam(COULEURS.pistolet), cartouches: lam(COULEURS.cartouches), bande: lam(COULEURS.bande) };
    p.gab = { g: g, m: m };
  }

  function _geoVoiture(p, ctx, couleur) {
    const g = p.gab.g;
    if (!g.voitures[couleur]) g.voitures[couleur] = ctx.modele("vehicule", { carrosserie: couleur });
    return g.voitures[couleur];
  }

  function _libererGabarits(p) {
    const G = p.gab;
    if (!G) return;
    const C = _C().corps;
    G.g.passants.forEach(C.liberer);
    C.liberer(G.g.policier);
    Object.keys(G.g.voitures).forEach(function (k) { if (G.g.voitures[k]) G.g.voitures[k].dispose(); });
    ["socle", "feu", "eclair", "pistolet", "cartouches", "bande"].forEach(function (k) { G.g[k].dispose(); });
    Object.keys(G.m).forEach(function (k) { G.m[k].dispose(); });
  }

  // ── Maillages ───────────────────────────────────────────────────────────────────────────────────────

  function _maillage(p, ctx, o) {
    const T = ctx.THREE, G = p.gab, C = _C().corps;
    if (o.type === "passant" || o.type === "policier") {
      const gab = o.type === "policier" ? G.g.policier : G.g.passants[o.variante || 0];
      const r = C.monter(T, gab, G.m.corps);
      o.mesh = r.groupe; o.os = r.os;
      if (o.type === "policier") {
        const e = new T.Mesh(G.g.eclair, G.m.eclair);
        e.position.set(0.22, gab.h * 0.62, 0.3);
        e.visible = false;
        o.os.haut.add(e);
        o.os.eclair = e;
      }
    } else if (o.type === "voiture") {
      const grp = new T.Group(), corps = new T.Mesh(_geoVoiture(p, ctx, o.couleur), G.m.corps);
      grp.add(corps);
      if (o.police) {
        const h = 1.3, socle = new T.Mesh(G.g.socle, G.m.socle);
        socle.position.set(-0.2, h + 0.04, 0);
        socle.rotation.y = Math.PI / 2;
        const feux = { b: new T.Mesh(G.g.feu, G.m.bleu), r: new T.Mesh(G.g.feu, G.m.rouge),
          w: new T.Mesh(G.g.eclair, G.m.blanc) };
        feux.b.position.set(-0.2, h + 0.14, -0.25); feux.r.position.set(-0.2, h + 0.14, 0.25);
        feux.w.position.set(-0.2, h + 0.16, 0); feux.w.scale.set(2, 1.4, 2);
        grp.add(socle, feux.b, feux.r, feux.w);
        o.feux = feux;
      }
      o.mesh = grp;
    } else {
      const grp = new T.Group(), b = new T.Mesh(o.type === "pistolet" ? G.g.pistolet : G.g.cartouches,
        o.type === "pistolet" ? G.m.pistolet : G.m.cartouches);
      b.position.y = 0.15;
      grp.add(b);
      if (o.type === "cartouches") {
        const bd = new T.Mesh(G.g.bande, G.m.bande);
        bd.position.y = 0.17;
        grp.add(bd);
      }
      o.mesh = grp;
    }
    _placer(p, ctx, o);
    ctx.groupe.add(o.mesh);
  }

  function _sol(ctx, o) { return typeof ctx.sol === "function" ? ctx.sol(o.x, o.y) : 0; }

  function _placer(p, ctx, o) {
    if (!o.mesh) return;
    const sc = ctx.sc;
    o.mesh.position.set(o.x / sc, _sol(ctx, o) + (o.enfonce || 0), o.y / sc);
    if (o.type === "voiture") o.mesh.rotation.y = -(o.cap || 0);
    else if (o.face !== undefined) o.mesh.rotation.y = o.face;
  }

  function _retirer(o) {
    if (o.mesh && o.mesh.parent) o.mesh.parent.remove(o.mesh);
    o.mesh = null; o.os = null; o.feux = null;
  }

  function dessiner(p, ctx, neuf) {
    if (neuf) _gabarits(p, ctx);
    p.pnj.concat(p.voitures, p.objets).forEach(function (o) { o.mesh = null; _maillage(p, ctx, o); });
  }

  // ── Population ──────────────────────────────────────────────────────────────────────────────────────

  function peupler(p, ctx) {
    p.pnj = p.pnj || []; p.voitures = p.voitures || []; p.objets = p.objets || [];
    if (!p.gab) _gabarits(p, ctx);
    p.niveauMonde = ctx.niveau;
    p.pois = _R().poisJoignables(ctx.niveau, ctx.pos, ctx.sc, 8, ctx);
    p.cartes = {}; p.carteJ = null; p.popT = 0; p.penseT = 0; p.dtIa = 0;
    _population(p, ctx, performance.now(), true);
  }

  function changerNiveau(p, ctx) {
    disperser(p, ctx, true);
    peupler(p, ctx);
  }

  function recaler(p) { p.cartes = {}; p.carteJ = null; }

  function _carteJ(p, ctx, t) {
    const c = p.carteJ, pos = ctx.pos;
    if (c && (t - c.t < 1000 || Math.hypot(pos.x - c.x, pos.y - c.y) < 2 * ctx.sc)) return c;
    const n = _R().carte(pos, ctx.niveau);
    if (n) n.t = t;
    p.carteJ = n;
    return n;
  }

  function _carteDe(p, ctx, i) {
    if (p.cartes[i] === undefined) p.cartes[i] = _R().carte(p.pois[i], ctx.niveau);
    return p.cartes[i];
  }

  // Place d'apparition : nœud du réseau du niveau relié au joueur, à [d0, d1] m par les tracés, hors de sa vue si
  // possible ; sinon une place de POI loin de lui. → { x, y, noeud } ou null.
  function _apparition(p, ctx, t, d0, d1) {
    const c = _carteJ(p, ctx, t), sc = ctx.sc, pos = ctx.pos, R = _R();
    // 🩸 Ligne de vue testée sur 24 nœuds tirés au hasard au plus (un segment contre tout le plan : plan dense).
    const dans = [], choix = [], vus = [];
    if (c) {
      for (let k = 0; k < c.g.nodes.length; k++) {
        const dk = c.dist[k] / sc;
        if (dk >= d0 && dk <= d1 && _d(c.g.nodes[k], pos, sc) >= 8) dans.push(k);
      }
    }
    for (let n = 0; n < 24 && dans.length; n++) {
      const k = dans.splice(Math.floor(Math.random() * dans.length), 1)[0], nd = c.g.nodes[k];
      (ctx.ligneBloquee(pos.x, pos.y, nd.x, nd.y) ? choix : vus).push(k);
    }
    const liste = choix.length ? choix : vus;
    for (let essai = 0; essai < 6 && liste.length; essai++) {
      const k = liste.splice(Math.floor(Math.random() * liste.length), 1)[0], nd = c.g.nodes[k];
      const pl = R.placeProche(ctx, nd.x, nd.y, 2);
      if (pl) return { x: pl.x, y: pl.y, noeud: k };
    }
    const pois = p.pois || [], caches = pois.filter(function (q) {
      return _d(q, pos, sc) >= Math.min(d0, 15) && ctx.ligneBloquee(pos.x, pos.y, q.x, q.y);
    });
    const loin = caches.length ? caches : pois.filter(function (q) { return _d(q, pos, sc) >= 8; });
    const q = loin[Math.floor(Math.random() * loin.length)];
    return q ? { x: q.x, y: q.y, noeud: null } : null;
  }

  function _nouveau(p, ctx, o) {
    p[o.type === "voiture" ? "voitures" : o.type === "passant" || o.type === "policier" ? "pnj" : "objets"].push(o);
    _maillage(p, ctx, o);
    return o;
  }

  function _passant(p, ctx, x, y) {
    return _nouveau(p, ctx, { type: "passant", x: x, y: y, pv: REGLES.passants.pv, etat: "attente",
      attenteFin: performance.now() + _hasard(0, 2000), variante: Math.floor(Math.random() * COULEURS.passants.length),
      phase: 0, marche: 0, dest: -1 });
  }

  function _policier(p, ctx, x, y) {
    return _nouveau(p, ctx, { type: "policier", x: x, y: y, pv: REGLES.policiers.pv, etat: "poursuite", phase: 0,
      marche: 0, voit: false, vueT: 0, prochainTir: 0 });
  }

  function _voiture(p, ctx, x, y, noeud, police) {
    const V = REGLES.voitures;
    return _nouveau(p, ctx, { type: "voiture", x: x, y: y, noeud: noeud, prec: null, cap: 0, police: !!police,
      couleur: police ? V.police : V.couleurs[Math.floor(Math.random() * V.couleurs.length)],
      etat: police ? "approche" : "route", gyroT: 0 });
  }

  function _vivants(p, type) {
    return p.pnj.filter(function (o) { return o.type === type && !o.mortT; });
  }

  // Effectifs tenus à jour au plus une fois par seconde (moins d'apparitions qu'il n'en faut d'un coup : 2 au plus).
  function _population(p, ctx, t, depart) {
    if (p.essai && p.essai.fige) return;
    if (!depart && t - p.popT < REGLES.populationMs) return;
    p.popT = t;
    const P = REGLES.passants, Pol = REGLES.policiers, V = REGLES.voitures, W = REGLES.munitions, sc = ctx.sc;
    let poses = 0;
    const ilFaut = Math.min(P.max, Math.max(0, (p.pois || []).length - 1));
    while (_vivants(p, "passant").length < ilFaut && poses < (depart ? ilFaut : 2)) {
      const libres = p.pois.filter(function (q) {
        return _d(q, ctx.pos, sc) >= (depart ? 4 : P.eloignesM) &&
          !p.pnj.some(function (o) { return _d(o, q, sc) < 1; });
      });
      if (!libres.length) break;
      const q = libres[Math.floor(Math.random() * libres.length)];
      _passant(p, ctx, q.x, q.y);
      poses++;
    }
    const niv = p.niveau || 0, voulus = Math.min(Pol.max, Pol.parCran[niv] || 0);
    poses = 0;
    while (_vivants(p, "policier").length < voulus && poses < 2) {
      const a = _apparition(p, ctx, t, Pol.apparitionM[0], Pol.apparitionM[1]);
      if (!a) break;
      _policier(p, ctx, a.x, a.y);
      poses++;
    }
    const civiles = p.voitures.filter(function (v) { return !v.police; }).length;
    if (civiles < V.civiles && _carteJ(p, ctx, t)) {
      const a = _apparition(p, ctx, t, depart ? 8 : V.apparitionM[0], V.apparitionM[1]);
      if (a && a.noeud !== null) _voiture(p, ctx, a.x, a.y, a.noeud, false);
    }
    const police = p.voitures.filter(function (v) { return v.police && v.etat !== "depart"; }).length;
    if (police < (V.police[niv] || 0)) {
      const a = _apparition(p, ctx, t, 30, 55);
      if (a && a.noeud !== null) _voiture(p, ctx, a.x, a.y, a.noeud, true);
    }
    if (p.objets.length < Math.min(W.max, Math.floor((p.pois || []).length / 2))) {
      const libres = p.pois.filter(function (q) {
        return _d(q, ctx.pos, sc) >= W.loinM && !p.objets.some(function (o) { return _d(o, q, sc) < 2; });
      });
      if (libres.length) {
        const q = libres[Math.floor(Math.random() * libres.length)];
        _nouveau(p, ctx, { type: Math.random() < W.partPistolet ? "pistolet" : "cartouches", x: q.x, y: q.y,
          tourne: Math.random() * 6 });
      }
    }
  }

  // ── Animation ───────────────────────────────────────────────────────────────────────────────────────

  function animer(p, ctx, dt, joueurAuSol) {
    const t = performance.now(), r = { vu: false, sons: [], signales: [], ramasse: [], balles: 0, contact: false };
    if (!p.gab) return r;
    p.dtIa += dt;
    const pense = t - p.penseT >= 1000 / REGLES.penseHz;
    if (pense) {
      p.penseT = t;
      _population(p, ctx, t, false);
    }
    const sc = ctx.sc, pos = ctx.pos;
    p.pnj.slice().forEach(function (o) {
      if (o.mortT) { _mort(p, ctx, o, t); return; }
      if (o.type === "passant") _passantPense(p, ctx, o, t, dt, pense, r);
      else _policierPense(p, ctx, o, t, dt, pense, r, joueurAuSol);
      _poser(p, ctx, o, t);
    });
    p.voitures.slice().forEach(function (v) { _rouler(p, ctx, v, t, dt, pense); });
    if (!joueurAuSol) {
      p.objets.slice().forEach(function (o) {
        if (_d(o, pos, sc) <= REGLES.munitions.rayonM) {
          _retirer(o);
          p.objets.splice(p.objets.indexOf(o), 1);
          r.ramasse.push(o);
        }
      });
    }
    p.objets.forEach(function (o) {
      if (!o.mesh) return;
      o.tourne += dt * 1.5;
      o.mesh.rotation.y = o.tourne;
      o.mesh.position.y = _sol(ctx, o) + 0.04 * Math.sin(o.tourne * 2);
    });
    if (pense) p.dtIa = 0;
    return r;
  }

  function _poser(p, ctx, o, t) {
    if (!o.os) return;
    _C().corps.poser(o.os, o.phase, o.marche);
    if (o.os.eclair) o.os.eclair.visible = t - (o.tirT || 0) < 80;
    _placer(p, ctx, o);
  }

  function _face(o, tx, ty) { o.face = Math.atan2(tx - o.x, ty - o.y); }

  // Pas d'un personnage vers (tx, ty) : animation de marche selon la distance faite.
  function _marcher(p, ctx, o, tx, ty, v, dt, regle) {
    const x0 = o.x, y0 = o.y;
    if (p.essai && p.essai.fige) { o.marche = 0; return; }
    _R().avancer(o, ctx, tx, ty, v, dt, regle);
    const m = Math.hypot(o.x - x0, o.y - y0) / ctx.sc;
    if (m > 1e-4) _face(o, tx, ty);
    o.phase += m * 5.5;
    o.marche = m > 1e-4 ? Math.min(1, v / 1.6) : Math.max(0, o.marche - dt * 4);
  }

  function _passantPense(p, ctx, o, t, dt, pense, r) {
    const P = REGLES.passants, sc = ctx.sc, pos = ctx.pos, proche = _d(o, pos, sc) <= REGLES.regleM;
    if (o.temoin && t >= o.temoin.t) { r.signales.push(o.temoin.id); o.temoin = null; }
    if (o.etat === "fuite") {
      if (t >= o.fuiteFin) { o.etat = "attente"; o.attenteFin = t + 1000; return; }
      if (pense || !o.cible) {
        const c = _carteJ(p, ctx, t);
        o.cible = c ? _R().suivant(c, o, sc, -1) : null;
      }
      if (o.cible) _marcher(p, ctx, o, o.cible.x, o.cible.y, P.fuite, dt, proche);
      else o.marche = 0;
      return;
    }
    if (o.etat === "attente") {
      o.marche = Math.max(0, o.marche - dt * 4);
      if (t < o.attenteFin || !p.pois.length) return;
      let i = Math.floor(Math.random() * p.pois.length);
      if (p.pois.length > 1 && _d(p.pois[i], o, sc) < 3) i = (i + 1) % p.pois.length;
      o.dest = i; o.etat = "marche"; o.cible = null; o.noeud = null;
    }
    const q = p.pois[o.dest];
    if (!q) { o.etat = "attente"; return; }
    if (_d(o, q, sc) <= P.arriveeM) {
      o.etat = "attente";
      o.attenteFin = t + _hasard(P.attenteS[0], P.attenteS[1]) * 1000;
      return;
    }
    if (pense || !o.cible) {
      const c = _carteDe(p, ctx, o.dest);
      o.cible = c ? _R().suivant(c, o, sc, 1) : q;
      if (!o.cible) o.cible = q;
    }
    _marcher(p, ctx, o, o.cible.x, o.cible.y, P.vitesse, dt, proche);
  }

  function _policierPense(p, ctx, o, t, dt, pense, r, joueurAuSol) {
    const Pol = REGLES.policiers, sc = ctx.sc, pos = ctx.pos, d = _d(o, pos, sc), niv = p.niveau || 0;
    if (pense && t - o.vueT > 250) {
      o.vueT = t;
      const voyait = o.voit;
      o.voit = d <= Pol.vueM && !ctx.ligneBloquee(o.x, o.y, pos.x, pos.y);
      if (o.voit && !voyait) o.prochainTir = Math.max(o.prochainTir, t + Pol.premierS * 1000);
    }
    if (niv === 0 || o.etat === "depart") {
      o.etat = "depart";
      if (d > Pol.quitteM && !o.voit) { _supprimer(p, o); return; }
      if (pense || !o.cible) { const c = _carteJ(p, ctx, t); o.cible = c ? _R().suivant(c, o, sc, -1) : null; }
      if (o.cible) _marcher(p, ctx, o, o.cible.x, o.cible.y, Pol.vitesse, dt, d <= REGLES.regleM);
      return;
    }
    if (o.voit) r.vu = true;
    if (d <= Pol.contactM && !joueurAuSol) r.contact = true;
    const vitesse = Math.min(Pol.vitesseMax, Pol.vitesse + Pol.parCranV * niv);
    if (o.voit && d <= Pol.porteeM && !joueurAuSol) {
      o.marche = Math.max(0, o.marche - dt * 4);
      _face(o, pos.x, pos.y);
      // À distance de tir il s'arrête et vise ; de près, il avance pour arrêter le joueur.
      if (d <= 6 && d > Pol.contactM * 0.8) _marcher(p, ctx, o, pos.x, pos.y, vitesse, dt, true);
      if (t >= o.prochainTir) {
        o.prochainTir = t + Math.max(Pol.cadenceMin, Pol.cadenceS - Pol.cadenceParCran * niv) * 1000;
        o.tirT = t;
        const forcee = p.essai && Number.isFinite(p.essai.precisionPolice) ? p.essai.precisionPolice : null;
        const k = forcee !== null ? forcee : Math.max(Pol.precisionMin, Pol.precision - Pol.parM * d);
        if (Math.random() < k) r.balles++;
        r.sons.push(["policeTir", Math.max(0.15, 1 - d / 40), _R().angle(ctx, o)]);
      }
      return;
    }
    if (o.voit) { _marcher(p, ctx, o, pos.x, pos.y, vitesse, dt, true); return; }
    if (pense || !o.cible) {
      const c = _carteJ(p, ctx, t);
      o.cible = c ? _R().suivant(c, o, sc, 1) : pos;
    }
    const cb = o.cible || pos;
    _marcher(p, ctx, o, cb.x, cb.y, vitesse, dt, d <= REGLES.regleM);
  }

  function _mort(p, ctx, o, t) {
    const k = (t - o.mortT) / REGLES.chuteMs;
    if (o.os) _C().corps.tomber(o.os, k);
    if (t - o.mortT > REGLES.chuteMs + 1200) o.enfonce = -Math.min(0.5, (t - o.mortT - REGLES.chuteMs - 1200) / 1600);
    _placer(p, ctx, o);
    if (t - o.mortT >= REGLES.disparaitMs) _supprimer(p, o);
  }

  function _supprimer(p, o) {
    _retirer(o);
    const l = o.type === "voiture" ? p.voitures : p.pnj, i = l.indexOf(o);
    if (i >= 0) l.splice(i, 1);
  }

  // ── Voitures ────────────────────────────────────────────────────────────────────────────────────────

  function _rouler(p, ctx, v, t, dt, pense) {
    const V = REGLES.voitures, sc = ctx.sc, pos = ctx.pos, c = _carteJ(p, ctx, t), d = _d(v, pos, sc);
    if (v.feux) {
      const G = REGLES.gyrophare, s = G.suite[Math.floor(t / G.pasMs) % G.suite.length];
      v.feux.b.visible = s === "b"; v.feux.r.visible = s === "r"; v.feux.w.visible = s === "w";
    }
    if (v.police && (p.niveau || 0) === 0 && v.etat !== "depart") v.etat = "depart";
    // Hors de vue et loin : une voiture de police qui repart disparaît, une civile aussi (une autre vient plus près).
    if (pense && d > (v.police ? V.quitteM : 2 * V.apparitionM[1]) && (!v.police || v.etat === "depart") &&
      ctx.ligneBloquee(pos.x, pos.y, v.x, v.y)) { _supprimer(p, v); return; }
    if (v.etat === "garee") return;
    if (v.police && v.etat === "approche" && pense &&
      (d <= V.deposerM || (d <= V.voitM && !ctx.ligneBloquee(pos.x, pos.y, v.x, v.y)))) {
      v.etat = "garee";
      _deposer(p, ctx, v);
      return;
    }
    if (!c || v.noeud === null || v.noeud === undefined || v.noeud < 0) {
      _premierNoeud(p, ctx, v, c);
      if (v.noeud < 0) return;
    }
    const nd = c.g.nodes[v.noeud];
    if (!nd) { v.noeud = -1; return; }
    if (_d(v, nd, sc) < 0.3) { _noeudSuivant(p, ctx, v, c); return; }
    if (_freine(p, ctx, v, nd)) return;
    if (p.essai && p.essai.fige) return;
    const vit = v.police && v.etat === "approche" ? V.vitessePolice : V.vitesse;
    const dx = nd.x - v.x, dy = nd.y - v.y, l = Math.hypot(dx, dy), pas = Math.min(l, vit * dt * sc);
    v.x += dx / l * pas; v.y += dy / l * pas;
    const voulu = Math.atan2(dy, dx);
    let e = voulu - v.cap;
    while (e > Math.PI) e -= 2 * Math.PI;
    while (e < -Math.PI) e += 2 * Math.PI;
    v.cap += e * Math.min(1, dt * 6);
    _placer(p, ctx, v);
  }

  function _premierNoeud(p, ctx, v, c) {
    if (!c) { v.noeud = -1; return; }
    const s = _R().accrocher(c.g, v, ctx.niveau);
    v.noeud = s ? (Math.random() < 0.5 ? s.a : s.b) : -1;
  }

  function _noeudSuivant(p, ctx, v, c) {
    const g = c.g, k = v.noeud, voisins = (g.edges[k] || []).map(function (e) { return e.to; }).filter(function (n) {
      const l = g.nodeLevels && g.nodeLevels[n];
      return (!l || !l.size || l.has(ctx.niveau)) && Number.isFinite(c.dist[n]);
    });
    let n = -1;
    if (v.police && v.etat === "approche") {
      let bd = c.dist[k];
      voisins.forEach(function (x) { if (c.dist[x] < bd) { bd = c.dist[x]; n = x; } });
      if (n < 0) { v.etat = "garee"; _deposer(p, ctx, v); return; }
    } else {
      const autres = voisins.filter(function (x) { return x !== v.prec; });
      const l = autres.length ? autres : voisins;
      n = l.length ? l[Math.floor(Math.random() * l.length)] : -1;
    }
    v.prec = k;
    v.noeud = n;
  }

  // Frein : le joueur ou un passant vivant devant, à moins de freinM, dans la largeur de la voiture.
  function _freine(p, ctx, v, nd) {
    const V = REGLES.voitures, sc = ctx.sc, l = Math.hypot(nd.x - v.x, nd.y - v.y) || 1;
    const ux = (nd.x - v.x) / l, uy = (nd.y - v.y) / l;
    const genants = [ctx.pos].concat(p.pnj.filter(function (o) { return !o.mortT; }));
    return genants.some(function (q) {
      const rx = (q.x - v.x) / sc, ry = (q.y - v.y) / sc, av = rx * ux + ry * uy, lat = Math.abs(rx * uy - ry * ux);
      return av > 0 && av < V.freinM && lat < V.largeurM;
    });
  }

  function _deposer(p, ctx, v) {
    const Pol = REGLES.policiers, sc = ctx.sc, R = _R();
    for (let k = 0; k < 2 && _vivants(p, "policier").length < Pol.max; k++) {
      const a = (v.cap || 0) + (k ? -Math.PI / 2 : Math.PI / 2);
      const pl = R.placeProche(ctx, v.x + Math.cos(a) * 1.2 * sc, v.y + Math.sin(a) * 1.2 * sc, 2);
      if (pl) _policier(p, ctx, pl.x, pl.y);
    }
  }

  function sireneLaPlusProche(p, ctx) {
    let best = null;
    (p.voitures || []).forEach(function (v) {
      if (!v.police) return;
      const d = _d(v, ctx.pos, ctx.sc);
      if (!best || d < best.d) best = { x: v.x, y: v.y, d: d };
    });
    return best;
  }

  // ── Délits, tir ─────────────────────────────────────────────────────────────────────────────────────

  // Délit en `lieu` : les passants qui l'entendent ou le voient fuient ; ceux qui le voient préviennent la police
  // `delaiS` s plus tard (s'ils vivent encore).
  function temoins(p, ctx, lieu, id, delaiS) {
    const P = REGLES.passants, sc = ctx.sc, t = performance.now();
    _vivants(p, "passant").forEach(function (o) {
      const d = _d(o, lieu, sc), vu = d <= P.vueM && !ctx.ligneBloquee(o.x, o.y, lieu.x, lieu.y);
      if (!vu && d > P.entendreM) return;
      o.etat = "fuite"; o.fuiteFin = t + P.fuiteS * 1000; o.cible = null; o.noeud = null;
      if (vu && !o.temoin) o.temoin = { id: id, t: t + delaiS * 1000 };
    });
  }

  function cibles(p) { return p.pnj.filter(function (o) { return !o.mortT; }); }

  function toucher(p, ctx, o, degats) {
    o.pv -= degats;
    if (o.pv > 0) {
      if (o.type === "passant") temoins(p, ctx, o, "t" + performance.now(), 99);
      return { tombe: false };
    }
    o.mortT = performance.now();
    o.temoin = null;
    return { tombe: true };
  }

  // Police (et voitures de police) retirées, recherche tombée ; tout : passants, voitures et munitions aussi.
  function disperser(p, ctx, tout) {
    p.pnj.slice().forEach(function (o) { if (tout || o.type === "policier") _supprimer(p, o); });
    p.voitures.slice().forEach(function (v) { if (tout || v.police) _supprimer(p, v); });
    if (tout) { p.objets.forEach(_retirer); p.objets = []; }
    p.carteJ = null;
  }

  function liberer(p, contexteMort) {
    (p.pnj || []).concat(p.voitures || [], p.objets || []).forEach(function (o) {
      if (!contexteMort) _retirer(o); else { o.mesh = null; o.os = null; }
    });
    p.pnj = []; p.voitures = []; p.objets = [];
    if (!contexteMort) _libererGabarits(p);
    p.gab = null;
  }

  // ── Essai (checkup) ─────────────────────────────────────────────────────────────────────────────────

  // Pose un personnage, une voiture ou une munition à (dxM à droite, dzM devant) du joueur, sur place.
  function poserEssai(p, ctx, type, dxM, dzM) {
    const sc = ctx.sc, a = ctx.cap * Math.PI / 180, fx = Math.sin(a), fy = -Math.cos(a);
    const x = ctx.pos.x + (fx * dzM - fy * dxM) * sc, y = ctx.pos.y + (fy * dzM + fx * dxM) * sc;
    let o = null;
    if (type === "passant") o = _passant(p, ctx, x, y);
    else if (type === "policier") o = _policier(p, ctx, x, y);
    else if (type === "voiture" || type === "voiturePolice") {
      o = _voiture(p, ctx, x, y, null, type === "voiturePolice");
      if (o.police) o.etat = "garee";
    } else o = _nouveau(p, ctx, { type: type, x: x, y: y, tourne: 0 });
    return o ? { type: o.type, x: o.x, y: o.y } : null;
  }

  function etat(p) {
    const T = p.gab ? p.gab.g : null;
    let tri = 0;
    const compter = function (m) {
      m.traverse(function (x) {
        if (x.isMesh && x.visible && x.geometry && x.geometry.attributes.position) {
          tri += x.geometry.attributes.position.count / 3;
        }
      });
    };
    (p.pnj || []).concat(p.voitures || [], p.objets || []).forEach(function (o) { if (o.mesh) compter(o.mesh); });
    return {
      passants: _vivants(p, "passant").length, policiers: _vivants(p, "policier").length,
      morts: (p.pnj || []).filter(function (o) { return o.mortT; }).length,
      voitures: (p.voitures || []).filter(function (v) { return !v.police; }).length,
      voituresPolice: (p.voitures || []).filter(function (v) { return v.police; }).length,
      gyrophare: (p.voitures || []).some(function (v) {
        return v.feux && (v.feux.b.visible || v.feux.r.visible || v.feux.w.visible);
      }),
      objets: (p.objets || []).length, pois: (p.pois || []).length, triangles: Math.round(tri),
      gabarits: !!T, liste: (p.pnj || []).map(function (o) {
        return { type: o.type, x: +o.x.toFixed(1), y: +o.y.toFixed(1), pv: o.pv, mort: !!o.mortT, etat: o.etat,
          voit: !!o.voit, temoin: !!o.temoin };
      })
    };
  }

  window.KtaAddons = window.KtaAddons || {};
  window.KtaAddons.cavaleMonde = { REGLES: REGLES, peupler: peupler, dessiner: dessiner, changerNiveau: changerNiveau,
    recaler: recaler, animer: animer, temoins: temoins, cibles: cibles, toucher: toucher, disperser: disperser,
    sireneLaPlusProche: sireneLaPlusProche, liberer: liberer, etat: etat, poserEssai: poserEssai };
})();
