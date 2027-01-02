/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dReglages.js — tuile ⚙️ des réglages de la vue 3D : ses quatre volets (Vue, Graphismes, Repères, Niveaux), ses
// trois formes, ses onglets, ses explications, l'indice de suite. Un seul DOM pour les trois formes (_forme) :
// « panneau » (tablette, ordinateur) ancré sous ⚙️, volets à la suite sous leur titre ; au téléphone un volet à la
// fois, « feuille » basse (debout) ou « rail » d'onglets en colonne (couché), qui laissent voir la galerie.
// ⚠️ contrat (décision produit) : noms et ordre des volets, Capturer et Add-ons en bas de Vue.
// Les réglages eux-mêmes et leur état (_majLampe, _majNiveauxVus…) vivent dans le fichier qui les joue.
// Partie de la vue 3D : espace partagé et contrats en tête de vue3d.js.

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { POINTS, PORTEE, REGLAGE_LAMPE, _basculerReglageHauteur, _bouton, _fermerMenuHaut, _ico,
    _lampeEnVigueur, _majCielEau, _majLampe, _majLimiter, _majNiveauEdition, _majNiveauxVus, _majPortee,
    _poserIcone, _t, _tab, _trackerActif } = V;
  // Définis dans un fichier chargé après celui-ci : liés à la fin du chargement (V.aLier).
  let _agrandirMiniCarte, _lignesSol, _majBoutonAddons, _majSousHaut;
  V.aLier.push(function () { ({ _agrandirMiniCarte, _lignesSol, _majBoutonAddons, _majSousHaut } = V); });
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  // Téléphone, debout ou couché : même seuil que le bloc de terrain (style.css > .kta-bloc-voir-reglages).
  const TELEPHONE = "(max-width: 700px), (max-height: 500px)";
  const COUCHE = "(max-height: 500px) and (orientation: landscape)";
  const VOLETS = [["vue", "box"], ["graphismes", "sparkles"], ["reperes", "map-pin"], ["niveaux", "layers"]];

  const PLACE_MIN = 240;   // px gardés au bandeau et à la mini-carte à gauche du panneau

  function _media(m) { return !!(window.matchMedia && window.matchMedia(m).matches); }
  function _telephone() { return _media(TELEPHONE); }
  function _forme() { return !_telephone() ? "panneau" : _media(COUCHE) ? "rail" : "feuille"; }

  // ── Montage ─────────────────────────────────────────────────────────────────────────────────────────

  function _el(parent, balise, cls) {
    const d = document.createElement(balise);
    d.className = cls;
    parent.appendChild(d);
    return d;
  }

  // Bouton hors des lignes de réglage (onglet, ⓘ, croix) : icône, et texte dans `texte` s'il est donné.
  function _boutonNu(parent, cls, action, icone, titre, texte) {
    const b = _el(parent, "button", cls);
    b.type = "button";
    b.dataset.v3d = action;
    b.innerHTML = _ico(icone);
    if (texte) _el(b, "span", "kta-v3d-onglet-nom").textContent = texte;
    else { b.title = titre; b.setAttribute("aria-label", titre); }
    return b;
  }

  // ⓘ : montre ou cache ce que fait chaque réglage (_majExplications), ce que le survol dit déjà à la souris.
  function _boutonAide(parent) {
    const b = _boutonNu(parent, "kta-v3d-onglet-outil", "reglagesAide", "info", _t("vue3d.reglagesExpliquer"));
    b.setAttribute("aria-pressed", "false");
    _e.boutonsAide.push(b);
    return b;
  }

  // Explication sous un réglage : `texte()` lu quand elle se montre, `cible` = l'élément dont elle suit le `hidden`.
  function _expliquer(parent, cible, texte) {
    const p = _el(parent, "p", "kta-v3d-explication");
    p.hidden = true;
    _e.explications.push({ p: p, cible: cible, texte: texte });
  }

  // Interrupteur : icône et nom (la case est dessinée par css/vue3d.css depuis aria-pressed).
  function _interrupteur(parent, cls, action, icone, nom, titre) {
    const b = _bouton(parent, "kta-v3d-btn-mode " + cls, "", titre, action);
    if (icone.indexOf(".svg") > 0) {
      const ic = _el(b, "img", "kta-v3d-btn-icone");
      ic.src = icone; ic.alt = ""; ic.draggable = false;
    } else {
      const s = _el(b, "span", "kta-v3d-btn-icone");
      s.setAttribute("aria-hidden", "true");
      s.innerHTML = _ico(icone);
    }
    b.appendChild(document.createTextNode(nom));
    return b;
  }

  // Choix exclusif : nom, puis les choix en pastilles rondes (un seul pressé). `l` = [[valeur, nom, titre, action,
  // classe]] ; la valeur est écrite dans data-<cle>. `sansNom` : le nom reste dit aux lecteurs d'écran seulement.
  function _choix(parent, icone, nom, cle, l, sansNom) {
    const ligne = _el(parent, "div", "kta-v3d-reglages-ligne kta-v3d-niveaux-vus");
    ligne.setAttribute("role", "group");
    ligne.setAttribute("aria-label", nom);
    if (!sansNom) {
      const n = _el(ligne, "span", "kta-v3d-niveaux-vus-nom");
      n.setAttribute("aria-hidden", "true");
      _poserIcone(n, icone, nom);
    }
    const boutons = l.map(function (c) {
      const b = _bouton(ligne, "kta-v3d-btn-mode kta-v3d-btn-niveaux" + (c[4] ? " " + c[4] : ""), c[1], c[2], c[3]);
      if (cle) b.dataset[cle] = c[0];
      return b;
    });
    return { ligne: ligne, boutons: boutons };
  }

  // Curseur libre (réglage de cet appareil), valeur écrite à côté ; flèches, Origine et Fin au clavier (le clavier de
  // la vue leur laisse leurs touches, _brancher). Grisé pendant une greffe qui fige les réglages (_majCurseur).
  function _curseur(parent, id, icone, nom, aide, b, pas, valeur) {
    const ligne = _el(parent, "div", "kta-v3d-curseur");
    const lab = _el(ligne, "label", "kta-v3d-curseur-nom");
    lab.htmlFor = id;
    _poserIcone(lab, icone, _t(nom));
    const c = _el(ligne, "input", "kta-v3d-curseur-champ");
    c.type = "range";
    c.id = id;
    c.min = String(b.min); c.max = String(b.max); c.step = String(pas);
    c.value = String(valeur);
    c.title = _t(aide);
    const val = _el(ligne, "span", "kta-v3d-curseur-valeur");
    val.setAttribute("aria-hidden", "true");   // dite par aria-valuetext du curseur
    _expliquer(parent, ligne, function () { return _t(aide); });
    return { champ: c, valeur: val, ligne: ligne };
  }

  // Titre du choix pressé d'un groupe : l'explication d'un choix exclusif est celle du choix en cours.
  function _titrePresse(boutons) {
    const b = boutons.find(function (x) { return x.getAttribute("aria-pressed") === "true"; });
    return b ? b.title : "";
  }

  function _monterVue(v) {
    const e = _e;
    // Libre / Suivi (vue3dInterface.js > _majBoutonSuivre).
    let c = _choix(v, "joystick", _t("vue3d.deplacerNom"), null, [
      ["", _t("vue3d.etatLibre"), _t("vue3d.passerLibre"), "libre", "kta-v3d-btn-libre"],
      ["", _t("vue3d.etatSuivi"), _t("vue3d.suivre"), "suivre", "kta-v3d-btn-suivre"]]);
    e.boutonLibre = c.boutons[0]; e.boutonSuivre = c.boutons[1];
    _expliquer(v, c.ligne, function () {
      return _trackerActif() ? _titrePresse([e.boutonLibre, e.boutonSuivre]) : _t("vue3d.suiviIndispo");
    });
    c = _choix(v, "eye", _t("vue3d.regarderNom"), null, [
      ["", _t("vue3d.regarder.yeux"), _t("vue3d.regarder.yeuxAide"), "yeux", "kta-v3d-yeux"],
      ["", _t("vue3d.regarder.haut"), _t("vue3d.regarder.hautAide"), "vue", "kta-v3d-vue"]]);
    e.boutonYeux = c.boutons[0]; e.boutonVue = c.boutons[1];
    _expliquer(v, c.ligne, function () { return _t("vue3d.regarder.hautAide"); });
    // Rendu (vue3dDeplacement.js > _appliquerRendu), retenu par plan.
    const rendus = ["mixte", "structures", "galerie"].map(function (k) {
      const n = k.charAt(0).toUpperCase() + k.slice(1);
      return [k, _t("vue3d.mode" + n), _t("vue3d.passer" + n), "rendu", "kta-v3d-btn-rendu"];
    });
    c = _choix(v, "m-pilier", _t("vue3d.renduNom"), "rendu", rendus);
    e.boutonsRendu = c.boutons;
    _expliquer(v, c.ligne, function () { return _titrePresse(e.boutonsRendu); });
    // Hauteur des galeries : − valeur + dessous, ouvert par la ligne (_basculerReglageHauteur).
    e.boutonHauteur = _bouton(v, "kta-v3d-btn-mode kta-v3d-btn-hauteur", "", _t("vue3d.hauteur"), "hauteur");
    e.boutonHauteur.setAttribute("aria-expanded", "false");
    const regl = _el(v, "div", "kta-v3d-hauteur");
    regl.setAttribute("role", "group");
    regl.setAttribute("aria-label", _t("vue3d.hauteurReglage"));
    regl.hidden = true;
    e.hauteurMoins = _bouton(regl, "", "−", _t("vue3d.hauteurMoins"), "hauteurMoins");
    e.hauteurValeur = _el(regl, "span", "kta-v3d-hauteur-valeur");
    e.hauteurValeur.setAttribute("aria-live", "polite");
    e.hauteurPlus = _bouton(regl, "", "+", _t("vue3d.hauteurPlus"), "hauteurPlus");
    e.reglageHauteur = regl;
    _expliquer(v, e.boutonHauteur, function () { return e.boutonHauteur.title; });
    // Actions, pas des réglages. 🎮 caché tant qu'aucun add-on n'est visible (_majBoutonAddons).
    const ligne = _el(v, "div", "kta-v3d-reglages-ligne kta-v3d-reglages-actions");
    e.boutonCapturer = _bouton(ligne, "kta-v3d-btn-mode kta-v3d-btn-capturer", _t("vue3d.capturerNom"),
      _t("vue3d.capturerAide"), "capturer", "camera");
    e.boutonAddons = _bouton(ligne, "kta-v3d-btn-mode kta-v3d-btn-addons", _t("vue3d.addons"), _t("vue3d.addons"),
      "addons", "gamepad-2");
    e.boutonAddons.hidden = true;
    _expliquer(v, ligne, function () { return _t("vue3d.capturerAide"); });
    _majBoutonAddons();
  }

  function _monterGraphismes(v) {
    const e = _e;
    // « Textures » : un <select> natif, son menu est celui du système (il ne sort pas de l'écran, ne ferme pas la
    // tuile) ; dessous, ce que fait le cran choisi (_majQualite, _majExplications).
    const ligneQ = _el(v, "div", "kta-v3d-qualite");
    const nomQ = _el(ligneQ, "label", "kta-v3d-qualite-nom");
    nomQ.htmlFor = "kta-v3d-qualite";
    _poserIcone(nomQ, "sparkles", _t("vue3d.qualiteNom"));
    e.champQualite = _el(ligneQ, "select", "kta-v3d-qualite-champ");
    e.champQualite.id = "kta-v3d-qualite";
    e.champQualite.setAttribute("aria-describedby", "kta-v3d-qualite-aide");
    (window.V3D_QUALITES || []).forEach(function (q) {
      const o = document.createElement("option");
      o.value = q;
      o.textContent = _t("vue3d.qualite." + q);
      e.champQualite.appendChild(o);
    });
    e.champQualite.addEventListener("change", function () { e.qualiteTouchee = true; _majExplications(); });
    e.aideQualite = _el(ligneQ, "span", "kta-v3d-qualite-aide");
    e.aideQualite.id = "kta-v3d-qualite-aide";
    // Place de la lampe (reglerLampePlace) : au cran Ultra seulement (_majLampePlace).
    const c = _choix(v, "flashlight", _t("vue3d.lampePlaceNom"), "lampePlace", ["main", "frontale"].map(function (k) {
      return [k, _t("vue3d.lampePlace." + k), _t("vue3d.lampePlace." + k + "Aide"), "lampePlace"];
    }), true);
    c.ligne.hidden = true;
    e.ligneLampePlace = c.ligne; e.boutonsLampePlace = c.boutons;
    _expliquer(v, c.ligne, function () { return _titrePresse(e.boutonsLampePlace); });
    const lv = _lampeEnVigueur();
    let k = _curseur(v, "kta-v3d-lampe", "lightbulb", "vue3d.lampe", "vue3d.lampeAide", REGLAGE_LAMPE.intensite, 5,
      lv.intensite);
    e.curseurLampe = k.champ; e.lampeValeur = k.valeur;
    k = _curseur(v, "kta-v3d-faisceau", "flashlight", "vue3d.faisceau", "vue3d.faisceauAide", REGLAGE_LAMPE.faisceau,
      1, lv.faisceau);
    e.curseurFaisceau = k.champ; e.faisceauValeur = k.valeur;
    k = _curseur(v, "kta-v3d-portee", "telescope", "vue3d.portee", "vue3d.porteeAide", PORTEE, 1, e.distance);
    e.curseurPortee = k.champ; e.porteeValeur = k.valeur;
    const ligne = _el(v, "div", "kta-v3d-reglages-ligne");
    e.boutonJour = _interrupteur(ligne, "kta-v3d-btn-jour", "pleinJour", "sun", _t("vue3d.lampeJour"),
      _t("vue3d.lampeJour"));
    e.boutonLimiter = _interrupteur(ligne, "kta-v3d-btn-limiter", "limiter", "shield", _t("vue3d.limiterNom"),
      _t("vue3d.limiter"));
    _expliquer(v, e.boutonJour, function () { return _t("vue3d.lampeJourAide"); });
    _expliquer(v, e.boutonLimiter, function () { return _t("vue3d.limiterAide"); });
  }

  function _monterReperes(v) {
    const e = _e;
    // Montrés ou non (réglages de cet appareil), deux par ligne. La boussole a la rose de la boussole 2D en icône.
    const g = _el(v, "div", "kta-v3d-reglages-ligne kta-v3d-reglages-grille");
    e.boutonBoussole = _interrupteur(g, "kta-v3d-btn-boussole", "boussole", "icon/compass.svg", _t("vue3d.boussoleNom"),
      _t("vue3d.boussoleMontrer"));
    e.boutonMiniCarte = _interrupteur(g, "kta-v3d-btn-minicarte", "miniCarte", "map", _t("vue3d.miniCarteNom"),
      _t("vue3d.miniCarteMontrer"));
    // Guidage : bandeau et chevrons, pas l'itinéraire. Lignes au sol : 3D seulement, l'itinéraire reste.
    e.boutonGuidage = _interrupteur(g, "kta-v3d-btn-guidage", "guidage", "signpost", _t("vue3d.guidageNom"),
      _t("vue3d.guidageMontrer"));
    e.boutonLignesSol = _interrupteur(g, "kta-v3d-btn-lignessol", "lignesSol", "route", _t("vue3d.lignesSolNom"),
      _t("vue3d.lignesSolMontrer"));
    e.boutonLignesSol.setAttribute("aria-pressed", _lignesSol() ? "true" : "false");
    // Fiches des objets au toucher (jamais les POI), coupées par défaut au doigt (config.js > getVue3DFichesObjets).
    e.boutonFiches = _interrupteur(g, "kta-v3d-btn-fiches", "fichesObjets", "info", _t("vue3d.fichesNom"),
      _t("vue3d.fichesMontrer"));
    _expliquer(v, e.boutonGuidage, function () { return _t("vue3d.guidageMontrer"); });
    _expliquer(v, e.boutonLignesSol, function () { return _t("vue3d.lignesSolMontrer"); });
    _expliquer(v, e.boutonFiches, function () { return _t("vue3d.fichesMontrer"); });
    const k = _curseur(v, "kta-v3d-points", "map-pin", "vue3d.points", "vue3d.pointsAide",
      { min: POINTS.min, max: POINTS.max + POINTS.pas }, POINTS.pas, POINTS.defaut);
    e.curseurPoints = k.champ; e.pointsValeur = k.valeur; e.lignePoints = k.ligne;
  }

  function _monterNiveaux(v) {
    const e = _e;
    // Niveaux montrés (reglerNiveauxVus) et leur transparence : plan multi-niveau seulement (_majNiveauxVus).
    const montres = ["voisins", "tous", "mien"].map(function (k) {
      return [k, _t("vue3d.niveauxVus." + k), _t("vue3d.niveauxVus." + k + "Aide"), "niveauxVus"];
    });
    let c = _choix(v, "m-niveaux", _t("vue3d.niveauxVusTitre"), "niveauxVus", montres);
    e.ligneNiveauxVus = c.ligne; e.boutonsNiveauxVus = c.boutons;
    _expliquer(v, c.ligne, function () { return _titrePresse(e.boutonsNiveauxVus); });
    e.ligneEstomper = _el(v, "div", "kta-v3d-reglages-ligne");
    e.boutonEstomper = _interrupteur(e.ligneEstomper, "kta-v3d-btn-estomper", "estomper", "cloud-fog",
      _t("vue3d.estomperNom"), _t("vue3d.estomperAide"));
    _expliquer(v, e.ligneEstomper, function () { return _t("vue3d.estomperAide"); });
    // Plafond sur l'eau (vue3dEau.js > reglerCielEau, retenu par plan) : plan avec de l'eau (_majSansObjet).
    c = _choix(v, "waves", _t("vue3d.cielEauNom"), "cielEau", ["toujours", "noyee", "jamais"].map(function (k) {
      return [k, _t("vue3d.cielEau." + k), _t("vue3d.cielEau." + k + "Aide"), "cielEau"];
    }));
    c.ligne.setAttribute("aria-label", _t("vue3d.cielEauTitre"));
    e.ligneCielEau = c.ligne; e.boutonsCielEau = c.boutons;
    _expliquer(v, c.ligne, function () { return _titrePresse(e.boutonsCielEau); });
  }

  // Tuile fermée, à poser en dernier dans la vue (vue3dInterface.js > _monterDom) : au-dessus de tout.
  function _monterReglages() {
    const e = _e, t = document.createElement("div");
    t.id = "kta-v3d-reglages";
    t.className = "kta-v3d-reglages";
    t.setAttribute("role", "group");
    t.setAttribute("aria-label", _t("vue3d.reglages"));
    t.hidden = true;
    e.tuileReglages = t;
    e.explications = []; e.boutonsAide = []; e.onglets = {}; e.volets = {};
    e.onglet = "vue";   // dernier onglet ouvert, gardé le temps de la vue
    const barre = _el(t, "div", "kta-v3d-onglets"), liste = _el(barre, "div", "kta-v3d-onglets-liste");
    liste.setAttribute("role", "tablist");
    liste.setAttribute("aria-label", _t("vue3d.reglages"));
    e.listeOnglets = liste;
    const corps = _el(t, "div", "kta-v3d-reglages-corps");
    e.corpsReglages = corps;
    const monter = { vue: _monterVue, graphismes: _monterGraphismes, reperes: _monterReperes, niveaux: _monterNiveaux };
    VOLETS.forEach(function (d) {
      const nom = d[0], txt = _t("vue3d.onglet." + nom);
      const o = _boutonNu(liste, "kta-v3d-onglet", "onglet", d[1], txt, txt);
      o.id = "kta-v3d-onglet-" + nom;
      o.dataset.onglet = nom;
      o.setAttribute("role", "tab");
      o.setAttribute("aria-controls", "kta-v3d-volet-" + nom);
      e.onglets[nom] = o;
      const v = _el(corps, "section", "kta-v3d-volet");
      v.id = "kta-v3d-volet-" + nom;
      v.dataset.volet = nom;
      e.volets[nom] = v;
      const titre = _el(v, "div", "kta-v3d-volet-titre"), h = _el(titre, "span", "kta-v3d-volet-nom");
      h.id = "kta-v3d-titre-" + nom;
      _poserIcone(h, d[1], txt);
      if (nom === "vue") _boutonAide(titre);
      monter[nom](v);
    });
    _boutonAide(barre);
    _boutonNu(barre, "kta-v3d-onglet-outil kta-v3d-onglet-fermer", "reglagesFermer", "x", _t("vue3d.reglagesFermer"));
    _majPortee(); _majLampe(); _majLimiter(); _majCielEau(); _majNiveauxVus();
    _monterSuiteReglages(corps);
    _majForme();
    return t;
  }

  // ── Forme, onglets, explications ────────────────────────────────────────────────────────────────────

  // Forme selon l'écran : relue à l'ouverture et au redimensionnement (rotation). Classes lues par css/vue3d.css ;
  // rôles : onglets et leurs panneaux au téléphone, groupes titrés ailleurs.
  function _majForme() {
    const e = _e, t = e && e.tuileReglages;
    if (!t) return;
    const f = _forme(), tel = f !== "panneau";
    if (f !== e.formeReglages) {
      e.formeReglages = f;
      t.classList.toggle("kta-v3d-reglages-feuille", f === "feuille");
      t.classList.toggle("kta-v3d-reglages-rail", f === "rail");
      t.classList.toggle("kta-v3d-reglages-onglets", tel);
      e.listeOnglets.setAttribute("aria-orientation", f === "rail" ? "vertical" : "horizontal");
      VOLETS.forEach(function (d) {
        const v = e.volets[d[0]];
        v.setAttribute("role", tel ? "tabpanel" : "group");
        v.setAttribute("aria-labelledby", (tel ? "kta-v3d-onglet-" : "kta-v3d-titre-") + d[0]);
      });
    }
    _majVolets();
    _placerReglages();
  }

  // Largeur du panneau ouvert (tablette, ordinateur) que le bandeau et la mini-carte laissent libre à droite, en px ;
  // 0 s'il ne leur resterait pas PLACE_MIN à sa gauche (fenêtre étroite : ils gardent leur place).
  function _largeurPanneau(o) {
    const e = _e, t = e.tuileReglages;
    if (t.hidden || e.formeReglages !== "panneau") return 0;
    const l = Math.ceil(t.getBoundingClientRect().width);
    return o.width - l - 30 >= PLACE_MIN ? l : 0;
  }

  // Place de la tuile ouverte : sous ⚙️, ou (feuille) collée en bas, au plus haut sous ce qui doit rester visible :
  // rangée du haut, bandeau de guidage, mini-carte. Refaite quand l'un d'eux bouge (_majSousHaut).
  function _placerReglages() {
    const e = _e, t = e && e.tuileReglages;
    if (!t || !e.ov) return;
    const ouverte = !t.hidden, o = e.ov.getBoundingClientRect();
    const rail = ouverte && e.formeReglages === "rail";
    if (e.ov.classList.contains("kta-v3d-rail-ouvert") !== rail) {
      e.ov.classList.toggle("kta-v3d-rail-ouvert", rail);
      _majSousHaut();   // le bandeau change de largeur : son bas aussi
      return;
    }
    const large = _largeurPanneau(o);
    if (large !== (e.largeurPanneau || 0)) {
      e.largeurPanneau = large;
      e.ov.classList.toggle("kta-v3d-panneau-ouvert", large > 0);
      e.ov.style.setProperty("--kta-v3d-panneau", large + "px");
      _majSousHaut();
      return;
    }
    if (!ouverte) return;
    if (e.formeReglages !== "feuille") {
      t.style.top = Math.round(e.boutonReglages.getBoundingClientRect().bottom - o.top + 6) + "px";
      return;
    }
    t.style.top = "";
    let bas = 0;
    [e.haut, e.bandeau, e.mc && e.mc.el].forEach(function (x) {
      if (x) bas = Math.max(bas, x.getBoundingClientRect().bottom - o.top);
    });
    t.style.setProperty("--kta-v3d-feuille-haut", Math.round(bas + 8) + "px");
  }

  // Volets qui ont au moins un réglage ici (Niveaux : rien sur un plan à un niveau et sans eau), et celui qu'on voit.
  function _majVolets() {
    const e = _e;
    if (!e.volets || !e.volets.niveaux || !e.ligneCielEau) return;
    const tel = e.formeReglages !== "panneau";
    const vide = e.ligneNiveauxVus.hidden && e.ligneEstomper.hidden && e.ligneCielEau.hidden;
    if (vide && e.onglet === "niveaux") e.onglet = "vue";
    VOLETS.forEach(function (d) {
      const n = d[0], o = e.onglets[n], choisi = n === e.onglet, sans = n === "niveaux" && vide;
      o.hidden = sans;
      o.setAttribute("aria-selected", choisi ? "true" : "false");
      o.tabIndex = choisi ? 0 : -1;
      e.volets[n].hidden = sans || (tel && !choisi);
    });
    _majExplications();
  }

  function _choisirOnglet(nom) {
    const e = _e;
    if (!e || !e.onglets || !e.onglets[nom] || e.onglets[nom].hidden) return false;
    e.onglet = nom;
    e.qualiteTouchee = false;
    _majVolets();
    e.corpsReglages.scrollTop = 0;
    _majSuiteReglages();
    return true;
  }

  // Flèches, Origine et Fin dans la barre d'onglets ; rend true si la touche est prise.
  function _clavierOnglets(ev) {
    const e = _e, o = ev.target && ev.target.closest && ev.target.closest(".kta-v3d-onglet");
    if (!o || !e.listeOnglets || !e.listeOnglets.contains(o)) return false;
    const l = VOLETS.map(function (d) { return e.onglets[d[0]]; }).filter(function (x) { return !x.hidden; });
    const i = l.indexOf(o), n = l.length;
    const vers = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[ev.key];
    if (vers === undefined) return false;
    ev.preventDefault(); ev.stopPropagation();
    const c = l[(vers + n) % n];
    _choisirOnglet(c.dataset.onglet);
    c.focus({ preventScroll: true });
    return true;
  }

  // ⓘ : explications montrées ou non, le temps de la vue ; fermer la tuile les retire.
  function _basculerExplications(oui) {
    const e = _e;
    if (!e || !e.boutonsAide) return false;
    e.reglagesAide = typeof oui === "boolean" ? oui : !e.reglagesAide;
    e.boutonsAide.forEach(function (b) { b.setAttribute("aria-pressed", e.reglagesAide ? "true" : "false"); });
    _majExplications();
    return e.reglagesAide;
  }

  // Ce que fait le cran des textures reste écrit au grand écran ; au téléphone, avec ⓘ ou quand le cran vient de
  // changer.
  function _majExplications() {
    const e = _e;
    if (!e || !e.explications) return;
    e.explications.forEach(function (x) {
      const vu = !!e.reglagesAide && !x.cible.hidden;
      if (vu) x.p.textContent = x.texte();
      if (x.p.hidden === vu) x.p.hidden = !vu;
    });
    if (e.aideQualite) {
      e.aideQualite.hidden = e.formeReglages !== "panneau" && !e.reglagesAide && !e.qualiteTouchee;
    }
  }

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
    _majVolets();
  }

  // ── Ouverture ───────────────────────────────────────────────────────────────────────────────────────

  // Fermée par ⚙️, sa croix (téléphone), Échap ou un toucher ailleurs dans la vue (_brancher).
  function _basculerReglages(ouvrir) {
    const e = _e, t = e && e.tuileReglages;
    if (!t) return false;
    const voulu = typeof ouvrir === "boolean" ? ouvrir : t.hidden;
    if (voulu) _fermerMenuHaut();
    if (voulu === !t.hidden) return voulu;
    if (!voulu) {
      if (e.reglageHauteur && !e.reglageHauteur.hidden) _basculerReglageHauteur();
      // 🩸 Commande cachée avec le focus (Échap, ou un toucher ailleurs) : il revient à ⚙️, sinon il tombe sur la
      // page, et les flèches du menu « Textures » changeraient encore de cran (WebKit le lui laisse).
      if (t.contains(document.activeElement)) e.boutonReglages.focus({ preventScroll: true });
      t.hidden = true;
      e.qualiteTouchee = false;
      _basculerExplications(false);
      _placerReglages();
    } else {
      const clavier = e.boutonReglages.matches(":focus-visible");
      t.hidden = false;
      // Mini-carte agrandie au centre : elle serait dessous ; elle reprend sa place.
      if (_telephone() && e.mc && e.mc.grande) _agrandirMiniCarte(false);
      _majSansObjet();
      _majForme();
      _majSuiteReglages();
      // Ouverte au clavier : le focus y entre (elle est la dernière du document).
      if (clavier) {
        (e.formeReglages === "panneau" ? e.boutonLibre : e.onglets[e.onglet]).focus({ preventScroll: true });
      }
    }
    e.boutonReglages.setAttribute("aria-expanded", voulu ? "true" : "false");
    _majNiveauEdition();
    return voulu;
  }

  // Indice de suite (décision produit) : dégradé et chevron collés au bas visible (`sticky`), montrés tant que le
  // corps de la tuile déborde et n'est pas défilé jusqu'au bout ; un toucher sur le chevron défile d'une page.
  // Relu au défilement et par un ResizeObserver du corps et de ses volets ; débranché par _demonter. 🩸 Sa marge haute
  // négative (css/vue3d.css) le pose sur les dernières lignes sans changer la hauteur défilable : sinon le montrer au
  // bas du défilement le ferait cacher, puis revenir.
  function _monterSuiteReglages(t) {
    const e = _e, s = _el(t, "div", "kta-v3d-reglages-suite");
    s.hidden = true;
    const b = _el(s, "button", "kta-v3d-reglages-suite-btn");
    b.type = "button";
    b.title = _t("vue3d.reglagesSuite");
    b.setAttribute("aria-label", b.title);
    b.innerHTML = _ico("chevron-down");
    e.suiteReglages = s;
    // 🩸 Au doigt, le click synthétisé n'arrive pas toujours (gestes de la vue posés sur le toucher) : on défile au
    // pointerdown ; le click ne sert qu'au clavier (Entrée, Espace), ignoré juste après un pointerdown.
    let appui = 0;
    const defiler = function () { t.scrollBy({ top: Math.max(40, t.clientHeight - 60), behavior: "smooth" }); };
    b.addEventListener("pointerdown", function (ev) { ev.preventDefault(); appui = performance.now(); defiler(); });
    b.addEventListener("click", function () { if (performance.now() - appui > 700) defiler(); });
    t.addEventListener("scroll", _majSuiteReglages, { passive: true });
    if (typeof ResizeObserver === "function") {
      e.observateurSuite = new ResizeObserver(function () {
        _majSuiteReglages();
        if (_e && _e.formeReglages === "panneau") _placerReglages();   // sa largeur suit son contenu
      });
      e.observateurSuite.observe(t);
      VOLETS.forEach(function (d) { e.observateurSuite.observe(e.volets[d[0]]); });
    }
  }

  function _majSuiteReglages() {
    const e = _e, t = e && e.corpsReglages, s = e && e.suiteReglages;
    if (!t || !s || e.tuileReglages.hidden) return;
    const suite = t.scrollHeight - t.scrollTop - t.clientHeight > 2;
    if (s.hidden === suite) s.hidden = !suite;
  }

  // Pour etat() (checkups) : forme, onglet ouvert, onglets montrés, explications.
  function _etatReglages() {
    const e = _e;
    return { forme: e.formeReglages, onglet: e.onglet, aide: !!e.reglagesAide,
      onglets: VOLETS.map(function (d) { return d[0]; }).filter(function (n) { return !e.onglets[n].hidden; }) };
  }

  Object.assign(V, { _basculerExplications, _basculerReglages, _choisirOnglet, _clavierOnglets, _etatReglages,
    _majExplications, _majForme, _majSansObjet, _monterReglages, _placerReglages, _telephone });
})();
