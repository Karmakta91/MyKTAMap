/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dInterface.js — interface de la vue 3D : menus de la rangée du haut (⭐, ↶), fiches des POI et des objets
// (celles de la carte, utils.js), résultat de la recherche, place libre montrée à l'équipe, DOM et écouteurs de la
// vue (aucun script en ligne), tuile des réglages ⚙️, hauteur des galeries, fenêtres de l'app au-dessus de la vue et
// clavier. Partie de la vue 3D : espace partagé et contrats en tête de vue3d.js.

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { BRUIT_CAP, GESTE, PASSAGE, POINTS, PORTEE, RAFALE, REGLAGE_LAMPE, _allerNiveau, _annoncerNiveau, _auDessus,
    _coince, _estLigne, _fmtNiveau, _gererVolumes, _lampeEnVigueur, _lancerGeste, _libererVolume, _majItiPentes,
    _majCielEau, _majLampe, _majLimiter, _majMarqueursIti, _majNiveauEdition, _majNiveauxVus, _majPassage, _majPortee,
    _memeObjet, _passerEnLibre, _pentesDuNiveau, _pointLibre, _premierTag, _rattacher, _refaireTuiles, _reindexer,
    _retrouver, _t, _tab, _toast, _volumesPentes, basculerRendu, surPlace } = V;
  // Définis dans un fichier chargé après celui-ci : liés à la fin du chargement (V.aLier).
  let DESSIN, DESSIN_AVALER, GROUPES_DESSIN, _ajusterAnnuler, _ajusterFermerMenu, _ajusteur, _appliquerFichesObjets,
    _appliquerGuidage, _majQualite, _arreterSurvol, _demonter, _dessinActif, _dessinPermis, _lecteurs,
    _lignesSol, _majApercu, _majBarreDessin, _majBarreSurvol, _majBoutonAddons, _majPlanSol, _majRechercheHaut,
    _majRepere, _majSousHaut, _monterMiniCarte, _monterOutils, _noterFin, _objetEnCours, _objetVu, _outilArme,
    _permisGreffe, _placerMenuAjuster, _rayonEcran, _refusDessin, _retenirEdition, _suivrePermisDessin, fermer,
    suivre, _hebergerBandeau, _monterMesure;
  V.aLier.push(function () { ({ DESSIN, DESSIN_AVALER, GROUPES_DESSIN, _ajusterAnnuler, _ajusterFermerMenu,
    _ajusteur, _appliquerFichesObjets, _appliquerGuidage, _majQualite, _arreterSurvol, _demonter,
    _dessinActif, _dessinPermis, _lecteurs, _lignesSol, _majApercu, _majBarreDessin, _majBarreSurvol,
    _majBoutonAddons, _majPlanSol, _majRechercheHaut, _majRepere, _majSousHaut, _monterMiniCarte, _monterOutils,
    _noterFin, _objetEnCours, _objetVu, _outilArme, _permisGreffe, _placerMenuAjuster, _rayonEcran, _refusDessin,
    _retenirEdition, _suivrePermisDessin, fermer, suivre, _hebergerBandeau,
    _monterMesure } = V); });
  let THREE = V.THREE;
  V.suivreEtat("THREE", function (v) { THREE = v; });
  let _derniereMontre = V._derniereMontre;
  V.suivreEtat("_derniereMontre", function (v) { _derniereMontre = v; });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });
  let _gesteAnime = V._gesteAnime;
  V.suivreEtat("_gesteAnime", function (v) { _gesteAnime = v; });

  const HAUTEUR_DEFAUT = 2;         // m, comme ⛏️ Volume exploité
  const HAUTEUR_REGLAGE = { min: 1.5, max: 20 };  // m, bornes du réglage ⛏️ (20 m : rarement au-delà, décision produit)
  const OEIL = 1.6;                 // m
  // « Voir sur la carte » : surbrillance du contour sur la carte (ms) ; dernier objet montré (checkup).
  const SURBRILLANCE_MS = 5000;

  // ── Menus de la rangée du haut (⭐, ↶) : un seul ouvert, sous son bouton, jamais avec la tuile ⚙️ ──
  function _fermerMenuHaut() {
    const e = _e, m = e && e.menuHaut;
    if (!m) return false;
    m.el.remove();
    m.bouton.setAttribute("aria-expanded", "false");
    e.menuHaut = null;
    return true;
  }

  function _ouvrirMenuHaut(quel) {
    const e = _e;
    if (!e) return false;
    const bouton = quel === "favoris" ? e.boutonFavoris : e.boutonHistorique;
    const deja = !!e.menuHaut && e.menuHaut.quel === quel;
    _fermerMenuHaut();
    if (deja || !bouton || bouton.hidden) return false;
    _basculerReglages(false);
    const el = document.createElement("div");
    el.className = "kta-v3d-menu-haut";
    el.setAttribute("role", "menu");
    el.setAttribute("aria-label", bouton.title);
    e.ov.appendChild(el);
    e.menuHaut = { quel: quel, el: el, bouton: bouton };
    bouton.setAttribute("aria-expanded", "true");
    _remplirMenuHaut();
    // Sous le bouton, aligné sur son bord gauche, sans sortir de la vue à droite.
    const r = bouton.getBoundingClientRect(), o = e.ov.getBoundingClientRect();
    el.style.top = Math.round(r.bottom - o.top + 6) + "px";
    el.style.left = Math.round(Math.max(10, Math.min(r.left - o.left, o.width - el.offsetWidth - 10))) + "px";
    return true;
  }

  function _remplirMenuHaut() {
    const e = _e, m = e && e.menuHaut;
    if (!m) return;
    m.el.textContent = "";
    const ligne = function (action, ico, texte, titre) {
      const b = _bouton(m.el, "kta-v3d-menu-ligne", texte, titre || texte, action, ico);
      b.setAttribute("role", "menuitem");
      return b;
    };
    if (m.quel === "historique") {
      const H = window.HistoryManager;
      ligne("annuler", "undo-2", _t("vue3d.annuler"), _t("ui.subaction.undo")).disabled = !(H && H.canUndo());
      ligne("retablir", "redo-2", _t("vue3d.retablir"), _t("ui.subaction.redo")).disabled = !(H && H.canRedo());
      return;
    }
    const favs = window.Favoris ? window.Favoris.getAll() : [];
    if (!favs.length) {
      const v = document.createElement("p");
      v.className = "kta-v3d-menu-vide";
      v.textContent = _t("ui.favoris.empty");
      m.el.appendChild(v);
      return;
    }
    favs.forEach(function (f, i) {
      const b = ligne("favori", null, f.nom || f.pointId || "?");
      b.dataset.favori = String(i);
      const url = typeof window.getIconUrlForPoint === "function" ? window.getIconUrlForPoint({ tags: [f.tag] }) : null;
      if (url) {
        const img = document.createElement("img");
        img.src = url; img.alt = ""; img.className = "kta-v3d-menu-icone";
        b.insertBefore(img, b.firstChild);
      }
    });
  }

  // ↶ / ↷ : l'historique de la carte (historyManager.js) ; le menu reste ouvert pour enchaîner.
  function _historique(sens) {
    const H = window.HistoryManager;
    if (!H) return false;
    const peut = sens === "annuler" ? H.canUndo() : H.canRedo();
    if (!peut) {
      _toast(_t(sens === "annuler" ? "ui.toast.nothingUndo" : "ui.toast.nothingRedo"), "info");
    } else if (sens === "annuler") H.undo(); else H.redo();
    _remplirMenuHaut();
    if (_e) _e.sale = true;
    return peut;
  }

  // Favori choisi : comme un résultat 🔍 (allerA), sur le point retrouvé par son uid (sinon nom et coordonnées) ;
  // introuvable, sur sa place enregistrée.
  function _allerFavori(i) {
    const f = window.Favoris && window.Favoris.getAll()[i];
    _fermerMenuHaut();
    if (!f || !_e) return false;
    if (!_permisGreffe("fiches")) { _toast(_t("vue3d.rechercheGreffe"), "info"); return false; }
    const pts = _tab(window.getEditorPoints).concat(_tab(window.getAllEmbeddedPoints));
    const p = pts.filter(function (q) {
      if (f.pointUid && q.uid) return q.uid === f.pointUid;
      return String(q.id || q.name || "") === String(f.pointId || "") && q.x === f.x && q.y === f.y;
    })[0];
    const item = p || { id: f.pointId || f.nom || "", name: f.nom || "", x: f.x, y: f.y, tags: f.tag ? [f.tag] : [] };
    return allerA({ kind: "point", item: item, layerId: f.layerId || null });
  }

  function _majDessin() {
    const e = _e, d = e.dessin;
    _majRechercheHaut();
    if (!d || !d.barre) return;
    _suivrePermisDessin();
    if (!_dessinPermis()) {
      _ajusterAnnuler();
      _ajusterFermerMenu();
      const A = _ajusteur();
      if (A && A.insertionEnCours()) A.terminerInsertion();
    } else _placerMenuAjuster();
    const G = window._groupes || {}, o = _outilArme();
    const trk = window._groupes && window._groupes.tracker && window._groupes.tracker.btnPrincipal;
    let sig = (_dessinPermis() ? "1" : "0") + (d.planSol ? "1" : "0") + e.niveau +
      (trk ? trk.className + trk.innerHTML : "") +
      (o ? o.famille + ":" + o.type : "") + "|" +
      (typeof window.ktaOutilsOuverts === "function" ? window.ktaOutilsOuverts() || "" : "");
    GROUPES_DESSIN.forEach(function (g) {
      const b = G[g] && G[g].btnPrincipal;
      if (b) sig += "|" + b.className + b.innerHTML;
    });
    if (sig !== d.sig) {
      d.sig = sig;
      _majBarreDessin();
      // ⚠️ contrat (décision produit) : le rendu galerie ne dessine aucune structure ; armer un outil de structure y
      // passe en mixte (retenu par plan, comme un toucher du bouton), un toast le dit : on voit ce qu'on dessine.
      // Rendu imposé par une greffe : basculerRendu refuse, rien n'est dit.
      if (_dessinPermis() && o && o.famille === "structures" && e.rendu === "galerie" &&
          basculerRendu("mixte") === "mixte") {
        d.renduBascule = "mixte";
        _toast(_t("vue3d.dessin.renduMixte"), "success");
      }
    }
    // Objet fini autrement que par un toucher (✅ du panneau, annulation) : la reconstruction qui suit est locale.
    const cur = o && o.famille !== "mesure" ? _objetEnCours(o.famille) : null;
    if (d.suivi && d.suivi !== cur) _noterFin(d.suivi);
    d.suivi = cur;
    _majApercu(false);
    _majPlanSol();
    _majBandeauMesure();
  }

  // Bandeau fixe de la mesure 📐 (outil de mesure armé) : les lignes du libellé de la carte (measure.js >
  // _afficherMesureValeur : distance totale, surface, ou l'invite du mode actif), mêmes clés et mêmes formats
  // (formatDistance à 2 décimales, formatSurface à 1), relues à chaque sommet. Caché outil désarmé.
  function _majBandeauMesure() {
    const e = _e, b = e.bandeauMesure;
    if (!b) return;
    const o = _outilArme(), lignes = [];
    if (_dessinActif() && o && o.famille === "mesure") {
      const mD = _tab(window.getMeasurePoints), mS = _tab(window.getMeasurePointsSurface);
      if (mD.length && typeof window.calculDistance === "function" && typeof window.formatDistance === "function") {
        lignes.push(["distance", "ruler", _t("measure.label.distance",
          { val: window.formatDistance(window.calculDistance(), 2) })]);
      }
      if (mS.length && typeof window.calculSurface === "function") {
        const m2 = window.calculSurface();
        lignes.push(["surface", "square-dashed", _t("measure.label.surface", { val: typeof window.formatSurface === "function"
          ? window.formatSurface(m2, 1) : Math.round(m2) + " m²" })]);
      }
      if (!lignes.length) {
        lignes.push([o.type, o.type === "surface" ? "square-dashed" : "ruler",
          _t(o.type === "surface" ? "measure.hint.surface" : "measure.hint.distance")]);
      }
    }
    const sig = lignes.map(function (l) { return l.join("|"); }).join(";") + "|" + (o ? o.type : "");
    if (sig === e.mesureSig) return;
    e.mesureSig = sig;
    b.textContent = "";
    lignes.forEach(function (l) {
      const ligne = document.createElement("div");
      ligne.className = "kta-v3d-mesure-ligne" + (o && l[0] === o.type ? " kta-v3d-mesure-active" : "");
      _poserIcone(ligne, l[1], l[2]);
      b.appendChild(ligne);
    });
    b.hidden = !lignes.length;
  }

  // Groupe touché dans la barre : son panneau 2D, ancré au bouton ; retouché, fermé. Groupe grisé (lecture seule) :
  // le refus de la carte (ktaEditionRefusee le dit), rien d'ouvert.
  function _ouvrirOutil(groupe, ancre) {
    const g = window._groupes && window._groupes[groupe];
    if (!g || typeof window.ktaOuvrirOutils !== "function") return false;
    if (g.btnPrincipal.classList.contains("kta-outil-lecture-seule") &&
        typeof window.ktaEditionRefusee === "function" && window.ktaEditionRefusee()) return false;
    _e.dessin.sig = null;
    // Bouton seul (✏️ ajout de point) : son geste de la barre 2D, qui arme ou désarme (un seul outil armé).
    if (!g.useFlyout && !g.useModal && !(g.sousActionsConfig && g.sousActionsConfig.length)) {
      if (window.ktaOutilsOuverts()) window.ktaFermerOutils();
      g.btnPrincipal.click();
      return true;
    }
    if (window.ktaOutilsOuverts() === groupe) { window.ktaFermerOutils(); return false; }
    window.ktaOuvrirOutils(groupe, { ancre: ancre });
    return true;
  }

  // Point du sol sous le doigt (rayon posé par _rayonEcran) : le plan du sol y = 0, toujours → { x, y (px plan), dist
  // (m) } ou null (rayon vers le ciel).
  // ⚠️ contrat (décision produit) : jamais la surface d'un objet. Le dessus d'un pilier, le haut d'une paroi de tube ou
  // d'un mur touchés donnaient un sommet décalé du doigt d'autant que l'objet est haut (jusqu'à 1,3 m mesuré en vue
  // inclinée), alors que l'aperçu et le plan au sol se dessinent au sol, sous le doigt : on pose où l'on voit le trait.
  // Le plan est mathématique, aucun maillage requis : hors galerie (rendu Galerie, fond noir), au-delà du carré de sol
  // ou de la portée, le point visé se pose quand même.
  // ⚠️ contrat (décision produit) : un sol visé hors de l'image du plan (vue dézoomée : le bas ou un coin de l'écran
  // déborde) est refusé avec un toast, jamais ramené sur le bord (le sommet partait sans prévenir jusqu'à 100 m du
  // doigt). Plan sans dimensions connues : tout passe.
  function _dansPlan(v) {
    const W = window.PLAN_CONFIG && window.PLAN_CONFIG.plan ? Number(window.PLAN_CONFIG.plan.imageWidth) : 0;
    const H = window.APP_CONFIG ? Number(window.APP_CONFIG.imageHeight) : 0;
    return !(W > 0 && (v.x < 0 || v.x > W)) && !(H > 0 && (v.y < 0 || v.y > H));
  }

  function _pointSol() {
    const e = _e;
    const q = e.rayon.ray.intersectPlane(e.planSol0 || (e.planSol0 = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)),
      new THREE.Vector3());
    if (!q) return null;
    return { x: q.x * e.sc, y: q.z * e.sc, dist: q.distanceTo(e.camera.position) };
  }

  // Rayon d'aimantation des tracés de la carte (APP_CONFIG.snapDrawPx, px d'écran ; `pxVoulu` à la place s'il est donné)
  // à la profondeur `dist` (m) → px plan.
  function _tolerancePlan(dist, pxVoulu) {
    const e = _e, cfg = window.APP_CONFIG || {}, r = e.cv.getBoundingClientRect();
    const px = pxVoulu > 0 ? pxVoulu : Number.isFinite(cfg.snapDrawPx) && cfg.snapDrawPx > 0 ? cfg.snapDrawPx : 14;
    if (!r.height) return undefined;
    return px * 2 * dist * Math.tan(e.camera.fov * Math.PI / 360) / r.height * e.sc;
  }

  // Un toucher, outil armé : le geste de la carte au point du sol touché (voir l'en-tête de la section). Le toucher qui
  // ferme le panneau d'un groupe est avalé (comme la carte : interface.js > _onDocClickFlyout).
  function _poserSommet(cx, cy) {
    const e = _e, d = e.dessin, o = _outilArme();
    if (performance.now() < d.avaleJusqua) {
      _refusDessin("toucher avalé : il refermait le panneau de l'outil (" + DESSIN_AVALER + " ms)");
      return true;
    }
    if (!o || !window.map || typeof window.convertCoord !== "function" || !_rayonEcran(cx, cy)) {
      _refusDessin(!o ? "aucun outil armé" : !window.map ? "carte absente" : "canvas de taille nulle");
      return false;
    }
    const v = _pointSol();
    if (!v) {
      _refusDessin("aucun sol sous le pointeur (rayon vers le ciel)");
      _toast(_t("vue3d.dessin.horizon"), "info");
      return false;
    }
    if (!_dansPlan(v)) {
      _refusDessin("sol visé hors de l'image du plan");
      _toast(_t("vue3d.dessin.horsPlan"), "info");
      return false;
    }
    let x = v.x, y = v.y;
    const cur = _objetEnCours(o.famille);
    const poly = !!cur && (o.famille === "zones" || (o.famille === "structures" && !_estLigne(cur.type)));
    if (poly && cur.points.length >= 3) {
      const p0 = cur.points[0];
      if (Math.hypot(x - p0.x, y - p0.y) <= DESSIN.premier * e.sc) { x = p0.x; y = p0.y; }
    }
    const cfg = window.APP_CONFIG || {}, avant = cfg.activeLevel, niv = e.niveau;
    const ev = { latlng: L.latLng(window.convertCoord(x, y)), ktaVue3D: true, ktaTolerancePlan: _tolerancePlan(v.dist) };
    const t0 = performance.now();
    if (cfg.multiLevel === true && Number.isInteger(niv)) cfg.activeLevel = niv;
    try {
      window.map.fire("mousedown", ev);
      window.map.fire("click", ev);
    } catch (err) {
      console.warn("[Vue3D] sommet non posé :", err && err.message);
    } finally {
      cfg.activeLevel = avant;
    }
    d.poses++;
    d.refus = null;
    d.msPoses.push(performance.now() - t0);
    if (d.msPoses.length > 50) d.msPoses.shift();
    // Objet fini (re-toucher du 1er sommet) : la scène est refaite à l'image suivante, sans attendre la fin de rafale.
    d.suivi = _objetEnCours(o.famille);
    if (cur && !d.suivi) {
      _noterFin(cur);
      d.fermetures++;
      d.finT = performance.now();
      d.msFin = null;
      if (e.donnees.signal) e.donnees.premier = e.donnees.signal - RAFALE.max;
    }
    _majApercu(true);
    e.sale = true;
    return true;
  }

  // ── Fiche d'un POI (la fiche de la carte, utils.js > buildPointPopupHtml) ───────────────────────────────
  // Ouverte par-dessus la scène, dans la vue : ses boutons agissent par l'écouteur unique de la carte
  // (utils.js > _ktaPopupAction, en capture sur document). ⚠️ La fiche de la carte sans ✏️ / Repositionner / 🗑️ ;
  // un POI de session dans la vue d'édition y gagne ✏️ Modifier, 📍 Déplacer et 🎯 point précis (_editionFiche),
  // 🗑️ reste sur la carte (décision produit). Photos : utils.js > attachPopupPhotos, branché sur un marqueur
  // de substitution qui n'offre que on / isPopupOpen (les deux seules méthodes qu'il appelle).

  // Calque d'un POI de calque de données : id et libellé (favoris), comme utils.js > ajouterPointsDepuisJSON.
  function _infoCalque(id) {
    if (!id) return { layerId: "data", layerLabel: "" };
    const cfg = window.PLAN_CONFIG && window.PLAN_CONFIG.dataLayers;
    const lc = Array.isArray(cfg) ? cfg.filter(function (d) { return d && d.id === id; })[0] : null;
    return { layerId: id, layerLabel: lc && lc.label ? lc.label : id };
  }

  // POI de session qui est `p` (_retrouver : une copie identique remplace l'objet sans refaire la scène, les panneaux
  // gardent l'ancien) → null pour un POI de calque.
  function _pointSession(p) { return _retrouver(_tab(window.getEditorPoints), p); }

  function _htmlFiche(p) {
    const session = !!_pointSession(p);
    const info = session ? { layerId: "editor", layerLabel: _t("editor.popup.myAdds") } : _infoCalque(p.layerId);
    return window.buildPointPopupHtml(p, false, info);   // HTML échappé par la fiche elle-même
  }

  // 🩸 Au doigt, le navigateur envoie un click après le toucher, au même point : il tombait sur la fiche qui venait de
  // s'ouvrir sous le doigt (« 🗺️ Voir sur la carte » fermait la vue). La fiche ignore le pointeur FICHE_NEUVE ms.
  const FICHE_NEUVE = 400;
  function _ficheNeuve(boite) {
    boite.classList.add("kta-v3d-fiche-neuve");
    setTimeout(function () { boite.classList.remove("kta-v3d-fiche-neuve"); }, FICHE_NEUVE);
  }

  function _ouvrirFiche(p) {
    const e = _e;
    if (!p || typeof window.buildPointPopupHtml !== "function") return false;
    _fermerFiche();
    const html = _htmlFiche(p);
    const boite = document.createElement("div");
    boite.className = "kta-v3d-fiche";
    boite.setAttribute("role", "group");
    boite.tabIndex = -1;
    boite.setAttribute("aria-label", String(p.nom || p.id || ""));
    _bouton(boite, "kta-v3d-btn-petit kta-v3d-fiche-fermer", "✕", _t("vue3d.ficheFermer"), "ficheFermer");
    const corps = document.createElement("div");
    corps.className = "kta-v3d-fiche-corps";
    corps.innerHTML = html;
    _passagesFiche(boite, p);
    _passerPlanFiche(boite, p);
    boite.appendChild(corps);
    _editionFiche(boite, p);
    e.ov.appendChild(boite);
    _ficheNeuve(boite);
    const marqueur = {
      h: {}, ouvert: true,
      on: function (type, f) { (this.h[type] = this.h[type] || []).push(f); return this; },
      isPopupOpen: function () { return this.ouvert; },
      emettre: function (type, ev) { (this.h[type] || []).forEach(function (f) { f(ev); }); }
    };
    e.fiche = { boite: boite, point: p, marqueur: marqueur, html: html };
    if (typeof window.attachPopupPhotos === "function") {
      try {
        window.attachPopupPhotos(marqueur, String(p.id || ""), p.uid);
        marqueur.emettre("popupopen", { popup: { getElement: function () { return corps; } } });
      } catch (err) { console.warn("[Vue3D] photos de la fiche :", err && err.message); }
    }
    try { boite.focus({ preventScroll: true }); } catch (err) { /* focus refusé : la fiche reste lisible */ }
    return true;
  }

  // Liste des repères relevés changée (relevé depuis cette fiche, lot reçu d'une extension) : la fiche d'un POI
  // ouverte est redessinée si son contenu a changé (avertissement d'écart). 🩸 Un repère n'est pas une donnée du plan :
  // aucun kta:donneesPlanChange ne part, la fiche restait celle d'avant le relevé (reperesReleves.js > _signaler).
  window.addEventListener("mktm:reperes-change", function () {
    const f = _e && _e.fiche;
    if (!f || f.objet || !f.point) return;
    if (_htmlFiche(f.point) !== f.html) _ouvrirFiche(f.point);
  });

  // Vue d'édition, POI de session, droit de modifier (ktaEditionRefusee : lecture seule ; un POI de calque non
  // rapatrié n'est pas en session) : Modifier ouvre le formulaire de la carte au-dessus de la vue (editor.js >
  // modifierPointEditor ; la scène suit par kta:donneesPlanChange) ; Déplacer et la précision arment le mode de pose de
  // poiPrecis.js (son bandeau, Échap / ✕), le toucher au sol le sert (_poserAuSol). La fiche se ferme d'abord.
  function _editionFiche(boite, pVu) {
    const e = _e, P = window.KtaPoiPrecis, p = _pointSession(pVu);
    if (e.vue !== "plongee" || !_permisGreffe("fiches") || !p) return;
    if (typeof window.ktaEditionRefusee === "function" && window.ktaEditionRefusee(true)) return;
    const zone = document.createElement("div");
    zone.className = "kta-v3d-fiche-passages kta-v3d-fiche-edition";
    zone.setAttribute("role", "group");
    const ajout = function (act, cle, titre, ico) {
      _bouton(zone, "kta-v3d-btn-mode kta-v3d-fiche-passage", _t(cle), _t(titre), null, ico).dataset.v3dEdit = act;
    };
    ajout("modifier", "poi.editBtn", "poi.editPoint", "pencil");
    if (P) ajout("deplacer", "poiPrecis.deplacer", "poiPrecis.deplacerTitre", "move");
    if (P && P.applicable(p)) {
      const pose = !!P.lire(p);
      ajout("precis", pose ? "poiPrecis.refaire" : "poiPrecis.augmenter", "poiPrecis.titre", "crosshair");
      if (pose) ajout("precis-retirer", "poiPrecis.retirer", "poiPrecis.retirerTitre");
    }
    zone.addEventListener("click", function (ev) {
      const b = ev.target.closest && ev.target.closest("[data-v3d-edit]");
      if (!b || !_e) return;
      const act = b.dataset.v3dEdit, x = p.x, y = p.y, id = p.id;
      _fermerFiche();
      if (act === "modifier" && typeof window.modifierPointEditor === "function") window.modifierPointEditor(id, x, y);
      else if (act === "deplacer" && P) P.armer(id, x, y, "deplacer");
      else if (act === "precis" && P) P.armer(id, x, y, "precis");
      else if (act === "precis-retirer" && P) P.retirer(id, x, y);
    });
    boite.appendChild(zone);
  }

  // Mode de pose de poiPrecis.js armé (📍 Déplacer, 🎯 point précis) : le toucher au sol (_pointSol, refus hors de
  // l'image du plan comme le dessin) devient un clic de la carte à cet endroit. Pas d'aimantation : un POI n'en a
  // pas, ni sur la carte ni en dessin depuis la vue. → true si le toucher est pris.
  function _poserAuSol(cx, cy) {
    const P = window.KtaPoiPrecis;
    if (!P || !P.enCours() || !window.map || typeof window.convertCoord !== "function") return false;
    if (!_rayonEcran(cx, cy)) return true;
    const v = _pointSol();
    if (!v) { _toast(_t("vue3d.dessin.horizon"), "info"); return true; }
    if (!_dansPlan(v)) { _toast(_t("vue3d.dessin.horsPlan"), "info"); return true; }
    try { window.map.fire("click", { latlng: L.latLng(window.convertCoord(v.x, v.y)), ktaVue3D: true }); }
    catch (err) { console.warn("[Vue3D] pose au sol :", err && err.message); }
    _e.sale = true;
    return true;
  }

  // Fiche d'un POI jonction : un bouton par niveau lié (« ▼ Descendre au niveau -1 (échelle) », le plus haut
  // d'abord), d'où que l'on soit ; même arrivée que 🪜 (_allerNiveau). Ses boutons n'ont pas de data-v3d : les
  // écouteurs de la vue (_brancher) les ignorent, celui de la fiche les joue.
  function _passagesFiche(boite, p) {
    const e = _e, J = window.KtaPoiJonction;
    // POI de calque : e.passages et le panneau touché viennent de deux lectures (objets distincts, _memeObjet).
    const pas = (e.passages || []).filter(function (q) { return q.poi && _memeObjet(q.poi, p); })[0];
    if (!pas || !J) return;
    const cibles = pas.cibles.filter(function (c) { return c.niveau !== e.niveau; })
      .sort(function (a, b) { return _auDessus(a.niveau, b.niveau) ? -1 : 1; });
    if (!cibles.length) return;
    const zone = document.createElement("div");
    zone.className = "kta-v3d-fiche-passages";
    zone.setAttribute("role", "group");
    zone.setAttribute("aria-label", _t("vue3d.passage"));
    const moyen = _t("vue3d.moyen." + (J.moyen(_premierTag(p)) || "trace"));
    cibles.forEach(function (c, i) {
      const cle = _auDessus(c.niveau, e.niveau) ? "vue3d.ficheMonter" : "vue3d.ficheDescendre";
      const txt = _t(cle, { n: _fmtNiveau(c.niveau), moyen: moyen });
      _bouton(zone, "kta-v3d-btn-mode kta-v3d-fiche-passage", txt, txt, null).dataset.v3dPassage = String(i);
    });
    zone.addEventListener("click", function (ev) {
      const b = ev.target.closest && ev.target.closest("[data-v3d-passage]");
      if (!b || !_e) return;
      const c = cibles[Number(b.dataset.v3dPassage)];
      const proche = Math.hypot(pas.x - _e.pos.x, pas.y - _e.pos.y) / _e.sc <= PASSAGE;
      _fermerFiche();
      _allerNiveau(Object.assign({ depuis: pas, proche: proche }, c));
    });
    boite.appendChild(zone);
  }

  // Liaisons inter-plan d'un point (InterPlanLinks.liaisonsDuPoint : registre et liaisons embarquées) → [] sans
  // module ou sans liaison.
  function _liaisonsPortail(p) {
    const L = window.InterPlanLinks;
    try { return p && L && typeof L.liaisonsDuPoint === "function" ? L.liaisonsDuPoint(p) || [] : []; }
    catch (err) { return []; }
  }

  // Fiche de tout point lié à un autre plan (décision produit ; le cadre lumineux reste au tag portail) : un bouton
  // « Passer au plan X » par liaison, qui passe par la mini-confirmation de la carte (InterPlanLinks.naviguerVers),
  // posée au-dessus de la vue ; confirmé, le changement de plan ferme la vue sans « Je suis ici ? »
  // (kta:avantChangementPlan, _fermerPourPlan : la liaison recale elle-même le tracker à l'arrivée). Plan absent de
  // l'appareil : bouton inactif. Sans liaison : rien.
  function _passerPlanFiche(boite, p) {
    const liens = _liaisonsPortail(p);
    if (!liens.length) return;
    const zone = document.createElement("div");
    zone.className = "kta-v3d-fiche-passages kta-v3d-fiche-portail";
    zone.setAttribute("role", "group");
    zone.setAttribute("aria-label", _t("vue3d.liaisonsPlan"));
    liens.forEach(function (l, i) {
      const txt = _t("vue3d.passerPlan", { plan: l.planName || l.planId || "?" });
      const b = _bouton(zone, "kta-v3d-btn-mode kta-v3d-fiche-passage", txt, l.dispo ? txt : _t("ipl.popup.planAbsent"),
        null);
      b.dataset.v3dPortail = String(i);
      if (!l.dispo) b.disabled = true;
    });
    zone.addEventListener("click", function (ev) {
      const b = ev.target.closest && ev.target.closest("[data-v3d-portail]");
      const l = b && !b.disabled ? liens[Number(b.dataset.v3dPortail)] : null;
      if (!l || !_e || !window.InterPlanLinks) return;
      window.InterPlanLinks.naviguerVers(l.id, l.cote);
    });
    boite.appendChild(zone);
  }

  // Changement de plan demandé pendant la vue (« Passer au plan » ou ➜ d'une fiche, confirmés) : la vue se ferme sans
  // question ni carte replacée (le plan change sous elle ; InterPlanLinks recale le tracker à l'arrivée).
  function _fermerPourPlan() {
    if (!_e) return;
    _retenirEdition(true);
    _demonter("utilisateur");
    console.log("[Vue3D] fermée : changement de plan");
  }

  // Liaisons changées pendant la vue : cadres des portails rallumés ou éteints (volume refait à l'image suivante).
  function _majPortails() {
    const e = _e;
    if (!e) return;
    (e.volPassages || []).forEach(function (v) {
      if (v.forme !== "portail" || !v.obj) return;
      if ((_liaisonsPortail(v.point).length > 0) !== !!v.allume) _libererVolume(v);
    });
    _gererVolumes();
    e.sale = true;
  }

  // ── Fiche d'une structure, d'une zone ou d'un tracé (la fiche de la carte, utils.js > attacherNotePopup) ─────
  // ⚠️ contrat : la MÊME fiche que le clic sur la carte, rejouée sur un hôte de substitution : arguments relus dans
  // le registre de la carte (utils.js > ktaFicheObjetDe), donc mêmes droits — calque de données en lecture seule,
  // copie de session d'un calque en « Modifier » modifiable, lecture seule d'une extension (ktaEditionRefusee).
  // Objet sans fiche sur la carte (calque de données sans note, dessin en cours en 2D) : titre et note en lecture
  // seule (décision produit : on voit ce qu'on touche, rien de plus n'est permis). Note, Convertir, Niveau et 🗑️
  // écrivent par la carte ; la scène suit par `kta:donneesPlanChange` (_majFicheDonnees ferme la fiche d'un objet
  // disparu). « Voir sur la carte » : _voirSurCarte.
  // 🩸 L'hôte de la fiche est un faux layer : bindPopup garde le HTML, on / closePopup / l'événement popupopen sont
  // ceux que attacherNotePopup appelle ; le corps porte .leaflet-popup-content, la racine qu'il cherche.
  const CAT_FAMILLE = { structures: "structures", zones: "zones", roads: "traces" };

  function _titreObjet(cat, type) {
    const L = window.LegendCustomization;
    if (L && typeof L.findCustomEntry === "function" && String(type).indexOf("cust-") === 0) {
      const c = L.findCustomEntry(type);
      if (c && c.label) return c.label;
    }
    return L && typeof L.getLabel === "function" ? L.getLabel(cat, type) || String(type) : String(type);
  }

  function _ouvrirFicheObjet(v) {
    const e = _e, o = v && v.obj;
    if (!o || typeof window.attacherNotePopup !== "function") return false;
    _fermerFiche();
    const cat = CAT_FAMILLE[v.famille];
    const boite = document.createElement("div");
    boite.className = "kta-v3d-fiche kta-v3d-fiche-objet";
    boite.setAttribute("role", "dialog");
    boite.tabIndex = -1;
    boite.setAttribute("aria-label", _titreObjet(cat, o.type));
    _bouton(boite, "kta-v3d-btn-petit kta-v3d-fiche-fermer", "✕", _t("vue3d.ficheFermer"), "ficheFermer");
    const corps = document.createElement("div");
    corps.className = "kta-v3d-fiche-corps leaflet-popup-content";
    boite.appendChild(corps);
    // « Voir sur la carte » : un bouton de fiche comme ceux de la note (kta-popup-btn), hors du corps que la fiche
    // réécrit à chaque ouverture.
    const ligne = document.createElement("div");
    ligne.className = "kta-popup-actions kta-v3d-fiche-voir-ligne";
    const voir = document.createElement("button");
    voir.type = "button";
    voir.className = "kta-popup-btn kta-v3d-fiche-voir";
    _poserIcone(voir, "map", _t("vue3d.voirSurCarte"));
    voir.title = _t("vue3d.voirSurCarteTitre");
    voir.dataset.v3d = "ficheVoir";
    ligne.appendChild(voir);
    boite.appendChild(ligne);
    e.ov.appendChild(boite);
    _ficheNeuve(boite);
    const fiche = { boite: boite, objet: o, famille: v.famille, session: v.session, marqueur: null };
    const hote = {
      h: {}, html: "", ouvert: true,
      bindPopup: function (html) { this.html = html; return this; },
      on: function (type, f) { (this.h[type] = this.h[type] || []).push(f); return this; },
      closePopup: function () { if (_e && _e.fiche === fiche) _fermerFiche(); },
      emettre: function (type, ev) { (this.h[type] || []).forEach(function (f) { f(ev); }); }
    };
    fiche.marqueur = hote;
    const reg = typeof window.ktaFicheObjetDe === "function" ? window.ktaFicheObjetDe(o) : null;
    const args = reg ? reg.args.slice() : [function () { return o.description; }, null,
      function () {
        return o.type === "masse-sol" && window.KtaMasseSol ? window.KtaMasseSol.titre(o) : _titreObjet(cat, o.type);
      }, { mode: "readonly", pastille: { cat: cat, cle: o.type } }];
    args[3] = Object.assign({}, args[3], { horsCarte: true });   // le registre garde le layer de la carte
    fiche.registre = !!reg;
    e.fiche = fiche;
    try {
      window.attacherNotePopup.apply(null, [hote].concat(args));
      corps.innerHTML = hote.html;
      hote.emettre("popupopen", { popup: {
        setContent: function (h) { corps.innerHTML = h; },
        getElement: function () { return boite; }
      } });
    } catch (err) {
      console.warn("[Vue3D] fiche de l'objet :", err && err.message);
      _fermerFiche();
      return false;
    }
    try { boite.focus({ preventScroll: true }); } catch (err) { /* focus refusé : la fiche reste lisible */ }
    return true;
  }

  // « Voir sur la carte » : la vue se ferme (carte placée là où l'on était, « Je suis ici ? » comme ✕), puis la carte
  // montre l'objet (_montrerObjetCarte).
  function _voirSurCarte() {
    const f = _e && _e.fiche;
    if (!f || !f.objet) return;
    const famille = f.famille, o = f.objet;
    fermer();
    _montrerObjetCarte(famille, o);
  }

  // La carte montre l'objet comme après un clic dessus, le geste 2D le plus proche : centrée sur lui (dézoomée
  // seulement s'il ne tient pas à l'écran), sa fiche ouverte sur la carte s'il en a une, contour en surbrillance
  // quelques secondes (couleur d'interaction de la charte, sans clic). La 2D ne retouche pas une forme sommet par
  // sommet : sa fiche (Convertir, Niveau, 🗑️) et l'annulation sont les gestes qu'elle offre.
  // → { centre: bool, fiche: bool } (checkup).
  function _montrerObjetCarte(famille, o) {
    const map = window.map, L = window.L, out = { centre: false, fiche: false };
    if (!map || !L || typeof window.convertCoord !== "function" || !o || !Array.isArray(o.points)) return out;
    const lls = o.points.filter(function (p) { return p && Number.isFinite(p.x) && Number.isFinite(p.y); })
      .map(function (p) { return window.convertCoord(p.x, p.y); });
    if (!lls.length) return out;
    const b = L.latLngBounds(lls);
    try {
      const z = Math.min(map.getZoom(), map.getBoundsZoom(b, false, L.point(80, 80)));
      map.setView(b.getCenter(), z, { animate: false });
      out.centre = true;
    } catch (err) { console.warn("[Vue3D] carte non centrée sur l'objet :", err && err.message); }
    // 🩸 Un tracé hors de l'écran au dernier rendu n'a pas sa zone de clic sur la carte (road.js > renderRoads) :
    // rendu refait une fois la carte centrée.
    if (famille === "roads" && typeof window.renderRoads === "function") {
      try { window.renderRoads(); } catch (err) { /* la fiche ne s'ouvre pas, la surbrillance reste */ }
    }
    const ferme = famille === "zones" || (famille === "structures" && !_estLigne(o.type));
    const reg = typeof window.ktaFicheObjetDe === "function" ? window.ktaFicheObjetDe(o) : null;
    if (reg && reg.layer && reg.layer._map && typeof reg.layer.openPopup === "function") {
      try { reg.layer.openPopup(ferme ? b.getCenter() : lls[Math.floor(lls.length / 2)]); out.fiche = true; }
      catch (err) { console.warn("[Vue3D] fiche de la carte non ouverte :", err && err.message); }
    }
    let col = "";
    try { col = getComputedStyle(document.documentElement).getPropertyValue("--kta-interaction").trim(); }
    catch (err) { col = ""; }
    const style = { weight: 5, opacity: 0.95, dashArray: "7 5", fill: false, interactive: false };
    if (col) style.color = col;
    const trait = (ferme ? L.polygon : L.polyline)(lls, style).addTo(map);
    let fini = false;
    const retirer = function () {
      if (fini) return;
      fini = true;
      try { map.removeLayer(trait); } catch (err) { /* carte déjà déchargée */ }
      map.off("click", retirer);
    };
    map.on("click", retirer);
    setTimeout(retirer, SURBRILLANCE_MS);
    V.poserEtat("_derniereMontre", { famille: famille, uid: o.uid || null, centre: out.centre, fiche: out.fiche,
      trait: trait, at: Date.now() });
    return out;
  }

  // ── Résultat de la recherche (🔍 de la rangée du haut, Ctrl/Cmd+K) : se tourner vers lui ───────────────────────
  // ⚠️ contrat (décision produit) : fenêtre, portée et filtres de la recherche de la carte (searchPoints.js) ;
  // le résultat choisi est pris par la vue (SearchPoints.prendreChoix, posé à l'ouverture, retiré à la fermeture) : la
  // carte dessous ne bouge pas. La vue NE se déplace PAS (cohérence avec le guidage : « Y aller » part d'où l'on est) :
  // place, niveau et mode gardés, la caméra pivote vers la cible (cap seulement, même loin ou derrière un mur ; caméra
  // rattachée en vue d'édition), puis sa fiche s'ouvre : fiche du point, ou fiche de l'objet comme un toucher, même
  // réglage 🗂️ coupé (le choix est explicite). En suivi, le cap est celui de l'appareil : le regard reste tenu vers la
  // cible tant que cette fiche est ouverte (e.regard, _lireTracker), le suivi continue. Objet d'un autre niveau : pivot
  // vers sa position en plan, le bandeau du niveau le dit (_annoncerAutreNiveau). Cible : le point précis d'un POI
  // (KtaPoiPrecis.cible), le milieu d'un tracé ou d'une structure en ligne (à mi-longueur), le centre des sommets
  // d'une zone ou d'une structure (celui de la carte). « 📍 Je suis ici » de la fiche, lui, y pose la vue
  // (trackerRecale → _placerPres). Une greffe qui coupe les fiches (jeu) refuse : 🔍 caché, choix refusé avec un toast.
  const ALLER = { recul: [2, 3.5, 5, 8], directions: 12 };
  const FAMILLE_RECHERCHE = { road: "roads", zone: "zones", structure: "structures" };

  function _rechercheDispo() { return typeof window.ouvrirRecherche === "function" && _permisGreffe("fiches"); }

  function _ouvrirRecherche() {
    if (!_e || !_rechercheDispo()) return false;
    _basculerReglages(false);
    window.ouvrirRecherche();
    return true;
  }

  // Point à mi-longueur d'une ligne (px plan).
  function _milieuLigne(pts) {
    const l = [];
    let tot = 0;
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      l.push(d); tot += d;
    }
    let r = tot / 2;
    for (let i = 1; i < pts.length; i++) {
      if (l[i - 1] > 0 && r <= l[i - 1]) {
        const t = r / l[i - 1];
        return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t };
      }
      r -= l[i - 1];
    }
    return { x: pts[0].x, y: pts[0].y };
  }

  // Niveau où aller voir `o` : celui de la vue s'il en est (zone ou POI sur plusieurs niveaux), sinon le sien (un
  // tracé jonction : son niveau de départ). null : plan à un niveau.
  function _niveauCible(o) {
    const e = _e;
    if (!Number.isInteger(e.niveau)) return null;
    let l;
    if (o.type === "jonction" && (Number.isInteger(o.fromLevel) || Number.isInteger(o.toLevel))) {
      l = [o.fromLevel, o.toLevel].filter(Number.isInteger);
    } else {
      const lv = Number.isInteger(o.level) ? o.level : 0;
      l = typeof window.ktaNiveauxObjet === "function" ? window.ktaNiveauxObjet(o) : [];
      l = [lv].concat(l.filter(function (n) { return n !== lv; }));
    }
    return l.indexOf(e.niveau) >= 0 ? e.niveau : l[0];
  }

  function _cibleRecherche(c) {
    const o = c && c.item;
    if (!o) return null;
    const ok = function (p) { return !!p && Number.isFinite(p.x) && Number.isFinite(p.y); };
    if (c.kind === "point") {
      if (!ok(o)) return null;
      const P = window.KtaPoiPrecis, q = P && typeof P.cible === "function" ? P.cible(o) : o;
      return ok(q) ? { x: q.x, y: q.y } : { x: o.x, y: o.y };
    }
    const f = FAMILLE_RECHERCHE[c.kind], pts = Array.isArray(o.points) ? o.points.filter(ok) : [];
    if (!f || !pts.length) return null;
    if (f === "roads" || (f === "structures" && _estLigne(o.type))) return _milieuLigne(pts);
    let x = 0, y = 0;
    pts.forEach(function (p) { x += p.x; y += p.y; });
    return { x: x / pts.length, y: y / pts.length };
  }

  // Cap (°) de la place vers t (px plan) ; null si t est sous les pieds (cap gardé).
  function _capVers(t) {
    const e = _e, dx = t.x - e.pos.x, dy = t.y - e.pos.y;
    if (Math.hypot(dx, dy) < 0.05 * e.sc) return null;
    return (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
  }

  // Place devant la cible t (px plan) → { x, y, cap }. Vue d'édition : à ALLER.recul[0] m, cap gardé (la caméra vise
  // 2 m devant la place : la cible au centre). Hauteur d'yeux : la première place libre (_coince, structures comprises)
  // à ALLER.recul m, du côté d'où l'on vient d'abord, face à la cible ; aucune : le point libre le plus proche.
  function _placeDevant(t) {
    const e = _e, sc = e.sc;
    if (e.vue === "plongee") {
      const a = e.cap * Math.PI / 180, d = ALLER.recul[0] * sc;
      return { x: t.x - Math.sin(a) * d, y: t.y + Math.cos(a) * d, cap: e.cap };
    }
    const face = function (x, y) {
      return Math.hypot(t.x - x, t.y - y) < 0.05 * sc ? e.cap :
        (Math.atan2(t.x - x, -(t.y - y)) * 180 / Math.PI + 360) % 360;
    };
    const a0 = Math.atan2(e.pos.y - t.y, e.pos.x - t.x);
    for (let i = 0; i < ALLER.recul.length; i++) {
      const d = ALLER.recul[i] * sc;
      for (let k = 0; k < ALLER.directions; k++) {
        // Du côté d'où l'on vient, puis en s'en écartant de part et d'autre (0, +30°, −30°, +60°…).
        const pas = Math.ceil(k / 2) * (k % 2 ? 1 : -1), a = a0 + pas * 2 * Math.PI / ALLER.directions;
        const x = t.x + Math.cos(a) * d, y = t.y + Math.sin(a) * d;
        if (!_coince(x, y, true)) return { x: x, y: y, cap: face(x, y) };
      }
    }
    const p = _pointLibre(t.x, t.y, true) || { x: t.x, y: t.y };
    return { x: p.x, y: p.y, cap: face(p.x, p.y) };
  }

  // Résultat choisi (SearchPoints.prendreChoix) → true : pris (la carte ne le montre pas).
  function _choixRecherche(c) {
    if (!_e) return false;
    if (!_permisGreffe("fiches")) { _toast(_t("vue3d.rechercheGreffe"), "info"); return true; }
    allerA(c);
    return true;
  }

  // c : { kind ("point" | "road" | "zone" | "structure"), item, layerId } (le choix de la recherche, un favori). → true
  // si la vue s'est tournée vers l'objet (fiche ouverte ou non : objet masqué).
  function allerA(c) {
    const e = _e;
    if (!e || !c || !c.item || e.geste) return false;
    const t = _cibleRecherche(c);
    if (!t) { _toast(_t("vue3d.rechercheSansPlace"), "info"); return false; }
    const f = FAMILLE_RECHERCHE[c.kind];
    let o = c.item;
    // L'objet tel que la vue le lit (POI d'un calque : la recherche a pu le lire dans le fichier du calque).
    if (f) o = _retrouver(_tab(_lecteurs(f)[0]).concat(_tab(_lecteurs(f)[1])), o) || o;
    else {
      o = _retrouver(_tab(window.getEditorPoints).concat(_tab(window.getAllEmbeddedPoints)), o) ||
        (o.layerId || !c.layerId || c.layerId === "editor" ? o : Object.assign({}, o, { layerId: c.layerId }));
    }
    const n = _niveauCible(o), autre = Number.isInteger(n) && n !== e.niveau;
    _fermerFiche();
    _ajusterAnnuler();
    _arreterSurvol("recherche");   // le survol reprendrait le regard à l'image suivante
    _rattacher();
    const cap = _capVers(t);
    if (cap !== null) e.cap = cap;
    e.recherche = { allees: (e.recherche ? e.recherche.allees : 0) + 1, kind: c.kind, cible: { x: t.x, y: t.y },
      niveau: e.niveau, niveauObjet: Number.isInteger(n) ? n : null, autreNiveau: autre,
      place: { x: e.pos.x, y: e.pos.y }, cap: e.cap, fiche: false, masque: false };
    e.sale = true;
    e.recherche.fiche = !!(f ? _ouvrirFicheObjet(_objetVu(f, o)) : _ouvrirFiche(o));
    e.regard = e.mode === "suivi" && cap !== null && e.fiche ? { x: t.x, y: t.y, fiche: e.fiche } : null;
    console.log("[Vue3D] recherche : regard vers " + c.kind + (autre ? " (niveau " + n + ")" : ""));
    if (autre) _annoncerAutreNiveau(n);
    // Objet masqué (filtre, calque, niveau décoché) : sa fiche se fermera à la première relecture (_majFicheObjet).
    else if (f && !_retrouver((e.vus && e.vus[f]) || [], o)) {
      e.recherche.masque = true;
      _toast(_t("vue3d.rechercheMasque"), "info");
    }
    return true;
  }

  // Objet choisi sur un autre niveau que celui de la vue : le bandeau du niveau (le même qu'après un passage) le dit,
  // la vue reste sur le sien.
  function _annoncerAutreNiveau(n) {
    const e = _e;
    _annoncerNiveau();
    if (!e.bandeauNiveau) return;
    e.bandeauNiveau.classList.add("kta-v3d-bandeau-phrase");
    e.bandeauNiveau.textContent = _t("vue3d.rechercheAutreNiveau", { n: _fmtNiveau(n), ici: _fmtNiveau(e.niveau) });
    e.bandeauNiveauFin = performance.now() + 2 * GESTE.bandeau;
  }

  // Pose la vue en libre devant t (px plan, _placeDevant) au niveau n (null : le sien), derrière le geste d'un passage
  // s'il change (niveau de la 3D seul, comme ▲ ▼ de la vue d'édition) ; apres(place) à l'arrivée. → false si refusé
  // (geste déjà en cours).
  function _placerPres(t, n, apres) {
    const e = _e;
    if (!e || e.geste) return false;
    const autre = Number.isInteger(n) && n !== e.niveau;
    const arriver = function () {
      if (_e !== e) return;   // vue fermée (ou rouverte) pendant le geste
      const cfg = window.APP_CONFIG || {};
      _passerEnLibre();
      if (Number.isInteger(n)) {
        e.niveauLibre = n;
        e.actifVu = Number.isInteger(cfg.activeLevel) ? cfg.activeLevel : 0;
      }
      if (autre) {
        e.changementsNiveau++;
        console.log("[Vue3D] placée au niveau " + n);
        _reindexer();
      }
      _rattacher();
      const p = _placeDevant(t);
      e.pos.x = p.x; e.pos.y = p.y; e.cap = p.cap;
      e.sortie = null;
      if (autre) { _majPassage(); _annoncerNiveau(); }
      e.sale = true;
      if (apres) apres(p);
    };
    if (autre && _gesteAnime) _lancerGeste(_auDessus(n, e.niveau) ? 1 : -1, arriver);
    else arriver();
    return true;
  }

  function _fermerFiche() {
    const e = _e, f = e && e.fiche;
    if (!f) return false;
    e.fiche = null;
    f.marqueur.ouvert = false;
    try { f.marqueur.emettre("popupclose", {}); } catch (err) { /* photos déjà libérées */ }
    // Focus rendu à la vue s'il était dans la fiche (sinon il tombe sur <body>, hors de la fenêtre).
    const focus = f.boite.contains(document.activeElement);
    if (f.boite.parentNode) f.boite.parentNode.removeChild(f.boite);
    if (focus) { try { e.ov.focus({ preventScroll: true }); } catch (err) { /* sans effet sur la vue */ } }
    return true;
  }

  // Origine de « Y aller » pendant la vue (interfaceItineraire.js > itineraireYAller) : mode, position, niveau et
  // cap de la 3D, ou null vue fermée. En libre, l'itinéraire part d'ici sans recaler le tracker (décision produit).
  function origineItineraire() {
    if (!_e) return null;
    return { mode: _e.mode, x: _e.pos.x, y: _e.pos.y, niveau: _e.niveau, cap: _e.cap };
  }

  // Le tracker vient d'être recalé pendant la vue (tracking.js > _notifierRecalage : « 📍 Je suis ici » d'une fiche,
  // « Ici » de « D'où pars-tu ? », Secours…) ; pt : { x, y (px plan, le point du recalage), niveau (null : plan à un
  // niveau) }. ⚠️ contrat (décision produit) : « 📍 Je suis ici » d'une fiche (`opts.dansGalerie`, fiche ouverte par
  // la recherche ou par un toucher, bulle de l'urgence) POSE la vue au point : en libre, première place libre devant
  // lui et à son niveau (_placerPres, derrière le geste d'un passage s'il change) ; en suivi, rien à faire, la vue suit
  // le tracker recalé (place et niveau, fondu du suivi). Un autre recalage ne déplace pas la place (« Ici » : le
  // tracker vient d'elle ; Secours). Dans tous les cas, la question « Je suis ici ? » de la fermeture est retirée tant
  // qu'on n'avance pas (on vient de dire où l'on est). Fermée : rien. → true si la vue est posée au point.
  function trackerRecale(opts, pt) {
    const e = _e;
    if (!e) return false;
    e.aBouge = false;
    if (e.mode === "suivi" || !(opts && opts.dansGalerie)) return false;
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return false;
    const n = Number.isInteger(pt.niveau) && e.niveau !== null ? pt.niveau : null;
    return _placerPres({ x: pt.x, y: pt.y }, n, function () {
      // La place est au tracker (à un pas près) : ni « Je suis ici ? », ni pseudo « 3D » pour l'équipe.
      e.aBouge = false; e.libreBouge = false;
      console.log("[Vue3D] « Je suis ici » : vue posée au point");
    });
  }

  // Le tracker est choisi comme départ DEPUIS la vue (« D'où pars-tu ? » → « Ma dernière position ») : en mode libre,
  // la place vient à la position RÉELLE du tracker et à son niveau, cap gardé. Appelant :
  // interfaceItineraire.js > _demanderDepart. Vue fermée ou en suivi (elle suit déjà) : rien.
  // ⚠️ contrat : rien n'est recalé ici (lecture seule du tracker) ; la place est celle du tracker au centimètre et la
  // vue n'a plus « bougé » : la fermeture ne pose pas « Je suis ici ? » tant qu'on n'avance pas. → true si posée.
  function placerSurTracker() {
    const e = _e;
    if (!e || e.mode !== "libre" || typeof window.getTrackingPosition !== "function") return false;
    const p = window.getTrackingPosition();
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
    e.pos.x = p.x; e.pos.y = p.y;
    e.aBouge = false; e.libreBouge = false;   // la place est celle du tracker : pas de pseudo « 3D » pour l'équipe
    e.sortie = null;
    const cfg = window.APP_CONFIG || {};
    if (cfg.multiLevel === true && typeof window.getTrackerLevel === "function") {
      const n = window.getTrackerLevel();
      // Comme un passage 🪜 : niveau tenu tant que le niveau actif de la carte ne change pas (_niveauCourant).
      if (Number.isInteger(n)) { e.niveauLibre = n; e.actifVu = Number.isInteger(cfg.activeLevel) ? cfg.activeLevel : 0; }
    }
    e.sale = true;
    console.log("[Vue3D] place posée sur le tracker");
    return true;
  }

  // « Ma position » du menu Tracker ouvert sur la vue (interface.js) : la vue RESTE ouverte, dans sa vue et son mode,
  // et revient à la position réelle du tracker (décision produit). En libre, la place y est posée, à son niveau
  // (placerSurTracker), regard dans le cap du téléphone s'il est connu, à hauteur d'yeux seulement ; en suivi, elle
  // y est déjà. Dans les deux vues, la caméra détachée (vue d'édition déplacée à la main) revient sur la place, zoom
  // et inclinaison gardés. Un survol en cours est arrêté : il tenait la caméra. → false sans position connue.
  function allerSurTracker() {
    const e = _e;
    if (!e || typeof window.getTrackingPosition !== "function") return false;
    const p = window.getTrackingPosition();
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
    _arreterSurvol("api");
    if (e.mode === "libre") {
      placerSurTracker();
      const c = typeof window.getPlanRelHeading === "function" ? Number(window.getPlanRelHeading()) : Number.NaN;
      if (e.vue !== "plongee" && Number.isFinite(c)) e.cap = (c % 360 + 360) % 360;
    }
    surPlace();
    e.sale = true;
    return true;
  }

  function _trackerActif() {
    return typeof window.getTrackingActif === "function" && window.getTrackingActif() === true;
  }

  // Bouton 🧭 = interrupteur « Suivi » (décoché : libre). Grisé (mais touchable : il explique) tracker éteint.
  function _majBoutonSuivre() {
    const e = _e, b = e.boutonSuivre;
    if (!b) return;
    const dispo = _trackerActif();
    e.suiviDispo = dispo;
    b.setAttribute("aria-pressed", e.mode === "suivi" ? "true" : "false");
    b.classList.toggle("kta-v3d-inactif", !dispo);
    const t = !dispo ? _t("vue3d.suiviIndispo") : _t(e.mode === "suivi" ? "vue3d.passerLibre" : "vue3d.suivre");
    b.title = t;
    b.setAttribute("aria-label", t);
    // ⚠️ contrat : le nom ne change pas, la case dit l'état (« Libre » sur une case décochée se lisait à l'envers).
    _poserIcone(b, "navigation", _t("vue3d.etatSuivi"));
    _majRepere();
  }

  // Mode « suivi » : position du tracker et cap de l'appareil, la même source que le mode « plan orienté »
  // (tracking.js > getPlanRelHeading, offset Nord du plan compris ; mapBearing.js la lit aussi). Tracker
  // arrêté en route : retour au mode libre, là où l'on est.
  function basculerSuivi() {
    const e = _e;
    if (!e) return false;
    if (e.mode === "suivi") { _passerEnLibre(); return true; }
    if (!_trackerActif()) {
      _majBoutonSuivre();
      if (window.OOMGuard && typeof window.OOMGuard.showToast === "function") {
        window.OOMGuard.showToast(_t("vue3d.suiviIndispo"), "warn");
      }
      return false;
    }
    suivre();
    return true;
  }

  // ── Place libre montrée à l'équipe (prise de présence) ─────────────────────────────────────────────────
  // ⚠️ contrat (décision produit) : en libre, après un déplacement à la main, la place d'où l'on regarde part à
  // l'extension de présence (KtaExtensions.positionVue3D), qui ne la remet que si l'utilisateur partage déjà sa
  // position (sinon rien ne sort) ; null en repassant en suivi et à la fermeture (_demonter) : l'équipe revoit
  // la position du tracker, qui n'est jamais recalé ici. Cadence : place arrondie, remise seulement si elle a
  // bougé de PUB_DISTANCE m, tourné de PUB_CAP° ou changé de niveau (pas un appel par image). Sans extension : rien.
  const PUB_DISTANCE = 0.5, PUB_CAP = 10;
  function _prisePresence(p) {
    const X = window.KtaExtensions;
    if (!X || typeof X.positionVue3D !== "function") return false;
    try { return X.positionVue3D(p) === true; } catch (err) { return false; }
  }
  function _publierPosition() {
    const e = _e;
    if (e.mode !== "libre" || !e.libreBouge) {
      if (e.publiee) { e.publiee = null; _prisePresence(null); }
      return;
    }
    // Survol de l'itinéraire, ou place posée par une greffe (ctx.placer : un jeu qui conduit) : on n'est pas là où
    // est la caméra, la place est retirée jusqu'à l'arrêt ou au retrait de la greffe.
    if (e.survol || (e.greffe && e.greffe.place)) {
      if (e.publiee) { e.publiee = null; _prisePresence(null); }
      return;
    }
    const p = { x: Math.round(e.pos.x * 10) / 10, y: Math.round(e.pos.y * 10) / 10,
      niveau: Number.isInteger(e.niveau) ? e.niveau : null, cap: Math.round(e.cap) % 360 };
    const d = e.publiee;
    if (d && d.niveau === p.niveau && Math.hypot(p.x - d.x, p.y - d.y) / e.sc < PUB_DISTANCE &&
        Math.abs(((p.cap - d.cap + 540) % 360) - 180) < PUB_CAP) return;
    if (!_prisePresence(p)) return;
    e.publiee = p;
    e.publications++;
    // Dit une fois par ouverture : la place libre est vue de l'équipe (vie privée), marquée « en vue 3D ».
    // « success » (décision produit) : jamais une alerte, et toujours vu (« info » est tu par défaut, oomGuard.js).
    if (!e.publicationDite) { e.publicationDite = true; _toast(_t("vue3d.presencePartagee"), "success"); }
  }

  // Le tracker a-t-il bougé depuis la vue (suivi seulement) ? Place à plus de 0,01 px, cap au-delà du bruit de la
  // boussole (BRUIT_CAP), tracker arrêté ou relancé : les seuils de _lireTracker et de _imageCorps. Lu par la sonde
  // des capteurs (vue3dOutils.js > _brancher) pour réveiller la boucle endormie, sans rien écrire.
  function _trackerAttend() {
    const e = _e;
    if (!e || _trackerActif() !== e.suiviDispo) return !!e;
    if (e.mode !== "suivi" || typeof window.getTrackingPosition !== "function") return false;
    const p = window.getTrackingPosition();
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x - e.pos.x) + Math.abs(p.y - e.pos.y) > 0.01) {
      return true;
    }
    if (e.regard || typeof window.getPlanRelHeading !== "function") return false;
    const c = Number(window.getPlanRelHeading());
    return Number.isFinite(c) && Math.abs(((c - e.cap + 540) % 360) - 180) > BRUIT_CAP;
  }

  function _lireTracker() {
    const e = _e;
    // Regard tenu vers un résultat de la recherche (allerA) tant que sa fiche est ouverte ; sinon, la boussole.
    if (e.regard && e.regard.fiche !== e.fiche) e.regard = null;
    if (typeof window.getTrackingPosition !== "function") return;
    const p = window.getTrackingPosition();
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    // Lissage : un pas du tracker (~0,7 m d'un coup) glisse sur quelques images au lieu de sauter.
    // Sous 1 cm, la position est posée d'un coup : la scène ne se redessine plus pour rien.
    const kx = p.x - e.pos.x, ky = p.y - e.pos.y;
    if (Math.abs(kx) + Math.abs(ky) > 0.01) {
      const saut = Math.hypot(kx, ky) > 10 * e.sc, fin = Math.hypot(kx, ky) < 0.01 * e.sc;
      e.pos.x = saut || fin ? p.x : e.pos.x + kx * 0.25;
      e.pos.y = saut || fin ? p.y : e.pos.y + ky * 0.25;
      e.sale = true;
    }
    // Cap : le bruit de la boussole (écart < BRUIT_CAP) ne relance pas le rendu ; un vrai virage se suit jusqu'au
    // bout (à 0,2° près), puis la vue se repose. Sans ce seuil, on redessinait à chaque image en restant immobile.
    if (e.regard) {
      const c = _capVers(e.regard);
      if (c !== null && Math.abs(((c - e.cap + 540) % 360) - 180) > 0.2) { e.cap = c; e.sale = true; }
      e.virage = false;
    } else if (typeof window.getPlanRelHeading === "function") {
      const c = Number(window.getPlanRelHeading());
      if (Number.isFinite(c)) {
        const dc = ((c - e.cap + 540) % 360) - 180, adc = Math.abs(dc);
        if (adc > BRUIT_CAP) e.virage = true;
        if (e.virage && adc > 0.2) { e.cap = (e.cap + dc * 0.3 + 360) % 360; e.sale = true; }
        else e.virage = false;
      }
    }
  }

  // ── Interface (aucun script en ligne : écouteurs posés ici) ──────────────────────────────────────────

  // Déplacement par la place de la touche (ev.code) : ZQSD en AZERTY comme WASD en QWERTY.
  const TOUCHES = {
    ArrowUp: "av", KeyW: "av", KeyZ: "av", ArrowDown: "ar", KeyS: "ar",
    ArrowLeft: "tg", ArrowRight: "td", KeyA: "ga", KeyQ: "ga", KeyD: "dr", KeyE: "dr"
  };
  // Vue d'édition, par le caractère tapé (ev.key) : +1 = plus près (zoom), plus verticale (inclinaison).
  const TOUCHES_ZOOM = { "+": 1, "=": 1, "-": -1, "_": -1 };
  const TOUCHES_INCLINAISON = { PageUp: 1, PageDown: -1 };
  const TOUCHE_VUE = "KeyV";   // ev.code : la même place sur toutes les dispositions

  // Touches et gestes de la vue pour la fiche des raccourcis (shortcutsCheatsheet.js), lus dans les tables ci-dessus
  // et les gestes de souris de _brancher : une touche ajoutée là s'affiche dans la fiche.
  // Rend [{ id, touches: [[jeton, …], …] (une combinaison par sous-liste), edition (vue d'édition seulement) }] ;
  // jeton = ev.code (« KeyW », « ArrowUp »), ev.key (« + », « PageUp », « Escape », « Shift », « Control », « Tab »)
  // ou geste (« Molette », « ClicDroit », « Glisser »).
  // ⚠️ contrat : scripts/smoke/checkup-raccourcis.js joue chaque ligne et vérifie son effet.
  function raccourcis() {
    const par = {};
    Object.keys(TOUCHES).forEach(function (c) { (par[TOUCHES[c]] = par[TOUCHES[c]] || []).push([c]); });
    const de = function (table, sens) {
      return Object.keys(table).filter(function (k) { return table[k] === sens; }).map(function (k) { return [k]; });
    };
    return [
      { id: "avancer", touches: par.av }, { id: "reculer", touches: par.ar },
      { id: "gauche", touches: par.ga }, { id: "droite", touches: par.dr },
      { id: "tournerGauche", touches: par.tg }, { id: "tournerDroite", touches: par.td },
      { id: "courir", touches: [["Shift"]] },
      { id: "vue", touches: [[TOUCHE_VUE]] },
      { id: "zoomPlus", touches: de(TOUCHES_ZOOM, 1), edition: true },
      { id: "zoomMoins", touches: de(TOUCHES_ZOOM, -1), edition: true },
      { id: "zoomMolette", touches: [["Molette"]], edition: true },
      { id: "inclinerPlus", touches: de(TOUCHES_INCLINAISON, 1), edition: true },
      { id: "inclinerMoins", touches: de(TOUCHES_INCLINAISON, -1), edition: true },
      { id: "inclinerMolette", touches: [["Shift", "Molette"]], edition: true },
      { id: "panner", touches: [["Glisser"]], edition: true },
      { id: "cap", touches: [["ClicDroit", "Glisser"], ["Control", "Glisser"]], edition: true },
      { id: "sommet", touches: [["ClicLong", "Glisser"]], edition: true },
      { id: "tab", touches: [["Tab"]] },
      { id: "echap", touches: [["Escape"]] }
    ].map(function (r) { return { id: r.id, touches: r.touches, edition: r.edition === true }; });
  }

  // Icône(s) SVG de l'interface (ktaIcones.js) : chaîne vide si le module manque (la vue reste utilisable).
  function _ico(noms) {
    if (typeof window.ktaIcone !== "function") return "";
    return [].concat(noms).map(function (n) { return window.ktaIcone(n); }).join("");
  }
  // Icône puis libellé (nœud texte : jamais interprété comme du HTML).
  function _poserIcone(el, noms, texte) {
    el.innerHTML = _ico(noms);
    if (texte) el.appendChild(document.createTextNode(" " + texte));
  }
  // Pour etat() (checkups) : « [nom+nom] libellé », icônes SVG lues par leur classe kta-ico-<nom>.
  function _texteIco(el) {
    if (!el) return "";
    const noms = Array.prototype.map.call(el.querySelectorAll("svg.kta-ico"), function (s) {
      const c = Array.prototype.find.call(s.classList, function (x) { return x.indexOf("kta-ico-") === 0; });
      return c ? c.slice(8) : "?";
    });
    const t = el.textContent.trim();
    return (noms.length ? "[" + noms.join("+") + "]" + (t ? " " : "") : "") + t;
  }

  // `ico` : nom(s) d'icône SVG à la place du texte ; `txt` reste le libellé écrit à côté (vide = icône seule).
  function _bouton(parent, cls, txt, titre, action, ico) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "kta-v3d-btn " + cls;
    if (ico) _poserIcone(b, ico, txt); else b.textContent = txt;
    b.title = titre;
    b.setAttribute("aria-label", titre);
    if (action) b.dataset.v3d = action;
    parent.appendChild(b);
    return b;
  }

  // Commandes de déplacement (décision produit) : joystick au téléphone, pavé ▲ ▼ ◀ ▶ ↶ ↷ au PC (pointeur fin) ou
  // quand l'option « Pavé classique » est cochée sur cet appareil (config.js > getVue3DPave). `force` (ouvrir) :
  // "pave" | "joystick" (checkup).
  function _commandesVoulues(force) {
    if (force === "pave" || force === "joystick") return force;
    const fin = !!(window.matchMedia && window.matchMedia("(pointer: fine)").matches);
    const pave = typeof window.getVue3DPave === "function" && window.getVue3DPave() === true;
    return fin || pave ? "pave" : "joystick";
  }

  // Rangée du haut, à droite (row-reverse : l'ordre CSS de chaque élément dit sa place, de droite à gauche) : ✕
  // toujours au coin haut droit, même quand la rangée passe sur deux lignes au téléphone, ≡ collé à sa gauche
  // (décision produit), puis 🚨, ❓ (posé par interfaceDocs.js > _aidePoserBouton dans l'en-tête marqué
  // kta-aide-ctx-entete) et ⚙️ : une seule ligne, même au téléphone (décision produit). Suivi / libre, vue, hauteur
  // (et son − / +), rendu et boussole sont dans la tuile ⚙️ (_basculerReglages) ; le mode reste montré par une
  // pastille hors de la tuile. Ordre de tabulation = ordre du DOM. Joystick (zone gauche) posé juste après la scène,
  // tuile en dernier : tout le reste passe au-dessus du joystick, la tuile au-dessus de tout.
  function _monterDom(stats) {
    const e = _e;
    const ov = document.createElement("div");
    ov.id = "kta-vue3d";
    ov.className = "kta-vue3d";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", _t("vue3d.titre"));
    ov.tabIndex = -1;
    const cv = document.createElement("canvas");
    cv.className = "kta-v3d-canvas";
    ov.appendChild(cv);
    if (e.commandes === "joystick") {
      // Zone du pouce gauche, sous la rangée du haut et au-dessus de la boussole (css/vue3d.css) ; l'anneau attend
      // en bas de la zone et vient sous le doigt où il se pose (_brancherStick).
      const zone = document.createElement("div");
      zone.className = "kta-v3d-stick-zone";
      zone.setAttribute("role", "group");
      zone.setAttribute("aria-label", _t("vue3d.joystick"));
      const anneau = document.createElement("div");
      anneau.className = "kta-v3d-stick kta-v3d-stick-repos";
      const bouton = document.createElement("div");
      bouton.className = "kta-v3d-stick-bouton";
      anneau.appendChild(bouton);
      zone.appendChild(anneau);
      ov.appendChild(zone);
      e.stickZone = zone; e.stickAnneau = anneau; e.stickBouton = bouton;
    }
    const haut = document.createElement("div");
    haut.className = "kta-v3d-haut kta-aide-ctx-entete";
    const fermer = _bouton(haut, "kta-v3d-fermer", "✕", _t("vue3d.fermer"), "fermer");
    fermer.setAttribute("data-aide-croix", "");
    // ≡ = le panneau ≡ Filtres de la carte ; titre et pastille posés par FilterPanel.majBadge
    // (data-kta-pastille-filtres).
    // ⚠️ contrat : le glyphe du bouton de la carte (☰, interface.js > ktaFilterControl), pas ≡ (U+2261).
    e.boutonFiltres = _bouton(haut, "kta-v3d-filtres", "☰", _t("ui.filter.title"), "filtres");
    e.boutonFiltres.setAttribute("aria-label", _t("ui.filter.aria"));
    e.boutonFiltres.setAttribute("data-kta-pastille-filtres", "");
    // ⚠️ contrat : même icône que la Sortie d'urgence de la barre du haut de la carte (refonteInterface.js).
    const urgence = _bouton(haut, "kta-v3d-urgence", "", _t("ui.refonte.counter_sortie_title"), "urgence",
      "siren");
    urgence.setAttribute("aria-label", _t("ui.refonte.counter_sortie_title"));
    // ⚙️ ouvre la tuile des réglages de la vue (_basculerReglages) ; point doré si l'un n'est pas celui par défaut.
    // ⚠️ contrat : même icône que Réglages de la carte (ktaIcones.js), sinon les deux barres divergent.
    e.boutonReglages = _bouton(haut, "kta-v3d-btn-reglages", "", _t("vue3d.reglages"), "reglages", "settings");
    e.boutonReglages.setAttribute("aria-expanded", "false");
    e.boutonReglages.setAttribute("aria-controls", "kta-v3d-reglages");
    // 🧭 Menu Tracker de la carte à hauteur d'yeux (décision produit), entre 🔍 et ⚙️ : le même, complet
    // (_ouvrirTracker) ; le survol de l'itinéraire se lance par sa tuile. En vue d'édition, c'est le 🧭 de la colonne
    // d'outils. ⚠️ contrat : même icône et même nom que le bouton Tracker de la carte. Montré par _majRechercheHaut.
    e.boutonTrackerHaut = _bouton(haut, "kta-v3d-tracker-haut", "", _t("ui.group.tracker"), "tracker", "navigation");
    e.boutonTrackerHaut.setAttribute("aria-haspopup", "dialog");
    e.boutonTrackerHaut.hidden = true;
    // 🔍 La recherche de la carte (allerA) à hauteur d'yeux, à gauche de ⚙️ (décision produit) ; en vue d'édition, celle
    // de la tête de la colonne d'outils (_monterOutils). Montrée par _majRechercheHaut.
    e.boutonRechercheHaut = _bouton(haut, "kta-v3d-recherche", "", _t("vue3d.recherche"), "recherche", "search");
    e.boutonRechercheHaut.setAttribute("aria-keyshortcuts", "Control+K Meta+K");
    e.boutonRechercheHaut.hidden = true;
    // ⭐ Favoris (les deux vues) et ↶ Annuler / Rétablir (vue d'édition), à gauche de 🔍 (décision produit) : chacun
    // déplie un menu vertical dessous (_ouvrirMenuHaut). Montrés par _majRechercheHaut.
    e.boutonFavoris = _bouton(haut, "kta-v3d-favoris", "", _t("ui.group.favoris"), "favoris", "star");
    e.boutonFavoris.setAttribute("aria-haspopup", "menu");
    e.boutonFavoris.setAttribute("aria-expanded", "false");
    e.boutonFavoris.hidden = true;
    e.boutonHistorique = _bouton(haut, "kta-v3d-historique", "", _t("ui.group.history"), "historique", "undo-2");
    e.boutonHistorique.setAttribute("aria-haspopup", "menu");
    e.boutonHistorique.setAttribute("aria-expanded", "false");
    e.boutonHistorique.hidden = true;
    // Tuile des réglages (décision produit : la rangée du haut tient sur une ligne au téléphone) : suivi / libre, vue,
    // hauteur et son − / +, rendu, chacun écrit en clair avec son état. Petit panneau ancré sous ⚙️.
    const tuile = document.createElement("div");
    tuile.id = "kta-v3d-reglages";
    tuile.className = "kta-v3d-reglages";
    tuile.setAttribute("role", "group");
    tuile.setAttribute("aria-label", _t("vue3d.reglages"));
    tuile.hidden = true;
    e.tuileReglages = tuile;
    e.boutonSuivre = _bouton(tuile, "kta-v3d-btn-mode kta-v3d-btn-suivre", "", _t("vue3d.suivre"), "suivre",
      "navigation");
    e.boutonVue = _bouton(tuile, "kta-v3d-btn-mode kta-v3d-vue", _t("vue3d.plongee"), _t("vue3d.plongee"), "vue",
      "pencil");
    e.boutonHauteur = _bouton(tuile, "kta-v3d-btn-mode kta-v3d-btn-hauteur", "", _t("vue3d.hauteur"), "hauteur");
    e.boutonHauteur.setAttribute("aria-expanded", "false");
    // Réglage de la hauteur : − valeur +, dans la tuile sous ⛏️, ouvert par lui.
    const regl = document.createElement("div");
    regl.className = "kta-v3d-hauteur";
    regl.setAttribute("role", "group");
    regl.setAttribute("aria-label", _t("vue3d.hauteurReglage"));
    regl.hidden = true;
    e.hauteurMoins = _bouton(regl, "", "−", _t("vue3d.hauteurMoins"), "hauteurMoins");
    e.hauteurValeur = document.createElement("span");
    e.hauteurValeur.className = "kta-v3d-hauteur-valeur";
    e.hauteurValeur.setAttribute("aria-live", "polite");
    regl.appendChild(e.hauteurValeur);
    e.hauteurPlus = _bouton(regl, "", "+", _t("vue3d.hauteurPlus"), "hauteurPlus");
    tuile.appendChild(regl);
    e.reglageHauteur = regl;
    // Rendu, puis « Textures » (réglage de cet appareil) : un <select> natif, son menu est celui du système
    // (il ne sort pas de l'écran, ne ferme pas la tuile) ; dessous, ce que fait le cran choisi (_majQualite).
    const ligneRendu = document.createElement("div");
    ligneRendu.className = "kta-v3d-reglages-ligne";
    tuile.appendChild(ligneRendu);
    e.boutonRendu = _bouton(ligneRendu, "kta-v3d-btn-mode kta-v3d-btn-rendu", "", "", "rendu");
    const ligneQ = document.createElement("div");
    ligneQ.className = "kta-v3d-qualite";
    tuile.appendChild(ligneQ);
    const nomQ = document.createElement("label");
    nomQ.className = "kta-v3d-qualite-nom";
    nomQ.htmlFor = "kta-v3d-qualite";
    _poserIcone(nomQ, "sparkles", _t("vue3d.qualiteNom"));
    ligneQ.appendChild(nomQ);
    e.champQualite = document.createElement("select");
    e.champQualite.id = "kta-v3d-qualite";
    e.champQualite.className = "kta-v3d-qualite-champ";
    e.champQualite.setAttribute("aria-describedby", "kta-v3d-qualite-aide");
    (window.V3D_QUALITES || []).forEach(function (q) {
      const o = document.createElement("option");
      o.value = q;
      o.textContent = _t("vue3d.qualite." + q);
      e.champQualite.appendChild(o);
    });
    ligneQ.appendChild(e.champQualite);
    e.aideQualite = document.createElement("span");
    e.aideQualite.id = "kta-v3d-qualite-aide";
    e.aideQualite.className = "kta-v3d-qualite-aide";
    ligneQ.appendChild(e.aideQualite);
    // Place de la lampe (reglerLampePlace) : deux choix côte à côte, au cran Ultra seulement (_majLampePlace).
    const ligneP = document.createElement("div");
    ligneP.className = "kta-v3d-reglages-ligne kta-v3d-niveaux-vus";
    ligneP.setAttribute("role", "group");
    ligneP.setAttribute("aria-label", _t("vue3d.lampePlaceNom"));
    ligneP.hidden = true;
    tuile.appendChild(ligneP);
    const nomP = document.createElement("span");
    nomP.className = "kta-v3d-niveaux-vus-nom";
    nomP.setAttribute("aria-hidden", "true");
    _poserIcone(nomP, "flashlight", _t("vue3d.lampePlaceNom"));
    ligneP.appendChild(nomP);
    e.ligneLampePlace = ligneP;
    e.boutonsLampePlace = ["main", "frontale"].map(function (k) {
      const b = _bouton(ligneP, "kta-v3d-btn-mode kta-v3d-btn-niveaux", _t("vue3d.lampePlace." + k),
        _t("vue3d.lampePlace." + k + "Aide"), "lampePlace");
      b.dataset.lampePlace = k;
      return b;
    });
    // Lignes au sol (rubans des tracés, liseré des galeries, ronds) : 3D seulement, l'itinéraire reste.
    const ligneSol = document.createElement("div");
    ligneSol.className = "kta-v3d-reglages-ligne";
    tuile.appendChild(ligneSol);
    e.boutonLignesSol = _bouton(ligneSol, "kta-v3d-btn-mode kta-v3d-btn-lignessol", "", _t("vue3d.lignesSolMontrer"),
      "lignesSol");
    const icLs = document.createElement("span");
    icLs.className = "kta-v3d-btn-icone";
    icLs.setAttribute("aria-hidden", "true");
    icLs.innerHTML = _ico("route");
    e.boutonLignesSol.appendChild(icLs);
    e.boutonLignesSol.appendChild(document.createTextNode(_t("vue3d.lignesSolNom")));
    e.boutonLignesSol.setAttribute("aria-pressed", _lignesSol() ? "true" : "false");
    // Boussole et mini-carte montrées ou non (réglages de cet appareil, montrées par défaut), côte à côte, même
    // raison ; guidage et fiches sur la ligne suivante.
    const ligne = document.createElement("div");
    ligne.className = "kta-v3d-reglages-ligne";
    tuile.appendChild(ligne);
    // Boussole : la rose de la boussole 2D en icône.
    e.boutonBoussole = _bouton(ligne, "kta-v3d-btn-mode kta-v3d-btn-boussole", "", _t("vue3d.boussoleMontrer"),
      "boussole");
    const ic = document.createElement("img");
    ic.src = "icon/compass.svg"; ic.alt = ""; ic.className = "kta-v3d-btn-icone"; ic.draggable = false;
    e.boutonBoussole.appendChild(ic);
    e.boutonBoussole.appendChild(document.createTextNode(_t("vue3d.boussoleNom")));
    // Mini-carte : le médaillon en haut à droite (_appliquerMiniCarte).
    e.boutonMiniCarte = _bouton(ligne, "kta-v3d-btn-mode kta-v3d-btn-minicarte", "", _t("vue3d.miniCarteMontrer"),
      "miniCarte");
    const icM = document.createElement("span");
    icM.className = "kta-v3d-btn-icone";
    icM.setAttribute("aria-hidden", "true");
    icM.innerHTML = _ico("map");
    e.boutonMiniCarte.appendChild(icM);
    e.boutonMiniCarte.appendChild(document.createTextNode(_t("vue3d.miniCarteNom")));
    // Fiches des objets au toucher (structure, zone, tracé ; jamais les POI) : réglage de cet appareil, coupé par
    // défaut au doigt (config.js > getVue3DFichesObjets). Guidage (bandeau et chevrons, pas l'itinéraire) à sa gauche.
    const ligneF = document.createElement("div");
    ligneF.className = "kta-v3d-reglages-ligne";
    tuile.appendChild(ligneF);
    e.boutonGuidage = _bouton(ligneF, "kta-v3d-btn-mode kta-v3d-btn-guidage", "", _t("vue3d.guidageMontrer"),
      "guidage");
    const icG = document.createElement("span");
    icG.className = "kta-v3d-btn-icone";
    icG.setAttribute("aria-hidden", "true");
    icG.innerHTML = _ico("signpost");
    e.boutonGuidage.appendChild(icG);
    e.boutonGuidage.appendChild(document.createTextNode(_t("vue3d.guidageNom")));
    e.boutonFiches = _bouton(ligneF, "kta-v3d-btn-mode kta-v3d-btn-fiches", "", _t("vue3d.fichesMontrer"),
      "fichesObjets");
    const icF = document.createElement("span");
    icF.className = "kta-v3d-btn-icone";
    icF.setAttribute("aria-hidden", "true");
    icF.innerHTML = _ico("info");
    e.boutonFiches.appendChild(icF);
    e.boutonFiches.appendChild(document.createTextNode(_t("vue3d.fichesNom")));
    // Portée, distance des points, intensité et faisceau de la lampe : curseurs libres (réglages de cet appareil :
    // reglerPortee, reglerPoints, reglerLampe, reglerFaisceau), valeur écrite à côté ; flèches, Origine et Fin au clavier (le clavier de la vue
    // leur laisse leurs touches, _brancher). Grisés pendant une greffe qui fige les réglages (_majCurseur).
    const curseur = function (id, icone, nom, aide, b, pas, valeur) {
      const ligne = document.createElement("div");
      ligne.className = "kta-v3d-curseur";
      const lab = document.createElement("label");
      lab.className = "kta-v3d-curseur-nom";
      lab.htmlFor = id;
      _poserIcone(lab, icone, _t(nom));
      const c = document.createElement("input");
      c.type = "range";
      c.id = id;
      c.className = "kta-v3d-curseur-champ";
      c.min = String(b.min); c.max = String(b.max); c.step = String(pas);
      c.value = String(valeur);
      c.title = _t(aide);
      const val = document.createElement("span");
      val.className = "kta-v3d-curseur-valeur";
      val.setAttribute("aria-hidden", "true");   // dite par aria-valuetext du curseur
      ligne.appendChild(lab); ligne.appendChild(c); ligne.appendChild(val);
      tuile.appendChild(ligne);
      return [c, val, ligne];
    };
    const lv = _lampeEnVigueur();
    let cc = curseur("kta-v3d-portee", "telescope", "vue3d.portee", "vue3d.porteeAide", PORTEE, 1, e.distance);
    e.curseurPortee = cc[0]; e.porteeValeur = cc[1];
    cc = curseur("kta-v3d-points", "map-pin", "vue3d.points", "vue3d.pointsAide",
      { min: POINTS.min, max: POINTS.max + POINTS.pas }, POINTS.pas, POINTS.defaut);
    e.curseurPoints = cc[0]; e.pointsValeur = cc[1]; e.lignePoints = cc[2];
    cc = curseur("kta-v3d-lampe", "lightbulb", "vue3d.lampe", "vue3d.lampeAide", REGLAGE_LAMPE.intensite, 5, lv.intensite);
    e.curseurLampe = cc[0]; e.lampeValeur = cc[1];
    cc = curseur("kta-v3d-faisceau", "flashlight", "vue3d.faisceau", "vue3d.faisceauAide", REGLAGE_LAMPE.faisceau, 1,
      lv.faisceau);
    e.curseurFaisceau = cc[0]; e.faisceauValeur = cc[1];
    _majPortee();
    // Plein jour et Limiter la portée : interrupteurs (aria-pressed : reglerPleinJour, limiterPortee), comme le suivi
    // ou le guidage, côte à côte (la tuile tient au téléphone en hauteur).
    const ligneJ = document.createElement("div");
    ligneJ.className = "kta-v3d-reglages-ligne";
    tuile.appendChild(ligneJ);
    e.boutonJour = _bouton(ligneJ, "kta-v3d-btn-mode kta-v3d-btn-jour", "", _t("vue3d.lampeJour"), "pleinJour");
    const icJ = document.createElement("span");
    icJ.className = "kta-v3d-btn-icone";
    icJ.setAttribute("aria-hidden", "true");
    icJ.innerHTML = _ico("sun");
    e.boutonJour.appendChild(icJ);
    e.boutonJour.appendChild(document.createTextNode(_t("vue3d.lampeJour")));
    e.boutonLimiter = _bouton(ligneJ, "kta-v3d-btn-mode kta-v3d-btn-limiter", "", _t("vue3d.limiter"), "limiter");
    const icL = document.createElement("span");
    icL.className = "kta-v3d-btn-icone";
    icL.setAttribute("aria-hidden", "true");
    icL.innerHTML = _ico("shield");
    e.boutonLimiter.appendChild(icL);
    e.boutonLimiter.appendChild(document.createTextNode(_t("vue3d.limiterNom")));
    _majLampe();
    _majLimiter();
    // 🏗️ Niveaux montrés (reglerNiveauxVus) : trois choix côte à côte, plan multi-niveau seulement (_majNiveauxVus).
    const ligneN = document.createElement("div");
    ligneN.className = "kta-v3d-reglages-ligne kta-v3d-niveaux-vus";
    ligneN.setAttribute("role", "group");
    ligneN.setAttribute("aria-label", _t("vue3d.niveauxVusTitre"));
    tuile.appendChild(ligneN);
    const nomN = document.createElement("span");
    nomN.className = "kta-v3d-niveaux-vus-nom";
    nomN.setAttribute("aria-hidden", "true");
    _poserIcone(nomN, "m-niveaux", _t("vue3d.niveauxVusNom"));
    ligneN.appendChild(nomN);
    e.ligneNiveauxVus = ligneN;
    e.boutonsNiveauxVus = ["voisins", "tous", "mien"].map(function (k) {
      const b = _bouton(ligneN, "kta-v3d-btn-mode kta-v3d-btn-niveaux", _t("vue3d.niveauxVus." + k),
        _t("vue3d.niveauxVus." + k + "Aide"), "niveauxVus");
      b.dataset.niveauxVus = k;
      return b;
    });
    const ligneE = document.createElement("div");
    ligneE.className = "kta-v3d-reglages-ligne";
    tuile.appendChild(ligneE);
    e.ligneEstomper = ligneE;
    e.boutonEstomper = _bouton(ligneE, "kta-v3d-btn-mode kta-v3d-btn-estomper", "", _t("vue3d.estomperAide"),
      "estomper");
    const icE = document.createElement("span");
    icE.className = "kta-v3d-btn-icone";
    icE.setAttribute("aria-hidden", "true");
    icE.innerHTML = _ico("cloud-fog");
    e.boutonEstomper.appendChild(icE);
    e.boutonEstomper.appendChild(document.createTextNode(_t("vue3d.estomperNom")));
    // Ciel qui descend sur l'eau (vue3dEau.js > reglerCielEau, retenu par plan) : nom sur sa ligne, trois crans
    // exclusifs dessous, en pastilles comme les niveaux montrés ; plan avec de l'eau seulement (_majSansObjet).
    const ligneCiel = document.createElement("div");
    ligneCiel.className = "kta-v3d-reglages-ligne kta-v3d-niveaux-vus";
    ligneCiel.setAttribute("role", "group");
    ligneCiel.setAttribute("aria-label", _t("vue3d.cielEauTitre"));
    tuile.appendChild(ligneCiel);
    const nomCiel = document.createElement("span");
    nomCiel.className = "kta-v3d-niveaux-vus-nom";
    nomCiel.setAttribute("aria-hidden", "true");
    _poserIcone(nomCiel, "waves", _t("vue3d.cielEauNom"));
    ligneCiel.appendChild(nomCiel);
    e.ligneCielEau = ligneCiel;
    e.boutonsCielEau = ["toujours", "noyee", "jamais"].map(function (k) {
      const b = _bouton(ligneCiel, "kta-v3d-btn-mode kta-v3d-btn-niveaux", _t("vue3d.cielEau." + k),
        _t("vue3d.cielEau." + k + "Aide"), "cielEau");
      b.dataset.cielEau = k;
      return b;
    });
    _majCielEau();
    // Capture de la vue : une ligne seule en bas de la tuile (la rangée du haut tient déjà 9 boutons au téléphone).
    const ligneC = document.createElement("div");
    ligneC.className = "kta-v3d-reglages-ligne";
    tuile.appendChild(ligneC);
    e.boutonCapturer = _bouton(ligneC, "kta-v3d-btn-mode kta-v3d-btn-capturer", "", _t("vue3d.capturerAide"),
      "capturer");
    const icC = document.createElement("span");
    icC.className = "kta-v3d-btn-icone";
    icC.setAttribute("aria-hidden", "true");
    icC.innerHTML = _ico("camera");
    e.boutonCapturer.appendChild(icC);
    e.boutonCapturer.appendChild(document.createTextNode(_t("vue3d.capturerNom")));
    _majNiveauxVus();
    ov.appendChild(haut);
    e.haut = haut;
    // Mode suivi / libre toujours visible hors de la tuile (c'est ce qui compte en marchant) : pastille discrète en
    // haut à gauche, non touchable (la bascule est dans la tuile, et la scène reste touchable autour).
    const indic = document.createElement("div");
    indic.className = "kta-v3d-mode-indic";
    indic.setAttribute("role", "status");
    ov.appendChild(indic);
    e.indicMode = indic;
    // Bandeau sous la rangée du haut : celui du guidage de la carte, posé ici (vue3dOutils.js > _hebergerBandeau) ;
    // les toasts de l'app et la fiche d'un POI passent dessous (_majSousHaut).
    e.bandeau = _hebergerBandeau(ov);
    e.bandeauVu = false;
    if (e.commandes === "pave") {
      const pad = document.createElement("div");
      pad.className = "kta-v3d-pad";
      _bouton(pad, "kta-v3d-tg", "↶", _t("vue3d.tournerGauche"), "tg");
      _bouton(pad, "kta-v3d-av", "▲", _t("vue3d.avancer"), "av");
      _bouton(pad, "kta-v3d-td", "↷", _t("vue3d.tournerDroite"), "td");
      _bouton(pad, "kta-v3d-ga", "◀", _t("vue3d.pasGauche"), "ga");
      _bouton(pad, "kta-v3d-ar", "▼", _t("vue3d.reculer"), "ar");
      _bouton(pad, "kta-v3d-dr", "▶", _t("vue3d.pasDroite"), "dr");
      ov.appendChild(pad);
      e.pave = pad;
      ov.classList.add("kta-v3d-avec-pave");   // le bandeau de mesure passe au-dessus du pavé (css)
    }
    // Zoom et inclinaison (vue plongeante seulement) : + − à gauche de ▲ ▼, en bas à droite (la tuile ⚙️ ouverte ne
    // les recouvre pas). Ordre du DOM = ordre de tabulation : +, ▲, −, ▼ (grille de deux colonnes).
    const incl = document.createElement("div");
    incl.className = "kta-v3d-incl";
    incl.hidden = true;
    e.zoomPlus = _bouton(incl, "kta-v3d-btn-petit", "+", _t("vue3d.zoomPlus"), "zoomPlus");
    _bouton(incl, "kta-v3d-btn-petit", "▲", _t("vue3d.inclinaisonPlus"), "inclPlus");
    e.zoomMoins = _bouton(incl, "kta-v3d-btn-petit", "−", _t("vue3d.zoomMoins"), "zoomMoins");
    _bouton(incl, "kta-v3d-btn-petit", "▼", _t("vue3d.inclinaisonMoins"), "inclMoins");
    ov.appendChild(incl);
    e.boutonsIncl = incl;
    // ⌖ : caméra de la vue plongeante ramenée sur la place, au-dessus de la grille ; montré caméra détachée seulement.
    e.boutonPlace = _bouton(ov, "kta-v3d-btn-petit kta-v3d-place", "⌖", _t("vue3d.surPlace"), "place");
    e.boutonPlace.hidden = true;
    // Niveau en vue d'édition (_majNiveauEdition) : ▲ niveau ▼ à gauche, sous la rangée du haut.
    const nivE = document.createElement("div");
    nivE.className = "kta-v3d-niveau-edition";
    nivE.setAttribute("role", "group");
    nivE.setAttribute("aria-label", _t("vue3d.niveauEdition"));
    nivE.hidden = true;
    e.niveauEditionHaut = _bouton(nivE, "kta-v3d-btn-petit", "▲", _t("vue3d.niveauEditionHaut"), "niveauEditionHaut");
    e.niveauEditionValeur = document.createElement("span");
    e.niveauEditionValeur.className = "kta-v3d-niveau-edition-valeur";
    e.niveauEditionValeur.setAttribute("aria-live", "polite");
    nivE.appendChild(e.niveauEditionValeur);
    e.niveauEditionBas = _bouton(nivE, "kta-v3d-btn-petit", "▼", _t("vue3d.niveauEditionBas"), "niveauEditionBas");
    ov.appendChild(nivE);
    e.boiteNiveauEdition = nivE;
    // Bandeau de la mesure 📐 en cours (_majBandeauMesure) : en bas, entre la boussole et la grille, lu à voix haute.
    const mes = document.createElement("div");
    mes.className = "kta-v3d-mesure";
    mes.setAttribute("role", "status");
    mes.setAttribute("aria-live", "polite");
    mes.hidden = true;
    ov.appendChild(mes);
    e.bandeauMesure = mes;
    // Rose des vents (image de la boussole 2D, précachée).
    const bous = document.createElement("div");
    bous.className = "kta-v3d-boussole";
    bous.setAttribute("role", "img");
    bous.setAttribute("aria-label", _t("vue3d.boussole"));
    const rose = document.createElement("img");
    rose.className = "kta-v3d-rose";
    rose.src = "icon/compass.svg";
    rose.alt = "";
    rose.draggable = false;
    bous.appendChild(rose);
    ov.appendChild(bous);
    e.rose = rose; e.boussole = bous;
    _appliquerBoussole();
    // Mini-carte : après la zone du joystick dans le document (agrandie au centre, elle passe au-dessus).
    _monterMiniCarte(ov);
    _appliquerGuidage();
    _appliquerFichesObjets();
    _majQualite();
    if (stats) _monterMesure(ov);
    // Passage vers un autre niveau (🪜), à gauche, montré près d'un passage en mode libre (_majPassage).
    const niv = document.createElement("div");
    niv.className = "kta-v3d-niveaux";
    niv.setAttribute("role", "group");
    niv.setAttribute("aria-label", _t("vue3d.passage"));
    niv.hidden = true;
    ov.appendChild(niv);
    e.boiteNiveaux = niv;
    // Commandes du survol de l'itinéraire (_majBarreSurvol), en bas à droite ; vide et cachée hors survol.
    const survol = document.createElement("div");
    survol.className = "kta-v3d-survol";
    survol.setAttribute("role", "group");
    survol.setAttribute("aria-label", _t("vue3d.survol.groupe"));
    survol.hidden = true;
    ov.appendChild(survol);
    e.barreSurvol = survol;
    _monterOutils(ov);
    // 🎮 Add-ons visibles (manifeste sans `secret`, allumés dans Configuration › Add-ons) : PREMIÈRE ligne de la tuile
    // (décision produit : en bas, la tuile qui défile le cachait), masquée tant qu'il n'y en a aucun (la rangée du
    // haut tient sur une ligne au téléphone, décision produit).
    e.boutonAddons = _bouton(e.tuileReglages, "kta-v3d-btn-mode kta-v3d-btn-addons", _t("vue3d.addons"),
      _t("vue3d.addons"), "addons", "gamepad-2");
    e.boutonAddons.hidden = true;
    e.tuileReglages.insertBefore(e.boutonAddons, e.tuileReglages.firstChild);
    _majBoutonAddons();
    _monterSuiteReglages(e.tuileReglages);
    ov.appendChild(e.tuileReglages);
    document.body.appendChild(ov);
    e.ov = ov; e.cv = cv;
    document.documentElement.classList.add("kta-vue3d-ouverte");
    _majBoutonSuivre();
    _majHauteur();
    if (window.FilterPanel && typeof window.FilterPanel.majBadge === "function") window.FilterPanel.majBadge();
    _majSousHaut();
    _majBarreSurvol();
  }

  // ── Tuile des réglages (⚙️) ─────────────────────────────────────────────────────────────────────────
  // Téléphone, debout ou couché : même seuil que le bloc de terrain (style.css > .kta-bloc-voir-reglages).
  const TELEPHONE = "(max-width: 700px), (max-height: 500px)";
  function _telephone() { return !!(window.matchMedia && window.matchMedia(TELEPHONE).matches); }

  // Le plan a-t-il une zone d'eau (tous niveaux, session et calques) ? Un niveau coché noyé ne compte pas : le
  // réglage du plafond ne le touche pas (vue3dEau.js > _cielEauMode).
  function _planAvecEau() {
    return _tab(window.getZones).concat(_tab(window.getAllEmbeddedZones)).some(function (z) {
      return !!z && z.type === "eau";
    });
  }

  // Réglages sans objet ici, cachés : mini-carte et distance des points vus d'en haut, plafond sur l'eau d'un plan
  // sans eau. Relu à l'ouverture de la tuile et au changement de vue (_appliquerVue).
  function _majSansObjet() {
    const e = _e, haut = e.vue === "plongee";
    if (e.boutonMiniCarte) e.boutonMiniCarte.hidden = haut;
    if (e.lignePoints) e.lignePoints.hidden = haut;
    if (e.ligneCielEau) e.ligneCielEau.hidden = !_planAvecEau();
  }

  // Ouverte sous ⚙️, alignée à droite ; fermée par ⚙️, Échap ou un toucher ailleurs dans la vue (_brancher).
  function _basculerReglages(ouvrir) {
    const e = _e, t = e && e.tuileReglages;
    if (!t) return false;
    const voulu = typeof ouvrir === "boolean" ? ouvrir : t.hidden;
    if (voulu) _fermerMenuHaut();
    if (voulu === !t.hidden) return voulu;
    if (voulu) {
      const b = e.boutonReglages.getBoundingClientRect(), o = e.ov.getBoundingClientRect();
      t.style.top = Math.round(b.bottom - o.top + 6) + "px";
    } else if (e.reglageHauteur && !e.reglageHauteur.hidden) {
      _basculerReglageHauteur();
    }
    // 🩸 Commande cachée avec le focus (Échap, ou un toucher ailleurs) : il revient à ⚙️, sinon il tombe sur la page,
    // et les flèches du menu « Textures » changeraient encore de cran (WebKit le lui laisse).
    if (!voulu && t.contains(document.activeElement)) e.boutonReglages.focus({ preventScroll: true });
    if (voulu) _majSansObjet();
    t.hidden = !voulu;
    if (voulu) _majSuiteReglages();
    e.boutonReglages.setAttribute("aria-expanded", voulu ? "true" : "false");
    _majNiveauEdition();
    return voulu;
  }

  // Indice de suite de la tuile ⚙️ (décision produit) : dégradé et chevron collés au bas visible (`sticky`), montrés
  // tant que la tuile déborde et n'est pas défilée jusqu'au bout ; un toucher sur le chevron défile d'une page.
  // Relu au défilement et par un ResizeObserver de la tuile et de ses lignes (une ligne montrée ou cachée, 🎮 compris,
  // rotation) ; débranché par _demonter. 🩸 Sa marge haute négative (css/vue3d.css) le pose sur les dernières lignes
  // sans changer la hauteur défilable : sinon le montrer au bas du défilement le ferait cacher, puis revenir.
  function _monterSuiteReglages(t) {
    const e = _e;
    const s = document.createElement("div");
    s.className = "kta-v3d-reglages-suite";
    s.hidden = true;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "kta-v3d-reglages-suite-btn";
    b.title = _t("vue3d.reglagesSuite");
    b.setAttribute("aria-label", b.title);
    b.innerHTML = _ico("chevron-down");
    s.appendChild(b);
    t.appendChild(s);
    e.suiteReglages = s;
    // 🩸 Au doigt, le click synthétisé n'arrive pas toujours (gestes de la vue posés sur le toucher) : on défile au
    // pointerdown ; le click ne sert qu'au clavier (Entrée, Espace), ignoré juste après un pointerdown.
    let appui = 0;
    const defiler = function () { t.scrollBy({ top: Math.max(40, t.clientHeight - 60), behavior: "smooth" }); };
    b.addEventListener("pointerdown", function (ev) { ev.preventDefault(); appui = performance.now(); defiler(); });
    b.addEventListener("click", function () { if (performance.now() - appui > 700) defiler(); });
    t.addEventListener("scroll", _majSuiteReglages, { passive: true });
    if (typeof ResizeObserver === "function") {
      e.observateurSuite = new ResizeObserver(_majSuiteReglages);
      e.observateurSuite.observe(t);
      Array.prototype.forEach.call(t.children, function (c) { if (c !== s) e.observateurSuite.observe(c); });
    }
  }

  function _majSuiteReglages() {
    const e = _e, t = e && e.tuileReglages, s = e && e.suiteReglages;
    if (!t || !s || t.hidden) return;
    const suite = t.scrollHeight - t.scrollTop - t.clientHeight > 2;
    if (s.hidden === suite) s.hidden = !suite;
  }

  // Boussole montrée ou masquée (config.js > getVue3DBoussole) ; masquée, rien ne bouge autour (joystick, 🪜).
  function _appliquerBoussole() {
    const e = _e, oui = typeof window.getVue3DBoussole !== "function" || window.getVue3DBoussole() === true;
    if (e.boussole) e.boussole.hidden = !oui;
    if (e.boutonBoussole) e.boutonBoussole.setAttribute("aria-pressed", oui ? "true" : "false");
    _majRepere();
    return oui;
  }

  function _basculerBoussole() {
    const e = _e;
    if (!e) return null;
    const oui = !(e.boussole && !e.boussole.hidden);
    if (typeof window.setVue3DBoussole === "function") window.setVue3DBoussole(oui);
    else if (e.boussole) e.boussole.hidden = !oui;
    return _appliquerBoussole();
  }

  // ── Hauteur des galeries (même chiffre que ⛏️ Volume exploité) ──────────────────────────────────────

  // Hauteur de galerie d'un niveau (null : plan à un niveau), défaut sans config.js.
  function _hauteurDuNiveau(niveau) {
    const v = typeof window.getNiveauVertical === "function" ? window.getNiveauVertical(niveau).hauteurM : null;
    return v > 0 ? v : HAUTEUR_DEFAUT;
  }

  // Niveau changé (ou hauteur réglée ailleurs, ⛏️) : la scène prend la hauteur de son niveau avant d'être refaite.
  function _prendreHauteurDuNiveau() {
    const e = _e, h = _hauteurDuNiveau(e.niveau);
    if (h === e.hauteur) return;
    e.hauteur = h;
    e.oeil = _oeil(h);
    e.chevSig = null;
    if (e.boutonHauteur) _majHauteur();
  }

  function _oeil(h) { return Math.min(OEIL, Math.max(0.4, h * 0.8)); }

  // (décision produit) Plan multi-niveau : ⛏️ n'ouvre pas le − / + : il ouvre la table « Profondeur et hauteur des
  // niveaux » (profondeurNiveaux.js > ouvrirSaisie, celle de Réglages), où chaque niveau a sa hauteur — la régler seule
  // ici recalculerait les pentes des jonctions sans montrer les autres niveaux. À la fermeture, la scène est refaite.
  // reglerHauteur (API) suit la même règle : sur un tel plan elle rend la hauteur courante sans rien écrire.
  function _hauteurFigee() { return (window.APP_CONFIG || {}).multiLevel === true; }

  function _majHauteur() {
    const e = _e, txt = typeof window.formatDistance === "function" ? window.formatDistance(e.hauteur, 1)
      : e.hauteur.toFixed(1) + " m";
    // Icône de l'outil Volume exploité, dont c'est le même chiffre (↕ dit déjà « passage entre niveaux » en 2D).
    if (e.boutonHauteur) {
      _poserIcone(e.boutonHauteur, "pickaxe", _t("vue3d.hauteurReglage") + " ");
      const val = document.createElement("span");
      val.className = "kta-v3d-btn-valeur";
      val.textContent = txt;
      e.boutonHauteur.appendChild(val);
      const fige = _hauteurFigee(), titre = _t(fige ? "vue3d.hauteurNiveaux" : "vue3d.hauteur");
      e.boutonHauteur.classList.toggle("kta-v3d-btn-hauteur-niveaux", fige);
      e.boutonHauteur.title = titre;
      e.boutonHauteur.removeAttribute("aria-label");   // lu : son texte, valeur comprise ; le titre explique
      if (fige && e.reglageHauteur && !e.reglageHauteur.hidden) _basculerReglageHauteur();
    }
    if (e.hauteurValeur) e.hauteurValeur.textContent = txt;
    if (e.hauteurMoins) e.hauteurMoins.disabled = e.hauteur <= HAUTEUR_REGLAGE.min;
    if (e.hauteurPlus) e.hauteurPlus.disabled = e.hauteur >= HAUTEUR_REGLAGE.max;
  }

  // Plan multi-niveau : la table des niveaux par-dessus la vue ; fermée, la scène reprend hauteurs et sols.
  function _ouvrirHauteursNiveaux() {
    if (!window.ProfondeurNiveaux || typeof window.ProfondeurNiveaux.ouvrirSaisie !== "function") return;
    window.ProfondeurNiveaux.ouvrirSaisie({ apres: function () {
      const e = _e;
      if (!e) return;
      _reindexer();
      _majMarqueursIti();
      _majItiPentes();
      _majHauteur();
      e.chevSig = null;
      e.sale = true;
    } });
  }

  function _basculerReglageHauteur() {
    const e = _e, r = e.reglageHauteur;
    if (!r || (r.hidden && _hauteurFigee())) return;   // multi-niveau : se referme, ne s'ouvre pas
    r.hidden = !r.hidden;
    e.boutonHauteur.setAttribute("aria-expanded", r.hidden ? "false" : "true");
    _majSousHaut();
  }

  // Hauteur bornée à HAUTEUR_REGLAGE et arrondie à 0,1 m, écrite pour le plan (⛏️ Volume exploité la relit), puis
  // tuiles refaites à cette hauteur (structures, tubes, remblais, murs, rideaux, plafond, œil) ; position, cap, niveau
  // et rendu gardés. Une hauteur saisie hors bornes dans ⛏️ est montrée telle quelle jusqu'au premier − / +.
  // Rend la hauteur retenue (null : vue fermée). Plan multi-niveau : sans effet, rend la hauteur courante.
  function reglerHauteur(m) {
    const e = _e;
    if (!e) return null;
    if (_hauteurFigee()) return e.hauteur;
    const v = Math.round(Math.max(HAUTEUR_REGLAGE.min, Math.min(HAUTEUR_REGLAGE.max, Number(m))) * 10) / 10;
    if (!Number.isFinite(v)) return e.hauteur;
    if (typeof window.setHauteurNiveau === "function") window.setHauteurNiveau(e.niveau, v);
    if (v !== e.hauteur) {
      e.hauteur = v;
      e.oeil = _oeil(v);
      // Galeries inclinées : leur hauteur de départ (et leur dénivelé sans sols) suit celle du niveau.
      e.pentes = _pentesDuNiveau(e.niveau, e.jonctions || []);
      e.volPassages = (e.volPassages || []).filter(function (q) {
        if (q.genre === "pente") _libererVolume(q);
        return q.genre !== "pente";
      }).concat(_volumesPentes());
      _refaireTuiles();
      _majMarqueursIti();   // étapes et 🏁 posées sur un volume : elles suivent sa hauteur
      _majItiPentes();
      e.chevSig = null;
    }
    _majHauteur();
    return v;
  }

  function _compter(o, cle) { o[cle] = (o[cle] || 0) + 1; }

  // ── Fenêtres de l'app au-dessus de la vue, clavier ──────────────────────────────────────────────────

  // Une fenêtre de l'app couvre la vue (au centre de l'écran, un élément qui n'est pas de la vue) ? Les toasts ne
  // comptent pas : ils laissent passer les touchers (pointer-events: none), elementFromPoint les ignore aussi.
  function _recouverte() {
    const e = _e, r = e.ov.getBoundingClientRect();
    const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!el && !e.ov.contains(el);
  }

  // Touche tapée dans un champ de la fiche (note, niveau) ?
  function _champFiche(ev) {
    return !!(ev.target && ev.target.closest && ev.target.closest(".kta-v3d-fiche textarea, .kta-v3d-fiche select"));
  }

  // Raccourci de la carte (shortcuts.js : E M Z S T P L B R) que la vue ne traite pas : arrêté, sinon l'édition, la
  // légende ou la recherche s'ouvrent derrière la vue. « ? » (aide-mémoire, avec Maj), un modificateur ou un champ
  // de saisie passent : shortcuts.js les ignore déjà, et le champ garde ses écouteurs.
  // 🩸 stopPropagation en capture sur document : un écouteur de document en phase de bouillonnement ne reçoit plus
  // ces lettres non plus. Un add-on qui veut une lettre de la carte l'écoute sur window en capture (mkmg : R).
  function _raccourciCarte(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey) return false;
    const t = ev.target, tag = t && t.tagName ? t.tagName.toUpperCase() : "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (t && t.isContentEditable)) return false;
    const S = window.KtaShortcuts, k = (ev.key || "").toUpperCase();
    return !!S && typeof S.listMapping === "function" && S.listMapping().some(function (m) { return m.key === k; });
  }

  // Tab reste dans la vue (fenêtre modale) : du dernier bouton on revient au premier, et inversement.
  function _tabulation(ev) {
    const e = _e, champs = e.ov.querySelectorAll("button, input, textarea, select");
    const liste = Array.prototype.filter.call(champs, function (b) {
      return !b.disabled && b.offsetParent !== null;
    });
    if (!liste.length) return;
    const i = liste.indexOf(document.activeElement), der = liste.length - 1;
    const cible = ev.shiftKey ? (i <= 0 ? liste[der] : null) : (i < 0 || i === der ? liste[0] : null);
    if (!cible) return;
    ev.preventDefault();
    ev.stopPropagation();
    cible.focus();
  }

  // ≡ = le panneau ≡ Filtres de la carte (filterPanel.js), posé par-dessus la vue : un seul état, partagé.
  function _ouvrirFiltres() {
    if (window.FilterPanel && typeof window.FilterPanel.ouvrir === "function") window.FilterPanel.ouvrir();
  }

  // 🚨 = le bouton de l'en-tête (SortieUrgence.declencher). Sans position connue du tracker, elle se demande sur la
  // carte 2D : la vue se ferme d'abord, sinon le pointeur « Où es-tu ? » resterait sous elle.
  function _urgence() {
    _arreterSurvol("urgence");
    const S = window.SortieUrgence;
    if (!S || typeof S.declencher !== "function") {
      if (window.OOMGuard && typeof window.OOMGuard.showToast === "function") {
        window.OOMGuard.showToast(_t("ui.refonte.sortie_indispo"), "error");
      }
      return;
    }
    if (typeof S.demandeLaCarte === "function" && S.demandeLaCarte()) {
      fermer().then(function () { S.declencher(); });
      return;
    }
    S.declencher();
  }

  Object.assign(V, { TOUCHES, TOUCHES_INCLINAISON, TOUCHES_ZOOM, TOUCHE_VUE, _allerFavori, _basculerBoussole,
    _trackerAttend,
    _basculerReglageHauteur, _basculerReglages, _bouton, _champFiche, _choixRecherche, _commandesVoulues, _compter,
    _dansPlan, _fermerFiche, _fermerMenuHaut, _fermerPourPlan, _hauteurDuNiveau, _hauteurFigee, _historique,
    _htmlFiche, _ico, _liaisonsPortail, _lireTracker, _majBoutonSuivre, _majDessin, _majPortails,
    _majSansObjet, _telephone, _monterDom, _oeil,
    _ouvrirFiche, _ouvrirFicheObjet, _ouvrirFiltres, _ouvrirHauteursNiveaux, _ouvrirMenuHaut, _ouvrirOutil,
    _ouvrirRecherche, _pointSol, _poserAuSol, _poserIcone, _poserSommet, _prendreHauteurDuNiveau, _prisePresence,
    _publierPosition, _raccourciCarte, _rechercheDispo, _recouverte, _tabulation, _texteIco, _tolerancePlan,
    _trackerActif, _urgence, _voirSurCarte, allerA, allerSurTracker, basculerSuivi, origineItineraire,
    placerSurTracker, raccourcis, reglerHauteur, trackerRecale });
})();
