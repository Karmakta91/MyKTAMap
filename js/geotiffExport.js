/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// geotiffExport.js — export GeoTIFF du plan calé (scan seul, ou scan + dessins), écrit ici sans librairie.
// Fichier : TIFF classique (« II », 42), RGB 8 bits, TUILÉ 256 × 256, Deflate (zlib, CompressionStream) +
//   prédicteur horizontal, sinon brut ; IFD en tête, suivis de ceux de la PYRAMIDE interne (½, ¼…, moyenne
//   2 × 2) : sans elle, un SIG qui dézoome sous-échantillonne au plus proche voisin, texte illisible. Calage :
//   · tiepoint + pixelscale (33922 / 33550) si la rotation ne se voit pas (termes croisés < 0,5 px sur toute
//     l'image, origine recentrée, écart compté dans residuM) : la forme que tout SIG affiche sans rééchantillonner ;
//   · sinon ModelTransformation (34264) : l'affine exacte, rotation comprise (GDAL / QGIS la lisent, et
//     l'import de l'app pour une similitude, cf tiffGeoref.js).
//   GeoKeys : Lambert 93 → ProjectedCSTypeGeoKey 2154 ; WGS84 → GeographicTypeGeoKey 4326 ; PixelIsArea.
// ⚠️ L'affine est AJUSTÉE (moindres carrés sur une grille) : l'écart est mesuré et rendu (`residuM`), dit à
//   l'utilisateur au-delà de 0,5 m. Calage "local" (plan tangent) : ~0,4 m sur 3 km en WGS84, < 0,1 m en
//   Lambert 93 ; calage historique : 0 en WGS84 (affine en degrés), ~0,75 m sur 5 km en Lambert 93.
// 🩸 Jamais l'image entière en mémoire : rendu par blocs (MyKTAMapExporterGenererCanvas + `region`, tuiles
//   V2 lues par bloc), découpés en tuiles compressées aussitôt, pyramide comprise (creerPyramide). Plafonds :
//   < 4 Go pyramide comprise (pas de BigTIFF), 64 Mpx sur téléphone, 128 Mpx sans Deflate, annoncés avant
//   l'export. Fond introuvable ou plus petit que demandé : refus, jamais un fichier flou (_verifierFond).
// Expose : window.GeotiffExport { afficherModale, generer, calageDisponible, _interne }
// Garde-fou : scripts/check-export-sig.js · Doc : docs/architecture/exports.md

