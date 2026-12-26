/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dHumide.js — deux effets du rendu enrichi de la vue 3D (cran « Élevé » ; état : vue3dEnrichi.js) : `eau` (surface
// qui réfléchit la roche éclairée en rasant, rive fondue, teinte selon la profondeur traversée) et `mouille` (roche
// et sol plus sombres et brillants le long de l'eau, quelques zones humides ailleurs).
// ⚠️ contrat : du dessin seulement, et rien sans le rendu enrichi — ni texture, ni ligne de shader, ni clé.
// ⚠️ contrat (décision produit) : aucun second rendu de la scène. La roche reflétée est calculée dans le shader de
// l'eau à partir de la carte d'humidité (distance à la paroi la plus proche) et de la lampe ; elle ne montre que des
// parois droites et le plafond, jamais un objet.
// 🩸 Une seule lampe se reflète : la frontale (1re lumière à cône). La lumière renvoyée, ponctuelle, y poserait une
// tache rose.
// Partie de la vue 3D : espace partagé et contrats en tête de vue3d.js · Doc : docs/architecture/vue3d.md § Eau et
// roche mouillée · Garde-fou : checkup-vue-3d.js § 64 (KTA_V3D_SEUL=eau-enrichie).

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { HOULE, _centreScene, _eauxDuNiveau, _montre, _paroisDans, _texBruit } = V;
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  // Part de la lumière que la surface renvoie au plus, à plat (l'eau réelle tend vers 1).
  const REFLET = 0.6;

  // Carte d'humidité : carré de `px` texels sur `cote` m (vue d'édition : `coteHaut`), qui suit la vue par pas de
  // `pas` × son côté. Portées codées sur 8 bits : `rive` m autour du bord de l'eau, `paroi` m, `y` m autour du sol.
  const CARTE = { px: 256, cote: 48, coteHaut: 144, pas: 0.125, rive: 2, paroi: 4, y: 2.55 };

  // ── Carte d'humidité ──────────────────────────────────────────────────────────────────────────────────

  function _uniformes() {
    const q = _e.enrichi;
    return q.humide || (q.humide = { carte: { value: null }, cadre: { value: new THREE.Vector4(0, 0, CARTE.cote, 0) },
      ciel: { value: _e.hauteur }, sous: { value: 0 }, vus: null, etapes: null, ms: 0, faites: 0 });
  }

  // Avant chaque image (_suivreEnrichi) : carte refaite quand la scène change (e.vus), qu'on passe d'une vue à l'autre
  // ou qu'on s'éloigne de son centre — en marchant, une étape par image : l'ancienne couvre encore l'endroit. Au
  // repos, rien : aucune image n'est demandée pour elle.
  function _suivreHumide() {
    const e = _e;
    if (!e.vus || !(_montre("eau") || _montre("mouille"))) return;
    const h = _uniformes(), c = _centreScene(), k = h.cadre.value;
    const cote = e.vue === "plongee" ? CARTE.coteHaut : CARTE.cote;
    h.ciel.value = e.hauteur;
    h.sous.value = e.sousEau ? 1 : 0;
    const loin = Math.max(Math.abs(c.x - k.x), Math.abs(c.z - k.y)), neuve = h.vus !== e.vus || k.z !== cote;
    if (!neuve && !h.etapes && loin < cote * CARTE.pas) return;
    const t0 = performance.now();
    if (neuve || loin > cote * CARTE.pas * 2 || !h.etapes) h.etapes = _etapesCarte(h, c, cote);
    h.vus = e.vus;
    do { h.etapes.shift()(); } while (h.etapes.length && (neuve || loin > cote * CARTE.pas * 2));
    if (!h.etapes.length) { h.etapes = null; h.faites++; }
    h.ms = Math.max(neuve ? 0 : h.ms, performance.now() - t0);
  }

  // Étapes de la carte centrée en `c` (m) ; la dernière la pose, avec son cadre. R : distance signée au bord de l'eau
  // (< 0 dedans) ; V : distance à la paroi la plus proche ; B : hauteur de cette eau. Lue par _LIRE ; loin de tout, un
  // texel vaut « au sec, aucune paroi ».
  function _etapesCarte(h, c, cote) {
    const n = CARTE.px, pas = cote / n, cx = Math.round(c.x / pas) * pas, cz = Math.round(c.z / pas) * pas;
    const x0 = cx - cote / 2, z0 = cz - cote / 2, img = new Uint8Array(n * n * 4);
    const rive = new Float32Array(n * n).fill(CARTE.rive), paroi = new Float32Array(n * n).fill(CARTE.paroi);
    const niveau = new Float32Array(n * n), dedans = new Uint8Array(n * n);
    const l = [function () {
      _eauxDuNiveau().forEach(function (w) { _tracerEau(w, x0, z0, pas, rive, niveau, dedans); });
    }];
    if (_montre("eau")) {
      l.push(function () { _tracerParois(paroi, x0, z0, pas); }, function () { _propager(paroi, pas, 1); },
        function () { _propager(paroi, pas, -1); });
    }
    l.push(function () {
      for (let i = 0; i < n * n; i++) {   // valeurs bornées par construction ; Uint8Array tronque
        img[i * 4] = 127.5 + 127.5 * (dedans[i] ? -rive[i] : rive[i]) / CARTE.rive + 0.5;
        img[i * 4 + 1] = 255 * paroi[i] / CARTE.paroi + 0.5;
        img[i * 4 + 2] = Math.max(0, Math.min(255, 127.5 + 127.5 * niveau[i] / CARTE.y + 0.5));
        img[i * 4 + 3] = 255;
      }
      h.cadre.value.set(cx, cz, cote, cote === CARTE.coteHaut ? 1 : 0);
      let t = h.carte.value;
      if (t) { t.image.data = img; t.needsUpdate = true; return; }
      t = h.carte.value = new THREE.DataTexture(img, n, n);
      t.magFilter = t.minFilter = THREE.LinearFilter;
      t.needsUpdate = true;
    });
    return l;
  }

  // fn(texel, x, z) sur chaque texel dont le centre est dans le contour `r` (m).
  function _remplir(r, x0, z0, pas, fn) {
    const n = CARTE.px, borne = function (v) { return Math.max(0, Math.min(n, v)); };
    let xa = Infinity, xb = -Infinity, za = Infinity, zb = -Infinity;
    for (let i = 0; i < r.length; i++) {
      xa = Math.min(xa, r[i][0]); xb = Math.max(xb, r[i][0]); za = Math.min(za, r[i][1]); zb = Math.max(zb, r[i][1]);
    }
    if (xb < x0 || xa > x0 + n * pas) return;
    for (let j = borne(Math.floor((za - z0) / pas)); j < borne(Math.ceil((zb - z0) / pas)); j++) {
      const z = z0 + (j + 0.5) * pas, cx = [];
      for (let i = 0; i < r.length; i++) {
        const a = r[i], b = r[(i + 1) % r.length];
        if ((a[1] > z) !== (b[1] > z)) cx.push(a[0] + (z - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
      }
      cx.sort(function (a, b) { return a - b; });
      for (let q = 0; q + 1 < cx.length; q += 2) {
        const i1 = borne(Math.ceil((cx[q + 1] - x0) / pas - 0.5));
        for (let i = borne(Math.ceil((cx[q] - x0) / pas - 0.5)); i < i1; i++) fn(j * n + i, x0 + (i + 0.5) * pas, z);
      }
    }
  }

  // Eau `w` ({ ring, y } : vue3dEau.js > _eauxDuNiveau) dans la carte : distance à son bord, intérieur, hauteur.
  function _tracerEau(w, x0, z0, pas, rive, niveau, dedans) {
    const n = CARTE.px, R = CARTE.rive, r = w.ring, borne = function (v) { return Math.max(0, Math.min(n, v)); };
    const plat = typeof w.y === "number";
    _remplir(r, x0, z0, pas, function (k, x, z) { dedans[k] = 1; niveau[k] = plat ? w.y : w.y(x, z); });
    for (let s = 0; s < r.length; s++) {
      const a = r[s], b = r[(s + 1) % r.length], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
      const i1 = borne(Math.ceil((Math.max(a[0], b[0]) + R - x0) / pas));
      const j1 = borne(Math.ceil((Math.max(a[1], b[1]) + R - z0) / pas));
      for (let j = borne(Math.floor((Math.min(a[1], b[1]) - R - z0) / pas)); j < j1; j++) {
        const pz = z0 + (j + 0.5) * pas - a[1];
        for (let i = borne(Math.floor((Math.min(a[0], b[0]) - R - x0) / pas)); i < i1; i++) {
          const px = x0 + (i + 0.5) * pas - a[0], k = j * n + i;
          const t = Math.max(0, Math.min(1, (px * dx + pz * dz) / l2)), d = Math.hypot(px - t * dx, pz - t * dz);
          if (d >= rive[k]) continue;
          rive[k] = d;
          if (!dedans[k]) niveau[k] = plat ? w.y : w.y(a[0] + t * dx, a[1] + t * dz);
        }
      }
    }
  }

  // Distance (m) au bord des parois, dans `d` : exacte autour d'elles, nulle dans une structure. Une paroi de tube,
  // sans intérieur, est épaissie d'un demi-texel : un rayon passerait entre deux texels.
  function _tracerParois(d, x0, z0, pas) {
    const n = CARTE.px, cote = n * pas;
    const tracer = function (xa, za, xb, zb, epais) {
      const dx = (xb - xa) / pas, dz = (zb - za) / pas, l = Math.hypot(dx, dz), m = Math.max(1, Math.ceil(l / 0.8));
      const ax = (xa - x0) / pas - 0.5, az = (za - z0) / pas - 0.5;   // en texels, depuis le centre du premier
      let i0 = -9, j0 = -9;
      for (let k = 0; k <= m; k++) {
        const i = Math.round(ax + dx * k / m), j = Math.round(az + dz * k / m);
        if ((i === i0 && j === j0) || i < -1 || j < -1 || i > n || j > n) continue;
        i0 = i; j0 = j;
        for (let q = 0; q < 9; q++) {
          const u = i - 1 + q % 3, v = j - 1 + (q / 3 | 0);
          if (u < 0 || v < 0 || u >= n || v >= n) continue;
          const t = Math.max(0, Math.min(1, ((u - ax) * dx + (v - az) * dz) / (l * l || 1))), p = v * n + u;
          const ex = u - ax - t * dx, ez = v - az - t * dz;
          const h = pas * Math.max(0, Math.sqrt(ex * ex + ez * ez) - epais);
          if (h < d[p]) d[p] = h;
        }
      }
    };
    const contours = [];
    _paroisDans(x0, z0, x0 + cote, z0 + cote, { contours: contours }).forEach(function (s) {
      tracer(s[0], s[1], s[2], s[3], 0.5);
    });
    contours.forEach(function (r) {
      for (let i = 0; i < r.length; i++) { const b = r[(i + 1) % r.length]; tracer(r[i][0], r[i][1], b[0], b[1], 0); }
    });
    contours.forEach(function (r) { _remplir(r, x0, z0, pas, function (p) { d[p] = 0; }); });
  }

  // Cette distance propagée aux autres texels, dans un sens (1) puis dans l'autre (−1).
  function _propager(d, pas, sens) {
    const n = CARTE.px, fin = n * n, D = pas * 1.36;
    for (let q = 0; q < fin; q++) {
      const p = sens > 0 ? q : fin - 1 - q, i = p % n, h = p - sens * n;
      const av = sens > 0 ? i > 0 : i < n - 1, ap = sens > 0 ? i < n - 1 : i > 0;
      let v = d[p];
      if (av) v = Math.min(v, d[p - sens] + pas);
      if (h >= 0 && h < fin) {
        v = Math.min(v, d[h] + pas);
        if (av) v = Math.min(v, d[h - sens] + D);
        if (ap) v = Math.min(v, d[h + sens] + D);
      }
      d[p] = v;
    }
  }

  function _libererHumide(q) {
    if (!q.humide) return;
    if (q.humide.carte.value) q.humide.carte.value.dispose();
    q.humide = null;
  }

  // ── Shaders ───────────────────────────────────────────────────────────────────────────────────────────

  // Déclarations communes. ktaHuLire( xz ) → ( distance signée au bord de l'eau, distance à la paroi, hauteur de
  // l'eau, 1 dans la carte et 0 à son bord ).
  const _LIRE = "uniform sampler2D ktaHuCarte;\nuniform vec4 ktaHuCadre;\nuniform float ktaHuSous;\n" +
    "vec4 ktaHuLire( vec2 p ) {\n  vec2 u = ( p - ktaHuCadre.xy ) / ktaHuCadre.z;\n" +
    "  vec4 t = texture2D( ktaHuCarte, u + 0.5 );\n  vec2 b = abs( u );\n" +
    "  return vec4( ( t.r - 0.5 ) * " + (2 * CARTE.rive).toFixed(1) + ", t.g * " + CARTE.paroi.toFixed(1) +
    ", ( t.b - 0.5 ) * " + (2 * CARTE.y).toFixed(2) + ", 1.0 - smoothstep( 0.42, 0.49, max( b.x, b.y ) ) );\n}\n";

  function _brancher(sh) {
    const h = _uniformes();
    if (!h.carte.value) { h.vus = null; _suivreHumide(); }
    sh.uniforms.ktaHuCarte = h.carte;
    sh.uniforms.ktaHuCadre = h.cadre;
    sh.uniforms.ktaHuSous = h.sous;
    sh.uniforms.ktaHuCiel = h.ciel;
  }

  // Roche mouillée d'un matériau de genre « sol », « roche », « macon » ou « masse » (vue3dEnrichi.js >
  // _enrichirShader, qui a posé vKtaEn, ktaEnA et ktaEnB) → les lignes à ajouter à sa teinte. Mouillée : à moins de
  // 0,15 à 1,1 m du bord de l'eau et de 0,1 à 0,85 m au-dessus d'elle selon le bruit ; ailleurs, par endroits. Un film
  // d'eau brille (éclat étroit de la lampe, plus en rasant) ; sous l'eau, la pierre est sombre et ne brille pas.
  // ⚠️ contrat (décision produit) : une roche sèche reste mate.
  function _mouiller(sh, genre) {
    const mur = genre === "roche" || genre === "macon";
    _brancher(sh);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + _LIRE +
      "float ktaHuFilm = 0.0;")
      .replace("#include <opaque_fragment>", "if ( ktaHuFilm > 0.02 ) {\n" +
        "  vec3 ktaHuV = normalize( vViewPosition );\n  float ktaHuC = clamp( dot( normal, ktaHuV ), 0.0, 1.0 );\n" +
        // Lumière reçue par le point, carte du faisceau comprise : la clarté diffuse rapportée à sa couleur.
        "  vec3 ktaHuL = reflectedLight.directDiffuse / max( diffuseColor.rgb, vec3( 0.02 ) );\n" +
        "  float ktaHuR = 1.0 - ktaHuC;\n  ktaHuR *= ktaHuR;\n" +
        "  outgoingLight += ktaHuFilm * ktaHuL * ( " + (mur ? "0.20 * pow( ktaHuC, 40.0 )"
          : "0.16 * pow( ktaHuC, 110.0 )") + " + 0.09 * ktaHuR * ktaHuR );\n}\n" +
        "#include <opaque_fragment>");
    return "vec4 ktaHu = ktaHuLire( vKtaEn.xz );\nfloat ktaHuH = vKtaEn.y - ktaHu.z;\n" +
      "float ktaHuN = ktaEnB.g * 0.7 + ktaEnA.r * 0.3;\nfloat ktaHuL1 = 0.12 + 1.15 * ktaHuN * ktaHuN;\n" +
      "float ktaHuL2 = 0.08 + 1.1 * ktaEnB.a * ktaEnB.a;\n" +
      "float ktaHuW = ( 1.0 - smoothstep( 0.45 * ktaHuL1, ktaHuL1, ktaHu.x ) ) * ktaHu.w *\n" +
      "  ( 1.0 - smoothstep( 0.5 * ktaHuL2, ktaHuL2, ktaHuH ) ) * smoothstep( -2.6, -2.3, ktaHuH ) *\n" +
      "  ( 1.0 - 0.45 * ktaHuCadre.w );\n" +
      (mur ? "float ktaHuA = smoothstep( 0.42, 0.72, ktaEnB.r ) * smoothstep( -0.6, -0.1, vKtaEn.y ) *\n" +
        "  ( 1.0 - smoothstep( 0.1, 0.35 + 0.75 * ktaEnB.b, vKtaEn.y ) );\n" +
        (_montre("textures") ? "" : "diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.50, 0.53, 0.52 ), ktaHuA );\n") +
        "diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.50, 0.51, 0.52 ), ktaHuW * ( 1.0 - 0.7 * ktaHuA ) );\n"
        // Vue d'édition : pas de plages sur le sol, elles y feraient des taches sur le plan.
        : "float ktaHuA = smoothstep( 0.62, 0.86, ktaEnA.g * 0.7 + ktaEnB.r * 0.3 ) * ( 1.0 - ktaHuCadre.w );\n" +
        "diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.50, 0.51, 0.52 ), max( ktaHuW, 0.8 * ktaHuA ) );\n") +
      "ktaHuFilm = max( ktaHuW * smoothstep( -0.06, -0.01, ktaHuH ), " + (mur ? "0.6" : "0.7") +
      " * ktaHuA ) * ( 1.0 - ktaHuSous );\n";
  }

  function _cleEauEnrichie() { return _montre("eau") ? "-kta-enrichi-eau" : ""; }

  // Roche vue dans l'eau depuis le point `p`, dans la direction `r` (repère de la scène) : le rayon avance d'une
  // distance à la paroi à l'autre, s'arrête à une paroi ou au plafond, et reçoit là la lampe, comme la vraie roche.
  const _REFLET = _LIRE + "uniform float ktaHuCiel;\nuniform sampler2D ktaEnBruit;\n" +
    "vec3 ktaHuReflet( vec3 p, vec3 r, float loin, float pres ) {\n  float c = max( length( r.xz ), 0.001 );\n" +
    "  vec2 d = r.xz / c;\n  float haut = max( 0.0, ktaHuCiel - p.y ) / max( r.y, 0.01 ) * c;\n" +
    "  float t = 0.05, w = pres, a0 = 0.0, w0 = pres;\n" +
    "  for ( int i = 0; i < 7; i++ ) {\n    w = ktaHuLire( p.xz + d * t ).y;\n" +
    "    if ( w < 0.05 ) { t = min( t, a0 + w0 ); break; }\n    if ( t > haut ) break;\n" +
    "    a0 = t; w0 = w;\n    t += max( w * 0.94, 0.14 );\n  }\n" +
    "  bool ciel = t > haut;\n  t = min( t, haut );\n  vec3 q = p + r * ( t / c );\n" +
    "  float s = loin + t / c;\n  vec3 k = vec3( 0.0 );\n" +
    "#if NUM_SPOT_LIGHTS > 0\n  IncidentLight l;\n" +
    "  getSpotLightInfo( spotLights[ 0 ], ( viewMatrix * vec4( q, 1.0 ) ).xyz, l );\n" +
    "  float a = smoothstep( spotLights[ 0 ].coneCos, 1.0, dot( l.direction, spotLights[ 0 ].direction ) );\n" +
    "  k = l.color * ( 0.35 + 0.65 * a * a ) * ( ciel ? 0.35 : 0.85 );\n#endif\n" +
    "  k += ambientLightColor;\n" +
    "  float g = texture2D( ktaEnBruit, vec2( q.x + q.z, q.y * 1.7 + q.x * 0.3 ) / 4.1 ).g;\n" +
    "  k *= vec3( 0.36, 0.265, 0.10 ) * ( 0.55 + 0.9 * g ) * RECIPROCAL_PI;\n" +
    "#ifdef USE_FOG\n  k *= 1.0 - smoothstep( fogNear, fogFar, s );\n#endif\n  return k;\n}\n";

  // Surface d'une eau (vue3dEau.js > _matSurface, onBeforeCompile ; `nappe` : eau sans profondeur, _matNappe). Vue du
  // dessus à hauteur d'yeux : Fresnel sur la roche reflétée, corps de l'eau plus opaque quand la lumière en traverse
  // davantage, rive fondue. Dessous, ou en vue d'édition : le calcul d'origine, rive fondue en plus.
  function _enrichirEau(sh, nappe) {
    if (!_montre("eau")) return;
    _brancher(sh);
    sh.uniforms.ktaEnBruit = { value: _texBruit() };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vKtaHuP;\n" +
      "varying float vKtaHuY;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n" +
        "vKtaHuP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\nvKtaHuY = vKtaHuP.y - transformed.y;");
    let f = sh.fragmentShader.replace("#include <lights_pars_begin>", "#include <lights_pars_begin>\n" + _REFLET +
      "varying vec3 vKtaHuP;\nvarying float vKtaHuY;");
    const prof = nappe ? "0.12" : "vKtaEauProf";
    const rive = nappe ? "smoothstep( 0.0, 0.10 + 0.45 * ktaHuB, -ktaHuQ.x )"
      : "smoothstep( 0.028, 0.045 + 0.10 * ktaHuB, vKtaEauProf )";
    const corps = "vec4 ktaHuQ = ktaHuLire( vKtaHuP.xz );\n" +
      "float ktaHuB = texture2D( ktaEnBruit, vKtaHuP.xz / 2.3 ).a;\n" +
      "float ktaHuRive = mix( 1.0, " + rive + ", " +
      (nappe ? "ktaHuQ.w * step( abs( vKtaHuY ), 0.01 )" : "1.0") + " );\n" +
      // 🩸 Jamais faceDirection : three.js dessine un transparent à deux faces en deux passes, et celle de l'envers se
      // dit de face elle aussi.
      "if ( cameraPosition.y > vKtaHuP.y && ktaEauHaut < 0.5 ) {\n" +
      "  vec3 v = vKtaHuP - cameraPosition;\n  float loin = length( v );\n  v /= loin;\n" +
      "  vec3 n = normalize( vec3( -ktaG.x, 1.0, -ktaG.y ) );\n" +
      "  float c = clamp( -dot( v, n ), 0.0, 1.0 ), f = 1.0 - c;\n  f = 0.02 + 0.98 * f * f * f * f * f;\n" +
      "  vec3 r = reflect( v, n );\n  r.y = max( abs( r.y ), 0.015 );\n" +
      // Presque à la verticale, l'eau ne renvoie rien qui se voie : pas de rayon.
      "  vec3 k = f > 0.045 ? ktaHuReflet( vKtaHuP, r, loin, ktaHuQ.y ) * smoothstep( 0.045, 0.3, f ) :\n" +
      "    vec3( 0.0 );\n" +
      // ⚠️ contrat (décision produit) : le reflet reste discret, l'eau garde sa couleur. Dans un couloir étroit, toute la
      // surface renvoie une paroi éclairée : non borné, elle devient laiteuse, couleur de roche.
      "  k *= vec3( 0.70, 0.86, 0.92 ) / ( 1.0 + 8.0 * dot( k, vec3( 0.34 ) ) );\n  f *= " + REFLET.toFixed(2) + ";\n" +
      // Épaisseur d'eau traversée : la profondeur, 1,6 fois plus au plus quand le regard est à plat (réfraction).
      "  float a = 1.0 - exp( -" + prof + " * 1.7 / sqrt( 1.0 - 0.56 * ( 1.0 - c * c ) ) );\n" +
      "  vec3 l = vec3( 0.0 );\n" +
      "#if NUM_SPOT_LIGHTS > 0\n  IncidentLight s;\n  getSpotLightInfo( spotLights[ 0 ], geometryPosition, s );\n" +
      // Éclats de la lampe sur les crêtes des rides : près de soi seulement, là où une ride renvoie vers l'œil.
      "  l = s.color * vec3( 0.82, 0.95, 1.0 ) * ( 0.4 * pow( c, 90.0 ) +\n" +
      "    f * 0.05 * smoothstep( 1.9, 2.8, length( ktaO ) ) );\n#endif\n" +
      "  k = k * f + l;\n  float t = 1.0 - ( 1.0 - f ) * ( 1.0 - a );\n" +
      "  outgoingLight = ( k + ( 1.0 - f ) * a * outgoingLight * 0.5 ) / max( t, 0.01 );\n" +
      "  diffuseColor.a = t * ktaHuRive;\n} else {\n";
    if (!nappe) f = f.replace("float ktaFres = ", corps + "float ktaFres = ");
    else f = f.replace("#include <opaque_fragment>", corps + "#include <opaque_fragment>");
    sh.fragmentShader = f.replace("#include <opaque_fragment>", "diffuseColor.a *= ktaHuRive;\n" +
      // De dessous, le faisceau ne sature pas la surface.
      "if ( cameraPosition.y < vKtaHuP.y ) outgoingLight /= 1.0 + 1.5 * dot( outgoingLight, vec3( 0.34 ) );\n}\n" +
      "#include <opaque_fragment>");
  }

  // Fond d'un bassin (vue3dEau.js > _fondEnrichi) : profondeur comptée sous la surface de cette eau (un bassin peut
  // être au fond d'un sol abaissé), teinte et ombre nulles à la rive.
  function _eclairerFond(sh) {
    _brancher(sh);
    // Pentes du fond à plat à la rive : les facettes de la berge ne s'y lisent plus. Un pan garde sa normale.
    sh.vertexShader = sh.vertexShader.replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n" +
      "if ( objectNormal.y > 0.5 ) objectNormal = normalize( mix( vec3( 0.0, 1.0, 0.0 ), objectNormal, " +
      "smoothstep( 0.02, 0.4, -position.y ) ) );");
    let f = sh.fragmentShader;
    if (f.indexOf("ktaHuLire") < 0) f = f.replace("#include <common>", "#include <common>\n" + _LIRE);
    sh.fragmentShader = f.replace("float ktaProf = clamp( -vKtaEauP.y, 0.0, 2.0 );",
      "vec4 ktaHuF = ktaHuLire( vKtaEn.xz );\n" +
      "float ktaProf = clamp( mix( 0.0, ktaHuF.z + 0.03, ktaHuF.w ) - vKtaEauP.y, 0.0, 2.0 );")
      .replace("0.25 + 0.45 * smoothstep( 0.0, 1.5, ktaProf )", "0.7 * smoothstep( 0.0, 1.1, ktaProf )")
      .replace("mix( 0.85, 0.5, smoothstep( 0.0, 1.5, ktaProf ) )",
        "mix( 1.0, mix( 0.55, 0.9, ktaHuSous ), smoothstep( 0.02, 1.2, ktaProf ) )");
  }

  // Nappe (vue3dEau.js > _nappe ; matériaux `transp` et `eauGalerie`) : la même surface, rides figées — rien n'anime
  // une nappe, elle ne redemande donc aucune image.
  function _nappeEnrichie(mat) {
    mat.onBeforeCompile = function (sh) {
      if (!_montre("eau")) return;
      sh.uniforms.ktaEauT = { value: 0 };
      sh.uniforms.ktaEauHaut = _e.eauHaut || (_e.eauHaut = { value: 0 });
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vKtaEauP;\nvarying float vKtaEauProf;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvKtaEauP = transformed;\nvKtaEauProf = 0.12;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + HOULE)
        .replace("#include <opaque_fragment>",
          "vec2 ktaO = ktaOnde( vKtaEauP.xz, 0.0, length( fwidth( vKtaEauP.xz ) ) );\n" +
          "vec2 ktaG = ktaO * 0.025;\n#include <opaque_fragment>");
      _enrichirEau(sh, true);
    };
    mat.customProgramCacheKey = _cleEauEnrichie;
    return mat;
  }

  Object.assign(V, { _cleEauEnrichie, _eclairerFond, _enrichirEau, _libererHumide, _mouiller, _nappeEnrichie,
    _suivreHumide });
})();
