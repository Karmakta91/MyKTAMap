/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// boussoleCalage.js — calage manuel de la boussole, propre à l'appareil, une correction par sens d'écran : « Je
// regarde le Nord » (face au Nord donné par une autre boussole) ou rose tournée à la main (−90° −5° −1° +1° +5° +90°).
// Expose : window.KtaBoussoleCalage = { correction(sens), regarderNord(), tourner(deg), raz(), demanderRaz(),
//   disponible(), cales(), resume(), rendre(el, opts) }.
// ⚠️ contrat : la correction s'ajoute au cap APRÈS celle de l'écran (tracking.js > _getCorrectedHeading) : boussole,
//   icône du tracker, plan orienté, vue 3D et guidage la suivent ensemble ; `direction` (cap brut) n'est pas touché.
// ⚠️ contrat : une clé d'appareil, `myktamap_boussole_calage_v1` = { "0": c, "90": c, "180": c, "270": c } (degrés
//   ajoutés au cap, dans ]-180, 180]), lue une fois, écrite à chaque changement. Hors plan, hors session, hors export
//   du profil (l'erreur est celle de CE capteur) ; « Tout réinitialiser » l'efface avec le reste.
// ⚠️ contrat : les boutons tournent la ROSE (−1°, −5° = vers la gauche) ; la correction du cap est l'opposé, et
//   `rose tournée vers la gauche` = correction positive (la rose suit rotate(-cap)).
// 🩸 Sans cap reçu du capteur (PC, capteurs refusés) rien n'est enregistré : un calage pris sur un cap resté à 0
//   serait faux dès que le capteur répondrait.
// Checkup : scripts/smoke/checkup-calage-boussole.js · Doc : docs/architecture/tracking.md § Calage de la boussole
"use strict";

