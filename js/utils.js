/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */
// =====================================================================
// utils.js — boîte à outils partagée du moteur (globales, pas de module).
// =====================================================================
// Expose : convertCoord, icônes de point (choisirIcone, getIconUrlForPoint), formats (formatDistance,
// formatSurface, polygonArea[M2], GPS parse/format), fenêtres chartées (window.ktaConfirm, window.ktaAlerte),
// cohérence échelle ↔ géoréf, popups de note (attacherNotePopup) et de point (buildPointPopupHtml), sélecteur
// de niveau d'un objet de session (ktaNiveauxProposes, ktaOptionsNiveauHtml, ktaSignalerNiveauObjet),
// picker « Où es-tu ? », carte 2D au premier plan (ktaCarteAuPremierPlan), transparence des tuiles (ktaTileExt,
// ktaDetecterAlpha), rendu des data layers
// (ajouterPointsDepuisJSON) et garde des modes clic-carte (_modeClicCarteActif).
// Dépend de : APP_CONFIG / PLAN_CONFIG, Leaflet (window.map), window.I18n, window.ktaEsc (langManager.js).
// 🩸 Coordonnées : TOUJOURS convertCoord(x, y) = [imageHeight - y, x] ; l'inverse est (lat, lng) → (lng, h - lat).
// 🩸 « Un plan est-il affiché ? » = ktaPlanAffiche() : PLAN_CONFIG n'est pas remis à null au retour HOME.
// 🔒 ktaConfirm et ktaAlerte échappent leurs textes ; seul ktaConfirm({ html: true }) insère du balisage, ses données
// échappées par l'appelant (check-xss.js §6).
// 🔒 Popups de point : aucune donnée dans un gestionnaire inline, actions par data-kta-act (CSP, XSS).
// 🩸 Un calque rendu dans un groupe (layerEditor, sous-groupe d'un calque) se retire par ktaRetirerCalque, jamais par
//    calque.remove() : check-calques-groupe.js.
// Garde-fous : scripts/check-popups-natives.js, check-xss.js, check-uid.js · Doc : docs/architecture/ui.md.

function convertCoord(x, y) {
  return [APP_CONFIG.imageHeight - y, x];
}

// 🩸 calque.remove() = map.removeLayer : le calque quitte la CARTE mais reste dans son GROUPE (`_layers`). Chaque rendu
// de session y laissait une copie entière de ses objets (LatLng, fiche, objet de session) : des dizaines de Mo par
// modification sur un gros plan, jusqu'au plantage de l'onglet ; et décocher puis recocher le groupe dans ≡ remettait
// tous ces calques morts sur la carte. Retrait par le groupe qui le tient (layerEditor par défaut), sinon de la carte.
// ⚠️ contrat : sans effet sur null ou un calque déjà retiré ; ne lève jamais.
window.ktaRetirerCalque = function(calque, groupe) {
  if (!calque) return;
  const g = groupe || window.layerEditor;
  try {
    if (g && typeof g.hasLayer === "function" && g.hasLayer(calque)) g.removeLayer(calque);
    else calque.remove();
  } catch (e) { /* carte détruite entre-temps */ }
};

function choisirIcone(p) {
  // tags du point d'abord, puis replis successifs
  if (p.tags && p.tags.length && window._iconMap) {
    for (const tag of p.tags) {
      if (window._iconMap[tag]) return window._iconMap[tag];
    }
  }

  if (window._iconMap && window._iconMap.default) return window._iconMap.default;

  if (window.iconeDefault) return window.iconeDefault;

  console.warn("[choisirIcone] Aucune icône disponible — pin Leaflet natif");
  return new L.Icon.Default();
}

// URL de l'icône d'un point : PLAN_CONFIG.icons[tag] → _iconMap[tag] (built-in, map.js > TAGS_BUILTIN) →
// icons.default → _iconMap.default → null (l'appelant se replie). Pour qui veut une URL, pas un L.icon.
function getIconUrlForPoint(point) {
  const planIcons = (window.PLAN_CONFIG && window.PLAN_CONFIG.icons) || {};
  const map       = window._iconMap || {};

  function urlFromMapEntry(entry) {
    if (!entry) return null;
    // ⚠️ scaledMarkers actif : _iconMap[tag] est un L.divIcon sans options.iconUrl ; l'URL vit dans
    // _kta_iconUrl (map.js > creerIcones > _mkIcon).
    if (entry._kta_iconUrl) return entry._kta_iconUrl;
    if (entry.options && entry.options.iconUrl) return entry.options.iconUrl;
    return null;
  }

  if (point && Array.isArray(point.tags)) {
    for (const tag of point.tags) {
      if (planIcons[tag]) return planIcons[tag];
      const u = urlFromMapEntry(map[tag]);
      if (u) return u;
    }
  }

  if (planIcons.default) return planIcons.default;
  return urlFromMapEntry(map.default);
}
window.getIconUrlForPoint = getIconUrlForPoint;

// ── Double-clic sur un marker → zoom ──────────
// 🩸 Pas d'event Leaflet `dblclick` : le `click` de bindPopup le mange, et le tactile ne synthétise que des
// `click`. Détection manuelle : 2 clics sur le même marker en < 400 ms → closePopup + flyTo (zoom +2,
// borné au maxZoom). Horodatage par marker (closure). À appeler après bindPopup/addTo.
function attachMarkerDblClickZoom(marker) {
  if (!marker || typeof marker.on !== "function") return;

  let _lastClickTime = 0;
  const DBL_DELAY_MS = 400;

  marker.on("click", function() {
    const now = Date.now();
    const isDbl = (now - _lastClickTime) < DBL_DELAY_MS;
    _lastClickTime = isDbl ? 0 : now;  // reset après dblclick pour éviter triple-trigger

    if (!isDbl) return;  // 1er clic : Leaflet ouvre le popup normalement
    if (!window.map) return;

    // le 2e clic a pu rouvrir la popup (bindPopup bascule ouvert/fermé)
    try { marker.closePopup && marker.closePopup(); } catch(err) {}

    const ll = marker.getLatLng ? marker.getLatLng() : null;
    if (!ll) return;

    // zoom +2 borné au maxZoom (2)
    const curZ = window.map.getZoom();
    const targetZ = Math.min(
      window.map.getMaxZoom ? window.map.getMaxZoom() : 2,
      curZ + 2
    );

    if (typeof window.map.flyTo === "function") {
      window.map.flyTo(ll, targetZ, { duration: 0.6 });
    } else {
      window.map.setView(ll, targetZ);
    }
  });
}
window.attachMarkerDblClickZoom = attachMarkerDblClickZoom;

// ── Distances ──────────
// ⚠️ Mètres en entrée : < 1000 m → « X.X m » (decimalsM, défaut 1), sinon « X.XX km ». Source unique des
// outils de mesure.
function formatDistance(distM, decimalsM) {
  if (typeof distM !== "number" || isNaN(distM)) return "—";
  if (distM >= 1000) {
    return (distM / 1000).toFixed(2) + " km";
  }
  const dec = (typeof decimalsM === "number") ? decimalsM : 1;
  return distM.toFixed(dec) + " m";
}
window.formatDistance = formatDistance;

// ── Un plan est-il affiché ? (source de vérité unique) ──────────
// 🩸 `PLAN_CONFIG.plan` ne suffit pas : un plan se charge SOUS l'accueil (PLAN_CONFIG rempli, loader encore
// visible). Le marqueur fiable est body.kta-loader-active (posée par afficherLoader, qui démonte aussi le plan
// ouvert ; retirée par homeLoader) ; PLAN_CONFIG reste en complément pour le boot (classe pas encore posée).
function ktaPlanAffiche() {
  try {
    if (document.body && document.body.classList.contains("kta-loader-active")) return false;
    return !!(window.PLAN_CONFIG && window.PLAN_CONFIG.plan);
  } catch(e) {
    return !!(window.PLAN_CONFIG && window.PLAN_CONFIG.plan);
  }
}
window.ktaPlanAffiche = ktaPlanAffiche;

// ── Attendre une image avant un travail lourd (le message affiché juste avant se peint d'abord) ──────────
// 🩸 Onglet en arrière-plan, navigateur sans écran qui ne dessine plus : requestAnimationFrame peut ne JAMAIS venir
// (ouverture d'un plan figée sur « Chargement en cours… »). Un minuteur prend le relais ; le premier des deux reprend,
// l'autre ne fait rien. Toute attente d'image sur le chemin d'ouverture d'un plan passe par ici.
function ktaAttendreImage(delaiMs) {
  return new Promise(function(resolve) {
    let repris = false;
    let minuteur = null;
    const reprendre = function() {
      if (repris) return;
      repris = true;
      clearTimeout(minuteur);
      resolve();
    };
    minuteur = setTimeout(reprendre, typeof delaiMs === "number" ? delaiMs : 1000);
    requestAnimationFrame(reprendre);
  });
}
window.ktaAttendreImage = ktaAttendreImage;

// ── Surfaces ──────────
// ⚠️ m² en entrée : < 10 000 m² → « X m² » (1 décimale sous 100 m²), sinon « X.XX ha ». Jamais de km²
// (décision produit : les surfaces souterraines vont de 100 m² à quelques hectares).
function formatSurface(areaM2, decimalsM2) {
  if (typeof areaM2 !== "number" || isNaN(areaM2) || areaM2 < 0) return "—";
  if (areaM2 >= 10000) {
    return (areaM2 / 10000).toFixed(2) + " ha";
  }
  if (areaM2 < 100) {
    const dec = (typeof decimalsM2 === "number") ? decimalsM2 : 1;
    return areaM2.toFixed(dec) + " m²";
  }
  return Math.round(areaM2) + " m²";
}
window.formatSurface = formatSurface;

// Aire d'un polygone simple en px² (formule des lacets, valeur absolue). ≥ 3 points {x, y}.
// En m² : diviser par scale² (scale en px/m).
function polygonArea(points) {
  if (!Array.isArray(points) || points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += (a.x * b.y) - (b.x * a.y);
  }
  return Math.abs(sum) / 2;  // px²
}
window.polygonArea = polygonArea;

// px² → m² via APP_CONFIG.scale (px/m) ; null sans échelle.
function polygonAreaM2(points) {
  const areaPx2 = polygonArea(points);
  const scale = (window.APP_CONFIG && window.APP_CONFIG.scale) || null;
  if (!scale || scale <= 0) return null;
  return areaPx2 / (scale * scale);  // px² / (px/m)² = m²
}
window.polygonAreaM2 = polygonAreaM2;

// ── GPS : saisie « lat, lng » (copier-coller Google Maps) ──────────
// ⚠️ Rend {lat, lng} ou null. Refusés : pas de virgule, non numérique, hors plage [-90, 90] / [-180, 180].
// Plage stricte : évite de prendre pour du GPS deux nombres quelconques séparés d'une virgule.
function parseGpsCoords(str) {
  if (typeof str !== "string") return null;
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(str);
  if (!m) return null;
  const lat = parseFloat(m[1]);
  const lng = parseFloat(m[2]);
  if (!isFinite(lat) || !isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat: lat, lng: lng };
}
window.parseGpsCoords = parseGpsCoords;

// Inverse de parseGpsCoords : "lat, lng" ou "" si l'un n'est pas un nombre fini (pas de « NaN, NaN » sur
// une conf partielle ; une chaîne numérique est refusée).
function formatGpsCoords(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return "";
  return lat + ", " + lng;
}
window.formatGpsCoords = formatGpsCoords;

// Validation live d'un input « lat, lng ». Idempotent (dataset.gpsComboAttached). Rend { validate(), parse() } :
// validate() pose l'erreur et rend true si vide OU valide ; parse() rend {lat, lng} ou null sans toucher l'UI.
function attacherGpsValidationCombo(input, opts) {
  if (!input) return { validate: function() { return false; }, parse: function() { return null; } };
  opts = opts || {};
  const errorEl = opts.errorEl || null;

  function _setInvalid(msg) {
    input.classList.add("kta-gps-invalid");
    if (errorEl) {
      errorEl.textContent = msg || "Format attendu : 48.6808, 2.1588";
      errorEl.style.display = "";
    }
  }
  function _setValid() {
    input.classList.remove("kta-gps-invalid");
    if (errorEl) {
      errorEl.textContent = "";
      errorEl.style.display = "none";
    }
  }
  function _check(showError) {
    const val = String(input.value || "").trim();
    if (val === "") {
      _setValid();
      return { ok: true, empty: true, lat: null, lng: null };
    }
    const parsed = parseGpsCoords(val);
    if (!parsed) {
      if (showError) _setInvalid();
      return { ok: false, empty: false, lat: null, lng: null };
    }
    _setValid();
    return { ok: true, empty: false, lat: parsed.lat, lng: parsed.lng };
  }

  if (input.dataset.gpsComboAttached !== "1") {
    input.dataset.gpsComboAttached = "1";
    // à la saisie, pas d'erreur affichée (seulement au blur ou au submit)
    input.addEventListener("input", function() { _check(false); });
    input.addEventListener("blur",  function() { _check(true); });
  }

  return {
    validate: function() {
      const r = _check(true);
      return r.ok;
    },
    parse: function() {
      const r = _check(false);
      if (!r.ok || r.empty) return null;
      return { lat: r.lat, lng: r.lng };
    }
  };
}
window.attacherGpsValidationCombo = attacherGpsValidationCombo;

// ── Cohérence échelle px/m ↔ géoréférencement ──────────
// Compare APP_CONFIG.scale (pas humain, mesure) et l'échelle déduite du calibrage GPS (KmzExport). Aucune
// correction automatique : les deux sources sont légitimes, on AFFICHE un bandeau (⚙️ Réglages, export KMZ/GPX).
// ⚠️ Rend { hasCalibration: false [, error] } ou { hasCalibration: true, scaleUser, scaleGps, deltaPercent,
// level } avec level ∈ "ok" | "warn" | "alert" | "critical".
function calculerCoherenceEchelleGeoref(planId) {
  const scaleUser = (window.APP_CONFIG && Number.isFinite(window.APP_CONFIG.scale))
                    ? window.APP_CONFIG.scale
                    : null;
  if (!Number.isFinite(scaleUser) || scaleUser <= 0) {
    return { hasCalibration: false };
  }

  if (!window.KmzExport || typeof window.KmzExport.getCalibration !== "function") {
    return { hasCalibration: false };
  }
  const effectivePlanId = planId || window._currentLoadedPlanId || "default";
  const saved = window.KmzExport.getCalibration(effectivePlanId);
  if (!saved || !saved.pointA || !saved.pointB) {
    return { hasCalibration: false };
  }
  const pA = saved.pointA, pB = saved.pointB;
  if (!Number.isFinite(pA.x) || !Number.isFinite(pA.y)
      || !Number.isFinite(pA.lat) || !Number.isFinite(pA.lng)
      || !Number.isFinite(pB.x) || !Number.isFinite(pB.y)
      || !Number.isFinite(pB.lat) || !Number.isFinite(pB.lng)) {
    return { hasCalibration: false };
  }

  let transform;
  try {
    transform = window.KmzExport.buildTransformCalib(saved);   // pointC optionnel propagé (affine)
  } catch(e) {
    return { hasCalibration: false, error: "Calcul transform impossible : " + (e && e.message ? e.message : String(e)) };
  }
  if (!transform || !Number.isFinite(transform.metresParPixel) || transform.metresParPixel <= 0) {
    return { hasCalibration: false, error: "Transform invalide (metresParPixel manquant ou nul)" };
  }

  const scaleGps = 1 / transform.metresParPixel; // px/m
  const deltaPercent = Math.abs(scaleGps - scaleUser) / scaleUser * 100;

  // Seuils serrés (décision produit : ~1 km avec une marge raisonnable suffit) :
  // < 3 % ok · 3-6 % warn · 6-10 % alert · > 10 % critical (> 100 m/km : un des calibrages est faux).
  let level;
  if (deltaPercent < 3)      level = "ok";
  else if (deltaPercent < 6) level = "warn";
  else if (deltaPercent < 10) level = "alert";
  else                        level = "critical";

  return {
    hasCalibration: true,
    scaleUser:      scaleUser,
    scaleGps:       scaleGps,
    deltaPercent:   deltaPercent,
    level:          level
  };
}
window.calculerCoherenceEchelleGeoref = calculerCoherenceEchelleGeoref;

// HTML du bandeau de cohérence ("" si pas de calibrage ou level ok). L'appelant l'insère puis appelle
// attacherBoutonCopierEchelleGps. opts.context = "settings" | "export".
function renderBannerCoherenceEchelle(planId, opts) {
  const r = calculerCoherenceEchelleGeoref(planId);
  if (!r.hasCalibration) return "";
  if (r.level === "ok") return "";

  opts = opts || {};
  const context = opts.context || "settings";

  const userStr = r.scaleUser.toFixed(3);
  const gpsStr  = r.scaleGps.toFixed(3);
  const deltaStr = r.deltaPercent.toFixed(1);

  const t = function(k, p) { return window.I18n ? window.I18n.t(k, p) : k; };

  const niveaux = {
    warn:     { icon: "🟡", titre: t("utils.scaleCoherence.titleWarn"),     cls: "kta-scale-coherence-warn" },
    alert:    { icon: "🔴", titre: t("utils.scaleCoherence.titleAlert"),    cls: "kta-scale-coherence-alert" },
    critical: { icon: "⬛", titre: t("utils.scaleCoherence.titleCritical"), cls: "kta-scale-coherence-critical" }
  };
  const n = niveaux[r.level] || niveaux.warn;

  const intro = (context === "export")
    ? t("utils.scaleCoherence.introExport")
    : t("utils.scaleCoherence.introSettings");

  return '' +
    '<div class="kta-scale-coherence-banner ' + n.cls + '">' +
      '<div class="kta-scale-coherence-titre">' +
        '<span class="kta-scale-coherence-icon">' + n.icon + '</span>' +
        '<strong>' + n.titre + '</strong>' +
        ' · ' +
        '<span class="kta-scale-coherence-delta">+' + deltaStr + t("utils.scaleCoherence.deltaSuffix") + '</span>' +
      '</div>' +
      '<div class="kta-scale-coherence-corps">' +
        '<p>' + intro + '</p>' +
        '<table class="kta-scale-coherence-table">' +
          '<tr>' +
            '<td>' + t("utils.scaleCoherence.rowCalibrated") + '</td>' +
            '<td><code>' + userStr + '</code> px/m</td>' +
          '</tr>' +
          '<tr>' +
            '<td>' + t("utils.scaleCoherence.rowGps") + '</td>' +
            '<td><code>' + gpsStr + '</code> px/m ' +
              '<button class="kta-scale-coherence-copy-btn" data-action="copy-scale-gps" data-value="' + gpsStr + '" type="button" title="' + t("utils.scaleCoherence.copyTitle") + '">' + window.ktaIcone("copy") + ' ' + t("utils.scaleCoherence.copyBtn") + '</button>' +
            '</td>' +
          '</tr>' +
        '</table>' +
        // quelle valeur croire — le géoréf bien fait gagne ; dit en une ligne.
        '<p class="kta-scale-coherence-hint">' + t("utils.scaleCoherence.hintCheck") + '</p>' +
      '</div>' +
    '</div>';
}
window.renderBannerCoherenceEchelle = renderBannerCoherenceEchelle;

// iPhone / iPad (ktaEstIos) et enregistrement d'un fichier fabriqué (ktaEnregistrerFichier) : js/ktaFichier.js.

// ── Documents PDF (Mode Histoire, Carnet) : type, nom, contenu, et action « Ouvrir / Enregistrer » ──────────
// 🩸 Un Blob sans type `application/pdf` (fichier extrait d'un ZIP, copie ancienne) : iframe qui télécharge au lieu
// d'afficher, fichier enregistré sans extension. Toujours passer par ktaBlobPdf avant createObjectURL.
window.ktaNomPdf = function(nom) {
  let n = String(nom || "").split("/").pop().replace(/[\\:*?"<>|\u0000-\u001f]/g, "_").trim() || "document";
  if (!/\.pdf$/i.test(n)) n += ".pdf";
  return n;
};
window.ktaBlobPdf = function(blob) {
  if (!blob) return blob;
  return blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });
};
// ⚠️ contrat : Promise<boolean>, vrai si les octets commencent par « %PDF ». Une page 404 ou l'index.html du Service
// Worker servis à la place d'un document échouent ici au lieu de partir en téléchargement.
window.ktaContenuPdf = function(blob) {
  if (!blob || !blob.size) return Promise.resolve(false);
  return new Response(blob.slice(0, 5)).text()
    .then(function(t) { return t.indexOf("%PDF") === 0; })
    .catch(function() { return false; });
};
// Élément d'action pour un PDF déjà en mémoire : bouton de partage si l'appareil sait partager ce fichier (iPhone :
// aperçu, Enregistrer dans Fichiers, Livres), sinon lien de téléchargement. `url` = blob: URL typée du même
// document (créée et révoquée par l'appelant).
// ⚠️ navigator.share exige le geste : le File est construit AVANT le clic, rien d'asynchrone avant share().
window.ktaActionPdf = function(blob, nom, url) {
  const t = function(k) { return window.I18n ? window.I18n.t(k) : k; };
  const nomPdf = window.ktaNomPdf(nom);
  const habiller = function(el, icone, cle) {
    el.className = "kta-btn kta-btn-primary kta-pdf-action";
    el.innerHTML = window.ktaIcone(icone) + " ";
    el.appendChild(document.createTextNode(t(cle)));
  };
  let fichier = null;
  try { fichier = new File([window.ktaBlobPdf(blob)], nomPdf, { type: "application/pdf" }); } catch (e) { fichier = null; }
  let partageable = false;
  try {
    partageable = !!fichier && typeof navigator.share === "function" &&
                  typeof navigator.canShare === "function" && navigator.canShare({ files: [fichier] });
  } catch (e) { partageable = false; }
  const lien = document.createElement("a");
  habiller(lien, "arrow-down-to-line", "histoire.pdf.telecharger");
  lien.href = url;
  lien.download = nomPdf;
  if (!partageable) return lien;
  const bouton = document.createElement("button");
  bouton.type = "button";
  habiller(bouton, "arrow-up-from-line", "histoire.pdf.partager");
  bouton.setAttribute("data-kta-pdf-partager", "1");
  bouton.title = nomPdf;
  bouton.addEventListener("click", function() {
    navigator.share({ files: [fichier], title: nomPdf }).catch(function(err) {
      if (err && err.name === "AbortError") return;   // feuille fermée par l'utilisateur : ni erreur ni toast
      console.warn("[PDF] partage impossible, téléchargement :", err);
      lien.style.display = "none";
      document.body.appendChild(lien);
      lien.click();
      lien.remove();
    });
  });
  return bouton;
};

// Appareil tactile = pointeur principal grossier, quelle que soit l'orientation (un téléphone en paysage
// dépasse 768 px ; un PC tactile garde la souris). Consommateur : plancher de dézoom anti-crash (map.js).
window.ktaAppareilTactile = function() {
  try {
    return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  } catch (e) { return false; }
};

// Ordinateur = pointeur fin et écran d'au moins ~1280 × 800 px CSS (1 Mpx). ⚠️ Un appareil tactile n'y entre que si sa
// mémoire est connue et suffisante (navigator.deviceMemory ≥ 4, Chromium seul) : un iPad au trackpad reste traité en
// téléphone. Consommateurs : cache RAM du fond sous le plan (fondOsmPlan.js), plafond de Remplir au clic
// (detectionStructures.js > _remplirEn). Relu à chaque appel (un écran externe branché change la réponse).
window.ktaAppareilPc = function() {
  try {
    if (!window.matchMedia || !window.matchMedia("(pointer: fine)").matches) return false;
    if (!window.screen || window.screen.width * window.screen.height < 1000000) return false;
    const memoire = navigator.deviceMemory;
    if (typeof memoire === "number" && memoire < 4) return false;
    return !(navigator.maxTouchPoints > 0) || memoire >= 4;
  } catch (e) { return false; }
};

// 🩸 Un capteur indisponible reste AFFICHÉ, désactivé, avec sa raison — jamais masqué : sinon l'utilisateur
// croit que l'option n'existe pas et ne sait pas que c'est son système qui refuse.
// Capteur refusé : ligne grisée, case décochée, raison affichée. Partagé par la config HOME (homeConfig.js)
// et celle du plan (interfaceConfig.js) : un seul rendu pour les deux modales, deux copies finiraient par diverger.
window.ktaCapteurRefuse = function(row, cb, hintEl, cleRaison) {
  if (!row) return;
  row.style.display = "";
  row.style.opacity = "0.55";
  if (cb) { cb.checked = false; cb.disabled = true; }
  if (hintEl) {
    // Nommer iOS quand c'est lui : la personne sait que ni l'appli ni son téléphone ne sont en cause.
    // `cleRaison` : l'appelant nomme une autre cause (« non pris en charge par ce navigateur »).
    const cle = cleRaison || (window.ktaEstIos() ? "config.capteurs.refuseIos" : "config.capteurs.refuse");
    // 🩸 L'accueil appelle ceci avant que les dicos soient chargés (Safari : pas de getBattery) : data-i18n laisse
    // main.js > _applyI18nDom écrire le texte au chargement et à chaque changement de langue.
    hintEl.setAttribute("data-i18n", cle);
    if (window.I18n && typeof window.I18n.has === "function" && window.I18n.has(cle)) {
      hintEl.textContent = window.I18n.t(cle);
    }
  }
};

// Case d'une fonctionnalité optionnelle sans capteur (Replay, Heatmap), partagée par l'accueil et ⚙️ Réglages
// du plan, même état (APP_CONFIG + app_user_prefs). `prefixe` porte les clés `.toastOn/.toastOff`.
window.ktaBrancherOptionnel = function(cb, cle, prefixe) {
  if (!cb) return;
  cb.checked = !!(window.APP_CONFIG && window.APP_CONFIG[cle] === true);
  cb.addEventListener("change", function () {
    if (!window.APP_CONFIG) window.APP_CONFIG = {};
    window.APP_CONFIG[cle] = !!cb.checked;
    if (typeof window.sauvegarderPrefsUtilisateur === "function") window.sauvegarderPrefsUtilisateur();
    if (window.OOMGuard && typeof window.OOMGuard.showToast === "function" && window.I18n) {
      window.OOMGuard.showToast(window.I18n.t(prefixe + (cb.checked ? ".toastOn" : ".toastOff")), "info");
    }
  });
};

// ── window.ktaConfirm(message, opts) → Promise : fenêtre chartée (remplace confirm()/prompt()) ──────────
// 🔒 TEXTE PAR DÉFAUT : `message`, `opts.titre`, `opts.okLabel` et `opts.cancelLabel` sont échappés (ktaEsc),
// retours à la ligne gardés (pre-line). Un nom de point, de plan, de dossier ou de fichier s'y passe BRUT : échappé
// avant, « l'atelier » s'afficherait « l&#39;atelier ».
//   opts.html : true → ces quatre textes sont insérés TELS QUELS (balisage voulu : cases, liste, <select>, clé i18n
//   à <strong>) ; toute donnée d'utilisateur ou de fichier y passe alors par window.ktaEsc chez l'appelant.
//   🛡️ scripts/check-xss.js §6 : balisage sans `html` refusé, donnée brute dans un `html` refusée, cliquet.
//   opts.icone / opts.okIcone : nom d'icône (ktaIcone) devant le titre / le libellé du bouton OK, sans `html`.
//   opts.titre / okLabel / cancelLabel : défauts i18n ui.confirm.*.
// Les champs optionnels ci-dessous sont posés par le DOM (textContent / value) : donnée brute permise.
//   opts.sansAnnuler : un seul bouton (ktaAlerte) ; le clic sur le fond ne ferme PAS (message à lire).
//   opts.zIndex : appelant ouvert au-dessus de 100002 (éditeur de légende, 100050).
//   opts.id : id de l'overlay. 🩸 Une fenêtre ouverte coupe les modes de la barre (interface.js >
//   _initCoupeModesSurModale) ; seul un id de sa liste d'exclusion les laisse armés (question posée PAR le mode).
//   opts.caseACocher = {label, coche} · opts.nombre = {label, valeur, min, max} ·
//   opts.texte = {label, valeur, placeholder, maxLength} : la Promise rend un booléen, la saisie est relue
//   dans l'objet passé (coche / valeur) après coup.
//   opts.autre = {label, valeur} : 3e bouton (danger) ; la Promise rend alors `opts.autre.valeur`.
//   opts.choix = {options: [{valeur, titre, aide?, okLabel?}], valeur?, aucunParDefaut?} : boutons radio (titre et aide
//   en textContent), le premier coché si `valeur` n'en désigne aucun ; `aucunParDefaut` : rien de coché et OK inactif
//   tant qu'on n'a pas choisi ; `okLabel` d'une option : texte du bouton OK une fois elle cochée (l'action dite en
//   clair). La Promise rend un booléen, le choix est relu dans opts.choix.valeur.
// Fermeture : OK → true · Annuler / Échap / clic sur le fond → false. Fenêtres EMPILÉES : seule celle du
// SOMMET réagit à Échap (pile du module, écouteur unique en capture sur window, qui passe avant les
// écouteurs « Échap » des modales posés sur document). Clic sur le fond ignoré 300 ms après l'ouverture
// (le 2e clic d'un double-clic sur le bouton d'ouverture l'annulerait). z-index 100002. Doc : ui.md.
const _ktaConfirmPile = [];   // fonctions « annuler » des fenêtres ouvertes, la dernière = le sommet
const _KTA_CONFIRM_GARDE_CLIC_MS = 300;
window.addEventListener("keydown", function(e) {
  if (e.key !== "Escape" || !_ktaConfirmPile.length) return;
  e.preventDefault();
  e.stopImmediatePropagation();   // la fenêtre (ou la modale) du dessous ne reçoit pas cet Échap
  _ktaConfirmPile[_ktaConfirmPile.length - 1]();
}, true);

