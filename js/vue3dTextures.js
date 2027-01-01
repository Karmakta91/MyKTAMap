/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dTextures.js — textures peintes de la vue 3D (🧱) : roche, parpaing, pierre de taille, sol et ciel de
// carrière, dessinées sur canvas à la première demande et gardées pour la page (_appareils), matériaux qui les
// portent. Coût proportionnel aux pixels : voir les ⚠️ ci-dessous. Partie de la vue 3D : espace partagé et contrats
// en tête de vue3d.js.

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { AMBIANCE, BLOCAGE, CLAVEAU, EBOULIS, HD, LAMPE, ORDRE_SOL, PARPAING, PENOMBRE, PIERRE, REMBLAIS, ROCHE,
    SOL, SOLEIL, _appareils, _appareilsMs, _bois, _moellons, _vignetteNeuve } = V;
  // Définis dans un fichier chargé après celui-ci : liés à la fin du chargement (V.aLier).
  let GABARIT, ORDRE_DALLE, _cleEnrichi, _demonterEnrichi, _enrichirShader, _lampeGreffe, _majSolActif, _majVoiles,
    _matDalle, _matsPente, _montre, _nappeEnrichie, _orienterSoleil, _poserVoile;
  V.aLier.push(function () { ({ GABARIT, ORDRE_DALLE, _cleEnrichi, _demonterEnrichi, _enrichirShader,
    _lampeGreffe, _majSolActif, _majVoiles, _matDalle, _matsPente, _montre, _nappeEnrichie, _orienterSoleil,
    _poserVoile } = V); });
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  const HACHURE_PAS = 0.6;   // m : période des hachures d'une zone inaccessible (sol et rideau)
  // Ciel de carrière (plafond, 🧱 activé ; _cielCarriere) : le banc laissé en place au toit, un joint de
  // stratification presque plan. `fissures` fissures longues en tous sens, bosses douces, taches larges, et peu de
  // traces d'outil (décision produit) : `passes` passes de pic par motif, de grandes plages nues entre elles. Plus
  // gris et plus sombre que le sol : le regard reste en bas. ⚠️ contrat (décision produit) : que des traits OUVERTS
  // (fissures, coups) — un contour fermé (plaque de banc, palier) se répète avec le motif et craquelle le plafond
  // d'une longue galerie. ⚠️ contrat : même `m` que SOL (une seule projection monde pour le sol et le plafond,
  // _dalleTexturee).
  // `trace` : une passe = `coups` coups droits, parallèles entre eux et régulièrement espacés de `pas` m le long
  // d'une rangée, tous à l'une des orientations `angles` (rad : une ou deux dominantes pour tout le motif) ; un
  // coup est long de `long` m (le même à `ecart` près dans sa passe), de rayon `rayon` m, creusé de `creux`
  // (hauteur dessinée) et assombri de `sombre` au fond. 🩸 Coups fins, rectilignes et de creux modéré, exprès : des
  // sillons larges et creux en faisceaux qui convergent se lisent comme les plis d'un tissu froissé, pas comme un
  // travail d'outil.
  const CIEL = { m: SOL.m, px: 256, couleur: "#c1b598", fissures: 11, passes: 6, grain: 0.07, relief: 2.6,
    trace: { angles: [0.55, 2.3], coups: [7, 13], long: [0.16, 0.3], ecart: 0.15, rayon: 0.02, pas: [0.055, 0.08],
      creux: 0.1, sombre: 0.1 }, graine: 89 };
  // 🩸 Sol (carré qui suit, pièces des galeries, sols des voisins : copies) reculé de quelques unités de profondeur :
  // eau (4 cm, profondeur stricte en tube), hachures, rubans et liserés posés dessus gagnent toujours, même quand la
  // profondeur ne sépare plus quelques centimètres (vue d'édition dézoomée : bandes et triangles du sol dans l'eau).
  // ⚠️ Facteur de pente NUL : il vaut un pixel de profondeur, des mètres au loin à angle rasant, et laissait passer
  // les volumes du niveau du dessous à travers le sol.
  const SOL_RECULE = { polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 4 };
  // ⚠️ contrat (décision produit) : le mur en surface fermée (`mur`) est en parpaing, le mur tracé en ligne
  // (`mur-ligne`) en pierre de taille. La forme est portée par le type (isStructurePolylineType).
  // Pilier à bras : la roche des piliers, montée en assises de blocs (_pilierBras) ; 🧱 coupé, le bloc simple.
  const TEXTURE_TYPE = { "pilier-1": "roche", "pilier-2": "roche", "pilier-bras": "roche", "front-1": "roche",
    "front-2": "roche",
    "mur": "parpaing", "mur-ligne": "pierre" };

  // ── Textures des structures (🧱) ──────────────────────────────────────────────────────────────────────

  // Type de structure → "roche" | "parpaing" | "pierre" (TEXTURE_TYPE) | null (couleur unie), en cache pour la vue.
  // Un type perso `cust-…`
  // n'a pas de type de base, seulement la géométrie de son entrée de légende (styleResolver.js > _styleCustom) :
  // en ligne, un front de taille ; en polygone, un pilier (il monte à toute la hauteur comme un pilier, la règle
  // du mur ne vaut que pour les clés `mur` et `mur-ligne`) : roche brute dans les deux cas, s'il est résolu
  // par le canon. Un type inconnu du canon garde sa couleur.
  function _textureDe(type) {
    const e = _e, cache = e.texType || (e.texType = new Map());
    if (cache.has(type)) return cache.get(type);
    let t = Object.prototype.hasOwnProperty.call(TEXTURE_TYPE, type) ? TEXTURE_TYPE[type] : null;
    if (!t && /^cust-/.test(type) && typeof window.ktaResolveStyle === "function" &&
        window.ktaResolveStyle("structures", type)) t = "roche";
    cache.set(type, t);
    return t;
  }

  // Cran de qualité graphique voulu sur l'appareil (config.js > getVue3DQualite ; sans config.js : "bas"), et ce qu'il
  // met en vigueur. ⚠️ contrat : e.textures et e.hd ne s'écrivent qu'ici (_poserQualite), toujours d'après e.qualite.
  function _qualiteVoulue() { return typeof window.getVue3DQualite === "function" ? window.getVue3DQualite() : "bas"; }
  function _poserQualite(cran) {
    const e = _e;
    e.qualite = cran;
    e.textures = cran !== "desactive";
    e.hd = cran === "moyen" || cran === "eleve" || cran === "ultra";
  }
  function _hdActif() { return !!_e && _e.hd === true; }

  // Finesse du dessin : 1, ou HD.px en Textures HD. Taille en pixels d'une texture décrite par O (ROCHE, SOL…).
  // ⚠️ contrat : une longueur écrite en pixels dans un dessin (rayon d'un creux, pas d'une marche, pore) est
  // multipliée par _fin(), jamais le nombre de tirages : le dessin HD est le même, plus fin.
  function _fin() { return _hdActif() ? HD.px : 1; }
  function _px(O) { return O.px * _fin(); }

  // Champ de bruit de valeur répétable n × n (Float32Array, [0, 1]) : grille gx × gy bouclée, interpolation douce,
  // indices et poids précalculés par colonne et par ligne (aucune division ni arrondi par pixel).
  function _champBoucle(alea, gx, gy, n) {
    const grille = new Float32Array(gx * gy), out = new Float32Array(n * n);
    for (let i = 0; i < gx * gy; i++) grille[i] = alea();
    const axe = function (g) {
      const i0 = new Int32Array(n), i1 = new Int32Array(n), w = new Float32Array(n);
      for (let p = 0; p < n; p++) {
        const f = p * g / n, k = Math.floor(f), t = f - k;
        i0[p] = k % g; i1[p] = (k + 1) % g; w[p] = t * t * (3 - 2 * t);
      }
      return { i0: i0, i1: i1, w: w };
    };
    const ax = axe(gx), ay = axe(gy);
    for (let y = 0; y < n; y++) {
      const l0 = ay.i0[y] * gx, l1 = ay.i1[y] * gx, sy = ay.w[y];
      for (let x = 0; x < n; x++) {
        const c0 = ax.i0[x], c1 = ax.i1[x], sx = ax.w[x];
        const a = grille[l0 + c0] + (grille[l0 + c1] - grille[l0 + c0]) * sx;
        const b = grille[l1 + c0] + (grille[l1 + c1] - grille[l1 + c0]) * sx;
        out[y * n + x] = a + (b - a) * sy;
      }
    }
    return out;
  }

  // Appareil répétable de `o.px` px → { couleur, normale } (canvas). `o.assises` : du bas du motif vers
  // le haut, { bas (px), demiLit (px : demi-joint du lit au-dessus), onde ([amplitude px, périodes, phase] | null),
  // blocs: [{ x (px : joint à gauche du bloc), pente (px par px de hauteur), demi (px), teinte [r, g, b] }] } ;
  // le lit d'en haut du motif est celui d'en bas (motif sans couture dans les deux sens).
  // Hauteur : 1 sur la face, descend en `biseau` px vers le joint (arête émoussée), mortier en creux ; normal map
  // tirée de cette hauteur (_carteNormale, force `relief`). 🩸 Le canvas a y vers le bas et la texture v vers le
  // haut (flipY) : la ligne y est écrite à la rangée n − 1 − y, et la pente selon v suit y.
  // ⚠️ Coût proportionnel au nombre de pixels (PARPAING.px, ROCHE.px) : tout ce qui ne dépend pas du pixel est
  // précalculé (lits ondulés par colonne, champs de bruit), aléa du grain par un générateur entier.
  function _appareil(o, alea) {
    const n = o.px, A = o.assises, na = A.length, haut = new Float32Array(n * n);
    const img = new Uint8ClampedArray(n * n * 4), base = new THREE.Color(o.couleur), mo = new THREE.Color(o.mortier);
    const tache = _champBoucle(alea, 8, 8, n), face = _champBoucle(alea, 32, 32, n), lits = _champBoucle(alea, 3, 28, n);
    // Lits (bas de chaque assise, plus le haut du motif = le premier lit + n) par colonne.
    const lit = new Float32Array((na + 1) * n);
    for (let i = 0; i <= na; i++) {
      const a = A[i % na], w = a.onde;
      for (let x = 0; x < n; x++) {
        lit[i * n + x] = a.bas + (i === na ? n : 0) + (w ? w[0] * Math.sin(2 * Math.PI * w[1] * x / n + w[2]) : 0);
      }
    }
    let graine = Math.floor(alea() * 2147483647) | 1;
    const grain = function () { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296; };
    const bR = base.r * 255, bG = base.g * 255, bB = base.b * 255, mR = mo.r * 255, mG = mo.g * 255, mB = mo.b * 255;
    const biseau = o.biseau, bosse = o.bosse, grR = o.grainRelief, grC = o.grain, ta = o.taches, li = o.lits;
    for (let y = 0; y < n; y++) {
      const ligne = (n - 1 - y) * n;
      for (let x = 0; x < n; x++) {
        let yy = y, i = 0;
        if (yy < lit[x]) yy += n;
        while (i < na - 1 && yy >= lit[(i + 1) * n + x]) i++;
        const a = A[i], bas = lit[i * n + x], yc = yy - bas;
        const eLit = Math.min(yc - A[(i + na - 1) % na].demiLit, lit[(i + 1) * n + x] - yy - a.demiLit);
        const blocs = a.blocs;
        let dx = n, demi = 0, k = 0, gauche = n;
        for (let j = 0; j < blocs.length; j++) {
          const b = blocs[j];
          let d = x - b.x - b.pente * yc;
          while (d < 0) d += n;
          while (d >= n) d -= n;
          if (d < gauche) { gauche = d; k = j; }
          const dd = d < n - d ? d : n - d;
          if (dd < dx) { dx = dd; demi = b.demi; }
        }
        const bord = Math.min(dx - demi, eLit), p = y * n + x, o4 = (ligne + x) * 4;
        if (bord < 0) {
          const f = 0.92 + grain() * 0.14;
          haut[p] = 0.05 + grain() * 0.08;
          img[o4] = mR * f; img[o4 + 1] = mG * f; img[o4 + 2] = mB * f;
        } else {
          const t = bord < biseau ? bord / biseau : 1, s = t * t * (3 - 2 * t), te = blocs[k].teinte;
          haut[p] = 0.3 + 0.7 * s + (face[p] - 0.5) * bosse + (grain() - 0.5) * grR;
          const f = (1 - ta / 2 + ta * tache[p]) * (1 + (grain() - 0.5) * grC) * (0.86 + 0.14 * s) *
            (1 + li * (lits[p] - 0.5) * 2);
          img[o4] = bR * te[0] * f; img[o4 + 1] = bG * te[1] * f; img[o4 + 2] = bB * te[2] * f;
        }
        img[o4 + 3] = 255;
      }
    }
    // Pores et éclats : creux ronds, un peu plus sombres.
    for (let p = 0; p < o.pores; p++) {
      const cx = alea() * n, cy = alea() * n, rr = o.pore[0] + alea() * (o.pore[1] - o.pore[0]), pr = alea() * 0.35 + 0.2;
      for (let y = Math.floor(cy - rr); y <= cy + rr; y++) {
        for (let x = Math.floor(cx - rr); x <= cx + rr; x++) {
          const d = Math.hypot(x - cx, y - cy);
          if (d > rr) continue;
          const xx = ((x % n) + n) % n, yy = ((y % n) + n) % n, k = 1 - d / rr, o4 = ((n - 1 - yy) * n + xx) * 4;
          haut[yy * n + xx] -= pr * k;
          for (let c = 0; c < 3; c++) img[o4 + c] *= 1 - 0.25 * k;
        }
      }
    }
    return { couleur: _canvasDe(img, n), normale: _carteNormale(haut, n, o.relief) };
  }

  // Pixels RVBA (n × n) → canvas.
  function _canvasDe(img, n) {
    const cv = document.createElement("canvas");
    cv.width = n; cv.height = n;
    const ctx = cv.getContext("2d"), id = ctx.createImageData(n, n);
    id.data.set(img);
    ctx.putImageData(id, 0, 0);
    return cv;
  }

  // Normal map d'un champ de hauteur n × n (rangée 0 = bas de la texture, v vers le haut) : différences centrées
  // bouclées (motif sans couture), force `s` ; écrite à l'endroit du canvas de couleur (flipY). Partagée par
  // l'appareil (parpaing) et la roche brute.
  function _carteNormale(haut, n, s) {
    const cv = document.createElement("canvas");
    cv.width = n; cv.height = n;
    const ctx = cv.getContext("2d"), id = ctx.createImageData(n, n), dn = id.data;
    for (let y = 0; y < n; y++) {
      const yb = ((y + n - 1) % n) * n, yh = ((y + 1) % n) * n;
      for (let x = 0; x < n; x++) {
        const nx = (haut[y * n + (x + n - 1) % n] - haut[y * n + (x + 1) % n]) * s;
        const ny = (haut[yb + x] - haut[yh + x]) * s, l = Math.sqrt(nx * nx + ny * ny + 1);
        const o4 = ((n - 1 - y) * n + x) * 4;
        dn[o4] = (nx / l * 0.5 + 0.5) * 255; dn[o4 + 1] = (ny / l * 0.5 + 0.5) * 255;
        dn[o4 + 2] = (1 / l * 0.5 + 0.5) * 255; dn[o4 + 3] = 255;
      }
    }
    ctx.putImageData(id, 0, 0);
    return cv;
  }

  // Creux rond de rayon r px dans C = { n, creux, sombre } (fissure, trace d'outil) : le plus profond gardé par pixel,
  // jamais la somme des passages ; motif bouclé.
  function _creuser(C, x, y, r, prof, assomb) {
    const n = C.n;
    for (let yy = Math.floor(y - r); yy <= y + r; yy++) {
      for (let xx = Math.floor(x - r); xx <= x + r; xx++) {
        const d = Math.hypot(xx - x, yy - y);
        if (d > r) continue;
        const p = (((yy % n) + n) % n) * n + (((xx % n) + n) % n), s = 1 - d / r;
        C.creux[p] = Math.max(C.creux[p], prof * s);
        C.sombre[p] = Math.max(C.sombre[p], assomb * s);
      }
    }
  }

  // Fissure dans C (_creuser) : fine, presque droite, partie de (x, y) px vers l'angle a, longue de l px, large de
  // w0 px au départ, qui s'amincit ; une branche parfois. `f` : force du creux et de son ombre (1 = roche brute).
  // Pas de C.q / 2 px (C.q : finesse du dessin, _fin) : autant de pas, donc de tirages, à toute finesse.
  function _fissurer(C, alea, x, y, a, l, w0, f) {
    const pas = 0.5 * C.q;
    for (let s = 0; s < l; s += pas) {
      a += (alea() - 0.5) * 0.18;
      x += Math.cos(a) * pas; y += Math.sin(a) * pas;
      _creuser(C, x, y, w0 * (1 - s / l) + pas, 0.25 * f, 0.22 * f);
      if (alea() < 0.004) {
        _fissurer(C, alea, x, y, a + (alea() < 0.5 ? -1 : 1) * (0.5 + alea() * 0.5), (l - s) * 0.4, w0 * 0.6, f);
      }
    }
  }

  // Sol de carrière (SOL) : calcaire damé en bosses douces à quatre échelles, plages de terre (masque à deux
  // échelles, bord irrégulier : à peine plus sombres, plus lisses, un peu en creux), cailloutis (éclats de calcaire ovales en
  // relief, gardés selon un semis à grande échelle : serrés par plages, absents ailleurs), grain fin.
  // → { couleur, normale } (canvas n × n). 🩸 Hauteur en v vers le haut (comme _appareil) : ligne y écrite à n − 1 − y.
  function _solDame(alea) {
    const S = SOL, n = _px(S), k = n / S.m, haut = new Float32Array(n * n), eclat = new Float32Array(n * n);
    const ton = new Float32Array(n * n);
    const large = _champBoucle(alea, 5, 5, n), moyen = _champBoucle(alea, 11, 11, n);
    const fin = _champBoucle(alea, 28, 28, n), tres = _champBoucle(alea, 72, 72, n);
    const terreA = _champBoucle(alea, 7, 7, n), terreB = _champBoucle(alea, 19, 19, n);
    const semis = _champBoucle(alea, 8, 8, n);
    // Seuil du masque de terre : la part SOL.terrePart la plus haute du champ (mesurée, pas supposée).
    const masque = new Float32Array(n * n);
    for (let p = 0; p < n * n; p++) masque[p] = 0.6 * terreA[p] + 0.4 * terreB[p];
    const seuil = Float32Array.from(masque).sort()[Math.floor(n * n * (1 - S.terrePart))];
    for (let c = 0; c < S.cailloux; c++) {
      const cx = alea() * n, cy = alea() * n, r = (S.caillou[0] + alea() * alea() * (S.caillou[1] - S.caillou[0])) * k;
      const a = alea() * Math.PI, al = 0.55 + alea() * 0.45, t = 0.88 + alea() * 0.2, garde = alea();
      if (garde > semis[Math.floor(cy) * n + Math.floor(cx)] * 1.5 - 0.25) continue;
      const ca = Math.cos(a), sa = Math.sin(a), R = Math.ceil(r) + 1, sail = 0.1 + 0.22 * r / (S.caillou[1] * k);
      for (let yy = Math.floor(cy - R); yy <= cy + R; yy++) {
        for (let xx = Math.floor(cx - R); xx <= cx + R; xx++) {
          const qx = xx - cx, qy = yy - cy, u = (qx * ca + qy * sa) / r, v = (qy * ca - qx * sa) / (r * al);
          const d = u * u + v * v;
          if (d >= 1) continue;
          const p = (((yy % n) + n) % n) * n + (((xx % n) + n) % n), h = sail * (1 - d);
          if (h > eclat[p]) { eclat[p] = h; ton[p] = t; }
        }
      }
    }
    const img = new Uint8ClampedArray(n * n * 4), base = new THREE.Color(S.couleur), terre = new THREE.Color(S.terre);
    const pierre = new THREE.Color(S.eclat);
    let graine = Math.floor(alea() * 2147483647) | 1;
    const grain = function () { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296; };
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = y * n + x, o4 = ((n - 1 - y) * n + x) * 4;
        const e = (masque[p] - seuil) / 0.16 + 0.5, pl = e <= 0 ? 0 : e >= 1 ? 1 : e * e * (3 - 2 * e);
        const mt = S.terreForce * pl, masse = 0.5 * large[p] + 0.3 * moyen[p] + 0.2 * fin[p];
        haut[p] = (0.34 * moyen[p] + 0.2 * fin[p] + 0.1 * tres[p]) * (1 - 0.42 * pl) - 0.035 * pl + eclat[p];
        const f = (1 - S.nuance + S.nuance * masse) * (1 + (grain() - 0.5) * S.grain);
        const ke = Math.min(1, eclat[p] * 9), fe = ke * ton[p];
        let r0 = base.r + (terre.r - base.r) * mt, g0 = base.g + (terre.g - base.g) * mt;
        let b0 = base.b + (terre.b - base.b) * mt;
        r0 = (r0 * (1 - ke) + pierre.r * fe) * f; g0 = (g0 * (1 - ke) + pierre.g * fe) * f;
        b0 = (b0 * (1 - ke) + pierre.b * fe) * f;
        img[o4] = r0 * 255; img[o4 + 1] = g0 * 255; img[o4 + 2] = b0 * 255; img[o4 + 3] = 255;
      }
    }
    return { couleur: _canvasDe(img, n), normale: _carteNormale(haut, n, S.relief * _fin()) };
  }

  // Ciel de carrière (CIEL) : le banc de calcaire laissé au toit, presque plan. Bosses douces à deux échelles,
  // fissures longues en tous sens, quelques passes de pic (rangées de coups courts, droits, parallèles et
  // régulièrement espacés, obliques à leur rangée ; CIEL.trace), taches larges (humidité, fumée de lampe). Aucun
  // contour fermé (contrat de CIEL).
  // → { couleur, normale (canvas n × n), traces: { passes, coups, orientations } (relevé du checkup) }.
  // 🩸 Hauteur en v vers le haut (comme _appareil) : ligne y écrite à n − 1 − y.
  function _cielCarriere(alea) {
    const T = CIEL, n = _px(T), k = n / T.m, q = _fin(), haut = new Float32Array(n * n), sombre = new Float32Array(n * n);
    const creux = new Float32Array(n * n);
    const moyen = _champBoucle(alea, 11, 11, n), fin = _champBoucle(alea, 34, 34, n);
    const tache = _champBoucle(alea, 3, 3, n), tache2 = _champBoucle(alea, 9, 9, n);
    for (let p = 0; p < n * n; p++) haut[p] = 0.22 * moyen[p] + 0.14 * fin[p];
    const C = { n: n, q: q, creux: creux, sombre: sombre };
    for (let f = 0; f < T.fissures; f++) {
      _fissurer(C, alea, alea() * n, alea() * n, alea() * 2 * Math.PI, (0.5 + alea() * 1.3) * k,
        (0.3 + alea() * 0.4) * q, 0.5);
    }
    const R = T.trace, tire = function (b) { return b[0] + alea() * (b[1] - b[0]); };
    const traces = { passes: T.passes, coups: 0, orientations: [] };
    for (let g = 0; g < T.passes; g++) {
      // Une passe : même orientation, même pas et (à peu près) même longueur pour tous ses coups ; la rangée court
      // en travers des coups, à 60–80° d'eux (coups obliques à leur rangée).
      const dominante = Math.floor(alea() * R.angles.length), a = R.angles[dominante] + (alea() - 0.5) * 0.12;
      if (traces.orientations.indexOf(dominante) < 0) traces.orientations.push(dominante);
      const rg = a + (alea() < 0.5 ? -1 : 1) * (1.05 + alea() * 0.35), nb = Math.round(tire(R.coups));
      const pas = tire(R.pas) * k, l0 = tire(R.long) * k, ca = Math.cos(a), sa = Math.sin(a);
      let ox = alea() * n, oy = alea() * n;
      traces.coups += nb;
      for (let i = 0; i < nb; i++) {
        const l = l0 * (1 + (alea() - 0.5) * 2 * R.ecart), f = 0.75 + alea() * 0.25;
        // Coup droit, plein sur toute sa longueur, effilé aux deux bouts seulement.
        for (let s = 0; s < l; s += 0.5 * q) {
          const t = Math.min(1, 5 * Math.min(s, l - s) / l);
          _creuser(C, ox + ca * s, oy + sa * s, R.rayon * k * (0.6 + 0.4 * t), R.creux * f * t, R.sombre * f * t);
        }
        ox += Math.cos(rg) * pas; oy += Math.sin(rg) * pas;
      }
    }
    const img = new Uint8ClampedArray(n * n * 4), base = new THREE.Color(T.couleur);
    let graine = Math.floor(alea() * 2147483647) | 1;
    const grain = function () { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296; };
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = y * n + x, o4 = ((n - 1 - y) * n + x) * 4;
        haut[p] -= creux[p];
        const f = (0.81 + 0.2 * tache[p]) * (0.94 + 0.12 * tache2[p]) * (1 - sombre[p]) *
          (1 + (grain() - 0.5) * T.grain);
        img[o4] = base.r * 255 * f; img[o4 + 1] = base.g * 255 * f;
        img[o4 + 2] = base.b * 255 * f * (1.02 - 0.04 * tache2[p]);
        img[o4 + 3] = 255;
      }
    }
    return { couleur: _canvasDe(img, n), normale: _carteNormale(haut, n, T.relief * q), traces: traces };
  }

  // Roche brute (piliers et fronts : la masse calcaire laissée en place, jamais appareillée) : relief en bosses à
  // trois échelles (champs bouclés), nuances de calcaire en taches larges, strates horizontales discrètes et
  // ondulées, fissures en creux (marches aléatoires bouclées) et traces d'outil en passes de coups parallèles
  // (ROCHE.pic : rangées de coups de pic courts, serrés, obliques ; ROCHE.lance : longues stries presque
  // verticales). Aucun joint, aucun bloc. Motif de ROCHE.m mètres (décalé par structure) : sans joints la répétition
  // se voit plus, d'où un motif plus grand que celui du parpaing et deux échelles de taches.
  // → { couleur, normale (canvas n × n), traces: { pic: { passes, coups, orientations }, lance: { passes, coups,
  // penteMax } } (relevé du checkup) }. 🩸 Hauteur en v vers le haut (comme _appareil) : ligne y écrite à n − 1 − y.
  function _rocheBrute(alea) {
    const R = ROCHE, n = _px(R), k = n / R.m, q = _fin(), haut = new Float32Array(n * n), sombre = new Float32Array(n * n);
    const creux = new Float32Array(n * n);
    const gros = _champBoucle(alea, 5, 5, n), moyen = _champBoucle(alea, 14, 14, n);
    const fin = _champBoucle(alea, 40, 40, n);
    const tache = _champBoucle(alea, 4, 4, n), tache2 = _champBoucle(alea, 11, 11, n);
    const onde = _champBoucle(alea, 3, 9, n), voile = _champBoucle(alea, 7, 3, n);
    // Bosses : trois échelles ; la grosse en valeur absolue recentrée (crêtes et cuvettes de la masse taillée).
    for (let p = 0; p < n * n; p++) {
      const g = 1 - Math.abs(gros[p] * 2 - 1);
      haut[p] = 0.5 * g + 0.32 * moyen[p] + 0.18 * fin[p];
    }
    // Strates : lits horizontaux tous les R.strate m, ondulés, visibles par endroits seulement (voile).
    const ns = Math.max(1, Math.round(R.m / R.strate)), lit = R.lit * k;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = y * n + x, f = (((y + (onde[p] - 0.5) * R.onde * k) * ns / n) % 1 + 1) % 1;
        const d = Math.min(f, 1 - f) * n / ns, v = Math.max(0, voile[p] * 2 - 0.7);
        if (d >= lit * 2) continue;
        const s = (1 - d / (lit * 2)) * v;
        creux[p] = Math.max(creux[p], 0.05 * s);
        sombre[p] += 0.05 * s;
      }
    }
    // Fissures : surtout verticales.
    const C = { n: n, q: q, creux: creux, sombre: sombre };
    for (let f = 0; f < R.fissures; f++) {
      _fissurer(C, alea, alea() * n, alea() * n, Math.PI / 2 + (alea() - 0.5) * 0.9, (0.3 + alea() * 0.9) * k,
        (0.3 + alea() * 0.4) * q, R.fissure);
    }
    // Traces d'outil. Un coup : droit, de (x, y) vers l'angle a, long de l px, effilé aux deux bouts.
    const tire = function (b) { return b[0] + alea() * (b[1] - b[0]); };
    const coup = function (O, x, y, a, l, f) {
      const ca = Math.cos(a), sa = Math.sin(a), r = Math.max(0.8 * q, O.rayon * k);
      for (let s = 0; s < l; s += 0.5 * q) {
        const t = Math.min(1, 4 * Math.min(s, l - s) / l);
        _creuser(C, x + ca * s, y + sa * s, r * (0.6 + 0.4 * t), O.creux * f * t, O.sombre * f * t);
      }
    };
    const traces = { fissures: R.fissures, pic: { passes: R.pic.passes, coups: 0, orientations: [] },
      lance: { passes: R.lance.passes, coups: 0, penteMax: 0 } };
    // Passes de pic : rangées superposées de coups obliques, même orientation, même pas et même longueur (à
    // `ecart` près) pour toute la passe ; la rangée court presque à l'horizontale.
    for (let g = 0; g < R.pic.passes; g++) {
      const O = R.pic, dominante = alea() < 0.7 ? 0 : O.angles.length - 1, a = O.angles[dominante] + (alea() - 0.5) * 0.1;
      if (traces.pic.orientations.indexOf(dominante) < 0) traces.pic.orientations.push(dominante);
      const rg = (alea() - 0.5) * 0.3, nb = Math.round(tire(O.coups)), pas = tire(O.pas) * k, l0 = tire(O.long) * k;
      const rangs = Math.round(tire(O.rangs)), haut0 = l0 * Math.abs(Math.sin(a));
      let rx = alea() * n, ry = alea() * n;
      for (let j = 0; j < rangs; j++) {
        for (let i = 0; i < nb; i++) {
          coup(O, rx + Math.cos(rg) * pas * i, ry + Math.sin(rg) * pas * i, a, l0 * (1 + (alea() - 0.5) * 2 * O.ecart),
            0.7 + alea() * 0.3);
        }
        traces.pic.coups += nb;
        rx += (alea() - 0.5) * pas + haut0 * Math.cos(a) / Math.abs(Math.sin(a));
        ry += haut0 * (0.95 + alea() * 0.2);
      }
    }
    // Passes de lance : quelques longues stries droites, parallèles, presque verticales, côte à côte.
    for (let g = 0; g < R.lance.passes; g++) {
      const O = R.lance, pente = (alea() - 0.5) * 2 * O.pente, a = Math.PI / 2 + pente, nb = Math.round(tire(O.coups));
      const pas = tire(O.pas) * k, l0 = tire(O.long) * k, ox = alea() * n, oy = alea() * n;
      traces.lance.penteMax = Math.max(traces.lance.penteMax, Math.abs(pente));
      traces.lance.coups += nb;
      for (let i = 0; i < nb; i++) {
        coup(O, ox + pas * i * (0.9 + alea() * 0.2), oy + (alea() - 0.5) * O.ecart * l0,
          a, l0 * (1 + (alea() - 0.5) * 2 * O.ecart), 0.7 + alea() * 0.3);
      }
    }
    for (let p = 0; p < n * n; p++) haut[p] -= creux[p];
    const img = new Uint8ClampedArray(n * n * 4), base = new THREE.Color(R.couleur);
    let graine = Math.floor(alea() * 2147483647) | 1;
    const grain = function () { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296; };
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = y * n + x, o4 = ((n - 1 - y) * n + x) * 4;
        const t = (0.86 + 0.2 * tache[p]) * (0.94 + 0.12 * tache2[p]), chaud = tache2[p];
        const f = t * (0.9 + 0.2 * haut[p]) * (1 - sombre[p]) * (1 + (grain() - 0.5) * R.grain);
        img[o4] = base.r * 255 * f * (0.99 + 0.03 * chaud);
        img[o4 + 1] = base.g * 255 * f;
        img[o4 + 2] = base.b * 255 * f * (1.01 - 0.05 * chaud);
        img[o4 + 3] = 255;
      }
    }
    for (let p = 0; p < n * n; p++) haut[p] += (grain() - 0.5) * 0.02;
    return { couleur: _canvasDe(img, n), normale: _carteNormale(haut, n, R.relief * q), traces: traces };
  }

  // Pierraille (REMBLAIS, EBOULIS) : sol de terre et de sable (bruit à trois échelles, grains clairs), cailloux et
  // blocs anguleux. Un bloc = intersection de demi-plans (o.facettes) autour d'un centre, allongé selon un axe tiré :
  // toujours convexe, arêtes droites. Hauteur en facettes (pente propre à chaque face, plateau au sommet) : les
  // arêtes accrochent la lampe par la normal map. Saillie selon la taille de la classe : un bloc dépasse plus qu'un
  // gravier, le pied de chacun reste sous la terre (à moitié enfoui) ; liseré de terre plus sombre autour. On garde
  // la plus haute surface par pixel : les blocs se recouvrent comme un tas. `o.fissures` : fissures par gros bloc.
  // → { couleur, normale } (canvas n × n). 🩸 Hauteur en v vers le haut (comme _appareil) : ligne y écrite à n − 1 − y.
  // ⚠️ Coût proportionnel à la surface des blocs × facettes : borné par `tailles` (~10 ms au PC par texture).
  function _pierraille(o, alea) {
    const n = _px(o), k = n / o.m, q = _fin(), img = new Uint8ClampedArray(n * n * 4);
    const S = { n: n, haut: new Float32Array(n * n), bloc: new Int32Array(n * n).fill(-1),
      ombre: new Float32Array(n * n), eclat: new Float32Array(n * n) };
    const haut = S.haut, bloc = S.bloc, ombre = S.ombre, eclat = S.eclat;
    const t1 = _champBoucle(alea, 6, 6, n), t2 = _champBoucle(alea, 22, 22, n), t3 = _champBoucle(alea, 64, 64, n);
    const terre = new THREE.Color(o.terre), pierre = new THREE.Color(o.pierre);
    let graine = Math.floor(alea() * 2147483647) | 1;
    const grain = function () { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296; };
    for (let p = 0; p < n * n; p++) haut[p] = 0.1 * t1[p] + 0.06 * t2[p] + 0.05 * t3[p];
    const teintes = [], hmax = o.tailles[o.tailles.length - 1][1], nfMax = o.facettes[1];
    // Un bloc : facettes en tableaux typés réutilisés (le tracé, _poserBloc, est appelé des centaines de fois).
    const B = { nf: 0, nx: new Float64Array(nfMax), ny: new Float64Array(nfMax), d: new Float64Array(nfMax),
      pente: new Float64Array(nfMax), ton: new Float64Array(nfMax), fis: new Float64Array(5 * o.fissures), nfis: 0,
      cx: 0, cy: 0, r: 0, sail: 0, gx: 0, gy: 0, id: 0 };
    // Des plus gros aux plus petits : un gravier tiré sur un bloc ne le recouvre que s'il le dépasse.
    for (let c = o.tailles.length - 1; c >= 0; c--) {
      const T = o.tailles[c], nb = Math.round(T[2] * (0.75 + alea() * 0.5));
      for (let b = 0; b < nb; b++, B.id++) {
        const r = (T[0] + alea() * (T[1] - T[0])) * k;
        B.r = r; B.cx = alea() * n; B.cy = alea() * n;
        B.nf = o.facettes[0] + Math.floor(alea() * (nfMax - o.facettes[0] + 1));
        const axe = alea() * Math.PI, al = 1 + alea() * o.allonge, a0 = alea() * 2 * Math.PI;
        for (let f = 0; f < B.nf; f++) {
          const a = a0 + (f + (alea() - 0.5) * 0.7) * 2 * Math.PI / B.nf;
          B.nx[f] = Math.cos(a); B.ny[f] = Math.sin(a);
          B.d[f] = r * (0.75 + alea() * 0.35) * (1 + (al - 1) * Math.abs(Math.cos(a - axe)));
          B.pente[f] = (0.6 + alea() * 1.1) / Math.max(1.5 * q, r * 0.45);
          B.ton[f] = 0.8 + alea() * 0.3;
        }
        // Saillie : part de la classe, plus la taille dans la classe ; plateau un peu incliné.
        B.sail = T[3] * (0.25 + 0.75 * r / (hmax * k)) * (0.8 + alea() * 0.4);
        B.gx = (alea() - 0.5) * 0.3 / r; B.gy = (alea() - 0.5) * 0.3 / r;
        const t = 0.86 + alea() * 0.18, chaud = alea(), gris = alea() < 0.3;
        teintes.push(gris ? [t * 0.96, t * 0.97, t] : [t * (1 + 0.04 * chaud), t, t * (0.95 - 0.06 * chaud)]);
        // Fissures des plus gros : droites, à un écart tiré du centre, sur une longueur tirée (cassure partielle).
        B.nfis = c === o.tailles.length - 1 ? o.fissures : 0;
        for (let f = 0; f < B.nfis; f++) {
          const a = alea() * Math.PI;
          B.fis[5 * f] = Math.cos(a); B.fis[5 * f + 1] = Math.sin(a);
          B.fis[5 * f + 2] = (alea() - 0.5) * r * 0.9; B.fis[5 * f + 3] = (0.6 + alea() * 0.6) * q;
          B.fis[5 * f + 4] = r * (0.3 + alea() * 0.7);
        }
        _poserBloc(B, S);
      }
    }
    // Grains de sable clairs dans la terre.
    const sable = new Uint8Array(n * n);
    for (let s = 0; s < o.sable * q * q; s++) sable[Math.floor(grain() * n * n)] = 1;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = y * n + x, o4 = ((n - 1 - y) * n + x) * 4, b = bloc[p];
        let r0, g0, b0;
        if (b >= 0) {
          const te = teintes[b], f = eclat[p] * (1 + (grain() - 0.5) * 0.08) * (0.94 + 0.12 * t3[p]);
          r0 = pierre.r * te[0] * f; g0 = pierre.g * te[1] * f; b0 = pierre.b * te[2] * f;
        } else {
          let f = (0.8 + 0.3 * t1[p]) * (0.9 + 0.2 * t2[p]) * (1 + (grain() - 0.5) * 0.16) * (1 - 0.3 * ombre[p]);
          if (sable[p]) f *= 1.35;
          r0 = terre.r * f; g0 = terre.g * f; b0 = terre.b * f;
          haut[p] += 0.04 * ombre[p] + (sable[p] ? 0.03 : 0);
        }
        img[o4] = r0 * 255; img[o4 + 1] = g0 * 255; img[o4 + 2] = b0 * 255; img[o4 + 3] = 255;
      }
    }
    return { couleur: _canvasDe(img, n), normale: _carteNormale(haut, n, o.relief * q) };
  }

  // Trace un bloc B (_pierraille) dans S : hauteur en facettes, plus haute surface gardée par pixel (bloc, éclat de
  // la facette), liseré de terre sombre (ombre) jusqu'à `lis` px autour. Motif bouclé (indices modulo n).
  function _poserBloc(B, S) {
    const n = S.n, haut = S.haut, nf = B.nf, nx = B.nx, ny = B.ny, d = B.d, pente = B.pente, fis = B.fis;
    let dmax = 0;
    for (let f = 0; f < nf; f++) dmax = Math.max(dmax, d[f]);
    const lis = Math.max(_fin(), B.r * 0.18), R = Math.ceil(dmax + lis) + 1, cx = B.cx, cy = B.cy;
    for (let yy = Math.floor(cy - R); yy <= cy + R; yy++) {
      const qy = yy - cy, ligne = (((yy % n) + n) % n) * n;
      for (let xx = Math.floor(cx - R); xx <= cx + R; xx++) {
        const qx = xx - cx;
        let dm = Infinity, fm = 0, h = Infinity;
        for (let f = 0; f < nf && dm > -lis; f++) {
          const e = d[f] - (qx * nx[f] + qy * ny[f]);
          if (e < dm) dm = e;
          const hf = e * pente[f];
          if (hf < h) { h = hf; fm = f; }
        }
        if (dm <= -lis) continue;
        const p = ligne + (((xx % n) + n) % n);
        if (dm < 0) {
          const o = 1 + dm / lis;
          if (o > S.ombre[p]) S.ombre[p] = o;
          continue;
        }
        const hc = h < 1 ? h : 1;
        let v = 0.2 + B.sail * (hc + qx * B.gx + qy * B.gy), fond = B.ton[fm] * (0.9 + 0.1 * hc);
        for (let f = 0; f < B.nfis; f++) {
          const w = fis[5 * f + 3], df = Math.abs(qx * fis[5 * f] + qy * fis[5 * f + 1] - fis[5 * f + 2]);
          if (df < w && Math.abs(qy * fis[5 * f] - qx * fis[5 * f + 1]) < fis[5 * f + 4]) { v -= 0.2 * (1 - df / w); fond *= 0.55 + 0.45 * df / w; }
        }
        if (v <= haut[p]) continue;
        haut[p] = v;
        S.bloc[p] = B.id;
        S.eclat[p] = fond;
      }
    }
  }

  // Assises d'une pierre de taille de carrière (PIERRE) : hauteurs tirées dont la somme fait le motif, blocs de
  // longueur tirée partant d'un décalage tiré (joints jamais alignés d'une assise à l'autre), joints irréguliers.
  function _assisesPierre(alea) {
    const P = PIERRE, q = _fin(), k = _px(P) / P.m, A = [], tire = function (b) { return b[0] + alea() * (b[1] - b[0]); };
    for (let y = 0; y < P.m - 1e-6;) {
      let h = tire(P.assise);
      const reste = P.m - y;
      if (reste - h < P.assise[0]) h = reste > P.assise[1] ? reste / 2 : reste;
      const blocs = [], dec = alea() * P.m;
      for (let x = 0; ;) {
        const t = 0.86 + alea() * 0.16, chaud = alea(), gris = alea() < 0.2;
        blocs.push({ x: ((dec + x) % P.m) * k, pente: (alea() - 0.5) * 2 * P.pente, demi: tire(P.joint) * k / 2,
          teinte: gris ? [t * 0.95, t * 0.97, t * 1.0] : [t * (1 + 0.03 * chaud), t, t * (0.97 - 0.05 * chaud)] });
        x += tire(P.bloc);
        if (P.m - x < P.bloc[0] * 0.8) break;
      }
      A.push({ bas: y * k, demiLit: tire(P.joint) * k / 2,
        onde: [(0.4 + alea() * 0.6) * P.onde * k, 1 + Math.floor(alea() * 3), alea() * 2 * Math.PI], blocs: blocs });
      y += h;
    }
    return { assises: A, couleur: P.couleur, mortier: P.mortier, biseau: P.biseau * k, relief: P.relief * q,
      bosse: 0.12, grainRelief: 0.06, taches: 0.16, grain: 0.08, lits: 0.05, pores: 120, pore: [0.6 * q, 1.8 * q],
      px: _px(P) };
  }

  // Assises de parpaings (PARPAING) : blocs réguliers posés à joints croisés (demi-bloc de décalage).
  function _assisesParpaing(alea) {
    const P = PARPAING, q = _fin(), k = _px(P) / P.m, A = [], nl = Math.round(P.m / P.l);
    for (let i = 0; i < Math.round(P.m / P.h); i++) {
      const blocs = [];
      for (let j = 0; j < nl; j++) {
        const t = 0.92 + alea() * 0.13;
        blocs.push({ x: (j * P.l + (i % 2) * P.l / 2) * k, pente: 0, demi: P.joint * k / 2, teinte: [t, t, t * 1.01] });
      }
      A.push({ bas: i * P.h * k, demiLit: P.joint * k / 2, onde: null, blocs: blocs });
    }
    return { assises: A, couleur: P.couleur, mortier: P.mortier, biseau: P.biseau * k, relief: P.relief * q,
      bosse: 0.08, grainRelief: 0.14, taches: 0.1, grain: 0.2, lits: 0, pores: 550, pore: [0.6 * q, 1.8 * q],
      px: _px(P) };
  }

  // Matériaux roche et parpaing, faits à la première structure texturée (aucun coût si l'interrupteur est coupé) :
  // couleur + normal map, couleurs des sommets (2e masse de la roche, ombre de contact : OMBRE_CONTACT). Normal map plutôt que bump map : une seule lecture par pixel, et la pente est calculée une
  // fois ici (une bump map relit la hauteur trois fois par pixel et scintille au loin avec les mipmaps). Parpaing
  // reculé en profondeur comme les murs (contrat de _estMur). Textures libérées à la fermeture (_demonter) ; les
  // canvas dessinés restent pour la page (_appareils, 1 Mo) : seule la première ouverture paie le dessin.
  function _matsTextures() {
    const e = _e;
    if (e.mats.roche) return;
    const t0 = performance.now();
    const fab = function (nom, dessin, O, recule) {
      const o = { vertexColors: true };
      if (recule) Object.assign(o, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      return _habillerSiLu(_detailler(new THREE.MeshLambertMaterial(o), O.m, recule ? "macon" : "roche"), nom, dessin,
        O.graine);
    };
    e.mats.roche = fab("roche", _rocheBrute, ROCHE, false);
    e.mats.parpaing = fab("parpaing", function (alea) { return _appareil(_assisesParpaing(alea), alea); },
      PARPAING, true);
    e.msTextures = performance.now() - t0;
  }

  // Matériau des murs tracés en ligne (🧱, MUR_PIERRE), fait au premier d'entre eux : la carte et le relief de la
  // pierre de taille des parois (e.texPierre) — ni dessin, ni texture de plus. Reculé en profondeur comme les murs
  // (contrat de _estMur), faces avant seules comme la roche et le parpaing : le même programme qu'eux.
  // ⚠️ contrat : il suit la carte des parois (_suivreMurPierre), redessinée quand la finesse change (Textures HD).
  function _matMurPierre() {
    const e = _e;
    _paroiTexturee();
    if (!e.mats.murPierre) {
      e.mats.murPierre = _detailler(new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true,
        polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), PIERRE.m, "macon");
      _suivreMurPierre();
    }
    return e.mats.murPierre;
  }

  function _suivreMurPierre() {
    const e = _e, m = e.mats.murPierre, t = e.texPierre;
    if (!m || !t || m.map === t.couleur) return;
    m.map = t.couleur;
    m.normalMap = t.normale;
    m.needsUpdate = true;
  }

  // Matériau d'une zone texturée (🧱) : `remblais` (REMBLAIS) ou `eboulis` (effondrement, EBOULIS), un seul par type
  // pour toutes les tuiles et les trois rendus, fait à la première zone de ce type (aucun coût sans elle ni 🧱
  // coupé). Couleur + normal map comme la roche, jamais teinté par la légende ; libéré avec la vue (_demonter).
  function _matZone(cle) {
    const e = _e;
    if (e.mats[cle]) return e.mats[cle];
    const t0 = performance.now(), P = cle === "remblais" ? REMBLAIS : EBOULIS;
    e.mats[cle] = _habillerSiLu(_detailler(new THREE.MeshLambertMaterial({}), P.m, cle), cle,
      function (alea) { return _pierraille(P, alea); }, P.graine);
    e.msZones = (e.msZones || 0) + performance.now() - t0;
    return e.mats[cle];
  }

  // Matériau des claveaux d'un arc (🧱), fait au premier arc texturé : planche de pierres dressées (CLAVEAU),
  // couleur + normal map, teinte et nuance par sommet ; suit les Textures HD comme la roche (_habiller, _detailler).
  function _matClaveau() {
    const e = _e;
    if (e.mats.claveau) return e.mats.claveau;
    const t0 = performance.now();
    e.mats.claveau = _habiller(_detailler(new THREE.MeshLambertMaterial({ vertexColors: true }), CLAVEAU.m),
      "claveau", _pierresDressees, CLAVEAU.graine);
    e.msClaveau = performance.now() - t0;
    return e.mats.claveau;
  }

  // Matériau du tympan des arcs (🧱), fait au premier arc texturé : moellons de blocage (BLOCAGE), couleur + normal
  // map, teinte par sommet ; suit les Textures HD comme la roche (_habiller, _detailler).
  function _matBlocage() {
    const e = _e;
    if (e.mats.blocage) return e.mats.blocage;
    const t0 = performance.now();
    e.mats.blocage = _habiller(_detailler(new THREE.MeshLambertMaterial({ vertexColors: true }), BLOCAGE.m),
      "blocage", _moellonsBruts, BLOCAGE.graine);
    e.msBlocage = performance.now() - t0;
    return e.mats.blocage;
  }

  // Maçonnerie de moellons (BLOCAGE) : un germe par moellon, rangé en assises approximatives puis décalé ; chaque
  // pixel appartient au germe le plus proche, la distance étant rapportée à la taille du moellon et arrondie aux
  // angles (norme 4 : des pavés aux coins ronds, de tailles inégales, lits qui ondulent, mortier plus large là où
  // trois moellons se touchent) ; l'écart au second plus proche donne le joint (large, en creux, mortier grenu) et
  // le bombé de la face. Contours tordus par deux champs de bruit ; face gauchie (pente propre à chaque moellon),
  // bosselée, teinte tirée par moellon. Motif sans couture (distances bouclées).
  // → { couleur, normale } (canvas n × n). 🩸 Hauteur en v vers le haut (comme _appareil) : ligne y écrite à n − 1 − y.
  // ⚠️ Coût : neuf germes lus par pixel, jamais tous — ceux de son assise et des deux voisines, à sa colonne et de
  // part et d'autre (tables par ligne et par colonne).
  function _moellonsBruts(alea) {
    const B = BLOCAGE, n = _px(B), k = n / B.m, q = _fin(), tire = function (b) { return b[0] + alea() * (b[1] - b[0]); };
    const haut = new Float32Array(n * n), img = new Uint8ClampedArray(n * n * 4);
    const base = new THREE.Color(B.couleur), mo = new THREE.Color(B.mortier);
    const tache = _champBoucle(alea, 6, 6, n), face = _champBoucle(alea, 26, 26, n), fin = _champBoucle(alea, 60, 60, n);
    const tx = _champBoucle(alea, 12, 12, n), ty = _champBoucle(alea, 12, 12, n);
    // Longueurs tirées dont la somme fait le motif (la dernière prend le reste, coupée en deux si elle est trop grande).
    const decoupe = function (b) {
      const out = [];
      for (let x = 0; x < B.m - 1e-6;) {
        let l = tire(b);
        if (B.m - x - l < b[0]) l = B.m - x;
        if (l > b[1] * 1.2) l /= 2;
        out.push([x, l]);
        x += l;
      }
      return out;
    };
    // Assises : leurs moellons dans l'ordre, et pour chaque colonne de pixels le rang de celui qui la couvre.
    const A = [], rang = new Int16Array(n);
    decoupe(B.assise).forEach(function (a) {
      const dec = alea() * B.m, G = [], col = new Int16Array(n);
      for (let y = Math.round(a[0] * k); y < Math.round((a[0] + a[1]) * k) && y < n; y++) rang[y] = A.length;
      A.push({ G: G, col: col });
      decoupe(B.bloc).forEach(function (b) {
        const t = 0.86 + alea() * 0.18, chaud = alea(), gris = alea() < 0.25;
        const c1 = Math.round((dec + b[0] + b[1]) * k);
        for (let c = Math.round((dec + b[0]) * k); c < c1; c++) col[c % n] = G.length;
        const x = (((dec + b[0] + b[1] * (0.5 + (alea() - 0.5) * B.ecart)) % B.m) + B.m) % B.m * k;
        const y = (((a[0] + a[1] * (0.5 + (alea() - 0.5) * B.ecart)) % B.m) + B.m) % B.m * k;
        G.push({ x: x, y: y, hx: b[1] * k / 2, hy: a[1] * k / 2, demi: tire(B.joint) * k,
          gx: (alea() - 0.5) * 0.5 / (b[1] * k),
          gy: (alea() - 0.5) * 0.5 / (a[1] * k), bombe: 0.45 + alea() * 0.3,
          teinte: gris ? [t * 0.95, t * 0.97, t] : [t * (1 + 0.04 * chaud), t, t * (0.96 - 0.06 * chaud)] });
      });
    });
    const na = A.length;
    let graine = Math.floor(alea() * 2147483647) | 1;
    const grain = function () { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296; };
    const biseau = B.biseau * k, tors = 2 * B.tors * k, demiN = n / 2;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = y * n + x, o4 = ((n - 1 - y) * n + x) * 4;
        const px = x + (tx[p] - 0.5) * tors, py = y + (ty[p] - 0.5) * tors;
        const cx = ((Math.floor(px) % n) + n) % n, ra = rang[((Math.floor(py) % n) + n) % n];
        let d1 = Infinity, d2 = Infinity, g1 = null, g2 = null, x1 = 0, y1 = 0, x2 = 0, y2 = 0;
        for (let j = ra - 1; j <= ra + 1; j++) {
          const a = A[(j + na) % na], ng = a.G.length, c = a.col[cx];
          for (let i = c - 1; i <= c + 1; i++) {
            const g = a.G[(i + ng) % ng];
            let dx = g.x - px, dy = g.y - py;
            if (dx > demiN) dx -= n; else if (dx < -demiN) dx += n;
            if (dy > demiN) dy -= n; else if (dy < -demiN) dy += n;
            const u = dx * dx / (g.hx * g.hx), v = dy * dy / (g.hy * g.hy), d = u * u + v * v;
            if (d < d1) { d2 = d1; g2 = g1; x2 = x1; y2 = y1; d1 = d; g1 = g; x1 = dx; y1 = dy; } else if (d < d2) {
              d2 = d; g2 = g; x2 = dx; y2 = dy;
            }
          }
        }
        // Distance (px) à la frontière entre les deux moellons les plus proches, moins le demi-joint : l'écart des
        // deux distances réduites, rendu en pixels par la demi-taille de chaque moellon dans la direction du pixel.
        const h1 = Math.abs(x1) * g1.hy > Math.abs(y1) * g1.hx ? g1.hx : g1.hy;
        const h2 = !g2 ? h1 : Math.abs(x2) * g2.hy > Math.abs(y2) * g2.hx ? g2.hx : g2.hy;
        const bord = (Math.sqrt(Math.sqrt(d2)) - Math.sqrt(Math.sqrt(d1))) / (1 / h1 + 1 / h2) -
          g1.demi * (0.7 + 0.6 * fin[p]);
        if (bord < 0) {
          const f = 0.88 + grain() * 0.2, c = Math.min(1, -bord / (g1.demi || 1));
          haut[p] = 0.16 - 0.1 * c + grain() * 0.06;
          img[o4] = mo.r * 255 * f; img[o4 + 1] = mo.g * 255 * f; img[o4 + 2] = mo.b * 255 * f;
        } else {
          const t = bord < biseau ? bord / biseau : 1, s = t * (2 - t), te = g1.teinte;
          haut[p] = 0.22 + g1.bombe * s - (x1 * g1.gx + y1 * g1.gy) * s + (face[p] - 0.5) * 0.2 +
            (fin[p] - 0.5) * 0.1 + (grain() - 0.5) * 0.05;
          const f = (0.92 + 0.2 * tache[p]) * (0.93 + 0.14 * face[p]) * (1 + (grain() - 0.5) * 0.09) * (0.84 + 0.16 * s);
          img[o4] = base.r * 255 * te[0] * f; img[o4 + 1] = base.g * 255 * te[1] * f; img[o4 + 2] = base.b * 255 * te[2] * f;
        }
        img[o4 + 3] = 255;
      }
    }
    return { couleur: _canvasDe(img, n), normale: _carteNormale(haut, n, B.relief * q) };
  }

  // Planche de pierres dressées (CLAVEAU) : cases × cases pierres entières côte à côte. Chaque pierre : face
  // dressée presque plane (bosses très douces, grain fin), teinte propre, arêtes émoussées (la hauteur et la couleur
  // tombent vers le bord de la case : la lampe accroche le chanfrein), layage discret (CLAVEAU.layage : un profil
  // de coups tiré par pierre, en travers de leur direction — pas, profondeur et largeur inégaux, coups manquants —,
  // lu avec une légère ondulation et effacé par plages à deux échelles), quelques pores.
  // → { couleur, normale } (canvas n × n). 🩸 Hauteur en v vers le haut (comme _appareil) : ligne y écrite à n − 1 − y.
  function _pierresDressees(alea) {
    const V = CLAVEAU, n = _px(V), q = _fin(), nc = V.cases, c = n / nc, k = c / V.pierre;
    const haut = new Float32Array(n * n), img = new Uint8ClampedArray(n * n * 4), base = new THREE.Color(V.couleur);
    const tache = _champBoucle(alea, 9, 9, n), bosse = _champBoucle(alea, 20, 20, n), voile = _champBoucle(alea, 7, 7, n);
    const pierres = [];
    const Y = V.layage, lp = Math.ceil(c * 1.5) + 4;
    for (let i = 0; i < nc * nc; i++) {
      const t = 0.9 + alea() * 0.1, chaud = alea(), a = Y.angle + (alea() - 0.5) * 2 * Y.ecart;
      const pas = (Y.pas[0] + alea() * (Y.pas[1] - Y.pas[0])) * k, coups = new Float32Array(lp);
      for (let x = alea() * pas; x < lp; x += pas * (0.55 + alea() * 1.1)) {
        const f = alea() < Y.manque ? 0 : 0.3 + alea() * 0.7, w = Math.max(q, pas * (0.25 + alea() * 0.25));
        for (let j = Math.max(0, Math.floor(x - w)); j <= Math.min(lp - 1, Math.ceil(x + w)); j++) {
          coups[j] = Math.max(coups[j], f * Math.max(0, 1 - Math.abs(j - x) / w));
        }
      }
      pierres.push({ teinte: alea() < 0.2 ? [t * 0.96, t * 0.98, t] : [t * (1 + 0.02 * chaud), t, t * (0.98 - 0.04 * chaud)],
        ca: Math.cos(a), sa: Math.sin(a), coups: coups, onde: (0.4 + alea() * 0.8) * pas });
    }
    let graine = Math.floor(alea() * 2147483647) | 1;
    const grain = function () { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296; };
    const biseau = V.biseau * k;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = y * n + x, o4 = ((n - 1 - y) * n + x) * 4, lx = x % c, ly = y % c;
        const S = pierres[Math.floor(y / c) * nc + Math.floor(x / c)];
        const bord = Math.min(lx, c - 1 - lx, ly, c - 1 - ly) + 0.5, t = bord < biseau ? bord / biseau : 1;
        // Zones lisses : le layage s'efface là où l'un des deux voiles (large, moyen) tombe.
        const s = t * t * (3 - 2 * t), vu = Math.max(0, Math.min(1, voile[p] * 3 - 0.9)) *
          Math.max(0, Math.min(1, tache[p] * 2.6 - 0.55)) * s;
        const tt = Math.max(0, Math.min(lp - 2, lx * S.ca + ly * S.sa + (bosse[p] - 0.5) * S.onde)), i0 = Math.floor(tt);
        const coup = (S.coups[i0] + (S.coups[i0 + 1] - S.coups[i0]) * (tt - i0)) * vu;
        haut[p] = 0.35 + 0.65 * s + (bosse[p] - 0.5) * 0.1 - coup * Y.creux + (grain() - 0.5) * 0.05;
        const f = (0.93 + 0.14 * tache[p]) * (1 + (grain() - 0.5) * 0.07) * (0.8 + 0.2 * s) * (1 - Y.sombre * coup);
        img[o4] = base.r * 255 * S.teinte[0] * f; img[o4 + 1] = base.g * 255 * S.teinte[1] * f;
        img[o4 + 2] = base.b * 255 * S.teinte[2] * f; img[o4 + 3] = 255;
      }
    }
    for (let i = 0; i < 70; i++) {
      const cx = alea() * n, cy = alea() * n, rr = (0.6 + alea() * 1.1) * q, pr = 0.15 + alea() * 0.25;
      for (let y = Math.floor(cy - rr); y <= cy + rr; y++) {
        for (let x = Math.floor(cx - rr); x <= cx + rr; x++) {
          const d = Math.hypot(x - cx, y - cy);
          if (d > rr) continue;
          const xx = ((x % n) + n) % n, yy = ((y % n) + n) % n, e = 1 - d / rr, o4 = ((n - 1 - yy) * n + xx) * 4;
          haut[yy * n + xx] -= pr * e;
          for (let j = 0; j < 3; j++) img[o4 + j] *= 1 - 0.22 * e;
        }
      }
    }
    return { couleur: _canvasDe(img, n), normale: _carteNormale(haut, n, V.relief * q) };
  }

  // Couleur + normal map (CanvasTexture répétées, anisotropie ≤ 4, libérées avec la vue) d'une texture dessinée par
  // `dessin(alea)` → { couleur, normale } (canvas), une fois par page (_appareils ; durée de ce premier dessin dans
  // _appareilsMs, lue par le checkup).
  function _texturesPeintes(nom, dessin, graine) {
    const e = _e, aniso = Math.min(4, e.renderer.capabilities.getMaxAnisotropy());
    // Un dessin par finesse (« roche », « roche@2 » en Textures HD) : basculer ne redessine jamais deux fois.
    const cle = _fin() > 1 && dessin !== _bois ? nom + "@" + _fin() : nom;
    if (!_appareils[cle]) {
      const t0 = performance.now();
      let g = graine;
      const alea = function () { g = (g * 16807) % 2147483647; return g / 2147483647; };
      _appareils[cle] = dessin(alea);
      _appareilsMs[cle] = Math.round(performance.now() - t0);
    }
    const t = { couleur: new THREE.CanvasTexture(_appareils[cle].couleur),
      normale: new THREE.CanvasTexture(_appareils[cle].normale) };
    [t.couleur, t.normale].forEach(function (x) {
      x.wrapS = x.wrapT = THREE.RepeatWrapping;
      x.anisotropy = aniso;
      e.texStructures.push(x);
    });
    t.couleur.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // Carte et relief dessinés (_texturesPeintes) posés sur un matériau, retenus avec lui (e.habits) : en changeant de
  // finesse (_refaireCartes), le matériau reçoit le dessin de l'autre taille sans que rien ne soit reconstruit.
  function _habiller(mat, nom, dessin, graine) {
    const e = _e, t = _texturesPeintes(nom, dessin, graine);
    mat.map = t.couleur;
    mat.normalMap = t.normale;
    mat.needsUpdate = true;
    e.habits.set(mat, { nom: nom, dessin: dessin, graine: graine, t: t });
    return mat;
  }

  // Roche et tas : leur motif peint n'est dessiné que s'il est lu. Redessinés par le rendu enrichi, ils le reçoivent à
  // la coupure de l'effet (_habillerDus, appelé par vue3dEnrichi.js > _majEnrichi) : la première ouverture au cran
  // « Élevé » ne paie pas deux dessins de la même pierre.
  function _habillerSiLu(mat, nom, dessin, graine) {
    if (!_montre(nom === "remblais" ? "eboulis" : nom)) return _habiller(mat, nom, dessin, graine);
    mat.userData.habitDu = [nom, dessin, graine];
    // 🩸 Carte vide, jamais lue ni envoyée : sans elle, three.js n'a ni coordonnées de texture ni repère de la face.
    mat.map = mat.normalMap = new THREE.Texture();
    return mat;
  }

  function _habillerDus() {
    const e = _e;
    [e.mats.roche, e.mats.eboulis, e.mats.remblais].forEach(function (m) {
      const h = m && m.userData.habitDu;
      if (!h || _montre(h[0] === "remblais" ? "eboulis" : h[0])) return;
      delete m.userData.habitDu;
      _habiller(m, h[0], h[1], h[2]);
      ["sombre", "fantome", "yeux"].forEach(function (mode) {   // copies des voisins estompés
        const a = e.matsEstompes && e.matsEstompes.get(mode + "|" + m.uuid);
        if (a) { a.map = m.map; if (a.isMeshLambertMaterial) a.normalMap = m.normalMap; a.needsUpdate = true; }
      });
    });
  }

  // Grain de détail des Textures HD (HD) : bruit fin répétable, gris moyen 0,5, une texture pour la vue.
  function _texGrain() {
    const e = _e;
    if (e.texGrain) return e.texGrain;
    const n = HD.grainPx, img = new Uint8ClampedArray(n * n * 4);
    let g = HD.graine;
    const alea = function () { g = (g * 16807) % 2147483647; return g / 2147483647; };
    const a = _champBoucle(alea, 9, 9, n), b = _champBoucle(alea, 21, 21, n);
    for (let p = 0; p < n * n; p++) {
      const v = 255 * Math.max(0, Math.min(1, 0.5 + (a[p] - 0.5) * 0.5 + (b[p] - 0.5) * 0.6 + (alea() - 0.5) * 0.5));
      img[p * 4] = img[p * 4 + 1] = img[p * 4 + 2] = v; img[p * 4 + 3] = 255;
    }
    const t = e.texGrain = new THREE.CanvasTexture(_canvasDe(img, n));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  // Grain de détail mêlé de près à la couleur d'un matériau texturé dont le motif fait `m` mètres (HD) : une
  // lecture de texture de plus pour les pixels à moins de HD.loin de l'œil, rien au-delà (branche), fondu entre
  // HD.pres et HD.loin. ⚠️ contrat : Textures HD coupé, onBeforeCompile ne touche à rien et la clé de programme est
  // vide — les shaders sont ceux de three.js ; la bascule recompile ces matériaux (needsUpdate posé par l'appelant).
  // 🩸 clone() ne reprend pas onBeforeCompile : une copie (voisins, voile, sol en pente) reste sans grain, voulu
  // (plus loin, ou transparente).
  // `genre` facultatif (« sol », « ciel », « roche », « macon », « eboulis », « remblais ») : ce matériau reçoit aussi le rendu enrichi
  // (vue3dEnrichi.js > _enrichirShader ; éteint, il n'ajoute rien, ni au shader ni à la clé).
  function _detailler(mat, m, genre) {
    _e.detailles.add(mat);
    mat.onBeforeCompile = function (sh) {
      if (_grainDe(genre)) _grainer(sh, m);
      _enrichirShader(sh, genre);
    };
    mat.customProgramCacheKey = function () { return (_grainDe(genre) ? "kta-grain" : "") + _cleEnrichi(genre); };
    return mat;
  }

  // La roche, le sol, le ciel et les tas redessinés (vue3dRoche.js, vue3dMatieres.js) portent leur propre grain.
  function _grainDe(genre) {
    return _hdActif() && !(genre && genre !== "macon" && _montre(genre === "remblais" ? "eboulis" : genre));
  }

  function _grainer(sh, m) {
    sh.uniforms.ktaGrain = { value: _texGrain() };
    sh.uniforms.ktaGrainK = { value: m / HD.grainM };
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D ktaGrain;\nuniform float ktaGrainK;")
      .replace("#include <map_fragment>", "#include <map_fragment>\n#ifdef USE_MAP\n" +
        "float ktaLoin = length( vViewPosition );\n" +
        "if ( ktaLoin < " + HD.loin.toFixed(2) + " ) diffuseColor.rgb *= 1.0 + " + HD.force.toFixed(2) +
        " * ( texture2D( ktaGrain, vMapUv * ktaGrainK ).r - 0.5 ) * ( 1.0 - smoothstep( " + HD.pres.toFixed(2) +
        ", " + HD.loin.toFixed(2) + ", ktaLoin ) );\n#endif");
  }

  // Changement de finesse (Textures HD basculé, 🧱 activé) : chaque matériau texturé reçoit le dessin de l'autre
  // taille, les anciennes textures sont libérées ; géométries, tuiles, greffe et position ne bougent pas (les
  // coordonnées de texture sont en mètres). Premier passage à une finesse : ses dessins sont faits ici.
  function _refaireCartes() {
    const e = _e, libres = [];
    e.habits.forEach(function (h, mat) {
      libres.push(h.t.couleur, h.t.normale);
      _habiller(mat, h.nom, h.dessin, h.graine);
    });
    if (e.texGrain && !_hdActif()) { libres.push(e.texGrain); e.texGrain = null; }
    if (e.texPierre) {
      libres.push(e.texPierre.couleur, e.texPierre.normale);
      const pierre = e.paroiPierre === true;
      e.texPierre = null; e.paroiPierre = null;
      if (pierre) _paroiTexturee();
    }
    if (e.cartesSol) {
      [e.cartesSol.sol, e.cartesSol.ciel].forEach(function (j) {
        libres.push(j.carre.couleur, j.carre.normale, j.monde.couleur, j.monde.normale);
      });
      e.cartesSol = null;
    }
    _grainSol(e.mats, e.textures === true);
    // Copies des matériaux du sol et du plafond (_suivreCartes) : pente, voiles, sol voilé ; les voisins suivent par
    // leur signature (_sigVoisins).
    if (e.matsPente) _matsPente();
    _majVoiles();
    _majSolActif();
    libres.forEach(function (t) {
      t.dispose();
      const i = e.texStructures.indexOf(t);
      if (i >= 0) e.texStructures.splice(i, 1);
    });
    _recompilerTous(e.detailles);
    e.sale = true;
  }

  // 🩸 needsUpdate seul garde l'ancien programme dans le matériau : au retour, three.js le reprend avec les uniformes de
  // l'autre (grain de détail perdu). dispose() le rend, le matériau se recompile à l'image suivante (cartes et réglages
  // gardés).
  // ⚠️ contrat : les copies d'un voisin estompé portent le même shader (vue3dNiveaux.js > _matEstompe), elles suivent.
  function _recompilerTous(mats) {
    [mats, _e.matsEstompes || []].forEach(function (l) {
      l.forEach(function (m) {
        if (!m) return;
        m.dispose();
        m.needsUpdate = true;
      });
    });
  }

  // Cran « Désactivé » : matériaux texturés, textures et grain rendus, une fois la scène refaite sans eux
  // (_refaireTuiles) ; ils sont refaits à la demande au cran suivant. Les canvas dessinés restent pour la page
  // (_appareils). Copies du sol resynchronisées comme dans _refaireCartes.
  function _libererTextures() {
    const e = _e, faits = new Set(e.habits.keys());
    [e.mats.murPierre, e.mats.porte].forEach(function (m) { if (m) faits.add(m); });
    Object.keys(e.mats).forEach(function (k) { if (faits.has(e.mats[k])) delete e.mats[k]; });
    faits.forEach(function (m) {
      e.detailles.delete(m);
      ["sombre", "fantome", "yeux"].forEach(function (mode) {
        const cle = mode + "|" + m.uuid, copie = e.matsEstompes && e.matsEstompes.get(cle);
        if (copie) { copie.dispose(); e.matsEstompes.delete(cle); }
      });
      m.dispose();
    });
    e.habits = new Map();
    _paroiTexturee();   // moellons d'origine
    if (e.matsPente) _matsPente();
    _majVoiles();
    _majSolActif();
    e.texStructures.forEach(function (t) { t.dispose(); });
    if (e.texGrain) e.texGrain.dispose();
    e.texStructures = []; e.texPierre = null; e.cartesSol = null; e.texGrain = null;
  }

  // Parois (matériau `paroi`, un seul pour les galeries, les tubes et les puits) : pierre de taille avec relief si
  // 🧱 est activé, moellons d'origine sinon. On remplace la carte du matériau, jamais la géométrie (uv en mètres,
  // _paroiY) : aucun matériau de plus par image, et une paroi déjà construite suit la bascule. Pierre dessinée à la
  // première paroi texturée (aucun coût en rendu structures, ni 🧱 coupé). ⚠️ `repeat` = un motif par PIERRE.m
  // mètres, sur la couleur ET le relief (three.js transforme chaque carte avec la sienne).
  function _paroiTexturee() {
    const e = _e, pierre = e.textures === true, mat = e.mats.paroi;
    if (e.paroiPierre === pierre) return;
    if (pierre) {
      if (!e.texPierre) {
        const t0 = performance.now();
        e.texPierre = _texturesPeintes("pierre", function (alea) { return _appareil(_assisesPierre(alea), alea); },
          PIERRE.graine);
        e.texPierre.couleur.repeat.set(1 / PIERRE.m, 1 / PIERRE.m);
        e.texPierre.normale.repeat.set(1 / PIERRE.m, 1 / PIERRE.m);
        e.msParoi = performance.now() - t0;
      }
      mat.map = e.texPierre.couleur;
      mat.normalMap = e.texPierre.normale;
    } else {
      mat.map = e.moellons;
      mat.normalMap = null;
    }
    mat.needsUpdate = true;
    e.paroiPierre = pierre;
    _suivreMurPierre();
  }

  // Hachures à 45° en coordonnées monde (une bande sombre tous les HACHURE_PAS m) sur un matériau Lambert :
  // la couleur de la zone reste celle du canon, l'éclairage et le brouillard de la lampe restent ceux de three.js.
  function _hachurer(mat) {
    const vary = "#include <common>\nvarying vec3 vKtaMonde;";
    const bande = "if (fract((vKtaMonde.x + vKtaMonde.y + vKtaMonde.z) / " + HACHURE_PAS.toFixed(2) +
      ") < 0.4) diffuseColor.rgb *= 0.3;";
    mat.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", vary)
        .replace("#include <begin_vertex>",
          "#include <begin_vertex>\nvKtaMonde = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", vary)
        .replace("#include <color_fragment>", "#include <color_fragment>\n" + bande);
    };
    return mat;
  }

  function _materiaux() {
    _e.moellons = _moellons();
    // Sol, ciel, roche, parpaing et pierre des parois (🧱) : faits à la demande (_cartesSol, _matsTextures,
    // _paroiTexturee) ; refaits avec la scène (reprise du contexte). La paroi naît en moellons, le sol sans carte.
    _poserQualite(_qualiteVoulue());
    _e.habits = new Map();
    _e.detailles = new Set();
    _e.texGrain = null;
    _e.texStructures = [];
    _e.cartesSol = null;
    _e.texPierre = null;
    _e.paroiPierre = false;
    const m = {
      opaque: new THREE.MeshLambertMaterial({ vertexColors: true }),
      murs: new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: 1,
        polygonOffsetUnits: 1 }),
      lumineux: new THREE.MeshBasicMaterial({ vertexColors: true }),
      // Rubans des tracés et liserés au sol : troués par la bouche d'un passage comme le sol (gabarit ci-dessous),
      // jamais suspendus au-dessus du vide. L'itinéraire n'y est pas : il mène au passage, ses marqueurs ont un mât.
      rubans: new THREE.MeshLambertMaterial({ vertexColors: true }),
      // Rubans au fond d'un creux (_rubanSol) : les mêmes, sans test du gabarit (le creux est un trou du sol, bit 1).
      rubansFond: new THREE.MeshLambertMaterial({ vertexColors: true }),
      // Itinéraire et ronds d'intersection : couleurs exactes du jeton et de la légende (sans compression de tons).
      iti: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      transp: _nappeEnrichie(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.45,
        depthWrite: false, side: THREE.DoubleSide })),
      hachSol: _hachurer(new THREE.MeshLambertMaterial({ vertexColors: true })),
      hachRideau: _hachurer(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.55,
        depthWrite: false, side: THREE.DoubleSide })),
      sol: _detailler(new THREE.MeshLambertMaterial(Object.assign({}, SOL_RECULE)), SOL.m, "sol"),
      plafond: _detailler(new THREE.MeshLambertMaterial({ side: THREE.BackSide }), CIEL.m, "ciel"),
      avatar: new THREE.MeshBasicMaterial({ color: 0xf4c542 }),
      solGalerie: _detailler(new THREE.MeshLambertMaterial(Object.assign({}, SOL_RECULE)), SOL.m, "sol"),
      plafondGalerie: _detailler(new THREE.MeshLambertMaterial({}), CIEL.m, "ciel"),
      // Couleurs des sommets : l'ombre de contact des parois de pierre (OMBRE_CONTACT) ; blanc partout ailleurs.
      paroi: _detailler(new THREE.MeshLambertMaterial({ map: _e.moellons, side: THREE.DoubleSide,
        vertexColors: true }), PIERRE.m, "macon"),
      paroiUnie: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
      // 🩸 Eau découpée en plusieurs pièces qui se recouvrent : sans écriture de profondeur stricte, chaque
      // recouvrement serait mélangé deux fois (taches plus sombres).
      eauGalerie: _nappeEnrichie(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.45,
        depthWrite: true, depthFunc: THREE.LessDepth, side: THREE.DoubleSide }))
    };
    // Bouches des passages (_construireVolume) : dessinées avant tout (renderOrder −1), sans couleur ni profondeur,
    // elles marquent le gabarit (1 = sol, 2 = plafond) ; sol et plafond ne se dessinent pas là : on voit dans le puits.
    // ⚠️ Le contexte est créé avec `stencil: true` (ouvrir) ; le gabarit est effacé à chaque image (three.js).
    const bouche = function (ref) {
      return new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide,
        stencilWrite: true, stencilRef: ref, stencilWriteMask: ref, stencilFunc: THREE.AlwaysStencilFunc,
        stencilZPass: THREE.ReplaceStencilOp });
    };
    _grainSol(m, _e.textures);
    m.boucheSol = bouche(1);
    m.bouchePlafond = bouche(2);
    // Bouche d'un conduit qui traverse la roche du niveau du dessus (_sommetPlafond) : bit du plafond et bit
    // GABARIT.conduit, que les sols et plafonds des voisins du dessus respectent (_matsVoisins).
    m.bouchePlafondConduit = bouche(2 | 64);
    [[m.sol, 1], [m.solGalerie, 1], [m.rubans, 1], [m.plafond, 2], [m.plafondGalerie, 2]].forEach(function (x) {
      x[0].stencilWrite = true;   // test du gabarit (opérations « garder » : rien n'y est écrit)
      x[0].stencilRef = x[1];
      x[0].stencilFuncMask = x[1];   // son bit seul (GABARIT : les voisins et les trous ont les leurs)
      x[0].stencilFunc = THREE.NotEqualStencilFunc;
    });
    // Sol et plafond : ni dans leur bouche, ni sous l'emprise d'un voisin montré en transparence à hauteur d'yeux
    // (GABARIT.transparence, _masqueTransparence) : dessinés si aucun des deux bits n'est posé. Les rubans non.
    [[m.sol, 1], [m.solGalerie, 1], [m.plafond, 2], [m.plafondGalerie, 2]].forEach(function (x) {
      x[0].stencilRef = 0;
      x[0].stencilFuncMask = x[1] | GABARIT.transparence;
      x[0].stencilFunc = THREE.EqualStencilFunc;
    });
    return m;
  }

  // ⚠️ contrat (décision produit) : 🧱 coupé, sol et plafond (carré qui suit et pièces des galeries) sont NOIRS dans
  // les trois rendus ; parois à la couleur de leur tracé, structures et zones à celle de la légende, panneaux,
  // itinéraire, liserés et plan au sol passent dessus. Allumé : le sol damé et le ciel de carrière, chacun sa carte
  // et son relief (_cartesSol). Rien à reconstruire : le matériau change.
  function _grainSol(m, oui) {
    const C = oui ? _cartesSol() : null;
    [[m.sol, "sol", "carre"], [m.plafond, "ciel", "carre"], [m.solGalerie, "sol", "monde"],
      [m.plafondGalerie, "ciel", "monde"]].forEach(function (q) {
      const t = C ? C[q[1]][q[2]] : null;
      q[0].map = t ? t.couleur : null;
      q[0].normalMap = t ? t.normale : null;
      q[0].color.set(oui ? 0xffffff : 0x000000);
      q[0].needsUpdate = true;
    });
  }

  // Cartes du sol (SOL, _solDame) et du ciel de carrière (CIEL, _cielCarriere), couleur et relief : dessinées à la
  // première vue texturée de la page (aucun coût 🧱 coupé). `carre` : celles du carré qui suit (_calerCarre) ;
  // `monde` : celles des pièces des galeries (coordonnées de texture = monde / SOL.m, _dalleTexturee). Deux jeux de
  // textures three.js sur la même image (clone) : un seul envoi au GPU.
  function _cartesSol() {
    const e = _e;
    if (e.cartesSol) return e.cartesSol;
    const t0 = performance.now();
    const jeu = function (nom, dessin, graine) {
      const carre = _texturesPeintes(nom, dessin, graine);
      const monde = { couleur: carre.couleur.clone(), normale: carre.normale.clone() };
      [monde.couleur, monde.normale].forEach(function (x) { x.needsUpdate = true; e.texStructures.push(x); });
      return { carre: carre, monde: monde };
    };
    e.cartesSol = { sol: jeu("sol", _solDame, SOL.graine), ciel: jeu("ciel", _cielCarriere, CIEL.graine) };
    e.msSol = performance.now() - t0;
    _calerCarre();
    return e.cartesSol;
  }

  // ⚠️ contrat : le carré de sol et de plafond (plan unité mis à l'échelle, qui suit la position) montre le motif en
  // coordonnées MONDE, u = x / SOL.m et v = z / SOL.m comme les pièces des galeries : fixe sous les pieds quand le
  // carré se déplace, sans saut quand la portée change sa taille. 🩸 Chaque carte a sa transformation (three.js) :
  // couleur et relief sont calés ensemble, sinon le relief glisse sous la couleur.
  function _calerCarre() {
    const e = _e, C = e.cartesSol;
    if (!C || !e.sol) return;
    const m = SOL.m, cote = e.sol.scale.x, x = e.sol.position.x, z = e.sol.position.z;
    [C.sol.carre, C.ciel.carre].forEach(function (j) {
      [j.couleur, j.normale].forEach(function (t) {
        t.repeat.set(cote / m, -cote / m);
        t.offset.set(x / m - cote / (2 * m), z / m + cote / (2 * m));
      });
    });
  }

  // ⚠️ contrat : une copie d'un matériau du sol ou du plafond (voisins, voile, sol en pente, sol voilé) suit sa carte,
  // son relief et sa couleur ; à appeler avant de s'en servir (🧱 basculé entre-temps).
  function _suivreCartes(copie, m) {
    if (copie.map === m.map && copie.normalMap === m.normalMap && copie.color.equals(m.color)) return;
    copie.map = m.map;
    copie.normalMap = m.normalMap;
    copie.color.copy(m.color);
    copie.needsUpdate = true;
  }

  function _monterScene() {
    const e = _e;
    _demonterEnrichi();   // reprise du contexte : refait avec la scène (_majEnrichi, au _reindexer qui suit)
    // Reprise du contexte : les voisins de l'ancienne scène ne sont jamais libérés sur la nouvelle (_voisinsPreparer
    // les refait au _reindexer qui suit).
    e.voisins = []; e.matsV = null; e.matsEstompes = null; e.matsPente = null; e.matsTrous = null; e.entreSig = undefined;
    e.matsDalle = null;
    e.cachesNiveau = null;   // tuiles des voisins gardés : de l'ancien contexte
    e.panneaux = new Set();
    e.panneauxGen = 0;
    e.icones = new Map();
    e.vignette = _vignetteNeuve(e.vignette);
    e.sigDesencombre = null;
    e.scene = new THREE.Scene();
    e.scene.background = new THREE.Color(0x000000);
    e.scene.fog = new THREE.Fog(0x000000, e.distance * 0.45, e.distance);   // suit la portée : _appliquerPortee
    e.camera = new THREE.PerspectiveCamera(70, 1, 0.05, e.distance + 5);
    e.camera.rotation.order = "YXZ";
    e.scene.add(e.camera);
    e.mats = _materiaux();
    // 🩸 refaits avec la scène (reprise du contexte) : jamais ceux de l'ancien contexte
    e.texCiel = null; e.matCiel = null;
    e.plaques = new Map();   // contenu (nom, 2ᵉ ligne, variante) → texture d'une plaque (_texPlaque), de cette scène
    // Sol et plafond : un carré qui suit la position, plus grand que le rayon de scène ; carré unité mis à
    // l'échelle (_appliquerPortee), la répétition du grain suit.
    const plan = new THREE.PlaneGeometry(1, 1, 8, 8);
    plan.rotateX(-Math.PI / 2);
    e.sol = new THREE.Mesh(plan, e.mats.sol);
    e.sol.renderOrder = ORDRE_SOL;
    e.plafond = new THREE.Mesh(plan, e.mats.plafond);
    e.plafond.position.y = e.hauteur;
    // Face du dessous de la dalle sous notre sol (contrat de la dalle des niveaux entremêlés) : _placerDalleActif.
    e.dalle = new THREE.Mesh(plan, _matDalle("actif", GABARIT.sol | GABARIT.transparence));
    e.dalle.visible = false;
    e.dalle.renderOrder = ORDRE_DALLE.face;
    e.dalle.userData.famille = "dalleEntre";
    e.scene.add(e.sol, e.plafond, e.dalle);
    _poserVoile(e.sol, GABARIT.sol);
    _poserVoile(e.plafond, GABARIT.plafond);
    // Tête (porte la lampe) et silhouette visible en vue plongeante.
    e.tete = new THREE.Object3D();
    e.tete.rotation.order = "YXZ";
    e.scene.add(e.tete);
    // Lampe frontale : portée = distance de vue (au-delà, le brouillard est noir de toute façon), décroissance douce ;
    // force, portée, décroissance et cône selon les réglages ⚙️ de la lampe et le facteur d'une greffe (_lampeGreffe).
    e.lampe = new THREE.SpotLight(0xfff1d6, LAMPE.force, e.distance, 0.62, PENOMBRE.defaut, 1.2);
    e.lampe.position.set(0, 0.05, 0);
    e.lampe.target.position.set(0, -0.3, -1);
    e.tete.add(e.lampe, e.lampe.target);
    e.halo = new THREE.PointLight(0xfff1d6, LAMPE.halo, 4.5, 2);
    e.tete.add(e.halo);
    _lampeGreffe();
    e.ambiance = new THREE.AmbientLight(0xffffff, AMBIANCE.nuit);
    e.scene.add(e.ambiance);
    // 🩸 Toujours dans la scène, à 0 hors Plein jour : le nombre de lumières entre dans les shaders de three.js, en
    // ajouter ou en retirer au gré de la case recompilerait tous les matériaux (à-coup). Cible laissée à l'origine
    // (hors scène) : la direction est sa seule position (_orienterSoleil).
    e.soleil = new THREE.DirectionalLight(SOLEIL.couleur, 0);
    e.scene.add(e.soleil);
    _orienterSoleil();
    // Membres, repères et itinéraires d'une extension (_majEquipe) ; géométries partagées refaites avec la scène.
    e.equipe = new THREE.Group();
    e.scene.add(e.equipe);
    e.equipeSig = null;
    e.matsEquipe = new Map();
    e.geoMembre = e.geoHalo = null;
    // Lampes des membres (_lampeMembre) : texture, cône et lumières refaits avec la scène (reprise du contexte).
    e.lampesMembres = []; e.lampesActives = []; e.lampesEquipe = null;
    e.texLampeMembre = e.geoFaisceau = e.matFaisceau = null;
    const cone = new THREE.ConeGeometry(0.35, 0.9, 12);
    cone.rotateX(-Math.PI / 2);
    e.avatar = new THREE.Mesh(cone, e.mats.avatar);
    e.avatar.visible = false;
    e.scene.add(e.avatar);
    // Reprise du contexte : la greffe retrouve un groupe neuf dans la nouvelle scène (_reindexer l'appelle ensuite).
    if (e.greffe) { e.greffe.groupe = new THREE.Group(); e.scene.add(e.greffe.groupe); e.greffe.raison = "reprise"; }
  }

  Object.assign(V, { _assisesParpaing, _assisesPierre, _calerCarre, _canvasDe, _carteNormale, _champBoucle,
    _detailler, _fin, _grainSol, _habiller, _habillerDus, _hdActif, _libererTextures, _matBlocage, _matClaveau, _matMurPierre,
    _matZone, _matsTextures, _monterScene, _paroiTexturee, _poserQualite, _px, _qualiteVoulue,
    _recompilerTous, _refaireCartes, _suivreCartes, _textureDe,
    _texturesPeintes });
})();
