#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-urgence-vue3d.js — checkup (pas un hook) du choix de position de la Sortie d'urgence quand la vue 3D est
// ouverte (js/sortieUrgence.js > _modePickerCarte) et de son état d'urgence (js/itiSurvol.js > urgenceEnCours)
// =====================================================================
// Dans l'app réelle, sur le plan listé par `data/index.json` (le relevé fictif s'il y est), avec un réseau FICTIF
// posé en mémoire (galerie, croisement, sortie au bout) et sans position du tracker jamais confirmée. La commande
// vocale passe par son vrai point d'entrée : une reconnaissance vocale simulée (SpeechRecognition remplacée avant le
// chargement de l'app) rend la phrase « trouve la sortie », voiceCommand.js la reconnaît et lance la sortie.
//   survol 2D en cours → choix de position = état « position », survol coupé, relance refusée, rendue à l'Annuler ·
//   vue 3D ouverte, survol 3D en cours, choix ouvert → survol 3D coupé par l'état « position » · vue 3D ouverte,
//   survol 3D en cours, commande vocale → la vue se ferme, le floater « Où es-tu ? » est au premier plan
//   (elementFromPoint), la carte aussi, un tap sur la galerie ouvre la fenêtre de la sortie (bouton « Tracer ») ·
//   autres choix sur la carte d'un écran d'urgence ouvert par-dessus la vue (« Je suis perdu », Mode Secours ouvert
//   à la voix) : la vue se ferme, la carte reçoit le clic (utils.js > ktaCarteAuPremierPlan) · suivi actif et place
//   déplacée dans la vue : ces choix ferment la vue sans « Je suis ici ? », tracker non recalé.
// Usage : node scripts/smoke/checkup-urgence-vue3d.js (SMOKE_PORT au choix)
"use strict";

const { chromium } = require("playwright");
const lancerNavigateur = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};

let okN = 0;
const problemes = [];
function verifier(cond, msg, detail) {
  if (cond) { okN++; console.log("  ✅ " + msg); return; }
  problemes.push(msg);
  console.log("  ❌ " + msg + (detail === undefined ? "" : " — " + JSON.stringify(detail)));
}

// Reconnaissance vocale simulée : start() rend `window.__phrase` comme résultat final, puis onend.
function installerVoix(ls) {
  for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* stockage refusé */ } }
  function FausseReco() { this.lang = ""; }
  FausseReco.prototype.start = function () {
    const r = this;
    setTimeout(function () {
      const res = [{ transcript: window.__phrase || "" }];
      res.isFinal = true;
      if (r.onresult) r.onresult({ resultIndex: 0, results: [res] });
      if (r.onend) r.onend();
    }, 30);
  };
  FausseReco.prototype.stop = FausseReco.prototype.abort = function () { if (this.onend) this.onend(); };
  window.SpeechRecognition = FausseReco;
  window.webkitSpeechRecognition = FausseReco;
}

