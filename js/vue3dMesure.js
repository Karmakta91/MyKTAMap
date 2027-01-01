/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// vue3dMesure.js — « Mesurer la 3D » (Mode Développeur, images par seconde allumées) : bouton à côté du compteur
// (_monterMesure), relevé des images en marchant (_noterImage), puis sur place, dans une fenêtre, chaque cran du menu
// Textures, les finesses et chaque effet enrichi retiré seul. Rapport court à copier.
// ⚠️ contrat : pendant la mesure (e.mesure), la boucle de la vue ne fait rien (vue3d.js > _imageCorps) ; rien n'est
// écrit dans les préférences de l'appareil, si bien qu'une vue fermée en route n'a rien à remettre.
// 🔒 Rapport : aucun nom de plan, de lieu ni d'objet, aucune position, aucun identifiant.
// 🩸 Le temps d'une image finit par la lecture d'un pixel (elle attend le GPU) : l'écart entre deux images, lui, ne
// descend jamais sous la période de l'écran. Moyenne sur l'étape, pas médiane : l'horloge de Safari est à 1 ms près.
// Doc : docs/architecture/vue3d.md § Mesurer la 3D · checkup : § 71 (KTA_V3D_SEUL=mesure).

(function () {
  "use strict";

  const V = window.KtaVue3DInterne;
  const { EFFETS, ULTRA, _apresRendu, _avantRendu, _bouton, _changerQualite, _etatMiroir, _finirMacon, _gererTuiles, _gererVoisins,
    _placerCamera, _qualite, _redimensionner, _refaireTuiles, _reglerEnrichi, _reveiller, _t, _toast } = V;
  let _e = V._e;
  V.suivreEtat("_e", function (v) { _e = v; });

  // Images par étape (chauffe à part), durée au-delà de laquelle une étape s'arrête, durée au-delà de laquelle les
  // effets restants sont sautés (un téléphone lent finit quand même en moins d'une minute).
  const MESURE = { images: 40, chauffe: 5, msEtape: 1500, msTotal: 45000, finesses: [1.5, 1.25], cases: 400,
    trouMs: 5000, ouverture: 4 };

  // Compteur et bouton, sous la rangée du haut. Appelée par _monterDom, compteur demandé seulement.
  function _monterMesure(ov) {
    const e = _e, zone = document.createElement("div");
    zone.className = "kta-v3d-stats-zone";
    e.compteur = document.createElement("div");
    e.compteur.className = "kta-v3d-stats";
    e.compteur.setAttribute("aria-hidden", "true");
    zone.appendChild(e.compteur);
    const b = _bouton(zone, "kta-v3d-btn-mode kta-v3d-mesurer", _t("vue3d.mesure.bouton"), _t("vue3d.mesure.titre"),
      null, "gauge");
    b.addEventListener("click", _mesurerTout);
    ov.appendChild(zone);
  }

  // Temps entre deux images qui se suivent (ms), rangé au millième de seconde : médiane, 95 %, pire. Remis à zéro
  // quand le cran change ; les premières images de la vue (elle s'ouvre) sont à part. ⚠️ contrat : appelée à chaque
  // image dessinée, compteur allumé seulement.
  function _noterImage(ms) {
    const e = _e, cran = _qualite();
    if (!(ms > 0) || ms > MESURE.trouMs) return;
    if (e.images <= MESURE.ouverture) { e.msDebut = Math.max(e.msDebut || 0, ms); return; }
    if (!e.marche || e.marche.cran !== cran) {
      e.marche = { cran: cran, n: 0, pire: 0, lentes: 0, cases: new Uint32Array(MESURE.cases) };
    }
    const m = e.marche;
    m.n++;
    m.cases[Math.min(MESURE.cases - 1, Math.round(ms))]++;
    if (ms > m.pire) m.pire = ms;
    if (ms > 50) m.lentes++;
  }

  function _part(m, q) {
    let s = 0;
    for (let i = 0; i < m.cases.length; i++) { s += m.cases[i]; if (s >= m.n * q) return i; }
    return m.cases.length;
  }

  // Cadence de l'écran sans rien dessiner : 60 ou 120 images/s, 30 en économie d'énergie.
  function _cadence() {
    return new Promise(function (fini) {
      let n = 0, t0 = 0;
      const suite = function (ts) {
        if (!n) t0 = ts;
        if (n === 24) { fini(Math.round(24000 / (ts - t0))); return; }
        n++;
        requestAnimationFrame(suite);
      };
      requestAnimationFrame(suite);
    });
  }

  function _dessiner(e, gl, px) {
    _placerCamera();
    e.renderer.render(e.scene, e.camera);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  }

  // Une étape : réglage posé, tuiles refaites (`tuiles`), première image (shaders, textures et géométries envoyées),
  // puis un tour sur place. Rend des millisecondes.
  function _etape(e, regler, tuiles) {
    const gl = e.renderer.getContext(), px = new Uint8Array(4), cap = e.cap, r = { tuile: null };
    regler();
    let t = performance.now();
    if (tuiles) _refaireTuiles();
    _gererTuiles(true);
    _gererVoisins(true);
    _finirMacon(Infinity);
    if (tuiles && e.tuiles.size) r.tuile = (performance.now() - t) / e.tuiles.size;
    _redimensionner();
    t = performance.now();
    _placerCamera();
    _avantRendu();
    e.renderer.render(e.scene, e.camera);
    _apresRendu();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    r.premiere = performance.now() - t;
    for (let i = 0; i < MESURE.chauffe; i++) { e.cap = (cap + i * 360 / MESURE.chauffe) % 360; _dessiner(e, gl, px); }
    let n = 0, js = 0, prec = 0, pire = 0;
    const t0 = performance.now();
    while (n < MESURE.images && prec < MESURE.msEtape) {
      e.cap = (cap + n * 360 / MESURE.images) % 360;
      _placerCamera();
      e.renderer.render(e.scene, e.camera);
      const a = performance.now() - t0;
      js += a - prec;
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const b = performance.now() - t0;
      pire = Math.max(pire, b - prec);
      prec = b;
      n++;
    }
    r.ms = prec / n; r.js = js / n; r.pire = pire;
    // La passe du miroir (vue3dMiroir.js) a ses propres compteurs, remis à zéro par le rendu de l'écran.
    const m = _etatMiroir(), en = !!m && m.force > 0;
    r.triangles = e.renderer.info.render.triangles + (en ? m.triangles : 0);
    r.appels = e.renderer.info.render.calls + (en ? m.appels : 0);
    e.cap = cap;
    _dessiner(e, gl, px);
    return r;
  }

  // Étapes, dans l'ordre : { nom, regler(), tuiles, cran, effet, relu }. Un effet est retiré au cran qui le porte (`cran`),
  // puis ce cran est relu : son écart avec la première lecture dit ce que vaut une petite différence (l'appareil
  // chauffe, le GPU change de fréquence).
  function _etapes(e) {
    const l = [], tous = {}, sans = function (k) {
      const o = Object.assign({}, tous);
      if (k) o[k] = false;
      return o;
    };
    EFFETS.forEach(function (k) { tous[k] = true; });
    const plein = e.densiteMax, nom = function (q) { return _t("vue3d.qualite." + q); };
    const mettre = function (q, dens, effets) {
      return function () {
        e.densiteMax = dens;
        _reglerEnrichi(effets);
        if (_qualite() !== q) _changerQualite(q);
      };
    };
    (window.V3D_QUALITES || []).forEach(function (q) {
      l.push({ nom: nom(q), tuiles: true, cran: q, regler: mettre(q, plein, tous) });
    });
    MESURE.finesses.forEach(function (d) {
      if (Math.min(window.devicePixelRatio || 1, plein) <= d) return;
      l.push({ nom: _t("vue3d.mesure.finesse", { cran: nom("eleve"), dens: _nombre(d) }), regler: mettre("eleve", d, tous) });
    });
    ["eleve", "ultra"].forEach(function (q) {
      // `parois` : piliers et fronts seulement, que le rendu Galerie ne dessine pas.
      const siens = EFFETS.filter(function (k) {
        return (ULTRA.indexOf(k) >= 0) === (q === "ultra") && !(k === "parois" && e.rendu === "galerie");
      });
      siens.forEach(function (k) {
        l.push({ nom: _t("vue3d.mesure.sans", { effet: _t("vue3d.mesure.effet." + k) }), effet: true, cran: q,
          regler: mettre(q, plein, sans(k)) });
      });
      if (q === "eleve" || siens.length) {
        l.push({ nom: _t("vue3d.mesure.relu", { cran: nom(q) }), relu: true, cran: q, regler: mettre(q, plein, tous) });
      }
    });
    return l;
  }

  // Réglages d'avant, remis à l'identique ; contexte WebGL perdu en route : la scène remontée les reprendra.
  function _rendre(e, a) {
    e.mesure = null;
    if (_e !== e) return;
    e.cap = a.cap; e.densiteMax = a.densiteMax; e.dens = a.dens;
    if (e.mats && !e.perdu) {
      _changerQualite(a.cran);
      _reglerEnrichi(a.effets);
    } else e.qualite = a.cran;
    e.sale = true;
    _reveiller();
  }

  // Une fenêtre pour l'avancement puis le rapport ; la fermer arrête la mesure à la fin de l'étape en cours.
  async function _mesurerTout() {
    const e = _e;
    if (!e || e.mesure || e.perdu || e.geste || !e.mats || typeof window.ktaFenetre !== "function") return;
    const avant = { cran: _qualite(), cap: e.cap, densiteMax: e.densiteMax, dens: e.dens,
      effets: _reglerEnrichi(null), ratio: e.renderer.getPixelRatio() };
    const jeton = e.mesure = {};
    const vivant = function () { return _e === e && e.mesure === jeton && !e.perdu && !document.hidden; };
    const fen = window.ktaFenetre({ id: "kta-v3d-mesure", titre: _t("vue3d.mesure.titre"), icone: "gauge", largeur: 560,
      onClose: function () { e.fenMesure = null; if (e.mesure === jeton) _rendre(e, avant); } });
    e.fenMesure = fen;
    const pause = function () { return new Promise(function (ok) { setTimeout(ok, 40); }); };
    const lignes = [];
    let cadence = 0, ecourtee = false, panne = false;
    try {
      _avancement(fen, 0, 1, "");
      cadence = await _cadence();
      e.dens = null;
      const etapes = _etapes(e), t0 = performance.now();
      for (let i = 0; i < etapes.length; i++) {
        const s = etapes[i];
        if (s.effet && performance.now() - t0 > MESURE.msTotal) { ecourtee = true; continue; }
        if (!vivant()) break;
        _avancement(fen, i, etapes.length, s.nom);
        await pause();
        if (!vivant()) break;
        lignes.push(Object.assign({ nom: s.nom, effet: !!s.effet, relu: !!s.relu, cran: s.cran }, _etape(e, s.regler, s.tuiles)));
      }
    } catch (err) {
      panne = true;
      console.warn("[Vue3D] mesure interrompue :", err && err.message);
    }
    const arretee = !vivant() || panne;
    if (e.mesure === jeton) _rendre(e, avant);
    if (fen.closed) return;
    if (arretee) { fen.corps.innerHTML = '<p class="kta-tx-warn">' + _t("vue3d.mesure.arretee") + "</p>"; return; }
    _montrerRapport(e, fen, lignes, { cadence: cadence, ecourtee: ecourtee, avant: avant });
  }

  function _avancement(fen, i, n, nom) {
    if (fen.closed) return;
    fen.corps.innerHTML = "<p>" + _t("vue3d.mesure.enCours") + '</p><progress max="' + n + '" value="' + i +
      '" style="width:100%; accent-color:var(--kta-interaction);"></progress><p class="kta-tx-muted"></p>';
    fen.corps.lastElementChild.textContent = nom;
  }

  function _nombre(v, dec) {
    return v.toLocaleString(window.ktaLocale ? window.ktaLocale() : "fr-FR",
      { minimumFractionDigits: dec || 0, maximumFractionDigits: dec === undefined ? 2 : dec });
  }

  // Une décimale sous 20 ms, entier au-delà ; « — » : non mesuré.
  function _ms(v) { return v === null || v === undefined ? "—" : _nombre(v, v < 20 ? 1 : 0); }

  function _ecart(d) {
    if (d === null) return "";
    return " (" + (Math.abs(d) < 0.05 ? "=" : (d > 0 ? "+" : "−") + _nombre(Math.abs(d), 1)) + ")";
  }

  function _rapport(e, lignes, o) {
    const gl = e.renderer.getContext(), nue = gl.getExtension("WEBGL_debug_renderer_info");
    const m = e.marche;
    const mode = _t("vue3d.mode" + e.rendu.charAt(0).toUpperCase() + e.rendu.slice(1));
    const cran = function (q) { return _t("vue3d.qualite." + q); };
    const tete = [
      "MyKTAMap " + ((window.__MKM__ && window.__MKM__.build) || "?") + " · " +
        String(nue ? gl.getParameter(nue.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).slice(0, 80),
      _t("vue3d.mesure.ecran", { l: window.innerWidth, h: window.innerHeight,
        dpr: _nombre(window.devicePixelRatio || 1), ips: o.cadence, dens: _nombre(o.avant.ratio) }),
      _t("vue3d.mesure.rendu", { rendu: mode, cran: cran(o.avant.cran) }),
      m && m.n > 30 ? _t("vue3d.mesure.marche", { cran: cran(m.cran), n: m.n, med: _part(m, 0.5),
        p95: _part(m, 0.95), pire: Math.round(m.pire), lentes: m.lentes }) : _t("vue3d.mesure.sansMarche")];
    if (o.cadence >= 24 && o.cadence <= 36) tete.push(_t("vue3d.mesure.economie"));
    if (e.msDebut) tete.push(_t("vue3d.mesure.ouverture", { ms: Math.round(e.msDebut) }));
    const cols = ["reglage", "image", "pire", "premiere", "tuile"].map(function (k) {
      return _t("vue3d.mesure.col." + k);
    });
    // Référence des écarts : moyenne des deux lectures du cran qui porte l'effet, mesuré entre elles.
    const lus = function (q) { return lignes.filter(function (l) { return l.cran === q && !l.effet; }); };
    const rangs = lignes.map(function (l) {
      const ref = l.effet ? lus(l.cran) : [];
      const d = ref.length ? l.ms - ref.reduce(function (s, r) { return s + r.ms; }, 0) / ref.length : null;
      return [l.nom, _ms(l.ms) + _ecart(d), _ms(l.pire), _ms(l.premiere), _ms(l.tuile)];
    });
    const pied = [_t("vue3d.mesure.legende")];
    ["eleve", "ultra"].forEach(function (q) {
      const r = lus(q)[0];
      if (r) pied.push(_t("vue3d.mesure.detail", { cran: cran(q), js: _ms(r.js), tri: r.triangles, appels: r.appels }));
    });
    if (o.ecourtee) pied.push(_t("vue3d.mesure.ecourtee"));
    return { tete: tete, cols: cols, rangs: rangs, pied: pied,
      texte: tete.concat([cols.join(" | ")], rangs.map(function (r) { return r.join(" | "); }), pied).join("\n") };
  }

  function _montrerRapport(e, fen, lignes, o) {
    const r = _rapport(e, lignes, o), x = window.ktaEsc;
    const cel = function (b, l) {
      return "<tr>" + l.map(function (c) { return "<" + b + ">" + x(c) + "</" + b + ">"; }).join("") + "</tr>";
    };
    fen.corps.innerHTML = r.tete.map(function (l) { return "<p>" + x(l) + "</p>"; }).join("") +
      '<button type="button" class="kta-btn kta-btn-primary" id="kta-v3d-mesure-copier">' +
      window.ktaIcone("copy") + " " + x(_t("vue3d.mesure.copier")) + "</button>" +
      '<div style="overflow-x:auto; margin-top:12px;"><table class="kta-readme-table"><thead>' + cel("th", r.cols) +
      "</thead><tbody>" +
      r.rangs.map(function (l) { return cel("td", l); }).join("") + "</tbody></table></div>" +
      r.pied.map(function (l) { return '<p class="kta-tx-muted">' + x(l) + "</p>"; }).join("");
    fen.on(document.getElementById("kta-v3d-mesure-copier"), "click", function () {
      window.ktaCopierTexte(r.texte).then(function (ok) {
        _toast(_t(ok ? "vue3d.mesure.copie" : "vue3d.mesure.copieEchec"), ok ? "success" : "error");
      });
    });
  }

  // Fermeture de la vue : la fenêtre part avec elle, la mesure s'arrête (rien à remettre, préférences intactes).
  function _arreterMesure(e) {
    e.mesure = null;
    if (e.fenMesure) e.fenMesure.close("code");
  }

  Object.assign(V, { _arreterMesure, _monterMesure, _noterImage });
})();
