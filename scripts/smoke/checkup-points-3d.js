#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-points-3d.js — checkup (Playwright) : distance des points dans la vue 3D (⚙️ « Points jusqu'à »)
// =====================================================================
// Objets FICTIFS sur le relevé fictif SEULEMENT (absent : rouge), niveau 0, rendu « structures ». Vérifie :
//   • d'usine 15 m : un POI ordinaire (favori et passage compris) se voit en deçà, s'efface en fondu, disparaît au-delà ;
//   • danger, sortie, membre et repère : toute la portée ; derrière un pilier : toujours lisible ;
//   • curseur : 25 m, dernier cran « Portée » (toute la portée), retenu à la réouverture ; stockage illisible : 15 m ;
//   • vue d'en haut : aucune borne ; urgence affichée : aucune borne, puis la borne revient ;
//   • partie qui fige les réglages : 15 m et curseur grisé, puis le réglage revient ;
//   • téléphone (390 px) : la ligne tient dans la tuile ⚙️, libellé et valeur entiers, dans les trois langues.
// Captures avant / après dans KTA_CAPTURES (facultatif). Usage : node scripts/smoke/checkup-points-3d.js
// Code : vue3dObjets.js > _distancePoints, _majPanneaux · vue3dDeplacement.js > reglerPoints · doc : vue3d.md
// =====================================================================
"use strict";

const path = require("path");
const { moteurs, lancerMoteur } = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const CAPTURES = process.env.KTA_CAPTURES || "";
const LS = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};

const problemes = [];
function ok(m) { console.log("  ✅ " + m); }
function pb(m) { problemes.push(m); console.log("  ❌ " + m); }
function verifier(c, m, d) { if (c) ok(m); else pb(m + (d !== undefined ? " " + JSON.stringify(d) : "")); }

async function ouvrirPlan(page) {
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await attendre(page, function () {
    return !!window.PlanRegistry && typeof window.chargerPlanDuRegistre === "function" &&
      window.PlanRegistry.getAll().length > 0;
  }, 20000);
  await page.waitForTimeout(1500);
  const fictif = await page.evaluate(function () {
    const b = document.getElementById("kta-alert-ok"); if (b) b.click();
    const p = window.PlanRegistry.getAll().find(function (x) { return /fictif/i.test(x.name || ""); });
    if (!p) return false;
    window.__pret = false;
    Promise.resolve(window.chargerPlanDuRegistre(p.id)).then(function () { window.__pret = true; });
    return true;
  });
  if (!fictif) throw new Error("relevé fictif absent de l'index : checkup refusé sur un autre plan");
  await attendre(page, function () { return window.__pret && !!window.map && !!window.PLAN_CONFIG; }, 40000);
  await page.waitForTimeout(1200);
  await page.evaluate(function () {
    const m = document.getElementById("kta-session-modal");
    if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
    if (window.APP_CONFIG.multiLevel === true) window.ktaSetActiveLevel(0);
    if (window.getTrackingActif()) window.stopTracking();
    window.getPlanEditionVue3D = function () { return null; };
    // Points en cercle autour de la place, chacun à son cap : aucun n'en recouvre un autre.
    const sc = window.APP_CONFIG.scale, P = window.PLAN_CONFIG.plan, vide = function () { return []; };
    window.getAllEmbeddedRoads = window.getAllEmbeddedZones = window.getAllEmbeddedPoints = vide;
    window.getAllEmbeddedStructures = vide;
    const o = { x: P.imageWidth / 2, y: P.imageHeight / 2 };
    const en = function (d, cap) {
      const a = cap * Math.PI / 180;
      return { x: o.x + d * sc * Math.sin(a), y: o.y - d * sc * Math.cos(a) };
    };
    const pts = [["A 6 m", 6, 80, "salle"], ["B 11 m", 11, 95, "salle"], ["C 14 m", 14, 112, "salle"],
      ["D 20 m", 20, 70, "salle"], ["Favori 20 m", 20, 200, "salle"], ["Passage 20 m", 20, 230, "eso"],
      ["Escalier fermé 20 m", 20, 250, "esf"], ["Danger 24 m", 24, 86, "danger"], ["Entrée 24 m", 24, 104, "entree_plan"],
      ["Pilier 9 m", 9, 160, "salle"]].map(function (q, i) {
      return Object.assign({ id: "pt3d_" + i, uid: "pt3d_" + i, nom: q[0], level: 0, tags: [q[3]] }, en(q[1], q[2]));
    });
    const c = en(6, 160), d = sc;
    window.setRoads([]); window.setZones([]);
    window.setStructures([{ uid: "st_pt3d", type: "pilier-1", level: 0, points: [{ x: c.x - d, y: c.y - d },
      { x: c.x + d, y: c.y - d }, { x: c.x + d, y: c.y + d }, { x: c.x - d, y: c.y + d }] }]);
    window.setEditorPoints(pts);
    window.Favoris.add({ pointId: "pt3d_4", pointUid: "pt3d_4", nom: "Favori 20 m", x: pts[4].x, y: pts[4].y });
    window.setPlanRenduVue3D(null, "structures");
    window.__o = o; window.__en = en;
    if (window.KtaGalerie && window.KtaGalerie.invalider) window.KtaGalerie.invalider();
  });
  await page.evaluate(function () { return window.ktaChargerVue3D(); });
}

