#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-debouche.js — checkup (Playwright) : sol abaissé qui débouche sur le niveau du dessous
// =====================================================================
// Relevé FICTIF, scène semée en mémoire (rien lu ni écrit dans data/, calques du relevé mis de côté) : une galerie
// au niveau 0, deux galeries au niveau −1 qui passent dessous, une masse au sol de part négative à cheval sur les
// deux, avec une pente posée. Puis :
// A. Donnée et carte : sans la case, rien ne change (ni débouché, ni marque, motif du sol abaissé) ; la case de la
//    fiche pose `debouche` (⏪ l'annule), cachée pour une part positive ; motif en losanges distinct, flèche ↓ et
//    étiquette du niveau atteint ; niveau de la zone masqué, celui du dessous affiché : contour pointillé seul.
//    Cran négatif choisi SANS « Appliquer », puis case cochée : part et débouché écrits en un geste, fiche ouverte ;
//    part illisible : refus dit dans la fiche, rien d'écrit. Rien de relevé au niveau du dessous sous le contour :
//    avertissement « puits borgne » dans la fiche. Aucun niveau dessous, zone sur plusieurs niveaux : la case n'a
//    aucun effet (ni fiche, ni carte, ni 3D). Bouton ± de la saisie « Autre » : inverse le signe, part appliquée.
// B. Raccord et itinéraire : sans tracé jonction, aucun chemin entre les deux niveaux ; « Proposer un raccord » montre
//    un aperçu, rien n'est écrit avant validation ; validé, l'itinéraire passe ; la fiche le dit.
// C. Vérifier le plan : C13 (débouché sans raccord, ou puits borgne) avant, plus après ; C14 (niveaux entremêlés)
//    seulement quand un écart est négatif.
// D. Vue 3D, dans les trois rendus : descente à pied par la pente, scène passée au niveau du dessous sans saut de
//    caméra, sortie dans la galerie du dessous, remontée à pied jusqu'au niveau de départ ; vu d'en bas, le plafond
//    est ouvert sur le contour (rayons) et intact à côté ; vu d'en haut, le fond est le sol du dessous.
//    Trou sans pente : chute jusqu'au sol du dessous, marche libre ensuite (jamais enfermé) ; au-dessus de la roche
//    du dessous (rendu galerie), fond borgne à la part réglée, d'où l'on ressort ; en mixte, tout le contour perce
//    (aucune dalle sous le plafond du dessus) ; pilier du dessus dans le trou, à cheval sur son bord ou centré
//    dehors : roche jusqu'au sol du dessous, il arrête le pas en bas ; pilier du dessous sous le trou : monte au
//    plafond du dessus ; pilier à bras, front et mur en ligne du dessus (session, puis calque du plan) : pleins
//    jusqu'au sol du dessous, une ligne sur sa seule partie au-dessus du trou. Niveau du dessous relevé en
//    structures seules (session, puis calque du plan), sans aucun
//    tracé : fiche « Rejoint », pas de C13 borgne, le trou perce dans les trois rendus, piliers pleins.
//    Remonter : au fond d'un trou sans pente, près d'un bord, la boîte 🪜 propose de remonter ; le toucher pose
//    sur le sol du niveau du dessus, hors du contour et hors des piliers ; loin du bord, rien.
//    POI de passage (puits à échelons) posé dans le contour : raccordé d'office aux deux niveaux (fiche, C13, C2),
//    🪜 qui descend et remonte sans tracé, itinéraire là où des galeries sont tracées ; puits d'aération : jamais.
// E. Plancher : sans sols, la profondeur est la hauteur du niveau du dessous plus le plancher (2 m par défaut, la
//    valeur d'avant) ; le plancher réglé change la roche traversée.
// F. Niveaux entremêlés : aucune roche entre les deux, le débouché reste praticable.
// G. Plan sans la case : sol abaissé borné au-dessus du plafond du niveau du dessous, comme avant.
// KTA_CAPTURES=<dossier hors dépôt> : captures de la carte, de la fiche et de la vue 3D.
// Usage : node scripts/smoke/checkup-debouche.js (SMOKE_PORT pour une autre copie de travail)
// Garde-fou logique associé : scripts/check-masse-sol.js · doc : docs/architecture/tracking.md § Vue 3D,
// multilevel-pathfinding.md § Sol abaissé qui débouche
// =====================================================================
"use strict";

const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const lancerNavigateur = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const CAPTURES = process.env.KTA_CAPTURES || null;
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};

const problemes = [];
function pb(m) { problemes.push(m); console.log("  ❌ " + m); }
function ok(m) { console.log("  ✅ " + m); }
function verifier(c, m, d) { if (c) ok(m); else pb(m + (d !== undefined ? " " + JSON.stringify(d) : "")); }
async function capture(page, nom) {
  if (CAPTURES) await page.screenshot({ path: path.join(CAPTURES, nom + ".png") });
}
const proche = (a, b, tol) => Number.isFinite(a) && Math.abs(a - b) <= (tol === undefined ? 0.05 : tol);

function ouvrirFiche(page, uid) {
  return page.evaluate(function (uid) {
    let cible = null;
    window.map.eachLayer(function (l) {
      const c = window.ktaHtmlFiche(l);
      if (!cible && typeof c === "string" && c.indexOf('data-kta-uid="' + uid + '"') >= 0) cible = l;
    });
    if (!cible) return false;
    cible.openPopup(cible.getBounds().getCenter());
    return true;
  }, uid);
}

// Aides posées dans la page : repère de la scène (m autour du centre de l'image), marche, relevés.
function poserAides(page) {
  return page.evaluate(function () {
    const C = window.APP_CONFIG, sc = C.scale;
    const cx = Math.round(C.imageWidth / 2), cy = Math.round(C.imageHeight / 2);
    const P = function (x, z) { return { x: cx + x * sc, y: cy + z * sc }; };
    const img = function () {
      return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(function () { r(); }); }); });
    };
    window.__db = {
      P: P, img: img,
      pause: function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); },
      rect: function (x0, z0, x1, z1) { return [P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1)]; },
      // Scène : galerie du niveau 0 d'ouest en est jusqu'au bord de la zone ; au −1, une galerie du nord au sud sous
      // son bout est et une d'ouest en est sous toute sa longueur (depuis x = `ouest`, −8 par défaut ; `est` : bout
      // est de la galerie du niveau 0, −5 par défaut) ; zone de
      // 14 × 4 m au niveau 0, pente posée sur son bord ouest, qui atteint le fond à x = 4. `dessous` (facultatif) :
      // les tracés du −1 à la place.
      semer: function (zone, opts) {
        const o = opts || {};
        window.HistoryManager.reset();
        window.setStructures(o.structures || []); window.setEditorPoints([]);
        window.setRoads([{ uid: "rd_db_0", type: "principal", level: 0,
          points: [P(-30, 0), P(o.est === undefined ? -5 : o.est, 0)] }].concat(
          o.dessous || [
            { uid: "rd_db_m1", type: "principal", level: -1, points: [P(6, -20), P(6, 20)] },
            { uid: "rd_db_m1b", type: "principal", level: -1,
              points: [P(o.ouest === undefined ? -8 : o.ouest, 0), P(6, 0)] }
          ]));
        window.setZones([Object.assign({ uid: "zn_db", type: "masse-sol", comble: -0.5, level: 0,
          points: window.__db.rect(-6, -2, 8, 2), rampes: [{ bord: 3, fin: P(4, 0) }] }, zone || {})]);
        if (window.KtaGalerie && window.KtaGalerie.invalider) window.KtaGalerie.invalider();
      },
      carre: function (cx, cz, r) { return window.__db.rect(cx - r, cz - r, cx + r, cz + r); },
      // Niveau −1 relevé en structures seules : trois piliers et un front, aucun tracé.
      piliersBas: function () {
        const D = window.__db;
        return [{ uid: "st_db_s1", type: "pilier-1", level: -1, points: D.carre(-3, 0, 0.8) },
          { uid: "st_db_s2", type: "pilier-1", level: -1, points: D.carre(5, 3, 0.8) },
          { uid: "st_db_s3", type: "pilier-1", level: -1, points: D.carre(1, -12, 0.8) },
          { uid: "st_db_s4", type: "front-1", level: -1, points: [D.P(-9, -9), D.P(-2, -8), D.P(10, -8.5)] }];
      },
      zone: function () { return window.getZones().find(function (z) { return z.uid === "zn_db"; }); },
      // Carte cadrée sur la scène (une fiche ouverte la déplace).
      cadrer: function () {
        const H = window.APP_CONFIG.imageHeight, p0 = P(-12, -9), p1 = P(14, 9);
        window.map.closePopup();
        window.map.fitBounds([[H - p1.y, p0.x], [H - p0.y, p1.x]], { animate: false });
      },
      lire: function () {
        const e = window.KtaVue3D.etat();
        return { x: +(e.pos.x / sc - cx / sc).toFixed(2), z: +(e.pos.y / sc - cy / sc).toFixed(2), n: e.niveau,
          sol: e.masses.sol, cam: e.cameraY, fr: e.debouches.franchis, chutes: e.masses.chutes };
      },
      // n pas de `pas` m ; s'arrête à 3 refus. Relève le plus grand saut de hauteur de caméra d'un pas à l'autre.
      marcher: async function (pas, n) {
        const K = window.KtaVue3D;
        let refus = 0, saut = 0, cam = K.etat().cameraY;
        for (let i = 0; i < n; i++) {
          const niv = K.etat().niveau;
          if (!K.avancer(pas)) { refus++; if (refus > 2) break; }
          await img();
          const e = K.etat();
          // D'un niveau à l'autre, le repère change du dénivelé : la hauteur se compare dans le monde.
          const dy = e.niveau === niv ? 0 : window.KtaGalerie.denivele(niv, e.niveau);
          saut = Math.max(saut, Math.abs(e.cameraY + dy - cam));
          cam = e.cameraY;
        }
        return { refus: refus, saut: +saut.toFixed(3) };
      },
      // Avance par pas de `pas` m jusqu'à la première chute (n pas au plus), puis ne bouge plus. → pas faits.
      jusquaChute: async function (pas, n) {
        const K = window.KtaVue3D, avant = K.etat().masses.chutes;
        let i = 0;
        for (; i < n && K.etat().masses.chutes === avant; i++) { K.avancer(pas); await img(); }
        return i;
      },
      rayon: function (x, z, y0, dir) {
        const p = P(x, z), r = window.KtaVue3D.rayon(p.x, p.y, y0, dir);
        return r && r.vu ? { y: r.vu.y, dist: r.vu.dist, mat: r.vu.mat, famille: r.vu.famille,
          voisin: r.vu.voisin } : null;
      },
      ouvrir3d: async function (rendu, x, z, cap, niveau) {
        const K = window.KtaVue3D;
        if (K.etat().ouvert !== false) await K.fermer();
        window.setPlanRenduVue3D(null, rendu);
        window.ktaSetActiveLevel(niveau || 0);
        const p = P(x, z);
        await K.ouvrir({ depart: { x: p.x, y: p.y, cap: cap }, distanceVue: 30 });
        await window.__db.pause(400);
      },
      couches: function () {
        const n = {};
        window.map.eachLayer(function (l) {
          const k = l.options && l.options.className;
          if (k && /debouche/.test(k)) n[k] = (n[k] || 0) + 1;
        });
        n.etiquettes = Array.from(document.querySelectorAll(".kta-debouche-etiquette")).map(function (e) {
          return e.textContent;
        });
        return n;
      },
      itineraire: async function () {
        try {
          const a = P(-28, 0), b = P(6, 18);
          const r = await window.Pathfinder.computeRoute([{ x: a.x, y: a.y, level: 0 }, { x: b.x, y: b.y, level: -1 }], {});
          return { ok: true, niveaux: r.path.map(function (p) { return p.level; }).filter(function (v, i, t) {
            return Number.isInteger(v) && t.indexOf(v) === i;
          }) };
        } catch (e) { return { ok: false, message: String(e && e.message) }; }
      },
      constats: function (controle) {
        return window.KtaVerifierPlan.analyser().liste.filter(function (k) { return k.controle === controle; })
          .map(function (k) { return { motif: k.motif, gravite: k.gravite, cle: k.cle, niveaux: k.niveaux || null }; });
      }
    };
  });
}

