/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// podoAssistant.js — outils autour du comptage des pas (le calcul vit dans js/ktaPodometre.js) :
//   · panneau « Diagnostic des pas » : compteurs du comptage en cours (fréquence du capteur, cadence, seuil,
//     candidats, rejets), ouvert depuis ⚙️ Réglages › Détection des pas en mode debug ;
//   · enregistreur de traces de capteurs : accélérations et rotations horodatées, repères posés à la main, nombre
//     de pas réels saisi à la fin, fichier JSON enregistré par window.ktaEnregistrerFichier.
// Expose : window.KtaPodoAssistant = { ouvrirDiagnostic, fermerDiagnostic, enregistrement }.
// ⚠️ contrat : une trace ne contient NI position, NI cap, NI identifiant ou nom de plan (format : KtaPodometre.TRACE,
//   docs/ETUDE_PRECISION_TRACKER_SEANCE.md). Elle reste en mémoire jusqu'à l'export, jamais dans le stockage de l'appareil.
// 🩸 L'export part du clic lui-même : une attente avant ktaEnregistrerFichier perd l'activation sur iPhone.
// 🩸 L'enregistreur a son propre écouteur et son propre compteur : il marche suivi arrêté, et ne déplace jamais le
//   tracker.
// Doc : docs/architecture/tracking.md (Détection des pas) · Checkup : scripts/smoke/checkup-podometre.js
"use strict";

