/* eslint-disable no-console */
// =====================================================================
// releve-theme-ecrans.js — écrans parcourus par releve-theme.js, dans l'ordre, sur le relevé fictif
// =====================================================================
// Expose liste() (accueil, puis « __plan__ » = ouverture du relevé fictif, puis la carte et ses fenêtres),
// chargerPlan(page) et fermer(page). Un écran = { nom, go(page)[, ferme(page)][, recharger] } ; « phase » carte =
// rouvrir le plan après un rechargement ; recharger = page rechargée après l'écran (minuteries et écouteurs
// laissés par la fenêtre, ex. le verrou du PIN qui rouvre la saisie quand il se lève).
// ⚠️ contrat : l'ordre et le contenu doivent rester reproductibles d'un chargement à l'autre (même données,
// mêmes clics), sinon les relevés avant / après ne se comparent plus. Le Secours garde ses scénarios en
// localStorage : les écrans Secours s'empilent, dans le même ordre à chaque relevé.
// Ajouter un écran = étendre la couverture : un sélecteur clair qu'aucun écran n'atteint n'est jamais retiré.
// =====================================================================
"use strict";

const attendre = require("./attendre.js");

async function appel(page, obj, fn, args) {
  return page.evaluate(function (a) {
    const o = a[0] ? window[a[0]] : window;
    if (!o || typeof o[a[1]] !== "function") return "absent";
    try { const r = o[a[1]].apply(o, a[2] || []); if (r && r.then) r.catch(function () {}); return "ok"; }
    catch (e) { return "erreur : " + e.message; }
  }, [obj, fn, args || []]);
}
// Clic réel, sinon clic JS (bouton masqué de la Configuration, ex. audit réseau).
async function clic(page, sel) {
  try { await page.locator(sel).first().click({ timeout: 2500 }); return "ok"; } catch (e) {
    return page.evaluate(function (q) { const el = document.querySelector(q); if (!el) return "absent"; el.click(); return "js"; }, sel);
  }
}
async function action(page, nom) {
  await page.evaluate(function (x) { const b = document.querySelector("[data-action=\"" + x + "\"]"); if (b) b.click(); }, nom);
  await page.waitForTimeout(600);
}
async function fermer(page) {
  for (let i = 0; i < 3; i++) { await page.keyboard.press("Escape").catch(function () {}); await page.waitForTimeout(120); }
  await page.evaluate(function () {
    const sels = ".kta-panneau-close, .kta-readme-modal-close, .kta-modal-close, [data-action='close'], .kta-fp-close";
    for (let t = 0; t < 3; t++) {
      let n = 0;
      document.querySelectorAll(sels).forEach(function (b) { if (b.getClientRects().length) { try { b.click(); n++; } catch (e) { /* suivant */ } } });
      if (!n) break;
    }
  });
  await page.waitForTimeout(350);
}
async function chargerPlan(page) {
  await page.getByText("Relevé fictif de test", { exact: false }).first().click();
  await attendre(page, function () { return !!window.PLAN_CONFIG && !!window.map && !!window.FilterPanel; }, 60000);
  await page.waitForTimeout(3500);
  await page.evaluate(function () {
    const m = document.getElementById("kta-session-modal");
    if (m) { const x = m.querySelector(".kta-panneau-close"); if (x) x.click(); else m.remove(); }
  });
  await page.waitForTimeout(500);
}
async function secoursPret(page, nom) {
  await page.evaluate(function (n) {
    const S = window.SecoursMode, s = S.create(n);
    S.addGroupe(s.id, "Équipe 1", 0); S.addGroupe(s.id, "Équipe 2", 0); S.ouvrir(s.id);
  }, nom);
  await page.waitForTimeout(600);
}
async function secoursActif(page) {
  await page.evaluate(function () {
    const s = window.SecoursMode.list().find(function (x) { return x.execution && x.execution.active; });
    if (s) window.SecoursMode.ouvrir(s.id);
  });
  await page.waitForTimeout(700);
}
async function alerte(page, niveau) {
  await page.evaluate(function (n) {
    window.afficherModaleAlerte({ id: "releve-" + n, level: n, title: "Alerte de test", message: "Message de test.",
      details: "Détail de test.", released: "2026-11-01T00:00:00Z" });
  }, niveau);
}
// Popup Leaflet d'un point (rang-ième) ou d'un tracé, du calque de session puis des calques de données.
async function popup(page, rang, trace) {
  await page.evaluate(function (a) {
    const l = [];
    function scan(g) {
      if (!g || !g.eachLayer) return;
      g.eachLayer(function (x) {
        if (x.eachLayer && !x.getPopup) { scan(x); return; }
        if (x.getPopup && x.getPopup() && !!x.getLatLngs === !!a[1]) l.push(x);
      });
    }
    scan(window.layerEditor);
    Object.keys(window.dataLayerGroups || {}).forEach(function (k) { scan(window.dataLayerGroups[k]); });
    const m = l[Math.min(a[0], l.length - 1)];
    if (m) { if (m.getLatLng) window.map.setView(m.getLatLng(), window.map.getZoom()); m.openPopup(); }
  }, [rang, !!trace]);
  await page.waitForTimeout(800);
}
// Itinéraire réel entre deux points nommés à 60–250 m, position simulée (pas de capteurs ici).
async function itineraire(page) {
  await page.evaluate(function () {
    const e = Number(window.APP_CONFIG.scale) || 1;
    const pts = [].concat(window.getEditorPoints ? window.getEditorPoints() : [],
      window.getAllEmbeddedPoints ? window.getAllEmbeddedPoints() : [])
      .filter(function (q) { return q && q.nom && typeof q.x === "number"; });
    let a = null, b = null;
    for (let i = 0; i < pts.length && !a; i++) {
      for (let j = 0; j < pts.length; j++) {
        const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) / e;
        if (i !== j && d > 60 && d < 250) { a = pts[i]; b = pts[j]; break; }
      }
    }
    if (!a) return;
    window.__relevePos = { x: a.x + 12, y: a.y + 9 };
    window.getTrackingPosition = function () { return window.__relevePos; };
    window.getTrackingPositionEtat = function () { return { confirmee: true, ts: Date.now(), suiviActif: true }; };
    window.startTracking();
    window.itineraireYAller(b.x, b.y, b.nom);
  });
  await page.waitForTimeout(3000);
  await page.evaluate(function () { if (window.ItiGuidage && window.ItiGuidage.rafraichir) window.ItiGuidage.rafraichir(); });
  await page.waitForTimeout(800);
}

