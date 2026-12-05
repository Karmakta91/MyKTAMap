#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// checkup-sol-relief.js — checkup (Playwright) : outil « Sol et relief » de la barre et fiche en étapes d'un sol
// =====================================================================
// Relevé FICTIF (multi-niveau), session semée en mémoire (rien lu ni écrit dans data/). PC 1300 × 850 puis
// téléphone 390 × 844 tactile.
// A. Barre : groupe « Sol et relief » entre l'ajout de point et Tracés (lecture seule : grisé comme les autres) ; son panneau :
//    Sol relevé, Sol abaissé, Zone jonction, puis les outils (Fermer, Effacer) ; le panneau Zones n'a plus ni
//    « Masse au sol » ni la jonction. « Sol abaissé » armé : l'icône du groupe le reflète, une zone dessinée par
//    trois touchers naît `masse-sol` à −½ ; « Sol relevé » : sans champ `comble` ; retoucher l'entrée armée l'éteint.
// B. Fiche (PC) : titre « Sol abaissé » / « Sol relevé », bloc du sol AVANT la note ; segment du sens ; crans ¼ ½ ¾
//    avec leurs mètres, « Jusqu'en bas » seulement côté abaissé, « Autre » ; ni bouton « Appliquer » ni case ;
//    un cran touché s'applique (une entrée ⏪), la fiche reste ouverte ; « Jusqu'en bas » = débouché (une entrée) ;
//    un cran touché sur un débouché le referme et écrit la part dans la MÊME entrée ; le segment change le signe ;
//    « Autre » : champ, ± et ✓ / Entrée, −1,5 refusé dans la fiche, 1,2 propose Comblé ; « Itinéraire par ce trou »
//    et « Pentes (n) » repliés, leur ouverture gardée d'un geste à l'autre ; lecture seule : refus dit dans la fiche ;
//    fiche hébergée hors de la carte (hôte de la vue 3D, simulé) : réécrite sur place, rien d'ouvert sur la carte.
// C. Dessin 2D allégé (PC) : motif en CanvasPattern, liseré grené posé avant la zone ; export image sur fond blanc :
//    voile léger au centre, grains du liseré au bord.
// D. Téléphone : les cinq groupes de dessin tiennent dans la barre de droite (entre la barre du haut et la barre
//    d'état, sans recouvrement) ; le panneau « Sol et relief » tient à l'écran ; la fiche s'ouvre en fenêtre, ses
//    crans (≥ 44 px) et son segment tiennent dans la largeur ; un cran touché AU DOIGT s'applique. Téléphone couché
//    667 × 375 : chaque bouton de la colonne de droite reste sous le doigt (≥ 24 px), au-dessus de la barre d'état.
// SR_SHOTS=<dossier hors dépôt> : captures (menu, panneau, fiche, PC et téléphone).
// Usage : node scripts/smoke/checkup-sol-relief.js (SMOKE_PORT pour une autre copie de travail)
// Code : js/interface.js > _activerSol, js/utils.js > _combleHtml · doc : docs/architecture/ui.md § Sol et relief
// =====================================================================
"use strict";

const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const lancerNavigateur = require("./navigateur.js");
const attendre = require("./attendre.js");   // pas de waitForFunction : refusé par la CSP de l'app
const server = require("./server.js");

const BASE = "http://127.0.0.1:" + (parseInt(process.env.SMOKE_PORT, 10) || 8123);
const CAPTURES = process.env.SR_SHOTS || null;
const LS_PREGATES = {
  "myktamap_unlock_v1": "89e39e7658b8352ab93330b78ccc32db93c90dbc3a5d364ac0c3fbde38b8f4ae",
  "myktamap_terms_accepted_v1": "2",
  "myktamap_alert_seen_offline-precache-2026-06": "2026-06-13T12:00:00Z",
  "myktamap_tutorial_seen_v1": "1"
};

const problemes = [];
let _prefixe = "";
function pb(m) { problemes.push(_prefixe + m); console.log("  ❌ " + m); }
function ok(m) { console.log("  ✅ " + m); }
function verifier(c, m, d) { if (c) ok(m); else pb(m + (d !== undefined ? " " + JSON.stringify(d) : "")); }
async function capture(page, nom) {
  if (CAPTURES) await page.screenshot({ path: path.join(CAPTURES, nom + ".png") });
}

async function ouvrirPlan(page) {
  await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  await page.evaluate(function () { const b = document.getElementById("kta-alert-ok"); if (b) b.click(); });
  await page.getByText("Relevé fictif de test", { exact: false }).first().click();
  await attendre(page, function () {
    return !!window.PLAN_CONFIG && !!window.map && !!window.KtaConvertir && !!window.HistoryManager &&
      typeof window.setZones === "function" && !!window._groupes && !!window._groupes.sol;
  }, 60000);
  await page.waitForTimeout(3000);
  await page.evaluate(function () {
    const m = document.getElementById("kta-session-modal");
    if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
    window.HistoryManager.onChange(function (s) { window.__srUndo = s.undoSize; });
    window.HistoryManager.reset();
    window.setRoads([]); window.setStructures([]); window.setEditorPoints([]); window.setZones([]);
  });
}