window.ktaConfirm = function(message, opts) {
  opts = opts || {};
  return new Promise(function(resolve) {
    const t = function(k, fallback) {
      return (window.I18n && window.I18n.t) ? window.I18n.t(k) : fallback;
    };
    // 🔒 Texte échappé, sauf balisage déclaré (opts.html : l'appelant a échappé ses données).
    const h = opts.html === true ? function(s) { return s == null ? "" : String(s); } : window.ktaEsc;
    const ico = function(nom) {
      return nom && typeof window.ktaIcone === "function" ? window.ktaIcone(String(nom)) + " " : "";
    };
    const ov = document.createElement("div");
    ov.className = "kta-readme-modal-overlay";
    if (opts.id) ov.id = String(opts.id);
    // opts.zIndex : sinon un appelant au-dessus de 100002 couvrirait la fenêtre, invisible et inatteignable.
    ov.style.zIndex = String(opts.zIndex || 100002);
    ov.innerHTML = '' +
      '<div class="kta-readme-modal-boite" style="max-width:430px; height:auto; max-height:80vh;">' +
        '<div class="kta-readme-modal-header">' +
          '<span class="kta-readme-modal-titre">' + ico(opts.icone) +
            h(opts.titre || t("ui.confirm.title", "Confirmation")) + '</span>' +
        '</div>' +
        '<div class="kta-readme-modal-corps" style="font-size:13px;">' +
          '<p style="white-space:pre-line; line-height:1.55; margin:0 0 14px; color:var(--kta-texte-2);">' +
            h(message) + '</p>' +
          (opts.choix ? '<div id="kta-confirm-choix" style="margin:0 0 14px;"></div>' : '') +
          (opts.caseACocher
            ? '<label style="display:flex; gap:8px; align-items:flex-start; margin:0 0 14px; color:var(--kta-texte);' +
                ' line-height:1.45; cursor:pointer;"><input type="checkbox" id="kta-confirm-case"' +
                (opts.caseACocher.coche ? ' checked' : '') + ' style="margin-top:2px;"> <span></span></label>'
            : '') +
          (opts.nombre
            ? '<label style="display:flex; gap:8px; align-items:center; margin:0 0 14px; color:var(--kta-texte);">' +
                '<span></span><input type="number" id="kta-confirm-nombre" inputmode="numeric" style="width:6em;"' +
                ' min="' + (Number.isFinite(opts.nombre.min) ? opts.nombre.min : 0) + '"' +
                (Number.isFinite(opts.nombre.max) ? ' max="' + opts.nombre.max + '"' : '') +
                ' value="' + (Number.isFinite(opts.nombre.valeur) ? opts.nombre.valeur : '') + '"></label>'
            : '') +
          // Label, valeur et placeholder posés par le DOM, jamais concaténés au HTML.
          (opts.texte
            ? '<label style="display:flex; flex-direction:column; gap:6px; margin:0 0 14px; color:var(--kta-texte);">' +
                '<span></span><input type="text" id="kta-confirm-texte" style="width:100%; box-sizing:border-box;">' +
              '</label>'
            : '') +
          '<div class="kta-conv-actions">' +
            // opts.autre : rend opts.autre.valeur, jamais un booléen (pas de confusion avec OK / Annuler).
            (opts.autre
              ? '<button class="kta-btn kta-btn-danger" id="kta-confirm-autre"></button>'
              : '') +
            (opts.sansAnnuler ? '' :
              '<button class="kta-btn kta-btn-ghost"   id="kta-confirm-non">' +
                h(opts.cancelLabel || t("ui.confirm.cancel", "Annuler")) + '</button>') +
            '<button class="kta-btn kta-btn-primary" id="kta-confirm-oui">' + ico(opts.okIcone) +
              h(opts.okLabel || t("ui.confirm.ok", "OK")) + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.documentElement.appendChild(ov);
    // La Promise rend TOUJOURS un booléen : l'état de la case est relu dans opts.caseACocher.coche.
    // Libellé en textContent (il peut porter un nom de fichier).
    const caseEl = ov.querySelector("#kta-confirm-case");
    if (caseEl) caseEl.nextElementSibling.textContent = opts.caseACocher.label || "";
    const nombreEl = ov.querySelector("#kta-confirm-nombre");
    if (nombreEl) nombreEl.previousElementSibling.textContent = opts.nombre.label || "";
    const choixEl = ov.querySelector("#kta-confirm-choix");
    if (choixEl) {
      const liste = Array.isArray(opts.choix.options) ? opts.choix.options.filter(Boolean) : [];
      const coche = opts.choix.aucunParDefaut ? undefined
        : liste.some(function(o) { return o.valeur === opts.choix.valeur; }) ? opts.choix.valeur
        : (liste[0] && liste[0].valeur);
      liste.forEach(function(o) {
        const lab = document.createElement("label");
        lab.style.cssText = "display:flex; gap:8px; align-items:flex-start; margin:8px 0 0; cursor:pointer;" +
          " line-height:1.45; color:var(--kta-texte);";
        const r = document.createElement("input");
        r.type = "radio";
        r.name = "kta-confirm-choix";
        r.value = String(o.valeur);
        r.setAttribute("data-kta-confirm-choix", String(o.valeur));
        r.checked = o.valeur === coche;
        r.style.marginTop = "3px";
        r.addEventListener("change", function() {
          const oui = ov.querySelector("#kta-confirm-oui");
          oui.disabled = false;
          oui.textContent = o.okLabel || opts.okLabel || t("ui.confirm.ok", "OK");
        });
        const txt = document.createElement("span");
        const titre = document.createElement("strong");
        titre.textContent = o.titre || "";
        txt.appendChild(titre);
        if (o.aide) {
          const aide = document.createElement("span");
          aide.style.cssText = "display:block; color:var(--kta-texte-3);";
          aide.textContent = o.aide;
          txt.appendChild(aide);
        }
        lab.appendChild(r);
        lab.appendChild(txt);
        choixEl.appendChild(lab);
        if (r.checked && o.okLabel) ov.querySelector("#kta-confirm-oui").textContent = o.okLabel;
      });
    }
    if (choixEl && opts.choix.aucunParDefaut) ov.querySelector("#kta-confirm-oui").disabled = true;
    const texteEl = ov.querySelector("#kta-confirm-texte");
    if (texteEl) {
      texteEl.previousElementSibling.textContent = opts.texte.label || "";
      texteEl.value = opts.texte.valeur == null ? "" : String(opts.texte.valeur);
      if (opts.texte.placeholder) texteEl.placeholder = String(opts.texte.placeholder);
      if (Number.isFinite(opts.texte.maxLength)) texteEl.maxLength = opts.texte.maxLength;
    }
    let resolu = false;
    const finir = function(val) {
      if (resolu) return;
      resolu = true;
      if (caseEl) opts.caseACocher.coche = !!(val && caseEl.checked);
      if (nombreEl && val) {
        const n = parseInt(nombreEl.value, 10);
        opts.nombre.valeur = Number.isFinite(n) ? n : null;
      }
      if (texteEl && val) opts.texte.valeur = texteEl.value;
      if (choixEl && val) {
        const r = choixEl.querySelector('input[name="kta-confirm-choix"]:checked');
        const o = r ? opts.choix.options.find(function(x) { return x && String(x.valeur) === r.value; }) : null;
        opts.choix.valeur = o ? o.valeur : null;
      }
      const i = _ktaConfirmPile.indexOf(annuler);
      if (i >= 0) _ktaConfirmPile.splice(i, 1);
      ov.remove();
      resolve(val);
    };
    // Échap n'agit que sur la fenêtre du sommet, sinon celle du dessous se fermerait aussi.
    const annuler = function() { finir(false); };
    _ktaConfirmPile.push(annuler);
    const ouvertA = Date.now();
    ov.querySelector("#kta-confirm-oui").addEventListener("click", function() { finir(true); });
    const nonEl = ov.querySelector("#kta-confirm-non");
    if (nonEl) nonEl.addEventListener("click", function() { finir(false); });
    const autreEl = ov.querySelector("#kta-confirm-autre");
    if (autreEl) {
      autreEl.textContent = opts.autre.label || "";
      autreEl.addEventListener("click", function() { finir(opts.autre.valeur); });
    }
    // Clic sur le fond = annuler, sauf fenêtre à un seul bouton (message à lire) et pendant la garde de 300 ms.
    ov.addEventListener("click", function(e) {
      if (e.target !== ov || opts.sansAnnuler) return;
      if (Date.now() - ouvertA < _KTA_CONFIRM_GARDE_CLIC_MS) return;
      finir(false);
    });
    // focus sur OK (ou le champ) : Entrée valide
    if (nombreEl) nombreEl.addEventListener("keydown", function(e) { if (e.key === "Enter") finir(true); });
    if (texteEl) texteEl.addEventListener("keydown", function(e) { if (e.key === "Enter") finir(true); });
    setTimeout(function() {
      try { (texteEl || nombreEl || ov.querySelector("#kta-confirm-oui")).focus(); } catch(e) {}
    }, 30);
  });
};
// ⚠️ contrat (community-server-line.md §3) : repère lu par une extension pour passer un nom brut (true) ou échappé
// (app plus ancienne, sans repère). Ne repasse jamais à faux ni ne disparaît (check-extensions.js).
window.ktaConfirm.texteEchappe = true;

// window.ktaAlerte(message, opts) → Promise (résolue à la fermeture) : ktaConfirm à un seul bouton, remplace
// alert() (hors charte, bloquable par iOS en PWA, fige l'app). Message à LIRE POUR AGIR → ktaAlerte ; message
// qui CONFIRME → toast (OOMGuard.showToast). Message, titre et libellé en TEXTE (ils portent souvent un nom de
// fichier), échappés par ktaConfirm ; pas d'option html. DOM indisponible : repli sur alert() natif, un
// message critique n'est jamais perdu (scripts/check-popups-natives.js compte les popups natives).
window.ktaAlerte = function(message, opts) {
  opts = opts || {};
  const texte = message == null ? "" : String(message);
  try {
    if (!document.documentElement || typeof window.ktaConfirm !== "function") throw new Error("interface indisponible");
    const t = function(k, repli) { return (window.I18n && window.I18n.t) ? window.I18n.t(k) : repli; };
    return window.ktaConfirm(texte, {
      sansAnnuler: true,
      zIndex: opts.zIndex,
      titre: opts.titre ? String(opts.titre) : t(opts.type === "erreur" ? "ui.alerte.titreErreur" : "ui.alerte.titre",
        opts.type === "erreur" ? "Erreur" : "Information"),
      okLabel: opts.okLabel || t("ui.confirm.ok", "OK")
    }).then(function() { return undefined; });
  } catch (e) {
    window.alert(texte);   // popup-native-ok : repli quand l'interface ne peut pas s'afficher
    return Promise.resolve();
  }
};

// ── Stockage du site refusé ──────────
// 🩸 Navigateur qui refuse d'écrire (Chrome : « Cookies et données des sites » bloqués → SecurityError ; mémoire
// pleine → QuotaExceededError) : sans détection, « J'accepte » ne s'enregistrait pas et les conditions revenaient
// en boucle derrière la descente de l'écran Bienvenue. Clé témoin écrite, relue et retirée au chargement.
// window.ktaStockageIndispo : null si le stockage marche, sinon la raison ("absent" | nom de l'erreur). Les
// conditions et l'écran Bienvenue passent alors en mémoire pour la session (LegalGate, UnlockGate).
// window.ktaEcrireStockage(clé, valeur) → true si l'écriture est relue telle quelle, false sinon (jamais d'exception).
// window.ktaSignalerStockageIndispo() → Promise : le message, une fois par page.
// ⚠️ Ne bloque jamais l'app, n'efface rien.
window.ktaStockageIndispo = (function() {
  const CLE = "myktamap_temoin_ecriture";
  try {
    if (typeof localStorage === "undefined" || !localStorage) return "absent";
    const v = String(Date.now());
    localStorage.setItem(CLE, v);
    const ok = localStorage.getItem(CLE) === v;
    localStorage.removeItem(CLE);
    return ok ? null : "relecture";
  } catch (e) {
    return (e && e.name) || "erreur";
  }
})();
if (window.ktaStockageIndispo) console.warn("[Stockage] écriture refusée par le navigateur :", window.ktaStockageIndispo);

window.ktaEcrireStockage = function(cle, valeur) {
  try {
    localStorage.setItem(cle, valeur);
    return localStorage.getItem(cle) === String(valeur);
  } catch (e) {
    console.warn("[Stockage] écriture refusée :", cle, e && e.name);
    return false;
  }
};

let _ktaStockageSignale = null;
window.ktaSignalerStockageIndispo = function() {
  if (_ktaStockageSignale) return _ktaStockageSignale;
  const t = function(k) { return (window.I18n && window.I18n.t) ? window.I18n.t(k) : k; };
  _ktaStockageSignale = window.ktaAlerte(t("stockage.refuse.message"), { titre: t("stockage.refuse.titre") });
  return _ktaStockageSignale;
};

// Branche les boutons « 📋 Copier » du bandeau de cohérence. Idempotent ; à appeler après insertion du HTML.
function attacherBoutonCopierEchelleGps(container) {
  if (!container || !container.querySelectorAll) return;
  const btns = container.querySelectorAll('[data-action="copy-scale-gps"]');
  btns.forEach(function(btn) {
    if (btn.dataset.scaleGpsBound === "1") return;
    btn.dataset.scaleGpsBound = "1";
    btn.addEventListener("click", function() {
      const val = btn.getAttribute("data-value") || "";
      if (!val) return;
      const txt = btn.textContent;
      const apply = function() {
        btn.textContent = window.I18n.t("utils.copied");
        setTimeout(function() { btn.textContent = txt; }, 1500);
      };
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(val).then(apply, function() {
            // repli execCommand si writeText est refusé (contexte non sécurisé)
            const ta = document.createElement("textarea");
            ta.value = val;
            ta.style.position = "fixed";
            ta.style.left = "-9999px";
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand("copy"); } catch(e) {}
            document.body.removeChild(ta);
            apply();
          });
        } else {
          const ta = document.createElement("textarea");
          ta.value = val;
          ta.style.position = "fixed";
          ta.style.left = "-9999px";
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand("copy"); } catch(e) {}
          document.body.removeChild(ta);
          apply();
        }
      } catch(e) {
        console.warn("[ScaleCoherence] copy échec :", e);
      }
    });
  });
}
window.attacherBoutonCopierEchelleGps = attacherBoutonCopierEchelleGps;

// Icône SVG d'un bouton ou d'un titre de fiche (ktaIcones.js), suivie d'une espace ; vide si le module manque.
function _icoFiche(nom) { return typeof window.ktaIcone === "function" ? window.ktaIcone(nom) + " " : ""; }

// ── Popups de note (zones / tracés / structures) : window.attacherNotePopup, plus bas ──────────
// ⚠️ attacherNotePopup(layer, getDescr, setDescr, titreType, opts) ; opts.mode = "edit" (défaut) | "readonly".
// titreType : texte, ou fonction relue à CHAQUE ouverture (un type renommé dans la légende ne redessine pas la carte) ;
// opts.pastille = { cat, cle } : pastille de la couleur résolue devant le titre (ktaTypeSwatchHtml) ; opts.ico : nom
// d'icône SVG devant le titre (types sans pastille : jonction, itinéraire).
// edit (session) : textarea + 💾, s'ouvre même note vide ; le save déclenche HistoryManager + SessionPersist.
// readonly (data layer) : texte seul, setDescr peut être null. À ne binder QUE si une note existe (c'est à
// l'appelant de tester `description`), sinon un clic sur un data layer muet ouvrirait une popup vide.
// Mêmes classes que les popups de point (.kta-popup-point) : thème clair/sombre hérité.
// ⚠️ Fiche construite à l'ouverture (contenu = fonction) : getContent() n'est pas du HTML, lire par
// ktaHtmlFiche(layer).
//
// 🩸 Pendant un mode tracé / zone / structure, les ghost polylines (épaisses, transparentes,
// bubblingMouseEvents: false) mangeraient les clics du tracé. Les rendus (renderRoads, renderStructures,
// ajouterPointsDepuisJSON) n'installent ghosts et popups que si AUCUN mode d'édition n'est actif ; chaque
// bascule de mode relance le rendu. L'objet EN COURS de tracé n'a jamais de popup (note après validation).
window._aucunModeEditionActif = function() {
  return !window.modeRoad && !window.modeZone && !window.modeStructure;
};

// ── Fermeture d'une forme sur son 1er sommet (zones, structures ; carte et vue 3D) ──────────
// ⚠️ contrat (décision produit) : KTA_FERMETURE_M mètres à l'échelle du plan (APP_CONFIG.scale, px/m), la règle
// du rond doré de la vue 3D (vue3dOutils.js > DESSIN.premier). Sur la carte, jamais sous KTA_FERMETURE_MIN_PX px
// d'écran : au zoom faible, 0,3 m tient en 2 px et le 1er sommet ne se toucherait plus. Geste de la vue 3D
// (`e.ktaVue3D`) : les mètres seuls, la vue a déjà ramené le point sur le sommet touché dans son rond.
// Plan sans échelle : 5 px plan.
// 🩸 Une tolérance en px plan vaut 0,8 m sur le relevé fictif et fermait en triangle, au 4e coin, un mur de 0,4 m
// posé coin par coin.
window.KTA_FERMETURE_M = 0.3;
window.KTA_FERMETURE_MIN_PX = 8;
window.ktaToleranceFermeture = function(e) {
  const sc = Number(window.APP_CONFIG && window.APP_CONFIG.scale);
  const m = sc > 0 ? window.KTA_FERMETURE_M * sc : 5;
  if ((e && e.ktaVue3D) || !window.map || typeof window.map.getZoom !== "function") return m;
  let pxParUnite = 0;
  try { pxParUnite = window.map.options.crs.scale(window.map.getZoom()); } catch (err) { pxParUnite = 0; }
  return pxParUnite > 0 ? Math.max(m, window.KTA_FERMETURE_MIN_PX / pxParUnite) : m;
};

// ── Fin d'une ligne sur son dernier sommet (tracés et lignes de Structures, carte et vue 3D) ──────────
// ⚠️ contrat (décision produit) : retoucher le DERNIER sommet posé, à ktaToleranceFermeture près, termine la ligne et
// l'outil reste armé (le toucher suivant en commence une autre du même type). Le 1er sommet reste un point ordinaire
// (boucle de galerie). Testé AVANT le magnétisme des tracés. Jonction exclue (saisie à part, road.js).
window.ktaRetoucheDernierSommet = function(points, x, y, e) {
  if (!Array.isArray(points) || points.length === 0) return false;
  const d = points[points.length - 1];
  return Math.hypot(x - d.x, y - d.y) <= window.ktaToleranceFermeture(e);
};
// 🩸 Retoucher vite le dernier sommet est un double clic : sans ceci, la carte zoome au moment où la ligne se termine.
// Le zoom au double clic est coupé le temps d'avaler ce double clic, puis rendu s'il était actif.
window.ktaAvalerDoubleClic = function() {
  const m = window.map, h = m && m.doubleClickZoom;
  if (!h || typeof h.enabled !== "function" || !h.enabled()) return;
  h.disable();
  setTimeout(function() { try { h.enable(); } catch (err) { /* carte détruite entre-temps */ } }, 600);
};

// true si un outil « clic carte » est armé : dessin, mesure, ajout de point, recalage tracker, et tous les pickers
// de position (floater commun `.kta-iti-floater`). ⚠️ contrat : outil armé = tout toucher sur la carte va à l'outil,
// même sur un objet, et aucune fiche ne s'ouvre. Lu par le garde `popupopen` et le ré-émetteur de clic en capture
// (map.js > _ktaPickCaptureClick), et par la vue 3D (vue3dDeplacement.js > _toucher).
// ⚠️ L'ajout de point (window.modeEdition) en fait partie : sa fenêtre de nommage (#kta-poi-modal) n'est pas une
// popup Leaflet, le garde ne la ferme pas ; touché sur un POI ou une structure, il nomme un point neuf à cet endroit.
window._modeClicCarteActif = function() {
  if (window.modeRoad || window.modeZone || window.modeStructure || window.modeEdition) return true;
  if (window.modeMesure || window.modeRecalage) return true;
  // insertion de sommets (ajusterSommets.js, ＋ au sommet) : chaque clic de la carte est un point
  const A = window.KtaAjusterSommets;
  if (A && typeof A.insertionEnCours === "function" && A.insertionEnCours()) return true;
  try {
    if (document.querySelector(".kta-iti-floater")) return true;
    // mode « clic carte » du Mode perdu
    if (document.body && document.body.classList.contains("kta-lost-click-mode")) return true;
    // pipette et cadre du détecteur de structures (detectionStructures.js > _majCurseur) : le toucher sur un objet
    // existant est un exemple ou un coin, jamais sa fiche ni un ajustement de ses sommets
    if (document.body && document.body.classList.contains("kta-detect-pick-mode")) return true;
    // sélection de la position de légende de l'export externe
    if (document.getElementById("kta-export-pick-banner")) return true;
    // le tracé de polygone du Mode Secours gère déjà son stopPropagation + overlay plein écran
  } catch(_) {}
  return false;
};

// ── « Où es-tu ? » : picker de position partagé (Sortie d'urgence, « Y aller ») ──────────
// Appelé seulement quand la position du tracker n'a jamais été confirmée (tracking.js >
// getTrackingPositionEtat). Un tap RECALE le tracker comme « 📍 Je suis ici » (hooks itinéraire / portail
// notifiés), puis rend `{ x, y, niveau }` à l'appelant (x, y : le point tapé, exact : un tap est une position
// voulue, jamais ramenée dans la galerie). Plan multi-niveau : niveau demandé comme pour « 📍 Recaler ma
// position » (tracking.js > ktaNiveauxRecalage), sauf `opts.recaler === false` (rien n'est recalé).
// 🩸 Le floater porte `.kta-iti-floater` : _modeClicCarteActif() le reconnaît, aucune popup ne mange le tap,
// et map.js le ré-émet en capture — même sur un marqueur, le cas nominal (on vise un repère connu).
// 🩸 Les autres modes clic-carte tombent AVANT d'armer, sinon le même tap pose un sommet ou ouvre une fiche.
// ⚠️ Icône du floater : `opts.ico` (nom js/ktaIcones.js, SVG), sinon `opts.icone` (texte, outil pas encore
// passé en SVG), sinon le clic sur la carte.
// ⚠️ contrat : `opts.urgence` (choix d'un écran d'urgence) → le floater porte `data-kta-urgence` : c'est l'ÉTAT lu
// par itiSurvol.js > urgenceEnCours ; il disparaît avec le floater (choix fait, Annuler, Échap, autre picker).
// Carte 2D au premier plan pour un choix sur la carte : une vue 3D ouverte se ferme, sinon floater et carte restent
// sous elle (z-index des modales). ⚠️ contrat : la vue est démontée AVANT le retour, SANS « Je suis ici ? » (vue3d.js
// > fermer({ question: false }) : jamais de question bloquante au-dessus d'un choix d'urgence armé, tracker jamais
// recalé ; la carte se place là où était la vue). Ne la rouvre pas.
window.ktaCarteAuPremierPlan = function() {
  const V = window.KtaVue3D;
  if (!V || typeof V.niveauVue !== "function" || V.niveauVue() === undefined || typeof V.fermer !== "function") {
    return Promise.resolve(false);
  }
  return Promise.resolve(V.fermer({ question: false })).catch(function() { return false; });
};

// Lignes repliées de la fiche d'un sol relevé / abaissé, ouvertes par l'utilisateur : { uid, raccord, pentes } du
// dernier objet touché (attacherNotePopup > _pliOuvert). Les couches sont refaites à chaque geste, pas ce registre.
const _plisFicheSol = { uid: null, raccord: false, pentes: false };

// Fiche d'une zone rouverte après un setteur qui re-rend sa famille (la couche d'avant est détruite) : la nouvelle
// couche est retrouvée par l'uid de l'objet (ktaExtensions.js > marquerCouche, `_ktaUid`), au même endroit. Sert aux
// gestes de la fiche d'un sol relevé / abaissé (sens, cran, sorte), qui la laissent ouverte. Rien si la couche n'est
// plus là (zone masquée, autre niveau).
window.ktaRouvrirFicheZone = function(obj, ll) {
  const uid = obj && obj.uid, carte = window.map;
  if (typeof uid !== "string" || !uid || !carte || typeof carte.eachLayer !== "function") return false;
  let trouve = null;
  carte.eachLayer(function(l) {
    if (!trouve && l && l._ktaUid === uid && typeof l.getPopup === "function" && l.getPopup()) trouve = l;
  });
  if (!trouve) return false;
  try { trouve.openPopup(ll || undefined); } catch (e) { return false; }
  return true;
};

let _posPickHandler = null;
let _posPickChoixOuvert = false;   // fenêtre de niveau ouverte : un 2e clic n'en ouvre pas une autre
function _posPickOnKey(e) { if (e && e.key === "Escape") _posPickAnnuler(); }
function _posPickAnnuler() {
  if (window.map && _posPickHandler) { try { window.map.off("click", _posPickHandler); } catch(e) {} }
  _posPickHandler = null;
  const fl = document.getElementById("kta-pos-floater");
  if (fl) fl.remove();
  document.removeEventListener("keydown", _posPickOnKey);
}
window.ktaDemanderPositionCarte = function(onPick, opts) {
  opts = opts || {};
  if (!window.map || typeof onPick !== "function") return false;
  _posPickAnnuler();
  if (typeof window._desactiverTousLesModes === "function") {
    try { window._desactiverTousLesModes(); } catch(e) {}
  }
  window.modeEdition   = false;
  window.modeMesure    = false;
  window.modeRecalage  = false;
  window.modeRoad      = false;
  window.modeZone      = false;
  window.modeStructure = false;
  try { window.map.closePopup(); } catch(e) {}

  _posPickHandler = function(e) {
    if (!e || !e.latlng) return;
    // inverse de convertCoord(x, y) = [imageHeight - y, x]
    const x = e.latlng.lng;
    const y = (window.APP_CONFIG && window.APP_CONFIG.imageHeight)
                ? (window.APP_CONFIG.imageHeight - e.latlng.lat)
                : e.latlng.lat;
    const finir = function(niveau) {
      _posPickAnnuler();
      if (opts.recaler !== false && typeof window.recalerTrackerSurPoint === "function") {
        // Niveau choisi : l'affichage bascule dessus, puis recalage à ce niveau (sinon le niveau actif).
        if (Number.isInteger(niveau) && typeof window.ktaSetActiveLevel === "function") {
          window.ktaSetActiveLevel(niveau, { source: "recalage" });
        }
        try { window.recalerTrackerSurPoint(x, y, Number.isInteger(niveau) ? niveau : undefined); }
        catch(err) { console.warn("[Utils] picker position : recalage échoué :", err); }
      }
      // ⚠️ `niveau` rendu = départ de l'itinéraire de l'appelant (waypoint `level`, pathfinder.js >
      // _insertVirtualNode) : choisi dans la fenêtre, sinon le niveau actif d'un plan multi-niveau, sinon absent.
      const c = window.APP_CONFIG;
      const nivRendu = Number.isInteger(niveau) ? niveau
        : ((c && c.multiLevel === true) ? (Number.isInteger(c.activeLevel) ? c.activeLevel : 0) : undefined);
      try { onPick({ x: x, y: y, niveau: nivRendu }); }
      catch(err) { console.warn("[Utils] picker position : onPick échoué :", err); }
    };
    // Même règle que « 📍 Recaler ma position » (tracking.js > ktaNiveauxRecalage) : un autre niveau à moins de
    // 10 m → « Dans quel niveau es-tu ? ». Annuler = rien de recalé, le picker reste armé.
    const choix = (opts.recaler !== false && typeof window.ktaNiveauxRecalage === "function")
      ? window.ktaNiveauxRecalage(x, y) : null;
    if (!choix || typeof window.ktaDemanderNiveauRecalage !== "function") { finir(null); return; }
    if (_posPickChoixOuvert) return;
    _posPickChoixOuvert = true;
    const handler = _posPickHandler;
    window.ktaDemanderNiveauRecalage(choix).then(function(niveau) {
      _posPickChoixOuvert = false;
      // Picker annulé ou remplacé pendant la question : ce clic n'est plus attendu.
      if (niveau === null || _posPickHandler !== handler) return;
      finir(niveau);
    });
  };
  window.map.on("click", _posPickHandler);

  const fl = document.createElement("div");
  fl.id = "kta-pos-floater";
  fl.className = "kta-iti-floater kta-pos-floater";
  if (opts.urgence === true) fl.setAttribute("data-kta-urgence", "1");
  fl.innerHTML =
    '<span class="kta-iti-floater-icon"></span>' +
    '<span class="kta-iti-floater-msg"></span>' +
    '<button class="kta-btn kta-btn-ghost" id="kta-pos-cancel" type="button"></button>';
  const flIco = fl.querySelector(".kta-iti-floater-icon");
  if (opts.ico || !opts.icone) flIco.innerHTML = window.ktaIcone(opts.ico || "mouse-pointer-click");
  else flIco.textContent = opts.icone;
  fl.querySelector(".kta-iti-floater-msg").textContent =
    opts.texte || window.I18n.t("pospick.floater");
  const btnAnn = fl.querySelector("#kta-pos-cancel");
  btnAnn.textContent = window.I18n.t("pospick.annuler");
  btnAnn.addEventListener("click", function() {
    _posPickAnnuler();
    if (typeof opts.onCancel === "function") { try { opts.onCancel(); } catch(e) {} }
  });
  document.body.appendChild(fl);
  document.addEventListener("keydown", _posPickOnKey);
  return true;
};
window.ktaDemanderPositionCarte.annuler = _posPickAnnuler;
window.ktaDemanderPositionCarte.estActif = function() { return !!_posPickHandler; };

// Ghosts installés sur le DATA LAYER (KMZ en lecture seule) : rendu une seule fois à l'import, il ne se
// re-rend pas comme renderRoads ; on garde chaque ghost et son parent pour le détacher / rattacher.
window._kta_dataLayerNoteGhosts = window._kta_dataLayerNoteGhosts || [];

// Détache (mode actif) ou rattache (aucun mode) les ghosts du data layer. Appelé par les toggles de mode.
window._kta_syncDataLayerNoteGhosts = function() {
  const aucunMode = window._aucunModeEditionActif();
  window._kta_dataLayerNoteGhosts.forEach(function(entry) {
    if (!entry || !entry.ghost || !entry.parent) return;
    try {
      if (aucunMode) {
        // addTo() est idempotent
        entry.ghost.addTo(entry.parent);
      } else {
        window.ktaRetirerCalque(entry.ghost, entry.parent);
      }
    } catch(e) { /* layer parent détaché entre-temps → ignore */ }
  });
};

// Purge avant un nouveau data layer (pas de références mortes au changement de plan).
window._kta_resetDataLayerNoteGhosts = function() {
  window._kta_dataLayerNoteGhosts = [];
};

// ⚠️ contrat : `kta:donneesPlanChange` (window, detail { source }) = « ce que lit une vue du plan a PU changer ».
// Émis par les rendus de la carte (renderRoads / renderZones / renderStructures / renderEditorPoints : toute
// écriture finit par l'un d'eux, couleurs de la légende comprises) et par CalqueSession (verrou, rapatrier,
// restituer). Jamais pour un redessin d'affichage seul : carte déplacée ou zoomée sous la décimation PerfUltra et
// réglage PerfUltra passent `renderRoads({ affichage: true })`. 🩸 Un indice, pas une preuve : un rendu part
// aussi sans rien changer (option de la carte, filtres) ; l'abonné relit sa propre empreinte avant de refaire
// quoi que ce soit (vue3d.js > _empreinteDonnees). Sans abonné, rien d'autre que l'envoi. Doc : tracking.md
// § Vue 3D.
// `detail.affichage` : émis pendant un redessin d'affichage seul (window._ktaRenduAffichage > 0, posé par
// interfaceConfig.js > appliquerFiltreNiveau) ; la sauvegarde de session l'ignore, les autres abonnés relisent.
// ⚠️ contrat : ktaVersionDonneesPlan() → nombre de signaux hors affichage depuis le chargement de la page. Inchangé
// = aucun rendu qui a pu écrire : l'abonné peut sauter sa relecture (vue3dNiveaux.js > _majDonnees). Changé ne prouve
// rien (même indice que le signal). 🩸 Une écriture sans rendu ne le fait pas monter : elle appelle
// ktaMonterVersionDonnees() (calque chargé par lots, légende hors couleurs), qui n'émet rien et ne salit pas la
// session ; la vue relit au prochain signal, même d'affichage.
let _ktaVersionDonneesPlan = 0;
window.ktaVersionDonneesPlan = function() { return _ktaVersionDonneesPlan; };
window.ktaMonterVersionDonnees = function() { _ktaVersionDonneesPlan++; };
window.ktaSignalerDonneesPlan = function(source) {
  const affichage = (window._ktaRenduAffichage || 0) > 0;
  if (!affichage) _ktaVersionDonneesPlan++;
  const detail = { source: source || "", affichage: affichage };
  try { window.dispatchEvent(new CustomEvent("kta:donneesPlanChange", { detail: detail })); }
  catch (e) { /* rien : un abonné en erreur ne bloque pas le rendu */ }
};

// Re-rend tracés, zones, structures et ghosts du data layer à chaque bascule de mode d'édition.
window._kta_syncAllNoteUiForModeChange = function() {
  try { if (typeof window.renderRoads === "function") window.renderRoads(); } catch(e) {}
  try { if (typeof window.renderZones === "function") window.renderZones(); } catch(e) {}
  try { if (typeof window.renderStructures === "function") window.renderStructures(); } catch(e) {}
  if (typeof window._kta_syncDataLayerNoteGhosts === "function") {
    window._kta_syncDataLayerNoteGhosts();
  }
};

