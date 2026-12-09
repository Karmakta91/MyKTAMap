// =====================================================================
// plan-v2-mire.js — plan tuilé V2 fictif à détails fins (mire), fabriqué en Node pour les checkups d'export
// =====================================================================
// Image W × H : fond gris, damiers de 1 px, traits de 1 px et texte en police bitmap 5 × 7 (échelles 1 et 2) :
// ce qu'un export qui rééchantillonne ou repart d'une image réduite rend illisible. Tuiles PNG 512 du Générateur
// (4 niveaux z = 0 … -3, rangée k = 1 en BAS, tuile du haut collée en bas, remplissage noir), mêmes noms que
// createConf.js > _genererTuilesV2. Rien de réel : motif calculé.
// fabriquer(opts) → { W, H, planConfig, fichiers: { chemin: Buffer }, pixel(x, y) → [r, g, b], damiers: [{ x, y, n }] }
//   opts.baseReduite = k (> 1) : l'image de base du plan est k fois plus petite que le plan (cas d'un repli
//   sur une image réduite, qui doit se voir) ; sinon elle est pleine, comme le Générateur l'écrit.
//   opts.rognage = { x, y } : plan rogné par le Générateur, image de base = image d'origine avec ses marges.
// Utilisé par checkup-export-sig.js. Doc : docs/architecture/exports.md § GeoTIFF.
// =====================================================================
"use strict";
const zlib = require("zlib");

const TUILE = 512, NIVEAUX = 4;
const FOND = 0x70;

// Police 5 × 7 : une chaîne de 7 rangées de 5 bits par caractère.
const POLICE = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  "M": ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  "Y": ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  "K": ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  "P": ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"]
};
const TEXTE = "MYKTAMAP 0123456789";
const CELLULE = 160;   // motif répété tous les 160 px

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function morceau(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const corps = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(corps));
  return Buffer.concat([len, corps, crc]);
}
// PNG RGB 8 bits depuis un tampon RGB w × h.
function png(rgb, w, h) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const brut = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    brut[y * (1 + w * 3)] = 0;
    rgb.copy(brut, y * (1 + w * 3) + 1, y * w * 3, (y + 1) * w * 3);
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), morceau("IHDR", ihdr),
    morceau("IDAT", zlib.deflateSync(brut, { level: 6 })), morceau("IEND", Buffer.alloc(0))]);
}

// Valeur (0-255, gris) du motif au pixel (x, y) du plan. Cellule de 160 px : damier 1 px (24 × 24) en (8, 8),
// 6 traits verticaux de 1 px en (40, 8), texte échelle 1 en (8, 40), texte échelle 2 en (8, 56), damier 2 px en
// (8, 80) ; le reste au fond.
function valeur(x, y) {
  const cx = x % CELLULE, cy = y % CELLULE;
  if (cx >= 8 && cx < 32 && cy >= 8 && cy < 32) return ((cx + cy) & 1) ? 255 : 0;
  if (cx >= 40 && cx < 52 && cy >= 8 && cy < 32) return ((cx - 40) & 1) ? FOND : 255;
  if (cx >= 8 && cx < 72 && cy >= 80 && cy < 104) return ((((cx - 8) >> 1) + ((cy - 80) >> 1)) & 1) ? 230 : 20;
  const txt = function(ox, oy, e) {
    const lx = cx - ox, ly = cy - oy;
    if (lx < 0 || ly < 0 || ly >= 7 * e) return null;
    const car = Math.floor(lx / (6 * e));
    if (car >= TEXTE.length) return null;
    const gx = Math.floor((lx - car * 6 * e) / e), gy = Math.floor(ly / e);
    if (gx >= 5) return 0x20;
    return POLICE[TEXTE[car]][gy][gx] === "1" ? 250 : 0x20;
  };
  const t1 = txt(8, 40, 1); if (t1 !== null) return t1;
  const t2 = txt(8, 56, 2); if (t2 !== null) return t2;
  return FOND;
}

