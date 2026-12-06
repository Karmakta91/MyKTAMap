/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// ktaFenetre.js — constructeur unique des fenêtres de l'app (modales de contenu).
// Expose : window.ktaFenetre(opts) → fenêtre complète : fond `.kta-readme-modal-overlay`, boîte
//   `.kta-readme-modal-boite` (role="dialog"), en-tête `.kta-readme-modal-header` (icône `ktaIcone`, titre
//   `.kta-readme-modal-titre`, croix `.kta-panneau-close` en haut à droite), corps `.kta-readme-modal-corps` libre
//   (HTML ou nœud), Échap, clic sur le fond (option), z-index, cycle de vie ModalLifecycle intégré.
//   Rend { el, boite, entete, titreEl, corps, croix, lc, alive, closed, close(raison), fermer, setTitre, on,
//   delegate, setTimeout, setInterval, clearTimeout, clearInterval, guard, lockButton, createObjectURL,
//   revokeObjectURL, onClose }. Contrat détaillé : en-tête de ktaFenetre ci-dessous ; doc : ui.md § Fenêtres.
// ⚠️ contrat Échap : un seul écouteur, en capture sur window, chargé avant utils.js. Il ne ferme une fenêtre que si
//   elle est la fenêtre VISIBLE du dessus parmi tous les overlays de l'app (z-index, puis ordre du DOM) ; sinon il
//   laisse passer (ktaConfirm, Configuration, vue 3D gardent leur propre règle). Quand il ferme, il arrête l'Échap :
//   ni la fenêtre du dessous, ni l'Échap global de utils.js, ni la carte ne le reçoivent.
// 🩸 Le DOM est complet AVANT l'ajout au document : l'aide contextuelle (interfaceDocs.js) pose son bouton par un
//   MutationObserver sur l'en-tête, à l'ajout. Les classes restent celles de la charte : CSS, thème clair et
//   checkups les lisent.
// Garde-fou : scripts/check-fenetres-main.js (fenêtres fabriquées à la main, cliquet) · checkup :
//   scripts/smoke/checkup-ktafenetre.js.

