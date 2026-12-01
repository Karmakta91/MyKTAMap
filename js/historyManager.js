/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * Site : https://myktamap.fr
 * Licence : CC BY-NC-SA 4.0 — Usage commercial interdit sans accord ecrit prealable.
 * Voir LICENSE a la racine du projet.
 */

// =========================
// HISTORYMANAGER.JS — Undo / Redo global
// =========================
// Historique en RAM des mutations des 4 catégories dessinables : points de session (getEditorPoints /
// setEditorPoints), tracés (getRoads / resetRoads + setRoads), zones (…Zones), structures (…Structures).
//   - PHOTOS EXCLUES (suppression IDB irréversible ; tout restaurer demanderait un cache RAM des blobs).
//   - 1 clic = 1 entrée ; 50 entrées FIFO ; Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z + 2 boutons de la sidebar (grisés si
//     pile vide) ; toast discret (OOMGuard.showToast).
//   - RAM seulement : piles vidées au changement de plan et au rechargement.
//   - Instantanés (deep clone) par _captureState(), ciblés par catégorie.
//   - Traces de suppression (uid) tenues ici, pour toutes les suppressions (cf. _tracerDepuis) ; 🔒 copie de calque :
//     trace de COPIE, jamais dans un fichier (cf. _tracer).
//   - Catégorie "mesure" (measure.js) : entrées de l'outil 📐, vivantes tant qu'il est armé (cf. purger).
// API : window.HistoryManager = {
//   record(label, beforeState?, category?) - ajoute une entrée (beforeState capturé si omis)
//   captureState(category?)     - instantané à passer plus tard à record(label, snap)
//   recordAction(label, fn)     - capture avant → fn() → record
//   undo() / redo()             - état précédent / suivant
//   canUndo() / canRedo()       - booléens (boutons)
//   reset()                     - vide les piles (changement de plan)
//   purger(category)            - retire de la pile les entrées d'une catégorie (outil 📐 fermé)
//   onChange(cb)                - synchro UI
// };
// Doc : docs/architecture/session-data.md.