async function ouvrirPage(nav) {
  const ctx = await nav.newContext({ viewport: { width: 1200, height: 800 }, serviceWorkers: "block" });
  const page = await ctx.newPage();
  await page.addInitScript(installerVoix, LS_PREGATES);
  page.on("console", function (m) {
    const t = m.text();
    if (m.type() === "error" && !/version\.json|ping\.html|live-config|favicon|Licence-pro|404/i.test(t)) {
      problemes.push("console : " + t); console.log("  ❌ console : " + t);
    }
    if (/\[I18n\] Clé manquante/.test(t)) { problemes.push("i18n : " + t); console.log("  ❌ i18n : " + t); }
  });
  page.on("pageerror", function (e) { problemes.push("pageerror : " + e.message); console.log("  ❌ pageerror : " + e.message); });
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await attendre(page, function () {
    return !!window.PlanRegistry && typeof window.chargerPlanDuRegistre === "function" &&
      window.PlanRegistry.getAll().length > 0;
  }, 20000);
  await page.waitForTimeout(1500);
  await page.evaluate(function () {
    const b = document.getElementById("kta-alert-ok"); if (b) b.click();
    const tous = window.PlanRegistry.getAll();
    const p = tous.find(function (x) { return /fictif/i.test(x.name || ""); }) || tous[0];
    window.__pret = false;
    Promise.resolve(window.chargerPlanDuRegistre(p.id)).then(function () { window.__pret = true; });
  });
  await attendre(page, function () { return window.__pret && !!window.map && !!window.PLAN_CONFIG; }, 40000);
  await attendre(page, function () {
    return !document.getElementById("splashOverlay") && !document.getElementById("kta-rideau-boot");
  }, 30000);
  await page.waitForTimeout(1500);
  await page.evaluate(function () {
    const m = document.getElementById("kta-session-modal");
    if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
    if (window.getTrackingActif()) window.stopTracking();
    // Opt-in des Réglages, comme l'utilisateur (le bouton 🎤 paraît).
    window.VoiceCommand.setEnabled(true);
    const C = window.APP_CONFIG, sc = C.scale, PID = "urgence-vue3d-checkup";
    const ox = window.PLAN_CONFIG.plan.imageWidth / 2 / sc, oz = window.PLAN_CONFIG.plan.imageHeight / 2 / sc;
    const P = function (x, z, n) {
      const o = { x: (ox + x) * sc, y: (oz + z) * sc };
      if (Number.isInteger(n)) o.level = n;
      return o;
    };
    const vide = function () { return []; };
    window.getAllEmbeddedRoads = window.getAllEmbeddedZones = window.getAllEmbeddedPoints = vide;
    window.getAllEmbeddedStructures = vide;
    window._ktaDataPolygons = []; window._ktaDataStructurePolygons = [];
    window._currentLoadedPlanId = PID;
    C.multiLevel = false; C.availableLevels = [0]; C.visibleLevels = [0]; C.activeLevel = 0; C.smartNav = false;
    window.setStructures([]);
    window.setZones([]);
    window.setRoads([
      { uid: "rd_uv_a", type: "principal", level: 0, points: [P(-160, 0), P(60, 0)] },
      { uid: "rd_uv_b", type: "secondaire", level: 0, points: [P(-20, 0), P(-20, -30)] }
    ]);
    window.setEditorPoints([
      Object.assign({ id: "pt_uv_sortie", uid: "pt_uv_sortie", nom: "Cavage fictif", level: 0, tags: ["cao"] },
        P(58, 0))
    ]);
    if (typeof window.setPlanRenduVue3D === "function") window.setPlanRenduVue3D(null, "mixte");
    const S = window.__uv = { P: P, sc: sc, ox: ox, oz: oz };
    S.pause = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
    S.iti = function () {
      return (window.getRoads() || []).find(function (x) { return x && x.type === "itinerary"; }) || null;
    };
    S.effacer = function () {
      window.setRoads(window.getRoads().filter(function (r) { return r.type !== "itinerary"; }));
    };
    S.activer = async function () {
      S.effacer();
      const wps = [Object.assign({ source: "search", label: "Départ fictif" }, P(-150, 0, 0)),
        Object.assign({ source: "search", label: "Arrivée fictive" }, P(-20, -28, 0))];
      const res = await window.Pathfinder.computeRoute(wps, {});
      window.itineraireActiverRoad({ type: "itinerary", points: res.path, waypoints: wps,
        raccords: res.raccords || [], carrefours: res.carrefours || [] });
      return res.path.length;
    };
    // Commande vocale par son point d'entrée réel (bouton 🎤 → startListening → reconnaissance → commande).
    S.dire = function (phrase) {
      window.__phrase = phrase;
      window.VoiceCommand.startListening();
    };
    // Ce qui est au premier plan au centre d'un élément (ou d'un point) : dans `el` ?
    S.devant = function (el, x, y) {
      if (!el) return { vu: false };
      const r = el.getBoundingClientRect();
      const cx = x === undefined ? r.left + r.width / 2 : x, cy = y === undefined ? r.top + r.height / 2 : y;
      const h = document.elementFromPoint(cx, cy);
      return { vu: r.width > 0 && r.height > 0, devant: !!h && el.contains(h),
        haut: h ? (h.id || h.className || h.tagName).toString().slice(0, 60) : null };
    };
    S.floater = function () { return document.querySelector("#kta-pos-floater"); };
  });
  return page;
}

