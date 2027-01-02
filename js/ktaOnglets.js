/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// ktaOnglets.js — onglets d'une fenêtre de réglages : ⚙️ Configuration de l'accueil (homeConfig.js) et ⚙️ Réglages
// du plan (interfaceConfig.js).
// Expose : window.ktaOnglets(boite, { memoire, onglets, ouvrir }) → { ouvrir(id), courant() }
//   boite    une `.kta-readme-modal-boite` dont le corps porte un `[data-onglet-panneau="<id>"]` par onglet ; ce qui
//            est dans le corps hors d'un panneau (bloc d'une extension) se voit sous tous les onglets
//   memoire  nom de la fenêtre : dernier onglet gardé tant que la page vit, jamais dans le stockage (décision produit)
//   onglets  [[id, icône ktaIcones, clé du nom], …] dans l'ordre ; le premier s'ouvre au premier affichage
//   ouvrir   id demandé par l'appelant (un lien vers un réglage précis), sinon le dernier, sinon le premier
// Forme (css/style.css > .kta-onglets) : barre en bas au téléphone debout, colonne à gauche ailleurs. Clavier et rôles
// des réglages de la vue 3D : tablist / tab / tabpanel, flèches, Origine, Fin.
// Checkup : scripts/smoke/checkup-reglages-onglets.js. Doc : docs/architecture/ui.md.

(function () {
  "use strict";

  // Même seuil que css/style.css > .kta-onglets. 🩸 Une largeur, pas une orientation : le clavier d'Android écrase la
  // hauteur, la fenêtre passerait en « paysage » et les onglets changeraient de côté pendant une saisie.
  const EN_BAS = window.matchMedia ? window.matchMedia("(max-width: 600px)") : null;
  const _derniers = Object.create(null);

  // Rubriques repliables remplacées par les onglets : leur mémoire ne sert plus.
  ["myktamap_cfg_groupes_v1", "myktamap_home_cfg_groupes_v1"].forEach(function (cle) {
    try { localStorage.removeItem(cle); } catch (e) { /* stockage bloqué : rien à retirer */ }
  });

  function _orienter(liste) {
    liste.setAttribute("aria-orientation", EN_BAS && EN_BAS.matches ? "horizontal" : "vertical");
  }
  if (EN_BAS && EN_BAS.addEventListener) {
    EN_BAS.addEventListener("change", function () { document.querySelectorAll(".kta-onglets").forEach(_orienter); });
  }

  // Le nom garde son `data-i18n` : un changement de langue le retraduit en place (main.js > _applyI18nDom).
  function _bouton(prefixe, o) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "kta-onglet";
    b.id = prefixe + "-onglet-" + o[0];
    b.dataset.onglet = o[0];
    b.setAttribute("role", "tab");
    b.setAttribute("aria-controls", prefixe + "-panneau-" + o[0]);
    b.innerHTML = window.ktaIcone(o[1]);
    const nom = document.createElement("span");
    nom.setAttribute("data-i18n", o[2]);
    nom.textContent = window.I18n.t(o[2]);
    b.appendChild(nom);
    return b;
  }

  function ktaOnglets(boite, opts) {
    const corps = boite.querySelector(".kta-readme-modal-corps");
    const prefixe = "kta-" + opts.memoire;
    const ids = opts.onglets.map(function (o) { return o[0]; });
    const panneaux = {}, boutons = {};

    const liste = document.createElement("div");
    liste.className = "kta-onglets";
    liste.setAttribute("role", "tablist");
    const titre = boite.querySelector(".kta-readme-modal-titre");
    if (!titre.id) titre.id = prefixe + "-titre";
    liste.setAttribute("aria-labelledby", titre.id);
    _orienter(liste);
    opts.onglets.forEach(function (o) {
      const p = corps.querySelector('[data-onglet-panneau="' + o[0] + '"]');
      p.id = prefixe + "-panneau-" + o[0];
      p.setAttribute("role", "tabpanel");
      p.setAttribute("aria-labelledby", prefixe + "-onglet-" + o[0]);
      panneaux[o[0]] = p;
      liste.appendChild(boutons[o[0]] = _bouton(prefixe, o));
    });
    corps.before(liste);
    boite.classList.add("kta-onglets-boite");

    function courant() { return _derniers[opts.memoire] || ids[0]; }

    function ouvrir(id) {
      if (ids.indexOf(id) < 0) id = courant();
      _derniers[opts.memoire] = id;
      ids.forEach(function (x) {
        const choisi = x === id;
        boutons[x].setAttribute("aria-selected", choisi ? "true" : "false");
        boutons[x].tabIndex = choisi ? 0 : -1;
        panneaux[x].hidden = !choisi;
      });
      corps.scrollTop = 0;
    }

    liste.addEventListener("click", function (e) {
      const b = e.target.closest(".kta-onglet");
      if (b) ouvrir(b.dataset.onglet);
    });
    liste.addEventListener("keydown", function (e) {
      const i = ids.indexOf(e.target.dataset.onglet), n = ids.length;
      const vers = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.key];
      if (i < 0 || vers === undefined) return;
      e.preventDefault(); e.stopPropagation();
      const id = ids[(vers + n) % n];
      ouvrir(id);
      boutons[id].focus({ preventScroll: true });
    });

    ouvrir(opts.ouvrir);
    return { ouvrir: ouvrir, courant: courant };
  }

  window.ktaOnglets = ktaOnglets;
})();
