/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dMatieres.js — effets `eboulis`, `sol` et `ciel` du rendu enrichi de la vue 3D (cran « Élevé » ; état :
// vue3dEnrichi.js) : effondrement en blocs enchevêtrés, remblai en terre tassée et cailloux à moitié enfouis, sol damé
// et creusé par le passage, ciel bombé aux fissures rares. Remplacent les motifs peints (_pierraille, _solDame,
// _cielCarriere) ; la roche des piliers est dans vue3dRoche.js, dont ils prennent le grain.
// ⚠️ contrat (décision produit) : rien de reconnaissable ne se répète. Les formes sortent de planches de tuiles tirées
// et retournées case par case ; un tas en superpose deux couches, la plus haute gagne en chaque point.
// ⚠️ contrat (décision batterie) : au plus trois lectures de texture par pixel en plus des taches (quatre pour le sol :
// la carte de passage), ni boucle ni éclat. Une forme de plus se dessine dans une planche.
// ⚠️ contrat : du dessin seulement. Hauteurs, collisions, eau et dalles ne savent rien du creux ni des bosses.
// 🩸 Tirages par fract() de petits nombres, jamais sin() (cf vue3dRoche.js). Tout se lit en coordonnées du monde : deux
// pièces qui se suivent n'ont pas de raccord.
// Partie de la vue 3D : espace partagé et contrats en tête de vue3d.js · Doc : docs/architecture/vue3d.md § Sol, ciel,
// effondrement et remblai · Garde-fou : checkup-vue-3d.js § 67 (KTA_V3D_SEUL=matieres).

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { LIRE, _aleaGraine, _centreScene, _champBoucle, _grainPierre, _montre, _poserTaches, _texDonnees } = V;
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  // Planche des tas : `n` × `l` tuiles de `px` texels, vides sur leur bord ; première rangée : effondrement (tuile de
  // `m[0]` m), seconde : remblai (`m[1]` m). `tailles` : [rayon min, max (m), nombre], des gros aux petits ; `pente` et
  // `haut` (m) : un texel à fond. `enfoui` : part du rayon sous la terre.
  const TAS = { n: 4, l: 2, px: 256, m: [2.1, 1.7], pente: 1.7, haut: 0.7, graine: 7043,
    tailles: [[[0.3, 0.46, 5], [0.15, 0.27, 15], [0.06, 0.12, 60], [0.022, 0.05, 130]],
      [[0.1, 0.2, 3], [0.055, 0.1, 15], [0.024, 0.05, 80], [0.011, 0.022, 220]]],
    enfoui: [0, 0.16] };
  // Planche du ciel (première rangée, tuiles de `m[0]` m) et du sol (seconde, `m[1]` m).
  const SEMIS = { n: 4, l: 2, px: 256, m: [2.7, 1.7], pente: 1.1, graine: 9161 };
  // Bosses larges du sol et du ciel : `px` texels sur `m` m ; `pente` : un texel à fond.
  const BOSSES = { px: 256, m: 8.3, pente: 0.42, graine: 1303 };
  // Carte de passage : carré de `px` texels sur `cote` m (vue d'édition : `coteHaut`) qui suit la vue par pas de `pas` ×
  // son côté. Le sol y est creusé de `creux` m et lissé jusqu'à `large` m d'un tracé ; `pente` : un texel à fond.
  const PASSAGE = { px: 256, cote: 32, coteHaut: 96, pas: 0.125, large: 0.85, creux: 0.07, pente: 0.3 };

  // ── Textures ──────────────────────────────────────────────────────────────────────────────────────────

  function _ressources() {
    const q = _e.enrichi;
    return q.matieres || (q.matieres = { tas: null, semis: null, bosses: null, ms: 0,
      passage: { value: null }, cadre: { value: new THREE.Vector4(0, 0, PASSAGE.cote, 0) }, vus: null, faites: 0 });
  }

  function _dessiner(cle, dessin, l, h) {
    const r = _ressources();
    if (r[cle]) return r[cle];
    const t0 = performance.now();
    r[cle] = { value: _texDonnees(cle, dessin, l, h) };
    r.ms += performance.now() - t0;
    return r[cle];
  }

  function _texTas() { return _dessiner("tas", _plancheTas, TAS.n * TAS.px, TAS.l * TAS.px); }
  function _texSemis() { return _dessiner("semis", _plancheSemis, SEMIS.n * SEMIS.px, SEMIS.l * SEMIS.px); }
  function _texBosses() { return _dessiner("bosses", _bosses, BOSSES.px, BOSSES.px); }

  // Rend ce que les effets restants ne lisent plus (`cle` : clé du rendu enrichi ; vide : tout).
  function _libererMatieres(q) {
    const r = q.matieres;
    if (!r) return;
    const a = function (k) { return q.cle.split("+").indexOf(k) >= 0; };
    const rendre = function (k) { if (r[k]) { r[k].value.dispose(); r[k] = null; } };
    if (!a("eboulis")) rendre("tas");
    if (!a("sol") && !a("ciel")) { rendre("semis"); rendre("bosses"); }
    if (!a("sol") && r.passage.value) { r.passage.value.dispose(); r.passage.value = null; r.vus = null; }
    if (!a("eboulis") && !a("sol") && !a("ciel")) q.matieres = null;
  }

  function _borne(v) { return Math.max(0, Math.min(255, v)); }

  // Moyenne glissante d'un champ m × m sur un carré de demi-côté r (texels).
  function _flou(src, m, r) {
    const a = new Float32Array(m * m), b = new Float32Array(m * m);
    [[src, a, 1, m], [a, b, m, 1]].forEach(function (p) {
      const s = p[0], d = p[1], pas = p[2], lig = p[3], k = 1 / (2 * r + 1);
      for (let l = 0; l < m; l++) {
        const o = l * lig, lu = function (i) { return s[o + Math.max(0, Math.min(m - 1, i)) * pas]; };
        let t = 0;
        for (let i = -r; i <= r; i++) t += lu(i);
        for (let i = 0; i < m; i++) { d[o + i * pas] = t * k; t += lu(i + r + 1) - lu(i - r); }
      }
    });
    return b;
  }

  // Planche des tas : R, G pente (½ = plat), B hauteur, A clarté de la pierre, creux entre les blocs compris. Un bloc :
  // une grande face un peu penchée, coupée de pans raides et d'un ou deux éclats — la cassure franche d'un calcaire.
  function _plancheTas() {
    const T = TAS, m = T.px, n = T.n * m, img = new Uint8Array(n * T.l * m * 4), alea = _aleaGraine(T.graine);
    const tire = function (a, b) { return a + alea() * (b - a); };
    const h = new Float32Array(m * m), gx = new Float32Array(m * m), gy = new Float32Array(m * m);
    const ton = new Float32Array(m * m);
    const bloc = function (L, r, poses, enfoui) {
      const nf = 4 + Math.trunc(alea() * 3), a0 = alea() * 6.283, al = tire(1, 1.6), ax = tire(-0.6, 0.6), P = [];
      for (let f = 0; f < nf; f++) {
        const a = a0 + (f + tire(-0.3, 0.3)) * 6.283 / nf, s = tire(1.5, 3.4);
        const d = r * tire(0.72, 1) * (1 + (al - 1) * Math.abs(Math.cos(a - ax)));
        P.push([-s * Math.cos(a), -s * Math.sin(a), s * d, tire(0.9, 1.02)]);
      }
      let R = 0;   // plus grande portée du contour
      for (let a = 0; a < 6.283; a += 0.21) {
        let l = 2 * r * al;
        P.forEach(function (q) { const k = -(q[0] * Math.cos(a) + q[1] * Math.sin(a)); if (k > 0) l = Math.min(l, q[2] / k); });
        R = Math.max(R, l);
      }
      const H = r * tire(0.5, 0.95), jeu = L / 2 - R - 4 * L / m, base = enfoui ? -enfoui * r : alea() * 0.1;
      if (jeu <= 0) return;
      P.push([tire(-0.5, 0.5), tire(-0.5, 0.5), H, 1]);
      for (let k = 1 + Math.trunc(alea() * 2.4); k > 0; k--) {   // éclat : un coin parti
        const a = alea() * 6.283, s = tire(0.6, 1.3);
        P.push([-s * Math.cos(a), -s * Math.sin(a), H + s * r * tire(0.15, 0.55), tire(0.94, 1.05)]);
      }
      let cx = 0, cy = 0, loin = -1;
      for (let k = r > 0.12 ? 9 : 1; k > 0; k--) {   // les gros s'écartent les uns des autres
        const x = tire(-jeu, jeu), y = tire(-jeu, jeu);
        let d = 9;
        poses.forEach(function (q) { d = Math.min(d, Math.hypot(q[0] - x, q[1] - y) - q[2]); });
        if (d > loin) { loin = d; cx = x; cy = y; }
      }
      if (r > 0.12) poses.push([cx, cy, r]);
      const F = P.length, c = tire(0.76, 1), k = L / m, px = function (v) { return Math.round((v + L / 2) / k); };
      for (let j = px(cy - R); j <= px(cy + R); j++) {
        for (let i = px(cx - R); i <= px(cx + R); i++) {
          const x = (i + 0.5) * k - L / 2 - cx, y = (j + 0.5) * k - L / 2 - cy, p = j * m + i;
          const seuil = Math.max(0, h[p] - base);   // hors du bloc, ou sous un autre : inutile d'aller plus loin
          let b = 9, q = null;
          for (let f = 0; f < F && b > seuil; f++) {
            const o = P[f], z = o[0] * x + o[1] * y + o[2];
            if (z < b) { b = z; q = o; }
          }
          if (b <= seuil) continue;
          h[p] = b + base; gx[p] = q[0]; gy[p] = q[1]; ton[p] = c * q[3];
        }
      }
    };
    for (let k = 0; k < T.n * T.l; k++) {
      const g = Math.trunc(k / T.n), L = T.m[g], poses = [];
      h.fill(0); gx.fill(0); gy.fill(0); ton.fill(0.8);
      T.tailles[g].forEach(function (c) {
        for (let b = 0; b < c[2]; b++) bloc(L, tire(c[0], c[1]), poses, T.enfoui[g]);
      });
      const large = _flou(h, m, 13), pres = _flou(h, m, 3), X = (k % T.n) * m, Y = g * m, kp = 127.5 / T.pente;
      for (let p = 0; p < m * m; p++) {
        const i = ((Y + Math.trunc(p / m)) * n + X + p % m) * 4;
        const creux = Math.min(1, Math.max(0, large[p] - h[p]) * 5), joint = Math.min(1, Math.max(0, pres[p] - h[p]) * 9);
        img[i] = _borne(127.5 + kp * gx[p] + 0.5); img[i + 1] = _borne(127.5 + kp * gy[p] + 0.5);
        img[i + 2] = _borne(255 * h[p] / T.haut); img[i + 3] = _borne(250 * ton[p] * (1 - 0.6 * creux) * (1 - 0.45 * joint));
      }
    }
    return img;
  }

  // Planche du ciel et du sol : R, G pente (½ = plat), B clarté (½ = celle du fond), A pierre d'un caillou.
  // Ciel : fissures rares, d'épaisseur inégale, interrompues, et quelques coups d'outil. Sol : cailloux à demi enfouis.
  function _plancheSemis() {
    const S = SEMIS, m = S.px, n = S.n * m, img = new Uint8Array(n * S.l * m * 4), alea = _aleaGraine(S.graine);
    const tire = function (a, b) { return a + alea() * (b - a); };
    const h = new Float32Array(m * m), t = new Float32Array(m * m), c = new Float32Array(m * m);
    // Creux en cuvette de rayon r (m), centré en (x, y) m.
    const creuser = function (k, x, y, r, prof, ton) {
      const q = m / 2, R = r / k;
      const i0 = Math.max(3, Math.floor(x / k + q - R)), i1 = Math.min(m - 4, Math.ceil(x / k + q + R));
      const j0 = Math.max(3, Math.floor(y / k + q - R)), j1 = Math.min(m - 4, Math.ceil(y / k + q + R));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const dx = (i + 0.5 - q) * k - x, dy = (j + 0.5 - q) * k - y;
          const z = 1 - (dx * dx + dy * dy) / (r * r), p = j * m + i;
          if (z > 0) { h[p] = Math.min(h[p], prof * z); t[p] = Math.min(t[p], ton * z); }
        }
      }
    };
    // Caillou anguleux de rayon r (m), à demi enfoui en (x, y) : pans raides, dessus presque plat.
    const caillou = function (k, x, y, r, ton) {
      const P = [[tire(-0.25, 0.25), tire(-0.25, 0.25), 0.42]], q = m / 2, a0 = alea() * 6.283, R = 1.5 * r / k;
      for (let i = 0; i < 5; i++) {
        const a = a0 + (i + tire(-0.3, 0.3)) * 1.257, s = tire(0.8, 1.6);
        P.push([-s * Math.cos(a), -s * Math.sin(a), s * tire(0.6, 1)]);
      }
      for (let j = Math.max(3, Math.floor(y / k + q - R)); j <= Math.min(m - 4, y / k + q + R); j++) {
        for (let i = Math.max(3, Math.floor(x / k + q - R)); i <= Math.min(m - 4, x / k + q + R); i++) {
          const u = ((i + 0.5 - q) * k - x) / r, v = ((j + 0.5 - q) * k - y) / r, p = j * m + i;
          let z = 1;
          P.forEach(function (o) { z = Math.min(z, o[0] * u + o[1] * v + o[2]); });
          if (z * r > h[p]) { h[p] = z * r; t[p] = ton * Math.min(1, z * 4); c[p] = Math.min(1, z * 4); }
        }
      }
    };
    // Fissure : elle avance en se coudant ; sa largeur respire, elle s'efface et reprend.
    const fissure = function (k, x, y, a, l, w, fourche) {
      const L = S.m[0] / 2 - 0.08, f1 = alea() * 9, f2 = alea() * 9;
      let cap = a, coude = 0.2 + 0.3 * alea();
      for (let s = 0; s < l; s += k * 0.7) {
        coude -= k;
        if (coude < 0) { cap = a + tire(-0.55, 0.55); coude = tire(0.08, 0.42); }
        x += Math.cos(cap) * k * 0.7; y += Math.sin(cap) * k * 0.7;
        if (Math.abs(x) > L || Math.abs(y) > L) return;
        const vif = 0.5 + 0.35 * Math.sin(s * 7.3 + f1) + 0.3 * Math.sin(s * 17.1 + f2), bout = Math.min(1, 6 * Math.min(s, l - s) / l);
        if (vif < 0.12) continue;
        creuser(k, x, y, Math.max(k * 1.1, w * vif * bout * 1.6), -0.009 * vif * bout, -0.34 * vif * bout);
        if (fourche && s > l * 0.35 && alea() < 0.012) { fourche = false; fissure(k, x, y, cap + (alea() < 0.5 ? -0.8 : 0.8), l * 0.35, w * 0.6, false); }
      }
    };
    for (let g = 0; g < S.n * S.l; g++) {
      const ciel = g < S.n, k = S.m[ciel ? 0 : 1] / m, L = S.m[ciel ? 0 : 1] / 2 - 0.12;
      h.fill(0); t.fill(0); c.fill(0);
      if (ciel) {
        if (g !== 2) fissure(k, tire(-0.9, -0.3) * L, tire(-0.8, 0.8) * L, tire(-0.7, 0.7), tire(1.3, 2.1), tire(0.006, 0.013), g === 1);
        for (let i = g === 0 ? 0 : 5 + 5 * alea(), a = tire(0.4, 2.6), x = tire(-0.5, 0.3), y = tire(-0.6, 0.6); i > 0; i--) {
          const b = a + tire(-0.12, 0.12), l = tire(0.06, 0.17);   // coups de pic, courts, espacés sans régularité
          for (let s = 0; s < l; s += k) creuser(k, x + Math.cos(b) * s, y + Math.sin(b) * s, 0.014, -0.006 * (1 - s / l), -0.1);
          x += tire(0.05, 0.13); y += tire(-0.05, 0.07);
        }
      } else {
        const amas = [0, 1, 2].map(function () { return [tire(-0.7, 0.7) * L, tire(-0.7, 0.7) * L, tire(0.15, 0.4)]; });
        for (let i = [190, 300, 420, 130][g - S.n]; i > 0; i--) {
          const o = amas[i % 3], q = alea() * 6.283, d = o[2] * Math.sqrt(alea()) * 1.6, z = alea();
          const libre = alea() < 0.35, r = 0.008 + 0.034 * z * z * z * z;
          const x = libre ? tire(-L, L) : o[0] + d * Math.cos(q), y = libre ? tire(-L, L) : o[1] + d * Math.sin(q);
          if (Math.max(Math.abs(x), Math.abs(y)) < L) caillou(k, x, y, r, tire(-0.02, 0.3));
        }
      }
      const X = (g % S.n) * m, Y = Math.trunc(g / S.n) * m, kp = 127.5 / S.pente / (2 * k);
      for (let y = 0; y < m; y++) {
        for (let x = 0; x < m; x++) {
          const p = y * m + x, i = ((Y + y) * n + X + x) * 4, bord = x < 1 || y < 1 || x > m - 2 || y > m - 2;
          img[i] = bord ? 127.5 : _borne(127.5 + kp * (h[p + 1] - h[p - 1]) + 0.5);
          img[i + 1] = bord ? 127.5 : _borne(127.5 + kp * (h[p + m] - h[p - m]) + 0.5);
          img[i + 2] = _borne(127.5 + 255 * t[p] + 0.5); img[i + 3] = 255 * c[p];
        }
      }
    }
    return img;
  }

  // Bosses du sol et du ciel, à trois échelles : R, G pente (½ = plat), B hauteur, A plages.
  function _bosses() {
    const B = BOSSES, n = B.px, k = B.m / n, alea = _aleaGraine(B.graine), img = new Uint8Array(n * n * 4);
    const a = _champBoucle(alea, 6, 6, n), b = _champBoucle(alea, 13, 13, n), c = _champBoucle(alea, 29, 29, n);
    const d = _champBoucle(alea, 5, 5, n), h = new Float32Array(n * n);
    for (let p = 0; p < n * n; p++) h[p] = 0.17 * a[p] + 0.055 * b[p] + 0.014 * c[p];
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = y * n + x, i = p * 4, kp = 127.5 / B.pente / (2 * k);
        img[i] = _borne(127.5 + kp * (h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n]) + 0.5);
        img[i + 1] = _borne(127.5 + kp * (h[(y + 1) % n * n + x] - h[(y + n - 1) % n * n + x]) + 0.5);
        img[i + 2] = 255 * h[p] / 0.239; img[i + 3] = 255 * d[p];
      }
    }
    return img;
  }

  // ── Carte de passage ──────────────────────────────────────────────────────────────────────────────────

  // Avant chaque image (_suivreEnrichi) : refaite quand la scène change ou qu'on s'éloigne de son centre ; au repos,
  // rien. R, G pente du creux (½ = plat), B usure (1 sur le tracé). Un tracé masqué par les filtres ne creuse rien.
  function _suivrePassage() {
    const e = _e;
    if (!e.vus || !_montre("sol")) return;
    const r = _ressources(), P = PASSAGE, c = _centreScene(), k = r.cadre.value;
    const cote = e.vue === "plongee" ? P.coteHaut : P.cote;
    if (r.vus === e.vus && k.z === cote && Math.max(Math.abs(c.x - k.x), Math.abs(c.z - k.y)) < cote * P.pas) return;
    const t0 = performance.now(), n = P.px, pas = cote / n, x0 = Math.round(c.x / pas) * pas - cote / 2;
    const z0 = Math.round(c.z / pas) * pas - cote / 2, d2 = new Float32Array(n * n).fill(P.large * P.large);
    const cran = function (v) { return Math.max(0, Math.min(n, v)); };
    (e.vus.roads || []).forEach(function (o) {
      const l = o.points || [];
      for (let s = 0; s + 1 < l.length; s++) {
        const ax = l[s].x / e.sc - x0, az = l[s].y / e.sc - z0, dx = l[s + 1].x / e.sc - x0 - ax, dz = l[s + 1].y / e.sc - z0 - az;
        const l2 = dx * dx + dz * dz || 1, L = P.large;
        const i1 = cran(Math.ceil((Math.max(ax, ax + dx) + L) / pas)), j1 = cran(Math.ceil((Math.max(az, az + dz) + L) / pas));
        for (let j = cran(Math.floor((Math.min(az, az + dz) - L) / pas)); j < j1; j++) {
          for (let i = cran(Math.floor((Math.min(ax, ax + dx) - L) / pas)); i < i1; i++) {
            const px = (i + 0.5) * pas - ax, pz = (j + 0.5) * pas - az, u = Math.max(0, Math.min(1, (px * dx + pz * dz) / l2));
            const ex = px - u * dx, ez = pz - u * dz, d = ex * ex + ez * ez;
            if (d < d2[j * n + i]) d2[j * n + i] = d;
          }
        }
      }
    });
    const img = new Uint8Array(n * n * 4), us = new Float32Array(n * n), kp = 127.5 * P.creux / P.pente / (2 * pas);
    for (let p = 0; p < n * n; p++) {
      const t = Math.max(0, Math.min(1, 1.12 - 1.12 * Math.sqrt(d2[p]) / P.large));
      us[p] = t * t * (3 - 2 * t);
    }
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = y * n + x, g = p - (x ? 1 : 0), d = p + (x < n - 1 ? 1 : 0), b = p - (y ? n : 0), q = p + (y < n - 1 ? n : 0);
        img[p * 4] = _borne(127.5 - kp * (us[d] - us[g]) + 0.5); img[p * 4 + 1] = _borne(127.5 - kp * (us[q] - us[b]) + 0.5);
        img[p * 4 + 2] = 255 * us[p]; img[p * 4 + 3] = 255;
      }
    }
    k.set(x0 + cote / 2, z0 + cote / 2, cote, 0);
    r.vus = e.vus;
    let t = r.passage.value;
    if (t) t.image.data = img;
    else {
      t = r.passage.value = new THREE.DataTexture(img, n, n);
      t.magFilter = t.minFilter = THREE.LinearFilter;
    }
    t.needsUpdate = true;
    r.faites++;
    r.msPassage = performance.now() - t0;
  }

  // ── Shaders ───────────────────────────────────────────────────────────────────────────────────────────

  const f = function (v) { return v.toFixed(4); };

  // Case d'une planche : tuile et miroirs tirés d'une suite sans période (`s` : la suite) → point de la planche, et le
  // sens des deux pentes dans `m`. `z` : rangée de la planche.
  const _CASE = "vec2 ktaMaCase( vec2 q, float s, float z, out vec2 m, out float t ) {\n" +
    "  float c = floor( q.x );\n  q.y += 0.4 * fract( c * 0.618 );\n" +
    "  vec2 h = fract( ( c * 0.7549 + floor( q.y ) * 0.5698 + s ) * vec2( 1.0, 7.31 ) );\n" +
    "  m = vec2( h.y > 0.5 ? -1.0 : 1.0, fract( h.y * 5.3 ) > 0.5 ? -1.0 : 1.0 );\n  t = fract( h.y * 9.7 );\n" +
    "  return ( 0.5 + m * ( fract( q ) - 0.5 ) + vec2( floor( h.x * 4.0 ), z ) ) * vec2( 0.25, 0.5 );\n}\n";

  // Relief posé en repère du monde (`g` : pente selon `t` et `b`), adouci en rasant : sans cela, au loin et dans un
  // couloir étroit, chaque creux devient un trait noir.
  // 🩸 La lampe est au front : un pan qui tourne le dos à l'œil serait noir d'encre, alors qu'en vrai il ne se voit pas.
  // Il est ramené vers l'œil jusqu'à une clarté d'ombre.
  const _NORMALE = "vec3 ktaMaV = normalize( vViewPosition );\nfloat ktaMaR = abs( dot( normal, ktaMaV ) );\n" +
    "ktaMaG *= clamp( 0.08 + 1.5 * ktaMaR, 0.1, 1.0 );\n" +
    "normal = normalize( normal - ( viewMatrix * vec4( ktaMaG.x * ktaMaT + ktaMaG.y * ktaMaB, 0.0 ) ).xyz );\n" +
    "normal = normalize( normal + ktaMaV * max( 0.0, 0.34 * ktaMaR - dot( normal, ktaMaV ) ) );";

  // Effondrement et remblai : deux couches de la planche des tas, la plus haute gagne ; là où elles se croisent, un
  // creux d'ombre. Le remblai noie le pied des pierres dans la terre. `u` : point de la face (m).
  function _glslTas(remblai) {
    const z = remblai ? 1 : 0, m = TAS.m[z], h = f(TAS.haut), p = f(2 * TAS.pente);
    const lire = function (n, q) {
      return "  a = ktaMaCase( " + q + ", " + n + ".13, " + z + ".0, s" + n + ", r );\n" +
        "  vec4 t" + n + " = textureLod( ktaMaTas, a, lod );\n  t" + n + ".xy = ( t" + n + ".xy - 0.5 ) * s" + n + " * " + p +
        ";\n  t" + n + ".z *= " + h + ";\n";
    };
    return "uniform sampler2D ktaMaTas;\nuniform sampler2D ktaMaGrain;\n" + _CASE +
      "void ktaMatiere( vec2 u, vec4 A, vec4 B, out vec3 c, out vec2 g ) {\n" +
      "  vec2 w = u + ( A.rb - 0.5 ) * 0.4, q = w * " + f(1 / m) + ", s1, s2, a;\n  float r;\n" +
      // 🩸 Niveau de réduction calculé sur la face, pas sur la case : à la couture, la carte graphique lirait sinon la
      // moyenne de la planche. Entre le petit et le grand côté de l'empreinte du pixel : net en biais, sans moiré.
      "  vec2 dx = dFdx( q ), dy = dFdy( q );\n  float l1 = length( dx ), l2 = length( dy );\n" +
      "  float lod = max( 0.0, log2( " + TAS.px + ".0 * mix( min( l1, l2 ), max( l1, l2 ), 0.55 ) + 1e-6 ) );\n" +
      "  vec4 d = texture2D( ktaMaGrain, w * 0.61 );\n" + lire(1, "q") + lire(2, "q.yx * vec2( 1.0, -1.0 ) + vec2( 0.7, 0.3 )") +
      // Seconde couche : tournée d'un quart de tour, ses pentes aussi ; décalée pour que ses bords de tuile, vides, tombent
      // toujours au milieu de celles de la première.
      "  t2.xy = vec2( -t2.y, t2.x );\n  t2.z += ( B.g - 0.5 ) * " + (remblai ? "0.05" : "0.12") + ";\n" +
      "  float e = t1.z - t2.z, k = smoothstep( -0.012, 0.012, e );\n  vec4 t = mix( t2, t1, k );\n" +
      "  t.xy *= 1.0 / ( 1.0 + 0.6 * length( t.xy ) );\n  t.a *= 1.0 - " + (remblai ? "0.0" : "0.5") + " * exp( -abs( e ) * 26.0 );\n" +
      "  float terre = " + (remblai ? "0.034 * d.b - 0.004 + 0.045 * smoothstep( 0.4, 0.85, 0.6 * A.g + 0.4 * B.r )" : "0.02 + 0.05 * d.b") + ";\n" +
      "  float p = smoothstep( 0.0, " + (remblai ? "0.012" : "0.03") + ", t.z - terre );\n" +
      "  float pied = 1.0 - " + (remblai ? "0.4" : "0.55") + " * exp( -abs( t.z - terre ) * " + (remblai ? "60.0" : "24.0") + " );\n" +
      // Pierre : la teinte des piliers, un peu plus claire (cassure fraîche) ; terre : brune, plus lisse.
      "  vec3 roc = mix( vec3( 0.330, 0.255, 0.128 ), vec3( 0.350, 0.243, 0.092 ), clamp( 1.5 * B.r - 0.25, 0.0, 1.0 ) );\n" +
      "  roc *= t.a * ( 0.98 + 0.3 * d.b ) * ( 0.9 + 0.2 * d.a );\n" +
      "  vec3 sol = " + (remblai ? "mix( vec3( 0.150, 0.092, 0.036 ), vec3( 0.200, 0.128, 0.052 ), B.a )"
        : "vec3( 0.140, 0.097, 0.048 )") + " * ( 0.62 + 0.6 * d.b ) * ( 0.8 + 0.4 * d.a );\n" +
      (remblai ? "  sol *= 0.92 + 0.3 * smoothstep( 0.45, 0.8, d.b );\n" : "") +   // graviers : les pointes du grain
      "  c = mix( sol, roc, p ) * pied * ( 0.86 + 0.28 * A.b );\n" +
      "  g = mix( ( d.rg - 0.5 ) * " + (remblai ? "1.5" : "1.1") + ", t.xy + ( d.rg - 0.5 ) * 0.6, p );\n}\n";
  }

  // Effondrement ou remblai (matériaux `eboulis` et `remblais`). `plat` : matériau sans lumière (voisin vu à travers le
  // sol), la couleur seule. Face debout : le long d'elle et en hauteur ; dessus et talus : vus de haut. 🩸 L'axe d'une
  // face est pris parmi huit : celui de sa normale décalerait le motif d'une pièce à l'autre d'un couloir qui tourne.
  function _enrichirTas(sh, genre, plat) {
    sh.uniforms.ktaMaTas = _texTas();
    sh.uniforms.ktaMaGrain = _grainPierre();
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vKtaMaN;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvKtaMaN = normal;");
    const axe = "vec3 ktaMaT = vec3( 1.0, 0.0, 0.0 ), ktaMaB = vec3( 0.0, 0.0, 1.0 );\nvec2 ktaMaG;\nvec3 ktaMaC;\n" +
      "float ktaMaD = 0.0;\nif ( abs( vKtaMaN.y ) < 0.5 ) {\n  vec2 n = normalize( vKtaMaN.xz ), a = abs( n ), o = n;\n" +
      "  n = a.x > 2.414 * a.y ? vec2( 1.0, 0.0 ) : a.y > 2.414 * a.x ? vec2( 0.0, 1.0 ) :\n" +
      "    vec2( 0.7071, n.x * n.y > 0.0 ? 0.7071 : -0.7071 );\n" +
      "  ktaMaT = vec3( n.y, 0.0, -n.x );\n  ktaMaB = vec3( 0.0, 1.0, 0.0 );\n" +
      // Deux parois face à face : chacune sa suite, sinon l'une serait le reflet de l'autre.
      "  ktaMaD = dot( o, n ) > 0.0 ? 0.0 : 37.7;\n}\n" +
      "ktaMatiere( vec2( dot( vKtaEn, ktaMaT ) + ktaMaD, dot( vKtaEn, ktaMaB ) ), ktaEnA, ktaEnB, ktaMaC, ktaMaG );\n" +
      "diffuseColor.rgb *= ktaMaC;\n";
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>",
      "#include <common>\nvarying vec3 vKtaMaN;\n" + _glslTas(genre === "remblais"))
      .replace("#include <map_fragment>", axe);
    if (!plat) sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_maps>", _NORMALE);
  }

  // `ktaMaPres` : vus de très haut (Édition), bosses, grain et cailloux dessineraient le carreau de leur texture ; ils
  // s'effacent, les taches restent. `ktaMaFin` : au loin et en rasant, le relief du grain, plus fin que le pixel, faiblit
  // au lieu de scintiller en marchant.
  const _SURFACE = "uniform sampler2D ktaMaSemis;\nuniform sampler2D ktaMaGrain;\nuniform sampler2D ktaMaBosses;\n" + _CASE +
    "float ktaMaPres( vec2 P ) {\n  vec2 e = fwidth( P );\n  return 1.0 - smoothstep( 0.03, 0.09, min( e.x, e.y ) );\n}\n" +
    "float ktaMaFin( vec2 P ) {\n  vec2 e = fwidth( P );\n  return 1.0 - 0.75 * smoothstep( 0.012, 0.06, max( e.x, e.y ) );\n}\n";

  // Ciel : le banc laissé au toit, bombé et irrégulier par la lumière seule ; une case sur trois porte une fissure.
  const _CIEL = _SURFACE + "void ktaMatiere( vec2 P, vec4 A, vec4 B, out vec3 c, out vec2 g ) {\n" +
    "  vec2 w = P + ( A.rb - 0.5 ) * 0.35, m;\n  float r;\n  vec4 d = texture2D( ktaMaGrain, ( w.yx + ( B.gb - 0.5 ) * 0.25 ) * 0.83 );\n" +
    "  vec4 b = texture2D( ktaMaBosses, w * " + f(1 / BOSSES.m) + " );\n" +
    "  vec4 F = texture2D( ktaMaSemis, ktaMaCase( w * " + f(1 / SEMIS.m[0]) + ", 0.37, 0.0, m, r ) );\n" +
    "  float o = step( r, 0.5 ) * ( 0.6 + 0.6 * B.g );\n" +
    "  g = ( b.rg - 0.5 ) * " + f(2 * BOSSES.pente * 1.15) + " + ( d.gr - 0.5 ) * ( ( 0.4 + 0.5 * B.a ) * ktaMaFin( P ) ) +\n" +
    "    ( F.rg - 0.5 ) * m * o * " + f(2 * SEMIS.pente * 1.3) + ";\n" +
    "  c = mix( vec3( 0.242, 0.182, 0.088 ), vec3( 0.232, 0.160, 0.064 ), A.g ) * ( 0.72 + 0.32 * b.b + 0.1 * b.a ) *\n" +
    "    ( 0.74 + 0.42 * d.b + 0.12 * d.a ) * ( 1.0 + ( F.b - 0.502 ) * 2.4 * o );\n}\n";

  // Sol : damé, bosselé, cailloux par endroits ; le long des tracés, creusé, lissé et balayé de ses cailloux.
  const _SOL = _SURFACE + "uniform sampler2D ktaMaPassage;\nuniform vec4 ktaMaCadre;\n" +
    "void ktaMatiere( vec2 P, vec4 A, vec4 B, out vec3 c, out vec2 g ) {\n" +
    "  vec2 w = P + ( A.rb - 0.5 ) * 0.35, m;\n  float r;\n  vec4 d = texture2D( ktaMaGrain, w * 0.53 );\n" +
    "  vec4 b = texture2D( ktaMaBosses, w.yx * " + f(1 / BOSSES.m * 1.37) + " );\n" +
    "  float pres = ktaMaPres( P );\n  b = mix( vec4( 0.5 ), b, pres );\n" +
    "  vec4 F = texture2D( ktaMaSemis, ktaMaCase( w * " + f(1 / SEMIS.m[1]) + ", 0.71, 1.0, m, r ) );\n" +
    "  vec2 u = ( P + ( B.rb - 0.5 ) * 0.4 - ktaMaCadre.xy ) / ktaMaCadre.z, v = abs( u );\n" +
    "  vec4 p = texture2D( ktaMaPassage, u + 0.5 );\n  float dans = 1.0 - smoothstep( 0.42, 0.49, max( v.x, v.y ) );\n" +
    "  float use = p.b * dans * ( 0.7 + 0.3 * B.a ), o = step( r, 0.72 ) * ( 1.0 - 0.9 * use ) * pres;\n" +
    "  float terre = smoothstep( 0.45, 0.75, mix( A.b, B.b, 0.6 * pres ) ) * ( 1.0 - 0.6 * use ) * ( 0.4 + 0.6 * pres );\n" +
    "  g = ( b.gr - 0.5 ) * " + f(2 * BOSSES.pente * 0.9) + " * ( 1.0 - 0.6 * use ) +\n" +
    "    ( d.rg - 0.5 ) * ( 0.95 * ( 1.0 - 0.75 * use ) * ( 1.0 - 0.4 * terre ) * pres * ktaMaFin( P ) ) +\n" +
    "    ( F.rg - 0.5 ) * m * o * " + f(2 * SEMIS.pente * 1.15) + " + ( p.rg - 0.5 ) * dans * " + f(2 * PASSAGE.pente) + ";\n" +
    "  c = mix( vec3( 0.300, 0.190, 0.071 ), vec3( 0.215, 0.124, 0.040 ), 0.7 * terre ) * ( 0.84 + 0.26 * b.b ) *\n" +
    "    ( 0.96 + 0.08 * d.a + ( d.b - 0.5 ) * 0.42 * ( 1.0 - 0.7 * use ) * pres ) * ( 1.0 + 0.16 * use ) * ( 1.0 + ( F.b - 0.502 ) * 1.6 * o );\n}\n";

  // Sol et ciel du niveau, sols et ciels en pente, dessus d'une masse, fond d'un bassin (`genre` : « sol » ou « ciel »).
  function _enrichirSurface(sh, genre) {
    const ciel = genre === "ciel", r = _ressources();
    sh.uniforms.ktaMaSemis = _texSemis();
    sh.uniforms.ktaMaBosses = _texBosses();
    sh.uniforms.ktaMaGrain = _grainPierre();
    if (!ciel) {
      if (!r.passage.value) { r.vus = null; _suivrePassage(); }
      sh.uniforms.ktaMaPassage = r.passage;
      sh.uniforms.ktaMaCadre = r.cadre;
    }
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + (ciel ? _CIEL : _SOL))
      .replace("#include <map_fragment>", "const vec3 ktaMaT = vec3( 1.0, 0.0, 0.0 ), ktaMaB = vec3( 0.0, 0.0, 1.0 );\n" +
        "vec2 ktaMaG;\nvec3 ktaMaC;\nktaMatiere( vKtaEn.xz, ktaEnA, ktaEnB, ktaMaC, ktaMaG );\ndiffuseColor.rgb *= ktaMaC;\n")
      .replace("#include <normal_fragment_maps>", _NORMALE);
  }

  // Voisin vu à travers le sol (vue3dNiveaux.js > _matEstompe, matériau sans lumière) : les mêmes blocs, sans relief.
  function _tasEstompe(mat, genre) {
    mat.onBeforeCompile = function (sh) {
      if (!_montre("eboulis")) return;
      _poserTaches(sh);
      sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", LIRE + "#include <map_fragment>");
      _enrichirTas(sh, genre, true);
    };
    mat.customProgramCacheKey = function () { return _montre("eboulis") ? "kta-enrichi-" + genre + "-voisin" : ""; };
  }

  // Relevé du checkup : octets sur la carte graphique, temps de dessin (ms), cartes de passage faites.
  function _etatMatieres() {
    const r = _e.enrichi && _e.enrichi.matieres;
    if (!r) return null;
    const o = (r.tas ? TAS.n * TAS.l * TAS.px * TAS.px : 0) + (r.semis ? SEMIS.n * SEMIS.l * SEMIS.px * SEMIS.px : 0) +
      (r.bosses ? BOSSES.px * BOSSES.px : 0);
    return { octets: Math.round(o * 16 / 3) + (r.passage.value ? PASSAGE.px * PASSAGE.px * 4 : 0), ms: +r.ms.toFixed(1),
      passages: r.faites, msPassage: +(r.msPassage || 0).toFixed(1) };
  }

  Object.assign(V, { _enrichirSurface, _enrichirTas, _etatMatieres, _libererMatieres, _suivrePassage, _tasEstompe });
})();
