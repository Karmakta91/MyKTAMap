#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// check-telechargement.js — garde-fou pré-commit BLOQUANT (rejoué en CI), à CLIQUET
// =====================================================================
// Un fichier fabriqué par l'app s'enregistre par window.ktaEnregistrerFichier / ktaEnregistrerFichiers
// (js/ktaFichier.js) : feuille de partage sur iPhone / iPad, où le lien `download` d'un Blob échoue ou ouvre un
// onglet sans retour, sinon téléchargement. Refuse dans js/*.js, index.html et addons/** (hors commentaires) :
//   • un lien `download` posé à la main : `x.download = …`, setAttribute("download"), `<a … download` dans un gabarit ;
//   • jsPDF `pdf.save(nom)` (télécharge seul : `ktaEnregistrerFichier(pdf.output("blob"), nom)`) ; `saveAs(` ;
//   • navigator.share({ files }) hors de la fonction commune.
// Vérifie aussi la cellule commune des tableaux (ktaCelluleCsv, exécutée) : un nom qui commence par « = », « + »,
// « - » ou « @ » ne devient jamais une formule, et aucun module ne refait son propre échappement.
// Exceptions nommées ci-dessous, chacune avec son nombre exact d'occurrences : une exception qui grandit ou ne sert
// plus est refusée (cliquet). Diagnostic : --liste affiche chaque occurrence.
// Doc : docs/architecture/exports.md § Enregistrer un fichier.
// =====================================================================

const fs = require("fs");
const path = require("path");
const vm = require("vm");

// { fichier, contient (morceau de la ligne, null = tout le fichier), n (occurrences exactes), raison }
const EXCEPTIONS = [
  { fichier: "js/ktaFichier.js", contient: null, n: 2, raison: "la fonction commune elle-même" },
  { fichier: "js/createConf.js", contient: 'a.download = "myktamap.zip"', n: 1,
    raison: "fichier du serveur par son URL (data/myktamap.zip, conf exemple), pas un Blob fabriqué" },
  { fichier: "js/homeLoader.js", contient: 'a.download = "myktamap.zip"', n: 1,
    raison: "fichier du serveur par son URL (data/myktamap.zip, conf exemple), pas un Blob fabriqué" },
  { fichier: "js/utils.js", contient: "lien.download = nomPdf", n: 1,
    raison: "ktaActionPdf : lien VISIBLE que l'utilisateur touche lui-même (Carnet, Mode Histoire)" },
  { fichier: "js/utils.js", contient: "navigator.share({ files: [fichier], title: nomPdf })", n: 1,
    raison: "ktaActionPdf : bouton Partager visible, le partage part de son propre toucher" }
];

