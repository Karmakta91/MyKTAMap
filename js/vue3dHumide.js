/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dHumide.js — deux effets du rendu enrichi de la vue 3D (cran « Élevé » ; état : vue3dEnrichi.js) : `eau` (rive
// fondue, teinte selon la profondeur traversée, éclats de la lampe) et `mouille` (roche et sol un peu plus sombres le
// long de l'eau).
// ⚠️ contrat : du dessin seulement, et rien sans le rendu enrichi — ni texture, ni ligne de shader, ni clé.
// ⚠️ contrat (décision produit) : ni roche reflétée dans l'eau, ni éclat sur la pierre. Trop voyants au téléphone, et le
// reflet calculé était l'effet le plus coûteux du cran.
// 🩸 Une seule lampe fait des éclats : la frontale (1re lumière à cône). La lumière renvoyée, ponctuelle, y poserait
// une tache rose.
// Partie de la vue 3D : espace partagé et contrats en tête de vue3d.js · Doc : docs/architecture/vue3d.md § Eau et
// roche mouillée · Garde-fou : checkup-vue-3d.js § 64 (KTA_V3D_SEUL=eau-enrichie).

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { HOULE, _centreScene, _eauxDuNiveau, _montre, _texBruit } = V;
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _brancherMiroir;   // vue3dMiroir.js
  V.aLier.push(function () { ({ _brancherMiroir } = V); });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  // Carte d'humidité : carré de `px` texels sur `cote` m (vue d'édition : `coteHaut`), qui suit la vue par pas de
  // `pas` × son côté. Portées codées sur 8 bits : `rive` m autour du bord de l'eau, `y` m autour du sol.
  const CARTE = { px: 256, cote: 48, coteHaut: 144, pas: 0.125, rive: 2, y: 2.55 };

  // ── Carte d'humidité ──────────────────────────────────────────────────────────────────────────────────

  function _uniformes() {
    const q = _e.enrichi;
    return q.humide || (q.humide = { carte: { value: null }, cadre: { value: new THREE.Vector4(0, 0, CARTE.cote, 0) },
      sous: { value: 0 }, vus: null, etapes: null, ms: 0, faites: 0 });
  }

  // Avant chaque image (_suivreEnrichi) : carte refaite quand la scène change (e.vus), qu'on passe d'une vue à l'autre
  // ou qu'on s'éloigne de son centre — en marchant, une étape par image : l'ancienne couvre encore l'endroit. Au
  // repos, rien : aucune image n'est demandée pour elle.
  function _suivreHumide() {
    const e = _e;
    if (!e.vus || !(_montre("eau") || _montre("mouille"))) return;
    const h = _uniformes(), c = _centreScene(), k = h.cadre.value;
    const cote = e.vue === "plongee" ? CARTE.coteHaut : CARTE.cote;
    h.sous.value = e.sousEau ? 1 : 0;
    const loin = Math.max(Math.abs(c.x - k.x), Math.abs(c.z - k.y)), neuve = h.vus !== e.vus || k.z !== cote;
    if (!neuve && !h.etapes && loin < cote * CARTE.pas) return;
    const t0 = performance.now();
    if (neuve || loin > cote * CARTE.pas * 2 || !h.etapes) h.etapes = _etapesCarte(h, c, cote);
    h.vus = e.vus;
    const combien = neuve || loin > cote * CARTE.pas * 2 ? h.etapes.length : 1;
    h.etapes.splice(0, combien).forEach(function (etape) { etape(); });
    if (!h.etapes.length) { h.etapes = null; h.faites++; }
    h.ms = Math.max(neuve ? 0 : h.ms, performance.now() - t0);
  }

  // Étapes de la carte centrée en `c` (m) ; la dernière la pose, avec son cadre. R : distance signée au bord de l'eau
  // (< 0 dedans) ; B : hauteur de cette eau. Lue par _LIRE ; loin de tout, un texel vaut « au sec ».
  function _etapesCarte(h, c, cote) {
    const n = CARTE.px, pas = cote / n, cx = Math.round(c.x / pas) * pas, cz = Math.round(c.z / pas) * pas;
    const x0 = cx - cote / 2, z0 = cz - cote / 2, img = new Uint8Array(n * n * 4);
    const rive = new Float32Array(n * n).fill(CARTE.rive);
    const niveau = new Float32Array(n * n), dedans = new Uint8Array(n * n);
    const l = [function () {
      _eauxDuNiveau().forEach(function (w) { _tracerEau(w, x0, z0, pas, rive, niveau, dedans); });
    }];
    l.push(function () {
      for (let i = 0; i < n * n; i++) {   // valeurs bornées par construction ; Uint8Array tronque
        img[i * 4] = 127.5 + 127.5 * (dedans[i] ? -rive[i] : rive[i]) / CARTE.rive + 0.5;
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

  // fn(texel, x, z) sur chaque texel (carré de n × n, au coin x0, z0) dont le centre est dans le contour `r` (m).
  function _remplir(r, x0, z0, pas, n, fn) {
    const borne = function (v) { return Math.max(0, Math.min(n, v)); };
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
    _remplir(r, x0, z0, pas, n, function (k, x, z) { dedans[k] = 1; niveau[k] = plat ? w.y : w.y(x, z); });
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

  function _libererHumide(q) {
    if (!q.humide) return;
    if (q.humide.carte.value) q.humide.carte.value.dispose();
    q.humide = null;
  }

  // ── Shaders ───────────────────────────────────────────────────────────────────────────────────────────

  // Déclarations communes. ktaHuLire( xz ) → ( distance signée au bord de l'eau, 0, hauteur de l'eau, 1 dans la carte
  // et 0 à son bord ).
  const _LIRE = "uniform sampler2D ktaHuCarte;\nuniform vec4 ktaHuCadre;\nuniform float ktaHuSous;\n" +
    "vec4 ktaHuLire( vec2 p ) {\n  vec2 u = ( p - ktaHuCadre.xy ) / ktaHuCadre.z;\n" +
    "  vec4 t = texture2D( ktaHuCarte, u + 0.5 );\n  vec2 b = abs( u );\n" +
    "  return vec4( ( t.r - 0.5 ) * " + (2 * CARTE.rive).toFixed(1) + ", 0.0" +
    ", ( t.b - 0.5 ) * " + (2 * CARTE.y).toFixed(2) + ", 1.0 - smoothstep( 0.42, 0.49, max( b.x, b.y ) ) );\n}\n";

  function _brancher(sh) {
    const h = _uniformes();
    if (!h.carte.value) { h.vus = null; _suivreHumide(); }
    sh.uniforms.ktaHuCarte = h.carte;
    sh.uniforms.ktaHuCadre = h.cadre;
    sh.uniforms.ktaHuSous = h.sous;
  }

  // Roche mouillée d'un matériau de genre « sol », « roche », « macon » ou « masse » (vue3dEnrichi.js >
  // _enrichirShader, qui a posé vKtaEn, ktaEnA et ktaEnB) → les lignes à ajouter à sa teinte : pierre un peu plus
  // sombre à moins de 0,15 à 1,1 m du bord de l'eau et de 0,1 à 0,85 m au-dessus d'elle, selon le bruit.
  // ⚠️ contrat (décision produit) : jamais d'éclat. Un film brillant fait plastique sur la roche et ne tient pas en
  // marchant.
  function _mouiller(sh, genre) {
    const mur = genre === "roche" || genre === "macon";
    _brancher(sh);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + _LIRE);
    return "vec4 ktaHu = ktaHuLire( vKtaEn.xz );\nfloat ktaHuH = vKtaEn.y - ktaHu.z;\n" +
      "float ktaHuN = ktaEnB.g * 0.7 + ktaEnA.r * 0.3;\nfloat ktaHuL1 = 0.12 + 1.15 * ktaHuN * ktaHuN;\n" +
      "float ktaHuL2 = 0.08 + 1.1 * ktaEnB.a * ktaEnB.a;\n" +
      "float ktaHuW = ( 1.0 - smoothstep( 0.3 * ktaHuL1, ktaHuL1, ktaHu.x ) ) * ktaHu.w *\n" +
      "  ( 1.0 - smoothstep( 0.2 * ktaHuL2, ktaHuL2, ktaHuH ) ) * smoothstep( -2.6, -2.3, ktaHuH ) *\n" +
      "  ( 1.0 - 0.45 * ktaHuCadre.w );\n" +
      "diffuseColor.rgb *= mix( vec3( 1.0 ), " + (mur ? "vec3( 0.72, 0.73, 0.74 )" : "vec3( 0.62, 0.63, 0.64 )") +
      ", ktaHuW );\n";
  }

  function _cleEauEnrichie() { return _montre("eau") ? "-kta-enrichi-eau" + (_montre("miroir") ? "-m" : "") : ""; }

  // Surface d'une eau (vue3dEau.js > _matSurface, onBeforeCompile ; `nappe` : eau sans profondeur, _matNappe). Vue du
  // dessus à hauteur d'yeux : corps de l'eau plus opaque quand la lumière en traverse davantage et en rasant, rive
  // fondue. Dessous, ou en vue d'édition : le calcul d'origine, rive fondue en plus.
  function _enrichirEau(sh, nappe) {
    if (!_montre("eau")) return;
    _brancher(sh);
    const M = _brancherMiroir(sh);
    sh.uniforms.ktaEnBruit = { value: _texBruit() };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vKtaHuP;\n" +
      "varying float vKtaHuY;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n" +
        "vKtaHuP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\nvKtaHuY = vKtaHuP.y - transformed.y;");
    let f = sh.fragmentShader.replace("#include <lights_pars_begin>", "#include <lights_pars_begin>\n" + _LIRE + M.declare +
      "uniform sampler2D ktaEnBruit;\nvarying vec3 vKtaHuP;\nvarying float vKtaHuY;");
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
      "  vec3 v = normalize( vKtaHuP - cameraPosition );\n" +
      "  vec3 n = normalize( vec3( -ktaG.x, 1.0, -ktaG.y ) );\n" +
      "  float c = clamp( -dot( v, n ), 0.0, 1.0 ), f = 1.0 - c;\n  f = 0.6 * f * f * f * f * f;\n" +
      // Épaisseur d'eau traversée : la profondeur, 1,6 fois plus au plus quand le regard est à plat (réfraction).
      "  float a = 1.0 - exp( -" + prof + " * 1.7 / sqrt( 1.0 - 0.56 * ( 1.0 - c * c ) ) );\n" +
      "  vec3 l = vec3( 0.0 );\n" +
      "#if NUM_SPOT_LIGHTS > 0\n  IncidentLight s;\n  getSpotLightInfo( spotLights[ 0 ], geometryPosition, s );\n" +
      // Éclats de la lampe sur les crêtes des rides : près de soi seulement, là où une ride renvoie vers l'œil.
      "  l = s.color * vec3( 0.82, 0.95, 1.0 ) * ( 0.4 * pow( c, 90.0 ) +\n" +
      "    f * 0.05 * smoothstep( 1.9, 2.8, length( ktaO ) ) );\n#endif\n" +
      // En rasant, l'eau garde sa couleur, plus sourde, sous un voile de la lampe (sans lui, elle est noire au
      // loin) : une lueur unie, jamais l'image des parois.
      "  vec3 k = outgoingLight * 0.4 * f + l;\n" +
      "#if NUM_SPOT_LIGHTS > 0\n  k += s.color * vec3( 0.42, 0.56, 0.68 ) * 0.007 * pow( 1.0 - c, 3.0 );\n#endif\n" +
      M.lignes + "  float t = 1.0 - ( 1.0 - f ) * ( 1.0 - a );\n" +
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
    _remplir, _suivreHumide });
})();
