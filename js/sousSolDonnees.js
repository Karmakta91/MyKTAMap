/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolDonnees.js — moteur de l'outil « Sous-sol » : données publiques du BRGM autour d'un point, sans interface.
// Expose window.KtaSousSol : enService, autorise, definirAutorise, raison, lirePoint,
//   chercherVille, centreVille, chercher, annuler, altitude, profil, zoneAutour, couvre, zones { lister, lire, garder, supprimer,
//   couvrant }, COUCHES, DOMAINES, RAYONS… Une zone = un cercle { lat, lon, rayonKm } ou un rectangle { lat, lon, emprise }.
// Aucune dépendance à Leaflet ni au plan : positions en { lat, lon } WGS84, à convertir par l'appelant.
// 🔒 PORTE UNIQUE : toute requête de l'outil part de `_requete`, qui passe d'abord par `_porte()`. Un appel posé ailleurs
//   échapperait à la case de Configuration, au mode incognito et à l'interrupteur OUVERT_A_TOUS (check-sous-sol.js).
// 🔒 Case tri-état (localStorage CLE), comme la Vue carte : absente = allumé, "1" = allumé, "0" = refus, jamais réécrasé.
//   En contrepartie, chaque interface dit ce qui part et à qui AVANT la recherche ; ouvrir l'outil n'envoie rien.
// 🔒 Zone d'un plan : `zoneAutour`, jamais son emprise (élargie puis calée sur une grille fixe).
// 🩸 BRGM : 1 000 objets au plus par réponse quel que soit COUNT, sans total (numberMatched plafonne aussi) : pages
//   par STARTINDEX. PROPERTYNAME est ignoré en GeoJSON : ~4 ko par forage, tous les champs reviennent.
// 🩸 Couche sans objet dans l'emprise : réponse 200 en JSON, corps VIDE (zéro octet). C'est un zéro, pas une panne.
// 🩸 Réponses parfois en UTF-8 invalide (octet latin-1, lettre coupée en fin de champ) : `decoder`, jamais resp.json().
// Garde-fou : scripts/check-sous-sol.js · checkup : scripts/smoke/checkup-sous-sol.js
// Doc : docs/ETUDE_SOUS_SOL.md, docs/architecture/vue-osm.md (Outil Sous-sol).

