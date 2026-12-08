/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// addons/commun/js/reseau.js — bibliothèque des add-ons : se déplacer le long des tracés du plan (lecture seule).
// Expose window.KtaAddonsCommun.reseau = { tab, surNiveau, dansPolygone, zonesDe, placeOk, placeProche, accrocher,
// carte, suivant, avancer, poisJoignables, angle, distance }.
// Carte des distances : Dijkstra sur le graphe en cache de RoadGraph depuis un point, limitée aux nœuds du niveau
// (graphe.nodeLevels ; niveau null = plan à un niveau, tout le réseau) ; une seule carte sert à toutes les
// silhouettes qui vont vers ce point (ou le fuient). Un filtre d'arêtes facultatif (filtre(u, v) → false : arête
// interdite, ex. tronçons qu'une voiture ne prend pas) vaut pour l'accroche, la carte et le pas suivant.
// 🩸 Pathfinder.computeRoute reconstruit tout le réseau : jamais en boucle, jamais par silhouette.
// ⚠️ contrat : rien n'apparaît dans un remblais, un effondrement ni une zone inaccessible du niveau (placeOk) ; un POI
// joignable est à `horsTraceM` m au plus d'un tracé de son niveau, relié à la place du joueur, avec une place libre
// à `horsTraceM` m au plus de lui.
// Doc : docs/architecture/addons.md (§ Bibliothèque commune)