(function() {
  "use strict";

  const MAX_HISTORY = 50;

  // i18n appelé au runtime (après I18n.init()), repli FR inline : jamais de crash ni de clé brute.
  function _t(key) {
    if (window.I18n && typeof window.I18n.t === "function") return window.I18n.t(key);
    return key === "history.undone" ? "↩ Annulé : "
         : key === "history.redone" ? "↪ Refait : "
         : key === "history.action.default" ? "Action"
         : key;
  }

  let undoStack = []; // [{label, snapshot, ts}]
  let redoStack = [];

  const _listeners = [];

  // ── Capture / application d'état ──────────
  // Clone profond : structuredClone si disponible, sinon JSON.parse(JSON.stringify(...)).
  function _deepCloneArray(arr) {
    if (!Array.isArray(arr)) return [];
    if (typeof structuredClone === "function") {
      try { return structuredClone(arr); } catch(e) { /* fallthrough */ }
    }
    try { return JSON.parse(JSON.stringify(arr)); } catch(e) { return []; }
  }

  // Capture CIBLÉE : `category` ∈ "editorPoints" | "roads" | "zones" | "structures" ne clone QUE cette catégorie
  // (~4× moins de RAM pour les instantanés d'édition, de loin les plus fréquents) ; null → tout (import GPX, reset
  // global, note de popup multi-types). currentRoadIndex / currentZoneIndex / currentStructureIndex sont toujours
  // inclus mais restaurés SEULEMENT si leur catégorie est dans l'instantané (cf. _applyState).
  // "mesure" : les deux mesures 📐 (distance, surface), jamais dans un instantané « tout » (null) : une annulation
  // d'objet ne touche pas à la mesure.
  function _captureState(category) {
    const snap = {
      currentRoadIndex:      (window.getCurrentRoadIndex ? window.getCurrentRoadIndex() : -1),
      currentZoneIndex:      (window.getCurrentZoneIndex ? window.getCurrentZoneIndex() : -1),
      currentStructureIndex: (window.getCurrentStructureIndex ? window.getCurrentStructureIndex() : -1)
    };
    const all = !category;
    if (all || category === "editorPoints") {
      snap.editorPoints = _deepCloneArray(window.getEditorPoints ? window.getEditorPoints() : []);
    }
    if (all || category === "roads") {
      snap.roads = _deepCloneArray(window.getRoads ? window.getRoads() : []);
    }
    if (all || category === "zones") {
      snap.zones = _deepCloneArray(window.getZones ? window.getZones() : []);
    }
    if (all || category === "structures") {
      snap.structures = _deepCloneArray(window.getStructures ? window.getStructures() : []);
    }
    if (category === "mesure") {
      snap.mesure = {
        distance: _deepCloneArray(window.getMeasurePoints ? window.getMeasurePoints() : []),
        surface:  _deepCloneArray(window.getMeasurePointsSurface ? window.getMeasurePointsSurface() : [])
      };
    }
    return snap;
  }

  // Applique un instantané par les setters publics : reset() + set() pour remplacer atomiquement (`set` seul ajoute
  // dans certaines implémentations).
  // 🩸 SEULES les catégories PRÉSENTES sont touchées : resetRoads() inconditionnel viderait les roads sur un
  // undo ciblé « zones » (perte de données). Catégorie absente = inchangée.
  // Vrai s'il y a une forme EN COURS avant l'application : ⏪ de son premier point (absente de l'instantané rendu)
  // ou ⏩ de sa fin (présente, terminée). L'outil reste alors armé, comme à la fin elle-même ; le toucher suivant
  // commence une nouvelle forme du même type (décision produit). Rien en cours (objet posé, suppression, objet
  // terminé) : faux, l'outil ne reste armé que si l'instantané rouvre une forme.
  function _formeEnCours(getListe, getIndex) {
    if (typeof window[getListe] !== "function" || typeof window[getIndex] !== "function") return false;
    const i = window[getIndex]();
    return typeof i === "number" && i >= 0 && !!(window[getListe]() || [])[i];
  }

  function _applyState(s) {
    try {
      if (window.setEditorPoints && Array.isArray(s.editorPoints)) {
        window.setEditorPoints(s.editorPoints);
      }
      // Mesure : les points seuls, pas le sous-mode (le bouton surligné reste celui que l'utilisateur a choisi).
      if (s.mesure && window.setMeasurePoints && window.setMeasurePointsSurface) {
        window.setMeasurePoints(s.mesure.distance);
        window.setMeasurePointsSurface(s.mesure.surface);
      }
      // 🩸 window.modeRoad préservé : resetRoads() le remet à null (road.js), et le mousedown suivant
      // (`if (!window.modeRoad) return`) serait avorté en silence — tracé restauré mais impossible à continuer.
      // Sauvé AVANT le reset (qui efface aussi la forme en cours lue par _formeEnCours), restauré s'il y a un
      // tracé en cours après (index de l'instantané) ou avant (⏪ de son premier point, ⏩ de sa fin). Sinon (rien
      // en cours avant comme après) ⏪ / ⏩ sort du mode.
      const _savedModeRoad = (Array.isArray(s.roads) &&
          ((typeof s.currentRoadIndex === "number" && s.currentRoadIndex >= 0) ||
           _formeEnCours("getRoads", "getCurrentRoadIndex")))
        ? window.modeRoad
        : null;
      // Idem modeZone / modeStructure : sans restauration, un Ctrl+Z en plein dessin tue l'outil et laisse la
      // pastille allumée.
      const _savedModeZone = (Array.isArray(s.zones) &&
          ((typeof s.currentZoneIndex === "number" && s.currentZoneIndex >= 0) ||
           _formeEnCours("getZones", "getCurrentZoneIndex")))
        ? window.modeZone
        : null;
      // Outil posé d'un clic (pilier à bras, structures.js > ktaPoseUnClic) : jamais de forme en cours, chaque ⏪ annule
      // une création ; il reste armé, sinon la pastille reste allumée sur un outil mort.
      const _unClic = typeof window.ktaPoseUnClic === "function" && window.ktaPoseUnClic(window.modeStructure);
      const _savedModeStructure = (Array.isArray(s.structures) &&
          (_unClic || (typeof s.currentStructureIndex === "number" && s.currentStructureIndex >= 0) ||
           _formeEnCours("getStructures", "getCurrentStructureIndex")))
        ? window.modeStructure
        : null;
      if (Array.isArray(s.roads)) {
        if (window.resetRoads) window.resetRoads();
        if (window.setRoads) window.setRoads(s.roads);
      }
      if (Array.isArray(s.zones)) {
        if (window.resetZones) window.resetZones();
        if (window.setZones) window.setZones(s.zones);
      }
      if (Array.isArray(s.structures)) {
        if (window.resetStructures) window.resetStructures();
        if (window.setStructures) window.setStructures(s.structures);
      }
      // Tracé en cours restauré APRÈS setRoads (qui remet currentRoad à null), seulement si l'instantané contient
      // `roads` : un undo « zones » ne touche pas au tracé en cours.
      if (Array.isArray(s.roads) && window.setCurrentRoadByIndex
          && typeof s.currentRoadIndex === "number") {
        window.setCurrentRoadByIndex(s.currentRoadIndex);
      }
      // Idem zones / structures, après setZones / setStructures.
      if (Array.isArray(s.zones) && window.setCurrentZoneByIndex
          && typeof s.currentZoneIndex === "number") {
        window.setCurrentZoneByIndex(s.currentZoneIndex);
      }
      if (Array.isArray(s.structures) && window.setCurrentStructureByIndex
          && typeof s.currentStructureIndex === "number") {
        window.setCurrentStructureByIndex(s.currentStructureIndex);
      }
      // Mode road (puis zones / structures) restauré pour continuer le tracé, ou en commencer un autre après le ⏪
      // de son premier point ou le ⏩ de sa fin.
      if (_savedModeRoad) {
        window.modeRoad = _savedModeRoad;
      }
      if (_savedModeZone) {
        window.modeZone = _savedModeZone;
      }
      if (_savedModeStructure) {
        window.modeStructure = _savedModeStructure;
      }
    } catch(e) {
      console.warn("[HistoryManager] _applyState échoué :", e);
    }
  }

  // ── Traces de suppression (ETUDE_UID décisions 8 et 9) ──────────
  // Tenues ICI plutôt qu'aux ~15 sites de suppression (gomme, popup, tout effacer, conversion, tableur, import
  // GPX…) : toute action passe par record(), et un diff des uid entre « avant » et l'état courant dit ce qui a
  // disparu.
  //   - Diff sur l'UNION des catégories : un objet converti des tracés aux zones n'est pas supprimé.
  //   - Pas de trace pour l'itinéraire calculé.
  //   - 🔒 Copie de calque (`_srcCalque`, ajout intégré compris) ou objet dont l'uid est celui d'un objet d'un
  //     fichier de calque du plan : trace de COPIE (KtaUid.tombstoneCopie), jamais une trace ordinaire. Elle part
  //     à la synchro (la suppression tient chez tous et au redémarrage) mais n'entre dans aucun fichier : emportée
  //     par un export puis passée par la fusion de calques ou l'import ZIP du Générateur, une trace sur cet uid
  //     détruirait l'original. Elle tombe à la restitution du calque, qui ramène l'objet du fichier.
  const _CATS = ["editorPoints", "roads", "zones", "structures"];
  const _GETTERS = { editorPoints: "getEditorPoints", roads: "getRoads", zones: "getZones", structures: "getStructures" };

  function _indexUid(listesParCat) {
    const m = new Map();
    _CATS.forEach(function(c) {
      (listesParCat[c] || []).forEach(function(o) {
        if (o && typeof o.uid === "string" && o.uid) m.set(o.uid, o);
      });
    });
    return m;
  }
  function _etatCourantPour(snap) {
    const out = {};
    _CATS.forEach(function(c) {
      if (Array.isArray(snap[c]) && typeof window[_GETTERS[c]] === "function") out[c] = window[_GETTERS[c]]() || [];
    });
    return out;
  }
  // Trace d'un objet disparu : rien (itinéraire), trace de copie, ou trace ordinaire. `ctx.calqueDe` (index des
  // fichiers de calque, CalqueSession.calqueDesTraces) n'est bâti qu'au premier objet sans marque.
  function _tracer(o, uid, ctx) {
    const K = window.KtaUid;
    if (!o || K.estTransitoire(o)) return;
    let calque = o._srcCalque;
    if (calque === undefined && typeof K.tombstoneCopie === "function") {
      if (ctx.calqueDe === undefined) {
        const CS = window.CalqueSession;
        ctx.calqueDe = (CS && typeof CS.calqueDesTraces === "function") ? CS.calqueDesTraces() : null;
      }
      calque = ctx.calqueDe ? ctx.calqueDe(uid) : undefined;
    }
    if (calque !== undefined && calque !== null) {
      // 🔒 Une marque illisible ne devient jamais une trace ordinaire : pas de trace du tout.
      if (typeof calque === "string" && calque && typeof K.tombstoneCopie === "function") K.tombstoneCopie(uid, calque);
      return;
    }
    K.tombstone(uid);
  }

  function _tracerDepuis(avant) {
    const K = window.KtaUid;
    if (!K || !avant) return;
    const a = _indexUid(avant), b = _indexUid(_etatCourantPour(avant));
    const ctx = {};
    a.forEach(function(o, uid) { if (!b.has(uid)) _tracer(o, uid, ctx); });
    b.forEach(function(o, uid) { if (!a.has(uid)) K.untombstone(uid); });
  }

  // Après undo / redo : revenir en arrière est une MODIFICATION (décision 9), sinon une synchro garderait la version
  // annulée, plus récente. Réapparu → trace retirée + touch ; disparu → trace ; présent mais différent → touch.
  function _tracerRetour(avantRetour) {
    const K = window.KtaUid;
    if (!K || !avantRetour) return;
    const a = _indexUid(avantRetour), b = _indexUid(_etatCourantPour(avantRetour));
    b.forEach(function(o, uid) {
      if (K.estTransitoire(o)) return;
      const prec = a.get(uid);
      if (!prec) { K.untombstone(uid); K.touch(o); }
      else if (prec.updatedAt !== o.updatedAt) K.touch(o);
    });
    const ctx = {};
    a.forEach(function(o, uid) { if (!b.has(uid)) _tracer(o, uid, ctx); });
  }

  // Après undo / redo : la liaison d'un portail suit le niveau RENDU à son point (lot de niveau, fiche), comme au
  // geste lui-même (InterPlanLinks.onPointLevelChanged : réécrite et annoncée) — sinon l'arrivée par le portail
  // ouvrirait l'étage annulé jusqu'au rechargement du plan. Seuls les points de session portent une liaison.
  function _liaisonsSuivent(avantRetour) {
    const IPL = window.InterPlanLinks, planId = window._currentLoadedPlanId;
    if (!avantRetour || !Array.isArray(avantRetour.editorPoints) || !planId
        || !IPL || typeof IPL.onPointLevelChanged !== "function" || typeof window.getEditorPoints !== "function") return;
    const niv = function(o) { return Number.isInteger(o.level) ? o.level : 0; };
    const avant = new Map();
    avantRetour.editorPoints.forEach(function(o) { if (o && o.uid) avant.set(o.uid, niv(o)); });
    (window.getEditorPoints() || []).forEach(function(o) {
      if (o && o.uid && avant.has(o.uid) && avant.get(o.uid) !== niv(o)) IPL.onPointLevelChanged(planId, o);
    });
  }

  // ── Record / undo / redo ──────────
  // record(label, beforeState?, category?)
  //   beforeState : instantané AVANT la mutation ; omis → état COURANT (record() appelé après la mutation).
  //   category    : "editorPoints"|"roads"|"zones"|"structures"|"mesure" (instantané ciblé) ; absent = tout (hors
  //                 mesure).
  //                 ⚠️ DOIT être la catégorie réellement mutée ET celle passée à captureState() pour beforeState,
  //                 sinon l'undo ne restaure pas la bonne donnée.
  function record(label, beforeState, category) {
    const snap = beforeState || _captureState(category);
    try { _tracerDepuis(snap); } catch(e) { console.warn("[HistoryManager] traces de suppression :", e); }
    // Repli localisé si label absent (history.action.default).
    undoStack.push({ label: String(label || _t("history.action.default")), category: category || null, snapshot: snap, ts: Date.now() });
    if (undoStack.length > MAX_HISTORY) {
      undoStack.shift(); // FIFO sur dépassement
    }
    // Toute nouvelle action efface le redo (nouvelle branche).
    if (redoStack.length > 0) redoStack = [];
    _notify();
  }

  function recordAction(label, mutationFn, category) {
    const before = _captureState(category);
    let result;
    try {
      result = mutationFn();
    } catch(e) {
      // Mutation en erreur : PAS de record (l'undo pointerait sur un état artificiel).
      console.warn("[HistoryManager] mutation échouée, skip record :", e);
      throw e;
    }
    record(label, before, category);
    return result;
  }

  // ⚠️ contrat (décision produit) : les entrées "mesure" n'existent que tant que l'outil 📐 est armé. À sa fermeture
  // (désarmement, autre outil, vue 3D fermée outil armé), interface.js > _initPrecisionCursor appelle purger("mesure") ;
  // ⏪ défait alors directement l'objet qui précédait. Sûr au milieu de la pile : une entrée ne restaure que sa
  // catégorie, celles d'objets ne portent jamais la mesure.
  function purger(category) {
    if (!category) return 0;
    const garder = function(en) { return en.category !== category; };
    const n = undoStack.length + redoStack.length;
    undoStack = undoStack.filter(garder);
    redoStack = redoStack.filter(garder);
    const retirees = n - undoStack.length - redoStack.length;
    if (retirees) _notify();
    return retirees;
  }
  // Filet : une entrée de mesure restée en tête alors que l'outil est fermé (purge pas encore jouée) n'est jamais
  // rejouée.
  function _purgerMesureFermee() {
    if (typeof window.ktaMesureAnnulable === "function" && !window.ktaMesureAnnulable()) purger("mesure");
  }

  function undo() {
    _purgerMesureFermee();
    if (undoStack.length === 0) return false;
    if (typeof window.ktaEditionRefusee === "function" && window.ktaEditionRefusee()) return false;   // 🔒 lecture seule
    const entry = undoStack.pop();
    // Capture ciblée sur la MÊME catégorie que l'entrée (cohérence du redo).
    const currentState = _captureState(entry.category);
    _applyState(entry.snapshot);
    try { _tracerRetour(currentState); } catch(e) { console.warn("[HistoryManager] traces (undo) :", e); }
    try { _liaisonsSuivent(currentState); } catch(e) { console.warn("[HistoryManager] liaisons (undo) :", e); }
    // État COURANT poussé sur redo avec le même label et la même catégorie (« ↩ Annulé : <label> »).
    redoStack.push({ label: entry.label, category: entry.category, snapshot: currentState, ts: Date.now() });
    if (redoStack.length > MAX_HISTORY) redoStack.shift();
    _showToast(_t("history.undone") + entry.label);
    _notify();
    _saveSession();
    return true;
  }

  function redo() {
    _purgerMesureFermee();
    if (redoStack.length === 0) return false;
    if (typeof window.ktaEditionRefusee === "function" && window.ktaEditionRefusee()) return false;   // 🔒 lecture seule
    const entry = redoStack.pop();
    const currentState = _captureState(entry.category);
    _applyState(entry.snapshot);
    try { _tracerRetour(currentState); } catch(e) { console.warn("[HistoryManager] traces (redo) :", e); }
    try { _liaisonsSuivent(currentState); } catch(e) { console.warn("[HistoryManager] liaisons (redo) :", e); }
    undoStack.push({ label: entry.label, category: entry.category, snapshot: currentState, ts: Date.now() });
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    _showToast(_t("history.redone") + entry.label);
    _notify();
    _saveSession();
    return true;
  }

  // ── État / notification ──────────
  function canUndo() { return undoStack.length > 0; }
  function canRedo() { return redoStack.length > 0; }

  function reset() {
    undoStack = [];
    redoStack = [];
    _notify();
  }

  function onChange(cb) {
    if (typeof cb !== "function") return function() {};
    _listeners.push(cb);
    return function() {
      const i = _listeners.indexOf(cb);
      if (i >= 0) _listeners.splice(i, 1);
    };
  }

  function _notify() {
    const state = { canUndo: canUndo(), canRedo: canRedo(), undoSize: undoStack.length, redoSize: redoStack.length };
    _listeners.forEach(function(cb) {
      try { cb(state); } catch(e) { console.warn("[HistoryManager] listener throw :", e); }
    });
  }

  // ── Retour UX + sauvegarde de session ──────────
  function _showToast(msg) {
    if (window.OOMGuard && window.OOMGuard.showToast) {
      try { window.OOMGuard.showToast(msg, "info"); return; } catch(e) {}
    }
    console.log("[HistoryManager] " + msg);
  }

  // Sauvegarde de session après chaque undo/redo (un rechargement juste après ne perd rien).
  function _saveSession() {
    if (window.SessionPersist && typeof window.SessionPersist.save === "function") {
      try { window.SessionPersist.save({ force: true }); } catch(e) { /* silent */ }
    }
  }

  // ── Raccourcis clavier ──────────
  // Ctrl+Z → undo ; Ctrl+Y et Ctrl+Shift+Z → redo ; Cmd sur Mac (e.metaKey).
  // Ignorés dans un input / textarea / contenteditable (l'undo natif du champ doit marcher).
  document.addEventListener("keydown", function(e) {
    const isMod = e.ctrlKey || e.metaKey;
    if (!isMod) return;
    const key = (e.key || "").toLowerCase();
    if (key !== "z" && key !== "y") return;

    const ae = document.activeElement;
    const isInputFocus = ae && (
      ae.tagName === "INPUT" ||
      ae.tagName === "TEXTAREA" ||
      (ae.getAttribute && ae.getAttribute("contenteditable") === "true")
    );
    if (isInputFocus) return;

    if (key === "z" && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      undo();
    } else if (key === "y" || (key === "z" && e.shiftKey)) {
      e.preventDefault();
      e.stopPropagation();
      redo();
    }
  });

  // ── API publique ──────────
  window.HistoryManager = {
    record:       record,
    captureState: _captureState,
    recordAction: recordAction,
    undo:         undo,
    redo:         redo,
    canUndo:      canUndo,
    canRedo:      canRedo,
    reset:        reset,
    purger:       purger,
    onChange:     onChange,
    // Debug / introspection (lecture seule).
    _peek:        function() { return { undo: undoStack.slice(), redo: redoStack.slice() }; }
  };

  console.log("[HistoryManager] Module chargé — Ctrl+Z / Ctrl+Y disponibles.");
})();