(function () {
  "use strict";

  // Interrupteur de l'outil : false le remet au Mode Développeur seul, entrées, textes et requêtes comprises (les
  // textes de transparence, eux, sont à reprendre). ⚠️ Ouvert, il suppose la CSP du serveur à jour (docs/nginx-csp-config.conf).
  // Licence des données : Licence Ouverte 2.0 (BRGM et IGN), source et date à citer (docs/ETUDE_SOUS_SOL.md).
  const OUVERT_A_TOUS = true;

  const CLE = "myktamap_sous_sol_opt_in_v1";
  const URL_BRGM = "https://geoservices.brgm.fr/";
  const URL_IGN = "https://data.geopf.fr/";
  const DOMAINES = { brgm: "geoservices.brgm.fr", ign: "data.geopf.fr" };
  const RAYONS = [1, 3, 5];           // km
  const TAILLE_PAGE = 1000;           // plafond du serveur
  const PAGES_MAX = 5;                // par couche : au-delà, la couche est dite tronquée
  const DELAI_MS = 30000;             // une page de 1 000 forages : ~250 Ko sur le réseau, près de 4 Mo une fois ouverte
  // Emprise large de l'Île-de-France hors Seine-et-Marne : le BRGM n'y publie pas les cavités.
  const SANS_CAVITES = { deps: ["75", "78", "91", "92", "93", "94", "95"], sud: 48.28, ouest: 1.44, nord: 49.25, est: 2.62 };

  const COUCHES = [
    { id: "forages",    service: "geologie", type: "BSS_TOTAL_SANS_LABEL" },
    { id: "carrieres",  service: "odmgm",    type: "EXPLOIT_FERMEE_P" },
    { id: "mouvements", service: "risques",  type: "MVT_LOCALISE" },
    { id: "cavites",    service: "risques",  type: "CAVITE_LOCALISEE" }
  ];
  // Codes type_mvt du BRGM, dans l'ordre de la légende du service (GetLegendGraphic de MVT_LOCALISE).
  const TYPES_MVT = { "1": "glissement", "2": "eboulement", "3": "coulee", "4": "effondrement", "5": "erosion" };

  // Erreur à code : "service" | "incognito" | "coupe" | "horsligne" | "csp" | "delai" | "reseau" | "http" |
  // "reponse" | "annule" | "stockage". L'interface la traduit (soussol.err.<code>).
  function _err(code, detail) {
    const e = new Error("[SousSol] " + code + (detail ? " : " + detail : ""));
    e.code = code;
    return e;
  }

  // ── Porte ──────────
  function enService() {
    if (OUVERT_A_TOUS) return true;
    return !!(window.DevMode && typeof window.DevMode.isActive === "function" && window.DevMode.isActive());
  }
  function _incognito() {
    try { return !!(window.IncognitoMode && window.IncognitoMode.isActive()); } catch (e) { return false; }
  }
  // Refus d'écriture (stockage plein ou bloqué) : le choix vaut pour la page, un refus reste un refus.
  let _memoire = null;
  function autorise() {
    let v = _memoire;
    if (v === null) { try { v = localStorage.getItem(CLE); } catch (e) { v = null; } }
    return v !== "0";
  }
  function definirAutorise(oui) {
    _memoire = oui ? "1" : "0";
    try { localStorage.setItem(CLE, _memoire); } catch (e) { /* vaut pour la page */ }
    if (!oui) _abandonnerTout();
    window.dispatchEvent(new CustomEvent("kta:sousSolOptInChange", { detail: { autorise: !!oui } }));
  }
  // Ce qui bloque, ou null.
  function raison() {
    if (!enService()) return "service";
    if (_incognito()) return "incognito";
    if (!autorise()) return "coupe";
    if (navigator.onLine === false) return "horsligne";
    return null;
  }
  function _porte() {
    const r = raison();
    if (r) throw _err(r);
  }

  // ── Requête ──────────
  const _enVol = new Set();   // AbortController des requêtes parties
  window.addEventListener("kta:modeDevChange", function () { if (!enService()) _abandonnerTout(); });
  function _abandonnerTout() { _enVol.forEach(function (c) { c.abort(); }); _enVol.clear(); }

  // Une CSP qui ne connaît pas le domaine fait échouer fetch comme une panne de réseau : seul cet événement le dit.
  const _refusCsp = {};
  document.addEventListener("securitypolicyviolation", function (e) {
    Object.keys(DOMAINES).forEach(function (k) {
      if (String(e.blockedURI || "").indexOf(DOMAINES[k]) >= 0) _refusCsp[DOMAINES[k]] = Date.now();
    });
  });

  // GET sans cookie ni référent → octets de la réponse. `signal` : abandon par l'appelant.
  async function _requete(url, signal) {
    _porte();
    if (signal && signal.aborted) throw _err("annule");
    const ctrl = new AbortController();
    let depasse = false;
    const abandon = function () { ctrl.abort(); };
    if (signal) signal.addEventListener("abort", abandon);
    const minuteur = setTimeout(function () { depasse = true; ctrl.abort(); }, DELAI_MS);
    const debut = Date.now();
    _enVol.add(ctrl);
    try {
      const rep = await fetch(url, { method: "GET", mode: "cors", credentials: "omit", cache: "no-store",
        referrerPolicy: "no-referrer", signal: ctrl.signal });
      if (!rep.ok) throw _err("http", String(rep.status));
      const corps = await rep.arrayBuffer();
      if (!corps.byteLength && !/json/i.test(rep.headers.get("content-type") || "")) throw _err("reponse", "corps vide");
      return corps;
    } catch (e) {
      if (e && e.code && typeof e.code === "string") throw e;
      if (depasse) throw _err("delai");
      if (ctrl.signal.aborted) throw _err("annule");
      await new Promise(function (r) { setTimeout(r, 60); });   // l'événement CSP suit parfois le rejet
      if ((_refusCsp[new URL(url).hostname] || 0) >= debut - 50) throw _err("csp", new URL(url).hostname);
      throw _err(navigator.onLine === false ? "horsligne" : "reseau", e && e.message);
    } finally {
      clearTimeout(minuteur);
      if (signal) signal.removeEventListener("abort", abandon);
      _enVol.delete(ctrl);
    }
  }

  // Octets → texte. UTF-8 si tout est valide ; sinon octet par octet : séquence UTF-8 valide gardée, octet isolé lu en
  // latin-1 (« é » = E9), tête de lettre coupée (C2, C3) retirée. Tout relire en latin-1 abîmerait les lettres saines.
  function decoder(tampon) {
    const o = new Uint8Array(tampon);
    try { return new TextDecoder("utf-8", { fatal: true }).decode(o); } catch (e) { /* octets invalides : au détail */ }
    const net = new Uint8Array(o.length * 2);
    let n = 0;
    for (let i = 0; i < o.length; i++) {
      const b = o[i];
      if (b < 0x80) { net[n++] = b; continue; }
      const suite = b >= 0xC2 && b <= 0xDF ? 1 : b >= 0xE0 && b <= 0xEF ? 2 : b >= 0xF0 && b <= 0xF4 ? 3 : 0;
      let valide = suite > 0 && i + suite < o.length;
      for (let k = 1; valide && k <= suite; k++) valide = (o[i + k] & 0xC0) === 0x80;
      if (valide) { for (let k = 0; k <= suite; k++) net[n++] = o[i + k]; i += suite; continue; }
      if (b === 0xC2 || b === 0xC3) continue;
      net[n++] = 0xC0 | (b >> 6); net[n++] = 0x80 | (b & 0x3F);
    }
    return new TextDecoder("utf-8").decode(net.subarray(0, n));
  }
  function _json(tampon) {
    try { return JSON.parse(decoder(tampon)); } catch (e) { throw _err("reponse", e.message); }
  }

  // ── Géométrie ──────────
  function distanceM(a, b) {
    const rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    const h = Math.pow(Math.sin(dLat / 2), 2) +
      Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.pow(Math.sin(dLon / 2), 2);
    return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  // Rectangle envoyé au serveur : celui de la zone (zoneAutour) ou le carré du cercle, arrondi vers l'extérieur au
  // millième de degré (~100 m) ; le tri au cercle est local.
  function emprise(zone) {
    if (zone.emprise) return zone.emprise;
    const dLat = zone.rayonKm / 111.2;
    const dLon = dLat / Math.max(0.05, Math.cos(zone.lat * Math.PI / 180));
    const bas = function (v) { return Math.floor(v * 1000) / 1000; };
    const haut = function (v) { return Math.ceil(v * 1000) / 1000; };
    return { sud: bas(zone.lat - dLat), ouest: bas(zone.lon - dLon), nord: haut(zone.lat + dLat), est: haut(zone.lon + dLon) };
  }
  // 🔒 Zone demandée pour un plan : la requête dit le secteur, pas l'endroit. Emprise du plan élargie de MARGE_PLAN puis
  // calée vers l'extérieur sur une grille FIXE de PAS_PLAN : chaque bord reste incertain d'un pas entier (~2,2 km du
  // nord au sud, ~1,5 km d'est en ouest en France). 🩸 Pas de décalage au hasard : plusieurs demandes du même plan se
  // recouperaient ; la grille rend toujours la même. Marge = un demi-pas : plus petite, un petit plan serait mieux situé.
  const PAS_PLAN = 0.02, MARGE_PLAN = 0.01;
  function zoneAutour(boite) {
    const bas = function (v) { return Math.round(Math.floor((v - MARGE_PLAN) / PAS_PLAN) * PAS_PLAN * 1000) / 1000; };
    const haut = function (v) { return Math.round(Math.ceil((v + MARGE_PLAN) / PAS_PLAN) * PAS_PLAN * 1000) / 1000; };
    const e = { sud: bas(boite.sud), ouest: bas(boite.ouest), nord: haut(boite.nord), est: haut(boite.est) };
    if (![e.sud, e.ouest, e.nord, e.est].every(Number.isFinite)) return null;
    return { lat: (e.sud + e.nord) / 2, lon: (e.ouest + e.est) / 2, emprise: e, nom: "" };
  }
  // Point dans la zone (cercle ou rectangle) ; rectangle `boite` entier dans la zone (ses 4 coins : les deux sont convexes).
  function _dedans(zone, p) {
    const e = zone.emprise;
    if (e) return p.lat >= e.sud && p.lat <= e.nord && p.lon >= e.ouest && p.lon <= e.est;
    return distanceM(zone, p) <= zone.rayonKm * 1000;
  }
  function couvre(zone, boite) {
    return [boite.sud, boite.nord].every(function (lat) {
      return [boite.ouest, boite.est].every(function (lon) { return _dedans(zone, { lat: lat, lon: lon }); });
    });
  }
  function cavitesNonPubliees(zone) {
    const e = emprise(zone), s = SANS_CAVITES;
    return e.nord >= s.sud && e.sud <= s.nord && e.est >= s.ouest && e.ouest <= s.est;
  }

  // ── Saisie d'un point ──────────
  // « 47.9029, 1.9093 », « 47,9029 1,9093 », « 47,9029, 1,9093 », DMS. → { lat, lon } | null.
  function lirePoint(texte) {
    const lire = window.KtaRecalerSecteur && window.KtaRecalerSecteur.lireGps;
    if (typeof lire !== "function") return null;
    // Virgule décimale ET virgule de séparation : lireGps ne les distingue pas, on réécrit en points.
    const m = /^\s*([+-]?\d+),(\d+)\s*[,;/]\s*([+-]?\d+),(\d+)\s*$/.exec(String(texte || ""));
    const p = lire(m ? m[1] + "." + m[2] + ", " + m[3] + "." + m[4] : String(texte || ""));
    return p ? { lat: p.lat, lon: p.lng } : null;
  }
  // La saisie est-elle un essai de coordonnées (et non un nom de ville ou un code postal) ?
  function ressembleAUnPoint(texte) {
    const s = String(texte || "").trim();
    return /\d/.test(s) && !/^\d{5}$/.test(s) && /^[\d\s.,;:/°º'"′″’NSEWO+-]+$/i.test(s);
  }

  // ── IGN : ville, altitude ──────────
  // → [{ nom, detail, code (INSEE), lat, lon }] (5 au plus).
  async function chercherVille(q, signal) {
    const j = _json(await _requete(URL_IGN + "geocodage/search?q=" + encodeURIComponent(String(q).trim().slice(0, 120)) +
      "&type=municipality&limit=5", signal));
    return (Array.isArray(j.features) ? j.features : []).map(function (f) {
      const c = f && f.geometry && f.geometry.coordinates, p = (f && f.properties) || {};
      return c && Number.isFinite(c[0]) && Number.isFinite(c[1])
        ? { nom: String(p.label || p.name || ""), detail: String(p.context || ""), code: String(p.citycode || ""), lat: c[1], lon: c[0] } : null;
    }).filter(Boolean);
  }
  // 🩸 Le point d'une commune est le centre de son contour : à Orléans, 3 km au sud du centre-ville. On vise la mairie
  // qui porte exactement le nom de la commune (pas une annexe ni un arrondissement) ; sans elle, ou service en panne,
  // le centre du contour reste. → { lat, lon }
  function _nomSimple(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’']/g, "' ")
      .replace(/[\s-]+/g, " ").trim();
  }
  async function centreVille(v, signal) {
    const defaut = { lat: v.lat, lon: v.lon };
    if (!/^[0-9AB]{5}$/.test(v.code || "")) return defaut;
    const nom = _nomSimple(v.nom).replace(/^(le|la|les|l') /, "");
    try {
      const j = _json(await _requete(URL_IGN + "geocodage/search?q=mairie&index=poi&citycode=" + v.code + "&limit=10", signal));
      const f = (Array.isArray(j.features) ? j.features : []).find(function (x) {
        const c = x && x.geometry && x.geometry.coordinates, m = _nomSimple(x && x.properties && x.properties.toponym);
        return c && Number.isFinite(c[0]) && Number.isFinite(c[1]) && /^mairie /.test(m) &&
          m.replace(/^mairie (de la |de l' |des |du |de |d' )/, "") === nom;
      });
      return f ? { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] } : defaut;
    } catch (e) {
      // Panne seulement : une porte fermée (case, incognito) ou un abandon remonte à l'appelant.
      if (["http", "reseau", "delai", "reponse", "csp", "horsligne"].indexOf(e && e.code) < 0) throw e;
      return defaut;
    }
  }
  // Altitude du sol (m, RGE ALTI) ou null hors couverture (le service rend -99999). `decimales` : 5 (~1 m) par défaut.
  // 🔒 Mode plan : 4 (~10 m). Moins, l'altitude d'un versant ne voudrait plus rien dire ; plus, le point serait exact.
  async function altitude(lat, lon, signal, decimales) {
    const d = decimales === undefined ? 5 : decimales;
    const j = _json(await _requete(URL_IGN + "altimetrie/1.0/calcul/alti/rest/elevation.json?lon=" + lon.toFixed(d) +
      "&lat=" + lat.toFixed(d) + "&resource=ign_rge_alti_wld&zonly=true", signal));
    const z = Array.isArray(j.elevations) ? j.elevations[0] : null;
    const v = z && typeof z === "object" ? z.z : z;
    return Number.isFinite(v) && v > -9999 ? v : null;
  }

  // Relief le long d'une ligne (« Coupe du terrain ») → [{ t (0 en A, 1 en B), z | null }], par `t` croissant ; z nul hors
  // couverture (mer, étranger). 🔒 Les deux bouts partent TOUJOURS arrondis à ~10 m, sans réglage : l'appelant qui
  // demanderait plus fin donnerait la place d'un plan. Un point tous les 10 m environ, entre 20 et 200.
  const DECIMALES_LIGNE = 4;
  async function profil(a, b, signal) {
    const f = function (v) { return v.toFixed(DECIMALES_LIGNE); };
    const n = Math.max(20, Math.min(200, Math.round(distanceM(a, b) / 10) + 1));
    const j = _json(await _requete(URL_IGN + "altimetrie/1.0/calcul/alti/rest/elevationLine.json?lon=" + f(a.lon) + "%7C" + f(b.lon) +
      "&lat=" + f(a.lat) + "%7C" + f(b.lat) + "&resource=ign_rge_alti_wld&profile_mode=simple&sampling=" + n, signal));
    const l = Array.isArray(j.elevations) ? j.elevations : [];
    if (l.length < 2) throw _err("reponse", "profil vide");
    // Place lue dans la réponse, sur les bouts envoyés : une réponse coupée en route ne s'étire pas sur toute la ligne.
    const A = { x: Number(f(a.lon)), y: Number(f(a.lat)) }, vx = Number(f(b.lon)) - A.x, vy = Number(f(b.lat)) - A.y;
    return l.filter(function (p) { return p && Number.isFinite(p.lon) && Number.isFinite(p.lat); }).map(function (p) {
      const t = ((p.lon - A.x) * vx + (p.lat - A.y) * vy) / (vx * vx + vy * vy);
      return { t: Math.max(0, Math.min(1, t)), z: Number.isFinite(p.z) && p.z > -9999 ? p.z : null };
    }).sort(function (p, q) { return p.t - q.t; });
  }

  // ── Conversion d'un objet ──────────
  function _texte(v) { return v === null || v === undefined ? "" : String(v).replace(/\s+/g, " ").trim(); }
  function _nombre(v) {
    const n = Number.parseFloat(String(v === null || v === undefined ? "" : v).replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  // Altitude du sol de l'inventaire, null si elle manque ou ne tient pas debout : 0 y est lu comme « non renseigné »
  // (l'IGN se demande alors depuis la fiche), hors de [-50 ; 5000] m aussi.
  function _altitudeSol(v) {
    const n = _nombre(v);
    return n === null || n === 0 || n < -50 || n > 5000 ? null : n;
  }
  // Date ISO, ou "" : 1111-01-01 est le « sans date » du BRGM. Un 1er janvier n'y vaut souvent que l'année.
  function _date(v) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(_texte(v));
    if (!m || Number(m[1]) < 1500) return "";
    return m[2] === "01" && m[3] === "01" ? m[1] : m[0];
  }
  // Entité GeoJSON ([lon, lat]) → objet compact { c, id, lat, lon, nom, … }, null sans position.
  function convertir(couche, f) {
    const g = f && f.geometry, p = (f && f.properties) || {};
    const c = g && g.type === "Point" ? g.coordinates : null;
    if (!c || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) return null;
    const o = { c: couche, lat: c[1], lon: c[0] };
    if (couche === "forages") {
      // 🩸 CAVITE-ANTHROPIQUE peut être une simple tranchée : reste un ouvrage déclaré, jamais une cavité.
      Object.assign(o, { id: _texte(p.bss_id) || _texte(p.gis), nom: _texte(p.lieu_dit) || _texte(p.nom_commune),
        nature: _texte(p.nature), prof: _nombre(p.prof_atteinte), sol: _altitudeSol(p.zsol), eau: _nombre(p.prof_eau_sol),
        dateEau: _date(p.date_eau_sol), date: _date(p.date_realisation), precision: _texte(p.precision_xy),
        coupe: p.log_geol_valide === "Present" ? "validee" : /COUPE-GEOL/i.test(_texte(p.documents)) ? "dossier" : "" });
    } else if (couche === "carrieres") {
      const nom = _texte(p.nom_exploitation);
      Object.assign(o, { id: _texte(p.id_exploitation), nom: nom,
        doublon: (/POINT BSS\s*-\s*(\S+)/i.exec(nom) || [])[1] || "" });
    } else if (couche === "mouvements") {
      Object.assign(o, { id: _texte(p.id_mvt) || _texte(p.gid), nom: _texte(p.lieu_dit), note: _texte(p.com_lieu),
        type: TYPES_MVT[_texte(p.type_mvt)] || "", date: _date(p.date_deb_mvt) });
    } else {
      Object.assign(o, { id: _texte(p.identifiant) || _texte(p.gid), nom: _texte(p.nom_cavite),
        type: _texte(p.type_cavite), reperage: _texte(p.reperage_geographique), date: _date(p.date_validite) });
    }
    return o;
  }

  // ── Recherche d'une zone ──────────
  function _urlCouche(c, e, debut) {
    return URL_BRGM + c.service + "?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ms:" + c.type +
      "&SRSNAME=EPSG:4326&BBOX=" + [e.sud, e.ouest, e.nord, e.est].map(function (v) { return v.toFixed(3); }).join(",") +
      ",urn:ogc:def:crs:EPSG::4326&COUNT=" + TAILLE_PAGE + "&STARTINDEX=" + debut +
      "&OUTPUTFORMAT=" + encodeURIComponent("application/json; subtype=geojson; charset=utf-8");
  }
  // Une couche, page par page. Panne en cours de route : les pages reçues restent, l'état porte l'erreur.
  async function _chercherCouche(c, zone, signal) {
    const e = emprise(zone), vus = new Set(), objets = [];
    let erreur = null, tronque = false;
    for (let page = 0; page < PAGES_MAX; page++) {
      let recus;
      try {
        const corps = await _requete(_urlCouche(c, e, page * TAILLE_PAGE), signal);
        const j = corps.byteLength ? _json(corps) : { features: [] };
        if (!Array.isArray(j.features)) throw _err("reponse", "features absent");
        recus = j.features;
      } catch (x) {
        if (x.code === "annule") throw x;
        erreur = x.code || "reponse";
        console.warn("[SousSol] " + c.id + " :", x.message);
        break;
      }
      let neufs = 0;
      recus.forEach(function (f) {
        const o = convertir(c.id, f);
        if (!o) return;
        const cle = o.id || o.lat + "," + o.lon + "," + o.nom;
        if (vus.has(cle)) return;
        vus.add(cle);
        neufs++;
        if (_dedans(zone, o)) objets.push(o);
      });
      if (recus.length < TAILLE_PAGE) { tronque = false; break; }
      tronque = true;               // page pleine : il y en a peut-être d'autres
      if (!neufs) break;            // serveur qui ignore STARTINDEX : la même page revient
    }
    return { id: c.id, objets: objets, n: objets.length, tronque: tronque, erreur: erreur };
  }

  let _recherche = null;
  function annuler() { if (_recherche) { _recherche.abort(); _recherche = null; } }
  // zone { lat, lon, rayonKm | emprise, nom } → { zone, date, couches: { id: { n, tronque, erreur } }, objets }. Une recherche en
  // remplace une autre (la première rejette "annule"). `surCouche(id, etat)` : à chaque couche finie.
  async function chercher(zone, opts) {
    annuler();
    const ctrl = _recherche = new AbortController();
    try {
      await _porte();               // avant de lancer les couches : un refus est UNE erreur, pas quatre
      if (ctrl.signal.aborted) throw _err("annule");
      const res = { zone: zone, date: new Date().toISOString(), couches: {}, objets: [] };
      const lots = await Promise.all(COUCHES.map(async function (c) {
        const r = await _chercherCouche(c, zone, ctrl.signal);
        res.couches[c.id] = { n: r.n, tronque: r.tronque, erreur: r.erreur };
        if (opts && opts.surCouche && !ctrl.signal.aborted) opts.surCouche(c.id, res.couches[c.id]);
        return r.objets;
      }));
      // Coupé pendant la recherche (case décochée) : les couches ont rendu « coupe », rien à montrer.
      if (ctrl.signal.aborted) throw _err("annule");
      lots.forEach(function (l) { l.forEach(function (o) { res.objets.push(o); }); });
      return res;
    } finally { if (_recherche === ctrl) _recherche = null; }
  }

  // ── Zones gardées hors ligne (IndexedDB) ──────────
  const IDB = "myktamap_sous_sol", STORE = "zones";
  let _db = null;
  function _ouvrirDb() {
    if (_incognito()) return Promise.reject(_err("incognito"));   // ni lecture ni écriture, comme le reste de l'app
    if (!_db) {
      _db = new Promise(function (resolve, reject) {
        // 🩸 Version 2 : un navigateur sans indexedDB.databases() voit l'inspecteur mémoire créer la base vide en
        // version 1, sans magasin ; ouverte en 1, elle le resterait.
        const r = indexedDB.open(IDB, 2);
        r.onupgradeneeded = function () {
          if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: "id" });
        };
        r.onsuccess = function () { r.result.onversionchange = function () { r.result.close(); _db = null; }; resolve(r.result); };
        r.onerror = function () { _db = null; reject(_err("stockage", r.error && r.error.message)); };
      });
    }
    return _db;
  }
  async function _magasin(mode, geste) {
    const db = await _ouvrirDb();
    return new Promise(function (resolve, reject) {
      const tx = db.transaction(STORE, mode);
      const req = geste(tx.objectStore(STORE));
      tx.oncomplete = function () { resolve(req.result); };
      tx.onabort = tx.onerror = function () { reject(_err("stockage", tx.error && tx.error.message)); };
    });
  }
  function _idZone(z) {
    const e = z.emprise;
    return e ? [e.sud, e.ouest, e.nord, e.est].join("_") : z.lat.toFixed(4) + "_" + z.lon.toFixed(4) + "_" + z.rayonKm;
  }
  const zones = {
    // Résumés sans les objets, du plus récent au plus ancien.
    lister: async function () {
      const l = await _magasin("readonly", function (s) { return s.getAll(); });
      return l.map(function (r) { return { id: r.id, zone: r.zone, date: r.date, n: r.objets.length, octets: r.octets }; })
        .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    },
    // Zone gardée la plus récente qui couvre tout le rectangle `boite`, entière, ou null.
    couvrant: async function (boite) {
      const z = (await zones.lister()).find(function (r) { return couvre(r.zone, boite); });
      return z ? (await zones.lire(z.id)) || null : null;
    },
    lire: function (id) { return _magasin("readonly", function (s) { return s.get(id); }); },
    // Même centre et même rayon, ou même rectangle : la zone gardée est remplacée. → { id, octets }.
    garder: async function (res) {
      const r = { id: _idZone(res.zone), zone: res.zone, date: res.date, couches: res.couches, objets: res.objets };
      r.octets = new Blob([JSON.stringify(r)]).size;
      await _magasin("readwrite", function (s) { return s.put(r); });
      return { id: r.id, octets: r.octets };
    },
    supprimer: function (id) { return _magasin("readwrite", function (s) { return s.delete(id); }); }
  };

  window.KtaSousSol = {
    CLE: CLE,
    IDB: IDB,
    COUCHES: COUCHES,
    DOMAINES: DOMAINES,
    RAYONS: RAYONS,
    DEPS_SANS_CAVITES: SANS_CAVITES.deps,
    enService: enService,
    autorise: autorise,
    definirAutorise: definirAutorise,
    raison: raison,
    lirePoint: lirePoint,
    ressembleAUnPoint: ressembleAUnPoint,
    chercherVille: chercherVille,
    centreVille: centreVille,
    chercher: chercher,
    annuler: annuler,
    altitude: altitude,
    profil: profil,
    distanceM: distanceM,
    emprise: emprise,
    zoneAutour: zoneAutour,
    couvre: couvre,
    cavitesNonPubliees: cavitesNonPubliees,
    convertir: convertir,
    decoder: decoder,
    zones: zones
  };
})();
