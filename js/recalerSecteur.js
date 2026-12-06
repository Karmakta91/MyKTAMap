/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// recalerSecteur.js — « Recaler une partie du plan » (📊 Éditeur de données, section Transformer) : un secteur entouré
// au lasso est déplacé et tourné, échelle gardée, pour que ses repères tombent sur leur vraie position GPS. Pourquoi :
// un plan qui assemble deux réseaux par une jonction fausse ne se cale pas d'une seule transformation.
// Parcours : fenêtre → lasso (contour tracé à l'outil ♦️ Surface, selectionZone.js > commencer / terminer) → repères
// (position actuelle pointée par ktaDemanderPositionCarte, vraie position saisie en GPS, décimal ou DMS) → aperçu →
// Appliquer. GPS → px par le calage du plan (OsmView.getGeorefEffectif, KmzExport.gpsToPlan) : refusé sans calage.
// Calcul : KtaRecalageScan.rigideMC (moindres carrés dès 3 repères, écart de chaque repère en mètres au sol).
// ⚠️ contrat : un sommet DANS le lasso bouge, un sommet dehors reste (un objet à cheval s'étire) ; un point bouge avec
//   son point précis et ses raccords s'il est dedans ; la fin d'une rampe suit la même règle que les sommets.
//   TOUS les niveaux (le secteur est faux sur l'image pour chacun ; la fenêtre compte ceux des niveaux masqués),
//   filtres de type ignorés ; itinéraire, aperçus et objets transitoires exclus. Une écriture : captureState() de tout → mutation en place → KtaUid.touch → rendus →
//   record (UN ⏪) → SessionPersist.save ; liaisons des points recalées (InterPlanLinks.onPointMoved).
// 🩸 Objets d'un calque : jamais touchés tant que le calque n'est pas en « 🔄 Modifier » ; la fenêtre les compte et
//   propose le passage (FilterPanel.rapatrierCalque), puis relit le secteur ; s'il en reste à Appliquer, ktaConfirm
//   avec leur nombre (Annuler = rien d'écrit). L'image de fond ne bouge pas.
// 🔒 Lecture seule : ni ouverture ni Appliquer (ktaEditionRefusee).
// Expose window.KtaRecalerSecteur = { ouvrir, fermer, etat, disponible, lireGps, choisir, deplacer, estimer }.
// Garde-fous : scripts/check-recaler-secteur.js, scripts/smoke/checkup-recaler-secteur.js · Doc : ui.md § 91.9

