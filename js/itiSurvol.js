/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// =========================
// SURVOL DE L'ITINÉRAIRE — ce qui ne dépend pas du rendu (vue 3D et carte 2D)
// =========================
// Préparer une sortie : parcourir l'itinéraire calculé comme si on le marchait. Ce module tient la règle commune,
// sans rien dessiner : trajet préparé (abscisses, niveaux, passages par un POI jonction, étapes), abscisse de
// départ, vitesse voulue (ralenti aux étapes), avancée d'une image, niveau à une abscisse, état d'urgence.
// Les deux rendus posent leur propre place à l'abscisse `s` : js/vue3d.js (caméra) et js/itiSurvolCarte.js
// (marqueur de la carte). ⚠️ contrat : aucun texte ni calcul du guidage copié — les étapes viennent de
// ItiGuidage.construire, la consigne d'ItiGuidage.apercu à l'abscisse du survol.
// Expose window.ItiSurvol : REGLES · disponible(road) · urgenceEnCours(road) · preparer(road, opts) ·
//   depart(plan, apercu, niveau, sc) · vitesse(sv, sc) · avancer(sv, dt, sc) · niveauA(plan, s) ·
//   niveauAffiche(plan, s) · devant(sv, sc, m) · etapes(sv, sc) · texteDanger(etape)
// Abscisses en px plan, `sc` = px par mètre. Doc : docs/architecture/tracking.md § Survol de l'itinéraire
// =========================

