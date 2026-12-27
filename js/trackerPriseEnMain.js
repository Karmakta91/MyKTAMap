/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// trackerPriseEnMain.js — prise en main du tracker : proposée au premier démarrage du suivi sur l'appareil
// (interface.js > _demarrerSuivi), relancée depuis les Réglages du tracker et l'Aide. Panneau posé sur la carte (pile
// des panneaux de podoAssistant.js), la carte reste utilisable ; quatre étapes, chacune avec « Passer » :
//   1. avant de partir : avertissement du tracker, écran allumé, autorisation des capteurs ;
//   2. boussole : cap affiché, calage facultatif (boussoleCalage.js > rendre) ;
//   3. « Je suis ici » : toucher la carte (recalage armé, interface.js > ktaArmerRecalage) ou « Je suis ici » d'un
//      point ; l'étape attend `kta:trackerRecalage` ;
//   4. pas : taille, sensibilité, allure (trackerReglages.js > rendrePas, même stockage), calibrage proposé.
// À la fin (ou tout passé) : le suivi démarre par window.ktaDemarrerSuivi, comme au bouton ▶️.
// Expose : window.KtaTrackerPriseEnMain = { CLE, aProposer(), proposer(directe), lancer(), fermer(), etat() }.
// ⚠️ contrat (décision produit) : la proposition ne vient qu'une fois par appareil ; le choix est gardé dans les deux
//   cas (CLE : "faite" | "directe"), la relance l'écrit aussi. Croix de la proposition : rien n'est gardé.
// 🩸 iOS : requestPermission() est appelé DANS le clic, sans attente devant (étape 1 et bouton de fin).
// ⚠️ contrat : les réglages à l'essai (podoNouveau, podoLongGalerie, podoCadence) ne sont jamais montrés ici.
// Doc : docs/architecture/tracking.md § Prise en main · Checkup : scripts/smoke/checkup-tracker-prise-en-main.js
"use strict";

