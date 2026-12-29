/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolCoupeCalcul.js — « Coupe du terrain » (outil Sous-sol) : le calcul, sans carte, sans écran, sans réseau.
// Expose window.KtaCoupeCalcul : ECARTS, LONG_MIN, LONG_MAX, axe, forages, auSol, altitudeA, tete, intervalles, niveaux, echelle, lecture.
// Unités : mètres. `d` = distance le long de la ligne depuis A, `e` = écart à la ligne, `z` = altitude.
//   Profil du sol = [{ d, z }] par `d` croissant, `z` nul là où l'IGN ne sait pas : on n'invente rien dans un trou.
// ⚠️ contrat : aucune couche de roche ici. Ce qui est supposé entre deux forages vient de sousSolCouches.js, qui ne relie que des
//   forages qui s'encadrent, et la fenêtre le dit SUPPOSÉ.
//   Un forage dont les couches sont connues porte `z`, l'altitude de sa tête d'après le BRGM ; les autres partent du relief.
// ⚠️ contrat : une carrière, une cavité ou un mouvement de terrain n'a qu'une place sur le SOL (auSol) : le BRGM n'en donne pas la
//   profondeur ici, rien ne la remplace.
// ⚠️ contrat : un niveau est À PLAT, à l'altitude du sol au point choisi par l'utilisateur moins sa profondeur.
//   L'épaisseur de terrain va du sol au PLAFOND de la galerie (son sol plus sa hauteur), pas à son sol.
// Garde-fou : scripts/check-coupe-terrain.js · doc : docs/architecture/vue-osm.md (Outil Sous-sol, Coupe du terrain).

