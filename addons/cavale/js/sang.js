/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// addons/cavale/js/sang.js — le sang de Cavale, en polygones simples comme les silhouettes : flaque rouge sombre qui
// s'étale sous un corps, gerbe à l'impact, traînée au sol dans le sens de la voiture qui écrase, taches sur le
// pare-brise au volant qui se dissipent. Rien au-delà (décision produit).
// Expose window.KtaAddons.cavaleSang = { REGLES, gabarits, libererGabarits, tuer, habiller, etaler, image,
// pareBrise, viderPareBrise, liberer, etat }.
// ⚠️ contrat : p.sang (case « Sang » de la fenêtre d'avant la partie) faux = rien n'est dessiné ici ; les corps
// restent couchés quand même (monde.js). Géométries partagées dans p.gab.g.sang (faites et libérées avec les gabarits
// de monde.js), matériaux dans p.gab.m : rien n'est libéré ici, on ne fait que retirer de la scène.
// Le pare-brise est dessiné PAR-DESSUS la scène (sans test de profondeur), accroché à la caméra comme le tableau de
// bord (conduite.js), sous lui dans l'ordre de rendu ; taille refaite à chaque image depuis le fov et l'aspect.
// 🩸 Reprise du contexte WebGL : gerbes et pare-brise abandonnés (objets morts), flaques et traînées refaites par
// habiller() depuis o.sang (monde.js > dessiner).

