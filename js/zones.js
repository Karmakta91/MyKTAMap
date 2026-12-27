/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// zones.js — tracé des zones polygonales remplies (eau, masse au sol, remblais, effondrement, inaccessible, pente,
// cust-…). Fermeture : re-clic sur le 1er sommet (≥ 3 sommets) ou bouton « Fermer la zone ».
// Expose : window.initZones, toggleZoneMode, getZones/setZones, getCurrentZone(Index), …
// 🩸 La zone INACCESSIBLE bloque le pathfinder (segment qui traverse le polygone retiré du graphe) ; ses
//   hachures sont un CanvasPattern (styleResolver.js) sur le canvas commun : elle passe sous les structures.
// ⚠️ Masse au sol (`masse-sol`, sol relevé / abaissé ; liseré grené du bord : ktaLisereZone) : `comble` = part de la
//   hauteur de galerie comblée (−1 à 1, absent = ½ ; styleResolver.js > ktaCombleZone) ; ses grains suivent cette part (ktaResolveStyle(…, { comble })). `rampes`
//   = [{ bord }] : chevrons de pente pointés vers le haut, à la couleur du contour (ktaChevronsRampes, masseSol.js >
//   chevrons ; une eau aussi) ; « Placer une pente » (ktaArmerRampe) : bandeau `.kta-iti-floater`, toucher le bord bas.
// ⚠️ Empilement : eau < masse au sol < remblais < effondrement < inaccessible < structures (structures.js >
//   ktaStructuresAuDessus, rappelé après chaque rendu).
// ⚠️ Plusieurs niveaux : `niveaux` (⊇ level, poiJonction.js > ktaNiveauxObjet), saisis dans la fiche de la zone
//   (utils.js > attacherNotePopup) ; un seul polygone, affiché si l'un de ses niveaux est visible.
// ⚠️ Zone jonction (type `pente`, multi-niveau) : créée « du niveau … au niveau … » (interfaceConfig.js >
//   _ouvrirCreationJonction, `window._zonePenteMeta`) : `level` = départ, `niveaux` = [départ, arrivée]. L'ancien
//   marqueur `jonction: true` est converti en type `pente` à l'entrée (ktaZoneJonctionEnType).
// Styles : window.ktaResolveStyle (styleResolver.js), jamais de table locale.
// Garde-fou : scripts/check-filets-donnees.js, check-uid.js, check-style-canon.js, check-zones-niveaux.js

// null | "remblais" | "masse-sol" | "effondrement" | "eau" | "inaccessible" | "pente" | "cust-…"
window.modeZone = null;


let zonesData = [];
let currentZone = null;
let zoneLayers = [];      // polygones fermés (remplis)
let previewLayer = null;  // polyline pointillée pendant le tracé

// Tolérance du re-clic sur le 1er sommet : utils.js > ktaToleranceFermeture (mètres du plan, plancher en px d'écran).

// ── Styles ──────────────────────────────
const ZONE_STYLE_PREVIEW = {
  weight:    3,
  opacity:   1,
  dashArray: "8 5"
};

// Built-in et custom via ktaResolveStyle : objet NEUF à chaque appel (le muter ne contamine rien).
let _resolverManquantSignaleZ = false;
function _resolveZoneStyle(type, zone) {
  if (typeof window.ktaResolveStyle !== "function") {
    if (!_resolverManquantSignaleZ) {
      _resolverManquantSignaleZ = true;
      console.error("[Zones] window.ktaResolveStyle absent — styles indisponibles. Cache SW incoherent ?");
    }
    return null;
  }
  // Part comblée et nature (masse au sol) : styleResolver.js > ktaStyleOptsZone, chargé avant ce module dans l'app.
  const opts = (zone && typeof window.ktaStyleOptsZone === "function") ? window.ktaStyleOptsZone(zone) : undefined;
  return window.ktaResolveStyle("zones", type, opts);
}

// Niveaux d'une zone : règle commune points / zones (poiJonction.js > ktaNiveauxObjet).
function _niveauxZone(zone) {
  if (typeof window.ktaNiveauxObjet === "function") return window.ktaNiveauxObjet(zone);
  return [Number.isInteger(zone && zone.level) ? zone.level : 0];
}

// Cible de rendu : calque « Mes annotations » (window.layerEditor), comme points et tracés de
// session ; window.map tant qu'il n'existe pas.
function _zoneTarget() {
  return window.layerEditor || window.map;
}

