/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// addons/cavale/js/monde.js — le monde de Cavale : passants (de POI en POI, fuient un délit, témoignent), policiers à
// pied (cherchent, poursuivent, tirent), munitions et trousses de soin aux POI, arme lâchée par un agent abattu ; les
// voitures sont dans voitures.js (appelé d'ici).
// Expose window.KtaAddons.cavaleMonde = { REGLES, peupler, dessiner, changerNiveau, recaler, animer, temoins, cibles,
// toucher, connaitre, oublier, vu, disperser, sireneLaPlusProche, liberer, etat, poserEssai, poserA }.
// Personnages : silhouettes basses en polygones (addons/commun/js/corps.js), sans sang : touché = clignote et recule,
// touché à mort = tombe, puis disparaît. Déplacements : cartes des distances (addons/commun/js/reseau.js), faites à
// la demande ; règle du pas de la vue (ctx.bloque) près du joueur seulement. Pensée à 15 Hz, effectifs bornés.
// ⚠️ contrat (décision produit) : la police ne connaît que p.connue — la dernière place où un agent ou une voiture de
// police a vu le joueur, celle qu'un témoin donne en prévenant, ou le lieu d'un délit qui monte le cran. Hors de vue,
// les agents vont à ce point, fouillent autour (carrefours à REGLES.policiers.fouilleM au plus), puis se dispersent ;
// jamais de poursuite par la carte jusqu'à la place réelle du joueur. Les apparitions partent de ce point.
// ⚠️ contrat : rien n'apparaît dans un remblais, un effondrement ni une zone inaccessible (reseau.placeOk), ni à vue
// du joueur (apparition hors de sa ligne de vue quand c'est possible).
// 🩸 Reprise du contexte WebGL : géométries et matériaux morts avec l'ancien contexte (jamais dispose()), tout est refait.