// Carte de repli de l'écran d'entrée (Bienvenue refusé : sa feuille ne se charge pas). instance = hash d'instance
// prêté en mémoire, verrou = verrou temporisé posé. 🩸 page.route survit au rechargement : retiré par repliFin.
const HASH_FICTIF = "0".repeat(64);
const RX_BV_CSS = /\/css\/bienvenue\.css(\?.*)?$/;
async function repli(page, mode) {
  await page.route(RX_BV_CSS, function (r) { return r.abort(); });
  await page.evaluate(function (m) {
    if (m.verrou) localStorage.setItem("myktamap_unlock_lock_v1", JSON.stringify({ until: Date.now() + 600000, start: Date.now(), level: 0 }));
    if (m.instance) {
      const KI = window.KtaInstance, orig = KI.charger;
      KI.charger = function () {
        return orig.call(KI).then(function (st) { return Object.assign({}, st, { config: Object.assign({}, st.config, { accessHash: m.hash }) }); });
      };
    }
    window.UnlockGate.ouvrirGate();
  }, Object.assign({ hash: HASH_FICTIF }, mode));
  await page.waitForTimeout(1500);
  if (mode.essai) {
    await page.locator("#kta-unlock-input").fill("1234").catch(function () {});
    await page.locator("#kta-unlock-btn").click({ timeout: 2000 }).catch(function () {});
    await page.waitForTimeout(800);
  }
}
async function repliFin(page) {
  await page.unroute(RX_BV_CSS).catch(function () {});
  await page.evaluate(function () {
    localStorage.removeItem("myktamap_unlock_lock_v1"); localStorage.removeItem("myktamap_unlock_attempts");
  });
}
// Fond d'écran du profil : image unie fabriquée (canvas), retirée à la fermeture.
async function fondEcran(page) {
  await page.evaluate(async function () {
    const cv = document.createElement("canvas"); cv.width = 64; cv.height = 64;
    const cx = cv.getContext("2d"); cx.fillStyle = "#406080"; cx.fillRect(0, 0, 64, 64);
    const blob = await new Promise(function (r) { cv.toBlob(r, "image/png"); });
    await window.UserProfile.setWallpaper(blob);
  });
  await page.waitForTimeout(1500);
}
// État du PIN prêté en localStorage (aucun PIN réel : pas de hash), retiré à la fermeture avec la fenêtre.
async function pinEtat(page, etat) {
  await page.evaluate(function (e) { localStorage.setItem("myktamap_pin_v1", JSON.stringify(e)); }, etat);
}
async function pinFin(page) {
  await page.evaluate(function () {
    const o = document.getElementById("kta-pin-gate-overlay"); if (o) o.remove();
    localStorage.removeItem("myktamap_pin_v1");
  });
}
// Groupe de la barre de gauche ouvert en accordéon : celui dont le tiroir contient `sel`.
async function groupe(page, sel) {
  await page.evaluate(function (s) {
    const b = Array.from(document.querySelectorAll(".leaflet-bar a.kta-group-toggle"))
      .find(function (x) { return x.parentElement && x.parentElement.querySelector(s); });
    if (b) b.click();
  }, sel);
  await page.waitForTimeout(600);
}
// Fenêtre de l'itinéraire, section des évitements dépliée sur demande.
async function itiModale(page, eviter) {
  await appel(page, null, "ouvrirItinerairModal"); await page.waitForTimeout(500);
  if (eviter) {
    await page.evaluate(function () {
      document.querySelectorAll(".kta-iti-avoid-details").forEach(function (d) { d.open = true; });
    });
  }
}
// Champ rempli comme au clavier (événements input et keyup : les recherches écoutent l'un ou l'autre).
async function saisir(page, sel, texte) {
  await page.evaluate(function (a) {
    const el = document.querySelector(a[0]); if (!el) return;
    el.focus(); el.value = a[1];
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, key: "t" }));
  }, [sel, texte]);
  await page.waitForTimeout(700);
}
// Oui des questions ktaConfirm enchaînées (relance, autre intervention en cours).
async function oui(page) {
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(400);
    await page.evaluate(function () { const b = document.getElementById("kta-confirm-oui"); if (b) b.click(); });
  }
  await page.waitForTimeout(600);
}
// Point de session fictif (fiche éditable), retiré à la fermeture de l'écran.
async function pointSession(page) {
  await page.evaluate(function () {
    const l = window.getEditorPoints();
    if (!l.some(function (p) { return p.uid === "pt_releve_s"; })) {
      l.push({ id: "S0", uid: "pt_releve_s", nom: "Point S", x: 1500, y: 1085, tags: ["salle"], level: 0,
        description: "Point de session fictif" });
    }
    window.renderEditorPoints();
  });
  await page.waitForTimeout(500);
}
async function sansPointSession(page) {
  await fermer(page);
  await page.evaluate(function () {
    const l = window.getEditorPoints(), i = l.findIndex(function (p) { return p.uid === "pt_releve_s"; });
    if (i >= 0) l.splice(i, 1);
    window.renderEditorPoints();
  });
}
// Tracé et zone de session fictifs (fiches de note éditables), retirés à la fermeture de l'écran.
async function objetsSession(page) {
  await page.evaluate(function () {
    window.setRoads(window.getRoads().concat([{ uid: "rd_releve_s", type: "principal", level: 0, description: "Note",
      points: [{ x: 1300, y: 1300 }, { x: 1600, y: 1300 }] }]));
    window.setZones(window.getZones().concat([{ uid: "zn_releve_s", type: "inaccessible", level: 0, description: "Note",
      points: [{ x: 1300, y: 1400 }, { x: 1500, y: 1400 }, { x: 1500, y: 1550 }, { x: 1300, y: 1550 }] }]));
    window.renderRoads(); window.renderZones();
  });
  await page.waitForTimeout(600);
}
async function sansObjetsSession(page) {
  await fermer(page);
  await page.evaluate(function () {
    window.setRoads(window.getRoads().filter(function (r) { return r.uid !== "rd_releve_s"; }));
    window.setZones(window.getZones().filter(function (z) { return z.uid !== "zn_releve_s"; }));
    window.renderRoads(); window.renderZones();
  });
}
// Fiche d'un tracé ou d'une zone de session (registre des fiches de utils.js > ktaFicheObjetDe).
async function ficheObjet(page, uid) {
  await page.evaluate(function (u) {
    const o = window.getRoads().concat(window.getZones()).find(function (x) { return x.uid === u; });
    const f = o && window.ktaFicheObjetDe(o);
    if (!f || !f.layer) return;
    const ll = f.layer.getBounds ? f.layer.getBounds().getCenter() : f.layer.getLatLng();
    window.map.setView(ll, window.map.getZoom()); f.layer.openPopup(ll);
  }, uid);
  await page.waitForTimeout(800);
}
// Scénario Secours prêt à lancer : 2 équipes avec parcours (entrée, étape, sortie) sur les points du calque
// fictif.
async function secoursParcours(page, nom, phases) {
  await page.evaluate(function (a) {
    const S = window.SecoursMode, s = S.create(a[0]);
    const g1 = S.addGroupe(s.id, "Équipe 1", 0), g2 = S.addGroupe(s.id, "Équipe 2", 0);
    const pt = function (x, lab, id) { return { x: x, y: 1085, level: 0, label: lab, pointId: id }; };
    S.updateGroupe(s.id, g1.id, { entree: pt(1250, "Point A", "P0"), intermediaires: [pt(1700, "Point B", "P1")],
      sortie: pt(2600, "Point D", "P3"), heureRetour: "00:00", observations: "Observation de test" });
    S.updateGroupe(s.id, g2.id, { entree: pt(1700, "Point B", "P1"), sortie: pt(2150, "Point C", "P2") });
    if (a[1] > 1) S.creerPhase(s.id, "Phase 2", [g2.id]);
    S.ouvrir(s.id);
  }, [nom, phases || 1]);
  await page.waitForTimeout(700);
}
// Lancement par la fenêtre (rôle choisi, première équipe en rôle équipe), l'intervention en cours arrêtée sur accord.
async function secoursLancer(page, role) {
  await action(page, "ouvrir-lancer-modale");
  await page.evaluate(function (r) {
    const radio = document.querySelector("input[name='kta-lancer-role'][value='" + r + "']");
    if (radio) { radio.checked = true; radio.dispatchEvent(new Event("change", { bubbles: true })); }
    const sel = document.getElementById("kta-lancer-equipe-select");
    if (sel && r === "equipe") { sel.disabled = false; sel.selectedIndex = Math.min(1, sel.options.length - 1); }
  }, role);
  await action(page, "confirm-lancer");
  await oui(page);
  await page.waitForTimeout(900);
}
// Accueil après un passage sur la carte : le registre connaît le calage du relevé, la Vue OSM est autorisée.
async function accueilOsm(page) {
  await page.evaluate(function () { try { window.OsmView.setOptedIn(true); } catch (e) { /* indisponible */ } });
  await appel(page, null, "afficherLoader");
  await page.waitForTimeout(3000);
}

