/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolDonnees.js — moteur de l'outil « Sous-sol » : données publiques du BRGM autour d'un point, sans interface.
// Expose window.KtaSousSol : enService, autorise, definirAutorise, raison, lirePoint,
//   chercherVille, centreVille, chercher, annuler, altitude, profil, relief, photo, couloir, couches, passesDe, zoneAutour, couvre, zones { lister,
//   lire, garder, supprimer, couvrant }, COUCHES, DOMAINES, RAYONS… Une zone = un cercle { lat, lon, rayonKm } ou un rectangle
//   { lat, lon, emprise }. ⚠️ COUCHES = les quatre calques de points ; `couches` = les couches géologiques lues par les forages.
// Aucune dépendance à Leaflet ni au plan : positions en { lat, lon } WGS84, à convertir par l'appelant.
// 🔒 PORTE UNIQUE : toute requête de l'outil part de `_requete`, qui passe d'abord par `_porte()`. Un appel posé ailleurs
//   échapperait à la case de Configuration, au mode incognito et à l'interrupteur OUVERT_A_TOUS (check-sous-sol.js).
// 🔒 Case tri-état (localStorage CLE), comme la Vue carte : absente = allumé, "1" = allumé, "0" = refus, jamais réécrasé.
//   En contrepartie, chaque interface dit ce qui part et à qui AVANT la recherche ; ouvrir l'outil n'envoie rien.
// 🔒 Zone d'un plan : `zoneAutour`, jamais son emprise (élargie puis calée sur une grille fixe) ; `relief` et `photo` l'appliquent eux-mêmes.
// 🩸 BRGM : 1 000 objets au plus par réponse quel que soit COUNT, sans total (numberMatched plafonne aussi) : pages
//   par STARTINDEX. PROPERTYNAME est ignoré en GeoJSON : ~4 ko par forage, tous les champs reviennent.
// 🩸 Couche sans objet dans l'emprise : réponse 200 en JSON, corps VIDE (zéro octet). C'est un zéro, pas une panne.
// 🩸 IGN, altitudes : « sans donnée » vaut -99999 ou -9999 selon le cas, et le bord d'une dalle rend des valeurs mêlées à ce
//   nombre (-353, -4999) ; hors de ALTI_MIN…ALTI_MAX, l'altitude est inconnue. Deux demandes à la fois : 429 (_altimetrie).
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
  const URL_COUCHES = "https://data.geoscience.fr/api/gsmlbh/ogc/features/v1/collections/gsmlbh:Borehole/items";
  const DOMAINES = { brgm: "geoservices.brgm.fr", ign: "data.geopf.fr", couches: "data.geoscience.fr" };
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

  // Reliefs de l'IGN, du plus fin au repli ; `pas` : distance demandée entre deux points d'une coupe (m).
  // ⚠️ contrat (décision produit) : une ligne n'a qu'UNE source. Le LiDAR HD manque quelque part sur la ligne : toute la ligne
  //   vient du RGE ALTI ; les mêler dessinerait une marche qui n'existe pas.
  const RELIEFS = {
    lidar: { ressource: "ign_lidar_hd_mnt_mono_wld", pas: 2, delai: 15000, grille: "IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.WGS84G" },
    rge: { ressource: "ign_rge_alti_wld", pas: 10, delai: DELAI_MS, grille: "ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES" }
  };
  const ALTI_MIN = -50, ALTI_MAX = 5000;
  const PAUSES_429 = [1000, 2500, 5000];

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
  // Stockage plein ou bloqué : un refus reste un refus (utils.js > ktaStockageLocal.consentement).
  function autorise() { return window.ktaStockageLocal.consentement(CLE); }
  function definirAutorise(oui) {
    window.ktaStockageLocal.ecrireConsentement(CLE, oui);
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

  // Réponse lue morceau par morceau → ses octets ; `surOctets(reçus, attendus | 0)` à chacun.
  async function _lireFlux(rep, surOctets) {
    const total = Number(rep.headers.get("content-length")) || 0, lecteur = rep.body.getReader(), l = [];
    let n = 0;
    for (;;) {
      const x = await lecteur.read();
      if (x.done) break;
      l.push(x.value);
      n += x.value.byteLength;
      surOctets(n, total);
    }
    const tout = new Uint8Array(n);
    l.reduce(function (i, m) { tout.set(m, i); return i + m.byteLength; }, 0);
    return tout.buffer;
  }
  // GET sans cookie ni référent → octets de la réponse. `signal` : abandon par l'appelant. `surOctets` : grosse réponse, dont l'arrivée
  // se suit ; le délai repart alors à chaque morceau, un réseau lent mais vivant va au bout.
  async function _requete(url, signal, delai, surOctets) {
    _porte();
    if (signal && signal.aborted) throw _err("annule");
    const ctrl = new AbortController();
    let depasse = false;
    const abandon = function () { ctrl.abort(); };
    if (signal) signal.addEventListener("abort", abandon);
    let minuteur = 0;
    const armer = function () { clearTimeout(minuteur); minuteur = setTimeout(function () { depasse = true; ctrl.abort(); }, delai || DELAI_MS); };
    armer();
    const debut = Date.now();
    _enVol.add(ctrl);
    try {
      const rep = await fetch(url, { method: "GET", mode: "cors", credentials: "omit", cache: "no-store",
        referrerPolicy: "no-referrer", signal: ctrl.signal });
      if (!rep.ok) throw Object.assign(_err("http", String(rep.status)), { statut: rep.status });
      const corps = surOctets && rep.body && rep.body.getReader ? await _lireFlux(rep, function (n, total) { armer(); surOctets(n, total); }) : await rep.arrayBuffer();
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
  // Demandes de relief à l'IGN (altitudes, grille, photo) l'une après l'autre ; un 429 s'attend (PAUSES_429) avant d'être une
  // panne. La porte est relue à chaque essai : case décochée pendant l'attente, rien ne repart.
  let _tourAlti = Promise.resolve();
  function _pause(ms, signal) {
    return new Promise(function (fin) {
      const m = setTimeout(fin, ms);
      if (signal) signal.addEventListener("abort", function () { clearTimeout(m); fin(); }, { once: true });
    });
  }
  async function _essais(url, delai, signal, surOctets) {
    for (let i = 0; ; i++) {
      try { return await _requete(url, signal, delai, surOctets); } catch (e) {
        if (e.statut !== 429 || i >= PAUSES_429.length) throw e;
        await _pause(PAUSES_429[i], signal);
      }
    }
  }
  function _aSonTour(url, delai, signal, surOctets) {
    const r = _tourAlti.then(function () { return _essais(url, delai, signal, surOctets); });
    _tourAlti = r.catch(function () { /* dite par `r` : la demande suivante part quand même */ });
    return r;
  }
  function _altimetrie(chemin, source, signal) {
    const x = RELIEFS[source];
    return _aSonTour(URL_IGN + "altimetrie/1.0/calcul/alti/rest/" + chemin + "&resource=" + x.ressource, x.delai, signal).then(_json);
  }
  // `lire(source)` au LiDAR HD, puis au RGE ALTI s'il manque (`complet` faux) ou ne répond pas : deux demandes au plus. Un 429 qui
  // dure, une porte fermée ou un abandon vaudraient aussi pour la seconde : ils remontent. `source` : celle-là seulement.
  async function _auMieux(source, lire, complet) {
    if (source) return lire(source);
    try {
      const r = await lire("lidar");
      if (complet(r)) return r;
    } catch (e) {
      if (e.statut === 429 || ["http", "reseau", "delai", "reponse"].indexOf(e.code) < 0) throw e;
      console.warn("[SousSol] LiDAR HD :", e.message);
    }
    return lire("rge");
  }
  function _altiRecue(z) { return Number.isFinite(z) && z > ALTI_MIN && z < ALTI_MAX ? z : null; }

  // Altitude du sol → { z (m) | null hors couverture, source: "lidar" | "rge" }. `decimales` : 5 (~1 m) par défaut.
  // 🔒 Mode plan : 4 (~10 m). Moins, l'altitude d'un versant ne voudrait plus rien dire ; plus, le point serait exact.
  function altitude(lat, lon, signal, decimales, source) {
    const d = decimales === undefined ? 5 : decimales;
    return _auMieux(source, async function (src) {
      const j = await _altimetrie("elevation.json?lon=" + lon.toFixed(d) + "&lat=" + lat.toFixed(d) + "&zonly=true", src, signal);
      const z = Array.isArray(j.elevations) ? j.elevations[0] : null;
      return { z: _altiRecue(z && typeof z === "object" ? z.z : z), source: src };
    }, function (r) { return r.z !== null; });
  }

  // Relief le long d'une ligne (« Coupe du terrain ») → { source, l: [{ t (0 en A, 1 en B), z | null }] par `t` croissant } ; z nul
  // hors couverture (mer, étranger). 🔒 Les deux bouts partent TOUJOURS arrondis à ~10 m, sans réglage : l'appelant qui demanderait
  // plus fin donnerait la place d'un plan. Entre 20 et 400 points, comptés sur les bouts ARRONDIS : sinon leur nombre dirait la
  // longueur vraie.
  const DECIMALES_LIGNE = 4;
  function profil(a, b, signal, source) {
    const f = function (v) { return Number(v.toFixed(DECIMALES_LIGNE)); };
    const A = { lat: f(a.lat), lon: f(a.lon) }, B = { lat: f(b.lat), lon: f(b.lon) };
    return _auMieux(source, async function (src) {
      return { source: src, l: await _ligne(A, B, src, signal) };
    }, function (r) { return r.l[r.l.length - 1].t > 0.99 && r.l.every(function (p) { return p.z !== null; }); });
  }
  async function _ligne(A, B, source, signal) {
    const f = function (v) { return v.toFixed(DECIMALES_LIGNE); };
    const n = Math.max(20, Math.min(400, Math.round(distanceM(A, B) / RELIEFS[source].pas) + 1));
    const j = await _altimetrie("elevationLine.json?lon=" + f(A.lon) + "%7C" + f(B.lon) + "&lat=" + f(A.lat) + "%7C" + f(B.lat) +
      "&profile_mode=simple&sampling=" + n, source, signal);
    const l = (Array.isArray(j.elevations) ? j.elevations : []).filter(function (p) { return p && Number.isFinite(p.lon) && Number.isFinite(p.lat); });
    if (l.length < 2) throw _err("reponse", "profil vide");
    // Place lue dans la réponse, sur les bouts envoyés : une réponse coupée en route ne s'étire pas sur toute la ligne.
    const vx = B.lon - A.lon, vy = B.lat - A.lat;
    return l.map(function (p) {
      const t = ((p.lon - A.lon) * vx + (p.lat - A.lat) * vy) / (vx * vx + vy * vy);
      return { t: Math.max(0, Math.min(1, t)), z: _altiRecue(p.z) };
    }).sort(function (p, q) { return p.t - q.t; });
  }

  // ── IGN : relief et photo d'un rectangle (bloc de terrain) ──────────
  // 🔒 Toujours le rectangle de zoneAutour(boite), jamais `boite` : elle situerait le réseau. `relief` et `photo` d'une même boîte
  // demandent le même rectangle.
  // 🩸 Relief en BIL 32 bits : des flottants bruts, ligne du nord d'abord. Une erreur du service arrive en XML, parfois en 200 : la
  // taille reçue la trahit. Hors couverture, mêmes valeurs que les altitudes : gardées telles quelles, à lire par `altiRecue`.
  const COUCHE_PHOTO = "HR.ORTHOIMAGERY.ORTHOPHOTOS";
  const RELIEF_PIXELS = 1e6;            // ~4 Mo ; un point tous les 3,7 m environ pour le plus petit rectangle
  const PHOTO_COTE = 3500;              // px du grand côté : ~1,3 m par pixel pour le plus petit rectangle
  function _imageIgn(z, couche, format, l, h) {
    const e = z.emprise;
    return URL_IGN + "wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&STYLES=&CRS=EPSG:4326&LAYERS=" + couche + "&FORMAT=" + encodeURIComponent(format) +
      "&BBOX=" + [e.sud, e.ouest, e.nord, e.est].map(function (v) { return v.toFixed(3); }).join(",") + "&WIDTH=" + l + "&HEIGHT=" + h;
  }
  // Largeur et hauteur en mètres du rectangle envoyé.
  function _metres(z) {
    const e = z.emprise;
    return { l: distanceM({ lat: z.lat, lon: e.ouest }, { lat: z.lat, lon: e.est }), h: distanceM({ lat: e.sud, lon: e.ouest }, { lat: e.nord, lon: e.ouest }) };
  }
  // → { source, emprise, l, h, z: Float32Array } ; `complet(r)` faux au LiDAR HD : tout le rectangle est redemandé au RGE ALTI.
  // `surAvance(source, octets, total)` : au départ de chaque demande, puis à chaque morceau reçu.
  function relief(boite, signal, source, complet, surAvance) {
    const zone = zoneAutour(boite);
    if (!zone) return Promise.reject(_err("reponse", "rectangle"));
    const m = _metres(zone), pas = Math.sqrt(m.l * m.h / RELIEF_PIXELS), l = Math.round(m.l / pas), h = Math.round(m.h / pas);
    return _auMieux(source, async function (src) {
      const total = l * h * 4, avancer = function (n) { if (surAvance) surAvance(src, n, total); };
      avancer(0);
      const corps = await _aSonTour(_imageIgn(zone, RELIEFS[src].grille, "image/x-bil;bits=32", l, h), DELAI_MS, signal, avancer);
      if (corps.byteLength !== total) throw _err("reponse", "relief de " + corps.byteLength + " octets");
      return { source: src, emprise: zone.emprise, l: l, h: h, z: new Float32Array(corps) };
    }, complet);
  }
  // Photo aérienne → { emprise, l, h, blob } ; `surAvance(octets, total | 0 : inconnu)`.
  async function photo(boite, signal, surAvance) {
    const zone = zoneAutour(boite);
    if (!zone) throw _err("reponse", "rectangle");
    const m = _metres(zone), k = PHOTO_COTE / Math.max(m.l, m.h), l = Math.round(m.l * k), h = Math.round(m.h * k);
    const corps = await _aSonTour(_imageIgn(zone, COUCHE_PHOTO, "image/jpeg", l, h), DELAI_MS, signal, surAvance), o = new Uint8Array(corps);
    if (o[0] !== 0xFF || o[1] !== 0xD8) throw _err("reponse", "photo");
    return { emprise: zone.emprise, l: l, h: h, blob: new Blob([corps], { type: "image/jpeg" }) };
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

  // ── Couches géologiques des forages (coupe du terrain) ──────────
  // 🩸 ~11 Ko par forage, sans compression et sans filtre possible, qu'il ait des couches ou non : on demande le couloir de la
  // ligne, par rectangles, et le total est borné.
  const PAGE_COUCHES = 250, FORAGES_MAX = 2000, BUDGET_MS = 45000, EN_PARALLELE = 3;
  const PAS_COULOIR = 0.005, MARGE_COULOIR_M = 400;     // au-delà, un forage ne rend plus le fond plus juste (étude)
  const TEXTE_MAX = 400;
  // Rectangles à demander pour la ligne a → b. Accueil : des tranches le long de la ligne, MARGE_COULOIR_M de chaque côté,
  // bords calés sur une grille (~500 m ; ~1 km au-delà de 4 km).
  // 🔒 Plan (`surPlan`) : zoneAutour appliquée à la ligne, découpée sur sa grille de 2 km : ni plus fine ni mieux placée que la
  // zone des forages. Toujours dans le même ordre : commencer par le rectangle le plus proche dirait où est la ligne.
  function couloir(a, b, surPlan) {
    const sud = Math.min(a.lat, b.lat), nord = Math.max(a.lat, b.lat), ouest = Math.min(a.lon, b.lon), est = Math.max(a.lon, b.lon);
    const mil = function (v) { return Math.round(v * 1000) / 1000; }, l = [];
    if (surPlan) {
      const z = zoneAutour({ sud: sud, nord: nord, ouest: ouest, est: est });
      if (!z) return l;
      for (let y = z.emprise.sud; y < z.emprise.nord - 1e-9; y = mil(y + PAS_PLAN)) {
        for (let x = z.emprise.ouest; x < z.emprise.est - 1e-9; x = mil(x + PAS_PLAN)) l.push({ sud: y, ouest: x, nord: mil(y + PAS_PLAN), est: mil(x + PAS_PLAN) });
      }
      return l;
    }
    const kLat = 111195, kLon = kLat * Math.cos((sud + nord) / 2 * Math.PI / 180), mLat = MARGE_COULOIR_M / kLat, mLon = MARGE_COULOIR_M / kLon;
    const pas = distanceM(a, b) > 4000 ? 2 * PAS_COULOIR : PAS_COULOIR;
    const bas = function (v) { return mil(Math.floor(v / pas + 1e-9) * pas); }, haut = function (v) { return mil(Math.ceil(v / pas - 1e-9) * pas); };
    const enLon = (est - ouest) * kLon >= (nord - sud) * kLat;       // tranches en travers de l'axe où la ligne avance
    // Ce que la ligne balaie sur l'autre axe quand elle avance de u0 à u1, marge comprise (plus large si elle est en biais).
    const balayer = function (u0, u1) {
      const A = enLon ? [a.lon, a.lat] : [a.lat, a.lon], B = enLon ? [b.lon, b.lat] : [b.lat, b.lon], du = B[0] - A[0];
      const v = function (u) { const t = du ? Math.max(0, Math.min(1, (u - A[0]) / du)) : 0; return A[1] + t * (B[1] - A[1]); };
      const pente = Math.abs((enLon ? (B[1] - A[1]) * kLat / (du * kLon || 1) : (B[1] - A[1]) * kLon / (du * kLat || 1)));
      const m = (enLon ? mLat : mLon) * Math.hypot(1, pente);
      return [bas(Math.min(v(u0), v(u1)) - m), haut(Math.max(v(u0), v(u1)) + m)];
    };
    const fin = enLon ? haut(est + mLon) : haut(nord + mLat);
    for (let u = enLon ? bas(ouest - mLon) : bas(sud - mLat); u < fin - 1e-9; u = mil(u + pas)) {
      const v = balayer(u, u + pas);
      l.push(enLon ? { sud: v[0], ouest: u, nord: v[1], est: mil(u + pas) } : { sud: u, ouest: v[0], nord: mil(u + pas), est: v[1] });
    }
    return l;
  }
  // Rectangle de la grille des plans qui contient ce point (calage sur un forage) : il est situé à ~2 km près, pas mieux.
  function carreau(p) {
    const y = Math.floor(p.lat / PAS_PLAN), x = Math.floor(p.lon / PAS_PLAN), mil = function (v) { return Math.round(v * PAS_PLAN * 1000) / 1000; };
    return [{ sud: mil(y), ouest: mil(x), nord: mil(y + 1), est: mil(x + 1) }];
  }
  // Forage reçu → { c, id, nom, lat, lon, sol, prof, passes: [{ a, b, code, texte }]… } : un objet de fiche ordinaire, plus ses passes
  // (m sous le sol, de haut en bas, sans recouvrement). Une passe vient en deux lignes, texte et formation, réunies par ses cotes ;
  // deux formations pour les mêmes cotes : aucune n'est retenue.
  function convertirCouches(f) {
    const g = f && f.geometry, c = g && g.type === "Point" ? g.coordinates : null, p = (f && f.properties) || {};
    const id = _texte(f && f.id);
    if (!id || !c || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) return null;
    const q = function (o) { return o && o.Quantity && Number.isFinite(o.Quantity.value) ? o.Quantity.value : null; };
    const par = new Map();
    (Array.isArray(p.logElement) ? p.logElement : []).forEach(function (e) {
      const x = (e && e.properties) || {}, a = q(x.mappedIntervalBegin), b = q(x.mappedIntervalEnd);
      if (a === null || b === null || a < 0 || b <= a) return;
      const cle = a + "|" + b, o = par.get(cle) || { a: a, b: b, code: null, texte: "" };
      const code = (/_GLU0*([A-Z]{4})$/.exec(_texte(x.collectionIdentifier && x.collectionIdentifier.value)) || [])[1];
      if (code) o.code = o.code === null || o.code === code ? code : "";
      if (!o.texte) o.texte = _texte(x.description).slice(0, TEXTE_MAX);
      par.set(cle, o);
    });
    const passes = [];
    Array.from(par.values()).sort(function (x, y) { return x.a - y.a || x.b - y.b; }).forEach(function (x) {
      const der = passes[passes.length - 1], a = der ? Math.max(x.a, der.b) : x.a;
      if (x.b - a > 0.005) passes.push({ a: a, b: x.b, code: x.code || "", texte: x.texte });
    });
    const d = ((p.indexData || {}).BoreholeDetails || {}), pos = (p.referenceLocation || {}).properties || {};
    return { c: "forages", id: id, nom: id, lat: c[1], lon: c[0], nature: "", prof: q(d.boreholeLength), sol: _altitudeSol(pos.elevation), eau: null, dateEau: "",
      date: _date((d.dateOfDrilling || {}).endPosition), precision: "", coupe: passes.length ? "validee" : "", passes: passes };
  }
  // Mémoire de la page : rectangle déjà reçu en entier → ses forages. Vidée avec oublierCouches.
  let _recues = new Map();
  const _cleRect = function (e) { return [e.ouest, e.sud, e.est, e.nord].map(function (v) { return v.toFixed(3); }).join(","); };
  function oublierCouches() { _recues = new Map(); }
  function couchesConnues(rects) { return rects.every(function (e) { return _recues.has(_cleRect(e)); }); }
  // rects → { date, forages (avec ou sans couches), tronque, erreur }. Une panne en route garde ce qui est arrivé et se dit ; un
  // abandon, une case décochée rejettent. `surAvance(n, part)` : forages reçus jusqu'ici, part des rectangles déjà lue (0 à 1).
  async function couches(rects, signal, surAvance) {
    _porte();
    const vus = new Map(), debut = Date.now();
    let erreur = null, tronque = false, recus = 0, date = "";
    const file = [], parts = new Map();     // rectangle → part lue
    const avancer = function () {
      let t = 0;
      rects.forEach(function (e) { t += parts.has(e) ? parts.get(e) : 1; });
      if (surAvance) surAvance(vus.size, rects.length ? t / rects.length : 1);
    };
    rects.forEach(function (e) {
      const m = _recues.get(_cleRect(e));
      if (!m) parts.set(e, 0);
      if (m) { m.l.forEach(function (o) { vus.set(o.id, o); }); date = date && date < m.date ? date : m.date; } else file.push({ e: e, i: 0, l: [] });
    });
    const page = async function (x) {
      const j = _json(await _requete(URL_COUCHES + "?f=application/geo%2Bjson&limit=" + PAGE_COUCHES + (x.i ? "&startIndex=" + x.i : "") + "&bbox=" + _cleRect(x.e), signal));
      if (!Array.isArray(j.features)) throw _err("reponse", "features absent");
      j.features.forEach(function (f) { const o = convertirCouches(f); if (o) { x.l.push(o); vus.set(o.id, o); } });
      recus += j.features.length;
      x.i += PAGE_COUCHES;
      if (j.features.length >= PAGE_COUCHES && !(Number.isFinite(j.numberMatched) && j.numberMatched <= x.i)) {
        file.push(x);
        if (j.numberMatched > 0) parts.set(x.e, x.i / j.numberMatched);
      } else {
        _recues.set(_cleRect(x.e), { l: x.l, date: new Date().toISOString() });
        parts.set(x.e, 1);
      }
      avancer();
    };
    const ouvrier = async function () {
      while (file.length && !erreur) {
        if (recus >= FORAGES_MAX || Date.now() - debut > BUDGET_MS) { tronque = true; return; }
        try { await page(file.shift()); } catch (x) {
          if (x.code === "annule") throw x;
          erreur = erreur || x.code || "reponse";
          console.warn("[SousSol] couches :", x.message);
        }
      }
    };
    await Promise.all(Array.from({ length: EN_PARALLELE }, ouvrier));
    if (signal && signal.aborted) throw _err("annule");
    _porte();
    return { date: date || new Date().toISOString(), forages: Array.from(vus.values()), tronque: tronque, erreur: erreur };
  }
  // Passes déjà reçues de ce forage ([] si le BRGM n'en a pas), null si elles n'ont pas été demandées.
  function passesDe(o) {
    let vu = null;
    _recues.forEach(function (m, cle) {
      const f = m.l.find(function (x) { return x.id === o.id; }), e = cle.split(",").map(Number);
      if (f) vu = f.passes;
      else if (!vu && o.lon >= e[0] && o.lat >= e[1] && o.lon <= e[2] && o.lat <= e[3]) vu = [];
    });
    return vu;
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
    relief: relief,
    photo: photo,
    altiRecue: _altiRecue,
    couloir: couloir,
    carreau: carreau,
    couches: couches,
    couchesConnues: couchesConnues,
    passesDe: passesDe,
    oublierCouches: oublierCouches,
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
