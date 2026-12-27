/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * Site : https://myktamap.fr
 * Licence : CC BY-NC-SA 4.0 — Usage commercial interdit sans accord ecrit prealable.
 * Voir LICENSE a la racine du projet.
 */

// =========================
// FICHE EN FENÊTRE — au téléphone, la fiche d'un point, tracé, zone ou structure s'ouvre dans une fenêtre centrée
// =========================
// Fenêtre des modales Tracker / Tracés (classes .kta-tracker-modal-box / -header / -title / -close / -body, voile et
// flou de .kta-tracker-modal-overlay partagés en CSS avec .kta-fiche-modale) : l'app floutée derrière, la fiche défile
// DANS la boîte. En-tête : le titre de la fiche (nom et icône d'un point ; type et pastille d'une forme, qui n'a pas de
// nom), relu à chaque changement du contenu.
// Réglage d'appareil (Configuration de l'accueil › Affichage) : tant qu'il n'a pas été touché, il suit l'appareil
// (`estTelephone` : tactile ET moins de 900 px de large, lu à chaque ouverture) ; un choix est gardé dans
// localStorage[LS_CLE] ("1" / "0"), jamais dans la session ni un export.
// ⚠️ contrat : la MÊME popup Leaflet que sur la carte, pas une copie. `L.Popup.prototype.getPane` rend le corps de la
//   fenêtre pour une popup de fiche (option `ktaFiche` de `window.KTA_POPUP_OPTS`) ouverte sur la carte du plan, ou
//   sur une autre carte créée avec l'option `ktaFiches: true` (carte de l'accueil, osmHomePreview.js) :
//   Leaflet y pose son conteneur, construit le contenu, émet popupopen / popupclose ; les écouteurs des fiches
//   (`utils.js > attacherNotePopup`, `_ktaPopupAction` en capture sur document, photos) agissent tels quels.
// 🩸 `_adjustPan` coupé pour ces popups : la carte ne bouge pas derrière. Position et largeur posées par Leaflet
//   (transform, left, bottom, width) écrasées en CSS (`.kta-fiche-modale`).
// ⚠️ z-index : juste sous les modales (99998) — une fenêtre ouverte depuis la fiche (Modifier, photos, Convertir,
//   confirmation) passe dessus, quel que soit l'ordre du DOM.
// Fermer : ✕, Échap, toucher le voile (comme la modale Tracker), ou tout `closePopup` (une action qui mène à la carte
//   ferme sa fiche, comme la bulle).
// Hauteur bornée (borner) : dans la bulle d'une fiche, le seul `[data-kta-fiche-corps]` défile ; titre, croix et actions
//   restent à l'écran. En fenêtre, seulement si la popup porte `ktaBorneFenetre` (fiche de l'accueil).
// Expose window.KtaFichePleinEcran · Doc : docs/architecture/ui.md § Fiche en fenêtre
// =========================

