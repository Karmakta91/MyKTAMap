#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// check-recaler-secteur.js — BLOQUANT (pré-commit, donc CI) : « Recaler une partie du plan » (js/recalerSecteur.js)
// et sa transformation rigide (js/recalageScan.js > rigideMC), chargés dans un `vm` sur des données FICTIVES.
// 🩸 Ce qu'il empêche :
//   1. un recalage qui change l'échelle (le secteur doit garder ses longueurs : déplacement + rotation seulement) ;
//   2. deux repères qui ne tombent pas pile sur leur cible, ou trois repères bruités mal ajustés (moindres carrés) ;
//   3. un sommet hors du lasso déplacé, ou un sommet dedans oublié (la jonction à cheval doit s'étirer) ;
//   4. un point précis, un raccord ou la fin d'une rampe laissés derrière leur objet ;
//   5. une saisie GPS mal lue (décimal, virgule décimale, DMS, lettres N S E W O) ou une saisie absurde acceptée ;
//   6. le câblage perdu (index.html, précache, carte de l'Éditeur de données, dictionnaires fr/en/es).
// Doc : docs/architecture/ui.md § 91.9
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

const win = { console: console, Math: Math, JSON: JSON, Number: Number, Set: Set, Map: Map, Object: Object };
vm.createContext(win);
try {
  vm.runInContext("var window = this;" + lire("js/recalageScan.js"), win);
  vm.runInContext("var window = this;" + lire("js/recalerSecteur.js"), win);
} catch (e) {
  console.error("❌ modules non chargés : " + e.message);
  process.exit(1);
}
const KRS = win.KtaRecalageScan, RS = win.KtaRecalerSecteur;
t("chargés : KtaRecalageScan.rigideMC et KtaRecalerSecteur", !!(KRS && typeof KRS.rigideMC === "function" && RS &&
  typeof RS.choisir === "function" && typeof RS.deplacer === "function"));

// Transformation de référence : rotation θ (repère image, y vers le bas) + translation, échelle 1.
const TH = 7 * Math.PI / 180, TX = 143.5, TY = -61.25;
const vrai = (p) => ({ x: Math.cos(TH) * p.x - Math.sin(TH) * p.y + TX, y: Math.sin(TH) * p.x + Math.cos(TH) * p.y + TY });
const d = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

// ── 1. Deux repères exacts ──
{
  const A1 = { x: 1000, y: 800 }, A2 = { x: 1400, y: 1100 };
  const est = RS.estimer([{ A: A1, B: vrai(A1) }, { A: A2, B: vrai(A2) }]);
  t("2 repères : une transformation", !!(est && est.M));
  if (est) {
    const M = est.M;
    t("2 repères : chacun tombe pile sur sa cible", d(KRS.appliquer(M, A1), vrai(A1)) < 1e-9 && d(KRS.appliquer(M, A2), vrai(A2)) < 1e-9,
      est.ecarts);
    t("2 repères : rotation retrouvée (7°)", Math.abs(M._thetaDeg - 7) < 1e-9, M._thetaDeg);
    t("échelle gardée : matrice orthonormée (a² + c² = 1, a = d, b = −c)",
      Math.abs(M.a * M.a + M.c * M.c - 1) < 1e-12 && Math.abs(M.a - M.d) < 1e-12 && Math.abs(M.b + M.c) < 1e-12);
    const P = { x: 1210, y: 950 }, Q = { x: 1700, y: 610 };
    t("échelle gardée : une longueur quelconque ne change pas",
      Math.abs(d(KRS.appliquer(M, P), KRS.appliquer(M, Q)) - d(P, Q)) < 1e-9);
  }
  // Repères d'écartement différent (GPS imprécis) : rigide quand même, l'écart se partage, l'échelle ne bouge pas.
  const B2 = vrai(A2); B2.x += 20;
  const e2 = RS.estimer([{ A: A1, B: vrai(A1) }, { A: A2, B: B2 }]);
  t("2 repères d'écartement différent : échelle toujours 1, écart partagé entre les deux",
    !!e2 && Math.abs(Math.hypot(e2.M.a, e2.M.c) - 1) < 1e-12 && Math.abs(e2.ecarts[0] - e2.ecarts[1]) < 1e-6 &&
    e2.ecarts[0] > 1, e2 && e2.ecarts);
  t("repères confondus (< 10 px) : refusé", RS.estimer([{ A: A1, B: vrai(A1) }, { A: { x: 1003, y: 801 }, B: vrai(A1) }]) === null);
  t("un seul repère : refusé", RS.estimer([{ A: A1, B: vrai(A1) }]) === null);
}

