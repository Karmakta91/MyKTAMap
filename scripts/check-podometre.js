#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// check-podometre.js — garde-fou pré-commit BLOQUANT et banc de rejeu du comptage des pas (js/ktaPodometre.js)
// =====================================================================
// Node pur, sans navigateur. Les signaux sont FABRIQUÉS ici (graine fixe) : marche à plusieurs allures et
// portages, arrêts, secousses, manipulations, capteur biaisé ou lent, événements en rafale. Aucune trace réelle
// dans le dépôt.
// Ce qu'il garantit :
//   1. le comptage à seuil fixe du module rend, pas pour pas, ce que rend la boucle d'origine (recopiée ici comme
//      témoin) : le sortir de tracking.js n'a rien changé ;
//   2. ses résultats sur chaque cas restent ceux du relevé de référence (REFERENCE) : ils disent ce que le
//      comptage par défaut sait faire et ne sait pas faire ;
//   3. les compteurs de diagnostic (fréquence, cadence, candidats, rejets) disent vrai ;
//   4. le format des traces de capteurs se relit.
// Traces RÉELLES (hors Git) : node scripts/check-podometre.js <dossier>  rejoue chaque fichier .json du dossier
//   (format de l'enregistreur, docs/ETUDE_PRECISION_TRACKER_SEANCE.md) et compare les pas comptés à `pasReels`. Dossier
//   conseillé : ~/kta-traces-podometre/ (jamais dans un dépôt).
// Module utilisable par un autre script : require("./check-podometre.js").signaux (cas fabriqués).
// Usage : node scripts/check-podometre.js [dossier de traces]   (exit 1 si un contrôle échoue)
// =====================================================================
"use strict";
const fs = require("fs");
const path = require("path");
const P = require(path.join(__dirname, "..", "js", "ktaPodometre.js"));

// ── Signaux fabriqués ──────────
function alea(graine) {   // mulberry32
  let a = graine >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(r) { return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); }

// Un cas = des phases { duree (s), f (pas/s), A (m/s² au-dessus du repos), h (part de l'harmonique 2 : la seconde
// bosse d'un pas lent), secousse: { f, A }, chocs: [instants], bruit }. Le téléphone est incliné (la gravité se
// répartit sur les trois axes) et peut tourner lentement (`tourne`, poche). `hz` : fréquence du capteur ;
// `repos` : norme lue à l'arrêt (biais du capteur) ; `rafaleMs` : les événements arrivent par paquets (fil
// principal occupé), l'horloge de réception (`tRecu`) n'avance qu'à chaque paquet.
function fabriquer(cas) {
  const r = alea(cas.graine || 1);
  const hz = cas.hz || 60, repos = cas.repos || 9.81, bruit = cas.bruit === undefined ? 0.25 : cas.bruit;
  const ech = [];
  let t0 = 0, pas = 0, phaseMarche = 0;
  cas.phases.forEach(function (ph) {
    const n = Math.round(ph.duree * hz);
    for (let i = 0; i < n; i++) {
      const ts = t0 + i / hz, tl = i / hz;
      let v = 0;
      if (ph.f) {
        const w = 2 * Math.PI * ph.f * tl + phaseMarche;
        v += ph.A * (Math.sin(w) + (ph.h === undefined ? 0.35 : ph.h) * Math.sin(2 * w + 0.9));
      }
      if (ph.secousse) v += ph.secousse.A * Math.sin(2 * Math.PI * ph.secousse.f * tl);
      (ph.chocs || []).forEach(function (c) {
        const d = tl - c.t;
        if (d >= 0 && d < 0.09) v += c.A * Math.sin(Math.PI * d / 0.09);
        else if (d >= 0.09 && d < 0.2) v -= 0.3 * c.A * Math.sin(Math.PI * (d - 0.09) / 0.11);
      });
      const incl = 0.75 + (cas.tourne ? 0.5 * Math.sin(2 * Math.PI * 0.07 * ts) : 0);
      const ux = 0.12, uy = Math.sin(incl) * 0.993, uz = Math.cos(incl) * 0.993;
      const lat = ph.f ? 0.25 * ph.A * Math.sin(Math.PI * ph.f * tl) : 0;
      const g = repos + v;
      ech.push({
        t: Math.round(ts * 10000) / 10,
        ax: g * ux + lat + bruit * gauss(r),
        ay: g * uy + bruit * gauss(r),
        az: g * uz + bruit * gauss(r)
      });
    }
    if (ph.f) pas += Math.floor(ph.duree * ph.f + 1e-9);
    t0 += ph.duree;
  });
  if (cas.rafaleMs) {
    ech.forEach(function (e) { e.tRecu = Math.ceil(e.t / cas.rafaleMs) * cas.rafaleMs; });
  }
  return { ech: ech, pas: pas };
}

