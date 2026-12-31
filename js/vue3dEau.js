/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dEau.js — eau de la vue 3D à sa profondeur (zone `eau`, cran styleResolver.js > ktaProfondeurEau) : bassin
// creusé sous le sol (modèle, berge douce, borne du niveau du dessous), ciel qui descend avec le fond (noyée : siphon
// en pierre mouillée ; trois crans réglables par plan), niveau noyé, surface animée et fond à caustiques (matériaux),
// vue sous l'eau, cadence de l'animation ; pentes posées à la main (zone.rampes), autres bords à pic. Partie de la vue
// 3D : espace partagé et contrats en tête de vue3d.js.
// Expose (espace partagé) : EAU, _bassinsDuNiveau, _casesAnneau, _solBassin, _cielBassin, _eauCreusee, _paroiSousEau,
// _fondSous, _fondEauNiveau, _passageOuvert, _nappe, _poserEau, _majEau, _planifierEau, _arreterEau, _teteSousEau,
// _lisserOeilEau, _cielIci, _majSousEau, _brumeEau, _etatEau, _eauCouvre, _eauDecoupe, _bordEau, _eauxSousDebouche,
// _solHorsEaux, _portionsPan, _cotesBord, _poseEau, _horsEaux, _plongerDansEau, _surfaceIci, _niveauNoye, _eauNoyeePassage,
// _eauNoyeeDebouche, _majCielEau, reglerCielEau.
// 🩸 Le sol sous les pieds vient de la FORMULE (_solBassin), jamais du maillage : le fond dessiné l'échantillonne
// à la maille de la masse au sol. 🩸 Les matériaux de l'eau vivent dans e.mats (refaits avec la scène) : un
// matériau gardé d'un ancien contexte WebGL ne se recompile pas.
// Garde-fou : scripts/smoke/checkup-vue-3d.js > sectionEau (KTA_V3D_SEUL=eau) · doc : docs/architecture/vue3d.md § Eau.

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { BLANC, GABARIT, Lot, MASSE, ORDRE_SOL, SOL, _altitudeVoisin, _anneau, _basDalleEntre, _bitsPlansDe, _boucle,
    _caseDe, _collecter, _contour, _dansRing, _deboucheOuvert, _debouchesEmpruntes, _decouperCase, _dessus,
    _epDalleEntre, _epaisseurLigne, _estLigne, _grilleMasse, _maillageMasse, _masseDe, _masseSous, _matsPente, _paroiTexturee, _pavesLigne, _pentesDuNiveau,
    _perce, _polysPerces, _sigFiltres, _solMasseDe, _structuresZonesMontrees, _suivreCartes, _surColimacon, _surNiveau,
    _surPente,    _reindexer, _tab, _toitDebouche, _trisCase, _videDe, _zoneSurNiveau } = V;
  // Définis dans un fichier chargé après celui-ci : liés à la fin du chargement (V.aLier).
  let _appliquerPortee, _cleEau, _cleEauEnrichie, _cleEnrichi, _eauSansRenvoi, _eclairerFond, _enrichirEau,
    _enrichirShader, _hauteurDuNiveau, _lisse, _montre, _mouvementReduit, _niveauxEdition;
  V.aLier.push(function () { ({ _appliquerPortee, _cleEau, _cleEauEnrichie, _cleEnrichi, _eauSansRenvoi, _eclairerFond,
    _enrichirEau, _enrichirShader, _hauteurDuNiveau, _lisse, _montre, _mouvementReduit, _niveauxEdition } = V); });
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  // ⚠️ contrat (décision produit) — modèle « trou creusé » : la SURFACE de l'eau reste au niveau du sol du niveau
  // (EAU.surface m dessous, pour une rive nette) ; le FOND est creusé sous le sol de la profondeur du cran
  // (EAU.prof ; eau sans cran = flaque). Jamais plus bas que le niveau du dessous : son plafond + MASSE.margeDessous
  // de roche, ou, s'il est entremêlé (son plafond passe au-dessus de notre sol), la dalle sous notre sol moins
  // EAU.margeDalle — la dalle n'est jamais percée (_fondEau). Sous EAU.min de fond possible, ou sur un sol en pente
  // (galerie inclinée, masse au sol : _eauEnPente), pas de bassin : la nappe à EAU.nappe au-dessus du sol (_nappe).
  // Berge (décision produit : descente douce) : profil en S (_lisse) de la rive au fond, pente du sol (la plus forte
  // du S) de EAU.pente degrés ; longueur de berge = EAU.forme × profondeur / tan(EAU.pente), sans marche. Zone trop
  // courte (distance de son centre praticable à la rive la plus proche, _centreRive, sous cette longueur) : la berge
  // prend toute cette distance et la pente monte jusqu'à EAU.penteMax degrés ; au-delà, la PROFONDEUR est réduite
  // (m.eau.court). Pentes posées (décision produit, QCM du 24/12/2026 ; `zone.rampes`, la saisie du sol abaissé :
  // masseSol.js) : aucune pente, la berge ci-dessus ; au moins une, seules les pentes descendent, en S, de leur bord
  // (0) à leur fin (sans fin : la berge du cran), la moins profonde l'emporte (_pentesEau, _partFond) ; tous
  // les autres bords sont À PIC — le fond y garde sa profondeur, fermé par un pan, sans profondeur réduite ; on y tombe
  // dans l'eau (la caméra plonge : _lisserOeilEau) ; on en remonte hissé, comme d'un front de sol abaissé
  // (vue3dDeplacement.js > _chuteDepuis). Le ciel garde le profil de la berge automatique (_partRive, _cielBassin) :
  // jamais de plafond qui pend au bord à pic.
  // La caméra est lissée dans l'eau (_lisserOeilEau). Une RIVE est un bord du contour dont
  // l'extérieur est praticable dans le rendu affiché et hors de toute autre eau (_bordsDe) ; un bord dans la roche
  // (contour dessiné au-delà d'une paroi de galerie) n'en est pas une : le fond y garde sa profondeur, fermé par un pan.
  // Eaux voisines (décision produit : un seul plan d'eau) : un bord dont l'extérieur (à EAU.dehors m) est dans une
  // autre eau du niveau n'est pas une rive (_groupeEau). Au bord commun, le fond vaut la profondeur de la moins
  // profonde des deux (profils de rive seuls) ; de là, une TRANSITION en S, même pente que la berge (bornée par la
  // place, _longTransition), le mène à la profondeur de l'eau la plus profonde, chez elle. Noyée contre une eau à
  // l'air : son ciel part de celui de la voisine au bord commun (_cielBassin). Recouvrement : le plus haut rang
  // (cran, puis ordre de la liste) prend tout ce qu'il couvre (_eauDecoupe, _eauCouvre) ; un joint de moins de
  // EAU.dehors m est comblé par l'eau de rang plus bas, repoussée sous la plus haute (_anneauRepousse).
  // Ciel (décision produit : même hauteur de galerie) : sur tout bassin, le plafond (ou la dalle d'un entremêlé du
  // dessus) descend avec le fond, même profil : la hauteur libre reste celle du niveau, la surface ne bouge pas. Il ne
  // monte jamais : aucun niveau du dessus n'est coupé. Noyée (décision produit : toujours un vrai siphon, jamais
  // d'air) : le ciel descend en S, sur toute la distance du centre à la rive, jusqu'à EAU.ciel m SOUS la surface au
  // centre ; le passage noyé garde EAU.passage m de haut. Noyée courte : le fond garde EAU.ciel + EAU.passage, quitte
  // à dépasser EAU.penteMax, et la caméra y descend plus vite (_descenteNoyee). Seule exception : fond borné par le
  // niveau du dessous, le ciel descend moins pour garder le passage. Pierre mouillée (e.mats.cielMouille).
  // Débouché au-dessus d'une eau (décision produit : le trou donne dans l'eau ; vue3d.js > DEBOUCHE) : sous les cases
  // percées d'un sol abaissé du niveau du dessus qui débouche ici, le ciel du bassin est ouvert (_horsPuits) et le
  // puits a ses parois, du ciel à la roche du plancher (_paroisPuits) ; la surface reste au niveau du sol, le fond du
  // trou n'est pas dessiné au-dessus (_eauxSousDebouche) ; sous le trou, ni siphon ni descente anticipée ne bornent
  // l'œil (_cielIci, _lisserOeilEau). Tombé par le trou, la caméra plonge depuis sa hauteur de chute à
  // EAU.plongeon m/s (_plongerDansEau).
  // Passage au pied dans l'eau (décision produit, tous crans) : un escalier, un puits à échelons ou à corde qui monte
  // depuis l'eau part de son FOND (vue3dNiveaux.js > _etenduePassage) ; le ciel du bassin est ouvert sur sa bouche et
  // son puits a ses parois, du ciel au plafond qu'il remplace (_passagesCiel, _paroisPassage), vu des deux niveaux (un
  // voisin construit lit les passages du niveau actif qui descendent jusqu'à lui). Au droit de la bouche, ni siphon ni
  // descente anticipée ne bornent l'œil (_passageOuvert) ; sur la vis, la tête sort de l'eau avec les marches
  // (_teteSousEau) et la caméra n'est pas lissée (_lisserOeilEau) : la vis l'est déjà.
  // Tête sous l'eau : dans une eau de plus de EAU.plonge m au centre, l'œil plonge en proportion de la profondeur
  // locale jusqu'à EAU.tete m sous la surface au fond (noyée : sous son ciel), sans à-coup (jamais posé au ras de
  // l'eau) ; brouillard à la teinte de l'eau, lampe atténuée et plus courte (_brumeEau, EAU.lampe).
  // Animation (décision produit : surface toujours animée) : au repos, une image par minuterie à EAU.ips par
  // seconde au plus, seulement si de l'eau est dans le champ ou qu'on est dedans ; jamais page cachée, vue fermée
  // ou mouvement réduit demandé par l'appareil (_planifierEau). Aucun rendu supplémentaire : reflet de la lampe,
  // Fresnel, ondes et caustiques sont calculés dans les matériaux (_matSurface, _matFond) ; tout détail plus fin que
  // le pixel s'efface (fwidth), aucun motif périodique : ni carrés ni moiré au loin.
  // Profondeur par cran, pente et forme de la berge : la table de masseSol.js > BERGE_EAU (seule source, la carte
  // y pose les chevrons d'une pente sans fin).
  const BERGE = window.KtaMasseSol.BERGE_EAU;
  const EAU = { prof: BERGE.prof, pente: BERGE.pente, penteMax: 30, forme: BERGE.forme,
    min: 0.05, oeilPente: 0.48, oeilRepos: 0.3, oeilVitesse: 0.4, oeilSaut: 2, oeilCiel: 0.12, oeilPas: 100,
    surface: 0.03, rive: 0.5, dehors: 0.3, margeDalle: 0.1, ciel: 0.3, passage: 0.8, plonge: [0.6, 1.45], tete: 0.25,
    centre: 48, ips: 30, brume: [0.2, 8], sombre: 0.3, lampe: 0.6, lampePortee: 0.5, mouille: 0.62, cielMouille: 0.45,
    paroi: 0.25, caches: 8, sonde: 0.05, fondu: 0.5, nappe: 0.04, plongeon: 2, aireMin: 0.05, partMin: 0.25 };
  // Rang d'une eau dans un recouvrement (contrat : EAU, eaux voisines) : la plus profonde l'emporte ; à cran égal,
  // la dernière de la liste des zones.
  const RANG = { flaque: 0, genoux: 1, profonde: 2, noyee: 3 };

  function _cranEau(z) {
    return (typeof window.ktaProfondeurEau === "function" && window.ktaProfondeurEau(z)) || "flaque";
  }

  // ── Niveau noyé ─────────────────────────────────────────────────────────────────────────────────────
  // ⚠️ contrat (décision produit) — niveau coché noyé (config.js > getNiveauxNoyes, plan multi-niveau seulement) :
  // l'eau monte jusqu'au PLAFOND du lieu sur tout le niveau (_hautNoye : celui du niveau, ou la face du dessous de la
  // dalle d'un entremêlé du dessus, jamais au-delà) ; le plafond reste à sa hauteur (aucun ciel qui descend). La case
  // l'emporte sur les eaux dessinées du niveau : ni bassin, ni nappe, ni ciel (_groupeEau, _bassinsZone, _nappe). Vue
  // sous l'eau dès que l'œil est sous ce plafond (_majSousEau), à la couleur d'une Noyée (_eauNoyeeDe) ; surface : un
  // plan au ras du plafond au niveau actif, troué comme lui (_majEauNoyee), et sous chaque ouverture (bouche d'un
  // passage, trou d'un débouché) une surface au même endroit, vue des deux niveaux (_eauNoyeePassage,
  // _eauNoyeeDebouche). Un passage qui en part a son pied au sol ; en montant, la tête sort de l'eau au passage du
  // plafond.
  // 🩸 La liste est relue une fois par plan (kta:niveauxVerticauxChange la vide) : la lire à chaque image relirait
  // les préférences du plan.
  let _noyes = null;
  window.addEventListener("kta:niveauxVerticauxChange", function () { _noyes = null; });
  function _niveauNoye(n) {
    if (!Number.isInteger(n) || typeof window.getNiveauxNoyes !== "function") return false;
    const cle = (window._currentLoadedPlanId || "") + "|" + ((window.APP_CONFIG || {}).multiLevel === true);
    if (!_noyes || _noyes.cle !== cle) {
      let l = [];
      try { l = window.getNiveauxNoyes() || []; } catch (err) { l = []; }
      _noyes = { cle: cle, l: l };
    }
    return _noyes.l.indexOf(n) >= 0;
  }

  // ── Ciel qui descend sur l'eau (réglage par plan, config.js > getCielEauVue3D) ─────────────────────────
  // ⚠️ contrat (décision produit, QCM du 24/12/2026) — trois crans, relus une fois par scène (e.cielEau) :
  // « toujours » : le plafond descend avec le fond sur tout bassin, la Noyée en S sous la surface (siphon) ;
  // « noyee » (défaut) : l'eau à l'air ne fait plus descendre le plafond (la hauteur libre au-dessus grandit), la
  // Noyée garde son siphon ; « jamais » : aucune descente — une Noyée se remplit jusqu'au plafond du lieu (comme un
  // niveau noyé, mais dans sa zone : m.eau.plein), surface au ras du plafond et rideau d'eau sur ses bords, vue sous
  // l'eau dans la zone. Un niveau coché noyé l'emporte quel que soit le cran (contrat : niveau noyé).
  const CIELS_EAU = ["toujours", "noyee", "jamais"];
  function _cielEauMode() {
    const e = _e;
    if (!e.cielEau) {
      const v = typeof window.getCielEauVue3D === "function" ? window.getCielEauVue3D() : null;
      e.cielEau = CIELS_EAU.indexOf(v) >= 0 ? v : "noyee";
    }
    return e.cielEau;
  }

  // Cran `v` choisi sur cet appareil pour le plan (config.js > setPlanCielEauVue3D), scène refaite → le cran en
  // vigueur.
  function reglerCielEau(v) {
    const e = _e;
    if (!e || CIELS_EAU.indexOf(v) < 0) return e ? _cielEauMode() : null;
    if (typeof window.setPlanCielEauVue3D === "function") window.setPlanCielEauVue3D(null, v);
    e.cielEau = null;
    _reindexer();
    _majCielEau();
    return _cielEauMode();
  }

  // Boutons du cran dans la tuile ⚙️ (vue3dInterface.js) : celui en vigueur pressé.
  function _majCielEau() {
    const e = _e, m = e && _cielEauMode();
    (e && e.boutonsCielEau || []).forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.cielEau === m ? "true" : "false");
    });
  }

  // Haut de l'eau d'un niveau noyé en (x, z) m (repère du niveau de la scène) : son plafond, ou la face du dessous
  // de la dalle d'un entremêlé du dessus, plus basse (vue3dNiveaux.js > _basDalleEntre).
  function _hautNoye(x, z) {
    return Math.min(_e.hauteur, typeof _basDalleEntre === "function" ? _basDalleEntre(x, z) : Infinity);
  }

  // Eau d'un niveau noyé `n`, à la place d'un bassin pour la vue sous l'eau (e.sousEau : _brumeEau lit sa zone, une
  // Noyée) ; la même tant que la scène vit (_majSousEau compare l'objet).
  function _eauNoyeeDe(n) {
    const e = _e, L = e.eauxNoyees || (e.eauxNoyees = {});
    return L[n] || (L[n] = { z: { type: "eau", profondeurEau: "noyee", points: [] }, noye: n });
  }

  // Polygone `p` ([x, z] m) triangulé dans le lot de surface `lot`, à `y` m : profondeur de `prof` m pour le matériau
  // (_matSurface), couleur `col`.
  function _surfacePlate(lot, p, y, prof, col) {
    if (!p || p.length < 3) return;
    let tris;
    try {
      tris = THREE.ShapeUtils.triangulateShape(p.map(function (q) { return new THREE.Vector2(q[0], q[1]); }), []);
    } catch (err) { return; }
    const haut = [0, 1, 0];
    tris.forEach(function (t) {
      const a = p[t[0]], b = p[t[1]], c = p[t[2]];
      lot.tri([a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], haut, col, [prof, 0, prof, 0, prof, 0]);
    });
  }

  // Surface d'un niveau noyé dans le puits du passage `v` (contrat : niveau noyé), posée par `ajouter` (celui du
  // volume, vue3dObjets.js > _construireVolume) → nombre de triangles : bouche d'un passage qui monte du niveau de la
  // scène noyé, au haut de son eau ; ou d'un passage qui descend vers un niveau noyé, à son plafond (repère de la
  // scène), sous la face de la dalle de notre sol s'il est entremêlé.
  function _eauNoyeePassage(v, ajouter) {
    const e = _e, X = v.ext || {};
    if (!_perceCiel(v)) return 0;
    let y = null;
    if (v.plafond && _niveauNoye(e.niveau)) y = _hautNoye(v.cx, v.cz);
    else if (v.sol && Number.isInteger(X.niveauBas) && _niveauNoye(X.niveauBas) && Number.isFinite(X.basParoi) &&
        Number.isFinite(X.bas)) {
      const ep = _epDalleEntre(e.niveau, -X.bas, X.basParoi - X.bas);
      y = Math.min(X.basParoi, ep > 0 ? -ep : Infinity);
    }
    if (y === null || !Number.isFinite(y)) return 0;
    const lot = new Lot();
    _surfacePlate(lot, _bouchePassage(v).ring, y - EAU.surface, e.hauteur, _couleurEau(_eauNoyeeDe(0).z));
    if (lot.plein()) ajouter(lot, _matsEau().eauVive, 2, "eau");
    return lot.p.length / 9;
  }

  // Surface d'un niveau noyé sous le trou d'un sol abaissé qui y débouche (zone `z`), sur ses cases percées, dans le
  // lot de surface `lot` (contrat : niveau noyé) : construit par le niveau noyé (masse empruntée, `decale`), au haut de
  // son eau ; par le niveau de la zone, au plafond du niveau noyé du dessous (repère de la zone), sous la face de la
  // dalle de son sol s'ils sont entremêlés.
  function _eauNoyeeDebouche(z, lot) {
    const e = _e;
    if (!lot) return;
    const m = _masseDe(z), d = m && m.debouche;
    if (!d || !m.perces || m.perces.aucun) return;
    let haut = null;
    if (m.decale && _niveauNoye(e.niveau)) haut = _hautNoye;
    else if (!m.decale && Number.isInteger(d.dessous) && _niveauNoye(d.dessous)) {
      const ep = _epDalleEntre(d.niveau, d.D, d.hDessous), y = Math.min(-d.D + d.hDessous, ep > 0 ? -ep : Infinity);
      haut = function () { return y; };
    }
    if (!haut) return;
    const col = _couleurEau(_eauNoyeeDe(0).z);
    _polysPerces(m.perces).forEach(function (p) {
      let y = Infinity;
      p.forEach(function (q) { y = Math.min(y, haut(q[0], q[1])); });
      if (Number.isFinite(y)) _surfacePlate(lot, p, y - EAU.surface, e.hauteur, col);
    });
  }

  // Bleu de l'eau de la zone (canon : cran connu = sa teinte, sinon le bleu de base ; couleur choisie en légende
  // comprise), en cache pour la vue.
  function _couleurEau(z) {
    const o = typeof window.ktaStyleOptsZone === "function" ? window.ktaStyleOptsZone(z) : undefined;
    const cran = (o && o.profondeurEau) || "", k = "zones|eau|fillColor|" + cran;
    let c = _e.couleurs.get(k);
    if (c) return c;
    const s = typeof window.ktaResolveStyle === "function"
      ? window.ktaResolveStyle("zones", "eau", Object.assign({ flat: true }, o || {})) : null;
    c = new THREE.Color();
    try { c.setStyle((s && s.fillColor) || "#888888"); } catch (err) { c.set(0x888888); }
    _e.couleurs.set(k, c);
    return c;
  }

  // Plus bas permis (m, ≤ 0 ; −Infinity sans niveau dessous) pour le fond d'une eau au niveau de la scène, contexte
  // d'un voisin compris (contrat : EAU).
  function _fondEau() {
    const e = _e, l = _niveauxEdition(), i = l.indexOf(e.niveau);
    let b = -Infinity;
    if (i < 0) return b;
    [l[i - 1], l[i + 1]].forEach(function (n) {
      if (!Number.isInteger(n)) return;
      const a = _altitudeVoisin(n);
      if (a.dessus) return;
      const hN = _hauteurDuNiveau(n), toit = a.dy + hN;
      if (toit <= 0) b = Math.max(b, Math.min(0, toit + MASSE.margeDessous));
      else b = Math.max(b, Math.min(0, EAU.margeDalle - _epDalleEntre(e.niveau, -a.dy, hN)));
    });
    return b;
  }

  // Contours pleins des structures du niveau de la scène (m, montrées par les filtres ; rendus mixte et structures)
  // → [{ ring, x0, z0, x1, z1 }]. Vide en galerie, où les parois sont celles du modèle (_videDe).
  function _pleinsDuNiveau() {
    const e = _e;
    if (e.rendu === "galerie") return [];
    const src = _structuresZonesMontrees(), P = e.pleinsEau;
    if (P && P.src === src && P.niveau === e.niveau) return P.liste;
    const liste = [];
    src.structures.forEach(function (s) {
      if (!s || !Array.isArray(s.points) || s.type === "arc" || !_surNiveau(s, e.niveau)) return;
      const anneaux = _estLigne(s.type)
        ? _pavesLigne(s.points, e.sc, _epaisseurLigne(s.type)).map(function (q) { return q.ring; })
        : [_anneau(s.points, e.sc)];
      anneaux.forEach(function (ring) {
        if (ring.length >= 3) liste.push(Object.assign({ ring: ring }, _bornesDe(ring)));
      });
    });
    e.pleinsEau = { src: src, niveau: e.niveau, liste: liste };
    return liste;
  }

  // Bords du contour `ring` (m, sens positif) par morceaux de EAU.rive m, jugés au point à EAU.dehors m à
  // l'EXTÉRIEUR → { rives [[ax, az, bx, bz]] (morceaux voisins réunis), morceaux [{ a, b, v }] (tous, dans l'ordre du
  // contour) } : v = indice dans `voisins` ({ ring, x0, z0, x1, z1 } des autres eaux du niveau) de celle qui contient
  // ce point, −1 sinon. Une rive : hors de toute voisine, point dans le vide du niveau (rendu affiché : _videDe), aucune
  // structure entre le bord et ce point (lue à trois distances : un mur est plus mince que EAU.dehors) ; jamais un pont
  // vers un trou du contour (masseSol.js > decouper).
  function _bordsDe(ring, voisins) {
    const e = _e, sc = e.sc, vide = _videDe(e.niveau === null ? undefined : e.niveau), rives = [], morceaux = [];
    const W = voisins || [], B = _bornesDe(ring), D = EAU.dehors;
    const S = _pleinsDuNiveau().filter(function (s) { return _proches(s, B, D); });
    const plein = function (x, z) {
      return S.some(function (s) { return x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && _dansRing(s.ring, x, z); });
    };
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      if (ring.ponts && ring.ponts[i]) { morceaux.push({ a: p, b: q, v: -1 }); continue; }
      // Contour de sens positif : l'intérieur est à gauche, l'extérieur du côté (dz, −dx).
      const k = Math.max(1, Math.ceil(l / EAU.rive)), ox = dz / l * EAU.dehors, oz = -dx / l * EAU.dehors;
      let cours = null;
      for (let j = 0; j < k; j++) {
        const t0 = j / k, t1 = (j + 1) / k, mx = p[0] + dx * (t0 + t1) / 2 + ox, mz = p[1] + dz * (t0 + t1) / 2 + oz;
        const a = [p[0] + dx * t0, p[1] + dz * t0], b = [p[0] + dx * t1, p[1] + dz * t1];
        let v = -1;
        for (let n = 0; n < W.length && v < 0; n++) {
          const w = W[n];
          if (mx >= w.x0 && mx <= w.x1 && mz >= w.z0 && mz <= w.z1 && _dansRing(w.ring, mx, mz)) v = n;
        }
        morceaux.push({ a: a, b: b, v: v });
        const roche = v < 0 && ((!vide.partout && !vide.vide(mx * sc, mz * sc)) ||
          [1, 0.6, 0.2].some(function (f) { return plein(mx - ox * (1 - f), mz - oz * (1 - f)); }));
        if (v >= 0 || roche) { cours = null; continue; }
        if (cours) { cours[2] = b[0]; cours[3] = b[1]; }
        else rives.push(cours = [a[0], a[1], b[0], b[1]]);
      }
    }
    return { rives: rives, morceaux: morceaux };
  }

  // Pied de (x, z) m sur le morceau r = [ax, az, bx, bz, fa, fb, …] → [distance (m), profondeur au pied (m) : fa → fb].
  function _pied(r, x, z) {
    const dx = r[2] - r[0], dz = r[3] - r[1], l2 = dx * dx + dz * dz;
    const t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((x - r[0]) * dx + (z - r[1]) * dz) / l2)) : 0;
    return [Math.hypot(x - r[0] - dx * t, z - r[1] - dz * t), r[4] + (r[5] - r[4]) * t];
  }

  // Distance (m) de (x, z) au plus proche des morceaux `S` ; Infinity sans morceau.
  function _distMorceaux(S, x, z) {
    let d = Infinity;
    for (let i = 0; i < S.length; i++) d = Math.min(d, _pied(S[i], x, z)[0]);
    return d;
  }

  // Distance (m) de (x, z) à la rive la plus proche du bassin ; Infinity sans rive.
  function _distRive(m, x, z) {
    const R = m.eau.rives;
    let d2 = Infinity;
    for (let i = 0; i < R.length; i++) {
      const r = R[i], dx = r[2] - r[0], dz = r[3] - r[1], l2 = dx * dx + dz * dz;
      const t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((x - r[0]) * dx + (z - r[1]) * dz) / l2)) : 0;
      const ex = x - r[0] - dx * t, ez = z - r[1] - dz * t, v = ex * ex + ez * ez;
      if (v < d2) d2 = v;
    }
    return Math.sqrt(d2);
  }

  // Distance (m) du centre praticable du contour `ring` à la rive la plus proche : la plus grande distance aux rives
  // `R` des points du contour dans le vide du niveau (tous s'il n'y en a aucun), grille de EAU.centre pas de côté
  // puis affinée autour du meilleur point ; Infinity sans rive (contrat : EAU, berge).
  function _centreRive(ring, R, bo) {
    if (!R.length) return Infinity;
    const e = _e, sc = e.sc, vide = _videDe(e.niveau === null ? undefined : e.niveau), m = { eau: { rives: R } };
    const libre = function (x, z) { return vide.partout || vide.vide(x * sc, z * sc); };
    const pas = Math.max(bo.x1 - bo.x0, bo.z1 - bo.z0) / EAU.centre;
    let best = null, tous = null;
    for (let x = bo.x0 + pas / 2; x < bo.x1; x += pas) {
      for (let z = bo.z0 + pas / 2; z < bo.z1; z += pas) {
        if (!_dansRing(ring, x, z)) continue;
        const d = _distRive(m, x, z);
        if (!tous || d > tous.d) tous = { x: x, z: z, d: d };
        if (libre(x, z) && (!best || d > best.d)) best = { x: x, z: z, d: d };
      }
    }
    const b = best || tous;
    if (!b) return 0;
    // Affinage (montée de colline, pas divisé par deux) : le centre d'un rectangle tombe sur sa valeur exacte.
    for (let h = pas / 2; h > pas / 64; h /= 2) {
      for (let k = 0; k < 8; k++) {
        const x = b.x + h * Math.cos(k * Math.PI / 4), z = b.z + h * Math.sin(k * Math.PI / 4);
        if (!_dansRing(ring, x, z) || (best && !libre(x, z))) continue;
        const d = _distRive(m, x, z);
        if (d > b.d) { b.x = x; b.z = z; b.d = d; }
      }
    }
    return b.d;
  }

  // Descente anticipée de l'œil dans la noyée `m` → { pente (m par mètre parcouru), plafond [] } : `plafond[i]`,
  // hauteur d'œil la plus haute permise à la distance i × pas de la rive (pas = m.eau.cielBerge / EAU.oeilPas), qui
  // reste EAU.oeilCiel sous le ciel plus loin en ne descendant jamais plus vite que `pente`. `pente` = la plus petite
  // qui part de la hauteur d'yeux à la rive (le plus fort de (œil − (ciel − EAU.oeilCiel)) / distance), au moins
  // EAU.oeilPente. Noyée longue : EAU.oeilPente, plafond au-dessus de l'œil visé ; courte, dont le ciel tombe de toute la
  // hauteur du niveau en quelques mètres : la caméra descend plus vite et plus tôt, le siphon ne garde jamais d'air
  // (contrat : EAU, noyée). Le minimum possible : moins raide, elle passerait au-dessus du ciel.
  function _descenteNoyee(m) {
    const e = _e, E = m.eau, B = E.base || 0, L = Math.max(E.cielBerge, 1e-3), n = EAU.oeilPas, dr = L / n, ciel = [];
    let k = EAU.oeilPente;
    // Pentes posées : le fond peut être au plus bas dès la rive (bord à pic) — le ciel borné par le fond est alors
    // compté au plus bas, jamais au-dessus du vrai.
    for (let i = 0; i <= n; i++) {
      const r = i * dr, sol = B + m.H * (E.pentes.length || r >= E.berge ? 1 : _lisse(r / E.berge));
      ciel.push(Math.max(E.h + (E.ciel - E.h) * _lisse(r / L), sol + EAU.passage) - EAU.oeilCiel);
      if (i) k = Math.max(k, (B + e.oeil - ciel[i]) / r);
    }
    const plafond = ciel.slice();
    for (let i = n - 1; i >= 0; i--) plafond[i] = Math.min(ciel[i], plafond[i + 1] + k * dr);
    return { pente: k, plafond: plafond, pas: dr };
  }

  // La même descente depuis le bord commun avec une eau à l'air (m.eau.cielSources) : le ciel part du ciel « à l'air »
  // (plafond + fond). Pour rester sous tout ciel réel : profondeur au bord commun = la plus grande des sources (ciel
  // de départ le plus bas, transition la plus courte) ; l'œil part du ciel du bord commun (− EAU.oeilCiel). null sans
  // source.
  function _descentePartage(m) {
    const E = m.eau, S = E.cielSources;
    if (!E.noyee || !S.length) return null;
    let b = 0;
    S.forEach(function (r) { b = Math.max(b, r[4], r[5]); });
    const P = -m.H, L = Math.max(E.cielBerge, 1e-3), n = EAU.oeilPas, dr = L / n, ciel = [];
    const Lt = P - b > 1e-6 ? _longTransition(m, P - b) : 0;
    let k = EAU.oeilPente;
    for (let i = 0; i <= n; i++) {
      const r = i * dr, prof = Lt ? b + (P - b) * (r >= Lt ? 1 : _lisse(r / Lt)) : Math.min(b, P);
      const air = E.descend ? E.h - prof : E.h;
      ciel.push(Math.max(air + (E.ciel - air) * _lisse(r / L), (E.base || 0) + EAU.passage - prof) - EAU.oeilCiel);
      if (i) k = Math.max(k, (ciel[0] - ciel[i]) / r);
    }
    const plafond = ciel.slice();
    for (let i = n - 1; i >= 0; i--) plafond[i] = Math.min(ciel[i], plafond[i + 1] + k * dr);
    return { pente: k, plafond: plafond, pas: dr };
  }

  // Plafond d'œil d'une descente (_descenteNoyee, _descentePartage) à la distance `d` m de son bord.
  function _plafondDe(D, d) {
    const f = Math.min(d / D.pas, D.plafond.length - 1), i = Math.floor(f);
    return i + 1 < D.plafond.length ? D.plafond[i] + (D.plafond[i + 1] - D.plafond[i]) * (f - i) : D.plafond[i];
  }

  // Part (0..1) de la profondeur du bassin `m` atteinte en (x, z) m (contrat : EAU) : pentes posées, la moins avancée
  // de leurs S (_partPentes) ; sinon le profil en S de la berge automatique (_partRive).
  function _partFond(m, x, z) {
    const R = m.eau.pentes;
    return R && R.length ? _partPentes(R, x, z) : _partRive(m, x, z);
  }

  // Profil en S de la berge automatique, depuis la rive la plus proche (sur m.eau.berge m).
  function _partRive(m, x, z) {
    const d = _distRive(m, x, z);
    return d >= m.eau.berge ? 1 : _lisse(d / m.eau.berge);
  }

  // Pentes posées `R` (_pentesEau) : chacune en S de son bord (0) à L m dans l'axe de sa normale (1), au-delà le fond
  // (en deçà : la rive) ; la moins avancée l'emporte, comme le minimum des rampes d'un sol abaissé (masseSol.js > sol).
  function _partPentes(R, x, z) {
    let p = 1;
    for (let i = 0; i < R.length; i++) {
      const r = R[i], t = ((x - r.ax) * r.nx + (z - r.az) * r.nz) / r.L;
      p = Math.min(p, t <= 0 ? 0 : _lisse(t));
    }
    return p;
  }

  // Pentes posées de la zone d'eau `z` (masseSol.js > rampes : bord, axe vers l'intérieur, fin) → [{ bord, ax, az, nx,
  // nz, fin, L }] (m) ; L = la fin projetée sur l'axe, ou, sans fin, la longueur de berge pour `prof` m (masseSol.js >
  // bergeEau). [] sans pente valide.
  function _pentesEau(z, prof) {
    const M = window.KtaMasseSol;
    if (!M || !Array.isArray(z.rampes) || !z.rampes.length) return [];
    const auto = M.bergeEau(prof);
    return M.rampes(z, _e.sc).map(function (r) {
      return { bord: r.bord, ax: r.ax, az: r.az, nx: r.nx, nz: r.nz, fin: r.fin, L: r.fin ? r.L : auto };
    });
  }

  // Longueur (m) d'une transition qui descend de dP m (contrat : EAU, eaux voisines) : celle de la berge
  // (EAU.forme × dP / tan EAU.pente), bornée par la place (m.eau.dt : distance du centre au plus proche des rives et
  // des bords communs), jamais plus raide que EAU.penteMax.
  function _longTransition(m, dP) {
    const k = EAU.forme * dP;
    return Math.max(k / Math.tan(EAU.penteMax * Math.PI / 180),
      Math.min(k / Math.tan(EAU.pente * Math.PI / 180), m.eau.dt));
  }

  // Profondeur (m, ≥ 0) du bassin `m` en (x, z) m : la berge depuis les rives, et depuis chaque bord commun moins
  // profond (m.eau.transitions) le S qui part de la profondeur de ce bord ; la moins profonde l'emporte.
  function _profBassin(m, x, z) {
    const P = -m.H, T = m.eau.transitions;
    let p = P * _partFond(m, x, z);
    for (let i = 0; i < T.length; i++) {
      const q = _pied(T[i], x, z), b = q[1];
      if (b >= p - 1e-9) continue;
      const L = _longTransition(m, P - b), g = q[0] >= L ? P : b + (P - b) * _lisse(q[0] / L);
      if (g < p) p = g;
    }
    return p;
  }

  // Sol sec (m) sous le bassin `m` en (x, z) m : sa base (0, ou le sol du creux qui le porte) ; Noyée à cheval, le sol
  // du creux dedans (rampe comprise), 0 dehors. `cote` (facultatif) : dedans ou non, imposé sur le bord du creux même,
  // où le point ne le dit pas.
  function _solHote(m, x, z, cote) {
    const E = m.eau;
    if (!E.cheval) return E.base || 0;
    return (cote === undefined ? _dansRing(E.hote.ring, x, z) : cote) ? window.KtaMasseSol.sol(E.hote, x, z) : 0;
  }

  // Fond (m, repère du niveau) du bassin `m` en (x, z) m, la place supposée dans son contour (contrat : EAU, berge) :
  // le sol qu'il recouvre (_solHote, `cote` : le sien) moins la profondeur locale ; Noyée à cheval, jamais plus bas que
  // le permis (m.eau.fondMin), jamais plus haut que le sol du creux.
  function _solBassin(m, x, z, cote) {
    const s = _solHote(m, x, z, cote), f = s - _profBassin(m, x, z);
    return m.eau.cheval ? Math.min(s, Math.max(m.eau.fondMin, f)) : f;
  }

  // Sol (m) où le bassin `m` est posé en (x, z) m, pour la caméra (un front passé d'une pose à l'autre : plongeon ou
  // montée) : sa base ; Noyée à cheval, le fond plat du creux dedans.
  function _poseEau(m, x, z) {
    const E = m.eau;
    return E.cheval && _dansRing(E.hote.ring, x, z) ? E.hote.H : E.base || 0;
  }

  // Ciel (m, repère du niveau) du bassin `m` en (x, z) m : le plafond du niveau (ou la face du dessous d'une dalle
  // d'un entremêlé du dessus, plus basse) descendu de la profondeur locale, même profil (dans un creux, sa hauteur
  // libre gardée) ; noyée : de ce plafond à la rive jusqu'à
  // m.eau.ciel au centre, en S sur toute la distance du centre à la rive (m.eau.cielBerge : un plafond qui tombe de
  // toute la hauteur du niveau sur la seule berge d'un fond peu profond ne se suivrait pas sans à-coup), et de même
  // depuis le bord commun avec une eau à l'air, du ciel « à l'air » (plafond + fond : celui de la voisine au bord) ;
  // le plus haut l'emporte, jamais à moins de EAU.passage du fond (contrat : EAU, ciel ; Noyée à cheval : du fond
  // qu'elle aurait sans le creux — le ciel passe le front sans marche).
  function _cielBassin(m, x, z) {
    // Pentes posées (contrat : EAU) : le ciel suit au plus le profil de la berge automatique — au bord à pic, où le
    // fond tombe d'un coup, le plafond reste continu avec celui du lieu, la hauteur libre y grandit.
    const E = m.eau, p = _profBassin(m, x, z), sol = (E.base || 0) - p;
    const prof = Math.min(p, E.pentes.length ? -m.H * _partRive(m, x, z) : Infinity);
    const haut = Math.min(E.h, typeof _basDalleEntre === "function" ? _basDalleEntre(x, z) : Infinity);
    if (!E.noyee) return E.descend ? haut - prof : haut;
    const L = E.cielBerge, cible = Math.min(haut, E.ciel), d = _distRive(m, x, z), S = E.cielSources;
    let c = haut + (cible - haut) * (d >= L ? 1 : _lisse(d / L));
    if (S.length) {
      // 🩸 Partir du ciel « à l'air » d'ici (haut + sol, continu au bord commun), jamais de celui de chaque morceau :
      // ceux d'un coin (peu de fond, ciel haut) relevaient tout le siphon en éventail.
      const ds = _distMorceaux(S, x, z), air = E.descend ? haut - prof : haut;
      if (air > c) c = air + (cible - air) * (ds >= L ? 1 : _lisse(ds / L));
    }
    return Math.max(c, sol + EAU.passage);
  }

  // Abaissement de l'œil (m) au fond du bassin `m` (centre) : de quoi le poser à EAU.tete sous la surface (noyée :
  // et à MASSE.marge sous son ciel), en part du cran au-delà de EAU.plonge ; 0 en eau peu profonde.
  function _plongeeFond(m) {
    const e = _e, P = -m.H, E = m.eau;
    const k = _lisse((P - EAU.plonge[0]) / (EAU.plonge[1] - EAU.plonge[0]));
    const cible = E.noyee ? Math.min(-EAU.tete, E.ciel - (E.base || 0) - MASSE.marge) : -EAU.tete;
    return k * Math.max(0, e.oeil - P - cible);
  }

  // Eau posée sur un sol en pente (galerie inclinée : un sommet ou le centre de l'eau dessus) : pas de bassin.
  function _eauEnPente(ring) {
    let cx = 0, cz = 0;
    for (let i = 0; i < ring.length; i++) {
      if (_surPente(ring[i][0], ring[i][1], 0)) return true;
      cx += ring[i][0] / ring.length; cz += ring[i][1] / ring.length;
    }
    return !!_surPente(cx, cz, 0);
  }

  // ⚠️ contrat (décision produit) — eau et sols abaissés : l'eau est COUPÉE PAR SOL, au contour exact du creux
  // (masseSol.js > decouper : formes concaves, sommets sur un bord et bords confondus compris). Dans un sol abaissé
  // sans débouché, la part dedans est un bassin AU FOND DU CREUX (surface au sol du creux, m.H : m.eau.base, fond
  // creusé dessous selon le cran), chaque part dehors un bassin au sol du niveau, le front du creux entre les deux ;
  // une seule zone pour l'utilisateur, autant de bassins que de morceaux. Rampe du creux : la part dedans s'arrête à sa
  // fin, là où son sol atteint le fond du creux, et y fait la rive (la surface reste plane, la rampe la coupe) ; ce qui
  // monte sur la rampe reste sec, son sol est plus haut que la surface ; rien de plat sous l'eau : la nappe sur cette
  // part. Une part de moins de EAU.partMin m² (trait de travers sur le bord du creux) reste à sec, tant qu'une autre
  // est plus grande ; une part de Noyée aussi si elle est trop étroite pour un fond (_partLarge) : son siphon garde sa
  // profondeur, il y creuserait une tranchée. Nappe entière (_nappe) sur un sol relevé, sur deux masses, dans un
  // débouché (son fond est le sol du niveau du dessous) ; une masse que l'eau recouvre de moins de EAU.aireMin m²
  // (accolée, bord commun) ne compte pas.
  // ⚠️ contrat (décision produit) — Noyée À CHEVAL (cran `noyee`, une part gardée dans le creux et une dehors) : un
  // SEUL siphon, jamais coupé (m.eau.cheval). Surface au sol du niveau partout ; dans le creux l'eau monte de son
  // fond jusqu'à elle, rampe comprise. Fond : le sol qu'elle recouvre (_solHote) moins le même profil des deux côtés,
  // jamais plus bas que m.eau.fondMin (_solBassin). Ciel : celui du profil seul (_cielBassin), il descend depuis les
  // rives de l'ensemble et passe le front sans marche. Le front reste, sous l'eau, entre les deux fonds
  // (_frontSousEau) ; les pans du creux pris dans le siphon ne sont pas dessinés (_portionsPan). L'eau s'arrête net à
  // son contour dans un creux à sec : un rideau d'eau (_rideauxEau). `cran` absent : la coupe par sol, sans siphon.
  // → [{ ring, m (la masse du creux, null au sol du niveau), nappe (vrai : pas de bassin), cheval }], ou null : nappe
  // entière.
  function _partsEau(ring, cran) {
    const e = _e, couper = window.KtaMasseSol.decouper, bo = _bornesDe(ring), M = [];
    _tab(window.getZones).concat(_tab(window.getAllEmbeddedZones)).forEach(function (z) {
      if (!z || z.type !== "masse-sol" || !_zoneSurNiveau(z, e.niveau)) return;
      const m = _masseDe(z);
      if (!m || !_proches(m, bo, 0)) return;
      const c = couper(ring, m.ring);
      if (c.dedans.reduce(function (s, r) { return s + _aire(r); }, 0) >= EAU.aireMin) M.push({ m: m, c: c });
    });
    if (!M.length) return [{ ring: ring, m: null, nappe: false }];
    const m = M[0].m, c = M[0].c;
    if (M.length > 1 || !(m.H < 0) || m.debouche || m.decale) return null;
    const taille = function (r) { return Math.abs(_aire(r)); };
    const large = cran === "noyee" && c.dehors.length ? _partLarge : function () { return true; };
    const gardee = function (r) { return taille(r) >= EAU.partMin && large(r); };
    if (cran === "noyee" && c.dedans.some(gardee) && c.dehors.some(gardee)) {
      return [{ ring: ring, m: m, nappe: false, cheval: true }];
    }
    let plat = c.dehors.length ? c.dedans : [ring];
    (m.rampes || []).forEach(function (p) {
      // Demi-plan du fond plat, au-delà de la fin de la rampe : un rectangle plus grand que tout plan.
      const x = p.ax + p.nx * p.L, z = p.az + p.nz * p.L, R = 1e4, nx = p.nx * R, nz = p.nz * R;
      const demi = [[x + nz, z - nx], [x + nz + nx, z - nx + nz], [x - nz + nx, z + nx + nz], [x - nz, z + nx]];
      plat = plat.reduce(function (l, r) { return l.concat(couper(r, demi).dedans); }, []);
    });
    const grande = plat.concat(c.dehors).some(gardee);
    const garder = function (l, creux, nappe) {
      return l.filter(function (r) { return grande ? gardee(r) : taille(r) >= EAU.aireMin; }).map(function (r) {
        return { ring: r, m: creux, nappe: nappe };
      });
    };
    const parts = garder(plat, m, false);
    return (parts.length ? parts : garder(c.dedans, m, true)).concat(garder(c.dehors, null, false));
  }

  // Contour `ring` (m) assez large pour un fond de EAU.min m sous la berge la plus raide, tous ses bords des rives ?
  function _partLarge(ring) {
    const R = ring.map(function (p, i) { return p.concat(ring[(i + 1) % ring.length]); });
    return _centreRive(ring, R, _bornesDe(ring)) >= EAU.min * EAU.forme / Math.tan(EAU.penteMax * Math.PI / 180);
  }

  // Aire signée (m², positive en sens positif) d'un polygone.
  function _aire(p) {
    let a = 0;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1];
    return a / 2;
  }

  // Cache des bassins d'un contexte (niveau, hauteur, rendu, données, filtres de la carte) : contour → bassins, et
  // leur liste. Un par contexte, EAU.caches au plus (le niveau actif et ses voisins se relaient tuile après tuile),
  // tous vidés au-delà.
  function _cacheBassins() {
    const e = _e, cle = (e.donnees ? e.donnees.empreinte : "") + "|" + e.niveau + "|" + e.hauteur + "|" + e.rendu +
      "|" + _sigFiltres() + "|" + _niveauNoye(e.niveau) + "|" + _cielEauMode();
    const C = e.bassinsCaches || (e.bassinsCaches = new Map());
    let c = C.get(cle);
    if (!c) {
      if (C.size >= EAU.caches) C.clear();
      C.set(cle, c = { parPoints: new Map(), liste: null, sig: null });
    }
    return c;
  }

  // Eau `z` (rang i dans la liste) → { ring (son contour), ks (parts qui peuvent avoir un bassin : { z, ring, cran,
  // voulu, P, base, hote, bornes, rang }), restes (contours des parts laissées à la nappe) } ; `ks` vide : la nappe
  // entière (contour dégénéré, masse au sol sans creux pour elle, plus rien de plat ou de creusable). Une part sur un
  // sol en pente, ou dont le fond possible est sous EAU.min, garde la nappe. `fond` : _fondEau(). Part d'un sol
  // abaissé (_partsEau) : `base` = son sol (m, < 0 ; 0 ailleurs), `hote` = sa masse ; la profondeur est comptée sous
  // `base`, bornée de même. Noyée à cheval : un seul candidat, `cheval`, base 0 ; coupée par sol si elle ne peut pas
  // être creusée (sol en pente, niveau du dessous au ras du sol).
  function _candidats(z, i, fond) {
    const ring0 = _anneau(z.points, _e.sc), out = { ring: ring0, ks: [], restes: [] };
    const cran = _cranEau(z), voulu = EAU.prof[cran] || EAU.prof.flaque, aPic = _pentesEau(z, 1).length > 0;
    let parts = ring0.length >= 3 && _partsEau(ring0, cran) || [];
    if (parts.length && parts[0].cheval && (-fond < EAU.min || _eauEnPente(ring0))) parts = _partsEau(ring0);
    parts.forEach(function (p) {
      const base = p.m && !p.cheval ? p.m.H : 0, P = Math.min(voulu, base - fond);
      if (p.nappe || P < EAU.min || _eauEnPente(p.ring)) { out.restes.push(p.ring); return; }
      out.ks.push(Object.assign({ z: z, ring: p.ring, cran: cran, voulu: voulu, P: P, base: base, hote: p.m,
        cheval: !!p.cheval, fond: fond, rang: (RANG[cran] || 0) * 1e5 + i, voisins: [], aPic: aPic },
      _bornesDe(p.ring)));
    });
    return out;
  }

  // Bassins d'une eau (candidats `q` : _candidats) → { cran, ms (un par part creusée), restes (contours laissés à la
  // nappe) } ; `bassin(k)` : celui d'une part, null si elle est trop étroite pour un fond (à sec à côté d'une autre
  // creusée). Aucune creusée : la nappe sur tout le contour.
  function _bassinsDesParts(q, cran, bassin) {
    const ms = q.ks.map(bassin).filter(Boolean);
    return { cran: cran, ms: ms, restes: ms.length ? q.restes : [q.ring] };
  }

  // Bornes { x0, z0, x1, z1 } (m) d'un contour.
  function _bornesDe(ring) {
    const b = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
    ring.forEach(function (q) {
      b.x0 = Math.min(b.x0, q[0]); b.x1 = Math.max(b.x1, q[0]);
      b.z0 = Math.min(b.z0, q[1]); b.z1 = Math.max(b.z1, q[1]);
    });
    return b;
  }

  // Bornes de a et b à moins de `marge` m l'une de l'autre ?
  function _proches(a, b, marge) {
    return !(a.x1 < b.x0 - marge || a.x0 > b.x1 + marge || a.z1 < b.z0 - marge || a.z0 > b.z1 + marge);
  }

  // Bassin du candidat `k` seul, ses bords dans les voisines `W` écartés des rives → masse au sol négative (mêmes
  // champs que vue3d.js > _masseDe : ring, H, bornes) + `eau` ; null si la zone courte n'a plus de fond. Zone trop
  // courte pour la pente : berge sur toute la distance au centre, pente jusqu'à EAU.penteMax, puis profondeur réduite
  // (contrat : EAU, berge). ⚠️ contrat : m.H est la profondeur sous la SURFACE (−Pc), m.eau.base le sol où elle est
  // posée (0, ou le fond plat d'un sol abaissé : _partsEau) ; le fond est base − profondeur (_solBassin ; Noyée à
  // cheval : le sol du creux y remplace base), le ciel et la surface se comptent depuis base.
  function _bassinSeul(k, W) {
    const e = _e, bords = _bordsDe(k.ring, W), rives = bords.rives, d = _centreRive(k.ring, rives, k);
    // Ciel selon le cran du réglage (contrat : ciel qui descend) : `noyee` = vrai siphon (ciel en S), `plein` = Noyée
    // remplie jusqu'au plafond, `descend` = plafond qui suit le fond d'une eau à l'air.
    const mode = _cielEauMode(), plein = k.cran === "noyee" && mode === "jamais";
    const noyee = k.cran === "noyee" && !plein, P = k.P;
    let Pc = P, berge = EAU.forme * P / Math.tan(EAU.pente * Math.PI / 180);
    if (berge > d) {
      // Pentes posées (contrat : EAU) : bords à pic, la profondeur n'est jamais réduite ; la berge automatique, qui
      // ne donne plus que le profil du ciel, prend toute la distance.
      if (!k.aPic) Pc = Math.min(P, d * Math.tan(EAU.penteMax * Math.PI / 180) / EAU.forme);
      // Noyée : toujours un vrai siphon (ciel EAU.ciel sous la surface, EAU.passage de haut) — le fond garde ce
      // qu'il faut, quitte à dépasser EAU.penteMax (borné par le niveau du dessous seulement : P).
      if (noyee) Pc = Math.max(Pc, Math.min(P, EAU.ciel + EAU.passage));
      berge = d;
    }
    if (Pc < EAU.min) return null;
    return { z: k.z, ring: k.ring, H: -Pc, borne: P < k.voulu - 1e-6, ouverts: [], fermes: 0, debouche: null, decale: 0,
      rampes: [], sigRampes: "", x0: k.x0, z0: k.z0, x1: k.x1, z1: k.z1,
      eau: { cran: k.cran, voulu: k.voulu, court: Pc < P - 1e-6, berge: berge, rives: rives, noyee: noyee,
        plein: plein, descend: mode === "toujours", h: e.hauteur, base: k.base, hote: k.hote, cheval: k.cheval,
        fondMin: k.fond, bordant: [],
        cielBerge: noyee && d < Infinity ? Math.max(berge, d) : berge,
        ciel: noyee ? Math.min(e.hauteur, k.base + Math.max(-EAU.ciel, EAU.passage - Pc)) : null,
        pentes: k.aPic ? _pentesEau(k.z, Pc) : [],
        rang: k.rang, morceaux: bords.morceaux, partages: 0, bords: [], transitions: [], cielSources: [], dt: Infinity,
        dessus: [], voisins: [], descente: null, descentePartage: null } };
  }

  // Morceaux partagés [ax, az, bx, bz, fa, fb, voisine] réunis bout à bout quand ils sont alignés, de même voisine
  // et de profondeur constante (moins de morceaux à parcourir par point).
  function _reunir(l) {
    const out = [];
    l.forEach(function (r) {
      const p = out[out.length - 1];
      if (p && p[6] === r[6] && Math.abs(p[2] - r[0]) < 1e-9 && Math.abs(p[3] - r[1]) < 1e-9 &&
          Math.abs(p[4] - p[5]) < 1e-4 && Math.abs(r[4] - r[5]) < 1e-4 && Math.abs(p[5] - r[4]) < 1e-4) {
        const ux = p[2] - p[0], uz = p[3] - p[1], vx = r[2] - r[0], vz = r[3] - r[1];
        if (Math.abs(ux * vz - uz * vx) < 1e-6 * Math.hypot(ux, uz) * Math.hypot(vx, vz)) {
          p[2] = r[2]; p[3] = r[3];
          return;
        }
      }
      out.push(r.slice());
    });
    return out;
  }

  // Bords communs du bassin `m` (candidat `k`) avec ses voisines (bassins `ms` des candidats `ok`), contrat : EAU,
  // eaux voisines. Profondeur au bord commun = la moindre des deux profondeurs de rive (_profRive) ; transitions :
  // les morceaux où la VOISINE est moins profonde que `m`. 🩸 Jamais ceux où elle l'est autant ou plus : un S qui part
  // de la profondeur du bord commence à plat, et les morceaux près d'un coin (presque rien de fond à la rive)
  // rabotaient tout le fond en éventail ; là, le profil de rive de `m` suffit. Noyée : sources du ciel, les bords avec
  // une eau à l'air, et la distance du centre au plus proche bord (rives comprises) donne la longueur de son ciel.
  function _lierVoisines(m, k, ok, ms) {
    const E = m.eau, part = [], moins = [];
    E.morceaux.forEach(function (q) {
      const n = q.v >= 0 ? ms[ok.indexOf(k.voisins[q.v])] : null;
      if (!n) return;
      const ia = _profRive(m, q.a[0], q.a[1]), ib = _profRive(m, q.b[0], q.b[1]);
      const la = _profRive(n, q.a[0], q.a[1]), lb = _profRive(n, q.b[0], q.b[1]);
      const r = [q.a[0], q.a[1], q.b[0], q.b[1], Math.min(ia, la), Math.min(ib, lb), n];
      part.push(r);
      if (la < ia - 1e-3 || lb < ib - 1e-3) moins.push(r);
    });
    E.partages = part.length;
    E.bords = part;
    if (!part.length) return;
    E.transitions = _reunir(moins);
    if (E.transitions.length) E.dt = _centreRive(m.ring, E.rives.concat(E.transitions), m);
    if (E.noyee) {
      E.cielSources = _reunir(part.filter(function (r) { return !r[6].eau.noyee; }));
      if (E.cielSources.length) {
        const dc = _centreRive(m.ring, E.rives.concat(E.cielSources), m);
        if (dc < Infinity) E.cielBerge = Math.max(E.berge, dc);
      }
    }
  }

  // Profondeur (m, ≥ 0) du profil de rive seul du bassin `m` en (x, z) m (sans ses voisines).
  function _profRive(m, x, z) { return -m.H * _partFond(m, x, z); }

  // Contour du bassin `m` (candidat `k`) repoussé de EAU.dehors m vers l'extérieur le long de ses morceaux partagés
  // avec une voisine de rang plus haut : le joint (moins de EAU.dehors m) entre deux eaux dessinées à la main est
  // comblé, et ce qui passe sous la voisine lui revient (_eauDecoupe). → anneau, ou null si rien n'est repoussé.
  function _anneauRepousse(m, k, ok, ms) {
    const E = m.eau, out = [];
    let pousse = false;
    const poser = function (x, z) {
      const d = out[out.length - 1];
      if (!d || Math.abs(d[0] - x) > 1e-9 || Math.abs(d[1] - z) > 1e-9) out.push([x, z]);
    };
    E.morceaux.forEach(function (q) {
      const n = q.v >= 0 ? ms[ok.indexOf(k.voisins[q.v])] : null, o = n && n.eau.rang > E.rang ? EAU.dehors : 0;
      const dx = q.b[0] - q.a[0], dz = q.b[1] - q.a[1], l = Math.hypot(dx, dz) || 1, ox = dz / l * o, oz = -dx / l * o;
      if (o) pousse = true;
      poser(q.a[0] + ox, q.a[1] + oz);
      poser(q.b[0] + ox, q.b[1] + oz);
    });
    if (!pousse) return null;
    if (out.length > 2 && Math.abs(out[0][0] - out[out.length - 1][0]) < 1e-9 &&
        Math.abs(out[0][1] - out[out.length - 1][1]) < 1e-9) out.pop();
    if (out.length < 3) return null;
    if (k.ring.ponts) out.ponts = window.KtaMasseSol.ponts(out);
    return out;
  }

  // Descentes d'œil d'une noyée, une fois ses bords connus.
  function _finirBassin(m) {
    if (!m.eau.noyee) return;
    m.eau.descente = _descenteNoyee(m);
    m.eau.descentePartage = _descentePartage(m);
  }

  // Bassins des eaux du niveau de la scène, ensemble (contrat : EAU, eaux voisines), rangés dans le cache `c` :
  // chacune seule (bords dans une voisine écartés des rives), puis bords communs, contours repoussés, eaux de rang plus
  // haut qui la recouvrent (m.eau.dessus) et voisines proches (m.eau.voisins). ⚠️ contrat : seulement les eaux
  // MONTRÉES par les filtres de la carte (au contraire d'une masse au sol) — une eau masquée garde son sol plat : sans
  // sa surface ni son trou dessinés, on s'enfoncerait sous un sol intact. Refait si un cran change.
  function _groupeEau(c) {
    const e = _e;
    // Niveau noyé : la case l'emporte, aucune eau dessinée n'a de bassin (contrat : niveau noyé).
    if (_niveauNoye(e.niveau)) { c.parPoints.clear(); c.sig = "noye"; return (c.liste = []); }
    const zones = _structuresZonesMontrees().zones.filter(function (z) {
      return !!z && z.type === "eau" && Array.isArray(z.points) && _zoneSurNiveau(z, e.niveau);
    });
    // Cran et pentes posées de chaque eau : l'un ou l'autre changé, le groupe est refait.
    const sig = zones.map(function (z) { return _cranEau(z) + JSON.stringify(z.rampes || []); }).join(",");
    if (c.liste && c.sig === sig) return c.liste;
    c.parPoints.clear();
    c.sig = sig;
    const fond = _fondEau(), cands = zones.map(function (z, i) { return _candidats(z, i, fond); });
    const ok = cands.reduce(function (l, q) { return l.concat(q.ks); }, []);
    ok.forEach(function (k) {
      // Un seul plan d'eau entre eaux posées au même sol : une eau au fond d'un creux n'est jamais la voisine d'une
      // eau du sol du niveau (deux surfaces à deux hauteurs), ni deux parts d'une même eau (un creux entre elles).
      k.voisins = ok.filter(function (w) {
        return w.z !== k.z && w.base === k.base && _proches(w, k, EAU.dehors + 0.01);
      });
    });
    const ms = ok.map(function (k) { return _bassinSeul(k, k.voisins); });
    ok.forEach(function (k, i) { if (ms[i] && k.voisins.length) _lierVoisines(ms[i], k, ok, ms); });
    ok.forEach(function (k, i) {
      const m = ms[i], r = m && k.voisins.length ? _anneauRepousse(m, k, ok, ms) : null;
      if (!r) return;
      m.ring = r;
      m.x0 = Infinity; m.z0 = Infinity; m.x1 = -Infinity; m.z1 = -Infinity;
      r.forEach(function (q) {
        m.x0 = Math.min(m.x0, q[0]); m.x1 = Math.max(m.x1, q[0]);
        m.z0 = Math.min(m.z0, q[1]); m.z1 = Math.max(m.z1, q[1]);
      });
    });
    const liste = ms.filter(Boolean);
    liste.forEach(function (m) {
      m.eau.voisins = liste.filter(function (n) {
        return n.z !== m.z && n.eau.base === m.eau.base && _proches(n, m, EAU.dehors + 0.01);
      });
      // Eaux qui la recouvrent : de rang plus haut sur le même sol ; une Noyée à cheval, toute eau au fond du creux.
      m.eau.dessus = liste.filter(function (n) {
        return n.z !== m.z && _proches(n, m, 0) &&
          (n.eau.base === m.eau.base ? n.eau.rang > m.eau.rang : n.eau.cheval && !!m.eau.hote);
      });
      _finirBassin(m);
    });
    liste.forEach(function (m) {
      m.eau.bordant = m.eau.voisins.concat(liste.filter(function (n) {
        return n.eau.base !== m.eau.base && n.eau.dessus.indexOf(m) >= 0;
      }));
    });
    zones.forEach(function (z, i) {
      c.parPoints.set(z.points, _bassinsDesParts(cands[i], _cranEau(z), function (k) { return ms[ok.indexOf(k)]; }));
    });
    c.liste = liste;
    return liste;
  }

  // Bassins de la zone d'eau `z` au niveau de la scène (contrat : EAU ; _partsEau) → { ms : masses au sol négatives
  // (_bassinSeul), une par part ; restes : contours laissés à la nappe }. Calculés avec les autres eaux du niveau
  // (_groupeEau) ; une eau hors de ce groupe (masquée par les filtres) seule, sans voisines. En cache par contour,
  // niveau, hauteur, rendu et état des données.
  function _bassinsZone(z) {
    if (!z || z.type !== "eau" || !Array.isArray(z.points) || _niveauNoye(_e.niveau)) return { ms: [], restes: [] };
    const c = _cacheBassins();
    _groupeEau(c);
    const cran = _cranEau(z), vu = c.parPoints.get(z.points);
    if (vu && vu.cran === cran) return vu;
    const b = _bassinsDesParts(_candidats(z, 0, _fondEau()), cran, function (k) { return _bassinSeul(k, []); });
    b.ms.forEach(_finirBassin);
    c.parPoints.set(z.points, b);
    return b;
  }

  // Eaux du niveau actif pour la carte d'humidité (vue3dHumide.js) → [{ ring (m), y : hauteur de la surface (m), ou
  // fonction (x, z) pour une nappe posée sur une masse au sol }]. Vide sur un niveau noyé.
  function _eauxDuNiveau() {
    const e = _e, out = [];
    (e.vus ? e.vus.zones : []).forEach(function (z) {
      if (z.type !== "eau") return;
      const b = _bassinsZone(z);
      b.ms.forEach(function (m) {
        out.push({ ring: m.ring, y: (m.eau.plein ? e.hauteur : m.eau.base || 0) - EAU.surface });
      });
      b.restes.forEach(function (r) {
        const M = _massesNappe();
        out.push({ ring: r, y: !M.length ? EAU.nappe : function (x, z) {
          return EAU.nappe + _solDesMasses(M.filter(function (m) { return _dansRing(m.ring, x, z); }), x, z);
        } });
      });
    });
    return out;
  }

  // Bassins du niveau de la scène (contexte d'un voisin compris) : ceux de _groupeEau.
  function _bassinsDuNiveau() { return _groupeEau(_cacheBassins()); }

  // Les mêmes, relus du cache tant que rien n'a changé (parois des tubes : une lecture par segment).
  function _bassinsConnus() {
    return _cacheBassins().liste || _bassinsDuNiveau();
  }

  // ── Recouvrements et bords communs (contrat : EAU, eaux voisines) ───────────────────────────────────

  // (x, z) m est-il sous une eau de rang plus haut que le bassin `m` (qui prend alors ce point) ?
  function _eauCouvre(m, x, z) {
    const D = m.eau && m.eau.dessus;
    if (!D || !D.length) return false;
    for (let i = 0; i < D.length; i++) {
      const n = D[i];
      if (x >= n.x0 && x <= n.x1 && z >= n.z0 && z <= n.z1 && _dansRing(n.ring, x, z)) return true;
    }
    return false;
  }

  // Distance signée (m) de (x, z) au contour `ring` : négative dedans (ponts vers un trou ignorés : pas une limite).
  function _distSignee(ring, x, z) {
    let d2 = Infinity;
    for (let i = 0; i < ring.length; i++) {
      if (ring.ponts && ring.ponts[i]) continue;
      const p = ring[i], q = ring[(i + 1) % ring.length], dx = q[0] - p[0], dz = q[1] - p[1], l2 = dx * dx + dz * dz;
      const t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / l2)) : 0;
      const ex = x - p[0] - dx * t, ez = z - p[1] - dz * t;
      d2 = Math.min(d2, ex * ex + ez * ez);
    }
    return _dansRing(ring, x, z) ? -Math.sqrt(d2) : Math.sqrt(d2);
  }

  // Triangle (a, b, c : [x, z] m) du bassin `m` privé de ce que prennent les eaux de rang plus haut (m.eau.dessus) :
  // coupé à leur contour (distance signée interpolée le long des arêtes : exact le long d'un bord droit) →
  // triangles [[a, b, c]], même sens.
  function _eauDecoupe(m, a, b, c) { return _decoupeHors(m.eau && m.eau.dessus, a, b, c); }

  // Triangle (a, b, c : [x, z] m) privé de ce qui est dans les contours `D` ({ ring, x0, z0, x1, z1 }) →
  // triangles [[a, b, c]], même sens (la coupe de _eauDecoupe).
  function _decoupeHors(D, a, b, c) {
    if (!D || !D.length) return [[a, b, c]];
    const x0 = Math.min(a[0], b[0], c[0]), x1 = Math.max(a[0], b[0], c[0]);
    const z0 = Math.min(a[1], b[1], c[1]), z1 = Math.max(a[1], b[1], c[1]);
    let polys = [[a, b, c]];
    for (let i = 0; i < D.length && polys.length; i++) {
      const n = D[i];
      if (n.x1 < x0 || n.x0 > x1 || n.z1 < z0 || n.z0 > z1) continue;
      const out = [];
      polys.forEach(function (p) {
        const s = p.map(function (q) { return _distSignee(n.ring, q[0], q[1]); });
        if (s.every(function (v) { return v >= 0; })) { out.push(p); return; }
        if (s.every(function (v) { return v <= 0; })) return;
        const r = _demiPoly(p, s, true);
        if (r) out.push(r);
      });
      polys = out;
    }
    const tris = [];
    polys.forEach(function (p) { for (let j = 1; j + 1 < p.length; j++) tris.push([p[0], p[j], p[j + 1]]); });
    return tris;
  }

  // Polygone convexe `p` ([x, z] m) coupé où la distance signée `s` (une par sommet) change de signe : la part
  // dehors (s ≥ 0) ou dedans (s < 0), interpolée le long des arêtes (exact le long d'un bord droit) → polygone, ou
  // null s'il en reste moins de trois sommets.
  function _demiPoly(p, s, dehors) {
    const r = [];
    const poser = function (q) {
      const d = r[r.length - 1];
      if (!d || Math.abs(d[0] - q[0]) > 1e-9 || Math.abs(d[1] - q[1]) > 1e-9) r.push(q);
    };
    for (let j = 0; j < p.length; j++) {
      const A = p[j], B = p[(j + 1) % p.length], sa = s[j], sb = s[(j + 1) % p.length];
      const ia = dehors ? sa >= 0 : sa < 0, ib = dehors ? sb >= 0 : sb < 0;
      if (ia) poser(A);
      if (ia !== ib) {
        const t = sa / (sa - sb);
        poser([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]);
      }
    }
    if (r.length > 2 && Math.abs(r[0][0] - r[r.length - 1][0]) < 1e-9 &&
        Math.abs(r[0][1] - r[r.length - 1][1]) < 1e-9) r.pop();
    return r.length >= 3 ? r : null;
  }

  // Bassins DESSINÉS du niveau `n` vus du contexte (le fond d'un débouché qui y donne, dessiné par le niveau de la
  // zone : _eauxSousDebouche) : ceux du niveau du contexte lui-même ; d'un autre, seulement si ses plans sont troués
  // depuis ce contexte (vue3d.js > _bitsPlansDe : voisin montré depuis le niveau actif, ou le niveau actif depuis un
  // voisin), calculés dans le contexte de n (niveau, hauteur, galeries inclinées : ceux de sa construction, même
  // cache). Aucun sinon (« Le mien », entre deux voisins, aucune eau montrée à ce niveau : le fond du trou reste).
  // 🩸 Les tuiles du niveau actif sont faites avant ses voisins (vue3d.js > _reindexer) : les galeries inclinées
  // d'un voisin pas encore construit sont relues ici.
  function _bassinsDe(n) {
    const e = _e;
    if (n === e.niveau) return _bassinsConnus();
    if (!_bitsPlansDe(n)) return [];
    return _bassinsAuNiveau(n);
  }

  // Bassins du niveau `n` calculés dans son contexte, montré ou non depuis la scène (le fond d'un débouché :
  // _bassinsDe ; le pied d'un passage : _fondEauNiveau) ; aucun sans eau montrée par les filtres à ce niveau.
  function _bassinsAuNiveau(n) {
    const e = _e;
    if (_niveauNoye(n)) return [];
    if (n === e.niveau) return _bassinsConnus();
    if (!_structuresZonesMontrees().zones.some(function (z) {
      return !!z && z.type === "eau" && _zoneSurNiveau(z, n);
    })) return [];
    const v = (e.voisins || []).filter(function (o) { return o.niveau === n && Array.isArray(o.pentes); })[0];
    const garde = { niveau: e.niveau, hauteur: e.hauteur, pentes: e.pentes };
    e.niveau = n; e.hauteur = _hauteurDuNiveau(n);
    e.pentes = v ? v.pentes : _pentesDuNiveau(n, _collecter(n).jonctions);
    try {
      return _bassinsConnus();
    } finally {
      Object.keys(garde).forEach(function (k) { e[k] = garde[k]; });
    }
  }

  // Fond (m, ≤ 0, repère du niveau `n`) de l'eau du niveau `n` en (x, z) m : le plus bas des bassins qui contiennent
  // le point (hors de la part d'une eau de rang plus haut) ; 0 hors de toute eau. Pied d'un passage (contrat : EAU,
  // passages ; vue3dNiveaux.js > _etenduePassage).
  function _fondEauNiveau(n, x, z) {
    const L = _bassinsAuNiveau(n);
    let f = 0;
    for (let i = 0; i < L.length; i++) {
      const m = L[i];
      if (x < m.x0 || x > m.x1 || z < m.z0 || z > m.z1 || !_dansRing(m.ring, x, z) || _eauCouvre(m, x, z)) continue;
      f = Math.min(f, _solBassin(m, x, z));
    }
    return f;
  }

  // Passages qui percent le ciel du bassin `m` (contrat : EAU, passages) → [{ m: { ring, x0, z0, x1, z1, perces },
  // toit }] (la forme de _puitsSur, pour _horsPuits) : au niveau actif, ses passages qui montent (escalier, puits à
  // échelons ou à corde, puits de surface ; ni accès, ni aération, ni chatière, ni puits traversant) ; à un voisin
  // construit, ceux du niveau actif qui descendent jusqu'à lui. Contour de la bouche (vue3dObjets.js > _contour),
  // gardé sur le volume (v.ringCiel).
  function _passagesCiel(m) {
    const e = _e, out = [], actif = e.niveau === e.sceneNiveau;
    (e.volPassages || []).forEach(function (v) {
      if (!_perceCiel(v) || !(actif ? v.plafond : v.sol && (v.ext || {}).niveauBas === e.niveau)) return;
      if (v.cx + v.r < m.x0 || v.cx - v.r > m.x1 || v.cz + v.r < m.z0 || v.cz - v.r > m.z1) return;
      const q = _bouchePassage(v);
      if (q.ring.some(function (p) { return _dansRing(m.ring, p[0], p[1]); }) || _dansRing(m.ring, v.cx, v.cz)) {
        out.push({ m: q, toit: Infinity });
      }
    });
    return out;
  }

  function _perceCiel(v) {
    return v.genre === "poi" && !!v.moyen && !v.acces && !v.chatiere && !Number.isInteger(v.traverse) &&
      Number.isFinite(v.cx) && Number.isFinite(v.cz);
  }

  function _bouchePassage(v) {
    if (v.ringCiel) return v.ringCiel;
    const ring = _contour(v), bo = _boite(ring);
    v.ringCiel = { ring: ring, x0: bo[0], z0: bo[1], x1: bo[2], z1: bo[3], perces: { tout: true } };
    return v.ringCiel;
  }

  // Passage du niveau actif qui perce le ciel d'une eau en (x, z) m (_passagesCiel), ou null : le plafond y est ouvert
  // vers le haut, comme sous un débouché (vue3d.js > _videMasse ; _cielIci, _lisserOeilEau).
  function _passageOuvert(x, z) {
    const e = _e, l = (e && e.volPassages) || [];
    for (let i = 0; i < l.length; i++) {
      const v = l[i];
      if (!v.plafond || !_perceCiel(v) || Math.abs(x - v.cx) > v.r || Math.abs(z - v.cz) > v.r) continue;
      if (_dansRing(_bouchePassage(v).ring, x, z)) return v;
    }
    return null;
  }

  // Parois du puits d'un passage `q` (_passagesCiel) dans le bassin `m` : le long de sa bouche, du ciel du bassin
  // (_cielBassin) au plafond qu'il remplace (celui du niveau, ou la face du dessous de la dalle d'un entremêlé du
  // dessus : là où les parois du volume du passage reprennent, vue3dObjets.js > _puits), tournées vers le puits, par
  // morceaux de EAU.paroi m, là où la bouche est dans ce bassin (hors de la part d'une eau de rang plus haut).
  // Noyée : dans `lot`, le ciel mouillé (coordonnées de texture du plafond) ; ailleurs, dans `paroi` (matériau des
  // parois, coordonnées en mètres), pierre assombrie de EAU.mouille comme sous l'eau (_paroiSousEau). 🩸 Le matériau
  // du plafond, sans couleur par sommet, brûlait de blanc ces faces verticales face à la lampe.
  function _paroisPassage(lot, paroi, m, q) {
    const e = _e, ring = q.m.ring, noyee = m.eau.noyee, gm = noyee ? SOL.m : 1, L = noyee ? lot : paroi;
    const k = noyee ? 1 : EAU.mouille, col = { r: BLANC.r * k, g: BLANC.g * k, b: BLANC.b * k };
    let aire = 0, n = 0;
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k], b = ring[(k + 1) % ring.length];
      aire += a[0] * b[1] - b[0] * a[1];
    }
    const sg = aire > 0 ? 1 : -1;
    const toit = function (x, z) {
      return Math.min(m.eau.h, typeof _basDalleEntre === "function" ? _basDalleEntre(x, z) : Infinity);
    };
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k], b = ring[(k + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      const ox = sg * dz / l, oz = -sg * dx / l, nb = Math.max(1, Math.ceil(l / EAU.paroi));
      const u0 = (a[0] * dx + a[1] * dz) / l;
      for (let j = 0; j < nb; j++) {
        const ax = a[0] + dx * j / nb, az = a[1] + dz * j / nb;
        const bx = a[0] + dx * (j + 1) / nb, bz = a[1] + dz * (j + 1) / nb;
        const cx = (ax + bx) / 2, cz = (az + bz) / 2;
        if (!_dansRing(m.ring, cx, cz) || _eauCouvre(m, cx, cz)) continue;
        const ta = toit(ax, az), tb = toit(bx, bz);
        const ya = Math.min(ta, _cielBassin(m, ax, az)), yb = Math.min(tb, _cielBassin(m, bx, bz));
        if (ta - ya < 0.01 && tb - yb < 0.01) continue;
        const ua = u0 + l * j / nb, ub = u0 + l * (j + 1) / nb;
        L.quad([ax, ya, az], [bx, yb, bz], [bx, tb, bz], [ax, ta, az], [-ox, 0, -oz], col,
          [ua / gm, ya / gm, ub / gm, yb / gm, ub / gm, tb / gm, ua / gm, ta / gm]);
        n++;
      }
    }
    if (n) { const E = e.eau || (e.eau = {}); E.passages = (E.passages || 0) + n; }
  }

  // Bassins du niveau du dessous d'un sol abaissé qui débouche (masse `m` de vue3d.js > _masseDe) qui touchent son
  // contour (contrat : EAU, débouché au-dessus d'une eau) : le fond de ses cases percées n'y est pas dessiné
  // (vue3d.js > _maillageMasse).
  function _eauxSousDebouche(m) {
    const d = m && m.debouche;
    if (!d || !Number.isInteger(d.dessous)) return [];
    return _bassinsDe(d.dessous).filter(function (b) {
      return !(b.x1 < m.x0 || b.x0 > m.x1 || b.z1 < m.z0 || b.z0 > m.z1);
    });
  }

  // Contours exacts sur lesquels dessiner le dessus de la masse `m` (vue3d.js > _maillageMasse) à la place de sa grille
  // → [{ ring (m), sol(x, z) (m) }], ou null : la grille. Sol abaissé qui porte de l'eau (contrat : _partsEau) : son
  // sol hors des bassins, le fond de chacun remplace le sien. Fond d'une Noyée à cheval : un contour de chaque côté du
  // front, chacun à son sol.
  function _solHorsEaux(m) {
    if (!m || !(m.H < 0) || m.debouche) return null;
    const couper = window.KtaMasseSol.decouper;
    if (m.eau) {
      if (!m.eau.cheval) return null;
      const c = couper(m.ring, m.eau.hote.ring), poser = function (cote) {
        const sol = function (x, z) { return _solBassin(m, x, z, cote); };
        return function (r) { return { ring: r, sol: sol }; };
      };
      return c.dedans.map(poser(true)).concat(c.dehors.map(poser(false)));
    }
    const L = _bassinsConnus().filter(function (b) { return !!b.eau.hote && b.eau.hote.z === m.z; });
    if (!L.length) return null;
    const sol = function (x, z) { return window.KtaMasseSol.sol(m, x, z); };
    return L.reduce(function (sols, b) {
      return sols.reduce(function (l, r) { return l.concat(couper(r, b.ring).dehors); }, []);
    }, [m.ring]).map(function (r) { return { ring: r, sol: sol }; });
  }

  // Bord [a, b] ([x, z] m) coupé à ses croisements avec le contour `ring` → [[p, q]…], dans l'ordre.
  function _couperBord(a, b, ring) {
    const ux = b[0] - a[0], uz = b[1] - a[1], T = [0, 1];
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length], vx = q[0] - p[0], vz = q[1] - p[1], d = ux * vz - uz * vx;
      if (Math.abs(d) < 1e-12) continue;
      const t = ((p[0] - a[0]) * vz - (p[1] - a[1]) * vx) / d, s = ((p[0] - a[0]) * uz - (p[1] - a[1]) * ux) / d;
      if (t > 1e-6 && t < 1 - 1e-6 && s > -1e-9 && s < 1 + 1e-9) T.push(t);
    }
    if (T.length === 2) return [[a, b]];
    T.sort(function (x, y) { return x - y; });
    const en = function (t) { return t === 0 ? a : t === 1 ? b : [a[0] + ux * t, a[1] + uz * t]; }, out = [];
    for (let i = 1; i < T.length; i++) if (T[i] - T[i - 1] > 1e-9) out.push([en(T[i - 1]), en(T[i])]);
    return out;
  }

  // Milieu du bord [p, q] strictement dans le contour `ring` (jamais sur un bord confondu) ?
  function _bordDans(ring, p, q) {
    return _distSignee(ring, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2) < -1e-3;
  }

  // Noyées à cheval sur le sol abaissé `m`.
  function _siphonsSur(m) {
    return !m || m.eau || m.debouche || !(m.H < 0) ? []
      : _bassinsConnus().filter(function (b) { return b.eau.cheval && b.eau.hote.z === m.z; });
  }

  // Portions du bord [a, b] du contour de la masse `m` qui portent un pan (vue3d.js > _maillageMasse) → [[p, q]…] :
  // tout le bord ; Noyée à cheval, coupé au contour du creux (chaque portion d'un seul côté du front) ; sol abaissé
  // sous une Noyée à cheval, sans ce qui est dans le siphon (_frontSousEau y dessine le front, sous l'eau seulement).
  function _portionsPan(m, a, b) {
    if (m.eau) return m.eau.cheval ? _couperBord(a, b, m.eau.hote.ring) : [[a, b]];
    return _siphonsSur(m).reduce(function (l, w) {
      return l.reduce(function (o, p) { return o.concat(_couperBord(p[0], p[1], w.ring)); }, [])
        .filter(function (p) { return !_bordDans(w.ring, p[0], p[1]); });
    }, [[a, b]]);
  }

  // Côtés du creux où est la portion (ax, az)-(bx, bz) du contour de la Noyée à cheval `m` → [son dedans, son dehors]
  // dans le creux ? ; [undefined, undefined] pour un autre bassin.
  function _cotesBord(m, ax, az, bx, bz) {
    if (!m.eau.cheval) return [undefined, undefined];
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, s = EAU.sonde / 5;
    const nx = dz / l * s, nz = -dx / l * s, mx = (ax + bx) / 2, mz = (az + bz) / 2, r = m.eau.hote.ring;
    return [_dansRing(r, mx - nx, mz - nz), _dansRing(r, mx + nx, mz + nz)];
  }

  // Front du creux sous une Noyée à cheval `m`, dans le lot de son fond : le long du contour du creux pris dans le
  // siphon, du fond dedans au fond dehors, tourné vers le creux, par morceaux de EAU.paroi m.
  function _frontSousEau(lot, m) {
    const ring = m.eau.hote.ring, g = SOL.m;
    for (let i = 0; i < ring.length; i++) {
      _couperBord(ring[i], ring[(i + 1) % ring.length], m.ring).forEach(function (q) {
        if (!_bordDans(m.ring, q[0], q[1])) return;
        const a = q[0], dx = q[1][0] - a[0], dz = q[1][1] - a[1], l = Math.hypot(dx, dz);
        const n = [-dz / l, 0, dx / l], k = Math.max(1, Math.ceil(l / EAU.paroi));
        for (let j = 0; j < k; j++) {
          const ax = a[0] + dx * j / k, az = a[1] + dz * j / k;
          const bx = a[0] + dx * (j + 1) / k, bz = a[1] + dz * (j + 1) / k;
          if (_eauCouvre(m, (ax + bx) / 2, (az + bz) / 2)) continue;
          const a0 = _solBassin(m, ax, az, true), a1 = _solBassin(m, ax, az, false);
          const b0 = _solBassin(m, bx, bz, true), b1 = _solBassin(m, bx, bz, false);
          if (a1 - a0 < 0.01 && b1 - b0 < 0.01) continue;
          const ua = (ax + az) / g, ub = (bx + bz) / g;
          lot.quad([ax, a0, az], [bx, b0, bz], [bx, b1, bz], [ax, a1, az], n, BLANC,
            [ua, a0 / g, ub, b0 / g, ub, b1 / g, ua, a1 / g]);
        }
      });
    }
  }

  // Triangle (a, b, c : [x, z] m) privé de ce qui est dans les bassins `eaux` (leurs coins pris dedans deviennent des
  // sommets : _eventailCoins) → triangles.
  function _horsEaux(eaux, a, b, c) {
    let tris = [[a, b, c]];
    eaux.forEach(function (w) {
      const suite = [];
      tris.forEach(function (t) {
        _eventailCoins(t, w.ring).forEach(function (u) {
          _decoupeHors([w], u[0], u[1], u[2]).forEach(function (T) { suite.push(T); });
        });
      });
      tris = suite;
    });
    return tris;
  }

  // Boîte [x0, z0, x1, z1] d'un polygone [x, z] m.
  function _boite(p) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    p.forEach(function (q) {
      x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]);
    });
    return [x0, z0, x1, z1];
  }

  // Sols abaissés du niveau du dessus qui débouchent ici et percent au-dessus du bassin `m` (contrat : EAU, débouché
  // au-dessus d'une eau ; filtres de la carte, comme leur dessin) → [{ m (masse empruntée, repère du niveau de la
  // scène), toit (bas de la roche du plancher : vue3d.js > _toitDebouche) }].
  function _puitsSur(m) {
    const e = _e, out = [];
    if (!Number.isInteger(e.niveau)) return out;
    _debouchesEmpruntes(e.niveau).forEach(function (z) {
      const d = _masseDe(z);
      if (!d || !d.decale || !d.perces || d.perces.aucun) return;
      if (d.x1 < m.x0 || d.x0 > m.x1 || d.z1 < m.z0 || d.z0 > m.z1) return;
      out.push({ m: d, toit: _toitDebouche(d) });
    });
    return out;
  }

  // Polygone convexe `p` ([x, z] m) privé des cases percées des débouchés `P` (_puitsSur) → polygones convexes.
  // Coupé au contour de la zone (coins pris dedans devenus sommets) ; la part dedans, aux cases borgnes seulement
  // (grille de la masse : vue3d.js > _percesDe).
  function _horsPuits(P, p) {
    let parts = [p];
    P.forEach(function (q) {
      const d = q.m, g = d.perces, suite = [];
      parts.forEach(function (poly) {
        const bo = _boite(poly);
        if (bo[2] < d.x0 || bo[0] > d.x1 || bo[3] < d.z0 || bo[1] > d.z1) { suite.push(poly); return; }
        for (let j = 1; j + 1 < poly.length; j++) {
          _eventailCoins([poly[0], poly[j], poly[j + 1]], d.ring).forEach(function (u) {
            const sd = u.map(function (v) { return _distSignee(d.ring, v[0], v[1]); });
            if (sd.every(function (v) { return v >= 0; })) { suite.push(u); return; }
            const dehors = _demiPoly(u, sd, true);
            if (dehors) suite.push(dehors);
            if (g.tout) return;
            const dedans = sd.every(function (v) { return v < 0; }) ? u : _demiPoly(u, sd, false);
            if (dedans) _casesBorgnes(dedans, g, suite);
          });
        }
      });
      parts = suite;
    });
    return parts;
  }

  // Part du polygone convexe `p` dans les cases borgnes de la grille `g` (cases percées d'un débouché), poussée dans
  // `out`, une par case.
  function _casesBorgnes(p, g, out) {
    const bo = _boite(p), k = function (v, o, n) { return Math.max(0, Math.min(n - 1, Math.floor((v - o) / g.pas))); };
    for (let i = k(bo[0], g.x0, g.nx); i <= k(bo[2], g.x0, g.nx); i++) {
      for (let j = k(bo[1], g.z0, g.nz); j <= k(bo[3], g.z0, g.nz); j++) {
        const c = _caseDe(g, i, j);
        if (_perce(g, (c[0] + c[2]) / 2, (c[1] + c[3]) / 2)) continue;
        const r = _decouperCase(p, c[0], c[1], c[2], c[3]);
        if (r.length >= 3) out.push(r);
      }
    }
  }

  // Parois du puits d'un débouché `q` (_puitsSur) au-dessus du bassin `m` : le long du bord de ses cases percées (le
  // contour de la zone, ou une case voisine borgne), du ciel du bassin (_cielBassin) au bas de la roche du plancher
  // (q.toit), tournées vers le trou, par morceaux de EAU.paroi m, là où le bord est dans ce bassin (hors de la part
  // d'une eau de rang plus haut). Sur le contour, au-dessus de la roche du niveau (rendu galerie), la tranche du
  // débouché ferme déjà le haut (vue3d.js > _pansDebouche) : la paroi s'arrête au sol du niveau.
  function _paroisPuits(lot, m, q) {
    const e = _e, d = q.m, g = d.perces, V = g.V, sc = e.sc, s = EAU.sonde, gm = SOL.m;
    const solDb = d.decale - d.debouche.D;
    let n = 0;
    _polysPerces(g).forEach(function (poly) {
      let aire = 0;
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k], b = poly[(k + 1) % poly.length];
        aire += a[0] * b[1] - b[0] * a[1];
      }
      const sg = aire > 0 ? 1 : -1;
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k], b = poly[(k + 1) % poly.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
        if (l < 1e-6) continue;
        const ox = sg * dz / l, oz = -sg * dx / l, mx = (a[0] + b[0]) / 2 + ox * s, mz = (a[1] + b[1]) / 2 + oz * s;
        const dansZone = _dansRing(d.ring, mx, mz);
        if (dansZone && _perce(g, mx, mz)) continue;
        const toit = !dansZone && !(V.partout || V.vide(mx * sc, mz * sc)) ? Math.min(q.toit, solDb) : q.toit;
        const nb = Math.max(1, Math.ceil(l / EAU.paroi)), u0 = (a[0] * dx + a[1] * dz) / l;
        for (let j = 0; j < nb; j++) {
          const ax = a[0] + dx * j / nb, az = a[1] + dz * j / nb;
          const bx = a[0] + dx * (j + 1) / nb, bz = a[1] + dz * (j + 1) / nb;
          const cx = (ax + bx) / 2, cz = (az + bz) / 2;
          if (cx < m.x0 || cx > m.x1 || cz < m.z0 || cz > m.z1) continue;
          if (!_dansRing(m.ring, cx, cz) || _eauCouvre(m, cx, cz)) continue;
          const ya = Math.min(toit, _cielBassin(m, ax, az)), yb = Math.min(toit, _cielBassin(m, bx, bz));
          if (toit - ya < 0.01 && toit - yb < 0.01) continue;
          const ua = u0 + l * j / nb, ub = u0 + l * (j + 1) / nb;
          lot.quad([ax, ya, az], [bx, yb, bz], [bx, toit, bz], [ax, toit, az], [-ox, 0, -oz], BLANC,
            [ua / gm, ya / gm, ub / gm, yb / gm, ub / gm, toit / gm, ua / gm, toit / gm]);
          n++;
        }
      }
    });
    if (n) { const E = e.eau || (e.eau = {}); E.puits = (E.puits || 0) + n; }
  }

  // Bassin de plus haut rang parmi `W` qui contient (x, z) m, ou null.
  function _eauIci(W, x, z) {
    let best = null;
    for (let i = 0; i < W.length; i++) {
      const n = W[i];
      if (x < n.x0 || x > n.x1 || z < n.z0 || z > n.z1 || !_dansRing(n.ring, x, z)) continue;
      if (!best || n.eau.rang > best.eau.rang) best = n;
    }
    return best;
  }

  // Pan du bord (ax, az)-(bx, bz) du bassin `m` (vue3d.js > _maillageMasse) → [haut en a, haut en b (m), retourné] :
  // contre la roche ou une rive, du fond au sol où l'eau est posée ([base, base] : 0, ou le fond du creux) ; contre
  // une autre eau, du fond au fond de la voisine, seulement s'ils ne se rejoignent pas — par l'eau la plus profonde
  // des deux, ou par `m` si son bord est DANS la voisine (recouvrement : le pan descend alors sous son fond, tourné
  // vers la voisine). null : pas de pan (fonds qui se rejoignent, ou bord sous une eau de rang plus haut). Noyée à
  // cheval (`cotes` : _cotesBord) : jusqu'au plus bas des deux sols du bord, le pan du creux reprend au-dessus.
  const SOL0 = [0, 0, false];
  function _bordEau(m, ax, az, bx, bz, cotes) {
    const W = m.eau.bordant, B = m.eau.base || 0, creux = m.eau.cheval && (cotes[0] || cotes[1]);
    const rive = creux ? [_solHote(m, ax, az, true), _solHote(m, bx, bz, true), false] : B ? [B, B, false] : SOL0;
    if (!W.length && !m.eau.dessus.length) return rive;
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
    if (l < 1e-9) return null;
    const nx = dz / l * EAU.sonde, nz = -dx / l * EAU.sonde, mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if (_eauCouvre(m, mx - nx, mz - nz)) return null;
    const o = _eauIci(W, mx + nx, mz + nz);
    if (!o) return rive;
    const ici = _solBassin(m, mx, mz, cotes && cotes[0]), la = _solBassin(o, mx + nx, mz + nz);
    const dessus = ici > la + 0.01 && _dansRing(o.ring, mx - nx, mz - nz);
    if (!(ici < la - 0.01) && !dessus) return null;
    return [_solBassin(o, ax + nx, az + nz), _solBassin(o, bx + nx, bz + nz), dessus];
  }

  // ── Géométrie ───────────────────────────────────────────────────────────────────────────────────────

  // Cases de la grille du bassin découpées à son contour → fn(sommets [[x, z]], triangles [[i, j, k]]) ; sous une eau
  // de rang plus haut, chaque triangle coupé à son contour (_eauDecoupe) : une seule surface, un seul fond.
  function _casesBassin(m, fn) {
    if (m.eau.dessus.length) {
      _casesBassinSeul(m, function (poly, tris) {
        tris.forEach(function (t) {
          _eauDecoupe(m, poly[t[0]], poly[t[1]], poly[t[2]]).forEach(function (T) { fn(T, [[0, 1, 2]]); });
        });
      });
    } else _casesBassinSeul(m, fn);
  }

  function _casesBassinSeul(m, fn) { _casesAnneau(m.ring, fn); }

  // Cases de la grille d'une masse (vue3d.js > _grilleMasse) posée sur le contour `ring` (m), découpées à lui.
  function _casesAnneau(ring, fn) {
    const g = _grilleMasse(ring);
    for (let i = 0; i < g.nx; i++) {
      for (let j = 0; j < g.nz; j++) {
        const c = _caseDe(g, i, j), poly = _decouperCase(ring, c[0], c[1], c[2], c[3]), tris = _trisCase(poly);
        if (tris.length) fn(poly, tris);
      }
    }
  }

  // Surface du bassin : à EAU.surface sous le sol où elle est posée (m.eau.base), maillée comme le fond ; chaque
  // sommet porte la profondeur locale (coordonnée de texture u, m) : teinte, opacité et ondes du matériau en
  // dépendent (_matSurface).
  // Contre une autre eau, la couleur de chaque sommet est fondue vers la sienne (_teinteEau).
  function _surfaceEau(lot, m, col) {
    const haut = [0, 1, 0], plein = m.eau.plein, fondu = m.eau.voisins.length > 0, B = m.eau.base || 0;
    let y = B - EAU.surface;
    _casesBassin(m, function (poly, tris) {
      // Noyée pleine (contrat : ciel qui descend) : au ras du plafond du lieu, à plat par case, au plus bas de ses
      // sommets (sous la dalle d'un entremêlé, jamais au-dessus de sa face).
      if (plein) y = Math.min.apply(null, poly.map(function (q) { return _hautNoye(q[0], q[1]); })) - EAU.surface;
      const pr = poly.map(function (q) { return (plein ? y + EAU.surface : B) - _solBassin(m, q[0], q[1]); });
      const cs = fondu ? poly.map(function (q) { return _teinteEau(m, q[0], q[1]); }) : null;
      tris.forEach(function (t) {
        const a = poly[t[0]], b = poly[t[1]], c = poly[t[2]];
        lot.tri([a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], haut, cs ? [cs[t[0]], cs[t[1]], cs[t[2]]] : col,
          [pr[t[0]], 0, pr[t[1]], 0, pr[t[2]], 0]);
      });
    });
  }

  // Rideaux d'eau du bassin `m`, là où l'eau s'arrête net à son contour : par morceaux de EAU.rive m, dans le lot de
  // surface (couleur `col`, profondeur du cran), du sol au bord (EAU.surface sous lui) au haut de l'eau. Noyée pleine
  // (contrat : ciel qui descend, « jamais ») : jusqu'au haut de l'eau du lieu (_hautNoye), sauf là où le dehors est
  // dans une autre eau pleine, à quelque sol qu'elle soit posée. Noyée à cheval (contrat : _partsEau) : jusqu'à sa
  // surface, là où son bord est dans le creux et que le creux continue dehors, sauf contre une eau du même sol.
  function _rideauxEau(lot, m, col) {
    const ring = m.ring, P = -m.H, plein = m.eau.plein;
    if (!plein && !m.eau.cheval) return;
    const W = plein ? _bassinsConnus().filter(function (n) { return n !== m && n.eau.plein; }) : m.eau.voisins;
    const haut = function (x, z) { return (plein ? _hautNoye(x, z) : m.eau.base) - EAU.surface; };
    const poser = function (a, b) {
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      if (l < 1e-6) return;
      // Contour de sens positif : l'extérieur du côté (dz, −dx).
      const ox = dz / l, oz = -dx / l, nb = Math.max(1, Math.ceil(l / EAU.rive));
      const cotes = _cotesBord(m, a[0], a[1], b[0], b[1]), creux = cotes[0] && cotes[1];
      if (!plein && !creux) return;
      const bas = function (x, z) { return (creux ? _solHote(m, x, z, true) : m.eau.base || 0) - EAU.surface; };
      for (let j = 0; j < nb; j++) {
        const ax = a[0] + dx * j / nb, az = a[1] + dz * j / nb;
        const bx = a[0] + dx * (j + 1) / nb, bz = a[1] + dz * (j + 1) / nb;
        const mx = (ax + bx) / 2 + ox * EAU.dehors, mz = (az + bz) / 2 + oz * EAU.dehors;
        const a0 = bas(ax, az), b0 = bas(bx, bz), a1 = haut(ax, az), b1 = haut(bx, bz);
        if ((a1 - a0 < 0.01 && b1 - b0 < 0.01) || _eauIci(W, mx, mz)) continue;
        lot.quad([ax, a0, az], [bx, b0, bz], [bx, b1, bz], [ax, a1, az], [ox, 0, oz], col,
          [P, 0, P, 0, P, 0, P, 0]);
      }
    };
    ring.forEach(function (a, i) {
      if (ring.ponts && ring.ponts[i]) return;
      _portionsPan(m, a, ring[(i + 1) % ring.length]).forEach(function (q) { poser(q[0], q[1]); });
    });
  }

  // Couleur de la surface du bassin `m` en (x, z) m → { r, g, b } (contrat : EAU, eaux voisines ; décision produit :
  // frontière fondue). Sa couleur (le canon, _couleurEau), mêlée à celle de chaque voisine à moins de EAU.fondu m du
  // bord commun : moitié-moitié au bord, en S jusqu'à la sienne seule à EAU.fondu m — continu d'un bassin à l'autre,
  // sur 2 × EAU.fondu m. Le bord commun est celui de l'eau de plus haut rang (ses morceaux partagés : c'est son contour
  // qu'on voit quand les deux se recouvrent ou qu'un joint a été comblé).
  function _teinteEau(m, x, z) {
    const E = m.eau, base = _couleurEau(m.z), c = { r: base.r, g: base.g, b: base.b };
    E.voisins.forEach(function (n) {
      const haut = E.rang > n.eau.rang ? m : n, bas = haut === m ? n : m, B = haut.eau.bords;
      let d = Infinity;
      for (let i = 0; i < B.length; i++) if (B[i][6] === bas) d = Math.min(d, _pied(B[i], x, z)[0]);
      if (d >= EAU.fondu) return;
      const w = 0.5 * (1 - _lisse(d / EAU.fondu)), o = _couleurEau(n.z);
      c.r += (o.r - c.r) * w; c.g += (o.g - c.g) * w; c.b += (o.b - c.b) * w;
    });
    return c;
  }

  // Ciel abaissé du bassin (_cielBassin), tourné vers le bas, coordonnées de texture du plafond (monde / SOL.m).
  // Sous un sol abaissé du niveau du dessus qui débouche ici, ouvert sur ses cases percées, avec les parois du puits
  // (contrat : EAU, débouché au-dessus d'une eau) ; au droit d'un passage qui monte, ouvert sur sa bouche, avec les
  // parois de son puits (contrat : EAU, passages ; `paroi` : _paroisPassage).
  function _cielEau(lot, m, paroi) {
    const g = SOL.m, Q = _passagesCiel(m), P = _puitsSur(m).concat(Q);
    const poser = function (a, b, c) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-9) return;
      if (ny > 0) { nx = -nx; ny = -ny; nz = -nz; }
      lot.tri(a, b, c, [nx / l, ny / l, nz / l], BLANC, [a[0] / g, a[2] / g, b[0] / g, b[2] / g, c[0] / g, c[2] / g]);
    };
    const haut = function (q) { return [q[0], _cielBassin(m, q[0], q[1]), q[1]]; };
    _casesBassin(m, function (poly, tris) {
      if (!P.length) {
        const v = poly.map(haut);
        tris.forEach(function (t) { poser(v[t[0]], v[t[1]], v[t[2]]); });
        return;
      }
      tris.forEach(function (t) {
        _horsPuits(P, [poly[t[0]], poly[t[1]], poly[t[2]]]).forEach(function (p) {
          const v = p.map(haut);
          for (let j = 1; j + 1 < v.length; j++) poser(v[0], v[j], v[j + 1]);
        });
      });
    });
    P.forEach(function (q) { if (Q.indexOf(q) >= 0) _paroisPassage(lot, paroi, m, q); else _paroisPuits(lot, m, q); });
  }

  // Zone d'eau `z` dessinée en bassins (un par part : _partsEau) dans les lots `L` { trous, fond, surface, ciel,
  // mouille, paroi } (_lotsEau) → contours (m) que l'appelant laisse à la nappe : tout le contour sans bassin, aucun si
  // tout est creusé. Le sol et le plafond du niveau (ou du voisin construit, e.bitsPlans) sont troués sur chaque
  // contour par le gabarit, comme un sol abaissé ; le plafond remplacé par le ciel qui suit le fond (noyée : en pierre
  // mouillée, lot `mouille`).
  function _eauCreusee(z, L) {
    const e = _e, b = _bassinsZone(z);
    if (!b.ms.length) return b.restes;
    if (!L || !L.trous || !L.fond || !L.surface) return [_anneau(z.points, e.sc)];
    const t0 = performance.now(), bits = e.bitsPlans || { sol: GABARIT.sol, plafond: GABARIT.plafond };
    const E = e.eau || (e.eau = {}), col = _couleurEau(z);
    b.ms.forEach(function (m) {
      const trou = function (bit, y) { _dessus(L.trous[bit] || (L.trous[bit] = new Lot()), m.ring, y, BLANC); };
      trou(bits.sol, 0);
      E.triangles = (E.triangles || 0) + _maillageMasse(L.fond, m, BLANC, true, SOL.m);
      _surfaceEau(L.surface, m, col);
      const ciel = m.eau.noyee ? L.mouille : L.ciel;
      if (ciel && (m.eau.noyee || m.eau.descend)) { trou(bits.plafond, e.hauteur); _cielEau(ciel, m, L.paroi || ciel); }
      if (m.eau.cheval) _frontSousEau(L.fond, m);
      _rideauxEau(L.surface, m, col);
    });
    E.dessinees = (E.dessinees || 0) + 1;
    E.ms = (E.ms || 0) + performance.now() - t0;
    return b.restes;
  }

  // Paroi de tube (x0, z0)-(x1, z1) m prolongée SOUS le sol jusqu'au fond des bassins du niveau qu'elle longe (le
  // fond passe sous les parois : sans elle, on verrait sous le mur) ; pierre mouillée, assombrie de EAU.mouille.
  // `col` : paroi unie à cette couleur (🧱 coupé), sinon coordonnées de texture en mètres comme la paroi.
  function _paroiSousEau(lot, x0, z0, x1, z1, col) {
    const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz);
    if (l < 1e-6) return;
    const fond = _fondEauSous(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1));
    if (!fond) return;
    const k = Math.max(1, Math.ceil(l / EAU.paroi)), n = [-dz / l, 0, dx / l], u0 = (x0 * dx + z0 * dz) / l;
    const base = col || BLANC, c = { r: base.r * EAU.mouille, g: base.g * EAU.mouille, b: base.b * EAU.mouille };
    // Haut de la paroi : le sol où l'eau est posée (0, ou le fond d'un creux : sous le sol du niveau, le sol abaissé
    // passe déjà sous les parois, ouvert jusqu'à son contour).
    let fa = fond(x0, z0), ha = fond.base(x0, z0);
    for (let j = 0; j < k; j++) {
      const ax = x0 + dx * j / k, az = z0 + dz * j / k, bx = x0 + dx * (j + 1) / k, bz = z0 + dz * (j + 1) / k;
      const fb = fond(bx, bz), hb = fond.base(bx, bz), ua = u0 + l * j / k, ub = u0 + l * (j + 1) / k;
      if (fa < ha - 0.01 || fb < hb - 0.01) {
        lot.quad([ax, fa, az], [bx, fb, bz], [bx, hb, bz], [ax, ha, az], n, c,
          col ? undefined : [ua, fa, ub, fb, ub, hb, ua, ha]);
        _e.eau = _e.eau || {};
        _e.eau.parois = (_e.eau.parois || 0) + 1;
      }
      fa = fb; ha = hb;
    }
  }

  // Fond (m, ≤ 0) des bassins du niveau qui touchent la boîte [x0, x1] × [z0, z1] m → fonction (x, z) : le plus bas
  // des fonds des bassins qui contiennent le point (hors de la part qu'une eau de rang plus haut leur prend), 0 hors
  // de toute eau ; `.base(x, z)` : le sol sec sous l'eau de ce fond (0, ou celui d'un creux : _solHote) ; null si aucun
  // bassin ne touche la boîte. Ce qui descend au fond : parois des tubes
  // (_paroiSousEau), faces du Comblé et de l'effondrement (par _fondSous).
  function _fondEauSous(x0, z0, x1, z1) {
    const L = _bassinsConnus();
    if (!L.length) return null;
    const B = L.filter(function (m) { return !(m.x1 < x0 || m.x0 > x1 || m.z1 < z0 || m.z0 > z1); });
    if (!B.length) return null;
    const ici = function (x, z) {
      let best = null, f = 0;
      for (let i = 0; i < B.length; i++) {
        const m = B[i];
        if (x < m.x0 || x > m.x1 || z < m.z0 || z > m.z1 || !_dansRing(m.ring, x, z) || _eauCouvre(m, x, z)) continue;
        const s = _solBassin(m, x, z);
        if (!best || s < f) { best = m; f = s; }
      }
      return best;
    };
    const fond = function (x, z) {
      const m = ici(x, z);
      return m ? Math.min(0, _solBassin(m, x, z)) : 0;
    };
    fond.base = function (x, z) { const m = ici(x, z); return m ? _solHote(m, x, z) : 0; };
    return fond;
  }

  // Sol le plus bas (m, ≤ 0) sous la boîte [x0, x1] × [z0, z1] m → fonction (x, z) : le fond d'un bassin
  // (_fondEauSous) ou le sol local d'un sol abaissé (rampes comprises, la règle de la nappe : _solDesMasses, un relevé
  // qui le couvre l'emporte), le plus bas des deux ; 0 ailleurs (rien sous le sol) ; null si ni bassin ni sol abaissé
  // ne touche la boîte. Ce qui y descend : faces du Comblé et de l'effondrement (vue3dObjets.js > _volumeCreuse).
  function _fondSous(x0, z0, x1, z1) {
    const eau = _fondEauSous(x0, z0, x1, z1);
    const M = _massesNappe().filter(function (m) { return !(m.x1 < x0 || m.x0 > x1 || m.z1 < z0 || m.z0 > z1); });
    if (!M.some(function (m) { return m.H < 0; })) return eau;
    const dans = [];
    return function (x, z) {
      dans.length = 0;
      for (let i = 0; i < M.length; i++) {
        const m = M[i];
        if (x >= m.x0 && x <= m.x1 && z >= m.z0 && z <= m.z1 && _dansRing(m.ring, x, z)) dans.push(m);
      }
      return Math.min(eau ? eau(x, z) : 0, dans.length ? _solDesMasses(dans, x, z) : 0);
    };
  }

  // ── Nappe d'une eau sans bassin ─────────────────────────────────────────────────────────────────────

  // Masses au sol du niveau de la scène (toutes : un filtre ≡ ne retire que le dessin), en cache par contexte
  // (niveau, hauteur, rendu, état des données : un voisin construit lit les siennes). Lues par la nappe et par le
  // fond du Comblé (_fondSous).
  function _massesNappe() {
    const e = _e, cle = (e.donnees ? e.donnees.empreinte : "") + "|" + e.niveau + "|" + e.hauteur + "|" + e.rendu;
    const C = e.nappeMasses || (e.nappeMasses = new Map());
    let l = C.get(cle);
    if (!l) {
      if (C.size >= EAU.caches) C.clear();
      l = [];
      _tab(window.getZones).concat(_tab(window.getAllEmbeddedZones)).forEach(function (z) {
        if (!z || z.type !== "masse-sol" || !_zoneSurNiveau(z, e.niveau)) return;
        const m = _masseDe(z);
        if (m) l.push(m);
      });
      C.set(cle, l);
    }
    return l;
  }

  // Sol (m) en (x, z) m des masses `dans` (celles qui couvrent ce morceau de nappe) : la règle de vue3d.js >
  // _masseSous, le plus haut des remblais, sinon le plus bas des sols abaissés ; 0 sans masse.
  function _solDesMasses(dans, x, z) {
    let haut = 0, bas = 0;
    for (let i = 0; i < dans.length; i++) {
      const s = _solMasseDe(dans[i], x, z);
      haut = Math.max(haut, s);
      bas = Math.min(bas, s);
    }
    return haut > 0 ? haut : bas;
  }

  // Triangle `t` ([x, z] m ×3) partagé en éventail à chaque sommet de `ring` pris strictement dedans : un coin de la
  // masse devient un sommet, la coupe par distance signée (_demiPoly) passe par lui au lieu de le rogner.
  function _eventailCoins(t, ring) {
    let tris = [t];
    for (let k = 0; k < ring.length; k++) {
      const q = ring[k], suite = [];
      tris.forEach(function (T) {
        const a = T[0], b = T[1], c = T[2];
        const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
        if (Math.abs(d) < 1e-12) { suite.push(T); return; }
        const u = ((b[1] - c[1]) * (q[0] - c[0]) + (c[0] - b[0]) * (q[1] - c[1])) / d;
        const v = ((c[1] - a[1]) * (q[0] - c[0]) + (a[0] - c[0]) * (q[1] - c[1])) / d;
        if (u > 1e-6 && v > 1e-6 && 1 - u - v > 1e-6) suite.push([a, b, q], [b, c, q], [c, a, q]);
        else suite.push(T);
      });
      tris = suite;
    }
    return tris;
  }

  // Morceau `q` { p : polygone convexe [x, z] m, dans : masses qui le couvrent } coupé au contour de la masse `m` →
  // morceaux dehors (même `dans`) et dedans (`dans` + m), poussés dans `out`.
  function _couperMasse(q, m, out) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    q.p.forEach(function (v) {
      x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); z0 = Math.min(z0, v[1]); z1 = Math.max(z1, v[1]);
    });
    if (m.x1 < x0 || m.x0 > x1 || m.z1 < z0 || m.z0 > z1) { out.push(q); return; }
    for (let j = 1; j + 1 < q.p.length; j++) {
      _eventailCoins([q.p[0], q.p[j], q.p[j + 1]], m.ring).forEach(function (T) {
        const s = T.map(function (v) { return _distSignee(m.ring, v[0], v[1]); });
        const hors = _demiPoly(T, s, true), dedans = _demiPoly(T, s, false);
        if (hors) out.push({ p: hors, dans: q.dans });
        if (dedans) out.push({ p: dedans, dans: q.dans.concat([m]) });
      });
    }
  }

  // ⚠️ contrat (décision produit) : une eau SANS bassin (sol en pente, masse au sol, fond impossible : _candidats) est
  // une nappe à EAU.nappe au-dessus du sol RÉEL, toujours visible, sans profondeur. Sur une masse au sol (sol abaissé
  // ou relevé, rampes comprises), chaque sommet est posé à son sol local (maille de la masse au sol) ; à cheval sur
  // un bord, la nappe est coupée au contour de la masse et fait la marche du front : ni enterrée dans un relevé, ni
  // en l'air au-dessus d'un abaissé. Sans masse sous le contour : à plat, à EAU.nappe au-dessus du sol du niveau
  // (galerie inclinée comprise). `ring` : contour (m) de l'eau ou de la part sans bassin (_eauCreusee), déjà découpé au
  // besoin (pièce du tube, vue3dObjets.js > _zoneGalerie).
  function _nappe(lot, ring, col) {
    if (ring.length < 3 || _niveauNoye(_e.niveau)) return;   // niveau noyé : la case l'emporte
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    ring.forEach(function (q) {
      x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]);
    });
    const M = _massesNappe().filter(function (m) { return !(m.x1 < x0 || m.x0 > x1 || m.z1 < z0 || m.z0 > z1); });
    if (!M.length) { _dessus(lot, ring, EAU.nappe, col); return; }
    const haut = [0, 1, 0];
    _casesAnneau(ring, function (poly, tris) {
      tris.forEach(function (t3) {
        let morceaux = [{ p: [poly[t3[0]], poly[t3[1]], poly[t3[2]]], dans: [] }];
        M.forEach(function (m) {
          const out = [];
          morceaux.forEach(function (q) { _couperMasse(q, m, out); });
          morceaux = out;
        });
        morceaux.forEach(function (q) {
          const v = q.p.map(function (s) { return [s[0], _solDesMasses(q.dans, s[0], s[1]) + EAU.nappe, s[1]]; });
          for (let j = 1; j + 1 < v.length; j++) lot.tri(v[0], v[j], v[j + 1], haut, col);
        });
      });
    });
  }

  // ── Matériaux ───────────────────────────────────────────────────────────────────────────────────────

  // Temps (s) partagé par les matériaux de l'eau, avancé à chaque image dessinée (_majEau).
  function _tempsEau() { return _e.eauTemps || (_e.eauTemps = { value: 0 }); }

  // ⚠️ contrat (rendu de la surface) : aucun motif périodique visible — huit trains d'ondes de directions étalées à
  // l'angle d'or (jamais deux à angle droit : leur somme dessinait un damier de « petits carrés »), longueurs de
  // 1,7 m à 0,1 m, coordonnées légèrement tordues ; chaque train s'efface quand sa longueur d'onde approche la taille
  // du pixel (`px`, m par pixel : fwidth), donc avec la distance et en rasant — ni moiré ni scintillement au loin,
  // une eau lisse et calme qui garde le reflet. Pas de texture : rien à filtrer.
  const HOULE = "uniform float ktaEauT;\nuniform float ktaEauHaut;\nvarying vec3 vKtaEauP;\nvarying float vKtaEauProf;\n" +
    "vec2 ktaOnde( vec2 p, float t, float px ) {\n" +
    "  vec2 g = vec2( 0.0 );\n" +
    "  p += 0.35 * vec2( sin( p.y * 0.61 + t * 0.23 ), sin( p.x * 0.53 - t * 0.19 ) );\n" +
    "  for ( int i = 0; i < 8; i++ ) {\n" +
    "    float f = float( i ), a = f * 2.39996 + 0.7, k = 3.7 * pow( 1.47, f );\n" +
    "    vec2 d = vec2( cos( a ), sin( a ) );\n" +
    "    float aa = 1.0 - smoothstep( 0.5, 1.4, k * px );\n" +
    "    g += d * cos( dot( p, d ) * k + t * sqrt( 9.81 * k ) * 0.3 + f * 1.7 ) * pow( 0.74, f ) * aa;\n" +
    "  }\n" +
    "  return g;\n}\n";
  const SOMMET = ["#include <common>", "#include <common>\nvarying vec3 vKtaEauP;\nvarying float vKtaEauProf;",
    "#include <begin_vertex>", "#include <begin_vertex>\nvKtaEauP = transformed;\nvKtaEauProf = uv.x;"];

  // Surface : couleur du sommet (bleu du cran, par le canon) foncée avec la profondeur locale, liseré clair à la
  // rive, normale ondulée (ktaOnde) qui fait danser le reflet de la lampe, Fresnel (plus opaque et plus brillante
  // en rasant), fond visible à travers une eau peu profonde ; vue d'en dessous, un miroir clair. Vue d'édition
  // (uniforme ktaEauHaut, posé par _majEau) : presque opaque et à peine foncée, la teinte du cran se lit d'en haut.
  // `prof` (m) donné : la surface d'un niveau noyé (_majEauNoyee) — plan unité mis à l'échelle, sans couleur ni
  // profondeur par sommet : profondeur `prof` partout, couleur du matériau, ondes en coordonnées du monde.
  function _matSurface(prof) {
    const plein = Number.isFinite(prof);
    const mat = new THREE.MeshPhongMaterial({ vertexColors: !plein, transparent: true, depthWrite: false,
      side: THREE.DoubleSide, shininess: 110, specular: new THREE.Color(0.6, 0.62, 0.66) });
    const T = _tempsEau(), haut = _e.eauHaut || (_e.eauHaut = { value: 0 });
    const sommet = plein ? "#include <begin_vertex>\nvKtaEauP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\n" +
      "vKtaEauProf = " + prof.toFixed(3) + ";" : SOMMET[3];
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.ktaEauT = T;
      sh.uniforms.ktaEauHaut = haut;
      sh.vertexShader = sh.vertexShader.replace(SOMMET[0], SOMMET[1]).replace(SOMMET[2], sommet);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + HOULE)
        .replace("#include <color_fragment>", "#include <color_fragment>\n" +
          "diffuseColor.rgb *= mix( 1.0, mix( 0.5, 0.9, ktaEauHaut ), smoothstep( 0.0, 1.5, vKtaEauProf ) );\n" +
          "diffuseColor.rgb += 0.12 * ( 1.0 - smoothstep( 0.0, 0.06, vKtaEauProf ) );")
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" +
          "float ktaPx = length( fwidth( vKtaEauP.xz ) );\n" +
          "vec2 ktaO = ktaOnde( vKtaEauP.xz, ktaEauT, ktaPx );\n" +
          "vec2 ktaG = ktaO * 0.05 * mix( 0.35, 1.0, smoothstep( 0.0, 0.5, vKtaEauProf ) );\n" +
          "normal = normalize( ( viewMatrix * vec4( normalize( vec3( -ktaG.x, 1.0, -ktaG.y ) ), 0.0 ) ).xyz ) * faceDirection;")
        .replace("#include <opaque_fragment>",
          "float ktaFres = pow( 1.0 - clamp( abs( dot( normal, normalize( vViewPosition ) ) ), 0.0, 1.0 ), 3.0 );\n" +
          "float ktaA = max( mix( 0.3, 0.88, smoothstep( 0.0, 1.0, vKtaEauProf ) ), 0.8 * ktaEauHaut );\n" +
          "ktaA = faceDirection > 0.0 ? mix( ktaA, 0.97, ktaFres ) : mix( 0.5, 0.95, ktaFres );\n" +
          "vec3 ktaReflet = reflectedLight.directSpecular * ktaFres * 2.0;\n" +
          // Reflet du faisceau : la lumière de la lampe (1re lumière ponctuelle de la scène) qui arrive sur l'eau,
          // un voile faible renvoyé selon Fresnel et des éclats rares aux crêtes des ondes (jamais une nappe blanche
          // près de soi) ; sous l'eau, la surface à peine éclairée.
          "#if NUM_SPOT_LIGHTS > 0\n" +
          "IncidentLight ktaL;\ngetSpotLightInfo( spotLights[ 0 ], geometryPosition, ktaL );\n" +
          "float ktaEclat = smoothstep( 1.3, 2.4, length( ktaO ) );\n" +
          "ktaReflet += ktaL.color * ( faceDirection > 0.0 ? ktaFres * ( 0.01 + 0.05 * ktaEclat ) : 0.006 );\n" +
          "#endif\n" +
          "outgoingLight += ktaReflet;\n" +
          "diffuseColor.a = max( ktaA, min( 1.0, dot( ktaReflet, vec3( 0.34 ) ) ) );\n" +
          "#include <opaque_fragment>");
      _eauSansRenvoi(sh);
      if (!plein) _enrichirEau(sh);
    };
    const cle = plein ? "kta-eau-surface-" + prof.toFixed(3) : "kta-eau-surface";
    mat.customProgramCacheKey = function () { return cle + _cleEau() + (plein ? "" : _cleEauEnrichie()); };
    return mat;
  }

  // Fond : le sol de pierre du niveau (copie du sol des galeries, sans gabarit), mouillé (assombri avec la
  // profondeur, teinté du bleu de l'eau : uniforme, le canon) et parcouru de caustiques animées (crêtes fines de
  // deux réseaux d'ondes croisés), multipliées à la couleur : visibles là où la lampe ou le jour éclairent, effacées
  // quand leurs crêtes deviennent plus fines que le pixel (loin, en rasant : sinon du moiré).
  function _matFond() {
    const mat = _e.mats.solGalerie.clone(), T = _tempsEau(), teinte = { value: new THREE.Color() };
    mat.stencilWrite = false;
    mat.stencilFunc = THREE.AlwaysStencilFunc;
    mat.side = THREE.DoubleSide;
    mat.userData.ktaTeinte = teinte;
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.ktaEauT = T;
      sh.uniforms.ktaEauTeinte = teinte;
      sh.vertexShader = sh.vertexShader.replace(SOMMET[0], "#include <common>\nvarying vec3 vKtaEauP;")
        .replace(SOMMET[2], "#include <begin_vertex>\nvKtaEauP = transformed;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float ktaEauT;\nuniform vec3 ktaEauTeinte;\n" +
          "varying vec3 vKtaEauP;")
        .replace("#include <color_fragment>", "#include <color_fragment>\n" +
          "float ktaProf = clamp( -vKtaEauP.y, 0.0, 2.0 );\n" +
          "vec2 ktaQ = vKtaEauP.xz * 2.6;\n" +
          "float ktaC = sin( ktaQ.x * 1.7 + sin( ktaQ.y * 1.3 + ktaEauT * 0.9 ) * 1.6 + ktaEauT * 0.7 );\n" +
          "ktaC += sin( ktaQ.y * 1.9 + sin( ktaQ.x * 1.1 - ktaEauT * 1.1 ) * 1.8 - ktaEauT * 0.5 );\n" +
          "ktaC += sin( ( ktaQ.x + ktaQ.y ) * 1.3 + sin( ( ktaQ.x - ktaQ.y ) * 0.9 + ktaEauT * 0.8 ) * 1.4 );\n" +
          "ktaC = pow( 1.0 - abs( ktaC ) / 3.0, 7.0 ) * smoothstep( 0.03, 0.35, ktaProf ) *\n" +
          "  ( 1.0 - smoothstep( 0.03, 0.09, length( fwidth( vKtaEauP.xz ) ) ) );\n" +
          "vec3 ktaT = mix( vec3( 1.0 ), ktaEauTeinte / max( 0.001, max( ktaEauTeinte.r, max( ktaEauTeinte.g, " +
          "ktaEauTeinte.b ) ) ), 0.25 + 0.45 * smoothstep( 0.0, 1.5, ktaProf ) );\n" +
          "diffuseColor.rgb *= ktaT * mix( 0.85, 0.5, smoothstep( 0.0, 1.5, ktaProf ) ) * ( 1.0 + 1.8 * ktaC );");
      _fondEnrichi(sh);
    };
    mat.customProgramCacheKey = function () {
      return "kta-eau-fond" + (_montre("eau") ? _cleEauEnrichie() + _cleEnrichi("sol") : "");
    };
    return mat;
  }

  // Rendu enrichi, effet `eau` : le fond reprend la pierre du sol du niveau (mêmes plages, mêmes taches), et n'est ni
  // teinté ni assombri à la rive — sans quoi le contour du bassin se lit sur le sol. Plus sombre en eau profonde ;
  // tête sous l'eau, il garde sa clarté.
  function _fondEnrichi(sh) {
    if (!_montre("eau")) return;
    _enrichirShader(sh, "sol");
    _eclairerFond(sh);
  }

  // Ciel d'une noyée : la pierre du plafond MOUILLÉE — carte et relief du plafond des galeries, couleur assombrie de
  // EAU.cielMouille, reflet brillant de la lampe (Phong) : depuis la rive, on lit l'eau qui monte au plafond, pas un
  // mur. Sans gabarit (le trou du plafond est posé sur son contour), double face.
  function _matCielMouille() {
    const mat = new THREE.MeshPhongMaterial({ side: THREE.DoubleSide, shininess: 70,
      specular: new THREE.Color(0.32, 0.36, 0.4) }), teinte = { value: new THREE.Color() };
    mat.userData.ktaTeinte = teinte;
    // Plus bas, plus mouillé : teinté du bleu de l'eau (le canon) en approchant de la surface et dessous.
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.ktaEauTeinte = teinte;
      sh.vertexShader = sh.vertexShader.replace(SOMMET[0], "#include <common>\nvarying vec3 vKtaEauP;")
        .replace(SOMMET[2], "#include <begin_vertex>\nvKtaEauP = transformed;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 ktaEauTeinte;\nvarying vec3 vKtaEauP;")
        .replace("#include <color_fragment>", "#include <color_fragment>\n" +
          "vec3 ktaT = ktaEauTeinte / max( 0.001, max( ktaEauTeinte.r, max( ktaEauTeinte.g, ktaEauTeinte.b ) ) );\n" +
          "diffuseColor.rgb *= mix( vec3( 1.0 ), ktaT * 0.6, smoothstep( 0.8, -0.3, vKtaEauP.y ) );");
      _eauSansRenvoi(sh);
    };
    mat.customProgramCacheKey = function () { return "kta-eau-ciel" + _cleEau(); };
    return mat;
  }

  // Matériaux de l'eau de la scène (faits à la première eau creusée, refaits avec la scène : _materiaux vide e.mats) ;
  // le fond suit la carte et la couleur du sol (🧱, Textures HD) à chaque appel, le ciel mouillé celles du plafond.
  function _matsEau() {
    const e = _e, M = e.mats;
    if (!M.eauVive) { M.eauVive = _matSurface(); M.fondEau = _matFond(); M.cielMouille = _matCielMouille(); }
    _suivreCartes(M.fondEau, M.solGalerie);
    const c = M.cielMouille, p = M.plafondGalerie, sombre = p.color.clone().multiplyScalar(EAU.cielMouille);
    if (c.map !== p.map || c.normalMap !== p.normalMap || !c.color.equals(sombre)) {
      c.map = p.map; c.normalMap = p.normalMap; c.color.copy(sombre); c.needsUpdate = true;
    }
    const s = typeof window.ktaResolveStyle === "function" ? window.ktaResolveStyle("zones", "eau", { flat: true }) : null;
    try {
      M.fondEau.userData.ktaTeinte.value.setStyle((s && s.fillColor) || "#888888");
      M.cielMouille.userData.ktaTeinte.value.copy(M.fondEau.userData.ktaTeinte.value);
    } catch (err) { /* teinte gardée */ }
    return M;
  }

  // Lots d'eau d'une tuile posés dans son groupe : fond (famille « sol », comme un sol abaissé), ciel abaissé, ciel
  // mouillé d'une noyée et parois des puits des passages (famille « plafond » : cachés en vue d'édition), surface
  // (transparente, après les opaques).
  // `ajouter` : la fonction de la tuile ; les maillages animés sont notés sur la tuile (t.eau : _eauEnVue).
  function _poserEau(t, groupe, L, ajouter) {
    t.eau = null;
    if (!L.surface.plein() && !L.fond.plein()) return;
    const M = _matsEau(), avant = groupe.children.length;
    ajouter(L.fond, M.fondEau, ORDRE_SOL, "sol");
    if (L.ciel.plein()) ajouter(L.ciel, _matsPente().plafond, 0, "plafond");
    if (L.mouille.plein()) ajouter(L.mouille, M.cielMouille, 0, "plafond");
    if (L.paroi && L.paroi.plein()) { _paroiTexturee(); ajouter(L.paroi, _e.mats.paroi, 0, "plafond"); }
    ajouter(L.surface, M.eauVive, 2, "eau");
    t.eau = groupe.children.slice(avant).filter(function (o) { return o.material === M.eauVive || o.material === M.fondEau; });
  }

  // Lots d'eau neufs d'une tuile (avec les trous du gabarit de la tuile).
  function _lotsEau(trous) {
    return { trous: trous, fond: new Lot(), surface: new Lot(), ciel: new Lot(), mouille: new Lot(), paroi: new Lot() };
  }

  // ── Animation ───────────────────────────────────────────────────────────────────────────────────────

  // De l'eau animée à l'écran ? Tête sous l'eau ou pieds dans un bassin : oui. Sinon un maillage d'eau d'une tuile
  // montrée (niveau actif, voisins) dans le champ de la caméra, à sa portée.
  function _eauEnVue() {
    const e = _e;
    if (!e || !e.mats || !e.mats.eauVive || e.perdu) return false;
    if (e.sousEau || e.dansEau) return true;
    const F = e.eauChamp || (e.eauChamp = { f: new THREE.Frustum(), m: new THREE.Matrix4(), s: new THREE.Sphere() });
    e.camera.updateMatrixWorld();   // la caméra vient d'être placée : sa matrice n'est refaite qu'au rendu
    F.f.setFromProjectionMatrix(F.m.multiplyMatrices(e.camera.projectionMatrix, e.camera.matrixWorldInverse));
    // 🩸 Les tuiles sont rangées dans une Map (vue3d.js > _indexer) : forEach, jamais un indice.
    const vue = function (tuiles) {
      let oui = false;
      tuiles.forEach(function (t) {
        if (oui || !t.eau || !t.obj || !t.obj.visible || t.obj.parent !== e.scene) return;
        for (let j = 0; j < t.eau.length && !oui; j++) {
          const o = t.eau[j];
          if (!o.visible || !o.geometry.boundingSphere) continue;
          F.s.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
          oui = F.f.intersectsSphere(F.s);
        }
      });
      return oui;
    };
    if (e.tuiles && vue(e.tuiles)) return true;
    return (e.voisins || []).some(function (v) { return !!v.tuiles && vue(v.tuiles); });
  }

  // À chaque image dessinée, avant le rendu : le temps des matériaux avance, l'image est datée, et l'on note si
  // de l'eau est en vue (la caméra vient d'être placée).
  function _majEau(ts) {
    const e = _e, E = e.eau || (e.eau = {});
    _majEauNoyee();
    if (!e.mats || !e.mats.eauVive) { E.vue = false; return; }
    _tempsEau().value = (ts / 1000) % 3600;
    if (e.eauHaut) e.eauHaut.value = e.vue === "plongee" ? 1 : 0;
    E.vue = _eauEnVue();
    E.dernier = performance.now();
    if (E.tic) { E.tic = false; E.images = (E.images || 0) + 1; }
  }

  // Surface d'un niveau actif noyé (contrat : niveau noyé) : le carré du plafond (vue3dTextures.js, e.plafond), posé à
  // EAU.surface sous lui, à sa place et à son échelle, testant le gabarit comme lui — troué là où il l'est (bouches,
  // débouchés : leur surface est dans leur lot ; dalle d'un entremêlé du dessus : l'eau s'arrête à sa face) ; en
  // galerie aussi (dans la roche, les parois le cachent). Caché en vue d'édition, comme le plafond : il couvrirait
  // le niveau.
  function _majEauNoyee() {
    const e = _e, oui = !!e.plafond && e.vue !== "plongee" && _niveauNoye(e.niveau);
    let me = e.eauNoyee;
    if (me && me.parent !== e.scene) me = e.eauNoyee = null;
    if (!oui) { if (me && me.visible) me.visible = false; return; }
    if (!e.mats.eauVive) _matsEau();   // l'animation (_eauEnVue) part de la surface des bassins
    const M = e.mats, P = M.plafond;
    if (!M.eauNoyee || M.eauNoyee.userData.prof !== e.hauteur) {
      if (M.eauNoyee) M.eauNoyee.dispose();
      M.eauNoyee = _matSurface(e.hauteur);
      M.eauNoyee.userData.prof = e.hauteur;
      ["stencilWrite", "stencilRef", "stencilFunc"].forEach(function (k) { M.eauNoyee[k] = P[k]; });
      // 🩸 Sans le bit de la transparence : sous un voisin montré en transparence, le plafond laisse la place à son
      // voile, l'eau du niveau reste.
      M.eauNoyee.stencilFuncMask = P.stencilFuncMask & ~GABARIT.transparence;
      if (me) me.material = M.eauNoyee;
    }
    M.eauNoyee.color.copy(_couleurEau(_eauNoyeeDe(e.niveau).z));
    if (!me) {
      me = e.eauNoyee = new THREE.Mesh(e.plafond.geometry, M.eauNoyee);
      me.renderOrder = 2;
      me.userData.famille = "eau";
      e.scene.add(me);
    }
    me.visible = true;
    me.position.set(e.plafond.position.x, e.hauteur - EAU.surface, e.plafond.position.z);
    me.scale.copy(e.plafond.scale);
    me.updateMatrixWorld();
  }

  // Boucle endormie (vue3d.js > _image) : de l'eau en vue redemande une image, par minuterie, EAU.ips fois par
  // seconde au plus (contrat : EAU, animation). Rien page cachée, mouvement réduit demandé, contexte perdu.
  function _planifierEau() {
    const e = _e, E = e && e.eau;
    if (!e || !E || !E.vue || E.minuterie || e.perdu || document.hidden || _mouvementReduit()) return;
    const attente = Math.max(0, 1000 / EAU.ips - (performance.now() - (E.dernier || 0)));
    E.minuterie = setTimeout(function () {
      E.minuterie = 0;
      if (_e !== e || document.hidden) return;
      E.tic = true;
      e.sale = true;
    }, attente);
  }

  // Minuterie de l'animation arrêtée (page cachée, vue fermée) ; la prochaine image dessinée la relance s'il y a lieu.
  function _arreterEau() {
    const E = _e && _e.eau;
    if (!E || !E.minuterie) return;
    clearTimeout(E.minuterie);
    E.minuterie = 0;
  }

  // ── Tête sous l'eau ─────────────────────────────────────────────────────────────────────────────────

  // Abaissement (m, ≥ 0) à AJOUTER à celui déjà appliqué (`baisse`, m : masse, chatière) en (x, z) m : la tête
  // plonge en proportion de la profondeur locale (_plongeeFond au centre), si bien que l'œil descend avec le fond,
  // sans à-coup, jusqu'à EAU.tete sous la surface (contrat : EAU). Note e.dansEau (pieds dans un bassin). Sur les
  // marches d'un colimaçon qui monte de l'eau (vue3d.js > _surColimacon) : en proportion de la hauteur des marches
  // sous la surface, la tête sort de l'eau en gravissant la vis (contrat : EAU, passages). Dans le creux d'une Noyée à
  // cheval : l'œil à la hauteur qu'il aurait dehors, au même point du profil, ou plus bas si le fond l'y met — la tête
  // ne remonte pas en passant le front.
  function _teteSousEau(x, z, baisse) {
    const e = _e, q = e.masses && e.masses.length && e.massesNiveau === e.niveau ? _masseSous(x, z) : null;
    const m = q && q.m && q.m.eau ? q.m : null;
    e.dansEau = m;
    e.poseEau = m ? _poseEau(m, x, z) : 0;
    if (!m || !(m.H < 0)) return 0;
    // Profondeur locale (≥ 0) sous la surface, posée à m.eau.base (fond d'un creux compris) ; celle du profil seul.
    const B = m.eau.base || 0, c = _surColimacon(), prof = B - (c ? Math.min(c.vu, B) : q.sol);
    const p = m.eau.cheval ? Math.min(prof, _profBassin(m, x, z)) : prof;
    return Math.max(0, _plongeeFond(m) * Math.min(1, p / -m.H) + p - prof - (baisse || 0));
  }

  // Hauteur d'yeux `y` (m, repère du niveau) en (x, z) m, lissée dans l'eau : la caméra ne monte ni ne descend de plus
  // de EAU.oeilPente m par mètre parcouru (berge à EAU.penteMax d'une zone courte, tête qui plonge ; noyée : sa pente,
  // m.eau.descente, plus forte si elle est courte, œil jamais au-dessus de son plafond) ;
  // arrêté plus de
  // EAU.oeilRepos s, elle rejoint sa hauteur à EAU.oeilVitesse m/s. Bornes : `bas` (sol + marge) et `haut` (ciel d'une
  // noyée), jamais franchies. Hors de l'eau, rattrapée, ou déplacée de plus de EAU.oeilSaut m d'un coup (placée,
  // niveau changé) : la hauteur exacte ; entrée d'un pas depuis plus haut (front d'un creux, à l'air ou d'une part de
  // l'eau à l'autre) : le plongeon ; hissé dans l'eau (_chuteDepuis) : la hauteur de la montée. Vue d'édition : jamais
  // lissée.
  function _lisserOeilEau(x, z, y, bas, haut, dy0) {
    const e = _e, L = e.oeilEau, t = performance.now(), m = e.dansEau;
    // Noyée : œil jamais au-dessus de sa descente anticipée (_descenteNoyee) ; depuis un bord commun avec une eau à
    // l'air, la sienne (_descentePartage) — le plus haut des deux, comme son ciel.
    const D = m && m.eau && m.eau.descente, DP = D && m.eau.descentePartage;
    // Sous un débouché qui perce ou au droit d'un passage qui monte : ciel ouvert, aucune descente anticipée (contrat :
    // EAU, débouché, passages).
    if (D && !_deboucheOuvert(x, z) && !_passageOuvert(x, z)) {
      let p = _plafondDe(D, _distRive(m, x, z));
      if (DP) p = Math.max(p, _plafondDe(DP, _distMorceaux(m.eau.cielSources, x, z)));
      y = Math.min(y, (dy0 || 0) + p);
    }
    // 🩸 Niveau changé (L.niveau) : la hauteur exacte, comme un saut. Un 🪜 garde la place : sorti d'une eau par
    // l'échelle, l'œil partait de sa hauteur dans l'eau, repère du niveau quitté, et se relevait lentement au-dessus.
    const autre = !!L && L.niveau !== e.niveau;
    // 🩸 Sur les marches d'un colimaçon (vue3d.js > _surColimacon) : la hauteur exacte, la vis est déjà lissée ;
    // bornée à EAU.oeilPente par mètre, la caméra traînait derrière les marches et sautait à la bascule de niveau.
    if (e.vue === "plongee" || _surColimacon() || (!e.dansEau && (!L || autre || Math.abs(L.y - y) < 1e-3))) {
      e.oeilEau = null;
      e.oeilAir = e.dansEau || e.vue === "plongee" ? null : { x: x, z: z, y: y, niveau: e.niveau };
      return y;
    }
    const base = m ? _poseEau(m, x, z) : L.base, monte = !!m && !!e.chute && e.chute.monte;
    const d = L && !autre && !monte ? Math.hypot(x - L.x, z - L.z) : Infinity;
    if (d > EAU.oeilSaut) {
      // ⚠️ contrat : entré dans l'eau d'un pas depuis plus haut (par-dessus le front du sol abaissé qui la porte : la
      // place est dans le bassin, rien ne chute, vue3dDeplacement.js > _chuteDepuis), la caméra plonge depuis sa
      // dernière hauteur à l'air, comme tombée d'un débouché (_plongerDansEau). 🩸 Posée d'un coup à sa hauteur dans
      // l'eau, elle sautait de toute la hauteur du front.
      const A = L || monte ? null : e.oeilAir;
      e.oeilAir = null;
      if (A && A.niveau === e.niveau && Math.hypot(x - A.x, z - A.z) <= EAU.oeilSaut && A.y - y > MASSE.marche) {
        e.oeilEau = { x: A.x, z: A.z, y: A.y, t: t, bouge: t, pente: EAU.oeilPente, plonge: true, niveau: e.niveau,
          base: base };
        return _lisserOeilEau(x, z, y, bas, haut, dy0);
      }
      e.oeilEau = { x: x, z: z, y: y, t: t, bouge: t, pente: EAU.oeilPente, niveau: e.niveau, base: base };
      return y;
    }
    // D'une eau à une autre posée plus bas (le front du creux entre deux parts, ou dans un siphon) : le même plongeon.
    if (base < L.base && L.y - y > MASSE.marche) L.plonge = true;
    L.base = base;
    if (d > 1e-4) L.bouge = t;
    if (m) L.pente = D ? Math.max(D.pente, DP ? DP.pente : 0) * 1.02 : EAU.oeilPente;
    let pas = (L.pente || EAU.oeilPente) * d;
    // 🩸 Rattrapage au repos compté depuis la fin du délai, pas depuis l'image d'avant : sinon une image lente
    // (0,4 s, WebKit sans carte graphique) ou la minuterie ci-dessous y ajoute le délai lui-même et la caméra saute
    // de tout son retard d'un coup.
    const repos = L.bouge + EAU.oeilRepos * 1000;
    if (t > repos) pas += EAU.oeilVitesse * (t - Math.max(L.t, repos)) / 1000;
    // Plongeon (_plongerDansEau) : jusqu'à sa hauteur dans l'eau à EAU.plongeon m/s, sans attendre le repos.
    if (L.plonge) pas = Math.max(pas, EAU.plongeon * (t - L.t) / 1000);
    const cible = Math.max(Math.min(y, haut), Math.min(bas, haut));
    let v = L.y + Math.max(-pas, Math.min(pas, y - L.y));
    v = Math.max(Math.min(v, haut), Math.min(bas, haut));
    L.cible = cible;
    // 🩸 Le lissage fait ses images lui-même tant que l'œil n'est pas arrivé (cible bornée : une hauteur hors des
    // bornes ne s'atteint jamais) : sans eau animée (mouvement réduit), la boucle s'endormait à mi-chemin, l'œil
    // suspendu jusqu'au prochain geste. Pendant le délai de repos, rien ne bouge : une seule minuterie à sa fin, pas
    // d'images ; arrivé, plus rien n'en redemande (la boucle se rendort).
    if (Math.abs(v - cible) < 1e-3) L.plonge = false;
    else if (L.plonge || t > repos) e.sale = true;
    else if (!L.reveil) {
      L.reveil = setTimeout(function () {
        L.reveil = 0;
        if (_e === e && e.oeilEau === L) e.sale = true;
      }, repos - t + 1);
    }
    L.x = x; L.z = z; L.t = t; L.y = v;
    return v;
  }

  // Arrivée dans une eau par un débouché (vue3d.js > _suivreDebouche), la caméra à `y` m (repère du niveau, sa hauteur
  // en tombant) : elle plonge de là jusqu'à sa hauteur dans l'eau, à EAU.plongeon m/s (_lisserOeilEau), jamais posée
  // d'un coup. Pieds hors d'un bassin ou vue d'édition : rien.
  function _plongerDansEau(y) {
    const e = _e, x = e.pos.x / e.sc, z = e.pos.y / e.sc;
    const q = e.masses && e.masses.length ? _masseSous(x, z) : null;
    if (e.vue === "plongee" || !q || !q.m || !q.m.eau || !Number.isFinite(y)) return;
    const t = performance.now();
    e.oeilEau = { x: x, z: z, y: y, t: t, bouge: t, pente: EAU.oeilPente, plonge: true, niveau: e.niveau };
  }

  // Ciel (m) d'une noyée sous les pieds en (x, z) m ; Infinity ailleurs, sous un débouché qui perce et au droit d'un
  // passage qui monte (ciel ouvert : contrat EAU, débouché, passages) — borne de _lisserOeilEau.
  function _cielIci(x, z) {
    const m = _e.dansEau;
    if (!m || !m.eau || !m.eau.noyee || _deboucheOuvert(x, z) || _passageOuvert(x, z)) return Infinity;
    return _cielBassin(m, x, z);
  }

  // Caméra placée à `y` m (repère du niveau), à hauteur d'yeux : sous la surface d'un bassin, la vue passe sous
  // l'eau (brouillard, lampe : _appliquerPortee relit e.sousEau) ; au-dessus, elle en sort.
  // Niveau noyé (contrat : niveau noyé) : sous l'eau tant que l'œil est sous le haut de son eau (_hautNoye) ; au-dessus
  // (en montant un passage, sous un débouché), hors de l'eau.
  function _majSousEau(y) {
    const e = _e;
    let sous = null;
    if (e.vue !== "plongee") {
      const D = e.dansEau, x = e.pos.x / e.sc, z = e.pos.y / e.sc;
      if (D && y < (D.eau && D.eau.plein ? _hautNoye(x, z) : D.eau.base || 0) - EAU.surface) sous = D;
      else if (_niveauNoye(e.niveau) && y < _hautNoye(x, z) - EAU.surface) {
        sous = _eauNoyeeDe(e.niveau);
      }
    }
    if (sous === (e.sousEau || null)) return;
    e.sousEau = sous;
    const E = e.eau || (e.eau = {});
    if (sous) E.plongees = (E.plongees || 0) + 1; else E.sorties = (E.sorties || 0) + 1;
    _appliquerPortee();
  }

  // Surface (m, repère du niveau) de l'eau qui porte la place de l'œil (x, z) m ; null à sec.
  function _surfaceIci(x, z) {
    const D = _e.dansEau;
    if (D && D.eau) return (D.eau.plein ? _hautNoye(x, z) : D.eau.base || 0) - EAU.surface;
    return _niveauNoye(_e.niveau) ? _hautNoye(x, z) - EAU.surface : null;
  }

  // Sous l'eau → { couleur (THREE.Color : le bleu du bassin assombri de EAU.sombre), near, far (m) } du brouillard ;
  // null à l'air.
  function _brumeEau() {
    const e = _e, m = e && e.sousEau;
    if (!m) return null;
    const c = (e.brumeEau || (e.brumeEau = new THREE.Color())).copy(_couleurEau(m.z)).multiplyScalar(EAU.sombre);
    return { couleur: c, near: EAU.brume[0], far: EAU.brume[1] };
  }

  // Relevé du checkup (etat().eau).
  function _etatEau() {
    const e = _e, E = e.eau || {}, x = e.pos.x / e.sc, z = e.pos.y / e.sc;
    const q = e.masses && e.masses.length ? _masseSous(x, z) : null, m = q && q.m && q.m.eau ? q.m : null;
    return {
      bassins: (e.masses || []).filter(function (b) { return !!b.eau; }).map(function (b) {
        return { uid: b.z.uid || null, cran: b.eau.cran, fond: +b.H.toFixed(3), base: +(b.eau.base || 0).toFixed(3),
          voulu: b.eau.voulu, borne: !!b.borne,
          cheval: b.eau.cheval, court: !!b.eau.court, berge: +b.eau.berge.toFixed(3), rives: b.eau.rives.length,
          noyee: b.eau.noyee,
          pentes: b.eau.pentes.length,
          plein: b.eau.plein, descend: b.eau.descend,
          partages: b.eau.partages, transitions: b.eau.transitions.length, cielSources: b.eau.cielSources.length,
          dessus: b.eau.dessus.length, cielBerge: +b.eau.cielBerge.toFixed(3),
          plongee: +_plongeeFond(b).toFixed(3), oeilPente: b.eau.descente ? +b.eau.descente.pente.toFixed(3) : null,
          couleur: "#" + _couleurEau(b.z).getHexString(),
          ciel: b.eau.ciel === null ? null : +b.eau.ciel.toFixed(3) };
      }),
      ici: m ? { uid: m.z.uid || null, fond: +q.sol.toFixed(3), ciel: +_cielBassin(m, x, z).toFixed(3),
        teinte: (function (c) { return [+c.r.toFixed(4), +c.g.toFixed(4), +c.b.toFixed(4)]; })(_teinteEau(m, x, z)) } : null,
      sous: !!e.sousEau, plongees: E.plongees || 0, sorties: E.sorties || 0, cielMode: _cielEauMode(),
      noye: _niveauNoye(e.niveau) ? { haut: +_hautNoye(x, z).toFixed(3),
        surface: !!(e.eauNoyee && e.eauNoyee.visible) } : null,
      dessinees: E.dessinees || 0, triangles: E.triangles || 0, parois: E.parois || 0, puits: E.puits || 0,
      passages: E.passages || 0,
      ms: +(E.ms || 0).toFixed(1),
      anime: { vue: !!E.vue, minuterie: !!E.minuterie, images: E.images || 0, ips: EAU.ips,
        temps: +_tempsEau().value.toFixed(3) },
      oeil: e.oeilEau ? { y: +e.oeilEau.y.toFixed(4), plonge: !!e.oeilEau.plonge,
        cible: Number.isFinite(e.oeilEau.cible) ? +e.oeilEau.cible.toFixed(4) : null } : null,
      materiaux: !!(e.mats && e.mats.eauVive),
      boucleImages: _boucle().images
    };
  }

  Object.assign(V, { EAU, HOULE, _arreterEau, _bassinsDuNiveau, _bordEau, _brumeEau, _casesAnneau, _cielBassin,
    _cotesBord, _eauCouvre, _portionsPan, _poseEau,
    _eauCreusee, _eauDecoupe, _eauNoyeeDebouche, _eauNoyeePassage, _eauxDuNiveau, _eauxSousDebouche,
    _etatEau, _cielIci,
    _fondEauNiveau, _horsEaux, _lisserOeilEau, _niveauNoye, _solHorsEaux,
    _lotsEau, _majEau, _majSousEau, _paroiSousEau, _passageOuvert, _fondSous, _nappe, _planifierEau, _plongerDansEau, _surfaceIci,
    _majCielEau, _matsEau, _poserEau, _solBassin, _teteSousEau, reglerCielEau });
})();
