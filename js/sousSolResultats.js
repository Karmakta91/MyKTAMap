/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolResultats.js — ce qu'on lit d'une recherche de l'outil « Sous-sol » : résumé de la bande, liste triable,
//   fichier pour tableur (CSV) ou pour carte (GeoJSON). Commun à la carte de l'accueil et à celle du plan.
// Expose window.KtaSousSolResultats : resumeHtml(ctx), geste(quoi, ctx), ouvrirListe(ctx), fermer(), trier, csv, geojson.
// Un `ctx`, refait à chaque geste par l'interface = { res, garde, objets (ceux qu'on peut montrer), coches, centre
//   { lat, lon }, distances (texte : d'où elles partent), etatDe(id), montrer(o), cocher(id), secteur?, noteFichier }.
// 🔒 Fichier depuis un plan (`secteur`) : tous les points reçus et aucune distance. Les seuls points du plan en
//   dessineraient l'emprise, et trois distances en donneraient le centre.
// 🔒 CSV : une cellule de texte qu'un tableur lirait comme une formule est précédée d'une apostrophe.
// Aucune requête ici. ⚠️ Consultation seule : rien n'est écrit dans un plan ni une session.
// Garde-fou : scripts/check-sous-sol.js · doc : docs/architecture/vue-osm.md (Outil Sous-sol).

