// check-style-resolver.js — garde-fou BLOQUANT de js/styleResolver.js (ktaResolveStyle, ktaSwatchColor,
// ktaTypeSwatchHtml) : built-in, motif canvas / { flat }, customs, couleurs et bordures choisies, robustesse.
const fs = require("fs"), vm = require("vm");
const win = { console: { log(){}, warn(){} } };
win.window = win;
const ctx = vm.createContext(win);
vm.runInContext("var window = this;" + fs.readFileSync("js/styleResolver.js", "utf8"), ctx);
const R = win.ktaResolveStyle;

let ko = 0;
const t = (n, c) => { console.log((c ? "✅" : "❌") + " " + n); if (!c) ko++; };

// ── built-in ──
t("trace principale = vert", R("traces", "principal").color === "#00ff00");
t("zone eau : trait + fond", R("zones", "eau").color === "#0066aa" && R("zones", "eau").fillColor === "#3aa9e8");
t("zone inaccessible presente (LE bug d'origine)", R("zones", "inaccessible") !== null);
t("inaccessible n'est PAS du remblais", R("zones", "inaccessible").fillColor !== R("zones", "remblais").fillColor);
t("structure pilier-1", R("structures", "pilier-1").fillColor === "#f4c542");
t("front-1 est une polyline epaisse", R("structures", "front-1").weight === 10 && R("structures", "front-1").isPolyline === true);
t("pilier garde son contour de 3px", R("structures", "pilier-1").weight === 3);

// ── Motif canvas et son repli d'aplat : un contexte qui ne peint pas de motif (bitmap, KMZ, OSM) demande { flat } ──
t("inaccessible sans canvas (Node) = aplat de repli, jamais un url(#…) mort",
  R("zones", "inaccessible").fillColor === "#7a0000" && R("zones", "inaccessible").fillOpacity === 0.65);
{
  // Document factice : le motif est construit UNE fois, posé en fillColor, opacité pleine.
  const appels = [];
  const ctx2d = { fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    createPattern(c, rep) { appels.push(rep); return { motif: true, w: c.width }; } };
  const doc = { createElement: (tag) => ({ tag: tag, getContext: () => ctx2d }) };
  const w2 = { console: { log(){}, warn(){} }, document: doc };
  w2.window = w2;
  vm.runInContext("var window = this;" + fs.readFileSync("js/styleResolver.js", "utf8"), vm.createContext(w2));
  const m1 = w2.ktaResolveStyle("zones", "inaccessible"), m2 = w2.ktaResolveStyle("zones", "inaccessible");
  t("inaccessible sur la carte = CanvasPattern (canvas commun, sous les structures), opacite pleine",
    m1.fillColor && m1.fillColor.motif === true && m1.fillOpacity === 1 && m1.color === "#5a0a0a");
  t("motif construit une seule fois (tuile pas·√2 = 20 px, repeat)",
    m1.fillColor === m2.fillColor && appels.length === 1 && appels[0] === "repeat" && m1.fillColor.w === 20);
  t("{ flat } sur la carte = aplat, pas le motif", w2.ktaResolveStyle("zones", "inaccessible", { flat: true }).fillColor === "#7a0000");
  t("aucun champ interne ne fuit (_motif)", !("_motif" in m1));
}
t("inaccessible { flat } = aplat #7a0000", R("zones", "inaccessible", { flat: true }).fillColor === "#7a0000");
t("inaccessible { flat } baisse l'opacite", R("zones", "inaccessible", { flat: true }).fillOpacity === 0.65);
t("{ flat } n'affecte pas un type sans motif", R("zones", "eau", { flat: true }).fillColor === "#3aa9e8");
t("le style rendu ne fuit aucun champ interne",
  !("_flatFill" in R("zones", "inaccessible")) && !("_flatFillOpacity" in R("zones", "inaccessible", { flat: true })));
t("jonction a son tirete", R("traces", "jonction").dashArray === "10 6");

