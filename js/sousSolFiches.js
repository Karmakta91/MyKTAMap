/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolFiches.js — ce que les deux interfaces de l'outil « Sous-sol » ont en commun : avertissement,
//   fiches des points, regroupement, repères, puces des calques, messages de panne, crédit.
// Expose window.KtaSousSolFiches, lu par sousSolCarte.js (carte de l'accueil) et sousSolPlan.js (carte du plan).
// Une `vue` = { map, versCarte(o) → position Leaflet, surAltitude(), decimales?, noteAltitude?, marges?(), cote? } : la
//   carte où la fiche s'ouvre, la place qu'elle y a (px), et ce qui part pour une altitude.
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
  function _nb(n) { return Number(n).toLocaleString(_locale()); }
  function _poids(o) {
    return o < 1048576 ? _t("soussol.poids.ko", { n: _nb(Math.max(1, Math.round(o / 1024))) })
      : _t("soussol.poids.mo", { n: _nb(Math.round(o / 104857.6) / 10) });
  }
  function _jour(iso, heure) {
    if (/^\d{4}$/.test(iso)) return iso;
    const d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleDateString(_locale()) + (heure ? " " + d.toLocaleTimeString(_locale(), { hour: "2-digit", minute: "2-digit" }) : "");
  }
  function _toast(msg, type) { if (window.OOMGuard && window.OOMGuard.showToast) window.OOMGuard.showToast(msg, type || "info"); }
  function _texteErreur(code) {
    return _t("soussol.err." + code, { brgm: S.DOMAINES.brgm, ign: S.DOMAINES.ign });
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
  function _corpsFiche(o) {
    let h = '<div class="kta-popup-desc kta-tx-muted">' + _ico(ICONES[o.c]) + " " + esc(_t("soussol.un." + o.c)) +
      (o.id ? " · " + esc(o.id) : "") + "</div>";
    if (o.c === "forages") {
      h += _ligne("nature", o.nature && _valeur("nature", o.nature)) + _ligne("profondeur", o.prof > 0 ? _metres(o.prof) : "") +
        _ligne("sol", _alti(o.sol)) +
        _ligne("eau", o.eau === null ? "" : _metres(o.eau) + (o.dateEau ? " (" + _jour(o.dateEau) + ")" : "")) +
        _ligne("date", o.date && _jour(o.date)) +
        // Texte brut du BRGM (« Précis: 20 m, … ») : seul l'espacement des deux-points suit la langue.
        _ligne("coupe", o.coupe ? _t("soussol.coupe." + o.coupe) : "") +
        _ligne("precision", o.precision.replace(/([a-zà-ÿ])\s*:\s+/gi, function (x, l) { return l + _t("soussol.deuxPoints"); }));
    } else if (o.c === "carrieres") {
      h += o.doublon ? '<div class="kta-popup-desc">' + esc(_t("soussol.fiche.doublon", { ref: o.doublon })) + "</div>" : "";
    } else if (o.c === "mouvements") {
      h += _ligne("nature", o.type ? _t("soussol.mvt." + o.type) : "") + _ligne("date", o.date && _jour(o.date)) + _ligne("note", o.note);
    } else {
      h += _ligne("nature", o.type && _valeur("cavite", o.type)) + _ligne("reperage", o.reperage) + _ligne("dateFiche", o.date && _jour(o.date));
    }
    return h;
  }
  const OPTS_POPUP = { closeButton: true, autoClose: true, autoPan: true, minWidth: 200, maxWidth: 270, className: "kta-osm-popup" };
  function popup(vue, o, html, fiche) {
    const bas = vue.marges ? vue.marges() : 20, cote = vue.cote || 20;
    // Fiche d'un objet : fenêtre au téléphone, comme celle d'un POI (fichePleinEcran.js). Le sol reste une bulle.
    const opts = Object.assign({ autoPanPaddingTopLeft: L.point(cote, 60), autoPanPaddingBottomRight: L.point(cote, bas) },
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
      S.altitude(lat, lon, undefined, vue.decimales).then(function (z) {
        vue.surAltitude();
        b.parentNode.innerHTML = _ligne("sol", z === null ? _t("soussol.alti.aucune") : _t("soussol.alti.valeur", { z: _alti(z) }));
      }, function (x) { b.disabled = false; b.textContent = _texteErreur(x.code || "reseau"); });
    });
  }
  // Altitude donnée par le BRGM : sa ligne suffit, pas de bouton. Ouvrir une fiche n'envoie jamais rien.
  function ouvrirFiche(vue, o) {
    const connue = o.sol !== null && o.sol !== undefined;
    const p = popup(vue, o, '<div class="kta-popup-point"><b>' + esc(nomDe(o)) + '</b><div data-kta-fiche-corps="1">' +
      _corpsFiche(o) + "</div>" + (connue ? "" : '<div class="kta-popup-actions">' + boutonAltitude(vue) + "</div>") + "</div>", true);
    brancherAltitude(vue, p, o.lat, o.lon);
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
      b.addEventListener("click", function (e) { e.stopPropagation(); ouvrirFiche(vue, l[Number(b.getAttribute("data-i"))]); });
    });
  }

  // ── Marqueurs ──────────
  // Regroupement glouton au pixel des objets cochés : `px(o)` → { x, y } au zoom courant, `r` : rayon de groupe (px).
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
  function _iconeGroupe(g) {
    if (g.objets.length === 1) {
      return L.divIcon({ className: "kta-soussol-pt", iconSize: [28, 28], html: '<i class="kta-soussol-forme" data-c="' + g.objets[0].c + '"></i>' });
    }
    // Anneau partagé selon les calques présents : la couleur ne porte pas seule l'information, la fiche liste les noms.
    const n = {};
    g.objets.forEach(function (o) { n[o.c] = (n[o.c] || 0) + 1; });
    let a = 0;
    const parts = S.COUCHES.filter(function (c) { return n[c.id]; }).map(function (c) {
      const d = a;
      a += n[c.id] / g.objets.length * 100;
      return "var(--kta-soussol-" + c.id + ") " + d.toFixed(1) + "% " + a.toFixed(1) + "%";
    });
    const t = g.objets.length < 10 ? 32 : g.objets.length < 100 ? 38 : 46;
    return L.divIcon({ className: "kta-soussol-pt", iconSize: [t, t],
      html: '<span class="kta-soussol-groupe" style="background:conic-gradient(' + parts.join(",") + ')"><b>' + _nb(g.objets.length) + "</b></span>" });
  }
  // Marqueur d'un groupe, non posé. `pane` : pane Leaflet de la carte du plan.
  function marqueur(vue, g, pane) {
    const nom = g.objets.length === 1 ? nomDe(g.objets[0]) : _t("soussol.groupe.titre", { n: _nb(g.objets.length) });
    return L.marker(vue.versCarte(g), Object.assign({ icon: _iconeGroupe(g), title: nom, alt: nom }, pane ? { pane: pane } : null));
  }

  // ── Bande de résultats ──────────
  // Puces des calques. etatDe(id) → { n, tronque, erreur }, ou rien tant que la couche n'a pas répondu.
  function puces(coches, etatDe) {
    return S.COUCHES.map(function (c) {
      const e = etatDe(c.id);
      const compte = !e ? _ico("loader-circle") : e.erreur && !e.n ? _ico("circle-x") : _nb(e.n) + (e.tronque || e.erreur ? "+" : "");
      return '<button type="button" class="kta-soussol-puce" data-c="' + c.id + '" aria-pressed="' + coches[c.id] + '">' +
        '<i class="kta-soussol-forme" data-c="' + c.id + '"></i><span>' + esc(_t("soussol.couche." + c.id)) + "</span><b>" + compte + "</b></button>";
    }).join("");
  }
  function ligneMessage(txt, classe) { return '<div class="' + (classe || "kta-tx-warn") + '">' + esc(txt) + "</div>"; }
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
  function bouton(geste, ico, cle, off) {
    return '<button type="button" class="kta-btn kta-btn-ghost kta-btn-small" data-g="' + geste + '" title="' + esc(_t(cle)) +
      '" aria-label="' + esc(_t(cle)) + '"' + (off ? " disabled" : "") + ">" + _ico(ico) + "</button>";
  }
  // Toujours là, résultats, zone vide ou zone gardée : une carte sans point se lit sinon comme « rien dessous ».
  function ligneAvertissement(res, garde) {
    return '<button type="button" class="kta-soussol-avert" data-g="avert">' + _ico("triangle-alert") + " <span>" +
      (res ? esc(_t(garde ? "soussol.avert.ligneGarde" : "soussol.avert.ligneDate", { date: _jour(res.date, true) })) + " " : "") +
      esc(_t("soussol.avert.ligne")) + " <u>" + esc(_t("soussol.avert.lire")) + "</u></span></button>";
  }
  // Crédit des données affichées ; `ign` : une ville ou une altitude de l'IGN l'est aussi.
  function creditHtml(ign) {
    return '&copy; <a href="https://www.brgm.fr/" target="_blank" rel="noopener noreferrer">BRGM</a>' +
      (ign ? ' et <a href="https://cartes.gouv.fr/" target="_blank" rel="noopener noreferrer">IGN</a>' : "") +
      " (" + window.KtaFondsCarte.LIEN_LICENCE_OUVERTE + ")";
  }

  window.KtaSousSolFiches = {
    t: _t, ico: _ico, nb: _nb, poids: _poids, jour: _jour, toast: _toast, texteErreur: _texteErreur,
    ouvrirAvertissement: ouvrirAvertissement,
    nomDe: nomDe,
    popup: popup,
    boutonAltitude: boutonAltitude,
    brancherAltitude: brancherAltitude,
    ouvrirFiche: ouvrirFiche,
    ouvrirListe: ouvrirListe,
    grouper: grouper,
    marqueur: marqueur,
    puces: puces,
    ligneMessage: ligneMessage,
    pannes: pannes,
    cavitesMuettes: cavitesMuettes,
    reussie: reussie,
    bouton: bouton,
    ligneAvertissement: ligneAvertissement,
    creditHtml: creditHtml
  };
})();
