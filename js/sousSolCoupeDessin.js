/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolCoupeDessin.js — « Coupe du terrain » (outil Sous-sol) : le dessin, sur un canvas. Le même code sert l'écran et
//   l'image enregistrée : ce qui est montré est ce qui part.
// Expose window.KtaCoupeDessin : teintes(), tracer(ctx, cadre, D, T, t, vue), image(D, T, vue) → Promise<Blob PNG>.
//   D = { L, profil, forages, points, niveaux, fond } : sousSolCoupeCalcul.js, et sousSolCouches.js pour `fond` ([{ d, c }] | null) ; un forage
//   décrit porte `passes`, `rangs` (formation de chaque passe, null = non classée), `vides`, `marques` (la passe dit un vide). T = textes
//   déjà traduits { axe(grossissement), alti(z), prof(f), ecart(f), niveau(n), titre, legende: [{ forme, jeton (nom d'une teinte ou
//   rang d'un niveau), texte }], formations: [{ rang, texte }], notes: [texte], sources: [texte] }.
//   vue = { fond (montrer les couches supposées), dabord : forage ou point à dessiner même si la place manque }.
// ⚠️ contrat : pleine couleur = vu dans un forage ; pâle à limites en tireté = SUPPOSÉ entre deux forages ; terrain uni = rien
//   n'est connu. Carrière, cavité, mouvement de terrain : la forme et la teinte de la carte, posée SUR la ligne du sol, jamais dessous.
//   Une formation porte son numéro de légende : la couleur ne dit jamais seule laquelle c'est.
// 🔒 L'image ne reçoit que D et T : ni nom de plan, ni coordonnées (l'appelant ne les y met pas, check-coupe-terrain.js).
// Couleurs : jetons --kta-coupe-* et de la charte, relus à chaque dessin (ils suivent le thème).
// Doc : docs/architecture/vue-osm.md (Outil Sous-sol, Coupe du terrain).