// ── Masse au sol : grains dont le nombre suit la part comblée (un motif par cran), contour tireté court ──
{
  const ms = R("zones", "masse-sol");
  t("masse-sol : contour tireté court (4 3), jamais celui de la jonction",
    ms && ms.dashArray === "4 3" && ms.dashArray !== R("traces", "jonction").dashArray && ms.color === "#6b5532");
  t("masse-sol sans canvas (Node) = aplat sable léger (20 %)", ms.fillColor === "#c9b48c" && ms.fillOpacity === 0.2);
  t("masse-sol : liseré grené du bord (points ronds à la couleur du fond), sur la carte comme en aplat",
    ms.lisere && ms.lisere.color === "#c9b48c" && ms.lisere.dashArray === "1 10" && ms.lisere.weight > 3 &&
    R("zones", "masse-sol", { flat: true }).lisere.color === "#c9b48c" && !R("zones", "remblais").lisere);
  t("masse-sol { flat } = même aplat", R("zones", "masse-sol", { flat: true }).fillColor === "#c9b48c");
  t("masse-sol ≠ Comblé (remblais)", ms.fillColor !== R("zones", "remblais").fillColor && ms.color !== R("zones", "remblais").color);
  // Canvas factice qui compte les grains (arc) et les galets (ellipse) peints dans la tuile.
  const motifs = [];
  let grains = 0;
  let traits = 0;
  const ctx2d = { fillRect() {}, beginPath() {}, moveTo() {}, lineTo() { traits++; }, stroke() {}, fill() {},
    arc() { grains++; }, ellipse() { grains++; },
    createPattern(c) {
      const m = { motif: true, w: c.width, grains: grains, traits: traits }; grains = 0; traits = 0; motifs.push(m);
      return m;
    } };
  const doc = { createElement: () => ({ getContext: () => ctx2d }) };
  const w3 = { console: { log(){}, warn(){} }, document: doc };
  w3.window = w3;
  vm.runInContext("var window = this;" + fs.readFileSync("js/styleResolver.js", "utf8"), vm.createContext(w3));
  const Rm = function (c) { return w3.ktaResolveStyle("zones", "masse-sol", c === undefined ? undefined : { comble: c }); };
  const q = Rm(0.25), d = Rm(0.5), tq = Rm(0.75), au = Rm(0.9), sans = Rm(), q2 = Rm(0.25);
  t("masse-sol sur la carte = CanvasPattern (tuile 96 px), opacité pleine",
    q.fillColor && q.fillColor.motif === true && q.fillColor.w === 96 && q.fillOpacity === 1);
  t("un motif par cran, mis en cache (¼ demandé deux fois = un seul motif)", q.fillColor === q2.fillColor);
  t("densité croissante ¼ < ½ < ¾ (grains peints, copies de bord comprises)",
    q.fillColor.grains < d.fillColor.grains && d.fillColor.grains < tq.fillColor.grains);
  t("grains clairsemés : ¼ ≈ un quart des 90 grains d'une tuile de 96 px (×9 copies de bord)",
    q.fillColor.grains === Math.round(0.25 * 90) * 9);
  t("cran haut plafonné à 85 % des grains (0,9 et 1 identiques, étiquette lisible)",
    au.fillColor.grains === Math.round(0.85 * 90) * 9 && Rm(1).fillColor === au.fillColor);
  t("comble absent = ½ (data-formats.md)", sans.fillColor === d.fillColor);
  t("comble illisible (texte, NaN) = ½", Rm("abc").fillColor === d.fillColor && Rm(NaN).fillColor === d.fillColor);
  t("aucun champ interne ne fuit (_motif, _flatFill)", !("_motif" in q) && !("_flatFill" in q));
  // Couleur choisie (Légende → Modifier) : aplat, plus de motif, opacité du repli.
  w3.LegendCustomization = { getColor: (c, k) => (c === "zones" && k === "masse-sol" ? "#888800" : null),
    getBorderColor: () => null };
  const ov = Rm(0.75);
  t("masse-sol override = aplat, plus de motif, opacité du repli ; le liseré prend la couleur choisie",
    ov.fillColor === "#888800" && ov.fillOpacity === 0.2 && ov.lisere.color === "#888800");
  delete w3.LegendCustomization;
  // Masse NON EXPLOITÉE : même sable, appareil de blocs (traits), AUCUN grain, un seul motif quelle que soit la part.
  const ne = w3.ktaResolveStyle("zones", "masse-sol", { comble: 0.75, nonExploitee: true });
  const ne2 = w3.ktaResolveStyle("zones", "masse-sol", { comble: 0.25, nonExploitee: true });
  t("non exploitée : motif de blocs (tuile 96 px), aucun grain ni galet, des joints",
    ne.fillColor && ne.fillColor.motif === true && ne.fillColor.w === 96 && ne.fillColor.grains === 0 &&
    ne.fillColor.traits > 0 && ne.fillColor !== tq.fillColor);
  t("non exploitée : un seul motif quelle que soit la part (¾ et ¼ identiques)", ne.fillColor === ne2.fillColor);
  t("non exploitée : même contour que la masse au sol", ne.color === tq.color && ne.dashArray === tq.dashArray);
  const nePlat = w3.ktaResolveStyle("zones", "masse-sol", { flat: true, nonExploitee: true });
  const rePlat = w3.ktaResolveStyle("zones", "masse-sol", { flat: true });
  t("non exploitée sans motif (export image) : même sable, aplat plus dense (45 % contre 20 %)",
    nePlat.fillColor === rePlat.fillColor && nePlat.fillOpacity === 0.45 && rePlat.fillOpacity === 0.2);
  t("aucun champ interne ne fuit (_flatFillOpacityNe)",
    !("_flatFillOpacityNe" in ne) && !("_flatFillOpacityNe" in nePlat));
  t("nonExploitee sans effet sur un autre type",
    w3.ktaResolveStyle("zones", "eau", { flat: true, nonExploitee: true }).fillOpacity ===
    w3.ktaResolveStyle("zones", "eau", { flat: true }).fillOpacity);
  // Getter unique (contrat lu aussi par la vue 3D) : part > 0 ET nature === "non-exploitee".
  const N = w3.ktaMasseNonExploitee;
  t("ktaMasseNonExploitee : vrai seulement pour une part > 0 et nature non-exploitee",
    N({ type: "masse-sol", comble: 0.5, nature: "non-exploitee" }) === true &&
    N({ type: "masse-sol", nature: "non-exploitee" }) === true &&
    N({ type: "masse-sol", comble: -0.5, nature: "non-exploitee" }) === false &&
    N({ type: "masse-sol", comble: 0.5 }) === false &&
    N({ type: "masse-sol", comble: 0.5, nature: "autre" }) === false &&
    N({ type: "remblais", nature: "non-exploitee" }) === false && N(null) === false);
  t("ktaStyleOptsZone : part, nature et débouché d'une masse, rien pour un autre type",
    JSON.stringify(w3.ktaStyleOptsZone({ type: "masse-sol", comble: 0.25, nature: "non-exploitee" })) ===
    JSON.stringify({ comble: 0.25, nonExploitee: true, debouche: false }) &&
    w3.ktaStyleOptsZone({ type: "eau" }) === undefined);
  // Débouché : lu par le getter unique (masseSol.js > debouche, ici simulé), jamais le champ en direct.
  w3.ktaDeboucheZone = function (z) { return z.debouche === true ? { niveau: 0, dessous: -1 } : null; };
  t("ktaStyleOptsZone : `debouche` suit ktaDeboucheZone ; aplat du débouché plus dense (0,32 contre 0,2)",
    w3.ktaStyleOptsZone({ type: "masse-sol", comble: -0.5, debouche: true }).debouche === true &&
    w3.ktaResolveStyle("zones", "masse-sol", { flat: true, comble: -0.5, debouche: true }).fillOpacity === 0.32 &&
    w3.ktaResolveStyle("zones", "masse-sol", { flat: true, comble: -0.5 }).fillOpacity === 0.2);
  delete w3.ktaDeboucheZone;
}

