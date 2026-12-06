#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-recaler-secteur.js — checkup (Playwright, pas un hook pré-commit) : « Recaler une partie du plan »
// (js/recalerSecteur.js) joué comme l'utilisateur, sous chaque moteur de KTA_MOTEURS (Chromium et WebKit)
// =====================================================================
// Relevé fictif seulement, calage FICTIF en mer (près de 0° N, 20° O). Le checkup pose dans une zone libre deux
// « réseaux » fictifs : à gauche, juste ; à droite, décalé d'une transformation rigide connue T (rotation 5°,
// translation) ; une jonction à cheval les relie. Puis :
//   1. plan non géoréférencé : carte de l'📊 Éditeur de données grisée, ouverture refusée avec un message ;
//   2. plan calé : carte → fenêtre ; contour du secteur de droite tracé par de vrais clics (outil Surface) ; un pilier
//      sur un niveau masqué et un tracé de calque FICTIF (pas en modification) sont dans le secteur : comptés ;
//   3. deux repères pointés par de vrais clics, vraie position saisie en GPS (décimal, puis DMS) ; un troisième,
//      bruité : écart en mètres affiché pour chacun, puis retiré ;
//   4. Aperçu (calque en tireté, barre) puis Appliquer : confirmation « N objets de calque resteront en place »
//      (Annuler = rien d'écrit), puis confirmé : objets de droite (niveau masqué compris) à T(position), gauche intacte, jonction
//      étirée (sommet dedans déplacé, dehors gardé), uid gardés, updatedAt montés, UNE étape ⏪ ;
//   5. ⏪ remet tout ; lecture seule : ouverture refusée.
// Usage : NODE_PATH=<node_modules de scripts/smoke> SMOKE_PORT=8796 node scripts/smoke/checkup-recaler-secteur.js
// Captures : KTA_CAPTURES=<dossier> (hors dépôt). Doc : docs/architecture/ui.md § 91.9
// =====================================================================
"use strict";

const path = require("path");
const lancerNavigateur = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const PLAN = "Relevé fictif de test";
const CAPTURES = process.env.KTA_CAPTURES || "";
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};

const problemes = [];
let moteurCourant = "";
function pb(msg) { problemes.push("[" + moteurCourant + "] " + msg); console.log("  ❌ " + msg); }
function ok(msg) { console.log("  ✅ " + msg); }
function verifier(cond, msg, detail) {
  if (cond) ok(msg); else pb(msg + (detail !== undefined ? " — " + JSON.stringify(detail) : ""));
}

// Transformation rigide connue : position actuelle (décalée) → vraie position.
const T = { th: 5 * Math.PI / 180, tx: 18, ty: -12 };
const TAILLE = [700, 300];

