/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// podoAssistant.js — outils autour du comptage des pas (le calcul vit dans js/ktaPodometre.js) :
//   · panneau « Diagnostic des pas » : compteurs du comptage en cours (fréquence du capteur, cadence, seuil,
//     candidats, rejets), ouvert depuis Réglages du tracker › Diagnostic en mode debug ;
//   · enregistreur de traces de capteurs : accélérations et rotations horodatées, repères posés à la main, nombre
//     de pas réels saisi à la fin, fichier JSON enregistré par window.ktaEnregistrerFichier.
//   · calibrage guidé : « marche 20 pas » (sensibilité) et « d'un point à un autre » (taille du pas) ;
//   · longueur de pas proposée d'après les trajets entre deux « Je suis ici » (jamais appliquée sans accord).
// Expose : window.KtaPodoAssistant = { ouvrirDiagnostic, fermerDiagnostic, enregistrement, calibrerPas,
//   calibrerLongueur, annulerCalibrage, calibrage, rendreAppris, metres, appris, pile }.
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

  // Les panneaux s'empilent en bas à gauche de la carte, hors du conteneur de carte (ils ne tournent pas) ; la prise
  // en main du tracker (trackerPriseEnMain.js) pose le sien dans la même pile.
  function _pile() {
    let pile = document.getElementById("kta-podo-pile");
    if (!pile) {
      pile = document.createElement("div");
      pile.id = "kta-podo-pile";
      pile.className = "kta-podo-pile";
      document.body.appendChild(pile);
    }
    return pile;
  }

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
    const ts = event.timeStamp > 0 ? event.timeStamp : performance.now();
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
    const pasReels = champ ? Number.parseInt(champ.value, 10) : Number.NaN;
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
    _pile().appendChild(boite);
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

  // ── Calibrage ──────────────────────
  // Deux gestes, ouverts depuis Réglages du tracker › Calibrer, dans un panneau posé sur la carte :
  //   « Marche 20 pas » → sensibilité (et allure) : la marche est enregistrée en mémoire puis rejouée à chaque cran
  //     (KtaPodometre.conseillerCrans) ; rien n'est gardé après le résultat ;
  //   « D'un point à un autre » → taille du pas : distance sur le réseau entre deux « Je suis ici », divisée par les
  //     pas comptés entre les deux (événement kta:trackerRecalage de tracking.js).
  // ⚠️ contrat : rien ne change sans le bouton « Appliquer ».
  const ID_CAL = "kta-podo-calib";
  const DUREE_MAX_PAS_MS = 2 * 60 * 1000;
  let _cal = null;
  let _minuterieCal = null;

  function _libelleCran(sens, allure) {
    return t("config.steps.sens." + sens) + " · " + t("config.steps.allure." + allure);
  }
  function _metres(v) { return _nombre(v, 2) + " m"; }

  // Tracés du plan ouvert (session et calques), sans l'itinéraire calculé ni un aperçu.
  function _traces() {
    const lire = function (f) {
      try { return (typeof window[f] === "function" && window[f]()) || []; } catch (e) { return []; }
    };
    return lire("getRoads").concat(lire("getAllEmbeddedRoads")).filter(function (r) {
      return r && r.type !== "itinerary" && !r._preview && Array.isArray(r.points);
    });
  }

  // Distance entre deux positions du plan : le long du réseau de tracés quand il les relie, sinon à vol d'oiseau.
  // → { m, src: "reseau" | "vol" }. 🩸 Le calcul de chemin reconstruit son graphe : jamais dans le geste d'un
  // recalage (l'appelant le diffère), et pas au-delà de RESEAU_MAX_POINTS sommets.
  const RESEAU_MAX_POINTS = 20000;
  function _distance(de, a) {
    const echelle = Number(window.APP_CONFIG && window.APP_CONFIG.scale);
    const sc = echelle > 0 ? echelle : 1;
    const vol = { m: Math.hypot(a.x - de.x, a.y - de.y) / sc, src: "vol" };
    const P = window.Pathfinder;
    if (!P || typeof P.computeRouteOnRoads !== "function") return vol;
    const roads = _traces();
    const points = roads.reduce(function (s, r) { return s + r.points.length; }, 0);
    if (!roads.length || points > RESEAU_MAX_POINTS) return vol;
    try {
      const res = P.computeRouteOnRoads([{ x: de.x, y: de.y }, { x: a.x, y: a.y }], roads, {});
      const m = res && Number.isFinite(res.totalDistance) ? res.totalDistance / sc : 0;
      // Chemin démesuré devant la ligne droite : galerie mal reliée, la mesure ne vaut rien.
      if (m > 0 && m <= vol.m * 30 + 1) return { m: m, src: "reseau" };
    } catch (e) { /* hors réseau ou sans chemin : vol d'oiseau */ }
    return vol;
  }

  function _finCalibrage() {
    if (_cal && _cal.type === "pas") window.removeEventListener("devicemotion", _calMouvement);
    _cal = null;
    clearInterval(_minuterieCal);
    _minuterieCal = null;
    const boite = document.getElementById(ID_CAL);
    if (boite) boite.remove();
  }

  function _ouvrirCalibrage(cal) {
    _finCalibrage();
    _cal = cal;
    const boite = document.createElement("div");
    boite.id = ID_CAL;
    boite.className = "kta-podo-diag";
    boite.setAttribute("role", "region");
    boite.setAttribute("aria-label", t("podo.cal.titre"));
    boite.addEventListener("click", _calClic);
    _pile().appendChild(boite);
    _calRendre();
    _minuterieCal = setInterval(_calRafraichir, 500);
  }

  // « Marche 20 pas » : échantillons gardés en mémoire le temps du geste.
  function _calMouvement(event) {
    const c = _cal;
    if (!c || c.type !== "pas" || c.etape !== "marche") return;
    const acc = event.accelerationIncludingGravity;
    if (!acc || acc.x === null || acc.x === undefined) return;
    const ts = event.timeStamp > 0 ? event.timeStamp : performance.now();
    if (c.t0 === null) c.t0 = ts;
    if (ts - c.t0 > DUREE_MAX_PAS_MS) { _calFiniDeMarcher(); return; }
    c.ech.push({ t: ts, ax: acc.x || 0, ay: acc.y || 0, az: acc.z || 0 });
    c.vus += c.det.echantillon(ts, acc.x || 0, acc.y || 0, acc.z || 0, ts);
  }

  function _calDemarrerPas() {
    const perm = (typeof window.requestPermission === "function") ? window.requestPermission() : Promise.resolve(true);
    Promise.resolve(perm).then(function (ok) {
      if (!_cal || _cal.type !== "pas") return;
      if (ok === false) { _toast(t("podo.diag.capteursRefuses"), "warn"); return; }
      const d = _nouveauDetecteur();
      _cal.etape = "marche"; _cal.ech = []; _cal.t0 = null; _cal.vus = 0; _cal.det = d.det;
      window.addEventListener("devicemotion", _calMouvement);
      _calRendre();
    });
  }

  function _calFiniDeMarcher() {
    if (!_cal || _cal.type !== "pas" || _cal.etape !== "marche") return;
    window.removeEventListener("devicemotion", _calMouvement);
    _cal.etape = "saisie";
    _calRendre();
  }

  function _calResultatPas() {
    const c = _cal, K = window.KtaPodometre, conf = window.APP_CONFIG || {};
    const champ = document.getElementById("kta-podo-cal-pas");
    const reels = champ ? Number.parseInt(champ.value, 10) : Number.NaN;
    if (!(reels >= K.CALIBRAGE.pasMin) || reels > K.CALIBRAGE.pasMax) {
      _toast(t("podo.cal.pasBornes", { min: K.CALIBRAGE.pasMin, max: K.CALIBRAGE.pasMax }), "warn");
      return;
    }
    c.reels = reels;
    c.resultat = K.conseillerCrans(c.ech, reels, { pics: conf.podoNouveau === true, seuil: conf.stepThreshold,
                                                   delaiMs: conf.stepCooldown });
    c.ech = [];   // la marche enregistrée ne sert plus
    c.etape = "resultat";
    _calRendre();
  }

  // Le conseil change-t-il quelque chose au réglage en service ?
  function _conseilChange(r) {
    const conf = window.APP_CONFIG || {};
    return !!r.conseil && (r.conseil.seuil !== conf.stepThreshold || r.conseil.delaiMs !== conf.stepCooldown);
  }

  function _calAppliquerPas() {
    const r = _cal && _cal.resultat;
    if (!r || !r.conseil) return;
    if (_conseilChange(r)) {
      window.setGlobalPodometre({ stepThreshold: r.conseil.seuil, stepCooldown: r.conseil.delaiMs });
      _apprisRaz();   // autre sensibilité = autre comptage : les mesures de longueur ne valent plus
      _toast(t("podo.cal.applique", { cran: _libelleCran(r.conseil.sens, r.conseil.allure) }), "success");
    }
    if (r.fiable && r.cadence > 0 && typeof window.setGlobalPodoCadenceRef === "function") {
      window.setGlobalPodoCadenceRef(r.cadence);
    }
    _finCalibrage();
  }

  // « D'un point à un autre » : chaque « Je suis ici » passe ici.
  function _calSurRecalage(ev) {
    const c = _cal, d = ev.detail || {};
    if (!c || c.type !== "longueur" || c.etape === "resultat" || c.etape === "calcul") return;
    if (d.source !== "point" || d.teleport) { c.etape = "depart"; c.note = "perdu"; _calRendre(); return; }
    const tr = d.troncon;
    if (c.etape === "depart" || !tr) { c.etape = "marche"; c.note = null; _calRendre(); return; }
    const K = window.KtaPodometre;
    if (!tr.propre) { c.etape = "marche"; c.note = "motif." + tr.motif; _calRendre(); return; }
    c.etape = "calcul";
    _calRendre();
    // Hors du geste : le recalage lance déjà la replanification de l'itinéraire.
    setTimeout(function () {
      if (_cal !== c) return;
      const dist = _distance(tr.de, tr.a);
      const mesure = K.mesurerLongueur(dist.m, tr.pas, K.CALIBRAGE);
      c.mesure = { distanceM: dist.m, src: dist.src, pas: tr.pas, m: mesure.m, ok: mesure.ok, raison: mesure.raison };
      if (mesure.ok) c.etape = "resultat";
      else { c.etape = "marche"; c.note = "refus." + mesure.raison; }
      _calRendre();
    }, 60);
  }

  function _calAppliquerLongueur() {
    const m = _cal && _cal.mesure;
    if (!m || !m.ok) return;
    const L = Math.round(m.m * 100) / 100;
    if (window.setGlobalPodometre({ stepLength: L })) {
      _apprisRaz();   // l'utilisateur vient de mesurer mieux
      _toast(t("podo.cal.longueurAppliquee", { l: _metres(L) }), "success");
    }
    _finCalibrage();
  }

  function _bouton(action, cle, classe, icone) {
    return '<button type="button" class="kta-btn ' + classe + ' kta-btn-small" data-podo-cal="' + action + '">' +
      (icone ? window.ktaIcone(icone) + " " : "") + window.ktaEsc(t(cle)) + "</button>";
  }
  function _para(texte) { return '<p class="kta-podo-texte">' + window.ktaEsc(texte) + "</p>"; }

  function _calRendre() {
    const boite = document.getElementById(ID_CAL), c = _cal;
    if (!boite || !c) return;
    const conf = window.APP_CONFIG || {};
    let corps = "", boutons = "";
    if (c.type === "pas") {
      if (c.etape === "pret") {
        corps = _para(t("podo.cal.pas.consigne"));
        boutons = _bouton("annuler", "podo.cal.annuler", "kta-btn-ghost") +
                  _bouton("demarrer", "podo.cal.pas.demarrer", "kta-btn-primary", "play");
      } else if (c.etape === "marche") {
        corps = _para(t("podo.cal.pas.marche")) + '<div class="kta-podo-etat" id="kta-podo-cal-etat"></div>';
        boutons = _bouton("annuler", "podo.cal.annuler", "kta-btn-ghost") +
                  _bouton("fini", "podo.cal.pas.fini", "kta-btn-primary", "check");
      } else if (c.etape === "saisie") {
        corps = '<label class="kta-podo-ligne"><span>' + window.ktaEsc(t("podo.cal.pas.combien")) + "</span>" +
          '<input id="kta-podo-cal-pas" class="kta-cfg-input" type="number" inputmode="numeric" min="10" max="300"' +
          ' value="20"></label>';
        boutons = _bouton("annuler", "podo.cal.annuler", "kta-btn-ghost") +
                  _bouton("resultat", "podo.cal.pas.voir", "kta-btn-primary");
      } else {
        const r = c.resultat;
        corps = _para(t("podo.cal.pas.actuel", { n: r.actuel, reels: c.reels }));
        if (!r.conseil) {
          corps += _para(t("podo.cal.pas.illisible"));
          boutons = _bouton("annuler", "podo.cal.fermer", "kta-btn-primary");
        } else if (!_conseilChange(r)) {
          corps += _para(t(r.fiable ? "podo.cal.pas.juste" : "podo.cal.pas.aucun", { n: r.conseil.n, reels: c.reels }));
          boutons = _bouton("appliquer-pas", "podo.cal.fermer", "kta-btn-primary");
        } else {
          corps += _para(t(r.fiable ? "podo.cal.pas.conseil" : "podo.cal.pas.conseilFaible",
            { cran: _libelleCran(r.conseil.sens, r.conseil.allure), n: r.conseil.n, reels: c.reels }));
          boutons = _bouton("annuler", "podo.cal.garder", "kta-btn-ghost") +
                    _bouton("appliquer-pas", "podo.cal.appliquer", "kta-btn-primary", "check");
        }
      }
    } else {
      const K = window.KtaPodometre.CALIBRAGE;
      if (c.etape === "depart") {
        corps = (c.note === "perdu" ? _para(t("podo.cal.lg.perdu")) : "") +
          _para(t("podo.cal.lg.consigne", { m: K.distanceMinM, pas: K.pasMinLongueur })) +
          '<div class="kta-podo-etat" id="kta-podo-cal-etat"></div>';
        boutons = _bouton("annuler", "podo.cal.annuler", "kta-btn-ghost");
      } else if (c.etape === "marche") {
        corps = (c.note ? _para(t("podo.cal.lg." + c.note, c.mesure ? { m: Math.round(c.mesure.distanceM),
            pas: c.mesure.pas, min: K.distanceMinM, pasMin: K.pasMinLongueur, l: _metres(c.mesure.m) } : {})) : "") +
          _para(t("podo.cal.lg.marche")) + '<div class="kta-podo-etat" id="kta-podo-cal-etat"></div>';
        boutons = _bouton("annuler", "podo.cal.annuler", "kta-btn-ghost");
      } else if (c.etape === "calcul") {
        corps = _para(t("podo.cal.lg.calcul"));
      } else {
        const m = c.mesure;
        corps = _para(t(m.src === "reseau" ? "podo.cal.lg.resultat" : "podo.cal.lg.resultatVol",
          { m: Math.round(m.distanceM), pas: m.pas, l: _metres(m.m), actuel: _metres(conf.stepLength) }));
        boutons = _bouton("annuler", "podo.cal.garder", "kta-btn-ghost") +
                  _bouton("appliquer-longueur", "podo.cal.appliquer", "kta-btn-primary", "check");
      }
    }
    boite.innerHTML =
      '<div class="kta-podo-tete"><span>' + window.ktaIcone("footprints") + " " +
        window.ktaEsc(t(c.type === "pas" ? "podo.cal.pas.titre" : "podo.cal.lg.titre")) +
        '</span><button type="button" class="kta-podo-fermer" data-podo-cal="annuler" aria-label="' +
        window.ktaEsc(t("podo.cal.annuler")) + '">' + window.ktaIcone("x") + "</button></div>" +
      corps + (boutons ? '<div class="kta-podo-ligne">' + boutons + "</div>" : "");
    _calRafraichir();
  }

  function _calRafraichir() {
    const etat = document.getElementById("kta-podo-cal-etat"), c = _cal;
    if (!etat || !c) return;
    if (c.type === "pas") { etat.textContent = t("podo.cal.pas.comptes", { n: c.vus || 0 }); return; }
    const suivi = typeof window.getTrackingActif === "function" && window.getTrackingActif();
    if (!suivi) { etat.textContent = t("podo.cal.lg.suiviArrete"); return; }
    etat.textContent = c.etape === "marche"
      ? t("podo.cal.pas.comptes", { n: typeof window.getStepCount === "function" ? window.getStepCount() : 0 })
      : t("podo.cal.lg.suiviActif");
  }

  function _calClic(ev) {
    const b = ev.target.closest("[data-podo-cal]");
    if (!b) return;
    const quoi = b.getAttribute("data-podo-cal");
    if (quoi === "annuler") _finCalibrage();
    else if (quoi === "demarrer") _calDemarrerPas();
    else if (quoi === "fini") _calFiniDeMarcher();
    else if (quoi === "resultat") _calResultatPas();
    else if (quoi === "appliquer-pas") _calAppliquerPas();
    else if (quoi === "appliquer-longueur") _calAppliquerLongueur();
  }

  window.addEventListener("kta:trackerRecalage", _calSurRecalage);
  // Plan quitté : un calibrage en cours n'a plus de sens (autre échelle, autres points).
  window.addEventListener("mktm:plan-ferme", function () { _finCalibrage(); });

  // ── Longueur de pas proposée d'après les trajets ──────────────────────
  // Chaque trajet propre entre deux « Je suis ici » (kta:trackerRecalage) devient une observation gardée sur
  // l'appareil ; quand elles s'accordent sur une autre taille de pas, l'app le PROPOSE (toast, puis ligne des
  // Réglages du tracker › Calibrer). Calcul : KtaPodometre.estimer.
  // ⚠️ contrat (décision produit) : jamais appliqué sans accord ; réglage `APP_CONFIG.podoApprendre` pour couper ;
  //   stocké à part (CLE_APPRIS, hors `app_user_prefs`) : par appareil, ni synchronisé, ni exporté avec une session
  //   ou un plan ; ni position ni nom de plan (empreinte courte). Changer à la main la taille du pas, la sensibilité,
  //   l'allure ou le comptage efface les mesures : elles valent pour un comptage donné.
  // 🩸 Seule une distance SUR LE RÉSEAU fait une observation : à vol d'oiseau, un trajet coudé donnerait un pas trop
  //   court. Urgence ou Secours en cours : ni mesure, ni proposition.
  const CLE_APPRIS = "kta_podo_appris_v1";
  const DELAI_OBSERVATION_MS = 1500;
  const _plansSignales = {};
  let _dernierDit = 0;

  function _apprisLire() {
    let brut = null;
    try { brut = JSON.parse(localStorage.getItem(CLE_APPRIS) || "null"); } catch (e) { brut = null; }
    const K = window.KtaPodometre;
    return { v: 1, obs: K.observationsValides(brut && brut.obs),
             refus: (brut && brut.refus && Number(brut.refus.m) > 0) ? { m: Number(brut.refus.m), t: Number(brut.refus.t) || 0 }
                                                                    : null };
  }
  function _apprisEcrire(donnees) {
    try { localStorage.setItem(CLE_APPRIS, JSON.stringify(donnees)); } catch (e) { /* stockage plein ou refusé */ }
  }
  function _planCourant() {
    const id = window._currentLoadedPlanId;
    return id ? window.KtaPodometre.empreintePlan(id) : "";
  }
  function _apprisActif() { return !window.APP_CONFIG || window.APP_CONFIG.podoApprendre !== false; }
  function _urgence() {
    try {
      const iti = ((typeof window.getRoads === "function" && window.getRoads()) || [])
        .filter(function (r) { return r && r.type === "itinerary"; })[0] || null;
      return !!(window.ItiSurvol && typeof window.ItiSurvol.urgenceEnCours === "function" &&
                window.ItiSurvol.urgenceEnCours(iti));
    } catch (e) { return false; }
  }

  function _apprisEstimation() {
    const d = _apprisLire(), conf = window.APP_CONFIG || {};
    return { donnees: d, est: window.KtaPodometre.estimer(d.obs, conf.stepLength, _planCourant(), d.refus) };
  }

  // Trajet mesuré → observation gardée, puis proposition s'il y a lieu. → raison du refus, ou null.
  function _apprisObserver(troncon) {
    const K = window.KtaPodometre;
    if (!_apprisActif()) return "coupe";
    if (_urgence()) return "urgence";
    if (!troncon || !troncon.propre) return "sale";
    // Tris sans calcul d'abord : le chemin sur le réseau n'est cherché que pour un trajet qui peut faire une mesure
    // (assez de pas, et pas plus loin à vol d'oiseau que ces pas ne peuvent porter).
    if (!(troncon.pas >= K.APPRIS.pasMin)) return "pas";
    const echelle = Number(window.APP_CONFIG && window.APP_CONFIG.scale) > 0 ? Number(window.APP_CONFIG.scale) : 1;
    const volM = Math.hypot(troncon.a.x - troncon.de.x, troncon.a.y - troncon.de.y) / echelle;
    if (volM > troncon.pas * troncon.longueurPas * K.APPRIS.kMax) return "atypique";
    const dist = _distance(troncon.de, troncon.a);
    if (dist.src !== "reseau") return "hors-reseau";
    const r = K.observation(dist.m, troncon.pas, troncon.longueurPas, Date.now(), _planCourant());
    if (!r.ok) return r.raison;
    const d = _apprisLire();
    d.obs = K.observationsValides(d.obs.concat([r.obs]));
    _apprisEcrire(d);
    _apprisProposer();
    return null;
  }

  // Toast, une fois par valeur proposée ; plan dont l'échelle est en doute : dit une fois par plan et par séance.
  function _apprisProposer() {
    const e = _apprisEstimation().est, conf = window.APP_CONFIG || {};
    const plan = _planCourant();
    if (e.planCourantEcarte && !_plansSignales[plan]) {
      _plansSignales[plan] = true;
      _toast(t("podo.appris.toastPlan"), "warn");
      return;
    }
    if (!e.proposer || e.planCourantEcarte || Math.abs(e.m - _dernierDit) < 0.005) return;
    _dernierDit = e.m;
    _toast(t("podo.appris.toast", { n: e.n, l: _metres(e.m), actuel: _metres(conf.stepLength) }), "success");
  }

  function _apprisSurRecalage(ev) {
    const d = ev.detail || {};
    if (d.source !== "point" || d.teleport || !d.troncon || !_apprisActif()) return;
    const tr = d.troncon;
    // Hors du geste : le recalage lance déjà la replanification de l'itinéraire.
    setTimeout(function () { _apprisObserver(tr); }, DELAI_OBSERVATION_MS);
  }

  function _apprisAppliquer() {
    const x = _apprisEstimation();
    if (!x.est.proposer || x.est.planCourantEcarte) return false;
    if (!window.setGlobalPodometre({ stepLength: x.est.m })) return false;
    x.donnees.refus = null;
    _apprisEcrire(x.donnees);
    _toast(t("podo.cal.longueurAppliquee", { l: _metres(x.est.m) }), "success");
    return true;
  }
  function _apprisRefuser() {
    const x = _apprisEstimation();
    if (!x.est.proposer) return;
    x.donnees.refus = { m: x.est.m, t: Date.now() };
    _apprisEcrire(x.donnees);
  }
  function _apprisRaz() {
    try { localStorage.removeItem(CLE_APPRIS); } catch (e) { /* rien à retirer */ }
    _dernierDit = 0;
  }

  // Liste lisible des mesures (date, distance, pas, mètres par pas) : ce sur quoi la proposition s'appuie.
  function _apprisTexteMesures() {
    const x = _apprisEstimation(), loc = window.ktaLocale ? window.ktaLocale() : "fr-FR";
    if (!x.donnees.obs.length) return t("podo.appris.aucune");
    return x.donnees.obs.slice().reverse().map(function (o) {
      return t("podo.appris.ligne", {
        date: new Date(o.t).toLocaleDateString(loc), d: Math.round(o.d), pas: o.pas, l: _nombre(o.m, 2),
        note: x.est.plansEcartes.indexOf(o.plan) >= 0 ? t("podo.appris.ligneEcartee") : "" });
    }).join("\n");
  }

  // Phrase d'état de la ligne des Réglages.
  function _apprisPhrase(e) {
    const conf = window.APP_CONFIG || {}, A = window.KtaPodometre.APPRIS;
    if (e.planCourantEcarte) return t("podo.appris.etatPlan");
    if (e.ambigu) return t("podo.appris.etatAmbigu");
    if (!e.total) return t("podo.appris.aucune");
    if (e.raison === "peu" || e.raison === "sorties") {
      return t("podo.appris.etatPeu", { n: e.n, sorties: e.sorties, min: A.obsMinProposer, sortiesMin: A.sortiesMin });
    }
    const v = { n: e.n, l: _metres(e.m), actuel: _metres(conf.stepLength) };
    if (e.raison === "proche") return t("podo.appris.etatProche", v);
    if (e.raison === "refusee") return t("podo.appris.etatRefusee", v);
    return t("podo.appris.etatProposer", v);
  }

  // Ligne des Réglages : état, Appliquer / Ne pas appliquer, Voir les mesures, Remettre à zéro.
  function rendreAppris(conteneur) {
    if (!conteneur) return;
    const x = _apprisEstimation(), e = x.est;
    const proposable = e.proposer && !e.planCourantEcarte;
    const btn = function (action, cle, classe, v) {
      return '<button type="button" class="kta-btn ' + classe + ' kta-btn-small" data-podo-appris="' + action + '">' +
        window.ktaEsc(t(cle, v)) + "</button>";
    };
    conteneur.innerHTML =
      '<div class="kta-cfg-aide-ligne" id="cfg_podo_appris_etat">' + window.ktaEsc(_apprisPhrase(e)) + "</div>" +
      '<div class="kta-kmz-pt-actions" style="margin-top:8px;">' +
        (proposable ? btn("appliquer", "podo.appris.appliquer", "kta-btn-primary", { l: _metres(e.m) }) +
                      btn("refuser", "podo.appris.refuser", "kta-btn-ghost") : "") +
        (e.raison === "refusee" ? btn("appliquer-refusee", "podo.appris.appliquer", "kta-btn-ghost", { l: _metres(e.m) }) : "") +
        (e.total ? btn("mesures", "podo.appris.voir", "kta-btn-ghost") + btn("raz", "podo.appris.raz", "kta-btn-ghost") : "") +
      "</div>";
    if (conteneur.dataset.podoBranche) return;
    conteneur.dataset.podoBranche = "1";
    conteneur.addEventListener("click", function (ev) {
      const b = ev.target.closest("[data-podo-appris]");
      if (!b) return;
      const quoi = b.getAttribute("data-podo-appris");
      if (quoi === "appliquer") _apprisAppliquer();
      else if (quoi === "appliquer-refusee") {
        const d = _apprisLire(); d.refus = null; _apprisEcrire(d); _apprisAppliquer();
      } else if (quoi === "refuser") _apprisRefuser();
      else if (quoi === "raz") _apprisRaz();
      else if (quoi === "mesures") { window.ktaAlerte(_apprisTexteMesures(), { titre: t("podo.appris.voir") }); return; }
      rendreAppris(conteneur);
      // La taille du pas affichée dans les Réglages du tracker suit ce qui vient d'être appliqué.
      const champ = document.getElementById("cfg_stepLength");
      if (champ && window.APP_CONFIG) champ.value = window.APP_CONFIG.stepLength;
    });
  }

  window.addEventListener("kta:trackerRecalage", _apprisSurRecalage);

  window.KtaPodoAssistant = {
    ouvrirDiagnostic: ouvrirDiagnostic,
    fermerDiagnostic: fermerDiagnostic,
    calibrerPas: function () { _ouvrirCalibrage({ type: "pas", etape: "pret", ech: [], vus: 0 }); },
    calibrerLongueur: function () { _ouvrirCalibrage({ type: "longueur", etape: "depart", note: null }); },
    annulerCalibrage: _finCalibrage,
    rendreAppris: rendreAppris,
    pile: _pile,
    // Longueur écrite comme dans les panneaux et la ligne des Réglages du tracker (nombre selon la langue).
    metres: function (v, dec) { return _nombre(v, dec === undefined ? 2 : dec) + " m"; },
    // Longueur de pas apprise : état ({ obs, refus, est }), gestes des Réglages, remise à zéro (réglage changé à
    // la main : les mesures ne valent plus).
    appris: {
      CLE: CLE_APPRIS,
      etat: function () { const x = _apprisEstimation(); return { obs: x.donnees.obs, refus: x.donnees.refus, est: x.est }; },
      observer: _apprisObserver,
      appliquer: _apprisAppliquer,
      refuser: _apprisRefuser,
      raz: _apprisRaz
    },
    // État du calibrage en cours (checkup) : null au repos.
    calibrage: function () {
      return _cal ? { type: _cal.type, etape: _cal.etape, note: _cal.note || null, vus: _cal.vus || 0,
                      resultat: _cal.resultat || null, mesure: _cal.mesure || null } : null;
    },
    // État de l'enregistrement en cours (checkup) : null au repos.
    enregistrement: function () {
      return _enr ? { etat: _enr.etat, echantillons: _enr.ech.length, pas: _enr.pasApp.length,
                      reperes: _enr.reperes.length } : null;
    }
  };
})();
