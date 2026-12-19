#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// check-xss.js — garde-fou pré-commit BLOQUANT
// =====================================================================
// 🔒 Un nom de point dans un `onclick="…"` échappé pour le JS seulement sort de
// l'attribut avec un « " » : le code s'exécute à l'ouverture de la fiche (ZIP
// de plan ou session partagés). Ce contrôle garde :
//   1. la fiche d'un point et sa section liaisons SANS gestionnaire inline ;
//   2. l'écouteur unique en capture qui exécute leurs actions ;
//   3. les filtres d'entrée de js/config.js (icônes, couleurs, libellés),
//      EXÉCUTÉS contre des charges d'attaque ;
//   4. la légende personnalisée passée par ces filtres ;
//   5. les deux chemins d'ouverture d'un plan (ZIP et site) assainis ;
//   6. ktaConfirm : texte par défaut, balisage seulement avec opts.html (cliquet), aucune donnée brute dedans ;
//   7. aucune donnée brute dans une infobulle de carte (bindTooltip, Éditeur de données compris) ;
//   8. ktaConfirm et ktaAlerte exécutés sur un faux DOM : un nom piégé sort en texte.
// Diagnostic : --liste affiche les appels ktaConfirm en html.
// =====================================================================
"use strict";

const fs = require("fs");
const vm = require("vm");

let ko = 0;
const t = (n, c, detail) => { console.log((c ? "✅" : "❌") + " " + n + (c || detail === undefined ? "" : " — " + detail)); if (!c) ko++; };
const lire = (f) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");

const UTILS = lire("js/utils.js");
const LIENS = lire("js/interPlanLinks.js");
const CONFIG = lire("js/config.js");
const LEGENDE = lire("js/legendCustomization.js");

// Corps d'une fonction nommée (de « function nom( » à la ligne « } » de même retrait).
function corps(src, nom) {
  const i = src.indexOf("function " + nom + "(");
  if (i < 0) return "";
  const retrait = src.lastIndexOf("\n", i) + 1;
  const pad = src.slice(retrait, i);
  const fin = src.indexOf("\n" + pad + "}", i);
  return fin < 0 ? "" : src.slice(i, fin + pad.length + 2);
}

