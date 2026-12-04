// =====================================================================
// plan-synthetique.js — relevé fictif minimal servi par interception (banc des checkups)
// =====================================================================
// Pour une copie de travail sans data/test (dossier non suivi par Git) : `installer(ctxOuPage)` répond à
// data/index.json et à data/test/* avec un plan « Relevé fictif de test » vide (image unie, aucun calque),
// que les checkups trouvent par son nom comme le vrai. Opt-in : KTA_PLAN_SYNTH=1 (sinon `installer` ne fait rien
// et le plan fictif du dépôt reste servi tel quel). Rien de réel ici.
// =====================================================================
"use strict";
const zlib = require("zlib");

const L = 800, H = 600;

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
// PNG gris uni L × H
function png() {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(L, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  const ligne = Buffer.alloc(1 + L * 3, 0x60); ligne[0] = 0;
  const brut = Buffer.concat(new Array(H).fill(ligne));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), morceau("IHDR", ihdr),
    morceau("IDAT", zlib.deflateSync(brut)), morceau("IEND", Buffer.alloc(0))]);
}
const INDEX = { plans: [{ id: "test", path: "data/test", name: "Relevé fictif de test" }] };
const CONFIG = { plan: { name: "Relevé fictif de test", version: "V1", imageWidth: L, imageHeight: H, baseImage: "base.png" },
  dataLayers: [] };

async function installer(cible) {
  if (process.env.KTA_PLAN_SYNTH !== "1") return;
  await cible.route("**/data/index.json", function (r) {
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(INDEX) });
  });
  await cible.route("**/data/test/**", function (r) {
    const f = new globalThis.URL(r.request().url()).pathname.split("/").pop();
    if (f === "plan-config.json") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(CONFIG) });
    if (f === "base.png") return r.fulfill({ status: 200, contentType: "image/png", body: png() });
    return r.fulfill({ status: 404, body: "404" });
  });
}
module.exports = { installer };