// ── Niveau d'un objet de session (fiche d'un tracé / zone / structure, formulaire d'un POI) ──────────
// ⚠️ ktaNiveauxProposes(actuel) → niveaux triés de availableLevels + `actuel`, ou null hors multi-niveau ET pendant
// un dessin (modeRoad / modeZone / modeStructure) : pas de liste dans ces deux cas (décision produit).
// 🩸 `actuel` est toujours dans la liste, même hors availableLevels : sinon le <select> afficherait un autre niveau
// que celui de l'objet et le moindre « change » le déplacerait en silence.
window.ktaNiveauxProposes = function(actuel) {
  const c = window.APP_CONFIG;
  if (!c || c.multiLevel !== true) return null;
  if (typeof window._aucunModeEditionActif === "function" && !window._aucunModeEditionActif()) return null;
  const lvl = Number.isInteger(actuel) ? actuel : 0;
  const base = (Array.isArray(c.availableLevels) && c.availableLevels.length) ? c.availableLevels : [0];
  const vus = {};
  const out = [];
  base.concat([lvl]).forEach(function(n) {
    if (!Number.isInteger(n) || vus[n]) return;
    vus[n] = true;
    out.push(n);
  });
  return out.sort(function(a, b) { return a - b; });
};

// Libellé signé d'un niveau (« -1 », « 0 », « +2 »), comme la fenêtre « Convertir ».
window.ktaFormatNiveau = function(n) {
  return (Number.isInteger(n) && n > 0) ? "+" + n : String(Number.isInteger(n) ? n : 0);
};

// <option> du sélecteur de niveau, `actuel` sélectionné ; "" si pas de liste (cf ktaNiveauxProposes).
window.ktaOptionsNiveauHtml = function(actuel) {
  const niveaux = window.ktaNiveauxProposes(actuel);
  if (!niveaux) return "";
  const lvl = Number.isInteger(actuel) ? actuel : 0;
  return niveaux.map(function(n) {
    return '<option value="' + n + '"' + (n === lvl ? " selected" : "") + '>' +
             window.ktaEsc(window.I18n.t("niveauObjet.option", { n: window.ktaFormatNiveau(n) })) +
           '</option>';
  }).join("");
};

// Toast après un changement de niveau. La vue ne bascule PAS sur le niveau cible (décision produit) : si le filtre
// le masque, l'objet disparaît de la carte, d'où un toast « warn » (toujours montré) plutôt qu'« info ».
window.ktaSignalerNiveauObjet = function(n) {
  if (!window.OOMGuard || typeof window.OOMGuard.showToast !== "function") return;
  const c = window.APP_CONFIG || {};
  const visibles = Array.isArray(c.visibleLevels) ? c.visibleLevels : [0];
  const masque = visibles.indexOf(n) < 0;
  window.OOMGuard.showToast(
    window.I18n.t(masque ? "niveauObjet.toastMasque" : "niveauObjet.toastDeplace",
      { n: window.ktaFormatNiveau(n) }),
    masque ? "warn" : "info");
};

// Toast après un changement des niveaux d'une jonction : « warn » si aucun des deux bouts n'est affiché par le filtre
// (la jonction quitte la carte, cf ktaSignalerNiveauObjet).
window.ktaSignalerNiveauxJonction = function(de, vers) {
  if (!window.OOMGuard || typeof window.OOMGuard.showToast !== "function") return;
  const c = window.APP_CONFIG || {};
  const visibles = Array.isArray(c.visibleLevels) ? c.visibleLevels : [0];
  const masque = visibles.indexOf(de) < 0 && visibles.indexOf(vers) < 0;
  window.OOMGuard.showToast(
    window.I18n.t(masque ? "jonctionFiche.toastMasque" : "jonctionFiche.toast",
      { de: window.ktaFormatNiveau(de), vers: window.ktaFormatNiveau(vers) }),
    masque ? "warn" : "info");
};

// Fiche d'un objet rejouée hors de la carte (vue3dInterface.js > _ouvrirFicheObjet : la même fiche, sur un hôte de
// substitution). ⚠️ contrat : clé = le tableau `points` de l'objet (opts.convertir.obj, sinon opts.objet), partagé
// par l'objet de session, l'objet d'un calque et son entrée de registre (getAllEmbedded*) ; chaque rendu réécrit
// la sienne. → { layer, args } (args = ceux de attacherNotePopup) ou null : objet sans fiche sur la carte.
const _fichesObjets = new WeakMap();
window.ktaFicheObjetDe = function(o) {
  return (o && Array.isArray(o.points) && _fichesObjets.get(o.points)) || null;
};
// HTML de la fiche d'un layer de la carte, ou null. Le contenu d'une fiche est une fonction appelée à l'ouverture
// (attacherNotePopup) : la lire comme une chaîne ne marche pas, passer par ici.
window.ktaHtmlFiche = function(layer) {
  const p = layer && typeof layer.getPopup === "function" ? layer.getPopup() : null;
  const c = p && typeof p.getContent === "function" ? p.getContent() : null;
  const h = typeof c === "function" ? c(layer) : c;
  return typeof h === "string" ? h : null;
};

