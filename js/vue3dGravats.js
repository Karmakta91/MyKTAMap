/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dGravats.js — effet `gravats` du rendu enrichi de la vue 3D (cran « Élevé » ; état : vue3dEnrichi.js) : petits
// cailloux et éclats de calcaire au pied des parois, des piliers, des fronts et des murs du niveau affiché.
// ⚠️ contrat (décision produit) : du décor, au pied des parois, jamais au milieu du passage : bande étroite qui se
// resserre avec le couloir (_bande), rien sur un tracé ni sur l'itinéraire, dans un passage ou une porte, dans ou au
// bord d'une zone, d'une masse, d'un bassin, d'une pente (_permis). Amas et trous, jamais une bordure continue.
// ⚠️ contrat : dessin seulement ; pas, hauteur des yeux, mesures et cibles du toucher n'en lisent rien.
// ⚠️ contrat (décision batterie) : une géométrie par case de GRAVAT.cote m, faite à l'approche ; au repos, rien. De
// loin, une pierre s'enfonce dans le sol avant d'être plus petite qu'un point : ni apparition, ni scintillement.
// 🩸 Le tirage vient de la place dans le monde (_tirer), jamais de la paroi ni de la case : une paroi retouchée ne
// déplace pas les pierres d'à côté, et la vue rouverte retrouve les mêmes.
// Partie de la vue 3D : espace partagé et contrats en tête de vue3d.js · Doc : docs/architecture/vue3d.md § Gravats ·
// Garde-fou : checkup-vue-3d.js § 69 (KTA_V3D_SEUL=gravats).

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { ARC, _aleaGraine, _anneau, _bruit3, _centreScene, _dansRing, _doux, _grainPierre, _itiDuNiveau, _jusquA,
    _masseSous, _montre, _niveauNoye, _paroisDans, _planchersVus, _surNiveau, _surPente, _tab, _tubes } = V;
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  // `cote` : case (m), multiple entier de `maille`, carré de tirage (m) ; `essais` places tirées par carré ; `max`
  // pierres par case, `parois` : longueur (m) au-delà de laquelle les amas maigrissent ; `bande` : largeur au pied
  // d'une paroi (m) ; `passage` : largeur du couloir laissée nue (m), la bande prend `part` du reste ; `rayon` [m] : de
  // la plus petite à la plus grande pierre courante, `gros` [m] : les rares (part `rares`) ; `loin` : distance à
  // laquelle une pierre a disparu, m + rayons, `vue` m au plus.
  const GRAVAT = { cote: 8, maille: 0.4, essais: 25, max: 300, parois: 36, bande: 0.45, passage: 1.05, part: 0.3,
    rayon: [0.009, 0.05], gros: [0.055, 0.1], rares: 0.02, loin: [1.8, 220], vue: 8.8, parImage: 1 };
  // Marges (m), bord de la pierre compris : axe d'un tracé (ruban et bas-côté), axe de l'itinéraire, passage, zone,
  // eau (pierre mouillée autour), arc, panneau d'un POI.
  const MARGE = { trace: 0.38, iti: 0.3, passage: 0.2, zone: 0.12, eau: 0.9, arc: 0.6, poi: 0.35 };

  // ── Places permises ───────────────────────────────────────────────────────────────────────────────────

  function _distance(s, x, z) {
    const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz;
    const t = l2 ? Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2)) : 0;
    return Math.hypot(x - s[0] - t * dx, z - s[1] - t * dz);
  }

  function _presDe(segs, x, z, d) {
    for (let i = 0; i < segs.length; i++) if (_distance(segs[i], x, z) < d) return true;
    return false;
  }

  function _segments(points, out) {
    for (let i = 0; i + 1 < points.length; i++) {
      const a = points[i], b = points[i + 1], sc = _e.sc;
      if (a && b && Number.isFinite(a.x) && Number.isFinite(b.x)) out.push([a.x / sc, a.y / sc, b.x / sc, b.y / sc]);
    }
  }

  // Ce qui ne dépend pas de la case, relevé une fois par scène (e.vus) : tracés du niveau et contours des zones.
  // Tracés : tous, filtres ignorés — un tracé masqué reste un passage.
  function _releverScene(g) {
    const e = _e;
    g.traces = []; g.zones = []; g.poi = [];
    _tab(window.getRoads).concat(_tab(window.getAllEmbeddedRoads)).forEach(function (r) {
      if (!r || r._preview || r.type === "itinerary" || !Array.isArray(r.points)) return;
      if (r.type === "jonction" || _surNiveau(r, e.niveau)) _segments(r.points, g.traces);
    });
    const poser = function (ring, eau) {
      if (ring.length < 3) return;
      const m = eau ? MARGE.eau : MARGE.zone, b = [Infinity, Infinity, -Infinity, -Infinity];
      ring.forEach(function (p) {
        b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]);
        b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]);
      });
      g.zones.push({ ring: ring, m: m, b: b, cotes: ring.map(function (p, i) {
        const q = ring[(i + 1) % ring.length];
        return [p[0], p[1], q[0], q[1]];
      }) });
    };
    e.vus.zones.forEach(function (z) {
      if (Array.isArray(z.points)) poser(_anneau(z.points, e.sc), z.type === "eau");
    });
    (e.masses || []).forEach(function (m) { poser(m.ring, !!m.eau); });
    e.tuiles.forEach(function (t) {
      (t.p || []).forEach(function (p) { if (Number.isFinite(p.x)) g.poi.push([p.x / e.sc, p.y / e.sc]); });
    });
  }

  function _releverIti(g) {
    const l = _tab(window.getRoads).filter(function (r) { return r && !r._preview; });
    g.iti = [];
    _itiDuNiveau(l, _e.niveau).forEach(function (r) { _segments(r.points, g.iti); });
  }

  function _dansCadre(segs, x0, z0, x1, z1, m) {
    return segs.filter(function (s) {
      return Math.max(s[0], s[2]) > x0 - m && Math.min(s[0], s[2]) < x1 + m &&
        Math.max(s[1], s[3]) > z0 - m && Math.min(s[1], s[3]) < z1 + m;
    });
  }

  // Tout ce qui touche une case : parois, contours pleins, tracés, passages, zones, arcs.
  function _releverCase(g, x0, z0) {
    const e = _e, M = GRAVAT.passage + GRAVAT.bande / GRAVAT.part, C = GRAVAT.cote, x1 = x0 + C, z1 = z0 + C;
    const pleins = [], arcs = [], l = { arcs: [] };
    l.parois = _paroisDans(x0 - M, z0 - M, x1 + M, z1 + M, { arcs: arcs, sauf: function (r) {
      if (r.length < 3) return true;   // un arc : une ligne en travers, pas une paroi
      pleins.push(r);
      return false;
    } });
    l.pleins = pleins.map(function (a) {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      a.forEach(function (p) {
        x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]);
      });
      return { ring: a, x0: x0, z0: z0, x1: x1, z1: z1 };
    });
    arcs.forEach(function (a) { _segments(a.points, l.arcs); });
    l.traces = _dansCadre(g.traces, x0, z0, x1, z1, 1);
    l.iti = _dansCadre(g.iti, x0, z0, x1, z1, 1);
    l.zones = g.zones.filter(function (z) {
      return z.b[2] > x0 - z.m && z.b[0] < x1 + z.m && z.b[3] > z0 - z.m && z.b[1] < z1 + z.m;
    });
    l.poi = g.poi.filter(function (p) { return p[0] > x0 - 1 && p[0] < x1 + 1 && p[1] > z0 - 1 && p[1] < z1 + 1; });
    // Volumes : portes, bouches de puits, escaliers, échelles, cônes, véhicules. Une galerie inclinée se lit à part.
    l.volumes = (e.volPassages || []).filter(function (v) {
      return v.genre !== "pente" && Number.isFinite(v.cx) && v.cx + v.r > x0 - 1 && v.cx - v.r < x1 + 1 &&
        v.cz + v.r > z0 - 1 && v.cz - v.r < z1 + 1;
    });
    return l;
  }

  // Une pierre de rayon r peut-elle être posée en (x, z) ? La paroi et la largeur du passage sont vues à part (_bande).
  function _permis(l, x, z, r) {
    const e = _e, sc = e.sc;
    if (_presDe(l.traces, x, z, MARGE.trace + r) || _presDe(l.iti, x, z, MARGE.iti + r)) return false;
    if (_presDe(l.arcs, x, z, Math.max(MARGE.arc, ARC.prof / 2) + r)) return false;
    for (let i = 0; i < l.volumes.length; i++) {
      const v = l.volumes[i];
      if (Math.hypot(x - v.cx, z - v.cz) < v.r + MARGE.passage + r) return false;
    }
    for (let i = 0; i < l.poi.length; i++) {
      if (Math.hypot(x - l.poi[i][0], z - l.poi[i][1]) < MARGE.poi + r) return false;
    }
    for (let i = 0; i < l.zones.length; i++) {
      const q = l.zones[i], b = q.b, m = q.m + r;
      if (x < b[0] - m || x > b[2] + m || z < b[1] - m || z > b[3] + m) continue;
      if (_dansRing(q.ring, x, z) || _presDe(q.cotes, x, z, m)) return false;
    }
    if (l.pleins.some(function (a) {
      return x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1 && _dansRing(a.ring, x, z);
    })) return false;
    const T = _tubes();
    if (T && !T.dedans(x * sc, z * sc) && !(e.mixte && T.enChambre(x * sc, z * sc))) return false;
    return !_surPente(x, z, 0.3) && !_masseSous(x, z).m;
  }

  // Largeur (m) de la bande au pied d'une paroi, à `d` m d'elle, l'autre paroi à `libre` m plus loin.
  function _bande(d, libre) {
    return Math.min(GRAVAT.bande, (d + libre - GRAVAT.passage) * GRAVAT.part);
  }

  // ── Tirage ────────────────────────────────────────────────────────────────────────────────────────────

  // Pierres d'une case → [{ x, z, r, d (m de la paroi), graine }], les plus grosses d'abord, GRAVAT.max au plus.
  function _tirer(g, gx, gz) {
    const m = GRAVAT.maille, n = Math.round(GRAVAT.cote / m), x0 = gx * GRAVAT.cote, z0 = gz * GRAVAT.cote;
    const l = _releverCase(g, x0, z0), out = [], B = GRAVAT.bande, L = GRAVAT.passage + B / GRAVAT.part;
    if (!l.parois.length) return out;
    // Damier de murs : des amas plus maigres, pour un nombre de pierres qui ne suit pas la longueur des parois.
    const dense = Math.min(1, GRAVAT.parois / _dansCadre(l.parois, x0, z0, x0 + GRAVAT.cote, z0 + GRAVAT.cote, 0)
      .reduce(function (t, s) { return t + Math.min(GRAVAT.cote, Math.hypot(s[2] - s[0], s[3] - s[1])); }, 1));
    const carres = new Map();
    l.parois.forEach(function (s) {
      const i0 = Math.max(0, Math.floor((Math.min(s[0], s[2]) - B - x0) / m));
      const i1 = Math.min(n - 1, Math.floor((Math.max(s[0], s[2]) + B - x0) / m));
      const j0 = Math.max(0, Math.floor((Math.min(s[1], s[3]) - B - z0) / m));
      const j1 = Math.min(n - 1, Math.floor((Math.max(s[1], s[3]) + B - z0) / m));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          if (_distance(s, x0 + (i + 0.5) * m, z0 + (j + 0.5) * m) > B + m * 0.71) continue;
          const k = j * n + i, c = carres.get(k);
          if (c) c.push(s); else carres.set(k, [s]);
        }
      }
    });
    carres.forEach(function (segs, k) {
      const i = k % n, j = (k - i) / n, ix = gx * n + i, iz = gz * n + j;
      const alea = _aleaGraine(Math.imul(ix, 73856093) ^ Math.imul(iz, 19349663) ^ 5081);
      let face = null;   // parois à portée du carré : celle d'en face est parmi elles
      for (let q = 0; q < GRAVAT.essais; q++) {
        const x = (ix + alea()) * m, z = (iz + alea()) * m, garde = alea(), taille = alea(),
          graine = Math.trunc(alea() * 1e9);
        // Amas d'un mètre environ, et de grandes longueurs de paroi sans rien.
        const v = 0.6 * _bruit3(x / 0.8 + 11, 0.5, z / 0.8) + 0.4 * _bruit3(x / 3.7, 7.5, z / 3.7 + 5);
        const amas = _doux((v - 0.42) / 0.24) * dense;
        if (garde > amas) continue;
        let d = Infinity, s = null;
        segs.forEach(function (c) { const v = _distance(c, x, z); if (v < d) { d = v; s = c; } });
        const gros = taille > 1 - GRAVAT.rares, R = gros ? GRAVAT.gros : GRAVAT.rayon;
        const u = gros ? (taille - 1) / GRAVAT.rares + 1 : taille / (1 - GRAVAT.rares);
        const r = R[0] + (R[1] - R[0]) * (gros ? u : Math.pow(u, 2.3));
        if (d < 0.75 * r || d > B - r || garde > amas * Math.pow(1 - d / B, 2)) continue;
        if (!_permis(l, x, z, r)) continue;
        const dx = s[2] - s[0], dz = s[3] - s[1], t = Math.max(0, Math.min(1,
          ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1)));
        const ux = (x - s[0] - t * dx) / d, uz = (z - s[1] - t * dz) / d;
        if (!face) face = _dansCadre(l.parois, ix * m, iz * m, (ix + 1) * m, (iz + 1) * m, L);
        const bande = _bande(d, _jusquA(face, x, z, ux, uz, L));
        if (d + r > bande || garde > amas * Math.pow(1 - d / bande, 2)) continue;
        out.push({ x: x, z: z, r: r, d: d, graine: graine });
      }
    });
    if (out.length > GRAVAT.max) {
      out.sort(function (a, b) { return a.graine - b.graine; });
      out.length = GRAVAT.max;
    }
    out.sort(function (a, b) { return b.r - a.r || a.graine - b.graine; });
    return out;
  }

  // ── Pierres ───────────────────────────────────────────────────────────────────────────────────────────

  function _disparition(r) { return Math.min(GRAVAT.vue, GRAVAT.loin[0] + r * GRAVAT.loin[1]); }

  // Un éclat de calcaire : contour à quatre à six pans, dessus plus étroit et penché, pied enfoui. Aucun dessous.
  // `t` : { p, n, c, a } tableaux qui reçoivent sommets, normales, couleurs et ancres.
  function _tailler(t, o) {
    const alea = _aleaGraine(o.graine), r = o.r, tire = function (a, b) { return a + alea() * (b - a); };
    const N = r > 0.05 ? 6 : r > 0.028 ? 5 : 4, a0 = alea() * 6.283, al = tire(1, 1.55);
    const ca = Math.cos(a0), sa = Math.sin(a0);
    const h = r * tire(0.45, 1.05), bas = [], haut = [], px = tire(-0.35, 0.35), pz = tire(-0.35, 0.35);
    const serre = tire(0.5, 0.78), gx = tire(-0.18, 0.18) * r, gz = tire(-0.18, 0.18) * r;
    for (let i = 0; i < N; i++) {
      const a = (i + tire(-0.3, 0.3)) * 6.283 / N, k = r * tire(0.78, 1.02);
      const u = Math.cos(a) * k * al, v = Math.sin(a) * k / Math.sqrt(al);
      const x = u * ca - v * sa, z = u * sa + v * ca, s = serre * tire(0.85, 1.15);
      bas.push([x, -0.12 * r, z]);
      haut.push([x * s + gx, h * tire(0.85, 1.1) + px * x * s + pz * z * s, z * s + gz]);
    }
    if (N === 4) { haut[1] = haut[0]; haut[3] = haut[2]; }   // les petites : une arête pour dessus, ou une pointe
    if (r < 0.013) haut[2] = haut[3] = haut[0];
    // Pierre des parois et du sol, un peu de l'une ou de l'autre. 🩸 Au pied de la paroi, l'ombre du sol (OMBRE) est un
    // voile posé sur l'image déjà éclaircie pour l'écran : au carré ici, où la couleur est encore de la lumière.
    const g = alea(), k = Math.max(0, 1 - o.d / 0.6), ombre = 1 - 0.56 * k * k;
    const clair = tire(0.42, 0.72) * ombre * ombre * 2 * 255;
    const rvb = [(0.30 + 0.05 * g) * clair, (0.198 + 0.05 * g) * clair, (0.080 + 0.036 * g) * clair];
    const loin = _disparition(r);
    const face = function (A, B, C, bA, bB, bC) {
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-9) return;
      const cx = (A[0] + B[0] + C[0]) / 3, cy = (A[1] + B[1] + C[1]) / 3, cz = (A[2] + B[2] + C[2]) / 3;
      const vers = nx * cx + ny * (cy - 0.2 * h) + nz * cz < 0, s = (vers ? -127 : 127) / l;
      // 🩸 Lampe rasante : une facette debout prendrait trois fois la lumière du sol et brillerait. Sa normale est
      // couchée vers celle du sol ; la forme se lit au ton de chaque facette.
      nx *= s * 0.5; nz *= s * 0.5; ny = ny * s * 0.5 + 64;
      const u1 = 127 / Math.hypot(nx, ny, nz);
      nx *= u1; ny *= u1; nz *= u1;
      const ton = tire(0.86, 1.08) * (0.78 + 0.28 * ny / 127);
      [[A, bA], vers ? [C, bC] : [B, bB], vers ? [B, bB] : [C, bC]].forEach(function (q) {
        const o3 = q[1] * ton;
        t.p.push(o.x + q[0][0], q[0][1], o.z + q[0][2]);
        t.n.push(nx, ny, nz);
        t.c.push(Math.min(255, rvb[0] * o3), Math.min(255, rvb[1] * o3), Math.min(255, rvb[2] * o3));
        t.a.push(o.x, o.z, loin);
      });
    };
    const pied = 0.3;   // clarté au contact du sol
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      face(bas[i], bas[j], haut[j], pied, pied, 1);
      face(bas[i], haut[j], haut[i], pied, 1, 1);
    }
    for (let i = 1; i + 1 < N; i++) face(haut[0], haut[i], haut[i + 1], 1, 1, 1);
  }

  // Matériau partagé des cases. Le sommet se ramène à l'ancre de sa pierre (x, z, distance de disparition) à mesure que
  // l'œil s'éloigne : elle s'enfonce, sans saut.
  function _materiau(g) {
    if (g.mat) return g.mat;
    const mat = g.mat = new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xffffff });
    mat.color.setRGB(0.5, 0.5, 0.5);   // couleurs des sommets portées au double : plus de nuances dans l'ombre
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.ktaGrGrain = _grainPierre();
      sh.vertexShader = sh.vertexShader.replace("#include <common>",
        "#include <common>\nattribute vec3 ktaGrA;\nvarying vec2 vKtaGr;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n" +
          "vKtaGr = ( position.xz + position.y * vec2( 0.8, -0.6 ) ) * 2.3;\n" +
          "float ktaGrD = distance( cameraPosition, vec3( ktaGrA.x, 0.0, ktaGrA.y ) );\n" +
          "float ktaGrK = 1.0 - smoothstep( 0.6, 1.0, ktaGrD / ktaGrA.z );\n" +
          "transformed = mix( vec3( ktaGrA.x, -0.004, ktaGrA.y ), transformed, ktaGrK );");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>",
        "#include <common>\nvarying vec2 vKtaGr;\nuniform sampler2D ktaGrGrain;")
        .replace("#include <map_fragment>", "vec4 ktaGrG = texture2D( ktaGrGrain, vKtaGr );\n" +
          "diffuseColor.rgb *= ( 0.7 + 0.6 * ktaGrG.b ) * ( 0.9 + 0.2 * ktaGrG.a );");
    };
    mat.customProgramCacheKey = function () { return "kta-enrichi-gravats"; };
    return mat;
  }

  // ── Cases ─────────────────────────────────────────────────────────────────────────────────────────────

  function _construireCase(g, gx, gz) {
    const pierres = _tirer(g, gx, gz);
    if (!pierres.length) return null;
    // 🩸 Rangées par distance de disparition : la fin de la liste est la première à ne plus se dessiner (_majGravats).
    const t = { p: [], n: [], c: [], a: [] }, bouts = [];
    pierres.forEach(function (o) { _tailler(t, o); bouts.push(t.p.length / 3); });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(t.p), 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(t.n), 3, true));
    geo.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(t.c), 3, true));
    geo.setAttribute("ktaGrA", new THREE.BufferAttribute(new Float32Array(t.a), 3));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    const m = new THREE.Mesh(geo, _materiau(g));
    m.matrixAutoUpdate = false;
    m.raycast = function () { /* jamais visée */ };
    m.userData.famille = "gravats";
    m.visible = false;
    _e.scene.add(m);
    return { m: m, bouts: bouts, loin: pierres.map(function (o) { return _disparition(o.r); }), b: geo.boundingBox };
  }

  function _libererCase(c) {
    if (!c || !c.m) return;
    if (c.m.parent) c.m.parent.remove(c.m);
    c.m.geometry.dispose();
  }

  function _libererGravats(q) {
    const g = q.gravats;
    if (!g) return;
    g.cases.forEach(_libererCase);
    if (g.mat) g.mat.dispose();
    q.gravats = null;
  }

  // Itinéraire vu d'une case : change, elle seule est refaite.
  function _cleIti(g, gx, gz) {
    const C = GRAVAT.cote;
    if (!g.iti.length) return "";
    return _dansCadre(g.iti, gx * C, gz * C, (gx + 1) * C, (gz + 1) * C, 1).map(function (s) {
      return s.map(function (v) { return v.toFixed(2); }).join(",");
    }).join(";");
  }

  // Cases autour de soi faites et rendues, avec les tuiles (vue3dDeplacement.js > _gererTuiles) : toutes si `tout`,
  // sinon une par image. Rien vu d'en haut (trop loin pour s'y voir) ni sur un niveau noyé.
  function _gererGravats(tout) {
    const e = _e, q = e.enrichi;
    if (!q || !_montre("gravats") || !e.vus || e.vue === "plongee") return;
    const t0 = performance.now(), g = q.gravats || (q.gravats = { cases: new Map(), ms: 0, faites: 0, mat: null });
    if (g.vus !== e.vus) {
      g.cases.forEach(_libererCase); g.cases.clear();
      g.vus = e.vus; g.nu = _niveauNoye(e.niveau);
      if (!g.nu) _releverScene(g);
      g.iti = null;
    }
    if (g.nu) return;
    if (!g.iti || g.itiVu !== e.itiPoses) { _releverIti(g); g.itiVu = e.itiPoses; }
    const c = _centreScene(), C = GRAVAT.cote, R = GRAVAT.vue + 1.5;
    let n = 0;
    for (let gx = Math.floor((c.x - R) / C); gx <= Math.floor((c.x + R) / C); gx++) {
      for (let gz = Math.floor((c.z - R) / C); gz <= Math.floor((c.z + R) / C); gz++) {
        const ex = Math.max(gx * C - c.x, 0, c.x - (gx + 1) * C), ez = Math.max(gz * C - c.z, 0, c.z - (gz + 1) * C);
        if (ex * ex + ez * ez > R * R) continue;
        const k = gx + "," + gz, cle = _cleIti(g, gx, gz), a = g.cases.get(k);
        if (a && a.iti === cle) continue;
        if (!tout && n >= GRAVAT.parImage) { e.tuilesReste = true; continue; }   // la boucle revient à l'image suivante
        if (a) _libererCase(a);
        g.cases.set(k, Object.assign({ iti: cle, x: (gx + 0.5) * C, z: (gz + 0.5) * C }, _construireCase(g, gx, gz)));
        g.faites++;
        n++;
      }
    }
    g.cases.forEach(function (x, k) {
      if (Math.max(Math.abs(x.x - c.x), Math.abs(x.z - c.z)) > R + 1.5 * C) { _libererCase(x); g.cases.delete(k); }
    });
    if (n) { g.ms += performance.now() - t0; e.sale = true; }
  }

  // Avant chaque image (_suivreEnrichi) : par case, les seules pierres encore visibles à cette distance.
  function _majGravats() {
    const e = _e, g = e.enrichi.gravats;
    if (!g) return;
    const T = e.camera.position, montre = _planchersVus().sol && e.vue !== "plongee";
    g.cases.forEach(function (c) {
      if (!c.m) return;
      const dx = Math.max(c.b.min.x - T.x, 0, T.x - c.b.max.x), dz = Math.max(c.b.min.z - T.z, 0, T.z - c.b.max.z);
      const d = Math.hypot(dx, T.y, dz);
      let a = 0, b = montre ? c.loin.length : 0;
      while (a < b) { const m = (a + b) >> 1; if (c.loin[m] > d) a = m + 1; else b = m; }
      c.m.visible = a > 0;
      if (a) c.m.geometry.setDrawRange(0, c.bouts[a - 1]);
    });
  }

  // Relevé du checkup ; `liste` : chaque pierre dessinée [x, z, portée au sol, hauteur] (m), lue dans la géométrie.
  function _etatGravats(liste) {
    const g = _e.enrichi && _e.enrichi.gravats;
    if (!g) return null;
    const r = { cases: g.cases.size, faites: g.faites, ms: +g.ms.toFixed(1), pierres: 0, triangles: 0, montres: 0 };
    if (liste) r.liste = [];
    g.cases.forEach(function (c) {
      if (!c.m) return;
      const p = c.m.geometry.attributes.position.array, a = c.m.geometry.attributes.ktaGrA.array;
      r.pierres += c.bouts.length;
      r.triangles += p.length / 9;
      if (c.m.visible) r.montres += Math.min(c.m.geometry.drawRange.count, p.length / 3) / 3;
      if (!liste) return;
      c.bouts.forEach(function (f, i) {
        let portee = 0, haut = 0;
        const d = i ? c.bouts[i - 1] : 0;
        for (let v = d; v < f; v++) {
          portee = Math.max(portee, Math.hypot(p[v * 3] - a[v * 3], p[v * 3 + 2] - a[v * 3 + 1]));
          haut = Math.max(haut, p[v * 3 + 1]);
        }
        r.liste.push([a[d * 3], a[d * 3 + 1], portee, haut]);
      });
    });
    return r;
  }

  Object.assign(V, { _etatGravats, _gererGravats, _libererGravats, _majGravats });
})();
