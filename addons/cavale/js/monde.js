/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// addons/cavale/js/monde.js — le monde de Cavale : passants (dans une bulle autour du joueur, de POI en POI, de
// carrefour en carrefour ou flâneurs ; fuient un délit, témoignent), policiers à pied (cherchent, poursuivent, tirent),
// munitions et trousses de soin aux POI, arme lâchée par un agent abattu, corps des tués ; les voitures sont dans
// voitures.js, le sang dans sang.js.
// Expose window.KtaAddons.cavaleMonde = { REGLES, peupler, dessiner, changerNiveau, recaler, animer, temoins, cibles,
// toucher, connaitre, oublier, vu, disperser, effacerCorps, sireneLaPlusProche, liberer, etat, poserEssai, poserA }.
// Personnages : silhouettes basses en polygones (addons/commun/js/corps.js) : touché = clignote et recule ; touché à
// mort = tombe en arrière (loin du tireur, ou dans le sens de la voiture qui l'écrase) et reste couché jusqu'à la fin
// de la partie (repartir, autre niveau, retrait), avec sa flaque si le sang est permis (sang.js) ;
// REGLES.corps.max au plus, le plus ancien s'efface avec sa flaque. Déplacements : cartes des distances
// (addons/commun/js/reseau.js), faites à la demande ; règle du pas de la vue (ctx.bloque) près du joueur seulement.
// Pensée à 15 Hz, effectifs bornés ; un corps couché ne coûte plus rien par image.
// ⚠️ contrat (décision produit) : la police ne connaît que p.connue — la dernière place où un agent ou une voiture de
// police a vu le joueur, celle qu'un témoin donne en prévenant, ou le lieu d'un délit qui monte le cran. Hors de vue,
// les agents vont à ce point, fouillent autour (carrefours à REGLES.policiers.fouilleM au plus), puis se dispersent ;
// jamais de poursuite par la carte jusqu'à la place réelle du joueur. Les apparitions partent de ce point, sauf les
// patrouilles des crans hauts (décision prise dans le lot : la police quadrille le secteur) : posées hors de vue
// autour du joueur, elles circulent au hasard et ne le poursuivent qu'à vue ; quand un agent le voit, tous
// convergent vers ce point. Sans place connue (autre niveau sous recherche), tous patrouillent.
// ⚠️ contrat : rien n'apparaît dans un remblais, un effondrement ni une zone inaccessible (reseau.placeOk), ni à vue
// du joueur (apparition hors de sa ligne de vue quand c'est possible).
// 🩸 Reprise du contexte WebGL : géométries et matériaux morts avec l'ancien contexte (jamais dispose()), tout est refait.

