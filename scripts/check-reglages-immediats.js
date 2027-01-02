#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// check-reglages-immediats.js — garde-fou pré-commit BLOQUANT
// =====================================================================
// La modale ⚙️ Réglages du mode carte (js/interfaceConfig.js) et la fenêtre
// « Réglages du tracker » (js/trackerReglages.js : pas, navigation intelligente)
// n'ont pas de bouton « Appliquer » (décision produit) : chaque champ s'enregistre à la
// modification, la portée de chaque bloc est affichée, le reset ne touche
// que le plan, wake lock et vocal non supportés disent pourquoi.
// 🩸 Régressions silencieuses visées :
//   1. champ redevenu « lu au bouton » : on tape, on ferme, rien n'est gardé ;
//   2. borne qui glisse dans `_CFG_BORNES` : `setPlanTracking` refuse SEC hors
//      PODO_BORNES, le champ passe vert et rien n'est écrit (validateur EXÉCUTÉ) ;
//   3. reset qui écrit `app_user_prefs` depuis un plan ;
//   4. sous-modale géoref rendue sans ses handlers.
// Usage : node scripts/check-reglages-immediats.js [racine]
// 🏷️ REPÈRES DE DÉCOUPE : du CODE ou un marqueur explicite `// 🏷️ ancre:<nom>`
// posé dans la source, jamais un commentaire libre (un nettoyage le retirerait).
// Repère introuvable = ÉCHEC, jamais une découpe jusqu'à la fin du fichier.
"use strict";
const fs   = require("fs");
const path = require("path");
const vm   = require("vm");
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, ".."));
const lire = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8").replace(/\r\n/g, "\n");
let echecs = 0;
function t(msg, cond) { console.log((cond ? "✅ " : "❌ ") + msg); if (!cond) echecs++; }

const UIC = lire("js/interfaceConfig.js");
const TRK = lire("js/trackerReglages.js");

// ── 1. Le validateur, exécuté ────────────────────────────────────────
{
  const i = UIC.indexOf("const _CFG_BORNES = {");
  const j = UIC.indexOf("window._ktaCfgValider = _cfgValider;", i);
  const src = (i >= 0 && j > i) ? UIC.slice(i, j + "window._ktaCfgValider = _cfgValider;".length) : "";
  t("le validateur _cfgValider / _CFG_BORNES est extractible", src.length > 0);
  if (src) {
    const sb = { window: {} };
    let err = null;
    try { vm.runInNewContext(src, sb, { filename: "cfg.valider.js" }); } catch (e) { err = e.message; }
    t("🩸 …et s'exécute sans erreur" + (err ? " — " + err : ""), !err);
    const V = sb.window._ktaCfgValider;
    if (typeof V === "function") {
      const ok = (id, v) => V(id, v).ok === true, ko = (id, v) => V(id, v).ok === false;
      t("🩸 podomètre : les bornes sont celles de PODO_BORNES (config.js) — pas [0;1.5] / [10;30] / [300;3000] → refus",
        ok("cfg_stepLength", "0.7") && ok("cfg_stepLength", "1.5") && ko("cfg_stepLength", "1.6") &&
        ok("cfg_stepThreshold", "10") && ok("cfg_stepThreshold", "30") && ko("cfg_stepThreshold", "9.9") && ko("cfg_stepThreshold", "31") &&
        ok("cfg_stepCooldown", "300") && ok("cfg_stepCooldown", "3000") && ko("cfg_stepCooldown", "299") && ko("cfg_stepCooldown", "3001"));
      t("🩸 échelle : strictement > 0, jamais de clamp (0 et négatif refusés, 0.1 accepté)",
        ko("cfg_scale", "0") && ko("cfg_scale", "-3") && ok("cfg_scale", "0.1") && ok("cfg_scale", "4.9"));
      t("🩸 départ X/Y : entiers ≥ 0 ; vide et NaN refusés (ne jamais écrire NaN — bug v1.28.0)",
        ok("cfg_startX", "345") && V("cfg_startX", "345.7").v === 345 && ko("cfg_startX", "") && ko("cfg_startY", "abc") && ko("cfg_startY", "-1"));
      t("nav intelligente : rayon [1;50], poids du cap [0;5]",
        ok("cfg_smartNavRadius", "1") && ko("cfg_smartNavRadius", "0.5") && ko("cfg_smartNavRadius", "51") &&
        ok("cfg_smartNavHeading", "0") && ok("cfg_smartNavHeading", "5") && ko("cfg_smartNavHeading", "5.1"));
      t("un id inconnu est refusé (pas d'écriture par erreur)", ko("cfg_inconnu", "1"));
      t("le résultat porte les bornes (pour le message « hors bornes »)", V("cfg_stepThreshold", "99").min === 10 && V("cfg_stepThreshold", "99").max === 30);
    }
  }
}