(function () {
  "use strict";

  const C = window.KtaCoupeCalcul;
  if (!C) return;

  const POLICE = '"KTA Emoji", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif';
  const MARGE = { gauche: 38, droite: 12, haut: 18, bas: 24 };
  const LARGEUR_IMAGE = 1000, HAUTEUR_COUPE = 520, ECHELLE_IMAGE = 2;
  const PALE = 0.5;             // opacité du fond supposé
  const N_COUCHES = 15;

  // → { fond, terre, sol, forage, texte, texte2, grille, niveaux: [4], autre, couches: [15] }
  function teintes() {
    const s = getComputedStyle(document.body), lire = function (v) { return s.getPropertyValue(v).trim(); };
    return { fond: lire("--kta-surface"), terre: lire("--kta-coupe-terre"), sol: lire("--kta-ok"), forage: lire("--kta-soussol-forages"),
      texte: lire("--kta-texte"), texte2: lire("--kta-texte-2"), grille: lire("--kta-bordure-forte"),
      points: { carrieres: lire("--kta-soussol-carrieres"), mouvements: lire("--kta-soussol-mouvements"), cavites: lire("--kta-soussol-cavites") },
      niveaux: [1, 2, 3, 4].map(function (i) { return lire("--kta-coupe-niv-" + i); }), autre: lire("--kta-texte-3"),
      nonClasse: lire("--kta-couche-sans"), trait: lire("--kta-couche-trait"),
      couches: Array.from({ length: N_COUCHES }, function (_, i) { return lire("--kta-couche-" + (i + 1)); }) };
  }
  function teinteNiveau(t, rang) { return t.niveaux[rang] || t.autre; }

  // Fond supposé : une bande par formation, limites en tireté. Rien n'est dessiné entre deux colonnes dont l'une ne sait pas.
  function _fond(ctx, D, t, X, Y) {
    const l = D.fond, n = l[0].c.length;
    const bandes = function (k) {
      const r = [];
      let b = null;
      l.forEach(function (q) {
        const c = q.c[k];
        if (!c) { b = null; return; }
        if (!b) r.push(b = []);
        b.push({ x: X(q.d), t: Y(c.t), b: Y(c.b), lt: c.lt, e: c.t - c.b });
      });
      return r.filter(function (x) { return x.length > 1; });
    };
    const toutes = Array.from({ length: n }, function (_, k) { return bandes(k); });
    ctx.globalAlpha = PALE;
    toutes.forEach(function (r, k) {
      ctx.fillStyle = t.couches[k];
      r.forEach(function (b) {
        ctx.beginPath();
        b.forEach(function (p, i) { ctx[i ? "lineTo" : "moveTo"](p.x, p.t); });
        for (let i = b.length - 1; i >= 0; i--) ctx.lineTo(b[i].x, b[i].b);
        ctx.closePath(); ctx.fill();
      });
    });
    ctx.globalAlpha = 1;
    ctx.strokeStyle = t.trait; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
    toutes.forEach(function (r) {
      r.forEach(function (b) {
        ctx.beginPath();
        let leve = true;
        b.forEach(function (p) {
          if (!p.lt || p.e < 0.05) { leve = true; return; }
          ctx[leve ? "moveTo" : "lineTo"](p.x, p.t);
          leve = false;
        });
        ctx.stroke();
      });
    });
    ctx.setLineDash([]);
    return toutes;
  }
  // Hachures en biais dans un rectangle, sans motif d'image : `croix` les double dans l'autre sens.
  function _hachurer(ctx, x, y, l, h, pas, croix) {
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, l, h); ctx.clip();
    ctx.beginPath();
    for (let k = -h; k < l + h; k += pas) {
      ctx.moveTo(x + k, y + h); ctx.lineTo(x + k + h, y);
      if (croix) { ctx.moveTo(x + k, y); ctx.lineTo(x + k + h, y + h); }
    }
    ctx.stroke();
    ctx.restore();
  }
  function _boiteVide(ctx, t, x, y, l, h) {
    ctx.fillStyle = t.fond; ctx.fillRect(x, y, l, h);
    ctx.strokeStyle = t.texte; ctx.lineWidth = 1; _hachurer(ctx, x, y, l, h, 4, true);
    ctx.lineWidth = 1.5; ctx.strokeRect(x, y, l, h);
  }
  // Colonne d'un forage décrit : pleine couleur par formation, hachures grises sans formation, vides quadrillés, triangle à côté
  // d'une passe qui parle d'un vide.
  function _colonne(ctx, t, f, x, l, Y, y1) {
    const g = x - l / 2, z = function (m) { return Math.min(y1, Y(f.z - m)); };
    const yt = z(0), yb = Math.min(y1, Y(f.z - Math.max(f.prof || 0, f.passes[f.passes.length - 1].b)));
    ctx.fillStyle = t.fond; ctx.fillRect(g - 1.5, yt - 1, l + 3, yb - yt + 2);
    f.passes.forEach(function (p, i) {
      const a = z(p.a), h = z(p.b) - a, r = f.rangs[i];
      if (h <= 0) return;
      if (r === null) {
        ctx.fillStyle = t.terre; ctx.fillRect(g, a, l, h);
        ctx.strokeStyle = t.nonClasse; ctx.lineWidth = 1; _hachurer(ctx, g, a, l, h, 4);
      } else { ctx.fillStyle = t.couches[r]; ctx.fillRect(g, a, l, h + 0.3); }
      if (h >= 5 && i) { ctx.strokeStyle = t.fond; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(g, a); ctx.lineTo(g + l, a); ctx.stroke(); }
    });
    ctx.strokeStyle = t.texte; ctx.lineWidth = 1; ctx.strokeRect(g - 0.5, yt - 0.5, l + 1, yb - yt + 1);
    f.vides.forEach(function (v) {
      const a = z(v.toit), h = Math.max(5, z(v.sol) - a);
      if (a < y1 - 2) _boiteVide(ctx, t, g - 1.5, a, l + 3, h);
    });
    f.passes.forEach(function (p, i) {
      if (!f.marques[i]) return;
      const y = (z(p.a) + z(p.b)) / 2;
      if (y > y1 - 4) return;
      ctx.beginPath(); ctx.moveTo(g - 2.5, y); ctx.lineTo(g - 9.5, y - 4.5); ctx.lineTo(g - 9.5, y + 4.5); ctx.closePath();
      ctx.fillStyle = t.texte; ctx.fill(); ctx.strokeStyle = t.fond; ctx.lineWidth = 1; ctx.stroke();
    });
    return { haut: yt, bas: yb };
  }
  // Repère d'un point posé au sol : carré, goutte ou losange, comme sur la carte (.kta-soussol-forme), cerné du fond.
  function _formeSol(ctx, t, c, x, y) {
    const r = 5.5;
    ctx.save();
    ctx.translate(x, y);
    if (c !== "carrieres") ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    if (c === "mouvements") { ctx.moveTo(-r, -r); ctx.lineTo(0, -r); ctx.arc(0, 0, r, -Math.PI / 2, Math.PI); ctx.closePath(); }
    else ctx.rect(-r, -r, 2 * r, 2 * r);
    ctx.lineWidth = 3; ctx.strokeStyle = t.fond; ctx.lineJoin = "round"; ctx.stroke();
    ctx.fillStyle = t.points[c]; ctx.fill();
    ctx.restore();
  }
  // Points au sol qui ont leur place, du plus proche de la ligne au plus loin ; `dabord` avant tous.
  function _choisirSol(D, X, dabord) {
    const l = [];
    D.points.filter(function (p) { return C.altitudeA(D.profil, p.d) !== null; })
      .sort(function (a, b) { return (b === dabord) - (a === dabord) || a.e - b.e; }).forEach(function (p) {
        if (l.every(function (q) { return Math.abs(X(q.d) - X(p.d)) >= 13; })) l.push(p);
      });
    return l;
  }
  // Forages qui ont leur place : les décrits d'abord, du plus proche de la ligne au plus loin, puis les autres dans les trous ;
  // `dabord` avant tous.
  function _choisir(D, X, large, dabord) {
    const pris = [], l = [];
    const essayer = function (f, demi) {
      const x = X(f.d);
      if (pris.some(function (q) { return Math.abs(q.x - x) < q.demi + demi + 2; })) return;
      pris.push({ x: x, demi: demi });
      l.push(f);
    };
    const tri = function (decrit) {
      return D.forages.filter(function (f) { return f !== dabord && !!f.passes === decrit; }).sort(function (a, b) { return a.e - b.e; });
    };
    if (D.forages.indexOf(dabord) >= 0) essayer(dabord, dabord.passes ? large / 2 + 1 : 4);
    tri(true).forEach(function (f) { essayer(f, large / 2 + 1); });
    // Sans aucune couche connue, tous les forages sont dessinés, quitte à se toucher.
    if (D.forages.some(function (f) { return f.passes; })) tri(false).forEach(function (f) { essayer(f, 4); }); else return D.forages;
    return l;
  }

  // Dessine la coupe dans `cadre` { x, y, l, h } et rend { x(d), y(z), d(px), ySol(d), haut, bas, ech, dessines, points, large } pour le repère du
  // doigt ; `ySol` : centre du repère d'un point posé au sol.
  function tracer(ctx, cadre, D, T, t, vue) {
    const x1 = cadre.x + cadre.l - MARGE.droite, y0 = cadre.y + MARGE.haut, y1 = cadre.y + cadre.h - MARGE.bas;
    let x0 = cadre.x + MARGE.gauche, ech = C.echelle(D, x1 - x0, y1 - y0);
    const police = function (px, gras) { ctx.font = (gras ? "700 " : "") + px + "px " + POLICE; };
    const alti = function (z, i) { return T.alti(z, i === ech.graduations.length - 1); };
    // Marge élargie si un nombre n'y tient pas (« 1 200 m » se lirait « 200 m »).
    police(11);
    const besoin = Math.ceil(Math.max.apply(null, ech.graduations.map(function (z, i) { return ctx.measureText(alti(z, i)).width; }))) + 7;
    if (besoin > MARGE.gauche) { x0 = cadre.x + besoin; ech = C.echelle(D, x1 - x0, y1 - y0); }
    const X = function (d) { return x0 + d / D.L * (x1 - x0); };
    const Y = function (z) { return y0 + (ech.zHaut - z) / (ech.zHaut - ech.zBas) * (y1 - y0); };

    const large = Math.round(Math.max(9, Math.min(16, (x1 - x0) / 45))), dabord = vue && vue.dabord;
    const dessines = _choisir(D, X, large, dabord), points = _choisirSol(D, X, dabord);
    const ySol = function (d) { return Y(C.altitudeA(D.profil, d)) - 9; };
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
    let bandes = null;
    if (D.fond && D.fond.length > 1 && vue && vue.fond) {
      ctx.save();
      ctx.beginPath(); ctx.rect(x0, y0 - MARGE.haut, x1 - x0, y1 - y0 + MARGE.haut); ctx.clip();
      bandes = _fond(ctx, D, t, X, Y);
      ctx.restore();
    }
    // Altitudes
    police(11); ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.lineWidth = 1;
    ech.graduations.forEach(function (z, i) {
      const y = Y(z);
      ctx.strokeStyle = t.grille; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
      ctx.fillStyle = t.texte2; ctx.fillText(alti(z, i), x0 - 5, y);
    });
    ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.strokeStyle = t.sol; ctx.lineWidth = 2.5;
    morceaux.forEach(function (l) { ctx.beginPath(); suivre(l); ctx.stroke(); });
    ctx.lineCap = "butt";

    // Forages : tête sur la surface, pied à leur profondeur ; flèche si le dessin les coupe.
    const poses = [];
    dessines.forEach(function (f) {
      const z = C.tete(D, f);
      if (z === null) return;
      if (f.passes) {
        const r = _colonne(ctx, t, f, X(f.d), large, Y, y1);
        poses.push({ f: f, x: X(f.d), y: r.bas, coupe: r.bas >= y1 - 0.5, haut: r.haut });
        return;
      }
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
    poses.forEach(function (p) { if (p.f.passes) prises.push([p.x - large / 2 - 1, p.haut, p.x + large / 2 + 1, p.y]); });
    // Posés sur le sol, les plus proches de la ligne par-dessus.
    points.slice().reverse().forEach(function (p) {
      const x = X(p.d), y = ySol(p.d);
      ctx.globalAlpha = p.pale ? 0.45 : 1;
      _formeSol(ctx, t, p.o.c, x, y);
      ctx.globalAlpha = 1;
      prises.push([x - 9, y - 9, x + 9, y + 9]);
    });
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
    const pourNumeros = function () { if (bandes) _numeros(ctx, bandes, t, x0, x1, y1, libre, ecrire, prises); };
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

    police(11, true); ctx.textAlign = "center";
    pourNumeros();

    // Bouts, longueur, vraie valeur du grossissement
    ctx.textBaseline = "middle"; ctx.fillStyle = t.texte;
    police(12, true);
    ctx.textAlign = "left"; ctx.fillText("A", x0, y1 + 13);
    ctx.textAlign = "right"; ctx.fillText("B", x1, y1 + 13);
    police(11); ctx.textAlign = "center"; ctx.fillStyle = t.texte2; ctx.fillText(T.axe(ech.grossissement), (x0 + x1) / 2, y1 + 13);
    ctx.restore();
    return { x: X, y: Y, d: function (px) { return Math.max(0, Math.min(D.L, (px - x0) / (x1 - x0) * D.L)); }, ySol: ySol, haut: y0, bas: y1, ech: ech,
      dessines: dessines, points: points, large: large };
  }
  // Numéro de chaque formation du fond, là où sa bande est la plus épaisse, environ tous les 240 px.
  function _numeros(ctx, bandes, t, x0, x1, y1, libre, ecrire, prises) {
    const n = Math.max(1, Math.round((x1 - x0) / 240)), pas = (x1 - x0) / n;
    bandes.forEach(function (r, k) {
      let dernier = -Infinity;
      for (let i = 0; i < n; i++) {
        let mieux = null;
        r.forEach(function (b) {
          b.forEach(function (p) {
            if (p.x < dernier + 120 || p.x < x0 + i * pas || p.x > x0 + (i + 1) * pas) return;
            const bas = Math.min(p.b, y1), h = bas - p.t, y = (p.t + bas) / 2;
            if (h < 12 || (mieux && h <= mieux.h) || !libre([p.x - 9, y - 6, p.x + 9, y + 6])) return;
            mieux = { x: p.x, y: y, h: h };
          });
        });
        if (!mieux) continue;
        dernier = mieux.x;
        ecrire(String(k + 1), mieux.x, mieux.y, t.texte);
        prises.push([mieux.x - 9, mieux.y - 7, mieux.x + 9, mieux.y + 7]);
      }
    });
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
  function image(D, T, vue) {
    const t = teintes(), cv = document.createElement("canvas"), ctx = cv.getContext("2d"), bord = 24, utile = LARGEUR_IMAGE - 2 * bord;
    const blocs = [];
    let h = bord + 34 + HAUTEUR_COUPE + 14;
    // Formations en deux colonnes, de la plus jeune à la plus vieille, comme dans la page.
    const moitie = Math.ceil(T.formations.length / 2), hf = h;
    T.formations.forEach(function (x, i) {
      const col = i >= moitie ? 1 : 0;
      blocs.push({ l: [x.texte], taille: 14, teinte: t.texte, cle: { forme: "couche", rang: x.rang }, x: bord + col * utile / 2, y: hf + (i - col * moitie) * 23, haut: 21 });
    });
    if (moitie) h += moitie * 23 + 8;
    const ajouter = function (texte, taille, teinte, cle) {
      ctx.font = taille + "px " + POLICE;
      const l = _couper(ctx, texte, utile - (cle ? 26 : 0)), haut = Math.round(taille * 1.45);
      blocs.push({ l: l, taille: taille, teinte: teinte, cle: cle, x: bord, y: h, haut: haut });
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
    tracer(ctx, { x: bord, y: bord + 34, l: utile, h: HAUTEUR_COUPE }, D, T, t, { fond: !!vue && vue.fond });
    ctx.textAlign = "left"; ctx.textBaseline = "top";
    blocs.forEach(function (b) {
      if (b.cle) _cle(ctx, t, b.cle, b.x + 9, b.y + b.haut / 2 - 2);
      ctx.font = b.taille + "px " + POLICE; ctx.fillStyle = b.teinte;
      b.l.forEach(function (x, i) { ctx.fillText(x, b.x + (b.cle ? 26 : 0), b.y + i * b.haut); });
    });
    return new Promise(function (resolve, reject) {
      cv.toBlob(function (b) { if (b) resolve(b); else reject(new Error("[Coupe] image refusée par le navigateur")); }, "image/png");
    });
  }
  // Repère de légende : la forme de ce qu'il désigne, comme dans la page (.kta-coupe-cle, .kta-soussol-forme).
  function _cle(ctx, t, x, cx, cy) {
    if (t.points[x.forme]) { _formeSol(ctx, t, x.forme, cx, cy); return; }
    if (x.forme === "couche" || x.forme === "sans" || x.forme === "vide" || x.forme === "uni") {
      const l = 18, h = 13, gx = cx - l / 2, gy = cy - h / 2;
      if (x.forme === "vide") { _boiteVide(ctx, t, gx, gy, l, h); return; }
      ctx.fillStyle = x.forme === "couche" ? t.couches[x.rang] : t.terre; ctx.fillRect(gx, gy, l, h);
      if (x.forme === "sans") { ctx.strokeStyle = t.nonClasse; ctx.lineWidth = 1; _hachurer(ctx, gx, gy, l, h, 4); }
      ctx.strokeStyle = t.texte; ctx.lineWidth = 0.8; ctx.strokeRect(gx, gy, l, h);
      return;
    }
    ctx.fillStyle = typeof x.jeton === "number" ? teinteNiveau(t, x.jeton) : t[x.jeton];
    if (x.forme === "trait") ctx.fillRect(cx - 8, cy - 1.5, 16, 3);
    else if (x.forme === "rond") { ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 2 * Math.PI); ctx.fill(); }
    else ctx.fillRect(cx - 7, cy - 4, 14, 8);
  }

  window.KtaCoupeDessin = { teintes: teintes, tracer: tracer, image: image };
})();
