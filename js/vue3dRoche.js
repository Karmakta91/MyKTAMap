/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dRoche.js — effet `roche` du rendu enrichi de la vue 3D (cran « Élevé » ; état : vue3dEnrichi.js) : piliers,
// fronts et masse non exploitée en calcaire exploité à la main. Bancs couchés et joints à l'altitude du monde, traces
// d'outil tirées une à une, fissures rares et longues, silex par endroits. Remplace le motif peint (_rocheBrute).
// ⚠️ contrat (décision produit) : rien de reconnaissable ne sort d'une texture répétée. Les deux textures d'ici ne
// portent que la colonne des bancs (une dimension, en hauteur) et un grain sans figure, lu déformé à deux échelles
// sans mesure commune ; tout ce qui a une forme (coup, fissure, silex) est tiré par le shader, case par case.
// ⚠️ contrat : du dessin seulement, et rien sans l'effet — ni texture, ni ligne de shader, ni clé de programme.
// 🩸 Tirages en entiers (ktaRoTire), jamais sin() : sur un téléphone, sin() d'un grand nombre donne des motifs cassés.
// 🩸 Coups et fissures sont en mètres le long de la face (coordonnées de texture d'un seul tenant : _faceBrisee et
// _pansFace ne découpent pas ces faces) ; bancs et taches, en coordonnées du monde.
// Partie de la vue 3D : espace partagé et contrats en tête de vue3d.js · Doc : docs/architecture/vue3d.md § Roche
// redessinée · Garde-fou : checkup-vue-3d.js § 65 (KTA_V3D_SEUL=roche).

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { LIRE, ROCHE, _aleaGraine, _champBoucle, _montre, _poserTaches } = V;
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  // Bancs : colonne de `haut` m sur `px` texels, épaisseurs `banc` m, joints de `joint` m de demi-largeur.
  // Grain : `px` texels, lu sur `pres` m et `loin` m. `bloc` : décalage de v (motifs) qui marque un bloc détaché.
  const BANCS = { haut: 12.8, px: 1024, banc: [0.24, 0.72], joint: [0.007, 0.02], graine: 613 };
  const GRAIN = { px: 256, loin: 1.37, pres: 0.41, eclats: 11, pente: 6, graine: 1789 };
  // `PLAGES` : motifs entre lesquels tirer l'origine d'un contour. 🩸 Pas plus : au-delà, un flottant ne porte plus le
  // dixième de millimètre dans la coordonnée de texture.
  const BLOC = 64, PLAGES = 500;

  // ── Textures ──────────────────────────────────────────────────────────────────────────────────────────

  function _textures() {
    const q = _e.enrichi;
    if (q.roche) return q.roche;
    const t0 = performance.now(), poser = function (img, l, h) {
      const t = new THREE.DataTexture(img, l, h);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
      t.needsUpdate = true;
      return t;
    };
    q.roche = { bancs: { value: poser(_colonne(), 1, BANCS.px) }, grain: { value: poser(_grain(), GRAIN.px, GRAIN.px) },
      alt: { value: 0 } };
    q.roche.grain.value.anisotropy = 2;
    q.roche.ms = performance.now() - t0;
    return q.roche;
  }

  function _libererRoche(q) {
    if (!q.roche) return;
    q.roche.bancs.value.dispose();
    q.roche.grain.value.dispose();
    q.roche = null;
  }

  // Colonne des bancs, de bas en haut : R teinte (froid et gris → chaud et clair), G dureté, B ombre des joints,
  // A pente de la paroi (½ = droite).
  function _colonne() {
    const n = BANCS.px, k = n / BANCS.haut, alea = _aleaGraine(BANCS.graine), img = new Uint8Array(n * 4);
    const tire = function (b) { return b[0] + alea() * (b[1] - b[0]); };
    const lits = [];
    for (let y = 0; y < BANCS.haut - BANCS.banc[0];) {
      lits.push({ y: y, j: tire(BANCS.joint), f: alea() < 0.3 ? 0.35 : 0.65 + 0.35 * alea(), t: alea(), d: alea(), g: alea() - 0.5 });
      y += tire(BANCS.banc);
    }
    const creux = new Float32Array(n), teinte = new Float32Array(n), dur = new Float32Array(n);
    lits.forEach(function (b, i) {
      const s = lits[(i + 1) % lits.length], fin = i + 1 < lits.length ? s.y : BANCS.haut;
      for (let p = Math.round(b.y * k); p < Math.round(fin * k); p++) {
        const r = (p + 0.5 - b.y * k) / ((fin - b.y) * k);
        teinte[p] = Math.max(0, Math.min(1, b.t + b.g * 0.5 * (r - 0.5)));
        dur[p] = b.d;
      }
      const c = b.y * k, L = b.j * k;
      for (let p = Math.floor(c - 5 * L); p <= c + 5 * L; p++) {
        const x = (p + 0.5 - c) / L, m = (p + n) % n;
        // Lèvre du dessus nette, dessous adouci : un joint ouvert laisse son ombre sous le banc du haut.
        creux[m] = Math.max(creux[m], b.f * Math.exp(x > 0 ? -x * x * 1.6 : -x * x * 0.4));
      }
    });
    for (let p = 0; p < n; p++) {
      const pente = (creux[(p + n - 1) % n] - creux[(p + 1) % n]) * 0.5;
      img[p * 4] = 255 * (teinte[(p + n - 1) % n] + 2 * teinte[p] + teinte[(p + 1) % n]) / 4;
      img[p * 4 + 1] = 255 * dur[p];
      img[p * 4 + 2] = 255 * creux[p];
      img[p * 4 + 3] = Math.max(0, Math.min(255, 127.5 + 127.5 * pente * 1.6));
    }
    return img;
  }

  // Grain de la pierre, sans figure : pierre éclatée (facettes) sous un bruit à trois échelles. R, G pente (½ = plat),
  // B hauteur, A pores et points clairs.
  function _grain() {
    const n = GRAIN.px, alea = _aleaGraine(GRAIN.graine), h = new Float32Array(n * n), img = new Uint8Array(n * n * 4);
    const a = _champBoucle(alea, 9, 9, n), b = _champBoucle(alea, 23, 23, n), c = _champBoucle(alea, 61, 61, n);
    const p = _champBoucle(alea, 83, 83, n);
    const g = GRAIN.eclats, pts = [], cote = n / g;
    for (let i = 0; i < g * g; i++) {
      pts.push([(i % g + alea()) * cote, ((i / g | 0) + alea()) * cote, (alea() - 0.5) * 0.032, (alea() - 0.5) * 0.032]);
    }
    for (let y = 0; y < n; y++) {
      const gy = y / cote | 0;
      for (let x = 0; x < n; x++) {
        const gx = x / cote | 0;
        let haut = -9;
        for (let v = gy - 1; v <= gy + 1; v++) {
          for (let u = gx - 1; u <= gx + 1; u++) {
            const q = pts[(v + g) % g * g + (u + g) % g];
            const dx = x - q[0] - (u < 0 ? -n : u >= g ? n : 0), dy = y - q[1] - (v < 0 ? -n : v >= g ? n : 0);
            haut = Math.max(haut, dx * q[2] + dy * q[3] - (dx * dx + dy * dy) * 0.0011);
          }
        }
        const i = y * n + x;
        h[i] = 0.75 * haut + 0.55 * a[i] + 0.3 * b[i] + 0.12 * c[i];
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

  // ── Shader ────────────────────────────────────────────────────────────────────────────────────────────

  const f = function (v) { return v.toFixed(4); };

  // ktaRoche : point `u` (m, le long de la face et en hauteur), `P` (repère de la scène), `mur` (1 paroi, 0 dessus),
  // `bloc` (1 : bloc détaché, sans joint ni silex), A et B : taches (ktaEnBruit) → `c` couleur, `g` pente (dh/du),
  // `luit` éclat (silex).
  const _GLSL = "uniform sampler2D ktaRoBancs;\nuniform sampler2D ktaRoGrain;\nuniform float ktaRoAlt;\n" +
    // Six tirages indépendants [0, 1] d'une case (entiers) : v & 65535 et v >> 16.
    "uvec3 ktaRoTire( ivec3 i ) {\n  uvec3 v = uvec3( i ) * 1664525u + 1013904223u;\n" +
    "  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;\n  v ^= v >> 16u;\n" +
    "  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;\n  return v;\n}\n" +
    "vec3 ktaRoBas( uvec3 v ) { return vec3( v & 65535u ) / 65535.0; }\n" +
    "vec3 ktaRoHaut( uvec3 v ) { return vec3( v >> 16u ) / 65535.0; }\n" +
    // Plages de coups : une au plus par case de C m, décalées d'un rang à l'autre, de place et de taille tirées ; dans
    // une plage, un outil (pic, aiguille ou lance), une orientation, un pas, une longueur ; chaque coup tire les siens
    // et ne sort pas de sa plage, il n'est jamais coupé.
    "void ktaRoCoups( vec2 u, float px, float force, inout vec2 g, inout float o ) {\n" +
    "  const vec2 C = vec2( 1.5, 1.25 );\n" +
    "  vec2 q = u / C;\n" +
    "  q.x += fract( floor( q.y ) * 0.618 );\n" +
    "  vec2 id = floor( q );\n" +
    "  uvec3 h = ktaRoTire( ivec3( id, 7 ) );\n" +
    "  vec3 a = ktaRoBas( h ), b = ktaRoHaut( h );\n" +
    "  vec2 T = C * ( 0.5 - 0.14 * fract( b.yz * 23.0 ) );\n" +
    "  vec2 p = ( q - id - 0.5 ) * C - ( C * 0.5 - T ) * ( 2.0 * fract( b.zx * 41.0 ) - 1.0 );\n" +
    "  bool lance = b.z > 0.68;\n" +
    "  float la = step( a.x, 0.84 );\n" +
    "  float an = lance ? 1.571 + ( a.y - 0.5 ) * 0.4 : ( b.z < 0.45 ? 0.92 : 2.25 ) + ( a.y - 0.5 ) * 0.6;\n" +
    "  vec2 d = vec2( cos( an ), sin( an ) ), n = vec2( -d.y, d.x );\n" +
    "  float S = lance ? mix( 0.07, 0.15, a.z ) : mix( 0.045, 0.105, a.z );\n" +
    "  la *= step( px, S );\n" +
    "  float L = lance ? mix( 0.35, 0.8, b.x ) : mix( 0.16, 0.42, b.x * b.x );\n" +
    "  float al = dot( p, d ), ac = dot( p, n ), k = floor( ac / S ), dec = fract( k * 0.7549 + b.y );\n" +
    "  float j = floor( al / L + dec );\n" +
    "  h = ktaRoTire( ivec3( int( k ), int( j ), int( h.x >> 8u ) ) );\n" +
    "  vec3 m = ktaRoBas( h ), w = ktaRoHaut( h );\n" +
    "  vec2 c = d * ( ( j + 0.5 - dec ) * L ) + n * ( ( k + 0.5 ) * S );\n" +
    "  float e = length( c / max( T - 0.5 * L * abs( d ) - 0.5 * S * abs( n ), vec2( 0.05 ) ) );\n" +
    "  la *= step( e, 1.0 - 0.45 * m.x * m.x ) * step( 0.14, m.y );\n" +
    "  float demi = L * 0.5 * mix( 0.4, 0.97, m.z );\n" +
    "  al -= ( j + 0.5 - dec ) * L + ( w.x - 0.5 ) * ( L - 2.0 * demi );\n" +
    "  float t = clamp( al / demi, -1.0, 1.0 );\n" +
    // Travers et place du coup : tout le jeu que sa largeur laisse dans son rang.
    "  float l = min( S * 0.3, 0.026 ) * mix( 0.6, 1.0, w.z ), jeu = S - 2.0 * l;\n" +
    "  float x = ac - ( k + 0.5 ) * S - jeu * ( ( w.y - 0.5 ) * 0.45 + ( fract( w.y * 37.0 ) - 0.5 ) * 0.55 * t );\n" +
    "  float R = max( l, px * 1.15 ), z = clamp( x / R, -1.0, 1.0 );\n" +
    // Un coup entre franc et s'éteint : creux au départ, effilé au bout ; ceux du bord de la plage, plus légers.
    "  float D = la * force * mix( 0.3, 1.05, w.z ) * smoothstep( -1.0, -0.8, t ) * ( 1.0 - smoothstep( -0.3, 1.0, t ) ) *\n" +
    "    ( 1.15 - 0.7 * e ) * l / R, v = 1.0 - z * z;\n" +
    "  g += n * ( 4.0 * D * z * v * l / R );\n" +
    "  o += D * v * v * l / R;\n" +
    "}\n" +
    // Fissure : une au plus par case de 3,9 m le long de la face, presque droite, du sol au ciel ou presque.
    "void ktaRoFissure( vec2 u, float px, float bruit, inout vec2 g, inout float o ) {\n" +
    "  float k = floor( u.x / 3.9 );\n" +
    "  uvec3 h = ktaRoTire( ivec3( int( k ), 5, 21 ) );\n" +
    "  vec3 a = ktaRoBas( h ), b = ktaRoHaut( h );\n" +
    "  float y = u.y - mix( 0.4, 2.1, b.z ), demi = mix( 0.7, 2.1, b.x );\n" +
    "  vec2 s = abs( fract( vec2( 0.47, 1.63 ) * y + b.xy ) - 0.5 );\n" +
    "  float x = u.x - ( k + 0.35 + 0.3 * a.y ) * 3.9 - ( a.z - 0.5 ) * 0.7 * y - 0.3 * s.x - 0.07 * s.y - 0.04 * bruit;\n" +
    "  float l = 0.0055 * step( a.x, 0.55 ) * sqrt( max( 0.0, 1.0 - abs( y ) / demi ) ), R = max( l, px * 1.15 );\n" +
    "  float z = clamp( x / R, -1.0, 1.0 );\n" +
    "  g.x += 2.2 * z * ( 1.0 - z * z ) * l / R;\n" +
    "  o += 2.2 * ( 1.0 - z * z ) * l / R;\n" +
    "}\n" +
    // Silex : rognons couchés sur quelques lits, là où `ou` le permet → 1 dans le silex ; `croute` : sa gangue claire.
    "float ktaRoSilex( float x, float y, float px, float ou, float bruit, inout vec2 g, out float croute ) {\n" +
    "  float k = floor( y / 1.7 );\n" +
    "  uvec3 h = ktaRoTire( ivec3( int( k ), 9, 33 ) );\n" +
    "  vec3 a = ktaRoBas( h ), b = ktaRoHaut( h );\n" +
    "  float dy = y - ( k + 0.2 + 0.6 * b.x ) * 1.7;\n" +
    "  float la = step( a.x, 0.5 ) * step( abs( dy ), 0.17 );\n" +
    "  float i = floor( x / 0.43 );\n" +
    "  h = ktaRoTire( ivec3( int( i ), int( k ), 34 ) );\n" +
    "  a = ktaRoBas( h ); b = ktaRoHaut( h );\n" +
    "  la *= step( a.x, ou * 0.7 );\n" +
    "  vec2 r = vec2( mix( 0.035, 0.18, b.x * b.x ), mix( 0.02, 0.06, b.y * b.y ) );\n" +
    "  vec2 p = vec2( x - ( i + 0.5 ) * 0.43 - ( a.y - 0.5 ) * ( 0.41 - 2.0 * r.x ), dy - ( a.z - 0.5 ) * 0.17 ) / r;\n" +
    "  float d = length( p ) + bruit, f = px / r.y + 0.05, s = la * ( 1.0 - smoothstep( 0.86 - f, 0.86 + f, d ) );\n" +
    "  croute = la * ( 1.0 - smoothstep( 1.02, 1.42, d ) ) - s;\n" +
    "  g = mix( g, g * 0.7 + p * 0.16, s );\n" +
    "  return s;\n" +
    "}\n" +
    "void ktaRoche( vec2 u, vec3 P, float mur, float bloc, vec4 A, vec4 B, out vec3 c, out vec2 g, out float luit ) {\n" +
    "  float px = max( length( dFdx( u ) ), length( dFdy( u ) ) );\n" +
    "  luit = 0.0;\n" +
    // Grain déformé par les taches : même à une période près, deux endroits ne se ressemblent pas.
    "  vec2 w = u + ( A.rb - 0.5 ) * 0.9;\n" +
    "  vec4 d1 = texture2D( ktaRoGrain, w / " + f(GRAIN.loin) + " );\n" +
    "  vec4 d2 = texture2D( ktaRoGrain, vec2( w.y, -w.x ) / " + f(GRAIN.pres) + " + 0.31 );\n" +
    "  float y = mix( P.y + ktaRoAlt, u.y * 1.7, bloc ) + ( A.a - 0.5 ) * 0.2 + ( B.b - 0.5 ) * 0.07 + ( d1.b - 0.5 ) * 0.025;\n" +
    "  vec4 t = mix( vec4( 0.5, 0.5, 0.0, 0.5 ), texture2D( ktaRoBancs, vec2( 0.5, y / " + f(BANCS.haut) + " ) ), mur );\n" +
    "  float net = ( 1.0 - bloc ) * ( 0.2 + 0.8 * smoothstep( 0.32, 0.62, B.r * 0.5 + A.g * 0.3 + d1.b * 0.2 ) );\n" +
    "  g = ( ( d1.rg - 0.5 ) * 1.1 + vec2( 0.5 - d2.g, d2.r - 0.5 ) * 0.6 ) * mix( 1.2, 0.65, t.g ) * ( 0.45 + B.g );\n" +
    "  g.y += ( t.a - 0.5 ) * 2.6 * net;\n" +
    "  float o = 0.0, s = 0.0, croute = 0.0;\n" +
    "  if ( mur > 0.5 && px < 0.1 ) {\n" +
    "    ktaRoCoups( u, px, 0.45 + 0.4 * t.g, g, o );\n" +
    "    if ( bloc < 0.5 ) {\n" +
    "      ktaRoFissure( u, px, d1.b, g, o );\n" +
    "      s = ktaRoSilex( u.x, y, px, smoothstep( 0.56, 0.8, A.r * 0.7 + B.a * 0.3 ), ( d1.b - 0.5 ) * 0.95 + ( d2.b - 0.5 ) * 0.3, g, croute );\n" +
    "    }\n" +
    "  }\n" +
    // Teinte : bancs, taches larges, rouille par endroits, creux plus sombres et arêtes plus claires.
    "  float T = 0.8 * ( t.r - 0.5 ) + ( A.b - 0.5 ) * 0.9 + ( B.a - 0.5 ) * 0.4;\n" +
    "  c = vec3( 0.322, 0.238, 0.108 ) * ( 1.0 + 0.36 * T ) * mix( vec3( 0.95, 1.0, 1.16 ), vec3( 1.04, 1.0, 0.86 ),\n" +
    "    clamp( 0.5 + 0.7 * ( t.r - 0.5 ) + 1.1 * ( A.g - 0.5 ), 0.0, 1.0 ) );\n" +
    "  c *= mix( vec3( 1.0 ), vec3( 1.04, 0.86, 0.6 ), 0.7 * mur * smoothstep( 0.6, 0.85, B.b * 0.6 + A.r * 0.4 ) );\n" +
    "  c *= ( 0.72 + 0.36 * d1.b + 0.2 * d2.b ) * ( 0.89 + 0.22 * d2.a );\n" +
    "  c *= ( 1.0 - 0.5 * t.b * net ) * ( 1.0 - 0.32 * min( o, 2.4 ) );\n" +
    "  c = mix( c * ( 1.0 + vec3( 0.26, 0.32, 0.5 ) * croute ), mix( vec3( 0.036, 0.034, 0.034 ), vec3( 0.12, 0.092, 0.062 ), smoothstep( 0.35, 0.75, d2.b * 0.6 + d2.a * 0.4 ) ), s );\n" +
    "  luit = s;\n" +
    "}\n";

  // Shader de la roche (vue3dEnrichi.js > _enrichirShader, qui a posé vKtaEn, ktaEnA et ktaEnB). `plat` : matériau sans
  // lumière (voisin vu à travers le sol : vue3dNiveaux.js > _matEstompe), la couleur seule.
  function _enrichirRoche(sh, plat) {
    const t = _textures();
    _suivreRoche();
    sh.uniforms.ktaRoBancs = t.bancs;
    sh.uniforms.ktaRoGrain = t.grain;
    sh.uniforms.ktaRoAlt = t.alt;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vKtaRoMur;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvKtaRoMur = 1.0 - abs( normal.y );");
    const appel = "vec3 ktaRoC;\nvec2 ktaRoG;\nfloat ktaRoL;\n" +
      "ktaRoche( vec2( vMapUv.x, mod( vMapUv.y, " + f(BLOC) + " ) ) * " + f(ROCHE.m) + ", vKtaEn, step( 0.5, vKtaRoMur ), " +
      "step( " + f(BLOC / 2) + ", vMapUv.y ), ktaEnA, ktaEnB, ktaRoC, ktaRoG, ktaRoL );\ndiffuseColor.rgb *= ktaRoC;\n";
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vKtaRoMur;\n" + _GLSL)
      .replace("#include <map_fragment>", appel);
    if (plat) return;
    // 🩸 Une paroi vue en rasant (couloir étroit) serre son relief en travers : sans l'adoucir, elle prend l'air d'une
    // écorce, surtout la lampe à fond.
    sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_maps>",
      "ktaRoG *= mix( 0.3, 1.0, smoothstep( 0.05, 0.6, abs( dot( normal, normalize( vViewPosition ) ) ) ) );\n" +
      "normal = normalize( tbn * vec3( -ktaRoG, 1.0 ) );")
      // Le silex est lisse : éclat de la lampe, à la lumière qu'il reçoit (comme le film d'eau : vue3dHumide.js).
      .replace("#include <opaque_fragment>", "if ( ktaRoL > 0.02 ) {\n" +
        "  float ktaRoV = clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );\n" +
        "  outgoingLight += ktaRoL * 0.16 * pow( ktaRoV, 60.0 ) * reflectedLight.directDiffuse /\n" +
        "    max( diffuseColor.rgb, vec3( 0.02 ) );\n}\n#include <opaque_fragment>");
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
    return r ? { altitude: r.alt.value, octets: Math.round((BANCS.px + GRAIN.px * GRAIN.px) * 4 * 4 / 3),
      ms: +r.ms.toFixed(1) } : null;
  }

  // Décalage de v (motifs) des blocs d'un pilier à bras : pierre détachée de son banc, ni joint ni silex.
  function _decalageBloc() { return _montre("roche") ? BLOC : 0; }

  Object.assign(V, { _decalageBloc, _enrichirRoche, _etatRoche, _libererRoche, _plageRoche, _rocheEstompee, _suivreRoche });
})();
