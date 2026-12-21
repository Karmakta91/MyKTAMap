#!/usr/bin/env node
/* eslint-disable no-console */
// =====================================================================
// check-extensions.js — BLOQUANT (pré-commit) : points d'extension `js/ktaExtensions.js` (contrat :
// docs/architecture/community-server-line.md §3). Le vrai module tourne dans un `vm` (faux localStorage,
// faux fetch qui COMPTE ses appels) ; le câblage est vérifié sur les fichiers réels.
// 🔒 Ne doit JAMAIS arriver :
//   1. une prise de PERMISSION (gate, import, export) qui échoue et laisse passer ;
//   2. une gate déléguée en échec qui retombe sur la gate community (ouvrirait une instance privée) ;
//   3. une requête hors des états permis ou vers une autre origine (le garde est au goulot ou n'est rien) ;
//   4. un module chargé sur une instance OFF (myktamap.fr) — règle E ;
//   5. une prise sans extension qui change quoi que ce soit (no-op) ;
//   6. des caches de modules vidés à chaque release community, ou un module greffé précaché par community.
// =====================================================================
"use strict";

const fs = require("fs");
const vm = require("vm");

let ko = 0;
const t = (n, c) => { console.log((c ? "✅" : "❌") + " " + n); if (!c) ko++; };
const lire = (f) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");

// `extra` : globales posées AVANT l'exécution du module (navigator, Notification…), pour les prises qui s'y branchent
// au chargement.
function nouveauContexte(licence, extra) {
  const store = {};
  const appelsFetch = [];
  const scripts = [], elements = [];
  const w = {
    console: { log() {}, warn() {}, error() {} },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    document: { readyState: "complete", getElementById: () => null, addEventListener() {},
                createElement: () => { const e = { set src(v) { scripts.push(v); e._src = v; } }; elements.push(e); return e; },
                head: { appendChild() {} } },
    MyKTAMapProLicense: { isPro: () => !!licence, getSource: () => licence || null },
    CustomEvent: function (type, init) { this.type = type; this.detail = init && init.detail; },
    // Écouteurs et événements gardés (section réseau) ; `w._fetch` remplace le réseau pour un test.
    _ecoutes: {}, _emis: [],
    addEventListener(type, fn) { (w._ecoutes[type] = w._ecoutes[type] || []).push(fn); },
    dispatchEvent(e) { w._emis.push(e && e.type); return true; },
    fetch: (url, init) => { appelsFetch.push(url); appelsFetch.dernierInit = init;
                            return w._fetch ? w._fetch(url, init) : Promise.resolve({ ok: true, url: url }); },
    URL: URL, Headers: Headers, Promise: Promise, setTimeout: setTimeout, clearTimeout: clearTimeout
  };
  w.window = w;
  Object.assign(w, extra || {});
  const ctx = vm.createContext(w);
  vm.runInContext("var localStorage = window.localStorage, document = window.document, CustomEvent = window.CustomEvent," +
                  " console = window.console, fetch = window.fetch;", ctx);
  vm.runInContext(lire("js/ktaExtensions.js"), ctx, { filename: "ktaExtensions.js" });
  return { K: w.KtaExtensions, w, appelsFetch, scripts, elements };
}
const ON = { serverConnection: { state: "on", api: "https://api.exemple.org", modules: ["pro/m.js"] } };