// ── 🩸 Objet NEUF à chaque appel : un consommateur qui mute ne doit contaminer personne ──
const a = R("traces", "principal"); a.color = "#000000";
t("mutation d'un style ne contamine pas la table", R("traces", "principal").color === "#00ff00");
t("deux appels rendent des objets distincts", R("zones", "eau") !== R("zones", "eau"));

// ── inconnus ──
t("categorie inconnue -> null", R("bidon", "principal") === null);
t("cle inconnue -> null", R("traces", "inexistant") === null);
t("arguments vides -> null", R(null, null) === null && R("traces", "") === null);

// ── customs via LegendCustomization ──
win.LegendCustomization = {
  findCustomEntry(id) {
    if (id === "cust-line") return { id, category: "traces",     geometry: "polyline", lineColor: "#123456" };
    if (id === "cust-poly") return { id, category: "zones",      geometry: "polygon",  fillColor: "#abcdef", borderColor: "#fedcba" };
    if (id === "cust-nogeo") return { id, category: "structures" };   // geometrie absente
    if (id === "cust-front") return { id, category: "structures", geometry: "polyline", lineColor: "#ff0000" };
    if (id === "cust-pilier") return { id, category: "structures", geometry: "polygon", fillColor: "#00ff88" };
    return null;
  }
};
t("custom polyline -> lineColor", R("traces", "cust-line").color === "#123456");
const p = R("zones", "cust-poly");
t("custom polygon -> fond + bordure", p.fillColor === "#abcdef" && p.color === "#fedcba");
t("custom sans geometrie -> repli sur la categorie", R("structures", "cust-nogeo") !== null);
t("custom inconnu -> null", R("traces", "cust-inexistant") === null);
// Un custom ressemble aux built-in de SA catégorie, pas à un gabarit unique
const cf = R("structures", "cust-front");
t("front custom : epaisseur 10 + isPolyline", cf.weight === 10 && cf.isPolyline === true && cf.color === "#ff0000");
const cp = R("structures", "cust-pilier");
t("pilier custom : contour noir + opacite 0.85", cp.color === "#000000" && cp.fillOpacity === 0.85 && cp.weight === 3);
t("categorie croisee refusee (zone custom demandee en trace)", R("traces", "cust-poly") === null);

