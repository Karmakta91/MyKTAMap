/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolBlocScene.js — « Bloc de terrain » (outil Sous-sol) : la scène three.js. Terrain ouvert à la coupe, galeries, structures, zones, forages, gestes.
// Expose window.KtaBlocScene : creer(o) → scène.
//   o = { THREE, canvas, X (axe de la ligne), G (grille), base (altitude du bas), niveaux [{ rang, zSol, zPlafond, pieces, tubes (pièces hors des salles à piliers ; `pieces` quand il n'y en a pas), objets }], ligne (longueur de A-B), forages [{ d, e, tete,
//   prof, passes, rangs }], ecart (m : forages gardés du côté ouvert), teintes, surImage(), surToucher(x, y), surPerte(perdue) }.
//   scène = { coupe(e), ouvrir(oui), opacite(0…1), hauteurs(k), photo(canvas | null), fil({ d, e, z0, z1 } | null), recadrer(), vers(d, e, z) → { x, y } px |
//   null derrière l'œil, toucher(x, y) → { niveau (indice), d, e, objet? } | { forage, i } | null, montre(forage), redessiner(), etat(), liberer() }.
// ⚠️ contrat : une image ne se calcule qu'à la demande (geste, réglage, taille) ; au repos, rien ne tourne.
// 🩸 `liberer` rend tout à la carte graphique (forceContextLoss, canvas à 0) : iOS garde sinon la mémoire d'un contexte abandonné, et
//   en refuse un nouveau au bout de quelques ouvertures.
// 🩸 Rien de js/vue3d*.js ici : autre échelle, autre lumière. Seul le fichier de three.js est commun.
// Doc : docs/architecture/vue-osm.md (Outil Sous-sol, Bloc de terrain).

