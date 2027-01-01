/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// addons/cavale/js/butin.js — le but de Cavale : un colis posé à un POI, à porter à un autre contre la montre (pris et
// livré en passant dessus, à pied ou au volant) ; l'argent gagné (le magot) se porte sur soi, perdu à terre ou arrêté,
// mis à l'abri dans une planque si la police ne voit pas le joueur, avec une prime selon le cran.
// Expose window.KtaAddons.cavaleButin = { REGLES, demarrer, image, gagner, annuler, chute, recaler, dessiner, liberer,
// affichage, angle, etat }.
// Guidage : une carte des distances par lieu fixe (addons/commun/js/reseau.js), faite une fois, une au plus par image
// de pensée (REGLES.rythmeMs) ; la flèche vise le prochain point du chemin, jamais à travers un pilier.
// ⚠️ contrat : tous les réglages (distances, chronos, primes) et les choix de jeu (après une chute, qui empêche de
// planquer) sont dans REGLES, ici seulement. Le nom d'un lieu est celui du plan ouvert : rendu en texte (textContent),
// jamais en HTML.
// ⚠️ contrat : un lieu proposé se rejoint à pied par les tracés (règle du pas de la vue sur chaque tronçon du chemin) ;
// un tronçon refusé est évité, et après REGLES.essais refus le lieu suivant est pris tel quel (un tracé qui frôle un
// pilier peut être refusé à tort).
// 🩸 Reprise du contexte WebGL : dessiner(p, ctx, true) refait tout sans rien libérer (objets morts).

