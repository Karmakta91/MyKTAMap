/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dAvance.js — matières de la vue 3D prêtes avant d'être rencontrées : shaders compilés en parallèle, textures
// peintes et envoyées pendant que l'on est arrêté, au lieu d'une image figée au premier pilier, à la première eau.
// ⚠️ contrat : aucun pixel n'en dépend. Une matière pas encore prête se fait à sa rencontre, comme sans ce fichier.
// ⚠️ contrat : une matière dont la texture se peint (20 à 130 ms) attend que l'on soit arrêté (REPOS_MS) ; les autres,
// quelques millisecondes, se préparent aussi en marchant.
// 🩸 Le programme d'un matériau dépend de l'éclairage de la scène : compiler avec la scène, jamais seul.
// 🩸 Compiler ne suffit pas : l'envoi des textures et l'état du pipeline (Metal) n'existent qu'au premier dessin. D'où
// un triangle réduit à un point, dessiné une fois, sous l'image courante.
// Partie de la vue 3D : espace partagé et contrats en tête de vue3d.js · Doc : docs/architecture/vue3d.md § Matières
// prêtes d'avance · Garde-fou : checkup-vue-3d.js § 70 (KTA_V3D_SEUL=avance).

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { _centreScene, _distTuile, _estMur, _matBlocage, _matCiel, _matClaveau, _matMurPierre, _matOuvrage, _matPorte,
    _matTole, _matZone, _matsEau, _matsPente, _matsTextures, _montre, _paroiTexturee, _penteDeLaZone, _textureDe,
    _traceEnCours } = V;
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  // Immobile depuis REPOS_MS avant la première matière, puis au moins PAS_MS entre deux ; un programme pas prêt après
  // ATTENTE_MS est posé quand même (extension absente ou carte lente : on attend, mais arrêté).
  const REPOS_MS = 400, PAS_MS = 150, ATTENTE_MS = 4000;

  // Ce dont les programmes de la scène dépendent : autre clé = tout à compiler de nouveau.
  function _cle() {
    const e = _e;
    return [e.rendu, e.qualite, e.textures === true, (e.enrichi && e.enrichi.cle) || "", e.reprises || 0].join("|");
  }

  // Matières du niveau : { cle, d (m, du centre de la scène à l'objet le plus proche), faire() → matériaux, peint
  // (une texture reste à peindre) }, la plus proche d'abord. ⚠️ contrat : les mêmes matériaux que ceux posés par
  // _construireTuile et _construireVolume.
  function _matieres() {
    const e = _e, tx = e.textures === true, c = _centreScene(), liste = new Map();
    const m = function (nom) { return function () { return [e.mats[nom]]; }; };
    const paroi = function () { _paroiTexturee(); return [e.mats.paroi]; };
    const pierre = tx && !e.texPierre;   // pierre des parois pas encore peinte
    let d = 0;
    const voir = function (cle, faire, peint) {
      const x = liste.get(cle);
      if (!x) liste.set(cle, { cle: cle, d: d, faire: faire, peint: !!peint }); else if (d < x.d) x.d = d;
    };
    const zone = function (cle) {
      if (tx) voir(cle, function () { return [_matZone(cle)]; }, true); else voir("opaque", m("opaque"));
    };
    const roche = function () {
      voir("roche", function () { _matsTextures(); return [e.mats.roche]; }, !e.mats.roche);
    };
    e.tuiles.forEach(function (t) {
      d = _distTuile(t, c.x, c.z);
      t.s.forEach(function (s) {
        if (s.type === "arc") {
          if (tx) voir("arc", function () { return paroi().concat(_matClaveau(), _matBlocage()); }, true);
          return;
        }
        const g = tx ? _textureDe(s.type) : null;
        if (g === "roche") roche();
        else if (g === "parpaing") voir(g, function () { _matsTextures(); return [e.mats.parpaing]; }, !e.mats.roche);
        else if (g) voir(g, function () { return [_matMurPierre()]; }, pierre);
        else if (_estMur(s.type)) voir("murs", m("murs"));
        else voir("opaque", m("opaque"));
      });
      t.z.forEach(function (z) {
        if (z.type === "masse-sol") {
          zone("remblais");
          voir("masse", function () { return [_matsPente().solMasse]; });
        } else if (_penteDeLaZone(z)) {
          voir("pente", function () { const p = _matsPente(); return paroi().concat(p.sol, p.plafond); }, pierre);
        } else if (z.type === "eau") {
          voir("eau", function () { const M = _matsEau(); return [M.fondEau, M.eauVive, e.mats.boucheSol]; });
        } else if (z.type === "remblais" || z.type === "effondrement") zone(z.type === "remblais" ? z.type : "eboulis");
        else if (z.type === "inaccessible") {
          voir("hachures", function () { return [e.mats.hachSol, e.mats.hachRideau]; });
        } else voir("opaque", m("opaque"));
      });
      if (t.g.length) voir("paroi", paroi, pierre);
    });
    (e.volPassages || []).forEach(function (v) {
      d = Math.max(0, Math.hypot(v.cx - c.x, v.cz - c.z) - v.r);
      voir("opaque", m("opaque"));
      if (v.passage) voir("cadre", function () { return [e.mats.lumineux, e.mats.boucheSol]; });
      if (v.ciel) voir("ciel", function () { return [_matCiel()]; });
      if (tx && v.vehicule) voir("tole", function () { return [_matTole()]; }, true);
      if (tx && v.chatiere) roche();
      if (v.comble && tx) zone("remblais");
      if (!v.vehicule && !v.chatiere && !v.surParoi && !v.outil) voir("paroi", paroi, pierre);
      if (!tx) return;
      if (_montre("ouvrages")) {
        if (v.porte) voir("planches", function () { return [_matOuvrage("planches")]; }, true);
        if (v.porte || v.outil || v.grille || v.echelons || v.margelle || v.forme === "escalier" || v.forme === "portail") {
          voir("metal", function () { return [_matOuvrage("metal")]; }, true);
        }
      } else if (v.porte) voir("porte", function () { return [_matPorte()]; }, true);
    });
    return Array.from(liste.values()).sort(function (a, b) { return a.d - b.d; });
  }

  function _programmePret(mat) {
    const p = _e.renderer.properties.get(mat).currentProgram;
    return !p || p.isReady();
  }

  // Déjà dessiné avec cette clé (matière en vue à l'ouverture) : son programme a servi.
  function _dejaVu(mats) {
    return mats.every(function (m) {
      const p = m && _e.renderer.properties.get(m);
      return !!p && !!p.currentProgram && p.__version === m.version;
    });
  }

  function _geometrie(A) {
    if (A.geo) return A.geo;
    const g = A.geo = new THREE.BufferGeometry(), zero = new THREE.BufferAttribute(new Float32Array(9), 3);
    g.setAttribute("position", zero);
    g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array([0, 127, 0, 0, 127, 0, 0, 127, 0]), 3, true));
    g.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(9), 3, true));
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(6), 2));
    return g;
  }

  function _point(A, mat) {
    const me = new THREE.Mesh(_geometrie(A), mat);
    me.frustumCulled = false;
    me.raycast = function () { /* jamais visé */ };
    return me;
  }

  // Avant le rendu : scène neuve (ouverture, cran, rendu, contexte repris), tous ses programmes partent ensemble, la
  // carte graphique les compile en parallèle au lieu d'attendre la fin de chacun. Puis les points des matières prêtes,
  // le temps de ce rendu (_apresRendu).
  function _avantRendu() {
    const e = _e, A = e.avance || (e.avance = { cle: null, tuiles: null, reste: [], cours: [], poses: [], faites: 0,
      temps: {}, compilees: 0, place: "", depuis: 0, dernier: 0, geo: null });
    const cle = _cle();
    if (A.cle !== cle) {
      // Contexte repris : la géométrie est celle de l'ancien, jamais libérée sur le neuf.
      if (A.geo && A.reprises === e.reprises) A.geo.dispose();
      A.cle = cle; A.reprises = e.reprises; A.geo = null; A.tuiles = null; A.reste = []; A.cours = [];
      e.renderer.compile(e.scene, e.camera);
      A.compilees++;
    }
    A.cours = A.cours.filter(function (x) {
      if (!x.pret) return true;
      x.mats.forEach(function (m) { const p = _point(A, m); A.poses.push(p); e.scene.add(p); });
      A.faites++;
      return false;
    });
  }

  function _apresRendu() {
    const A = _e.avance;
    if (!A || !A.poses.length) return;
    A.poses.forEach(function (p) { _e.scene.remove(p); });
    A.poses = [];
  }

  function _auRepos(A, ts) {
    const e = _e, k = e.touches, place = [e.pos.x, e.pos.y, e.cap, e.tangage, e.recul, e.inclinaison].join();
    if (place !== A.place) { A.place = place; A.depuis = ts; return false; }
    if (k.av || k.ar || k.tg || k.td || k.ga || k.dr || (e.stick && e.stick.m > 0) || e.geste || e.chute || e.greffe ||
        e.survol || e.tuilesReste || e.voisinsReste || e.maconReste || _traceEnCours()) { A.depuis = ts; return false; }
    return ts - A.depuis >= REPOS_MS;
  }

  // Une étape, à chaque image et à chaque ronde (vue3d.js > _imageCorps) : la matière suivante, faite et compilée, ou
  // celle qui est prête, à dessiner une fois.
  function _preparer(ts) {
    const e = _e, A = e.avance;
    if (!A || e.sansAvance || e.perdu || !e.tuiles || A.cle !== _cle()) return;
    const repos = _auRepos(A, ts);
    if (e.geste || ts - A.dernier < PAS_MS) return;
    if (A.tuiles !== e.tuiles) { A.tuiles = e.tuiles; A.reste = _matieres(); }
    if (!A.reste.length && !A.cours.length) {
      if (A.geo) { A.geo.dispose(); A.geo = null; }
      return;
    }
    A.dernier = ts;
    A.cours.forEach(function (x) {
      if (!x.pret && (x.mats.every(_programmePret) || ts - x.depuis > ATTENTE_MS)) { x.pret = true; e.sale = true; }
    });
    for (let i = 0; i < A.reste.length;) {
      if (A.reste[i].peint && !repos) { i++; continue; }
      const t0 = performance.now(), x = A.reste.splice(i, 1)[0], mats = x.faire();
      if (_dejaVu(mats)) continue;
      const g = new THREE.Group();
      mats.forEach(function (m) { g.add(_point(A, m)); });
      e.renderer.compile(g, e.camera, e.scene);
      A.cours.push({ cle: x.cle, mats: mats, depuis: ts, pret: false });
      A.temps[x.cle] = +(performance.now() - t0).toFixed(1);
      break;
    }
  }

  // Relevé du checkup (etat().avance) : matières prêtes d'avance, encore à faire, ms de chacune.
  function _etatAvance() {
    const A = _e.avance;
    return A ? { faites: A.faites, reste: A.reste.length + A.cours.length, liste: A.tuiles === _e.tuiles,
      compilees: A.compilees, temps: Object.assign({}, A.temps),
      programmes: (_e.renderer.info.programs || []).length } : null;
  }

  Object.assign(V, { _apresRendu, _avantRendu, _etatAvance, _preparer });
})();
