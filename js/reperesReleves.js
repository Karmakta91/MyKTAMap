/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// reperesReleves.js — repères relevés : vraies positions GPS de points du plan (un puits relevé en surface), une liste
// par plan, à part des données. La carte et le calage ne changent pas : la vérité reste la position déduite du calage.
// Seul usage : la fiche d'un POI repéré avertit si le calage s'en écarte de plus que la précision du relevé + MARGE_M.
// Deux listes : celle du plan (FICHIER du ZIP, lecture seule ici) et celle de la session (payload `reperes`) ; la liste
// vue = leur fusion par uid (le plus récent gagne, une trace postérieure l'emporte), puis un repère par POI (le plus
// récent). Relever, importer, supprimer ou vider n'écrit que dans la session ; le Générateur embarque la fusion.
// ⚠️ contrat : un relevé n'écrit JAMAIS dans le POI (lié par son uid, `poi`) ; « Effacer la session » ne vide pas la
//   liste. Relever (ou rattacher) un POI déjà repéré demande s'il remplace : oui = même uid, nouvelle version ; non =
//   rien. Relevé à plus de ELOIGNEMENT_MAX_M de l'emprise du plan calé : on demande (défaut « Ne pas enregistrer ») ;
//   plan non calé ou import : aucun contrôle.
// 🩸 Plan serveur : le fichier n'est lu que si plan-config le déclare (`reperesReleves`), sinon un 404 par ouverture.
// 🔒 Relever, importer, retirer et vider sont refusés en lecture seule (ktaEditionRefusee) ; GPS refusé en incognito.
// ⚠️ contrat : tout changement de la liste de session émet `mktm:reperes-change` { planId, local } (false = lot
//   appliqué par appliquerSession) : fiches 2D et 3D, fenêtre ; une extension y branche sa synchro.
// Expose window.KtaReperes : calcul pur (normaliser, fusionner, unParPoi, seuilDepasse, distanceEmprise, stable,
//   meilleur, versFichier…) chargeable en Node, puis surPlan, restaurer, liste, ajouter, supprimer, vider,
//   importerTexte, exporter, listeSession, appliquerSession, aIntegrer, etatPoi, noteSuppression, rattacher,
//   eloignementPlan, htmlFiche, htmlBoutonFiche, ouvrirReleve, ouvrirFenetre, generateur.
// Garde-fous : check-reperes-releves.js, smoke/checkup-reperes-releves.js · Doc : data-formats.md, vue-osm.md (§ Repères)

