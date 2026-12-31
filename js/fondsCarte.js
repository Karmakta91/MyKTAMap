/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// =====================================================================
// fondsCarte.js — table UNIQUE des fonds de carte (OpenStreetMap ; IGN : aérien, plan, relief LiDAR) et choix de l'appareil
// =====================================================================
// Lue par la Vue OSM (osmView.js), la carte de l'accueil (osmHomePreview.js) et le fond sous le plan (fondOsmPlan.js) :
// aucune URL de tuile ne s'écrit ailleurs. Choix retenu sur l'appareil (localStorage `myktamap_fond_carte_v1`),
// partagé par les vues ; un changement émet `kta:fondCarteChange` { id }.
// Expose : window.KtaFondsCarte = { OSM, CLE, liste, fond, courant, choisir, urlTuile, libelle, htmlOptions,
//   htmlSelecteur, htmlNote, brancherSelecteur, creerCouche, aDesTrous, montrerCredits, ATTR_OSM, LIEN_LICENCE_OUVERTE }.
// Crédit des données : la Vue OSM et le fond sous le plan montrent le contrôle d'attribution Leaflet, sans préfixe
//   (montrerCredits ; classe `kta-credits-carte` sur leur conteneur, le CSS global le masque partout ailleurs).
//   ⚠️ Toujours visible : les règles d'OpenStreetMap interdisent de le cacher ou de le rendre masquable.
// ⚠️ Hors couverture, l'IGN répond 404 : chaque tuile IGN manquante est remplacée par la tuile OSM (creerCouche,
//   fondOsmPlan.js > _imageOsm). Une seule règle, pas de polygone de couverture à tenir à jour.
// 🔒 Aucun fond ne s'enregistre pour le hors ligne : les règles du serveur de tuiles d'OpenStreetMap l'interdisent
//   (https://operations.osmfoundation.org/policies/tiles/), et sw.js laisse toutes les tuiles au réseau. Aucune requête
//   sans la case Vue OSM, ni en incognito : les vues appelantes gardent ces deux portes.
// 🩸 Relief LiDAR (`trous`) : hors relevé, l'IGN répond 404 OU une tuile transparente (200). Une tuile qui a des trous reçoit
//   la tuile OSM DESSOUS : le vide montrerait le fond sombre, un gris uni passerait pour un sol plat.
// 🩸 L'IGN sert la grille Web Mercator `PM` jusqu'au zoom 19 (18 pour le relief LiDAR) : `zoomMax` de chaque fond. Au-delà,
//   sa dernière tuile est agrandie (maxNativeZoom) : les cartes, elles, montent toutes à ZOOM_CARTE.
// Doc : docs/architecture/vue-osm.md (Fonds de carte).