(function () {
  "use strict";

  const K = window.KtaBlocCalcul;
  if (!K) return;

  const CHAMP = 38;                 // degrés
  const TOURNER = 0.006, PENCHER = 0.005;       // radians par pixel
  const PENCHE_MIN = 0.08, PENCHE_MAX = 1.75;   // de presque au-dessus à un peu sous l'horizon
  const DEPART = { tour: 0.52, penche: 0.98 };
  const COTES_COLONNE = 10;
  const LARGE_M = 2;                // galerie ordinaire : sa largeur à l'écran décide du dessin de loin
  const LARGE_MIN_PX = 2.2;         // une galerie ne passe jamais sous cette largeur à l'écran
  const DENSE = 150000;             // triangles de galeries : au-delà, le dessin de loin commence plus tôt
  const TOUCHER_PX = 12;

  function creer(o) {
    const THREE = o.THREE, cv = o.canvas, G = o.G, c = G.c, t = o.teintes, large = c.d1 - c.d0, prof = c.e1 - c.e0, cote = Math.max(large, prof);
    const rd = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
    rd.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    rd.localClippingEnabled = true;
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(CHAMP, 1, 1, 1000), bloc = new THREE.Group();
    const teinte = function (x) { return new THREE.Color().setStyle(x); };
    scene.background = teinte(t.fond);
    scene.add(bloc);
    // Lumière du nord-ouest, comme un relief ombré de carte ; elle suit la direction de la ligne.
    const n = K.nord(o.X), soleil = new THREE.DirectionalLight(0xfff0d8, 2.6);
    soleil.position.set(n.d - n.e, 0.8, -(n.e + n.d));
    scene.add(soleil, new THREE.HemisphereLight(0xdfe8ff, 0x6a5c48, 2.1));

    const s = { coupe: 0, ouvert: true, opacite: 0.5, k: 1, tour: DEPART.tour, penche: DEPART.penche, dist: cote, distVue: cote, cible: new THREE.Vector3(),
      images: 0, loin: false, perdue: false };
    const plan = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);     // garde z <= constante, soit e >= coupe
    let attendue = 0, fini = false;

    const attr = function (v, k) { return new THREE.BufferAttribute(v, k); };
    const geo = function (pos, norm) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", attr(pos, 3));
      if (norm) g.setAttribute("normal", attr(norm, 3)); else g.computeVertexNormals();
      return g;
    };
    const lignes = function (couleur, plus) { return new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial(Object.assign({ color: teinte(couleur) }, plus))); };
    const poser = function (m, ordre) { m.renderOrder = ordre; bloc.add(m); return m; };

    // ── Terrain ──────────
    const T = K.terrain(G, o.base), gt = new THREE.BufferGeometry();
    gt.setAttribute("position", attr(T.pos, 3)); gt.setAttribute("uv", attr(T.uv, 2)); gt.setIndex(attr(T.idx, 1));
    gt.computeVertexNormals();
    const matSol = new THREE.MeshLambertMaterial({ color: teinte(t.relief), transparent: true, side: THREE.DoubleSide });
    const matFlanc = new THREE.MeshLambertMaterial({ color: teinte(t.flanc), transparent: true, side: THREE.DoubleSide });
    const matFace = new THREE.MeshLambertMaterial({ color: teinte(t.face), emissive: teinte(t.face), emissiveIntensity: 0.22, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    poser(new THREE.Mesh(gt, matSol), 3);
    poser(new THREE.Mesh(geo(K.flancs(G, o.base)), matFlanc), 2);
    const face = poser(new THREE.Mesh(new THREE.BufferGeometry(), matFace), 2);
    const altitudes = poser(lignes(t.lignes, { transparent: true, opacity: 0.22 }), 4), trait = poser(lignes(t.trait), 6);
    trait.position.z = altitudes.position.z = cote / 2000;      // un rien devant la face : dans son plan, les traits scintillent
    // Place de la ligne sur le sol, vue au travers du terrain quand la coupe est ailleurs.
    const ab = poser(lignes(t.trait, { depthTest: false }), 7);
    (function () {
      const l = K.profil(G, o.ligne, 0), v = [];
      for (let i = 0; i < l.length - 1; i++) if (l[i].z !== null && l[i + 1].z !== null) v.push(l[i].d, l[i].z - o.base, 0, l[i + 1].d, l[i + 1].z - o.base, 0);
      ab.geometry.setAttribute("position", attr(new Float32Array(v), 3));
    })();
    let pasAltitudes = 0;

    // ── Galeries ──────────
    // 🩸 Un trait WebGL fait un point de l'écran, soit un demi-pixel sur un téléphone : une galerie vue de loin s'élargit donc elle-même.
    const elargir = { value: 0 };     // m ajoutés de chaque côté
    const niveaux = [], contours = [];
    const reseau = function (x, pieces, basse) {
      if (!pieces.length) return;
      const g = K.galeries(pieces, x.zSol, x.zPlafond, o.base, basse), coul = t.niveaux[x.rang] || t.autre;
      const fonce = basse ? 0.45 : 1;      // au sol d'une salle : distincte des piliers, souvent de la même teinte
      const mat = new THREE.MeshLambertMaterial({ color: teinte(coul).multiplyScalar(fonce), emissive: teinte(coul), emissiveIntensity: 0.32 * fonce, side: THREE.DoubleSide }), q = geo(g.pos, g.norm);
      mat.onBeforeCompile = function (sh) {
        sh.uniforms.elargir = elargir;
        sh.vertexShader = "attribute vec2 ecart;\nuniform float elargir;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  transformed.xz += ecart * elargir;");
      };
      q.setAttribute("ecart", attr(g.ecart, 2));
      niveaux.push({ geo: poser(new THREE.Mesh(q, mat), 0).geometry, dessus: g.dessus, tout: g.pos.length / 3 });
    };
    o.niveaux.forEach(function (x) { reseau(x, x.tubes, false); if (x.tubes !== x.pieces) reseau(x, x.pieces, true); });
    // ── Structures et zones ──────────
    // Un maillage par niveau, à la couleur du type sur la carte.
    const anneau = function (r) { return THREE.ShapeUtils.triangulateShape(r.map(function (q) { return new THREE.Vector2(q[0], q[1]); }), []); };
    o.niveaux.forEach(function (x) {
      const g = K.volumes(x.objets, x.zSol, x.zPlafond, o.base, anneau);
      if (!g.pos.length) return;
      const teintes = x.objets.map(function (q) { return teinte(q.couleur); }), coul = new Float32Array(g.pos.length), q = geo(g.pos, g.norm);
      g.rang.forEach(function (r, i) { teintes[r].toArray(coul, 3 * i); });
      q.setAttribute("color", attr(coul, 3));
      // Un rien en retrait : son contour, dans le même plan, serait haché.
      poser(new THREE.Mesh(q, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })), 0);
      niveaux.push({ geo: q, dessus: g.dessus, tout: g.pos.length / 3 });
      if (!g.contour.length) return;
      const c2 = poser(new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x000000 })), 0);
      c2.geometry.setAttribute("position", attr(g.contour, 3));
      contours.push(c2);
    });
    const triangles = niveaux.reduce(function (a, x) { return a + x.tout / 3; }, 0);

    // ── Forages ──────────
    // Une colonne = un cylindre par passe lue ; gris là où le forage ne dit rien. Un seul maillage pour tous.
    const rayon = Math.max(0.6, cote * 0.0035), colonnes = [];
    let tubes = null;               // leur géométrie : l'index ne garde que les colonnes montrées
    (function () {
      const pos = [], norm = [], coul = [];
      const cylindre = function (d, e, y0, y1, couleur) {
        const q = teinte(couleur);
        for (let i = 0; i < COTES_COLONNE; i++) {
          const a = i / COTES_COLONNE * 2 * Math.PI, b = (i + 1) / COTES_COLONNE * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
          const p = function (x, z, y, nx, ny, nz) { pos.push(d + x * rayon, y, -e + z * rayon); norm.push(nx, ny, nz); coul.push(q.r, q.g, q.b); };
          p(ca, sa, y0, ca, 0, sa); p(ca, sa, y1, ca, 0, sa); p(cb, sb, y0, cb, 0, sb);
          p(cb, sb, y0, cb, 0, sb); p(ca, sa, y1, ca, 0, sa); p(cb, sb, y1, cb, 0, sb);
          p(0, 0, y1, 0, 1, 0); p(cb, sb, y1, 0, 1, 0); p(ca, sa, y1, 0, 1, 0);
        }
      };
      o.forages.forEach(function (f) {
        const debut = pos.length / 3;
        const l = K.troncons(f, o.base), y = f.tete - o.base;
        l.forEach(function (x) {
          const r = x.i === null ? null : f.rangs[x.i];
          cylindre(f.d, f.e, y - x.b, y - x.a, x.i === null ? (f.passes ? t.sans : t.forage) : r === null ? t.sans : t.couches[r]);
        });
        if (!l.length) cylindre(f.d, f.e, y, y + rayon, t.forage);      // profondeur inconnue : une place au sol, pas une colonne
        colonnes.push({ f: f, l: l, debut: debut, fin: pos.length / 3, montre: null });
      });
      if (!pos.length) return;
      const g = geo(new Float32Array(pos), new Float32Array(norm));
      g.setAttribute("color", attr(new Float32Array(coul), 3));
      g.setIndex(attr(new Uint32Array(pos.length / 3), 1));
      tubes = g;
      poser(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), 0);
    })();

    function trierForages() {
      let change = false;
      colonnes.forEach(function (q) { const oui = K.forageMontre(q.f, s.coupe, s.ouvert, o.ecart); change = change || oui !== q.montre; q.montre = oui; });
      if (!change || !tubes) return;
      let n = 0;
      colonnes.forEach(function (q) { if (q.montre) for (let i = q.debut; i < q.fin; i++) tubes.index.array[n++] = i; });
      tubes.index.needsUpdate = true;
      tubes.setDrawRange(0, n);
    }

    const fil = poser(new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: teinte(t.texte), dashSize: cote / 200, gapSize: cote / 260, depthTest: false })), 9);
    fil.visible = false;

    // ── Réglages ──────────
    const jeter = function (m, g) { m.geometry.dispose(); m.geometry = g; };
    const segments = function (v) { const g = new THREE.BufferGeometry(); g.setAttribute("position", attr(v, 3)); return g; };
    function coupe(e) {
      s.coupe = e;
      const F = K.face(G, o.base, e);
      jeter(face, geo(F.paroi)); jeter(trait, segments(F.trait)); jeter(altitudes, segments(F.lignes));
      pasAltitudes = F.pas;
      ouvrir(s.ouvert);
    }
    function ouvrir(oui) {
      s.ouvert = oui;
      trierForages();
      ab.visible = !oui || s.coupe !== 0;
      // Au bord du bloc, la face serait dans le plan du flanc : les deux scintillent.
      const coupee = oui && s.coupe > c.e0;
      face.visible = coupee;
      trait.visible = altitudes.visible = oui;
      [matSol, matFlanc].forEach(function (m) { m.clippingPlanes = coupee ? [plan] : null; m.needsUpdate = true; });
      redessiner();
    }
    function photo(image) {
      if (matSol.map) matSol.map.dispose();
      matSol.map = null;
      if (image) {
        const x = matSol.map = new THREE.CanvasTexture(image);
        x.colorSpace = THREE.SRGBColorSpace;
        x.anisotropy = Math.min(8, rd.capabilities.getMaxAnisotropy());
      }
      matSol.color = image ? new THREE.Color(0xffffff) : teinte(t.relief);
      matSol.needsUpdate = true;
      redessiner();
    }
    function poserFil(x) {
      fil.visible = !!x;
      if (x) {
        jeter(fil, new THREE.BufferGeometry().setFromPoints([x.z0, x.z1].map(function (z) { return new THREE.Vector3(x.d, z - o.base, -x.e); })));
        fil.computeLineDistances();
      }
      redessiner();
    }

    // ── Caméra ──────────
    function placerCamera() {
      const h = s.cible, r = s.distVue = s.dist, sp = Math.sin(s.penche);
      cam.position.set(h.x + r * sp * Math.sin(s.tour), h.y * s.k + r * Math.cos(s.penche), h.z + r * sp * Math.cos(s.tour));
      cam.near = Math.max(0.5, r / 200); cam.far = r + 6 * cote;
      cam.lookAt(h.x, h.y * s.k, h.z);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
    }
    // Ce que le cadre doit contenir : le terrain gardé (surface relevée de loin en loin, bas du bloc) et le réseau, des deux côtés de la coupe.
    function _aCadrer() {
      const l = [], e0 = s.ouvert ? Math.min(s.coupe, c.e1) : c.e0, N = 12, poser = function (d, e, y) { l.push(new THREE.Vector3(d, y * s.k, -e)); };
      for (let i = 0; i <= N; i++) {
        for (let j = 0; j <= N; j++) {
          const d = c.d0 + large * i / N, e = e0 + (c.e1 - e0) * j / N, z = K.solA(G, d, e);
          if (z !== null) poser(d, e, z - o.base);
          if (i % N === 0 && j % N === 0) poser(d, e, 0);
        }
      }
      o.niveaux.forEach(function (x) {
        const garder = function (p) { p.forEach(function (q) { if (q[1] < e0) poser(q[0], q[1], x.zPlafond - o.base); }); };
        x.pieces.forEach(garder);
        x.objets.forEach(function (q) { q.anneaux.forEach(garder); });
      });
      return l;
    }
    // La vue du départ : aussi près que possible, marges gardées pour les étiquettes (haut) et la réserve (bas).
    function recadrer() {
      taille();
      s.tour = DEPART.tour; s.penche = DEPART.penche;
      const l = _aCadrer(), px = cv.clientHeight || 600, haut = 1 - 2 * Math.min(0.12, 34 / px), bas = -1 + 2 * Math.min(0.2, 52 / px), demi = 0.95, v = new THREE.Vector3();
      // Le point visé reste à hauteur du réseau : s'approcher mène aux galeries, pas au vide dessous.
      const si = Math.sin(s.tour), co = Math.cos(s.tour);
      s.cible.set((c.d0 + c.d1) / 2, Math.max.apply(null, o.niveaux.map(function (n) { return n.zPlafond; })) - o.base, -(Math.min(s.coupe, c.e1) + c.e1) / 2);
      s.dist = cote * 4;
      // Le point visé et la distance se corrigent l'un l'autre : quelques tours suffisent.
      for (let tour = 0; tour < 16; tour++) {
        placerCamera();
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        l.forEach(function (p) { v.copy(p).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); });
        const t0 = Math.tan(CHAMP / 2 * Math.PI / 180) * s.dist, dx = (x0 + x1) / 2 * t0 * cam.aspect, dy = ((y0 + y1) / 2 - (haut + bas) / 2) * t0 / Math.cos(s.penche);
        s.cible.x += co * dx - si * dy; s.cible.z -= si * dx + co * dy;
        s.dist = Math.max(20, s.dist * Math.max((x1 - x0) / (2 * demi), (y1 - y0) / (haut - bas)));
      }
      s.min = Math.min(s.dist / 3, Math.max(30, s.dist / 30)); s.max = s.dist * 2.5;
      redessiner();
    }

    // ── Image ──────────
    function taille() {
      const l = cv.clientWidth, h = cv.clientHeight, k = rd.getPixelRatio();
      if (!l || !h) return false;
      if (cv.width !== Math.floor(l * k) || cv.height !== Math.floor(h * k)) { rd.setSize(l, h, false); cam.aspect = l / h; }
      return true;
    }
    function redessiner() { if (!attendue && !fini) attendue = requestAnimationFrame(image); }
    const parMetre = function (dist) { return cv.clientHeight / (2 * Math.tan(CHAMP / 2 * Math.PI / 180) * dist); };     // px d'un mètre à cette distance
    function image() {
      attendue = 0;
      if (fini || s.perdue || !taille()) return;
      bloc.scale.y = s.k;
      plan.constant = -s.coupe;
      matSol.opacity = s.opacite; matSol.depthWrite = s.opacite > 0.97;
      matFlanc.opacity = Math.max(0.12, s.opacite * 0.8); matFace.opacity = 0.25 + s.opacite * 0.5;
      placerCamera();
      s.loin = LARGE_M * parMetre(s.distVue) < (triangles > DENSE ? 4 : 2);
      elargir.value = Math.max(0, (LARGE_MIN_PX / parMetre(s.distVue) - LARGE_M) / 2);
      niveaux.forEach(function (x) { x.geo.setDrawRange(0, s.loin ? x.dessus : x.tout); });
      contours.forEach(function (x) { x.visible = !s.loin; });     // de loin, le trait noircirait les petits piliers
      rd.render(scene, cam);
      s.images++;
      o.surImage();
    }
    function vers(d, e, z) {
      const v = new THREE.Vector3(d, (z - o.base) * s.k, -e).project(cam);
      return v.z > 1 ? null : { x: (v.x + 1) / 2 * cv.clientWidth, y: (1 - v.y) / 2 * cv.clientHeight };
    }

    // ── Toucher ──────────
    // Les niveaux sont plats : le rayon du doigt coupe leur plan en un point, sans parcourir de triangles.
    function toucher(x, y) {
      const v = new THREE.Vector3(x / cv.clientWidth * 2 - 1, 1 - y / cv.clientHeight * 2, 0.5).unproject(cam).sub(cam.position).normalize(), p = cam.position, l = [];
      o.niveaux.forEach(function (n, i) {
        [n.zPlafond, (n.zPlafond + n.zSol) / 2, n.zSol].forEach(function (z) {
          const r = ((z - o.base) * s.k - p.y) / v.y;
          if (!(r > 0) || r > cam.far) return;
          const d = p.x + v.x * r, e = -(p.z + v.z * r), m = parMetre(r), pres = K.toucherGalerie(n.pieces, d, e, TOUCHER_PX / m);
          if (pres !== null) l.push({ px: pres * m, r: r, quoi: { niveau: i, d: d, e: e } });
          // Un pilier passe avant la galerie qu'il coupe, une structure avant la zone qui la porte.
          n.objets.forEach(function (q, j) {
            if (z > n.zSol + q.haut * (n.zPlafond - n.zSol) + 0.01 || !q.anneaux.some(function (a) { return K.dansAnneau(a, d, e); })) return;
            l.push({ px: 0, r: r - (q.genre === "structures" ? 0.02 : 0.01), quoi: { niveau: i, d: d, e: e, objet: j } });
          });
        });
      });
      colonnes.forEach(function (q) {
        if (!q.montre) return;
        const z = q.f.tete, r = new THREE.Vector3(q.f.d, (z - o.base) * s.k, -q.f.e).distanceTo(p), demi = rayon * parMetre(r);
        (q.l.length ? q.l : [{ a: 0, b: 0, i: null }]).forEach(function (x0) {
          const a = vers(q.f.d, q.f.e, z - x0.a), b = vers(q.f.d, q.f.e, z - x0.b);
          if (!a || !b) return;
          const ux = b.x - a.x, uy = b.y - a.y, k = Math.max(0, Math.min(1, ((x - a.x) * ux + (y - a.y) * uy) / (ux * ux + uy * uy || 1)));
          const px = Math.max(0, Math.hypot(a.x + k * ux - x, a.y + k * uy - y) - demi);
          if (px <= TOUCHER_PX) l.push({ px: px, r: r, quoi: { forage: q.f, i: x0.i } });
        });
      });
      // Touché en plein d'abord, le plus proche de l'œil ; sinon le moins loin du doigt.
      l.sort(function (a, b) { return a.px < 1 && b.px < 1 ? a.r - b.r : a.px - b.px; });
      return l.length ? l[0].quoi : null;
    }

    // ── Gestes ──────────
    const doigts = new Map(), ecoutes = [];
    let ecart = null, bouge = 0;
    const sur = function (n, f, opt) { cv.addEventListener(n, f, opt); ecoutes.push([n, f, opt]); };
    const zoomer = function (k) { s.dist = Math.max(s.min, Math.min(s.max, s.dist * k)); redessiner(); };
    const tourner = function (dx, dy) { s.tour -= dx * TOURNER; s.penche = Math.max(PENCHE_MIN, Math.min(PENCHE_MAX, s.penche - dy * PENCHER)); redessiner(); };
    const deplacer = function (dx, dy) {
      const k = 1 / parMetre(s.distVue), h = s.cible, si = Math.sin(s.tour), co = Math.cos(s.tour);
      h.x = Math.max(c.d0, Math.min(c.d1, h.x - (dx * co + dy * si) * k));
      h.z = Math.max(-c.e1, Math.min(-c.e0, h.z - (-dx * si + dy * co) * k));
      redessiner();
    };
    sur("pointerdown", function (e) {
      try { cv.setPointerCapture(e.pointerId); } catch (x) { /* doigt déjà levé */ }
      doigts.set(e.pointerId, [e.clientX, e.clientY]);
      ecart = null;
      if (doigts.size === 1) bouge = 0; else bouge = Infinity;       // deux doigts : jamais un toucher
    });
    sur("pointermove", function (e) {
      const p = doigts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1];
      doigts.set(e.pointerId, [e.clientX, e.clientY]);
      bouge += Math.abs(dx) + Math.abs(dy);
      if (doigts.size === 1 && !e.shiftKey) { tourner(dx, dy); return; }
      deplacer(dx / doigts.size, dy / doigts.size);
      const q = Array.from(doigts.values());
      if (q.length < 2) return;
      const l = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]);
      if (ecart && l) zoomer(ecart / l);
      ecart = l;
    });
    const lever = function (e) {
      if (!doigts.delete(e.pointerId)) return;
      ecart = null;
      if (e.type !== "pointerup" || bouge >= 7) return;
      const r = cv.getBoundingClientRect();
      o.surToucher(e.clientX - r.left, e.clientY - r.top);
    };
    sur("pointerup", lever);
    sur("pointercancel", lever);
    sur("wheel", function (e) { e.preventDefault(); zoomer(Math.exp(e.deltaY * 0.001)); }, { passive: false });
    sur("keydown", function (e) {
      const pas = { ArrowLeft: [-25, 0], ArrowRight: [25, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
      if (pas) { if (e.shiftKey) deplacer(-pas[0], -pas[1]); else tourner(pas[0], pas[1]); } else if (e.key === "+" || e.key === "=") zoomer(0.85);
      else if (e.key === "-") zoomer(1 / 0.85);
      else return;
      e.preventDefault();
    });
    // three.js reprend lui-même ses objets quand le contexte revient ; ici, seulement le dire et redessiner.
    sur("webglcontextlost", function (e) { e.preventDefault(); s.perdue = true; o.surPerte(true); });
    sur("webglcontextrestored", function () { s.perdue = false; o.surPerte(false); redessiner(); });

    function liberer() {
      if (fini) return;
      fini = true;
      if (attendue) cancelAnimationFrame(attendue);
      ecoutes.forEach(function (x) { cv.removeEventListener(x[0], x[1], x[2]); });
      bloc.traverse(function (m) {
        if (m.geometry) m.geometry.dispose();
        if (m.material) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); }
      });
      rd.dispose();
      rd.forceContextLoss();
      cv.width = cv.height = 0;
    }

    taille();
    coupe(0);
    recadrer();
    return {
      coupe: coupe, ouvrir: ouvrir, photo: photo, fil: poserFil, recadrer: recadrer, vers: vers, toucher: toucher, redessiner: redessiner, liberer: liberer,
      montre: function (f) { return colonnes.some(function (q) { return q.f === f && q.montre; }); },
      opacite: function (v) { s.opacite = v; redessiner(); },
      hauteurs: function (k) { s.k = k; redessiner(); },
      // Lecture pour l'écran et le harnais.
      etat: function () {
        return { coupe: s.coupe, ouvert: s.ouvert, opacite: s.opacite, k: s.k, tour: s.tour, penche: s.penche, dist: s.dist, images: s.images, loin: s.loin, perdue: s.perdue,
          photo: !!matSol.map, pasAltitudes: pasAltitudes, triangles: rd.info.render.triangles, geometries: rd.info.memory.geometries, textures: rd.info.memory.textures };
      }
    };
  }

  window.KtaBlocScene = { creer: creer };
})();
