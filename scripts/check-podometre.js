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
//   3. le comptage par pics, au cran d'usine et sans toucher au réglage : marche à ± 5 % quels que soient
//      l'allure et le portage, au plus 1 faux pas à l'arrêt (secousses, manipulations, balancement), premier pas
//      rendu au troisième avec les deux précédents, insensible au biais du capteur, à sa fréquence et aux rafales ;
//      ses limites connues (marche très douce : cran plus sensible ; pas lent à deux bosses fortes : allure Lente)
//      sont écrites et tenues ;
//   4. les crans nommés : valeurs, rattachement d'un réglage enregistré, « Personnalisé » au-delà de la tolérance ;
//   5. avancer le long de la galerie : pas entier jusqu'à 60° d'écart entre le cap et le tracé (une projection en
//      perd 13 % à 30°), les deux sens, reste du pas dans le cap passé le bout, rien au-delà de 60° ;
//   6. calibrage : une marche de 20 pas rejouée à chaque cran donne le plus petit changement qui compte juste (ou
//      dit qu'aucun ne le fait), la cadence de la marche ; mètres par pas d'un trajet connu, refusés s'il est trop
//      court ou invraisemblable ; longueur du pas selon la cadence, bornée ;
//   7. longueur de pas apprise des trajets : observation refusée si trop courte ou atypique, médiane pondérée
//      qui résiste à une mesure aberrante, proposition seulement avec 5 mesures sur 2 sorties et plus de 5 %
//      d'écart, bornée (0,35 à 1,1 m, ± 30 % du réglage), pas refaite après un refus tant qu'elle ne bouge pas,
//      plan qui s'écarte seul des autres écarté et signalé (échelle), deux plans en désaccord = rien de proposé,
//      20 observations au plus, sans position ni nom de plan ;
//   8. les compteurs de diagnostic (fréquence, cadence, candidats, rejets) disent vrai ;
//   9. le format des traces de capteurs se relit.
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
  { id: "deux-bosses", nom: "Pas lent à deux bosses fortes (1,0 pas/s, ±2,5)", graine: 22,
    phases: [{ duree: 60, f: 1.0, A: 2.5, h: 0.9 }] },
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
// Comptage par pics réglé par les crans (ids de CRANS_SENSIBILITE et CRANS_ALLURE).
function detecteurPics(sensibilite, allure) {
  const s = P.CRANS_SENSIBILITE.find(function (c) { return c.id === (sensibilite || "sensible"); });
  const a = P.CRANS_ALLURE.find(function (c) { return c.id === (allure || "normale"); });
  return P.creer(P.reglagesPics(s.ancien, a.ancien));
}
function compterPics(ech, sensibilite, allure) { return P.rejouer(detecteurPics(sensibilite, allure), ech); }

