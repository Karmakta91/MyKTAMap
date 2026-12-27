/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// =========================
// GUIDAGE DE L'ITINÉRAIRE — consignes « dans X m, tourner à gauche »
// =========================
// Décisions : docs/ETUDE_GUIDAGE.md (fait foi). Transforme un itinéraire calculé (road `type === "itinerary"`)
// en CONSIGNES sans calculer de chemin : lit `points` (trajet sur tracé), `carrefours` (nœuds d'où partent
// ≥ 3 directions) et `raccords` (vol d'oiseau entre une étape et son tracé) rendus par le pathfinder.
// Règles : un croisement se dit, même tout droit ; un virage SANS croisement ne se dit pas (un seul chemin,
// suivre la galerie suffit) ; l'angle se mesure sur quelques mètres (le dessin tremble) ; les événements
// proches fusionnent ; TOUJOURS en mètres, jamais « la 3e à gauche ».
// Expose window.ItiGuidage : construire(road, {scale, pois}) · projeter(guide, p, sMin, sMax[, niveau]) →
//   {s, dist, x, y}
//   · texteAction · longueurRaccordsPx · alerteRaccord → {distM, role, label}|null · ouvrirFeuilleDeRoute ·
//   onPosition(pos) (tracking.js, chaque pas) · rafraichir · etat() · apercu(pos, {cap, sPrec}) (sans toucher
//   l'état : vue 3D en mode libre) · getPref/setPref("auto"|"jamais") (seul interrupteur, 2D et 3D)
//   · agir("recalculer"|"ici"|"ignorer"[, {apres}])
//   · rendreEncart(conteneur, resume) (encart « reste » : _resume, bandeau 2D, vue 3D, écran XL)
//   · survol(fournisseur | null) (survol de la carte : le bandeau parle pour lui, itiSurvolCarte.js)
//   · heberger(hote | null) / montrer(v) (le MÊME bandeau posé et rempli par la vue 3D : un seul dans le DOM)
//   · ouvrirEvitements() (bouton « Évitements » sous la croix, et pastille de secours : _majPastille).
// ⚠️ Cap : degrés, 0 = haut du plan, sens horaire (= tracking.js) ; écart sortie − entrée > 0 = DROITE.
// Garde-fou : scripts/check-guidage.js · Doc : docs/architecture/tracking.md §Guidage
// =========================