const RECHARGER = "recharger";
const c = function (sel) { return async function (p) { await clic(p, sel); }; };
const a = function (obj, fn, args) { return async function (p) { await appel(p, obj, fn, args); }; };

const ACCUEIL = [
  ["accueil", async function () {}],
  ["accueil-config", c("#loaderConfigBtn")],
  ["accueil-config-carte", a(null, "_ouvrirLoaderConfig", ["carte"])],
  ["accueil-config-options", a(null, "_ouvrirLoaderConfig", ["options"])],
  ["accueil-config-privee", a(null, "_ouvrirLoaderConfig", ["privee"])],
  ["accueil-config-systeme", a(null, "_ouvrirLoaderConfig", ["systeme"])],
  ["accueil-theme-confirm", async function (p) {
    await clic(p, "#loaderConfigBtn"); await p.waitForTimeout(500);
    await p.evaluate(function () {
      const cb = document.getElementById("loaderThemeLightCb"); if (!cb) return;
      cb.checked = !cb.checked; cb.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await p.waitForTimeout(600);
  }],
  ["accueil-audit-doc", c("#loaderNetDocBtn")],
  ["accueil-audit-log", c("#loaderNetLogBtn")],
  ["accueil-aide", c("#loaderHelpBtn")],
  ["accueil-carnet", c("#loaderJournalBtn")],
  ["accueil-editeur", c("#loaderTableEditorBtn")],
  ["accueil-editeur-recalage", async function (p) {
    await clic(p, "#loaderTableEditorBtn"); await p.waitForTimeout(400); await clic(p, "#kta-tbl-src-resol");
  }],
  ["accueil-liaisons", c("#loaderLinksMgrBtn")],
  ["accueil-photos", c("#loaderPhotosBtn")],
  ["accueil-generateur", c("#loaderPlannerBtn")],
  ["accueil-import-masse", c("#loaderImportMasseBtn")],
  ["accueil-alertes", c("#loaderAlertBtn")],
  ["accueil-recherche", c("#loaderSearchBtn")],
  ["accueil-profil", c("#kta-loader-profile-bar")],
  ["accueil-meminspector", c("#loaderMemInspectorBtn")],
  ["accueil-depannage", c("#loaderDepannageBtn")],
  ["accueil-horsligne", c("#loaderOfflineHdrBtn")],
  ["accueil-stats", a("StatsGlobales", "ouvrir")],
  ["accueil-raccourcis", a("ShortcutsCheatsheet", "ouvrir")],
  ["accueil-tutoriel", a("Tutorial", "ouvrir")],
  ["accueil-pin", a("MyKTAMapPinLock", "_afficherGateUI", [])],
  ["accueil-alertes-selecteur", a(null, "afficherSelecteurAlertes")],
  ["accueil-unlock-repli", async function (p) { await repli(p, {}); }, repliFin],
  ["accueil-unlock-instance", async function (p) { await repli(p, { instance: true, essai: true }); }, repliFin],
  ["accueil-unlock-verrou", async function (p) { await repli(p, { instance: true, verrou: true }); }, repliFin],
  ["accueil-fond-ecran", fondEcran, async function (p) {
    await p.evaluate(async function () { await window.UserProfile.removeWallpaper(); }); await p.waitForTimeout(800);
  }],
  ["accueil-fond-ecran-profil", async function (p) { await fondEcran(p); await clic(p, "#kta-loader-profile-bar"); },
    async function (p) { await fermer(p); await p.evaluate(async function () { await window.UserProfile.removeWallpaper(); }); }],
  ["accueil-unlock", async function (p) { await p.evaluate(function () { window.UnlockGate.ouvrirGate(); }); await p.waitForTimeout(1500); }],
  ["accueil-readme", a(null, "afficherReadme")],
  // Liste des plans en dossiers, mode sélection, recherche en direct de l'accueil.
  ["accueil-plans-dossiers", async function (p) { await clic(p, "#loaderPlansViewSwitch [data-view='folders']"); },
    async function (p) { await fermer(p); await clic(p, "#loaderPlansViewSwitch [data-view='all']"); }],
  ["accueil-plans-selection", async function (p) {
    await clic(p, "#loaderPlansViewSwitch [data-view='folders']"); await p.waitForTimeout(400);
    await clic(p, "#loaderPlansSelect"); await p.waitForTimeout(400);
    await clic(p, "#allPlansList .kta-plan-row-check, #allPlansList [data-sel-plan]");
  }, async function (p) {
    await fermer(p); await clic(p, "#loaderPlansSelect"); await clic(p, "#loaderPlansViewSwitch [data-view='all']");
  }],
  ["accueil-recherche-direct", async function (p) { await saisir(p, "#loaderSearchInput", "Relev"); },
    async function (p) { await saisir(p, "#loaderSearchInput", ""); }],
  // PIN : chiffres saisis (le dernier visible), essais presque épuisés, biométrie, puis verrou temporisé.
  ["accueil-pin-saisie", async function (p) {
    await pinEtat(p, { attempts: 4, hasBiometric: true, credentialId: "releve" });
    await appel(p, "MyKTAMapPinLock", "_afficherGateUI", []); await p.waitForTimeout(500);
    for (const k of ["1", "2", "3", "4"]) { await p.keyboard.press(k); await p.waitForTimeout(80); }
  }, pinFin, RECHARGER],
  ["accueil-pin-essai-faux", async function (p) {
    await pinEtat(p, { attempts: 3 });
    await appel(p, "MyKTAMapPinLock", "_afficherGateUI", []); await p.waitForTimeout(500);
    for (const k of ["1", "2", "3", "4", "Enter"]) { await p.keyboard.press(k); await p.waitForTimeout(80); }
    await p.waitForTimeout(800);
  }, pinFin, RECHARGER],
  ["accueil-pin-verrou", async function (p) {
    await pinEtat(p, { attempts: 5, lockUntil: Date.now() + 3600000, lockStart: Date.now() });
    await appel(p, "MyKTAMapPinLock", "_afficherLockoutUI", []);
  }, pinFin, RECHARGER]
];

const CARTE = [
  ["carte", async function () {}],
  ["carte-groupes", async function (p) {
    await p.evaluate(function () {
      document.querySelectorAll(".leaflet-bar a.kta-group, .kta-refonte-sidebar .kta-group-btn").forEach(function (x) { try { x.click(); } catch (e) { /* suivant */ } });
    });
  }],
  ["carte-reglages", a(null, "afficherConfig")],
  ["carte-reglages-georef", async function (p) { await appel(p, null, "afficherConfig"); await p.waitForTimeout(400); await clic(p, "#cfg_georef_open"); }],
  ["carte-legende", a(null, "afficherLegende")],
  ["carte-session", c("#kta-refonte-counters-btn")],
  ["carte-aide", a(null, "afficherAide")],
  ["carte-aide-fiche", async function (p) {
    await appel(p, null, "afficherAide"); await p.waitForTimeout(400);
    await p.locator("#kta-aide-modal .kta-aide-row").nth(1).click({ timeout: 2000 }).catch(function () {});
  }],
  ["carte-filtres", a("FilterPanel", "ouvrir")],
  ["carte-export", a(null, "ouvrirExportModal")],
  ["carte-export-session", a(null, "ouvrirExportSessionModal")],
  ["carte-import", a(null, "ouvrirImportChoix")],
  ["carte-recherche", a(null, "ouvrirRecherche")],
  ["carte-itineraire", a(null, "ouvrirItinerairModal")],
  ["carte-stats", a("StatsGlobales", "ouvrir")],
  ["carte-meminspector", a("MemInspector", "ouvrir")],
  ["carte-swinspector", a("SwInspector", "ouvrir")],
  ["carte-raccourcis", a("ShortcutsCheatsheet", "ouvrir")],
  ["carte-carnet", a("JournalUi", "ouvrir")],
  ["carte-rapport", a("SessionReport", "ouvrirModal")],
  ["carte-switcher", a(null, "togglePlanSwitcher")],
  ["carte-tracker", a(null, "ouvrirMenuTracker")],
  ["carte-aide-ia", a(null, "afficherModaleAideIA")],
  ["carte-logs", a(null, "afficherLogsDebug")],
  ["carte-maj", a(null, "afficherModaleUpdateDispo")],
  ["carte-import-sig", a(null, "afficherImporterSig")],
  ["carte-import-gpx", a(null, "afficherImporterGpx")],
  ["carte-import-image", a(null, "afficherImporterImage")],
  ["carte-traces", a(null, "toggleRoadMode")],
  ["carte-zones", a(null, "toggleZoneMode")],
  ["carte-structures", a(null, "toggleStructureMode")],
  ["carte-popup", async function (p) { await popup(p, 0); }],
  ["carte-popup-2", async function (p) { await popup(p, 3); }],
  ["carte-popup-trace", async function (p) { await popup(p, 0, true); }],
  ["carte-filtres-modifies", async function (p) {
    await appel(p, "FilterPanel", "ouvrir"); await p.waitForTimeout(500);
    await p.evaluate(function () {
      const cb = document.querySelector("#kta-fp-modal input[type=checkbox][id^='kta-fp-tag-']"); if (cb) cb.click();
      const t = document.querySelectorAll("#kta-fp-modal .kta-fp-section-titre"); if (t[0]) t[0].click();
      const chip = document.querySelector("#kta-fp-modal .kta-fp-chip"); if (chip) chip.click();
    });
  }],
  ["carte-itineraire-calcule", itineraire],
  ["carte-itineraire-modale-calcule", a(null, "ouvrirItinerairModal")],
  ["carte-alerte-urgence", async function (p) { await alerte(p, "emergency"); }],
  ["carte-alerte-attention", async function (p) { await alerte(p, "warning"); }],
  ["carte-alerte-info", async function (p) { await alerte(p, "info"); }],
  ["carte-kta-alerte", async function (p) { await p.evaluate(function () { window.ktaAlerte("Message de test."); }); }],
  ["carte-kta-alerte-erreur", async function (p) { await p.evaluate(function () { window.ktaAlerte("Erreur de test.", { type: "erreur" }); }); }],
  ["carte-kta-confirm", async function (p) { await p.evaluate(function () { window.ktaConfirm("Confirmer le test ?").catch(function () {}); }); }],
  ["carte-cgu", a("LegalGate", "ouvrirConsultation")],
  ["carte-boussole", a("CompassWidget", "openFull")],
  ["carte-nord", a(null, "openNorthCalibrationPicker")],
  ["carte-voix-aide", a("VoiceCommand", "afficherAide")],
  ["carte-osm", async function (p) {
    await p.evaluate(function () { try { window.OsmView.setOptedIn(true); window.OsmView.open(); } catch (e) { /* indisponible */ } });
    await p.waitForTimeout(2500);
  }],
  ["carte-histoire-pdf", a("ModeHistoire", "openTab", ["pdf"])],
  ["carte-histoire-note", a("ModeHistoire", "openTab", ["note"])],
  ["carte-meminspector-crash", async function (p) {
    await p.evaluate(async function () {
      await window.CrashReports.saveCrash({ ageSec: 42, planId: "test" });
      await window.CrashReports.saveCrash({ ageSec: 7, planId: null });
      window.MemInspector.ouvrir();
    });
    await p.waitForTimeout(2000);
  }],
  ["carte-profil-export", async function (p) { await appel(p, "ProfileExportImport", "ouvrirExportModale"); await p.waitForTimeout(1200); }],
  ["carte-profil-import", async function (p) {
    await p.evaluate(async function () {
      const P = window.ProfileExportImport, prof = await P.buildProfile();
      P.ouvrirImportModale(new File([JSON.stringify(prof)], "profil.json", { type: "application/json" }));
    });
    await p.waitForTimeout(1500);
  }],
  ["carte-sortie", async function (p) { await appel(p, "Journal", "demarrer"); await p.waitForTimeout(500); await appel(p, "JournalUi", "ouvrir"); }],
  ["carte-histoire", a("ModeHistoire", "open")],
  ["carte-secours-liste", async function (p) { await p.evaluate(function () { window.SecoursMode.create("Scénario A"); window.SecoursMode.ouvrir(); }); }],
  ["carte-secours-edit", async function (p) { await secoursPret(p, "Scénario B"); }],
  ["carte-secours-creer", async function (p) { await appel(p, "SecoursMode", "ouvrir"); await p.waitForTimeout(400); await action(p, "new-scenario"); }],
  ["carte-secours-lancer", async function (p) { await secoursPret(p, "Scénario L"); await action(p, "ouvrir-lancer-modale"); }],
  ["carte-secours-phase", async function (p) { await secoursPret(p, "Scénario P"); await action(p, "add-phase"); }],
  ["carte-secours-live", async function (p) {
    await secoursPret(p, "Scénario V"); await action(p, "ouvrir-lancer-modale"); await action(p, "confirm-lancer");
    await p.evaluate(function () { const b = document.getElementById("kta-confirm-oui"); if (b) b.click(); });
    await p.waitForTimeout(800);
  }],
  ["carte-secours-live-rapport", async function (p) { await secoursActif(p); await action(p, "live-rapport"); }],
  ["carte-secours-live-details", async function (p) { await secoursActif(p); await action(p, "live-op-details"); }],
  ["carte-retour-accueil", async function (p) { await appel(p, null, "afficherLoader"); await p.waitForTimeout(1500); }, chargerPlan],
  ["carte-secours", a("SecoursMode", "ouvrir")],
  ["carte-perdu", a("LostMode", "open")],
  ["carte-urgence", a("EmergencyMode", "activer"), a("EmergencyMode", "desactiver")],
  ["carte-vue3d", async function (p) { await clic(p, ".kta-vue3d-ctrl a"); await p.waitForTimeout(8000); },
    async function (p) { await appel(p, "KtaVue3D", "fermer"); await p.waitForTimeout(800); }],
  ["carte-osm-popup", async function (p) {
    await p.evaluate(function () { try { window.OsmView.setOptedIn(true); window.OsmView.open(); } catch (e) { /* indisponible */ } });
    await p.waitForTimeout(2500);
    await p.locator("#kta-osm-view-overlay .leaflet-marker-icon, #kta-osm-view-overlay .leaflet-interactive").first()
      .click({ timeout: 2000, force: true }).catch(function () {});
    await p.waitForTimeout(600);
  }],
  // ── Panneaux de groupe (menus d'outils, mode actif, sous-actions d'urgence) ──
  ["carte-outils-traces", a(null, "ktaOuvrirOutils", ["traces"])],
  ["carte-outils-zones", a(null, "ktaOuvrirOutils", ["zones"])],
  ["carte-outils-structures", a(null, "ktaOuvrirOutils", ["structures"])],
  ["carte-outils-sol", a(null, "ktaOuvrirOutils", ["sol"])],
  ["carte-outils-tracker", a(null, "ktaOuvrirOutils", ["tracker"])],
  ["carte-outils-edition", a(null, "ktaOuvrirOutils", ["edition"])],
  ["carte-outils-mesure", a(null, "ktaOuvrirOutils", ["mesure"])],
  ["carte-outils-mode-actif", async function (p) {
    await appel(p, null, "ktaOuvrirOutils", ["traces"]); await p.waitForTimeout(500);
    await clic(p, ".kta-group-flyout .kta-group-flyout-btn[data-type-action]");
    await p.waitForTimeout(500);
    await appel(p, null, "ktaOuvrirOutils", ["traces"]);
  }, async function (p) { await fermer(p); await appel(p, null, "toggleRoadMode"); }],
  // ── Fiches en édition (point, tracé et zone de session) ──
  ["carte-fiche-ajout", async function (p) {
    await p.evaluate(function () { window.afficherFormulaire(1500, 1200); });
  }],
  ["carte-fiche-session", async function (p) { await pointSession(p); await popup(p, 0); }, sansPointSession],
  ["carte-fiche-session-edition", async function (p) {
    await pointSession(p);
    await p.evaluate(function () {
      const pt = window.getEditorPoints().find(function (x) { return x.uid === "pt_releve_s"; });
      if (pt) window.afficherFormulaire(pt.x, pt.y, pt);
    });
  }, sansPointSession],
  ["carte-fiche-trace", async function (p) { await objetsSession(p); await ficheObjet(p, "rd_releve_s"); },
    sansObjetsSession],
  ["carte-fiche-zone", async function (p) { await objetsSession(p); await ficheObjet(p, "zn_releve_s"); },
    sansObjetsSession],
  // ── Itinéraire : recherche d'étape, évitements, feuille de route, profil, sortie d'urgence ──
  ["carte-iti-recherche", async function (p) {
    await itiModale(p); await saisir(p, "#kta-iti-search-input", "Point");
  }],
  ["carte-iti-recherche-vide", async function (p) {
    await itiModale(p); await saisir(p, "#kta-iti-search-input", "zzzz");
  }],
  ["carte-iti-eviter", async function (p) {
    await itiModale(p, true);
    await saisir(p, "#kta-iti-avoid-search-input", "Point");
    await clic(p, "#kta-iti-avoid-search-results .kta-iti-search-result, #kta-iti-avoid-search-results [data-idx]");
    await saisir(p, "#kta-iti-avoid-search-input", "Point");
  }],
  ["carte-iti-calcule-feuille", async function (p) {
    await itineraire(p); await itiModale(p); await clic(p, "#kta-iti-feuille");
  }],
  ["carte-iti-calcule-profil", async function (p) { await itiModale(p); await clic(p, "#kta-iti-profil"); }],
  ["carte-sortie-urgence", async function (p) {
    await itineraire(p); await appel(p, "SortieUrgence", "declencher"); await p.waitForTimeout(1500);
  }],
  ["carte-sortie-urgence-alternatives", async function (p) {
    await appel(p, "SortieUrgence", "declencher"); await p.waitForTimeout(1500);
    await clic(p, "[data-sortie-action='alternatives']");
  }],
  // ── Secours : phases, trois rôles en intervention, suivi des retours, choix d'un point, affectation ──
  ["carte-secours-phases", async function (p) { await secoursParcours(p, "Scénario M", 2); }],
  ["carte-secours-live-equipe", async function (p) {
    await secoursParcours(p, "Scénario E"); await secoursLancer(p, "equipe");
  }],
  ["carte-secours-live-equipe-statut", async function (p) {
    await secoursActif(p); await action(p, "live-set-statut"); await action(p, "live-next");
  }],
  ["carte-secours-live-secouriste", async function (p) {
    await secoursParcours(p, "Scénario S"); await secoursLancer(p, "secouriste");
    await p.evaluate(function () {
      const ta = document.querySelector(".kta-secours-sub-modal textarea, #kta-secours-modal textarea");
      if (ta) { ta.value = "Note de test"; ta.dispatchEvent(new Event("input", { bubbles: true })); }
    });
    await action(p, "sec-add-note");
  }],
  ["carte-secours-live-operateur", async function (p) {
    await secoursParcours(p, "Scénario O", 2); await secoursLancer(p, "operateur");
    await p.evaluate(function () {
      const S = window.SecoursMode, s = S.list().find(function (x) { return x.execution && x.execution.active; });
      if (!s) return;
      S.marquerSuivi(s.id, s.groupes[0].id, "departAt"); S.marquerSuivi(s.id, s.groupes[0].id, "rappelAt");
      S.marquerSuivi(s.id, s.groupes[1].id, "departAt"); S.marquerSuivi(s.id, s.groupes[1].id, "rentreeAt");
      S.ouvrir(s.id);
    });
  }],
  ["carte-secours-live-overlay", async function (p) { await secoursActif(p); await action(p, "toggle-overlay"); }],
  ["carte-secours-pick", async function (p) {
    await p.evaluate(function () {
      const pts = window.getAllEmbeddedPoints ? window.getAllEmbeddedPoints() : [];
      pts.slice(0, 2).forEach(function (q) {
        try { window.toggleFavoriPoint(q.id, q.x, q.y, q.nom, (q.tags || [])[0], "releve", "Calque fictif", q.uid); }
        catch (e) { /* suivant */ }
      });
    });
    await secoursParcours(p, "Scénario K");
    await p.evaluate(function () {
      const t = document.querySelector("[data-action='toggle-groupe']"); if (t) t.click();
    });
    await p.waitForTimeout(500);
    await action(p, "pick-waypoint");
    await saisir(p, "#kta-secours-pick-search", "Point");
  }],
  ["carte-secours-assign", async function (p) {
    await secoursParcours(p, "Scénario T");
    await p.evaluate(function () {
      const q = (window.getAllEmbeddedPoints ? window.getAllEmbeddedPoints() : [])[0];
      if (q) window.SecoursMode.ouvrirAssignerModale(q, "Calque fictif");
    });
  }],
  ["carte-secours-contexte", async function (p) {
    await p.evaluate(function () {
      const S = window.SecoursMode;
      const s = S.creerDepuisLostMode({ lastKnownPos: { x: 1700, y: 1085, level: 0, label: "Point B" },
        elapsedMinutes: 30, speedKmH: 2, radiusMeters: 40, clues: "Indice de test" });
      if (s) S.ouvrir(s.id);
    });
  }],
  ["carte-secours-recherche-assign", async function (p) {
    await secoursParcours(p, "Scénario R"); await appel(p, null, "ouvrirRecherche"); await p.waitForTimeout(500);
    await saisir(p, "#kta-search-input, .kta-search-input-wrap input", "Point");
  }],
  // ── Barre de gauche en accordéon, mesure, carte tournée, boussole, recherche GPS, sortie de terrain ──
  ["carte-groupe-accordeon", async function (p) { await groupe(p, "a.kta-sub + a.kta-sub"); }],
  ["carte-mesure", async function (p) {
    await p.evaluate(function () {
      window.setMeasurePoints([{ x: 1250, y: 1125 }, { x: 1800, y: 1125 }, { x: 2000, y: 1450 }]);
    });
    await p.waitForTimeout(500);
  }, async function (p) { await fermer(p); await p.evaluate(function () { window.setMeasurePoints([]); }); }],
  ["carte-rotation", async function (p) {
    await appel(p, "MapBearing", "setManuel", [30]); await p.waitForTimeout(800);
  },
    async function (p) { await fermer(p); await appel(p, "MapBearing", "remettreNord"); await p.waitForTimeout(500); }],
  ["carte-boussole-widget", a("CompassWidget", "show"), a("CompassWidget", "hide")],
  ["carte-recherche-gps", async function (p) {
    await appel(p, null, "ouvrirRecherche"); await p.waitForTimeout(500);
    await saisir(p, "#kta-search-input, .kta-search-input-wrap input", "0.003, 0.004");
  }],
  ["carte-iti-eviter-vide", async function (p) {
    await itiModale(p, true); await saisir(p, "#kta-iti-avoid-search-input", "zzzz");
  }],
  ["carte-iti-guidage-feuille", async function (p) {
    await itineraire(p);
    await p.evaluate(function () {
      const r = window.getRoads().find(function (x) { return x && x.type === "itinerary"; });
      if (r && window.ItiGuidage) window.ItiGuidage.ouvrirFeuilleDeRoute(r);
    });
  }],
  ["carte-export-session-pleine", async function (p) {
    await pointSession(p); await objetsSession(p); await appel(p, null, "ouvrirExportSessionModal");
  }, async function (p) { await sansObjetsSession(p); await sansPointSession(p); }],
  ["carte-carnet-fiche", async function (p) {
    await p.evaluate(async function () {
      const J = window.Journal;
      if (!J.getCurrent()) J.demarrer();
      await J.cloturer();
      const l = await J.list(); const r = l && l[0];
      if (r) await window.JournalUi.ouvrirFiche(r.id);
    });
    await p.waitForTimeout(1200);
  }],
  // Derniers : l'accueil reste affiché (pas de retour à la carte).
  ["accueil-osm", accueilOsm],
  ["accueil-osm-popup", async function (p) {
    await accueilOsm(p);
    await p.locator("#ktaOsmHomeMap .leaflet-interactive").first().click({ timeout: 2000, force: true }).catch(function () {});
    await p.waitForTimeout(600);
  }],
  ["accueil-osm-filtres", async function (p) { await accueilOsm(p); await clic(p, "#ktaOsmHomeFiltersBtn"); await p.waitForTimeout(800); }],
  ["accueil-osm-plein-ecran", async function (p) {
    await accueilOsm(p); await appel(p, "OsmHomePreview", "openFullScreen"); await p.waitForTimeout(1500);
  }, async function (p) { await appel(p, "OsmHomePreview", "openFullScreen"); }]
];

function liste() {
  const l = [];
  const ecran = function (phase, e) {
    return { phase: phase, nom: e[0], go: e[1], ferme: e[2], recharger: e[3] === RECHARGER };
  };
  ACCUEIL.forEach(function (e) { l.push(ecran("accueil", e)); });
  l.push({ phase: "plan", nom: "__plan__" });
  CARTE.forEach(function (e) { l.push(ecran("carte", e)); });
  return l;
}

module.exports = { liste, chargerPlan, fermer };