// Relevé de référence du comptage à seuil fixe, réglages d'usine (13 / 400 ms) puis seuil abaissé (11 / 400 ms).
const REFERENCE = {
  "normale": [88, 108], "soutenue": [126, 126], "main": [0, 102], "poche": [108, 108], "lente": [0, 72],
  "courbe": [0, 61], "escalier": [42, 44], "alterne": [61, 72], "forte-douce": [40, 66],
  "deux-bosses": [60, 120], "capteur-30hz": [74, 108], "rafales": [95, 108], "immobile": [0, 0], "biais": [0, 0], "secoue": [40, 40],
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
    lignes.push({ cas: cas, vrais: s.pas, a13: a13.length, a11: a11.length,
      pics: compterPics(ech).length, picsTres: compterPics(ech, "tres").length });
  });
  t("comptage à seuil fixe : mêmes pas, aux mêmes instants, que la boucle d'origine (" + CAS.length +
    " cas × 3 réglages)", identique);

  console.log("\n  Seuil fixe : usine (13 / 400 ms) et seuil abaissé (11 / 400 ms). Pics : crans Sensible (usine) et");
  console.log("  Très sensible, allure Normale.");
  console.log("  Cas fabriqué                                         vrais  fixe 13  fixe 11     pics  pics très");
  lignes.forEach(function (l) {
    console.log("  " + (l.cas.nom + " ".repeat(52)).slice(0, 52) + String(l.vrais).padStart(6) +
      String(l.a13).padStart(9) + String(l.a11).padStart(9) + String(l.pics).padStart(9) +
      String(l.picsTres).padStart(11));
  });
  const marche = lignes.filter(function (l) { return !l.cas.arret; });
  const somme = function (liste, f) { return liste.reduce(function (s, l) { return s + f(l); }, 0); };
  const vrais = somme(marche, function (l) { return l.vrais; });
  const pct = function (cle) {
    return Math.round(somme(marche, function (l) { return Math.abs(l[cle] - l.vrais); }) / vrais * 1000) / 10;
  };
  const faux = function (cle) { return somme(lignes.filter(function (l) { return l.cas.arret; }), function (l) { return l[cle]; }); };
  console.log("  Marche, écart absolu cumulé : fixe 13 = " + pct("a13") + " % · fixe 11 = " + pct("a11") + " % · pics = " +
    pct("pics") + " % · pics très = " + pct("picsTres") + " %");
  console.log("  Arrêt, faux pas cumulés     : fixe 13 = " + faux("a13") + " · fixe 11 = " + faux("a11") + " · pics = " +
    faux("pics") + " · pics très = " + faux("picsTres"));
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

  // ── Comptage par pics ──
  const LIMITES = { "courbe": true, "deux-bosses": true };
  const horsTol = lignes.filter(function (l) {
    if (l.cas.arret) return l.pics > 1;
    return !LIMITES[l.cas.id] && Math.abs(l.pics - l.vrais) > 0.05 * l.vrais;
  }).map(function (l) { return l.cas.id + " : " + l.pics + " pour " + l.vrais; });
  t("pics, cran d'usine, sans toucher au réglage : marche à ± 5 %, au plus 1 faux pas à l'arrêt", horsTol.length === 0,
    horsTol);
  t("pics : aucun pas pour un téléphone secoué, manipulé ou balancé (le seuil fixe en compte " +
    (par.secoue.a13 + par.manipule.a13 + par.balance.a11) + ")",
    par.secoue.pics === 0 && par.manipule.pics === 0 && par.balance.pics === 0);
  t("pics : le même cran compte la marche en main, lente et soutenue (le seuil fixe d'usine en manque " +
    (par.main.vrais + par.lente.vrais) + ")",
    Math.abs(par.main.pics - par.main.vrais) <= 3 && Math.abs(par.lente.pics - par.lente.vrais) <= 4 &&
    Math.abs(par.soutenue.pics - par.soutenue.vrais) <= 3);
  t("limite connue : marche très douce (courbé) sous le plancher d'usine, comptée au cran Très sensible",
    par.courbe.pics <= 3 && Math.abs(par.courbe.picsTres - par.courbe.vrais) <= 3, par.courbe);
  t("pics, cran Très sensible : au plus 3 faux pas sur 20 petits à-coups", par.gestes.picsTres <= 3, par.gestes.picsTres);
  const bosses = decaler(fabriquer(CAS.find(function (c) { return c.id === "deux-bosses"; })).ech);
  const nNormale = compterPics(bosses, "sensible", "normale").length, nLente = compterPics(bosses, "sensible", "lente").length;
  t("limite connue : pas lent à deux bosses fortes compté en trop à l'allure Normale (" + nNormale +
    " pour 60), juste à l'allure Lente (" + nLente + ")", nNormale > 66 && Math.abs(nLente - 60) <= 3);
}