(function () {
  "use strict";

  const BOUCHENT = ["remblais", "effondrement", "inaccessible"];
  const _caches = {};
  let _id = 0;

  function tab(f) { try { return (typeof f === "function" ? f() : []) || []; } catch (e) { return []; } }

  function _niveauDe(o) { return Number.isInteger(o.level) ? o.level : 0; }

  function surNiveau(o, niv) { return niv === null || niv === undefined || _niveauDe(o) === niv; }

  function distance(a, b, sc) { return Math.hypot(a.x - b.x, a.y - b.y) / sc; }

  function dansPolygone(pts, x, y) {
    let dedans = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) dedans = !dedans;
    }
    return dedans;
  }

  // Zones du niveau des types donnés, relues au plus toutes les 2 s.
  function zonesDe(niv, types) {
    const cle = types.join(","), t = performance.now(), c = _caches[cle];
    if (c && c.niv === niv && t - c.t < 2000) return c.zones;
    const zones = tab(window.getZones).concat(tab(window.getAllEmbeddedZones)).filter(function (z) {
      return z && types.indexOf(z.type) >= 0 && Array.isArray(z.points) && z.points.length >= 3 && surNiveau(z, niv);
    });
    _caches[cle] = { t: t, niv: niv, zones: zones };
    return zones;
  }

  function placeOk(ctx, x, y) {
    if (!ctx.libre(x, y)) return false;
    return !zonesDe(ctx.niveau, BOUCHENT).some(function (z) { return dansPolygone(z.points, x, y); });
  }

  // Place valide la plus proche de (x, y) : couronnes de 0,25 m jusqu'à rayonM. → { x, y } ou null.
  function placeProche(ctx, x, y, rayonM) {
    if (placeOk(ctx, x, y)) return { x: x, y: y };
    const sc = ctx.sc;
    for (let r = 0.25; r <= rayonM; r += 0.25) {
      const n = Math.max(8, Math.round(2 * Math.PI * r / 0.35));
      for (let k = 0; k < n; k++) {
        const a = 2 * Math.PI * k / n, qx = x + Math.cos(a) * r * sc, qy = y + Math.sin(a) * r * sc;
        if (placeOk(ctx, qx, qy)) return { x: qx, y: qy };
      }
    }
    return null;
  }

  function _graphe() {
    const R = window.RoadGraph;
    const g = R && typeof R.getGraph === "function" ? R.getGraph() : null;
    return g && g.nodes && g.nodes.length ? g : null;
  }

  function _surNiv(g, k, niv) {
    if (niv === null || niv === undefined) return true;
    const l = g.nodeLevels && g.nodeLevels[k];
    return !l || !l.size || l.has(niv);
  }

  // Projection de p sur le segment du graphe le plus proche, parmi ceux du niveau (jonctions exclues) et permis par
  // le filtre (facultatif).
  function accrocher(g, p, niv, filtre) {
    let best = null;
    for (let i = 0; i < g.segments.length; i++) {
      const s = g.segments[i];
      if (s.level === "transit" || (Number.isInteger(niv) && Number.isInteger(s.level) && s.level !== niv)) continue;
      if (filtre && !filtre(s.a, s.b)) continue;
      const a = g.nodes[s.a], b = g.nodes[s.b], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
      const x = a.x + t * dx, y = a.y + t * dy, d = Math.hypot(p.x - x, p.y - y);
      if (!best || d < best.dist) best = { a: s.a, b: s.b, projection: { x: x, y: y }, dist: d };
    }
    return best;
  }

  // Tas binaire de [distance, nœud].
  function _tas() {
    const a = [];
    return {
      vide: function () { return !a.length; },
      pousser: function (d, n) {
        a.push([d, n]);
        for (let i = a.length - 1; i > 0;) {
          const j = (i - 1) >> 1;
          if (a[j][0] <= a[i][0]) break;
          const x = a[i]; a[i] = a[j]; a[j] = x; i = j;
        }
      },
      tirer: function () {
        const h = a[0], q = a.pop();
        if (a.length) {
          a[0] = q;
          for (let i = 0; ;) {
            const l = 2 * i + 1, r = l + 1;
            let m = i;
            if (l < a.length && a[l][0] < a[m][0]) m = l;
            if (r < a.length && a[r][0] < a[m][0]) m = r;
            if (m === i) break;
            const x = a[i]; a[i] = a[m]; a[m] = x; i = m;
          }
        }
        return h;
      }
    };
  }

  // Carte des distances (px) depuis p sur le niveau niv → { g, dist, a, b, x, y, id, niveau, filtre } ou null
  // (pas de réseau, ou aucun segment permis par le filtre). limitePx (facultatif) : on n'explore pas au-delà de
  // limitePx px par les tracés (dist = Infinity plus loin) ; coût borné sur un grand réseau.
  function carte(p, niv, filtre, limitePx) {
    const g = _graphe();
    if (!g) return null;
    const f = typeof filtre === "function" ? filtre : null, s = accrocher(g, p, niv, f);
    if (!s) return null;
    const dist = new Float64Array(g.nodes.length).fill(Infinity), tas = _tas();
    const lim = limitePx > 0 ? limitePx : Infinity;
    [s.a, s.b].forEach(function (k) {
      const d = Math.hypot(g.nodes[k].x - s.projection.x, g.nodes[k].y - s.projection.y);
      if (d < dist[k]) { dist[k] = d; tas.pousser(d, k); }
    });
    while (!tas.vide()) {
      const h = tas.tirer(), u = h[1];
      if (h[0] > dist[u]) continue;
      (g.edges[u] || []).forEach(function (e) {
        if (!_surNiv(g, e.to, niv) || (f && !f(u, e.to))) return;
        const nd = h[0] + e.weight;
        if (nd < dist[e.to] && nd <= lim) { dist[e.to] = nd; tas.pousser(nd, e.to); }
      });
    }
    return { g: g, dist: dist, a: s.a, b: s.b, x: p.x, y: p.y, id: ++_id, niveau: niv, filtre: f };
  }

  // Prochain point de o (px) vers l'origine de la carte (sens 1) ou en s'en éloignant (sens -1) : un nœud du réseau,
  // l'origine elle-même une fois sur son tronçon, ou null (cul-de-sac en fuite, hors réseau). o garde son nœud visé.
  function suivant(c, o, sc, sens) {
    const g = c.g, s1 = sens === -1 ? -1 : 1;
    if (o.carteId !== c.id || o.noeud === undefined || o.noeud === null) {
      o.carteId = c.id;
      const s = accrocher(g, o, c.niveau, c.filtre);
      if (!s || !Number.isFinite(c.dist[s.a]) && !Number.isFinite(c.dist[s.b])) { o.noeud = null; return null; }
      const cout = function (k) {
        return s1 * c.dist[k] + Math.hypot(g.nodes[k].x - o.x, g.nodes[k].y - o.y);
      };
      o.noeud = cout(s.a) <= cout(s.b) ? s.a : s.b;
    }
    let k = o.noeud;
    if (k === -1) return s1 === 1 ? { x: c.x, y: c.y } : null;
    if (Math.hypot(g.nodes[k].x - o.x, g.nodes[k].y - o.y) < 0.5 * sc) {
      if (s1 === 1 && (k === c.a || k === c.b)) { o.noeud = -1; return { x: c.x, y: c.y }; }
      let best = -1, bd = c.dist[k];
      (g.edges[k] || []).forEach(function (e) {
        if (!_surNiv(g, e.to, c.niveau) || !Number.isFinite(c.dist[e.to]) || (c.filtre && !c.filtre(k, e.to))) return;
        if (s1 * (c.dist[e.to] - bd) < 0) { bd = c.dist[e.to]; best = e.to; }
      });
      o.noeud = k = best;
    }
    if (k === -1) return s1 === 1 ? { x: c.x, y: c.y } : null;
    return g.nodes[k];
  }

  // Pas de o vers (tx, ty) à v m/s pendant dt s. regle : la règle du pas de la vue (glisse sur un axe si le pas entier
  // est refusé) ; sans elle, le pas est libre (silhouette loin, sur les nœuds des tracés). → true si o a bougé.
  function avancer(o, ctx, tx, ty, v, dt, regle) {
    const sc = ctx.sc, dx = tx - o.x, dy = ty - o.y, l = Math.hypot(dx, dy);
    if (l < 1e-6) return false;
    const pas = Math.min(l, v * dt * sc), ux = dx / l * pas, uy = dy / l * pas;
    if (!regle) { o.x += ux; o.y += uy; return true; }
    const essais = [[ux, uy], [ux, 0], [0, uy]];
    for (let i = 0; i < essais.length; i++) {
      const nx = o.x + essais[i][0], ny = o.y + essais[i][1];
      if ((essais[i][0] || essais[i][1]) && !ctx.bloque(o.x, o.y, nx, ny)) { o.x = nx; o.y = ny; return true; }
    }
    return false;
  }

  // POI du niveau joignables depuis `depuis` (px) : à horsTraceM m au plus d'un tracé du niveau, reliés au tronçon
  // de départ ; passages entre niveaux exclus. ctx (facultatif) : place libre la plus proche à horsTraceM m au plus
  // (sinon le POI est écarté). → [{ poi, x, y, nom }] (x, y : la place où poser quelque chose).
  function poisJoignables(niv, depuis, sc, horsTraceM, ctx) {
    const c = carte(depuis, niv);
    if (!c) return [];
    const J = window.KtaPoiJonction, vus = {};
    return tab(window.getEditorPoints).concat(tab(window.getAllEmbeddedPoints)).filter(function (q) {
      if (!q || !Number.isFinite(q.x) || !Number.isFinite(q.y) || !surNiveau(q, niv)) return false;
      const cle = Math.round(q.x) + "," + Math.round(q.y);
      if (vus[cle]) return false;
      vus[cle] = true;
      return !(J && typeof J.estJonction === "function" && J.estJonction(q));
    }).map(function (q) {
      const s = accrocher(c.g, q, niv);
      if (!s || s.dist > horsTraceM * sc) return null;
      if (!Number.isFinite(c.dist[s.a]) && !Number.isFinite(c.dist[s.b])) return null;
      const pl = ctx ? placeProche(ctx, q.x, q.y, horsTraceM) : { x: q.x, y: q.y };
      return pl ? { poi: q, x: pl.x, y: pl.y, nom: q.nom || "" } : null;
    }).filter(Boolean);
  }

  // D'où vient o pour le joueur (degrés, 0 = devant, 90 = à droite).
  function angle(ctx, o) {
    const pos = ctx.pos;
    return Math.atan2(o.x - pos.x, -(o.y - pos.y)) * 180 / Math.PI - ctx.cap;
  }

  window.KtaAddonsCommun = window.KtaAddonsCommun || {};
  window.KtaAddonsCommun.reseau = { tab: tab, surNiveau: surNiveau, dansPolygone: dansPolygone, zonesDe: zonesDe,
    placeOk: placeOk, placeProche: placeProche, accrocher: accrocher, carte: carte, suivant: suivant,
    avancer: avancer, poisJoignables: poisJoignables, angle: angle, distance: distance };
})();