// Objets fictifs relatifs au coin O. Le secteur de droite est x ∈ [400, 700].
async function poser(page) {
  return page.evaluate(function (a) {
    const C = window.APP_CONFIG, W = C.imageWidth, H = C.imageHeight;
    const occupes = [].concat(window.getRoads() || [], window.getZones() || [], window.getStructures() || [],
      window.getAllEmbeddedRoads ? window.getAllEmbeddedRoads() : [], window.getAllEmbeddedZones ? window.getAllEmbeddedZones() : [],
      window.getAllEmbeddedStructures ? window.getAllEmbeddedStructures() : [])
      .filter(function (q) { return q && Array.isArray(q.points) && q.points.length; });
    const pts = (window.getEditorPoints() || []).concat(window.getAllEmbeddedPoints ? window.getAllEmbeddedPoints() : []);
    const libre = function (o) {
      const dans = function (p) {
        return p.x > o.x - 120 && p.x < o.x + a.taille[0] + 120 && p.y > o.y - 120 && p.y < o.y + a.taille[1] + 120;
      };
      return !occupes.some(function (q) { return q.points.some(dans); }) && !pts.some(function (p) { return p && dans(p); });
    };
    let O = null;
    for (let y = 150; y + a.taille[1] + 150 < H && !O; y += 50) {
      for (let x = 150; x + a.taille[0] + 150 < W && !O; x += 50) if (libre({ x: x, y: y })) O = { x: x, y: y };
    }
    if (!O) return null;
    const niv = C.multiLevel === true ? (Number.isInteger(C.activeLevel) ? C.activeLevel : 0) : null;
    const P = function (x, y) { return { x: O.x + x, y: O.y + y }; };
    const avecNiv = function (o) { if (niv !== null) o.level = niv; return o; };
    window.setRoads((window.getRoads() || []).concat([
      avecNiv({ uid: "rd_ckrs_gauche", updatedAt: 1, type: "principal", points: [P(20, 150), P(300, 150)] }),
      avecNiv({ uid: "rd_ckrs_jonction", updatedAt: 1, type: "principal", points: [P(300, 150), P(500, 150)] }),
      avecNiv({ uid: "rd_ckrs_droite", updatedAt: 1, type: "principal", points: [P(500, 150), P(650, 60), P(650, 260)] })
    ]));
    window.setStructures((window.getStructures() || []).concat([
      avecNiv({ uid: "st_ckrs_droite", updatedAt: 1, type: "pilier-1", points: [P(540, 200), P(600, 200), P(600, 250), P(540, 250)] }),
      // Niveau masqué : le secteur est faux sur l'image pour tous ses niveaux, cet objet doit bouger aussi.
      { uid: "st_ckrs_masque", updatedAt: 1, type: "pilier-1", level: (niv === null ? 0 : niv) + 1,
        points: [P(430, 40), P(470, 40), P(470, 80), P(430, 80)] }
    ]));
    window.setEditorPoints((window.getEditorPoints() || []).concat([
      avecNiv({ id: "Repère fictif ckrs", nom: "Repère fictif ckrs", uid: "pt_ckrs_droite", updatedAt: 1, x: O.x + 620,
        y: O.y + 100, tags: ["default"] })
    ]));
    window.map.fitBounds(L.latLngBounds([window.convertCoord(O.x - 40, O.y - 40),
      window.convertCoord(O.x + a.taille[0] + 40, O.y + a.taille[1] + 40)]), { animate: false });
    if (window.HistoryManager && typeof window.HistoryManager.reset === "function") window.HistoryManager.reset();
    return O;
  }, { taille: TAILLE });
}

function instantane(page) {
  return page.evaluate(function () {
    const out = {};
    window.getRoads().concat(window.getStructures(), window.getEditorPoints()).forEach(function (o) {
      if (o && typeof o.uid === "string" && o.uid.indexOf("ckrs") >= 0) {
        out[o.uid] = { upd: o.updatedAt, pts: Array.isArray(o.points) ? o.points.map(function (p) { return [p.x, p.y]; }) : [[o.x, o.y]] };
      }
    });
    return out;
  });
}

async function cliquerPlan(page, x, y) {
  const pt = await page.evaluate(function (a) {
    const r = window.map.getContainer().getBoundingClientRect();
    const c = window.map.latLngToContainerPoint(window.convertCoord(a.x, a.y));
    return { x: r.left + c.x, y: r.top + c.y };
  }, { x: x, y: y });
  await page.mouse.click(pt.x, pt.y);
  await page.waitForTimeout(300);
}
function etat(page) { return page.evaluate(function () { return window.KtaRecalerSecteur.etat(); }); }
function historique(page) { return page.evaluate(function () { return window.HistoryManager._peek().undo.length; }); }
async function capture(page, nom) {
  if (!CAPTURES) return;
  await page.screenshot({ path: path.join(CAPTURES, moteurCourant + "-" + nom + ".png") });
}

// Vraie position GPS d'une position actuelle A : T(A) passé par le calage du plan.
function gpsVrai(page, A, dms) {
  return page.evaluate(function (a) {
    const co = Math.cos(a.T.th), si = Math.sin(a.T.th);
    const x = co * a.A.x - si * a.A.y + a.T.tx, y = si * a.A.x + co * a.A.y + a.T.ty;
    const t = window.KmzExport.buildTransformCalib(window.OsmView.getGeorefEffectif());
    const g = window.KmzExport.planToGps(t, x + a.bruit, y);
    if (!a.dms) return g.lat.toFixed(9) + ", " + g.lng.toFixed(9);
    const f = function (v, pos, neg) {
      const av = Math.abs(v), d = Math.floor(av), m = Math.floor((av - d) * 60), s = ((av - d) * 60 - m) * 60;
      return d + "°" + m + "'" + s.toFixed(5) + "\"" + (v < 0 ? neg : pos);
    };
    return f(g.lat, "N", "S") + " " + f(g.lng, "E", "O");
  }, { A: A, T: T, dms: !!dms, bruit: dms === "bruit" ? 6 : 0 });
}