// Rectangle de session de `w` × `h` px du plan autour du centre de la vue, décalé de (dx, dy).
function semer(page, zones) {
  return page.evaluate(function (zones) {
    const c = window.map.getCenter(), H = window.APP_CONFIG.imageHeight;
    const x0 = Math.round(c.lng), y0 = Math.round(H - c.lat);
    window.setZones(zones.map(function (z) {
      const x = x0 + z.dx, y = y0 + z.dy, o = { uid: z.uid, type: "masse-sol", level: 0,
        points: [{ x: x, y: y }, { x: x + z.w, y: y }, { x: x + z.w, y: y + z.h }, { x: x, y: y + z.h }] };
      if (z.comble !== undefined) o.comble = z.comble;
      if (z.debouche) o.debouche = true;
      return o;
    }));
    window.HistoryManager.reset();
  }, zones);
}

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

// État de la fiche ouverte du sol (popup de la carte ou fenêtre du téléphone).
function etatFiche(page) {
  return page.evaluate(function () {
    const fiches = Array.from(document.querySelectorAll(".kta-note-popup")).filter(function (f) {
      return f.offsetParent !== null;
    });
    const fiche = fiches[fiches.length - 1];
    const sol = fiche && fiche.querySelector(".kta-sol");
    if (!sol) return { ouverte: false, nb: fiches.length };
    const txt = function (e) { return e ? e.textContent.replace(/\s+/g, " ").trim() : null; };
    const crans = Array.from(sol.querySelectorAll('input[name="kta-comble"]'));
    const sens = sol.querySelector('input[name="kta-sens"]:checked');
    const plis = {};
    Array.from(sol.querySelectorAll("details.kta-sol-pli")).forEach(function (d) {
      plis[d.dataset.ktaPli] = { ouvert: d.open, resume: txt(d.querySelector("summary")) };
    });
    const note = fiche.querySelector(".kta-note-popup-textarea");
    return { ouverte: true, uid: fiche.dataset.ktaUid, titre: txt(fiche.querySelector("b")),
      sens: sens ? sens.value : null,
      crans: crans.map(function (r) { return r.value; }),
      coche: (crans.find(function (r) { return r.checked; }) || {}).value || null,
      libelles: crans.map(function (r) { return txt(r.parentNode); }),
      metres: txt(sol.querySelector(".kta-note-popup-comble-metres")),
      titreCrans: txt(sol.querySelector(".kta-note-popup-comble-titre")),
      appliquer: !!fiche.querySelector(".kta-note-popup-comble-appliquer"),
      caseDebouche: !!fiche.querySelector(".kta-note-popup-debouche-cb, .kta-note-popup-debouche-case"),
      nature: !!sol.querySelector(".kta-note-popup-nature") && !sol.querySelector(".kta-note-popup-nature").hidden,
      autreVisible: !sol.querySelector(".kta-sol-autre").hidden,
      autre: sol.querySelector(".kta-note-popup-comble-autre").value,
      plis: plis, proposer: !!sol.querySelector(".kta-note-popup-debouche-proposer"),
      avantNote: !!note && !!(sol.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING),
      statut: (function () {
        const s = fiche.querySelector(".kta-note-popup-status");
        return s && s.style.display !== "none" ? s.textContent : "";
      })() };
  });
}
const zoneDe = (page, uid) => page.evaluate(function (uid) {
  const z = window.getZones().find(function (o) { return o.uid === uid; });
  return z ? { comble: z.comble === undefined ? null : z.comble, debouche: z.debouche === true,
    nature: z.nature || null, type: z.type } : null;
}, uid);
// Entrées ⏪ empilées (HistoryManager.onChange, posé à l'ouverture du plan) : jamais par undo / redo, qui re-rendent
// les zones et ferment la fiche.
const nbHistoire = (page) => page.evaluate(function () { return window.__srUndo || 0; });
// Clic réel sur le libellé d'un cran ou d'un sens de la fiche visible (les boutons radio sont cachés à l'œil).
async function toucherChoix(page, nom, valeur, tactile) {
  const sel = '.kta-note-popup .kta-sol input[name="' + nom + '"][value="' + valeur + '"] + span';
  const cible = page.locator(sel).last();
  if (tactile) await cible.tap(); else await cible.click();
  await page.waitForTimeout(500);
}
function libellesPanneau(page, groupe) {
  return page.evaluate(function (groupe) {
    window._groupes[groupe].btnPrincipal.click();
    const fly = document.querySelector(".kta-group-flyout");
    const r = { ouvert: !!fly && fly.dataset.groupId === groupe,
      titre: fly ? fly.querySelector(".kta-group-flyout-title").textContent : "",
      types: [], outils: [], boite: null };
    if (fly) {
      Array.from(fly.querySelectorAll(".kta-group-flyout-btn")).forEach(function (b) {
        (b.dataset.typeAction ? r.types : r.outils).push(b.querySelector(".kta-group-flyout-btn-label").textContent);
      });
      const q = fly.getBoundingClientRect();
      r.boite = { g: Math.round(q.left), d: Math.round(q.right), h: Math.round(q.top), b: Math.round(q.bottom),
        l: window.innerWidth, ht: window.innerHeight };
    }
    return r;
  }, groupe);
}
function toucherEntree(page, cle) {
  return page.evaluate(function (cle) {
    const lib = window.I18n.t(cle);
    const b = Array.from(document.querySelectorAll(".kta-group-flyout-btn")).find(function (x) {
      return x.querySelector(".kta-group-flyout-btn-label").textContent === lib;
    });
    if (!b) return false;
    b.click();
    return true;
  }, cle);
}

