// =====================================================================
// plan-synthetique.js — relevé fictif minimal servi par interception (banc des checkups)
// =====================================================================
// Pour une copie de travail sans data/test (dossier non suivi par Git) : `reponse(chemin)` répond à
// data/index.json et à data/test/* avec un plan « Relevé fictif de test » vide (image unie, aucun calque),
// que les checkups trouvent par son nom comme le vrai. Appelé par server.js, donc valable pour tous les moteurs.
// Automatique quand data/test/plan-config.json est absent du disque ; KTA_PLAN_SYNTH=1 le force, =0 l'interdit.
// ⚠️ Poste avec un vrai data/test : jamais actif par défaut, le plan du poste est servi tel quel. Rien de réel ici.
// `avecPoi()` : le plan porte en plus un calque de 9 POI fictifs (grille 3 × 3), pour les checkups qui touchent
// un POI du plan (le vrai relevé fictif en a) ; à appeler avant d'ouvrir la page, sans effet hors plan synthétique.
// =====================================================================
"use strict";
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const RACINE = path.resolve(__dirname, "..", "..");
function actif() {
  if (process.env.KTA_PLAN_SYNTH === "0") return false;
  if (process.env.KTA_PLAN_SYNTH === "1") return true;
  return !fs.existsSync(path.join(RACINE, "data", "test", "plan-config.json"));
}

// Dimensions et échelle d'un relevé fictif complet : des checkups placent des objets à quelques dizaines de mètres du
// centre et mesurent à l'écran (vue 3D, sommets), ce qui suppose un plan de cette taille.
const L = 4000, H = 2251, ECHELLE = 6.252;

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
const INDEX = { plans: [{ id: "test", path: "data/test", name: "Relevé fictif de test", multiLevel: true }] };
const CONFIG = { plan: { name: "Relevé fictif de test", version: "V1", imageWidth: L, imageHeight: H, baseImage: "base.png" },
  dataLayers: [], tracking: { startX: Math.round(L / 2), startY: Math.round(H / 2), scale: ECHELLE } };
// KTA_PLAN_SYNTH_HAUTEUR=<m> : hauteur de galerie du niveau 0 portée par le plan (le relevé complet en a une autre que
// le défaut) — pour prouver qu'un checkup ne suppose pas la hauteur.
if (Number(process.env.KTA_PLAN_SYNTH_HAUTEUR) > 0) CONFIG.plan.niveauxHauteur = { 0: Number(process.env.KTA_PLAN_SYNTH_HAUTEUR) };

// Réponse synthétique à un chemin HTTP (ex. "/data/test/base.png"), ou null : le serveur des harnais l'appelle
// avant de lire le disque, donc tous les moteurs (Chromium, WebKit) et tous les checkups la voient, sans route à poser.
let _png = null;   // 4000 × 2251 : construit une fois
let _poi = false;
function avecPoi() { _poi = true; }
function poi() {
  const data = [];
  for (let i = 0; i < 9; i++) {
    const x = Math.round(L * (1 + 2 * (i % 3)) / 6), y = Math.round(H * (1 + 2 * Math.floor(i / 3)) / 6);
    data.push({ id: "pt_synth_" + i, uid: "pt_synth_" + i, nom: "Point fictif " + (i + 1), x: x, y: y, level: 0,
      tags: ["info"], description: "" });
  }
  return { data: data };
}
function reponse(urlPath) {
  if (!actif()) return null;
  if (urlPath === "/data/index.json") return { type: "application/json", corps: JSON.stringify(INDEX) };
  if (urlPath.indexOf("/data/test/") !== 0) return null;
  const f = urlPath.split("/").pop();
  if (f === "plan-config.json") {
    // Icônes comme les écrit le Générateur (createConf.js : default et track toujours) : sans elles, le widget OSM
    // de l'accueil dessine les POI d'un plan serveur en ronds, pas en icônes (aucun marqueur à toucher).
    const cfg = _poi ? Object.assign({}, CONFIG, {
      dataLayers: [{ id: "poi", label: "Points fictifs", file: "poi.json", visible: true }],
      icons: { default: "icon/default.png", track: "icon/iconetrack.png" }, iconsEmbarquees: [] }) : CONFIG;
    return { type: "application/json", corps: JSON.stringify(cfg) };
  }
  if (f === "poi.json" && _poi) return { type: "application/json", corps: JSON.stringify(poi()) };
  if (f === "base.png") return { type: "image/png", corps: _png || (_png = png()) };
  return null;
}
module.exports = { reponse, actif, avecPoi };
