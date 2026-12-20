/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// itiAlternative.js — un deuxième trajet comparé à l'itinéraire actif, montré à côté de lui avant d'être pris : à la
//   demande (bouton « Évitements » sous la croix du bandeau de guidage, ou pastille de secours après « Y aller » :
//   petite fenêtre des cases) et en marche, à l'approche d'un carrefour (itiGuidage.js le demande : carrefour()).
// Expose window.ItiAlternative : calculerEtComparer(road, depart, prefs, opts) (la fonction partagée des deux cas) ·
//   obstacles(points) · comparer(actuel, alt) · texteComparaison(cmp) / texteDetail(cmp) · carrefour(road, c) ·
//   ouvrirFenetre(road, coupe) · retenirYAller(road) / pastillePermise(road) / ecarterPastille(road) (pastille de
//   secours) · avertirEauProfonde(road) (petite fenêtre, une fois par itinéraire) ·
//   montrer(points, opts) / retirer(proprio) (pointillé magenta de la carte, style canon `itinerary-alt`, écarts
//   seulement : ecarts(alt, ref) ; trace() le rend à la vue 3D, signal `kta:itiAlternativeChange`) ·
//   autreAffiche() / masquerAutre() (l'autre trajet gardé à l'écran après le choix) · prendre(road) · etat().
// ⚠️ contrat : jamais pour une sortie d'urgence, une évacuation ni un parcours d'équipe (road.urgence / evacuation /
//   secours). Un seul jeu de préférences, celui de la fenêtre Itinéraire (itineraireGetAvoidPrefs) : les cases de la
//   petite fenêtre y sont écrites quand le trajet qui les suit est pris (ou ne change rien), jamais sur « Garder ».
// 🩸 Un calcul d'un trait figeait l'app ~0,7 s (réseau dense, téléphone) : en marche, un seul examen par carrefour,
//   au plus MAX_SORTIES calculs, par tranches de TRANCHE_MS (Pathfinder.computeRoute `tranches`), abandonné si le
//   carrefour est atteint ; jamais pendant qu'une comparaison est montrée.
// Doc : docs/architecture/tracking.md § Guidage (alternatives) · docs/ETUDE_GUIDAGE.md · checkup :
//   scripts/smoke/checkup-iti-alternative.js