async function pc(nav) {
  _prefixe = "[PC] ";
  console.log("\n══ PC 1300 × 850 ══");
  const ctx = await nav.newContext({ viewport: { width: 1300, height: 850 }, serviceWorkers: "block" });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on("pageerror", function (e) { erreurs.push(String(e && e.message)); });
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* rien */ } }
  }, LS_PREGATES);
  await ouvrirPlan(page);

  // ── A. Barre et panneaux ──
  const a = await page.evaluate(function () {
    const G = window._groupes, ids = ["edition", "sol", "traces", "zones", "structures"];
    const hauts = ids.map(function (id) { return G[id] ? Math.round(G[id].btnPrincipal.getBoundingClientRect().top) : null; });
    return { hauts: hauts, titre: G.sol ? G.sol.btnPrincipal.title : "", svg: !!(G.sol && G.sol.btnPrincipal.querySelector("svg")),
      multi: window.APP_CONFIG.multiLevel === true, dessous: window.KtaMasseSol.niveauDessous(0) };
  });
  verifier(a.hauts.every(function (h, i) { return h !== null && (i === 0 || h > a.hauts[i - 1]); }),
    "barre : Ajouter un point, Sol et relief, Tracés, Zones, Structures, dans cet ordre", a.hauts);
  verifier(/^Sol et relief/.test(a.titre) && a.svg, "barre : « Sol et relief », icône SVG au trait", a.titre);
  verifier(a.multi && a.dessous !== null, "relevé fictif : multi-niveau, un niveau déclaré sous le niveau 0", a);
  await capture(page, "pc-1-barre");
  const pSol = await libellesPanneau(page, "sol");
  await capture(page, "pc-2-panneau-sol");
  verifier(pSol.ouvert && JSON.stringify(pSol.types) === JSON.stringify(["Sol relevé", "Sol abaissé", "Zone jonction"]) &&
    pSol.outils.length === 2, "panneau Sol et relief : Sol relevé, Sol abaissé, Zone jonction, puis deux outils", pSol);
  const pZones = await libellesPanneau(page, "zones");
  await capture(page, "pc-3-panneau-zones");
  verifier(pZones.ouvert && pZones.types.indexOf("Masse au sol") < 0 && pZones.types.indexOf("Sol relevé / abaissé") < 0 && pZones.types.indexOf("Zone jonction") < 0 &&
    ["Comblé", "Effondrement", "Eau", "Inaccessible"].every(function (t) { return pZones.types.indexOf(t) >= 0; }),
    "panneau Zones : Comblé, Effondrement, Eau, Inaccessible — ni masse au sol ni jonction", pZones.types);
  await page.evaluate(function () { window.ktaFermerOutils(); });

  // Sol abaissé armé, zone dessinée par trois clics puis « Fermer la zone en cours ».
  await libellesPanneau(page, "sol");
  verifier(await toucherEntree(page, "ui.sol.abaisse"), "« Sol abaissé » touché");
  const arme = await page.evaluate(function () {
    const g = window._groupes.sol;
    return { mode: window.modeZone, sens: window._zoneMasseSens, actif: g.btnPrincipal.classList.contains("kta-group-mode-actif"),
      zonesActif: window._groupes.zones.btnPrincipal.classList.contains("kta-group-mode-actif") };
  });
  verifier(arme.mode === "masse-sol" && arme.sens === -1 && arme.actif && !arme.zonesActif,
    "outil armé : masse-sol, sens abaissé, groupe Sol et relief allumé (pas Zones)", arme);
  const boite = await page.locator("#map").boundingBox();
  const cx = boite.x + boite.width / 2, cy = boite.y + boite.height / 2;
  for (const d of [[-120, -60], [-40, -60], [-40, 20]]) {
    await page.mouse.click(cx + d[0], cy + d[1]);
    await page.waitForTimeout(250);
  }
  const pSolArme = await libellesPanneau(page, "sol");
  const surbrillance = await page.evaluate(function () {
    return Array.from(document.querySelectorAll(".kta-group-flyout-btn.kta-actif")).map(function (b) {
      return b.querySelector(".kta-group-flyout-btn-label").textContent;
    });
  });
  verifier(pSolArme.ouvert && JSON.stringify(surbrillance) === JSON.stringify(["Sol abaissé"]),
    "panneau rouvert : « Sol abaissé » en surbrillance, seul", surbrillance);
  verifier(await toucherEntree(page, "ui.zone.fermer"), "« Fermer la zone en cours » touché depuis Sol et relief");
  await page.waitForTimeout(300);
  // Sol relevé : l'autre sens, sans désarmer à la main.
  await libellesPanneau(page, "sol");
  await toucherEntree(page, "ui.sol.releve");
  const arme2 = await page.evaluate(function () { return { mode: window.modeZone, sens: window._zoneMasseSens }; });
  for (const d of [[40, -60], [120, -60], [120, 20]]) {
    await page.mouse.click(cx + d[0], cy + d[1]);
    await page.waitForTimeout(250);
  }
  await libellesPanneau(page, "sol");
  await toucherEntree(page, "ui.zone.fermer");
  await page.waitForTimeout(300);
  // Retoucher l'entrée armée l'éteint.
  await libellesPanneau(page, "sol");
  await toucherEntree(page, "ui.sol.releve");
  const fin = await page.evaluate(function () {
    return { mode: window.modeZone, actif: window._groupes.sol.btnPrincipal.classList.contains("kta-group-mode-actif"),
      zones: window.getZones().map(function (z) {
        return { type: z.type, comble: z.comble === undefined ? null : z.comble, n: z.points.length, uid: z.uid };
      }) };
  });
  verifier(arme2.mode === "masse-sol" && arme2.sens === 1, "« Sol relevé » touché : sens relevé, outil toujours armé", arme2);
  verifier(fin.zones.length === 2 && fin.zones[0].type === "masse-sol" && fin.zones[0].comble === -0.5 &&
    fin.zones[1].type === "masse-sol" && fin.zones[1].comble === null && fin.zones[0].n === 3 && fin.zones[1].n === 3,
    "deux zones masse-sol dessinées : la première à −½ (sol abaissé), la seconde sans champ comble (sol relevé)", fin.zones);
  verifier(!fin.mode && !fin.actif, "retoucher « Sol relevé » armé l'éteint, le groupe s'éteint", fin);
  await capture(page, "pc-4-deux-sols-dessines");

  // ── B. Fiche ──
  await semer(page, [{ uid: "zn_sr_a", comble: -0.5, dx: -160, dy: -60, w: 120, h: 90 },
    { uid: "zn_sr_r", dx: 40, dy: -60, w: 120, h: 90 }]);
  await page.waitForTimeout(400);
  verifier(await ouvrirFiche(page, "zn_sr_a"), "fiche du sol abaissé ouverte");
  await page.waitForTimeout(500);
  let f = await etatFiche(page);
  await capture(page, "pc-5-fiche-sol-abaisse");
  verifier(f.ouverte && f.titre === "Sol abaissé" && f.sens === "abaisse" && f.avantNote,
    "fiche : titre « Sol abaissé », segment sur Abaissé, bloc du sol avant la note", f);
  verifier(JSON.stringify(f.crans) === JSON.stringify(["-0.25", "-0.5", "-0.75", "debouche", "autre"]) &&
    f.coche === "-0.5" && f.titreCrans === "Profondeur",
    "fiche : crans ¼ ½ ¾, Jusqu'en bas, Autre ; ½ coché ; « Profondeur »", f);
  verifier(/^¼ ?≈ .*m$/.test(f.libelles[0]) && /^½ ?≈ .*m$/.test(f.libelles[1]) && /^Jusqu'en bas ?niveau/.test(f.libelles[3]) &&
    /sous le sol/.test(f.metres), "fiche : mètres sous chaque cran, « … sous le sol » dessous", [f.libelles, f.metres]);
  verifier(!f.appliquer && !f.caseDebouche, "fiche : ni bouton « Appliquer la part comblée » ni case « Débouche en dessous »");
  verifier(!f.nature && !f.plis.raccord && f.plis.pentes && !f.plis.pentes.ouvert && /^Pentes \(0\)/.test(f.plis.pentes.resume),
    "fiche : pas de sorte côté abaissé ; « Pentes (0) » replié ; pas de ligne d'itinéraire sans débouché", f.plis);

  // Cran ¾ : appliqué au toucher, fiche restée ouverte, une entrée ⏪.
  await toucherChoix(page, "kta-comble", "-0.75");
  f = await etatFiche(page);
  let z = await zoneDe(page, "zn_sr_a");
  verifier(z.comble === -0.75 && f.ouverte && f.uid === "zn_sr_a" && f.coche === "-0.75" && await nbHistoire(page) === 1,
    "cran ¾ touché : −¾ écrit, fiche restée ouverte sur le cran, une entrée ⏪", [z, f.coche]);
  // Libellés : l'objet se nomme par son signe (toast, recherche, nom KMZ), le type « Sol relevé / abaissé » (légende).
  const lib = await page.evaluate(function () {
    const zs = window.getZones(), a = zs.find(function (q) { return q.uid === "zn_sr_a"; });
    const r = zs.find(function (q) { return q.uid === "zn_sr_r"; });
    const texte = document.body.innerText;
    return { toast: texte.indexOf("Sol abaissé, profondeur : ¾") >= 0,
      ancien: /masse au sol|part comblée/i.test(texte),
      objets: [window.KtaMasseSol.titre(a), window.KtaMasseSol.titre(r)],
      type: window.LegendCustomization.getLabel("zones", "masse-sol") };
  });
  verifier(lib.toast && !lib.ancien && lib.objets[0] === "Sol abaissé" && lib.objets[1] === "Sol relevé" &&
    lib.type === "Sol relevé / abaissé",
    "libellés : toast « Sol abaissé, profondeur : ¾ », objets « Sol abaissé » / « Sol relevé », type « Sol relevé / " +
    "abaissé » ; ni « masse au sol » ni « part comblée » à l'écran", lib);
  // Jusqu'en bas : débouché, une entrée de plus ; la ligne d'itinéraire paraît, repliée.
  await toucherChoix(page, "kta-comble", "debouche");
  f = await etatFiche(page);
  z = await zoneDe(page, "zn_sr_a");
  await capture(page, "pc-6-fiche-jusqu-en-bas");
  verifier(z.debouche && z.comble === -0.75 && f.ouverte && f.coche === "debouche" && await nbHistoire(page) === 2,
    "« Jusqu'en bas » touché : le sol débouche (part gardée), cran coché, une entrée ⏪ de plus", [z, f.coche]);
  verifier(!!f.plis.raccord && !f.plis.raccord.ouvert && /^Itinéraire par ce trou/.test(f.plis.raccord.resume) &&
    /pas de raccord/.test(f.plis.raccord.resume) && f.proposer,
    "« Itinéraire par ce trou » : ligne repliée, « pas de raccord » en résumé, « Proposer un raccord » dedans", f.plis.raccord);
  // Lignes ouvertes : elles le restent après un geste.
  await page.locator('.kta-note-popup .kta-sol details[data-kta-pli="raccord"] > summary').last().click();
  await page.waitForTimeout(700);   // la carte glisse pour garder la fiche à l'écran : le clic suivant attend
  await page.locator('.kta-note-popup .kta-sol details[data-kta-pli="pentes"] > summary').last().click();
  await page.waitForTimeout(700);
  const visible = await page.locator(".kta-note-popup .kta-note-popup-debouche-proposer").last().isVisible();
  const placer = await page.locator(".kta-note-popup .kta-note-popup-rampe-placer").last().isVisible();
  await capture(page, "pc-7-fiche-lignes-ouvertes");
  verifier(visible && placer, "lignes ouvertes : « Proposer un raccord » et « Placer une pente » visibles");
  // Cran ½ sur un débouché : il se referme et la part est écrite, dans la même entrée.
  await toucherChoix(page, "kta-comble", "-0.5");
  f = await etatFiche(page);
  z = await zoneDe(page, "zn_sr_a");
  const n3 = await nbHistoire(page);
  await page.evaluate(function () { window.HistoryManager.undo(); });
  await page.waitForTimeout(300);
  const zUndo = await zoneDe(page, "zn_sr_a");
  await page.evaluate(function () { window.HistoryManager.redo(); });
  await page.waitForTimeout(300);
  verifier(!z.debouche && z.comble === -0.5 && n3 === 3 && zUndo.debouche && zUndo.comble === -0.75,
    "cran ½ touché sur un débouché : ne débouche plus et −½, en UNE entrée (⏪ rend le débouché à −¾)", [z, n3, zUndo]);
  verifier(f.ouverte && f.plis.pentes.ouvert && !f.plis.raccord,
    "fiche rouverte : « Pentes » restée ouverte, la ligne d'itinéraire a disparu avec le débouché", f.plis);
  // Segment : Relevé.
  await ouvrirFiche(page, "zn_sr_a");
  await page.waitForTimeout(400);
  await toucherChoix(page, "kta-sens", "releve");
  f = await etatFiche(page);
  z = await zoneDe(page, "zn_sr_a");
  await capture(page, "pc-8-fiche-sol-releve");
  verifier(z.comble === 0.5 && f.ouverte && f.titre === "Sol relevé" && f.sens === "releve" && f.nature &&
    JSON.stringify(f.crans) === JSON.stringify(["0.25", "0.5", "0.75", "autre"]) && f.titreCrans === "Hauteur" &&
    await nbHistoire(page) === 4,
    "segment Relevé : +½ écrit (une entrée), titre « Sol relevé », sorte proposée, pas de « Jusqu'en bas »", [z, f]);
  // Autre : champ, ±, Entrée ; refus ; Comblé.
  await toucherChoix(page, "kta-comble", "autre");
  f = await etatFiche(page);
  verifier(f.autreVisible && (await zoneDe(page, "zn_sr_a")).comble === 0.5, "« Autre » : le champ paraît, rien n'est écrit");
  await page.locator(".kta-note-popup .kta-note-popup-comble-autre").last().fill("0,6");
  await page.locator(".kta-note-popup .kta-note-popup-comble-signe").last().click();
  const signe = await page.locator(".kta-note-popup .kta-note-popup-comble-autre").last().inputValue();
  await page.locator(".kta-note-popup .kta-note-popup-comble-autre").last().press("Enter");
  await page.waitForTimeout(500);
  f = await etatFiche(page);
  z = await zoneDe(page, "zn_sr_a");
  verifier(signe === "−0,6" && z.comble === -0.6 && f.ouverte && f.sens === "abaisse" && f.coche === "autre" &&
    f.autreVisible && /^[-−]0,6$/.test(f.autre),
    "« Autre » 0,6 puis ± puis Entrée : −0,6 écrit, fiche sur Abaissé, « Autre » coché", [signe, z, f.autre]);
  await page.locator(".kta-note-popup .kta-note-popup-comble-autre").last().fill("-1,5");
  await page.locator(".kta-note-popup .kta-sol-autre-valider").last().click();
  await page.waitForTimeout(300);
  f = await etatFiche(page);
  verifier(f.ouverte && /−1/.test(f.statut) && (await zoneDe(page, "zn_sr_a")).comble === -0.6,
    "« Autre » −1,5 puis ✓ : refusé dans la fiche, qui reste ouverte, rien d'écrit", f.statut);
  await page.locator(".kta-note-popup .kta-note-popup-comble-autre").last().fill("1,2");
  await page.locator(".kta-note-popup .kta-sol-autre-valider").last().click();
  await page.waitForSelector("#kta-confirm-oui", { timeout: 5000 }).catch(function () {});
  const comble = await page.evaluate(function () {
    const o = document.getElementById("kta-confirm-oui");
    if (!o) return false;
    o.click();
    return true;
  });
  await page.waitForTimeout(400);
  z = await zoneDe(page, "zn_sr_a");
  verifier(comble && z.type === "remblais" && z.comble === null, "« Autre » 1,2 : confirmation, la zone passe en Comblé", z);
  // Sorte du sol relevé : appliquée au choix, fiche restée ouverte.
  await ouvrirFiche(page, "zn_sr_r");
  await page.waitForTimeout(400);
  await page.locator('.kta-note-popup .kta-note-popup-nature input[value="non-exploitee"]').last().click();
  await page.waitForTimeout(500);
  f = await etatFiche(page);
  z = await zoneDe(page, "zn_sr_r");
  verifier(z.nature === "non-exploitee" && f.ouverte && f.uid === "zn_sr_r",
    "sorte « Masse non exploitée » choisie : écrite, fiche restée ouverte", z);
  // Lecture seule : le refus est dit dans la fiche.
  const ro = await page.evaluate(function () {
    const garde = window.ktaEditionRefusee;
    window.ktaEditionRefusee = function () { return true; };
    const r = Array.from(document.querySelectorAll('.kta-note-popup .kta-sol input[name="kta-comble"][value="0.75"]')).pop();
    r.click();
    const s = Array.from(document.querySelectorAll(".kta-note-popup .kta-note-popup-status")).pop();
    const out = { statut: s && s.style.display !== "none" ? s.textContent : "" };
    window.ktaEditionRefusee = garde;
    return out;
  });
  z = await zoneDe(page, "zn_sr_r");
  verifier(/Lecture seule/.test(ro.statut) && z.comble === null, "lecture seule : cran refusé, dit dans la fiche, rien d'écrit", ro);

  // Fiche hébergée hors de la carte, comme le fait la vue 3D (vue3dInterface.js > _ouvrirFicheObjet : hôte sans couche, option
  // `horsCarte`) : un cran touché la réécrit SUR PLACE — jamais fermée, rien d'ouvert sur la carte cachée dessous —
  // et le geste suivant agit encore (écouteurs reposés). L'hôte est simulé ici : la vue 3D n'est pas ouverte.
  const h = await page.evaluate(async function () {
    if (window.map.closePopup) window.map.closePopup();
    const zone = function () { return window.getZones().find(function (z) { return z.uid === "zn_sr_r"; }); };
    const reg = window.ktaFicheObjetDe(zone());
    if (!reg) return { reg: false };
    const pause = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    const boite = document.createElement("div");
    boite.className = "leaflet-popup-content";
    boite.style.cssText = "position:fixed;left:0;top:0;width:300px;visibility:hidden;";
    document.body.appendChild(boite);
    const hote = { h: {}, html: "", fermetures: 0,
      bindPopup: function (html) { this.html = html; return this; },
      on: function (t, fn) { (this.h[t] = this.h[t] || []).push(fn); return this; },
      closePopup: function () { this.fermetures++; },
      emettre: function (t, ev) { (this.h[t] || []).forEach(function (fn) { fn(ev); }); } };
    const args = reg.args.slice();
    args[3] = Object.assign({}, args[3], { horsCarte: true });
    window.attacherNotePopup.apply(null, [hote].concat(args));
    boite.innerHTML = hote.html;
    hote.emettre("popupopen", { popup: { setContent: function (x) { boite.innerHTML = x; },
      getElement: function () { return boite; } } });
    await pause(250);
    const lire = function () {
      const c = boite.querySelector('input[name="kta-comble"]:checked');
      return { part: zone().comble, coche: c ? c.value : null, fermetures: hote.fermetures,
        popupCarte: document.querySelectorAll(".leaflet-popup").length };
    };
    const r = { reg: true };
    boite.querySelector('input[name="kta-comble"][value="0.25"]').click();
    await pause(400);
    r.un = lire();
    boite.querySelector('input[name="kta-comble"][value="0.75"]').click();
    await pause(400);
    r.deux = lire();
    boite.remove();
    return r;
  });
  verifier(h.reg && h.un.part === 0.25 && h.un.coche === "0.25" && h.un.fermetures === 0 && h.un.popupCarte === 0 &&
    h.deux.part === 0.75 && h.deux.coche === "0.75" && h.deux.fermetures === 0 && h.deux.popupCarte === 0,
    "fiche hébergée hors de la carte (hôte de la vue 3D, simulé) : deux crans touchés à la suite, écrits, fiche " +
    "réécrite sur place, jamais fermée, rien d'ouvert sur la carte", h);

  // ── C. Dessin 2D allégé : carte, export image, « Télécharger le plan » ──
  await page.evaluate(function () { if (window.map.closePopup) window.map.closePopup(); });
  const d = await page.evaluate(async function () {
    const W = window.APP_CONFIG.imageWidth, H = window.APP_CONFIG.imageHeight;
    const x0 = Math.round(W * 0.2), y0 = Math.round(H * 0.2), x1 = Math.round(W * 0.6), y1 = Math.round(H * 0.6);
    window.setZones([{ uid: "zn_sr_g", type: "masse-sol", level: 0, comble: 0.5,
      points: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }] }]);
    await new Promise(function (r) { setTimeout(r, 400); });
    const r = { couches: [] };
    window.map.eachLayer(function (l) {
      const o = l.options || {};
      if (o.className === "kta-masse-lisere") r.couches.push("lisere");
      if (l._ktaUid === "zn_sr_g") { r.couches.push("zone"); r.motif = o.fillColor instanceof CanvasPattern; }
      if (o.className === "kta-masse-lisere") r.lisere = { couleur: o.color, tirets: o.dashArray, rond: o.lineCap, inter: o.interactive };
    });
    const canon = window.ktaResolveStyle("zones", "masse-sol", { flat: true });
    r.canon = { voile: canon.fillOpacity, lisere: canon.lisere };
    // Pixels d'un canvas d'export : `k` px du canvas par px du plan. Fond blanc, sans image ni calque.
    const lire = function (cv, k) {
      const g = cv.getContext("2d"), cx = Math.round((x0 + x1) / 2 * k), cy = Math.round((y0 + y1) / 2 * k);
      const c = g.getImageData(cx, cy, 1, 1).data;
      // Rangée juste au-dessus du bord haut, hors de la zone : seuls les grains du liseré y débordent.
      const ep = canon.lisere.weight * k, y = Math.round(y0 * k - ep * 0.36), L = Math.round((x1 - x0) * k);
      const rg = g.getImageData(Math.round(x0 * k), y, L, 1).data;
      let sable = 0, blanc = 0;
      for (let i = 0; i < L; i++) {
        const R = rg[i * 4], G = rg[i * 4 + 1], B = rg[i * 4 + 2];
        if (R > 245 && G > 245 && B > 245) blanc++;
        else if (Math.abs(R - 0xc9) < 40 && Math.abs(G - 0xb4) < 40 && Math.abs(B - 0x8c) < 50) sable++;
      }
      return { centre: [c[0], c[1], c[2]], sable: sable, blanc: blanc, largeur: L };
    };
    const cv = await window.MyKTAMapExporterGenererCanvas({ ann: { points: false, roads: false, zones: true,
      structures: false }, scale: 1, bg: "white", imageLayers: {}, dataLayers: {} });
    r.avance = lire(cv, cv.width / W);
    return r;
  });
  verifier(d.motif && JSON.stringify(d.couches) === JSON.stringify(["lisere", "zone"]) && d.lisere &&
    d.lisere.couleur === "#c9b48c" && d.lisere.rond === "round" && d.lisere.inter === false,
    "carte : motif en CanvasPattern, liseré grené (points ronds à la couleur du sable) posé AVANT la zone, jamais " +
    "interactif", d);
  verifier(d.canon.voile <= 0.25 && d.canon.lisere && d.canon.lisere.color === "#c9b48c",
    "canon : voile léger (aplat ≤ 25 %), liseré à la couleur du fond", d.canon);
  const clair = function (c) { return c[0] > 225 && c[1] > 220 && c[2] > 205 && c[2] < 250; };
  verifier(clair(d.avance.centre) && d.avance.sable > 0 && d.avance.blanc > 0,
    "export image : voile léger au centre de la zone (le fond reste lisible), grains du liseré au bord, séparés " +
    "par du blanc", d.avance);

  verifier(erreurs.length === 0, "aucune erreur de page", erreurs.slice(0, 3));
  await ctx.close();
}