(function () {
  "use strict";

  // ⚠️ contrat (décision produit) : ×1 = `vitesse` m/s, le double d'une marche rapide (5,4 km/h) : 1 km se survole en
  // 5 à 6 min, 1 min 30 en ×4, 45 s en ×8 (grandes distances). À une étape (virage du guidage, changement de niveau,
  // étape, arrivée, POI danger à moins de `danger` m du trajet), de `avant` m avant à `apres` m après : `lente` m/s ×
  // √fois, jamais plus de `lenteMax` (le pas d'un marcheur en ×1 ; en ×4 comme en ×8 la consigne reste lisible 2 s au
  // moins) ; freinage et relance à `frein` m/s². `bout` m : en deçà du départ ou de l'arrivée, le survol repart du
  // départ.
  const REGLES = { vitesse: 3, fois: [1, 2, 4, 8], lente: 1.5, lenteMax: 3, avant: 5, apres: 2, frein: 6, danger: 5,
    bout: 2 };

  function _t(k, p) {
    return (window.I18n && typeof window.I18n.t === "function") ? window.I18n.t(k, p) : k;
  }

  // Itinéraire survolable : calculé, jamais un guidage d'urgence (on sort, on ne prépare pas).
  function disponible(road) {
    const G = window.ItiGuidage;
    return !!road && !road.urgence && Array.isArray(road.points) && road.points.length >= 2 && !!G &&
      typeof G.construire === "function" && typeof G.pointA === "function";
  }

  // ⚠️ contrat (décision produit) : urgence ou Secours en cours, quel que soit le chemin qui les a ouverts (🚨 de la
  // carte, de la vue 3D ou de l'en-tête, commande vocale, raccourci du Mode Secours, alerte d'urgence reçue,
  // extension) — lus à leur ÉTAT, jamais bouton par bouton : itinéraire d'urgence (`road`), Mode Secours ouvert,
  // fenêtre de la Sortie d'urgence ou son choix de position sur la carte (floater `data-kta-urgence`, utils.js >
  // ktaDemanderPositionCarte), « Je suis perdu », Affichage XL, alerte de niveau urgence affichée.
  // → nom de l'état, ou null. 🩸 Un nouvel écran d'urgence doit entrer ici : il coupe le survol des deux rendus.
  function urgenceEnCours(road) {
    const w = window, S = w.SecoursMode, XL = w.EmergencyMode, L = w.LostMode;
    if (road && road.urgence) return "itineraire";
    if (S && typeof S.isOpen === "function" && S.isOpen()) return "secours";
    if (document.getElementById("kta-sortie-urgence-modal")) return "sortie";
    if (document.querySelector("#kta-pos-floater[data-kta-urgence]")) return "position";
    if (L && typeof L.isActive === "function" && L.isActive()) return "perdu";
    if (XL && typeof XL.isActif === "function" && XL.isActif()) return "xl";
    return document.querySelector(".kta-alert-level-emergency") ? "alerte" : null;
  }

  // Trajet préparé : abscisses (px) et niveau de chaque point (règle d'ItiGuidage.construire : transit = null),
  // sauts (passages par un POI jonction : de s0, dernier point du niveau quitté, à s1, premier du niveau d'arrivée),
  // étapes triées { s, type ("virage" | "niveau" | "etape" | "arrivee" | "danger"), nom }. null : trajet inutilisable.
  // `opts.sc` : px par mètre ; `opts.niveaux` faux : plan à un seul niveau (tout au niveau 0) ; `opts.dangers` : POI
  // danger que le rendu montre (ses filtres), retenus à moins de REGLES.danger m du trajet de leur niveau.
  function preparer(road, opts) {
    opts = opts || {};
    const G = window.ItiGuidage, guide = G.construire(road), sc = Number(opts.sc) > 0 ? Number(opts.sc) : 1;
    if (!guide || !(guide.longueurPx > 0)) return null;
    const multi = opts.niveaux !== false;
    const pts = road.points, defaut = Number.isInteger(road.level) ? road.level : 0, cum = [0], niv = [];
    pts.forEach(function (q, i) {
      if (i) cum.push(cum[i - 1] + Math.hypot(q.x - pts[i - 1].x, q.y - pts[i - 1].y));
      niv.push(!multi ? 0 : Number.isInteger(q.level) ? q.level
        : q.level === undefined && !q.via ? defaut : null);
    });
    const sauts = [];
    let dernier = -1;
    for (let i = 0; i < pts.length; i++) {
      if (niv[i] === null) continue;
      if (dernier >= 0 && niv[i] !== niv[dernier]) {
        let via = false;
        for (let k = dernier + 1; k < i; k++) via = via || !!pts[k].via;
        if (via) sauts.push({ s0: cum[dernier], s1: cum[i], de: niv[dernier], vers: niv[i] });
      }
      dernier = i;
    }
    const etapes = [];
    guide.consignes.forEach(function (c) {
      const tourne = c.type === "virage" || c.type === "branche" || c.type === "demiTour";
      if (!tourne && c.type !== "niveau" && c.type !== "etape" && c.type !== "arrivee") return;
      let s = c.s;
      // Consigne de niveau d'un passage : dite à son entrée (le puits n'est pas parcouru).
      sauts.forEach(function (j) { if (s > j.s0 && s <= j.s1) s = j.s0; });
      etapes.push({ s: s, type: tourne ? "virage" : c.type, nom: "" });
    });
    (Array.isArray(opts.dangers) ? opts.dangers : []).forEach(function (p) {
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
      const n = !multi ? undefined : Number.isInteger(p.level) ? p.level : 0;
      const pr = G.projeter(guide, p, undefined, undefined, n);
      if (!pr || pr.dist > REGLES.danger * sc) return;
      etapes.push({ s: pr.s, type: "danger", nom: String(p.nom || p.name || "") });
    });
    etapes.sort(function (a, b) { return a.s - b.s; });
    return { guide: guide, cum: cum, niv: niv, sauts: sauts, etapes: etapes, total: guide.longueurPx };
  }

  // Segment [lo, hi] du trajet qui porte l'abscisse s.
  function _segment(plan, s) {
    const cum = plan.cum;
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (cum[m] <= s) lo = m; else hi = m;
    }
    return { lo: lo, hi: hi };
  }

  // Niveau du trajet à l'abscisse s : celui du segment qui la porte, null dans un changement de niveau.
  function niveauA(plan, s) {
    const g = _segment(plan, s);
    return plan.niv[g.lo] !== null && plan.niv[g.lo] === plan.niv[g.hi] ? plan.niv[g.lo] : null;
  }

  // Niveau à MONTRER à l'abscisse s (carte 2D : il n'y a pas de pente à parcourir) : dans un changement de niveau,
  // celui du dernier point situé avant jusqu'à mi-chemin, celui du premier point situé après ensuite. null : aucun
  // point situé.
  function niveauAffiche(plan, s) {
    const n = niveauA(plan, s);
    if (n !== null) return n;
    const g = _segment(plan, s), niv = plan.niv, cum = plan.cum;
    let a = g.lo, b = g.hi;
    while (a >= 0 && niv[a] === null) a--;
    while (b < niv.length && niv[b] === null) b++;
    if (a < 0) return b < niv.length ? niv[b] : null;
    if (b >= niv.length) return niv[a];
    return s < (cum[a] + cum[b]) / 2 ? niv[a] : niv[b];
  }

  // Abscisse de départ : celle de l'aperçu du guidage (`ap` = ItiGuidage.apercu depuis la place du rendu) si la
  // place est sur le trajet, hors des REGLES.bout m des deux bouts — dans un passage, à son entrée si `niveau` est
  // celui qu'on quitte, à sa sortie sinon ; 0 sinon (`ap` nul : toujours du départ). Marque faits les passages déjà
  // derrière.
  function depart(plan, ap, niveau, sc) {
    let s0 = 0;
    if (ap && ap.visible && ap.mode === "guide" && ap.s > REGLES.bout * sc && ap.s < plan.total - REGLES.bout * sc) {
      s0 = ap.s;
      plan.sauts.forEach(function (j) { if (s0 > j.s0 && s0 < j.s1) s0 = niveau === j.de ? j.s0 : j.s1; });
    }
    plan.sauts.forEach(function (j) { j.fait = j.s0 < s0 - 1e-6; });
    return s0;
  }

  // Vitesse voulue (m/s) à l'abscisse du survol `sv` ({ s, fois, etapes }) : pleine loin des étapes, REGLES.lente ×
  // √fois (au plus REGLES.lenteMax) dans la fenêtre d'une étape, freinage et relance bornés. Retient l'étape en cours
  // (sv.etape), le danger en cours (sv.danger) et, par étape, qu'elle a été vue et la plus grande vitesse voulue dans
  // sa fenêtre (checkups).
  function vitesse(sv, sc) {
    const lente = Math.min(REGLES.lenteMax, REGLES.lente * Math.sqrt(sv.fois));
    let v = REGLES.vitesse * sv.fois, ici = null, danger = null, dIci = Infinity, dDanger = Infinity;
    const dans = [];
    for (let i = 0; i < sv.etapes.length; i++) {
      const et = sv.etapes[i], d = (et.s - sv.s) / sc, hors = d >= 0 ? d - REGLES.avant : -d - REGLES.apres;
      if (hors > 0) { v = Math.min(v, Math.sqrt(lente * lente + 2 * REGLES.frein * hors)); continue; }
      v = Math.min(v, lente);
      et.vue = true;
      dans.push(et);
      if (Math.abs(d) < dIci) { ici = et; dIci = Math.abs(d); }
      if (et.type === "danger" && Math.abs(d) < dDanger) { danger = et; dDanger = Math.abs(d); }
    }
    dans.forEach(function (et) { et.vMax = Math.max(et.vMax || 0, v); });
    sv.etape = ici; sv.danger = danger;
    return v;
  }

  // Une image : l'abscisse avance de sv.v m/s pendant `dt` s, bornée à l'arrivée. → le passage (POI jonction)
  // atteint, marqué fait, l'abscisse arrêtée à son entrée : au rendu de jouer le changement de niveau puis de
  // reprendre à `saut.s1` ; null sinon.
  function avancer(sv, dt, sc) {
    const s = sv.s + sv.v * dt * sc;
    const saut = sv.sauts.filter(function (j) { return !j.fait; })[0];
    if (saut && s >= saut.s0) {
      sv.s = saut.s0;
      saut.fait = true;
      return saut;
    }
    sv.s = Math.min(s, sv.total);
    return null;
  }

  // Devant l'abscisse du survol : points du trajet à `s` (a) et `m` m plus loin (b, borné au prochain passage et à
  // l'arrivée), distance `d` (px) et cap de a vers b (degrés plan, 0 = haut, sens horaire). null au bout (regard ou
  // cap gardés).
  function devant(sv, sc, m) {
    const G = window.ItiGuidage;
    let fin = sv.total;
    sv.sauts.forEach(function (j) { if (j.s0 > sv.s + 0.2 * sc && j.s0 < fin) fin = j.s0; });
    const s2 = Math.min(sv.s + m * sc, fin);
    if (s2 - sv.s < 0.2 * sc) return null;
    const a = G.pointA(sv.guide, sv.s), b = G.pointA(sv.guide, s2);
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d < 1e-6) return null;
    return { a: a, b: b, d: d, cap: (Math.atan2(b.x - a.x, -(b.y - a.y)) * 180 / Math.PI + 360) % 360 };
  }

  function etapes(sv, sc) {
    return sv.etapes.map(function (et) {
      return { type: et.type, sM: +(et.s / sc).toFixed(2), vue: !!et.vue,
        vMax: et.vMax === undefined ? null : +et.vMax.toFixed(2) };
    });
  }

  // Le guidage ne connaît pas les dangers : seul texte propre au survol, le même dans les deux rendus.
  function texteDanger(etape) {
    return etape && etape.nom ? _t("vue3d.survol.danger", { nom: etape.nom }) : _t("vue3d.survol.dangerSansNom");
  }

  window.ItiSurvol = { REGLES: REGLES, disponible: disponible, urgenceEnCours: urgenceEnCours, preparer: preparer,
    depart: depart, vitesse: vitesse, avancer: avancer, niveauA: niveauA, niveauAffiche: niveauAffiche,
    devant: devant, etapes: etapes, texteDanger: texteDanger };
  console.log("[ItiSurvol] Module chargé");
})();
