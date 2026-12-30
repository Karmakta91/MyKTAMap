/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// themeManager.js — thème clair/sombre GLOBAL (localStorage, pas par plan ; décision produit).
// Clair = classe `kta-theme-light` sur <html> ET <body>, le reste est en CSS. Fond clair #f0e8d8
// (celui du mode urgence), accent #f4c542 conservé.
// Restent sombres (décision produit) : le splash animé et le visualiseur photo plein écran.
// Bascules : Paramètres de la carte et Configuration du HOME (synchronisées par onChange). Le mode
// urgence a sa bascule locale, initialisée depuis ThemeManager (emergencyMode.js > activer).
// Expose : window.ThemeManager { init (idempotent), getCurrent → "dark" | "light", setTheme,
//   setThemeAndReload, toggleTheme, onChange(cb), isLight }
// Doc : docs/architecture/ui.md

(function() {
  "use strict";

  const LS_KEY  = "myktamap_theme_v1";
  const VALID_THEMES = ["dark", "light"];

  let _current = "dark";
  const _listeners = [];

  // ── Persistance ──────────────────────────────
  // 🩸 Le changement de thème recharge l'app : la mémoire de la page (ktaStockageLocal) n'y survit pas. localStorage
  // plein, le choix était perdu sans un mot. Ordre : écrire ; sinon raccourcir le journal technique et réécrire ;
  // sinon RELAIS en sessionStorage (quota à part, tient jusqu'à la fermeture de l'app), avec le toast « mémoire
  // pleine » après le rechargement. Le relais « thème|valeur stockée au moment du refus » ne vaut que tant que le
  // localStorage n'a pas reçu une autre valeur (import de profil, autre onglet).
  const CLE_JOURNAL = "kta_debug_logs";   // debug.js : lignes tournantes, les plus anciennes partent de toute façon
  let _refus = null;                      // erreur du dernier refus, tant que le relais sert
  let _voulu = null;                      // thème choisi et refusé (_current reste l'ancien jusqu'au rechargement)

  function _stocke() {
    try { return localStorage.getItem(LS_KEY); } catch(e) { return null; }
  }

  function _relais() {
    try {
      const v = String(sessionStorage.getItem(LS_KEY) || "").split("|");
      return VALID_THEMES.indexOf(v[0]) >= 0 && v[1] === (_stocke() || "") ? v[0] : null;
    } catch(e) { return null; }
  }

  function _oublierRelais() {
    _refus = null;
    try { sessionStorage.removeItem(LS_KEY); } catch(e) {}
  }

  function _ecrireStocke(theme) {
    try { localStorage.setItem(LS_KEY, theme); _oublierRelais(); return true; }
    catch(e) { _refus = e; return false; }
  }

  function _raccourcirJournal() {
    try {
      const l = JSON.parse(localStorage.getItem(CLE_JOURNAL));
      if (!Array.isArray(l) || l.length < 2) return false;
      localStorage.setItem(CLE_JOURNAL, JSON.stringify(l.slice(Math.ceil(l.length / 2))));
      return true;
    } catch(e) { return false; }
  }

  function _readPersisted() {
    const r = _relais();
    if (r) {
      _voulu = r;
      if (!_ecrireStocke(r)) _signalerPlein();
      return r;
    }
    _oublierRelais();
    const v = _stocke();
    return VALID_THEMES.indexOf(v) >= 0 ? v : "dark";
  }

  function _writePersisted(theme) {
    _voulu = theme;
    if (_ecrireStocke(theme) || (_raccourcirJournal() && _ecrireStocke(theme))) return;
    try { sessionStorage.setItem(LS_KEY, theme + "|" + (_stocke() || "")); } catch(e) {}
  }

  // config.js est chargé après ce fichier : dit à la fin des scripts (un toast par page, ktaStockagePlein).
  function _signalerPlein() {
    const dire = function() {
      if (_refus && typeof window.ktaStockagePlein === "function") window.ktaStockagePlein(_refus, LS_KEY);
    };
    if (window.ktaStockagePlein) dire(); else document.addEventListener("DOMContentLoaded", dire, { once: true });
  }

  // Place libérée entre-temps (purge des anciennes copies de session) : le choix rejoint le localStorage en quittant.
  document.addEventListener("visibilitychange", function() {
    if (_refus && document.visibilityState === "hidden") _ecrireStocke(_voulu);
  });

  // ── Application au DOM ──────────────────────────────
  function _applyToDom(theme) {
    // 🩸 Classe aussi sur <html> : beaucoup de modales sont ajoutées à documentElement, sœurs de
    // <body> — `body.kta-theme-light .modal` ne les atteint pas, `.kta-theme-light .modal` si.
    const html = document.documentElement;
    const body = document.body;
    if (html) {
      html.classList.toggle("kta-theme-light", theme === "light");
      html.classList.toggle("kta-theme-dark",  theme === "dark");
    }
    if (body) {
      body.classList.toggle("kta-theme-light", theme === "light");
      body.classList.toggle("kta-theme-dark",  theme === "dark");
    }
    // theme-color : barre d'état mobile.
    let meta = document.querySelector("meta[name='theme-color']");
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "theme-color");
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", theme === "light" ? "#f0e8d8" : "#111827");
  }

  function _notify(theme) {
    _listeners.forEach(function(fn) {
      try { fn(theme); } catch(e) { console.warn("[ThemeManager] listener throw :", e); }
    });
  }

  // ── API ──────────────────────────────
  function init() {
    _current = _readPersisted();
    _applyToDom(_current);
    console.log("[ThemeManager] init —", _current);
  }

  function getCurrent() {
    return _current;
  }

  function isLight() {
    return _current === "light";
  }

  function setTheme(theme) {
    if (VALID_THEMES.indexOf(theme) < 0) {
      console.warn("[ThemeManager] setTheme : valeur invalide", theme);
      return false;
    }
    if (theme === _current) return false;
    _current = theme;
    _applyToDom(theme);
    _writePersisted(theme);
    if (_refus) _signalerPlein();
    _notify(theme);
    console.log("[ThemeManager] switch →", theme);
    return true;
  }

  function toggleTheme() {
    return setTheme(_current === "dark" ? "light" : "dark");
  }

  // 🩸 Changement de thème = persistance puis rechargement : la bascule à chaud laisse des restes
  // (bandeau, modales construites avant). Thème déjà actif → rien.
  function setThemeAndReload(theme) {
    if (VALID_THEMES.indexOf(theme) < 0) {
      console.warn("[ThemeManager] setThemeAndReload : valeur invalide", theme);
      return false;
    }
    if (theme === _current) return false;
    _writePersisted(theme);
    console.log("[ThemeManager] persisté →", theme, "— reload…");
    location.reload();
    return true;
  }

  function onChange(cb) {
    if (typeof cb !== "function") return;
    _listeners.push(cb);
  }

  // ── Export global ──────────────────────────────
  window.ThemeManager = {
    init:              init,
    getCurrent:        getCurrent,
    setTheme:          setTheme,
    setThemeAndReload: setThemeAndReload,
    toggleTheme:       toggleTheme,
    onChange:          onChange,
    isLight:           isLight
  };

  // Auto-init (au DOMContentLoaded si body manque) ; main.js > lancerApplication le rappelle.
  if (document.body) {
    init();
  } else {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  }

  console.log("[ThemeManager] Module chargé");
})();
