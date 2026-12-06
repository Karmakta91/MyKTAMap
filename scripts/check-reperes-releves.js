#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// check-reperes-releves.js — BLOQUANT (pré-commit, donc CI) : repères relevés (js/reperesReleves.js), calcul pur
// chargé dans un `vm` sur des données FICTIVES (coordonnées en mer, près de 0° N, 20° O).
// 🩸 Ce qu'il empêche :
//   1. un format qui dérive (nom du fichier, champs d'un repère, repère invalide accepté, fichier relu différent) ;
//   2. une fusion par uid fausse : le plus ancien qui gagne, un repère supprimé qui ressuscite, une trace ignorée ;
//   3. un avertissement de la fiche au mauvais seuil (précision du relevé + 10 m, strictement au-delà) ;
//   4. un GPS jugé stable trop tôt (moins de 3 relevés, précision médiocre, positions qui sautent) ;
//   5. le câblage perdu : session (payload, vide, restauration), fiche, Générateur (ZIP + déclaration), lecture
//      seulement si déclarée côté serveur, index.html, précache, dictionnaires fr/en/es ;
//   6. une écriture permise en lecture seule (relever, importer, retirer, vider), « Mettre à jour le plan » qui ignore
//      les repères de la session, une fiche 3D qui ne se redessine pas après un relevé ;
//   7. un point supprimé qui emporte son repère, une suppression qui ne le dit pas, un point masqué compté comme
//      supprimé, un rattachement permis en lecture seule ;
//   8. deux repères pour un même POI (le plus récent doit rester, l'autre sortir par une trace identique partout),
//      un nouveau relevé qui s'ajoute au lieu de remplacer, un relevé loin du plan écrit sans question (seuil 500 m),
//      une croix de fenêtre collée au titre (classe d'en-tête inexistante).
// Doc : docs/architecture/data-formats.md § Repères relevés
// =====================================================================
"use strict";

const fs = require("fs");
const vm = require("vm");
const path = require("path");

let ko = 0;
const t = (n, c, d) => {
  console.log((c ? "✅" : "❌") + " " + n + (c || d === undefined ? "" : " — " + JSON.stringify(d)));
  if (!c) ko++;
};
const lire = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8").replace(/\r\n/g, "\n");

const win = { console: console, Math: Math, JSON: JSON, Number: Number, Set: Set, Map: Map, Object: Object, Date: Date };
vm.createContext(win);
try {
  vm.runInContext("var window = this;" + lire("js/reperesReleves.js"), win);
} catch (e) {
  console.error("❌ module non chargé : " + e.message);
  process.exit(1);
}
const R = win.KtaReperes;
t("chargé : KtaReperes (calcul pur, sans DOM)", !!(R && typeof R.fusionner === "function" && typeof R.stable === "function"));

const rep = (uid, upd, extra) => Object.assign({ uid: uid, updatedAt: upd, poi: "pt_fictif_" + uid, x: 100, y: 200,
  lat: 0.0123, lng: -20.0456, precision: 4, date: "2026-12-05T10:00:00.000Z", source: "gps" }, extra || {});