function chocsReguliers(n, tous, A) {
  const out = [];
  for (let i = 0; i < n; i++) out.push({ t: 2 + i * tous, A: A });
  return out;
}
function chocsAuHasard(n, duree, graine) {
  const r = alea(graine), out = [];
  for (let i = 0; i < n; i++) out.push({ t: 1 + r() * (duree - 2), A: 2 + 2.5 * r() });
  return out;
}

// `arret` : aucun pas réel, tout pas compté est faux.
const CAS = [
  { id: "normale", nom: "Marche normale (1,8 pas/s, ±3,5)", graine: 11, phases: [{ duree: 60, f: 1.8, A: 3.5 }] },
  { id: "soutenue", nom: "Marche soutenue (2,1 pas/s, ±5,5)", graine: 12, phases: [{ duree: 60, f: 2.1, A: 5.5 }] },
  { id: "main", nom: "Téléphone tenu en main (1,7 pas/s, ±2,4)", graine: 13,
    phases: [{ duree: 60, f: 1.7, A: 2.4 }] },
  { id: "poche", nom: "Téléphone en poche, qui tourne (1,8 pas/s, ±4,5)", graine: 14, tourne: true,
    phases: [{ duree: 60, f: 1.8, A: 4.5 }] },
  { id: "lente", nom: "Marche lente (1,2 pas/s, ±1,6, deux bosses)", graine: 15,
    phases: [{ duree: 60, f: 1.2, A: 1.6, h: 0.5 }] },
  { id: "courbe", nom: "Courbé, prudent (1,0 pas/s, ±1,2, deux bosses)", graine: 16,
    phases: [{ duree: 60, f: 1.0, A: 1.2, h: 0.5 }] },
  { id: "escalier", nom: "Escalier (modélisé : 1,4 pas/s, ±4, deux bosses)", graine: 17,
    phases: [{ duree: 30, f: 1.4, A: 4, h: 0.6 }] },
  { id: "alterne", nom: "Marche et arrêts alternés (10 s / 5 s)", graine: 18,
    phases: [0, 1, 2, 3].reduce(function (a) {
      return a.concat([{ duree: 10, f: 1.8, A: 3.5 }, { duree: 5 }]);
    }, []) },
  { id: "forte-douce", nom: "Marche soutenue puis lente, sans pause", graine: 19,
    phases: [{ duree: 20, f: 2.0, A: 5.5 }, { duree: 20, f: 1.3, A: 1.8, h: 0.5 }] },
  { id: "capteur-30hz", nom: "Marche normale, capteur à 30 Hz", graine: 20, hz: 30,
    phases: [{ duree: 60, f: 1.8, A: 3.5 }] },
  { id: "rafales", nom: "Marche normale, événements par paquets de 250 ms", graine: 21, rafaleMs: 250,
    phases: [{ duree: 60, f: 1.8, A: 3.5 }] },
  { id: "immobile", nom: "Arrêt, téléphone immobile", graine: 31, arret: true, bruit: 0.05,
    phases: [{ duree: 60 }] },
  { id: "biais", nom: "Arrêt, capteur qui lit 10,1 au repos", graine: 32, arret: true, repos: 10.1, bruit: 0.12,
    phases: [{ duree: 60 }] },
  { id: "secoue", nom: "Arrêt, téléphone secoué 20 s (4 Hz, ±6)", graine: 33, arret: true,
    phases: [{ duree: 20 }, { duree: 20, secousse: { f: 4, A: 6 } }, { duree: 20 }] },
  { id: "manipule", nom: "Arrêt, 12 manipulations (un choc toutes les 5 s)", graine: 34, arret: true,
    phases: [{ duree: 62, chocs: chocsReguliers(12, 5, 7) }] },
  { id: "gestes", nom: "Arrêt, 20 petits à-coups au hasard (zoom, carte)", graine: 35, arret: true,
    phases: [{ duree: 60, chocs: chocsAuHasard(20, 60, 99) }] },
  { id: "balance", nom: "Arrêt, balancement lent du bras (0,5 Hz, ±2)", graine: 36, arret: true,
    phases: [{ duree: 60, secousse: { f: 0.5, A: 2 } }] }
];