async function telephone(nav) {
  _prefixe = "[téléphone] ";
  console.log("\n══ Téléphone 390 × 844 ══");
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: "block" });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on("pageerror", function (e) { erreurs.push(String(e && e.message)); });
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* rien */ } }
  }, LS_PREGATES);
  await ouvrirPlan(page);
  const barre = await page.evaluate(function () {
    const G = window._groupes, ids = ["edition", "sol", "traces", "zones", "structures"];
    const haut = document.getElementById("kta-refonte-header"), bas = document.getElementById("kta-refonte-statusbar");
    const boites = ids.map(function (id) {
      const q = G[id].btnPrincipal.getBoundingClientRect();
      const c = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      return { id: id, h: Math.round(q.top), b: Math.round(q.bottom), d: Math.round(q.right), larg: Math.round(q.width),
        atteint: !!c && G[id].btnPrincipal.contains(c) };
    });
    return { boites: boites, haut: haut ? Math.round(haut.getBoundingClientRect().bottom) : 0,
      bas: bas ? Math.round(bas.getBoundingClientRect().top) : window.innerHeight, l: window.innerWidth };
  });
  await capture(page, "tel-1-barre");
  verifier(barre.boites.every(function (q, i) {
    return q.atteint && q.h >= barre.haut && q.b <= barre.bas && q.d <= barre.l && q.larg >= 30 &&
      (i === 0 || q.h >= barre.boites[i - 1].b);
  }), "téléphone : les cinq groupes de dessin tiennent entre la barre du haut et la barre d'état, sans recouvrement, " +
    "chacun sous le doigt", barre);
  const p = await libellesPanneau(page, "sol");
  await page.waitForTimeout(300);
  await capture(page, "tel-2-panneau-sol");
  verifier(p.ouvert && p.types.length === 3 && p.boite.g >= 0 && p.boite.d <= p.boite.l && p.boite.h >= 0 &&
    p.boite.b <= p.boite.ht, "téléphone : panneau Sol et relief à l'écran, ses trois entrées", p);
  await page.evaluate(function () { window.ktaFermerOutils(); });

  await semer(page, [{ uid: "zn_sr_t", comble: -0.5, dx: -60, dy: -50, w: 120, h: 100 }]);
  await page.waitForTimeout(400);
  await ouvrirFiche(page, "zn_sr_t");
  await page.waitForTimeout(700);
  const g = await page.evaluate(function () {
    const fen = document.querySelector(".kta-fiche-modale");
    const sol = Array.from(document.querySelectorAll(".kta-note-popup .kta-sol")).pop();
    if (!sol) return null;
    const hote = sol.closest(".leaflet-popup-content") || sol.parentNode;
    const qh = hote.getBoundingClientRect();
    const dans = function (e) { const q = e.getBoundingClientRect(); return q.left >= qh.left - 1 && q.right <= qh.right + 1; };
    const crans = Array.from(sol.querySelectorAll(".kta-sol-cran"));
    return { fenetre: !!fen && fen.contains(sol), largeur: window.innerWidth, hote: Math.round(qh.width),
      cransDans: crans.every(dans), sensDans: dans(sol.querySelector(".kta-sol-sens")),
      plisDans: Array.from(sol.querySelectorAll(".kta-sol-pli")).every(dans),
      cibles: crans.map(function (e) { const q = e.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height)]; }),
      defile: document.documentElement.scrollWidth > window.innerWidth };
  });
  await capture(page, "tel-3-fiche-sol-abaisse");
  verifier(!!g && g.fenetre && g.cransDans && g.sensDans && g.plisDans && !g.defile &&
    g.cibles.every(function (c) { return c[0] >= 44 && c[1] >= 44; }),
    "téléphone : fiche en fenêtre, segment, crans (≥ 44 px) et lignes repliées dans la largeur, sans défilement horizontal", g);
  await toucherChoix(page, "kta-comble", "-0.25", true);
  const f = await etatFiche(page);
  const z = await zoneDe(page, "zn_sr_t");
  await capture(page, "tel-4-fiche-apres-cran");
  verifier(z.comble === -0.25 && f.ouverte && f.coche === "-0.25",
    "téléphone : cran ¼ touché au doigt : −¼ écrit, fiche restée ouverte", [z, f.coche, f.ouverte]);
  verifier(erreurs.length === 0, "aucune erreur de page", erreurs.slice(0, 3));
  await ctx.close();
}

