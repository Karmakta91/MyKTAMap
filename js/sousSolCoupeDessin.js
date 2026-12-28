/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolCoupeDessin.js — « Coupe du terrain » (outil Sous-sol) : le dessin, sur un canvas. Le même code sert l'écran et
//   l'image enregistrée : ce qui est montré est ce qui part.
// Expose window.KtaCoupeDessin : teintes(), tracer(ctx, cadre, D, T, t), image(D, T) → Promise<Blob PNG>.
//   D = { L, profil, forages, niveaux } (sousSolCoupeCalcul.js) ; T = textes déjà traduits { axe(grossissement), alti(z),
//   prof(f), ecart(f), niveau(n), titre, legende: [{ forme, jeton (nom d'une teinte ou rang
//   d'un niveau), texte }], notes: [texte], sources: [texte] }.
// ⚠️ contrat : aucune couche de roche entre deux forages. Le terrain est UNE teinte plate : un dégradé ou une trame se
//   lirait comme une couche.
// 🔒 L'image ne reçoit que D et T : ni nom de plan, ni coordonnées (l'appelant ne les y met pas, check-coupe-terrain.js).
// Couleurs : jetons --kta-coupe-* et de la charte, relus à chaque dessin (ils suivent le thème).
// Doc : docs/architecture/vue-osm.md (Outil Sous-sol, Coupe du terrain).