(function() {
  "use strict";

  const OSM = "osm";
  const CLE = "myktamap_fond_carte_v1";
  const ZOOM_CARTE = 19;
  const IGN_WMTS = "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&STYLE=normal" +
    "&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}";
  // Chaque crédit nomme la licence des données et y mène : « © OpenStreetMap » seul ne dit pas ce qu'on a le droit d'en faire.
  const LIEN_LICENCE_OUVERTE = '<a href="https://www.etalab.gouv.fr/wp-content/uploads/2017/04/ETALAB-Licence-Ouverte-v2.0.pdf" ' +
    'target="_blank" rel="noopener noreferrer">Licence Ouverte 2.0</a>';
  const ATTR_OSM = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" ' +
    'rel="noopener noreferrer">OpenStreetMap</a> (<a href="https://opendatacommons.org/licenses/odbl/" ' +
    'target="_blank" rel="noopener noreferrer">ODbL</a>)';
  const LIEN_IGN = '&copy; <a href="https://cartes.gouv.fr/" target="_blank" rel="noopener noreferrer">IGN</a> – ';
  const ATTR_IGN = LIEN_IGN + "Géoplateforme (" + LIEN_LICENCE_OUVERTE + ")";
  const ATTR_LIDAR = LIEN_IGN + "MNT LiDAR HD (" + LIEN_LICENCE_OUVERTE + ")";

  // ⚠️ Ordre = ordre des sélecteurs. `osm` reste le premier et le défaut.
  const FONDS = [
    { id: OSM, cle: "fondscarte.osm", url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", zoomMax: 19,
      attribution: ATTR_OSM, domaine: "tile.openstreetmap.org" },
    { id: "ign-aerien", cle: "fondscarte.ignAerien",
      url: IGN_WMTS + "&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&FORMAT=image/jpeg", zoomMax: 19,
      attribution: ATTR_IGN, domaine: "data.geopf.fr" },
    { id: "ign-plan", cle: "fondscarte.ignPlan",
      url: IGN_WMTS + "&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&FORMAT=image/png", zoomMax: 19,
      attribution: ATTR_IGN, domaine: "data.geopf.fr" },
    { id: "ign-lidar", cle: "fondscarte.ignLidar", note: "fondscarte.ignLidar.note", trous: true,
      url: IGN_WMTS + "&LAYER=IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW&FORMAT=image/png", zoomMax: 18,
      attribution: ATTR_LIDAR, domaine: "data.geopf.fr" }
  ];

  function _copie(f) { return Object.assign({}, f); }
  function fond(id) {
    for (const f of FONDS) if (f.id === id) return _copie(f);
    return _copie(FONDS[0]);
  }
  function liste() { return FONDS.map(_copie); }
  function _connu(id) { return FONDS.some(function(f) { return f.id === id; }); }

  // Choix de la page : il fait foi une fois posé, même si localStorage refuse l'écriture (navigation privée stricte).
  let _memoire = null;
  function courant() {
    if (_memoire) return fond(_memoire);
    let id = null;
    try { id = localStorage.getItem(CLE); } catch(e) { id = null; }
    return fond(_connu(id) ? id : OSM);
  }
  function choisir(id) {
    if (!_connu(id)) return false;
    const avant = courant().id;
    _memoire = id;
    try { localStorage.setItem(CLE, id); } catch(e) { /* stockage bloqué : le choix vaut pour la page */ }
    if (avant !== id) {
      try { window.dispatchEvent(new CustomEvent("kta:fondCarteChange", { detail: { id: id } })); } catch(e) {}
      console.log("[FondsCarte] fond choisi : " + id);
    }
    return true;
  }

  // Sélecteur du fond, le même partout où il s'affiche (bandeau de la Vue carte, fenêtre « Plans & filtres de la
  // carte » de l'accueil) : libellé « Fond », liste des fonds de la table, le fond de l'appareil sélectionné.
  // htmlOptions() seules : panneau du bouton carte (fondOsmPlan.js), qui garde sa mise en page.
  // ⚠️ Gabarit en chaîne (les deux fenêtres se construisent en innerHTML) ; brancherSelecteur(select) le relie au
  //   choix partagé. Tous les sélecteurs `data-kta-fond-choix` suivent un changement venu d'ailleurs (ci-dessous).
  function htmlOptions() {
    const esc = window.ktaEsc;
    const id = courant().id;
    return FONDS.map(function(f) {
      return '<option value="' + esc(f.id) + '"' + (f.id === id ? " selected" : "") + '>' + esc(libelle(f.id)) +
        '</option>';
    }).join("");
  }
  function htmlSelecteur(idSelect) {
    const esc = window.ktaEsc;
    return '<label class="kta-fond-choix" title="' + esc(window.I18n.t("fondscarte.choix.title")) + '">' +
      window.ktaIcone("layers") + " " + esc(window.I18n.t("fondscarte.choix")) +
      '<select id="' + esc(idSelect) + '" data-kta-fond-choix="1">' + htmlOptions() + '</select></label>' + htmlNote();
  }
  // Ce que le fond choisi ne montre pas, en une phrase sous le sélecteur ; cachée pour les fonds qui n'en ont pas.
  function _texteNote() { const n = courant().note; return n ? window.I18n.t(n) : ""; }
  function htmlNote() {
    const n = _texteNote();
    return '<span class="kta-fond-note" data-kta-fond-note="1" role="status"' + (n ? "" : " hidden") + '>' + window.ktaEsc(n) + '</span>';
  }
  function brancherSelecteur(sel) {
    if (!sel) return;
    sel.addEventListener("change", function(e) { choisir(e.target.value); });
  }
  window.addEventListener("kta:fondCarteChange", function() {
    const id = courant().id;
    document.querySelectorAll("select[data-kta-fond-choix]").forEach(function(sel) { sel.value = id; });
    document.querySelectorAll("[data-kta-fond-note]").forEach(function(e) {
      e.textContent = _texteNote();
      e.hidden = !e.textContent;
    });
  });

  function urlTuile(id, z, x, y) {
    return fond(id).url.replace("{z}", z).replace("{x}", x).replace("{y}", y);
  }
  function libelle(id) {
    const f = fond(id);
    return (window.I18n && typeof window.I18n.t === "function") ? window.I18n.t(f.cle) : f.id;
  }

  // L'image a-t-elle des pixels transparents (hors relevé) ? Lue en réduction. ⚠️ Image chargée en CORS, sinon illisible : non.
  let _loupe = null;
  function aDesTrous(img) {
    const C = 64;
    try {
      if (!_loupe) {
        const cv = document.createElement("canvas");
        cv.width = cv.height = C;
        _loupe = cv.getContext("2d", { willReadFrequently: true });
      }
      _loupe.clearRect(0, 0, C, C);
      _loupe.drawImage(img, 0, 0, C, C);
      const d = _loupe.getImageData(0, 0, C, C).data;
      for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true;
    } catch(e) { console.warn("[FondsCarte] tuile illisible :", e.message); }
    return false;
  }

  // Couche Leaflet du fond `id` (Web Mercator), son crédit en option `attribution`. Fond IGN : une tuile en erreur
  // (404 hors couverture, réseau coupé) est redemandée une fois à OSM ; le crédit OSM s'ajoute tant qu'au moins une
  // tuile remplacée est affichée (comptée à la pose, décomptée au `tileunload`).
  // ⚠️ `ktaReplis` compte tous les remplacements depuis la création (lu par le pied de l'accueil) ; le crédit, lui,
  //   suit `_ktaReplisAffiches`.
  // ⚠️ `L` est lu à l'appel : ce module se charge avant que la page ait besoin d'une carte.
  // ⚠️ La classe `kta-fond-carte` porte le recouvrement des tuiles (style.css), pour des tuiles de 256 px ; celles du dernier
  //   zoom d'un fond qui s'arrête avant la carte en font 512 et portent `kta-tuile-double`.
  function creerCouche(id, opts) {
    const f = fond(id);
    const o = Object.assign({ maxZoom: ZOOM_CARTE, maxNativeZoom: f.zoomMax, attribution: f.attribution,
                              crossOrigin: true, className: "kta-fond-carte" }, opts || {});
    if (f.id === OSM) return L.tileLayer(f.url, o);
    const Couche = L.TileLayer.extend({
      createTile: function(coords, done) {
        const tile = L.TileLayer.prototype.createTile.call(this, coords, done);
        tile._ktaCoords = coords;
        if (this.getTileSize().x > 256) tile.classList.add("kta-tuile-double");
        return tile;
      },
      _ktaUrlOsm: function(tile) { return urlTuile(OSM, this._getZoomForUrl(), tile._ktaCoords.x, tile._ktaCoords.y); },
      _ktaMarquerRepli: function(tile) {
        tile._ktaRepli = true;
        this.ktaReplis = (this.ktaReplis || 0) + 1;
        this._ktaCompterRepli(1);
      },
      // 🩸 Tuile abandonnée au changement de zoom : Leaflet la vide (image transparente) et la détache ; elle n'a pas de trou.
      _tileOnLoad: function(done, tile) {
        if (f.trous && !tile._ktaRepli && tile.parentNode && aDesTrous(tile)) {
          this._ktaMarquerRepli(tile);
          tile.style.backgroundImage = 'url("' + this._ktaUrlOsm(tile) + '")';
          tile.style.backgroundSize = "100% 100%";
        }
        L.TileLayer.prototype._tileOnLoad.call(this, done, tile);
      },
      _tileOnError: function(done, tile, e) {
        if (!tile._ktaRepli && tile._ktaCoords) {
          this._ktaMarquerRepli(tile);
          tile.src = this._ktaUrlOsm(tile);
          return;
        }
        L.TileLayer.prototype._tileOnError.call(this, done, tile, e);
      },
      _ktaCompterRepli: function(delta) {
        this._ktaReplisAffiches = Math.max(0, (this._ktaReplisAffiches || 0) + delta);
        const ctrl = this._map && this._map.attributionControl;
        const voulu = this._ktaReplisAffiches > 0;
        if (!ctrl || voulu === !!this._ktaAttrOsm) return;
        if (voulu) ctrl.addAttribution(ATTR_OSM); else ctrl.removeAttribution(ATTR_OSM);
        this._ktaAttrOsm = voulu;
      },
      _ktaDecharge: function(e) { if (e.tile && e.tile._ktaRepli) this._ktaCompterRepli(-1); },
      onAdd: function(map) {
        this.on("tileunload", this._ktaDecharge, this);
        L.TileLayer.prototype.onAdd.call(this, map);
      },
      // 🩸 Le retrait décharge chaque tuile (tileunload) pendant que `_map` est encore posé : le crédit OSM part là ;
      //   la garde finale couvre une carte dont le contrôle aurait changé entre-temps.
      onRemove: function(map) {
        L.TileLayer.prototype.onRemove.call(this, map);
        this.off("tileunload", this._ktaDecharge, this);
        if (this._ktaAttrOsm && map && map.attributionControl) map.attributionControl.removeAttribution(ATTR_OSM);
        this._ktaAttrOsm = false;
        this._ktaReplisAffiches = 0;
      }
    });
    const c = new Couche(f.url, o);
    c.ktaFond = f.id;
    return c;
  }

  // ── Crédit des données des cartes ──────────
  // Rend visible le contrôle d'attribution de `map` (le crée s'il manque), sans préfixe « Leaflet » : seul le crédit
  // des données compte. `actif` false le recache (carte sans fond). → le contrôle, ou null.
  // `qui` : le demandeur ("fond" par défaut, "sous-sol" : sousSolPlan.js). ⚠️ Recaché seulement quand plus aucun ne le
  // demande : éteindre le fond ne doit pas emporter le crédit du BRGM, ni l'inverse.
  function montrerCredits(map, actif, qui) {
    if (!map || typeof L === "undefined") return null;
    const demandeurs = map._ktaCredits || (map._ktaCredits = new Set());
    if (actif) demandeurs.add(qui || "fond"); else demandeurs.delete(qui || "fond");
    let ctrl = map.attributionControl;
    if (!ctrl && actif) { ctrl = L.control.attribution(); ctrl.addTo(map); map.attributionControl = ctrl; }
    if (ctrl) ctrl.setPrefix(false);
    const cont = map.getContainer && map.getContainer();
    if (cont) cont.classList.toggle("kta-credits-carte", demandeurs.size > 0);
    return ctrl || null;
  }

  // ── Retrait des tuiles enregistrées par les versions passées ──────────
  // Elles ne sont plus lues : la base est supprimée, et la personne prévenue si elle en avait.
  // 🩸 Ouvrir une base absente la crée : l'annulation dans onupgradeneeded l'évite, sans indexedDB.databases()
  //   (absent de certains navigateurs).
  function _retirerTuilesEnregistrees() {
    try { localStorage.removeItem("myktamap_credits_cartes_masques_v1"); } catch(e) { /* stockage bloqué */ }
    if (!window.indexedDB) return;
    const NOM = "myktamap_osm_tiles";
    let req;
    try { req = window.indexedDB.open(NOM); } catch(e) { return; }
    req.onupgradeneeded = function() { req.transaction.abort(); };
    req.onerror = function(e) { e.preventDefault(); };
    req.onsuccess = function() {
      const db = req.result;
      const finir = function(n) {
        db.close();
        window.indexedDB.deleteDatabase(NOM);
        console.log("[FondsCarte] tuiles hors ligne retirées :", n);
        if (!n || !window.OOMGuard || !window.I18n) return;
        Promise.resolve(window.I18n.init()).then(function() {
          window.OOMGuard.showToast(window.I18n.t("fondscarte.horsLigne.retire"), "warn");
        });
      };
      if (!db.objectStoreNames.contains("tiles")) { finir(0); return; }
      const c = db.transaction("tiles", "readonly").objectStore("tiles").count();
      c.onsuccess = function() { finir(c.result); };
      c.onerror = function() { finir(0); };
    };
  }
  setTimeout(_retirerTuilesEnregistrees, 3000);

  window.KtaFondsCarte = {
    OSM: OSM,
    CLE: CLE,
    ATTR_OSM: ATTR_OSM,
    LIEN_LICENCE_OUVERTE: LIEN_LICENCE_OUVERTE,
    liste: liste,
    fond: fond,
    courant: courant,
    choisir: choisir,
    urlTuile: urlTuile,
    libelle: libelle,
    htmlOptions: htmlOptions,
    htmlSelecteur: htmlSelecteur,
    htmlNote: htmlNote,
    brancherSelecteur: brancherSelecteur,
    creerCouche: creerCouche,
    aDesTrous: aDesTrous,
    montrerCredits: montrerCredits
  };
})();
