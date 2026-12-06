/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// =====================================================================
// poiChatiere.js — POI « chatière » : hauteur libre du passage
// =====================================================================
// Modèle : `hauteurLibre` = mètres de vide dans la chatière (nombre, HAUTEUR_MIN à HAUTEUR_MAX, deux décimales),
// facultatif. Vide = inconnue : l'itinéraire la compte sous 1 m (à plat ventre ; évitée si la case « Éviter :
// chatières < 1 m » est cochée). Saisi dans le formulaire du POI, rendu sur sa fiche ; rien n'est inventé pour une
// chatière existante.
// ⚠️ contrat : tout lecteur passe par hauteur(), jamais par le champ brut (valeur hors bornes ou texte = inconnue).
// Lecteurs : itinéraire (pathfinder.js > _chatieresDe), fiche (utils.js > buildPointPopupHtml), exports GeoJSON
// (propriété `hauteurLibre`) et KMZ (`mkm:hauteurLibre`, relu par l'import KMZ). Session, calques et Tableur portent
// le champ tel quel.
// Expose window.KtaPoiChatiere : TAGS_CHATIERE, estChatiere, hauteurValide, hauteur, htmlFormulaire,
//   brancherFormulaire, appliquer, htmlFiche.
// Doc : docs/architecture/data-formats.md (format point), multilevel-pathfinding.md § Passages bas, chatières, eau.

(function () {
  "use strict";

  const TAGS_CHATIERE = ["chatiere"];
  const HAUTEUR_MIN = 0.1;
  const HAUTEUR_MAX = 5;

  function _t(cle, p) {
    return (window.I18n && typeof window.I18n.t === "function") ? window.I18n.t(cle, p) : cle;
  }
  function _esc(s) { return window.ktaEsc(s); }
  function _tag(pointOuTag) {
    if (typeof pointOuTag === "string") return pointOuTag;
    const p = pointOuTag;
    return (p && Array.isArray(p.tags) && p.tags.length) ? String(p.tags[0]) : "";
  }
  function estChatiere(pointOuTag) { return TAGS_CHATIERE.indexOf(_tag(pointOuTag)) >= 0; }

  // Nombre ou saisie (« 0,6 », « 0.6 ») → mètres arrondis au centimètre, ou null hors bornes / illisible.
  function hauteurValide(v) {
    if (v === null || v === undefined || v === "") return null;
    const n = typeof v === "number" ? v : Number(String(v).trim().replace(",", "."));
    if (!Number.isFinite(n) || n < HAUTEUR_MIN || n > HAUTEUR_MAX) return null;
    return Math.round(n * 100) / 100;
  }
  function hauteur(point) { return (point && estChatiere(point)) ? hauteurValide(point.hauteurLibre) : null; }

  function _texteNombre(n) {
    const loc = typeof window.ktaLocale === "function" ? window.ktaLocale() : "fr-FR";
    return Number(n).toLocaleString(loc, { maximumFractionDigits: 2 });
  }

  // ── Formulaire du POI (editor.js > afficherFormulaire) ──────────
  // Masqué tant que le tag n'est pas une chatière. Champ texte au clavier décimal : un « , » passe (hauteurValide).
  function htmlFormulaire(tag, point) {
    const cache = estChatiere(tag) ? "" : " hidden";
    const h = hauteur(point);
    return '<div class="kta-poi-chatiere" id="kta-poi-chatiere"' + cache + '>' +
             '<label class="kta-cfg-label" for="kta-poi-hauteur-libre">' + window.ktaIcone("ruler") + ' ' +
               _esc(_t("poiChatiere.label")) + '</label>' +
             '<input class="kta-cfg-input" id="kta-poi-hauteur-libre" type="text" inputmode="decimal" ' +
               'autocomplete="off" value="' + (h === null ? "" : _esc(_texteNombre(h))) + '" placeholder="' +
               _esc(_t("poiChatiere.placeholder")) + '">' +
             '<p class="kta-poi-chatiere-aide">' + _esc(_t("poiChatiere.aide")) + '</p>' +
             '<p class="kta-poi-chatiere-erreur kta-tx-err" hidden>' + _esc(_t("poiChatiere.erreur")) + '</p>' +
           '</div>';
  }

  // `ctx` = { tag(): string } → { rafraichir(), lire() : { applicable, hauteurLibre, illisible } }.
  // `illisible` : un texte qui n'est pas une hauteur (l'éditeur refuse l'enregistrement et le dit).
  function brancherFormulaire(modal, ctx) {
    const bloc = modal.querySelector("#kta-poi-chatiere");
    if (!bloc) return { rafraichir: function () {}, lire: function () { return { applicable: false }; } };
    const champ = bloc.querySelector("#kta-poi-hauteur-libre");
    const erreur = bloc.querySelector(".kta-poi-chatiere-erreur");
    function rafraichir() {
      if (estChatiere(ctx.tag())) bloc.removeAttribute("hidden"); else bloc.setAttribute("hidden", "");
    }
    if (champ && erreur) champ.addEventListener("input", function () { erreur.setAttribute("hidden", ""); });
    rafraichir();
    return {
      rafraichir: rafraichir,
      lire: function () {
        if (!estChatiere(ctx.tag())) return { applicable: true, hauteurLibre: null };
        const brut = champ ? String(champ.value).trim() : "";
        const h = hauteurValide(brut);
        const illisible = brut !== "" && h === null;
        if (illisible && erreur) erreur.removeAttribute("hidden");
        return { applicable: true, hauteurLibre: h, illisible: illisible };
      }
    };
  }

  // Écrit le résultat sur le point (mutation en place) ; true si quelque chose a changé. Tag qui n'est plus une
  // chatière, ou champ vidé : le champ part.
  function appliquer(point, lu) {
    if (!point || !lu || !lu.applicable || lu.illisible) return false;
    const avant = point.hauteurLibre;
    if (lu.hauteurLibre !== null && lu.hauteurLibre !== undefined) point.hauteurLibre = lu.hauteurLibre;
    else delete point.hauteurLibre;
    return point.hauteurLibre !== avant;
  }

  // ── Fiche (popup, utils.js > buildPointPopupHtml) ──────────
  function htmlFiche(point) {
    if (!estChatiere(point)) return "";
    const h = hauteur(point);
    return '<div class="kta-popup-chatiere">' + (h === null
      ? '<span class="kta-tx-muted">' + _esc(_t("poiChatiere.fiche.inconnue")) + '</span>'
      : _esc(_t("poiChatiere.fiche.hauteur", { h: window.formatDistance(h, Math.round(h * 10) === h * 10 ? 1 : 2) })))
      + '</div>';
  }

  window.KtaPoiChatiere = {
    TAGS_CHATIERE: TAGS_CHATIERE.slice(),
    HAUTEUR_MIN: HAUTEUR_MIN,
    HAUTEUR_MAX: HAUTEUR_MAX,
    estChatiere: estChatiere,
    hauteurValide: hauteurValide,
    hauteur: hauteur,
    htmlFormulaire: htmlFormulaire,
    brancherFormulaire: brancherFormulaire,
    appliquer: appliquer,
    htmlFiche: htmlFiche
  };
})();