// ── Init ──────────────────────────────
function initZones() {
  // Changement de plan : remise à zéro complète.
  zonesData = [];
  currentZone = null;

  zoneLayers.forEach(function(l) { window.ktaRetirerCalque(l); });
  zoneLayers = [];

  window.ktaRetirerCalque(previewLayer);
  previewLayer = null;

  window.modeZone = null;

  if (window.zonesInitialized) return;
  window.zonesInitialized = true;

  console.log("[Zones] init OK");

  window.map.on("click", function(e) {
    if (!window.modeZone) return;

    const x = e.latlng.lng;
    const y = APP_CONFIG.imageHeight - e.latlng.lat;

    // Undo : capture AVANT toute mutation (création, sommet, fermeture).
    const _historyBefore = window.HistoryManager ? window.HistoryManager.captureState("zones") : null;
    const _isNewZone = !currentZone;
    let _typeLabel;
    if (window.LegendCustomization && String(window.modeZone).startsWith("cust-")) {
      const e = window.LegendCustomization.findCustomEntry(window.modeZone);
      _typeLabel = e ? e.label : window.modeZone;
    } else {
      _typeLabel = (window.modeZone === "eau" ? "Eau"
                  : window.modeZone === "remblais" ? "Comblé"
                  : window.modeZone === "masse-sol" ? _labelTypeZone("masse-sol", currentZone ||
                    { type: "masse-sol", comble: window._zoneMasseSens < 0 ? -0.5 : undefined })
                  : window.modeZone === "effondrement" ? "Effondrement"
                  : window.modeZone === "inaccessible" ? "Inaccessible"
                  : window.modeZone === "pente" ? "Jonction"
                  : window.modeZone);
    }

    if (!currentZone) {
      currentZone = {
        type: window.modeZone,
        points: []
      };
      // Multi-niveau actif : la zone prend le niveau actif ; sinon aucun champ level.
      if (window.APP_CONFIG && window.APP_CONFIG.multiLevel === true) {
        currentZone.level = window.APP_CONFIG.activeLevel || 0;
        // Zone jonction : les deux niveaux choisis avant d'armer l'outil (gardés tant qu'il reste armé).
        const meta = window.modeZone === "pente" ? window._zonePenteMeta : null;
        if (meta && Number.isInteger(meta.fromLevel) && Number.isInteger(meta.toLevel) &&
            meta.fromLevel !== meta.toLevel) {
          currentZone.level = meta.fromLevel;
          currentZone.niveaux = [meta.fromLevel, meta.toLevel].sort(function(a, b) { return a - b; });
        }
      }
      // Sol abaissé (entrée « Sol abaissé » de la barre, interface.js > _activerSol) : la masse au sol naît avec une
      // part négative ; sol relevé : champ absent (= ½), comme toute masse au sol dessinée.
      if (window.modeZone === "masse-sol" && window._zoneMasseSens < 0) currentZone.comble = -0.5;
      if (window.KtaUid) window.KtaUid.ensure(currentZone, "zn");
      zonesData.push(currentZone);
    }

    if (currentZone.points.length >= 3) {
      const p0 = currentZone.points[0];
      const dx = x - p0.x;
      const dy = y - p0.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const tol = typeof window.ktaToleranceFermeture === "function" ? window.ktaToleranceFermeture(e) : 5;
      if (dist <= tol) {
        fermerZoneEnCours();
        if (window.HistoryManager && _historyBefore) {
          window.HistoryManager.record(window.I18n.t("history.action.closeZone", { type: _typeLabel }), _historyBefore, "zones");
        }
        // L'outil reste armé (décision produit) : le clic suivant commence une nouvelle zone du même type,
        // pour enchaîner sans retoucher l'icône ; retoucher l'icône l'éteint.
        return;
      }
    }

    currentZone.points.push({ x: x, y: y });
    if (window.KtaUid) window.KtaUid.touch(currentZone);
    renderZones();
    if (window.HistoryManager && _historyBefore) {
      const lbl = _isNewZone
        ? window.I18n.t("history.action.newZone", { type: _typeLabel })
        : window.I18n.t("history.action.zoneVertex", { type: _typeLabel });
      window.HistoryManager.record(lbl, _historyBefore, "zones");
    }
  });
}

// ── Activer / désactiver un type ──────────────────────────────
// 🩸 Retaper la pastille ou changer de type ne détruit jamais la zone en cours en silence :
// ≥ 3 sommets → FERMÉE et historisée ; sinon abandonnée avec toast et entrée d'historique.
// `zone` (facultatif) : une masse au sol se dit « Sol relevé » ou « Sol abaissé » selon son signe (masseSol.js > titre).
function _labelTypeZone(type, zone) {
  if (window.LegendCustomization && String(type).startsWith("cust-")) {
    const e = window.LegendCustomization.findCustomEntry(type);
    return e ? e.label : type;
  }
  if (type === "masse-sol" && window.KtaMasseSol) return window.KtaMasseSol.titre(zone || { type: type });
  return (type === "eau" ? "Eau"
        : type === "remblais" ? "Comblé"
        : type === "masse-sol" ? "Sol relevé / abaissé"
        : type === "effondrement" ? "Effondrement"
        : type === "inaccessible" ? "Inaccessible"
        : type === "pente" ? "Jonction"
        : type);
}
function _resoudreZoneEnCours() {
  if (!currentZone) return;
  const avant = window.HistoryManager ? window.HistoryManager.captureState("zones") : null;
  const label = _labelTypeZone(currentZone.type, currentZone);
  const toast = function(k, type) {
    if (window.OOMGuard && typeof window.OOMGuard.showToast === "function") {
      window.OOMGuard.showToast(window.I18n.t(k, { type: label }), type);
    }
  };
  if (currentZone.points.length >= 3) {
    currentZone = null;
    if (window.HistoryManager && avant) {
      window.HistoryManager.record(window.I18n.t("history.action.closeZone", { type: label }), avant, "zones");
    }
    toast("zones.toast.fermee", "info");
  } else {
    const idx = zonesData.indexOf(currentZone);
    if (idx >= 0) zonesData.splice(idx, 1);
    currentZone = null;
    if (window.HistoryManager && avant) {
      window.HistoryManager.record(window.I18n.t("history.action.abandonZone", { type: label }), avant, "zones");
    }
    toast("zones.toast.abandon", "warn");
  }
}
function toggleZoneMode(type) {
  if (window.modeZone !== type && typeof window.ktaEditionRefusee === "function" && window.ktaEditionRefusee()) return;
  if (currentZone && window.modeZone !== type) _resoudreZoneEnCours();

  if (window.modeZone === type) {
    if (currentZone) _resoudreZoneEnCours();
    window.modeZone = null;
  } else {
    window.modeZone = type;
    currentZone = null;
  }

  // Re-rendu de tous les calques de session + calques de données (utils.js).
  if (typeof window._kta_syncAllNoteUiForModeChange === "function") {
    window._kta_syncAllNoteUiForModeChange();
  } else {
    renderZones();
  }
  console.log("[Zones] Mode :", window.modeZone);
}