async function section(nav) {
  console.log("§ PC 1200×800 — Sortie d'urgence à la voix, sans position, vue 3D ouverte (réseau fictif)");
  const page = await ouvrirPage(nav);

  // 0. Préalables : commande vocale active, position jamais confirmée, la sortie demandera la carte.
  const pre = await page.evaluate(function () {
    return { voix: window.VoiceCommand.isEnabled() && window.VoiceCommand.isSupported() &&
        !!document.getElementById("kta-voice-mic"),
      demande: window.SortieUrgence.demandeLaCarte(), etat: window.getTrackingPositionEtat() };
  });
  verifier(pre.voix && pre.demande, "préalables : commande vocale active, position jamais confirmée (choix sur la carte)",
    pre);

  // 1. Survol 2D en cours, commande vocale : le choix de position est un état d'urgence, le survol s'arrête.
  const A = await page.evaluate(async function () {
    const S = window.__uv, K = window.ItiSurvolCarte, r = {};
    await S.activer();
    await S.pause(300);
    r.lance = K.lancer();
    await S.pause(600);
    r.actifAvant = K.etat().actif;
    S.dire("trouve la sortie");
    await S.pause(1200);
    const e = K.etat(), fl = S.floater();
    r.floater = !!fl && fl.hasAttribute("data-kta-urgence");
    r.etat = window.ItiSurvol.urgenceEnCours(S.iti());
    r.actif = e.actif; r.fin = e.fin && e.fin.raison; r.urgence = e.urgence;
    r.refuse = K.lancer() === false;
    r.devant = S.devant(fl);
    document.getElementById("kta-pos-cancel").click();
    await S.pause(500);
    r.apres = { floater: !!S.floater(), etat: window.ItiSurvol.urgenceEnCours(S.iti()), dispo: K.etat().dispo,
      demande: window.SortieUrgence.demandeLaCarte() };
    return r;
  });
  verifier(A.lance && A.actifAvant, "survol 2D lancé avant la commande vocale", A);
  verifier(A.floater && A.etat === "position" && A.devant.devant,
    "« trouve la sortie » sans position : floater « Où es-tu ? » au premier plan, état d'urgence « position »", A);
  verifier(!A.actif && A.fin === "urgence" && A.urgence === "position" && A.refuse,
    "survol 2D coupé par le choix de position, relance refusée tant qu'il dure", A);
  verifier(!A.apres.floater && A.apres.etat === null && A.apres.dispo && A.apres.demande,
    "Annuler : plus d'état d'urgence, survol 2D de nouveau disponible, rien de recalé", A.apres);

  // 2. Vue 3D ouverte, survol 3D en cours : le choix de position (même floater) coupe le survol 3D par son état.
  const B = await page.evaluate(async function () {
    const S = window.__uv, r = {};
    r.charge = await window.ktaChargerVue3D();
    const K = window.KtaVue3D;
    r.ouvert = await K.ouvrir({});
    await S.pause(1500);
    r.lance = K.survol.lancer();
    await S.pause(800);
    r.actifAvant = K.etat().survol.actif;
    window.ktaDemanderPositionCarte(function () {}, { icone: "🚨", texte: "test", urgence: true });
    await S.pause(900);
    const s = K.etat().survol;
    r.actif = s.actif; r.fin = s.fin && s.fin.raison; r.urgence = s.urgence;
    r.refuse = K.survol.lancer() === false;
    window.ktaDemanderPositionCarte.annuler();
    await S.pause(500);
    r.rendu = K.etat().survol.dispo;
    return r;
  });
  verifier(B.charge && B.ouvert !== false && B.lance && B.actifAvant, "vue 3D ouverte, survol 3D lancé", B);
  verifier(!B.actif && B.fin === "urgence" && B.urgence === "position" && B.refuse && B.rendu,
    "choix de position d'urgence : survol 3D coupé (état « position »), « Survoler » refusé tant qu'il dure", B);

  // 3. Vue 3D ouverte, survol 3D en cours, commande vocale : la vue se ferme, le choix est visible et utilisable.
  const C = await page.evaluate(async function () {
    const S = window.__uv, K = window.KtaVue3D, r = {};
    r.lance = K.survol.lancer();
    await S.pause(800);
    r.actifAvant = K.etat().survol.actif;
    r.ouvertAvant = K.etat().ouvert;
    S.dire("trouve la sortie");
    await S.pause(1500);
    const fl = S.floater();
    r.ouvert = K.etat().ouvert;
    r.vue = !!document.getElementById("kta-vue3d");
    r.floater = !!fl && fl.hasAttribute("data-kta-urgence");
    r.etat = window.ItiSurvol.urgenceEnCours(S.iti());
    r.devantFloater = S.devant(fl);
    // Point de la galerie, sur la carte : c'est bien la carte qui reçoit le tap.
    const ll = window.convertCoord(S.P(-60, 0).x, S.P(-60, 0).y);
    window.map.setView(ll, window.map.getZoom(), { animate: false });
    await S.pause(300);
    const pt = window.map.latLngToContainerPoint(ll), cr = window.map.getContainer().getBoundingClientRect();
    r.tap = { x: Math.round(cr.left + pt.x), y: Math.round(cr.top + pt.y) };
    r.devantCarte = S.devant(window.map.getContainer(), r.tap.x, r.tap.y);
    r.survol2d = window.ItiSurvolCarte.lancer();
    return r;
  });
  verifier(C.lance && C.actifAvant && C.ouvertAvant, "vue 3D ouverte et survol 3D en cours avant la commande vocale", C);
  verifier(!C.ouvert && !C.vue, "« trouve la sortie » sans position, vue 3D ouverte : la vue se ferme (survol 3D jeté)",
    C);
  verifier(C.floater && C.devantFloater.devant && C.etat === "position",
    "floater « Où es-tu ? » au premier plan (elementFromPoint), état d'urgence « position »", C.devantFloater);
  verifier(C.devantCarte.devant && C.survol2d === false,
    "la carte reçoit le tap au point de la galerie ; survol 2D refusé pendant le choix", C);
  await page.mouse.click(C.tap.x, C.tap.y);
  await page.waitForTimeout(400);
  await attendre(page, function () {
    return !!document.querySelector("#kta-sortie-urgence-modal .kta-sortie-btn-tracer, #kta-sortie-urgence-modal .kta-sortie-err");
  }, 15000).catch(function () {});
  const D = await page.evaluate(function () {
    const S = window.__uv, m = document.getElementById("kta-sortie-urgence-modal");
    return { floater: !!S.floater(), modale: !!m, tracer: !!document.querySelector(".kta-sortie-btn-tracer"),
      nom: m ? (m.querySelector(".kta-sortie-nom") || {}).textContent : null,
      devant: S.devant(document.querySelector(".kta-sortie-btn-tracer")),
      etat: window.ItiSurvol.urgenceEnCours(S.iti()), confirmee: window.getTrackingPositionEtat().confirmee };
  });
  verifier(!D.floater && D.modale && D.tracer && /Cavage fictif/.test(D.nom || "") && D.devant.devant,
    "tap sur la carte : fenêtre de la sortie au premier plan, sortie fictive trouvée, « Tracer » visible", D);
  verifier(D.etat === "sortie" && D.confirmee === true,
    "position confirmée par le tap, la fenêtre de la sortie reste un état d'urgence", D);
  await page.evaluate(function () {
    const x = document.getElementById("kta-sortie-close"); if (x) x.click();
    window.__uv.effacer();
  });

  // 4. « Je suis perdu » ouvert par-dessus la vue 3D (raccourci du Mode Secours), « Choisir sur la carte ».
  const E = await page.evaluate(async function () {
    const S = window.__uv, K = window.KtaVue3D, r = {};
    await K.ouvrir({});
    await S.pause(1200);
    r.ouvertAvant = K.etat().ouvert;
    window.LostMode.open();
    await S.pause(400);
    r.modale = S.devant(document.getElementById("kta-lost-modal")).devant;
    document.getElementById("kta-lost-click-mode").click();
    await S.pause(600);
    r.ouvert = K.etat().ouvert;
    r.carte = S.devant(window.map.getContainer(), 600, 450);
    r.etat = window.ItiSurvol.urgenceEnCours(S.iti());
    window.LostMode.close({ keepLayers: false });
    return r;
  });
  verifier(E.ouvertAvant && E.modale && !E.ouvert && E.carte.devant && E.etat === "perdu",
    "« Je suis perdu » par-dessus la vue 3D, « Choisir sur la carte » : la vue se ferme, la carte reçoit le clic", E);

  // 5. Mode Secours ouvert à la voix par-dessus la vue 3D, choix d'un point « sur la carte ».
  const F = await page.evaluate(async function () {
    const S = window.__uv, K = window.KtaVue3D, M = window.SecoursMode, r = {};
    const sc = M.create("Scénario fictif");
    M.addGroupe(sc.id, "Équipe fictive", 0);
    await K.ouvrir({});
    await S.pause(1200);
    r.ouvertAvant = K.etat().ouvert;
    S.dire("mode secours");
    await S.pause(900);
    r.modale = S.devant(document.getElementById("kta-secours-modal")).devant;
    M.fermer();
    M.ouvrir(sc.id);
    await S.pause(400);
    const b = document.querySelector('#kta-secours-modal [data-action="pick-waypoint"]');
    r.bouton = !!b;
    if (b) b.click();
    await S.pause(300);
    const c = document.querySelector('#kta-secours-pick-modal [data-action="clic-carte"]');
    r.clic = !!c;
    if (c) c.click();
    await S.pause(600);
    r.ouvert = K.etat().ouvert;
    r.floater = S.devant(document.getElementById("kta-secours-floater")).devant;
    r.carte = S.devant(window.map.getContainer(), 600, 450);
    const x = document.querySelector('#kta-secours-floater [data-action="cancel"]'); if (x) x.click();
    M.fermer();
    M.delete(sc.id);
    return r;
  });
  verifier(F.ouvertAvant && F.modale, "« mode secours » à la voix, vue 3D ouverte : fenêtre du Mode Secours devant", F);
  verifier(F.bouton && F.clic && !F.ouvert && F.floater && F.carte.devant,
    "Mode Secours, choix d'un point sur la carte : la vue se ferme, consigne et carte au premier plan", F);

  // 6. Suivi actif et place déplacée dans la vue (cas où ✕ / Échap posent « Je suis ici ? ») : un choix d'urgence
  // sur la carte ferme la vue SANS la question, tracker non recalé, choix utilisable.
  const G = await Promise.race([page.evaluate(async function () {
    const S = window.__uv, K = window.KtaVue3D, M = window.SecoursMode, r = {};
    const rel = function (q) { return q ? [+(q.x / S.sc - S.ox).toFixed(2), +(q.y / S.sc - S.oz).toFixed(2)] : null; };
    const question = function () { return !!document.getElementById("kta-confirm-oui"); };
    const preparer = async function () {
      if (!window.getTrackingActif()) window.startTracking();
      const t0 = S.P(-100, 0);
      window.recalerTrackerSurPoint(t0.x, t0.y, 0);
      await K.ouvrir({});
      await S.pause(1200);
      K.placer(S.P(-80, 0).x, S.P(-80, 0).y, 90);
      await S.pause(300);
      return { ouvert: K.etat().ouvert, tracker: rel(window.getTrackingPosition()) };
    };
    const relever = async function (cle, avant, sel) {
      let q = false;
      for (let i = 0; i < 24; i++) { q = q || question(); await S.pause(25); }
      // Question posée (régression) : « Non », sinon la suite resterait bloquée derrière elle.
      const non = document.getElementById("kta-confirm-non"); if (non) non.click();
      r[cle] = { avant: avant, question: q, ouvert: K.etat().ouvert, tracker: rel(window.getTrackingPosition()),
        choix: sel ? S.devant(document.querySelector(sel)).devant : null,
        carte: S.devant(window.map.getContainer(), 600, 450).devant };
    };
    // « Je suis perdu » → Choisir sur la carte
    let av = await preparer();
    window.LostMode.open();
    await S.pause(300);
    document.getElementById("kta-lost-click-mode").click();
    await relever("perdu", av, null);
    window.LostMode.close({ keepLayers: false });
    // Mode Secours → choix d'un point sur la carte
    av = await preparer();
    const sc = M.create("Scénario fictif 2");
    M.addGroupe(sc.id, "Équipe fictive", 0);
    M.ouvrir(sc.id);
    await S.pause(300);
    document.querySelector('#kta-secours-modal [data-action="pick-waypoint"]').click();
    await S.pause(300);
    document.querySelector('#kta-secours-pick-modal [data-action="clic-carte"]').click();
    await relever("secours", av, "#kta-secours-floater");
    const x = document.querySelector('#kta-secours-floater [data-action="cancel"]'); if (x) x.click();
    M.fermer();
    M.delete(sc.id);
    // Sortie d'urgence à la voix : suivi actif = position connue, pas de choix sur la carte ; aucune question,
    // fenêtre de la sortie au premier plan.
    av = await preparer();
    S.dire("trouve la sortie");
    await S.pause(1200);
    const q = question();
    const nonS = document.getElementById("kta-confirm-non"); if (nonS) nonS.click();
    r.sortie = { avant: av, question: q, demande: window.SortieUrgence.demandeLaCarte(),
      fenetre: S.devant(document.getElementById("kta-sortie-urgence-modal")).devant,
      tracker: rel(window.getTrackingPosition()) };
    const xs = document.getElementById("kta-sortie-close"); if (xs) xs.click();
    if (K.etat().ouvert) {
      const f = K.fermer();
      await S.pause(300);
      const non = document.getElementById("kta-confirm-non"); if (non) non.click();
      await f;
    }
    window.stopTracking();
    return r;
  }), new Promise(function (ok) { setTimeout(function () { ok({ bloque: true }); }, 90000); })]);
  if (G.bloque) {
    verifier(false, "suivi actif et place déplacée : section bloquée (question restée ouverte ?)");
    await page.context().close();
    return;
  }
  ["perdu", "secours"].forEach(function (k) {
    const o = G[k];
    verifier(o.avant.ouvert && !o.question && !o.ouvert && o.carte && o.choix !== false &&
      JSON.stringify(o.tracker) === JSON.stringify(o.avant.tracker),
    k + ", suivi actif et place déplacée dans la vue : vue fermée sans « Je suis ici ? », tracker non recalé, " +
      "carte au premier plan", o);
  });
  verifier(G.sortie.avant.ouvert && !G.sortie.question && !G.sortie.demande && G.sortie.fenetre,
    "sortie à la voix, suivi actif : aucune question, fenêtre de la sortie au premier plan (pas de choix sur la carte)",
    G.sortie);
  await page.evaluate(function () { window.VoiceCommand.setEnabled(false); });
  await page.context().close();
}

(async function main() {
  const nav = await lancerNavigateur(chromium);
  try {
    await section(nav);
  } catch (e) {
    problemes.push("exception : " + (e && e.stack || e));
    console.log("  ❌ exception : " + (e && e.stack || e));
  }
  await nav.close();
  console.log("");
  console.log(okN + " vérification(s) passée(s), " + problemes.length + " problème(s)");
  if (problemes.length) { console.log("❌ CHECKUP ROUGE — sortie d'urgence et vue 3D"); process.exit(1); }
  console.log("🎉 CHECKUP VERT — sortie d'urgence et vue 3D");
  process.exit(0);
})();