(async function main() {
  if (CAPTURES) fs.mkdirSync(CAPTURES, { recursive: true });
  const nav = await lancerNavigateur(chromium);
  const erreurs = [];
  try {
    const ctx = await nav.newContext({ viewport: { width: 1300, height: 850 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    page.on("pageerror", function (e) { erreurs.push(String(e && e.message)); });
    // Calque de données fictif, servi comme celui d'un plan livré en ZIP (structures embarquées, lecture seule).
    let calque = { points: [], structures: [] };
    await page.route("**/__checkup/calque-debouche.json", function (r) {
      return r.fulfill({ contentType: "application/json", body: JSON.stringify(calque) });
    });
    await page.addInitScript(function (ls) {
      for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) {} }
    }, LS_PREGATES);
    await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2500);
    await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
    await page.getByText("Relevé fictif de test", { exact: false }).first().click();
    await attendre(page, function () {
      return !!window.PLAN_CONFIG && !!window.map && !!window.KtaConvertir && !!window.HistoryManager &&
        typeof window.setZones === "function" && !!window.KtaMasseSol;
    }, 60000);
    await page.waitForTimeout(3000);
    await page.evaluate(function () {
      const m = document.getElementById("kta-session-modal");
      if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
    });
    // Scène isolée : calques du relevé mis de côté, deux niveaux, réglages des niveaux propres au checkup.
    const depart = await page.evaluate(async function () {
      const C = window.APP_CONFIG, vide = function () { return []; };
      window.getAllEmbeddedRoads = window.getAllEmbeddedZones = window.getAllEmbeddedPoints = vide;
      window.__dbStructuresCalque = window.getAllEmbeddedStructures;
      window.getAllEmbeddedStructures = vide;
      window._ktaDataStructurePolygons = []; window._ktaDataPolygons = [];
      if (window.dataLayerGroups) {
        Object.keys(window.dataLayerGroups).forEach(function (k) {
          if (k !== "editor" && window.map.hasLayer(window.dataLayerGroups[k])) window.map.removeLayer(window.dataLayerGroups[k]);
        });
      }
      C.multiLevel = true; C.availableLevels = [-1, 0]; C.visibleLevels = [-1, 0]; C.smartNav = false;
      window.effacerReglagesNiveaux(null);
      window.setPlanProfondeurs(null, { "0": -26, "-1": -31 });
      window.setPlanHauteursNiveaux(null, { "0": 5, "-1": 2 });
      window.ktaSetActiveLevel(0);
      const charge = await window.ktaChargerVue3D();
      return { charge: charge, echelle: C.scale, vertical: window.getNiveauVertical(0) };
    });
    verifier(depart.charge && depart.echelle > 0, "scène prête (plan à l'échelle, vue 3D chargée)", depart);
    await poserAides(page);

    // ── A. Donnée et carte ──
    const a0 = await page.evaluate(async function () {
      const D = window.__db, M = window.KtaMasseSol;
      D.semer();
      const z = D.zone();
      D.cadrer();
      await D.pause(500);
      let motif = null;
      window.map.eachLayer(function (l) {
        const c = window.ktaHtmlFiche(l);
        if (typeof c === "string" && c.indexOf('data-kta-uid="zn_db"') >= 0) motif = l.options.fillColor;
      });
      window.__dbMotifAvant = motif;
      return { debouche: M.debouche(z), couches: D.couches(), opts: window.ktaStyleOptsZone(z),
        motif: motif instanceof CanvasPattern, fond: M.masseCarte(z).m.H, dessous: M.niveauDessous(0) };
    });
    verifier(a0.debouche === null && a0.opts.debouche === false && a0.motif && a0.couches.etiquettes.length === 0 &&
      Object.keys(a0.couches).length === 1 && proche(a0.fond, -2.5),
      "sans la case : pas de débouché, aucune marque, motif du sol abaissé, fond à −½ de la hauteur (2,5 m)", a0);
    await capture(page, "a1-carte-sans-case");

    verifier(await ouvrirFiche(page, "zn_db"), "fiche du sol abaissé ouverte");
    await page.waitForTimeout(400);
    const a1 = await page.evaluate(function () {
      const bloc = document.querySelector(".leaflet-popup-content .kta-note-popup-debouche");
      const cb = bloc && bloc.querySelector(".kta-note-popup-debouche-cb");
      return { bloc: !!bloc, cache: !!bloc && bloc.hidden, coche: !!cb && cb.checked,
        texte: bloc ? bloc.textContent.trim() : "" };
    });
    verifier(a1.bloc && !a1.cache && !a1.coche && a1.texte === "Débouche en dessous",
      "fiche : case « Débouche en dessous », décochée, sans autre texte", a1);
    // Part positive cochée (sans appliquer) : la case se cache ; revenue en négatif, elle revient.
    const a2 = await page.evaluate(function () {
      const racine = document.querySelector(".leaflet-popup-content");
      const bloc = racine.querySelector(".kta-note-popup-debouche");
      const cran = function (v) {
        const r = racine.querySelector('.kta-note-popup-comble-crans input[value="' + v + '"]');
        r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true }));
        return bloc.hidden;
      };
      return { positif: cran("0.5"), negatif: cran("-0.5") };
    });
    verifier(a2.positif === true && a2.negatif === false, "fiche : case cachée pour une part positive, montrée en négatif", a2);
    await capture(page, "a2-fiche-case");
    await page.evaluate(function () {
      const cb = document.querySelector(".leaflet-popup-content .kta-note-popup-debouche-cb");
      cb.checked = true; cb.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await page.waitForTimeout(600);
    // La fiche reste ouverte (rouverte sur la nouvelle couche) : « Proposer le raccord » suit sans la rechercher.
    const a2b = await page.evaluate(function () {
      const racine = document.querySelector(".leaflet-popup-content");
      const cb = racine && racine.querySelector(".kta-note-popup-debouche-cb");
      return { ouverte: !!racine && !!racine.querySelector('[data-kta-uid="zn_db"]'), coche: !!cb && cb.checked,
        proposer: !!racine && !!racine.querySelector(".kta-note-popup-debouche-proposer") };
    });
    verifier(a2b.ouverte && a2b.coche && a2b.proposer,
      "case cochée : la fiche reste ouverte, case cochée, « Proposer le raccord » à portée", a2b);
    const a3 = await page.evaluate(async function () {
      const D = window.__db, M = window.KtaMasseSol, z = D.zone();
      let motif = null;
      window.map.eachLayer(function (l) {
        const c = window.ktaHtmlFiche(l);
        if (typeof c === "string" && c.indexOf('data-kta-uid="zn_db"') >= 0) motif = l.options.fillColor;
      });
      const r = { champ: z.debouche, maj: typeof z.updatedAt === "number", debouche: M.debouche(z), couches: D.couches(),
        motif: motif instanceof CanvasPattern && motif !== window.__dbMotifAvant, fond: M.masseCarte(z).m.H,
        plat: window.ktaResolveStyle("zones", "masse-sol", Object.assign({ flat: true }, window.ktaStyleOptsZone(z))).fillOpacity,
        platSans: window.ktaResolveStyle("zones", "masse-sol", { flat: true, comble: -0.5 }).fillOpacity };
      window.HistoryManager.undo();
      await D.pause(300);
      r.annule = D.zone().debouche === undefined && M.debouche(D.zone()) === null && D.couches().etiquettes.length === 0;
      window.HistoryManager.redo();
      await D.pause(300);
      r.refait = D.zone().debouche === true;
      // Part passée en positif par la fiche : le champ part avec elle.
      window.KtaConvertir.changerComble(D.zone(), 0.5);
      r.positif = D.zone().debouche === undefined;
      window.HistoryManager.undo();
      await D.pause(300);
      r.retour = D.zone().debouche === true && D.zone().comble === -0.5;
      return r;
    });
    verifier(a3.champ === true && a3.maj && a3.debouche && a3.debouche.niveau === 0 && a3.debouche.dessous === -1 &&
      proche(a3.debouche.profondeur, 5) && proche(a3.fond, -5),
      "case cochée : `debouche: true`, niveau 0 → −1, profondeur 5 m (dénivelé des sols), fond de la masse à −5 m", a3);
    verifier(a3.motif && a3.couches["kta-debouche-fleche"] === 2 && a3.couches.etiquettes.join() === "-1" &&
      a3.plat > a3.platSans,
      "carte : motif distinct (losanges), flèche ↓, étiquette du niveau atteint ; aplat des exports plus dense", a3);
    verifier(a3.annule && a3.refait && a3.positif && a3.retour,
      "⏪ retire la case, ⏩ la remet ; une part positive retire le champ (⏪ le rend)", a3);
    await page.evaluate(function () { window.__db.cadrer(); });
    await page.waitForTimeout(500);
    await capture(page, "a3-carte-debouche");
    await page.evaluate(function () { window.afficherLegende(); });
    await page.waitForSelector("#kta-legende-modal");
    const a3l = await page.evaluate(function () {
      const l = Array.from(document.querySelectorAll("#kta-legende-modal .kta-legende-ligne")).find(function (x) {
        return /Sol abaissé qui débouche/.test(x.textContent);
      });
      const trait = l && l.querySelector(".kta-legende-trait");
      const r = { ligne: !!l, image: !!trait && /url\(/.test(trait.getAttribute("style") || "") };
      window.afficherLegende();   // bascule : referme
      return r;
    });
    verifier(a3l.ligne && a3l.image, "légende : ligne « Sol abaissé qui débouche en dessous », échantillon en losanges", a3l);
    const a4 = await page.evaluate(async function () {
      const D = window.__db, C = window.APP_CONFIG;
      C.visibleLevels = [-1];
      window.renderZones();
      await D.pause(300);

      let plein = 0, tirets = null;
      window.map.eachLayer(function (l) {
        const c = window.ktaHtmlFiche(l);
        if (typeof c === "string" && c.indexOf('data-kta-uid="zn_db"') >= 0) plein++;
        if (l.options && l.options.className === "kta-debouche-ouverture") tirets = l.options.dashArray;
      });
      const r = { plein: plein, tirets: tirets, couches: D.couches() };
      C.visibleLevels = [-1, 0];
      window.renderZones();
      await D.pause(300);
      r.apres = D.couches();
      return r;
    });
    verifier(a4.plein === 0 && a4.tirets === "2 6" && a4.couches["kta-debouche-ouverture"] === 1 &&
      a4.couches.etiquettes.length === 0 && !a4.apres["kta-debouche-ouverture"] && a4.apres.etiquettes.length === 1,
      "niveau 0 masqué, −1 affiché : contour pointillé de l'ouverture seul, sans fond ni flèche ; les deux affichés : " +
      "la zone et sa flèche", a4);

    // Export image (pipeline commun PNG / PDF) : flèche et étiquette sur le niveau de la zone ; niveau du dessous
    // seul : contour pointillé, sans fond. Pixels lus sur fond blanc, à la couleur du contour (canon).
    const a5 = await page.evaluate(async function () {
      const D = window.__db, M = window.KtaMasseSol, z = D.zone(), sc = window.APP_CONFIG.scale;
      const trait = window.ktaResolveStyle("zones", "masse-sol", { flat: true }).color;
      const rvb = [1, 3, 5].map(function (i) { return parseInt(trait.slice(i, i + 2), 16); });
      const rendre = async function (niveaux) {
        const cv = await window.MyKTAMapExporterGenererCanvas({ ann: { points: false, roads: false, zones: true,
          structures: false, levels: niveaux ? new Set(niveaux) : null }, scale: 1, bg: "white",
        includeImgLayers: false, dataLayers: {} });
        const ctx = cv.getContext("2d"), k = cv.width / window.APP_CONFIG.imageWidth;
        const px = function (p) {
          const d = ctx.getImageData(Math.round(p.x * k), Math.round(p.y * k), 1, 1).data;
          return [d[0], d[1], d[2]];
        };
        const est = function (p) { const c = px(p); return Math.abs(c[0] - rvb[0]) + Math.abs(c[1] - rvb[1]) + Math.abs(c[2] - rvb[2]) < 40; };
        const blanc = function (p) { const c = px(p); return c[0] > 245 && c[1] > 245 && c[2] > 245; };
        // Hampe de la flèche, au quart de sa hauteur (loin de la pointe).
        const m = M.marquesDebouche(z, sc);
        const c = { x: m.fleche[0][0].x, y: m.fleche[0][0].y + (m.fleche[0][1].y - m.fleche[0][0].y) / 4 };
        // Point du fond de la zone loin de toute marque, et bord de la zone compté sur son côté nord.
        const fond = D.P(-3, 1.2);
        let surBord = 0;
        for (let x = -5.5; x <= 7.5; x += 0.05) if (est(D.P(x, -2))) surBord++;
        return { fleche: est(c), fondBlanc: blanc(fond), surBord: surBord };
      };
      return { tous: await rendre(null), dessous: await rendre([-1]), niveau: await rendre([0]) };
    });
    verifier(a5.tous.fleche && !a5.tous.fondBlanc && a5.niveau.fleche && !a5.niveau.fondBlanc,
      "export image : zone peinte (aplat) et flèche ↓ à la couleur du contour sur le niveau de la zone", a5);
    verifier(!a5.dessous.fleche && a5.dessous.fondBlanc && a5.dessous.surBord > 20 &&
      a5.dessous.surBord < a5.niveau.surBord * 0.6,
      "export image, niveau du dessous seul : contour pointillé de l'ouverture, ni fond ni flèche", a5);

    // ── A bis. Le geste de la fiche : cran négatif choisi SANS « Appliquer », puis la case ──
    await page.evaluate(async function () {
      const D = window.__db;
      D.semer({ comble: 0.5 });
      D.cadrer();
      await D.pause(400);
    });
    verifier(await ouvrirFiche(page, "zn_db"), "fiche d'une masse au sol de part positive ouverte");
    await page.waitForTimeout(400);
    const POP = ".leaflet-popup-content ";
    const g0 = await page.evaluate(function () {
      return document.querySelector(".leaflet-popup-content .kta-note-popup-debouche").hidden;
    });
    await page.locator(POP + '.kta-note-popup-comble-crans input[value="-0.75"]').check();
    const g1 = await page.evaluate(function () {
      const z = window.__db.zone();
      return { montre: !document.querySelector(".leaflet-popup-content .kta-note-popup-debouche").hidden,
        part: z.comble, debouche: z.debouche };
    });
    await page.locator(POP + ".kta-note-popup-debouche-cb").click();
    await page.waitForTimeout(700);
    const g2 = await page.evaluate(async function () {
      const D = window.__db, M = window.KtaMasseSol, z = D.zone();
      const racine = document.querySelector(".leaflet-popup-content");
      const cb = racine && racine.querySelector(".kta-note-popup-debouche-cb");
      const cran = racine && racine.querySelector('.kta-note-popup-comble-crans input[value="-0.75"]');
      const r = { ouverte: !!racine && !!racine.querySelector('[data-kta-uid="zn_db"]'), coche: !!cb && cb.checked,
        cran: !!cran && cran.checked, proposer: !!racine && !!racine.querySelector(".kta-note-popup-debouche-proposer"),
        part: z.comble, champ: z.debouche, debouche: M.debouche(z) };
      window.HistoryManager.undo();
      await D.pause(300);
      r.annule = D.zone().comble === 0.5 && D.zone().debouche === undefined;
      window.HistoryManager.redo();
      await D.pause(300);
      r.refait = D.zone().comble === -0.75 && D.zone().debouche === true;
      return r;
    });
    verifier(g0 === true && g1.montre && g1.part === 0.5 && g1.debouche === undefined,
      "cran −¾ choisi sans « Appliquer » : la case paraît, rien n'est encore écrit", [g0, g1]);
    verifier(g2.ouverte && g2.coche && g2.cran && g2.proposer && g2.part === -0.75 && g2.champ === true &&
      g2.debouche && g2.debouche.dessous === -1,
      "case cochée sans avoir appliqué : part −¾ et débouché écrits, fiche ouverte, case cochée, « Proposer un " +
      "raccord » à portée", g2);
    verifier(g2.annule && g2.refait, "un seul ⏪ rend la part d'avant et retire le débouché ; ⏩ remet les deux", g2);
    // Part illisible : refus dit dans la fiche, qui reste ouverte ; rien d'écrit.
    await page.evaluate(async function () {
      const D = window.__db;
      D.semer({ comble: -0.5 });
      D.cadrer();
      await D.pause(400);
    });
    verifier(await ouvrirFiche(page, "zn_db"), "fiche du sol abaissé rouverte");
    await page.waitForTimeout(400);
    await page.locator(POP + '.kta-note-popup-comble-crans input[value="autre"]').check();
    await page.locator(POP + ".kta-note-popup-comble-autre").fill("-3");
    await page.locator(POP + ".kta-note-popup-debouche-cb").click();
    await page.waitForTimeout(500);
    const g3 = await page.evaluate(function () {
      const racine = document.querySelector(".leaflet-popup-content"), z = window.__db.zone();
      const cb = racine && racine.querySelector(".kta-note-popup-debouche-cb");
      const st = racine && racine.querySelector(".kta-note-popup-status");
      const r = { ouverte: !!racine && !!racine.querySelector('[data-kta-uid="zn_db"]'), coche: !!cb && cb.checked,
        statut: st && st.style.display !== "none" ? st.textContent : "", part: z.comble, champ: z.debouche,
        histoire: window.HistoryManager.canUndo ? window.HistoryManager.canUndo() : null };
      window.map.closePopup();
      return r;
    });
    verifier(g3.ouverte && !g3.coche && g3.statut.length > 10 && g3.part === -0.5 && g3.champ === undefined,
      "part illisible (−3) puis case : refus dit dans la fiche, qui reste ouverte, case remise, rien d'écrit", g3);

    // Bouton ± collé à la saisie « Autre » (clavier décimal d'un téléphone : pas de « − »).
    await page.evaluate(async function () {
      const D = window.__db;
      D.semer({ comble: 0.5 });
      D.cadrer();
      await D.pause(400);
    });
    verifier(await ouvrirFiche(page, "zn_db"), "fiche de la masse au sol ouverte (bouton ±)");
    await page.waitForTimeout(400);
    await page.locator(POP + ".kta-note-popup-comble-autre").fill("0,6");
    const s0 = await page.evaluate(function () {
      const racine = document.querySelector(".leaflet-popup-content");
      const b = racine.querySelector(".kta-note-popup-comble-signe"), i = racine.querySelector(".kta-note-popup-comble-autre");
      const lire = function () {
        return { v: i.value, autre: racine.querySelector('.kta-note-popup-comble-crans input[value="autre"]').checked,
          metres: racine.querySelector(".kta-note-popup-comble-metres").textContent,
          case: !racine.querySelector(".kta-note-popup-debouche").hidden, main: document.activeElement === i };
      };
      const r = { bouton: !!b, texte: b && b.textContent, titre: b && b.title, nom: b && b.getAttribute("aria-label"),
        clavier: i.getAttribute("inputmode"), avant: lire() };
      b.click(); r.moins = lire();
      b.click(); r.plus = lire();
      i.value = ""; b.click(); r.vide = lire();
      i.value = "0,6"; b.click(); r.fin = lire();
      return r;
    });
    verifier(s0.bouton && s0.texte === "±" && s0.titre.length > 5 && s0.nom === s0.titre && s0.clavier === "decimal",
      "saisie « Autre » : bouton ± collé au champ (titre et nom accessibles), clavier décimal gardé", s0);
    verifier(s0.moins.v === "−0,6" && s0.moins.autre && s0.moins.case && /plus bas/.test(s0.moins.metres) &&
      s0.moins.main && s0.plus.v === "0,6" && !s0.plus.case && s0.plus.metres !== s0.moins.metres &&
      s0.vide.v === "−" && s0.fin.v === "−0,6",
      "± : 0,6 → −0,6 (« Autre » coché, mètres du sol abaissé, case du débouché montrée, champ gardé), puis 0,6 ; " +
      "champ vide : « − » prêt à saisir", s0);
    await page.locator(POP + ".kta-note-popup-comble-appliquer").click();
    await page.waitForTimeout(600);
    const s1 = await page.evaluate(function () {
      const r = { part: window.__db.zone().comble };
      window.map.closePopup();
      return r;
    });
    verifier(s1.part === -0.6, "± puis « Appliquer la part comblée » : part −0,6 écrite", s1);

    // ── A ter. Y a-t-il un dessous ici ? (masseSol.js > releveDessous : fiche, Vérifier le plan, vue 3D) ──
    const h0 = await page.evaluate(async function () {
      const D = window.__db, M = window.KtaMasseSol, P = D.P, o = {};
      const loin = [{ uid: "rd_db_loin", type: "principal", level: -1, points: [P(40, -20), P(40, 20)] }];
      D.semer({ debouche: true });
      o.galerie = M.releveDessous(D.zone());
      D.semer({ debouche: true }, { dessous: loin });
      o.rien = M.releveDessous(D.zone());
      o.c13 = D.constats("C13");
      o.debouche = !!M.debouche(D.zone());
      // Un tracé jonction ne prouve rien ; une zone du niveau du dessous qui recoupe le contour suffit.
      window.setRoads(window.getRoads().concat([{ uid: "rd_db_j", type: "jonction", fromLevel: 0, toLevel: -1,
        points: [P(-8, 0), P(0, 0)] }]));
      o.jonction = M.releveDessous(D.zone());
      window.setZones(window.getZones().concat([{ uid: "zn_db_eau", type: "eau", level: -1,
        points: D.rect(7, -1, 12, 1) }]));
      o.zone = M.releveDessous(D.zone());
      o.sansCase = M.releveDessous({ type: "masse-sol", comble: -0.5, level: 0, points: D.rect(-6, -2, 8, 2) });
      D.semer({ debouche: true }, { dessous: loin,
        structures: [{ uid: "st_db_r", type: "pilier-1", level: -1, points: D.carre(0, 0, 0.5) }] });
      o.structure = M.releveDessous(D.zone());
      D.semer({ debouche: true }, { dessous: loin });
      D.cadrer();
      await D.pause(400);
      return o;
    });
    verifier(h0.galerie === true && h0.rien === false && h0.debouche && h0.jonction === false && h0.zone === true &&
      h0.structure === true && h0.sansCase === null,
      "dessous relevé : vrai sur une galerie du −1, faux sans rien (un tracé jonction ne compte pas), vrai avec une " +
      "zone ou un pilier du −1 sous le contour, sans objet hors débouché", h0);
    verifier(h0.c13.length === 1 && h0.c13[0].motif === "borgne" && h0.c13[0].gravite === "revoir",
      "Vérifier le plan : C13 « rien de relevé sous le contour, puits borgne » à la place du raccord", h0.c13);
    verifier(await ouvrirFiche(page, "zn_db"), "fiche du débouché sans rien dessous ouverte");
    await page.waitForTimeout(400);
    const h1 = await page.evaluate(function () {
      const racine = document.querySelector(".leaflet-popup-content");
      const etats = Array.from(racine.querySelectorAll(".kta-note-popup-debouche-etat")).map(function (e) {
        return { t: e.textContent, alerte: e.classList.contains("kta-note-popup-debouche-alerte"),
          borgne: e.getAttribute("data-kta-borgne") === "1" };
      });
      const cb = racine.querySelector(".kta-note-popup-debouche-cb");
      const metres = racine.querySelector(".kta-note-popup-comble-metres");
      const r = { etats: etats, coche: !!cb && cb.checked, metres: metres ? metres.textContent : "" };
      return r;
    });
    verifier(h1.coche && h1.etats.length >= 1 && h1.etats[0].borgne && h1.etats[0].alerte && /-1/.test(h1.etats[0].t) &&
      /borgne/.test(h1.etats[0].t) && !/rejoint/i.test(h1.metres),
      "fiche : case toujours proposée et cochée, avertissement « rien de relevé au niveau −1… puits borgne »", h1);
    await capture(page, "a5-fiche-puits-borgne");
    await page.evaluate(function () { window.map.closePopup(); });
    for (const rendu of ["structures", "mixte"]) {
      const h2 = await page.evaluate(async function (rendu) {
        const D = window.__db, K = window.KtaVue3D, o = {};
        D.semer({ debouche: true, rampes: undefined },
          { dessous: [{ uid: "rd_db_loin", type: "principal", level: -1, points: [D.P(40, -20), D.P(40, 20)] }] });
        await D.ouvrir3d(rendu, -9, 0, 90);
        const e = K.etat();
        o.masse = e.debouches.masses[0]; o.pans = e.debouches.pans;
        o.fond = D.rayon(2, 0.5, 1, [0, -1, 0]);
        await D.marcher(0.25, 20);
        await D.pause(900);
        o.dedans = D.lire();
        K.tourner(180);
        await D.marcher(0.25, 30);
        await D.pause(900);
        o.sorti = D.lire();
        await K.fermer();
        return o;
      }, rendu);
      verifier(h2.masse && h2.masse.aucun === true && h2.pans.percees === 0 && h2.pans.borgnes > 0 &&
        h2.fond && proche(h2.fond.y, -2.5, 0.1),
        "3D " + rendu + ", rien de relevé dessous : puits borgne, aucune case percée, fond à la part réglée (−2,5 m)",
        [h2.masse, h2.pans, h2.fond]);
      verifier(h2.dedans.n === 0 && proche(h2.dedans.sol, -2.5) && h2.dedans.fr === 0 && h2.sorti.n === 0 &&
        h2.sorti.sol === 0 && h2.sorti.x < -6,
        "3D " + rendu + ", puits borgne : on y tombe sans changer de niveau et on en ressort à pied (jamais enfermé)",
        [h2.dedans, h2.sorti]);
    }

    // ── A quater. Aucun dessous : la case n'a aucun effet (plan à un niveau, niveau le plus bas, zone sur plusieurs
    // niveaux) : creux à la part réglée, rien d'autre ──
    const n0 = await page.evaluate(async function () {
      const D = window.__db, M = window.KtaMasseSol, K = window.KtaVue3D, C = window.APP_CONFIG, o = {};
      const releve = async function (zone, niveau, x, z) {
        const r = {};
        D.semer(Object.assign({ debouche: true, rampes: undefined }, zone),
          { structures: [{ uid: "st_db_n", type: "pilier-1", level: niveau, points: D.carre(2, 0, 0.5) }] });
        D.cadrer();
        await D.pause(400);
        const zn = D.zone();
        r.debouche = M.debouche(zn); r.releve = M.releveDessous(zn); r.couches = D.couches();
        r.style = window.ktaStyleOptsZone(zn).debouche; r.c13 = D.constats("C13").map(function (k) { return k.motif; });
        r.fondCarte = M.masseCarte(zn).m.H;
        let html = "";
        window.map.eachLayer(function (l) {
          const c = window.ktaHtmlFiche(l);
          if (typeof c === "string" && c.indexOf('data-kta-uid="zn_db"') >= 0) html = c;
        });
        r.caseFiche = /kta-note-popup-debouche/.test(html);
        await D.ouvrir3d("structures", x, z, 90, niveau);
        const e = K.etat();
        r.niveau = e.niveau; r.debouches = e.debouches.masses.length; r.dessines = e.debouches.dessines;
        r.piliers = e.debouches.piliers; r.plongeants = e.debouches.plongeants; r.fonds = e.masses.fonds;
        r.fond = D.rayon(0, 0.5, 1, [0, -1, 0]);
        await D.marcher(0.25, 20);
        await D.pause(900);
        r.dedans = D.lire();
        await K.fermer();
        return r;
      };
      o.bas = await releve({ level: -1 }, -1, -9, 0);
      o.multi = await releve({ level: 0, niveaux: [-1, 0] }, 0, -9, 0);
      C.multiLevel = false;
      o.unNiveau = { debouche: M.debouche(Object.assign({}, D.zone(), { niveaux: undefined })) };
      C.multiLevel = true;
      window.ktaSetActiveLevel(0);
      return o;
    });
    verifier(n0.bas.debouche === null && n0.bas.releve === null && n0.bas.style === false && !n0.bas.caseFiche &&
      n0.bas.couches.etiquettes.length === 0 && !n0.bas.couches["kta-debouche-fleche"] && proche(n0.bas.fondCarte, -1),
      "niveau le plus bas, `debouche: true` : aucun débouché, ni case dans la fiche, ni marque sur la carte, fond à la " +
      "part réglée (−½ de 2 m)", n0.bas);
    verifier(n0.bas.niveau === -1 && n0.bas.debouches === 0 && n0.bas.dessines === 0 && n0.bas.piliers === 0 &&
      n0.bas.plongeants.length === 0 && proche(n0.bas.fonds[0], -1) && n0.bas.fond && proche(n0.bas.fond.y, -1, 0.1) &&
      n0.bas.dedans.n === -1 && proche(n0.bas.dedans.sol, -1) && n0.bas.dedans.fr === 0,
      "3D, niveau le plus bas : simple creux de 1 m, ni trou, ni pilier prolongé, ni changement de niveau", n0.bas);
    verifier(n0.multi.debouche === null && n0.multi.style === false && !n0.multi.caseFiche &&
      n0.multi.couches.etiquettes.length === 0 && n0.multi.c13.join() === "sansEffet" && n0.multi.debouches === 0 &&
      n0.multi.dessines === 0 && n0.multi.piliers === 0 && proche(n0.multi.fonds[0], -2.5) &&
      n0.multi.dedans.n === 0 && n0.multi.dedans.fr === 0 && n0.unNiveau.debouche === null,
      "zone sur plusieurs niveaux (et plan à un niveau) : débouché ignoré, creux à la part réglée (−2,5 m), « sans " +
      "effet » dans Vérifier le plan", [n0.multi, n0.unNiveau]);
    await page.evaluate(async function () {
      const D = window.__db;
      D.semer({ debouche: true });
      D.cadrer();
      await D.pause(400);
    });

    // ── B. Raccord et itinéraire, C. Vérifier le plan ──
    const b0 = await page.evaluate(async function () {
      const D = window.__db;
      return { iti: await D.itineraire(), c13: D.constats("C13"), c14: D.constats("C14"),
        raccord: !!window.KtaMasseSol.raccordDebouche(D.zone()) };
    });
    verifier(!b0.iti.ok && !b0.raccord, "sans tracé jonction : aucun itinéraire du niveau 0 au −1", b0.iti);
    verifier(b0.c13.length === 1 && b0.c13[0].motif === "sansRaccord" && b0.c13[0].gravite === "revoir" &&
      b0.c14.length === 0,
      "Vérifier le plan : C13 « débouche sans raccord » (à revoir) ; pas de C14 quand les niveaux ne s'entremêlent pas", b0);
    verifier(await ouvrirFiche(page, "zn_db"), "fiche du débouché ouverte");
    await page.waitForTimeout(400);
    const b1 = await page.evaluate(function () {
      const bloc = document.querySelector(".leaflet-popup-content .kta-note-popup-debouche");
      const etats = Array.from(bloc.querySelectorAll(".kta-note-popup-debouche-etat")).map(function (e) {
        return { t: e.textContent, alerte: e.classList.contains("kta-note-popup-debouche-alerte") };
      });
      const metres = document.querySelector(".leaflet-popup-content .kta-note-popup-comble-metres");
      return { etats: etats, bouton: !!bloc.querySelector(".kta-note-popup-debouche-proposer"),
        metres: metres ? metres.textContent : "" };
    });
    verifier(b1.etats.length === 2 && /-1/.test(b1.etats[0].t) && /5/.test(b1.etats[0].t) && b1.etats[1].alerte &&
      b1.bouton && /5/.test(b1.metres),
      "fiche : niveau atteint et profondeur, « aucun tracé jonction » en avertissement, bouton « Proposer un raccord »", b1);
    await capture(page, "b1-fiche-debouche");
    await page.evaluate(function () {
      document.querySelector(".leaflet-popup-content .kta-note-popup-debouche-proposer").click();
    });
    await page.waitForSelector("#kta-confirm-oui", { timeout: 5000 }).catch(function () {});
    const b2 = await page.evaluate(function () {
      return { fenetre: !!document.getElementById("kta-confirm-oui"), apercu: window.__db.couches()["kta-debouche-apercu"] || 0,
        jonctions: window.getRoads().filter(function (r) { return r.type === "jonction"; }).length };
    });
    verifier(b2.fenetre && b2.apercu === 1 && b2.jonctions === 0,
      "raccord proposé : aperçu sur la carte et question, rien d'écrit avant la validation", b2);
    await capture(page, "b2-raccord-propose");
    await page.evaluate(function () { document.getElementById("kta-confirm-non").click(); });
    await page.waitForTimeout(400);
    const b3 = await page.evaluate(function () {
      return { apercu: window.__db.couches()["kta-debouche-apercu"] || 0,
        jonctions: window.getRoads().filter(function (r) { return r.type === "jonction"; }).length };
    });
    verifier(b3.apercu === 0 && b3.jonctions === 0, "raccord refusé : aperçu retiré, aucun tracé créé", b3);
    await page.evaluate(function () { window.ktaProposerRaccordDebouche(window.__db.zone()); });
    await page.waitForSelector("#kta-confirm-oui", { timeout: 5000 }).catch(function () {});
    await page.evaluate(function () { document.getElementById("kta-confirm-oui").click(); });
    await page.waitForTimeout(600);
    const b4 = await page.evaluate(async function () {
      const D = window.__db, M = window.KtaMasseSol;
      const j = window.getRoads().filter(function (r) { return r.type === "jonction"; });
      const r = { n: j.length, de: j[0] && j[0].fromLevel, vers: j[0] && j[0].toLevel, uid: !!(j[0] && j[0].uid),
        maj: !!(j[0] && typeof j[0].updatedAt === "number"), raccord: !!M.raccordDebouche(D.zone()),
        iti: await D.itineraire(), c13: D.constats("C13"), pente: j[0] ? window.KtaGalerie.pente(j[0], 0) : "?" };
      return r;
    });
    verifier(b4.n === 1 && b4.de === 0 && b4.vers === -1 && b4.uid && b4.maj && b4.raccord,
      "raccord validé : un tracé jonction 0 → −1 en session (uid, date), reconnu comme raccord du débouché", b4);
    verifier(b4.iti.ok && b4.iti.niveaux.join() === "0,-1", "avec le raccord : l'itinéraire passe du niveau 0 au −1", b4.iti);
    verifier(b4.c13.length === 0 && b4.pente === null,
      "Vérifier le plan : plus de C13 ; le raccord n'est pas une galerie inclinée de la 3D (la masse porte la descente)", b4);
    verifier(await ouvrirFiche(page, "zn_db"), "fiche du débouché rouverte");
    await page.waitForTimeout(400);
    const b5 = await page.evaluate(function () {
      const bloc = document.querySelector(".leaflet-popup-content .kta-note-popup-debouche");
      const r = { alerte: !!bloc.querySelector(".kta-note-popup-debouche-alerte"),
        bouton: !!bloc.querySelector(".kta-note-popup-debouche-proposer") };
      window.map.closePopup();
      return r;
    });
    verifier(!b5.alerte && !b5.bouton, "fiche : raccord présent, plus d'avertissement ni de bouton", b5);
    const b6 = await page.evaluate(async function () {
      const D = window.__db;
      window.HistoryManager.undo();
      await D.pause(300);
      const r = { jonctions: window.getRoads().filter(function (q) { return q.type === "jonction"; }).length,
        iti: (await D.itineraire()).ok };
      window.HistoryManager.redo();
      await D.pause(300);
      r.refait = window.getRoads().filter(function (q) { return q.type === "jonction"; }).length;
      return r;
    });
    verifier(b6.jonctions === 0 && b6.iti === false && b6.refait === 1,
      "⏪ retire le raccord (l'itinéraire ne passe plus), ⏩ le remet", b6);

    // ── D. Vue 3D : descente, bascule, remontée, ouverture vue d'en bas ──
    for (const rendu of ["structures", "mixte", "galerie"]) {
      const d = await page.evaluate(async function (rendu) {
        const D = window.__db, K = window.KtaVue3D, o = {};
        D.semer({ debouche: true });
        await D.ouvrir3d(rendu, -12, 0, 90);
        const e = K.etat();
        o.rendu = e.rendu; o.debouches = e.debouches; o.fonds = e.masses.fonds; o.bornes = e.masses.bornes;
        o.voisin = (e.voisins.niveaux[0] || {}).dy;
        // Vu d'en haut : dans le contour, le regard descend sous le sol du niveau, jusqu'au sol du dessous au fond.
        o.hautRampe = D.rayon(-5, 1.5, 1, [0, -1, 0]); o.hautFond = D.rayon(6, 0.5, 1, [0, -1, 0]);
        o.hautHors = D.rayon(-8, 0.6, 1, [0, -1, 0]);
        o.descente = await D.marcher(0.25, 110);
        o.plateau = D.lire();
        await D.pause(300);
        o.pansBas = K.etat().debouches;
        // Vu d'en bas : plafond ouvert sur le contour, intact dans la galerie à côté.
        o.basDedans = D.rayon(6, 0, 1, [0, 1, 0]); o.basHors = D.rayon(6, 10, 1, [0, 1, 0]);
        K.placer(D.P(6, 0).x, D.P(6, 0).y, 0);
        o.versNord = await D.marcher(0.25, 24);
        o.nord = D.lire();
        K.placer(D.P(6, -6).x, D.P(6, -6).y, 180);
        await D.marcher(0.25, 24);
        o.revenu = D.lire();
        K.tourner(90);
        o.montee = await D.marcher(0.25, 110);
        o.sommet = D.lire();
        return o;
      }, rendu);
      const t = "3D " + rendu + " : ";
      verifier(d.rendu === rendu && d.debouches.masses.length === 1 && proche(d.debouches.masses[0].D, 5) &&
        proche(d.debouches.masses[0].roche, 3) && d.debouches.masses[0].decale === 0 && proche(d.fonds[0], -5) &&
        d.bornes[0] === false && d.debouches.dessines >= 1 && d.debouches.pans.roche > 0,
        t + "débouché dessiné, fond à −5 m (sol du −1, sans borne), 3 m de roche jusqu'à son plafond", d.debouches);
      verifier(d.hautRampe && d.hautRampe.y < -0.1 && d.hautFond && proche(d.hautFond.y, -5, 0.1) &&
        d.hautHors && d.hautHors.y > -0.05,
        t + "vu d'en haut : sol du niveau troué sur le contour, fond au sol du niveau du dessous, sol intact à côté",
        [d.hautRampe, d.hautFond, d.hautHors]);
      verifier(d.plateau.n === -1 && d.plateau.fr === 1 && d.plateau.sol === 0 && d.plateau.x > 4 &&
        d.plateau.chutes === 0 && proche(d.plateau.cam, 1.6),
        t + "descente à pied par la pente jusqu'au sol du niveau −1 (scène passée au −1, aucune chute)", d.plateau);
      verifier(d.descente.saut < 0.3, t + "caméra continue à la bascule de niveau (aucun saut de hauteur)", d.descente);
      verifier(d.pansBas.masses.length === 1 && proche(d.pansBas.masses[0].decale, 5) && d.pansBas.masses[0].autre === 0,
        t + "au niveau −1, le débouché est emprunté (décalé du dénivelé) et dessiné par lui", d.pansBas.masses);
      verifier((!d.basDedans || d.basDedans.y > 4.9) && d.basHors && proche(d.basHors.y, 2, 0.05),
        t + "vu d'en bas : plafond ouvert sur le contour, plafond à 2 m dans la galerie à côté", [d.basDedans, d.basHors]);
      if (rendu === "galerie") {
        verifier(d.descente.refus > 0 && d.plateau.x < 8 && d.pansBas.pans.borgnes > 0 && d.pansBas.pans.marches > 0 &&
          d.pansBas.pans.percees > 0,
          t + "au fond, la règle du pas est celle du −1 (paroi de sa galerie) ; le trou ne perce qu'au-dessus de son " +
          "vide (cases borgnes au-dessus de sa roche, marches de roche entre les deux)", d.pansBas.pans);
      } else {
        verifier(d.pansBas.pans.borgnes === 0 && d.pansBas.pans.percees > 0 && d.pansBas.masses[0].tout === true,
          t + "vide partout au niveau du dessous (hors de ses structures) : tout le contour perce", d.pansBas.pans);
      }
      verifier(d.versNord.refus === 0 && proche(d.nord.z, -6, 0.1) && d.nord.n === -1,
        t + "on sort du débouché dans la galerie du −1", d.nord);
      verifier(d.sommet.n === 0 && d.sommet.fr === 2 && d.sommet.sol === 0 && d.sommet.x < -6.5 && d.montee.saut < 0.3,
        t + "remontée à pied : scène revenue au niveau 0, sortie dans sa galerie", [d.sommet, d.montee]);
      if (rendu === "mixte" && CAPTURES) {
        await page.evaluate(async function () {
          const D = window.__db, K = window.KtaVue3D;
          K.placer(D.P(-9, 0).x, D.P(-9, 0).y, 90);
          await D.pause(900);
        });
        await capture(page, "d1-3d-haut-de-la-pente");
        await page.evaluate(async function () {
          const D = window.__db, K = window.KtaVue3D;
          K.placer(D.P(-6.2, 0).x, D.P(-6.2, 0).y, 90);
          await D.marcher(0.25, 60);
          await D.pause(900);
        });
        await capture(page, "d2-3d-dans-la-pente");
        await page.evaluate(async function () {
          const D = window.__db, K = window.KtaVue3D;
          await D.marcher(0.25, 60);
          K.placer(D.P(6, 6).x, D.P(6, 6).y, 0);
          await D.pause(900);
        });
        await capture(page, "d3-3d-vu-du-dessous");
      }
    }
    // Trou sans pente (le plancher percé), zone large qui couvre un pilier du niveau 0 et un pilier du −1 ; un
    // autre pilier du niveau 0 hors du contour. Rendu structures : vide partout, tout le contour perce.
    const t1 = await page.evaluate(async function () {
      const D = window.__db, K = window.KtaVue3D, o = {};
      if (K.etat().ouvert !== false) await K.fermer();
      D.semer({ debouche: true, rampes: undefined, points: D.rect(-6, -6, 8, 6) }, { structures: [
        { uid: "st_db_h", type: "pilier-1", level: 0, points: D.carre(0, -4, 1) },
        { uid: "st_db_b", type: "pilier-1", level: -1, points: D.carre(3, 4, 1) },
        { uid: "st_db_x", type: "pilier-1", level: 0, points: D.carre(-10, 4, 1) }] });
      await D.ouvrir3d("structures", -9, 0, 90);
      const e0 = K.etat();
      o.haut = { piliers: e0.debouches.piliers, plongeants: e0.debouches.plongeants, masse: e0.debouches.masses[0] };
      // Vu du niveau 0 : son pilier descend jusqu'au sol du −1 (face à 2 m, à −3 puis −4,8 m) ; celui du −1 monte
      // jusqu'à son plafond (face à 1,5 m, à +2 puis +4,8 m).
      o.hautPilier = [D.rayon(-3, -4, -3, [1, 0, 0]), D.rayon(-3, -4, -4.8, [1, 0, 0])];
      o.hautMonte = [D.rayon(0.5, 4, 2, [1, 0, 0]), D.rayon(0.5, 4, 4.8, [1, 0, 0])];
      await D.marcher(0.25, 16);
      await D.pause(1200);
      o.tombe = D.lire();
      const e1 = K.etat(), p0 = { x: e1.pos.x, y: e1.pos.y };
      o.bas = { piliers: e1.debouches.piliers, plongeants: e1.debouches.plongeants, masse: e1.debouches.masses[0],
        voisin: (e1.voisins.niveaux[0] || {}).dy };
      // Quatre directions depuis le point de chute : 3 m chacune, sans refus.
      o.dirs = {};
      for (const cap of [0, 90, 180, 270]) {
        K.placer(p0.x, p0.y, cap);
        await D.pause(100);
        const a = D.lire(), m = await D.marcher(0.25, 12), b = D.lire();
        o.dirs[cap] = { refus: m.refus, d: +Math.hypot(b.x - a.x, b.z - a.z).toFixed(2), n: b.n, sol: b.sol };
      }
      // Vu du −1 : le pilier du niveau 0 est de la roche du sol (0) au plafond du niveau 0 (10 m), dessiné par le
      // niveau actif ; le pilier du −1 monte aussi jusque-là.
      o.basPilier = [1, 3.5, 8, 9.8].map(function (y) { return D.rayon(-3, -4, y, [1, 0, 0]); });
      o.basMonte = [1, 3.5, 8, 9.8].map(function (y) { return D.rayon(0.5, 4, y, [1, 0, 0]); });
      // Collision au −1 : le pilier du niveau 0 pris dans le trou arrête le pas ; celui hors du contour, non.
      K.placer(D.P(-4, -4).x, D.P(-4, -4).y, 90);
      await D.pause(100);
      o.bute = await D.marcher(0.25, 20);
      o.buteA = D.lire();
      K.placer(D.P(-13, 4).x, D.P(-13, 4).y, 90);
      await D.pause(100);
      o.passe = await D.marcher(0.25, 20);
      o.passeA = D.lire();
      K.placer(D.P(-2, 0).x, D.P(-2, 0).y, 60);
      await D.pause(900);
      return o;
    });
    await capture(page, "t1-trou-vu-du-dessous");
    const face = function (l, dist) { return l.every(function (r) { return r && proche(r.dist, dist, 0.06); }); };
    verifier(t1.haut.masse && t1.haut.masse.tout === true && t1.haut.piliers >= 1 && face(t1.hautPilier, 2),
      "trou, vu du niveau 0 : son pilier pris dans le contour descend en roche jusqu'au sol du −1", [t1.haut, t1.hautPilier]);
    verifier(face(t1.hautMonte, 1.5) && t1.hautMonte.every(function (r) { return r.voisin === -1; }),
      "trou, vu du niveau 0 : le pilier du −1 sous le trou monte jusqu'au plafond du niveau 0", t1.hautMonte);
    verifier(t1.tombe.chutes === 1 && t1.tombe.n === -1 && t1.tombe.sol === 0 && proche(t1.tombe.cam, 1.6) &&
      t1.tombe.fr === 1,
      "trou sans pente : on y tombe, caméra à hauteur d'yeux sur le sol du −1, scène passée au −1", t1.tombe);
    verifier([0, 90, 180, 270].every(function (c) {
      const q = t1.dirs[c];
      return q.refus === 0 && proche(q.d, 3, 0.05) && q.n === -1 && q.sol === 0;
    }), "au −1 après la chute : marche libre dans les quatre directions (3 m chacune, aucun refus)", t1.dirs);
    verifier(t1.bas.plongeants.join() === "0" && t1.bas.piliers >= 2 && face(t1.basPilier, 2) &&
      t1.basPilier.every(function (r) { return r.voisin === null; }),
      "vu du −1 : le pilier du niveau 0 est de la roche de notre sol à son plafond (0 → 10 m), dessiné par le −1",
      [t1.bas, t1.basPilier]);
    verifier(face(t1.basMonte, 1.5),
      "vu du −1 : son pilier sous le trou monte jusqu'au plafond du niveau 0 (10 m)", t1.basMonte);
    verifier(t1.bute.refus > 0 && t1.buteA.x < -1 && t1.buteA.x > -2 && t1.passe.refus === 0 && t1.passeA.x > -9,
      "au −1 : on bute contre le pilier du niveau 0 pris dans le trou ; celui hors du contour ne gêne pas",
      [t1.bute, t1.buteA, t1.passe, t1.passeA]);
    await page.evaluate(async function () {
      const D = window.__db, K = window.KtaVue3D;
      await D.ouvrir3d("structures", -9, 0, 90);
      K.placer(D.P(-7.5, 0).x, D.P(-7.5, 0).y, 80);
      await D.pause(900);
    });
    await capture(page, "t2-trou-vu-du-dessus");

    // Petit trou (2 × 2 m) dans la galerie du niveau 0, au-dessus de celle du −1 : après la chute, SANS bouger, la
    // scène est au −1 ; on en sort ensuite sans refus.
    for (const rendu of ["structures", "mixte", "galerie"]) {
      const t0 = await page.evaluate(async function (rendu) {
        const D = window.__db, K = window.KtaVue3D, o = {};
        if (K.etat().ouvert !== false) await K.fermer();
        D.semer({ debouche: true, rampes: undefined, points: D.rect(2, -1, 4, 1) }, { est: 6 });
        await D.ouvrir3d(rendu, -3, 0, 90);
        o.pas = await D.jusquaChute(0.25, 40);
        await D.pause(1500);
        o.immobile = D.lire();
        o.sortie = await D.marcher(0.25, 10);
        o.apres = D.lire();
        return o;
      }, rendu);
      verifier(t0.immobile.chutes === 1 && t0.immobile.n === -1 && t0.immobile.sol === 0 && proche(t0.immobile.cam, 1.6) &&
        t0.immobile.x > 1.9 && t0.immobile.x < 4,
        "petit trou en " + rendu + " : après la chute, sans bouger, on est au sol du −1 (scène passée au −1)", t0.immobile);
      verifier(t0.sortie.refus === 0 && t0.apres.x > 4.2 && t0.apres.n === -1 && t0.apres.sol === 0,
        "petit trou en " + rendu + " : le premier pas sort du contour sans refus", [t0.sortie, t0.apres]);
    }

    // Même trou en galerie, la galerie du −1 commençant à x = −2 : à l'ouest le trou est au-dessus de sa roche (fond
    // borgne), à l'est il perce. On tombe deux fois, puis on marche dans le réseau du −1.
    for (const rendu of ["galerie"]) {
      const t2 = await page.evaluate(async function (rendu) {
        const D = window.__db, K = window.KtaVue3D, o = {};
        if (K.etat().ouvert !== false) await K.fermer();
        D.semer({ debouche: true, rampes: undefined, points: D.rect(-6, -6, 8, 6) }, { ouest: -2 });
        await D.ouvrir3d(rendu, -9, 0, 90);
        o.pans = K.etat().debouches.pans;
        o.fondBorgne = D.rayon(-4, 0, 1, [0, -1, 0]); o.fondPerce = D.rayon(3, 0, 1, [0, -1, 0]);
        await D.marcher(0.25, 16);
        await D.pause(1200);
        o.borgne = D.lire();
        await D.marcher(0.25, 16);
        await D.pause(1200);
        o.perce = D.lire();
        // Jamais enfermé : jusqu'à la galerie nord-sud du −1, puis loin vers le nord.
        await D.marcher(0.25, 60);
        K.placer(D.P(6, 0).x, D.P(6, 0).y, 0);
        o.nord = await D.marcher(0.25, 40);
        o.loin = D.lire();
        o.plafondOuvert = D.rayon(3, 0, 1, [0, 1, 0]); o.plafondRoche = D.rayon(6, -12, 1, [0, 1, 0]);
        K.placer(D.P(4, 0).x, D.P(4, 0).y, 270);
        await D.pause(900);
        return o;
      }, rendu);
      const t = "trou en " + rendu + " : ";
      verifier(t2.pans.borgnes > 0 && t2.pans.percees > 0 && t2.pans.marches > 0 && t2.fondBorgne &&
        proche(t2.fondBorgne.y, -2.5, 0.1) && t2.fondPerce && proche(t2.fondPerce.y, -5, 0.1),
        t + "au-dessus de la roche du −1 le fond est borgne (−2,5 m), au-dessus de sa galerie il perce (−5 m)",
        [t2.pans, t2.fondBorgne, t2.fondPerce]);
      verifier(t2.borgne.n === 0 && proche(t2.borgne.sol, -2.5) && t2.borgne.chutes === 1 && t2.perce.n === -1 &&
        t2.perce.sol === 0 && t2.perce.chutes === 2 && proche(t2.perce.cam, 1.6),
        t + "chute sur le fond borgne (niveau 0), puis dans la partie percée jusqu'au sol du −1", [t2.borgne, t2.perce]);
      verifier(t2.nord.refus === 0 && t2.loin.n === -1 && proche(t2.loin.z, -10, 0.1) && t2.loin.sol === 0,
        t + "jamais enfermé : on marche dans le réseau du −1 (10 m vers le nord sans refus)", [t2.nord, t2.loin]);
      verifier((!t2.plafondOuvert || t2.plafondOuvert.y > 4.9) && t2.plafondRoche && proche(t2.plafondRoche.y, 2, 0.05),
        t + "vu du −1 : plafond ouvert sous la partie percée, intact ailleurs", [t2.plafondOuvert, t2.plafondRoche]);
    }
    // Mixte, tube étroit du −1 sous un trou large, piliers autour (sol et plafond du −1 dessinés sur tout le plan) :
    // tout le contour perce — aucune case borgne, donc aucune dalle ni marche suspendue sous le plafond du niveau 0.
    // Piliers du niveau 0 : dans le trou (centre dedans), à cheval sur son bord est, centré dehors mais qui mord au
    // sud, hors du contour.
    for (const rendu of ["mixte", "structures"]) {
      const t3 = await page.evaluate(async function (rendu) {
        const D = window.__db, K = window.KtaVue3D, o = {};
        if (K.etat().ouvert !== false) await K.fermer();
        D.semer({ debouche: true, rampes: undefined, points: D.rect(-6, -6, 8, 6) }, {
          dessous: [{ uid: "rd_db_etroit", type: "principal", level: -1, points: [D.P(1, -20), D.P(1, 20)] }],
          structures: [
            { uid: "st_db_b1", type: "pilier-1", level: -1, points: D.carre(-3, 0, 0.8) },
            { uid: "st_db_h1", type: "pilier-1", level: 0, points: D.carre(-3, -4, 0.8) },
            { uid: "st_db_h2", type: "pilier-1", level: 0, points: D.carre(8.3, 0, 1) },
            { uid: "st_db_h3", type: "pilier-1", level: 0, points: D.rect(3, 5.5, 6, 9) },
            { uid: "st_db_h4", type: "pilier-1", level: 0, points: D.carre(-12, 6, 1) }] });
        // Vu du niveau 0 : le pilier à cheval descend sous son sol jusqu'au sol du −1.
        await D.ouvrir3d(rendu, -9, 0, 90);
        o.hautCheval = [-1, -3, -4.8].map(function (y) { return D.rayon(5, 0, y, [1, 0, 0]); });
        await D.ouvrir3d(rendu, 5, 0, 90, -1);
        const e = K.etat();
        o.masse = e.debouches.masses[0]; o.pans = e.debouches.pans; o.plongeants = e.debouches.plongeants;
        // Vu du −1 : regard vers le haut depuis le sol, sur une grille du contour (hors piliers) : rien sous le
        // plafond du niveau 0 (10 m au-dessus du sol du −1).
        o.ciel = [];
        for (let x = -5.5; x <= 7; x += 1.25) {
          for (let z = -1.75; z <= 5; z += 1.25) {
            if (Math.abs(x + 3) < 1.2 && Math.abs(z) < 1.2) continue;
            if (x > 2.6 && z > 5) continue;
            const r = D.rayon(x, z, 0.1, [0, 1, 0]);
            if (r && r.y < 9.9) o.ciel.push({ x: x, z: z, y: r.y, mat: r.mat });
          }
        }
        // Roche pleine du sol du −1 au plafond du niveau 0 : à cheval (face à x = 7,3), centré dehors (face à
        // z = 5,5), dans le trou ; le pilier hors du contour n'existe pas au −1.
        const hs = [0.5, 1.5, 4, 8, 9.8];
        o.cheval = hs.map(function (y) { return D.rayon(5, 0, y, [1, 0, 0]); });
        o.mord = hs.map(function (y) { return D.rayon(4.5, 3, y, [0, 0, 1]); });
        o.hors = [0.5, 1.5].map(function (y) { return D.rayon(-12, 3, y, [0, 0, 1]); });
        // Collision au −1 : on bute contre le pilier à cheval, dedans comme sur sa partie hors du contour (place
        // posée : à l'ouverture, le mixte ramène dans le tube du −1).
        K.placer(D.P(5, 0).x, D.P(5, 0).y, 90);
        await D.pause(100);
        o.bute = await D.marcher(0.25, 20);
        o.buteA = D.lire();
        K.placer(D.P(11.5, 0.5).x, D.P(11.5, 0.5).y, 270);
        await D.pause(100);
        o.buteDehors = await D.marcher(0.25, 20);
        o.buteDehorsA = D.lire();
        K.placer(D.P(4, -3).x, D.P(4, -3).y, 250);
        await D.pause(900);
        return o;
      }, rendu);
      const t = "trou large en " + rendu + " : ";
      const face = function (l, dist) { return l.every(function (r) { return r && proche(r.dist, dist, 0.06); }); };
      verifier(t3.masse && t3.masse.tout === true && t3.pans.borgnes === 0 && t3.pans.marches === 0 &&
        t3.pans.percees > 0 && t3.ciel.length === 0,
        t + "tout le contour perce (aucune case borgne ni marche) ; vu du −1, rien sous le plafond du niveau 0 dans " +
        "le trou (aucune dalle suspendue)", [t3.masse, t3.pans, t3.ciel.slice(0, 4)]);
      verifier(face(t3.cheval, 2.3) && face(t3.mord, 2.5) && face(t3.hautCheval, 2.3) &&
        t3.hors.every(function (r) { return !r || r.dist > 5; }),
        t + "pilier du niveau 0 à cheval sur le bord, et pilier centré dehors qui mord dans le trou : roche pleine du " +
        "sol du −1 au plafond du niveau 0 (aucun pilier suspendu) ; le pilier hors du contour ne descend pas",
        [t3.cheval, t3.mord, t3.hautCheval, t3.hors]);
      verifier(t3.bute.refus > 0 && t3.buteA.x < 7.3 && t3.buteA.x > 6 && t3.buteDehors.refus > 0 &&
        t3.buteDehorsA.x > 9.3 && t3.buteDehorsA.x < 10.6,
        t + "au −1, le pilier à cheval arrête le pas des deux côtés (dans le trou et hors du contour)",
        [t3.bute, t3.buteA, t3.buteDehors, t3.buteDehorsA]);
      if (rendu === "mixte") await capture(page, "t3-trou-mixte-vu-du-dessous");
    }

    // ── D bis. Niveau du dessous relevé en STRUCTURES SEULES (aucun tracé au −1) : piliers et front en session,
    // puis embarqués dans un calque du plan. Fiche « Rejoint », pas de C13 borgne, le trou perce dans les trois
    // rendus, piliers pleins ; contour au-dessus du vide entre les piliers : relevé aussi ; loin de tout : borgne. ──
    for (const source of ["session", "calque"]) {
      if (source === "calque") {
        calque = { points: [], structures: await page.evaluate(function () { return window.__db.piliersBas(); }) };
        await page.evaluate(async function () {
          const D = window.__db;
          if (window.KtaVue3D.etat().ouvert !== false) await window.KtaVue3D.fermer();
          window.getAllEmbeddedStructures = window.__dbStructuresCalque;
          window.__dbCalque = L.layerGroup().addTo(window.map);
          window.ajouterPointsDepuisJSON("/__checkup/calque-debouche.json", window.__dbCalque);
          for (let i = 0; i < 40 && window.getAllEmbeddedStructures().length < 4; i++) await D.pause(100);
        });
      }
      const u0 = await page.evaluate(async function (a) {
        const D = window.__db, M = window.KtaMasseSol, K = window.KtaVue3D, o = {};
        if (K.etat().ouvert !== false) await K.fermer();
        const st = a.source === "session" ? D.piliersBas() : [];
        const semer = function (points) {
          D.semer({ debouche: true, rampes: undefined, points: points }, { dessous: [], structures: st });
        };
        // Loin de toute structure du −1 (plus de 10 m) : rien de relevé ; au-dessus du vide entre les piliers ;
        // puis au-dessus de plusieurs piliers.
        semer(D.rect(-6, 30, 8, 34));
        o.loin = { releve: M.releveDessous(D.zone()), c13: D.constats("C13").map(function (k) { return k.motif; }) };
        semer(D.rect(0, -2, 3, 2));
        o.entre = { releve: M.releveDessous(D.zone()), c13: D.constats("C13").map(function (k) { return k.motif; }) };
        semer(D.rect(-6, -6, 8, 6));
        o.embarquees = window.getAllEmbeddedStructures().length; o.session = window.getStructures().length;
        o.traces = window.getRoads().filter(function (r) { return r.level === -1; }).length;
        o.pieces = window.KtaGalerie.modele(-1).pieces.length;
        o.releve = M.releveDessous(D.zone());
        o.c13 = D.constats("C13").map(function (k) { return k.motif; });
        D.cadrer();
        await D.pause(400);
        return o;
      }, { source: source });
      const s = "−1 en structures seules (" + source + ") : ";
      verifier(u0.traces === 0 && u0.pieces === 0 && (source === "session" ? u0.session === 4 && u0.embarquees === 0
        : u0.embarquees === 4 && u0.session === 0),
        s + "aucun tracé au −1 (modèle de galerie vide), 4 structures " +
        (source === "session" ? "en session" : "embarquées dans un calque du plan"), u0);
      verifier(u0.releve === true && u0.c13.join() === "sansRaccord" && u0.entre.releve === true &&
        u0.entre.c13.join() === "sansRaccord" && u0.loin.releve === false && u0.loin.c13.join() === "borgne",
        s + "dessous relevé sous le contour (piliers dessous, ou vide entre eux) : pas de C13 borgne, seulement le " +
        "raccord de l'itinéraire ; contour loin de tout : puits borgne", u0);
      verifier(await ouvrirFiche(page, "zn_db"), s + "fiche du débouché ouverte");
      await page.waitForTimeout(400);
      const u1 = await page.evaluate(function () {
        const racine = document.querySelector(".leaflet-popup-content");
        const r = { etats: Array.from(racine.querySelectorAll(".kta-note-popup-debouche-etat")).map(function (e) {
          return { t: e.textContent, borgne: e.getAttribute("data-kta-borgne") === "1" };
        }), metres: racine.querySelector(".kta-note-popup-comble-metres").textContent };
        window.map.closePopup();
        return r;
      });
      verifier(u1.etats.length >= 1 && !u1.etats[0].borgne && /rejoint/i.test(u1.etats[0].t) &&
        !u1.etats.some(function (e) { return /borgne/.test(e.t); }),
        s + "fiche « Rejoint le niveau −1 », sans avertissement de puits borgne", u1);
      if (source === "session") await capture(page, "u1-fiche-structures-seules");
      for (const rendu of ["structures", "mixte", "galerie"]) {
        const u2 = await page.evaluate(async function (rendu) {
          const D = window.__db, K = window.KtaVue3D, o = {};
          await D.ouvrir3d(rendu, -9, 0, 90);
          const e = K.etat();
          o.masse = e.debouches.masses[0]; o.pans = e.debouches.pans;
          await D.marcher(0.25, 16);
          await D.pause(1200);
          o.tombe = D.lire();
          // Vers l'est : le pilier du −1 (face à x = −3,8) arrête le pas ; il monte jusqu'au plafond du niveau 0.
          o.est = await D.marcher(0.25, 24);
          o.estA = D.lire();
          o.pilier = [1, 4, 8, 9.8].map(function (y) { return D.rayon(-4.5, 0, y, [1, 0, 0]); });
          // Entre les piliers : marche libre (3 m vers le sud, puis 3 m vers l'est).
          K.placer(D.P(1, -3).x, D.P(1, -3).y, 180);
          await D.pause(100);
          o.sud = await D.marcher(0.25, 12);
          K.tourner(-90);
          o.libre = await D.marcher(0.25, 12);
          o.libreA = D.lire();
          K.placer(D.P(-5, -4).x, D.P(-5, -4).y, 110);
          await D.pause(900);
          return o;
        }, rendu);
        const t = s + rendu + " : ";
        verifier(u2.masse && u2.masse.aucun === false && u2.masse.tout === true && u2.pans.borgnes === 0 &&
          u2.pans.percees > 0,
          t + "le trou perce sur tout le contour (aucune case borgne)", [u2.masse, u2.pans]);
        verifier(u2.tombe.chutes === 1 && u2.tombe.n === -1 && u2.tombe.sol === 0 && proche(u2.tombe.cam, 1.6),
          t + "on tombe jusqu'au sol du −1 (scène passée au −1)", u2.tombe);
        if (rendu === "galerie") {
          verifier(u2.est.refus === 0 && u2.sud.refus === 0 && u2.libre.refus === 0,
            t + "aucune structure dans ce rendu : marche libre au −1 (jamais enfermé)", [u2.est, u2.estA, u2.libreA]);
        } else {
          verifier(u2.est.refus > 0 && u2.estA.x < -3.8 && u2.estA.x > -5 && u2.estA.n === -1 &&
            u2.pilier.every(function (r) { return r && proche(r.dist, 0.7, 0.06); }),
            t + "le pilier du −1 sous le trou reste plein : il arrête le pas et monte jusqu'au plafond du niveau 0",
            [u2.est, u2.estA, u2.pilier]);
          verifier(u2.sud.refus === 0 && u2.libre.refus === 0 && u2.libreA.n === -1 && u2.libreA.sol === 0,
            t + "entre les piliers, marche libre au −1 (jamais enfermé)", [u2.sud, u2.libre, u2.libreA]);
        }
        if (rendu === "mixte") await capture(page, "u2-structures-seules-" + source + "-vu-du-dessous");
      }
      // Contour loin de tout : puits borgne dans les trois rendus (aucune case percée).
      const u3 = await page.evaluate(async function (a) {
        const D = window.__db, K = window.KtaVue3D, o = {};
        const st = a.source === "session" ? D.piliersBas() : [];
        for (const rendu of ["structures", "mixte", "galerie"]) {
          if (K.etat().ouvert !== false) await K.fermer();
          D.semer({ debouche: true, rampes: undefined, points: D.rect(-6, 30, 8, 34) }, { dessous: [], structures: st });
          await D.ouvrir3d(rendu, -9, 32, 90);
          const e = K.etat();
          o[rendu] = { aucun: e.debouches.masses[0] && e.debouches.masses[0].aucun, percees: e.debouches.pans.percees,
            borgnes: e.debouches.pans.borgnes };
        }
        await K.fermer();
        return o;
      }, { source: source });
      verifier(["structures", "mixte", "galerie"].every(function (r) {
        return u3[r].aucun === true && u3[r].percees === 0 && u3[r].borgnes > 0;
      }), s + "contour loin de tout relevé du −1 : puits borgne dans les trois rendus", u3);
      if (source === "calque") {
        await page.evaluate(function () {
          window.map.removeLayer(window.__dbCalque);
          window._ktaDataStructurePolygons = [];
          window.getAllEmbeddedStructures = function () { return []; };
        });
      }
    }

    // ── D ter. Trou large au-dessus de piliers à bras, d'un front et d'un mur en ligne du niveau 0 (en session,
    // puis embarqués dans un calque du plan, comme un plan livré en ZIP) : vus du −1, aucun ne reste suspendu sous
    // le plafond du niveau 0 ; une ligne ne descend que sur sa partie au-dessus du trou. ──
    const lignesHaut = function () {
      const D = window.__db;
      return [{ uid: "st_db_bras", type: "pilier-bras", level: 0, points: D.carre(-3, -4, 0.5) },
        { uid: "st_db_brasx", type: "pilier-bras", level: 0, points: D.carre(-12, -4, 0.5) },
        { uid: "st_db_front", type: "front-1", level: 0, points: [D.P(-12, 3), D.P(0, 3), D.P(14, 3)] },
        { uid: "st_db_murl", type: "mur-ligne", level: 0, points: [D.P(4, -9), D.P(4, -2)] }];
    };
    for (const source of ["session", "calque"]) {
      if (source === "calque") {
        calque = { points: [], structures: await page.evaluate(lignesHaut) };
        await page.evaluate(async function () {
          const D = window.__db;
          if (window.KtaVue3D.etat().ouvert !== false) await window.KtaVue3D.fermer();
          window.getAllEmbeddedStructures = window.__dbStructuresCalque;
          window.__dbCalque = L.layerGroup().addTo(window.map);
          window.ajouterPointsDepuisJSON("/__checkup/calque-debouche.json", window.__dbCalque);
          for (let i = 0; i < 40 && window.getAllEmbeddedStructures().length < 4; i++) await D.pause(100);
        });
      }
      for (const rendu of ["structures", "mixte"]) {
        const l1 = await page.evaluate(async function (a) {
          const D = window.__db, K = window.KtaVue3D, o = {};
          if (K.etat().ouvert !== false) await K.fermer();
          D.semer({ debouche: true, rampes: undefined, points: D.rect(-6, -6, 8, 6) }, {
            dessous: [{ uid: "rd_db_etroit", type: "principal", level: -1, points: [D.P(1, -20), D.P(1, 20)] }],
            structures: a.source === "session" ? a.haut : [] });
          o.embarquees = window.getAllEmbeddedStructures().length;
          // Vu du niveau 0 : le pilier à bras et le front descendent sous son sol jusqu'au sol du −1.
          await D.ouvrir3d(a.rendu, -9, 0, 90);
          o.hautBras = [-1, -3, -4.8].map(function (y) { return D.rayon(-5, -4, y, [1, 0, 0]); });
          o.hautFront = [-1, -3, -4.8].map(function (y) { return D.rayon(2, 1, y, [0, 0, 1]); });
          await D.ouvrir3d(a.rendu, 5, 0, 90, -1);
          const e = K.etat();
          o.plongeants = e.debouches.plongeants; o.piliers = e.debouches.piliers;
          // Vu du −1, du sol au plafond du niveau 0 (10 m) : pilier à bras (face à x = −3,5), front (z = 3) et mur
          // en ligne (x = 4, visé de x = 2,5 : hors du tube du −1 en mixte) dans le trou, dessinés par le −1.
          const hs = [0.5, 1.5, 4, 8, 9.8];
          o.bras = hs.map(function (y) { return D.rayon(-5, -4, y, [1, 0, 0]); });
          o.front = hs.map(function (y) { return D.rayon(2, 1, y, [0, 0, 1]); });
          o.mur = hs.map(function (y) { return D.rayon(2.5, -4, y, [1, 0, 0]); });
          // Hors du contour : rien au −1 (ni pilier à bras, ni front) ; le front y reste au niveau 0, une seule fois.
          o.horsBras = [0.5, 1.5].map(function (y) { return D.rayon(-14, -4, y, [1, 0, 0]); });
          o.horsFront = [0.5, 1.5].map(function (y) { return D.rayon(11, 1, y, [0, 0, 1]); });
          o.horsFrontHaut = D.rayon(11, 1, 7, [0, 0, 1]);
          // Collision au −1 : le front arrête le pas dans le trou, pas hors du contour.
          K.placer(D.P(5, 0).x, D.P(5, 0).y, 180);
          await D.pause(100);
          o.bute = await D.marcher(0.25, 24);
          o.buteA = D.lire();
          K.placer(D.P(11, 0).x, D.P(11, 0).y, 180);
          await D.pause(100);
          o.passe = await D.marcher(0.25, 24);
          o.passeA = D.lire();
          K.placer(D.P(5, -1).x, D.P(5, -1).y, 250);
          await D.pause(900);
          return o;
        }, { rendu: rendu, source: source, haut: await page.evaluate(lignesHaut) });
        const t = "trou large au-dessus de lignes et de piliers à bras, " + source + ", " + rendu + " : ";
        const pres = function (l, d0, d1) { return l.every(function (r) { return r && r.dist > d0 && r.dist < d1; }); };
        verifier(pres(l1.bras, 1.3, 1.6) && l1.bras.every(function (r) { return r.voisin === null; }) &&
          pres(l1.hautBras, 1.3, 1.6),
          t + "pilier à bras du niveau 0 dans le trou : plein du sol du −1 au plafond du niveau 0, dessiné par le " +
          "−1 (jamais suspendu)", [l1.bras, l1.hautBras, l1.plongeants, l1.piliers]);
        verifier(pres(l1.front, 1.4, 2.05) && pres(l1.mur, 0.9, 1.55) && pres(l1.hautFront, 1.4, 2.05) &&
          l1.front.concat(l1.mur).every(function (r) { return r.voisin === null; }),
          t + "front et mur en ligne du niveau 0 : leur partie au-dessus du trou descend jusqu'au sol du −1",
          [l1.front, l1.mur, l1.hautFront]);
        verifier(l1.horsBras.concat(l1.horsFront).every(function (r) { return !r || r.dist > 5; }) &&
          l1.horsFrontHaut && l1.horsFrontHaut.dist > 1.4 && l1.horsFrontHaut.dist < 2.05 &&
          l1.horsFrontHaut.voisin === 0,
          t + "hors du contour : ni pilier à bras ni front au −1 ; le front reste au niveau 0",
          [l1.horsBras, l1.horsFront, l1.horsFrontHaut]);
        verifier(l1.bute.refus > 0 && l1.buteA.z < 3 && l1.buteA.z > 1.5 && l1.passe.refus === 0 && l1.passeA.z > 5,
          t + "au −1, le front arrête le pas dans le trou, pas hors du contour",
          [l1.bute, l1.buteA, l1.passe, l1.passeA]);
        if (rendu === "structures" && source === "calque") await capture(page, "l1-lignes-vu-du-dessous");
      }
      if (source === "calque") {
        await page.evaluate(function () {
          window.map.removeLayer(window.__dbCalque);
          window._ktaDataStructurePolygons = [];
          window.getAllEmbeddedStructures = function () { return []; };
        });
      }
    }

    // ── D quater. Remonter d'un trou sans pente : invite au bord (boîte 🪜), sans tracé ni POI ──
    for (const rendu of ["structures", "mixte", "galerie"]) {
      const r0 = await page.evaluate(async function (rendu) {
        const D = window.__db, K = window.KtaVue3D, o = {};
        if (K.etat().ouvert !== false) await K.fermer();
        // Un pilier du niveau 0 juste hors du bord ouest, en face de la chute : la place d'arrivée l'évite.
        D.semer({ debouche: true, rampes: undefined, points: D.rect(-6, -6, 8, 6) }, { dessous: [],
          structures: D.piliersBas().concat([{ uid: "st_db_bord", type: "pilier-1", level: 0,
            points: D.rect(-7.6, 1.6, -6.2, 3) }]) });
        await D.ouvrir3d(rendu, -9, 0, 90);
        o.haut = K.etat().passage;
        await D.marcher(0.25, 16);
        await D.pause(1500);
        o.tombe = D.lire();
        const lireBoite = function () {
          const p = K.etat().passage;
          return { visible: p.visible, haut: p.haut, bord: p.bord,
            textes: Array.prototype.map.call(document.querySelectorAll("#kta-vue3d .kta-v3d-niveaux button"),
              function (b) { return b.textContent + " | " + b.title; }) };
        };
        o.auBord = lireBoite();
        // Loin de tout bord (plus de 2 m) : rien.
        K.placer(D.P(2, -2).x, D.P(2, -2).y, 90);
        await D.pause(300);
        o.loin = lireBoite();
        // Bord ouest, en face du pilier du niveau 0 : l'invite revient ; toucher.
        K.placer(D.P(-5.5, 2.3).x, D.P(-5.5, 2.3).y, 270);
        await D.pause(300);
        o.pres = lireBoite();
        const b = document.querySelector("#kta-vue3d .kta-v3d-niveaux button");
        if (b) b.click();
        await D.pause(3500);
        o.remonte = D.lire();
        o.apres = K.etat().passage;
        o.marche = await D.marcher(0.25, 8);
        o.fin = D.lire();
        return o;
      }, rendu);
      const t = "remonter en " + rendu + " : ";
      verifier(!r0.haut.visible && r0.tombe.n === -1 && r0.tombe.sol === 0 && r0.auBord.visible &&
        r0.auBord.haut === 0 && r0.auBord.bord && r0.auBord.textes.length === 1 && /remonter/i.test(r0.auBord.textes[0]),
        t + "au fond du trou, près du bord : la boîte des passages propose de remonter au niveau 0", [r0.tombe, r0.auBord]);
      verifier(!r0.loin.visible && r0.pres.visible && r0.pres.bord,
        t + "loin de tout bord, aucune invite ; elle revient près d'un autre bord", [r0.loin, r0.pres]);
      const dansPilier = r0.remonte.x > -7.6 - 0.2 && r0.remonte.x < -6.2 + 0.2 && r0.remonte.z > 1.6 - 0.2 &&
        r0.remonte.z < 3 + 0.2;
      const dansTrou = r0.remonte.x > -6 && r0.remonte.x < 8 && r0.remonte.z > -6 && r0.remonte.z < 6;
      verifier(r0.remonte.n === 0 && r0.remonte.sol === 0 && proche(r0.remonte.cam, 1.6) && !dansTrou &&
        (rendu === "galerie" || !dansPilier) && !r0.apres.visible,
        t + "toucher : sur le sol du niveau 0, hors du contour" + (rendu === "galerie" ? "" : " et hors du pilier") +
        ", scène passée au niveau 0, invite retirée", [r0.remonte, r0.apres]);
      verifier(r0.marche.refus === 0 && r0.fin.n === 0 && r0.fin.sol === 0,
        t + "libre de marcher au niveau 0 (2 m sans refus)", [r0.marche, r0.fin]);
    }

    // ── D quinquies. POI de passage posé dans le contour : la zone est son raccord ──
    const window_t_raccordDebouche = await page.evaluate(function () {
      return window.I18n.t("poiJonction.fiche.raccordDebouche");
    });
    const q0 = await page.evaluate(async function () {
      const D = window.__db, M = window.KtaMasseSol, J = window.KtaPoiJonction, K = window.KtaVue3D, o = {};
      if (K.etat().ouvert !== false) await K.fermer();
      const poser = function (tag, traces) {
        D.semer({ debouche: true, rampes: undefined, points: D.rect(-6, -6, 8, 6) },
          { dessous: traces ? undefined : [], structures: D.piliersBas() });
        const p = D.P(-4.5, 3);
        window.setEditorPoints([{ id: "pj_db", nom: "Puits du trou", x: p.x, y: p.y, tags: [tag], level: -1 }]);
        if (window.RoadGraph && window.RoadGraph.invalidate) window.RoadGraph.invalidate();
        return window.getEditorPoints()[0];
      };
      const lire = function (p) {
        const r = M.raccordDebouche(D.zone());
        return { niveaux: J.niveaux(p), jonction: J.estJonction(p), champ: p.niveaux === undefined,
          raccord: !!r && r === M.poiRaccord(D.zone()) && r.id === "pj_db",
          c13: D.constats("C13").map(function (k) { return k.motif; }),
          c2: D.constats("C2").map(function (k) { return k.motif + ":" + k.niveaux; }),
          acc: J.accrochesItineraire(p).map(function (a) { return a.level; }), valides: J.accroches(p).length,
          fiche: J.htmlFiche(p) };
      };
      // Puits d'aération : jamais un raccord. Puits à échelons, −1 sans aucun tracé : raccord, sans itinéraire.
      o.aeration = lire(poser("pa", false));
      o.sansTrace = lire(poser("jpe", false));
      o.itiSansTrace = await D.itineraire();
      // Galeries tracées aux deux niveaux : l'itinéraire passe par le POI.
      o.avecTraces = lire(poser("jpe", true));
      o.iti = await D.itineraire();
      window.setEditorPoints([]);
      if (window.RoadGraph && window.RoadGraph.invalidate) window.RoadGraph.invalidate();
      o.itiSansPoi = await D.itineraire();
      poser("jpe", false);
      D.cadrer();
      await D.pause(400);
      return o;
    });
    verifier(q0.aeration.niveaux.join() === "-1" && !q0.aeration.raccord && q0.aeration.c13.join() === "sansRaccord",
      "puits d'aération dans le contour : jamais un raccord (un seul niveau, C13 « sans raccord »)", q0.aeration);
    verifier(q0.sansTrace.niveaux.join() === "-1,0" && q0.sansTrace.jonction && q0.sansTrace.champ &&
      q0.sansTrace.raccord && q0.sansTrace.c13.length === 0 && q0.sansTrace.c2.length === 0 &&
      q0.sansTrace.valides === 0 && q0.sansTrace.acc.join() === "0" &&
      q0.sansTrace.fiche.indexOf(window_t_raccordDebouche) >= 0 && q0.sansTrace.fiche.indexOf("kta-tx-warn") < 0 &&
      (q0.itiSansTrace.ok === false || q0.itiSansTrace.niveaux.indexOf(-1) < 0),
      "puits à échelons dans le contour, −1 sans tracé : relié d'office aux deux niveaux (aucun champ écrit), " +
      "raccord du débouché, ni C13 ni C2, fiche du point « relié » sans alerte ; aucun itinéraire au −1 sans " +
      "galerie tracée", [q0.sansTrace, q0.itiSansTrace]);
    verifier(q0.avecTraces.acc.join() === "0,-1" && q0.iti.ok && q0.iti.niveaux.join() === "0,-1" &&
      q0.itiSansPoi.ok === false,
      "galeries tracées aux deux niveaux : l'itinéraire passe du niveau 0 au −1 par le POI ; sans lui, non",
      [q0.avecTraces, q0.iti, q0.itiSansPoi]);
    verifier(await ouvrirFiche(page, "zn_db"), "fiche du débouché raccordé par un POI ouverte");
    await page.waitForTimeout(400);
    const q1 = await page.evaluate(function () {
      const bloc = document.querySelector(".leaflet-popup-content .kta-note-popup-debouche");
      const r = { etats: Array.from(bloc.querySelectorAll(".kta-note-popup-debouche-etat")).map(function (e) {
        return { t: e.textContent, alerte: e.classList.contains("kta-note-popup-debouche-alerte") };
      }), bouton: !!bloc.querySelector(".kta-note-popup-debouche-proposer") };
      window.map.closePopup();
      return r;
    });
    verifier(q1.etats.length === 2 && !q1.etats[1].alerte && /passage/.test(q1.etats[1].t) &&
      /échelle/.test(q1.etats[1].t) && !q1.bouton,
      "fiche : « le passage posé dans ce contour (échelle) relie les deux niveaux », sans bouton de raccord", q1);
    for (const rendu of ["structures", "mixte", "galerie"]) {
      const q2 = await page.evaluate(async function (rendu) {
        const D = window.__db, K = window.KtaVue3D, o = {};
        // En haut, au bord du trou en face du POI (dans le tube du niveau 0 en rendu galerie) : 🪜 ▼ ; il pose au
        // POI, au fond.
        const zz = rendu === "galerie" ? 0.5 : 3;
        await D.ouvrir3d(rendu, -7.2, zz, 90);
        K.placer(D.P(-7.2, zz).x, D.P(-7.2, zz).y, 90);
        await D.pause(300);
        o.haut = K.etat().passage;
        o.lance = K.changerNiveau("bas");
        await D.pause(3500);
        o.fond = D.lire();
        o.bas = K.etat().passage;
        o.texte = Array.prototype.map.call(document.querySelectorAll("#kta-vue3d .kta-v3d-niveaux button"),
          function (b) { return b.textContent; }).join(" / ");
        o.relance = K.changerNiveau("haut");
        await D.pause(3500);
        o.retour = D.lire();
        o.marche = await D.marcher(0.25, 4);
        await K.fermer();
        return o;
      }, rendu);
      const t = "POI de passage dans le trou, " + rendu + " : ";
      verifier(q2.haut.visible && q2.haut.bas === -1 && q2.lance && q2.fond.n === -1 && q2.fond.sol === 0 &&
        Math.hypot(q2.fond.x + 4.5, q2.fond.z - 3) < 1,
        t + "du bord du trou, le 🪜 descend au POI, sur le sol du −1", [q2.haut, q2.fond]);
      verifier(q2.bas.visible && q2.bas.haut === 0 && !q2.bas.bord && /échelle/.test(q2.texte) && q2.relance &&
        q2.retour.n === 0 && q2.retour.sol === 0 && q2.retour.x < -6 && q2.marche.refus === 0,
        t + "au fond, le 🪜 remonte par lui : sur le sol du niveau 0, hors du contour, libre de marcher",
        [q2.bas, q2.texte, q2.retour, q2.marche]);
    }
    await page.evaluate(function () { window.setEditorPoints([]); });

    // ── E. Plancher : la table des niveaux des réglages du plan ──
    const e0 = await page.evaluate(async function () {
      const D = window.__db, K = window.KtaVue3D, o = {};
      if (K.etat().ouvert !== false) await K.fermer();
      window.ProfondeurNiveaux.ouvrirSaisie();
      await D.pause(300);
      const racine = document.getElementById("kta-prof-table");
      const champ = function (k) { return racine.querySelector('.kta-prof-pl[data-pl="' + k + '"]'); };
      const lu = function (k) { return { lecture: champ(k).disabled, valeur: champ(k).value }; };
      o.colonne = !!racine.querySelector(".kta-prof-col-pl");
      o.parSols = lu("0"); o.bas = lu("-1");
      // Sol du −1 vidé : le plancher du 0 n'est plus donné par les sols, il se saisit.
      const sol = racine.querySelector('.kta-prof-val[data-niv="-1"]');
      sol.value = ""; sol.dispatchEvent(new Event("input", { bubbles: true }));
      o.sansSol = lu("0");
      champ("0").value = "3.5"; champ("0").dispatchEvent(new Event("input", { bubbles: true }));
      document.getElementById("kta-prof-ok").click();
      await D.pause(300);
      const v = window.getNiveauVertical(0);
      o.ecrit = { plancher: v.plancherM, source: v.sourcePlancher, denivele: window.KtaGalerie.denivele(-1, 0) };
      window.setPlanPlanchersNiveaux(null, {});
      window.setPlanProfondeurs(null, { "0": -26, "-1": -31 });
      o.remis = window.getNiveauVertical(0).plancherM;
      return o;
    });
    verifier(e0.colonne && e0.parSols.lecture && Number(e0.parSols.valeur) === 3 && !e0.bas.lecture &&
      Number(e0.bas.valeur) === 2,
      "réglages du plan : colonne Plancher ; deux sols renseignés : l'écart du niveau du dessous (3 m), en lecture ; " +
      "sans niveau dessous : le réglage (2 m), saisissable", e0);
    verifier(!e0.sansSol.lecture && Number(e0.sansSol.valeur) === 2 && e0.ecrit.plancher === 3.5 &&
      e0.ecrit.source === "pref" && proche(e0.ecrit.denivele, 5.5) && e0.remis === 2,
      "réglages du plan : sans le sol du dessous, le plancher se saisit ; 3,5 m validé : retenu sur l'appareil, " +
      "dénivelé 2 + 3,5 m", e0);

    // ── E. Plancher réglé, F. Niveaux entremêlés, G. Sans la case ──
    const e1 = await page.evaluate(async function () {
      const D = window.__db, K = window.KtaVue3D, o = {};
      const mesure = async function () {
        if (K.etat().ouvert !== false) await K.fermer();
        await D.ouvrir3d("mixte", -12, 0, 90);
        const e = K.etat(), m = e.debouches.masses[0] || {};
        return { D: m.D, roche: m.roche, voisin: (e.voisins.niveaux[0] || {}).dy, pans: e.debouches.pans };
      };
      if (K.etat().ouvert !== false) await K.fermer();
      D.semer({ debouche: true });
      window.setPlanProfondeurs(null, {});
      o.vertical = window.getNiveauVertical(0);
      o.defaut = await mesure();
      window.setPlanPlanchersNiveaux(null, { "0": 3.5 });
      o.regle = await mesure();
      o.source = window.getNiveauVertical(0).sourcePlancher;
      window.setPlanPlanchersNiveaux(null, {});
      o.remis = await mesure();
      // Entremêlés : le plafond du −1 (−27,5 + 2) monte 0,5 m au-dessus du sol du 0.
      window.setPlanProfondeurs(null, { "0": -26, "-1": -27.5 });
      o.ecart = window.getNiveauVertical(-1).ecartM;
      o.entre = await mesure();
      o.c14 = D.constats("C14");
      o.descente = await D.marcher(0.25, 110);
      o.fond = D.lire();
      if (K.etat().ouvert !== false) await K.fermer();
      // Sans la case : −¾ de 5 m = −3,75 m, borné au plafond du −1 (−5 + 2) + 0,3 m, comme avant.
      window.setPlanProfondeurs(null, { "0": -26, "-1": -31 });
      D.semer({ comble: -0.75 });
      await D.ouvrir3d("mixte", -12, 0, 90);
      const e = K.etat();
      o.sans = { fonds: e.masses.fonds, bornes: e.masses.bornes, debouches: e.debouches.masses.length,
        dessines: e.debouches.dessines, c14: D.constats("C14").length, c13: D.constats("C13").length };
      await D.marcher(0.25, 110);
      o.sansFond = D.lire();
      await K.fermer();
      return o;
    });
    verifier(e1.vertical.solM === null && e1.vertical.plancherM === 2 && e1.vertical.sourcePlancher === "defaut" &&
      proche(e1.defaut.D, 4) && proche(e1.defaut.roche, 2) && proche(e1.defaut.voisin, -4),
      "plancher par défaut (2 m, sols non renseignés) : profondeur 4 m = hauteur du −1 + 2 m, voisin à −4 m (valeurs " +
      "d'avant le réglage)", e1.defaut);
    verifier(proche(e1.regle.D, 5.5) && proche(e1.regle.roche, 3.5) && proche(e1.regle.voisin, -5.5) &&
      e1.source === "pref" && proche(e1.remis.D, 4),
      "plancher réglé à 3,5 m : 3,5 m de roche à traverser, niveau du dessous à −5,5 m ; remis au défaut : 4 m",
      [e1.regle, e1.remis]);
    verifier(proche(e1.ecart, -0.5) && proche(e1.entre.D, 1.5) && e1.entre.roche === 0 && !e1.entre.pans.roche &&
      e1.c14.length === 1 && e1.c14[0].gravite === "info" && e1.c14[0].niveaux.join() === "0,-1",
      "niveaux entremêlés (écart −0,5 m) : C14 dans Vérifier le plan (0 et −1), débouché de 1,5 m sans roche", e1);
    verifier(e1.fond.n === -1 && e1.fond.sol === 0 && e1.fond.chutes === 0 && e1.descente.saut < 0.3,
      "niveaux entremêlés : descente à pied jusqu'au sol du −1, sans saut", [e1.fond, e1.descente]);
    verifier(proche(e1.sans.fonds[0], -2.7) && e1.sans.bornes[0] === true && e1.sans.debouches === 0 &&
      e1.sans.dessines === 0 && e1.sans.c13 === 0 && e1.sans.c14 === 0 && e1.sansFond.n === 0 && e1.sansFond.fr === 0,
      "sans la case : sol abaissé borné au-dessus du plafond du −1 (−2,7 m), on reste au niveau 0, aucun constat",
      [e1.sans, e1.sansFond]);

    // Fenêtre « Vérifier le plan » : les deux contrôles s'y lisent, la ligne des niveaux entremêlés (sans objet) se
    // touche sans erreur et se range en « Vu, normal ».
    await page.evaluate(function () {
      const D = window.__db;
      window.setPlanProfondeurs(null, { "0": -26, "-1": -27.5 });
      D.semer({ debouche: true });
      window.KtaVerifierPlan.ouvrir();
    });
    await attendre(page, function () { return !!document.getElementById("kta-verif-modal"); }, 5000);
    const f1 = await page.evaluate(function () {
      const m = document.getElementById("kta-verif-modal");
      const lignes = Array.from(m.querySelectorAll("[data-verif-i]")).map(function (e) {
        return { i: e.getAttribute("data-verif-i"), t: e.textContent };
      });
      return { controles: Array.from(m.querySelectorAll(".kta-verif-controle")).map(function (e) { return e.textContent; }),
        c13: lignes.filter(function (l) { return /sans tracé jonction/.test(l.t); }),
        c14: lignes.filter(function (l) { return /écart négatif/.test(l.t); }) };
    });
    verifier(f1.c13.length === 1 && f1.c14.length === 1 && /Niveaux 0 et -1/.test(f1.c14[0].t) && /0[.,]5/.test(f1.c14[0].t) &&
      f1.controles.some(function (t) { return /débouche sans raccord/.test(t); }) &&
      f1.controles.some(function (t) { return /Niveaux entremêlés/.test(t); }),
      "fenêtre Vérifier le plan : « débouche sans raccord » et « Niveaux entremêlés » (niveaux 0 et −1, écart 0,5 m)", f1);
    if (f1.c14.length) {
      await page.click('#kta-verif-modal [data-verif-i="' + f1.c14[0].i + '"]');
      await page.waitForTimeout(600);
      const f2 = await page.evaluate(async function () {
        const b = document.getElementById("kta-verif-bandeau"), r = { bandeau: !!b };
        r.info = b ? b.querySelector(".kta-verif-info").textContent : "";
        if (b) b.querySelector('[data-verif="vu"]').click();
        await window.__db.pause(500);
        r.apres = window.__db.constats("C14").length;
        r.retablis = window.KtaVerifierPlan.retablirTout();
        r.revenu = window.__db.constats("C14").length;
        window.KtaVerifierPlan.fermer();
        window.setPlanProfondeurs(null, { "0": -26, "-1": -31 });
        return r;
      });
      verifier(f2.bandeau && /écart négatif/.test(f2.info) && f2.apres === 0 && f2.retablis === 1 && f2.revenu === 1,
        "niveaux entremêlés : ligne touchée (bandeau, aucune erreur), « Vu, normal » la range, Rétablir la rend", f2);
    }

    verifier(erreurs.length === 0, "aucune erreur de page", erreurs.slice(0, 3));
  } catch (e) {
    pb("exception du harnais : " + (e && e.stack));
  } finally {
    await nav.close();
    server.close();
  }
  console.log("");
  if (problemes.length) {
    console.log("❌ CHECKUP ROUGE — " + problemes.length + " problème(s)");
    process.exit(1);
  }
  console.log("🎉 CHECKUP VERT — sol abaissé qui débouche : case, carte, raccord, itinéraire, Vérifier le plan, vue 3D.");
  process.exit(0);
})();