// ── Fermer la zone en cours ──────────────────────────────
function fermerZoneEnCours() {
  if (!currentZone || currentZone.points.length < 3) {
    return false;
  }
  // Fermeture implicite : le 1er point n'est pas répété.
  currentZone = null;
  renderZones();
  return true;
}

// ── Rendu ──────────────────────────────
// Filtres d'affichage d'une zone, lus par renderZones et par l'ajustement des sommets (ktaFormesAjustables) :
// un de ses niveaux visible (_niveauxZone : `niveaux`, sinon `level`, sinon 0 ; un seul polygone pour tous), état
// d'une extension (ktaExtensions.js > filtrerEtats), types du FilterPanel.
// 🩸 La zone en cours de tracé passe toujours (comme road.js > _tracePasseFiltres).
// `dessous` : la zone est jugée sur le niveau où elle débouche (masseSol.js > debouche), pas sur les siens : c'est
// là que se dessine le contour de son ouverture au plafond.
function _zonePasseFiltres(zone, dessous) {
  if (zone === currentZone) return !dessous;
  const cfg = window.APP_CONFIG || {};
  if (dessous) {
    const d = typeof window.ktaDeboucheZone === "function" ? window.ktaDeboucheZone(zone) : null;
    const vis = Array.isArray(cfg.visibleLevels) ? cfg.visibleLevels : [0];
    if (!d || vis.indexOf(d.dessous) < 0) return false;
  } else if (cfg.multiLevel === true) {
    const vis = Array.isArray(cfg.visibleLevels) ? cfg.visibleLevels : [0];
    if (!_niveauxZone(zone).some(function(n) { return vis.indexOf(n) >= 0; })) return false;
  }
  if (window.KtaExtensions && typeof window.KtaExtensions.passeFiltreEtat === "function" &&
      !window.KtaExtensions.passeFiltreEtat(zone)) return false;
  const f = window._ktaRuntimeFilters;
  return !(f && f.zoneTypes && !f.zoneTypes.has(zone.type));
}