(function () {
  const CLE = "myktamap_boussole_calage_v1";
  const SENS = [0, 90, 180, 270];
  const t = function (k, v) { return window.I18n ? window.I18n.t(k, v) : k; };
  const esc = function (s) { return window.ktaEsc(s); };

  let _table = null;

  // Degrés dans ]-180, 180], au dixième : une rose tournée de 270° à droite est une rose tournée de 90° à gauche.
  function _norm(d) {
    let v = ((Number(d) % 360) + 360) % 360;
    if (v > 180) v -= 360;
    return Math.round(v * 10) / 10 || 0;
  }

  function _sens(a) {
    const s = ((Math.round(Number(a) / 90) * 90) % 360 + 360) % 360;
    return SENS.indexOf(s) >= 0 ? s : 0;
  }

  function _lire() {
    if (_table) return _table;
    _table = {};
    try {
      const o = JSON.parse(localStorage.getItem(CLE) || "{}") || {};
      SENS.forEach(function (s) {
        const v = _norm(o[s]);
        if (Number.isFinite(Number(o[s])) && v !== 0) _table[s] = v;
      });
    } catch (e) { console.warn("[BoussoleCalage] calage illisible, ignoré :", e); }
    return _table;
  }

  function _ecrire() {
    try {
      if (Object.keys(_table).length) localStorage.setItem(CLE, JSON.stringify(_table));
      else localStorage.removeItem(CLE);
    } catch (e) { console.warn("[BoussoleCalage] calage non enregistré :", e); }
    try { window.dispatchEvent(new CustomEvent("kta:boussoleCalageChange")); } catch (e) { /* sans effet */ }
  }

  function _poser(sens, c) {
    _lire();
    const v = _norm(c);
    if (v === 0) delete _table[sens]; else _table[sens] = v;
    _ecrire();
    console.log("[BoussoleCalage] écran " + sens + "° : correction " + v + "°");
  }

  // État du cap tenu par tracking.js : { capteur, sens, capSansCalage, calage } ; null hors tracking.js.
  function _cap() {
    const f = window.getCapBoussoleEtat;
    return typeof f === "function" ? f() : null;
  }

  // Correction (degrés ajoutés au cap) du sens d'écran donné ; 0 si non calé.
  function correction(sens) { return _lire()[_sens(sens)] || 0; }

  function disponible() { const e = _cap(); return !!(e && e.capteur); }

  // Échantillons du cap (sans calage) de la dernière seconde, relevés par le bloc affiché (rendre > maj, 250 ms).
  // 🩸 Le magnétomètre tremble de ±2 à 5° : « Je regarde le Nord » prend la moyenne CIRCULAIRE (359° et 1° → 0°,
  // pas 180°) des échantillons proches du cap actuel. Un échantillon à plus de 20° (on tournait encore) ou d'un
  // autre sens d'écran est écarté : jamais de moyenne entre deux directions.
  const _ECHANT_MS = 1000, _ECHANT_ECART = 20;
  let _echant = [];
  function _noterCap(e) {
    const now = Date.now();
    _echant = _echant.filter(function (x) { return now - x.t <= _ECHANT_MS && x.sens === e.sens; });
    _echant.push({ t: now, sens: e.sens, cap: e.capSansCalage });
  }
  function _capMoyen(e) {
    const now = Date.now();
    let sx = Math.cos(e.capSansCalage * Math.PI / 180), sy = Math.sin(e.capSansCalage * Math.PI / 180);
    _echant.forEach(function (x) {
      if (now - x.t > _ECHANT_MS || x.sens !== e.sens) return;
      if (Math.abs(_norm(x.cap - e.capSansCalage)) > _ECHANT_ECART) return;
      sx += Math.cos(x.cap * Math.PI / 180);
      sy += Math.sin(x.cap * Math.PI / 180);
    });
    return Math.atan2(sy, sx) * 180 / Math.PI;
  }

  // Le cap affiché devient 0 pour le sens d'écran actuel (moyenne de la dernière seconde, cf _capMoyen).
  function regarderNord() {
    const e = _cap();
    if (!e || !e.capteur) return false;
    _poser(_sens(e.sens), -_capMoyen(e));
    _echant = [];
    return true;
  }

  // Tourne la rose de `deg` (positif = sens horaire) pour le sens d'écran actuel.
  function tourner(deg) {
    const e = _cap();
    if (!e || !e.capteur || !Number.isFinite(Number(deg))) return false;
    const s = _sens(e.sens);
    _poser(s, correction(s) - Number(deg));
    return true;
  }

  function raz() {
    _table = {};
    _ecrire();
    console.log("[BoussoleCalage] calage effacé (tous les sens d'écran)");
  }

  function cales() { const tab = _lire(); return SENS.filter(function (s) { return tab[s] !== undefined; }); }

  function _nomSens(s) { return t("compass.calage.sens." + s); }

  function resume() {
    const l = cales();
    if (!l.length) return t("compass.calage.resumeAucun");
    return t("compass.calage.resume", { liste: l.map(_nomSens).join(", ") });
  }

  function _toast(msg) {
    if (window.OOMGuard && typeof window.OOMGuard.showToast === "function") window.OOMGuard.showToast(msg, "success");
  }

  function demanderRaz() {
    if (typeof window.ktaConfirm !== "function") return Promise.resolve(false);   // sans confirmation, rien d'effacé
    return window.ktaConfirm(t("compass.calage.razTexte"), {
      titre: t("compass.calage.razTitre"),
      okLabel: t("compass.calage.raz")
    }).then(function (ok) {
      if (!ok) return false;
      raz();
      _toast(t("compass.calage.razFait"));
      return true;
    });
  }

  // ── Interface (fenêtre de la boussole et Réglages du tracker) ─────────────────────────────────────

  function _cardinal(h) {
    const raw = t("compass.cardinals");
    const dirs = (typeof raw === "string" && raw.indexOf(",") !== -1) ? raw.split(",")
      : ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
    return dirs[((Math.round(h / 45) % 8) + 8) % 8] || dirs[0];
  }

  function _etatTexte(sens) {
    const c = correction(sens);
    if (!c) return t("compass.calage.etatSans", { sens: _nomSens(sens) });
    // Correction positive = rose tournée vers la gauche (contrat d'en-tête).
    return t(c > 0 ? "compass.calage.etatGauche" : "compass.calage.etatDroite",
      { sens: _nomSens(sens), d: Math.round(Math.abs(c)) });
  }

  function _bouton(attr, ico, libelle, titre, classe) {
    return '<button type="button" class="kta-btn ' + classe + '" ' + attr + ' title="' + esc(titre) +
      '" aria-label="' + esc(titre) + '">' + window.ktaIcone(ico) + "<span>" + esc(libelle) + "</span></button>";
  }

  // Dessine le bloc dans `el` et le tient à jour tant qu'il est dans le document (sens d'écran, capteur, cap).
  // opts.titre : titre « Calage de la boussole » en tête · opts.cap : ligne « Cap affiché » (pas de rose autour) ·
  // opts.onChange : appelé après chaque calage (titre de section à relire) · opts.nordDiscret : « Je regarde le Nord »
  // en bouton secondaire, quand l'hôte a déjà son action principale (prise en main du tracker : « Suivant »).
  function rendre(el, opts) {
    if (!el) return;
    opts = opts || {};
    // Redessiné dans le même hôte : l'ancien écouteur et l'ancien minuteur partent d'abord.
    if (el.__ktaBcalFin) el.__ktaBcalFin();
    // Six pas sur une rangée, du plus grand vers la gauche au plus grand vers la droite ; le degré sert aux
    // appareils (iPad) dont le Nord reste faux de quelques degrés après « Je regarde le Nord ».
    const pas = [[-90, "rotate-ccw", "−90°"], [-5, "rotate-ccw", "−5°"], [-1, "rotate-ccw", "−1°"],
      [1, "rotate-cw", "+1°"], [5, "rotate-cw", "+5°"], [90, "rotate-cw", "+90°"]];
    el.innerHTML =
      '<div class="kta-bcal">' +
        (opts.titre ? '<div class="kta-bcal-titre">' + window.ktaIcone("compass") + " " +
          esc(t("compass.calage.titre")) + "</div>" : "") +
        '<p class="kta-bcal-texte">' + esc(t("compass.calage.intro")) + "</p>" +
        '<div class="kta-bcal-etat" data-bcal="etat"></div>' +
        (opts.cap ? '<div class="kta-bcal-texte" data-bcal="cap"></div>' : "") +
        '<div class="kta-bcal-indispo" data-bcal="indispo" hidden>' +
          '<p class="kta-bcal-texte">' + esc(t("compass.calage.indispo")) + "</p>" +
          _bouton('data-bcal-action="activer"', "smartphone", t("compass.calage.activer"),
            t("compass.calage.activer"), "kta-btn-ghost") +
        "</div>" +
        '<div class="kta-bcal-actions" data-bcal="actions">' +
        _bouton('data-bcal-action="nord"', "crosshair", t("compass.calage.nord"), t("compass.calage.nord"),
          (opts.nordDiscret ? "kta-btn-ghost" : "kta-btn-primary") + " kta-bcal-nord") +
        '<div class="kta-bcal-pas">' +
          pas.map(function (p) {
            const titre = t(p[0] < 0 ? "compass.calage.tournerGauche" : "compass.calage.tournerDroite",
              { d: Math.abs(p[0]) });
            return _bouton('data-bcal-pas="' + p[0] + '"', p[1], p[2], titre, "kta-btn-ghost");
          }).join("") +
        "</div></div>" +
        '<div class="kta-bcal-meta" data-bcal="cales"></div>' +
        '<div class="kta-bcal-pied" data-bcal="pied">' +
          _bouton('data-bcal-action="raz"', "rotate-ccw", t("compass.calage.raz"), t("compass.calage.raz"),
            "kta-btn-ghost kta-btn-small") +
        "</div>" +
      "</div>";

    const q = function (n) { return el.querySelector('[data-bcal="' + n + '"]'); };
    let vu = "";
    function maj() {
      const e = _cap() || { capteur: false, sens: 0, capSansCalage: 0, calage: 0 };
      if (e.capteur) _noterCap(e);
      const sens = _sens(e.sens);
      const l = cales();
      const cle = [e.capteur, sens, correction(sens), l.join(",")].join("|");
      if (opts.cap) {
        const h = e.capteur ? ((e.capSansCalage + e.calage) % 360 + 360) % 360 : null;
        q("cap").textContent = h === null ? t("compass.calage.capAucun")
          : t("compass.calage.cap", { cap: _cardinal(h) + " " + Math.round(h) % 360 + "°" });
      }
      if (cle === vu) return;
      vu = cle;
      q("etat").textContent = _etatTexte(sens);
      // Sans cap reçu, les boutons de calage disparaissent (rien à enregistrer) ; sans calage, la remise à zéro aussi.
      q("indispo").hidden = e.capteur;
      q("actions").hidden = !e.capteur;
      q("cales").textContent = l.length
        ? t("compass.calage.cales", { liste: l.map(_nomSens).join(", ") }) : t("compass.calage.calesAucun");
      q("pied").hidden = !l.length;
    }
    function apres() {
      vu = "";
      maj();
      if (typeof opts.onChange === "function") { try { opts.onChange(); } catch (e) { /* sans effet */ } }
    }

    function onClic(ev) {
      const b = ev.target.closest("button");
      if (!b || !el.contains(b)) return;
      const action = b.getAttribute("data-bcal-action");
      if (b.hasAttribute("data-bcal-pas")) {
        if (tourner(Number(b.getAttribute("data-bcal-pas")))) apres();
      } else if (action === "nord") {
        if (regarderNord()) {
          apres();
          _toast(t("compass.calage.fait", { sens: _nomSens(_sens((_cap() || {}).sens)) }));
        }
      } else if (action === "raz") {
        demanderRaz().then(function (ok) { if (ok) apres(); });
      } else if (action === "activer" && typeof window.requestPermission === "function") {
        // Geste utilisateur : iOS peut afficher sa demande. Le cap arrive (ou non) par les événements du capteur.
        try { window.requestPermission(); } catch (e) { /* refus : le bloc reste indisponible */ }
      }
    }

    el.addEventListener("click", onClic);
    maj();
    const minuteur = window.setInterval(function () {
      if (!el.isConnected) { el.__ktaBcalFin(); return; }
      maj();
    }, 250);
    el.__ktaBcalFin = function () {
      window.clearInterval(minuteur);
      el.removeEventListener("click", onClic);
      el.__ktaBcalFin = null;
    };
  }

  window.KtaBoussoleCalage = {
    correction: correction, regarderNord: regarderNord, tourner: tourner, raz: raz, demanderRaz: demanderRaz,
    disponible: disponible, cales: cales, resume: resume, rendre: rendre
  };
})();
