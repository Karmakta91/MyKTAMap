/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// trackerReglages.js — fenêtre « Réglages du tracker » : pas (taille, sensibilité, allure), calibrage, navigation
// intelligente, calage de la boussole, réglages à l'essai, diagnostic des pas (mode développeur). Seule interface
// de ces réglages : la tuile « Réglages » du menu Tracker et la ligne « Réglages du tracker » de ⚙️ Réglages y mènent.
// Expose : window.KtaTrackerReglages = { ouvrir([section | sections]), fermer(), ouverte(), resume(section),
//   valeursParDefaut(), rendrePas(conteneur, opts) } ; en tête, « Refaire la prise en main » (trackerPriseEnMain.js).
// ⚠️ contrat : aucun stockage propre. Les pas sont GLOBAUX (setGlobalPodometre, setGlobalPodoOption), la navigation
//   intelligente est PAR PLAN (setPlanSmartNav), le calage de la boussole est À L'APPAREIL (boussoleCalage.js) ;
//   chaque champ s'enregistre à la modification, bornes de interfaceConfig.js > _CFG_BORNES (window._ktaCfgValider).
// ⚠️ contrat : habillage de la modale Tracker (.kta-tracker-modal-*), au même rang : posée en fin de document, elle
//   passe devant la vue 3D, et les toasts de confirmation restent au-dessus d'elle.
// 🩸 Calibrage et diagnostic posent leur panneau sur la carte : la fenêtre se ferme, et la vue 3D avec elle.
// Garde-fous : check-reglages-immediats.js, check-podometre-global.js · Checkup : scripts/smoke/checkup-tracker-reglages.js
// Doc : docs/architecture/ui.md § Réglages du tracker, docs/architecture/tracking.md (Détection des pas).
"use strict";

