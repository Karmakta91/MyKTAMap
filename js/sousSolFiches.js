/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolFiches.js — ce que les deux interfaces de l'outil « Sous-sol » ont en commun : avertissement,
//   fiches des points, regroupement, repères, puces des calques, messages de panne, crédit.
// Expose window.KtaSousSolFiches, lu par sousSolCarte.js (carte de l'accueil) et sousSolPlan.js (carte du plan).
// Une `vue` = { map, versCarte(o) → position Leaflet, res, surAltitude(), decimales?, noteAltitude?, niveaux?(o) → textes,
//   calage?(o) → { textes, boutons: [{ geste, ico, texte }], agir(geste) } | null (sousSolCalage.js), marges?(), droite?(), cote?, prendre?(o) → pris (coupe ouverte : sousSolCoupe.js) } : la
//   carte où la fiche s'ouvre, le résultat affiché, la place qu'elle y a (px), et ce qui part pour une altitude.
//   🔒 `niveaux` et `calage` parlent du plan : montrés à l'écran, jamais dans le texte copié.
// Aucune requête ici : tout passe par window.KtaSousSol (sousSolDonnees.js), sa porte.
// 🔒 Tout texte venu du réseau passe par ktaEsc avant d'entrer dans le HTML.
// 🩸 La fiche est une popup de la CARTE, pas du marqueur : l'autoPan déplace la vue, qui retire et repose les
//   marqueurs ; liée au marqueur, elle se fermerait en s'ouvrant.
// Doc : docs/architecture/vue-osm.md (Outil Sous-sol).