(function() {
  "use strict";

  const G = {};

  // ── Seuils (mètres / degrés) ──
  const FENETRE_M        = 4;    // angle mesuré sur 4 m avant et après
  // Croisements à ≤ 5 m l'un du précédent = UN carrefour (zone) ; même valeur que pathfinder.js > ZONE_ECART_M.
  const ZONE_ECART_M     = 5;
  const PICTO_MIN_SORTIES = 4;   // décision 2:a : schéma du carrefour à partir de 4 galeries
  const TOUT_DROIT_DEG   = 25;
  const LEGER_DEG        = 60;
  const DEMI_TOUR_DEG    = 135;
  const AMBIGU_DEG       = 35;   // deux sorties plus proches → « la branche de gauche »
  const REVERS_DEG       = 30;   // sortie = le chemin d'où l'on vient
  const REPERE_M         = 5;
  const CARREFOUR_TOL_PX = 3;
  const RACCORD_MIN_M    = 1;    // en dessous : pas de consigne « rejoindre le tracé »
  const RACCORD_ALERTE_M = 50;   // au-delà, on avertit sans bloquer (décision produit)

  function _t(k, p) {
    return (window.I18n && typeof window.I18n.t === "function") ? window.I18n.t(k, p) : k;
  }

  function _echelle(opts) {
    if (opts && Number(opts.scale) > 0) return Number(opts.scale);
    const s = window.APP_CONFIG && Number(window.APP_CONFIG.scale);
    return (s > 0) ? s : 1;
  }

  function _norm180(d) { return ((d + 180) % 360 + 360) % 360 - 180; }

  function _cap(a, b) {
    const d = Math.atan2(b.x - a.x, -(b.y - a.y)) * 180 / Math.PI;
    return (d + 360) % 360;
  }

  // ── Géométrie du trajet (abscisse curviligne s, en px plan) ──
  function _preparer(points) {
    const cum = [0];
    for (let i = 1; i < points.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
    }
    return { pts: points, cum: cum, total: cum[cum.length - 1] };
  }

  function _pointA(ch, s) {
    const pts = ch.pts, cum = ch.cum;
    if (s <= 0) return { x: pts[0].x, y: pts[0].y };
    if (s >= ch.total) return { x: pts[pts.length - 1].x, y: pts[pts.length - 1].y };
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= s) lo = mid; else hi = mid;
    }
    const seg = cum[hi] - cum[lo];
    const t = seg > 0 ? (s - cum[lo]) / seg : 0;
    return { x: pts[lo].x + t * (pts[hi].x - pts[lo].x), y: pts[lo].y + t * (pts[hi].y - pts[lo].y) };
  }

  // Ralentissement (px) des masses au sol entre l'abscisse s et l'arrivée (ch.surcout, interpolé dans le segment).
  function _surcoutApres(ch, s) {
    const sc = ch.surcout, cum = ch.cum;
    if (!sc || sc.length !== cum.length) return 0;
    const fin = sc[sc.length - 1];
    if (s <= 0) return fin;
    if (s >= ch.total) return 0;
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= s) lo = mid; else hi = mid;
    }
    const seg = cum[hi] - cum[lo], t = seg > 0 ? (s - cum[lo]) / seg : 0;
    return Math.max(0, fin - (sc[lo] + t * (sc[hi] - sc[lo])));
  }

  // `niveau` (entier, facultatif) : seuls les segments de ce niveau comptent (ch.nivSeg : ses deux bouts à ce niveau,
  // ou un changement de niveau qui le touche — la galerie inclinée d'un tracé jonction se marche en vue 3D).
  function _projeter(ch, p, sMin, sMax, niveau) {
    const pts = ch.pts, cum = ch.cum;
    const lo = (typeof sMin === "number") ? sMin : -Infinity;
    const hi = (typeof sMax === "number") ? sMax : Infinity;
    const filtre = Number.isInteger(niveau) && Array.isArray(ch.nivSeg);
    let best = null;
    for (let i = 1; i < pts.length; i++) {
      if (cum[i] < lo || cum[i - 1] > hi) continue;
      if (filtre && ch.nivSeg[i].indexOf(niveau) < 0) continue;
      const a = pts[i - 1], b = pts[i];
      const dx = b.x - a.x, dy = b.y - a.y;
      const l2 = dx * dx + dy * dy;
      let t = l2 > 1e-9 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
      t = Math.max(0, Math.min(1, t));
      const x = a.x + t * dx, y = a.y + t * dy;
      const d = Math.hypot(p.x - x, p.y - y);
      if (!best || d < best.dist) best = { s: cum[i - 1] + t * (cum[i] - cum[i - 1]), dist: d, x: x, y: y };
    }
    return best;
  }

  // Niveaux de chaque segment i (de i − 1 à i ; index 0 inutilisé) : [n] si ses deux bouts sont au niveau n ; dans un
  // changement de niveau (bouts différents ou en transit), les niveaux du dernier point situé avant et du premier
  // point situé après.
  function _niveauxSegments(niv) {
    const out = [[]];
    for (let i = 1; i < niv.length; i++) {
      if (Number.isInteger(niv[i - 1]) && niv[i - 1] === niv[i]) { out.push([niv[i]]); continue; }
      let a = null, b = null;
      for (let k = i - 1; k >= 0 && a === null; k--) if (Number.isInteger(niv[k])) a = niv[k];
      for (let k = i; k < niv.length && b === null; k++) if (Number.isInteger(niv[k])) b = niv[k];
      out.push([a, b].filter(function (n, j, l) { return n !== null && l.indexOf(n) === j; }));
    }
    return out;
  }

  // Niveau du trajet à l'abscisse s (null : transit entre niveaux ou niveau inconnu) : celui du segment qui la porte.
  function _niveauA(ch, s) {
    if (!Array.isArray(ch.niv)) return null;
    const cum = ch.cum;
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= s) lo = mid; else hi = mid;
    }
    if (Number.isInteger(ch.niv[lo])) return ch.niv[lo];
    return Number.isInteger(ch.niv[hi]) ? ch.niv[hi] : null;
  }

  function _capEntre(ch, s1, s2) {
    const a = Math.max(0, s1), b = Math.min(ch.total, s2);
    if (b - a < 0.5) return null;
    return _cap(_pointA(ch, a), _pointA(ch, b));
  }

  // ── Points nommés servant de repères ──
  function _multiNiveau() { return !!(window.APP_CONFIG && window.APP_CONFIG.multiLevel === true); }

  // Niveaux où un point nommé peut servir de repère : règle du filtre de niveau (road.js > passeFiltreNiveau) — `level`
  // absent = 0, un POI jonction compte sur chacun de ses niveaux desservis (poiJonction.js > KtaPoiJonction.niveaux).
  function _niveauxRepere(p) {
    const J = window.KtaPoiJonction;
    if (p && Array.isArray(p.niveaux) && J && typeof J.estJonction === "function" && J.estJonction(p)) {
      return J.niveaux(p);
    }
    return [Number.isInteger(p && p.level) ? p.level : 0];
  }

  function _poisDeLApp() {
    const out = [];
    function _ajout(arr) {
      if (!Array.isArray(arr)) return;
      arr.forEach(function(p) {
        if (p && typeof p.x === "number" && typeof p.y === "number" && p.nom) {
          // Repère au vrai lieu (point précis, poiPrecis.js > cible) : la plaque est au mur, pas à son icône.
          const c = window.KtaPoiPrecis ? window.KtaPoiPrecis.cible(p) : p;
          out.push({ x: c.x, y: c.y, nom: String(p.nom), niveaux: _niveauxRepere(p) });
        }
      });
    }
    try { if (typeof window.getEditorPoints === "function") _ajout(window.getEditorPoints()); } catch(e) {}
    try { if (typeof window.getAllEmbeddedPoints === "function") _ajout(window.getAllEmbeddedPoints()); } catch(e) {}
    return out;
  }

  // `niveau` (entier) : seuls comptent les points de ce niveau (plan multi-niveau). 🩸 La distance se mesure en plan :
  // sans ce filtre, un POI du niveau du dessus, à l'aplomb du carrefour, était cité pour un virage du niveau du dessous.
  function _repereProche(pois, p, rayonPx, niveau) {
    const filtre = Number.isInteger(niveau) && _multiNiveau();
    let best = null;
    for (let i = 0; i < pois.length; i++) {
      if (filtre && (Array.isArray(pois[i].niveaux) ? pois[i].niveaux : _niveauxRepere(pois[i])).indexOf(niveau) < 0) {
        continue;
      }
      const d = Math.hypot(pois[i].x - p.x, pois[i].y - p.y);
      if (d <= rayonPx && (!best || d < best.d)) best = { d: d, nom: pois[i].nom };
    }
    return best ? best.nom : null;
  }

  function _sensNiveau(de, vers) {
    const zDe = (typeof window.getProfondeurNiveau === "function") ? window.getProfondeurNiveau(de) : null;
    const zVers = (typeof window.getProfondeurNiveau === "function") ? window.getProfondeurNiveau(vers) : null;
    // Profondeur = altitude relative (plus grand = plus haut), comme le numéro de niveau.
    if (zDe !== null && zVers !== null && zDe !== zVers) return zVers > zDe ? "monter" : "descendre";
    return vers > de ? "monter" : "descendre";
  }

  // ── Construction des consignes ──
  function construire(road, opts) {
    opts = opts || {};
    if (!road || !Array.isArray(road.points) || road.points.length < 2) return null;
    const e = _echelle(opts);
    const ch = _preparer(road.points);
    // Niveau de chaque point (pathfinder.js le pose sur chacun ; sinon celui du tracé ; transit = null) : aperçu
    // filtré par niveau (vue 3D).
    const nivDefaut = Number.isInteger(road.level) ? road.level : 0;
    ch.niv = road.points.map(function(q) {
      if (q && Number.isInteger(q.level)) return q.level;
      return (q && q.level === undefined && !q.via) ? nivDefaut : null;
    });
    ch.nivSeg = _niveauxSegments(ch.niv);
    // Ralentissement cumulé (masses au sol, eau, chatières ; px, un par point) : le temps restant le compte, la distance
    // non.
    ch.surcout = (window.Pathfinder && typeof window.Pathfinder.surcoutMasseTrajet === "function")
      ? window.Pathfinder.surcoutMasseTrajet(road.points) : null;
    const L = ch.total;
    const W = Math.max(3, FENETRE_M * e);
    const ecartPx = ZONE_ECART_M * e;

    function capIn(s)  { return _capEntre(ch, s - W, s); }
    function capOut(s) { return _capEntre(ch, s, s + W); }

    // 1) Candidats : les croisements du trajet, RIEN D'AUTRE. 🩸 Annoncer les virages du dessin sans croisement
    // est du bruit sur un réseau de galeries : un virage ne se dit que là où il y a un choix.
    const cands = [];
    (Array.isArray(road.carrefours) ? road.carrefours : []).forEach(function(c) {
      const pr = _projeter(ch, c);
      if (pr && pr.dist <= CARREFOUR_TOL_PX && pr.s > 0.5 && pr.s < L - 0.5) {
        cands.push({ s: pr.s, carrefour: c });
      }
    });
    cands.sort(function(a, b) { return a.s - b.s; });

    // 2) Grappes = carrefours : un croisement rejoint le carrefour s'il est à ≤ ZONE_ECART_M du PRÉCÉDENT.
    // Une consigne couvre tout le carrefour, mesurée de son entrée à sa sortie. « Demi-tour » exige que le
    // trajet se replie (`replie`), pas deux virages à gauche chaînés.
    const grappes = [];
    cands.forEach(function(c) {
      const g = grappes[grappes.length - 1];
      if (g && c.s - g[g.length - 1].s <= ecartPx) g.push(c);
      else grappes.push([c]);
    });

    const pois = Array.isArray(opts.pois) ? opts.pois : _poisDeLApp();
    const repPx = REPERE_M * e;
    const consignes = [];

    grappes.forEach(function(g) {
      const sIn = g[0].s, sOut = g[g.length - 1].s;
      const ci = capIn(sIn), co = capOut(sOut);
      if (ci === null || co === null) return;
      const delta = _norm180(co - ci);
      const abs = Math.abs(delta);
      // Consigne à l'ENTRÉE du carrefour : « maintenant » tombe avant d'être dans la salle.
      const rep = g[0];
      const pt = _pointA(ch, rep.s);
      const c = { s: rep.s, x: pt.x, y: pt.y, angle: Math.round(delta), carrefour: true };
      // Sorties du carrefour ENTIER si le pathfinder a reconnu une zone (comparée par position : après
      // rechargement, les membres portent des copies).
      const zoneMembre = g.map(function(x) { return x.carrefour.zone; }).find(Boolean) || null;
      const sortiesCarrefour = (zoneMembre && Array.isArray(zoneMembre.sorties)) ? zoneMembre.sorties
        : (rep.carrefour.sorties || []);
      // Lus par l'autre sortie proposée en marche (itiAlternative.js > carrefour).
      c.sorties = sortiesCarrefour.slice();
      c.capIn = ci; c.capOut = co; c.sOut = sOut;
      c.centre = zoneMembre ? { x: zoneMembre.x, y: zoneMembre.y, r: zoneMembre.r || 0 }
        : { x: rep.carrefour.x, y: rep.carrefour.y, r: 0 };
      const cote = delta > 0 ? "droite" : "gauche";

      // « Demi-tour » seulement si le trajet REVIENT SUR LUI-MÊME (fenêtres avant et après superposées) ; une
      // épingle par une galerie de liaison a le même angle mais part ailleurs.
      const replie = Math.hypot(_pointA(ch, sIn - W).x - _pointA(ch, sOut + W).x,
                                _pointA(ch, sIn - W).y - _pointA(ch, sOut + W).y) < W * 0.5;
      if (abs < TOUT_DROIT_DEG) {
        c.type = "toutDroit";
      } else if (abs > DEMI_TOUR_DEG && replie) {
        c.type = "demiTour";
      } else {
        c.type = "virage";
        c.cote = cote;
        c.force = abs < LEGER_DEG ? "leger" : "franc";   // > 135° sans repli = virage franc aussi
      }

      // Ambiguïté : une autre sortie trop proche de celle qu'on prend.
      if (c.carrefour && c.type !== "demiTour") {
        const sorties = sortiesCarrefour.filter(function(sx) {
          return Math.abs(_norm180(sx - (ci + 180))) > REVERS_DEG;
        });
        if (sorties.length >= 2) {
          let choisie = sorties[0];
          sorties.forEach(function(sx) {
            if (Math.abs(_norm180(sx - co)) < Math.abs(_norm180(choisie - co))) choisie = sx;
          });
          const rivale = sorties.filter(function(sx) { return sx !== choisie; })
            .find(function(sx) { return Math.abs(_norm180(choisie - sx)) < AMBIGU_DEG; });
          if (rivale !== undefined) {
            c.type = "branche";
            c.cote = _norm180(choisie - rivale) > 0 ? "droite" : "gauche";
            delete c.force;
          }
        }
      }
      // Schéma du carrefour : galeries en rayons, relatives au sens de marche (0° = devant).
      if (sortiesCarrefour.length >= PICTO_MIN_SORTIES && c.type !== "demiTour") {
        let choisie = sortiesCarrefour[0], arrivee = sortiesCarrefour[0];
        sortiesCarrefour.forEach(function(sx) {
          if (Math.abs(_norm180(sx - co)) < Math.abs(_norm180(choisie - co))) choisie = sx;
          if (Math.abs(_norm180(sx - (ci + 180))) < Math.abs(_norm180(arrivee - (ci + 180)))) arrivee = sx;
        });
        c.picto = {
          rayons:  sortiesCarrefour.map(function(sx) { return Math.round(_norm180(sx - ci)); }),
          choisie: Math.round(_norm180(choisie - ci)),
          arrivee: Math.round(_norm180(arrivee - ci))
        };
      }
      // Un point nommé DANS le carrefour ouvre la consigne (« À « Carrefour Nord », tourner à gauche »). Le rayon
      // suit la zone : le nom d'un grand carrefour tombe souvent à 8-19 m des nœuds.
      // ⚠️ contrat : repère pris au niveau du tronçon de la consigne seulement ; la manœuvre n'en dépend pas.
      const centre = zoneMembre || pt, nivC = _niveauA(ch, rep.s);
      c.lieu = _repereProche(pois, centre, (zoneMembre ? zoneMembre.r : 0) + repPx, nivC);
      c.repere = c.lieu ? null : _repereProche(pois, pt, repPx, nivC);
      consignes.push(c);
    });

    // 3) Changements de niveau (le trajet porte le niveau de chaque point).
    // `via` (pathfinder.js) : moyen d'un passage entre niveaux traversé (escalier, echelons, corde). Sans moyen, le
    // trajet a pris un tracé `jonction` : une pente (galerie inclinée en vue 3D), dite à son entrée, au dernier point
    // du niveau quitté (« descendre la pente vers le niveau −1 »).
    let dernier = null, iDernier = -1, sTransit = null, via = null;
    for (let i = 0; i < road.points.length; i++) {
      const lv = road.points[i].level;
      if (Number.isInteger(lv)) {
        if (dernier !== null && lv !== dernier) {
          const sN = !via ? ch.cum[iDernier] : (sTransit !== null) ? sTransit : ch.cum[i];
          const pt = _pointA(ch, sN);
          consignes.push({
            s: sN, x: pt.x, y: pt.y, type: "niveau", de: dernier, vers: lv,
            sens: _sensNiveau(dernier, lv), repere: _repereProche(pois, pt, repPx, dernier), moyen: via || "pente"
          });
        }
        dernier = lv;
        iDernier = i;
        sTransit = null;
        via = null;
      } else {
        if (sTransit === null) sTransit = ch.cum[i];
        if (road.points[i].via) via = road.points[i].via;
      }
    }

    // 4) Étapes intermédiaires et arrivée.
    const raccords = Array.isArray(road.raccords) ? road.raccords : [];
    raccords.forEach(function(r) {
      if (r.role !== "etape") return;
      const pr = _projeter(ch, r.vers);
      if (!pr) return;
      consignes.push({ s: pr.s, x: pr.x, y: pr.y, type: "etape", nom: r.label, raccordPx: r.distPx || 0 });
    });
    const rArr = raccords.find(function(r) { return r.role === "arrivee"; }) || null;
    const fin = _pointA(ch, L);
    consignes.push({ s: L, x: fin.x, y: fin.y, type: "arrivee",
                     nom: rArr ? rArr.label : null, raccordPx: rArr ? (rArr.distPx || 0) : 0,
                     de: rArr ? rArr.de : null });

    // ⚠️ contrat : une consigne de niveau ABSORBE les consignes de carrefour à ≤ ZONE_ECART_M de son abscisse et passe
    // devant à abscisse égale. 🩸 Par un tracé `jonction`, le changement de niveau tombait au même `s` que le virage
    // du nœud et se triait après lui : « Maintenant : tourner » restait affiché jusqu'au passage, la descente n'était
    // jamais dite.
    const niveaux = consignes.filter(function(c) { return c.type === "niveau"; });
    const gardees = consignes.filter(function(c) {
      return !c.carrefour || !niveaux.some(function(n) { return Math.abs(n.s - c.s) <= ecartPx; });
    });
    const rang = function(c) { return c.type === "niveau" ? 0 : 1; };
    gardees.sort(function(a, b) { return (a.s - b.s) || (rang(a) - rang(b)); });

    const rDep = raccords.find(function(r) { return r.role === "depart"; }) || null;
    return {
      ch: ch,
      echelle: e,
      longueurPx: L,
      consignes: gardees,
      depart: (rDep && (rDep.distPx || 0) / e >= RACCORD_MIN_M) ? rDep : null,
      alerteRaccord: alerteRaccord(road, e)
    };
  }

  // ── Raccords à vol d'oiseau (dessinés ET comptés) ──
  // Départ et arrivée : aller simple ; étape intermédiaire hors tracé : aller ET retour.
  function longueurRaccordsPx(road) {
    if (!road || !Array.isArray(road.raccords)) return 0;
    return road.raccords.reduce(function(acc, r) {
      const d = Number(r && r.distPx) || 0;
      return acc + (r && r.role === "etape" ? 2 * d : d);
    }, 0);
  }

  function alerteRaccord(road, echelle) {
    if (!road || !Array.isArray(road.raccords)) return null;
    const e = echelle || _echelle();
    let pire = null;
    road.raccords.forEach(function(r) {
      const m = (Number(r && r.distPx) || 0) / e;
      if (m > RACCORD_ALERTE_M && (!pire || m > pire.distM)) pire = { distM: m, role: r.role, label: r.label };
    });
    return pire;
  }
  // Le texte dépend du bout qui est loin : « vérifie ta position » ne vaut que pour le DÉPART (une étape loin
  // des galeries n'accuse pas la position de l'équipe).
  function texteAlerteRaccord(a) {
    if (!a) return "";
    const dist = _fmtM(a.distM);
    if (a.role === "depart") return _t("guid.alerte.raccordLoin", { dist: dist });
    return a.label ? _t("guid.alerte.raccordLoinEtape", { nom: a.label, dist: dist })
                   : _t("guid.alerte.raccordLoinPoint", { dist: dist });
  }

  // ── Textes (traduits au rendu, jamais au chargement) ──
  const PAR_MOYEN = { escalier: "guid.par.escalier", echelons: "guid.par.echelons", corde: "guid.par.corde" };
  function texteAction(c) {
    if (!c) return "";
    let txt;
    switch (c.type) {
      case "virage":
        txt = _t("guid.act." + (c.force === "leger" ? "leger" : "tourner") + (c.cote === "droite" ? "Droite" : "Gauche"));
        break;
      case "branche":   txt = _t(c.cote === "droite" ? "guid.act.brancheDroite" : "guid.act.brancheGauche"); break;
      case "toutDroit": txt = _t("guid.act.toutDroit"); break;
      case "demiTour":  txt = _t("guid.act.demiTour"); break;
      case "niveau":
        // Par un tracé jonction : « monter / descendre la pente vers le niveau … ».
        txt = _t(c.moyen === "pente" ? (c.sens === "monter" ? "guid.act.monterPente" : "guid.act.descendrePente")
                 : (c.sens === "monter" ? "guid.act.monter" : "guid.act.descendre"),
                 { niveau: _t("guid.niveau", { n: _fmtNiv(c.vers) }) });
        // Passage entre niveaux : « … par l'escalier / par l'échelle / à la corde ».
        if (PAR_MOYEN[c.moyen]) txt += _t(PAR_MOYEN[c.moyen]);
        break;
      case "etape":     txt = c.nom ? _t("guid.act.etapeNom", { nom: c.nom }) : _t("guid.act.etape"); break;
      case "arrivee":   txt = c.nom ? _t("guid.act.arriveeNom", { nom: c.nom }) : _t("guid.act.arrivee"); break;
      default:          txt = "";
    }
    if (c.lieu && c.carrefour) return _t("guid.lieu", { nom: c.lieu, action: txt });
    if (c.repere && c.type !== "etape" && c.type !== "arrivee") txt += _t("guid.repere", { nom: c.repere });
    return txt;
  }

  // Actions en minuscule (insérées dans « Dans 40 m, … ») ; seules, elles prennent la majuscule.
  function _majuscule(s) { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); }

  // Libellé signé d'un niveau (« -1 », « 0 », « +1 »), celui du sélecteur (utils.js > ktaFormatNiveau).
  function _fmtNiv(n) {
    return (typeof window.ktaFormatNiveau === "function") ? window.ktaFormatNiveau(n) : String(n);
  }

  function _fmtM(m) {
    return (typeof window.formatDistance === "function") ? window.formatDistance(m, 0) : Math.round(m) + " m";
  }

  function _esc(s) { return window.ktaEsc(s); }

  // ── Feuille de route : toutes les consignes, sans tracker ──
  // `opts.carte === false` (ouverte devant une vue qui cache la carte) : les lignes ne mènent nulle part, ni
  // coordonnées ni « Voir sur la carte ».
  function ouvrirFeuilleDeRoute(road, opts) {
    const guide = construire(road);
    if (!guide) return;
    const e = guide.echelle;
    const ancien = document.getElementById("kta-guid-feuille");
    if (ancien) ancien.remove();

    const totalM = (guide.longueurPx + longueurRaccordsPx(road)) / e;
    let lignes = "";
    if (guide.alerteRaccord) {
      lignes += '<div class="kta-guid-alerte">⚠️ ' + _esc(texteAlerteRaccord(guide.alerteRaccord)) + '</div>';
    }
    // Chatières, eau, passage bas du trajet (pathfinder.js > textesPassages) ; « aucun autre chemin ne l'évite » selon
    // les cases du calcul gardées sur l'itinéraire (`road.eviter`).
    const P = window.Pathfinder;
    if (P && typeof P.textesPassages === "function" && typeof P.resumeMasseTrajet === "function") {
      P.textesPassages(P.resumeMasseTrajet(road.points), road.eviter, e).forEach(function(txt) {
        lignes += '<div class="kta-guid-alerte kta-guid-passage">' + window.ktaIcone("triangle-alert") + ' ' + _esc(txt) +
          '</div>';
      });
    }
    let n = 0;
    if (guide.depart) {
      n++;
      lignes += _ligne(n, guide.depart.vers, _t("guid.feuille.rejoindre", { dist: _fmtM(guide.depart.distPx / e) }), "🪢");
    }
    let sPrec = 0;
    guide.consignes.forEach(function(c) {
      n++;
      const apres = (c.s - sPrec) / e;
      sPrec = c.s;
      let txt = texteAction(c);
      txt = (apres >= 1) ? _t("guid.feuille.apres", { dist: _fmtM(apres), action: txt }) : _majuscule(txt);
      if ((c.type === "arrivee" || c.type === "etape") && c.raccordPx / e >= RACCORD_MIN_M) {
        txt += _t("guid.feuille.puisRaccord", { dist: _fmtM(c.raccordPx / e) });
      }
      lignes += _ligne(n, c, txt, c.picto ? _pictoSvg(c.picto, 28) : _icone(c));
    });
    // Itinéraire inter-plans : la feuille s'arrête au portail, une ligne par plan suivant (`road.suite`,
    // interPlanRoute). Les consignes détaillées se calculent sur le plan suivant, une fois l'étape tracée.
    (Array.isArray(road.suite) ? road.suite : []).forEach(function(sv) {
      n++;
      const nb = sv.croisements || 0;
      lignes += _ligne(n, null, _t("guid.feuille.suite", {
        portail: sv.portail || "?", plan: sv.plan || "?", dist: _fmtM(sv.distM || 0),
        croisements: _t(nb === 0 ? "guid.feuille.croisements0" : (nb === 1 ? "guid.feuille.croisements1" : "guid.feuille.croisementsN"), { n: nb })
      }), "🌀");
    });

    const modal = document.createElement("div");
    modal.id = "kta-guid-feuille";
    modal.className = "kta-readme-modal-overlay kta-guid-feuille-overlay";
    modal.innerHTML =
      '<div class="kta-readme-modal-boite kta-guid-feuille-boite">' +
        '<div class="kta-readme-modal-header">' +
          '<span class="kta-readme-modal-titre">' + window.ktaIcone("signpost") + ' ' + _esc(_t("guid.feuille.titre")) + '</span>' +
          '<button class="kta-panneau-close" id="kta-guid-feuille-close" type="button">✕</button>' +
        '</div>' +
        '<div class="kta-readme-modal-corps">' +
          '<p class="kta-guid-feuille-resume">' +
            _esc(_t("guid.feuille.resume", { dist: _fmtM(totalM), n: guide.consignes.length })) + '</p>' +
          '<ol class="kta-guid-feuille-liste">' + lignes + '</ol>' +
        '</div>' +
      '</div>';
    if (opts && opts.carte === false) {
      modal.classList.add("kta-guid-feuille-sans-carte");
      modal.querySelectorAll(".kta-guid-feuille-ligne").forEach(function(li) {
        li.removeAttribute("data-x"); li.removeAttribute("data-y"); li.removeAttribute("title");
      });
    }
    document.documentElement.appendChild(modal);

    function fermer() { modal.remove(); }
    modal.querySelector("#kta-guid-feuille-close").addEventListener("click", fermer);
    modal.addEventListener("click", function(ev) {
      if (ev.target === modal) { fermer(); return; }
      const li = ev.target.closest && ev.target.closest(".kta-guid-feuille-ligne");
      if (!li || !window.map || typeof convertCoord !== "function") return;
      const x = parseFloat(li.dataset.x), y = parseFloat(li.dataset.y);
      if (!isFinite(x) || !isFinite(y)) return;
      // On montre l'endroit : la feuille ET la modale Itinéraire s'effacent.
      fermer();
      const iti = document.getElementById("kta-itinerary-modal");
      if (iti) iti.remove();
      window.map.setView(convertCoord(x, y), Math.max(window.map.getZoom(), 0), { animate: false });
    });
  }

  // Schéma d'un carrefour (« vue d'intersection ») : un rayon par galerie, l'arrivée en bas, la sortie en doré.
  // 🔒 Que des nombres calculés ici dans le SVG, rien de l'utilisateur : innerHTML sans risque.
  function _pictoSvg(p, taille) {
    if (!p || !Array.isArray(p.rayons)) return "";
    const t = taille || 40, c = t / 2, L = t * 0.44;
    function bout(a) {
      const r = a * Math.PI / 180;
      return [(c + L * Math.sin(r)).toFixed(1), (c - L * Math.cos(r)).toFixed(1)];
    }
    function trait(a, cls) {
      const q = bout(a);
      return '<line x1="' + c + '" y1="' + c + '" x2="' + q[0] + '" y2="' + q[1] + '" class="' + cls + '"/>';
    }
    let out = '<svg class="kta-guid-picto" viewBox="0 0 ' + t + ' ' + t + '" width="' + t + '" height="' + t +
              '" aria-hidden="true">';
    p.rayons.forEach(function(a) {
      if (a !== p.choisie && a !== p.arrivee) out += trait(a, "kta-guid-picto-autre");
    });
    out += trait(p.arrivee, "kta-guid-picto-arrivee");
    out += trait(p.choisie, "kta-guid-picto-choisie");
    const q = bout(p.choisie);
    out += '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="' + (t * 0.08).toFixed(1) + '" class="kta-guid-picto-bout"/>';
    out += '<circle cx="' + c + '" cy="' + c + '" r="' + (t * 0.06).toFixed(1) + '" class="kta-guid-picto-centre"/>';
    return out + '</svg>';
  }

  function _icone(c) {
    switch (c.type) {
      case "virage":    return c.cote === "droite" ? "↱" : "↰";
      case "branche":   return c.cote === "droite" ? "⤷" : "⤶";
      case "toutDroit": return "⬆";
      case "demiTour":  return "↶";
      case "niveau":    return c.sens === "monter" ? "⤴" : "⤵";
      case "etape":     return "📍";
      case "arrivee":   return "🏁";
      default:          return "•";
    }
  }

  function _ligne(n, p, texte, icone) {
    const coords = (p && typeof p.x === "number") ? ' data-x="' + p.x + '" data-y="' + p.y + '"' : "";
    return '<li class="kta-guid-feuille-ligne"' + coords + ' title="' + _esc(_t("guid.feuille.voir")) + '">' +
             '<span class="kta-guid-feuille-num">' + n + '</span>' +
             '<span class="kta-guid-feuille-icone">' + icone + '</span>' +
             '<span class="kta-guid-feuille-txt">' + _esc(texte) + '</span>' +
           '</li>';
  }

  // ── Bandeau en direct ──
  // Décisions (docs/ETUDE_GUIDAGE.md) :
  //   1:c  automatique dès qu'un itinéraire coexiste avec un tracker actif OU une position confirmée ;
  //        réglage Auto / Jamais (tuile 🪧 du menu Tracker) ; la croix = « Jamais ».
  //   2:b  prochaine consigne + « puis… » ; toucher = feuille de route.
  //   3/L  toujours en mètres ; sans navigation intelligente : « ~ », arrondi 10 m, UNE suggestion de l'activer.
  //   D/E/F  écart ou demi-tour → [Recalculer d'ici] [Je suis ici] [Ignorer], jamais de recalcul automatique ;
  //        sans navigation intelligente « Je suis ici » d'abord ; « Ignorer » = silence jusqu'au retour.
  //   I/J  hors tracé au départ → « Rejoindre le tracé » + flèche relative au téléphone.
  // Alimenté par tracking.js > updateMap (pas, recalages) et un battement d'1 s ; les consignes ne sont
  // recalculées QUE si la road change.
  const LS_PREF   = "myktamap_guidage_v1";                 // "auto" | "jamais"
  const LS_ASTUCE = "myktamap_guidage_astuce_smartnav";    // suggestion déjà faite
  const MAINTENANT_M = 8;      // en dessous : « Maintenant : … »
  const CONTINUER_M  = 100;    // au-delà : « Continuer sur … »

  let _el = null;
  let _hote = null;            // vue 3D qui porte le bandeau (heberger), null : il est à la carte
  let _croixCachee = false;
  let _road = null, _guide = null;
  let _sPrev = 0, _sMax = 0, _dejaSurTrajet = false;
  let _horsCompte = 0, _demiCompte = 0;
  let _alerte = null;          // null | "ecart" | "demi"
  let _ignoreEcart = false;
  let _dernierRendu = "";
  let _etat = { visible: false };

  // 🩸 Lu et écrit par utils.js > ktaStockageLocal : stockage plein, « jamais » (plus long que « auto ») est refusé,
  // et une relecture au stockage rouvrait le bandeau dans la même seconde. Sans utils.js (filets) : le stockage.
  function _lire(cle) {
    const S = window.ktaStockageLocal;
    if (S && typeof S.lire === "function") return S.lire(cle);
    try { return localStorage.getItem(cle); } catch(e) { return null; }
  }
  function _ecrire(cle, v) {
    const S = window.ktaStockageLocal;
    if (S && typeof S.ecrire === "function") return S.ecrire(cle, v);
    try { localStorage.setItem(cle, v); return true; } catch(e) { return false; }
  }
  function getPref() {
    return _lire(LS_PREF) === "jamais" ? "jamais" : "auto";
  }
  // ⚠️ contrat (décision produit) : le SEUL interrupteur du guidage, en 2D comme en 3D (tuile 🪧 du menu Tracker,
  // croix du bandeau, 🪧 de la tuile ⚙️ de la vue 3D). Annonce `kta:guidagePrefChange` (window, detail { pref }) :
  // la vue 3D y relit son bouton, son bandeau et ses chevrons.
  function setPref(v) {
    const pref = v === "jamais" ? "jamais" : "auto";
    _ecrire(LS_PREF, pref);
    _maj();
    try {
      if (typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("kta:guidagePrefChange", { detail: { pref: pref } }));
      }
    } catch(e) { console.warn("[ItiGuidage] kta:guidagePrefChange :", e); }
  }

  function _roadActive() {
    const roads = (typeof window.getRoads === "function") ? (window.getRoads() || []) : [];
    return roads.find(function(r) { return r && r.type === "itinerary" && !r._preview; }) || null;
  }
  function _smartNav() { return !!(window.APP_CONFIG && window.APP_CONFIG.smartNav === true); }
  // Présence sur le trajet : serrée avec la navigation intelligente (position calée), large sans (le PDR dérive).
  function _seuils() {
    // demiM / demiPas : recul qui fait parler de demi-tour, sur combien de positions de suite. Sans calage,
    // 10 m ne suffisent pas (faux « demi-tour » sur un trajet bruité à 4 m).
    return _smartNav() ? { surM: 3, horsM: 6, pas: 3, demiM: 10, demiPas: 3 }
                       : { surM: 8, horsM: 15, pas: 5, demiM: 20, demiPas: 5 };
  }
  function _suiviActif() {
    return !!(typeof window.getTrackingActif === "function" && window.getTrackingActif());
  }
  // Guidage SANS suivi (de plaque en plaque) : il faut une position CONFIRMÉE, sinon la position vaut le
  // départ du plan et les consignes sont fausses.
  function _positionConfirmee() {
    if (typeof window.getTrackingPositionEtat !== "function") return false;
    const e = window.getTrackingPositionEtat();
    return !!(e && e.confirmee);
  }

  function _fmtDirect(m) {
    if (!_smartNav()) {
      return "~" + _fmtM(Math.max(10, Math.round(m / 10) * 10));
    }
    return _fmtM(m > 20 ? Math.round(m / 5) * 5 : Math.max(1, Math.round(m)));
  }

  // ── Encart « reste » : destination, distance et temps restants (bandeau 2D, vue 3D, écran XL) ──
  // ⚠️ contrat : une seule source, rendue par etat().resume et apercu().resume ; calculée avec la consigne (pas,
  // recalage, recalcul : la road change), jamais de chemin. Distance = le long du trajet depuis l'abscisse `s`,
  // raccords restants compris (étape hors tracé ×2, arrivée ×1, comme _distanceItineraireMeters), plus `horsM`
  // (position hors du trajet, « rejoindre »). Temps = réglage de vitesse et pauses de l'itinéraire
  // (interfaceItineraire.js > getItiTempsMinutes) sur la distance plus le ralentissement des masses au sol restantes
  // (pathfinder.js > surcoutMasseTrajet), « ~ » et arrondi à la minute : la marche sous terre varie trop pour mieux.
  // Toujours affiché, jamais replié : une seule ligne, rien à gagner (décision produit).
  const VITESSE_REPLI_M_MIN = 3000 / 60;             // sans interfaceItineraire.js : son défaut, « lente »
  // Clé de l'encart repliable d'avant : plus lue, effacée au chargement (idempotent).
  try { localStorage.removeItem("myktamap_guidage_encart_v1"); } catch(e) {}

  function _fmtTemps(min) {
    if (typeof window.ktaFormatTempsItineraire === "function") return window.ktaFormatTempsItineraire(min);
    return _t("iti.time.min", { n: Math.max(1, Math.round(min)) });
  }

  // Nom de l'arrivée : celui du point visé ; un « Point (x, y) » (coordonnées, interfaceItineraire.js >
  // itineraireYAller) ou rien → « Arrivée ».
  function _nomArrivee(road) {
    const r = (Array.isArray(road && road.raccords) ? road.raccords : []).find(function(x) { return x.role === "arrivee"; });
    const w = Array.isArray(road && road.waypoints) && road.waypoints.length ? road.waypoints[road.waypoints.length - 1] : null;
    const nom = (r && r.label) || (w && w.label) || "";
    const ref = r ? r.de : w;
    const coords = ref ? _t("iti.point.coords", { x: Math.round(ref.x), y: Math.round(ref.y) }) : null;
    return (nom && nom !== coords) ? String(nom) : _t("guid.resume.arrivee");
  }

  // `niveauIci` : niveau de la position (tracker ou scène 3D) ; celui de l'arrivée n'est dit que s'il diffère.
  function _resume(guide, road, s, horsM, niveauIci) {
    if (!guide || !road || typeof s !== "number") return null;
    const e = guide.echelle;
    let px = Math.max(0, guide.longueurPx - s), etapes = 0;
    guide.consignes.forEach(function(c) {
      if (c.s < s - 0.5 * e) return;
      if (c.type === "etape") { px += 2 * (c.raccordPx || 0); etapes++; }
      else if (c.type === "arrivee") px += (c.raccordPx || 0);
    });
    const resteM = px / e + Math.max(0, horsM || 0);
    // Temps : la distance plus le ralentissement restant (masses au sol, eau, chatières : pathfinder.js >
    // surcoutMasseTrajet).
    const tempsM = resteM + _surcoutApres(guide.ch, s) / e;
    const tempsMin = (typeof window.getItiTempsMinutes === "function")
      ? window.getItiTempsMinutes(tempsM, 2 + etapes) : tempsM / VITESSE_REPLI_M_MIN;
    const niv = guide.ch.niv[guide.ch.niv.length - 1];
    const niveau = (_multiNiveau() && Number.isInteger(niv) && Number.isInteger(niveauIci) && niv !== niveauIci)
      ? niv : null;
    let nom = _nomArrivee(road);
    if (niveau !== null) nom = _t("guid.resume.nomNiveau", { nom: nom, niveau: _t("guid.niveau", { n: _fmtNiv(niveau) }) });
    const dist = resteM < 1 ? _fmtM(0) : _fmtDirect(resteM);
    // « <1 min » se dit tel quel : « ~<1 min » ne veut rien dire.
    const temps = tempsMin < 1 ? _fmtTemps(tempsMin) : _t("guid.resume.temps", { temps: _fmtTemps(tempsMin) });
    // `destination` (coupée par une ellipse si trop longue) et `reste` (toujours entier) : deux morceaux d'une ligne ;
    // `texte` = la ligne entière (titre, lecteur d'écran).
    const destination = _t("guid.resume.destination", { nom: nom });
    const reste = _t("guid.resume.reste", { dist: dist, temps: temps });
    return { nom: nom, niveau: niveau, resteM: resteM, tempsMin: tempsMin, etapes: etapes, dist: dist, temps: temps,
             destination: destination, reste: reste, texte: destination + " " + reste };
  }

  function _niveauTracker() {
    if (!_multiNiveau() || typeof window.getTrackerLevel !== "function") return null;
    const n = window.getTrackerLevel();
    return Number.isInteger(n) ? n : null;
  }

  function _reinitialiser(road) {
    _road = road;
    _guide = road ? construire(road) : null;
    _sPrev = 0; _sMax = 0; _dejaSurTrajet = false;
    _horsCompte = 0; _demiCompte = 0;
    _alerte = null; _ignoreEcart = false;
    _oublierAlternative();
  }

  // ── Autre sortie proposée à l'approche d'un carrefour (itiAlternative.js > carrefour) ──
  // ⚠️ contrat : examinée UNE fois par carrefour, à ALT_APPROCHE_M au plus, hors du pas (setTimeout), une à la fois ;
  // jamais en sortie d'urgence, évacuation, parcours d'équipe, survol (carte ou 3D), ni avec une étape intermédiaire
  // à venir (le calcul vise l'arrivée). Montrée en ligne d'action du bandeau (carte et vue 3D : etat().actions) et en
  // pointillé ; retirée une fois le carrefour passé. Pas de voix : le guidage n'en a pas.
  const ALT_APPROCHE_M = 50;
  let _alt = { vus: new Set(), enCours: false, prop: null, stats: {} };
  function _oublierAlternative() {
    if (_alt.prop && window.ItiAlternative) window.ItiAlternative.retirer("carrefour");
    _alt = { vus: new Set(), enCours: false, prop: null, stats: {} };
  }
  function _alternativePermise(road) {
    if (!road || road.urgence || road.evacuation || road.secours || _survol || !window.ItiAlternative) return false;
    // Survol de la vue 3D : une simulation, et le calcul bloquerait son défilement.
    const V = window.KtaVue3D;
    if (V && V.survol && typeof V.survol.actif === "function" && V.survol.actif()) return false;
    const wps = Array.isArray(road.waypoints) ? road.waypoints : [];
    return wps.filter(function(w) { return !w.done && w.source !== "tracker"; }).length <= 1;
  }
  function _veillerAlternative(r) {
    const e = _guide.echelle;
    // Pointillé remplacé (comparaison du départ ouverte par-dessus) : la proposition part avec lui.
    const tr = window.ItiAlternative ? window.ItiAlternative.trace() : null;
    if (_alt.prop && (!tr || tr.proprio !== "carrefour")) { _alt.prop = null; _dernierRendu = ""; }
    if (_alt.prop && r.s > _alt.prop.sFin + ZONE_ECART_M * e) {
      _alt.prop = null;
      window.ItiAlternative.retirer("carrefour");
      _dernierRendu = "";
    }
    if (_alt.enCours || _alt.prop || r.mode !== "guide" || !_alternativePermise(_road)) return;
    const c = _guide.consignes.find(function(x) {
      return x.carrefour && x.centre && x.s > r.s && x.s - r.s <= ALT_APPROCHE_M * e;
    });
    if (!c || _alt.vus.has(Math.round(c.s))) return;
    _alt.vus.add(Math.round(c.s));
    _alt.enCours = true;
    const road = _road, guide = _guide, etatAlt = _alt;
    setTimeout(function() {
      const cp = _coupeA(guide, road, c.s), prefixe = cp.prefixe, suite = cp.suite, niv = cp.entree.level;
      // Abandon : itinéraire changé, autre examen, ou carrefour atteint avant la fin du calcul (rien de proposé).
      const annule = function() { return _alt !== etatAlt || _road !== road || _sPrev >= c.s; };
      Promise.resolve(window.ItiAlternative.carrefour(road, {
        centre: c.centre, sorties: c.sorties, capIn: c.capIn, capOut: c.capOut, prefixe: prefixe, suite: suite,
        niveau: Number.isInteger(niv) ? niv : undefined, annule: annule, stats: etatAlt.stats
      })).catch(function(err) { console.warn("[ItiGuidage] autre sortie :", err); return null; }).then(function(p) {
        etatAlt.enCours = false;
        if (_alt !== etatAlt || _road !== road || !p) return;
        _alt.prop = Object.assign({ s: c.s, sFin: c.sOut }, p);
        window.ItiAlternative.montrer(p.suite, {
          proprio: "carrefour", reference: road.points, onToucher: function() { _action("alternative"); }
        });
        _dernierRendu = "";
        _maj();
      });
    }, 0);
  }
  // Trajet coupé à l'abscisse `s` → { entree (point du trajet, niveau compris), prefixe (points avant, entrée
  // comprise), suite (de l'entrée à l'arrivée) } : comparaison depuis un point du trajet (carrefour, bouton
  // « Évitements »), la partie faite gardée devant.
  function _coupeA(guide, road, s) {
    const ch = guide.ch, entree = _pointA(ch, s), niv = _niveauA(ch, s);
    if (Number.isInteger(niv)) entree.level = niv;
    const prefixe = [], suite = [entree];
    road.points.forEach(function(q, i) { (ch.cum[i] < s ? prefixe : suite).push(q); });
    prefixe.push(entree);
    return { entree: entree, prefixe: prefixe, suite: suite };
  }

  // ── Évitements à la demande (itiAlternative.js > ouvrirFenetre) ──
  // ⚠️ contrat (décision produit) : un bouton SOUS la croix du bandeau, carte comme vue 3D (même bandeau), tout le
  // trajet durant ; jamais en sortie d'urgence, évacuation, parcours d'équipe ni survol. Il compare depuis la
  // position montrée sur le trajet (`_vu.s`) quand on y est déjà avancé et qu'aucune étape intermédiaire n'est à
  // venir (le calcul vise l'arrivée), sinon depuis le départ. Bandeau absent (guidage coupé par sa croix, position
  // inconnue) : la PASTILLE de secours le remplace pour l'itinéraire de « Y aller » (ItiAlternative.pastillePermise).
  let _vu = null;              // { s, mode } de la consigne peinte (carte ou hôte)
  let _pastille = null;
  function _evitementsPermis(road) {
    return !!(road && !road.urgence && !road.evacuation && !road.secours && window.ItiAlternative &&
      typeof window.ItiAlternative.ouvrirFenetre === "function");
  }
  function _coupeIci(road) {
    if (!_vu || _vu.mode === "rejoindre" || typeof _vu.s !== "number") return null;
    const guide = (road === _road && _guide) ? _guide : construire(road);
    if (!guide || _vu.s < guide.echelle || _vu.s > guide.longueurPx - guide.echelle) return null;
    const wps = Array.isArray(road.waypoints) ? road.waypoints : [];
    if (wps.filter(function(w) { return !w.done && w.source !== "tracker"; }).length > 1) return null;
    return _coupeA(guide, road, _vu.s);
  }
  function _ouvrirEvitements(depuisIci) {
    const road = _roadActive();
    if (!_evitementsPermis(road)) return;
    window.ItiAlternative.ouvrirFenetre(road, depuisIci ? _coupeIci(road) : null);
    _majPastille();
  }
  function _majPastille() {
    const road = _roadActive(), IA = window.ItiAlternative;
    const bandeau = !!_el && _el.isConnected && _el.style.display !== "none";
    const voulu = !bandeau && _evitementsPermis(road) && typeof IA.pastillePermise === "function" &&
      IA.pastillePermise(road);
    if (!voulu) { if (_pastille) _pastille.style.display = "none"; _placerToasts(); return; }
    // Deux boutons dans la pastille : l'ouvrir (fenêtre des évitements) et sa croix, qui l'écarte pour cet
    // itinéraire et efface l'autre trajet gardé à l'écran (ItiAlternative.ecarterPastille) ; le guidage et
    // l'itinéraire ne changent pas.
    if (!_pastille) {
      _pastille = document.createElement("div");
      _pastille.id = "kta-guid-pastille";
      _pastille.className = "kta-guid-pastille";
      _pastille.innerHTML = '<button type="button" class="kta-guid-pastille-ouvrir"></button>' +
        '<button type="button" class="kta-guid-fermer">' + window.ktaIcone("x") + '</button>';
      _pastille.querySelector(".kta-guid-pastille-ouvrir").addEventListener("click", function() {
        _ouvrirEvitements(false);
      });
      _pastille.querySelector(".kta-guid-fermer").addEventListener("click", function() {
        IA.ecarterPastille(_roadActive());
        _majPastille();
      });
    }
    const nom = _t("guid.bandeau.evitements"), ouvrir = _pastille.querySelector(".kta-guid-pastille-ouvrir");
    ouvrir.title = nom;
    ouvrir.setAttribute("aria-label", nom);
    ouvrir.setAttribute("aria-pressed", IA.autreAffiche() ? "true" : "false");
    ouvrir.innerHTML = window.ktaIcone("split") + '<span>' + _esc(_t("iti.alt.btn")) + '</span>';
    const croix = _pastille.querySelector(".kta-guid-fermer"), nomCroix = _t("guid.pastille.fermer");
    croix.title = nomCroix;
    croix.setAttribute("aria-label", nomCroix);
    // Vue 3D : posée dans la vue (sous sa rangée du haut, css/vue3d.css), sinon elle resterait dessous.
    const parent = (_hote && _hote.parent) || document.body;
    if (_pastille.parentNode !== parent) parent.appendChild(_pastille);
    _pastille.style.display = "";
    _placerToasts();
  }

  // ⚠️ contrat (css/style.css § toasts) : sur la carte, bandeau ou pastille montrés, la pile des toasts passe dessous
  // (html.kta-guid-montre, --kta-guid-sous), comme dans la vue 3D (--kta-v3d-sous-haut, qui compte le bandeau hébergé).
  // 🩸 Posé dessus, un toast cachait la croix sans la couvrir : la pile laisse passer les touchers, et un doigt sur le
  // toast (le fermer, le lire) coupait le guidage sans rien montrer.
  let _sousToasts = "";
  function _placerToasts() {
    let bas = 0;
    if (!_hote) {
      [_el, _pastille].forEach(function(x) {
        if (x && x.isConnected && x.style.display !== "none") bas = Math.max(bas, x.getBoundingClientRect().bottom);
      });
    }
    const v = bas > 0 ? Math.round(bas + 8) + "px" : "";
    if (v === _sousToasts) return;
    _sousToasts = v;
    const html = document.documentElement;
    html.classList.toggle("kta-guid-montre", !!v);
    if (v) html.style.setProperty("--kta-guid-sous", v); else html.style.removeProperty("--kta-guid-sous");
  }

  function _prendreAlternative() {
    const p = _alt.prop;
    if (!p || !window.ItiAlternative) return;
    _alt.prop = null;
    window.ItiAlternative.prendre(p.road);
    _toast(_t("guid.alt.pris", { detail: window.ItiAlternative.texteDetail(p.cmp) }), "success");
  }

  // ⚠️ contrat : UN seul bandeau dans le DOM, pour la carte comme pour la vue 3D (heberger). Retiré du document par
  // autre chose (hors hébergement) : remis au <body>, jamais recréé (ses écouteurs restent les siens).
  function _creerBandeau() {
    if (_el) {
      if (!_el.isConnected && !_hote) document.body.appendChild(_el);
      return _el;
    }
    _el = document.createElement("div");
    _el.id = "kta-guid-bandeau";
    _el.className = "kta-guid-bandeau";
    _el.setAttribute("role", "status");
    _el.setAttribute("aria-live", "polite");
    _el.innerHTML =
      '<div class="kta-guid-ligne">' +
        '<button type="button" class="kta-guid-corps">' +
          '<span class="kta-guid-icone"></span>' +
          '<span class="kta-guid-textes">' +
            '<span class="kta-guid-principal"></span>' +
            '<span class="kta-guid-sous"></span>' +
          '</span>' +
        '</button>' +
        '<span class="kta-guid-cote">' +
          '<button type="button" class="kta-guid-fermer">✕</button>' +
          '<button type="button" class="kta-guid-evitements">' + window.ktaIcone("split") + '</button>' +
        '</span>' +
      '</div>' +
      '<div class="kta-guid-resume kta-guid-resume-ligne"></div>' +
      '<div class="kta-guid-actions"></div>';
    _el.style.display = "none";
    document.body.appendChild(_el);
    // Toucher la consigne : la feuille de route (celle de l'hôte, sans lien vers la carte, pendant la vue 3D).
    _el.querySelector(".kta-guid-corps").addEventListener("click", function() {
      if (_hote) { if (typeof _hote.feuille === "function") _hote.feuille(); return; }
      if (_road) ouvrirFeuilleDeRoute(_road);
    });
    // ⚠️ contrat (décision produit) : la croix ÉTEINT le guidage, en 2D comme en 3D (réglage « Jamais », tuile 🪧 du
    // menu Tracker à off) ; la tuile le rallume. Cachée en urgence et pendant un survol (■ l'arrête).
    _el.querySelector(".kta-guid-fermer").addEventListener("click", function() {
      if (_croixCachee) return;
      setPref("jamais");
      _toast(_t("guid.toast.masque"), "info");
      if (_hote) {
        _el.style.display = "none";
        _dernierRendu = "";
        if (typeof _hote.maj === "function") _hote.maj();
      }
    });
    _el.querySelector(".kta-guid-evitements").addEventListener("click", function() { _ouvrirEvitements(true); });
    _el.querySelector(".kta-guid-actions").addEventListener("click", function(ev) {
      const b = ev.target.closest && ev.target.closest("[data-guid-action]");
      if (b) {
        const id = b.getAttribute("data-guid-action");
        if (_hote && typeof _hote.agir === "function") _hote.agir(id); else _action(id);
      }
      const c = ev.target.closest && ev.target.closest("[data-guid-survol]");
      if (c && _survol && typeof _survol.agir === "function") _survol.agir(c.getAttribute("data-guid-survol"));
    });
    return _el;
  }

  // Encart du bandeau (carte et vue 3D) et de l'écran XL (emergencyMode.js) : une ligne, destination puis
  // distance et temps. ⚠️ contrat : `conteneur` porte la classe .kta-guid-resume-ligne (flex, sans retour à la ligne) ;
  // seule la destination rétrécit (ellipse), le reste garde sa largeur. L'espace entre les deux morceaux est un nœud
  // texte : invisible en flex (l'écart vient de `gap`), il garde `textContent === resume.texte`. Textes échappés.
  function _rendreEncart(conteneur, resume) {
    if (!conteneur) return;
    conteneur.style.display = resume ? "" : "none";
    if (!resume) { conteneur.textContent = ""; return; }
    if (conteneur.title === resume.texte && conteneur.querySelector(".kta-guid-resume-reste")) return;   // inchangé
    conteneur.innerHTML = '<span class="kta-guid-resume-nom">' + _esc(resume.destination) + '</span> ' +
      '<span class="kta-guid-resume-reste">' + _esc(resume.reste) + '</span>';
    conteneur.title = resume.texte;
  }

  // Hébergé, l'état du guidage suit le tracker mais l'hôte seul peint (montrer).
  function _cacher() {
    _etat = { visible: false };
    if (_hote) return;
    if (_el) _el.style.display = "none";
    _dernierRendu = "";
    _majPastille();
  }

  function _toast(msg, type) {
    if (window.OOMGuard && typeof window.OOMGuard.showToast === "function") window.OOMGuard.showToast(msg, type || "info");
  }

  function _positionTracker() {
    const p = (typeof window.getTrackingPosition === "function") ? window.getTrackingPosition() : null;
    return (p && typeof p.x === "number" && typeof p.y === "number") ? p : null;
  }

  // `opts.apres(p)` (« ici ») : appelé une fois la position choisie au picker (la vue 3D s'y rouvre) ; annulé : rien.
  function _action(nom, opts) {
    const pos = _positionTracker();
    if (nom === "recalculer") {
      _alerte = null; _horsCompte = 0; _demiCompte = 0;
      if (_road && _road.urgence && window.SortieUrgence && typeof window.SortieUrgence.relancerDepuis === "function") {
        // En sortie d'urgence, la sortie la plus proche D'ICI.
        if (pos) window.SortieUrgence.relancerDepuis(pos);
      } else if (pos && typeof window.itineraireReplanifierDepuis === "function") {
        window.itineraireReplanifierDepuis(pos.x, pos.y);
      }
    } else if (nom === "ici") {
      _alerte = null; _horsCompte = 0; _demiCompte = 0;
      // Le picker partagé RECALE le tracker : la replanification (interfaceItineraire > _onTrackerRecale) suit.
      if (typeof window.ktaDemanderPositionCarte === "function") {
        window.ktaDemanderPositionCarte(function(p) {
          if (opts && typeof opts.apres === "function") opts.apres(p);
        }, { ico: "mouse-pointer-click", texte: _t("guid.pick") });
      }
    } else if (nom === "alternative") {
      _prendreAlternative();
      return;
    } else if (nom === "ignorer") {
      if (_alerte === "ecart") _ignoreEcart = true;          // F : jusqu'au retour sur le chemin
      if (_alerte === "demi") { _sMax = _sPrev; _demiCompte = 0; }   // on repart de là
      _alerte = null;
    }
    _maj();
  }

  // Projection en préférant l'avancée : sur un aller-retour vers un cul-de-sac, la fenêtre part juste derrière
  // la dernière position connue.
  function _progression(pos) {
    const e = _guide.echelle;
    const S = _seuils();
    let pr = _projeter(_guide.ch, pos, _sPrev - 5 * e, _sPrev + 60 * e);
    if (!pr || pr.dist > S.surM * e) {
      const pr2 = _projeter(_guide.ch, pos, _sPrev - 30 * e, _sPrev + 60 * e);
      if (pr2 && (!pr || pr2.dist < pr.dist)) pr = pr2;
    }
    if (!pr || pr.dist > S.horsM * e) {
      const pr3 = _projeter(_guide.ch, pos);
      if (pr3 && (!pr || pr3.dist < pr.dist)) pr = pr3;
    }
    return pr;
  }

  function _calculer(pos) {
    const e = _guide.echelle;
    const S = _seuils();
    const pr = _progression(pos);
    if (!pr) return null;
    const distM = pr.dist / e;
    const surTrajet = distM <= S.surM;

    // Jamais encore sur le trajet : on le rejoint.
    if (!_dejaSurTrajet && !surTrajet) {
      return { mode: "rejoindre", distM: distM, cible: { x: pr.x, y: pr.y }, pos: pos, s: pr.s,
               sCible: _consigneApres(_guide, pr.s).s };
    }
    if (surTrajet) {
      if (!_dejaSurTrajet) _dejaSurTrajet = true;
      if (_ignoreEcart) { _ignoreEcart = false; _toast(_t("guid.retour"), "info"); }
      if (_alerte === "ecart") { _alerte = null; _toast(_t("guid.retour"), "info"); }
      _demiCompte = (pr.s < _sMax - S.demiM * e) ? _demiCompte + 1 : 0;
      _sPrev = pr.s;
      if (pr.s > _sMax) _sMax = pr.s;
      if (_alerte === "demi" && pr.s >= _sMax - 2 * e) _alerte = null;
      _horsCompte = 0;
    } else {
      _horsCompte = (distM > S.horsM) ? _horsCompte + 1 : _horsCompte;
    }
    if (!_alerte && !_ignoreEcart && _horsCompte >= S.pas) _alerte = "ecart";
    if (!_alerte && _demiCompte >= S.demiPas) _alerte = "demi";

    const c = _consigneApres(_guide, _sPrev);
    return {
      mode: _alerte || "guide",
      distM: distM,
      consigne: c.consigne,
      suivante: c.suivante,
      resteM: (c.s - _sPrev) / e,
      reculM: (_sMax - _sPrev) / e,
      s: _sPrev,
      sCible: c.s
    };
  }

  // Prochaine consigne à l'abscisse s du trajet. 🩸 Affichée jusqu'à être FRANCHIE (0,5 m après le point), sinon
  // « Maintenant » disparaît avant le croisement.
  function _consigneApres(guide, s) {
    const cs = guide.consignes, e = guide.echelle;
    let k = cs.findIndex(function(c) { return c.s > s - 0.5 * e; });
    if (k < 0) k = cs.length - 1;
    return { consigne: cs[k], suivante: cs[k + 1] || null, s: cs[k].s };
  }

  // Textes d'un résultat de _calculer ou d'_apercu : mêmes mots pour le bandeau, l'écran XL et la vue 3D.
  // `cap` : cap de marche (degrés plan) pour la flèche « rejoindre » ; null = pas de flèche (elle mentirait).
  function _textes(r, guide, urgence, cap) {
    let icone = "", principal = "", sous = "", fleche = null, actions = [], picto = "";
    if (r.mode === "rejoindre") {
      icone = "⬆";
      principal = _t("guid.bandeau.rejoindre", { dist: _fmtDirect(r.distM) });
      sous = _t("guid.bandeau.rejoindreSous");
      // Flèche relative au téléphone : cap vers le tracé moins cap de marche.
      if (typeof cap === "number" && isFinite(cap)) fleche = Math.round(_norm180(_cap(r.pos, r.cible) - cap));
      else icone = "🪢";
    } else if (r.mode === "ecart" || r.mode === "demi") {
      icone = "⚠️";
      principal = _t(r.mode === "ecart" ? "guid.ecart.titre" : "guid.demi.titre");
      sous = (r.mode === "ecart")
        ? _t("guid.ecart.detail", { dist: _fmtDirect(r.distM) })
        : _t("guid.demi.detail", { dist: _fmtDirect(r.reculM) });
      // Sans navigation intelligente la position est douteuse → se resituer d'abord. En urgence, « Recalculer »
      // vise la sortie la plus proche.
      const recalc = { id: "recalculer", label: _t(urgence ? "guid.btn.sortieProche" : "guid.btn.recalculer") };
      const ici = { id: "ici", label: _t("guid.btn.jeSuisIci") };
      actions = _smartNav() ? [recalc, ici] : [ici, recalc];
      actions.push({ id: "ignorer", label: _t("guid.btn.ignorer") });
    } else {
      const c = r.consigne;
      icone = _icone(c);
      if (c.picto) picto = _pictoSvg(c.picto, 40);
      const action = texteAction(c);
      if (c.type === "arrivee" && r.resteM <= MAINTENANT_M) {
        principal = _majuscule(action);
        if ((c.raccordPx || 0) / guide.echelle >= RACCORD_MIN_M) {
          sous = _t("guid.bandeau.puisRaccord", { dist: _fmtM(c.raccordPx / guide.echelle) });
        }
      } else if (r.resteM <= MAINTENANT_M) {
        principal = _t("guid.bandeau.maintenant", { action: action });
      } else if (r.resteM > CONTINUER_M && c.type !== "arrivee") {
        principal = _t("guid.bandeau.continuer", { dist: _fmtDirect(r.resteM) });
        sous = _t("guid.bandeau.puis", { action: action });
      } else {
        principal = _t("guid.bandeau.dans", { dist: _fmtDirect(r.resteM), action: action });
      }
      if (!sous && r.suivante) sous = _t("guid.bandeau.puis", { action: texteAction(r.suivante) });
    }
    return { icone: icone, principal: principal, sous: sous, fleche: fleche, actions: actions, picto: picto };
  }

  function _rendu(r) {
    const urgence = !!(_road && _road.urgence);
    const cap = (typeof window.getPlanRelHeading === "function") ? window.getPlanRelHeading() : null;
    const tx = _textes(r, _guide, urgence, cap);
    const resume = _resume(_guide, _road, r.s, r.mode === "rejoindre" ? r.distM : 0, _niveauTracker());
    // Autre sortie proposée : une ligne d'action discrète, touchée = prise (_prendreAlternative).
    if (r.mode === "guide" && _alt.prop) tx.actions = [{ id: "alternative", label: _alt.prop.texte, discret: true }];
    _peindre({ mode: r.mode, icone: tx.icone, principal: tx.principal, sous: tx.sous, actions: tx.actions,
               fleche: tx.fleche, urgence: urgence, picto: tx.picto, s: r.s, sCible: r.sCible, resume: resume });
  }

  // Bandeau peint depuis un état prêt (consigne du suivi : _rendu ; survol de la carte : _renduSurvol). Hébergé (vue
  // 3D), l'état du guidage est tenu mais rien n'est peint : l'hôte peint ce qu'il montre (montrer → _dessiner).
  function _peindre(v) {
    // `s` / `sCible` (px le long du trajet) : position et prochaine consigne, pour les chevrons de la vue 3D.
    _etat = {
      visible: true, mode: v.mode, icone: v.icone, principal: v.principal, sous: v.sous, actions: v.actions || [],
      fleche: v.fleche, urgence: v.urgence, picto: v.picto, s: v.s, sCible: v.sCible, resume: v.resume,
      survol: !!v.commandes
    };
    if (!_hote) _dessiner(v);
  }

  // `v.commandes` (survol de la carte) : boutons { id, label, titre, ico, presse } rendus à la place des actions
  // d'écart ; `v.survol` (survol de la vue 3D, ses commandes sont dans sa barre) ; croix cachée dans les deux cas et
  // en urgence ; `v.danger` : liseré rouge.
  function _dessiner(v) {
    const el = _creerBandeau();
    const icone = v.icone || "", principal = v.principal || "", sous = v.sous || "", actions = v.actions || [];
    const fleche = typeof v.fleche === "number" ? v.fleche : null;
    const picto = v.picto, urgence = !!v.urgence, resume = v.resume || null, commandes = v.commandes || null;
    const evit = !urgence && !commandes && !v.survol && _evitementsPermis(_roadActive());
    const autre = evit && typeof window.ItiAlternative.autreAffiche === "function" &&
      window.ItiAlternative.autreAffiche();
    _vu = { s: v.s, mode: v.mode };
    const cle = [v.mode, icone, principal, sous, fleche, urgence, picto, evit ? "evit" : "", autre ? "autre" : "",
                 actions.map(function(a) { return a.id + ":" + a.label; }).join(), resume ? resume.texte : "",
                 commandes ? commandes.map(function(c) { return c.id + (c.ico || "") + (c.presse ? "*" : ""); }).join() : "",
                 v.danger ? "danger" : "", v.survol ? "survol" : ""].join("|");
    el.style.display = "";
    _majPastille();
    if (cle === _dernierRendu) return;
    _dernierRendu = cle;

    el.classList.toggle("kta-guid-alerte-on", v.mode === "ecart" || v.mode === "demi");
    el.classList.toggle("kta-guid-urgence", urgence);
    el.classList.toggle("kta-guid-survol", !!commandes);
    el.classList.toggle("kta-guid-danger", !!v.danger);
    const ic = el.querySelector(".kta-guid-icone");
    if (picto) ic.innerHTML = picto; else ic.textContent = icone;   // picto : SVG de nombres seuls ou de ktaIcones.js
    ic.style.transform = (fleche !== null) ? "rotate(" + fleche + "deg)" : "";
    el.querySelector(".kta-guid-principal").textContent = principal;
    const sEl = el.querySelector(".kta-guid-sous");
    sEl.textContent = sous;
    sEl.style.display = sous ? "" : "none";
    const corps = el.querySelector(".kta-guid-corps");
    corps.title = _t("guid.bandeau.ouvrir");
    const fermer = el.querySelector(".kta-guid-fermer");
    // Pas de croix en sortie d'urgence, ni pendant un survol (elle couperait le guidage : ■ arrête le survol).
    _croixCachee = !!(urgence || commandes || v.survol);
    fermer.style.display = _croixCachee ? "none" : "";
    fermer.title = _t("guid.bandeau.fermer");
    fermer.setAttribute("aria-label", _t("guid.bandeau.fermer"));
    const ev = el.querySelector(".kta-guid-evitements");
    ev.style.display = evit ? "" : "none";
    ev.title = _t("guid.bandeau.evitements");
    ev.setAttribute("aria-label", _t("guid.bandeau.evitements"));
    // Allumé tant qu'un autre trajet reste dessiné après le choix : la fenêtre propose alors de le masquer.
    ev.setAttribute("aria-pressed", autre ? "true" : "false");
    el.querySelector(".kta-guid-cote").style.display = (_croixCachee && !evit) ? "none" : "";
    _rendreEncart(el.querySelector(".kta-guid-resume"), resume);
    const zone = el.querySelector(".kta-guid-actions");
    if (commandes) _peindreCommandes(zone, commandes);
    else {
      zone.innerHTML = actions.map(function(a, i) {
        return '<button type="button" class="kta-btn ' + (i === 0 && !a.discret ? "kta-btn-primary" : "kta-btn-ghost") +
               ' kta-guid-btn" data-guid-action="' + a.id + '">' + _esc(a.label) + '</button>';
      }).join("");
    }
    _placerToasts();
  }

  // Commandes du survol dans la rangée d'actions du bandeau. Refaites sous le doigt : le focus clavier reste sur le
  // bouton de même identifiant.
  function _peindreCommandes(zone, commandes) {
    const actif = document.activeElement;
    const focus = actif && zone.contains(actif) ? actif.getAttribute("data-guid-survol") : null;
    zone.innerHTML = commandes.map(function(c) {
      return '<button type="button" class="kta-btn kta-btn-ghost kta-guid-btn kta-guid-survol-btn" data-guid-survol="' +
             _esc(c.id) + '" title="' + _esc(c.titre) + '" aria-label="' + _esc(c.titre) + '"' +
             (c.presse === undefined ? "" : ' aria-pressed="' + (c.presse ? "true" : "false") + '"') + '>' +
             (c.ico ? window.ktaIcone(c.ico) : _esc(c.label)) + '</button>';
    }).join("");
    if (focus === null) return;
    const cible = zone.querySelector('[data-guid-survol="' + focus + '"]') || zone.querySelector("[data-guid-survol]");
    if (cible) cible.focus();
  }

  // ── Survol de la carte (itiSurvolCarte.js) ──
  // ⚠️ contrat : tant que le fournisseur posé par G.survol(f) rend un état, le bandeau parle pour LUI — la consigne
  // qu'on lirait à l'abscisse du survol (apercu : ni progression, ni alerte, ni position du tracker touchées), montrée
  // même sans suivi et réglée sur « Jamais », ses commandes à la place des actions d'écart. État du fournisseur :
  // { pos: {x, y}, s, niveau, danger: texte | "", commandes: [...] }, `f.agir(id)` rappelé au clic d'une commande.
  let _survol = null;
  function _survolEtat() {
    if (!_survol) return null;
    try { return _survol() || null; } catch(e) { return null; }
  }

  function _renduSurvol(sv) {
    const ap = apercu(sv.pos, { sPrec: sv.s, niveau: Number.isInteger(sv.niveau) ? sv.niveau : undefined });
    if (!ap || !ap.visible) return false;
    const v = { mode: ap.mode, icone: ap.icone, principal: ap.principal, sous: ap.sous, actions: [], fleche: ap.fleche,
                urgence: false, picto: ap.picto, s: ap.s, sCible: ap.sCible, resume: ap.resume,
                commandes: sv.commandes || [] };
    if (sv.danger) {
      // Danger en tête, la consigne dessous (le guidage ne connaît pas les dangers).
      v.mode = "danger"; v.danger = true; v.sous = ap.principal; v.principal = sv.danger; v.fleche = null;
      v.icone = ""; v.picto = window.ktaIcone("triangle-alert");
    }
    _peindre(v);
    return true;
  }

  function _maj(posForcee) {
    const road = _roadActive();
    if (road !== _road) _reinitialiser(road);
    // Hébergé (vue 3D) : le survol de la carte resté en pause dessous ne parle pas, la vue a le sien.
    const sv = road && !_hote ? _survolEtat() : null;
    if (sv && _renduSurvol(sv)) return;
    const urgence = !!(road && road.urgence);
    // En sortie d'urgence, affiché même réglé sur « Jamais » : l'utilisateur vient de demander le chemin.
    const voulu = !!(road && _guide && (_suiviActif() || _positionConfirmee()) &&
                     (urgence || getPref() === "auto"));
    if (!voulu) { _cacher(); return; }
    const pos = (posForcee && typeof posForcee.x === "number") ? posForcee : _positionTracker();
    if (!pos) { _cacher(); return; }
    const r = _calculer(pos);
    if (!r) { _cacher(); return; }
    _veillerAlternative(r);
    _rendu(r);
    _majPastille();

    // UNE suggestion, la première fois, si les mètres sont approximatifs.
    if (!_smartNav()) {
      // Stockage plein : retenue pour la page, sinon l'astuce reviendrait à chaque position.
      if (_lire(LS_ASTUCE) !== "1") {
        _ecrire(LS_ASTUCE, "1");
        _toast(_t("guid.astuce.smartNav"), "info");
      }
    }
  }

  // Aperçu depuis une position quelconque (vue 3D en mode libre) : la consigne qu'on lirait là, SANS toucher l'état
  // du guidage (progression, alertes, bandeau). Pas d'écart ni de demi-tour (pas d'historique) : loin du trajet,
  // « rejoindre ». `opts.cap` : cap de marche pour la flèche ; `opts.sPrec` : abscisse de l'aperçu précédent,
  // préférée sur un aller-retour (même fenêtre que le guidage) ; `opts.niveau` : niveau de la scène, la position
  // n'est projetée que sur les points du trajet à ce niveau (aucun : visible false, pas de « Rejoindre le tracé »
  // vers un tronçon d'un autre étage). → { visible, masque, apercu, mode, icone, principal, sous, fleche, picto,
  // urgence, s, sCible, distM, capTrajet, resume } ; `capTrajet` : cap du trajet devant `s` (degrés plan,
  // null au bout) ; `resume` : l'encart « reste » (_resume) depuis cette position.
  // visible false sans itinéraire. `masque` : réglé sur « Jamais » hors urgence (le bandeau 2D ne parlerait pas).
  let _apRoad = null, _apGuide = null;
  function apercu(pos, opts) {
    opts = opts || {};
    const road = _roadActive();
    if (!road || !pos || typeof pos.x !== "number" || typeof pos.y !== "number") return { visible: false };
    if (road !== _apRoad || !_apGuide) { _apRoad = road; _apGuide = construire(road); }
    const g = _apGuide;
    if (!g) return { visible: false };
    const e = g.echelle, S = _seuils();
    const niv = Number.isInteger(opts.niveau) ? opts.niveau : null;
    let pr = null;
    if (typeof opts.sPrec === "number") {
      pr = _projeter(g.ch, pos, opts.sPrec - 5 * e, opts.sPrec + 60 * e, niv);
      if (pr && pr.dist > S.horsM * e) pr = null;
    }
    const prG = _projeter(g.ch, pos, undefined, undefined, niv);
    if (!pr || (prG && prG.dist < pr.dist - S.surM * e)) pr = prG;
    if (!pr) return { visible: false };
    const distM = pr.dist / e;
    let c = _consigneApres(g, pr.s);
    // Déjà au niveau d'arrivée d'une consigne de niveau (on vient de passer) : elle est faite, la suivante parle.
    // Une consigne de plus par tour : borné par leur nombre.
    const auNiveau = function (cc) { return niv !== null && cc.consigne.type === "niveau" && cc.consigne.vers === niv; };
    for (let k = 0; k < g.consignes.length && c.suivante && auNiveau(c); k++) {
      c = _consigneApres(g, c.s + 0.5 * e + 1e-6);
    }
    const r = distM > S.surM
      ? { mode: "rejoindre", distM: distM, cible: { x: pr.x, y: pr.y }, pos: pos }
      : { mode: "guide", distM: distM, consigne: c.consigne, suivante: c.suivante, resteM: (c.s - pr.s) / e };
    const urgence = !!road.urgence;
    const tx = _textes(r, g, urgence, typeof opts.cap === "number" ? opts.cap : null);
    return {
      visible: true, masque: !urgence && getPref() !== "auto", apercu: true, mode: r.mode, icone: tx.icone,
      principal: tx.principal, sous: tx.sous, fleche: tx.fleche, picto: tx.picto, urgence: urgence,
      s: pr.s, sCible: c.s, distM: distM, capTrajet: _capEntre(g.ch, pr.s, pr.s + Math.max(3, FENETRE_M * e)),
      resume: _resume(g, road, pr.s, r.mode === "rejoindre" ? distM : 0, niv)
    };
  }

  // ── Bandeau hébergé par la vue 3D ──
  // ⚠️ contrat : la vue 3D ne fabrique pas de bandeau, elle PLACE celui-ci. heberger({ parent, classe, feuille, agir,
  // maj }) le déplace au bout de `parent` (classe de placement ajoutée), caché jusqu'au premier montrer ; heberger(null)
  // le rend au <body>, classe et `top` posés par l'hôte retirés, et la carte reprend la main aussitôt. Pendant
  // l'hébergement, l'état du guidage (etat(), écran XL) suit toujours le tracker ; le bandeau montre ce que l'hôte
  // donne. Consigne touchée : hote.feuille() ; bouton d'écart : hote.agir(id) ; croix touchée : « Jamais » et toast
  // comme en 2D, puis hote.maj(). → l'élément du bandeau.
  function heberger(hote) {
    const el = _creerBandeau();
    _dernierRendu = "";
    if (_hote && _hote.classe) el.classList.remove(_hote.classe);
    if (hote && hote.parent) {
      _hote = hote;
      if (hote.classe) el.classList.add(hote.classe);
      el.style.display = "none";
      hote.parent.appendChild(el);
      _placerToasts();   // la vue 3D place elle-même la pile (--kta-v3d-sous-haut)
      return el;
    }
    _hote = null;
    el.style.removeProperty("top");
    document.body.appendChild(el);
    _maj();
    return el;
  }

  // Consigne montrée par l'hôte (même forme que l'état du guidage : mode, icone, principal, sous, fleche, picto,
  // actions, resume, urgence ; `danger`, `survol`), ou null. ⚠️ contrat (décision produit) : réglé sur « Jamais »,
  // rien n'est montré, sauf un guidage d'urgence ou un survol (comme en 2D). → true si le bandeau est montré.
  function montrer(v) {
    if (!_hote) return false;
    const el = _creerBandeau();
    if (!v || v.visible === false || (!v.urgence && !v.survol && getPref() !== "auto")) {
      el.style.display = "none";
      _dernierRendu = "";
      _majPastille();
      return false;
    }
    _dessiner(v);
    return true;
  }

  function onPosition(pos) {
    try { _maj(pos); } catch(e) { console.warn("[ItiGuidage] mise à jour échouée :", e); }
  }

  let _battement = null;
  function _demarrer() {
    if (_battement) return;
    _battement = setInterval(function() { try { _maj(); } catch(e) {} }, 1000);
  }
  if (typeof document !== "undefined" && document.addEventListener) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", _demarrer);
    else _demarrer();
  }

  // ── Export ──
  G.construire           = construire;
  G.projeter             = function(guide, p, sMin, sMax, niveau) {
    return guide ? _projeter(guide.ch, p, sMin, sMax, niveau) : null;
  };
  G.pointA               = function(guide, s) { return guide ? _pointA(guide.ch, s) : null; };
  G.texteAction          = texteAction;
  G.icone                = _icone;
  G.majuscule            = _majuscule;
  G.pictoSvg             = _pictoSvg;
  G.longueurRaccordsPx   = longueurRaccordsPx;
  G.alerteRaccord        = alerteRaccord;
  G.texteAlerteRaccord   = texteAlerteRaccord;
  G.ouvrirFeuilleDeRoute = ouvrirFeuilleDeRoute;
  G.RACCORD_ALERTE_M     = RACCORD_ALERTE_M;
  G.onPosition           = onPosition;          // tracking.js > updateMap
  G.rafraichir           = function() { _maj(); };
  G.etat                 = function() { return Object.assign({}, _etat); };   // lu par l'écran XL et la vue 3D
  G.apercu               = apercu;                       // vue 3D, mode libre : consigne sans toucher l'état
  G.getPref              = getPref;
  G.agir                 = _action;                      // "recalculer" | "ici" | "ignorer" (boutons d'écart)
  G.setPref              = setPref;
  G.rendreEncart         = _rendreEncart;                // même encart dans la vue 3D et l'écran XL
  // Survol de la carte : fournisseur d'état (ou null pour rendre la main au guidage), cf _renduSurvol.
  G.survol               = function(f) { _survol = (typeof f === "function") ? f : null; _dernierRendu = ""; _maj(); };
  G.heberger             = heberger;                     // vue 3D : le bandeau posé chez elle (null : rendu)
  G.montrer              = montrer;                      // vue 3D : ce que le bandeau hébergé dit
  G.ouvrirEvitements     = function() { _ouvrirEvitements(true); };   // bouton sous la croix (checkups)

  window.ItiGuidage = G;
  console.log("[ItiGuidage] Module chargé");
})();