// ── 1. Fiche d'un point et section liaisons : aucun gestionnaire inline ──
{
  const fiche = corps(UTILS, "buildPointPopupHtml");
  t("fiche d'un point trouvée (buildPointPopupHtml)", fiche.length > 1000);
  t("🩸 fiche d'un point : aucun onclick / onerror / on…= inline", !/\bon[a-z]+=\\?["']/i.test(fiche));
  const section = corps(LIENS, "buildPopupHtml");
  t("section liaisons trouvée (InterPlanLinks.buildPopupHtml)", section.length > 500);
  t("🩸 section liaisons : aucun gestionnaire inline", !/\bon[a-z]+=\\?["']/i.test(section));
  t("🩸 le bouton « Lier » n'utilise pas data-kta-uid (réservé aux prises d'extension sur la fiche)",
    !/data-kta-uid=/.test(section));
}

// ── 2. L'écouteur unique, en capture ─────────────────────────────────
{
  t("écouteur des actions de fiche posé EN CAPTURE (la popup Leaflet arrête la propagation)",
    /document\.addEventListener\("click", _ktaPopupAction, true\)/.test(UTILS));
  const ecouteur = corps(UTILS, "_ktaPopupAction");
  const actions = ["modifier", "repositionner", "supprimer", "gps", "tts", "ici", "aller", "etape", "favori"];
  t("chaque action de la fiche a son cas dans l'écouteur",
    actions.every((a) => ecouteur.indexOf('case "' + a + '"') >= 0), actions.filter((a) => ecouteur.indexOf('case "' + a + '"') < 0));
  t("…et celles des liaisons (ipl-go / ipl-del / ipl-add)",
    ["ipl-go", "ipl-del", "ipl-add"].every((a) => ecouteur.indexOf('"' + a + '"') >= 0));
  t("🩸 l'écouteur ne fait jamais d'eval / new Function", !/\beval\(|new Function/.test(ecouteur));
}

// ── 3. Filtres d'entrée : les vraies fonctions, contre des charges ───
{
  const ctx = { console: { warn() {}, log() {} } };
  ctx.window = ctx;
  const src = ["ktaCheminIconePlausible", "nettoyerIconesConfig", "ktaCouleurSure", "ktaTexteSur", "ktaAssainirPlanConfig"]
    .map((n) => corps(CONFIG, n)).join("\n");
  let charge = true;
  try { vm.runInNewContext(src + "\nwindow.__f = { ktaCheminIconePlausible, ktaCouleurSure, ktaTexteSur, ktaAssainirPlanConfig };", ctx); }
  catch (e) { charge = false; console.log(e.message); }
  t("filtres de js/config.js chargés et exécutables", charge && !!ctx.__f);
  if (ctx.__f) {
    const F = ctx.__f;
    const iconesOk = ["icon/pa.png", "data/x/icons/puits.svg", "https://ex.org/a.webp", "blob:https://x/1",
      "data:image/svg+xml;utf8,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%3E", "data:image/png;base64,iVBORw0K", "l'entrée.png"];
    const iconesKo = ['" onerror=alert(1) x=".png', "a<script>.png", "javascript:alert(1)//.png",
      "data:text/html,<script>alert(1)</script>.png", "x`.png", "a\\b.png", "Icône SVG intégrée à l'application"];
    t("icônes légitimes acceptées (chemins, https, blob, data:image dont SVG intégré avec « ' »)",
      iconesOk.every((v) => F.ktaCheminIconePlausible(v)), iconesOk.filter((v) => !F.ktaCheminIconePlausible(v)));
    t("🩸 icônes piégées refusées (sortie d'attribut, balise, javascript:, data: non image)",
      iconesKo.every((v) => !F.ktaCheminIconePlausible(v)), iconesKo.filter((v) => F.ktaCheminIconePlausible(v)));
    const coulOk = ["#f4c542", "#abc", "#11223344", "rgb(1, 2, 3)", "rgba(1,2,3,.5)", "hsl(120, 50%, 50%)", "red"];
    const coulKo = ["red;background:url(x)", '#fff" onmouseover="x', "expression(alert(1))", "url(javascript:x)", "#ggg", ""];
    t("couleurs légitimes acceptées", coulOk.every((v) => F.ktaCouleurSure(v) === v.trim()), coulOk.filter((v) => !F.ktaCouleurSure(v)));
    t("🩸 couleurs piégées refusées (→ null, le canon reprend la main)", coulKo.every((v) => F.ktaCouleurSure(v) === null),
      coulKo.filter((v) => F.ktaCouleurSure(v) !== null));
    t("🩸 texte : < > \" ` retirés, le reste gardé", F.ktaTexteSur('Galerie <b>"nord"</b> `x` l\'entrée') === "Galerie bnord/b x l'entrée");
    const cfg = { plan: { name: "<img src=x onerror=1>", author: 'a"b', version: "1.0" },
      icons: { ok: "icon/pa.png", ko: '" onerror=alert(1) x=".png' },
      dataLayers: [{ id: "puits", label: "<b>Puits</b>" }, { id: 'x" onclick="1', label: "piège" }],
      imageLayers: [{ id: "legende", label: "Légende" }] };
    F.ktaAssainirPlanConfig(cfg, "test");
    t("🩸 plan-config : nom / auteur sans balise ni guillemet", !/[<>"]/.test(cfg.plan.name + cfg.plan.author), cfg.plan.name + " | " + cfg.plan.author);
    t("🩸 plan-config : icône piégée retirée, légitime gardée", cfg.icons.ok === "icon/pa.png" && !("ko" in cfg.icons));
    t("🩸 plan-config : calque à l'identifiant piégé écarté, libellé nettoyé",
      cfg.dataLayers.length === 1 && cfg.dataLayers[0].label === "bPuits/b" && cfg.imageLayers.length === 1);
  }
}

// ── 4. Légende personnalisée (plan ou session) filtrée ───────────────
{
  const norm = corps(LEGENDE, "_normalize");
  t("légende : _normalize passe les couleurs par ktaCouleurSure", /ktaCouleurSure/.test(norm));
  t("légende : _normalize passe les libellés par ktaTexteSur", /ktaTexteSur/.test(norm));
  t("légende : _normalize vérifie l'icône d'un type personnalisé (ktaCheminIconePlausible)", /ktaCheminIconePlausible/.test(norm));
  t("🩸 légende : un id de type personnalisé doit être un jeton sûr", /ID_SUR\.test\(e\.id\)/.test(norm));
}

// ── 5. Les deux chemins d'ouverture d'un plan ────────────────────────
{
  t("plan importé (ZIP) : cloneAndResolvePlanConfig assainit", /ktaAssainirPlanConfig\(resolved/.test(corps(CONFIG, "cloneAndResolvePlanConfig")));
  t("plan du site : loadAppConfig assainit", /ktaAssainirPlanConfig\(config/.test(CONFIG.slice(CONFIG.indexOf("async function loadAppConfig("))));
}

// ── 6. Fenêtres de message : texte par défaut, balisage déclaré ──
// ⚠️ window.ktaConfirm échappe message, titre et libellés (contrat, utils.js) ; `opts.html: true` les insère tels
// quels. Lu dans chaque appel (js/, addons/), arguments et, pour une variable, sa dernière affectation avant l'appel
// (et ses `+=` / `.prop =` qui suivent), un niveau plus loin pour les variables qu'elle cite :
//   (a) sans `html` : aucun balisage — littéral `<b>`, entité, ktaIcone() (→ opts.icone / opts.okIcone), clé i18n
//       dont une langue porte du balisage — il s'afficherait en texte ; aucun échappeur : ktaConfirm échappe déjà,
//       un nom « l'atelier » sortirait « l&#39;atelier » ;
//   (b) avec `html` : aucune donnée brute hors échappeur (propriété .name .label…, variable nom / fichier / err…) ;
//   (c) window.ktaAlerte : jamais d'option `html` (texte seul) ;
//   (d) PLAFOND_HTML : le nombre d'appels `html` ne peut que baisser (même commit) ;
//   (e) la vraie fonction, exécutée sur un faux DOM : un nom piégé sort en texte, `html` rend le balisage.
const PLAFOND_HTML = 6;
{
  const ECHAPPEURS = /\b(?:ktaEsc|_escHtml|escapeHtml|_escapeHtml|_esc|esc)\s*\(/g;
  // Une propriété testée (`p.label ? … : …`) n'est pas affichée : la condition d'un ternaire ne compte pas.
  const NOM_BRUT = /\.\s*(?:name|nom|label|libelle|titre|title|displayName|version|message|planName|pseudo|fileName)\b(?!\s*\?(?![.?]))/;
  const VAR_BRUTE = new RegExp("(?::|\\+)\\s*(?:nom|name|label|libelle|planName|nomPlan|pseudo|fichier|file|fileName|" +
    "version|err|error|e|msg|texte|detail)\\b(?!\\s*[.(\\[])");
  const BALISE = /<\/?[a-zA-Z][\w-]*(?:[\s>/]|$)|&(?:[a-zA-Z]+|#\d+);/;
  const DICOS = ["fr", "en", "es"].map((l) => JSON.parse(lire("lang/" + l + ".json")));
  const cleHtml = (k) => DICOS.some((d) => typeof d[k] === "string" && BALISE.test(d[k]));
  const cleConnue = (k) => typeof DICOS[0][k] === "string";
  const MOTS = new Set(["true", "false", "null", "undefined", "function", "return", "const", "let", "var", "new",
    "typeof", "window", "this", "await", "async", "if", "else", "opts", "o"]);
  // Fin d'une expression parenthésée : index de la « ) » qui ferme l'ouvrante située en `i - 1` (chaînes sautées).
  const fermante = (s, i) => {
    for (let p = 0, q = null; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === "\\") i++; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === "`") q = c;
      else if (c === "(") p++;
      else if (c === ")") { if (p === 0) return i; p--; }
    }
    return s.length;
  };
  const sansEchappes = (s) => {
    let r = "", i = 0, m;
    ECHAPPEURS.lastIndex = 0;
    while ((m = ECHAPPEURS.exec(s))) {
      if (m.index < i) continue;
      r += s.slice(i, m.index);
      i = fermante(s, m.index + m[0].length) + 1;
      ECHAPPEURS.lastIndex = i;
    }
    return r + s.slice(i);
  };
  // Expression qui commence en `i` et s'arrête au premier séparateur de profondeur 0 (`stop`), chaînes sautées.
  const expression = (s, i, stop) => {
    let p = 0, j = i, q = null;
    for (; j < s.length; j++) {
      const c = s[j];
      if (q) { if (c === "\\") j++; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === "`") q = c;
      else if ("([{".includes(c)) p++;
      else if (")]}".includes(c)) { if (p === 0) break; p--; } else if (stop.includes(c) && p === 0) break;
    }
    return s.slice(i, j);
  };
  // Arguments de premier niveau d'un appel (texte entre ses parenthèses).
  const argumentsDe = (s) => {
    const out = [];
    for (let i = 0; i <= s.length;) {
      const e = expression(s, i, ",");
      out.push(e.trim());
      i += e.length + 1;
    }
    return out;
  };
  // Ce que porte la variable `nom` à la position `fin` : sa dernière affectation, puis ses `+=` et `.prop =`.
  const valeurDe = (src, nom, fin) => {
    const avant = src.slice(Math.max(0, fin - 4000), fin);
    const nomRe = nom.replace(/\$/g, "\\$");
    const aff = new RegExp("(?<![.\\w$])" + nomRe + "\\s*=(?!=)", "g");
    let a, der = null;
    while ((a = aff.exec(avant))) der = a;
    if (!der) return "";
    let r = expression(avant, der.index + der[0].length, ";");
    const suite = new RegExp("(?<![.\\w$])" + nomRe + "\\s*(?:\\+=|\\.\\s*[\\w$]+\\s*=(?!=))", "g");
    suite.lastIndex = der.index + der[0].length;
    while ((a = suite.exec(avant))) r += "\n" + expression(avant, a.index + a[0].length, ";");
    return r;
  };
  // Variables dont la VALEUR entre dans le texte : ni objet lu par propriété (`g.nom`), ni appel, ni clé, ni
  // paramètre d'une fonction imbriquée (son corps est retiré : `x` d'un `find(function (x) {…})` n'est pas suivi).
  const sansFonctions = (expr) => {
    let r = expr, m;
    const re = /\bfunction\b[^{]*\{|=>\s*\{/g;
    while ((m = re.exec(r))) {
      let p = 1, j = m.index + m[0].length;
      for (; j < r.length && p > 0; j++) { if (r[j] === "{") p++; else if (r[j] === "}") p--; }
      r = r.slice(0, m.index) + r.slice(j);
      re.lastIndex = m.index;
    }
    return r;
  };
  const identifiants = (expr) => {
    const sansChaines = sansFonctions(expr.replace(/(["'`])(?:\\.|(?!\1)[^\\])*\1/g, '""'));
    const out = new Set();
    const re = /(?<![.\w$])([A-Za-z_$][\w$]*)\b(?!\s*[(:.[])/g;
    let m;
    while ((m = re.exec(sansChaines))) if (!MOTS.has(m[1])) out.add(m[1]);
    return [...out];
  };
  const litteraux = (expr) => [...expr.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)].map((m) => m[2]);
  const enCommentaire = (src, i) => /^\s*(?:\/\/|\*)/.test(src.slice(src.lastIndexOf("\n", i) + 1, i));
  const brut = (expr) => { const x = sansEchappes(expr); return NOM_BRUT.test(x) || VAR_BRUTE.test(x); };
  // Préfixes de clés d'un module (`I18n.t("impexp.session.partage." + k)`) : une clé courte s'y résout aussi.
  const prefixes = (src) => [...src.matchAll(/\bt\(\s*["']([\w.-]+\.)["']\s*\+/g)].map((m) => m[1]);
  const clesHtml = (expr, pref) => litteraux(expr).filter((l) => /^[\w.-]+$/.test(l)).filter((l) =>
    (cleConnue(l) && cleHtml(l)) || (!cleConnue(l) && pref.some((p) => cleConnue(p + l) && cleHtml(p + l))));

  const analyser = (src, f) => {
    const fautes = [], html = [];
    const pref = prefixes(src);
    const re = /\bkta(Confirm|Alerte)\s*\(/g;
    let m;
    while ((m = re.exec(src))) {
      if (/function\s*$/.test(src.slice(Math.max(0, m.index - 12), m.index)) || enCommentaire(src, m.index)) continue;
      const ligne = f + ":" + src.slice(0, m.index).split("\n").length + " ";
      const debut = m.index + m[0].length;
      const appel = src.slice(debut, fermante(src, debut));
      if (m[1] === "Alerte") {
        if (/\bhtml\s*:/.test(appel)) fautes.push(ligne + "ktaAlerte avec l'option html");
        continue;
      }
      // Le message et les options, variables suivies sur deux niveaux.
      let porte = argumentsDe(appel).slice(0, 2).map((a) => (/^[A-Za-z_$][\w$]*$/.test(a) ? valeurDe(src, a, m.index) : a))
        .join("\n");
      const vus = new Set();
      for (let niveau = 0; niveau < 2; niveau++) {
        identifiants(porte).filter((v) => !vus.has(v)).forEach((v) => {
          vus.add(v);
          const val = valeurDe(src, v, m.index);
          if (val) porte += "\n" + val;
        });
      }
      const tout = appel + "\n" + porte;
      if (/\bhtml\s*:\s*true\b/.test(appel)) {
        html.push(ligne.trim());
        const msg = argumentsDe(appel)[0] || "";
        const corpsMsg = /^[A-Za-z_$][\w$]*$/.test(msg) ? valeurDe(src, msg, m.index) : msg;
        if (brut(corpsMsg)) fautes.push(ligne + "donnée brute dans un message html : " +
          corpsMsg.replace(/\s+/g, " ").trim().slice(0, 90));
        continue;
      }
      if (/\bhtml\s*:/.test(appel)) { fautes.push(ligne + "html autre que `true` littéral"); continue; }
      const raisons = [];
      ECHAPPEURS.lastIndex = 0;
      if (ECHAPPEURS.test(tout)) raisons.push("échappeur (ktaConfirm échappe déjà)");
      if (/\bktaIcone\s*\(/.test(tout)) raisons.push("ktaIcone (opts.icone / opts.okIcone)");
      const lit = litteraux(tout).find((l) => BALISE.test(l));
      if (lit) raisons.push("balisage « " + lit.slice(0, 40) + " »");
      const cles = clesHtml(tout, pref);
      if (cles.length) raisons.push("clé i18n à balisage " + cles.join(", "));
      if (raisons.length) fautes.push(ligne + raisons.join(" ; "));
    }
    return { fautes, html };
  };

  // Auto-test : sans lui, le contrôle peut passer à vide sans que personne ne le voie.
  const pieges = [
    'window.ktaConfirm(window.ktaEsc(t("k")));',
    'ktaConfirm(t("k", { nom: _esc(p.nom) }));',
    'ktaConfirm("Supprimer <b>" + n + "</b> ?");',
    'ktaConfirm(t("k"), { okLabel: window.ktaIcone("trash-2") + " " + t("ok") });',
    'const msg = t("k", { nom: escapeHtml(p.nom) });\nwindow.ktaConfirm(msg);',
    'const noms = l.map(function(x) { return window.ktaEsc(x.nom); });\nktaConfirm(t("k", { liste: noms }));',
    'ktaConfirm(t("secours.recalage.question", { dist: d }));',
    'window.ktaConfirm(t("k", { nom: plan.name }), { html: true });',
    'const msg = t("k", { v: remote.version });\nwindow.ktaConfirm(msg, { html: true });',
    'window.ktaConfirm(x, { html: opts.html });',
    'window.ktaAlerte(x, { html: true });'
  ].join("\n");
  const sains = [
    'window.ktaConfirm(t("k", { nom: plan.name, n: ids.length }), { titre: t("t"), okIcone: "trash-2" });',
    'const msg = t("k", { label: p.label, n: p.objets });\nwindow.ktaConfirm(msg);',
    'ktaConfirm(t("k") + "\\n\\n" + t("k2", { nom: nom }), { icone: "code-xml", titre: t("t") });',
    'window.ktaConfirm(t("k", { nom: window.ktaEsc(s.nom) }) + "<br><select></select>", { html: true });',
    'window.ktaAlerte(t("k", { nom: plan.name }), { type: "erreur" });',
    '// window.ktaConfirm(window.ktaEsc(t("k")))'
  ].join("\n");
  const rp = analyser(pieges, "test");
  t("fenêtres de message : le contrôle voit chaque piège (auto-test, 11 pièges)", rp.fautes.length === 11,
    rp.fautes.join(" | "));
  const rs = analyser(sains, "test");
  t("fenêtres de message : le contrôle accepte un appel sain (auto-test)", rs.fautes.length === 0, rs.fautes.join(" | "));

  // Add-ons (addons/<nom>/**) : mêmes règles que js/ (docs/architecture/addons.md).
  const jsAddons = (d = "addons") => (!fs.existsSync(d) ? [] : fs.readdirSync(d, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? jsAddons(d + "/" + e.name) : e.name.endsWith(".js") ? [d + "/" + e.name] : [])));
  const fichiers = fs.readdirSync("js").filter((f) => f.endsWith(".js")).map((f) => "js/" + f).concat(jsAddons());
  const fautes = [], html = [];
  fichiers.forEach((f) => { const r = analyser(lire(f), f); fautes.push(...r.fautes); html.push(...r.html); });
  t("🩸 ktaConfirm : balisage déclaré (opts.html), aucun échappeur en trop, aucune donnée brute dans du html",
    fautes.length === 0, "\n   " + fautes.join("\n   "));
  if (process.argv.includes("--liste")) console.log("   appels html :\n   " + html.join("\n   "));
  t("cliquet : " + html.length + " appel(s) ktaConfirm en html, plafond " + PLAFOND_HTML +
    " (une baisse se reporte dans PLAFOND_HTML, même commit)", html.length === PLAFOND_HTML,
    html.length > PLAFOND_HTML ? "un message à balisage de plus : le texte simple suffit-il ? (--liste)"
      : "baisse : reporter " + html.length + " dans PLAFOND_HTML");

  // ── 7. Infobulles de la carte : aucune donnée brute ──
  // 🔒 Leaflet rend le contenu de bindTooltip en HTML : le nom d'un point (fichier, synchro d'un autre membre) passe
  // par un échappeur. Règle (b) ci-dessus sur le 1er argument de chaque bindTooltip de js/ et addons/.
  const bullesBrutes = (src, f) => {
    const out = [];
    const re = /\.bindTooltip\s*\(/g;
    let m;
    while ((m = re.exec(src))) {
      if (enCommentaire(src, m.index)) continue;
      const debut = m.index + m[0].length;
      let arg = argumentsDe(src.slice(debut, fermante(src, debut)))[0] || "";
      if (/^[A-Za-z_$][\w$]*$/.test(arg)) arg = valeurDe(src, arg, m.index);
      if (brut(arg)) out.push(f + ":" + src.slice(0, m.index).split("\n").length + " " + arg.replace(/\s+/g, " ").slice(0, 90));
    }
    return out;
  };
  const bp = bullesBrutes('m.bindTooltip(p.nom || p.id || "?", {});\nconst lbl = "x " + g.label;\nc.bindTooltip(lbl);', "test");
  const bs = bullesBrutes('m.bindTooltip(window.ktaEsc(p.nom || "?"), {});\nc.bindTooltip(String(i + 1));\n' +
    'c.bindTooltip(t("k", { equipe: _escHtml(g.nom) }));', "test");
  t("infobulles : le contrôle voit un nom brut (auto-test, 2 pièges) et accepte un nom échappé",
    bp.length === 2 && bs.length === 0, bp.concat(bs).join(" | "));
  const bulles = fichiers.reduce((acc, f) => acc.concat(bullesBrutes(lire(f), f)), []);
  t("🩸 bindTooltip : aucune donnée brute dans une infobulle (Éditeur de données compris) — ktaEsc()",
    bulles.length === 0, bulles.join(" | "));
}

// ── 8. ktaConfirm exécuté : texte par défaut, balisage sur demande ──
{
  const debut = UTILS.indexOf("const _ktaConfirmPile");
  const fin = UTILS.indexOf("// ── Stockage du site refusé");
  const html = [];
  const el = (id) => ({ id, textContent: "", value: "", disabled: false, style: {}, focus() {},
    addEventListener() {}, querySelector() { return null; }, previousElementSibling: { textContent: "" },
    nextElementSibling: { textContent: "" } });
  const ctx = { console, setTimeout() {}, Promise, Date, Number, String, Array };
  ctx.window = ctx;
  ctx.addEventListener = () => {};
  ctx.ktaIcone = (n) => '<svg data-ico="' + n + '"></svg>';
  ctx.document = {
    documentElement: { appendChild(ov) { html.push(ov.innerHTML); } },
    createElement() {
      return { style: {}, innerHTML: "", addEventListener() {}, remove() {},
        querySelector(s) { return s === "#kta-confirm-oui" ? el(s) : null; } };
    }
  };
  let ok = debut > 0 && fin > debut;
  try {
    const lm = lire("js/langManager.js");
    vm.runInNewContext(lm.slice(lm.indexOf("window.ktaEsc = ")), ctx);
    vm.runInNewContext(UTILS.slice(debut, fin), ctx);
  } catch (e) { ok = false; console.log(e.message); }
  t("ktaConfirm et ktaAlerte exécutables seuls (faux DOM)", ok && typeof ctx.ktaConfirm === "function");
  if (ok && typeof ctx.ktaConfirm === "function") {
    const piege = "<img src=x onerror=alert(1)><b>piège</b>";
    ctx.ktaConfirm(piege, { titre: piege, okLabel: piege, cancelLabel: piege });
    const h0 = html[0] || "";
    t("🩸 message, titre et libellés piégés sortent en TEXTE par défaut",
      !/<img|<b>/.test(h0) && (h0.match(/&lt;img src=x/g) || []).length === 4, h0.slice(0, 200));
    ctx.ktaConfirm("<b>gras</b>", { html: true, titre: "<i>t</i>", okLabel: "<u>ok</u>" });
    t("opts.html : message, titre et libellés rendus tels quels", /<b>gras<\/b>/.test(html[1] || "") &&
      /<i>t<\/i>/.test(html[1] || "") && /<u>ok<\/u>/.test(html[1] || ""));
    ctx.ktaConfirm("x", { icone: "code-xml", okIcone: "trash-2", titre: "Titre", okLabel: "Supprimer" });
    t("opts.icone / opts.okIcone : icône SVG devant le titre et le libellé (texte échappé)",
      /<svg data-ico="code-xml"><\/svg> Titre/.test(html[2] || "") &&
      /<svg data-ico="trash-2"><\/svg> Supprimer/.test(html[2] || ""), (html[2] || "").slice(0, 300));
    ctx.ktaAlerte(piege, { titre: piege });
    t("🩸 ktaAlerte : message et titre piégés en texte", !/<img|<b>/.test(html[3] || ""));
  }
}

console.log(ko ? "\n❌ check-xss : " + ko + " échec(s)" : "\n🎉 XSS : fiche sans gestionnaire inline, entrées d'un plan et d'une légende filtrées");
process.exit(ko ? 1 : 0);