// ── Témoin : la boucle d'origine de tracking.js > initMotion, recopiée (horloge de réception, seuil, délai) ──
function temoinAncien(ech, seuil, delaiMs) {
  let lastStepTime = 0;
  const pas = [];
  ech.forEach(function (e) {
    const now = e.tRecu === undefined ? e.t : e.tRecu;
    let magnitude = Math.sqrt(e.ax * e.ax + e.ay * e.ay + e.az * e.az);
    magnitude = Math.round(magnitude * 10) / 10;
    if (magnitude > seuil && (now - lastStepTime) > delaiMs) { pas.push(e.t); lastStepTime = now; }
  });
  return pas;
}

// Les signaux fabriqués commencent à t = 0 : décalés d'une heure, comme une horloge réelle (le premier pas d'un
// détecteur neuf est toujours loin de son dernier pas).
function decaler(ech) {
  return ech.map(function (e) {
    const o = { t: e.t + 3600000, ax: e.ax, ay: e.ay, az: e.az };
    if (e.tRecu !== undefined) o.tRecu = e.tRecu + 3600000;
    return o;
  });
}

function compterAncien(ech, seuil, delaiMs) {
  return P.rejouer(P.creerAncien({ seuil: seuil, delaiMs: delaiMs }), ech);
}

// Relevé de référence du comptage à seuil fixe, réglages d'usine (13 / 400 ms) puis seuil abaissé (11 / 400 ms).
const REFERENCE = {
  "normale": [88, 108], "soutenue": [126, 126], "main": [0, 102], "poche": [108, 108], "lente": [0, 72],
  "courbe": [0, 61], "escalier": [42, 44], "alterne": [61, 72], "forte-douce": [40, 66],
  "capteur-30hz": [74, 108], "rafales": [95, 108], "immobile": [0, 0], "biais": [0, 0], "secoue": [40, 40],
  "manipule": [12, 12], "gestes": [12, 18], "balance": [0, 60]
};

let echecs = 0;
function t(msg, cond, detail) {
  console.log((cond ? "✅ " : "❌ ") + msg + (cond || detail === undefined ? "" : " — " + JSON.stringify(detail)));
  if (!cond) echecs++;
}

