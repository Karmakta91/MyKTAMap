/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// addons/commun/js/corps.js — bibliothèque des add-ons : silhouettes basses en polygones (personnages de la vue 3D).
// Expose window.KtaAddonsCommun.corps = { fusion(T, pieces), mx(T, …), gabarit(T, o), monter(T, gab, materiau),
// poser(os, phase, marche), tomber(os, k), liberer(gab) }.
// gabarit : géométries partagées d'un modèle de personnage (haut du corps et une jambe), couleurs par sommet ;
// o = { haut (m), tenue, pantalon, peau, tete : "casquette" | "nue", lampe : couleur ou absent } (couleurs 0x…).
// monter : un personnage = un groupe { corps (pivot aux pieds) > haut + deux jambes } (3 maillages).
// ⚠️ contrat : les géométries d'un gabarit sont partagées par tous ses personnages ; liberer(gab) une fois, au
// démontage (jamais après une perte du contexte WebGL : elles sont mortes avec lui).
// Doc : docs/architecture/addons.md (§ Bibliothèque commune)

(function () {
  "use strict";

  // Pièces fusionnées en une géométrie à couleurs de sommets ; pieces = [[géométrie, couleur, matrice]].
  function fusion(T, pieces) {
    const gs = pieces.map(function (pc) {
      const g = pc[0].index ? pc[0].toNonIndexed() : pc[0];
      if (g !== pc[0]) pc[0].dispose();
      g.applyMatrix4(pc[2]);
      return [g, new T.Color(pc[1])];
    });
    const n = gs.reduce(function (s, x) { return s + x[0].attributes.position.count; }, 0);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    let k = 0;
    gs.forEach(function (x) {
      const g = x[0], c = x[1], m = g.attributes.position.count;
      pos.set(g.attributes.position.array, k * 3);
      nor.set(g.attributes.normal.array, k * 3);
      for (let i = 0; i < m; i++) { col[(k + i) * 3] = c.r; col[(k + i) * 3 + 1] = c.g; col[(k + i) * 3 + 2] = c.b; }
      k += m;
      g.dispose();
    });
    const out = new T.BufferGeometry();
    out.setAttribute("position", new T.BufferAttribute(pos, 3));
    out.setAttribute("normal", new T.BufferAttribute(nor, 3));
    out.setAttribute("color", new T.BufferAttribute(col, 3));
    out.computeBoundingSphere();
    return out;
  }

  // Matrice : position, rotation (x, y, z), échelle (un nombre ou [x, y, z]).
  function mx(T, x, y, z, rx, ry, rz, s) {
    const e = Array.isArray(s) ? s : [s || 1, s || 1, s || 1];
    return new T.Matrix4().compose(new T.Vector3(x, y, z),
      new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)), new T.Vector3(e[0], e[1], e[2]));
  }

  // Personnage debout, face vers +z : jambes jusqu'aux hanches, tronc, bras le long du corps, tête à 6 pans.
  function gabarit(T, o) {
    const H = o.haut || 1.7, hanche = H * 0.47, tronc = H * 0.3, epaule = hanche + tronc, tete = epaule + 0.13;
    const B = function (l, h, p) { return new T.BoxGeometry(l, h, p); };
    const pieces = [
      [B(0.34, 0.14, 0.2), o.pantalon, mx(T, 0, hanche + 0.05, 0)],
      [B(0.4, tronc, 0.22), o.tenue, mx(T, 0, hanche + 0.1 + tronc / 2 - 0.05, 0)],
      [B(0.1, tronc * 0.95, 0.11), o.tenue, mx(T, -0.25, epaule - tronc * 0.48, 0, 0, 0, 0.05)],
      [B(0.1, tronc * 0.95, 0.11), o.tenue, mx(T, 0.25, epaule - tronc * 0.48, 0, 0, 0, -0.05)],
      [B(0.09, 0.09, 0.09), o.peau, mx(T, -0.27, hanche + 0.02, 0.01)],
      [B(0.09, 0.09, 0.09), o.peau, mx(T, 0.27, hanche + 0.02, 0.01)],
      [new T.CylinderGeometry(0.11, 0.12, 0.24, 6), o.peau, mx(T, 0, tete, 0)]
    ];
    if (o.tete === "casquette") {
      pieces.push([new T.CylinderGeometry(0.13, 0.13, 0.08, 6), o.tenue, mx(T, 0, tete + 0.13, 0)]);
      pieces.push([B(0.2, 0.02, 0.12), o.tenue, mx(T, 0, tete + 0.1, 0.13)]);
    }
    if (o.lampe) pieces.push([B(0.08, 0.06, 0.05), o.lampe, mx(T, 0.2, epaule - 0.08, 0.13)]);
    const haut = fusion(T, pieces);
    const jambe = fusion(T, [[B(0.13, hanche, 0.15), o.pantalon, mx(T, 0, -hanche / 2, 0)],
      [B(0.13, 0.07, 0.24), 0x1b1b1b, mx(T, 0, -hanche + 0.035, 0.04)]]);
    return { haut: haut, jambe: jambe, hanche: hanche, h: H };
  }

  function monter(T, gab, materiau) {
    const grp = new T.Group(), corps = new T.Group(), haut = new T.Mesh(gab.haut, materiau);
    const jambes = [-0.09, 0.09].map(function (dx) {
      const j = new T.Mesh(gab.jambe, materiau);
      j.position.set(dx, gab.hanche, 0);
      return j;
    });
    corps.add(haut, jambes[0], jambes[1]);
    grp.add(corps);
    return { groupe: grp, os: { corps: corps, haut: haut, jambes: jambes } };
  }

  // Marche : jambes en ciseaux selon la phase (rad), amplitude `marche` (0 = immobile, 1 = pas complet).
  function poser(os, phase, marche) {
    const a = 0.55 * Math.max(0, Math.min(1, marche || 0));
    os.jambes[0].rotation.x = Math.sin(phase) * a;
    os.jambes[1].rotation.x = -Math.sin(phase) * a;
    os.corps.rotation.x = 0;
    os.corps.position.y = Math.abs(Math.cos(phase)) * 0.03 * a;
  }

  // Chute en arrière, k de 0 (debout) à 1 (à terre) ; jambes droites.
  function tomber(os, k) {
    const e = Math.max(0, Math.min(1, k));
    os.corps.rotation.x = -e * e * Math.PI / 2;
    os.corps.position.y = 0;
    os.jambes[0].rotation.x = os.jambes[1].rotation.x = 0;
  }

  function liberer(gab) { if (gab) { gab.haut.dispose(); gab.jambe.dispose(); } }

  window.KtaAddonsCommun = window.KtaAddonsCommun || {};
  window.KtaAddonsCommun.corps = { fusion: fusion, mx: mx, gabarit: gabarit, monter: monter, poser: poser,
    tomber: tomber, liberer: liberer };
})();