(function() {
  "use strict";

  const TUILE = 256;
  const EPSG_L93 = 2154, EPSG_WGS84 = 4326;
  const PLAFOND_TELEPHONE = 64 * 1024 * 1024;           // px, comme l'export image
  const PLAFOND_TIFF = Math.floor(3.9e9 / 4);           // px : < 4 Go, pyramide (+⅓) comprise, sans gain Deflate
  const PLAFOND_SANS_DEFLATE = 128 * 1024 * 1024;       // px : 512 Mo bruts gardés en mémoire, pyramide comprise
  const RESOLS = [1, 0.5, 0.25];
  const LOT = 16;                                       // tuiles compressées en parallèle
  const ECART_SIGNALE_M = 0.5;                          // au-delà, l'écart du calage écrit est dit
  const SEUIL_ROTATION_PX = 0.5;                        // termes croisés sous ce déplacement : pas de matrice

  function t(k, p) { return (window.I18n && window.I18n.t) ? window.I18n.t(k, p) : k; }

  // ── Écriture TIFF (pure, testée par scripts/check-export-sig.js) ─────────────────────────

  // Prédicteur 2 en place, ligne par ligne, de droite à gauche (chaque octet devient l'écart avec le même
  // canal du pixel précédent). 🩸 Chaque ligne de TUILE repart de zéro, comme le lit tiffGeoref.js.
  function appliquerPredicteur(u8, largeur, hauteur, canaux) {
    const ligne = largeur * canaux;
    for (let l = 0; l < hauteur; l++) {
      const base = l * ligne;
      for (let i = ligne - 1; i >= canaux; i--) u8[base + i] = (u8[base + i] - u8[base + i - canaux]) & 0xff;
    }
    return u8;
  }

  // Tuile RGB pleine (TUILE²) copiée depuis une source RGBA (ImageData) ou RGB ; hors source = 0 (les
  // tuiles du bord sont complétées, exigence TIFF).
  function extraireTuile(src, srcLargeur, srcHauteur, srcCanaux, x0, y0) {
    const out = new Uint8Array(TUILE * TUILE * 3);
    const w = Math.min(TUILE, srcLargeur - x0), h = Math.min(TUILE, srcHauteur - y0);
    for (let l = 0; l < h; l++) {
      let s = ((y0 + l) * srcLargeur + x0) * srcCanaux, d = l * TUILE * 3;
      for (let c = 0; c < w; c++, s += srcCanaux, d += 3) {
        out[d] = src[s]; out[d + 1] = src[s + 1]; out[d + 2] = src[s + 2];
      }
    }
    return out;
  }

  function deflateDisponible() { return typeof CompressionStream === "function"; }

  // ⚠️ TIFF Deflate (code 8) = flux zlib AVEC en-tête : "deflate", pas "deflate-raw".
  async function _deflate(u8) {
    const flux = new Blob([u8]).stream().pipeThrough(new CompressionStream("deflate"));
    return new Uint8Array(await new Response(flux).arrayBuffer());
  }

  async function encoderTuile(rgb, compresser) {
    if (!compresser) return rgb;
    return _deflate(appliquerPredicteur(rgb, TUILE, TUILE, 3));
  }

  // GeoKeyDirectory : en-tête (version 1.1.0, N clés) puis quadruplets triés par clé.
  function geoKeys(epsg) {
    const cles = (epsg === EPSG_WGS84)
      ? [[1024, 2], [1025, 1], [2048, EPSG_WGS84], [2054, 9102]]   // géographique, degrés
      : [[1024, 1], [1025, 1], [3072, EPSG_L93], [3076, 9001]];    // projeté, mètres
    const out = [1, 1, 0, cles.length];
    cles.forEach(function(k) { out.push(k[0], 0, 1, k[1]); });
    return out;
  }

  // Tuiles d'un niveau w × h.
  function _nbTuiles(w, h) { return Math.ceil(w / TUILE) * Math.ceil(h / TUILE); }

  // Niveaux réduits de la pyramide (overviews) : ½, ¼… jusqu'au premier qui tient dans une tuile, comme
  // `gdaladdo`. Côtés arrondis au-dessus (ceil), la règle de GDAL. → [{ w, h }] sans le niveau plein.
  function niveauxPyramide(w, h) {
    const out = [];
    let lw = w, lh = h;
    while (Math.max(lw, lh) > TUILE) {
      lw = Math.ceil(lw / 2); lh = Math.ceil(lh / 2);
      out.push({ w: lw, h: lh });
    }
    return out;
  }

  // Réduction ½ par moyenne 2 × 2 (celle de `gdaladdo -r average`) d'une source RGB(A) → RGB. Côté impair : le
  // dernier pixel est moyenné avec lui-même, ce qui revient à la moyenne des pixels présents.
  function reduire2(src, w, h, canaux) {
    const w2 = Math.ceil(w / 2), h2 = Math.ceil(h / 2), out = new Uint8Array(w2 * h2 * 3);
    for (let y2 = 0; y2 < h2; y2++) {
      const l0 = 2 * y2 * w, l1 = Math.min(2 * y2 + 1, h - 1) * w;
      let d = y2 * w2 * 3;
      for (let x2 = 0; x2 < w2; x2++, d += 3) {
        const c0 = 2 * x2, c1 = Math.min(c0 + 1, w - 1);
        const a = (l0 + c0) * canaux, b = (l0 + c1) * canaux, c = (l1 + c0) * canaux, e = (l1 + c1) * canaux;
        out[d] = (src[a] + src[b] + src[c] + src[e] + 2) >> 2;
        out[d + 1] = (src[a + 1] + src[b + 1] + src[c + 1] + src[e + 1] + 2) >> 2;
        out[d + 2] = (src[a + 2] + src[b + 2] + src[c + 2] + src[e + 2] + 2) >> 2;
      }
    }
    return out;
  }

  // En-tête + IFD de chaque niveau (chaînés) + valeurs longues, placés AVANT les tuiles (offsets connus dès que
  // les tailles des tuiles le sont). desc = { w, h, compression (1 | 8), epsg, geo: { pixelScale, tiepoint } |
  // { matrice }, reduits: [{ w, h }] (niveaux de la pyramide, facultatif), octetsTuiles: [n] (TOUS les niveaux à
  // la suite, plein d'abord) } → Uint8Array dont la longueur est le décalage de la 1re tuile.
  // ⚠️ Niveau réduit = IFD suivant avec NewSubfileType (254) = 1 et la même structure (RGB, tuiles,
  //   compression) : ce que GDAL / QGIS reconnaissent comme pyramide interne. Calage et GeoKeys dans l'IFD 0 seul.
  function entete(desc) {
    const niveaux = [{ w: desc.w, h: desc.h }].concat(desc.reduits || []);
    const nb = niveaux.map(function(n) { return _nbTuiles(n.w, n.h); });
    const n = nb.reduce(function(s, v) { return s + v; }, 0);
    if (desc.octetsTuiles.length !== n) throw new Error("tuiles : " + desc.octetsTuiles.length + " ≠ " + n);
    const logiciel = "MyKTAMap\0";
    let debut = 0;
    const ifds = niveaux.map(function(niv, k) {
      const octets = desc.octetsTuiles.slice(debut, debut + nb[k]);
      debut += nb[k];
      const e = [
        { tag: 256, type: 4, v: [niv.w] },
        { tag: 257, type: 4, v: [niv.h] },
        { tag: 258, type: 3, v: [8, 8, 8] },
        { tag: 259, type: 3, v: [desc.compression] },
        { tag: 262, type: 3, v: [2] },                       // RGB
        { tag: 277, type: 3, v: [3] },
        { tag: 284, type: 3, v: [1] },                       // canaux entrelacés
        { tag: 322, type: 3, v: [TUILE] },
        { tag: 323, type: 3, v: [TUILE] },
        { tag: 324, type: 4, v: new Array(nb[k]).fill(0) },  // offsets : remplis plus bas
        { tag: 325, type: 4, v: octets }
      ];
      if (desc.compression === 8) e.push({ tag: 317, type: 3, v: [2] });
      if (k > 0) e.push({ tag: 254, type: 4, v: [1] });      // image réduite
      else {
        e.push({ tag: 305, type: 2, v: Array.from(logiciel, function(c) { return c.codePointAt(0); }) });
        e.push({ tag: 34735, type: 3, v: geoKeys(desc.epsg) });
        if (desc.geo.matrice) e.push({ tag: 34264, type: 12, v: desc.geo.matrice });
        else {
          e.push({ tag: 33550, type: 12, v: desc.geo.pixelScale });
          e.push({ tag: 33922, type: 12, v: desc.geo.tiepoint });
        }
      }
      e.sort(function(a, b) { return a.tag - b.tag; });     // ⚠️ ordre croissant exigé par la norme
      return e;
    });

    const TAILLE = { 2: 1, 3: 2, 4: 4, 12: 8 };
    let curseur = 8;
    const offIfd = ifds.map(function(e) {
      const o = curseur;
      curseur += 2 + e.length * 12 + 4;
      e.forEach(function(x) {
        x.taille = TAILLE[x.type] * x.v.length;
        if (x.taille > 4) { x.off = curseur; curseur += x.taille + (x.taille & 1); }   // mot pair
      });
      return o;
    });
    const total = curseur;
    let off = total;
    ifds.forEach(function(e) {
      e.find(function(x) { return x.tag === 324; }).v.forEach(function(v, i, offs) {
        offs[i] = off; off += e.find(function(x) { return x.tag === 325; }).v[i];
      });
    });
    if (off > 0xFFFFFFFF) throw new Error("geotiff.err.tropGros");

    const buf = new ArrayBuffer(total), dv = new DataView(buf);
    dv.setUint8(0, 0x49); dv.setUint8(1, 0x49); dv.setUint16(2, 42, true); dv.setUint32(4, 8, true);
    const ecrire = function(o, type, v) {
      v.forEach(function(val, i) {
        if (type === 2) dv.setUint8(o + i, val);
        else if (type === 3) dv.setUint16(o + i * 2, val, true);
        else if (type === 4) dv.setUint32(o + i * 4, val, true);
        else dv.setFloat64(o + i * 8, val, true);
      });
    };
    ifds.forEach(function(e, k) {
      const o = offIfd[k];
      dv.setUint16(o, e.length, true);
      e.forEach(function(x, i) {
        const p = o + 2 + i * 12;
        dv.setUint16(p, x.tag, true); dv.setUint16(p + 2, x.type, true); dv.setUint32(p + 4, x.v.length, true);
        if (x.taille > 4) { dv.setUint32(p + 8, x.off, true); ecrire(x.off, x.type, x.v); }
        else ecrire(p + 8, x.type, x.v);                   // valeur EN PLACE, cadrée à gauche
      });
      dv.setUint32(o + 2 + e.length * 12, k + 1 < ifds.length ? offIfd[k + 1] : 0, true);   // IFD suivant
    });
    return new Uint8Array(buf);
  }

  // Écrivain de pyramide, alimenté bloc par bloc (generer) ou d'un coup (ecrireTiff) : W × H, opts = {
  // compresser, bloc (puissance de 2 ≥ TUILE : côté des blocs, alignés sur la grille), epsg, geo }.
  //   ajouterBloc(px, bw, bh, canaux, bx, by) → Promise<[Uint8Array]> : tuiles du bloc, dans l'ordre d'écriture,
  //     pour le niveau plein et les niveaux où le bloc couvre des tuiles entières (bloc / 2^k ≥ TUILE) ;
  //   terminer() → Promise<{ tete, parts }> : niveaux plus petits (gardés entiers en mémoire, ≤ 1/1024 du plein
  //     pour un bloc de 4 096) puis en-tête aux offsets réécrits ; fichier = tete + tuiles des blocs + parts.
  // 🩸 Les moyennes 2 × 2 d'un niveau restent dans un même bloc tant que bloc / 2^(k-1) est pair : la pyramide est
  //   donc la même que celle de l'image entière, sans jamais l'avoir en mémoire ; au-delà de log2(bloc) niveaux,
  //   les suivants sont abandonnés (jamais atteint : 2^12 = 4 096 fois plus petit).
  function creerPyramide(W, H, opts) {
    const comp = !!opts.compresser, BLOC = opts.bloc;
    const maxNiv = Math.round(Math.log2(BLOC));
    if (!(BLOC >= TUILE) || Math.pow(2, maxNiv) !== BLOC) throw new Error("bloc : " + BLOC);
    const niveaux = [{ w: W, h: H }].concat(niveauxPyramide(W, H).slice(0, maxNiv));
    const nx = niveaux.map(function(n) { return Math.ceil(n.w / TUILE); });
    const base = [];
    let total = 0;
    niveaux.forEach(function(n, k) { base[k] = total; total += _nbTuiles(n.w, n.h); });
    const octets = new Array(total), ordre = [], entiers = {};

    // Tuiles d'une image de niveau k (RGB(A), origine (ox, oy) dans le niveau, alignée sur la grille).
    function travaux(k, src, w, h, canaux, ox, oy, liste) {
      for (let ty = 0; ty < h; ty += TUILE) {
        for (let tx = 0; tx < w; tx += TUILE) {
          liste.push({ g: base[k] + ((oy + ty) / TUILE) * nx[k] + (ox + tx) / TUILE,
                       src: src, w: w, h: h, canaux: canaux, x: tx, y: ty });
        }
      }
    }
    // Compression par lots parallèles (celle du navigateur n'occupe pas le fil JS).
    async function encoder(liste) {
      const parts = [];
      for (let i = 0; i < liste.length; i += LOT) {
        const lot = liste.slice(i, i + LOT);
        const faites = await Promise.all(lot.map(function(j) {
          return encoderTuile(extraireTuile(j.src, j.w, j.h, j.canaux, j.x, j.y), comp);
        }));
        faites.forEach(function(tuile, m) {
          octets[lot[m].g] = tuile.length; ordre.push(lot[m].g); parts.push(tuile);
        });
      }
      return parts;
    }
    async function ajouterBloc(px, bw, bh, canaux, bx, by) {
      if (bx % BLOC || by % BLOC) throw new Error("bloc hors grille : " + bx + ", " + by);
      const liste = [];
      let src = px, w = bw, h = bh, c = canaux;
      for (let k = 0; k < niveaux.length; k++) {
        if (k > 0) { src = reduire2(src, w, h, c); w = Math.ceil(w / 2); h = Math.ceil(h / 2); c = 3; }
        const ox = bx / Math.pow(2, k), oy = by / Math.pow(2, k);
        if ((BLOC >> k) >= TUILE) { travaux(k, src, w, h, c, ox, oy, liste); continue; }
        const n = niveaux[k];
        if (!entiers[k]) entiers[k] = new Uint8Array(n.w * n.h * 3);
        for (let l = 0; l < h; l++) {
          for (let x = 0; x < w; x++) {
            const s = (l * w + x) * c, d = ((oy + l) * n.w + ox + x) * 3;
            entiers[k][d] = src[s]; entiers[k][d + 1] = src[s + 1]; entiers[k][d + 2] = src[s + 2];
          }
        }
      }
      return encoder(liste);
    }
    async function terminer() {
      const liste = [];
      Object.keys(entiers).forEach(function(k) {
        travaux(+k, entiers[k], niveaux[k].w, niveaux[k].h, 3, 0, 0, liste);
      });
      const parts = await encoder(liste);
      if (ordre.length !== total) throw new Error("tuiles écrites : " + ordre.length + " ≠ " + total);
      const tete = entete({ w: W, h: H, compression: comp ? 8 : 1, epsg: opts.epsg, geo: opts.geo,
                            reduits: niveaux.slice(1), octetsTuiles: octets });
      _reecrireOffsets(tete, _offsetsDansLOrdre(tete.length, octets, ordre));
      return { tete: tete, parts: parts };
    }
    return { niveaux: niveaux, ajouterBloc: ajouterBloc, terminer: terminer };
  }

  // Image RGB(A) entière → fichier TIFF (Uint8Array), pyramide comprise. Pour les petites images et le
  // garde-fou ; le plan passe par generer(), avec le MÊME écrivain (creerPyramide). opts.bloc : côté des blocs
  // (4 096 par défaut, plus petit au garde-fou pour exercer les deux chemins de la pyramide).
  async function ecrireTiff(pixels, w, h, canaux, opts) {
    const bloc = opts.bloc || 4096;
    const p = creerPyramide(w, h, { compresser: !!opts.compresser, bloc: bloc, epsg: opts.epsg, geo: opts.geo });
    const morceaux = [];
    for (let by = 0; by < h; by += bloc) {
      for (let bx = 0; bx < w; bx += bloc) {
        const bw = Math.min(bloc, w - bx), bh = Math.min(bloc, h - by), b = new Uint8Array(bw * bh * canaux);
        for (let l = 0; l < bh; l++) {
          const o = ((by + l) * w + bx) * canaux;
          b.set(pixels.subarray(o, o + bw * canaux), l * bw * canaux);
        }
        morceaux.push.apply(morceaux, await p.ajouterBloc(b, bw, bh, canaux, bx, by));
      }
    }
    const fin = await p.terminer();
    const tout = [fin.tete].concat(morceaux, fin.parts);
    const out = new Uint8Array(tout.reduce(function(s, u) { return s + u.length; }, 0));
    let o = 0;
    tout.forEach(function(u) { out.set(u, o); o += u.length; });
    return out;
  }

  // ── Calage : affine pixel du raster → coordonnées de la projection ───────────────────────

  // Pixel (i, j) du raster = coin du pixel (PixelIsArea) = point plan (i / r, j / r). Ajustement aux moindres
  // carrés de X = a·i + b·j + c, Y = d·i + e·j + f sur une grille 9 × 9, écart max mesuré sur 17 × 17.
  function calculerGeoref(transform, r, outW, outH, epsg) {
    const KE = window.KmzExport;
    const L93 = window.SigImport && window.SigImport.L93;
    if (epsg !== EPSG_WGS84 && !L93) throw new Error("SigImport.L93 absent");
    const proj = function(i, j) {
      const ll = KE.planToGps(transform, i / r, j / r);
      if (epsg === EPSG_WGS84) return { X: ll.lng, Y: ll.lat, lat: ll.lat };
      const p = L93.versL93(ll.lat, ll.lng);
      return { X: p.x, Y: p.y, lat: ll.lat };
    };
    // Normales 3 × 3 : (u, v) = (i/outW, j/outH) centrés-réduits pour le conditionnement.
    const N = 9, A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], bx = [0, 0, 0], by = [0, 0, 0];
    for (let a = 0; a < N; a++) {
      for (let b = 0; b < N; b++) {
        const u = a / (N - 1), v = b / (N - 1), q = proj(u * outW, v * outH), row = [u, v, 1];
        for (let m = 0; m < 3; m++) {
          for (let k = 0; k < 3; k++) A[m][k] += row[m] * row[k];
          bx[m] += row[m] * q.X; by[m] += row[m] * q.Y;
        }
      }
    }
    const resoudre = function(M, y) {
      const det = function(m) {
        return m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
               m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
      };
      const d = det(M);
      return [0, 1, 2].map(function(c) {
        const Mc = M.map(function(ligne, l) { return ligne.map(function(v, k) { return k === c ? y[l] : v; }); });
        return det(Mc) / d;
      });
    };
    const sX = resoudre(A, bx), sY = resoudre(A, by);
    // Retour aux pixels : u = i / outW, v = j / outH.
    const a = sX[0] / outW, b = sX[1] / outH, c = sX[2];
    const d = sY[0] / outW, e = sY[1] / outH, f = sY[2];

    // Écart max d'un modèle (a, b, c, d, e, f) au calage, en mètres au sol.
    const ecartMax = function(m) {
      let max = 0;
      const M = 17;
      for (let ia = 0; ia < M; ia++) {
        for (let jb = 0; jb < M; jb++) {
          const i = ia / (M - 1) * outW, j = jb / (M - 1) * outH, q = proj(i, j);
          let dX = m.a * i + m.b * j + m.c - q.X, dY = m.d * i + m.e * j + m.f - q.Y;
          if (epsg === EPSG_WGS84) { const k = KE.metresParDegre(q.lat); dX *= k.lng; dY *= k.lat; }
          max = Math.max(max, Math.hypot(dX, dY));
        }
      }
      return max;
    };
    const affine = { a: a, b: b, c: c, d: d, e: e, f: f };

    // Rotation visible : les termes croisés déplacent l'image de plus de SEUIL_ROTATION_PX sur toute sa hauteur
    // (largeur), ou elle est en miroir. Sinon on les abandonne pour la forme tiepoint + pixelscale : un SIG ne
    // redresse alors pas l'image à l'affichage (QGIS le fait au plus proche voisin : marches à 1:1). L'origine est
    // recentrée (c + b·H/2, f + d·W/2, ce que donnerait l'ajustement sans termes croisés) : l'écart ajouté est
    // ≤ SEUIL_ROTATION_PX / 2 par axe, compté dans residuM (le modèle ÉCRIT, comparé au calage).
    const croisePx = Math.max(Math.abs(b) * outH / Math.abs(a), Math.abs(d) * outW / Math.abs(e));
    const sansRotation = a > 0 && e < 0 && croisePx < SEUIL_ROTATION_PX;
    const ecrit = sansRotation ? { a: a, b: 0, c: c + b * outH / 2, d: 0, e: e, f: f + d * outW / 2 } : affine;
    const geo = sansRotation
      ? { pixelScale: [a, -e, 0], tiepoint: [0, 0, 0, ecrit.c, ecrit.f, 0] }
      : { matrice: [a, b, 0, c, d, e, 0, f, 0, 0, 0, 0, 0, 0, 0, 1] };
    const residuAffineM = ecartMax(affine), residuM = sansRotation ? ecartMax(ecrit) : residuAffineM;
    return { geo: geo, mode: sansRotation ? "tiepoint" : "matrice", residuM: residuM, residuAffineM: residuAffineM,
             croisePx: croisePx, affine: ecrit, epsg: epsg };
  }

  // ── Plan courant ─────────────────────────────────────────────────────────────────────────

  function _planId() { return window._currentLoadedPlanId || "default"; }

  // Transformation du calage enregistré (Export externe, Réglages, Générateur), ou null.
  function calageDisponible() {
    const KE = window.KmzExport;
    if (!KE || typeof KE.getCalibration !== "function") return null;
    const c = KE.getCalibration(_planId());
    if (!c || !c.pointA || !c.pointB) return null;
    try { return KE.buildTransformCalib(c); } catch (e) { return null; }
  }

  function _estTelephone() {
    const ios = (typeof window.ktaEstIos === "function") && window.ktaEstIos();
    return ios || /Mobi|Android|iPhone|iPad/i.test((typeof navigator !== "undefined" && navigator.userAgent) || "");
  }

  function plafondPx() {
    let p = PLAFOND_TIFF;
    if (_estTelephone()) p = Math.min(p, PLAFOND_TELEPHONE);
    if (!deflateDisponible()) p = Math.min(p, PLAFOND_SANS_DEFLATE);
    return p;
  }

  function _dims(r) {
    const pc = window.PLAN_CONFIG && window.PLAN_CONFIG.plan;
    return { w: Math.max(1, Math.round(pc.imageWidth * r)), h: Math.max(1, Math.round(pc.imageHeight * r)) };
  }

  // Plus grand facteur (au millième) sous le plafond.
  function _facteurMax(plafond) {
    const pc = window.PLAN_CONFIG.plan;
    let r = Math.floor(Math.sqrt(plafond / (pc.imageWidth * pc.imageHeight)) * 1000) / 1000;
    while (r > 0.001) { const d = _dims(r); if (d.w * d.h <= plafond) break; r = Math.round((r - 0.001) * 1000) / 1000; }
    return Math.min(1, r);
  }

  // Options du rendu canvas d'un bloc (cf exporter.js > _publicGenererCanvas).
  function _optionsRendu(contenu) {
    if (contenu !== "dessins") {
      return { bg: "image", includeImgLayers: false, includeDataLayers: false, ann: {} };
    }
    const vis = (typeof window.MyKTAMapExporterCalquesVisibles === "function")
      ? window.MyKTAMapExporterCalquesVisibles() : { image: [], data: [] };
    const versObjet = function(ids) { const o = {}; ids.forEach(function(id) { o[id] = true; }); return o; };
    // Comme l'export image rapide : calques visibles, toutes les annotations, niveaux affichés.
    const ml = !!(window.APP_CONFIG && window.APP_CONFIG.multiLevel === true);
    const niveaux = (ml && Array.isArray(window.APP_CONFIG.visibleLevels)) ? new Set(window.APP_CONFIG.visibleLevels) : null;
    return {
      bg: "image",
      imageLayers: versObjet(vis.image), includeImgLayers: vis.image.length > 0,
      dataLayers: versObjet(vis.data), includeDataLayers: vis.data.length > 0,
      ann: { points: true, roads: true, zones: true, structures: true, levels: niveaux }
    };
  }

  // Fond d'un bloc rendu (exporter.js > canvas._ktaFond) : un fichier faux n'est jamais écrit en silence.
  // Tuiles du plan introuvables (trous blancs), image du plan plus petite que la résolution demandée (agrandie,
  // donc floue), plan illisible : l'export s'arrête et le dit.
  function _verifierFond(cv) {
    const f = cv && cv._ktaFond;
    if (!f) return;                                       // fond personnalisé : rien à vérifier
    if (f.source === "aucun") throw new Error(t("geotiff.err.fondAbsent"));
    if (f.manquantes > 0) throw new Error(t("geotiff.err.tuilesManquantes", { n: f.manquantes, total: f.tuiles }));
    if (f.finesse < 0.99) throw new Error(t("geotiff.err.imageReduite", { pct: Math.round(f.finesse * 100) }));
  }

  // opts = { contenu: "scan" | "dessins", epsg: 2154 | 4326, facteur, onProgres(fraction) }
  // → { blob, w, h, facteur, octets, dureeMs, mode, residuM, compression, epsg, plafonne, niveaux, fond }
  async function generer(opts) {
    const debut = Date.now();
    const transform = calageDisponible();
    if (!transform) throw new Error(t("geotiff.err.nonCale"));
    if (typeof window.MyKTAMapExporterGenererCanvas !== "function") throw new Error(t("geotiff.err.moteur"));
    const epsg = (opts.epsg === EPSG_WGS84) ? EPSG_WGS84 : EPSG_L93;
    let r = Number(opts.facteur) > 0 ? Number(opts.facteur) : 1;
    let d = _dims(r);
    const plafond = plafondPx();
    if (d.w * d.h > plafond) { r = _facteurMax(plafond); d = _dims(r); }
    const W = d.w, H = d.h;
    const georef = calculerGeoref(transform, r, W, H, epsg);
    const compresser = deflateDisponible();

    const morceaux = [];       // un Blob par bloc : le navigateur peut les sortir de la mémoire vive
    const ios = (typeof window.ktaEstIos === "function") && window.ktaEstIos();
    const BLOC = ios ? 2048 : 4096;   // canvas ≤ 16 Mpx (limite WebKit)
    const pyr = creerPyramide(W, H, { compresser: compresser, bloc: BLOC, epsg: epsg, geo: georef.geo });
    const rendu = _optionsRendu(opts.contenu);
    const nbBlocs = Math.ceil(W / BLOC) * Math.ceil(H / BLOC);
    let fait = 0, fond = null;

    for (let by = 0; by < H; by += BLOC) {
      for (let bx = 0; bx < W; bx += BLOC) {
        const bw = Math.min(BLOC, W - bx), bh = Math.min(BLOC, H - by);
        const cv = await window.MyKTAMapExporterGenererCanvas(Object.assign({}, rendu, {
          scale: r, region: { x: bx / r, y: by / r, w: bw / r, h: bh / r }
        }));
        // Canvas plus petit que le bloc (plafonné, mémoire) : le reste du bloc serait noir.
        if (!cv || cv.width < bw || cv.height < bh || cv._ktaPlafonne) throw new Error(t("geotiff.err.rendu"));
        _verifierFond(cv);
        if (!fond && cv._ktaFond) fond = cv._ktaFond;
        const img = cv.getContext("2d").getImageData(0, 0, bw, bh);
        cv.width = cv.height = 0;
        morceaux.push(new Blob(await pyr.ajouterBloc(img.data, bw, bh, 4, bx, by)));
        fait++;
        if (typeof opts.onProgres === "function") opts.onProgres(fait / nbBlocs);
      }
    }

    // Les tuiles sont écrites dans l'ordre des blocs puis les petits niveaux : l'en-tête suit cet ordre.
    const fin = await pyr.terminer();
    const blob = new Blob([fin.tete].concat(morceaux, fin.parts), { type: "image/tiff" });
    return { blob: blob, w: W, h: H, facteur: r, octets: blob.size, dureeMs: Date.now() - debut,
             mode: georef.mode, residuM: georef.residuM, compression: compresser ? "deflate" : "aucune",
             epsg: epsg, plafonne: r !== (Number(opts.facteur) > 0 ? Number(opts.facteur) : 1),
             niveaux: pyr.niveaux.length, fond: fond };
  }

  // entete() range les tuiles par index ; elles sont écrites par bloc : offsets recalculés dans l'ordre réel.
  function _offsetsDansLOrdre(debut, octetsTuiles, ordre) {
    const offs = new Array(octetsTuiles.length);
    let o = debut;
    ordre.forEach(function(n) { offs[n] = o; o += octetsTuiles[n]; });
    if (o > 0xFFFFFFFF) throw new Error(t("geotiff.err.tropGros"));
    return offs;
  }

  // TileOffsets de chaque IFD de la chaîne, dans l'ordre des niveaux (offs : tous les niveaux à la suite).
  function _reecrireOffsets(tete, offs) {
    const dv = new DataView(tete.buffer, tete.byteOffset, tete.byteLength);
    let ifd = dv.getUint32(4, true), g = 0;
    while (ifd) {
      const nb = dv.getUint16(ifd, true);
      let vu = false;
      for (let i = 0; i < nb; i++) {
        const p = ifd + 2 + i * 12;
        if (dv.getUint16(p, true) !== 324) continue;
        const cnt = dv.getUint32(p + 4, true);
        const o = cnt > 1 ? dv.getUint32(p + 8, true) : p + 8;
        for (let k = 0; k < cnt; k++) dv.setUint32(o + k * 4, offs[g++], true);
        vu = true;
      }
      if (!vu) throw new Error("TileOffsets absent");
      ifd = dv.getUint32(ifd + 2 + nb * 12, true);
    }
    if (g !== offs.length) throw new Error("offsets : " + g + " ≠ " + offs.length);
  }

  // ── Modale ───────────────────────────────────────────────────────────────────────────────

  let _modal = null, _onEchap = null;

  function _fermer() {
    if (_onEchap) { document.removeEventListener("keydown", _onEchap); _onEchap = null; }
    if (_modal) { _modal.remove(); _modal = null; }
  }

  function _radio(nom, valeur, libelle, coche, desactive) {
    return '<label class="kta-export-radio-row' + (desactive ? ' kta-disabled' : '') + '">' +
             '<input type="radio" name="' + nom + '" value="' + valeur + '"' + (coche ? ' checked' : '') +
             (desactive ? ' disabled' : '') + '>' +
             '<span>' + libelle + '</span>' +
           '</label>';
  }

  function _val(nom) {
    const el = _modal && _modal.querySelector('input[name="' + nom + '"]:checked');
    return el ? el.value : null;
  }

  function _majInfo() {
    const el = document.getElementById("kta-geotiff-info");
    if (!el) return;
    const r = Number.parseFloat(_val("geotiff_resol") || "1");
    const d = _dims(r);
    const transform = calageDisponible();
    let mpp = "";
    if (transform && transform.metresParPixel > 0) mpp = (transform.metresParPixel / r).toFixed(3);
    el.textContent = (mpp ? t("geotiff.info.taille", { w: d.w, h: d.h, mpp: mpp })
                          : t("geotiff.info.tailleSeule", { w: d.w, h: d.h })) +
      (_estTelephone() ? " " + t("geotiff.info.telephone") : "") +
      (deflateDisponible() ? "" : " " + t("geotiff.info.sansDeflate"));
  }

  function afficherModale() {
    _fermer();
    const pc = window.PLAN_CONFIG && window.PLAN_CONFIG.plan;
    if (!pc || !pc.imageWidth) { window.ktaAlerte(t("imgexport.alert.noConfig"), { type: "erreur" }); return; }
    const cale = !!calageDisponible();

    // Résolutions : celles qui dépassent le plafond de l'appareil sont grisées ; si aucune ne tient, « Max ».
    const plafond = plafondPx();
    let choix = null;
    const lignes = RESOLS.map(function(r) {
      const d = _dims(r), tient = d.w * d.h <= plafond;
      if (tient && choix === null) choix = r;
      return { r: r, tient: tient };
    });
    let html = lignes.map(function(l) {
      const lib = l.r === 1 ? t("imgexport.format.resol.originale") : (l.r === 0.5 ? "½" : "¼");
      return _radio("geotiff_resol", l.r, lib, l.r === choix, !l.tient);
    }).join("");
    if (choix === null) {
      const rMax = _facteurMax(plafond);
      html += _radio("geotiff_resol", rMax, t("geotiff.resol.max"), true, false);
    }

    const m = document.createElement("div");
    m.id = "kta-geotiff-modal";
    m.className = "kta-readme-modal-overlay";
    m.innerHTML =
      '<div class="kta-readme-modal-boite kta-export-modal-boite">' +
        '<div class="kta-readme-modal-header">' +
          '<span class="kta-readme-modal-titre">' + window.ktaIcone("satellite") + " " + t("geotiff.modal.titre") + '</span>' +
          '<button class="kta-panneau-close" id="kta-geotiff-close" type="button">✕</button>' +
        '</div>' +
        '<div class="kta-readme-modal-corps">' +
          '<p style="font-size:13px; color:var(--kta-texte-2); margin:0 0 12px; line-height:1.5;">' +
            t("geotiff.intro") + '</p>' +
          (cale ? '' :
            '<p id="kta-geotiff-noncale" class="kta-tx-warn" style="font-size:13px; margin:0 0 12px; line-height:1.5;">' +
              t("geotiff.nonCale") + '</p>') +
          '<div class="kta-aide-section">' +
            '<div class="kta-aide-section-titre">' + window.ktaIcone("image") + " " + t("geotiff.contenu.titre") + '</div>' +
            _radio("geotiff_contenu", "scan", t("geotiff.contenu.scan"), true, false) +
            _radio("geotiff_contenu", "dessins", t("geotiff.contenu.dessins"), false, false) +
            (window.KtaExtensions && typeof window.KtaExtensions.caseExportValides === "function" ? window.KtaExtensions.caseExportValides() : "") +
          '</div>' +
          '<div class="kta-aide-section">' +
            '<div class="kta-aide-section-titre">' + window.ktaIcone("globe") + " " + t("geotiff.proj.titre") + '</div>' +
            _radio("geotiff_proj", String(EPSG_L93), t("geotiff.proj.l93"), false, false) +
            _radio("geotiff_proj", String(EPSG_WGS84), t("geotiff.proj.wgs84"), true, false) +
          '</div>' +
          '<div class="kta-aide-section">' +
            '<div class="kta-aide-section-titre">' + t("imgexport.format.resolution") + '</div>' +
            html +
            '<p id="kta-geotiff-info" style="font-size:11.5px; color:var(--kta-texte-3); margin:8px 0 0; line-height:1.45;"></p>' +
          '</div>' +
          '<div class="kta-conv-actions" style="margin-top:14px;">' +
            '<button class="kta-btn kta-btn-ghost" id="kta-geotiff-annuler" type="button">' + t("imgexport.btn.annuler") + '</button>' +
            // Non calé : bouton secondaire ET désactivé (aucun style « désactivé » commun aux .kta-btn).
            '<button class="kta-btn ' + (cale ? 'kta-btn-primary' : 'kta-btn-ghost') + '" id="kta-geotiff-go" type="button"' +
              (cale ? '' : ' disabled aria-describedby="kta-geotiff-noncale" style="cursor:not-allowed;"') + '>' +
              window.ktaIcone("arrow-down-to-line") + " " + t("imgexport.btn.telecharger") + '</button>' +
          '</div>' +
          '<div id="kta-geotiff-erreur" class="kta-conv-erreur" style="display:none;"></div>' +
        '</div>' +
      '</div>';
    document.documentElement.appendChild(m);
    _modal = m;

    document.getElementById("kta-geotiff-close").addEventListener("click", _fermer);
    document.getElementById("kta-geotiff-annuler").addEventListener("click", _fermer);
    m.addEventListener("click", function(e) { if (e.target === m) _fermer(); });
    _onEchap = function(e) { if (e.key === "Escape") _fermer(); };
    document.addEventListener("keydown", _onEchap);
    m.querySelectorAll('input[name="geotiff_resol"]').forEach(function(el) { el.addEventListener("change", _majInfo); });
    _majInfo();

    const go = document.getElementById("kta-geotiff-go");
    go.addEventListener("click", async function() {
      // innerHTML : l'icône du bouton revient avec son libellé après la progression.
      const texte = go.innerHTML;
      go.disabled = true;
      const err = document.getElementById("kta-geotiff-erreur");
      err.style.display = "none";
      try {
        const res = await generer({
          contenu: _val("geotiff_contenu") || "scan",
          epsg: Number.parseInt(_val("geotiff_proj") || String(EPSG_WGS84), 10),
          facteur: Number.parseFloat(_val("geotiff_resol") || "1"),
          onProgres: function(f) { go.innerHTML = window.ktaIcone("loader-circle") + " " + Math.round(f * 100) + " %"; }
        });
        _telecharger(res);
        _fermer();
      } catch (e) {
        console.error("[GeotiffExport]", e);
        err.textContent = t("imgexport.erreur.prefixe", { msg: (e && e.message) || e });
        err.style.display = "block";
        go.disabled = false;
        go.innerHTML = texte;
      }
    });
  }

  function _telecharger(res) {
    const nomPlan = String((window.PLAN_CONFIG && window.PLAN_CONFIG.plan && window.PLAN_CONFIG.plan.name) || "plan")
      .replace(/[^a-z0-9]+/gi, "_");
    const a = document.createElement("a");
    const url = URL.createObjectURL(res.blob);
    a.href = url;
    a.download = "MyKTAMap_" + nomPlan + "_" + new Date().toISOString().slice(0, 10) + "_" +
                 (res.epsg === EPSG_WGS84 ? "WGS84" : "L93") + ".tif";
    a.click();
    setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
    if (window.OOMGuard && typeof window.OOMGuard.showToast === "function") {
      window.OOMGuard.showToast(t(res.plafonne ? "geotiff.faitPlafonne" : "geotiff.fait", {
        w: res.w, h: res.h, mo: (res.octets / 1048576).toFixed(1), s: Math.round(res.dureeMs / 1000)
      }), "success");
      // Calage écrit (courbure de la projection, termes croisés abandonnés) à plus de 0,5 m : dit, jamais tu.
      if (res.residuM > ECART_SIGNALE_M) {
        window.OOMGuard.showToast(t(res.epsg === EPSG_L93 ? "geotiff.ecartL93" : "geotiff.ecartWgs84",
                                    { m: res.residuM.toFixed(1) }), "warn");
      }
    }
  }

  window.GeotiffExport = {
    afficherModale: afficherModale,
    generer: generer,
    calageDisponible: calageDisponible,
    // Pour le garde-fou Node et le checkup : fonctions pures, sans DOM.
    _interne: { TUILE: TUILE, entete: entete, ecrireTiff: ecrireTiff, extraireTuile: extraireTuile,
                creerPyramide: creerPyramide, niveauxPyramide: niveauxPyramide, reduire2: reduire2,
                verifierFond: _verifierFond, PLAFOND_TIFF: PLAFOND_TIFF, SEUIL_ROTATION_PX: SEUIL_ROTATION_PX,
                appliquerPredicteur: appliquerPredicteur, geoKeys: geoKeys, calculerGeoref: calculerGeoref,
                offsetsDansLOrdre: _offsetsDansLOrdre, reecrireOffsets: _reecrireOffsets,
                deflateDisponible: deflateDisponible }
  };
  console.log("[GeotiffExport] module chargé");
})();