(function () {
  "use strict";

  const R_TERRE = 6371008.8, RAD = Math.PI / 180;
  const ECARTS = [50, 100, 250];
  const LONG_MIN = 50;          // les bouts partent arrondis à ~10 m : plus court, la ligne ne voudrait plus rien dire
  const LONG_MAX = 10000;       // diamètre de la plus grande zone cherchée (KtaSousSol.RAYONS)
  const JOINT_M = 0.05;         // deux morceaux de galerie plus proches n'en font qu'un (joints du modèle)
  const HAUTEUR_MIN = 30;       // m montrés au moins : un terrain plat ne doit pas passer pour une falaise

  // Repère de la ligne A → B, à plat autour de son milieu (erreur de l'ordre du mètre à LONG_MAX).
  function axe(a, b) {
    const kx = R_TERRE * RAD * Math.cos((a.lat + b.lat) / 2 * RAD), ky = R_TERRE * RAD;
    const vx = (b.lon - a.lon) * kx, vy = (b.lat - a.lat) * ky, L = Math.hypot(vx, vy);
    const ux = L ? vx / L : 1, uy = L ? vy / L : 0;
    return {
      L: L,
      // `e` positif à gauche de la marche A → B.
      projeter: function (p) {
        const x = (p.lon - a.lon) * kx, y = (p.lat - a.lat) * ky;
        return { d: x * ux + y * uy, e: ux * y - uy * x };
      },
      point: function (d, e) { return { lat: a.lat + (uy * d + ux * e) / ky, lon: a.lon + (ux * d - uy * e) / kx }; }
    };
  }

  // Objets à `ecart` m au plus de la ligne, entre ses deux bouts → [{ o, d, e, prof | null, pale }] par `d` croissant.
  function _proches(objets, a, b, ecart, garder) {
    const X = axe(a, b), l = [];
    (objets || []).forEach(function (o) {
      if (!garder(o)) return;
      const p = X.projeter(o), e = Math.abs(p.e);
      if (p.d < 0 || p.d > X.L || e > ecart) return;
      l.push({ o: o, d: p.d, e: e, prof: o.prof > 0 ? o.prof : null, pale: e > ecart / 2 });
    });
    return l.sort(function (x, y) { return x.d - y.d; });
  }
  function forages(objets, a, b, ecart) { return _proches(objets, a, b, ecart, function (o) { return o.c === "forages"; }); }
  // Carrières, cavités, mouvements de terrain.
  function auSol(objets, a, b, ecart) { return _proches(objets, a, b, ecart, function (o) { return o.c !== "forages"; }); }

  // Altitude du sol à `d`, entre deux points connus du profil ; null au bord ou dans un trou.
  function altitudeA(profil, d) {
    for (let i = 0; i < profil.length; i++) {
      const p = profil[i];
      if (Math.abs(p.d - d) < 1e-6) return p.z;
      if (p.d > d) {
        const q = profil[i - 1];
        if (!q || q.z === null || p.z === null) return null;
        return q.z + (p.z - q.z) * (d - q.d) / (p.d - q.d);
      }
    }
    return null;
  }

  // Altitude de la tête d'un forage.
  function tete(D, f) { return Number.isFinite(f.z) ? f.z : altitudeA(D.profil, f.d); }

  // Morceaux de la ligne p0 → p1 (px du plan) dans des pièces convexes [[x, y]…] → [[d0, d1]] réunis, en m sur L.
  function intervalles(pieces, p0, p1, L) {
    const l = [];
    (pieces || []).forEach(function (pts) {
      let aire = 0, t0 = 0, t1 = 1;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) aire += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
      if (!aire) return;
      const sens = aire > 0 ? 1 : -1;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const ax = pts[j][0], ay = pts[j][1], bx = pts[i][0] - ax, by = pts[i][1] - ay;
        const f0 = sens * (bx * (p0.y - ay) - by * (p0.x - ax)), f1 = sens * (bx * (p1.y - ay) - by * (p1.x - ax));
        if (f0 < 0 && f1 < 0) return;
        if (f0 < 0) t0 = Math.max(t0, f0 / (f0 - f1));
        else if (f1 < 0) t1 = Math.min(t1, f0 / (f0 - f1));
      }
      if (t1 > t0) l.push([t0 * L, t1 * L]);
    });
    l.sort(function (x, y) { return x[0] - y[0]; });
    const r = [];
    l.forEach(function (s) {
      const der = r[r.length - 1];
      if (der && s[0] <= der[1] + JOINT_M) der[1] = Math.max(der[1], s[1]); else r.push(s);
    });
    return r;
  }

  // liste = [{ niveau, sol (m sous la surface), hauteur, segments: [[d0, d1]] }], zRef = altitude du sol au point choisi.
  // → la même avec zSol, zPlafond, epMin / epMax (terrain au-dessus, null si le sol est inconnu partout), dehors (une
  //   galerie dépasserait du sol : versant, ou profondeur à revoir).
  function niveaux(liste, zRef, profil) {
    return liste.map(function (n) {
      const zSol = zRef - n.sol, zPlafond = zSol + n.hauteur;
      let min = null, max = null;
      const voir = function (z) {
        if (z === null) return;
        const e = z - zPlafond;
        min = min === null ? e : Math.min(min, e);
        max = max === null ? e : Math.max(max, e);
      };
      n.segments.forEach(function (s) {
        voir(altitudeA(profil, s[0]));
        voir(altitudeA(profil, s[1]));
        profil.forEach(function (p) { if (p.d > s[0] && p.d < s[1]) voir(p.z); });
      });
      return Object.assign({}, n, { zSol: zSol, zPlafond: zPlafond, epMin: min, epMax: max, dehors: min !== null && min < 0 });
    });
  }

  function _pas(etendue) {
    const brut = etendue / 4, p = Math.pow(10, Math.floor(Math.log10(brut))), k = brut / p;
    return (k <= 1 ? 1 : k <= 2 ? 2 : k <= 5 ? 5 : 10) * p;
  }
  // Hauteurs montrées dans un cadre de `largeur` × `hauteur` px. Un forage bien plus profond que le reste est coupé en
  // bas : le garder entier écraserait le relief et les galeries.
  // → { zHaut, zBas, grossissement (hauteurs / longueurs, vraie valeur du dessin), graduations, coupes (forages coupés) }
  function echelle(D, largeur, hauteur) {
    const zs = D.profil.map(function (p) { return p.z; }).filter(function (z) { return z !== null; });
    const vus = D.niveaux.filter(function (n) { return n.segments.length; });
    let haut = Math.max.apply(null, zs), bas = Math.min.apply(null, zs);
    let fond = 0;
    vus.forEach(function (n) {
      haut = Math.max(haut, n.zPlafond);
      bas = Math.min(bas, n.zSol);
      if (n.epMax !== null) fond = Math.max(fond, n.epMax + n.hauteur);
    });
    const profs = D.forages.map(function (f) { return f.prof; }).filter(Boolean).sort(function (a, b) { return a - b; });
    const plafond = fond ? Math.max(40, 2 * fond) : Math.max(60, 2 * (profs[Math.floor(profs.length / 2)] || 0));
    D.forages.forEach(function (f) {
      const z = f.prof ? tete(D, f) : null;
      if (z === null) return;
      bas = Math.min(bas, z - Math.min(f.prof, plafond));
      haut = Math.max(haut, z);
    });
    const manque = Math.max(0, HAUTEUR_MIN - (haut - bas));
    bas -= manque;
    const marge = (haut - bas) * 0.08;
    haut += marge / 2; bas -= marge;
    const pas = _pas(haut - bas), graduations = [];
    for (let z = Math.ceil(bas / pas) * pas; z <= haut; z += pas) graduations.push(Math.round(z * 1000) / 1000 || 0);     // jamais « -0 »
    return { zHaut: haut, zBas: bas, grossissement: (D.L / largeur) / ((haut - bas) / hauteur), graduations: graduations,
      coupes: D.forages.filter(function (f) {
        const z = f.prof ? tete(D, f) : null;
        return z !== null && z - f.prof < bas;
      }).length };
  }

  // Ce que la coupe dit à `d` : altitude, galeries dessous et leur épaisseur de terrain, forage à `tol` m au plus.
  function lecture(D, d, tol) {
    const z = altitudeA(D.profil, d);
    let forage = null;
    D.forages.forEach(function (f) {
      const x = Math.abs(f.d - d);
      if (x <= tol && (!forage || x < Math.abs(forage.d - d))) forage = f;
    });
    return { d: d, z: z, forage: forage, niveaux: D.niveaux.filter(function (n) {
      return n.segments.some(function (s) { return d >= s[0] - tol / 4 && d <= s[1] + tol / 4; });
    }).map(function (n) { return { niveau: n.niveau, ep: z === null ? null : z - n.zPlafond }; }) };
  }

  window.KtaCoupeCalcul = {
    ECARTS: ECARTS, LONG_MIN: LONG_MIN, LONG_MAX: LONG_MAX,
    axe: axe, forages: forages, auSol: auSol, altitudeA: altitudeA, tete: tete, intervalles: intervalles, niveaux: niveaux, echelle: echelle, lecture: lecture
  };
})();