function comportementPics() {
  // Démarrage : rien pendant deux pas, trois pas rendus d'un coup au troisième.
  const s = fabriquer({ graine: 61, bruit: 0.1, phases: [{ duree: 3 }, { duree: 10, f: 1.8, A: 3.5 }] });
  const d = detecteurPics(), ech = decaler(s.ech), rendus = [];
  ech.forEach(function (e) { const n = d.echantillon(e.t, e.ax, e.ay, e.az, e.t); if (n) rendus.push([e.t - ech[0].t, n]); });
  t("pics : premier rendu = 3 pas d'un coup (les deux premiers rattrapés), puis un par un",
    rendus.length > 3 && rendus[0][1] === 3 && rendus.slice(1).every(function (r) { return r[1] === 1; }), rendus.slice(0, 4));
  t("pics : ce premier rendu arrive moins de 2 s après le début de la marche", rendus[0][0] - 3000 < 2000, rendus[0]);
  t("pics : en marche, un pas est rendu moins de 250 ms après son sommet", (function () {
    const ecarts = [];
    for (let i = 2; i < rendus.length; i++) ecarts.push(rendus[i][0] - rendus[i - 1][0]);
    return ecarts.every(function (x) { return Math.abs(x - 1000 / 1.8) < 120; });
  })());
  // Un pas isolé, puis deux : jamais comptés.
  const iso = fabriquer({ graine: 62, bruit: 0.1, phases: [{ duree: 3 }, { duree: 0.56, f: 1.8, A: 3.5 }, { duree: 4 },
    { duree: 1.12, f: 1.8, A: 3.5 }, { duree: 4 }] });
  const dIso = detecteurPics();
  t("pics : un pas isolé ou deux pas ne sont pas comptés (écartés : " + P.rejouer(dIso, decaler(iso.ech)).length + " pas)",
    dIso.etat().pas === 0 && dIso.etat().rejets.isole >= 2, dIso.etat().rejets);
  // Biais du capteur : la marche en main compte pareil quel que soit le repos lu.
  const comptes = [9.6, 9.81, 10.1].map(function (repos) {
    return compterPics(decaler(fabriquer({ graine: 13, repos: repos, phases: [{ duree: 60, f: 1.7, A: 2.4 }] }).ech)).length;
  });
  t("pics : insensible au biais du capteur (repos lu à 9,6 / 9,81 / 10,1 : " + comptes.join(" / ") + " pas)",
    Math.max.apply(null, comptes) - Math.min.apply(null, comptes) <= 1);
  const fixe = [9.6, 10.1].map(function (repos) {
    return compterAncien(decaler(fabriquer({ graine: 13, repos: repos, phases: [{ duree: 60, f: 1.7, A: 2.4 }] }).ech), 12, 400).length;
  });
  t("… alors que le seuil fixe en dépend (seuil 12 : " + fixe.join(" contre ") + " pas)", Math.abs(fixe[0] - fixe[1]) > 20);
  // Orientation : téléphone à plat, debout ou de biais.
  const orient = [0, 1, 2].map(function (k) {
    const e = fabriquer({ graine: 11, phases: [{ duree: 30, f: 1.8, A: 3.5 }] }).ech.map(function (x) {
      return k === 0 ? x : k === 1 ? { t: x.t, ax: x.az, ay: x.ax, az: x.ay } : { t: x.t, ax: -x.ay, ay: x.az, az: -x.ax };
    });
    return compterPics(decaler(e)).length;
  });
  t("pics : indépendant de l'orientation du téléphone (" + orient.join(" / ") + " pas)", orient[0] === orient[1] && orient[1] === orient[2]);
  // Horodatage du capteur : les rafales ne changent rien.
  const cas = CAS.find(function (c) { return c.id === "rafales"; });
  const avec = fabriquer(cas), sans = fabriquer(Object.assign({}, cas, { rafaleMs: 0 }));
  t("pics : décide sur l'horodatage du capteur, les événements en rafale ne changent rien",
    compterPics(decaler(avec.ech)).join() === compterPics(decaler(sans.ech)).join());
  // Compteurs.
  const dn = detecteurPics();
  P.rejouer(dn, decaler(fabriquer(CAS[1]).ech));
  const e = dn.etat();
  t("pics, compteurs : fréquence, cadence, seuil adapté au-dessus du plancher (marche soutenue), marche en cours",
    e.algo === "pics" && Math.abs(e.hz - 60) < 1 && Math.abs(e.cadence - 2.1) < 0.2 && e.seuil > e.plancher &&
    e.seuil <= P.PICS.seuilMax && e.enMarche === true && e.pas === 126, e);
  const dsec = detecteurPics();
  P.rejouer(dsec, decaler(fabriquer(CAS.find(function (c) { return c.id === "secoue"; })).ech));
  t("pics, compteurs : les secousses sont comptées comme écartées", dsec.etat().rejets.secousse > 20 && dsec.etat().pas === 0);
  dn.raz();
  t("pics : remise à zéro complète", dn.etat().pas === 0 && dn.etat().enMarche === false && dn.etat().seuil === dn.etat().plancher);
}