(function () {
  "use strict";

  const REGLES = {
    // Choix de jeu (décision produit) : ce que l'on garde après être tombé ou arrêté ; l'argent n'a pas de fin
    // imposée (un score par partie) et ne s'y dépense pas.
    chute: { pistolet: true, magotPerdu: true },
    // Colis proposé à distM m du joueur par les tracés (plus près ou plus loin si le plan n'a rien dans l'intervalle),
    // pris à rayonM m (rayonVolantM au volant) ; un autre vient pauseS s après une livraison ou un échec.
    colis: { distM: [12, 70], rayonM: 1.8, rayonVolantM: 4, pauseS: 2 },
    livraison: { distM: [40, 220], rayonM: 2.5, rayonVolantM: 5 },
    // Temps pour livrer : baseS + distance / mParS (marche 2,8 m/s, course 7 m/s).
    chrono: { baseS: 20, mParS: 3 },
    // Gain d'une livraison : base + parM par mètre, arrondi à `pas`.
    prime: { base: 50, parM: 1, pas: 10 },
    // Planque : un POI à distM m du joueur quand le magot naît, un autre après chaque dépôt. Dépôt × parCran[cran].
    // passants : true pour qu'un passant qui voit empêche aussi de planquer (la police l'empêche toujours).
    planque: { distM: [50, 250], rayonM: 2.5, rayonVolantM: 5, parCran: [1, 1.2, 1.5, 2, 2.5, 3], passants: false,
      rappelS: 3 },
    // Deux lieux d'un même contrat à ecartM m au moins ; flèche vers un point du chemin à viseeM m au moins.
    ecartM: 3, viseeM: 4, essais: 4, rythmeMs: 250, lieuxParTic: 15, messageMs: 3500
  };
  const COULEURS = { carton: 0xa9743f, ruban: 0xe6d3a3, livraison: 0x4f8dff, planque: 0x3fb05a, coffre: 0x3a3c42 };

  function _R() { return window.KtaAddonsCommun.reseau; }
  function _d(a, b, sc) { return Math.hypot(a.x - b.x, a.y - b.y) / sc; }
  function _cle(a, b) { return a < b ? a + "|" + b : b + "|" + a; }

  // ── Chemins ─────────────────────────────────────────────────────────────────────────────────────────

  function _carte(p, ctx, o) {
    const cut = new Set(p.butin.coupees);   // copie : la carte reste juste si un autre tronçon est coupé ensuite
    p.butin.cartes++;
    return _R().carte(o, ctx.niveau, cut.size ? function (u, v) { return !cut.has(_cle(u, v)); } : null);
  }

  // Distance (px) de o à l'origine de la carte par les tracés ; acc = accroche de o. → { d, k (bout à prendre, -1 :
  // déjà sur le tronçon de l'origine) }.
  function _chemin(c, acc) {
    const g = c.g, q = acc.projection;
    const via = function (k) { return c.dist[k] + Math.hypot(g.nodes[k].x - q.x, g.nodes[k].y - q.y); };
    const da = via(acc.a), db = via(acc.b);
    let r = da <= db ? { d: da, k: acc.a } : { d: db, k: acc.b };
    if (_cle(acc.a, acc.b) === _cle(c.a, c.b)) {
      const direct = Math.hypot(c.x - q.x, c.y - q.y);
      if (direct <= r.d) r = { d: direct, k: -1 };
    }
    return { d: r.d + acc.dist, k: r.k };
  }

  // Nœud suivant de k en descendant vers l'origine de la carte, -1 : l'origine elle-même.
  function _suivant(c, k) {
    if (k === c.a || k === c.b) return -1;
    let best = -1, bd = c.dist[k];
    (c.g.edges[k] || []).forEach(function (e) {
      if (c.dist[e.to] < bd && (!c.filtre || c.filtre(k, e.to))) { bd = c.dist[e.to]; best = e.to; }
    });
    return best;
  }

  // Le chemin de acc à l'origine de la carte se marche-t-il ? Un tronçon refusé par la règle du pas est noté coupé.
  function _marchable(p, ctx, c, acc) {
    const g = c.g, B = p.butin;
    let de = acc.projection, troncon = _cle(acc.a, acc.b), k = _chemin(c, acc).k;
    for (let n = 0; n < 400 && k >= 0; n++) {
      const nd = g.nodes[k];
      if (ctx.bloque(de.x, de.y, nd.x, nd.y)) { B.coupees.add(troncon); return false; }
      const s = _suivant(c, k);
      de = nd; troncon = s >= 0 ? _cle(k, s) : _cle(c.a, c.b); k = s;
    }
    const fin = _R().accrocher(g, c, ctx.niveau, c.filtre);
    if (fin && ctx.bloque(de.x, de.y, fin.projection.x, fin.projection.y)) { B.coupees.add(troncon); return false; }
    return true;
  }

  // ── Lieux ───────────────────────────────────────────────────────────────────────────────────────────

  // Lieux du niveau : les POI joignables (p.pois), à leur place si l'on y va droit depuis le tracé, sinon sur le tracé.
  // Ceux qui ont un nom seulement, s'il y en a assez. REGLES.lieuxParTic à la fois (un grand plan en a des centaines).
  // → [{ x, y, nom, acc }], null tant que ce n'est pas fini.
  function _lieux(p, ctx) {
    const B = p.butin, R = _R(), pois = p.pois || [];
    if (B.lieux) return B.lieux;
    const g = window.RoadGraph && window.RoadGraph.getGraph ? window.RoadGraph.getGraph() : null;
    if (!g || B.lus.pois !== pois || B.lus.g !== g) B.lus = { pois: pois, g: g, n: 0, l: [] };
    const L = B.lus, fin = Math.min(pois.length, L.n + REGLES.lieuxParTic);
    for (; g && L.n < fin; L.n++) {
      const q = pois[L.n], acc = R.accrocher(g, q, ctx.niveau);
      if (!acc) continue;
      const pr = acc.projection, nom = String(q.nom || "").trim();
      const pl = ctx.bloque(pr.x, pr.y, q.x, q.y) ? R.placeProche(ctx, pr.x, pr.y, 2) : null;
      L.l.push(pl ? { x: pl.x, y: pl.y, nom: nom, acc: R.accrocher(g, pl, ctx.niveau) || acc } :
        { x: q.x, y: q.y, nom: nom, acc: acc });
    }
    if (g && L.n < pois.length) return null;
    const nommes = L.l.filter(function (q) { return q.nom; });
    B.lieux = nommes.length >= 4 ? nommes : L.l;
    return B.lieux;
  }

  // Un lieu au hasard à distM m de l'origine de la carte par les tracés ; rien dans l'intervalle : parmi les trois plus
  // proches de lui. sauf(q) → true : écarté. → { lieu, m } ou null.
  function _choisir(p, ctx, c, distM, sauf) {
    const sc = ctx.sc, l = [];
    p.butin.lieux.forEach(function (q) {
      if (sauf(q)) return;
      const m = _chemin(c, q.acc).d / sc;
      if (Number.isFinite(m)) l.push({ lieu: q, m: m });
    });
    let dans = l.filter(function (o) { return o.m >= distM[0] && o.m <= distM[1]; });
    if (!dans.length) {
      const hors = function (o) { return o.m < distM[0] ? distM[0] - o.m : o.m - distM[1]; };
      dans = l.sort(function (a, b) { return hors(a) - hors(b); }).slice(0, 3);
    }
    return dans.length ? dans[Math.floor(Math.random() * dans.length)] : null;
  }

  // Le lieu choisi se rejoint-il ? Après REGLES.essais refus, pris tel quel (et les tronçons notés coupés oubliés).
  function _accepte(p, ctx, c, lieu) {
    const B = p.butin;
    if (_marchable(p, ctx, c, lieu.acc)) { B.refus = 0; return true; }
    if (++B.refus <= REGLES.essais) return false;
    B.refus = 0;
    B.coupees.clear();
    return true;
  }

  // ── Partie ──────────────────────────────────────────────────────────────────────────────────────────

  // Magot et livraisons à zéro (départ, ou repartir).
  function demarrer(p, ctx) {
    _toutRetirer(p);
    p.butin = { porte: 0, abri: 0, livres: 0, rates: 0, depots: 0, perdu: 0, colis: null, projet: null, contrat: null,
      planque: null, ancienne: null, lieux: null, lus: {}, coupees: new Set(), refus: 0, t: 0, pauseFin: 0,
      planqueFin: 0, vueT: 0,
      rappelT: -1e9, cartes: 0, gab: p.butin ? p.butin.gab : null };
    if (ctx) _gabarits(p, ctx);
  }

  function gagner(p, n) { p.butin.porte += Math.max(0, Math.round(n)); }

  // Contrat, colis et planque retirés sans perte (autre niveau, fin de la partie) ; l'argent porté reste.
  // → true si un contrat courait.
  function annuler(p) {
    const B = p.butin;
    if (!B) return false;
    const courait = !!B.contrat;
    _toutRetirer(p);
    B.colis = B.projet = B.contrat = B.planque = B.ancienne = null;
    B.lieux = null; B.lus = {}; B.coupees.clear(); B.refus = 0; B.pauseFin = B.planqueFin = 0;
    return courait;
  }

  // À terre ou arrêté : contrat retiré, magot porté perdu (choix REGLES.chute). → argent perdu.
  function chute(p) {
    const B = p.butin;
    annuler(p);
    if (!REGLES.chute.magotPerdu) return 0;
    const n = B.porte;
    B.perdu += n; B.porte = 0;
    return n;
  }

  // Réseau ou plan changé : cartes et accroches refaites à la demande, contrat et chrono gardés.
  function recaler(p) {
    const B = p.butin;
    if (!B) return;
    B.lieux = null; B.lus = {}; B.projet = null; B.coupees.clear();
    [B.colis, B.contrat, B.planque].forEach(function (o) { if (o) o.carte = null; });
  }

  function _prime(m) {
    const P = REGLES.prime;
    return Math.round((P.base + P.parM * m) / P.pas) * P.pas;
  }

  // Une chose coûteuse au plus par image de pensée (une carte des distances) : colis proposé (lieu, puis destination),
  // planque choisie, cartes à refaire.
  function _preparer(p, ctx, t) {
    const B = p.butin, sc = ctx.sc, pos = ctx.pos;
    const pres = function (a, b) { return _d(a, b, sc) < REGLES.ecartM; };
    const aRefaire = [B.contrat, B.colis, B.planque].find(function (o) { return o && !o.carte; });
    if (aRefaire) { aRefaire.carte = _carte(p, ctx, aRefaire); if (aRefaire.carte) return; }
    if (!_lieux(p, ctx)) return;
    if (B.porte > 0 && !B.planque) {
      if (t < B.planqueFin) return;
      const c = _carte(p, ctx, pos);
      const autre = function (q) { return !!B.ancienne && q.x === B.ancienne.x && q.y === B.ancienne.y; };
      // Jamais deux fois la même de suite, sauf si le plan n'a rien d'autre.
      const r = c && (_choisir(p, ctx, c, REGLES.planque.distM, function (q) { return autre(q) || pres(q, pos); }) ||
        _choisir(p, ctx, c, REGLES.planque.distM, function (q) { return pres(q, pos); }));
      if (!r) B.planqueFin = t + REGLES.colis.pauseS * 1000;
      if (r && _accepte(p, ctx, c, r.lieu)) {
        B.planque = { x: r.lieu.x, y: r.lieu.y, nom: r.lieu.nom, lieu: r.lieu, carte: null, m: r.m };
        _maillage(p, ctx, B.planque, "planque");
      }
      return;
    }
    if (B.contrat || B.colis || t < B.pauseFin || B.lieux.length < 2) return;
    if (!B.projet) {
      const c = _carte(p, ctx, pos);
      const r = c && _choisir(p, ctx, c, REGLES.colis.distM, function (q) { return pres(q, pos); });
      if (!r) _pause(p, t);
      else if (_accepte(p, ctx, c, r.lieu)) B.projet = r.lieu;
      return;
    }
    const a = B.projet, c = _carte(p, ctx, a);
    const r = c && _choisir(p, ctx, c, REGLES.livraison.distM, function (q) { return pres(q, a); });
    if (!r) { B.projet = null; _pause(p, t); return; }
    if (!_accepte(p, ctx, c, r.lieu)) return;
    B.projet = null;
    B.colis = { x: a.x, y: a.y, nom: a.nom, carte: c, vers: r.lieu, m: r.m, prime: _prime(r.m), tourne: 0 };
    _maillage(p, ctx, B.colis, "colis");
  }

  // Point visé par la flèche et distance (m) par les tracés ; hors de la carte : tout droit.
  function _viser(ctx, o) {
    const c = o.carte, pos = ctx.pos, sc = ctx.sc;
    o.visee = { x: o.x, y: o.y };
    o.reste = _d(o, pos, sc);
    const acc = c ? _R().accrocher(c.g, pos, ctx.niveau, c.filtre) : null;
    if (!acc) return;
    const r = _chemin(c, acc);
    if (!Number.isFinite(r.d)) return;
    o.reste = Math.max(o.reste, r.d / sc);
    let k = r.k;
    while (k >= 0 && _d(c.g.nodes[k], pos, sc) < REGLES.viseeM) k = _suivant(c, k);
    if (k >= 0) o.visee = c.g.nodes[k];
  }

  function _pause(p, t) { p.butin.pauseFin = t + REGLES.colis.pauseS * 1000; }

  // Une image : chrono, colis pris, livraison, dépôt. → événements [{ type, nom, n, s, m, k }] : « pris », « livre »,
  // « rate », « depot », « vu » (dépôt refusé).
  function image(p, ctx, t, dt) {
    const B = p.butin, ev = [], sc = ctx.sc, pos = ctx.pos;
    if (!B) return ev;
    const dans = function (o, R) { return _d(o, pos, sc) <= (p.conduite ? R.rayonVolantM : R.rayonM); };
    if (B.contrat) {
      B.contrat.resteS -= dt;
      if (dans(B.contrat, REGLES.livraison)) {
        gagner(p, B.contrat.prime);
        B.livres++;
        ev.push({ type: "livre", n: B.contrat.prime });
        _retirer(B.contrat); B.contrat = null;
        _pause(p, t);
      } else if (B.contrat.resteS <= 0) {
        B.rates++;
        ev.push({ type: "rate" });
        _retirer(B.contrat); B.contrat = null;
        _pause(p, t);
      }
    } else if (B.colis && dans(B.colis, REGLES.colis)) {
      const q = B.colis.vers, m = B.colis.m, s = Math.round(REGLES.chrono.baseS + m / REGLES.chrono.mParS);
      B.contrat = { x: q.x, y: q.y, nom: q.nom, prime: B.colis.prime, totalS: s, resteS: s, m: m, carte: null };
      _retirer(B.colis); B.colis = null;
      _maillage(p, ctx, B.contrat, "livraison");
      ev.push({ type: "pris", nom: q.nom, s: s, m: m });
    }
    if (B.planque && B.porte > 0 && t - B.vueT >= REGLES.rythmeMs && dans(B.planque, REGLES.planque)) {
      B.vueT = t;
      const vu = window.KtaAddons.cavaleMonde.vu(p, ctx, pos);
      if (vu.police || (REGLES.planque.passants && vu.passant)) {
        if (t - B.rappelT >= REGLES.planque.rappelS * 1000) { B.rappelT = t; ev.push({ type: "vu" }); }
      } else {
        const k = REGLES.planque.parCran[p.niveau || 0] || 1, n = Math.round(B.porte * k);
        B.abri += n; B.porte = 0; B.depots++;
        B.ancienne = B.planque.lieu;
        _retirer(B.planque); B.planque = null;
        ev.push({ type: "depot", n: n, k: k });
      }
    }
    if (B.colis && B.colis.mesh) {
      B.colis.tourne += dt * 1.5;
      B.colis.mesh.rotation.y = B.colis.tourne;
    }
    if (t - B.t >= REGLES.rythmeMs) {
      B.t = t;
      _preparer(p, ctx, t);
      [B.contrat, B.contrat ? null : B.colis, B.contrat ? null : B.planque].forEach(function (o) {
        if (o) _viser(ctx, o);
      });
    }
    return ev;
  }

  // D'où vient l'objectif pour le joueur (degrés, 0 = devant, 90 = à droite), null s'il n'y en a pas.
  function angle(p, ctx, genre) {
    const B = p.butin, o = B && { livraison: B.contrat, colis: B.colis, planque: B.planque }[genre];
    return o ? _R().angle(ctx, o.visee || o) : null;
  }

  // ── Ce que montre le bandeau ────────────────────────────────────────────────────────────────────────

  // → { porte, abri, lignes: [{ genre: "livraison" | "colis" | "planque", nom, m, s (chrono), prime, k (prime de cran
  // au dépôt) }] } : la livraison seule tant qu'elle court, sinon la planque (magot porté) et le colis proposé.
  function affichage(p, ctx) {
    const B = p.butin;
    if (!B) return null;
    const ligne = function (o, genre) {
      return { genre: genre, nom: o.nom, m: o.reste === undefined ? _d(o, ctx.pos, ctx.sc) : o.reste,
        s: genre === "livraison" ? Math.max(0, Math.ceil(o.resteS)) : null, prime: o.prime || 0,
        k: genre === "planque" ? REGLES.planque.parCran[p.niveau || 0] || 1 : 1 };
    };
    const l = [];
    if (B.contrat) l.push(ligne(B.contrat, "livraison"));
    else {
      if (B.planque && B.porte > 0) l.push(ligne(B.planque, "planque"));
      if (B.colis) l.push(ligne(B.colis, "colis"));
    }
    return { porte: B.porte, abri: B.abri, lignes: l };
  }

  // ── Dessin ──────────────────────────────────────────────────────────────────────────────────────────

  // Colis (carton à ruban) et aires au sol (livraison, planque et son coffre), du même trait que les caisses et que
  // l'aire du garage : géométries et matériaux partagés, faits une fois par partie.
  function _gabarits(p, ctx) {
    const B = p.butin;
    if (B.gab) return;
    const T = ctx.THREE, C = window.KtaAddonsCommun.corps;
    const bo = function (l, h, pr) { return new T.BoxGeometry(l, h, pr); };
    const mx = function (y) { return C.mx(T, 0, y, 0, 0, 0, 0); };
    const aire = function (c) {
      return new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.45, depthWrite: false,
        side: T.DoubleSide });
    };
    B.gab = { g: { colis: C.fusion(T, [[bo(0.46, 0.34, 0.36), COULEURS.carton, mx(0.3)],
      [bo(0.08, 0.35, 0.37), COULEURS.ruban, mx(0.3)]]),
    coffre: C.fusion(T, [[bo(0.7, 0.32, 0.42), COULEURS.coffre, mx(0.16)],
      [bo(0.72, 0.05, 0.44), COULEURS.planque, mx(0.34)]]),
    aire: new T.CircleGeometry(1.2, 20) },
    m: { corps: new T.MeshLambertMaterial({ vertexColors: true }), livraison: aire(COULEURS.livraison),
      planque: aire(COULEURS.planque) } };
  }

  function _maillage(p, ctx, o, genre) {
    const T = ctx.THREE, G = p.butin.gab, grp = new T.Group();
    o.genre = genre;
    if (genre === "colis") grp.add(new T.Mesh(G.g.colis, G.m.corps));
    else {
      const sol = new T.Mesh(G.g.aire, G.m[genre]);
      sol.rotation.x = -Math.PI / 2;
      sol.position.y = 0.025;
      grp.add(sol);
      if (genre === "planque") grp.add(new T.Mesh(G.g.coffre, G.m.corps));
    }
    grp.position.set(o.x / ctx.sc, typeof ctx.sol === "function" ? ctx.sol(o.x, o.y) : 0, o.y / ctx.sc);
    o.mesh = grp;
    ctx.groupe.add(grp);
  }

  function _retirer(o) {
    if (o && o.mesh && o.mesh.parent) o.mesh.parent.remove(o.mesh);
    if (o) o.mesh = null;
  }

  function _toutRetirer(p) {
    const B = p.butin;
    if (B) [B.colis, B.contrat, B.planque].forEach(_retirer);
  }

  function dessiner(p, ctx, neuf) {
    const B = p.butin;
    if (!B) return;
    if (neuf) B.gab = null; else _toutRetirer(p);
    _gabarits(p, ctx);
    [B.colis, B.contrat, B.planque].forEach(function (o) { if (o) _maillage(p, ctx, o, o.genre); });
  }

  function liberer(p, contexteMort) {
    const B = p.butin;
    if (!B) return;
    if (!contexteMort) {
      _toutRetirer(p);
      if (B.gab) {
        Object.keys(B.gab.g).forEach(function (k) { B.gab.g[k].dispose(); });
        Object.keys(B.gab.m).forEach(function (k) { B.gab.m[k].dispose(); });
      }
    }
    p.butin = null;
  }

  function etat(p) {
    const B = p.butin;
    if (!B) return null;
    const lire = function (o) {
      return o ? { x: o.x, y: o.y, nom: o.nom, m: +(o.m || 0).toFixed(1), prime: o.prime || 0,
        resteS: o.resteS === undefined ? null : +o.resteS.toFixed(2), totalS: o.totalS || null,
        distance: o.reste === undefined ? null : +o.reste.toFixed(1),
        visee: o.visee ? { x: o.visee.x, y: o.visee.y } : null,
        vers: o.vers ? { x: o.vers.x, y: o.vers.y, nom: o.vers.nom } : null,
        dessine: !!o.mesh && !!o.mesh.parent } : null;
    };
    return { porte: B.porte, abri: B.abri, livres: B.livres, rates: B.rates, depots: B.depots, perdu: B.perdu,
      colis: lire(B.colis), contrat: lire(B.contrat), planque: lire(B.planque), lieux: B.lieux ? B.lieux.length : 0,
      cartes: B.cartes, coupees: B.coupees.size };
  }

  window.KtaAddons = window.KtaAddons || {};
  window.KtaAddons.cavaleButin = { REGLES: REGLES, demarrer: demarrer, image: image, gagner: gagner, annuler: annuler,
    chute: chute, recaler: recaler, dessiner: dessiner, liberer: liberer, affichage: affichage, angle: angle,
    etat: etat };
})();
