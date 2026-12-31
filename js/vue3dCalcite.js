/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dCalcite.js — effet `calcite` du rendu enrichi de la vue 3D (crans « Élevé » et « Ultra » ; état :
// vue3dEnrichi.js) : par endroits, une coulée de calcite descend du ciel sur la roche, avec sa traînée humide. Posée par
// la roche redessinée (vue3dRoche.js > _enrichirRoche) : sans l'effet `roche`, rien.
// ⚠️ contrat (décision produit) : mate (ni éclat, ni film brillant), rare, jamais régulière. Une case sur `COULEES.rare`
// environ, et seulement là où une tache large (17 m) le permet ; chaque case tire sa tuile, son miroir et ses tailles.
// ⚠️ contrat (décision batterie) : une seule lecture de texture en plus ; les formes se dessinent dans la planche.
// ⚠️ contrat : ni dessus d'une masse, ni bloc de pilier à bras ; dessin seulement, comme la roche.
// Partie de la vue 3D : espace partagé et contrats en tête de vue3d.js · Doc : docs/architecture/vue3d.md § Calcite et
// traînées humides · Garde-fou : checkup-vue-3d.js § 74 (KTA_V3D_SEUL=calcite).

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { _aleaGraine, _champBoucle, _texDonnees } = V;
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  // Planche : `n` tuiles de `px` × `py` texels, une par case de `larg` × `haut` m, comptée depuis le ciel. `rare` : une
  // case sur … porte une coulée. `pente` : pente d'un texel à fond, `epais` : la calcite la plus épaisse (m).
  // `teinte` et `ocre` (linéaires) : épaisse, à peine plus claire que la pierre ; mince, tachée d'ocre.
  const COULEES = { n: 8, px: 160, py: 320, larg: 2.2, haut: 2.8, rare: 2, pente: 1.2, epais: 0.034,
    teinte: [0.435, 0.342, 0.17], ocre: [0.37, 0.243, 0.087], graine: 7411 };

  // R, G pente (½ = plat), B épaisseur de calcite, A humidité. Le bord d'une tuile est neutre, sauf en haut : la coulée
  // sort du ciel. Un voile qui s'élargit en descendant, strié de haut en bas, aux bords fondus et au bout effrangé.
  // 🩸 Jamais de filets séparés au bout rond : à la lampe, on y voit de la cire.
  function _dessinCoulees() {
    const m = COULEES.px, l = COULEES.py, L = COULEES.n * m, img = new Uint8Array(L * l * 4);
    const alea = _aleaGraine(COULEES.graine), tx = COULEES.larg / m, ty = COULEES.haut / l;
    const doux = function (a, b, v) { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    // Voiles d'une tuile : [centre (m), demi-largeur au ciel, longueur, épaisseur].
    const voiles = [[[-0.05, 0.42, 2.5, 1]], [[-0.1, 0.17, 2.7, 0.95], [0.42, 0.1, 1.5, 0.6]],
      [[0.25, 0.26, 1.5, 0.8], [-0.35, 0.12, 2.1, 0.65]], [[0, 0.5, 1.3, 0.62]],
      [[0.3, 0.13, 2.2, 0.85]], [[-0.3, 0.3, 2, 0.9], [0.35, 0.22, 1.2, 0.7]],
      [[0.1, 0.22, 1, 0.7], [-0.42, 0.09, 1.7, 0.75]], [[-0.15, 0.34, 1.8, 0.85], [0.5, 0.08, 2.4, 0.55]]];
    voiles.forEach(function (li, k) {
      // Champs hauts et étroits : une strie garde sa place d'un bout à l'autre de la coulée.
      const large = _champBoucle(alea, 11, 3, m), fin = _champBoucle(alea, 31, 3, m), serre = _champBoucle(alea, 83, 5, m);
      const flanc = _champBoucle(alea, 5, 4, m), flou = _champBoucle(alea, 9, 7, m), taches = _champBoucle(alea, 23, 29, m);
      const h = new Float32Array(m * l), eau = new Float32Array(m * l);
      for (let j = 0; j < l; j++) {
        const y = (j + 0.5) * ty, bas = Math.trunc(j * m / l) * m;   // m sous le ciel
        for (let i = 0; i < m; i++) {
          const p = j * m + i, b = bas + i, b2 = (j % m) * m + i;
          const x = (i + 0.5 - m / 2) * tx + (flou[b] - 0.5) * 0.2 * Math.min(1, y);
          let s = 0, w = 0;
          for (let q = 0; q < li.length; q++) {
            const g = li[q], X = Math.abs(x - g[0]), W = g[1] * (0.75 + 0.55 * y / g[2]) + 0.8 * (flanc[b] - 0.5) * g[1];
            const long = g[2] * (0.5 + 0.4 * large[b] + 0.4 * fin[b]) * (1 - 0.35 * Math.min(1, X / W));
            const bord = doux(0, 0.1 + 0.4 * g[1], W - X), fond = 1 - doux(long * 0.55, long, y + 0.12 * (serre[b] - 0.5));
            s = Math.max(s, g[3] * bord * fond * (0.5 + 0.36 * large[b] + 0.4 * fin[b] + 0.22 * (serre[b] - 0.5)));
            w = Math.max(w, doux(0, 0.2, W + 0.1 - X) * (1 - doux(g[2] * 0.7, g[2], y)) *
              doux(0.25, 0.75, 0.6 * fin[b] + 0.5 * large[b]));
          }
          // Gours : petites marches couchées, à peine lisibles, là où la calcite est épaisse.
          s += 0.03 * doux(0.55, 0.9, s) * doux(0.45, 0.7, taches[b2]) * Math.sin(y * 74 + 11 * flou[b2] + 5 * taches[b2]) + 0.12 * s * (taches[b2] - 0.5);
          const cote = doux(0, 0.14, Math.min(i, m - 1 - i) * tx) * doux(0, 0.3, COULEES.haut - 0.05 - y);
          h[p] = Math.max(0, s) * cote; eau[p] = w * cote;
        }
      }
      for (let j = 0; j < l; j++) {
        for (let i = 0; i < m; i++) {
          const p = j * m + i, o = (j * L + k * m + i) * 4;
          const dx = (h[j * m + Math.min(m - 1, i + 1)] - h[j * m + Math.max(0, i - 1)]) / (2 * tx) * COULEES.epais;
          const dy = (h[Math.max(0, j - 1) * m + i] - h[Math.min(l - 1, j + 1) * m + i]) / (2 * ty) * COULEES.epais;
          img[o] = Math.max(0, Math.min(255, 127.5 + 127.5 * dx / COULEES.pente));
          img[o + 1] = Math.max(0, Math.min(255, 127.5 + 127.5 * dy / COULEES.pente));
          img[o + 2] = 255 * Math.min(1, h[p]);
          img[o + 3] = 255 * Math.min(1, eau[p]);
        }
      }
    });
    return img;
  }

  function _texCoulees() {
    const q = _e.enrichi;
    if (!q.calcite) {
      const t0 = performance.now();
      q.calcite = { value: _texDonnees("coulees", _dessinCoulees, COULEES.n * COULEES.px, COULEES.py) };
      q.calcite.value.anisotropy = 2;
      q.calcite.ms = performance.now() - t0;
    }
    return q.calcite;
  }

  function _libererCalcite(q) {
    if (!q.calcite) return;
    q.calcite.value.dispose();
    q.calcite = null;
  }

  const f = function (v) { return v.toFixed(4); };

  // Lignes posées dans le shader de la roche, après ktaRoche : couleur `ktaRoC` et pente `ktaRoG` y sont complétées.
  // `u` : point le long de la face (m, plage du contour comprise) ; `mur`, `bloc` : ceux de ktaRoche.
  function _poserCalcite(sh, u, mur, bloc) {
    sh.uniforms.ktaCaTex = _texCoulees();
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D ktaCaTex;");
    return "{\n  float y = ktaEnPlafond - vKtaEn.y, x = " + u + ".x * " + f(1 / COULEES.larg) + " + ( ktaEnB.g - 0.5 ) * 0.09 * y;\n" +
      "  float col = floor( x );\n" +
      "  float a = fract( col * 0.1031 );\n  a *= a + 33.33;\n  a *= a + a;\n" +
      "  vec3 h = fract( a * vec3( 1.0, 5.33, 11.7 ) );\n" +
      // Tailles et place tirées par case : la même tuile ne se reconnaît pas ; sa marge laisse la couture neutre.
      "  float sens = h.y > 0.5 ? 1.0 : -1.0, large = mix( 1.0, 1.6, h.z );\n" +
      "  vec2 q = vec2( ( fract( x ) - 0.5 + ( h.y - 0.5 ) * 0.3 * ( large - 1.0 ) ) * sens * large, y * " + f(1 / COULEES.haut) + " * mix( 0.8, 1.3, fract( h.y * 7.1 ) ) );\n" +
      "  float dans = step( abs( q.x ), 0.499 ) * step( 0.0, q.y ) * step( q.y, 0.995 ) * " + mur + " * ( 1.0 - " + bloc + " );\n" +
      "  dans *= step( h.x, " + f(1 / COULEES.rare) + " );\n" +
      // Deux cases voisines n'ont jamais la même tuile.
      "  float tuile = 2.0 * floor( h.z * " + f(COULEES.n / 2 - 0.001) + " ) + mod( col, 2.0 );\n" +
      "  vec4 F = texture2D( ktaCaTex, vec2( ( clamp( q.x, -0.495, 0.495 ) + 0.5 + tuile ) * " +
      f(1 / COULEES.n) + ", clamp( q.y, 0.004, 0.996 ) ) );\n" +
      // Zone : là où la tache large est basse, la coulée s'amincit jusqu'à disparaître.
      "  float zone = smoothstep( 0.3, 0.52, ktaEnA.g );\n" +
      "  float cal = dans * smoothstep( 0.05, 0.6, F.b - 0.6 * ( 1.0 - zone ) );\n" +
      "  float eau = dans * F.a * smoothstep( 0.0, 0.5, zone );\n" +
      "  ktaRoC *= mix( vec3( 1.0 ), vec3( 0.6, 0.6, 0.62 ), eau * ( 0.55 + 0.6 * ktaEnB.b ) );\n" +
      "  vec3 blanc = mix( vec3( " + COULEES.ocre.map(f).join(", ") + " ), vec3( " + COULEES.teinte.map(f).join(", ") +
      " ), smoothstep( 0.2, 0.7, F.b + ( ktaEnB.a - 0.5 ) * 0.5 ) ) * ( 0.7 + 0.35 * F.b );\n" +
      "  ktaRoC = mix( ktaRoC, mix( blanc, ktaRoC, 0.35 ), cal );\n" +
      "  ktaRoG = mix( ktaRoG, ktaRoG * 0.5, cal ) + ( F.rg - 0.5 ) * vec2( sens, 1.0 ) * " + f(2 * COULEES.pente) + " * dans * smoothstep( 0.0, 0.2, cal );\n}\n";
  }

  // Relevé du checkup : octets sur la carte graphique, temps de dessin de la planche.
  function _etatCalcite() {
    const c = _e.enrichi && _e.enrichi.calcite;
    return c ? { octets: Math.round(COULEES.n * COULEES.px * COULEES.py * 4 * 4 / 3), ms: +c.ms.toFixed(1) } : null;
  }

  Object.assign(V, { _etatCalcite, _libererCalcite, _poserCalcite });
})();
