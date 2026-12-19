/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// =========================
// DEBUG.JS — Capture des logs + modale plein écran (⚙️ → Afficher les logs : Copier, Exporter (.txt))
// =========================

(function() {

  let _logBuffer = [];

  // Logs de la session précédente (survivent à un crash).
  try {
    const prev = localStorage.getItem("kta_debug_logs");
    if (prev) _logBuffer = JSON.parse(prev);
  } catch(e) {}

  // ── Capture des logs ──────────
  function _format(args) {
    const now = new Date();
    const ts  = now.getHours().toString().padStart(2,"0") + ":" +
                now.getMinutes().toString().padStart(2,"0") + ":" +
                now.getSeconds().toString().padStart(2,"0") + "." +
                now.getMilliseconds().toString().padStart(3,"0");
    const msg = Array.from(args).map(function(a) {
      if (a === null || a === undefined) return String(a);
      if (typeof a === "object") { try { return JSON.stringify(a); } catch(e) { return String(a); } }
      return String(a);
    }).join(" ");
    return ts + " " + msg;
  }

  function _save(type, args) {
    const entry = "[" + type.toUpperCase() + "] " + _format(args);
    _logBuffer.push(entry);
    if (_logBuffer.length > 300) _logBuffer.shift();
    try { localStorage.setItem("kta_debug_logs", JSON.stringify(_logBuffer)); } catch(e) {}
    _refreshModal();
  }

  const _origLog   = console.log.bind(console);
  const _origInfo  = console.info ? console.info.bind(console) : _origLog;
  const _origWarn  = console.warn.bind(console);
  const _origError = console.error.bind(console);

  // Filtrage à deux niveaux : log/info derrière debugMode, dans la console ET dans le buffer (modale Logs) ;
  // warn/error toujours visibles et toujours bufferisés (diagnostic post-mortem).
  // 🩸 Le buffer est filtré lui aussi : tracking.js (60 logs/s en suivi actif) chasserait les warn/error utiles hors
  // du buffer (300 entrées) et remplirait le localStorage.
  // APP_CONFIG n'existe pas encore au tout début du démarrage : défaut silencieux.
  function _isDebug() {
    return !!(window.APP_CONFIG && window.APP_CONFIG.debugMode);
  }

  console.log = function() {
    if (_isDebug()) {
      _origLog.apply(console, arguments);
      _save("log", arguments);
    }
  };
  console.info = function() {
    if (_isDebug()) {
      _origInfo.apply(console, arguments);
      _save("info", arguments);
    }
  };
  console.warn = function() {
    _origWarn.apply(console, arguments);
    _save("warn", arguments);
  };
  console.error = function() {
    _origError.apply(console, arguments);
    _save("error", arguments);
  };

  window.addEventListener("error", function(e) {
    _save("error", ["[UNCAUGHT] " + e.message + " — " + (e.filename||"") + ":" + (e.lineno||"")]);
  });
  window.addEventListener("unhandledrejection", function(e) {
    _save("error", ["[PROMISE] " + (e.reason?.message || e.reason || "rejection")]);
  });

  // ── Relevé des blocages (Logs détaillés seulement) ──────────
  // Pour une page qui se fige sur un appareil (plus aucun toucher, clic ni touche) sans qu'on la reproduise : une ligne
  // par seconde dans localStorage. Retard du minuteur (fil principal occupé), image peinte ou non (un
  // requestAnimationFrame demandé à la seconde précédente et jamais servi alors que le minuteur tourne = la page ne se
  // peint plus), gestes reçus et ce qu'ils ont touché, élément au centre de l'écran quand il change, zoom de la page,
  // taille de la fenêtre, nœuds, images et canvas. Un fil bloqué n'écrit plus : la dernière ligne date le blocage.
  // Écriture synchrone à chaque seconde : ce qui précède un blocage survit au rechargement. Au chargement suivant, le
  // relevé passe dans les sessions précédentes (3 gardées), jointes à l'export du journal (_contenuExport).
  // ⚠️ Éteint sans Logs détaillés : ni minuterie ni écouteur. Allumé au chargement d'après app_user_prefs (APP_CONFIG
  // n'existe pas encore), puis suivi par config.js > setDebugMode → KtaReleveGel.suivre.
  // 🔒 Une cible est décrite par sa balise, son id et ses classes de l'app, jamais par un texte ni par un identifiant
  // de plan (il contient le nom du plan) : _rgDecrire écarte tout id ou classe qui porte un « _ ».
  const RG_CLE = "kta_releve_gel";
  const RG_CLE_PREC = "kta_releve_gel_prec";
  const RG_LIGNES = 300;
  const RG_SESSIONS = 3;
  let _rg = null;

  function _rgHeure(d) {
    return _rgDeux(d.getHours()) + ":" + _rgDeux(d.getMinutes()) + ":" + _rgDeux(d.getSeconds());
  }
  function _rgDeux(n) { return String(n).padStart(2, "0"); }

  function _rgLirePrec() {
    try {
      const l = JSON.parse(localStorage.getItem(RG_CLE_PREC) || "[]");
      return Array.isArray(l) ? l : [];
    } catch (e) { return []; }
  }

  // Le relevé de la page précédente rejoint les sessions précédentes, allumé ou non : le blocage d'avant le
  // rechargement est justement celui qu'on veut lire.
  (function _rgArchiver() {
    try {
      const brut = localStorage.getItem(RG_CLE);
      if (!brut) return;
      const s = JSON.parse(brut);
      localStorage.removeItem(RG_CLE);
      if (!s || !Array.isArray(s.lignes) || !s.lignes.length) return;
      s.fin = "rechargée à " + _rgHeure(new Date());
      const prec = _rgLirePrec();
      prec.unshift(s);
      localStorage.setItem(RG_CLE_PREC, JSON.stringify(prec.slice(0, RG_SESSIONS)));
    } catch (e) {}
  })();

  function _rgDecrire(el) {
    if (el === window) return "window";
    if (el === document) return "document";
    if (!el || !el.tagName) return "?";
    const bout = function (x) {
      let s = x.tagName.toLowerCase();
      if (x.id && /^[A-Za-z][A-Za-z0-9-]{0,40}$/.test(x.id)) s += "#" + x.id;
      const cls = (typeof x.className === "string" ? x.className : "").split(/\s+/).filter(function (c) {
        return /^(kta|leaflet)-[a-z0-9-]{1,40}$/.test(c);
      }).slice(0, 3);
      if (cls.length) s += "." + cls.join(".");
      return s;
    };
    let s = bout(el);
    if (!el.id && el.parentElement) {
      const parent = el.parentElement.closest("[id]");
      if (parent && /^[A-Za-z][A-Za-z0-9-]{0,40}$/.test(parent.id)) s += " < #" + parent.id;
    }
    return s;
  }

  function _rgEcrire() {
    try { localStorage.setItem(RG_CLE, JSON.stringify({ debut: _rg.debut, lignes: _rg.lignes })); } catch (e) {}
  }
  function _rgAjouter(ligne) {
    _rg.lignes.push(ligne);
    if (_rg.lignes.length > RG_LIGNES) _rg.lignes.splice(0, _rg.lignes.length - RG_LIGNES);
    _rgEcrire();
  }

  function _rgGeste(e) {
    if (!_rg) return;
    const k = e.type === "touchstart" ? "t" : e.type === "pointerdown" ? "p" : e.type === "mousedown" ? "m" :
              e.type === "click" ? "c" : e.type === "keydown" ? "k" : "w";
    _rg.gestes[k] = (_rg.gestes[k] || 0) + 1;
    if (k !== "w" && k !== "m") _rg.cible = _rgDecrire(e.target);
  }
  function _rgEvenement(e) {
    if (!_rg) return;
    const quoi = e.type === "visibilitychange" ? "page " + document.visibilityState : e.type;
    _rgAjouter(_rgHeure(new Date()) + " — " + quoi);
  }

  function _rgTic() {
    const g = _rg;
    const maintenant = performance.now();
    const retard = Math.max(0, Math.round(maintenant - g.dernierTic - 1000));
    g.dernierTic = maintenant;
    const parts = [_rgHeure(new Date()), "retard " + retard];
    if (document.visibilityState === "visible") {
      parts.push(g.imageDemandee !== null ? "peinte non" : "peinte " + g.latenceImage);
    } else parts.push("cachée");
    const cles = Object.keys(g.gestes);
    if (cles.length) {
      parts.push("gestes " + cles.map(function (c) { return c + g.gestes[c]; }).join(" ") + (g.cible ? " → " + g.cible : ""));
    }
    g.gestes = {}; g.cible = null;
    try {
      const centre = _rgDecrire(document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2));
      if (centre !== g.centre) { parts.push("centre " + centre); g.centre = centre; }
    } catch (e) {}
    const vv = window.visualViewport;
    if (vv && Math.abs(vv.scale - 1) > 0.01) parts.push("zoom page " + vv.scale.toFixed(2));
    const taille = window.innerWidth + "x" + window.innerHeight;
    if (taille !== g.taille) { parts.push("fenêtre " + taille); g.taille = taille; }
    if (++g.n % 10 === 1) {
      parts.push("nœuds " + document.getElementsByTagName("*").length + " img " + document.images.length +
                 " canvas " + document.getElementsByTagName("canvas").length);
      if (performance.memory) parts.push("tas " + Math.round(performance.memory.usedJSHeapSize / 1048576) + " Mo");
    }
    _rgAjouter(parts.join(" · "));
    if (g.imageDemandee === null && document.visibilityState === "visible") {
      const t0 = performance.now();
      g.imageDemandee = requestAnimationFrame(function () {
        g.imageDemandee = null;
        g.latenceImage = Math.round(performance.now() - t0);
      });
    }
  }

  const _RG_GESTES = ["touchstart", "pointerdown", "mousedown", "click", "keydown", "wheel"];
  const _RG_PAGE = ["pagehide", "pageshow", "visibilitychange"];

  function _rgDemarrer() {
    if (_rg) return;
    const d = new Date();
    _rg = { debut: d.toISOString() + " " + ((window.__MKM__ && window.__MKM__.build) || "?"), lignes: [],
            gestes: {}, cible: null, centre: null, taille: null, n: 0, dernierTic: performance.now(),
            imageDemandee: null, latenceImage: 0, minuteur: null };
    _RG_GESTES.forEach(function (t) { window.addEventListener(t, _rgGeste, { capture: true, passive: true }); });
    _RG_PAGE.forEach(function (t) { window.addEventListener(t, _rgEvenement, { capture: true, passive: true }); });
    _rgAjouter(_rgHeure(d) + " — début du relevé");
    _rg.minuteur = setInterval(_rgTic, 1000);
  }

  function _rgArreter() {
    if (!_rg) return;
    clearInterval(_rg.minuteur);
    if (_rg.imageDemandee !== null) cancelAnimationFrame(_rg.imageDemandee);
    _RG_GESTES.forEach(function (t) { window.removeEventListener(t, _rgGeste, { capture: true }); });
    _RG_PAGE.forEach(function (t) { window.removeEventListener(t, _rgEvenement, { capture: true }); });
    _rgAjouter(_rgHeure(new Date()) + " — fin du relevé (Logs détaillés coupés)");
    _rg = null;
  }

  function _rgTexte() {
    const bloc = function (titre, s) {
      return ["", "======== " + titre + " (début " + (s.debut || "?") + (s.fin ? ", " + s.fin : "") + ")"]
        .concat(s.lignes || []);
    };
    let out = ["", "Relevé des blocages : une ligne par seconde (retard du minuteur en ms ; peinte = délai de la " +
               "dernière image, « non » si elle n'est jamais venue ; gestes t toucher p pointeur m souris c clic " +
               "k touche w molette → cible)."];
    _rgLirePrec().forEach(function (s, i) { out = out.concat(bloc("Session précédente " + (i + 1), s)); });
    if (_rg) out = out.concat(bloc("Session en cours", { debut: _rg.debut, lignes: _rg.lignes }));
    return out.length > 2 ? out : [];
  }

  window.KtaReleveGel = {
    suivre: function (actif) { if (actif) _rgDemarrer(); else _rgArreter(); },
    actif: function () { return !!_rg; },
    texte: function () { return _rgTexte().join("\n"); }
  };

  try {
    if (JSON.parse(localStorage.getItem("app_user_prefs") || "{}").debugMode === true) _rgDemarrer();
  } catch (e) {}

  // ── Modale plein écran ──────────
  function _refreshModal() {
    const zone = document.getElementById("kta-debug-logzone");
    if (!zone) return;
    // Classes CSS plutôt que couleurs inline, pour le thème clair (css/style.css > `.kta-debug-log-line`).
    zone.innerHTML = _logBuffer.map(function(entry) {
      let cls = "kta-debug-log-line";
      if (entry.includes("[ERROR]") || entry.includes("[UNCAUGHT]") || entry.includes("[PROMISE]")) cls += " kta-debug-log-error";
      else if (entry.includes("[WARN]")) cls += " kta-debug-log-warn";
      else if (entry.includes("CRASH"))  cls += " kta-debug-log-crash";
      return '<div class="' + cls + '">' +
             window.ktaEsc(entry) + '</div>';
    }).join("");
    zone.scrollTop = zone.scrollHeight;
  }

  // ── Export du journal en .txt ──────────
  function _deuxChiffres(n) { return String(n).padStart(2, "0"); }

  // 🔒 Le plan ouvert est désigné par sa provenance et une empreinte de son identifiant, jamais par
  // l'identifiant lui-même : planRegistry.js > genLocalId / genServerId le fabriquent à partir du nom ou du
  // chemin du plan. L'empreinte (FNV-1a 32 bits) suffit à dire « même plan / autre plan » entre deux journaux.
  function _planOuvert() {
    const id = window._currentLoadedPlanId;
    if (!id) return "aucun";
    const s = String(id);
    let h = 0x811c9dc5;
    for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
    const m = /^([a-z]+)_/.exec(s);
    return (m ? m[1] : "plan") + " #" + h.toString(16).padStart(8, "0");
  }

  function _contenuExport(d) {
    const build = (window.__MKM__ && window.__MKM__.build) || "?";
    let ua = "?";
    try { ua = navigator.userAgent || "?"; } catch (e) {}
    return [
      "MyKTAMap - journal du Mode Développeur",
      "Version : " + build,
      "Date : " + d.toISOString() + " (fuseau " + (-d.getTimezoneOffset() / 60) + " h)",
      "Navigateur : " + ua,
      "Plan ouvert : " + _planOuvert(),
      "Lignes : " + _logBuffer.length,
      "----------------------------------------"
    ].concat(_logBuffer, _rgTexte()).join("\n") + "\n";
  }

  // ⚠️ Appelé dans le geste (clic) : navigator.share et window.open exigent une activation utilisateur, un
  // .then() avant eux la perdrait sur iOS.
  // Ordre : iPhone/iPad → feuille de partage avec le fichier (Enregistrer dans Fichiers, Mail…), le lien
  // `download` d'un Blob étant capricieux dans la PWA posée sur l'écran d'accueil ; ailleurs, lien `download`
  // comme les autres exports de l'app ; navigateur sans attribut `download` → le texte dans un nouvel onglet.
  function _exporterJournal() {
    const d = new Date();
    const nom = "myktamap-journal-" + d.getFullYear() + _deuxChiffres(d.getMonth() + 1) + _deuxChiffres(d.getDate()) +
                "-" + _deuxChiffres(d.getHours()) + _deuxChiffres(d.getMinutes()) + ".txt";
    const texte = _contenuExport(d);
    const blob = new Blob([texte], { type: "text/plain;charset=utf-8" });
    const toastOk = function() {
      if (window.OOMGuard && window.OOMGuard.showToast) {
        window.OOMGuard.showToast(window.I18n.t("debug.logsExported", { name: nom }), "success");
      }
    };

    let fichier = null;
    try { fichier = new File([blob], nom, { type: "text/plain" }); } catch (e) { fichier = null; }
    const ios = typeof window.ktaEstIos === "function" && window.ktaEstIos();
    let partageable = false;
    try {
      partageable = ios && !!fichier && typeof navigator.share === "function" &&
                    typeof navigator.canShare === "function" && navigator.canShare({ files: [fichier] });
    } catch (e) { partageable = false; }
    if (partageable) {
      navigator.share({ files: [fichier], title: nom }).then(toastOk).catch(function(err) {
        if (err && err.name === "AbortError") return;   // feuille fermée par l'utilisateur
        console.warn("[Debug] partage du journal impossible, téléchargement :", err);
        _telecharger(blob, nom, toastOk);
      });
      return;
    }
    _telecharger(blob, nom, toastOk);
  }

  function _telecharger(blob, nom, toastOk) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    if ("download" in a) {
      a.href = url; a.download = nom; a.style.display = "none";
      document.body.appendChild(a); a.click(); a.remove();
      toastOk();
    } else {
      window.open(url, "_blank", "noopener");
    }
    // Délai large : l'onglet ouvert lit encore l'URL après le retour de window.open.
    setTimeout(function() { URL.revokeObjectURL(url); }, 60000);
  }

  window.afficherLogsDebug = function() {
    // Ferme la modale de configuration si ouverte.
    const cfg = document.getElementById("kta-cfg-modal");
    if (cfg) cfg.remove();

    const existing = document.getElementById("kta-debug-modal");
    if (existing) { existing.remove(); return; }

    const modal = document.createElement("div");
    modal.id = "kta-debug-modal";
    modal.className = "kta-readme-modal-overlay";
    modal.innerHTML = `
      <div class="kta-readme-modal-boite" style="max-width:680px;">
        <div class="kta-readme-modal-header">
          <span class="kta-readme-modal-titre">${window.ktaIcone("bug") + " " + window.I18n.t("debug.title")}</span>
          <div style="display:flex;gap:8px;align-items:center;">
            <button class="kta-btn kta-btn-ghost" id="kta-debug-vider" style="font-size:11px;padding:4px 10px;">${window.I18n.t("debug.btnClear")}</button>
            <button class="kta-btn kta-btn-primary" id="kta-debug-copier" style="font-size:11px;padding:4px 10px;">${window.ktaIcone("copy") + " " + window.I18n.t("debug.btnCopy")}</button>
            <button class="kta-btn kta-btn-primary" id="kta-debug-exporter" style="font-size:11px;padding:4px 10px;"
              title="${window.ktaEsc(window.I18n.t("debug.btnExportTitle"))}">${window.ktaIcone("file-text") + " " + window.I18n.t("debug.btnExport")}</button>
            <button class="kta-panneau-close" id="kta-debug-fermer">✕</button>
          </div>
        </div>
        <div class="kta-readme-modal-corps" style="padding:0;">
          <div id="kta-debug-logzone" style="
            font-family:KTA Emoji, 'Courier New',monospace;
            font-size:11px;
            padding:10px 14px;
            height:100%;
            overflow-y:auto;
            background:#0d1117;
          "></div>
        </div>
      </div>
    `;

    document.documentElement.appendChild(modal);
    _refreshModal();

    document.getElementById("kta-debug-fermer").addEventListener("click", function() { modal.remove(); });
    modal.addEventListener("click", function(e) { if (e.target === modal) modal.remove(); });

    document.getElementById("kta-debug-vider").addEventListener("click", function() {
      _logBuffer = [];
      try { localStorage.removeItem("kta_debug_logs"); localStorage.removeItem(RG_CLE_PREC); } catch(e) {}
      if (_rg) { _rg.lignes = []; _rgEcrire(); }
      _refreshModal();
    });

    document.getElementById("kta-debug-copier").addEventListener("click", function() {
      const text = _logBuffer.join("\n");
      // Copie réussie : toast « info » (masqué en Essentielles, voulu).
      const _toastCopie = function() {
        if (window.OOMGuard && window.OOMGuard.showToast) {
          window.OOMGuard.showToast(window.I18n.t("debug.logsCopied"), "info");
        }
      };
      // Helper commun (utils.js) : presse-papier puis execCommand ; double échec → début du journal affiché pour
      // une copie à la main.
      const _copieManuelle = function() {
        window.ktaAlerte(window.I18n.t("debug.copyManual", { text: text.slice(0,200) }));
      };
      if (typeof window.ktaCopierTexte !== "function") { _copieManuelle(); return; }
      window.ktaCopierTexte(text).then(function(ok) { if (ok) _toastCopie(); else _copieManuelle(); });
    });

    document.getElementById("kta-debug-exporter").addEventListener("click", _exporterJournal);
  };

})();