function banc() {
  const lignes = [];
  let identique = true;
  CAS.forEach(function (cas) {
    const s = fabriquer(cas), ech = decaler(s.ech);
    const a13 = compterAncien(ech, 13, 400), a11 = compterAncien(ech, 11, 400);
    [[13, 400, a13], [11, 400, a11], [11, 600, compterAncien(ech, 11, 600)]].forEach(function (x) {
      const tem = temoinAncien(ech, x[0], x[1]);
      if (tem.length !== x[2].length || tem.some(function (v, i) { return v !== x[2][i]; })) identique = false;
    });
    lignes.push({ cas: cas, vrais: s.pas, a13: a13.length, a11: a11.length });
  });
  t("comptage à seuil fixe : mêmes pas, aux mêmes instants, que la boucle d'origine (17 cas × 3 réglages)",
    identique);

  console.log("\n  Cas fabriqué                                            vrais   13/400   11/400");
  lignes.forEach(function (l) {
    console.log("  " + (l.cas.nom + " ".repeat(56)).slice(0, 56) + String(l.vrais).padStart(5) +
      String(l.a13).padStart(9) + String(l.a11).padStart(9));
  });
  console.log("");
  const ecarts = lignes.filter(function (l) {
    const ref = REFERENCE[l.cas.id];
    return !ref || ref[0] !== l.a13 || ref[1] !== l.a11;
  }).map(function (l) { return l.cas.id + " : " + l.a13 + " / " + l.a11; });
  t("comptage à seuil fixe : résultats du relevé de référence sur chaque cas", ecarts.length === 0, ecarts);

  // Ce que le relevé dit, en clair (le « tout ou rien » et les pas à l'arrêt).
  const par = {};
  lignes.forEach(function (l) { par[l.cas.id] = l; });
  t("seuil d'usine : aucun pas compté téléphone en main, en marche lente ou courbé (pics sous le seuil)",
    par.main.a13 === 0 && par.lente.a13 === 0 && par.courbe.a13 === 0);
  t("seuil d'usine : un téléphone secoué ou manipulé à l'arrêt compte des pas",
    par.secoue.a13 >= 20 && par.manipule.a13 >= 10);
  t("seuil abaissé : la marche en main est comptée, le balancement du bras à l'arrêt aussi",
    Math.abs(par.main.a11 - par.main.vrais) <= 0.1 * par.main.vrais && par.balance.a11 >= 20);
}

function diagnostic() {
  const s = fabriquer(CAS[0]), ech = decaler(s.ech);
  const d = P.creerAncien({ seuil: 11, delaiMs: 400 });
  const n = P.rejouer(d, ech).length, e = d.etat();
  t("compteurs : fréquence mesurée du capteur (60 Hz fabriqués)", Math.abs(e.hz - 60) < 1, e.hz);
  t("compteurs : pas, échantillons et candidats comptés", e.pas === n && e.echantillons === ech.length &&
    e.candidats >= e.pas, e);
  t("compteurs : cadence de la marche (1,8 pas/s fabriqués)", Math.abs(e.cadence - 1.8) < 0.25, e.cadence);
  t("compteurs : norme au repos proche de la gravité", Math.abs(e.repos - 9.81) < 1.5, e.repos);
  const lent = P.creerAncien({ seuil: 13, delaiMs: 400 });
  P.rejouer(lent, decaler(fabriquer(CAS.find(function (c) { return c.id === "capteur-30hz"; })).ech));
  t("compteurs : un capteur à 30 Hz est vu à 30 Hz", Math.abs(lent.etat().hz - 30) < 1, lent.etat().hz);
  const sec = P.creerAncien({ seuil: 13, delaiMs: 400 });
  P.rejouer(sec, decaler(fabriquer(CAS.find(function (c) { return c.id === "secoue"; })).ech));
  t("compteurs : les dépassements écartés par le délai sont comptés", sec.etat().rejets.delai > 0);
  d.razCompteurs();
  t("compteurs remis à zéro sans toucher à la détection", d.etat().pas === 0 && d.etat().echantillons === 0);
  d.regler({ seuil: 12 });
  t("réglage changé à chaud", d.etat().seuil === 12 && d.etat().delaiMs === 400);
}

