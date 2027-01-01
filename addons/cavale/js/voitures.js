/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// addons/cavale/js/voitures.js — les voitures de Cavale : tronçons roulables, voitures civiles qui circulent, voitures
// de police (gyrophare deux tons, déposent deux agents là où la police croit le joueur), voitures garées des POI
// Véhicule (masqués par la prise, redessinés ici), voiture abandonnée par le joueur ; évitement et accidents ; barrages
// de police aux crans 4-5 ; garages où l'on repeint sa voiture.
// Expose window.KtaAddons.cavaleVoitures = { REGLES, routes, peupler, population, animer, obstacles, prenable,
// interditPour, cercles, distanceA, dessiner, maillage, eteindre, supprimer, guette, disperser,
// sireneLaPlusProche, liberer, etat, poserEssai, barrage, garages, garageA, repeindre }.
// ⚠️ contrat : une voiture ne roule que sur les tronçons ROULABLES du niveau (routes : règles de l'itinéraire de l'app,
// Pathfinder.passagesDesSegments — ni chatière, ni passage sous REGLES.basM, ni eau profonde, ni jonction entre
// niveaux) ; plan sans tronçon roulable = aucune voiture (ni civile, ni police, ni POI repris). Elle freine devant le
// joueur à pied et ne roule jamais sur un agent : devant un passant, un agent ou une voiture arrêtée, elle s'écarte
// si la place est libre (ctx.libre), sinon elle attend.
// Accidents : deux voitures qui se touchent s'arrêtent et s'écartent ; un gros choc ôte un palier d'état (vitesse
// max réduite, REGLES.etatV). Celui du joueur est rendu à cavale.js (r.accidents) qui en fait un délit ou non.
// Barrage : deux voitures de police posées en travers, juste avant un carrefour roulable sur la route du joueur au
// volant ; on le contourne (autre route) ou on le force (gros choc : la voiture touchée est poussée de côté).
// 🩸 Reprise du contexte WebGL : géométries et matériaux morts avec l'ancien contexte (jamais dispose()), tout refait.