function renderZones() {
  if (typeof window.ktaSignalerDonneesPlan === "function") window.ktaSignalerDonneesPlan("zones");
  // 🩸 Retrait par le GROUPE (utils.js > ktaRetirerCalque), jamais l.remove() : chaque rendu laissait dans
  // layerEditor une copie entière des zones, remises sur la carte par ≡ décoché puis recoché.
  zoneLayers.forEach(function(l) { window.ktaRetirerCalque(l); });
  zoneLayers = [];

  window.ktaRetirerCalque(previewLayer);
  previewLayer = null;

  // Ordre d'empilement (KTA_ORDRE_ZONES) : jonction (voile en dessous : une autre zone posée dedans reste lisible),
  // eau, masse au sol, remblais, effondrement, inaccessible au-dessus des autres zones (elle bloque le pathfinder,
  // elle doit se voir), toutes sous les structures (rappel en fin de rendu).
  const ordreType = window.KTA_ORDRE_ZONES || {};
  const zonesAffichage = [...zonesData].sort(function(a, b) {
    const oa = ordreType[a.type] !== undefined ? ordreType[a.type] : 99;
    const ob = ordreType[b.type] !== undefined ? ordreType[b.type] : 99;
    return oa - ob;
  });

  const target = _zoneTarget();

  zonesAffichage.forEach(function(zone) {
    if (!zone.points || zone.points.length === 0) return;
    if (!_zonePasseFiltres(zone)) {
      // Sol abaissé qui débouche, son niveau masqué mais celui du dessous affiché : le contour de l'ouverture seul.
      if (zone.points.length >= 3 && _zonePasseFiltres(zone, true)) {
        const sd = _resolveZoneStyle(zone.type, zone);
        window.ktaMarquesDebouche(zone, target, sd ? sd.color : "#6b5532", "dessous")
          .forEach(function(c) { zoneLayers.push(c); });
      }
      return;
    }

    const latlngs = zone.points.map(function(p) { return convertCoord(p.x, p.y); });
    const style = _resolveZoneStyle(zone.type, zone) || _resolveZoneStyle("remblais");

    if (zone === currentZone) {
      // En cours de tracé : aperçu en pointillés.
      if (zone.points.length >= 1) {
        const previewStyle = Object.assign({}, ZONE_STYLE_PREVIEW, {
          color: style.color
        });
        previewLayer = L.polyline(latlngs, previewStyle).addTo(target);

        // Cercle sur le 1er sommet : la fermeture est possible.
        if (zone.points.length >= 3) {
          const p0 = zone.points[0];
          const marker = L.circleMarker(convertCoord(p0.x, p0.y), {
            radius:      6,
            color:       style.color,
            fillColor:   style.color,
            fillOpacity: 0.4,
            weight:      2,
            interactive: false
          }).addTo(target);
          zoneLayers.push(marker);
        }
      }
    } else {
      const polygonOpts = style;
      // Masse au sol : liseré grené posé AVANT le polygone (le contour tireté reste dessus).
      window.ktaLisereZone(zone, target, style).forEach(function(c) { zoneLayers.push(c); });
      const polygon = L.polygon(latlngs, polygonOpts).addTo(target);
      zoneLayers.push(polygon);
      // Masse au sol : chevrons de pente de ses rampes, à la couleur du contour.
      window.ktaChevronsRampes(zone, target, polygonOpts.color).forEach(function(c) { zoneLayers.push(c); });
      // Sol abaissé qui débouche : flèche ↓ et niveau atteint.
      window.ktaMarquesDebouche(zone, target, polygonOpts.color, "niveau")
        .forEach(function(c) { zoneLayers.push(c); });
      // État donné par une extension (prise etatObjet) : pointillé ; sans prise, uid noté seulement.
      if (window.KtaExtensions && typeof window.KtaExtensions.marquerCouche === "function") {
        window.KtaExtensions.marquerCouche(polygon, zone.uid, polygonOpts.dashArray);
      }

      // Popup de note seulement hors mode édition : sinon le clic ouvre la popup ET ajoute un
      // sommet au tracé en cours (même règle que road.js / structures.js).
      if (typeof window.attacherNotePopup === "function" &&
          window._aucunModeEditionActif()) {
        const _zoneRef = zone;
        const _zoneEmojis = {
          eau:          "💧",
          remblais:     "⬛",
          "masse-sol":  "",
          effondrement: "🟥",
          inaccessible: "⛔",
          pente:        "🪜"
        };
        function _zonePopupTitle(t) {
          if (t === "masse-sol" && window.KtaMasseSol) return window.KtaMasseSol.titre(_zoneRef);
          if (window.LegendCustomization && typeof window.LegendCustomization.findCustomEntry === "function") {
            if (String(t).startsWith("cust-")) {
              const e = window.LegendCustomization.findCustomEntry(t);
              if (e) return e.label;
            }
            // Type built-in (clé présente, même sans émoji : masse au sol) → libellé de la légende.
            if (Object.prototype.hasOwnProperty.call(_zoneEmojis, t)) {
              return window.LegendCustomization.getLabel("zones", t);
            }
          }
          const LBL = {
            eau:          "💧 Eau",
            remblais:     "⬛ Comblé",
            "masse-sol":  "Sol relevé / abaissé",
            effondrement: "🟥 Effondrement",
            inaccessible: "⛔ Inaccessible",
            pente:        "🪜 Zone Jonction"
          };
          return LBL[t] || ("Zone " + t);
        }
        window.attacherNotePopup(
          polygon,
          function() { return _zoneRef.description; },
          function(v) { _zoneRef.description = v; if (window.KtaUid) window.KtaUid.touch(_zoneRef); },
          function() { return _zonePopupTitle(_zoneRef.type); },
          // Reclassement depuis la popup (convertirObjet.js).
          { convertir: { famille: "zones", obj: _zoneRef }, pastille: { cat: "zones", cle: zone.type } }
        );
      }
    }
  });
  if (typeof window.ktaStructuresAuDessus === "function") window.ktaStructuresAuDessus();
}

// ── Reset complet ──────────────────────────────
function resetZones() {
  zonesData = [];
  currentZone = null;
  window.modeZone = null;

  zoneLayers.forEach(function(l) { window.ktaRetirerCalque(l); });
  zoneLayers = [];

  window.ktaRetirerCalque(previewLayer);
  previewLayer = null;
}

// ── Supprimer la zone en cours ou la dernière fermée ──────────────────────────────
function removeLastZone() {
  // Priorité à la zone EN COURS, sinon la dernière fermée ; capture undo pour les deux.
  const _historyBefore = window.HistoryManager ? window.HistoryManager.captureState("zones") : null;
  if (currentZone) {
    const idx = zonesData.indexOf(currentZone);
    if (idx >= 0) zonesData.splice(idx, 1);
    currentZone = null;
    renderZones();
    if (window.HistoryManager && _historyBefore) {
      window.HistoryManager.record(window.I18n.t("history.action.deleteCurrentZone"), _historyBefore, "zones");
    }
    return true;
  }
  if (zonesData.length === 0) return false;
  const removed = zonesData.pop();
  renderZones();
  if (window.HistoryManager && _historyBefore) {
    const typeLabel = removed && removed.type ? removed.type : "zone";
    window.HistoryManager.record(window.I18n.t("history.action.deleteLastZone", { type: typeLabel }), _historyBefore, "zones");
  }
  return true;
}

