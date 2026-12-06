#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// check-lexique-icones.js — garde-fou pré-commit BLOQUANT (rejoué en CI) : boutons de l'Aide IA cités par leur nom
// =====================================================================
// docs/applications/AI_CONTEXT.md décrit l'app à une IA. L'app dessine ses boutons en icônes au trait
// (js/ktaIcones.js) : un emoji écrit à leur place serait repris tel quel comme s'il était à l'écran. Le fichier cite
// donc chaque bouton par son NOM, jamais par un emoji.
// Contrôle : (1) aucun emploi classé « bouton » par KtaIcones.classerDoc (champ `icone` non nul) hors EXCEPTIONS ;
// (2) la consigne fixe en tête (entre les marques `kta:lexique-icones`) est exactement celle de ce script.
// Les emoji de notion (⚠️, 🩸, ✏️ en sens « crayon »…) restent permis : seuls les boutons sont refusés.
// Corriger : réécrire la phrase avec le nom du bouton ; consigne modifiée : --ecrire la réécrit.
// ⚠️ contrat : les marques restent des commentaires HTML (l'app les retire avant l'affichage) et la section reste
//   avant le premier marqueur de profil (commune à tous les profils).
// =====================================================================

const fs = require("fs");
const path = require("path");

const RACINE = path.resolve(__dirname, "..");
const FICHIER = path.join(RACINE, "docs", "applications", "AI_CONTEXT.md");
const KtaIcones = require(path.join(RACINE, "js", "ktaIcones.js"));

const DEBUT = "<!-- kta:lexique-icones:debut — section fixe vérifiée par scripts/check-lexique-icones.js -->";
const FIN = "<!-- kta:lexique-icones:fin -->";
// La consigne se pose juste après cette ligne (bandeau « Document généré… ») quand elle n'existe pas encore.
const ANCRE = "> Document généré le **{{DATE}}**";

// Emploi de bouton toléré malgré tout : « emoji icône » (emoji sans U+FE0F) → raison. Vide : aucun cas aujourd'hui.
const EXCEPTIONS = {};

const CONSIGNE = "> **Consigne pour l'IA** : dans l'app, les boutons sont des icônes au trait, pas des emoji. Ce " +
  "document les cite par leur **nom** ; fais de même et ne représente jamais un bouton par un emoji.";

const sansVs = (s) => s.replace(/\uFE0F/g, "");

// Emplois de bouton interdits, hors section de consigne.
function boutons(t) {
  const a = t.indexOf(DEBUT), b = t.indexOf(FIN);
  const interdits = [];
  for (const o of KtaIcones.classerDoc(t)) {
    if (!o.icone) continue;
    if (a >= 0 && b > a && o.debut >= a && o.debut < b + FIN.length) continue;
    const cle = sansVs(o.emoji) + " " + o.icone;
    if (EXCEPTIONS[cle]) continue;
    const ligne = t.slice(0, o.debut).split("\n").length;
    const extrait = t.slice(Math.max(0, o.debut - 30), o.fin + 30).replace(/\n/g, " ");
    interdits.push("ligne " + ligne + " : " + cle + " … " + extrait);
  }
  return interdits;
}

function section() {
  return [DEBUT, "## Boutons de l'application", "", CONSIGNE, "", FIN].join("\n");
}

function main() {
  const ecrire = process.argv.includes("--ecrire");
  const brut = fs.readFileSync(FICHIER, "utf8");
  const crlf = brut.includes("\r\n");
  const t = brut.replace(/\r\n/g, "\n");
  const interdits = boutons(t);
  if (interdits.length) {
    console.error("❌ [lexique-icones] bouton cité par son emoji dans AI_CONTEXT.md, à nommer ("
      + interdits.length + ") :");
    interdits.slice(0, 20).forEach((m) => console.error("   " + m));
    process.exit(1);
  }
  const voulu = section();
  const a = t.indexOf(DEBUT), b = t.indexOf(FIN);
  const actuel = a >= 0 && b > a ? t.slice(a, b + FIN.length) : null;
  if (actuel === voulu) {
    console.log("✅ [lexique-icones] aucun bouton cité par son emoji, consigne en place.");
    return;
  }
  if (!ecrire) {
    console.error("❌ [lexique-icones] la consigne en tête de docs/applications/AI_CONTEXT.md est "
      + (actuel ? "modifiée à la main" : "absente") + ". Réécrire : node scripts/check-lexique-icones.js --ecrire");
    process.exit(1);
  }
  let neuf;
  if (actuel) neuf = t.slice(0, a) + voulu + t.slice(b + FIN.length);
  else {
    const i = t.indexOf(ANCRE);
    if (i < 0) { console.error("❌ [lexique-icones] ancre du bandeau introuvable : " + ANCRE); process.exit(1); }
    const fl = t.indexOf("\n", i);
    neuf = t.slice(0, fl + 1) + "\n" + voulu + "\n" + t.slice(fl + 1);
  }
  fs.writeFileSync(FICHIER, crlf ? neuf.replace(/\n/g, "\r\n") : neuf);
  console.log("✍️  [lexique-icones] consigne écrite.");
}

if (require.main === module) main();
module.exports = { boutons, section, DEBUT, FIN };
