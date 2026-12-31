/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dOmbres.js — effet `ombres` du rendu enrichi de la vue 3D (cran « Ultra » ; état : vue3dEnrichi.js) : la lampe
// frontale quitte l'œil (OMBRES.places : au casque ou à la main) et les volumes portent leur ombre.
// ⚠️ contrat : la lampe n'est jamais DANS un mur, un volume de passage, le sol ni le ciel, et ne traverse pas la surface
// d'une eau : son écart à l'œil est borné par la distance à ce qui l'entoure (_ecarter), qui varie sans saut.
// ⚠️ contrat (décision batterie) : la carte d'ombre n'est refaite que si la lampe ou un volume a bougé (_suivreOmbres).
// ⚠️ contrat : le nombre de lumières à ombre entre dans les shaders de three.js ; il ne change qu'avec l'effet, jamais en
// route. Vue d'édition : lampe à sa place d'origine, ombre à 0, aucune passe.
// 🩸 La carte d'ombre dessine les faces arrière (FrontSide de three.js) : une paroi éclairée ne s'ombre pas elle-même.
// Une paroi de galerie, dessinée des deux côtés, garde la même règle (shadowSide).
// Partie de la vue 3D : espace partagé et contrats en tête de vue3d.js · Doc : docs/architecture/vue3d.md § Lampe écartée
// et ombres portées · Garde-fou : checkup-vue-3d.js § 73 (KTA_V3D_SEUL=ombres).

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { _paroisDans, _surfaceIci } = V;
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  // `places` : écart à l'œil (m : x à droite, y en haut, z derrière). `vise` : distance (m) où le faisceau recoupe l'axe
  // d'origine, celui du regard. `marge` : de la lampe à la paroi (m) ; `sol`, `ciel`, `eau` : de même. `carte` : côté de
  // la carte d'ombre (px) ; `portee` : volumes qui y sont dessinés (m).
  const OMBRES = { places: { casque: { x: 0, y: 0.12, z: -0.07 }, main: { x: 0.35, y: -0.45, z: -0.1 } }, vise: 5,
    marge: 0.15, sol: 0.35, ciel: 0.08, eau: 0.12, carte: 1024, force: 0.85, biais: -0.0006, normale: 0.02, flou: 1.6,
    pres: 0.06, portee: 20 };
  const ORIGINE = { y: 0.05, cible: [0, -0.3, -1] };   // vue3dTextures.js > _monterScene

  function _allumerOmbres(q) {
    const e = _e, l = e.lampe, s = l.shadow, m = e.renderer.shadowMap;
    m.enabled = true; m.autoUpdate = false; m.needsUpdate = true;
    l.castShadow = true;
    s.mapSize.set(OMBRES.carte, OMBRES.carte);
    s.bias = OMBRES.biais; s.normalBias = OMBRES.normale; s.radius = OMBRES.flou;
    s.camera.near = OMBRES.pres;
    s.intensity = OMBRES.force;
    q.portees = { sig: "", passes: 0, casters: 0, murs: null, place: [0, ORIGINE.y, 0], v: new THREE.Vector3(), gravats: null };
  }

  function _eteindreOmbres(q) {
    const e = _e, l = e.lampe, o = q.portees;
    if (!o) return;
    q.portees = null;
    l.castShadow = false;
    if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; }
    e.renderer.shadowMap.enabled = false;
    l.position.set(0, ORIGINE.y, 0);
    l.target.position.fromArray(ORIGINE.cible);
    if (o.gravats) o.gravats.dispose();
    e.scene.traverse(function (x) {
      if (!x.isMesh) return;
      x.castShadow = x.receiveShadow = false;
      if (x.customDepthMaterial) x.customDepthMaterial = undefined;
    });
  }

  // Distance (m) de la tête au mur, au volume de passage ou au flanc de masse le plus proche, `max` au plus.
  function _distanceMurs(o, T, max) {
    const e = _e, R = 2.2;
    if (!o.murs || o.murs.vus !== e.vus || Math.abs(T.x - o.murs.x) > 1 || Math.abs(T.z - o.murs.z) > 1) {
      const segs = _paroisDans(T.x - R, T.z - R, T.x + R, T.z + R, { zones: true });
      (e.masses || []).forEach(function (m) {
        if (!m.ring || m.ring.length < 3 || Math.abs(m.H || 0) < 0.7) return;
        m.ring.forEach(function (p, i) {
          const n = m.ring[(i + 1) % m.ring.length];
          if (Math.max(p[0], n[0]) > T.x - R && Math.min(p[0], n[0]) < T.x + R && Math.max(p[1], n[1]) > T.z - R &&
              Math.min(p[1], n[1]) < T.z + R) segs.push([p[0], p[1], n[0], n[1]]);
        });
      });
      o.murs = { vus: e.vus, x: T.x, z: T.z, segs: segs };
    }
    let d = max;
    o.murs.segs.forEach(function (s) {
      const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((T.x - s[0]) * dx + (T.z - s[1]) * dz) / l2));
      d = Math.min(d, Math.hypot(T.x - s[0] - t * dx, T.z - s[1] - t * dz));
    });
    (e.volPassages || []).forEach(function (v) {
      d = Math.min(d, Math.abs(Math.hypot(T.x - v.cx, T.z - v.cz) - v.r));
    });
    return d;
  }

  // Lampe à sa place, autour de la tête `T` : à l'écart voulu, raccourci près de ce qui l'entoure.
  function _ecarter(o, T) {
    const e = _e, P = OMBRES.places[_placeLampe()], long = Math.hypot(P.x, P.z);
    const libre = 1 - (e.ramper || 0);   // en rampant (chatière, ciel bas), la lampe revient à l'œil
    const k = libre * Math.min(1, Math.max(0, _distanceMurs(o, T, long + OMBRES.marge) - OMBRES.marge) / long);
    const sol = e.solTete || 0, vide = Number.isFinite(e.vide) ? sol + e.vide : Infinity;
    let y = P.y;
    if (y < 0) y = -Math.min(-y, Math.max(0, (T.y - sol - OMBRES.sol) * 0.55));
    else y = Math.max(0, Math.min(y, Math.min(e.hauteur, vide) - T.y - OMBRES.ciel));
    // Eau : la lampe reste du même côté de la surface que l'œil.
    const surface = _surfaceIci(T.x, T.z);
    if (surface !== null) {
      if (T.y >= surface) y = Math.max(y, -Math.max(0, T.y - surface - OMBRES.eau));
      else y = Math.min(y, Math.max(0, surface - T.y - OMBRES.eau));
    }
    y *= libre;
    // Repère du corps (cap seul) → repère de la tête (tangage compris) : l'écart ne tourne pas avec le regard levé.
    const z = P.z * k, c = Math.cos(e.tangage || 0), s = Math.sin(e.tangage || 0);
    e.lampe.position.set(P.x * k, y * c + z * s, z * c - y * s);
    const cible = ORIGINE.cible;
    e.lampe.target.position.set(0, ORIGINE.y + (cible[1] - ORIGINE.y) * OMBRES.vise, cible[2] * OMBRES.vise);
    o.place = [P.x * k, y, z];
  }

  function _placeLampe() {
    const q = _e.enrichi;
    return q && OMBRES.places[q.lampeA] ? q.lampeA : "main";
  }

  // Familles sans ombre portée : à plat, transparentes, ou dessinées pour l'interface.
  const PLATES = new Set(["sol", "plafond", "rubans", "itineraire", "eau", "trou", "ombreEnrichie", "dalleEntre", "voile",
    "masqueNiveau", "ciel", "halo", "etape", "planSol", "planSolLoin", "plaque", "cadre", "distTot", "survol",
    "boucheSol", "bouchePlafond"]);

  // Ce qui porte et ce qui reçoit une ombre dans `racine`. Rend un nombre qui change quand un volume vient, s'en va ou est
  // redessiné : sa géométrie est neuve.
  function _marquer(o, racine, T, voisin, h) {
    racine.children.forEach(function (x) {
      if (!x.visible) return;
      if (x.children.length) h = _marquer(o, x, T, voisin || x.userData.voisin !== undefined, h);
      if (!x.isMesh || !x.geometry || Array.isArray(x.material)) return;
      const m = x.material, lu = m.isMeshLambertMaterial || m.isMeshPhongMaterial;
      if (!lu) return;
      x.receiveShadow = true;
      const s = x.geometry.boundingSphere;
      const porte = !voisin && !m.transparent && m.colorWrite && m.depthWrite && !PLATES.has(x.userData.famille) && !!s &&
        o.v.copy(s.center).applyMatrix4(x.matrixWorld).distanceTo(T) - s.radius < OMBRES.portee;
      x.castShadow = porte;
      if (!porte) return;
      if (m.side === THREE.DoubleSide) m.shadowSide = THREE.BackSide;
      if (x.userData.famille === "gravats") {
        if (!x.customDepthMaterial) x.customDepthMaterial = _matGravats(o);
        h = (h * 31 + x.geometry.drawRange.count % 1e6) | 0;
      }
      o.casters++;
      h = (h * 31 + x.geometry.id) | 0;
    });
    return h;
  }

  // 🩸 De loin, une pierre s'enfonce dans le sol, au sommet, d'après l'œil (vue3dGravats.js > _materiau) : son ombre
  // suit le même calcul, sinon il en resterait l'ombre sans la pierre. Dans cette passe, cameraPosition est la lampe.
  function _matGravats(o) {
    if (o.gravats) return o.gravats;
    const mat = o.gravats = new THREE.MeshDepthMaterial();
    o.oeil = { value: new THREE.Vector3() };
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.ktaGrOeil = o.oeil;
      sh.vertexShader = sh.vertexShader.replace("#include <common>",
        "#include <common>\nattribute vec3 ktaGrA;\nuniform vec3 ktaGrOeil;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n" +
          "float ktaGrK = 1.0 - smoothstep( 0.6, 1.0, distance( ktaGrOeil, vec3( ktaGrA.x, 0.0, ktaGrA.y ) ) / ktaGrA.z );\n" +
          "transformed = mix( vec3( ktaGrA.x, -0.004, ktaGrA.y ), transformed, ktaGrK );");
    };
    mat.customProgramCacheKey = function () { return "kta-enrichi-gravats-ombre"; };
    return mat;
  }

  // Avant chaque image (vue3dEnrichi.js > _suivreEnrichi). La passe ne part que si la lampe ou un volume a changé.
  function _suivreOmbres() {
    const e = _e, o = e.enrichi && e.enrichi.portees;
    if (!o) return;
    const l = e.lampe, T = e.tete.position;
    if (e.vue === "plongee" || !(l.intensity > 0)) {
      if (l.shadow.intensity) {
        l.shadow.intensity = 0;
        l.position.set(0, ORIGINE.y, 0);
        l.target.position.fromArray(ORIGINE.cible);
        o.sig = "";
      }
      return;
    }
    l.shadow.intensity = OMBRES.force;
    _ecarter(o, T);
    o.casters = 0;
    const vifs = e.scene.children.filter(function (x) {
      return x !== e.equipe && x !== e.avatar && x !== e.camera && !(e.greffe && x === e.greffe.groupe);
    });
    const h = _marquer(o, { children: vifs }, T, false, 7);
    if (o.oeil) o.oeil.value.copy(e.camera.position);
    const sig = [T.x, T.y, T.z, e.cap, e.tangage, l.position.x, l.position.y, l.position.z, l.angle, l.distance]
      .map(function (v) { return (+v || 0).toFixed(4); }).join() + "|" + h;
    if (sig === o.sig) return;
    o.sig = sig;
    o.passes++;
    e.renderer.shadowMap.needsUpdate = true;
  }

  // Relevé du checkup : place de la lampe (m, repère du corps et du monde), passes faites, volumes qui portent une ombre.
  function _etatOmbres() {
    const e = _e, o = e.enrichi && e.enrichi.portees;
    if (!o) return null;
    const p = e.lampe.getWorldPosition(new THREE.Vector3());
    return { a: _placeLampe(), ecart: o.place.map(function (v) { return +v.toFixed(3); }), x: p.x, y: p.y, z: p.z, oeil: e.tete.position.toArray(),
      passes: o.passes, casters: o.casters, force: e.lampe.shadow.intensity,
      carte: e.lampe.shadow.map ? OMBRES.carte : 0 };
  }

  Object.assign(V, { _allumerOmbres, _eteindreOmbres, _etatOmbres, _suivreOmbres });
})();