function crans() {
  const S = P.CRANS_SENSIBILITE, A = P.CRANS_ALLURE;
  t("crans : 5 sensibilités et 3 allures, du plus sensible au moins sensible",
    S.map(function (c) { return c.id; }).join() === "ultra,tres,sensible,peu,pas" &&
    A.map(function (c) { return c.id; }).join() === "lente,normale,rapide");
  t("crans : le cran d'usine vaut les réglages d'usine du seuil fixe (13 et 400 ms)",
    S[2].ancien === 13 && A[1].ancien === 400);
  t("crans : valeurs du seuil fixe dans les bornes de saisie (10 à 30, 300 à 3000 ms)",
    S.every(function (c) { return c.ancien >= 10 && c.ancien <= 30; }) &&
    A.every(function (c) { return c.ancien >= 300 && c.ancien <= 3000; }));
  t("crans : plus sensible = seuil et plancher plus bas",
    S.every(function (c, i) { return i === 0 || (c.ancien > S[i - 1].ancien && c.plancher > S[i - 1].plancher); }));
  t("un réglage enregistré sur un cran, ou tout près, porte son nom",
    P.cranSensibilite(13) === "sensible" && P.cranSensibilite(12.1) === "tres" && P.cranSensibilite(16) === "pas" &&
    P.cranAllure(400) === "normale" && P.cranAllure(620) === "lente" && P.cranAllure(300) === "rapide");
  t("un réglage loin de tout cran est « Personnalisé »",
    P.cranSensibilite(12.5) === null && P.cranSensibilite(20) === null && P.cranSensibilite(10.5) === null &&
    P.cranAllure(500) === null && P.cranAllure(1500) === null);
  const r = P.reglagesPics(13, 400);
  t("réglages des pics au cran d'usine : plancher 1,3 m/s², pas espacés de 330 à 1500 ms",
    r.plancher === 1.3 && r.intervalleMinMs === 330 && r.intervalleMaxMs === 1500, r);
  t("réglages des pics pour un réglage « Personnalisé » : entre les crans voisins, bornés aux extrêmes",
    P.reglagesPics(12.5, 500).plancher > 0.9 && P.reglagesPics(12.5, 500).plancher < 1.3 &&
    P.reglagesPics(12.5, 500).intervalleMinMs > 330 && P.reglagesPics(12.5, 500).intervalleMinMs < 450 &&
    P.reglagesPics(30, 3000).plancher <= 6 && P.reglagesPics(10, 300).plancher >= 0.3 &&
    P.reglagesPics(30, 3000).intervalleMinMs <= 1200);
  t("réglages illisibles : ceux d'usine", P.reglagesPics(undefined, "x").plancher === 1.3);
}

function galerie() {
  const a = { x: 0, y: 0 }, b = { x: 1000, y: 0 };   // galerie vers la droite du plan (cap 90)
  const pres = function (v, w) { return Math.abs(v - w) < 1e-6; };
  const pas = function (pos, cap, d) { return P.pasLeLongDe(pos, a, b, cap, d === undefined ? 10 : d); };
  t("galerie : cap dans l'axe, le pas avance de sa longueur", pres(pas({ x: 100, y: 0 }, 90).x, 110));
  const ecarts = [10, 20, 30, 45, 59].map(function (e) { return pas({ x: 100, y: 0 }, 90 + e).x; });
  t("galerie : pas ENTIER à 10, 20, 30, 45 et 59° d'écart (" + ecarts.join(" / ") + ")",
    ecarts.every(function (x) { return pres(x, 110); }));
  // Référence : la projection du pas dans le cap, comme le calage seul.
  const projete = [10, 20, 30, 45].map(function (e) { return Math.round(1000 * Math.cos(e * Math.PI / 180)) / 10; });
  t("… là où la projection n'en garde que " + projete.join(" / ") + " % (13 % perdus à 30°)",
    projete[2] === 86.6 && projete[3] === 70.7);
  t("galerie : à 60° d'écart et au-delà (virage, traversée), la règle ne s'applique pas",
    pas({ x: 100, y: 0 }, 150) === null && pas({ x: 100, y: 0 }, 180) === null && pas({ x: 100, y: 0 }, 0) === null &&
    P.ECART_GALERIE_MAX_DEG === 60);
  t("galerie : dans l'autre sens aussi (cap 270 et 300)",
    pres(pas({ x: 100, y: 0 }, 270).x, 90) && pres(pas({ x: 100, y: 0 }, 300).x, 90));
  const cote = pas({ x: 100, y: 3 }, 100);
  t("galerie : une position à côté de l'axe est ramenée dessus", pres(cote.x, 110) && pres(cote.y, 0) && cote.dehors === false);
  const bout = pas({ x: 995, y: 0 }, 120);
  t("galerie : passé le bout, le reste du pas part dans le cap (5 px sur 10)",
    bout.dehors === true && pres(bout.x, 1000 + 5 * Math.sin(120 * Math.PI / 180)) &&
    pres(bout.y, -5 * Math.cos(120 * Math.PI / 180)), bout);
  const debut = pas({ x: 4, y: 0 }, 270);
  t("galerie : pareil au début du segment", debut.dehors === true && pres(debut.x, -6) && pres(debut.y, 0), debut);
  let pos = { x: 0, y: 0 };
  for (let i = 0; i < 100; i++) { const r = pas(pos, 120, 7); pos = { x: r.x, y: r.y }; }
  t("galerie : 100 pas à 30° d'écart = 100 longueurs de pas (700 px, contre 606 projetés)", pres(pos.x, 700) && pres(pos.y, 0), pos);
  const oblique = P.pasLeLongDe({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 300, y: -400 }, 20, 50);
  t("galerie oblique : le pas suit le segment", pres(oblique.x, 30) && pres(oblique.y, -40), oblique);
  t("galerie : segment nul, cap illisible ou pas nul → rien",
    P.pasLeLongDe({ x: 0, y: 0 }, a, a, 90, 10) === null && pas({ x: 0, y: 0 }, NaN) === null && pas({ x: 0, y: 0 }, 90, 0) === null);
}