// ── 1. Format ──
t("fichier : data/kta-reperes.json, format et version", R.FICHIER === "data/kta-reperes.json" &&
  R.FORMAT === "myktamap-reperes-releves" && R.VERSION === 1);
{
  const n = R.normaliser({ reperes: [
    rep("rp_a", 5, { level: -1 }),
    rep("rp_b", 5, { poi: undefined, precision: undefined, source: "saisie" }),
    { uid: "rp_c", x: 1, y: 2, lat: 91, lng: 0 },          // latitude hors plage
    { uid: "", x: 1, y: 2, lat: 0, lng: 0 },               // sans uid
    { uid: "rp_d", x: "1", y: 2, lat: 0, lng: 0 },         // position illisible
    rep("rp_a", 3)                                          // doublon plus ancien
  ], tombstones: [{ uid: "rp_z", deletedAt: 9 }, { uid: "rp_z", deletedAt: 4 }, { uid: 3 }] });
  t("normaliser : 3 invalides ignorés, doublon plus ancien écarté", n.reperes.length === 2 && n.ignores === 3, n);
  const a = n.reperes.find((r) => r.uid === "rp_a"), b = n.reperes.find((r) => r.uid === "rp_b");
  t("repère lié : uid, poi, x, y, level, lat, lng, precision, date, source", a && a.poi === "pt_fictif_rp_a" &&
    a.level === -1 && a.precision === 4 && a.source === "gps" && a.date && a.updatedAt === 5, a);
  t("repère sans POI : position seule, précision absente = null, source saisie", b && b.poi === undefined &&
    b.precision === null && b.source === "saisie", b);
  t("traces : une par uid, la plus récente, invalides ignorées", n.tombstones.length === 1 && n.tombstones[0].deletedAt === 9);
  t("normaliser : tableau nu ou rien → liste vide", R.normaliser([rep("rp_a", 1)]).reperes.length === 0 &&
    R.normaliser(null).reperes.length === 0);
  const f = R.versFichier({ reperes: [rep("rp_b", 1), rep("rp_a", 1)], tombstones: [] });
  t("versFichier : en-tête, repères triés par uid", f.format === R.FORMAT && f.version === 1 &&
    f.reperes[0].uid === "rp_a" && Array.isArray(f.tombstones));
  const relu = R.normaliser(JSON.parse(JSON.stringify(f)));
  t("aller-retour fichier : relu à l'identique", JSON.stringify(relu.reperes) === JSON.stringify(f.reperes));
  const d = R.decaler({ reperes: [rep("rp_a", 1)] }, 30, 10);
  t("décalage du rognage : x − dx, y − dy", d.reperes[0].x === 70 && d.reperes[0].y === 190);
}

// ── 2. Fusion par uid ──
{
  const plan = { reperes: [rep("rp_1", 10, { lat: 0.01 }), rep("rp_2", 10), rep("rp_3", 10)], tombstones: [] };
  const session = { reperes: [rep("rp_1", 20, { lat: 0.02 }), rep("rp_4", 5)],
                    tombstones: [{ uid: "rp_2", deletedAt: 15 }, { uid: "rp_3", deletedAt: 5 }] };
  const f = R.fusionner([plan, session]);
  const u = f.reperes.map((r) => r.uid).sort();
  t("fusion : le plus récent gagne (session plus récente)", f.reperes.find((r) => r.uid === "rp_1").lat === 0.02);
  t("fusion : trace postérieure → retiré ; trace antérieure → gardé ; nouveaux ajoutés",
    JSON.stringify(u) === JSON.stringify(["rp_1", "rp_3", "rp_4"]), u);
  const g = R.fusionner([session, plan]);
  t("fusion : l'ordre des listes ne change pas le gagnant (updatedAt)", g.reperes.find((r) => r.uid === "rp_1").lat === 0.02);
  const egal = R.fusionner([{ reperes: [rep("rp_1", 10, { lat: 0.1 })] }, { reperes: [rep("rp_1", 10, { lat: 0.2 })] }]);
  t("fusion : à égalité, la liste la plus tardive", egal.reperes[0].lat === 0.2);
  const res = R.fusionner([{ reperes: [rep("rp_1", 10)] }, { tombstones: [{ uid: "rp_1", deletedAt: 10 }] }]);
  t("fusion : trace à la même date que la modification → pas de résurrection", res.reperes.length === 0);
  t("fusion : traces gardées dans le résultat", f.tombstones.length === 2);
  const vieux = R.purger({ reperes: [], tombstones: [{ uid: "a", deletedAt: 0 }, { uid: "b", deletedAt: Date.now() }] });
  t("purge : traces de plus de 90 jours retirées", vieux.tombstones.length === 1 && vieux.tombstones[0].uid === "b");
  const der = R.dernierPourPoi([rep("rp_1", 1, { poi: "P", date: "2026-12-01T00:00:00Z" }),
    rep("rp_2", 1, { poi: "P", date: "2026-12-04T00:00:00Z" }), rep("rp_3", 9, { poi: "Q" })], "P");
  t("fiche : le relevé le plus récent du POI", der && der.uid === "rp_2");
}