// ── 2. Trois repères bruités : moindres carrés ──
{
  const As = [{ x: 500, y: 500 }, { x: 1500, y: 600 }, { x: 900, y: 1400 }];
  const bruit = [{ x: 1.5, y: -0.8 }, { x: -1.2, y: 1.1 }, { x: -0.3, y: -0.6 }];
  const reps = As.map((A, i) => { const B = vrai(A); return { A: A, B: { x: B.x + bruit[i].x, y: B.y + bruit[i].y } }; });
  const est = RS.estimer(reps);
  t("3 repères bruités : une transformation", !!est);
  if (est) {
    t("3 repères bruités : rotation à moins de 0,2° de la vraie", Math.abs(est.M._thetaDeg - 7) < 0.2, est.M._thetaDeg);
    t("3 repères bruités : échelle exactement 1", Math.abs(Math.hypot(est.M.a, est.M.c) - 1) < 1e-12);
    t("3 repères bruités : un écart par repère, tous sous 3 px", est.ecarts.length === 3 &&
      est.ecarts.every((e) => e < 3), est.ecarts);
    // Optimalité : toucher la rotation d'un rien augmente la somme des carrés.
    const sc = (M) => KRS.ecarts(M, reps).reduce((s, e) => s + e * e, 0);
    const pivote = (M, da) => {
      const th = Math.atan2(M.c, M.a) + da, co = Math.cos(th), si = Math.sin(th);
      const cA = { x: 0, y: 0 }, cB = { x: 0, y: 0 };
      reps.forEach((r) => { cA.x += r.A.x / 3; cA.y += r.A.y / 3; cB.x += r.B.x / 3; cB.y += r.B.y / 3; });
      return { a: co, b: -si, c: si, d: co, e: cB.x - (co * cA.x - si * cA.y), f: cB.y - (si * cA.x + co * cA.y) };
    };
    t("3 repères bruités : moindres carrés (aucune rotation voisine ne fait mieux)",
      sc(est.M) <= sc(pivote(est.M, 1e-3)) && sc(est.M) <= sc(pivote(est.M, -1e-3)));
  }
}

