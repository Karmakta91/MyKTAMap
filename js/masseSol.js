/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// masseSol.js — sol d'une masse au sol (zone `masse-sol` : « Sol relevé » / « Sol abaissé » de la barre), une seule
// règle pour la vue 3D, la fiche de la carte et l'itinéraire.
// Expose window.KtaMasseSol :
//   PAS (m, maille des maillages et des morceaux de ruban), PENTE (tan 30°, seuil de raideur lisible) ;
//   sol(m, x, z) → sol (m, signé comme m.H) en un point du contour ; m = { ring, H, rampes } ;
//   atteinte(m) → hauteur la plus haute (ou profondeur la plus basse) que le sol atteint dans la zone (signée) ;
//   anneau(points, sc) → contour en m, sens positif (celui de vue3d.js > _anneau) ;
//   masse(zone, sc, H) → { ring, H, rampes, ouverts: [] } | null (les 4e et 5e paramètres d'avant sont ignorés) ;
//   masseCarte(zone) → { m, h, sc } d'après la hauteur du niveau (fiche, itinéraire : pathfinder.js > _masseDuPlan) ;
//   atteinteZone(zone) → { atteinte, H } (m, signés) ;
//   TYPES_PENTES, pentesPermises(zone) → la zone peut-elle porter des pentes posées (masse au sol, eau) ;
//   clePente(zone, k) → clé du texte `k` de la saisie des pentes (« masseSol.rampe.k », ou sa variante de l'eau) ;
//   BERGE_EAU, bergeEau(prof) → berge d'une eau (profondeur par cran, longueur de berge pour `prof` m) ;
//   rampesValides(zone) → indices des bords bas (`zone.rampes` = [{ bord, fin? }], un bord au plus une fois) ;
//   suivreBords(zone, op, i, n) → les rampes suivent leur segment quand le contour change d'indices ;
//   rampes(zone, sc) → [{ bord, ax, az, bx, bz, nx, nz, L, fin }] (m) ;
//   chevrons(zone, sc) → [[{ x, y }…]] (px du plan) : chevrons de pente et marque de fin ;
//   debouche(zone) → { niveau, dessous, profondeur } | null : sol abaissé qui débouche (contrat plus bas), aussi
//   window.ktaDeboucheZone ; niveauDessous(n) ; raccordDebouche(zone) → tracé jonction qui le relie | null ;
//   proposerRaccord(zone) → tracé jonction proposé ; marquesDebouche(zone, sc) → flèche ↓ et ancre de l'étiquette ;
//   releveDessous(zone) → quelque chose de relevé au niveau du dessous sous le contour (sinon puits borgne) ;
//   titre(zone) → « Sol relevé » / « Sol abaissé » (titre de sa fiche), ou le nom donné au type dans la légende ;
//   decouper(A, B) → { dedans, dehors } : découpe exacte de deux contours (m) ; ponts(ring) → ses allers-retours.
// ⚠️ contrat (décision produit, révision du 15/11/2026, docs/ETUDE_REMBLAIS.md) : SANS rampe, la masse est à pleine
// hauteur du cran partout (sol = H dans tout le contour), ses bords sont des FRONTS verticaux (vue3d.js >
// _masseBloque : monter bloqué, descendre = chute). Une RAMPE monte linéairement de son bord bas (0) jusqu'à sa fin
// (|H|) puis reste plate au cran : fin = projection de `fin` ({ x, y } px du plan, facultative) sur l'axe
// perpendiculaire
// au bord bas, sinon le point du contour le plus loin dans cet axe. Le sol est le MINIMUM des profils de toutes les
// rampes, plafonné au cran (on monte par n'importe laquelle) ; négatif : la même chose en descente.
// La vue 3D (vue3d.js > _masseDe, _solMasseDe), la fiche (utils.js > _combleHtml) et l'itinéraire lisent ces
// fonctions, jamais une copie. ⚠️ contrat : une zone `eau` porte les mêmes `rampes` (saisie, chevrons, suivi des
// bords, échanges : pentesPermises) ; leur profil est celui de l'eau (vue3dEau.js > _pentesEau), pas `sol`.
// Garde-fou : scripts/smoke/checkup-vue-3d.js > sectionMasseSol, sectionEauPentes, check-masse-sol.js.
(function () {
  "use strict";
  const PENTE = Math.tan(30 * Math.PI / 180), PAS = 0.5;

  function _dans(ring, x, z) {
    let r = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const p = ring[i], q = ring[j];
      if ((p[1] > z) !== (q[1] > z) && x < (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]) + p[0]) r = !r;
    }
    return r;
  }

  function sol(m, x, z) {
    const a = Math.abs(m.H);
    if (!m.rampes || !m.rampes.length) return m.H;
    let v = a;
    for (let i = 0; i < m.rampes.length; i++) {
      const r = m.rampes[i], t = ((x - r.ax) * r.nx + (z - r.az) * r.nz) / r.L;
      v = Math.min(v, a * Math.max(0, Math.min(1, t)));
    }
    return m.H < 0 ? -v : v;
  }

  // Sans rampe : le cran. Avec rampes : le plus haut du minimum des profils, sur une grille (au plus ~10 000 points).
  function atteinte(m) {
    if (!m || !m.ring || m.ring.length < 3) return 0;
    if (!m.rampes || !m.rampes.length) return m.H;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    m.ring.forEach(function (q) {
      x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]);
    });
    const w = x1 - x0, d = z1 - z0;
    const pas = Math.max(0.02, Math.min(Math.min(w, d) / 40, Math.sqrt(w * d / 10000)));
    let hMax = 0;
    for (let x = x0 + pas / 2; x < x1; x += pas) {
      for (let z = z0 + pas / 2; z < z1; z += pas) {
        if (_dans(m.ring, x, z)) hMax = Math.max(hMax, Math.abs(sol(m, x, z)));
      }
    }
    return m.H < 0 ? -hMax : hMax;
  }

  function anneau(points, sc) {
    const out = [];
    (points || []).forEach(function (p) {
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
      const x = p.x / sc, z = p.y / sc, der = out[out.length - 1];
      if (der && Math.abs(der[0] - x) < 1e-6 && Math.abs(der[1] - z) < 1e-6) return;
      out.push([x, z]);
    });
    if (out.length > 2 && Math.abs(out[0][0] - out[out.length - 1][0]) < 1e-6 &&
        Math.abs(out[0][1] - out[out.length - 1][1]) < 1e-6) out.pop();
    let aire = 0;
    for (let i = 0, j = out.length - 1; i < out.length; j = i++) aire += out[j][0] * out[i][1] - out[i][0] * out[j][1];
    if (aire < 0) out.reverse();
    return out;
  }

  // Types de zone dont les bords portent des pentes posées à la main : la masse au sol (rampe qui monte ou descend au
  // cran) et l'eau (berge douce jusqu'au fond, ses autres bords à pic : vue3dEau.js). La fiche, la carte, les échanges
  // et la vue 3D lisent cette liste, jamais un type écrit en dur.
  const TYPES_PENTES = ["masse-sol", "eau"];
  function pentesPermises(zone) { return !!zone && TYPES_PENTES.indexOf(zone.type) >= 0; }
  // Textes de la saisie qui changent pour une eau (la pente y descend jusqu'au fond, ses autres bords sont à pic) ;
  // les autres sont ceux de la masse au sol.
  const CLES_EAU = { aucune: "eau.pente.aucune", aPic: "eau.pente.aPic", ligne: "eau.pente.ligne",
    bandeau: "eau.pente.bandeau", bandeauFin: "eau.pente.bandeauFin", sansFin: "eau.pente.sansFin",
    finRetirer: "eau.pente.finRetirer", finRetiree: "eau.pente.finRetiree" };
  function clePente(zone, k) { return (zone && zone.type === "eau" && CLES_EAU[k]) || "masseSol.rampe." + k; }

  // ⚠️ contrat — berge d'une eau (vue3dEau.js > EAU, qui lit cette table) : profondeur par cran (m), pente la plus
  // forte du S (°), forme du S ; longueur de berge = forme × profondeur / tan(pente). Seule source : la vue 3D (fond,
  // pente posée sans fin) et les chevrons de la carte d'une pente d'eau sans fin (posés sur cette longueur).
  const BERGE_EAU = { prof: { flaque: 0.15, genoux: 0.6, profonde: 1.5, noyee: 1.5 }, pente: 18, forme: 1.5 };
  function bergeEau(prof) { return BERGE_EAU.forme * prof / Math.tan(BERGE_EAU.pente * Math.PI / 180); }

  // Bords bas valides d'une zone (entiers dans [0, nombre de sommets[, chacun une fois), triés.
  function rampesValides(zone) {
    const n = zone && Array.isArray(zone.points) ? zone.points.length : 0, vus = {};
    if (!zone || !Array.isArray(zone.rampes) || n < 3) return [];
    return zone.rampes.map(function (r) { return r && r.bord; }).filter(function (b) {
      if (!Number.isInteger(b) || b < 0 || b >= n || vus[b]) return false;
      vus[b] = true;
      return true;
    }).sort(function (a, b) { return a - b; });
  }

  // ⚠️ contrat : une rampe suit SON segment quand un sommet entre ou sort du contour (n = nombre de points AVANT le
  // changement, i = indice du sommet) ; à appeler à chaque écriture qui décale les indices (ajusterSommets.js,
  // tableEditor.js > dédoublonnage), avant l'entrée ⏪ (qui garde l'objet entier, rampes comprises).
  //   "insere"  : sommet posé à l'indice i, sur le côté i − 1 → i : les bords ≥ i avancent d'un ; le côté coupé garde
  //               sa rampe sur sa première moitié ;
  //   "retire"  : sommet i supprimé : ses deux côtés disparaissent (i − 1 et i, modulo n), leurs rampes avec ; les
  //               bords > i reculent d'un ;
  //   "doublon" : sommet i, confondu avec i − 1, retiré : seul le côté nul i − 1 disparaît ; les bords ≥ i reculent.
  // La fin d'une rampe, en coordonnées du plan, ne bouge pas (décision produit). Rampes vides : champ retiré.
  // → true si `zone.rampes` a changé.
  function suivreBords(zone, op, i, n) {
    if (!zone || !Array.isArray(zone.rampes) || !Number.isInteger(i) || !Number.isInteger(n) || n < 1) return false;
    const avant = JSON.stringify(zone.rampes), out = [];
    zone.rampes.forEach(function (r) {
      if (!r || !Number.isInteger(r.bord)) return;
      let b = r.bord;
      if (op === "insere") {
        if (b >= i) b++;
      } else if (op === "retire") {
        if (b === i || b === (i - 1 + n) % n) return;
        if (b > i) b--;
      } else if (op === "doublon") {
        if (b === (i - 1 + n) % n) return;
        if (b >= i) b--;
      } else return out.push(r);
      out.push(Object.assign({}, r, { bord: b }));
    });
    if (out.length) zone.rampes = out;
    else delete zone.rampes;
    return JSON.stringify(zone.rampes || []) !== avant;
  }

  // Fin d'une rampe (première entrée de ce bord) : { x, y } px du plan, ou null.
  function _fin(zone, b) {
    const e = (zone.rampes || []).filter(function (r) { return r && r.bord === b; })[0];
    const f = e && e.fin;
    return f && Number.isFinite(f.x) && Number.isFinite(f.y) ? { x: f.x, y: f.y } : null;
  }

  // Rampes en mètres : bord bas (sommets b et b + 1 du contour tel qu'il est enregistré), normale tournée vers
  // l'intérieur, longueur L de la montée = projection de la fin sur l'axe (au moins 5 cm), sinon le sommet du contour
  // le plus loin dans cet axe ; `fin` : la fin vient de la donnée.
  function rampes(zone, sc) {
    const ring = anneau(zone && zone.points, sc), out = [];
    if (ring.length < 3) return out;
    rampesValides(zone).forEach(function (b) {
      const P = zone.points, p = P[b], q = P[(b + 1) % P.length];
      if (!p || !q) return;
      const ax = p.x / sc, az = p.y / sc, bx = q.x / sc, bz = q.y / sc, l = Math.hypot(bx - ax, bz - az);
      if (l < 1e-6) return;
      let nx = -(bz - az) / l, nz = (bx - ax) / l;
      if (!_dans(ring, (ax + bx) / 2 + nx * 0.01, (az + bz) / 2 + nz * 0.01)) { nx = -nx; nz = -nz; }
      const f = _fin(zone, b);
      let L = 0;
      if (f) L = Math.max(0.05, (f.x / sc - ax) * nx + (f.y / sc - az) * nz);
      else ring.forEach(function (v) { L = Math.max(L, (v[0] - ax) * nx + (v[1] - az) * nz); });
      if (L > 1e-3) out.push({ bord: b, ax: ax, az: az, bx: bx, bz: bz, nx: nx, nz: nz, L: L, fin: !!f });
    });
    return out;
  }

  // Chevrons de pente d'une zone (carte) : pour chaque rampe, des « ^ » pointés vers le haut de la pente, sur la seule
  // longueur de pente (rangées le long de l'axe, une tous les ~4 m, 1 à 4 ; colonnes le long du bord bas, une tous les
  // ~4 m, 1 à 5), gardés dans le contour ; une rampe à fin a en plus un trait de fin (parallèle au bord bas, à L, pris
  // dans le contour) → polylignes en px du plan. Eau : pointés vers le fond ; sans fin, sur la berge de son cran
  // (bergeEau ; sans cran, une flaque), comme en 3D.
  function chevrons(zone, sc) {
    const ring = anneau(zone && zone.points, sc), out = [];
    const cran = zone && zone.type === "eau" && typeof window.ktaProfondeurEau === "function"
      ? window.ktaProfondeurEau(zone) || "flaque" : null;
    rampes(zone, sc).forEach(function (r) {
      if (cran && !r.fin) r = Object.assign({}, r, { L: bergeEau(BERGE_EAU.prof[cran] || BERGE_EAU.prof.flaque) });
      const w = Math.hypot(r.bx - r.ax, r.bz - r.az), ux = (r.bx - r.ax) / w, uz = (r.bz - r.az) / w;
      const nr = Math.max(1, Math.min(4, Math.round(r.L / 4))), nc = Math.max(1, Math.min(5, Math.round(w / 4)));
      const t = Math.max(0.4, Math.min(2.5, Math.min(r.L / nr, w / nc) * 0.6));
      for (let i = 0; i < nr; i++) {
        for (let j = 0; j < nc; j++) {
          const d = r.L * (i + 0.5) / nr, c = w * (j + 0.5) / nc;
          const cx = r.ax + ux * c + r.nx * d, cz = r.az + uz * c + r.nz * d;
          const pts = [
            [cx - ux * t / 2 - r.nx * t / 4, cz - uz * t / 2 - r.nz * t / 4],
            [cx + r.nx * t / 4, cz + r.nz * t / 4],
            [cx + ux * t / 2 - r.nx * t / 4, cz + uz * t / 2 - r.nz * t / 4]
          ];
          if (!pts.every(function (q) { return _dans(ring, q[0], q[1]); })) continue;
          out.push(pts.map(function (q) { return { x: q[0] * sc, y: q[1] * sc }; }));
        }
      }
      if (!r.fin) return;
      // Trait de fin : la parallèle au bord bas à L, morceaux pris dans le contour (40 pas sur toute la largeur de la
      // zone, prolongée de part et d'autre du bord).
      let a0 = Infinity, a1 = -Infinity;
      ring.forEach(function (v) {
        const s = (v[0] - r.ax) * ux + (v[1] - r.az) * uz;
        a0 = Math.min(a0, s); a1 = Math.max(a1, s);
      });
      const k = 40, pt = function (s) { return [r.ax + ux * s + r.nx * r.L, r.az + uz * s + r.nz * r.L]; };
      let cur = null;
      for (let i = 0; i < k; i++) {
        const s0 = a0 + (a1 - a0) * i / k, s1 = a0 + (a1 - a0) * (i + 1) / k, mi = pt((s0 + s1) / 2);
        if (_dans(ring, mi[0], mi[1])) {
          if (!cur) cur = [pt(s0)];
          cur.push(pt(s1));
        } else if (cur) { out.push(cur.map(function (q) { return { x: q[0] * sc, y: q[1] * sc }; })); cur = null; }
      }
      if (cur) out.push(cur.map(function (q) { return { x: q[0] * sc, y: q[1] * sc }; }));
    });
    return out;
  }

  // Masse en mètres. `ouverts` reste vide (plus de talus automatique) ; les 4e et 5e paramètres d'avant (sonde des
  // bords, autres masses) sont ignorés : pathfinder.js les passe encore.
  function masse(zone, sc, H) {
    const ring = anneau(zone && zone.points, sc);
    if (ring.length < 3) return null;
    return { ring: ring, H: H, ouverts: [], fermes: 0, rampes: rampes(zone, sc) };
  }

  // ── Sol abaissé qui débouche sur le niveau du dessous ──────────────────────────────────────────────────────────
  // ⚠️ contrat (décision produit) : `debouche: true` sur une zone `masse-sol` de part NÉGATIVE, posée sur UN niveau
  // d'un plan multi-niveau : son sol descend jusqu'au sol du niveau du dessous (le plus grand numéro de niveau du plan
  // sous le sien) et le plafond de celui-ci s'ouvre sur son contour. Profondeur = dénivelé des deux sols
  // (galerieEmprise.js > denivele : sols saisis, sinon hauteur du niveau du dessous + plancher réglé), à la place de
  // la part × hauteur. Champ absent, part positive, zone sur plusieurs niveaux, plan à un niveau, aucun niveau dessous
  // ou dénivelé nul : null, la zone reste un sol abaissé ordinaire (aucun plan existant ne change). Personne ne relit
  // `debouche` en direct : carte, fiche, exports, vue 3D, Vérifier le plan passent par ici.
  // L'itinéraire ne change de niveau que par un tracé jonction (raccordDebouche) : sans lui, pas de passage.
  function _niveauxDuPlan() {
    const c = window.APP_CONFIG || {};
    return c.multiLevel === true && Array.isArray(c.availableLevels) ? c.availableLevels.filter(Number.isInteger) : [];
  }

  function niveauDessous(n) {
    let best = null;
    _niveauxDuPlan().forEach(function (v) { if (v < n && (best === null || v > best)) best = v; });
    return best;
  }

  function debouche(zone) {
    if (!zone || zone.type !== "masse-sol" || zone.debouche !== true) return null;
    if (typeof window.ktaCombleZone !== "function" || !(window.ktaCombleZone(zone) < 0)) return null;
    const nv = typeof window.ktaNiveauxObjet === "function" ? window.ktaNiveauxObjet(zone)
      : [Number.isInteger(zone.level) ? zone.level : 0];
    if (nv.length !== 1) return null;
    const dessous = niveauDessous(nv[0]), G = window.KtaGalerie;
    if (dessous === null) return null;
    const d = G && typeof G.denivele === "function" ? G.denivele(dessous, nv[0]) : null;
    if (d !== null && !(d > 0.05)) return null;
    return { niveau: nv[0], dessous: dessous, profondeur: d };
  }

  function _dansPx(pts, x, y) {
    let r = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const p = pts[i], q = pts[j];
      if ((p.y > y) !== (q.y > y) && x < (q.x - p.x) * (y - p.y) / (q.y - p.y) + p.x) r = !r;
    }
    return r;
  }
  function _croise(a, b, c, d) {
    const o = function (p, q, r) { return (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); };
    const o1 = o(a, b, c), o2 = o(a, b, d), o3 = o(c, d, a), o4 = o(c, d, b);
    return ((o1 > 0) !== (o2 > 0)) && ((o3 > 0) !== (o4 > 0));
  }
  function _traces() {
    const lire = function (f) { try { return (typeof f === "function" ? f() : []) || []; } catch (e) { return []; } };
    return lire(window.getRoads).concat(lire(window.getAllEmbeddedRoads));
  }

  // Tracé `r` raccord du débouché `d` de `zone` : tracé jonction entre ses deux niveaux dont un sommet est dans le
  // contour ou dont un segment le coupe.
  function estRaccord(r, zone, d) {
    if (!r || r.type !== "jonction" || r._preview || !d) return false;
    if (!Array.isArray(r.points) || r.points.length < 2) return false;
    const a = r.fromLevel, b = r.toLevel;
    if (!((a === d.niveau && b === d.dessous) || (a === d.dessous && b === d.niveau))) return false;
    const P = zone.points || [];
    return P.length >= 3 && _touche(r.points, P, false);
  }

  // Un sommet de la ligne ou du contour `pts` est dans le contour `P`, ou un de ses segments le coupe (px du plan).
  function _touche(pts, P, ferme) {
    const n = pts.length, k = ferme ? n : n - 1;
    for (let i = 0; i < n; i++) {
      const q = pts[i];
      if (q && _dansPx(P, q.x, q.y)) return true;
    }
    for (let i = 0; i < k; i++) {
      for (let j = 0; j < P.length; j++) {
        if (_croise(pts[i], pts[(i + 1) % n], P[j], P[(j + 1) % P.length])) return true;
      }
    }
    return false;
  }

  // ⚠️ contrat (décision produit) : y a-t-il quelque chose de RELEVÉ au niveau du dessous sous le contour d'un sol
  // abaissé qui débouche ? Un seul recouvrement suffit, sans seuil, et un niveau relevé en structures seules (aucun
  // tracé) compte autant qu'un autre : un tracé de ce niveau (hors tracé jonction : le raccord ne prouve rien) dont un
  // sommet est dans le contour ou qui le coupe ; une zone de ce niveau qui recoupe le contour ou le contient ; une
  // structure de ce niveau (pilier, mur, front, arc, type perso ; session et calques) qui le recoupe, le contient
  // ou passe à moins de RELEVE.proche m de lui (le vide entre des piliers est relevé par eux : des rangées espacées
  // de 5 à 7 m laissent tout point d'une chambre à moins de cette distance) ; l'emprise des galeries de ce niveau
  // (galerieEmprise.js > dedans) SONDÉE SUR TOUTE LA SURFACE (grille de RELEVE.pas m, RELEVE.max sondes de côté au
  // plus, sommets, milieux des côtés et centre compris). Sans rien : le trou s'arrête dans la roche (puits borgne) —
  // la fiche, Vérifier le plan et la vue 3D lisent cette seule règle. `sources` (facultatif) :
  // { traces, zones, structures } à lire à la place de la session et des calques. → true | false, null si la zone
  // ne débouche pas.
  const RELEVE = { pas: 0.5, max: 48, proche: 10 };
  // Plus petite distance (px) entre la ligne ou le contour `A` (fermé si `fermeA`) et le contour fermé `B`, qui ne
  // se croisent pas : celle d'un sommet de l'un à un côté de l'autre.
  function _ecart(A, fermeA, B) {
    const d2 = function (p, a, b) {
      const vx = b.x - a.x, vy = b.y - a.y, l = vx * vx + vy * vy;
      const t = l > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l)) : 0;
      const dx = p.x - a.x - t * vx, dy = p.y - a.y - t * vy;
      return dx * dx + dy * dy;
    };
    let m = Infinity;
    const na = fermeA ? A.length : A.length - 1;
    for (let i = 0; i < A.length; i++) {
      for (let j = 0; j < B.length; j++) m = Math.min(m, d2(A[i], B[j], B[(j + 1) % B.length]));
    }
    for (let j = 0; j < B.length; j++) {
      for (let i = 0; i < na; i++) m = Math.min(m, d2(B[j], A[i], A[(i + 1) % A.length]));
    }
    return Math.sqrt(m);
  }
  function releveDessous(zone, sources) {
    const d = debouche(zone);
    if (!d) return null;
    const P = zone.points || [], src = sources || {};
    if (P.length < 3) return false;
    const lire = function (f) { try { return (typeof f === "function" ? f() : []) || []; } catch (e) { return []; } };
    const niv = function (o) { return Number.isInteger(o.level) ? o.level : 0; };
    const traces = src.traces || _traces();
    for (let i = 0; i < traces.length; i++) {
      const r = traces[i];
      if (!r || r._preview || r.type === "jonction" || r.type === "itinerary" || niv(r) !== d.dessous) continue;
      if (Array.isArray(r.points) && r.points.length >= 2 && _touche(r.points, P, false)) return true;
    }
    const sc = Number((window.APP_CONFIG || {}).scale), marge = sc > 0 ? RELEVE.proche * sc : 0;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    P.forEach(function (q) {
      x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
    });
    const structures = src.structures || lire(window.getStructures).concat(lire(window.getAllEmbeddedStructures));
    for (let i = 0; i < structures.length; i++) {
      const s = structures[i];
      if (!s || !Array.isArray(s.points) || s.points.length < 2 || niv(s) !== d.dessous) continue;
      const ferme = s.points.length > 2;
      if (_touche(s.points, P, ferme) || (ferme && _dansPx(s.points, P[0].x, P[0].y))) return true;
      if (!s.points.some(function (q) {
        return q && q.x >= x0 - marge && q.x <= x1 + marge && q.y >= y0 - marge && q.y <= y1 + marge;
      })) continue;
      if (_ecart(s.points, ferme, P) <= marge) return true;
    }
    const zones = src.zones || lire(window.getZones).concat(lire(window.getAllEmbeddedZones));
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      if (!z || z === zone || !Array.isArray(z.points) || z.points.length < 3) continue;
      const nv = typeof window.ktaNiveauxObjet === "function" ? window.ktaNiveauxObjet(z) : [niv(z)];
      if (nv.indexOf(d.dessous) < 0) continue;
      if (_touche(z.points, P, true) || _dansPx(z.points, P[0].x, P[0].y)) return true;
    }
    const G = window.KtaGalerie;
    if (G && typeof G.dedans === "function") {
      const c = _centre(zone), sondes = c ? [c] : [];
      P.forEach(function (q, i) {
        const s = P[(i + 1) % P.length];
        sondes.push(q, { x: (q.x + s.x) / 2, y: (q.y + s.y) / 2 });
      });
      const pas = Math.max(sc > 0 ? RELEVE.pas * sc : 0, (x1 - x0) / RELEVE.max, (y1 - y0) / RELEVE.max, 1e-6);
      for (let x = x0 + pas / 2; x < x1; x += pas) {
        for (let y = y0 + pas / 2; y < y1; y += pas) if (_dansPx(P, x, y)) sondes.push({ x: x, y: y });
      }
      for (let i = 0; i < sondes.length; i++) {
        try { if (G.dedans(sondes[i].x, sondes[i].y, d.dessous)) return true; } catch (e) { break; }
      }
    }
    return false;
  }

  // Raccord d'un sol abaissé qui débouche (session et calques), ou null : le tracé jonction qui le relie, sinon le
  // POI de passage posé dans son contour (poiRaccord). `traces`, `points` (facultatifs) : les listes à lire.
  function raccordDebouche(zone, traces, points) {
    const d = debouche(zone);
    if (!d) return null;
    const l = traces || _traces();
    for (let i = 0; i < l.length; i++) if (estRaccord(l[i], zone, d)) return l[i];
    return poiRaccord(zone, points);
  }

  // ⚠️ contrat (décision produit) : un POI de passage entre niveaux AVEC moyen (escalier, puits à échelons, puits
  // sans échelon : KtaPoiJonction.TAGS_ENTRE_NIVEAUX ; jamais un puits d'aération ni un accès de surface) posé DANS
  // le contour d'un sol abaissé qui débouche, à l'un de ses deux niveaux, est raccordé d'office aux deux : la zone
  // sert de raccord, sans tracé à valider et sans le rayon des raccords. poiJonction.js (niveaux, accroches) lit
  // cette règle : la vue 3D (🪜), l'itinéraire, la fiche et Vérifier le plan (C13) la suivent. Hors d'un débouché,
  // rien ne change pour un POI de passage.
  function _poiDansDebouche(p, zone, d) {
    const J = window.KtaPoiJonction, tag = p && Array.isArray(p.tags) && p.tags[0] ? String(p.tags[0]) : "";
    if (!J || !tag || J.TAGS_ENTRE_NIVEAUX.indexOf(tag) < 0 || !J.moyen(tag)) return false;
    if (typeof p.x !== "number" || typeof p.y !== "number") return false;
    const nv = [Number.isInteger(p.level) ? p.level : 0].concat(Array.isArray(p.niveaux) ? p.niveaux : []);
    if (nv.indexOf(d.niveau) < 0 && nv.indexOf(d.dessous) < 0) return false;
    const P = zone.points || [];
    return P.length >= 3 && _dansPx(P, p.x, p.y);
  }
  function _points() {
    const lire = function (f) { try { return (typeof f === "function" ? f() : []) || []; } catch (e) { return []; } };
    return lire(window.getEditorPoints).concat(lire(window.getAllEmbeddedPoints));
  }

  // POI de passage qui raccorde le débouché de `zone` (contrat ci-dessus), ou null.
  function poiRaccord(zone, points) {
    const d = debouche(zone);
    if (!d) return null;
    const l = points || _points();
    for (let i = 0; i < l.length; i++) if (l[i] && _poiDansDebouche(l[i], zone, d)) return l[i];
    return null;
  }

  // Débouché dont le POI `p` est le raccord, parmi `zones` (session et calques par défaut) → { zone, d } | null.
  function deboucheDuPoi(p, zones) {
    const J = window.KtaPoiJonction, tag = p && Array.isArray(p.tags) && p.tags[0] ? String(p.tags[0]) : "";
    if (!J || !tag || J.TAGS_ENTRE_NIVEAUX.indexOf(tag) < 0) return null;
    const lire = function (f) { try { return (typeof f === "function" ? f() : []) || []; } catch (e) { return []; } };
    const l = zones || lire(window.getZones).concat(lire(window.getAllEmbeddedZones));
    for (let i = 0; i < l.length; i++) {
      if (!l[i] || l[i].debouche !== true) continue;
      const d = debouche(l[i]);
      if (d && _poiDansDebouche(p, l[i], d)) return { zone: l[i], d: d };
    }
    return null;
  }

  // Raccords d'itinéraire du POI `p` qui raccorde le débouché { zone, d } : à chacun des deux niveaux, le point d'une
  // galerie tracée le plus proche du POI, parmi les galeries qui passent dans le contour ou à moins du rayon des
  // raccords (poiJonction.js > rayon) de lui — la distance se compte depuis la ZONE, pas depuis le POI. Un niveau
  // sans galerie à portée n'a pas de raccord : l'itinéraire ne circule que sur des tracés. → [{ level, x, y }].
  function accrochesPoi(p, zone, d) {
    const J = window.KtaPoiJonction, P = zone.points || [], out = [];
    const marge = J && typeof J.rayon === "function" ? J.rayon().px : 0;
    const traces = _traces();
    [d.niveau, d.dessous].forEach(function (n) {
      let best = null;
      traces.forEach(function (r) {
        if (!r || r._preview || r.type === "jonction" || r.type === "itinerary") return;
        if ((Number.isInteger(r.level) ? r.level : 0) !== n || !Array.isArray(r.points)) return;
        for (let i = 0; i + 1 < r.points.length; i++) {
          const a = r.points[i], b = r.points[i + 1], vx = b.x - a.x, vy = b.y - a.y, l = vx * vx + vy * vy;
          const t = l > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l)) : 0;
          const q = { x: a.x + t * vx, y: a.y + t * vy }, dist = Math.hypot(q.x - p.x, q.y - p.y);
          if (best && dist >= best.d) continue;
          if (!_dansPx(P, q.x, q.y) && _ecart([q, q], false, P) > marge) continue;
          best = { level: n, x: q.x, y: q.y, d: dist };
        }
      });
      if (best) out.push({ level: n, x: best.x, y: best.y });
    });
    return out;
  }

  // Débouché dont le tracé jonction `r` est le raccord, parmi `zones` (session et calques par défaut) → { zone, d }.
  function deboucheDuTrace(r, zones) {
    if (!r || r.type !== "jonction") return null;
    const lire = function (f) { try { return (typeof f === "function" ? f() : []) || []; } catch (e) { return []; } };
    const l = zones || lire(window.getZones).concat(lire(window.getAllEmbeddedZones));
    for (let i = 0; i < l.length; i++) {
      const d = debouche(l[i]);
      if (d && estRaccord(r, l[i], d)) return { zone: l[i], d: d };
    }
    return null;
  }

  // Haut et bas d'un débouché, en px du plan : avec une pente, le milieu de son bord bas (au sol du niveau) et le bout
  // de sa descente ; sans pente, le centre du contour pour les deux (puits droit).
  function _hautBas(zone, sc) {
    const r = rampes(zone, sc)[0];
    if (r) {
      const hx = (r.ax + r.bx) / 2, hz = (r.az + r.bz) / 2;
      return { haut: { x: hx * sc, y: hz * sc }, bas: { x: (hx + r.nx * r.L) * sc, y: (hz + r.nz * r.L) * sc } };
    }
    const c = _centre(zone);
    return c ? { haut: c, bas: c } : null;
  }
  function _centre(zone) {
    const P = (zone && zone.points) || [];
    if (P.length < 3) return null;
    let x = 0, y = 0;
    P.forEach(function (q) { x += q.x / P.length; y += q.y / P.length; });
    if (_dansPx(P, x, y)) return { x: x, y: y };
    // Contour concave dont le centre tombe dehors : le milieu de la première corde intérieure trouvée.
    for (let i = 0; i < P.length; i++) {
      for (let j = i + 2; j < P.length; j++) {
        const mx = (P[i].x + P[j].x) / 2, my = (P[i].y + P[j].y) / 2;
        if (_dansPx(P, mx, my)) return { x: mx, y: my };
      }
    }
    return { x: x, y: y };
  }

  // Tracé jonction PROPOSÉ pour un débouché (jamais écrit ici : la fiche le montre, l'utilisateur valide) : de la
  // galerie du niveau la plus proche du haut (rayon des raccords de POI, poiJonction.js > proposerRaccords) au haut,
  // au bas, puis à la galerie du niveau du dessous la plus proche du bas. → { fromLevel, toLevel, points, manque:
  // [niveaux sans galerie à portée], rayon } | null (pas un débouché).
  function proposerRaccord(zone) {
    const d = debouche(zone), sc = Number((window.APP_CONFIG || {}).scale);
    if (!d) return null;
    const hb = _hautBas(zone, sc > 0 ? sc : 1), J = window.KtaPoiJonction;
    if (!hb || !J || typeof J.proposerRaccords !== "function") return null;
    const pres = function (p, n) {
      const r = J.proposerRaccords(p.x, p.y, [n]);
      return { g: (r.parNiveau[String(n)] || [])[0] || null, rayon: r.rayon };
    };
    const h = pres(hb.haut, d.niveau), b = pres(hb.bas, d.dessous), pts = [], manque = [];
    const pousser = function (q) {
      const der = pts[pts.length - 1];
      if (q && !(der && Math.hypot(der.x - q.x, der.y - q.y) < 0.5)) pts.push({ x: q.x, y: q.y });
    };
    if (h.g) pousser(h.g); else manque.push(d.niveau);
    pousser(hb.haut); pousser(hb.bas);
    if (b.g) pousser(b.g); else manque.push(d.dessous);
    return { fromLevel: d.niveau, toLevel: d.dessous, points: pts, manque: manque, rayon: h.rayon };
  }

  // Marques de carte d'un débouché (px du plan) : flèche ↓ en polylignes (hampe et pointe, haute de la moitié du plus
  // petit côté de la zone, entre 1,5 et 5 m ; 12 px par mètre sans échelle) et ancre de l'étiquette du niveau atteint,
  // juste à droite. → { fleche, ancre, taille } | null.
  function marquesDebouche(zone, sc) {
    const c = _centre(zone);
    if (!c || !debouche(zone)) return null;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    zone.points.forEach(function (q) {
      x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
    });
    const e = sc > 0 ? sc : 12;
    const t = Math.max(1.5 * e, Math.min(5 * e, Math.min(x1 - x0, y1 - y0) * 0.5)), a = t * 0.35;
    return {
      fleche: [
        [{ x: c.x, y: c.y - t / 2 }, { x: c.x, y: c.y + t / 2 }],
        [{ x: c.x - a, y: c.y + t / 2 - a }, { x: c.x, y: c.y + t / 2 }, { x: c.x + a, y: c.y + t / 2 - a }]
      ],
      ancre: { x: c.x + a + t * 0.15, y: c.y }, taille: t
    };
  }

  // Masse d'une zone de la carte (fiche, itinéraire) : hauteur du niveau (styleResolver.js > ktaMetresComble) →
  // { m, h (hauteur du niveau, m), sc } | null. Sol abaissé qui débouche : sa profondeur est le dénivelé (debouche).
  function masseCarte(zone) {
    const sc = (window.APP_CONFIG || {}).scale;
    if (!zone || !(sc > 0) || typeof window.ktaMetresComble !== "function") return null;
    const c = typeof window.ktaCombleZone === "function" ? window.ktaCombleZone(zone) : 0.5;
    const mc = window.ktaMetresComble(zone, Math.max(-1, Math.min(1, c)));
    const d = debouche(zone);
    const m = masse(zone, sc, d && d.profondeur > 0 ? -d.profondeur : mc.m);
    return m ? { m: m, h: mc.h, sc: sc } : null;
  }

  // Hauteur atteinte d'une zone de la carte (fiche).
  function atteinteZone(zone) {
    const c = masseCarte(zone);
    return c ? { atteinte: atteinte(c.m), H: c.m.H } : null;
  }

  // Titre de la fiche d'une masse au sol : « Sol relevé » / « Sol abaissé » selon le signe de sa part ; le nom donné
  // au type dans la légende (session ou plan) prime, comme pour les boutons de la barre (interface.js > _titreType).
  function titre(zone) {
    const LC = window.LegendCustomization;
    try {
      if (LC && typeof LC.getSource === "function" && LC.getSource("zones", "masse-sol") !== "default") {
        const l = LC.getLabel("zones", "masse-sol");
        if (l) return l;
      }
    } catch (e) { /* libellé par défaut */ }
    const bas = typeof window.ktaCombleZone === "function" && window.ktaCombleZone(zone) < 0;
    return window.I18n.t(bas ? "ui.sol.abaisse" : "ui.sol.releve");
  }

  // ── Découpe exacte de deux contours ─────────────────────────────────────────────────────────────────

  // ⚠️ contrat — decouper(A, B) : contours en m ([[x, z], …], sens et forme quelconques, concaves compris) →
  // { dedans, dehors } : A ∩ B et A − B, chacun une liste de contours simples de sens positif (une forme peut donner
  // plusieurs morceaux). Bords mis en réseau d'abord : tout sommet à TOL_DECOUPE d'un autre sommet ou d'un bord y est
  // posé (l'aimant du dessin fabrique des sommets communs, des sommets sur un bord et des bords confondus), tout
  // croisement devient un sommet des deux contours ; un tronçon est alors un bord du résultat si ses deux côtés ne
  // sont pas du même avis (parité), et les morceaux se referment toujours. Un trou (B tout entier dans A) est relié à
  // son contour par un aller-retour, sans épaisseur : `ponts[i]` vrai pour ces bords i → i + 1, qui ne sont pas une
  // limite (ni rive, ni pan) ; pas de propriété `ponts` sans trou.
  const TOL_DECOUPE = 1e-3;

  function _aire(p) {
    let a = 0;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1];
    return a / 2;
  }

  // Point où les segments a-b et c-d se croisent, hors de leurs bouts, ou null.
  function _croisement(a, b, c, d) {
    const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-15) return null;
    const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
    return t > 0 && t < 1 && u > 0 && u < 1 ? [a[0] + rx * t, a[1] + rz * t] : null;
  }

  // Bords de A et de B en réseau → { P : nœuds, E : [[u, v, contour (0 : A, 1 : B)]] } : deux tronçons ne se touchent
  // plus que par leurs nœuds.
  function _reseau(A, B) {
    const P = [], T = TOL_DECOUPE;
    const noeud = function (q) {
      for (let i = 0; i < P.length; i++) {
        const dx = P[i][0] - q[0], dz = P[i][1] - q[1];
        if (dx <= T && dx >= -T && dz <= T && dz >= -T) return i;
      }
      return P.push([q[0], q[1]]) - 1;
    };
    let E = [];
    // B d'abord : c'est A qu'on pose sur les sommets de B, pas l'inverse.
    [[B, 1], [A, 0]].forEach(function (c) {
      const ids = c[0].map(noeud);
      ids.forEach(function (u, i) { const v = ids[(i + 1) % ids.length]; if (u !== v) E.push([u, v, c[1]]); });
    });
    for (let tour = 0, change = true; change && tour < 12; tour++) {
      const nP = P.length, nE = E.length;
      const bo = E.map(function (e) {
        const a = P[e[0]], b = P[e[1]];
        return [Math.min(a[0], b[0]) - T, Math.min(a[1], b[1]) - T, Math.max(a[0], b[0]) + T, Math.max(a[1], b[1]) + T];
      });
      for (let i = 0; i < E.length; i++) {
        const e = E[i], p = bo[i];
        for (let j = i + 1; j < E.length; j++) {
          const f = E[j], q = bo[j];
          if (q[0] > p[2] || q[2] < p[0] || q[1] > p[3] || q[3] < p[1]) continue;
          if (e[0] === f[0] || e[0] === f[1] || e[1] === f[0] || e[1] === f[1]) continue;
          const x = _croisement(P[e[0]], P[e[1]], P[f[0]], P[f[1]]);
          if (x) noeud(x);
        }
      }
      const suite = [];
      E.forEach(function (e, i) {
        const a = P[e[0]], b = P[e[1]], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz, p = bo[i], sur = [];
        for (let k = 0; k < P.length; k++) {
          const q = P[k];
          if (q[0] < p[0] || q[0] > p[2] || q[1] < p[1] || q[1] > p[3] || k === e[0] || k === e[1]) continue;
          const t = ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / l2;
          if (t > 0 && t < 1 && Math.hypot(a[0] + dx * t - q[0], a[1] + dz * t - q[1]) <= T) sur.push([t, k]);
        }
        let u = e[0];
        sur.sort(function (m, n) { return m[0] - n[0]; }).concat([[1, e[1]]]).forEach(function (s) {
          suite.push([u, s[1], e[2]]);
          u = s[1];
        });
      });
      E = suite;
      change = P.length !== nP || E.length !== nE;
    }
    return { P: P, E: E };
  }

  // Tronçons orientés [[u, v]] (morceau à gauche) → contours [[x, z], …] refermés. À un nœud où deux morceaux se
  // touchent, le virage le plus à gauche : chacun garde son contour.
  function _chainer(P, S) {
    const de = new Map(), out = [];
    S.forEach(function (s) { if (!de.has(s[0])) de.set(s[0], []); de.get(s[0]).push(s); });
    S.forEach(function (s0) {
      if (s0.pris) return;
      const ids = [];
      let s = s0;
      while (s && !s.pris) {
        s.pris = true;
        ids.push(s[0]);
        if (s[1] === s0[0]) break;
        const a = P[s[0]], b = P[s[1]], ux = b[0] - a[0], uz = b[1] - a[1];
        let best = null, angle = -Infinity;
        (de.get(s[1]) || []).forEach(function (o) {
          if (o.pris) return;
          const vx = P[o[1]][0] - b[0], vz = P[o[1]][1] - b[1], g = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz);
          if (g > angle) { angle = g; best = o; }
        });
        s = best;
      }
      if (s && ids.length >= 3) out.push(ids.map(function (k) { return P[k].slice(); }));
    });
    return out;
  }

  // Trou `h` (sens négatif) relié au contour `c` par le plus court aller-retour entre deux sommets qui ne coupe rien
  // (ni eux, ni les `autres` trous).
  function _relier(c, h, autres) {
    const L = [], murs = [c, h].concat(autres);
    c.forEach(function (p, i) {
      h.forEach(function (q, j) { L.push([(p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]), i, j]); });
    });
    L.sort(function (a, b) { return a[0] - b[0]; });
    const libre = L.find(function (l) {
      const p = c[l[1]], q = h[l[2]];
      return !murs.some(function (m) {
        return m.some(function (a, k) { return !!_croisement(p, q, a, m[(k + 1) % m.length]); });
      });
    }) || L[0];
    const i = libre[1], j = libre[2];
    return c.slice(0, i + 1).concat(h.slice(j), h.slice(0, j + 1), c.slice(i));
  }

  // Bords d'un contour parcourus dans les deux sens (l'aller-retour vers un trou) → [vrai, faux…], ou null sans aucun.
  function ponts(ring) {
    const cle = function (a, b) { return a[0] + "," + a[1] + ";" + b[0] + "," + b[1]; }, vus = new Set();
    ring.forEach(function (a, i) { vus.add(cle(a, ring[(i + 1) % ring.length])); });
    const l = ring.map(function (a, i) { return vus.has(cle(ring[(i + 1) % ring.length], a)); });
    return l.indexOf(true) >= 0 ? l : null;
  }

  // Contours refermés → contours simples de sens positif, sommets alignés retirés, trous reliés.
  function _sansTrous(anneaux) {
    const pleins = [], trous = [];
    anneaux.forEach(function (r) {
      const p = r.filter(function (b, i) {
        const a = r[(i + r.length - 1) % r.length], c = r[(i + 1) % r.length];
        const x = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
        return Math.abs(x) > 1e-9 || (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0;
      });
      const s = p.length >= 3 ? _aire(p) : 0;
      if (s > 1e-6) pleins.push(p); else if (s < -1e-6) trous.push(p);
    });
    pleins.sort(function (a, b) { return _aire(a) - _aire(b); });
    trous.forEach(function (h, n) {
      const i = pleins.findIndex(function (p) { return _dans(p, h[0][0], h[0][1]); });
      if (i < 0) return;
      const r = pleins[i] = _relier(pleins[i], h, trous.slice(n + 1));
      r.ponts = ponts(r);
    });
    return pleins;
  }

  function decouper(A, B) {
    const R = _reseau(A, B), P = R.P, vus = new Set(), S = { dedans: [], dehors: [] };
    const bords = [0, 1].map(function (n) {
      return R.E.filter(function (e) { return e[2] === n; }).map(function (e) { return [P[e[0]], P[e[1]]]; });
    });
    const dans = function (n, x, z) {
      let r = false;
      for (let i = 0, l = bords[n]; i < l.length; i++) {
        const p = l[i][0], q = l[i][1];
        if ((p[1] > z) !== (q[1] > z) && x < (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]) + p[0]) r = !r;
      }
      return r;
    };
    R.E.forEach(function (e) {
      const cle = Math.min(e[0], e[1]) + ":" + Math.max(e[0], e[1]);
      if (vus.has(cle)) return;
      vus.add(cle);
      // Les deux côtés du tronçon, jugés bien plus près que la plus petite distance entre deux tronçons du réseau.
      const a = P[e[0]], b = P[e[1]], dx = b[0] - a[0], dz = b[1] - a[1], k = TOL_DECOUPE / 10 / Math.hypot(dx, dz);
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, gx = mx - dz * k, gz = mz + dx * k;
      const rx = mx + dz * k, rz = mz - dx * k, ag = dans(0, gx, gz), ad = dans(0, rx, rz);
      if (!ag && !ad) return;
      const bg = dans(1, gx, gz), bd = dans(1, rx, rz);
      [["dedans", ag && bg, ad && bd], ["dehors", ag && !bg, ad && !bd]].forEach(function (c) {
        if (c[1] !== c[2]) S[c[0]].push(c[1] ? [e[0], e[1]] : [e[1], e[0]]);
      });
    });
    return { dedans: _sansTrous(_chainer(P, S.dedans)), dehors: _sansTrous(_chainer(P, S.dehors)) };
  }

  window.KtaMasseSol = { PENTE: PENTE, PAS: PAS, TYPES_PENTES: TYPES_PENTES, pentesPermises: pentesPermises,
    clePente: clePente, BERGE_EAU: BERGE_EAU, bergeEau: bergeEau,
    sol: sol, atteinte: atteinte, anneau: anneau, masse: masse,
    masseCarte: masseCarte, atteinteZone: atteinteZone, rampesValides: rampesValides, titre: titre,
    suivreBords: suivreBords, rampes: rampes,
    chevrons: chevrons, debouche: debouche, niveauDessous: niveauDessous, raccordDebouche: raccordDebouche,
    estRaccord: estRaccord, deboucheDuTrace: deboucheDuTrace, proposerRaccord: proposerRaccord,
    marquesDebouche: marquesDebouche, releveDessous: releveDessous, poiRaccord: poiRaccord,
    deboucheDuPoi: deboucheDuPoi, accrochesPoi: accrochesPoi, decouper: decouper, ponts: ponts };
  window.ktaDeboucheZone = debouche;
})();