(function () {
  const CLE = "myktamap_tracker_prise_en_main_v1";
  const ID = "kta-tpm";
  const ID_PROPOSITION = "kta-tpm-proposition";
  const TOTAL = 4;
  const t = function (k, v) { return window.I18n.t(k, v); };
  const esc = function (s) { return window.ktaEsc(s); };
  const ico = function (nom) { return window.ktaIcone(nom); };

  // null au repos ; { etape, capteurs: null | true | false, pose, carteArmee, calibrage } sinon.
  let _e = null;
  let _minuterie = null;
  let _fenProposition = null;

  function _lire() {
    try { return localStorage.getItem(CLE); } catch (e) { return null; }
  }
  function _noter(choix) {
    try { localStorage.setItem(CLE, choix); } catch (e) { /* stockage refusé : la proposition reviendra */ }
  }
  function aProposer() { return !_lire(); }

  function _toast(msg, type) {
    if (window.OOMGuard && typeof window.OOMGuard.showToast === "function") window.OOMGuard.showToast(msg, type);
  }
  function _suiviActif() {
    return typeof window.getTrackingActif === "function" && window.getTrackingActif() === true;
  }

  // ── Proposition au premier démarrage ──────────────────────
  // `directe` : suite du démarrage d'aujourd'hui (avertissement → autorisation → départ), appelée dans le clic.
  function proposer(directe) {
    if (typeof window.ktaFenetre !== "function") { _noter("directe"); directe(); return; }
    const corps =
      '<p class="kta-podo-texte">' + esc(t("tpm.proposition.texte")) + "</p>" +
      '<p class="kta-podo-note" style="margin:0 0 12px;">' + esc(t("tpm.proposition.note")) + "</p>" +
      '<div style="display:flex; flex-direction:column; gap:8px;">' +
        '<button type="button" class="kta-btn kta-btn-primary" data-tpm-choix="faire">' + ico("graduation-cap") +
          " " + esc(t("tpm.proposition.faire")) + "</button>" +
        '<button type="button" class="kta-btn kta-btn-ghost" data-tpm-choix="directe">' + ico("play") + " " +
          esc(t("tpm.proposition.direct")) + "</button>" +
      "</div>";
    const fen = _fenProposition = window.ktaFenetre({ id: ID_PROPOSITION, titre: t("tpm.titre"), icone: "navigation",
      largeur: 400, corps: corps, label: "TrackerPriseEnMain",
      onClose: function () { if (_fenProposition === fen) _fenProposition = null; } });
    fen.delegate(fen.corps, "click", "[data-tpm-choix]", function (ev) {
      const choix = ev.target.closest("[data-tpm-choix]").getAttribute("data-tpm-choix");
      fen.close("code");
      if (choix === "directe") {
        _noter("directe");
        // 🩸 Synchrone : la suite demande la permission dans ce même clic une fois l'avertissement passé.
        directe();
      } else {
        lancer();
      }
    });
  }

  // ── Panneau ──────────────────────
  function _bouton(action, cle, classe, icone, inactif) {
    return '<button type="button" class="kta-btn ' + classe + ' kta-btn-small" data-tpm="' + action + '"' +
      (inactif ? " disabled" : "") + ">" + (icone ? ico(icone) + " " : "") + esc(t(cle)) + "</button>";
  }
  function _para(texte, classe) {
    return '<p class="' + (classe || "kta-podo-texte") + '">' + esc(texte) + "</p>";
  }

  // Points d'avancement : repère visuel seul (l'étape est écrite au-dessus), trop petits pour être des boutons.
  function _points() {
    let html = '<div class="kta-tutorial-progress" aria-hidden="true" style="margin:4px 0 8px;">';
    for (let n = 1; n <= TOTAL; n++) {
      html += '<span class="kta-tutorial-dot' + (n === _e.etape ? " kta-tutorial-dot-active" : "") +
        '" style="cursor:default;"></span>';
    }
    return html + "</div>";
  }

  // Case « garder l'écran allumé » de l'avertissement : seulement si l'appareil sait et qu'elle n'est pas déjà active.
  function _caseEcran() {
    const W = window.WakeLock;
    if (!W || typeof W.isSupported !== "function" || !W.isSupported() || typeof W.isEnabled !== "function" ||
        W.isEnabled()) return "";
    return '<label class="kta-tracker-warn-wake"><input type="checkbox" id="kta-tpm-ecran" checked> <span>' +
      ico("smartphone") + " " + esc(t("ui.trackerWarn.wakeLock")) + "</span></label>";
  }

  function _corps() {
    const e = _e;
    if (e.etape === 1) {
      // Titre de l'avertissement d'aujourd'hui (« module expérimental ») : l'étape en tient lieu, rien n'en est retiré.
      return '<p class="kta-tx-warn" style="margin:0 0 8px; font-weight:700; line-height:1.4;">' +
          esc(t("ui.trackerWarn.title")) + "</p>" +
        _para(t("ui.trackerWarn.permission")) +
        _para(t("ui.trackerWarn.limites"), "kta-podo-texte kta-tracker-warn-note") + _caseEcran() +
        (e.capteurs === true ? _para(t("tpm.e1.accordes"), "kta-podo-texte kta-tx-ok") : "") +
        (e.capteurs === false ? _para(t("tpm.e1.refuses"), "kta-podo-texte kta-tx-warn") : "");
    }
    if (e.etape === 2) return _para(t("tpm.e2.texte")) + '<div id="kta-tpm-boussole"></div>';
    if (e.etape === 3) {
      return _para(t(e.pose ? "tpm.e3.pose" : (e.carteArmee ? "tpm.e3.texte" : "tpm.e3.fiche"))) +
        '<div class="kta-podo-ligne">' + (e.carteArmee
          ? _bouton("fiche", "tpm.e3.btnFiche", "kta-btn-ghost", "map-pin")
          : _bouton("carte", "tpm.e3.btnCarte", "kta-btn-ghost", "map-pin-check")) + "</div>";
    }
    if (e.calibrage) return _para(t("tpm.e4.calibrage"));
    return _para(t("tpm.e4.texte")) + '<div id="kta-tpm-pas"></div>' +
      '<div class="kta-podo-ligne" style="margin-top:8px;">' +
        _bouton("calibrer", "config.steps.calibPas", "kta-btn-ghost", "footprints") + "</div>";
  }

  function _actions() {
    const e = _e;
    if (e.etape === 4 && e.calibrage) return "";
    const precedent = e.etape > 1 ? _bouton("precedent", "tpm.precedent", "kta-btn-ghost") : "";
    const passer = _bouton("passer", "tpm.passer", "kta-btn-ghost");
    let suivant;
    if (e.etape === 1) suivant = _bouton("autoriser", "tpm.e1.autoriser", "kta-btn-primary");
    else if (e.etape === 3) suivant = _bouton("suivant", "tpm.suivant", "kta-btn-primary", null, !e.pose);
    else if (e.etape === 4) {
      suivant = _bouton("finir", _suiviActif() ? "tpm.terminer" : "tpm.demarrer", "kta-btn-primary");
    } else suivant = _bouton("suivant", "tpm.suivant", "kta-btn-primary");
    return '<div class="kta-podo-ligne">' + precedent + passer + suivant + "</div>";
  }

  function _rendre() {
    const boite = document.getElementById(ID);
    if (!boite || !_e) return;
    const titre = t("tpm.e" + _e.etape + ".titre");
    boite.innerHTML =
      '<div class="kta-podo-tete"><span>' + ico("graduation-cap") + " " + esc(t("tpm.titre")) + "</span>" +
        '<button type="button" class="kta-podo-fermer" data-tpm="fermer" aria-label="' + esc(t("tpm.fermer")) +
        '" title="' + esc(t("tpm.fermer")) + '">' + ico("x") + "</button></div>" +
      '<div class="kta-podo-sous-titre">' + esc(t("tpm.etape", { n: _e.etape, total: TOTAL })) + " · " +
        esc(titre) + "</div>" +
      _corps() + _points() + _actions();
    if (_e.etape === 2 && window.KtaBoussoleCalage) {
      window.KtaBoussoleCalage.rendre(document.getElementById("kta-tpm-boussole"), { cap: true, nordDiscret: true });
    }
    if (_e.etape === 4 && !_e.calibrage && window.KtaTrackerReglages) {
      window.KtaTrackerReglages.rendrePas(document.getElementById("kta-tpm-pas"));
    }
  }

  // Recalage au toucher de la carte : armé à l'étape 3, désarmé en la quittant.
  function _armer() {
    if (typeof window.ktaArmerRecalage !== "function") return;
    window.ktaArmerRecalage();
    _e.carteArmee = true;
  }
  function _desarmer() {
    if (window.modeRecalage && typeof window._fermerModeRecalage === "function") {
      try { window._fermerModeRecalage(); } catch (err) { window.modeRecalage = false; }
    } else if (window.modeRecalage) window.modeRecalage = false;
    if (_e) _e.carteArmee = false;
  }

  function _aller(n) {
    if (!_e) return;
    if (_e.etape === 3 && n !== 3) _desarmer();
    _e.etape = Math.max(1, Math.min(TOTAL, n));
    if (_e.etape === 3 && !_e.pose) _armer();
    _rendre();
  }

  // Fin du parcours : le suivi démarre comme au bouton ▶️ (avertissement s'il n'a pas été vu à l'étape 1).
  // 🩸 Appelée dans le clic : ktaDemarrerSuivi demande la permission sans attente devant.
  function _finir() {
    fermer();
    if (!_suiviActif() && typeof window.ktaDemarrerSuivi === "function") window.ktaDemarrerSuivi();
  }

  // Étape 1 : permission dans le clic, écran allumé depuis le même geste (exigé par l'API).
  function _autoriser() {
    const A = window.ktaSuiviAvertissement;
    const ecran = document.getElementById("kta-tpm-ecran");
    if (ecran && ecran.checked && window.WakeLock && typeof window.WakeLock.setEnabled === "function") {
      try { window.WakeLock.setEnabled(true); } catch (err) { console.warn("[PriseEnMain] écran allumé :", err); }
    }
    let perm;
    try { perm = typeof window.requestPermission === "function" ? window.requestPermission() : true; }
    catch (err) { perm = true; }
    if (A) A.noter();
    const e = _e;
    Promise.resolve(perm).then(function (ok) {
      if (_e !== e) return;
      if (A) A.noter(ok !== false);
      e.capteurs = ok !== false;
      if (ok === false) {
        if (A) A.refus();
        _rendre();
        return;
      }
      _aller(2);
    });
  }

  function _calibrer() {
    const P = window.KtaPodoAssistant;
    if (!P || typeof P.calibrerPas !== "function") return;
    _e.calibrage = true;
    P.calibrerPas();
    _rendre();
    clearInterval(_minuterie);
    // Panneau du calibrage fermé (appliqué, gardé ou annulé) : l'étape revient avec les valeurs en service.
    _minuterie = setInterval(function () {
      if (!_e || P.calibrage()) return;
      clearInterval(_minuterie);
      _minuterie = null;
      _e.calibrage = false;
      _rendre();
    }, 400);
  }

  function _clic(ev) {
    const b = ev.target.closest("[data-tpm]");
    if (!b || b.disabled || !_e) return;
    const quoi = b.getAttribute("data-tpm");
    if (quoi === "fermer") fermer();
    else if (quoi === "autoriser") _autoriser();
    else if (quoi === "precedent") _aller(_e.etape - 1);
    else if (quoi === "suivant") _aller(_e.etape + 1);
    else if (quoi === "passer") { if (_e.etape === TOTAL) _finir(); else _aller(_e.etape + 1); }
    else if (quoi === "finir") _finir();
    else if (quoi === "fiche") { _desarmer(); _rendre(); }
    else if (quoi === "carte") { _armer(); _rendre(); }
    else if (quoi === "calibrer") _calibrer();
  }

  function _surRecalage() {
    if (!_e || _e.etape !== 3) return;
    _e.pose = true;
    _e.carteArmee = window.modeRecalage === true;
    _rendre();
  }

  // Ouvre le parcours à l'étape 1, sur la carte (une vue 3D ouverte se ferme). → false sans plan ouvert.
  function lancer() {
    if (!window.map || !window._currentLoadedPlanId) { _toast(t("tpm.sansPlan"), "warn"); return false; }
    _noter("faite");
    if (_fenProposition) _fenProposition.close("code");
    fermer();
    if (window.KtaTrackerReglages && window.KtaTrackerReglages.ouverte()) window.KtaTrackerReglages.fermer();
    if (typeof window.ktaCarteAuPremierPlan === "function") window.ktaCarteAuPremierPlan();
    _e = { etape: 1, capteurs: null, pose: false, carteArmee: false, calibrage: false };
    const boite = document.createElement("div");
    boite.id = ID;
    boite.className = "kta-podo-diag";
    boite.setAttribute("role", "region");
    boite.setAttribute("aria-label", t("tpm.titre"));
    boite.addEventListener("click", _clic);
    const pile = window.KtaPodoAssistant ? window.KtaPodoAssistant.pile() : document.body;
    pile.insertBefore(boite, pile.firstChild);
    _rendre();
    return true;
  }

  // Ferme le panneau sans démarrer le suivi ; un calibrage en cours garde son propre panneau.
  function fermer() {
    clearInterval(_minuterie);
    _minuterie = null;
    if (_e && _e.etape === 3) _desarmer();
    _e = null;
    const boite = document.getElementById(ID);
    if (boite) boite.remove();
  }

  window.addEventListener("kta:trackerRecalage", _surRecalage);
  // Plan quitté : la position posée et les champs ne valent plus pour le plan suivant.
  window.addEventListener("mktm:plan-ferme", fermer);

  window.KtaTrackerPriseEnMain = {
    CLE: CLE,
    aProposer: aProposer,
    proposer: proposer,
    lancer: lancer,
    fermer: fermer,
    // État du parcours (checkup) : null au repos.
    etat: function () {
      return _e ? { etape: _e.etape, capteurs: _e.capteurs, pose: _e.pose, carteArmee: _e.carteArmee,
                    calibrage: _e.calibrage } : null;
    }
  };
})();
