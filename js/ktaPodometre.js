/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// ktaPodometre.js — comptage des pas à partir de l'accéléromètre : calcul PUR (ni DOM, ni horloge, ni réglage lu
// ailleurs). Chargé par index.html (tracking.js, podoAssistant.js) et par Node (scripts/check-podometre.js).
// Expose : KtaPodometre = { creerAncien, rejouer, traceVersEchantillons, TRACE }.
//   creerAncien({ seuil, delaiMs }) → détecteur à seuil fixe sur la norme AVEC gravité (le comptage par défaut).
//   Un détecteur : echantillon(tMs, ax, ay, az[, tMesureMs]) → nombre de pas à appliquer (0..n) · regler(reglages)
//   · etat() → compteurs de diagnostic · raz() (détection et compteurs) · razCompteurs().
// ⚠️ contrat : tous les temps sont en millisecondes, jamais en nombre d'échantillons (la fréquence du capteur varie).
// ⚠️ contrat : ax, ay, az = accelerationIncludingGravity en m/s² (~9,81 de norme au repos).
// 🩸 Le détecteur à seuil fixe décide sur l'horloge que l'appelant lui donne (tMs) ; `tMesureMs` (horodatage du
//   capteur) ne sert qu'aux compteurs : la fréquence mesurée ne change jamais un pas compté.
// Garde-fou : scripts/check-podometre.js · Doc : docs/architecture/tracking.md (Détection des pas).
"use strict";

(function (racine) {
  // Format des traces de capteurs (enregistreur de podoAssistant.js, rejeu de scripts/check-podometre.js) :
  // accélérations en centièmes de m/s², rotations en dixièmes de °/s, écart de temps en ms depuis l'échantillon
  // précédent. Une trace ne porte ni position ni identifiant de plan.
  const TRACE = Object.freeze({ version: 1, parMs2: 100, parDegS: 10, dureeMaxMs: 30 * 60 * 1000 });

  // Moyenne glissante de l'écart entre deux échantillons, bornée : un onglet figé ne fausse pas la fréquence.
  function _suiviFrequence() {
    let dernier = null, dtMoyen = 0;
    return {
      voir: function (tMs) {
        if (dernier !== null) {
          const dt = Math.min(1000, Math.max(1, tMs - dernier));
          dtMoyen = dtMoyen ? dtMoyen + (dt - dtMoyen) * 0.05 : dt;
        }
        dernier = tMs;
      },
      hz: function () { return dtMoyen ? 1000 / dtMoyen : 0; },
      raz: function () { dernier = null; dtMoyen = 0; }
    };
  }

  // Cadence (pas par seconde) sur les quatre derniers intervalles ; 0 tant qu'il n'y a pas deux pas, ou après 3 s
  // sans pas.
  function _suiviCadence() {
    let temps = [];
    return {
      pas: function (tMs) { temps.push(tMs); if (temps.length > 5) temps.shift(); },
      valeur: function (tMs) {
        if (temps.length < 2 || tMs - temps[temps.length - 1] > 3000) return 0;
        const duree = temps[temps.length - 1] - temps[0];
        return duree > 0 ? (temps.length - 1) * 1000 / duree : 0;
      },
      raz: function () { temps = []; }
    };
  }

  // ── Comptage à seuil fixe ──────────────────────
  // Un pas dès qu'un échantillon dépasse `seuil` (norme arrondie au dixième, gravité comprise) et que le dernier pas
  // date de plus de `delaiMs`.
  function creerAncien(reglages) {
    let seuil = Number(reglages && reglages.seuil), delaiMs = Number(reglages && reglages.delaiMs);
    let dernierPas = 0;
    const freq = _suiviFrequence(), cadence = _suiviCadence();
    let c, auDessus = false, repos = 0, norme = 0, tVu = 0;
    function razCompteurs() {
      c = { echantillons: 0, candidats: 0, pas: 0, rejets: { delai: 0 }, normeMax: 0 };
      freq.raz(); cadence.raz();
    }
    razCompteurs();

    function echantillon(tMs, ax, ay, az, tMesureMs) {
      norme = Math.round(Math.sqrt(ax * ax + ay * ay + az * az) * 10) / 10;
      const tMesure = Number.isFinite(tMesureMs) ? tMesureMs : tMs;
      freq.voir(tMesure);
      tVu = tMesure;
      c.echantillons++;
      repos = repos ? repos + (norme - repos) * 0.02 : norme;
      if (norme > c.normeMax) c.normeMax = norme;
      const dessus = norme > seuil;
      if (dessus && !auDessus) c.candidats++;
      auDessus = dessus;
      if (!dessus) return 0;
      if (!((tMs - dernierPas) > delaiMs)) { c.rejets.delai++; return 0; }
      dernierPas = tMs;
      c.pas++;
      cadence.pas(tMesure);
      return 1;
    }

    return {
      echantillon: echantillon,
      regler: function (r) {
        if (r && Number.isFinite(Number(r.seuil))) seuil = Number(r.seuil);
        if (r && Number.isFinite(Number(r.delaiMs))) delaiMs = Number(r.delaiMs);
      },
      etat: function () {
        return { algo: "ancien", hz: freq.hz(), cadence: cadence.valeur(tVu), seuil: seuil, delaiMs: delaiMs,
                 repos: repos, norme: norme, normeMax: c.normeMax, enMarche: cadence.valeur(tVu) > 0,
                 echantillons: c.echantillons, candidats: c.candidats, pas: c.pas,
                 rejets: { delai: c.rejets.delai } };
      },
      raz: function () { dernierPas = 0; auDessus = false; repos = 0; razCompteurs(); },
      razCompteurs: razCompteurs
    };
  }

  // ── Traces ──────────────────────
  // Trace enregistrée → [{ t, ax, ay, az }] (t en ms depuis le début, accélérations en m/s²). Rend [] si la trace
  // n'est pas lisible.
  function traceVersEchantillons(trace) {
    if (!trace || !Array.isArray(trace.ech)) return [];
    const out = [];
    let t = 0;
    for (let i = 0; i < trace.ech.length; i++) {
      const e = trace.ech[i];
      if (!Array.isArray(e) || e.length < 4) continue;
      t += Number(e[0]) || 0;
      out.push({ t: t, ax: e[1] / TRACE.parMs2, ay: e[2] / TRACE.parMs2, az: e[3] / TRACE.parMs2 });
    }
    return out;
  }

  // Passe des échantillons [{ t, ax, ay, az[, tRecu] }] dans un détecteur → instants (ms) des pas rendus. `t` est
  // l'horodatage du capteur, `tRecu` (facultatif) l'heure de réception quand elle diffère (événements en rafale).
  // Un détecteur qui rend plusieurs pas d'un coup (rattrapage) les date tous de l'échantillon qui les rend.
  function rejouer(detecteur, echantillons) {
    const pas = [];
    for (let i = 0; i < echantillons.length; i++) {
      const e = echantillons[i];
      const n = detecteur.echantillon(e.tRecu === undefined ? e.t : e.tRecu, e.ax, e.ay, e.az, e.t);
      for (let k = 0; k < n; k++) pas.push(e.t);
    }
    return pas;
  }

  const api = { creerAncien: creerAncien, rejouer: rejouer, traceVersEchantillons: traceVersEchantillons,
                TRACE: TRACE };
  racine.KtaPodometre = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : typeof self !== "undefined" ? self : globalThis);