(function () {
  "use strict";

  const Z_MODALE = 99999;          // échelle de CLAUDE.md : modales
  const Z_SOUS_MODALE = 100001;    // sous-modale, au-dessus d'une modale
  const GARDE_CLIC_MS = 300;       // le 2e clic d'un double-clic sur le bouton d'ouverture ne ferme pas

  // Overlays qui peuvent couvrir une fenêtre, portes d'entrée et splash compris : celui du dessus décide qui reçoit
  // Échap (ici et dans l'Échap global de utils.js, qui lit ktaFenetre.overlayDessus). Un toast (100000) n'en est pas :
  // une notification posée au-dessus ne vole pas l'Échap de la fenêtre (décision produit).
  const SEL_OVERLAYS = [
    ".kta-readme-modal-overlay", ".kta-cfg-modal-overlay", ".kta-secours-modal-overlay", ".kta-fp-overlay",
    ".kta-emergency-overlay", ".kta-tracker-modal-overlay", ".kta-modal-overlay", "[aria-modal='true']",
    "#kta-vue3d", "#kta-unlock-overlay", "#kta-pin-gate-overlay", "#kta-legal-gate-overlay",
    "#splashOverlay"
  ].join(",");

  const _ouvertes = [];   // fenêtres ouvertes, dans l'ordre d'ouverture
  let _numero = 0;

  function _t(cle, repli) {
    const v = window.I18n && typeof window.I18n.t === "function" ? window.I18n.t(cle) : null;
    return v && v !== cle ? v : repli;
  }
  // langManager.js (2e script d'index.html) a posé window.ktaEsc bien avant toute ouverture.
  function _esc(s) { return window.ktaEsc(s); }
  function _ico(nom) {
    return nom && typeof window.ktaIcone === "function" ? window.ktaIcone(nom) : "";
  }
  function _visible(el) {
    if (!el.isConnected || !el.getClientRects().length) return false;
    const cs = getComputedStyle(el);
    return cs.display !== "none" && cs.visibility !== "hidden";
  }
  function _zIndex(el) {
    const z = Number.parseInt(getComputedStyle(el).zIndex, 10);
    return Number.isNaN(z) ? 0 : z;
  }
  // Overlay visible du dessus ; à z-index égal, le dernier dans le DOM est peint au-dessus (`>=`). Un élément logé
  // dans un autre overlay (boîte [aria-modal] d'une fenêtre) n'est pas un candidat : son z-index est local.
  function _dessus() {
    let haut = null;
    let hautZ = -Infinity;
    document.querySelectorAll(SEL_OVERLAYS).forEach(function (el) {
      if (!_visible(el) || (el.parentElement && el.parentElement.closest(SEL_OVERLAYS))) return;
      const z = _zIndex(el);
      if (z >= hautZ) { hautZ = z; haut = el; }
    });
    return haut;
  }
  // Une fenêtre retirée du DOM par un autre code (overlay.remove()) libère ses écouteurs ici.
  function _purger() {
    _ouvertes.slice().forEach(function (f) { if (!f.el.isConnected) f.close("detachee"); });
  }

  window.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" && e.key !== "Esc") return;
    _purger();
    if (!_ouvertes.length) return;
    const haut = _dessus();
    const f = haut && _ouvertes.find(function (x) { return x.el === haut; });
    if (!f || f._echap === false) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) f.close("echap");   // Échap tenu enfoncé ne vide pas toute la pile
  }, true);

  /**
   * window.ktaFenetre(opts) → fenêtre
   *   titre       texte (échappé ici) · titreHtml : HTML déjà sûr, remplace titre (balisage voulu dans le titre)
   *   icone       nom ktaIcones posé avant le titre
   *   corps       chaîne HTML ou nœud DOM (libre : pas de pied de boutons imposé)
   *   largeur     nombre (px) ou longueur CSS : max-width de la boîte
   *   id          id de l'overlay ; une fenêtre ouverte du même id est fermée d'abord (son onClose part)
   *   classe / classeBoite / classeCorps   classes en plus (overlay, boîte, corps)
   *   styleBoite / styleCorps              style inline en plus (lire les jetons var(--kta-…))
   *   idCorps     id du corps (contenu re-rendu par son module)
   *   enTete      HTML ou nœud posé entre le titre et la croix
   *   zIndex      nombre, ou "sous-modale" (100001) ; défaut : celui de la CSS (99999)
   *   echap       false : Échap ne ferme pas (défaut true)
   *   fondFerme   true : un clic sur le fond ferme (défaut false : une saisie ne se perd pas au clic dehors)
   *   croix       false : pas de croix (fenêtre qui se ferme par ses boutons) · idCroix · labelCroix
   *   avantFermeture(raison) → false : la fermeture est refusée (croix, Échap, fond ; close("code") passe outre)
   *   onClose(raison)   raison : "croix" | "echap" | "fond" | "code" | "remplacee" | "detachee"
   *   parent      élément d'accueil (défaut <html> : hors des conteneurs de body, couvre en-tête et barre)
   *   label       nom dans les journaux de ModalLifecycle
   * ⚠️ close() est idempotent : onClose part une fois, AVANT le retrait du DOM (le corps est encore lisible).
   */
  function ktaFenetre(opts) {
    opts = opts || {};
    if (opts.id) {
      const deja = _ouvertes.find(function (x) { return x.el.id === String(opts.id); });
      if (deja) deja.close("remplacee");
      const reste = document.getElementById(String(opts.id));
      if (reste) reste.remove();
    }
    _numero++;

    const el = document.createElement("div");
    el.className = "kta-readme-modal-overlay" + (opts.classe ? " " + opts.classe : "");
    if (opts.id) el.id = String(opts.id);
    if (opts.zIndex != null) el.style.zIndex = String(opts.zIndex === "sous-modale" ? Z_SOUS_MODALE : opts.zIndex);

    const boite = document.createElement("div");
    boite.className = "kta-readme-modal-boite" + (opts.classeBoite ? " " + opts.classeBoite : "");
    boite.setAttribute("role", "dialog");
    boite.setAttribute("aria-modal", "true");
    if (opts.styleBoite) boite.style.cssText = opts.styleBoite;
    if (opts.largeur != null) boite.style.maxWidth = typeof opts.largeur === "number" ? opts.largeur + "px" : opts.largeur;

    const entete = document.createElement("div");
    entete.className = "kta-readme-modal-header";
    const titreEl = document.createElement("span");
    titreEl.className = "kta-readme-modal-titre";
    titreEl.id = "kta-fenetre-titre-" + _numero;
    boite.setAttribute("aria-labelledby", titreEl.id);
    entete.appendChild(titreEl);
    if (opts.enTete != null) {
      if (typeof opts.enTete === "string") entete.insertAdjacentHTML("beforeend", opts.enTete);
      else entete.appendChild(opts.enTete);
    }
    let croix = null;
    if (opts.croix !== false) {
      croix = document.createElement("button");
      croix.type = "button";
      croix.className = "kta-panneau-close";
      if (opts.idCroix) croix.id = String(opts.idCroix);
      croix.setAttribute("aria-label", opts.labelCroix || _t("ui.fenetre.fermer", "Fermer"));
      croix.textContent = "✕";
      entete.appendChild(croix);
    }

    const corps = document.createElement("div");
    corps.className = "kta-readme-modal-corps" + (opts.classeCorps ? " " + opts.classeCorps : "");
    if (opts.idCorps) corps.id = String(opts.idCorps);
    if (opts.styleCorps) corps.style.cssText = opts.styleCorps;
    if (opts.corps != null) {
      if (typeof opts.corps === "string") corps.innerHTML = opts.corps;
      else corps.appendChild(opts.corps);
    }

    boite.appendChild(entete);
    boite.appendChild(corps);
    el.appendChild(boite);

    let raisonFermeture = "code";
    const lc = window.ModalLifecycle.attach(el, {
      label: opts.label || (opts.id ? "ktaFenetre#" + opts.id : "ktaFenetre"),
      onClose: function () {
        if (typeof opts.onClose === "function") opts.onClose(raisonFermeture);
      }
    });

    const fen = {
      el: el, boite: boite, entete: entete, titreEl: titreEl, corps: corps, croix: croix, lc: lc,
      _echap: opts.echap !== false,
      get alive() { return lc.alive; },
      get closed() { return lc.closed; },
      close: function (raison) {
        if (lc.closed) return true;
        raison = raison || "code";
        const subie = raison === "code" || raison === "remplacee" || raison === "detachee";
        if (!subie && typeof opts.avantFermeture === "function" && opts.avantFermeture(raison) === false) return false;
        raisonFermeture = raison;
        const i = _ouvertes.indexOf(fen);
        if (i >= 0) _ouvertes.splice(i, 1);
        lc.close();
        if (el.parentNode) el.parentNode.removeChild(el);
        return true;
      },
      setTitre: function (texte, icone) {
        titreEl.innerHTML = (icone ? _ico(icone) + " " : "") + _esc(texte);
      },
      on: lc.on, delegate: lc.delegate, setTimeout: lc.setTimeout, setInterval: lc.setInterval,
      clearTimeout: lc.clearTimeout, clearInterval: lc.clearInterval, guard: lc.guard, lockButton: lc.lockButton,
      createObjectURL: lc.createObjectURL, revokeObjectURL: lc.revokeObjectURL, onClose: lc.onClose
    };
    fen.fermer = fen.close;

    if (opts.titreHtml != null) titreEl.innerHTML = String(opts.titreHtml);
    else fen.setTitre(opts.titre == null ? "" : opts.titre, opts.icone);

    if (croix) lc.on(croix, "click", function () { fen.close("croix"); });
    if (opts.fondFerme) {
      const ouverteA = Date.now();
      lc.on(el, "click", function (e) {
        if (e.target !== el || Date.now() - ouverteA < GARDE_CLIC_MS) return;
        fen.close("fond");
      });
    }

    (opts.parent || document.documentElement).appendChild(el);
    _ouvertes.push(fen);
    return fen;
  }

  ktaFenetre.Z_MODALE = Z_MODALE;
  ktaFenetre.Z_SOUS_MODALE = Z_SOUS_MODALE;
  // Fenêtres ouvertes (copie) : checkups et diagnostic.
  ktaFenetre.ouvertes = function () { return _ouvertes.slice(); };
  // Overlay visible du dessus, quel que soit son type (null : aucun) : règle commune des Échap.
  ktaFenetre.overlayDessus = _dessus;
  window.ktaFenetre = ktaFenetre;
})();