// ── robustesse : module custom absent ou qui jette ──
delete win.LegendCustomization;
t("sans LegendCustomization : built-in OK", R("traces", "chemin").color === "#ffff00");
t("sans LegendCustomization : custom -> null", R("traces", "cust-x") === null);
win.LegendCustomization = { findCustomEntry() { throw new Error("boom"); } };
let crash = false;
try { R("traces", "cust-x"); } catch (e) { crash = true; }
t("un findCustomEntry qui jette ne fait pas planter", !crash);

// ── Couleur représentative (pastilles, camemberts) : polygone = REMPLISSAGE, ligne = TRAIT ──
const S = win.ktaSwatchColor;
t("swatch trace = son trait",            S("traces", "principal") === "#00ff00");
t("swatch zone = son REMPLISSAGE",       S("zones", "eau") === "#3aa9e8");
t("swatch inaccessible = aplat de repli", S("zones", "inaccessible") === "#7a0000");
t("swatch pilier = son remplissage",     S("structures", "pilier-1") === "#f4c542");
t("swatch front (polyline) = son TRAIT", S("structures", "front-1") === "#f4c542");
t("swatch d'un type inconnu = null",     S("zones", "inexistant") === null);

// ── Couleur choisie : point de branchement unique, elle atteint TOUS les consommateurs ──
const _over = {};
win.LegendCustomization = {
  findCustomEntry() { return null; },
  getColor(cat, cle) { return _over[cat + "." + cle] || null; }
};

_over["traces.principal"] = "#123456";
t("override d'un trace repeint son trait", R("traces", "principal").color === "#123456");
t("un trace non override reste au canon", R("traces", "chemin").color === "#ffff00");