(function () {
  "use strict";

  const S = window.KtaSousSol;
  if (!S) return;

  const LISTE_MAX = 40;         // lignes de la fiche d'un groupe
  const ICONES = { forages: "circle-dot", carrieres: "pickaxe", mouvements: "triangle-alert", cavites: "m-sous-sol" };

  const esc = function (s) { return window.ktaEsc(s); };
  function _t(cle, p) { return window.I18n && window.I18n.t ? window.I18n.t(cle, p) : cle; }
  function _ico(n) { return window.ktaIcone(n); }
  function _locale() { return window.ktaLocale ? window.ktaLocale() : "fr-FR"; }
  // Un formateur par langue : toLocaleString en refait un à chaque appel, et chaque repère porte un nombre.
  let _fmt = null, _fmtLangue = "";
  function _nb(n) {
    const l = _locale();
    if (l !== _fmtLangue) { _fmt = new Intl.NumberFormat(l); _fmtLangue = l; }
    return _fmt.format(Number(n));
  }
  function _poids(o) {
    return o < 1048576 ? _t("soussol.poids.ko", { n: _nb(Math.max(1, Math.round(o / 1024))) })
      : _t("soussol.poids.mo", { n: _nb(Math.round(o / 104857.6) / 10) });
  }
  function _jour(iso, heure) {
    if (/^\d{4}$/.test(iso)) return iso;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString(_locale()) + (heure ? " " + d.toLocaleTimeString(_locale(), { hour: "2-digit", minute: "2-digit" }) : "");
  }
  function _toast(msg, type) { if (window.OOMGuard && window.OOMGuard.showToast) window.OOMGuard.showToast(msg, type || "info"); }
  function _texteErreur(code) {
    return _t("soussol.err." + code, S.DOMAINES);
  }

  // ── Avertissement ──────────
  // res : résultat affiché ou null ; garde : c'est une zone gardée ; plus : points propres à l'interface (textes).
  function ouvrirAvertissement(res, garde, plus) {
    const points = ["indicatif", "position", "absence", "decision", "acces", "doublon"].map(function (k) {
      return _t("soussol.avert." + k);
    }).concat(plus || []).map(function (txt) { return "<li>" + esc(txt) + "</li>"; }).join("");
    const note = garde && res ? '<p class="kta-soussol-note">' + esc(_t("soussol.avert.garde", { date: _jour(res.date, true) })) + "</p>" : "";
    // La licence demande de citer la source et la date des données : elle est ici aussi, pas seulement au pied de la carte.
    const source = '<p class="kta-soussol-source">' + esc(_t(res ? "soussol.avert.sourceDate" : "soussol.avert.source",
      res ? { date: _jour(res.date, true) } : {})) + " (" + window.KtaFondsCarte.LIEN_LICENCE_OUVERTE + ")</p>";
    window.ktaFenetre({ id: "kta-sous-sol-avert", titre: _t("soussol.avert.titre"), icone: "triangle-alert", largeur: 460,
      zIndex: "sous-modale", fondFerme: true, corps: '<ul class="kta-soussol-avert-liste">' + points + "</ul>" + note + source });
  }

  // ── Fiches ──────────
  function _ligne(cle, valeur) {
    return valeur ? '<div class="kta-popup-desc"><span class="kta-tx-muted">' + esc(_t("soussol.fiche." + cle)) + "</span> " +
      esc(valeur) + "</div>" : "";
  }
  function _metres(v) { return v === null || v === undefined ? "" : window.formatDistance(v, v % 1 ? 1 : 0); }
  // Altitude : jamais en kilomètres, donc pas formatDistance.
  function _alti(v) { return v === null || v === undefined ? "" : _nb(Math.round(v * 10) / 10) + " m"; }
  // Libellé d'un code du BRGM s'il est au dictionnaire, sinon le texte reçu (échappé par l'appelant).
  function _valeur(famille, v) {
    const cle = "soussol." + famille + "." + String(v).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]+/g, "-");
    return window.I18n && window.I18n.has && window.I18n.has(cle) ? _t(cle) : String(v);
  }
  function nomDe(o) {
    return o.nom || (o.c === "mouvements" && o.type ? _t("soussol.mvt." + o.type) : "") || _t("soussol.sansNom");
  }
  // Lignes d'un objet, pour la fiche et pour le texte à copier : [[clé du libellé, valeur]], sans les vides.
  function _lignes(o) {
    let l = [];
    if (o.c === "forages") {
      l = [["nature", o.nature && _valeur("nature", o.nature)], ["profondeur", o.prof > 0 ? _metres(o.prof) : ""], ["sol", _alti(o.sol)],
        ["eau", o.eau === null ? "" : _metres(o.eau) + (o.dateEau ? " (" + _jour(o.dateEau) + ")" : "")],
        ["date", o.date && _jour(o.date)], ["coupe", o.coupe ? _t("soussol.coupe." + o.coupe) : ""],
        // Texte brut du BRGM (« Précis: 20 m, … ») : seul l'espacement des deux-points suit la langue.
        ["precision", o.precision.replace(/([a-zà-ÿ])\s*:\s+/gi, function (x, c) { return c + _t("soussol.deuxPoints"); })]];
    } else if (o.c === "mouvements") {
      l = [["nature", o.type ? _t("soussol.mvt." + o.type) : ""], ["date", o.date && _jour(o.date)], ["note", o.note]];
    } else if (o.c === "cavites") {
      l = [["nature", o.type && _valeur("cavite", o.type)], ["reperage", o.reperage], ["dateFiche", o.date && _jour(o.date)]];
    }
    return l.filter(function (x) { return x[1]; });
  }
  function _blocNiveaux(textes) {
    return textes.length ? '<div class="kta-soussol-niveaux">' + textes.map(function (txt, i) {
      return '<div class="kta-popup-desc' + (i ? " kta-tx-muted" : "") + '">' + esc(txt) + "</div>";
    }).join("") + "</div>" : "";
  }
  function _corpsFiche(vue, o, calage) {
    return '<div class="kta-popup-desc kta-tx-muted">' + _ico(ICONES[o.c]) + " " + esc(_t("soussol.un." + o.c)) +
      (o.id ? " · " + esc(o.id) : "") + "</div>" + _lignes(o).map(function (x) { return _ligne(x[0], x[1]); }).join("") +
      (o.doublon ? '<div class="kta-popup-desc">' + esc(_t("soussol.fiche.doublon", { ref: o.doublon })) + "</div>" : "") +
      _blocNiveaux(vue.niveaux ? vue.niveaux(o) : []) + _blocNiveaux(calage ? calage.textes : []);
  }
  // Fiche en texte, à copier (décision produit : pas de bouton Partager, nulle part dans l'app) : la donnée publique, sa position, sa source, sa licence et sa date.
  function texteFiche(o, res) {
    return [nomDe(o), _t("soussol.un." + o.c) + (o.id ? " · " + o.id : "")].concat(_lignes(o).map(function (x) {
      return _t("soussol.fiche." + x[0]) + " " + x[1];
    }), _t("soussol.fiche.position", { gps: window.formatGpsCoords(Number(o.lat.toFixed(5)), Number(o.lon.toFixed(5))) }),
    _t("soussol.fiche.source", { date: _jour(res.date), url: urlLicence() }), _t("soussol.avert.ligne")).join("\n");
  }
  function urlLicence() { return (/href="([^"]+)"/.exec(window.KtaFondsCarte.LIEN_LICENCE_OUVERTE) || [])[1] || ""; }
  // Séparateur décimal de la langue affichée.
  function virgule() { return (1.5).toLocaleString(_locale()).charAt(1); }
  function _boutonsTexte() {
    return '<button class="kta-popup-btn" type="button" data-soussol-copier="1">' + _ico("copy") + " " + esc(_t("soussol.fiche.copier")) + "</button>";
  }
  function _brancherTexte(vue, p, o) {
    const el = p.getElement && p.getElement();
    const sur = function (sel, geste) {
      const b = el && el.querySelector(sel);
      if (b) b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); if (vue.res) geste(texteFiche(o, vue.res)); });
    };
    sur("[data-soussol-copier]", function (txt) {
      window.ktaCopierTexte(txt).then(function (ok) { _toast(_t(ok ? "soussol.fiche.copiee" : "soussol.fiche.copieRefusee"), ok ? "success" : "warn"); });
    });
  }
  const OPTS_POPUP = { closeButton: true, autoClose: true, autoPan: true, minWidth: 200, maxWidth: 270, className: "kta-osm-popup" };
  function popup(vue, o, html, fiche) {
    const bas = vue.marges ? vue.marges() : 20, cote = vue.cote || 20;
    // Fiche d'un objet : fenêtre au téléphone, comme celle d'un POI (fichePleinEcran.js). Le sol reste une bulle.
    const opts = Object.assign({ autoPanPaddingTopLeft: L.point(cote, 60), autoPanPaddingBottomRight: L.point(cote + (vue.droite ? vue.droite() : 0), bas) },
      OPTS_POPUP, fiche ? { ktaFiche: true, ktaBorneFenetre: true } : null);
    const p = L.popup(opts).setLatLng(vue.versCarte(o)).setContent(html);
    p.openOn(vue.map);
    return p;
  }
  // Bouton « Altitude du sol », grisé avec sa raison si rien ne peut partir ; dessous, ce que l'envoi révèle (vue.noteAltitude).
  function boutonAltitude(vue) {
    const bloque = S.raison(), note = bloque ? _texteErreur(bloque) : vue.noteAltitude;
    return '<div class="kta-soussol-alti"><button class="kta-popup-btn" type="button" data-soussol-alti="1" title="' +
      esc(_t("soussol.alti.titre", { ign: S.DOMAINES.ign })) + '"' + (bloque ? " disabled" : "") + ">" + _ico("m-sous-sol") + " " +
      esc(_t("soussol.alti.btn")) + "</button>" +
      (note ? '<div class="kta-popup-desc kta-tx-muted kta-soussol-alti-note">' + esc(note) + "</div>" : "") + "</div>";
  }
  // L'altitude ne part au réseau que si on touche ce bouton ; la réponse prend sa place.
  function brancherAltitude(vue, p, lat, lon) {
    const el = p.getElement && p.getElement();
    const b = el && el.querySelector("[data-soussol-alti]");
    if (!b) return;
    b.addEventListener("click", function (e) {
      e.preventDefault(); e.stopPropagation();
      b.disabled = true;
      b.innerHTML = _ico("loader-circle") + " " + esc(_t("soussol.alti.attente"));
      S.altitude(lat, lon, undefined, vue.decimales).then(function (r) {
        vue.surAltitude();
        b.parentNode.innerHTML = _ligne("sol", r.z === null ? _t("soussol.alti.aucune") : _t("soussol.alti.valeur", { z: _alti(r.z), relief: _t("coupeterrain.relief." + r.source) }));
      }, function (x) { b.disabled = false; b.textContent = _texteErreur(x.code || "reseau"); });
    });
  }
  // Altitude donnée par le BRGM : sa ligne suffit, pas de bouton. Ouvrir une fiche n'envoie jamais rien.
  function ouvrirFiche(vue, o) {
    const connue = o.sol !== null && o.sol !== undefined, calage = vue.calage ? vue.calage(o) : null;
    const p = popup(vue, o, '<div class="kta-popup-point"><b>' + esc(nomDe(o)) + '</b><div data-kta-fiche-corps="1">' +
      _corpsFiche(vue, o, calage) + '</div><div class="kta-popup-actions kta-soussol-gestes">' + (connue ? "" : boutonAltitude(vue)) +
      (calage ? calage.boutons : []).map(function (b) {
        return '<button class="kta-popup-btn" type="button" data-soussol-calage="' + b.geste + '">' + _ico(b.ico) + " " + esc(b.texte) + "</button>";
      }).join("") + _boutonsTexte() + "</div></div>", true);
    const el = calage && p.getElement && p.getElement();
    if (el) el.querySelectorAll("[data-soussol-calage]").forEach(function (b) {
      b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); calage.agir(b.getAttribute("data-soussol-calage")); });
    });
    brancherAltitude(vue, p, o.lat, o.lon);
    _brancherTexte(vue, p, o);
  }
  function ouvrirListe(vue, g) {
    const l = g.objets.slice(0, LISTE_MAX);
    const p = popup(vue, g, '<div class="kta-popup-point"><b>' + esc(_t("soussol.groupe.titre", { n: _nb(g.objets.length) })) +
      '</b><div data-kta-fiche-corps="1">' + l.map(function (o, i) {
        return '<button type="button" class="kta-soussol-ligne" data-i="' + i + '"><i class="kta-soussol-forme" data-c="' + o.c + '"></i><span>' +
          esc(nomDe(o)) + '<small class="kta-tx-muted">' + esc(_t("soussol.un." + o.c)) + "</small></span></button>";
      }).join("") + (g.objets.length > LISTE_MAX ? '<div class="kta-popup-desc kta-tx-muted">' +
        esc(_t("soussol.groupe.reste", { n: _nb(g.objets.length - LISTE_MAX) })) + "</div>" : "") + "</div></div>", true);
    const el = p.getElement && p.getElement();
    if (el) el.querySelectorAll(".kta-soussol-ligne").forEach(function (b) {
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        const o = l[Number(b.getAttribute("data-i"))];
        if (vue.prendre && vue.prendre(o)) vue.map.closePopup(); else ouvrirFiche(vue, o);
      });
    });
  }

  // ── Marqueurs ──────────
  // Regroupement glouton au pixel des objets cochés : `px(o)` → { x, y } au zoom courant, `r` : rayon de groupe (px). Un groupe
  // marqué `dessus` (sousSolCoupe.js) passe devant les autres ; touché, il ne déplace pas la carte (Leaflet le ferait, de travers sur une
  // vue tournée).
  function grouper(objets, coches, px, r) {
    const cases = new Map(), liste = [];
    objets.forEach(function (o) {
      if (!coches[o.c]) return;
      const p = px(o), cx = Math.floor(p.x / r), cy = Math.floor(p.y / r);
      let g = null;
      for (let i = -1; i <= 1 && !g; i++) for (let j = -1; j <= 1 && !g; j++) {
        const l = cases.get((cx + i) + ":" + (cy + j));
        if (l) g = l.find(function (x) { return Math.hypot(x.px - p.x, x.py - p.y) < r; }) || null;
      }
      if (g) { g.objets.push(o); return; }
      g = { cle: o.c + o.id + "@" + p.x.toFixed(1) + "," + p.y.toFixed(1), px: p.x, py: p.y, lat: o.lat, lon: o.lon, objets: [o] };
      liste.push(g);
      const k = cx + ":" + cy;
      if (cases.has(k)) cases.get(k).push(g); else cases.set(k, [g]);
    });
    return liste;
  }
  // Pastille d'un groupe : anneau partagé selon les calques présents (la couleur ne porte pas seule l'information, la
  // fiche liste les noms), disque et ombre, en UNE image gardée. 🩸 Dégradé conique et ombre CSS sont repeints à chaque
  // image : plusieurs centaines de pastilles doublaient le temps d'un glissé sur WebKit (check-sous-sol.js le refuse).
  const PARTS = 12, MARGE_OMBRE = 6;
  const _pastilles = new Map();
  let _teintes = null;          // relues à chaque passe (poser) : elles suivent le thème
  function _lireTeintes() {   // un seul style lu par passe, pas un par repère
    const s = getComputedStyle(document.body), lire = function (v) { return s.getPropertyValue(v).trim(); };
    _teintes = { fond: lire("--kta-surface"), ombre: lire("--kta-ombre") };
    S.COUCHES.forEach(function (c) { _teintes[c.id] = lire("--kta-soussol-" + c.id); });
  }
  function _pastille(g, t) {
    const n = {};
    g.objets.forEach(function (o) { n[o.c] = (n[o.c] || 0) + 1; });
    const la = S.COUCHES.filter(function (c) { return n[c.id]; }).map(function (c) {
      return { id: c.id, parts: Math.max(1, Math.round(n[c.id] / g.objets.length * PARTS)) };
    });
    const total = la.reduce(function (s, x) { return s + x.parts; }, 0), dpr = Math.min(3, window.devicePixelRatio || 1);
    const cle = t + "|" + dpr + "|" + _teintes.fond + "|" + la.map(function (x) { return x.id + x.parts; }).join();
    if (_pastilles.has(cle)) return _pastilles.get(cle);
    const cv = document.createElement("canvas"), cote = t + 2 * MARGE_OMBRE, m = cote / 2;
    cv.width = cv.height = Math.round(cote * dpr);
    const x = cv.getContext("2d");
    x.scale(cv.width / cote, cv.width / cote);
    const disque = function (r, teinte) { x.beginPath(); x.arc(m, m, r, 0, 2 * Math.PI); x.fillStyle = teinte; x.fill(); };
    x.shadowColor = _teintes.ombre; x.shadowBlur = 4 * dpr; x.shadowOffsetY = dpr;
    disque(t / 2, _teintes[la[0].id]);
    x.shadowColor = "transparent";
    let a = -Math.PI / 2;
    if (la.length > 1) la.forEach(function (p) {
      const b = a + p.parts / total * 2 * Math.PI;
      x.beginPath(); x.moveTo(m, m); x.arc(m, m, t / 2, a, b); x.closePath(); x.fillStyle = _teintes[p.id]; x.fill();
      a = b;
    });
    disque(t / 2 - 4, _teintes.fond);
    const url = cv.toDataURL();
    _pastilles.set(cle, url);
    return url;
  }
  function _iconeGroupe(g) {
    if (g.objets.length === 1) {
      return L.divIcon({ className: "kta-soussol-pt", iconSize: [28, 28], html: '<i class="kta-soussol-forme" data-c="' + g.objets[0].c + '"></i>' });
    }
    const t = g.objets.length < 10 ? 32 : g.objets.length < 100 ? 38 : 46;
    return L.divIcon({ className: "kta-soussol-pt", iconSize: [t, t],
      html: '<span class="kta-soussol-groupe" style="background-image:url(' + _pastille(g, t) + ')"><b>' + _nb(g.objets.length) + "</b></span>" });
  }
  // `pane` : pane Leaflet de la carte du plan.
  function _marqueur(vue, g, pane) {
    const nom = g.objets.length === 1 ? nomDe(g.objets[0]) : _t("soussol.groupe.titre", { n: _nb(g.objets.length) });
    return L.marker(vue.versCarte(g), Object.assign({ icon: _iconeGroupe(g), title: nom, alt: nom, zIndexOffset: g.dessus ? 1000 : 0, autoPanOnFocus: !g.dessus }, pane ? { pane: pane } : null));
  }

  // Repères d'une carte : ceux que `visible(g)` retient, posés par lots de LOT_POSE, un par image (un grand écran en
  // montre plusieurs centaines : posés d'un coup, ils figeaient l'écran à chaque zoom). `toucher(g)` : au toucher.
  // → { maj(groupes, neuf), vider(), n() } ; `neuf` : autre regroupement, les repères posés partent.
  const LOT_POSE = 100;
  function poseur(vue, calque, visible, toucher, pane) {
    let poses = new Map(), attente = [], image = 0;
    const lot = function () {
      image = 0;
      attente.splice(0, LOT_POSE).forEach(function (g) {
        const m = _marqueur(vue, g, pane);
        m.on("click", function () { toucher(g); });
        m.addTo(calque);
        poses.set(g.cle, m);
      });
      if (attente.length) image = requestAnimationFrame(lot);
    };
    const arreter = function () { cancelAnimationFrame(image); image = 0; attente = []; };
    return {
      maj: function (groupes, neuf) {
        arreter();
        if (neuf) { calque.clearLayers(); poses = new Map(); }
        const garder = new Set();
        groupes.forEach(function (g) {
          if (!visible(g)) return;
          garder.add(g.cle);
          if (!poses.has(g.cle)) attente.push(g);
        });
        poses.forEach(function (m, cle) { if (!garder.has(cle)) { calque.removeLayer(m); poses.delete(cle); } });
        if (attente.length) { _lireTeintes(); lot(); }
      },
      vider: function () { arreter(); calque.clearLayers(); poses = new Map(); },
      n: function () { return poses.size + attente.length; }
    };
  }

  // ── Bande de résultats ──────────
  // Puces des calques, ou de ceux d'`ids`. etatDe(id) → { n, tronque, erreur }, ou rien tant que la couche n'a pas répondu.
  function puces(coches, etatDe, ids) {
    return S.COUCHES.filter(function (c) { return !ids || ids.indexOf(c.id) >= 0; }).map(function (c) {
      const e = etatDe(c.id);
      const compte = !e ? _ico("loader-circle") : e.erreur && !e.n ? _ico("circle-x") : _nb(e.n) + (e.tronque || e.erreur ? "+" : "");
      return '<button type="button" class="kta-soussol-puce" data-c="' + c.id + '" aria-pressed="' + coches[c.id] + '" title="' +
        esc(_t("soussol.couche." + c.id)) + '"><i class="kta-soussol-forme" data-c="' + c.id + '"></i><span class="kta-soussol-long">' +
        esc(_t("soussol.couche." + c.id)) + '</span><span class="kta-soussol-court" aria-hidden="true">' + esc(_t("soussol.court." + c.id)) +
        "</span><b" + (e ? "" : ' class="kta-soussol-tourne"') + ">" + compte + "</b></button>";
    }).join("");
  }
  function ligneMessage(txt, classe) { return '<div class="' + (classe || "kta-tx-warn") + '">' + esc(txt) + "</div>"; }
  // Attente d'une demande : une barre et ses étapes. etapes = [{ texte, etat: "fait" | "cours" | "attend" | "panne", note }].
  // ⚠️ `part` (0 à 1) = ce qui est vraiment arrivé, jamais un temps deviné ; le reflet qui passe dit que la demande vit.
  const ICO_ETAPE = { fait: "circle-check", cours: "loader-circle", attend: "circle-dashed", panne: "circle-x" };
  function _pct(part) { return Math.round(Math.max(0, Math.min(1, part)) * 100); }
  function progression(titre, part, etapes) {
    const p = _pct(part);
    return '<div class="kta-soussol-attente"><div class="kta-soussol-barre" role="progressbar" aria-label="' + esc(titre) +
      '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + p + '"><i style="width:' + p + '%"></i></div><ul>' +
      etapes.map(function (x) {
        return '<li data-etat="' + x.etat + '"><span class="' + (x.etat === "cours" ? "kta-soussol-tourne" : "") + '">' + _ico(ICO_ETAPE[x.etat]) +
          "</span><span>" + esc(x.texte) + "</span><b>" + esc(x.note || "") + "</b></li>";
      }).join("") + "</ul></div>";
  }
  // La même, mise à jour sur place : la barre glisse, la roue ne repart pas de zéro.
  function avancer(racine, part, etapes) {
    const boite = racine && racine.querySelector(".kta-soussol-attente");
    if (!boite) return;
    const barre = boite.querySelector(".kta-soussol-barre"), p = _pct(part);
    barre.setAttribute("aria-valuenow", p);
    barre.firstElementChild.style.width = p + "%";
    boite.querySelectorAll("li").forEach(function (li, i) {
      const x = etapes[i];
      if (!x) return;
      if (li.getAttribute("data-etat") !== x.etat) {
        li.setAttribute("data-etat", x.etat);
        li.children[0].className = x.etat === "cours" ? "kta-soussol-tourne" : "";
        li.children[0].innerHTML = _ico(ICO_ETAPE[x.etat]);
      }
      li.children[2].textContent = x.note || "";
    });
  }
  // Recherche d'une zone : un calque reçu (ou en panne) = un pas. faites = { id: etat }.
  function attenteRecherche(faites) {
    const n = Object.keys(faites).length, total = S.COUCHES.length, titre = _t("soussol.etat.attente");
    return progression(titre, n / total, [{ texte: titre, etat: "cours", note: _t("soussol.etat.avance", { n: n, total: total }) }]);
  }
  // Couches en panne (une ligne si toutes le sont pour la même raison), puis cavités non publiées. → textes.
  function pannes(res) {
    const l = [], enPanne = S.COUCHES.filter(function (c) { return res.couches[c.id] && res.couches[c.id].erreur; });
    const codes = enPanne.map(function (c) { return res.couches[c.id].erreur; });
    if (enPanne.length === S.COUCHES.length && codes.every(function (c) { return c === codes[0]; })) l.push(_texteErreur(codes[0]));
    else enPanne.forEach(function (c, i) { l.push(_t("soussol.couche." + c.id) + _t("soussol.deuxPoints") + _texteErreur(codes[i])); });
    return l;
  }
  function cavitesMuettes(res) {
    const cav = res.couches.cavites;
    return cav && !cav.erreur && !cav.n && S.cavitesNonPubliees(res.zone)
      ? _t("soussol.etat.cavitesIdf", { deps: S.DEPS_SANS_CAVITES.join(", ") }) : "";
  }
  // Au moins un calque reçu : sans cela, ni date de réception, ni crédit, ni zone à garder.
  function reussie(res) {
    return !!res && S.COUCHES.some(function (c) { const e = res.couches[c.id]; return e && !e.erreur; });
  }
  // Un seul outil à la fois sur la carte : ceux qui s'arment au doigt, ou dont le bandeau flotte par-dessus les fenêtres.
  function desarmerAutres(map) {
    ["OsmMesure", "OsmCoords"].forEach(function (m) { if (window[m]) window[m].desactiver(map); });
    if (map === window.map && window._desactiverTousLesModes) window._desactiverTousLesModes();
  }
  function boutonReplier(replie) {
    return bouton("replier", replie ? "chevron-up" : "chevron-down", replie ? "soussol.plan.deplier" : "soussol.plan.replier");
  }
  function bouton(geste, ico, cle, off) {
    return '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-g="' + geste + '" title="' + esc(_t(cle)) +
      '" aria-label="' + esc(_t(cle)) + '"' + (off ? " disabled" : "") + ">" + _ico(ico) + "</button>";
  }
  // « 27/12 11:57 » (« 27/12 » sans `heure`) ; l'année seulement si ce n'est pas celle en cours.
  function _jourCourt(iso, heure) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const annee = d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" };
    return d.toLocaleDateString(_locale(), Object.assign({ day: "2-digit", month: "2-digit" }, annee)) +
      (heure ? " " + d.toLocaleTimeString(_locale(), { hour: "2-digit", minute: "2-digit" }) : "");
  }
  // « Reçu le 27/12 11:57 », « Gardée le 27/12 » pour une zone gardée : l'âge de ce qui est affiché.
  function dateRecue(res, garde) {
    return garde ? _t("soussol.avert.gardee", { date: _jourCourt(res.date) }) : _t("soussol.etat.recu", { date: _jourCourt(res.date, true) });
  }
  // Sous le titre, toujours. Une ligne courte ; le texte entier est dans la fenêtre qu'elle ouvre et dans son libellé accessible.
  // ⚠️ Une recherche sans aucun point dit la phrase entière dans ses messages (vide), sinon la carte se lit « rien dessous ».
  function ligneAvertissement(res, garde) {
    const entier = (res ? _t(garde ? "soussol.avert.ligneGarde" : "soussol.avert.ligneDate", { date: _jour(res.date, true) }) + " " : "") +
      _t("soussol.avert.ligne");
    return '<button type="button" class="kta-soussol-avert" data-g="avert" aria-label="' + esc(entier + " " + _t("soussol.avert.lire")) + '">' +
      _ico("triangle-alert") + " <span>" + esc(_t("soussol.avert.court") + " · ") + "<u>" + esc(_t("soussol.avert.lire")) + "</u></span></button>";
  }
  // En-tête d'une bande ou de la coupe : titre, avertissement dessous, boutons à droite (HTML déjà sûr).
  function tete(ico, titre, avert, boutons) {
    return '<div class="kta-soussol-tete"><div class="kta-soussol-nom"><span class="kta-soussol-titre">' + _ico(ico) + " <span>" + esc(titre) + "</span></span>" +
      avert + "</div>" + boutons + "</div>";
  }
  // Ce que la recherche a donné : date et messages, les boutons qui la relancent ou la gardent à côté.
  function etatRecherche(res, garde, messages, boutons) {
    return !res && !messages && !boutons ? "" : '<div class="kta-soussol-etat"><div class="kta-soussol-messages" role="status">' + (res ? ligneMessage(dateRecue(res, garde), "kta-soussol-date") : "") +
      messages + "</div>" + boutons + "</div>";
  }
  function vide(cle) { return ligneMessage(_t(cle) + " " + _t("soussol.avert.ligne"), "kta-tx-muted"); }
  // ── Onglets ──────────
  // `l` = [{ id, texte, html, nb? }] ; `nb` : ce que cet onglet a à dire, compté sur son bouton. → HTML (boutons, puis panneaux).
  function onglets(nom, titre, l, ouvert) {
    return '<div class="kta-soussol-onglets" role="tablist" aria-label="' + esc(titre) + '">' + l.map(function (x) {
      return '<button type="button" class="kta-soussol-onglet" role="tab" id="' + nom + "-onglet-" + x.id + '" data-onglet="' + x.id + '" aria-controls="' + nom + "-panneau-" + x.id +
        '" aria-selected="' + (x.id === ouvert) + '" tabindex="' + (x.id === ouvert ? 0 : -1) + '">' + esc(x.texte) +
        (x.nb ? ' <b title="' + esc(_t("soussol.onglet.nb", { n: _nb(x.nb) })) + '">' + _nb(x.nb) + "</b>" : "") + "</button>";
    }).join("") + '</div><div class="kta-soussol-panneaux">' + l.map(function (x) {
      return '<div class="kta-soussol-panneau" role="tabpanel" tabindex="0" id="' + nom + "-panneau-" + x.id + '" data-panneau="' + x.id + '" aria-labelledby="' + nom + "-onglet-" + x.id + '"' +
        (x.id === ouvert ? "" : " hidden") + ">" + x.html + "</div>";
    }).join("") + "</div>";
  }
  // 🩸 Caché, un panneau oublie son défilement : `hauts` = { id: px } le garde d'un onglet à l'autre.
  function ouvrirOnglet(racine, id, hauts) {
    racine.querySelectorAll("[data-onglet]").forEach(function (b) {
      const ici = b.getAttribute("data-onglet") === id;
      b.setAttribute("aria-selected", String(ici));
      b.tabIndex = ici ? 0 : -1;
    });
    racine.querySelectorAll("[data-panneau]").forEach(function (e) {
      const nom = e.getAttribute("data-panneau");
      if (!e.hidden) hauts[nom] = e.scrollTop;
      e.hidden = nom !== id;
      if (!e.hidden) e.scrollTop = hauts[nom] || 0;
    });
  }
  // Toucher, flèches, Début, Fin ; `data-onglet-vers` mène ailleurs depuis un texte. `sur(id)` ouvre l'onglet demandé.
  function brancherOnglets(racine, sur) {
    racine.addEventListener("click", function (e) {
      const b = e.target.closest("[data-onglet], [data-onglet-vers]");
      if (!b) return;
      const vers = b.getAttribute("data-onglet-vers");
      sur(vers || b.getAttribute("data-onglet"));
      if (vers) racine.querySelector('[data-onglet="' + vers + '"]').focus({ preventScroll: true });
    });
    racine.addEventListener("keydown", function (e) {
      const b = e.target.closest("[data-onglet]"), l = b ? Array.from(b.parentNode.children) : [], i = l.indexOf(b), n = l.length;
      const j = !b ? undefined : { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
      if (j === undefined) return;
      e.preventDefault();
      sur(l[j].getAttribute("data-onglet"));
      l[j].focus({ preventScroll: true });
    });
  }
  // Ce qui part, dit en court avant le geste ; « Détail » le donne en entier (domaines, arrondis, poids), un paragraphe par texte.
  // 🔒 La version courte suffit à décider : qui reçoit, quoi, ce qui n'est pas envoyé, le poids s'il est gros.
  function envoi(court, entier) {
    return '<button type="button" class="kta-soussol-envoi" aria-haspopup="dialog" data-soussol-envoi="' + esc([].concat(entier).join("\n")) + '"><span>' +
      esc(court) + " <u>" + esc(_t("soussol.envoi.detail")) + "</u></span></button>";
  }
  // En capture : la bande et la fenêtre qui portent la ligne arrêtent leurs propres clics.
  document.addEventListener("click", function (e) {
    const b = e.target.closest && e.target.closest("[data-soussol-envoi]");
    if (b) window.ktaFenetre({ id: "kta-soussol-envoi", titre: _t("soussol.envoi.titre"), icone: "info", largeur: 460, zIndex: "sous-modale", fondFerme: true,
      corps: b.getAttribute("data-soussol-envoi").split("\n").map(function (x) { return "<p>" + esc(x) + "</p>"; }).join("") });
  }, true);
  // Crédit des données affichées ; `ign` : une ville ou une altitude de l'IGN l'est aussi.
  function creditHtml(ign) {
    return '&copy; <a href="https://www.brgm.fr/" target="_blank" rel="noopener noreferrer">BRGM</a>' +
      (ign ? ' et <a href="https://cartes.gouv.fr/" target="_blank" rel="noopener noreferrer">IGN</a>' : "") +
      " (" + window.KtaFondsCarte.LIEN_LICENCE_OUVERTE + ")";
  }

  window.KtaSousSolFiches = {
    t: _t, ico: _ico, nb: _nb, poids: _poids, jour: _jour, toast: _toast, texteErreur: _texteErreur,
    ouvrirAvertissement: ouvrirAvertissement,
    desarmerAutres: desarmerAutres,
    boutonReplier: boutonReplier,
    nomDe: nomDe,
    texteFiche: texteFiche,
    urlLicence: urlLicence,
    virgule: virgule,
    popup: popup,
    boutonAltitude: boutonAltitude,
    brancherAltitude: brancherAltitude,
    ouvrirFiche: ouvrirFiche,
    ouvrirListe: ouvrirListe,
    grouper: grouper,
    poseur: poseur,
    puces: puces,
    ligneMessage: ligneMessage,
    progression: progression,
    avancer: avancer,
    attenteRecherche: attenteRecherche,
    pannes: pannes,
    cavitesMuettes: cavitesMuettes,
    reussie: reussie,
    bouton: bouton,
    ligneAvertissement: ligneAvertissement,
    dateRecue: dateRecue,
    tete: tete,
    etatRecherche: etatRecherche,
    vide: vide,
    envoi: envoi,
    onglets: onglets,
    ouvrirOnglet: ouvrirOnglet,
    brancherOnglets: brancherOnglets,
    creditHtml: creditHtml
  };
})();