function fabriquer(opts) {
  opts = opts || {};
  const W = opts.W || 5300, H = opts.H || 3100;
  const plein = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const v = valeur(x, y), o = (y * W + x) * 3;
      // Légère teinte par ligne de cellules : l'image n'est pas « unie » pour le Générateur.
      plein[o] = v; plein[o + 1] = v; plein[o + 2] = Math.min(255, v + ((Math.floor(y / CELLULE) & 1) ? 6 : 0));
    }
  }
  const fichiers = {};
  // Niveaux : moyenne 2 × 2 du niveau précédent (ce que fait le Générateur, au lissage près).
  let niv = plein, lw = W, lh = H;
  for (let L = 0; L < NIVEAUX; L++) {
    if (L > 0) {
      const nw = Math.ceil(lw / 2), nh = Math.ceil(lh / 2), d = Buffer.alloc(nw * nh * 3);
      for (let y = 0; y < nh; y++) {
        for (let x = 0; x < nw; x++) {
          for (let c = 0; c < 3; c++) {
            let s = 0, n = 0;
            for (let dy = 0; dy < 2; dy++) {
              for (let dx = 0; dx < 2; dx++) {
                const sx = 2 * x + dx, sy = 2 * y + dy;
                if (sx < lw && sy < lh) { s += niv[(sy * lw + sx) * 3 + c]; n++; }
              }
            }
            d[(y * nw + x) * 3 + c] = Math.round(s / n);
          }
        }
      }
      niv = d; lw = nw; lh = nh;
    }
    const z = -L, cols = Math.ceil(lw / TUILE), rows = Math.ceil(lh / TUILE);
    for (let k = 1; k <= rows; k++) {
      const bas = lh - (k - 1) * TUILE, haut = Math.max(0, lh - k * TUILE), hh = bas - haut, destY = TUILE - hh;
      for (let col = 0; col < cols; col++) {
        const gauche = col * TUILE, ww = Math.min(lw, gauche + TUILE) - gauche;
        const t = Buffer.alloc(TUILE * TUILE * 3);   // remplissage noir, comme le Générateur
        for (let y = 0; y < hh; y++) niv.copy(t, ((destY + y) * TUILE) * 3, ((haut + y) * lw + gauche) * 3, ((haut + y) * lw + gauche + ww) * 3);
        fichiers["data/tiles/z" + z + "/x" + col + "_y" + (-k) + ".png"] = png(t, TUILE, TUILE);
      }
    }
  }
  const k = opts.baseReduite > 1 ? opts.baseReduite : 1;
  const rog = opts.rognage || null;
  if (rog) {
    // Image d'origine d'un plan rogné : marges autour du plan, qui y commence en (rog.x, rog.y).
    const bw = W + 2 * rog.x, bh = H + 2 * rog.y, b = Buffer.alloc(bw * bh * 3, 0xd0);
    for (let y = 0; y < H; y++) plein.copy(b, ((y + rog.y) * bw + rog.x) * 3, y * W * 3, (y + 1) * W * 3);
    fichiers["data/mire.png"] = png(b, bw, bh);
  } else if (k > 1) {
    const bw = Math.round(W / k), bh = Math.round(H / k), b = Buffer.alloc(bw * bh * 3);
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) plein.copy(b, (y * bw + x) * 3, (Math.floor(y * k) * W + Math.floor(x * k)) * 3, (Math.floor(y * k) * W + Math.floor(x * k)) * 3 + 3);
    }
    fichiers["data/mire.png"] = png(b, bw, bh);
  } else fichiers["data/mire.png"] = png(plein, W, H);
  const planConfig = {
    plan: { name: "Mire V2 fictive", version: "V2", imageWidth: W, imageHeight: H, baseImage: "data/mire.png", tiledV2: true },
    tiling: { version: 2, tileSize: TUILE, format: "png", alpha: false, minNativeZoom: -(NIVEAUX - 1), maxNativeZoom: 0 },
    dataLayers: [],
    tracking: { startX: Math.round(W / 2), startY: Math.round(H / 2), scale: 4 }
  };
  if (rog) planConfig.plan.rognage = { x: rog.x, y: rog.y };
  // Damiers 1 px de la mire (coin haut-gauche, côté 24) : le test de netteté les cherche dans l'export.
  const damiers = [];
  for (let y = 0; y + CELLULE <= H; y += CELLULE) for (let x = 0; x + CELLULE <= W; x += CELLULE) damiers.push({ x: x + 8, y: y + 8, n: 24 });
  return { W: W, H: H, planConfig: planConfig, fichiers: fichiers, damiers: damiers,
           pixel: function(x, y) { const o = (y * W + x) * 3; return [plein[o], plein[o + 1], plein[o + 2]]; } };
}

module.exports = { fabriquer: fabriquer, valeur: valeur, CELLULE: CELLULE };