// ── 3. Lasso : sommets dedans et dehors ──
{
  const lasso = [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 1000 }, { x: 0, y: 1000 }];
  const listes = {
    editorPoints: [
      { uid: "pt_dedans", x: 500, y: 500, precis: { x: 505, y: 498, x2: 510, y2: 497, pts: [{ x: 501, y: 502 }] },
        accroches: [{ level: 1, x: 499, y: 503 }] },
      { uid: "pt_dehors", x: 1500, y: 500 }
    ],
    roads: [
      { uid: "rd_dedans", type: "principal", points: [{ x: 100, y: 100 }, { x: 300, y: 120 }] },
      { uid: "rd_jonction", type: "principal", points: [{ x: 800, y: 500 }, { x: 1200, y: 500 }, { x: 1600, y: 500 }] },
      { uid: "rd_dehors", type: "principal", points: [{ x: 1200, y: 1200 }, { x: 1300, y: 1300 }] },
      { uid: "rd_iti", type: "itinerary", points: [{ x: 200, y: 200 }, { x: 300, y: 300 }] }
    ],
    zones: [{ uid: "zn_masse", type: "masse-sol", points: [{ x: 900, y: 100 }, { x: 1100, y: 100 }, { x: 1100, y: 300 },
      { x: 900, y: 300 }], rampes: [{ fin: { x: 950, y: 200 } }, { fin: { x: 1050, y: 200 } }] }],
    structures: [{ uid: "st_pil", type: "pilier-1", points: [{ x: 400, y: 400 }, { x: 450, y: 400 }, { x: 450, y: 450 }] }]
  };
  const garder = (o) => o.type !== "itinerary";
  const ch = RS.choisir(listes, lasso, { garder: garder });
  const uids = ch.objets.map((o) => o.obj.uid).sort();
  t("lasso : objets touchés (dedans et à cheval), dehors et itinéraire écartés",
    JSON.stringify(uids) === JSON.stringify(["pt_dedans", "rd_dedans", "rd_jonction", "st_pil", "zn_masse"]), uids);
  t("lasso : 2 objets à cheval (jonction, zone)", ch.aCheval === 2, ch.aCheval);
  const jn = ch.objets.find((o) => o.obj.uid === "rd_jonction");
  t("lasso : seul le sommet dedans de la jonction est retenu", jn && JSON.stringify(jn.idx) === "[0]", jn && jn.idx);
  const avant = JSON.parse(JSON.stringify(listes));
  const A1 = { x: 200, y: 200 }, A2 = { x: 800, y: 700 };
  const M = RS.estimer([{ A: A1, B: vrai(A1) }, { A: A2, B: vrai(A2) }]).M;
  const bouges = RS.deplacer(ch, M);
  t("déplacer : un résultat par objet, ancienne position des points rendue",
    bouges.length === 5 && bouges.some((b) => b.obj.uid === "pt_dedans" && b.ancX === 500 && b.ancY === 500));
  const proche = (p, q) => Math.abs(p.x - q.x) <= 0.005 && Math.abs(p.y - q.y) <= 0.005;
  const r2 = (p) => vrai(p);
  const pt = listes.editorPoints[0], pa = avant.editorPoints[0];
  t("point dedans : déplacé", proche(pt, r2(pa)));
  t("point dedans : son point précis (x, y, x2/y2, pts) et ses raccords suivent",
    proche(pt.precis, r2(pa.precis)) && proche({ x: pt.precis.x2, y: pt.precis.y2 }, r2({ x: pa.precis.x2, y: pa.precis.y2 })) &&
    proche(pt.precis.pts[0], r2(pa.precis.pts[0])) && proche(pt.accroches[0], r2(pa.accroches[0])));
  t("point dehors : inchangé", JSON.stringify(listes.editorPoints[1]) === JSON.stringify(avant.editorPoints[1]));
  const j = listes.roads[1], ja = avant.roads[1];
  t("jonction à cheval : sommet dedans déplacé, sommets dehors inchangés (elle s'étire)",
    proche(j.points[0], r2(ja.points[0])) && JSON.stringify(j.points.slice(1)) === JSON.stringify(ja.points.slice(1)));
  t("tracé dehors et itinéraire : inchangés",
    JSON.stringify(listes.roads.slice(2)) === JSON.stringify(avant.roads.slice(2)));
  const z = listes.zones[0], za = avant.zones[0];
  t("zone à cheval : sommets dedans déplacés, dehors gardés ; fin de rampe dedans suit, dehors reste",
    proche(z.points[0], r2(za.points[0])) && proche(z.points[3], r2(za.points[3])) &&
    JSON.stringify(z.points[1]) === JSON.stringify(za.points[1]) &&
    proche(z.rampes[0].fin, r2(za.rampes[0].fin)) && JSON.stringify(z.rampes[1]) === JSON.stringify(za.rampes[1]));
  const s = listes.structures[0], sa = avant.structures[0];
  t("structure entière dedans : forme intacte (longueurs gardées au centipixel)",
    Math.abs(d(s.points[0], s.points[1]) - d(sa.points[0], sa.points[1])) < 0.02 && proche(s.points[2], r2(sa.points[2])));
  t("uid et autres champs intacts (mutation en place)", s.uid === "st_pil" && s.type === "pilier-1" && j.uid === "rd_jonction");
  // Sommet partagé par deux tracés : ne bouge qu'une fois.
  const commun = { x: 10, y: 10 };
  const lp = { roads: [{ points: [commun, { x: 20, y: 20 }] }, { points: [{ x: 30, y: 30 }, commun] }] };
  RS.deplacer(RS.choisir(lp, lasso), { a: 1, b: 0, c: 0, d: 1, e: 5, f: 0 });
  t("sommet partagé : déplacé une seule fois", commun.x === 15 && commun.y === 10, commun);
  t("lasso de moins de 3 sommets : rien", RS.choisir(listes, lasso.slice(0, 2)).objets.length === 0);
}