(function () {
  "use strict";

  const REGLES = {
    penseHz: 15, regleM: 25, populationMs: 1000,
    // Passants : un pour `parM` m de tronçons du niveau à `bulleM` m au plus du joueur (sa bulle), entre `min` et
    // `max` (plafond). Au-delà de `bulleM` m (ligne droite) et hors de sa vue, un passant est replacé ; les
    // nouveaux (et les replacés) apparaissent hors de sa vue à `rencontreM` m par les tracés, devant lui de
    // préférence, `parSeconde` au plus par seconde. Genres (parts) : `poi` va de POI en POI (à `destPoiM` m au plus
    // en ligne droite), `balade` de carrefour en carrefour au hasard (s'arrête parfois à un carrefour), `flane`
    // lentement, longs arrêts (stationne). Coincé `coinceS` s près du joueur : il fait demi-tour. Au-delà de `loinM`
    // m, il ne bouge et ne s'anime qu'à 15 Hz (pensée). `vuesMax` lignes de vue par seconde pour la bulle et les
    // apparitions.
    passants: { parM: 50, min: 4, max: 10, vitesse: 1.25, fuite: 2.8, fuiteS: 8, attenteS: [2, 6], vueM: 20,
      entendreM: 14, arriveeM: 1.5, pv: 1, bulleM: 70, rencontreM: [18, 45], parSeconde: 2, destPoiM: 120,
      genres: { poi: 0.35, balade: 0.45, flane: 0.2 }, coinceS: 1.5, loinM: 25, vuesMax: 8,
      balade: { arret: 0.25, arretS: [2, 6] }, flane: { vitesse: 0.7, arret: 0.6, arretS: [8, 25] } },
    // Policiers à pied par cran de recherche (0 à 5) : `parCran` partent du point connu, `patrouilles` en plus
    // quadrillent autour du joueur ; plafond `max` par cran, dépôts des voitures compris (sans lui, les dépôts
    // remplissaient le cran 3 autant que le cran 4). Ils n'apparaissent qu'après le temps de
    // réaction (p.reactionFin, cavale.js), à apparitionM m du point connu (apparitionBasM aux crans 1 et 2) ; une
    // patrouille à patrouilleM m du joueur par les tracés, hors de sa vue si possible, qui va de carrefour en carrefour.
    // Recherche hors de vue : aller au point connu (arrivé à `arriveeM`), fouiller `fouillePoints` carrefours à
    // `fouilleM` m au plus de lui (au plus `fouilleS` s, à × `fouilleV` de la marche), puis se disperser. Dès le cran
    // `recycleDesCran`, un agent dispersé hors de vue à plus de `recycleM` m du joueur, ou une patrouille à plus de
    // `patrouilleQuitteM`, est retiré : un autre apparaît (sinon la police s'éloignait et le quota restait plein).
    policiers: { parCran: [0, 1, 2, 3, 4, 5], patrouilles: [0, 0, 0, 1, 2, 4],
      max: [0, 2, 4, 5, 7, 10], vitesse: 1.9, parCranV: 0.22,
      vitesseMax: 3.0, vueM: 25, porteeM: 18, premierS: 0.8, cadenceS: 1.5, cadenceParCran: 0.12, cadenceMin: 0.7,
      precision: 0.6, parM: 0.02, precisionMin: 0.15, pv: 3, apparitionM: [22, 40], apparitionBasM: [35, 60],
      patrouilleM: [25, 45], patrouilleQuitteM: 60, recycleDesCran: 3, recycleM: 35, contactM: 1.2, quitteM: 30,
      arriveeM: 3, fouilleM: 30, fouillePoints: 3, fouilleS: 25, fouilleV: 0.8, disperseV: 1.2 },
    munitions: { max: 6, gainPistolet: 12, gainCartouches: 4, rayonM: 1, loinM: 5, partPistolet: 0.65 },
    // Trousses de soin aux POI (`max` au niveau) : vie + `gain`, prises seulement si la vie n'est pas pleine.
    soins: { max: 2, gain: 50 },
    // Arme d'un agent abattu : reste au sol `dureeS` s (clignote les `clignoteS` dernières), pistolet + `balles` ; le
    // fusil à pompe (+ `cartouches`) en plus si l'agent tombe au cran `fusilDesCran` ou plus.
    armeAgent: { dureeS: 20, clignoteS: 5, balles: 6, cartouches: 3, fusilDesCran: 3 },
    // Touché sans tomber : clignote `clignoteMs`, recule de `reculM` m (règle du pas).
    touche: { clignoteMs: 380, reculM: 0.45 },
    // Corps des tués : chute en `chuteMs` ms, puis couchés jusqu'à la fin de la partie ; `max` au plus (décision
    // produit), le plus ancien s'efface au-delà.
    chuteMs: 600, corps: { max: 30 }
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
  function _S() { return window.KtaAddons.cavaleSang; }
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
    const S = _S().gabarits(T);
    g.sang = S.g; m.pareBrise = S.pareBrise;
    p.gab = { g: g, m: m };
  }

  function _libererGabarits(p) {
    const G = p.gab;
    if (!G) return;
    const C = _C().corps;
    G.g.passants.forEach(C.liberer);
    C.liberer(G.g.policier);
    ["eclair", "pistolet", "cartouches", "bande", "soin", "armeP", "armeF"].forEach(function (k) { G.g[k].dispose(); });
    _S().libererGabarits(G.g.sang);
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
      // Corps refait (reprise du contexte) : il retombe d'un coup, sa flaque revient telle qu'elle était.
      if (o.mortT) { o.gisant = false; _S().habiller(p, ctx, o); }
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

  // Sol sous o, relu seulement quand o a bougé de 0,15 m (lecture de la vue coûteuse, une par personnage et image).
  function _sol(ctx, o) {
    if (typeof ctx.sol !== "function") return 0;
    if (o.solY === undefined || Math.hypot(o.x - o.solX, o.y - o.solZ) > 0.15 * ctx.sc) {
      o.solY = ctx.sol(o.x, o.y); o.solX = o.x; o.solZ = o.y;
    }
    return o.solY;
  }

  function _placer(p, ctx, o) {
    if (!o.mesh) return;
    const sc = ctx.sc;
    o.mesh.position.set(o.x / sc, _sol(ctx, o), o.y / sc);
    if (o.face !== undefined) o.mesh.rotation.y = o.face;
  }

  function _retirer(o) {
    if (o.mesh && o.mesh.parent) o.mesh.parent.remove(o.mesh);
    o.mesh = null; o.os = null;
  }

  function dessiner(p, ctx, neuf) {
    if (neuf) { _S().liberer(p); _gabarits(p, ctx); }
    p.pnj.concat(p.objets).forEach(function (o) { o.mesh = null; _maillage(p, ctx, o); });
    _V().dessiner(p, ctx, neuf);
  }

  // ── Population ──────────────────────────────────────────────────────────────────────────────────────

  function peupler(p, ctx) {
    p.pnj = p.pnj || []; p.voitures = p.voitures || []; p.objets = p.objets || [];
    if (!p.gab) _gabarits(p, ctx);
    p.niveauMonde = ctx.niveau;
    p.pois = _R().poisJoignables(ctx.niveau, ctx.pos, ctx.sc, 8, ctx);
    p.cartes = {}; p.cartesOrdre = []; p.carteJ = null; p.carteC = null; p.carteR = null; p.cartesFouille = {};
    p.popT = 0; p.penseT = 0; p.dtIa = 0; p.longueur = null; p.recycles = 0; p.apparitions = []; p.policeRecycles = 0;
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
    p.cartes = {}; p.cartesOrdre = []; p.carteJ = null; p.carteC = null; p.carteR = null; p.cartesFouille = {};
    p.routes = null; p.carteRoute = null; p.longueur = null;
    (p.pnj || []).forEach(function (o) { o.vers = null; o.noeud = null; o.cible = null; });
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

  // Carte vers le POI i, bornée à 2,5 × destPoiM par les tracés ; 24 gardées au plus (les plus anciennes partent).
  function _carteDe(p, ctx, i) {
    if (p.cartes[i] === undefined) {
      p.cartes[i] = _R().carte(p.pois[i], ctx.niveau, null, REGLES.passants.destPoiM * 2.5 * ctx.sc);
      p.cartesOrdre.push(i);
      if (p.cartesOrdre.length > 24) delete p.cartes[p.cartesOrdre.shift()];
    }
    return p.cartes[i];
  }

  // Carte bornée autour du joueur (rencontres des passants), refaite au plus chaque seconde s'il a bougé de 2 m.
  function _carteR(p, ctx, t) {
    const c = p.carteR, pos = ctx.pos, P = REGLES.passants;
    if (c && (t - c.t < 1000 || Math.hypot(pos.x - c.x, pos.y - c.y) < 2 * ctx.sc)) return c;
    const n = _R().carte(pos, ctx.niveau, null, (Math.max(P.bulleM, P.rencontreM[1]) + 5) * ctx.sc);
    if (n) n.t = t;
    p.carteR = n;
    return n;
  }

  function _graphe() {
    const R = window.RoadGraph, g = R && typeof R.getGraph === "function" ? R.getGraph() : null;
    return g && g.nodes && g.nodes.length ? g : null;
  }

  function _surNiv(g, k, niv) {
    if (niv === null || niv === undefined) return true;
    const l = g.nodeLevels && g.nodeLevels[k];
    return !l || !l.size || l.has(niv);
  }

  // Passants voulus : un pour parM m de tronçons du niveau dans la bulle (cercle de bulleM m autour du joueur,
  // jonctions exclues), entre min et max ; longueur refaite quand le joueur a bougé de 10 m ou que le réseau change.
  function _passantsVoulus(p, ctx) {
    const g = _graphe(), P = REGLES.passants, niv = ctx.niveau, pos = ctx.pos, sc = ctx.sc;
    if (!g) return 0;
    const L = p.longueur;
    if (!L || L.g !== g || L.niv !== niv || Math.hypot(pos.x - L.x, pos.y - L.y) > 10 * sc) {
      const r = P.bulleM * sc, r2 = r * r;
      let l = 0;
      g.segments.forEach(function (s) {
        if (s.level === "transit" || (Number.isInteger(niv) && Number.isInteger(s.level) && s.level !== niv)) return;
        const A = g.nodes[s.a], B = g.nodes[s.b], dx = B.x - A.x, dy = B.y - A.y, fx = A.x - pos.x, fy = A.y - pos.y;
        const a = dx * dx + dy * dy, b = 2 * (fx * dx + fy * dy), c = fx * fx + fy * fy - r2, disc = b * b - 4 * a * c;
        if (!(a > 0) || disc <= 0) return;
        const q = Math.sqrt(disc), t1 = Math.max(0, (-b - q) / (2 * a)), t2 = Math.min(1, (-b + q) / (2 * a));
        if (t2 > t1) l += (t2 - t1) * Math.sqrt(a);
      });
      p.longueur = { g: g, niv: niv, x: pos.x, y: pos.y, m: l / sc };
    }
    return Math.max(P.min, Math.min(P.max, Math.round(p.longueur.m / P.parM)));
  }

  // Place d'un passant : un point d'un tronçon du niveau à rencontreM m du joueur par les tracés (départ : de 6 m à
  // 0,8 × bulleM, vu ou non), à 8 m au moins de lui en ligne droite et à 3 m de tout autre passant, hors de sa vue
  // (ligne de vue testée sur 12 points au plus, ceux d'après un coin et de devant d'abord ; rien de caché sur 6 : le
  // point vu le plus loin). Un point par arête atteinte, tiré dans la portion de l'arête qui tombe dans l'intervalle : un long tracé
  // sans sommet compte aussi. → { x, y, d, vu } ou null.
  function _apparitionPassant(p, ctx, t, depart) {
    const c = _carteR(p, ctx, t), P = REGLES.passants, sc = ctx.sc, pos = ctx.pos, g = c && c.g, niv = ctx.niveau;
    if (!c) return null;
    const d0 = (depart ? 6 : P.rencontreM[0]) * sc, d1 = (depart ? P.bulleM * 0.8 : P.rencontreM[1]) * sc;
    const a = ctx.cap * Math.PI / 180, fx = Math.sin(a), fy = -Math.cos(a), listes = [[], [], [], []];
    const autres = _vivants(p, "passant");
    for (let u = 0; u < g.nodes.length; u++) {
      const du = c.dist[u];
      if (!(du <= d1)) continue;
      const aretes = g.edges[u] || [];
      for (let i = 0; i < aretes.length; i++) {
        const e = aretes[i], v = e.to, l = e.len || e.weight;
        // Chaque arête une fois, depuis son bout le plus proche (ou le seul atteint).
        if (!_surNiv(g, v, niv) || !(l > 0) || c.dist[v] < du || (c.dist[v] === du && v < u)) continue;
        const s0 = Math.max(0, d0 - du), s1 = Math.min(l, d1 - du);
        if (s1 < s0) continue;
        const k = (s0 + Math.random() * (s1 - s0)) / l, A = g.nodes[u], B = g.nodes[v];
        const q = { x: A.x + (B.x - A.x) * k, y: A.y + (B.y - A.y) * k, d: (du + k * l) / sc };
        const dl = _d(q, pos, sc);
        if (dl < 8 || autres.some(function (o) { return _d(o, q, sc) < 3; })) continue;
        // Ordre d'essai : après un coin (les tracés font un détour de 10 % : sans doute caché), devant d'abord.
        const coin = q.d > dl * 1.1, avant = (q.x - pos.x) * fx + (q.y - pos.y) * fy > 0;
        listes[(coin ? 0 : 2) + (avant ? 0 : 1)].push(q);
      }
    }
    const tirer = function () {
      const l = listes.find(function (x) { return x.length; });
      return l ? l.splice(Math.floor(Math.random() * l.length), 1)[0] : null;
    };
    let vu = null, vus = 0;
    const total = listes.reduce(function (n, l) { return n + l.length; }, 0);
    for (let n = 0, q = tirer(); n < 12 && q; n++, q = tirer()) {
      if (!depart) {
        if (p.vuesRestantes-- <= 0) break;
        if (!ctx.ligneBloquee(pos.x, pos.y, q.x, q.y)) { vus++; if (!vu || q.d > vu.d) vu = q; continue; }
      }
      const pl = _R().placeProche(ctx, q.x, q.y, 1.5);
      if (pl) return { x: pl.x, y: pl.y, d: q.d };
    }
    // Rien de caché sur 6 points vus (ou tous) : salle, galeries ouvertes ; le point vu le plus loin, sinon le plan
    // n'aurait jamais de passant. Lignes de vue épuisées avant : on réessaie la seconde suivante.
    const pl = vu && vus >= Math.min(6, total) && _R().placeProche(ctx, vu.x, vu.y, 1.5);
    return pl ? { x: pl.x, y: pl.y, d: vu.d, vu: true } : null;
  }

  // Place d'apparition : nœud du réseau du niveau à [d0, d1] m par les tracés de l'origine (le point connu de la
  // police s'il existe, sinon le joueur ; le joueur pour une patrouille), à 8 m au moins du joueur et hors de sa vue si
  // possible ; sinon une place de POI loin de lui. → { x, y, noeud } ou null.
  function _apparition(p, ctx, t, d0, d1, autourDuJoueur) {
    const c = (!autourDuJoueur && p.connue && _carteC(p, ctx, t)) || _carteJ(p, ctx, t), sc = ctx.sc, pos = ctx.pos;
    const R = _R();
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
    o.id = p.prochainId = (p.prochainId || 0) + 1;
    p[o.type === "passant" || o.type === "policier" ? "pnj" : "objets"].push(o);
    _maillage(p, ctx, o);
    return o;
  }

  // Genre du prochain passant : celui qui manque le plus au regard des parts de REGLES.passants.genres.
  function _genre(p) {
    const G = REGLES.passants.genres, vivants = _vivants(p, "passant"), n = vivants.length + 1;
    let best = "balade", manque = -Infinity;
    Object.keys(G).forEach(function (k) {
      const m = G[k] * n - vivants.filter(function (o) { return o.genre === k; }).length;
      if (m > manque) { manque = m; best = k; }
    });
    return best;
  }

  function _passant(p, ctx, x, y, genre) {
    return _nouveau(p, ctx, { type: "passant", x: x, y: y, pv: REGLES.passants.pv, etat: "attente",
      attenteFin: performance.now() + _hasard(0, 2000), variante: Math.floor(Math.random() * COULEURS.passants.length),
      phase: 0, marche: 0, dest: -1, genre: genre || _genre(p), vers: null, prec: null, coince: 0 });
  }

  // Passant replacé ailleurs (bulle) : même maillage, repart de zéro.
  function _replacer(p, ctx, o, a, t) {
    o.x = a.x; o.y = a.y; o.etat = "attente"; o.attenteFin = t + _hasard(0, 1500); o.dest = -1;
    o.vers = null; o.prec = null; o.noeud = null; o.cible = null; o.coince = 0; o.marche = 0; o.trajet = null;
    _placer(p, ctx, o);
  }

  function _noterApparition(p, a, depart) {
    p.apparitions.push({ d: +a.d.toFixed(1), depart: !!depart, vu: !!a.vu });
    if (p.apparitions.length > 40) p.apparitions.shift();
  }

  // patrouille : circule au hasard autour du joueur ; elle sait déjà ce que sait la police (connueN), et converge
  // seulement quand la police apprend une place nouvelle.
  function _policier(p, ctx, x, y, patrouille) {
    return _nouveau(p, ctx, { type: "policier", x: x, y: y, pv: REGLES.policiers.pv,
      etat: patrouille ? "patrouille" : "recherche", phase: 0, marche: 0, voit: false, vueT: 0, prochainTir: 0,
      connueN: patrouille ? p.connueN : -1 });
  }

  // Agents voulus au cran courant (point connu et patrouilles), plafonnés.
  function _policiersVoulus(niv) {
    const Pol = REGLES.policiers;
    return Math.min(_plafond(niv), (Pol.parCran[niv] || 0) + (Pol.patrouilles[niv] || 0));
  }

  function _plafond(niv) {
    const M = REGLES.policiers.max;
    return M[Math.max(0, Math.min(M.length - 1, niv || 0))];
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
    const ilFaut = _passantsVoulus(p, ctx);
    // Lignes de vue des passants (bulle, apparitions) : vuesMax par seconde au plus (une ligne contre tout le plan).
    p.vuesRestantes = P.vuesMax;
    p.passantsVoulus = ilFaut;
    // Bulle : un passant loin et hors de vue (ni en fuite, ni témoin en attente) est replacé près du joueur ; en
    // surnombre (bulle plus pauvre en tracés), un passant hors de vue au-delà de rencontreM disparaît.
    if (!depart) {
      let surplus = _vivants(p, "passant").length - ilFaut;
      _vivants(p, "passant").forEach(function (o) {
        const d = _d(o, ctx.pos, sc);
        if (poses >= P.parSeconde || o.etat === "fuite" || o.temoin) return;
        if (d <= (surplus > 0 ? P.rencontreM[1] : P.bulleM)) return;
        if (p.vuesRestantes-- <= 0 || !ctx.ligneBloquee(ctx.pos.x, ctx.pos.y, o.x, o.y)) return;
        if (surplus > 0) { _supprimer(p, o); surplus--; poses++; return; }
        const a = _apparitionPassant(p, ctx, t, false);
        if (!a) return;
        _replacer(p, ctx, o, a, t);
        _noterApparition(p, a, false);
        p.recycles++;
        poses++;
      });
    }
    while (_vivants(p, "passant").length < ilFaut && poses < (depart ? ilFaut : P.parSeconde)) {
      let a = _apparitionPassant(p, ctx, t, depart);
      // Départ sans réseau autour du joueur : un POI à 4 m au moins de lui.
      if (!a && depart) {
        const q = (p.pois || []).filter(function (x) { return _d(x, ctx.pos, sc) >= 4; })[poses];
        a = q ? { x: q.x, y: q.y, d: _d(q, ctx.pos, sc) } : null;
      }
      if (!a) break;
      _passant(p, ctx, a.x, a.y);
      _noterApparition(p, a, depart);
      poses++;
    }
    const niv = p.niveau || 0, reagit = t >= (p.reactionFin || 0);
    const D = niv <= 2 ? Pol.apparitionBasM : Pol.apparitionM;
    if (niv >= Pol.recycleDesCran) {
      _vivants(p, "policier").forEach(function (o) {
        const d = _d(o, ctx.pos, sc);
        const loin = o.etat === "disperse" ? d > Pol.recycleM : o.etat === "patrouille" && d > Pol.patrouilleQuitteM;
        if (o.voit || !loin) return;
        if (ctx.ligneBloquee(ctx.pos.x, ctx.pos.y, o.x, o.y)) { _supprimer(p, o); p.policeRecycles++; }
      });
    }
    const agents = _vivants(p, "policier"), patrouilles = agents.filter(function (o) {
      return o.etat === "patrouille";
    }).length;
    // Sans place connue (autre niveau sous recherche), tout l'effectif patrouille : il ne saurait pas où aller.
    const plafond = _plafond(niv), cherchent = Math.min(plafond, Pol.parCran[niv] || 0);
    const tous = reagit ? Math.min(plafond, cherchent + (Pol.patrouilles[niv] || 0)) : 0;
    const voulus = reagit && p.connue ? cherchent : 0, voulusP = tous - voulus;
    let n = agents.length, np = patrouilles;
    poses = 0;
    while (n - np < voulus && n < plafond && poses < 2) {
      const a = _apparition(p, ctx, t, D[0], D[1]);
      if (!a) break;
      _policier(p, ctx, a.x, a.y);
      n++; poses++;
    }
    while (np < voulusP && n < plafond && poses < 2) {
      const a = _apparition(p, ctx, t, Pol.patrouilleM[0], Pol.patrouilleM[1], true);
      if (!a) break;
      _policier(p, ctx, a.x, a.y, true);
      n++; np++; poses++;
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
      // Passant au-delà de loinM : il ne bouge et ne s'anime qu'aux images de pensée (15 Hz, pas cumulé).
      if (o.type === "passant" && _d(o, pos, sc) > REGLES.passants.loinM) {
        if (!pense) return;
        _passantPense(p, ctx, o, t, p.dtIa, true, r);
      } else if (o.type === "passant") _passantPense(p, ctx, o, t, dt, pense, r);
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
    _S().image(p, ctx, dt, t);
    if (pense) p.dtIa = 0;
    return r;
  }

  function _poser(p, ctx, o, t) {
    if (!o.os) return;
    // Passant à plus de 3 m derrière la caméra : ni dessiné ni animé (replacé dès qu'il revient devant).
    if (o.type === "passant") {
      const a = ctx.cap * Math.PI / 180, dx = o.x - ctx.pos.x, dy = o.y - ctx.pos.y;
      if ((dx * Math.sin(a) - dy * Math.cos(a)) / ctx.sc < -3) return;
    }
    _C().corps.poser(o.os, o.phase, o.marche);
    if (o.os.eclair) o.os.eclair.visible = t - (o.tirT || 0) < 80;
    const k = t - (o.toucheT || -1e9);
    o.mesh.visible = k >= REGLES.touche.clignoteMs || Math.floor(k / 60) % 2 === 1;
    _placer(p, ctx, o);
  }

  function _face(o, tx, ty) { o.face = Math.atan2(tx - o.x, ty - o.y); }

  // Pas d'un personnage vers (tx, ty) : animation de marche selon la distance faite. → true s'il a bougé.
  function _marcher(p, ctx, o, tx, ty, v, dt, regle) {
    const x0 = o.x, y0 = o.y;
    if (p.essai && (p.essai.fige || p.essai.pietonsFiges)) { o.marche = 0; return true; }
    // Cible fixe (nœud, POI, point connu ; pas le joueur qui bouge) : la règle du pas jugée une fois pour tout le
    // trajet jusqu'à la cible ; libre, il y va sans la redemander à chaque pas (la règle ne voit que le plan, fixe).
    if (regle && (tx !== ctx.pos.x || ty !== ctx.pos.y)) {
      const L = o.trajet;
      if (!L || L.x !== tx || L.y !== ty) o.trajet = { x: tx, y: ty, libre: !ctx.bloque(o.x, o.y, tx, ty) };
      if (o.trajet.libre) regle = false;
    }
    _R().avancer(o, ctx, tx, ty, v, dt, regle);
    const m = Math.hypot(o.x - x0, o.y - y0) / ctx.sc;
    if (m > 1e-4) _face(o, tx, ty);
    o.phase += m * 5.5;
    o.marche = m > 1e-4 ? Math.min(1, v / 1.6) : Math.max(0, o.marche - dt * 4);
    return m > 1e-4 || Math.hypot(tx - o.x, ty - o.y) < 1e-3;
  }

  function _passantPense(p, ctx, o, t, dt, pense, r) {
    const P = REGLES.passants, sc = ctx.sc, pos = ctx.pos, proche = _d(o, pos, sc) <= REGLES.regleM;
    if (o.temoin && t >= o.temoin.t) { r.signales.push(o.temoin.id); o.temoin = null; }
    if (o.etat === "fuite") {
      if (t >= o.fuiteFin) { o.etat = "attente"; o.attenteFin = t + 1000; o.vers = null; return; }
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
      if (t < o.attenteFin) return;
      o.etat = "marche"; o.cible = null; o.noeud = null; o.dest = -1; o.coince = 0;
      if (o.genre === "poi") o.dest = _destPoi(p, o, sc);
    }
    let bouge;
    if (o.dest >= 0) {
      const q = p.pois[o.dest];
      if (!q || _d(o, q, sc) <= P.arriveeM) {
        o.etat = "attente";
        o.attenteFin = t + _hasard(P.attenteS[0], P.attenteS[1]) * 1000;
        return;
      }
      if (pense || !o.cible) {
        const c = _carteDe(p, ctx, o.dest);
        o.cible = c ? _R().suivant(c, o, sc, 1) : null;
        // Hors de la carte (trop loin par les tracés) : il se balade jusqu'au prochain arrêt.
        if (!o.cible) { o.dest = -1; o.vers = null; return; }
      }
      bouge = _marcher(p, ctx, o, o.cible.x, o.cible.y, P.vitesse, dt, proche);
    } else bouge = _balader(p, ctx, o, t, dt, proche);
    o.coince = bouge || !proche ? 0 : o.coince + dt;
    if (o.coince > P.coinceS) {
      o.coince = 0; o.dest = -1;
      const k = o.vers; o.vers = o.prec; o.prec = k;
    }
  }

  // POI visé par un passant « poi » : au hasard parmi ceux à destPoiM m au plus en ligne droite (à plus de 3 m), sinon
  // -1 (il se balade).
  function _destPoi(p, o, sc) {
    const l = [];
    (p.pois || []).forEach(function (q, i) {
      const d = _d(q, o, sc);
      if (d > 3 && d <= REGLES.passants.destPoiM) l.push(i);
    });
    return l.length ? l[Math.floor(Math.random() * l.length)] : -1;
  }

  // Balade de nœud en nœud du niveau, au hasard sans revenir sur ses pas (sauf cul-de-sac) ; arrêts aux carrefours
  // et aux culs-de-sac (flâneur : plus souvent, plus longtemps, à pas lents). → true s'il a bougé (ou arrêté exprès).
  function _balader(p, ctx, o, t, dt, proche) {
    const P = REGLES.passants, g = _graphe(), niv = ctx.niveau, sc = ctx.sc, F = o.genre === "flane";
    if (!g) { o.marche = 0; return true; }
    if (o.vers === null || o.vers === undefined || o.g !== g || !g.nodes[o.vers]) {
      const s = _R().accrocher(g, o, niv);
      if (!s) { o.etat = "attente"; o.attenteFin = t + 2000; return true; }
      const a = Math.random() < 0.5;
      o.vers = a ? s.a : s.b; o.prec = a ? s.b : s.a; o.g = g;
    }
    const nd = g.nodes[o.vers];
    if (_d(o, nd, sc) < 0.4) {
      const k = o.vers, aretes = g.edges[k] || [], voisins = [];
      aretes.forEach(function (e) { if (e.to !== o.prec && _surNiv(g, e.to, niv)) voisins.push(e.to); });
      const l = voisins.length ? voisins : [o.prec];
      o.prec = k; o.vers = l[Math.floor(Math.random() * l.length)];
      const R = F ? P.flane : P.balade;
      if (aretes.length !== 2 && Math.random() < R.arret) {
        o.etat = "attente";
        o.attenteFin = t + _hasard(R.arretS[0], R.arretS[1]) * 1000;
        o.face = Math.random() * 6.28;
        return true;
      }
    }
    const cible = g.nodes[o.vers] || nd;
    return _marcher(p, ctx, o, cible.x, cible.y, F ? P.flane.vitesse : P.vitesse, dt, proche);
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
    const trop = _vivants(p, "policier").length > _policiersVoulus(niv) && !o.voit;
    if (niv === 0 || (trop && (o.etat === "depart" || o.etat === "disperse" || o.etat === "patrouille"))) {
      if (o.etat !== "depart") { o.etat = "depart"; o.vers = null; o.cible = null; o.noeud = null; }
      if (d > Pol.quitteM && !o.voit) { _supprimer(p, o); return; }
      // Plus rien à chercher : il s'en va au pas, de carrefour en carrefour ; il ne fuit pas le joueur.
      if (niv === 0) _patrouiller(p, ctx, o, t, dt, Pol.disperseV, d <= REGLES.regleM);
      else _seDisperser(p, ctx, o, t, dt, pense, Pol.vitesse, d);
      return;
    }
    // 🩸 Un départ se reprend : sans cela, un agent parti au cran 0 tournait le dos au joueur recherché de nouveau.
    if (o.etat === "depart") { o.etat = "disperse"; o.cible = null; o.noeud = null; }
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
          const a = _R().angle(ctx, o);
          if (Math.random() < k) { r.balles++; r.angleTir = a; }
          r.sons.push(["policeTir", Math.max(0.15, 1 - d / 40), a]);
        }
        return;
      }
      _marcher(p, ctx, o, pos.x, pos.y, vitesse, dt, true);
      return;
    }
    // Hors de vue : la police ne connaît que p.connue (jamais la place réelle du joueur). Une patrouille circule tant
    // que la police n'apprend rien de neuf.
    if (o.etat === "patrouille" && o.connueN === p.connueN) {
      _patrouiller(p, ctx, o, t, dt, vitesse, d <= REGLES.regleM);
      return;
    }
    if (o.connueN !== p.connueN || o.etat === "poursuite" || o.etat === "patrouille") {
      o.connueN = p.connueN; o.etat = "recherche"; o.fouille = null; o.cible = null; o.noeud = null;
    }
    const k = p.connue, proche = d <= REGLES.regleM;
    if (!k) {
      // Rien à chercher : il quadrille au hasard, jamais selon la place réelle du joueur.
      o.etat = "patrouille"; o.vers = null; o.cible = null; o.noeud = null;
      return;
    }
    if (o.etat === "recherche") {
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

  // Patrouille : de nœud en nœud du niveau au hasard, sans revenir sur ses pas (sauf cul-de-sac), sans arrêt.
  function _patrouiller(p, ctx, o, t, dt, v, proche) {
    const g = _graphe(), niv = ctx.niveau, sc = ctx.sc;
    if (!g) { o.marche = 0; return; }
    if (o.vers === null || o.vers === undefined || o.g !== g || !g.nodes[o.vers]) {
      const s = _R().accrocher(g, o, niv);
      if (!s) { o.marche = 0; return; }
      const a = Math.random() < 0.5;
      o.vers = a ? s.a : s.b; o.prec = a ? s.b : s.a; o.g = g;
    }
    if (_d(o, g.nodes[o.vers], sc) < 0.4) {
      const k = o.vers, voisins = [];
      (g.edges[k] || []).forEach(function (e) { if (e.to !== o.prec && _surNiv(g, e.to, niv)) voisins.push(e.to); });
      const l = voisins.length ? voisins : [o.prec];
      o.prec = k; o.vers = l[Math.floor(Math.random() * l.length)];
    }
    const nd = g.nodes[o.vers];
    _marcher(p, ctx, o, nd.x, nd.y, v, dt, proche);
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

  // S'éloigner du point connu, le long des tracés (sans lui : de carrefour en carrefour au hasard).
  function _seDisperser(p, ctx, o, t, dt, pense, v, d) {
    if (!p.connue) { _patrouiller(p, ctx, o, t, dt, v, d <= REGLES.regleM); return; }
    if (pense || !o.cible) {
      const c = _carteC(p, ctx, t);
      o.cible = c ? _R().suivant(c, o, ctx.sc, -1) : null;
    }
    if (o.cible) _marcher(p, ctx, o, o.cible.x, o.cible.y, v, dt, d <= REGLES.regleM);
    else o.marche = Math.max(0, o.marche - dt * 4);
  }

  // Chute, puis la flaque s'étale ; une fois couché et la flaque étalée, plus rien à faire (o.gisant).
  function _mort(p, ctx, o, t) {
    if (o.gisant) return;
    const k = (t - o.mortT) / REGLES.chuteMs, F = _S().REGLES.flaque;
    if (o.os) _C().corps.tomber(o.os, k);
    // 🩸 Tué pendant un clignotement (touché juste avant) : sans cela il pouvait rester invisible.
    if (o.mesh) o.mesh.visible = true;
    _placer(p, ctx, o);
    const e = Math.max(0, t - o.mortT - REGLES.chuteMs) / (F.etaleS * 1000);
    if (o.sang) _S().etaler(o, e);
    if (k >= 1 && (!o.sang || !o.sang.flaque || e >= 1)) o.gisant = true;
  }

  // Au-delà de REGLES.corps.max corps, les plus anciens s'effacent (avec leur flaque, enfant de leur groupe).
  function _plafondCorps(p) {
    const corps = p.pnj.filter(function (o) { return o.mortT; });
    corps.sort(function (a, b) { return a.mortT - b.mortT; });
    for (let i = 0; i < corps.length - REGLES.corps.max; i++) _supprimer(p, corps[i]);
  }

  // Fin de la partie (repartir) : les corps s'effacent.
  function effacerCorps(p) {
    p.pnj.slice().forEach(function (o) { if (o.mortT) _supprimer(p, o); });
  }

  function _supprimer(p, o) {
    _retirer(o);
    const i = p.pnj.indexOf(o);
    if (i >= 0) p.pnj.splice(i, 1);
  }

  // ── Voitures de police : dépôt ──────────────────────────────────────────────────────────────────────

  // Deux agents au plus, dans le plafond du cran (deux au moins : une voiture posée à un cran bas dépose quand même).
  function _deposer(p, ctx, v) {
    const sc = ctx.sc, R = _R();
    for (let k = 0; k < 2 && _vivants(p, "policier").length < Math.max(2, _plafond(p.niveau)); k++) {
      const a = (v.cap || 0) + (k ? -Math.PI / 2 : Math.PI / 2);
      const pl = R.placeProche(ctx, v.x + Math.cos(a) * 1.2 * sc, v.y + Math.sin(a) * 1.2 * sc, 2);
      if (pl) (v.agents = v.agents || []).push(_policier(p, ctx, pl.x, pl.y));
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
        (p.voitures || []).some(function (v) { return _V().guette(v) && voit(v, _V().REGLES.voitM); }),
      passant: pnj.some(function (o) { return o.type === "passant" && voit(o, REGLES.passants.vueM); }) };
  }

  // La police oublie tout (recherche tombée à 0 sans être vu) : point connu effacé, témoins en attente annulés.
  function oublier(p) {
    p.connue = null; p.connueN = (p.connueN || 0) + 1; p.carteC = null;
    (p.pnj || []).forEach(function (o) { o.temoin = null; });
  }

  function cibles(p) { return p.pnj.filter(function (o) { return !o.mortT; }); }

  // Touché par le joueur : clignote et recule d'un pas (s'il tient debout), tombe à 0 point. cause (à la mort) :
  // { de: { x, y } } (tir : il tombe loin du tireur) ou { cap } (écrasé : dans le sens de la voiture, rad).
  function toucher(p, ctx, o, degats, cause) {
    o.pv -= degats;
    o.toucheT = performance.now();
    o.trajet = null;
    if (o.pv > 0) {
      const pos = ctx.pos, l = Math.hypot(o.x - pos.x, o.y - pos.y) || 1, m = REGLES.touche.reculM * ctx.sc;
      _R().avancer(o, ctx, o.x + (o.x - pos.x) / l * m, o.y + (o.y - pos.y) / l * m, REGLES.touche.reculM, 1, true);
      _placer(p, ctx, o);
      if (o.type === "passant") temoins(p, ctx, o, "t" + performance.now(), 99);
      return { tombe: false };
    }
    o.mortT = performance.now();
    o.temoin = null; o.gisant = false; o.marche = 0;
    const c = cause || {}, de = c.de || ctx.pos;
    const dir = Number.isFinite(c.cap) ? { x: Math.cos(c.cap), y: Math.sin(c.cap) } : { x: o.x - de.x, y: o.y - de.y };
    _S().tuer(p, ctx, o, dir, Number.isFinite(c.cap));
    _plafondCorps(p);
    if (o.type === "policier") _lacherArme(p, ctx, o);
    return { tombe: true };
  }

  // Police (et voitures de police) retirées, recherche tombée. tout : passants, voitures qui circulent et munitions
  // aussi (les voitures garées restent) ; "niveau" : tout, voitures garées comprises (autre niveau).
  // Les corps restent (sauf tout) : effacerCorps à la fin de la partie.
  function disperser(p, ctx, tout) {
    p.pnj.slice().forEach(function (o) { if (tout || (o.type === "policier" && !o.mortT)) _supprimer(p, o); });
    _V().disperser(p, tout);
    if (tout) { p.objets.forEach(_retirer); p.objets = []; }
    p.carteJ = null; p.carteC = null; p.connue = null; p.connueN = (p.connueN || 0) + 1;
  }

  function liberer(p, contexteMort) {
    if (_S()) _S().liberer(p);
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
      patrouilles: _vivants(p, "policier").filter(function (o) { return o.etat === "patrouille"; }).length,
      policeRecycles: p.policeRecycles || 0,
      morts: (p.pnj || []).filter(function (o) { return o.mortT; }).length,
      corps: (p.pnj || []).filter(function (o) { return o.mortT && o.mesh && o.mesh.parent; }).length,
      gisants: (p.pnj || []).filter(function (o) { return o.gisant; }).length,
      flaques: (p.pnj || []).filter(function (o) { return o.sang && o.sang.flaque && o.sang.flaque.parent; }).length,
      trainees: (p.pnj || []).filter(function (o) { return o.sang && o.sang.traineeMesh; }).length,
      sang: Object.assign({ permis: !!p.sang }, _S() ? _S().etat(p, p.ctx) : {}),
      objets: (p.objets || []).length, pois: (p.pois || []).length, triangles: Math.round(tri),
      passantsVoulus: p.passantsVoulus || 0, longueurM: p.longueur ? Math.round(p.longueur.m) : 0,
      recycles: p.recycles || 0, apparitions: (p.apparitions || []).slice(),
      objetsListe: (p.objets || []).map(function (o) {
        return { type: o.type, x: +o.x.toFixed(1), y: +o.y.toFixed(1), fusil: !!o.fusil,
          visible: !!o.mesh && o.mesh.visible,
          resteS: o.finT ? +((o.finT - performance.now()) / 1000).toFixed(1) : null };
      }),
      connue: p.connue ? { x: +p.connue.x.toFixed(1), y: +p.connue.y.toFixed(1) } : null,
      gabarits: !!T, liste: (p.pnj || []).map(function (o) {
        return { id: o.id, type: o.type, genre: o.genre, x: +o.x.toFixed(1), y: +o.y.toFixed(1), pv: o.pv,
          mort: !!o.mortT, etat: o.etat,
          voit: !!o.voit, temoin: !!o.temoin, clignote: !!o.toucheT && performance.now() - o.toucheT <
            REGLES.touche.clignoteMs };
      })
    });
  }

  window.KtaAddons = window.KtaAddons || {};
  window.KtaAddons.cavaleMonde = { REGLES: REGLES, peupler: peupler, dessiner: dessiner, changerNiveau: changerNiveau,
    recaler: recaler, animer: animer, temoins: temoins, cibles: cibles, toucher: toucher, connaitre: connaitre,
    oublier: oublier, vu: vu,
    disperser: disperser, effacerCorps: effacerCorps,
    sireneLaPlusProche: sireneLaPlusProche, liberer: liberer, etat: etat, poserEssai: poserEssai,
    poserA: poserA };
})();
