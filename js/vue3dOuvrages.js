/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dOuvrages.js — effet `ouvrages` du rendu enrichi de la vue 3D (cran « Élevé » ; état : vue3dEnrichi.js) : métal
// rouillé et bois usé (échelles, grille, garde-corps, rampe, cadre et battants d'une porte, portail éteint, outil).
// ⚠️ contrat : du dessin seulement, dans l'encombrement de l'objet simple ; obstacles, passages et cibles n'en lisent
// rien. Aucun objet de plus : ce qui n'est pas dessiné sans l'effet ne l'est pas avec lui.
// ⚠️ contrat (décision batterie) : deux lectures de texture par pixel, ni boucle ni lumière de plus. Ce qui varie d'un
// bout à l'autre d'une pièce (rouille au pied, bois mouillé, coulures) est posé par sommet.
// ⚠️ contrat (décision produit) : le reflet du métal éclaircit sa teinte, de REFLET au plus ; jamais d'éclat blanc.
// 🩸 La couleur d'un sommet n'est pas une teinte ici. Métal : R place en travers de la face (0 et 1 aux arêtes), G
// rouille, B clarté. Bois : R place en travers de la planche, G humidité et ombre, B coulure de rouille.
// Partie de la vue 3D : espace partagé et contrats en tête de vue3d.js · Doc : docs/architecture/vue3d.md § Métal et
// bois · Garde-fou : checkup-vue-3d.js § 68 (KTA_V3D_SEUL=ouvrages).

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { EAU, Lot, VOLUME, _aleaGraine, _altitudeVoisin, _bruit3, _champBoucle, _dansRing, _eauxDuNiveau, _hachage,
    _montre, _niveauNoye } = V;
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  // `px` texels ; métal : un motif de `metal` m, relu sur `large` m ; bois : `bois` m [en travers, le long du fil],
  // relu sur `veines` m. ⚠️ `large` est un multiple entier de `metal` (_ramener).
  const MATIERE = { px: 512, metal: 0.5, large: 3, bois: [0.45, 2.4], veines: [1.7, 5.3], penteMetal: 5, penteBois: 4,
    graineMetal: 1931, graineBois: 2207 };
  // Numéro de pièce, dans la coordonnée de texture : u = numéro × PAS_TIRAGE + mètres ; il décale la matière et tire
  // la teinte. 🩸 Pas plus grand : un flottant ne porterait plus le millimètre.
  const TIRAGES = 32, PAS_TIRAGE = 32;
  const REFLET = 0.3;
  // Rouille [0, 1] : `fond` partout, `pied` au sol éteint sur `piedH` m, `eau` sous l'eau et `eauH` m au-dessus,
  // `taches` par plages de `tache` m, `soudure` aux assemblages. Une pièce longue est coupée tous les `pas` m.
  const ROUILLE = { fond: 0.4, pied: 0.42, piedH: 0.38, eau: 0.4, eauH: 0.3, taches: 0.5, tache: 0.45, soudure: 0.26,
    pas: 0.7 };
  // Battant (m) : planches de `planche` m, `jeu` entre elles, `demi` épaisseur moins `ecart` au plus, pied rogné de
  // `pied` au plus ; panneau du fond à `ame` du milieu. Pentures : `hauts` (parts de la hauteur), `large` [aux gonds,
  // au bout] (parts), à `fer` m du milieu ; clous forgés de `clou` m, en pointe à `tete` ; `coulure` m dessous.
  const BATTANT = { planche: 0.18, jeu: 0.006, demi: 0.025, ecart: 0.004, pied: 0.022, ame: 0.012,
    hauts: [0.14, 0.5, 0.86], large: [0.062, 0.036], fer: 0.033, clou: 0.012, tete: 0.0395, coulure: 0.5 };

  // ── Textures ──────────────────────────────────────────────────────────────────────────────────────────

  // Dessins gardés pour la page (2 Mo) : la vue rouverte ne les refait pas. Leurs textures, elles, sont rendues.
  const DESSINS = { metal: null, bois: null, ms: 0 };

  function _texture(genre) {
    const q = _e.enrichi, m = q.ouvrages || (q.ouvrages = { metal: null, bois: null });
    if (m[genre]) return m[genre];
    if (!DESSINS[genre]) {
      const t0 = performance.now();
      DESSINS[genre] = genre === "bois" ? _peindreBois() : _peindreMetal();
      DESSINS.ms += performance.now() - t0;
    }
    const t = m[genre] = new THREE.DataTexture(DESSINS[genre], MATIERE.px, MATIERE.px);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 2;
    t.needsUpdate = true;
    return t;
  }

  // Effet coupé, cran ou rendu quitté, vue fermée : matériaux et textures rendus (les volumes sont refaits sans eux).
  function _libererOuvrages(q) {
    const m = _e.mats;
    ["metal", "planches"].forEach(function (k) { if (m && m[k]) { m[k].dispose(); delete m[k]; } });
    if (!q.ouvrages) return;
    ["metal", "bois"].forEach(function (k) { if (q.ouvrages[k]) q.ouvrages[k].dispose(); });
    q.ouvrages = null;
  }

  function _borner(v, a, b) { return v < a ? a : v > b ? b : v; }

  // Hauteur → pentes dans les canaux B et A (½ = plat), force `k`.
  function _pentes(img, h, n, k) {
    for (let y = 0; y < n; y++) {
      const ba = (y + n - 1) % n * n, ha = (y + 1) % n * n, l = y * n;
      for (let x = 0; x < n; x++) {
        const i = (l + x) * 4;
        img[i + 2] = _borner(127.5 + 127.5 * k * (h[l + (x + 1) % n] - h[l + (x + n - 1) % n]), 0, 255);
        img[i + 3] = _borner(127.5 + 127.5 * k * (h[ha + x] - h[ba + x]), 0, 255);
      }
    }
  }

  // Métal : R plages de rouille, G grain et piqûres, B et A pente (écailles soulevées au bord d'une plage).
  function _peindreMetal() {
    const n = MATIERE.px, N = n * n, alea = _aleaGraine(MATIERE.graineMetal), img = new Uint8Array(N * 4);
    const h = new Float32Array(N), champ = function (g) { return _champBoucle(alea, g, g, n); };
    const a = champ(5), b = champ(13), c = champ(37), d = champ(97), f = champ(211);
    for (let i = 0; i < N; i++) {
      const r = _borner(0.5 + 1.25 * (0.36 * a[i] + 0.3 * b[i] + 0.2 * c[i] + 0.14 * d[i] - 0.5), 0, 1);
      const ecaille = _borner((r - 0.44) / 0.1, 0, 1), trou = Math.max(0, d[i] * f[i] - 0.62) * 2.2;
      h[i] = 0.055 * ecaille + 0.05 * c[i] + 0.06 * d[i] * ecaille + 0.05 * f[i] - 0.12 * trou;
      img[i * 4] = 255 * r;
      img[i * 4 + 1] = 255 * _borner(0.08 + 0.42 * f[i] + 0.34 * d[i] + 0.22 * c[i] - 0.5 * trou, 0, 1);
    }
    _pentes(img, h, n, MATIERE.penteMetal);
    return img;
  }

  // Bois : R fil (cernes et fibres), G fentes et cœur des nœuds, B et A pente. Le fil suit v ; les cernes s'écartent
  // autour de quelques nœuds et ondulent à peine ailleurs.
  function _peindreBois() {
    const n = MATIERE.px, N = n * n, alea = _aleaGraine(MATIERE.graineBois), img = new Uint8Array(N * 4);
    const h = new Float32Array(N), mx = MATIERE.bois[0] / n, my = MATIERE.bois[1] / n, noeuds = [], fentes = [];
    const champ = function (gx, gy) { return _champBoucle(alea, gx, gy, n); };
    const onde = champ(5, 3), onde2 = champ(11, 5), fibre = champ(190, 14), veine = champ(74, 5), larg = champ(7, 2);
    for (let i = 0; i < 4; i++) {
      noeuds.push({ x: alea() * n, y: (i + 0.2 + 0.6 * alea()) * n / 4, r: 0.004 + 0.011 * alea() });
    }
    for (let i = 0; i < 6; i++) {
      fentes.push({ x: (i + alea()) * n / 6, y: alea() * n, l: (0.12 + 0.3 * alea()) / my, e: 0.0007 + 0.0011 * alea(),
        p: (alea() - 0.5) * 0.03 });
    }
    const tour = function (d) { return d > n / 2 ? d - n : d < -n / 2 ? d + n : d; };
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = y * n + x;
        let dev = 0, coeur = 0, fente = 0;
        for (let k = 0; k < noeuds.length; k++) {
          const q = noeuds[k], dy = tour(y - q.y) * my, dx = tour(x - q.x) * mx;
          if (Math.abs(dy) > 0.22 || Math.abs(dx) > 0.12) continue;
          const d2 = dx * dx / (q.r * q.r) + dy * dy / (q.r * q.r * 2.2);
          dev += (dx < 0 ? -1.5 : 1.5) * q.r * Math.exp(-dy * dy / 0.0032 - Math.abs(dx) / 0.03) *
            (1 - Math.exp(-d2));
          coeur = Math.max(coeur, 1 - _borner((d2 - 0.7) / 1.1, 0, 1));
        }
        // Cernes : montée lente (bois de printemps), chute vive ; serrés ou lâches par plages.
        const t = (x * mx - dev + (onde[p] - 0.5) * 0.05 + (onde2[p] - 0.5) * 0.014) / 0.0125 + larg[p] * 2.4;
        const c = t - Math.floor(t), cerne = c < 0.78 ? c / 0.78 : (1 - c) / 0.22;
        for (let k = 0; k < fentes.length; k++) {
          const q = fentes[k], dy = tour(y - q.y), a = 1 - Math.abs(dy) / q.l;
          if (a <= 0) continue;
          const dx = (tour(x - q.x) * mx - q.p * dy * my + (onde2[p] - 0.5) * 0.012) / (q.e * Math.sqrt(a) + 0.0003);
          fente = Math.max(fente, Math.min(1, 1.5 - Math.abs(dx)));
        }
        h[p] = 0.06 * cerne + 0.11 * fibre[p] + 0.05 * veine[p] - 0.3 * fente;
        img[p * 4] = 255 * (0.42 * (1 - cerne) + 0.32 * fibre[p] + 0.26 * veine[p]) * (1 - 0.35 * coeur);
        img[p * 4 + 1] = 255 * Math.max(fente, 0.8 * coeur);
      }
    }
    _pentes(img, h, n, MATIERE.penteBois);
    return img;
  }

  // ── Shader ────────────────────────────────────────────────────────────────────────────────────────────

  const f = function (v) { return v.toFixed(4); };

  // ktaOuB : 1 au bord de la face ou de la planche ; ktaOuL : largeur d'un pixel dans cette mesure, qui adoucit
  // l'arête d'une pièce de quelques pixels (rien ne scintille au loin).
  const DEBUT = "float ktaOuB = abs( 2.0 * vColor.r - 1.0 ), ktaOuL = fwidth( vColor.r ) * 2.0;\n";
  // Métal : la plage de rouille est la même à deux échelles, la grande déforme la petite — le motif ne revient pas le
  // long d'un montant. Rouille vive au bord d'une plage, brune en son cœur ; arête usée, un peu plus claire.
  const METAL = DEBUT +
    "vec4 ktaOuM = texture2D( normalMap, vKtaOuP.yx * " + f(1 / MATIERE.large) + " + vKtaOuT.yx );\n" +
    "vec4 ktaOuD = texture2D( normalMap, vKtaOuP * " + f(1 / MATIERE.metal) + " + vKtaOuT.xy +" +
      " ( ktaOuM.r - 0.5 ) * 0.7 );\n" +
    "float ktaOuQ = vColor.g + ( ktaOuD.r - 0.5 ) * 1.05 + ( ktaOuM.r - 0.5 ) * 0.85;\n" +
    "float ktaOuK = smoothstep( 0.32, 0.68, ktaOuQ ), ktaOuV = smoothstep( 0.62, 1.05, ktaOuQ );\n" +
    "vec3 ktaOuC = vec3( 0.08, 0.061, 0.048 ) * ( 0.6 + 0.8 * vColor.b ) * ( 0.62 + 0.76 * ktaOuD.g );\n" +
    "vec3 ktaOuO = mix( vec3( 0.11, 0.048, 0.022 ), vec3( 0.066, 0.032, 0.019 ), ktaOuV ) * ( 0.5 + ktaOuD.g );\n" +
    "ktaOuC = mix( ktaOuC, ktaOuO * ( 0.88 + 0.24 * vKtaOuT.z ), ktaOuK );\n" +
    "float ktaOuU = smoothstep( 0.8 - ktaOuL, 1.0, ktaOuB ) * ( 0.25 + 0.75 * ktaOuD.g );\n" +
    "ktaOuC += vec3( 0.062, 0.049, 0.038 ) * ktaOuU * ( 1.0 - 0.75 * ktaOuK );\n" +
    "vec2 ktaOuG = ( ktaOuD.ba - 0.5 ) * ( 0.5 + 0.9 * ktaOuK );\n" +
    "float ktaOuR = " + f(REFLET) + " * ( 1.0 - 0.8 * ktaOuK );\n" +
    "diffuseColor.rgb = ktaOuC;";
  // Bois : chaque planche a sa teinte (gris ou brun, claire ou sombre) ; arêtes et pied plus sombres ; sous un clou
  // (au quart et aux trois quarts de la planche), une coulure étroite qui se perd.
  const PLANCHES = DEBUT +
    "vec4 ktaOuM = texture2D( normalMap, vKtaOuP * vec2( " + f(1 / MATIERE.veines[0]) + ", " +
      f(1 / MATIERE.veines[1]) + " ) + vKtaOuT.yx );\n" +
    "vec4 ktaOuD = texture2D( normalMap, vKtaOuP * vec2( " + f(1 / MATIERE.bois[0]) + ", " + f(1 / MATIERE.bois[1]) +
      " ) + vKtaOuT.xy );\n" +
    "vec3 ktaOuC = mix( vec3( 0.044, 0.026, 0.015 ), vec3( 0.152, 0.098, 0.057 ), ktaOuD.r );\n" +
    "vec3 ktaOuS = dot( ktaOuC, vec3( 0.45, 0.45, 0.1 ) ) * vec3( 1.06, 1.0, 0.9 );\n" +
    "ktaOuC = mix( ktaOuC, ktaOuS, 0.25 + 0.5 * vKtaOuT.w );\n" +
    "ktaOuC *= ( 0.62 + 0.62 * vKtaOuT.z ) * ( 0.72 + 0.56 * ktaOuM.r );\n" +
    "ktaOuC *= 1.0 - ( 0.3 + 0.55 * vKtaOuT.x ) * ktaOuD.g;\n" +
    "ktaOuC *= 1.0 - 0.55 * smoothstep( 0.84 - ktaOuL, 1.0, ktaOuB );\n" +
    "ktaOuC *= 1.0 - vColor.g * ( 0.42 + 0.36 * ktaOuM.r );\n" +
    "float ktaOuQ = abs( ktaOuB - 0.5 + ( ktaOuM.g + ktaOuD.r - 0.5 ) * 0.05 );\n" +
    "float ktaOuK = 1.0 - smoothstep( 0.02, 0.13 + ktaOuL, ktaOuQ );\n" +
    "ktaOuK *= vColor.b * ( 0.35 + 0.9 * ktaOuD.r );\n" +
    "ktaOuC = mix( ktaOuC, vec3( 0.085, 0.034, 0.014 ), clamp( ktaOuK, 0.0, 0.75 ) );\n" +
    "vec2 ktaOuG = ( ktaOuD.ba - 0.5 ) * 1.2;\n" +
    "diffuseColor.rgb = ktaOuC;";

  // Matériau `metal` ou `planches`, fait au premier objet qui le porte. La texture est posée en normalMap pour le
  // repère de la face (three.js : `tbn`) ; elle n'est lue qu'ici.
  function _matOuvrage(nom) {
    const e = _e;
    if (e.mats[nom]) return e.mats[nom];
    const metal = nom === "metal", t = _texture(metal ? "metal" : "bois");
    const m = e.mats[nom] = new THREE.MeshLambertMaterial({ vertexColors: true, normalMap: t });
    m.onBeforeCompile = function (sh) {
      const vary = "#include <common>\nvarying vec2 vKtaOuP;\nvarying vec4 vKtaOuT;";
      sh.vertexShader = sh.vertexShader.replace("#include <common>", vary)
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n" +
          "float ktaOuN = floor( uv.x / " + f(PAS_TIRAGE) + " );\n" +
          "vKtaOuP = vec2( uv.x - ktaOuN * " + f(PAS_TIRAGE) + ", uv.y );\n" +
          "vKtaOuT = fract( ( ktaOuN + 1.0 ) * vec4( 0.6180, 0.7549, 0.5698, 0.8192 ) );");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", vary)
        .replace("#include <color_fragment>", metal ? METAL : PLANCHES)
        // En rasant, le relief se serre : adouci, il ne crible pas la pièce de noir.
        .replace("#include <normal_fragment_maps>", "ktaOuG *= clamp( 0.1 + 1.4 * abs( dot( normal, " +
          "normalize( vViewPosition ) ) ), 0.2, 1.0 );\nnormal = normalize( tbn * vec3( -ktaOuG, 1.0 ) );");
      if (!metal) return;
      sh.fragmentShader = sh.fragmentShader.replace("#include <opaque_fragment>",
        "float ktaOuF = max( 0.0, dot( normal, normalize( vViewPosition ) ) );\n" +
        "ktaOuF *= ktaOuF; ktaOuF *= ktaOuF;\n" +
        "outgoingLight *= 1.0 + ktaOuR * ktaOuF * ktaOuF;\n#include <opaque_fragment>");
    };
    m.customProgramCacheKey = function () { return "kta-enrichi-ouvrages-" + nom; };
    return m;
  }

  // ── Pièces ────────────────────────────────────────────────────────────────────────────────────────────

  // Triangle ou quadrilatère P, face vers `n` ; par sommet : données C ([r, v, b] de 0 à 1), coordonnées U, normale N
  // (facultative, sinon n).
  function _poser(lot, P, n, C, U, N) {
    const ux = P[1][0] - P[0][0], uy = P[1][1] - P[0][1], uz = P[1][2] - P[0][2];
    const vx = P[2][0] - P[0][0], vy = P[2][1] - P[0][1], vz = P[2][2] - P[0][2];
    const envers = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0;
    const ordre = P.length < 4 ? (envers ? [0, 2, 1] : [0, 1, 2]) : envers ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
    ordre.forEach(function (i) {
      const q = N ? N[i] : n;
      lot.p.push(P[i][0], P[i][1], P[i][2]);
      lot.n.push(Math.round(q[0] * 127), Math.round(q[1] * 127), Math.round(q[2] * 127));
      lot.c.push(Math.round(255 * C[i][0]), Math.round(255 * C[i][1]), Math.round(255 * C[i][2]));
      lot.uv.push(U[i][0], U[i][1]);
    });
  }

  function _ecart(a, b) { return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); }

  // Mètres à ôter pour rester près de zéro : un nombre entier de motifs du métal.
  function _ramener(v) { return Math.floor(v / MATIERE.large) * MATIERE.large; }

  // Hauteurs (m, repère du volume) des eaux à la place de `v` : celles du niveau de la scène, celle du pied dessous.
  function _eauxDe(v) {
    const e = _e, X = v.ext || {}, out = [];
    if (_niveauNoye(e.niveau)) return [Infinity];
    _eauxDuNiveau().forEach(function (q) {
      const pres = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(function (d) {
        return _dansRing(q.ring, v.cx + d[0], v.cz + d[1]);
      });
      if (pres) out.push(typeof q.y === "function" ? q.y(v.cx, v.cz) : q.y);
    });
    if (v.sol && Number.isInteger(X.niveauBas) && Number.isFinite(X.bas)) {
      const sol = _altitudeVoisin(X.niveauBas).dy;
      if (X.bas < sol - 0.02) out.push(sol - EAU.surface);
    }
    return out;
  }

  // Pose `lots.metal` et `lots.planches` pour le volume `v`, si l'effet les dessine. ⚠️ contrat : niveau de la scène
  // seul — un voisin, vu de loin ou en transparence, garde ses couleurs unies.
  function _ouvrager(v, lots) {
    const e = _e;
    if (!_montre("ouvrages") || e.textures !== true || e.volumeVoisin || e.niveau !== e.sceneNiveau) return;
    lots.metal = new Lot();
    lots.planches = new Lot();
    lots.usure = { v: v, graine: _hachage("ouvrage," + v.cx.toFixed(2) + "," + v.cz.toFixed(2)), eaux: null };
  }

  function _eauxLots(lots) { return lots.usure.eaux || (lots.usure.eaux = _eauxDe(lots.usure.v)); }

  // Part de l'eau dans l'usure à la hauteur y, [0, 1].
  function _presEau(eaux, y) {
    return eaux.reduce(function (r, h) { return Math.max(r, y <= h ? 1 : 1 - (y - h) / ROUILLE.eauH); }, 0);
  }

  function _tirer(lots, nom) { return _aleaGraine(((lots.usure.graine ^ _hachage(nom)) & 0x7ffffffe) + 1); }

  // Lot où dessiner une pièce de fer de `lots` : celui des couleurs unies sans l'effet ; avec lui, un lot qui reçoit
  // les mêmes appels (quad, tri, et barre pour une barre ronde) et en tire les données du shader. `nom` : graine de la
  // pièce ; `o` : { pied (m, sol sur lequel elle rouille ; null : aucun), fond (rouille), clair (0 à 1) }.
  function _fer(lots, nom, o) {
    if (!lots.metal) return lots.opaque;
    const lot = lots.metal, q = o || {}, alea = _tirer(lots, nom), eaux = _eauxLots(lots), R = {};
    const pied = q.pied === undefined ? 0 : q.pied, fond = q.fond === undefined ? ROUILLE.fond : q.fond;
    const piece = function (rond) {   // rond : les pans d'un cylindre n'ont pas d'arête à user
      R.rond = !!rond;
      R.long = 0;
      R.numero = Math.floor(alea() * TIRAGES) * PAS_TIRAGE;
      R.clair = _borner((q.clair === undefined ? 0.5 : q.clair) + (alea() - 0.5) * 0.3, 0, 1);
      R.plus = (alea() - 0.5) * 0.16;
    };
    const rouille = function (p, soudure) {
      const t = ROUILLE.tache, h = pied === null ? Infinity : Math.max(0, p[1] - pied);
      const bas = ROUILLE.pied * Math.exp(-h / ROUILLE.piedH);
      return _borner(fond + R.plus + bas + ROUILLE.eau * _presEau(eaux, p[1]) + ROUILLE.soudure * (soudure || 0) +
        ROUILLE.taches * (_bruit3(p[0] / t, p[1] / t, p[2] / t) - 0.5), 0, 1);
    };
    const F = { piece: piece, rouille: rouille, etat: R, lot: lot };
    F.quad = function (a, b, c, d, n) {
      const l1 = _ecart(a, b), l2 = _ecart(a, d);
      if (l2 > l1) { F.quad(a, d, c, b, n); return; }   // le long d'abord
      if (l2 < 1e-6) return;
      const le = function (p, l) { return (a[0] * (p[0] - a[0]) + a[1] * (p[1] - a[1]) + a[2] * (p[2] - a[2])) / l; };
      const u0 = le(b, l1), v0 = le(d, l2) + n[0] * 0.37 + n[1] * 0.71 + n[2] * 1.13;
      const du = R.numero + u0 - _ramener(u0), dv = v0 - _ramener(v0), k = Math.max(1, Math.ceil(l1 / ROUILLE.pas));
      const mel = function (p, q2, t) { return p.map(function (v, i) { return v + (q2[i] - v) * t; }); };
      for (let i = 0; i < k; i++) {
        const t0 = i / k, t1 = (i + 1) / k, P = [mel(a, b, t0), mel(a, b, t1), mel(d, c, t1), mel(d, c, t0)];
        _poser(lot, P, n, P.map(function (p, j) { return [R.rond ? 0.5 : j < 2 ? 0 : 1, rouille(p), R.clair]; }),
          [[du + l1 * t0, dv], [du + l1 * t1, dv], [du + l1 * t1, dv + l2], [du + l1 * t0, dv + l2]]);
      }
    };
    F.tri = function (a, b, c, n) {
      const h = Math.abs(n[1]) > 0.7 ? [0, 2] : Math.abs(n[0]) > 0.7 ? [2, 1] : [0, 1], P = [a, b, c];
      const du = R.numero - _ramener(a[h[0]]), dv = -_ramener(a[h[1]]);
      _poser(lot, P, n, P.map(function (p) { return [0.5, rouille(p), R.clair]; }),
        P.map(function (p) { return [du + p[h[0]], dv + p[h[1]]]; }));
    };
    // Barre ronde de p à q, de rayon w, en `cotes` pans aux normales tournantes, sans bouts : une pièce à elle seule.
    // `soudures` : assemblage aux bouts [en p, en q] ; `poli` : son milieu, usé par les mains ou les pieds ; `suite` :
    // la même pièce que la barre d'avant, dont elle prolonge la matière.
    F.barre = function (p, q2, w, cotes, soudures, poli, suite) {
      const x = [q2[0] - p[0], q2[1] - p[1], q2[2] - p[2]], l = _ecart(p, q2), N = cotes || 4;
      if (l < 1e-6) return;
      if (!suite) piece();
      const u = [x[0] / l, x[1] / l, x[2] / l], m = Math.hypot(u[0], u[2]);
      const a = m < 1e-6 ? [1, 0, 0] : [-u[2] / m, 0, u[0] / m];
      const b = [u[1] * a[2] - u[2] * a[1], u[2] * a[0] - u[0] * a[2], u[0] * a[1] - u[1] * a[0]];
      const dir = function (k) {
        const g = (k + 0.5) * 2 * Math.PI / N, c = Math.cos(g), s = Math.sin(g);
        return [a[0] * c + b[0] * s, a[1] * c + b[1] * s, a[2] * c + b[2] * s];
      };
      // Quatre pans : la section carrée de demi-côté w qu'ils remplacent ; davantage : un cercle de rayon w.
      const r = N === 4 ? w * Math.SQRT2 : w, S = soudures || [0, 0], arc = 2 * Math.PI * w / N;
      const st = poli || S[0] !== S[1] || l > ROUILLE.pas ? Math.max(2, Math.ceil(l / ROUILLE.pas)) : 1;
      const du = R.numero + R.long - _ramener(R.long), dv = R.plus * 9;
      R.long += l;
      // Prolongée, elle part des coins où finit celle d'avant : pas de jour au coude.
      const joint = suite && R.bout && R.bout.p === p.join() ? R.bout : null;
      R.bout = { p: q2.join(), coins: [] };
      const axe = function (t) { return [p[0] + x[0] * t, p[1] + x[1] * t, p[2] + x[2] * t]; };
      const coin = function (g, t) { const c = axe(t); return [c[0] + g[0] * r, c[1] + g[1] * r, c[2] + g[2] * r]; };
      const donnee = function (t) {
        const mi = poli ? poli * (1 - Math.abs(2 * t - 1)) : 0;
        const s = S[0] * Math.max(0, 1 - 2 * t) + S[1] * Math.max(0, 2 * t - 1);
        return [0.5, _borner(rouille(axe(t), s) - 0.45 * mi, 0, 1), _borner(R.clair + 0.5 * mi, 0, 1)];
      };
      for (let i = 0; i < st; i++) {
        const t0 = i / st, t1 = (i + 1) / st, c0 = donnee(t0), c1 = donnee(t1);
        for (let k = 0; k < N; k++) {
          const g0 = dir(k), g1 = dir(k + 1), n = [(g0[0] + g1[0]) / 2, (g0[1] + g1[1]) / 2, (g0[2] + g1[2]) / 2];
          const v0 = dv + k * arc, v1 = v0 + arc;
          const d0 = !i && joint && joint.coins[k], d1 = !i && joint && joint.coins[(k + 1) % N];
          if (i === st - 1) R.bout.coins.push(coin(g0, 1));
          _poser(lot, [d0 || coin(g0, t0), coin(g0, t1), coin(g1, t1), d1 || coin(g1, t0)], n, [c0, c1, c1, c0],
            [[du + l * t0, v0], [du + l * t1, v0], [du + l * t1, v1], [du + l * t0, v1]], [g0, g0, g1, g1]);
        }
      }
    };
    piece();
    return F;
  }

  // Échelle scellée (vue3dObjets.js > _echellePuits, mêmes places) : montants plats de 5 × 6 cm, rouillés à chaque
  // soudure ; échelons ronds, polis au milieu par les pieds.
  function _echelleUsee(lots, Q, tw, yA, yB, yR) {
    const F = _fer(lots, "echelle" + yA.toFixed(2), { pied: yA }), ys = [];
    const st = [[yA, 0.3]];   // coupes d'un montant : [hauteur, soudure]
    const p3 = function (s, y, t) { const q = Q(s, t); return [q[0], y, q[1]]; };
    for (let y = yA + VOLUME.echelon / 2; y <= yR; y += VOLUME.echelon) ys.push(y);
    ys.forEach(function (y) {
      F.barre(p3(-0.2, y, tw), p3(0.2, y, tw), 0.02, 6, [1, 1], 0.8);
      const a = st[st.length - 1][0];
      if (y - a > 0.2) st.push([(y + a) / 2, 0]);
      if (y - a > 0.02 && yB - y > 0.02) st.push([y, 1]);
    });
    const reste = yB - st[st.length - 1][0];
    if (reste > 0.5) st.push([yB - reste / 2, 0]);
    st.push([yB, 0]);
    const t0 = tw - 0.03, t1 = tw + 0.03, bas = _ramener(yA), R = F.etat;
    [[-0.25, -0.2], [0.2, 0.25]].forEach(function (c) {
      F.piece();
      const m = Q((c[0] + c[1]) / 2, tw), g = st.map(function (h) { return F.rouille([m[0], h[0], m[1]], h[1]); });
      const tour = [[c[0], t0], [c[1], t0], [c[1], t1], [c[0], t1]];
      tour.forEach(function (d, k) {
        const d2 = tour[(k + 1) % 4], a = Q(d[0], d[1]), b = Q(d2[0], d2[1]), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const x = (a[0] + b[0]) / 2 - m[0], z = (a[1] + b[1]) / 2 - m[1], L = Math.hypot(x, z), v = 0.4 + k * 0.7;
        for (let i = 0; i + 1 < st.length; i++) {
          const y0 = st[i][0], y1 = st[i + 1][0], u0 = R.numero + y0 - bas, u1 = R.numero + y1 - bas;
          _poser(F.lot, [[a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [b[0], y0, b[1]]], [x / L, 0, z / L],
            [[0, g[i], R.clair], [0, g[i + 1], R.clair], [1, g[i + 1], R.clair], [1, g[i], R.clair]],
            [[u0, v], [u1, v], [u1, v + l], [u0, v + l]]);
        }
      });
      [[yA, -1], [yB, 1]].forEach(function (b) {
        F.quad(p3(c[0], b[0], t0), p3(c[1], b[0], t0), p3(c[1], b[0], t1), p3(c[0], b[0], t1), [0, b[1], 0]);
      });
    });
  }

  // Battant d'une porte : [s0, s1, t0, t1] (repère du volume), de y0 à y1, les gonds au bout `gonds` (−1, 1) de sa
  // longueur. Planches clouées sur trois pentures, des deux côtés, sur une âme sombre qui bouche les fentes.
  // ⚠️ contrat : tout tient dans l'épaisseur du battant simple.
  function _battantUse(lots, Q, b, y0, y1, gonds) {
    const B = BATTANT, enS = b[1] - b[0] > b[3] - b[2], l = enS ? b[1] - b[0] : b[3] - b[2], H = y1 - y0;
    const lot = lots.planches, nom = b[0].toFixed(2) + "," + b[2].toFixed(2), alea = _tirer(lots, "battant" + nom);
    const eaux = _eauxLots(lots), c = enS ? (b[2] + b[3]) / 2 : (b[0] + b[1]) / 2;
    const a0 = b[(enS ? 0 : 2) + (gonds < 0 ? 0 : 1)];
    const P = function (a, y, z) {   // a : m depuis les gonds, z : m depuis le milieu du battant
      const q = enS ? Q(a0 - gonds * a, c + z) : Q(c + z, a0 - gonds * a);
      return [q[0], y, q[1]];
    };
    const o = P(0, 0, 0), axe = function (a, z) { const q = P(a, 0, z); return [q[0] - o[0], 0, q[2] - o[2]]; };
    const N = axe(0, 1), A = axe(1, 0), fois = function (n, k) { return [n[0] * k, n[1] * k, n[2] * k]; };
    // Penture `i` au droit de `a` → [bas, haut] (m).
    const bande = function (i, a) {
      const m = y0 + B.hauts[i] * H, d = H * (B.large[0] + (B.large[1] - B.large[0]) * a / l) / 2;
      return [m - d, m + d];
    };
    const sombre = function (y) {
      return _borner(1.05 * Math.exp(-Math.max(0, y - y0) / 0.42) + 0.65 * _presEau(eaux, y) +
        0.4 * Math.exp((y - y1) / 0.07), 0, 1);
    };
    const n = Math.max(2, Math.round(l / B.planche)), bords = [0], clous = [];
    for (let i = 1; i < n; i++) bords.push((i + (alea() - 0.5) * 0.3) * l / n);
    bords.push(l);
    for (let i = 0; i < n; i++) {
      const x0 = bords[i] + (i ? B.jeu / 2 : 0), x1 = bords[i + 1] - (i + 1 < n ? B.jeu / 2 : 0);
      const w = x1 - x0, xm = (x0 + x1) / 2;
      const ep = B.demi - alea() * B.ecart, numero = Math.floor(alea() * TIRAGES) * PAS_TIRAGE, dv = alea() * 0.5 - y0;
      const pg = y0 + alea() * B.pied, pd = _borner(pg + (alea() - 0.5) * B.pied, y0, y0 + B.pied);
      const haut = y1 - alea() * 0.006;
      clous.push(x0 + w * 0.25, x0 + w * 0.75);
      // Coupes [hauteur, coulure] : forte au bord d'une penture, perdue plus bas ; `null` : le pied, de travers.
      const st = [[null, 0]];
      B.hauts.forEach(function (h, k) {
        const q = bande(k, xm), sous = q[0] - B.coulure;
        if (k) st.push([sous, 0]);
        else if (q[0] - y0 > 0.35) st.push([y0 + 0.16, 0], [Math.max(sous, y0 + 0.2), 0]);
        else { st[0][1] = 0.3; st.push([(y0 + B.pied + q[0]) / 2, 0.6]); }
        st.push([q[0], 1], [q[1], 0]);
      });
      st.push([haut - 0.09, 0], [haut, 0]);
      [1, -1].forEach(function (s, cote) {
        const force = 0.3 + 0.7 * alea(), z = s * ep, u = numero + cote * 0.21;
        const ug = s > 0 ? u : u + w, ud = s > 0 ? u + w : u;
        for (let k = 0; k + 1 < st.length; k++) {
          const g = st[k][0] === null ? pg : st[k][0], d = st[k][0] === null ? pd : st[k][0], y = st[k + 1][0];
          const r0 = st[k][1] * force, r1 = st[k + 1][1] * force, hy = sombre(y);
          if (y - Math.max(g, d) < 1e-3) continue;
          _poser(lot, [P(x0, g, z), P(x1, d, z), P(x1, y, z), P(x0, y, z)], fois(N, s),
            [[0, sombre(g), r0], [1, sombre(d), r0], [1, hy, r1], [0, hy, r1]],
            [[ug, g + dv], [ud, d + dv], [ud, y + dv], [ug, y + dv]]);
        }
      });
      // Bois de bout en haut et au pied, puis les deux chants du battant.
      const bout = [0.15, 0.7, 0], bouts = [bout, bout, bout, bout];
      const uBout = [[numero, 0], [numero + w, 0], [numero + w, 0.05], [numero, 0.05]];
      _poser(lot, [P(x0, haut, -ep), P(x1, haut, -ep), P(x1, haut, ep), P(x0, haut, ep)], [0, 1, 0], bouts, uBout);
      _poser(lot, [P(x0, pg, -ep), P(x1, pd, -ep), P(x1, pd, ep), P(x0, pg, ep)], [0, -1, 0], bouts, uBout);
      [[0, x0, pg, -1], [n - 1, x1, pd, 1]].forEach(function (q) {
        if (q[0] !== i) return;
        _poser(lot, [P(q[1], q[2], -ep), P(q[1], q[2], ep), P(q[1], haut, ep), P(q[1], haut, -ep)], fois(A, q[3]),
          [[0.2, 0.9, 0], [0.8, 0.9, 0], [0.8, 0.25, 0], [0.2, 0.25, 0]],
          [[numero, 0], [numero + 0.05, 0], [numero + 0.05, haut - q[2]], [numero, haut - q[2]]]);
      });
    }
    // Âme : après les planches, qui la cachent (aucun de ses pixels n'est calculé pour rien).
    const noir = [0, 1, 0], zero = [0, 0];
    [1, -1].forEach(function (s) {
      const z = s * B.ame, yb = y0 + B.pied;
      _poser(lot, [P(0, yb, z), P(l, yb, z), P(l, y1, z), P(0, y1, z)], fois(N, s), [noir, noir, noir, noir],
        [zero, zero, zero, zero]);
    });
    // Pentures, de plus en plus étroites, et leurs clous.
    const F = _fer(lots, "penture" + nom, { pied: y0, fond: 0.44 }), fin = l - 0.03, R = F.etat;
    B.hauts.forEach(function (h, i) {
      const g = bande(i, 0), d = bande(i, fin);
      [1, -1].forEach(function (s) {
        const z = s * B.fer, z0 = s * (B.demi - B.ecart);
        F.piece();
        F.quad(P(0, g[0], z), P(fin, d[0], z), P(fin, d[1], z), P(0, g[1], z), fois(N, s));
        F.quad(P(0, g[1], z0), P(fin, d[1], z0), P(fin, d[1], z), P(0, g[1], z), [0, 1, 0]);
        F.quad(P(0, g[0], z0), P(fin, d[0], z0), P(fin, d[0], z), P(0, g[0], z), [0, -1, 0]);
        F.quad(P(fin, d[0], z0), P(fin, d[1], z0), P(fin, d[1], z), P(fin, d[0], z), A);
        clous.forEach(function (x) {
          if (x < 0.02 || x > fin - 0.02) return;
          const x2 = x + (alea() - 0.5) * 0.012, y = y0 + h * H + (alea() - 0.5) * 0.014;
          const r = B.clou * (0.85 + 0.3 * alea());
          const pointe = P(x2, y, s * B.tete), coins = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
          coins.forEach(function (q, k) {
            const q2 = coins[(k + 1) % 4], a = (q[0] + q2[0]) / 4, v = (q[1] + q2[1]) / 4;
            const m = 0.86 * s, u = R.numero + x2;
            _poser(F.lot, [P(x2 + q[0] * r, y + q[1] * r, z), P(x2 + q2[0] * r, y + q2[1] * r, z), pointe],
              [A[0] * a + N[0] * m, v, A[2] * a + N[2] * m], [[0.5, 0.5, 0.45], [0.5, 0.5, 0.45], [0.98, 0.25, 0.85]],
              [[u, k * 0.1], [u + r, k * 0.1], [u, k * 0.1 + r]]);
          });
        });
      });
    });
  }

  // Maillages de ces pièces dans le volume (vue3dObjets.js > _construireVolume).
  function _ajouterOuvrages(lots, ajouter) {
    if (!lots.metal) return;
    if (lots.metal.p.length) ajouter(lots.metal, _matOuvrage("metal"), 0, "metal");
    if (lots.planches.p.length) ajouter(lots.planches, _matOuvrage("planches"), 0, "porte");
  }

  // Relevé du checkup : triangles par matière, volumes qui en portent, octets sur la carte graphique, temps de dessin
  // des textures dans la page.
  function _etatOuvrages() {
    const e = _e, m = e.enrichi && e.enrichi.ouvrages, r = { metal: 0, planches: 0, volumes: 0 };
    if (!m) return null;
    (e.volPassages || []).forEach(function (v) {
      const l = v.obj ? v.obj.children.filter(function (o) {
        return o.material && (o.material === e.mats.metal || o.material === e.mats.planches);
      }) : [];
      l.forEach(function (o) {
        r[o.material === e.mats.metal ? "metal" : "planches"] += o.geometry.attributes.position.count / 3;
      });
      if (l.length) r.volumes++;
    });
    r.octets = Math.round(((m.metal ? 1 : 0) + (m.bois ? 1 : 0)) * MATIERE.px * MATIERE.px * 4 * 4 / 3);
    r.ms = +DESSINS.ms.toFixed(1);
    return r;
  }

  Object.assign(V, { _ajouterOuvrages, _battantUse, _echelleUsee, _etatOuvrages, _fer, _libererOuvrages, _ouvrager });
})();