// ── 4. Saisie GPS ──
{
  const g = (s) => RS.lireGps(s);
  const eq = (r, lat, lng) => !!r && Math.abs(r.lat - lat) < 1e-9 && Math.abs(r.lng - lng) < 1e-9;
  t("GPS décimal « lat, lon »", eq(g("0.1234, -20.5"), 0.1234, -20.5));
  t("GPS décimal séparé par une espace", eq(g("-0.75 -21.125"), -0.75, -21.125));
  t("GPS virgule décimale avec « ; »", eq(g("0,25; -20,5"), 0.25, -20.5));
  t("GPS virgule décimale séparée par une espace", eq(g("0,25 -20,5"), 0.25, -20.5));
  t("GPS DMS suffixe N / W", eq(g("0°30'0\"N 20°15'36\"W"), 0.5, -(20 + 15 / 60 + 36 / 3600)));
  t("GPS DMS préfixe S / E", eq(g("S 0°30' E 20°30'"), -0.5, 20.5));
  t("GPS DMS « O » (ouest) et ordre longitude puis latitude", eq(g("20°30'O 0°45'N"), 0.75, -20.5));
  t("GPS DMS sans lettre : signe et ordre lat, lon", eq(g("-0°30'0\" -20°15'0\""), -0.5, -20.25));
  t("GPS décimal avec lettres", eq(g("0.5 S, 20.25 W"), -0.5, -20.25));
  t("refus : un seul nombre", g("0.5") === null);
  t("refus : hors plage", g("95, 10") === null && g("10, 200") === null);
  t("refus : minutes ≥ 60", g("0°75'N 20°0'W") === null);
  t("refus : deux latitudes", g("0°30'N 1°0'S") === null);
  t("refus : texte", g("au nord") === null && g("") === null && g(null) === null);
}

// ── 5. Câblage ──
{
  const IDX = lire("index.html"), SW = lire("sw.js"), TE = lire("js/tableEditor.js"), RSJ = lire("js/recalerSecteur.js");
  t("câblage : index.html charge js/recalerSecteur.js après selectionZone.js et recalageScan.js",
    /src="js\/recalerSecteur\.js"/.test(IDX) && IDX.indexOf("js/recalerSecteur.js") > IDX.indexOf("js/recalageScan.js") &&
    IDX.indexOf("js/recalerSecteur.js") > IDX.indexOf("js/selectionZone.js"));
  t("câblage : précaché (sw.js)", SW.indexOf('"./js/recalerSecteur.js"') >= 0);
  t("câblage : carte « recaler-secteur » dans la section Transformer de l'Éditeur de données",
    /tabledit\.section\.transformer[\s\S]*carte\("recaler-secteur"/.test(TE) && TE.indexOf("KtaRecalerSecteur.ouvrir") >= 0);
  t("câblage : calage via OsmView.getGeorefEffectif + KmzExport.gpsToPlan (pas de maths de géoréf recopiées)",
    RSJ.indexOf("getGeorefEffectif") >= 0 && RSJ.indexOf("gpsToPlan") >= 0 && RSJ.indexOf("111320") < 0);
  t("câblage : une écriture = captureState() de tout + record (un ⏪) + KtaUid.touch + SessionPersist.save",
    /captureState\(\)/.test(RSJ) && /H\.record\(/.test(RSJ) && RSJ.indexOf("KtaUid.touch") >= 0 &&
    RSJ.indexOf("SessionPersist.save") >= 0);
  t("câblage : objets de calque restants → ktaConfirm chiffré avant d'écrire ; tous les niveaux (pas de filtre de niveau)",
    /restants[\s\S]{0,200}ktaConfirm/.test(RSJ) && /confirmCalques/.test(RSJ) &&
    RSJ.indexOf("function _garder") > 0 &&
    RSJ.slice(RSJ.indexOf("function _garder"), RSJ.indexOf("function _visible")).indexOf("ktaNiveauVisible") < 0);
  t("câblage : aucune popup native", !/\b(alert|confirm|prompt)\(/.test(RSJ.replace(/ktaAlerte\(|ktaConfirm\(/g, "")));
  const cles = (RSJ.match(/recalsect\.[A-Za-z]+/g) || []).concat(["tabledit.source.recalsect", "tabledit.source.recalsectHint",
    "tabledit.source.recalsectSansCalage"]);
  ["fr", "en", "es"].forEach(function (l) {
    const dico = JSON.parse(lire("lang/" + l + ".json"));
    const manque = Array.from(new Set(cles)).filter((k) => typeof dico[k] !== "string" || !dico[k]);
    t("i18n " + l + " : toutes les clés recalsect.* présentes", manque.length === 0, manque);
  });
}

console.log("");
if (ko) { console.log("❌ check-recaler-secteur : " + ko + " échec(s)"); process.exit(1); }
console.log("✅ check-recaler-secteur : rigide exact et moindres carrés, échelle gardée, lasso dedans / dehors, GPS lu.");
