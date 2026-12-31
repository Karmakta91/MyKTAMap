/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dRoche.js — effet `roche` du rendu enrichi de la vue 3D (cran « Élevé » ; état : vue3dEnrichi.js) : piliers,
// fronts et masse non exploitée en calcaire exploité à la main. Bancs couchés et joints à l'altitude du monde, traces
// d'outil, fissures rares et longues, silex par endroits ; mate partout. Remplace le motif peint (_rocheBrute).
// ⚠️ contrat (décision produit) : rien de reconnaissable ne se répète. Les formes sortent d'une planche de huit tuiles ;
// la face est découpée en cases décalées, chacune tire sa tuile, son miroir et ses silex, et les taches la déforment.
// ⚠️ contrat (décision batterie) : trois lectures de texture par pixel (une de plus avec la calcite), pas de boucle ni d'éclat. Une forme de plus se
// dessine dans la planche (_planche), jamais dans le shader : calculées par pixel, elles coûtaient un quart de l'image.
// ⚠️ contrat : du dessin seulement, et rien sans l'effet — ni texture, ni ligne de shader, ni clé de programme.
// 🩸 Tirages par fract() de petits nombres, jamais sin() : sur un téléphone, sin() d'un grand nombre casse les motifs.
// 🩸 Les formes sont en mètres le long de la face (coordonnées de texture d'un seul tenant : _faceBrisee et
// _pansFace ne découpent pas ces faces) ; bancs et taches, en coordonnées du monde.
// Partie de la vue 3D : espace partagé et contrats en tête de vue3d.js · Doc : docs/architecture/vue3d.md § Roche
// redessinée · Garde-fou : checkup-vue-3d.js § 65 (KTA_V3D_SEUL=roche).

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { LIRE, ROCHE, _aleaGraine, _champBoucle, _montre, _poserTaches } = V;
  let _poserCalcite;   // vue3dCalcite.js
  V.aLier.push(function () { ({ _poserCalcite } = V); });
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  // Bancs : colonne de `haut` m sur `px` texels, épaisseurs `banc` m (les minces plus nombreux), joints de `joint` m de
  // demi-largeur. ⚠️ contrat (décision produit) : on lit la nuance d'un banc à l'autre, pas ses joints ; `marque` : part
  // des limites qui en montrent un, clair et fin. Tous tracés, ils rayent le pilier de haut en bas.
  // Grain : `px` texels sur `m` m, un relief large et le même quatre fois plus serré ; dessiné sur `brut` texels.
  // `bloc` : décalage de v (motifs) qui marque un bloc détaché.
  const BANCS = { haut: 12.8, px: 1024, banc: [0.16, 0.95], joint: [0.005, 0.011], marque: 0.45, graine: 613 };
  const GRAIN = { px: 512, m: 2.2, brut: 256, eclats: 11, pente: 6, graine: 1789 };
  // `PLAGES` : motifs entre lesquels tirer l'origine d'un contour. 🩸 Pas plus : au-delà, un flottant ne porte plus le
  // dixième de millimètre dans la coordonnée de texture.
  const BLOC = 64, PLAGES = 500;
  // Planche : `n` × `l` tuiles de `px` texels, neutres sur leur bord, une par case de `larg` × `haut` m : des coups, un
  // lit de silex que le shader montre ou non, une fissure sur deux d'entre elles. `pente`, `ombre` : un texel à fond.
  const PLANCHE = { n: 4, l: 2, px: 256, larg: 1.7, haut: 2.3, pente: 1.6, ombre: 2.2, graine: 4099 };

  // ── Textures ──────────────────────────────────────────────────────────────────────────────────────────

  // Texture répétée l × h de `dessin()` (Uint8Array), dessiné une fois par page sous le nom `cle` : une réouverture ne
  // paie que l'envoi à la carte graphique.
  const _dessins = {};
  function _texDonnees(cle, dessin, l, h) {
    const t = new THREE.DataTexture(_dessins[cle] || (_dessins[cle] = dessin()), l, h);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  }

  // Grain de la pierre, partagé avec le sol, le ciel et les tas (vue3dMatieres.js) ; rendu avec le dernier effet qui le lit.
  function _grainPierre() {
    const q = _e.enrichi;
    if (!q.grain) {
      q.grain = { value: _texDonnees("grain", _grain, GRAIN.px, GRAIN.px) };
      q.grain.value.anisotropy = 2;
    }
    return q.grain;
  }

  function _libererGrain(q) {
    if (!q.grain || /(^|\+)(roche|eboulis|sol|ciel|gravats)(\+|$)/.test(q.cle)) return;
    q.grain.value.dispose();
    q.grain = null;
  }

  function _textures() {
    const q = _e.enrichi;
    if (q.roche) return q.roche;
    const t0 = performance.now();
    q.roche = { bancs: { value: _texDonnees("bancs", _colonne, 1, BANCS.px) }, grain: _grainPierre(),
      formes: { value: _texDonnees("formes", _planche, PLANCHE.n * PLANCHE.px, PLANCHE.l * PLANCHE.px) }, alt: { value: 0 } };
    q.roche.ms = performance.now() - t0;
    return q.roche;
  }

  function _libererRoche(q) {
    if (!q.roche) return;
    q.roche.bancs.value.dispose();
    q.roche.formes.value.dispose();
    q.roche = null;
  }

  // Colonne des bancs, de bas en haut : R teinte (froid et gris → chaud et clair), G dureté, B ombre des joints,
  // A pente de la paroi (½ = droite).
  function _colonne() {
    const n = BANCS.px, k = n / BANCS.haut, alea = _aleaGraine(BANCS.graine), img = new Uint8Array(n * 4);
    const tire = function (b) { return b[0] + alea() * (b[1] - b[0]); };
    const lits = [];
    for (let y = 0; y < BANCS.haut - BANCS.banc[0];) {
      lits.push({ y: y, j: tire(BANCS.joint), f: alea() < BANCS.marque ? 0.4 + 0.5 * alea() : 0, t: alea(), d: alea(),
        g: alea() - 0.5 });
      const r = alea();
      y += BANCS.banc[0] + r * r * (BANCS.banc[1] - BANCS.banc[0]);
    }
    const creux = new Float32Array(n), brut = new Float32Array(n), dur = new Float32Array(n), F = 3;
    lits.forEach(function (b, i) {
      const s = lits[(i + 1) % lits.length], fin = i + 1 < lits.length ? s.y : BANCS.haut;
      for (let p = Math.round(b.y * k); p < Math.round(fin * k); p++) {
        const r = (p + 0.5 - b.y * k) / ((fin - b.y) * k);
        brut[p] = Math.max(0, Math.min(1, b.t + b.g * 0.5 * (r - 0.5)));
        dur[p] = b.d;
      }
      const c = b.y * k, L = b.j * k;
      for (let p = Math.floor(c - 5 * L); p <= c + 5 * L; p++) {
        const x = (p + 0.5 - c) / L, m = (p + n) % n;
        // Lèvre du dessus nette, dessous adouci : un joint ouvert laisse son ombre sous le banc du haut.
        creux[m] = Math.max(creux[m], b.f * Math.exp(x > 0 ? -x * x * 1.6 : -x * x * 0.4));
      }
    });
    // Un banc passe à l'autre sur quelques centimètres : sans joint, une limite nette ferait encore un trait.
    const teinte = brut.map(function (v, p) {
      let s = 0;
      for (let i = -F; i <= F; i++) s += brut[(p + i + n) % n];
      return s / (2 * F + 1);
    });
    for (let p = 0; p < n; p++) {
      const pente = (creux[(p + n - 1) % n] - creux[(p + 1) % n]) * 0.5;
      img[p * 4] = 255 * teinte[p];
      img[p * 4 + 1] = 255 * dur[p];
      img[p * 4 + 2] = 255 * creux[p];
      img[p * 4 + 3] = Math.max(0, Math.min(255, 127.5 + 127.5 * pente * 1.6));
    }
    return img;
  }

  // Relief brut : pierre éclatée (facettes) sous un bruit à trois échelles. R, G pente (½ = plat), B hauteur, A pores.
  function _eclats() {
    const n = GRAIN.brut, alea = _aleaGraine(GRAIN.graine), h = new Float32Array(n * n), img = new Uint8Array(n * n * 4);
    const a = _champBoucle(alea, 9, 9, n), b = _champBoucle(alea, 23, 23, n), c = _champBoucle(alea, 61, 61, n);
    const p = _champBoucle(alea, 83, 83, n);
    const g = GRAIN.eclats, pts = [], cote = n / g;
    for (let i = 0; i < g * g; i++) {
      pts.push([(i % g + alea()) * cote, (Math.trunc(i / g) + alea()) * cote,
        (alea() - 0.5) * 0.032, (alea() - 0.5) * 0.032]);
    }
    for (let y = 0; y < n; y++) {
      const gy = Math.trunc(y / cote);
      for (let x = 0; x < n; x++) {
        const gx = Math.trunc(x / cote);
        let haut = -9;
        for (let v = gy - 1; v <= gy + 1; v++) {
          for (let u = gx - 1; u <= gx + 1; u++) {
            const q = pts[(v + g) % g * g + (u + g) % g];
            const dx = x - q[0] - (u < 0 ? -n : u >= g ? n : 0), dy = y - q[1] - (v < 0 ? -n : v >= g ? n : 0);
            haut = Math.max(haut, dx * q[2] + dy * q[3] - (dx * dx + dy * dy) * 0.0011);
          }
        }
        const i = y * n + x;
        h[i] = 0.62 * haut + 0.3 * a[i] + 0.36 * b[i] + 0.14 * c[i];
      }
    }
    let bas = Infinity, som = -Infinity;
    for (let i = 0; i < n * n; i++) { bas = Math.min(bas, h[i]); som = Math.max(som, h[i]); }
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x, ga = y * n + (x + n - 1) % n, dr = y * n + (x + 1) % n;
        const ba = (y + n - 1) % n * n + x, ha = (y + 1) % n * n + x;
        img[i * 4] = Math.max(0, Math.min(255, 127.5 + 127.5 * GRAIN.pente * (h[dr] - h[ga])));
        img[i * 4 + 1] = Math.max(0, Math.min(255, 127.5 + 127.5 * GRAIN.pente * (h[ha] - h[ba])));
        img[i * 4 + 2] = 255 * (h[i] - bas) / (som - bas);
        img[i * 4 + 3] = 255 * p[i];
      }
    }
    return img;
  }

  // Grain de la pierre, sans figure : ce relief à deux échelles, la petite tournée d'un quart de tour, en une texture —
  // une seule lecture par pixel. Mêmes canaux.
  function _grain() {
    const n = GRAIN.px, b = GRAIN.brut, d = _eclats(), img = new Uint8Array(n * n * 4), k = b / n;
    for (let y = 0; y < n; y++) {
      const y0 = Math.trunc(y * k), y1 = (y0 + 1) % b, fy = y * k - y0;
      for (let x = 0; x < n; x++) {
        const x0 = Math.trunc(x * k), x1 = (x0 + 1) % b, fx = x * k - x0, i = (y * n + x) * 4;
        const q = ((b - 1 - x * 2 % b) * b + y * 2 % b) * 4;
        const a = (y0 * b + x0) * 4, c = (y0 * b + x1) * 4, e = (y1 * b + x0) * 4, g = (y1 * b + x1) * 4;
        const wa = (1 - fx) * (1 - fy), wc = fx * (1 - fy), we = (1 - fx) * fy, wg = fx * fy;
        img[i] = 0.65 * (d[a] * wa + d[c] * wc + d[e] * we + d[g] * wg) + 0.35 * (255 - d[q + 1]);
        img[i + 1] = 0.65 * (d[a + 1] * wa + d[c + 1] * wc + d[e + 1] * we + d[g + 1] * wg) + 0.35 * d[q];
        img[i + 2] = 0.64 * (d[a + 2] * wa + d[c + 2] * wc + d[e + 2] * we + d[g + 2] * wg) + 0.36 * d[q + 2];
        img[i + 3] = d[q + 3];
      }
    }
    return img;
  }

  // Planche des formes : R, G pente (½ = plat), B ombre, A silex (½ : sa gangue claire, 1 : la pierre noire).
  function _planche() {
    const m = PLANCHE.px, n = PLANCHE.n * m, img = new Uint8ClampedArray(n * PLANCHE.l * m * 4);
    const alea = _aleaGraine(PLANCHE.graine), tire = function (a, b) { return a + alea() * (b - a); };
    const tx = PLANCHE.larg / m, ty = PLANCHE.haut / m;
    const calque = function () { return new Float32Array(m * m); };
    const gx = calque(), gy = calque(), om = calque(), si = calque();
    // Tremblé des contours : ici plutôt qu'au shader, où la planche attendrait la lecture du grain.
    const bx = _champBoucle(alea, 37, 37, m), by = _champBoucle(alea, 37, 37, m);
    // Texels d'un rectangle de la tuile (m, depuis son centre) ; ⚠️ le bord de la tuile n'est jamais touché.
    const peindre = function (x0, y0, x1, y1, f) {
      const borne = function (v) { return Math.max(4, Math.min(m - 5, v)); };
      for (let j = borne(Math.floor(y0 / ty + m / 2)); j <= borne(Math.ceil(y1 / ty + m / 2)); j++) {
        for (let i = borne(Math.floor(x0 / tx + m / 2)); i <= borne(Math.ceil(x1 / tx + m / 2)); i++) {
          const p = j * m + i;
          f(p, (i + 0.5 - m / 2) * tx + (bx[p] - 0.5) * 0.007, (j + 0.5 - m / 2) * ty + (by[p] - 0.5) * 0.007);
        }
      }
    };
    // Un coup de longueur 2 × `demi`, centré en (cx, cy), dans l'axe `an` : il entre franc et s'éteint.
    const coup = function (cx, cy, an, demi, l, D) {
      const c = Math.cos(an), s = Math.sin(an), R = Math.max(l, 0.011);
      const lx = Math.abs(c) * demi + Math.abs(s) * R, ly = Math.abs(s) * demi + Math.abs(c) * R;
      peindre(cx - lx - 0.01, cy - ly - 0.01, cx + lx + 0.01, cy + ly + 0.01, function (p, x, y) {
        const t = ((x - cx) * c + (y - cy) * s) / demi, z = ((y - cy) * c - (x - cx) * s) / R;
        if (Math.abs(t) >= 1 || Math.abs(z) >= 1) return;
        const v = 1 - z * z, bout = Math.max(0, (t + 0.3) / 1.3);
        const d = D * Math.min(1, (t + 1) / 0.2) * (1 - bout * bout * (3 - 2 * bout)) * l / R, g = 4 * d * z * v * l / R;
        gx[p] -= g * s; gy[p] += g * c; om[p] += d * v * v * l / R;
      });
    };
    // Plage de coups autour de (px, py), de demi-côtés (a, b) : un outil, un pas, une longueur ; chaque coup s'en écarte
    // un peu, et reste entier dans la plage.
    const plage = function (px, py, a, b, outil) {
      const lance = outil === 2, an = lance ? 1.571 + tire(-0.2, 0.2) : (outil ? 2.25 : 0.92) + tire(-0.3, 0.3);
      const S = lance ? tire(0.07, 0.14) : tire(0.045, 0.1), L = lance ? tire(0.35, 0.75) : tire(0.16, 0.4);
      const c = Math.cos(an), s = Math.sin(an), q = Math.hypot(a, b);
      for (let k = Math.floor(-q / S); k <= q / S; k++) {
        for (let j = Math.floor(-q / L), dec = alea(); j <= q / L; j++) {
          const r = alea(), saute = alea(), demi = L * 0.5 * tire(0.4, 0.97), w = tire(0.6, 1);
          const le = (j + dec) * L + tire(-0.5, 0.5) * (L - 2 * demi), tr = (k + tire(0.2, 0.8)) * S;
          const x = le * c - tr * s, y = le * s + tr * c;
          const e = Math.hypot(x / Math.max(0.05, a - demi * Math.abs(c)), y / Math.max(0.05, b - demi * Math.abs(s)));
          if (saute < 0.14 || e > 1 - 0.45 * r * r) continue;
          coup(px + x, py + y, an + tire(-0.12, 0.12), demi, Math.min(S * 0.3, 0.026) * w,
            (0.3 + 1.9 * (w - 0.6)) * (1.15 - 0.7 * e));
        }
      }
    };
    // Fissure de haut en bas de la tuile, presque droite, plus fine aux bouts.
    const fissure = function (pente) {
      const h = PLANCHE.haut * 0.47, a = alea(), b = alea(), c = alea();
      const zig = function (v) { return Math.abs(v - Math.floor(v) - 0.5); };
      peindre(-PLANCHE.larg / 2, -h, PLANCHE.larg / 2, h, function (p, x, y) {
        const d = x - pente * y - 0.26 * (zig(0.47 * y + a) - 0.25) - 0.08 * (zig(1.63 * y + b) - 0.25) -
          0.025 * (zig(5.3 * y + c) - 0.25);
        const l = 0.0065 * Math.sqrt(Math.max(0, 1 - Math.abs(y) / h)), z = d / 0.0095;
        if (Math.abs(z) >= 1) return;
        const k = l / 0.0095;
        gx[p] += 3.4 * z * (1 - z * z) * k; om[p] += 3.4 * (1 - z * z) * k;
      });
    };
    // Silex : un lit de deux à quatre rognons couchés, au contour bosselé. 🩸 Un lit propre à chaque tuile : le même
    // rang de rognons, sombre et net, se reconnaît d'un pilier à l'autre.
    const silex = function (y0) {
      for (let n = Math.trunc(2 + 3 * alea()), x = tire(-0.7, 0.1); n > 0 && x < PLANCHE.larg / 2 - 0.3; n--) {
        const r = alea(), a = 0.03 + 0.12 * r * r, b = Math.min(a * 0.62, tire(0.016, 0.042)), cy = y0 + tire(-0.05, 0.05);
        const f1 = alea() * 6.28, f2 = alea() * 6.28, cx = x + a;
        peindre(cx - a * 1.7, cy - b * 1.9, cx + a * 1.7, cy + b * 1.9, function (p, u, v) {
          const X = (u - cx) / a, Y = (v - cy) / b, t = Math.atan2(Y, X);
          const d = Math.hypot(X, Y) * (1 + 0.14 * Math.sin(3 * t + f1) + 0.09 * Math.sin(5 * t + f2));
          const s = Math.max(0, Math.min(1, (1.42 - d) / 0.24)) * 0.5 + Math.max(0, Math.min(1, (1.06 - d) / 0.2)) * 0.5;
          if (s <= si[p]) return;
          si[p] = s;
          if (d < 1) { gx[p] = X * 0.16; gy[p] = Y * 0.16; om[p] = 0; }
        });
        x += 2 * a + 0.07 + 0.4 * alea();
      }
    };
    for (let k = 0; k < PLANCHE.n * PLANCHE.l; k++) {
      gx.fill(0); gy.fill(0); om.fill(0); si.fill(0);
      // Trois plages par tuile, sur trois hauteurs, de place et d'outil tirés.
      for (let q = 0; q < 3; q++) {
        const a = tire(0.42, 0.7), b = tire(0.3, 0.46), jx = PLANCHE.larg / 2 - 0.05 - a, h = PLANCHE.haut / 3;
        plage(tire(-jx, jx), (q - 1) * h + tire(-0.06, 0.06), a, b, (k * 2 + q + (alea() < 0.3 ? 1 : 0)) % 3);
      }
      if (k === 5 || k === 6) fissure(k === 5 ? 0.16 : -0.1);
      silex(tire(-0.8, 0.8));
      const X = (k % PLANCHE.n) * m, Y = Math.trunc(k / PLANCHE.n) * m;
      const kp = 127.5 / PLANCHE.pente, ko = 255 / PLANCHE.ombre;
      for (let p = 0; p < m * m; p++) {
        const i = ((Y + Math.trunc(p / m)) * n + X + p % m) * 4;
        img[i] = 127.5 + kp * gx[p]; img[i + 1] = 127.5 + kp * gy[p];
        img[i + 2] = ko * om[p]; img[i + 3] = 255 * si[p];
      }
    }
    return new Uint8Array(img.buffer);
  }

  // ── Shader ────────────────────────────────────────────────────────────────────────────────────────────

  const f = function (v) { return v.toFixed(4); };

  // ktaRoche : point `u` (m, le long de la face et en hauteur), `P` (repère de la scène), `mur` (1 paroi, 0 dessus),
  // `bloc` (1 : bloc détaché, sans joint, fissure ni silex), A et B : taches (ktaEnBruit) → `c` couleur, `g` pente.
  const _GLSL = "uniform sampler2D ktaRoBancs;\nuniform sampler2D ktaRoGrain;\nuniform sampler2D ktaRoFormes;\n" +
    "uniform float ktaRoAlt;\n" +
    "void ktaRoche( vec2 u, vec3 P, float mur, float bloc, vec4 A, vec4 B, out vec3 c, out vec2 g ) {\n" +
    // Déformé par les taches : même à une période près, deux endroits ne se ressemblent pas.
    "  vec2 w = u + ( A.rb - 0.5 ) * 1.25;\n" +
    "  vec4 d = texture2D( ktaRoGrain, w * " + f(1 / GRAIN.m) + " );\n" +
    "  float y = mix( P.y + ktaRoAlt, u.y * 1.7, bloc ) + ( A.a - 0.5 ) * 0.13 +\n" +
    "    ( B.b - 0.5 ) * 0.1 + ( d.b - 0.5 ) * 0.04;\n" +
    "  vec4 t = mix( vec4( 0.5, 0.5, 0.0, 0.5 ),\n    texture2D( ktaRoBancs, vec2( 0.5, y * " + f(1 / BANCS.haut) + " ) ), mur );\n" +
    // Un joint s'efface sur la moitié de sa longueur, et pas au même endroit que ses voisins (t.r, t.g : propres au banc).
    "  float net = ( 1.0 - bloc ) * smoothstep( 0.35, 0.8, fract( t.g * 3.7 ) * 0.5 + B.r * 0.5 + A.g * 0.4 + d.b * 0.3 - 0.35 );\n" +
    "  g = ( d.rg - 0.5 ) * ( 1.7 * ( 1.2 - 0.55 * t.g ) * ( 0.45 + B.g ) );\n" +
    "  g.y += ( t.a - 0.5 ) * 1.5 * net;\n" +
    // Formes : une tuile par case, tirée d'une suite sans période et retournée une fois sur deux. Le bord d'une tuile
    // est neutre : la couture ne se voit pas. Un banc tendre se marque moins.
    "  vec2 q = w * vec2( " + f(1 / PLANCHE.larg) + ", " + f(1 / PLANCHE.haut) + " );\n" +
    "  float col = floor( q.x );\n  q.y += col * 0.618;\n" +
    "  vec2 h = fract( ( col * 0.7549 + floor( q.y ) * 0.5698 ) * vec2( 1.0, 7.31 ) );\n" +
    "  float rang = step( 0.62, h.y ) * ( 1.0 - bloc ), m = h.y > 0.31 && h.y < 0.81 ? -1.0 : 1.0;\n" +
    "  q = fract( q );\n  q.x = 0.5 + m * ( q.x - 0.5 ) + floor( h.x * " + f(PLANCHE.n) + " );\n  q.y += rang;\n" +
    "  vec4 F = texture2D( ktaRoFormes, q * vec2( " + f(1 / PLANCHE.n) + ", " + f(1 / PLANCHE.l) + " ) );\n" +
    "  F.xyz = ( F.xyz - vec3( 0.5, 0.5, 0.0 ) ) * ( mur * ( 0.45 + 0.35 * t.g ) ) *\n" +
    "    vec3( " + f(2 * PLANCHE.pente) + " * m, " + f(2 * PLANCHE.pente) + ", " + f(PLANCHE.ombre) + " );\n" +
    "  float silex = mur * ( 1.0 - bloc ) * step( 0.64, fract( h.y * 5.77 ) );\n" +
    "  float s = clamp( F.a * 4.0 - 2.4, 0.0, 1.0 ) * silex, croute = clamp( F.a * 3.3 - 0.5, 0.0, 1.0 ) * silex - s;\n" +
    "  g = g * ( 1.0 - 0.3 * s ) + F.xy;\n" +
    // Teinte : bancs froids ou chauds, taches larges, creux plus sombres et arêtes plus claires.
    "  float T = 0.29 * t.r + 0.32 * A.b + 0.14 * B.a + 0.625;\n" +
    "  c = mix( vec3( 0.306, 0.238, 0.125 ), vec3( 0.337, 0.233, 0.088 ), clamp( 0.7 * t.r + 1.3 * A.g - 0.5, 0.0, 1.0 ) );\n" +
    "  c *= T * ( 0.72 + 0.56 * d.b ) * ( 0.89 + 0.22 * d.a ) * ( 1.0 - 0.3 * t.b * net ) *\n" +
    "    ( 1.0 - 0.26 * min( F.z, 1.7 ) ) * ( 1.0 + 0.34 * croute );\n" +
    "  c = mix( c, vec3( 0.036, 0.034, 0.034 ) * ( 1.0 + 2.0 * d.a ), s );\n" +
    "}\n";

  // Shader de la roche (vue3dEnrichi.js > _enrichirShader, qui a posé vKtaEn, ktaEnA et ktaEnB). `plat` : matériau sans
  // lumière (voisin vu à travers le sol : vue3dNiveaux.js > _matEstompe), la couleur seule.
  function _enrichirRoche(sh, plat) {
    const t = _textures();
    _suivreRoche();
    sh.uniforms.ktaRoBancs = t.bancs;
    sh.uniforms.ktaRoGrain = t.grain;
    sh.uniforms.ktaRoFormes = t.formes;
    sh.uniforms.ktaRoAlt = t.alt;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vKtaRoMur;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvKtaRoMur = 1.0 - abs( normal.y );");
    const appel = "vec3 ktaRoC;\nvec2 ktaRoG;\n" +
      "vec2 ktaRoU = vec2( vMapUv.x, mod( vMapUv.y, " + f(BLOC) + " ) ) * " + f(ROCHE.m) + ";\n" +
      "float ktaRoM = step( 0.5, vKtaRoMur ), ktaRoB = step( " + f(BLOC / 2) + ", vMapUv.y );\n" +
      "ktaRoche( ktaRoU, vKtaEn, ktaRoM, ktaRoB, ktaEnA, ktaEnB, ktaRoC, ktaRoG );\n" +
      (!plat && _montre("calcite") ? _poserCalcite(sh, "ktaRoU", "ktaRoM", "ktaRoB") : "") + "diffuseColor.rgb *= ktaRoC;\n";
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>",
      "#include <common>\nvarying float vKtaRoMur;\n" + _GLSL)
      .replace("#include <map_fragment>", appel);
    if (plat) return;
    // 🩸 Une paroi vue en rasant (couloir étroit) serre son relief en travers : sans l'adoucir, elle prend l'air d'une
    // écorce, surtout la lampe à fond.
    sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_maps>",
      "ktaRoG *= clamp( 0.1 + 1.4 * abs( dot( normal, normalize( vViewPosition ) ) ), 0.2, 1.0 );\n" +
      "normal = normalize( tbn * vec3( -ktaRoG, 1.0 ) );");
  }

  // Voisin vu à travers le sol (vue3dNiveaux.js > _matEstompe, matériau sans lumière) : la même roche, sans relief.
  function _rocheEstompee(mat) {
    mat.onBeforeCompile = function (sh) {
      if (!_montre("roche")) return;
      _poserTaches(sh);
      sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", LIRE + "#include <map_fragment>");
      _enrichirRoche(sh, true);
    };
    mat.customProgramCacheKey = function () { return _montre("roche") ? "kta-enrichi-roche-voisin" : ""; };
  }

  // Altitude du niveau de la scène : les bancs sont ceux du sous-sol, ils ne bougent pas quand la scène change de niveau.
  function _suivreRoche() {
    const e = _e, r = e.enrichi && e.enrichi.roche, G = window.KtaGalerie;
    if (r) r.alt.value = G && typeof G.altitude === "function" ? G.altitude(0, e.niveau).dy : 0;
  }

  // Plage de motifs propre à un contour, tirée de son premier sommet `p` (m) : entière, le motif peint n'y verrait rien.
  function _plageRoche(p) {
    if (!_montre("roche")) return 0;
    let h = (Math.imul(Math.round(p[0] * 50), 73856093) ^ Math.imul(Math.round(p[1] * 50), 19349663)) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    return (h ^ (h >>> 13)) % PLAGES;
  }

  // Relevé du checkup : altitude (m) lue dans la colonne des bancs, octets sur la carte graphique, temps de dessin.
  function _etatRoche() {
    const r = _e.enrichi && _e.enrichi.roche;
    return r ? { altitude: r.alt.value, octets: Math.round((BANCS.px + GRAIN.px * GRAIN.px +
      PLANCHE.n * PLANCHE.l * PLANCHE.px * PLANCHE.px) * 4 * 4 / 3),
      ms: +r.ms.toFixed(1) } : null;
  }

  // Décalage de v (motifs) des blocs d'un pilier à bras : pierre détachée de son banc, ni joint ni silex.
  function _decalageBloc() { return _montre("roche") ? BLOC : 0; }

  Object.assign(V, { _decalageBloc, _enrichirRoche, _etatRoche, _grainPierre, _libererGrain, _libererRoche, _plageRoche,
    _rocheEstompee, _suivreRoche, _texDonnees });
})();