(function () {
  "use strict";

  const REGLES = {
    // Voitures de police par cran (0 à 5) qui roulent vers le point connu, et patrouilles en plus (au hasard autour du
    // joueur, gyrophare sans sirène). 🩸 Ne jamais nommer une clé `police` : c'est la couleur plus bas (une clé en
    // double prend la dernière valeur : le quota lisait un caractère de la couleur, 0 voiture aux crans 2 et 4, 5 au 5).
    civiles: 3, vitesse: 5, policeParCran: [0, 0, 1, 1, 2, 3], patrouillesParCran: [0, 0, 0, 0, 1, 1],
    // Vitesse d'une voiture de police en route (m/s) : + vitesseParCran au-dessus du cran 2 ; au cran `chasseDesCran`
    // et plus, une voiture qui voit le joueur au volant le suit au lieu de s'arrêter déposer ses agents.
    vitessePolice: 7.5, vitesseParCran: 1.5, chasseDesCran: 3, accel: 3, freinage: 9,
    deposerM: 14, voitM: 22, apparitionM: [20, 45], apparitionPoliceM: [30, 55], quitteM: 40,
    // Voiture de police garée après son dépôt : repart vers le point connu quand la police en apprend un autre (après
    // `repartS` s), retirée hors de vue à plus de quitteM ; patrouille retirée hors de vue à plus de `patrouilleQuitteM`.
    repartS: 4, patrouilleQuitteM: 70,
    // Évitement : obstacle à moins de `devantM` m devant le pare-chocs, dans la largeur (demi-largeur + marge) ; écart
    // sur le côté jusqu'à `ecartMax` m (à `ecartV` m/s, vitesse × `lentEcart`) si la place est libre, sinon frein ;
    // demi-tour après `demiTourS` s à l'arrêt.
    devantM: 3.2, demiLargeur: 0.7, marge: 0.25, ecartMax: 1.7, ecartV: 1.6, lentEcart: 0.45, demiTourS: 4,
    // Tronçons roulables : vide sous `basM` m (sol relevé) refusé ; tolérance de mesure `toleranceM`.
    basM: 2, toleranceM: 0.2,
    // Gabarit : 3,2 × 1,4 m ; collisions par deux cercles (centre ± `cercleDx` m, rayon `cercleR`).
    demiL: 1.6, cercleDx: 0.85, cercleR: 0.72,
    // Chocs (m/s de choc) : sous `chocLeger` rien ; au-delà de `chocGros` un palier d'état (vitesse max × etatV).
    chocLeger: 1.5, chocGros: 5, chocArretS: 1.5, chocRepousseM: 0.35, etatV: [1, 0.8, 0.6, 0.42, 0.28],
    // Voiture de police arrêtée : prenable s'il n'y a plus d'agent debout à moins de `gardeeM` m d'elle.
    monterM: 2, gardeeM: 6, jonctionM: 1.3, jonctionBoutM: 2,
    couleurs: ["#7a3b2e", "#3e5a3a", "#8c8a7e", "#5b4a6a", "#6b5a3a"], police: "#1d2c52",
    // Barrages (crans `desCran` et plus, joueur au volant) : carrefour roulable (3 tronçons roulables ou plus) à
    // [distM] m du joueur par les tracés, devant lui (± angleDeg, pas plus de × detour la ligne droite), hors de sa
    // vue si possible ; voitures à `reculM` et `reculM` + `decaleM` m avant le carrefour, à ± `ecartM` m de l'axe. Un
    // toutes les `pauseS` s au plus ; retiré à plus de `quitteM` m hors de vue ou sous le cran ; vu à `voitM` m :
    // agents déposés. Forcé (gros choc) : la voiture touchée est poussée de `forceM` m le long de son axe.
    barrage: { desCran: 4, distM: [35, 90], angleDeg: 35, detour: 1.25, reculM: 2.2, decaleM: 1.8, ecartM: 0.9,
      pauseS: 25, quitteM: 110, voitM: 30, forceM: 1.8 },
    // Garages (repeindre) : POI de ce tag (tag principal) au niveau, à `accrocheM` m au plus d'un tronçon roulable ;
    // `max` par niveau, à `ecartM` m l'un de l'autre ; on y entre à `rayonM` m du point du tracé, on en sort à
    // `sortieM`.
    garage: { tag: "epure", max: 2, accrocheM: 6, ecartM: 40, rayonM: 2.5, sortieM: 6 },
    gyrophare: { pasMs: 170, suite: ["b", "r", "b", "r", "w"] }
  };
  const COULEURS = { socle: 0x18191c, bleu: 0x2a5cff, rouge: 0xff2a2a, blanc: 0xf2f2ff, garage: 0xf4c542 };
  const STATIQUES = { garee: true, poi: true, abandonnee: true, joueur: true, barrage: true };

  function _C() { return window.KtaAddonsCommun; }
  function _R() { return window.KtaAddonsCommun.reseau; }
  function _d(a, b, sc) { return Math.hypot(a.x - b.x, a.y - b.y) / sc; }
  function _cle(a, b) { return a < b ? a + "|" + b : b + "|" + a; }
  function _arret(v) { return Math.abs(v.vitesse || 0) < 0.3; }
  // Nœud du niveau (🩸 niveau null = plan à un niveau : tout le réseau).
  function _surNiv(g, k, niv) {
    if (niv === null || niv === undefined) return true;
    const l = g.nodeLevels && g.nodeLevels[k];
    return !l || !l.size || l.has(niv);
  }

  // ── Tronçons roulables ──────────────────────────────────────────────────────────────────────────────

  // Réseau roulable du niveau (graphe de RoadGraph) → { g, niveau, interdit (Set de « a|b »), jonctions, aretes,
  // noeuds (Set), filtre(u, v) }, refait quand le graphe ou le niveau change (recaler le vide).
  function routes(p, ctx) {
    const RG = window.RoadGraph, g = RG && typeof RG.getGraph === "function" ? RG.getGraph() : null;
    if (p.routes && p.routes.g === g && p.routes.niveau === ctx.niveau) return p.routes;
    const out = { g: g, niveau: ctx.niveau, interdit: new Set(), jonctions: [], aretes: 0, noeuds: new Set(),
      refus: { chatiere: 0, bas: 0, eau: 0, jonction: 0 } };
    out.filtre = function (u, v) { return !out.interdit.has(_cle(u, v)); };
    p.routes = out;
    if (!g || !g.nodes || !g.nodes.length) return out;
    const niv = ctx.niveau, sur = function (k) { return _surNiv(g, k, niv); };
    (g.segments || []).forEach(function (s) {
      if (s.roadType !== "jonction" && s.level !== "transit") return;
      out.interdit.add(_cle(s.a, s.b));
      out.jonctions.push([s.a, s.b]);
      out.refus.jonction++;
    });
    const liste = [], cles = [], paires = [];
    for (let u = 0; u < g.nodes.length; u++) {
      if (!sur(u)) continue;
      (g.edges[u] || []).forEach(function (e) {
        const k = _cle(u, e.to);
        if (e.to <= u || !sur(e.to) || out.interdit.has(k)) return;
        liste.push({ a: g.nodes[u], b: g.nodes[e.to], level: niv });
        cles.push(k);
        paires.push([u, e.to]);
      });
    }
    const PF = window.Pathfinder, mes = PF && typeof PF.passagesDesSegments === "function" ?
      PF.passagesDesSegments(liste, { seuilBasM: REGLES.basM }) : [];
    const tol = REGLES.toleranceM * ctx.sc;
    cles.forEach(function (k, i) {
      const m = mes[i] || {};
      const raison = m.chatieres > 0 ? "chatiere" : m.eauProfondePx > 0 ? "eau" :
        m.basPx > tol || m.coupe ? "bas" : null;
      if (raison) { out.interdit.add(k); out.refus[raison]++; return; }
      out.aretes++;
      out.noeuds.add(paires[i][0]); out.noeuds.add(paires[i][1]);
    });
    return out;
  }

  // Le pas d'une voiture de (x0, y0) à (x1, y1) px passe-t-il par un passage interdit ? → raison ou null. Même mesure
  // que les tronçons (chatière, passage bas, eau profonde), et le corps d'une galerie de jonction hors de ses bouts.
  function interditPour(p, ctx, x0, y0, x1, y1) {
    const PF = window.Pathfinder, sc = ctx.sc;
    if (PF && typeof PF.passagesDesSegments === "function") {
      const m = PF.passagesDesSegments([{ a: { x: x0, y: y0 }, b: { x: x1, y: y1 }, level: ctx.niveau }],
        { seuilBasM: REGLES.basM })[0] || {};
      if (m.chatieres > 0) return "chatiere";
      if (m.eauProfondePx > 0) return "eau";
      if (m.basPx > REGLES.toleranceM * sc || m.coupe) return "bas";
    }
    const R = routes(p, ctx), g = R.g;
    if (!g) return null;
    const bout = function (k) {
      const l = g.nodeLevels && g.nodeLevels[k];
      return !l || !l.size || Array.from(l).some(function (x) { return x !== "transit"; });
    };
    for (let i = 0; i < R.jonctions.length; i++) {
      const a = g.nodes[R.jonctions[i][0]], b = g.nodes[R.jonctions[i][1]];
      const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((x1 - a.x) * dx + (y1 - a.y) * dy) / l2)) : 0;
      if (Math.hypot(x1 - (a.x + t * dx), y1 - (a.y + t * dy)) / sc > REGLES.jonctionM) continue;
      const pres = [[R.jonctions[i][0], a], [R.jonctions[i][1], b]].some(function (c) {
        return bout(c[0]) && Math.hypot(x1 - c[1].x, y1 - c[1].y) / sc < REGLES.jonctionBoutM;
      });
      if (!pres) return "jonction";
    }
    return null;
  }

  // ── Gabarit, distances ──────────────────────────────────────────────────────────────────────────────

  // Deux cercles de collision d'une voiture (px) : avant et arrière.
  function cercles(v, sc) {
    const k = REGLES.cercleDx * sc, c = Math.cos(v.cap || 0), s = Math.sin(v.cap || 0);
    return [{ x: v.x + c * k, y: v.y + s * k }, { x: v.x - c * k, y: v.y - s * k }];
  }

  // Distance (m) de (x, y) px à la caisse d'une voiture (rectangle 3,2 × 1,4 m) ; 0 dedans.
  function distanceA(v, x, y, sc) {
    const c = Math.cos(v.cap || 0), s = Math.sin(v.cap || 0), rx = (x - v.x) / sc, ry = (y - v.y) / sc;
    const lx = Math.abs(rx * c + ry * s), ly = Math.abs(-rx * s + ry * c);
    return Math.hypot(Math.max(0, lx - REGLES.demiL), Math.max(0, ly - REGLES.demiLargeur));
  }

  // Voiture que le joueur à pied peut prendre (à monterM de la caisse) : garée d'un POI, abandonnée, ou civile
  // arrêtée ; la plus proche → voiture ou null.
  function prenable(p, ctx) {
    let best = null, bd = Infinity;
    (p.voitures || []).forEach(function (v) {
      if (v.etat === "joueur") return;
      if (v.police) {
        if ((v.etat !== "garee" && v.etat !== "barrage") || _gardee(p, ctx, v)) return;
      } else if (!(v.etat === "poi" || v.etat === "abandonnee" || _arret(v))) return;
      const d = distanceA(v, ctx.pos.x, ctx.pos.y, ctx.sc);
      if (d <= REGLES.monterM && d < bd) { bd = d; best = v; }
    });
    return best;
  }

  function _gardee(p, ctx, v) {
    return (p.pnj || []).some(function (o) {
      return o.type === "policier" && !o.mortT && _d(o, v, ctx.sc) <= REGLES.gardeeM;
    });
  }

  // Voiture de police arrêtée dont tous les agents déposés sont morts : personne pour la conduire, elle reste là.
  function _sansAgent(v) {
    return (v.etat === "garee" || v.etat === "barrage") && !!v.agents && v.agents.length > 0 &&
      v.agents.every(function (o) { return !!o.mortT; });
  }

  // Quelqu'un y est encore pour voir : garée, ses agents sont dehors et voient eux-mêmes.
  function guette(v) { return !!v.police && v.etat !== "garee" && !_sansAgent(v); }

  // ── Dessin ──────────────────────────────────────────────────────────────────────────────────────────

  function _gab(p, ctx) {
    if (p.gabV) return p.gabV;
    const T = ctx.THREE, nu = function (c) { return new T.MeshBasicMaterial({ color: c }); };
    p.gabV = { geo: {}, socle: new T.BoxGeometry(0.9, 0.08, 0.3), feu: new T.BoxGeometry(0.32, 0.12, 0.22),
      eclair: new T.BoxGeometry(0.08, 0.08, 0.08), padSol: new T.PlaneGeometry(3.6, 2.6),
      padBord: new T.BoxGeometry(3.6, 0.03, 0.12), m: { corps: new T.MeshLambertMaterial({ vertexColors: true }),
        socle: new T.MeshLambertMaterial({ color: COULEURS.socle }), bleu: nu(COULEURS.bleu),
        rouge: nu(COULEURS.rouge), blanc: nu(COULEURS.blanc), garage: nu(COULEURS.garage),
        padSol: new T.MeshBasicMaterial({ color: COULEURS.garage, transparent: true, opacity: 0.28,
          depthWrite: false, side: T.DoubleSide }) } };
    return p.gabV;
  }

  function _geo(p, ctx, couleur) {
    const G = _gab(p, ctx), k = couleur || "vue";
    if (!G.geo[k]) G.geo[k] = ctx.modele("vehicule", couleur ? { carrosserie: couleur } : undefined);
    return G.geo[k];
  }

  // Sol sous la voiture, relu seulement quand elle a bougé de 0,1 m (en pente, pas de marche visible).
  function _sol(ctx, o) {
    if (typeof ctx.sol !== "function") return 0;
    if (o.solY === undefined || Math.hypot(o.x - o.solX, o.y - o.solZ) > 0.1 * ctx.sc) {
      o.solY = ctx.sol(o.x, o.y); o.solX = o.x; o.solZ = o.y;
    }
    return o.solY;
  }

  function placer(ctx, v) {
    if (!v.mesh) return;
    v.mesh.position.set(v.x / ctx.sc, _sol(ctx, v), v.y / ctx.sc);
    v.mesh.rotation.y = -(v.cap || 0);
    v.mesh.visible = v.etat !== "joueur";
  }

  function maillage(p, ctx, v) {
    const T = ctx.THREE, G = _gab(p, ctx), geo = _geo(p, ctx, v.couleur);
    if (!geo) return;
    const grp = new T.Group();
    grp.add(new T.Mesh(geo, G.m.corps));
    if (v.police || v.exPolice) {
      const h = 1.3, socle = new T.Mesh(G.socle, G.m.socle);
      socle.position.set(-0.2, h + 0.04, 0);
      socle.rotation.y = Math.PI / 2;
      const feux = { b: new T.Mesh(G.feu, G.m.bleu), r: new T.Mesh(G.feu, G.m.rouge),
        w: new T.Mesh(G.eclair, G.m.blanc) };
      feux.b.position.set(-0.2, h + 0.14, -0.25); feux.r.position.set(-0.2, h + 0.14, 0.25);
      feux.w.position.set(-0.2, h + 0.16, 0); feux.w.scale.set(2, 1.4, 2);
      grp.add(socle, feux.b, feux.r, feux.w);
      v.feux = feux;
      if (!v.police) eteindre(v);
    }
    v.mesh = grp;
    placer(ctx, v);
    ctx.groupe.add(grp);
  }

  function eteindre(v) {
    if (v.feux) v.feux.b.visible = v.feux.r.visible = v.feux.w.visible = false;
  }

  function dessiner(p, ctx, neuf) {
    if (neuf) p.gabV = null;
    (p.voitures || []).forEach(function (v) { v.mesh = null; v.feux = null; maillage(p, ctx, v); });
    if (p.garages) p.garages.liste.forEach(function (g) { g.mesh = null; _padMaillage(p, ctx, g); });
  }

  function _retirer(v) {
    if (v.mesh && v.mesh.parent) v.mesh.parent.remove(v.mesh);
    v.mesh = null; v.feux = null;
  }

  function supprimer(p, v) {
    _retirer(v);
    const i = p.voitures.indexOf(v);
    if (i >= 0) p.voitures.splice(i, 1);
  }

  function _nouvelle(p, ctx, o) {
    const v = Object.assign({ type: "voiture", cap: 0, vitesse: 0, decal: 0, decalCible: 0, attente: 0, degats: 0,
      noeud: null, prec: null, gyroT: 0, chocs: {}, id: ++p.voituresId }, o);
    v.bx = v.x; v.by = v.y;
    p.voitures.push(v);
    maillage(p, ctx, v);
    return v;
  }

  // ── Population ──────────────────────────────────────────────────────────────────────────────────────

  // Voitures garées des POI Véhicule du niveau (lues par les connecteurs ; leur volume est masqué par la prise).
  function peupler(p, ctx) {
    p.voitures = p.voitures || [];
    p.voituresId = p.voituresId || 0;
    const R = routes(p, ctx);
    garages(p, ctx);
    if (!R.aretes) return 0;
    const vus = {}, Rs = _R();
    let n = 0;
    Rs.tab(window.getEditorPoints).concat(Rs.tab(window.getAllEmbeddedPoints)).forEach(function (q) {
      if (!q || !Array.isArray(q.tags) || q.tags[0] !== "vehicule" || !Rs.surNiveau(q, ctx.niveau)) return;
      if (!Number.isFinite(q.x) || !Number.isFinite(q.y)) return;
      const cle = Math.round(q.x) + "," + Math.round(q.y);
      if (vus[cle]) return;
      vus[cle] = true;
      const s = R.g ? Rs.accrocher(R.g, q, ctx.niveau) : null;
      const cap = s ? Math.atan2(R.g.nodes[s.b].y - R.g.nodes[s.a].y, R.g.nodes[s.b].x - R.g.nodes[s.a].x) : 0;
      _nouvelle(p, ctx, { x: q.x, y: q.y, cap: cap, etat: "poi", couleur: null, poi: true });
      n++;
    });
    return n;
  }

  // Nœud roulable de départ à [d0, d1] m de `origine` (px), à 8 m au moins du joueur, hors de sa vue si possible.
  function _depart(p, ctx, origine, d0, d1) {
    const R = routes(p, ctx), g = R.g, sc = ctx.sc, pos = ctx.pos;
    if (!g || !R.aretes) return null;
    const dans = [];
    R.noeuds.forEach(function (k) {
      const nd = g.nodes[k], d = _d(nd, origine, sc);
      if (d >= d0 && d <= d1 && _d(nd, pos, sc) >= 8 && ctx.libre(nd.x, nd.y)) dans.push(k);
    });
    const caches = [], vus = [];
    for (let n = 0; n < 24 && dans.length; n++) {
      const k = dans.splice(Math.floor(Math.random() * dans.length), 1)[0], nd = g.nodes[k];
      (ctx.ligneBloquee(pos.x, pos.y, nd.x, nd.y) ? caches : vus).push(k);
    }
    const l = caches.length ? caches : vus;
    if (!l.length) return null;
    const k = l[Math.floor(Math.random() * l.length)];
    return { x: g.nodes[k].x, y: g.nodes[k].y, noeud: k };
  }

  // Effectifs : civiles qui circulent, police selon le cran (vers là où la police croit le joueur).
  function population(p, ctx, t, depart) {
    const V = REGLES, R = routes(p, ctx);
    garages(p, ctx);
    if (!R.aretes) return;
    const niv = p.niveau || 0;
    const civiles = p.voitures.filter(function (v) {
      return !v.police && (v.etat === "route" || (v.etat === "choc" && v.etatAvant === "route"));
    }).length;
    if (civiles < V.civiles) {
      const a = _depart(p, ctx, ctx.pos, depart ? 8 : V.apparitionM[0], V.apparitionM[1]);
      if (a) _nouvelle(p, ctx, { x: a.x, y: a.y, noeud: a.noeud, etat: "route",
        couleur: V.couleurs[Math.floor(Math.random() * V.couleurs.length)] });
    }
    const police = p.voitures.filter(function (v) {
      return v.police && v.etat !== "depart" && v.etat !== "barrage" && v.etat !== "patrouille" && !_sansAgent(v);
    }).length, patrouilles = p.voitures.filter(function (v) { return v.police && v.etat === "patrouille"; });
    const reagit = t >= (p.reactionFin || 0), quotaP = V.patrouillesParCran[niv] || 0;
    // Sans place connue (autre niveau sous recherche), tout l'effectif patrouille ; dès qu'une place est apprise, les
    // patrouilles en trop y vont.
    const voulus = p.connue ? V.policeParCran[niv] || 0 : 0;
    const voulusP = quotaP + (p.connue ? 0 : V.policeParCran[niv] || 0);
    if (police < voulus && patrouilles.length > quotaP) { patrouilles[0].etat = "approche"; patrouilles[0].noeud = null; }
    else if (reagit && police < voulus) {
      const a = _depart(p, ctx, p.connue, V.apparitionPoliceM[0], V.apparitionPoliceM[1]);
      if (a) _nouvelle(p, ctx, { x: a.x, y: a.y, noeud: a.noeud, etat: "approche", police: true, couleur: V.police });
    } else if (reagit && patrouilles.length + (p.connue ? 0 : police) < voulusP) {
      const a = _depart(p, ctx, ctx.pos, V.apparitionPoliceM[0], V.apparitionPoliceM[1]);
      if (a) _nouvelle(p, ctx, { x: a.x, y: a.y, noeud: a.noeud, etat: "patrouille", police: true, couleur: V.police });
    }
    const B = V.barrage;
    if (niv >= B.desCran && p.conduite && !(p.essai && p.essai.sansBarrage) && t - (p.barrageT || -1e9) >
      B.pauseS * 1000 && !p.voitures.some(function (v) { return v.etat === "barrage" && !_sansAgent(v); })) {
      // Pas de carrefour qui convienne : nouvel essai dans 3 s.
      p.barrageT = barrage(p, ctx) ? t : t - (B.pauseS - 3) * 1000;
    }
  }

  // ── Barrages ────────────────────────────────────────────────────────────────────────────────────────

  // Pose un barrage devant le joueur au volant (voir REGLES.barrage) → { noeud, x, y, voitures } ou null.
  function barrage(p, ctx) {
    const B = REGLES.barrage, R = routes(p, ctx), g = R.g, c = p.conduite, sc = ctx.sc, pos = ctx.pos, Rs = _R();
    if (!g || !R.aretes || !c) return null;
    const carte = Rs.carte(pos, ctx.niveau, R.filtre);
    if (!carte) return null;
    const ux = Math.cos(c.v.cap || 0), uy = Math.sin(c.v.cap || 0), cosMax = Math.cos(B.angleDeg * Math.PI / 180);
    const voisins = function (k) {
      return (g.edges[k] || []).map(function (e) { return e.to; }).filter(function (n) {
        return _surNiv(g, n, ctx.niveau) && R.filtre(k, n);
      });
    };
    let best = null;
    R.noeuds.forEach(function (k) {
      const dr = carte.dist[k] / sc;
      if (!(dr >= B.distM[0] && dr <= B.distM[1]) || voisins(k).length < 3) return;
      const nd = g.nodes[k], dx = (nd.x - pos.x) / sc, dy = (nd.y - pos.y) / sc, dl = Math.hypot(dx, dy);
      if (dl < 1 || (dx * ux + dy * uy) / dl < cosMax || dr > dl * B.detour) return;
      const score = dr + (ctx.ligneBloquee(pos.x, pos.y, nd.x, nd.y) ? 0 : 1000);
      if (!best || score < best.score) best = { k: k, score: score };
    });
    if (!best) return null;
    // Le tronçon par lequel le joueur arrive : le voisin le plus proche de lui par les tracés.
    const k = best.k, nk = g.nodes[k];
    let j = -1;
    voisins(k).forEach(function (n) { if (j < 0 || carte.dist[n] < carte.dist[j]) j = n; });
    const nj = g.nodes[j], l = Math.hypot(nk.x - nj.x, nk.y - nj.y) || 1;
    const u = { x: (nk.x - nj.x) / l, y: (nk.y - nj.y) / l }, n = { x: -u.y, y: u.x }, cap = Math.atan2(n.y, n.x);
    const ids = [];
    [[-B.reculM, B.ecartM], [-B.reculM - B.decaleM, -B.ecartM]].forEach(function (pl, i) {
      const x = nk.x + (u.x * pl[0] + n.x * pl[1]) * sc, y = nk.y + (u.y * pl[0] + n.y * pl[1]) * sc;
      const q = Rs.placeProche(ctx, x, y, 1);
      if (!q) return;
      const v = _nouvelle(p, ctx, { x: q.x, y: q.y, cap: cap + (i ? Math.PI : 0), police: true, couleur: REGLES.police,
        etat: "barrage", noeudBarrage: k });
      ids.push(v.id);
    });
    if (!ids.length) return null;
    p.barrages = (p.barrages || 0) + 1;
    return { noeud: k, x: nk.x, y: nk.y, voitures: ids, approche: [nj.x, nj.y] };
  }

  // ── Garages ─────────────────────────────────────────────────────────────────────────────────────────

  // Garages du niveau (POI du tag REGLES.garage.tag, accrochés à un tronçon roulable), refaits quand les tronçons
  // roulables changent → [{ id, x, y (point du tracé, px), cap, poi }].
  function garages(p, ctx) {
    const R = routes(p, ctx);
    if (p.garages && p.garages.routes === R) return p.garages.liste;
    _retirerGarages(p);
    const G = REGLES.garage, sc = ctx.sc, Rs = _R(), liste = [];
    if (R.g && R.aretes) {
      Rs.tab(window.getEditorPoints).concat(Rs.tab(window.getAllEmbeddedPoints)).forEach(function (q) {
        if (liste.length >= G.max || !q || !Array.isArray(q.tags) || q.tags[0] !== G.tag) return;
        if (!Rs.surNiveau(q, ctx.niveau) || !Number.isFinite(q.x) || !Number.isFinite(q.y)) return;
        const s = Rs.accrocher(R.g, q, ctx.niveau, R.filtre);
        if (!s || s.dist / sc > G.accrocheM) return;
        const pr = s.projection;
        if (liste.some(function (o) { return _d(o, pr, sc) < G.ecartM; })) return;
        const a = R.g.nodes[s.a], b = R.g.nodes[s.b];
        liste.push({ id: liste.length + 1, x: pr.x, y: pr.y, cap: Math.atan2(b.y - a.y, b.x - a.x),
          poi: { x: q.x, y: q.y } });
      });
    }
    p.garages = { routes: R, liste: liste };
    liste.forEach(function (g) { _padMaillage(p, ctx, g); });
    return liste;
  }

  // Garage à `m` m (rayonM par défaut) de (x, y) px → garage ou null.
  function garageA(p, ctx, x, y, m) {
    const lim = (m || REGLES.garage.rayonM) * ctx.sc;
    return garages(p, ctx).find(function (g) { return Math.hypot(g.x - x, g.y - y) <= lim; }) || null;
  }

  // Aire du garage au sol : fond translucide et bord, dans l'axe du tracé.
  function _padMaillage(p, ctx, g) {
    const T = ctx.THREE, G = _gab(p, ctx), grp = new T.Group(), sol = new T.Mesh(G.padSol, G.m.padSol);
    sol.rotation.x = -Math.PI / 2;
    sol.position.y = 0.02;
    grp.add(sol);
    [[0, 1.3, 0], [0, -1.3, 0], [1.8, 0, 1], [-1.8, 0, 1]].forEach(function (b) {
      const m = new T.Mesh(G.padBord, G.m.garage);
      m.position.set(b[0], 0.03, b[1]);
      if (b[2]) { m.rotation.y = Math.PI / 2; m.scale.x = 2.6 / 3.6; }
      grp.add(m);
    });
    grp.position.set(g.x / ctx.sc, _sol(ctx, g), g.y / ctx.sc);
    grp.rotation.y = -g.cap;
    ctx.groupe.add(grp);
    g.mesh = grp;
  }

  function _retirerGarages(p) {
    if (!p.garages) return;
    p.garages.liste.forEach(function (g) { if (g.mesh && g.mesh.parent) g.mesh.parent.remove(g.mesh); g.mesh = null; });
    p.garages = null;
  }

  // Voiture repeinte (autre couleur que la sienne) : son volume est refait.
  function repeindre(p, ctx, v) {
    const l = REGLES.couleurs.filter(function (c) { return c !== v.couleur; });
    v.couleur = l[Math.floor(Math.random() * l.length)];
    v.exPolice = false;
    _retirer(v);
    maillage(p, ctx, v);
    return v.couleur;
  }

  // ── Circulation ─────────────────────────────────────────────────────────────────────────────────────

  // Obstacles des voitures de cette image (px) : le joueur à pied, les personnages debout, les voitures (2 cercles).
  function obstacles(p, ctx) {
    const out = [], sc = ctx.sc;
    if (!p.conduite) out.push({ x: ctx.pos.x, y: ctx.pos.y, r: 0.35, joueur: true });
    (p.pnj || []).forEach(function (o) {
      if (!o.mortT) out.push({ x: o.x, y: o.y, r: 0.35, police: o.type === "policier", pieton: true });
    });
    (p.voitures || []).forEach(function (v) {
      const arret = v.etat === "joueur" ? Math.abs(p.conduite ? p.conduite.vitesse : 0) < 0.3 : _arret(v);
      cercles(v, sc).forEach(function (c) {
        out.push({ x: c.x, y: c.y, r: REGLES.cercleR, v: v, arret: arret, joueur: v.etat === "joueur" });
      });
    });
    return out;
  }

  // Obstacle le plus proche dans la voie (écart `e` m) devant la voiture, de `arriere` m derrière son centre à
  // `devantM` m devant son pare-chocs → { o, av, lat } ou null. u, n : axe et normale du trajet (unitaires).
  function _dansVoie(ctx, v, u, n, e, obs, arriere) {
    const sc = ctx.sc, V = REGLES;
    let best = null;
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i];
      if (o.v === v) continue;
      const rx = (o.x - v.bx) / sc, ry = (o.y - v.by) / sc, av = rx * u.x + ry * u.y, lat = rx * n.x + ry * n.y;
      if (av < -arriere || av > V.demiL + V.devantM + o.r) continue;
      if (Math.abs(lat - e) >= V.demiLargeur + o.r + V.marge) continue;
      if (!best || av < best.av) best = { o: o, av: av, lat: lat };
    }
    return best;
  }

  // Place libre pour la caisse décalée de `e` m sur `aheadM` m devant (ctx.libre au centre et sur les flancs).
  function _placeLibre(ctx, v, u, n, e) {
    const sc = ctx.sc;
    for (let k = 0; k <= 4; k += 2) {
      for (let s = -1; s <= 1; s++) {
        const lat = e + s * 0.3, x = v.bx + (u.x * k + n.x * lat) * sc, y = v.by + (u.y * k + n.y * lat) * sc;
        if (!ctx.libre(x, y)) return false;
      }
    }
    return true;
  }

  // Écart pour passer `b` (passant, agent, voiture arrêtée) → m ou null (pas de place : la voiture attend).
  function _ecart(ctx, v, u, n, b, obs) {
    const V = REGLES, o = b.o;
    if (o.joueur || !(o.pieton || o.arret)) return null;
    const w = V.demiLargeur + o.r + V.marge + 0.1;
    const options = [b.lat + w, b.lat - w].sort(function (a1, a2) { return Math.abs(a1) - Math.abs(a2); });
    for (let i = 0; i < options.length; i++) {
      const e = options[i];
      if (Math.abs(e) > V.ecartMax) continue;
      if (_dansVoie(ctx, v, u, n, e, obs, V.demiL) || !_placeLibre(ctx, v, u, n, e)) continue;
      return e;
    }
    return null;
  }

  function _premierNoeud(p, ctx, v) {
    const R = routes(p, ctx);
    const s = R.g ? _R().accrocher(R.g, { x: v.bx, y: v.by }, ctx.niveau, R.filtre) : null;
    v.noeud = s ? (Math.random() < 0.5 ? s.a : s.b) : -1;
    v.prec = s ? (v.noeud === s.a ? s.b : s.a) : null;
  }

  // Carte roulable vers là où la police croit le joueur (refaite au plus chaque seconde, ou si ce point a bougé) ; null
  // sans place connue : jamais la place réelle du joueur.
  function _carteCible(p, ctx, t) {
    const R = routes(p, ctx), cible = p.connue, c = p.carteRoute;
    if (!cible) return null;
    if (c && c.g === R.g && (t - c.t < 1000 || Math.hypot(cible.x - c.x, cible.y - c.y) < 2 * ctx.sc)) return c;
    const n = R.g ? _R().carte(cible, ctx.niveau, R.filtre) : null;
    if (n) n.t = t;
    p.carteRoute = n;
    return n;
  }

  function _noeudSuivant(p, ctx, v, t) {
    const R = routes(p, ctx), g = R.g, k = v.noeud;
    const voisins = (g.edges[k] || []).map(function (e) { return e.to; }).filter(function (n) {
      return _surNiv(g, n, ctx.niveau) && R.filtre(k, n);
    });
    let n = -1;
    if (v.police && v.etat === "approche") {
      const c = _carteCible(p, ctx, t);
      let bd = c ? c.dist[k] : Infinity;
      if (c) voisins.forEach(function (x) { if (c.dist[x] < bd) { bd = c.dist[x]; n = x; } });
      if (n < 0) { _garer(p, v, t); return; }
    } else {
      const autres = voisins.filter(function (x) { return x !== v.prec; });
      const l = autres.length ? autres : voisins;
      n = l.length ? l[Math.floor(Math.random() * l.length)] : -1;
    }
    v.prec = k;
    v.noeud = n;
  }

  // Voiture de police arrêtée pour déposer ses agents (elle retient ce que savait la police : repartS, _rouler).
  function _garer(p, v, t) {
    v.etat = "garee"; v.vitesse = 0; v.depose = true; v.gareeT = t; v.connueN = p.connueN;
    p.deposer.push(v);
  }

  function _demiTour(v) {
    const k = v.noeud;
    v.noeud = v.prec;
    v.prec = k;
    v.attente = 0;
    v.decalCible = 0;
  }

  function _rouler(p, ctx, v, t, dt, pense, obs, r) {
    const V = REGLES, sc = ctx.sc, pos = ctx.pos, d = _d(v, pos, sc);
    if (v.feux && v.police) {
      const G = V.gyrophare, s = G.suite[Math.floor(t / G.pasMs) % G.suite.length];
      v.feux.b.visible = s === "b"; v.feux.r.visible = s === "r"; v.feux.w.visible = s === "w";
    }
    if (v.police && _sansAgent(v)) {
      // Barrage levé : simple voiture garée. Avant cela, elle se force encore (poussée au gros choc).
      if (v.etat === "barrage" && (p.niveau || 0) < V.barrage.desCran) v.etat = "garee";
      if (pense && d > V.quitteM && ctx.ligneBloquee(pos.x, pos.y, v.x, v.y)) supprimer(p, v);
      return;
    }
    if (v.police && (p.niveau || 0) === 0 && v.etat !== "depart") { v.etat = "depart"; v.noeud = null; }
    // En route sans place connue : elle patrouille (jamais vers la place réelle du joueur).
    if (v.police && v.etat === "approche" && !p.connue) { v.etat = "patrouille"; v.noeud = null; }
    if (v.etat === "barrage") {
      const B = V.barrage;
      if ((p.niveau || 0) < B.desCran) { v.etat = "depart"; v.noeud = null; return; }
      if (!pense) return;
      const voit = d <= B.voitM && !p.fin && !ctx.ligneBloquee(pos.x, pos.y, v.x, v.y);
      if (voit) {
        p.vuParPolice = true;
        if (!v.vu) { v.vu = true; p.deposer.push(v); r.barrage = true; }
      } else if (d > B.quitteM) supprimer(p, v);
      return;
    }
    if (v.police && v.depose && v.etat === "garee" && pense) {
      // Garée après un dépôt (jamais une voiture posée par un essai) : elle repart si la police apprend une autre place
      // loin d'elle, ou disparaît hors de vue (une autre viendra plus près).
      const k = p.connue;
      if (d > V.quitteM && ctx.ligneBloquee(pos.x, pos.y, v.x, v.y)) { supprimer(p, v); return; }
      if (k && v.connueN !== p.connueN && t - v.gareeT > V.repartS * 1000 && _d(v, k, sc) > 2 * V.deposerM) {
        v.etat = "approche"; v.noeud = null; v.depose = false; v.agents = null;
      }
    }
    if (v.police && v.etat === "patrouille" && pense) {
      const voit = d <= V.voitM && !ctx.ligneBloquee(pos.x, pos.y, v.x, v.y) && !p.fin;
      if (voit) { p.vuParPolice = true; v.etat = "approche"; v.noeud = null; }
      else if (d > V.patrouilleQuitteM && ctx.ligneBloquee(pos.x, pos.y, v.x, v.y)) { supprimer(p, v); return; }
    }
    if (STATIQUES[v.etat]) return;
    if (v.etat === "choc") {
      v.vitesse = 0;
      if (t < v.chocFin) return;
      v.etat = v.etatAvant || "route";
    }
    // Loin et hors de vue : une voiture de police qui repart disparaît, une civile aussi (une autre vient plus près).
    if (pense && d > (v.police ? V.quitteM : 2 * V.apparitionM[1]) && (!v.police || v.etat === "depart") &&
      ctx.ligneBloquee(pos.x, pos.y, v.x, v.y)) { supprimer(p, v); return; }
    if (v.police && v.etat === "approche" && pense) {
      const cible = p.connue, voit = d <= V.voitM && !ctx.ligneBloquee(pos.x, pos.y, v.x, v.y) && !p.fin;
      if (voit) p.vuParPolice = true;
      // Le joueur au volant, vu, aux crans hauts : elle le suit (le point connu le suit aussi) au lieu de s'arrêter.
      const chasse = voit && !!p.conduite && (p.niveau || 0) >= V.chasseDesCran;
      if (!chasse && (voit || (cible && _d(v, cible, sc) <= V.deposerM))) { _garer(p, v, t); return; }
    }
    const R = routes(p, ctx);
    if (!R.aretes) { supprimer(p, v); return; }
    if (v.noeud === null || v.noeud === undefined || v.noeud < 0) {
      _premierNoeud(p, ctx, v);
      if (v.noeud < 0) return;
    }
    const nd = R.g.nodes[v.noeud];
    if (!nd) { v.noeud = -1; return; }
    const lx = nd.x - v.bx, ly = nd.y - v.by, l = Math.hypot(lx, ly);
    if (l < 0.3 * sc) { _noeudSuivant(p, ctx, v, t); return; }
    const u = { x: lx / l, y: ly / l }, n = { x: -u.y, y: u.x };
    const vPolice = V.vitessePolice + V.vitesseParCran * Math.max(0, (p.niveau || 0) - 2);
    let cible = (v.police && (v.etat === "approche" || v.etat === "patrouille") ? vPolice : V.vitesse) *
      V.etatV[v.degats || 0];
    const b = _dansVoie(ctx, v, u, n, v.decal, obs, 0.2);
    if (b) {
      // L'écart (jusqu'à 18 lectures de la règle de la place) se décide aux images de pensée (15 Hz), gardé entre deux
      // pour le même obstacle (à 0,3 m près) ; le joueur à pied : toujours le frein, rien à garder.
      const k = v.ecartPris, meme = k && !pense && Math.hypot(k.x - b.o.x, k.y - b.o.y) < 0.3 * sc;
      const e = meme ? k.e : _ecart(ctx, v, u, n, b, obs);
      v.ecartPris = b.o.joueur ? null : { x: b.o.x, y: b.o.y, e: e };
      if (e !== null) { v.decalCible = e; cible *= V.lentEcart; v.attente = 0; }
      else {
        cible = 0;
        v.attente += dt;
        if (v.attente > V.demiTourS && !b.o.joueur && v.prec !== null && v.prec >= 0) _demiTour(v);
      }
    } else {
      v.attente = 0;
      if (v.decalCible !== 0 && !_dansVoie(ctx, v, u, n, 0, obs, V.demiL)) v.decalCible = 0;
    }
    const dv = cible - v.vitesse;
    v.vitesse += Math.max(-V.freinage * dt, Math.min(V.accel * dt, dv));
    if (p.essai && p.essai.fige) return;
    const pas = Math.min(l, Math.max(0, v.vitesse) * dt * sc);
    v.bx += u.x * pas; v.by += u.y * pas;
    const de = v.decalCible - v.decal, me = V.ecartV * dt;
    v.decal += Math.max(-me, Math.min(me, de));
    v.x = v.bx + n.x * v.decal * sc; v.y = v.by + n.y * v.decal * sc;
    if (v.decal !== 0 && pense && !ctx.libre(v.x, v.y)) v.decalCible = 0;
    const voulu = Math.atan2(u.y, u.x) + Math.atan2(de > 0 ? 0.25 : de < 0 ? -0.25 : 0, 1) * Math.min(1, Math.abs(de));
    let ec = voulu - v.cap;
    while (ec > Math.PI) ec -= 2 * Math.PI;
    while (ec < -Math.PI) ec += 2 * Math.PI;
    v.cap += ec * Math.min(1, dt * 6);
    placer(ctx, v);
  }

  // ── Accidents ───────────────────────────────────────────────────────────────────────────────────────

  function _repousser(ctx, v, ux, uy, m) {
    const sc = ctx.sc, x = v.x + ux * m * sc, y = v.y + uy * m * sc;
    if (!_R().placeOk(ctx, x, y)) return;
    v.bx += x - v.x; v.by += y - v.y;
    v.x = x; v.y = y;
    placer(ctx, v);
  }

  // Deux voitures qui se touchent (cercles) : arrêt, écart, et un palier d'état sur un gros choc. Celles du joueur →
  // r.accidents ; vitesse du joueur lue dans p.conduite.
  function _collisions(p, ctx, t, r) {
    const V = REGLES, L = p.voitures, sc = ctx.sc, lim = 2 * V.cercleR * sc;
    const vit = function (v) { return v.etat === "joueur" ? (p.conduite ? p.conduite.vitesse : 0) : v.vitesse || 0; };
    for (let i = 0; i < L.length; i++) {
      for (let j = i + 1; j < L.length; j++) {
        const a = L[i], b = L[j], va = vit(a), vb = vit(b);
        if (Math.abs(va) < 0.3 && Math.abs(vb) < 0.3) continue;
        if (Math.abs(a.x - b.x) > 4 * sc || Math.abs(a.y - b.y) > 4 * sc) continue;
        const ca = cercles(a, sc), cb = cercles(b, sc);
        let dmin = Infinity, pa = null, pb = null;
        ca.forEach(function (x) { cb.forEach(function (y) {
          const dd = Math.hypot(x.x - y.x, x.y - y.y);
          if (dd < dmin) { dmin = dd; pa = x; pb = y; }
        }); });
        if (dmin >= lim) continue;
        const cle = b.id, deja = a.chocs[cle] && t - a.chocs[cle] < 900;
        a.chocs[cle] = t;
        const ux = (pb.x - pa.x) / (dmin || 1), uy = (pb.y - pa.y) / (dmin || 1), creux = (lim - dmin) / sc + 0.05;
        const joueur = a.etat === "joueur" ? a : b.etat === "joueur" ? b : null;
        if (a !== joueur) _repousser(ctx, a, -ux, -uy, b === joueur ? creux + V.chocRepousseM : creux / 2);
        if (b !== joueur) _repousser(ctx, b, ux, uy, a === joueur ? creux + V.chocRepousseM : creux / 2);
        if (deja) continue;
        const choc = Math.abs(va) + Math.abs(vb) * 0.5, gros = choc > V.chocGros;
        [a, b].forEach(function (v) {
          if (v !== joueur && !STATIQUES[v.etat] && choc > V.chocLeger) {
            if (v.etat !== "choc") v.etatAvant = v.etat;
            v.etat = "choc"; v.chocFin = t + V.chocArretS * 1000; v.vitesse = 0;
          }
          if (gros && v !== joueur) v.degats = Math.min(V.etatV.length - 1, (v.degats || 0) + 1);
        });
        if (choc > V.chocLeger) {
          const milieu = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
          r.sons.push(["choc", Math.min(1, 0.25 + choc / 14), _R().angle(ctx, milieu)]);
        }
        if (joueur) {
          const autre = joueur === a ? b : a;
          // Barrage forcé : la voiture touchée part de côté, le long de son axe (du côté opposé au joueur).
          if (gros && autre.etat === "barrage") {
            const ax = Math.cos(autre.cap), ay = Math.sin(autre.cap);
            const sg = (autre.x - joueur.x) * ax + (autre.y - joueur.y) * ay >= 0 ? 1 : -1;
            _repousser(ctx, autre, ax * sg, ay * sg, V.barrage.forceM);
            autre.force = true;
          }
          r.accidents.push({ police: !!autre.police, choc: choc, gros: gros, lieu: { x: autre.x, y: autre.y },
            autre: autre });
        }
        r.chocs++;
      }
    }
  }

  // Une image : circulation, accidents. r reçoit sons, accidents, chocs ; p.deposer les voitures de police garées.
  function animer(p, ctx, t, dt, pense, r) {
    p.deposer = [];
    if (!p.voitures || !p.voitures.length) return;
    const obs = obstacles(p, ctx);
    p.voitures.slice().forEach(function (v) { _rouler(p, ctx, v, t, dt, pense, obs, r); });
    if (pense) _collisions(p, ctx, t, r);
  }

  // Police seule ; tout = true : aussi les civiles qui circulent (les garées restent) ; "niveau" : toutes sauf celle
  // du joueur.
  function disperser(p, tout) {
    (p.voitures || []).slice().forEach(function (v) {
      if (v.etat === "joueur") return;
      const garee = v.poi || v.etat === "abandonnee";
      if (tout === "niveau" || (tout ? !garee : v.police)) supprimer(p, v);
    });
    if (tout === "niveau") _retirerGarages(p);
    p.carteRoute = null;
  }

  function sireneLaPlusProche(p, ctx) {
    let best = null;
    (p.voitures || []).forEach(function (v) {
      if (!v.police || v.etat !== "approche") return;
      const d = _d(v, ctx.pos, ctx.sc);
      if (!best || d < best.d) best = { x: v.x, y: v.y, d: d };
    });
    return best;
  }

  function liberer(p, contexteMort) {
    (p.voitures || []).forEach(function (v) { if (!contexteMort) _retirer(v); else { v.mesh = null; v.feux = null; } });
    p.voitures = [];
    if (!contexteMort) _retirerGarages(p); else p.garages = null;
    const G = p.gabV;
    if (G && !contexteMort) {
      Object.keys(G.geo).forEach(function (k) { if (G.geo[k]) G.geo[k].dispose(); });
      G.socle.dispose(); G.feu.dispose(); G.eclair.dispose(); G.padSol.dispose(); G.padBord.dispose();
      Object.keys(G.m).forEach(function (k) { G.m[k].dispose(); });
    }
    p.gabV = null;
  }

  function etat(p) {
    const L = p.voitures || [], R = p.routes;
    return {
      voitures: L.filter(function (v) { return !v.police && v.etat !== "poi" && v.etat !== "abandonnee" &&
        v.etat !== "joueur"; }).length,
      voituresPolice: L.filter(function (v) { return v.police; }).length,
      garees: L.filter(function (v) { return v.etat === "poi" || v.etat === "abandonnee"; }).length,
      gyrophare: L.some(function (v) { return v.feux && (v.feux.b.visible || v.feux.r.visible || v.feux.w.visible); }),
      roulables: R ? R.aretes : 0, refus: R ? Object.assign({}, R.refus) : null,
      barrages: L.filter(function (v) { return v.etat === "barrage"; }).length,
      garages: p.garages ? p.garages.liste.map(function (g) {
        return { id: g.id, x: +g.x.toFixed(1), y: +g.y.toFixed(1), dessine: !!g.mesh && !!g.mesh.parent };
      }) : [],
      vehicules: L.map(function (v) {
        return { id: v.id, etat: v.etat, police: !!v.police, x: +v.x.toFixed(1), y: +v.y.toFixed(1),
          cap: +(v.cap || 0).toFixed(3), vitesse: +(v.vitesse || 0).toFixed(2), decal: +(v.decal || 0).toFixed(2),
          degats: v.degats || 0, noeud: v.noeud, prec: v.prec, visible: !!v.mesh && v.mesh.visible,
          couleur: v.couleur || null, force: !!v.force, vu: !!v.vu };
      })
    };
  }

  // Essai : voiture posée en (x, y) px, cap (rad) ; civile qui roule sur le tronçon roulable le plus proche, vers
  // (vx, vy) ; police garée, ou garée d'un POI (etat « poi »).
  function poserEssai(p, ctx, o) {
    const R = routes(p, ctx), police = !!o.police;
    const v = _nouvelle(p, ctx, { x: o.x, y: o.y, cap: o.cap || 0, police: police,
      etat: o.etat || (police ? "garee" : "route"),
      couleur: police ? REGLES.police : REGLES.couleurs[0], poi: o.etat === "poi" });
    if (v.etat === "route" && R.g && Number.isFinite(o.vx)) {
      const s = _R().accrocher(R.g, { x: o.x, y: o.y }, ctx.niveau, R.filtre);
      if (s) {
        const na = R.g.nodes[s.a], nb = R.g.nodes[s.b];
        const versA = Math.hypot(na.x - o.vx, na.y - o.vy) < Math.hypot(nb.x - o.vx, nb.y - o.vy);
        v.noeud = versA ? s.a : s.b;
        v.prec = versA ? s.b : s.a;
      }
      v.cap = Math.atan2(o.vy - o.y, o.vx - o.x);
    }
    return v;
  }

  window.KtaAddons = window.KtaAddons || {};
  window.KtaAddons.cavaleVoitures = { REGLES: REGLES, routes: routes, peupler: peupler, population: population,
    animer: animer, obstacles: obstacles, prenable: prenable, interditPour: interditPour, cercles: cercles,
    distanceA: distanceA, dessiner: dessiner, maillage: maillage, eteindre: eteindre, placer: placer,
    supprimer: supprimer, guette: guette, disperser: disperser, sireneLaPlusProche: sireneLaPlusProche, liberer: liberer, etat: etat,
    poserEssai: poserEssai, barrage: barrage, garages: garages, garageA: garageA, repeindre: repeindre };
})();