(function () {
  const t = function (k, v) { return window.I18n.t(k, v); };
  const ID = "kta-podo-diag";
  const PORTAGES = ["main", "poche", "sac"];
  const ALLURES = ["prudente", "normale", "soutenue"];

  let _minuterie = null;
  // Enregistrement : null au repos ; { etat: "actif" | "fini", … } sinon.
  let _enr = null;

  function _toast(msg, type) {
    if (window.OOMGuard && typeof window.OOMGuard.showToast === "function") window.OOMGuard.showToast(msg, type);
  }

  // Détecteur de l'enregistreur : le comptage en service, avec les réglages de l'appareil.
  function _nouveauDetecteur() {
    const c = window.APP_CONFIG || {}, K = window.KtaPodometre;
    const pics = c.podoNouveau === true;
    return {
      comptage: pics ? "pics" : "ancien",
      reglages: { seuil: c.stepThreshold, delaiMs: c.stepCooldown },
      det: pics ? K.creer(K.reglagesPics(c.stepThreshold, c.stepCooldown))
                : K.creerAncien({ seuil: c.stepThreshold, delaiMs: c.stepCooldown })
    };
  }

  // ── Enregistreur ──────────────────────
  function _surMouvement(event) {
    const e = _enr;
    if (!e || e.etat !== "actif") return;
    const acc = event.accelerationIncludingGravity;
    // Appareil sans accéléromètre : le navigateur envoie un événement vide, qui n'est pas une mesure.
    if (!acc || acc.x === null || acc.x === undefined) return;
    const T = window.KtaPodometre.TRACE;
    const ts = Number.isFinite(event.timeStamp) ? event.timeStamp : performance.now();
    if (e.t0 === null) { e.t0 = ts; e.tPrec = ts; }
    if (ts - e.t0 > T.dureeMaxMs) { _arreter(true); return; }
    const ligne = [Math.round((ts - e.tPrec) * 10) / 10, Math.round((acc.x || 0) * T.parMs2),
                   Math.round((acc.y || 0) * T.parMs2), Math.round((acc.z || 0) * T.parMs2)];
    const rot = event.rotationRate;
    if (rot && rot.alpha !== null && rot.alpha !== undefined) {
      ligne.push(Math.round((rot.alpha || 0) * T.parDegS), Math.round((rot.beta || 0) * T.parDegS),
                 Math.round((rot.gamma || 0) * T.parDegS));
    }
    e.ech.push(ligne);
    e.tPrec = ts;
    const n = e.det.echantillon(ts, acc.x || 0, acc.y || 0, acc.z || 0, ts);
    for (let i = 0; i < n; i++) e.pasApp.push(Math.round(ts - e.t0));
  }

  function _demarrer(portage, allure) {
    const d = _nouveauDetecteur();
    _enr = { etat: "actif", debut: new Date().toISOString(), portage: portage, allure: allure, t0: null, tPrec: 0,
             ech: [], reperes: [], pasApp: [], det: d.det, comptage: d.comptage, reglages: d.reglages,
             plein: false };
    window.addEventListener("devicemotion", _surMouvement);
    _rendre();
  }

  // Permission des capteurs (geste), puis départ. Sans capteur : on le dit, rien ne démarre.
  function _lancer(portage, allure) {
    const perm = (typeof window.requestPermission === "function") ? window.requestPermission() : Promise.resolve(true);
    Promise.resolve(perm).then(function (ok) {
      if (ok === false) { _toast(t("podo.diag.capteursRefuses"), "warn"); return; }
      _demarrer(portage, allure);
    });
  }

  function _arreter(plein) {
    if (!_enr || _enr.etat !== "actif") return;
    window.removeEventListener("devicemotion", _surMouvement);
    _enr.etat = "fini";
    _enr.plein = plein === true;
    if (_enr.plein) _toast(t("podo.diag.plein"), "warn");
    _rendre();
  }

  function _repere() {
    const e = _enr;
    if (!e || e.etat !== "actif" || e.t0 === null) return;
    e.reperes.push([Math.round(e.tPrec - e.t0), String((e.reperes.length + 1) * 10)]);
    if (window.kta_vibrate) window.kta_vibrate.light();
    _rafraichir();
  }

  // Trace au format de l'étude : capteurs, repères, pas comptés, réglages. Aucune position, aucun plan.
  function _trace(pasReels) {
    const e = _enr;
    const duree = e.ech.reduce(function (s, l) { return s + l[0]; }, 0);
    return {
      v: window.KtaPodometre.TRACE.version,
      navigateur: navigator.userAgent,
      debut: e.debut,
      portage: e.portage,
      allure: e.allure,
      pasReels: pasReels,
      hzMoyen: duree > 0 ? Math.round((e.ech.length - 1) * 10000 / duree) / 10 : 0,
      comptage: e.comptage,
      reglages: e.reglages,
      diagnostic: e.det.etat(),
      ech: e.ech,
      reperes: e.reperes,
      pasApp: e.pasApp
    };
  }

  function _exporter() {
    const e = _enr;
    if (!e || e.etat !== "fini" || !e.ech.length) return;
    const champ = document.getElementById("kta-podo-pas-reels");
    const pasReels = champ ? parseInt(champ.value, 10) : NaN;
    if (!Number.isFinite(pasReels) || pasReels < 0) { _toast(t("podo.diag.pasReelsManque"), "warn"); return; }
    const nom = "kta-capteurs-" + e.debut.slice(0, 16).replace(/[-:]/g, "").replace("T", "-") + "-" + e.portage +
      "-" + e.allure + ".json";
    const blob = new Blob([JSON.stringify(_trace(pasReels))], { type: "application/json" });
    window.ktaEnregistrerFichier(blob, nom, function () { _toast(t("podo.diag.exporte"), "success"); });
  }

  function _jeter() {
    if (_enr && _enr.etat === "actif") window.removeEventListener("devicemotion", _surMouvement);
    _enr = null;
    _rendre();
  }

  // ── Panneau ──────────────────────
  function _nombre(v, dec) {
    return Number.isFinite(v) ? v.toLocaleString(window.ktaLocale ? window.ktaLocale() : "fr-FR",
      { minimumFractionDigits: dec, maximumFractionDigits: dec }) : "–";
  }

  function _options(liste, prefixe, choisi) {
    return liste.map(function (v) {
      return '<option value="' + v + '"' + (v === choisi ? " selected" : "") + ">" +
        window.ktaEsc(t(prefixe + v)) + "</option>";
    }).join("");
  }

  function _rendre() {
    const boite = document.getElementById(ID);
    if (!boite) return;
    const e = _enr;
    let enr;
    if (!e) {
      enr = '<div class="kta-podo-ligne"><select id="kta-podo-portage" class="kta-cfg-input" aria-label="' +
          window.ktaEsc(t("podo.diag.portage")) + '">' + _options(PORTAGES, "podo.diag.portage.", "main") +
          '</select><select id="kta-podo-allure" class="kta-cfg-input" aria-label="' +
          window.ktaEsc(t("podo.diag.allure")) + '">' + _options(ALLURES, "podo.diag.allure.", "normale") +
          "</select></div>" +
        '<div class="kta-podo-ligne"><button type="button" class="kta-btn kta-btn-primary kta-btn-small"' +
          ' data-podo="demarrer">' + window.ktaIcone("circle-dot") + " " + window.ktaEsc(t("podo.diag.enregistrer")) +
          "</button></div>";
    } else if (e.etat === "actif") {
      enr = '<div class="kta-podo-etat" id="kta-podo-enr-etat"></div>' +
        '<div class="kta-podo-ligne"><button type="button" class="kta-btn kta-btn-secondary kta-btn-small"' +
          ' data-podo="repere">' + window.ktaIcone("flag") + " " + window.ktaEsc(t("podo.diag.repere")) + "</button>" +
          '<button type="button" class="kta-btn kta-btn-primary kta-btn-small" data-podo="arreter">' +
          window.ktaIcone("square") + " " + window.ktaEsc(t("podo.diag.arreter")) + "</button></div>";
    } else {
      enr = '<div class="kta-podo-etat" id="kta-podo-enr-etat"></div>' +
        '<label class="kta-podo-ligne"><span>' + window.ktaEsc(t("podo.diag.pasReels")) + "</span>" +
          '<input id="kta-podo-pas-reels" class="kta-cfg-input" type="number" inputmode="numeric" min="0"' +
          ' max="100000"></label>' +
        '<div class="kta-podo-ligne"><button type="button" class="kta-btn kta-btn-ghost kta-btn-small"' +
          ' data-podo="jeter">' + window.ktaIcone("trash-2") + " " + window.ktaEsc(t("podo.diag.jeter")) + "</button>" +
          '<button type="button" class="kta-btn kta-btn-primary kta-btn-small" data-podo="exporter">' +
          window.ktaIcone("save") + " " + window.ktaEsc(t("podo.diag.exporter")) + "</button></div>";
    }
    boite.innerHTML =
      '<div class="kta-podo-tete"><span>' + window.ktaIcone("footprints") + " " +
        window.ktaEsc(t("podo.diag.titre")) + '</span><button type="button" class="kta-podo-fermer"' +
        ' data-podo="fermer" aria-label="' + window.ktaEsc(t("podo.diag.fermer")) + '">' + window.ktaIcone("x") +
        "</button></div>" +
      '<dl class="kta-podo-valeurs" id="kta-podo-valeurs"></dl>' +
      '<div class="kta-podo-enr"><div class="kta-podo-sous-titre">' + window.ktaEsc(t("podo.diag.enrTitre")) +
        "</div>" + enr + '<div class="kta-podo-note">' + window.ktaEsc(t("podo.diag.note")) + "</div></div>";
    _rafraichir();
  }

  function _ligneValeur(cle, valeur) {
    return "<dt>" + window.ktaEsc(t(cle)) + "</dt><dd>" + window.ktaEsc(valeur) + "</dd>";
  }

  function _rafraichir() {
    const zone = document.getElementById("kta-podo-valeurs");
    if (!zone) return;
    // Suivi en cours : le comptage du tracker ; sinon celui de l'enregistrement, s'il y en a un.
    const suivi = typeof window.getTrackingActif === "function" && window.getTrackingActif();
    let e = (suivi && typeof window.ktaPodoEtat === "function") ? window.ktaPodoEtat() : null;
    if (!e && _enr) e = _enr.det.etat();
    if (!e) {
      zone.innerHTML = '<dd class="kta-podo-vide">' + window.ktaEsc(t("podo.diag.aucun")) + "</dd>";
    } else {
      const rejets = Object.keys(e.rejets || {}).map(function (k) {
        return t("podo.diag.rejet." + k) + " " + e.rejets[k];
      }).join(" · ");
      zone.innerHTML =
        _ligneValeur("podo.diag.comptage", t("podo.diag.comptage." + e.algo)) +
        _ligneValeur("podo.diag.hz", _nombre(e.hz, 0) + " Hz") +
        _ligneValeur("podo.diag.cadence", e.cadence ? _nombre(e.cadence, 1) : "–") +
        _ligneValeur("podo.diag.seuil", _nombre(e.seuil, 1)) +
        _ligneValeur("podo.diag.repos", _nombre(e.repos, 2) + " · " + _nombre(e.normeMax, 1)) +
        _ligneValeur("podo.diag.pas", String(e.pas)) +
        _ligneValeur("podo.diag.candidats", String(e.candidats)) +
        _ligneValeur("podo.diag.rejets", rejets || "–");
    }
    const etat = document.getElementById("kta-podo-enr-etat");
    if (etat && _enr) {
      const duree = _enr.t0 === null ? 0 : Math.round((_enr.tPrec - _enr.t0) / 1000);
      etat.textContent = t(_enr.etat === "actif" ? "podo.diag.enCours" : "podo.diag.fini", {
        s: duree, n: _enr.ech.length, pas: _enr.pasApp.length, reperes: _enr.reperes.length });
    }
  }

  function _clic(ev) {
    const b = ev.target.closest("[data-podo]");
    if (!b) return;
    const quoi = b.getAttribute("data-podo");
    if (quoi === "fermer") fermerDiagnostic();
    else if (quoi === "demarrer") {
      _lancer((document.getElementById("kta-podo-portage") || {}).value || "main",
              (document.getElementById("kta-podo-allure") || {}).value || "normale");
    } else if (quoi === "arreter") _arreter(false);
    else if (quoi === "repere") _repere();
    else if (quoi === "exporter") _exporter();
    else if (quoi === "jeter") _jeter();
  }

  function ouvrirDiagnostic() {
    if (document.getElementById(ID)) return;
    const boite = document.createElement("div");
    boite.id = ID;
    boite.className = "kta-podo-diag";
    boite.setAttribute("role", "region");
    boite.setAttribute("aria-label", t("podo.diag.titre"));
    boite.addEventListener("click", _clic);
    document.body.appendChild(boite);
    _rendre();
    _minuterie = setInterval(_rafraichir, 500);
  }

  // Fermer le panneau n'arrête pas un enregistrement en cours : il se retrouve en le rouvrant.
  function fermerDiagnostic() {
    clearInterval(_minuterie);
    _minuterie = null;
    const boite = document.getElementById(ID);
    if (boite) boite.remove();
  }

  window.KtaPodoAssistant = {
    ouvrirDiagnostic: ouvrirDiagnostic,
    fermerDiagnostic: fermerDiagnostic,
    // État de l'enregistrement en cours (checkup) : null au repos.
    enregistrement: function () {
      return _enr ? { etat: _enr.etat, echantillons: _enr.ech.length, pas: _enr.pasApp.length,
                      reperes: _enr.reperes.length } : null;
    }
  };
})();
