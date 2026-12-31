/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dMiroir.js — effet `miroir` du rendu enrichi de la vue 3D (cran « Ultra » ; état : vue3dEnrichi.js) : l'image des
// parois et du ciel dans l'eau la plus proche, lue par l'eau enrichie (vue3dHumide.js > _enrichirEau) ; sans l'effet
// `eau`, rien. Caméra en miroir et plan de coupe oblique : d'après l'exemple Reflector de three.js (licence MIT).
// ⚠️ contrat (décision produit) : discret. Presque nul vu d'en haut, il monte en rasant ; brisé par les rides, nul à la rive ;
// au-delà de 100 % de lampe, il baisse (_douceur).
// ⚠️ contrat (décision batterie) : une passe réduite, faite seulement si une eau est à portée et dans l'image, et si la
// vue ou la scène a changé. L'eau animée, immobile devant elle, relit la même image.
// ⚠️ contrat : une seule hauteur d'eau par image, celle de la plus proche ; le reflet s'éteint quand une eau d'une autre
// hauteur est presque aussi près. Rien sous l'eau ni en vue d'en haut.
// 🩸 `isXRRenderTarget` : la cible garde les couleurs de l'écran. Sans lui, chaque matériau aurait un second programme, et
// three.js en changerait deux fois par image.
// Partie de la vue 3D : espace partagé et contrats en tête de vue3d.js · Doc : docs/architecture/vue3d.md § Miroir d'eau
// calme · Garde-fou : checkup-vue-3d.js § 75 (KTA_V3D_SEUL=miroir).

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { _eauxDuNiveau } = V;
  let _lampeEnVigueur;   // vue3dDeplacement.js
  V.aLier.push(function () { ({ _lampeEnVigueur } = V); });
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  // `part` : côté de la cible (part de l'écran, `max` px au plus) ; `loin` : le reflet s'éteint entre ces distances (m) ;
  // `ecart` : distance (m) d'une eau d'une autre hauteur sous laquelle il s'éteint ; `force` et `pente` : reflet en
  // rasant, et sa montée ; `coupe` : ce qui est à moins de … m sous l'eau n'est pas dessiné.
  const MIROIR = { part: 0.5, max: 900, loin: [10, 16], ecart: 1.5, force: 0.55, pente: 3, coupe: 0.01 };
  // Absents du reflet : l'eau elle-même et ce qui est dessiné pour l'interface.
  const CACHES = new Set(["eau", "rubans", "itineraire", "halo", "etape", "planSol", "planSolLoin", "cadre", "distTot", "survol",
    "masqueNiveau"]);

  function _allumerMiroir(q) {
    const cible = new THREE.WebGLRenderTarget(4, 4, { stencilBuffer: true, generateMipmaps: false });
    cible.isXRRenderTarget = true;
    cible.texture.colorSpace = _e.renderer.outputColorSpace;
    q.miroir = { cible: cible, cam: new THREE.PerspectiveCamera(), sig: "", passes: 0, triangles: 0, appels: 0, eaux: null, vus: null,
      uni: { ktaMiT: { value: cible.texture }, ktaMiM: { value: new THREE.Matrix4() }, ktaMiY: { value: 0 },
        ktaMiF: { value: 0 } } };
    _e.scene.onBeforeRender = _refleter;
  }

  function _eteindreMiroir(q) {
    if (!q.miroir) return;
    q.miroir.cible.dispose();
    q.miroir = null;
    if (_e.scene) delete _e.scene.onBeforeRender;
  }

  // Eaux du niveau, à plat : [{ ring, y, boite }] ; relues quand la scène change.
  function _eaux(o) {
    const e = _e;
    if (o.eaux && o.vus === e.vus && o.hauteur === e.hauteur) return o.eaux;
    o.vus = e.vus; o.hauteur = e.hauteur; o.eaux = [];
    _eauxDuNiveau().forEach(function (w) {
      const hauts = typeof w.y === "function" ? w.ring.map(function (p) { return w.y(p[0], p[1]); }) : [w.y], y = hauts[0];
      if (hauts.some(function (v) { return !(Math.abs(v - y) < 0.005); })) return;
      const b = new THREE.Box3();
      w.ring.forEach(function (p) { b.expandByPoint(new THREE.Vector3(p[0], y, p[1])); });
      o.eaux.push({ ring: w.ring, y: y, boite: b });
    });
    return o.eaux;
  }

  // Distance (m) à plat d'un point à un contour fermé, 0 dedans.
  function _distanceEau(r, x, z) {
    let dedans = false, d = Infinity;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const ax = r[j][0], az = r[j][1], bx = r[i][0], bz = r[i][1], dx = bx - ax, dz = bz - az;
      if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) dedans = !dedans;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      d = Math.min(d, Math.hypot(x - ax - t * dx, z - az - t * dz));
    }
    return dedans ? 0 : d;
  }

  // L'eau à refléter → { y, f } (f : force restante, 0 à 1), ou null.
  function _eauVue(o, camera) {
    const e = _e, P = camera.position;
    if (e.vue === "plongee" || e.sousEau || !e.vus) return null;
    const champ = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let a = null, autre = Infinity;
    const l = _eaux(o).filter(function (w) { return P.y > w.y + 0.1 && champ.intersectsBox(w.boite); })
      .map(function (w) { return { y: w.y, d: _distanceEau(w.ring, P.x, P.z) }; });
    l.forEach(function (w) { if (!a || w.d < a.d) a = w; });
    if (!a || a.d > MIROIR.loin[1]) return null;
    l.forEach(function (w) { if (Math.abs(w.y - a.y) > 0.01) autre = Math.min(autre, w.d); });
    const f = Math.min(1, (MIROIR.loin[1] - a.d) / (MIROIR.loin[1] - MIROIR.loin[0])) *
      Math.max(0, Math.min(1, (autre - a.d) / MIROIR.ecart));
    return f > 0.01 ? { y: a.y, f: f } : null;
  }

  // Part de la force gardée : 1 jusqu'à 100 % de lampe, puis l'inverse de son carré. Les parois s'éclaircissent avec la
  // lampe : sans cela, dans un couloir inondé à 300 %, leur reflet couvre l'eau de bandes claires.
  function _douceur() {
    return Math.pow(Math.max(1, _lampeEnVigueur().intensite / 100), -2);
  }

  // Ce que l'image du miroir montre, en un nombre : volumes venus, partis ou redessinés, lampe.
  function _empreinte() {
    let h = 7;
    _e.scene.traverseVisible(function (x) {
      if (x.isMesh) h = (h * 31 + x.geometry.id + (x.geometry.drawRange.count % 1e6) + x.material.id) | 0;
    });
    const l = _e.lampe;
    return h + "," + [l.intensity, l.angle, l.distance, l.position.x, l.position.y, l.position.z]
      .map(function (v) { return v.toFixed(3); }).join();
  }

  // Appelée par three.js au début de chaque rendu de la scène, avant qu'il n'efface l'écran.
  function _refleter(renderer, scene, camera, cible) {
    const e = _e, o = e && e.enrichi && e.enrichi.miroir;
    if (!o || cible || camera !== e.camera) return;
    const w = _eauVue(o, camera), U = o.uni;
    U.ktaMiF.value = w ? MIROIR.force * w.f * _douceur() : 0;
    if (!w) return;
    U.ktaMiY.value = w.y;
    const T = renderer.getDrawingBufferSize(new THREE.Vector2());
    const k = Math.min(MIROIR.part, MIROIR.max / Math.max(T.x, T.y));
    const L = Math.max(1, Math.round(T.x * k)), H = Math.max(1, Math.round(T.y * k));
    const sig = [L, H, w.y, _empreinte()].concat(camera.matrixWorld.elements, camera.projectionMatrix.elements)
      .map(function (v) { return typeof v === "number" ? v.toFixed(4) : v; }).join();
    if (sig === o.sig) return;
    o.sig = sig;
    o.cible.setSize(L, H);
    _placerMiroir(o, camera, w.y);
    const caches = [];
    scene.traverse(function (x) {
      if (x.visible && (x.isSprite || x === e.equipe || CACHES.has(x.userData.famille))) { x.visible = false; caches.push(x); }
    });
    renderer.setRenderTarget(o.cible);
    renderer.render(scene, o.cam);
    renderer.setRenderTarget(null);
    caches.forEach(function (x) { x.visible = true; });
    o.passes++;
    o.triangles = renderer.info.render.triangles;
    o.appels = renderer.info.render.calls;
  }

  // Caméra en miroir du plan d'eau y = `h`, coupée au ras de l'eau (plan de coupe oblique : le fond du bassin et ce qui est
  // dessous n'entrent pas dans l'image), et la matrice qui mène un point de l'eau à cette image.
  function _placerMiroir(o, camera, h) {
    const m = o.cam, R = new THREE.Matrix4().extractRotation(camera.matrixWorld);
    const p = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const vise = new THREE.Vector3(0, 0, -1).applyMatrix4(R).add(p);
    m.up.set(0, 1, 0).applyMatrix4(R);
    m.up.y = -m.up.y;
    m.position.set(p.x, 2 * h - p.y, p.z);
    m.lookAt(vise.x, 2 * h - vise.y, vise.z);
    m.near = camera.near; m.far = camera.far;
    m.updateMatrixWorld();
    m.projectionMatrix.copy(camera.projectionMatrix);
    o.uni.ktaMiM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    const plan = new THREE.Plane(new THREE.Vector3(0, 1, 0), -h - MIROIR.coupe).applyMatrix4(m.matrixWorldInverse);
    const c = new THREE.Vector4(plan.normal.x, plan.normal.y, plan.normal.z, plan.constant), E = m.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(c.x) + E[8]) / E[0], (Math.sign(c.y) + E[9]) / E[5], -1, (1 + E[10]) / E[14]);
    c.multiplyScalar(2 / c.dot(q));
    E[2] = c.x; E[6] = c.y; E[10] = c.z + 1; E[14] = c.w;
    m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
  }

  const DECLARE = "uniform sampler2D ktaMiT;\nuniform mat4 ktaMiM;\nuniform float ktaMiY;\nuniform float ktaMiF;\n";

  // Lignes de l'eau enrichie : `k`, lumière ajoutée ; `c`, cosinus du regard sur l'eau ; `ktaG`, pente des rides.
  // 🩸 Pas de mipmaps : la lecture est sous condition, une dérivée y serait indéfinie.
  const LIGNES = "  if ( ktaMiF > 0.0 && abs( vKtaHuP.y - ktaMiY ) < 0.012 ) {\n" +
    "    vec4 q = ktaMiM * vec4( vKtaHuP, 1.0 );\n" +
    "    vec3 r = texture2D( ktaMiT, q.xy / q.w + ktaG * vec2( 0.12, 0.35 ) ).rgb;\n" +
    "    k += pow( r, vec3( 2.2 ) ) * vec3( 0.84, 0.95, 1.0 ) * ( ktaMiF * pow( 1.0 - c, " + MIROIR.pente.toFixed(1) + " ) );\n  }\n";

  // → { declare, lignes } du shader de l'eau, uniformes branchés ; vides sans l'effet.
  function _brancherMiroir(sh) {
    const o = _e.enrichi && _e.enrichi.miroir;
    if (!o) return { declare: "", lignes: "" };
    Object.assign(sh.uniforms, o.uni);
    return { declare: DECLARE, lignes: LIGNES };
  }

  // Relevé du checkup : passes faites, cible (px), force en vigueur, hauteur reflétée, triangles et appels de la passe.
  function _etatMiroir() {
    const o = _e.enrichi && _e.enrichi.miroir;
    return o ? { passes: o.passes, l: o.cible.width, h: o.cible.height, force: o.uni.ktaMiF.value, y: o.uni.ktaMiY.value,
      triangles: o.triangles, appels: o.appels } : null;
  }

  Object.assign(V, { _allumerMiroir, _brancherMiroir, _eteindreMiroir, _etatMiroir });
})();