// Marche de `n` pas entre deux arrêts de 2 s (le geste « marche 20 pas »).
function marcheDe(n, f, A, h) {
  return decaler(fabriquer({ graine: 71, phases: [{ duree: 2 }, { duree: n / f, f: f, A: A, h: h }, { duree: 2 }] }).ech);
}

function calibrage() {
  const conseil = function (f, A, h, pics, seuil, delai) {
    return P.conseillerCrans(marcheDe(20, f, A, h), 20, { pics: pics, seuil: seuil || 13, delaiMs: delai || 400 });
  };
  const n1 = conseil(1.8, 3.5, 0.35, false);
  t("calibrage, seuil fixe, marche normale : " + n1.actuel + " pas comptés pour 20 → conseille « tres » (le cran le plus proche qui compte juste)",
    n1.actuel < 20 && n1.conseil.sens === "tres" && n1.conseil.allure === "normale" && n1.conseil.n === 20 && n1.fiable, n1.conseil);
  const n2 = conseil(1.7, 2.4, 0.35, false);
  t("calibrage, seuil fixe, téléphone en main : 0 compté → conseille « ultra »", n2.actuel === 0 && n2.conseil.sens === "ultra" && n2.fiable, n2.conseil);
  const n3 = conseil(1.8, 3.5, 0.35, true);
  t("calibrage, pics, marche normale : le réglage en service compte juste, il est gardé",
    n3.actuel === 20 && n3.conseil.sens === "sensible" && n3.conseil.seuil === 13 && n3.conseil.delaiMs === 400 && n3.fiable, n3.conseil);
  const n4 = conseil(1.0, 1.2, 0.5, true);
  t("calibrage, pics, marche très douce : 0 compté → conseille « tres »", n4.actuel === 0 && n4.conseil.sens === "tres" && n4.conseil.n === 20, n4.conseil);
  const n5 = conseil(1.0, 1.2, 0.5, false);
  t("calibrage, seuil fixe, marche très douce : aucun cran ne compte juste, c'est dit (au mieux " + n5.conseil.n + " pour 20)",
    n5.fiable === false && n5.conseil.n < 18, n5.conseil);
  const n6 = conseil(1.8, 3.5, 0.35, false, 16, 400);
  t("calibrage depuis « pas du tout sensible » : remonte au premier cran qui compte juste",
    n6.actuel === 0 && n6.conseil.n === 20 && n6.conseil.sens === "tres", n6.conseil);
  t("calibrage : cadence de la marche mesurée (1,8 et 1,0 pas/s : " + n3.cadence.toFixed(2) + " et " + n4.cadence.toFixed(2) + ")",
    Math.abs(n3.cadence - 1.8) < 0.1 && Math.abs(n4.cadence - 1.0) < 0.1 && Math.abs(n1.cadence - 1.8) < 0.1);
  t("calibrage : la grille donne le compte de chaque cran essayé", n3.grille.length >= 5 &&
    n3.grille.every(function (g) { return typeof g.sens === "string" && Number.isInteger(g.n); }));
  t("calibrage : nombre de pas hors bornes ou marche vide → pas de conseil",
    P.conseillerCrans(marcheDe(20, 1.8, 3.5), 5, {}).conseil === null && P.conseillerCrans([], 20, {}).conseil === null &&
    P.conseillerCrans(marcheDe(20, 1.8, 3.5), 301, {}).conseil === null);

  const L = P.mesurerLongueur(82, 131);
  t("taille du pas : 82 m pour 131 pas = " + L.m.toFixed(3) + " m par pas", L.ok && Math.abs(L.m - 0.626) < 0.001 && L.raison === null);
  t("taille du pas : moins de 60 pas, moins de 50 m → refusé, avec la raison",
    P.mesurerLongueur(82, 59).raison === "pas" && P.mesurerLongueur(49, 80).raison === "distance" &&
    P.mesurerLongueur(82, 59).ok === false);
  t("taille du pas : résultat hors de 0,35 à 1,1 m → invraisemblable (échelle du plan ou points à revoir)",
    P.mesurerLongueur(200, 100).raison === "invraisemblable" && P.mesurerLongueur(60, 200).raison === "invraisemblable" &&
    P.mesurerLongueur(110, 100).ok === true && P.mesurerLongueur(60, 171).ok === true);
  t("taille du pas : valeurs illisibles → refusé", P.mesurerLongueur(NaN, 100).ok === false && P.mesurerLongueur(80, 0).ok === false);

  const C = P.CADENCE, lc = P.longueurSelonCadence;
  t("longueur selon la cadence : à la cadence de référence, la taille réglée", lc(0.7, 1.8, 1.8) === 0.7);
  t("longueur selon la cadence : plus vite = plus long, plus lent = plus court (2,1 pas/s : " + lc(0.7, 2.1, 1.8).toFixed(3) +
    " m, 1,2 pas/s : " + lc(0.7, 1.2, 1.8).toFixed(3) + " m)",
    Math.abs(lc(0.7, 2.1, 1.8) - 0.7 * (1 + 0.35 * 0.3 / 1.8)) < 1e-9 && lc(0.7, 1.2, 1.8) < 0.7 && lc(0.7, 1.2, 1.8) > 0.6);
  t("longueur selon la cadence : bornée (× " + C.min + " à × " + C.max + ")",
    Math.abs(lc(0.7, 30, 1.8) - 0.7 * C.max) < 1e-9 && lc(0.7, 0.01, 1.8) >= 0.7 * C.min);
  t("longueur selon la cadence : cadence inconnue → taille réglée ; référence illisible → 1,8",
    lc(0.7, 0, 1.8) === 0.7 && lc(0.7, 1.8, NaN) === 0.7 && lc(0.7, 1.8, 99) === 0.7);
}