// ── Supprimer le dernier sommet ──────────────────────────────
function removeLastZonePoint() {
  if (!currentZone || currentZone.points.length === 0) {
    // Sans zone en cours : sur la dernière zone fermée.
    if (zonesData.length === 0) return false;
    const last = zonesData[zonesData.length - 1];
    if (!last.points || last.points.length === 0) return false;
    last.points.pop();
    if (window.KtaUid) window.KtaUid.touch(last);
    if (last.points.length < 3) {
      // Moins de 3 sommets : la zone entière part.
      zonesData.pop();
    }
    renderZones();
    return true;
  }

  currentZone.points.pop();
  if (window.KtaUid) window.KtaUid.touch(currentZone);
  if (currentZone.points.length === 0) {
    const idx = zonesData.indexOf(currentZone);
    if (idx >= 0) zonesData.splice(idx, 1);
    currentZone = null;
  }
  renderZones();
  return true;
}

// ── Export / import ──────────────────────────────
window.getZones = function() {
  return zonesData;
};

// ── Ancienne zone jonction (`jonction: true`) → type `pente` ──────────────────────────────
// Lecture tolérante d'une session, d'un plan-config, d'un calque ou d'un fichier d'avant le type dédié : une zone
// cochée « Zone jonction » sur au moins deux niveaux devient une zone `pente`, niveaux et uid gardés. Mutation en
// place, → true si l'objet a changé. Sur un seul niveau, le marqueur ne faisait rien : l'objet n'est pas touché.
// ⚠️ contrat (docs/ETUDE_UID.md) : JAMAIS de touch. C'est une relecture de la même donnée, pas une modification :
// un updatedAt remis à maintenant ferait gagner cette copie, à la fusion, sur une modification plus récente faite
// ailleurs (laquelle sera convertie à son tour en entrant).
function ktaZoneJonctionEnType(z) {
  if (!z || z.jonction !== true) return false;
  if (_niveauxZone(z).length < 2) return false;
  z.type = "pente";
  delete z.jonction;
  return true;
}
window.ktaZoneJonctionEnType = ktaZoneJonctionEnType;

// Générateur (import KMZ / SIG, type « Jonction » choisi pour des polygones) : les zones `pente` qui n'ont pas
// encore deux niveaux reçoivent « du niveau … au niveau … » saisis à l'import (`level` = de). → nombre posé.
window.ktaPoserNiveauxPente = function(zones, de, vers) {
  if (!Array.isArray(zones) || !Number.isInteger(de) || !Number.isInteger(vers) || de === vers) return 0;
  let n = 0;
  zones.forEach(function(z) {
    if (!z || z.type !== "pente" || _niveauxZone(z).length >= 2) return;
    z.level = de;
    z.niveaux = [de, vers].sort(function(a, b) { return a - b; });
    n++;
  });
  return n;
};

window.setZones = function(zones) {
  zonesData = zones || [];
  zonesData.forEach(ktaZoneJonctionEnType);
  // Filet : toute zone qui entre ressort avec un uid (ktaUid.js).
  if (window.KtaUid) window.KtaUid.ensureAll(zonesData, "zn");
  currentZone = null;
  renderZones();
};

// Lecture seule (interface.js ferme le mode quand une suppression a effacé la zone en cours).
window.getCurrentZone = function() {
  return currentZone || null;
};

// 🩸 HistoryManager capture l'index de la zone en cours et le restaure après _applyState
// (comme road.js) : sinon setZones remet currentZone à null et l'outil meurt au 1er Ctrl+Z.
window.getCurrentZoneIndex = function() {
  if (!currentZone) return -1;
  return zonesData.indexOf(currentZone);
};
window.setCurrentZoneByIndex = function(idx) {
  if (typeof idx === "number" && idx >= 0 && idx < zonesData.length) {
    currentZone = zonesData[idx];
  } else {
    currentZone = null;
  }
};

// ── Exports globaux ──────────────────────────────
window.initZones             = initZones;
window.toggleZoneMode        = toggleZoneMode;
window.fermerZoneEnCours     = fermerZoneEnCours;
window.resetZones            = resetZones;
window.removeLastZone        = removeLastZone;
window.removeLastZonePoint   = removeLastZonePoint;
window.renderZones           = renderZones;

// ── Ajustement des sommets (js/ajusterSommets.js) ──────────────────────────────
// ⚠️ contrat : même forme que road.js > ktaFormesAjustables.roads. Zones de session visibles, hors zone en cours.
window.ktaFormesAjustables = window.ktaFormesAjustables || {};
window.ktaFormesAjustables.zones = {
  cat: "zones",
  objets: function() {
    return zonesData.filter(function(z) {
      return z && z !== currentZone && Array.isArray(z.points) && _zonePasseFiltres(z);
    });
  },
  ferme: function() { return true; },
  minimum: function() { return 3; },
  libelle: function(z) { return _labelTypeZone(z.type, z); },
  rendre: function() { renderZones(); }
};