async function ajouterRepere(page, x, y, i, dms) {
  await page.click('#kta-recsect-modal [data-recsect="ajouter"]');
  await page.waitForTimeout(300);
  const cache = await page.evaluate(function () { return document.getElementById("kta-recsect-modal").style.display === "none"; });
  await cliquerPlan(page, x, y);
  const e = await etat(page);
  const A = e.positions[i];
  const gps = await gpsVrai(page, A, dms);
  await page.fill('#kta-recsect-modal [data-recsect-gps="' + i + '"]', gps);
  await page.waitForTimeout(200);
  return { cache: cache, A: A, gps: gps };
}

async function suite(nav) {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on("pageerror", function (e) { erreurs.push(String(e)); });
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { if (localStorage.getItem(k) === null) localStorage.setItem(k, ls[k]); } catch (e) {} }
  }, LS_PREGATES);
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
  await page.getByText(PLAN, { exact: false }).first().click();
  await attendre(page, function () { return !!window.map && !!window.PLAN_CONFIG && !!window.KtaRecalerSecteur; }, 90000);
  await page.waitForTimeout(2000);
  const O = await poser(page);
  if (!O) { pb("aucune zone libre dans le relevé fictif"); await ctx.close(); return; }
  await page.waitForTimeout(400);

  // ── 1. Plan non géoréférencé ──
  await page.evaluate(function () {
    if (window.PLAN_CONFIG.plan) delete window.PLAN_CONFIG.plan.georef;
    window.KmzExport.setCalibration(window._currentLoadedPlanId, null);
  });
  await page.evaluate(function () { window.ouvrirTableEditor(); });
  await attendre(page, function () { return !!document.getElementById("kta-tbl-src-hd"); }, 5000);
  const carte0 = await page.evaluate(function () {
    const b = document.getElementById("kta-tbl-src-recaler-secteur");
    return b ? { disabled: b.disabled, svg: !!b.querySelector("svg"), hint: b.textContent } : null;
  });
  const hint0 = await page.evaluate(function () { return window.I18n.t("tabledit.source.recalsectSansCalage"); });
  verifier(carte0 && carte0.disabled && carte0.svg && carte0.hint.indexOf(hint0) >= 0,
    "plan non géoréférencé : carte « Recaler une partie du plan » grisée, indice qui dit pourquoi", carte0);
  await page.evaluate(function () { const m = document.getElementById("kta-tbl-modal"); if (m) m.remove(); });
  const refus = await page.evaluate(function () { return window.KtaRecalerSecteur.ouvrir(); });
  await page.waitForTimeout(300);
  const alerte = await page.evaluate(function () {
    const o = document.querySelector(".kta-confirm-overlay, #kta-confirm-oui");
    const ov = document.getElementById("kta-confirm-oui");
    const boite = ov ? (ov.closest(".kta-readme-modal-overlay, [class*='overlay']") || document.documentElement) : null;
    const contenu = boite ? boite.textContent.replace(/\s+/g, " ") : "";
    const txt = contenu.indexOf(window.I18n.t("recalsect.sansCalage").slice(0, 30)) >= 0;
    return { present: !!o, txt: txt, contenu: contenu.slice(0, 160) };
  });
  verifier(refus === false && !(await etat(page)) && alerte.txt, "plan non géoréférencé : ouverture refusée, message clair", alerte);
  await page.evaluate(function () { const b = document.getElementById("kta-confirm-oui"); if (b) b.click(); });
  await page.waitForTimeout(300);

  // ── 2. Calage fictif en mer, ouverture par la carte, contour ──
  await page.evaluate(function () {
    const W = window.APP_CONFIG.imageWidth, H = window.APP_CONFIG.imageHeight, k = 0.25, KE = window.KmzExport;
    const gps = function (x, y) { return Object.assign({ x: x, y: y }, KE.decalerGps(0.02, -20.0, x * k, -y * k)); };
    KE.setCalibration(window._currentLoadedPlanId, { pointA: gps(W * 0.1, H * 0.9), pointB: gps(W * 0.9, H * 0.1),
                                                     modele: KE.MODELE_LOCAL });
  });
  await page.evaluate(function () { window.ouvrirTableEditor(); });
  await attendre(page, function () { return !!document.getElementById("kta-tbl-src-recaler-secteur"); }, 5000);
  const dispo = await page.evaluate(function () { return !document.getElementById("kta-tbl-src-recaler-secteur").disabled; });
  await page.click("#kta-tbl-src-recaler-secteur");
  await page.waitForTimeout(400);
  const fen = await page.evaluate(function () {
    const m = document.getElementById("kta-recsect-modal");
    return m ? { svg: m.querySelectorAll("svg").length, prerequis: !!m.querySelector(".kta-recsect-prerequis"),
      appliquer: m.querySelector('[data-recsect="appliquer"]').disabled } : null;
  });
  verifier(dispo && fen && fen.svg >= 4 && fen.prerequis && fen.appliquer,
    "plan calé : carte active → fenêtre (icônes SVG, prérequis du calage rappelé, Appliquer inactif)", fen);
  await capture(page, "1-fenetre");
  await page.click('#kta-recsect-modal [data-recsect="lasso"]');
  await page.waitForTimeout(300);
  const coins = [[400, 20], [690, 20], [690, 290], [400, 290]];
  for (const c of coins) await cliquerPlan(page, O.x + c[0], O.y + c[1]);
  const floater = await page.evaluate(function () {
    const f = document.getElementById("kta-recsect-floater");
    return f ? { iti: f.classList.contains("kta-iti-floater"), fini: f.querySelector('[data-recsect-lasso="terminer"]').disabled,
      popups: document.querySelectorAll(".leaflet-popup").length } : null;
  });
  verifier(floater && floater.iti && !floater.fini && floater.popups === 0,
    "contour : bandeau de tracé, 4 sommets posés par de vrais clics, aucune fiche ouverte", floater);
  await capture(page, "2-contour");
  // Plan multi-niveau : le niveau de st_ckrs_masque est caché. Calque FICTIF (le relevé synthétique n'en a pas) : un
  // tracé de calque, pas en modification, dans le secteur (registre des tracés de calque que lit l'outil).
  const masque = await page.evaluate(function (o) {
    const C = window.APP_CONFIG;
    C.multiLevel = true;
    C.visibleLevels = [Number.isInteger(C.activeLevel) ? C.activeLevel : 0];
    window.__ckrsCalques = window._ktaDataPolylines;
    window._ktaDataPolylines = (Array.isArray(window._ktaDataPolylines) ? window._ktaDataPolylines : []).concat([
      { layerId: "ck_calque_fictif", type: "principal", points: [{ x: o.x + 450, y: o.y + 280 }, { x: o.x + 480, y: o.y + 280 }] }
    ]);
    const s = window.getStructures().find(function (x) { return x.uid === "st_ckrs_masque"; });
    return !window.ktaNiveauVisible(s);
  }, O);
  verifier(masque, "préparation : un pilier fictif sur un niveau masqué, dans le secteur");
  await page.click('#kta-recsect-floater [data-recsect-lasso="terminer"]');
  await page.waitForTimeout(400);
  let e = await etat(page);
  const compte = await page.evaluate(function () {
    const m = document.getElementById("kta-recsect-modal");
    return { txt: m.querySelector('[data-recsect-zone="compte"]').textContent,
      calques: !m.querySelector('[data-recsect-zone="calques"]').hidden,
      attendu: window.I18n.t("recalsect.masques", { n: 1 }) };
  });
  verifier(e && e.lasso === 4 && e.objets === 5 && e.aCheval === 1 && e.calques === 1 && e.etape === "panneau",
    "secteur : 5 objets (tracé, 2 structures, point, jonction à cheval) et 1 objet de calque, fenêtre revenue", e);
  verifier(compte.txt.indexOf(compte.attendu) >= 0 && compte.calques,
    "fenêtre : « dont 1 sur des niveaux masqués » et proposition de passer le calque en modification", compte);

  // ── 3. Repères ──
  const r1 = await ajouterRepere(page, O.x + 650, O.y + 60, 0, false);
  const r2 = await ajouterRepere(page, O.x + 500, O.y + 260, 1, true);
  e = await etat(page);
  verifier(r1.cache && e.reperes === 2 && e.positions.every(Boolean), "2 repères pointés (fenêtre masquée pendant le pointage)", e);
  const r3 = await ajouterRepere(page, O.x + 560, O.y + 120, 2, "bruit");
  const ecarts = await page.evaluate(function () {
    return Array.from(document.querySelectorAll("#kta-recsect-modal [data-recsect-ecart]")).map(function (x) { return x.textContent; });
  });
  verifier(ecarts.length === 3 && ecarts.every(function (x) { return /\d/.test(x) && /m/.test(x); }),
    "3 repères (dont un bruité de 1,5 m) : écart en mètres affiché pour chacun", { ecarts: ecarts, gps3: r3.gps });
  await capture(page, "3-reperes");
  await page.click('#kta-recsect-modal [data-recsect-retirer="2"]');
  await page.waitForTimeout(300);
  const recap = await page.evaluate(function () {
    const m = document.getElementById("kta-recsect-modal");
    return { txt: m.querySelector('[data-recsect-zone="recap"]').textContent, ok: !m.querySelector('[data-recsect="apercu"]').disabled };
  });
  verifier((await etat(page)).reperes === 2 && recap.ok && /5/.test(recap.txt),
    "retirer le 3e : 2 repères (décimal et DMS), récapitulatif prêt (rotation 5°)", { recap: recap, gps2: r2.gps });

  // ── 4. Aperçu, Appliquer ──
  const avant = await instantane(page);
  const h0 = await historique(page);
  await page.click('#kta-recsect-modal [data-recsect="apercu"]');
  await page.waitForTimeout(500);
  const ap = await page.evaluate(function () {
    return { traits: document.querySelectorAll("path.kta-recsect-apercu").length, barre: !!document.getElementById("kta-recsect-barre"),
      cache: document.getElementById("kta-recsect-modal").style.display === "none" };
  });
  const inchange = JSON.stringify(await instantane(page)) === JSON.stringify(avant);
  verifier(ap.traits >= 4 && ap.barre && ap.cache && inchange, "aperçu : calque en tireté, barre, données pas encore touchées", ap);
  await capture(page, "4-apercu");
  await page.click('#kta-recsect-barre [data-recsect-barre="appliquer"]');
  await page.waitForTimeout(400);
  const conf = await page.evaluate(function () {
    const o = document.getElementById("kta-recsect-confirm");
    return o ? o.textContent.replace(/\s+/g, " ") : null;
  });
  const attenduConf = await page.evaluate(function () { return window.I18n.t("recalsect.confirmCalques", { n: 1 }).slice(0, 25); });
  verifier(conf && conf.indexOf(attenduConf) >= 0, "Appliquer avec un objet de calque hors modification : confirmation chiffrée", conf);
  if (conf) await page.click("#kta-recsect-confirm #kta-confirm-non");
  await page.waitForTimeout(400);
  verifier(JSON.stringify(await instantane(page)) === JSON.stringify(avant) && (await historique(page)) === h0 &&
    !!(await etat(page)) && !!(await page.evaluate(function () { return document.getElementById("kta-recsect-barre"); })),
    "Annuler la confirmation : rien d'appliqué, l'aperçu reste");
  await page.click('#kta-recsect-barre [data-recsect-barre="appliquer"]');
  await page.waitForTimeout(400);
  if (await page.locator("#kta-recsect-confirm #kta-confirm-oui").count()) await page.click("#kta-recsect-confirm #kta-confirm-oui");
  else pb("2e Appliquer : pas de confirmation");
  await page.waitForTimeout(700);
  const apres = await instantane(page);
  const co = Math.cos(T.th), si = Math.sin(T.th);
  const tr = function (p) { return [co * p[0] - si * p[1] + T.tx, si * p[0] + co * p[1] + T.ty]; };
  const pres = function (p, q) { return Math.abs(p[0] - q[0]) <= 0.05 && Math.abs(p[1] - q[1]) <= 0.05; };
  const deplace = ["rd_ckrs_droite", "st_ckrs_droite", "pt_ckrs_droite", "st_ckrs_masque"].every(function (u) {
    return apres[u] && apres[u].pts.every(function (p, i) { return pres(p, tr(avant[u].pts[i])); });
  });
  verifier(deplace, "Confirmer : tracé, structures (niveau masqué compris) et point du secteur à leur vraie position (±0,05 px)",
    { avant: avant.pt_ckrs_droite, apres: apres.pt_ckrs_droite });
  verifier(JSON.stringify(apres.rd_ckrs_gauche) === JSON.stringify(avant.rd_ckrs_gauche), "réseau de gauche intact");
  const j = apres.rd_ckrs_jonction, ja = avant.rd_ckrs_jonction;
  verifier(j && JSON.stringify(j.pts[0]) === JSON.stringify(ja.pts[0]) && pres(j.pts[1], tr(ja.pts[1])) && j.upd > 1,
    "jonction à cheval : bout dehors gardé, bout dedans déplacé (elle s'étire et reste raccordée)", { avant: ja, apres: j });
  const upd = ["rd_ckrs_droite", "st_ckrs_droite", "pt_ckrs_droite"].every(function (u) { return apres[u].upd > 1; }) &&
    apres.rd_ckrs_gauche.upd === 1;
  verifier(upd, "uid gardés, updatedAt montés sur les objets déplacés seulement");
  verifier((await historique(page)) === h0 + 1 && !(await etat(page)), "UNE étape dans l'historique, outil fermé");
  await capture(page, "5-applique");

  // ── 5. ⏪, lecture seule ──
  await page.evaluate(function () { if (document.activeElement) document.activeElement.blur(); });
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(600);
  const retour = await instantane(page);
  const memes = Object.keys(avant).every(function (u) { return JSON.stringify(retour[u].pts) === JSON.stringify(avant[u].pts); });
  verifier(memes, "⏪ remet tout (points, tracés, structures dont celle du niveau masqué, jonction) à l'identique");
  await page.evaluate(function () { window._ktaDataPolylines = window.__ckrsCalques; delete window.__ckrsCalques; });
  await page.evaluate(function () { window.__rsRO = window.ktaEditionRefusee; window.ktaEditionRefusee = function () { return true; }; });
  const ro = await page.evaluate(function () { return window.KtaRecalerSecteur.ouvrir(); });
  verifier(ro === false && !(await etat(page)), "🔒 lecture seule : ouverture refusée");
  await page.evaluate(function () { window.ktaEditionRefusee = window.__rsRO; });
  const echap = await page.evaluate(function () { return window.KtaRecalerSecteur.ouvrir(); });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  verifier(echap === true && !(await etat(page)) && !(await page.evaluate(function () { return !!document.getElementById("kta-recsect-modal"); })),
    "Échap ferme la fenêtre");

  verifier(erreurs.length === 0, "aucune erreur de page", erreurs.slice(0, 3));
  await ctx.close();
}

(async function main() {
  const liste = lancerNavigateur.moteurs();
  try {
    for (const nom of liste) {
      moteurCourant = nom;
      console.log("\n══ Moteur : " + nom + " ══");
      const nav = await lancerNavigateur.lancerMoteur(nom);
      if (!nav) { pb("moteur absent : rien n'a été vérifié"); continue; }
      try { await suite(nav); }
      catch (err) { pb("exception du harnais : " + (err && err.message)); }
      finally { await nav.close(); }
    }
  } finally {
    server.close();
  }
  console.log("");
  if (problemes.length) {
    console.log("❌ CHECKUP ROUGE — " + problemes.length + " problème(s) :");
    problemes.forEach(function (p) { console.log("   • " + p); });
    process.exit(1);
  }
  console.log("🎉 CHECKUP VERT — recaler une partie du plan : refus sans calage, lasso, repères GPS, aperçu, appliquer, ⏪.");
  process.exit(0);
})();