function appris() {
  const A = P.APPRIS, H = 3600 * 1000, J = 24 * H;
  // Observation d'un trajet de `d` mètres à `m` mètres par pas, taille réglée 0,7 m.
  const o = function (t, plan, d, m) { return P.observation(d, Math.round(d / m), 0.7, t, plan).obs; };
  const ok = P.observation(82, 131, 0.7, 5, "abc");
  t("observation : 82 m pour 131 pas → 0,626 m par pas, gardée avec sa date et l'empreinte du plan",
    ok.ok && ok.obs.m === 0.626 && ok.obs.d === 82 && ok.obs.pas === 131 && ok.obs.t === 5 && ok.obs.plan === "abc" &&
    Object.keys(ok.obs).sort().join() === "d,m,pas,plan,t", ok.obs);
  t("observation refusée : moins de 40 m, moins de 50 pas, ou rapport au réglage hors de 0,6 à 1,6",
    P.observation(39, 80, 0.7).raison === "distance" && P.observation(60, 49, 0.7).raison === "pas" &&
    P.observation(100, 80, 0.7).raison === "atypique" && P.observation(40, 100, 0.7).raison === "atypique" &&
    P.observation(100, 80, 0.7).obs === null);
  t("médiane pondérée : valeur du milieu, tirée par les poids, insensible à une valeur aberrante",
    P.medianePonderee([0.9, 0.5, 0.6], [1, 1, 1]) === 0.6 && P.medianePonderee([0.5, 0.6, 0.9], [1, 1, 5]) === 0.9 &&
    P.medianePonderee([0.58, 0.59, 0.57, 0.58, 1.05], [80, 90, 70, 100, 200]) === 0.59 && isNaN(P.medianePonderee([], [])));

  const base = [o(0, "a", 80, 0.58), o(H, "a", 120, 0.585), o(J, "a", 60, 0.577), o(J + H, "a", 150, 0.588), o(2 * J, "a", 90, 0.577)];
  const e4 = P.estimer(base.slice(0, 4), 0.7, "a");
  t("moins de 5 mesures : rien de proposé (« peu »)", e4.proposer === false && e4.raison === "peu" && e4.n === 4, e4);
  const memeSortie = [0, 1, 2, 3, 4, 5].map(function (i) { return o(i * 600000, "a", 80, 0.58); });
  const e1 = P.estimer(memeSortie, 0.7, "a");
  t("6 mesures d'une seule sortie : rien de proposé (« sorties »)", e1.proposer === false && e1.raison === "sorties" && e1.sorties === 1, e1);
  const e5 = P.estimer(base, 0.7, "a");
  t("5 mesures sur 3 sorties autour de 0,58 m, réglage 0,70 m : proposition de " + e5.m + " m",
    e5.proposer === true && e5.raison === null && e5.m === 0.59 && e5.sorties === 3 && Math.abs(e5.k - 0.84) < 0.01 && !e5.bornee, e5);
  const avecAberrante = base.concat([o(3 * J, "a", 200, 1.05)]);
  t("une mesure aberrante (1,05 m sur 200 m) ne déplace pas la proposition", P.estimer(avecAberrante, 0.7, "a").m === 0.59,
    P.estimer(avecAberrante, 0.7, "a"));
  const proche = base.map(function (x, i) { return o(x.t, "a", x.d, 0.71 + i * 0.002); });
  t("mesures à moins de 5 % du réglage : rien de proposé (« proche »)", P.estimer(proche, 0.7, "a").raison === "proche");
  const court = base.map(function (x) { return o(x.t, "a", x.d, 0.44); });
  const eb = P.estimer(court, 0.7, "a");
  t("proposition bornée à 30 % du réglage (0,44 m mesurés, 0,70 réglé → " + eb.m + " m)", eb.m === 0.49 && eb.bornee === true && eb.proposer, eb);
  const long = [0, 1, 2, 3, 4].map(function (i) { return P.observation(160, 100, 1.4, i * J, "a").obs; });
  t("proposition jamais au-dessus de 1,1 m ni sous 0,35 m", P.estimer(long, 1.4, "a").m === 1.1 &&
    P.estimer(base.map(function (x) { return P.observation(60, 200, 0.4, x.t, "a").obs; }), 0.4, "a").m === 0.35);
  const refus = P.estimer(base, 0.7, "a", { m: 0.59 });
  t("proposition refusée : pas refaite tant qu'elle ne bouge pas (« refusee »)", refus.proposer === false && refus.raison === "refusee" && refus.m === 0.59);
  const bouge = base.map(function (x) { return o(x.t, "a", x.d, 0.63); });
  t("… refaite si les mesures donnent autre chose (0,63 m après un refus à 0,59)", P.estimer(bouge, 0.7, "a", { m: 0.59 }).proposer === true);

  // Plans : a et b d'accord, c 20 % au-dessus (échelle fausse).
  const troisPlans = [o(0, "a", 80, 0.58), o(H, "a", 100, 0.585), o(2 * H, "a", 90, 0.575),
    o(J, "b", 80, 0.59), o(J + H, "b", 120, 0.58), o(J + 2 * H, "b", 70, 0.585),
    o(2 * J, "c", 90, 0.70), o(2 * J + H, "c", 110, 0.705), o(2 * J + 2 * H, "c", 80, 0.695), o(2 * J + 3 * H, "c", 150, 0.70)];
  const ea = P.estimer(troisPlans, 0.7, "a"), ec = P.estimer(troisPlans, 0.7, "c");
  t("plan dont les mesures s'écartent seules de plus de 10 % : écarté de l'estimation (" + ea.m + " m d'après les deux autres)",
    ea.plansEcartes.join() === "c" && ea.n === 6 && ea.total === 10 && ea.m === 0.58 && ea.proposer === true && ea.planCourantEcarte === false, ea);
  t("… et signalé quand c'est le plan ouvert (échelle du plan en doute, pas la longueur de pas)", ec.planCourantEcarte === true, ec);
  const deuxPlans = troisPlans.filter(function (x) { return x.plan !== "b"; });
  const e2 = P.estimer(deuxPlans, 0.7, "a");
  t("deux plans en désaccord : impossible de dire lequel, rien n'est proposé (« plans »)",
    e2.ambigu === true && e2.proposer === false && e2.raison === "plans" && e2.plansEcartes.length === 0, e2);
  const petit = base.concat([o(3 * J, "z", 90, 0.70), o(3 * J + H, "z", 90, 0.70)]);
  t("un plan de moins de 3 mesures n'est pas jugé", P.estimer(petit, 0.7, "a").plansEcartes.length === 0 && !P.estimer(petit, 0.7, "a").ambigu);
  const deuxAccord = base.concat([o(3 * J, "b", 90, 0.58), o(3 * J + H, "b", 90, 0.59), o(3 * J + 2 * H, "b", 90, 0.585)]);
  t("deux plans d'accord : proposition normale", P.estimer(deuxAccord, 0.7, "b").proposer === true && !P.estimer(deuxAccord, 0.7, "b").ambigu);

  const beaucoup = [];
  for (let i = 0; i < 27; i++) beaucoup.push(o(i * J, "a", 80, 0.58));
  const valides = P.observationsValides(beaucoup.concat([null, { t: 1 }, { t: 2, d: -1, pas: 3, m: 1, plan: "a" }, "x"]));
  t("stockage : " + A.obsMax + " observations au plus (les plus récentes), les mal formées jetées",
    valides.length === A.obsMax && valides[0].t === 7 * J && valides[valides.length - 1].t === 26 * J &&
    P.observationsValides(null).length === 0 && P.estimer(null, 0.7, "a").n === 0 && P.estimer([], 0.7).raison === "peu");
  const h = P.empreintePlan("mon-plan-de-test");
  t("empreinte de plan : 8 caractères hexadécimaux, stable, différente d'un plan à l'autre, sans le nom",
    h.length === 8 && !/[^0-9a-f]/.test(h) && h === P.empreintePlan("mon-plan-de-test") && h !== P.empreintePlan("mon-plan-de-test2") &&
    h.indexOf("plan") < 0 && P.empreintePlan(null).length === 8, h);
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
  console.log("  fichier                              portage  allure     réels   fixe   écart     pics   écart");
  let somme = 0, sommeAbs = 0, sommePics = 0;
  fichiers.forEach(function (nom) {
    let trace = null;
    try { trace = JSON.parse(fs.readFileSync(path.join(dossier, nom), "utf8")); } catch (e) { trace = null; }
    const ech = decaler(P.traceVersEchantillons(trace));
    if (!ech.length) { console.log("  " + nom + " : illisible"); return; }
    const reels = Number(trace.pasReels) || 0;
    const r = (trace.reglages || {});
    const n = compterAncien(ech, Number(r.seuil) || 13, Number(r.delaiMs) || 400).length;
    const seuil = Number(r.seuil) || 13, delai = Number(r.delaiMs) || 400;
    const np = P.rejouer(P.creer(P.reglagesPics(seuil, delai)), ech).length;
    const ecart = function (x) { return (reels ? Math.round((x - reels) / reels * 1000) / 10 + " %" : "faux pas").padStart(8); };
    console.log("  " + (nom + " ".repeat(37)).slice(0, 37) + (String(trace.portage || "?") + "        ").slice(0, 9) +
      (String(trace.allure || "?") + "          ").slice(0, 10) + String(reels).padStart(6) + String(n).padStart(7) +
      ecart(n) + String(np).padStart(9) + ecart(np));
    somme += reels; sommeAbs += Math.abs(n - reels); sommePics += Math.abs(np - reels);
  });
  if (somme) {
    console.log("\n  Écart absolu cumulé : seuil fixe " + Math.round(sommeAbs / somme * 1000) / 10 + " % · pics " +
      Math.round(sommePics / somme * 1000) / 10 + " % des pas réels (réglages de chaque trace)");
  }
}

module.exports = { signaux: { CAS: CAS, fabriquer: fabriquer, decaler: decaler, versTrace: versTrace } };

if (require.main === module) {
  if (process.argv[2]) { rejouerDossier(path.resolve(process.argv[2])); process.exit(0); }
  banc();
  comportementPics();
  crans();
  galerie();
  calibrage();
  appris();
  diagnostic();
  traces();
  if (echecs) { console.error("\n❌ [check-podometre] " + echecs + " contrôle(s) en échec."); process.exit(1); }
  console.log("\n🎉 [check-podometre] comptage des pas : banc au vert.");
}