(async function () {
  // ── 1. DÉCLARATION ──────
  {
    const { K } = nouveauContexte(null);
    t("API exposée : register, signaler, chargerModules, requete, permissions, gate, plans, journal, effacement, secours",
      ["register", "signaler", "chargerModules", "requete", "importAutorise", "exportAutorise", "gateDeleguee",
       "listerPlansExtension", "chargerPlanExtension", "publierPlan", "changementsDepuis", "effacerDonneesExtension", "secoursAppliquer"]
        .every((f) => typeof K[f] === "function") && K.API_VERSION === 1);
    t("déclaration sans nom refusée", K.register({ apiVersion: 1 }) === false);
    t("🩸 apiVersion inconnue refusée (une incompatibilité se signale, elle ne casse pas en silence)", K.register({ nom: "x", apiVersion: 2 }) === false);
    t("déclaration valide acceptée", K.register({ nom: "x", apiVersion: 1 }) === true);
    t("double déclaration refusée", K.register({ nom: "x", apiVersion: 1 }) === false);
  }

  // ── 2. SANS EXTENSION : RIEN NE CHANGE ──────
  {
    const { K } = nouveauContexte(null);
    t("sans extension : import autorisé, export autorisé (aucune prise ne ferme rien)", K.importAutorise() === true && K.exportAutorise("p") === true);
    t("sans extension : pas de gate déléguée", K.gateDeleguee() === null);
    t("sans extension : aucun plan d'extension", (await K.listerPlansExtension()).length === 0);
  }

  // ── 3. PERMISSIONS : UNE ERREUR = REFUS ──────
  {
    const { K } = nouveauContexte(null);
    K.register({ nom: "pannes", apiVersion: 1, importAutorise() { throw new Error("panne"); }, exportAutorise() { throw new Error("panne"); } });
    t("🩸 importAutorise qui échoue → REFUS", K.importAutorise() === false);
    t("🩸 exportAutorise qui échoue → REFUS", K.exportAutorise("p") === false);
    const c2 = nouveauContexte(null);
    c2.K.register({ nom: "mou", apiVersion: 1, importAutorise() { return "oui"; } });
    t("🩸 permission qui ne rend pas exactement true → refus", c2.K.importAutorise() === false);
    const c3 = nouveauContexte(null);
    c3.K.register({ nom: "gate", apiVersion: 1, gate: { ouvrir() { return Promise.reject(new Error("serveur KO")); } } });
    let rejete = false;
    try { await c3.K.gateDeleguee(); } catch (e) { rejete = true; }
    t("🩸 gate déléguée en échec → la promesse REJETTE (l'appelant n'ouvre rien)", rejete);
    // Conditions d'utilisation à l'entrée : avantEntree transmis tel quel, rien d'autre ; sans lui, un objet vide.
    const c4 = nouveauContexte(null);
    let recu = null;
    c4.K.register({ nom: "gate", apiVersion: 1, gate: { ouvrir(o) { recu = o; return Promise.resolve(); } } });
    const avant = function () { return Promise.resolve(true); };
    await c4.K.gateDeleguee({ avantEntree: avant, autre: 1 });
    t("gate déléguée : opts.avantEntree transmis à ouvrir(), seul", !!recu && recu.avantEntree === avant &&
      Object.keys(recu).length === 1);
    await c4.K.gateDeleguee();
    t("gate déléguée sans avantEntree : ouvrir({}) (rien à poser)", !!recu && Object.keys(recu).length === 0);
  }

  // ── 3 bis. EXPORT LIMITÉ À SES AJOUTS ({ auteur }) ──────
  {
    const avec = (v) => { const c = nouveauContexte(null); c.K.register({ nom: "e", apiVersion: 1, exportAutorise: () => v }); return c; };
    const { K, w } = avec({ auteur: " Alice " });
    t("export limité : exportAutorise reste un REFUS pour qui ne sait pas filtrer (profil, calque)", K.exportAutorise("ext_p") === false);
    t("export limité : exportLimite rend le pseudo (nettoyé)", K.exportLimite("ext_p") === "Alice");
    w._currentLoadedPlanId = "ext_p";
    t("🔒 goulot : sans limitePermise → refusé (conversion, export du calque)", w.ktaExportPlanRefuse() === true);
    t("goulot : avec limitePermise → passe (complet, avancé)", w.ktaExportPlanRefuse({ limitePermise: true }) === false);
    t("ktaExportLimite : le pseudo du plan ouvert", w.ktaExportLimite() === "Alice");
    const tout = avec(true);
    tout.w._currentLoadedPlanId = "ext_p";
    t("true = tout : exportLimite null, rien de refusé", tout.K.exportLimite("ext_p") === null && tout.w.ktaExportPlanRefuse() === false);
    const refus = avec(false);
    refus.w._currentLoadedPlanId = "ext_p";
    t("false = refus, même avec limitePermise",
      refus.w.ktaExportPlanRefuse({ limitePermise: true }) === true && refus.w.ktaExportLimite() === null);
    const formes = [{ auteur: "" }, { auteur: "   " }, { auteur: 5 }, { auteur: "x", tout: true }, ["x"], "x", 1, null,
      Object.create({ auteur: "x" })];
    t("🔒 toute autre forme ({ auteur: '' }, autre clé, tableau, texte, nombre, prototype) → REFUS",
      formes.every((v) => { const c = avec(v); c.w._currentLoadedPlanId = "ext_p";
        return c.K.exportAutorise("ext_p") === false && c.K.exportLimite("ext_p") === null &&
          c.w.ktaExportPlanRefuse({ limitePermise: true }) === true; }));
    const panne = nouveauContexte(null);
    panne.K.register({ nom: "p", apiVersion: 1, exportAutorise() { throw new Error("x"); } });
    panne.w._currentLoadedPlanId = "ext_p";
    t("🩸 prise en erreur → refus, même avec limitePermise", panne.w.ktaExportPlanRefuse({ limitePermise: true }) === true);
    const SE = lire("js/sessionExporter.js"), CSE = lire("js/calqueSession.js"), FPN = lire("js/filterPanel.js");
    t("modal d'export : limite permise pour Complet et Avancé seulement, jamais la conversion",
      SE.indexOf('window.ktaExportPlanRefuse({ limitePermise: tab !== "conversion" })') > 0 &&
      SE.indexOf('_auteurImpose = ((tab === "full" || tab === "advanced") && typeof window.ktaExportLimite === "function")') > 0);
    t("🔒 modal d'export limité : auteur imposé, select désactivé, mention, copies de calque jamais retenues",
      SE.indexOf("(_auteurImpose ? ' disabled' : '')") > 0 && SE.indexOf('t("export.filtre.impose")') > 0 &&
      SE.indexOf("if (o._srcCalque !== undefined || _auteurDe(o) !== _auteurImpose) return false;") > 0 &&
      SE.indexOf('if (!_auteurImpose) _filtre.auteur = e.target.value') > 0 &&
      SE.indexOf('_filtre = { du: "", au: "", auteur: _auteurImpose || "" };') > 0);
    t("🔒 export limité : ni traces ni liaisons, photos des seuls points retenus",
      /if \(_auteurImpose\) \{\n\s*delete session\.tombstones;\n\s*delete session\.interPlanLinks;/.test(SE) &&
      SE.indexOf("_collecterPhotosPlan(idsPhotos)") > 0 && SE.indexOf("function _idsPhotosRetenues(points)") > 0);
    t("🔒 export d'un calque rapatrié : droit d'exporter TOUT le plan (goulot sans limitePermise)",
      /window\.ktaExportPlanRefuse\(\)\) \{\n\s*return \{ ok: false, code: "exportRefuse" \};/.test(CSE) &&
      FPN.indexOf('r.code === "exportRefuse") return Promise.resolve(false)') > 0);
  }

  // ── Réseau perdu / revenu ──────
  // 🩸 L'état suit le réseau en continu : établi au démarrage seulement, l'accueil afficherait
  // « connectée » hors réseau et l'ouverture d'un plan d'extension attendrait sans fin.
  {
    const c = nouveauContexte("server");
    c.K.appliquerConfig(ON, true);
    c.K.signaler("on");
    const ev = (type) => (c.w._ecoutes[type] || []).forEach((f) => f({ type: type }));
    ev("offline");
    t("📶 réseau coupé (événement offline) → « down » tout de suite, sans attendre le module", c.K.etat().etat === "down");
    let refus = false;
    try { await c.K.requete("/v1/x"); } catch (e) { refus = true; }
    t("📶 réseau coupé : la garde refuse avant tout envoi (l'accueil rouvre la copie gardée)", refus && c.appelsFetch.length === 0);
    ev("online");
    t("📶 réseau revenu → les modules sont prévenus (mktm:reseau-retour) pour sonder le serveur",
      c.w._emis.indexOf("mktm:reseau-retour") >= 0 && c.K.etat().etat === "on");

    const d = nouveauContexte("server");
    d.K.appliquerConfig(ON, true);
    d.K.signaler("on");
    d.w._fetch = () => Promise.reject(new TypeError("Load failed"));
    try { await d.K.requete("/v1/x"); } catch (e) { /* attendu */ }
    t("🩸 📶 un échec réseau isolé ne passe PAS en « down » (sinon la garde bloque tout jusqu'à la sonde suivante)",
      d.K.etat().etat === "on");
    const e2 = nouveauContexte("server");
    e2.K.appliquerConfig(ON, true);
    e2.K.signaler("on");
    e2.w._fetch = () => { const x = new Error("annulée"); x.name = "AbortError"; return Promise.reject(x); };
    try { await e2.K.requete("/v1/x"); } catch (e) { /* attendu */ }
    t("📶 annulation volontaire (AbortError : délai, veilleur) → l'état ne bouge pas", e2.K.etat().etat === "on");
    const off = nouveauContexte(null);
    (off.w._ecoutes.offline || []).forEach((f) => f({ type: "offline" }));
    t("📶 instance OFF : couper le réseau ne fabrique pas un « down »", off.K.etat().etat === "off");

    // signal transmis à la source de plans (le veilleur de l'accueil annule par lui)
    const p = nouveauContexte("server");
    let recu = null;
    p.K.register({ nom: "src", apiVersion: 1, plans: { lister: () => [], charger: (id, o) => { recu = o; return Promise.resolve("blob"); } } });
    const sig = { aborted: false };
    await p.K.chargerPlanExtension("a", { signal: sig, progression() {} });
    t("📶 chargerPlanExtension transmet opts.signal à l'extension", recu && recu.signal === sig);
  }

  // ── Veilleur d'inactivité de l'accueil : EXÉCUTÉ (délais réduits), pas seulement lu ──────
  {
    const HL = lire("js/homeLoader.js");
    const i = HL.indexOf("const _VEILLE_DEBUT_MS"), j = HL.indexOf("const _horsLigne");
    const src = (i >= 0 && j > i) ? HL.slice(i, j).replace("_VEILLE_DEBUT_MS = 15000", "_VEILLE_DEBUT_MS = 40")
      .replace("_VEILLE_INACTIF_MS = 20000", "_VEILLE_INACTIF_MS = 60") : "";
    t("⏱️ veilleur trouvé, délais de 15 s (départ) et 20 s (inactivité)",
      /_VEILLE_DEBUT_MS = 15000, _VEILLE_INACTIF_MS = 20000/.test(HL) && src.length > 0);
    const ctx = vm.createContext({ setTimeout, clearTimeout, AbortController, Promise, Error });
    vm.runInContext(src + "; this.V = _veilleurTelechargement;", ctx);
    const v1 = ctx.V();
    let code = null;
    try { await v1.course(new Promise(() => {})); } catch (e) { code = e.code; }
    t("⏱️ rien reçu → abandon (INACTIF) au lieu d'attendre sans fin, requête annulée", code === "INACTIF" && v1.signal.aborted);
    const v2 = ctx.V();
    let ok = null;
    const lent = new Promise((r) => {
      let n = 0;
      const tic = setInterval(() => { v2.toucher(); if (++n === 8) { clearInterval(tic); r("fini"); } }, 25);
    });
    try { ok = await v2.course(lent); } catch (e) { ok = e.code; }
    v2.arreter();
    t("⏱️ téléchargement lent mais vivant (200 ms > délai, des octets toutes les 25 ms) → jamais coupé", ok === "fini");
    t("⏱️ branches ZIP et ☁️ : veilleur + rien tenté hors ligne + message « connexion perdue »",
      (HL.match(/veille\.course\(/g) || []).length === 2 && (HL.match(/_horsLigne\(\)/g) || []).length === 2 &&
      /zipIndex\.coupe/.test(HL) && /ext\.chargement\.coupe/.test(HL) && /signal: veille\.signal/.test(HL));
  }

  // ── 4. GARDE DES REQUÊTES ──────
  {
    const off = nouveauContexte(null);
    let refus = false;
    try { await off.K.requete("/v1/x"); } catch (e) { refus = true; }
    t("🩸 instance OFF : requete refuse AVANT tout envoi (aucun fetch)", refus && off.appelsFetch.length === 0);

    const lic = nouveauContexte(null);
    lic.K.appliquerConfig(ON, true);   // « on » sans licence → licence
    refus = false;
    try { await lic.K.requete("/v1/x"); } catch (e) { refus = true; }
    t("« on » sans licence : refus, aucun fetch", refus && lic.appelsFetch.length === 0);

    const cfg = nouveauContexte("server");
    cfg.K.appliquerConfig(ON, true);
    t("« on » + licence serveur → état configurée", cfg.K.etat().etat === "configuree");
    await cfg.K.requete("/v1/sante");
    t("requête vers l'API déclarée : part", cfg.appelsFetch.length === 1 && cfg.appelsFetch[0] === "https://api.exemple.org/v1/sante");
    const ini = cfg.appelsFetch.dernierInit || {};
    t("🩸 la requête est marquée X-Kta-Ext et sans cache (le SW ne la mettra jamais en cache)",
      ini.cache === "no-store" && ini.headers && typeof ini.headers.get === "function" && ini.headers.get("X-Kta-Ext") === "1");
    refus = false;
    try { await cfg.K.requete("https://ailleurs.example.net/x"); } catch (e) { refus = true; }
    t("🩸 requête vers une AUTRE origine : refusée", refus && cfg.appelsFetch.length === 1);
    cfg.K.signaler("down");
    t("signaler(\"down\") sur une instance configurée → injoignable", cfg.K.etat().etat === "down");
    refus = false;
    try { await cfg.K.requete("/v1/x"); } catch (e) { refus = true; }
    t("injoignable : rien ne part…", refus && cfg.appelsFetch.length === 1);
    await cfg.K.requete("/v1/sante", { sonde: true });
    t("…sauf une sonde (pour détecter le retour du serveur)", cfg.appelsFetch.length === 2);
    cfg.K.signaler("on");
    t("signaler(\"on\") → connectée", cfg.K.etat().etat === "on");
    // licence REFUSÉE par le serveur : état « licence » + sa raison, jamais « down ».
    cfg.K.signaler("licence", "expiree");
    t("🩸 signaler(\"licence\", raison) → état « licence » avec la raison du serveur",
      cfg.K.etat().etat === "licence" && cfg.K.etat().raison === "expiree");
    t("signaler(<inconnu>) refusé, l'état ne bouge pas",
      cfg.K.signaler("ouvert") === false && cfg.K.etat().etat === "licence");
    cfg.K.signaler("on");
    t("signaler(\"on\") après un refus de licence → connectée", cfg.K.etat().etat === "on" && cfg.K.etat().raison !== "expiree");

    const off2 = nouveauContexte("server");
    off2.K.appliquerConfig({}, true);
    off2.K.signaler("on");
    t("🩸 un signal ne rallume JAMAIS une instance OFF", off2.K.etat().etat === "off");
  }

  // ── 4 bis. API « MÊME SITE » (/api/) ──────
  {
    const rel = nouveauContexte("server");
    rel.w.location = { origin: "https://club.exemple.org", href: "https://club.exemple.org/index.html" };
    rel.K.appliquerConfig({ serverConnection: { state: "on", api: "/api/", modules: ["pro/m.js"] } }, true);
    t("api « /api/ » acceptée (état configurée)", rel.K.etat().etat === "configuree");
    await rel.K.requete("health");
    t("requête résolue à l'adresse de l'app (localhost, IP ou domaine : peu importe)",
      rel.appelsFetch.length === 1 && rel.appelsFetch[0] === "https://club.exemple.org/api/health", rel.appelsFetch[0]);
    let refus = false;
    try { await rel.K.requete("https://autre.exemple.org/api/x"); } catch (e) { refus = true; }
    t("🩸 api même site : une adresse d'un AUTRE site reste refusée", refus && rel.appelsFetch.length === 1);
  }

  // ── 5. CHARGEUR DE MODULES (règle E) ──────
  {
    const off = nouveauContexte("server");
    off.K.appliquerConfig({}, true);
    const r = await off.K.chargerModules();
    t("🩸 instance OFF (myktamap.fr) : aucun module chargé", r.demandes === 0 && off.scripts.length === 0);
    const sansLic = nouveauContexte(null);
    sansLic.K.appliquerConfig(ON, true);
    const r2 = await sansLic.K.chargerModules();
    t("🩸 « on » sans licence serveur : aucun module chargé", r2.demandes === 0 && sansLic.scripts.length === 0);
    // 🩸 Un script inséré par le JS est asynchrone par défaut (exécuté dès son arrivée, dans le désordre) : un module
    // qui lit au chargement celui déclaré avant lui le trouvait parfois absent. async = false AVANT src garde l'ordre.
    const ordre = nouveauContexte("server");
    ordre.K.appliquerConfig({ serverConnection: Object.assign({}, ON.serverConnection,
      { modules: ["pro/a.js", "pro/b.js", "pro/c.js"] }) }, true);
    const fini = ordre.K.chargerModules();
    const els = ordre.elements;
    t("modules greffés dans l'ordre déclaré, chacun en async = false (exécution dans l'ordre de la liste)",
      els.map((e) => e._src).join() === "pro/a.js,pro/b.js,pro/c.js" && els.every((e) => e.async === false));
    els.forEach((e) => e.onerror && e.onerror());
    await fini;
  }

  // ── 6. JOURNAL, EFFACEMENT, SECOURS ──────
  {
    const c = nouveauContexte(null);
    c.w.getEditorPoints = () => [{ uid: "pt_a", updatedAt: 100 }, { uid: "pt_b", updatedAt: 300 }];
    c.w.getRoads = () => [{ uid: "rd_a", updatedAt: 400, type: "principal" }, { uid: "rd_i", updatedAt: 500, type: "itinerary" }];
    c.w.getZones = () => []; c.w.getStructures = () => [];
    c.w.KtaUid = { getTombstones: () => [{ uid: "zn_x", deletedAt: 250 }, { uid: "zn_y", deletedAt: 50 }] };
    t("🔒 plan pas encore prêt (chargement) : journal null, pas vide — ni objets du plan quitté, ni curseur avancé à tort",
      c.K.planPret() === false && c.K.changementsDepuis(0) === null);
    c.w._currentLoadedPlanId = "ext_1";
    c.K.planCharge("ext_1");
    t("plan prêt : planPret() vrai, événement mktm:plan-pret", c.K.planPret() === true && c.w._emis.includes("mktm:plan-pret"));
    c.w._currentLoadedPlanId = "ext_2";
    t("🩸 un autre plan en cours de chargement n'est pas « prêt »", c.K.planPret() === false);
    c.w._currentLoadedPlanId = "ext_1";
    c.w.ktaPlanAffiche = () => false;
    t("plan prêt mais accueil affiché : pas prêt", c.K.planPret() === false);
    delete c.w.ktaPlanAffiche;
    c.K.quitterPlan("plan");
    t("quitterPlan : plus prêt jusqu'au prochain planCharge", c.K.planPret() === false);
    c.K.planCharge("ext_1");
    t("🔒 plan attendu différent du plan prêt : journal null", c.K.changementsDepuis(0, "ext_2") === null);
    t("plan attendu = plan prêt : journal rendu", c.K.changementsDepuis(200, "ext_1") !== null &&
      c.K.changementsDepuis(200, "ext_1").editorPoints.length === 1);
    const ch = c.K.changementsDepuis(200);
    t("journal : objets modifiés après la date, et seulement eux", ch.editorPoints.length === 1 && ch.editorPoints[0].uid === "pt_b");
    t("journal : l'itinéraire calculé n'en fait pas partie", ch.roads.length === 1 && ch.roads[0].uid === "rd_a");
    t("journal : traces de suppression postérieures à la date", ch.tombstones.length === 1 && ch.tombstones[0].uid === "zn_x");
    const supprimes = [];
    c.w.PlanRegistry = { findById: (id) => ({ ext_a: { id: "ext_a", type: "ext" }, loc: { id: "loc", type: "local" }, srv: { id: "srv", type: "server" } })[id] || null,
                         remove: (id) => { supprimes.push(id); return Promise.resolve(); },
                         purgeAssociatedData: (id) => { purges.push(id); return Promise.resolve({}); } };
    const purges = [];
    const r = await c.K.effacerDonneesExtension(["ext_a", "loc", "srv"]);
    t("🩸 effacement à la déconnexion : SEULS les plans d'extension partent (jamais local ni serveur)",
      r.effaces === 1 && r.refuses === 2 && supprimes.join() === "ext_a");
    t("…avec leurs photos, sauvegardes et calage (purge du registre), toujours seulement l'extension", purges.join() === "ext_a");
    // Plan ouvert : gelé AVANT le retrait, et la promesse attend l'écriture du retrait (l'extension recharge ensuite).
    const ordre = [];
    let ecrit = null;
    c.w.SessionPersist = { oublier: (id) => { ordre.push("session:" + id); return true; } };
    c.w.KtaVuePlan = { oublier: (id) => { ordre.push("vue:" + id); return true; } };
    c.w.KtaSessionStore = { retirer: (id) => { ordre.push("retirer:" + id); },
      attendre: (id) => new Promise((r) => { ecrit = () => { ordre.push("ecrit:" + id); r(true); }; }) };
    supprimes.length = 0;
    const p2 = c.K.effacerDonneesExtension(["ext_a", "loc"]);
    await new Promise((r) => setTimeout(r, 20));
    const avantEcrit = ordre.slice();
    if (ecrit) ecrit();
    const r2 = await p2;
    t("🩸 plan d'extension : session et vue gelées AVANT le retrait du slot (sinon le tick ou la fermeture le réécrit)",
      avantEcrit.slice(0, 3).join() === "session:ext_a,vue:ext_a,retirer:ext_a", avantEcrit);
    t("⚠️ promesse résolue seulement après l'écriture du retrait ; plan local jamais gelé ni retiré",
      r2.effaces === 1 && ordre[ordre.length - 1] === "ecrit:ext_a" && !ordre.some((x) => /loc/.test(x)), ordre);
    c.w.KtaSessionStore = { retirer() {}, attendre: () => new Promise(() => {}) };
    const t0 = Date.now();
    await c.K.effacerDonneesExtension(["ext_a"]);
    t("🩸 stockage bloqué : la promesse est rendue quand même (borne), la déconnexion ne reste pas suspendue",
      Date.now() - t0 < 5000);
    delete c.w.SessionPersist; delete c.w.KtaVuePlan; delete c.w.KtaSessionStore;
    // Le gel lui-même : SessionPersist.oublier fige sans save final, KtaVuePlan.oublier sans dernière mémorisation.
    const SPe = lire("js/sessionPersist.js"), VPe = lire("js/vuePlan.js");
    const corpsOublier = (src) => { const i = src.indexOf("function oublier("); return i < 0 ? "" : src.slice(i, src.indexOf("\n  }\n", i)); };
    t("SessionPersist.oublier : plan courant seulement, polling arrêté, plus de plan courant, aucun save",
      /if \(!planId \|\| planId !== _currentPlanId\) return false;/.test(corpsOublier(SPe)) &&
      /_stopPolling\(\);/.test(corpsOublier(SPe)) && /_currentPlanId = null;/.test(corpsOublier(SPe)) &&
      !/save\(/.test(corpsOublier(SPe)) && /oublier:\s+oublier/.test(SPe));
    t("KtaVuePlan.oublier : plan affiché seulement, état retiré sans memoriser()",
      /if \(!_etat \|\| _etat\.id !== planId\) return false;/.test(corpsOublier(VPe)) &&
      /_etat = null;/.test(corpsOublier(VPe)) && !/memoriser\(/.test(corpsOublier(VPe)) && /oublier: oublier/.test(VPe));
    t("🩸 décomptes du profil : rien d'écrit pour un plan sorti du registre (recalcul différé après l'effacement)",
      /if \(PR && PR\.findById && !pc\) return;\s+const stats = _computePlanStatsLive\(\);/.test(lire("js/homeProfile.js")));
    let appel = null;
    c.w.SecoursMode = { update: (id, p) => { appel = [id, p]; return true; } };
    t("Secours entrant : passe par la fusion en liste blanche existante (SecoursMode.update)",
      c.K.secoursAppliquer("sc1", { nom: "x" }) === true && appel[0] === "sc1");
  }

  // ── 6 bis. COMPTE CONNECTÉ ──────
  {
    const { K } = nouveauContexte(null);
    t("sans extension : aucun compte (myktamap.fr garde son profil local)", K.compte() === null);
    K.register({ nom: "c1", apiVersion: 1, compte: () => ({ pseudo: "  karma  ", libelle: "Admin" }) });
    const c = K.compte();
    t("compte déclaré : pseudo nettoyé + libellé", c && c.pseudo === "karma" && c.libelle === "Admin");
    const { K: K2 } = nouveauContexte(null);
    K2.register({ nom: "c2", apiVersion: 1, compte: () => { throw new Error("x"); } });
    t("🩸 erreur de l'extension → aucun compte (la carte garde le profil local)", K2.compte() === null);
    const { K: K3 } = nouveauContexte(null);
    K3.register({ nom: "c3", apiVersion: 1, compte: () => ({ pseudo: "x".repeat(99), libelle: "y".repeat(99) }) });
    t("longueurs bornées (40 / 24)", K3.compte().pseudo.length === 40 && K3.compte().libelle.length === 24);
    const { K: K4 } = nouveauContexte(null);
    K4.register({ nom: "c4", apiVersion: 1, compte: () => ({ pseudo: "   " }) });
    t("pseudo vide → aucun compte", K4.compte() === null);
  }

  // ── 6 bis ter. RANGEMENT DIFFUSÉ + HORS LIGNE D'UN PLAN D'EXTENSION ──────
  {
    const { K, w } = nouveauContexte(null);
    w.PlanRegistry = { findById: (id) => (id === "ext_a" ? { id, type: "ext", extId: "A" } : id === "loc" ? { id, type: "local" } : null) };
    t("sans extension : rien n'est diffusé, pas de bouton hors ligne",
      (await K.rangerPlanExtension("ext_a", null)) === false && K.horsLigneExtensionDisponible() === false &&
      (await K.etatHorsLigneExtension("ext_a")) === null);
    const appels = [];
    K.register({ nom: "r1", apiVersion: 1, plans: { lister: () => Promise.resolve([]), charger: () => Promise.reject(new Error("x")),
      ranger: (id, d) => { appels.push([id, d]); return Promise.resolve(true); },
      horsLigne: { etat: () => Promise.resolve("perime"), garder: () => Promise.resolve(true) } } });
    K.associerDossiersExtension({ f_secteur: "D1" });
    t("dossier de l'installation : rangé côté serveur avec les ids de l'extension",
      (await K.rangerPlanExtension("ext_a", "f_secteur")) === true && JSON.stringify(appels[0]) === '["A","D1"]');
    t("sortir d'un dossier de l'installation : dossier null envoyé", (await K.rangerPlanExtension("ext_a", null)) === true && appels[1][1] === null);
    t("🩸 dossier créé sur l'appareil : JAMAIS diffusé", (await K.rangerPlanExtension("ext_a", "f_perso")) === false && appels.length === 2);
    t("plan local : jamais envoyé à l'extension", (await K.rangerPlanExtension("loc", "f_secteur")) === false && appels.length === 2);
    t("hors ligne d'un plan ☁️ : état et copie via l'extension",
      K.horsLigneExtensionDisponible() && (await K.etatHorsLigneExtension("ext_a")) === "perime" && (await K.garderPlanExtension("ext_a")) === true);
    const { K: K2, w: w2 } = nouveauContexte(null);
    w2.PlanRegistry = w.PlanRegistry;
    K2.register({ nom: "r2", apiVersion: 1, plans: { lister: () => [], charger: () => null, ranger: () => { throw new Error("x"); },
      horsLigne: { etat: () => "n'importe quoi", garder: () => Promise.reject(new Error("y")) } } });
    K2.associerDossiersExtension({ f_secteur: "D1" });
    t("🩸 extension en erreur : refus, état inconnu, aucune exception",
      (await K2.rangerPlanExtension("ext_a", "f_secteur")) === false && (await K2.etatHorsLigneExtension("ext_a")) === null &&
      (await K2.garderPlanExtension("ext_a")) === false);
    t("🩸 « Tout garder » d'un dossier, extension en erreur : échec AVEC la raison de l'extension, taille inconnue",
      JSON.stringify(await K2.garderHorsLigneExtension("ext_a", {})) === '{"ok":false,"raison":"y"}' &&
      (await K2.tailleHorsLigneExtension("ext_a")) === null);
  }

  // ── 6 bis ter (suite). « TOUT GARDER HORS LIGNE » D'UN DOSSIER : avancement, arrêt, taille ──────
  {
    const { K, w } = nouveauContexte(null);
    w.PlanRegistry = { findById: (id) => (id === "ext_a" ? { id, type: "ext", extId: "A" } : id === "loc" ? { id, type: "local" } : null) };
    t("sans extension : rien à garder, taille inconnue, aucune exception",
      JSON.stringify(await K.garderHorsLigneExtension("ext_a", {})) === '{"ok":false,"raison":""}' &&
      (await K.tailleHorsLigneExtension("ext_a")) === null);
    const vus = [];
    const ctl = { aborted: false };
    K.register({ nom: "g1", apiVersion: 1, plans: { lister: () => [], charger: () => null, horsLigne: {
      etat: () => "absent",
      garder: (id, o) => { vus.push([id, o && o.signal === ctl]); o.onProgres(10, 40); o.onProgres("x", undefined); return Promise.resolve(true); },
      taille: (id) => (id === "A" ? 4096 : -1) } } });
    const prog = [];
    const r = await K.garderHorsLigneExtension("ext_a", { signal: ctl, onProgres: (a, b) => prog.push([a, b]) });
    t("garder(idExt, { signal, onProgres }) : id de l'extension, signal transmis, avancement nettoyé (nombres)",
      r.ok === true && vus[0][0] === "A" && vus[0][1] === true && JSON.stringify(prog) === "[[10,40],[0,0]]");
    t("taille(idExt) : octets rendus, plan local jamais demandé",
      (await K.tailleHorsLigneExtension("ext_a")) === 4096 && (await K.tailleHorsLigneExtension("loc")) === null);
    const { K: K3, w: w3 } = nouveauContexte(null);
    w3.PlanRegistry = w.PlanRegistry;
    K3.register({ nom: "g3", apiVersion: 1, plans: { lister: () => [], charger: () => null, horsLigne: {
      etat: () => "absent", garder: (id) => Promise.resolve(id === "A"), taille: () => Number.NaN } } });
    t("extension à l'ancienne (garder sans 2e argument) : marche ; taille non numérique → inconnue ; avancement absent toléré",
      (await K3.garderHorsLigneExtension("ext_a")).ok === true && (await K3.tailleHorsLigneExtension("ext_a")) === null);
  }

  // ── 6 bis quinquies. ACTIONS SUR LA FICHE D'UN OBJET ──────
  {
    const { K } = nouveauContexte(null);
    t("sans extension : aucune action sur les fiches", K.actionsObjet("pt_x").length === 0);
    K.register({ nom: "ao", apiVersion: 1, actionsObjet: (uid) => [{ libelle: "  🕘 Historique  ", action: () => uid },
      { libelle: "", action: () => 1 }, { libelle: "sans action" }, "n'importe quoi"] });
    const l = K.actionsObjet("pt_x");
    t("actions nettoyées (libellé, fonction), formes inattendues écartées", l.length === 1 && l[0].libelle === "🕘 Historique");
    t("uid absent → aucune action", K.actionsObjet("").length === 0);
    const { K: K2 } = nouveauContexte(null);
    K2.register({ nom: "ao2", apiVersion: 1, actionsObjet: () => { throw new Error("x"); } });
    t("🩸 extension en erreur → aucune action, aucune exception", K2.actionsObjet("pt_x").length === 0);
    const U = lire("js/utils.js");
    t("fiches de session : l'uid de l'objet est porté par la fiche (point + tracé/zone/structure)",
      /data-kta-uid="' \+ _escAttr\(point\.uid\)/.test(U) && /data-kta-uid="' \+ _esc\(_uid\)/.test(U));
    // Fiche d'un point rendue pour de vrai (fonctions extraites de utils.js : haut commun de la fiche, puis la fiche ;
    // dépendances simulées).
    const src = U.slice(U.indexOf("function ktaFichePointTeteHtml("), U.indexOf("window.buildPointPopupHtml = buildPointPopupHtml;"));
    const cf = vm.createContext({ window: { ktaEsc: (s) => String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";"),
      I18n: { t: (k) => k } }, _planXyToGps: () => null, _formatGps: () => "", _icoFiche: () => "" });
    vm.runInContext(src + ";window.f = buildPointPopupHtml;", cf);
    const fiche = (pt, session) => cf.window.f(pt, session, { layerId: session ? "editor" : "c1", layerLabel: "x" });
    const fCalque = fiche({ uid: "pt_calque1", nom: "P", x: 1, y: 2, tags: ["puits"] }, false);
    const fSession = fiche({ uid: "pt_sess1", nom: "S", x: 1, y: 2 }, true);
    t("point d'un CALQUE : la fiche porte son uid (actions d'extension), sans ✏️ / déplacer / 🗑️ ; point de session : tout",
      /data-kta-uid="pt_calque1"/.test(fCalque) && !/data-kta-act="(modifier|repositionner|supprimer)"/.test(fCalque) &&
      /data-kta-uid="pt_sess1"/.test(fSession) && /data-kta-act="supprimer"/.test(fSession) &&
      !/data-kta-uid/.test(fiche({ nom: "ancien", x: 1, y: 1 }, false)));
    t("🩸 observateur des fiches posé SEULEMENT quand une extension a des actions ou une info à montrer",
      /if \(ext\.actionsObjet \|\| ext\.infoObjet\) _observerFiches\(\);/.test(lire("js/ktaExtensions.js")));
    t("🩸 panneau d'extension : bouton posé SEULEMENT si une extension fournit la prise (myktamap.fr : rien)",
      /const _panneauExt = \(window\.KtaExtensions && typeof window\.KtaExtensions\.panneauExtension === "function"\)/.test(lire("js/interface.js")) &&
      /if \(_panneauExt\) \{[\s\S]{0,600}_creerGroupeAccordeon\(_cfgPanneauExt\)/.test(lire("js/interface.js")));
    t("badge d'un plan d'extension : texte échappé (8 / 160 car.), plans ☁️ seulement",
      /\.slice\(0, 8\)/.test(lire("js/ktaExtensions.js")) && /kta-plan-row-ext-badge" title="' \+ escapeHtml\(bx\.titre\) \+ '">' \+\s*escapeHtml\(bx\.texte\)/.test(lire("js/homeLoader.js")));
    t("badges : mis à jour sur place à l'événement (pas de liste redessinée)",
      /mktm:plans-badges-changes"[\s\S]{0,200}ktaMajBadgesExtension\(\)/.test(lire("js/main.js")) && /data-ext-badge-for=/.test(lire("js/homeLoader.js")));
    t("info d'objet : texte seulement (textContent), 120 caractères, jamais écrite par l'app",
      /ligne\.textContent = info;/.test(lire("js/ktaExtensions.js")) && /\.slice\(0, 120\)/.test(lire("js/ktaExtensions.js")));
  }

  // ── 6 bis nonies. LIAISONS INTER-PLAN SYNCHRONISÉES PAR UNE EXTENSION (vrai interPlanLinks.js) ──────
  {
    const { K } = nouveauContexte(null);
    const L0 = { id: "ipl_x", a: { planId: "p1" }, b: { planId: "p2" } };
    t("liaisons sans extension : aucune info, aucune action, tout est modifiable",
      K.liaisonInfo(L0) === "" && K.liaisonActions(L0).length === 0 && K.liaisonModifiable(L0) === true);
    const { K: K2 } = nouveauContexte(null);
    K2.register({ nom: "lz", apiVersion: 1, liaisons: { info: () => { throw new Error("x"); },
      actions: () => { throw new Error("x"); }, modifiable: () => { throw new Error("x"); } } });
    t("🩸 prise « liaisons » en erreur : pas d'info, pas d'action, et MODIFIABLE = NON (permission)",
      K2.liaisonInfo(L0) === "" && K2.liaisonActions(L0).length === 0 && K2.liaisonModifiable(L0) === false);
    const { K: K3 } = nouveauContexte(null);
    let vu = null;
    K3.register({ nom: "lz3", apiVersion: 1, liaisons: { info: (l) => { vu = l; l.id = "change"; return "  " + "i".repeat(200); },
      actions: () => [{ libelle: "A", action: () => 1 }, { libelle: "B", action: () => 2 }, { libelle: "C", action: () => 3 },
        { libelle: "sans action" }], modifiable: () => "oui" } });
    t("info en texte (80 car.), 2 actions au plus, modifiable vrai seulement si `true`",
      K3.liaisonInfo(L0).length === 80 && K3.liaisonActions(L0).length === 2 && K3.liaisonModifiable(L0) === false);
    t("🩸 l'extension reçoit une COPIE du lien (elle ne réécrit pas le registre)", vu && L0.id === "ipl_x");

    // Vrai module, faux navigateur : registre, événements émis (avec leur détail), extension facultative.
    const ipl = (ext, plus) => {
      const store = {}, emis = [];
      const w = Object.assign({
        console: { log() {}, warn() {}, error() {} },
        localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
        CustomEvent: function (type, init) { this.type = type; this.detail = init && init.detail; },
        dispatchEvent(e) { emis.push(e); return true; }, addEventListener() {}, removeEventListener() {},
        KtaExtensions: ext || undefined, setTimeout: setTimeout
      }, plus || {});
      w.window = w;
      const ctx = vm.createContext(w);
      vm.runInContext("var localStorage = window.localStorage, CustomEvent = window.CustomEvent, console = window.console;", ctx);
      vm.runInContext(lire("js/interPlanLinks.js"), ctx, { filename: "interPlanLinks.js" });
      const ev = () => emis.filter((e) => e.type === "mktm:liaisons-changees").map((e) => e.detail);
      return { L: w.InterPlanLinks, ev, store };
    };
    const cote = (planId, uid) => ({ planId, pointUid: uid, pointId: uid, x: 1, y: 2 });
    {
      const { L, ev } = ipl(null);
      const lien = L.createLink(cote("p1", "pt_a"), cote("p2", "pt_b"));
      t("création : updatedAt posé, « creation » annoncée APRÈS l'écriture",
        typeof lien.updatedAt === "number" && ev().length === 1 && ev()[0].action === "creation" && ev()[0].ids[0] === lien.id &&
        !ev()[0].source && L.getAllLinks().length === 1);
      L.onPointMoved("p1", { uid: "pt_a", id: "pt_a", x: 5, y: 6 });
      t("point déplacé : côté recalé, « modification » annoncée",
        ev()[1].action === "modification" && L.getAllLinks()[0].a.x === 5);
      const r = L.appliquerExterne({ liens: [{ id: "ipl_ext", a: cote("p1", "pt_c"), b: cote("p3", "pt_d") }, { id: "sans_cotes" }],
        retirer: [lien.id] });
      const d = ev().slice(2);
      t("🩸 dépôt d'une extension : écrit, retiré, annoncé avec source « extension » seulement (pas de renvoi)",
        r.ecrites === 1 && r.retirees === 1 && d.length === 2 && d.every((x) => x.source === "extension") &&
        L.getAllLinks().length === 1 && L.getAllLinks()[0].id === "ipl_ext");
      L.importLinks([{ id: "ipl_imp", a: cote("p1", "pt_e"), b: cote("p4", "pt_f") }]);
      t("import d'un export : annoncé « creation » avec source « import » (pas un geste de création)",
        ev().slice(-1)[0].source === "import" && ev().slice(-1)[0].action === "creation");
      L.onPointDeleted("p1", { uid: "pt_c", id: "pt_c" });
      t("sans extension : supprimer le point retire sa liaison (« suppression » annoncée)",
        ev().slice(-1)[0].action === "suppression" && !L.getAllLinks().some((l) => l.id === "ipl_ext"));
    }
    {
      const ext = { liaisonModifiable: (l) => l.id !== "ipl_garde", liaisonInfo: () => "", liaisonActions: () => [] };
      const { L, ev } = ipl(ext);
      L.appliquerExterne({ liens: [{ id: "ipl_garde", a: cote("p1", "pt_a"), b: cote("p2", "pt_b") }] });
      const avant = ev().length;
      L.onPointDeleted("p1", { uid: "pt_a", id: "pt_a" });
      t("🩸 liaison que l'extension dit non modifiable : gardée quand son point est supprimé, rien d'annoncé",
        L.getAllLinks().length === 1 && ev().length === avant);
    }
    {
      // Resync automatique des instantanés : LOCAL. Annoncé, il repartait vers l'extension comme une écriture neuve
      // (updatedAt = maintenant) et deux appareils qui voient le point un peu différemment réécrivaient la liaison
      // à chaque ouverture du plan, jusqu'à défaire sa suppression.
      const ext = { liaisonModifiable: () => true, liaisonInfo: () => "", liaisonActions: () => [] };
      const frais = { uid: "pt_a", id: "pt_a", nom: "renomme", x: 7, y: 8, level: 1, tags: ["puits"] };
      const { L, ev } = ipl(ext, {
        setTimeout: (fn) => { fn(); return 0; },
        _currentLoadedPlanId: "p1",
        SearchPoints: { getAllPoints: () => Promise.resolve([{ point: frais, layerId: "editor" }]) },
        KtaSessionStore: { lire: () => JSON.stringify({ editorPoints: [Object.assign({}, frais, { nom: "autre" })] }) }
      });
      L.appliquerExterne({ liens: [{ id: "ipl_r", a: cote("p1", "pt_a"), b: cote("p2", "pt_b"), updatedAt: 1000 }] });
      const avant = ev().length;
      L.onPlanLoaded();
      await new Promise((r) => setTimeout(r, 20));
      const apresOuverture = L.getAllLinks()[0];
      await L.collectPointsForPlan({ id: "p1", type: "local" }, {});
      const apresLecture = L.getAllLinks()[0];
      t("🩸 resync des instantanés (ouverture du plan, lecture d'un plan distant) : instantané à jour, updatedAt " +
        "INCHANGÉ, rien d'annoncé à l'extension",
        apresOuverture.a.pointNom === "renomme" && apresOuverture.a.x === 7 && apresOuverture.a.level === 1 &&
        apresLecture.a.pointNom === "autre" && apresLecture.updatedAt === 1000 && ev().length === avant);
      L.onPointLevelChanged("p1", Object.assign({}, frais, { level: 2 }));
      t("…mais un geste (point changé d'étage) reste une écriture : updatedAt neuf, « modification » annoncée",
        L.getAllLinks()[0].updatedAt > 1000 && ev().length === avant + 1 && ev()[avant].action === "modification");
      L.appliquerExterne({ liens: [{ id: "ipl_r", a: cote("p1", "pt_a"), b: cote("p2", "pt_b"), updatedAt: 1000 },
        { id: "ipl_n", a: { planId: "p1", pointId: "Ancien", pointNom: "Ancien", x: 3, y: 3 }, b: cote("p2", "pt_c"),
          updatedAt: 1000 }] });
      const avantNom = ev().length;
      L.onPointRenamed("p1", Object.assign({}, frais, { nom: "Nouveau", tags: ["escalier"] }));
      L.onPointRenamed("p1", { id: "Nouveau2", nom: "Nouveau2", x: 3, y: 3, tags: [] }, "Ancien");
      const rU = L.getAllLinks().find((l) => l.id === "ipl_r"), rN = L.getAllLinks().find((l) => l.id === "ipl_n");
      t("🩸 point renommé / changé de tag depuis sa fiche : un geste — instantané réécrit (par uid, ou par l'ancien " +
        "nom pour un côté sans uid), updatedAt neuf, « modification » annoncée",
        rU.a.pointNom === "Nouveau" && rU.a.tag === "escalier" && rU.updatedAt > 1000 &&
        rN.a.pointNom === "Nouveau2" && rN.a.pointId === "Nouveau2" && rN.updatedAt > 1000 &&
        ev().length === avantNom + 2 && ev().slice(avantNom).every((x) => x.action === "modification" && !x.source));
      const avantRe = ev().length;
      L.onPointRenamed("p1", Object.assign({}, frais, { nom: "Nouveau", tags: ["escalier"] }));
      await L.collectPointsForPlan({ id: "p1", type: "local" }, {});
      t("…rien de neuf : rien d'annoncé ; la resynchro qui suit n'annonce toujours rien", ev().length === avantRe);
      t("la fiche d'un point appelle la prise quand son nom ou son tag change (ancien id passé)",
        /const ancienId = existingPoint\.id;/.test(lire("js/editor.js")) &&
        /nom !== nomInitial \|\| \(tag \|\| ""\) !== tagInitial\)[\s\S]{0,160}onPointRenamed\(planId, existingPoint, ancienId\)/
          .test(lire("js/editor.js")));
    }
    const IPL = lire("js/interPlanLinks.js");
    t("🩸 suppression confirmée : refusée si l'extension dit la liaison non modifiable (🗑️ masquée aussi)",
      /if \(lien && !_modifiable\(lien\)\) \{[\s\S]{0,200}ipl\.remove\.refuse/.test(IPL) &&
      /\(e\.baked \|\| !_modifiable\(e\.link\)\) \? ''/.test(IPL) && /\(_modifiable\(l\) \? '<button class="kta-popup-btn kta-ipl-del"/.test(IPL));
    t("info d'extension échappée dans la fiche et le gestionnaire", (IPL.match(/kta-ipl-ext-info">' \+ _esc\(info\)/g) || []).length === 2);
  }

  // ── 6 bis sexies. PUBLIER UN PLAN LOCAL DEPUIS SA FICHE ──────
  {
    const HLp = lire("js/homeLoader.js");
    t("fiche ℹ️ : « Publier sur l'installation » seulement pour un plan local ET si une extension sait publier",
      /plan\.type !== "ext" && plan\.type !== "server" && window\.KtaExtensions &&[\s\S]{0,120}aPrise\("publierPlan"\)/.test(HLp));
    t("…l'envoi passe par la prise (archive gardée, sinon fichier choisi)",
      /window\.KtaExtensions\.publierPlan\(\{ blob: blob/.test(HLp) && /input\.accept = "\.zip,application\/zip"/.test(HLp));
  }

  // ── 6 bis quater. PLAN PUBLIÉ : LA LISTE EST RELUE ──────
  {
    const { K, w } = nouveauContexte(null);
    const evts = [];
    w.dispatchEvent = (e) => { evts.push(e.type); return true; };
    K.register({ nom: "pub", apiVersion: 1, publierPlan: () => Promise.resolve({ id: "x" }) });
    await K.publierPlan({ blob: null, nom: "n" });
    t("publication réussie → mktm:plans-extension-changes (le plan rejoint l'accueil sans redémarrer)",
      evts.indexOf("mktm:plans-extension-changes") >= 0);
    t("…et l'accueil relit la liste à cet événement",
      /addEventListener\("mktm:plans-extension-changes"[\s\S]{0,200}_decouvrirPlansExtension\(\)/.test(lire("js/main.js")));
  }

  // ── 6 bis quater ter. AVANCEMENT D'UNE PUBLICATION (progression, progressionEnvoi) ──────
  {
    const { K, w } = nouveauContexte(null);
    const recus = [];
    let vuParExt = null;
    K.register({ nom: "pub", apiVersion: 1, publierPlan: (a) => {
      vuParExt = a;
      if (a.progression) { a.progression({ etape: "envoi", fait: 5, total: 10 }); a.progression({ etape: "inconnue", fait: "x" }); }
      return Promise.resolve({ id: "x" });
    } });
    w.dispatchEvent = () => true;
    const r = await K.publierPlan({ blob: null, nom: "n", progression: (a) => { recus.push(a); throw new Error("afficheur"); } });
    t("publierPlan : progression transmise, étape normalisée, une erreur de l'afficheur n'arrête pas la publication",
      !!r && r.id === "x" && recus.length === 2 && recus[0].etape === "envoi" && recus[0].fait === 5 && recus[0].total === 10 &&
      recus[1].etape === "envoi" && recus[1].fait === 0);
    await K.publierPlan({ blob: null, nom: "n" });
    t("…sans afficheur : rien n'est inventé (progression absente pour l'extension)", !!vuParExt && vuParExt.progression === undefined);

    // requete + progressionEnvoi : XMLHttpRequest (fetch ne dit pas l'avancement d'un envoi), même garde.
    const c = nouveauContexte("server");
    const xhrs = [];
    c.w.XMLHttpRequest = function () {
      const x = this; xhrs.push(x); x.entetes = {}; x.upload = {};
      x.open = (m, u) => { x.m = m; x.u = u; };
      x.setRequestHeader = (k, v) => { x.entetes[String(k).toLowerCase()] = v; };
      x.getAllResponseHeaders = () => "content-type: application/json\r\nx-plan-version: 3\r\n";
      x.send = (corps) => { x.corps = corps; x.upload.onprogress({ loaded: 4, total: 8, lengthComputable: true });
        x.status = 201; x.statusText = "Created"; x.response = "{\"ok\":1}"; setTimeout(() => x.onload(), 0); };
    };
    c.w.Response = Response; c.w.DOMException = DOMException;
    const env = [];
    let refuse = false;
    try { await c.K.requete("/v1/plans", { method: "POST", body: "abcd", progressionEnvoi: (a, b) => env.push([a, b]) }); }
    catch (e) { refuse = true; }
    t("🔒 progressionEnvoi : refusé hors « configurée / connectée », aucun envoi", refuse && xhrs.length === 0);
    c.K.appliquerConfig(ON, true);
    c.K.signaler("on");
    const avantFetch = c.appelsFetch.length;
    const rep = await c.K.requete("/v1/plans", { method: "POST", body: "abcd", progressionEnvoi: (a, b) => env.push([a, b]) });
    t("progressionEnvoi : envoi par XMLHttpRequest (pas fetch), même URL contrôlée, X-Kta-Ext posé, avancement reçu",
      xhrs.length === 1 && xhrs[0].u === "https://api.exemple.org/v1/plans" && xhrs[0].m === "POST" && xhrs[0].corps === "abcd" &&
      xhrs[0].entetes["x-kta-ext"] === "1" && env.length === 1 && env[0][0] === 4 && env[0][1] === 8 &&
      c.appelsFetch.length === avantFetch);
    t("…rend une Response comme fetch (statut, en-têtes, corps)", rep.status === 201 && rep.headers.get("X-Plan-Version") === "3" &&
      (await rep.json()).ok === 1);
    let horsOrigine = false;
    try { await c.K.requete("https://autre.exemple.net/x", { method: "POST", body: "a", progressionEnvoi() {} }); }
    catch (e) { horsOrigine = true; }
    t("🔒 progressionEnvoi : une autre origine reste refusée", horsOrigine && xhrs.length === 1);
  }
  {
    const HLa = lire("js/homeLoader.js");
    t("🩸 ouverture d'un plan d'extension en échec : dite par un toast (la ligne d'état est souvent hors écran)",
      /const _echec = function\(m\) \{[\s\S]{0,160}showToast\(m, "error"\)/.test(HLa) && /return _echec\(coupe \?/.test(HLa));
    t("🩸 fiche ℹ️ : fin de publication dite en « success » / « error » (jamais un « info » masqué)",
      /publishOkToast[\s\S]{0,40}"success"\)/.test(HLa) && /publishEchecToast[\s\S]{0,80}"error"\)/.test(HLa) &&
      /basculeOkToast[\s\S]{0,40}"success"\)/.test(HLa));
  }

  // ── 6 bis quater bis. NOUVELLE VERSION D'UN PLAN (prise publierVersion) ──────
  // 🔒 `autorise` est une permission : absente, fausse, mal typée ou en erreur = refus, et rien n'est envoyé.
  {
    const registre = { findById: (id) => (id === "ext_p1" ? { id: "ext_p1", type: "ext", extId: "p1" }
      : id === "local_a" ? { id: "local_a", type: "local" } : null) };
    const sans = nouveauContexte(null);
    sans.w.PlanRegistry = registre;
    let rejet = false;
    await sans.K.publierVersion({ planId: "ext_p1", blob: null, nom: "n" }).catch(() => { rejet = true; });
    t("sans extension : aucune version autorisée, publierVersion rejette (no-op)",
      sans.K.versionAutorisee("ext_p1") === false && rejet);

    const essai = async (autorise) => {
      const c = nouveauContexte(null);
      c.w.PlanRegistry = registre;
      const envois = [];
      c.K.register({ nom: "v", apiVersion: 1, publierVersion: { autorise: autorise,
        publier: (a) => { envois.push(a); return Promise.resolve({ version: 2 }); } } });
      let refus = false;
      const r = await c.K.publierVersion({ planId: "ext_p1", blob: "B", nom: "N" }).catch(() => { refus = true; });
      return { c, envois, refus, r };
    };
    const enErreur = await essai(() => { throw new Error("x"); });
    t("autorise en erreur → refus, rien d'envoyé", enErreur.c.K.versionAutorisee("ext_p1") === false &&
      enErreur.refus && enErreur.envois.length === 0);
    const malType = await essai(() => "true");
    t("autorise qui ne rend pas true (texte) → refus, rien d'envoyé", malType.refus && malType.envois.length === 0);
    const non = await essai(() => false);
    t("autorise false → refus, rien d'envoyé", non.refus && non.envois.length === 0);
    const oui = await essai((id) => id === "p1");
    t("autorise true → envoi sous l'id de l'EXTENSION (pas l'id du registre), avec le fichier et le nom",
      !oui.refus && oui.envois.length === 1 && oui.envois[0].id === "p1" && oui.envois[0].blob === "B" &&
      oui.envois[0].nom === "N" && oui.r && oui.r.version === 2);
    t("…puis mktm:plans-extension-changes (la liste se relit)", oui.c.w._emis.indexOf("mktm:plans-extension-changes") >= 0);
    t("plan local : jamais autorisé (la prise ne voit que les plans de l'extension)",
      oui.c.K.versionAutorisee("local_a") === false);

  }

  // ── 6 bis bis. PRÉSENCE (tracking à plusieurs, opt-in) ──────
  {
    const { K, w } = nouveauContexte(null);
    t("sans extension : présence inactive, pas de tuile (aPrise faux)", K.presenceActive() === false && K.aPrise("presence") === false);
    t("sans extension : basculer ne publie rien (→ false)", (await K.basculerPresence()) === false);
    t("sans carte : aucune position lue", K.positionTracker() === null);
    w.map = {};
    w.getTrackingPosition = () => ({ x: 10, y: 20 });
    w.getTrackerLevel = () => -1;
    w.getTrackingPositionEtat = () => ({ suiviActif: false, confirmee: false });
    t("🩸 ni suivi ni position confirmée → null (jamais le point de départ du plan publié)", K.positionTracker() === null);
    w.getTrackingPositionEtat = () => ({ suiviActif: true, confirmee: false });
    const p = K.positionTracker();
    t("suivi en cours → position + niveau", p && p.x === 10 && p.y === 20 && p.niveau === -1 && p.suiviActif === true);
    t("affichage sans module de rendu → 0, sans erreur", K.afficherPresences([{ id: "a", pseudo: "b", x: 1, y: 2 }]) === 0);
    let actif = false;
    K.register({ nom: "p1", apiVersion: 1, presence: { actif: () => actif, basculer: () => { actif = !actif; } } });
    t("extension déclarée : tuile proposée, bascule effective", K.aPrise("presence") && (await K.basculerPresence()) === true && K.presenceActive());
    const { K: K2 } = nouveauContexte(null);
    K2.register({ nom: "p2", apiVersion: 1, presence: { actif: () => { throw new Error("x"); }, basculer: () => Promise.reject(new Error("y")) } });
    t("🩸 extension en erreur → présence inactive, aucune exception", K2.presenceActive() === false && (await K2.basculerPresence()) === false);
    // Place libre de la vue 3D (prise presence.vue3d) : remise seulement avec le partage actif ; null toujours.
    t("vue 3D : sans prise presence.vue3d → rien reçu (false)", K.positionVue3D({ x: 1, y: 2, niveau: 0, cap: 0 }) === false);
    {
      const { K: K3 } = nouveauContexte(null);
      t("vue 3D : sans extension → false, sans erreur", K3.positionVue3D({ x: 1, y: 2 }) === false && K3.positionVue3D(null) === false);
      let partage = false;
      const recus = [];
      K3.register({ nom: "p3", apiVersion: 1, presence: { actif: () => partage, basculer: () => { partage = !partage; },
        vue3d: (p) => { recus.push(p); } } });
      t("🔒 vue 3D : partage éteint → aucune place remise (consentement)",
        K3.positionVue3D({ x: 1, y: 2, niveau: 0, cap: 10 }) === false && recus.length === 0);
      t("vue 3D : null remis même partage éteint (retour au tracker)", K3.positionVue3D(null) === true && recus[0] === null);
      partage = true;
      const ok = K3.positionVue3D({ x: 12.5, y: 40, niveau: -1, cap: -30 });
      const r = recus[1];
      t("vue 3D : partage actif → { x, y, niveau, cap normalisé, source « vue3d », ts }", ok === true && r && r.x === 12.5 &&
        r.y === 40 && r.niveau === -1 && r.cap === 330 && r.source === "vue3d" && typeof r.ts === "number", r);
      t("🔒 vue 3D : coordonnées non finies → refusées", K3.positionVue3D({ x: NaN, y: 1 }) === false && recus.length === 2);
      K3.positionVue3D({ x: 1, y: 2, niveau: 1.5, cap: "x" });
      t("vue 3D : niveau non entier et cap illisible → null", recus[2] && recus[2].niveau === null && recus[2].cap === null);
      const { K: K4 } = nouveauContexte(null);
      K4.register({ nom: "p4", apiVersion: 1, presence: { actif: () => true, basculer() {}, vue3d: () => { throw new Error("z"); } } });
      t("🩸 vue 3D : extension en erreur → false, aucune exception", K4.positionVue3D({ x: 1, y: 2 }) === false);
    }
    const IF = lire("js/interface.js");
    t("tuile 📡 du tracker : seulement si une extension a la prise « presence »",
      /X\.aPrise\("presence"\)/.test(IF) && /_groupes\.tracker\.dynamicSousActions = function/.test(IF));
    const PR = lire("js/ktaPresences.js");
    t("🩸 présences : affichage seulement (aucune requête réseau dans le module)", !/fetch\(|XMLHttpRequest|WebSocket/.test(PR));
    t("présences : coordonnées par convertCoord", /window\.convertCoord\(x, y\)/.test(PR));
    // Qui est qui : une couleur par personne, tirée de son identifiant.
    const elt = (tag) => ({ tag, attrs: {}, dataset: {}, style: {}, enfants: [], className: "", textContent: "",
      setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k]; },
      appendChild(c) { this.enfants.push(c); return c; } });
    const couches = [];
    const groupe = () => ({ addTo(m) { this._map = m; return this; } });
    const couche = (type, o) => ({ addTo() { couches.push(Object.assign({ type }, o)); return this; } });
    const wp = { console: { log() {}, warn() {} }, setInterval: () => 1, clearInterval() {}, map: { removeLayer() {} },
      convertCoord: (x, y) => [y, x], Date, Math, JSON, Array, String,
      document: { createElement: elt, createElementNS: (ns, tag) => elt(tag) },
      L: { layerGroup: groupe, polyline: (pts, o) => couche("trace", { o }), divIcon: (o) => o,
        marker: (ll, o) => couche("repere", { icone: o.icon }), circleMarker: () => couche("etape", {}) } };
    wp.window = wp;
    const cp = vm.createContext(wp);
    vm.runInContext("var document = window.document, L = window.L;", cp);
    vm.runInContext(PR, cp, { filename: "ktaPresences.js" });
    const P = wp.KtaPresences;
    const pal = P.palette();
    const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    // Écart perçu (CIELAB, ΔE 1976) : la distance RGB brute juge mal le vert ou le violet.
    const lab = (c) => { const v = hex(c).map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
      const f = (q) => (q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116);
      const X = f((v[0] * 0.4124 + v[1] * 0.3576 + v[2] * 0.1805) / 0.95047), Y = f(v[0] * 0.2126 + v[1] * 0.7152 + v[2] * 0.0722);
      const Z = f((v[0] * 0.0193 + v[1] * 0.1192 + v[2] * 0.9505) / 1.08883);
      return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]; };
    const dist = (a, b) => { const x = lab(a), y = lab(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
    const teinte = (c) => { const [r, g, b] = hex(c).map((v) => v / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m;
      if (!d) return { h: 0, s: 0 };
      const h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return { h: h * 60, s: d / (1 - Math.abs(M + m - 1)) }; };
    const lum = (c) => { const v = hex(c).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
      return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    t("🎨 couleurDe : déterministe (même identifiant → même couleur)",
      typeof P.couleurDe === "function" && P.couleurDe("compte-42") === P.couleurDe("compte-42") && P.couleurDe(7) === P.couleurDe("7"));
    const ids = Array.from({ length: 300 }, (_, i) => "u" + i + "-" + (i * 7919).toString(36));
    t("🎨 couleurDe : toujours dans la palette, et la palette sert presque entière (≥ 8 couleurs sur 300 comptes)",
      pal.length >= 8 && ids.every((id) => pal.indexOf(P.couleurDe(id)) >= 0) && new Set(ids.map(P.couleurDe)).size >= Math.min(8, pal.length));
    t("🎨 palette : couleurs distinctes deux à deux (ΔE ≥ 40)", pal.every((a, i) => pal.every((b, j) => i === j || dist(a, b) >= 40)));
    t("🩸 palette : jamais le jaune d'accent ni sa teinte (itinéraires)", pal.every((c) => dist(c, "#f4c542") >= 35 &&
      !(teinte(c).s > 0.4 && teinte(c).h >= 38 && teinte(c).h <= 62)));
    t("🩸 palette : jamais de rouge (urgence)", pal.every((c) => { const x = teinte(c); return !(x.s > 0.35 && (x.h < 15 || x.h > 345)) &&
      dist(c, "#b3261e") >= 35 && dist(c, "#ff8c8c") >= 35; }));
    t("🩸 palette : ni le bleu de MON tracker, ni le gris d'une position ancienne",
      pal.every((c) => dist(c, "#8cb4ff") >= 40 && dist(c, "#8892a4") >= 35));
    t("palette : lisible sur fond sombre (contraste ≥ 3 avec #0a0d18 ; le contour sombre la porte sur fond clair)",
      pal.every((c) => (lum(c) + 0.05) / (lum("#0a0d18") + 0.05) >= 3) && /"stroke", "#0a0d18"/.test(PR));
    const fill = (r) => r.icone.html.enfants[0].enfants[0].attrs.fill;
    couches.length = 0;
    P.afficher([{ id: "a1", pseudo: "Ana", x: 1, y: 2, trace: [[0, 0], [1, 1]] },
      { id: "b2", pseudo: "Bob", x: 3, y: 4, couleur: "#123abc", trace: [[0, 0], [1, 1]] },
      { id: "c3", pseudo: "<img src=x onerror=1>", x: 5, y: 6, couleur: "red" }]);
    const rep = couches.filter((c) => c.type === "repere"), tr = couches.filter((c) => c.type === "trace");
    t("🎨 sans couleur fournie : repère ET trace à couleurDe(id)", rep.length === 3 && fill(rep[0]) === P.couleurDe("a1") &&
      tr[0].o.color === P.couleurDe("a1") && rep[0].icone.html.dataset.couleur === P.couleurDe("a1"));
    t("🎨 couleur fournie par l'extension (équipe Secours) : prioritaire, repère et trace",
      fill(rep[1]) === "#123abc" && tr[1].o.color === "#123abc" && P.liste()[1].couleur === "#123abc");
    t("🩸 couleur fournie non conforme (pas #rrggbb) : ignorée → couleurDe(id)", fill(rep[2]) === P.couleurDe("c3"));
    t("repère = la forme du tracker (SVG triangle + rond), taille proche du mien (40 px contre 50)",
      rep[0].icone.html.enfants[0].tag === "svg" && rep[0].icone.html.enfants[0].enfants.map((e) => e.tag).join() === "path,circle" &&
      rep[0].icone.iconSize[0] === 40);
    const etq = rep[2].icone.html.enfants[1];
    t("🩸 pseudo toujours affiché, posé en texte (textContent), jamais interprété",
      etq.className === "kta-presence-etiquette" && etq.textContent.indexOf("<img src=x onerror=1> · ") === 0 && !/innerHTML/.test(PR));
    // « Masquer une personne » : ni repère ni trace, réversible, plus suivie, oublié en sortie de plan.
    wp.map.getZoom = () => 1; wp.map.setView = () => {};
    P.suivre("a1");
    couches.length = 0;
    t("👁️ masquerPersonne : ni repère ni trace pour elle, les autres restent", P.masquerPersonne("a1", true) === true &&
      P.personneMasquee("a1") && couches.filter((c) => c.type === "repere").length === 2 &&
      couches.filter((c) => c.type === "trace").every((c) => c.o.color !== P.couleurDe("a1")));
    t("👁️ …une personne masquée n'est plus suivie", P.suivi() === null);
    couches.length = 0;
    P.masquerPersonne("a1", false);
    t("👁️ réafficher : son repère revient", !P.personneMasquee("a1") && couches.filter((c) => c.type === "repere").length === 3);
    P.masquerPersonne("b2", true); P.reinitialiser();
    t("👁️ sortie de plan : les masquages sont oubliés", !P.personneMasquee("b2"));
    // Place de vue 3D : marquée « 3D », libellée « en vue 3D », tournée vers son cap ; jamais pour une autre source.
    couches.length = 0;
    P.afficher([{ id: "v1", pseudo: "Val", x: 1, y: 2, source: "vue3d", cap: 450 },
      { id: "v2", pseudo: "Tom", x: 3, y: 4, source: "gps", cap: 90 }]);
    const r3 = couches.filter((c) => c.type === "repere");
    const h3 = r3[0].icone.html, h4 = r3[1].icone.html;
    t("🧊 place de vue 3D : classe, marque « 3D », libellé « en vue 3D », repère tourné vers son cap",
      /kta-presence-vue3d/.test(h3.className) && h3.enfants[1].className === "kta-presence-marque-3d" &&
      h3.enfants[1].textContent === "presence.vue3d.marque" &&
      h3.enfants[2].textContent.indexOf("Val · presence.vue3d.libelle · ") === 0 &&
      h3.enfants[0].style.transform === "rotate(90deg)" && P.liste()[0].source === "vue3d" && P.liste()[0].cap === 90, h3);
    t("🩸 autre source (ou aucune) : position ordinaire, ni marque ni cap", !/kta-presence-vue3d/.test(h4.className) &&
      h4.enfants.length === 2 && !h4.enfants[0].style.transform && P.liste()[1].source === null && P.liste()[1].cap === null);
    const CSS = lire("css/style.css");
    t("🎨 marque « 3D » : pastille et contour pointillé (CSS)", /\.kta-presence-marque-3d \{/.test(CSS) &&
      /\.kta-presence-vue3d \.kta-presence-repere path \{ stroke-dasharray/.test(CSS));
    P.reinitialiser();
  }

  // ── 6 bis ter. LECTURE SEULE et SORTIE DE PLAN ──────
  {
    const IF = lire("js/interface.js");
    const iEd = IF.indexOf('id: "edition"');
    const bloc = iEd >= 0 ? IF.slice(iEd, IF.indexOf("});", iEd)) : "";
    t("🩸 bouton ✏️ (le VRAI, interface.js) : la lecture seule l'empêche de s'armer",
      /ktaEditionRefusee\(\)\)\s*return;\s*window\.modeEdition = true;/.test(bloc));
    t("outils de dessin grisés en lecture seule : 5 groupes, clic coupé, relu à l'ouverture du plan",
      /_KTA_GROUPES_DESSIN = \["edition", "sol", "traces", "zones", "structures"\]/.test(IF) &&
      /kta-outil-lecture-seule"\)\) return;[\s\S]{0,200}stopImmediatePropagation\(\)/.test(IF) &&
      /initInterface\(\);\s*\n[^\n]*\n\s*if \(typeof window\.ktaMajOutilsLectureSeule/.test(lire("js/main.js")));
    t("🩸 clic carte de l'éditeur : refusé en lecture seule", /_editorClickHandler = function\(e\) \{[\s\S]{0,120}ktaEditionRefusee/.test(lire("js/editor.js")));
    t("🩸 fiche d'un tracé / zone / structure : lecture seule = mode lecture (ni note, ni Convertir, ni 🗑️)",
      /_modeDemande === "edit" && typeof window\.ktaEditionRefusee === "function" && window\.ktaEditionRefusee\(true\)/.test(lire("js/utils.js")));
    const CV = lire("js/convertirObjet.js");
    t("🩸 conversion / suppression / niveau d'objet : gardées à l'entrée",
      ["function convertir(", "function supprimer(", "function convertirLot(", "function recollerLot(", "function ouvrir(",
       "function changerNiveau(", "function appliquerTableau("].every((f) =>
        new RegExp(f.replace("(", "\\(") + "[^\\n]*\\n\\s*if \\(typeof window\\.ktaEditionRefusee").test(CV)));
    const { K, w } = nouveauContexte(null);
    let evts = 0;
    w.addEventListener = w.addEventListener || function () {};
    w.dispatchEvent = function (e) { if (e && e.type === "mktm:plan-ferme") evts++; return true; };
    w.CustomEvent = w.CustomEvent || function (type, o) { this.type = type; this.detail = o && o.detail; };
    let reinit = 0;
    w.KtaPresences = { reinitialiser: () => { reinit++; } };
    let sansErreur = true;
    try { K.quitterPlan("accueil"); } catch (e) { sansErreur = false; }
    t("sortie de plan : présences remises à zéro, événement mktm:plan-ferme, sans erreur", sansErreur && reinit === 1 && evts === 1);
    const MA = lire("js/main.js");
    // Retour à l'accueil avec une carte : le démontage prévient l'extension (« accueil »), afficherLoader ne le
    // refait pas (un seul mktm:plan-ferme) ; sans carte, afficherLoader prévient lui-même.
    t("…appelée UNE fois au changement de plan (« plan ») et au retour à l'accueil (« accueil »)",
      /KtaExtensions\.quitterPlan\(versAccueil \? "accueil" : "plan"\)/.test(MA) &&
      /window\.map instanceof window\.L\.Map\) \{\s+_libererRessourcesPlanPrecedent\("accueil"\);\s+\} else \{\s+_quitterNavigationInterPlans\("home"\);\s+if \(window\.KtaExtensions[^\n]*\n\s+try \{ window\.KtaExtensions\.quitterPlan\("accueil"\)/.test(MA) &&
      (MA.match(/KtaExtensions\.quitterPlan\(/g) || []).length === 2);
  }

  // ── 6 bis quater. AUTEUR D'UN OBJET (filtre « Créé par » de l'export) ──────
  {
    const { K } = nouveauContexte(null);
    t("sans extension : auteurObjet → null, filtre auteur non proposé", K.auteurObjet("pt_x") === null && K.aPrise("auteurObjet") === false);
    K.register({ nom: "au1", apiVersion: 1, auteurObjet: (uid) => (uid === "pt_a" ? { createur: " Bob ", modifiePar: 12 } : null) });
    const a = K.auteurObjet("pt_a");
    t("extension : auteur nettoyé (texte seulement)", a && a.createur === "Bob" && a.modifiePar === null);
    const { K: K2 } = nouveauContexte(null);
    K2.register({ nom: "au2", apiVersion: 1, auteurObjet: () => { throw new Error("x"); } });
    t("🩸 extension en erreur → null, aucune exception", K2.auteurObjet("pt_a") === null);
    const SE = lire("js/sessionExporter.js");
    // ⚠️ Découpe sur du CODE (jamais sur un commentaire) ; repère absent → bloc vide → échec.
    const iO = SE.indexOf("window.ouvrirExportSessionModal = function");
    const jO = iO >= 0 ? SE.indexOf("_afficherModal();", iO) : -1;
    const ouvrir = (iO >= 0 && jO > iO) ? SE.slice(iO, jO) : "";
    t("export : le filtre ne touche que les onglets Complet et Avancé, remis à zéro à l'ouverture",
      /_activeTab === "full" \|\| _activeTab === "advanced"/.test(SE) &&
      ouvrir.indexOf('_filtre = { du: "", au: "", auteur: _auteurImpose || "" };') >= 0);
  }

  // ── 6 bis quinquies. GRADES ET HAUTS FAITS (prise profilJeu) ──────
  {
    const { K } = nouveauContexte(null);
    t("sans extension : grades et hauts faits actifs", K.profilJeuActif() === true);
    K.register({ nom: "pj1", apiVersion: 1, profilJeu: () => false });
    t("extension : profilJeu false → grades et hauts faits coupés", K.profilJeuActif() === false);
    const { K: K2 } = nouveauContexte(null);
    K2.register({ nom: "pj2", apiVersion: 1, profilJeu: () => { throw new Error("x"); } });
    t("🩸 extension en erreur → restent actifs (prise d'information), aucune exception", K2.profilJeuActif() === true);
    const HP = lire("js/homeProfile.js");
    t("profil : anneau, bloc grade, hauts faits (calcul ET grille) gardés par _jeuProfilActif ; redessin à l'arrivée d'une extension",
      (HP.match(/!_jeuProfilActif()/g) || []).length >= 4 && /mktm:extensions-changees/.test(HP));
  }

  // ── 6 bis octies. DICTIONNAIRES D'UNE EXTENSION (I18n.ajouter) ──────
  {
    const LM = lire("js/langManager.js");
    t("I18n.ajouter : exposé, ajouts gardés à part et refusionnés à chaque chargement de dico (paresseux, reload)",
      /ajouter:\s+ajouter/.test(LM) && (LM.match(/_fusionnerAjouts\(code\);/g) || []).length >= 3);
    t("🩸 I18n.ajouter : une clé de l'app n'est jamais écrasée (seules les clés posées par l'extension se remplacent)",
      /hasOwnProperty\.call\(d, k\) && !posees\[k\]\) return;/.test(LM));
  }

  // ── 6 bis septies. STATISTIQUES DU PROFIL (prise profilStats) ──────
  {
    const { K } = nouveauContexte(null);
    t("sans extension : aucune statistique d'extension", (await K.profilStatsExtension()).length === 0);
    K.register({ nom: "ps1", apiVersion: 1, profilStats: () => [
      { cle: "plans-org", icone: "☁️", libelle: "Plans", valeur: 12, titre: "t" },
      { cle: "plans-org", icone: "x", libelle: "doublon", valeur: 1 },
      { cle: "mauvaise clé", libelle: "x", valeur: 1 }, { cle: "vide", libelle: "x", valeur: "" }, null
    ] });
    const l = await K.profilStatsExtension();
    t("extension : lignes nettoyées (texte, clé [\\w-] unique, valeur requise)",
      l.length === 1 && l[0].cle === "plans-org" && l[0].valeur === "12" && l[0].icone === "☁️");
    const { K: K2 } = nouveauContexte(null);
    K2.register({ nom: "ps2", apiVersion: 1, profilStats: () => { throw new Error("x"); } });
    t("🩸 extension en erreur → aucune ligne, aucune exception", (await K2.profilStatsExtension()).length === 0);
    const HP = lire("js/homeProfile.js");
    t("profil : score / hauts faits ni proposés ni affichés au bandeau quand le jeu est coupé ; stats d'extension en texte",
      /\(k === "score" \|\| k === "feats"\) && !_jeuProfilActif\(\)/.test(HP) && /\(_jeuProfilActif\(\)\s*\n?\s*\? '<label/.test(HP) &&
      /val\.textContent = "—"/.test(HP) && /_echapStat\(x\.valeur\)/.test(HP));
    t("profil : plans ☁️ comptés à part, noms de types ☁️ jamais dans le dictionnaire durable, cache de stats purgé avec le plan",
      /_estPlanExt/.test(HP) && /if \(!_estPlanExt\(pc\)\) _persisterNoms/.test(HP) &&
      /removeItem\("myktamap_plan_stats_v1_" \+ id\)/.test(lire("js/planRegistry.js")));
    t("profil : 💾 compte les bases IDB « kta_ / myktamap » listées par le navigateur (jamais créées) et isole ☁️",
      /indexedDB\.databases\(\)/.test(HP) && /presentes && presentes\.indexOf\(nom\) < 0/.test(HP) &&
      /n\.indexOf\("kta_"\) === 0 \|\| n\.indexOf\("myktamap"\) === 0/.test(HP) &&
      /acc\.ids\[idCle\]\) acc\.ext \+=/.test(HP) && /home\.profile\.stats\.dontExt/.test(HP));
    t("profil : cache de stats du plan courant recalculé (2 s) après des changements reçus",
      /dispatchEvent\(new CustomEvent\("mktm:changements-appliques"\)\)/.test(lire("js/ktaExtensions.js")) &&
      /addEventListener\("mktm:changements-appliques"[\s\S]{0,200}_persisterStatsPlanCourant\(\)[\s\S]{0,40}2000/.test(HP));
    const SG = lire("js/statsGlobales.js");
    t("stats du plan : répartition par auteur seulement avec la prise auteurObjet, noms échappés",
      /K\.aPrise\("auteurObjet"\)/.test(SG) && /_escapeHtml\(a\.nom != null/.test(SG));
  }

  // ── 6 bis sexies. ALERTES D'UNE EXTENSION (prise alertes, même modale qu'alert.json) ──────
  {
    const { K } = nouveauContexte(null);
    t("sans extension : aucune alerte d'extension", (await K.alertesExtension()).length === 0 && K.aPrise("alertes") === false);
    K.register({ nom: "al1", apiVersion: 1, alertes: { lister: () => [
      { id: "a/1", level: "emergency", title: " Gaz ", message: "Évacuez", released: "2026-10-13T10:00:00Z", source: "🏢 Org", details: ["x", 3, ""] },
      { id: "b", level: "panique", title: "T", released: "2026-10-13T11:00:00Z" },
      { id: "c", title: "sans date" }, null, "texte"
    ] } });
    const l = await K.alertesExtension();
    t("extension : alertes nettoyées, id préfixé ext_, niveau inconnu → info, sans date ni texte écartées",
      l.length === 2 && l[0].id === "ext_a_1" && l[0].title === "Gaz" && l[0].details.length === 1 && l[0].source === "🏢 Org" &&
      l[1].level === "info");
    const { K: K2 } = nouveauContexte(null);
    K2.register({ nom: "al2", apiVersion: 1, alertes: { lister: () => { throw new Error("x"); } } });
    t("🩸 extension en erreur → aucune alerte, aucune exception", (await K2.alertesExtension()).length === 0);
    t("sans `vue`, une alerte d'extension n'est pas « déjà vue » (vue: false)", l.every((x) => x.vue === false));
    const { K: K3 } = nouveauContexte(null);
    K3.register({ nom: "al3", apiVersion: 1, alertes: { lister: () => [
      { id: "v1", title: "T", released: "2026-10-13T10:00:00Z", vue: true },
      { id: "v2", title: "T", released: "2026-10-13T10:00:00Z", vue: "true" },
      { id: "v3", title: "T", released: "2026-10-13T10:00:00Z", vue: 1 }] } });
    const l3 = await K3.alertesExtension();
    t("🩸 « déjà vue » : seul vue === true passe (ni \"true\", ni 1)", l3.length === 3 && l3[0].vue === true &&
      l3[1].vue === false && l3[2].vue === false, l3.map((x) => x.vue));
    const AC = lire("js/alertChecker.js");
    t("AlertChecker : une alerte que l'extension dit vue est acquittée (pas rouverte d'office), seulement pour un id ext_",
      /function _vueParExtension\(a\) \{ return a\.vue === true && String\(a\.id \|\| ""\)\.indexOf\("ext_"\) === 0; \}/.test(AC) &&
      /\.filter\(function\(a\) \{\s*if \(_vueParExtension\(a\)\) return false;/.test(AC));
    const IA6 = lire("js/interfaceAlerts.js");
    const corpsSel = IA6.slice(IA6.indexOf("window.afficherSelecteurAlertes = function"), IA6.indexOf("window.afficherModaleAlerte = function"));
    t("liste de la fenêtre 🚨 : émet mktm:alertes-listees { alertes: [{ id, released }] } après l'avoir posée ; « acquittée » " +
      "aussi pour une alerte ext_ dite vue",
      /appendChild\(modal\);[\s\S]{0,400}mktm:alertes-listees[\s\S]{0,120}id: String\(a\.id \|\| ""\), released: String\(a\.released \|\| ""\)/
        .test(corpsSel) && /if \(a\.vue === true && String\(a\.id \|\| ""\)\.indexOf\("ext_"\) === 0\) return true;/.test(corpsSel));
    t("🔒 sans extension, le signal ne change rien : fermer la liste n'acquitte rien sur l'appareil (dismiss sans argument)",
      /function _fermer\(\) \{[\s\S]{0,300}AlertChecker\.dismiss\(\);/.test(corpsSel));
    const corpsDet = IA6.slice(IA6.indexOf("window.afficherModaleAlerte = function"), IA6.indexOf("window.afficherModaleUpdateDispo"));
    t("🔒 urgence devant : une alerte emergency (strict) retire le détail ou la liste d'une information SANS dismiss " +
      "(pas d'acquittement ni de signal « à l'écran ») et la remet en file ; une urgence affichée n'est jamais retirée",
      /function _urgence\(a\) \{ return !!a && a\.level === "emergency"; \}/.test(AC) &&
      /m\._ktaRecouvrir\(\)/.test(AC) && /neuves\.filter\(_urgence\)\.concat\(revenues,/.test(AC) &&
      /modal\._ktaRecouvrir = function\(\) \{\s*if \(level === "emergency"\) return null;\s*modal\.remove\(\);\s*return \{/
        .test(corpsDet) &&
      /modal\._ktaRecouvrir = function\(\) \{\s*if \(sorted\.some\([^\n]*\)\) return null;\s*modal\.remove\(\);/
        .test(corpsSel) &&
      /removeEventListener\("keydown", _onKey\);\s*return \{ alertes: sorted\.map/.test(corpsSel));
    t("AlertChecker : liste de l'extension fusionnée (check, bouton 🚨), relue à mktm:alertes-changees, attente bornée",
      /KtaExtensions\.alertesExtension\(\)/.test(AC) && /addEventListener\("mktm:alertes-changees"/.test(AC) &&
      /const ALERTES_DELAI_MS = 3000;/.test(lire("js/ktaExtensions.js")));
  }

  // ── 6 bis decies. NOTIFICATIONS DE L'APPAREIL (prise notifications, ligne de la fenêtre 🚨) ──────
  // 🔒 Jamais de demande système surprise : la demande ne part que du bouton de la ligne ; sans extension, rien.
  {
    const noeud = (tag) => {
      const e = { tag, enfants: [], hidden: false, disabled: false, ecoutes: {}, retire: false,
        appendChild(x) { e.enfants.push(x); return x; }, addEventListener(ty, fn) { e.ecoutes[ty] = fn; },
        remove() { e.retire = true; } };
      return e;
    };
    const monde = (permission, reponse) => {
      const demandes = [], ecoutesSw = {};
      const Notification = { permission, requestPermission(cb) { demandes.push(cb); Notification.permission = reponse;
        return Promise.resolve(reponse); } };
      return { demandes, ecoutesSw, extra: { Notification, PushManager: function () {},
        navigator: { serviceWorker: { addEventListener(ty, fn) { ecoutesSw[ty] = fn; } } },
        document: { readyState: "complete", getElementById: () => null, addEventListener() {}, createElement: noeud,
          head: { appendChild() {} } } } };
    };
    const enLigne = (c) => { c.K.appliquerConfig(ON, true); c.K.signaler("on"); return c; };
    const m0 = monde("default", "granted");
    const sans = enLigne(nouveauContexte("server", m0.extra));
    t("sans extension : aucune ligne, aucune demande d'autorisation", sans.K.ligneNotifications() === null && m0.demandes.length === 0);
    const choix = [];
    const m1 = monde("default", "granted");
    const c1 = enLigne(nouveauContexte("server", m1.extra));
    c1.K.register({ nom: "n1", apiVersion: 1, notifications: { proposer: () => true, apresChoix: (p) => { choix.push(p); } } });
    const l1 = c1.K.ligneNotifications();
    t("extension qui la propose, état ON, autorisation « default » : la ligne est là, AUCUNE demande avant le geste",
      !!l1 && m1.demandes.length === 0 && l1.enfants.length === 4);
    const btn = l1.enfants.find((e) => e.ecoutes.click);
    btn.ecoutes.click();
    await new Promise((r) => setTimeout(r, 10));
    t("« Activer » : la demande part dans le geste ; accordée → bouton retiré, état « activé », l'extension l'apprend",
      m1.demandes.length === 1 && btn.retire && choix[0] === "granted" && l1.enfants[3].hidden === false);
    t("autorisation donnée : la ligne ne revient plus", c1.K.ligneNotifications() === null);
    const m2 = monde("default", "denied");
    const c2 = enLigne(nouveauContexte("server", m2.extra));
    const choix2 = [];
    c2.K.register({ nom: "n2", apiVersion: 1, notifications: { proposer: () => true, apresChoix: (p) => { choix2.push(p); } } });
    const l2 = c2.K.ligneNotifications();
    l2.enfants.find((e) => e.ecoutes.click).ecoutes.click();
    await new Promise((r) => setTimeout(r, 10));
    t("refusée : « Désactivé dans les réglages de l'appareil », puis la ligne ne revient plus",
      l2.enfants[3].textContent === "alerts.notif.refusee" && choix2[0] === "denied" && c2.K.ligneNotifications() === null);
    const m3 = monde("default", "granted");
    const c3 = nouveauContexte("server", m3.extra);
    c3.K.register({ nom: "n3", apiVersion: 1, notifications: { proposer: () => true } });
    t("🩸 installation OFF (myktamap.fr) : aucune ligne même avec une extension", c3.K.ligneNotifications() === null);
    enLigne(c3);
    const m4 = monde("default", "granted");
    const c4 = enLigne(nouveauContexte("server", m4.extra));
    c4.K.register({ nom: "n4", apiVersion: 1, notifications: { proposer: () => { throw new Error("x"); } } });
    t("prise en erreur ou qui ne propose pas : aucune ligne, aucune exception", c4.K.ligneNotifications() === null);
    const m5 = monde("default", "granted");
    delete m5.extra.PushManager;
    const c5 = enLigne(nouveauContexte("server", m5.extra));
    c5.K.register({ nom: "n5", apiVersion: 1, notifications: { proposer: () => true } });
    t("navigateur sans Web Push (PushManager absent) : aucune ligne", c5.K.ligneNotifications() === null);
    // Action d'une extension dans la fenêtre 🚨 (alertes.action) : bouton seulement si la prise le dit, état ON.
    const ma = monde("granted", "granted");
    const ca = nouveauContexte("server", ma.extra);
    t("action 🚨 sans extension : aucun bouton", ca.K.actionAlertes(() => {}) === null);
    const traces = [];
    let libelle = "➕ Lancer une alerte";
    ca.K.register({ nom: "a1", apiVersion: 1, alertes: { lister: () => [], action: {
      libelle: () => { if (libelle === "x") throw new Error("x"); return libelle; },
      lancer: () => { traces.push("lancer"); throw new Error("y"); } } } });
    t("🩸 installation OFF : aucun bouton même avec une extension qui le propose", ca.K.actionAlertes(() => {}) === null);
    enLigne(ca);
    const ba = ca.K.actionAlertes(() => { traces.push("fermer"); });
    const boutonA = ba && ba.enfants[0];
    t("action 🚨 proposée (ON) : un bouton au libellé de l'extension, posé en texte",
      !!boutonA && boutonA.textContent === "➕ Lancer une alerte" && !("innerHTML" in boutonA));
    boutonA.ecoutes.click();
    t("toucher : la fenêtre se ferme PUIS l'extension lance son action ; son erreur est avalée",
      traces.join() === "fermer,lancer");
    libelle = null;
    t("libellé null (ex. compte sans le droit) : aucun bouton", ca.K.actionAlertes(() => {}) === null);
    libelle = "x";
    t("libellé en erreur : aucun bouton, aucune exception", ca.K.actionAlertes(() => {}) === null);
    libelle = "y".repeat(200);
    t("libellé borné à 60 caractères", ca.K.actionAlertes(() => {}).enfants[0].textContent.length === 60);
    ca.K.signaler("down");
    libelle = "z";
    t("serveur injoignable (DOWN) : aucun bouton (l'action passe par lui)", ca.K.actionAlertes(() => {}) === null);
    // « Quoi de neuf » (alertes.nouveautes) : pastille et bloc seulement avec une extension qui compte du neuf.
    const mn = monde("granted", "granted");
    const cn = nouveauContexte("server", mn.extra);
    t("quoi de neuf sans extension : compteur 0, aucun bloc", cn.K.compteurNouveautes() === 0 && cn.K.blocNouveautes(() => {}) === null);
    let compte = 3, liste = [];
    const tn = [];
    cn.K.register({ nom: "nv", apiVersion: 1, alertes: { lister: () => [], nouveautes: {
      compter: () => { if (compte === "x") throw new Error("x"); return compte; },
      lister: () => (liste === "x" ? Promise.reject(new Error("x")) : liste) } } });
    t("🩸 installation OFF : compteur 0, aucun bloc même avec une extension qui compte",
      cn.K.compteurNouveautes() === 0 && cn.K.blocNouveautes(() => {}) === null);
    enLigne(cn);
    t("état ON : le compteur de l'extension", cn.K.compteurNouveautes() === 3);
    compte = 0;
    t("rien de neuf (0) : aucun bloc", cn.K.blocNouveautes(() => {}) === null);
    compte = "x";
    t("compter() en erreur : 0, aucune exception", cn.K.compteurNouveautes() === 0);
    compte = "12";
    t("compter() d'une forme inattendue : 0", cn.K.compteurNouveautes() === 0);
    compte = 5000;
    t("compteur borné à 999", cn.K.compteurNouveautes() === 999);
    compte = 2;
    liste = [{ texte: "Plan « Secteur A » — 2 nouveautés", bouton: "Ouvrir",
      ouvrir: () => { tn.push("ouvrir"); throw new Error("y"); } },
      { texte: "", bouton: "Lire", ouvrir: () => {} }, { texte: "t", bouton: "b" }, null,
      { texte: "z".repeat(300), bouton: "w".repeat(80), ouvrir: () => {} }];
    const bn = cn.K.blocNouveautes(() => { tn.push("fermer"); });
    await new Promise((r) => setTimeout(r, 10));
    t("bloc : un titre puis une ligne par sujet valide (sans texte, sans ouvrir() ou nul : écartés)",
      !!bn && bn.enfants.length === 3 && bn.enfants[0].textContent === "alerts.neuf.titre" && !bn.retire);
    const l1n = bn.enfants[1];
    t("ligne : texte et bouton posés en texte", l1n.enfants[0].textContent === "Plan « Secteur A » — 2 nouveautés" &&
      l1n.enfants[1].textContent === "Ouvrir" && !("innerHTML" in l1n.enfants[1]));
    t("ligne : texte borné à 120, bouton à 30", bn.enfants[2].enfants[0].textContent.length === 120 &&
      bn.enfants[2].enfants[1].textContent.length === 30);
    l1n.enfants[1].ecoutes.click();
    t("toucher : la fenêtre se ferme PUIS l'extension ouvre ; son erreur est avalée", tn.join() === "fermer,ouvrir");
    // Ligne garderOuverte : la fenêtre reste, bouton inactif pendant ouvrir(), puis le bloc relit lister().
    let finir = null;
    tn.length = 0;
    liste = [{ texte: "Plan « Secteur A » — 2 nouveautés", bouton: "Ouvrir", ouvrir: () => { tn.push("ouvrir"); } },
      { texte: "Tout effacer", bouton: "Vider", garderOuverte: true,
        ouvrir: () => { tn.push("vider"); return new Promise((ok) => { finir = ok; }); } }];
    const bg = cn.K.blocNouveautes(() => { tn.push("fermer"); });
    await new Promise((r) => setTimeout(r, 10));
    const btnG = bg.enfants[2].enfants[1];
    btnG.ecoutes.click();
    t("garderOuverte : la fenêtre ne se ferme pas, ouvrir() appelé, bouton inactif pendant l'action",
      tn.join() === "vider" && btnG.disabled === true);
    btnG.ecoutes.click();
    t("…un 2e toucher pendant l'action n'appelle rien", tn.join() === "vider");
    liste = [{ texte: "1 compte rendu à lire", bouton: "Lire", ouvrir: () => {} }];
    finir();
    await new Promise((r) => setTimeout(r, 10));
    t("…action finie : le bloc relit lister() et se redessine (anciennes lignes retirées, la nouvelle posée)",
      !bg.retire && bg.enfants[1].retire && bg.enfants[2].retire && bg.enfants.length === 4 &&
      bg.enfants[3].enfants[0].textContent === "1 compte rendu à lire");
    liste = [{ texte: "x", bouton: "Vider", garderOuverte: true, ouvrir: () => { throw new Error("z"); } }];
    const bz = cn.K.blocNouveautes(() => { tn.push("fermer"); });
    await new Promise((r) => setTimeout(r, 10));
    tn.length = 0;
    liste = [];
    bz.enfants[1].enfants[1].ecoutes.click();
    await new Promise((r) => setTimeout(r, 10));
    t("garderOuverte : ouvrir() en erreur avalée, fenêtre gardée ; plus rien à lister → le bloc se retire",
      tn.length === 0 && bz.retire);
    liste = [{ texte: "y", bouton: "Lire", garderOuverte: "oui", ouvrir: () => {} }];
    const bo = cn.K.blocNouveautes(() => { tn.push("fermer"); });
    await new Promise((r) => setTimeout(r, 10));
    bo.enfants[1].enfants[1].ecoutes.click();
    t("garderOuverte autre que true : comportement ordinaire (la fenêtre se ferme)", tn.join() === "fermer");
    liste = [];
    const bv = cn.K.blocNouveautes(() => {});
    await new Promise((r) => setTimeout(r, 10));
    t("liste vide malgré le compteur : le bloc se retire", !!bv && bv.retire);
    liste = "x";
    const be = cn.K.blocNouveautes(() => {});
    await new Promise((r) => setTimeout(r, 10));
    t("lister() en erreur : le bloc se retire, aucune exception", !!be && be.retire);
    cn.K.signaler("down");
    t("serveur injoignable (DOWN) : le compteur gardé reste (pastille hors ligne)", cn.K.compteurNouveautes() === 2);
    const IAn = lire("js/interfaceAlerts.js"), HCn = lire("js/homeConfig.js");
    t("fenêtre 🚨 : le bloc est posé EN TÊTE du corps (après le message sous une urgence), jamais ouvreur de fenêtre",
      /K\.blocNouveautes\(fermer\)/.test(IAn) && /corps\.insertBefore\(n, corps\.firstChild\)/.test(IAn) &&
      /closest\("\.kta-alert-level-emergency"\)/.test(IAn) && !/blocNouveautes|compteurNouveautes/.test(lire("js/alertChecker.js")));
    t("accueil : pastille du bouton 🚨 = compteurNouveautes, redessinée à mktm:nouveautes-changees, retirée à 0",
      /K\.compteurNouveautes\(\)/.test(HCn) && /"mktm:nouveautes-changees"/.test(HCn) && /if \(p\) p\.remove\(\);/.test(HCn) &&
      ["fr", "en", "es"].every((l) => { const d = JSON.parse(lire("lang/" + l + ".json"));
        return !!d["alerts.neuf.titre"] && !!d["home.header.alertNeuf"] && !/[<>]/.test(d["alerts.neuf.titre"] + d["home.header.alertNeuf"]); }));
    const IAa = lire("js/interfaceAlerts.js");
    t("fenêtre 🚨 : l'action est posée dans les trois fenêtres, avec leur fermeture",
      (IAa.match(/_ktaPoserLigneNotif\(modal\.querySelector\("[^"]+"\), function \(\) \{ _fermer\(\); \}\);/g) || []).length === 3 &&
      /K\.actionAlertes\(fermer\)/.test(IAa));
    // Publication refusée par l'utilisateur dans une question de l'extension (erreur `annule: true`) : pas un échec.
    const CCa = lire("js/createConf.js"), MPa = lire("js/majPlan.js");
    t("publication annulée par l'extension (annule: true) : « Publication annulée », ni échec ni fenêtre d'erreur",
      /e && e\.annule === true\) dire\(window\.I18n\.t\("ext\.publier\.annule"\)/.test(CCa) &&
      /er && er\.annule === true\) \{ _toast\(t\("ext\.publier\.annule"\), "info"\); throw er; \}/.test(MPa) &&
      ["fr", "en", "es"].every((l) => !!JSON.parse(lire("lang/" + l + ".json"))["ext.publier.annule"]));
    m1.ecoutesSw.message({ data: { type: "mktm:notification-ouverte", url: "https://inst.test/" } });
    m1.ecoutesSw.message({ data: { type: "autre-chose" } });
    t("messages du SW relayés en événements de la page (liste fermée)",
      c1.w._emis.indexOf("mktm:notification-ouverte") >= 0 && c1.w._emis.indexOf("autre-chose") < 0);
    // Cible d'une notification touchée : app ouverte (événement) et app fermée (paramètre lu une fois au chargement).
    const detailOuverte = (url) => {
      const m = monde("granted", "granted"), c = nouveauContexte("server", m.extra);
      let d = null;
      c.w.dispatchEvent = (e) => { if (e && e.type === "mktm:notification-ouverte") d = e.detail; return true; };
      m.ecoutesSw.message({ data: { type: "mktm:notification-ouverte", url } });
      return d;
    };
    const d1 = detailOuverte("https://inst.test/?kta-notif=alerte:0f8fad5b-d9cb-469f-a165-70867728950e");
    t("app ouverte : la cible de l'adresse est donnée à l'événement (genre:id)",
      !!d1 && d1.cible === "alerte:0f8fad5b-d9cb-469f-a165-70867728950e");
    t("🔒 cible hors forme (balisage, trop d'éléments, trop longue) → null", [
      "https://inst.test/?kta-notif=%3Cimg%20src%3Dx%3E", "https://inst.test/?kta-notif=a:b:c:d:e",
      "https://inst.test/?kta-notif=tache:" + "x".repeat(81), "https://inst.test/"]
      .every((u) => detailOuverte(u).cible === null));
    const demarrer = (search) => {
      const remplace = [];
      const m = monde("granted", "granted");
      Object.assign(m.extra, { URLSearchParams, location: { search, pathname: "/app/", hash: "#x", origin: "https://inst.test" },
        history: { replaceState(a, b, u) { remplace.push(u); } } });
      return { c: nouveauContexte(null, m.extra), remplace };
    };
    const f1 = demarrer("?a=1&kta-notif=tache:0f8fad5b-d9cb-469f-a165-70867728950e:9b2c");
    const n1 = f1.c.K.notificationAuDemarrage(), n2 = f1.c.K.notificationAuDemarrage();
    t("app fermée : la cible du paramètre est rendue UNE fois, puis plus rien (aucun rejeu)",
      !!n1 && n1.cible === "tache:0f8fad5b-d9cb-469f-a165-70867728950e:9b2c" && n2 === null);
    t("…paramètre retiré de la barre au chargement, autres paramètres et ancre gardés",
      f1.remplace.length === 1 && f1.remplace[0] === "/app/?a=1#x");
    const f2 = demarrer("?kta-notif=" + encodeURIComponent("<b>x</b>"));
    t("🔒 paramètre hors forme : retiré quand même, rien rendu", f2.remplace[0] === "/app/#x" &&
      f2.c.K.notificationAuDemarrage() === null);
    const f3 = demarrer("?a=1");
    t("sans paramètre : adresse intacte, rien rendu (sans extension aussi)", f3.remplace.length === 0 &&
      f3.c.K.notificationAuDemarrage() === null);
    const IA = lire("js/interfaceAlerts.js");
    t("fenêtre 🚨 : la ligne est posée dans les trois fenêtres (aucune alerte, sélecteur, détail)",
      (IA.match(/_ktaPoserLigneNotif\(modal\.querySelector/g) || []).length === 3);
    const demandeurs = fs.readdirSync("js").filter((x) => /\.js$/.test(x) && /Notification\s*\.\s*requestPermission\s*\(/
      .test(lire("js/" + x)));
    t("🔒 Notification.requestPermission n'est appelé que dans ktaExtensions.js, une fois (bouton de la ligne)",
      demandeurs.length === 1 && demandeurs[0] === "ktaExtensions.js" &&
      (lire("js/ktaExtensions.js").match(/Notification\.requestPermission\(/g) || []).length === 1);
  }

  // ── 6 quinquies. MODE SECOURS RELIÉ (étude Secours, étapes 1-3) ──────
  {
    const { K } = nouveauContexte(null);
    t("sans extension : aucun bouton Secours, aucun texte, tout est permis",
      K.secoursActions({ scenarioId: "s" }).length === 0 && K.secoursInfoEquipe("s", "g") === "" && K.secoursPeutAvancer("s", "g", "etape") === true);
    K.register({ nom: "se1", apiVersion: 1,
      secoursActions: () => [{ libelle: " Déclencher ", action: () => {} }, { libelle: "", action: () => {} }, { libelle: "x" }],
      secoursInfoEquipe: () => "Comptes : A ★", secoursPeutAvancer: (s, g, q) => q !== "rentree" });
    const a = K.secoursActions({ scenarioId: "s" });
    t("extension : boutons valides seulement (libellé + action)", a.length === 1 && a[0].libelle === "Déclencher");
    t("extension : info d'équipe et garde", K.secoursInfoEquipe("s", "g") === "Comptes : A ★" &&
      K.secoursPeutAvancer("s", "g", "etape") === true && K.secoursPeutAvancer("s", "g", "rentree") === false);
    const { K: K2 } = nouveauContexte(null);
    K2.register({ nom: "se2", apiVersion: 1, secoursPeutAvancer: () => { throw new Error("x"); }, secoursActions: () => { throw new Error("y"); } });
    t("🩸 garde en erreur → REFUS (une permission qui échoue ne laisse pas passer) ; boutons en erreur → aucun",
      K2.secoursPeutAvancer("s", "g", "etape") === false && K2.secoursActions({}).length === 0);
    const { K: K3 } = nouveauContexte(null);
    const nbSans = K3.secoursNbComptesEquipe("s", "g");
    K3.register({ nom: "se3", apiVersion: 1, secoursNbComptesEquipe: (s, g) => (g === "g" ? 3 : g === "e" ? (() => { throw new Error("z"); })() : -2) });
    t("effectif : comptes reliés = 0 sans extension, entier valide avec, 0 si négatif ou en erreur",
      nbSans === 0 && K3.secoursNbComptesEquipe("s", "g") === 3 && K3.secoursNbComptesEquipe("s", "x") === 0 &&
      K3.secoursNbComptesEquipe("s", "e") === 0);
    const SM = lire("js/secoursMode.js");
    t("Mode Secours : chaque avancée passe par la garde (étape, départ/rentrée/rappel, rentrée comptée, rappel)",
      /if \(!_peut\(scenarioId, equipeId, "etape"\)\) return null;/.test(SM) && /_peut\(scenarioId, gid, \{ departAt: "depart"/.test(SM) &&
      /if \(!_peut\(sid, gid, "rentree"\)\) return false;/.test(SM) && /if \(!_peut\(sid, null, "rappel"\)\) return false;/.test(SM));
    t("🩸 un changement reçu n'est jamais ré-émis (pas de boucle entre appareils)",
      /function _emettre\(nom, detail\) \{\n\s*if \(_appliqueDistant\) return;/.test(SM));
  }

  // ── 6 ter. ITINÉRAIRE PUBLIÉ (montré à l'équipe, opt-in) ──────
  {
    const { K, w } = nouveauContexte(null);
    t("sans extension : itinéraire non publié, pas de bouton (aPrise faux)",
      K.itinerairePublie() === false && K.aPrise("itineraire") === false);
    t("sans extension : basculer ne publie rien (→ false)", (await K.basculerItineraire()) === false);
    t("sans carte : aucun itinéraire lu", K.itineraireActuel() === null);
    w.map = {};
    w.getRoads = () => [{ type: "galerie", points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }];
    t("pas d'itinéraire actif → null", K.itineraireActuel() === null);
    w.getRoads = () => [{ type: "itinerary", points: [{ x: 1, y: 2, level: -1 }, { x: 3, y: 4 }],
      waypoints: [{ x: 1, y: 2, source: "tracker" }, { x: 3, y: 4, done: true }] }];
    const it = K.itineraireActuel();
    t("itinéraire actif → points + niveau, étapes sans l'origine tracker",
      it && it.points.length === 2 && it.points[0][2] === -1 && it.points[1][2] === null &&
      it.etapes.length === 1 && it.etapes[0][2] === true);
    t("affichage sans module de rendu → 0, sans erreur", K.afficherItineraires([{ id: "a", pseudo: "b", points: [[1, 2], [3, 4]] }]) === 0);
    let pub = false;
    K.register({ nom: "i1", apiVersion: 1, itineraire: { publie: () => pub, basculer: () => { pub = !pub; } } });
    t("extension déclarée : bouton proposé, bascule effective",
      K.aPrise("itineraire") && (await K.basculerItineraire()) === true && K.itinerairePublie());
    const { K: K2 } = nouveauContexte(null);
    K2.register({ nom: "i2", apiVersion: 1, itineraire: { publie: () => { throw new Error("x"); }, basculer: () => Promise.reject(new Error("y")) } });
    t("🩸 extension en erreur → non publié, aucune exception",
      K2.itinerairePublie() === false && (await K2.basculerItineraire()) === false);
    const { K: K3, w: w3 } = nouveauContexte(null);
    t("itinéraire reçu sans carte → false", K3.appliquerItineraire({ points: [[0, 0], [1, 1]] }) === false);
    let pose = null;
    w3.map = {}; w3.itineraireActiverRoad = (r) => { pose = r; };
    t("🩸 itinéraire reçu invalide (un seul point) → false, rien de posé", K3.appliquerItineraire({ points: [[0, 0], ["x", 1]] }) === false && pose === null);
    t("itinéraire reçu valide → posé (points + niveau, départ en tête des étapes)",
      K3.appliquerItineraire({ points: [[0, 0, -1], [5, 5, -1]], etapes: [[5, 5, false]] }) === true &&
      pose && pose.type === "itinerary" && pose.points[0].level === -1 && pose.waypoints.length === 2);
    t("bouton 🧭 de la fenêtre Itinéraire : seulement si une extension a la prise « itineraire »",
      /X\.aPrise\("itineraire"\)/.test(lire("js/interfaceItineraire.js")));
  }

  // ── 6 bis. RELIRE LA SYNCHRO MAINTENANT (avant de passer un calque en modification) ──────
  {
    const { K } = nouveauContexte(null);
    t("relireChangements sans extension : null (rien à relire, l'appelant reste local)", (await K.relireChangements("ext_1")) === null);
    let vu = null;
    K.register({ nom: "r1", apiVersion: 1, relireChangements: (p) => { vu = p; return Promise.resolve(true); } });
    t("relireChangements : la prise reçoit le plan, true rendu", (await K.relireChangements("ext_1")) === true && vu === "ext_1");
    t("relireChangements sans plan : null, prise non appelée", (await K.relireChangements("")) === null);
    const { K: K2 } = nouveauContexte(null);
    K2.register({ nom: "r2", apiVersion: 1, relireChangements: () => Promise.reject(new Error("x")) });
    const { K: K3 } = nouveauContexte(null);
    K3.register({ nom: "r3", apiVersion: 1, relireChangements: () => "oui" });
    t("🩸 relireChangements en erreur ou forme inattendue : false (jamais « relu » par défaut)",
      (await K2.relireChangements("ext_1")) === false && (await K3.relireChangements("ext_1")) === false);
    t("relireChangements : délai borné (une extension muette ne bloque pas « Modifier »)",
      /RELIRE_DELAI_MS\s*=\s*\d+/.test(lire("js/ktaExtensions.js")));
    t("CalqueSession.rapatrier relit la synchro d'un plan d'extension avant de copier",
      /X\.relireChangements\(planId\)/.test(lire("js/calqueSession.js")));
  }

  // ── 6 ter. CHANGEMENTS REÇUS (synchro entrante) ──────
  {
    const { K, w } = nouveauContexte(null);
    t("sans plan ouvert : rien n'est appliqué (null)", K.appliquerChangements({ editorPoints: [] }) === null);
    const MA = lire("js/main.js");
    const iRestaure = MA.indexOf("window.SessionPersist.onPlanLoaded("), iPret = MA.indexOf("window.KtaExtensions.planCharge(");
    t("🩸 main.js déclare le plan prêt APRÈS la restauration de session (sinon un lot reçu est écrasé)",
      iRestaure > 0 && iPret > iRestaure && MA.indexOf("initEditor();") < iRestaure);
    t("plan pas encore prêt : rien n'est appliqué (null, lot à redemander)", K.appliquerChangements({ editorPoints: [] }) === null);
    K.planCharge();
    // Vrai moteur de fusion (ktaUid.js) + un plan ouvert simulé
    const vm2 = require("vm");
    const ctx = vm2.createContext(w);
    vm2.runInContext(lire("js/ktaUid.js"), ctx, { filename: "ktaUid.js" });
    let pts = [{ uid: "pt_aaaa1111", name: "Local", updatedAt: 100 }, { uid: "pt_bbbb2222", name: "Vieux", updatedAt: 100 }];
    let routes = [{ uid: "rd_cccc3333", type: "chemin", points: [], updatedAt: 100 }, { type: "itinerary", points: [1, 2] }];
    let sauve = 0;
    w.getEditorPoints = () => pts; w.setEditorPoints = (p) => { pts = p; };
    w.getRoads = () => routes; w.setRoads = (r) => { routes = r; };
    w.getZones = () => []; w.setZones = () => {}; w.getStructures = () => []; w.setStructures = () => {};
    w.SessionPersist = { save: () => { sauve++; } };
    const recu = { editorPoints: [{ uid: "pt_aaaa1111", name: "Distant plus récent", updatedAt: 200 }, { uid: "pt_dddd4444", name: "Nouveau", updatedAt: 150 }],
                   roads: [{ uid: "rd_cccc3333", type: "chemin", points: [], updatedAt: 50 }],
                   tombstones: [{ uid: "pt_bbbb2222", deletedAt: 300 }] };
    const res = K.appliquerChangements(recu);
    const parUid = Object.fromEntries(pts.map((p) => [p.uid, p.name]));
    t("le plus récent gagne (objet distant plus récent)", parUid.pt_aaaa1111 === "Distant plus récent");
    t("un objet nouveau arrive", parUid.pt_dddd4444 === "Nouveau");
    t("🩸 une trace de suppression distante retire l'objet", !("pt_bbbb2222" in parUid));
    t("…et elle est gardée localement (il ne ressuscitera pas)", w.KtaUid.getTombstones().some((x) => x.uid === "pt_bbbb2222"));
    t("une version distante plus ancienne ne remplace pas la locale", routes.find((r) => r.uid === "rd_cccc3333").updatedAt === 100);
    t("🩸 l'itinéraire en cours n'est jamais touché", routes.some((r) => r.type === "itinerary" && r.points.length === 2));
    t("la session est sauvegardée", sauve === 1 && res && typeof res.fusionnes === "number");
    recu.editorPoints[0].name = "modifié après coup";
    t("les objets reçus sont copiés (rien de partagé avec l'appelant)", pts.find((p) => p.uid === "pt_aaaa1111").name === "Distant plus récent");
  }

  // ── 6 ter bis. L'ÉCHO DE SES PROPRES ENVOIS NE VIDE PAS CTRL+Z ──────
  {
    const { K, w } = nouveauContexte(null); K.planCharge();
    const vm3 = require("vm");
    vm3.runInContext(lire("js/ktaUid.js"), vm3.createContext(w), { filename: "ktaUid.js" });
    let pts = [{ uid: "pt_eeee5555", name: "Le mien", updatedAt: 500 }];
    let resets = 0, ecritures = 0;
    w.getEditorPoints = () => pts; w.setEditorPoints = (p) => { pts = p; ecritures++; };
    w.getRoads = () => []; w.setRoads = () => {}; w.getZones = () => []; w.setZones = () => {};
    w.getStructures = () => []; w.setStructures = () => {};
    w.SessionPersist = { save() {} };
    w.HistoryManager = { reset() { resets++; }, canUndo: () => true, canRedo: () => false };
    K.appliquerChangements({ editorPoints: [{ uid: "pt_eeee5555", name: "Le mien", updatedAt: 500 }], roads: [], zones: [], structures: [], tombstones: [] });
    t("⏪ écho de son propre envoi (même uid, même date) → historique d'annulation gardé, rien de réécrit",
      resets === 0 && ecritures === 0);
    K.appliquerChangements({ editorPoints: [{ uid: "pt_ffff6666", name: "D'un autre", updatedAt: 600 }], roads: [], zones: [], structures: [], tombstones: [] });
    t("⏪ un vrai objet reçu (d'un autre) → l'historique repart de zéro, comme avant", resets === 1 && ecritures === 1);
  }

  // ── 6 ter ter. CALQUE OUVERT À LA MODIFICATION AILLEURS (copies marquées reçues) ──────
  {
    const { K, w } = nouveauContexte(null); K.planCharge();
    const vm4 = require("vm");
    vm4.runInContext(lire("js/ktaUid.js"), vm4.createContext(w), { filename: "ktaUid.js" });
    let pts = [{ uid: "pt_loc11111", name: "Ici", updatedAt: 100 }];
    let roads = [];
    let recalages = 0;
    w.getEditorPoints = () => pts; w.setEditorPoints = (p) => { pts = p; };
    w.getRoads = () => roads; w.setRoads = (r) => { roads = r; }; w.getZones = () => []; w.setZones = () => {};
    w.getStructures = () => []; w.setStructures = () => {};
    w.SessionPersist = { save() {} };
    w.CalqueSession = { CLE_SOURCE: "_srcCalque", resynchroniser() { recalages++; return {}; } };
    K.appliquerChangements({ editorPoints: [{ uid: "pt_aut22222", name: "Point d'un autre", updatedAt: 200 }], tombstones: [] });
    t("objet reçu sans marque de calque → pas de recalage des calques", recalages === 0);
    K.appliquerChangements({ roads: [{ uid: "rd_cop33333", type: "chemin", points: [], updatedAt: 300, _srcCalque: "c1" }], tombstones: [] });
    t("🩸 copie de calque reçue → recalage (calque d'origine masqué, Exporter/Restituer, plus de « rapatrier »)",
      recalages === 1 && roads.some((r) => r._srcCalque === "c1"));
    K.appliquerChangements({ roads: [{ uid: "rd_cop33333", type: "chemin", points: [], updatedAt: 300, _srcCalque: "c1" }], tombstones: [] });
    t("écho de la même copie (rien de nouveau) → pas de recalage, ni journal ni sauvegarde", recalages === 1);
    K.appliquerChangements({ tombstones: [{ uid: "rd_cop33333", deletedAt: 400 }] });
    t("🩸 copie d'ici supprimée par la synchro → recalage (calque libéré s'il n'a plus de copie)",
      recalages === 2 && roads.length === 0);
    K.appliquerChangements({ editorPoints: [], tombstones: [] });
    t("tour vide → pas de recalage", recalages === 2);
    delete w.CalqueSession;
    t("sans module de calques : réception normale, aucune erreur",
      !!K.appliquerChangements({ roads: [{ uid: "rd_cop44444", type: "chemin", points: [], updatedAt: 500, _srcCalque: "c1" }], tombstones: [] }));
  }

  // ── 6 ter quater. RESTITUTION D'UN CALQUE PARTAGÉE (vrai calqueSession.js) ──────
  // Une restitution n'est JAMAIS une trace de suppression : elle retire chez les autres les copies marquées du
  // calque datées au plus tard de T, et rien d'autre (un objet du calque ne porte pas la marque).
  {
    const { K, w } = nouveauContexte(null); K.planCharge();
    const vm5 = require("vm");
    const ctx5 = vm5.createContext(w);
    vm5.runInContext(lire("js/ktaUid.js"), ctx5, { filename: "ktaUid.js" });
    let pts = [{ uid: "pt_mien1111", name: "Mon point", updatedAt: 100 }];
    let roads = [];
    w.getEditorPoints = () => pts; w.setEditorPoints = (p) => { pts = p; };
    w.getRoads = () => roads; w.setRoads = (r) => { roads = r; }; w.getZones = () => []; w.setZones = () => {};
    w.getStructures = () => []; w.setStructures = () => {};
    w.SessionPersist = { save() {} };
    w.PLAN_CONFIG = { dataLayers: [{ id: "c1", file: "c1.json" }] };
    w.dataLayerGroups = { c1: { __id: "c1" } };
    const surCarte = { c1: true };
    w.map = { hasLayer: (g) => !!surCarte[g.__id], removeLayer: (g) => { surCarte[g.__id] = false; },
      addLayer: (g) => { surCarte[g.__id] = true; } };
    w.I18n = { t: (k) => k };
    vm5.runInContext(lire("js/calqueSession.js"), ctx5, { filename: "calqueSession.js" });
    const copie = (uid, maj, R) => ({ uid, type: "chemin", points: [], updatedAt: maj, _srcCalque: "c1", _srcCalqueDepuis: R });
    K.appliquerChangements({ roads: [copie("rd_cop10000", 150, 100), copie("rd_cop20000", 150, 100)], tombstones: [] });
    t("copies reçues → calque en modification, original masqué",
      w.CalqueSession.estRapatrie("c1") && surCarte.c1 === false && roads.length === 2);
    const res = K.appliquerChangements({ roads: [copie("rd_cop20000", 300, 100)], tombstones: [],
      restitutions: [{ calque: "c1", avant: 200 }] });
    t("🩸 restitution reçue : la copie datée avant T est RETIRÉE",
      !roads.some((r) => r.uid === "rd_cop10000") && res.calques.retires === 1);
    const gardee = roads.find((r) => r.uid !== "rd_cop20000");
    t("🩸 copie modifiée APRÈS T : gardée, marque retirée, uid dérivé (jamais celui du calque)",
      res.calques.gardes === 1 && !!gardee && gardee._srcCalque === undefined && gardee.updatedAt === 300 &&
      !roads.some((r) => r.uid === "rd_cop20000"));
    t("…le calque d'origine revient (plus aucune copie marquée)", !w.CalqueSession.estRapatrie("c1") && surCarte.c1 === true);
    t("🔒 la restitution ne crée AUCUNE trace de suppression", w.KtaUid.getTombstones().length === 0);
    t("mon point (sans marque) est intact", pts.length === 1 && pts[0].uid === "pt_mien1111");
    K.appliquerChangements({ roads: [copie("rd_cop10000", 150, 100)], tombstones: [] });
    t("🩸 copie périmée reçue APRÈS la restitution : retirée aussi (restitutions retenues)",
      !roads.some((r) => r.uid === "rd_cop10000") && surCarte.c1 === true);
    K.appliquerChangements({ roads: [copie("rd_cop10000", 500, 500)], tombstones: [] });
    t("nouveau rapatriement après T : la copie reste, le calque repasse en modification",
      roads.some((r) => r.uid === "rd_cop10000") && w.CalqueSession.estRapatrie("c1"));
    t("changementsDepuis : les restitutions faites ici sont exposées (aucune ici)",
      Array.isArray(K.changementsDepuis(0).restitutions) && K.changementsDepuis(0).restitutions.length === 0);
    w._currentLoadedPlanId = "ext_p1"; K.planCharge("ext_p1");
    w.PlanRegistry = { findById: (id) => (id === "ext_p1" ? { id, type: "ext", extId: "p1" } : null) };
    const rr = w.CalqueSession.restituer("c1");
    const ch = K.changementsDepuis(0).restitutions;
    t("restitution ici sur un plan d'extension → changementsDepuis la donne { calque, avant, uids }",
      rr.partagee === true && ch.length === 1 && ch[0].calque === "c1" && ch[0].avant >= 500 &&
      JSON.stringify(ch[0].uids) === JSON.stringify(["rd_cop10000"]));
    t("…et plus après son instant", K.changementsDepuis(ch[0].avant).restitutions.length === 0);
    t("🔒 restituer ne crée aucune trace", w.KtaUid.getTombstones().length === 0);
  }

  // ── 6 ter quinquies. COPIE DE CALQUE SUPPRIMÉE (trace de copie, vrais calqueSession.js et ktaUid.js) ──────
  // Contrat de la prise : changementsDepuis(ts).tracesCopie = [{ uid, deletedAt }] (à envoyer comme des traces,
  // 🔒 jamais dans un fichier) ; une trace REÇUE sur l'uid d'une copie d'ici est rangée en trace de copie, jamais
  // rendue par getTombstones (lu par les exports) ; la restitution du calque la fait tomber.
  {
    const { K, w } = nouveauContexte(null); K.planCharge();
    const vm6 = require("vm");
    const ctx6 = vm6.createContext(w);
    vm6.runInContext(lire("js/ktaUid.js"), ctx6, { filename: "ktaUid.js" });
    let roads = [];
    w.getEditorPoints = () => []; w.setEditorPoints = () => {};
    w.getRoads = () => roads; w.setRoads = (r) => { roads = r; }; w.getZones = () => []; w.setZones = () => {};
    w.getStructures = () => []; w.setStructures = () => {};
    w.SessionPersist = { save() {} };
    w.PLAN_CONFIG = { dataLayers: [{ id: "c1", file: "c1.json" }] };
    w.dataLayerGroups = { c1: { __id: "c1" } };
    const surCarte = { c1: true };
    w.map = { hasLayer: (g) => !!surCarte[g.__id], removeLayer: (g) => { surCarte[g.__id] = false; },
      addLayer: (g) => { surCarte[g.__id] = true; } };
    w.I18n = { t: (k) => k };
    vm6.runInContext(lire("js/calqueSession.js"), ctx6, { filename: "calqueSession.js" });
    const copie = (uid) => ({ uid, type: "chemin", points: [], updatedAt: 150, _srcCalque: "c1", _srcCalqueDepuis: 100 });
    K.appliquerChangements({ roads: [copie("rd_cpA00000"), copie("rd_cpB00000")], tombstones: [] });
    K.appliquerChangements({ tombstones: [{ uid: "rd_cpA00000", deletedAt: 400 }] });
    t("trace reçue sur une copie d'ici : copie retirée, trace rangée en trace de COPIE (calque connu)",
      roads.length === 1 && JSON.stringify(w.KtaUid.getTracesCopie()) === JSON.stringify([{ uid: "rd_cpA00000", deletedAt: 400, calque: "c1" }]));
    t("🔒 …jamais dans getTombstones (lu par les exports de session)", w.KtaUid.getTombstones().length === 0);
    K.appliquerChangements({ tombstones: [{ uid: "pt_ordi0000", deletedAt: 410 }] });
    t("trace reçue sur un uid sans copie ni calque : trace ordinaire, la trace de copie reste",
      w.KtaUid.getTombstones().length === 1 && w.KtaUid.getTracesCopie().length === 1);
    K.appliquerChangements({ tombstones: [{ uid: "rd_cpB00000", deletedAt: 420 }] });
    t("🩸 toutes les copies supprimées : le calque reste en modification (original masqué, pas ressuscité)",
      roads.length === 0 && w.CalqueSession.estRapatrie("c1") && surCarte.c1 === false);
    const ch = K.changementsDepuis(0);
    t("changementsDepuis : tracesCopie { uid, deletedAt } (sans le calque), hors de `tombstones`",
      JSON.stringify(ch.tracesCopie) === JSON.stringify([{ uid: "rd_cpA00000", deletedAt: 400 }, { uid: "rd_cpB00000", deletedAt: 420 }]) &&
      !ch.tombstones.some((x) => /^rd_cp/.test(x.uid)));
    t("…seulement après le seuil", K.changementsDepuis(400).tracesCopie.length === 1);
    K.appliquerChangements({ tombstones: [], restitutions: [{ calque: "c1", avant: 500 }] });
    t("restitution reçue : les traces de copie tombent, le calque d'origine revient",
      w.KtaUid.getTracesCopie().length === 0 && !w.CalqueSession.estRapatrie("c1") && surCarte.c1 === true);
  }

  // ── 6 ter sexies. DEUX APPAREILS HORS LIGNE SUR LE MÊME CALQUE, APPAREIL NEUF (vrais calqueSession.js et ktaUid.js) ──
  // 🩸 Chacun date ses copies de SON rapatriement : une suppression faite sur l'un perdait contre la copie jamais
  // retouchée de l'autre, rapatriée après (« le plus récent gagne », ici comme au serveur) — l'objet revenait chez tous.
  // Règle : une copie INTACTE ne vaut que l'objet du fichier (`_srcCalqueMaj`), une trace de copie valable l'emporte,
  // et la trace redatée repart (le serveur garde la plus récente). Une copie RETOUCHÉE garde la règle commune.
  // 🩸 Appareil neuf : toutes les copies supprimées ailleurs, il ne reçoit que des traces → calque d'origine affiché.
  // Le serveur est un modèle des règles de l'extension de référence (objet gardé s'il est au moins aussi récent et non
  // supprimé après ; trace gardée si plus récente ; changements = objet vivant, ou trace si deleted_at ≥ updated_at).
  {
    const FIC = { roads: [{ uid: "rd_fic00001", type: "chemin", points: [], updatedAt: 100 },
                          { uid: "rd_fic00002", type: "chemin", points: [], updatedAt: 100 }] };
    const serveur = () => {
      const rows = new Map();
      let seq = 0;
      return {
        envoyer(lot) {
          (lot.roads || []).forEach((o) => {
            const ex = rows.get(o.uid);
            if (ex && (o.updatedAt < ex.maj || (ex.del !== null && ex.del >= o.updatedAt))) return;
            rows.set(o.uid, { data: JSON.parse(JSON.stringify(o)), maj: o.updatedAt, del: ex ? ex.del : null, seq: ++seq });
          });
          (lot.tombstones || []).concat(lot.tracesCopie || []).forEach((tr) => {
            const ex = rows.get(tr.uid);
            if (ex && ex.del !== null && ex.del >= tr.deletedAt) return;
            rows.set(tr.uid, { data: ex ? ex.data : null, maj: ex ? ex.maj : 0, del: tr.deletedAt, seq: ++seq });
          });
        },
        changements(depuis) {
          const out = { roads: [], tombstones: [], seq };
          rows.forEach((r, uid) => {
            if (r.seq <= depuis) return;
            if (r.del !== null && r.del >= r.maj) out.tombstones.push({ uid, deletedAt: r.del });
            else if (r.data) out.roads.push(JSON.parse(JSON.stringify(r.data)));
          });
          return out;
        }
      };
    };
    const vmA = require("vm");
    const appareil = (S, opts) => {
      const { K, w } = nouveauContexte(null); K.planCharge();
      const ctx = vmA.createContext(w);
      w.__now = 0;
      vmA.runInContext("Date.now = function () { return window.__now; };", ctx);
      vmA.runInContext(lire("js/ktaUid.js"), ctx, { filename: "ktaUid.js" });
      let roads = [];
      w.getEditorPoints = () => []; w.setEditorPoints = () => {};
      w.getRoads = () => roads; w.setRoads = (r) => { roads = r; }; w.getZones = () => []; w.setZones = () => {};
      w.getStructures = () => []; w.setStructures = () => {};
      w.SessionPersist = { save() {} };
      const fic = (opts && opts.fic) || FIC;
      w.PLAN_CONFIG = { dataLayers: [{ id: "c1", file: "c1.json" }] };
      w.dataLayerGroups = { c1: { __id: "c1" } };
      // Objets du fichier chargés sur la carte (index des traces de copie, CalqueSession.calqueDesTraces).
      w.ktaCalquesDesRoadsEmbarquees = () => (opts && opts.nonCharge ? [] : fic.roads)
        .filter((o) => o.uid).map((o) => ({ uid: o.uid, calque: "c1" }));
      w._fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(JSON.stringify(fic))) });
      const surCarte = { c1: true };
      w.map = { hasLayer: (g) => !!surCarte[g.__id], removeLayer: (g) => { surCarte[g.__id] = false; },
        addLayer: (g) => { surCarte[g.__id] = true; } };
      w.I18n = { t: (k) => k };
      vmA.runInContext(lire("js/calqueSession.js"), ctx, { filename: "calqueSession.js" });
      const st = { seq: 0, envoi: 0 };
      const a = {
        w, K, surCarte, roads: () => roads,
        heure(h) { w.__now = h; return a; },
        recevoir() { const c = S.changements(st.seq); K.appliquerChangements(c); st.seq = c.seq; return a; },
        envoyer() { const t0 = w.__now; S.envoyer(K.changementsDepuis(st.envoi)); st.envoi = t0; w.__now++; return a; },
        synchro() { return a.recevoir().envoyer(); },
        supprimer(uid) { roads = roads.filter((o) => o.uid !== uid); w.KtaUid.tombstoneCopie(uid, "c1", w.__now); return a; },
        relireTout() { st.seq = 0; return a.recevoir(); },
        a(uid) { return roads.some((o) => o.uid === uid); },
        uids() { return JSON.stringify(roads.map((o) => o.uid)); }
      };
      return a;
    };
    const X = "rd_fic00001", Y = "rd_fic00002";

    // 1. Le second a envoyé ses copies avant que le premier ne revienne en ligne.
    {
      const S = serveur();
      const A = appareil(S), B = appareil(S);
      await A.heure(1000).w.CalqueSession.rapatrier("c1");
      t("rapatrier : chaque copie porte la date de l'objet du fichier (_srcCalqueMaj)",
        A.roads().every((o) => o._srcCalqueMaj === 100 && o.updatedAt === 1000 && o._srcCalqueDepuis === 1000));
      A.heure(1100).supprimer(X);
      await B.heure(1200).w.CalqueSession.rapatrier("c1");
      B.heure(1300).synchro();
      A.heure(1400).synchro();
      t("🩸 deux appareils hors ligne : la copie INTACTE reçue (rapatriée après la suppression) ne ressuscite pas l'objet",
        !A.a(X) && A.a(Y) && A.w.CalqueSession.estRapatrie("c1"), A.uids());
      const tr = A.w.KtaUid.getTracesCopie().find((x) => x.uid === X);
      t("…la trace de copie est redatée à la date de la copie écartée, marquée à renvoyer",
        !!tr && tr.deletedAt === 1200 && tr.calque === "c1" && tr.renvoi === 1400, JSON.stringify(tr));
      B.heure(1500).synchro();
      t("🩸 …le serveur et l'autre appareil suivent : l'objet disparaît chez lui aussi", !B.a(X) && B.a(Y), B.uids());
      A.heure(1600).relireTout(); B.heure(1600).relireTout();
      t("relecture complète des deux côtés : toujours absent, pas de doublon",
        !A.a(X) && !B.a(X) && A.roads().length === 1 && B.roads().length === 1, A.uids() + " / " + B.uids());
      const C = appareil(S);
      C.heure(1700).recevoir();
      t("appareil neuf : reçoit la copie restante, pas l'objet supprimé", !C.a(X) && C.a(Y) && C.w.CalqueSession.estRapatrie("c1"),
        C.uids());
    }

    // 2. Le premier a envoyé sa trace avant que le second ne revienne en ligne (il la reçoit avant d'envoyer).
    {
      const S = serveur();
      const A = appareil(S), B = appareil(S);
      await A.heure(1000).w.CalqueSession.rapatrier("c1");
      A.heure(1100).supprimer(X);
      await B.heure(1200).w.CalqueSession.rapatrier("c1");
      A.heure(1300).synchro();
      B.heure(1400).synchro();
      t("🩸 trace reçue AVANT d'envoyer : la copie intacte d'ici tombe, elle ne repart pas au serveur", !B.a(X) && B.a(Y), B.uids());
      A.heure(1500).synchro();
      t("…l'appareil qui a supprimé ne la revoit pas", !A.a(X) && A.a(Y), A.uids());
    }

    // 3. Envois croisés : la copie intacte écrase la trace au serveur APRÈS le dernier envoi du premier — sa trace
    //    redatée (date antérieure à son curseur d'envoi) doit repartir quand même.
    {
      const S = serveur();
      const A = appareil(S), B = appareil(S);
      await A.heure(1000).w.CalqueSession.rapatrier("c1");
      await B.heure(1050).w.CalqueSession.rapatrier("c1");
      A.heure(1040).supprimer(X);
      B.heure(1100).recevoir();
      A.heure(1150).synchro();
      B.heure(1160).envoyer();
      A.heure(1200).synchro();
      B.heure(1300).synchro();
      t("🩸 trace redatée sous le curseur d'envoi : renvoyée quand même, les deux convergent",
        !A.a(X) && !B.a(X) && A.a(Y) && B.a(Y), A.uids() + " / " + B.uids());
      t("…puis plus renvoyée (curseur après l'instant du renvoi)",
        A.K.changementsDepuis(1201).tracesCopie.every((x) => x.uid !== X));
    }

    // 4. Copie RETOUCHÉE après la suppression : la règle commune s'applique (la retouche gagne).
    {
      const S = serveur();
      const A = appareil(S), B = appareil(S);
      await A.heure(1000).w.CalqueSession.rapatrier("c1");
      A.heure(1100).supprimer(X);
      await B.heure(1200).w.CalqueSession.rapatrier("c1");
      const x = B.roads().find((o) => o.uid === X);
      B.heure(1250); x.name = "retouche"; B.w.KtaUid.touch(x);
      B.heure(1300).synchro();
      A.heure(1400).synchro();
      t("copie retouchée après la suppression : elle gagne (règle commune), retouche gardée",
        A.roads().some((o) => o.uid === X && o.name === "retouche"), A.uids());
    }

    // 5. Trace caduque : antérieure à l'objet du fichier (nouvelle version du plan) → la copie intacte reste.
    {
      const S = serveur();
      const fic2 = { roads: FIC.roads.map((o) => Object.assign({}, o, { updatedAt: 1150 })) };
      const A = appareil(S, { fic: fic2 }), B = appareil(S, { fic: fic2 });
      A.heure(1100).w.KtaUid.tombstoneCopie(X, "c1", 1100);
      await B.heure(1200).w.CalqueSession.rapatrier("c1");
      B.heure(1300).synchro();
      A.heure(1400).recevoir();
      t("trace antérieure à l'objet du fichier : la copie intacte n'est pas écartée", A.a(X), A.uids());
    }

    // 6. Appareil neuf, toutes les copies supprimées ailleurs : il ne reçoit que des traces.
    {
      const S = serveur();
      const A = appareil(S);
      await A.heure(1000).w.CalqueSession.rapatrier("c1");
      A.heure(1100).supprimer(X).supprimer(Y).heure(1200).synchro();
      const C = appareil(S);
      C.heure(1300).recevoir();
      t("appareil neuf : seulement des traces reçues, rangées en traces de copie",
        C.roads().length === 0 && C.w.KtaUid.getTracesCopie().length === 2 && C.w.KtaUid.getTombstones().length === 0);
      for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
      t("🩸 appareil neuf : le calque vidé ailleurs passe en modification vide, l'original n'est plus affiché",
        C.w.CalqueSession.estRapatrie("c1") && C.surCarte.c1 === false && C.roads().length === 0,
        JSON.stringify({ rapatrie: C.w.CalqueSession.estRapatrie("c1"), surCarte: C.surCarte.c1 }));
      // 🔒 Traces livrées AVANT le chargement des calques sur la carte : rangées en traces ORDINAIRES (lues par les
      // exports). La relecture du fichier les range en traces de copie, puis vide le calque.
      const G = appareil(S, { nonCharge: true });
      G.heure(1300).recevoir();
      const avantVerif = G.w.KtaUid.getTombstones().length;
      for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
      t("🔒 traces reçues avant le chargement des calques : rangées en traces de copie à la relecture du fichier",
        avantVerif === 2 && G.w.KtaUid.getTombstones().length === 0 && G.w.KtaUid.getTracesCopie().length === 2,
        JSON.stringify({ avantVerif, ordinaires: G.w.KtaUid.getTombstones().length }));
      t("🩸 …et le calque vidé ailleurs passe en modification vide", G.w.CalqueSession.estRapatrie("c1") && G.surCarte.c1 === false);
      const D = appareil(S);
      D.w.KtaUid.setTracesCopie([{ uid: X, deletedAt: 1100, calque: "c1" }]);
      const v = await D.w.CalqueSession.verifierCalquesVides();
      t("un objet du fichier sans trace : rien ne change (calque d'origine affiché)",
        v.length === 0 && !D.w.CalqueSession.estRapatrie("c1") && D.surCarte.c1 === true);
      D.w.KtaUid.setTombstones([{ uid: Y, deletedAt: 50 }, { uid: "pt_ailleurs", deletedAt: 2000 }]);
      await D.w.CalqueSession.verifierCalquesVides();
      t("trace ordinaire antérieure à l'objet du fichier, ou hors fichier : reste ordinaire",
        D.w.KtaUid.getTombstones().length === 2 && !D.w.CalqueSession.estRapatrie("c1"));
      const E = appareil(S, { fic: { roads: FIC.roads.concat([{ type: "chemin", points: [] }]) } });
      E.w.KtaUid.setTracesCopie([{ uid: X, deletedAt: 1100, calque: "c1" }, { uid: Y, deletedAt: 1100, calque: "c1" }]);
      t("un objet du fichier sans uid : rien ne change",
        (await E.w.CalqueSession.verifierCalquesVides()).length === 0 && E.surCarte.c1 === true);
      const F = appareil(S);
      F.w.KtaUid.setTracesCopie([{ uid: X, deletedAt: 1100, calque: "c1" }, { uid: Y, deletedAt: 1100, calque: "c1" }]);
      F.w.CalqueSession.loadSessionState({ restitutions: { c1: 1150 } });
      t("traces antérieures à une restitution connue : rien ne change",
        (await F.w.CalqueSession.verifierCalquesVides()).length === 0 && F.surCarte.c1 === true);
    }
  }

  // ── 6 quater. ACTIONS DU COMPTE ──────
  {
    const { K } = nouveauContexte(null);
    t("sans extension : aucune action, aucun bloc", K.actionsCompte("profil").length === 0 && K.blocActionsCompte("config", "x") === null);
    const { K: K2 } = nouveauContexte(null);
    K2.register({ nom: "a", apiVersion: 1, actionsCompte: (lieu) => lieu === "config"
      ? [{ libelle: "Gérer les comptes", action() {} }, { libelle: "", action() {} }, { libelle: "sans action" }, null]
      : [{ libelle: "x".repeat(99), action() {} }] });
    t("actions nettoyées (libellé vide / sans action / null écartés)", K2.actionsCompte("config").length === 1);
    t("libellé borné à 60", K2.actionsCompte("profil")[0].libelle.length === 60);
    const { K: K3 } = nouveauContexte(null);
    K3.register({ nom: "b", apiVersion: 1, actionsCompte: () => { throw new Error("x"); } });
    t("🩸 erreur de l'extension → aucune action", K3.actionsCompte("config").length === 0);
  }

  // ── 6 quinquies. DOSSIERS DE L'INSTANCE ──────
  {
    const { K } = nouveauContexte(null);
    t("sans extension : dossiers inconnus (null, rien ne bouge)", (await K.dossiersExtension()) === null);
    const { K: K2 } = nouveauContexte(null);
    K2.register({ nom: "d", apiVersion: 1, plans: { lister: () => [], charger: () => null,
      dossiers: () => [{ id: 7, name: "  Secteur nord ", color: "#f4c542", rule: { tags: ["nord", 3] } }, { id: "x" }, null] } });
    const l = await K2.dossiersExtension();
    t("dossiers nettoyés (sans nom écartés, id en texte, règle filtrée)",
      l.length === 1 && l[0].id === "7" && l[0].name === "Secteur nord" && l[0].rule.tags.join() === "nord");
    const { K: K3 } = nouveauContexte(null);
    K3.register({ nom: "e", apiVersion: 1, plans: { lister: () => [], charger: () => null, dossiers: () => { throw new Error("x"); } } });
    t("🩸 erreur de l'extension → null (les dossiers existants ne sont pas libérés)", (await K3.dossiersExtension()) === null);
  }

  // ── 6 sexies. PHOTOS DES POINTS (prise « photos ») ──────
  {
    const { K } = nouveauContexte(null);
    t("sans extension : completerPoint → 0, completerPlan → { 0, 0 } (rien n'est appelé)",
      (await K.photosCompleterPoint("p", "pt_x")) === 0 &&
      JSON.stringify(await K.photosCompleterPlan("p")) === JSON.stringify({ ajoutees: 0, total: 0 }));
    const appels = [];
    K.register({ nom: "ph", apiVersion: 1, photos: {
      completerPoint: (p, pt) => { appels.push([p, pt]); return Promise.resolve(2); },
      completerPlan: () => Promise.resolve({ ajoutees: 3, total: 7, autre: "x" }) } });
    t("prise photos : arguments transmis, nombre rendu", (await K.photosCompleterPoint("p", "pt_x")) === 2 &&
      appels.length === 1 && appels[0][0] === "p" && appels[0][1] === "pt_x");
    t("prise photos : completerPlan nettoyé ({ ajoutees, total })",
      JSON.stringify(await K.photosCompleterPlan("p")) === JSON.stringify({ ajoutees: 3, total: 7 }));
    const { K: K2 } = nouveauContexte(null);
    K2.register({ nom: "ph2", apiVersion: 1, photos: { completerPoint: () => { throw new Error("x"); },
      completerPlan: () => Promise.reject(new Error("y")) } });
    t("🩸 extension en erreur → 0 / { 0, 0 }, aucune exception",
      (await K2.photosCompleterPoint("p", "a")) === 0 && (await K2.photosCompleterPlan("p")).ajoutees === 0);
    const { K: K3 } = nouveauContexte(null);
    K3.register({ nom: "ph3", apiVersion: 1, photos: { completerPoint: () => "beaucoup", completerPlan: () => null } });
    t("forme inattendue → 0 / { 0, 0 }", (await K3.photosCompleterPoint("p", "a")) === 0 && (await K3.photosCompleterPlan("p")).total === 0);
    const EXT = lire("js/ktaExtensions.js"), U = lire("js/utils.js"), ED = lire("js/editor.js"), PH = lire("js/photos.js");
    t("prise photos : attente bornée à 8 s, prise journalisée à la déclaration",
      /const PHOTOS_DELAI_MS = 8000;/.test(EXT) && /"outilsDev", "photos", "aide", "outilHome"(, "[a-zA-Z]+")*]/.test(EXT));

    // ── Prise « aide » : une rubrique d'extension dans l'Aide intégrée ──
    const { K: A0 } = nouveauContexte(null);
    t("aide : sans extension → null (l'aide reste celle du community)", A0.aide() === null);
    const { K: A1 } = nouveauContexte(null);
    A1.register({ nom: "a1", apiVersion: 1, aide: () => ({ titre: " 🔐 Sécurité ", sections: [
      { titre: "Clés", html: "<p onclick=\"x()\">a</p><script>alert(1)</script><a href=\"javascript:x()\">l</a>" },
      { titre: "", html: "<p>vide</p>" }, null, { titre: "Sans corps" }] }) });
    const a1 = A1.aide();
    t("aide : rubrique lue, entrées invalides écartées", a1 && a1.titre === "🔐 Sécurité" && a1.sections.length === 1 &&
      a1.sections[0].slug === "ext-0");
    t("🩸 aide : ni script, ni gestionnaire on*, ni lien javascript:", a1 && !/script|onclick|javascript:/i.test(a1.sections[0].html) &&
      /<p>a<\/p>/.test(a1.sections[0].html));
    const { K: A2 } = nouveauContexte(null);
    A2.register({ nom: "a2", apiVersion: 1, aide: () => { throw new Error("x"); } });
    const { K: A3 } = nouveauContexte(null);
    A3.register({ nom: "a3", apiVersion: 1, aide: () => ({ titre: "T", sections: "pas une liste" }) });
    t("aide : extension en erreur ou forme inattendue → null", A2.aide() === null && A3.aide() === null);
    const { K: A4 } = nouveauContexte(null);
    A4.register({ nom: "a4", apiVersion: 1, aide: () => ({ titre: "T", sections: [{ id: "cle-coffre", titre: "a", html: "" },
      { id: "Pas Bon!", titre: "b", html: "" }] }) });
    t("aide : id stable « ext-<id> » si valide, sinon le rang", A4.aide().sections.map((s) => s.slug).join() === "ext-cle-coffre,ext-1");
    t("aide : une section d'extension s'ouvre par ktaOuvrirAideSection(« ext-… »)",
      /slug\.indexOf\("ext-"\) === 0/.test(lire("js/interfaceDocs.js")));

    // ── Actions du compte en rubriques : groupe, ligne d'état, action « fin » ──
    const { K: C1 } = nouveauContexte(null);
    const f = () => {};
    C1.register({ nom: "c1", apiVersion: 1, actionsCompte: () => [
      { libelle: "Clés", action: f, groupe: "Mon compte" },
      { libelle: "Sauvegardé", type: "etat", groupe: "Données", lien: "Sauvegarder", action: f },
      { libelle: "Hors ligne", type: "etat" },
      { libelle: "Lien sans action", type: "etat", lien: "x" },
      { libelle: "Sans action" },
      { libelle: "Partir", action: f, type: "fin" }] });
    const ac = C1.actionsCompte("profil");
    t("actions du compte : groupe, état (lien seulement avec une action), fin ; entrée sans action écartée",
      ac.length === 5 && ac[0].groupe === "Mon compte" && ac[1].type === "etat" && ac[1].lien === "Sauvegarder" &&
      ac[2].action === null && !ac[3].lien && ac[3].action === null && ac[4].type === "fin");
    t("actions du compte : forme d'avant (libellé + action) inchangée",
      (() => { const { K } = nouveauContexte(null); K.register({ nom: "c2", apiVersion: 1,
        actionsCompte: () => [{ libelle: "A", action: f }] }); const a = K.actionsCompte("profil");
        return a.length === 1 && a[0].groupe === "" && a[0].type === "" && a[0].action === f; })());
    // ── Tuile d'extension dans Outils ──
    const { K: O0 } = nouveauContexte(null);
    t("outilHome : sans extension → null (aucune tuile)", O0.outilHome() === null && O0.ouvrirOutilHome() === false);
    const { K: O1 } = nouveauContexte(null);
    O1.register({ nom: "o1", apiVersion: 1, outilHome: () => ({ libelle: "  🏢 Mon organisation  " }) });
    t("outilHome : libellé lu et nettoyé", O1.outilHome() && O1.outilHome().libelle === "🏢 Mon organisation");
    const { K: O2 } = nouveauContexte(null);
    O2.register({ nom: "o2", apiVersion: 1, outilHome: () => { throw new Error("x"); } });
    const { K: O3 } = nouveauContexte(null);
    O3.register({ nom: "o3", apiVersion: 1, outilHome: () => null });
    t("outilHome : erreur ou null (non connecté) → aucune tuile", O2.outilHome() === null && O3.outilHome() === null);
    t("outilHome : forme d'origine (un objet) = une tuile dans la liste",
      O1.outilsHome().length === 1 && O1.outilsHome()[0].libelle === "🏢 Mon organisation" && !O1.outilsHome()[0].ouvrir &&
      O3.outilsHome().length === 0);
    const { K: O4 } = nouveauContexte(null);
    let ouverte = 0;
    O4.register({ nom: "o4", apiVersion: 1, outilHome: () => [{ libelle: "A" }, null, { libelle: " " },
      { libelle: "B", ouvrir: () => { ouverte++; } }, { libelle: "C", ouvrir: "pas une fonction" }, { libelle: "D" }] });
    const l4 = O4.outilsHome();
    t("outilHome : liste — entrées invalides écartées, 3 tuiles au plus, `ouvrir` gardé si c'est une fonction",
      l4.length === 3 && l4[0].libelle === "A" && l4[1].libelle === "B" && typeof l4[1].ouvrir === "function" &&
      l4[2].libelle === "C" && !l4[2].ouvrir && O4.outilHome().libelle === "A" && !("ouvrir" in O4.outilHome()));
    t("outilHome : une tuile avec `ouvrir` l'appelle au clic ; rang inconnu → false",
      O4.ouvrirOutilHome(1) === true && ouverte === 1 && O4.ouvrirOutilHome(7) === false);
    const { K: O5 } = nouveauContexte(null);
    O5.register({ nom: "o5", apiVersion: 1, outilHome: () => [{ libelle: "X", ouvrir: () => { throw new Error("x"); } }] });
    t("outilHome : `ouvrir` qui échoue → journalisé, jamais levé", O5.ouvrirOutilHome(0) === true);
    t("outilHome : le lien de « Mon profil » vise la 1re tuile du compte (sans `ouvrir`)",
      EXT.includes("tuiles.findIndex(function (o) { return !o.ouvrir; })"));
    t("outilHome : la tuile suit le compte (mktm:compte-changed) et la fenêtre montre le lieu « outils »",
      EXT.includes('addEventListener("mktm:compte-changed", _poserOutilHome)') &&
      EXT.includes('blocActionsCompte("outils", "")'));
    // ── Pastille d'extension dans l'en-tête de l'accueil ──
    const { K: P0 } = nouveauContexte(null);
    t("pastilleHome : sans extension → null (aucune pastille)", P0.pastilleHome() === null);
    const { K: P1 } = nouveauContexte(null);
    P1.register({ nom: "p1", apiVersion: 1,
      pastilleHome: () => ({ icone: " 🏢 ", titre: " Documentation pro ", url: "https://doc.example.org/pro.html" }) });
    const p1 = P1.pastilleHome();
    t("pastilleHome : icône, titre et URL https lus et nettoyés",
      !!p1 && p1.icone === "🏢" && p1.titre === "Documentation pro" && p1.url === "https://doc.example.org/pro.html");
    const refus = [
      { icone: "🏢", titre: "x", url: "http://doc.example.org/" },
      { icone: "🏢", titre: "x", url: "javascript:alert(1)" },
      { icone: "🏢", titre: "", url: "https://doc.example.org/" },
      { icone: "abcdefgh", titre: "x", url: "https://doc.example.org/" },
      { icone: "🏢", titre: "x" }
    ].every((v, k) => { const { K } = nouveauContexte(null);
      K.register({ nom: "pr" + k, apiVersion: 1, pastilleHome: () => v }); return K.pastilleHome() === null; });
    t("🔒 pastilleHome : http, javascript:, titre vide, icône trop longue ou URL absente → aucune pastille", refus);
    const { K: P2 } = nouveauContexte(null);
    P2.register({ nom: "p2", apiVersion: 1, pastilleHome: () => { throw new Error("x"); } });
    t("pastilleHome : une erreur de l'extension → aucune pastille", P2.pastilleHome() === null);
    t("pastilleHome : posée après 📖, rendue en textContent, ouverte en noopener, suit le compte",
      EXT.includes('aide.parentNode.insertBefore(b, aide.nextSibling)') && EXT.includes("b.textContent = p.icone") &&
      EXT.includes('"_blank", "noopener,noreferrer"') &&
      EXT.includes('addEventListener("mktm:compte-changed", _poserPastilleHome)'));
    // ── Prise « documentation » : un second guide dans 📖 Documentation ──
    const { K: D0 } = nouveauContexte(null);
    t("documentation : sans extension → null (guide classique direct)", D0.documentation() === null);
    const { K: D1 } = nouveauContexte(null);
    D1.register({ nom: "d1", apiVersion: 1, documentation: () => ({ titre: "  Guide B  ", fichiers: {
      fr: "ext/docs/GUIDE.md?v=1.2", en: "ext/docs/GUIDE.en.md", es: "../GUIDE.es.md", de: "https://x.org/G.md",
      it: "ext/G.html", XX: "ext/G.md" } }) });
    const d1 = D1.documentation();
    t("documentation : titre nettoyé, fichiers .md du même site gardés, le reste écarté",
      !!d1 && d1.titre === "Guide B" && JSON.stringify(d1.fichiers) ===
        JSON.stringify({ fr: "ext/docs/GUIDE.md?v=1.2", en: "ext/docs/GUIDE.en.md" }));
    const refusDoc = [
      { titre: "x", fichiers: { en: "ext/G.en.md" } },
      { titre: " ", fichiers: { fr: "ext/G.md" } },
      { titre: "x", fichiers: { fr: "//evil.org/G.md" } },
      { titre: "x", fichiers: { fr: "/ext/G.md" } },
      { titre: "x", fichiers: { fr: "ext/G.md?jeton=1" } },
      { titre: "x", fichiers: "ext/G.md" },
      null
    ].every((v, k) => { const { K } = nouveauContexte(null);
      K.register({ nom: "dr" + k, apiVersion: 1, documentation: () => v }); return K.documentation() === null; });
    t("🔒 documentation : sans fr, titre vide, autre site, chemin absolu, requête, forme inattendue ou null → rien",
      refusDoc);
    const { K: D2 } = nouveauContexte(null);
    D2.register({ nom: "d2", apiVersion: 1, documentation: () => { throw new Error("x"); } });
    t("documentation : une erreur de l'extension → null", D2.documentation() === null);
    const DOCS = lire("js/interfaceDocs.js");
    t("🩸 documentation : la fenêtre ne lit la prise que si elle existe, sinon guide classique direct (myktamap.fr)",
      DOCS.includes('K.aPrise("documentation"))') &&
      /if \(!ext\) \{ _chargerReadme\(_readmePathForLang\(lang\)/.test(DOCS));
    t("documentation : choix des deux guides, la langue changée garde le guide affiché",
      DOCS.includes('bouton("kta-readme-choix-classique"') && DOCS.includes('bouton("kta-readme-choix-extension"') &&
      DOCS.includes("guide:          modal.dataset.guide"));
    t("aide : l'Aide intégrée pose la rubrique avant « Pour aller plus loin »",
      /if \(cat\.cle === "plus-loin"\) ajouterRubriqueExtension\(\);/.test(lire("js/interfaceDocs.js")));
    t("🩸 popup et fiche d'édition n'appellent l'extension que si la prise existe (myktamap.fr : rien)",
      /K\.aPrise\("photos"\)\) \{\s*K\.photosCompleterPoint\(/.test(U) && /!K\.aPrise\("photos"\)\) return;/.test(ED));
    t("🩸 restorePhoto sans opts.source = dépôt d'une EXTENSION (source « extension » : pas de renvoi au serveur)",
      /: "extension";/.test(PH) && /_emettre\(rec\.planId, \[id\], "ajout", source\)/.test(PH));
    const purge = PH.slice(PH.indexOf("function deletePhotosForPlan("), PH.indexOf("function restorePhoto("));
    const vide = PH.slice(PH.indexOf("function clearAll("), PH.indexOf("function getStorageInfo("));
    t("🩸 purges LOCALES (plan retiré, déconnexion, réinitialisation) : AUCUN événement de suppression",
      purge.length > 0 && !/_emettre/.test(purge) && vide.length > 0 && !/_emettre/.test(vide));
    const RESTAURE = ["js/main.js", "js/interfaceImportExport.js", "js/profileExportImport.js"];
    // d'autres options peuvent suivre (`siAbsente: true` pour la fusion du réimport de session)
    t("restaurations de l'app marquées source « import » (session, plan ZIP, profil)",
      RESTAURE.every((f) => /restorePhoto\([\s\S]{0,700}?\}, \{ source: "import"(?:, \w+: \w+)* \}\)/.test(lire(f))));
  }

  // ── 6 septies. IMPORT DE SESSION SUR UN PLAN PARTAGÉ (prise importSession + vrai ktaUid.js) ──────
  {
    const { K, w } = nouveauContexte(null);
    w.PlanRegistry = { findById: (id) => (id === "ext_p1" ? { type: "ext", extId: "p1" } : { type: "local" }) };
    t("sans prise : aucun plan partagé (remplacement de l'app seule)", K.importPartage("ext_p1") === null);
    let appels = 0, rep = { remplacer: true };
    K.register({ nom: "imp", apiVersion: 1, importSession(id) { appels++; if (rep === "panne") throw new Error("x"); return id === "p1" ? rep : null; } });
    t("plan local : null, la prise n'est même pas consultée", K.importPartage("local_1") === null && appels === 0);
    t("plan partagé, remplacement permis → { remplacer: true }", K.importPartage("ext_p1").remplacer === true);
    rep = { remplacer: "oui" };
    t("🔒 remplacer non booléen → refusé (ajout seul)", K.importPartage("ext_p1").remplacer === false);
    rep = "panne";
    const e1 = K.importPartage("ext_p1");
    t("🔒 prise en erreur → plan partagé, remplacement REFUSÉ (ajout seul)", !!e1 && e1.remplacer === false);
    rep = 42;
    t("🔒 forme inattendue → ajout seul", K.importPartage("ext_p1").remplacer === false);
    rep = null;
    t("prise qui rend null → plan non partagé", K.importPartage("ext_p1") === null);

    const ctx = vm.createContext({ Date, JSON, Map, Set, Array, Object, Math, isFinite, crypto: undefined });
    ctx.window = ctx;
    vm.runInContext(lire("js/ktaUid.js"), ctx, { filename: "ktaUid.js" });
    const U = ctx.KtaUid;
    const loc = () => ({
      data: [{ uid: "pt_x", name: "X", updatedAt: 100 }, { uid: "pt_y", name: "Y", updatedAt: 100 }],
      roads: [{ uid: "rd_w", type: "galerie", points: [], updatedAt: 100 }, { type: "itinerary", points: [] }],
      zones: [], structures: [], tombstones: [{ uid: "pt_d", deletedAt: 500 }]
    });
    const fic = () => ({
      data: [{ uid: "pt_z", name: "Z", updatedAt: 50 }, { uid: "pt_x", name: "X du fichier", updatedAt: 200 },
        { uid: "pt_y", name: "Y ancien", updatedAt: 50 }, { uid: "pt_d", name: "D effacé ici", updatedAt: 400 }],
      roads: [{ type: "itinerary", points: [9] }], zones: [], structures: [], tombstones: [{ uid: "pt_q", deletedAt: 300 }]
    });
    const L1 = loc(), F1 = fic();
    const a = U.preparerImport(L1, F1, "ajouter", 9000);
    const nom = (r, u) => (r.data.find((o) => o.uid === u) || {}).name;
    t("Ajouter : rien d'existant ne disparaît (X, Y, tracé, itinéraire d'ici)", nom(a, "pt_y") === "Y" && !!nom(a, "pt_x") &&
      a.roads.length === 2 && a.roads.some((r) => r.type === "itinerary" && !r.points.length));
    t("Ajouter : nouvel objet ajouté et horodaté maintenant (sinon la synchro ne l'envoie jamais)",
      (a.data.find((o) => o.uid === "pt_z") || {}).updatedAt === 9000);
    t("Ajouter : le plus récent gagne (X du fichier), le plus ancien perd (Y d'ici gardé)",
      nom(a, "pt_x") === "X du fichier" && (a.data.find((o) => o.uid === "pt_y") || {}).updatedAt === 100);
    t("🩸 Ajouter : un objet effacé ici après sa version du fichier ne ressuscite pas", !nom(a, "pt_d"));
    t("Ajouter : traces locales inchangées, celles du fichier ignorées, aucune trace créée",
      a.tombstones.length === 1 && a.tombstones[0].uid === "pt_d" && a.supprimes === 0 && a.ajoutes === 1 && a.misAJour === 1);
    t("Ajouter : fonction pure (fichier et objets d'ici non modifiés)",
      F1.data[0].updatedAt === 50 && L1.data[0].name === "X" && L1.data.length === 2);

    const L2 = loc(), F2 = { data: [{ uid: "pt_x", name: "X", updatedAt: 100 }, { uid: "pt_z", name: "Z", updatedAt: 50 }],
      roads: [], zones: [], structures: [], tombstones: [{ uid: "pt_q", deletedAt: 300 }, { uid: "pt_x", deletedAt: 90 }] };
    const r = U.preparerImport(L2, F2, "remplacer", 9000);
    const trace = (u) => (r.tombstones.find((x) => x.uid === u) || {}).deletedAt;
    t("Remplacer : le contenu devient celui du fichier (X, Z), l'itinéraire d'ici reste",
      r.data.map((o) => o.uid).join() === "pt_x,pt_z" && r.roads.length === 1 && r.roads[0].type === "itinerary");
    t("🩸 Remplacer : chaque objet retiré (Y, tracé W) reçoit une trace datée de maintenant",
      trace("pt_y") === 9000 && trace("rd_w") === 9000 && r.supprimes === 2);
    t("Remplacer : objet identique non réhorodaté, objet nouveau horodaté",
      r.data[0].updatedAt === 100 && r.data[1].updatedAt === 9000);
    t("Remplacer : traces d'ici et du fichier gardées, sauf celle d'un objet gardé",
      trace("pt_d") === 500 && trace("pt_q") === 300 && trace("pt_x") === undefined);
    t("aucune trace pour l'itinéraire calculé", r.tombstones.every((x) => x.uid));

    const IE = lire("js/interfaceImportExport.js");
    t("câblage : la fenêtre d'import lit la prise (plan affiché) et propose les deux modes",
      /K\.importPartage\(window\._currentLoadedPlanId\)/.test(IE) && /data-kta-import-mode="' \+ val/.test(IE) &&
      /partage\.remplacer\s*\n?\s*\? _choixMode\("remplacer"/.test(IE));
    t("câblage : plan partagé → KtaUid.preparerImport, traces du fichier jamais posées telles quelles",
      /_preparerIdentitesImport\(dataParsee, !!mode\)/.test(IE) && /if \(!sansTraces\) window\.KtaUid\.setTombstones/.test(IE) &&
      /KtaUid\.preparerImport\(_etatImportLocal\(\), _etatImportFichier\(dataParsee\), mode\)/.test(IE));
    t("🔒 câblage : Remplacer relit le droit au clic et passe par ktaConfirm (nombre d'objets supprimés)",
      /const p2 = _importPartage\(\);\s*\n\s*if \(!p2 \|\| !p2\.remplacer/.test(IE) && /ktaConfirm\(_tp\("confirmRemplacer", \{ n: n \}\)/.test(IE));
    t("câblage : l'import direct (importerSessionJSON) renvoie un plan partagé vers la fenêtre",
      /if \(_importPartage\(\)\) \{ ouvrirImportSession\(file\); return; \}/.test(IE));
    const TE = lire("js/tableEditor.js");
    t("Tableur : un seul chemin (points compris) — KtaConvertir.appliquerTableau, plan partagé lu par importPartage",
      /K\.importPartage\(window\._currentLoadedPlanId\)/.test(TE) &&
      /const sim = KC\.appliquerTableau\(famille, _data, options\(\{ simuler: true \}\)\);/.test(TE) &&
      TE.indexOf("preparerImport") < 0 && TE.indexOf("_remplacerSession") < 0);
    t("🔒 Tableur « Appliquer à la session » : plan partagé, une suppression exige `remplacer` (sinon refus nommé) puis ktaConfirm",
      /if \(!partage \|\| !sim\.supprimes\) return Promise\.resolve\(appliquer\(\)\);/.test(TE) &&
      /if \(!partage\.remplacer\) \{\s*\n\s*window\.ktaAlerte\(window\.I18n\.t\("tabledit\.save\.partage\.refusObjets"/.test(TE) &&
      /window\.ktaConfirm\(window\.I18n\.t\("tabledit\.save\.partage\.confirmObjets"/.test(TE));
  }

  // ── 6 octies. EFFACER LA SESSION SUR UN PLAN PARTAGÉ (prise effacerSession) ──────
  {
    const { K, w } = nouveauContexte(null);
    w.PlanRegistry = { findById: (id) => (id === "ext_p1" ? { type: "ext", extId: "p1" } : { type: "local" }) };
    t("sans prise : null, SYNCHRONE (fenêtre de l'app seule)", K.effacementPartage("ext_p1") === null);
    let appels = 0, rep = { miens: true, tout: false, auteur: "  alice  " };
    K.register({ nom: "eff", apiVersion: 1, effacerSession(id) {
      appels++;
      if (rep === "panne") throw new Error("x");
      if (rep === "rejet") return Promise.reject(new Error("y"));
      return id === "p1" ? rep : null;
    } });
    t("plan local : null, la prise n'est même pas consultée", K.effacementPartage("local_1") === null && appels === 0);
    const r1 = await K.effacementPartage("ext_p1");
    t("plan partagé → { miens, tout, auteur } (auteur borné comme auteurObjet)",
      r1.miens === true && r1.tout === false && r1.auteur === "alice");
    rep = Promise.resolve({ miens: true, tout: true, auteur: "bob" });
    const r2 = await K.effacementPartage("ext_p1");
    t("réponse en promesse acceptée", r2.miens === true && r2.tout === true && r2.auteur === "bob");
    t("`enAttente` absent → 0 (plan partagé, rien en attente)", r1.enAttente === 0 && r2.enAttente === 0);
    rep = { miens: false, tout: false, auteur: "bob", enAttente: 7 };
    t("`enAttente` entier rendu tel quel", (await K.effacementPartage("ext_p1")).enAttente === 7);
    rep = { miens: false, tout: false, auteur: "bob", enAttente: -2 };
    t("🔒 `enAttente` invalide → null (nombre inconnu, l'option reste proposée sans nombre)",
      (await K.effacementPartage("ext_p1")).enAttente === null);
    rep = { miens: true, tout: "oui", auteur: "" };
    const r3 = await K.effacementPartage("ext_p1");
    t("🔒 non booléen refusé ; `miens` sans auteur refusé (rien ne dirait ce qui est à moi)",
      r3.miens === false && r3.tout === false && r3.auteur === null);
    const refus = (r) => !!r && r.miens === false && r.tout === false && r.auteur === null && r.enAttente === null;
    rep = "panne";
    t("🔒 prise en erreur → plan partagé, vidage de l'appareil seul", refus(await K.effacementPartage("ext_p1")));
    rep = "rejet";
    t("🔒 promesse rejetée → vidage de l'appareil seul", refus(await K.effacementPartage("ext_p1")));
    rep = 42;
    t("🔒 forme inattendue → vidage de l'appareil seul", refus(await K.effacementPartage("ext_p1")));
    rep = null;
    t("prise qui rend null → plan non partagé (null synchrone)", K.effacementPartage("ext_p1") === null);
    const EF = lire("js/ktaExtensions.js");
    t("🔒 réponse qui n'arrive pas : bornée (DELAI_EFFACEMENT_MS), puis vidage de l'appareil seul",
      /const DELAI_EFFACEMENT_MS = \d+;/.test(EF) && /setTimeout\(function \(\) \{ r\(refus\); \}, DELAI_EFFACEMENT_MS\)/.test(EF));

    const SP = lire("js/sessionPersist.js"), UT = lire("js/utils.js");
    // Parcours unique (fenêtre « session restaurée » et 📊 Détails de la session) : check-calque-session.js vérifie
    // que les deux entrées l'appellent.
    const i = SP.indexOf("function demanderEffacement(bouton, apres) {");
    const h = i < 0 ? "" : SP.slice(i, i + 4000);
    t("câblage : la fenêtre lit la prise (plan affiché) et ne remplace la fenêtre de l'app que si elle répond",
      /K\.effacementPartage\(window\._currentLoadedPlanId\)/.test(SP) &&
      h.indexOf("if (partage) { _choisirEffacementPartage(partage, msg, calques, go, bouton); return; }") > 0);
    t("🔒 câblage : plan d'extension en lecture seule → « Rien à effacer », sans fenêtre de choix",
      /const ro = typeof window\.ktaEditionRefusee === "function" && window\.ktaEditionRefusee\(true\);/.test(h) &&
      /if \(ro && partageLu\) \{ window\.ktaAlerte\(_t\("session\.partage\.rienServeur"\)\); return; \}/.test(h));
    const ch = SP.slice(SP.indexOf("function _choisirEffacementPartage("), SP.indexOf("// ── Modale « session restaurée »"));
    t("câblage : rien de présélectionné (OK inactif tant qu'on n'a pas choisi) ; aucune option → « rien à effacer »",
      /const choix = \{ options: options, valeur: null, aucunParDefaut: true \};/.test(ch) &&
      /if \(!options\.length\) \{ window\.ktaAlerte\(_t\("session\.partage\.rien"\)\); return null; \}/.test(ch) &&
      /opts\.choix\.aucunParDefaut\) ov\.querySelector\("#kta-confirm-oui"\)\.disabled = true;/.test(UT));
    t("câblage : « Annuler ce qui n'est pas envoyé » si enAttente > 0 ou inconnu ; « mes ajouts » si `miens`, « tout » si `tout`",
      /if \(n === null \|\| n === undefined \|\| n > 0\) \{\s*options\.push\(\{ valeur: "appareil"/.test(ch) && /if \(droits\.miens\) \{\s*\n\s*options\.push\(\{ valeur: "miens"/.test(ch) &&
      /if \(droits\.tout\) \{\s*\n\s*options\.push\(\{ valeur: "tout"/.test(ch));
    t("câblage : la case « Rendre aussi les calques à l'équipe » reste, dans la même fenêtre",
      /opts\.caseACocher = \{ label: _t\("session\.btn\.clearEquipe"\)/.test(ch) && /go\(rendre, null\)/.test(ch));
    t("🔒 câblage : suppression pour tous → prise RELUE au clic, refus nommé, puis ktaConfirm chiffrée",
      /Promise\.resolve\(_effacementPartage\(\)\)\.then\(function\(d2\)/.test(ch) &&
      /if \(!d2 \|\| !\(tout \? d2\.tout : d2\.miens\)\)/.test(ch) && /"session\.partage\.confirmMiens", \{ n: cibles\.length \}/.test(ch) &&
      /\.then\(function\(ok2\) \{ if \(ok2\) go\(rendre, cibles\); \}\)/.test(ch));
    t("🔒 câblage : jamais de trace pour une copie de calque, l'itinéraire ou un portail ; « mes ajouts » = auteurObjet",
      /o\._srcCalque !== undefined/.test(SP) && /KtaUid\.estTransitoire\(o\)\) \|\| \(g === "getEditorPoints" && _estPortail\(o\)\)/.test(SP) &&
      /a\.createur !== auteur/.test(SP));
    t("🔒 câblage : créateur inconnu (auteurObjet null) jamais dans « mes ajouts », nombre annoncé ; boutons « Annuler » + action cochée",
      /if \(inconnus \? !!\(a && a\.createur\) : \(!auteur \|\| !a \|\| a\.createur !== auteur\)\) return;/.test(SP) &&
      /_t\("session\.partage\.inconnus", \{ n: inconnus \}\)/.test(ch) && /cancelLabel: _t\("ui\.confirm\.cancel"\), choix: choix/.test(ch) &&
      /okLabel: _t\("session\.partage\.okMiens"\)/.test(ch) && /okLabel: _t\("session\.partage\.okTout"\)/.test(ch) &&
      /oui\.textContent = o\.okLabel \|\| opts\.okLabel/.test(UT));
    t("🩸 câblage : traces posées APRÈS le vidage (qui les efface), anciennes gardées, datées après l'objet",
      h.indexOf("_viderEtatCourant()") > 0 && h.indexOf("_viderEtatCourant()") < h.indexOf("_tracerEffacement(avant, cibles)") &&
      /U\.setTombstones\(avant\);/.test(SP) && /U\.tombstone\(c\.uid, Math\.max\(now, c\.updatedAt \+ 1\)\)/.test(SP) &&
      /if \(supprimes\) save\(\{ force: true \}\);/.test(h));
    t("ktaConfirm : opts.choix = boutons radio posés par le DOM (textContent), choix relu dans opts.choix.valeur",
      /titre\.textContent = o\.titre \|\| "";/.test(UT) && /opts\.choix\.valeur = o \? o\.valeur : null;/.test(UT));
  }

  // ── 6 nonies. SUPPRESSION EN LOT SUR UN PLAN D'EXTENSION (prise suppressionLot) ──────
  {
    const { K, w } = nouveauContexte(null);
    w.PlanRegistry = { findById: (id) => (id === "ext_p1" ? { type: "ext", extId: "p1" } : { type: "local" }) };
    const lot = [{ famille: "roads", uid: "rd_1" }, { famille: "editorPoints", uid: "" }, { famille: 3 }];
    t("sans prise : null, SYNCHRONE (suppression de l'app seule)", K.suppressionLot("ext_p1", lot) === null);
    let appels = 0, vu = null, rep = null;
    K.register({ nom: "sup", apiVersion: 1, suppressionLot(id, objets) {
      appels++; vu = { id, objets };
      if (rep === "panne") throw new Error("x");
      if (rep === "rejet") return Promise.reject(new Error("y"));
      return rep;
    } });
    t("plan local : null, la prise n'est même pas consultée", K.suppressionLot("local_1", lot) === null && appels === 0);
    t("prise qui rend null (synchrone) → permis, null synchrone", K.suppressionLot("ext_p1", lot) === null);
    t("la prise reçoit l'id de l'extension et [{ famille, uid }] normalisés (uid vide → null)",
      vu.id === "p1" && vu.objets.length === 3 && vu.objets[0].uid === "rd_1" && vu.objets[1].uid === null &&
      vu.objets[2].famille === null);
    rep = true;
    t("true synchrone → permis (null)", K.suppressionLot("ext_p1", lot) === null);
    rep = { permis: true };
    t("{ permis: true } synchrone → permis (null)", K.suppressionLot("ext_p1", lot) === null);
    rep = { permis: false, message: "  Refus fictif  " };
    const r1 = await K.suppressionLot("ext_p1", lot);
    t("{ permis: false, message } → refus avec le message (borné)", r1.permis === false && r1.message === "Refus fictif");
    rep = Promise.resolve({ permis: true });
    const r2 = await K.suppressionLot("ext_p1", lot);
    t("réponse en promesse : permis", r2.permis === true);
    rep = Promise.resolve({ permis: false });
    const r3 = await K.suppressionLot("ext_p1", lot);
    t("refus sans message → message null (texte générique de l'appelant)", r3.permis === false && r3.message === null);
    const refus = (r) => !!r && r.permis === false && r.message === null;
    rep = "panne";
    t("🔒 prise en erreur → refusé", refus(await K.suppressionLot("ext_p1", lot)));
    rep = "rejet";
    t("🔒 promesse rejetée → refusé", refus(await K.suppressionLot("ext_p1", lot)));
    rep = { permis: "oui" };
    t("🔒 forme inattendue → refusé", refus(await K.suppressionLot("ext_p1", lot)));
    const EF = lire("js/ktaExtensions.js");
    t("🔒 réponse qui n'arrive pas : bornée (DELAI_SUPPRESSION_LOT_MS), puis refusée",
      /const DELAI_SUPPRESSION_LOT_MS = \d+;/.test(EF) &&
      /setTimeout\(function \(\) \{ r\(refus\); \}, DELAI_SUPPRESSION_LOT_MS\)/.test(EF));
    const SZ = lire("js/selectionZone.js");
    const cf = SZ.slice(SZ.indexOf("function confirmerEtSupprimer("), SZ.lastIndexOf("window.KtaSelectionZone = {"));
    t("câblage : la suppression en lot consulte la prise (plan affiché) AVANT la fenêtre de confirmation",
      /K\.suppressionLot\(_planId\(\), objets\)/.test(SZ) &&
      cf.indexOf("_permis(objetsAvant)") > 0 && cf.indexOf("_permis(objetsAvant)") < cf.indexOf("window.ktaConfirm("));
    t("🔒 câblage : refus = ktaAlerte (message de la prise, sinon générique), rien supprimé",
      /window\.ktaAlerte\(\(r && r\.message\) \|\| _t\("selm\.suppr\.refuseExtension"\)\)/.test(SZ) &&
      /if \(!ok\) return null;/.test(cf));
    t("🔒 câblage : cases changées → prise relue au clic, avant supprimerLot",
      /_cle\(objets\) === cleAvant \? Promise\.resolve\(true\) : _permis\(objets\)/.test(cf) &&
      cf.lastIndexOf("_permis(objets)") < cf.indexOf("supprimerLot(choisis)"));
  }

  // ── 7. CÂBLAGE (fichiers réels) ──────
  {
    const MAIN = lire("js/main.js"), HL = lire("js/homeLoader.js"), PROF = lire("js/profileExportImport.js"),
      GEN = lire("js/createConf.js"), SW = lire("sw.js");
    const iMods = MAIN.indexOf("await window.KtaExtensions.chargerModules();");
    const iGate = MAIN.indexOf("if (!_gateDelegueeOk && window.UnlockGate && !window.UnlockGate.isUnlocked())");
    const iLic = MAIN.indexOf('if (_scBoot && _scBoot.state === "on" && window.MyKTAMapProLicense');
    t("boot : licence attendue → modules chargés → gate (ordre)", iLic > 0 && iMods > iLic && iGate > iMods);
    t("boot : une gate déléguée franchie remplace la gate community", /try \{ await _gate; _gateDelegueeOk = true;/.test(MAIN));
    // Installation reliée : conditions à l'entrée (connexion / demande), refusables, jamais avant l'écran d'entrée.
    t("boot : installation reliée → conditions passées à la gate déléguée (avantEntree), pas ouvertes en premier",
      /const _legalApresEntree = _legalAFaire\s*&& \(_scOn \|\|/.test(MAIN) &&
      /gateDeleguee\(_legalAEntree\)/.test(MAIN) && /UnlockGate\.ouvrirGate\(_legalAEntree\)/.test(MAIN) &&
      /avantEntree: function\(\) \{ return _ouvrirLegal\(true, true\); \}/.test(MAIN));
    t("boot : filet des conditions après les gates, seulement si toujours pas acceptées",
      /if \(_legalAFaire && !window\.LegalGate\.isAccepted\(\)\) \{/.test(MAIN) &&
      MAIN.indexOf("if (_legalAFaire && !window.LegalGate.isAccepted()) {") > iGate);
    t("🩸 boot : gate déléguée en échec → « Installation indisponible », JAMAIS la gate community",
      /catch \(e\) \{[\s\S]{0,400}await _ktaInstanceIndisponible\(_motifBlocage\(\)\);/.test(MAIN) &&
      /function _ktaInstanceIndisponible\(motif\) \{\s*return new Promise\(function\(\) \{/.test(MAIN));
    // 🔒 Installation sans licence valide : fermée AVANT les modules et la gate community (sinon l'app
    // s'ouvre en community sur les données du dernier utilisateur).
    const iBloc = MAIN.indexOf('if (_motifBlocage() === "licence") {');
    t("🩸 boot : licence pro absente/expirée/refusée → « Installation indisponible », AVANT modules et gate community",
      iBloc > iLic && iBloc < iMods && iBloc < iGate &&
      /if \(_motifBlocage\(\) === "licence"\) \{[\s\S]{0,300}await _ktaInstanceIndisponible\("licence"\);/.test(MAIN));
    const KE = lire("js/ktaExtensions.js"), CSS = lire("css/style.css");
    t("🩸 installation reliée (licence valide ou non) : jamais le splash ni le pied de page community",
      /classList\.toggle\("kta-instance-reliee", !!_connexion && _connexion\.etat !== "off"\)/.test(KE) &&
      /html\.kta-instance-reliee #splashLicense \.kta-licence-community \{ display: none; \}/.test(CSS) &&
      /html\.kta-instance-reliee span\.kta-licence-community \{/.test(CSS));
    const PL = lire("js/proLicense.js");
    t("🩸 licence en cache EXPIRÉE ignorée et purgée (hors ligne aussi)",
      /data\.valid_until < new Date\(\)\.toISOString\(\)\.slice\(0, 10\)\)[\s\S]{0,80}localStorage\.removeItem\(key\)[\s\S]{0,160}return null;/.test(PL));
    t("🩸 boot : module de connexion non chargé → « Installation indisponible »",
      /else if \(_mods && _mods\.demandes > 0 && _mods\.echecs > 0\) \{[\s\S]{0,200}await _ktaInstanceIndisponible\(\);/.test(MAIN));
    t("import : le goulot du kiosque consulte la prise (import simple, multiple, profil)",
      /window\.KtaExtensions\.importAutorise === "function" &&\s*!window\.KtaExtensions\.importAutorise\(\)\) return true;/.test(MAIN));
    t("export de profil : les archives de plans passent par la prise", /window\.KtaExtensions\.exportAutorise\(p\.id\)/.test(PROF));
    t("plans d'extension : inscrits en type « ext » après la découverte serveur", /_decouvrirPlansExtension\(\)/.test(MAIN) && /type: "ext", extId:/.test(MAIN));
    // Gardé selon « Mémoriser le plan dans l'app » ; une copie déjà gardée est toujours mise à jour
    // (sinon l'ancienne passerait pour la courante).
    t("plans d'extension : ouverts via la prise, gardés selon le réglage (copie existante toujours à jour), type conservé",
      /if \(plan\.type === "ext"\) \{/.test(HL) &&
      /typeRegistre: "ext", zipFile: fichier,\s*storeBlob: !!plan\.storedBlob \|\| window\.ktaMemoriserPlanActif\(\)/.test(HL) &&
      /const _estExt = meta\.typeRegistre === "ext";/.test(MAIN) &&
      /type: _estExt \? "ext" : \(_estZipSrv \? "server" : "local"\)/.test(MAIN));
    t("plans d'extension : à l'ouverture, nom et version de l'installation gardés (pas ceux du ZIP)",
      /name: \(_existant && _existant\.name\) \? _existant\.name : planName/.test(MAIN));
    {
      const EXT = lire("js/ktaExtensions.js");
      t("multi-comptes : seules les familles touchées sont réécrites, dessin en cours repris par uid",
        /if \(touches\.roads && window\.setRoads\)/.test(EXT) && /reprendre\("setCurrentRoadByIndex"/.test(EXT));
      t("🩸 multi-comptes : l'historique d'annulation repart de zéro après une réception", /window\.HistoryManager\.reset\(\)/.test(EXT));
      t("lecture seule : prise lectureSeule, erreur = lecture seule, plan local jamais",
        /function lectureSeule\(registreId\)/.test(EXT) && /lecture seule :", e\); return true;/.test(EXT));
      // Le verrou de l'installation ne garde que la SESSION (KMZ, GPX, image, PDF, Secours, ZIP passent) ;
      // son message est important, donc jamais tu en mode « Essentielles ».
      t("export : le goulot ktaExportPlanRefuse garde la session (complet, avancé, conversion) et rien d'autre",
        /if \(tab === "full" \|\| tab === "advanced" \|\| tab === "conversion"\) \{\r?\n\s*if \(typeof window\.ktaExportPlanRefuse/.test(lire("js/sessionExporter.js")) &&
        !/ktaExportPlanRefuse/.test(lire("js/exporter.js")) && !/ktaExportPlanRefuse/.test(lire("js/pdfExport.js")) &&
        !/ktaExportPlanRefuse/.test(lire("js/secoursMode.js")));
      t("export : le refus se dit toujours (toast important, jamais tu par le réglage des notifications)",
        /showToast\(_t\("ext\.export\.refuse"\), "warn", \{ important: true \}\)/.test(EXT));
      const MAINT = lire("js/interfaceMaintenance.js");
      t("🩸 Tout réinitialiser : la session d'une installation est fermée AVANT l'effacement (prise bornée à 3 s)",
        MAINT.indexOf("avantReinitialisation()") > 0 && MAINT.indexOf("avantReinitialisation()") < MAINT.indexOf("localStorage.clear()") &&
        /r\(false\); \}, 3000\)/.test(EXT));
      t("Tout réinitialiser hors ligne : seule la marque « déconnexion en attente » survit à l'effacement",
        MAINT.indexOf("CLE_DECONNEXION_EN_ATTENTE") > MAINT.indexOf("localStorage.clear()"));
      t("session effacée / restaurée : événement mktm:session-cleared",
        /mktm:session-cleared/.test(lire("js/sessionPersist.js")) && /mktm:session-cleared/.test(lire("js/sessionBackups.js")));
    }
    {
      const SEC = lire("js/secoursMode.js");
      const del = SEC.slice(SEC.indexOf("function deleteScenario("), SEC.indexOf("function deleteScenario(") + 1200);
      t("Mode Secours : une suppression voulue émet mktm:secours-scenario-deleted (persistance d'une installation)",
        /mktm:secours-scenario-deleted/.test(del));
      const fifo = SEC.slice(SEC.indexOf("function _saveScenarios("), SEC.indexOf("function _saveScenarios(") + 1500);
      t("🩸 Mode Secours : la purge FIFO (limite locale) n'émet PAS de suppression", !/secours-scenario-deleted/.test(fifo));
    }
    t("Générateur : « Publier » seulement si une extension sait publier",
      /const peutNouveau = !!\(X && X\.aPrise\("publierPlan"\)\);/.test(GEN) &&
      /if \(X && \(peutNouveau \|\| X\.aPrise\("publierVersion"\)\) && typeof window\.ktaConfirm === "function"\)/.test(GEN));
    // 🩸 Un ZIP d'un plan de l'extension rouvert dans le Générateur devenait un SECOND plan (publierPlan) : il doit
    // devenir une nouvelle version, sous la permission de la prise ; une copie = choix explicite « nouveau » seulement.
    t("🩸 Générateur : ZIP reconnu d'un plan d'extension → publierVersion sous versionAutorisee, jamais publierPlan d'office",
      /const cible = await _planExtensionDuZip\(\);/.test(GEN) &&
      /if \(X\.versionAutorisee\(cible\.id\)\) \{[\s\S]{0,400}X\.publierVersion\(\{ planId: cible\.id, blob: blob, nom: name, progression: suivre \}\)/.test(GEN) &&
      (GEN.match(/X\.publierPlan\(/g) || []).length === 1 &&
      /if \(choix === "nouveau"\) \{\s*await envoyer\(function\(suivre\) \{ return X\.publierPlan\(/.test(GEN));
    t("Générateur : ZIP non reconnu ou homonymes → « Mettre à jour quel plan ☁️ ? » parmi les plans à gérer, avant tout plan neuf",
      /const aGerer = _plannerMode === "modifier" \? _plansExtAGerer\(X\) : \[\];/.test(GEN) &&
      /e\.type === "ext" && X\.versionAutorisee\(e\.id\)/.test(GEN) &&
      /X\.publierVersion\(\{ planId: idChoisi, blob: blob, nom: name, progression: suivre \}\)/.test(GEN) &&
      /\} else if \(idChoisi === "" && peutNouveau\) \{\s*choix = "nouveau";/.test(GEN));
    t("🩸 Générateur : plusieurs homonymes → rien de présélectionné, validation inactive jusqu'au choix",
      /let valeur = ambigu \? null :/.test(GEN) && /if \(ambigu\) \{\s*liste\.selectedIndex = 0;\s*ok\.disabled = true;/.test(GEN) &&
      /return \(r && valeur !== null\) \? valeur : null;/.test(GEN));
    t("Générateur : plan d'extension reconnu à l'empreinte de l'archive gardée, sinon à un nom unique",
      /async function _planExtensionDuZip\(\) \{/.test(GEN) &&
      /e\.type === "ext"/.test(GEN) && /memes\.length === 1 \?/.test(GEN));
    t("🩸 Service Worker : une requête d'extension (X-Kta-Ext) ou authentifiée (Authorization) n'est jamais interceptée ni cachée",
      /if \(h && \(h\.get\("X-Kta-Ext"\) \|\| h\.get\("Authorization"\)\)\) return;/.test(SW) &&
      SW.indexOf('h.get("X-Kta-Ext")') < SW.indexOf("event.respondWith("));
    t("Service Worker : les caches myktamap-ext- survivent à l'activation", /const EXT_CACHE_PREFIX = "myktamap-ext-";/.test(SW) && /!_estCacheExt\(key\)/.test(SW));
    const MN = lire("js/main.js");
    t("🩸 accueil : dossiers de l'extension appliqués AVEC ceux de l'index (jamais à leur place)",
      /dossiersExtension\(\)/.test(MN) && /applyIndexFolders\(deIndex\.concat\(/.test(MN));
    const HP = lire("js/homeProfile.js");
    t("carte profil : lit KtaExtensions.compte, se redessine sur mktm:compte-changed",
      /KtaExtensions\.compte\(\)/.test(HP) && /addEventListener\("mktm:compte-changed"/.test(HP));
    t("🩸 carte profil : le compte n'est JAMAIS écrit dans le profil local", !/setSurnom\([^)]*_compte/.test(HP));
    t("modale profil : pseudo verrouillé quand un compte est connecté", /surnomInput\.readOnly = true/.test(HP));
    t("modale profil : actions du compte après la photo, avant le grade", /blocActionsCompte\("profil"/.test(HP) && /insertBefore\(blocCompte, grade\)/.test(HP));
    t("panneau Configuration : bloc « Installation » en tête", /blocActionsCompte\("config"/.test(lire("js/homeConfig.js")));
    const assets = (SW.match(/const ASSETS_TO_CACHE = \[[\s\S]*?\];/) || [""])[0];
    t("🩸 aucun module greffé (pro/) précaché par community", assets.length > 0 && !/["']\.?\/?pro\//.test(assets));
  }

  // ── 8. SERVICE WORKER : PAGES DES DOSSIERS DE MODULES EN RÉSEAU D'ABORD (vrai sw.js) ──────
  // Faux caches, faux réseau ; chaque bac = un SW qui démarre sans mémoire.
  {
    const SCOPE = "https://inst.test/";
    const SWSRC = lire("sw.js");
    const NOM_CACHE = SWSRC.match(/const CACHE_NAME = "([^"]+)"/)[1];
    const rep = (corps, status) => ({ corps, status: status || 200, ok: (status || 200) < 300, type: "basic",
      clone() { return rep(corps, status); }, text() { return Promise.resolve(corps); } });
    const bac = (modules) => {
      const magasins = {}, appels = [];
      const b = { reseau: () => Promise.reject(new Error("hors ligne")), appels, magasins };
      const abs = (r) => new URL(typeof r === "string" ? r : r.url, SCOPE).href;
      const magasin = (nom) => {
        const m = magasins[nom] = magasins[nom] || new Map();
        return {
          match(r, o) {
            const u = abs(r);
            if (o && o.ignoreSearch) {
              for (const [k, v] of m) if (k.split("?")[0] === u.split("?")[0]) return Promise.resolve(v);
            }
            return Promise.resolve(m.get(u));
          },
          put(r, x) { m.set(abs(r), x); return Promise.resolve(); },
          keys() { return Promise.resolve([...m.keys()].map((url) => ({ url }))); },
          delete(r) { return Promise.resolve(m.delete(r.url)); },
        };
      };
      const ecoutes = {};
      // Notifications (prise Web Push) : affichées, pastilles posées, pages prévenues, fenêtres ouvertes — notées.
      const notifs = b.notifs = [], pastilles = b.pastilles = [], messages = b.messages = [], ouvertes = b.ouvertes = [];
      b.pages = [];
      b.ecoutes = ecoutes;
      function Response(corps, init) { return rep(corps, init && init.status); }
      const ctx = vm.createContext({
        self: { registration: { scope: SCOPE, showNotification(titre, o) { notifs.push({ titre, o }); return Promise.resolve(); } },
          location: { origin: "https://inst.test" },
          navigator: { setAppBadge(n) { pastilles.push(n); return Promise.resolve(); },
            clearAppBadge() { pastilles.push(0); return Promise.resolve(); } },
          clients: { matchAll: () => Promise.resolve(b.pages.map((p) => ({ url: p.url,
            postMessage(m) { messages.push(m); }, focus() { p.focus = (p.focus || 0) + 1; return Promise.resolve(); } }))),
          openWindow(u) { ouvertes.push(u); return Promise.resolve(); } },
          addEventListener(type, f) { ecoutes[type] = f; } },
        caches: { open: (n) => Promise.resolve(magasin(n)), has: (n) => Promise.resolve(n in magasins),
          keys: () => Promise.resolve(Object.keys(magasins)) },
        fetch: (r) => { appels.push(abs(r)); return b.reseau(abs(r)); },
        Response, URL, Set, Map, Promise, Error, Date, console: { log() {}, warn() {}, error() {} },
        // Délais du SW raccourcis ; l'éviction (30 s) n'est pas jouée.
        setTimeout: (f, ms) => (ms >= 10000 ? 0 : setTimeout(f, Math.min(ms, 20))), clearTimeout,
      });
      vm.runInContext(SWSRC, ctx, { filename: "sw.js" });
      b.principal = magasin(NOM_CACHE);
      b.principal.put(SCOPE + "data/index.json", rep(JSON.stringify({ config: { serverConnection: { state: "on", modules } } })));
      b.demander = (url, destination) => {
        let p = null;
        ecoutes.fetch({ request: { method: "GET", url: SCOPE + url, destination: destination || "", headers: { get: () => null } },
          respondWith(x) { p = Promise.resolve(x); } });
        return p ? p.then((r) => r && r.corps) : Promise.resolve("(non intercepté)");
      };
      return b;
    };
    const avec = bac(["ext/lang/fr.js?v=1", "ext/mod.js?v=2"]);
    let version = "page v1";
    avec.reseau = (u) => Promise.resolve(rep(version + " " + u));
    t("SW réveillé sans mémoire : la page d'un dossier de module vient du réseau",
      /^page v1 /.test(await avec.demander("ext/compte.html", "document")));
    version = "page v2";
    t("🩸 page modifiée sur le serveur : vue à jour au chargement suivant (plus de copie figée)",
      /^page v2 /.test(await avec.demander("ext/compte.html", "document")));
    t("feuille de style d'un sous-dossier de module : réseau d'abord", /^page v2 /.test(await avec.demander("ext/lang/x.css", "style")));
    avec.principal.put(SCOPE + "ext/docs/G.md", rep("copie figée"));
    t("🩸 guide Markdown (.md) d'un dossier de module : réseau d'abord, jamais une copie figée",
      /^page v2 /.test(await avec.demander("ext/docs/G.md")));
    avec.reseau = () => Promise.reject(new Error("hors ligne"));
    t("hors ligne : la dernière copie est servie",
      /^page v2 .*ext\/compte\.html$/.test(await avec.demander("ext/compte.html", "document")));
    avec.reseau = () => new Promise(() => {});
    t("réseau muet : la copie est servie après le délai", /^page v2 /.test(await avec.demander("ext/compte.html", "document")));
    avec.reseau = () => Promise.resolve(rep("erreur", 503));
    t("serveur en erreur (5xx) : la copie est servie", /^page v2 /.test(await avec.demander("ext/compte.html", "document")));
    avec.reseau = () => Promise.resolve(rep("absente", 404));
    t("réponse du serveur (404) : transmise telle quelle, jamais la copie", (await avec.demander("ext/compte.html", "document")) === "absente");
    avec.reseau = () => Promise.resolve(rep("invitation"));
    await avec.demander("ext/invitation.html?jeton=secret", "document");
    await new Promise((r) => setTimeout(r, 30));
    const clesPages = [...(avec.magasins["myktamap-ext-pages"] || new Map()).keys()];
    t("🔒 copie d'une page gardée SANS sa requête (un jeton ne reste pas sur l'appareil)",
      clesPages.length >= 3 && clesPages.every((k) => k.indexOf("?") < 0));
    avec.appels.length = 0;
    avec.reseau = () => Promise.reject(new Error("hors ligne"));
    avec.principal.put(SCOPE + "index.html", rep("app"));
    avec.principal.put(SCOPE + "css/style.css", rep("css app"));
    avec.principal.put(SCOPE + "ext/mod.js?v=2", rep("module"));
    t("🩸 démarrage de l'app : index.html, css/ et les modules (?v=) restent en cache d'abord, sans réseau",
      (await avec.demander("index.html", "document")) === "app" && (await avec.demander("css/style.css", "style")) === "css app" &&
      (await avec.demander("ext/mod.js?v=2", "script")) === "module" && avec.appels.length === 0);

    const sans = bac([]);
    sans.principal.put(SCOPE + "ext/compte.html", rep("copie"));
    sans.reseau = () => Promise.resolve(rep("neuf"));
    t("sans module déclaré : rien ne change (cache d'abord, aucun cache de pages créé)",
      (await sans.demander("ext/compte.html", "document")) === "copie" && !("myktamap-ext-pages" in sans.magasins));
    sans.reseau = (u) => Promise.resolve(rep(/index\.json/.test(u)
      ? JSON.stringify({ config: { serverConnection: { state: "on", modules: ["ext/mod.js?v=1"] } } }) : "neuf"));
    await sans.demander("data/index.json");
    await new Promise((r) => setTimeout(r, 30));
    t("index relu en ligne qui déclare un module : ses pages passent en réseau d'abord sans attendre un réveil",
      (await sans.demander("ext/compte.html", "document")) === "neuf");
    const racine = bac(["mod.js?v=1"]);
    racine.principal.put(SCOPE + "page.html", rep("copie"));
    racine.principal.put(SCOPE + "css/style.css", rep("css app"));
    t("🩸 module posé à la racine : l'app elle-même ne passe pas en réseau d'abord",
      (await racine.demander("page.html", "document")) === "copie" &&
      (await racine.demander("css/style.css", "style")) === "css app" && racine.appels.length === 0);

    // ── 8 bis. NOTIFICATIONS POUSSÉES (prise Web Push, contrat minimal) ──
    const pousser = async (b, donnees) => {
      let p = null;
      b.ecoutes.push({ data: donnees === undefined ? null : { json() { return typeof donnees === "string" ? JSON.parse(donnees) : donnees; } },
        waitUntil(x) { p = x; } });
      await p;
    };
    t("🔒 sw.js n'importe aucun script (pas d'importScripts) : la prise Web Push n'exécute que son contrat",
      !/importScripts\s*\(/.test(SWSRC));
    t("🩸 les modules déclarés (jusqu'à 32, comme valider) sont tous gardés dans le cache durable",
      /\.slice\(0, 32\)/.test(SWSRC) && !/\.slice\(0, 20\)/.test(SWSRC));
    const nu = bac([]);
    await pousser(nu, { titre: "x", pastille: 3 });
    t("sans extension déclarée : un message reçu ne montre rien, ne pose aucune pastille, ne prévient aucune page",
      nu.notifs.length === 0 && nu.pastilles.length === 0 && nu.messages.length === 0);
    const off = bac(["ext/mod.js?v=1"]);
    off.principal.put(SCOPE + "data/index.json", rep(JSON.stringify({ config: { serverConnection: { state: "off", modules: ["ext/mod.js"] } } })));
    await pousser(off, { titre: "x" });
    t("connexion « off » dans l'index : rien n'est affiché", off.notifs.length === 0);
    const pu = bac(["ext/mod.js?v=1"]);
    pu.pages.push({ url: SCOPE + "#x" });
    await pousser(pu, { titre: "MyKTAMap : du nouveau", corps: "  ligne\n  deux ", url: "./#plan", pastille: 4, tag: "kta-nouveau" });
    const n0 = pu.notifs[0];
    t("extension déclarée : titre et corps (texte nettoyé), tag, adresse de l'app gardée pour le toucher",
      n0 && n0.titre === "MyKTAMap : du nouveau" && n0.o.body === "ligne deux" && n0.o.tag === "kta-nouveau" &&
      n0.o.data.url === SCOPE + "#plan" && n0.o.requireInteraction === false);
    t("la pastille de l'icône prend le nombre du message ; les pages ouvertes sont prévenues",
      pu.pastilles[0] === 4 && pu.messages.some((m) => m.type === "mktm:notification-recue"));
    await pousser(pu, { titre: "x".repeat(300), url: "https://ailleurs.example/vol", pastille: 0, tag: "<script>", urgent: true });
    const n1 = pu.notifs[1];
    t("🔒 bornes : titre 80 car., adresse d'une autre origine → l'accueil, tag douteux → tag par défaut ; urgent reste à l'écran",
      n1.titre.length === 80 && n1.o.data.url === SCOPE && n1.o.tag === "kta-push" && n1.o.requireInteraction === true &&
      n1.o.renotify === true && pu.pastilles[1] === 0);
    await pousser(pu, undefined);
    await pousser(pu, "pas du json");
    t("🩸 message vide ou illisible : une notification quand même (sinon le navigateur punit l'abonnement)",
      pu.notifs.length === 4 && pu.notifs[3].titre === "MyKTAMap");
    let fermee = false, att = null;
    pu.ecoutes.notificationclick({ notification: { data: { url: SCOPE + "#plan" }, close() { fermee = true; } },
      waitUntil(x) { att = x; } });
    await att;
    t("toucher : notification fermée, l'app ouverte prend le focus et reçoit l'adresse",
      fermee && pu.pages[0].focus === 1 && pu.ouvertes.length === 0 &&
      pu.messages.some((m) => m.type === "mktm:notification-ouverte" && m.url === SCOPE + "#plan"));
    pu.pages.length = 0;
    pu.ecoutes.notificationclick({ notification: { data: { url: "javascript:alert(1)" }, close() {} }, waitUntil(x) { att = x; } });
    await att;
    t("🔒 app fermée : elle s'ouvre, jamais sur une adresse hors de l'app", pu.ouvertes[0] === SCOPE);
    pu.ecoutes.pushsubscriptionchange({ waitUntil(x) { att = x; } });
    pu.pages.push({ url: SCOPE });
    pu.ecoutes.pushsubscriptionchange({ waitUntil(x) { att = x; } });
    await att;
    t("abonnement renouvelé par le navigateur : les pages ouvertes le disent à l'extension",
      pu.messages.some((m) => m.type === "mktm:abonnement-push-change"));
  }

  // ── ALLER À UN OBJET (action neutre allerAObjet) et ALERTE À L'ÉCRAN (mktm:alerte-affichee) ──
  {
    const c = nouveauContexte(null);
    t("allerAObjet sans carte ni plan : false, rien ne bouge", c.K.allerAObjet("pt_a") === false);
    const vues = [], niveaux = [];
    c.w.map = { setView: (ll) => { vues.push(ll); }, getZoom: () => 3 };
    c.w.convertCoord = (x, y) => [100 - y, x];
    c.w.APP_CONFIG = { multiLevel: true, visibleLevels: [0] };
    c.w.ktaSetActiveLevel = (n) => { niveaux.push(n); c.w.APP_CONFIG.visibleLevels.push(n); return true; };
    c.w.getEditorPoints = () => [{ uid: "pt_a", x: 10, y: 20, level: -1, nom: "A" }, { uid: "pt_j", x: 1, y: 1, niveaux: [2, 3] }];
    c.w.getRoads = () => [{ uid: "rd_b", points: [{ x: 0, y: 0 }, { x: 10, y: 10 }] },
      { uid: "rd_i", type: "itinerary", points: [{ x: 1, y: 1 }] }];
    c.w.getZones = () => [{ uid: "zn_v", points: [] }]; c.w.getStructures = () => [];
    // Calques du plan (ZIP, lecture seule) : cherchés APRÈS la session (une copie de session garde l'uid du calque).
    c.w.getAllEmbeddedPoints = () => [{ uid: "pt_c", x: 50, y: 60, level: 0, nom: "C", tags: ["puits"] },
      { uid: "pt_a", x: 1, y: 1, nom: "copie" }];
    c.w.getAllEmbeddedRoads = () => [{ uid: "rd_c", type: "principal", points: [{ x: 0, y: 0 }, { x: 4, y: 4 }, { x: 8, y: 0 }] }];
    c.w.getAllEmbeddedZones = () => [{ uid: "zn_c", type: "eau", level: 3, points: [{ x: 20, y: 20 }, { x: 30, y: 20 }, { x: 30, y: 30 }] }];
    c.w.getAllEmbeddedStructures = () => [];
    c.w.LegendCustomization = { getLabel: (cat, k) => cat + ":" + k };
    t("objetParUid avant que le plan soit prêt : null", c.K.objetParUid("pt_c") === null);
    t("🩸 plan pas prêt (chargement) : false, la carte ne bouge pas", c.K.allerAObjet("pt_a") === false && vues.length === 0);
    c.w._currentLoadedPlanId = "ext_1";
    c.K.planCharge("ext_1");
    t("point d'un niveau masqué : il devient le niveau de travail, carte centrée sur lui",
      c.K.allerAObjet("pt_a") === true && niveaux[0] === -1 && vues[0][0] === 80 && vues[0][1] === 10);
    t("jonction : le premier niveau desservi si aucun n'est affiché",
      c.K.allerAObjet("pt_j") === true && niveaux[1] === 2);
    t("tracé d'un niveau affiché : centroïde, niveau inchangé",
      c.K.allerAObjet("rd_b") === true && niveaux.length === 2 && vues[2][0] === 95 && vues[2][1] === 5);
    t("uid inconnu, itinéraire calculé, objet sans position : false",
      c.K.allerAObjet("pt_zz") === false && c.K.allerAObjet("rd_i") === false && c.K.allerAObjet("zn_v") === false &&
      c.K.allerAObjet(5) === false && vues.length === 3);
    const oc = c.K.objetParUid("pt_c");
    t("objetParUid : un point d'un CALQUE du plan est trouvé (nom, ancre, niveaux, famille, source, libellé du type)",
      !!oc && oc.nom === "C" && oc.x === 50 && oc.y === 60 && oc.niveaux.join() === "0" && oc.famille === "editorPoints" &&
      oc.source === "calque" && oc.typeLibelle === "icones:puits", oc);
    const oa = c.K.objetParUid("pt_a"), orc = c.K.objetParUid("rd_c"), oz = c.K.objetParUid("zn_c");
    t("objetParUid : la session gagne sur le calque ; tracé = sommet du milieu ; zone de calque, ses niveaux",
      oa.source === "session" && oa.nom === "A" && oa.x === 10 && orc.x === 4 && orc.y === 4 && orc.typeLibelle === "traces:principal" &&
      oz.famille === "zones" && oz.niveaux.join() === "3" && oz.source === "calque");
    oc.nom = "modifié";
    t("objetParUid rend une COPIE ; uid inconnu, itinéraire, objet sans position, forme invalide : null",
      c.K.objetParUid("pt_c").nom === "C" && c.K.objetParUid("pt_zz") === null && c.K.objetParUid("rd_i") === null &&
      c.K.objetParUid("zn_v") === null && c.K.objetParUid(null) === null);
    const pr = c.K.objetsProches(49, 59, 3);
    t("objetsProches : du plus proche au plus loin (session et calques), borné ; coordonnées non finies : []",
      pr.length === 3 && pr[0].uid === "pt_c" && pr[0].source === "calque" && pr[1].uid === "zn_c" &&
      c.K.objetsProches(NaN, 1).length === 0 && c.K.objetsProches(0, 0, 500).length <= 20, pr.map((o) => o.uid));
    t("allerAObjet : un objet d'un CALQUE du plan (zone sur un niveau masqué) → niveau changé, carte centrée",
      c.K.allerAObjet("zn_c") === true && niveaux[2] === 3 && Math.abs(vues[3][1] - 80 / 3) < 1e-9);
    t("allerAObjet : objet absent du plan affiché + dernière position donnée → carte à cette position, son niveau",
      c.K.allerAObjet("pt_parti", { x: 7, y: 9, niveaux: [5], nom: "Ancien" }) === true && niveaux[3] === 5 &&
      vues[4][0] === 91 && vues[4][1] === 7);
    t("allerAObjet : repli invalide (coordonnées non finies) → false, rien ne bouge",
      c.K.allerAObjet("pt_parti", { x: "7", y: 9 }) === false && c.K.allerAObjet("pt_parti", { x: NaN, y: 1 }) === false &&
      vues.length === 5);
    // ── Repères d'une extension (afficherReperes) : calque générique, affichage seulement ──
    t("afficherReperes sans module de rendu : 0, sans erreur", c.K.afficherReperes("taches", [{ id: "t1", uid: "pt_a" }]) === 0);
    const elt = (tag) => ({ tag, attrs: {}, dataset: {}, enfants: [], className: "", textContent: "", title: "",
      setAttribute(k, v) { this.attrs[k] = String(v); }, appendChild(e) { this.enfants.push(e); return e; } });
    const marqueurs = [];
    c.w.document.createElement = elt;
    c.w.map.removeLayer = () => {}; c.w.setInterval = () => 1; c.w.clearInterval = () => {};
    c.w.L = { layerGroup: () => ({ addTo(m) { this._map = m; return this; } }), divIcon: (o) => o,
      marker: (ll, o) => { const mk = { ll, o, ecoutes: {}, on(ev, fn) { this.ecoutes[ev] = fn; return this; },
        addTo() { marqueurs.push(mk); return this; } }; return mk; } };
    const cx = vm.createContext(c.w);
    vm.runInContext("var L = window.L;", cx);
    vm.runInContext(lire("js/ktaPresences.js"), cx, { filename: "ktaPresences.js" });
    c.w.passeFiltreNiveau = (it) => c.w.APP_CONFIG.visibleLevels.indexOf(it.level) >= 0;
    c.w.APP_CONFIG.visibleLevels = [0];
    const touches = [];
    const n1 = c.K.afficherReperes("taches", [
      { id: "t1", uid: "pt_a", teinte: "erreur", symbole: "⚠️", titre: "<b>Danger</b>", nombre: 3 },
      { id: "t2", uid: "rd_b", teinte: "#ff0000", symbole: "abcdef" },
      { id: "t3", uid: "pt_zz" }, { id: "t4", uid: "rd_i" }, { id: "t5", uid: "zn_v" }, { id: "t6", x: 7, y: 8 },
      { uid: "pt_a" }, null], { clic: (id) => { touches.push(id); if (id === "t6") throw new Error("x"); } });
    const R = c.w.KtaPresences.reperes("taches");
    t("repères : posés sur l'objet (point ; sommet du milieu d'un tracé), ou à x/y ; inconnus, itinéraire, sans position, sans id écartés",
      n1 === 3 && R.map((r) => r.id).join() === "t1,t2,t6" && R[0].x === 10 && R[0].y === 20 && R[1].x === 10 && R[1].y === 10 &&
      R[2].x === 7 && marqueurs.length === 3, R);
    const el0 = marqueurs[0].o.icon.html;
    t("🔒 repère : titre et symbole posés en TEXTE (jamais interprétés), symbole coupé à 2 caractères, nombre affiché",
      el0.title === "<b>Danger</b>" && el0.enfants[0].textContent === "⚠️" && el0.enfants[1].textContent === "3" &&
      Array.from(marqueurs[1].o.icon.html.enfants[0].textContent).length === 2 && !/innerHTML/.test(lire("js/ktaPresences.js")));
    t("🎨 teinte = jeton de la charte (classe) ; une couleur libre est ignorée (neutre)",
      /kta-repere-erreur/.test(el0.className) && /kta-repere-neutre/.test(marqueurs[1].o.icon.html.className) &&
      /\.kta-repere-erreur \{ border-color: var\(--kta-erreur\); \}/.test(lire("css/style.css")));
    t("repère d'un objet sur un niveau masqué : atténué (niveaux de l'objet)",
      /kta-repere-hors-niveau/.test(el0.className) && !/hors-niveau/.test(marqueurs[1].o.icon.html.className));
    marqueurs[0].ecoutes.click(); marqueurs[2].ecoutes.click();
    t("toucher un repère : clic(id) de l'extension ; son erreur est avalée", touches.join() === "t1,t6");
    c.K.planCharge("ext_2");
    t("🩸 plan pas prêt : rien n'est dessiné (0)", c.K.afficherReperes("taches", [{ id: "t6", x: 1, y: 1 }]) === 0);
    c.K.planCharge("ext_1");
    t("nom de calque non conforme : refusé (0)", c.K.afficherReperes("Tâches !", [{ id: "a", x: 1, y: 1 }]) === 0);
    c.K.afficherReperes("autre", [{ id: "a", x: 1, y: 1 }]);
    t("liste vide : ce calque seul est effacé", c.K.afficherReperes("taches", []) === 0 && c.w.KtaPresences.reperes("taches").length === 0 &&
      c.w.KtaPresences.reperes("autre").length === 1);
    const n2 = c.K.afficherReperes("absents", [{ id: "a1", uid: "pt_c" }, { id: "a2", uid: "pt_parti", x: 3, y: 4, niveaux: [1] },
      { id: "a3", uid: "pt_parti2" }]);
    const R2 = c.w.KtaPresences.reperes("absents");
    t("repères : objet d'un calque posé sur lui ; uid absent du plan + dernière position → posé là, marqué absent, ses niveaux ; sans position → écarté",
      n2 === 2 && R2[0].x === 50 && R2[0].absent === false && R2[1].x === 3 && R2[1].absent === true &&
      R2[1].niveaux.join() === "1", R2);
    t("🎨 repère absent : contour pointillé (classe)", /kta-repere-absent/.test(marqueurs[marqueurs.length - 1].o.icon.html.className) &&
      /\.kta-repere-absent \{ border-style: dashed; \}/.test(lire("css/style.css")));
    const KP = c.w.KtaPresences, v0 = KP.version();
    t("vue 3D : calques() liste les calques de repères affichés, version() monte à chaque dessin",
      KP.calques().join() === "autre,absents" && (c.K.afficherReperes("autre", [{ id: "b", x: 2, y: 2 }]), KP.version() > v0));
    const v1 = KP.version();
    KP.reinitialiser();
    t("🩸 sortie du plan : tous les calques de repères effacés", KP.reperes("autre").length === 0 &&
      KP.calques().length === 0 && KP.version() > v1);
    // Vue 3D : tous ses fichiers (js/vue3d*.js, chargés ensemble : interface.js > VUE3D_FICHIERS).
    const V3 = fs.readdirSync("js").filter((n) => /^vue3d[A-Za-z0-9]*\.js$/.test(n))
      .map((n) => lire("js/" + n)).join("\n");
    t("🔒 vue 3D : membres, repères et itinéraires LUS dans KtaPresences (aucune requête)",
      /P\.liste\b/.test(V3) && /P\.calques\b/.test(V3) && /P\.itineraires\b/.test(V3) &&
      !/fetch\(|XMLHttpRequest|WebSocket/.test(V3));
    // Seule prise : la place libre (positionVue3D), retirée (null) à la fermeture et en repassant en suivi.
    const prisesV3 = V3.match(/\bX\.\w+\(|KtaExtensions\.\w+\(/g) || [];
    t("🔒 vue 3D : une seule prise appelée, positionVue3D ; null à la fermeture et au retour en suivi",
      prisesV3.length > 0 && prisesV3.every((x) => /positionVue3D/.test(x)) &&
      /function _demonter[\s\S]{0,700}if \(e\.publiee\) \{ e\.publiee = null; _prisePresence\(null\); \}/.test(V3) &&
      /if \(e\.mode !== "libre" \|\| !e\.libreBouge\) \{\s*if \(e\.publiee\) \{ e\.publiee = null; _prisePresence\(null\); \}/.test(V3),
      prisesV3);
    const IA = lire("js/interfaceAlerts.js");
    const corpsModale = IA.slice(IA.indexOf("window.afficherModaleAlerte = function"), IA.indexOf("window.afficherModaleUpdateDispo"));
    t("alerte à l'écran : afficherModaleAlerte émet mktm:alerte-affichee { id, released } après l'avoir posée",
      /appendChild\(modal\);[\s\S]{0,400}mktm:alerte-affichee[\s\S]{0,80}id: String\(id\), released: String\(released\)/
        .test(corpsModale));
  }

  // ── ÉTAT D'UN OBJET (prise etatObjet) : dessiné et filtré sans être compris ──
  {
    const change = [];
    const c = nouveauContexte(null, { __change: change, document: { readyState: "complete", getElementById: () => null,
      createElement: () => ({}), head: { appendChild() {} },
      addEventListener: (type, fn) => { if (type === "change") change.push(fn); } } });
    const K = c.K;
    c.w.ktaEsc = (s) => String(s).replace(/</g, "&lt;");
    const marqueur = () => ({ ecoutes: {}, _icon: { classes: new Set(), classList: { toggle(n, v) { if (v) marqueur.c.add(n); else marqueur.c.delete(n); } } },
      setIcon() {}, on(ev, fn) { this.ecoutes[ev] = fn; } });
    marqueur.c = new Set();
    const chemin = () => ({ styles: [], setStyle(s) { this.styles.push(s); } });
    const couches = [];
    c.w.layerEditor = { eachLayer: (f) => couches.forEach(f) };
    const sansP = chemin();
    K.marquerCouche(sansP, "rd_a", "4 4");
    t("sans extension : etatObjet null, aucun style posé, filtre impossible, export intact, pas de case",
      K.etatObjet("pt_a") === null && sansP.styles.length === 0 && sansP._ktaUid === "rd_a" && K.filtrerEtats(true) === false &&
      K.passeFiltreEtat({ uid: "pt_a" }) === true && K.caseExportValides() === "" && K.filtrerPourExport([{ uid: "pt_a" }]).length === 1);
    const etats = { pt_p: "propose", rd_r: "refuse", pt_x: "inconnu", pt_err: "boom" };
    K.register({ nom: "etat", apiVersion: 1, etatObjet: (uid) => { if (uid === "pt_err") throw new Error("x"); return etats[uid]; } });
    t("etatObjet : « propose » / « refuse » / « retrait » seulement ; autre valeur, erreur, uid invalide → null",
      K.etatObjet("pt_p") === "propose" && K.etatObjet("rd_r") === "refuse" && K.etatObjet("pt_x") === null &&
      K.etatObjet("pt_err") === null && K.etatObjet(3) === null && K.etatObjet("pt_v") === null);
    const m = marqueur(), r = chemin(), r2 = chemin();
    K.marquerCouche(m, "pt_p"); K.marquerCouche(r, "rd_r", "4 4"); K.marquerCouche(r2, "rd_v", null);
    couches.push(m, r, r2);
    t("🎨 marqueur proposé : classe kta-etat-propose (reposée à chaque ajout) ; tracé refusé : pointillé ; sans état : rien",
      marqueur.c.has("kta-etat-propose") && typeof m.ecoutes.add === "function" && r.styles.length === 1 &&
      r.styles[0].dashArray === "2 6" && r2.styles.length === 0);
    etats.rd_r = undefined; etats.pt_p = undefined;
    const n = K.rafraichirEtats();
    t("rafraichirEtats : état retiré → pointillé d'origine rendu, classe enlevée, en place (aucun rendu relancé)",
      n === 0 && r.styles[1].dashArray === "4 4" && !marqueur.c.has("kta-etat-propose"));
    etats.pt_p = "propose";
    const rendus = [];
    ["_applyLevelFilterToEditorPoints", "renderRoads", "renderZones", "renderStructures"].forEach((f) => { c.w[f] = () => rendus.push(f); });
    t("filtre de la carte : seuls les objets marqués passent ; chaque rendu de session est relancé ; éteint = tout passe",
      K.filtrerEtats(true) === true && rendus.length === 4 && K.passeFiltreEtat({ uid: "pt_p" }) && !K.passeFiltreEtat({ uid: "pt_v" }) &&
      K.filtrerEtats(false) === false && K.passeFiltreEtat({ uid: "pt_v" }) && rendus.length === 8);
    const liste = [{ uid: "pt_p" }, { uid: "pt_v" }, { nom: "sans uid" }];
    t("export : aucun objet de session marqué → pas de case (fenêtre d'avant)", K.caseExportValides() === "");
    c.w.getEditorPoints = () => liste;
    t("export : case décochée → même liste ; un objet marqué → la case est proposée",
      K.filtrerPourExport(liste) === liste && /data-kta-export-valides="1"/.test(K.caseExportValides()));
    const coche = (v) => c.w.__change.forEach((f) => f({ target: { checked: v, getAttribute: (k) => (k === "data-kta-export-valides" ? "1" : null) } }));
    coche(true);
    const filtree = K.filtrerPourExport(liste);
    t("export : case cochée (écouteur du document) → sans les objets marqués ; décochée → tout",
      filtree.length === 2 && !filtree.some((o) => o.uid === "pt_p") && /checked/.test(K.caseExportValides()) &&
      (coche(false), K.filtrerPourExport(liste).length === 3));
    etats.pt_t = "retrait";
    const avecRetrait = [{ uid: "pt_t" }, { uid: "pt_p" }];
    coche(true);
    t("export : un objet en « retrait » (retrait demandé, pas fait) reste du contenu ; seuls proposé / refusé sont écartés",
      K.etatObjet("pt_t") === "retrait" && JSON.stringify(K.filtrerPourExport(avecRetrait).map((o) => o.uid)) === '["pt_t"]');
    c.w.getEditorPoints = () => [{ uid: "pt_t" }];
    t("export : rien de provisoire (objet en retrait seul) → pas de case", K.caseExportValides() === "");
    c.w.getEditorPoints = () => liste;
    (c.w._ecoutes["mktm:plan-ferme"] || []).forEach((f) => f());
    t("sans défaut de l'extension : la case naît décochée (choix oublié à la sortie du plan)", K.exportValidesActif() === false &&
      !/checked/.test(K.caseExportValides()));
    K.register({ nom: "defaut", apiVersion: 1, exportValidesParDefaut: () => true });
    t("prise exportValidesParDefaut → la case naît cochée, le filtre agit", K.exportValidesActif() === true &&
      /checked/.test(K.caseExportValides()) && K.filtrerPourExport(liste).length === 2);
    coche(false);
    t("…l'utilisateur la décoche : son choix l'emporte jusqu'à la sortie du plan", K.exportValidesActif() === false &&
      K.filtrerPourExport(liste).length === 3);
    (c.w._ecoutes["mktm:plan-ferme"] || []).forEach((f) => f());
    t("…plan suivant : retour au défaut de l'extension", K.exportValidesActif() === true);
    K.filtrerEtats(true);
    (c.w._ecoutes["mktm:plan-ferme"] || []).forEach((f) => f());
    t("🩸 sortie du plan : filtre de la carte remis à zéro", K.filtreEtatsActif() === false);
    const R = (f) => lire(f);
    t("rendus de session : marqueur, tracé, zone, structure marqués à la création et filtrés (editor, road, zones, structures)",
      /marquerCouche\(marker, point\.uid\)/.test(R("js/editor.js")) && /passeFiltreEtat\(\{ uid: marker\._ktaUid \}\)/.test(R("js/editor.js")) &&
      /marquerCouche\(polyline, road\.uid, style\.dashArray\)/.test(R("js/road.js")) && /passeFiltreEtat\(road\)/.test(R("js/road.js")) &&
      /marquerCouche\(polygon, zone\.uid/.test(R("js/zones.js")) && /passeFiltreEtat\(zone\)/.test(R("js/zones.js")) &&
      /marquerCouche\(layer, s\.uid/.test(R("js/structures.js")) && /passeFiltreEtat\(s\)/.test(R("js/structures.js")));
    t("exports « validés seulement » : PNG / PDF / GeoTIFF (canvas), GPX, ZIP de session, KMZ et GeoJSON (_filtrer), case dans chaque fenêtre",
      (R("js/exporter.js").match(/ktaExportEtatsFiltres\(/g) || []).length === 5 &&
      (R("js/gpxIO.js").match(/ktaExportEtatsFiltres\(/g) || []).length === 2 && /ktaExportEtatsFiltres\(f\)/.test(R("js/sessionExporter.js")) &&
      ["js/exporter.js", "js/pdfExport.js", "js/geotiffExport.js"].every((f) => /caseExportValides\(\)/.test(R(f))) &&
      (R("js/sessionExporter.js").match(/caseExportValides\(\)/g) || []).length === 2 &&
      /\.leaflet-marker-icon\.kta-etat-propose \{ outline: 3px dashed var\(--kta-accent\)/.test(R("css/style.css")));
  }

  // ── 9. ÉCRAN D'ACCUEIL (ecranAccueil d'une gate déléguée, textesAccueil : ville seule de l'écran Bienvenue) ──
  {
    const monter = (pret) => {
      const c = nouveauContexte(null);
      const appels = { charge: 0, ouvert: [] };
      c.w.UnlockGate = { chargerBienvenue: () => { appels.charge++; return Promise.resolve(pret); } };
      c.w.KtaBienvenue = { ouvrir: (o) => { appels.ouvert.push(o); return { fermer() {}, attendreEntree() {}, ouverte: () => true }; } };
      c.w.KtaInstance = { etat: () => ({ config: { serverConnection: { state: "on", api: "/api/", modules: [] },
        subtitle: " Secteur ", accueil: { titre: "  Club  ", description: { en: "Hello", fr: "Bonjour" } } } }) };
      return Object.assign(c, { appels });
    };
    const sans = monter(true);
    t("🩸 ecranAccueil sans extension : null, rien chargé ni ouvert (myktamap.fr inchangé)",
      (await sans.K.ecranAccueil()) === null && sans.appels.charge === 0 && sans.appels.ouvert.length === 0);
    const sansGate = monter(true);
    sansGate.K.register({ nom: "sg", apiVersion: 1, compte: () => null });
    t("ecranAccueil avec une extension SANS gate déléguée : null, rien chargé",
      (await sansGate.K.ecranAccueil()) === null && sansGate.appels.charge === 0);
    const indispo = monter(false);
    indispo.K.register({ nom: "g", apiVersion: 1, gate: { ouvrir: () => Promise.resolve() } });
    t("ecranAccueil : écran indisponible (fichiers absents, délai) → null, la gate garde sa porte",
      (await indispo.K.ecranAccueil()) === null && indispo.appels.ouvert.length === 0);
    const ok = monter(true);
    ok.K.register({ nom: "g", apiVersion: 1, gate: { ouvrir: () => Promise.resolve() } });
    const ctl = await ok.K.ecranAccueil();
    const o = ok.appels.ouvert[0] || {};
    t("ecranAccueil avec gate déléguée : ville seule de connexion, textes de config.accueil normalisés + sous-titre, 📖",
      !!ctl && typeof ctl.attendreEntree === "function" && ok.appels.ouvert.length === 1 && !o.code &&
      o.connexion === true && JSON.stringify(o.villeSeule) ===
        '{"titre":{"fr":"Club"},"description":{"en":"Hello","fr":"Bonjour"},"sousTitre":"Secteur"}' &&
      typeof o.surDoc === "function");
    const TA = ok.K.textesAccueil;
    t("textesAccueil : sous-titre borné à 80 (règle de main.js), config absente ou sans texte → tout vide",
      TA({ subtitle: "s".repeat(90) }).sousTitre.length === 80 &&
      [null, undefined, [], "x", {}, { subtitle: 3, accueil: "?" }].every((c) => {
        const r = TA(c); return r.titre === null && r.description === null && r.sousTitre === ""; }));
    t("textesAccueil : data/reglages.json prime champ par champ, un champ mal formé laisse place à l'index",
      (() => { const r = TA({ subtitle: "Idx", accueil: { titre: "Titre index", description: "Desc index" } },
        { subtitle: "Reg", accueil: { titre: "Titre réglages", description: 42 } });
      return r.titre.fr === "Titre réglages" && r.description.fr === "Desc index" && r.sousTitre === "Reg"; })());
    t("🩸 l'ancienne place (serverConnection.accueil) n'est plus lue : une seule clé, config.accueil",
      TA({ serverConnection: { accueil: { titre: "x" } } }).titre === null);
    const N = ok.K.normaliserAccueil;
    const long = "x".repeat(500);
    const n1 = N({ titre: long, description: { fr: long, EN: "a", "e-s": "b", es: 3, it: "  " } });
    t("normaliserAccueil : bornes (titre 80, description 400), codes de langue à 2 lettres, chaînes non vides seules",
      n1.titre.fr.length === 80 && n1.description.fr.length === 400 && Object.keys(n1.description).join() === "fr");
    t("normaliserAccueil : absent, vide, liste, nombre → null par champ (jamais une erreur)",
      ["", null, undefined, [], 3, { titre: [] }, { titre: "   " }].every((v) => {
        const r = N(v); return r && r.titre === null && r.description === null; }));
    const B = lire("js/bienvenue.js");
    t("🔒 ville seule : titre et description posés en textContent (jamais innerHTML), « Me connecter » n'entre pas",
      /querySelector\("#kta-bv-titre"\)\.textContent = _texteLangue\(ville\.titre\)/.test(B) &&
      /querySelector\("\.kta-bv-accroche"\)\.textContent = _texteLangue\(ville\.description\)/.test(B) &&
      /action === "entrer" && connexion\) entreeVille\(\);/.test(B) && !/function entreeVille[\s\S]{0,300}descendre\(/.test(B));
    t("🔒 ville seule de connexion : jamais avec un champ de code", /const connexion = !!\(ville && opts\.connexion === true && !code\);/.test(B));
    const appelants = fs.readdirSync("js").filter((f) => f.endsWith(".js") && f !== "ktaExtensions.js" &&
      /ecranAccueil\(/.test(lire("js/" + f)));
    t("🩸 ecranAccueil n'est appelé par aucun module community (prise pour une gate déléguée seulement)",
      appelants.length === 0);
    // ville(conteneur, opts) : la ville seule pour la page d'une gate déléguée.
    const conteneur = { appendChild() {} };
    const villeAvec = (pret, gate, B) => {
      const c = monter(pret);
      const appels = [];
      c.w.KtaBienvenue = B === undefined ? { ville: (el, o) => { appels.push([el, o]); return { svg: 1 }; } } : B;
      if (gate) c.K.register({ nom: "g", apiVersion: 1, gate: { ouvrir: () => Promise.resolve() } });
      return Object.assign(c, { villes: appels });
    };
    const v0 = villeAvec(true, false);
    t("🩸 ville sans gate déléguée : null, rien chargé ni dessiné (myktamap.fr inchangé)",
      (await v0.K.ville(conteneur)) === null && v0.appels.charge === 0 && v0.villes.length === 0);
    const v1 = villeAvec(false, true);
    t("ville : écran indisponible (fichiers absents, délai) → null, rien dessiné (la page s'affiche sans ville)",
      (await v1.K.ville(conteneur)) === null && v1.villes.length === 0);
    const v2 = villeAvec(true, true, { ouvrir() {} });
    t("ville : bienvenue.js sans ville (version antérieure) → null", (await v2.K.ville(conteneur)) === null);
    const v3 = villeAvec(true, true);
    const optsV = { prefixe: "x-", fenetres: "f" };
    const rV = await v3.K.ville(conteneur, optsV);
    t("ville avec gate déléguée : KtaBienvenue.ville(conteneur, opts) après chargement, son <svg> rendu",
      !!rV && rV.svg === 1 && v3.villes.length === 1 && v3.villes[0][0] === conteneur && v3.villes[0][1] === optsV);
    const v4 = villeAvec(true, true, { ville: () => { throw new Error("x"); } });
    t("ville : erreur du dessin → null, jamais une exception", (await v4.K.ville(conteneur)) === null);
    t("🔒 ville : dessin par gabarit statique (aucun texte de l'appelant), noms d'options filtrés [a-z0-9-]",
      /function ville\(conteneur, opts\)[\s\S]{0,700}\/\^\[a-z\]\[a-z0-9-\]\{0,40\}\$\/i/.test(B) &&
      /return o\.prefixe === VILLE_DEFAUT\.prefixe \? s : s\.replace\(\/\(id="\|#\)kta-bv-\/g/.test(B));
    const appelantsVille = fs.readdirSync("js").filter((f) => f.endsWith(".js") && f !== "ktaExtensions.js" &&
      /KtaExtensions\.ville\(|K\.ville\(/.test(lire("js/" + f)));
    t("🩸 ville n'est appelée par aucun module community (prise pour une gate déléguée seulement)",
      appelantsVille.length === 0);
    t("ville seule de connexion SOUS les fenêtres d'une gate (z 99995 < 100001) : css/bienvenue.css",
      /#kta-unlock-overlay\.kta-bv\.kta-bv-connexion \{ z-index: 99995; \}/.test(lire("css/bienvenue.css")));
  }

  // ── 10. COPIE EN MORCEAUX (prise PlanRegistry.rangerEnMorceaux, zipLisible) ──────
  // Le vrai planRegistry.js dans un `vm` avec une petite IndexedDB en mémoire (clés chaîne et tableau, plages,
  // transactions annulées sur quota) ; le vrai navigateur (Chromium, WebKit) : scripts/smoke/checkup-plan-morceaux.js.
  {
    const R = lire("js/planRegistry.js");
    const cmp = (a, b) => {
      const rang = (k) => (typeof k === "number" ? 1 : typeof k === "string" ? 2 : 3);
      if (rang(a) !== rang(b)) return rang(a) - rang(b);
      if (!Array.isArray(a)) return a < b ? -1 : a > b ? 1 : 0;
      for (let i = 0; i < Math.min(a.length, b.length); i++) { const c = cmp(a[i], b[i]); if (c) return c; }
      return a.length - b.length;
    };
    const fauxIdb = () => {
      const bases = {}; const etat = { quota: false };
      const plage = (q) => (q && q.borne ? (k) => cmp(k, q.l) >= 0 && cmp(k, q.u) <= 0 : (k) => cmp(k, q) === 0);
      const base = (nom) => {
        const stores = bases[nom] = bases[nom] || {};
        return { objectStoreNames: { contains: (s) => s in stores }, createObjectStore: (s) => { stores[s] = []; }, close() {},
          transaction(s) {
            const st = stores[s], copie = st.slice(); let enCours = 0, fini = false;
            const tx = { error: null };
            const req = (fn) => { const r = {}; enCours++; setTimeout(() => {
              if (fini) return;
              try { r.result = fn(); } catch (e) { tx.error = e; fini = true; st.splice(0, st.length, ...copie);
                setTimeout(() => tx.onabort && tx.onabort()); return; }
              if (r.onsuccess) r.onsuccess();
              if (--enCours === 0) setTimeout(() => { if (!fini && enCours === 0) { fini = true; if (tx.oncomplete) tx.oncomplete(); } });
            }); return r; };
            const tri = () => st.sort((x, y) => cmp(x[0], y[0]));
            tx.objectStore = () => ({
              put: (v, k) => req(() => { if (etat.quota) throw { name: "QuotaExceededError" };
                const i = st.findIndex((e) => cmp(e[0], k) === 0); if (i >= 0) st[i] = [k, v]; else st.push([k, v]); tri(); }),
              get: (k) => req(() => { const e = st.find((x) => cmp(x[0], k) === 0); return e ? e[1] : undefined; }),
              getAll: (q) => req(() => st.filter((e) => plage(q)(e[0])).map((e) => e[1])),
              getAllKeys: (q) => req(() => st.filter((e) => !q || plage(q)(e[0])).map((e) => e[0])),
              delete: (q) => req(() => { const f = plage(q); for (let i = st.length - 1; i >= 0; i--) if (f(st[i][0])) st.splice(i, 1); })
            });
            return tx;
          } };
      };
      const idb = { open(nom) { const r = {}; setTimeout(() => { const neuve = !bases[nom]; r.result = base(nom);
        if (neuve && r.onupgradeneeded) r.onupgradeneeded(); r.onsuccess(); }); return r; } };
      return { idb, etat, cles: () => (bases.myktamap_handles ? bases.myktamap_handles.blobs.map((e) => e[0]) : []) };
    };
    const contexte = () => {
      const f = fauxIdb();
      const w = { console: { log() {}, warn() {}, error() {} }, Blob: Blob, ArrayBuffer: ArrayBuffer, setTimeout: setTimeout,
        Promise: Promise, WeakMap: WeakMap, indexedDB: f.idb, IDBKeyRange: { bound: (l, u) => ({ borne: true, l, u }) },
        localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {},
        crypto: require("crypto").webcrypto };
      w.window = w;
      const ctx = vm.createContext(w);
      vm.runInContext("var localStorage = window.localStorage, indexedDB = window.indexedDB, IDBKeyRange = window.IDBKeyRange," +
        " navigator = window.navigator;", ctx);
      vm.runInContext(R, ctx, { filename: "planRegistry.js" });
      return { PR: w.PlanRegistry, f };
    };
    // ZIP minimal (STORE, un fichier) : en-tête local, données, répertoire central, fin de répertoire.
    const zip = (n) => {
      const data = Buffer.alloc(n, 7), nom = Buffer.from("a.bin");
      const loc = Buffer.alloc(30); loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt32LE(n, 18); loc.writeUInt32LE(n, 22);
      loc.writeUInt16LE(nom.length, 26);
      const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt32LE(n, 20); cen.writeUInt32LE(n, 24);
      cen.writeUInt16LE(nom.length, 28);
      const fin = Buffer.alloc(22); fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(1, 8); fin.writeUInt16LE(1, 10);
      fin.writeUInt32LE(46 + nom.length, 12); fin.writeUInt32LE(30 + nom.length + n, 16);
      return new Uint8Array(Buffer.concat([loc, nom, data, cen, nom, fin]));
    };
    const ranger = async (PR, id, octets, pas, opts) => {
      const e = PR.rangerEnMorceaux(id);
      for (let d = 0; d < octets.length; d += pas) await e.ajouter(octets.subarray(d, Math.min(octets.length, d + pas)));
      return e.terminer(Object.assign({ verifier: PR.zipLisible }, opts || {}));
    };
    const octetsDe = async (b) => new Uint8Array(await b.arrayBuffer());
    const morceauxDe = (f, id) => f.cles().filter((k) => Array.isArray(k) && k[0] === id);

    const { PR, f } = contexte();
    t("prise exposée : PlanRegistry.rangerEnMorceaux, zipLisible (saveBlob/getBlob/removeBlob gardés)",
      typeof PR.rangerEnMorceaux === "function" && typeof PR.zipLisible === "function" &&
      typeof PR.saveBlob === "function" && typeof PR.getBlob === "function" && typeof PR.removeBlob === "function");
    const seul = new Blob([zip(50)]);
    const s0 = await PR.saveBlob("loc", seul);
    t("sans copie en morceaux : saveBlob range le Blob tel quel, getBlob le rend (comportement inchangé)",
      s0.ok && f.cles().length === 1 && (await PR.getBlob("loc")) === seul);
    const z1 = zip(1000);
    const r1 = await ranger(PR, "ext_a", z1, 300);
    const b1 = await PR.getBlob("ext_a");
    t("rangée en 4 morceaux : fiche + morceaux [id, gen, i], getBlob rend le Blob composé octet pour octet",
      r1.ok && morceauxDe(f, "ext_a").length === 4 && !!b1 && b1.size === z1.length &&
      Buffer.compare(Buffer.from(await octetsDe(b1)), Buffer.from(z1)) === 0);
    t("zipLisible : ZIP entier vrai, tronqué (pas de fin de répertoire) ou sans « PK » faux",
      (await PR.zipLisible(b1)) && !(await PR.zipLisible(b1.slice(0, b1.size - 10))) &&
      !(await PR.zipLisible(new Blob([new Uint8Array(40)]))));
    const refus = await ranger(PR, "ext_a", zip(400), 300, { verifier: async () => false });
    t("🩸 copie refusée par verifier : code illisible, ses morceaux effacés, l'ancienne copie intacte",
      !refus.ok && refus.code === "illisible" && morceauxDe(f, "ext_a").length === 4 &&
      (await PR.getBlob("ext_a")).size === z1.length);
    f.etat.quota = true;
    let erreur = null;
    try { await PR.rangerEnMorceaux("ext_a").ajouter(new Uint8Array(10)); } catch (e) { erreur = e; }
    f.etat.quota = false;
    t("quota plein à l'écriture d'un morceau : erreur code « stockage », l'ancienne copie intacte",
      !!erreur && erreur.code === "stockage" && morceauxDe(f, "ext_a").length === 4 &&
      (await PR.getBlob("ext_a")).size === z1.length);
    let refusBlob = false;
    try { await PR.rangerEnMorceaux("ext_a").ajouter(new Blob(["x"])); } catch (e) { refusBlob = /ArrayBuffer/.test(e.message); }
    t("🩸 ajouter refuse un Blob (lu ailleurs, il ramènerait le défaut WebKit) : octets seulement", refusBlob);
    const z2 = zip(500);
    const r2 = await ranger(PR, "ext_a", z2, 300);
    const gens = new Set(morceauxDe(f, "ext_a").map((k) => k[1]));
    t("nouvelle génération complète et relue : bascule, anciens morceaux effacés (une seule génération)",
      r2.ok && gens.size === 1 && (await PR.getBlob("ext_a")).size === z2.length);
    const c = await PR.getBlob("ext_a");
    const n0 = f.cles().length;
    t("🩸 saveBlob(id, sa propre copie composée) : rien réécrit (sinon ses morceaux partaient sous lui)",
      (await PR.saveBlob("ext_a", c)).ok && f.cles().length === n0 && (await PR.getBlob("ext_a")).size === z2.length);
    t("saveBlob(autre id, copie composée) : recopiée en morceaux sous le nouvel id",
      (await PR.saveBlob("ext_b", c)).ok && morceauxDe(f, "ext_b").length > 0 &&
      Buffer.compare(Buffer.from(await octetsDe(await PR.getBlob("ext_b"))), Buffer.from(z2)) === 0);
    t("saveBlob d'un seul tenant sur une copie en morceaux : morceaux effacés dans la même transaction",
      (await PR.saveBlob("ext_b", seul)).ok && morceauxDe(f, "ext_b").length === 0 && (await PR.getBlob("ext_b")) === seul);
    const ab = PR.rangerEnMorceaux("ext_c");
    await ab.ajouter(new Uint8Array(5)); await ab.abandonner();
    t("abandonner : aucun morceau ni fiche laissés", !f.cles().includes("ext_c") && morceauxDe(f, "ext_c").length === 0);
    t("removeBlob : fiche et morceaux de toutes générations effacés, rien d'un autre plan",
      (await PR.removeBlob("ext_a")) && !f.cles().includes("ext_a") && morceauxDe(f, "ext_a").length === 0 &&
      f.cles().includes("loc") && (await PR.getBlob("ext_a")) === null);
    t("plan supprimé (PlanRegistry.remove) : removeBlob appelé", /function remove\(id\)[\s\S]{0,400}removeBlob\(id\)/.test(R));
    const appelants = fs.readdirSync("js").filter((x) => x.endsWith(".js") && x !== "planRegistry.js" &&
      /rangerEnMorceaux\(/.test(lire("js/" + x)));
    t("🩸 sans extension : aucun module community n'appelle rangerEnMorceaux (copie d'un seul tenant inchangée)",
      appelants.length === 0);
    t("lecteurs bruts du store : orphelins sans clé tableau (memInspector), poids « dont ☁️ » par id de clé (homeProfile)",
      /typeof id !== "string" \|\| vivants\.has\(id\)/.test(lire("js/memInspector.js")) &&
      /Array\.isArray\(cur\.key\) \? cur\.key\[0\] : cur\.key/.test(lire("js/homeProfile.js")));
  }

  // ── 11. LÉGENDE DE LA SESSION (legendeSession, appliquerLegende, usagesLegende ; vrai legendCustomization.js) ──────
  {
    const c = nouveauContexte(null);
    t("légende sans LegendCustomization : null partout", c.K.legendeSession() === null && c.K.appliquerLegende({}) === null &&
      c.K.usagesLegende(["x"]) === null);
    vm.runInContext(lire("js/legendCustomization.js"), vm.createContext(c.w), { filename: "legendCustomization.js" });
    const LC = c.w.LegendCustomization;
    c.w.ktaCheminIconePlausible = (u) => typeof u === "string" && /^(data:|blob:)|\.\w+$/.test(u);
    c.w.getEditorPoints = () => [{ uid: "pt_a", tags: ["cust-pris"] }];
    c.w.getRoads = () => [{ uid: "rd_a", type: "cust-trace" }];
    c.w.getZones = () => []; c.w.getStructures = () => [];
    c.w._emis.length = 0;
    LC.addCustomEntry({ id: "cust-local", category: "icones", label: "Local", iconUrl: "data:image/png;base64,AA" });
    t("sans extension : un changement de légende ne fait qu'émettre mktm:legende-session (personne ne l'écoute)",
      c.w._emis.includes("mktm:legende-session"));
    t("🔒 plan pas prêt : légende null (celle d'un autre plan peut être en mémoire)", c.K.legendeSession() === null &&
      c.K.appliquerLegende({ retraits: ["cust-local"] }) === null && LC.findCustomEntry("cust-local") !== null);
    c.w._currentLoadedPlanId = "ext_1";
    c.K.planCharge("ext_1");
    t("🔒 plan attendu différent du plan prêt : null", c.K.legendeSession("ext_2") === null);
    LC.setSessionLabel("traces", "principal", "Grande galerie");
    const l = c.K.legendeSession("ext_1");
    t("legendeSession : entrées de la session et types renommés (clé <cat>.<type>)",
      l.entrees.length === 1 && l.entrees[0].id === "cust-local" &&
      l.types.length === 1 && l.types[0].cle === "traces.principal" && l.types[0].label === "Grande galerie");
    l.entrees[0].label = "modifié dehors";
    t("legendeSession rend une copie (rien de partagé)", LC.findCustomEntry("cust-local").label === "Local");
    t("usagesLegende : points par tags, tracés par type",
      JSON.stringify(c.K.usagesLegende(["cust-pris", "cust-trace", "cust-local"], "ext_1")) ===
      JSON.stringify({ "cust-pris": 1, "cust-trace": 1, "cust-local": 0 }));
    const r = c.K.appliquerLegende({
      entrees: [{ id: "cust-pris", category: "icones", label: "<img src=x>Puits", iconUrl: "https://tiers.exemple/x.png" },
        { id: "cust-trace", category: "traces", label: "Boyau", lineColor: "#123456" }],
      types: [{ cle: "zones.eau", label: "Flaque", color: "#00ff00" }], typesRetires: ["traces.principal"],
      retraits: ["cust-pris", "cust-local"] }, "ext_1");
    t("appliquerLegende : entrée encore portée par un objet gardée (jamais de tag orphelin), l'autre retirée",
      r.gardes.length === 1 && r.gardes[0] === "cust-pris" && LC.findCustomEntry("cust-pris") !== null &&
      LC.findCustomEntry("cust-local") === null);
    const pris = LC.findCustomEntry("cust-pris");
    t("🔒 appliquerLegende : texte normalisé, icône hors data:image refusée", !/[<>]/.test(pris.label) && !pris.iconUrl);
    t("appliquerLegende : types renommés / rendus au défaut", LC.getLabel("zones", "eau") === "Flaque" &&
      LC.getColor("zones", "eau") === "#00ff00" && LC.getLabel("traces", "principal") !== "Grande galerie");
    c.w.PLAN_CONFIG = { plan: { customLegend: { customEntries: [{ id: "cust-plan", category: "icones", label: "Du plan",
      iconUrl: "icons/plan.png" }] } } };
    LC.loadPlanState();
    c.K.appliquerLegende({ entrees: [{ id: "cust-plan", category: "icones", label: "Du plan renommé", iconUrl: "icons/plan.png" },
      { id: "cust-autre", category: "icones", label: "Autre", iconUrl: "icons/plan.png" }] }, "ext_1");
    t("🔒 appliquerLegende : l'icône de l'entrée du plan de même id est gardée, pas pour un autre id",
      LC.findCustomEntry("cust-plan").iconUrl === "icons/plan.png" && !LC.findCustomEntry("cust-autre").iconUrl);
    t("appliquerLegende : le masquage reste à l'appareil", LC.isVisible("zones", "eau") === true &&
      !("hidden" in c.K.legendeSession("ext_1")));
  }

  // ── 12. REPÈRES RELEVÉS DE LA SESSION (reperesSession, appliquerReperes ; vrai reperesReleves.js) ──────
  {
    const c = nouveauContexte(null);
    t("repères sans KtaReperes : null partout", c.K.reperesSession() === null && c.K.appliquerReperes({}) === null);
    vm.runInContext(lire("js/reperesReleves.js"), vm.createContext(c.w), { filename: "reperesReleves.js" });
    const R = c.w.KtaReperes;
    const rep = (uid, upd, lat) => ({ uid: uid, updatedAt: upd, x: 10, y: 20, lat: lat, lng: -20.01, precision: 4,
      date: "2026-12-01T10:00:00.000Z", source: "gps" });
    c.w._currentLoadedPlanId = "ext_1";
    R.surPlan("ext_1");
    c.w._emis.length = 0;
    const a = R.ajouter({ poi: "pt_fictif", x: 10, y: 20, lat: 0.01, lng: -20.01, precision: 4, source: "gps" });
    t("sans extension : un relevé ne fait qu'émettre mktm:reperes-change (personne ne l'écoute)",
      !!a && c.w._emis.includes("mktm:reperes-change") && c.appelsFetch.length === 0);
    t("🔒 plan pas prêt : repères null (la liste d'un autre plan peut être en mémoire)",
      c.K.reperesSession() === null && c.K.appliquerReperes({ reperes: [rep("rp_x", 5, 0.02)] }) === null &&
      R.liste().length === 1);
    c.K.planCharge("ext_1");
    t("🔒 plan attendu différent du plan prêt : null", c.K.reperesSession("ext_2") === null &&
      c.K.appliquerReperes({ reperes: [rep("rp_x", 5, 0.02)] }, "ext_2") === null);
    const s = c.K.reperesSession("ext_1");
    t("reperesSession : la liste de session (repères et traces)", s.reperes.length === 1 && s.reperes[0].uid === a.uid &&
      Array.isArray(s.tombstones));
    s.reperes[0].lat = 45;
    t("reperesSession rend une copie (rien de partagé)", R.liste()[0].lat === 0.01);
    c.w._emis.length = 0;
    const r = c.K.appliquerReperes({ reperes: [rep(a.uid, a.updatedAt - 1, 0.5), rep("rp_recu", 7, 0.03)],
      tombstones: [] }, "ext_1");
    t("appliquerReperes : nouveau repère ajouté, version plus ancienne ignorée (le plus récent gagne)",
      r && r.appliques === 1 && R.liste().length === 2 && R.liste().find((x) => x.uid === a.uid).lat === 0.01);
    t("appliquerReperes : dates gardées (jamais réhorodaté)", R.liste().find((x) => x.uid === "rp_recu").updatedAt === 7);
    t("appliquerReperes : changement signalé (fiches et fenêtre redessinées)",
      c.w._emis.includes("mktm:reperes-change"));
    c.K.appliquerReperes({ tombstones: [{ uid: "rp_recu", deletedAt: 7 }] }, "ext_1");
    t("appliquerReperes : trace postérieure ou égale → repère retiré, trace gardée en session",
      !R.liste().some((x) => x.uid === "rp_recu") && c.K.reperesSession("ext_1").tombstones.some((x) => x.uid === "rp_recu"));
    c.K.appliquerReperes({ reperes: [rep("rp_recu", 6, 0.03)] }, "ext_1");
    t("appliquerReperes : une version plus ancienne que la trace ne ressuscite pas", !R.liste().some((x) => x.uid === "rp_recu"));
    c.w._emis.length = 0;
    const r2 = c.K.appliquerReperes({ reperes: [rep("rp_recu", 6, 0.03)] }, "ext_1");
    t("appliquerReperes : lot sans effet → 0, rien émis ni sauvé", r2.appliques === 0 && c.w._emis.length === 0);
    const meme = Object.assign(rep("rp_meme_poi", a.updatedAt + 5, 0.04), { poi: "pt_fictif" });
    const r3 = c.K.appliquerReperes({ reperes: [meme] }, "ext_1");
    const dupes = R.liste().filter((x) => x.poi === "pt_fictif");
    t("appliquerReperes : repère reçu pour un POI déjà repéré → un seul gardé (le plus récent), l'autre tracé en session",
      r3 && r3.appliques === 2 && dupes.length === 1 && dupes[0].uid === "rp_meme_poi" &&
      c.K.reperesSession("ext_1").tombstones.some((x) => x.uid === a.uid && x.deletedAt === meme.updatedAt));
    t("prises de lecture seule : appliquer n'est pas écrire (un Lecteur reçoit)",
      !/ktaEditionRefusee/.test(lire("js/ktaExtensions.js").split("function _reperesPrets")[1].split("// ── Actions")[0]));
    const RR = lire("js/reperesReleves.js");
    t("évènement : émis par chaque écriture (ajouter, supprimer, vider, importer) et par un lot appliqué",
      (RR.match(/_signaler\(true\)/g) || []).length === 4 && /_signaler\(false\)/.test(RR) &&
      /"mktm:reperes-change", \{ detail: \{ planId: _planId, local: !!local \} \}/.test(RR));
  }

  // ── Structures additionnées : événement sortant (vrai additionnerStructures.js, faux navigateur) ──────
  {
    const store = { structures: [] }, emis = [];
    const w = {
      console: { log() {}, warn() {}, error() {} },
      getStructures: () => store.structures, setStructures: (a) => { store.structures = a || []; },
      CustomEvent: function (type, init) { this.type = type; this.detail = init && init.detail; },
      dispatchEvent(e) { emis.push({ e, n: store.structures.length }); return true; }
    };
    w.window = w;
    const ctx = vm.createContext(w);
    vm.runInContext(lire("js/additionnerStructures.js"), ctx, { filename: "additionnerStructures.js" });
    const AV = w.KtaAdditionner;
    const carre = (x0) => [{ x: x0, y: 0 }, { x: x0 + 50, y: 0 }, { x: x0 + 50, y: 50 }, { x: x0, y: 50 }];
    store.structures = [{ uid: "st_g", type: "pilier-1", points: carre(0) }, { uid: "st_a", type: "pilier-1", points: carre(53) }];
    AV.appliquer(AV.preparer(store.structures, ["st_g", "st_a"], { tol: 6 }), "x");
    const ev = emis.filter((x) => x.e.type === "mktm:objets-additionnes");
    t("additionner : « mktm:objets-additionnes » annoncé APRÈS l'écriture, { famille, uid gardé, absorbes } (une extension " +
      "y rattache ce qu'elle tient par uid)", ev.length === 1 && ev[0].n === 1 && ev[0].e.detail.famille === "structures" &&
      ev[0].e.detail.uid === "st_g" && ev[0].e.detail.absorbes.length === 1 && ev[0].e.detail.absorbes[0] === "st_a");
    w.ktaEditionRefusee = () => true;
    store.structures = [{ uid: "st_g", type: "pilier-1", points: carre(0) }, { uid: "st_a", type: "pilier-1", points: carre(53) }];
    AV.appliquer(AV.preparer(store.structures, ["st_g", "st_a"], { tol: 6 }), "x");
    t("🔒 additionner en lecture seule : rien d'écrit, rien d'annoncé", emis.length === 1 && store.structures.length === 2);
    t("additionner : l'événement est le seul lien avec une extension (aucun appel à KtaExtensions)",
      !/KtaExtensions/.test(lire("js/additionnerStructures.js")));
  }

  // ── Repère ktaConfirm.texteEchappe (§3) : une extension passe un nom brut s'il est vrai, échappé sinon ──
  // 🔒 Le repère seul ne suffit pas : la vraie fonction tourne sur un faux DOM et doit rendre le nom en texte.
  {
    const U = lire("js/utils.js");
    const debut = U.indexOf("const _ktaConfirmPile");
    const fin = U.indexOf("\nwindow.ktaAlerte = ");
    const rendus = [];
    const bouton = { addEventListener() {}, focus() {} };
    const w = { console, setTimeout() {}, Promise, Date, Number, String, Array, addEventListener() {} };
    w.window = w;
    w.document = {
      documentElement: { appendChild(ov) { rendus.push(ov.innerHTML); } },
      createElement() {
        return { style: {}, innerHTML: "", addEventListener() {}, remove() {},
          querySelector(s) { return s === "#kta-confirm-oui" ? bouton : null; } };
      }
    };
    let charge = debut > 0 && fin > debut;
    try {
      const lm = lire("js/langManager.js");
      vm.runInNewContext(lm.slice(lm.indexOf("window.ktaEsc = ")), w);
      vm.runInNewContext(U.slice(debut, fin), w);
    } catch (e) { charge = false; console.log("   " + e.message); }
    t("repère : window.ktaConfirm.texteEchappe === true (une extension y lit si elle passe un nom brut)",
      charge && typeof w.ktaConfirm === "function" && w.ktaConfirm.texteEchappe === true);
    if (charge && typeof w.ktaConfirm === "function") {
      w.ktaConfirm("Supprimer « <b>x</b><img src=y> l'atelier » ?", { titre: "<i>t</i>", okLabel: "<u>ok</u>" });
      const h = rendus[0] || "";
      t("🔒 repère tenu : un nom brut sort en TEXTE (message, titre, bouton), apostrophe comprise",
        !/<b>|<img|<i>|<u>/.test(h) && h.indexOf("&lt;b&gt;x&lt;/b&gt;&lt;img src=y&gt; l&#39;atelier") > 0 &&
        h.indexOf("&lt;i&gt;t&lt;/i&gt;") > 0 && h.indexOf("&lt;u&gt;ok&lt;/u&gt;") > 0);
    }
  }

  console.log("");
  if (ko) { console.log("⚠️ " + ko + " echec(s)"); process.exit(1); }
  console.log("🎉 points d'extension : neutres sans extension, fermés quand une permission échoue, jamais de repli sur la gate community");
})();