// ── 3. Seuil ──
t("seuil : précision 5 m → 15 m n'avertit pas, 15,1 m avertit", !R.seuilDepasse(15, 5) && R.seuilDepasse(15.1, 5));
t("seuil : sans précision → au-delà de 10 m", !R.seuilDepasse(10, null) && R.seuilDepasse(10.5, null));
t("seuil : écart illisible → pas d'avertissement", !R.seuilDepasse(NaN, 3) && R.MARGE_M === 10);

// ── 4. GPS stable ──
{
  const f = (lat, acc) => ({ lat: lat, lng: -20.0456, acc: acc });
  t("stable : 2 relevés ne suffisent pas", R.stable([f(0.0123, 3), f(0.0123, 3)]) === null);
  t("stable : un relevé à ±25 m dans les 3 derniers → non", R.stable([f(0.0123, 3), f(0.0123, 25), f(0.0123, 3)]) === null);
  t("stable : positions qui sautent de ~110 m → non", R.stable([f(0.0123, 5), f(0.0133, 5), f(0.0123, 5)]) === null);
  const s = R.stable([f(0.5, 50), f(0.0123, 6), f(0.01231, 4), f(0.01232, 8)]);
  t("stable : 3 derniers à ±10 m et proches → moyenne, pire précision", !!s && s.precision === 8 &&
    Math.abs(s.lat - 0.01231) < 1e-9, s);
  const m = R.meilleur([f(0.1, 40), f(0.2, 12), f(0.3, 30)]);
  t("Garder quand même : le relevé le plus précis", m && m.lat === 0.2 && m.precision === 12);
  t("constantes : ±10 m sur 3 relevés", R.PRECISION_STABLE_M === 10 && R.FIXES_STABLES === 3);
}

