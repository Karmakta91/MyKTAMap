/* eslint-disable no-console */
// =====================================================================
// contrastes.js — contraste d'un menu déroulant, mesuré sur les pixels de sa capture (jamais sur le style calculé)
// =====================================================================
// 🩸 WebKit peint un <select> d'apparence native avec le fond du système, sans lire `background` : le style calculé est
// juste, le texte est illisible à l'écran.
// page.evaluate(contrastes, png en base64) → { texte, fleche } : { fond, ratio } ; jouée dans la page, donc autonome.
// =====================================================================
"use strict";

// Capture PNG du sélecteur → fond (couleur la plus fréquente) et meilleur contraste contre lui, dans la zone du texte
// (gauche) et dans celle de la flèche (30 px de droite, sans la bordure).
async function contrastes(b64) {
  const im = new Image();
  im.src = "data:image/png;base64," + b64;
  await im.decode();
  const c = document.createElement("canvas");
  c.width = im.width; c.height = im.height;
  const g = c.getContext("2d");
  g.drawImage(im, 0, 0);
  const lum = function (k) {
    const v = k.split(",").map(function (x) {
      const n = Number(x) / 255;
      return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const zone = function (x, l) {
    const d = g.getImageData(x, 4, l, im.height - 8).data, n = {};
    for (let i = 0; i < d.length; i += 4) { const k = d[i] + "," + d[i + 1] + "," + d[i + 2]; n[k] = (n[k] || 0) + 1; }
    const fond = Object.keys(n).sort(function (a, b) { return n[b] - n[a]; })[0], lf = lum(fond);
    let r = 1;
    Object.keys(n).forEach(function (k) {
      const t = lum(k);
      r = Math.max(r, (Math.max(t, lf) + 0.05) / (Math.min(t, lf) + 0.05));
    });
    return { fond: fond, ratio: +r.toFixed(2) };
  };
  return { texte: zone(4, Math.floor(im.width * 0.6)), fleche: zone(im.width - 34, 30) };
}

module.exports = contrastes;