function sansCommentaires(src) {
  // 🩸 `accept="image/*"` dans un gabarit ouvre un faux commentaire jusqu'au `*/` suivant : un vrai commentaire bloc
  // ne suit jamais une lettre, un chiffre, un guillemet ni `/`.
  return src.replace(/(?<![\w"'`/])\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .split(/\r?\n/).map((l) => {
      if (/^\s*\/\//.test(l)) return "";
      const i = l.search(/\s\/\/(?!\/)/);
      if (i >= 0) {
        const avant = l.slice(0, i);
        const pair = (c) => ((avant.match(new RegExp("\\" + c, "g")) || []).length % 2) === 0;
        if (pair('"') && pair("'") && pair("`")) return avant;
      }
      return l;
    });
}

const MOTIFS = [
  { nom: "lien download", re: /\.\s*download\s*=(?!=)/g },
  { nom: "lien download", re: /setAttribute\s*\(\s*["'`]download["'`]/g },
  { nom: "lien download", re: /<a\b[^>\n]*\sdownload\b/g },
  { nom: "jsPDF save", re: /\.\s*save\s*\(\s*(?![\s)}{])/g },
  { nom: "saveAs", re: /(?<![\w$.])saveAs\s*\(/g },
  { nom: "partage de fichiers", re: /navigator\s*\.\s*share\s*\(\s*\{[^}]*\bfiles\b/g }
];

function occurrences(texte) {
  const res = [];
  for (const m of MOTIFS) {
    m.re.lastIndex = 0;
    let r;
    while ((r = m.re.exec(texte))) res.push({ ligne: texte.slice(0, r.index).split("\n").length - 1, nom: m.nom });
  }
  return res;
}

// Auto-test du motif (chaque passage) : un motif qui ne voit plus une forme connue = garde-fou à vide.
const DOIT_VOIR = ['a.download = nom;', 'link.download=(x) + ".png"', 'a . download = "x"',
  'a.setAttribute("download", nom)', "el.setAttribute('download', n)", '"<a href=\\"" + u + "\\" download>"',
  "`<a class=\"x\" download=\"${n}\">`", "pdf.save(filename);", "doc.save(\"a.pdf\")", "saveAs(blob, nom)",
  "navigator.share({ files: [f], title: n })"];
const NE_DOIT_PAS_VOIR = ["if (a.download == nom) {}", "SessionPersist.save({ force: true })", "store.save()",
  "const download = 1", "x.downloadUrl = 1", "obj.saveAsDraft(1)", "navigator.share({ title: t, url: u })",
  "// a.download = nom", 'id="kta-ses-download"', "'cloud-download'"];
const ratesVoir = DOIT_VOIR.filter((c) => occurrences(sansCommentaires(c).join("\n")).length !== 1);
const ratesPas = NE_DOIT_PAS_VOIR.filter((c) => occurrences(sansCommentaires(c).join("\n")).length !== 0);
if (ratesVoir.length || ratesPas.length) {
  console.log("❌ check-telechargement : le motif a régressé" +
    (ratesVoir.length ? "\n     ne voit plus : " + ratesVoir.map((c) => JSON.stringify(c)).join(" · ") : "") +
    (ratesPas.length ? "\n     voit à tort : " + ratesPas.map((c) => JSON.stringify(c)).join(" · ") : ""));
  process.exit(1);
}

// Add-ons (addons/<nom>/**) : mêmes règles que js/ (docs/architecture/addons.md).
const jsAddons = (d = "addons") => (!fs.existsSync(d) ? [] : fs.readdirSync(d, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? jsAddons(d + "/" + e.name) : e.name.endsWith(".js") ? [d + "/" + e.name] : [])));
const fichiers = fs.readdirSync("js").filter((f) => f.endsWith(".js")).map((f) => "js/" + f)
  .concat(["index.html"], jsAddons());

const liste = process.argv.indexOf("--liste") >= 0;
const vues = EXCEPTIONS.map(() => 0);
const refus = [];
for (const f of fichiers) {
  const lignes = sansCommentaires(fs.readFileSync(path.normalize(f), "utf8"));
  occurrences(lignes.join("\n")).forEach((o) => {
    const texte = lignes[o.ligne].trim();
    const i = EXCEPTIONS.findIndex((e) => e.fichier === f && (e.contient === null || texte.indexOf(e.contient) >= 0));
    if (liste) console.log((i >= 0 ? "  exception  " : "  REFUS      ") + f + ":" + (o.ligne + 1) + "  " + texte.slice(0, 100));
    if (i >= 0) vues[i]++;
    else refus.push(f + ":" + (o.ligne + 1) + " (" + o.nom + ")  " + texte.slice(0, 90));
  });
}
if (liste) process.exit(0);

const ecarts = EXCEPTIONS.map((e, i) => (vues[i] === e.n ? null
  : e.fichier + (e.contient ? " « " + e.contient + " »" : "") + " : " + vues[i] + " vue(s), " + e.n + " attendue(s)"))
  .filter(Boolean);
if (refus.length || ecarts.length) {
  if (refus.length) {
    console.log("❌ téléchargement fait à la main (" + refus.length + ") — passe par window.ktaEnregistrerFichier(blob, nom," +
      " surOk) ou ktaEnregistrerFichiers([{ blob, nom }]) de js/ktaFichier.js (partage sur iPhone) ; jsPDF :" +
      " ktaEnregistrerFichier(pdf.output(\"blob\"), nom)\n     " + refus.join("\n     "));
  }
  if (ecarts.length) {
    console.log("❌ exceptions de check-telechargement.js désaccordées (cliquet : nombre exact, retirer celle qui ne" +
      " sert plus)\n     " + ecarts.join("\n     "));
  }
  process.exit(1);
}
// Cellule d'un tableau : la vraie fonction, exécutée.
const bac = { window: {} };
vm.runInNewContext(fs.readFileSync("js/ktaFichier.js", "utf8"), bac);
const CELLULES = [["=1+1", "'=1+1"], ["@SUM(A1)", "'@SUM(A1)"], ["+33", "'+33"], ["-1+1", "'-1+1"], ["\t=1", "'\t=1"],
  ["=A;\"B\"", "\"'=A;\"\"B\"\"\""], ["-12.50", "-12.50"], ["-3,5", "-3,5"], [-4, "-4"], [0, "0"], [null, ""], [undefined, ""],
  ["Salle = 2", "Salle = 2"], ["a\nb", "\"a\nb\""]];
const ratees = CELLULES.filter((c) => bac.window.ktaCelluleCsv(c[0]) !== c[1])
  .map((c) => JSON.stringify(c[0]) + " → " + JSON.stringify(bac.window.ktaCelluleCsv(c[0])));
const locales = fichiers.filter((f) => f !== "js/ktaFichier.js" &&
  /replace(?:All)?\(\s*(?:\/"\/g|"\\""|'"')\s*,\s*(?:'""'|"\\"\\"")\s*\)/.test(fs.readFileSync(f, "utf8")));
if (ratees.length || locales.length) {
  if (ratees.length) console.log("❌ ktaCelluleCsv (js/ktaFichier.js) : " + ratees.join(" · "));
  if (locales.length) console.log("❌ échappement CSV refait à la main, passe par window.ktaCelluleCsv : " + locales.join(", "));
  process.exit(1);
}
console.log("✅ téléchargements : tous par ktaEnregistrerFichier (" + EXCEPTIONS.length + " exceptions nommées, " +
  vues.reduce((a, b) => a + b, 0) + " occurrence(s))");
