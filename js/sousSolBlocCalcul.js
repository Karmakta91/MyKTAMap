/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolBlocCalcul.js — « Bloc de terrain » (outil Sous-sol) : le calcul, sans écran, sans three.js, sans réseau.
// Expose window.KtaBlocCalcul : cadre, dedans, rectangle, pixel, grille, solA, profil, plancher, terrain, flancs, face, galeries, volumes, toucherGalerie,
//   dansAnneau, troncons, forageMontre, nord.
// Repère de la ligne A-B, en mètres : `d` le long de la ligne depuis A, `e` à côté (positif à gauche de A vers B), `z` altitude.
// Scène : x = d, y = z - base, z = -e. Le côté ouvert (`e` plus petit que la coupe) est donc celui de l'observateur, A à sa gauche
//   comme sur la coupe 2D.
// ⚠️ contrat : rien n'est inventé. Relief inconnu = NaN dans la grille, ni triangle ni altitude ; un niveau est À PLAT ; une
//   colonne ne montre que les passes lues dans SON forage, jamais une couche tendue d'un forage à l'autre.
// Garde-fou : scripts/check-bloc-terrain.js · doc : docs/architecture/vue-osm.md (Outil Sous-sol, Bloc de terrain).

(function () {
  "use strict";

  const COTE_MAX = 4000;        // m : au-delà, seule la partie du réseau proche de la ligne est montrée
  const MARGE_MIN = 40;         // m de terrain autour du réseau
  const COTE_MIN = 60;          // m de terrain au moins de chaque côté de la ligne
  const MAILLES = 320;          // au plus sur un côté : ~200 000 triangles, le relief garde ses formes
  const BASSE = 0.12;           // part de la hauteur du niveau : galerie au milieu de piliers, réduite à son sol
  const FORAGE_PART = 0.12;     // un forage descend au plus d'autant (part du grand côté) sous le reste : plus bas, il est coupé

  // Terrain à montrer : toute la ligne et tout le réseau, avec une marge. `pieces` = [[[d, e]…]…] tous niveaux confondus.
  // → { d0, d1, e0, e1, hors : pièces laissées de côté parce que trop loin de la ligne }
  function cadre(L, pieces) {
    const demi = Math.max(COTE_MAX, L) / 2, m = L / 2;
    let d0 = 0, d1 = L, e0 = 0, e1 = 0, hors = 0;
    pieces.forEach(function (pts) {
      if (!dansLimites(pts, m, demi)) { hors++; return; }
      pts.forEach(function (p) {
        d0 = Math.min(d0, p[0]); d1 = Math.max(d1, p[0]);
        e0 = Math.min(e0, p[1]); e1 = Math.max(e1, p[1]);
      });
    });
    const marge = Math.max(MARGE_MIN, 0.08 * Math.max(d1 - d0, e1 - e0)), cote = Math.max(COTE_MIN, Math.min(0.2 * L, 300));
    return { d0: d0 < 0 ? d0 - marge : 0, d1: d1 > L ? d1 + marge : L,
      e0: Math.min(e0 < 0 ? e0 - marge : 0, -cote), e1: Math.max(e1 > 0 ? e1 + marge : 0, cote), hors: hors };
  }
  function dansLimites(pts, m, demi) {
    return pts.every(function (p) { return Math.abs(p[0] - m) <= demi && Math.abs(p[1]) <= demi; });
  }
  // Pièces d'un niveau que le cadre contient.
  function dedans(pieces, c) {
    return pieces.filter(function (pts) {
      return pts.every(function (p) { return p[0] >= c.d0 && p[0] <= c.d1 && p[1] >= c.e0 && p[1] <= c.e1; });
    });
  }
  // Rectangle GPS du cadre. 🔒 À ne jamais envoyer tel quel : KtaSousSol.relief l'élargit et l'arrondit.
  function rectangle(X, c) {
    const p = [[c.d0, c.e0], [c.d1, c.e0], [c.d0, c.e1], [c.d1, c.e1]].map(function (q) { return X.point(q[0], q[1]); });
    const lat = p.map(function (q) { return q.lat; }), lon = p.map(function (q) { return q.lon; });
    return { sud: Math.min.apply(null, lat), nord: Math.max.apply(null, lat), ouest: Math.min.apply(null, lon), est: Math.max.apply(null, lon) };
  }
  // Position dans l'image reçue ({ emprise, l, h }), en pixels, origine en haut à gauche, d'un point { lat, lon }.
  function pixel(img, p) {
    const e = img.emprise;
    return { x: (p.lon - e.ouest) / (e.est - e.ouest) * img.l, y: (e.nord - p.lat) / (e.nord - e.sud) * img.h };
  }

  // Relief reçu → grille du bloc { c (cadre), n, m (points selon d et e), pd, pe (pas), z: Float32Array (NaN = inconnu), trous (part), min, max }.
  // `alti(z)` rend null pour une altitude que le service ne connaît pas (sousSolDonnees.js > altiRecue).
  function grille(X, c, r, alti) {
    const kLat = 111195, pasR = (r.emprise.nord - r.emprise.sud) * kLat / r.h, ld = c.d1 - c.d0, le = c.e1 - c.e0;
    const pas = Math.max(pasR, Math.max(ld, le) / MAILLES), n = Math.max(2, Math.ceil(ld / pas) + 1), m = Math.max(2, Math.ceil(le / pas) + 1);
    const G = { c: c, n: n, m: m, pd: ld / (n - 1), pe: le / (m - 1), z: new Float32Array(n * m), trous: 0, min: Infinity, max: -Infinity };
    // Le repère de la ligne est plan : l'image s'y lit par une seule transformation affine.
    const o = pixel(r, X.point(0, 0)), ud = pixel(r, X.point(1, 0)), ue = pixel(r, X.point(0, 1));
    const lu = function (i, j) {
      const v = i < 0 || j < 0 || i >= r.l || j >= r.h ? null : alti(r.z[j * r.l + i]);
      return v === null ? NaN : v;
    };
    let vides = 0;
    for (let j = 0, k = 0; j < m; j++) {
      const e = c.e0 + j * G.pe;
      for (let i = 0; i < n; i++, k++) {
        const d = c.d0 + i * G.pd;
        const x = o.x + (ud.x - o.x) * d + (ue.x - o.x) * e - 0.5, y = o.y + (ud.y - o.y) * d + (ue.y - o.y) * e - 0.5;
        const a = Math.floor(x), b = Math.floor(y), fx = x - a, fy = y - b;
        const z = (lu(a, b) * (1 - fx) + lu(a + 1, b) * fx) * (1 - fy) + (lu(a, b + 1) * (1 - fx) + lu(a + 1, b + 1) * fx) * fy;
        G.z[k] = z;
        if (z !== z) { vides++; continue; }
        if (z < G.min) G.min = z;
        if (z > G.max) G.max = z;
      }
    }
    G.trous = vides / (n * m);
    return G;
  }
  // Altitude du sol en (d, e), entre quatre points connus ; null dehors ou dans un trou.
  function solA(G, d, e) {
    const u = (d - G.c.d0) / G.pd, v = (e - G.c.e0) / G.pe;
    if (!(u >= -1e-6 && v >= -1e-6 && u <= G.n - 1 + 1e-6 && v <= G.m - 1 + 1e-6)) return null;
    const i = Math.max(0, Math.min(G.n - 2, Math.floor(u))), j = Math.max(0, Math.min(G.m - 2, Math.floor(v))), a = u - i, b = v - j, k = j * G.n + i, z = G.z;
    const r = (z[k] * (1 - a) + z[k + 1] * a) * (1 - b) + (z[k + G.n] * (1 - a) + z[k + G.n + 1] * a) * b;
    return r === r ? r : null;
  }
  // Profil du sol de A à B, `e` mètres à côté de la ligne → [{ d, z | null }].
  function profil(G, L, e) {
    const n = Math.max(20, Math.min(400, Math.round(L / G.pd) + 1));
    return Array.from({ length: n }, function (_, i) { const d = L * i / (n - 1); return { d: d, z: solA(G, d, e) }; });
  }

  // Altitude du bas du bloc : sous le relief, sous le niveau le plus bas, et assez pour lire les forages.
  function plancher(G, niveaux, forages) {
    const cote = Math.max(G.c.d1 - G.c.d0, G.c.e1 - G.c.e0);
    let bas = G.min;
    niveaux.forEach(function (n) { bas = Math.min(bas, n.zSol); });
    const limite = bas - FORAGE_PART * cote;
    forages.forEach(function (f) { if (Number.isFinite(f.tete) && f.prof) bas = Math.min(bas, Math.max(limite, f.tete - f.prof)); });
    return bas - Math.max(4, 0.02 * cote);
  }

  // ── Géométries (positions de la scène, prêtes pour three.js) ──────────
  // Surface du sol → { pos, uv, idx }. Un triangle dont un sommet est inconnu n'existe pas.
  function terrain(G, base) {
    const n = G.n, m = G.m, pos = new Float32Array(n * m * 3), uv = new Float32Array(n * m * 2), idx = [];
    for (let j = 0, k = 0; j < m; j++) {
      for (let i = 0; i < n; i++, k++) {
        const z = G.z[k];
        pos[3 * k] = G.c.d0 + i * G.pd; pos[3 * k + 1] = z === z ? z - base : 0; pos[3 * k + 2] = -(G.c.e0 + j * G.pe);
        uv[2 * k] = i / (n - 1); uv[2 * k + 1] = j / (m - 1);
        if (i === n - 1 || j === m - 1) continue;
        const a = z, b = G.z[k + 1], c = G.z[k + n], d = G.z[k + n + 1];
        if (b !== b || c !== c) continue;
        if (a === a) idx.push(k, k + 1, k + n);
        if (d === d) idx.push(k + 1, k + n + 1, k + n);
      }
    }
    return { pos: pos, uv: uv, idx: new Uint32Array(idx) };
  }
  // Paroi verticale sous une suite de points [x, z de la scène, altitude | NaN], du sol au bas du bloc.
  function _paroi(pts, base, v) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], ha = a[2] - base, hb = b[2] - base;
      if (ha !== ha || hb !== hb) continue;
      v.push(a[0], 0, a[1], b[0], 0, b[1], a[0], ha, a[1], b[0], 0, b[1], b[0], hb, b[1], a[0], ha, a[1]);
    }
  }
  function flancs(G, base) {
    const v = [], n = G.n, m = G.m, c = G.c;
    const cote = function (nb, f) { _paroi(Array.from({ length: nb }, function (_, i) { return f(i); }), base, v); };
    cote(n, function (i) { return [c.d0 + i * G.pd, -c.e0, G.z[i]]; });
    cote(m, function (j) { return [c.d1, -(c.e0 + j * G.pe), G.z[j * n + n - 1]]; });
    cote(n, function (i) { return [c.d1 - i * G.pd, -c.e1, G.z[(m - 1) * n + n - 1 - i]]; });
    cote(m, function (j) { return [c.d0, -(c.e1 - j * G.pe), G.z[(m - 1 - j) * n]]; });
    return new Float32Array(v);
  }
  function _pas(etendue) {
    const brut = etendue / 5, p = Math.pow(10, Math.floor(Math.log10(brut))), k = brut / p;
    return (k <= 1 ? 1 : k <= 2 ? 2 : k <= 5 ? 5 : 10) * p;
  }
  // Face ouverte à `e` de la ligne, sur toute la largeur du bloc → { paroi, trait (surface), lignes (altitudes rondes), pas (m) }.
  function face(G, base, e) {
    const pts = Array.from({ length: G.n }, function (_, i) {
      const d = G.c.d0 + i * G.pd, z = solA(G, d, e);
      return [d, -e, z === null ? NaN : z];
    });
    const paroi = [], trait = [], lignes = [], pas = _pas(G.max - base);
    _paroi(pts, base, paroi);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (a[2] !== a[2] || b[2] !== b[2]) continue;
      trait.push(a[0], a[2] - base, -e, b[0], b[2] - base, -e);
      const bas = Math.min(a[2], b[2]);
      for (let z = Math.ceil(base / pas) * pas; z < bas; z += pas) lignes.push(a[0], z - base, -e, b[0], z - base, -e);
    }
    return { paroi: new Float32Array(paroi), trait: new Float32Array(trait), lignes: new Float32Array(lignes), pas: pas };
  }
  // Galeries d'un niveau, à plat, à leur largeur et à leur hauteur vraies → { pos, norm, dessus (sommets du dessus, en tête), ecart }.
  // `ecart` : par sommet, la direction (x, z de la scène) où le pousser pour élargir sa galerie à l'écran, vue de très loin. De loin, le
  // dessus suffit : les côtés ne sont pas dessinés.
  // `basse` : une bande au sol, au milieu de piliers qu'un volume cacherait (le mode Mixte de la vue 3D).
  function galeries(pieces, zSol, zPlafond, base, basse) {
    let sommets = 0;
    pieces.forEach(function (p) { if (p.length >= 3) sommets += (p.length - 2) * 3 + p.length * 6; });
    const pos = new Float32Array(sommets * 3), norm = new Float32Array(sommets * 3), ecart = new Float32Array(sommets * 2), y0 = zSol - base, y1 = y0 + (zPlafond - zSol) * (basse ? BASSE : 1), l = [];
    let k = 0;
    const poser = function (p, i, y, nx, ny, nz) {
      const q = p.pts[i], v = p.vers[i];
      ecart[k / 3 * 2] = v[0]; ecart[k / 3 * 2 + 1] = -v[1];
      pos[k] = q[0]; pos[k + 1] = y; pos[k + 2] = -q[1]; norm[k] = nx; norm[k + 1] = ny; norm[k + 2] = nz; k += 3;
    };
    pieces.forEach(function (brut) {
      if (brut.length < 3) return;
      let aire = 0;
      brut.forEach(function (p, i) { const q = brut[(i + 1) % brut.length]; aire += p[0] * q[1] - q[0] * p[1]; });
      const pts = aire < 0 ? brut.slice().reverse() : brut, p = { pts: pts, vers: _versDehors(pts) }, n = pts.length;     // même sens partout : la lumière lit tous les côtés pareil
      l.push(p);
      for (let i = 1; i < n - 1; i++) { poser(p, 0, y1, 0, 1, 0); poser(p, i, y1, 0, 1, 0); poser(p, i + 1, y1, 0, 1, 0); }
    });
    const dessus = k / 3;
    l.forEach(function (p) {
      const n = p.pts.length;
      p.pts.forEach(function (a, i) {
        const j = (i + 1) % n, b = p.pts[j], dd = b[0] - a[0], de = b[1] - a[1], g = Math.hypot(dd, de) || 1, nx = de / g, nz = dd / g;
        poser(p, i, y0, nx, 0, nz); poser(p, j, y0, nx, 0, nz); poser(p, i, y1, nx, 0, nz);
        poser(p, j, y0, nx, 0, nz); poser(p, j, y1, nx, 0, nz); poser(p, i, y1, nx, 0, nz);
      });
    });
    return { pos: pos, norm: norm, dessus: dessus, ecart: ecart };
  }
  // Structures et zones d'un niveau, à plat : chaque objet { anneaux [[[d, e]…]…], bas, haut (parts de la hauteur du niveau), dessus (m ajoutés,
  // pour qu'un dessus ne scintille pas avec celui d'une galerie) } devient un volume droit → { pos, norm, rang (objet de chaque sommet),
  // dessus (sommets du dessus, en tête), contour (arêtes des structures, le trait noir de la carte) }. `trianguler(anneau)` → [[i, j, k]…] : un contour peut être creux.
  function volumes(objets, zSol, zPlafond, base, trianguler) {
    const pos = [], norm = [], rang = [], h = zPlafond - zSol, l = [];
    const poser = function (q, y, nx, ny, nz, i) { pos.push(q[0], y, -q[1]); norm.push(nx, ny, nz); rang.push(i); };
    objets.forEach(function (o, i) {
      const y0 = zSol - base + o.bas * h, y1 = zSol - base + o.haut * h + (o.dessus || 0);
      o.anneaux.forEach(function (brut) {
        const a = brut[0], z = brut[brut.length - 1], ferme = brut.length > 3 && Math.hypot(a[0] - z[0], a[1] - z[1]) < 1e-6, pts = ferme ? brut.slice(0, -1) : brut;
        if (pts.length < 3) return;
        let aire = 0;
        pts.forEach(function (p, j) { const q = pts[(j + 1) % pts.length]; aire += p[0] * q[1] - q[0] * p[1]; });
        if (Math.abs(aire) < 1e-4) return;
        const r = aire < 0 ? pts.slice().reverse() : pts;
        trianguler(r).forEach(function (t) { t.forEach(function (j) { poser(r[j], y1, 0, 1, 0, i); }); });
        l.push({ r: r, y0: y0, y1: y1, i: i });
      });
    });
    const dessus = pos.length / 3, contour = [];
    l.forEach(function (x) {
      const trait = objets[x.i].genre === "structures", angles = x.r.length <= 8;
      x.r.forEach(function (a, j) {
        const b = x.r[(j + 1) % x.r.length], dd = b[0] - a[0], de = b[1] - a[1], g = Math.hypot(dd, de);
        if (g < 1e-9) return;
        if (trait) contour.push(a[0], x.y1, -a[1], b[0], x.y1, -b[1]);
        if (trait && angles) contour.push(a[0], x.y0, -a[1], a[0], x.y1, -a[1]);
        const nx = de / g, nz = dd / g, p = function (q, y) { poser(q, y, nx, 0, nz, x.i); };
        p(a, x.y0); p(b, x.y0); p(a, x.y1); p(b, x.y0); p(b, x.y1); p(a, x.y1);
      });
    });
    return { pos: new Float32Array(pos), norm: new Float32Array(norm), rang: rang, dessus: dessus, contour: new Float32Array(contour) };
  }
  // Un tronçon (quatre coins) s'élargit en travers, jamais en long ; une autre pièce, depuis son centre.
  function _versDehors(p) {
    const n = p.length, un = function (x, y) { const g = Math.hypot(x, y); return g > 1e-9 ? [x / g, y / g] : [0, 0]; };
    if (n !== 4) {
      const c = p.reduce(function (a, q) { return [a[0] + q[0] / n, a[1] + q[1] / n]; }, [0, 0]);
      return p.map(function (q) { return un(q[0] - c[0], q[1] - c[1]); });
    }
    const cote = function (i) { const a = p[i], b = p[(i + 1) % 4]; return Math.hypot(b[0] - a[0], b[1] - a[1]); }, r = [], i0 = cote(0) + cote(2) >= cote(1) + cote(3) ? 1 : 0;
    [i0, i0 + 2].forEach(function (i) {
      const a = p[i], b = p[(i + 1) % 4], v = un(b[0] - a[0], b[1] - a[1]);
      r[i] = [-v[0], -v[1]]; r[(i + 1) % 4] = v;
    });
    return r;
  }
  function dansAnneau(p, d, e) {
    let dans = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      if ((p[i][1] > e) !== (p[j][1] > e) && d < (p[j][0] - p[i][0]) * (e - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) dans = !dans;
    }
    return dans;
  }
  // Distance (m) de (d, e) à la pièce la plus proche, 0 dedans ; null au-delà de `tol`.
  function toucherGalerie(pieces, d, e, tol) {
    let mieux = null;
    pieces.forEach(function (p) {
      let d0 = Infinity, d1 = -Infinity, e0 = Infinity, e1 = -Infinity;
      p.forEach(function (q) { d0 = Math.min(d0, q[0]); d1 = Math.max(d1, q[0]); e0 = Math.min(e0, q[1]); e1 = Math.max(e1, q[1]); });
      if (d < d0 - tol || d > d1 + tol || e < e0 - tol || e > e1 + tol) return;
      let plus = 0, moins = 0, pres = Infinity;
      p.forEach(function (a, i) {
        const b = p[(i + 1) % p.length], x = b[0] - a[0], y = b[1] - a[1], c = x * (e - a[1]) - y * (d - a[0]);
        if (c > 0) plus++; else if (c < 0) moins++;
        const t = Math.max(0, Math.min(1, ((d - a[0]) * x + (e - a[1]) * y) / (x * x + y * y || 1)));
        pres = Math.min(pres, Math.hypot(a[0] + t * x - d, a[1] + t * y - e));
      });
      const r = plus && moins ? pres : 0;
      if (r <= tol && (mieux === null || r < mieux)) mieux = r;
    });
    return mieux;
  }

  // Colonne d'un forage → [{ a, b (m sous le sol), i (rang de la passe) | null (rien de décrit) }] de haut en bas, sans trou, coupée à
  // `bas` (altitude). Sans profondeur ni passe : aucune colonne.
  function troncons(f, bas) {
    const passes = f.passes || [], der = passes.length ? passes[passes.length - 1].b : 0, fin = Math.min(Math.max(f.prof || 0, der), f.tete - bas), l = [];
    let ou = 0;
    const poser = function (a, b, i) { const h = Math.min(b, fin); if (h - a > 0.005) l.push({ a: a, b: h, i: i }); };
    passes.forEach(function (p, i) {
      if (p.a > ou) poser(ou, p.a, null);
      poser(p.a, p.b, i);
      ou = p.b;
    });
    poser(ou, fin, null);
    return l;
  }
  // Forage montré ? Du côté ouvert, seulement à `ecart` m au plus de la tranche (la règle de la coupe 2D) : plus loin, une colonne
  // seule dans le vide ne se rattache à rien.
  function forageMontre(f, tranche, ouvert, ecart) { return !ouvert || f.e >= tranche - ecart; }
  // Direction du nord dans le repère de la ligne → { d, e }, de longueur 1.
  function nord(X) {
    const a = X.point(0, 0), p = X.projeter({ lat: a.lat + 1e-3, lon: a.lon }), l = Math.hypot(p.d, p.e);
    return { d: p.d / l, e: p.e / l };
  }

  window.KtaBlocCalcul = {
    cadre: cadre, dedans: dedans, rectangle: rectangle, pixel: pixel, grille: grille, solA: solA, profil: profil, plancher: plancher,
    terrain: terrain, flancs: flancs, face: face, galeries: galeries, volumes: volumes, toucherGalerie: toucherGalerie, dansAnneau: dansAnneau, troncons: troncons, forageMontre: forageMontre, nord: nord
  };
})();
