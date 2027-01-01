/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dEnrichi.js — crans « Élevé » et « Ultra » de la qualité graphique de la vue 3D (config.js > getVue3DQualite),
// avec les textures HD : le rendu enrichi. Ses effets : occlusion précalculée (pied et tête des parois, ombre au sol et au
// plafond le long des structures), textures sans répétition visible (taches, bas de murs humides), lampe (point chaud,
// bord doux, lumière renvoyée), parois irrégulières des piliers et des fronts, maçonneries (vue3dMacon.js), eau et
// roche mouillée (vue3dHumide.js), roche des piliers et des fronts redessinée (vue3dRoche.js), effondrement et remblai, sol,
// ciel (vue3dMatieres.js), métal et bois (vue3dOuvrages.js), gravats au pied des parois (vue3dGravats.js).
// ⚠️ contrat (décision produit) : les trois rendus ; en Galerie, un tube a l'aspect de celui du Mixte au même cran. À un
// autre cran, rien d'ici n'existe : ni maillage, ni lumière, ni texture, ni ligne de shader (clé de programme vide).
// ⚠️ contrat : tout est dessin. Collisions, itinéraire et mesures lisent les données du plan ; une paroi irrégulière
// se creuse vers l'intérieur de la roche seulement, la caméra n'y entre donc jamais.
// Partie de la vue 3D : espace partagé et contrats en tête de vue3d.js · Doc : docs/architecture/vue3d.md § Rendu
// enrichi · Garde-fou : checkup-vue-3d.js § 62 (KTA_V3D_SEUL=rendu-enrichi).

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { BRISE, OMBRE_CONTACT, ORDRE_SOL, _aleaGraine, _anneau, _centreScene, _champBoucle, _dessus, _epaisseurLigne,
    _estLigne, _fondPied, _habillerDus, _origineMotif, _pansFace, _pavesLigne, _rayonScene, _recompilerTous,
    _refaireTuiles } = V;
  // Défini dans un fichier chargé après celui-ci : lié à la fin du chargement (V.aLier).
  let _lampeGreffe = V._lampeGreffe;
  let ARC;   // vue3dObjets.js
  let _etatMacon;   // vue3dMacon.js
  V.aLier.push(function () { ({ ARC, _etatMacon } = V); });
  let _libererHumide, _mouiller, _remplir, _suivreHumide;   // vue3dHumide.js
  let _enrichirRoche, _etatRoche, _libererGrain, _libererRoche, _suivreRoche;   // vue3dRoche.js
  let _enrichirSurface, _enrichirTas, _etatMatieres, _libererMatieres, _suivrePassage;   // vue3dMatieres.js
  V.aLier.push(function () { ({ _enrichirRoche, _enrichirSurface, _enrichirTas, _etatMatieres, _etatRoche, _lampeGreffe,
    _libererGrain, _libererHumide, _libererMatieres, _libererRoche, _mouiller, _remplir, _suivreHumide, _suivrePassage,
    _suivreRoche } = V); });
  let _etatOuvrages, _libererOuvrages;   // vue3dOuvrages.js
  V.aLier.push(function () { ({ _etatOuvrages, _libererOuvrages } = V); });
  let _etatGravats, _gererGravats, _libererGravats, _majGravats;   // vue3dGravats.js
  V.aLier.push(function () { ({ _etatGravats, _gererGravats, _libererGravats, _majGravats } = V); });
  let _allumerMiroir, _etatMiroir, _eteindreMiroir;   // vue3dMiroir.js
  V.aLier.push(function () { ({ _allumerMiroir, _etatMiroir, _eteindreMiroir } = V); });
  let _etatCalcite, _libererCalcite;   // vue3dCalcite.js
  V.aLier.push(function () { ({ _etatCalcite, _libererCalcite } = V); });
  let _allumerOmbres, _eteindreOmbres, _etatOmbres, _suivreOmbres;   // vue3dOmbres.js
  V.aLier.push(function () { ({ _allumerOmbres, _eteindreOmbres, _etatOmbres, _suivreOmbres } = V); });
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  // Parois irrégulières (m) : creux de 0 à `creux`, mailles de `maille` (élargies au-delà de `triangles` par contour),
  // `epaisseur` : part de l'épaisseur de roche qu'un creux peut prendre au plus (pilier mince), `bord` : hauteur sur
  // laquelle le creux s'éteint au sol et au plafond, `ancre` : distance sur laquelle il s'éteint près de ce qui touche
  // la paroi, `sombre` : assombrissement au fond du plus grand creux.
  const PAROI = { creux: 0.1, maille: 0.4, triangles: 6000, epaisseur: 0.3, bord: 0.28, ancre: 0.45, sombre: 0.22,
    rentre: 0.025, sort: 0.01 };
  // Ombre au sol et au plafond : carrés de `cote` m, `px` texels, portée `portee` m, force au contact, rayon tenu à
  // hauteur d'yeux et vu d'en haut (m ; plus loin, l'ombre ne se voit plus). Peu de carrés : chacun se dessine à part.
  const OMBRE = { cote: 32, px: 256, portee: 0.6, sol: 0.62, plafond: 0.55, rayon: 24, rayonHaut: 64, parImage: 1 };
  // Lampe : facteur d'intensité (la carte du faisceau retire de la lumière hors du point chaud), pénombre ajoutée,
  // lumière renvoyée (part de la lampe, portée m, distance m au plus).
  const LUMIERE = { carte: 256, force: 1.5, penombre: 0.15, renvoi: 0.075, renvoiPortee: 7, renvoiMax: 6 };
  const EFFETS = ["occlusion", "textures", "lampe", "parois", "macon", "eau", "mouille", "roche", "eboulis", "sol",
    "ciel", "ouvrages", "gravats", "calcite", "ombres", "miroir"];
  const ULTRA = ["ombres", "miroir"];   // effets du seul cran « Ultra » : les plus lourds
  const TACHES = ["occlusion", "textures", "eau", "mouille", "roche", "eboulis", "sol", "ciel", "calcite"];   // lisent le bruit

  // ── État ──────────────────────────────────────────────────────────────────────────────────────────────

  // e.enrichi = { effets (chacun coupable : checkup, comparaisons), actif, et ses ressources tant qu'il l'est }.
  function _enrichi() {
    const e = _e;
    if (!e.enrichi) {
      e.enrichi = { effets: {}, actif: false, cle: "" };
      EFFETS.forEach(function (k) { e.enrichi.effets[k] = true; });
    }
    return e.enrichi;
  }

  function _a(cle, effet) { return cle.split("+").indexOf(effet) >= 0; }

  function _montre(effet) {
    const q = _e && _e.enrichi;
    return !!q && _a(q.cle, effet);
  }

  // Modèle des tubes dessinés (js/galerieEmprise.js) : rendus Galerie et Mixte ; null en Structures.
  function _tubes() { return _e.galerie || _e.mixte || null; }

  // Sol et ciel du niveau actif dessinés. En Galerie, ce sont ceux des pièces (_construireTuileGalerie) : les deux plans
  // d'un seul tenant sont cachés et ne disent rien.
  function _planchersVus() {
    const e = _e;
    return e.galerie ? { sol: true, plafond: e.vue !== "plongee" } : { sol: e.sol.visible, plafond: e.plafond.visible };
  }

  // Met l'état en accord avec le cran de qualité et le rendu. ⚠️ contrat : appelée avant toute construction de
  // tuiles (_appliquerRendu, _refaireTuiles) ; elle ne refait pas les tuiles elle-même (_apresEnrichi).
  function _majEnrichi() {
    const e = _e;
    if (!e || !e.mats) return;
    const q = _enrichi(), ultra = e.qualite === "ultra";
    const actif = (ultra || e.qualite === "eleve") && !!e.rendu;
    const cle = actif ? EFFETS.filter(function (k) {
      return q.effets[k] && (ultra || ULTRA.indexOf(k) < 0);
    }).join("+") : "", avant = q.cle;
    const change = function (k) { return _a(avant, k) !== _a(cle, k); };
    q.actif = actif; q.cle = cle;
    if (cle !== avant) {
      if (change("miroir")) { if (_a(cle, "miroir")) _allumerMiroir(q); else _eteindreMiroir(q); }
      if (TACHES.some(change) || change("miroir")) _recompilerEnrichis();
      if (change("lampe")) { if (_a(cle, "lampe")) _allumer(q); else _eteindre(q); }
      if (change("ombres")) { if (_a(cle, "ombres")) _allumerOmbres(q); else _eteindreOmbres(q); }
      if (!_a(cle, "occlusion")) _libererOmbres(q);
      if (!_a(cle, "eau") && !_a(cle, "mouille")) _libererHumide(q);
      _habillerDus();
      if (!_a(cle, "ouvrages")) _libererOuvrages(q);
      if (!_a(cle, "gravats")) _libererGravats(q);
      if (!_a(cle, "roche")) _libererRoche(q);
      if (!_a(cle, "roche") || !_a(cle, "calcite")) _libererCalcite(q);
      // Un effet s'allume : les cartes peintes sont rendues ; celles encore lues remontent d'elles-mêmes à l'image
      // suivante, les autres (sol, ciel, tas et roche redessinés, grain HD) ne restent pas en mémoire.
      if (EFFETS.some(function (k) { return !_a(avant, k) && _a(cle, k); })) {
        e.texStructures.concat(e.texGrain || []).forEach(function (t) { t.dispose(); });
      }
      _libererMatieres(q);
      _libererGrain(q);
      if (q.humide) q.humide.vus = null;   // carte refaite : l'effet `eau` seul y mesure les parois
      if (q.bruit && !TACHES.some(function (k) { return _a(cle, k); })) {
        q.bruit.dispose(); q.bruit = null;
      }
      e.sale = true;
    }
  }

  // Matériaux qui portent un shader enrichi (_enrichirShader ; vue3dHumide.js > _enrichirEau).
  function _recompilerEnrichis() {
    const m = _e.mats, p = _e.matsPente || {};
    _recompilerTous([m.sol, m.plafond, m.solGalerie, m.plafondGalerie, m.roche, m.parpaing, m.murPierre, m.paroi,
      m.eauVive, m.fondEau, m.transp, m.eauGalerie, m.eboulis, m.remblais, p.sol, p.solMasse, p.plafond]);
  }

  // Tout libéré : fermeture de la vue, ou scène refaite après une perte du contexte (_monterScene).
  function _demonterEnrichi() {
    const e = _e, q = e && e.enrichi;
    if (!q) return;
    _libererOmbres(q);
    _eteindreOmbres(q);
    _eteindreMiroir(q);
    _eteindre(q);
    _libererHumide(q);
    _libererRoche(q);
    _libererCalcite(q);
    _libererOuvrages(q);
    _libererGravats(q);
    q.cle = "";
    _libererMatieres(q);
    _libererGrain(q);
    if (q.bruit) q.bruit.dispose();
    e.enrichi = null;
  }

  // Effets un à un (checkup, planches de comparaison), jamais retenus : { occlusion, textures, lampe, parois, macon,
  // eau, mouille, roche, eboulis, sol, ciel, ouvrages, gravats, calcite, ombres, miroir }.
  function _reglerEnrichi(effets) {
    const e = _e;
    if (!e || !e.mats) return null;
    const q = _enrichi();
    EFFETS.forEach(function (k) { if (effets && typeof effets[k] === "boolean") q.effets[k] = effets[k]; });
    _apresEnrichi();
    return Object.assign({}, q.effets);
  }

  // Après un changement d'effet ou de cran : tuiles refaites seulement si les parois irrégulières, la roche redessinée
  // (coordonnées de texture d'un seul tenant) ou les ouvrages viennent ou s'en vont, ou si `tuiles` l'exige. Rend true
  // si elles l'ont été.
  function _apresEnrichi(tuiles) {
    const e = _e, avant = _enrichi().cle;
    _majEnrichi();
    const refaire = !!e.tuiles && (tuiles === true || ["parois", "macon", "roche", "ouvrages"].some(function (k) {
      return _montre(k) !== _a(avant, k);
    }));
    if (refaire) _refaireTuiles();
    _gererOmbres(true);
    _gererGravats(true);
    e.sale = true;
    return refaire;
  }

  // `gravats` : liste des pierres comprise (_etatGravats).
  function _etatEnrichi(gravats) {
    const e = _e, q = e.enrichi;
    if (!q) return { actif: false, programmes: 0 };
    const programmes = (e.renderer.info.programs || []).map(function (p) {
      return (/kta-enrichi[-a-z]*/.exec(p.cacheKey) || [""])[0];
    }).filter(Boolean);
    let ombres = 0;
    if (q.ombres) q.ombres.cases.forEach(function (c) { if (c) ombres++; });
    return { actif: q.actif, effets: Object.assign({}, q.effets), cle: q.cle, portees: _etatOmbres(), miroir: _etatMiroir(), ombres: ombres, lampe: !!q.lampe,
      parois: e.paroisIrregulieres || 0, triangles: e.trianglesIrreguliers || 0,
      macon: _etatMacon(),
      msOmbres: +(q.msOmbres || 0).toFixed(1),
      humide: q.humide ? { faites: q.humide.faites, ms: +q.humide.ms.toFixed(1) } : null,
      roche: _etatRoche(), calcite: _etatCalcite(), matieres: _etatMatieres(), ouvrages: _etatOuvrages(),
      gravats: _etatGravats(gravats),
      programmes: programmes.length,
      programmesRoche: programmes.filter(function (k) { return /kta-enrichi-roche(-voisin|[-a-z]*-r)\b/.test(k); }) };
  }

  // ── Parois de la scène ────────────────────────────────────────────────────────────────────────────────

  // Structures en ligne (murs, fronts, arcs) et contours des zones en volume du niveau actif, par cases de la grille
  // des volumes fermés (vue3dObjets.js > _grilleVolumes) ; leurs contours sont calculés au premier besoin.
  // 🩸 Jamais l'index de toutes les faces du niveau : sur un plan dense, il coûtait plus que tout le reste.
  function _lignesScene() {
    const e = _e, q = e.enrichi;
    if (q.lignes && q.lignes.vus === e.vus) return q.lignes;
    const c = e.volumes ? e.volumes.c : 8, cases = new Map();
    const poser = function (o, ligne) {
      if (!Array.isArray(o.points)) return;
      const x = { o: o, ligne: ligne, rings: null };
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      o.points.forEach(function (p) {
        x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.y); z1 = Math.max(z1, p.y);
      });
      const m = ligne ? 1 : 0;   // un pavé déborde de ses sommets
      for (let gx = Math.floor((x0 / e.sc - m) / c); gx <= Math.floor((x1 / e.sc + m) / c); gx++) {
        for (let gz = Math.floor((z0 / e.sc - m) / c); gz <= Math.floor((z1 / e.sc + m) / c); gz++) {
          const k = gx + "," + gz, l = cases.get(k);
          if (l) l.push(x); else cases.set(k, [x]);
        }
      }
    };
    e.vus.structures.forEach(function (s) { if (s.type === "arc" || _estLigne(s.type)) poser(s, true); });
    // Galerie : aucune structure dans e.vus, mais ses tuiles dessinent les arcs.
    if (e.galerie) e.tuiles.forEach(function (t) { t.s.forEach(function (s) { poser(s, true); }); });
    e.vus.zones.forEach(function (z) { if (z.type !== "eau" && z.type !== "inaccessible") poser(z, false); });
    return (q.lignes = { vus: e.vus, c: c, cases: cases });
  }

  function _contoursDe(x) {
    const e = _e, s = x.o;
    if (x.rings) return x.rings;
    const ligne = x.ligne && s.type !== "arc";
    return (x.rings = ligne ? _pavesLigne(s.points, e.sc, _epaisseurLigne(s.type)).map(function (q) { return q.ring; })
      : [_anneau(s.points, e.sc)]);
  }

  // Parois prises dans un rectangle (m) → [[x0, z0, x1, z1]] : structures du niveau et parois des tubes.
  // `o` facultatif : { zones : contours des zones en volume compris, sauf(contour) : contours écartés, contours :
  // liste qui reçoit les contours fermés (m), dont les faces ne sont alors pas rendues, sansTubes : structures et
  // zones seules, arcs : liste qui reçoit les arcs }.
  // 🩸 Un arc n'est pas une paroi : sa ligne barre le passage. Elle n'est rendue qu'à qui demande `arcs` ; prise pour
  // un mur, elle laissait une bande d'ombre au sol et au ciel, et la lampe s'y renvoyait.
  function _paroisDans(x0, z0, x1, z1, o) {
    const e = _e, sc = e.sc, out = [], vus = new Set(), L = _lignesScene(), c = L.c, G = e.volumes && e.volumes.cases;
    const poser = function (a, b, d, f) {
      if (Math.max(a, d) < x0 || Math.min(a, d) > x1 || Math.max(b, f) < z0 || Math.min(b, f) > z1) return;
      out.push([a, b, d, f]);
    };
    const contour = function (r) {
      if (vus.has(r)) return;
      vus.add(r);
      if (o && o.sauf && o.sauf(r)) return;
      for (let i = 0; i < r.length; i++) { const b = r[(i + 1) % r.length]; poser(r[i][0], r[i][1], b[0], b[1]); }
    };
    for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) {
      for (let j = Math.floor(z0 / c); j <= Math.floor(z1 / c); j++) {
        const k = i + "," + j;
        if (G) (G.get(k) || []).forEach(contour);
        (L.cases.get(k) || []).forEach(function (x) {
          if (x.o.type === "arc") {
            if (!o || !o.arcs) return;
            if (o.arcs.indexOf(x.o) < 0) o.arcs.push(x.o);
          }
          if (x.ligne || (o && o.zones)) _contoursDe(x).forEach(contour);
        });
      }
    }
    const T = o && o.sansTubes ? null : _tubes();
    if (T) {
      T.piecesPres(x0 * sc, z0 * sc, x1 * sc, z1 * sc).forEach(function (i) {
        T.paroisDe(i).forEach(function (s) { poser(s[0] / sc, s[1] / sc, s[2] / sc, s[3] / sc); });
      });
    }
    return out;
  }

  // ── Bruit ─────────────────────────────────────────────────────────────────────────────────────────────

  // Bruit de valeur continu en trois dimensions, [0, 1] : le même à chaque reconstruction et sur chaque appareil.
  let _table = null;
  function _bruit3(x, y, z) {
    if (!_table) {
      const alea = _aleaGraine(4177);
      _table = new Float32Array(4096);
      for (let i = 0; i < 4096; i++) _table[i] = alea();
    }
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    let fx = x - ix, fy = y - iy, fz = z - iz;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    let v = 0;
    for (let k = 0; k < 8; k++) {
      const a = k & 1, b = (k >> 1) & 1, c = k >> 2;
      let h = Math.imul(ix + a, 374761393) ^ Math.imul(iy + b, 668265263) ^ Math.imul(iz + c, 1274126177);
      h = Math.imul(h ^ (h >>> 13), 1103515245);
      v += _table[(h ^ (h >>> 16)) & 4095] * (a ? fx : 1 - fx) * (b ? fy : 1 - fy) * (c ? fz : 1 - fz);
    }
    return v;
  }

  // Creux de la paroi en un point (m, repère de la scène), [0, 1] : grandes bosses et bancs couchés plus fins.
  function _creuxRoche(x, y, z) {
    const v = 0.55 * _bruit3(x / 1.5, y / 0.95, z / 1.5) + 0.45 * _bruit3(x / 0.62 + 31, y / 0.34, z / 0.62 + 17);
    return Math.max(0, Math.min(1, (v - 0.26) / 0.48));
  }

  function _doux(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

  // Bruit répétable des taches (quatre champs, 128 px), lu en coordonnées du plan par les shaders.
  function _texBruit() {
    const q = _enrichi();
    if (q.bruit) return q.bruit;
    const n = 128, alea = _aleaGraine(2741), img = new Uint8Array(n * n * 4);
    [[5, 11], [9, 19], [6, 14], [13, 29]].forEach(function (g, k) {
      const a = _champBoucle(alea, g[0], g[0], n), b = _champBoucle(alea, g[1], g[1], n), v = new Float32Array(n * n);
      let bas = Infinity, haut = -Infinity;
      for (let i = 0; i < n * n; i++) {
        v[i] = 0.68 * a[i] + 0.32 * b[i];
        bas = Math.min(bas, v[i]); haut = Math.max(haut, v[i]);
      }
      for (let i = 0; i < n * n; i++) img[i * 4 + k] = 255 * (v[i] - bas) / (haut - bas);
    });
    const t = q.bruit = new THREE.DataTexture(img, n, n);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  }

  // ── Shaders des matériaux texturés ────────────────────────────────────────────────────────────────────

  // Clé de programme d'un matériau de genre « sol », « ciel », « roche », « macon », « masse » (sol en pente et masse au
  // sol : effets `mouille` et `sol` seulement), « toit » (ciel en pente : effet `ciel`), « eboulis » ou « remblais » (effet
  // `eboulis`) ; vide sans effet.
  function _cleEnrichi(genre) {
    const tas = genre === "eboulis" || genre === "remblais", s = _surface(genre);
    if (tas) return _montre("eboulis") ? "kta-enrichi-" + genre + (_montre("occlusion") ? "-o" : "") : "";
    if (genre === "toit") return s ? "kta-enrichi-toit" : "";
    const t = _montre("textures") && genre !== "masse", h = _montre("mouille") && genre !== "ciel";
    const o = _montre("occlusion") && (genre === "roche" || genre === "macon"), r = _montre("roche") && genre === "roche";
    if (!genre || (!t && !o && !h && !r && !s)) return "";
    return "kta-enrichi-" + genre + (t ? "-t" : "") + (o ? "-o" : "") + (h ? "-h" : "") + (r ? "-r" + (_montre("calcite") ? "-c" : "") : "") + (s ? "-s" : "");
  }

  // Sol ou ciel redessiné (vue3dMatieres.js) pour ce genre → « sol », « ciel », ou null.
  function _surface(genre) {
    if ((genre === "sol" || genre === "masse") && _montre("sol")) return "sol";
    return (genre === "ciel" || genre === "toit") && _montre("ciel") ? "ciel" : null;
  }

  // Taches : le bruit lu deux fois en coordonnées du monde, A sur 17 m et B sur 5,3 m.
  const LIRE = "vec2 ktaEnP = vKtaEn.xz + vKtaEn.y * vec2( 0.83, -0.61 );\n" +
    "vec4 ktaEnA = texture2D( ktaEnBruit, ktaEnP / 17.0 );\n" +
    "vec4 ktaEnB = texture2D( ktaEnBruit, ktaEnP / 5.3 + 0.37 );\n";

  // Position dans la scène et bruit des taches, dans les deux shaders : ce que LIRE lit.
  function _poserTaches(sh) {
    sh.uniforms.ktaEnBruit = { value: _texBruit() };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vKtaEn;")
      .replace("#include <begin_vertex>",
        "#include <begin_vertex>\nvKtaEn = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>",
      "#include <common>\nvarying vec3 vKtaEn;\nuniform sampler2D ktaEnBruit;");
  }

  // Complète le shader de three.js (vue3dTextures.js > _detailler). Sol, ciel et roche : le motif est mêlé à lui-même,
  // tourné et décalé, par grandes plages (couleur et relief) ; une maçonnerie garde ses joints. Partout : taches larges
  // en coordonnées du plan. Parois : bas humide par endroits, pied et tête assombris.
  // ⚠️ contrat (décision produit) : la tête n'est pas assombrie en vue d'édition, où le plafond est caché (ktaEnTete).
  function _enrichirShader(sh, genre) {
    if (!_cleEnrichi(genre)) return;
    const q = _enrichi(), tas = genre === "eboulis" || genre === "remblais", surface = _surface(genre);
    const tx = _montre("textures") && !tas && genre !== "masse" && genre !== "toit";
    const mur = genre === "roche" || genre === "macon" || tas;
    const occ = mur && _montre("occlusion"), roche = genre === "roche" && _montre("roche");
    const melange = tx && genre !== "macon" && !roche && !surface;
    const mouille = _montre("mouille") && !tas && genre !== "ciel" && genre !== "toit";
    if (!q.uni) q.uni = { tete: { value: 1 }, plafond: { value: _e.hauteur } };
    _majUniformes();
    sh.uniforms.ktaEnTete = q.uni.tete;
    sh.uniforms.ktaEnPlafond = q.uni.plafond;
    _poserTaches(sh);
    let f = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float ktaEnTete;\n" +
      "uniform float ktaEnPlafond;");
    const demi = genre === "roche";   // bancs couchés : un demi-tour ; sol et ciel : un quart de tour
    if (melange) {
      f = f.replace("#include <map_fragment>", LIRE + "float ktaEnM = smoothstep( 0.44, 0.56, ktaEnA.r * 0.55 + " +
        "ktaEnB.g * 0.45 );\n#ifdef USE_MAP\n" +
        "vec2 ktaEnUv = " + (demi ? "vec2( 0.37, 0.0 ) - vMapUv" : "vec2( 0.37 - vMapUv.y, vMapUv.x + 0.61 )") + ";\n" +
        "diffuseColor *= mix( texture2D( map, vMapUv ), texture2D( map, ktaEnUv ), ktaEnM );\n#endif");
      f = f.replace("#include <normal_fragment_maps>", THREE.ShaderChunk.normal_fragment_maps.replace(
        "vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;",
        "vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;\n" +
        "vec3 ktaEnN = texture2D( normalMap, " + (demi ? "vec2( 0.37, 0.0 ) - vNormalMapUv"
          : "vec2( 0.37 - vNormalMapUv.y, vNormalMapUv.x + 0.61 )") + " ).xyz * 2.0 - 1.0;\n" +
        "mapN = mix( mapN, vec3( " + (demi ? "-ktaEnN.xy" : "ktaEnN.y, -ktaEnN.x") + ", ktaEnN.z ), ktaEnM );"));
    } else if (tx || mouille || roche || tas || surface) f = f.replace("#include <map_fragment>", LIRE + "#include <map_fragment>");
    let teinte = "";
    if (tx) {
      if (!roche) teinte += "float ktaEnT = ( ktaEnA.b - 0.5 ) * 0.95 + ( ktaEnB.a - 0.5 ) * 0.45;\n" +
        "diffuseColor.rgb *= 1.0 + " + (genre === "macon" ? "0.34" : "0.42") + " * ktaEnT;\n" +
        "diffuseColor.rgb *= mix( vec3( 1.05, 1.0, 0.93 ), vec3( 0.95, 0.96, 0.98 ), " +
        "smoothstep( 0.3, 0.7, ktaEnA.g ) );\n";
      if (mur) {
        teinte += "float ktaEnH = smoothstep( 0.42, 0.72, ktaEnB.r ) * smoothstep( -0.6, -0.1, vKtaEn.y );\n" +
          "ktaEnH *= 1.0 - smoothstep( 0.1, 0.35 + 0.75 * ktaEnB.b, vKtaEn.y );\n" +
          "diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.74, 0.75, 0.74 ), ktaEnH );\n";
      }
    }
    if (occ) {
      teinte += "float ktaEnPied = 1.0 - clamp( vKtaEn.y / 0.8, 0.0, 1.0 );\n" +
        "float ktaEnHaut = 1.0 - clamp( ( ktaEnPlafond - vKtaEn.y ) / 0.7, 0.0, 1.0 );\n" +
        "ktaEnPied *= ktaEnPied * smoothstep( -0.5, 0.0, vKtaEn.y );\n" +
        "ktaEnHaut *= ktaEnHaut * ktaEnTete * ( 1.0 - smoothstep( ktaEnPlafond, ktaEnPlafond + 0.15, vKtaEn.y ) );\n" +
        "diffuseColor.rgb *= ( 1.0 - 0.38 * ktaEnPied ) * ( 1.0 - 0.58 * ktaEnHaut );\n";
    }
    sh.fragmentShader = f;
    if (roche) _enrichirRoche(sh);
    if (tas) _enrichirTas(sh, genre);
    if (surface) _enrichirSurface(sh, surface);
    if (mouille) teinte += _mouiller(sh, genre);
    sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>",
      "#include <color_fragment>\n{\n" + teinte + "}");
  }

  // Sol en pente et dessus d'une masse au sol (« masse »), ciel en pente (« toit ») : copies d'un matériau du sol ou du
  // plafond (vue3dNiveaux.js > _matsPente), avec la pierre du sol ou du ciel du niveau, mouillées le long de l'eau.
  function _mouillable(mat, genre) {
    mat.onBeforeCompile = function (sh) { _enrichirShader(sh, genre || "masse"); };
    mat.customProgramCacheKey = function () { return _cleEnrichi(genre || "masse"); };
  }

  // 🩸 L'eau brille (Phong) : la lumière renvoyée, une lampe ponctuelle, y poserait une tache rose. Les éclats des lampes
  // ponctuelles sont ôtés (leur boucle précède celle de la lampe frontale), leur clarté reste. Surface et ciel mouillé
  // (vue3dEau.js > _matSurface, _matCielMouille) ; sans l'effet, rien : ni ligne de shader, ni clé.
  function _cleEau() { return _montre("lampe") ? "-kta-enrichi" : ""; }

  function _eauSansRenvoi(sh) {
    if (!_montre("lampe")) return;
    const avant = "#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )";
    sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_begin>",
      THREE.ShaderChunk.lights_fragment_begin.replace(avant, "reflectedLight.directSpecular = vec3( 0.0 );\n" + avant));
  }

  function _majUniformes() {
    const e = _e, u = e.enrichi && e.enrichi.uni;
    if (!u) return;
    u.tete.value = e.vue === "plongee" ? 0 : 1;
    u.plafond.value = e.hauteur;
  }

  // ── Occlusion au sol et au plafond ────────────────────────────────────────────────────────────────────

  // ⚠️ contrat : précalculée. Une petite texture par carré de OMBRE.cote m dit la distance à la paroi la plus proche
  // (faces des structures du niveau, parois des tubes), dessinée en noir transparent sur le sol et sous le
  // plafond ; aucune passe de rendu en plus. Carrés faits à l'approche, refaits quand la scène change (e.vus).
  // 🩸 Même test du gabarit que le sol et le plafond : jamais au-dessus d'une bouche, d'un bassin ou d'un trou.
  function _gererOmbres(tout) {
    const e = _e, q = e.enrichi;
    if (!q || !_montre("occlusion") || !e.vus) return;
    if (q.vus !== e.vus) { _libererOmbres(q); q.vus = e.vus; }
    const o = q.ombres || (q.ombres = { cases: new Map(), geo: _geoOmbre() });
    const c = _centreScene(), C = OMBRE.cote, t0 = performance.now();
    const R = Math.min(e.vue === "plongee" ? OMBRE.rayonHaut : OMBRE.rayon, _rayonScene());
    let n = 0;
    for (let gx = Math.floor((c.x - R) / C); gx <= Math.floor((c.x + R) / C); gx++) {
      for (let gz = Math.floor((c.z - R) / C); gz <= Math.floor((c.z + R) / C); gz++) {
        const k = gx + "," + gz;
        if (o.cases.has(k)) continue;
        if (!tout && n >= OMBRE.parImage) { e.tuilesReste = true; continue; }   // la boucle revient à l'image suivante
        o.cases.set(k, _caseOmbre(gx, gz, o));
        n++;
      }
    }
    o.cases.forEach(function (x, k) {
      const g = k.split(","), dx = (+g[0] + 0.5) * C - c.x, dz = (+g[1] + 0.5) * C - c.z;
      if (Math.max(Math.abs(dx), Math.abs(dz)) > R + C) { _libererCase(x); o.cases.delete(k); }
    });
    if (n) { q.msOmbres = (q.msOmbres || 0) + performance.now() - t0; e.sale = true; }
    _majOmbres();
  }

  function _geoOmbre() {
    const g = new THREE.PlaneGeometry(OMBRE.cote, OMBRE.cote);
    g.rotateX(-Math.PI / 2);
    return g;
  }

  function _caseOmbre(gx, gz, o) {
    const e = _e, C = OMBRE.cote, n = OMBRE.px, R = OMBRE.portee, x0 = gx * C, z0 = gz * C, pas = C / n;
    const d2 = new Float32Array(n * n).fill(R * R);
    let touche = false;
    _paroisDans(x0 - R, z0 - R, x0 + C + R, z0 + C + R).forEach(function (s) {
      const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz || 1;
      const i0 = Math.max(0, Math.floor((Math.min(s[0], s[2]) - R - x0) / pas));
      const i1 = Math.min(n - 1, Math.ceil((Math.max(s[0], s[2]) + R - x0) / pas));
      const j0 = Math.max(0, Math.floor((Math.min(s[1], s[3]) - R - z0) / pas));
      const j1 = Math.min(n - 1, Math.ceil((Math.max(s[1], s[3]) + R - z0) / pas));
      for (let j = j0; j <= j1; j++) {
        const pz = z0 + (j + 0.5) * pas - s[1];
        for (let i = i0; i <= i1; i++) {
          const px = x0 + (i + 0.5) * pas - s[0];
          const t = Math.max(0, Math.min(1, (px * dx + pz * dz) / l2)), ex = px - t * dx, ez = pz - t * dz;
          const d = ex * ex + ez * ez;
          if (d < d2[j * n + i]) { d2[j * n + i] = d; touche = true; }
        }
      }
    });
    if (!touche) return null;
    if (e.galerie) _oterHorsTubes(d2, x0, z0, pas);
    const img = new Uint8Array(n * n);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {   // v = 1 du côté de z0 (_geoOmbre) : lignes renversées
        const k = 1 - Math.sqrt(d2[j * n + i]) / R;
        img[(n - 1 - j) * n + i] = 255 * k * k;
      }
    }
    const tex = new THREE.DataTexture(img, n, n, THREE.RedFormat);
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    const poser = function (modele, force, y) {
      // 🩸 forceSinglePass : sans lui, three.js dessine un transparent à deux faces en deux passes et refait la clé de
      // son programme à chacune, à chaque image (un quart du temps de dessin au cran Élevé). À plat : même image.
      const mat = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: tex, transparent: true, opacity: force,
        depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true,
        polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2, stencilWrite: true, stencilRef: 0,
        stencilFuncMask: modele.stencilFuncMask, stencilFunc: THREE.EqualStencilFunc });
      mat.onBeforeCompile = function (sh) {
        sh.fragmentShader = sh.fragmentShader.replace("#include <alphamap_fragment>",
          "diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).r;");
      };
      mat.customProgramCacheKey = function () { return "kta-enrichi-ombre"; };
      const m = new THREE.Mesh(o.geo, mat);
      m.position.set(x0 + C / 2, y, z0 + C / 2);
      m.renderOrder = ORDRE_SOL + 0.01;
      m.raycast = function () { /* jamais visée */ };
      m.userData.famille = "ombreEnrichie";
      e.scene.add(m);
      return m;
    };
    return { tex: tex, sol: poser(e.mats.sol, OMBRE.sol, 0.002),
      plafond: poser(e.mats.plafond, OMBRE.plafond, e.hauteur - 0.004) };
  }

  // Galerie : pas de sol hors des tubes. L'ombre s'y arrête à un texel et demi de la paroi (le lissage garde son noir au
  // contact) ; au-delà, elle se poserait sur un niveau du dessous vu d'en haut.
  function _oterHorsTubes(d2, x0, z0, pas) {
    const e = _e, sc = e.sc, n = OMBRE.px, C = OMBRE.cote, R = OMBRE.portee, dedans = new Uint8Array(n * n);
    e.galerie.piecesPres(x0 * sc, z0 * sc, (x0 + C) * sc, (z0 + C) * sc).forEach(function (i) {
      const ring = e.galerie.pieces[i].pts.map(function (p) { return [p[0] / sc, p[1] / sc]; });
      _remplir(ring, x0, z0, pas, n, function (k) { dedans[k] = 1; });
    });
    for (let k = 0; k < n * n; k++) if (!dedans[k] && d2[k] > 2.25 * pas * pas) d2[k] = R * R;
  }

  // Ombres montrées avec leur sol et leur plafond (vue d'édition, plans cachés d'un niveau entremêlé).
  function _majOmbres() {
    const e = _e, o = e.enrichi && e.enrichi.ombres;
    if (!o) return;
    const vu = _planchersVus(), s = vu.sol, p = vu.plafond;
    o.cases.forEach(function (c) {
      if (!c) return;
      c.sol.visible = s; c.plafond.visible = p;
      c.plafond.position.y = e.hauteur - 0.004;
    });
  }

  function _libererCase(c) {
    if (!c) return;
    [c.sol, c.plafond].forEach(function (m) { m.material.dispose(); if (m.parent) m.parent.remove(m); });
    c.tex.dispose();
  }

  function _libererOmbres(q) {
    if (q.ombres) { q.ombres.cases.forEach(_libererCase); q.ombres.geo.dispose(); }
    q.ombres = null; q.vus = null; q.msOmbres = 0;
  }

  // ── Parois irrégulières ───────────────────────────────────────────────────────────────────────────────

  // Pilier ou front `s` (texturé en roche) aux faces maillées et creusées → true ; false : à dessiner droit.
  // ⚠️ contrat (décision produit) : visuel seulement, creux vers l'intérieur de la roche, PAROI.creux au plus ; nul au
  // pied et à la tête (contact exact avec le sol, le plafond, un bassin, un trou), aux coins d'une arête courte et
  // près de ce qui touche la paroi (_ancresDe : plaques, portails et passages, autres structures, parois de tube,
  // zones en volume). Coordonnées de texture d'une face droite : le motif ne s'étire pas.
  function _paroisIrregulieres(lot, s, h, col, m) {
    const e = _e;
    if (!_montre("parois") || s.type === "pilier-bras") return false;
    const ligne = _estLigne(s.type), ep = ligne ? _epaisseurLigne(s.type) : 0;
    const droits = (ligne ? _pavesLigne(s.points, e.sc, ep).map(function (q) { return q.ring; })
      : [_anneau(s.points, e.sc)]).filter(function (r) { return r.length > 2; });
    if (!droits.length) return false;
    const rings = ligne ? _rubansLigne(s.points, e.sc, ep) : droits;
    const ancres = _ancresDe(droits), avant = lot.triangles();
    rings.forEach(function (brut) {
      const fond = _fondPied(brut) || 0, ring = _contourAllege(brut, ancres);
      if (fond) e.piedsMasse = (e.piedsMasse || 0) + 1;
      _prismeRoche(lot, ring, fond, h, col, m, ancres);
      _dessus(lot, ring, h, col, m);
    });
    e.paroisIrregulieres = (e.paroisIrregulieres || 0) + 1;
    e.trianglesIrreguliers = (e.trianglesIrreguliers || 0) + lot.triangles() - avant;
    return true;
  }

  // Contour `ring` (m, sens positif) sans les sommets plus serrés que la maille n'en a besoin : un contour relevé au
  // trait en porte un tous les quelques centimètres, et chacun ferait sa colonne de triangles de tout le haut du mur.
  // ⚠️ contrat : dessin seulement (le pas lit le contour d'origine) ; la face s'écarte du contour de PAROI.rentre au
  // plus vers la roche, PAROI.sort au plus vers le vide ; premier sommet gardé (_origineMotif), sommets proches de ce
  // qui touche la paroi gardés aussi. `longs` : longueur du contour d'origine sous chaque côté, le motif de la pierre
  // reste à sa place.
  function _contourAllege(ring, ancres) {
    const N = ring.length;
    if (N < 5) return ring;
    const garde = ring.map(function (p, i) { return i === 0 || _libreDe(ancres, p[0], p[1]) < 0.999; }), out = [];
    const tient = function (i, j) {   // corde i → j : tous les sommets sautés dans la tolérance
      const a = ring[i], b = ring[j % N], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      if (l < 1e-6) return false;
      for (let k = i + 1; k < j; k++) {
        const px = ring[k][0] - a[0], pz = ring[k][1] - a[1], t = (px * dx + pz * dz) / l;
        const d = (px * dz - pz * dx) / l;   // > 0 : sommet du côté du vide, la corde rentre dans la roche
        if (d > PAROI.rentre || d < -PAROI.sort || t < -0.02 || t > l + 0.02) return false;
      }
      return true;
    };
    out.longs = [];
    for (let i = 0; i < N;) {
      out.push(ring[i]);
      let j = i + 1, l = 0;
      while (j < N && !garde[j] && j - i < 400 && tient(i, j + 1)) j++;
      for (let k = i; k < j; k++) l += Math.hypot(ring[(k + 1) % N][0] - ring[k][0], ring[(k + 1) % N][1] - ring[k][1]);
      out.longs.push(l);
      i = j;
    }
    return out.length > 3 ? out : ring;
  }

  // Contours d'une ligne d'épaisseur `ep` (m) : d'un seul tenant d'un coude à l'autre, au lieu d'un pavé par segment.
  // ⚠️ contrat : tenus dans l'union des pavés (_pavesLigne, ceux du pas) — un coude au-delà de l'angle droit, ou trop
  // serré pour l'épaisseur, coupe le contour ; les deux morceaux se recouvrent alors comme les pavés.
  function _rubansLigne(points, sc, ep) {
    const d = ep / 2, l = [], out = [];
    points.forEach(function (p) {
      const q = p && [p.x / sc, p.y / sc], a = l[l.length - 1];
      if (q && (!a || Math.hypot(q[0] - a[0], q[1] - a[1]) > 1e-3)) l.push(q);
    });
    const dir = function (i) {
      const x = l[i + 1][0] - l[i][0], z = l[i + 1][1] - l[i][1], n = Math.hypot(x, z);
      return { x: x / n, z: z / n, l: n };
    };
    const fermer = function (i0, i1) {   // sommets i0 à i1, prolongés de d aux deux bouts comme un pavé
      const g = [], h = [];
      for (let i = i0; i <= i1; i++) {
        const a = i > i0 ? dir(i - 1) : dir(i), b = i < i1 ? dir(i) : a, bout = i === i0 ? -d : i === i1 ? d : 0;
        let nx = -a.z - b.z, nz = a.x + b.x;
        const k = 2 * d / (nx * nx + nz * nz);
        nx *= k; nz *= k;
        const x = l[i][0] + a.x * bout, z = l[i][1] + a.z * bout;
        g.push([x + nx, z + nz]); h.push([x - nx, z - nz]);
      }
      const r = g.concat(h.reverse());
      let aire = 0;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) aire += r[j][0] * r[i][1] - r[i][0] * r[j][1];
      out.push(aire < 0 ? r.reverse() : r);
    };
    let debut = 0, pris = 0;   // pris : longueur du segment déjà mangée par le coude d'avant
    for (let i = 1; i + 1 < l.length; i++) {
      const a = dir(i - 1), b = dir(i), cos = a.x * b.x + a.z * b.z;
      const mange = cos > 0 ? d * Math.sqrt((1 - cos) / (1 + cos)) : Infinity;
      if (cos < 0.01 || mange + pris > a.l - 0.05 || mange > b.l - 0.05) { fermer(debut, i); debut = i; pris = 0; }
      else pris = mange;
    }
    if (l.length > 1) fermer(debut, l.length - 1);
    return out;
  }

  function _cleRing(r) {
    return r.length < 2 ? "" : r.length + "," + r[0][0].toFixed(3) + "," + r[0][1].toFixed(3) + "," + r[1][0].toFixed(3);
  }

  // Ce qui touche les contours `rings` (m) → { segs: [[x0, z0, x1, z1]], ronds: [[x, z, r]] }. Un piédroit d'arc s'y
  // adosse sur toute sa profondeur. `sansTubes` : la paroi est celle d'un tube, les autres tubes ne la touchent pas.
  function _ancresDe(rings, sansTubes) {
    const e = _e, M = PAROI.ancre + 0.1, miens = new Set();
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    rings.forEach(function (r) {
      miens.add(_cleRing(r));
      r.forEach(function (p) {
        x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]);
      });
    });
    x0 -= M; z0 -= M; x1 += M; z1 += M;
    const arcs = [], segs = _paroisDans(x0, z0, x1, z1, { zones: true, sansTubes: sansTubes === true, arcs: arcs,
      sauf: function (r) { return miens.has(_cleRing(r)); } });
    const ronds = (e.volPassages || []).filter(function (v) {
      return v.cx + v.r > x0 && v.cx - v.r < x1 && v.cz + v.r > z0 && v.cz - v.r < z1;
    }).map(function (v) { return [v.cx, v.cz, v.r]; });
    if (_montre("macon")) arcs.forEach(function (s) {   // trois lignes en travers, prolongées : de paroi à paroi
      for (let i = 0; i + 1 < s.points.length; i++) {
        const a = s.points[i], b = s.points[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const ux = (b.x - a.x) / l, uz = (b.y - a.y) / l;
        [-1, 0, 1].forEach(function (k) {
          const d = k * ARC.prof / 2, x = -uz * d, z = ux * d;
          segs.push([a.x / e.sc + x - ux, a.y / e.sc + z - uz, b.x / e.sc + x + ux, b.y / e.sc + z + uz]);
        });
      }
    });
    return { segs: segs, ronds: ronds };
  }

  // Part du creux permise en (x, z), [0, 1].
  function _libreDe(A, x, z) {
    let d = Infinity;
    for (let i = 0; i < A.segs.length && d > 0.05; i++) {
      const s = A.segs[i], dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2));
      d = Math.min(d, Math.hypot(x - s[0] - t * dx, z - s[1] - t * dz));
    }
    for (let i = 0; i < A.ronds.length && d > 0.05; i++) {
      d = Math.min(d, Math.hypot(x - A.ronds[i][0], z - A.ronds[i][1]) - A.ronds[i][2]);
    }
    return _doux((d - 0.05) / PAROI.ancre);
  }

  // Distance (m) de (x, z) au premier segment dans la direction (dx, dz), `max` sinon.
  function _jusquA(segs, x, z, dx, dz, max) {
    let d = max;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i], ex = s[2] - s[0], ez = s[3] - s[1], det = dx * ez - dz * ex;
      if (Math.abs(det) < 1e-9) continue;
      const wx = s[0] - x, wz = s[1] - z, t = (wx * ez - wz * ex) / det, u = (wx * dz - wz * dx) / det;
      if (t > 1e-3 && t < d && u > -1e-6 && u < 1 + 1e-6) d = t;
    }
    return d;
  }

  // Faces latérales d'un contour, de y0 à y1. Un coin est commun à ses deux faces, reculé le long de sa bissectrice :
  // aucun jour entre elles.
  function _prismeRoche(lot, ring, y0, y1, col, m, ancres) {
    const N = ring.length, haut = y1 - y0 - PAROI.bord, cotes = ring.map(function (p, i) {
      const q = ring[(i + 1) % N];
      return [p[0], p[1], q[0], q[1]];
    });
    const perimetre = cotes.reduce(function (s, c) { return s + Math.hypot(c[2] - c[0], c[3] - c[1]); }, 0);
    const rangs = Math.max(1, Math.round(haut / PAROI.maille));
    const maille = Math.max(PAROI.maille, perimetre * (rangs + 1) * 2 / PAROI.triangles);
    const ys = [y0];
    for (let i = 0; i <= rangs; i++) ys.push(y0 + PAROI.bord + haut * i / rangs);
    const permis = ys.map(function (y) { return _doux((y - y0) / PAROI.bord) * _doux((y1 - y) / PAROI.bord); });
    const force = lot.ombre ? OMBRE_CONTACT.force : 1, faces = [], R = ys.length;
    let cumul = _origineMotif(ring, m);
    cotes.forEach(function (c4, i) {
      const l = Math.hypot(c4[2] - c4[0], c4[3] - c4[1]), long = ring.longs ? ring.longs[i] : l;
      if (l < 1e-6) return;
      const f = { x: c4[0], z: c4[1], l: l, ux: (c4[2] - c4[0]) / l, uz: (c4[3] - c4[1]) / l, k: long / l, cols: [], pans: [] };
      const pans = l > BRISE.long * m && !_montre("roche") ? _pansFace([c4[0], c4[1]], [c4[2], c4[3]], y0, y1, m).pans
        : [[l, cumul / m, 0, 1]];
      cumul += long;
      let s = 0;
      pans.forEach(function (t) {
        const n = Math.max(1, Math.round(t[0] / maille));
        f.pans.push({ c0: f.cols.length, n: n, s: s, u: t[1], dv: t[2], sens: t[3] });
        for (let j = 0; j < n; j++) f.cols.push(s + t[0] * j / n);
        s += t[0];
      });
      f.cols.push(l);
      const pres = Math.min(0.03, l / 2);
      f.amp = f.cols.map(function (a) {
        const b = Math.max(pres, Math.min(l - pres, a)), x = f.x + f.ux * b, z = f.z + f.uz * b;
        const ep = _jusquA(cotes, x, z, -f.uz, f.ux, 1);
        return Math.min(PAROI.creux, PAROI.epaisseur * ep) * _libreDe(ancres, x, z);
      });
      faces.push(f);
    });
    if (faces.length < 3) return;
    faces.forEach(function (f, i) {
      _creuserFace(f, faces[(i + faces.length - 1) % faces.length], faces[(i + 1) % faces.length], ys, permis);
    });
    // Coin peu marqué : normale commune aux deux faces, la roche tourne sans arête.
    faces.forEach(function (f, i) {
      const g = faces[(i + 1) % faces.length], fin = (f.cols.length - 1) * R;
      if (f.ux * g.ux + f.uz * g.uz < 0.72) return;
      for (let r = 0; r < R; r++) {
        const a = (fin + r) * 3, b = r * 3, s = [0, 1, 2].map(function (k) { return f.nor[a + k] + g.nor[b + k]; });
        const L = Math.hypot(s[0], s[1], s[2]) || 1;
        for (let k = 0; k < 3; k++) f.nor[a + k] = g.nor[b + k] = s[k] / L;
      }
    });
    faces.forEach(function (f) {
      const poser = function (i, r, u, dv) {
        const o = i * 3, contact = Math.min(1, force + (1 - force) * (ys[r] - y0) / OMBRE_CONTACT.haut);
        const k = 255 * contact * (1 - PAROI.sombre * f.prof[i] / PAROI.creux);
        lot.p.push(f.pts[o], f.pts[o + 1], f.pts[o + 2]);
        lot.n.push(Math.round(f.nor[o] * 127), Math.round(f.nor[o + 1] * 127), Math.round(f.nor[o + 2] * 127));
        lot.c.push(Math.round(col.r * k), Math.round(col.g * k), Math.round(col.b * k));
        lot.uv.push(u, ys[r] / m + dv);
      };
      f.pans.forEach(function (t) {
        const de = lot.p.length / 3, index = [];
        for (let j = 0; j <= t.n; j++) {
          const c = t.c0 + j, u = t.u + t.sens * (f.cols[c] - t.s) * f.k / m;
          for (let r = 0; r < R; r++) {
            poser(c * R + r, r, u, t.dv);
            const a = j * R + r, b = a + R;
            if (j < t.n && r + 1 < R) index.push(a, b + 1, b, a, a + 1, b + 1);
          }
        }
        lot.mailler(de, index);
      });
    });
  }

  // Points déplacés (f.pts), profondeur (f.prof) et normales (f.nor) de la face f, par colonne puis par rang ;
  // `av`, `ap` : les faces d'avant et d'après sur le contour. Normale extérieure d'une face droite : (uz, −ux).
  function _creuserFace(f, av, ap, ys, permis) {
    const nc = f.cols.length, R = ys.length;
    f.pts = new Float64Array(nc * R * 3);
    f.nor = new Float32Array(nc * R * 3);
    f.prof = new Float32Array(nc * R);
    const coin = function (g, k, c) {   // g : l'autre face du coin, k : sa colonne au coin
      const sx = f.uz + g.uz, sz = -f.ux - g.ux, L = Math.hypot(sx, sz);
      if (L < 0.5) return { x: 0, z: 0, a: 0, k: 1 };   // pointe : elle reste en place
      return { x: sx / L, z: sz / L, a: Math.min(f.amp[c], g.amp[k], 0.4 * Math.min(f.l, g.l)), k: 2 / L };
    };
    for (let c = 0; c < nc; c++) {
      const x = f.x + f.ux * f.cols[c], z = f.z + f.uz * f.cols[c];
      const q = c === 0 ? coin(av, av.cols.length - 1, 0) : c === nc - 1 ? coin(ap, 0, c)
        : { x: f.uz, z: -f.ux, a: f.amp[c], k: 1 };
      for (let r = 0; r < R; r++) {
        const d = q.a * permis[r] * (q.a && permis[r] ? _creuxRoche(x, ys[r], z) : 0), o = (c * R + r) * 3;
        const recul = Math.min(d * q.k, PAROI.creux);
        f.pts[o] = x - q.x * recul; f.pts[o + 1] = ys[r]; f.pts[o + 2] = z - q.z * recul;
        f.prof[c * R + r] = d;
      }
    }
    for (let c = 0; c < nc; c++) {
      const ca = Math.max(0, c - 1) * R, cb = Math.min(nc - 1, c + 1) * R, P = f.pts;
      for (let r = 0; r < R; r++) {
        const ra = (c * R + Math.max(0, r - 1)) * 3, rb = (c * R + Math.min(R - 1, r + 1)) * 3, o = (c * R + r) * 3;
        const sx = P[(cb + r) * 3] - P[(ca + r) * 3], sz = P[(cb + r) * 3 + 2] - P[(ca + r) * 3 + 2];
        const vx = P[rb] - P[ra], vy = P[rb + 1] - P[ra + 1], vz = P[rb + 2] - P[ra + 2];
        const a = vy * sz, b = vz * sx - vx * sz, d = -vy * sx, L = Math.hypot(a, b, d);
        f.nor[o] = L > 1e-9 ? a / L : f.uz; f.nor[o + 1] = L > 1e-9 ? b / L : 0;
        f.nor[o + 2] = L > 1e-9 ? d / L : -f.ux;
      }
    }
  }

  // ── Lampe ─────────────────────────────────────────────────────────────────────────────────────────────

  function _allumer(q) {
    const e = _e, n = LUMIERE.carte, img = new Uint8Array(n * n * 4), alea = _aleaGraine(911);
    // Carte du faisceau : point chaud, couronne, bord plus froid ; r = 1 au bord du cône.
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const r = Math.hypot((i + 0.5) / n * 2 - 1, (j + 0.5) / n * 2 - 1), o = (j * n + i) * 4;
        const chaud = Math.exp(-Math.pow(r / 0.36, 2)), couronne = 0.06 * Math.exp(-Math.pow((r - 0.62) / 0.07, 2));
        const v = (0.46 + 0.54 * chaud + couronne) * (1 - _doux((r - 0.82) / 0.18)) * (0.98 + 0.02 * alea());
        const w = Math.min(1, chaud * 1.3);
        img[o] = 255 * Math.min(1, v); img[o + 1] = 255 * Math.min(1, v * (0.97 - 0.02 * w));
        img[o + 2] = 255 * Math.min(1, v * (0.97 - 0.13 * w)); img[o + 3] = 255;
      }
    }
    const carte = new THREE.DataTexture(img, n, n);
    carte.magFilter = carte.minFilter = THREE.LinearFilter;
    carte.needsUpdate = true;
    const l = q.lampe = { carte: carte, renvoi: new THREE.PointLight(0xe9cfa6, 0, LUMIERE.renvoiPortee, 1.4) };
    e.lampe.map = carte;
    e.scene.add(l.renvoi);
    _lampeGreffe();
  }

  function _eteindre(q) {
    const e = _e, l = q.lampe;
    if (!l) return;
    q.lampe = null;
    e.lampe.map = null;
    e.scene.remove(l.renvoi);
    l.carte.dispose();
    l.renvoi.dispose();
    _lampeGreffe();
  }

  // Après _lampeGreffe : la carte du faisceau s'ajoute aux réglages de la lampe, elle ne les remplace pas.
  function _lampeEnrichie() {
    const e = _e;
    if (!e.enrichi || !e.enrichi.lampe) return;
    e.lampe.intensity *= LUMIERE.force;
    e.lampe.penumbra = Math.min(1, e.lampe.penumbra + LUMIERE.penombre);
  }

  // Avant chaque image (_placerCamera) : ombres, uniformes, lumière renvoyée au bout du faisceau.
  // Renvoi : moyenne de cinq rayons (le bord d'un pilier ne le fait pas sauter), jamais retardé (rien à animer).
  function _suivreEnrichi() {
    const e = _e, q = e.enrichi;
    if (!q || !q.actif) return;
    _majOmbres();
    _majGravats();
    _majUniformes();
    _suivreHumide();
    _suivreRoche();
    _suivrePassage();
    _suivreOmbres();
    const l = q.lampe;
    if (!l || !e.vus) return;
    const haut = e.vue === "plongee", T = e.tete.position, M = LUMIERE.renvoiMax;
    const cap = e.cap * Math.PI / 180, vise = (e.tangage || 0) - 0.34;   // la lampe vise un peu sous le regard
    if (l.vus !== e.vus || Math.hypot(T.x - l.x, T.z - l.z) > 1) {
      l.vus = e.vus; l.x = T.x; l.z = T.z;
      l.segs = _paroisDans(T.x - M - 1, T.z - M - 1, T.x + M + 1, T.z + M + 1);
    }
    let d = 0;
    for (let i = -2; i <= 2; i++) {
      const a = cap + i * 0.17;
      d += _jusquA(l.segs, T.x, T.z, Math.sin(a), -Math.cos(a), M) / 5;
    }
    const pente = Math.tan(Math.max(-1.2, Math.min(0.6, vise)));
    const libre = pente < 0 ? -1.5 / pente : pente > 0 ? 0.9 / pente : M;
    d = Math.max(0.5, Math.min(d, libre)) * 0.78;
    l.renvoi.position.set(T.x + Math.sin(cap) * d, T.y + Math.max(-1.3, Math.min(0.7, pente * d)),
      T.z - Math.cos(cap) * d);
    l.renvoi.intensity = haut ? 0 : e.lampe.intensity * LUMIERE.renvoi / (1 + 0.12 * d * d);
  }

  Object.assign(V, { EFFETS, LIRE, ULTRA, _ancresDe, _apresEnrichi, _bruit3, _cleEau, _cleEnrichi, _demonterEnrichi, _doux,
    _eauSansRenvoi, _enrichirShader, _etatEnrichi, _gererOmbres, _jusquA, _lampeEnrichie, _libreDe, _majEnrichi, _montre,
    _mouillable, _paroisDans, _paroisIrregulieres, _planchersVus, _poserTaches, _reglerEnrichi, _rubansLigne,
    _suivreEnrichi, _texBruit, _tubes });
})();