_over["zones.eau"] = "#00ccff";
const zo = R("zones", "eau");
t("override d'une zone repeint le REMPLISSAGE", zo.fillColor === "#00ccff");
t("la bordure d'une zone est DERIVEE (assombrie)", zo.color !== "#00ccff" && zo.color !== "#0066aa");

_over["structures.pilier-1"] = "#ff00ff";
const so = R("structures", "pilier-1");
t("override d'un pilier repeint le remplissage", so.fillColor === "#ff00ff");
t("le contour NOIR d'une structure est preserve", so.color === "#000000");

_over["structures.front-1"] = "#00ff88";
const fo = R("structures", "front-1");
t("override d'un front repeint son trait", fo.color === "#00ff88" && fo.fillColor === "#00ff88");
t("le front reste une polyline", fo.isPolyline === true && fo.weight === 10);

// Un type à MOTIF repeint perd ses hachures : le pattern SVG est statique
_over["zones.inaccessible"] = "#888800";
const io = R("zones", "inaccessible");
t("inaccessible override = aplat, plus de motif", io.fillColor === "#888800" && !/^url\(/.test(io.fillColor));
t("inaccessible override prend l'opacite de son repli", io.fillOpacity === 0.65);
t("aucun champ interne ne fuit apres override",
  !("_flatFill" in io) && !("_flatFillOpacity" in io));

// 🩸 sinon pastilles et camemberts gardent l'ancienne couleur
t("swatch suit l'override (zone)",  win.ktaSwatchColor("zones", "eau") === "#00ccff");
t("swatch suit l'override (trace)", win.ktaSwatchColor("traces", "principal") === "#123456");

// ── Bordure indépendante ──
win.LegendCustomization.getBorderColor = function(cat, cle) { return _bord[cat + "." + cle] || null; };
const _bord = {};
_bord["zones.eau"] = "#111111";
const zb = R("zones", "eau");
t("bordure explicite d'une zone remplace la derivee", zb.color === "#111111");
t("le fond overridee reste celui de colors", zb.fillColor === "#00ccff");
delete _over["zones.eau"];
t("bordure SEULE : le fond reste canon", R("zones", "eau").fillColor === "#3aa9e8" && R("zones", "eau").color === "#111111");
_bord["structures.pilier-1"] = "#ff0000";
t("bordure d'un pilier : le noir n'est plus un verrou", R("structures", "pilier-1").color === "#ff0000");
delete _bord["zones.eau"]; delete _bord["structures.pilier-1"];
_over["zones.eau"] = "#00ccff";   // retabli pour les tests suivants

delete _over["traces.principal"];
delete _over["zones.eau"];
t("retirer l'override rend la couleur d'origine",
  R("traces", "principal").color === "#00ff00" &&
  R("zones", "eau").fillColor === "#3aa9e8" && R("zones", "eau").color === "#0066aa");

// ── Couleur liée : la zone jonction (`pente`) a la couleur du tracé jonction, override compris ──
t("zone jonction = trait et fond du tracé jonction", R("zones", "pente").color === R("traces", "jonction").color &&
  R("zones", "pente").fillColor === R("traces", "jonction").color && R("zones", "pente").dashArray === "10 6");
_over["traces.jonction"] = "#22aa55";
t("couleur choisie du tracé jonction → la zone jonction suit (trait et fond)",
  R("zones", "pente").color === "#22aa55" && R("zones", "pente").fillColor === "#22aa55" &&
  win.ktaSwatchColor("zones", "pente") === "#22aa55");
_over["zones.pente"] = "#000000";
t("aucun override propre à la zone jonction (il vit sous traces.jonction)", R("zones", "pente").fillColor === "#22aa55");
delete _over["zones.pente"]; delete _over["traces.jonction"];
t("aucun champ interne ne fuit (_couleurDe)", !("_couleurDe" in R("zones", "pente")));
{
  const LCsrc = fs.readFileSync("js/legendCustomization.js", "utf8");
  const lie = ["getDefaultLabel(category, key)", "getLabel(category, key)", "isVisible(category, key)",
    "getSource(category, key)", "getColor(category, key)", "setColor(category, key, color)",
    "setSessionLabel(category, key, label)", "setSessionVisibility(category, key, visible)"];
  t("legendCustomization : couleur, libellé et visibilité de la zone jonction lus ET écrits sous traces.jonction",
    /TYPE_LIE = \{ "zones\.pente": \["traces", "jonction"\] \}/.test(LCsrc) &&
    lie.every(function (s) { return LCsrc.indexOf("function " + s + " {\n    [category, key] = _lie(category, key);") >= 0 ||
      LCsrc.indexOf("function " + s + " {\r\n    [category, key] = _lie(category, key);") >= 0; }));
}

win.LegendCustomization = { findCustomEntry() { return null; }, getColor() { throw new Error("boom"); } };
let crashOver = false;
try { R("traces", "principal"); } catch (e) { crashOver = true; }
t("un getColor qui jette ne fait pas planter", !crashOver);
delete win.LegendCustomization;

// ── Pastille HTML ──
const H = win.ktaTypeSwatchHtml;
t("pastille d'un trace = un trait de sa couleur",
  /height:4px/.test(H("traces", "principal")) && /#00ff00/.test(H("traces", "principal")));
t("pastille d'une zone = carre rempli + borde",
  /#3aa9e8/.test(H("zones", "eau")) && /#0066aa/.test(H("zones", "eau")));
t("pastille d'un front = un trait (isPolyline)", /height:4px/.test(H("structures", "front-1")));
t("pastille d'un pilier = carre a bordure noire", /#000000/.test(H("structures", "pilier-1")));
t("type inconnu -> repli emoji rendu tel quel", H("zones", "inexistant", "⛔") === "⛔");
win.LegendCustomization = {
  findCustomEntry() { return null; },
  getColor(cat, cle) { return (cat === "traces" && cle === "principal") ? "#ff0000" : null; }
};
t("pastille apres override = la couleur choisie", /#ff0000/.test(H("traces", "principal")));
delete win.LegendCustomization;

t("ktaStyleBuiltins(zones) = 6 types (dont la zone jonction `pente` et la masse au sol)", win.ktaStyleBuiltins("zones").length === 6);
t("ktaStyleBuiltins(bidon) = []", win.ktaStyleBuiltins("bidon").length === 0);

// ── 🩸 Empilement : zones sous les structures, sur le même canvas (parcours réel : checkup-inaccessible-sous-structures) ──
{
  const Z = fs.readFileSync("js/zones.js", "utf8"), U = fs.readFileSync("js/utils.js", "utf8");
  const ST = fs.readFileSync("js/structures.js", "utf8");
  t("plus de renderer SVG pour l'inaccessible (zones.js, calques) : un SVG passe au-dessus du canvas des structures",
    !/L\.svg\(/.test(Z) && !/_inaccessibleDataRenderer/.test(U));
  const corps = Z.slice(Z.indexOf("function renderZones()"), Z.indexOf("function resetZones()"));
  t("renderZones remonte les structures en fin de rendu",
    /window\.ktaStructuresAuDessus\(\);\r?\n\}\s*(\/\/[^\n]*\s*)*$/.test(corps));
  t("zones d'un calque : structures remontées après leur ajout",
    /_ktaDataPolygons\.push\(entry\);[\s\S]{0,400}window\.ktaStructuresAuDessus\(\)/.test(U));
  t("ktaStructuresAuDessus : calques puis session, bringToFront dans l'ordre",
    /window\.ktaStructuresAuDessus = function[\s\S]{0,300}_ktaDataStructurePolygons[\s\S]{0,120}structureLayers\.forEach\(monter\)/.test(ST));
}

console.log(ko === 0 ? "\n🎉 tout passe" : "\n⚠️ " + ko + " echec(s)");
process.exit(ko === 0 ? 0 : 1);
