/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// geojsonExport.js — objets du plan calé → GeoJSON (FeatureCollection) pour un SIG (QGIS, ArcGIS…).
// Mêmes objets et mêmes filtres que le KMZ (familles, types, niveaux ; calques de données et types
// personnalisés compris) : libellés, géométrie des structures et couleurs viennent de window.KmzExport
// (libelleType, estLigneStructure, styleResolu), aucune règle recopiée.
// Projection : "4326" (WGS84, défaut) ou "2154" (Lambert 93). Plan → WGS84 par le calage (planToGps),
// puis WGS84 → Lambert 93 par window.SigImport.L93 (seule copie des maths).
// ⚠️ RFC 7946 impose le WGS84 sans membre `crs`. En Lambert 93 le fichier porte le membre `crs` de
//   GeoJSON 2008 (urn EPSG 2154) et le suffixe « _L93 » : sans lui, QGIS / GDAL le liraient comme des
//   degrés et poseraient tout hors de la Terre, sans erreur. En WGS84 : conforme RFC 7946, sans `crs`.
// Expose : window.GeojsonExport { generer(opts) → objet FeatureCollection, nomFichier(plan, epsg) }
// Garde-fou : scripts/check-export-sig.js · Doc : docs/architecture/exports.md

(function() {
  "use strict";

  const EPSG_L93 = 2154, EPSG_WGS84 = 4326;

  function _entierOu(v, def) { return Number.isInteger(v) ? v : def; }

  // Libellé de légende d'un type (catégorie "icones" | "traces" | "zones" | "structures") : celui que montre
  // ≡ Légende (session > plan > défaut traduit), sinon celui du KML (entrée personnalisée ou id brut).
  function _libelle(categorie, cle) {
    if (cle == null) return null;
    const LC = window.LegendCustomization;
    if (LC && typeof LC.getLabel === "function") {
      try { const l = LC.getLabel(categorie, cle); if (l && l !== cle) return String(l); } catch (e) { /* repli */ }
    }
    return window.KmzExport.libelleType(cle);
  }

  // Arrondis : 8 décimales de degré ≈ 1 mm ; 3 décimales de mètre = 1 mm. Au-delà, du bruit qui alourdit.
  function _projeteur(transform, epsg) {
    const KE = window.KmzExport;
    if (epsg === EPSG_WGS84) {
      return function(x, y) {
        const ll = KE.planToGps(transform, x, y);
        return [Number(ll.lng.toFixed(8)), Number(ll.lat.toFixed(8))];
      };
    }
    const L93 = window.SigImport && window.SigImport.L93;
    if (!L93) throw new Error("SigImport.L93 absent");
    return function(x, y) {
      const ll = KE.planToGps(transform, x, y);
      const p = L93.versL93(ll.lat, ll.lng);
      return [Number(p.x.toFixed(3)), Number(p.y.toFixed(3))];
    };
  }

  // opts = { transform, epsg (2154 | 4326), planName, include, levels, data } — `include`, `levels` et
  // `data` ont EXACTEMENT la forme passée à KmzExport.genererKml (cf. sessionExporter > _kmzSelection).
  function generer(opts) {
    const KE = window.KmzExport;
    if (!KE || !opts || !opts.transform) throw new Error("transform requis");
    const epsg = (opts.epsg === EPSG_WGS84) ? EPSG_WGS84 : EPSG_L93;
    const pt = _projeteur(opts.transform, epsg);
    const inc = opts.include || {};
    const data = opts.data || {};

    // Niveaux : même règle que genererKml (multi-niveau sans niveau choisi = niveau 0 seul).
    const mlOn = !!(window.APP_CONFIG && window.APP_CONFIG.multiLevel === true);
    const niveaux = mlOn ? (opts.levels instanceof Set ? opts.levels : new Set([0])) : null;
    const passe = function(lvl) { return !niveaux || niveaux.has(_entierOu(lvl, 0)); };

    const features = [];
    const ajouter = function(geometrie, props, uid) {
      const f = { type: "Feature", geometry: geometrie, properties: props };
      if (uid) f.id = String(uid);
      features.push(f);
    };
    const proprietes = function(famille, type, libelle, o, style) {
      const p = {
        famille: famille,
        type: type,
        libelle: libelle,
        nom: (o && o.nom) ? String(o.nom) : null,
        niveau: _entierOu(o && o.level, null),
        note: (o && o.description) ? String(o.description) : null,
        uid: (o && o.uid) ? String(o.uid) : null,
        couleur: (style && style.color) || null
      };
      if (style && style.fillColor && !style.isPolyline) p.remplissage = style.fillColor;
      return p;
    };
    const ligne = function(points) {
      return { type: "LineString", coordinates: points.map(function(q) { return pt(q.x, q.y); }) };
    };
    // Anneau fermé (premier point répété) ; un anneau déjà fermé n'est pas doublé.
    const polygone = function(points) {
      const c = points.map(function(q) { return pt(q.x, q.y); });
      const a = c[0], z = c[c.length - 1];
      if (a[0] !== z[0] || a[1] !== z[1]) c.push(a.slice());
      return { type: "Polygon", coordinates: [c] };
    };
    const premierTag = function(p) {
      return (Array.isArray(p.tags) && p.tags.length > 0) ? p.tags[0] : "__untagged__";
    };

    if (inc.points && Array.isArray(data.editorPoints)) {
      const tags = (inc.pointTagsSet instanceof Set) ? inc.pointTagsSet : null;
      data.editorPoints.forEach(function(p) {
        if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
        if (tags && !tags.has(premierTag(p))) return;
        // Passage entre niveaux : UNE entité (pas de doublon en SIG), gardée si un de ses niveaux est choisi,
        // avec la propriété `niveaux`.
        const PJ = window.KtaPoiJonction;
        const nv = (PJ && PJ.estJonction(p)) ? PJ.niveaux(p) : null;
        if (nv ? !nv.some(passe) : !passe(p.level)) return;
        const tag = premierTag(p);
        const t = (tag === "__untagged__") ? null : tag;
        const props = proprietes("point", t, _libelle("icones", t), p, null);
        if (nv) props.niveaux = nv;
        // POI danger : jour du constat (poiDanger.js).
        const dc = window.KtaPoiDanger ? window.KtaPoiDanger.dateConstat(p) : null;
        if (dc) props.dateConstat = dc;
        // POI chatière : hauteur libre en mètres (poiChatiere.js).
        const hl = window.KtaPoiChatiere ? window.KtaPoiChatiere.hauteur(p) : null;
        if (hl !== null) props.hauteurLibre = hl;
        ajouter({ type: "Point", coordinates: pt(p.x, p.y) }, props, p.uid);
      });
    }

    const filtre = function(set, type) { return !(set instanceof Set) || set.has(type); };

    if (inc.roads && Array.isArray(data.roads)) {
      data.roads.forEach(function(r) {
        if (!r || r.type === "itinerary" || r.type === "jonction") return;
        if (!filtre(inc.roadTypesSet, r.type) || !passe(r.level)) return;
        if (!Array.isArray(r.points) || r.points.length < 2) return;
        ajouter(ligne(r.points), proprietes("trace", r.type, _libelle("traces", r.type), r,
                KE.styleResolu("traces", r.type)), r.uid);
      });
    }

    if (inc.jonctions && mlOn && Array.isArray(data.roads)) {
      data.roads.forEach(function(r) {
        if (!r || r.type !== "jonction") return;
        if (!niveaux.has(_entierOu(r.fromLevel, 0))) return;
        if (!Array.isArray(r.points) || r.points.length < 2) return;
        const p = proprietes("jonction", "jonction", _libelle("traces", "jonction"), r, KE.styleResolu("traces", "jonction"));
        p.niveau_depart = _entierOu(r.fromLevel, null);
        p.niveau_arrivee = _entierOu(r.toLevel, null);
        ajouter(ligne(r.points), p, r.uid);
      });
    }
    // ⚠️ contrat (décision produit) : la zone jonction suit le tracé jonction (même case, même famille, même
    // libellé et même couleur, rangée par son niveau de départ `level`) ; elle reste un polygone.
    if (inc.jonctions && mlOn && Array.isArray(data.zones)) {
      data.zones.forEach(function(z) {
        if (!z || z.type !== "pente") return;
        const de = _entierOu(z.level, 0);
        if (!niveaux.has(de)) return;
        if (!Array.isArray(z.points) || z.points.length < 3) return;
        const nv = typeof window.ktaNiveauxObjet === "function" ? window.ktaNiveauxObjet(z) : [de];
        const autre = nv.filter(function(n) { return n !== de; });
        const p = proprietes("jonction", "pente", _libelle("zones", "pente"), z, KE.styleResolu("zones", "pente"));
        p.niveau_depart = de;
        p.niveau_arrivee = autre.length ? autre[autre.length - 1] : null;
        p.niveaux = nv;
        ajouter(polygone(z.points), p, z.uid);
      });
    }

    if (inc.zones && Array.isArray(data.zones)) {
      data.zones.forEach(function(z) {
        // Zone sur plusieurs niveaux : UNE entité (règle des passages entre niveaux), propriété `niveaux`.
        const nv = (Array.isArray(z && z.niveaux) && typeof window.ktaNiveauxObjet === "function")
          ? window.ktaNiveauxObjet(z) : null;
        const multi = !!(nv && nv.length >= 2);
        if (z && z.type === "pente") return;   // avec les jonctions (plus haut)
        if (!z || !filtre(inc.zoneTypesSet, z.type) || (multi ? !nv.some(passe) : !passe(z.level))) return;
        if (!Array.isArray(z.points) || z.points.length < 3) return;
        // Masse au sol : « Sol relevé » ou « Sol abaissé » selon son signe (masseSol.js > titre).
        const lib = z.type === "masse-sol" && window.KtaMasseSol ? window.KtaMasseSol.titre(z)
          : _libelle("zones", z.type);
        const props = proprietes("zone", z.type, lib, z, KE.styleResolu("zones", z.type));
        if (multi) props.niveaux = nv;
        // Galerie volontairement condamnée (verifierPlan.js) : relue par l'import SIG, colonne « condamne ».
        if (z.condamne === true) props.condamne = true;
        // Eau : cran de profondeur (styleResolver.js > ktaProfondeurEau ; absent = inconnue).
        const cranEau = typeof window.ktaProfondeurEau === "function" ? window.ktaProfondeurEau(z) : null;
        if (cranEau) props.profondeurEau = cranEau;
        // Masse au sol : part comblée (0-1), absente = ½ (relue par l'import SIG, colonne « comble »).
        if (z.type === "masse-sol") {
          props.comble = typeof window.ktaCombleZone === "function" ? window.ktaCombleZone(z)
            : (Number.isFinite(z.comble) && z.comble > 0 ? z.comble : 0.5);
          // Masse non exploitée : `nature` (absente = remblai ; relue par l'import SIG, colonne « nature »).
          if (typeof window.ktaMasseNonExploitee === "function" && window.ktaMasseNonExploitee(z)) {
            props.nature = "non-exploitee";
          }
          // Sol abaissé qui débouche sur le niveau du dessous (relu par l'import SIG, colonne « debouche »).
          if (z.debouche === true && props.comble < 0) props.debouche = true;
        }
        // Pentes posées d'une masse au sol ou d'une eau (masseSol.js > pentesPermises) : indices des bords bas, ou
        // { bord, fin: [lng, lat] } (fin en WGS84 quelle que soit la projection ; relues par l'import SIG, colonne
        // « rampes »).
        const KMS = window.KtaMasseSol, rp = KMS && KMS.pentesPermises(z) ? KMS.rampesValides(z) : [];
        if (rp.length) {
          props.rampes = rp.map(function (b) {
            const r = (z.rampes || []).filter(function (q) { return q && q.bord === b; })[0];
            if (!r || !r.fin || !Number.isFinite(r.fin.x) || !Number.isFinite(r.fin.y)) return b;
            const ll = window.KmzExport.planToGps(opts.transform, r.fin.x, r.fin.y);
            return { bord: b, fin: [Number(ll.lng.toFixed(8)), Number(ll.lat.toFixed(8))] };
          });
        }
        ajouter(polygone(z.points), props, z.uid);
      });
    }

    if (inc.structures && Array.isArray(data.structures)) {
      data.structures.forEach(function(s) {
        if (!s || !filtre(inc.structureTypesSet, s.type) || !passe(s.level)) return;
        const pts = Array.isArray(s.points) ? s.points : [];
        const enLigne = KE.estLigneStructure(s);
        if (pts.length < (enLigne ? 2 : 3)) return;
        const ps = proprietes("structure", s.type, _libelle("structures", s.type), s, KE.styleResolu("structures", s.type));
        if (s.condamne === true) ps.condamne = true;
        ajouter(enLigne ? ligne(pts) : polygone(pts), ps, s.uid);
      });
    }

    if (inc.itineraire && Array.isArray(data.roads)) {
      data.roads.forEach(function(r) {
        if (!r || r.type !== "itinerary" || !Array.isArray(r.points) || r.points.length < 2) return;
        ajouter(ligne(r.points), proprietes("itineraire", "itinerary", _libelle("traces", "itinerary"), r,
                KE.styleResolu("traces", "itinerary")), r.uid);
      });
    }

    const fc = { type: "FeatureCollection", name: String(opts.planName || "MyKTAMap") };
    if (epsg === EPSG_L93) {
      fc.crs = { type: "name", properties: { name: "urn:ogc:def:crs:EPSG::2154" } };
    }
    fc.features = features;
    return fc;
  }

  function nomFichier(planName, epsg) {
    const base = String(planName || "plan").replace(/[^a-z0-9]+/gi, "_");
    const proj = (epsg === EPSG_WGS84) ? "WGS84" : "L93";
    return "MyKTAMap_" + base + "_" + new Date().toISOString().slice(0, 10) + "_" + proj + ".geojson";
  }

  window.GeojsonExport = { generer: generer, nomFichier: nomFichier, EPSG_L93: EPSG_L93, EPSG_WGS84: EPSG_WGS84 };
  console.log("[GeojsonExport] module chargé");
})();
