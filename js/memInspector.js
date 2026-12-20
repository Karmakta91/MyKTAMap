/*!
 * MyKTAMap — Memory Inspector
 * (c) 2026 Flavien VIDAL (alias KARMA)
 * Site : https://myktamap.fr
 *
 * Licence : CC BY-NC-SA 4.0
 */

// =========================
// MEMINSPECTOR.JS — état lisible de ce que l'app garde en local
// =========================
// localStorage (jauge rapportée à la limite du site, perf-memory.md §60.2), IndexedDB, cache PWA, estimation de
// stockage, runtime (PLAN_CONFIG, session, modules), crashs, données orphelines. Pour diagnostiquer « ma session
// disparaît » ou « mes réglages ne se retiennent pas », vérifier un reset, partager un rapport (📋 Copier).
// Ouvert depuis ⚙️ Configuration → 📊 Inspecteur → 📊 État mémoire.
// Expose window.MemInspector ; KNOWN_IDB_DBS sert aussi de référence à « tout effacer »
// (interfaceMaintenance.js).
// =========================

(function() {
  "use strict";

  // Préchargement du chunk CSS dédié (window._loadCssOnce, js/cssLazy.js).
  if (typeof window._loadCssOnce === "function") {
    window._loadCssOnce("css/style-meminspector.css", "kta-css-style-meminspector");
  }

  const MODAL_ID = "kta-mem-inspector-modal";

  // ModalLifecycle de la modale principale (chargé avant ce module dans index.html).
  let _lc = null;

  // ── Format des tailles ──
  function _formatBytes(n) {
    if (n == null || isNaN(n)) return "—";
    const num = Number(n);
    if (num < 0) return "—";
    if (num === 0) return "0 B";
    if (num < 1024) return num + " B";
    if (num < 1024 * 1024) return (num / 1024).toFixed(1) + " KB";
    if (num < 1024 * 1024 * 1024) return (num / (1024 * 1024)).toFixed(1) + " MB";
    return (num / (1024 * 1024 * 1024)).toFixed(2) + " GB";
  }

  function _escapeHtml(s) { return window.ktaEsc(s); }

  // ── localStorage ──
  // 🩸 Compté comme le navigateur, nom de la clé compris (mesuré sous Chromium et WebKit) : Chromium accepte
  // 5 Mi caractères ; WebKit (Safari, tout navigateur d'iPhone ou d'iPad) 5 Mio, 1 octet par caractère pour une
  // chaîne qui tient en Latin-1, 2 dès qu'elle contient un autre signe (emoji, apostrophe typographique). Le modèle
  // WebKit est pris : exact sous Safari, prudent ailleurs. Une chaîne en « 2 octets par caractère » partout
  // doublerait l'occupation d'un JSON en ASCII et dirait plein un stockage à moitié vide.
  const LIMITE_LS = 5 * 1024 * 1024;
  const SEUIL_LS_PRESQUE = 0.8;
  const SEUIL_LS_PLEIN = 0.9;
  const _HORS_LATIN1 = /[^\u0000-\u00ff]/;
  function _octetsStockage(s) {
    s = String(s == null ? "" : s);
    return _HORS_LATIN1.test(s) ? s.length * 2 : s.length;
  }
  // Clé de l'app : préfixe myktamap_ / kta_ ou préférences. Les autres clés de l'origine (page voisine du même
  // domaine, outil de développement) comptent dans le total mais restent groupées, sans leur nom : le rapport se
  // copie et se partage.
  function _cleDeLApp(k) {
    return /^myktamap_/i.test(k) || /^app_user_prefs$/i.test(k) || /^kta_/i.test(k);
  }

  function _collectLocalStorage() {
    const result = { keys: [], totalBytes: 0, appBytes: 0, autres: { count: 0, sizeBytes: 0 },
      limite: LIMITE_LS, ratio: 0, niveau: "ok", pleinVu: false, error: null };
    try {
      result.pleinVu = !!(window.ktaStockagePlein && typeof window.ktaStockagePlein.vu === "function" &&
        window.ktaStockagePlein.vu());
      const interesting = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k == null) continue;
        let sizeBytes = 0;
        try { sizeBytes = _octetsStockage(k) + _octetsStockage(localStorage.getItem(k)); } catch(e) { continue; }
        result.totalBytes += sizeBytes;
        if (!_cleDeLApp(k)) { result.autres.count++; result.autres.sizeBytes += sizeBytes; continue; }
        interesting.push({ key: k, sizeBytes: sizeBytes, sizePretty: _formatBytes(sizeBytes) });
        result.appBytes += sizeBytes;
      }
      interesting.sort(function(a, b) { return b.sizeBytes - a.sizeBytes; });
      result.keys = interesting;
      result.ratio = result.totalBytes / LIMITE_LS;
      result.niveau = result.ratio >= SEUIL_LS_PLEIN ? "plein" : (result.ratio >= SEUIL_LS_PRESQUE ? "presque" : "ok");
    } catch(e) {
      result.error = String(e.message || e);
    }
    return result;
  }

  // « 4,8 Mo », « 2,4 Ko » dans la langue de l'interface (Kio / Mio, comme la limite du navigateur).
  function _mo(octets) {
    const loc = window.ktaLocale ? window.ktaLocale() : "fr-FR";
    const enMo = octets >= 0.1 * 1024 * 1024;
    const n = octets / (enMo ? 1024 * 1024 : 1024);
    return n.toLocaleString(loc, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " " +
      (enMo ? _t("ls.unite") : _t("ls.uniteKo"));
  }

  // ── IndexedDB ──
  // Bases connues ; si indexedDB.databases() existe (Chrome, Firefox récent), les autres sont listées aussi.
  const KNOWN_IDB_DBS = [
    { name: "myktamap_handles", stores: ["handles", "blobs"] },
    { name: "myktamap_backups", stores: ["backups"] },
    // Sessions auto-sauvegardées (js/sessionStore.js)
    { name: "myktamap_sessions", stores: ["sessions", "migration"] },
    { name: "myktamap_photos",  stores: ["photos"] },
    // Crash Reports (js/crashReports.js)
    { name: "myktamap_crashes", stores: ["crashes"] },
    // Carnet des sorties (js/journal.js)
    { name: "myktamap_journal", stores: ["sorties"] },
    // Documents PDF du Mode Histoire (N par plan) — à garder ici, sinon ils pèsent sans apparaître.
    { name: "myktamap_histoire_pdfs", stores: ["pdfs"] }
  ];

  function _openDb(name) {
    return new Promise(function(resolve, reject) {
      let req;
      try { req = indexedDB.open(name); } catch(e) { reject(e); return; }
      req.onsuccess = function() { resolve(req.result); };
      req.onerror   = function() { reject(req.error || new Error("open " + name + " failed")); };
      req.onblocked = function() { reject(new Error("open " + name + " blocked")); };
    });
  }

  function _countStore(db, storeName) {
    return new Promise(function(resolve) {
      let tx, store;
      try {
        tx = db.transaction([storeName], "readonly");
        store = tx.objectStore(storeName);
      } catch(e) { resolve({ ok: false, error: String(e.message || e) }); return; }
      const req = store.count();
      req.onsuccess = function() { resolve({ ok: true, count: req.result }); };
      req.onerror   = function() { resolve({ ok: false, error: "count failed" }); };
    });
  }

  async function _collectIndexedDB() {
    const result = { databases: [], scanError: null };

    // Découverte native d'abord (Chrome 71+, Firefox 126+).
    let discoveredNames = null;
    try {
      if (indexedDB && typeof indexedDB.databases === "function") {
        const list = await indexedDB.databases();
        discoveredNames = list.map(function(d) { return d.name; }).filter(Boolean);
      }
    } catch(e) {
      result.scanError = _t("collect.err.idbDatabasesUnsupported", { detail: String(e.message || e) });
    }

    // 🩸 open() d'une base absente la CRÉE vide : avec la découverte native, seules les bases connues
    // réellement présentes sont ouvertes.
    const namesToInspect = [];
    KNOWN_IDB_DBS.forEach(function(kdb) {
      if (discoveredNames) {
        if (discoveredNames.indexOf(kdb.name) >= 0) namesToInspect.push(kdb);
      } else {
        // Sans découverte : toutes les connues (peut créer une base vide — accepté).
        namesToInspect.push(kdb);
      }
    });

    // Bases découvertes hors KNOWN_IDB_DBS (extensions, restes anciens).
    if (discoveredNames) {
      discoveredNames.forEach(function(name) {
        const known = KNOWN_IDB_DBS.some(function(k) { return k.name === name; });
        if (!known) {
          namesToInspect.push({ name: name, stores: null });
        }
      });
    }

    for (const desc of namesToInspect) {
      const dbInfo = { name: desc.name, version: null, stores: [], totalEntries: 0, error: null };
      let db = null;
      try {
        db = await _openDb(desc.name);
        dbInfo.version = db.version;
        const storeNames = desc.stores || Array.from(db.objectStoreNames);
        for (const sn of storeNames) {
          if (!db.objectStoreNames.contains(sn)) {
            dbInfo.stores.push({ name: sn, count: 0, missing: true });
            continue;
          }
          const c = await _countStore(db, sn);
          if (c.ok) {
            dbInfo.stores.push({ name: sn, count: c.count });
            dbInfo.totalEntries += c.count;
          } else {
            dbInfo.stores.push({ name: sn, count: -1, error: c.error });
          }
        }
      } catch(e) {
        dbInfo.error = String(e.message || e);
      } finally {
        try { if (db) db.close(); } catch(e) {}
      }
      result.databases.push(dbInfo);
    }

    return result;
  }

  // ── Cache PWA (Service Worker) ──
  async function _collectCachePWA() {
    const result = { cacheNames: [], activeCache: null, error: null };
    try {
      if (!("caches" in window)) {
        result.error = _t("collect.err.cacheApiUnsupported");
        return result;
      }
      result.cacheNames = await caches.keys();
      // Cache courant = celui de __MKM__.build.
      const buildVer = window.__MKM__ && window.__MKM__.build;
      let activeName = null;
      if (buildVer) {
        const guess = "myktamap-cache-" + buildVer;
        if (result.cacheNames.indexOf(guess) >= 0) activeName = guess;
      }
      if (!activeName && result.cacheNames.length > 0) {
        // Repli : le premier myktamap-cache-*.
        activeName = result.cacheNames.find(function(n) { return /^myktamap-cache-/.test(n); }) || result.cacheNames[0];
      }
      if (activeName) {
        const c = await caches.open(activeName);
        const reqs = await c.keys();
        result.activeCache = {
          name:        activeName,
          assetCount:  reqs.length,
          assetSample: reqs.slice(0, 12).map(function(r) {
            try { return new URL(r.url).pathname; } catch(e) { return r.url; }
          })
        };
      }
    } catch(e) {
      result.error = String(e.message || e);
    }
    return result;
  }

  // ── Estimation de stockage ──
  async function _collectStorageEstimate() {
    const result = { usage: null, quota: null, usagePct: null, error: null };
    try {
      if (!(navigator.storage && typeof navigator.storage.estimate === "function")) {
        result.error = _t("collect.err.storageEstimateUnsupported");
        return result;
      }
      const est = await navigator.storage.estimate();
      result.usage = est.usage || 0;
      result.quota = est.quota || 0;
      result.usagePct = result.quota > 0 ? (result.usage / result.quota * 100) : 0;
    } catch(e) {
      result.error = String(e.message || e);
    }
    return result;
  }

  // ── Runtime ──
  // Modules window.* attendus : absent = problème de chargement (ou volontairement sauté).
  const KNOWN_MODULES = [
    "PlanRegistry", "SessionPersist", "SessionBackups", "MyKTAMapPhotos",
    "MyKTAMapPhotoViewer", "LegendCustomization", "Favoris", "KmzExport",
    "KmzImport", "GpxIO", "GpxImport", "ThemeManager", "BatteryGuard",
    "HistoryManager", "MyKTAMapPinLock", "UnlockGate", "OOMGuard",
    "NetworkAudit", "UpdateChecker", "AlertChecker", "PerfUltra",
    // Le module de replay s'expose sous MyKTAMapTrackerReplay (pas « TrackerReplay »).
    "CompassWidget", "MyKTAMapTrackerReplay", "Pathfinder", "SearchPoints",
    "MyKTAMapPdfExport", "RefonteInterface", "MemInspector",
    "CrashReports", "StatsGlobales",
    "Tutorial",
    "ProfileExportImport"
  ];

  function _collectRuntime() {
    const result = {
      appVersion:   (window.__MKM__ && window.__MKM__.build) || "?",
      planLoaded:   null,
      sessionStats: null,
      appConfig:    {},
      modulesLoaded:   [],
      modulesMissing:  []
    };

    KNOWN_MODULES.forEach(function(name) {
      if (window[name] != null) result.modulesLoaded.push(name);
      else                       result.modulesMissing.push(name);
    });

    try {
      const pc = window.PLAN_CONFIG;
      if (pc && pc.plan) {
        result.planLoaded = {
          name:       pc.plan.name || (window.I18n ? window.I18n.t("stats.plan.noName") : "(sans nom)"),
          version:    pc.plan.version || "—",
          author:     pc.plan.author || "—",
          imageW:     pc.plan.imageWidth || null,
          imageH:     pc.plan.imageHeight || null,
          multiLevel: pc.plan.multiLevel === true,
          tiledV2:    pc.plan.tiledV2 === true,
          hasCustomLegend: !!(pc.plan.customLegend && typeof pc.plan.customLegend === "object"),
          imageLayersCount: (pc.imageLayers || []).length,
          dataLayersCount:  (pc.dataLayers  || []).length
        };
      }
    } catch(e) { /* skip */ }

    // Session active (compteurs des annotations en RAM).
    try {
      const points  = typeof window.getEditorPoints  === "function" ? (window.getEditorPoints()  || []).length : 0;
      const roads   = typeof window.getRoads         === "function" ? (window.getRoads()         || []).length : 0;
      const zones   = typeof window.getZones         === "function" ? (window.getZones()         || []).length : 0;
      const structs = typeof window.getStructures    === "function" ? (window.getStructures()    || []).length : 0;
      const measure = typeof window.getMeasurePoints === "function" ? (window.getMeasurePoints() || []).length : 0;
      const trackingOn = typeof window.getTrackingActif === "function" ? !!window.getTrackingActif() : false;
      let itiActive = false;
      if (typeof window.getRoads === "function") {
        itiActive = (window.getRoads() || []).some(function(r) { return r && r.type === "itinerary"; });
      }
      result.sessionStats = {
        editorPoints:  points,
        roads:         roads,
        zones:         zones,
        structures:    structs,
        measurePoints: measure,
        trackingActif: trackingOn,
        itineraireActif: itiActive
      };
    } catch(e) { /* skip */ }

    // APP_CONFIG : champs utiles seulement.
    try {
      const ac = window.APP_CONFIG || {};
      result.appConfig = {
        debugMode:              ac.debugMode === true,
        perfPreset:             ac.perfPreset || "?",
        scaledMarkers:          ac.scaledMarkers !== false,
        showRoadIntersections:  ac.showRoadIntersections === true,   // défaut OFF (config.js)
        multiLevel:             ac.multiLevel === true,
        activeLevel:            ac.activeLevel != null ? ac.activeLevel : null
      };
    } catch(e) { /* skip */ }

    return result;
  }

  // ── Crash Reports ──
  async function _collectCrashReports() {
    const result = { reports: [], error: null };
    try {
      if (!window.CrashReports || typeof window.CrashReports.listAll !== "function") {
        result.error = _t("collect.err.crashReportsNotLoaded");
        return result;
      }
      result.reports = await window.CrashReports.listAll();
    } catch(e) {
      result.error = String(e.message || e);
    }
    return result;
  }

  // ── Données orphelines ──
  // Compare le registre des plans aux données par plan (sessions, géoref/calage KMZ, archives ZIP et handles,
  // photos, backups) et PROPOSE la suppression, jamais automatique (une session orpheline redevient utile si
  // l'on réimporte le ZIP). Exclus par conception : Carnet et récits du Mode Histoire (l'histoire survit aux plans).
  async function _collectOrphelins() {
    const out = { plans: [], totalBytes: 0, error: null };
    try {
      const vivants = new Set(
        (window.PlanRegistry && window.PlanRegistry.getAll ? window.PlanRegistry.getAll() : [])
          .map(function(p) { return p.id; })
      );
      const parId = {};   // planId → { session, calib, blobBytes, handles, photos, backups, nom }
      const entree = function(id) {
        return parId[id] || (parId[id] = { id: id, sessionBytes: 0, calib: false, vue: false, blobBytes: 0, handle: false, photos: 0, photoBytes: 0, backups: 0, nom: null });
      };
      // Sessions (KtaSessionStore : IndexedDB, ou localStorage en repli)
      const st = window.KtaSessionStore;
      st.ids().forEach(function(id) {
        if (!id || id === "default" || vivants.has(id)) return;
        const e = entree(id);
        const val = st.lire(id) || "";
        e.sessionBytes = val.length;
        try { const p = JSON.parse(val); if (p && p.planName) e.nom = p.planName; } catch(err) {}
      });
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.indexOf("myktamap_kmz_calib_") !== 0) continue;
        const id = k.slice("myktamap_kmz_calib_".length);
        if (!id || id === "default" || vivants.has(id)) continue;
        entree(id).calib = true;
      }
      // Vue laissée (js/vuePlan.js) : quelques octets, mais rien d'un plan supprimé ne doit rester.
      const prefVue = window.KtaVuePlan ? window.KtaVuePlan.PREFIXE : "myktamap_vue_v1_";
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.indexOf(prefVue) !== 0) continue;
        const id = k.slice(prefVue.length);
        if (!id || vivants.has(id)) continue;
        entree(id).vue = true;
      }
      // IDB myktamap_handles : blobs (archives ZIP) + handles FS
      try {
        const db = await _openDb("myktamap_handles");
        for (const st of ["blobs", "handles"]) {
          if (!db.objectStoreNames.contains(st)) continue;
          const cles = await new Promise(function(resolve) {
            const req = db.transaction([st], "readonly").objectStore(st).getAllKeys();
            req.onsuccess = function() { resolve(req.result || []); };
            req.onerror   = function() { resolve([]); };
          });
          for (const id of cles) {
            if (typeof id !== "string" || vivants.has(id)) continue;
            const e = entree(id);
            if (st === "handles") e.handle = true;
            else {
              const blob = await new Promise(function(resolve) {
                const req = db.transaction([st], "readonly").objectStore(st).get(id);
                req.onsuccess = function() { resolve(req.result || null); };
                req.onerror   = function() { resolve(null); };
              });
              e.blobBytes = (blob && blob.size) || 0;
            }
          }
        }
        db.close();
      } catch(e) { /* base absente : rien à scanner */ }
      try {
        const db = await _openDb("myktamap_photos");
        if (db.objectStoreNames.contains("photos")) {
          const toutes = await new Promise(function(resolve) {
            const req = db.transaction(["photos"], "readonly").objectStore("photos").getAll();
            req.onsuccess = function() { resolve(req.result || []); };
            req.onerror   = function() { resolve([]); };
          });
          toutes.forEach(function(ph) {
            if (!ph || !ph.planId || vivants.has(ph.planId)) return;
            const e = entree(ph.planId);
            e.photos++;
            e.photoBytes += (ph.size || (ph.blob && ph.blob.size) || 0);
          });
        }
        db.close();
      } catch(e) {}
      // Backups via l'API (payloads en RAM le temps du scan).
      if (window.SessionBackups && typeof window.SessionBackups.listAll === "function") {
        try {
          const backs = await window.SessionBackups.listAll();
          backs.forEach(function(b) {
            if (!b || !b.planId || vivants.has(b.planId)) return;
            const e = entree(b.planId);
            e.backups++;
            if (!e.nom && b.planName) e.nom = b.planName;
          });
        } catch(e) {}
      }
      out.plans = Object.values(parId);
      out.plans.forEach(function(e) { out.totalBytes += e.sessionBytes + e.blobBytes + e.photoBytes; });
    } catch(e) {
      out.error = String(e && e.message || e);
    }
    return out;
  }

  // Purge d'UN plan orphelin : données associées + archive/handle IDB.
  async function _purgerOrphelin(id) {
    if (window.PlanRegistry) {
      try { await window.PlanRegistry.purgeAssociatedData(id); } catch(e) {}
      try { await window.PlanRegistry.removeBlob(id); } catch(e) {}
      try { await window.PlanRegistry.removeHandle(id); } catch(e) {}
    }
  }

  async function collecter() {
    const ts = new Date().toISOString();
    const runtime = _collectRuntime();
    const localS = _collectLocalStorage();
    const [idb, cachePwa, storageEst, crashes, orphelins] = await Promise.all([
      _collectIndexedDB(),
      _collectCachePWA(),
      _collectStorageEstimate(),
      _collectCrashReports(),
      _collectOrphelins()
    ]);
    return {
      timestamp:       ts,
      runtime:         runtime,
      localStorage:    localS,
      indexedDB:       idb,
      cachePWA:        cachePwa,
      storageEstimate: storageEst,
      crashReports:    crashes,
      orphelins:       orphelins
    };
  }

  // ── Rapport texte (📋 Copier) ──
  function getReportText(rep) {
    if (!rep) return "";
    const lines = [];
    lines.push("=========================================");
    lines.push(_t("report.titre"));
    lines.push("=========================================");
    lines.push(_t("report.timestamp", { ts: rep.timestamp }));
    lines.push(_t("report.version", { version: rep.runtime.appVersion }));
    lines.push("");

    lines.push(_t("report.runtime"));
    lines.push("─────────────────────────────────────────");
    if (rep.runtime.planLoaded) {
      const p = rep.runtime.planLoaded;
      lines.push(_t("report.plan", { name: p.name, version: p.version, w: (p.imageW || "?"), h: (p.imageH || "?") }));
      lines.push("  " + _t("report.plan.author", { author: p.author }));
      lines.push("  " + _t("report.plan.flags", { mlvl: (p.multiLevel ? "ON" : "OFF"), tiled: (p.tiledV2 ? "ON" : "OFF") }));
      lines.push("  " + _t("report.plan.layers", { image: p.imageLayersCount, data: p.dataLayersCount }));
      lines.push("  " + _t("report.plan.legend", { val: (p.hasCustomLegend ? _t("report.yes") : _t("report.no")) }));
    } else {
      lines.push(_t("report.plan.none"));
    }
    if (rep.runtime.sessionStats) {
      const s = rep.runtime.sessionStats;
      lines.push(_t("report.session", { points: s.editorPoints, roads: s.roads, zones: s.zones, structures: s.structures }));
      lines.push("  " + _t("report.session.detail", { measure: s.measurePoints, tracker: (s.trackingActif ? "ON" : "OFF"), iti: (s.itineraireActif ? "ON" : "OFF") }));
    }
    const ac = rep.runtime.appConfig;
    lines.push("APP_CONFIG : debug=" + ac.debugMode + ", perfPreset=" + ac.perfPreset + ", scaledMarkers=" + ac.scaledMarkers + ", intersections=" + ac.showRoadIntersections + ", M-LVL=" + ac.multiLevel);
    lines.push(_t("report.modules", { loaded: rep.runtime.modulesLoaded.length, total: (rep.runtime.modulesLoaded.length + rep.runtime.modulesMissing.length), list: rep.runtime.modulesLoaded.join(", ") }));
    if (rep.runtime.modulesMissing.length > 0) {
      lines.push(_t("report.modules.missing", { list: rep.runtime.modulesMissing.join(", ") }));
    }
    lines.push("");

    lines.push(_t("report.ls"));
    lines.push("─────────────────────────────────────────");
    if (rep.localStorage.error) {
      lines.push(_t("report.error", { detail: rep.localStorage.error }));
    } else {
      const ls = rep.localStorage;
      if (ls.pleinVu) lines.push(_t("report.ls.pleinVu"));
      lines.push(_t("report.ls.jauge",
        { occupe: _mo(ls.totalBytes), limite: _mo(ls.limite), pct: Math.round(ls.ratio * 100) }));
      lines.push(_t("report.ls.total", { count: ls.keys.length, size: _formatBytes(ls.appBytes) }));
      ls.keys.forEach(function(k) {
        lines.push("  " + k.sizePretty.padStart(10, " ") + "  " + k.key);
      });
      if (ls.autres.count > 0) {
        lines.push("  " + _formatBytes(ls.autres.sizeBytes).padStart(10, " ") + "  " +
          _t("ls.autres", { count: ls.autres.count }));
      }
    }
    lines.push("");

    lines.push(_t("report.idb"));
    lines.push("─────────────────────────────────────────");
    if (rep.indexedDB.scanError) {
      lines.push(_t("report.idb.scanError", { detail: rep.indexedDB.scanError }));
    }
    if (rep.indexedDB.databases.length === 0) {
      lines.push(_t("report.idb.empty"));
    }
    rep.indexedDB.databases.forEach(function(db) {
      lines.push("• " + db.name + (db.version != null ? " (v" + db.version + ")" : "") + (db.error ? "  ⚠️ " + db.error : ""));
      db.stores.forEach(function(s) {
        if (s.missing) {
          lines.push("    └─ " + s.name + " : " + _t("report.idb.storeMissing"));
        } else if (s.count < 0) {
          lines.push("    └─ " + s.name + " : ⚠️ " + (s.error || _t("report.idb.countError")));
        } else {
          lines.push("    └─ " + s.name + " : " + _t("idb.store.entries", { count: s.count }));
        }
      });
    });
    lines.push("");

    lines.push(_t("report.cache"));
    lines.push("─────────────────────────────────────────");
    if (rep.cachePWA.error) {
      lines.push("⚠️ " + rep.cachePWA.error);
    } else {
      lines.push(_t("report.cache.existing", { count: rep.cachePWA.cacheNames.length }));
      rep.cachePWA.cacheNames.forEach(function(n) {
        const mark = (rep.cachePWA.activeCache && rep.cachePWA.activeCache.name === n) ? "★ " : "  ";
        lines.push(mark + n);
      });
      if (rep.cachePWA.activeCache) {
        lines.push("");
        lines.push(_t("report.cache.active", { name: rep.cachePWA.activeCache.name, count: rep.cachePWA.activeCache.assetCount }));
        if (rep.cachePWA.activeCache.assetSample.length > 0) {
          lines.push(_t("report.cache.sample"));
          rep.cachePWA.activeCache.assetSample.forEach(function(u) { lines.push("  " + u); });
        }
      }
    }
    lines.push("");

    lines.push(_t("report.storage"));
    lines.push("─────────────────────────────────────────");
    if (rep.storageEstimate.error) {
      lines.push("⚠️ " + rep.storageEstimate.error);
    } else {
      lines.push(_t("report.storage.usage", { val: _formatBytes(rep.storageEstimate.usage) }));
      lines.push(_t("report.storage.quota", { val: _formatBytes(rep.storageEstimate.quota) }));
      lines.push(_t("report.storage.used", { val: (rep.storageEstimate.usagePct != null ? rep.storageEstimate.usagePct.toFixed(2) + " %" : "—") }));
    }
    lines.push("");

    const cr = rep.crashReports || { reports: [], error: null };
    lines.push(_t("report.crash"));
    lines.push("─────────────────────────────────────────");
    if (cr.error) {
      lines.push("⚠️ " + cr.error);
    } else if (cr.reports.length === 0) {
      lines.push(_t("report.crash.empty"));
    } else {
      cr.reports.forEach(function(entry) {
        const dateTxt = new Date(entry.timestamp).toISOString();
        const planTxt = entry.killInfo && entry.killInfo.planId ? entry.killInfo.planId : _t("crash.noPlan");
        const ageSec  = entry.killInfo && entry.killInfo.ageSec != null ? entry.killInfo.ageSec + "s" : "?";
        const logsN   = (entry.logs || []).length;
        lines.push("• #" + entry.id + "  " + dateTxt +
                   "  v" + (entry.appVersion || "?") +
                   "  plan=" + planTxt +
                   "  age=" + ageSec +
                   "  logs=" + logsN);
      });
      lines.push(_t("report.crash.detailsHint"));
    }
    lines.push("");
    lines.push("=========================================");

    return lines.join("\n");
  }

  // ── Modale ──
  // i18n au RENDU uniquement (dicos prêts).
  function _t(key, params) {
    return (window.I18n && typeof window.I18n.t === "function")
      ? window.I18n.t("meminsp." + key, params)
      : key;
  }
  function _locale() {
    return (window.I18n && typeof window.I18n.getLang === "function") ? window.I18n.getLang() : "fr";
  }

  function _buildModalHtml() {
    return ''
      + '<div class="kta-readme-modal-boite kta-mem-inspector-boite">'
      +   '<div class="kta-readme-modal-header">'
      +     '<span class="kta-readme-modal-titre">' + window.ktaIcone("gauge") + ' ' + _t("titre") + '</span>'
      +     '<button type="button" class="kta-panneau-close" id="kta-mem-close" aria-label="' + _t("close") + '">✕</button>'
      +   '</div>'
      +   '<div class="kta-readme-modal-corps" id="kta-mem-corps">'
      +     '<div class="kta-mem-loading">' + _t("loading") + '</div>'
      +   '</div>'
      +   '<div class="kta-readme-modal-footer kta-mem-footer">'
      +     '<button type="button" class="kta-btn kta-btn-ghost"   id="kta-mem-refresh">' + window.ktaIcone("refresh-cw") + ' ' + _t("btn.refresh") +
            '</button>'
      +     '<button type="button" class="kta-btn kta-btn-primary" id="kta-mem-copy">' + window.ktaIcone("copy") + ' ' + _t("btn.copy") + '</button>'
      +   '</div>'
      + '</div>';
  }

  function _renderReport(rep) {
    const r = rep.runtime;
    const ls = rep.localStorage;
    const idb = rep.indexedDB;
    const cp = rep.cachePWA;
    const se = rep.storageEstimate;

    let html = "";

    html += '<div class="kta-mem-header-stamp">';
    html += _t("stamp", { date: _escapeHtml(new Date(rep.timestamp).toLocaleString(_locale())), version: _escapeHtml(r.appVersion) });
    html += '</div>';

    // Écriture refusée dans la page (config.js > ktaStockagePlein.vu) : rappelée avant tout le reste.
    if (ls.pleinVu) {
      html += '<div class="kta-mem-section" id="kta-mem-plein-vu"><div class="kta-memoire-conseil kta-tx-err">' +
                window.ktaIcone("triangle-alert") + " " + _t("ls.pleinVu") + '</div></div>';
    }

    html += '<div class="kta-mem-section">';
    html += '<div class="kta-mem-section-titre">' + window.ktaIcone("cpu") + " " + _t("runtime.titre") + '</div>';
    if (r.planLoaded) {
      const p = r.planLoaded;
      html += '<div class="kta-mem-row"><span class="kta-mem-lbl">' + _t("runtime.plan") + '</span>';
      html += '<span class="kta-mem-val">' + _escapeHtml(p.name) + ' ' + _escapeHtml(p.version) +
              ' <span class="kta-mem-dim">(' + (p.imageW || "?") + '×' + (p.imageH || "?") + ' px)</span></span></div>';
      html += '<div class="kta-mem-row"><span class="kta-mem-lbl">' + _t("runtime.author") + '</span><span class="kta-mem-val">' + _escapeHtml(p.author) + '</span></div>';
      const flags = [];
      if (p.multiLevel) flags.push('<span class="kta-mem-tag">' + window.ktaIcone("m-niveaux") + " " + _t("runtime.tag.mlvl") + '</span>');
      if (p.tiledV2)    flags.push('<span class="kta-mem-tag">' + window.ktaIcone("grid-2x2") + " " + _t("runtime.tag.tiled") + '</span>');
      if (p.hasCustomLegend) flags.push('<span class="kta-mem-tag">' + window.ktaIcone("list") + " " + _t("runtime.tag.legend") + '</span>');
      flags.push('<span class="kta-mem-tag-dim">' + window.ktaIcone("image") + " " + _t("runtime.tag.imageLayers", { count: p.imageLayersCount }) + '</span>');
      flags.push('<span class="kta-mem-tag-dim">' + window.ktaIcone("layers") + " " + _t("runtime.tag.dataLayers", { count: p.dataLayersCount }) + '</span>');
      html += '<div class="kta-mem-row"><span class="kta-mem-lbl">' + _t("runtime.flags") + '</span><span class="kta-mem-val kta-mem-flags">' + flags.join(" ") + '</span></div>';
    } else {
      html += '<div class="kta-mem-row"><span class="kta-mem-lbl">' + _t("runtime.plan") + '</span><span class="kta-mem-val kta-mem-dim">' + _t("runtime.plan.none") + '</span></div>';
    }

    if (r.sessionStats) {
      const s = r.sessionStats;
      html += '<div class="kta-mem-row"><span class="kta-mem-lbl">' + _t("runtime.session") + '</span>';
      html += '<span class="kta-mem-val">' +
                window.ktaIcone("map-pin") + ' ' + s.editorPoints + ' · ' + window.ktaIcone("m-galerie") + ' ' + s.roads + ' · ' +
          window.ktaIcone("m-zone") + ' ' + s.zones + ' · ' + window.ktaIcone("m-pilier") + ' ' + s.structures +
                ' <span class="kta-mem-dim">' + _t("runtime.session.hint") + '</span></span></div>';
      const liveTags = [];
      if (s.measurePoints > 0) liveTags.push('<span class="kta-mem-tag">' + window.ktaIcone("ruler") + " " + _t("runtime.tag.measure", { count: s.measurePoints }) + '</span>');
      if (s.trackingActif)     liveTags.push('<span class="kta-mem-tag kta-mem-tag-on">' + window.ktaIcone("navigation") + " " + _t("runtime.tag.trackerOn") + '</span>');
      else                     liveTags.push('<span class="kta-mem-tag-dim">' + window.ktaIcone("navigation") + " " + _t("runtime.tag.trackerOff") + '</span>');
      if (s.itineraireActif)   liveTags.push('<span class="kta-mem-tag kta-mem-tag-on">' + window.ktaIcone("route") + " " + _t("runtime.tag.itiActive") + '</span>');
      html += '<div class="kta-mem-row"><span class="kta-mem-lbl">' + _t("runtime.live") + '</span><span class="kta-mem-val kta-mem-flags">' + liveTags.join(" ") + '</span></div>';
    }

    const ac = r.appConfig;
    const cfgTags = [];
    if (ac.debugMode) cfgTags.push('<span class="kta-mem-tag kta-mem-tag-warn">' + window.ktaIcone("bug") + " " + _t("runtime.tag.debugOn") + '</span>');
    cfgTags.push('<span class="kta-mem-tag-dim">' + window.ktaIcone("zap") + " " + _t("runtime.tag.perf", { preset: _escapeHtml(ac.perfPreset) }) + '</span>');
    if (!ac.scaledMarkers)         cfgTags.push('<span class="kta-mem-tag-dim">' + _t("runtime.tag.scaledOff") + '</span>');
    if (!ac.showRoadIntersections) cfgTags.push('<span class="kta-mem-tag-dim">' + _t("runtime.tag.intersectionsOff") + '</span>');
    if (ac.multiLevel)             cfgTags.push('<span class="kta-mem-tag">' + _t("runtime.tag.mlvlActive", { level: (ac.activeLevel != null ? ac.activeLevel : "?") }) + '</span>');
    html += '<div class="kta-mem-row"><span class="kta-mem-lbl">' + _t("runtime.config") + '</span><span class="kta-mem-val kta-mem-flags">' + cfgTags.join(" ") + '</span></div>';

    html += '<div class="kta-mem-row"><span class="kta-mem-lbl">' + _t("runtime.modules") + '</span>';
    html += '<span class="kta-mem-val"><strong>' + r.modulesLoaded.length + '</strong> / ' + (r.modulesLoaded.length + r.modulesMissing.length) +
            ' <span class="kta-mem-dim">(' + r.modulesLoaded.slice(0, 8).join(", ") + (r.modulesLoaded.length > 8 ? ", …" : "") + ')</span></span></div>';
    if (r.modulesMissing.length > 0) {
      html += '<div class="kta-mem-row"><span class="kta-mem-lbl">' + _t("runtime.missing") + '</span><span class="kta-mem-val kta-mem-warn">⚠️ ' + _escapeHtml(r.modulesMissing.join(", ")) + '</span></div>';
    }
    html += '</div>';

    html += '<div class="kta-mem-section" id="kta-mem-ls">';
    html += '<div class="kta-mem-section-titre">' + window.ktaIcone("hard-drive") + " " + _t("ls.titre") +
              ' <span class="kta-mem-total">' +
              _t("ls.count", { count: ls.keys.length + ls.autres.count, size: _mo(ls.totalBytes) }) +
            '</span></div>';
    if (ls.error) {
      html += '<div class="kta-mem-warn">⚠️ ' + _escapeHtml(ls.error) + '</div>';
    } else {
      // Jauge : classes de la jauge « Mémoire » des sessions (refonteInterface.js), seuils propres à l'Inspecteur.
      const pct = Math.round(ls.ratio * 100);
      const txNiveau = ls.niveau === "plein" ? " kta-tx-err" : (ls.niveau === "presque" ? " kta-tx-warn" : "");
      html += '<div class="kta-memoire-conseil' + txNiveau + '" id="kta-mem-ls-chiffres">' +
                _t("ls.jauge", { occupe: _mo(ls.totalBytes), limite: _mo(ls.limite), pct: pct }) + '</div>';
      html += '<div class="kta-memoire-jauge" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
                Math.min(100, pct) + '" aria-label="' + _escapeHtml(_t("ls.jaugeAria")) + '">' +
              '<div class="kta-memoire-barre kta-memoire-' + ls.niveau + '" style="width:' + Math.min(100, pct) +
              '%"></div></div>';
      html += '<div class="kta-memoire-legende">' + _t("ls.mesure") + '</div>';
      html += '<div class="kta-memoire-legende" id="kta-mem-ls-aide">' + _t("ls.aide") + '</div>';
      const lignes = ls.keys.slice();
      if (ls.autres.count > 0) lignes.push({ autres: true, sizeBytes: ls.autres.sizeBytes });
      lignes.sort(function(a, b) { return b.sizeBytes - a.sizeBytes; });
      if (lignes.length === 0) {
        html += '<div class="kta-mem-dim">' + _t("ls.empty") + '</div>';
      } else {
        html += '<table class="kta-mem-table" id="kta-mem-ls-table">';
        html += '<thead><tr><th>' + _t("ls.col.key") + '</th><th class="kta-mem-num">' + _t("ls.col.size") +
                '</th></tr></thead><tbody>';
        lignes.forEach(function(k) {
          const part = ls.totalBytes > 0 ? (k.sizeBytes / ls.totalBytes * 100) : 0;
          html += '<tr' + (k.autres ? ' data-autres="1"' : '') + '>';
          html += k.autres ? '<td><span class="kta-mem-dim">' + _t("ls.autres", { count: ls.autres.count }) + '</span>'
                           : '<td><code>' + _escapeHtml(k.key) + '</code>';
          html += '<div class="kta-mem-bar-wrap"><div class="kta-mem-bar-fill" style="width:' + part.toFixed(1) +
                  '%"></div></div>';
          html += '</td>';
          html += '<td class="kta-mem-num" data-octets="' + k.sizeBytes + '">' + _escapeHtml(_mo(k.sizeBytes)) + '</td>';
          html += '</tr>';
        });
        html += '</tbody></table>';
      }
    }
    html += '</div>';

    html += '<div class="kta-mem-section">';
    const totalIdbEntries = idb.databases.reduce(function(acc, d) { return acc + (d.totalEntries || 0); }, 0);
    html += '<div class="kta-mem-section-titre">' + window.ktaIcone("database") + " " + _t("idb.titre") + ' <span class="kta-mem-total">' +
              _t("idb.count", { dbs: idb.databases.length, entries: totalIdbEntries }) +
            '</span></div>';
    if (idb.scanError) {
      html += '<div class="kta-mem-dim">ℹ️ ' + _escapeHtml(idb.scanError) + '</div>';
    }
    if (idb.databases.length === 0) {
      html += '<div class="kta-mem-dim">' + _t("idb.empty") + '</div>';
    }
    idb.databases.forEach(function(db) {
      html += '<div class="kta-mem-db">';
      html += '<div class="kta-mem-db-titre"><code>' + _escapeHtml(db.name) + '</code>';
      if (db.version != null) html += ' <span class="kta-mem-dim">v' + db.version + '</span>';
      html += '</div>';
      if (db.error) {
        html += '<div class="kta-mem-warn">⚠️ ' + _escapeHtml(db.error) + '</div>';
      } else {
        db.stores.forEach(function(s) {
          html += '<div class="kta-mem-store">';
          html += '<span class="kta-mem-store-name">└─ ' + _escapeHtml(s.name) + '</span>';
          if (s.missing) {
            html += '<span class="kta-mem-dim">' + _t("idb.store.missing") + '</span>';
          } else if (s.count < 0) {
            html += '<span class="kta-mem-warn">⚠️ ' + _escapeHtml(s.error || _t("idb.store.error")) + '</span>';
          } else {
            html += '<span class="kta-mem-num">' + _t("idb.store.entries", { count: s.count }) + '</span>';
          }
          html += '</div>';
        });
      }
      html += '</div>';
    });
    html += '</div>';

    html += '<div class="kta-mem-section">';
    html += '<div class="kta-mem-section-titre">' + window.ktaIcone("package") + " " + _t("cache.titre");
    if (cp.activeCache) {
      html += ' <span class="kta-mem-total">' + _t("cache.assets", { count: cp.activeCache.assetCount }) + '</span>';
    }
    html += '</div>';
    if (cp.error) {
      html += '<div class="kta-mem-warn">⚠️ ' + _escapeHtml(cp.error) + '</div>';
    } else if (cp.cacheNames.length === 0) {
      html += '<div class="kta-mem-dim">' + _t("cache.empty") + '</div>';
    } else {
      cp.cacheNames.forEach(function(n) {
        const isActive = cp.activeCache && cp.activeCache.name === n;
        html += '<div class="kta-mem-cache-row' + (isActive ? ' kta-mem-cache-active' : '') + '">';
        html += isActive ? '<span class="kta-mem-cache-star">★</span> ' : '<span class="kta-mem-cache-star kta-mem-dim">○</span> ';
        html += '<code>' + _escapeHtml(n) + '</code>';
        if (isActive) html += ' <span class="kta-mem-tag-dim">' + _t("cache.active") + '</span>';
        html += '</div>';
      });
      if (cp.activeCache && cp.activeCache.assetSample.length > 0) {
        html += '<div class="kta-mem-cache-sample">';
        html += '<div class="kta-mem-sample-titre">' + _t("cache.sample.titre") + '</div>';
        cp.activeCache.assetSample.forEach(function(u) {
          html += '<div class="kta-mem-asset">' + _escapeHtml(u) + '</div>';
        });
        if (cp.activeCache.assetCount > 12) {
          html += '<div class="kta-mem-dim">' + _t("cache.sample.more", { count: (cp.activeCache.assetCount - 12) }) + '</div>';
        }
        html += '</div>';
      }
    }
    html += '</div>';

    html += '<div class="kta-mem-section">';
    html += '<div class="kta-mem-section-titre">' + window.ktaIcone("chart-column") + " " + _t("storage.titre") + '</div>';
    if (se.error) {
      html += '<div class="kta-mem-warn">⚠️ ' + _escapeHtml(se.error) + '</div>';
    } else {
      html += '<div class="kta-mem-row"><span class="kta-mem-lbl">' + _t("storage.usage") + '</span><span class="kta-mem-val kta-mem-num"><strong>' + _formatBytes(se.usage) + '</strong></span></div>';
      html += '<div class="kta-mem-row"><span class="kta-mem-lbl">' + _t("storage.quota") + '</span><span class="kta-mem-val kta-mem-num">' + _formatBytes(se.quota) + '</span></div>';
      html += '<div class="kta-mem-row"><span class="kta-mem-lbl">' + _t("storage.used") + '</span><span class="kta-mem-val">';
      html += '<div class="kta-mem-quota-bar"><div class="kta-mem-quota-fill" style="width:' + (se.usagePct || 0).toFixed(2) + '%"></div></div>';
      html += '<span class="kta-mem-num">' + (se.usagePct != null ? se.usagePct.toFixed(2) + " %" : "—") + '</span>';
      html += '</span></div>';
      html += '<div class="kta-mem-dim" style="margin-top:6px;">' + _t("storage.hint") + '</div>';
    }
    html += '</div>';

    const orph = rep.orphelins || { plans: [], totalBytes: 0, error: null };
    html += '<div class="kta-mem-section">';
    html += '<div class="kta-mem-section-titre">' + window.ktaIcone("eraser") + " " + _t("orph.titre");
    if (orph.plans.length > 0) html += ' <span class="kta-mem-total">' + orph.plans.length + ' · ' + _formatBytes(orph.totalBytes) + '</span>';
    html += '</div>';
    if (orph.error) {
      html += '<div class="kta-mem-warn">⚠️ ' + _escapeHtml(orph.error) + '</div>';
    } else if (orph.plans.length === 0) {
      html += '<div class="kta-mem-dim">' + _t("orph.aucun") + '</div>';
    } else {
      html += '<div class="kta-mem-dim" style="margin-bottom:6px;">' + _t("orph.intro") + '</div>';
      orph.plans.forEach(function(e) {
        const parts = [];
        if (e.sessionBytes) parts.push(_t("orph.session", { taille: _formatBytes(e.sessionBytes) }));
        if (e.calib)        parts.push(_t("orph.calib"));
        if (e.vue)          parts.push(_t("orph.vue"));
        if (e.blobBytes)    parts.push(_t("orph.archive", { taille: _formatBytes(e.blobBytes) }));
        if (e.handle)       parts.push(_t("orph.handle"));
        if (e.photos)       parts.push(_t("orph.photos", { n: e.photos, taille: _formatBytes(e.photoBytes) }));
        if (e.backups)      parts.push(_t("orph.backups", { n: e.backups }));
        html += '<div class="kta-mem-row"><span class="kta-mem-lbl">' +
                _escapeHtml(e.nom || e.id) +
                (e.nom ? ' <span class="kta-mem-dim">(' + _escapeHtml(e.id) + ')</span>' : '') +
                '</span><span class="kta-mem-val">' + _escapeHtml(parts.join(" · ") || "—") + '</span></div>';
      });
      html += '<div style="margin-top:8px;">' +
              '<button type="button" class="kta-btn kta-btn-danger kta-btn-small" id="kta-mem-orph-clean">' + window.ktaIcone("eraser") + ' ' + _t("orph.btnClean") + '</button>' +
              '</div>';
      html += '<div class="kta-mem-dim" style="margin-top:6px;">' + _t("orph.note") + '</div>';
    }
    html += '</div>';

    const cr = rep.crashReports || { reports: [], error: null };
    html += '<div class="kta-mem-section">';
    html += '<div class="kta-mem-section-titre">' + window.ktaIcone("copy") + " " + _t("crash.titre");
    if (cr.reports.length > 0) {
      html += ' <span class="kta-mem-total">' + cr.reports.length + ' / 5</span>';
    }
    html += '</div>';
    if (cr.error) {
      html += '<div class="kta-mem-warn">⚠️ ' + _escapeHtml(cr.error) + '</div>';
    } else if (cr.reports.length === 0) {
      html += '<div class="kta-mem-dim">' + _t("crash.empty") + '</div>';
    } else {
      cr.reports.forEach(function(entry) {
        const planTxt = entry.killInfo && entry.killInfo.planId ? entry.killInfo.planId : _t("crash.noPlan");
        const dateTxt = new Date(entry.timestamp).toLocaleString(_locale());
        const ageSec = entry.killInfo && entry.killInfo.ageSec;
        const logsCount = (entry.logs || []).length;
        html += '<div class="kta-mem-crash-row" data-crash-id="' + entry.id + '">';
        html += '<div class="kta-mem-crash-head">';
        html += '<span class="kta-mem-crash-icon">' + window.ktaIcone("bug") + '</span>';
        html += '<span class="kta-mem-crash-date">' + _escapeHtml(dateTxt) + '</span>';
        if (entry.appVersion) html += ' <span class="kta-mem-tag-dim">' + _escapeHtml(entry.appVersion) + '</span>';
        html += '</div>';
        html += '<div class="kta-mem-crash-meta">';
        html += window.ktaIcone("map") + ' ' + _escapeHtml(planTxt);
        if (ageSec != null) html += ' &middot; ' + _t("crash.meta.age", { sec: ageSec });
        html += ' &middot; ' + _t("crash.meta.logs", { count: logsCount });
        if (entry.sessionSnapMeta) html += ' &middot; ' + _t("crash.meta.snap");
        html += '</div>';
        html += '<div class="kta-mem-crash-actions">';
        html += '<button type="button" class="kta-btn kta-btn-ghost kta-mem-crash-view" data-crash-id="' + entry.id + '">' + window.ktaIcone("copy") + " " + _t("crash.btn.view") + '</button>';
        html += '<button type="button" class="kta-btn kta-btn-ghost kta-mem-crash-copy" data-crash-id="' + entry.id + '">' + window.ktaIcone("copy") + " " + _t("crash.btn.copy") + '</button>';
        html += '<button type="button" class="kta-btn kta-btn-ghost kta-mem-crash-del"  data-crash-id="' + entry.id + '" title="' + _t("crash.btn.del") + '">' + window.ktaIcone("trash-2") + '</button>';
        html += '</div>';
        html += '</div>';
      });
      html += '<div style="margin-top:10px; text-align:right;">';
      html += '<button type="button" class="kta-btn kta-btn-ghost" id="kta-mem-crash-clear-all" style="font-size:11px;">' + window.ktaIcone("trash-2") + " " + _t("crash.btn.clearAll") + '</button>';
      html += '</div>';
    }
    html += '</div>';

    return html;
  }

  // ── Handlers des crashs ──
  // Délégation (_lc.delegate) sur #kta-mem-corps, jamais remplacé (seul son innerHTML l'est) : un listener par
  // type d'événement, pas ~30 listeners ré-attachés à chaque rafraîchissement.
  let _crashHandlersBound = false;
  function _bindCrashHandlers() {
    if (_crashHandlersBound || !_lc) return;
    const corps = document.getElementById("kta-mem-corps");
    if (!corps) return;
    _crashHandlersBound = true;
    // Nettoyage des orphelins : toujours confirmé (c'est l'utilisateur qui tranche).
    _lc.delegate(corps, "click", "#kta-mem-orph-clean", async function() {
      const btn = this;
      const rep = _lastReport;
      const plans = (rep && rep.orphelins && rep.orphelins.plans) || [];
      if (!plans.length) return;
      const msg = _t("orph.confirm", { n: plans.length, taille: _formatBytes(rep.orphelins.totalBytes) });
      const ok = await window.ktaConfirm(msg, { okLabel: _t("orph.btnClean") });
      if (!ok) return;
      btn.disabled = true; btn.innerHTML = window.ktaIcone("loader-circle");
      for (const e of plans) {
        try { await _purgerOrphelin(e.id); } catch(err) { console.warn("[MemInspector] purge orphelin " + e.id + " :", err); }
      }
      _refreshAndRender();
    });
    _lc.delegate(corps, "click", ".kta-mem-crash-view", function() {
      const id = parseInt(this.dataset.crashId, 10);
      _afficherCrashDetail(id);
    });
    _lc.delegate(corps, "click", ".kta-mem-crash-copy", function() {
      const id = parseInt(this.dataset.crashId, 10);
      _copierCrashReport(id, this);
    });
    _lc.delegate(corps, "click", ".kta-mem-crash-del", async function() {
      const id = parseInt(this.dataset.crashId, 10);
      if (!(await window.ktaConfirm(_t("crash.confirm.del")))) return;
      if (window.CrashReports && typeof window.CrashReports.remove === "function") {
        window.CrashReports.remove(id).then(_refreshAndRender);
      }
    });
    _lc.delegate(corps, "click", "#kta-mem-crash-clear-all", async function() {
      if (!(await window.ktaConfirm(_t("crash.confirm.clearAll")))) return;
      if (window.CrashReports && typeof window.CrashReports.clearAll === "function") {
        window.CrashReports.clearAll().then(_refreshAndRender);
      }
    });
    _lc.onClose(function() { _crashHandlersBound = false; });
  }

  function _afficherCrashDetail(id) {
    if (!_lastReport || !_lastReport.crashReports) return;
    const entry = (_lastReport.crashReports.reports || []).find(function(e) { return e.id === id; });
    if (!entry) return;
    if (!window.CrashReports || typeof window.CrashReports.formatReportText !== "function") return;
    const txt = window.CrashReports.formatReportText(entry);
    const overlay = document.createElement("div");
    overlay.className = "kta-readme-modal-overlay";
    overlay.style.zIndex = "100100"; // au-dessus de la modale MemInspector
    overlay.innerHTML =
      '<div class="kta-readme-modal-boite" style="max-width:760px; height:auto; max-height:88vh;">' +
        '<div class="kta-readme-modal-header">' +
          '<span class="kta-readme-modal-titre">' + window.ktaIcone("copy") + " " + _t("crash.detail.titre", { id: id }) + '</span>' +
          '<button type="button" class="kta-panneau-close kta-mem-crash-detail-close" aria-label="' + _t("close") + '">✕</button>' +
        '</div>' +
        '<div class="kta-readme-modal-corps">' +
          '<pre class="kta-mem-crash-detail-pre">' + _escapeHtml(txt) + '</pre>' +
        '</div>' +
      '</div>';
    document.documentElement.appendChild(overlay);
    // Cycle de vie propre à la sous-modale (au-dessus de la principale).
    const subLc = window.ModalLifecycle.attach(overlay, { label: "MemCrashDetail" });
    const close = function() {
      subLc.close();
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    };
    subLc.on(overlay.querySelector(".kta-mem-crash-detail-close"), "click", close);
    subLc.bindBackdropClick(close);
    subLc.bindEscape(close);
  }

  function _copierCrashReport(id, btn) {
    if (!_lastReport || !_lastReport.crashReports) return;
    const entry = (_lastReport.crashReports.reports || []).find(function(e) { return e.id === id; });
    if (!entry) return;
    if (!window.CrashReports || typeof window.CrashReports.formatReportText !== "function") return;
    const txt = window.CrashReports.formatReportText(entry);
    _copyToClipboard(txt).then(function() {
      if (!btn || !_lc || !_lc.alive) return;
      const orig = btn.textContent;
      btn.textContent = _t("btn.copied");
      // Timer suivi : annulé si la modale ferme avant 1,8 s.
      _lc.setTimeout(function() {
        if (btn.isConnected) btn.textContent = orig;
      }, 1800);
    }).catch(function(e) {
      window.ktaAlerte(_t("copy.fail", { detail: (e.message || e) }), { type: "erreur", zIndex: 100150 });
    });
  }

  let _lastReport = null;

  async function _refreshAndRender() {
    const corps = document.getElementById("kta-mem-corps");
    if (!corps) return;
    corps.innerHTML = '<div class="kta-mem-loading">' + _t("loading") + '</div>';
    try {
      // _lc.guard : ModalClosedError si la modale ferme pendant collecter() (200-800 ms) ; ignorée plus bas.
      const report = await (_lc ? _lc.guard(collecter()) : collecter());
      _lastReport = report;
      corps.innerHTML = _renderReport(_lastReport);
      // Handlers des boutons de crash, re-posés à chaque rendu.
      _bindCrashHandlers();
    } catch(e) {
      if (e && e.name === "ModalClosedError") return;
      if (!corps.isConnected) return;
      corps.innerHTML = '<div class="kta-mem-warn">' + _t("collect.error", { detail: _escapeHtml(e.message || e) }) + '</div>';
    }
  }

  async function ouvrir() {
    fermer();
    const overlay = document.createElement("div");
    overlay.id        = MODAL_ID;
    overlay.className = "kta-readme-modal-overlay";
    overlay.innerHTML = _buildModalHtml();
    document.documentElement.appendChild(overlay);

    // ModalLifecycle : listeners et timers nettoyés au close().
    _lc = window.ModalLifecycle.attach(overlay, {
      label: "MemInspector",
      onClose: function() {
        // Libère le dernier rapport (stacks de crash, tailles de photos), sinon gardé jusqu'à la réouverture.
        _lastReport = null;
      }
    });

    _lc.on(document.getElementById("kta-mem-close"), "click", fermer);
    _lc.bindBackdropClick(fermer);
    _lc.bindEscape(fermer);

    _lc.on(document.getElementById("kta-mem-refresh"), "click", _refreshAndRender);
    _lc.on(document.getElementById("kta-mem-copy"), "click", function() {
      if (!_lastReport) return;
      const txt = getReportText(_lastReport);
      _copyToClipboard(txt).then(function() {
        const btn = document.getElementById("kta-mem-copy");
        if (!btn || !_lc || !_lc.alive) return;
        // innerHTML : l'icône SVG du bouton revient avec son libellé.
        const orig = btn.innerHTML;
        btn.textContent = _t("btn.copied");
        // Timer suivi : pas d'écriture dans un bouton détaché.
        _lc.setTimeout(function() {
          if (btn.isConnected) btn.innerHTML = orig;
        }, 1800);
      }).catch(function(e) {
        window.ktaAlerte(_t("copy.fail", { detail: (e.message || e) }), { type: "erreur" });
      });
    });

    await _refreshAndRender();
  }

  function fermer() {
    if (_lc) { _lc.close(); _lc = null; }
    const ex = document.getElementById(MODAL_ID);
    if (ex && ex.parentNode) ex.parentNode.removeChild(ex);
  }

  // utils.js : navigator.clipboard puis repli execCommand (HTTP local) ; forme Promise attendue par les appelants.
  function _copyToClipboard(text) {
    if (typeof window.ktaCopierTexte !== "function") {
      return Promise.reject(new Error("ktaCopierTexte indisponible"));
    }
    return window.ktaCopierTexte(text).then(function(ok) {
      if (!ok) throw new Error("clipboard + execCommand KO");
    });
  }

  // ── Export ──
  window.MemInspector = {
    ouvrir:        ouvrir,
    fermer:        fermer,
    collecter:     collecter,
    formatBytes:   _formatBytes,
    getReportText: getReportText
  };
})();