(function (racine) {
  "use strict";

  const FORMAT = "myktamap-reperes-releves";
  const VERSION = 1;
  const FICHIER = "data/kta-reperes.json";
  const MARGE_M = 10;              // au-delà de précision + MARGE_M, la fiche avertit
  const PRECISION_STABLE_M = 10;   // GPS stable : chacun des derniers relevés à ±10 m ou mieux…
  const FIXES_STABLES = 3;         // … sur 3 relevés de suite, à moins de PRECISION_STABLE_M de leur moyenne
  const TTL_TRACE = 90 * 24 * 3600 * 1000;
  const ELOIGNEMENT_MAX_M = 500;   // relevé à plus de 500 m de l'emprise du plan calé : on demande avant d'écrire

  function _fin(v) { return typeof v === "number" && Number.isFinite(v); }
  function _vide() { return { reperes: [], tombstones: [] }; }

  // ── Calcul pur ──

  // Copie propre d'un repère, ou null s'il est inutilisable (identité, position, coordonnées hors plage).
  function normaliserRepere(r) {
    if (!r || typeof r !== "object") return null;
    if (typeof r.uid !== "string" || !r.uid || r.uid.length > 80) return null;
    if (!_fin(r.x) || !_fin(r.y) || !_fin(r.lat) || !_fin(r.lng)) return null;
    if (r.lat < -90 || r.lat > 90 || r.lng < -180 || r.lng > 180) return null;
    const o = { uid: r.uid, updatedAt: _fin(r.updatedAt) ? r.updatedAt : 0, x: r.x, y: r.y, lat: r.lat, lng: r.lng };
    if (typeof r.poi === "string" && r.poi && r.poi.length <= 80) o.poi = r.poi;
    if (Number.isInteger(r.level)) o.level = r.level;
    o.precision = (_fin(r.precision) && r.precision >= 0) ? r.precision : null;
    o.date = (typeof r.date === "string" && !Number.isNaN(Date.parse(r.date))) ? r.date : null;
    o.source = r.source === "gps" ? "gps" : "saisie";
    return o;
  }

  // Fichier (ou état de session) → { reperes, tombstones, ignores }. Accepte un objet { reperes, tombstones } ;
  // tout le reste donne une liste vide. Un uid en double garde le plus récent.
  function normaliser(json) {
    const out = { reperes: [], tombstones: [], ignores: 0 };
    if (!json || typeof json !== "object" || Array.isArray(json)) return out;
    const vus = new Map();
    (Array.isArray(json.reperes) ? json.reperes : []).forEach(function (r) {
      const o = normaliserRepere(r);
      if (!o) { out.ignores++; return; }
      const i = vus.get(o.uid);
      if (i === undefined) { vus.set(o.uid, out.reperes.length); out.reperes.push(o); }
      else if (o.updatedAt >= out.reperes[i].updatedAt) out.reperes[i] = o;
    });
    const traces = new Map();
    (Array.isArray(json.tombstones) ? json.tombstones : []).forEach(function (t) {
      if (t && typeof t.uid === "string" && t.uid && _fin(t.deletedAt)) {
        traces.set(t.uid, Math.max(traces.get(t.uid) || 0, t.deletedAt));
      }
    });
    out.tombstones = Array.from(traces, function (e) { return { uid: e[0], deletedAt: e[1] }; });
    return out;
  }

  // a plus récent que b ? updatedAt, puis date du relevé, puis uid (même verdict sur chaque appareil).
  function _plusRecent(a, b) {
    if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt;
    const da = Date.parse(a.date || "") || 0, db = Date.parse(b.date || "") || 0;
    if (da !== db) return da > db;
    return a.uid > b.uid;
  }

  // Un repère par POI (décision produit) : parmi ceux d'un même `poi`, le plus récent reste, les autres sortent avec
  // une trace datée de la version du gagnant — la même sur chaque appareil, postérieure ou égale à la leur : elle
  // les retire partout sans réhorodater. Repères sans POI : jamais touchés. `l` = { reperes, tombstones } normalisée.
  function unParPoi(l) {
    const gagnant = new Map();
    l.reperes.forEach(function (r) {
      if (!r.poi) return;
      const g = gagnant.get(r.poi);
      if (!g || _plusRecent(r, g)) gagnant.set(r.poi, r);
    });
    const traces = new Map(l.tombstones.map(function (t) { return [t.uid, t.deletedAt]; }));
    const reperes = l.reperes.filter(function (r) {
      const g = r.poi ? gagnant.get(r.poi) : r;
      if (g === r) return true;
      traces.set(r.uid, Math.max(traces.get(r.uid) || 0, g.updatedAt));
      return false;
    });
    const tombstones = Array.from(traces, function (e) { return { uid: e[0], deletedAt: e[1] }; });
    return { reperes: reperes, tombstones: tombstones };
  }

  // Fusion par uid de plusieurs listes { reperes, tombstones } : le plus récent (updatedAt) gagne, à égalité la liste
  // la plus tardive ; une trace postérieure ou égale à la dernière modification retire le repère (pas de
  // résurrection) ; puis un repère par POI (unParPoi). → { reperes, tombstones } (copies).
  function fusionner(listes) {
    const pos = new Map(), res = [], traces = new Map();
    (Array.isArray(listes) ? listes : []).forEach(function (l) {
      const n = normaliser(l);
      n.tombstones.forEach(function (t) { traces.set(t.uid, Math.max(traces.get(t.uid) || 0, t.deletedAt)); });
      n.reperes.forEach(function (r) {
        const i = pos.get(r.uid);
        if (i === undefined) { pos.set(r.uid, res.length); res.push(r); }
        else if (r.updatedAt >= res[i].updatedAt) res[i] = r;
      });
    });
    return unParPoi({
      reperes: res.filter(function (r) { const d = traces.get(r.uid); return d === undefined || d < r.updatedAt; }),
      tombstones: Array.from(traces, function (e) { return { uid: e[0], deletedAt: e[1] }; })
    });
  }

  // Traces de plus de 90 jours retirées (tout appareil a eu le temps de les recevoir), comme ktaUid.js > purge.
  function purger(l, now) {
    const limite = (_fin(now) ? now : Date.now()) - TTL_TRACE;
    return { reperes: l.reperes, tombstones: l.tombstones.filter(function (t) { return t.deletedAt >= limite; }) };
  }

  // Avertir ? Écart (m) au-delà de la précision du relevé (absente = 0) + MARGE_M.
  function seuilDepasse(ecartM, precision) {
    if (!_fin(ecartM)) return false;
    return ecartM > ((_fin(precision) && precision > 0) ? precision : 0) + MARGE_M;
  }

  function _distM(a, b) {
    const R = 6371008.8, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  // Distance (m) d'une position { lat, lng } au contour `coins` ([{ lat, lng }], dans l'ordre : les coins de l'image
  // projetés par le calage), 0 dedans, null si illisible. Plan tangent local autour de la position : juste à quelques
  // dizaines de km près, bien assez pour un seuil de 500 m.
  function distanceEmprise(coins, pos) {
    if (!Array.isArray(coins) || coins.length < 3 || !pos || !_fin(pos.lat) || !_fin(pos.lng)) return null;
    const rad = Math.PI / 180, ky = 6371008.8 * rad, kx = ky * Math.cos(pos.lat * rad);
    const P = [];
    for (let i = 0; i < coins.length; i++) {
      const c = coins[i];
      if (!c || !_fin(c.lat) || !_fin(c.lng)) return null;
      P.push({ x: (c.lng - pos.lng) * kx, y: (c.lat - pos.lat) * ky });
    }
    let dedans = false, min = Infinity;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const a = P[i], b = P[j];
      if ((a.y > 0) !== (b.y > 0) && 0 < (b.x - a.x) * (0 - a.y) / (b.y - a.y) + a.x) dedans = !dedans;
      const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
      const u = l2 ? Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / l2)) : 0;
      min = Math.min(min, Math.hypot(a.x + u * dx, a.y + u * dy));
    }
    return dedans ? 0 : min;
  }
  function tropLoin(distM) { return _fin(distM) && distM > ELOIGNEMENT_MAX_M; }

  // GPS stable ? `fixes` = [{ lat, lng, acc }] dans l'ordre d'arrivée. Les FIXES_STABLES derniers à ±PRECISION_STABLE_M
  // ou mieux, chacun à moins de PRECISION_STABLE_M de leur moyenne → { lat, lng, precision } (moyenne, pire précision),
  // sinon null.
  function stable(fixes) {
    if (!Array.isArray(fixes) || fixes.length < FIXES_STABLES) return null;
    const der = fixes.slice(-FIXES_STABLES);
    const bon = function (f) { return f && _fin(f.lat) && _fin(f.lng) && _fin(f.acc) && f.acc <= PRECISION_STABLE_M; };
    if (!der.every(bon)) return null;
    const m = { lat: 0, lng: 0 };
    der.forEach(function (f) { m.lat += f.lat / der.length; m.lng += f.lng / der.length; });
    if (!der.every(function (f) { return _distM(f, m) <= PRECISION_STABLE_M; })) return null;
    return { lat: m.lat, lng: m.lng, precision: Math.max.apply(null, der.map(function (f) { return f.acc; })) };
  }

  // « Garder quand même » : le relevé le plus précis reçu → { lat, lng, precision } | null.
  function meilleur(fixes) {
    let b = null;
    (Array.isArray(fixes) ? fixes : []).forEach(function (f) {
      if (f && _fin(f.lat) && _fin(f.lng) && _fin(f.acc) && (!b || f.acc < b.acc)) b = f;
    });
    return b ? { lat: b.lat, lng: b.lng, precision: b.acc } : null;
  }

  // Repère le plus récent d'un POI (date du relevé, puis updatedAt).
  function dernierPourPoi(reperes, uid) {
    let b = null;
    (reperes || []).forEach(function (r) {
      if (!r || r.poi !== uid) return;
      const d = Date.parse(r.date || "") || 0, db = b ? (Date.parse(b.date || "") || 0) : -1;
      if (!b || d > db || (d === db && r.updatedAt > b.updatedAt)) b = r;
    });
    return b;
  }

  // Contenu du fichier : format, version, repères triés par uid (un fichier stable d'une génération à l'autre).
  function versFichier(l) {
    const n = normaliser(l);
    n.reperes.sort(function (a, b) { return a.uid < b.uid ? -1 : (a.uid > b.uid ? 1 : 0); });
    return { format: FORMAT, version: VERSION, reperes: n.reperes, tombstones: n.tombstones };
  }

  // Décalage du rognage du Générateur : position sur l'image ramenée au plan rogné.
  function decaler(l, dx, dy) {
    const n = normaliser(l);
    n.reperes.forEach(function (r) { r.x -= dx; r.y -= dy; });
    return { reperes: n.reperes, tombstones: n.tombstones };
  }

  const api = {
    FORMAT: FORMAT, VERSION: VERSION, FICHIER: FICHIER, MARGE_M: MARGE_M, PRECISION_STABLE_M: PRECISION_STABLE_M,
    FIXES_STABLES: FIXES_STABLES, ELOIGNEMENT_MAX_M: ELOIGNEMENT_MAX_M, normaliserRepere: normaliserRepere,
    normaliser: normaliser, fusionner: fusionner, unParPoi: unParPoi, purger: purger, seuilDepasse: seuilDepasse,
    distanceEmprise: distanceEmprise, tropLoin: tropLoin, stable: stable, meilleur: meilleur,
    dernierPourPoi: dernierPourPoi, versFichier: versFichier, decaler: decaler
  };
  racine.KtaReperes = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (!racine.document || typeof racine.document.createElement !== "function") return;

  // ── État du plan ouvert ──

  const _t = function (k, v) { return racine.I18n && racine.I18n.t ? racine.I18n.t(k, v) : k; };
  const _esc = function (s) { return racine.ktaEsc(s); };
  const _ico = function (n) { return racine.ktaIcone(n); };
  const _toast = function (msg, type) {
    if (racine.OOMGuard && typeof racine.OOMGuard.showToast === "function") racine.OOMGuard.showToast(msg, type);
  };

  let _planId = null;
  let _plan = _vide();      // liste du plan (fichier du ZIP ou du dossier serveur)
  let _session = _vide();   // liste de la session (relevés, imports, suppressions)
  let _jeton = 0;
  let _lecture = Promise.resolve();

  function _lectureSeule() {
    return typeof racine.ktaEditionRefusee === "function" && racine.ktaEditionRefusee(true);
  }

  // Texte du fichier du plan ouvert, ou null (pas de fichier : liste vide).
  function _texteDuPlan() {
    const a = typeof racine.getRuntimeAsset === "function" ? racine.getRuntimeAsset(FICHIER) : null;
    if (a && a.file && typeof a.file.text === "function") return a.file.text();
    const pc = racine.PLAN_CONFIG;
    const decl = pc && typeof pc.reperesReleves === "string" ? pc.reperesReleves : "";
    if (!decl || !pc._baseDir || !/(^|\/)kta-reperes\.json$/.test(decl)) return Promise.resolve(null);
    return fetch(decl).then(function (r) { return r.ok ? r.text() : null; });
  }

  // Appelé par sessionPersist.js > onPlanLoaded, avant la restauration : listes remises à zéro, fichier du plan lu.
  function surPlan(planId) {
    _planId = planId || null;
    _plan = _vide();
    _session = _vide();
    const j = ++_jeton;
    if (!_planId) { _lecture = Promise.resolve(); return _lecture; }
    _lecture = Promise.resolve().then(_texteDuPlan).then(function (txt) {
      if (j !== _jeton || !txt) return;
      const n = normaliser(JSON.parse(txt));
      _plan = { reperes: n.reperes, tombstones: n.tombstones };
      console.log("[Reperes] " + n.reperes.length + " repère(s) relevé(s) dans le plan" +
        (n.ignores ? " (" + n.ignores + " illisible(s) ignoré(s))" : ""));
    }).catch(function (e) {
      console.warn("[Reperes] fichier du plan illisible, liste du plan vide :", e && e.message);
    });
    return _lecture;
  }
  function pret() { return _lecture; }

  // Restauration de la session (payload.reperes ; absent = liste vide), doublons d'un même POI fusionnés.
  function restaurer(etat) {
    _session = purger(fusionner([etat]));
  }
  // Pour le payload de session : null si rien (une session sans repère reste « vide »).
  function etatSession() {
    _session = purger(_session);
    if (!_session.reperes.length && !_session.tombstones.length) return null;
    return { reperes: _session.reperes.slice(), tombstones: _session.tombstones.slice() };
  }
  // Empreinte légère (sessionPersist.js > _signatureLegere) : un relevé ou une suppression rend la session sale.
  function signature() {
    let m = 0;
    _session.reperes.forEach(function (r) { if (r.updatedAt > m) m = r.updatedAt; });
    _session.tombstones.forEach(function (t) { if (t.deletedAt > m) m = t.deletedAt; });
    return _session.reperes.length + ":" + _session.tombstones.length + ":" + m;
  }
  function complet() { return fusionner([_plan, _session]); }
  function liste() { return complet().reperes; }

  function _sauver() {
    if (racine.SessionPersist && typeof racine.SessionPersist.save === "function") {
      try { racine.SessionPersist.save({ force: true }); } catch (e) { /* le poll de SessionPersist rattrape */ }
    }
  }
  // Liste de session changée (contrat d'en-tête) : fiche de la carte et fenêtre à jour, puis l'événement (la vue 3D
  // redessine sa fiche, une extension synchronise).
  function _signaler(local) {
    _rafraichirFiche();
    _majFenetre();
    try {
      racine.dispatchEvent(new racine.CustomEvent("mktm:reperes-change", { detail: { planId: _planId, local: !!local } }));
    } catch (e) { /* aucun abonné ne bloque une écriture */ }
  }

  // Ajoute (ou remplace, même uid) un repère dans la session → le repère écrit, ou null s'il est invalide.
  function ajouter(r) {
    const src = Object.assign({}, r);
    if (typeof src.uid !== "string" || !src.uid) {
      src.uid = racine.KtaUid ? racine.KtaUid.genUid("rp") : "rp_" + Date.now().toString(36);
    }
    src.updatedAt = Date.now();
    const o = normaliserRepere(src);
    if (!o) return null;
    _session.reperes = _session.reperes.filter(function (x) { return x.uid !== o.uid; }).concat([o]);
    _session.tombstones = _session.tombstones.filter(function (t) { return t.uid !== o.uid; });
    _sauver();
    _signaler(true);
    return o;
  }
  function _tracer(uids) {
    const now = Date.now();
    const s = new Set(uids);
    _session.reperes = _session.reperes.filter(function (x) { return !s.has(x.uid); });
    _session.tombstones = _session.tombstones.filter(function (t) { return !s.has(t.uid); })
      .concat(uids.map(function (u) { return { uid: u, deletedAt: now }; }));
  }
  function supprimer(uid) {
    if (typeof uid !== "string" || !uid) return false;
    _tracer([uid]);
    _sauver();
    _signaler(true);
    return true;
  }
  // Vide la liste vue : une trace par repère (sinon la liste du plan les ferait revenir). → nombre retiré.
  function vider() {
    const uids = liste().map(function (r) { return r.uid; });
    if (uids.length) { _tracer(uids); _sauver(); _signaler(true); }
    return uids.length;
  }
  // Import d'un fichier JSON : fusion par uid dans la session. → { ok, ajoutes, misAJour, ignores } | { ok: false }.
  function importerTexte(txt) {
    let json;
    try { json = JSON.parse(txt); } catch (e) { return { ok: false }; }
    if (!json || typeof json !== "object" || !Array.isArray(json.reperes)) return { ok: false };
    const n = normaliser(json);
    const avant = new Map(liste().map(function (r) { return [r.uid, r.updatedAt]; }));
    _session = fusionner([_session, n]);
    const apres = liste();
    let ajoutes = 0, misAJour = 0;
    apres.forEach(function (r) {
      if (!avant.has(r.uid)) ajoutes++;
      else if (avant.get(r.uid) !== r.updatedAt) misAJour++;
    });
    _sauver();
    _signaler(true);
    return { ok: true, ajoutes: ajoutes, misAJour: misAJour, ignores: n.ignores };
  }
  function exporter() { return versFichier(complet()); }

  // Version vue de chaque uid de la session (repère : updatedAt, trace : deletedAt).
  function _versions(l) {
    const m = new Map();
    l.reperes.forEach(function (r) { m.set(r.uid, "r" + r.updatedAt); });
    l.tombstones.forEach(function (t) { m.set(t.uid, (m.get(t.uid) || "") + "t" + t.deletedAt); });
    return m;
  }
  // Lot reçu d'une extension (prise KtaExtensions.appliquerReperes) : fusion par uid dans la session, comme un import
  // mais sans compter de nouveauté locale (`local: false`). ⚠️ Aucune date n'est touchée : celle de l'appareil qui a
  // relevé fait foi pour la fusion chez tous. → { appliques } (uids dont la version a changé), null si `planId`
  // n'est pas le plan de la liste.
  function appliquerSession(lot, planId) {
    if (!_planId || planId !== _planId) return null;
    const avant = _versions(_session);
    _session = fusionner([_session, normaliser(lot)]);
    const apres = _versions(_session);
    let n = 0;
    apres.forEach(function (v, uid) { if (avant.get(uid) !== v) n++; });
    if (n) { _sauver(); _signaler(false); }
    return { appliques: n };
  }
  // Changements de la session que le fichier du plan n'a pas (« Mettre à jour le plan », majPlan.js) : repère neuf
  // ou plus récent, repère du plan retiré. Une trace sur un repère inconnu du plan ne compte pas.
  function aIntegrer() {
    const avant = new Map(fusionner([_plan]).reperes.map(function (r) { return [r.uid, r.updatedAt]; }));
    const apres = complet().reperes;
    const vus = new Set(apres.map(function (r) { return r.uid; }));
    let n = apres.filter(function (r) { return avant.get(r.uid) !== r.updatedAt; }).length;
    avant.forEach(function (v, uid) { if (!vus.has(uid)) n++; });
    return n;
  }

  // Liste de session d'un plan (Générateur, mise à jour) : en mémoire pour le plan ouvert, sinon lue dans sa session.
  function listeSession(planId) {
    if (planId && planId === _planId) {
      return { reperes: _session.reperes.slice(), tombstones: _session.tombstones.slice() };
    }
    if (!planId || !racine.SessionPersist || typeof racine.SessionPersist.getSaved !== "function") return _vide();
    try {
      const p = racine.SessionPersist.getSaved(planId);
      const n = normaliser(p && p.reperes);
      return { reperes: n.reperes, tombstones: n.tombstones };
    } catch (e) { return _vide(); }
  }

  // ── Fiche du POI ──

  function _calage() {
    const OV = racine.OsmView, KE = racine.KmzExport;
    const g = OV && typeof OV.getGeorefEffectif === "function" ? OV.getGeorefEffectif() : null;
    if (!g || !KE || typeof KE.buildTransformCalib !== "function") return null;
    try { return KE.buildTransformCalib(g); } catch (e) { return null; }
  }
  // Coins de l'image projetés par le calage effectif ([{ lat, lng }] × 4), null sans calage.
  function _coinsPlan() {
    const t = _calage(), KE = racine.KmzExport, A = racine.APP_CONFIG;
    if (!t || !A || !_fin(A.imageWidth) || !_fin(A.imageHeight)) return null;
    const W = A.imageWidth, H = A.imageHeight;
    const c = [[0, 0], [W, 0], [W, H], [0, H]].map(function (p) { return KE.planToGps(t, p[0], p[1]); });
    return c.every(function (g) { return g && _fin(g.lat) && _fin(g.lng); }) ? c : null;
  }
  // Distance (m) d'une position à l'emprise du plan calé (0 dedans), null si le plan n'est pas calé.
  function eloignementPlan(pos) {
    const c = _coinsPlan();
    return c ? distanceEmprise(c, pos) : null;
  }
  function _cible(point) {
    const P = racine.KtaPoiPrecis;
    const c = P && typeof P.cible === "function" ? P.cible(point) : null;
    return c && _fin(c.x) && _fin(c.y) ? c : { x: Number(point.x) || 0, y: Number(point.y) || 0 };
  }
  // Écart (m) entre la position déduite du calage et le dernier relevé du POI, ou null (pas de relevé, pas de calage).
  function ecartPoi(point) {
    if (!point || typeof point.uid !== "string" || !point.uid) return null;
    const r = dernierPourPoi(liste(), point.uid);
    if (!r) return null;
    const t = _calage(), KE = racine.KmzExport;
    if (!t) return null;
    const c = _cible(point);
    const g = KE.planToGps(t, c.x, c.y);
    if (!g) return null;
    const d = typeof KE.distanceM === "function" ? KE.distanceM(g, r) : _distM(g, r);
    return { ecartM: d, precision: r.precision, repere: r };
  }
  function _fmt(m) {
    return typeof racine.formatDistance === "function" ? racine.formatDistance(m, 0) : Math.round(m) + " m";
  }

  // Fiche du POI (construite à son ouverture : le calcul n'a lieu que là). Avertissement au-delà du seuil, texte =
  // l'écart seul ; rien sans relevé, sans calage ou en deçà. Point sans uid : rien.
  function htmlFiche(point) {
    if (!point || typeof point.uid !== "string" || !point.uid) return "";
    const e = ecartPoi(point);
    if (!e || !seuilDepasse(e.ecartM, e.precision)) return "";
    return '<div class="kta-reperes-avert" data-kta-reperes-avert="1">' + _ico("triangle-alert") + " " +
      _esc(_t("reperes.fiche.ecart", { d: _fmt(e.ecartM) })) + '</div>';
  }
  // Bouton « Relever ma position », même hors modification (il n'écrit pas dans le POI) ; pas en lecture seule.
  function htmlBoutonFiche(point) {
    if (!point || typeof point.uid !== "string" || !point.uid || _lectureSeule()) return "";
    return '<div class="kta-popup-actions">' +
      '<button class="kta-popup-btn" type="button" data-kta-act="repere-relever" ' +
        'data-kta-uid="' + _esc(point.uid) + '" ' +
        'title="' + _esc(_t("reperes.fiche.releverTitre")) + '">' + _ico("locate-fixed") + " " +
        _esc(_t("reperes.fiche.relever")) + '</button>' +
      '</div>';
  }

  function _tousLesPoints() {
    const a = typeof racine.getEditorPoints === "function" ? (racine.getEditorPoints() || []) : [];
    const b = typeof racine.getAllEmbeddedPoints === "function" ? (racine.getAllEmbeddedPoints() || []) : [];
    return a.concat(b);
  }
  function _pointParUid(uid) {
    return _tousLesPoints().find(function (p) { return p && p.uid === uid; }) || null;
  }
  // État du point lié à un repère : "present" (session ou calque chargé — filtres, niveaux masqués et calques
  // cachés ne retirent rien de ces listes), "supprime" (trace de suppression KtaUid, ordinaire ou de copie de calque),
  // "introuvable" (ni l'un ni l'autre : calque pas chargé, autre version du plan), "aucun" (repère sans point).
  // ⚠️ contrat (décision produit) : un point supprimé garde son repère ; seul un retrait explicite l'enlève.
  function etatPoi(uid) {
    if (typeof uid !== "string" || !uid) return "aucun";
    if (_pointParUid(uid)) return "present";
    const K = racine.KtaUid;
    const trace = K && ((typeof K.getTombstones === "function" &&
      K.getTombstones().some(function (t) { return t && t.uid === uid; })) ||
      (typeof K.estTraceCopie === "function" && K.estTraceCopie(uid)));
    return trace ? "supprime" : "introuvable";
  }
  // Ligne à ajouter à la confirmation (ou au message) de suppression de points : « son repère est gardé » si au
  // moins un des uids a un repère, sinon "".
  function noteSuppression(uids) {
    const s = new Set((Array.isArray(uids) ? uids : []).filter(function (u) { return typeof u === "string" && u; }));
    if (!s.size) return "";
    const n = new Set(liste().filter(function (r) { return s.has(r.poi); }).map(function (r) { return r.poi; })).size;
    if (!n) return "";
    return n === 1 ? _t("reperes.suppr.garde") : _t("reperes.suppr.gardes", { n: n });
  }
  function _rafraichirFiche() {
    try { if (racine.map && racine.map._popup && racine.map._popup.isOpen()) racine.map._popup.update(); }
    catch (e) { /* fiche fermée entre-temps */ }
  }

  // ── Fenêtre « Relever ma position » ──

  const ID_RELEVE = "kta-reperes-releve";
  let _r = null;   // { el, uid, point, fixes, watch, mode }

  function _incognito() {
    try { return !!(racine.IncognitoMode && racine.IncognitoMode.isActive && racine.IncognitoMode.isActive()); }
    catch (e) { return false; }
  }
  function _arreterGps() {
    if (_r && _r.watch !== null && navigator.geolocation) {
      try { navigator.geolocation.clearWatch(_r.watch); } catch (e) { /* déjà arrêté */ }
    }
    if (_r) _r.watch = null;
  }
  function _zone(nom) { return _r ? _r.el.querySelector('[data-reperes-zone="' + nom + '"]') : null; }

  function _majGps(msg) {
    if (!_r) return;
    const b = meilleur(_r.fixes), z = _zone("gps-etat");
    const der = _r.fixes.length ? _r.fixes[_r.fixes.length - 1] : null;
    let txt = msg || "";
    if (!txt && der) {
      txt = _t("reperes.releve.precision", { acc: Math.round(der.acc) }) + " — " +
        _t("reperes.releve.attente", { n: _r.serie, total: FIXES_STABLES, max: PRECISION_STABLE_M });
    } else if (!txt) txt = _t("reperes.releve.recherche");
    if (z) z.textContent = txt;
    const garder = _r.el.querySelector('[data-reperes="garder"]');
    if (garder) garder.disabled = !b;
  }

  function _precTxt(p) { return _fin(p) ? "±" + _fmt(p) : _t("reperes.remplacer.sansPrecision"); }
  function _dateHeure(iso) {
    const d = Date.parse(iso || "");
    if (!d) return "—";
    return new Date(d).toLocaleString(racine.ktaLocale ? racine.ktaLocale() : "fr-FR",
      { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  }
  // « Remplacer le relevé du … (±…) par celui-ci (±…) ? » → Promise<bool>.
  function _confirmerRemplacer(ancien, neuf) {
    return racine.ktaConfirm(_esc(_t("reperes.remplacer.question", {
      date: _dateHeure(ancien.date), avant: _precTxt(ancien.precision), apres: _precTxt(neuf.precision)
    })), { titre: _esc(_t("reperes.remplacer.titre")), okLabel: _esc(_t("reperes.remplacer.ok")),
           id: "kta-reperes-confirm" });
  }
  // Relevé loin du plan calé : « Ne pas enregistrer » est le bouton par défaut (focus, Entrée) ; Échap aussi n'écrit
  // rien. → Promise<bool> (true = enregistrer). Plan non calé ou position dedans/proche : true sans question.
  function _confirmerLoin(pos) {
    const d = eloignementPlan(pos);
    if (!tropLoin(d)) return Promise.resolve(true);
    return racine.ktaConfirm(_esc(_t("reperes.loin.question", { d: _fmt(d) })), {
      titre: _esc(_t("reperes.loin.titre")), okLabel: _esc(_t("reperes.loin.non")), sansAnnuler: true,
      autre: { label: _t("reperes.loin.forcer"), valeur: "forcer" }, id: "kta-reperes-confirm"
    }).then(function (v) { return v === "forcer"; });
  }

  // Relevé prêt : loin du plan ? POI déjà repéré ? puis écriture. Le GPS s'arrête pendant les questions (un relevé
  // stable suivant les reposerait). Refus « loin » en saisie : la fenêtre reste, pour corriger les coordonnées.
  // → Promise<repère écrit | null>.
  function _enregistrer(pos, source) {
    if (!_r || _r.attente) return Promise.resolve(null);
    if (_lectureSeule()) return Promise.resolve(null);
    const r = _r;
    r.attente = true;
    _arreterGps();
    const c = _cible(r.point);
    const rep = { poi: r.uid, x: c.x, y: c.y, lat: pos.lat, lng: pos.lng,
                  precision: _fin(pos.precision) ? Math.round(pos.precision * 10) / 10 : null,
                  date: new Date().toISOString(), source: source };
    if (Number.isInteger(r.point.level)) rep.level = r.point.level;
    return _confirmerLoin(rep).then(function (oui) {
      if (!oui) return "loin";
      const ancien = dernierPourPoi(liste(), r.uid);
      if (!ancien) return null;
      return _confirmerRemplacer(ancien, rep).then(function (ok) { return ok ? ancien : "non"; });
    }).then(function (res) {
      if (_r !== r) return null;   // fenêtre fermée pendant la question (plan quitté)
      if (res === "loin" && r.mode === "saisie") {
        r.attente = false;
        const champ = r.el.querySelector('[data-reperes-champ="coords"]');
        if (champ) champ.focus();
        return null;
      }
      if (res === "loin" || res === "non" || _lectureSeule()) { fermerReleve(); return null; }
      if (res) rep.uid = res.uid;   // remplace : même repère, nouvelle version
      const o = ajouter(rep);
      fermerReleve();
      if (o) {
        const msg = o.precision !== null ? _t("reperes.releve.fait", { acc: _fmt(o.precision) }) : _t("reperes.releve.faitSans");
        _toast(msg, "success");
        _rafraichirFiche();
      }
      return o;
    });
  }

  function _demarrerGps() {
    if (!_r) return;
    _arreterGps();
    _r.fixes = [];
    _r.serie = 0;
    if (_incognito()) { _majGps(_t("osm.gps.incognito.toast")); return; }
    if (!navigator.geolocation) { _majGps(_t("osm.gps.unavailable")); return; }
    _majGps();
    _r.watch = navigator.geolocation.watchPosition(function (p) {
      if (!_r || _r.mode !== "gps" || _r.attente) return;
      const f = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy };
      if (!_fin(f.lat) || !_fin(f.lng) || !_fin(f.acc)) return;
      _r.fixes.push(f);
      if (_r.fixes.length > 30) _r.fixes.shift();
      _r.serie = f.acc <= PRECISION_STABLE_M ? Math.min(_r.serie + 1, FIXES_STABLES) : 0;
      const s = stable(_r.fixes);
      if (s) { _enregistrer(s, "gps"); return; }
      _majGps();
    }, function (err) {
      let cle = "osm.gps.err.generic";
      if (err && err.code === 1) cle = "osm.gps.err.permission";
      else if (err && err.code === 2) cle = "osm.gps.err.unavailable";
      else if (err && err.code === 3) cle = "osm.gps.err.timeout";
      _majGps(_t(cle));
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
  }

  function _mode(m) {
    if (!_r) return;
    _r.mode = m;
    _r.el.querySelectorAll("[data-reperes-onglet]").forEach(function (b) {
      b.classList.toggle("kta-actif", b.getAttribute("data-reperes-onglet") === m);
      b.setAttribute("aria-pressed", b.getAttribute("data-reperes-onglet") === m ? "true" : "false");
    });
    _zone("gps").hidden = m !== "gps";
    _zone("saisie").hidden = m !== "saisie";
    if (m === "gps") _demarrerGps(); else _arreterGps();
  }

  function _validerSaisie() {
    if (!_r) return null;
    const champ = _r.el.querySelector('[data-reperes-champ="coords"]');
    const prec = _r.el.querySelector('[data-reperes-champ="precision"]');
    const err = _zone("saisie-err");
    const RS = racine.KtaRecalerSecteur;
    const ll = RS && typeof RS.lireGps === "function" ? RS.lireGps(champ ? champ.value : "") : null;
    const pv = prec && String(prec.value).trim() !== "" ? Number(String(prec.value).replace(",", ".")) : null;
    if (!ll || (pv !== null && !(_fin(pv) && pv >= 0))) {
      if (err) {
        err.textContent = _t(ll ? "reperes.releve.precisionInvalide" : "reperes.releve.formatInvalide");
        err.hidden = false;
      }
      return null;
    }
    return _enregistrer({ lat: ll.lat, lng: ll.lng, precision: pv }, "saisie");
  }

  function _echapReleve(e) {
    if (!_r || e.key !== "Escape" || e.repeat) return;
    e.stopPropagation();
    fermerReleve();
  }

  // Ouvre la fenêtre de relevé pour le POI `uid`. → bool (refus : lecture seule, POI introuvable).
  function ouvrirReleve(uid) {
    if (_lectureSeule()) return false;
    const point = _pointParUid(uid);
    if (!point) { console.warn("[Reperes] POI introuvable :", uid); return false; }
    fermerReleve();
    const el = racine.document.createElement("div");
    el.id = ID_RELEVE;
    el.className = "kta-readme-modal-overlay";
    const nom = String(point.nom || point.id || "");
    el.innerHTML = `
      <div class="kta-readme-modal-boite kta-recal-boite" role="dialog" aria-modal="true">
        <div class="kta-readme-modal-header">
          <span class="kta-readme-modal-titre">${_ico("locate-fixed")} ${_esc(_t("reperes.releve.titre"))}</span>
          <button class="kta-panneau-close" data-reperes="fermer" aria-label="${_esc(_t("reperes.fermer"))}">✕</button>
        </div>
        <div class="kta-readme-modal-corps kta-recal-corps">
          <p class="kta-recal-note"><strong>${_esc(nom)}</strong></p>
          <p class="kta-recal-note kta-recal-petit">${_esc(_t("reperes.releve.intro"))}</p>
          <div class="kta-recal-onglets">
            <button type="button" class="kta-btn kta-btn-ghost kta-btn-small kta-recal-onglet" data-reperes-onglet="gps">
              ${_ico("satellite")} ${_esc(_t("reperes.releve.ongletGps"))}</button>
            <button type="button" class="kta-btn kta-btn-ghost kta-btn-small kta-recal-onglet" data-reperes-onglet="saisie">
              ${_ico("keyboard")} ${_esc(_t("reperes.releve.ongletSaisie"))}</button>
          </div>
          <div class="kta-recal-panneau" data-reperes-zone="gps">
            <div class="kta-recal-recap" data-reperes-zone="gps-etat" aria-live="polite"></div>
            <div class="kta-conv-actions kta-recal-actions">
              <button type="button" class="kta-btn kta-btn-ghost" data-reperes="fermer">${_esc(_t("reperes.annuler"))}</button>
              <button type="button" class="kta-btn kta-btn-ghost" data-reperes="garder" disabled>${_ico("check")}
                ${_esc(_t("reperes.releve.garder"))}</button>
            </div>
          </div>
          <div class="kta-recal-panneau" data-reperes-zone="saisie" hidden>
            <label class="kta-cfg-label" for="kta-reperes-coords">${_esc(_t("reperes.releve.coords"))}</label>
            <input class="kta-cfg-input" id="kta-reperes-coords" data-reperes-champ="coords" type="text" autocomplete="off"
              placeholder="${_esc(_t("reperes.releve.coordsExemple"))}">
            <label class="kta-cfg-label" for="kta-reperes-precision">${_esc(_t("reperes.releve.precisionChamp"))}</label>
            <input class="kta-cfg-input" id="kta-reperes-precision" data-reperes-champ="precision" type="text"
              inputmode="decimal" autocomplete="off">
            <div class="kta-recal-warn kta-recal-bloque" data-reperes-zone="saisie-err" hidden></div>
            <div class="kta-conv-actions kta-recal-actions">
              <button type="button" class="kta-btn kta-btn-ghost" data-reperes="fermer">${_esc(_t("reperes.annuler"))}</button>
              <button type="button" class="kta-btn kta-btn-primary" data-reperes="enregistrer">${_ico("save")}
                ${_esc(_t("reperes.releve.enregistrer"))}</button>
            </div>
          </div>
        </div>
      </div>`;
    _r = { el: el, uid: uid, point: point, fixes: [], serie: 0, watch: null, mode: null, attente: false };
    el.addEventListener("click", function (ev) {
      if (ev.target === el) { fermerReleve(); return; }
      const o = ev.target.closest && ev.target.closest("[data-reperes-onglet]");
      if (o) { _mode(o.getAttribute("data-reperes-onglet")); return; }
      const b = ev.target.closest && ev.target.closest("[data-reperes]");
      if (!b) return;
      const a = b.getAttribute("data-reperes");
      if (a === "fermer") fermerReleve();
      else if (a === "garder") { const m = meilleur(_r.fixes); if (m) _enregistrer(m, "gps"); }
      else if (a === "enregistrer") _validerSaisie();
    });
    el.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" && ev.target && ev.target.hasAttribute && ev.target.hasAttribute("data-reperes-champ")) {
        ev.preventDefault();
        _validerSaisie();
      }
    });
    racine.document.documentElement.appendChild(el);
    racine.document.addEventListener("keydown", _echapReleve, true);
    racine.addEventListener("mktm:plan-ferme", fermerReleve);
    _mode(_incognito() || !navigator.geolocation ? "saisie" : "gps");
    return true;
  }
  function fermerReleve() {
    if (!_r) return;
    _arreterGps();
    const el = _r.el;
    _r = null;
    racine.document.removeEventListener("keydown", _echapReleve, true);
    racine.removeEventListener("mktm:plan-ferme", fermerReleve);
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }
  function etatReleve() {
    return _r ? { mode: _r.mode, fixes: _r.fixes.length, serie: _r.serie, gps: _r.watch !== null } : null;
  }

  // ── Fenêtre « Repères relevés » (Réglages du plan › Géoréférencement) ──

  const ID_FEN = "kta-reperes-modal";
  let _f = null;   // élément de la fenêtre

  function _dateCourte(iso) {
    const d = Date.parse(iso || "");
    if (!d) return "";
    return new Date(d).toLocaleDateString(racine.ktaLocale ? racine.ktaLocale() : "fr-FR");
  }
  function _nomPoi(uid) {
    const p = uid ? _pointParUid(uid) : null;
    return p ? String(p.nom || p.id || "") : "";
  }
  function _ligne(r, etat) {
    const nom = etat === "present" ? (_nomPoi(r.poi) || r.poi)
      : _t(etat === "supprime" ? "reperes.fen.poiSupprime" : (etat === "introuvable" ? "reperes.fen.poiIntrouvable"
        : "reperes.fen.sansPoi"));
    const rattacher = etat === "present" ? "" :
      '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-reperes-rattacher="' + _esc(r.uid) + '" ' +
        (_lectureSeule() ? "disabled " : "") + 'title="' + _esc(_t("reperes.fen.rattacherTitre")) + '">' +
        _ico("link") + " " + _esc(_t("reperes.fen.rattacher")) + '</button>';
    const meta = [_dateCourte(r.date), _t(r.source === "gps" ? "reperes.fen.sourceGps" : "reperes.fen.sourceSaisie")];
    if (r.precision !== null) meta.push("±" + _fmt(r.precision));
    return '<div class="kta-recal-repere" data-reperes-ligne="' + _esc(r.uid) + '">' +
      '<span class="kta-recal-repere-nom">' + _esc(nom) + ' <span class="kta-tx-muted">' +
      _esc(meta.filter(Boolean).join(" · ")) + '</span></span>' + rattacher +
      '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-reperes-retirer="' + _esc(r.uid) + '" ' +
        (_lectureSeule() ? "disabled " : "") +
        'aria-label="' + _esc(_t("reperes.fen.retirer")) + '" title="' + _esc(_t("reperes.fen.retirer")) + '">' +
        _ico("x") + '</button>' +
      '</div>';
  }
  function _majFenetre() {
    if (!_f) return;
    const l = liste();
    _f.querySelector('[data-reperes-zone="nombre"]').textContent = _t("reperes.nombre", { n: l.length });
    // Repères sans point (supprimé, introuvable ou jamais lié) en tête : ils n'avertissent nulle part.
    const etats = new Map(l.map(function (r) { return [r.uid, etatPoi(r.poi)]; }));
    const morts = l.filter(function (r) { return etats.get(r.uid) !== "present"; });
    const vivants = l.filter(function (r) { return etats.get(r.uid) === "present"; });
    _f.querySelector('[data-reperes-zone="liste"]').innerHTML =
      (morts.length ? '<div class="kta-cfg-label kta-recal-titre-section" data-reperes-zone="morts">' +
        _esc(_t("reperes.fen.sansPoint", { n: morts.length })) + '</div>' : "") +
      morts.map(function (r) { return _ligne(r, etats.get(r.uid)); }).join("") +
      vivants.map(function (r) { return _ligne(r, "present"); }).join("");
    _f.querySelector('[data-reperes="exporter"]').disabled = !l.length;
    _f.querySelector('[data-reperes="importer"]').disabled = _lectureSeule();
    _f.querySelector('[data-reperes="vider"]').disabled = !l.length || _lectureSeule();
    const nb = racine.document.getElementById("cfg_reperes_nb");   // bouton des Réglages (interfaceConfig.js)
    if (nb) nb.textContent = "(" + l.length + ")";
  }
  function _nomFichierExport() {
    const nom = (racine.PLAN_CONFIG && racine.PLAN_CONFIG.plan && racine.PLAN_CONFIG.plan.name) || "plan";
    return "reperes-releves_" + String(nom).replace(/[^a-zA-Z0-9_-]/g, "_").toLowerCase() + ".json";
  }
  function telechargerExport() {
    const blob = new Blob([JSON.stringify(exporter(), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = racine.document.createElement("a");
    a.href = url; a.download = _nomFichierExport();
    racine.document.body.appendChild(a);
    a.click();
    a.remove();
    racine.setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }
  // Annonce du résultat d'un import (fenêtre ou Générateur).
  function _annoncerImport(r) {
    if (!r || !r.ok) { racine.ktaAlerte(_t("reperes.import.invalide"), { type: "erreur" }); return; }
    _toast(_t("reperes.import.fait", { a: r.ajoutes, m: r.misAJour }) +
      (r.ignores ? " " + _t("reperes.import.ignores", { n: r.ignores }) : ""), "success");
  }
  function _confirmerVider(n) {
    return racine.ktaConfirm(_esc(_t("reperes.vider.confirm", { n: n })), {
      titre: _esc(_t("reperes.vider.titre")), okLabel: _esc(_t("reperes.vider.ok")), id: "kta-reperes-confirm"
    });
  }
  function _echapFen(e) {
    if (!_f || e.key !== "Escape" || e.repeat || _r || _rat) return;
    if (racine.document.getElementById("kta-reperes-confirm")) return;
    e.stopPropagation();
    fermerFenetre();
  }
  // ── Rattacher un repère à un point ──
  // La fenêtre se met de côté, un bandeau dit quoi faire ; le point dont la fiche s'ouvre ensuite sur la carte
  // (son bouton « Relever ma position » porte son uid) reçoit le repère : nouveau `poi`, position du point, date du
  // geste (une modification du repère, partagée comme les autres). Annuler / Échap : rien ne change.
  // 🩸 Pas de `.kta-iti-floater` : ce bandeau-là met la carte en mode clic et aucune fiche ne s'ouvrirait.
  let _rat = null;   // { uid, bandeau }
  function rattacher(uid) {
    if (_ecritureRefusee() || !racine.map || !liste().some(function (r) { return r.uid === uid; })) return false;
    finirRattacher();
    const b = racine.document.createElement("div");
    b.id = "kta-reperes-rattacher";
    b.className = "kta-reperes-bandeau";
    b.setAttribute("role", "status");
    b.innerHTML = _ico("link") + '<span class="kta-reperes-bandeau-msg"></span>' +
      '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-reperes-rat="annuler"></button>';
    b.querySelector(".kta-reperes-bandeau-msg").textContent = _t("reperes.rattacher.consigne");
    b.querySelector("[data-reperes-rat]").textContent = _t("reperes.rattacher.annuler");
    b.addEventListener("click", function (ev) { if (ev.target.closest("[data-reperes-rat]")) finirRattacher(); });
    racine.document.documentElement.appendChild(b);
    if (_f) _f.style.display = "none";
    _rat = { uid: uid, bandeau: b };
    racine.map.on("popupopen", _surFicheRat);
    racine.document.addEventListener("keydown", _echapRat, true);
    return true;
  }
  function _echapRat(e) {
    if (!_rat || e.key !== "Escape") return;
    e.stopPropagation();
    finirRattacher();
  }
  function finirRattacher() {
    if (!_rat) return;
    if (_rat.bandeau.parentNode) _rat.bandeau.parentNode.removeChild(_rat.bandeau);
    racine.map.off("popupopen", _surFicheRat);
    racine.document.removeEventListener("keydown", _echapRat, true);
    _rat = null;
    if (_f) { _f.style.display = ""; _majFenetre(); }
  }
  function _surFicheRat(e) {
    if (!_rat) return;
    const uidRep = _rat.uid;
    const el = e && e.popup && typeof e.popup.getElement === "function" ? e.popup.getElement() : null;
    const btn = el && el.querySelector('[data-kta-act="repere-relever"][data-kta-uid]');
    const p = btn ? _pointParUid(btn.getAttribute("data-kta-uid")) : null;
    if (!p) { _toast(_t("reperes.rattacher.sansUid"), "warn"); return; }
    const r = liste().find(function (x) { return x.uid === uidRep; });
    finirRattacher();
    if (!r || _ecritureRefusee()) return;
    const c = _cible(p);
    const o = Object.assign({}, r, { poi: p.uid, x: c.x, y: c.y });
    if (Number.isInteger(p.level)) o.level = p.level; else delete o.level;
    // Le point a déjà son repère : le remplacer (trace sur l'ancien) ou ne rien faire.
    const ancien = liste().find(function (x) { return x.poi === p.uid && x.uid !== r.uid; });
    const ecrire = function () {
      if (_ecritureRefusee()) return;
      if (ancien) _tracer([ancien.uid]);
      if (ajouter(o)) _toast(_t("reperes.rattacher.fait", { nom: String(p.nom || p.id || "") }), "success");
    };
    if (!ancien) { ecrire(); return; }
    _confirmerRemplacer(ancien, o).then(function (oui) { if (oui) ecrire(); });
  }

  // 🔒 Écrire dans la liste (importer, retirer, vider) : refusé en lecture seule, avec le message de l'app.
  function _ecritureRefusee() {
    return typeof racine.ktaEditionRefusee === "function" && racine.ktaEditionRefusee();
  }
  function ouvrirFenetre() {
    if (!_planId) return false;
    fermerFenetre();
    const el = racine.document.createElement("div");
    el.id = ID_FEN;
    el.className = "kta-readme-modal-overlay";
    el.innerHTML = `
      <div class="kta-readme-modal-boite kta-recal-boite" role="dialog" aria-modal="true">
        <div class="kta-readme-modal-header">
          <span class="kta-readme-modal-titre">${_ico("map-pinned")} ${_esc(_t("reperes.titre"))}</span>
          <button class="kta-panneau-close" data-reperes="fermer" aria-label="${_esc(_t("reperes.fermer"))}">✕</button>
        </div>
        <div class="kta-readme-modal-corps kta-recal-corps">
          <p class="kta-recal-note kta-recal-petit">${_esc(_t("reperes.fen.intro"))}</p>
          <div class="kta-cfg-label kta-recal-titre-section" data-reperes-zone="nombre"></div>
          <div class="kta-recal-liste-reperes" data-reperes-zone="liste"></div>
          <input type="file" accept=".json,application/json" data-reperes-champ="fichier" hidden>
          <div class="kta-conv-actions kta-recal-actions">
            <button type="button" class="kta-btn kta-btn-ghost" data-reperes="exporter">${_ico("save")}
              ${_esc(_t("reperes.exporter"))}</button>
            <button type="button" class="kta-btn kta-btn-ghost" data-reperes="importer">${_ico("folder-input")}
              ${_esc(_t("reperes.importer"))}</button>
            <button type="button" class="kta-btn kta-btn-ghost" data-reperes="vider">${_ico("trash-2")}
              ${_esc(_t("reperes.vider.btn"))}</button>
          </div>
        </div>
      </div>`;
    _f = el;
    el.addEventListener("click", function (ev) {
      if (ev.target === el) { fermerFenetre(); return; }
      const x = ev.target.closest && ev.target.closest("[data-reperes-retirer]");
      if (x) { if (!_ecritureRefusee()) supprimer(x.getAttribute("data-reperes-retirer")); return; }
      const rat = ev.target.closest && ev.target.closest("[data-reperes-rattacher]");
      if (rat) { rattacher(rat.getAttribute("data-reperes-rattacher")); return; }
      const b = ev.target.closest && ev.target.closest("[data-reperes]");
      if (!b) return;
      const a = b.getAttribute("data-reperes");
      if (a === "fermer") fermerFenetre();
      else if (a === "exporter") telechargerExport();
      else if (a === "importer") { if (!_ecritureRefusee()) el.querySelector('[data-reperes-champ="fichier"]').click(); }
      else if (a === "vider") {
        const n = liste().length;
        if (!n || _ecritureRefusee()) return;
        _confirmerVider(n).then(function (oui) { if (oui && !_ecritureRefusee()) vider(); });
      }
    });
    el.querySelector('[data-reperes-champ="fichier"]').addEventListener("change", function (ev) {
      const fic = ev.target.files && ev.target.files[0];
      ev.target.value = "";
      if (!fic) return;
      fic.text().then(function (txt) { if (!_ecritureRefusee()) _annoncerImport(importerTexte(txt)); });
    });
    racine.document.documentElement.appendChild(el);
    racine.document.addEventListener("keydown", _echapFen, true);
    racine.addEventListener("mktm:plan-ferme", fermerFenetre);
    _majFenetre();
    return true;
  }
  function fermerFenetre() {
    if (!_f) return;
    if (_rat) { const f = _f; _f = null; finirRattacher(); _f = f; }
    const el = _f;
    _f = null;
    racine.document.removeEventListener("keydown", _echapFen, true);
    racine.removeEventListener("mktm:plan-ferme", fermerFenetre);
    if (el.parentNode) el.parentNode.removeChild(el);
  }

  // ── Générateur : bloc « Repères relevés » de la section Géoréférencement (createConf.js) ──
  // Liste propre au Générateur : lue du ZIP en mode Modifier, fusionnée avec la session du plan à la mise à jour,
  // enrichie par Importer, vidée par Vider ; pourZip() rend le texte du fichier à embarquer (null si rien).
  const gen = (function () {
    let _l = _vide();
    function _nb() { return fusionner([_l]).reperes.length; }
    function _maj() {
      const z = racine.document.getElementById("pl_reperes_nb");
      if (z) z.textContent = _t("reperes.nombre", { n: _nb() });
      const v = racine.document.getElementById("pl_reperes_vider");
      if (v) v.disabled = !_nb();
    }
    function reinit() { _l = _vide(); _maj(); }
    function depuisTexte(txt) {
      _l = _vide();
      if (txt) {
        try { const n = normaliser(JSON.parse(txt)); _l = { reperes: n.reperes, tombstones: n.tombstones }; }
        catch (e) { console.warn("[Reperes] fichier du ZIP illisible, liste vide :", e && e.message); }
      }
      _maj();
      return _nb();
    }
    function depuisFichier(f) {
      if (!f || typeof f.text !== "function") { depuisTexte(null); return Promise.resolve(0); }
      return f.text().then(depuisTexte, function () { return depuisTexte(null); });
    }
    function fusionnerSession(planId) {
      _l = fusionner([_l, listeSession(planId)]);
      _maj();
      return _nb();
    }
    function importerTexteGen(txt) {
      let json;
      try { json = JSON.parse(txt); } catch (e) { return { ok: false }; }
      if (!json || typeof json !== "object" || !Array.isArray(json.reperes)) return { ok: false };
      const n = normaliser(json);
      const avant = new Map(fusionner([_l]).reperes.map(function (r) { return [r.uid, r.updatedAt]; }));
      _l = fusionner([_l, n]);
      let ajoutes = 0, misAJour = 0;
      fusionner([_l]).reperes.forEach(function (r) {
        if (!avant.has(r.uid)) ajoutes++;
        else if (avant.get(r.uid) !== r.updatedAt) misAJour++;
      });
      _maj();
      return { ok: true, ajoutes: ajoutes, misAJour: misAJour, ignores: n.ignores };
    }
    function viderGen() {
      const now = Date.now();
      const f = fusionner([_l]);
      const traces = f.reperes.map(function (r) { return { uid: r.uid, deletedAt: now }; });
      _l = { reperes: [], tombstones: f.tombstones.concat(traces) };
      _maj();
    }
    function nombre() { return _nb(); }
    // Texte du fichier pour le ZIP (décalage du rognage accepté : { x, y }), ou null si la liste n'a rien à dire.
    function pourZip(decalage) {
      let l = purger(fusionner([_l]));
      if (!l.reperes.length && !l.tombstones.length) return null;
      if (decalage && _fin(decalage.x) && _fin(decalage.y)) l = decaler(l, decalage.x, decalage.y);
      return JSON.stringify(versFichier(l), null, 2);
    }
    // Branche le bloc (ids pl_reperes_*) ; appelé à chaque construction de la modale du Générateur.
    function lier() {
      const d = racine.document;
      const inp = d.getElementById("pl_reperes_fichier"), imp = d.getElementById("pl_reperes_importer");
      const vid = d.getElementById("pl_reperes_vider");
      if (imp && inp) imp.addEventListener("click", function () { inp.click(); });
      if (inp) {
        inp.addEventListener("change", function () {
          const fic = inp.files && inp.files[0];
          inp.value = "";
          if (fic) fic.text().then(function (txt) { _annoncerImport(importerTexteGen(txt)); });
        });
      }
      if (vid) {
        vid.addEventListener("click", function () {
          const n = _nb();
          if (!n) return;
          _confirmerVider(n).then(function (oui) { if (oui) viderGen(); });
        });
      }
      _maj();
    }
    return { reinit: reinit, depuisTexte: depuisTexte, depuisFichier: depuisFichier, fusionnerSession: fusionnerSession,
             importerTexte: importerTexteGen, vider: viderGen, nombre: nombre, pourZip: pourZip, lier: lier };
  })();

  // Bouton de la fiche : délégation en capture (Leaflet arrête la propagation dans la fiche), comme utils.js >
  // _ktaPopupAction (qui ignore cette action).
  racine.document.addEventListener("click", function (e) {
    const b = e.target && e.target.closest && e.target.closest('.kta-popup-point [data-kta-act="repere-relever"]');
    if (!b) return;
    e.preventDefault();
    ouvrirReleve(b.getAttribute("data-kta-uid") || "");
  }, true);

  Object.assign(api, {
    surPlan: surPlan, pret: pret, restaurer: restaurer, etatSession: etatSession, signature: signature, liste: liste,
    complet: complet, ajouter: ajouter, supprimer: supprimer, vider: vider, importerTexte: importerTexte,
    exporter: exporter, telechargerExport: telechargerExport, listeSession: listeSession,
    appliquerSession: appliquerSession, aIntegrer: aIntegrer, etatPoi: etatPoi, noteSuppression: noteSuppression,
    rattacher: rattacher, finirRattacher: finirRattacher, ecartPoi: ecartPoi, eloignementPlan: eloignementPlan,
    htmlFiche: htmlFiche, htmlBoutonFiche: htmlBoutonFiche, ouvrirReleve: ouvrirReleve, fermerReleve: fermerReleve,
    etatReleve: etatReleve,
    ouvrirFenetre: ouvrirFenetre, fermerFenetre: fermerFenetre, generateur: gen
  });
})(typeof window !== "undefined" ? window : globalThis);