(function (racine) {
  "use strict";

  const FAMILLES = ["editorPoints", "roads", "zones", "structures"];

  // ── Calcul pur ──

  // Ray-casting, même règle que selectionMulti.js > _pointInPolygon (ce module se charge aussi seul, en Node).
  function _dedans(p, poly) {
    let r = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / ((b.y - a.y) || 1e-12) + a.x) r = !r;
    }
    return r;
  }
  function _valide(p) { return !!p && Number.isFinite(p.x) && Number.isFinite(p.y); }

  // Repère GPS saisi → { lat, lng } | null. Décimal « 0.12, -20.5 » (virgule décimale admise si les deux nombres sont
  // séparés par « ; » ou une espace) ; DMS « 0°7'12" N 20°30'0" O » (N S E W O, avant ou après ; sans lettre : le
  // premier est la latitude, un nombre suivi de « ° » ouvre une coordonnée). Plages strictes.
  function _jetons(txt, virguleDecimale) {
    const out = [];
    let cur = "";
    const pousser = function () {
      if (cur) out.push({ n: Number(cur) });
      cur = "";
    };
    for (const ch of txt) {
      if ((ch >= "0" && ch <= "9") || ch === ".") cur += ch;
      else if (ch === "," && virguleDecimale) cur += ".";
      else if ((ch === "-" || ch === "−") && !cur) cur = "-";
      else if (ch === "+" && !cur) cur = "";
      else {
        pousser();
        const h = ch.toUpperCase();
        if ("NSEWO".indexOf(h) >= 0) out.push({ h: h });
        else if (ch === "°" || ch === "º") out.push({ deg: true });
      }
    }
    pousser();
    return out;
  }
  function _virguleDecimale(txt) {
    if (txt.indexOf(";") >= 0) return true;
    const virgules = txt.split(",").length - 1;
    return virgules === 2 && txt.indexOf(".") < 0 && txt.trim().indexOf(" ") > 0;
  }
  function _coordDms(c) {
    if (!c.vals.length || c.vals.length > 3) return null;
    const d = c.vals[0], m = c.vals[1] || 0, s = c.vals[2] || 0;
    if (!(m >= 0 && m < 60 && s >= 0 && s < 60)) return null;
    if (c.vals.length > 1 && !Number.isInteger(d)) return null;
    const neg = d < 0 || Object.is(d, -0) || c.h === "S" || c.h === "W" || c.h === "O";
    return { v: (neg ? -1 : 1) * (Math.abs(d) + m / 60 + s / 3600), h: c.h };
  }
  function lireGps(s) {
    if (typeof s !== "string" || !s.trim()) return null;
    const txt = s.trim();
    const jetons = _jetons(txt, _virguleDecimale(txt));
    if (jetons.some(function (j) { return j.n !== undefined && !Number.isFinite(j.n); })) return null;
    const dms = jetons.some(function (j) { return j.h || j.deg; }) || /['"′″]/.test(txt);
    let lat, lng;
    if (!dms) {
      const n = jetons.filter(function (j) { return j.n !== undefined; });
      if (n.length !== 2) return null;
      lat = n[0].n; lng = n[1].n;
    } else {
      const prefixe = !!jetons[0].h;
      const coords = [];
      let c = { vals: [], h: null };
      const clore = function () { if (c.vals.length || c.h) coords.push(c); c = { vals: [], h: null }; };
      jetons.forEach(function (j, i) {
        if (j.h) {
          if (prefixe) { clore(); c.h = j.h; } else { c.h = j.h; clore(); }
        } else if (j.n !== undefined) {
          const ouvre = !!(jetons[i + 1] && jetons[i + 1].deg);
          if (ouvre && c.vals.length && !prefixe) clore();
          c.vals.push(j.n);
        }
      });
      clore();
      if (coords.length !== 2) return null;
      const a = _coordDms(coords[0]), b = _coordDms(coords[1]);
      if (!a || !b) return null;
      const estLat = function (h) { return h === "N" || h === "S"; };
      const estLng = function (h) { return h === "E" || h === "W" || h === "O"; };
      if (a.h && b.h) {
        if (estLat(a.h) && estLng(b.h)) { lat = a.v; lng = b.v; }
        else if (estLng(a.h) && estLat(b.h)) { lat = b.v; lng = a.v; }
        else return null;
      } else if (!a.h && !b.h) { lat = a.v; lng = b.v; }
      else return null;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    return { lat: lat, lng: lng };
  }

  // Objets touchés par le lasso `poly` ([{ x, y }], px du plan). `listes` : { editorPoints, roads, zones, structures };
  // `opts.garder(obj, famille)` → bool (niveau visible, hors itinéraire…). Rien n'est écrit.
  // → { objets: [{ famille, obj, idx (sommets dedans), rampes (indices des rampes dont la fin est dedans), total }],
  //     compte: { famille: n }, aCheval: n (objets dont une partie seulement des sommets est dedans) }.
  function choisir(listes, poly, opts) {
    const res = { objets: [], compte: { editorPoints: 0, roads: 0, zones: 0, structures: 0 }, aCheval: 0 };
    if (!Array.isArray(poly) || poly.filter(_valide).length < 3) return res;
    const P = poly.filter(_valide);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    P.forEach(function (p) {
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    });
    const dans = function (p) {
      return _valide(p) && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 && _dedans(p, P);
    };
    const garder = (opts && typeof opts.garder === "function") ? opts.garder : function () { return true; };
    FAMILLES.forEach(function (fam) {
      const liste = listes && Array.isArray(listes[fam]) ? listes[fam] : [];
      liste.forEach(function (obj) {
        if (!obj || typeof obj !== "object" || !garder(obj, fam)) return;
        if (fam === "editorPoints") {
          if (!dans(obj)) return;
          res.objets.push({ famille: fam, obj: obj, idx: [0], rampes: [], total: 1 });
          res.compte[fam]++;
          return;
        }
        if (!Array.isArray(obj.points)) return;
        const idx = [];
        obj.points.forEach(function (p, i) { if (dans(p)) idx.push(i); });
        const rampes = [];
        (Array.isArray(obj.rampes) ? obj.rampes : []).forEach(function (r, i) {
          if (r && dans(r.fin)) rampes.push(i);
        });
        if (!idx.length && !rampes.length) return;
        res.objets.push({ famille: fam, obj: obj, idx: idx, rampes: rampes, total: obj.points.length });
        res.compte[fam]++;
        if (idx.length < obj.points.length) res.aCheval++;
      });
    });
    return res;
  }

  // Applique M (affine { a, b, c, d, e, f }) EN PLACE à ce que `choix` désigne : point entier (précis et raccords
  // compris), sommets dedans, fin des rampes dedans. Arrondi au centipixel, comme tout recalage
  // (KtaRecalageScan.transformerCoordsFichier, qui fait la conversion). Un sommet partagé ne bouge qu'une fois.
  // → [{ famille, obj, ancX?, ancY? }] (ancienne position d'un point, pour ses liaisons).
  function deplacer(choix, M) {
    const KRS = racine.KtaRecalageScan;
    if (!choix || !Array.isArray(choix.objets) || !M || !KRS) return [];
    const vus = new Set(), sommets = [], fins = [], points = [], out = [];
    choix.objets.forEach(function (o) {
      if (!o || !o.obj || vus.has(o.obj)) return;
      if (o.famille === "editorPoints") {
        vus.add(o.obj);
        points.push(o.obj);
        out.push({ famille: o.famille, obj: o.obj, ancX: o.obj.x, ancY: o.obj.y });
        return;
      }
      (o.idx || []).forEach(function (i) {
        const p = o.obj.points[i];
        if (_valide(p) && !vus.has(p)) { vus.add(p); sommets.push(p); }
      });
      (o.rampes || []).forEach(function (i) {
        const r = o.obj.rampes[i];
        if (r && _valide(r.fin) && !vus.has(r.fin)) { vus.add(r.fin); fins.push({ fin: r.fin }); }
      });
      out.push({ famille: o.famille, obj: o.obj });
    });
    KRS.transformerCoordsFichier({ editorPoints: points, roads: [{ points: sommets, rampes: fins }] }, M);
    return out;
  }

  // Repères [{ A: { x, y } (position actuelle), B: { x, y } (vraie position) }] → { M, ecarts (px) } | null.
  function estimer(reperes) {
    const KRS = racine.KtaRecalageScan;
    const paires = (reperes || []).filter(function (r) { return r && _valide(r.A) && _valide(r.B); });
    if (!KRS || paires.length < 2) return null;
    const M = KRS.rigideMC(paires);
    return M ? { M: M, ecarts: KRS.ecarts(M, paires) } : null;
  }

  const api = { lireGps: lireGps, choisir: choisir, deplacer: deplacer, estimer: estimer };
  racine.KtaRecalerSecteur = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (!racine.document || typeof racine.document.createElement !== "function") return;

  // ── Interface ──

  const ID = "kta-recsect-modal";
  const _t = function (k, v) { return racine.I18n && racine.I18n.t ? racine.I18n.t(k, v) : k; };
  const _esc = function (s) { return racine.ktaEsc(s); };
  const _ico = function (n) { return racine.ktaIcone(n); };
  const _toast = function (msg, type) {
    if (racine.OOMGuard && typeof racine.OOMGuard.showToast === "function") racine.OOMGuard.showToast(msg, type);
  };
  const GET = { editorPoints: "getEditorPoints", roads: "getRoads", zones: "getZones", structures: "getStructures" };
  let _m = null;   // { poly, choix, calques, reperes, groupe, apercu, panneau, floater, barre, etape, minuterie }

  function _planAffiche() {
    const aff = typeof racine.ktaPlanAffiche === "function" ? racine.ktaPlanAffiche() : !!racine.PLAN_CONFIG;
    return !!(aff && racine.map && racine.L && racine.APP_CONFIG && racine.APP_CONFIG.imageHeight);
  }
  // Transformation du calage du plan affiché, ou null (plan non géoréférencé, calage illisible).
  function _calage() {
    const OV = racine.OsmView, KE = racine.KmzExport;
    const g = OV && typeof OV.getGeorefEffectif === "function" ? OV.getGeorefEffectif() : null;
    if (!g || !KE || typeof KE.buildTransformCalib !== "function") return null;
    try { return KE.buildTransformCalib(g); } catch (err) { return null; }
  }
  function disponible() { return _planAffiche() && !!_calage(); }

  function _lire(fam) { return typeof racine[GET[fam]] === "function" ? (racine[GET[fam]]() || []) : []; }
  function _listes() {
    const l = {};
    FAMILLES.forEach(function (f) { l[f] = _lire(f); });
    return l;
  }
  function _garder(obj) {
    if (obj._preview || obj.type === "itinerary") return false;
    if (racine.KtaUid && typeof racine.KtaUid.estTransitoire === "function" && racine.KtaUid.estTransitoire(obj)) {
      return false;
    }
    return true;
  }
  function _visible(obj) { return typeof racine.ktaNiveauVisible !== "function" || racine.ktaNiveauVisible(obj); }
  function _choisir() { return _m && _m.poly ? choisir(_listes(), _m.poly, { garder: _garder }) : null; }

  // Objets de calque (pas en « Modifier ») dont un sommet est dans le lasso, tous niveaux → { n, ids }.
  function _calquesDedans(poly) {
    const res = { n: 0, ids: [] };
    if (!poly) return res;
    const CS = racine.CalqueSession;
    const rapatrie = function (id) {
      try { return !!(CS && typeof CS.estRapatrie === "function" && CS.estRapatrie(id)); } catch (e) { return false; }
    };
    const noter = function (id) {
      res.n++;
      if (id !== undefined && id !== null && res.ids.indexOf(id) < 0) res.ids.push(id);
    };
    const H = racine.APP_CONFIG.imageHeight;
    (Array.isArray(racine._ktaDataMarkers) ? racine._ktaDataMarkers : []).forEach(function (m) {
      if (!m || typeof m.getLatLng !== "function" || rapatrie(m._ktaLayerId)) return;
      const ll = m.getLatLng();
      if (_dedans({ x: ll.lng, y: H - ll.lat }, poly)) noter(m._ktaLayerId);
    });
    [racine._ktaDataPolylines, racine._ktaDataPolygons, racine._ktaDataStructurePolygons].forEach(function (liste) {
      (Array.isArray(liste) ? liste : []).forEach(function (e) {
        if (!e || !Array.isArray(e.points) || e.type === "itinerary" || rapatrie(e.layerId)) return;
        if (e.points.some(function (p) { return _valide(p) && _dedans(p, poly); })) noter(e.layerId);
      });
    });
    return res;
  }

  // Repères complets : position actuelle pointée et GPS lisible → { A, B, ll }. `t` : transformation du calage.
  function _reperesComplets(t) {
    const KE = racine.KmzExport;
    return _m.reperes.map(function (r) {
      const ll = r.A ? lireGps(r.saisie || "") : null;
      if (!ll || !t) return null;
      const B = KE.gpsToPlan(t, ll.lat, ll.lng);
      return _valide(B) ? { A: r.A, B: B, ll: ll } : null;
    });
  }

  // Calcul courant → { M, ecartsM: [m | NaN par repère], n, rotation, deplacementM } | { erreur } | null.
  function _calcul() {
    const t = _calage();
    if (!t || !_m) return null;
    const rep = _reperesComplets(t);
    const ok = rep.filter(Boolean);
    if (ok.length < 2) return null;
    const est = estimer(ok);
    if (!est) return { erreur: "proches" };
    const KE = racine.KmzExport, KRS = racine.KtaRecalageScan;
    const ecartsM = rep.map(function (r) {
      if (!r) return Number.NaN;
      const q = KRS.appliquer(est.M, r.A), g = KE.planToGps(t, q.x, q.y);
      return KE.distanceM(g, r.ll);
    });
    // Déplacement lu au centre des repères (là où l'utilisateur regarde).
    let cx = 0, cy = 0;
    ok.forEach(function (r) { cx += r.A.x; cy += r.A.y; });
    cx /= ok.length; cy /= ok.length;
    const q = KRS.appliquer(est.M, { x: cx, y: cy });
    const dep = KE.distanceM(KE.planToGps(t, cx, cy), KE.planToGps(t, q.x, q.y));
    return { M: est.M, ecartsM: ecartsM, n: ok.length, rotation: est.M._thetaDeg, deplacementM: dep };
  }

  function _fmt(m) {
    if (typeof racine.formatDistance === "function") return racine.formatDistance(m, 2);
    return (Math.round(m * 100) / 100) + " m";
  }
  function _fmtDeg(v) {
    return (Math.round(v * 100) / 100).toLocaleString(racine.ktaLocale ? racine.ktaLocale() : "fr-FR") + "°";
  }

  // ── Calque de travail (lasso, repères, aperçu) : SVG à part, jamais interactif ──
  function _rendu() {
    if (!racine.map._ktaRecsectRendu) racine.map._ktaRecsectRendu = racine.L.svg({ padding: 0.5 });
    return racine.map._ktaRecsectRendu;
  }
  function _ll(p) { return racine.convertCoord(p.x, p.y); }
  function _peindreTravail() {
    if (!_m) return;
    _m.groupe.clearLayers();
    const L = racine.L, r = _rendu();
    if (_m.poly) {
      L.polygon(_m.poly.map(_ll), { renderer: r, interactive: false, className: "kta-recsect-lasso" }).addTo(_m.groupe);
    }
    _m.reperes.forEach(function (rep, i) {
      if (!rep.A) return;
      L.circleMarker(_ll(rep.A), { renderer: r, interactive: false, radius: 7, className: "kta-recsect-repere" })
        .bindTooltip(String(i + 1), { permanent: true, direction: "top", className: "kta-recsect-num-carte" })
        .addTo(_m.groupe);
    });
  }
  function _retirerApercu() {
    if (!_m || !_m.apercu) return;
    try { racine.map.removeLayer(_m.apercu); } catch (e) { /* carte détruite */ }
    _m.apercu = null;
  }
  function _dessinerApercu(M) {
    _retirerApercu();
    const L = racine.L, r = _rendu();
    const choix = _choisir();
    if (!choix || !choix.objets.length) return 0;
    // Copies : l'aperçu ne touche jamais aux objets de la session.
    const copie = { objets: choix.objets.map(function (o) {
      return Object.assign({}, o, { obj: JSON.parse(JSON.stringify(o.obj)) });
    }) };
    deplacer(copie, M);
    const g = L.layerGroup();
    copie.objets.forEach(function (o) {
      const opt = { renderer: r, interactive: false, className: "kta-recsect-apercu" };
      if (o.famille === "editorPoints") {
        L.circleMarker(_ll(o.obj), Object.assign({ radius: 5 }, opt)).addTo(g);
        return;
      }
      const pts = o.obj.points.filter(_valide).map(_ll);
      if (pts.length < 2) return;
      const ligne = o.famille === "roads" || (o.famille === "structures" &&
        typeof racine.isStructurePolylineType === "function" && racine.isStructurePolylineType(o.obj.type));
      if (ligne || pts.length < 3) {
        L.polyline(pts, Object.assign({}, opt, { className: "kta-recsect-apercu kta-recsect-ligne" })).addTo(g);
      } else L.polygon(pts, opt).addTo(g);
    });
    const t = _calage(), rep = _reperesComplets(t);
    rep.forEach(function (x) {
      if (!x) return;
      L.polyline([_ll(x.A), _ll(x.B)], { renderer: r, interactive: false, className: "kta-recsect-fleche" }).addTo(g);
      L.circleMarker(_ll(x.B), { renderer: r, interactive: false, radius: 6, className: "kta-recsect-cible" }).addTo(g);
    });
    g.addTo(racine.map);
    _m.apercu = g;
    return copie.objets.length;
  }

  // ── Fenêtre ──
  function _panneauHtml() {
    return `
      <div class="kta-readme-modal-boite kta-recal-boite">
        <div class="kta-readme-modal-header">
          <span class="kta-readme-modal-titre">${_ico("move")} ${_esc(_t("recalsect.titre"))}</span>
          <button class="kta-panneau-close" data-recsect="fermer"
            aria-label="${_esc(_t("recalsect.fermer"))}">✕</button>
        </div>
        <div class="kta-readme-modal-corps kta-recal-corps">
          <p class="kta-recal-note">${_esc(_t("recalsect.intro"))}</p>
          <p class="kta-recal-warn kta-recsect-prerequis">${_ico("triangle-alert")}
            ${_esc(_t("recalsect.prerequis"))}</p>
          <div class="kta-cfg-label kta-recal-titre-section">1. ${_esc(_t("recalsect.secteur"))}</div>
          <p class="kta-recal-note kta-recal-petit">${_esc(_t("recalsect.secteurAide"))}</p>
          <button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-recsect="lasso">
            ${_ico("square-dashed")}
            <span data-recsect-txt="lasso"></span></button>
          <div class="kta-recsect-compte" data-recsect-zone="compte"></div>
          <div class="kta-recal-warn kta-recsect-calques" data-recsect-zone="calques" hidden>
            <span data-recsect-txt="calques"></span>
            <button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-recsect="rapatrier">${_ico("pencil")}
              ${_esc(_t("recalsect.calquesModifier"))}</button>
          </div>
          <div class="kta-cfg-label kta-recal-titre-section">2. ${_esc(_t("recalsect.reperes"))}</div>
          <p class="kta-recal-note kta-recal-petit">${_esc(_t("recalsect.reperesAide"))}</p>
          <div class="kta-recal-liste-reperes" data-recsect-zone="reperes"></div>
          <button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-recsect="ajouter">${_ico("crosshair")}
            ${_esc(_t("recalsect.ajouter"))}</button>
          <div class="kta-recal-recap" data-recsect-zone="recap" aria-live="polite">—</div>
          <div class="kta-conv-actions kta-recal-actions">
            <button class="kta-btn kta-btn-ghost" data-recsect="fermer">${_esc(_t("recalsect.annuler"))}</button>
            <button class="kta-btn kta-btn-ghost" data-recsect="apercu" disabled>${_ico("eye")}
              ${_esc(_t("recalsect.apercu"))}</button>
            <button class="kta-btn kta-btn-primary" data-recsect="appliquer" disabled>${_ico("check")}
              ${_esc(_t("recalsect.appliquer"))}</button>
          </div>
        </div>
      </div>`;
  }
  function _zone(nom) { return _m.panneau.querySelector('[data-recsect-zone="' + nom + '"]'); }

  function _majSecteur() {
    const p = _m.panneau;
    p.querySelector('[data-recsect-txt="lasso"]').textContent =
      _t(_m.poly ? "recalsect.lassoRefaire" : "recalsect.lasso");
    const z = _zone("compte");
    if (!_m.poly) { z.textContent = _t("recalsect.aucunSecteur"); }
    else {
      const c = _m.choix ? _m.choix.compte : { editorPoints: 0, roads: 0, zones: 0, structures: 0 };
      z.textContent = _t("recalsect.compte", { points: c.editorPoints, traces: c.roads, zones: c.zones,
        structures: c.structures }) +
        (_m.choix && _m.choix.aCheval ? " " + _t("recalsect.aCheval", { n: _m.choix.aCheval }) : "");
      const nMasques = _m.choix ? _m.choix.objets.filter(function (o) { return !_visible(o.obj); }).length : 0;
      if (nMasques) z.textContent += " " + _t("recalsect.masques", { n: nMasques });
    }
    const zc = _zone("calques");
    zc.hidden = !(_m.calques && _m.calques.n);
    if (!zc.hidden) {
      p.querySelector('[data-recsect-txt="calques"]').textContent = _t("recalsect.calques", { n: _m.calques.n });
    }
  }

  function _majReperes() {
    const boite = _zone("reperes");
    boite.textContent = "";
    if (!_m.reperes.length) { boite.textContent = _t("recalsect.aucunRepere"); return; }
    _m.reperes.forEach(function (r, i) {
      const ligne = racine.document.createElement("div");
      ligne.className = "kta-recal-repere kta-recsect-repere-ligne";
      ligne.innerHTML =
        '<span class="kta-recal-repere-nom"></span>' +
        '<input class="kta-cfg-input kta-recsect-gps" type="text" autocomplete="off" spellcheck="false">' +
        '<span class="kta-recal-repere-ecart" data-recsect-ecart="' + i + '">—</span>' +
        '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-recsect-repointer="' + i + '">' +
        _ico("crosshair") + "</button>" +
        '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-recsect-retirer="' + i + '">' +
        _ico("x") + "</button>";
      ligne.querySelector(".kta-recal-repere-nom").textContent = _t("recalsect.repere", { n: i + 1 });
      const inp = ligne.querySelector("input");
      inp.value = r.saisie || "";
      inp.placeholder = _t("recalsect.gpsExemple");
      inp.setAttribute("aria-label", _t("recalsect.gpsLabel", { n: i + 1 }));
      inp.setAttribute("data-recsect-gps", String(i));
      const rp = ligne.querySelector("[data-recsect-repointer]");
      rp.title = _t("recalsect.repointer");
      rp.setAttribute("aria-label", _t("recalsect.repointer"));
      const rt = ligne.querySelector("[data-recsect-retirer]");
      rt.title = _t("recalsect.retirer", { n: i + 1 });
      rt.setAttribute("aria-label", _t("recalsect.retirer", { n: i + 1 }));
      boite.appendChild(ligne);
    });
  }

  // Récapitulatif, écarts par repère, boutons : relus à chaque saisie (la liste n'est pas refaite : focus gardé).
  function _majCalcul() {
    if (!_m || !_m.panneau) return null;
    const c = _calcul();
    const recap = _zone("recap");
    _m.reperes.forEach(function (r, i) {
      const el = _m.panneau.querySelector('[data-recsect-ecart="' + i + '"]');
      const inp = _m.panneau.querySelector('[data-recsect-gps="' + i + '"]');
      const lu = r.saisie ? lireGps(r.saisie) : null;
      if (inp) inp.classList.toggle("kta-gps-invalid", !!r.saisie && !lu);
      if (!el) return;
      const v = c && c.ecartsM ? c.ecartsM[i] : Number.NaN;
      el.textContent = Number.isFinite(v) ? _t("recalsect.ecart", { d: _fmt(v) }) : "—";
    });
    const n = _m.choix ? _m.choix.objets.length : 0;
    let msg;
    if (!_m.poly) msg = _t("recalsect.etatLasso");
    else if (!n) msg = _t("recalsect.etatVide");
    else if (!c) {
      const nOk = _m.reperes.filter(function (r) { return r.A && lireGps(r.saisie || ""); }).length;
      msg = _t("recalsect.etatReperes", { n: nOk });
    }
    else if (c.erreur) msg = _t("recalsect.etatProches");
    else msg = _t("recalsect.etatPret", { rot: _fmtDeg(c.rotation), dep: _fmt(c.deplacementM), n: n, rep: c.n });
    recap.textContent = msg;
    const pret = !!(c && c.M && n);
    _m.panneau.querySelector('[data-recsect="apercu"]').disabled = !pret;
    _m.panneau.querySelector('[data-recsect="appliquer"]').disabled = !pret;
    return c;
  }

  function _relireSecteur() {
    _m.choix = _choisir();
    _m.calques = _calquesDedans(_m.poly);
    _peindreTravail();
    _majSecteur();
    _majCalcul();
  }

  function _montrerPanneau() {
    if (!_m) return;
    _m.etape = "panneau";
    _m.panneau.style.display = "";
  }
  function _cacherPanneau(etape) {
    _m.etape = etape;
    _m.panneau.style.display = "none";
  }

  // ── Lasso ──
  function _commencerLasso() {
    const Z = racine.KtaSelectionZone;
    _retirerApercu();
    if (!Z || typeof Z.commencer !== "function" || !Z.commencer()) {
      _toast(_t("recalsect.lassoIndispo"), "warn");
      return;
    }
    _cacherPanneau("lasso");
    const f = racine.document.createElement("div");
    f.id = "kta-recsect-floater";
    // 🩸 `.kta-iti-floater` : aucune fiche ne s'ouvre au toucher pendant le tracé (utils.js > _modeClicCarteActif).
    f.className = "kta-iti-floater kta-recsect-floater";
    f.setAttribute("role", "status");
    f.innerHTML =
      '<span class="kta-iti-floater-icon">' + _ico("square-dashed") + "</span>" +
      '<span class="kta-iti-floater-msg kta-recsect-msg"></span>' +
      '<button type="button" class="kta-btn kta-btn-ghost" data-recsect-lasso="retirer">' + _ico("undo-2") + " " +
      _esc(_t("recalsect.lassoRetirer")) + "</button>" +
      '<button type="button" class="kta-btn kta-btn-primary" data-recsect-lasso="terminer">' + _ico("check") + " " +
      _esc(_t("recalsect.lassoTerminer")) + "</button>" +
      '<button type="button" class="kta-btn kta-btn-ghost" data-recsect-lasso="annuler">' + _ico("x") + " " +
      _esc(_t("recalsect.annuler")) + "</button>";
    f.addEventListener("click", function (ev) {
      const b = ev.target.closest && ev.target.closest("[data-recsect-lasso]");
      if (!b) return;
      const a = b.getAttribute("data-recsect-lasso");
      if (a === "retirer") { Z.retirerSommet(); _majLasso(); }
      else if (a === "terminer") _terminerLasso();
      else _finLasso(false);
    });
    racine.document.body.appendChild(f);
    _m.floater = f;
    // Les sommets sont posés par l'outil Surface (measure.js) : le compte est relu, pas reçu.
    _m.minuterie = racine.setInterval(_majLasso, 250);
    _majLasso();
  }
  function _majLasso() {
    if (!_m || !_m.floater) return;
    const n = racine.KtaSelectionZone.nbSommets();
    const msg = _m.floater.querySelector(".kta-recsect-msg");
    const txt = _t("recalsect.lassoAide", { n: n });
    if (msg.textContent !== txt) msg.textContent = txt;
    _m.floater.querySelector('[data-recsect-lasso="terminer"]').disabled = n < 3;
    _m.floater.querySelector('[data-recsect-lasso="retirer"]').disabled = n < 1;
  }
  function _terminerLasso() {
    const poly = racine.KtaSelectionZone.terminer();
    _finLasso(true, poly);
  }
  function _finLasso(garder, poly) {
    if (!_m) return;
    if (!garder) racine.KtaSelectionZone.abandonner();
    if (_m.minuterie) { racine.clearInterval(_m.minuterie); _m.minuterie = null; }
    if (_m.floater && _m.floater.parentNode) _m.floater.parentNode.removeChild(_m.floater);
    _m.floater = null;
    if (garder) {
      if (poly) _m.poly = poly;
      else _toast(_t("recalsect.lassoCourt"), "warn");
    }
    _relireSecteur();
    _montrerPanneau();
  }

  // ── Repères : position actuelle pointée sur la carte ──
  function _pointer(i) {
    if (typeof racine.ktaDemanderPositionCarte !== "function") return;
    _retirerApercu();
    _cacherPanneau("repere");
    const n = i === undefined ? _m.reperes.length + 1 : i + 1;
    const fini = function () { if (_m) { _majReperes(); _peindreTravail(); _majCalcul(); _montrerPanneau(); } };
    racine.ktaDemanderPositionCarte(function (pos) {
      if (!_m) return;
      const A = { x: pos.x, y: pos.y };
      if (i === undefined) _m.reperes.push({ A: A, saisie: "" });
      else _m.reperes[i].A = A;
      fini();
      const inp = _m.panneau.querySelector('[data-recsect-gps="' + (n - 1) + '"]');
      if (inp && !inp.value) { try { inp.focus(); } catch (e) { /* champ caché */ } }
    }, { recaler: false, ico: "crosshair", texte: _t("recalsect.pointerFloater", { n: n }), onCancel: fini });
  }

  async function _rapatrier() {
    const FP = racine.FilterPanel;
    if (!_m || !_m.calques || !_m.calques.ids.length) return;
    if (!FP || typeof FP.rapatrierCalque !== "function") {
      racine.ktaAlerte(_t("recalsect.calquesErr"), { type: "erreur" });
      return;
    }
    for (let i = 0; i < _m.calques.ids.length; i++) {
      if (!(await FP.rapatrierCalque(_m.calques.ids[i]))) break;
    }
    if (_m) _relireSecteur();
  }

  // ── Aperçu ──
  function _montrerApercu() {
    const c = _majCalcul();
    if (!c || !c.M) return;
    const n = _dessinerApercu(c.M);
    _cacherPanneau("apercu");
    const barre = racine.document.createElement("div");
    barre.id = "kta-recsect-barre";
    barre.className = "kta-recal-barre";
    barre.innerHTML = '<span class="kta-recal-barre-msg"></span>' +
      '<button type="button" class="kta-btn kta-btn-ghost" data-recsect-barre="retour">' + _ico("arrow-left") + " " +
      _esc(_t("recalsect.apercuRetour")) + "</button>" +
      '<button type="button" class="kta-btn kta-btn-primary" data-recsect-barre="appliquer">' + _ico("check") + " " +
      _esc(_t("recalsect.appliquer")) + "</button>";
    barre.querySelector(".kta-recal-barre-msg").textContent = _t("recalsect.apercuBarre", { n: n });
    barre.addEventListener("click", function (ev) {
      const b = ev.target.closest && ev.target.closest("[data-recsect-barre]");
      if (!b) return;
      if (b.getAttribute("data-recsect-barre") === "appliquer") appliquer();
      else _revenir();
    });
    racine.document.body.appendChild(barre);
    _m.barre = barre;
    try {
      const b = racine.L.latLngBounds(_m.poly.map(_ll));
      if (_m.apercu) {
        _m.apercu.eachLayer(function (l) { b.extend(l.getBounds ? l.getBounds() : l.getLatLng()); });
      }
      if (b.isValid()) racine.map.fitBounds(b, { padding: [40, 40] });
    } catch (e) { /* vue inchangée */ }
  }
  function _retirerBarre() {
    if (_m && _m.barre && _m.barre.parentNode) _m.barre.parentNode.removeChild(_m.barre);
    if (_m) _m.barre = null;
  }
  function _revenir() {
    _retirerBarre();
    _montrerPanneau();
  }

  // ── Appliquer : une écriture, un ⏪ ──
  // Objets de calque restés hors modification dans le secteur : confirmation avec leur nombre d'abord.
  // → Promise<bool> (false : refus, Annuler, rien à déplacer).
  function appliquer() {
    if (!_m) return Promise.resolve(false);
    if (typeof racine.ktaEditionRefusee === "function" && racine.ktaEditionRefusee()) return Promise.resolve(false);
    const restants = _calquesDedans(_m.poly).n;
    if (!restants) return Promise.resolve(_ecrire());
    return racine.ktaConfirm(_esc(_t("recalsect.confirmCalques", { n: restants })), {
      titre: _esc(_t("recalsect.confirmTitre")), okLabel: _esc(_t("recalsect.confirmOk")), id: "kta-recsect-confirm"
    }).then(function (oui) { return oui && _m ? _ecrire() : false; });
  }
  function _ecrire() {
    if (!_m) return false;
    if (typeof racine.ktaEditionRefusee === "function" && racine.ktaEditionRefusee()) return false;   // 🔒
    const c = _calcul();
    const choix = _choisir();
    if (!c || !c.M || !choix || !choix.objets.length) { _majCalcul(); return false; }
    const H = racine.HistoryManager;
    // Instantané de TOUTES les catégories : points, tracés, zones et structures reviennent d'un seul ⏪.
    const avant = H && typeof H.captureState === "function" ? H.captureState() : null;
    const bouges = deplacer(choix, c.M);
    const planId = racine._currentLoadedPlanId;
    const IPL = racine.InterPlanLinks;
    const fams = {};
    bouges.forEach(function (b) {
      fams[b.famille] = true;
      if (racine.KtaUid && typeof racine.KtaUid.touch === "function") racine.KtaUid.touch(b.obj);
      if (b.famille === "editorPoints" && planId && IPL && typeof IPL.onPointMoved === "function") {
        try { IPL.onPointMoved(planId, b.obj, b.ancX, b.ancY); }
        catch (err) { console.warn("[RecalerSecteur] liaisons :", err); }
      }
    });
    const FA = racine.ktaFormesAjustables || {};
    try {
      if (fams.editorPoints && typeof racine.renderEditorPoints === "function") racine.renderEditorPoints();
      ["roads", "zones", "structures"].forEach(function (f) {
        if (fams[f] && FA[f] && typeof FA[f].rendre === "function") FA[f].rendre();
      });
    } catch (err) { console.warn("[RecalerSecteur] rendu :", err); }
    if (H && avant && typeof H.record === "function") H.record(_t("recalsect.histo", { n: bouges.length }), avant);
    if (racine.SessionPersist && typeof racine.SessionPersist.save === "function") {
      try { racine.SessionPersist.save({ force: true }); } catch (err) { /* le poll de SessionPersist rattrape */ }
    }
    fermer();
    _toast(_t("recalsect.fait", { n: bouges.length }), "success");
    return true;
  }

  // ── Ouverture / fermeture ──
  function _echap(e) {
    if (!_m || e.key !== "Escape" || e.repeat) return;
    if (_m.etape === "repere") return;   // le sélecteur de position gère son Échap
    if (racine.document.getElementById("kta-recsect-confirm")) return;   // la confirmation gère son Échap
    if (_m.etape === "lasso") { e.stopPropagation(); _finLasso(false); return; }
    if (_m.etape === "apercu") { e.stopPropagation(); _revenir(); return; }
    const fen = racine.document.querySelectorAll(".kta-readme-modal-overlay, .kta-modal-overlay, [aria-modal='true']");
    for (let i = 0; i < fen.length; i++) {
      if (fen[i] !== _m.panneau && fen[i].getClientRects().length > 0 && !_m.panneau.contains(fen[i])) return;
    }
    e.stopPropagation();
    fermer();
  }

  function _surClicPanneau(ev) {
    if (ev.target === _m.panneau) { fermer(); return; }
    const b = ev.target.closest &&
      ev.target.closest("[data-recsect], [data-recsect-repointer], [data-recsect-retirer]");
    if (!b) return;
    if (b.hasAttribute("data-recsect-repointer")) {
      _pointer(Number(b.getAttribute("data-recsect-repointer")));
      return;
    }
    if (b.hasAttribute("data-recsect-retirer")) {
      _m.reperes.splice(Number(b.getAttribute("data-recsect-retirer")), 1);
      _retirerApercu();
      _majReperes(); _peindreTravail(); _majCalcul();
      return;
    }
    const a = b.getAttribute("data-recsect");
    if (a === "fermer") fermer();
    else if (a === "lasso") _commencerLasso();
    else if (a === "ajouter") _pointer();
    else if (a === "rapatrier") _rapatrier();
    else if (a === "apercu") _montrerApercu();
    else if (a === "appliquer") appliquer();
  }

  // Ouvre l'outil sur le plan affiché. → bool (refus : pas de plan, lecture seule, plan non géoréférencé).
  function ouvrir() {
    if (!_planAffiche()) return false;
    if (typeof racine.ktaEditionRefusee === "function" && racine.ktaEditionRefusee()) return false;   // 🔒
    if (!_calage()) {
      racine.ktaAlerte(_t("recalsect.sansCalage"), { type: "erreur" });
      return false;
    }
    fermer();
    if (typeof racine._desactiverTousLesModes === "function") { try { racine._desactiverTousLesModes(); } catch (e) {} }
    try { racine.map.closePopup(); } catch (e) { /* aucune fiche */ }
    const p = racine.document.createElement("div");
    p.id = ID;
    p.className = "kta-readme-modal-overlay";
    p.innerHTML = _panneauHtml();
    _m = { poly: null, choix: null, calques: null, reperes: [], panneau: p, etape: "panneau",
           groupe: racine.L.layerGroup().addTo(racine.map), apercu: null, floater: null, barre: null, minuterie: null };
    p.addEventListener("click", _surClicPanneau);
    p.addEventListener("input", function (ev) {
      const k = ev.target && ev.target.getAttribute && ev.target.getAttribute("data-recsect-gps");
      if (k === null || k === undefined || !_m.reperes[Number(k)]) return;
      _m.reperes[Number(k)].saisie = ev.target.value;
      _retirerApercu();
      _majCalcul();
    });
    racine.document.documentElement.appendChild(p);
    racine.document.addEventListener("keydown", _echap, true);
    racine.addEventListener("mktm:plan-ferme", fermer);
    _majSecteur();
    _majReperes();
    _majCalcul();
    return true;
  }

  function fermer() {
    if (!_m) return;
    const m = _m;
    if (m.etape === "lasso" && racine.KtaSelectionZone) racine.KtaSelectionZone.abandonner();
    if (m.etape === "repere" && racine.ktaDemanderPositionCarte && racine.ktaDemanderPositionCarte.annuler) {
      racine.ktaDemanderPositionCarte.annuler();
    }
    if (m.minuterie) racine.clearInterval(m.minuterie);
    _retirerApercu();
    _retirerBarre();
    _m = null;
    racine.document.removeEventListener("keydown", _echap, true);
    racine.removeEventListener("mktm:plan-ferme", fermer);
    try { m.groupe.clearLayers(); racine.map.removeLayer(m.groupe); } catch (e) { /* carte détruite */ }
    [m.floater, m.panneau].forEach(function (el) { if (el && el.parentNode) el.parentNode.removeChild(el); });
  }

  // Harnais : état lisible sans DOM.
  function etat() {
    if (!_m) return null;
    return { etape: _m.etape, lasso: _m.poly ? _m.poly.length : 0, reperes: _m.reperes.length,
             objets: _m.choix ? _m.choix.objets.length : 0, aCheval: _m.choix ? _m.choix.aCheval : 0,
             calques: _m.calques ? _m.calques.n : 0,
             positions: _m.reperes.map(function (r) { return r.A ? { x: r.A.x, y: r.A.y } : null; }) };
  }

  Object.assign(api, { ouvrir: ouvrir, fermer: fermer, etat: etat, disponible: disponible, appliquer: appliquer });
})(typeof window !== "undefined" ? window : globalThis);