// ── 5. Câblage ──
const SP = lire("js/sessionPersist.js"), UT = lire("js/utils.js"), CC = lire("js/createConf.js");
const CFG = lire("js/config.js"), MAIN = lire("js/main.js"), IDX = lire("index.html"), SW = lire("sw.js");
const MOD = lire("js/reperesReleves.js");
t("session : liste dans le payload, comptée dans « vide », restaurée, remise à zéro au changement de plan",
  /reperes:\s*\(window\.KtaReperes[^;]*etatSession\(\)/.test(SP) && /reperes:\s*state\.reperes \|\| null/.test(SP) &&
  /&& !state\.reperes/.test(SP) && /KR\.restaurer\(payload\.reperes\)/.test(SP) &&
  /KtaReperes\.surPlan\(_currentPlanId\)/.test(SP) && /KtaReperes\.signature\(\)/.test(SP));
t("session : jamais de localStorage direct dans le module", !/localStorage/.test(MOD));
t("fiche : avertissement et bouton construits à l'ouverture (buildPointPopupHtml)",
  /KR\.htmlFiche\(point\)/.test(UT) && /KR\.htmlBoutonFiche\(point\)/.test(UT) && /repereAvert \+/.test(UT) &&
  /repereRow \+/.test(UT));
t("fiche : le relevé n'écrit pas dans le POI (aucun setter de point dans le module)",
  !/setEditorPoints|modifierPointEditor|KtaUid\.touch\(/.test(MOD));
t("Générateur : bloc, lecture du ZIP, fusion de la session à la mise à jour, écriture + déclaration",
  /id="pl_reperes_bloc"/.test(CC) && /generateur\.depuisFichier\(_plannerOrigAssets\["kta-reperes\.json"\]\)/.test(CC) &&
  /generateur\.fusionnerSession\(maj\.planId\)/.test(CC) && /dataFolder\.file\("kta-reperes\.json", _reperesTxt\)/.test(CC) &&
  /planConfigObj\.reperesReleves = "data\/kta-reperes\.json"/.test(CC) && /generateur\.pourZip\(_decalage\)/.test(CC));
t("plan serveur : déclaration au nom fixe seulement, résolue avec le dossier du plan",
  /config\.reperesReleves !== "data\/kta-reperes\.json"/.test(CFG) &&
  /config\.reperesReleves = resolveServerPath\(config\.reperesReleves, baseDir\)/.test(CFG));
t("ZIP local : fichier enregistré s'il est dans l'archive", /findMatchingFile\("data\/kta-reperes\.json", files\)/.test(MAIN));
t("saisie manuelle : parseur de Recaler une partie du plan (décimal et DMS)", /KtaRecalerSecteur/.test(MOD) &&
  /lireGps\(/.test(MOD));
t("index.html après recalerSecteur.js, précache sw.js",
  IDX.indexOf('src="js/reperesReleves.js"') > IDX.indexOf('src="js/recalerSecteur.js"') &&
  IDX.indexOf('src="js/recalerSecteur.js"') > 0 && SW.indexOf('"./js/reperesReleves.js"') > 0);
// ── 6. Lecture seule, mise à jour du plan, fiche 3D ──
const MAJ = lire("js/majPlan.js"), V3I = lire("js/vue3dInterface.js");
t("🔒 lecture seule : relever, importer, retirer et vider refusés (avec le message de l'app), boutons grisés",
  /function _enregistrer[\s\S]{0,120}if \(_lectureSeule\(\)\) return Promise\.resolve\(null\);/.test(MOD) &&
  /if \(x\) \{ if \(!_ecritureRefusee\(\)\) supprimer\(/.test(MOD) &&
  /a === "importer"\) \{ if \(!_ecritureRefusee\(\)\)/.test(MOD) && /if \(!n \|\| _ecritureRefusee\(\)\) return;/.test(MOD) &&
  /if \(!_ecritureRefusee\(\)\) _annoncerImport\(importerTexte\(txt\)\)/.test(MOD) &&
  /\[data-reperes="importer"\]'\)\.disabled = _lectureSeule\(\)/.test(MOD) && /_lectureSeule\(\) \? "disabled "/.test(MOD) &&
  /function htmlBoutonFiche[\s\S]{0,120}_lectureSeule\(\)\) return "";/.test(MOD));
t("Mettre à jour le plan : les repères de la session à verser suffisent à ouvrir l'assistant et à passer l'étape",
  /const nbReperes = _reperesAIntegrer\(\);/.test(MAJ) && /!rapatries\.length && !groupes\.length && !nbReperes/.test(MAJ) &&
  /!coches\.length && !choix\.length && !nbReperes/.test(MAJ) && /KR\.aIntegrer\(\)/.test(MAJ));
t("fiche 3D : redessinée quand la liste des repères change (relevé, lot reçu)",
  /addEventListener\("mktm:reperes-change"[\s\S]{0,200}_htmlFiche\(f\.point\) !== f\.html\) _ouvrirFiche\(f\.point\)/.test(V3I));

// ── 7. Point supprimé : repère gardé, dit à la suppression, rattacher ──
const ED = lire("js/editor.js"), SZ = lire("js/selectionZone.js"), TE = lire("js/tableEditor.js");
t("suppression d'un point (fiche, sélection en masse, Éditeur de données) : la ligne « repère gardé », rien de retiré",
  /KtaReperes\.noteSuppression\(\[listePoints\[idx\]\.uid\]\)/.test(ED) && /if \(noteRep\) notes\.push\(noteRep\)/.test(SZ) &&
  /KR\.noteSuppression\(\[\.\.\._selection\]/.test(TE) && !/KtaReperes\.supprimer/.test(ED + SZ + TE));
t("supprimé = trace de suppression KtaUid seulement (un point masqué reste dans les listes lues, jamais « supprimé »)",
  /if \(_pointParUid\(uid\)\) return "present";/.test(MOD) && /K\.getTombstones\(\)\.some/.test(MOD) &&
  /return trace \? "supprime" : "introuvable";/.test(MOD));
t("🔒 rattacher : refusé en lecture seule, écrit par ajouter (nouvelle date, partagée comme un relevé)",
  /function rattacher\(uid\) \{\s*if \(_ecritureRefusee\(\)/.test(MOD) && /if \(!r \|\| _ecritureRefusee\(\)\) return;/.test(MOD) &&
  /if \(ajouter\(o\)\) _toast\(_t\("reperes\.rattacher\.fait"/.test(MOD) && !/kta-iti-floater"/.test(MOD));

// ── 8. Un repère par POI, relevé loin du plan, croix ──
{
  const a = rep("rp_a", 10, { poi: "P", lat: 0.01 }), b = rep("rp_b", 20, { poi: "P", lat: 0.02 });
  const seul = rep("rp_s", 5, { poi: undefined }), seul2 = rep("rp_s2", 6, { poi: undefined });
  const f = R.fusionner([{ reperes: [a, seul] }, { reperes: [b, seul2] }]);
  const u = f.reperes.map((r) => r.uid).sort();
  t("un par POI : le plus récent reste, les repères sans POI ne sont jamais touchés",
    JSON.stringify(u) === JSON.stringify(["rp_b", "rp_s", "rp_s2"]), u);
  const tr = f.tombstones.find((x) => x.uid === "rp_a");
  t("un par POI : l'autre sort par une trace datée de la version du gagnant (même trace sur chaque appareil)",
    !!tr && tr.deletedAt === 20, f.tombstones);
  const g = R.fusionner([{ reperes: [b] }, { reperes: [a] }]);
  t("un par POI : l'ordre des listes ne change ni le gagnant ni la trace",
    g.reperes.length === 1 && g.reperes[0].uid === "rp_b" && g.tombstones[0].deletedAt === 20);
  const egal = R.fusionner([{ reperes: [rep("rp_x", 9, { poi: "Q", date: "2026-12-01T00:00:00Z" }),
    rep("rp_y", 9, { poi: "Q", date: "2026-12-03T00:00:00Z" })] }]);
  t("un par POI : même version → la date du relevé la plus récente", egal.reperes.length === 1 && egal.reperes[0].uid === "rp_y");
  const encore = R.fusionner([f, { reperes: [a] }]);
  t("un par POI : le perdant revenu tel quel (fichier du plan, import) ne revient pas", encore.reperes.length === 3 &&
    !encore.reperes.some((r) => r.uid === "rp_a"));
  const ailleurs = R.fusionner([f, { reperes: [rep("rp_a", 30, { poi: "P2" })] }]);
  t("un par POI : le perdant rattaché plus tard à un autre point revient (version postérieure à la trace)",
    ailleurs.reperes.some((r) => r.uid === "rp_a" && r.poi === "P2"));
  const n = R.normaliser({ reperes: [a, b] });
  t("normaliser (lecture d'un fichier) garde les deux : la règle vit dans la fusion, que toute liste vue traverse",
    n.reperes.length === 2);
  t("session restaurée et import passent par la fusion", /function restaurer\(etat\) \{\s*_session = purger\(fusionner\(\[etat\]\)\);/.test(MOD) &&
    /_session = fusionner\(\[_session, n\]\);/.test(MOD));
  t("relevé sur un POI repéré : question, oui = même uid (une modification), non = rien",
    /const ancien = dernierPourPoi\(liste\(\), r\.uid\);/.test(MOD) &&
    /_confirmerRemplacer\(ancien, rep\)\.then\(function \(ok\) \{ return ok \? ancien : "non"; \}\)/.test(MOD) &&
    /if \(res\) rep\.uid = res\.uid;/.test(MOD) && /res === "non"/.test(MOD));
  t("rattacher à un POI repéré : même question, l'ancien sort par une trace",
    /_confirmerRemplacer\(ancien, o\)\.then\(function \(oui\) \{ if \(oui\) ecrire\(\); \}\)/.test(MOD) &&
    /if \(ancien\) _tracer\(\[ancien\.uid\]\);/.test(MOD));

  // Emprise fictive en mer : carré d'environ 1,1 km de côté (0,01° × 0,01° près de l'équateur).
  const coins = [{ lat: 0.03, lng: -20.01 }, { lat: 0.03, lng: -20.0 }, { lat: 0.02, lng: -20.0 }, { lat: 0.02, lng: -20.01 }];
  t("emprise : dedans → 0", R.distanceEmprise(coins, { lat: 0.025, lng: -20.005 }) === 0);
  const d40 = R.distanceEmprise(coins, { lat: 0.03 + 40000 / 111195, lng: -20.005 });
  t("emprise : 40 km au nord → ~40 km", Math.abs(d40 - 40000) < 200, d40);
  const d400 = R.distanceEmprise(coins, { lat: 0.025, lng: -20.0 + 400 / 111195 });
  const d600 = R.distanceEmprise(coins, { lat: 0.02 - 600 / 111195, lng: -20.01 - 0.0001 });
  t("seuil : 400 m du bord → on enregistre ; 600 m (près d'un coin) → on demande", Math.abs(d400 - 400) < 5 &&
    !R.tropLoin(d400) && d600 > 600 && R.tropLoin(d600), [d400, d600]);
  t("seuil : 500 m pile n'avertit pas, illisible ou sans calage (null) non plus", R.ELOIGNEMENT_MAX_M === 500 &&
    !R.tropLoin(500) && R.tropLoin(500.1) && !R.tropLoin(null) && R.distanceEmprise(null, { lat: 0, lng: 0 }) === null);
  t("relevé loin : contrôlé avant l'écriture et avant la question de remplacement ; « Ne pas enregistrer » par défaut",
    /return _confirmerLoin\(rep\)\.then\(function \(oui\) \{\s*if \(!oui\) return "loin";/.test(MOD) &&
    /okLabel: _esc\(_t\("reperes\.loin\.non"\)\), sansAnnuler: true,/.test(MOD) &&
    /autre: \{ label: _t\("reperes\.loin\.forcer"\), valeur: "forcer" \}/.test(MOD) &&
    /if \(!tropLoin\(d\)\) return Promise\.resolve\(true\);/.test(MOD));
  t("relevé loin : emprise = coins de l'image projetés par le calage effectif (plan non calé : aucun contrôle)",
    /function _coinsPlan\(\) \{\s*const t = _calage\(\)/.test(MOD) && /\[\[0, 0\], \[W, 0\], \[W, H\], \[0, H\]\]/.test(MOD));
  t("import d'un fichier : aucun contrôle d'éloignement", !/eloignementPlan|_confirmerLoin/.test(
    MOD.split("function importerTexte")[1].split("function exporter")[0]));
  const sansEntete = fs.readdirSync(path.join(__dirname, "..", "js")).filter((f) => /\.js$/.test(f) &&
    /kta-readme-modal-entete/.test(lire("js/" + f)));
  t("croix des fenêtres : jamais la classe inexistante kta-readme-modal-entete (croix collée au titre)",
    sansEntete.length === 0 && (MOD.match(/<div class="kta-readme-modal-header">/g) || []).length === 2, sansEntete);
}

const cles = ((MOD + CC).match(/["']reperes\.[\w.]+["']/g) || []).concat(['"maj.reperes"']);
const uniques = Array.from(new Set(cles.map((c) => c.slice(1, -1))));
["fr", "en", "es"].forEach((l) => {
  const d = JSON.parse(lire("lang/" + l + ".json"));
  const manque = uniques.filter((k) => !d[k]);
  t("dictionnaire " + l + " : " + uniques.length + " clés reperes.* présentes", manque.length === 0, manque);
});

console.log("");
if (ko) { console.log("❌ check-reperes-releves : " + ko + " échec(s)"); process.exit(1); }
console.log("✅ check-reperes-releves : format, fusion par uid, seuil, GPS stable et câblage tenus.");