// ── Liseré grené d'une masse au sol ──────────────────────────────
// Bande de grains le long du contour de `zone` sur `layer` (`style.lisere` du canon : points ronds à la couleur du
// fond, styleResolver.js > CANON.zones["masse-sol"]), jamais interactive → couches ([] pour tout autre type).
// ⚠️ contrat : à poser AVANT le polygone de la zone (le canvas peint dans l'ordre d'ajout) ; les exports image
// peignent la même bande par ktaPeindreLisere (exporter.js, utils.js > telechargerPlan).
window.ktaLisereZone = function(zone, layer, style) {
  const l = style && style.lisere;
  if (!l || !l.color || !layer || !zone || !Array.isArray(zone.points) || zone.points.length < 3) return [];
  const ll = zone.points.map(function(q) { return convertCoord(q.x, q.y); });
  ll.push(ll[0]);
  return [L.polyline(ll, { color: l.color, weight: l.weight, opacity: l.opacity, dashArray: l.dashArray,
    lineCap: "round", lineJoin: "round", interactive: false, className: "kta-masse-lisere" }).addTo(layer)];
};

// La même bande sur un canvas d'export : `pts` = sommets en px du canvas, `k` = échelle des épaisseurs (1 par
// défaut). Rien pour un style sans liseré.
window.ktaPeindreLisere = function(ctx, pts, style, k) {
  const l = style && style.lisere;
  if (!l || !l.color || !ctx || !Array.isArray(pts) || pts.length < 3) return;
  const e = k > 0 ? k : 1;
  ctx.save();
  ctx.beginPath();
  pts.forEach(function(q, i) { if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
  ctx.closePath();
  ctx.strokeStyle = l.color;
  ctx.globalAlpha = l.opacity;
  ctx.lineWidth = l.weight * e;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.setLineDash(String(l.dashArray).split(" ").map(function(v) { return Number(v) * e; }));
  ctx.stroke();
  ctx.restore();
};

// ── Pentes posées (rampes) d'une masse au sol ou d'une eau ──────────────────────────────
// Chevrons de pente de `zone` sur `layer`, à la couleur `color` (celle du contour), jamais interactifs → couches.
// Pointés vers l'intérieur : vers le haut d'une rampe, vers le fond d'une eau.
window.ktaChevronsRampes = function(zone, layer, color) {
  const sc = Number(window.APP_CONFIG && window.APP_CONFIG.scale), M = window.KtaMasseSol;
  if (!M || !M.pentesPermises(zone) || !(sc > 0) || !layer) return [];
  // Liseré clair dessous (lisible sur les grains, au dézoom aussi), chevron à la couleur du contour dessus.
  const out = [];
  window.KtaMasseSol.chevrons(zone, sc).forEach(function(pts) {
    const ll = pts.map(function(q) { return convertCoord(q.x, q.y); });
    out.push(L.polyline(ll, { color: "#ffffff", weight: 6, opacity: 0.75, interactive: false, lineCap: "round",
      lineJoin: "round", className: "kta-rampe-lisere" }).addTo(layer));
    out.push(L.polyline(ll, { color: color, weight: 3, opacity: 1, interactive: false, lineCap: "round",
      lineJoin: "round", className: "kta-rampe-chevron" }).addTo(layer));
  });
  return out;
};

// ── Sol abaissé qui débouche sur le niveau du dessous (masseSol.js > debouche) ──────────────────────────────
// Marques de `zone` sur `layer`, à la couleur `color` (celle du contour), jamais interactives → couches.
//   "niveau"  : sur le niveau de la zone, flèche ↓ (liseré clair dessous) et étiquette du niveau atteint ;
//   "dessous" : sur le niveau où elle débouche, le contour de l'ouverture au plafond, en pointillé, sans fond.
// ⚠️ contrat : une seule géométrie pour la carte et les exports (masseSol.js > marquesDebouche, exporter.js).
window.ktaMarquesDebouche = function(zone, layer, color, quoi) {
  const d = typeof window.ktaDeboucheZone === "function" ? window.ktaDeboucheZone(zone) : null;
  if (!d || !layer || !window.KtaMasseSol) return [];
  const out = [];
  if (quoi === "dessous") {
    const ll = zone.points.map(function(q) { return convertCoord(q.x, q.y); });
    ll.push(ll[0]);
    out.push(L.polyline(ll, { color: "#ffffff", weight: 5, opacity: 0.7, interactive: false,
      className: "kta-debouche-lisere" }).addTo(layer));
    out.push(L.polyline(ll, { color: color, weight: 2.5, opacity: 1, dashArray: "2 6", lineCap: "round",
      interactive: false, className: "kta-debouche-ouverture" }).addTo(layer));
    return out;
  }
  const sc = Number(window.APP_CONFIG && window.APP_CONFIG.scale);
  const m = window.KtaMasseSol.marquesDebouche(zone, sc);
  if (!m) return out;
  // Liserés clairs d'abord, traits ensuite : le liseré de la pointe ne recouvre pas la hampe.
  const lls = m.fleche.map(function(pts) { return pts.map(function(q) { return convertCoord(q.x, q.y); }); });
  lls.forEach(function(ll) {
    out.push(L.polyline(ll, { color: "#ffffff", weight: 7, opacity: 0.8, interactive: false, lineCap: "round",
      lineJoin: "round", className: "kta-debouche-lisere" }).addTo(layer));
  });
  lls.forEach(function(ll) {
    out.push(L.polyline(ll, { color: color, weight: 3.5, opacity: 1, interactive: false, lineCap: "round",
      lineJoin: "round", className: "kta-debouche-fleche" }).addTo(layer));
  });
  const texte = typeof window.ktaFormatNiveau === "function" ? window.ktaFormatNiveau(d.dessous) : String(d.dessous);
  out.push(L.marker(convertCoord(m.ancre.x, m.ancre.y), { interactive: false, keyboard: false,
    icon: L.divIcon({ className: "kta-debouche-etiquette", html: window.ktaEsc(texte), iconSize: null,
      iconAnchor: [0, 9] }) }).addTo(layer));
  return out;
};

// « Proposer un raccord » (fiche d'un sol abaissé qui débouche) : le tracé jonction proposé (masseSol.js >
// proposerRaccord) est montré en aperçu sur la carte, puis créé seulement si l'utilisateur le valide (décision
// produit : comme les raccords d'un passage entre niveaux, rien n'est écrit sans validation). Un niveau sans galerie
// à portée : dit, rien n'est proposé (le tracé ne relierait rien).
window.ktaProposerRaccordDebouche = function(zone) {
  const M = window.KtaMasseSol, t = function(k, p) { return window.I18n.t(k, p); };
  const p = M ? M.proposerRaccord(zone) : null;
  const fmt = function(n) { return typeof window.ktaFormatNiveau === "function" ? window.ktaFormatNiveau(n) : n; };
  if (!p) return Promise.resolve(null);
  if (p.manque.length || p.points.length < 2) {
    const rayon = p.rayon && p.rayon.metres ? window.formatDistance(p.rayon.m, 0)
      : Math.round(p.rayon ? p.rayon.px : 0) + " px";
    return window.ktaAlerte(t("masseSol.debouche.sansGalerie", { niveaux: p.manque.map(fmt).join(", "),
      rayon: rayon }), { titre: t("masseSol.debouche.raccordTitre") }).then(function() { return null; });
  }
  const carte = window.map, cible = _zoneTarget();
  const style = (typeof window.ktaResolveStyle === "function" && window.ktaResolveStyle("traces", "jonction")) || {};
  const ll = p.points.map(function(q) { return convertCoord(q.x, q.y); });
  const apercu = L.polyline(ll, Object.assign({}, style, { interactive: false, className: "kta-debouche-apercu" }))
    .addTo(cible);
  try { carte.fitBounds(L.latLngBounds(ll).pad(0.6), { animate: false, maxZoom: carte.getZoom() }); } catch (e) {}
  return window.ktaConfirm(t("masseSol.debouche.raccordTexte",
    { de: fmt(p.fromLevel), vers: fmt(p.toLevel) }), {
    titre: t("masseSol.debouche.raccordTitre"),
    okLabel: t("masseSol.debouche.raccordOui"),
    cancelLabel: t("masseSol.debouche.raccordNon")
  }).then(function(ok) {
    window.ktaRetirerCalque(apercu, cible);
    if (!ok || !window.KtaConvertir) return null;
    const trace = window.KtaConvertir.creerRaccordDebouche(p.points, p.fromLevel, p.toLevel);
    if (trace && window.OOMGuard && typeof window.OOMGuard.showToast === "function") {
      window.OOMGuard.showToast(t("masseSol.debouche.raccordCree"), "success");
    }
    return trace;
  });
};

// « Placer une pente » (fiche d'une masse au sol ou d'une eau), en deux touchers : le BORD BAS (près d'un bord de la
// zone, tolérance de fermeture d'un tracé × 2, utils.js > ktaToleranceFermeture), puis la FIN, l'endroit où la pente
// atteint le cran ou le fond de l'eau (au-delà : plat) ; « Sans fin » pose la pente jusqu'au bout de la zone (une eau :
// la longueur de berge de son cran) (KtaConvertir.ajouterRampe). Textes de l'eau : masseSol.js > clePente. Un toucher
// loin de tout bord le redit ; Échap ou ✕ annule. ktaArmerFinRampe : un seul toucher, la fin d'une pente posée
// (KtaConvertir.changerFinRampe). 🩸 Les autres modes « clic carte » tombent avant d'armer (même règle que
// poiPrecis.js > armer). → true si armé.
let _rampeMode = null;
function _rampeFin() {
  if (!_rampeMode) return;
  try { _rampeMode.carte.off("click", _rampeMode.handler); } catch (e) { /* carte fermée */ }
  window.removeEventListener("keydown", _rampeMode.touche, true);
  const fl = document.getElementById("kta-rampe-floater");
  if (fl) fl.remove();
  _rampeMode = null;
}
function _rampeToast(cle, genre) {
  if (window.OOMGuard && typeof window.OOMGuard.showToast === "function") {
    window.OOMGuard.showToast(window.I18n.t(cle), genre);
  }
}
// Bandeau d'un toucher : message `cle`, `surToucher(px, py, e)` (true = fini), bouton facultatif { cle, action }.
function _armerToucherRampe(cle, surToucher, bouton) {
  if (!window.map || !window.KtaConvertir) return false;
  if (typeof window.ktaEditionRefusee === "function" && window.ktaEditionRefusee()) return false;
  _rampeFin();
  try { if (typeof window._desactiverTousLesModes === "function") window._desactiverTousLesModes(); } catch (e) {}
  window.modeEdition = false; window.modeMesure = false; window.modeRoad = false; window.modeZone = false;
  window.modeStructure = false;
  try { window.map.closePopup(); } catch (e) { /* rien d'ouvert */ }
  const handler = function(e) {
    if (!_rampeMode || !e || !e.latlng) return;
    const H = window.APP_CONFIG && window.APP_CONFIG.imageHeight;
    surToucher(e.latlng.lng, H ? H - e.latlng.lat : e.latlng.lat, e);
  };
  const touche = function(ev) { if (ev.key === "Escape") { ev.preventDefault(); _rampeFin(); } };
  _rampeMode = { carte: window.map, handler: handler, touche: touche };
  window.map.on("click", handler);
  window.addEventListener("keydown", touche, true);
  const fl = document.createElement("div");
  fl.id = "kta-rampe-floater";
  fl.className = "kta-iti-floater kta-rampe-floater";
  fl.innerHTML = '<span class="kta-iti-floater-icon"></span><span class="kta-iti-floater-msg"></span>' +
    (bouton ? '<button class="kta-btn kta-btn-ghost" id="kta-rampe-sansfin" type="button"></button>' : "") +
    '<button class="kta-btn kta-btn-ghost" id="kta-rampe-cancel" type="button"></button>';
  if (typeof window.ktaIcone === "function") {
    fl.querySelector(".kta-iti-floater-icon").innerHTML = window.ktaIcone("chevron-up");
  }
  fl.querySelector(".kta-iti-floater-msg").textContent = window.I18n.t(cle);
  if (bouton) {
    const sb = fl.querySelector("#kta-rampe-sansfin");
    sb.textContent = window.I18n.t(bouton.cle);
    sb.addEventListener("click", function() { _rampeFin(); bouton.action(); });
  }
  const b = fl.querySelector("#kta-rampe-cancel");
  b.textContent = window.I18n.t("masseSol.rampe.annuler");
  b.addEventListener("click", _rampeFin);
  document.body.appendChild(fl);
  return true;
}
window.ktaArmerRampe = function(zone) {
  const M = window.KtaMasseSol;
  if (!M || !M.pentesPermises(zone)) return false;
  return _armerToucherRampe(M.clePente(zone, "bandeau"), function(px, py, e) {
    const P = zone.points || [];
    let best = -1, d = Infinity;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy;
      const k = l2 ? Math.max(0, Math.min(1, ((px - a.x) * vx + (py - a.y) * vy) / l2)) : 0;
      const dd = Math.hypot(px - a.x - vx * k, py - a.y - vy * k);
      if (dd < d) { d = dd; best = i; }
    }
    const tol = typeof window.ktaToleranceFermeture === "function" ? window.ktaToleranceFermeture(e) * 2 : 20;
    if (best < 0 || d > tol) { _rampeToast("masseSol.rampe.loin", "warn"); return; }
    if ((window.KtaMasseSol ? window.KtaMasseSol.rampesValides(zone) : []).indexOf(best) >= 0) {
      _rampeFin();
      _rampeToast("masseSol.rampe.deja", "warn");
      return;
    }
    // 2e toucher : la fin (ou « Sans fin »).
    const poser = function(fin) {
      if (window.KtaConvertir.ajouterRampe(zone, best, fin)) _rampeToast("masseSol.rampe.posee", "success");
      else _rampeToast("masseSol.rampe.deja", "warn");
    };
    _armerToucherRampe(M.clePente(zone, "bandeauFin"), function(fx, fy) { _rampeFin(); poser({ x: fx, y: fy }); },
      { cle: M.clePente(zone, "sansFin"), action: function() { poser(null); } });
  });
};
window.ktaArmerFinRampe = function(zone, bord) {
  const M = window.KtaMasseSol;
  if (!M || !M.pentesPermises(zone) || !Number.isInteger(bord)) return false;
  return _armerToucherRampe(M.clePente(zone, "bandeauFin"), function(fx, fy) {
    _rampeFin();
    if (window.KtaConvertir.changerFinRampe(zone, bord, { x: fx, y: fy })) {
      _rampeToast("masseSol.rampe.finPosee", "success");
    }
  });
};
window.ktaRampeArmee = function() { return !!_rampeMode; };