// Téléphone couché : la colonne de droite rétrécit ses boutons pour tenir (css/style.css, paysage bas : plancher
// 24 px, puis défilement) ; avec un groupe de plus, chacun reste entier, sous le doigt et au-dessus de la barre d'état.
async function paysage(nav) {
  _prefixe = "[paysage] ";
  console.log("\n══ Téléphone couché 667 × 375 ══");
  const ctx = await nav.newContext({ viewport: { width: 667, height: 375 }, hasTouch: true, serviceWorkers: "block" });
  const page = await ctx.newPage();
  await page.addInitScript(function (ls) {
    for (const k in ls) { try { localStorage.setItem(k, ls[k]); } catch (e) { /* rien */ } }
  }, LS_PREGATES);
  await ouvrirPlan(page);
  const barre = await page.evaluate(function () {
    const G = window._groupes, bas = document.getElementById("kta-refonte-statusbar");
    const boites = Object.keys(G).filter(function (id) { return G[id].position === "topright"; }).map(function (id) {
      const q = G[id].btnPrincipal.getBoundingClientRect();
      const c = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      return { id: id, haut: Math.round(q.height), b: Math.round(q.bottom), atteint: !!c && G[id].btnPrincipal.contains(c) };
    });
    return { boites: boites, bas: bas ? Math.round(bas.getBoundingClientRect().top) : window.innerHeight };
  });
  await capture(page, "paysage-1-barre");
  verifier(barre.boites.length >= 8 && barre.boites.every(function (q) {
    return q.atteint && q.haut >= 24 && q.b <= barre.bas + 1;
  }), "téléphone couché : chaque groupe de la colonne de droite sous le doigt, haut d'au moins 24 px, au-dessus de la " +
    "barre d'état", barre);
  console.log("  •  hauteur des boutons de la colonne : " + barre.boites.map(function (q) { return q.haut; }).join(" ") + " px");
  const p = await libellesPanneau(page, "sol");
  await page.waitForTimeout(300);
  await capture(page, "paysage-2-panneau-sol");
  verifier(p.ouvert && p.boite.h >= 0 && p.boite.b <= p.boite.ht && p.boite.d <= p.boite.l,
    "téléphone couché : panneau Sol et relief à l'écran", p.boite);
  await ctx.close();
}

(async function main() {
  if (CAPTURES) fs.mkdirSync(CAPTURES, { recursive: true });
  const nav = await lancerNavigateur(chromium);
  try {
    await pc(nav);
    await telephone(nav);
    await paysage(nav);
  } catch (e) {
    pb("exception du harnais : " + (e && e.stack || e));
  } finally {
    await nav.close();
    server.close();
  }
  console.log("");
  if (problemes.length) {
    console.log("❌ CHECKUP ROUGE — " + problemes.length + " problème(s)");
    process.exit(1);
  }
  console.log("🎉 CHECKUP VERT — Sol et relief : barre, panneaux, dessin, fiche en étapes, téléphone.");
  process.exit(0);
})();
