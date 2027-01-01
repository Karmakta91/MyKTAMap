/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dMacon.js — effet `macon` du rendu enrichi de la vue 3D (cran « Élevé » ; état : vue3dEnrichi.js) : maçonneries
// bâties pierre par pierre. Murs en ligne et parpaings (_murMacon), parois en pierre des galeries, des puits et du mur
// d'une porte (_feuilleMacon), pierre des margelles (_pierreMargelle) ; pilier à bras et arc : leurs constantes ici,
// leur dessin dans vue3dObjets.js.
// ⚠️ contrat : du dessin seulement, creusé vers l'intérieur du mur, jamais dans le passage ; collisions, mesures et
// formes posées sur une face lisent le contour relevé.
// ⚠️ contrat : deux couches. Un fond de mortier FERMÉ, d'un bord à l'autre de la face, et devant lui une plaque par
// pierre, sans chant : quoi qu'il arrive aux pierres, aucun jour. Le fond rejoint le contour exact au pied, et partout
// où quelque chose touche le mur (vue3dEnrichi.js > _ancresDe).
// 🩸 Les pierres sont celles que montre la texture (_trame, tirée comme elle) : coordonnées de texture en mètres du
// mur, un joint peint tombe sur un joint creusé. Changer un appareil (PIERRE, PARPAING) change les deux ensemble.
// Partie de la vue 3D : espace partagé et contrats en tête de vue3d.js · Doc : docs/architecture/vue3d.md §
// Maçonneries irrégulières · Garde-fou : checkup-vue-3d.js § 65 (KTA_V3D_SEUL=macon-irreguliere).

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { Lot, MUR_PIERRE, OMBRE_CONTACT, PARPAING, PIERRE, _ancresDe, _anneau, _assisesParpaing, _assisesPierre,
    _bruit3, _dessus, _doux, _epaisseurLigne, _estLigne, _fondPied, _jusquA, _libreDe, _origineMotif, _pavesLigne, _px,
    _rubansLigne, _tubes } = V;
  let _centreScene, _distTuile;   // vue3dDeplacement.js
  V.aLier.push(function () { ({ _centreScene, _distTuile } = V); });
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  // Longueurs en m. `ventre` : creux des grandes ondulations de la face (longueur `onde`), `tete` : recul du haut du
  // mur sous le plafond ; `retrait` : pierre plus ou moins rentrée, `biais` : ses coins, `fond` : mortier derrière la
  // face ; `coin` : arête abattue aux angles du mur, tirée par assise ; `assise` : lits qui montent et descendent ;
  // `teinte` : écart de clarté d'une pierre à l'autre ; `penche` : normale penchée de même (la lampe accroche chaque
  // pierre autrement), `bombe` : normales ouvertes vers les bords d'une pierre, [le long du mur, en hauteur]. 🩸 Le
  // long du mur, à peine : dans un couloir étroit la lampe rase la paroi, une pierre un peu détournée devient noire.
  // `jeu` : bords rognés à chaque coin ; `eclat` : part des coins cassés, de `brise` m. Parpaing : le même
  // dessin, presque droit.
  const MACON = {
    pierre: { ventre: 0.045, onde: 2.4, tete: 0.03, retrait: 0.024, biais: 0.007, fond: 0.046, coin: [0.012, 0.075],
      assise: 0.022, teinte: 0.2, penche: [0.08, 0.3], bombe: [0.05, 0.14], jeu: 0.02, eclat: 0.16,
      brise: [0.03, 0.09] },
    parpaing: { ventre: 0.012, onde: 3, tete: 0.006, retrait: 0.004, biais: 0.0015, fond: 0.012, coin: [0.004, 0.022],
      assise: 0.003, teinte: 0.08, penche: [0.03, 0.08], bombe: [0.02, 0.07], jeu: 0.003, eclat: 0.07,
      brise: [0.015, 0.05] },
    // Mur d'une porte : 12 cm d'épaisseur en tout, creusé des deux côtés.
    mince: { ventre: 0.006, onde: 1.2, tete: 0, retrait: 0.012, biais: 0.003, fond: 0.02, coin: [0, 0],
      assise: 0.014, teinte: 0.2, penche: [0.08, 0.3], bombe: [0.05, 0.14], jeu: 0.014, eclat: 0.16,
      brise: [0.03, 0.09] }
  };
  const MACON_MS = 4;   // temps donné aux maçonneries à bâtir, par image (_finirMacon)
  // m : au-delà, une tuile garde ses murs droits. 🩸 Plus court que la portée d'usine (vue3d.js > PORTEE), le passage
  // du mur droit au mur bâti se voit en marchant, lampe forte surtout.
  const PRES = 30;
  // Feuille (paroi d'un seul côté) : pas sous ces longueur et hauteur (m) — ni margelle, ni facette de cage ronde.
  const FEUILLE = { long: 0.75, haut: 0.6 };
  // Maillage du fond : colonnes tous les `pas` m (`pasPres` près de ce qui touche la face), lit de pose de `lit` m au
  // pied et à la tête ; `epaisseur` : part de l'épaisseur du mur que le creux peut prendre ; `pierres` : au plus par
  // mur, au-delà le fond seul ; `sombre` : mortier assombri au fond d'un joint ; `mince` : morceau de
  // pierre plus court que cela, laissé à sa voisine ; `bout` : distance sur laquelle une paroi de galerie revient au
  // contour à ses deux bouts, `large` : ses colonnes plus espacées.
  const MAILLE = { pas: 0.75, pasPres: 0.35, lit: 0.045, epaisseur: 0.28, pierres: 2600, sombre: 0.7,
    mince: 0.06, bout: 0.4, large: 1.45, eps: 0.002 };

  // ── Trame de la texture ───────────────────────────────────────────────────────────────────────────────

  const _trames = {};
  // Appareil peint d'un genre → { m, lits: [{ bas, haut (m, joints exclus), joints: [{ x, demi, dp }] }] } ; dp :
  // avance du joint du bas au haut de la pierre.
  function _trame(genre) {
    if (_trames[genre]) return _trames[genre];
    const P = genre === "parpaing" ? PARPAING : PIERRE, k = _px(P) / P.m;
    let g = P.graine;
    // Même tirage que la peinture : vue3dTextures.js > _texturesPeintes.
    const alea = function () { g = (g * 16807) % 2147483647; return g / 2147483647; };
    const A = (genre === "parpaing" ? _assisesParpaing(alea) : _assisesPierre(alea)).assises, n = A.length;
    return (_trames[genre] = { m: P.m, lits: A.map(function (a, i) {
      const ap = i + 1 < n ? A[i + 1].bas : A[0].bas + P.m * k;
      const bas = (a.bas + A[(i + n - 1) % n].demiLit) / k, haut = (ap - a.demiLit) / k;
      return { bas: bas, haut: haut, joints: a.blocs.map(function (b) {
        return { x: b.x / k, demi: b.demi / k, dp: b.pente * (haut - bas) };
      }).sort(function (p, q) { return p.x - q.x; }) };
    }) });
  }

  // Tirage [0, 1] d'un quadruplet d'entiers : le même à chaque reconstruction et sur chaque appareil.
  function _tirage(a, b, c, d) {
    let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177) ^ Math.imul(d, 974634131);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  // ── Une face ──────────────────────────────────────────────────────────────────────────────────────────

  // Face de p à q (m), normale visible (nx, nz), texture à `u0` m en p → colonnes, relief et place. `o` : { R (réglage
  // de MACON), A (ancres ou null), pres (facultatif : part du creux permise en x, z), cotes (contour du mur : son
  // épaisseur borne le creux), bouts : revient au contour à ses deux bouts }.
  function _face(p, q, nx, nz, u0, o) {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), ux = (q[0] - p[0]) / l, uz = (q[1] - p[1]) / l, R = o.R;
    const f = { x: p[0], z: p[1], l: l, ux: ux, uz: uz, nx: nx, nz: nz, u0: u0, cols: [], libre: [], a: [], c: [],
      w: [], i: 0, graine: [Math.round(p[0] * 100), Math.round(p[1] * 100)] };
    const pas = o.A && (o.A.segs.length || o.A.ronds.length) ? MAILLE.pasPres : MAILLE.pas;
    const n = Math.max(1, Math.round(l / (pas * (o.bouts ? MAILLE.large : 1))));
    for (let i = 0; i <= n; i++) f.cols.push(l * i / n);
    if (o.bouts && l > 0.6) f.cols.splice(1, 0, Math.min(0.15, f.cols[1] / 2));
    if (o.bouts && l > 0.6) f.cols.splice(f.cols.length - 1, 0, l - Math.min(0.15, f.cols[1]));
    const total = R.ventre + R.tete + R.retrait + 2 * R.biais + R.fond, dedans = Math.min(0.03, l / 2);
    f.cols.forEach(function (s) {
      const x = p[0] + ux * s, z = p[1] + uz * s, b = Math.max(dedans, Math.min(l - dedans, s));
      let k = (o.A ? _libreDe(o.A, x, z) : 1) * (o.pres ? o.pres(x, z) : 1);
      if (o.cotes) {
        const ep = _jusquA(o.cotes, p[0] + ux * b, p[1] + uz * b, -nx, -nz, 1);
        k *= Math.min(1, MAILLE.epaisseur * ep / total);
      }
      if (o.bouts) k *= _doux(Math.min(s, l - s) / Math.min(MAILLE.bout, l / 2));
      f.libre.push(k);
      f.a.push(_onde(x, z, R.onde, 0));
      f.c.push(R.tete ? _onde(x, z, R.onde * 1.3, 7) : 0);
      f.w.push(R.assise * (2 * _onde(x, z, 1.7, 23) - 1));   // lits qui montent et descendent : décalage de l'appareil
    });
    return f;
  }

  function _onde(x, z, m, y) { return Math.max(0, Math.min(1, (_bruit3(x / m, y + 0.5, z / m) - 0.22) / 0.56)); }

  // Valeur de la colonne en s (m), droite d'une colonne à l'autre ; f.i : colonne de la dernière lecture.
  function _lire(f, champ, s) {
    const c = f.cols;
    let i = f.i;
    while (i > 0 && s < c[i]) i--;
    while (i + 2 < c.length && s > c[i + 1]) i++;
    f.i = i;
    const t = Math.max(0, Math.min(1, (s - c[i]) / (c[i + 1] - c[i])));
    return f[champ][i] * (1 - t) + f[champ][i + 1] * t;
  }

  // Profondeur (m) de la grande ondulation en s, à la part t de la hauteur : nulle au pied.
  const RANGS = [0, 0.35, 0.7, 1], GALBE = [0, 1, 0.9, 0];
  function _galbe(t) {
    const i = t < RANGS[1] ? 0 : t < RANGS[2] ? 1 : 2;
    return GALBE[i] + (GALBE[i + 1] - GALBE[i]) * (t - RANGS[i]) / (RANGS[i + 1] - RANGS[i]);
  }
  function _creux(f, j, t, o) {   // à la colonne j
    return o.R.ventre * f.a[j] * _galbe(t) + (o.tete ? o.R.tete * f.c[j] * t : 0);
  }
  function _ventre(f, s, t, o) {
    return o.R.ventre * _lire(f, "a", s) * _galbe(t) + (o.tete ? o.R.tete * _lire(f, "c", s) * t : 0);
  }

  // ── Dessin ────────────────────────────────────────────────────────────────────────────────────────────

  // P.col : teinte { r, g, b } des sommets (blanc sans elle).
  function _sommet(lot, P, i) {
    lot.p.push(P.x[i], P.y[i], P.z[i]);
    lot.n.push(Math.round(P.nx[i] * 127), Math.round(P.ny[i] * 127), Math.round(P.nz[i] * 127));
    const c = Math.max(0, Math.min(255, 255 * P.k[i])), t = P.col;
    if (t) lot.c.push(Math.round(c * t.r), Math.round(c * t.g), Math.round(c * t.b));
    else { const g = Math.round(c); lot.c.push(g, g, g); }
    lot.uv.push(P.u[i], P.v[i]);
  }

  // Quadrilatère bas-gauche, bas-droite, haut-droite, haut-gauche ; face avant du côté de la normale.
  function _quad(lot, P, a, b, c, d, dos) {
    if (dos) { _sommet(lot, P, a); _sommet(lot, P, b); _sommet(lot, P, c); _sommet(lot, P, a); _sommet(lot, P, c);
      _sommet(lot, P, d); return; }
    _sommet(lot, P, a); _sommet(lot, P, c); _sommet(lot, P, b); _sommet(lot, P, a); _sommet(lot, P, d);
    _sommet(lot, P, c);
  }

  function _points() { return { x: [], y: [], z: [], nx: [], ny: [], nz: [], k: [], u: [], v: [] }; }
  function _point(P, x, y, z, nx, ny, nz, k, u, v) {
    P.x.push(x); P.y.push(y); P.z.push(z); P.nx.push(nx); P.ny.push(ny); P.nz.push(nz); P.k.push(k); P.u.push(u);
    P.v.push(v);
    return P.x.length - 1;
  }

  // Ombre de contact au pied (OMBRE_CONTACT), à la hauteur y au-dessus de `sol`.
  function _contact(o, y) {
    const d = (y - o.sol) / OMBRE_CONTACT.haut;
    return !o.ombre || d >= 1 ? 1 : OMBRE_CONTACT.force + (1 - OMBRE_CONTACT.force) * Math.max(0, d);
  }

  // Coin entre la face f et la suivante g → { vif : arête (abattue par assise), x, z, k : bissectrice et son
  // allongement } ; 🩸 angle rentrant ou à peine marqué : point commun aux deux faces, sur la bissectrice.
  function _coin(f, g) {
    const cos = f.ux * g.ux + f.uz * g.uz, saillant = f.ux * g.uz - f.uz * g.ux > 0;
    const sx = f.nx + g.nx, sz = f.nz + g.nz, L = Math.hypot(sx, sz);
    return { vif: saillant && cos < 0.75, x: L > 0.3 ? sx / L : 0, z: L > 0.3 ? sz / L : 0, k: L > 0.3 ? 2 / L : 0 };
  }

  // Fond de mortier de la face, fermé d'un bout à l'autre ; `av`, `ap` : ses coins (null : bout au contour). Rend les
  // points de sa tête.
  function _fondFace(lot, f, av, ap, avF, apF, y0, y1, o) {
    const H = y1 - y0, b = Math.min(MAILLE.lit, H / 6), P = _points(), R = o.R, tete = [];
    const ys = [y0, y0 + b, y0 + H * RANGS[1], y0 + H * RANGS[2], y1 - b, y1], n = ys.length, der = f.cols.length - 1;
    const prof = function (g, c, j) {   // profondeur de la face g à sa colonne c, au rang j
      const t = (ys[j] - y0) / H, plein = j === 0 || (j === n - 1 && !o.tete) ? 0 : 1;
      const creux = plein * (o.nu ? 0 : R.fond * g.libre[c] * (j === n - 1 ? 0.75 : 1));
      return { d: g.libre[c] * _creux(g, c, t, o) + creux + (plein && !o.nu ? MAILLE.eps : 0), c: creux / R.fond };
    };
    for (let c = 0; c <= der; c++) {
      const s = f.cols[c], coin = c === 0 ? av : c === der ? ap : null, g = c === 0 ? avF : apF, w = f.w[c];
      const bx = f.x + f.ux * s, bz = f.z + f.uz * s;
      for (let j = 0; j < n; j++) {
        const q = prof(f, c, j);
        let x = bx - f.nx * q.d, z = bz - f.nz * q.d;
        if ((c === 0 || c === der) && !coin) { x = bx; z = bz; q.c = 0; }
        else if (coin) {
          const e = prof(g, c === 0 ? g.cols.length - 1 : 0, j).d, det = f.nx * g.nz - f.nz * g.nx;
          if (Math.abs(det) > 0.3) {   // croisement des deux faces reculées
            x = bx + (-q.d * g.nz + e * f.nz) / det; z = bz + (q.d * g.nx - e * f.nx) / det;
          } else { const d = (q.d + e) / 2; x = bx - coin.x * d * coin.k; z = bz - coin.z * d * coin.k; }
        }
        const clair = _contact(o, ys[j]) * (o.clair || 1) * (1 - MAILLE.sombre * Math.min(1, q.c));
        _point(P, x, ys[j], z, f.nx, 0, f.nz, clair, f.u0 + s, ys[j] + o.dv + w);
        if (j === n - 1 && c < der) tete.push([x, z]);
      }
      if (!c) continue;
      const G = (c - 1) * n, D = c * n;
      for (let j = 0; j + 1 < n; j++) _quad(lot, P, G + j, D + j, D + j + 1, G + j + 1, o.dos);
    }
    return tete;
  }

  // Pierres d'une assise `L` (décalée de `dec` m dans la texture, rang `r`) sur la face f. Rend les bords laissés aux
  // deux coins : [début, fin], chacun { P, bas, haut } ou null (rien à cette hauteur).
  function _pierres(lot, f, L, dec, r, av, ap, y0, y1, T, o) {
    const R = o.R, H = y1 - y0, bords = [null, null], coupes = [], G = f.graine;
    const abat = function (coin, g, bout) {   // recul du bord au coin (m), et retrait commun à un coin non vif
      const k = _lire(f, "libre", bout ? f.l : 0), t = _tirage(g[0], g[1], r, 5);
      return coin && coin.vif ? Math.min(f.l * 0.3, k * (R.coin[0] + (R.coin[1] - R.coin[0]) * t * t)) : 0;
    };
    const finG = o.graineFin || [Math.round((f.x + f.ux * f.l) * 100), Math.round((f.z + f.uz * f.l) * 100)];
    for (let k = Math.floor(f.u0 / T.m) - 1; k * T.m < f.u0 + f.l; k++) {
      L.joints.forEach(function (j) {
        const s = j.x + k * T.m - f.u0;
        if (s > MAILLE.mince && s < f.l - MAILLE.mince) coupes.push([s, j.demi, j.dp]);
      });
    }
    const s0 = abat(av, G, false), s1 = f.l - abat(ap, finG, true), n = coupes.length;
    for (let i = 0; i <= n; i++) {
      const g = i ? coupes[i - 1] : null, d = i < n ? coupes[i] : null;
      const S = [g ? g[0] + g[1] : s0, d ? d[0] - d[1] : s1, d ? d[0] + d[2] - d[1] : s1, g ? g[0] + g[2] + g[1] : s0];
      const rang = Math.round((g ? g[0] : 0) * 50), h = function (c) { return _tirage(G[0] + rang, G[1], r, c); };
      // 🩸 Une pierre est plate d'un bout à l'autre : jamais derrière le fond au droit d'une colonne qu'elle enjambe.
      let libre = Math.min(_lire(f, "libre", S[0]), _lire(f, "libre", S[1])), trop = 0;
      const tm = Math.max(0, Math.min(1, ((L.bas + L.haut) / 2 + dec - o.dv - y0) / H)), vA = _ventre(f, S[0], tm, o);
      const vB = _ventre(f, S[1], tm, o);
      for (let j = f.i; j >= 0 && f.cols[j] > S[0]; j--) {   // f.i : la colonne de S[1], lue juste avant
        const c = f.cols[j];
        if (c >= S[1]) continue;
        libre = Math.min(libre, f.libre[j]);
        trop = Math.max(trop, vA + (vB - vA) * (c - S[0]) / (S[1] - S[0]) - _creux(f, j, tm, o));
      }
      const recul = R.retrait * h(1) - trop, bs = R.biais * (2 * h(2) - 1), by = R.biais * (2 * h(3) - 1);
      const clair = (o.clair || 1) * (1 - R.teinte * h(4)), PX = [], PY = [], PZ = [], W = [];
      let vide = false;
      for (let c = 0; c < 4; c++) {
        const jeu = libre * R.jeu, haut = c > 1;
        const dedans = (c === 0 || c === 3 ? (g ? jeu : 0) : (d ? -jeu : 0)) * h(10 + c);
        const s = Math.max(0, Math.min(f.l, S[c] + dedans)), bx = f.x + f.ux * s, bz = f.z + f.uz * s;
        const w = _lire(f, "w", s), rogne = jeu * h(20 + c) * 0.6;
        const y = Math.max(y0, Math.min(y1, (haut ? L.haut - rogne : L.bas + rogne) + dec - o.dv - w));
        const coin = s === 0 && !g ? av : s === f.l && !d ? ap : null, t = (y - y0) / H;
        let ret = recul + (c === 0 || c === 3 ? -bs : bs) + (haut ? by : -by);
        const doux = coin && !coin.vif;
        if (doux) { const q = g ? finG : G; ret = R.retrait * _tirage(q[0], q[1], r, 6); }
        const p = Math.max(0, libre * (_ventre(f, s, t, o) + (doux ? ret : Math.max(-trop, ret))));
        PX.push(bx - (doux ? coin.x * coin.k : f.nx) * p); PZ.push(bz - (doux ? coin.z * coin.k : f.nz) * p);
        PY.push(y); W.push([f.u0 + s, y + o.dv + w]);
      }
      if (PY[3] - PY[0] < 0.02 || PY[2] - PY[1] < 0.02 || S[1] - S[0] < 0.01 || S[2] - S[3] < 0.01) vide = true;
      if (vide) continue;
      // Normale de la pierre (diagonales), ouverte vers chaque bord : la lampe accroche l'arrondi.
      const ax = PX[2] - PX[0], ay = PY[2] - PY[0], az = PZ[2] - PZ[0];
      const ex = PX[3] - PX[1], ey = PY[3] - PY[1], ez = PZ[3] - PZ[1];
      let nx = ay * ez - az * ey, ny = az * ex - ax * ez, nz = ax * ey - ay * ex, l = Math.hypot(nx, ny, nz) || 1;
      if (nx * f.nx + nz * f.nz < 0) l = -l;
      const pu = R.penche[0] * libre * (h(5) - 0.5), pv = R.penche[1] * libre * (h(6) - 0.5);
      nx = nx / l + f.ux * pu; ny = ny / l + pv; nz = nz / l + f.uz * pu;
      const P = _points(), qu = R.bombe[0], qv = R.bombe[1];
      for (let c = 0; c < 4; c++) {
        const cs = c === 0 || c === 3 ? -qu : qu;
        const vx = nx + f.ux * cs, vy = ny + (c > 1 ? qv : -qv), vz = nz + f.uz * cs;
        const L2 = Math.hypot(vx, vy, vz);
        _point(P, PX[c], PY[c], PZ[c], vx / L2, vy / L2, vz / L2, clair * _contact(o, PY[c]), W[c][0], W[c][1]);
      }
      const e = Math.floor(h(30) * 4), casse = libre > 0.5 && h(31) < R.eclat && (e === 0 || e === 3 ? g : d);
      if (casse) _ecorner(lot, P, e, R.brise[0] + (R.brise[1] - R.brise[0]) * h(32), o);
      else _quad(lot, P, 0, 1, 2, 3, o.dos);
      o.n++;
      if (!g) bords[0] = { P: P, bas: 0, haut: 3 };
      if (!d) bords[1] = { P: P, bas: 1, haut: 2 };
    }
    return bords;
  }

  // Pierre au coin `e` cassé sur `b` m : le quadrilatère moins ce coin.
  function _ecorner(lot, P, e, b, o) {
    const l = Math.abs(P.u[1] - P.u[0]), h = Math.abs(P.y[3] - P.y[0]), ici = [];
    const vers = function (j, d, L) {   // point à d m du coin e, vers le sommet j
      const t = Math.min(0.4, d / Math.max(L, 0.01)), m = function (k) { return P[k][e] + (P[k][j] - P[k][e]) * t; };
      return _point(P, m("x"), m("y"), m("z"), m("nx"), m("ny"), m("nz"), m("k"), m("u"), m("v"));
    };
    const cote = [1, 0, 3, 2][e], pile = [3, 2, 1, 0][e];
    const i = vers(cote, b, l), j = vers(pile, b * 0.7, h), pas = [0, 1, 2, 3];
    pas.forEach(function (c) {   // tour du contour, le coin remplacé par ses deux points
      if (c !== e) ici.push(c); else if ((e + 1) % 4 === cote) ici.push(j, i); else ici.push(i, j);
    });
    for (let k = 1; k + 1 < ici.length; k++) {
      const a = o.dos ? [ici[0], ici[k], ici[k + 1]] : [ici[0], ici[k + 1], ici[k]];
      a.forEach(function (c) { _sommet(lot, P, c); });
    }
  }

  // Arête abattue d'une assise, du bord de la pierre d'avant à celui de la pierre d'après.
  function _abattre(lot, a, b, o) {
    if (!a || !b) return;
    const Q = _points(), l = Math.hypot(b.P.x[b.bas] - a.P.x[a.bas], b.P.z[b.bas] - a.P.z[a.bas]);
    if (l < 1e-4) return;
    [[a, "bas", 0], [b, "bas", l], [b, "haut", l], [a, "haut", 0]].forEach(function (q) {
      const P = q[0].P, i = q[0][q[1]], j = a[q[1]];
      _point(Q, P.x[i], P.y[i], P.z[i], P.nx[i], P.ny[i], P.nz[i], P.k[i] * 0.96, a.P.u[j] + q[2], P.v[i]);
    });
    _quad(lot, Q, 0, 1, 2, 3, o.dos);
  }

  function _litsEntre(T, v0, v1, marge, fn) {
    for (let k = Math.floor((v0 - marge) / T.m); k * T.m < v1 + marge; k++) {
      T.lits.forEach(function (L, i) {
        const dec = k * T.m;
        if (L.haut + dec > v0 - marge && L.bas + dec < v1 + marge) fn(L, dec, k * T.lits.length + i);
      });
    }
  }

  // Bout de mur noyé dans un autre, à fleur de sa face (jonction en T : axe sur axe) : rentré de 10 cm, il ne se
  // dessine plus dans le plan de l'autre. Même sens de parcours : même côté du mur ; un bout qui s'appuie dehors a le
  // sens contraire et reste en place.
  function _rentrerBouts(ring, A) {
    const N = ring.length, out = ring.map(function (p) { return p.slice(); });
    ring.forEach(function (p, i) {
      const q = ring[(i + 1) % N], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l > 1 || l < 1e-6) return;
      const ux = (q[0] - p[0]) / l, uz = (q[1] - p[1]) / l;
      const noye = A.segs.some(function (s) {
        const L = Math.hypot(s[2] - s[0], s[3] - s[1]) || 1, x = (s[2] - s[0]) / L, z = (s[3] - s[1]) / L;
        const a = (p[0] - s[0]) * x + (p[1] - s[1]) * z, d = (p[0] - s[0]) * z - (p[1] - s[1]) * x;
        return ux * x + uz * z > 0.999 && Math.abs(d) < 0.01 && a > 0.1 && a + l < L - 0.1;
      });
      if (!noye) return;
      [i, (i + 1) % N].forEach(function (k) { out[k][0] -= uz * 0.1; out[k][1] += ux * 0.1; });
    });
    return out;
  }

  // Contour fermé `ring` (sens positif) de y0 à y1 : fond, pierres, arêtes, dessus. o.motif(p, q) (facultatif) :
  // texture d'une face en p (m), sinon l'appareil fait le tour du contour depuis `u0`.
  function _contourMacon(lot, ring, y0, y1, u0, genre, o) {
    const T = _trame(genre), N = ring.length, cotes = ring.map(function (p, i) {
      const q = ring[(i + 1) % N];
      return [p[0], p[1], q[0], q[1]];
    }), faces = [];
    o.cotes = cotes;
    let u = u0, aire = 0;
    ring.forEach(function (p, i) {
      const q = ring[(i + 1) % N], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l < 1e-6) return;
      if (o.motif) u = o.motif(p, q, u);
      faces.push(_face(p, q, (q[1] - p[1]) / l, -(q[0] - p[0]) / l, u, o));
      u += l; aire += l * (y1 - y0);
    });
    if (faces.length < 3) return false;
    const n = faces.length, coins = faces.map(function (f, i) { return _coin(f, faces[(i + 1) % n]); });
    // Un coin est lu pareil de ses deux faces.
    faces.forEach(function (f, i) {
      const g = faces[(i + 1) % n], c = f.cols.length - 1, k = Math.min(f.libre[c], g.libre[0]);
      f.libre[c] = g.libre[0] = k;
    });
    o.nu = aire * (genre === "parpaing" ? 11 : 3.6) + n * 6 > MAILLE.pierres;
    if (!o.nu) {
      _litsEntre(T, y0 + o.dv, y1 + o.dv, o.R.assise, function (L, dec, r) {
        const B = faces.map(function (f, i) {
          return _pierres(lot, f, L, dec, r, coins[(i + n - 1) % n], coins[i], y0, y1, T, o);
        });
        B.forEach(function (b, i) { _abattre(lot, b[1], B[(i + 1) % n][0], o); });
      });
    }
    const tete = [];   // le fond après les pierres : caché derrière elles, il n'est pas calculé
    faces.forEach(function (f, i) {
      const j = (i + n - 1) % n;
      Array.prototype.push.apply(tete, _fondFace(lot, f, coins[j], coins[i], faces[j], faces[(i + 1) % n], y0, y1, o));
    });
    _dessus(lot, o.tete ? tete : ring, y1, { r: 1, g: 1, b: 1 }, 1);
    return true;
  }

  // ── Murs ──────────────────────────────────────────────────────────────────────────────────────────────

  // Texture du mur en ligne droit (vue3d.js > _murLigne : pavé par pavé) lue sur le contour d'un seul tenant.
  // ⚠️ contrat : le mur bâti garde les joints du mur droit qu'il remplace, sinon ses pierres glissent à l'approche.
  function _motifLigne(points, paves, sc, m) {
    const l = [];
    let suivi = _origineMotif([[points[0].x / sc, points[0].y / sc]], m);
    paves.forEach(function (v) {
      let s = suivi;
      v.ring.forEach(function (a, i) {
        const b = v.ring[(i + 1) % v.ring.length], n = Math.hypot(b[0] - a[0], b[1] - a[1]);
        l.push({ x: a[0], z: a[1], ux: (b[0] - a[0]) / n, uz: (b[1] - a[1]) / n, l: n, s: s });
        s += n;
      });
      suivi += v.l;
    });
    return function (p, q, u) {
      const n = Math.hypot(q[0] - p[0], q[1] - p[1]), mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
      const f = l.find(function (c) {
        const t = (mx - c.x) * c.ux + (mz - c.z) * c.uz;
        return ((q[0] - p[0]) * c.ux + (q[1] - p[1]) * c.uz) / n > 0.999 && t > 0 && t < c.l &&
          Math.abs((mx - c.x) * c.uz - (mz - c.z) * c.ux) < 0.12;
      });
      return f ? f.s + (p[0] - f.x) * f.ux + (p[1] - f.z) * f.uz : u;
    };
  }

  // Mur `s` (parpaing ou pierre de taille : `genre`) du pied au plafond h, dans son lot → relevé ; false : il reste
  // droit.
  function _murMacon(lot, s, h, genre) {
    const e = _e;
    const ligne = _estLigne(s.type), ep = ligne ? _epaisseurLigne(s.type) : 0, p0 = s.points && s.points[0];
    const rings = (ligne ? _rubansLigne(s.points, e.sc, ep) : [_anneau(s.points, e.sc)])
      .filter(function (r) { return r.length > 2; });
    if (!rings.length || !p0) return false;
    const m = genre === "parpaing" ? PARPAING.m : MUR_PIERRE.m;
    const paves = ligne ? _pavesLigne(s.points, e.sc, ep) : null;
    const A = _ancresDe(ligne ? paves.map(function (q) { return q.ring; }) : rings);
    const motif = ligne ? _motifLigne(s.points, paves, e.sc, m) : null;
    // Tête reculée seulement sous un plafond plein : ni trémie, ni niveau entremêlé, ni débouché.
    const tete = !(e.entre || []).length && !(e.pentes || []).length && !(e.masses || []).length;
    let n = 0;
    rings.forEach(function (ring) {
      const fond = _fondPied(ring) || 0;
      const o = { R: MACON[genre], A: A, dv: lot.dv || 0, ombre: !!lot.ombre, sol: fond, tete: tete, n: 0,
        motif: motif };
      _contourMacon(lot, ligne ? _rentrerBouts(ring, A) : ring, fond, h, _origineMotif(ring, m), genre, o);
      n += o.n;
    });
    return { murs: 1, pierres: n };
  }

  // ── Parois d'un seul côté ─────────────────────────────────────────────────────────────────────────────

  // Paroi de pierre de p à q (m), de y0 à y1 (vue3dObjets.js > _paroiY, lot.macon = nom d'un réglage de MACON), vue du
  // côté (−dz, dx) → relevé ; false : à dessiner droite. ⚠️ contrat : son tour reste au contour (sol, plafond, paroi
  // voisine, bouche d'un puits) ; le creux s'arrête avant ce qui se trouve derrière (paroi d'un autre tube).
  function _feuilleMacon(lot, p, q, y0, y1) {
    const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
    if (l < FEUILLE.long || y1 - y0 < FEUILLE.haut) return false;
    const R = MACON[lot.macon], nx = -dz / l, nz = dx / l;
    const o = { R: R, A: R === MACON.mince ? null : _ancresDe([[p, q]], true), dv: 0, ombre: !!lot.ombre,
      sol: lot.ombre ? lot.ombre.sol : 0, tete: false, bouts: true, dos: true, n: 0, cotes: _tubesPres(p, q) };
    const f = _face(p, q, nx, nz, (p[0] * dx + p[1] * dz) / l, o), T = _trame("pierre");
    o.nu = l * (y1 - y0) * 3.6 > MAILLE.pierres;
    if (!o.nu) {
      _litsEntre(T, y0, y1, R.assise, function (L, dec, r) { _pierres(lot, f, L, dec, r, null, null, y0, y1, T, o); });
    }
    _fondFace(lot, f, null, null, null, null, y0, y1, o);   // après les pierres, comme un mur
    return { feuilles: 1, pierres: o.n };
  }

  // Parois des tubes près de la paroi p-q → [[x0, z0, x1, z1]] ; null sans tube.
  function _tubesPres(p, q) {
    const m = _tubes(), sc = _e.sc, out = [];
    if (!m) return null;
    m.piecesPres((Math.min(p[0], q[0]) - 1) * sc, (Math.min(p[1], q[1]) - 1) * sc, (Math.max(p[0], q[0]) + 1) * sc,
      (Math.max(p[1], q[1]) + 1) * sc).forEach(function (i) {
      m.paroisDe(i).forEach(function (s) { out.push([s[0] / sc, s[1] / sc, s[2] / sc, s[3] / sc]); });
    });
    return out;
  }

  // ── Blocs ─────────────────────────────────────────────────────────────────────────────────────────────

  // Longueurs en m. Bloc d'un pilier à bras : `chant` lits adoucis, `coin` coins abattus. Margelle, imposte : pierre
  // de `pas` m, `chant` arête du dessus abattue, `recul` flanc rentré au plus. Arc : claveau `recul` en retrait,
  // `leve` intrados relevé (jamais abaissé dans le passage), `chant` arête de l'intrados, `fond` recul du fond de
  // joint et du tympan, derrière le plus en retrait des claveaux.
  const BLOC = { chant: [0.006, 0.022], coin: [0.015, 0.09] };
  const MARGELLE = { pas: 0.35, chant: [0.008, 0.036], recul: 0.016 };
  const CLAVEAU_BRUT = { recul: 0.03, biais: 0.005, leve: 0.018, chant: [0.008, 0.03], fond: 0.038, joint: 0.036 };

  function _entre(a, t) { return a[0] + (a[1] - a[0]) * t; }

  // Bloc d'un pilier à bras (vue3dObjets.js > _pilierBras) : contour `ring` de sens positif de y0 à y1, coins abattus
  // d'au plus `coins[i]` m, un peu plus étroit à ses lits. ⚠️ contrat : jamais hors de `ring`. `bas`, `haut` : premier
  // et dernier bloc, posés exactement au sol et au plafond ; dessus et dessous fermés du côté du regard.
  function _blocBras(lot, ring, y0, y1, col, m, u0, coins, bas, haut) {
    const N = ring.length, G = [Math.round(ring[0][0] * 100), Math.round(ring[0][1] * 100), Math.round(y0 * 100)];
    const h = function (k) { return _tirage(G[0], G[1], G[2], k); }, P = _points(), pts = [], nor = [], long = [0];
    P.col = col;
    let cx = 0, cz = 0;
    ring.forEach(function (p, i) {
      const a = ring[(i + N - 1) % N], b = ring[(i + 1) % N], la = Math.hypot(a[0] - p[0], a[1] - p[1]);
      const lb = Math.hypot(b[0] - p[0], b[1] - p[1]), t = h(i);
      const plus = Math.max(BLOC.coin[0], Math.min(BLOC.coin[1], coins[i])), c = _entre([BLOC.coin[0], plus], t * t);
      const ca = Math.min(c, la * 0.3) / (la || 1), cb = Math.min(c * (0.6 + 0.8 * h(10 + i)), lb * 0.3) / (lb || 1);
      pts.push([p[0] + (a[0] - p[0]) * ca, p[1] + (a[1] - p[1]) * ca]);
      pts.push([p[0] + (b[0] - p[0]) * cb, p[1] + (b[1] - p[1]) * cb]);
      cx += p[0] / N; cz += p[1] / N;
    });
    const n = pts.length;
    pts.forEach(function (p, i) {
      const q = pts[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      nor.push([(q[1] - p[1]) / l, -(q[0] - p[0]) / l]); long.push(long[i] + l);
    });
    const ys = [y0, y0 + (y1 - y0) * (0.35 + 0.3 * h(20)), y1], O = lot.ombre, o = { ombre: !!O, sol: O ? O.sol : 0 };
    const dv = lot.dv || 0, dedans = [];
    ys.forEach(function (y, j) {
      pts.forEach(function (p, i) {
        const d = j === 1 || (j === 0 && bas) || (j === 2 && haut) ? 0 : _entre(BLOC.chant, h(30 + i + j * 10));
        const l = Math.hypot(p[0] - cx, p[1] - cz) || 1;
        dedans.push([p[0] + (cx - p[0]) * d / l, p[1] + (cz - p[1]) * d / l]);
      });
    });
    for (let i = 0; i < n; i++) {   // un pan : trois rangs, normales tirées vers les pans voisins et vers les lits
      const i1 = (i + 1) % n, av = nor[(i + n - 1) % n], ap = nor[i1], de = P.x.length;
      [[i, av, long[i]], [i1, ap, long[i + 1]]].forEach(function (c) {
        ys.forEach(function (y, j) {
          const q = dedans[j * n + c[0]], nx = nor[i][0] + 0.5 * c[1][0], nz = nor[i][1] + 0.5 * c[1][1];
          const ny = j === 1 ? 0 : 0.35 * (j - 1), L = Math.hypot(nx, ny, nz) || 1;
          _point(P, q[0], y, q[1], nx / L, ny / L, nz / L, _contact(o, y), (u0 + c[2]) / m, y / m + dv);
        });
      });
      for (let j = 0; j < 2; j++) _quad(lot, P, de + j, de + 3 + j, de + 4 + j, de + 1 + j);
    }
    const chapeau = function (j, sens) {
      const de = P.x.length;
      for (let i = 0; i < n; i++) {
        const q = dedans[j * n + i];   // lit : dans l'ombre du joint
        _point(P, q[0], ys[j], q[1], 0, sens, 0, haut && j ? 1 : 0.45, q[0] / m, q[1] / m);
      }
      for (let i = 1; i + 1 < n; i++) {
        [0, sens > 0 ? i + 1 : i, sens > 0 ? i : i + 1].forEach(function (k) { _sommet(lot, P, de + k); });
      }
    };
    if (haut || y1 < 1.7) chapeau(2, 1);
    if (y0 > 1.3) chapeau(0, -1);
  }

  // Pierre basse (margelle, imposte) : contour `ring` de sens positif, pied au contour en y0, flancs un peu rentrés,
  // arête du dessus abattue de travers, dessus à y1. Texture en mètres, celle des parois ; `clair` : sa teinte.
  function _pierreMargelle(lot, ring, y0, y1, clair) {
    const M = MARGELLE, N = ring.length, P = _points(), haut = [], faces = [];
    const cm = function (v) { return Math.round(v * 100); };
    const h = function (p, k) { return _tirage(cm(p[0]), cm(p[1]), cm(y0), k); };
    const nor = ring.map(function (p, i) {
      const q = ring[(i + 1) % N], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l, l];
    });
    const point = function (p, a, b) {   // p du contour, entre les faces de normales a et b
      const sx = a[0] + b[0], sz = a[1] + b[1], L = Math.hypot(sx, sz), k = L > 0.8 ? 2 / (L * L) : 1;
      const mince = Math.min(1, (y1 - y0) / 0.12), c = _entre(M.chant, h(p, 1)) * mince, e = M.recul * h(p, 2);
      const en = function (d, y) { return [p[0] - sx * k * d, y, p[1] - sz * k * d]; };
      return [[p[0], y0, p[1]], en(e, y1 - c * (0.7 + 0.6 * h(p, 3))), en(e + c, y1)];
    };
    ring.forEach(function (p, i) {
      const q = ring[(i + 1) % N], a = nor[i], n = Math.max(1, Math.round(a[2] / M.pas)), f = [];
      for (let j = 0; j <= n; j++) {
        const s = j / n, x = j === n ? q : [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s];
        const b = j === 0 ? nor[(i + N - 1) % N] : j === n ? nor[(i + 1) % N] : a;
        f.push(point(x, a, b));
        if (j < n) haut.push([f[j][2][0], f[j][2][2]]);
      }
      faces.push(f);
    });
    faces.forEach(function (f, i) {
      const a = nor[i], ux = -a[1], uz = a[0], u = function (q) { return q[0] * ux + q[2] * uz; };
      for (let j = 0; j + 1 < f.length; j++) {
        [[0, 1, 0, 0], [1, 2, 0.75, 0.4]].forEach(function (b) {
          const de = P.x.length, A = f[j], B = f[j + 1], L = Math.hypot(1, b[2]);
          [A[b[0]], B[b[0]], B[b[1]], A[b[1]]].forEach(function (q, c) {
            const t = c > 1 ? b[2] : b[3], K = Math.hypot(1, t);
            _point(P, q[0], q[1], q[2], a[0] / K, t / K, a[1] / K, clair * (L > 1 ? 0.96 : 1), u(q), q[1]);
          });
          _quad(lot, P, de, de + 1, de + 2, de + 3);
        });
      }
    });
    _dessus(lot, haut, y1, { r: clair, g: clair, b: clair }, 1);
  }

  // Piédroit d'un arc : contour `ring` de sens positif du sol à y1, bâti comme un mur ; au contour le long de la paroi
  // où il s'adosse, la droite de (x0, z0) et de direction (ux, uz).
  function _piedMacon(lot, ring, y1, u0, clair, x0, z0, ux, uz) {
    const o = { R: MACON.pierre, A: null, dv: 0, ombre: !!lot.ombre, sol: 0, tete: false, n: 0, clair: clair,
      pres: function (x, z) { return _doux((Math.abs((x - x0) * uz - (z - z0) * ux) - 0.02) / 0.16); } };
    return _contourMacon(lot, ring, 0, y1, u0, "pierre", o);
  }

  // ── Bâtir après coup ──────────────────────────────────────────────────────────────────────────────────

  // ⚠️ contrat : une tuile naît avec ses murs droits (l'ouverture n'attend pas) ; ses maçonneries les remplacent
  // ensuite, `ms` par image au plus, la tuile la plus proche d'abord et chacune d'un coup, puis plus rien n'est
  // refait. Une tuile à plus de `PRES` m attend qu'on s'en approche ; bâtie, elle le reste.
  // lot.finir : [{ a, b (sommets du mur droit), batir(lot) → relevé | false (il reste droit) }].
  function _aFinir(lot, batir) { lot.finir.push({ a: _sommets(lot), b: -1, batir: batir }); }
  function _bornerFinition(lot) {
    const f = lot.finir && lot.finir[lot.finir.length - 1];
    if (f && f.b < 0) f.b = _sommets(lot);
  }
  function _sommets(lot) {
    return (lot.morceaux || []).reduce(function (n, m) { return n + m.g.p.length; }, lot.p.length) / 3;
  }

  function _finirMacon(ms) {
    const t0 = performance.now();
    _e.maconReste = _batir(t0, ms);
    _e.msMacon = (_e.msMacon || 0) + performance.now() - t0;
  }

  // Tuiles à bâtir, la plus proche d'abord.
  function _tuilesABatir() {
    const c = _centreScene(), l = [];
    (_e.tuiles || []).forEach(function (t) {
      const d = t.finir && t.obj && t.obj.visible ? _distTuile(t, c.x, c.z) : Infinity;
      if (d <= PRES) l.push([d, t]);
    });
    return l.sort(function (a, b) { return a[0] - b[0]; }).map(function (q) { return q[1]; });
  }

  // Rend true s'il reste à bâtir une fois `ms` passées depuis t0.
  function _batir(t0, ms) {
    const e = _e, l = _tuilesABatir();
    for (let i = 0; i < l.length; i++) {
      const t = l[i], M = t.macon || (t.macon = { murs: 0, feuilles: 0, pierres: 0, triangles: 0 });
      for (let j = 0; j < t.finir.length; j++) {
        const q = t.finir[j], F = q.lot.finir;
        for (; q.i < F.length; q.i++) {
          if (performance.now() - t0 >= ms) return true;
          const n = new Lot();
          n.ombre = q.lot.ombre; n.dv = q.lot.dv; n.macon = q.lot.macon;
          const r = F[q.i].b > F[q.i].a && F[q.i].batir(n);
          if (!r) continue;
          F[q.i].neuf = n;
          M.murs += r.murs || 0; M.feuilles += r.feuilles || 0; M.pierres += r.pierres; M.triangles += n.p.length / 9;
        }
      }
      t.finir.forEach(function (q) { _remplacer(q.mesh, q.lot.finir.filter(function (f) { return f.neuf; })); });
      t.finir = null;
      e.sale = true;
    }
    return false;
  }

  // Géométrie du maillage `me`, les morceaux [f.a, f.b[ remplacés par ceux des lots f.neuf.
  function _remplacer(me, F) {
    if (!F.length) return;
    const g = me.geometry, n = new THREE.BufferGeometry();
    [["position", "p", 3], ["normal", "n", 3], ["color", "c", 3], ["uv", "uv", 2]].forEach(function (k) {
      const A = g.attributes[k[0]], src = A.array;
      const plus = function (s, f) { return s + f.neuf[k[1]].length - (f.b - f.a) * k[2]; };
      const out = new src.constructor(F.reduce(plus, src.length));
      let de = 0, o = 0;
      F.forEach(function (f) {
        out.set(src.subarray(de, f.a * k[2]), o); o += f.a * k[2] - de; de = f.b * k[2];
        out.set(f.neuf[k[1]], o); o += f.neuf[k[1]].length;
      });
      out.set(src.subarray(de), o);
      n.setAttribute(k[0], new THREE.BufferAttribute(out, k[2], A.normalized));
    });
    n.computeBoundingSphere();
    me.geometry = n;
    g.dispose();
  }

  // Relevé (KtaVue3D.etat().enrichi.macon) : maçonneries des tuiles du niveau, reste : tuiles proches encore à
  // bâtir, ms : temps passé à bâtir depuis l'ouverture.
  function _etatMacon() {
    const e = _e, r = { murs: 0, feuilles: 0, pierres: 0, triangles: 0, reste: _tuilesABatir().length,
      ms: Math.round(e.msMacon || 0) };
    (e.tuiles || []).forEach(function (t) {
      if (t.macon) Object.keys(t.macon).forEach(function (k) { r[k] += t.macon[k]; });
    });
    return r;
  }

  Object.assign(V, { CLAVEAU_BRUT, MACON, MACON_MS, _aFinir, _blocBras, _bornerFinition, _entre, _etatMacon,
    _feuilleMacon, _finirMacon, _murMacon, _piedMacon, _pierreMargelle, _tirage });
})();