(function () {
  "use strict";

  const REGLES = {
    // Flaque : rayon tiré dans `rayonM`, centrée sous le tronc (à `centre` × la taille, vers la tête), atteint sa
    // taille en `etaleS` s après la chute ; posée à `hauteurM` au-dessus du sol (pas de scintillement avec lui).
    flaque: { rayonM: [0.55, 0.8], centre: 0.55, etaleS: 4, depart: 0.15, hauteurM: 0.012 },
    // Traînée d'un écrasé : `longueurM` le long de la voiture, depuis `avantM` devant les pieds, `largeurM` de large.
    trainee: { longueurM: [2.2, 3.2], largeurM: 0.42, avantM: 0.3 },
    // Gerbe à l'impact : `gouttes` gouttes, lancées à `vitesse` m/s (montée `monte` m/s), retombent ; `dureeMs`.
    // Au plus `max` gerbes en même temps (la plus ancienne part).
    gerbe: { gouttes: 10, vitesse: [1.2, 3.2], monte: [0.6, 2.2], ecart: 0.9, gravite: 9.8, dureeMs: 700, max: 6 },
    // Pare-brise : `parCoup` taches par personne écrasée, `max` en tout ; nettes `tenueS` s après le dernier coup,
    // puis s'effacent en `dissipeS` s. Placées dans le haut de l'écran (fractions de la demi-hauteur et de la
    // demi-largeur), à `d` m de l'œil.
    pareBrise: { parCoup: [2, 3], max: 7, tenueS: 3, dissipeS: 1.6, opacite: 0.88, d: 0.6,
      x: [-0.8, 0.8], y: [-0.15, 0.8], taille: [0.06, 0.11] }
  };
  // Rouges assez clairs pour se lire sous la lampe (éclairage Lambert, sol ocre) : plus sombres, ils viraient au noir.
  const COULEURS = { fonce: 0x7a0b0b, flaque: 0x9e1414, goutte: 0xa01212, tache: 0x6a0808 };

  function _C() { return window.KtaAddonsCommun.corps; }
  function _hasard(a, b) { return a + Math.random() * (b - a); }

  // Nombres pseudo-aléatoires fixés par une graine : les formes sont les mêmes d'une partie à l'autre.
  function _graine(n) {
    let s = n * 9301 + 49297;
    return function () { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  }

  // ── Géométries (partagées) ────────────────────────────────────────────────────────────────────────────

  // Plaque à plat (plan XZ, normale vers le haut) : triangles [[x, z] × 3] d'une couleur, à la hauteur y.
  function _plaque(T, morceaux) {
    let n = 0;
    morceaux.forEach(function (m) { n += m.tri.length * 3; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    let k = 0;
    morceaux.forEach(function (m) {
      const c = new T.Color(m.couleur);
      m.tri.forEach(function (tr) {
        // Sens qui donne une normale vers le haut (face vue d'en haut).
        const a = tr[0], b = tr[1], d = tr[2];
        const haut = (b[1] - a[1]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[1] - a[1]) > 0;
        [a, haut ? b : d, haut ? d : b].forEach(function (q) {
          pos[k * 3] = q[0]; pos[k * 3 + 1] = m.y; pos[k * 3 + 2] = q[1];
          nor[k * 3 + 1] = 1;
          col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
          k++;
        });
      });
    });
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(pos, 3));
    g.setAttribute("normal", new T.BufferAttribute(nor, 3));
    g.setAttribute("color", new T.BufferAttribute(col, 3));
    g.computeBoundingSphere();
    return g;
  }

  // Contour irrégulier autour de (cx, cz), rayon r, n pointes → triangles en éventail.
  function _tache(rnd, cx, cz, r, n, irr) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, k = r * (1 - irr / 2 + irr * rnd());
      pts.push([cx + Math.cos(a) * k, cz + Math.sin(a) * k]);
    }
    return pts.map(function (q, i) { return [[cx, cz], q, pts[(i + 1) % n]]; });
  }

  // Flaque de rayon 1 : nappe foncée, cœur plus clair, quelques gouttes autour.
  function _flaque(T, graine) {
    const rnd = _graine(graine), fonce = _tache(rnd, 0, 0, 1, 14, 0.45);
    const coeur = _tache(rnd, 0.05, -0.04, 0.62, 10, 0.4);
    for (let i = 0; i < 4; i++) {
      const a = rnd() * Math.PI * 2, d = 1.05 + rnd() * 0.3;
      fonce.push.apply(fonce, _tache(rnd, Math.cos(a) * d, Math.sin(a) * d, 0.08 + rnd() * 0.07, 6, 0.3));
    }
    return _plaque(T, [{ tri: fonce, couleur: COULEURS.fonce, y: 0 },
      { tri: coeur, couleur: COULEURS.flaque, y: 0.002 }]);
  }

  // Traînée de longueur 1 (de z = 0 à z = −1), largeur 1, bords dentelés, qui s'amincit vers le bout.
  function _trainee(T) {
    const rnd = _graine(7), tri = [], N = 16;
    let prec = null;
    for (let i = 0; i <= N; i++) {
      const z = -i / N, w = 0.5 * (1 - 0.75 * Math.pow(i / N, 1.5)) * (0.75 + 0.5 * rnd());
      const g = [-w, z], d = [w * (0.8 + 0.4 * rnd()), z];
      if (prec) { tri.push([prec[0], prec[1], d]); tri.push([prec[0], d, g]); }
      prec = [g, d];
    }
    for (let i = 0; i < 5; i++) tri.push.apply(tri, _tache(rnd, (rnd() - 0.5) * 0.9, -1 - rnd() * 0.15, 0.05, 6, 0.3));
    return _plaque(T, [{ tri: tri, couleur: COULEURS.fonce, y: 0 }]);
  }

  // Tache de pare-brise de rayon 1, dans le plan XY (face à la caméra) : éclat central, gouttes projetées, coulure.
  function _tachePareBrise(T, graine) {
    const rnd = _graine(graine), tri = _tache(rnd, 0, 0, 1, 16, 0.55);
    const n = 6 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, d = 1.25 + rnd() * 0.7;
      tri.push.apply(tri, _tache(rnd, Math.cos(a) * d, Math.sin(a) * d, 0.1 + rnd() * 0.12, 6, 0.3));
    }
    tri.push([[-0.12, -0.6], [0.12, -0.6], [0.04, -1.9]]);
    tri.push([[-0.12, -0.6], [0.04, -1.9], [-0.05, -1.9]]);
    const pos = new Float32Array(tri.length * 9);
    tri.forEach(function (t, i) {
      t.forEach(function (q, j) { pos[i * 9 + j * 3] = q[0]; pos[i * 9 + j * 3 + 1] = q[1]; });
    });
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(pos, 3));
    g.computeBoundingSphere();
    return g;
  }

  // Géométries et matériau du sang → posés par monde.js dans p.gab (g.sang, m.pareBrise).
  function gabarits(T) {
    const C = _C();
    return {
      g: { flaques: [_flaque(T, 1), _flaque(T, 2), _flaque(T, 3)], trainee: _trainee(T),
        goutte: C.fusion(T, [[new T.TetrahedronGeometry(0.045), COULEURS.goutte, C.mx(T, 0, 0, 0)]]),
        taches: [_tachePareBrise(T, 4), _tachePareBrise(T, 5), _tachePareBrise(T, 6)] },
      pareBrise: new T.MeshBasicMaterial({ color: COULEURS.tache, transparent: true, opacity: REGLES.pareBrise.opacite,
        depthTest: false, depthWrite: false, toneMapped: false, side: T.DoubleSide })
    };
  }

  function libererGabarits(g) {
    if (!g) return;
    g.flaques.concat(g.taches, [g.trainee, g.goutte]).forEach(function (x) { x.dispose(); });
  }

  // ── Corps : flaque et traînée ─────────────────────────────────────────────────────────────────────────

  // Un personnage meurt (monde.js > toucher) : il tombe dans le sens `dir` (vecteur px), en arrière ; o.sang décrit
  // sa flaque (et sa traînée s'il est écrasé), une gerbe part dans ce sens depuis la poitrine. → rien.
  function tuer(p, ctx, o, dir, ecrase) {
    const l = Math.hypot(dir.x, dir.y);
    // Chute vers −z local : on tourne le personnage face à l'opposé de `dir`.
    if (l > 1e-9) o.face = Math.atan2(-dir.x / l, -dir.y / l);
    if (!p.sang) return;
    const F = REGLES.flaque, Tr = REGLES.trainee;
    o.sang = { variante: Math.floor(Math.random() * 3), rayon: _hasard(F.rayonM[0], F.rayonM[1]),
      trainee: ecrase ? _hasard(Tr.longueurM[0], Tr.longueurM[1]) : 0, etale: 0 };
    habiller(p, ctx, o);
    if (l > 1e-9) _gerbe(p, ctx, o, dir.x / l, dir.y / l);
  }

  // Flaque (et traînée) en enfants du groupe du personnage (pas du corps qui pivote en tombant) : elles le suivent.
  function habiller(p, ctx, o) {
    const s = o.sang, G = p.gab;
    if (!s || !o.mesh || !G || !p.sang) return;
    const T = ctx.THREE, F = REGLES.flaque, h = G.g.h;
    const f = new T.Mesh(G.g.sang.flaques[s.variante], G.m.corps);
    f.position.set(0, F.hauteurM, -h * F.centre);
    f.rotation.y = s.variante * 1.3;
    o.mesh.add(f);
    s.flaque = f;
    if (s.trainee > 0) {
      const tr = new T.Mesh(G.g.sang.trainee, G.m.corps), Tr = REGLES.trainee;
      tr.position.set(0, F.hauteurM - 0.003, Tr.avantM);
      tr.scale.set(Tr.largeurM, 1, s.trainee);
      o.mesh.add(tr);
      s.traineeMesh = tr;
    }
    etaler(o, s.etale);
  }

  // Étalement de la flaque, k de 0 à 1 (adouci) ; la traînée, elle, est là d'un coup (le choc).
  function etaler(o, k) {
    const s = o.sang;
    if (!s || !s.flaque) return;
    const F = REGLES.flaque, e = Math.max(0, Math.min(1, k)), r = s.rayon * (F.depart + (1 - F.depart) *
      (1 - Math.pow(1 - e, 2)));
    s.etale = e;
    s.flaque.scale.set(r, 1, r);
  }

  // ── Gerbes ────────────────────────────────────────────────────────────────────────────────────────────

  function _gerbe(p, ctx, o, ux, uy) {
    const G = p.gab, T = ctx.THREE, R = REGLES.gerbe, sc = ctx.sc, sol = o.solY || 0;
    p.gerbes = p.gerbes || [];
    while (p.gerbes.length >= R.max) _finGerbe(p.gerbes.shift());
    const grp = new T.Group(), gouttes = [];
    for (let i = 0; i < R.gouttes; i++) {
      const m = new T.Mesh(G.g.sang.goutte, G.m.corps), v = _hasard(R.vitesse[0], R.vitesse[1]);
      const e = (Math.random() - 0.5) * 2 * R.ecart;
      m.position.set(o.x / sc, sol + G.g.h * _hasard(0.45, 0.7), o.y / sc);
      m.rotation.set(Math.random() * 6, Math.random() * 6, 0);
      grp.add(m);
      gouttes.push({ m: m, vx: (ux - uy * e) * v, vz: (uy + ux * e) * v, vy: _hasard(R.monte[0], R.monte[1]),
        sol: sol + 0.02 });
    }
    ctx.groupe.add(grp);
    p.gerbes.push({ groupe: grp, gouttes: gouttes, t0: performance.now() });
  }

  function _finGerbe(g) { if (g && g.groupe.parent) g.groupe.parent.remove(g.groupe); }

  // ── Pare-brise ────────────────────────────────────────────────────────────────────────────────────────

  // Une personne écrasée au volant : quelques taches de plus sur le pare-brise, nettes à nouveau.
  function pareBrise(p, ctx) {
    if (!p.sang || !p.gab || !ctx.camera) return;
    const T = ctx.THREE, R = REGLES.pareBrise, G = p.gab;
    let pb = p.pareBrise;
    if (!pb) {
      const grp = new T.Group();
      ctx.camera.add(grp);
      pb = p.pareBrise = { groupe: grp, taches: [], t: 0 };
    }
    const n = R.parCoup[0] + Math.floor(Math.random() * (R.parCoup[1] - R.parCoup[0] + 1));
    for (let i = 0; i < n; i++) {
      if (pb.taches.length >= R.max) pb.groupe.remove(pb.taches.shift().m);
      const m = new T.Mesh(G.g.sang.taches[Math.floor(Math.random() * 3)], G.m.pareBrise);
      m.renderOrder = 999;   // après le tableau de bord (conduite.js)
      m.frustumCulled = false;
      m.rotation.z = Math.random() * Math.PI * 2;
      pb.groupe.add(m);
      pb.taches.push({ m: m, x: _hasard(R.x[0], R.x[1]), y: _hasard(R.y[0], R.y[1]),
        k: _hasard(R.taille[0], R.taille[1]) });
    }
    pb.t = performance.now();
    G.m.pareBrise.opacity = R.opacite;
    _cadrerPareBrise(p, ctx);
  }

  function _cadrerPareBrise(p, ctx) {
    const pb = p.pareBrise, cam = ctx.camera, R = REGLES.pareBrise;
    if (!pb || !cam) return;
    const demiH = R.d * Math.tan(cam.fov * Math.PI / 360), demiL = demiH * (cam.aspect || 1);
    pb.taches.forEach(function (x) {
      x.m.position.set(x.x * demiL, x.y * demiH, -R.d);
      x.m.scale.setScalar(x.k * demiH);
    });
  }

  function viderPareBrise(p) {
    const pb = p.pareBrise;
    if (pb && pb.groupe.parent) pb.groupe.parent.remove(pb.groupe);
    p.pareBrise = null;
  }

  // ── Image ─────────────────────────────────────────────────────────────────────────────────────────────

  // Gerbes qui volent et retombent ; pare-brise qui se dissipe (et suit le champ de vue qui change avec la vitesse).
  function image(p, ctx, dt, t) {
    const R = REGLES.gerbe;
    if (p.gerbes && p.gerbes.length) {
      p.gerbes = p.gerbes.filter(function (g) {
        if (t - g.t0 >= R.dureeMs) { _finGerbe(g); return false; }
        g.gouttes.forEach(function (x) {
          if (x.m.position.y <= x.sol) return;
          x.vy -= R.gravite * dt;
          x.m.position.x += x.vx * dt; x.m.position.y = Math.max(x.sol, x.m.position.y + x.vy * dt);
          x.m.position.z += x.vz * dt;
        });
        return true;
      });
    }
    const pb = p.pareBrise;
    if (!pb) return;
    if (!p.conduite) { viderPareBrise(p); return; }
    const P = REGLES.pareBrise, age = (t - pb.t) / 1000 - P.tenueS;
    if (age >= P.dissipeS) { viderPareBrise(p); return; }
    if (p.gab) p.gab.m.pareBrise.opacity = P.opacite * (age <= 0 ? 1 : 1 - age / P.dissipeS);
    _cadrerPareBrise(p, ctx);
  }

  // Retrait (ou perte du contexte : objets morts, on lâche seulement les références).
  function liberer(p) {
    (p.gerbes || []).forEach(_finGerbe);
    p.gerbes = [];
    viderPareBrise(p);
  }

  function etat(p, ctx) {
    const pb = p.pareBrise;
    let ecran = null;
    if (pb && ctx && ctx.camera) {
      // Place à l'écran (fractions, 0 en haut à gauche) du centre de chaque tache : le checkup vérifie qu'elles sont
      // dans le haut de la scène, au-dessus du tableau de bord.
      const v = new ctx.THREE.Vector3();
      ctx.camera.updateMatrixWorld(true);
      ecran = pb.taches.map(function (x) {
        v.set(0, 0, 0);
        x.m.localToWorld(v);
        v.project(ctx.camera);
        return [+((v.x + 1) / 2).toFixed(3), +((1 - v.y) / 2).toFixed(3)];
      });
    }
    return { gerbes: (p.gerbes || []).length, taches: pb ? pb.taches.length : 0,
      opacite: pb && p.gab ? +p.gab.m.pareBrise.opacity.toFixed(2) : 0, ecran: ecran };
  }

  window.KtaAddons = window.KtaAddons || {};
  window.KtaAddons.cavaleSang = { REGLES: REGLES, gabarits: gabarits, libererGabarits: libererGabarits, tuer: tuer,
    habiller: habiller, etaler: etaler, image: image, pareBrise: pareBrise, viderPareBrise: viderPareBrise,
    liberer: liberer, etat: etat };
})();