function ouvrir3D(page) {
  return page.evaluate(async function () {
    const K = window.KtaVue3D;
    if (K.etat().ouvert) await K.fermer();
    await K.ouvrir({ depart: { x: window.__o.x, y: window.__o.y, cap: 90, niveau: 0 }, commandes: "pave" });
    const m = window.__en(24, 300);
    window.KtaExtensions.afficherPresences([
      { id: "m3d", pseudo: "Membre 24 m", x: m.x, y: m.y, niveau: 0, couleur: "#3fbf7f" }]);
  });
}

// Panneaux après quelques images (et une urgence relue) : nom → { v (montré), o (opacité) }.
function lire(page) {
  return page.evaluate(async function () {
    const K = window.KtaVue3D, img = function () { return new Promise(function (r) { requestAnimationFrame(r); }); };
    for (let i = 0; i < 3000 && K.etat().portee.tuiles.manquantes; i++) await img();
    await new Promise(function (r) { setTimeout(r, 450); });
    // Un demi-degré d'aller-retour : la scène est revue même boucle endormie.
    if (K.etat().vue === "yeux") { K.incliner(1); await img(); K.incliner(-1); }
    await img(); await img(); await img();
    const e = K.etat(), out = { points: e.points, vus: {} };
    e.panneaux.forEach(function (p) { out.vus[p.nom] = { v: p.visible, o: p.opacite, g: p.genre }; });
    return out;
  });
}
const noms = function (r) { return Object.keys(r.vus).filter(function (n) { return r.vus[n].v; }).sort(); };
const vu = function (r, l) { return l.every(function (n) { return r.vus[n] && r.vus[n].v; }); };
const cache = function (r, l) { return l.every(function (n) { return !r.vus[n] || !r.vus[n].v; }); };

const LOINTAINS = ["D 20 m", "Favori 20 m", "Escalier fermé 20 m"];
const TOUJOURS = ["Danger 24 m", "Entrée 24 m", "Passage 20 m"];   // eso : escalier ouvert, une sortie

