/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// addons/mkmg/js/remise.js — la remise de l'add-on « mkmg » : à B, entre deux vagues, quelques objets au sol ; le joueur
// en prend un en marchant dessus, il vaut pour la partie. Ici : le tirage des objets, leur place, leur étiquette et
// l'usure qu'ils adoucissent ; les réglages sont dans coeur.js > REGLES.remise, ce que fait un objet pris dans
// coeur.js > _prendre, son maillage et son ramassage dans monde.js (objets de type « remise »).
// Expose window.KtaAddons.mkmgRemise = { offrir, poser, retirer, usure, etiquette }.
// Une seconde arme à choisir serait un objet de plus dans REGLES.remise.objets, rangé par _prendre dans p.seconde.
// Doc : docs/architecture/addons.md

(function () {
  "use strict";

  // Étiquette au-dessus d'un objet : image (px), taille (m), hauteur au-dessus du sol (m), marge sous le plafond (m).
  const ETIQUETTE = { l: 288, h: 92, largeur: 0.95, y: 1, plafond: 0.35 };

  function _plafonne(p, R, nom) { return !R.objets[nom].sansFin && (p.bonus[nom] || 0) >= R.objets[nom].max; }

  // Objets à offrir : `nombre` au hasard parmi ceux qui n'ont pas atteint leur plafond, complétés par un objet sans fin.
  function offrir(p, R) {
    const noms = Object.keys(R.objets), reste = noms.filter(function (n) {
      return !R.objets[n].sansFin && !_plafonne(p, R, n);
    });
    const out = [];
    while (out.length < R.nombre && reste.length) {
      out.push(reste.splice(Math.floor(Math.random() * reste.length), 1)[0]);
    }
    noms.forEach(function (n) { if (R.objets[n].sansFin && out.length < R.nombre) out.push(n); });
    return out;
  }

  // Distance (px) de q au segment a → b.
  function _aSegment(q, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1e-9;
    const k = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l2));
    return Math.hypot(a.x + dx * k - q.x, a.y + dy * k - q.y);
  }

  // Places autour du joueur, devant lui d'abord : un corps y tient, on y va tout droit, et jamais en passant sur un
  // autre objet (sinon une galerie étroite choisirait à la place du joueur). Moins de places que d'objets : tant pis.
  function _places(ctx, R, n) {
    const pos = ctx.pos, sc = ctx.sc, ok = window.KtaAddons.mkmgMonde.placeOk, out = [];
    for (let i = 0; i < R.dists.length && out.length < n; i++) {
      for (let k = 0; k < R.angles.length && out.length < n; k++) {
        const a = (ctx.cap + R.angles[k]) * Math.PI / 180, r = R.dists[i] * sc;
        const q = { x: pos.x + Math.sin(a) * r, y: pos.y - Math.cos(a) * r };
        if (!out.every(function (o) {
          return Math.hypot(o.x - q.x, o.y - q.y) >= R.ecartM * sc && _aSegment(o, pos, q) >= R.cheminM * sc &&
            _aSegment(q, pos, o) >= R.cheminM * sc;
        })) continue;
        if (ok(ctx, q.x, q.y) && !ctx.bloque(pos.x, pos.y, q.x, q.y)) out.push(q);
      }
    }
    return out;
  }

  // Objets posés autour du joueur ; nommer(nom) → { nom, aide } (textes de coeur.js). → les noms posés.
  function poser(p, ctx, R, noms, nommer) {
    const poses = _places(ctx, R, noms.length).map(function (q, i) {
      const t = nommer(noms[i]);
      p.objets.push({ type: "remise", objet: noms[i], x: q.x, y: q.y, prendreM: R.prendreM, nom: t.nom, aide: t.aide });
      return noms[i];
    });
    window.KtaAddons.mkmgMonde.dessiner(p, ctx, false);
    return poses;
  }

  // Objets restants retirés, à ce niveau comme à un niveau quitté pendant la remise.
  function retirer(p) {
    const garder = function (o) {
      if (o.type !== "remise") return true;
      window.KtaAddons.mkmgMonde.retirer(o, false);
      return false;
    };
    p.objets = p.objets.filter(garder);
    Object.keys(p.mondes || {}).forEach(function (n) { p.mondes[n].objets = p.mondes[n].objets.filter(garder); });
  }

  // Usure (endurance, pile) multipliée par `x` à chaque exemplaire pris.
  function usure(p, nom, R) { return Math.pow(R.objets[nom].x, p.bonus[nom] || 0); }

  function _jeton(nom, defaut) {
    return getComputedStyle(document.documentElement).getPropertyValue(nom).trim() || defaut;
  }

  // Nom et effet de l'objet, face à la caméra (une texture et une matière à lui, libérées par monde.js > retirer).
  function etiquette(ctx, o) {
    const T = ctx.THREE, E = ETIQUETTE, cv = document.createElement("canvas"), c = cv.getContext("2d");
    cv.width = E.l; cv.height = E.h;
    c.fillStyle = _jeton("--kta-surface", "black");
    c.fillRect(0, 0, E.l, E.h);
    c.strokeStyle = _jeton("--kta-accent", "white");
    c.lineWidth = 4;
    c.strokeRect(2, 2, E.l - 4, E.h - 4);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = _jeton("--kta-accent-texte", "white");
    c.font = 'bold 36px "KTA Emoji", Arial, sans-serif';
    c.fillText(o.nom, E.l / 2, 30, E.l - 20);
    c.fillStyle = _jeton("--kta-texte", "white");
    c.font = '26px "KTA Emoji", Arial, sans-serif';
    c.fillText(o.aide, E.l / 2, 67, E.l - 20);
    const map = new T.CanvasTexture(cv);
    map.colorSpace = T.SRGBColorSpace;
    const s = new T.Sprite(new T.SpriteMaterial({ map: map, toneMapped: false, fog: false, depthWrite: false }));
    s.scale.set(E.largeur, E.largeur * E.h / E.l, 1);
    const sol = typeof ctx.sol === "function" ? ctx.sol(o.x, o.y) : 0;
    s.position.y = Math.max(0.5, Math.min(E.y, ctx.hauteur - sol - E.plafond));
    return s;
  }

  window.KtaAddons = window.KtaAddons || {};
  window.KtaAddons.mkmgRemise = { offrir: offrir, poser: poser, retirer: retirer, usure: usure, etiquette: etiquette };
})();