(function () {
  "use strict";

  const C = window.KtaCoupeCalcul;
  if (!C) return;

  const POLICE = '"KTA Emoji", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif';
  const MARGE = { gauche: 38, droite: 12, haut: 18, bas: 24 };
  const LARGEUR_IMAGE = 800, HAUTEUR_COUPE = 430, ECHELLE_IMAGE = 2;

  // → { fond, terre, sol, forage, texte, texte2, grille, niveaux: [4], autre }
  function teintes() {
    const s = getComputedStyle(document.body), lire = function (v) { return s.getPropertyValue(v).trim(); };
    return { fond: lire("--kta-surface"), terre: lire("--kta-coupe-terre"), sol: lire("--kta-ok"), forage: lire("--kta-soussol-forages"),
      texte: lire("--kta-texte"), texte2: lire("--kta-texte-2"), grille: lire("--kta-bordure-forte"), accent: lire("--kta-accent"),
      niveaux: [1, 2, 3, 4].map(function (i) { return lire("--kta-coupe-niv-" + i); }), autre: lire("--kta-texte-3") };
  }
  function teinteNiveau(t, rang) { return t.niveaux[rang] || t.autre; }

  // Dessine la coupe dans `cadre` { x, y, l, h } et rend { x(d), y(z), d(px), haut, bas, ech } pour le repère du doigt.
  function tracer(ctx, cadre, D, T, t) {
    const x0 = cadre.x + MARGE.gauche, x1 = cadre.x + cadre.l - MARGE.droite, y0 = cadre.y + MARGE.haut, y1 = cadre.y + cadre.h - MARGE.bas;
    const ech = C.echelle(D, x1 - x0, y1 - y0);
    const X = function (d) { return x0 + d / D.L * (x1 - x0); };
    const Y = function (z) { return y0 + (ech.zHaut - z) / (ech.zHaut - ech.zBas) * (y1 - y0); };
    const police = function (px, gras) { ctx.font = (gras ? "700 " : "") + px + "px " + POLICE; };

    ctx.save();
    // Terrain et surface, morceau par morceau : là où l'IGN ne sait pas, rien n'est dessiné.
    const morceaux = [];
    let m = null;
    D.profil.forEach(function (p) {
      if (p.z === null) { m = null; return; }
      if (!m) morceaux.push(m = []);
      m.push(p);
    });
    const suivre = function (l) { l.forEach(function (p, i) { ctx[i ? "lineTo" : "moveTo"](X(p.d), Y(p.z)); }); };
    ctx.fillStyle = t.terre;
    morceaux.forEach(function (l) {
      ctx.beginPath(); suivre(l);
      ctx.lineTo(X(l[l.length - 1].d), y1); ctx.lineTo(X(l[0].d), y1); ctx.closePath(); ctx.fill();
    });
    // Altitudes
    police(11); ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.lineWidth = 1;
    ech.graduations.forEach(function (z, i) {
      const y = Y(z);
      ctx.strokeStyle = t.grille; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
      ctx.fillStyle = t.texte2; ctx.fillText(T.alti(z, i === ech.graduations.length - 1), x0 - 5, y);
    });
    ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.strokeStyle = t.sol; ctx.lineWidth = 2.5;
    morceaux.forEach(function (l) { ctx.beginPath(); suivre(l); ctx.stroke(); });
    ctx.lineCap = "butt";

    // Forages : tête sur la surface, pied à leur profondeur ; flèche si le dessin les coupe.
    const poses = [];
    D.forages.forEach(function (f) {
      const z = C.altitudeA(D.profil, f.d);
      if (z === null) return;
      const x = X(f.d), y = Y(z), coupe = !!f.prof && z - f.prof < ech.zBas, yb = f.prof ? (coupe ? y1 - 3 : Y(z - f.prof)) : y;
      ctx.globalAlpha = f.pale ? 0.45 : 1;
      ctx.strokeStyle = ctx.fillStyle = t.forage; ctx.lineWidth = 2.5;
      if (f.prof) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, yb);
        if (coupe) { ctx.moveTo(x - 4, yb - 5); ctx.lineTo(x, yb); ctx.lineTo(x + 4, yb - 5); } else { ctx.moveTo(x - 5, yb); ctx.lineTo(x + 5, yb); }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(x, y, 5.5, 0, 2 * Math.PI); ctx.fillStyle = t.fond; ctx.fill();
      ctx.globalAlpha = f.pale ? 0.45 : 1;
      ctx.beginPath(); ctx.arc(x, y, 4, 0, 2 * Math.PI); ctx.fillStyle = t.forage; ctx.fill();
      ctx.globalAlpha = 1;
      if (f.prof) poses.push({ f: f, x: x, y: yb, coupe: coupe });
    });

    // Galeries : 3 px de large et 5 de haut au moins, sinon une galerie de 2 m disparaît sur une ligne d'un kilomètre.
    const prises = [];            // rectangles déjà écrits ou pleins : une étiquette ne les couvre pas
    const etiquettes = [];
    D.niveaux.forEach(function (n) {
      const c = teinteNiveau(t, n.rang), ya = Y(n.zPlafond), hg = Math.max(5, Y(n.zSol) - ya);
      n.segments.forEach(function (s) {
        const xa = X(s[0]), lg = Math.max(3, X(s[1]) - xa);
        ctx.fillStyle = t.fond; ctx.fillRect(xa - 1, ya - 1, lg + 2, hg + 2);
        ctx.fillStyle = c; ctx.fillRect(xa, ya, lg, hg);
        prises.push([xa - 1, ya - 1, xa + lg + 1, ya + hg + 1]);
      });
      if (n.segments.length) etiquettes.push({ n: n, x: X(n.segments[0][0]), y: ya + hg / 2, fin: X(n.segments[n.segments.length - 1][1]) });
    });

    // Étiquettes : niveaux d'abord, puis forages du plus proche de la ligne au plus loin ; celle qui en couvrirait une
    // autre est tue (le repère et la liste sous le dessin donnent toutes les valeurs).
    const libre = function (r) {
      return r[0] >= x0 - 2 && r[2] <= x1 + 2 && r[1] >= y0 - 14 && r[3] <= y1 + 1 && prises.every(function (p) {
        return r[2] < p[0] || r[0] > p[2] || r[3] < p[1] || r[1] > p[3];
      });
    };
    const ecrire = function (txt, x, y, teinte) {
      ctx.lineWidth = 3.5; ctx.strokeStyle = t.terre; ctx.lineJoin = "round"; ctx.strokeText(txt, x, y);
      ctx.fillStyle = teinte; ctx.fillText(txt, x, y);
    };
    police(11, true); ctx.textBaseline = "middle"; ctx.textAlign = "left";
    etiquettes.forEach(function (e) {
      const txt = T.niveau(e.n), l = ctx.measureText(txt).width;
      const place = [[e.x - l - 6, e.y], [e.fin + 6, e.y], [e.x, e.y - 13], [e.x, e.y + 13]].find(function (p) {
        return libre([p[0], p[1] - 7, p[0] + l, p[1] + 7]);
      });
      if (!place) return;
      ecrire(txt, place[0], place[1], t.texte);
      prises.push([place[0] - 2, place[1] - 8, place[0] + l + 2, place[1] + 8]);
    });
    ctx.textAlign = "center";
    // Un forage pâle ne s'écrit pas sous un forage proche de la ligne : on lirait sa profondeur pour celle du voisin.
    const nets = poses.filter(function (p) { return !p.f.pale; });
    poses.sort(function (a, b) { return a.f.e - b.f.e; }).forEach(function (p) {
      if (p.f.pale && nets.some(function (q) { return Math.abs(q.x - p.x) < 26; })) return;
      const lignes = [T.prof(p.f)].concat(p.f.pale ? [T.ecart(p.f)] : []);
      police(11, !p.f.pale);
      const l = Math.max.apply(null, lignes.map(function (x) { return ctx.measureText(x).width; })), h = lignes.length * 13;
      const x = Math.max(x0 + l / 2, Math.min(x1 - l / 2, p.x));
      const haut = p.coupe || p.y + 5 + h > y1 ? p.y - h - 8 : p.y + 5;
      const dx = p.coupe || haut < p.y ? (x + l + 12 < x1 ? l / 2 + 7 : -l / 2 - 7) : 0;
      const r = [x + dx - l / 2 - 2, haut, x + dx + l / 2 + 2, haut + h];
      if (!libre(r)) return;
      lignes.forEach(function (txt, i) { ecrire(txt, x + dx, haut + 7 + i * 13, i || p.f.pale ? t.texte2 : t.texte); });
      prises.push(r);
    });

    // Bouts, longueur, vraie valeur du grossissement
    ctx.textBaseline = "middle"; ctx.fillStyle = t.texte;
    police(12, true);
    ctx.textAlign = "left"; ctx.fillText("A", x0, y1 + 13);
    ctx.textAlign = "right"; ctx.fillText("B", x1, y1 + 13);
    police(11); ctx.textAlign = "center"; ctx.fillStyle = t.texte2; ctx.fillText(T.axe(ech.grossissement), (x0 + x1) / 2, y1 + 13);
    ctx.restore();
    return { x: X, y: Y, d: function (px) { return Math.max(0, Math.min(D.L, (px - x0) / (x1 - x0) * D.L)); }, haut: y0, bas: y1, ech: ech };
  }

  function _couper(ctx, texte, largeur) {
    const lignes = [];
    let l = "";
    String(texte).split(" ").forEach(function (mot) {
      const essai = l ? l + " " + mot : mot;
      if (l && ctx.measureText(essai).width > largeur) { lignes.push(l); l = mot; } else l = essai;
    });
    return lignes.concat(l);
  }

  // Image à enregistrer : titre, coupe, légende, avertissement, sources. Dans le thème affiché.
  function image(D, T) {
    const t = teintes(), cv = document.createElement("canvas"), ctx = cv.getContext("2d"), bord = 24, utile = LARGEUR_IMAGE - 2 * bord;
    const blocs = [];
    let h = bord + 34 + HAUTEUR_COUPE + 14;
    const ajouter = function (texte, taille, teinte, cle) {
      ctx.font = taille + "px " + POLICE;
      const l = _couper(ctx, texte, utile - (cle ? 26 : 0)), haut = Math.round(taille * 1.45);
      blocs.push({ l: l, taille: taille, teinte: teinte, cle: cle, y: h, haut: haut });
      h += l.length * haut + 6;
    };
    T.legende.forEach(function (x) { ajouter(x.texte, 15, t.texte, x); });
    h += 6;
    T.notes.forEach(function (x) { ajouter(x, 14, t.texte2); });
    h += 4;
    T.sources.forEach(function (x) { ajouter(x, 12.5, t.texte2); });
    cv.width = LARGEUR_IMAGE * ECHELLE_IMAGE; cv.height = Math.ceil((h + bord - 6) * ECHELLE_IMAGE);
    ctx.scale(ECHELLE_IMAGE, ECHELLE_IMAGE);
    ctx.fillStyle = t.fond; ctx.fillRect(0, 0, LARGEUR_IMAGE, h + bord);
    ctx.fillStyle = t.texte; ctx.font = "700 20px " + POLICE; ctx.textBaseline = "top"; ctx.fillText(T.titre, bord, bord);
    tracer(ctx, { x: bord, y: bord + 34, l: utile, h: HAUTEUR_COUPE }, D, T, t);
    ctx.textAlign = "left"; ctx.textBaseline = "top";
    blocs.forEach(function (b) {
      if (b.cle) _cle(ctx, t, b.cle, bord + 8, b.y + b.haut / 2 - 1);
      ctx.font = b.taille + "px " + POLICE; ctx.fillStyle = b.teinte;
      b.l.forEach(function (x, i) { ctx.fillText(x, bord + (b.cle ? 26 : 0), b.y + i * b.haut); });
    });
    return new Promise(function (resolve, reject) {
      cv.toBlob(function (b) { if (b) resolve(b); else reject(new Error("[Coupe] image refusée par le navigateur")); }, "image/png");
    });
  }
  // Repère de légende : la forme de ce qu'il désigne, comme dans la page (.kta-coupe-cle).
  function _cle(ctx, t, x, cx, cy) {
    ctx.fillStyle = typeof x.jeton === "number" ? teinteNiveau(t, x.jeton) : t[x.jeton];
    if (x.forme === "trait") ctx.fillRect(cx - 8, cy - 1.5, 16, 3);
    else if (x.forme === "rond") { ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 2 * Math.PI); ctx.fill(); }
    else ctx.fillRect(cx - 7, cy - 4, 14, 8);
  }

  window.KtaCoupeDessin = { teintes: teintes, tracer: tracer, image: image };
})();