async function verifierMoteur(nom) {
  console.log("§ " + nom);
  const nav = await lancerMoteur(nom);
  if (!nav) return;
  const ctx = await nav.newContext({ viewport: { width: 1200, height: 800 }, serviceWorkers: "block" });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on("pageerror", function (e) { erreurs.push(String(e && e.message)); });
  await page.addInitScript(function (l) {
    for (const k in l) { try { localStorage.setItem(k, l[k]); } catch (e) {} }
  }, LS);
  const capture = async function (n) {
    if (CAPTURES) await page.screenshot({ path: path.join(CAPTURES, "points-3d-" + nom + "-" + n + ".png") });
  };
  try {
    await ouvrirPlan(page);
    await ouvrir3D(page);
    let r = await lire(page);
    verifier(r.points.distance === 15 && r.points.curseur.valeur === 15 && /^15\sm$/.test(r.points.curseur.texte),
      "d'usine : 15 m, écrits à côté du curseur", r.points);
    verifier(vu(r, ["A 6 m", "B 11 m", "C 14 m"]) && cache(r, LOINTAINS),
      "un POI ordinaire se voit à 14 m, plus à 20 m (favori et escalier fermé compris)", noms(r));
    verifier(r.vus["C 14 m"].o < r.vus["B 11 m"].o * 0.6, "fondu avant la limite : 14 m plus pâle que 11 m",
      [r.vus["B 11 m"], r.vus["C 14 m"]]);
    verifier(vu(r, TOUJOURS) && r.vus["Danger 24 m"].o > 0.4, "danger et sorties : toute la portée", noms(r));
    verifier(Object.keys(r.vus).some(function (n) { return r.vus[n].g === "membre" && r.vus[n].v; }),
      "membre de l'équipe à 24 m : montré", noms(r));
    verifier(vu(r, ["Pilier 9 m"]), "derrière un pilier : toujours lisible", noms(r));
    await capture("15m");

    // Curseur : 25 m, puis le dernier cran.
    const regler = function (v) {
      return page.evaluate(function (x) {
        const c = document.getElementById("kta-v3d-points");
        c.value = String(x);
        c.dispatchEvent(new Event("input", { bubbles: true }));
        return localStorage.getItem("myktamap_v3d_points_v1");
      }, v);
    };
    let ls = await regler(25);
    r = await lire(page);
    verifier(ls === "25" && vu(r, LOINTAINS), "curseur à 25 m : les points à 20 m reviennent", [ls, noms(r)]);
    await regler(5);
    r = await lire(page);
    verifier(cache(r, ["A 6 m", "B 11 m", "Pilier 9 m"]) && vu(r, TOUJOURS), "curseur à 5 m : seuls danger, sorties, membre",
      noms(r));
    ls = await regler(105);
    r = await lire(page);
    verifier(ls === "tout" && r.points.distance === "tout" && r.points.curseur.texte === "Portée" && vu(r, LOINTAINS),
      "dernier cran : toute la portée", [ls, r.points]);
    await capture("tout");
    await ouvrir3D(page);
    r = await lire(page);
    verifier(r.points.distance === "tout" && r.points.curseur.valeur === 105, "retenu à la réouverture", r.points);
    await page.evaluate(function () { localStorage.setItem("myktamap_v3d_points_v1", "abc"); });
    await ouvrir3D(page);
    r = await lire(page);
    verifier(r.points.distance === 15, "réglage illisible : 15 m", r.points);

    // Vue d'en haut, puis retour.
    await page.evaluate(function () { window.KtaVue3D.basculerVue(); });
    r = await lire(page);
    const haut = await page.evaluate(function () {
      return window.KtaVue3D.etat().panneaux.filter(function (p) { return p.nom === "D 20 m"; })
        .map(function (p) { return p.visible || p.masque; })[0];
    });
    verifier(haut === true, "vue d'en haut : aucune borne", noms(r));
    await page.evaluate(function () { window.KtaVue3D.basculerVue(); });
    r = await lire(page);
    verifier(cache(r, LOINTAINS), "retour à hauteur d'yeux : la borne revient", noms(r));

    // Urgence affichée (état lu par ItiSurvol.urgenceEnCours).
    await page.evaluate(function () {
      const d = document.createElement("div");
      d.id = "pt3d-urgence"; d.className = "kta-alert-level-emergency"; d.style.display = "none";
      document.body.appendChild(d);
    });
    r = await lire(page);
    verifier(r.points.leve === true && vu(r, LOINTAINS), "urgence en cours : tous les points de la portée", noms(r));
    await page.evaluate(function () { document.getElementById("pt3d-urgence").remove(); });
    r = await lire(page);
    verifier(r.points.leve === false && cache(r, LOINTAINS), "urgence finie : la borne revient", noms(r));

    // Partie qui fige les réglages.
    await regler(25);
    await page.evaluate(function () {
      let fait = false;
      window.__retirer = window.KtaVue3D.greffer({ nom: "checkup-points", scene: function (ctx) {
        if (!fait) { fait = true; ctx.regler({ reglagesFiges: true }); }
      } });
    });
    r = await lire(page);
    const refus = await page.evaluate(function () { return window.KtaVue3D.reglerPoints(40); });
    verifier(r.points.distance === 15 && r.points.curseur.grise && refus === false,
      "partie en cours : 15 m, curseur grisé, réglage refusé", [r.points, refus]);
    await page.evaluate(function () { window.__retirer(); });
    r = await lire(page);
    verifier(r.points.distance === 25 && !r.points.curseur.grise, "après la partie : 25 m revenus", r.points);

    // Téléphone : la ligne tient dans la tuile, dans les trois langues.
    await page.setViewportSize({ width: 390, height: 844 });
    for (const l of ["fr", "en", "es"]) {
      await page.evaluate(async function (x) { await window.I18n.setLang(x); }, l);
      await ouvrir3D(page);
      const m = await page.evaluate(async function () {
        document.querySelector('#kta-vue3d [data-v3d="reglages"]').click();
        await new Promise(function (r) { setTimeout(r, 400); });
        const c = document.getElementById("kta-v3d-points"), li = c.closest(".kta-v3d-curseur");
        window.KtaVue3D.reglerPoints("tout");
        const R = function (e) { return e.getBoundingClientRect(); };
        const onglet = function (n) { document.querySelector('#kta-v3d-reglages [data-onglet="' + n + '"]').click(); };
        // Portée et lampe sont dans un autre onglet : mesurées là, puis retour aux Repères.
        onglet("graphismes");
        const lp = Math.round(R(document.getElementById("kta-v3d-portee")).width);
        const x = ["kta-v3d-portee", "kta-v3d-lampe"].map(function (id) {
          return Math.round(R(document.getElementById(id)).left);
        });
        onglet("reperes");
        x.push(Math.round(R(c).left));
        const t = li.parentElement.getBoundingClientRect();
        const val = li.querySelector(".kta-v3d-curseur-valeur");
        return { nom: li.querySelector("label").textContent, val: val.textContent, l: Math.round(R(c).width),
          debord: li.scrollWidth - li.clientWidth, droite: R(val).right <= t.right + 0.5 && t.right <= 390, x: x,
          lp: lp, ico: !!li.querySelector("svg"), h: Math.round(R(val).height) };
      });
      verifier(m.debord <= 0 && m.droite && m.l === m.lp && m.h <= 24 && m.ico && Math.max.apply(null, m.x) - Math.min.apply(null, m.x) <= 1,
        "téléphone, " + l + " : « " + m.nom + " … " + m.val + " » tient, curseurs alignés", m);
      await capture("reglages-" + l);
      if (l === "fr") await page.evaluate(function () { window.KtaVue3D.reglerPoints(15); });
    }
    verifier(erreurs.length === 0, "aucune erreur de page", erreurs.slice(0, 4));
  } catch (err) {
    pb(nom + " : exception : " + (err && err.message));
  } finally {
    await nav.close();
  }
}

(async function main() {
  for (const m of moteurs()) await verifierMoteur(m);
  if (server && typeof server.close === "function") server.close();
  console.log(problemes.length ? "\n❌ " + problemes.length + " problème(s)" : "\n✅ Distance des points en 3D : tout est vert");
  process.exit(problemes.length ? 1 : 0);
})();
