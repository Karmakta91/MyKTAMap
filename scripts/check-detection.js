#!/usr/bin/env node
/*
 * MyKTAMap — check-detection.js
 * Garde-fou BLOQUANT du moteur de détection des structures (js/ktaDetection.js), en Node, sur des images
 * FABRIQUÉES ici (aucune image de plan réel, rien de data/).
 *
 * Ce qu'il garantit : formes retrouvées à la simplification près (carré, rectangle, L, polygone oblique), aire
 * exacte (contour sur les bords des pixels), classes de couleur séparées (orange / gris) et tolérance au bruit
 * de compression, moucheté et contours creux retirés par l'ouverture, aire minimale, pastille posée sur une
 * masse sans effet, piliers collés fusionnés (limite connue), masse à cheval sur deux blocs rendue UNE fois, masse
 * plus grande que la marge signalée et jamais coupée, masse coupée par le cadre demandé rendue entière, lecture
 * à résolution réduite, réglages en mètres, annulation, worker (message → résultat). Fronts : trait droit et en L,
 * trait de la couleur d'un pilier (le pilier reste une masse, le trait ne le traverse pas), ergot, bruit, trait sur
 * plusieurs blocs raccordé, pilier de la couleur du trait écarté par la taille (reste retiré du trait) ; passe
 * mixte (pilier clair cerné + front fin) : traits entiers à toute taille, sur petits blocs aussi, cerne du pilier
 * gardé qui n'est pas un front, rendu aux fronts quand un curseur écarte le pilier.
 * Exemple touché mesuré (aire, épaisseur, étalement, écart au fond), réglages déduits ;
 * scène brune (piliers de 6 à 50 px, bruit, dégradé, filigrane, flou) : ≥ 90 % avec 3 touchers, contre-épreuve
 * sur les réglages d'avant (la majorité ratée) ; scène bleue à bandes de galerie soudées : tous les piliers sans
 * curseur, aucune bande posée, contre-épreuves sans le critère des bandes (< 70 %) et sans la traversée ; pilier
 * allongé gardé ; case « Retirer les bandes » : pilier 800 × 150 entier (contre-épreuve sans bout libre : éclats),
 * cou étroit retiré, cou épais gardé (contre-épreuve sans règle du cou), bande fine entre deux piliers allongés
 * effacée et piliers entiers (contre-épreuve : cou toujours gardé → soudés), deux piliers parallèles reliés par une
 * bande séparés (contre-épreuve sans l'étranglement), chaîne coudée de trois masses à cous épais entière
 * (contre-épreuve sans la direction) ; cadre de page (liseré de 2 px) écarté des fronts, pilier cerné de pointillés
 * sorti en pilier ou en front fermé, ligne de points ouverte et trame ignorées (contre-épreuves sans le cadre, sans
 * les anneaux de points) ; front et mur en trait de la couleur
 * des piliers (contre-épreuve sans la limite du bout libre : mur posé en pilier) ; pipette sur un trait de 2 px,
 * un coin de pilier, le fond ; scènes « fond blanc »
 * (piliers blancs ou gris clair cernés d'un trait, taille maximale, contre-épreuve sans elle) ; plan au trait (piliers
 * blancs cernés de 5 à 34 px, galeries blanches, chiffres et texte, filigrane, flou, bruit) : pipette au bord des
 * petits piliers = leur intérieur, réglages déduits ≥ 90 % et ≤ 5 % de morceaux de galerie, contre-épreuves (seul
 * pixel le plus encré, ancien plafond de tolérance) ; recalcul sur les blocs gardés sans relecture.
 * Remplir au clic : pilier cerné droit ou oblique rempli au MILIEU du trait (≤ 1 px), mur partagé coupé au milieu,
 * chiffre dedans englobé, trous de 1 et 2 px fermés, 3 et 4 px refusés, bord de l'image ou de la région lue refusé,
 * plafond (quart de la région lue, ou donné) refusé, toucher sur le trait refusé, bruit, échelle 0,5, pilier plein ;
 * plafond selon l'appareil (téléphone 80 m, ordinateur 200 m, × 2 après Réessayer), masse de 120 m acceptée, trait
 * troué toujours refusé au maximum, en pleine résolution comme à 0,5 (sans fermeture) ; remplir dans le worker.
 * Remplir au clic sur un front (suivreTrait) : front droit, coudé, carrefours en T et en X (arrêt au carrefour),
 * front qui touche un pilier plein (arrêt à son bord), trait de rappel de 1 px en travers (pas de carrefour), toucher
 * sur le fond ou le pilier refusé, raccord EXACT du toucher suivant sur le front posé (jamais modifié), doublon
 * refusé, affiner sur un bord dentelé, échelle 0,5, front coupé par le bord du bloc (bout « bord », 3 à 8 px) ;
 * contre-épreuves sans retrait des masses, sans filtre des traits
 * fins, sans existant (aucune accroche).
 * Contre-épreuves (sabotages) : remplissage sans fermeture (le trou de 1 px fuit), sans marge, sans ouverture,
 * sans dédoublonnage des blocs, sans comblement des trous,
 * sans classe de masse (squelette du pilier dans le trait), sans raccord des traits → le contrôle rougit.
 *
 * Usage : node scripts/check-detection.js   (exit 1 si un contrôle échoue)
 */
"use strict";

const fs = require("fs");
const vm = require("vm");
const path = require("path");
const D = require(path.join(__dirname, "..", "js", "ktaDetection.js"));

let ko = 0;
const t = (n, c, detail) => {
  console.log((c ? "✅" : "❌") + " " + n + (!c && detail !== undefined ? " " + JSON.stringify(detail) : ""));
  if (!c) ko++;
};

const ORANGE = [255, 153, 51], GRIS = [150, 150, 150], NOIR = [20, 20, 20], BLANC = [255, 255, 255];
const CLASSES = [{ id: "a", couleurs: [ORANGE], tolerance: 14 }, { id: "b", couleurs: [GRIS], tolerance: 10 }];

// ── Image fabriquée : fond blanc, primitives remplies au pixel près ──
function image(W, H) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) { data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 255; data[i * 4 + 3] = 255; }
  const img = {
    W, H, data,
    px(x, y, c) {
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const k = (y * W + x) * 4; data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2];
    },
    rect(x, y, w, h, c) {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) img.px(i, j, c);
      return img;
    },
    // polygone rempli (règle pair-impair, centre de pixel)
    poly(pts, c) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const cx = x + 0.5, cy = y + 0.5; let dedans = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j];
          if ((yi > cy) !== (yj > cy) && cx < (xj - xi) * (cy - yi) / (yj - yi) + xi) dedans = !dedans;
        }
        if (dedans) img.px(x, y, c);
      }
      return img;
    },
    anneau(x, y, w, h, ep, c) {
      img.rect(x, y, w, ep, c); img.rect(x, y + h - ep, w, ep, c);
      img.rect(x, y, ep, h, c); img.rect(x + w - ep, y, ep, h, c); return img;
    },
    disque(cx, cy, r, c) {
      for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++)
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) img.px(x, y, c);
      return img;
    },
    // bruit déterministe ± a sur chaque canal (compression JPEG)
    bruit(a) {
      let g = 12345;
      for (let i = 0; i < W * H * 4; i++) {
        if (i % 4 === 3) continue;
        g = (g * 1103515245 + 12345) & 0x7fffffff;
        data[i] = Math.max(0, Math.min(255, data[i] + ((g % (2 * a + 1)) - a)));
      }
      return img;
    }
  };
  return img;
}
// lireBloc d'une image fabriquée, à l'échelle e (plus proche voisin)
function lecteur(img) {
  return function (x, y, w, h, e) {
    const bw = Math.max(1, Math.round(w * e)), bh = Math.max(1, Math.round(h * e));
    const out = new Uint8ClampedArray(bw * bh * 4);
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
      const sx = Math.min(img.W - 1, Math.floor(x + (i + 0.5) / e));
      const sy = Math.min(img.H - 1, Math.floor(y + (j + 0.5) / e));
      const s = (sy * img.W + sx) * 4, d = (j * bw + i) * 4;
      out[d] = img.data[s]; out[d + 1] = img.data[s + 1]; out[d + 2] = img.data[s + 2]; out[d + 3] = img.data[s + 3];
    }
    return Promise.resolve({ data: out, w: bw, h: bh });
  };
}
// Image entière en bloc (mesure d'un exemple).
function lecteurSync(img) { return { data: img.data, w: img.W, h: img.H }; }

// Bord bruité d'un polygone (plan de mauvaise qualité) : chaque bord du trait (ou de la masse) s'écarte du bord idéal
// de ± amp px, valeur tirée tous les `pas` px le long du contour (graine fixe : planche reproductible).
// mode "trait" : trait de `ep` px centré sur le contour ; mode "masse" : intérieur plein jusqu'au bord bruité.
function bordBruite(img, poly, mode, couleur, o) {
  const ep = o.ep || 6, amp = o.amp === undefined ? 2 : o.amp, pas = o.pas || 3, graine = o.graine || 7;
  const n = poly.length, cumul = [];
  let tot = 0;
  for (let i = 0; i < n; i++) {
    cumul.push(tot);
    const a = poly[i], b = poly[(i + 1) % n];
    tot += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const hasard = k => {
    let g = (k * 2654435761 + graine * 97) >>> 0;
    g = Math.imul(g ^ (g >>> 13), 1274126177) >>> 0;
    return ((g ^ (g >>> 16)) >>> 0) / 4294967296;
  };
  const bruit = (s, c) => Math.round((hasard(Math.floor(s / pas) * 2 + c) * 2 - 1) * amp);
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]), M = ep + amp + 2;
  for (let y = Math.floor(Math.min(...ys) - M); y <= Math.max(...ys) + M; y++) {
    for (let x = Math.floor(Math.min(...xs) - M); x <= Math.max(...xs) + M; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      let best = Infinity, s = 0, dedans = false;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const a = poly[i], b = poly[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
        const u = Math.max(0, Math.min(1, ((cx - a[0]) * dx + (cy - a[1]) * dy) / L2));
        const d = Math.hypot(cx - a[0] - u * dx, cy - a[1] - u * dy);
        if (d < best) { best = d; s = cumul[i] + u * Math.sqrt(L2); }
        const [xi, yi] = poly[i], [xj, yj] = poly[j];
        if ((yi > cy) !== (yj > cy) && cx < (xj - xi) * (cy - yi) / (yj - yi) + xi) dedans = !dedans;
      }
      const sd = dedans ? -best : best;
      const plein = mode === "masse" ? sd <= bruit(s, 1) : sd >= -ep / 2 + bruit(s, 0) && sd <= ep / 2 + bruit(s, 1);
      if (plein) img.px(x, y, couleur);
    }
  }
  return img;
}