// Échantillons → trace au format de l'enregistreur (entiers), pour l'aller-retour.
function versTrace(ech, extra) {
  let prec = ech.length ? ech[0].t : 0;
  const lignes = ech.map(function (e) {
    const dt = Math.round((e.t - prec) * 10) / 10;
    prec = e.t;
    return [dt, Math.round(e.ax * P.TRACE.parMs2), Math.round(e.ay * P.TRACE.parMs2),
            Math.round(e.az * P.TRACE.parMs2)];
  });
  return Object.assign({ v: P.TRACE.version, ech: lignes }, extra || {});
}

function traces() {
  const s = fabriquer(CAS[0]);
  const trace = versTrace(s.ech, { pasReels: s.pas });
  const relu = P.traceVersEchantillons(JSON.parse(JSON.stringify(trace)));
  t("trace : autant d'échantillons relus qu'enregistrés, durée gardée",
    relu.length === s.ech.length && Math.abs(relu[relu.length - 1].t - (s.ech[s.ech.length - 1].t - s.ech[0].t)) < 1);
  const direct = compterAncien(decaler(s.ech), 13, 400).length;
  const parTrace = compterAncien(decaler(relu), 13, 400).length;
  t("trace : le rejeu de la trace compte comme le signal d'origine (arrondi au centième près)",
    Math.abs(direct - parTrace) <= 2, { direct: direct, parTrace: parTrace });
  t("trace illisible : aucun échantillon, pas d'exception",
    P.traceVersEchantillons(null).length === 0 && P.traceVersEchantillons({ ech: "x" }).length === 0);
  const cles = Object.keys(trace).join(",");
  t("trace : ni position ni plan dans le format", !/x|y|plan|lat|lng/i.test(cles.replace("ech", "")), cles);
}

// ── Traces réelles (dossier hors Git passé en argument) ──────────
function rejouerDossier(dossier) {
  let fichiers = [];
  try { fichiers = fs.readdirSync(dossier).filter(function (n) { return /\.json$/i.test(n); }); }
  catch (e) { console.error("❌ dossier illisible : " + dossier); process.exit(2); }
  if (!fichiers.length) { console.log("Aucune trace .json dans " + dossier); return; }
  console.log("Traces rejouées : " + fichiers.length + "\n");
  console.log("  fichier                              portage  allure     réels  13/400   écart");
  let somme = 0, sommeAbs = 0;
  fichiers.forEach(function (nom) {
    let trace = null;
    try { trace = JSON.parse(fs.readFileSync(path.join(dossier, nom), "utf8")); } catch (e) { trace = null; }
    const ech = decaler(P.traceVersEchantillons(trace));
    if (!ech.length) { console.log("  " + nom + " : illisible"); return; }
    const reels = Number(trace.pasReels) || 0;
    const r = (trace.reglages || {});
    const n = compterAncien(ech, Number(r.seuil) || 13, Number(r.delaiMs) || 400).length;
    const ecart = reels ? Math.round((n - reels) / reels * 1000) / 10 + " %" : (n + " faux pas");
    console.log("  " + (nom + " ".repeat(37)).slice(0, 37) + (String(trace.portage || "?") + "        ").slice(0, 9) +
      (String(trace.allure || "?") + "          ").slice(0, 10) + String(reels).padStart(6) + String(n).padStart(8) +
      "   " + ecart);
    somme += reels; sommeAbs += Math.abs(n - reels);
  });
  if (somme) console.log("\n  Écart absolu cumulé : " + Math.round(sommeAbs / somme * 1000) / 10 + " % des pas réels");
}

module.exports = { signaux: { CAS: CAS, fabriquer: fabriquer, decaler: decaler, versTrace: versTrace } };

if (require.main === module) {
  if (process.argv[2]) { rejouerDossier(path.resolve(process.argv[2])); process.exit(0); }
  banc();
  diagnostic();
  traces();
  if (echecs) { console.error("\n❌ [check-podometre] " + echecs + " contrôle(s) en échec."); process.exit(1); }
  console.log("\n🎉 [check-podometre] comptage des pas : banc au vert.");
}