(function () {
  "use strict";

  const S = window.KtaSousSol, F = window.KtaSousSolFiches;
  if (!S || !F) return;

  const LOT = 100;              // lignes ajoutées à la fois : une recherche en ville rend plus de 1 000 points
  let _tri = "distance";
  let _fen = null;

  const esc = function (s) { return window.ktaEsc(s); };
  const _t = F.t, _ico = F.ico, _nb = F.nb;

  function _prof(o) { return o.c === "forages" && o.prof > 0 ? o.prof : null; }
  function _coches(ctx, objets) { return (objets || ctx.objets).filter(function (o) { return ctx.coches[o.c]; }); }
  // → [{ o, d }] : distance (m) au centre ; tri "distance", ou "profondeur" (la plus grande d'abord, inconnues à la fin).
  function trier(objets, centre, tri) {
    return objets.map(function (o) { return { o: o, d: S.distanceM(centre, o) }; }).sort(function (a, b) {
      return (tri === "profondeur" ? (_prof(b.o) || 0) - (_prof(a.o) || 0) : 0) || a.d - b.d;
    });
  }
  function _extremes(ctx) {
    let proche = null, profond = null;
    _coches(ctx).forEach(function (o) {
      const d = S.distanceM(ctx.centre, o);
      if (!proche || d < proche.d) proche = { o: o, d: d };
      if (_prof(o) && (!profond || _prof(o) > _prof(profond))) profond = o;
    });
    return { proche: proche, profond: profond };
  }

  // ── Résumé de la bande ──────────
  // Le compte de chaque calque est déjà sur sa puce ; ici, le plus proche, le plus profond, l'entrée de la liste
  // et celle de la coupe du terrain (sousSolCoupe.js, lancée par la carte appelante).
  function resumeHtml(ctx) {
    const n = _coches(ctx).length;
    const tuile = function (quoi, cle, valeur, titre) {
      return '<button type="button" class="kta-soussol-case" data-g="' + quoi + '" title="' + esc(titre) + '"><small>' +
        esc(_t(cle)) + "</small><b>" + valeur + "</b></button>";
    };
    // La coupe se lance même sans aucun point : le relief et les galeries ne viennent pas du BRGM.
    const coupe = tuile("coupe", "coupeterrain.tuile.haut", _ico("m-sol-relief") + " " + esc(_t("coupeterrain.tuile.bas")), _t("coupeterrain.titre"));
    if (!n) return '<div class="kta-soussol-resume">' + coupe + "</div>";
    const x = _extremes(ctx);
    return '<div class="kta-soussol-resume">' +
      tuile("proche", "soussol.res.proche", esc(window.formatDistance(x.proche.d, 0)), F.nomDe(x.proche.o)) +
      (x.profond ? tuile("profond", "soussol.res.profond", esc(window.formatDistance(x.profond.prof, 0)), F.nomDe(x.profond)) : "") +
      tuile("liste", "soussol.res.liste", _ico("list") + " " + _nb(n), _t("soussol.res.listeTitre")) + coupe + "</div>";
  }
  // Geste de la bande qui revient à ce module.
  function geste(quoi, ctx) {
    if (quoi === "liste") { ouvrirListe(ctx); return; }
    if (quoi !== "proche" && quoi !== "profond") return;
    const x = _extremes(ctx), o = quoi === "proche" ? x.proche && x.proche.o : x.profond;
    if (o) ctx.montrer(o);
  }

  // ── Liste ──────────
  function _ligne(l, i) {
    const o = l.o, p = _prof(o);
    return '<button type="button" class="kta-soussol-ligne" data-i="' + i + '"><i class="kta-soussol-forme" data-c="' + o.c + '"></i><span>' +
      esc(F.nomDe(o)) + '<small class="kta-tx-muted">' + esc(_t("soussol.un." + o.c) + (o.id ? " · " + o.id : "")) + "</small></span>" +
      '<span class="kta-soussol-mesures"><b>' + esc(window.formatDistance(l.d, 0)) + "</b>" +
      (p ? '<small class="kta-tx-muted">' + esc(_t("soussol.res.prof", { m: window.formatDistance(p, p % 1 ? 1 : 0) })) + "</small>" : "") +
      "</span></button>";
  }
  function _htmlListe(ctx) {
    const tri = function (v) {
      return '<label><input type="radio" name="kta-soussol-tri" value="' + v + '"' + (v === _tri ? " checked" : "") + "><span>" +
        esc(_t("soussol.res.tri." + v)) + "</span></label>";
    };
    return '<div class="kta-soussol-puces">' + F.puces(ctx.coches, ctx.etatDe) + "</div>" +
      '<div class="kta-soussol-outils"><span class="kta-soussol-rayons" role="radiogroup" aria-label="' + esc(_t("soussol.res.trier")) + '">' +
        tri("distance") + tri("profondeur") + '</span><button type="button" class="kta-btn kta-btn-ghost" data-l="fichier">' +
        _ico("save") + " " + esc(_t("soussol.res.enregistrer")) + "</button></div>" +
      '<p class="kta-soussol-aide">' + esc(ctx.distances) + "</p>" +
      '<div class="kta-soussol-liste"></div>' + F.ligneAvertissement(ctx.res, !!ctx.garde);
  }
  function ouvrirListe(ctx) {
    fermer();
    let lignes = [], montrees = 0;
    const f = _fen = window.ktaFenetre({ id: "kta-sous-sol-liste", titre: _t("soussol.res.titre"), icone: "m-sous-sol", largeur: 520,
      zIndex: "sous-modale", corps: _htmlListe(ctx) });
    const liste = f.corps.querySelector(".kta-soussol-liste"), fichier = f.corps.querySelector("[data-l='fichier']");
    const suite = function () {
      const lot = lignes.slice(montrees, montrees + LOT), avant = liste.querySelector("[data-l='suite']");
      const reste = lignes.length - montrees - lot.length;
      if (avant) avant.remove();
      liste.insertAdjacentHTML("beforeend", lot.map(function (l, i) { return _ligne(l, montrees + i); }).join("") +
        (reste ? '<button type="button" class="kta-btn kta-btn-ghost" data-l="suite">' +
          esc(_t("soussol.res.suite", { n: _nb(Math.min(LOT, reste)), reste: _nb(reste) })) + "</button>" : ""));
      montrees += lot.length;
    };
    const refaire = function () {
      lignes = trier(_coches(ctx), ctx.centre, _tri);
      montrees = 0;
      liste.innerHTML = lignes.length ? "" : '<p class="kta-soussol-aide">' + esc(_t("soussol.res.aucun")) + "</p>";
      suite();
      fichier.disabled = !_coches(ctx, ctx.secteur).length;
    };
    f.on(f.corps, "click", function (e) {
      const b = e.target.closest("button");
      if (!b || b.disabled) return;
      const c = b.getAttribute("data-c"), quoi = b.getAttribute("data-l");
      if (c) {
        ctx.cocher(c);
        b.setAttribute("aria-pressed", String(ctx.coches[c]));
        refaire();
      } else if (b.hasAttribute("data-i")) {
        const o = lignes[Number(b.getAttribute("data-i"))].o;
        f.close();
        ctx.montrer(o);
      } else if (quoi === "suite") suite();
      else if (quoi === "fichier") _ouvrirFichier(ctx);
      else if (b.getAttribute("data-g") === "avert") F.ouvrirAvertissement(ctx.res, !!ctx.garde);
    });
    f.on(f.corps, "change", function (e) {
      if (e.target.name !== "kta-soussol-tri") return;
      _tri = e.target.value;
      refaire();
    });
    refaire();
  }
  function fermer() { if (_fen && !_fen.closed) _fen.close(); _fen = null; }

  // ── Fichiers ──────────
  // Un objet → champs du fichier, mêmes noms dans les deux formats. `d` : distance au centre, ou undefined.
  function _champs(o, d) {
    const n = function (v, dec) { return v === null || v === undefined ? "" : Number(v.toFixed(dec)); };
    return { type: _t("soussol.un." + o.c), identifiant: o.id || "", nom: o.nom || "", latitude: n(o.lat, 6), longitude: n(o.lon, 6),
      distance_m: d === undefined ? "" : n(d, 0),
      nature: o.c === "mouvements" ? (o.type ? _t("soussol.mvt." + o.type) : "") : o.nature || o.type || "",
      profondeur_m: n(_prof(o), 1), altitude_sol_m: n(o.sol, 1), eau_sous_le_sol_m: n(o.eau, 1), date: o.date || "",
      precision: o.precision || o.reperage || "", note: o.note || "" };
  }
  function _provenance(res) {
    return { source: "BRGM", licence: "Licence Ouverte 2.0 (Etalab)", licence_url: F.urlLicence(), donnees_recues_le: res.date.slice(0, 10) };
  }
  // 🔒 Texte du BRGM : « = », « + », « - », « @ », tabulation ou retour en tête = formule pour un tableur. Un nombre, même
  // négatif, reste un nombre ; sa virgule suit la langue (« 1.5 » est lu comme une date par un tableur français).
  function _cellule(v) {
    if (typeof v === "number") return String(v).replace(".", F.virgule());
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = "'" + s;
    return /[;"\n\r]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
  }
  // BOM et « ; », comme les autres tableaux de l'app (statsGlobales.js). `lignes` = [{ o, d }].
  function csv(lignes, res) {
    const rangs = lignes.map(function (l) { return Object.assign(_champs(l.o, l.d), _provenance(res)); });
    const cols = Object.keys(rangs[0] || {}).filter(function (c) { return c !== "distance_m" || rangs[0][c] !== ""; });
    return "\ufeff" + [cols.join(";")].concat(rangs.map(function (r) {
      return cols.map(function (c) { return _cellule(r[c]); }).join(";");
    })).join("\r\n") + "\r\n";
  }
  function geojson(lignes, res) {
    const p = _provenance(res);
    return Object.assign({ type: "FeatureCollection", name: "MyKTAMap - " + _t("soussol.nom") }, p, { avertissement: _t("soussol.avert.ligne"),
      features: lignes.map(function (l) {
        const c = _champs(l.o, l.d), props = {};
        Object.keys(c).forEach(function (k) { if (c[k] !== "" && k !== "latitude" && k !== "longitude") props[k] = c[k]; });
        return { type: "Feature", geometry: { type: "Point", coordinates: [c.longitude, c.latitude] }, properties: Object.assign(props, p) };
      }) });
  }
  // 🔒 Ce que le fichier révèle s'écrit avant les boutons.
  function _ouvrirFichier(ctx) {
    const lignes = ctx.secteur ? _coches(ctx, ctx.secteur).map(function (o) { return { o: o }; }) : trier(_coches(ctx), ctx.centre, _tri);
    const incompletes = S.COUCHES.filter(function (c) {
      const e = ctx.res.couches[c.id];
      return ctx.coches[c.id] && e && (e.erreur || e.tronque);
    }).map(function (c) { return _t("soussol.couche." + c.id); });
    const f = window.ktaFenetre({ id: "kta-sous-sol-fichier", titre: _t("soussol.fichier.titre"), icone: "save", largeur: 420,
      zIndex: "sous-modale", fondFerme: true,
      corps: '<p class="kta-soussol-aide">' + esc(_t("soussol.fichier.compte", { n: _nb(lignes.length) })) + "</p>" +
        '<p class="kta-soussol-note">' + esc(ctx.noteFichier) + "</p>" +
        (incompletes.length ? '<p class="kta-tx-warn">' + esc(_t("soussol.fichier.incomplet", { couches: incompletes.join(", ") })) + "</p>" : "") +
        '<div class="kta-soussol-actions"><button type="button" class="kta-btn kta-btn-primary" data-f="csv">' + _ico("table") + " " +
          esc(_t("soussol.fichier.csv")) + '</button><button type="button" class="kta-btn kta-btn-ghost" data-f="geojson">' + _ico("map") + " " +
          esc(_t("soussol.fichier.geojson")) + "</button></div>" +
        '<p class="kta-soussol-aide">' + esc(_t("soussol.fichier.licence", { date: F.jour(ctx.res.date) })) + "</p>" });
    f.on(f.corps, "click", function (e) {
      const b = e.target.closest("[data-f]");
      if (!b) return;
      const tableur = b.getAttribute("data-f") === "csv";
      const blob = tableur ? new Blob([csv(lignes, ctx.res)], { type: "text/csv;charset=utf-8" })
        : new Blob([JSON.stringify(geojson(lignes, ctx.res))], { type: "application/geo+json" });
      window.ktaEnregistrerFichier(blob, "MyKTAMap_SousSol_" + ctx.res.date.slice(0, 10) + (tableur ? ".csv" : ".geojson"), function () {
        if (!f.closed) f.close();
        F.toast(_t("soussol.fichier.ok"), "success");
      });
    });
  }

  window.KtaSousSolResultats = {
    resumeHtml: resumeHtml,
    geste: geste,
    ouvrirListe: ouvrirListe,
    fermer: fermer,
    trier: trier,
    csv: csv,
    geojson: geojson
  };
})();