// Scène brune (imite un plan peu détaillé, non calibré) : beaucoup de piliers de 6 à 12 px, des moyens, quelques
// gros, contour noir, dégradé de couleur, filigrane clair semi-transparent, bruit ± 20, flou 3 × 3.
function sceneBrune() {
  const W = 700, H = 460, img = image(W, H), vrais = [];
  let g = 11;
  const al = () => { g = (g * 16807) % 2147483647; return g / 2147483647; };
  for (let y = 20; y < H - 60; y += 46) for (let x = 20; x < W - 60; x += 46) {
    const r = al(), w = r < 0.5 ? 6 + al() * 6 : r < 0.9 ? 14 + al() * 16 : 40 + al() * 10;
    vrais.push({ x, y, w: Math.round(w), h: Math.round(w * (0.8 + al() * 0.8)) });
  }
  const f = new Float32Array(W * H * 3).fill(255);
  const poser = (i, j, c) => {
    if (i < 0 || j < 0 || i >= W || j >= H) return;
    const k = (j * W + i) * 3;
    f[k] = c[0]; f[k + 1] = c[1]; f[k + 2] = c[2];
  };
  vrais.forEach((p) => {
    for (let j = p.y - 2; j < p.y + p.h + 2; j++) for (let i = p.x - 2; i < p.x + p.w + 2; i++) {
      const dedans = i >= p.x && i < p.x + p.w && j >= p.y && j < p.y + p.h, t = (i / W) * 40 - 20;
      poser(i, j, dedans ? [150 + t, 90 + t * 0.6, 40 + t * 0.3] : [30, 30, 30]);
    }
  });
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!(((i + j) % 160 < 14) || ((i - j + 2000) % 220 < 14))) continue;
    const k = (j * W + i) * 3;
    for (let c = 0; c < 3; c++) f[k + c] = f[k + c] * 0.7 + 225 * 0.3;
  }
  let h = 7;
  for (let i = 0; i < f.length; i++) { h = (h * 1103515245 + 12345) & 0x7fffffff; f[i] += (h % 41) - 20; }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) for (let c = 0; c < 3; c++) {
    let s = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = i + dx, y = j + dy;
      if (x >= 0 && y >= 0 && x < W && y < H) { s += f[(y * W + x) * 3 + c]; n++; }
    }
    img.data[(j * W + i) * 4 + c] = s / n;
  }
  return { img, vrais, couleur: [150, 90, 40], petit: vrais.find((p) => Math.min(p.w, p.h) <= 8),
    gauche: vrais.find((p) => p.x < 200 && p.w > 20), droite: vrais.filter((p) => p.x > 500 && p.w > 20).pop() };
}
// Scène bleue : piliers bleu clair bordés de bleu, bandes de galerie du même bleu clair (6 à 10 px).
function sceneBleue() {
  const W = 700, H = 460, img = image(W, H), vrais = [], BLEU = [170, 215, 245], BORD = [60, 110, 200];
  let g = 5;
  const al = () => { g = (g * 16807) % 2147483647; return g / 2147483647; };
  for (let y = 30; y < H - 60; y += 70) for (let x = 30; x < W - 60; x += 70) {
    const w = Math.round(10 + al() * 30), h = Math.round(10 + al() * 30);
    vrais.push({ x, y, w, h });
    for (let j = y - 1; j <= y + h; j++) for (let i = x - 1; i <= x + w; i++) {
      img.px(i, j, (i < x || j < y || i === x + w || j === y + h) ? BORD : BLEU);
    }
  }
  for (let b = 0; b < 6; b++) {
    const ep = 6 + (b % 5), y0 = 50 + b * 70, pente = (b % 3 - 1) * 0.15;
    for (let x = 0; x < W; x++) {
      const yc = Math.round(y0 + 35 + pente * (x - W / 2));
      for (let t = 0; t < ep; t++) img.px(x, yc + t, BLEU);
    }
  }
  img.bruit(10);
  return { img, vrais, petit: vrais.find((p) => Math.min(p.w, p.h) < 14),
    gros: vrais.find((p) => p.w > 30 && p.h > 30) };
}
// Scène « fond blanc » : plan au trait, galeries blanches entre des murs noirs, piliers de la couleur `pilier`
// (blancs = celle du fond) cernés d'un trait noir de 1 ou 2 px.
function sceneBlanche(pilier) {
  const W = 700, H = 460, img = image(W, H), vrais = [];
  let g = 3;
  const al = () => { g = (g * 16807) % 2147483647; return g / 2147483647; };
  for (let y = 40; y < H - 70; y += 72) for (let x = 40; x < W - 70; x += 72) {
    const w = Math.round(14 + al() * 30), h = Math.round(14 + al() * 30), ep = al() < 0.5 ? 1 : 2;
    vrais.push({ x, y, w, h });
    img.rect(x - ep, y - ep, w + 2 * ep, h + 2 * ep, NOIR).rect(x, y, w, h, pilier);
  }
  // murs des galeries (traits noirs de 2 px) qui découpent le fond sans fermer de pilier
  for (let x = 20; x < W; x += 144) img.rect(x, 0, 2, H, NOIR);
  return { img, vrais, petit: vrais.reduce((a, p) => (p.w * p.h < a.w * a.h ? p : a)),
    gros: vrais.reduce((a, p) => (p.w * p.h > a.w * a.h ? p : a)) };
}
// Planche « au trait » (imite un plan scanné) : réseau fermé par un mur noir, murs intérieurs qui ne ferment rien,
// piliers BLANCS de 5 à 34 px (un tiers sous 10 px) cernés d'un trait noir de 1 à 3 px, galeries blanches entre eux,
// intrus au trait à boucles fermées (5 chiffres, 8 lettres), filigrane gris en travers, flou 3 × 3, bruit ± 12.
function plancheTrait() {
  const W = 900, H = 600, f = new Float32Array(W * H * 3).fill(255), vrais = [], intrus = [];
  const rect = (x, y, w, h, c) => {
    for (let j = Math.max(0, y); j < Math.min(H, y + h); j++) {
      for (let i = Math.max(0, x); i < Math.min(W, x + w); i++) {
        const k = (j * W + i) * 3; f[k] = c[0]; f[k + 1] = c[1]; f[k + 2] = c[2];
      }
    }
  };
  const boucle = (x, y, w, h) => {
    rect(x, y, w, 2, NOIR); rect(x, y + h - 2, w, 2, NOIR); rect(x, y, 2, h, NOIR); rect(x + w - 2, y, 2, h, NOIR);
  };
  let g = 7;
  const al = () => { g = (g * 16807) % 2147483647; return g / 2147483647; };
  rect(40, 40, 820, 2, NOIR); rect(40, 558, 820, 2, NOIR); rect(40, 40, 2, 520, NOIR); rect(858, 40, 2, 520, NOIR);
  rect(300, 42, 2, 300, NOIR); rect(600, 260, 2, 298, NOIR); rect(42, 460, 200, 2, NOIR);
  const chiffres = ["2,3", "5,1", "9,4", "13,2", "16,6"];
  for (let r = 0; r < 9; r++) for (let c = 0; c < 18; c++) {
    const x0 = 60 + c * 44, y0 = 60 + r * 44, ic = chiffres.indexOf(c + "," + r);
    if ((Math.abs(x0 - 300) < 30 && y0 < 350) || (Math.abs(x0 - 600) < 30 && y0 > 240) || (y0 > 440 && x0 < 250)) {
      continue;   // près d'un mur
    }
    if (ic >= 0) {   // chiffre au trait : « 8 », « 0 » ou « 6 »
      const cx = x0 + 6, cy = y0 + 2;
      if (ic % 3 === 0) { boucle(cx, cy, 11, 11); boucle(cx, cy + 9, 11, 12); }
      else if (ic % 3 === 1) boucle(cx, cy, 12, 20);
      else { rect(cx, cy, 2, 20, NOIR); boucle(cx, cy + 9, 12, 11); }
      intrus.push({ x: cx - 2, y: cy - 2, w: 18, h: 26 });
      continue;
    }
    const t = al();
    const s = t < 0.3 ? 6 + Math.round(al() * 4) : t < 0.8 ? 12 + Math.round(al() * 12) : 26 + Math.round(al() * 8);
    const w = s, h = Math.round(s * (0.7 + al() * 0.6)), ep = 1 + Math.floor(al() * 3);
    const x = x0 + Math.round(al() * 4), y = y0 + Math.round(al() * 4);
    rect(x - ep, y - ep, w + 2 * ep, h + 2 * ep, NOIR); rect(x, y, w, h, BLANC);
    vrais.push({ x, y, w, h });
  }
  for (let i = 0; i < 8; i++) boucle(260 + i * 16, 520, 10, 16);   // texte : lettres à boucle
  intrus.push({ x: 256, y: 516, w: 132, h: 24 });
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if ((i + j * 1.3) % 420 >= 26) continue;
    const k = (j * W + i) * 3;
    for (let c = 0; c < 3; c++) f[k + c] = f[k + c] * 0.72 + 150 * 0.28;
  }
  const img = image(W, H);
  let h = 9;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) for (let c = 0; c < 3; c++) {
    let s = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = i + dx, y = j + dy, p = dx || dy ? 1 : 4;
      if (x >= 0 && y >= 0 && x < W && y < H) { s += f[(y * W + x) * 3 + c] * p; n += p; }
    }
    h = (h * 1103515245 + 12345) & 0x7fffffff;
    img.data[(j * W + i) * 4 + c] = s / n + (h % 25) - 12;
  }
  return { img, vrais, intrus };
}
// Exemple comme dans l'app : fenêtre de 192 px autour du doigt, 640 si la composante la dépasse ou la remplit.
function exempleFenetre(img, x, y, o) {
  let m = null;
  for (const n of [192, 640]) {
    const x0 = Math.floor(x - n / 2), y0 = Math.floor(y - n / 2), data = new Uint8ClampedArray(n * n * 4);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const sx = x0 + i, sy = y0 + j;
      if (sx < 0 || sy < 0 || sx >= img.W || sy >= img.H) continue;   // hors image : transparent
      const s = (sy * img.W + sx) * 4, d = (j * n + i) * 4;
      data[d] = img.data[s]; data[d + 1] = img.data[s + 1]; data[d + 2] = img.data[s + 2]; data[d + 3] = 255;
    }
    m = D.mesurerExemple({ data, w: n, h: n }, x - x0, y - y0, o);
    if (!m || !(m.coupe || m.fond)) break;
  }
  return m;
}
function lancer(img, extra) {
  return D.detecter(Object.assign({ lireBloc: lecteur(img), region: { x: 0, y: 0, w: img.W, h: img.H },
    limites: { w: img.W, h: img.H }, classes: CLASSES, reglages: { aireMin: 100, ouverture: 7 } }, extra || {}));
}
const boiteDe = m => {
  const xs = m.points.map(p => p.x), ys = m.points.map(p => p.y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
// aire d'un polygone [[x, y]]
const _aireP = p => Math.abs(p.reduce((s, a, i) => {
  const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1];
}, 0)) / 2;
const proche = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
// Moteur saboté : une règle retirée du source (chaque remplacement doit trouver son texte) — contre-épreuves.
const sabote = (paires) => {
  let src = fs.readFileSync(path.join(__dirname, "..", "js", "ktaDetection.js"), "utf8");
  for (const [a, b] of paires) {
    if (!src.includes(a)) throw new Error("sabotage introuvable : " + a);
    src = src.replace(a, b);
  }
  const mod = { exports: {} };
  new Function("module", src)(mod);   // eslint-disable-line no-new-func
  return mod.exports;
};

// ── Galeries → tracés ── (mesures du réseau : scripts/smoke/scene-galeries.js > mesurerReseau)
async function verifierGaleries() {
  const sceneGaleries = require(path.join(__dirname, "smoke", "scene-galeries.js"));
  const sc = sceneGaleries(), mesurerReseau = sceneGaleries.mesurerReseau;
  const img = { W: sc.W, H: sc.H, data: sc.data };
  const api = ["reseauGaleries", "remplirGalerie", "reglagesGaleries"].filter(k => typeof D[k] !== "function");
  t("galeries : API exposée (reseauGaleries, remplirGalerie, reglagesGaleries)", !api.length, api);
  if (api.length) return;
  const rg = D.reglagesGaleries(10);   // 10 px/m : simplification 0,5 m, branche minimale 1,5 m
  t("galeries : réglages en mètres → px (branche 1,5 m = 15 px à 10 px/m), repli sans échelle",
    rg.brancheMin === 15 && rg.simplification === 5 && D.reglagesGaleries(null).brancheMin > 0, rg);
  const obstacles = [{ points: sc.pilier, ferme: true }];
  const gris = extra => D.detecter({ lireBloc: lecteur(img), region: { x: 0, y: 0, w: 320, h: sc.H },
    limites: { w: sc.W, h: sc.H }, classes: [{ id: "g", nature: "galerie", couleurs: [sc.gris], tolerance: 20 }],
    reglages: Object.assign({ galerie: true, obstacles: obstacles, bloc: 256, marge: 64 }, extra || {}) });
  const res = await gris();
  t("galeries (pipette) : des axes bruts rendus par les blocs", Array.isArray(res.axes) && res.axes.length > 0,
    res.axes && res.axes.length);
  const opts = Object.assign({ existants: [sc.existant], obstacles: obstacles }, rg);
  const R = D.reseauGaleries(res.axes || [], opts), m = mesurerReseau(R.traces, sc);
  t("galeries grises : 4 à 7 tracés longs (un par galerie), aucun sous 1,5 m", m.n >= 4 && m.n <= 7 && !m.courts, m);
  t("galeries grises : zéro étoile (aucun bout au texte ni au trait de rappel, degré ≤ 4)", !m.coupes &&
    m.degreMax <= 4, m);
  t("galeries grises : réseau connexe avec le tracé existant", m.composantes === 1, m);
  t("galeries grises : zéro doublon du tracé existant", m.doublons === 0, m);
  t("galeries grises : pilier posé contourné (aucun segment ne le coupe)", m.pilier === 0, m);
  t("galeries grises : bouts accrochés EXACTEMENT au sommet existant du carrefour (≥ 2)", m.raccordExact >= 2, m);
  // le tracé coupe la verticale x = X à une ordonnée qui vérifie `ok`
  const traverse = (tr, X, ok) => tr.points.some((p, i) => i > 0 && (p.x - X) * (tr.points[i - 1].x - X) <= 0 &&
    p.x !== tr.points[i - 1].x && ok(p.y + (X - p.x) * (tr.points[i - 1].y - p.y) / (tr.points[i - 1].x - p.x)));
  const verticale = R.traces.find(tr => tr.points.some(p => Math.abs(p.x - 152) < 4 && p.y < 110) &&
    tr.points.some(p => Math.abs(p.x - 152) < 4 && p.y > 318));
  t("galeries grises : la galerie verticale est UN tracé, du carrefour à la galerie basse", !!verticale);
  t("galeries grises : boucle autour du pilier gardée (le tracé passe des deux côtés)",
    R.traces.some(tr => traverse(tr, 246, y => y < 185) && traverse(tr, 246, y => y > 215)));
  t("galeries grises : existant jamais modifié", sc.existant.points.length === 2 &&
    sc.existant.points[1].x === 152 && sc.existant.points[1].y === 92);
  // contre-épreuves : sans bouchage, le trait de rappel coupe la galerie ; sans obstacles, le pilier est traversé
  const sansBouchage = D.reseauGaleries((await gris({ boucher: false })).axes || [], opts);
  t("contre-épreuve : sans bouchage, des bouts au trait de rappel ou au texte",
    mesurerReseau(sansBouchage.traces, sc).coupes > 0, mesurerReseau(sansBouchage.traces, sc));
  const sansObs = D.reseauGaleries((await gris({ obstacles: [] })).axes || [],
    Object.assign({}, opts, { obstacles: [] }));
  t("contre-épreuve : sans obstacle, un tracé traverse le pilier", mesurerReseau(sansObs.traces, sc).pilier > 0,
    mesurerReseau(sansObs.traces, sc));
  const sansExistant = D.reseauGaleries(res.axes || [], Object.assign({}, opts, { existants: [] }));
  t("contre-épreuve : sans existant, des doublons (la moitié gauche est retracée)",
    mesurerReseau(sansExistant.traces, sc).doublons > 0);
  const fin = D.reseauGaleries(res.axes || [], Object.assign({}, opts, { simplification: 0.6 }));
  const nb = r => r.traces.reduce((s, tr) => s + tr.points.length, 0);
  t("galeries : simplification plus fine → plus de sommets, pilier toujours contourné",
    nb(fin) > nb(R) && mesurerReseau(fin.traces, sc).pilier === 0, [nb(fin), nb(R)]);
  const branche = D.reseauGaleries(res.axes || [], Object.assign({}, opts, { brancheMin: 400 }));
  t("galeries : branche minimale énorme → les impasses disparaissent", branche.traces.length < R.traces.length,
    [branche.traces.length, R.traces.length]);

  // Remplir au clic dans une galerie blanche (couleur du fond) entre deux traits
  const b = { data: sc.data, w: sc.W, h: sc.H };
  const rb = D.remplirGalerie(b, sc.clicBlanc.x, sc.clicBlanc.y, { x0: 0, y0: 0, echelle: 1 });
  t("remplir galerie blanche : axes rendus (pas de refus)", rb && !rb.refus && rb.axes.length > 0, rb && rb.refus);
  if (rb && rb.axes) {
    const Rb = D.reseauGaleries(rb.axes, Object.assign({}, rg, { existants: [], obstacles: [] }));
    const mb = mesurerReseau(Rb.traces, Object.assign({}, sc, { existant: { points: [{ x: -99, y: -99 },
      { x: -98, y: -99 }] } }));
    t("remplir galerie blanche : 2 tracés en T, connexes, sans bout au texte ni au trait de rappel",
      Rb.traces.length === 2 && mb.composantes === 2 && !mb.coupes, { n: Rb.traces.length, mb });
    t("remplir galerie blanche : la branche verticale passe le trait de rappel (jusqu'à y > 280)",
      Rb.traces.some(tr => tr.points.some(p => p.y > 280)));
    t("remplir galerie blanche : rien hors des murs (x 330..570, y 100..300)", Rb.traces.every(tr =>
      tr.points.every(p => p.x >= 330 && p.x <= 570 && p.y >= 100 && p.y <= 300)));
  }
  // plan dans un cadre : toucher le fond entre le plan et le cadre n'est pas remplir une galerie
  const cadre = image(400, 300).anneau(10, 10, 380, 280, 3, NOIR).anneau(150, 120, 100, 40, 3, NOIR);
  const rc = D.remplirGalerie({ data: cadre.data, w: cadre.W, h: cadre.H }, 60, 60, { x0: 0, y0: 0, echelle: 1 });
  t("remplir galerie : fond enfermé par le cadre du plan → refus « large » (sans échelle)", rc && rc.refus === "large",
    rc && (rc.refus || rc.aire));
  const rc2 = D.remplirGalerie({ data: cadre.data, w: cadre.W, h: cadre.H }, 60, 60,
    { x0: 0, y0: 0, echelle: 1, pxParM: 4 });
  t("remplir galerie : idem à 4 px/m (au-delà de 8 m de large)", rc2 && rc2.refus === "large", rc2 && rc2.refus);
  const rg2 = D.remplirGalerie(b, sc.clicBlanc.x, sc.clicBlanc.y, { x0: 0, y0: 0, echelle: 1, pxParM: 10 });
  t("remplir galerie : une galerie de 2,4 m (10 px/m) passe", rg2 && !rg2.refus, rg2 && rg2.refus);
  const ro = D.remplirGalerie(b, 600, 360, { x0: 0, y0: 0, echelle: 1 });
  t("remplir galerie : toucher sur le fond ouvert → refus « ouvert »", ro && ro.refus === "ouvert", ro);
  const rt = D.remplirGalerie(b, 452, 220, { x0: 0, y0: 0, echelle: 1 });
  t("remplir galerie : toucher sur le trait de rappel → refus « trait »", rt && rt.refus === "trait", rt && rt.refus);
}

// ── Remplir au clic : front de taille (suivreTrait) ── planche fabriquée, trait noir de 4 px, bruit ± 8.
// Front droit, front coudé, carrefour en T et en X, front qui touche un pilier plein, trait de rappel fin (1 px) en
// travers ; un toucher suit le trait jusqu'à ses bouts ou au premier carrefour ; le suivant raccorde exactement.
function plancheFronts() {
  const im = image(420, 300);
  im.rect(20, 30, 120, 4, NOIR);                                   // droit : axe y = 32, x 20 → 140
  im.rect(200, 30, 100, 4, NOIR).rect(296, 30, 4, 80, NOIR);      // coudé : coin (298, 32), bas (298, 110)
  im.rect(20, 100, 140, 4, NOIR).rect(88, 100, 4, 70, NOIR);      // T : axe y = 102, pied x = 90 → 170
  im.rect(200, 150, 140, 4, NOIR).rect(268, 120, 4, 70, NOIR);    // X : centre (270, 152)
  im.rect(40, 220, 30, 30, NOIR).rect(70, 233, 90, 4, NOIR);      // pilier plein (40..70) et front y = 235
  im.rect(200, 250, 160, 4, NOIR).rect(280, 225, 1, 55, NOIR);    // front y = 252, rappel de 1 px en x = 280
  return im.bruit(8);
}
function verifierFronts() {
  if (typeof D.suivreTrait !== "function") { t("front : API suivreTrait exposée", false); return; }
  const im = plancheFronts(), b = { data: im.data, w: im.W, h: im.H };
  const suivre = (x, y, o) => D.suivreTrait(b, x, y, Object.assign({ x0: 0, y0: 0, echelle: 1 }, o || {}));
  const pts = r => (r && r.traces && r.traces[0] ? r.traces[0].points : []);
  const xs = r => pts(r).map(p => p.x), ys = r => pts(r).map(p => p.y);
  const pres = (p, x, y, tol) => Math.hypot(p.x - x, p.y - y) <= tol;
  const bouts = r => (pts(r).length ? [pts(r)[0], pts(r)[pts(r).length - 1]] : []);
  const resume = r => r && (r.refus || { n: r.traces.length, bouts: r.bouts, pts: pts(r) });

  const d = suivre(80, 32);
  t("front droit : un trait, deux bouts libres, 2 sommets sur l'axe (± 1 px)", d && !d.refus &&
    d.traces.length === 1 && pts(d).length === 2 && d.bouts.join() === "bout,bout" &&
    ys(d).every(y => Math.abs(y - 32) <= 1), resume(d));
  t("front droit : bouts à 3 px près des bouts dessinés (x 20 et 140)", d && !d.refus &&
    Math.abs(Math.min(...xs(d)) - 21) <= 3 && Math.abs(Math.max(...xs(d)) - 139) <= 3, resume(d));
  const d2 = suivre(80, 36);
  t("front droit : toucher à 2 px à côté du trait → le même front", d2 && !d2.refus && pts(d2).length === 2 &&
    Math.abs(pts(d2)[0].y - 32) <= 1, resume(d2));

  const c = suivre(240, 32);
  t("front coudé : un trait de 3 sommets, coin à 2,5 px près de (298, 32), bouts libres", c && !c.refus &&
    c.traces.length === 1 && pts(c).length === 3 && pts(c).some(p => pres(p, 298, 32, 2.5)) &&
    c.bouts.join() === "bout,bout" && pts(c).some(p => p.y > 105), resume(c));

  const tg = suivre(40, 102);
  t("carrefour en T : le suivi s'arrête au carrefour (bout à 3 px de (90, 102))", tg && !tg.refus &&
    tg.traces.length === 1 && tg.bouts.indexOf("carrefour") >= 0 && tg.bouts.indexOf("bout") >= 0 &&
    bouts(tg).some(p => pres(p, 90, 102, 3)) && Math.max(...xs(tg)) <= 93, resume(tg));
  const pied = suivre(90, 150, { existants: tg && tg.traces ? tg.traces : [] });
  t("carrefour en T : le pied touché ensuite finit EXACTEMENT sur le bout posé au carrefour", pied && !pied.refus &&
    pied.traces.length === 1 && bouts(pied).some(p => pts(tg).some(q => q.x === p.x && q.y === p.y)) &&
    Math.max(...ys(pied)) >= 165, resume(pied));

  const x1 = suivre(220, 152);
  t("carrefour en X : arrêt au carrefour (bout à 3 px de (270, 152))", x1 && !x1.refus && x1.traces.length === 1 &&
    x1.bouts.indexOf("carrefour") >= 0 && bouts(x1).some(p => pres(p, 270, 152, 3)) &&
    Math.max(...xs(x1)) <= 273, resume(x1));
  const ex1 = x1 && x1.traces ? x1.traces : [];
  const exact = (r, ex) => r && !r.refus && r.traces.length >= 1 && bouts(r).some(p => ex.some(s =>
    s.points.some(q => q.x === p.x && q.y === p.y)));
  const x2 = suivre(320, 152, { existants: ex1 });
  t("carrefour en X : 2e toucher au-delà → prolongé, raccord EXACT sur le sommet posé", exact(x2, ex1) &&
    Math.max(...xs(x2)) >= 335, resume(x2));
  const ex2 = ex1.concat(x2 && x2.traces ? x2.traces : []);
  const x3 = suivre(270, 130, { existants: ex2 });
  t("carrefour en X : la branche verticale finit exactement sur un sommet posé", exact(x3, ex2), resume(x3));
  t("carrefour en X : existant jamais modifié (mêmes sommets)", ex1.length === 1 &&
    JSON.stringify(ex1[0].points) === JSON.stringify(pts(x1)));
  const x2sans = suivre(320, 152);
  const accroche = r => r && !r.refus && r.traces.some(tr => tr.accroches.indexOf(true) >= 0);
  t("contre-épreuve : sans existant, aucun bout accroché (le 2e toucher, avec, l'est)", x2sans && !x2sans.refus &&
    !accroche(x2sans) && accroche(x2), [resume(x2sans), x2 && x2.traces && x2.traces.map(tr => tr.accroches)]);
  const dbl = suivre(222, 153, { existants: ex1 });
  t("front déjà posé retouché → refus « deja », rien rendu", dbl && dbl.refus === "deja", resume(dbl));

  const pl = suivre(120, 235);
  t("front qui touche un pilier : arrêt au bord du pilier (bout entre x 68 et 75), ne le traverse pas", pl &&
    !pl.refus && pl.traces.length === 1 && Math.min(...xs(pl)) >= 68 && Math.min(...xs(pl)) <= 75 &&
    Math.max(...xs(pl)) >= 155, resume(pl));
  const plSans = suivre(120, 235, { masses: false });
  t("contre-épreuve : sans retrait des masses, le suivi entre dans le pilier", plSans && !plSans.refus &&
    Math.min(...xs(plSans)) < 66, resume(plSans));
  const surPilier = suivre(55, 235);
  t("toucher sur le pilier plein → refus « masse »", surPilier && surPilier.refus === "masse", resume(surPilier));

  const rp = suivre(220, 252);
  t("trait de rappel fin en travers : le front passe (un seul trait jusqu'à x ≥ 355, bouts libres)", rp &&
    !rp.refus && rp.traces.length === 1 && Math.max(...xs(rp)) >= 355 && Math.min(...xs(rp)) <= 205 &&
    rp.bouts.join() === "bout,bout", resume(rp));
  const rpSans = suivre(220, 252, { minces: false });
  t("contre-épreuve : sans le filtre des traits fins, arrêt au trait de rappel", rpSans && !rpSans.refus &&
    Math.max(...xs(rpSans)) < 290, resume(rpSans));

  const fond = suivre(100, 65);
  t("toucher sur le fond → refus « fond »", fond && fond.refus === "fond", resume(fond));

  // Affiner : front aux bords dentelés (± 2 px tous les 3 px) → lissé et redressé en 2 sommets
  const dent = image(300, 60);
  for (let x = 20; x < 280; x++) {
    const k = Math.floor(x / 3), h1 = ((k * 7) % 5) - 2, h2 = ((k * 11) % 5) - 2;
    dent.rect(x, 27 + h1, 1, 6 + h2 - h1, NOIR);
  }
  const bd = { data: dent.data, w: dent.W, h: dent.H };
  const sansA = D.suivreTrait(bd, 150, 30, { x0: 0, y0: 0, echelle: 1, simplification: 0.5 });
  const avecA = D.suivreTrait(bd, 150, 30, { x0: 0, y0: 0, echelle: 1, simplification: 0.5, affiner: 5 });
  t("affiner (front) : bord dentelé → 2 sommets avec l'option, davantage sans", sansA && !sansA.refus && avecA &&
    !avecA.refus && pts(avecA).length === 2 && pts(sansA).length > 2, [resume(sansA), resume(avecA)]);

  // Échelle 0,5 (bloc lu à mi-résolution) : coordonnées rendues en px du plan
  const demi = { data: new Uint8ClampedArray(210 * 150 * 4), w: 210, h: 150 };
  for (let j = 0; j < 150; j++) for (let i = 0; i < 210; i++) {
    const s = ((j * 2) * im.W + i * 2) * 4, o = (j * 210 + i) * 4;
    for (let k = 0; k < 4; k++) demi.data[o + k] = im.data[s + k];
  }
  const e5 = D.suivreTrait(demi, 40, 16, { x0: 0, y0: 0, echelle: 0.5 });
  t("échelle 0,5 : front droit rendu en px du plan (axe y ≈ 32, bout vers x 140)", e5 && !e5.refus &&
    ys(e5).every(y => Math.abs(y - 32) <= 2) && Math.abs(Math.max(...xs(e5)) - 139) <= 4, resume(e5));

  // Front coupé par le bord du bloc lu : bout « bord » (l'appelant relit plus grand), quelle que soit l'épaisseur
  // (le squelette recule d'environ la demi-épaisseur), et un vrai bout à 80 px du bord reste « bout ».
  const auBord = [3, 4, 6, 8].map(function (ep) {
    const c = image(300, 80).rect(0, 38, 220, ep, NOIR), r = D.suivreTrait({ data: c.data, w: c.W, h: c.H }, 100, 39,
      { x0: 0, y0: 0, echelle: 1 });
    return { ep: ep, bouts: r && r.bouts, bord: r && r.bord };
  });
  t("front coupé par le bord du bloc (3 à 8 px d'épaisseur) : bout « bord » à gauche, « bout » à droite",
    auBord.every(q => q.bord === true && q.bouts[0] === "bord" && q.bouts[1] === "bout"), auBord);
}

(async function main() {
  // ── Couleurs ──
  t("ΔE : une couleur est à 0 d'elle-même", D.deltaE(D.rgbVersLab(10, 200, 30), D.rgbVersLab(10, 200, 30)) === 0);
  t("ΔE : orange et gris très éloignés (> 40)", D.deltaE(D.rgbVersLab(...ORANGE), D.rgbVersLab(...GRIS)) > 40);

  // ── Formes ──
  const f = image(400, 300)
    .rect(20, 20, 40, 40, ORANGE)                                   // carré
    .rect(100, 30, 80, 30, GRIS)                                    // rectangle gris
    .poly([[220, 20], [300, 20], [300, 50], [250, 50], [250, 100], [220, 100]], ORANGE)   // L
    .poly([[60, 150], [140, 130], [160, 210], [80, 230]], ORANGE);  // quadrilatère oblique
  let r = await lancer(f);
  t("formes : 4 masses", r.masses.length === 4, r.masses.length);
  const carre = r.masses.find(m => proche(boiteDe(m), [20, 20, 60, 60], 0.01));
  t("carré : contour sur les bords des pixels (20,20)-(60,60), 4 sommets", !!carre && carre.points.length === 4,
    carre && carre.points);
  t("carré : aire exacte 1 600 px²", !!carre && Math.abs(carre.aire - 1600) < 0.01, carre && carre.aire);
  const rect = r.masses.find(m => m.classe === "b");
  t("rectangle gris : classe b, boîte (100,30)-(180,60)", !!rect && proche(boiteDe(rect), [100, 30, 180, 60], 0.01));
  const L = r.masses.find(m => proche(boiteDe(m), [220, 20, 300, 100], 0.01));
  t("L : 6 sommets, aire 80×30 + 30×50 = 3 900 px²", !!L && L.points.length === 6 && Math.abs(L.aire - 3900) < 1,
    L && [L.points.length, L.aire]);
  const obl = r.masses.find(m => proche(boiteDe(m), [60, 130, 160, 230], 2.5));
  t("quadrilatère oblique : retrouvé à la simplification près (≤ 8 sommets)", !!obl && obl.points.length <= 8,
    obl && obl.points.length);

  // ── Bruit de compression ──
  r = await lancer(image(400, 300).rect(20, 20, 40, 40, ORANGE).rect(100, 30, 80, 30, GRIS).bruit(10));
  t("bruit ± 10 : les 2 masses tiennent", r.masses.length === 2, r.masses.length);

  // ── Ouverture : moucheté, contours creux, appendice ──
  const bruitee = image(300, 300).rect(100, 100, 50, 50, ORANGE);
  for (let k = 0; k < 400; k++) bruitee.px((k * 37) % 300, (k * 91) % 300, ORANGE);   // moucheté isolé
  bruitee.anneau(20, 180, 80, 80, 3, ORANGE);                                          // contour creux (3 px)
  bruitee.rect(150, 120, 30, 2, ORANGE);                                               // appendice fin
  r = await lancer(bruitee);
  t("ouverture : moucheté, contour creux et appendice retirés → 1 masse", r.masses.length === 1, r.masses.length);
  t("ouverture : l'appendice n'allonge pas la masse", r.masses.length === 1 && boiteDe(r.masses[0])[2] <= 150.01,
    r.masses[0] && boiteDe(r.masses[0]));
  // contre-épreuve : sans ouverture (côté 1), le contour creux sort
  // (sans le critère des bandes, qui retire aussi un contour creux : c'est l'ouverture qu'on éprouve ici)
  r = await lancer(bruitee, { reglages: { aireMin: 100, ouverture: 1, bandes: false } });
  t("contre-épreuve : sans ouverture, le contour creux est pris pour une masse", r.masses.length >= 2, r.masses.length);

  // ── Aire minimale ──
  r = await lancer(image(200, 200).rect(10, 10, 8, 8, ORANGE).rect(50, 50, 30, 30, ORANGE));
  t("aire minimale : la petite masse est ignorée et comptée", r.masses.length === 1 && r.ignorees >= 1,
    [r.masses.length, r.ignorees]);

  // ── Pastille sur une masse ──
  r = await lancer(image(200, 200).rect(40, 40, 100, 100, GRIS).disque(90, 90, 8, BLANC).disque(100, 60, 5, NOIR));
  t("pastilles posées sur une masse : une seule masse, contour extérieur entier",
    r.masses.length === 1 && proche(boiteDe(r.masses[0]), [40, 40, 140, 140], 0.01), r.masses.length);

  // 🩸 Pastille au centre d'un pilier ÉTROIT : sans comblement des petits trous, l'ouverture efface les bandes
  // de part et d'autre et coupe le pilier en deux (limite vue sur un relevé réel le 17/11).
  r = await lancer(image(200, 200).rect(40, 40, 24, 70, ORANGE).disque(52, 75, 5, BLANC), { reglages: { aireMin: 100,
    ouverture: 13 } });
  t("pastille au centre d'un pilier étroit : un seul pilier, entier",
    r.masses.length === 1 && proche(boiteDe(r.masses[0]), [40, 40, 64, 110], 0.01), r.masses.map(boiteDe));
  r = await lancer(image(200, 200).rect(40, 40, 24, 70, ORANGE).disque(52, 75, 5, BLANC), { reglages: { aireMin: 100,
    ouverture: 13, trouMax: 0 } });
  t("contre-épreuve : sans comblement des trous, la pastille coupe le pilier", r.masses.length !== 1 ||
    !proche(boiteDe(r.masses[0]), [40, 40, 64, 110], 0.01), r.masses.map(boiteDe));
  r = await lancer(image(300, 300).anneau(40, 40, 120, 120, 4, ORANGE), { reglages: { aireMin: 100, ouverture: 7 } });
  t("contour creux de grande taille : jamais comblé en masse", r.masses.length === 0, r.masses.map(boiteDe));

  // ── Piliers collés (limite connue : fusionnés) ──
  r = await lancer(image(200, 200).rect(20, 20, 40, 40, ORANGE).rect(60, 20, 40, 40, ORANGE));
  t("piliers collés : fusionnés en une masse (limite connue, retouche dans l'aperçu)", r.masses.length === 1);

  // ── Blocs : masse à cheval, masse trop grande, masse coupée par le cadre ──
  const grand = image(600, 400).rect(110, 110, 40, 40, ORANGE).rect(300, 50, 260, 40, GRIS)
    .rect(20, 300, 30, 30, ORANGE);
  const petitsBlocs = { reglages: { aireMin: 100, ouverture: 7, bloc: 128, marge: 64 } };
  r = await lancer(grand, petitsBlocs);
  const aCheval = r.masses.filter(m => proche(boiteDe(m), [110, 110, 150, 150], 0.01));
  t("blocs de 128 px : la masse à cheval sur 4 blocs est rendue une fois", aCheval.length === 1, aCheval.length);
  t("blocs : la masse plus grande que la marge est signalée, jamais coupée",
    r.tropGrands.length === 1 && !r.masses.some(m => m.classe === "b"), [r.tropGrands.length, r.masses.length]);
  t("blocs : plusieurs blocs lus (" + r.blocs + ")", r.blocs === 20, r.blocs);
  // contre-épreuve : sans marge, la masse à cheval est coupée (plusieurs morceaux ou signalée)
  r = await lancer(grand, { reglages: { aireMin: 10, ouverture: 7, bloc: 128, marge: 0 } });
  t("contre-épreuve : sans marge, la masse à cheval n'est plus rendue entière",
    !r.masses.some(m => proche(boiteDe(m), [110, 110, 150, 150], 0.01)));
  // contre-épreuve : un bloc qui rendrait tout ce qu'il lit (cœur = bloc entier) sortirait la masse plusieurs fois
  r = await lancer(grand, Object.assign({ executer: b => Promise.resolve(D.detecterBloc(Object.assign({}, b,
    { coeur: { x: 0, y: 0, w: b.w, h: b.h } }))) }, petitsBlocs));
  t("contre-épreuve : sans le cœur de bloc, la masse à cheval sort plusieurs fois",
    r.masses.filter(m => proche(boiteDe(m), [110, 110, 150, 150], 0.01)).length > 1);
  // cadre demandé qui coupe une masse : la marge lue au-delà la garde entière
  r = await lancer(grand, { region: { x: 0, y: 0, w: 130, h: 130 } });
  t("cadre (0,0)-(130,130) qui coupe la masse : rendue entière (110,110)-(150,150)",
    r.masses.length === 1 && proche(boiteDe(r.masses[0]), [110, 110, 150, 150], 0.01),
    r.masses.map(boiteDe));
  r = await lancer(grand, { region: { x: 120, y: 120, w: 100, h: 100 } });
  t("cadre qui ne contient pas le coin haut-gauche de la masse : rien (son bloc voisin la rendrait)",
    r.masses.length === 0, r.masses.map(boiteDe));

  // ── Traits (fronts) : couleur du trait moins les masses, squelette, ergots, raccord entre blocs ──
  const AT = [{ id: "a", couleurs: [ORANGE], tolerance: 14 },
    { id: "f", nature: "trait", couleurs: [ORANGE], tolerance: 14 }];
  const lancerT = (img, extra) => lancer(img, Object.assign({ classes: AT }, extra || {}));
  const bornes = tr => {
    const xs = tr.points.map(p => p.x), ys = tr.points.map(p => p.y);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };
  r = await lancerT(image(400, 200).rect(20, 98, 300, 4, ORANGE));
  t("trait droit de 4 px : un front, de x≈20 à x≈320, 2 ou 3 sommets, aucune masse",
    r.traits.length === 1 && r.masses.length === 0 && r.traits[0].points.length <= 3 &&
    Math.abs(bornes(r.traits[0])[0] - 20) <= 4 && Math.abs(bornes(r.traits[0])[2] - 320) <= 4,
    r.traits.map(x => x.points));
  r = await lancerT(image(400, 300).rect(40, 40, 4, 200, ORANGE).rect(40, 236, 250, 4, ORANGE));
  t("trait en L : un front, 3 sommets", r.traits.length === 1 && r.traits[0].points.length === 3,
    r.traits.map(x => x.points));
  // pilier de la même couleur posé sur le trait : le trait ne le traverse pas, le pilier reste une masse
  r = await lancerT(image(400, 200).rect(20, 98, 360, 4, ORANGE).rect(160, 70, 60, 60, ORANGE));
  // un segment du trait qui traverse le pilier (Douglas-Peucker ne garde aucun sommet sur une partie droite)
  const traverse = tr => tr.points.some((p, i) => i > 0 && Math.min(p.x, tr.points[i - 1].x) < 180 &&
    Math.max(p.x, tr.points[i - 1].x) > 200 && p.y > 75 && p.y < 125);
  const entre = r.traits.some(traverse);
  t("trait de la couleur d'un pilier : le pilier reste une masse, le trait ne passe pas dedans",
    r.masses.length === 1 && r.traits.length >= 1 && !entre, { masses: r.masses.length, traits: r.traits.length });
  const nTraverse = r.traits.length;
  // le même pilier écarté par la taille (minimale ou maximale) reste retiré du trait : il n'en devient pas un front
  for (const [nom, rg] of [["minimale", { aireMin: 5000, ouverture: 7 }], ["maximale", { aireMin: 100, ouverture: 7,
    aireMax: 1000 }]]) {
    r = await lancerT(image(400, 200).rect(20, 98, 360, 4, ORANGE).rect(160, 70, 60, 60, ORANGE), { reglages: rg });
    t("trait de la couleur d'un pilier écarté par la taille " + nom + " : aucun pilier, mêmes fronts (" +
      r.traits.length + "), aucun ne passe dedans", r.masses.length === 0 && r.traits.length === nTraverse &&
      !r.traits.some(traverse), { masses: r.masses.length, traits: r.traits.map(bornes) });
  }
  r = await lancerT(image(400, 200).rect(20, 98, 360, 4, ORANGE).rect(160, 70, 60, 60, ORANGE),
    { classes: [AT[1]] });
  t("contre-épreuve : sans classe de masse, le squelette du pilier rentre dans le trait",
    r.traits.some(traverse));
  // ergot de 8 px au milieu d'un trait : retiré ; le trait reste d'un seul tenant (raccord)
  r = await lancerT(image(400, 200).rect(20, 98, 300, 4, ORANGE).rect(150, 90, 4, 10, ORANGE));
  t("ergot court : retiré, un seul front", r.traits.length === 1 &&
    !r.traits[0].points.some(p => p.y < 94), r.traits.map(x => x.points));
  r = await lancerT(image(300, 200).rect(40, 50, 12, 3, ORANGE).rect(40, 120, 200, 3, ORANGE));
  t("bruit : un bout de trait plus court que la longueur minimale est ignoré", r.traits.length === 1,
    r.traits.map(bornes));
  // trait sur plusieurs blocs : un seul front après raccord ; contre-épreuve sans raccord
  const long = image(600, 300).rect(10, 148, 580, 4, ORANGE);
  r = await lancerT(long, petitsBlocs);
  t("trait à cheval sur 5 blocs : un seul front après raccord", r.traits.length === 1 &&
    Math.abs(bornes(r.traits[0])[0] - 10) <= 4 && Math.abs(bornes(r.traits[0])[2] - 590) <= 4,
    r.traits.map(bornes));
  const morceaux = [];
  await lancerT(long, Object.assign({ executer: b => {
    const x = D.detecterBloc(b); morceaux.push.apply(morceaux, x.traits); return Promise.resolve(x);
  } }, petitsBlocs));
  t("contre-épreuve : sans raccord, le trait sort en plusieurs morceaux (" + morceaux.length + ")",
    morceaux.length > 1);

  // ── Exemple touché à la pipette : composante, épaisseur, étalement ──
  const ex1 = D.mesurerExemple(lecteurSync(image(200, 200).rect(50, 40, 10, 30, ORANGE)), 55, 55);
  t("exemple mesuré : pilier de 10 × 30 px → aire 300, épaisseur 9 à 10, non coupé",
    ex1 && ex1.aire === 300 && ex1.epaisseur >= 9 && ex1.epaisseur <= 10 && !ex1.coupe, ex1);
  const ex2 = D.mesurerExemple(lecteurSync(image(200, 200).rect(50, 40, 40, 40, ORANGE).bruit(12)), 70, 60);
  t("exemple bruité : couleur médiane proche de l'orange, étalement mesuré (> 0)",
    ex2 && D.deltaE(D.rgbVersLab(...ex2.rgb), D.rgbVersLab(...ORANGE)) < 6 && ex2.etalement > 0, ex2);
  const ex3 = D.mesurerExemple(lecteurSync(image(100, 100).rect(0, 0, 100, 100, GRIS)), 50, 50);
  t("exemple qui remplit la fenêtre : signalé coupé ou fond (l'appelant relit plus grand)",
    ex3 && (ex3.coupe || ex3.fond), ex3);
  // 🩸 Pipette sur un trait fin ou un coin de pilier, un peu à côté du centre : la médiane du carré 5 × 5 était
  // le fond, le pixel touché rejeté, et la pipette disait « aucune image » (trait de 2 px : 2 touchers sur 2).
  const trait2 = lecteurSync(image(192, 192).rect(0, 95, 192, 2, ORANGE));
  const surTrait = [95, 96].map((y) => D.mesurerExemple(trait2, 96, y));
  t("pipette sur un trait de 2 px : chaque toucher sur le trait donne un exemple orange",
    surTrait.every((m) => m && !m.fond && D.deltaE(D.rgbVersLab(...m.rgb), D.rgbVersLab(...ORANGE)) < 6), surTrait);
  const pil10 = lecteurSync(image(192, 192).rect(90, 90, 10, 10, ORANGE));
  let ratesPil = 0;
  for (let y = 90; y < 100; y++) for (let x = 90; x < 100; x++) {
    const m = D.mesurerExemple(pil10, x, y);
    if (!m || m.fond || m.aire !== 100) ratesPil++;
  }
  t("pipette sur un pilier de 10 × 10 : les 100 pixels touchés donnent le pilier entier (aire 100)", ratesPil === 0,
    ratesPil);
  const surFond = D.mesurerExemple(pil10, 20, 20);
  t("pipette sur le fond : dit « fond » (pas « aucune image »), aucun exemple", surFond && surFond.fond === true,
    surFond);
  const rd = D.reglagesDepuisExemples({ a: [{ rgb: ORANGE, epaisseur: 7, etalement: 20.9 },
    { rgb: [200, 120, 60], epaisseur: 30, etalement: 4 }], b: [{ rgb: GRIS, epaisseur: 5, etalement: 2, coupe: true }],
    f: [{ rgb: ORANGE, epaisseur: 3, etalement: 1 }] }, { a: "masse", b: "masse", f: "trait" });
  t("réglages déduits : tolérance = étalement + marge (27), plancher 22, " +
    "taille = plus petit exemple de masse non coupé",
    rd.tolerances.a === 27 && rd.tolerances.b === 22 && rd.tolerances.f === 22 && rd.taille === 7, rd);
  const rt = D.reglagesPourTaille(7), rtm = D.reglagesPourTaille(7, 100);
  t("taille 7 px → ouverture 4, aire 25, trou 29 ; plan à 100 px/m : aire ≥ 10 × 10 cm",
    rt.ouverture === 4 && rt.aireMin === 25 && rt.trouMax === 29 && rtm.aireMin === 100, [rt, rtm]);

  // ── Scène brune (essai sur un vrai plan : 3 piliers sur une soixantaine) ──
  const brune = sceneBrune();
  const trouvesBrun = (res) => brune.vrais.filter((p) => res.masses.some((m) => {
    const cx = m.boite.x + m.boite.w / 2, cy = m.boite.y + m.boite.h / 2;
    return cx >= p.x && cx <= p.x + p.w && cy >= p.y && cy <= p.y + p.h;
  })).length;
  const lireBrun = lecteur(brune.img);
  const exBrun = [brune.gauche, brune.droite, brune.petit].map((p) =>
    D.mesurerExemple(lecteurSync(brune.img), p.x + p.w / 2, p.y + p.h / 2));
  const dBrun = D.reglagesDepuisExemples({ a: exBrun }, { a: "masse" });
  const rBrun = await D.detecter({ lireBloc: lireBrun, region: { x: 0, y: 0, w: brune.img.W, h: brune.img.H },
    limites: { w: brune.img.W, h: brune.img.H }, reglages: D.reglagesPourTaille(dBrun.taille),
    classes: [{ id: "a", couleurs: exBrun.map((x) => x.rgb), tolerance: dBrun.tolerances.a }] });
  const nBrun = trouvesBrun(rBrun);
  t("scène brune (bruit ± 20, dégradé, filigrane, flou), 3 touchers : " + nBrun + "/" + brune.vrais.length +
    " piliers trouvés (≥ 90 %)", nBrun >= 0.9 * brune.vrais.length,
    { tolerance: dBrun.tolerances.a, taille: dBrun.taille });
  const rAncien = await D.detecter({ lireBloc: lireBrun, region: { x: 0, y: 0, w: brune.img.W, h: brune.img.H },
    limites: { w: brune.img.W, h: brune.img.H }, reglages: { ouverture: 13, aireMin: 250 },
    classes: [{ id: "a", couleurs: [brune.couleur], tolerance: 14 }] });
  const nAncien = trouvesBrun(rAncien);
  t("contre-épreuve : réglages d'avant (13 px, 250 px², ΔE 14) → la majorité ratée (" + nAncien + "/" +
    brune.vrais.length + ")", nAncien < 0.5 * brune.vrais.length);

  // ── Scène bleue : bandes de galerie de la couleur des piliers (6 à 10 px) ──
  const bleue = sceneBleue();
  const trouvesBleu = (res) => bleue.vrais.filter((p) => res.masses.some((m) => {
    const cx = m.boite.x + m.boite.w / 2, cy = m.boite.y + m.boite.h / 2;
    return cx >= p.x && cx <= p.x + p.w && cy >= p.y && cy <= p.y + p.h;
  })).length;
  const exBleu = [bleue.petit, bleue.gros].map((p) =>
    D.mesurerExemple(lecteurSync(bleue.img), p.x + p.w / 2, p.y + p.h / 2));
  const dBleu = D.reglagesDepuisExemples({ a: exBleu }, { a: "masse" });
  const bleueAvec = (taille, bandes) => D.detecter({ lireBloc: lecteur(bleue.img),
    region: { x: 0, y: 0, w: bleue.img.W, h: bleue.img.H }, limites: { w: bleue.img.W, h: bleue.img.H },
    reglages: Object.assign({ bandes: bandes }, D.reglagesPourTaille(taille)),
    classes: [{ id: "a", couleurs: exBleu.map((x) => x.rgb), tolerance: dBleu.tolerances.a }] });
  const rBleu = await bleueAvec(dBleu.taille, true), nBleu = trouvesBleu(rBleu);
  // une masse dont le centre n'est dans aucun pilier = une bande (ou un morceau de bande) posée en pilier
  const horsPilier = rBleu.masses.filter((m) => !bleue.vrais.some((p) => {
    const cx = m.boite.x + m.boite.w / 2, cy = m.boite.y + m.boite.h / 2;
    return cx >= p.x && cx <= p.x + p.w && cy >= p.y && cy <= p.y + p.h;
  }));
  t("scène bleue, bandes de galerie soudées (6 à 10 px), réglages déduits SANS curseur : " + nBleu + "/" +
    bleue.vrais.length + " piliers (tous)", nBleu === bleue.vrais.length, { taille: dBleu.taille });
  t("scène bleue : aucune bande posée en pilier (toute masse a son centre dans un pilier)", horsPilier.length === 0,
    horsPilier.map((m) => m.boite));
  const nSansCritere = trouvesBleu(await bleueAvec(dBleu.taille, false));
  t("contre-épreuve : sans le critère des bandes, la scène bleue retombe sous 70 % (" + nSansCritere + "/" +
    bleue.vrais.length + ")", nSansCritere < 0.7 * bleue.vrais.length);
  // pilier allongé (12 × 48, épaisseur constante sur son axe) : la pointe libre ne rend rien, il reste un pilier
  r = await lancer(image(200, 200).rect(60, 40, 12, 48, ORANGE), { reglages: { aireMin: 100, ouverture: 7 } });
  t("pilier allongé (12 × 48) : jamais pris pour une bande", r.masses.length === 1, r.masses.map(boiteDe));
  // Case « Retirer les bandes » (reglages.bandes) : pilier jaune cerné de noir, loin de toute couture, masse à cou
  // étroit, masse à cou épais, bande fine entre deux piliers allongés. Seul un tronçon qui relie deux masses (ou sort
  // du bloc) est effacé : bout libre gardé, cou plus épais que BANDE_COU × la masse la plus fine gardé.
  {
    const JAUNE = [220, 180, 30];
    const avecMoteur = (M, img, bandes, e) => M.detecter({ lireBloc: lecteur(img), region: { x: 0, y: 0, w: img.W,
      h: img.H }, limites: { w: img.W, h: img.H }, classes: [{ id: "a", couleurs: [JAUNE], tolerance: 60 }],
      reglages: { bandes: bandes }, echelle: e });
    const bandesSur = (img, bandes, e) => avecMoteur(D, img, bandes, e);
    const SANS_LIBRE = sabote([["if (!(g.ancre && d.ancre) && L <= BANDE_LIBRE * moy) return;", ""]]);
    const long = image(1100, 400).rect(97, 97, 806, 156, NOIR).rect(100, 100, 800, 150, JAUNE);
    for (const e of [1, 0.5]) {
      const sans = await bandesSur(long, false, e), avec = await bandesSur(long, true, e);
      const b = sans.masses.map(boiteDe), ba = avec.masses.map(boiteDe);
      t("case Bandes décochée, pilier 800 × 150 (échelle " + e + ") : 1 masse entière",
        sans.masses.length === 1 && proche(b[0], [100, 100, 900, 250], 1), b);
      t("case Bandes cochée, pilier 800 × 150 (échelle " + e + ") : 1 masse entière (bouts libres)",
        avec.masses.length === 1 && proche(ba[0], [100, 100, 900, 250], 1), ba);
      const sab = await avecMoteur(SANS_LIBRE, long, true, e);
      t("contre-épreuve : sans la règle du bout libre, le pilier 800 × 150 (échelle " + e + ") part en éclats (" +
        sab.masses.length + " masses)", sab.masses.length > 1);
    }
    // deux masses de 200 × 200 reliées par un cou de 200 × 60 (épaisseur divisée par plus de 3)
    const cou = image(800, 500).rect(97, 147, 206, 206, NOIR).rect(497, 147, 206, 206, NOIR)
      .rect(297, 217, 206, 66, NOIR).rect(100, 150, 200, 200, JAUNE).rect(500, 150, 200, 200, JAUNE)
      .rect(300, 220, 200, 60, JAUNE);
    const couSans = await bandesSur(cou, false, 1), couAvec = await bandesSur(cou, true, 1);
    t("case Bandes décochée, masse à cou étroit : 1 masse entière, aire 92 000 px²",
      couSans.masses.length === 1 && Math.abs(couSans.masses[0].aire - 92000) < 50,
      couSans.masses.map((m) => [boiteDe(m), Math.round(m.aire)]));
    t("case Bandes cochée, masse à cou étroit (0,3 des masses) : cou retiré, bouts mordus",
      couAvec.masses.length === 2 && couAvec.masses.every((m) => m.aire < 39000),
      couAvec.masses.map((m) => [boiteDe(m), Math.round(m.aire)]));
    // cou épais : 200 × 100 entre les mêmes masses (moitié de leur épaisseur, au-dessus de BANDE_COU)
    const couEpais = image(800, 500).rect(97, 147, 206, 206, NOIR).rect(497, 147, 206, 206, NOIR)
      .rect(297, 197, 206, 106, NOIR).rect(100, 150, 200, 200, JAUNE).rect(500, 150, 200, 200, JAUNE)
      .rect(300, 200, 200, 100, JAUNE);
    const SANS_COU = sabote([["BANDE_COU = 0.4", "BANDE_COU = 1"]]);
    for (const e of [1, 0.5]) {
      const ce = await bandesSur(couEpais, true, e);
      t("case Bandes cochée, cou épais (0,5 des masses, échelle " + e + ") : gardé, 1 masse de 100 000 px²",
        ce.masses.length === 1 && Math.abs(ce.masses[0].aire - 100000) < 100,
        ce.masses.map((m) => [boiteDe(m), Math.round(m.aire)]));
      const sab = await avecMoteur(SANS_COU, couEpais, true, e);
      t("contre-épreuve : sans la règle du cou, le cou épais (échelle " + e + ") est coupé (" + sab.masses.length +
        " masses)", sab.masses.length !== 1);
    }
    // bande fine (16 px) entre deux piliers allongés 500 × 100 alignés : la bande part, les piliers restent entiers
    const pont = image(1500, 500).rect(97, 197, 506, 106, NOIR).rect(897, 197, 506, 106, NOIR)
      .rect(600, 239, 300, 22, NOIR).rect(100, 200, 500, 100, JAUNE).rect(900, 200, 500, 100, JAUNE)
      .rect(600, 242, 300, 16, JAUNE);
    const SOUDE = sabote([["BANDE_COU = 0.4", "BANDE_COU = 0"]]);
    for (const e of [1, 0.5]) {
      const bp = (await bandesSur(pont, true, e)).masses.map(boiteDe);
      t("case Bandes cochée, bande fine entre deux piliers allongés (échelle " + e + ") : effacée, 2 piliers entiers",
        bp.length === 2 && bp.some((b) => proche(b, [100, 200, 600, 300], 1)) &&
        bp.some((b) => proche(b, [900, 200, 1400, 300], 1)), bp);
      const sab = await avecMoteur(SOUDE, pont, true, e);
      t("contre-épreuve : cou gardé quelle que soit son épaisseur, la bande fine (échelle " + e + ") soude les " +
        "deux piliers (" + sab.masses.length + " masse)", sab.masses.length === 1);
    }
    // la bande qui ressort d'une masse la traverse : jamais un cou, même épaisse au regard d'un petit pilier
    const SANS_TRAVERSE = sabote([["!g.traverse && !d.traverse && ", ""]]);
    const nSansTraverse = trouvesBleu(await SANS_TRAVERSE.detecter({ lireBloc: lecteur(bleue.img),
      region: { x: 0, y: 0, w: bleue.img.W, h: bleue.img.H }, limites: { w: bleue.img.W, h: bleue.img.H },
      reglages: Object.assign({ bandes: true }, D.reglagesPourTaille(dBleu.taille)),
      classes: [{ id: "a", couleurs: exBleu.map((x) => x.rgb), tolerance: dBleu.tolerances.a }] }));
    t("contre-épreuve : sans la traversée, des bandes de la scène bleue restent des cous (" + nSansTraverse + "/" +
      bleue.vrais.length + ")", nSansTraverse < bleue.vrais.length);
    // deux piliers parallèles 500 × 100 reliés par une bande de 20 px : composante compacte au sens de sa boîte, mais
    // étranglée (une colonne la coupe en deux) ; la bande part, les deux piliers restent entiers
    const paral = image(700, 600).rect(97, 97, 506, 106, NOIR).rect(97, 347, 506, 106, NOIR)
      .rect(337, 200, 26, 150, NOIR).rect(100, 100, 500, 100, JAUNE).rect(100, 350, 500, 100, JAUNE)
      .rect(340, 200, 20, 150, JAUNE);
    const SANS_ETRANGLEMENT = sabote([["&& !_etranglee(px, W, x0, y0, bw, bh)", ""]]);
    for (const e of [1, 0.5]) {
      const bp = (await bandesSur(paral, true, e)).masses.map(boiteDe);
      t("case Bandes cochée, deux piliers parallèles reliés par une bande (échelle " + e + ") : 2 piliers entiers",
        bp.length === 2 && bp.some((b) => proche(b, [100, 100, 600, 200], 1)) &&
        bp.some((b) => proche(b, [100, 350, 600, 450], 1)), bp);
      const sab = await avecMoteur(SANS_ETRANGLEMENT, paral, true, e);
      t("contre-épreuve : pilier compact toujours sauté, les deux piliers parallèles (échelle " + e + ") restent " +
        "soudés (" + sab.masses.length + " masse)", sab.masses.length === 1);
    }
    // chaîne de trois masses 200 × 200 reliées par deux cous épais (100 px, 0,5 des masses), le second à angle
    // droit du premier : chaque cou entre dans la masse du milieu sans en ressortir dans sa direction, ce n'est pas
    // une bande qui la traverse. Cous gardés (règle du cou) : une seule masse, aucune morsure (aire 160 000 px²).
    const chaine = image(900, 900).rect(97, 97, 706, 706, NOIR).rect(100, 100, 200, 200, JAUNE)
      .rect(300, 150, 200, 100, JAUNE).rect(500, 100, 200, 200, JAUNE).rect(550, 300, 100, 200, JAUNE)
      .rect(500, 500, 200, 200, JAUNE);
    const SANS_DIRECTION = sabote([["&& _dansLeSens(i, file[file.length - 1], W, ux, uy)", ""]]);
    for (const e of [1, 0.5]) {
      const rc = await bandesSur(chaine, true, e);
      t("case Bandes cochée, chaîne de trois masses à cous épais coudée (échelle " + e + ") : 1 masse intacte, " +
        "aire 160 000 px²", rc.masses.length === 1 && Math.abs(rc.masses[0].aire - 160000) < 200,
        rc.masses.map((m) => [boiteDe(m), Math.round(m.aire)]));
      const sab = await avecMoteur(SANS_DIRECTION, chaine, true, e);
      t("contre-épreuve : sans la direction de la bande, la chaîne coudée (échelle " + e + ") est prise pour une " +
        "masse traversée (" + sab.masses.length + " morceaux)", sab.masses.length > 1);
    }
  }
  // front (4 px) et mur levé en trait (10 px) de la couleur des piliers : la classe trait les voit toujours, et le
  // mur n'est pas posé en pilier
  const MUR = image(500, 300).rect(40, 40, 40, 40, ORANGE).rect(20, 150, 440, 4, ORANGE)
    .rect(20, 220, 440, 10, ORANGE);
  const OPT_MUR = { classes: [{ id: "a", couleurs: [ORANGE], tolerance: 14 },
    { id: "f", nature: "trait", couleurs: [ORANGE], tolerance: 14 }], reglages: { aireMin: 100, ouverture: 7 } };
  r = await lancer(MUR, OPT_MUR);
  t("front et mur en trait de la couleur des piliers : 1 pilier (le mur n'en est pas un), 2 fronts trouvés",
    r.masses.length === 1 && r.traits.length === 2, { masses: r.masses.map(boiteDe), traits: r.traits.length });
  // mur isolé (bouts libres) : effacé seulement parce qu'il dépasse BANDE_LIBRE × son épaisseur
  {
    let src = fs.readFileSync(path.join(__dirname, "..", "js", "ktaDetection.js"), "utf8");
    if (!src.includes("BANDE_LIBRE = 20")) throw new Error("sabotage introuvable : BANDE_LIBRE = 20");
    src = src.replace("BANDE_LIBRE = 20", "BANDE_LIBRE = 1e9");
    const mod = { exports: {} };
    new Function("module", src)(mod);   // eslint-disable-line no-new-func
    const rs = await mod.exports.detecter(Object.assign({ lireBloc: lecteur(MUR), region: { x: 0, y: 0, w: MUR.W,
      h: MUR.H }, limites: { w: MUR.W, h: MUR.H } }, OPT_MUR));
    t("contre-épreuve : sans la limite du bout libre, le mur isolé est posé en pilier (" + rs.masses.length +
      " masses)", rs.masses.length === 2);
  }

  // ── Fond blanc : piliers de la couleur du fond, cernés d'un trait (curseur « Taille maximale ») ──
  for (const [nom, couleur] of [["blancs", BLANC], ["gris clair", [225, 225, 225]]]) {
    const sc = sceneBlanche(couleur);
    const dans = (m, p) => { const cx = m.boite.x + m.boite.w / 2, cy = m.boite.y + m.boite.h / 2;
      return cx >= p.x && cx <= p.x + p.w && cy >= p.y && cy <= p.y + p.h; };
    const ex = [sc.petit, sc.gros].map((p) => D.mesurerExemple(lecteurSync(sc.img), p.x + p.w / 2, p.y + p.h / 2));
    t("fond blanc, piliers " + nom + " : la pipette sur un pilier cerné donne un exemple (pas « le fond »)",
      ex.every((x) => x && !x.fond && !x.coupe), ex.map((x) => x && { fond: x.fond, coupe: x.coupe, aire: x.aire }));
    if (!ex.every((x) => x && !x.fond)) continue;
    const dd = D.reglagesDepuisExemples({ a: ex }, { a: "masse" });
    const avec = async (aireMax) => D.detecter({ lireBloc: lecteur(sc.img),
      region: { x: 0, y: 0, w: sc.img.W, h: sc.img.H }, limites: { w: sc.img.W, h: sc.img.H },
      classes: [{ id: "a", couleurs: ex.filter(Boolean).map((x) => x.rgb), tolerance: dd.tolerances.a }],
      reglages: Object.assign({ aireMax: aireMax }, D.reglagesPourTaille(dd.taille)) });
    const rMax = await avec(dd.tailleMax * dd.tailleMax), rSans = await avec(0);
    const nMax = sc.vrais.filter((p) => rMax.masses.some((m) => dans(m, p))).length;
    const geante = (r) => r.masses.filter((m) => m.aire > dd.tailleMax * dd.tailleMax).length;
    t("fond blanc, piliers " + nom + ", taille max déduite (" + dd.tailleMax + " px) : " + nMax + "/" +
      sc.vrais.length +
      " piliers, aucune masse plus grande que la taille max (" + rMax.ecartees + " écartée(s))",
      nMax >= 0.9 * sc.vrais.length && geante(rMax) === 0, { tolerance: dd.tolerances.a, taille: dd.taille });
    if (nom === "blancs") {
      t("contre-épreuve : sans taille maximale, le fond et les galeries sortent en masses géantes (" +
        geante(rSans) + ")",
        geante(rSans) > 0);
    }
  }

  // ── Plan au trait : piliers blancs cernés, galeries blanches, intrus, filigrane, flou, bruit ──
  const pt = plancheTrait(), nPt = pt.vrais.length;
  const centreDans = (m, v) => {
    const cx = m.boite.x + m.boite.w / 2, cy = m.boite.y + m.boite.h / 2;
    return cx >= v.x - 1 && cx <= v.x + v.w + 1 && cy >= v.y - 1 && cy <= v.y + v.h + 1;
  };
  const bilanPt = (r) => ({
    piliers: pt.vrais.filter((v) => r.masses.some((m) => centreDans(m, v))).length,
    intrus: r.masses.filter((m) => pt.intrus.some((v) => centreDans(m, v))).length,
    morceaux: r.masses.filter((m) => !pt.vrais.some((v) => centreDans(m, v)) &&
      !pt.intrus.some((v) => centreDans(m, v))).length });
  // Pipette au bord : chaque petit pilier (≤ 10 px) touché sur sa première rangée intérieure, des 4 côtés (le trait est
  // dans le carré 5 × 5 du doigt). Juste = épaisseur à ± 2 px de (côté − 1), la valeur d'un pilier net (chanfrein) ;
  // ± 2 : le flou déplace la frontière d'au plus 1 px de chaque côté.
  const petitsPt = pt.vrais.filter((v) => Math.min(v.w, v.h) <= 10);
  const touchersBord = (o) => {
    let justes = 0, traits = 0;
    petitsPt.forEach((v) => {
      [[v.x, v.y + v.h / 2], [v.x + v.w - 1, v.y + v.h / 2], [v.x + v.w / 2, v.y], [v.x + v.w / 2, v.y + v.h - 1]]
        .forEach(([x, y]) => {
          const m = exempleFenetre(pt.img, x, y, o);
          if (m && !m.fond && Math.abs(m.epaisseur - (Math.min(v.w, v.h) - 1)) <= 2) justes++;
          if (m && !m.fond && Math.min.apply(null, m.rgb) < 200) traits++;
        });
    });
    return { justes, traits, n: petitsPt.length * 4 };
  };
  const bordNouv = touchersBord({}), bordAnc = touchersBord({ nature: "trait" });
  t("plan au trait, pipette au bord de " + petitsPt.length + " petits piliers (4 côtés) : " + bordNouv.justes + "/" +
    bordNouv.n + " tailles justes, " + bordNouv.traits + " exemple(s) pris sur le trait",
    bordNouv.justes === bordNouv.n && bordNouv.traits === 0, bordNouv);
  t("contre-épreuve : règle du seul pixel le plus encré (sans viser le clair) → trait pris " + bordAnc.traits + "/" +
    bordAnc.n + ", tailles justes " + bordAnc.justes, bordAnc.traits > bordAnc.n / 2, bordAnc);
  // Trois touchers comme sur le terrain : un grand au centre, le plus petit près de son bord, un moyen au centre.
  const grandPt = pt.vrais.reduce((a, v) => (v.w * v.h > a.w * a.h ? v : a));
  const petitPt = pt.vrais.reduce((a, v) => (Math.min(v.w, v.h) < Math.min(a.w, a.h) ? v : a));
  const moyenPt = pt.vrais.find((v) => v.w >= 16 && v.w <= 20);
  const touchersPt = (o) => [exempleFenetre(pt.img, grandPt.x + grandPt.w / 2, grandPt.y + grandPt.h / 2, o),
    exempleFenetre(pt.img, petitPt.x, petitPt.y + Math.floor(petitPt.h / 2), o),
    exempleFenetre(pt.img, moyenPt.x + moyenPt.w / 2, moyenPt.y + moyenPt.h / 2, o)];
  const detPt = (ex, dd) => D.detecter({ lireBloc: lecteur(pt.img), region: { x: 0, y: 0, w: pt.img.W, h: pt.img.H },
    limites: { w: pt.img.W, h: pt.img.H },
    classes: [{ id: "a", couleurs: ex.filter(Boolean).map((x) => x.rgb), tolerance: dd.tolerances.a }],
    reglages: Object.assign({ aireMax: dd.tailleMax * dd.tailleMax }, D.reglagesPourTaille(dd.taille)) });
  const exPt = touchersPt({}), ddPt = D.reglagesDepuisExemples({ a: exPt.filter(Boolean) }, { a: "masse" });
  const vraiMin = Math.min(petitPt.w, petitPt.h) - 1;
  t("plan au trait, 3 touchers : exemples clairs cernés, taille minimale déduite " + ddPt.taille + " px (plus petit " +
    "pilier : " + vraiMin + " ± 1), tolérance " + ddPt.tolerances.a + " (≥ 15 : englobe le blanc bruité et le " +
    "filigrane)", exPt.every((x) => x && x.cerne) && Math.abs(ddPt.taille - vraiMin) <= 1 && ddPt.tolerances.a >= 15,
    { exemples: exPt.map((x) => x && [x.rgb, x.aire, x.epaisseur, x.ecartTrait, x.ecartAuDela]), deduits: ddPt });
  // Seuil des morceaux de galerie : 5 % des piliers. Hors des piliers et des intrus il ne reste que des éclats du
  // fond aux coins de l'image (filigrane) ; l'ancien plafond en fait plus de 15 %.
  const bPt = bilanPt(await detPt(exPt, ddPt));
  t("plan au trait, réglages déduits SANS curseur : " + bPt.piliers + "/" + nPt + " piliers (≥ 90 %), " +
    bPt.morceaux + " morceau(x) de galerie (≤ 5 %), intrus passés : " + bPt.intrus + " (boucles de 5 chiffres et " +
    "8 lettres, blanches et fermées comme un pilier)",
    bPt.piliers >= 0.9 * nPt && bPt.morceaux <= 0.05 * nPt, bPt);
  const exPlafond = exPt.filter(Boolean).map((x) => Object.assign({}, x, { cerne: false }));
  const ddPlafond = D.reglagesDepuisExemples({ a: exPlafond }, { a: "masse" });
  const bPlafond = bilanPt(await detPt(exPlafond, ddPlafond));
  t("contre-épreuve : ancien plafond (60 % de l'écart au fond, tolérance " + ddPlafond.tolerances.a + ") → " +
    bPlafond.morceaux + " morceaux de galerie (> 5 %)", bPlafond.morceaux > 0.05 * nPt, bPlafond);
  const exAnc = touchersPt({ nature: "trait" }).filter(Boolean).map((x) => Object.assign({}, x, { cerne: false }));
  const ddAnc = D.reglagesDepuisExemples({ a: exAnc }, { a: "masse" });
  const bAnc = bilanPt(await detPt(exAnc, ddAnc));
  t("contre-épreuve : les deux anciennes règles (exemple sur le trait + ancien plafond) → taille " + ddAnc.taille +
    " px, tolérance " + ddAnc.tolerances.a + ", " + bAnc.piliers + "/" + nPt + " piliers, " + bAnc.morceaux +
    " morceaux", ddAnc.taille <= 2 && bAnc.morceaux > 0.05 * nPt, bAnc);

  // ── Passe mixte : piliers clairs cernés ET fronts fins dans la même détection ──
  // Galerie entre deux traits noirs de 3 px, pilier blanc cerné d'un rectangle noir de 3 px dedans. Le fond et la
  // galerie, du blanc des piliers, sont écartés par la taille maximale : ils ne doivent pas effacer les traits. Le
  // cerne n'est pas un front tant que le pilier est gardé ; écarté par un curseur, le pilier le rend aux fronts.
  const mx = image(400, 300).rect(20, 120, 360, 3, NOIR).rect(20, 163, 360, 3, NOIR).anneau(180, 130, 46, 26, 3, NOIR);
  const exMxP = D.mesurerExemple(lecteurSync(mx), 200, 143);
  const exMxF = D.mesurerExemple(lecteurSync(mx), 100, 121, { nature: "trait" });
  const ddMx = D.reglagesDepuisExemples({ a: [exMxP], f: [exMxF] }, { a: "masse", f: "trait" });
  const mixte = (taille, autres) => lancer(mx, { classes: [
    { id: "a", couleurs: [exMxP.rgb], tolerance: ddMx.tolerances.a },
    { id: "f", nature: "trait", couleurs: [exMxF.rgb], tolerance: ddMx.tolerances.f }],
  reglages: Object.assign({ aireMax: ddMx.tailleMax * ddMx.tailleMax }, D.reglagesPourTaille(taille), autres || {}) });
  const mur = (tr, y) => Math.abs(bornes(tr)[1] - y) <= 2 && Math.abs(bornes(tr)[3] - y) <= 2 &&
    bornes(tr)[0] <= 24 && bornes(tr)[2] >= 376;
  const dansPilier = tr => bornes(tr)[0] >= 178 && bornes(tr)[1] >= 128 && bornes(tr)[2] <= 228 &&
    bornes(tr)[3] <= 158;
  const murs = rr => rr.traits.some(x => mur(x, 121.5)) && rr.traits.some(x => mur(x, 164.5));
  const cernes = rr => rr.traits.filter(dansPilier).length;
  const autres = rr => rr.traits.filter(x => !mur(x, 121.5) && !mur(x, 164.5) && !dansPilier(x)).length;
  const bilanMx = rr => ({ piliers: rr.masses.length, fronts: rr.traits.map(bornes) });
  r = await mixte(ddMx.taille);
  t("passe mixte (exemple de pilier clair cerné + exemple de front) : les 2 traits de la galerie sortent en entier, " +
    "le pilier est trouvé, son cerne n'est pas un front (" + r.traits.length + " front(s))",
  exMxP && exMxP.cerne && r.masses.length === 1 && murs(r) && r.traits.length === 2, bilanMx(r));
  const parTaille = [];
  for (const tl of [5, 9, ddMx.taille, 25]) {
    const x = await mixte(tl);
    parTaille.push({ taille: tl, piliers: x.masses.length, murs: murs(x), cernes: cernes(x), autres: autres(x) });
  }
  t("passe mixte, pilier gardé à toute taille minimale : les 2 traits entiers, aucun cerne ni autre front " +
    JSON.stringify(parTaille.map(v => [v.taille, v.piliers, v.murs, v.cernes])),
  parTaille.every(v => v.piliers === 1 && v.murs && v.cernes === 0 && v.autres === 0), parTaille);
  // pilier écarté par un curseur (taille minimale au-dessus de lui, ou taille maximale au-dessous) : son cerne
  // redevient un front, les 2 traits restent entiers
  for (const [nom, rr] of [["minimale (45 px)", await mixte(45)],
    ["maximale (20 px)", await mixte(ddMx.taille, { aireMax: 400 })]]) {
    t("passe mixte, pilier écarté par la taille " + nom + " : son cerne redevient un front (" + cernes(rr) +
      "), les 2 traits restent entiers", rr.masses.length === 0 && murs(rr) && cernes(rr) >= 1 && autres(rr) === 0,
    bilanMx(rr));
  }
  r = await mixte(ddMx.taille, { bloc: 128, marge: 64 });
  t("passe mixte sur petits blocs (128 px, marge 64) : mêmes 2 traits entiers après raccord, 1 pilier, pas de cerne",
    r.masses.length === 1 && murs(r) && r.traits.length === 2, bilanMx(r));

  // ── Cadre de page et pointillés (même planche que la passe mixte, exemples pris comme dans l'app) ──
  // Liseré noir de 2 px autour de l'image : « Tout le plan » n'en fait pas un front (mur en 3D tout autour).
  // Pilier cerné de pointillés (carrés 3 × 3 tous les 7 px) : les points sont reliés en anneau, le pilier sort ; seul
  // un anneau FERMÉ est relié : une ligne de points ouverte (limite, galerie en projection) et une trame de points
  // (grille 6 × 6) ne deviennent rien.
  const planche = (cadre, points) => {
    const im = image(400, 300).rect(20, 120, 360, 3, NOIR).rect(20, 163, 360, 3, NOIR)
      .anneau(180, 130, 46, 26, 3, NOIR);
    if (cadre) im.anneau(0, 0, 400, 300, 2, NOIR);
    if (points) {
      for (let x = 60; x <= 109; x += 7) im.rect(x, 200, 3, 3, NOIR).rect(x, 235, 3, 3, NOIR);
      for (let y = 200; y <= 235; y += 7) im.rect(60, y, 3, 3, NOIR).rect(109, y, 3, 3, NOIR);
      for (let x = 150; x <= 350; x += 7) im.rect(x, 270, 3, 3, NOIR);   // ligne de points ouverte
      for (let x = 250; x <= 285; x += 7) for (let y = 195; y <= 230; y += 7) im.rect(x, y, 3, 3, NOIR);   // trame
    }
    return im;
  };
  const passeSur = (im, o) => {
    const exP = exempleFenetre(im, 200, 143), exF = exempleFenetre(im, 100, 121, { nature: "trait" });
    const dd = D.reglagesDepuisExemples({ a: [exP], f: [exF] }, { a: "masse", f: "trait" });
    const cl = [{ id: "a", couleurs: [exP.rgb], tolerance: dd.tolerances.a },
      { id: "f", nature: "trait", couleurs: [exF.rgb], tolerance: dd.tolerances.f }];
    return (o.M || D).detecter({ lireBloc: lecteur(im), region: { x: 0, y: 0, w: im.W, h: im.H },
      limites: { w: im.W, h: im.H }, classes: o.frontSeul ? cl.slice(1) : cl,
      reglages: Object.assign({ aireMax: dd.tailleMax * dd.tailleMax }, D.reglagesPourTaille(dd.taille), o.r || {}) });
  };
  const auBordImg = tr => tr.points.every(p => p.x <= 8 || p.y <= 8 || p.x >= 392 || p.y >= 292);
  for (const [nom, o] of [["", {}], [" sur petits blocs (128 px, marge 64)", { r: { bloc: 128, marge: 64 } }]]) {
    const rc = await passeSur(planche(true, false), o);
    t("cadre de page (liseré de 2 px)" + nom + " : aucun front au bord de l'image, les 2 traits de la galerie " +
      "entiers, 1 pilier", rc.traits.length === 2 && murs(rc) && rc.masses.length === 1 &&
      !rc.traits.some(auBordImg), bilanMx(rc));
  }
  r = await passeSur(planche(true, false), { frontSeul: true });
  t("cadre de page, exemple de front seul : aucun front au bord de l'image (galerie et cerne du pilier gardés)",
    !r.traits.some(auBordImg) && murs(r) && r.traits.length === 3, bilanMx(r));
  r = await passeSur(planche(true, false), { M: sabote([["if (nc >= CERNE_PART * L) return;", ""]]) });
  t("contre-épreuve : sans la règle du cadre, le liseré sort en front au bord de l'image",
    r.traits.some(auBordImg), bilanMx(r));
  const dansPointilles = b => proche(b, [63, 203, 109, 235], 2);
  r = await passeSur(planche(false, true), {});
  t("pilier cerné de pointillés (passe mixte) : sort en pilier, son anneau n'est pas un front, la ligne de points " +
    "ouverte ne donne rien", r.masses.length === 2 && r.masses.some(m => dansPointilles(boiteDe(m))) &&
    r.traits.length === 2 && murs(r), bilanMx(r));
  r = await passeSur(planche(false, true), { frontSeul: true });
  const anneauPt = r.traits.filter(tr => proche(bornes(tr), [61.5, 201.5, 110.5, 236.5], 2));
  t("pilier cerné de pointillés, exemple de front seul : un front fermé autour du pilier, rien sur la ligne ouverte",
    anneauPt.length === 1 && Math.hypot(anneauPt[0].points[0].x - anneauPt[0].points.at(-1).x,
      anneauPt[0].points[0].y - anneauPt[0].points.at(-1).y) < 0.01 &&
    !r.traits.some(tr => bornes(tr)[1] >= 265) && !r.traits.some(tr => bornes(tr)[0] >= 245), bilanMx(r));
  r = await passeSur(planche(false, true), { M: sabote([["_comblerTrous(m, W, H, trouMax, true)",
    "_comblerTrous(m, W, H, trouMax, false)"]]) });
  t("contre-épreuve : pointillés non reliés côté masses, le pilier cerné de pointillés ne sort pas (" +
    r.masses.length + " pilier)", !r.masses.some(m => dansPointilles(boiteDe(m))), bilanMx(r));
  r = await passeSur(planche(false, true), { frontSeul: true,
    M: sabote([["_tracerSegments(T, W, H, _anneaux(_pointsDuMasque(T, W, H)), 1);", ""]]) });
  t("contre-épreuve : pointillés non reliés côté traits, aucun front autour du pilier",
    !r.traits.some(tr => proche(bornes(tr), [61.5, 201.5, 110.5, 236.5], 2)), bilanMx(r));

  // Pilier blanc touché au centre, fenêtre au fond lu GRIS (plan au trait serré) : le seuil tiré de l'écart au fond
  // tombait sous le bruit et la composante n'était qu'un lambeau du pilier.
  const serre = image(192, 192).rect(0, 0, 192, 192, [225, 225, 225]).rect(86, 86, 20, 20, NOIR)
    .rect(88, 88, 16, 16, BLANC).bruit(12);
  const exSerre = D.mesurerExemple(lecteurSync(serre), 96, 96);
  t("pilier blanc au centre, fond lu gris et bruité : le pilier entier (aire " + (exSerre && exSerre.aire) +
    " sur 256, épaisseur " + (exSerre && exSerre.epaisseur) + ")",
    exSerre && !exSerre.fond && exSerre.aire >= 230 && exSerre.aire <= 256 && exSerre.epaisseur >= 14, exSerre);

  // ── Recalcul sur les blocs gardés : pas de relecture de l'image ──
  let lectures = 0;
  const lireCompte = (x, y, w, h, e) => { lectures++; return lecteur(grand)(x, y, w, h, e); };
  const exLoc = D.executeurLocal();
  const r0 = await D.detecter({ lireBloc: lireCompte, region: { x: 0, y: 0, w: grand.W, h: grand.H },
    limites: { w: grand.W, h: grand.H }, classes: CLASSES, reglages: { aireMin: 100, ouverture: 7, bloc: 256 },
    executeur: exLoc, garder: true });
  const lus = lectures;
  const r1 = await D.recalculer(exLoc, { classes: CLASSES, reglages: D.reglagesPourTaille(45) });
  t("recalcul (taille 45 px) sur les blocs gardés : aucune relecture, compte changé (" + r0.masses.length + " → " +
    r1.masses.length + ")", r0.recalculable && lectures === lus && r1.masses.length < r0.masses.length,
    { lectures: lectures, lus: lus, recalculable: r0.recalculable });
  const r2 = await D.recalculer(exLoc, { classes: CLASSES, reglages: { aireMin: 100, ouverture: 7 } });
  t("recalcul aux réglages d'origine : même résultat que la détection", r2.masses.length === r0.masses.length);
  exLoc.fermer();
  const sansGarde = await D.detecter({ lireBloc: lecteur(grand), region: { x: 0, y: 0, w: grand.W, h: grand.H },
    limites: { w: grand.W, h: grand.H }, classes: CLASSES, executeur: D.executeurLocal() });
  t("sans « garder » : résultat non recalculable (l'appelant relit)", sansGarde.recalculable === false);

  // ── Résolution réduite ──
  r = await lancer(grand, { echelle: 0.5 });
  const red = r.masses.find(m => proche(boiteDe(m), [110, 110, 150, 150], 2.01));
  t("échelle 0,5 : coordonnées rendues en pixels du plan (à 2 px près)", !!red, r.masses.map(boiteDe));

  // ── Réglages en mètres ──
  const rm = D.depuisMetres({ ouvertureM: 0.5, aireMinM2: 0.25, simplificationM: 0.05 }, 20);
  t("réglages en mètres à 20 px/m : 10 px, 100 px², 1 px",
    rm.ouverture === 10 && rm.aireMin === 100 && rm.simplification === 1,
    rm);

  // ── Annulation ──
  const ac = { aborted: true };
  let annule = false;
  try { await lancer(grand, { signal: ac }); } catch (e) { annule = e.name === "AbortError"; }
  t("annulation : AbortError, rien rendu", annule);

  // ── Avancement ──
  const vus = [];
  await lancer(grand, Object.assign({ onProgres: (i, n) => vus.push(i + "/" + n) }, petitsBlocs));
  t("avancement : un appel par bloc, jusqu'à n/n", vus.length === 20 && vus[19] === "20/20", vus.slice(-1));

  // ── Remplir au clic (ktaDetection.js > remplir) : zone fermée par le trait, contour au MILIEU du trait ──
  // Tolérance du contour : 1 px. La fermeture (rayon 1) ne déplace pas un trait droit et au plus de 1 px une marche
  // d'escalier oblique ; le milieu d'un trait d'épaisseur impaire tombe au milieu d'un pixel (0,5 px) ; la
  // simplification (1 px) reste sous cette marge. Traits de 4 px pour les contrôles du milieu : le bord intérieur
  // (ancien comportement) y est à 2 px de l'attendu, au-delà de la tolérance.
  t("remplir : fonction exposée par le moteur", typeof D.remplir === "function", typeof D.remplir);
  if (typeof D.remplir === "function") {
    const distSeg = (p, a, b) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
      const u = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
      return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy);
    };
    const auBord = (p, poly) => Math.min(...poly.map((a, i) => distSeg(p, a, poly[(i + 1) % poly.length])));
    // écart de Hausdorff (sommets ↔ côtés) entre le contour rendu et le contour attendu
    const ecart = (pts, attendu) => {
      const rp = pts.map(p => [p.x, p.y]);
      return Math.max(...rp.map(p => auBord(p, attendu)), ...attendu.map(p => auBord(p, rp)));
    };
    const rectPts = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    // pilier cerné : intérieur blanc (x, y, w, h), trait noir de `ep` px autour ; trou de `trou` px en haut
    const cerne = (img, x, y, w, h, ep, trou) => {
      img.anneau(x - ep, y - ep, w + 2 * ep, h + 2 * ep, ep, NOIR);
      if (trou) img.rect(x + 10, y - ep, trou, ep, BLANC);
      return img;
    };
    // contour attendu : milieu du trait de `ep` px autour de l'intérieur (x, y, w, h)
    const milieu = (x, y, w, h, ep) => rectPts(x - ep / 2, y - ep / 2, w + ep, h + ep);
    // polygone convexe décalé de d px vers l'extérieur (côtés parallèles, sommets à leur intersection)
    const decale = (pts, d) => {
      const sens = Math.sign(pts.reduce((s, a, i) => {
        const b = pts[(i + 1) % pts.length]; return s + a[0] * b[1] - b[0] * a[1];
      }, 0));
      const lignes = pts.map((a, i) => {
        const b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const nx = sens * (b[1] - a[1]) / L, ny = -sens * (b[0] - a[0]) / L;
        return [[a[0] + nx * d, a[1] + ny * d], [b[0] - a[0], b[1] - a[1]]];
      });
      return lignes.map((l, i) => {
        const p = lignes[(i + lignes.length - 1) % lignes.length], det = p[1][0] * l[1][1] - p[1][1] * l[1][0];
        const u = ((l[0][0] - p[0][0]) * l[1][1] - (l[0][1] - p[0][1]) * l[1][0]) / det;
        return [p[0][0] + u * p[1][0], p[0][1] + u * p[1][1]];
      });
    };
    const R1 = D.remplir(lecteurSync(cerne(image(300, 300), 50, 40, 40, 30, 4, 0)), 70, 55);
    t("remplir : pilier cerné (trait 4 px) → contour au milieu du trait (≤ 1 px), aire 44 × 34 px",
      R1.points && ecart(R1.points, milieu(50, 40, 40, 30, 4)) <= 1 && Math.abs(R1.aire - 1496) <= 30, R1);
    const R2 = D.remplir(lecteurSync(cerne(image(300, 300), 50, 40, 40, 30, 2, 0)), 70, 55);
    t("remplir : pilier cerné (trait 2 px) → contour au milieu du trait (≤ 1 px)",
      R2.points && ecart(R2.points, milieu(50, 40, 40, 30, 2)) <= 1, R2);
    const obl = [[60, 40], [140, 70], [120, 150], [50, 120]];
    const io = image(250, 250).poly(decale(obl, 2), NOIR).poly(decale(obl, -2), BLANC);
    const RO = D.remplir(lecteurSync(io), 90, 90);
    // 🩸 La pointe d'un coin aigu tramé perd jusqu'à un pixel en diagonale : sommets attendus à ≤ 1,5 px ; les côtés,
    //   eux, à ≤ 1 px (chaque sommet rendu mesuré aux côtés attendus).
    const cotesO = RO.points ? Math.max(...RO.points.map(p => auBord([p.x, p.y], obl))) : Infinity;
    t("remplir : pilier oblique cerné (trait 4 px) → côtés au milieu du trait (≤ 1 px, coins ≤ 1,5), aire à 1 %",
      RO.points && cotesO <= 1 && ecart(RO.points, obl) <= 1.5 && Math.abs(RO.aire - _aireP(obl)) / _aireP(obl) < 0.01,
      RO.points && { cotes: cotesO, ecart: ecart(RO.points, obl), aire: RO.aire, attendue: _aireP(obl) });
    const voisins = cerne(cerne(image(300, 300), 50, 40, 40, 30, 4, 0), 94, 40, 40, 30, 4, 0);
    const RV = D.remplir(lecteurSync(voisins), 70, 55);
    t("remplir : deux piliers séparés par un trait de 4 px → partagé en son milieu (≤ 1 px)",
      RV.points && ecart(RV.points, milieu(50, 40, 40, 30, 4)) <= 1, RV);
    const RT = D.remplir(lecteurSync(cerne(image(300, 300), 50, 40, 40, 30, 4, 0).rect(62, 50, 16, 10, NOIR)), 55, 45);
    t("remplir : chiffre ou pastille dedans englobé (contour extérieur seul)",
      RT.points && ecart(RT.points, milieu(50, 40, 40, 30, 4)) <= 1, RT);
    const R1p = D.remplir(lecteurSync(cerne(image(300, 300), 50, 40, 40, 30, 2, 1)), 70, 55);
    t("remplir : trou de 1 px dans le trait fermé → rempli au même contour",
      R1p.points && ecart(R1p.points, milieu(50, 40, 40, 30, 2)) <= 1, R1p);
    const R2p = D.remplir(lecteurSync(cerne(image(300, 300), 50, 40, 40, 30, 2, 2)), 70, 55);
    t("remplir : trou de 2 px fermé → rempli",
      R2p.points && ecart(R2p.points, milieu(50, 40, 40, 30, 2)) <= 1, R2p);
    const R4p = D.remplir(lecteurSync(cerne(image(300, 300), 50, 40, 40, 30, 2, 4)), 70, 55);
    t("remplir : trou de 4 px → refus « ouvert »", R4p.refus === "ouvert", R4p);
    const R3p = D.remplir(lecteurSync(cerne(image(300, 300), 50, 40, 40, 30, 2, 3)), 70, 55);
    t("remplir : trou de 3 px → refus « ouvert » (la fermeture s'arrête à 2 px)", R3p.refus === "ouvert", R3p);
    // contre-épreuve : sans fermeture, le trou de 1 px fuit
    const R1s = D.remplir(lecteurSync(cerne(image(300, 300), 50, 40, 40, 30, 2, 1)), 70, 55, { fermeture: 0 });
    t("remplir : contre-épreuve sans fermeture → le trou de 1 px fuit (refus)", R1s.refus === "ouvert", R1s);
    const Rb = D.remplir(lecteurSync(image(300, 300).anneau(-5, 20, 60, 40, 2, NOIR)), 20, 40);
    t("remplir : zone ouverte sur le bord de l'image → refus « ouvert »", Rb.refus === "ouvert", Rb);
    // fenêtre lue plus petite que le contour (fermé dans l'image) : touche le bord de la région lue
    const grandC = cerne(image(400, 400), 50, 50, 220, 220, 2, 0);
    const fen = await lecteur(grandC)(100, 100, 100, 100, 1);
    const Rf = D.remplir(fen, 50, 50, { x0: 100, y0: 100 });
    t("remplir : zone qui dépasse la région lue → refus « ouvert »", Rf.refus === "ouvert", Rf);
    const Rp = D.remplir(lecteurSync(grandC), 150, 150);
    t("remplir : zone fermée au-delà du plafond (quart de la région lue) → refus « tropGrand »",
      Rp.refus === "tropGrand", Rp);
    const Rpm = D.remplir(lecteurSync(cerne(image(300, 300), 50, 40, 40, 30, 2, 0)), 70, 55, { aireMax: 1199 });
    t("remplir : plafond donné (aireMax 1199 < 1200) → refus « tropGrand »", Rpm.refus === "tropGrand", Rpm);
    const Rtr = D.remplir(lecteurSync(cerne(image(300, 300), 50, 40, 40, 30, 2, 0)), 49, 55);
    t("remplir : toucher sur le trait → refus « trait »", Rtr.refus === "trait", Rtr);
    const Rbr = D.remplir(lecteurSync(cerne(image(300, 300), 50, 40, 40, 30, 4, 0).bruit(8)), 70, 55);
    t("remplir : bruit ± 8 (compression) → même contour (≤ 1 px)",
      Rbr.points && ecart(Rbr.points, milieu(50, 40, 40, 30, 4)) <= 1, Rbr);
    const imgE = cerne(image(400, 400), 100, 80, 60, 40, 4, 0);
    const be = await lecteur(imgE)(40, 20, 200, 200, 0.5);
    const Re = D.remplir(be, (130 - 40) * 0.5, (100 - 20) * 0.5, { x0: 40, y0: 20, echelle: 0.5 });
    t("remplir : échelle 0,5 et coin de bloc → contour en pixels du plan (≤ 2 px)",
      Re.points && ecart(Re.points, milieu(100, 80, 60, 40, 4)) <= 2, Re);
    const pilierPlein = image(200, 200).rect(40, 40, 30, 20, ORANGE);
    const Rpl = D.remplir(lecteurSync(pilierPlein), 55, 50);
    t("remplir : pilier plein coloré sur fond blanc → son contour, sans gonfler sur le fond",
      Rpl.points && ecart(Rpl.points, rectPts(40, 40, 30, 20)) <= 1, Rpl);

    // ── Détection automatique : un pilier clair cerné s'arrête au milieu du trait, comme remplir ──
    // La classe porte `cerne` (reglagesDepuisExemples > cernees, vu par la pipette) ; sans lui (aplat), rien ne change.
    const autoCerne = async (img, px, py) => {
      const ex = D.mesurerExemple(lecteurSync(img), px, py), dd = D.reglagesDepuisExemples({ a: [ex] }, { a: "masse" });
      const r = await lancer(img, { classes: [{ id: "a", couleurs: [ex.rgb], tolerance: dd.tolerances.a,
        cerne: !!(dd.cernees && dd.cernees.a) }],
      reglages: Object.assign({ aireMax: dd.tailleMax * dd.tailleMax }, D.reglagesPourTaille(dd.taille)) });
      return { ex: ex, dd: dd, r: r };
    };
    const AC = await autoCerne(cerne(image(300, 300), 50, 40, 40, 30, 4, 0), 70, 55);
    t("détection auto : pilier cerné (trait 4 px) → contour au milieu du trait (≤ 1 px), aire 44 × 34 px",
      AC.ex.cerne && AC.dd.cernees && AC.dd.cernees.a && AC.r.masses.length === 1 &&
      ecart(AC.r.masses[0].points, milieu(50, 40, 40, 30, 4)) <= 1 &&
      Math.abs(AC.r.masses[0].aire - 1496) <= 30, { cernees: AC.dd.cernees, masses: AC.r.masses });
    const AC2 = await autoCerne(cerne(image(300, 300), 50, 40, 40, 30, 2, 0), 70, 55);
    t("détection auto : pilier cerné (trait 2 px) → contour au milieu du trait (≤ 1 px)",
      AC2.r.masses.length === 1 && ecart(AC2.r.masses[0].points, milieu(50, 40, 40, 30, 2)) <= 1, AC2.r.masses);
    const voisinsA = cerne(cerne(image(300, 300), 50, 40, 40, 30, 4, 0), 94, 40, 40, 30, 4, 0);
    const AV = await autoCerne(voisinsA, 70, 55);
    t("détection auto : deux piliers cernés voisins (mur de 4 px commun) → chacun jusqu'au milieu, 2 masses",
      AV.r.masses.length === 2 && AV.r.masses.every(m => m.aire > 1400 && m.aire < 1600),
      AV.r.masses.map(m => [m.aire, boiteDe(m)]));
    const APl = await autoCerne(pilierPlein, 55, 50);
    t("détection auto : pilier plein sur aplat (pas de trait) → contour inchangé, sans gonfler",
      !APl.ex.cerne && !(APl.dd.cernees && APl.dd.cernees.a) && APl.r.masses.length === 1 &&
      ecart(APl.r.masses[0].points, rectPts(40, 40, 30, 20)) <= 1, APl.r.masses);

    // ── Fermeture en repli : petit pilier flou (intérieur de 2 à 3 px) avalé par la fermeture ──
    const flouter = img => {   // flou 3 × 3 (moyenne), comme un plan scanné puis agrandi
      const src = Uint8ClampedArray.from(img.data);
      for (let j = 0; j < img.H; j++) for (let i = 0; i < img.W; i++) for (let c = 0; c < 3; c++) {
        let s = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x = i + dx, y = j + dy;
          if (x >= 0 && y >= 0 && x < img.W && y < img.H) { s += src[(y * img.W + x) * 4 + c]; n++; }
        }
        img.data[(j * img.W + i) * 4 + c] = s / n;
      }
      return img;
    };
    const petits = flouter(cerne(cerne(image(200, 200), 50, 40, 3, 3, 2, 0), 90, 40, 2, 4, 2, 0));
    // contour attendu : dans l'anneau extérieur du trait (flou : 1 px de plus), autour du point touché
    const dansAnneau = (r, x, y, w, h) => r.points && r.boite.x >= x - 3 && r.boite.y >= y - 3 &&
      r.boite.x + r.boite.w <= x + w + 3 && r.boite.y + r.boite.h <= y + h + 3 && r.aire >= 2;
    const Rf3 = D.remplir(lecteurSync(petits), 51, 41);
    t("remplir : pilier flou de 3 px avalé par la fermeture → rempli sans elle (repli), dans son trait", dansAnneau(Rf3,
      50, 40, 3, 3), Rf3);
    const Rf2 = D.remplir(lecteurSync(petits), 90, 41);
    t("remplir : pilier flou de 2 px × 4 → rempli par le repli", dansAnneau(Rf2, 90, 40, 2, 4), Rf2);
    const Rf3s = D.remplir(lecteurSync(petits), 51, 41, { repli: false });
    t("remplir : contre-épreuve sans repli → le pilier flou de 3 px est refusé (« trait »)", Rf3s.refus === "trait",
      Rf3s);
    const Rtr2 = D.remplir(lecteurSync(cerne(image(300, 300), 50, 40, 40, 30, 2, 0)), 48, 55);
    t("remplir : toucher au cœur du trait → toujours refusé, le repli ne remplit jamais le trait",
      Rtr2.refus === "trait", Rtr2);

    // ── Plafond en mètres (plan à échelle connue), sinon relatif à l'image ──
    t("remplir : plafond exposé (plafondRemplir)", typeof D.plafondRemplir === "function");
    if (typeof D.plafondRemplir === "function") {
      const sans = D.plafondRemplir(null), a10 = D.plafondRemplir(10);
      const petite = D.plafondRemplir(null, { largeur: 1200, hauteur: 900 });
      const grande = D.plafondRemplir(null, { largeur: 30000, hauteur: 12000 });
      t("remplir : sans échelle ni image, plafond 1 024 × 1 024 px, sans côté maximal",
        sans.aireMax === 1024 * 1024 && !sans.coteMax && sans.cote === 1024, sans);
      t("remplir : sans échelle, petite image (1 200 × 900) → 1 024 px de côté au moins",
        petite.cote === 1024 && petite.aireMax === 1024 * 1024 && !petite.coteMax, petite);
      t("remplir : sans échelle, grande image (30 000 × 12 000) → le quart du petit côté (3 000 px)",
        grande.cote === 3000 && grande.aireMax === 3000 * 3000 && !grande.coteMax, grande);
      t("remplir : à 10 px/m, côté maximal " + D.REMPLIR.coteMaxM + " m = " + a10.coteMax + " px",
        D.REMPLIR.coteMaxM === 80 && a10.coteMax === 800 && a10.aireMax === 800 * 800 && a10.cote === 800, a10);
      // massif fictif de 60 × 60 m à 10 px/m : rempli
      const m60 = cerne(image(800, 800), 100, 100, 600, 600, 4, 0);
      const R60 = D.remplir(lecteurSync(m60), 400, 400, a10);
      t("remplir : massif fictif de 60 m (plan à 10 px/m) → rempli", !!R60.points, R60.refus);
      // massif fictif de 900 px sans échelle : rempli ; le même à 10 px/m (90 m) : refusé
      const m900 = cerne(image(1100, 1100), 100, 100, 900, 900, 4, 0);
      const R900 = D.remplir(lecteurSync(m900), 550, 550, { aireMax: sans.aireMax });
      t("remplir : massif fictif de 900 px sans échelle → rempli", !!R900.points, R900.refus);
      const R90 = D.remplir(lecteurSync(m900), 550, 550, a10);
      t("remplir : le même à 10 px/m (90 m, au-delà de 80 m) → refus « tropGrand »", R90.refus === "tropGrand", R90);
      // galerie fictive fermée : 1 000 × 16 px (100 m × 1,6 m à 10 px/m), aire sous le plafond mais trop longue
      const gal = image(1200, 200).anneau(98, 98, 1004, 20, 2, NOIR);
      const Rg = D.remplir(lecteurSync(gal), 500, 108, a10);
      t("remplir : galerie fictive fermée de 100 m (plan à 10 px/m) → refus « tropGrand »", Rg.refus === "tropGrand", Rg);
      const Rgs = D.remplir(lecteurSync(gal), 500, 108, { aireMax: sans.aireMax });
      t("remplir : la même galerie sans échelle passe (aire seule bornée) : c'est le côté en mètres qui la refuse",
        !!Rgs.points, Rgs.refus);
      // galerie ouverte (deux traits, ouverte aux deux bouts) : refusée « ouvert », avec ou sans échelle
      const ouv = image(1200, 200).rect(100, 96, 1000, 3, NOIR).rect(100, 121, 1000, 3, NOIR);
      const Ro = D.remplir(lecteurSync(ouv), 600, 110, a10);
      const Ros = D.remplir(lecteurSync(ouv), 600, 110, { aireMax: sans.aireMax });
      t("remplir : galerie ouverte → refus « ouvert », avec ou sans échelle (jamais une zone partielle)",
        Ro.refus === "ouvert" && Ros.refus === "ouvert", [Ro.refus, Ros.refus]);
      // grande structure plausible : 30 × 25 m à 10 px/m
      const gros = cerne(image(500, 400), 60, 60, 300, 250, 4, 0);
      const Rgr = D.remplir(lecteurSync(gros), 200, 180, a10);
      t("remplir : grande structure plausible (30 × 25 m, plan à 10 px/m) → remplie", !!Rgr.points, Rgr.refus);

      // ── Plafond selon l'appareil (téléphone 80 m, ordinateur 200 m) et « Réessayer en plus grand » (× 2 au plus) ──
      const tel2 = D.plafondRemplir(10, null, { facteur: 2 }), pc1 = D.plafondRemplir(10, null, { pc: true });
      const pc2 = D.plafondRemplir(10, null, { pc: true, facteur: 2 });
      const pc4 = D.plafondRemplir(10, null, { pc: true, facteur: 4 });
      t("remplir : téléphone 80 m, un essai au double permis (encore) ; après l'essai 160 m, plus d'essai",
        a10.metres === 80 && a10.encore === true && tel2.metres === 160 && tel2.coteMax === 1600 && tel2.encore === false,
        [a10, tel2]);
      t("remplir : ordinateur 200 m (2 000 px à 10 px/m), puis 400 m au plus (facteur borné à " + D.REMPLIR.essaiMax +
        ")", pc1.metres === 200 && pc1.coteMax === 2000 && pc1.encore === true && pc2.metres === 400 &&
        pc2.coteMax === 4000 && pc2.encore === false && pc4.coteMax === 4000, [pc1, pc2, pc4]);
      const pcSans = D.plafondRemplir(null, null, { pc: true });
      const pcGrande = D.plafondRemplir(null, { largeur: 30000, hauteur: 12000 }, { pc: true });
      const pcSans2 = D.plafondRemplir(null, null, { pc: true, facteur: 2 });
      t("remplir : sans échelle sur ordinateur, × " + D.REMPLIR.multiplicateurPc + " (2 560 px au moins, 7 500 px sur " +
        "une image de 30 000 × 12 000), puis le double", pcSans.cote === 2560 && !pcSans.coteMax &&
        pcGrande.cote === 7500 && pcSans2.cote === 5120 && pcSans.metres === null, [pcSans, pcGrande, pcSans2]);
      // masse fictive de 120 m à 10 px/m (1 200 px) : refusée au téléphone, acceptée après Réessayer et sur ordinateur
      const m120 = cerne(image(1400, 1400), 100, 100, 1200, 1200, 4, 0);
      const R120t = D.remplir(lecteurSync(m120), 700, 700, a10);
      const R120e = D.remplir(lecteurSync(m120), 700, 700, tel2);
      const R120p = D.remplir(lecteurSync(m120), 700, 700, pc1);
      t("remplir : masse fictive de 120 m → refusée au téléphone (80 m, « tropGrand »)", R120t.refus === "tropGrand",
        R120t.refus);
      t("remplir : la même après « Réessayer » au téléphone (160 m) → remplie, ≈ 14 400 m² au milieu du trait",
        !!R120e.points && Math.abs(R120e.aire / 100 - 120.4 * 120.4) < 60, R120e.refus || R120e.aire);
      t("remplir : la même sur ordinateur (200 m) → remplie", !!R120p.points, R120p.refus);
      // la même au trait troué de 4 px, entourée de piliers et de galeries jusqu'au bord : toujours refusée, au
      //   maximum de l'ordinateur (400 m), en pleine résolution comme lue à résolution réduite (0,5)
      const dense = cerne(image(1600, 1600), 200, 200, 1200, 1200, 4, 4);
      for (let gy = 0; gy < 1600; gy += 100) for (let gx = 0; gx < 1600; gx += 100) {
        if (gx + 90 > 176 && gx < 1424 && gy + 90 > 176 && gy < 1424) continue;   // galerie de 2 m autour de la masse
        dense.anneau(gx + 10, gy + 10, 80, 80, 3, NOIR);
      }
      const reduire = img => {   // moyenne 2 × 2 (ordre d'idée du drawImage de la fenêtre réduite)
        const r = image(img.W / 2, img.H / 2);
        for (let y = 0; y < r.H; y++) for (let x = 0; x < r.W; x++) for (let c = 0; c < 3; c++) {
          const k = (y * 2 * img.W + x * 2) * 4 + c;
          r.data[(y * r.W + x) * 4 + c] = (img.data[k] + img.data[k + 4] + img.data[k + img.W * 4] +
            img.data[k + img.W * 4 + 4]) / 4;
        }
        return r;
      };
      const Rtp = D.remplir(lecteurSync(dense), 800, 800, pc2);
      const demi = reduire(dense);
      const o05 = Object.assign({ echelle: 0.5 }, pc2);
      const Rtr = D.remplir(lecteurSync(demi), 400, 400, o05);
      const Rtc = D.remplir(lecteurSync(demi), 400, 400, Object.assign({ fermeture: 1 }, o05));
      t("remplir : masse de 120 m au trait troué de 4 px, au maximum de l'ordinateur (400 m) → refusée",
        Rtp.refus === "ouvert", Rtp.refus || "remplie");
      t("remplir : la même lue à résolution réduite (0,5) → toujours refusée (pas de fermeture sous 0,75)",
        Rtr.refus === "ouvert", Rtr.refus || "remplie");
      t("remplir : contre-épreuve, fermeture de rayon 1 à 0,5 → le trou de 4 px (2 px lus) est bouché, la masse passe",
        !!Rtc.points, Rtc.refus);
      const Rpr = D.remplir(lecteurSync(reduire(m120)), 350, 350, Object.assign({ echelle: 0.5 }, pc1));
      t("remplir : masse de 120 m sans trou, lue à 0,5 → remplie", !!Rpr.points, Rpr.refus);
    }

    // ── Affiner les contours (trait bruité de ± 2 px, plan fictif à 20 px/m : tolérance 0,25 m = 5 px) ──
    // Lissage toujours ; redressement en rectangle (côtés droits, angles droits) seulement pour une forme presque
    // rectangle. Sans l'option : le résultat d'avant, à l'identique (empreintes relevées sur le moteur d'avant).
    const EMPREINTE_REMPLIR = "33:503648", EMPREINTE_DETECTION = "68:2206263";
    const rectP = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    const tourne = (pts, deg, cx, cy) => {
      const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      return pts.map(p => [cx + (p[0] - cx) * c - (p[1] - cy) * s, cy + (p[0] - cx) * s + (p[1] - cy) * c]);
    };
    const cercle = (cx, cy, r, n) => Array.from({ length: n }, (_, i) =>
      [cx + r * Math.cos(2 * Math.PI * i / n), cy + r * Math.sin(2 * Math.PI * i / n)]);
    // virage total ÷ 2π : 1 pour un contour convexe sans dent, bien plus pour un contour en dent de scie
    const virage = pts => {
      let s = 0;
      for (let i = 0, n = pts.length; i < n; i++) {
        const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n];
        let d = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x);
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        s += Math.abs(d);
      }
      return s / (2 * Math.PI);
    };
    // plus grand écart d'un angle à 90° (degrés), et orientation du premier côté (degrés, modulo 90)
    const ecartAngleDroit = pts => Math.max(...pts.map((b, i) => {
      const a = pts[(i + pts.length - 1) % pts.length], c = pts[(i + 1) % pts.length];
      const u = [a.x - b.x, a.y - b.y], v = [c.x - b.x, c.y - b.y];
      const cos = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]));
      return Math.abs(Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI - 90);
    }));
    const orientation = pts => {
      const a = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180 / Math.PI;
      return ((a % 90) + 90) % 90;
    };
    const empreinte = pts => pts.length + ":" + Math.round(pts.reduce((s, p, i) => s + (i + 1) * (p.x * 3 + p.y * 7),
      0) * 10) / 10;
    const tolA = typeof D.toleranceAffinage === "function" ? D.toleranceAffinage(20) : 5;
    t("affiner : tolérance exposée (toleranceAffinage), 0,25 m à 20 px/m = 5 px",
      typeof D.toleranceAffinage === "function" && Math.abs(D.toleranceAffinage(20) - 5) < 1e-9,
      typeof D.toleranceAffinage === "function" ? D.toleranceAffinage(20) : "absente");
    t("affiner : sans échelle, repli en px (AFFINER.repliPx)", typeof D.toleranceAffinage === "function" &&
      !!D.AFFINER && D.toleranceAffinage(null) === D.AFFINER.repliPx && D.AFFINER.repliPx > 0,
      D.AFFINER || null);
    const planche = (poly, o) => lecteurSync(bordBruite(image(200, 200), poly, "trait", NOIR, o || {}));
    const carre = rectP(60, 60, 80, 80);
    [7, 11, 23].forEach(g => {
      const b = planche(carre, { graine: g });
      const Ra = D.remplir(b, 100, 100, { affiner: tolA }), Rs = D.remplir(b, 100, 100);
      t("affiner : carré au trait bruité ± 2 px (graine " + g + ") → rectangle, angles droits (± 1°), à 2 px du " +
        "carré", Ra.points && Ra.points.length === 4 && ecartAngleDroit(Ra.points) <= 1 && ecart(Ra.points, carre) <= 2,
        Ra.points ? { n: Ra.points.length, angle: ecartAngleDroit(Ra.points), ecart: ecart(Ra.points, carre) } : Ra);
      t("affiner : contre-épreuve sans l'option → le même carré sort en dent de scie (> 8 sommets, virage > 2)",
        Rs.points && Rs.points.length > 8 && virage(Rs.points) > 2, Rs.points && Rs.points.length);
    });
    const oblique = tourne(rectP(60, 70, 90, 60), 20, 105, 100);
    const Rob = D.remplir(planche(oblique), 105, 100, { affiner: tolA });
    t("affiner : rectangle tourné de 20°, trait bruité → rectangle tourné (20 ± 1,5°), angles droits, à 2,5 px",
      Rob.points && Rob.points.length === 4 && ecartAngleDroit(Rob.points) <= 1 &&
      Math.abs(orientation(Rob.points) - 20) <= 1.5 && ecart(Rob.points, oblique) <= 2.5,
      Rob.points ? { n: Rob.points.length, o: orientation(Rob.points), ecart: ecart(Rob.points, oblique) } : Rob);
    const disque = cercle(100, 100, 40, 72);
    const Rdi = D.remplir(planche(disque), 100, 100, { affiner: tolA });
    const Rdis = D.remplir(planche(disque), 100, 100);
    t("affiner : pilier rond au trait bruité → pas un rectangle (≥ 8 sommets), lissé (virage ≤ 1,05), aire à 4 %",
      Rdi.points && Rdi.points.length >= 8 && virage(Rdi.points) <= 1.05 &&
      Math.abs(Rdi.aire - Math.PI * 1600) <= 0.04 * Math.PI * 1600,
      Rdi.points ? { n: Rdi.points.length, v: virage(Rdi.points), aire: Rdi.aire } : Rdi);
    t("affiner : contre-épreuve sans l'option → le rond en dent de scie (virage > 2)",
      Rdis.points && virage(Rdis.points) > 2, Rdis.points && virage(Rdis.points));
    const petitRond = cercle(100, 100, 12, 40);
    const Rpr = D.remplir(planche(petitRond), 100, 100, { affiner: tolA });
    t("affiner : petit pilier rond (Ø 24 px) → pas un rectangle", Rpr.points && Rpr.points.length > 4,
      Rpr.points && Rpr.points.length);
    const penta = [[60, 70], [140, 60], [150, 120], [100, 150], [55, 130]];
    const Rpe = D.remplir(planche(penta), 100, 100, { affiner: tolA });
    t("affiner : pilier irrégulier (pentagone) → garde sa forme (≥ 5 sommets, à 3 px), lissé (virage ≤ 1,05)",
      Rpe.points && Rpe.points.length >= 5 && ecart(Rpe.points, penta) <= 3 && virage(Rpe.points) <= 1.05,
      Rpe.points ? { n: Rpe.points.length, e: ecart(Rpe.points, penta), v: virage(Rpe.points) } : Rpe);
    const trapeze = [[60, 60], [140, 60], [150, 140], [50, 140]];
    const Rtz = D.remplir(planche(trapeze), 100, 100, { affiner: tolA });
    t("affiner : trapèze (côtés à 7°) → pas redressé en rectangle (un angle à plus de 4° du droit), à 3 px",
      Rtz.points && ecartAngleDroit(Rtz.points) > 4 && ecart(Rtz.points, trapeze) <= 3,
      Rtz.points ? { n: Rtz.points.length, a: ecartAngleDroit(Rtz.points), e: ecart(Rtz.points, trapeze) } : Rtz);
    const enL = [[50, 50], [150, 50], [150, 100], [100, 100], [100, 150], [50, 150]];
    const RL = D.remplir(planche(enL), 70, 70, { affiner: tolA });
    t("affiner : pilier en L → garde son angle rentrant (≥ 6 sommets, à 3 px)",
      RL.points && RL.points.length >= 6 && ecart(RL.points, enL) <= 3,
      RL.points ? { n: RL.points.length, e: ecart(RL.points, enL) } : RL);
    // case décochée : le résultat d'avant, inchangé
    const bC = planche(carre), R0 = D.remplir(bC, 100, 100), R00 = D.remplir(bC, 100, 100, { affiner: 0 });
    t("affiner : option absente ou à 0 → même résultat", JSON.stringify(R0) === JSON.stringify(R00));
    t("affiner : option absente → contour d'avant à l'identique (empreinte " + EMPREINTE_REMPLIR + ")",
      R0.points && empreinte(R0.points) === EMPREINTE_REMPLIR, R0.points && empreinte(R0.points));
    const Rcp = D.remplir(lecteurSync(cerne(image(300, 300), 50, 40, 40, 30, 4, 0)), 70, 55, { affiner: tolA });
    t("affiner : pilier cerné net → toujours au milieu du trait (≤ 1 px)",
      Rcp.points && ecart(Rcp.points, milieu(50, 40, 40, 30, 4)) <= 1, Rcp);

    // détection automatique : même moteur, masses au bord bruité
    const ORANGE_A = [{ id: "a", couleurs: [ORANGE], tolerance: 14 }];
    const masse = poly => bordBruite(image(200, 200), poly, "masse", ORANGE, {});
    const det = async (img, rg) => (await D.detecter({ lireBloc: lecteur(img), region: { x: 0, y: 0, w: 200, h: 200 },
      limites: { w: 200, h: 200 }, classes: ORANGE_A, reglages: Object.assign({ aireMin: 100, ouverture: 3 }, rg) }))
      .masses;
    const Dc = await det(masse(carre), { affiner: tolA }), Dcs = await det(masse(carre), {});
    t("affiner (détection) : masse carrée au bord bruité → rectangle, angles droits, à 2 px du carré",
      Dc.length === 1 && Dc[0].points.length === 4 && ecartAngleDroit(Dc[0].points) <= 1 &&
      ecart(Dc[0].points, carre) <= 2, Dc.map(m => ({ n: m.points.length, e: ecart(m.points, carre) })));
    t("affiner (détection) : option absente → contour d'avant à l'identique (empreinte " + EMPREINTE_DETECTION + ")",
      Dcs.length === 1 && empreinte(Dcs[0].points) === EMPREINTE_DETECTION, Dcs.map(m => empreinte(m.points)));
    const Dd = await det(masse(disque), { affiner: tolA });
    t("affiner (détection) : masse ronde au bord bruité → pas un rectangle, lissée (virage ≤ 1,05)",
      Dd.length === 1 && Dd[0].points.length >= 8 && virage(Dd[0].points) <= 1.05,
      Dd.map(m => ({ n: m.points.length, v: virage(m.points) })));
    const exA = D.executeurLocal();
    await D.detecter({ lireBloc: lecteur(masse(carre)), region: { x: 0, y: 0, w: 200, h: 200 },
      limites: { w: 200, h: 200 }, classes: ORANGE_A, reglages: { aireMin: 100, ouverture: 3 }, executeur: exA,
      garder: true });
    const Drc = await D.recalculer(exA, { classes: ORANGE_A, reglages: { aireMin: 100, ouverture: 3, affiner: tolA } });
    exA.fermer();
    t("affiner (détection) : recalcul sur les blocs gardés avec l'option → rectangle (case cochée après coup)",
      Drc.masses.length === 1 && Drc.masses[0].points.length === 4, Drc.masses.map(m => m.points.length));
  }

  // ── Worker : le fichier charge le moteur et répond à un message ──
  const src = fs.readFileSync(path.join(__dirname, "..", "js", "ktaDetectionWorker.js"), "utf8");
  const envoyes = [];
  const self = { postMessage: m => envoyes.push(m) };
  self.importScripts = function (f) {
    t("worker : importe ktaDetection.js du même dossier", f === "ktaDetection.js", f);
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"), ctx);
  };
  const ctx = vm.createContext({ self, importScripts: self.importScripts, Uint8Array, Uint8ClampedArray, Int32Array,
    Math, Map, Promise, console, setTimeout });
  ctx.self = self;
  vm.runInContext(src, ctx);
  const b = await lecteur(image(100, 100).rect(10, 10, 40, 40, ORANGE))(0, 0, 100, 100, 1);
  self.onmessage({ data: { id: 7, bloc: { data: b.data, w: b.w, h: b.h, x0: 0, y0: 0, echelle: 1, classes: CLASSES,
    reglages: D.REGLAGES } } });
  t("worker : répond { id, resultat } avec la masse", envoyes.length === 1 && envoyes[0].id === 7 &&
    envoyes[0].resultat && envoyes[0].resultat.masses.length === 1, envoyes[0]);
  self.onmessage({ data: { id: 8, bloc: null } });
  t("worker : une erreur revient en { id, erreur }, sans casser le worker", envoyes[1] && envoyes[1].id === 8 &&
    typeof envoyes[1].erreur === "string");
  const bg = await lecteur(image(100, 100).rect(10, 10, 40, 40, ORANGE))(0, 0, 100, 100, 1);
  self.onmessage({ data: { id: 9, garder: true, bloc: { data: bg.data, w: bg.w, h: bg.h, x0: 0, y0: 0, echelle: 1,
    classes: CLASSES, reglages: D.REGLAGES } } });
  self.onmessage({ data: { id: 10, recalculer: { classes: CLASSES, reglages: D.reglagesPourTaille(60) } } });
  t("worker : bloc gardé (garde), recalcul sans le renvoyer (taille 60 px → plus de masse)",
    envoyes[2] && envoyes[2].resultat.garde === true && Array.isArray(envoyes[3] && envoyes[3].resultat) &&
    envoyes[3].resultat.length === 1 && envoyes[3].resultat[0].masses.length === 0, [envoyes[2], envoyes[3]]);
  // Remplir au clic sur un front : même calcul dans le worker et par executeurLocal (repli sans Worker) qu'en direct
  {
    const pf = plancheFronts(), oF = { x0: 0, y0: 0, echelle: 1, existants: [{ points: [{ x: 300, y: 32 }, { x: 350, y: 32 }] }] };
    const bloc = () => ({ data: new Uint8ClampedArray(pf.data), w: pf.W, h: pf.H });
    const direct = JSON.stringify([D.suivreTrait(bloc(), 80, 32, oF), D.suivreTrait(bloc(), 220, 152, oF),
      D.suivreTrait(bloc(), 2, 2, oF)]);
    const parWorker = [80, 220, 2].map(function (x, i) {
      self.onmessage({ data: { id: 20 + i, suivreTrait: { b: bloc(), px: x, py: x === 2 ? 2 : (x === 80 ? 32 : 152),
        o: oF } } });
      return envoyes[envoyes.length - 1];
    });
    t("worker : suivreTrait répond { id, resultat } identique au calcul direct (front, carrefour, refus)",
      parWorker.every((m, i) => m.id === 20 + i) && JSON.stringify(parWorker.map(m => m.resultat)) === direct,
      parWorker.map(m => m.id));
    const exL = D.executeurLocal();
    const parLocal = await Promise.all([[80, 32], [220, 152], [2, 2]].map(c => exL.suivreTrait(bloc(), c[0], c[1], oF)));
    exL.fermer();
    t("executeurLocal : suivreTrait (repli sans Worker) identique au calcul direct", JSON.stringify(parLocal) === direct);
    self.onmessage({ data: { id: 30, suivreTrait: { b: null, px: 1, py: 1, o: {} } } });
    t("worker : un suivreTrait en erreur revient en { id, erreur }", envoyes[envoyes.length - 1].id === 30 &&
      typeof envoyes[envoyes.length - 1].erreur === "string");
  }
  // Remplir au clic (forme fermée) : même calcul dans le worker et par executeurLocal qu'en direct
  {
    const pr = image(300, 240).anneau(56, 46, 128, 98, 4, NOIR), oR = { x0: 10, y0: 20, echelle: 1, aireMax: 40000 };
    const bloc = () => ({ data: new Uint8ClampedArray(pr.data), w: pr.W, h: pr.H });
    const coups = [[120, 95], [5, 5], [58, 95]];
    const direct = JSON.stringify(coups.map(c => D.remplir(bloc(), c[0], c[1], oR)));
    const parWorker = coups.map(function (c, i) {
      self.onmessage({ data: { id: 40 + i, remplir: { b: bloc(), px: c[0], py: c[1], o: oR } } });
      return envoyes[envoyes.length - 1];
    });
    t("worker : remplir répond { id, resultat } identique au calcul direct (zone, ouvert, toucher sur le trait)",
      parWorker.every((m, i) => m.id === 40 + i) && JSON.stringify(parWorker.map(m => m.resultat)) === direct &&
      !!parWorker[0].resultat.points, parWorker.map(m => m.id));
    const exL = D.executeurLocal();
    const parLocal = await Promise.all(coups.map(c => exL.remplir(bloc(), c[0], c[1], oR)));
    exL.fermer();
    t("executeurLocal : remplir (repli sans Worker) identique au calcul direct", JSON.stringify(parLocal) === direct);
  }
  // Exécuteur par worker : fermer() rejette un suivreTrait en attente (AbortError), jamais un bloc en attente
  {
    const postes = [];
    let termine = false;
    const FauxWorker = function () { this.postMessage = (m, tr) => postes.push({ m: m, tr: tr || [] }); this.terminate = () => { termine = true; }; };
    const ctxW = vm.createContext({ Worker: FauxWorker, Uint8Array, Uint8ClampedArray, Int32Array, Float64Array,
      Float32Array, Uint16Array, Uint32Array, Int16Array, Int8Array, Math, Map, Set, Promise, console, setTimeout,
      Object, Array, Number, JSON, Error, Infinity, NaN });
    ctxW.self = ctxW;
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "ktaDetection.js"), "utf8"), ctxW);
    const exW = ctxW.KtaDetection.executeurWorker("x.js");
    const im1 = image(10, 10);
    let issueT = null, issueB = "en attente", issueR = null;
    exW.suivreTrait({ data: im1.data, w: 10, h: 10 }, 1, 1, {}).catch(err => { issueT = err && err.name; });
    const im2 = image(10, 10);
    exW.remplir({ data: im2.data, w: 10, h: 10 }, 1, 1, {}).catch(err => { issueR = err && err.name; });
    exW.executer({ data: image(10, 10).data, w: 10, h: 10 }).then(() => { issueB = "résolu"; },
      () => { issueB = "rejeté"; });
    exW.fermer();
    await new Promise(r => setTimeout(r, 0));
    t("executeurWorker : suivreTrait envoyé (tampon transféré), fermer() le rejette en AbortError, le bloc reste en " +
      "attente (remplir de même)", postes.length === 3 && !!postes[0].m.suivreTrait &&
      postes[0].tr.length === 1 && postes[0].tr[0] === postes[0].m.suivreTrait.b.data.buffer && termine && issueT === "AbortError" &&
      issueB === "en attente" && !!postes[1].m.remplir && postes[1].tr[0] === postes[1].m.remplir.b.data.buffer &&
      issueR === "AbortError", { postes: postes.length, issueT, issueB, issueR });
  }

  // ── Limites { x0, y0, x1, y1 } : emprise d'un calque qui déborde de l'image (bornes négatives) ──
  {
    const im = image(400, 300).rect(60, 230, 40, 40, ORANGE).rect(280, 50, 40, 40, ORANGE);
    const lire = lecteur(im), OX = 100, OY = 100;   // px plan = px de l'image − 100
    const decale = (x, y, w, h, e) => lire(x + OX, y + OY, w, h, e);
    const lim = { x0: -OX, y0: -OY, x1: 400 - OX, y1: 300 - OY };
    const rl = await D.detecter({ lireBloc: decale, region: { x: lim.x0, y: lim.y0, w: 400, h: 300 }, limites: lim,
      classes: CLASSES, reglages: { aireMin: 100, ouverture: 7, bloc: 128, marge: 32 } });
    const bx = rl.masses.map(boiteDe);
    t("limites négatives : 2 masses, rien de « trop grand »", rl.masses.length === 2 && rl.tropGrands.length === 0,
      { n: rl.masses.length, trop: rl.tropGrands.length });
    t("limites négatives : masse en coordonnées négatives entière (-40,130)-(0,170)",
      bx.some(b => proche(b, [-40, 130, 0, 170], 0.01)), bx);
    t("limites négatives : masse à cheval sur x = 200 (bord d'une image plus petite) entière (180,-50)-(220,-10)",
      bx.some(b => proche(b, [180, -50, 220, -10], 0.01)), bx);
    const rc = await D.detecter({ lireBloc: decale, region: { x: -500, y: -500, w: 2000, h: 2000 }, limites: lim,
      classes: CLASSES, reglages: { aireMin: 100, ouverture: 7, bloc: 128, marge: 32 } });
    t("région plus grande que les limites : ramenée dedans, mêmes 2 masses", rc.masses.length === 2 &&
      rc.blocs === rl.blocs, { n: rc.masses.length, blocs: [rc.blocs, rl.blocs] });
  }

  // ── Galeries → tracés (planche scripts/smoke/scene-galeries.js) ──
  await verifierGaleries();

  // ── Remplir au clic : front de taille ──
  verifierFronts();

  // ── Pas de DOM dans le moteur ──
  const moteur = fs.readFileSync(path.join(__dirname, "..", "js", "ktaDetection.js"), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  t("moteur pur : ni document, ni map, ni APP_CONFIG", !/\bdocument\.|window\.map\b|APP_CONFIG/.test(moteur));

  console.log(ko ? "\n❌ check-detection : " + ko + " échec(s)" : "\n🎉 check-detection : moteur de détection OK");
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error("❌ check-detection : exception", e); process.exit(1); });