(function () {
  "use strict";

  const A = {};
  const SEUIL_M = 0.5;               // moins de 0,5 m d'eau ou de passage bas : rien (comme textesPassages)
  const IDENTIQUE_PX = 1;
  const DEPART_SORTIE_M = 6;         // départ de l'autre sortie, compté depuis le bord du carrefour
  const SNAP_SORTIE_M = 2;           // départ calé plus loin que ça : ce n'est pas la galerie de cette sortie
  const RETOUR_M = 3;                // trajet qui repasse si près du centre : il revient par le carrefour
  const CAP_SORTIE_DEG = 25;
  const REVERS_DEG = 30;             // même tolérance que itiGuidage.js > REVERS_DEG
  const TOUT_DROIT_DEG = 25;
  const MAX_SORTIES = 2;
  const TRANCHE_MS = 8;              // tranche de calcul en marche : bien sous les 50 ms d'une longue tâche
  // Eau : une catégorie par cran de la case « Éviter : eau » (pathfinder.js > CRANS_EAU_EVITABLES ; eauInconnue = cran
  // non renseigné) ; CRAN_DE_CAT les relie.
  const CATS = ["chatiere", "eauProfonde", "eauGenoux", "eauFlaque", "eauInconnue", "bas", "comble", "effondrement"];
  const CRAN_DE_CAT = { eauProfonde: "profonde", eauGenoux: "genoux", eauFlaque: "flaque", eauInconnue: "inconnue" };
  function _crans(o) {
    return window.Pathfinder && typeof window.Pathfinder.cransEauEvites === "function"
      ? window.Pathfinder.cransEauEvites(o) : [];
  }
  const HAUT = 'style="min-height:36px;"';   // cible au doigt ≥ 32 px (charte), boutons du bandeau et de la fenêtre

  function _t(k, p) { return window.I18n.t(k, p); }
  function _esc(s) { return window.ktaEsc(s); }
  function _ico(n) { return typeof window.ktaIcone === "function" ? window.ktaIcone(n) : ""; }
  function _echelle() {
    const s = window.APP_CONFIG && Number(window.APP_CONFIG.scale);
    return s > 0 ? s : 1;
  }
  function _mlOn() { return !!(window.APP_CONFIG && window.APP_CONFIG.multiLevel === true); }
  function _norm180(d) { return ((d + 180) % 360 + 360) % 360 - 180; }
  function _cap(a, b) { return (Math.atan2(b.x - a.x, -(b.y - a.y)) * 180 / Math.PI + 360) % 360; }
  function _longueurPx(pts) {
    let L = 0;
    for (let i = 1; i < (pts || []).length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    return L;
  }
  function _raccords(road) { return Array.isArray(road && road.raccords) ? road.raccords : []; }
  function _raccordPx(road, role) {
    const r = _raccords(road).find(function (x) { return x.role === role; });
    return r ? (Number(r.distPx) || 0) : 0;
  }
  function _toast(msg, type) {
    if (window.OOMGuard && typeof window.OOMGuard.showToast === "function") window.OOMGuard.showToast(msg, type);
  }
  function _signaler() {
    try { window.dispatchEvent(new CustomEvent("kta:itiAlternativeChange", { detail: { trace: A.trace() } })); }
    catch (e) { console.warn("[ItiAlternative] signal :", e); }
  }
  function _interdit(road) { return !road || !!(road.urgence || road.evacuation || road.secours); }

  const _etat = { calculs: 0, examens: 0, prises: 0, gardes: 0 };

  // ── Ce qu'un trajet traverse ──
  // Mêmes mesures que la fenêtre Itinéraire et la feuille de route (pathfinder.js > resumeMasseTrajet) ; les zones à
  // coût (Comblé, effondrement) par les tests du graphe (Pathfinder.controle). → mètres et nombre de chatières (sous
  // 1 m ou de hauteur inconnue, celles que vise la case), `extraM` = ralentissement compté dans le temps.
  function obstacles(points) {
    const out = { chatieres: 0, eauProfondeM: 0, eauGenouxM: 0, eauFlaqueM: 0, eauInconnueM: 0, basM: 0, combleM: 0,
      effondrementM: 0, extraM: 0 };
    const P = window.Pathfinder, e = _echelle();
    if (!P || !Array.isArray(points) || points.length < 2) return out;
    const r = P.resumeMasseTrajet(points);
    const seuilCh = P.PASSAGES ? P.PASSAGES.SEUIL_CHATIERE_M : 1;
    out.chatieres = (r.chatieres || []).filter(function (c) { return !(typeof c.h === "number" && c.h >= seuilCh); })
      .length;
    out.eauProfondeM = (r.eauProfondePx || 0) / e;
    out.eauGenouxM = (r.eauGenouxPx || 0) / e;
    out.eauFlaqueM = (r.eauFlaquePx || 0) / e;
    out.eauInconnueM = (r.eauInconnuePx || 0) / e;
    out.basM = (r.basPx || 0) / e;
    out.extraM = (r.extraPx || 0) / e;
    const C = P.controle;
    if (!C || typeof C.zonesCoutDuPlan !== "function") return out;
    const ml = _mlOn();
    C.zonesCoutDuPlan().forEach(function (z) {
      const type = z.objet && z.objet.type;
      if (type !== "remblais" && type !== "effondrement") return;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      z.points.forEach(function (q) {
        x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
      });
      let px = 0;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        if (Math.max(a.x, b.x) < x0 || Math.min(a.x, b.x) > x1) continue;
        if (Math.max(a.y, b.y) < y0 || Math.min(a.y, b.y) > y1) continue;
        if (ml) {
          if (!(Number.isInteger(a.level) && a.level === b.level)) continue;
          if (Array.isArray(z.niveaux) && z.niveaux.indexOf(a.level) < 0) continue;
        }
        px += C.longueurDansPolygone(a, b, z.points);
      }
      if (type === "remblais") out.combleM += px / e; else out.effondrementM += px / e;
    });
    return out;
  }

  function _presents(o) {
    const P = window.Pathfinder;
    const tol = (P && P.controle && P.controle.TOLERANCE_ZONE_COUT_M) || 1;
    return { chatiere: o.chatieres > 0, eauProfonde: o.eauProfondeM >= SEUIL_M, eauGenoux: o.eauGenouxM >= SEUIL_M,
             eauFlaque: o.eauFlaqueM >= SEUIL_M, eauInconnue: o.eauInconnueM >= SEUIL_M, bas: o.basM >= SEUIL_M, comble: o.combleM >= tol,
             effondrement: o.effondrementM >= tol };
  }

  function _tempsMin(m, nbWp) {
    if (typeof window.getItiTempsMinutes === "function") return window.getItiTempsMinutes(m, nbWp);
    return m / 50;
  }

  // 🩸 Sans les points répétés : comparé depuis un point du trajet, l'autre commence par ce point puis par son
  // départ calé dessus (le même), et deux trajets identiques différeraient d'un point.
  function _sansDoublons(pts) {
    return (pts || []).filter(function (p, i, t) {
      return i === 0 || Math.hypot(p.x - t[i - 1].x, p.y - t[i - 1].y) > IDENTIQUE_PX;
    });
  }
  function _memeTrajet(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    a = _sansDoublons(a); b = _sansDoublons(b);
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (Math.hypot(a[i].x - b[i].x, a[i].y - b[i].y) > IDENTIQUE_PX) return false;
    }
    return true;
  }

  // actuel / alt = { points, raccordsPx (vol d'oiseau compté avec, px), etapes (intermédiaires, pour les pauses) }.
  // ⚠️ contrat : temps à l'allure et avec les pauses de l'itinéraire (getItiTempsMinutes), ralentissements compris,
  // comme le libellé de l'itinéraire et l'encart du guidage ; les deux trajets ont les mêmes étapes, donc les mêmes
  // pauses. → { identique, distActuelM, distAltM, dDistM, tempsActuelMin, tempsAltMin, dMin, evites, ajoutes,
  // obsActuel, obsAlt } ; `evites` / `ajoutes` : catégories de CATS.
  function comparer(actuel, alt) {
    const e = _echelle();
    const oa = obstacles(actuel.points), ob = obstacles(alt.points);
    const da = (_longueurPx(actuel.points) + (actuel.raccordsPx || 0)) / e;
    const db = (_longueurPx(alt.points) + (alt.raccordsPx || 0)) / e;
    const nb = 2 + (actuel.etapes || 0);
    const ta = _tempsMin(da + oa.extraM, nb), tb = _tempsMin(db + ob.extraM, nb);
    const pa = _presents(oa), pb = _presents(ob);
    return {
      identique: _memeTrajet(actuel.points, alt.points),
      distActuelM: da, distAltM: db, dDistM: db - da, tempsActuelMin: ta, tempsAltMin: tb, dMin: tb - ta,
      evites: CATS.filter(function (c) { return pa[c] && !pb[c]; }),
      ajoutes: CATS.filter(function (c) { return !pa[c] && pb[c]; }),
      obsActuel: oa, obsAlt: ob
    };
  }

  // ── Textes ──
  function _liste(items) {
    if (items.length <= 1) return items.join("");
    return items.slice(0, -1).join(", ") + " " + _t("iti.alt.et") + " " + items[items.length - 1];
  }
  function _libelle(cat, o) {
    if (cat === "chatiere") {
      return o.chatieres > 1 ? _t("iti.alt.obs.chatiereN", { n: o.chatieres }) : _t("iti.alt.obs.chatiere1");
    }
    return _t("iti.alt.obs." + cat);
  }
  // « 2 chatières et l'eau profonde » : catégories `cats` nommées d'après les mesures `o`.
  function _listeCats(cats, o) { return _liste(cats.map(function (c) { return _libelle(c, o); })); }
  function _texteEffet(cmp) {
    const parts = [];
    if (cmp.evites.length) {
      parts.push(_t("iti.alt.evite", { liste: _listeCats(cmp.evites, cmp.obsActuel) }));
    }
    if (cmp.ajoutes.length) {
      parts.push(_t("iti.alt.passePar", { liste: _listeCats(cmp.ajoutes, cmp.obsAlt) }));
    }
    return parts.length ? parts.join(" ; ") : _t("iti.alt.memesPassages");
  }
  function _texteDistance(cmp) {
    const d = cmp.dDistM;
    if (Math.abs(d) < 1) return _t("iti.alt.memeDistance");
    return (d > 0 ? "+" : "−") + window.formatDistance(Math.abs(d), 0);
  }
  function _texteTemps(cmp) {
    const m = Math.round(cmp.dMin);
    if (m === 0) return _t("iti.alt.memeTemps");
    return (m > 0 ? "+" : "−") + _t("iti.alt.minutes", { n: Math.abs(m) });
  }
  // « +120 m, +3 min — évite 2 chatières et l'eau profonde ».
  function texteComparaison(cmp) {
    return _t("iti.alt.ligne", { ecart: _texteDistance(cmp) + ", " + _texteTemps(cmp), effet: _texteEffet(cmp) });
  }
  // « évite l'eau profonde, +2 min » (ligne du bandeau de guidage).
  function texteDetail(cmp) { return _t("iti.alt.detail", { effet: _texteEffet(cmp), temps: _texteTemps(cmp) }); }

  // ── La fonction partagée : calculer un deuxième trajet et le comparer ──
  // `depart` = { waypoints (départ → arrivée du calcul), prefixe (points du trajet actuel gardés devant le calcul ;
  // [] au départ), lien (points entre le préfixe et le calcul), actuel (points du trajet actuel comparés, depuis le
  // dernier point du préfixe), etapes } ; l'autre trajet est comparé depuis ce même point, lien compris. `prefs` :
  // préférences d'évitement du calcul. opts.discret : sans indicateur ; opts.tranches : calcul par tranches
  // (Pathfinder.computeRoute). → Promise<{ ok: true, road (trajet complet, prêt à prendre), result, cmp } |
  // { ok: false, raison: "chemin" | "annule" }>.
  async function calculerEtComparer(road, depart, prefs, opts) {
    if (typeof window.itineraireCalculerAvec !== "function") return { ok: false, raison: "chemin" };
    _etat.calculs++;
    let calc;
    try {
      calc = await window.itineraireCalculerAvec(depart.waypoints, prefs,
        { discret: !!(opts && opts.discret), tranches: opts && opts.tranches });
    } catch (err) {
      const annule = !!(err && err.code === "ANNULE");
      return { ok: false, raison: annule ? "annule" : "chemin", err: (err && err.message) || String(err) };
    }
    const prefixe = depart.prefixe || [], lien = depart.lien || [];
    let complet = calc.road;
    if (prefixe.length) {
      const dep = _raccords(road).filter(function (x) { return x.role === "depart"; });
      const arr = _raccords(calc.road).filter(function (x) { return x.role === "arrivee"; });
      complet = Object.assign({}, calc.road, {
        points: prefixe.concat(lien, calc.road.points),
        waypoints: (road.waypoints || []).map(function (w) { return Object.assign({}, w); }),
        raccords: dep.concat(arr),
        carrefours: (road.carrefours || []).concat(calc.road.carrefours || [])
      });
      if (road.suite) complet.suite = road.suite;
    }
    const cmp = comparer(
      { points: depart.actuel, raccordsPx: prefixe.length ? _raccordPx(road, "arrivee") : _raccordsTotal(road),
        etapes: depart.etapes || 0 },
      { points: prefixe.slice(-1).concat(lien, calc.road.points),
        raccordsPx: prefixe.length ? _raccordPx(calc.road, "arrivee") : _raccordsTotal(calc.road),
        etapes: depart.etapes || 0 });
    return { ok: true, road: complet, result: calc.result, cmp: cmp };
  }
  function _raccordsTotal(road) {
    return (window.ItiGuidage && typeof window.ItiGuidage.longueurRaccordsPx === "function")
      ? window.ItiGuidage.longueurRaccordsPx(road) : 0;
  }

  // ── Écarts : l'autre trajet n'est dessiné que là où il quitte le trajet suivi ──
  // ⚠️ contrat (décision produit) : un tronçon de l'autre trajet à moins de CONFONDU_M du trajet suivi (même niveau)
  // ne se dessine pas, en 2D comme en 3D : du magenta posé sur le bleu, là où les deux passent par les mêmes galeries,
  // brouillait la lecture. Chaque écart est prolongé à ses deux bouts jusqu'au point où les deux trajets se touchent
  // (RACCORD_EPS_M), sans dépasser RACCORD_MAX_M (deux trajets parallèles qui ne se touchent jamais) : il part du
  // trait bleu et y revient, sans trou ni chevauchement. La comparaison chiffrée, elle, compte les trajets entiers.
  const CONFONDU_M = 1;
  const RACCORD_EPS_M = 0.1;
  const RACCORD_MAX_M = 3;
  const ECART_MIN_M = 1;      // écart plus court : bruit de calage (bout d'un raccord), pas un autre passage
  const PAS_ECART_M = 0.5;    // pas de l'examen le long de l'autre trajet
  const ARRIVEE_M = 3;        // trajet recalculé vers la même arrivée (à ce près) : l'autre trajet le suit
  const CASE_ECART_M = 8;     // maille de l'index des segments du trajet suivi
  function _niv(q) {
    if (!_mlOn()) return 0;
    if (Number.isInteger(q.level)) return q.level;
    return q.level === null ? "transit" : 0;
  }
  function _distSeg(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0;
    return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
  }
  // `alt`, `ref` : points (px, niveau par point). → morceaux de `alt` à dessiner (tableaux de points), [] si `alt`
  // est entièrement confondu avec `ref`.
  function ecarts(alt, ref) {
    alt = (alt || []).filter(function (q) { return q && Number.isFinite(q.x) && Number.isFinite(q.y); });
    ref = (ref || []).filter(function (q) { return q && Number.isFinite(q.x) && Number.isFinite(q.y); });
    if (alt.length < 2) return [];
    if (ref.length < 2) return [alt];
    const e = _echelle(), tol = CONFONDU_M * e, eps = RACCORD_EPS_M * e, cell = CASE_ECART_M * e;
    const grille = new Map();
    for (let i = 1; i < ref.length; i++) {
      const a = ref[i - 1], b = ref[i];
      const x0 = Math.floor(Math.min(a.x, b.x) / cell), x1 = Math.floor(Math.max(a.x, b.x) / cell);
      const y0 = Math.floor(Math.min(a.y, b.y) / cell), y1 = Math.floor(Math.max(a.y, b.y) / cell);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gy = y0; gy <= y1; gy++) {
          const k = gx + "," + gy;
          if (!grille.has(k)) grille.set(k, []);
          grille.get(k).push(i);
        }
      }
    }
    // Segments du trajet suivi proches d'un segment de l'autre (mailles de sa boîte élargie de `tol`), d'un niveau
    // commun : cherchés une fois par segment, pas à chaque échantillon (le coût compte : refait à chaque montrer).
    const vu = new Int32Array(ref.length);
    let tampon = 0;
    const candidats = function (a, b) {
      const na = _niv(a), nb = _niv(b), out = [];
      tampon++;
      const x0 = Math.floor((Math.min(a.x, b.x) - tol) / cell), x1 = Math.floor((Math.max(a.x, b.x) + tol) / cell);
      const y0 = Math.floor((Math.min(a.y, b.y) - tol) / cell), y1 = Math.floor((Math.max(a.y, b.y) + tol) / cell);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gy = y0; gy <= y1; gy++) {
          const l = grille.get(gx + "," + gy);
          if (!l) continue;
          for (let j = 0; j < l.length; j++) {
            const i = l[j];
            if (vu[i] === tampon) continue;
            vu[i] = tampon;
            const ra = _niv(ref[i - 1]), rb = _niv(ref[i]);
            if (ra === na || ra === nb || rb === na || rb === nb) out.push(i);
          }
        }
      }
      return out;
    };
    // Échantillons le long de l'autre trajet : position u (indice de sommet + fraction), abscisse S (px), distance D
    // au trajet suivi (Infinity sans segment proche).
    const U = [], S = [], D = [];
    let s = 0;
    for (let i = 1; i < alt.length; i++) {
      const a = alt[i - 1], b = alt[i], L = Math.hypot(b.x - a.x, b.y - a.y), cand = candidats(a, b);
      const k = Math.max(1, Math.ceil(L / (PAS_ECART_M * e)));
      for (let j = i === 1 ? 0 : 1; j <= k; j++) {
        const t = j / k, p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        let d = Infinity;
        for (let c = 0; c < cand.length; c++) d = Math.min(d, _distSeg(p, ref[cand[c] - 1], ref[cand[c]]));
        U.push(i - 1 + t); S.push(s + L * t); D.push(d);
      }
      s += L;
    }
    const N = U.length, plages = [];
    for (let j = 0; j < N; j++) {
      if (D[j] <= tol) continue;
      let f = j;
      while (f + 1 < N && D[f + 1] > tol) f++;
      if (S[f] - S[j] >= ECART_MIN_M * e) {
        // Raccords : du dernier point confondu, jusqu'au contact (eps) ou RACCORD_MAX_M au plus.
        let d0 = Math.max(0, j - 1), d1 = Math.min(N - 1, f + 1);
        while (d0 > 0 && D[d0] > eps && S[j] - S[d0 - 1] <= RACCORD_MAX_M * e) d0--;
        while (d1 < N - 1 && D[d1] > eps && S[d1 + 1] - S[f] <= RACCORD_MAX_M * e) d1++;
        const der = plages[plages.length - 1];
        if (der && U[d0] <= der.u1) der.u1 = Math.max(der.u1, U[d1]);
        else plages.push({ u0: U[d0], u1: U[d1] });
      }
      j = f;
    }
    const en = function (u) {
      const i = Math.min(Math.floor(u), alt.length - 2), t = u - i, a = alt[i], b = alt[i + 1];
      const q = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, base = t < 0.5 ? a : b;
      if ("level" in base) q.level = base.level;
      return q;
    };
    return plages.map(function (pl) {
      const pts = [en(pl.u0)];
      for (let k = Math.floor(pl.u0) + 1; k < pl.u1; k++) if (k > pl.u0) pts.push(alt[k]);
      pts.push(en(pl.u1));
      return _sansDoublons(pts);
    }).filter(function (m) { return m.length > 1; });
  }

  // ── Pointillé de la carte (et de la vue 3D) ──
  // { points (trajet entier), morceaux (écarts dessinés), proprio: "depart" | "carrefour" | "retenu", reference
  //   (points du trajet suivi), couche, halo, arrivee (retenu : arrivée du trajet suivi) }
  let _trace = null;
  // Style canon `calcules/itinerary-alt` (magenta en points ronds sur un halo sombre) : l'autre trajet se distingue du
  // bleu de l'itinéraire suivi. Seuls ses écarts sont dessinés (ecarts ; `opts.reference` : le trajet suivi, défaut
  // l'itinéraire actif). `opts.onToucher` : le toucher le prend ; `opts.cadrer` : la carte cadre les deux.
  function montrer(points, opts) {
    opts = opts || {};
    retirer();
    if (!Array.isArray(points) || points.length < 2) return;
    const actif = _roadActive();
    const reference = Array.isArray(opts.reference) ? opts.reference : (actif ? actif.points : []);
    _trace = { points: points, morceaux: ecarts(points, reference), proprio: opts.proprio || "depart",
      reference: reference, couche: null };
    const map = window.map;
    if (_trace.morceaux.length && map && typeof window.convertCoord === "function" &&
        typeof window.ktaResolveStyle === "function") {
      const st = window.ktaResolveStyle("calcules", "itinerary-alt") || {};
      const lls = _trace.morceaux.map(function (m) {
        return m.map(function (p) { return window.convertCoord(p.x, p.y); });
      });
      const poids = Number(st.weight) > 0 ? Number(st.weight) : 6;
      // Halo : mêmes points, plus larges, dessous ; sans prise pour le doigt (le trait du dessus la porte).
      const halo = st.halo ? L.polyline(lls, { color: st.halo, weight: poids + 4, opacity: 0.9, dashArray: st.dashArray,
        lineCap: st.lineCap || "round", interactive: false }) : null;
      const couche = L.polyline(lls, {
        color: st.color, weight: poids, opacity: Number(st.opacity) > 0 ? Number(st.opacity) : 1,
        dashArray: st.dashArray, lineCap: st.lineCap || "round", interactive: typeof opts.onToucher === "function",
        bubblingMouseEvents: false
      });
      couche._ktaAlternative = true;
      if (typeof opts.onToucher === "function") couche.on("click", function () { opts.onToucher(); });
      if (halo) halo.addTo(map);
      couche.addTo(map);
      _trace.couche = couche;
      _trace.halo = halo;
      if (opts.cadrer) {
        try {
          const actuel = (opts.cadrer.points || []).map(function (p) { return window.convertCoord(p.x, p.y); });
          map.fitBounds(L.latLngBounds(actuel).extend(couche.getBounds()),
            { padding: [40, 40], maxZoom: map.getZoom() });
        } catch (e) { /* carte détruite pendant le calcul */ }
      }
    }
    _signaler();
  }
  // `proprio` : ne retire que le sien (le carrefour ne retire pas la comparaison du départ).
  function retirer(proprio) {
    if (!_trace || (proprio && _trace.proprio !== proprio)) return;
    const retenu = _trace.proprio === "retenu";
    if (_trace.couche) { try { _trace.couche.remove(); } catch (e) { /* carte détruite */ } }
    if (_trace.halo) { try { _trace.halo.remove(); } catch (e) { /* carte détruite */ } }
    _trace = null;
    _signaler();
    if (retenu) _rafraichirGuidage();
  }

  // ── L'autre trajet gardé à l'écran après le choix ──
  // ⚠️ contrat (décision produit) : après Garder ou Prendre, l'autre trajet (l'alternatif gardé de côté, ou l'ancien
  // trajet après Prendre) reste dessiné, ses écarts seulement : on n'en suit qu'un, mais en arrivant à un carrefour on
  // voit qu'un autre passage existe. Il suit les recalculs du trajet suivi (même arrivée) et disparaît s'il ne s'en
  // écarte plus ; effacé par « Masquer l'autre itinéraire » (fenêtre des évitements), la croix de la pastille, un
  // nouveau « Y aller », l'itinéraire effacé ou remplacé vers une autre arrivée, une sortie d'urgence, une évacuation
  // ou un parcours d'équipe. Tant qu'il est là, le bouton « Évitements » du bandeau est allumé (itiGuidage.js).
  function _arriveeDe(road) {
    const wps = road && Array.isArray(road.waypoints) ? road.waypoints : [];
    const a = wps.length ? wps[wps.length - 1] : (road && road.points ? road.points[road.points.length - 1] : null);
    return a ? { x: a.x, y: a.y } : null;
  }
  function _retenir(points, suivi) {
    montrer(points, { proprio: "retenu", reference: suivi.points });
    if (!_trace) return;
    _trace.arrivee = _arriveeDe(suivi);
    if (!_trace.morceaux.length) retirer();
    _rafraichirGuidage();
  }
  function _suivreRecalcul(road) {
    if (!_trace || _trace.proprio !== "retenu") return;
    const a = _arriveeDe(road), b = _trace.arrivee;
    const meme = !!(a && b && Math.hypot(a.x - b.x, a.y - b.y) <= ARRIVEE_M * _echelle());
    if (!road || _interdit(road) || !meme) { retirer(); return; }
    if (road.points === _trace.reference) return;
    _retenir(_couperAvant(_trace.points, road.points[0]), road);
  }
  // 🩸 Recalcul depuis la position (ou partie faite retirée par « Je suis ici ») : le trajet suivi part d'ici ; sans
  // cette coupe, la partie de l'autre déjà derrière soi n'avait plus rien à côté d'elle et se dessinait en fantôme.
  // → les points de `pts` depuis leur point le plus proche de `p`.
  function _couperAvant(pts, p) {
    if (!p || !Array.isArray(pts) || pts.length < 2) return pts;
    let best = Infinity, iBest = 0, q = null;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
      const t = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0;
      const x = a.x + dx * t, y = a.y + dy * t, d = Math.hypot(p.x - x, p.y - y);
      if (d >= best) continue;
      best = d; iBest = i;
      q = { x: x, y: y };
      const base = t < 0.5 ? a : b;
      if ("level" in base) q.level = base.level;
    }
    return [q].concat(pts.slice(iBest));
  }
  function autreAffiche() { return !!(_trace && _trace.proprio === "retenu"); }
  function masquerAutre() { retirer("retenu"); }
  function _rafraichirGuidage() {
    if (window.ItiGuidage && typeof window.ItiGuidage.rafraichir === "function") {
      try { window.ItiGuidage.rafraichir(); } catch (e) { console.warn("[ItiAlternative] guidage :", e); }
    }
  }

  // Prend un trajet calculé ici : il remplace l'itinéraire (le guidage le suit), `prefs` écrites si données.
  function prendre(road, prefs) {
    if (!road || typeof window.itineraireActiverRoad !== "function") return;
    if (prefs && typeof window.itineraireSetAvoidPrefs === "function") window.itineraireSetAvoidPrefs(prefs);
    _etat.prises++;
    if (_yAller && _yAller === _roadActive()) _yAller = road;   // la pastille suit le trajet pris
    retirer();
    window.itineraireActiverRoad(road, { silencieux: true });
  }

  // ── À la demande : fenêtre des évitements, puis comparaison ──
  // Ouverte par le bouton du bandeau de guidage (sous sa croix, carte et vue 3D : itiGuidage.js) ou par la pastille
  // de secours (guidage coupé ou sans position, juste après « Y aller »). Le panneau du bas ne porte que la
  // comparaison (deux tracés, Garder / Prendre) ou le message qui la remplace ; il n'existe pas sans elle.
  // { road, coupe ({ entree, prefixe, suite } | null), alt: { road, cmp, prefs } | null, message }
  let _demande = null;
  let _bandeau = null;
  let _yAller = null;   // itinéraire tracé par « Y aller » (pastille de secours), suivi s'il est remplacé par Prendre

  function _roadActive() {
    const roads = typeof window.getRoads === "function" ? (window.getRoads() || []) : [];
    return roads.find(function (r) { return r && r.type === "itinerary" && !r._preview; }) || null;
  }

  // « Y aller » vient de tracer `road` : la pastille de secours peut le servir (itiGuidage.js > _majPastille).
  // Un nouveau « Y aller » efface l'autre trajet gardé à l'écran.
  function retenirYAller(road) {
    _yAller = _interdit(road) ? null : road;
    retirer("retenu");
    _rafraichirGuidage();
  }
  // Croix de la pastille (itiGuidage.js > _majPastille) : la pastille ne revient plus pour cet itinéraire (le
  // prochain « Y aller » la rend) et l'autre trajet gardé à l'écran est effacé. Ni le guidage ni l'itinéraire ne
  // changent.
  function ecarterPastille(road) {
    if (!road || road === _yAller) _yAller = null;
    retirer("retenu");
    _rafraichirGuidage();
  }
  // ⚠️ contrat : pastille permise pour l'itinéraire de « Y aller » encore actif, jamais en urgence, évacuation ou
  // parcours d'équipe, ni pendant que la fenêtre ou une comparaison est ouverte. Le guidage la montre seulement si
  // son bandeau est absent (le bouton sous la croix prend le relais).
  function pastillePermise(road) {
    return !!road && road === _yAller && !_interdit(road) && !_demande;
  }

  function _fermer() {
    if (_demande && _demande.alt) retirer("depart");
    _demande = null;
    _retirerPanneau();
  }

  // ⚠️ contrat (css/style.css § toasts, css/vue3d.css) : le panneau se pose EN HAUT, sous le bandeau de guidage ou sa
  // pastille (--kta-guid-sous ; dans la vue 3D --kta-v3d-sous-haut), à leur place s'ils manquent ; sa hauteur
  // (--kta-iti-alt-h, html.kta-iti-alt-montre) fait descendre la pile des toasts d'autant, qui ne le couvre jamais.
  function _retirerPanneau() {
    if (_bandeau) { _bandeau.remove(); _bandeau = null; }
    const html = document.documentElement;
    html.classList.remove("kta-iti-alt-montre");
    html.style.removeProperty("--kta-iti-alt-h");
  }
  function _majHauteurPanneau() {
    if (!_bandeau) return;
    const html = document.documentElement;
    html.style.setProperty("--kta-iti-alt-h", Math.round(_bandeau.getBoundingClientRect().height + 8) + "px");
    html.classList.add("kta-iti-alt-montre");
  }

  function _peindre() {
    const y = _demande;
    if (!y || (!y.alt && !y.message)) { _retirerPanneau(); return; }
    if (!_bandeau) {
      _bandeau = document.createElement("div");
      _bandeau.id = "kta-iti-alt-bandeau";
      _bandeau.className = "kta-racc-bandeau kta-iti-alt-haut";
      _bandeau.setAttribute("role", "status");
      _bandeau.addEventListener("click", function (ev) {
        const b = ev.target.closest && ev.target.closest("[data-iti-alt]");
        if (b) _agir(b.getAttribute("data-iti-alt"));
      });
      document.body.appendChild(_bandeau);
    }
    const btn = function (id, classe, texte) {
      return '<button type="button" class="kta-btn ' + classe + '" data-iti-alt="' + id + '" ' + HAUT + '>' +
        _esc(texte) + '</button>';
    };
    let info, actions;
    if (y.alt) {
      const inev = typeof window.itineraireTextesPassages === "function"
        ? window.itineraireTextesPassages(y.alt.road.points, y.alt.road.eviter, true) : [];
      info = '<strong>' + _esc(_t("iti.alt.avec")) + '</strong> ' + _esc(texteComparaison(y.alt.cmp)) +
        inev.map(function (t) { return '<br><span class="kta-tx-warn">' + _esc(t) + '</span>'; }).join("");
      actions = btn("garder", "kta-btn-ghost", _t("iti.alt.garder")) +
        btn("prendre", "kta-btn-primary", _t("iti.alt.prendre"));
    } else {
      info = _esc(y.message);
      actions = btn("ok", "kta-btn-ghost", _t("iti.alt.ok"));
    }
    _bandeau.innerHTML = '<span class="kta-racc-info">' + info + '</span>' +
      '<span class="kta-racc-actions">' + actions + '</span>';
    _majHauteurPanneau();
  }

  function _agir(id) {
    const y = _demande;
    if (!y) return;
    if (id === "ok") { _fermer(); return; }
    // Le panneau se referme au choix ; l'autre trajet reste dessiné (_retenir).
    if (id === "garder") {
      _etat.gardes++;
      const alt = y.alt;
      _demande = null;
      _retirerPanneau();
      if (alt) _retenir(alt.road.points, y.road); else retirer("depart");
      return;
    }
    if (id === "prendre" && y.alt) {
      const alt = y.alt, ancien = y.road, effet = alt.cmp.evites.length
        ? _t("iti.alt.pris", { liste: _listeCats(alt.cmp.evites, alt.cmp.obsActuel) })
        : _t("iti.alt.prisSimple");
      _demande = null;
      _retirerPanneau();
      prendre(alt.road, alt.prefs);
      // Rôles inversés : l'ancien trajet devient l'autre, dessiné là où il quitte celui qu'on suit désormais.
      _retenir(ancien.points, _roadActive() || alt.road);
      _toast(effet, "success");
    }
  }

  // La 3D est-elle ouverte ? La fenêtre passe alors au-dessus d'elle.
  function _vue3dOuverte() {
    const v = document.getElementById("kta-vue3d");
    return !!(v && v.isConnected && v.getClientRects().length);
  }

  // Petite fenêtre des évitements : cases « Passages difficiles » et types de zones de la fenêtre Itinéraire, lues
  // dans ses préférences ; « Comparer » calcule l'autre trajet, « Annuler » ne change rien (rien n'est écrit ici).
  // `road` : l'itinéraire comparé (défaut : l'actif) ; `coupe` (itiGuidage.js > _coupeA) : comparé depuis ce point
  // du trajet, la partie faite gardée devant ; null : depuis son départ. Une comparaison montrée est retirée.
  function ouvrirFenetre(road, coupe) {
    road = road || _roadActive();
    if (_interdit(road) || typeof window.ktaFenetre !== "function") return;
    if (typeof window.itineraireGetAvoidPrefs !== "function") return;
    _fermer();
    _demande = { road: road, coupe: coupe || null, alt: null, message: "" };
    const prefs = window.itineraireGetAvoidPrefs();
    const zones = typeof window.getAvoidableZoneTypes === "function" ? window.getAvoidableZoneTypes() : [];
    const ligne = function (attr, val, coche, texte) {
      return '<label class="kta-iti-avoid-zone-row" style="min-height:36px; box-sizing:border-box;">' +
        '<input type="checkbox" ' + attr + '="' + _esc(val) + '"' + (coche ? " checked" : "") + '> ' +
        '<span>' + _esc(texte) + '</span></label>';
    };
    const autre = autreAffiche();
    const corps =
      (autre
        ? '<p class="kta-iti-help">' + _esc(_t("iti.alt.autreAffiche")) + '</p>' +
          '<button type="button" class="kta-btn kta-btn-ghost" data-iti-alt-fen="masquer" ' +
            'style="min-height:36px; margin-bottom:12px;">' +
            _ico("eraser") + " " + _esc(_t("iti.alt.masquerAutre")) + '</button>'
        : '') +
      '<p class="kta-iti-help">' + _esc(_t("iti.alt.intro")) + '</p>' +
      '<div class="kta-iti-avoid-group" style="display:flex; flex-direction:column; gap:4px;">' +
        '<div class="kta-iti-avoid-group-titre">' + _ico("snail") + " " + _esc(_t("iti.passages.title")) + '</div>' +
        [["eviterBas", "iti.passages.eviterBas"], ["eviterChatieres", "iti.passages.eviterChatieres"]].map(function (c) {
          return ligne("data-iti-alt-passage", c[0], prefs[c[0]] === true, _t(c[1]));
        }).join("") +
        (typeof window.itineraireCasesEauHtml === "function"
          ? window.itineraireCasesEauHtml("data-iti-alt-eau", prefs.eviterEauCrans) : "") +
      '</div>' +
      (zones.length
        ? '<div class="kta-iti-avoid-group" style="display:flex; flex-direction:column; gap:4px;">' +
            '<div class="kta-iti-avoid-group-titre">' + _ico("m-zone") + " " + _esc(_t("iti.alt.zones")) + '</div>' +
            zones.map(function (z) {
              return ligne("data-iti-alt-zone", z.type, prefs.zones.indexOf(z.type) >= 0, z.label);
            }).join("") +
          '</div>'
        : '') +
      '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-iti-alt-fen="plus" ' + HAUT + '>' +
        _ico("settings") + " " + _esc(_t("iti.alt.plus")) + '</button>' +
      '<div class="kta-modal-actions" style="margin-top:14px;">' +
        '<button type="button" class="kta-btn kta-btn-ghost" data-iti-alt-fen="annuler" ' + HAUT + '>' +
          _esc(_t("iti.alt.annuler")) + '</button>' +
        '<button type="button" class="kta-btn kta-btn-primary" data-iti-alt-fen="comparer" ' + HAUT + '>' +
          _esc(_t(autre ? "iti.alt.comparerEncore" : "iti.alt.comparer")) + '</button>' +
      '</div>';
    const demande = _demande;
    const fen = window.ktaFenetre({
      id: "kta-iti-alt-fenetre", titre: _t("iti.alt.titre"), icone: "ban", largeur: 420, corps: corps,
      zIndex: _vue3dOuverte() ? "sous-modale" : undefined, label: "iti-alternative",
      // Croix, Échap, fond : rien n'est comparé. « Comparer » ferme par le code et garde la demande.
      onClose: function (raison) { if (raison !== "code" && _demande === demande) _fermer(); }
    });
    fen.corps.addEventListener("click", function (ev) {
      const b = ev.target.closest && ev.target.closest("[data-iti-alt-fen]");
      if (!b) return;
      const id = b.getAttribute("data-iti-alt-fen");
      if (id === "annuler") { fen.close("code"); _fermer(); return; }
      if (id === "masquer") { fen.close("code"); _fermer(); masquerAutre(); return; }
      if (id === "plus") {
        fen.close("code");
        _fermer();
        if (typeof window.ouvrirItinerairModal === "function") window.ouvrirItinerairModal();
        return;
      }
      if (id === "comparer") {
        const voulu = Object.assign({}, window.itineraireGetAvoidPrefs());
        voulu.zones = (voulu.zones || []).slice();
        fen.corps.querySelectorAll("[data-iti-alt-passage]").forEach(function (cb) {
          voulu[cb.getAttribute("data-iti-alt-passage")] = !!cb.checked;
        });
        delete voulu.eviterEau;
        voulu.eviterEauCrans = typeof window.itineraireCransCoches === "function"
          ? window.itineraireCransCoches(fen.corps, "data-iti-alt-eau") : [];
        fen.corps.querySelectorAll("[data-iti-alt-zone]").forEach(function (cb) {
          const z = cb.getAttribute("data-iti-alt-zone"), i = voulu.zones.indexOf(z);
          if (cb.checked && i < 0) voulu.zones.push(z);
          else if (!cb.checked && i >= 0) voulu.zones.splice(i, 1);
        });
        fen.close("code");
        _comparerDemande(voulu);
      }
    });
    return fen;
  }

  // ── Avertissement « eaux profondes » ──
  // ⚠️ contrat (décision produit) : sans sa case « Éviter : eau », un cran d'eau ne fait jamais détourner
  // (pathfinder.js > _addEdge) ; un itinéraire demandé par l'utilisateur (« Y aller », Enregistrer de la fenêtre
  // Itinéraire) qui traverse une eau PROFONDE (ce cran seul, au moins SEUIL_M) l'avertit une fois, par une petite
  // fenêtre — jamais une alerte ni un toast : « Éviter » compare avec le cran Profonde coché en plus (deux tracés,
  // Garder / Prendre), « Continuer » ne change rien. Jamais en urgence, évacuation ou parcours d'équipe, ni si le cran
  // Profonde était coché (le résumé dit alors l'eau inévitable). → true si la fenêtre est ouverte.
  const _avertis = typeof WeakSet === "function" ? new WeakSet() : null;
  function avertirEauProfonde(road) {
    const P = window.Pathfinder;
    if (_interdit(road) || !_avertis || _avertis.has(road)) return false;
    if (road.eviter && _crans(road.eviter).indexOf("profonde") >= 0) return false;
    if (!P || typeof P.resumeMasseTrajet !== "function" || typeof window.ktaFenetre !== "function") return false;
    const m = (P.resumeMasseTrajet(road.points).eauProfondePx || 0) / _echelle();
    if (m < SEUIL_M) return false;
    _avertis.add(road);
    _etat.avertissements = (_etat.avertissements || 0) + 1;
    const corps = '<p class="kta-iti-help">' +
        _esc(_t("iti.eauProfonde.texte", { d: window.formatDistance(m, 0) })) + '</p>' +
      '<div class="kta-modal-actions" style="margin-top:14px;">' +
        '<button type="button" class="kta-btn kta-btn-ghost" data-iti-eau="continuer" ' + HAUT + '>' +
          _esc(_t("iti.eauProfonde.continuer")) + '</button>' +
        '<button type="button" class="kta-btn kta-btn-primary" data-iti-eau="eviter" ' + HAUT + '>' +
          _ico("ban") + " " + _esc(_t("iti.eauProfonde.eviter")) + '</button>' +
      '</div>';
    const fen = window.ktaFenetre({
      id: "kta-iti-eau-fenetre", titre: _t("iti.eauProfonde.titre"), icone: "triangle-alert", largeur: 380,
      corps: corps, zIndex: _vue3dOuverte() ? "sous-modale" : undefined, label: "iti-eau-profonde"
    });
    fen.corps.addEventListener("click", function (ev) {
      const btn = ev.target.closest && ev.target.closest("[data-iti-eau]");
      if (!btn) return;
      fen.close("code");
      if (btn.getAttribute("data-iti-eau") !== "eviter" || _roadActive() !== road) return;
      if (typeof window.itineraireGetAvoidPrefs !== "function") return;
      const voulu = Object.assign({}, window.itineraireGetAvoidPrefs());
      voulu.eviterEauCrans = _crans({ eviterEauCrans: (voulu.eviterEauCrans || []).concat(["profonde"]) });
      voulu.zones = (voulu.zones || []).slice();
      _fermer();
      _demande = { road: road, coupe: null, alt: null, message: "" };
      _comparerDemande(voulu);
    });
    return true;
  }

  // Calcul de l'autre trajet (préférences `voulu`) puis : deux tracés et la comparaison ; même trajet → dit (rien ne
  // change, ou aucun autre chemin), un seul tracé ; aucun chemin → dit, l'actuel gardé. Sans coupe : mêmes étapes
  // depuis le départ ; avec coupe : de ce point du trajet à l'arrivée (le guidage n'en donne une que sans étape
  // intermédiaire à venir), la partie faite gardée devant.
  async function _comparerDemande(voulu) {
    const y = _demande;
    if (!y) return;
    const road = y.road, c = y.coupe;
    let depart;
    if (c) {
      const wps = road.waypoints || [], arrivee = wps[wps.length - 1];
      const dep = { x: c.entree.x, y: c.entree.y, source: "tracker",
        label: _t("iti.wp.currentPos", { x: Math.round(c.entree.x), y: Math.round(c.entree.y) }) };
      if (Number.isInteger(c.entree.level)) dep.level = c.entree.level;
      depart = { waypoints: [dep, Object.assign({}, arrivee)], prefixe: c.prefixe, lien: [], actuel: c.suite,
        etapes: 0 };
    } else {
      const wps = (road.waypoints || []).filter(function (w) { return !w.done; })
        .map(function (w) { return Object.assign({}, w); });
      depart = { waypoints: wps, prefixe: [], lien: [], actuel: road.points, etapes: Math.max(0, wps.length - 2) };
    }
    const r = await calculerEtComparer(road, depart, voulu);
    if (_demande !== y) return;   // fermé ou remplacé pendant le calcul
    if (!r.ok) { y.message = _t("iti.alt.aucunChemin"); _peindre(); return; }
    if (r.cmp.identique) {
      // Les cases ne changent pas ce trajet : elles sont gardées (la fenêtre Itinéraire les montre cochées).
      if (typeof window.itineraireSetAvoidPrefs === "function") window.itineraireSetAvoidPrefs(voulu);
      const inev = typeof window.itineraireTextesPassages === "function"
        ? window.itineraireTextesPassages(r.road.points, r.road.eviter, true) : [];
      y.message = inev.length ? _t("iti.alt.aucunAutre") + " " + inev.join(" ") : _t("iti.alt.rienNeChange");
      _peindre();
      return;
    }
    y.alt = { road: r.road, cmp: r.cmp, prefs: voulu };
    montrer(r.road.points, { proprio: "depart", cadrer: road, onToucher: function () { _agir("prendre"); } });
    _peindre();
  }

  // ── En marche : l'autre sortie d'un carrefour ──
  // `c` = { centre {x, y, r}, sorties [cap°], capIn, capOut, prefixe (points du trajet jusqu'à l'entrée du carrefour,
  // entrée comprise), suite (de l'entrée à l'arrivée), niveau }. Un calcul par autre sortie (MAX_SORTIES au plus),
  // départ posé à DEPART_SORTIE_M au-delà du bord du carrefour dans l'axe de la sortie, cases « Éviter » cochées. Une
  // sortie n'est proposée que si elle évite un obstacle que la suite traverse, sans en ajouter, et sans revenir par
  // le carrefour ni passer près d'un point à éviter ; la plus rapide gagne. ⚠️ contrat (décision produit) : une eau
  // PROFONDE compte toujours (une proposition, jamais forcée, comme l'avertissement au départ) ; flaque, genoux-cuisses
  // et profondeur inconnue seulement si leur cran est coché dans « Éviter : eau ».
  // ⚠️ contrat : calcul par tranches (TRANCHE_MS, `c.annule()` → true : abandon, carrefour passé ou itinéraire
  // changé), jamais une longue tâche ; `c.stats` reçoit { tranches, maxMs } (mesure du checkup).
  // → Promise<{ road, cmp, cote: "gauche" | "droite" | "toutDroit", texte, suite (points montrés) } | null>.
  async function carrefour(road, c) {
    if (_interdit(road) || !c || !c.centre || !Array.isArray(c.sorties)) return null;
    // Un autre trajet déjà montré (comparaison ouverte, ou gardé à l'écran après le choix) : rien de plus.
    if (_trace && (_trace.proprio === "depart" || _trace.proprio === "retenu")) return null;
    const wps = Array.isArray(road.waypoints) ? road.waypoints : [];
    const arrivee = wps[wps.length - 1];
    if (!arrivee) return null;
    _etat.examens++;
    const e = _echelle();
    const base = window.itineraireGetAvoidPrefs ? window.itineraireGetAvoidPrefs() : {};
    const prefs = Object.assign({}, base, { eviterBas: true, eviterChatieres: true,
      eviterEauCrans: ["flaque", "genoux", "profonde", "inconnue"] });
    const prise = c.sorties.reduce(function (m, s) {
      return Math.abs(_norm180(s - c.capOut)) < Math.abs(_norm180(m - c.capOut)) ? s : m;
    }, c.sorties[0]);
    const autres = c.sorties.filter(function (s) {
      return s !== prise && Math.abs(_norm180(s - (c.capIn + 180))) > REVERS_DEG;
    }).slice(0, MAX_SORTIES);
    const centre = { x: c.centre.x, y: c.centre.y };
    if (Number.isInteger(c.niveau)) centre.level = c.niveau;
    let mieux = null;
    for (let k = 0; k < autres.length; k++) {
      const cap = autres[k], d = (c.centre.r || 0) + DEPART_SORTIE_M * e, rad = cap * Math.PI / 180;
      const dep = { x: centre.x + Math.sin(rad) * d, y: centre.y - Math.cos(rad) * d, source: "tracker",
        label: _t("iti.wp.currentPos", { x: Math.round(centre.x), y: Math.round(centre.y) }) };
      if (Number.isInteger(c.niveau)) dep.level = c.niveau;
      const r = await calculerEtComparer(road, {
        waypoints: [dep, Object.assign({}, arrivee)], prefixe: c.prefixe, lien: [centre], actuel: c.suite, etapes: 0
      }, prefs, { discret: true, tranches: { budgetMs: TRANCHE_MS, annule: c.annule, stats: c.stats } });
      if (r.raison === "annule") return null;
      if (!r.ok || !r.result.path.length) continue;
      const rc = (r.result.raccords || [])[0];
      if (rc && rc.distPx / e > SNAP_SORTIE_M) continue;
      if (Math.abs(_norm180(_cap(centre, r.result.path[0]) - cap)) > CAP_SORTIE_DEG) continue;
      const rayon = (c.centre.r || 0) + RETOUR_M * e;
      if (r.result.path.some(function (q) { return Math.hypot(q.x - centre.x, q.y - centre.y) < rayon; })) continue;
      const crans = _crans(base);
      const compte = function (cat) {
        return !CRAN_DE_CAT[cat] || cat === "eauProfonde" || crans.indexOf(CRAN_DE_CAT[cat]) >= 0;
      };
      if (!r.cmp.evites.some(compte) || r.cmp.ajoutes.some(compte) || r.cmp.identique) continue;
      const rayonEv = Number(base.radius) > 0 ? Number(base.radius) : 0;
      const pres = (base.points || []).some(function (ap) {
        return r.result.path.some(function (q) { return Math.hypot(q.x - ap.x, q.y - ap.y) < rayonEv; });
      });
      if (pres) continue;
      if (!mieux || r.cmp.dMin < mieux.cmp.dMin) mieux = Object.assign({ cap: cap }, r);
    }
    if (c.stats) _etat.tranches = Object.assign({}, c.stats);
    if (!mieux) return null;
    const rel = _norm180(mieux.cap - c.capIn);
    const cote = Math.abs(rel) < TOUT_DROIT_DEG ? "toutDroit" : (rel > 0 ? "droite" : "gauche");
    return { road: mieux.road, cmp: mieux.cmp, cote: cote,
             texte: _t("guid.alt." + cote, { detail: texteDetail(mieux.cmp) }),
             suite: [centre].concat(mieux.result.path) };
  }

  // Itinéraire remplacé ou effacé ailleurs : la demande et sa comparaison n'ont plus d'objet.
  if (typeof window.addEventListener === "function") {
    window.addEventListener("kta:itineraireChange", function (ev) {
      const road = ev && ev.detail ? ev.detail.road : null;
      if (_demande && road !== _demande.road) _fermer();
      _suivreRecalcul(road);
    });
    window.addEventListener("kta:avantChangementPlan", function () { _fermer(); retirer(); _yAller = null; });
  }

  A.obstacles = obstacles;
  A.comparer = comparer;
  A.texteComparaison = texteComparaison;
  A.texteDetail = texteDetail;
  A.calculerEtComparer = calculerEtComparer;
  A.carrefour = carrefour;
  A.retenirYAller = retenirYAller;
  A.avertirEauProfonde = avertirEauProfonde;
  A.pastillePermise = pastillePermise;
  A.ouvrirFenetre = ouvrirFenetre;
  A.ecarterPastille = ecarterPastille;
  A.autreAffiche = autreAffiche;
  A.masquerAutre = masquerAutre;
  A.ecarts = ecarts;
  A.montrer = montrer;
  A.retirer = retirer;
  A.prendre = prendre;
  // Pointillé montré (vue 3D) : { points (trajet entier), morceaux (écarts dessinés), proprio } ou null.
  A.trace = function () {
    return _trace ? { points: _trace.points, morceaux: _trace.morceaux, proprio: _trace.proprio } : null;
  };
  A.etat = function () {
    return Object.assign({}, _etat, {
      bandeau: !!_bandeau, comparaison: !!(_demande && _demande.alt), message: _demande ? _demande.message : "",
      cmp: _demande && _demande.alt ? _demande.alt.cmp : null, depuis: _demande ? (_demande.coupe ? "ici" : "depart")
        : null, trace: A.trace(), couche: !!(_trace && _trace.couche)
    });
  };
  window.ItiAlternative = A;
})();
