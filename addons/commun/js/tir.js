/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// addons/commun/js/tir.js — bibliothèque des add-ons : viser et tirer dans la vue 3D.
// Expose window.KtaAddonsCommun.tir = { cibler(ctx, cibles, o), voit(ctx, a, b, porteeM), viseur(cv, o) }.
// cibler : la cible la plus proche dans l'axe du regard (écart en degrés, ou le gabarit d'un corps de près), à portée,
// ligne de vue libre (ctx.ligneBloquee) → { cible, d } ou null. voit : a voit b (px) à porteeM m, rien entre eux.
// viseur : à la souris (PC), un clic sur la scène la capture (Pointer Lock) ; elle tourne la vue sans bouton
// enfoncé, le clic gauche tire, Échap la rend. La vue 3D n'en sait rien : la souris capturée lui rejoue un glisser
// du doigt (événements synthétiques sur la scène). Rend { liberer(), capte() }.
// 🩸 Les vrais événements de souris sur la scène sont arrêtés en capture pendant la partie, sinon la vue compte un
// deuxième doigt et le glisser rejoué se fige ; le glisser rejoué est toujours clos (pointercancel). L'Échap qui rend
// la souris ne ferme pas la vue (arrêté pendant la capture et juste après).
// Doc : docs/architecture/addons.md (§ Bibliothèque commune)

(function () {
  "use strict";

  const VISEUR = { id: 7332, refus: 3, echapMs: 300 };

  function cibler(ctx, cibles, o) {
    const pos = ctx.pos, sc = ctx.sc, portee = o.portee, ecart = o.ecart, gabarit = o.gabarit || 0.35;
    let best = null, dMin = Infinity;
    cibles.forEach(function (c) {
      const d = Math.hypot(c.x - pos.x, c.y - pos.y) / sc;
      if (d > portee || d >= dMin) return;
      const ang = Math.atan2(c.x - pos.x, -(c.y - pos.y)) * 180 / Math.PI;
      const e = Math.abs(((ang - ctx.cap) % 360 + 540) % 360 - 180);
      const tolere = Math.max(ecart, Math.atan2(gabarit, Math.max(d, 0.1)) * 180 / Math.PI);
      if (e > tolere || (d > 0.6 && ctx.ligneBloquee(pos.x, pos.y, c.x, c.y))) return;
      best = c; dMin = d;
    });
    return best ? { cible: best, d: dMin } : null;
  }

  function voit(ctx, a, b, porteeM) {
    return Math.hypot(a.x - b.x, a.y - b.y) / ctx.sc <= porteeM && !ctx.ligneBloquee(a.x, a.y, b.x, b.y);
  }

  // o = { on(cible, type, f, opt) : écouteur retiré par l'appelant à la fin, tirer(oui) : détente, actif() : partie en
  //   cours, rendu() : souris rendue (message), reveiller() : son }.
  function viseur(cv, o) {
    if (!cv || typeof cv.requestPointerLock !== "function") {
      return { liberer: function () { /* rien de capté */ }, capte: function () { return false; } };
    }
    const v = { x: 0, y: 0, pose: false, rendu: 0, refus: 0 };
    const capte = function () { return document.pointerLockElement === cv; };
    const rejouer = function (type) {
      cv.dispatchEvent(new PointerEvent(type, { pointerId: VISEUR.id, pointerType: "mouse", clientX: v.x, clientY: v.y,
        bubbles: true, cancelable: true }));
    };
    const poser = function () { if (!v.pose) { v.x = 0; v.y = 0; v.pose = true; rejouer("pointerdown"); } };
    const lever = function () { if (v.pose) { v.pose = false; rejouer("pointercancel"); } };
    const souris = function (ev) {
      return ev.isTrusted && ev.pointerType === "mouse" && ev.target === cv && v.refus < VISEUR.refus;
    };
    o.on(window, "pointerdown", function (ev) {
      if (!souris(ev)) return;
      ev.stopPropagation();
      ev.preventDefault();
      if (o.reveiller) o.reveiller();
      if (capte()) { if (ev.button === 0) o.tirer(true); return; }
      if (!o.actif()) return;
      try {
        const r = cv.requestPointerLock();
        if (r && typeof r.catch === "function") r.catch(function () { v.refus++; });
      } catch (err) { v.refus++; }
    }, true);
    o.on(window, "pointerup", function (ev) {
      if (!souris(ev)) return;
      ev.stopPropagation();
      if (capte() && ev.button === 0) o.tirer(false);
    }, true);
    o.on(window, "pointermove", function (ev) {
      if (!souris(ev)) return;
      ev.stopPropagation();
      if (capte() && (ev.movementX || ev.movementY)) {
        poser(); v.x += ev.movementX; v.y += ev.movementY; rejouer("pointermove");
      }
    }, true);
    o.on(document, "pointerlockchange", function () {
      if (capte()) { v.refus = 0; poser(); return; }
      v.rendu = performance.now();
      lever();
      if (o.rendu) o.rendu();
    });
    o.on(window, "keydown", function (ev) {
      if (ev.key !== "Escape" || !(capte() || performance.now() - v.rendu < VISEUR.echapMs)) return;
      ev.stopPropagation();
      ev.preventDefault();
      if (capte()) document.exitPointerLock();
    }, true);
    return { liberer: function () { if (capte()) document.exitPointerLock(); lever(); }, capte: capte };
  }

  window.KtaAddonsCommun = window.KtaAddonsCommun || {};
  window.KtaAddonsCommun.tir = { cibler: cibler, voit: voit, viseur: viseur };
})();