(function () {
  "use strict";

  const REGLES = {
    penseHz: 15, regleM: 25, populationMs: 1000,
    passants: { max: 8, vitesse: 1.25, fuite: 2.8, fuiteS: 8, attenteS: [2, 6], vueM: 20, entendreM: 14,
      arriveeM: 1.5, pv: 1, eloignesM: 15 },
    // Policiers à pied par cran de recherche (0 à 5), dépôts des voitures compris, plafond `max`.
    // Recherche hors de vue : aller au point connu (arrivé à `arriveeM`), fouiller `fouillePoints` carrefours à
    // `fouilleM` m au plus de lui (au plus `fouilleS` s, à × `fouilleV` de la marche), puis se disperser.
    policiers: { parCran: [0, 1, 2, 3, 4, 6], max: 6, vitesse: 1.9, parCranV: 0.22, vitesseMax: 3.0, vueM: 25,
      porteeM: 18, premierS: 0.8, cadenceS: 1.5, cadenceParCran: 0.12, cadenceMin: 0.7, precision: 0.6, parM: 0.02,
      precisionMin: 0.15, pv: 3, apparitionM: [22, 40], contactM: 1.2, quitteM: 30, arriveeM: 3, fouilleM: 30,
      fouillePoints: 3, fouilleS: 25, fouilleV: 0.8, disperseV: 1.2 },
    munitions: { max: 6, gainPistolet: 12, gainCartouches: 4, rayonM: 1, loinM: 5, partPistolet: 0.65 },
    // Trousses de soin aux POI (`max` au niveau) : vie + `gain`, prises seulement si la vie n'est pas pleine.
    soins: { max: 2, gain: 50 },
    // Arme d'un agent abattu : reste au sol `dureeS` s (clignote les `clignoteS` dernières), pistolet + `balles` ; le
    // fusil à pompe (+ `cartouches`) en plus si l'agent tombe au cran `fusilDesCran` ou plus.
    armeAgent: { dureeS: 20, clignoteS: 5, balles: 6, cartouches: 3, fusilDesCran: 3 },
    // Touché sans tomber : clignote `clignoteMs`, recule de `reculM` m (règle du pas).
    touche: { clignoteMs: 380, reculM: 0.45 },
    chuteMs: 600, disparaitMs: 2600
  };
  const COULEURS = {
    passants: [0x6d5a43, 0x4f5d6e, 0x7a4e4e], pantalon: 0x2e2f33, peau: 0xb58a68,
    police: 0x22407f, policePantalon: 0x16213c, lampe: 0xe8e0a0, eclair: 0xffd36b,
    pistolet: 0x2b2d33, cartouches: 0x8a2a22, bande: 0xd8b25a,
    // Trousse : croix blanche sur vert (signalétique de premiers secours, jamais la croix rouge).
    soin: 0x2f8a4a, croix: 0xf2f2f2, metal: 0x2a2c31, bois: 0x6e4424
  };

  function _C() { return window.KtaAddonsCommun; }
  function _R() { return window.KtaAddonsCommun.reseau; }
  function _V() { return window.KtaAddons.cavaleVoitures; }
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
      h: h, eclair: new T.BoxGeometry(0.08, 0.08, 0.08),
      pistolet: new T.BoxGeometry(0.28, 0.12, 0.2), cartouches: new T.BoxGeometry(0.3, 0.16, 0.18),
      bande: new T.BoxGeometry(0.31, 0.04, 0.19)
    };
    const K = COULEURS, B = function (l, h, pr) { return new T.BoxGeometry(l, h, pr); };
    const mx = function (x, y, z, ry) { return C.mx(T, x, y, z, 0, ry || 0, 0); };
    g.soin = C.fusion(T, [[B(0.34, 0.2, 0.26), K.soin, mx(0, 0.1, 0)], [B(0.2, 0.02, 0.06), K.croix, mx(0, 0.205, 0)],
      [B(0.06, 0.02, 0.2), K.croix, mx(0, 0.205, 0)]]);
    // Arme posée à plat : pistolet seul, ou pistolet et fusil à pompe côte à côte.
    const pistolet = [[B(0.22, 0.04, 0.05), K.metal, mx(0, 0.025, 0)],
      [B(0.05, 0.035, 0.1), K.metal, mx(-0.08, 0.02, 0.06)]];
    g.armeP = C.fusion(T, pistolet.map(function (x) { return [x[0].clone(), x[1], x[2]]; }));
    g.armeF = C.fusion(T, pistolet.concat([[B(0.8, 0.045, 0.06), K.metal, mx(0.05, 0.025, -0.22)],
      [B(0.26, 0.05, 0.08), K.bois, mx(0.5, 0.027, -0.22)], [B(0.14, 0.048, 0.07), K.bois, mx(-0.1, 0.026, -0.22)]]));
    const lam = function (c) { return new T.MeshLambertMaterial({ color: c }); };
    const nu = function (c) { return new T.MeshBasicMaterial({ color: c }); };
    const m = { corps: new T.MeshLambertMaterial({ vertexColors: true }), eclair: nu(COULEURS.eclair),
      pistolet: lam(COULEURS.pistolet), cartouches: lam(COULEURS.cartouches), bande: lam(COULEURS.bande) };
    p.gab = { g: g, m: m };
  }

  function _libererGabarits(p) {
    const G = p.gab;
    if (!G) return;
    const C = _C().corps;
    G.g.passants.forEach(C.liberer);
    C.liberer(G.g.policier);
    ["eclair", "pistolet", "cartouches", "bande", "soin", "armeP", "armeF"].forEach(function (k) { G.g[k].dispose(); });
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
    } else if (o.type === "soin" || o.type === "armeAgent") {
      const grp = new T.Group();
      grp.add(new T.Mesh(o.type === "soin" ? G.g.soin : o.fusil ? G.g.armeF : G.g.armeP, G.m.corps));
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
    if (o.face !== undefined) o.mesh.rotation.y = o.face;
  }

  function _retirer(o) {
    if (o.mesh && o.mesh.parent) o.mesh.parent.remove(o.mesh);
    o.mesh = null; o.os = null;
  }

  function dessiner(p, ctx, neuf) {
    if (neuf) _gabarits(p, ctx);
    p.pnj.concat(p.objets).forEach(function (o) { o.mesh = null; _maillage(p, ctx, o); });
    _V().dessiner(p, ctx, neuf);
  }

  // ── Population ──────────────────────────────────────────────────────────────────────────────────────

  function peupler(p, ctx) {
    p.pnj = p.pnj || []; p.voitures = p.voitures || []; p.objets = p.objets || [];
    if (!p.gab) _gabarits(p, ctx);
    p.niveauMonde = ctx.niveau;
    p.pois = _R().poisJoignables(ctx.niveau, ctx.pos, ctx.sc, 8, ctx);
    p.cartes = {}; p.carteJ = null; p.carteC = null; p.cartesFouille = {}; p.popT = 0; p.penseT = 0; p.dtIa = 0;
    p.connue = null; p.connueN = 0;
    p.routes = null;
    p.voituresPoi = _V().peupler(p, ctx);
    _population(p, ctx, performance.now(), true);
  }

  function changerNiveau(p, ctx) {
    disperser(p, ctx, "niveau");
    peupler(p, ctx);
  }

  function recaler(p) {
    p.cartes = {}; p.carteJ = null; p.carteC = null; p.cartesFouille = {}; p.routes = null; p.carteRoute = null;
  }

  // La police apprend où est le joueur (vu, témoin, délit) : (x, y) px.
  function connaitre(p, x, y) {
    p.connue = { x: x, y: y, t: performance.now() };
    p.connueN = (p.connueN || 0) + 1;
  }

  // Carte des distances depuis le point connu de la police (refaite au plus chaque seconde, ou s'il a bougé de 2 m).
  function _carteC(p, ctx, t) {
    const k = p.connue;
    if (!k) return null;
    const c = p.carteC;
    const bouge = c ? Math.hypot(k.x - c.x, k.y - c.y) / ctx.sc : Infinity;
    if (c && (bouge < 2 || (t - c.t < 1000 && bouge < 10))) return c;
    const n = _R().carte(k, ctx.niveau);
    if (n) n.t = t;
    p.carteC = n;
    return n;
  }

  // Carte vers un nœud du réseau (fouille), gardée tant que le niveau et le réseau ne changent pas.
  function _carteNoeud(p, ctx, c, k) {
    if (!p.cartesFouille[k]) p.cartesFouille[k] = _R().carte(c.g.nodes[k], ctx.niveau);
    return p.cartesFouille[k];
  }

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

  // Place d'apparition : nœud du réseau du niveau à [d0, d1] m par les tracés de l'origine (le point connu de la
  // police s'il existe, sinon le joueur), à 8 m au moins du joueur et hors de sa vue si possible ; sinon une place de
  // POI loin de lui. → { x, y, noeud } ou null.
  function _apparition(p, ctx, t, d0, d1) {
    const c = (p.connue && _carteC(p, ctx, t)) || _carteJ(p, ctx, t), sc = ctx.sc, pos = ctx.pos, R = _R();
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
    p[o.type === "passant" || o.type === "policier" ? "pnj" : "objets"].push(o);
    _maillage(p, ctx, o);
    return o;
  }

  function _passant(p, ctx, x, y) {
    return _nouveau(p, ctx, { type: "passant", x: x, y: y, pv: REGLES.passants.pv, etat: "attente",
      attenteFin: performance.now() + _hasard(0, 2000), variante: Math.floor(Math.random() * COULEURS.passants.length),
      phase: 0, marche: 0, dest: -1 });
  }

  function _policier(p, ctx, x, y) {
    return _nouveau(p, ctx, { type: "policier", x: x, y: y, pv: REGLES.policiers.pv, etat: "recherche", phase: 0,
      marche: 0, voit: false, vueT: 0, prochainTir: 0, connueN: -1 });
  }

  function _vivants(p, type) {
    return p.pnj.filter(function (o) { return o.type === type && !o.mortT; });
  }

  // Effectifs tenus à jour au plus une fois par seconde (moins d'apparitions qu'il n'en faut d'un coup : 2 au plus).
  function _population(p, ctx, t, depart) {
    if (p.essai && (p.essai.fige || p.essai.seul)) return;
    if (!depart && t - p.popT < REGLES.populationMs) return;
    p.popT = t;
    const P = REGLES.passants, Pol = REGLES.policiers, W = REGLES.munitions, sc = ctx.sc;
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
    _V().population(p, ctx, t, depart);
    const compte = function (types) { return p.objets.filter(function (o) { return types[o.type]; }).length; };
    if (compte({ pistolet: 1, cartouches: 1 }) < Math.min(W.max, Math.floor((p.pois || []).length / 2))) {
      const q = _poiLibre(p, ctx);
      if (q) {
        _nouveau(p, ctx, { type: Math.random() < W.partPistolet ? "pistolet" : "cartouches", x: q.x, y: q.y,
          tourne: Math.random() * 6 });
      }
    }
    if (compte({ soin: 1 }) < Math.min(REGLES.soins.max, Math.floor((p.pois || []).length / 4))) {
      const q = _poiLibre(p, ctx);
      if (q) _nouveau(p, ctx, { type: "soin", x: q.x, y: q.y, tourne: Math.random() * 6 });
    }
  }

  // POI au hasard sans objet à 2 m, à `loinM` m au moins du joueur → POI ou null.
  function _poiLibre(p, ctx) {
    const sc = ctx.sc, libres = (p.pois || []).filter(function (q) {
      return _d(q, ctx.pos, sc) >= REGLES.munitions.loinM && !p.objets.some(function (o) { return _d(o, q, sc) < 2; });
    });
    return libres.length ? libres[Math.floor(Math.random() * libres.length)] : null;
  }

  // L'agent abattu lâche son arme à sa place (pistolet ; fusil à pompe aussi à partir du cran fusilDesCran).
  function _lacherArme(p, ctx, o) {
    const A = REGLES.armeAgent, pl = _R().placeProche(ctx, o.x, o.y, 1.5) || o;
    return _nouveau(p, ctx, { type: "armeAgent", x: pl.x, y: pl.y, fusil: (p.niveau || 0) >= A.fusilDesCran,
      finT: performance.now() + A.dureeS * 1000, face: Math.random() * 6.28, couche: true });
  }

  // ── Animation ───────────────────────────────────────────────────────────────────────────────────────

  function animer(p, ctx, dt, joueurAuSol) {
    const t = performance.now(), r = { vu: false, sons: [], signales: [], ramasse: [], balles: 0, contact: false,
      accidents: [], chocs: 0 };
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
    p.vuParPolice = false;
    _V().animer(p, ctx, t, dt, pense, r);
    p.deposer.forEach(function (v) { _deposer(p, ctx, v); });
    if (p.vuParPolice && (p.niveau || 0) > 0) { r.vu = true; connaitre(p, pos.x, pos.y); }
    const A = REGLES.armeAgent;
    p.objets.slice().forEach(function (o) {
      if (o.type === "armeAgent" && t >= o.finT) { _retirer(o); p.objets.splice(p.objets.indexOf(o), 1); return; }
      // Trousse : laissée là tant que la vie est pleine.
      if (joueurAuSol || (o.type === "soin" && !(p.vie < p.vieMax)) || _d(o, pos, sc) > REGLES.munitions.rayonM) return;
      _retirer(o);
      p.objets.splice(p.objets.indexOf(o), 1);
      r.ramasse.push(o);
    });
    p.objets.forEach(function (o) {
      if (!o.mesh) return;
      if (o.couche) { o.mesh.visible = o.finT - t > A.clignoteS * 1000 || Math.floor(t / 200) % 2 === 0; return; }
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
    const k = t - (o.toucheT || -1e9);
    o.mesh.visible = k >= REGLES.touche.clignoteMs || Math.floor(k / 60) % 2 === 1;
    _placer(p, ctx, o);
  }

  function _face(o, tx, ty) { o.face = Math.atan2(tx - o.x, ty - o.y); }

  // Pas d'un personnage vers (tx, ty) : animation de marche selon la distance faite.
  function _marcher(p, ctx, o, tx, ty, v, dt, regle) {
    const x0 = o.x, y0 = o.y;
    if (p.essai && (p.essai.fige || p.essai.pietonsFiges)) { o.marche = 0; return; }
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
      o.voit = d <= Pol.vueM && !ctx.ligneBloquee(o.x, o.y, pos.x, pos.y) && !joueurAuSol;
      if (o.voit && !voyait) o.prochainTir = Math.max(o.prochainTir, t + Pol.premierS * 1000);
      if (o.voit && niv > 0) connaitre(p, pos.x, pos.y);
    }
    const trop = _vivants(p, "policier").length > Math.min(Pol.max, Pol.parCran[niv] || 0) && !o.voit;
    if (niv === 0 || o.etat === "depart" || (trop && o.etat === "disperse")) {
      o.etat = "depart";
      if (d > Pol.quitteM && !o.voit) { _supprimer(p, o); return; }
      _seDisperser(p, ctx, o, t, dt, pense, Pol.vitesse, d);
      return;
    }
    const vitesse = Math.min(Pol.vitesseMax, Pol.vitesse + Pol.parCranV * niv);
    if (o.voit) {
      r.vu = true;
      o.etat = "poursuite";
      o.connueN = p.connueN;
      if (d <= Pol.contactM && !joueurAuSol && !p.conduite) r.contact = true;
      if (d <= Pol.porteeM && !joueurAuSol) {
        o.marche = Math.max(0, o.marche - dt * 4);
        _face(o, pos.x, pos.y);
        // À distance de tir il s'arrête et vise ; de près, il avance pour arrêter le joueur.
        if (d <= 6 && d > Pol.contactM * 0.8 && !p.conduite) _marcher(p, ctx, o, pos.x, pos.y, vitesse, dt, true);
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
      _marcher(p, ctx, o, pos.x, pos.y, vitesse, dt, true);
      return;
    }
    // Hors de vue : la police ne connaît que p.connue (jamais la place réelle du joueur).
    if (o.connueN !== p.connueN || o.etat === "poursuite") {
      o.connueN = p.connueN; o.etat = "recherche"; o.fouille = null; o.cible = null; o.noeud = null;
    }
    const k = p.connue, proche = d <= REGLES.regleM;
    if (o.etat === "recherche") {
      if (!k) { o.etat = "disperse"; return; }
      if (_d(o, k, sc) <= Pol.arriveeM) {
        o.etat = "fouille";
        o.fouille = { reste: Pol.fouillePoints, fin: t + Pol.fouilleS * 1000, k: -1, vus: {} };
        return;
      }
      if (pense || !o.cible) {
        const c = _carteC(p, ctx, t);
        o.cible = c ? _R().suivant(c, o, sc, 1) || k : k;
      }
      _marcher(p, ctx, o, o.cible.x, o.cible.y, vitesse, dt, proche);
      return;
    }
    if (o.etat === "fouille") {
      const F = o.fouille, c = _carteC(p, ctx, t);
      if (!F || !c || t > F.fin || F.reste <= 0) { o.etat = "disperse"; o.cible = null; o.noeud = null; return; }
      if (F.k < 0) {
        F.k = _pointDeFouille(c, sc, F.vus);
        if (F.k < 0) { o.etat = "disperse"; return; }
        F.vus[F.k] = true;
        o.cible = null; o.noeud = null;
      }
      const nd = c.g.nodes[F.k];
      if (_d(o, nd, sc) <= 1.5) { F.reste--; F.k = -1; return; }
      if (pense || !o.cible) {
        const cf = _carteNoeud(p, ctx, c, F.k);
        o.cible = cf ? _R().suivant(cf, o, sc, 1) || nd : nd;
      }
      _marcher(p, ctx, o, o.cible.x, o.cible.y, vitesse * Pol.fouilleV, dt, proche);
      return;
    }
    _seDisperser(p, ctx, o, t, dt, pense, Pol.disperseV, d);
  }

  // Carrefour à fouiller (3 tracés ou plus, sinon un nœud) à fouilleM m au plus du point connu, pas encore vu.
  function _pointDeFouille(c, sc, vus) {
    const lim = REGLES.policiers.fouilleM * sc, carrefours = [], autres = [];
    for (let k = 0; k < c.g.nodes.length; k++) {
      if (!(c.dist[k] <= lim) || vus[k]) continue;
      ((c.g.edges[k] || []).length >= 3 ? carrefours : autres).push(k);
    }
    const l = carrefours.length ? carrefours : autres;
    return l.length ? l[Math.floor(Math.random() * l.length)] : -1;
  }

  // S'éloigner du point connu (ou du joueur s'il n'y en a pas), le long des tracés.
  function _seDisperser(p, ctx, o, t, dt, pense, v, d) {
    if (pense || !o.cible) {
      const c = _carteC(p, ctx, t) || _carteJ(p, ctx, t);
      o.cible = c ? _R().suivant(c, o, ctx.sc, -1) : null;
    }
    if (o.cible) _marcher(p, ctx, o, o.cible.x, o.cible.y, v, dt, d <= REGLES.regleM);
    else o.marche = Math.max(0, o.marche - dt * 4);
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
    const i = p.pnj.indexOf(o);
    if (i >= 0) p.pnj.splice(i, 1);
  }

  // ── Voitures de police : dépôt ──────────────────────────────────────────────────────────────────────

  function _deposer(p, ctx, v) {
    const Pol = REGLES.policiers, sc = ctx.sc, R = _R();
    for (let k = 0; k < 2 && _vivants(p, "policier").length < Pol.max; k++) {
      const a = (v.cap || 0) + (k ? -Math.PI / 2 : Math.PI / 2);
      const pl = R.placeProche(ctx, v.x + Math.cos(a) * 1.2 * sc, v.y + Math.sin(a) * 1.2 * sc, 2);
      if (pl) _policier(p, ctx, pl.x, pl.y);
    }
  }

  function sireneLaPlusProche(p, ctx) { return _V().sireneLaPlusProche(p, ctx); }

  // ── Délits, tir ─────────────────────────────────────────────────────────────────────────────────────

  // Délit en `lieu` : les passants qui l'entendent ou le voient fuient ; ceux qui le voient préviennent la police
  // `delaiS` s plus tard (s'ils vivent encore). vueSeule : un geste sans bruit (ramasser une arme), seuls ceux qui le
  // voient réagissent. → nombre de passants qui l'ont vu.
  function temoins(p, ctx, lieu, id, delaiS, vueSeule) {
    const P = REGLES.passants, sc = ctx.sc, t = performance.now();
    let n = 0;
    _vivants(p, "passant").forEach(function (o) {
      const d = _d(o, lieu, sc), vu = d <= P.vueM && !ctx.ligneBloquee(o.x, o.y, lieu.x, lieu.y);
      if (!vu && (vueSeule || d > P.entendreM)) return;
      o.etat = "fuite"; o.fuiteFin = t + P.fuiteS * 1000; o.cible = null; o.noeud = null;
      if (vu) n++;
      if (vu && !o.temoin) o.temoin = { id: id, t: t + delaiS * 1000 };
    });
    return n;
  }

  // Qui voit `lieu` (px) ? → { police (agent à vueM ou voiture de police à voitM, ligne de vue libre), passant }.
  function vu(p, ctx, lieu) {
    const sc = ctx.sc, voit = function (o, m) {
      return _d(o, lieu, sc) <= m && !ctx.ligneBloquee(o.x, o.y, lieu.x, lieu.y);
    };
    const pnj = (p.pnj || []).filter(function (o) { return !o.mortT; });
    return { police: pnj.some(function (o) { return o.type === "policier" && voit(o, REGLES.policiers.vueM); }) ||
        (p.voitures || []).some(function (v) { return v.police && voit(v, _V().REGLES.voitM); }),
      passant: pnj.some(function (o) { return o.type === "passant" && voit(o, REGLES.passants.vueM); }) };
  }

  // La police oublie tout (recherche tombée à 0 sans être vu) : point connu effacé, témoins en attente annulés.
  function oublier(p) {
    p.connue = null; p.connueN = (p.connueN || 0) + 1; p.carteC = null;
    (p.pnj || []).forEach(function (o) { o.temoin = null; });
  }

  function cibles(p) { return p.pnj.filter(function (o) { return !o.mortT; }); }

  // Touché par le joueur : clignote et recule d'un pas (s'il tient debout), tombe à 0 point.
  function toucher(p, ctx, o, degats) {
    o.pv -= degats;
    o.toucheT = performance.now();
    if (o.pv > 0) {
      const pos = ctx.pos, l = Math.hypot(o.x - pos.x, o.y - pos.y) || 1, m = REGLES.touche.reculM * ctx.sc;
      _R().avancer(o, ctx, o.x + (o.x - pos.x) / l * m, o.y + (o.y - pos.y) / l * m, REGLES.touche.reculM, 1, true);
      _placer(p, ctx, o);
      if (o.type === "passant") temoins(p, ctx, o, "t" + performance.now(), 99);
      return { tombe: false };
    }
    o.mortT = performance.now();
    o.temoin = null;
    if (o.type === "policier") _lacherArme(p, ctx, o);
    return { tombe: true };
  }

  // Police (et voitures de police) retirées, recherche tombée. tout : passants, voitures qui circulent et munitions
  // aussi (les voitures garées restent) ; "niveau" : tout, voitures garées comprises (autre niveau).
  function disperser(p, ctx, tout) {
    p.pnj.slice().forEach(function (o) { if (tout || o.type === "policier") _supprimer(p, o); });
    _V().disperser(p, tout);
    if (tout) { p.objets.forEach(_retirer); p.objets = []; }
    p.carteJ = null; p.carteC = null; p.connue = null; p.connueN = (p.connueN || 0) + 1;
  }

  function liberer(p, contexteMort) {
    (p.pnj || []).concat(p.objets || []).forEach(function (o) {
      if (!contexteMort) _retirer(o); else { o.mesh = null; o.os = null; }
    });
    p.pnj = []; p.objets = [];
    if (_V()) _V().liberer(p, contexteMort);
    if (!contexteMort) _libererGabarits(p);
    p.gab = null;
  }

  // ── Essai (checkup) ─────────────────────────────────────────────────────────────────────────────────

  // Pose un personnage, une voiture ou une munition à (dxM à droite, dzM devant) du joueur, sur place.
  function poserEssai(p, ctx, type, dxM, dzM, o) {
    const sc = ctx.sc, a = ctx.cap * Math.PI / 180, fx = Math.sin(a), fy = -Math.cos(a);
    const x = ctx.pos.x + (fx * dzM - fy * dxM) * sc, y = ctx.pos.y + (fy * dzM + fx * dxM) * sc;
    return poserA(p, ctx, type, x, y, Object.assign({ cap: Math.atan2(fy, fx) }, o || {}));
  }

  // Pose en (x, y) px ; o (voitures) : { cap (rad), vx, vy (nœud visé), etat }.
  function poserA(p, ctx, type, x, y, o) {
    let r = null;
    if (type === "passant") r = _passant(p, ctx, x, y);
    else if (type === "policier") r = _policier(p, ctx, x, y);
    else if (type === "voiture" || type === "voiturePolice" || type === "voiturePoi") {
      r = _V().poserEssai(p, ctx, Object.assign({ x: x, y: y, police: type === "voiturePolice",
        etat: type === "voiturePoi" ? "poi" : undefined }, o || {}));
      return r ? { type: "voiture", id: r.id, x: r.x, y: r.y } : null;
    } else if (type === "armeAgent") {
      const A = REGLES.armeAgent;
      r = _nouveau(p, ctx, { type: type, x: x, y: y, fusil: !!(o && o.fusil), face: 0, couche: true,
        finT: performance.now() + (o && o.dureeS !== undefined ? o.dureeS : A.dureeS) * 1000 });
    } else r = _nouveau(p, ctx, { type: type, x: x, y: y, tourne: 0 });
    return r ? { type: r.type, x: r.x, y: r.y } : null;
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
    if (p.tableau && p.tableau.groupe) compter(p.tableau.groupe);
    const V = _V() ? _V().etat(p) : {};
    return Object.assign(V, {
      passants: _vivants(p, "passant").length, policiers: _vivants(p, "policier").length,
      morts: (p.pnj || []).filter(function (o) { return o.mortT; }).length,
      objets: (p.objets || []).length, pois: (p.pois || []).length, triangles: Math.round(tri),
      objetsListe: (p.objets || []).map(function (o) {
        return { type: o.type, x: +o.x.toFixed(1), y: +o.y.toFixed(1), fusil: !!o.fusil,
          visible: !!o.mesh && o.mesh.visible,
          resteS: o.finT ? +((o.finT - performance.now()) / 1000).toFixed(1) : null };
      }),
      connue: p.connue ? { x: +p.connue.x.toFixed(1), y: +p.connue.y.toFixed(1) } : null,
      gabarits: !!T, liste: (p.pnj || []).map(function (o) {
        return { type: o.type, x: +o.x.toFixed(1), y: +o.y.toFixed(1), pv: o.pv, mort: !!o.mortT, etat: o.etat,
          voit: !!o.voit, temoin: !!o.temoin, clignote: !!o.toucheT && performance.now() - o.toucheT <
            REGLES.touche.clignoteMs };
      })
    });
  }

  window.KtaAddons = window.KtaAddons || {};
  window.KtaAddons.cavaleMonde = { REGLES: REGLES, peupler: peupler, dessiner: dessiner, changerNiveau: changerNiveau,
    recaler: recaler, animer: animer, temoins: temoins, cibles: cibles, toucher: toucher, connaitre: connaitre,
    oublier: oublier, vu: vu,
    disperser: disperser, sireneLaPlusProche: sireneLaPlusProche, liberer: liberer, etat: etat, poserEssai: poserEssai,
    poserA: poserA };
})();
