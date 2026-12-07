/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// addons/commun/js/son.js — bibliothèque des add-ons : moteur de sons WebAudio (aucun fichier, aucun réseau).
// Expose window.KtaAddonsCommun.son = { demarrer(), arreter(), reveiller(), etat(), definir(nom, recette),
// jouer(nom, force, angle), continu(id, recette), regler(id, force, angle), couper(id) }.
// Une recette ponctuelle reçoit (t, k, o) : t = heure de départ, k = force (0,05 à 1), o = { bruite, ton } (aides).
// Une recette continue (sirène, moteur) reçoit (ac, sortie) et branche ses sources sur `sortie` ; elle rend
// { arreter() }. angle (degrés, 0 = devant, 90 = à droite) : le son vient de là, étouffé quand il vient de derrière.
// 🩸 Un navigateur ne joue rien avant un geste : demarrer() dans le geste qui lance la partie. iOS suspend le son sur
// une interruption (appel, écran verrouillé) : reveiller() à chaque geste de la partie.
// 🩸 arreter() coupe tout et ne suspend qu'après un délai : un « Rejouer » qui enchaîne arrêt puis démarrage restait
// muet sur Safari si la suspension passait après la reprise.
// Doc : docs/architecture/addons.md (§ Bibliothèque commune)

(function () {
  "use strict";

  const VEILLE_MS = 1500;
  let _ac = null, _maitre = null, _bruit = null, _actif = false, _veille = null, _dest = null;
  const _recettes = {}, _continus = {};

  function demarrer() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    if (!_ac) {
      _ac = new AC();
      _maitre = _ac.createGain();
      _maitre.gain.value = 0.6;
      _maitre.connect(_ac.destination);
      _bruit = _ac.createBuffer(1, _ac.sampleRate, _ac.sampleRate);
      const d = _bruit.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    _actif = true;
    clearTimeout(_veille);
    reveiller();
    return true;
  }

  function reveiller() {
    if (!_ac || !_actif || _ac.state === "running" || _ac.state === "closed") return;
    try { _ac.resume().catch(function () { /* pas de geste : réessayé au suivant */ }); } catch (e) { /* idem */ }
  }

  function arreter() {
    Object.keys(_continus).forEach(couper);
    _actif = false;
    clearTimeout(_veille);
    _veille = setTimeout(function () {
      if (!_actif && _ac && _ac.state === "running") _ac.suspend();
    }, VEILLE_MS);
  }

  function etat() {
    return { contexte: _ac ? _ac.state : null, actif: _actif, continus: Object.keys(_continus) };
  }

  function _env(g, t, v, a, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  }

  // Bruit filtré (filtre, fréquence, Q), volume v, montée a s, durée d s → le filtre (pour l'animer).
  function bruite(t, filtre, freq, q, v, a, d) {
    const s = _ac.createBufferSource(), f = _ac.createBiquadFilter(), g = _ac.createGain();
    s.buffer = _bruit;
    f.type = filtre; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    _env(g, t, v, a, d);
    s.connect(f); f.connect(g); g.connect(_dest || _maitre);
    s.start(t, Math.random() * 0.5, d + 0.05);
    return f;
  }

  // Note (forme, fréquence de f0 à f1), volume v, montée a s, durée d s.
  function ton(t, type, f0, f1, v, a, d) {
    const o = _ac.createOscillator(), g = _ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + d);
    _env(g, t, v, a, d);
    o.connect(g); g.connect(_dest || _maitre);
    o.start(t); o.stop(t + d + 0.05);
  }

  const AIDES = { bruite: bruite, ton: ton };

  function definir(nom, recette) { if (typeof recette === "function") _recettes[nom] = recette; }

  // Sortie située : panoramique gauche / droite et passe-bas venant de derrière. Sans StereoPanner, au centre.
  function _situer(angle, sortie) {
    const a = angle * Math.PI / 180, f = _ac.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = Math.cos(a) < 0 ? 900 + 4000 * (1 + Math.cos(a)) : 12000;
    if (typeof _ac.createStereoPanner !== "function") { f.connect(sortie); return { entree: f, f: f, pan: null }; }
    const pan = _ac.createStereoPanner();
    pan.pan.value = Math.max(-1, Math.min(1, Math.sin(a) * 0.9));
    f.connect(pan); pan.connect(sortie);
    return { entree: f, f: f, pan: pan };
  }

  function jouer(nom, force, angle) {
    if (!_ac || _ac.state !== "running" || !_recettes[nom]) return;
    const k = force === undefined ? 1 : Math.max(0.05, Math.min(1, force));
    try {
      _dest = Number.isFinite(angle) ? _situer(angle, _maitre).entree : null;
      _recettes[nom](_ac.currentTime + 0.005, k, AIDES);
    } catch (e) {
      console.warn("[Commun] son « " + nom + " » :", e.message);
    } finally { _dest = null; }
  }

  // Son continu : un gain (force) puis une sortie située ; la recette y branche ses sources.
  function continu(id, recette) {
    if (!_ac || _continus[id] || typeof recette !== "function") return false;
    const g = _ac.createGain();
    g.gain.value = 0.0001;
    const s = _situer(0, _maitre);
    g.connect(s.entree);
    let r = null;
    try { r = recette(_ac, g); } catch (e) { console.warn("[Commun] son continu « " + id + " » :", e.message); }
    _continus[id] = { g: g, s: s, r: r };
    return true;
  }

  function regler(id, force, angle) {
    const c = _continus[id];
    if (!c || !_ac) return;
    const t = _ac.currentTime, k = Math.max(0, Math.min(1, force || 0));
    c.g.gain.setTargetAtTime(Math.max(0.0001, k), t, 0.08);
    if (!Number.isFinite(angle)) return;
    const a = angle * Math.PI / 180;
    c.s.f.frequency.setTargetAtTime(Math.cos(a) < 0 ? 900 + 4000 * (1 + Math.cos(a)) : 12000, t, 0.08);
    if (c.s.pan) c.s.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, Math.sin(a) * 0.9)), t, 0.08);
  }

  function couper(id) {
    const c = _continus[id];
    if (!c) return;
    delete _continus[id];
    try { if (c.r && typeof c.r.arreter === "function") c.r.arreter(); } catch (e) { /* source déjà arrêtée */ }
    try { c.g.disconnect(); c.s.entree.disconnect(); if (c.s.pan) c.s.pan.disconnect(); } catch (e) { /* idem */ }
  }

  window.KtaAddonsCommun = window.KtaAddonsCommun || {};
  window.KtaAddonsCommun.son = { demarrer: demarrer, arreter: arreter, reveiller: reveiller, etat: etat,
    definir: definir, jouer: jouer, continu: continu, regler: regler, couper: couper };
})();