(function () {
  const ID = "kta-trk-regl";
  const t = function (k, v) { return window.I18n.t(k, v); };
  const ico = function (nom) { return window.ktaIcone(nom); };
  const esc = function (s) { return window.ktaEsc(s); };

  let _lc = null;

  // Sections dans l'ordre d'affichage ; `dev` : montrée en mode développeur seulement.
  const SECTIONS = [
    { cle: "pas", titreCle: "trkregl.sec.pas", ico: "footprints", portee: "global" },
    { cle: "calibrer", titreCle: "trkregl.sec.calibrer", ico: "ruler", portee: "global" },
    { cle: "navigation", titreCle: "trkregl.sec.navigation", ico: "magnet", portee: "plan" },
    { cle: "boussole", titreCle: "trkregl.sec.boussole", ico: "compass", portee: "appareil" },
    { cle: "essai", titreCle: "config.steps.essaiTitre", ico: "sparkles", portee: "global" },
    { cle: "diag", titreCle: "trkregl.sec.diag", ico: "bug", dev: true }
  ];
  const ESSAIS = ["podoNouveau", "podoLongGalerie", "podoCadence"];

  // ⚠️ contrat (décision produit) : une longueur s'écrit selon la langue (0,70 m en français), comme dans la ligne
  // de la taille proposée et les panneaux de calibrage (podoAssistant.js) ; window.formatDistance écrit toujours un
  // point, il n'est donc pas utilisé dans cette fenêtre.
  function _metres(v, dec) { return window.KtaPodoAssistant.metres(Number(v), dec); }

  // Premier réglage « à l'essai » coché sur l'appareil : un avertissement, une seule fois (décision produit du
  // 04/12/2026) — jamais éprouvé sous terre, regard critique, Mode Développeur et logs pour remonter un souci.
  // Au-dessus de la fenêtre (99999) : sous-modale.
  const CLE_AVERT_ESSAI = "myktamap_essai_avert_v1";
  function _avertirEssai() {
    try { if (localStorage.getItem(CLE_AVERT_ESSAI) === "1") return; } catch (e) { return; }
    if (typeof window.ktaAlerte !== "function") return;
    try { localStorage.setItem(CLE_AVERT_ESSAI, "1"); } catch (e) {}
    window.ktaAlerte(t("trkregl.essai.avert.texte"), { titre: t("trkregl.essai.avert.titre"), zIndex: 100001 });
  }

  function _toast(msg, type) {
    if (window.OOMGuard && typeof window.OOMGuard.showToast === "function") window.OOMGuard.showToast(msg, type || "info");
  }

  // ── Valeur courante dite sur le titre de chaque section ──────────────────────────────────────────

  // Nom d'un cran sans sa mention « (par défaut) » : le titre dit la valeur, pas son origine.
  function _nomCran(famille, crans, cran) {
    if (cran === null) return t("config.steps.perso");
    const c = crans.find(function (x) { return x.id === cran; });
    if (!c) return t("config.steps.perso");
    // Libellé sans sa précision finale entre parenthèses (« Sensible (par défaut) » → « Sensible »), sans regex à
    // retour arrière (Sonar S8786).
    const lib = t("config.steps." + famille + "." + c.id).trim(), i = lib.lastIndexOf("(");
    return i > 0 && lib.endsWith(")") ? lib.slice(0, i).trimEnd() : lib;
  }

  function resume(section) {
    const c = window.APP_CONFIG || {}, P = window.KtaPodometre, A = window.KtaPodoAssistant;
    if (section === "pas") {
      return [_nomCran("sens", P.CRANS_SENSIBILITE, P.cranSensibilite(c.stepThreshold)),
        _nomCran("allure", P.CRANS_ALLURE, P.cranAllure(c.stepCooldown)),
        _metres(c.stepLength)].join(" · ");
    }
    if (section === "calibrer") {
      if (c.podoApprendre === false) return t("trkregl.val.apprendreOff");
      const est = A ? A.appris.etat().est : null;
      return est && est.proposer && !est.planCourantEcarte
        ? t("trkregl.val.proposition", { l: _metres(est.m) }) : t("trkregl.val.apprendreOn");
    }
    if (section === "navigation") {
      if (c.smartNav !== true) return t("trkregl.val.navOff");
      const r = Number.isFinite(c.smartNavRadiusM) ? c.smartNavRadiusM : 6;
      return t("trkregl.val.navOn", { r: _metres(r, 1) });
    }
    if (section === "boussole") return window.KtaBoussoleCalage ? window.KtaBoussoleCalage.resume() : "";
    if (section === "essai") {
      const n = ESSAIS.filter(function (k) { return c[k] === true; }).length;
      return n ? t("trkregl.val.essai", { n: n, total: ESSAIS.length }) : t("trkregl.val.essaiAucun");
    }
    return "";
  }

  function _majResumes() {
    const m = document.getElementById(ID);
    if (!m) return;
    m.querySelectorAll("[data-trk-valeur]").forEach(function (el) {
      el.textContent = resume(el.getAttribute("data-trk-valeur"));
    });
  }

  // ── Gabarit ──────────────────────────────────────────────────────────────────────────────────────

  // Options d'un réglage à crans (sensibilité, allure) : la valeur de chaque option est celle du comptage à seuil
  // fixe (KtaPodometre.CRANS_*), le chiffre n'est pas montré. `cran` null = réglage enregistré loin de tout cran :
  // une option « Personnalisé » le garde tel quel tant qu'on ne choisit pas un cran.
  function _optionsCran(famille, crans, cran, valeur) {
    let html = "";
    if (cran === null) {
      html += '<option value="' + Number(valeur) + '" selected>' + esc(t("config.steps.perso")) + "</option>";
    }
    crans.forEach(function (c) {
      html += '<option value="' + c.ancien + '"' + (c.id === cran ? " selected" : "") + ">" +
        esc(t("config.steps." + famille + "." + c.id)) + "</option>";
    });
    return html;
  }

  function _case(id, coche, cle, cleAide) {
    return '<label class="kta-perf-ultra-row">' +
      '<input type="checkbox" id="' + id + '"' + (coche ? " checked" : "") + ">" +
      '<span class="kta-perf-ultra-text">' +
        '<span class="kta-perf-ultra-label">' + t(cle) + "</span>" +
        (cleAide ? '<span class="kta-perf-ultra-hint">' + t(cleAide) + "</span>" : "") +
      "</span></label>";
  }

  function _avertissement(cle) {
    return '<div class="kta-trk-regl-avert">' + t(cle) + "</div>";
  }

  function _bouton(id, nomIco, cle) {
    return '<button class="kta-btn kta-btn-ghost kta-btn-small" id="' + id + '" type="button">' +
      ico(nomIco) + " " + esc(t(cle)) + "</button>";
  }

  // Champs du pas (taille, sensibilité, allure). `pre` : préfixe des id, "cfg_" dans cette fenêtre ; un autre préfixe
  // (prise en main) évite deux champs du même id quand les deux sont ouverts, la validation garde les id "cfg_".
  function _htmlPas(pre, avecAvert) {
    const c = window.APP_CONFIG, P = window.KtaPodometre;
    return (avecAvert ? _avertissement("config.tracker.expertWarn") : "") +
      '<div class="kta-cfg-grille">' +
        '<label class="kta-cfg-label" for="' + pre + 'stepLength">' + t("config.steps.stepLength") + "</label>" +
        '<input class="kta-cfg-input" id="' + pre + 'stepLength" type="number" inputmode="decimal" step="0.1" min="0"' +
          ' max="1.5" value="' + Number(c.stepLength) + '">' +
        '<label class="kta-cfg-label" for="' + pre + 'stepThreshold">' + t("config.steps.threshold") + "</label>" +
        '<select class="kta-cfg-input" id="' + pre + 'stepThreshold">' +
          _optionsCran("sens", P.CRANS_SENSIBILITE, P.cranSensibilite(c.stepThreshold), c.stepThreshold) +
        "</select>" +
        '<label class="kta-cfg-label" for="' + pre + 'stepCooldown">' + t("config.steps.cooldown") + "</label>" +
        '<select class="kta-cfg-input" id="' + pre + 'stepCooldown">' +
          _optionsCran("allure", P.CRANS_ALLURE, P.cranAllure(c.stepCooldown), c.stepCooldown) +
        "</select>" +
      "</div>" +
      '<div class="kta-cfg-aide-ligne">' + t("config.steps.cransAide") + "</div>";
  }

  function _contenu(cle) {
    const c = window.APP_CONFIG;
    if (cle === "pas") return _htmlPas("cfg_", true);
    if (cle === "calibrer") {
      return '<div class="kta-kmz-pt-actions">' +
          _bouton("cfg_podo_calib_pas", "footprints", "config.steps.calibPas") +
          _bouton("cfg_podo_calib_longueur", "ruler", "config.steps.calibLongueur") +
        "</div>" +
        _case("cfg_podoApprendre", c.podoApprendre !== false, "config.steps.apprendre", "config.steps.apprendreAide") +
        '<div id="cfg_podo_appris"></div>';
    }
    if (cle === "navigation") {
      return _case("cfg_smartNav", c.smartNav === true, "config.smartnav.label") +
        _avertissement("config.smartnav.warn") +
        '<div class="kta-cfg-grille">' +
          '<label class="kta-cfg-label" for="cfg_smartNavRadius">' + t("config.smartnav.radiusLabel") + "</label>" +
          '<input class="kta-cfg-input" id="cfg_smartNavRadius" type="number" inputmode="decimal" step="0.5" min="1"' +
            ' max="50" value="' + (Number.isFinite(c.smartNavRadiusM) ? c.smartNavRadiusM : 6) + '">' +
          '<label class="kta-cfg-label" for="cfg_smartNavHeading">' + t("config.smartnav.headingLabel") + "</label>" +
          '<input class="kta-cfg-input" id="cfg_smartNavHeading" type="number" inputmode="decimal" step="0.05" min="0"' +
            ' max="5" value="' + (Number.isFinite(c.smartNavHeadingWeight) ? c.smartNavHeadingWeight : 0.7) + '">' +
        "</div>";
    }
    // Calage de la boussole : dessiné et tenu à jour par boussoleCalage.js (_brancher).
    if (cle === "boussole") return '<div id="cfg_boussole_calage"></div>';
    if (cle === "essai") {
      return '<div class="kta-cfg-aide-ligne kta-trk-regl-intro">' + t("trkregl.essai.intro") + "</div>" +
        _case("cfg_podoNouveau", c.podoNouveau === true, "config.steps.nouveau", "config.steps.nouveauAide") +
        _case("cfg_podoLongGalerie", c.podoLongGalerie === true, "config.steps.galerie", "config.steps.galerieAide") +
        _case("cfg_podoCadence", c.podoCadence === true, "config.steps.cadence", "config.steps.cadenceAide");
    }
    return '<div class="kta-cfg-aide-ligne kta-trk-regl-intro">' + t("trkregl.diag.intro") + "</div>" +
      '<div class="kta-kmz-pt-actions">' + _bouton("cfg_podo_diag", "bug", "config.steps.diagBtn") + "</div>";
  }

  function _portee(p) {
    if (p === "global") {
      return '<span class="kta-cfg-scope kta-cfg-scope-global">' + ico("globe") + " " + t("config.scope.badgeGlobal") + "</span>";
    }
    if (p === "plan") {
      return '<span class="kta-cfg-scope kta-cfg-scope-plan">' + ico("map") + " " + t("config.scope.badgePlan") + "</span>";
    }
    if (p === "appareil") {
      return '<span class="kta-cfg-scope kta-cfg-scope-mixte">' + ico("smartphone") + " " +
        t("config.scope.badgeAppareil") + "</span>";
    }
    return "";
  }

  function _section(s, ouverte) {
    const idC = ID + "-c-" + s.cle;
    return '<section class="kta-trk-regl-section" data-trk-section="' + s.cle + '">' +
      '<button type="button" class="kta-trk-regl-titre" aria-expanded="' + (ouverte ? "true" : "false") +
        '" aria-controls="' + idC + '">' +
        '<span class="kta-trk-regl-ico" aria-hidden="true">' + ico(s.ico) + "</span>" +
        '<span class="kta-trk-regl-texte">' +
          '<span class="kta-trk-regl-nom">' + esc(t(s.titreCle)) + "</span>" +
          (s.dev ? "" : '<span class="kta-trk-regl-valeur" data-trk-valeur="' + s.cle + '"></span>') +
        "</span>" +
        '<span class="kta-trk-regl-chevron" aria-hidden="true">▾</span>' +
      "</button>" +
      '<div class="kta-trk-regl-contenu" id="' + idC + '"' + (ouverte ? "" : " hidden") + ">" +
        (s.portee ? '<div class="kta-trk-regl-portee">' + _portee(s.portee) + "</div>" : "") +
        _contenu(s.cle) +
      "</div></section>";
  }

  // ── Application immédiate ────────────────────────────────────────────────────────────────────────

  function _rendreAppris() {
    if (window.KtaPodoAssistant) window.KtaPodoAssistant.rendreAppris(document.getElementById("cfg_podo_appris"));
  }
  // Réglage du comptage changé à la main : il gagne sur les trajets déjà mesurés.
  function _oublierAppris() {
    if (window.KtaPodoAssistant) window.KtaPodoAssistant.appris.raz();
    _rendreAppris();
  }
  // Les trois réglages de podomètre partent ENSEMBLE, depuis APP_CONFIG (validés un à un).
  function _appliquerPodometre() {
    // GLOBAL : vaut pour tous les plans (décision produit).
    if (typeof window.setGlobalPodometre !== "function") return;
    window.setGlobalPodometre({
      stepLength:    window.APP_CONFIG.stepLength,
      stepThreshold: window.APP_CONFIG.stepThreshold,
      stepCooldown:  window.APP_CONFIG.stepCooldown
    });
  }

  // Panneau posé sur la carte (calibrage, diagnostic, prise en main) : la fenêtre se ferme, la vue 3D aussi si elle
  // est ouverte. `action` : nom d'une fonction de KtaPodoAssistant, ou fonction.
  function _versLaCarte(action) {
    fermer();
    const V = window.KtaVue3D;
    if (V && typeof V.niveauVue === "function" && V.niveauVue() !== undefined) V.fermer();
    if (typeof action === "function") action();
    else if (window.KtaPodoAssistant) window.KtaPodoAssistant[action]();
  }

  function _brancher(modal) {
    const on = function (id, fn) {
      const el = document.getElementById(id);
      if (el) _lc.on(el, "change", function () { fn(el); });
    };
    const valider = _valider;
    _brancherPas(on);
    // Options du comptage des pas : globales, appliquées au pas suivant.
    [["cfg_podoNouveau", "podoNouveau", "config.steps.nouveau"],
     ["cfg_podoLongGalerie", "podoLongGalerie", "config.steps.galerie"],
     ["cfg_podoCadence", "podoCadence", "config.steps.cadence"],
     ["cfg_podoApprendre", "podoApprendre", "config.steps.apprendre"]].forEach(function (p) {
      on(p[0], function (el) {
        if (typeof window.setGlobalPodoOption === "function") window.setGlobalPodoOption(p[1], !!el.checked);
        // Autre comptage ou autre règle d'avance : les trajets déjà mesurés ne valent plus.
        if (p[1] !== "podoApprendre") _oublierAppris();
        _toast(t(el.checked ? p[2] + "On" : p[2] + "Off"), "success");
        if (el.checked && p[1] !== "podoApprendre") _avertirEssai();
      });
    });
    _rendreAppris();
    if (window.KtaBoussoleCalage) {
      window.KtaBoussoleCalage.rendre(document.getElementById("cfg_boussole_calage"),
        { cap: true, onChange: _majResumes });
    }
    on("cfg_smartNav", function (el) {
      if (typeof window.setPlanSmartNav === "function") window.setPlanSmartNav(null, { smartNav: !!el.checked });
      _toast(t(el.checked ? "config.smartnav.toastOn" : "config.smartnav.toastOff"), "info");
    });
    [["cfg_smartNavRadius", "smartNavRadiusM"], ["cfg_smartNavHeading", "smartNavHeadingWeight"]].forEach(function (p) {
      on(p[0], function (el) {
        const r = valider(p[0], el); if (!r.ok) return;
        const patch = {}; patch[p[1]] = r.v;
        if (typeof window.setPlanSmartNav === "function") window.setPlanSmartNav(null, patch);
      });
    });
    [["cfg_podo_calib_pas", "calibrerPas"], ["cfg_podo_calib_longueur", "calibrerLongueur"],
     ["cfg_podo_diag", "ouvrirDiagnostic"]].forEach(function (p) {
      const b = document.getElementById(p[0]);
      if (b) _lc.on(b, "click", function () { _versLaCarte(p[1]); });
    });
    _lc.on(document.getElementById(ID + "-defaut"), "click", _demanderDefaut);
    // Sections repliables : le titre porte l'état (aria-expanded), le contenu reste dans le document.
    _lc.delegate(modal, "click", ".kta-trk-regl-titre", function (ev) {
      const titre = ev.target.closest(".kta-trk-regl-titre");
      const ouvert = titre.getAttribute("aria-expanded") !== "true";
      titre.setAttribute("aria-expanded", ouvert ? "true" : "false");
      document.getElementById(titre.getAttribute("aria-controls")).hidden = !ouvert;
    });
    // Tout geste peut changer une valeur dite sur un titre (champ, case, « Appliquer » d'une taille proposée) :
    // relue une fois le geste traité.
    const relire = function () { _lc.setTimeout(_majResumes, 0); };
    _lc.on(modal, "change", relire);
    _lc.on(modal, "click", relire);
    _lc.on(document.getElementById(ID + "-pem"), "click", function () {
      _versLaCarte(function () { window.KtaTrackerPriseEnMain.lancer(); });
    });
  }

  // Borne d'un champ (interfaceConfig.js > _CFG_BORNES) : champ marqué rouge hors bornes, rien d'écrit.
  function _valider(id, el) {
    const r = window._ktaCfgValider(id, el.value);
    window._ktaCfgMarquerChamp(el, r.ok, r);
    return r;
  }

  // Taille, sensibilité, allure : un seul câblage, pour cette fenêtre et l'étape des pas de la prise en main.
  // `on(id, fn)` trouve le champ de l'id "cfg_…" chez l'appelant ; `apres` : appelé après chaque écriture.
  function _brancherPas(on, apres) {
    [["cfg_stepLength", "stepLength"], ["cfg_stepThreshold", "stepThreshold"], ["cfg_stepCooldown", "stepCooldown"]].forEach(function (p) {
      on(p[0], function (el) {
        const r = _valider(p[0], el); if (!r.ok) return;
        window.APP_CONFIG[p[1]] = r.v;
        _appliquerPodometre();
        _oublierAppris();
        if (apres) apres();
      });
    });
  }
  // 🏷️ ancre:fin-reglages-tracker

  // Champs du pas posés hors de la fenêtre (prise en main) : même gabarit, même câblage, même stockage. Les écouteurs
  // vivent sur les champs, ils partent avec eux. `opts.onChange` : après chaque réglage enregistré.
  function rendrePas(conteneur, opts) {
    if (!conteneur || !window.APP_CONFIG || !window.KtaPodometre) return;
    const pre = "kta-tpm-";
    conteneur.innerHTML = _htmlPas(pre, false);
    _brancherPas(function (id, fn) {
      const el = conteneur.querySelector("#" + pre + id.slice(4));
      if (el) el.addEventListener("change", function () { fn(el); });
    }, opts && opts.onChange);
  }

  // ── Valeurs par défaut ───────────────────────────────────────────────────────────────────────────

  // ⚠️ contrat (décision produit) : remet ce que la fenêtre montre, rien d'autre. Pas (taille, sensibilité, allure),
  // proposition de taille de pas et réglages à l'essai : usine de l'app, pour tous les plans, et trajets mesurés
  // oubliés. Navigation intelligente : usine, pour CE plan. Ni le départ du tracker, ni l'échelle, ni le Nord, ni le
  // calage de la boussole (correction d'un capteur, il a son propre « Remettre à zéro »).
  function valeursParDefaut() {
    const D = window.DEFAULT_CONFIG || {};
    if (typeof window.setGlobalPodometre === "function") {
      window.setGlobalPodometre({ stepLength: null, stepThreshold: null, stepCooldown: null });
    }
    if (typeof window.setGlobalPodoOption === "function") {
      Object.keys(window.KTA_PODO_OPTIONS || {}).forEach(function (k) { window.setGlobalPodoOption(k, null); });
    }
    if (window.KtaPodoAssistant) window.KtaPodoAssistant.appris.raz();
    if (typeof window.setPlanSmartNav === "function") {
      window.setPlanSmartNav(null, { smartNav: D.smartNav === true, smartNavRadiusM: D.smartNavRadiusM,
        smartNavHeadingWeight: D.smartNavHeadingWeight });
    }
  }

  function _demanderDefaut() {
    if (typeof window.ktaConfirm !== "function") return;   // sans confirmation, pas de remise à zéro
    const D = window.DEFAULT_CONFIG || {}, U = window.KTA_TRACKING_USINE || {};
    window.ktaConfirm(t("trkregl.reset.confirm", { l: _metres(U.stepLength), r: _metres(D.smartNavRadiusM, 0) }), {
      titre: t("trkregl.reset.titre"),
      okLabel: t("trkregl.reset.btn")
    }).then(function (ok) {
      if (!ok || !ouverte()) return;
      valeursParDefaut();
      // Champs et titres relus d'un coup : la fenêtre est redessinée, ses sections dépliées le restent.
      const m = document.getElementById(ID);
      ouvrir(Array.prototype.map.call(m.querySelectorAll('.kta-trk-regl-titre[aria-expanded="true"]'), function (b) {
        return b.parentNode.getAttribute("data-trk-section");
      }));
      _toast(t("trkregl.reset.fait"), "success");
    });
  }

  // ── Ouverture, fermeture ─────────────────────────────────────────────────────────────────────────

  function ouverte() { return !!document.getElementById(ID); }

  function fermer() {
    if (_lc) { _lc.close(); _lc = null; }
    const m = document.getElementById(ID);
    if (m) m.remove();
  }

  // `section` (facultatif) : clé, ou liste de clés, des sections ouvertes d'emblée ; sans elle, toutes sont repliées
  // et chaque titre dit sa valeur.
  function ouvrir(section) {
    const depliees = [].concat(section || []);
    fermer();
    if (!window.APP_CONFIG || !window.KtaPodometre) return false;
    const dev = window.APP_CONFIG.debugMode === true;
    const modal = document.createElement("div");
    // ⚠️ id écrit en clair : lu par l'aide contextuelle (interfaceDocs.js > AIDE_PAR_MODALE) et son garde-fou.
    modal.id = "kta-trk-regl";
    modal.className = "kta-tracker-modal-overlay kta-trk-regl";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", ID + "-titre");
    modal.innerHTML =
      '<div class="kta-tracker-modal-box kta-trk-regl-boite">' +
        '<div class="kta-tracker-modal-header">' +
          '<div class="kta-tracker-modal-title"><span>' + window.ktaIcone("settings") + "</span>" +
            '<span id="' + ID + '-titre">' + esc(t("trkregl.titre")) + "</span></div>" +
          '<button type="button" class="kta-tracker-modal-close" id="' + ID + '-fermer" title="' +
            esc(t("ui.btn.close")) + '" aria-label="' + esc(t("ui.btn.close")) + '">✕</button>' +
        "</div>" +
        '<div class="kta-tracker-modal-body kta-trk-regl-corps">' +
          (window.KtaTrackerPriseEnMain
            ? '<div class="kta-trk-regl-tete"><button class="kta-btn kta-btn-ghost kta-btn-small" id="' + ID +
                '-pem" type="button">' + window.ktaIcone("graduation-cap") + " " + esc(t("tpm.relancer")) +
                "</button></div>" : "") +
          SECTIONS.filter(function (s) { return !s.dev || dev; })
            .map(function (s) { return _section(s, depliees.indexOf(s.cle) >= 0); }).join("") +
          '<div class="kta-trk-regl-pied">' +
            '<button class="kta-btn kta-btn-ghost kta-btn-small" id="' + ID + '-defaut" type="button">' +
              window.ktaIcone("rotate-ccw") + " " + esc(t("trkregl.reset.btn")) + "</button>" +
          "</div>" +
        "</div>" +
      "</div>";
    document.body.appendChild(modal);
    _lc = window.ModalLifecycle.attach(modal, { label: "TrackerReglages" });
    _lc.on(document.getElementById(ID + "-fermer"), "click", fermer);
    _lc.bindBackdropClick(fermer);
    // 🩸 En capture et arrêté : sinon le même Échap ferme aussi ce qui est dessous (outil armé, fiche).
    _lc.on(document, "keydown", function (ev) {
      if (ev.key !== "Escape") return;
      // Fenêtre retirée du document sans passer par fermer() (changement de plan) : l'écouteur part avec elle.
      if (!modal.isConnected) { fermer(); return; }
      // Une fenêtre ouverte par-dessus (liste des mesures) garde son Échap ; un toast ne compte pas (il laisse
      // passer les touchers, elementFromPoint l'ignore).
      const dessus = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
      if (dessus && !modal.contains(dessus)) return;
      ev.stopPropagation(); ev.preventDefault();
      fermer();
    }, true);
    _brancher(modal);
    _majResumes();
    const premier = modal.querySelector(".kta-trk-regl-titre");
    if (premier) { try { premier.focus(); } catch (e) { /* focus refusé : sans effet */ } }
    return true;
  }

  window.KtaTrackerReglages = { ouvrir: ouvrir, fermer: fermer, ouverte: ouverte, resume: resume,
    valeursParDefaut: valeursParDefaut, rendrePas: rendrePas };
})();