window.attacherNotePopup = function(layer, getDescr, setDescr, titreType, opts) {
  if (!layer || typeof layer.bindPopup !== "function") return;
  opts = opts || {};
  const _objetFiche = (opts.convertir && opts.convertir.obj) || opts.objet;
  if (_objetFiche && Array.isArray(_objetFiche.points) && !opts.horsCarte) {
    _fichesObjets.set(_objetFiche.points, { layer: layer, args: [getDescr, setDescr, titreType, opts] });
  }
  const _modeDemande = (opts.mode === "readonly") ? "readonly" : "edit";
  // 🔒 Plan en lecture seule (installation reliée, droit « lire ») : la fiche d'un tracé / zone /
  // structure s'affiche en lecture (ni note modifiable, ni Convertir, ni 🗑️). Réévalué à chaque ouverture.
  let mode = _modeDemande;
  const _majMode = function() {
    mode = (_modeDemande === "edit" && typeof window.ktaEditionRefusee === "function" && window.ktaEditionRefusee(true)) ? "readonly" : _modeDemande;
  };
  _majMode();

  function _esc(s) { return window.ktaEsc(s); }
  function _titreTexte() { return typeof titreType === "function" ? titreType() : titreType; }
  function _titreHtml() {
    const p = opts.pastille;
    const pastille = (p && typeof window.ktaTypeSwatchHtml === "function") ? (window.ktaTypeSwatchHtml(p.cat, p.cle) || "") : "";
    const ico = opts.ico ? _icoFiche(opts.ico) : "";
    return ico + pastille + _esc(_titreTexte());
  }

  // Ligne « Niveau » sous Convertir : objet de session seulement (`opts.convertir`), ni jonction (fromLevel /
  // toLevel, hors de cette liste) ni itinéraire ni zone jonction (« Du niveau » la remplace) ; "" hors multi-niveau
  // ou pendant un dessin (ktaNiveauxProposes).
  function _niveauHtml() {
    const o = opts.convertir && opts.convertir.obj;
    if (!o || o.type === "jonction" || o.type === "itinerary") return "";
    if (opts.convertir.famille === "zones" && o.type === "pente") return "";
    if (typeof window.ktaOptionsNiveauHtml !== "function") return "";
    const options = window.ktaOptionsNiveauHtml(Number.isInteger(o.level) ? o.level : 0);
    if (!options) return "";
    return '<label class="kta-note-popup-niveau-ligne">' +
             '<span>' + _esc(window.I18n.t("niveauObjet.label")) + '</span>' +
             '<select class="kta-note-popup-niveau">' + options + '</select>' +
           '</label>';
  }

  // Zone de session sur un plan multi-niveau : cases « Aussi aux niveaux » (niveaux du plan hors `level`, plus ceux
  // que la zone porte déjà même hors availableLevels), appliquées par un bouton (un geste, une entrée ⏪).
  // "" hors multi-niveau ou pendant un dessin (ktaNiveauxProposes), comme la liste « Niveau ». Zone jonction (type
  // `pente`) : ses deux niveaux à la place (_niveauxPenteHtml).
  function _niveauxZoneHtml() {
    const o = opts.convertir && opts.convertir.obj;
    if (!o || opts.convertir.famille !== "zones" || typeof window.ktaNiveauxProposes !== "function") return "";
    if (o.type === "pente") return _niveauxPenteHtml(o);
    const lvl = Number.isInteger(o.level) ? o.level : 0;
    const proposes = window.ktaNiveauxProposes(lvl);
    if (!proposes) return "";
    const portes = (typeof window.ktaNiveauxObjet === "function") ? window.ktaNiveauxObjet(o) : [lvl];
    const autres = proposes.concat(portes).filter(function(n, i, a) { return n !== lvl && a.indexOf(n) === i; })
      .sort(function(a, b) { return a - b; });
    if (!autres.length) return "";
    return '<div class="kta-note-popup-niveaux-zone">' +
             '<div class="kta-note-popup-niveaux-zone-titre">' + _esc(window.I18n.t("niveauxZone.label")) + '</div>' +
             '<div class="kta-note-popup-niveaux-zone-cases">' +
               autres.map(function(n) {
                 return '<label class="kta-note-popup-niveaux-zone-case">' +
                          '<input type="checkbox" value="' + n + '"' +
                            (portes.indexOf(n) >= 0 ? " checked" : "") + '>' +
                          '<span>' + _esc(window.ktaFormatNiveau(n)) + '</span>' +
                        '</label>';
               }).join("") +
             '</div>' +
             '<div class="kta-popup-actions kta-note-popup-actions">' +
               '<button class="kta-popup-btn kta-note-popup-niveaux-zone-appliquer" type="button">' +
                 _esc(window.I18n.t("niveauxZone.appliquer")) +
               '</button>' +
             '</div>' +
           '</div>';
  }

  // Sol relevé / sol abaissé (zone `masse-sol`) : fiche en étapes, en tête de la fiche.
  //   1. sens : ⬆ Relevé / ⬇ Abaissé (le signe de `comble`, absent = ½) ;
  //   2. crans ¼ ½ ¾, leurs mètres dessous (hauteur du niveau : styleResolver.js > ktaMetresComble), « Jusqu'en bas »
  //      côté abaissé (le sol débouche sur le niveau du dessous : `debouche`, proposé seulement si le plan DÉCLARE
  //      un niveau dessous, masseSol.js > niveauDessous) et « Autre » (part libre, signée ; ± collé au champ : le
  //      clavier décimal d'un téléphone n'a pas de « − » ; ✓ ou Entrée valide) ;
  //   3. ce qui découle du choix : la sorte (relevé), « Itinéraire par ce trou » (débouché) et « Pentes », repliés.
  // ⚠️ contrat (décision produit) : un sens, un cran ou « Jusqu'en bas » s'APPLIQUE au toucher (un geste, une entrée
  // ⏪ : KtaConvertir.changerComble / changerDebouche), la fiche reste ouverte (ktaRouvrirFicheZone). Une part ≥ 1
  // propose de passer en Comblé. Lecture seule (zone embarquée, plan en lecture) : les valeurs seules.
  function _combleHtml() {
    const o = (opts.convertir && opts.convertir.obj) || opts.objet;
    if (!o || o.type !== "masse-sol" || typeof window.ktaCombleZone !== "function") return "";
    const v = window.ktaCombleZone(o), t = function (c, p) { return window.I18n.t(c, p); };
    const metres = '<div class="kta-note-popup-comble-metres">' + _esc(_texteMetresComble(o, v)) + '</div>';
    if (!opts.convertir || mode === "readonly") {
      const ne = typeof window.ktaMasseNonExploitee === "function" && window.ktaMasseNonExploitee(o);
      return '<div class="kta-note-popup-comble"><span class="kta-note-popup-comble-titre">' +
             _esc(t("masseSol.label")) + '</span> <strong>' + _esc(window.ktaTexteComble(v)) +
             '</strong>' + (ne ? '<div class="kta-note-popup-nature-lue">' +
               _esc(t("masseSol.nature.nonExploitee")) + '</div>' : "") +
             metres + _deboucheHtml(o, false) + _rampesHtml(o, false) + '</div>';
    }
    const M = window.KtaMasseSol, bas = v < 0, a = Math.abs(v), crans = [0.25, 0.5, 0.75];
    const nv = typeof window.ktaNiveauxObjet === "function" ? window.ktaNiveauxObjet(o) : [0];
    const dessous = bas && M && typeof M.niveauDessous === "function" && nv.length === 1 ? M.niveauDessous(nv[0])
      : null;
    const jusquEnBas = bas && o.debouche === true && dessous !== null;
    const autre = !jusquEnBas && crans.indexOf(a) < 0;
    const sens = function (val, ico, cle, coche) {
      return '<label class="kta-sol-sens-option"><input type="radio" name="kta-sens" value="' + val + '"' +
             (coche ? " checked" : "") + '><span>' + window.ktaIcone(ico) + ' ' + _esc(t(cle)) + '</span></label>';
    };
    const cran = function (val, gros, petit, coche) {
      return '<label class="kta-note-popup-comble-cran"><input type="radio" name="kta-comble" value="' + val + '"' +
             (coche ? " checked" : "") + '><span class="kta-sol-cran"><strong>' + _esc(gros) + '</strong>' +
             (petit ? '<small>' + _esc(petit) + '</small>' : "") + '</span></label>';
    };
    const metresCran = function (c) {
      return t("masseSol.cran.metres", { m: window.formatDistance(Math.abs(window.ktaMetresComble(o, c).m), 1) });
    };
    return '<div class="kta-note-popup-comble kta-sol" data-kta-sens="' + (bas ? "abaisse" : "releve") + '">' +
             '<div class="kta-sol-sens" role="radiogroup" aria-label="' + _esc(t("masseSol.sens.titre")) + '">' +
               sens("releve", "m-sol-releve", "masseSol.sens.releve", !bas) +
               sens("abaisse", "m-sol-abaisse", "masseSol.sens.abaisse", bas) +
             '</div>' +
             '<span class="kta-note-popup-comble-titre">' +
               _esc(t(bas ? "masseSol.profondeur" : "masseSol.hauteur")) + '</span>' +
             '<div class="kta-note-popup-comble-crans">' +
               crans.map(function (c) {
                 return cran(bas ? -c : c, window.ktaTexteComble(c), metresCran(c), !jusquEnBas && c === a);
               }).join("") +
               (dessous !== null ? cran("debouche", t("masseSol.cran.jusquEnBas"),
                 t("masseSol.cran.jusquEnBasVers", { niveau: window.ktaFormatNiveau(dessous) }), jusquEnBas) : "") +
               cran("autre", t("masseSol.autre"), "", autre) +
             '</div>' +
             '<div class="kta-sol-autre"' + (autre ? "" : " hidden") + '>' +
               '<input class="kta-note-popup-comble-autre" type="text" inputmode="decimal" size="4" value="' +
                 (autre ? _esc(window.ktaTexteComble(v)) : "") + '" aria-label="' +
                 _esc(t("masseSol.autreAide")) + '" title="' + _esc(t("masseSol.autreAide")) + '">' +
               '<button class="kta-popup-btn kta-note-popup-comble-signe" type="button" title="' +
                 _esc(t("masseSol.signe")) + '" aria-label="' + _esc(t("masseSol.signe")) + '">±</button>' +
               '<button class="kta-popup-btn kta-sol-autre-valider" type="button" title="' +
                 _esc(t("masseSol.autreValider")) + '" aria-label="' + _esc(t("masseSol.autreValider")) + '">' +
                 window.ktaIcone("check") + '</button>' +
             '</div>' + metres + _natureHtml(o, v) + _deboucheHtml(o, true) + _rampesHtml(o, true) +
           '</div>';
  }
  // Sol abaissé qui débouche : ce que la géométrie donne (masseSol.js > releveDessous) — « Rejoint le niveau… » si
  // quelque chose est relevé au niveau du dessous sous le contour, sinon l'avertissement du puits borgne (le trou
  // s'arrête dans la roche) — puis la ligne repliée « Itinéraire par ce trou » : état du raccord en résumé (tracé
  // jonction ou POI de passage : masseSol.js > raccordDebouche), détail et « Proposer un raccord » dedans
  // (zones.js > ktaProposerRaccordDebouche : aperçu, puis validation). "" si la zone ne débouche pas (masseSol.js >
  // debouche : part positive, plan à un niveau, zone sur plusieurs niveaux, aucun niveau dessous).
  function _deboucheHtml(o, edit) {
    const M = window.KtaMasseSol, d = M && typeof M.debouche === "function" ? M.debouche(o) : null;
    if (!d) return "";
    const t = function (c, p) { return window.I18n.t(c, p); };
    const prof = d.profondeur > 0 ? window.formatDistance(d.profondeur, 1) : "";
    const lien = M.raccordDebouche(o), raccord = !!lien;
    // Raccord par un POI de passage posé dans le contour (masseSol.js > poiRaccord), pas par un tracé jonction.
    const parPoi = raccord && Array.isArray(lien.tags) && window.KtaPoiJonction
      ? window.KtaPoiJonction.moyen(String(lien.tags[0] || "")) : null;
    const borgne = typeof M.releveDessous === "function" && M.releveDessous(o) === false;
    const atteint = '<div class="kta-note-popup-debouche-etat' + (borgne ? " kta-note-popup-debouche-alerte" : "") +
      '"' + (borgne ? ' data-kta-borgne="1"' : "") + '>' +
      _esc(borgne ? t("masseSol.debouche.borgne", { niveau: window.ktaFormatNiveau(d.dessous) })
        : t("masseSol.debouche.atteint", { niveau: window.ktaFormatNiveau(d.dessous), m: prof })) + '</div>';
    const etatRaccord = '<div class="kta-note-popup-debouche-etat' +
      (raccord ? "" : " kta-note-popup-debouche-alerte") + '">' +
      _esc(parPoi ? t("masseSol.debouche.raccordPoi", { moyen: t("vue3d.moyen." + parPoi) })
        : t(raccord ? "masseSol.debouche.raccordOk" : "masseSol.debouche.raccordAucun")) + '</div>';
    if (!edit) return '<div class="kta-note-popup-debouche">' + atteint + etatRaccord + '</div>';
    return '<div class="kta-note-popup-debouche">' + atteint +
      '<details class="kta-sol-pli" data-kta-pli="raccord"' + (_pliOuvert(o, "raccord") ? " open" : "") + '>' +
        '<summary><span>' + _esc(t("masseSol.pli.raccord")) + '</span><span class="kta-sol-pli-etat' +
          (raccord ? "" : " kta-note-popup-debouche-alerte") + '">' +
          (raccord ? "" : window.ktaIcone("triangle-alert") + ' ') +
          _esc(t(raccord ? "masseSol.pli.raccordOk" : "masseSol.pli.raccordAucun")) + '</span></summary>' +
        etatRaccord +
        (raccord ? "" : '<div class="kta-popup-actions kta-note-popup-actions">' +
          '<button class="kta-popup-btn kta-note-popup-debouche-proposer" type="button">' +
          _esc(t("masseSol.debouche.proposer")) + '</button></div>') +
      '</details></div>';
  }
  // Lignes repliées de la fiche d'un sol (« Itinéraire par ce trou », « Pentes ») : ouvertes par l'utilisateur, elles
  // le restent quand la fiche du MÊME objet est rouverte après un geste (utils.js > _plisFicheSol).
  function _pliOuvert(o, nom) { return !!o && !!o.uid && _plisFicheSol.uid === o.uid && !!_plisFicheSol[nom]; }
  // Profondeur d'une eau (zone `eau`) : crans nommés (styleResolver.js > KTA_CRANS_EAU) et « Inconnue » (champ
  // absent), appliqués au choix (KtaConvertir.changerProfondeurEau, une entrée ⏪), la fiche reste ouverte ; puis ses
  // pentes posées, la ligne repliée du sol abaissé (_rampesHtml). Lecture seule : le cran s'il est connu, le nombre
  // de pentes s'il y en a, rien sinon.
  function _eauHtml() {
    const o = (opts.convertir && opts.convertir.obj) || opts.objet;
    if (!o || o.type !== "eau" || typeof window.ktaProfondeurEau !== "function") return "";
    const cran = window.ktaProfondeurEau(o), t = function (c) { return window.I18n.t(c); };
    if (!opts.convertir || mode === "readonly") {
      const pentes = window.KtaMasseSol && window.KtaMasseSol.rampesValides(o).length ? _rampesHtml(o, false) : "";
      const lu = cran ? '<span class="kta-note-popup-comble-titre">' + _esc(t("eau.profondeur.titre")) +
        '</span><div class="kta-note-popup-eau-lue">' + _esc(t("eau.cran." + cran)) + '</div>' : "";
      return cran || pentes ? '<div class="kta-note-popup-eau">' + lu + pentes + '</div>' : "";
    }
    const radio = function (val, coche) {
      return '<label class="kta-note-popup-nature-option"><input type="radio" name="kta-eau" value="' + val + '"' +
             (coche ? " checked" : "") + '><span>' + _esc(t("eau.cran." + val)) + '</span></label>';
    };
    return '<div class="kta-note-popup-eau">' +
             '<span class="kta-note-popup-comble-titre">' + _esc(t("eau.profondeur.titre")) + '</span>' +
             '<div class="kta-note-popup-nature-choix" role="radiogroup" aria-label="' +
               _esc(t("eau.profondeur.titre")) + '">' +
               radio("inconnue", !cran) +
               window.KTA_CRANS_EAU.map(function (c) { return radio(c, c === cran); }).join("") +
             '</div>' + (window.KtaMasseSol ? _rampesHtml(o, true) : "") + '</div>';
  }
  // Sorte d'une masse au sol : Remblai (défaut) / Masse non exploitée, appliquée au choix (KtaConvertir.changerNature,
  // une entrée ⏪), la fiche reste ouverte. ⚠️ Cachée pour une part négative (sol abaissé : le champ n'a pas de sens).
  function _natureHtml(o, v) {
    const ne = typeof window.ktaMasseNonExploitee === "function" && window.ktaMasseNonExploitee(o);
    const radio = function (val, cle, coche) {
      return '<label class="kta-note-popup-nature-option"><input type="radio" name="kta-nature" value="' + val +
             '"' + (coche ? " checked" : "") + '><span>' + _esc(window.I18n.t(cle)) + '</span></label>';
    };
    return '<div class="kta-note-popup-nature"' + (v > 0 ? "" : " hidden") + '>' +
             '<span class="kta-note-popup-comble-titre">' + _esc(window.I18n.t("masseSol.nature.titre")) +
             '</span><div class="kta-note-popup-nature-choix">' +
               radio("remblai", "masseSol.nature.remblai", !ne) +
               radio("non-exploitee", "masseSol.nature.nonExploitee", ne) +
             '</div></div>';
  }
  // Pentes (rampes) d'une masse au sol ou d'une eau, ligne repliée « Pentes (n) » : dedans, une ligne par bord bas
  // (« Pente 1 — monte vers ↗ », une eau : « descend vers »), ✕ pour la retirer, « Placer une pente » (zones.js >
  // ktaArmerRampe) ; sans pente, la pleine hauteur (une eau : la berge douce) est rappelée ; avec, une eau rappelle
  // ses autres bords à pic. Textes de l'eau : masseSol.js > clePente. Lecture seule : le nombre.
  // Sens de la montée d'une rampe (bord bas `b`) en flèche, dans le repère du plan (haut de l'image = ↑).
  function _sensRampe(o, b) {
    const sc = Number(window.APP_CONFIG && window.APP_CONFIG.scale) || 1;
    const r = (window.KtaMasseSol ? window.KtaMasseSol.rampes(o, sc) : []).filter(function (q) {
      return q.bord === b;
    })[0];
    if (!r) return "";
    const k = Math.round(((Math.atan2(r.nx, -r.nz) * 180 / Math.PI) + 360) % 360 / 45) % 8;
    return ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"][k];
  }
  function _rampesHtml(o, edit) {
    const M = window.KtaMasseSol, bords = M ? M.rampesValides(o) : [];
    const cle = function (k) { return M ? M.clePente(o, k) : "masseSol.rampe." + k; };
    const titre = '<span class="kta-note-popup-comble-titre">' + _esc(window.I18n.t("masseSol.rampe.titre")) +
      '</span>';
    const vide = '<div class="kta-note-popup-comble-metres">' + _esc(window.I18n.t(cle("aucune"))) + '</div>';
    // Eau à pentes posées : ses autres bords sont à pic (vue3dEau.js, contrat EAU).
    const pic = o.type === "eau" && bords.length
      ? '<div class="kta-note-popup-comble-metres">' + _esc(window.I18n.t(cle("aPic"))) + '</div>' : "";
    if (!edit) {
      return '<div class="kta-note-popup-rampes">' + titre + ' <strong>' + bords.length + '</strong></div>';
    }
    const croix = typeof window.ktaIcone === "function" ? window.ktaIcone("x") : "";
    return '<details class="kta-sol-pli kta-note-popup-rampes" data-kta-pli="pentes"' +
      (_pliOuvert(o, "pentes") ? " open" : "") + '><summary><span>' +
      _esc(window.I18n.t("masseSol.pli.pentes", { n: bords.length })) + '</span></summary>' +
      (bords.length ? pic + bords.map(function (b, i) {
        const lib = window.I18n.t(cle("ligne"), { n: i + 1, sens: _sensRampe(o, b) });
        const r = (o.rampes || []).filter(function (q) { return q && q.bord === b; })[0], aFin = !!(r && r.fin);
        // Fin : la poser ou la déplacer (un toucher), la retirer (la pente va alors jusqu'au bout de la zone).
        return '<div class="kta-note-popup-rampe"><span>' + _esc(lib) +
          (aFin ? ' <span class="kta-tx-muted">' + _esc(window.I18n.t("masseSol.rampe.avecFin")) + '</span>' : "") +
          '</span><span class="kta-note-popup-rampe-boutons">' +
          '<button class="kta-popup-btn kta-note-popup-rampe-fin" type="button" data-bord="' + b + '">' +
          _esc(window.I18n.t(aFin ? "masseSol.rampe.finDeplacer" : "masseSol.rampe.finPlacer")) + '</button>' +
          (aFin ? '<button class="kta-popup-btn kta-note-popup-rampe-sansfin" type="button" data-bord="' + b + '">' +
            _esc(window.I18n.t(cle("finRetirer"))) + '</button>' : "") +
          '<button class="kta-popup-btn kta-note-popup-rampe-retirer" type="button" data-bord="' + b + '" title="' +
          _esc(window.I18n.t("masseSol.rampe.retirer")) + '" aria-label="' +
          _esc(window.I18n.t("masseSol.rampe.retirer")) + ' ' + _esc(lib) + '">' + croix + '</button></span></div>';
      }).join("") : vide) +
      '<div class="kta-popup-actions kta-note-popup-actions">' +
        '<button class="kta-popup-btn kta-note-popup-rampe-placer" type="button">' +
          _esc(window.I18n.t("masseSol.rampe.placer")) + '</button>' +
      '</div></details>';
  }
  function _texteMetresComble(o, v) {
    const mh = window.ktaMetresComble(o, v);
    const f = function (x) { return window.formatDistance(x, 1); };
    // Sol abaissé qui débouche : sa profondeur est le dénivelé jusqu'au sol du dessous.
    const db = v < 0 && window.KtaMasseSol && typeof window.KtaMasseSol.debouche === "function" &&
      window.KtaMasseSol.debouche(o);
    if (db && db.profondeur > 0 && window.KtaMasseSol.releveDessous(o) !== false) {
      return window.I18n.t("masseSol.metresDebouche", { m: f(db.profondeur) });
    }
    if (mh.m < 0) return window.I18n.t("masseSol.metresBas", { m: f(-mh.m), h: f(mh.h) });
    if (typeof window.ktaMasseNonExploitee === "function" && window.ktaMasseNonExploitee(o)) {
      return window.I18n.t("masseSol.metresNe", { m: f(mh.m), h: f(mh.h) });
    }
    return window.I18n.t("masseSol.metres", { m: f(mh.m), h: f(mh.h) });
  }

  // Zone jonction (type `pente`) : « Du niveau » (`level`) et « Au niveau » (l'autre), appliqués ensemble par un
  // bouton (KtaConvertir.changerNiveauxPente : un geste, une entrée ⏪). Sans tracé jonction qui la traverse entre
  // ses deux niveaux (galerieEmprise.js > penteDeZone : une seule règle avec la 3D), la fiche le dit et propose
  // « Tracer la jonction » (interfaceConfig.js > ktaTracerJonction, niveaux de la zone pré-remplis).
  function _niveauxPenteHtml(o) {
    if (typeof window.ktaOptionsNiveauHtml !== "function") return "";
    const nv = (typeof window.ktaNiveauxObjet === "function") ? window.ktaNiveauxObjet(o) : [];
    const de = Number.isInteger(o.level) ? o.level : 0;
    const autre = nv.filter(function(n) { return n !== de; });
    const vers = autre.length ? autre[autre.length - 1] : de;
    const optDe = window.ktaOptionsNiveauHtml(de), optVers = window.ktaOptionsNiveauHtml(vers);
    if (!optDe || !optVers) return "";
    const G = window.KtaGalerie;
    const sansTrace = autre.length > 0 && !!G && typeof G.penteDeZone === "function" && !G.penteDeZone(o);
    let avis = "";
    if (!autre.length) avis = window.I18n.t("zoneJonction.unNiveau");
    else if (sansTrace) avis = window.I18n.t("zoneJonction.sansTrace");
    return '<div class="kta-note-popup-jonction kta-note-popup-pente">' +
             '<label class="kta-note-popup-niveau-ligne">' +
               '<span>' + _esc(window.I18n.t("zoneJonction.de")) + '</span>' +
               '<select class="kta-note-popup-jct-niveau kta-note-popup-pente-de">' + optDe + '</select>' +
             '</label>' +
             '<label class="kta-note-popup-niveau-ligne">' +
               '<span>' + _esc(window.I18n.t("zoneJonction.vers")) + '</span>' +
               '<select class="kta-note-popup-jct-niveau kta-note-popup-pente-vers">' + optVers + '</select>' +
             '</label>' +
             '<div class="kta-popup-actions kta-note-popup-actions">' +
               '<button class="kta-popup-btn kta-note-popup-pente-appliquer" type="button">' +
                 _esc(window.I18n.t("zoneJonction.appliquer")) +
               '</button>' +
             '</div>' +
             '<div class="kta-note-popup-jct-statut kta-tx-err" hidden></div>' +
             (avis ? '<div class="kta-note-popup-zone-jonction-avis" role="status">' + _esc(avis) + '</div>' : "") +
             (sansTrace
               ? '<div class="kta-popup-actions kta-note-popup-actions">' +
                   '<button class="kta-popup-btn kta-note-popup-pente-tracer" type="button" data-de="' + de +
                     '" data-vers="' + vers + '">' + _esc(window.I18n.t("zoneJonction.tracer")) + '</button>' +
                 '</div>'
               : "") +
           '</div>';
  }

  // Fiche d'une jonction (`opts.jonction`) : deux listes « Départ » (premier point, fromLevel) et « Arrivée » (dernier
  // point, toLevel), appliquées ensemble par un bouton (un geste, une entrée ⏪). Chaque liste garde le niveau actuel
  // de son bout même hors availableLevels (ktaNiveauxProposes) ; "" hors multi-niveau ou pendant un dessin.
  function _niveauxJonctionHtml() {
    const o = opts.convertir && opts.convertir.obj;
    if (!o || typeof window.ktaOptionsNiveauHtml !== "function") return "";
    const de = window.ktaOptionsNiveauHtml(Number.isInteger(o.fromLevel) ? o.fromLevel : 0);
    const vers = window.ktaOptionsNiveauHtml(Number.isInteger(o.toLevel) ? o.toLevel : 0);
    if (!de || !vers) return "";
    return '<div class="kta-note-popup-jonction">' +
             '<label class="kta-note-popup-niveau-ligne">' +
               '<span>' + _esc(window.I18n.t("jonctionFiche.de")) + '</span>' +
               '<select class="kta-note-popup-jct-niveau kta-note-popup-jct-de">' + de + '</select>' +
             '</label>' +
             '<label class="kta-note-popup-niveau-ligne">' +
               '<span>' + _esc(window.I18n.t("jonctionFiche.vers")) + '</span>' +
               '<select class="kta-note-popup-jct-niveau kta-note-popup-jct-vers">' + vers + '</select>' +
             '</label>' +
             '<div class="kta-popup-actions kta-note-popup-actions">' +
               '<button class="kta-popup-btn kta-note-popup-jct-appliquer" type="button">' +
                 _esc(window.I18n.t("jonctionFiche.appliquer")) +
               '</button>' +
             '</div>' +
             '<div class="kta-note-popup-jct-statut kta-tx-err" hidden></div>' +
           '</div>';
  }

  function _renderPopupHtml() {
    const current = getDescr() || "";
    if (mode === "readonly") {
      // pas de textarea ; message explicite si pas de note (l'appelant filtre normalement en amont)
      const corps = current
        ? '<div class="kta-note-popup-readonly-text">' + _esc(current) + '</div>'
        : '<div class="kta-note-popup-readonly-empty"><em>' + _esc(window.I18n.t("utils.note.empty")) + '</em></div>';
      const _uidLu = opts.convertir && opts.convertir.obj && opts.convertir.obj.uid;   // « créé par », historique
      return '<div class="kta-popup-point kta-note-popup kta-note-popup-readonly-mode"' +
               (_uidLu ? ' data-kta-uid="' + _esc(_uidLu).replace(/"/g, "&quot;") + '"' : "") + '>' +
               '<b>' + _titreHtml() + '</b>' +
               '<div class="kta-note-popup-readonly-label">' + _esc(window.I18n.t("utils.note.lectureSeule")) + '</div>' +
               corps + _combleHtml() + _eauHtml() +
             '</div>';
    }
    const _uid = opts.convertir && opts.convertir.obj && opts.convertir.obj.uid;
    return '<div class="kta-popup-point kta-note-popup"' + (_uid ? ' data-kta-uid="' + _esc(_uid).replace(/"/g, "&quot;") + '"' : "") + '>' +
             '<b>' + _titreHtml() + '</b>' +
             '<div class="kta-note-popup-wrap">' +
               _combleHtml() + _eauHtml() +
               '<textarea class="kta-note-popup-textarea" rows="4" ' +
                 'placeholder="' + _esc(window.I18n ? window.I18n.t("utils.note.placeholder") : "Note libre (multilignes possibles)…") + '">' +
                 _esc(current) +
               '</textarea>' +
               '<div class="kta-popup-actions kta-note-popup-actions">' +
                 '<button class="kta-popup-btn kta-popup-btn-aller kta-note-popup-save" type="button">' +
                   window.ktaIcone("save") + " " + _esc(window.I18n ? window.I18n.t("utils.note.save") : "Sauver la note") +
                 '</button>' +
                 // Reclasser l'objet : un vecteur SIG mal rangé (un front qui est une galerie) n'entre pas dans le graphe
                 // d'itinéraire, le Pathfinder ne lit que les tracés. La popup tient une référence directe sur l'objet.
                 // Jamais pour une jonction (décision produit) : ses niveaux se changent dans sa fiche.
                 (opts.convertir && !opts.jonction
                   ? '<button class="kta-popup-btn kta-note-popup-convertir" type="button">' +
                       window.ktaIcone("refresh-cw") + ' ' + window.I18n.t("convert.btn") +
                     '</button>'
                   : '') +
               '</div>' +
               (opts.jonction ? _niveauxJonctionHtml() : _niveauHtml() + _niveauxZoneHtml()) +
               // Supprimer : ligne séparée, classe danger (comme la popup d'un point, une action destructrice ne se
               // pose pas à côté de « Sauver »). `opts.convertir` = { famille, obj } sert aux DEUX boutons.
               (opts.convertir
                 ? '<div class="kta-popup-actions kta-popup-actions-danger kta-note-popup-actions">' +
                     '<button class="kta-popup-btn kta-popup-btn-delete kta-note-popup-supprimer" type="button">' +
                       window.ktaIcone("trash-2") + ' ' + window.I18n.t("convert.btnSuppr") +
                     '</button>' +
                   '</div>'
                 : '') +
               '<div class="kta-note-popup-status" style="display:none;"></div>' +
             '</div>' +
           '</div>';
  }

  // Fiche construite à l'OUVERTURE seulement (Leaflet appelle la fonction dans Popup.update, avant popupopen) : un rendu
  // de famille (changement de niveau, filtres) attache des milliers de fiches qu'on n'ouvrira pas ; les construire à
  // l'avance (HTML + liste des niveaux) coûtait ~1 s sur un relevé réel lourd. ⚠️ contrat : getContent() d'une fiche
  // de la carte rend cette FONCTION (l'appeler avec le layer pour avoir le HTML) ; l'hôte de la vue 3D (`horsCarte`)
  // reçoit toujours le HTML, il l'écrit lui-même aussitôt (vue3dInterface.js > _ouvrirFicheObjet).
  const _contenuFiche = function() { _majMode(); return _renderPopupHtml(); };
  layer.bindPopup(opts.horsCarte ? _renderPopupHtml() : _contenuFiche,
    window.KTA_POPUP_OPTS || { autoPan: true, closeButton: true });

  // popupopen : Leaflet le déclenche après l'injection DOM ; on rebranche le save à chaque ouverture.
  layer.on("popupopen", function(evt) {
    _majMode();
    // contenu re-rendu : la note a pu changer (undo/redo)
    // 🩸 Contenu remplacé seulement s'il a changé : setContent refait toute la mise en page de la fiche
    // (Leaflet > _updateLayout, une mise en page forcée du document) juste après celle de l'ouverture, et double le
    // temps du toucher sur un plan chargé. ⚠️ contrat : l'hôte de la fiche de la vue 3D (vue3dInterface.js > _ouvrirFicheObjet)
    // passe un faux popup SANS getContent : on y écrit toujours.
    // Contenu en fonction (fiche de la carte) : Leaflet vient de la construire, fraîche, rien à refaire.
    const pop = evt && evt.popup;
    const actuel = pop && typeof pop.getContent === "function" ? pop.getContent() : null;
    if (typeof actuel !== "function") {
      const fresh = _renderPopupHtml();
      if (pop && typeof pop.setContent === "function" && actuel !== fresh) pop.setContent(fresh);
    }
    if (mode === "readonly") return;
    setTimeout(function() {
      // 🩸 Cherché DANS la popup ouverte, jamais dans tout le document : la popup qu'on vient de quitter reste dans le
      // DOM le temps de son fondu (~200 ms) et passe AVANT dans l'ordre du document ; ses boutons recevraient les
      // écouteurs et ceux de la nouvelle fiche resteraient morts (clic d'un objet à l'autre).
      const racine = (evt && evt.popup && typeof evt.popup.getElement === "function" && evt.popup.getElement())
        || document;
      const popupRoot = racine.querySelector(".leaflet-popup-content .kta-note-popup");
      if (!popupRoot) return;
      // Endroit où la fiche est ouverte : elle s'y rouvre après un setteur qui re-rend la famille
      // (ktaRouvrirFicheZone).
      const _ficheLatLng = function() {
        try { const p = evt && evt.popup; return p && typeof p.getLatLng === "function" ? p.getLatLng() : null; }
        catch (er) { return null; }
      };
      const textarea = popupRoot.querySelector(".kta-note-popup-textarea");
      const saveBtn  = popupRoot.querySelector(".kta-note-popup-save");
      const convBtn  = popupRoot.querySelector(".kta-note-popup-convertir");
      if (convBtn && opts.convertir && window.KtaConvertir) {
        convBtn.addEventListener("click", function () {
          window.KtaConvertir.ouvrir(opts.convertir.famille, opts.convertir.obj);
        });
      }
      // 🗑️ Pas de confirmation (comme pour un point, Ctrl+Z rattrape) ; le toast le RAPPELLE.
      const supprBtn = popupRoot.querySelector(".kta-note-popup-supprimer");
      if (supprBtn && opts.convertir && window.KtaConvertir && window.KtaConvertir.supprimer) {
        supprBtn.addEventListener("click", function () {
          const ok = window.KtaConvertir.supprimer(opts.convertir.famille, opts.convertir.obj);
          // 🩸 Fermer la popup AVANT le rendu : le setteur re-rend toute la famille, le layer porteur est détruit
          // et une popup accrochée à un layer mort reste à l'écran.
          try { if (layer && layer.closePopup) layer.closePopup(); } catch(e) {}
          if (ok && window.OOMGuard && typeof window.OOMGuard.showToast === "function") {
            window.OOMGuard.showToast(window.I18n.t("convert.toastSuppr"), "info");
          }
        });
      }
      // Niveau : appliqué au choix, comme un bouton de Convertir. 🩸 Popup fermée AVANT le setteur : il re-rend la
      // famille, le layer porteur est détruit et une popup accrochée à un layer mort resterait à l'écran.
      const nivSel = popupRoot.querySelector(".kta-note-popup-niveau");
      if (nivSel && opts.convertir && window.KtaConvertir && window.KtaConvertir.changerNiveau) {
        nivSel.addEventListener("change", function () {
          const n = Number.parseInt(nivSel.value, 10);
          try { if (layer && layer.closePopup) layer.closePopup(); } catch(e) {}
          if (window.KtaConvertir.changerNiveau(opts.convertir.famille, opts.convertir.obj, n)
              && typeof window.ktaSignalerNiveauObjet === "function") {
            window.ktaSignalerNiveauObjet(n);
          }
        });
      }
      // Niveaux d'une zone : popup fermée AVANT le setteur, pour la même raison que la liste « Niveau ».
      const nzBtn = popupRoot.querySelector(".kta-note-popup-niveaux-zone-appliquer");
      if (nzBtn && opts.convertir && window.KtaConvertir && window.KtaConvertir.changerNiveauxZone) {
        nzBtn.addEventListener("click", function () {
          const autres = Array.prototype.slice.call(
            popupRoot.querySelectorAll(".kta-note-popup-niveaux-zone-cases input:checked"))
            .map(function(cb) { return Number.parseInt(cb.value, 10); });
          try { if (layer && layer.closePopup) layer.closePopup(); } catch(e) {}
          if (window.KtaConvertir.changerNiveauxZone(opts.convertir.obj, autres)
              && window.OOMGuard && typeof window.OOMGuard.showToast === "function") {
            const nv = window.ktaNiveauxObjet({ level: opts.convertir.obj.level, niveaux: autres });
            window.OOMGuard.showToast(window.I18n.t("niveauxZone.toast",
              { liste: nv.map(window.ktaFormatNiveau).join(", ") }), "success");
          }
        });
      }
      // Sol relevé / abaissé : sens, cran et « Jusqu'en bas » appliqués au toucher (un geste, une entrée ⏪), fiche
      // rouverte au même endroit (le setteur re-rend la famille : popup fermée AVANT, comme la liste « Niveau »).
      // ⚠️ contrat (décision produit) : jamais de fermeture muette. Saisie illisible, nulle ou sous −1 (sol abaissé
      // de plus d'une hauteur de niveau), plan en lecture seule : refus dit DANS la fiche, qui reste ouverte ;
      // setteur qui refuse : fiche rouverte et raison dite. Une part ≥ 1 propose Comblé (un remblai jusqu'au ciel
      // EST un Comblé).
      // Fiche gardée ouverte après un geste. Sur la carte : rouverte sur la nouvelle couche (ktaRouvrirFicheZone).
      // ⚠️ contrat : hébergée par la vue 3D (`horsCarte`, vue3dInterface.js > _ouvrirFicheObjet), il n'y a pas de couche à
      // retrouver et rien ne doit s'ouvrir sur la carte cachée dessous : la fiche n'est pas fermée, son hôte la
      // réécrit sur place (`emettre("popupopen")` rejoue ce gestionnaire : contenu et écouteurs neufs).
      const _surPlace = !!opts.horsCarte && !!layer && typeof layer.emettre === "function";
      const _garderOuverte = function (obj, ll) {
        if (_surPlace) { try { layer.emettre("popupopen", evt); } catch (e) { /* fiche refermée par la vue */ } }
        else window.ktaRouvrirFicheZone(obj, ll);
      };
      const solBloc = popupRoot.querySelector(".kta-sol");
      if (solBloc && opts.convertir && window.KtaConvertir && window.KtaConvertir.changerComble) {
        const obj = opts.convertir.obj;
        const cbAutre = solBloc.querySelector(".kta-note-popup-comble-autre");
        const blocAutre = solBloc.querySelector(".kta-sol-autre");
        const statut = popupRoot.querySelector(".kta-note-popup-status");
        const dire = function (texte) { if (statut) { statut.textContent = texte; statut.style.display = ""; } };
        const toast = function (cle, params, type, o2) {
          if (window.OOMGuard && typeof window.OOMGuard.showToast === "function") {
            window.OOMGuard.showToast(window.I18n.t(cle, params), type, o2);
          }
        };
        const actuelle = function () { return window.ktaCombleZone(obj); };
        const ecrire = function (setteur, cle, params) {
          if (typeof window.ktaEditionRefusee === "function" && window.ktaEditionRefusee(true)) {
            dire(window.I18n.t("masseSol.debouche.lectureSeule"));
            return;
          }
          const ll = _ficheLatLng();
          if (!_surPlace) { try { if (layer && layer.closePopup) layer.closePopup(); } catch(e) {} }
          if (setteur()) toast(cle, params, "success");
          else toast("masseSol.debouche.refus", undefined, "warn", { important: true });
          _garderOuverte(obj, ll);
        };
        // Part `v` écrite ; un sol qui débouchait ne débouche plus (même entrée ⏪).
        const appliquerPart = function (v) {
          if (!Number.isFinite(v) || v === 0 || v < -1) {
            dire(window.I18n.t(Number.isFinite(v) && v < -1 ? "masseSol.tropBas" : "masseSol.invalide"));
            return;
          }
          if (v >= 1) {
            if (typeof window.ktaConfirm !== "function") return;
            try { if (layer && layer.closePopup) layer.closePopup(); } catch(e) {}
            window.ktaConfirm(window.I18n.t("masseSol.versComble.texte"), {
              titre: window.I18n.t("masseSol.versComble.titre"),
              okLabel: window.I18n.t("masseSol.versComble.oui"),
              cancelLabel: window.I18n.t("masseSol.versComble.non")
            }).then(function (ok) {
              if (ok) window.KtaConvertir.convertir("zones", obj, "zones", "remblais");
            });
            return;
          }
          if (v === actuelle() && obj.debouche !== true && obj.comble !== undefined) return;
          ecrire(function () { return window.KtaConvertir.changerComble(obj, v, false); },
            v < 0 ? "masseSol.toastBas" : "masseSol.toast", { part: window.ktaTexteComble(Math.abs(v)) });
        };
        const lireAutre = function () {
          return Number(String(cbAutre ? cbAutre.value : "").trim().replace(",", ".").replace("−", "-"));
        };
        // Sens : la même part, de l'autre côté du sol (un sol qui débouchait reprend sa part saisie).
        solBloc.querySelectorAll('input[name="kta-sens"]').forEach(function (r) {
          r.addEventListener("change", function () {
            if (!r.checked) return;
            const a = Math.abs(actuelle());
            appliquerPart(r.value === "abaisse" ? -a : a);
          });
        });
        solBloc.querySelectorAll('input[name="kta-comble"]').forEach(function (r) {
          r.addEventListener("change", function () {
            if (!r.checked) return;
            if (blocAutre) blocAutre.hidden = r.value !== "autre";
            if (r.value === "autre") {
              // Sol abaissé : « − » posé d'avance, prêt à recevoir les chiffres.
              if (cbAutre && !cbAutre.value && solBloc.dataset.ktaSens === "abaisse") cbAutre.value = "−";
              if (cbAutre) cbAutre.focus();
              return;
            }
            if (r.value === "debouche") {
              ecrire(function () { return window.KtaConvertir.changerDebouche(obj, true); },
                "masseSol.debouche.toastOui");
              return;
            }
            appliquerPart(Number(r.value));
          });
        });
        // ± : inverse le signe de la saisie libre (champ vide : « − » posé) ; le champ garde la main, donc le
        // clavier numérique. ✓ ou Entrée : la saisie est appliquée.
        const cbSigne = solBloc.querySelector(".kta-note-popup-comble-signe");
        if (cbSigne && cbAutre) {
          cbSigne.addEventListener("click", function () {
            const t = String(cbAutre.value || "").trim();
            cbAutre.value = /^[-−]/.test(t) ? t.replace(/^[-−]\s*/, "") : "−" + t;
            cbAutre.focus();
          });
        }
        const cbValider = solBloc.querySelector(".kta-sol-autre-valider");
        if (cbValider) cbValider.addEventListener("click", function () { appliquerPart(lireAutre()); });
        if (cbAutre) {
          cbAutre.addEventListener("keydown", function (ev) {
            if (ev.key !== "Enter") return;
            ev.preventDefault();
            appliquerPart(lireAutre());
          });
        }
        // Lignes repliées : l'état ouvert suit l'objet d'un geste à l'autre ; la fiche, plus haute, reste à l'écran.
        solBloc.querySelectorAll("details.kta-sol-pli").forEach(function (d) {
          d.addEventListener("toggle", function () {
            if (_plisFicheSol.uid !== obj.uid) { _plisFicheSol.uid = obj.uid; _plisFicheSol.raccord = false;
              _plisFicheSol.pentes = false; }
            _plisFicheSol[d.dataset.ktaPli] = d.open;
            const pop = evt && evt.popup;
            try { if (d.open && pop && typeof pop._adjustPan === "function") pop._adjustPan(); } catch (e) {}
          });
        });
      }
      // Sorte d'un sol relevé : appliquée au choix ; popup fermée AVANT le setteur (il re-rend la famille), fiche
      // rouverte ensuite.
      popupRoot.querySelectorAll('.kta-note-popup-nature input[name="kta-nature"]').forEach(function (r) {
        if (!opts.convertir || !window.KtaConvertir || !window.KtaConvertir.changerNature) return;
        r.addEventListener("change", function () {
          if (!r.checked) return;
          const obj = opts.convertir.obj, ll = _ficheLatLng();
          if (!_surPlace) { try { if (layer && layer.closePopup) layer.closePopup(); } catch(e) {} }
          if (window.KtaConvertir.changerNature(obj, r.value) && window.OOMGuard &&
              typeof window.OOMGuard.showToast === "function") {
            const cle = r.value === "non-exploitee" ? "masseSol.nature.nonExploitee" : "masseSol.nature.remblai";
            window.OOMGuard.showToast(window.I18n.t("masseSol.nature.toast", { nature: window.I18n.t(cle) }),
              "success");
          }
          _garderOuverte(obj, ll);
        });
      });
      // Pentes d'une eau : sa ligne repliée garde son état ouvert d'un geste à l'autre, comme celle d'un sol.
      popupRoot.querySelectorAll(".kta-note-popup-eau details.kta-sol-pli").forEach(function (d) {
        const obj = opts.convertir && opts.convertir.obj;
        if (!obj) return;
        d.addEventListener("toggle", function () {
          if (_plisFicheSol.uid !== obj.uid) { _plisFicheSol.uid = obj.uid; _plisFicheSol.raccord = false;
            _plisFicheSol.pentes = false; }
          _plisFicheSol[d.dataset.ktaPli] = d.open;
          const pop = evt && evt.popup;
          try { if (d.open && pop && typeof pop._adjustPan === "function") pop._adjustPan(); } catch (e) {}
        });
      });
      // Profondeur d'une eau : comme la sorte d'un sol relevé (popup fermée avant le setteur, fiche rouverte).
      popupRoot.querySelectorAll('.kta-note-popup-eau input[name="kta-eau"]').forEach(function (r) {
        if (!opts.convertir || !window.KtaConvertir || !window.KtaConvertir.changerProfondeurEau) return;
        r.addEventListener("change", function () {
          if (!r.checked) return;
          const obj = opts.convertir.obj, ll = _ficheLatLng();
          if (!_surPlace) { try { if (layer && layer.closePopup) layer.closePopup(); } catch(e) {} }
          if (window.KtaConvertir.changerProfondeurEau(obj, r.value) && window.OOMGuard &&
              typeof window.OOMGuard.showToast === "function") {
            window.OOMGuard.showToast(window.I18n.t("eau.profondeur.toast",
              { cran: window.I18n.t("eau.cran." + r.value) }), "success");
          }
          _garderOuverte(obj, ll);
        });
      });
      const dbProposer = popupRoot.querySelector(".kta-note-popup-debouche-proposer");
      if (dbProposer && opts.convertir && typeof window.ktaProposerRaccordDebouche === "function") {
        dbProposer.addEventListener("click", function () {
          try { if (layer && layer.closePopup) layer.closePopup(); } catch(e) {}
          window.ktaProposerRaccordDebouche(opts.convertir.obj);
        });
      }
      // Pentes d'une masse au sol ou d'une eau : « Placer une pente » arme le toucher du bord bas (zones.js >
      // ktaArmerRampe) ;
      // ✕ retire cette pente (une entrée ⏪), la fiche se ferme (la zone est redessinée).
      const rpPlacer = popupRoot.querySelector(".kta-note-popup-rampe-placer");
      if (rpPlacer && opts.convertir && typeof window.ktaArmerRampe === "function") {
        rpPlacer.addEventListener("click", function () {
          try { if (layer && layer.closePopup) layer.closePopup(); } catch(e) {}
          window.ktaArmerRampe(opts.convertir.obj);
        });
      }
      popupRoot.querySelectorAll(".kta-note-popup-rampe-fin").forEach(function (bt) {
        bt.addEventListener("click", function () {
          if (!opts.convertir || typeof window.ktaArmerFinRampe !== "function") return;
          try { if (layer && layer.closePopup) layer.closePopup(); } catch(e) {}
          window.ktaArmerFinRampe(opts.convertir.obj, Number(bt.dataset.bord));
        });
      });
      popupRoot.querySelectorAll(".kta-note-popup-rampe-sansfin").forEach(function (bt) {
        bt.addEventListener("click", function () {
          if (!opts.convertir || !window.KtaConvertir || !window.KtaConvertir.changerFinRampe) return;
          try { if (layer && layer.closePopup) layer.closePopup(); } catch(e) {}
          const ok = window.KtaConvertir.changerFinRampe(opts.convertir.obj, Number(bt.dataset.bord), null);
          if (ok && window.OOMGuard && typeof window.OOMGuard.showToast === "function") {
            const KMS = window.KtaMasseSol;
            window.OOMGuard.showToast(window.I18n.t(KMS ? KMS.clePente(opts.convertir.obj, "finRetiree")
              : "masseSol.rampe.finRetiree"), "success");
          }
        });
      });
      popupRoot.querySelectorAll(".kta-note-popup-rampe-retirer").forEach(function (bt) {
        bt.addEventListener("click", function () {
          if (!opts.convertir || !window.KtaConvertir || !window.KtaConvertir.retirerRampe) return;
          try { if (layer && layer.closePopup) layer.closePopup(); } catch(e) {}
          if (window.KtaConvertir.retirerRampe(opts.convertir.obj, Number(bt.dataset.bord)) && window.OOMGuard &&
              typeof window.OOMGuard.showToast === "function") {
            window.OOMGuard.showToast(window.I18n.t("masseSol.rampe.retiree"), "success");
          }
        });
      });
      // Niveaux d'une zone jonction : deux niveaux identiques refusés DANS la fiche, comme pour un tracé jonction.
      const penteBtn = popupRoot.querySelector(".kta-note-popup-pente-appliquer");
      if (penteBtn && opts.convertir && window.KtaConvertir && window.KtaConvertir.changerNiveauxPente) {
        penteBtn.addEventListener("click", function () {
          const de = Number.parseInt(popupRoot.querySelector(".kta-note-popup-pente-de").value, 10);
          const vers = Number.parseInt(popupRoot.querySelector(".kta-note-popup-pente-vers").value, 10);
          if (de === vers) {
            const statut = popupRoot.querySelector(".kta-note-popup-jct-statut");
            if (statut) {
              statut.textContent = window.I18n.t("zoneJonction.memeNiveau");
              statut.hidden = false;
            }
            return;
          }
          try { if (layer && layer.closePopup) layer.closePopup(); } catch(e) {}
          if (window.KtaConvertir.changerNiveauxPente(opts.convertir.obj, de, vers)
              && window.OOMGuard && typeof window.OOMGuard.showToast === "function") {
            window.OOMGuard.showToast(window.I18n.t("zoneJonction.toast",
              { de: window.ktaFormatNiveau(de), vers: window.ktaFormatNiveau(vers) }), "success");
          }
        });
      }
      // « Tracer la jonction » : la fiche se ferme, le mode tracé jonction s'arme avec les niveaux de la zone.
      const tracerBtn = popupRoot.querySelector(".kta-note-popup-pente-tracer");
      if (tracerBtn && typeof window.ktaTracerJonction === "function") {
        tracerBtn.addEventListener("click", function () {
          const de = Number.parseInt(tracerBtn.getAttribute("data-de"), 10);
          const vers = Number.parseInt(tracerBtn.getAttribute("data-vers"), 10);
          try { if (layer && layer.closePopup) layer.closePopup(); } catch(e) {}
          const arme = window.ktaTracerJonction(de, vers);
          if (arme && window.OOMGuard && typeof window.OOMGuard.showToast === "function") {
            window.OOMGuard.showToast(window.I18n.t("zoneJonction.toastTracer",
              { de: window.ktaFormatNiveau(de), vers: window.ktaFormatNiveau(vers) }), "success");
          }
        });
      }
      const statusEl = popupRoot.querySelector(".kta-note-popup-status");
      // Niveaux d'une jonction : deux niveaux identiques sont refusés DANS la fiche (elle reste ouverte, rien n'est
      // écrit) ; sinon popup fermée AVANT le setteur, pour la même raison que la liste « Niveau ».
      const jctBtn = popupRoot.querySelector(".kta-note-popup-jct-appliquer");
      if (jctBtn && opts.jonction && opts.convertir && window.KtaConvertir && window.KtaConvertir.changerNiveauxJonction) {
        jctBtn.addEventListener("click", function () {
          const de = Number.parseInt(popupRoot.querySelector(".kta-note-popup-jct-de").value, 10);
          const vers = Number.parseInt(popupRoot.querySelector(".kta-note-popup-jct-vers").value, 10);
          if (de === vers) {
            const statut = popupRoot.querySelector(".kta-note-popup-jct-statut");
            if (statut) {
              statut.textContent = window.I18n.t("jonctionFiche.memeNiveau");
              statut.hidden = false;
            }
            return;
          }
          try { if (layer && layer.closePopup) layer.closePopup(); } catch(e) {}
          if (window.KtaConvertir.changerNiveauxJonction(opts.convertir.obj, de, vers)
              && typeof window.ktaSignalerNiveauxJonction === "function") {
            window.ktaSignalerNiveauxJonction(de, vers);
          }
        });
      }
      if (!textarea || !saveBtn) return;

      saveBtn.addEventListener("click", function() {
        const newDescr = textarea.value.trim();
        const _historyBefore = (window.HistoryManager && window.HistoryManager.captureState)
          ? window.HistoryManager.captureState() : null;
        try {
          setDescr(newDescr || undefined);
          if (statusEl) {
            statusEl.style.display = "block";
            statusEl.textContent = window.I18n.t("utils.noteSaved");
            statusEl.style.color = "var(--kta-ok)";
          }
          if (window.HistoryManager && _historyBefore && window.HistoryManager.record) {
            window.HistoryManager.record(
              window.I18n.t("history.action.note", { type: _titreTexte() }),
              _historyBefore
            );
          }
          // sauvegarde immédiate (sinon attente du polling de 1,5 s)
          if (window.SessionPersist && window.SessionPersist.save) {
            window.SessionPersist.save();
          }
          setTimeout(function() {
            if (layer && layer.closePopup) layer.closePopup();
          }, 800);
        } catch(e) {
          if (statusEl) {
            statusEl.style.display = "block";
            statusEl.textContent = window.I18n.t("utils.popup.errorPrefix") + (e.message || e);
            statusEl.style.color = "var(--kta-erreur)";
          }
        }
      });
    }, 0);
  });
};

// ── Popup d'un point (éditeur + data layer) : buildPointPopupHtml, plus bas ──────────
// GPS d'un point du plan si le plan a un calibrage utilisable, sinon null (pas de ligne GPS). Transform
// recalculée à chaque appel : O(1), acceptable même avec des centaines de popups.
function _planXyToGps(x, y) {
  try {
    if (!window.KmzExport) return null;
    const planId = window._currentLoadedPlanId || "default";
    const calib = (typeof window.KmzExport.getCalibration === "function")
                  ? window.KmzExport.getCalibration(planId) : null;
    if (!calib || !calib.pointA || !calib.pointB) return null;
    const A = calib.pointA, B = calib.pointB;
    if (typeof A.x !== "number" || typeof A.y !== "number"
        || typeof B.x !== "number" || typeof B.y !== "number"
        || typeof A.lat !== "number" || typeof A.lng !== "number"
        || typeof B.lat !== "number" || typeof B.lng !== "number") return null;
    if (typeof window.KmzExport.buildTransformCalib !== "function") return null;
    if (typeof window.KmzExport.planToGps !== "function") return null;
    const t = window.KmzExport.buildTransformCalib(calib);   // pointC optionnel propagé (affine)
    return window.KmzExport.planToGps(t, x, y);
  } catch(e) {
    return null;  // calibrage dégénéré (2 points identiques…)
  }
}

// {lat, lng} → « 48.85661° N, 2.35222° E ». 5 décimales ≈ 1 m : pas plus, le calibrage 2 points a
// quelques mètres d'incertitude.
function _formatGps(ll) {
  if (!ll || typeof ll.lat !== "number" || typeof ll.lng !== "number") return "";
  const latStr = Math.abs(ll.lat).toFixed(5) + "° " + (ll.lat >= 0 ? "N" : "S");
  const lngStr = Math.abs(ll.lng).toFixed(5) + "° " + (ll.lng >= 0 ? "E" : "W");
  return latStr + ", " + lngStr;
}

// Texte GPS d'un point (x, y) du plan courant, "" sans calibrage utilisable : même calcul et même format que
// la fiche, pour le formulaire d'ajout (editor.js > afficherFormulaire), qui l'affiche avant l'enregistrement.
window.ktaGpsTexte = function(x, y) {
  const ll = _planXyToGps(x, y);
  return ll ? _formatGps(ll) : "";
};

// Ligne GPS d'une fiche de point, la même partout : fiche du plan (buildPointPopupHtml), carte de l'accueil
// (osmHomePreview.js) et fenêtre Vue OSM (osmView.js). Position du point précis s'il existe (KtaPoiPrecis.centre :
// le vrai lieu, chatière = milieu de son tracé), nommé comme tel ; sinon celle de l'icône. `versGps(x, y)` → objet
// { lat, lng } | null : le calage de la fiche appelante. "" sans position (plan non géoréférencé : pas de ligne).
// ⚠️ contrat : la racine de la fiche porte `kta-popup-point` — le style de la ligne et la copie (_ktaPopupAction,
// case "gps") n'agissent que dans une fiche ainsi nommée.
window.ktaLigneGpsHtml = function(point, versGps) {
  if (!point || typeof versGps !== "function") return "";
  const c = window.KtaPoiPrecis ? window.KtaPoiPrecis.centre(point) : null;
  let ll = null;
  try { ll = versGps(c ? c.x : Number(point.x) || 0, c ? c.y : Number(point.y) || 0); } catch(e) { ll = null; }
  const gpsStr = _formatGps(ll);
  if (!gpsStr) return "";
  const esc = window.ktaEsc, t = function(k) { return window.I18n.t(k); };
  const rangee = '<span class="kta-popup-gps-icon">' + _icoFiche(c ? "crosshair" : "globe") + '</span>' +
    '<code class="kta-popup-gps-val">' + esc(gpsStr) + '</code>' +
    '<button class="kta-popup-gps-copy" type="button" data-kta-act="gps" data-kta-gps="' + esc(gpsStr) + '" ' +
      'title="' + esc(t("poi.copyGps")) + '">' + _icoFiche("copy") + '</button>';
  if (!c) return '<div class="kta-popup-gps" title="' + esc(t("poi.gpsComputed")) + '">' + rangee + '</div>';
  // Point précis : libellé au-dessus de la rangée (à côté, la fiche étroite couperait les coordonnées).
  return '<div class="kta-popup-gps kta-popup-gps-precis" title="' + esc(t("poi.gpsComputedPrecis")) + '">' +
      '<span class="kta-popup-gps-lib">' + esc(t("poi.gpsPrecis")) + '</span>' +
      '<div class="kta-popup-gps-rangee">' + rangee + '</div>' +
    '</div>';
};

// Copie dans le presse-papier (bouton 📋 de la popup).
window.kta_copierGps = function(txt) {
  if (!txt) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(function() {
      if (window.OOMGuard && window.OOMGuard.showToast) {
        window.OOMGuard.showToast(window.I18n.t("utils.copiedPrefix", { txt: txt }), "info");
      }
    }).catch(function() {});
  } else {
    // repli textarea + execCommand hors contexte sécurisé
    try {
      const ta = document.createElement("textarea");
      ta.value = txt; ta.style.position = "fixed"; ta.style.left = "-9999px";
      document.body.appendChild(ta); ta.select();
      document.execCommand("copy"); document.body.removeChild(ta);
      if (window.OOMGuard && window.OOMGuard.showToast) {
        window.OOMGuard.showToast(window.I18n.t("utils.copiedPrefix", { txt: txt }), "info");
      }
    } catch(e) {}
  }
};

// window.ktaEsc (échappement HTML unique) vit dans langManager.js, chargé 2e : les modules non différés
// s'exécutent avant ce fichier (defer) et s'en servent aussi.

// ── Transparence des plans (tuilage V2 générateur + V1 runtime) ──────────
// Une source PNG/WebP à alpha n'est pas aplatie : les tuiles gardent l'alpha, le fond (ou l'OSM) transparaît.
// Extension des tuiles V2 d'après `tiling.format` ; "jpeg" / absent / inconnu → "jpg" (anciens plans).
window.ktaTileExt = function(tilingManifest) {
  const f = tilingManifest && tilingManifest.format;
  if (f === "png")  return "png";
  if (f === "webp") return "webp";
  return "jpg";
};

// Meilleur format AVEC alpha encodable ici : WebP si canvas.toBlob sait l'encoder, sinon PNG (Safari
// rend un PNG ou null pour "image/webp"). Mémoïsé (window._ktaAlphaFmt).
window.ktaProbeAlphaTileFormat = function() {
  if (window._ktaAlphaFmt) return Promise.resolve(window._ktaAlphaFmt);
  return new Promise(function(resolve) {
    const done = function(fmt) { window._ktaAlphaFmt = fmt; resolve(fmt); };
    try {
      const c = document.createElement("canvas");
      c.width = 2; c.height = 2;
      c.toBlob(function(b) {
        done((b && b.type === "image/webp")
          ? { mime: "image/webp", ext: "webp", name: "webp" }
          : { mime: "image/png",  ext: "png",  name: "png"  });
      }, "image/webp", 0.9);
    } catch(e) {
      done({ mime: "image/png", ext: "png", name: "png" });
    }
  });
};

// Alpha réel d'une image ou d'un canvas. Un JPEG n'en porte jamais (mimeHint). Sinon scan échantillonné
// (≤ 256 px, pas de 4 px) : un pixel a < 250 suffit (pas 255 : l'anti-aliasing d'un export opaque laisse 254).
// Échec de lecture (CORS, OOM) → false (opaque).
window.ktaDetecterAlpha = function(source, mimeHint) {
  if (mimeHint && /jpe?g/i.test(String(mimeHint))) return false;
  try {
    const srcW = source.naturalWidth  || source.width  || 0;
    const srcH = source.naturalHeight || source.height || 0;
    if (!srcW || !srcH) return false;
    const scale = Math.min(1, 256 / Math.max(srcW, srcH));
    const w = Math.max(1, Math.round(srcW * scale));
    const h = Math.max(1, Math.round(srcH * scale));
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d");
    ctx.drawImage(source, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    c.width = 0; c.height = 0;
    for (let i = 3; i < data.length; i += 16) {   // stride 4 pixels
      if (data[i] < 250) return true;
    }
    return false;
  } catch(e) {
    console.warn("[Utils] ktaDetecterAlpha : lecture pixels impossible, fallback opaque —", e && e.message);
    return false;
  }
};

// Haut de la fiche d'un point, le même pour la fiche du plan (buildPointPopupHtml) et celle de la carte de l'accueil
// (osmHomePreview.js) : nom (1er <b> : titre de la fiche en fenêtre), description entière (lecture à voix haute),
// `o.apresDesc` (HTML déjà échappé de l'appelant), ligne GPS, lignes du tag (danger, chatière), slot des photos.
// o = { versGps(x, y) → { lat, lng } | null, nom?, apresDesc?, planCourant, parties }. ⚠️ `planCourant` : l'avertissement
// de repère relevé et les raccords d'un passage entre niveaux lisent le plan CHARGÉ ; hors de lui (accueil), omis.
// `parties` : rend { titre, corps } (sans le <br> qui les sépare) pour un appelant qui fait défiler le corps seul.
function ktaFichePointTeteHtml(point, o) {
  o = o || {};
  const esc = window.ktaEsc;
  const nom  = String(o.nom || point.nom || "(sans nom)");
  const desc = String(point.description || "");
  // Lecture de la description (VoiceTts) si Speech Synthesis est dispo, jamais d'auto-lecture. Texte en
  // data-tts-text (robuste aux sauts de ligne et apostrophes).
  let ttsBtnHtml = "";
  if (desc && window.VoiceTts && typeof window.VoiceTts.isSupported === "function" && window.VoiceTts.isSupported()) {
    ttsBtnHtml = '<button class="kta-popup-tts-btn" type="button" ' +
                   'data-tts-text="' + esc(desc) + '" data-kta-act="tts" ' +
                   'title="' + window.I18n.t("poi.readNote") + '">' +
                   _icoFiche("volume-2") +
                 '</button>';
  }
  const KR = window.KtaReperes;
  const repereAvert = (o.planCourant && KR && typeof KR.htmlFiche === "function") ? KR.htmlFiche(point) : "";
  // Passage entre niveaux : niveaux desservis et raccords validés (poiJonction.js).
  const jonctionHtml = (o.planCourant && window.KtaPoiJonction) ? window.KtaPoiJonction.htmlFiche(point) : "";
  // POI danger : date de constat et mention de non-certification (poiDanger.js) ; chatière : hauteur libre.
  const dangerHtml = window.KtaPoiDanger ? window.KtaPoiDanger.htmlFiche(point) : "";
  const chatiereHtml = window.KtaPoiChatiere ? window.KtaPoiChatiere.htmlFiche(point) : "";
  const gpsLineHtml = typeof window.ktaLigneGpsHtml === "function" ? window.ktaLigneGpsHtml(point, o.versGps) : "";
  // Photos hydratées en async au popupopen (window.attachPopupPhotos) ; vide → masqué en CSS (:empty).
  const photosSlot = '<div class="kta-popup-photos" data-pointid="' + esc(String(point.id || "")) + '"></div>';
  const titre = '<b>' + esc(nom) + '</b>';
  const corps = (desc ? '<span class="kta-popup-desc">' + ttsBtnHtml + esc(desc) + '</span>' : '') +
         (o.apresDesc || "") +
         gpsLineHtml +
         repereAvert +
         jonctionHtml +
         dangerHtml + chatiereHtml +
         photosSlot;
  if (o.parties) return { titre: titre, corps: corps };
  return titre + (desc ? '<br>' : '') + corps;
}
window.ktaFichePointTeteHtml = ktaFichePointTeteHtml;

function buildPointPopupHtml(point, isEditorSession, layerInfo) {
  const nom  = String(point.nom || "(sans nom)");
  const id     = String(point.id || "");
  const x = Number(point.x) || 0;
  const y = Number(point.y) || 0;
  // 🔒 Aucune donnée du point dans un gestionnaire inline (un « " » dans le nom sortirait de l'attribut).
  // Chaque bouton porte data-kta-act + des data-* échappés ; un seul écouteur (_ktaPopupAction) agit.
  const _act = function(action) {
    return 'data-kta-act="' + action + '" data-kta-id="' + _escAttr(id) + '" data-kta-x="' + x + '" data-kta-y="' + y + '" ';
  };
  // Niveau du POI (plan multi-niveau) : où « 📍 Je suis ici » place le tracker et où « Y aller » fait finir la route,
  // pas le niveau affiché (un POI du −1 visible pendant qu'on regarde le 0). Jonction : le niveau affiché s'il en
  // fait partie, sinon son niveau propre (`level`). Mono-niveau : rien, chaque action garde sa règle.
  let _niveauIci = "";
  if (window.APP_CONFIG && window.APP_CONFIG.multiLevel === true) {
    const _pjI = window.KtaPoiJonction;
    const _actif = window.APP_CONFIG.activeLevel;
    const _n = (_pjI && _pjI.estJonction(point) && _pjI.niveaux(point).indexOf(_actif) >= 0) ? _actif
      : (Number.isInteger(point.level) ? point.level : 0);
    _niveauIci = 'data-kta-niveau="' + _n + '" ';
  }
  // Favori : layerInfo vient de l'appelant (editor.js → "editor", ajouterPointsDepuisJSON → id du data layer) ;
  // à défaut, déduit de isEditorSession.
  const _layerId    = (layerInfo && layerInfo.layerId)    || (isEditorSession ? "editor" : "data");
  const _layerLabel = (layerInfo && layerInfo.layerLabel) || (isEditorSession ? "Mes ajouts" : "");
  const _firstTag   = (Array.isArray(point.tags) && point.tags[0]) || "default";
  function _escAttr(s) { return window.ktaEsc(s); }
  const isFav = !!(window.Favoris && window.Favoris.isFav(point.id, point.uid));

  // Actions de session (Modifier, ligne séparée Supprimer) seulement si isEditorSession === true,
  // passé par l'appelant (editor.js → true, ajouterPointsDepuisJSON → false).
  // 🩸 Pas de test sur point.source === "editor" : un point converti session → data garde ce champ, le bouton
  // s'afficherait et supprimerPointEditor ne trouverait rien (échec muet).
  const showSessionActions = isEditorSession === true &&
    !(typeof window.ktaEditionRefusee === "function" && window.ktaEditionRefusee(true));   // droit « lire » : ni modifier ni supprimer
  const editRow = showSessionActions
    ? '<div class="kta-popup-actions">' +
        '<button class="kta-popup-btn kta-popup-btn-edit" type="button" ' + _act("modifier") +
          'title="' + window.I18n.t("poi.editPoint") + '">' +
          _icoFiche("pencil") + window.I18n.t("poi.editBtn") +
        '</button>' +
        // Repositionner : arme le picker clic-carte d'editor.js ; classe générique (ce n'est pas l'édition).
        '<button class="kta-popup-btn" type="button" ' + _act("repositionner") +
          'title="' + window.I18n.t("poi.movePoint") + '">' +
          _icoFiche("move") + window.I18n.t("poi.moveBtn") +
        '</button>' +
      '</div>'
    : '';
  // Point précis (poiPrecis.js) : « Augmenter la précision », mêmes droits que Modifier.
  const precisRow = window.KtaPoiPrecis ? window.KtaPoiPrecis.htmlFiche(point, showSessionActions, _act) : "";
  // « Je suis ici », « Y aller » et étape visent le point précis s'il existe ; data-kta-x / y restent l'icône (identité
  // du point).
  const _cib = window.KtaPoiPrecis ? window.KtaPoiPrecis.cible(point) : { x: x, y: y };
  const _cibAttr = 'data-kta-cx="' + _cib.x + '" data-kta-cy="' + _cib.y + '" ';
  // Bouton « Relever ma position » des repères relevés (reperesReleves.js), hors modification aussi : il écrit dans la
  // liste des repères, jamais dans le point.
  const KR = window.KtaReperes;
  const repereRow = (KR && typeof KR.htmlBoutonFiche === "function") ? KR.htmlBoutonFiche(point) : "";
  const deleteRow = showSessionActions
    ? '<div class="kta-popup-actions kta-popup-actions-danger">' +
        '<button class="kta-popup-btn kta-popup-btn-delete" type="button" ' + _act("supprimer") +
          'title="' + window.I18n.t("poi.deletePoint") + '">' +
          _icoFiche("trash-2") + window.I18n.t("poi.deleteBtn") +
        '</button>' +
      '</div>'
    : '';

  // Liaisons inter-plan (registre localStorage + liens embarqués `point.interPlanLinks`) et « Lier à un
  // autre plan ». Tout point est liable (js/interPlanLinks.js).
  let iplSectionHtml = "";
  if (window.InterPlanLinks && typeof window.InterPlanLinks.buildPopupHtml === "function") {
    try { iplSectionHtml = window.InterPlanLinks.buildPopupHtml(point, _layerId); }
    catch(e) { console.warn("[Popup] section liaisons inter-plan :", e); }
  }

  // uid du point, de session ou de calque : une extension y accroche ses actions (prise actionsObjet). ⚠️ Il ne
  // rend rien éditable : modifier, déplacer et supprimer restent liés à isEditorSession (ci-dessus).
  const _uidAttr = (typeof point.uid === "string" && point.uid) ? ' data-kta-uid="' + _escAttr(point.uid) + '"' : "";
  // Titre (1er <b>), corps qui défile seul dans la bulle (fichePleinEcran.js > borner), actions toujours visibles.
  const _tete = ktaFichePointTeteHtml(point, { versGps: _planXyToGps, planCourant: true, parties: true });
  return '<div class="kta-popup-point"' + _uidAttr + '>' +
           _tete.titre + '<div data-kta-fiche-corps="1">' + _tete.corps + '</div>' +
           '<div class="kta-popup-actions">' +
             '<button class="kta-popup-btn kta-popup-btn-here" type="button" ' + _act("ici") + _niveauIci + _cibAttr +
               'title="' + window.I18n.t("poi.iAmHere") + '">' +
               _icoFiche("map-pin-check") + window.I18n.t("iti.wp.jeSuisIci") +
             '</button>' +
             '<button class="kta-popup-btn kta-popup-btn-aller" type="button" ' + _act("aller") + _niveauIci +
               _cibAttr +
               'data-kta-nom="' + _escAttr(nom) + '" ' +
               'title="' + window.I18n.t("poi.goThere") + '">' +
               _icoFiche("route") + window.I18n.t("poi.goThereBtn") +
             '</button>' +
             '<button class="kta-popup-btn kta-popup-btn-add" type="button" ' + _act("etape") + _cibAttr +
               'data-kta-nom="' + _escAttr(nom) + '" ' +
               'title="' + window.I18n.t("poi.addWaypoint") + '">' +
               _icoFiche("plus") + window.I18n.t("poi.addWaypointBtn") +
             '</button>' +
             // Favori : window.toggleFavoriPoint met à jour le libellé en place (pas de re-rendu de la popup).
             '<button class="kta-popup-btn kta-popup-btn-fav' + (isFav ? ' kta-fav-active' : '') + '" type="button" ' +
               'data-fav-pointid="' + _escAttr(id) + '" ' +
               'data-fav-pointuid="' + _escAttr(point.uid || "") + '" ' + _act("favori") +
               'data-kta-nom="' + _escAttr(nom) + '" data-kta-tag="' + _escAttr(_firstTag) + '" ' +
               'data-kta-calque="' + _escAttr(_layerId) + '" data-kta-calque-label="' + _escAttr(_layerLabel) + '" ' +
               'title="' + (isFav ? window.I18n.t("poi.favRemoveTitle") : window.I18n.t("poi.favAddTitle")) + '">' +
               _icoFiche("star") + (isFav ? window.I18n.t("poi.favOn") : window.I18n.t("poi.favOff")) +
             '</button>' +
           '</div>' +
           iplSectionHtml +
           editRow +
           precisRow +
           repereRow +
           deleteRow +
         '</div>';
}
window.buildPointPopupHtml = buildPointPopupHtml;

// 🔒 Actions de la fiche (data-kta-act) : UN écouteur en CAPTURE — Leaflet arrête la propagation
// (disableClickPropagation), un écouteur en bulle ne verrait rien. Valeurs lues en data-* (jamais évaluées).
function _ktaPopupAction(e) {
  const b = e.target && e.target.closest && e.target.closest(".kta-popup-point [data-kta-act]");
  if (!b) return;
  e.preventDefault();
  const d = b.dataset, x = Number(d.ktaX) || 0, y = Number(d.ktaY) || 0, id = d.ktaId || "";
  // Cible de l'itinéraire (point précis, poiPrecis.js > cible) ; absente : le point lui-même.
  const cx = d.ktaCx !== undefined ? Number(d.ktaCx) : x, cy = d.ktaCy !== undefined ? Number(d.ktaCy) : y;
  const appel = function(nom) {
    const f = window[nom];
    if (typeof f !== "function") { console.warn("[Popup] action indisponible :", nom); return; }
    return f.apply(window, Array.prototype.slice.call(arguments, 1));
  };
  switch (d.ktaAct) {
    case "modifier":      return appel("modifierPointEditor", id, x, y);
    case "repositionner": return appel("repositionnerPointEditor", id, x, y);
    case "supprimer":     return appel("supprimerPointEditor", id, x, y);
    case "gps":           return appel("kta_copierGps", d.ktaGps || "");
    case "tts":           return appel("kta_lireNotePopup", b);
    case "ici": {
      // data-kta-niveau absent (mono-niveau, étape posée au clic) : recalerTrackerSurPoint prend le niveau actif.
      // `dansGalerie` : une icône posée à côté du tracé met le tracker dans la galerie, pas dans la roche.
      // Point précis (poiPrecis.js > cible, chatière : son milieu) : le tracker va là où « Y aller » mène ;
      // `icone` laisse valider une étape ou un portail posés sur l'icône.
      const n = Number.parseInt(d.ktaNiveau, 10);
      const o = (cx !== x || cy !== y) ? { dansGalerie: true, icone: { x: x, y: y } } : { dansGalerie: true };
      return appel("recalerTrackerSurPoint", cx, cy, Number.isInteger(n) ? n : undefined, o);
    }
    case "aller": {
      // data-kta-niveau absent (mono-niveau) : pas de niveau de cible, le calcul garde sa règle.
      const n = Number.parseInt(d.ktaNiveau, 10);
      return appel("itineraireYAller", cx, cy, d.ktaNom || "", Number.isInteger(n) ? { niveauCible: n } : undefined);
    }
    case "etape":         return appel("itineraireAjouterWaypoint", cx, cy, d.ktaNom || "");
    case "precis":        return window.KtaPoiPrecis && window.KtaPoiPrecis.armer(id, x, y);
    case "precis-retirer": return window.KtaPoiPrecis && window.KtaPoiPrecis.retirer(id, x, y);
    case "favori":        return appel("toggleFavoriPoint", id, x, y, d.ktaNom || "", d.ktaTag || "default",
                                       d.ktaCalque || "data", d.ktaCalqueLabel || "", d.favPointuid || "");
  }
  // Liaisons inter-plan (section de la fiche, js/interPlanLinks.js)
  const L = window.InterPlanLinks;
  if (!L) return;
  if (d.ktaAct === "ipl-go") return L.naviguerVers(d.ktaLien || "", d.ktaCote === "b" ? "b" : "a");
  if (d.ktaAct === "ipl-del") return L.supprimerDepuisPopup(d.ktaLien || "");
  if (d.ktaAct === "ipl-add") {
    return L.ouvrirCreation(id, x, y, d.ktaNom || "", d.ktaSource === "session" ? "session" : "data",
      parseInt(d.ktaNiveau, 10) || 0, d.ktaTag || "", d.ktaPointUid || "");
  }
}
document.addEventListener("click", _ktaPopupAction, true);

// Image introuvable → estompée (data-kta-echec). Remplace les onerror="…" inline, que la CSP bloque.
// L'événement « error » ne remonte pas : écoute en capture.
document.addEventListener("error", function(e) {
  const t = e.target;
  if (t && t.tagName === "IMG" && t.dataset && t.dataset.ktaEchec) t.style.opacity = t.dataset.ktaEchec;
}, true);

// ── Vibration (point d'entrée unique) ──────────
// N'agit que si APP_CONFIG.vibrationEnabled === true et si l'API existe (iOS Safari ne l'a pas, par choix
// d'Apple : pas de polyfill). pattern = durée en ms ou tableau [vib, pause, vib…]. Échec silencieux.
// Raccourcis : light 50 ms · medium 100 ms · double [100, 50, 100] · error [200, 100, 200, 100, 200].
window.kta_vibrate = function(pattern) {
  if (!window.APP_CONFIG || window.APP_CONFIG.vibrationEnabled !== true) return false;
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return false;
  try {
    return navigator.vibrate(pattern);
  } catch(e) {
    if (window.APP_CONFIG && window.APP_CONFIG.debugMode) {
      console.warn("[Haptics] kta_vibrate échec :", e);
    }
    return false;
  }
};
window.kta_vibrate.light  = function() { return window.kta_vibrate(50); };
window.kta_vibrate.medium = function() { return window.kta_vibrate(100); };
window.kta_vibrate.double = function() { return window.kta_vibrate([100, 50, 100]); };
window.kta_vibrate.error  = function() { return window.kta_vibrate([200, 100, 200, 100, 200]); };

// Pour afficher ou non le réglage. La présence de la méthode ne prouve pas une vibration réelle (trackpad Mac).
window.kta_vibrate.isSupported = function() {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
};
// 🩸 Classe « urgence » : les retours de SÉCURITÉ (sortie trouvée, aucune sortie, alerte serveur emergency)
// vibrent MÊME si la préférence de confort est OFF (son défaut) — décision produit. Seul le support
// matériel compte. Consommateurs : sortieUrgence.js, alertChecker.js.
window.kta_vibrate.urgence = function(pattern) {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return false;
  try { return navigator.vibrate(pattern); } catch(e) { return false; }
};
window.kta_vibrate.urgence.medium = function() { return window.kta_vibrate.urgence(100); };
window.kta_vibrate.urgence.error  = function() { return window.kta_vibrate.urgence([200, 100, 200, 100, 200]); };

// Bouton 🔊 des popups de point : lecture / arrêt via window.VoiceTts, icône 🔊 ↔ ⏹️ pendant la lecture.
let _kta_currentTtsBtn = null;
window.kta_lireNotePopup = function(btn) {
  if (!btn || !window.VoiceTts) return;
  const text = btn.getAttribute("data-tts-text") || "";
  if (!text) return;

  // même bouton pendant la lecture → arrêt
  if (_kta_currentTtsBtn === btn && window.VoiceTts.isSpeaking()) {
    window.VoiceTts.cancel();
    btn.innerHTML = window.ktaIcone("volume-2");
    btn.title = window.I18n.t("poi.readNote");
    _kta_currentTtsBtn = null;
    return;
  }

  // sinon : coupe la lecture d'un autre bouton, lance celle-ci
  if (_kta_currentTtsBtn && _kta_currentTtsBtn !== btn) {
    _kta_currentTtsBtn.innerHTML = window.ktaIcone("volume-2");
    _kta_currentTtsBtn.title = window.I18n.t("poi.readNote");
  }
  _kta_currentTtsBtn = btn;
  btn.innerHTML = window.ktaIcone("square");
  btn.title = window.I18n.t("poi.stopReading");
  window.VoiceTts.speak(text);
};

// Remet l'icône de lecture en fin de lecture ou sur erreur (sinon le bouton reste sur l'icône d'arrêt).
if (window.VoiceTts && typeof window.VoiceTts.onStateChange === "function") {
  window.VoiceTts.onStateChange(function(state) {
    if (state === "ended" || state === "error" || state === "canceled") {
      if (_kta_currentTtsBtn) {
        _kta_currentTtsBtn.innerHTML = window.ktaIcone("volume-2");
        _kta_currentTtsBtn.title = window.I18n.t("poi.readNote");
        _kta_currentTtsBtn = null;
      }
    }
  });
}

// Bouton ⭐ de la popup : reçoit tout le point (pas de relookup) et met à jour en place le libellé du bouton
// dans toutes les popups ouvertes de ce point.
window.toggleFavoriPoint = function(pointId, x, y, nom, tag, layerId, layerLabel, pointUid) {
  if (!window.Favoris) return;
  const snapshot = {
    pointId:    pointId,
    pointUid:   pointUid || undefined,
    nom:        nom,
    x:          x,
    y:          y,
    tag:        tag        || "default",
    layerId:    layerId    || "editor",
    layerLabel: layerLabel || ""
  };
  const res = window.Favoris.toggle(snapshot);
  const nowFav = window.Favoris.isFav(pointId, pointUid);
  document.querySelectorAll('.kta-popup-btn-fav[data-fav-pointid]').forEach(function(btn) {
    // le bouton de CE point (uid), pas celui d'un homonyme
    const bu = btn.getAttribute("data-fav-pointuid") || "";
    if (pointUid ? bu === pointUid : btn.getAttribute("data-fav-pointid") === pointId) {
      btn.innerHTML = _icoFiche("star") + window.ktaEsc(nowFav ? window.I18n.t("poi.favOn") : window.I18n.t("poi.favOff"));
      btn.classList.toggle("kta-fav-active", nowFav);
      btn.title = nowFav ? window.I18n.t("poi.favRemoveTitle") : window.I18n.t("poi.favAddTitle");
    }
  });
  if (window.OOMGuard && typeof window.OOMGuard.showToast === "function") {
    window.OOMGuard.showToast(
      window.I18n.t(nowFav ? "poi.favAddedToast" : "poi.favRemovedToast", { name: (nom || pointId) }),
      "info"
    );
  }
};

// ── Photos de la popup d'un point : attachPopupPhotos(marker, pointId, pointUid, opts) ──────────
// Au popupopen, remplit le slot `.kta-popup-photos` (miniatures → visionneuse) ; aucune photo → slot vide
// masqué en CSS. Idempotent (_ktaPhotosAttached). Les objectURLs sont révoquées au popupclose.
// `opts.planId` : fiche d'un plan qui n'est pas chargé (carte de l'accueil) — photos de CE plan, sans le bouton
// « à rattacher » (il compte les points du plan chargé, et rattacher est un geste du plan ouvert).
// ⚠️ _ktaAllPhotoUrls : registre GLOBAL de toutes les objectURLs de photos (popups, éditeur, Secours),
// vidé par _revokeAllPhotoObjectUrls() au changement de plan (main.js > _libererRessourcesPlanPrecedent) :
// sans lui, les blobs des popups jamais fermées restent épinglés jusqu'au rechargement (crash mémoire iOS).
window._ktaAllPhotoUrls = window._ktaAllPhotoUrls || new Set();
window._revokeAllPhotoObjectUrls = window._revokeAllPhotoObjectUrls || function() {
  if (window._ktaAllPhotoUrls.size === 0) return;
  const n = window._ktaAllPhotoUrls.size;
  window._ktaAllPhotoUrls.forEach(function(u) {
    try { URL.revokeObjectURL(u); } catch(e) {}
  });
  window._ktaAllPhotoUrls.clear();
  if (window.APP_CONFIG && window.APP_CONFIG.debugMode) {
    console.log("[Photos] _revokeAllPhotoObjectUrls : " + n + " ObjectURL globales libérées");
  }
};

// Combien de points du plan (session + calques) portent ce nom ? Une photo rangée sous un nom partagé est
// « à rattacher » : on ne devine jamais à quel point elle appartient (ETUDE_UID).
function _ktaCompterPointsNommes(nom) {
  const n = String(nom || "");
  if (!n) return 0;
  let c = 0;
  (window.getEditorPoints ? window.getEditorPoints() || [] : []).forEach(function(p) { if (p && String(p.id || "") === n) c++; });
  (typeof window.getAllEmbeddedPoints === "function" ? window.getAllEmbeddedPoints() : []).forEach(function(p) { if (p && String(p.id || "") === n) c++; });
  return c;
}
window._ktaCompterPointsNommes = _ktaCompterPointsNommes;

function attachPopupPhotos(marker, pointId, pointUid, opts) {
  if (!marker || !pointId) return;
  const _planHors = (opts && typeof opts.planId === "string" && opts.planId) ? opts.planId : null;
  if (marker._ktaPhotosAttached) return;
  marker._ktaPhotosAttached = true;

  const _objectUrls = new Set();
  let _lastLoadedForPointId = null;

  function _cleanupUrls() {
    _objectUrls.forEach(function(u) {
      try { URL.revokeObjectURL(u); } catch(e) {}
      // registre global : pas de double révocation si le changement de plan passe avant le popupclose
      if (window._ktaAllPhotoUrls) window._ktaAllPhotoUrls.delete(u);
    });
    _objectUrls.clear();
  }

  marker.on("popupopen", function _hydraterPhotos(ev) {
    if (!window.MyKTAMapPhotos) return;
    const popupEl = ev.popup && ev.popup.getElement ? ev.popup.getElement() : null;
    if (!popupEl) return;
    const slot = popupEl.querySelector(".kta-popup-photos");
    if (!slot) return;
    const pid = slot.getAttribute("data-pointid") || pointId;
    if (!pid) return;

    // 🩸 Relecture IDB à CHAQUE ouverture : le popupclose a révoqué les blob: URLs, le DOM garderait des
    // <img src="blob:…"> morts (image cassée). Coût ~10-50 ms.
    _lastLoadedForPointId = pid;
    // vide le slot : pas d'ancien contenu qui clignote si la relecture traîne
    slot.innerHTML = "";
    slot.dataset.loaded = "0";

    const planId = _planHors || window._currentLoadedPlanId || "default";
    // double lecture : sous l'uid du point, puis sous son nom
    const _lecture = (pointUid && window.MyKTAMapPhotos.getPhotosForPointRef)
      ? window.MyKTAMapPhotos.getPhotosForPointRef(planId, { uid: pointUid, id: pid })
      : window.MyKTAMapPhotos.getPhotosForPoint(planId, pid);
    const _nomAmbigu = !_planHors && !!pointUid && _ktaCompterPointsNommes(pid) > 1;
    _lecture.then(function(arr) {
      if (!arr || arr.length === 0) {
        slot.innerHTML = "";
        slot.dataset.loaded = "1";
        return;
      }
      const photosWithUrl = arr.map(function(rec) {
        const url = URL.createObjectURL(rec.blob);
        _objectUrls.add(url);
        if (window._ktaAllPhotoUrls) window._ktaAllPhotoUrls.add(url);
        return {
          id:         rec.id,
          mime:       rec.mime,
          size:       rec.size,
          createdAt:  rec.createdAt,
          _objectUrl: url,
          _aRattacher: !!(rec._parNom && _nomAmbigu)
        };
      });
      // Miniatures 44×44 en <img> cliquable, pas en <button> : les styles user-agent du bouton laissaient un fond
      // bleu. L'img est forcée en display:block en CSS pour remplir le cadre.
      slot.innerHTML =
        '<div class="kta-popup-photos-row"></div>' +
        '<div class="kta-popup-photos-count">' + window.ktaIcone("camera") + ' ' + photosWithUrl.length + ' photo' + (photosWithUrl.length > 1 ? "s" : "") + '</div>';
      const rowEl = slot.querySelector(".kta-popup-photos-row");
      photosWithUrl.forEach(function(p, idx) {
        const img = document.createElement("img");
        img.className = "kta-popup-photo-mini";
        img.src = p._objectUrl;
        img.alt = "";
        img.loading = "lazy";
        img.draggable = false;
        img.dataset.idx = idx;
        img.title = window.I18n.t("utils.popup.viewPhoto", { n: (idx + 1), total: photosWithUrl.length });
        // role + tabindex : la miniature reste utilisable au clavier
        img.setAttribute("role", "button");
        img.setAttribute("tabindex", "0");
        if (p._aRattacher) img.classList.add("kta-popup-photo-arattacher");
        rowEl.appendChild(img);
      });
      slot.dataset.loaded = "1";

      // « À rattacher » : photos rangées sous le NOM du point, que plusieurs points portent. L'app ne choisit pas :
      // un bouton par photo la rattache à CE point. Rien n'est supprimé.
      const aRattacher = photosWithUrl.filter(function(p) { return p._aRattacher; });
      if (aRattacher.length && pointUid && window.MyKTAMapPhotos.setPhotoPointId) {
        const box = document.createElement("div");
        box.className = "kta-popup-photos-arattacher";
        const titre = document.createElement("div");
        titre.className = "kta-popup-photos-arattacher-titre";
        titre.innerHTML = window.ktaIcone("link") + " " + window.ktaEsc(window.I18n.t("utils.popup.aRattacher.titre", { n: aRattacher.length }));
        box.appendChild(titre);
        aRattacher.forEach(function(p) {
          const idx = photosWithUrl.indexOf(p);
          const b = document.createElement("button");
          b.type = "button";
          b.className = "kta-popup-btn kta-popup-photos-arattacher-btn";
          b.innerHTML = window.ktaIcone("link") + " " + window.ktaEsc(window.I18n.t("utils.popup.aRattacher.btn", { n: idx + 1 }));
          b.addEventListener("click", function(ev) {
            ev.stopPropagation();
            b.disabled = true;
            window.MyKTAMapPhotos.setPhotoPointId(p.id, pointUid).then(function(ok) {
              b.textContent = ok ? window.I18n.t("utils.popup.aRattacher.fait") : window.I18n.t("utils.popup.aRattacher.echec");
              const mini = rowEl.querySelector('.kta-popup-photo-mini[data-idx="' + idx + '"]');
              if (ok && mini) mini.classList.remove("kta-popup-photo-arattacher");
            });
          });
          box.appendChild(b);
        });
        slot.appendChild(box);
      }

      // Clic + clavier (Entrée, Espace : ce sont des <img role="button">) → visionneuse plein écran.
      slot.querySelectorAll(".kta-popup-photo-mini").forEach(function(el) {
        function _open(ev) {
          ev.stopPropagation();
          ev.preventDefault();
          if (!window.MyKTAMapPhotoViewer) {
            console.warn("[Popup photos] MyKTAMapPhotoViewer indispo");
            return;
          }
          const idx = parseInt(el.dataset.idx, 10) || 0;
          window.MyKTAMapPhotoViewer.open(photosWithUrl, idx);
        }
        el.addEventListener("click", _open);
        el.addEventListener("keydown", function(ev) {
          if (ev.key === "Enter" || ev.key === " ") _open(ev);
        });
      });
    }).catch(function(e) {
      console.warn("[Popup photos] getPhotosForPoint erreur :", e);
    });

    // Installation reliée (prise `photos`) : l'extension dépose les photos manquantes (8 s max) ; si elle en a
    // déposé et que la fiche est toujours ouverte, on la réhydrate UNE fois. Sans extension : rien.
    const K = window.KtaExtensions;
    if (!ev._ktaRelance && K && typeof K.aPrise === "function" && K.aPrise("photos")) {
      K.photosCompleterPoint(planId, pointUid || pid).then(function(n) {
        if (n > 0 && marker.isPopupOpen && marker.isPopupOpen()) _hydraterPhotos({ popup: ev.popup, _ktaRelance: true });
      });
    }
  });

  marker.on("popupclose", function() {
    // Révocation à la fermeture (sinon fuite) ; le HTML reste mais ses blob: sont morts, la prochaine
    // ouverture ré-hydrate.
    _cleanupUrls();
    _lastLoadedForPointId = null;
  });
}
window.attachPopupPhotos = attachPopupPhotos;

function normaliserPoints(json) {
  if (Array.isArray(json.data))          return json.data;
  if (Array.isArray(json.editorPoints))  return json.editorPoints;
  return [];
}

// ── Styles des data layers : aucune table ici, tout vient de js/styleResolver.js ──────────
// ⚠️ Passer par le résolveur fait lire LegendCustomization : un type custom d'un calque de données a la même
// couleur qu'en session (sinon blanc / gris / bleu de repli).
// Deux helpers car les cibles diffèrent : carte Leaflet (hachures de `inaccessible` en CanvasPattern) ;
// canvas d'export ({ flat: true }, aplat de repli du type : le motif ne part pas dans un fichier).
// `repli` = type utilisé si `type` est introuvable ; `null` pour ne rien rendre.

// `opts` : options de ktaResolveStyle (ex. { comble } d'une masse au sol).
function _ktaStyleMap(categorie, type, repli, opts) {
  const R = window.ktaResolveStyle;
  if (typeof R !== "function") {
    console.error("[Utils] window.ktaResolveStyle absent — styles indisponibles.");
    return null;
  }
  return R(categorie, type, opts) || (repli ? R(categorie, repli) : null);
}

function _ktaStyleCanvas(categorie, type, repli) {
  const R = window.ktaResolveStyle;
  if (typeof R !== "function") {
    console.error("[Utils] window.ktaResolveStyle absent — styles indisponibles.");
    return null;
  }
  return R(categorie, type, { flat: true }) ||
         (repli ? R(categorie, repli, { flat: true }) : null);
}

// Multi-niveau : registres de TOUS les objets Leaflet des data layers, pour filtrer sans relire. Vidés à
// chaque initDataFromConfig (main.js, au changement de plan).
//   _ktaDataMarkers (setOpacity + pointer-events) · _ktaDataPolylines (setStyle opacity) ·
//   _ktaDataPolygons (setStyle opacity + fillOpacity)
window._ktaDataMarkers   = window._ktaDataMarkers   || [];
window._ktaDataPolylines = window._ktaDataPolylines || [];
window._ktaDataPolygons  = window._ktaDataPolygons  || [];

// MultiLevel OFF → tout visible ; ON → visible ssi level ∈ visibleLevels.
function _passeFiltreDataLevel(lvl) {
  const multi = !!(window.APP_CONFIG && window.APP_CONFIG.multiLevel === true);
  if (!multi) return true;
  const visibles = (window.APP_CONFIG && Array.isArray(window.APP_CONFIG.visibleLevels))
    ? window.APP_CONFIG.visibleLevels : [0];
  return visibles.indexOf(Number.isInteger(lvl) ? lvl : 0) >= 0;
}

// Filtres runtime du FilterPanel (tag / type) : true quand le filtre est désactivé (null).
function _passeFiltreRuntimeTag(tag) {
  const f = window._ktaRuntimeFilters;
  if (!f || !f.tags) return true;
  return f.tags.has(tag || "default");
}
function _passeFiltreRuntimeType(category, type) {
  const f = window._ktaRuntimeFilters;
  if (!f) return true;
  const set = (category === "roads")  ? f.roadTypes
            : (category === "zones")  ? f.zoneTypes
            : (category === "structs") ? f.structTypes
            : null;
  if (!set) return true;
  return set.has(type);
}

// Masquage d'un marqueur par les filtres (niveau, tag) : opacité 0 ET icône inerte au pointeur (ni clic, ni
// survol, ni fiche). 🩸 Leaflet RECRÉE l'icône à chaque retour sur la carte (calque recoché, culling viewport,
// marqueur filtré avant son addTo) : l'opacité suit (options.opacity), pas le style inline. L'état vit donc sur
// le marqueur et un écouteur « add », posé une fois, le réapplique à la nouvelle icône.
function _ktaPoserInerte(marker) {
  const ic = marker._icon;
  if (!ic) return;
  ic.style.pointerEvents = marker._ktaMasque ? "none" : "";
  // Hors de la tabulation aussi : un point invisible ne prend pas le focus clavier.
  if (marker.options && marker.options.keyboard) ic.tabIndex = marker._ktaMasque ? -1 : 0;
}
function _ktaReappliquerInerte() { _ktaPoserInerte(this); }
window.ktaMasquerMarqueur = function(marker, masque) {
  if (!marker) return;
  marker._ktaMasque = !!masque;
  try { marker.setOpacity(masque ? 0 : 1); } catch(e) {}
  // Écouteur posé au premier masquage seulement : un marqueur jamais filtré (le cas courant sur un gros plan)
  // n'en porte pas, et une icône neuve naît déjà réactive.
  if (masque && !marker._ktaMasqueEcoute && typeof marker.on === "function") {
    marker._ktaMasqueEcoute = true;
    marker.on("add", _ktaReappliquerInerte);
  }
  _ktaPoserInerte(marker);
  // Pointillé du point précis (poiPrecis.js) : masqué avec son POI.
  if (marker._ktaPrecisPoint && window.KtaPoiPrecis) window.KtaPoiPrecis.maj(marker);
};

// ── Markers des data layers ──────────
function _filtreNiveauSurMarkerData(marker) {
  if (!marker) return;
  // Passage entre niveaux : visible si un de ses niveaux est affiché.
  let visible = Array.isArray(marker._ktaNiveaux) ? marker._ktaNiveaux.some(_passeFiltreDataLevel)
    : _passeFiltreDataLevel(marker._ktaLevel);
  if (visible) {
    const tag = (Array.isArray(marker._ktaTags) && marker._ktaTags[0]) || "default";
    if (!_passeFiltreRuntimeTag(tag)) visible = false;
  }
  window.ktaMasquerMarqueur(marker, !visible);
}
window._applyLevelFilterToDataPoints = function() {
  if (!Array.isArray(window._ktaDataMarkers)) return;
  window._ktaDataMarkers.forEach(_filtreNiveauSurMarkerData);
};

// ── Polylignes des data layers ──────────
// L'opacité d'origine est mémorisée pour être restaurée au réaffichage (elle peut être < 1).
// ⚠️ Jonction (et ses ronds d'extrémité) : pas de `level`, visible si fromLevel OU toLevel est affiché — même
// règle que la session (road.js > passeFiltreNiveau) et que l'itinéraire, qui la lit sur ses deux niveaux.
function _filtreNiveauSurPolylineData(entry) {
  if (!entry || !entry.polyline) return;
  let visible = (entry.type === "jonction")
    ? (_passeFiltreDataLevel(entry.fromLevel) || _passeFiltreDataLevel(entry.toLevel))
    : _passeFiltreDataLevel(entry.level);
  if (visible && entry.type) {
    if (!_passeFiltreRuntimeType("roads", entry.type)) visible = false;
  }
  try {
    // 🩸 fillOpacity coupé AUSSI : les ronds d'extrémité de jonction sont des circleMarker REMPLIS ; avec
    // `opacity: 0` seul, le disque blanc resterait visible sous filtre.
    entry.polyline.setStyle({
      opacity:     visible ? entry.origOpacity : 0,
      fillOpacity: visible ? (entry.origFillOpacity != null ? entry.origFillOpacity : 0) : 0
    });
  } catch(e) {}
}
window._applyLevelFilterToDataRoads = function() {
  if (!Array.isArray(window._ktaDataPolylines)) return;
  window._ktaDataPolylines.forEach(_filtreNiveauSurPolylineData);
};

// Repeint les objets des calques de données après un changement de couleur de légende (construits une
// fois au chargement, sinon la couleur n'arrive qu'au rechargement). Ne touche qu'aux couleurs et aux
// opacités d'ORIGINE : l'opacité affichée appartient au filtre multi-niveau, réappliqué juste après pour
// ne pas révéler un objet masqué. `inaccessible` : setStyle pose le CanvasPattern tel quel.
window._ktaRestyleDataLayers = function() {
  const R = window.ktaResolveStyle;
  if (typeof R !== "function") return;
  const parType = {};   // mémo par (cat|type)
  function _style(cat, type) {
    const k = cat + "|" + type;
    if (!(k in parType)) parType[k] = R(cat, type);
    return parType[k];
  }
  (window._ktaDataPolylines || []).forEach(function(e) {
    if (!e || !e.polyline || !e.type) return;
    const s = _style("traces", e.type);
    if (!s) return;
    try { e.polyline.setStyle({ color: s.color }); } catch(err) {}
  });
  (window._ktaDataPolygons || []).forEach(function(e) {
    if (!e || !e.polygon || !e.type) return;
    const s = _style("zones", e.type);
    if (!s) return;
    if (s.fillOpacity != null) e.origFillOpacity = s.fillOpacity;
    try { e.polygon.setStyle({ color: s.color, fillColor: s.fillColor }); } catch(err) {}
  });
  (window._ktaDataStructurePolygons || []).forEach(function(e) {
    if (!e || !e.polygon || !e.type) return;
    const s = _style("structures", e.type);
    if (!s) return;
    if (s.fillOpacity != null) e.origFillOpacity = s.fillOpacity;
    try { e.polygon.setStyle({ color: s.color, fillColor: s.fillColor || s.color }); } catch(err) {}
  });
  // les filtres niveau / type décident seuls des opacités
  if (typeof window._applyLevelFilterToDataRoads === "function") window._applyLevelFilterToDataRoads();
  if (typeof window._applyLevelFilterToDataZones === "function") window._applyLevelFilterToDataZones();
  if (typeof window._applyLevelFilterToDataStructures === "function") window._applyLevelFilterToDataStructures();
};

// ── Polygones des data layers (zones et structures, même format) ──────────
// `kindForRuntime` (zone | structure) vient des wrappers _applyLevelFilterToData{Zones,Structures}.
function _filtreNiveauSurPolygonData(entry, kindForRuntime) {
  if (!entry || !entry.polygon) return;
  // Zone sur plusieurs niveaux (`niveaux`) : visible si l'un d'eux l'est.
  let visible = Array.isArray(entry.niveaux) ? entry.niveaux.some(_passeFiltreDataLevel)
                                              : _passeFiltreDataLevel(entry.level);
  if (visible && entry.type && kindForRuntime) {
    if (!_passeFiltreRuntimeType(kindForRuntime, entry.type)) visible = false;
  }
  try {
    entry.polygon.setStyle({
      opacity:     visible ? entry.origOpacity     : 0,
      fillOpacity: visible ? entry.origFillOpacity : 0
    });
  } catch(e) {}
  // Sol abaissé qui débouche (zones.js > ktaMarquesDebouche) : flèche avec la zone ; contour de l'ouverture quand la
  // zone est cachée par son niveau mais que celui du dessous est affiché.
  if (entry.marques) {
    const d = typeof window.ktaDeboucheZone === "function" ? window.ktaDeboucheZone(entry) : null;
    const typeOk = !kindForRuntime || !entry.type || _passeFiltreRuntimeType(kindForRuntime, entry.type);
    const dessous = !visible && typeOk && !!d && _passeFiltreDataLevel(d.dessous);
    const montrer = function (l, oui) {
      l.forEach(function (c) {
        try {
          if (typeof c.setOpacity === "function") c.setOpacity(oui ? 1 : 0);
          else c.setStyle({ opacity: oui ? (c.options._ktaOpacite || 1) : 0 });
        } catch (e) { /* couche retirée */ }
      });
    };
    entry.marques.niveau.concat(entry.marques.dessous).forEach(function (c) {
      if (c.options && c.options._ktaOpacite === undefined && typeof c.setStyle === "function") {
        c.options._ktaOpacite = c.options.opacity;
      }
    });
    montrer(entry.marques.niveau, visible);
    montrer(entry.marques.dessous, dessous);
  }
}
window._applyLevelFilterToDataZones = function() {
  if (!Array.isArray(window._ktaDataPolygons)) return;
  window._ktaDataPolygons.forEach(function(e) { _filtreNiveauSurPolygonData(e, "zones"); });
};

window._applyLevelFilterToDataStructures = function() {
  if (!Array.isArray(window._ktaDataStructurePolygons)) return;
  window._ktaDataStructurePolygons.forEach(function(e) { _filtreNiveauSurPolygonData(e, "structs"); });
  // Structures d'un niveau entremêlé du dessous, grisées (structures.js) : niveaux ou types affichés ont changé.
  if (typeof window.ktaPrevoirStructuresRecoupe === "function") window.ktaPrevoirStructuresRecoupe();
};

// ── Tout ce que porte le plan : session + calques de données ──────────
// 🩸 Compter la session seule rend « (0) » sur un plan importé (tout le relevé est dans un calque) et
// l'export PDF, qui désactive une case à compteur nul, n'exporte plus rien. Le compte juste se fait ici.
// Sert à COMPTER, pas à dessiner : les exports peignent calque par calque, selon les cases de leur modale.
window.ktaAnnotationsCompletes = function (famille) {
  const paires = {
    points:     ["getEditorPoints", "getAllEmbeddedPoints"],
    roads:      ["getRoads",        "getAllEmbeddedRoads"],
    zones:      ["getZones",        "getAllEmbeddedZones"],
    structures: ["getStructures",   "getAllEmbeddedStructures"]
  };
  const p = paires[famille];
  if (!p) return [];
  const lire = function (nom) {
    return (typeof window[nom] === "function" ? window[nom]() : []) || [];
  };
  return lire(p[0]).concat(lire(p[1]));
};

// Exports : la liste de session sans les objets qu'une extension marque, quand la case « validés seulement » est
// cochée (ktaExtensions.js > filtrerPourExport) ; sinon LA MÊME liste (même référence : un appelant teste par là si un
// filtre agit).
window.ktaExportEtatsFiltres = function (liste) {
  const X = window.KtaExtensions;
  return (X && typeof X.filtrerPourExport === "function") ? X.filtrerPourExport(liste) : (Array.isArray(liste) ? liste : []);
};

// ── Calque en modification : sa copie de session le REMPLACE dans toute lecture du plan ──────────
// ⚠️ contrat : les objets d'un calque rapatrié (CalqueSession.estRapatrie) ne sortent ni de getAllEmbedded* (les
// quatre, road.js compris) ni des lectures directes des registres (obstacles de l'itinéraire, collisions du tracker,
// volume exploité, export KMZ, carte de chaleur, comptes des filtres), ni des relectures de son fichier (recherche,
// export avancé). 🩸 Le verrou ne fait que MASQUER le
// groupe du calque : lu quand même, l'original doublait sa copie (graphe, comptes, obstacles) et un objet supprimé
// de la copie revenait dans l'itinéraire et la vue 3D. La carte 2D, elle, dessine l'original si l'on recoche sa
// case (comparaison voulue) ; rien d'autre ne le lit, pas même l'export avancé (exporter.js >
// _calqueEnModification : sa case n'exporte plus l'original).
// Restitution, rapatriement : CalqueSession invalide les caches (RoadGraph, KtaGalerie).
window.ktaCalquesEnModification = function() {
  const CS = window.CalqueSession;
  try { return (CS && typeof CS.listeRapatries === "function") ? CS.listeRapatries() : []; } catch (e) { return []; }
};

// Entrées d'un registre de calque (`_ktaDataMarkers` → `_ktaLayerId`, polygones et structures → `layerId`) sans
// celles d'un calque en modification. Aucun calque rapatrié : la MÊME liste (cache par identité de tracking.js).
window.ktaHorsCalquesEnModification = function(liste) {
  if (!Array.isArray(liste)) return [];
  const ex = window.ktaCalquesEnModification();
  if (!ex.length) return liste;
  return liste.filter(function(e) {
    if (!e) return false;
    return ex.indexOf(e._ktaLayerId !== undefined ? e._ktaLayerId : e.layerId) < 0;
  });
};

// ── Getters publics des data layers ──────────
// ⚠️ getAllEmbeddedPoints → [{x, y, nom, id, tags, level, layerId, description?, uid?, updatedAt?}], même
// format que window.getEditorPoints (concaténation directe). Lu sur _ktaDataMarkers (_ktaLevel, _ktaNom, _ktaId,
// _ktaTags…) ; x = lng, y = imageHeight - lat (inverse de convertCoord). Sans lui, stats et exports ne
// verraient que la session. Calque en modification exclu (voir plus haut).
window.getAllEmbeddedPoints = function() {
  if (!Array.isArray(window._ktaDataMarkers)) return [];
  const imgH = (window.APP_CONFIG && window.APP_CONFIG.imageHeight) || 0;
  const exclus = window.ktaCalquesEnModification();
  const out = [];
  window._ktaDataMarkers.forEach(function(m) {
    if (!m || typeof m.getLatLng !== "function") return;
    if (exclus.length && exclus.indexOf(m._ktaLayerId) >= 0) return;
    try {
      const ll = m.getLatLng();
      const item = {
        x:     ll.lng,
        y:     imgH - ll.lat,
        nom:   m._ktaNom  || "",
        id:    m._ktaId   || "",
        tags:  Array.isArray(m._ktaTags) ? m._ktaTags : [],
        level: (typeof m._ktaLevel === "number") ? m._ktaLevel : 0,
        layerId: m._ktaLayerId || null
      };
      // Passage entre niveaux (poiJonction.js) : l'itinéraire et les exports lisent ces deux champs.
      if (Array.isArray(m._ktaNiveauxSrc)) item.niveaux = m._ktaNiveauxSrc;
      if (Array.isArray(m._ktaAccroches)) item.accroches = m._ktaAccroches;
      // Point précis (poiPrecis.js) : la vue 3D et l'itinéraire le lisent, les exports non.
      if (m._ktaPrecis) item.precis = m._ktaPrecis;
      if (m._ktaDescription) item.description = m._ktaDescription;
      if (m._ktaUid) item.uid = m._ktaUid;
      if (typeof m._ktaUpdatedAt === "number") item.updatedAt = m._ktaUpdatedAt;
      out.push(item);
    } catch(e) {}
  });
  return out;
};

// Zone d'un fichier lu (calque, plan-config) : copie convertie si elle porte l'ancien marqueur `jonction: true`
// (zones.js > ktaZoneJonctionEnType), sinon la zone elle-même ; le JSON lu n'est jamais modifié.
window.ktaZoneLue = function(z) {
  if (!z || z.jonction !== true || typeof window.ktaZoneJonctionEnType !== "function") return z;
  const c = Object.assign({}, z);
  window.ktaZoneJonctionEnType(c);
  return c;
};

// Zones embarquées → [{type, points, level, niveaux?, comble?, nature?, debouche?, layerId, description?, uid?,
// updatedAt?}],
// même format que window.getZones() : les exports (KMZ en tête) incluent tout le contenu visible, pas seulement
// la session. Calque en modification exclu.
window.getAllEmbeddedZones = function() {
  if (!Array.isArray(window._ktaDataPolygons)) return [];
  const exclus = window.ktaCalquesEnModification();
  return window._ktaDataPolygons
    .filter(function(e) {
      if (e && exclus.length && exclus.indexOf(e.layerId) >= 0) return false;
      return e && e.type && Array.isArray(e.points) && e.points.length >= 3;
    })
    .map(function(e) {
      const out = { type: e.type, points: e.points, level: e.level || 0, layerId: e.layerId || null };
      if (Array.isArray(e.niveaux) && e.niveaux.length >= 2) out.niveaux = e.niveaux.slice();
      if (Number.isFinite(e.comble)) out.comble = e.comble;
      if (e.nature) out.nature = e.nature;
      if (e.debouche === true) out.debouche = true;
      if (Array.isArray(e.rampes) && e.rampes.length) {
        out.rampes = e.rampes.map(function (r) { return r.fin ? { bord: r.bord, fin: r.fin } : { bord: r.bord }; });
      }
      if (e.description) out.description = e.description;
      if (e.condamne === true) out.condamne = true;
      if (e.uid) out.uid = e.uid;
      if (typeof e.updatedAt === "number") out.updatedAt = e.updatedAt;
      return out;
    });
};

// Structures embarquées (export KMZ/GPX, Vue OSM, exports image, Mode Secours).
// ⚠️ Le pathfinder ne fait aucune arête d'une structure ; il lit `mur-ligne` comme obstacle dur, directement
// dans le registre (pathfinder.js > _collecterMursLigne), comme les zones `inaccessible`. Calque en modification
// exclu.
window.getAllEmbeddedStructures = function() {
  if (!Array.isArray(window._ktaDataStructurePolygons)) return [];
  const exclus = window.ktaCalquesEnModification();
  return window._ktaDataStructurePolygons
    .filter(function(e) {
      // minimum de points selon la géométrie : polyligne (fronts, mur en ligne, arc) 2, polygone (piliers, mur) 3
      if (!e || !e.type || !Array.isArray(e.points)) return false;
      if (exclus.length && exclus.indexOf(e.layerId) >= 0) return false;
      // 🩸 Géométrie lue dans la légende (structures.js > _isPolylineType) : un test littéral front-1/front-2
      // ferait tomber un type CUSTOM polyligne à 2 points, visible à l'écran mais absent de la Vue OSM et des
      // exports. Repli sur le test littéral si structures.js n'est pas chargé.
      const isPolyline = (typeof window.isStructurePolylineType === "function")
        ? window.isStructurePolylineType(e.type)
        : (e.type === "mur-ligne" || e.type === "front-1" || e.type === "front-2" || e.type === "arc");
      const minPts = isPolyline ? 2 : 3;
      return e.points.length >= minPts;
    })
    .map(function(e) {
      const out = { type: e.type, points: e.points, level: e.level || 0, layerId: e.layerId || null };
      if (e.description) out.description = e.description;
      if (e.condamne === true) out.condamne = true;
      if (e.uid) out.uid = e.uid;
      if (typeof e.updatedAt === "number") out.updatedAt = e.updatedAt;
      return out;
    });
};

// 🩸 Jeton de génération : bumpé par main.js > _libererRessourcesPlanPrecedent ; chaque boucle rAF de
// chargement le capture et sort s'il a changé, sinon elle ajoute des markers dans le layer du plan
// précédent (layerGroup orphelin retenu, fuite mémoire).
window._ktaDataLayerLoadToken = window._ktaDataLayerLoadToken || 0;

// ── Culling viewport des markers de data layers (réglage ULTRA `viewportCull`) ──────────
// Miroir de road.js > _viewportCull : marge de 10 % ; hors vue à la création → pas d'addTo, marker gardé
// dans _ktaDataMarkers (`_ktaVpHidden = true`) ; _refreshDataMarkersViewport() ajuste au moveend/zoomend ;
// réglage OFF → tout est réintégré. Hors périmètre : le tracker (layer dédié), le marker en création.
// ⚠️ Exposé sur window : editor.js, lostMode.js et secoursMode.js l'appliquent à LEURS markers.

// true si le marker est dans la vue de window.map élargie de `padFraction` (défaut 0.1).
// true aussi sans carte : on ne cache rien par erreur au boot.
function _markerInViewportPadded(marker, padFraction) {
  if (!window.map || !marker) return true;
  try {
    const pad = (padFraction != null) ? padFraction : 0.1;
    // 🩸 Sous rotation, getBounds() rend le rectangle NON tourné ; zoneVisible() rend l'empreinte réelle.
    const base = (window.MapBearing && window.MapBearing.zoneVisible
                  ? window.MapBearing.zoneVisible(0) : null) || window.map.getBounds();
    const b = base.pad(pad);
    return b.contains(marker.getLatLng());
  } catch(e) { return true; }
}
window._markerInViewportPadded = _markerInViewportPadded;

// Re-rend les markers de data layers selon la vue (crochet moveend/zoomend de _bindMarkerViewportHook).
// Réglage OFF : tous les markers cachés sont réintégrés ; ON : ajout / retrait selon la vue élargie.
// Idempotent.
window._refreshDataMarkersViewport = function() {
  // Un seul crochet moveend/zoomend sert aussi les markers de session (editor.js) et les tracés du plan.
  if (typeof window._refreshEditorMarkersViewport === "function") {
    window._refreshEditorMarkersViewport();
  }
  window._refreshDataPolylinesUltra();

  if (!Array.isArray(window._ktaDataMarkers) || window._ktaDataMarkers.length === 0) return;
  const _vpcOn = !!(window.PerfUltra && window.PerfUltra.get("viewportCull"));

  if (!_vpcOn) {
    // réglage coupé en cours de session : retour à l'état normal
    window._ktaDataMarkers.forEach(function(m) {
      if (m && m._ktaVpHidden && m._ktaLayer) {
        try { m.addTo(m._ktaLayer); } catch(e) {}
        m._ktaVpHidden = false;
      }
    });
    return;
  }

  window._ktaDataMarkers.forEach(function(m) {
    if (!m || !m._ktaLayer) return;
    const inside = _markerInViewportPadded(m, 0.1);
    if (inside && m._ktaVpHidden) {
      try { m.addTo(m._ktaLayer); } catch(e) {}
      m._ktaVpHidden = false;
    } else if (!inside && !m._ktaVpHidden) {
      window.ktaRetirerCalque(m, m._ktaLayer);
      m._ktaVpHidden = true;
    }
  });
};

// 🩸 Les tracés d'un plan sont créés ICI et n'entrent jamais dans `roadsData` (road.js) : viewportCull et
// decim doivent donc les traiter à part, sinon ils n'agissent pas sur le cas pour lequel ils existent.
// Règles calquées sur road.js :
//   • viewportCull : bbox (coords plan, calculée une fois) hors de l'écran élargi de 10 % → retirée de SON
//     calque (jamais de la carte : un calque décoché reste décoché). Le filtre niveau / type reste actif.
//   • decim : points simplifiés selon le zoom (ktaDecimerPointsTrace) ; `entry.points` reste intact
//     (exports, itinéraire, heatmap le lisent).
//   • réglage coupé → tout est réintégré, géométrie d'origine rendue.
function _bboxEntreeData(e) {
  if (e._ktaBb !== undefined) return e._ktaBb;
  let b = null;
  if (Array.isArray(e.points) && e.points.length) {
    b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    e.points.forEach(function(p) {
      if (p.x < b.minX) b.minX = p.x;
      if (p.x > b.maxX) b.maxX = p.x;
      if (p.y < b.minY) b.minY = p.y;
      if (p.y > b.maxY) b.maxY = p.y;
    });
  } else if (e.polyline && typeof e.polyline.getLatLng === "function") {
    // rond d'extrémité de jonction : un seul point
    const ll = e.polyline.getLatLng();
    const H = (window.APP_CONFIG && window.APP_CONFIG.imageHeight) || 0;
    b = { minX: ll.lng, maxX: ll.lng, minY: H - ll.lat, maxY: H - ll.lat };
  }
  e._ktaBb = b;
  return b;
}

function _boiteVueData() {
  if (!window.map) return null;
  try {
    const base = (window.MapBearing && window.MapBearing.zoneVisible
                  ? window.MapBearing.zoneVisible(0) : null) || window.map.getBounds();
    const sw = base.getSouthWest(), ne = base.getNorthEast();
    const H = (window.APP_CONFIG && window.APP_CONFIG.imageHeight) || 0;
    const padW = (ne.lng - sw.lng) * 0.1, padH = (ne.lat - sw.lat) * 0.1;
    return { minX: sw.lng - padW, maxX: ne.lng + padW, minY: H - (ne.lat + padH), maxY: H - (sw.lat - padH) };
  } catch(e) { return null; }
}

window._refreshDataPolylinesUltra = function() {
  const liste = window._ktaDataPolylines;
  if (!Array.isArray(liste) || liste.length === 0) return;
  const P = window.PerfUltra;
  const cullOn  = !!(P && P.get("viewportCull") && window.map);
  const decimOn = !!(P && P.get("decim") && typeof window.ktaDecimerPointsTrace === "function");
  const vue = cullOn ? _boiteVueData() : null;
  const eps = (decimOn && typeof window.ktaEpsilonDecimation === "function") ? window.ktaEpsilonDecimation() : 0;
  liste.forEach(function(e) {
    if (!e || !e.polyline || !e.groupe) return;
    // 1) décimation, seulement quand l'epsilon change (un par palier de zoom)
    if (Array.isArray(e.points) && e.points.length > 8 && typeof e.polyline.setLatLngs === "function") {
      const voulu = decimOn ? eps : 0;
      if ((e._ktaEps || 0) !== voulu) {
        const d = voulu > 0 ? window.ktaDecimerPointsTrace(e.points) : null;
        const pts = d ? d.points : e.points;
        try { e.polyline.setLatLngs(pts.map(function(p) { return convertCoord(p.x, p.y); })); } catch(err) {}
        e._ktaEps = d ? voulu : 0;
      }
    }
    // 2) hors écran
    let dedans = true;
    if (cullOn && vue) {
      const b = _bboxEntreeData(e);
      if (b) dedans = !(b.maxX < vue.minX || b.minX > vue.maxX || b.maxY < vue.minY || b.minY > vue.maxY);
    }
    if (dedans && e._ktaVpHidden) {
      try { e.groupe.addLayer(e.polyline); } catch(err) {}
      e._ktaVpHidden = false;
    } else if (!dedans && !e._ktaVpHidden) {
      try { e.groupe.removeLayer(e.polyline); } catch(err) {}
      e._ktaVpHidden = true;
    }
  });
};

// Un changement de réglage agit tout de suite. Abonnement unique (PerfUltra survit au changement de plan).
(function _brancherUltraSurTracesData() {
  let fait = false;
  function essayer() {
    if (fait) return;
    if (!window.PerfUltra || typeof window.PerfUltra.onChange !== "function") return;
    fait = true;
    // viewportCull touche aussi les POI des calques (sans quoi ils attendraient le prochain moveend).
    window.PerfUltra.onChange(function(cles) {
      if (cles.indexOf("viewportCull") >= 0) window._refreshDataMarkersViewport();
      else if (cles.indexOf("decim") >= 0) window._refreshDataPolylinesUltra();
    });
  }
  essayer();
  if (!fait) document.addEventListener("DOMContentLoaded", essayer);
})();

// Pose le crochet moveend/zoomend qui appelle _refreshDataMarkersViewport. Idempotent par carte
// (map._mkmMarkerHookBound) : nouveau plan = nouvelle carte = nouveau branchement. false sans carte.
window._bindMarkerViewportHook = function() {
  if (!window.map) return false;
  if (window.map._mkmMarkerHookBound) return true;
  try {
    window.map.on("moveend zoomend", window._refreshDataMarkersViewport);
    window.map._mkmMarkerHookBound = true;
    return true;
  } catch(e) { return false; }
};

function ajouterPointsDepuisJSON(url, layer) {
  // 🩸 La largeur des fronts dépend du zoom et un plan importé porte ses structures ICI : sans cet appel,
  // ses traits restent à 10 px à tout zoom. Idempotent.
  try { if (typeof window.brancherLargeurFronts === "function") window.brancherLargeurFronts(); } catch (e) {}
  const _loadToken = window._ktaDataLayerLoadToken;

  // Sans ce crochet, les markers cachés au boot ne réapparaîtraient jamais.
  if (typeof window._bindMarkerViewportHook === "function") {
    window._bindMarkerViewportHook();
  }

  // Retrouve le calque (dataLayerGroups) de ce JSON : layerId / layerLabel pour le bouton ⭐.
  function _resolveLayerInfo(targetLayer) {
    if (!window.dataLayerGroups) return null;
    for (const id in window.dataLayerGroups) {
      if (window.dataLayerGroups[id] === targetLayer) {
        let label = id;
        const cfg = window.PLAN_CONFIG && window.PLAN_CONFIG.dataLayers;
        if (Array.isArray(cfg)) {
          const lc = cfg.find(function(d) { return d.id === id; });
          if (lc && lc.label) label = lc.label;
        }
        return { layerId: id, layerLabel: label };
      }
    }
    return null;
  }
  const _layerInfo = _resolveLayerInfo(layer);

  fetch(url)
    .then(res => res.json())
    .then(json => {
      const points = normaliserPoints(json);

      // par lots de 50 : pas de gel du thread UI
      const BATCH = 50;
      let index = 0;

      function ajouterBatch() {
        // 🩸 changement de plan entre deux lots : abandon, sinon les markers atterrissent dans le layerGroup du
        // plan précédent
        if (_loadToken !== window._ktaDataLayerLoadToken) return;
        const fin = Math.min(index + BATCH, points.length);
        for (let i = index; i < fin; i++) {
          const p = points[i];
          var marker = L.marker(convertCoord(p.x, p.y), { icon: choisirIcone(p) });
          // PerfUltra noTooltips : pas de popup sur les markers de data layers (on passe par 🔍 Recherche) ;
          // les points de session restent interactifs.
          const _skipPopup = !!(window.PerfUltra && window.PerfUltra.get("noTooltips"));
          if (!_skipPopup) {
            // Popup en lecture seule (false = pas de 🗑️) avec layerInfo pour ⭐. LAZY : bindPopup reçoit une fonction,
            // appelée à l'ouverture — pas de ~10 I18n.t() × N markers au chargement.
            marker.bindPopup(function() {
              return (typeof window.buildPointPopupHtml === "function")
                ? window.buildPointPopupHtml(p, false, _layerInfo)
                : ("<b>" + (p.nom || "") + "</b><br>" + (p.description || ""));
            }, window.KTA_POPUP_OPTS);
            if (typeof window.attachPopupPhotos === "function") {
              window.attachPopupPhotos(marker, String(p.id || ""), p.uid);
            }
          }

          // multi-niveau : `level` absent → 0
          marker._ktaLevel = Number.isInteger(p.level) ? p.level : 0;
          // Passage entre niveaux : champs du calque gardés tels quels (relus par getAllEmbeddedPoints) ;
          // _ktaNiveaux = niveaux où il s'affiche, null pour un point ordinaire.
          if (Array.isArray(p.niveaux)) marker._ktaNiveauxSrc = p.niveaux;
          if (Array.isArray(p.accroches)) marker._ktaAccroches = p.accroches;
          if (p.precis && typeof p.precis === "object") marker._ktaPrecis = p.precis;
          const _pj = window.KtaPoiJonction;
          marker._ktaNiveaux = (_pj && _pj.estJonction(p)) ? _pj.niveaux(p) : null;
          if (_pj && !_skipPopup) _pj.brancherMarqueur(marker, p);
          if (window.KtaPoiPrecis) window.KtaPoiPrecis.brancherMarqueur(marker, p);
          // nom, tags, id : les placemarks KML (sinon points anonymes dans le KMZ)
          marker._ktaNom  = p.nom || "";
          marker._ktaId   = p.id  || "";
          marker._ktaTags = Array.isArray(p.tags) ? p.tags : [];
          // description embarquée (export KMZ/GPX)
          marker._ktaDescription = p.description || "";
          // 🩸 calque d'origine : sans lui, l'export ne rattache pas le point à sa case « calque »
          marker._ktaLayerId = _layerInfo ? _layerInfo.layerId : null;
          // uid posé par le Générateur sur les plans récents ; absent des anciens, on ne l'invente pas
          if (typeof p.uid === "string" && p.uid) marker._ktaUid = p.uid;
          if (typeof p.updatedAt === "number") marker._ktaUpdatedAt = p.updatedAt;
          window._ktaDataMarkers.push(marker);
          _filtreNiveauSurMarkerData(marker);

          attachMarkerDblClickZoom(marker);

          // viewport culling : pas d'addTo hors vue ; _ktaLayer garde le calque cible pour la réintégration
          marker._ktaLayer = layer;
          const _vpcMk = !!(window.PerfUltra && window.PerfUltra.get("viewportCull"));
          if (_vpcMk && !_markerInViewportPadded(marker, 0.1)) {
            marker._ktaVpHidden = true;
          } else {
            marker._ktaVpHidden = false;
            marker.addTo(layer);
          }
        }
        index = fin;
        if (index < points.length) {
          requestAnimationFrame(ajouterBatch);
        } else {
          // Points du calque tous posés, sans rendu ni signal : version montée (ktaVersionDonneesPlan).
          window.ktaMonterVersionDonnees();
        }
      }

      requestAnimationFrame(ajouterBatch);

      // Tracés embarqués en lecture seule. Multi-niveau ON : tri par level croissant (niveau N sous N+1), puis
      // chemin < secondaire < principal, comme road.js > renderRoads. OFF : ordre du JSON.
      if (Array.isArray(json.roads) && json.roads.length > 0) {
        const _mlOn = !!(window.APP_CONFIG && window.APP_CONFIG.multiLevel === true);
        let roadsToRender = json.roads;
        if (_mlOn) {
          const TYPE_ORDER = { chemin: 0, secondaire: 1, principal: 2 };
          roadsToRender = [...json.roads].sort(function(a, b) {
            const la = Number.isInteger(a.level) ? a.level : 0;
            const lb = Number.isInteger(b.level) ? b.level : 0;
            if (la !== lb) return la - lb;  // bas en-dessous, haut au-dessus
            return (TYPE_ORDER[a.type] != null ? TYPE_ORDER[a.type] : 99) -
                   (TYPE_ORDER[b.type] != null ? TYPE_ORDER[b.type] : 99);
          });
        }
        // un seul renderRoads en fin de boucle (pas un par registerEmbeddedRoad)
        let _ktaEmbeddedRoadRegistered = false;
        roadsToRender.forEach(function(road) {
          if (!road.points || road.points.length < 2) return;
          const style = _ktaStyleMap("traces", road.type) || { color: "#ffffff", weight: 5, opacity: 1 };
          const latlngs = road.points.map(function(p) { return convertCoord(p.x, p.y); });
          // Polyline visible non interactive ; si une note est embarquée, ghost TRANSPARENTE épaisse par-dessus
          // pour la popup en lecture seule (clic facile au doigt).
          const hasNoteRO = !!(road.description && String(road.description).trim());
          const polyline = L.polyline(latlngs, Object.assign({}, style, { interactive: false })).addTo(layer);
          if (hasNoteRO && typeof window.attacherNotePopup === "function") {
            const _roadEmojisRO = { principal: "🟩", secondaire: "🟪", chemin: "🟨", jonction: "🪜", itinerary: "🗺️" };
            const _icoTypeRO = { jonction: "m-echelle", itinerary: "route" };
            function _roadROTitle(t) {
              if (window.LegendCustomization && typeof window.LegendCustomization.findCustomEntry === "function") {
                if (String(t).startsWith("cust-")) {
                  const e = window.LegendCustomization.findCustomEntry(t);
                  if (e) return e.label;
                }
                if (_roadEmojisRO[t]) return window.LegendCustomization.getLabel("traces", t);
              }
              const LBL = {
                principal:  window.I18n.t("utils.tracePopup.principal"),
                secondaire: window.I18n.t("utils.tracePopup.secondaire"),
                chemin:     window.I18n.t("utils.tracePopup.chemin"),
                jonction:   window.I18n.t("utils.tracePopup.jonction"),
                itinerary:  window.I18n.t("utils.tracePopup.itinerary")
              };
              return LBL[t] || window.I18n.t("utils.tracePopup.fallback", { type: t });
            }
            const ghostRO = L.polyline(latlngs, {
              weight:              Math.max((style.weight || 3) + 14, 18),
              opacity:             0,
              interactive:         true,
              bubblingMouseEvents: false
            });
            // ghost attaché seulement si aucun mode d'édition n'est actif (sinon par _kta_syncDataLayerNoteGhosts)
            if (window._aucunModeEditionActif()) {
              ghostRO.addTo(layer);
            }
            window._kta_dataLayerNoteGhosts.push({ ghost: ghostRO, parent: layer });
            window.attacherNotePopup(
              ghostRO,
              function() { return road.description; },
              null,
              function() { return _roadROTitle(road.type); },
              { mode: "readonly", objet: road, ico: _icoTypeRO[road.type] || null,
                pastille: _icoTypeRO[road.type] ? null : { cat: "traces", cle: road.type } }
            );
          }
          // registre du filtre multi-niveau (level absent → 0) ; type, points et description pour
          // getAllEmbeddedRoads (export KMZ/GPX)
          const entry = {
            // 🩸 sans l'id du calque, l'export ne sait pas quel objet vient de quel calque (cases « calques »)
            layerId:      _layerInfo ? _layerInfo.layerId : null,
            polyline:    polyline,
            groupe:      layer,   // calque parent (réglages ULTRA)
            type:        road.type,
            points:      road.points,
            level:       Number.isInteger(road.level) ? road.level : 0,
            // jonction : niveaux reliés, lus par le filtre d'affichage, la carte de chaleur et les niveaux occupés
            fromLevel:   Number.isInteger(road.fromLevel) ? road.fromLevel : undefined,
            toLevel:     Number.isInteger(road.toLevel) ? road.toLevel : undefined,
            description: road.description || undefined,
            uid:         (typeof road.uid === "string" && road.uid) ? road.uid : undefined,
            updatedAt:   (typeof road.updatedAt === "number") ? road.updatedAt : undefined,
            origOpacity: style.opacity ?? 1
          };
          window._ktaDataPolylines.push(entry);
          _filtreNiveauSurPolylineData(entry);
          // Registre de road.js avec le layerGroup du calque (intersections filtrées par visibilité). skipRender :
          // un seul rendu en fin de lot.
          if (typeof window.registerEmbeddedRoad === "function") {
            window.registerEmbeddedRoad(road, layer, true);
            _ktaEmbeddedRoadRegistered = true;
          }

          // ronds magenta aux extrémités des jonctions (parité avec road.js > renderRoads)
          if (road.type === "jonction" && road.points.length >= 2) {
            const endpts = [road.points[0], road.points[road.points.length - 1]];
            endpts.forEach(function(pt) {
              const cm = L.circleMarker(convertCoord(pt.x, pt.y), Object.assign({
                color:       "#ff4ecb",   // bord magenta cohérent avec polyline
                fillColor:   "#ffffff",   // intérieur blanc = contraste
                fillOpacity: 1,
                interactive: false,
                ktaRondJonction: true
              }, window.ktaTailleRondJonction())).addTo(layer);
              // mêmes niveaux que la polyline : le filtre niveau masque aussi les ronds
              window._ktaDataPolylines.push({
                polyline:        cm,
                groupe:          layer,
                // 🩸 `type` obligatoire : sans lui, le filtre runtime par type saute ces ronds (`if (entry.type)`)
                // et le filtre de niveau ne lit pas fromLevel / toLevel
                type:            road.type,
                level:           entry.level,
                fromLevel:       entry.fromLevel,
                toLevel:         entry.toLevel,
                origOpacity:     1,
                // 🩸 disque REMPLI : le masquage doit couper fillOpacity
                origFillOpacity: 1
              });
            });
          }
        });
        // un seul rendu en fin de lot ; no-op si road.js n'est pas prêt
        if (_ktaEmbeddedRoadRegistered && window.map && window.roadInitialized &&
            typeof window.renderRoads === "function") {
          window.renderRoads();
        }
        window._refreshDataPolylinesUltra();
      }

      // Structures embarquées en lecture seule (structure.json est un data layer comme un autre).
      if (Array.isArray(json.structures) && json.structures.length > 0) {
        // Styles du résolveur (mêmes valeurs qu'en session). Ordre Z : mur < mur-ligne < pilier-2 < pilier-1 =
        // pilier à bras < front-2 < front-1 < arc (fronts devant, l'arc par-dessus) ; multi-niveau : level croissant
        // d'abord (structures.js > renderStructures).
        const ordreStruct = { "mur": 0, "mur-ligne": 1, "pilier-2": 2, "pilier-1": 3, "pilier-bras": 3, "front-2": 4,
          "front-1": 5, "arc": 6 };
        const _multiLevelOnSort = !!(window.APP_CONFIG && window.APP_CONFIG.multiLevel === true);
        const structuresTriees = [...json.structures].sort(function(a, b) {
          if (_multiLevelOnSort) {
            const la = Number.isInteger(a.level) ? a.level : 0;
            const lb = Number.isInteger(b.level) ? b.level : 0;
            if (la !== lb) return la - lb;
          }
          return (ordreStruct[a.type] ?? 99) - (ordreStruct[b.type] ?? 99);
        });
        // registre du filtre multi-niveau (équivalent de _ktaDataPolygons), créé au 1er chargement
        if (!Array.isArray(window._ktaDataStructurePolygons)) {
          window._ktaDataStructurePolygons = [];
        }
        structuresTriees.forEach(function(structure) {
          const style = _ktaStyleMap("structures", structure.type, "mur");
          const isPolyline = !!(style && style.isPolyline);
          const minPts = isPolyline ? 2 : 3;
          if (!structure.points || structure.points.length < minPts) return;
          const latlngs = structure.points.map(function(p) { return convertCoord(p.x, p.y); });
          // note en lecture seule ; ghost épais pour les fronts si note présente
          const hasNoteROStruct = !!(structure.description && String(structure.description).trim());
          let leafletLayer;
          if (isPolyline) {
            // front : polyline épaisse non interactive (ghost par-dessus si note) ; arc : trait rayé
            leafletLayer = window.ktaPolylineStructure(latlngs, style, {
              color:    style.color,
              weight:   style.weight,
              opacity:  style.opacity,
              lineCap:  "round",
              lineJoin: "round",
              // 🩸 MÊME CLASSE que les structures de session : sans elle, la largeur reste figée à 10 px sur les plans
              // importés, ceux qui portent des milliers de fronts.
              interactive: false,
              // règle « mur sous pilier et front » (structures.js > ktaOrdonnerMursCarte), lue à l'ajout
              ktaStructType:   structure.type,
              ktaStructNiveau: structure.level
            }).addTo(layer);
          } else {
            // pilier / mur : polygone rempli, l'aire capte les clics ; pilier à bras : barré (classe de la session)
            leafletLayer = window.ktaPolygoneStructure(latlngs, style, Object.assign({}, style, {
              interactive: hasNoteROStruct, ktaStructType: structure.type, ktaStructNiveau: structure.level
            })).addTo(layer);
          }
          if (hasNoteROStruct && typeof window.attacherNotePopup === "function") {
            function _structROTitle(t) {
              const _integreRO = (window.KTA_STRUCTURE_TYPES_BUILTIN || []).indexOf(t) >= 0;
              if (window.LegendCustomization && typeof window.LegendCustomization.findCustomEntry === "function") {
                if (String(t).startsWith("cust-")) {
                  const e = window.LegendCustomization.findCustomEntry(t);
                  if (e) return e.label;
                }
                if (_integreRO) return window.LegendCustomization.getLabel("structures", t);
              }
              return _integreRO ? window.I18n.t("struct.popup." + t)
                : window.I18n.t("struct.popup.fallback", { type: t });
            }
            let cibleStructRO = leafletLayer;
            if (isPolyline) {
              const ghostStructRO = L.polyline(latlngs, {
                weight:              Math.max((style.weight || 10) + 12, 22),
                opacity:             0,
                interactive:         true,
                bubblingMouseEvents: false,
                ktaArcDessus:        !!style.rayures   // suit l'arc au-dessus des tracés (structures.js)
              });
              if (window._aucunModeEditionActif()) {
                ghostStructRO.addTo(layer);
              }
              window._kta_dataLayerNoteGhosts.push({ ghost: ghostStructRO, parent: layer });
              cibleStructRO = ghostStructRO;
            }
            window.attacherNotePopup(
              cibleStructRO,
              function() { return structure.description; },
              null,
              function() { return _structROTitle(structure.type); },
              { mode: "readonly", pastille: { cat: "structures", cle: structure.type }, objet: structure }
            );
          }
          // clé `polygon` gardée pour _filtreNiveauSurPolygonData (une polyline supporte aussi setStyle)
          const entry = {
            polygon:         leafletLayer,
            // 🩸 calque d'origine (cf. tracés)
            layerId:         _layerInfo ? _layerInfo.layerId : null,
            type:            structure.type,
            points:          structure.points,
            level:           Number.isInteger(structure.level) ? structure.level : 0,
            description:     structure.description || undefined,
            // Mur en ligne déclaré « galerie volontairement condamnée » (verifierPlan.js) : gardé pour C1.
            condamne:        structure.condamne === true ? true : undefined,
            uid:             (typeof structure.uid === "string" && structure.uid) ? structure.uid : undefined,
            updatedAt:       (typeof structure.updatedAt === "number") ? structure.updatedAt : undefined,
            origOpacity:     style.opacity     ?? 1,
            origFillOpacity: style.fillOpacity ?? 0.85
          };
          window._ktaDataStructurePolygons.push(entry);
          _filtreNiveauSurPolygonData(entry);
        });
        if (typeof window.ktaPrevoirStructuresRecoupe === "function") window.ktaPrevoirStructuresRecoupe();
      }

      // Zones embarquées en lecture seule. Ordre (KTA_ORDRE_ZONES) : jonction (arrière) → eau → masse au sol →
      // remblais → effondrement → inaccessible (avant).
      if (Array.isArray(json.zones) && json.zones.length > 0) {
        // `inaccessible` : hachures en CanvasPattern (styleResolver.js), sur le canvas commun comme les autres.
        const zonesTriees = json.zones.map(window.ktaZoneLue).sort(function(a, b) {
          const ordre = window.KTA_ORDRE_ZONES || {};
          return (ordre[a && a.type] ?? 99) - (ordre[b && b.type] ?? 99);
        });
        zonesTriees.forEach(function(zone) {
          if (!zone || !zone.points || zone.points.length < 3) return;
          const style = _ktaStyleMap("zones", zone.type, "remblais", 
            typeof window.ktaStyleOptsZone === "function" ? window.ktaStyleOptsZone(zone) : undefined);
          const latlngs = zone.points.map(function(p) { return convertCoord(p.x, p.y); });
          // Masse au sol : fiche même sans note (elle seule dit sa part comblée).
          const hasNoteROZone = !!(zone.description && String(zone.description).trim()) || zone.type === "masse-sol";
          const polyOpts = Object.assign({}, style, { interactive: hasNoteROZone });
          // Masse au sol : liseré grené, posé avant le polygone (zones.js > ktaLisereZone) ; il suit la visibilité de
          // la zone avec ses marques de niveau (_filtreNiveauSurPolygonData).
          const lisere = typeof window.ktaLisereZone === "function" ? window.ktaLisereZone(zone, layer, style) : [];
          const polygon = L.polygon(latlngs, polyOpts).addTo(layer);
          // Masse au sol, eau : chevrons de ses pentes posées (zones.js > ktaChevronsRampes).
          if (typeof window.ktaChevronsRampes === "function") window.ktaChevronsRampes(zone, layer, style.color);
          // Sol abaissé qui débouche : flèche ↓ sur son niveau, contour de l'ouverture sur celui du dessous ; les deux
          // jeux sont posés, _filtreNiveauSurPolygonData montre celui du niveau affiché.
          const marques = typeof window.ktaMarquesDebouche !== "function" ? null : {
            niveau: lisere.concat(window.ktaMarquesDebouche(zone, layer, style.color, "niveau")),
            dessous: window.ktaMarquesDebouche(zone, layer, style.color, "dessous")
          };
          if (hasNoteROZone && typeof window.attacherNotePopup === "function") {
            const _zoneEmojisRO = { eau: "💧", remblais: "⬛", "masse-sol": "", effondrement: "🟥",
              inaccessible: "⛔", pente: "🪜" };
            function _zoneROTitle(t) {
              if (t === "masse-sol" && window.KtaMasseSol) return window.KtaMasseSol.titre(zone);
              if (window.LegendCustomization && typeof window.LegendCustomization.findCustomEntry === "function") {
                if (String(t).startsWith("cust-")) {
                  const e = window.LegendCustomization.findCustomEntry(t);
                  if (e) return e.label;
                }
                // Type built-in (clé présente, même sans émoji : masse au sol) → libellé de la légende.
                if (Object.prototype.hasOwnProperty.call(_zoneEmojisRO, t)) {
                  return window.LegendCustomization.getLabel("zones", t);
                }
              }
              const LBL = {
                eau:          "💧 Eau",
                remblais:     "⬛ Comblé",
                "masse-sol":  "Sol relevé / abaissé",
                effondrement: "🟥 Effondrement",
                inaccessible: "⛔ Inaccessible",
                pente:        "🪜 Zone Jonction"
              };
              return LBL[t] || ("Zone " + t);
            }
            window.attacherNotePopup(
              polygon,
              function() { return zone.description; },
              null,
              function() { return _zoneROTitle(zone.type); },
              { mode: "readonly", pastille: { cat: "zones", cle: zone.type }, objet: zone }
            );
          }
          // registre du filtre multi-niveau ; `type` + `points` (coords plan) : le Pathfinder y lit les zones
          // inaccessibles, contrainte dure.
          const entry = {
            polygon:         polygon,
            // 🩸 calque d'origine (cf. tracés)
            layerId:         _layerInfo ? _layerInfo.layerId : null,
            type:            zone.type,
            points:          zone.points,
            level:           Number.isInteger(zone.level) ? zone.level : 0,
            // Zone sur plusieurs niveaux (poiJonction.js > ktaNiveauxObjet) : liste normalisée, `level` inclus.
            niveaux:         (Array.isArray(zone.niveaux) && typeof window.ktaNiveauxObjet === "function")
                               ? window.ktaNiveauxObjet(zone) : undefined,
            // Masse au sol : part comblée (une valeur pour tous ses niveaux), gardée telle quelle.
            comble:          Number.isFinite(zone.comble) ? zone.comble : undefined,
            // Masse non exploitée : `nature` gardée telle quelle (lue par styleResolver.js > ktaMasseNonExploitee).
            nature:          (zone.type === "masse-sol" && zone.nature === "non-exploitee") ? zone.nature : undefined,
            // Sol abaissé qui débouche : case gardée telle quelle (lue par masseSol.js > debouche).
            debouche:        (zone.type === "masse-sol" && zone.debouche === true) ? true : undefined,
            // Masse au sol, eau : pentes posées (bords bas, masseSol.js > rampes), gardées telles quelles.
            rampes:          Array.isArray(zone.rampes) && zone.rampes.length
                               ? zone.rampes.map(function (r) {
                                   return r.fin ? { bord: r.bord, fin: { x: r.fin.x, y: r.fin.y } } : { bord: r.bord };
                                 }) : undefined,
            description:     zone.description || undefined,
            // Zone déclarée « galerie volontairement condamnée » (verifierPlan.js) : gardé pour C1 et les exports.
            condamne:        zone.condamne === true ? true : undefined,
            uid:             (typeof zone.uid === "string" && zone.uid) ? zone.uid : undefined,
            updatedAt:       (typeof zone.updatedAt === "number") ? zone.updatedAt : undefined,
            origOpacity:     style.opacity     ?? 1,
            origFillOpacity: style.fillOpacity ?? 0.7,
            marques:         marques && (marques.niveau.length || marques.dessous.length) ? marques : undefined
          };
          window._ktaDataPolygons.push(entry);
          _filtreNiveauSurPolygonData(entry);
        });
        // Zones peintes APRÈS les structures de ce calque (et celles de la session) : on remonte les structures.
        if (typeof window.ktaStructuresAuDessus === "function") window.ktaStructuresAuDessus();
      }

      // Tracés, structures et zones du calque lus sans signal (seuls les tracés rendent) : version montée.
      window.ktaMonterVersionDonnees();
      // étend availableLevels si le calque dépasse la plage par défaut (les markers arrivent par lots async :
      // le 1er lot suffit presque toujours ; sinon boutons +/- de la modale)
      if (typeof window._etendreAvailableLevelsSiBesoin === "function") {
        try { window._etendreAvailableLevelsSiBesoin(); } catch(e) {}
      }
      // un calque de plus compte pour l'ambiguïté des noms : migration des photos (re)planifiée
      if (typeof window._ktaPlanifierMigrationPhotos === "function") window._ktaPlanifierMigrationPhotos();
    })
    .catch(function(err) {
      console.warn("[Data] Erreur chargement", url, err);
    });
}

async function telechargerPlan() {
  try {
    const config = window.PLAN_CONFIG;
    if (!config || !config.plan) {
      window.ktaAlerte(window.I18n.t("utils.export.noPlanConfig"), { type: "erreur" });
      return;
    }

    const width = config.plan.imageWidth;
    const height = config.plan.imageHeight;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    function loadImage(src) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Impossible de charger : " + src));
        img.src = src;
      });
    }

    function toCanvasY(y) {
      return y;
    }

    function drawMarkerImage(img, x, y, w, h, anchorX, anchorY) {
      ctx.drawImage(img, x - anchorX, toCanvasY(y) - anchorY, w, h);
    }

    // `largeur` : épaisseur imposée (structure en ligne), sinon `style.weight` (tracés).
    function drawPolyline(points, style, largeur) {
      if (!points || points.length === 0) return;

      ctx.save();
      ctx.strokeStyle = style.color || "white";
      ctx.lineWidth = largeur || style.weight || 3;
      ctx.globalAlpha = style.opacity ?? 1;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      ctx.beginPath();
      ctx.moveTo(points[0].x, toCanvasY(points[0].y));

      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, toCanvasY(points[i].y));
      }

      ctx.stroke();
      // Trait rayé (arc) : segments de la couleur des rayures sur le même chemin.
      if (style.rayures && typeof window.ktaPeindreRayures === "function") {
        window.ktaPeindreRayures(ctx, style.rayures.color, ctx.lineWidth, ctx.globalAlpha);
      }
      ctx.restore();
    }

    // 🩸 Structure en ligne (front, mur en ligne, arc) à la loi du terrain, comme l'export avancé et le PDF : à
    // `style.weight`, un relevé dense sortait en aplat. Image à l'échelle du plan : ratio 1.
    function largeurLigneStruct(style) {
      return (typeof window.ktaLargeurLigneStructurePourRatio === "function")
        ? window.ktaLargeurLigneStructurePourRatio(style, 1) : (style.weight || 3);
    }

    function isLayerVisible(layer) {
      return window.map && layer && window.map.hasLayer(layer);
    }

    const baseImg = await loadImage(config.plan.baseImage);
    ctx.drawImage(baseImg, 0, 0, width, height);

    if (config.imageLayers && Array.isArray(config.imageLayers)) {
      const sortedImageLayers = [...config.imageLayers].sort((a, b) => a.order - b.order);

      for (const layerConfig of sortedImageLayers) {
        // overlay Leaflet visible ?
        let leafletLayerVisible = false;

        if (window.map) {
          window.map.eachLayer(layer => {
            if (
              layer instanceof L.ImageOverlay &&
              layer._url === layerConfig.file &&
              window.map.hasLayer(layer)
            ) {
              leafletLayerVisible = true;
            }
          });
        }

        if (leafletLayerVisible) {
          const overlayImg = await loadImage(layerConfig.file);
          // overlay calibré (2 ancres) : on respecte sa transform pour que l'export reflète la carte ; sinon,
          // étiré sur le plan principal.
          const calibrated = (layerConfig.calibration && window.ImageLayerCalibration
                              && typeof window.ImageLayerCalibration.drawCalibratedImageLayer === "function")
            ? window.ImageLayerCalibration.drawCalibratedImageLayer(ctx, overlayImg, layerConfig.calibration, width, height)
            : false;
          if (!calibrated) {
            ctx.drawImage(overlayImg, 0, 0, width, height);
          }
        }
      }
    }

    // ── icônes ──
    const iconCache = {};

    // 🩸 Icône illisible (chemin mort du plan-config) : repli comme la carte (catalogue, puis icône par défaut),
    // jamais un rejet — il faisait échouer tout l'export pour un seul pictogramme.
    async function _imageIcone(chemin) {
      if (!chemin) return null;
      if (!(chemin in iconCache)) {
        try { iconCache[chemin] = await loadImage(chemin); }
        catch (e) { iconCache[chemin] = null; console.warn("[Export rapide] icône illisible :", String(chemin).slice(0, 80)); }
      }
      return iconCache[chemin];
    }

    async function getIconForPoint(point) {
      const tag = (point && Array.isArray(point.tags) && point.tags.length) ? point.tags[0] : null;
      const img = (await _imageIcone(getIconUrlForPoint(point))) ||
                  (await _imageIcone(tag && window._ktaBuiltinIconUrls ? window._ktaBuiltinIconUrls[tag] : null)) ||
                  (await _imageIcone(window._ktaIconeDefaut || "icon/default.png"));
      return { img: img };
    }

    async function drawPoint(point) {
      const { img } = await getIconForPoint(point);
      if (!img) return;

      // icônes 50×50, ancrage centré
      drawMarkerImage(img, point.x, point.y, 50, 50, 25, 25);
    }

    // ── polygones (zones, structures fermées) ──
    // `structure` : contour à la loi des structures, sinon (zone) `style.weight`.
    function drawPolygon(points, style, structure) {
      if (!points || points.length < 3) return;
      // Masse au sol : liseré grené sous la zone, comme sur la carte (zones.js > ktaPeindreLisere).
      if (style.lisere && typeof window.ktaPeindreLisere === "function") {
        window.ktaPeindreLisere(ctx, points.map(function(p) { return { x: p.x, y: toCanvasY(p.y) }; }), style, 1);
      }

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(points[0].x, toCanvasY(points[0].y));
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, toCanvasY(points[i].y));
      }
      ctx.closePath();

      ctx.fillStyle   = style.fillColor || style.color || "#888888";
      ctx.globalAlpha = style.fillOpacity ?? 0.35;
      ctx.fill();

      ctx.strokeStyle = style.color || "#888888";
      ctx.lineWidth   = style.weight || 2;
      // 🩸 Structure fermée (pilier, pilier à bras, mur, perso fermée) : contour à la loi de l'écran à l'échelle 1
      // (le quart du front, jamais plus que `weight`) ; à `weight`, un pilier de 1 m sur un relevé à quelques px/m
      // sortait entièrement noir. Les zones gardent leur contour.
      if (structure && typeof window.ktaBordSurfacePourLargeur === "function" &&
          typeof window.ktaLargeurFrontPourRatio === "function") {
        ctx.lineWidth = window.ktaBordSurfacePourLargeur(ctx.lineWidth, window.ktaLargeurFrontPourRatio(1));
      }
      ctx.globalAlpha = style.opacity ?? 0.6;
      ctx.lineJoin    = "round";
      ctx.stroke();
      // Carré barré (pilier à bras) : même croix qu'à l'écran (structures.js > ktaPeindreCroix).
      if (style.croix && typeof window.ktaPeindreCroix === "function") {
        window.ktaPeindreCroix(ctx, points.map(function(p) { return { x: p.x, y: toCanvasY(p.y) }; }),
          style.color, ctx.lineWidth, style.opacity ?? 0.6);
      }

      ctx.restore();
    }

    // ── calques JSON visibles : data[] + roads[] + zones[] + structures[], comme ajouterPointsDepuisJSON ──
    // `inaccessible` sort en aplat ({ flat: true }), comme dans tous les exports. Jonctions en
    // trait plein (pas de setLineDash), extrémités marquées par des ronds magenta.

    // routes (embarquées + session) collectées pour les cercles d'intersection, dessinés à la fin
    const allRoadsForIntersect = [];
    // markers DIFFÉRÉS : ordre ZONE → TRAIT → CERCLE → ICÔNE
    const deferredMarkers = []; // [{point, layerId}]
    // Zones, structures et routes passent par une FILE peinte avant les cercles : la règle « mur sous pilier et
    // front » (structures.js > ktaMursSousPiliers) la réordonne, un mur de session passe sous un pilier de calque.
    const _fileVect = [];
    function _poser(fn, structure) { _fileVect.push({ fn: fn, s: structure || null }); }
    // Arcs de soutènement au-dessus des routes, comme à l'écran (structures.js > ktaArcsAuDessus).
    function _arcsDessus(file) {
      return typeof window.ktaArcsAuDessus === "function"
        ? window.ktaArcsAuDessus(file, function (e) { return !!e.s && e.s.type === "arc"; }) : file;
    }

    // compteurs de diagnostic (APP_CONFIG.debugMode)
    const _diag = { layersVisited: 0, layersSkipped: 0, embZones: 0, embRoads: 0, embStructs: 0, embPoints: 0, fetchFails: 0 };
    const _debug = !!(window.APP_CONFIG && window.APP_CONFIG.debugMode);

    if (config.dataLayers && Array.isArray(config.dataLayers)) {
      for (const layerConfig of config.dataLayers) {
        const leafletLayer = window.dataLayerGroups?.[layerConfig.id];
        const visible = !!(leafletLayer && isLayerVisible(leafletLayer));
        if (_debug) console.log("[Export rapide] layer", layerConfig.id, "→ visible:", visible, "groupExist:", !!leafletLayer);
        if (!visible) { _diag.layersSkipped++; continue; }
        _diag.layersVisited++;

        if (layerConfig.id === "editor") {
          const editorPoints = window.getEditorPoints ? window.getEditorPoints() : [];
          for (const point of editorPoints) {
            // multi-niveau : WYSIWYG (filtre visibleLevels)
            if (typeof window.passeFiltreNiveau === "function" && !window.passeFiltreNiveau(point)) continue;
            deferredMarkers.push(point);
          }
        } else {
          let json = null;
          try {
            const response = await fetch(layerConfig.file);
            json = await response.json();
          } catch (e) {
            _diag.fetchFails++;
            console.warn("[Export rapide] fetch échoué pour", layerConfig.id, "→", layerConfig.file, e);
            continue;
          }

          // zones embarquées (arrière-plan, KTA_ORDRE_ZONES) ; filtre visibleLevels
          if (Array.isArray(json.zones) && json.zones.length > 0) {
            const ordreZ = window.KTA_ORDRE_ZONES || {};
            json.zones.map(window.ktaZoneLue).sort(function(a, b) {
              return (ordreZ[a && a.type] ?? 99) - (ordreZ[b && b.type] ?? 99);
            }).forEach(function(z) {
              if (!z) return;
              if (typeof window.passeFiltreNiveau === "function" && !window.passeFiltreNiveau(z)) return;
              _poser(function () { drawPolygon(z.points || [], _ktaStyleCanvas("zones", z.type, "remblais")); });
              _diag.embZones++;
            });
          }

          // structures embarquées (piliers, mur, fronts) : ordre Z et couleurs comme ajouterPointsDepuisJSON et
          // exporter.js > _genererCanvasExport
          if (Array.isArray(json.structures) && json.structures.length > 0) {
            // ordre Z : mur < mur-ligne < pilier-2 < pilier-1 = pilier à bras < front-2 < front-1 < arc
            const ordreStruct = { "mur": 0, "mur-ligne": 1, "pilier-2": 2, "pilier-1": 3, "pilier-bras": 3,
              "front-2": 4, "front-1": 5, "arc": 6 };
            const _mlOnStructEmb = !!(window.APP_CONFIG && window.APP_CONFIG.multiLevel === true);
            [...json.structures].sort(function(a, b) {
              if (_mlOnStructEmb) {
                const la = Number.isInteger(a.level) ? a.level : 0;
                const lb = Number.isInteger(b.level) ? b.level : 0;
                if (la !== lb) return la - lb;
              }
              return (ordreStruct[a.type] ?? 99) - (ordreStruct[b.type] ?? 99);
            }).forEach(function(s) {
              if (typeof window.passeFiltreNiveau === "function" && !window.passeFiltreNiveau(s)) return;
              const style = _ktaStyleCanvas("structures", s.type, "mur");
              const isPolyline = !!style.isPolyline;
              const minPts = isPolyline ? 2 : 3;
              if (!s.points || s.points.length < minPts) return;
              _poser(function () {
                if (isPolyline) drawPolyline(s.points, style, largeurLigneStruct(style));
                else drawPolygon(s.points, style, true);
              }, s);
              if (typeof _diag.embStructs !== "number") _diag.embStructs = 0;
              _diag.embStructs++;
            });
          }

          // routes embarquées ; multi-niveau ON : tri par level croissant
          if (Array.isArray(json.roads) && json.roads.length > 0) {
            const _mlOnExp = !!(window.APP_CONFIG && window.APP_CONFIG.multiLevel === true);
            let roadsR = json.roads;
            if (_mlOnExp) {
              const T_ORDER = { chemin: 0, secondaire: 1, principal: 2 };
              roadsR = [...json.roads].sort(function(a, b) {
                const la = Number.isInteger(a.level) ? a.level : 0;
                const lb = Number.isInteger(b.level) ? b.level : 0;
                if (la !== lb) return la - lb;
                return (T_ORDER[a.type] != null ? T_ORDER[a.type] : 99) -
                       (T_ORDER[b.type] != null ? T_ORDER[b.type] : 99);
              });
            }
            roadsR.forEach(function(r) {
              if (!r.points || r.points.length < 2) return;
              if (typeof window.passeFiltreNiveau === "function" && !window.passeFiltreNiveau(r)) return;
              const styleR = _ktaStyleCanvas("traces", r.type) || { color: "#ffffff", weight: 5, opacity: 1 };
              _poser(function () { drawPolyline(r.points, styleR); });
              allRoadsForIntersect.push(r);
              _diag.embRoads++;
            });
          }

          // markers différés
          const points = json.data || [];
          for (const point of points) {
            if (typeof window.passeFiltreNiveau === "function" && !window.passeFiltreNiveau(point)) continue;
            deferredMarkers.push(point);
            _diag.embPoints++;
          }
        }
      }
    }
    if (_debug) console.log("[Export rapide] résumé layer loop :", _diag);

    // ── zones (avant les tracés : arrière-plan), filtre visibleLevels ──
    const zones = (window.getZones ? window.getZones() : []).filter(function(z) {
      return typeof window.passeFiltreNiveau !== "function" || window.passeFiltreNiveau(z);
    });
    for (const zone of [...zones].sort(function(a, b) {
      const ordre = window.KTA_ORDRE_ZONES || {};
      return (ordre[a.type] ?? 99) - (ordre[b.type] ?? 99);
    })) {
      _poser(function () { drawPolygon(zone.points || [], _ktaStyleCanvas("zones", zone.type, "remblais")); });
    }

    // ── structures de session, entre zones (dessous) et routes (dessus), comme la carte et l'export avancé ──
    if (window.getStructures) {
      const structures = window.getStructures().filter(function(s) {
        return typeof window.passeFiltreNiveau !== "function" || window.passeFiltreNiveau(s);
      });
      if (structures.length > 0) {
        // ordre Z : mur < mur-ligne < pilier-2 < pilier-1 = pilier à bras < front-2 < front-1 < arc
        const ordreStructS = { "mur": 0, "mur-ligne": 1, "pilier-2": 2, "pilier-1": 3, "pilier-bras": 3,
          "front-2": 4, "front-1": 5, "arc": 6 };
        const _mlOnStructSess = !!(window.APP_CONFIG && window.APP_CONFIG.multiLevel === true);
        [...structures].sort(function(a, b) {
          if (_mlOnStructSess) {
            const la = Number.isInteger(a.level) ? a.level : 0;
            const lb = Number.isInteger(b.level) ? b.level : 0;
            if (la !== lb) return la - lb;
          }
          return (ordreStructS[a.type] ?? 99) - (ordreStructS[b.type] ?? 99);
        }).forEach(function(s) {
          const style = _ktaStyleCanvas("structures", s.type, "mur");
          const isPolyline = !!style.isPolyline;
          const minPts = isPolyline ? 2 : 3;
          if (!s.points || s.points.length < minPts) return;
          _poser(function () {
            if (isPolyline) drawPolyline(s.points, style, largeurLigneStruct(style));
            else drawPolygon(s.points, style, true);
          }, s);
        });
      }
    }

    // ── routes ──
    // 🩸 Type "itinerary" EXCLU : c'est un calcul du Pathfinder, pas une route ; le repli "white" le peindrait
    // par-dessus les routes colorées et les effacerait. Multi-niveau : WYSIWYG (jonctions visibles si
    // fromLevel/toLevel visibles), tri par level croissant comme road.js > renderRoads.
    const roads = (window.getRoads ? window.getRoads() : [])
      .filter(function(r) { return r.type !== "itinerary"; })
      .filter(function(r) { return typeof window.passeFiltreNiveau !== "function" || window.passeFiltreNiveau(r); });
    const _mlOnExport = !!(window.APP_CONFIG && window.APP_CONFIG.multiLevel === true);
    if (_mlOnExport) {
      const TYPE_ORDER = { chemin: 0, secondaire: 1, principal: 2, jonction: 3 };
      roads.sort(function(a, b) {
        const la = (a.type === "jonction")
          ? Math.max(Number.isInteger(a.fromLevel) ? a.fromLevel : 0,
                     Number.isInteger(a.toLevel)   ? a.toLevel   : 0)
          : (Number.isInteger(a.level) ? a.level : 0);
        const lb = (b.type === "jonction")
          ? Math.max(Number.isInteger(b.fromLevel) ? b.fromLevel : 0,
                     Number.isInteger(b.toLevel)   ? b.toLevel   : 0)
          : (Number.isInteger(b.level) ? b.level : 0);
        if (la !== lb) return la - lb;
        return (TYPE_ORDER[a.type] != null ? TYPE_ORDER[a.type] : 99) -
               (TYPE_ORDER[b.type] != null ? TYPE_ORDER[b.type] : 99);
      });
    }
    // Jonction : magenta en TRAIT PLEIN (le pointillé exigerait setLineDash), extrémités en ronds blanc + magenta.
    const _colJonctionCanvas = (_ktaStyleCanvas("traces", "jonction") || {}).color;

    for (const road of roads) {
      _poser(function () {
        const styleR = _ktaStyleCanvas("traces", road.type) || { color: "white", weight: 5, opacity: 1 };
        drawPolyline(road.points || [], styleR);
        // ronds aux extrémités des jonctions ; export rapide : x direct + toCanvasY pour y
        if (road.type === "jonction" && road.points && road.points.length >= 2) {
          const endpts = [road.points[0], road.points[road.points.length - 1]];
          endpts.forEach(function(pt) {
            ctx.save();
            ctx.fillStyle   = "#ffffff";
            ctx.strokeStyle = _colJonctionCanvas;
            ctx.lineWidth   = 3;
            ctx.beginPath();
            ctx.arc(pt.x, toCanvasY(pt.y), 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          });
        }
      });
      // jonctions exclues des intersections (pas de cercle pour un passage interniveau, comme road.js)
      if (road.type === "jonction") continue;
      if (road.points && road.points.length >= 2) allRoadsForIntersect.push(road);
    }

    _arcsDessus(typeof window.ktaMursSousPiliers === "function"
      ? window.ktaMursSousPiliers(_fileVect, function (e) { return e.s; }) : _fileVect)
      .forEach(function (e) { e.fn(); });

    // ── cercles d'intersection : après les routes, avant les icônes ──
    if (typeof window.computeRoadIntersections === "function" && allRoadsForIntersect.length >= 2) {
      const radius = window.ROAD_INTERSECTION_RADIUS || 8;
      const intersections = window.computeRoadIntersections(allRoadsForIntersect);
      intersections.forEach(function(it) {
        ctx.save();
        ctx.fillStyle = it.color;
        ctx.beginPath();
        ctx.arc(it.point.x, toCanvasY(it.point.y), radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }

    // ── icônes en dernier (au-dessus des traits et cercles) ──
    // try/catch par marker : une icône qui ne charge pas coûte un point, pas l'export.
    let _markerFails = 0;
    for (const point of deferredMarkers) {
      try {
        await drawPoint(point);
      } catch (e) {
        _markerFails++;
        if (_debug) console.warn("[Export rapide] drawPoint échoué pour", point.id || point.nom, e);
      }
    }
    if (_markerFails > 0) console.warn("[Export rapide]", _markerFails, "icône(s) sur", deferredMarkers.length, "n'ont pas pu être dessinées");

    // ── mesure (distance + surface) ──
    const measurePoints = window.getMeasurePoints ? window.getMeasurePoints() : [];
    drawPolyline(measurePoints, { color: "red", weight: 3, opacity: 1 });
    // polygone de surface : remplissage rouge semi-transparent, même teinte que la polyline
    if (window.getMeasurePointsSurface) {
      const measureSurf = window.getMeasurePointsSurface() || [];
      if (measureSurf.length >= 3) {
        drawPolygon(measureSurf, {
          color:       "red",
          weight:      3,
          opacity:     1,
          fillColor:   "red",
          fillOpacity: 0.18
        });
      }
    }

    // ── tracker (chemin parcouru + position) ──
    if (window.getTrackingPath) {
      const trackerPath = window.getTrackingPath();
      if (trackerPath && trackerPath.length > 1) {
        drawPolyline(trackerPath, { color: "#3388ff", weight: 3, opacity: 1 });
      }
    }
    if (window.getTrackingPosition) {
      const trackerPos = window.getTrackingPosition();
      if (trackerPos && typeof trackerPos.x === "number" && typeof trackerPos.y === "number") {
        try {
          const trackerImg = await loadImage(config.icons.track);
          drawMarkerImage(trackerImg, trackerPos.x, trackerPos.y, 50, 50, 25, 25);
        } catch (e) {
          console.warn("[Export rapide] icône tracker non chargée :", e);
        }
      }
    }

    // ── export ──
    // 🩸 Repli JPEG si PNG échoue : l'encodage PNG demande width × height × 4 octets d'un bloc ; Safari iOS
    // et Chrome Android rendent null en silence au-delà de ~250-400 Mo bruts (≈ 8000×8000 px). Le JPEG
    // passe sur des dimensions bien plus grandes.
    function _exporter(mime, ext, quality) {
      return new Promise(function(resolve, reject) {
        canvas.toBlob(function(blob) {
          if (!blob) {
            reject(new Error("toBlob null pour " + mime));
            return;
          }
          window.ktaEnregistrerFichier(blob, (config.plan.name || "plan") + "_complet." + ext);
          resolve(mime);
        }, mime, quality);
      });
    }

    try {
      await _exporter("image/png", "png");
    } catch (errPng) {
      console.warn("[Export rapide] PNG a échoué — fallback JPEG :", errPng.message);
      try {
        await _exporter("image/jpeg", "jpg", 0.92);
        console.info("[Export rapide] fallback JPEG OK (plan trop grand pour PNG)");
      } catch (errJpg) {
        throw new Error(window.I18n.t("utils.export.tooLargeError"));
      }
    }

  } catch (err) {
    // relancée : la modale Export affiche l'erreur dans sa zone dédiée (pas d'alert masqué par la fermeture)
    console.error("[Export rapide] ERREUR :", err);
    throw err;
  }
}

window.telechargerPlan = telechargerPlan;

// ── Échap global pour les modales (a11y) ──────────
// Un écouteur sur document : overlay visible du dessus (tous types), s'il est d'une liste blanche → son bouton de
// fermeture, sinon un clic sur l'overlay (« clic dehors »). Doc : ui.md.
// 🔒 Liste blanche STRICTE : jamais les gates (UnlockGate, PinLock) ni le splash, sinon Échap
// contournerait une protection ou couperait un boot.
// Tout est sous try/catch : un Échap qui plante ne casse jamais l'app.
(function() {
  "use strict";

  var ESCAPABLE_OVERLAYS = [
    ".kta-readme-modal-overlay",  // modales charte communes (Doc, Aide, Aide IA, Inspecteur, Stats globales, Légende, Itinéraire, Calibrage, Maintenance, Update, Alertes, Mode Secours sub-modales, Export sessions, etc.)
    ".kta-cfg-modal-overlay",     // modale Réglages (config)
    ".kta-secours-modal-overlay", // modale Mode Secours principale
    ".kta-fp-overlay",            // modale Filtres ≡
    ".kta-emergency-overlay",     // Mode urgence / Lost Mode
    ".kta-toast"                  // toast actif (le close revient à le dismiss)
  ];

  var CLOSE_BUTTON_SELECTORS = [
    ".kta-readme-modal-close",    // X charte standard
    ".kta-panneau-close",         // X panneau variant
    ".kta-modal-close",           // X générique
    "[data-kta-close-modal]",     // marqueur explicite
    ".kta-toast-close",           // X toast
    ".kta-btn-close"              // X bouton générique
  ];

  // Overlay visible du DESSUS, quel que soit son type (ktaFenetre.overlayDessus, règle commune des Échap) : s'il
  // n'est pas de la liste blanche (overlay .kta-modal-overlay, [aria-modal], porte d'entrée, splash, vue 3D), rien.
  // Aucun overlay : le toast visible du dessus (une notification ne passe pas devant une fenêtre).
  // 🩸 Chercher le dessus dans la seule liste blanche fermait la fenêtre DESSOUS un overlay qu'elle ignore.
  function _findTopEscapableOverlay() {
    try {
      if (window.ktaFenetre && typeof window.ktaFenetre.overlayDessus === "function") {
        var dessus = window.ktaFenetre.overlayDessus();
        if (dessus) return dessus.matches(ESCAPABLE_OVERLAYS.join(",")) ? dessus : null;
        var toasts = Array.prototype.filter.call(document.querySelectorAll(".kta-toast"), function(t) {
          return t.getClientRects().length > 0;
        });
        return toasts.length ? toasts[toasts.length - 1] : null;
      }
      var overlays = document.querySelectorAll(ESCAPABLE_OVERLAYS.join(","));
      var top = null;
      var topZ = -1;
      for (var i = 0; i < overlays.length; i++) {
        var el = overlays[i];
        var cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden") continue;
        var z = parseInt(cs.zIndex, 10);
        if (isNaN(z)) z = 0;
        // 🩸 `>=` : à z-index ÉGAL, le DERNIER dans le DOM est peint au-dessus. Avec `>`, une fenêtre empilée sur
        // ⚙️ Configuration (même 99999) laissait Échap fermer la Configuration dessous.
        if (z >= topZ) {
          topZ = z;
          top = el;
        }
      }
      return top;
    } catch (e) {
      return null;
    }
  }

  function _findCloseButton(overlay) {
    try {
      for (var i = 0; i < CLOSE_BUTTON_SELECTORS.length; i++) {
        var btn = overlay.querySelector(CLOSE_BUTTON_SELECTORS[i]);
        if (btn) return btn;
      }
    } catch (e) {}
    return null;
  }

  function _onKeydown(e) {
    if (e.key !== "Escape" && e.key !== "Esc") return;

    var overlay = _findTopEscapableOverlay();
    if (!overlay) return;

    // 1. bouton de fermeture
    var btn = _findCloseButton(overlay);
    if (btn) {
      try {
        btn.click();
        e.preventDefault();
        return;
      } catch (err) { /* fall-through */ }
    }

    // 2. sinon clic sur l'overlay (« clic dehors »)
    try {
      var clickEvent = new MouseEvent("click", { bubbles: true, cancelable: true });
      overlay.dispatchEvent(clickEvent);
      e.preventDefault();
    } catch (err) { /* swallow — a11y ne doit pas casser l'app */ }
  }

  document.addEventListener("keydown", _onKeydown);
})();

// ── window.ktaTextePdf(s) : texte affichable par la police standard des PDF ──────────
// jsPDF (Helvetica, WinAnsi) affiche tous les accents français et espagnols, « » ’ — … € ° : on les garde.
// 🩸 Hors police (flèches, coches, symboles, emojis) : charabia qui désorganise la ligne. Les plus courants
// sont convertis ; une LETTRE hors police garde sa base (« Łódź » → « Lódz ») par NFKD ; le reste est retiré.
// À passer sur tout texte libre envoyé à pdf.text(). Les libellés PDF des dicos sont contrôlés par
// scripts/check-pdf-texte.js (qui rejoue aussi des cas de ce filtre).
(function () {
  const EXTRA = "ŒœŠšŽžŸƒˆ˜–—‘’‚“”„†‡•…‰‹›€™";
  const EQUIV = { "→": "->", "⇒": "=>", "←": "<-", "⇐": "<=", "↔": "<->", "✓": "OK", "✔": "OK",
                  "✗": "X", "✘": "X", "≥": ">=", "≤": "<=", "≠": "!=", "⚠": "!" }; // emoji-texte-ok : la clé est le caractère nu
  // lettres SANS décomposition Unicode (barre, pas accent) : base à la main
  const BASE = { "Ł": "L", "ł": "l", "Đ": "D", "đ": "d", "Ħ": "H", "ħ": "h", "ı": "i", "Ŧ": "T", "ŧ": "t" };
  const dansPolice = function (c) {
    const n = c.codePointAt(0);
    return (n >= 0x20 && n <= 0x7E) || n === 0x0A || n === 0x09 || (n >= 0xA0 && n <= 0xFF) || EXTRA.indexOf(c) >= 0;
  };
  window.ktaTextePdf = function (s) {
    let r = "";
    for (const c of String(s == null ? "" : s).normalize("NFC")) {
      if (dansPolice(c)) { r += c; continue; }
      if (EQUIV[c]) { r += EQUIV[c]; continue; }
      if (BASE[c]) { r += BASE[c]; continue; }
      // Repli : décomposer (ź → z + accent) et garder ce que la police affiche ; rien → caractère retiré.
      for (const d of c.normalize("NFKD")) if (dansPolice(d)) r += d;
    }
    return r;
  };
})();

// ── window.ktaCopierTexte(txt) → Promise<boolean> : presse-papier unique de l'app ──────────
// ⚠️ LES DEUX CHEMINS SONT NÉCESSAIRES : navigator.clipboard exige un contexte sécurisé ET un geste ; en
// HTTP local (instance de secours sur réseau isolé) il jette. execCommand("copy") est déprécié mais marche
// partout. Seul confadmin.js garde sa copie (page à part, sans utils.js).
window.ktaCopierTexte = function (txt) {
  const s = String(txt == null ? "" : txt);
  if (!s) return Promise.resolve(false);
  const repli = function () {
    try {
      const ta = document.createElement("textarea");
      ta.value = s;
      ta.setAttribute("readonly", "readonly");
      // hors flux ET hors écran : un textarea visible ferait sauter la vue sur mobile (le focus scrolle)
      ta.style.cssText = "position:fixed;top:-1000px;left:-1000px;opacity:0;";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, s.length);   // iOS ignore select() seul
      const ok = document.execCommand("copy");
      ta.remove();
      return !!ok;
    } catch (e) { return false; }
  };
  // Le try ne garde que l'ACCÈS à navigator.clipboard (peut jeter en iframe) ; l'échec de l'écriture passe
  // par le .catch (repli). ⚠️ writeText appelé TOUT DE SUITE (exécuteur de Promise synchrone) : iOS l'exige
  // pendant le geste, un .then() le décalerait d'une microtâche.
  let presse = null;
  try { presse = navigator.clipboard; } catch (e) { presse = null; }
  if (presse && typeof presse.writeText === "function") {
    return new Promise(function (resoudre) { resoudre(presse.writeText(s)); })
      .then(function () { return true; })
      .catch(function () { return repli(); });
  }
  return Promise.resolve(repli());
};

// ── window.ktaStockageLocal : mémoire des sessions et des préférences ──────────
// Les sessions vivent en IndexedDB (js/sessionStore.js) : la limite qui compte est le QUOTA du site
// (navigator.storage.estimate, plans, photos et caches compris). En repli localStorage (~5 Mo par site,
// plein = QuotaExceededError sans prévenir), on MESURE l'occupation comme le navigateur.
//   mesurer() → { mode, car, limite, ratio, sessions: [{ planId, car }], autres, carSessions }
//     mode « idb » : car = usage du site, limite = quota (null si le navigateur ne le
//     donne pas : ratio 0), carSessions = total des sessions.
//     mode « ls »  : car = octets du localStorage au compte de WebKit (sessionStore.js >
//     ktaCompteLocalStorage, celui de la jauge de l'Inspecteur), limite = 5 Mio.
//   ecrire(cle, valeur) → bool : écriture localStorage protégée, jamais d'exception. Refusée → valeur gardée
//     pour la page (lire la rend) ; plein → config.js > ktaStockagePlein (toast « mémoire pleine » et
//     événement `mktm:stockage-plein`, une fois par page). Réussie → la valeur de la page s'efface.
//   lire(cle) → string | null : la valeur gardée pour la page si son écriture a été refusée, sinon le stockage.
//   retirer(cle) : efface la clé et sa valeur de page.
//   consentement(cle) → bool : accès réseau actif par défaut, "0" = refusé (fonds de carte, outil Sous-sol).
//   ecrireConsentement(cle, oui) : l'écrit. 🔒 Contrat : jamais plus permissif que le choix de l'utilisateur. Un refus
//     que le stockage n'a pas pris vaut pour la page et se réécrit quand la page passe en arrière-plan (de la place
//     a pu se libérer : purge des anciennes copies de session) ; à une ouverture où le stockage refuse encore
//     d'écrire, une clé absente vaut refus (un refus perdu y ressemble trait pour trait), pas le défaut.
// 🩸 Une préférence qui écrit puis se relit au stockage revenait à l'ancienne valeur dès le repeint quand le
// stockage est plein (croix du guidage : bandeau rouvert aussitôt). Une valeur plus courte passe encore, une plus
// longue ou une clé nouvelle non. ⚠️ contrat : une préférence d'interface s'écrit ET se relit par ici.
(function () {
  const PREFIXE_SESSION = "myktamap_session_v1_";
  let _signale = false;
  const _page = Object.create(null);   // cle → valeur refusée par le stockage, pour cette page

  function _mesurerIdb(st) {
    const sessions = st.ids().map(function (id) { return { planId: id, car: st.taille(id) }; });
    sessions.sort(function (a, b) { return b.car - a.car; });
    const carSessions = sessions.reduce(function (n, x) { return n + x.car; }, 0);
    const e = st.estimation();
    if (!e || !(e.quota > 0)) {
      return { mode: "idb", car: carSessions, limite: null, ratio: 0, sessions: sessions, autres: 0, carSessions: carSessions };
    }
    return { mode: "idb", car: e.usage, limite: e.quota, ratio: e.usage / e.quota, sessions: sessions,
      autres: Math.max(0, e.usage - carSessions), carSessions: carSessions };
  }

  function mesurer() {
    const st = window.KtaSessionStore;
    if (st && st.mode() === "idb") return _mesurerIdb(st);
    const C = window.ktaCompteLocalStorage;
    let car = 0, autres = 0, carSessions = 0;
    const sessions = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k == null) continue;
        const n = C.entree(k, localStorage.getItem(k));
        car += n;
        if (k.indexOf(PREFIXE_SESSION) === 0) { sessions.push({ planId: k.slice(PREFIXE_SESSION.length), car: n }); carSessions += n; }
        else autres += n;
      }
    } catch (e) { /* stockage inaccessible (navigation privée stricte) : mesure nulle */ }
    sessions.sort(function (a, b) { return b.car - a.car; });
    return { mode: "ls", car: car, limite: C.LIMITE, ratio: car / C.LIMITE, sessions: sessions, autres: autres, carSessions: carSessions };
  }

  function _plein(e) {
    return !!e && (e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
      e.code === 22 || e.code === 1014 || /quota/i.test(e.message || ""));
  }

  function ecrire(cle, valeur) {
    const v = String(valeur);
    try { localStorage.setItem(cle, v); delete _page[cle]; return true; }
    catch (e) {
      _page[cle] = v;
      if (!_plein(e)) return false;
      // config.js (chargé avant) prévient une fois par page ; sans lui : l'événement seul.
      const P = window.ktaStockagePlein;
      if (typeof P === "function" && P(e, cle)) return false;
      if (!_signale && !(P && typeof P.vu === "function" && P.vu())) {
        _signale = true;
        console.warn("[Stockage] localStorage plein : écriture de « " + cle + " » refusée");
        try { window.dispatchEvent(new CustomEvent("mktm:stockage-plein", { detail: { cle: cle } })); } catch (e2) { /* rien */ }
      }
      return false;
    }
  }

  function lire(cle) {
    if (cle in _page) return _page[cle];
    try { return localStorage.getItem(cle); } catch (e) { return null; }
  }

  function retirer(cle) {
    delete _page[cle];
    try { localStorage.removeItem(cle); } catch (e) { /* stockage inaccessible : rien à effacer */ }
  }

  function consentement(cle) {
    const v = lire(cle);
    return v === null ? !window.ktaStockageIndispo : v !== "0";
  }
  const _refusARetenir = new Set();
  function ecrireConsentement(cle, oui) {
    const ecrit = ecrire(cle, oui ? "1" : "0");
    if (oui || ecrit) _refusARetenir.delete(cle); else _refusARetenir.add(cle);
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState !== "hidden") return;
    _refusARetenir.forEach(function (cle) {
      // Stockage vide : l'utilisateur vient de tout réinitialiser, rien à y remettre.
      try { if (localStorage.length && _page[cle] === "0" && ecrire(cle, "0")) _refusARetenir.delete(cle); }
      catch (e) { /* stockage inaccessible */ }
    });
  });

  // « 3,8 Mo » / « 1,2 Go » en Mio / Gio, comme la limite (5 Mio = « 5,0 Mo ») et la jauge de l'Inspecteur.
  function mo(octets) {
    const loc = window.ktaLocale ? window.ktaLocale() : "fr-FR";
    const go = octets >= 1024 * 1024 * 1024;
    return (octets / (go ? 1024 * 1024 * 1024 : 1024 * 1024)).toLocaleString(loc,
      { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + (go ? " Go" : " Mo");
  }

  // LIMITE lue à l'appel : charger ce fichier seul (garde-fous qui l'évaluent hors de la page) ne casse rien.
  window.ktaStockageLocal = { mesurer: mesurer, ecrire: ecrire, lire: lire, retirer: retirer,
    consentement: consentement, ecrireConsentement: ecrireConsentement, mo: mo, SEUIL_ALERTE: 0.8,
    get LIMITE() { return window.ktaCompteLocalStorage.LIMITE; } };
})();