(function () {
  "use strict";

  const LS_CLE = "myktamap_fiche_plein_ecran_v1";
  const LARGEUR_TELEPHONE = 900;   // px : en dessous, un appareil tactile est un téléphone (tablette en paysage : non)

  let _memoire = null;             // choix gardé en mémoire si le stockage est refusé
  let _ouverte = null;             // { popup, fond, titre, onKey, obs }

  function _t(cle) {
    return window.I18n && typeof window.I18n.t === "function" ? window.I18n.t(cle) : cle;
  }

  function estTelephone() {
    let tactile = false;
    try {
      tactile = (navigator.maxTouchPoints || 0) > 0 ||
        (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches);
    } catch (e) { tactile = false; }
    return tactile && (window.innerWidth || 0) < LARGEUR_TELEPHONE;
  }

  // Choix enregistré : true / false, ou null tant que l'utilisateur n'a pas touché la case.
  function choix() {
    let v = null;
    try { v = localStorage.getItem(LS_CLE); } catch (e) { v = _memoire; }
    if (v === null || v === undefined) v = _memoire;
    return v === "1" ? true : (v === "0" ? false : null);
  }

  function poser(actif) {
    const v = actif ? "1" : "0";
    _memoire = v;
    try { localStorage.setItem(LS_CLE, v); } catch (e) { /* gardé en mémoire pour la session */ }
    console.log("[FichePleinEcran] Fiches en fenêtre :", actif ? "oui" : "non");
  }

  function actif() {
    const c = choix();
    return c === null ? estTelephone() : c;
  }

  function _estFiche(popup, map) {
    if (!popup || !popup.options || popup.options.ktaFiche !== true) return false;
    if (!map || (map !== window.map && !(map.options && map.options.ktaFiches === true))) return false;
    // Mode « clic carte » (pose, choix d'un point) : la carte referme aussitôt la popup (map.js) — pas d'hôte.
    if (typeof window._modeClicCarteActif === "function" && window._modeClicCarteActif()) return false;
    return actif();
  }

  // Titre de l'en-tête : le 1er <b> de la fiche (HTML produit et échappé par la fiche elle-même : nom d'un point, type
  // et pastille d'une forme), précédé de l'icône du point sur la carte. Masqué dans le corps par le CSS.
  function _majTitre(o) {
    const el = o.popup.getElement && o.popup.getElement();
    const b = el && el.querySelector(".kta-popup-point > b:first-child");
    const src = o.popup._source;
    let ico = "";
    const icone = src && src.options && src.options.icon && src.options.icon.options;
    const url = icone && (icone.iconUrl || (src.options.icon._kta_iconUrl));
    if (url && src instanceof window.L.Marker) {
      ico = '<img class="kta-fiche-modale-ico" alt="" src="' + String(url).replaceAll("\"", "&quot;") + '">';
    }
    const html = b ? b.innerHTML : _t("fichePe.titre");
    if (o.titre.dataset.html === ico + html) return;
    o.titre.dataset.html = ico + html;
    o.titre.innerHTML = ico + '<span class="kta-fiche-modale-nom">' + html + "</span>";
    o.fond.setAttribute("aria-label", b ? b.textContent.trim() || _t("fichePe.titre") : _t("fichePe.titre"));
  }

  function _creerHote(popup) {
    const fond = document.createElement("div");
    fond.className = "kta-fiche-modale";
    fond.setAttribute("role", "dialog");
    fond.setAttribute("aria-modal", "true");
    fond.setAttribute("aria-label", _t("fichePe.titre"));
    // Toucher le voile hors de la boîte ferme, comme la modale Tracker (interface.js > _ouvrirTrackerModal).
    fond.addEventListener("click", function (ev) { if (ev.target === fond) _fermerPopup(popup); });
    const boite = document.createElement("div");
    boite.className = "kta-tracker-modal-box kta-fiche-modale-boite";
    const tete = document.createElement("div");
    tete.className = "kta-tracker-modal-header";
    const titre = document.createElement("div");
    titre.className = "kta-tracker-modal-title kta-fiche-modale-titre";
    const croix = document.createElement("button");
    croix.type = "button";
    croix.className = "kta-tracker-modal-close kta-fiche-modale-fermer";
    croix.title = _t("ui.btn.close");
    croix.setAttribute("aria-label", _t("ui.btn.close"));
    croix.textContent = "✕";
    croix.addEventListener("click", function (ev) { ev.stopPropagation(); _fermerPopup(popup); });
    tete.appendChild(titre);
    tete.appendChild(croix);
    const corps = document.createElement("div");
    corps.className = "kta-tracker-modal-body kta-fiche-modale-corps";
    boite.appendChild(tete);
    boite.appendChild(corps);
    fond.appendChild(boite);
    document.body.appendChild(fond);
    return { fond: fond, corps: corps, titre: titre };
  }

  function _fermerPopup(popup) {
    try {
      if (popup && popup._map) popup._map.closePopup(popup);
    } catch (e) { console.warn("[FichePleinEcran] fermeture :", e && e.message); }
    _retirerHote(popup);
  }

  function _retirerHote(popup) {
    const o = _ouverte;
    if (!o || (popup && o.popup !== popup)) return;
    _ouverte = null;
    document.removeEventListener("keydown", o.onKey, true);
    if (o.obs) o.obs.disconnect();
    if (o.fond.parentNode) o.fond.parentNode.removeChild(o.fond);
    o.popup._ktaHotePe = null;
  }

  function fermer() {
    if (_ouverte) _fermerPopup(_ouverte.popup);
  }

  // 🩸 La carte du plan descend sous la barre d'état (#map en hauteur pleine sous l'en-tête) : Leaflet compte ce bas
  // caché comme visible, l'autoPan y posait le bas de la bulle et le point visé. Marge basse de l'autoPan de la fiche =
  // la partie cachée + 12 px, jamais moins que celle des options (gardée à la première ouverture).
  function _margeBasCarteDuPlan(popup, map) {
    const L = window.L, o = popup.options;
    if (!popup._ktaMargeBas0) popup._ktaMargeBas0 = L.point(o.autoPanPaddingBottomRight || o.autoPanPadding || [0, 0]);
    const base = popup._ktaMargeBas0;
    const barre = document.querySelector(".kta-refonte-statusbar");
    const rb = barre ? barre.getBoundingClientRect() : null;
    const limite = Math.min(window.innerHeight, rb && rb.height > 0 ? rb.top : Infinity);
    const cache = Math.max(0, map.getContainer().getBoundingClientRect().bottom - limite);
    o.autoPanPaddingBottomRight = L.point(base.x, Math.max(base.y, Math.ceil(cache) + 12));
  }

  // Hauteur de la fiche bornée à la place disponible (la carte pour la bulle, la boîte pour la fenêtre) : seul le corps
  // `[data-kta-fiche-corps]` (description, GPS, photos) défile ; titre, croix et actions restent à l'écran. Sans corps
  // (fiche d'une forme, autre popup) : rien. Position de défilement du corps gardée (contenu remis à jour).
  // 🩸 Pas l'option `maxHeight` de Leaflet : elle fait défiler TOUT le contenu, les actions passaient sous le défilement.
  function borner(popup) {
    const el = popup && popup.getElement && popup.getElement();
    const fiche = el && el.querySelector(".kta-popup-point");
    const corps = fiche && fiche.querySelector("[data-kta-fiche-corps]");
    const map = popup && popup._map;
    if (!corps || !map) return;
    const fen = el.closest(".kta-fiche-modale");
    if (fen && popup.options.ktaBorneFenetre !== true) {
      // La fenêtre défile entière (décision produit) ; une bulle devenue fenêtre ne garde rien.
      corps.style.maxHeight = "";
      corps.style.overflowY = "";
      return;
    }
    const defile = corps.scrollTop;
    corps.style.maxHeight = "";
    let place;
    const px = function (x, prop) { return x ? Number.parseFloat(getComputedStyle(x)[prop]) || 0 : 0; };
    const contenu = el.querySelector(".leaflet-popup-content");
    const marges = px(contenu, "marginTop") + px(contenu, "marginBottom") + 4;
    if (fen) {
      // Fenêtre : hauteur max de la boîte, moins son en-tête et les marges du corps et du contenu.
      const boite = fen.querySelector(".kta-fiche-modale-boite"), tete = fen.querySelector(".kta-tracker-modal-header");
      const corpsFen = fen.querySelector(".kta-fiche-modale-corps");
      const max = boite ? px(boite, "maxHeight") || window.innerHeight * 0.92 : window.innerHeight * 0.92;
      place = max - (tete ? tete.offsetHeight : 0) - px(corpsFen, "paddingTop") - px(corpsFen, "paddingBottom") - marges;
    } else {
      // Bulle : la carte moins les marges de l'autoPan (même lecture que Leaflet > _adjustPan), la pointe (marge basse
      // de la bulle) et le cadre du contenu.
      if (map === window.map) _margeBasCarteDuPlan(popup, map);
      const L = window.L, o = popup.options;
      const mHaut = L.point(o.autoPanPaddingTopLeft || o.autoPanPadding || [0, 0]);
      const mBas = L.point(o.autoPanPaddingBottomRight || o.autoPanPadding || [0, 0]);
      const cadre = el.querySelector(".leaflet-popup-content-wrapper");
      place = map.getSize().y - mHaut.y - mBas.y - px(el, "marginBottom") - px(cadre, "paddingTop") -
        px(cadre, "paddingBottom") - px(cadre, "borderTopWidth") - px(cadre, "borderBottomWidth") - marges;
    }
    const autour = fiche.offsetHeight - corps.offsetHeight;   // titre, actions
    corps.style.overflowY = "auto";
    corps.style.overscrollBehavior = "contain";
    corps.style.maxHeight = Math.max(36, Math.floor(place - autour)) + "px";   // 36 px : deux lignes au moins
    if (defile) corps.scrollTop = defile;
  }

  function _installer() {
    const L = window.L;
    if (!L || !L.Popup || L.Popup.prototype._ktaPleinEcran) return;
    const P = L.Popup.prototype;
    P._ktaPleinEcran = true;

    const onAdd = P.onAdd, onRemove = P.onRemove, getPane = P.getPane, adjustPan = P._adjustPan;
    const updateLayout = P._updateLayout;

    P.onAdd = function (map) {
      if (_ouverte && _ouverte.popup !== this) _retirerHote(_ouverte.popup);
      if (_estFiche(this, map)) {
        const h = _creerHote(this);
        const popup = this;
        const onKey = function (e) {
          if (e.key !== "Escape" || !_ouverte || _ouverte.popup !== popup) return;
          // Une fenêtre ouverte par-dessus la fiche (Modifier, confirmation) garde son Échap : seul un Échap venu
          // de la fiche, ou d'aucun champ, la ferme.
          const cible = e.target;
          if (cible && cible !== document.body && cible !== document.documentElement &&
            !_ouverte.fond.contains(cible)) return;
          e.preventDefault();
          e.stopPropagation();
          _fermerPopup(popup);
        };
        document.addEventListener("keydown", onKey, true);
        _ouverte = { popup: popup, fond: h.fond, titre: h.titre, onKey: onKey, obs: null };
        this._ktaHotePe = h.corps;
      } else {
        this._ktaHotePe = null;
      }
      onAdd.call(this, map);
      // Carte redimensionnée (fenêtre du navigateur, téléphone tourné) : hauteur de la fiche refaite.
      if (this.options && this.options.ktaFiche === true && !this._ktaSurResize) {
        const popup = this;
        this._ktaSurResize = function () { borner(popup); };
        map.on("resize", this._ktaSurResize);
      }
      const o = _ouverte;
      if (this._ktaHotePe && o && o.popup === this) {
        _majTitre(o);
        // Contenu réécrit (setContent après une annulation, un changement de type) : titre relu.
        if (typeof MutationObserver === "function" && this._contentNode) {
          o.obs = new MutationObserver(function () { if (_ouverte === o) _majTitre(o); });
          o.obs.observe(this._contentNode, { childList: true });
        }
        try { o.fond.querySelector(".kta-fiche-modale-fermer").focus({ preventScroll: true }); }
        catch (e) { /* focus refusé : la fiche reste utilisable */ }
      }
    };

    P.onRemove = function (map) {
      const avait = !!this._ktaHotePe;
      if (this._ktaSurResize) { map.off("resize", this._ktaSurResize); this._ktaSurResize = null; }
      onRemove.call(this, map);
      if (avait) _retirerHote(this);
    };

    P.getPane = function () {
      return this._ktaHotePe || getPane.apply(this, arguments);
    };

    P._adjustPan = function () {
      if (this._ktaHotePe) return;
      return adjustPan.apply(this, arguments);
    };

    // 🩸 Fiche bornée juste après la mise en page de Leaflet (sa largeur est fixée) et AVANT l'autoPan (update :
    //   contenu → _updateLayout → position, ancrée par le bas → _adjustPan) : bornée au popupopen, la bulle pleine
    //   hauteur avait déjà fait glisser la carte, et la bulle raccourcie se retrouvait hors de la carte.
    P._updateLayout = function () {
      const r = updateLayout.apply(this, arguments);
      if (this.options && this.options.ktaFiche === true) borner(this);
      return r;
    };
  }

  _installer();

  window.KtaFichePleinEcran = {
    LS_CLE: LS_CLE,
    LARGEUR_TELEPHONE: LARGEUR_TELEPHONE,
    estTelephone: estTelephone,
    choix: choix,
    poser: poser,
    actif: actif,
    fermer: fermer,
    borner: borner,
    ouverte: function () { return !!_ouverte; }
  };
})();
