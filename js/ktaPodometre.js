/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// ktaPodometre.js — comptage des pas à partir de l'accéléromètre : calcul PUR (ni DOM, ni horloge, ni réglage lu
// ailleurs). Chargé par index.html (tracking.js, podoAssistant.js) et par Node (scripts/check-podometre.js).
// Expose : KtaPodometre = { creerAncien, creer, PICS, CRANS_SENSIBILITE, CRANS_ALLURE, cranSensibilite, cranAllure,
//   reglagesPics, conseillerCrans, CALIBRAGE, mesurerLongueur, longueurSelonCadence, CADENCE, pasLeLongDe, ECART_GALERIE_MAX_DEG,
//   APPRIS, empreintePlan, observation, observationsValides, medianePonderee, estimer, rejouer,
//   traceVersEchantillons, TRACE }.
//   creerAncien({ seuil, delaiMs }) → détecteur à seuil fixe sur la norme AVEC gravité (le comptage par défaut).
//   creer({ plancher, intervalleMinMs, intervalleMaxMs }) → détecteur par pics (section « Comptage par pics »).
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

  // ── Crans des réglages ──────────────────────
  // Sensibilité et allure se règlent en crans nommés. `ancien` = valeur du comptage à seuil fixe (norme avec
  // gravité, délai entre deux pas) : c'est elle qui est enregistrée sur l'appareil. Le comptage par pics en déduit
  // son plancher (m/s² au-dessus du repos, signal filtré) et sa fenêtre d'intervalles entre deux pas.
  const CRANS_SENSIBILITE = Object.freeze([
    Object.freeze({ id: "ultra",    ancien: 11.2, plancher: 0.6 }),
    Object.freeze({ id: "tres",     ancien: 12,   plancher: 0.9 }),
    Object.freeze({ id: "sensible", ancien: 13,   plancher: 1.3 }),
    Object.freeze({ id: "peu",      ancien: 14.5, plancher: 1.8 }),
    Object.freeze({ id: "pas",      ancien: 16,   plancher: 2.5 })
  ]);
  const CRANS_ALLURE = Object.freeze([
    Object.freeze({ id: "lente",   ancien: 600, intervalleMinMs: 450, intervalleMaxMs: 1700 }),
    Object.freeze({ id: "normale", ancien: 400, intervalleMinMs: 330, intervalleMaxMs: 1500 }),
    Object.freeze({ id: "rapide",  ancien: 300, intervalleMinMs: 250, intervalleMaxMs: 1250 })
  ]);
  // Écart toléré entre une valeur enregistrée et son cran ; au-delà, le réglage est « Personnalisé ».
  const TOLERANCE_CRAN = Object.freeze({ sensibilite: 0.25, allure: 30 });

  function _cran(crans, valeur, tolerance) {
    const v = Number(valeur);
    let mieux = null;
    crans.forEach(function (c) {
      const e = Math.abs(c.ancien - v);
      if (e <= tolerance && (!mieux || e < Math.abs(mieux.ancien - v))) mieux = c;
    });
    return mieux ? mieux.id : null;
  }
  // → id du cran, ou null (« Personnalisé »).
  function cranSensibilite(seuil) { return _cran(CRANS_SENSIBILITE, seuil, TOLERANCE_CRAN.sensibilite); }
  function cranAllure(delaiMs) { return _cran(CRANS_ALLURE, delaiMs, TOLERANCE_CRAN.allure); }

  // Valeur lue sur la ligne brisée qui passe par les crans (champ `cle`), prolongée aux deux bouts : un réglage
  // « Personnalisé » garde un sens pour le comptage par pics.
  function _entreCrans(crans, valeur, cle) {
    const tri = crans.slice().sort(function (a, b) { return a.ancien - b.ancien; });
    let i = 0;
    while (i < tri.length - 2 && valeur > tri[i + 1].ancien) i++;
    const a = tri[i], b = tri[i + 1];
    return a[cle] + (valeur - a.ancien) * (b[cle] - a[cle]) / (b.ancien - a.ancien);
  }
  const _borner = function (v, min, max) { return Math.min(max, Math.max(min, v)); };

  // Réglages du comptage par pics pour un seuil et un délai du comptage à seuil fixe.
  function reglagesPics(seuil, delaiMs) {
    const s = Number.isFinite(Number(seuil)) ? Number(seuil) : 13;
    const d = Number.isFinite(Number(delaiMs)) ? Number(delaiMs) : 400;
    return {
      plancher: _borner(_entreCrans(CRANS_SENSIBILITE, s, "plancher"), 0.3, 6),
      intervalleMinMs: _borner(_entreCrans(CRANS_ALLURE, d, "intervalleMinMs"), 200, 1200),
      intervalleMaxMs: _borner(_entreCrans(CRANS_ALLURE, d, "intervalleMaxMs"), 700, 4000)
    };
  }

  // ── Comptage par pics ──────────────────────
  // Norme des trois axes (indépendante de l'orientation du téléphone) moins sa moyenne lente (gravité et biais du
  // capteur), lissée par un passe-bas ; un pas candidat = une bosse qui passe au-dessus du seuil puis redescend
  // nettement. Le seuil suit la force des derniers pas, jamais sous le plancher réglé. Une marche n'est comptée
  // qu'au troisième pas d'une série régulière (les deux premiers sont alors rendus d'un coup) ; un choc isolé, des
  // bosses trop rapprochées (secousse) ou trop espacées ne font pas de pas.
  // 🩸 Bosses rapprochées et de force voisine = secousse : la série en cours est annulée. Sans cela, un téléphone
  // secoué à 4 Hz se lit comme une marche à 2 pas par seconde (un pic sur deux).
  const PICS = Object.freeze({
    tauReposMs: 1000,        // moyenne lente : gravité et biais
    coupureHz: 3,            // passe-bas : la marche vit sous 3 Hz
    partDuPic: 0.45,         // seuil = cette part de la force moyenne des derniers pas
    seuilMax: 4,             // plafond du seuil adaptatif (m/s²)
    relache: 0.3,            // la bosse se termine sous cette part du seuil
    oubliMs: 2500,           // sans candidat pendant ce temps, le seuil revient au plancher
    regularite: 0.45,        // écart toléré entre deux intervalles pour confirmer une marche
    confirmer: 3,            // pas d'une série régulière avant de compter
    chocMax: 12,             // au-dessus, ce n'est pas un pas (m/s²)
    partSecousse: 0.6,       // bosse rapprochée d'au moins cette part de la précédente = secousse
    dtMaxMs: 100             // écart borné entre deux échantillons (onglet figé)
  });

  function creer(reglages) {
    let plancher, intervalleMinMs, intervalleMaxMs;
    function regler(r) {
      if (!r) return;
      if (Number.isFinite(Number(r.plancher))) plancher = Number(r.plancher);
      if (Number.isFinite(Number(r.intervalleMinMs))) intervalleMinMs = Number(r.intervalleMinMs);
      if (Number.isFinite(Number(r.intervalleMaxMs))) intervalleMaxMs = Number(r.intervalleMaxMs);
    }
    regler(reglagesPics(13, 400));
    regler(reglages);

    const freq = _suiviFrequence(), cadence = _suiviCadence();
    let c, tPrec, repos, filtre, arme, pic, tPic, picMoyen, tCandidat, picCandidat, intervalle, serie, enMarche;
    function razCompteurs() {
      c = { echantillons: 0, candidats: 0, pas: 0, picMax: 0,
            rejets: { rapproche: 0, secousse: 0, choc: 0, isole: 0, irregulier: 0 } };
      freq.raz(); cadence.raz();
    }
    function raz() {
      tPrec = null; repos = 0; filtre = 0; arme = false; pic = 0; tPic = 0; picMoyen = 0;
      tCandidat = null; picCandidat = 0; intervalle = 0; serie = 0; enMarche = false;
      razCompteurs();
    }
    raz();

    function seuilCourant() { return _borner(PICS.partDuPic * picMoyen, plancher, Math.max(plancher, PICS.seuilMax)); }

    // Une bosse vient de se terminer (sommet à tc, force p) → nombre de pas à rendre.
    function candidat(tc, p) {
      c.candidats++;
      if (p > c.picMax) c.picMax = p;
      if (p > PICS.chocMax) { c.rejets.choc++; serie = 0; enMarche = false; tCandidat = tc; picCandidat = p; return 0; }
      const ecart = tCandidat === null ? Infinity : tc - tCandidat;
      if (ecart < intervalleMinMs) {
        // Petite bosse juste après un pas (seconde bosse du même pas) : ignorée, le pas précédent reste le repère.
        if (p < PICS.partSecousse * picCandidat) { c.rejets.rapproche++; return 0; }
        c.rejets.secousse++;
        serie = 0; enMarche = false; tCandidat = tc; picCandidat = p;
        return 0;
      }
      const precedent = intervalle;
      tCandidat = tc; picCandidat = p;
      picMoyen = picMoyen ? 0.8 * picMoyen + 0.2 * p : p;
      if (ecart > intervalleMaxMs) {
        if (serie > 0 && serie < PICS.confirmer) c.rejets.isole += serie;
        serie = 1; enMarche = false; intervalle = 0;
        return 0;
      }
      intervalle = ecart;
      if (enMarche) { c.pas++; cadence.pas(tc); return 1; }
      if (serie >= 2 && precedent > 0 && Math.abs(ecart - precedent) > PICS.regularite * precedent) {
        // Rythme cassé avant confirmation : la série repart de ses deux derniers candidats.
        c.rejets.irregulier += serie - 1;
        serie = 2;
        return 0;
      }
      serie++;
      if (serie < PICS.confirmer) return 0;
      enMarche = true;
      c.pas += serie;
      for (let i = serie - 1; i >= 0; i--) cadence.pas(tc - i * ecart);
      const rendus = serie;
      serie = 0;
      return rendus;
    }

    function echantillon(tMs, ax, ay, az, tCapteurMs) {
      const t = Number.isFinite(tCapteurMs) ? tCapteurMs : tMs;
      const m = Math.sqrt(ax * ax + ay * ay + az * az);
      freq.voir(t);
      c.echantillons++;
      if (tPrec === null) { tPrec = t; repos = m; filtre = 0; return 0; }
      const dt = _borner(t - tPrec, 1, PICS.dtMaxMs);
      tPrec = t;
      repos += (m - repos) * (1 - Math.exp(-dt / PICS.tauReposMs));
      filtre += (m - repos - filtre) * (1 - Math.exp(-dt * 2 * Math.PI * PICS.coupureHz / 1000));
      // Longtemps sans candidat : la force des pas d'avant ne dit plus rien, et la marche est finie.
      if (tCandidat !== null && t - tCandidat > PICS.oubliMs && !arme) {
        picMoyen = 0;
        if (serie > 0 && serie < PICS.confirmer) c.rejets.isole += serie;
        serie = 0; enMarche = false; intervalle = 0;
      }
      const seuil = seuilCourant();
      if (!arme) {
        if (filtre > seuil) { arme = true; pic = filtre; tPic = t; }
        return 0;
      }
      if (filtre > pic) { pic = filtre; tPic = t; }
      if (filtre >= PICS.relache * seuil) return 0;
      arme = false;
      return candidat(tPic, pic);
    }

    return {
      echantillon: echantillon,
      regler: regler,
      etat: function () {
        const cad = tPrec === null ? 0 : cadence.valeur(tPrec);
        return { algo: "pics", hz: freq.hz(), cadence: cad, seuil: seuilCourant(), plancher: plancher,
                 intervalleMinMs: intervalleMinMs, intervalleMaxMs: intervalleMaxMs, repos: repos,
                 picMoyen: picMoyen, normeMax: c.picMax, enMarche: enMarche, serie: serie,
                 echantillons: c.echantillons, candidats: c.candidats, pas: c.pas,
                 rejets: { rapproche: c.rejets.rapproche, secousse: c.rejets.secousse, choc: c.rejets.choc,
                           isole: c.rejets.isole, irregulier: c.rejets.irregulier } };
      },
      raz: raz,
      razCompteurs: razCompteurs
    };
  }

  // ── Calibrage : quel cran compte juste ? ──────────────────────
  // Une marche enregistrée dont on connaît le nombre de pas est rejouée à chaque cran de sensibilité (et, si aucun
  // ne compte juste à l'allure réglée, aux autres allures) ; le cran conseillé est celui qui compte au plus près.
  // À égalité : le cran le plus proche de celui déjà réglé (le plus petit changement qui compte juste ; le réglage
  // en service s'il en fait partie), dans l'allure déjà réglée.
  // `echantillons` : [{ t, ax, ay, az }] · `opts` : { pics (bool : comptage par pics), delaiMs (allure réglée),
  //   seuil (sensibilité réglée) }.
  // → { actuel (pas comptés avec le réglage en service), conseil: { sens, allure, seuil, delaiMs, n } | null,
  //     fiable (le conseil compte à 10 % près, ou à 1 pas près), cadence (pas/s de la marche, 0 si inconnue),
  //     grille: [{ sens, allure, n }] }.
  // `distanceMinM`, `pasMinLongueur` : en dessous, « d'un point à un autre » ne mesure pas assez juste ;
  // `longueurMin`, `longueurMax` : hors de là, ce n'est pas un pas (échelle du plan ou points à revoir).
  const CALIBRAGE = Object.freeze({ pasMin: 10, pasMax: 300, tolerance: 0.1, distanceMinM: 50, pasMinLongueur: 60,
                                    longueurMin: 0.35, longueurMax: 1.1 });
  // Mètres par pas compté sur un trajet de longueur connue. `regles` : { distanceMinM, pasMinLongueur,
  // longueurMin, longueurMax }. → { ok, m, raison: null | "pas" | "distance" | "invraisemblable" }.
  function mesurerLongueur(distanceM, pas, regles) {
    const r = regles || CALIBRAGE, d = Number(distanceM), n = Number(pas);
    const m = (n > 0 && d > 0) ? d / n : 0;
    if (!(n >= r.pasMinLongueur)) return { ok: false, m: m, raison: "pas" };
    if (!(d >= r.distanceMinM)) return { ok: false, m: m, raison: "distance" };
    if (!(m >= r.longueurMin && m <= r.longueurMax)) return { ok: false, m: m, raison: "invraisemblable" };
    return { ok: true, m: m, raison: null };
  }
  function _compter(echantillons, pics, seuil, delaiMs) {
    const det = pics ? creer(reglagesPics(seuil, delaiMs)) : creerAncien({ seuil: seuil, delaiMs: delaiMs });
    return rejouer(det, echantillons);
  }
  function conseillerCrans(echantillons, pasReels, opts) {
    const o = opts || {}, pics = o.pics === true;
    const vide = { actuel: 0, conseil: null, fiable: false, cadence: 0, grille: [] };
    const reels = Math.round(Number(pasReels));
    if (!Array.isArray(echantillons) || echantillons.length < 2 || !(reels >= CALIBRAGE.pasMin) ||
        reels > CALIBRAGE.pasMax) return vide;
    const delaiRegle = Number.isFinite(Number(o.delaiMs)) ? Number(o.delaiMs) : 400;
    const seuilRegle = Number.isFinite(Number(o.seuil)) ? Number(o.seuil) : 13;
    const allureReglee = cranAllure(delaiRegle);
    const tol = Math.max(1, CALIBRAGE.tolerance * reels);
    const grille = [];
    // Rang du cran de sensibilité le plus proche du réglage en service.
    let rangRegle = 0;
    CRANS_SENSIBILITE.forEach(function (c, i) {
      if (Math.abs(c.ancien - seuilRegle) < Math.abs(CRANS_SENSIBILITE[rangRegle].ancien - seuilRegle)) rangRegle = i;
    });
    // Meilleur cran de sensibilité pour un délai donné : au plus près du compte, puis au plus près du réglage.
    function meilleur(allureId, delaiMs) {
      let l = null;
      CRANS_SENSIBILITE.forEach(function (c, i) {
        const pas = _compter(echantillons, pics, c.ancien, delaiMs);
        grille.push({ sens: c.id, allure: allureId, n: pas.length });
        const x = { cran: c, pas: pas, ecart: Math.abs(pas.length - reels), loin: Math.abs(i - rangRegle) };
        if (!l || x.ecart < l.ecart || (x.ecart === l.ecart && x.loin <= l.loin)) l = x;
      });
      return { sens: l.cran.id, allure: allureId, seuil: l.cran.ancien, delaiMs: delaiMs, n: l.pas.length,
               ecart: l.ecart, pas: l.pas };
    }
    let conseil = meilleur(allureReglee, delaiRegle);
    if (conseil.ecart > tol) {
      CRANS_ALLURE.forEach(function (a) {
        if (a.id === allureReglee) return;
        const c = meilleur(a.id, a.ancien);
        if (c.ecart < conseil.ecart) conseil = c;
      });
    }
    // Cadence : un intervalle par instant distinct (les pas rattrapés au départ portent le même instant).
    const instants = conseil.pas.filter(function (v, i, liste) { return i === 0 || v !== liste[i - 1]; });
    const cadence = instants.length >= 3
      ? (instants.length - 1) * 1000 / (instants[instants.length - 1] - instants[0]) : 0;
    return { actuel: _compter(echantillons, pics, seuilRegle, delaiRegle).length,
             conseil: { sens: conseil.sens, allure: conseil.allure, seuil: conseil.seuil, delaiMs: conseil.delaiMs,
                        n: conseil.n },
             fiable: conseil.ecart <= tol, cadence: cadence, grille: grille };
  }

  // ── Longueur de pas selon la cadence ──────────────────────
  // Modèle linéaire usuel de la navigation à l'estime : la taille réglée vaut à la cadence de référence ; à cadence
  // plus haute le pas s'allonge, à cadence plus basse il raccourcit, dans des bornes. Cadence inconnue (0) ou
  // référence illisible : la taille réglée.
  const CADENCE = Object.freeze({ reference: 1.8, pente: 0.35, min: 0.6, max: 1.3, refMin: 0.5, refMax: 3.5 });
  function longueurSelonCadence(longueur, cadence, reference) {
    const L0 = Number(longueur), f = Number(cadence);
    let f0 = Number(reference);
    if (!(f0 >= CADENCE.refMin && f0 <= CADENCE.refMax)) f0 = CADENCE.reference;
    if (!(f > 0) || !Number.isFinite(L0)) return L0;
    return L0 * _borner(1 + CADENCE.pente * (f - f0) / f0, CADENCE.min, CADENCE.max);
  }

  // ── Longueur de pas apprise des trajets ──────────────────────
  // Chaque trajet entre deux « Je suis ici » donne une observation : mètres réels (sur le réseau) par pas compté.
  // L'estimation est la médiane pondérée des dernières observations ; elle n'est PROPOSÉE qu'avec assez de mesures,
  // sur au moins deux sorties, et un écart net avec la taille réglée. Rien ici n'applique quoi que ce soit.
  // ⚠️ contrat : une observation = { t (ms), plan (empreinte courte, jamais un nom), d (m), pas, m (m par pas) }.
  //   Ni position, ni identifiant lisible de plan.
  // Un plan dont les mesures s'écartent seules de celles des autres a sans doute une échelle fausse : ses
  // observations sont écartées de l'estimation et le plan est signalé, au lieu de tirer la taille du pas pour tous.
  const APPRIS = Object.freeze({
    obsMax: 20,              // observations gardées
    distanceMinM: 40,        // trajet trop court : mesure trop grossière
    pasMin: 50,
    kMin: 0.6, kMax: 1.6,    // rapport à la taille réglée hors de là : trajet atypique, écarté
    poidsMaxM: 200,          // un long trajet pèse plus, sans écraser les autres
    obsMinProposer: 5,
    sortiesMin: 2,
    ecartSortieMs: 4 * 3600 * 1000,   // deux mesures séparées de plus que cela = deux sorties
    ecartProposer: 0.05,     // en dessous, la taille réglée est bonne
    longueurMin: 0.35, longueurMax: 1.1,
    ecartReglageMax: 0.30,   // la proposition reste à ± 30 % de la taille réglée
    ecartPlan: 0.10,         // un plan s'écarte des autres au-delà
    obsMinPlan: 3,           // mesures d'un plan avant de le juger
    ecartRefus: 0.03         // une proposition refusée n'est pas refaite à moins de cet écart
  });

  // Empreinte courte et stable d'un identifiant de plan (FNV-1a 32 bits, 8 caractères hexadécimaux).
  function empreintePlan(id) {
    const s = String(id === undefined || id === null ? "" : id);
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return ("0000000" + (h >>> 0).toString(16)).slice(-8);
  }

  // Trajet mesuré → observation, ou la raison du refus ("pas", "distance", "atypique").
  function observation(distanceM, pas, longueurReglee, t, plan) {
    const d = Number(distanceM), n = Number(pas), L = Number(longueurReglee);
    if (!(n >= APPRIS.pasMin)) return { ok: false, raison: "pas", obs: null };
    if (!(d >= APPRIS.distanceMinM)) return { ok: false, raison: "distance", obs: null };
    const m = d / n, k = L > 0 ? m / L : Number.NaN;
    if (!(k >= APPRIS.kMin && k <= APPRIS.kMax)) return { ok: false, raison: "atypique", obs: null };
    return { ok: true, raison: null,
             obs: { t: Number(t) || 0, plan: String(plan || ""), d: Math.round(d * 10) / 10, pas: Math.round(n),
                    m: Math.round(m * 1000) / 1000 } };
  }

  // Observations lues du stockage : seules les bien formées sont gardées, les `obsMax` plus récentes.
  function observationsValides(liste) {
    if (!Array.isArray(liste)) return [];
    return liste.filter(function (o) {
      return o && Number.isFinite(o.t) && Number.isFinite(o.d) && o.d > 0 && Number.isFinite(o.pas) && o.pas > 0 &&
             Number.isFinite(o.m) && o.m > 0 && typeof o.plan === "string";
    }).sort(function (a, b) { return a.t - b.t; }).slice(-APPRIS.obsMax);
  }

  function medianePonderee(valeurs, poids) {
    const tri = valeurs.map(function (v, i) { return { v: v, p: poids[i] }; }).sort(function (a, b) { return a.v - b.v; });
    const total = tri.reduce(function (s, x) { return s + x.p; }, 0);
    if (!(total > 0)) return Number.NaN;
    let cumul = 0;
    for (let i = 0; i < tri.length; i++) {
      cumul += tri[i].p;
      if (cumul >= total / 2) return tri[i].v;
    }
    return tri[tri.length - 1].v;
  }
  function _mediane(obs) {
    return medianePonderee(obs.map(function (o) { return o.m; }),
                           obs.map(function (o) { return Math.min(o.d, APPRIS.poidsMaxM); }));
  }

  // Plans dont les mesures s'écartent de celles des autres. Trois plans jugeables ou plus : écart à la médiane de
  // leurs médianes ; deux seulement en désaccord : impossible de dire lequel (`ambigu`), aucun n'est écarté.
  function _plansEcartes(obs) {
    const par = {};
    obs.forEach(function (o) { (par[o.plan] = par[o.plan] || []).push(o); });
    const juges = Object.keys(par).filter(function (p) { return par[p].length >= APPRIS.obsMinPlan; })
      .map(function (p) { return { plan: p, m: _mediane(par[p]) }; });
    if (juges.length < 2) return { ecartes: [], ambigu: false };
    if (juges.length === 2) {
      const e = Math.abs(juges[0].m / juges[1].m - 1);
      return { ecartes: [], ambigu: e > APPRIS.ecartPlan };
    }
    const ms = juges.map(function (j) { return j.m; }).sort(function (a, b) { return a - b; });
    const ref = ms.length % 2 ? ms[(ms.length - 1) / 2] : (ms[ms.length / 2 - 1] + ms[ms.length / 2]) / 2;
    return { ecartes: juges.filter(function (j) { return Math.abs(j.m / ref - 1) > APPRIS.ecartPlan; })
                           .map(function (j) { return j.plan; }), ambigu: false };
  }

  // Estimation à partir des observations. `longueurReglee` : taille du pas en service (m) ; `planCourant` :
  // empreinte du plan ouvert (facultatif) ; `refus` : { m } d'une proposition déjà refusée (facultatif).
  // → { n (mesures retenues), total, sorties, m (m par pas, bornée), brut, k (rapport à la taille réglée),
  //     proposer, raison: null | "peu" | "sorties" | "proche" | "plans" | "refusee", bornee,
  //     plansEcartes, planCourantEcarte, ambigu }.
  function estimer(observations, longueurReglee, planCourant, refus) {
    const toutes = observationsValides(observations), L = Number(longueurReglee);
    const plans = _plansEcartes(toutes);
    const obs = toutes.filter(function (o) { return plans.ecartes.indexOf(o.plan) < 0; });
    let sorties = 0, prec = -Infinity;
    obs.forEach(function (o) { if (o.t - prec > APPRIS.ecartSortieMs) sorties++; prec = o.t; });
    const brut = obs.length ? _mediane(obs) : Number.NaN;
    let m = brut, bornee = false;
    if (Number.isFinite(m) && L > 0) {
      const min = Math.max(APPRIS.longueurMin, L * (1 - APPRIS.ecartReglageMax));
      const max = Math.min(APPRIS.longueurMax, L * (1 + APPRIS.ecartReglageMax));
      const b = _borner(m, min, Math.max(min, max));
      bornee = b !== m;
      m = Math.round(b * 100) / 100;
    }
    const k = (Number.isFinite(m) && L > 0) ? m / L : Number.NaN;
    let raison = null;
    if (plans.ambigu) raison = "plans";
    else if (obs.length < APPRIS.obsMinProposer) raison = "peu";
    else if (sorties < APPRIS.sortiesMin) raison = "sorties";
    else if (!(Math.abs(k - 1) > APPRIS.ecartProposer)) raison = "proche";
    else if (refus && refus.m > 0 && Math.abs(m / refus.m - 1) <= APPRIS.ecartRefus) raison = "refusee";
    return { n: obs.length, total: toutes.length, sorties: sorties, m: m, brut: brut, k: k, proposer: raison === null,
             raison: raison, bornee: bornee, plansEcartes: plans.ecartes,
             planCourantEcarte: !!planCourant && plans.ecartes.indexOf(planCourant) >= 0, ambigu: plans.ambigu };
  }

  // ── Pas le long d'une galerie ──────────────────────
  // Position brute d'un pas quand le tracker est calé sur un segment de tracé [a, b] : le pas avance de TOUTE sa
  // longueur le long du segment, dans le sens que donne le cap, au lieu d'être projeté (une projection raccourcit
  // le pas du cosinus de l'écart entre le cap et la galerie : 13 % perdus à 30°). Passé le bout du segment, le
  // reste du pas part dans le cap, pour que le calage choisisse la branche suivante.
  // ⚠️ contrat : coordonnées plan (y vers le bas), cap en degrés (0 = haut du plan, 90 = droite), `distance` en
  //   pixels. Rend { x, y, ecartDeg, dehors } ou null quand la règle ne s'applique pas (segment nul, écart d'au
  //   moins `ecartMaxDeg` : on tourne ou on traverse, l'appelant garde le pas dans le cap).
  const ECART_GALERIE_MAX_DEG = 60;
  function pasLeLongDe(pos, a, b, capDeg, distance, ecartMaxDeg) {
    const dx = b.x - a.x, dy = b.y - a.y, longueur = Math.hypot(dx, dy);
    if (!(longueur > 1e-6) || !Number.isFinite(capDeg) || !(distance > 0)) return null;
    const ux = dx / longueur, uy = dy / longueur;
    const rad = capDeg * Math.PI / 180, cx = Math.sin(rad), cy = -Math.cos(rad);
    const cos = ux * cx + uy * cy;
    const ecartDeg = Math.acos(Math.min(1, Math.abs(cos))) * 180 / Math.PI;
    if (ecartDeg >= (Number.isFinite(ecartMaxDeg) ? ecartMaxDeg : ECART_GALERIE_MAX_DEG)) return null;
    const sens = cos >= 0 ? 1 : -1;
    const s = (pos.x - a.x) * ux + (pos.y - a.y) * uy + sens * distance;
    if (s >= 0 && s <= longueur) return { x: a.x + ux * s, y: a.y + uy * s, ecartDeg: ecartDeg, dehors: false };
    const bout = s < 0 ? a : b, reste = s < 0 ? -s : s - longueur;
    return { x: bout.x + cx * reste, y: bout.y + cy * reste, ecartDeg: ecartDeg, dehors: true };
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

  const api = { creerAncien: creerAncien, creer: creer, PICS: PICS, CRANS_SENSIBILITE: CRANS_SENSIBILITE,
                CRANS_ALLURE: CRANS_ALLURE, cranSensibilite: cranSensibilite, cranAllure: cranAllure,
                reglagesPics: reglagesPics, conseillerCrans: conseillerCrans, CALIBRAGE: CALIBRAGE,
                mesurerLongueur: mesurerLongueur, APPRIS: APPRIS, empreintePlan: empreintePlan,
                observation: observation, observationsValides: observationsValides,
                medianePonderee: medianePonderee, estimer: estimer,
                longueurSelonCadence: longueurSelonCadence, CADENCE: CADENCE, pasLeLongDe: pasLeLongDe,
                ECART_GALERIE_MAX_DEG: ECART_GALERIE_MAX_DEG, rejouer: rejouer, traceVersEchantillons: traceVersEchantillons,
                TRACE: TRACE };
  racine.KtaPodometre = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : typeof self !== "undefined" ? self : globalThis);