// ── 2. Pas de bouton Appliquer, tout est câblé ───────────────────────
{
  t("🩸 plus aucun bouton « Appliquer » dans le gabarit", !/onclick="appliquerConfig\(\)"/.test(UIC) && !/config\.actions\.apply/.test(UIC));
  t("🩸 appliquerConfig et _validerReglagesTracking n'existent plus", !/function appliquerConfig\(/.test(UIC) && !/function _validerReglagesTracking\(/.test(UIC) && !/window\.appliquerConfig = /.test(UIC));
  const iB = UIC.indexOf("function _bindReglagesImmediats()");
  const jB = iB >= 0 ? UIC.indexOf("// 🏷️ ancre:fin-reglages-immediats", iB) : -1;
  const b = (iB >= 0 && jB > iB) ? UIC.slice(iB, jB) : "";
  t("_bindReglagesImmediats est trouvable (repère `🏷️ ancre:fin-reglages-immediats`)", b.length > 0);
  // 🩸 On vérifie la FORME du câblage (`on(…)` ou liste du forEach), pas l'id seul :
  // `_cfgValider("cfg_scale", …)` cite l'id même quand le champ n'est plus écouté.
  const LIENS = {
    cfg_scale:           'on("cfg_scale", function (el)',
    cfg_startX:          '["cfg_startX", "cfg_startY"].forEach',
    cfg_startY:          '["cfg_startX", "cfg_startY"].forEach'
  };
  // Pas et navigation intelligente : câblés dans la fenêtre « Réglages du tracker ».
  const iT = TRK.indexOf("function _brancher(modal)");
  const jT = iT >= 0 ? TRK.indexOf("// 🏷️ ancre:fin-reglages-tracker", iT) : -1;
  const bT = (iT >= 0 && jT > iT) ? TRK.slice(iT, jT) : "";
  t("trackerReglages.js > _brancher est trouvable (repère `🏷️ ancre:fin-reglages-tracker`)", bT.length > 0);
  const LIENS_TRK = {
    cfg_stepLength:      '[["cfg_stepLength", "stepLength"], ["cfg_stepThreshold", "stepThreshold"], ["cfg_stepCooldown", "stepCooldown"]].forEach',
    cfg_stepThreshold:   '["cfg_stepThreshold", "stepThreshold"]',
    cfg_stepCooldown:    '["cfg_stepCooldown", "stepCooldown"]',
    cfg_smartNav:        'on("cfg_smartNav", function (el)',
    cfg_smartNavRadius:  '[["cfg_smartNavRadius", "smartNavRadiusM"], ["cfg_smartNavHeading", "smartNavHeadingWeight"]].forEach',
    cfg_smartNavHeading: '["cfg_smartNavHeading", "smartNavHeadingWeight"]'
  };
  Object.keys(LIENS).forEach(function (id) {
    t("🩸 champ « " + id + " » câblé à l'application immédiate", b.indexOf(LIENS[id]) >= 0);
  });
  Object.keys(LIENS_TRK).forEach(function (id) {
    t("🩸 champ « " + id + " » câblé à l'application immédiate (Réglages du tracker)", bT.indexOf(LIENS_TRK[id]) >= 0);
  });
  t("🩸 un champ du tracker n'est rendu et câblé qu'à UN endroit (plus rien dans ⚙️ Réglages)",
    Object.keys(LIENS_TRK).every(function (id) { return UIC.indexOf('"' + id + '"') < 0 && UIC.indexOf('id="' + id + '"') < 0; }));
  t("🩸 les champs du tracker passent par le validateur commun (_ktaCfgValider, _ktaCfgMarquerChamp exposés)",
    /window\._ktaCfgValider\(id, el\.value\)/.test(bT) && /window\._ktaCfgMarquerChamp\(el, r\.ok, r\)/.test(bT) &&
    /window\._ktaCfgMarquerChamp = _cfgMarquerChamp;/.test(UIC));
  t("🩸 les écrivains par plan sont appelés (setPlanScale / setPlanTracking / setPlanSmartNav)",
    /window\.setPlanScale\(null, r\.v\)/.test(b) && /_appliquerPodometre\(\)/.test(bT) && /window\.setPlanSmartNav\(null, /.test(bT));
  t("⚙️ Réglages mène à la fenêtre du tracker (ligne « Réglages du tracker »)",
    /id="cfg_tracker_reglages"/.test(UIC) && /window\.KtaTrackerReglages\.ouvrir\(\)/.test(b));
  const pod = TRK.slice(TRK.indexOf("function _appliquerPodometre()"), TRK.indexOf("function _appliquerPodometre()") + 400);
  t("🩸 podomètre : les 3 réglages partent ENSEMBLE à setGlobalPodometre", /stepLength:\s*window\.APP_CONFIG\.stepLength/.test(pod) && /stepThreshold:\s*window\.APP_CONFIG\.stepThreshold/.test(pod) && /stepCooldown:\s*window\.APP_CONFIG\.stepCooldown/.test(pod));
  const dep = UIC.slice(UIC.indexOf("function _cfgAppliquerDepart()"), UIC.indexOf("function _cfgFlushDepart()"));
  t("🩸 départ : le suivi n'est replacé QUE si la paire X/Y a changé (v1.28.0 conservé)", /APP_CONFIG\.startX === rx\.v && APP_CONFIG\.startY === ry\.v\) return;/.test(dep) && /resetTrackingPosition\(\)/.test(dep));
  t("départ : débouncé puis vidé à la fermeture", /setTimeout\(function \(\) \{ if \(_cfgDepartFn\) _cfgDepartFn\(\); \}, 600\)/.test(dep) && /function _cfgFermer\(\) \{\n\s*_cfgFlushDepart\(\);/.test(UIC));
  t("les pickers du départ émettent un change (sinon la valeur posée n'est pas enregistrée)", (UIC.match(/_cfgSignalerChangement\(xEl, yEl\);/g) || []).length >= 2);
  const IM = lire("js/interfaceMaintenance.js");
  t("🩸 le calibrage d'échelle émet un change sur #cfg_scale", /champScale\.dispatchEvent\(new Event\("change", \{ bubbles: true \}\)\)/.test(IM));
}

// ── 3. Fermeture ─────────────────────────────────────────────────────
{
  t("Échap ferme la modale (et d'abord la sous-modale géoref)", /e\.key !== "Escape"\) return;/.test(UIC) && /document\.addEventListener\("keydown", echap, true\)[\s\S]{0,300}sub\.remove\(\)/.test(UIC));
  t("croix et clic hors modale passent par _cfgFermer", /croix\.addEventListener\("click", _cfgFermer\)/.test(UIC) && /if \(e\.target === modal\) _cfgFermer\(\)/.test(UIC));
}

// ── 4. Portée, onglets, globaux, géoref ──────────────────────────────
{
  const ids = (UIC.match(/const _CFG_ONGLETS = \[[\s\S]*?\]\];/) || [""])[0].match(/\["(\w+)"/g) || [];
  const panneaux = UIC.match(/data-onglet-panneau="\w+"/g) || [];
  t("🩸 cinq onglets, un panneau chacun, dans le même ordre",
    ids.length === 5 && ids.map(function (x) { return x.slice(2, -1); }).join() === panneaux.map(function (x) { return x.slice(21, -1); }).join());
  t("🩸 tout titre de bloc dit sa portée (badge « ce plan » ou « tous les plans »)",
    /config\.scope\.badgePlan/.test(UIC) && /config\.scope\.badgeGlobal/.test(UIC) &&
    (UIC.match(/\b_cfgTitre\(/g) || []).length >= 8 && !/_cfgTitre\([^\n]*, null\)/.test(UIC));
  t("« Valeurs par défaut » n'existe qu'une fois, sous Système",
    (UIC.match(/id="kta-cfg-reset"/g) || []).length === 1 && UIC.indexOf('id="kta-cfg-reset"') > UIC.indexOf('data-onglet-panneau="systeme"'));
  t("les globaux de l'accueil sont LUS ici (lecture seule) avec le chemin pour les changer", /_renderCfgGlobauxLectureSeule\(\)/.test(UIC) && /_retourLoaderAvecConfirm/.test(UIC));
  t("🩸 géoref : sous-modale ENFANT de la modale, handlers posés à l'ouverture", /parent\.appendChild\(sub\);\n\s*_bindCfgGeorefHandlers\(\);/.test(UIC) && /\$\{_renderCfgGeorefLanceur\(\)\}/.test(UIC) && !/\$\{_renderCfgGeorefSection\(\)\}/.test(UIC));
}

// ── 5. Reset par plan, capteurs non supportés, code mort ─────────────
{
  // 🩸 On ne juge que le code : un commentaire peut citer l'ancienne forme fautive.
  const r = UIC.slice(UIC.indexOf("function _resetConfigExecuter()"), UIC.indexOf("function _resetConfigExecuter()") + 2200)
               .split("\n").filter(function (l) { return !/^\s*\/\//.test(l); }).join("\n");
  t("🩸 reset : plus aucune écriture globale (sauvegarderPrefsUtilisateur) ni Object.assign(APP_CONFIG, DEFAULT_CONFIG)", !/sauvegarderPrefsUtilisateur/.test(r) && !/Object\.assign\(APP_CONFIG, DEFAULT_CONFIG\)/.test(r));
  t("🩸 reset du plan : la navigation intelligente (mêmes préférences du plan) est relue avant, réécrite après",
    /getPlanSmartNav\(pid\)[\s\S]{0,200}window\.ktaEffacerPrefsPlan\(pid\)[\s\S]{0,120}setPlanSmartNav\(pid, nav\)/.test(r));
  t("reset : prefs du plan retirées, Nord remis, suivi replacé, confirmation en amont (ktaConfirm dans resetConfig)",
    /window\.ktaEffacerPrefsPlan\(pid\)/.test(r) && /resetPlanNorthOffset\(null\)/.test(r) && /resetTrackingPosition\(\)/.test(r) &&
    /function resetConfig\(\) \{[\s\S]{0,400}ktaConfirm\(/.test(UIC));
  t("🩸 Q61 : wake lock ET vocal non supportés passent par ktaCapteurRefuse avec la raison « navigateur »", (UIC.match(/_capteurRefuse\((wlRow|voiceRow), \w+, document\.getElementById\("cfg_(wake_lock|voice)_hint"\), "config\.capteurs\.nonSupporte"\)/g) || []).length === 2);
  const U = lire("js/utils.js");
  t("utils : ktaCapteurRefuse accepte une clé de raison", /window\.ktaCapteurRefuse = function\(row, cb, hintEl, cleRaison\)/.test(U) && /cleRaison \|\| \(window\.ktaEstIos\(\)/.test(U));
  t("🩸 Q60 : code mort retiré (multi-niveau, snapDrawPx, cible géoref jamais lue)", !/function _renderMultiLevelSection/.test(UIC) && !/id="cfg_multiLevel"/.test(UIC) && !/cfg_snapDrawPx/.test(UIC) && !/_cfgGeorefClickTarget/.test(UIC));
  const PU = lire("js/perfUltra.js");
  t("🩸 perfUltra : les toggles hors ULTRA sont RELUS du stockage et acceptés par set()", /HORS_ULTRA\.forEach\(function\(k\) \{\n\s*if \(typeof parsed\[k\] === "boolean"\) out\[k\] = parsed\[k\];/.test(PU) && /TOGGLES\.indexOf\(key\) < 0 && HORS_ULTRA\.indexOf\(key\) < 0/.test(PU));
  t("perf : la case « tous les niveaux » est rendue et câblée", /cfg_perf_tousNiveaux/.test(UIC) && /"cfg_perf_tousNiveaux":\s*"tousNiveaux"/.test(UIC));
}

// ── 6. i18n et docs ×3 ───────────────────────────────────────────────
{
  const F = { fr: "README_USER.md", en: "README_USER.en.md", es: "README_USER.es.md" };
  const H = { fr: ["### ✓ Tout s'enregistre dès la modification", "🌐 Ouvrir le géoréférencement…", "| **Réglages** | ⚙️ |"],
              en: ["### ✓ Everything is saved as you change it", "🌐 Open georeferencing…", "| **Settings** | ⚙️ |"],
              es: ["### ✓ Todo se guarda en cuanto lo cambias", "🌐 Abrir la georreferenciación…", "| **Ajustes** | ⚙️ |"] };
  for (const l of ["fr", "en", "es"]) {
    const d = lire("docs/applications/" + F[l]);
    t("📖 " + l + " : la doc décrit l'écran immédiat, la sous-modale géoref et nomme le groupe", H[l].every(h => d.includes(h)));
    t("📖 " + l + " : plus de « Logs détaillés » promis dans ⚙️ Réglages", !/⚙️ (Réglages|Settings|Ajustes) → \*\*🐛/.test(d));
    const dico = JSON.parse(lire("lang/" + l + ".json"));
    t("🌍 " + l + " : clés nouvelles présentes, clés mortes retirées",
      ["config.actions.close", "config.scope.badgePlan", "config.scope.badgeGlobal", "config.globaux.titre", "config.capteurs.nonSupporte", "config.champ.horsBornes", "config.georef.openBtn", "config.confirm.resetFait", "config.perfultra.tousNiveaux.label"].every(k => typeof dico[k] === "string") &&
      ["config.actions.apply", "config.tracking.horsLimites", "config.mlvl.titre", "config.mlvl.toggle.label", "home.perf.tousNiveauxLabel"].every(k => dico[k] === undefined));
  }
  const fr = JSON.parse(lire("lang/fr.json"));
  t("🌍 T6 : le groupe de la barre s'appelle « Réglages », comme la modale", fr["ui.group.settings"] === "Réglages" && fr["config.titre"] === "Réglages");
}

console.log("");
if (echecs) { console.log("💥 réglages immédiats : " + echecs + " contrôle(s) en échec"); process.exit(1); }
console.log("🎉 réglages immédiats : tout s'enregistre à la saisie, la portée est dite, le reset reste au plan");
